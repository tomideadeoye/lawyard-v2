import { describe, expect, it } from "vitest";
import sharp from "sharp";

import { detectFormat, describeNonImage, isAcceptedMime } from "./detect";
import { IngestError, MAX_UPLOAD_BYTES, ingestImage, type IngestTarget } from "./ingest";
import { publishObjects, type ObjectStore } from "./publish";

const AD_ID = "bac8d88b-5be6-4cec-b250-95abd5afb8f4";

/** A 12-megapixel JPEG — the acceptance case from the plan. */
async function twelveMegapixelJpeg(): Promise<Buffer> {
  return sharp({ create: { width: 4000, height: 3000, channels: 3, background: { r: 30, g: 90, b: 140 } } })
    .jpeg({ quality: 88 })
    .toBuffer();
}

async function png(): Promise<Buffer> {
  return sharp({ create: { width: 200, height: 120, channels: 3, background: { r: 255, g: 255, b: 255 } } }).png().toBuffer();
}

describe("detectFormat", () => {
  it("identifies the four accepted formats from their bytes", async () => {
    expect(detectFormat(await twelveMegapixelJpeg())?.format).toBe("jpeg");
    expect(detectFormat(await png())?.format).toBe("png");
    expect(detectFormat(await sharp(await png()).webp().toBuffer())?.format).toBe("webp");
  });

  it("rejects an executable renamed to .jpg", () => {
    const pe = Buffer.concat([Buffer.from("MZ"), Buffer.alloc(64, 0x90)]);
    expect(detectFormat(pe)).toBeNull();
    expect(describeNonImage(pe)).toBe("a Windows executable");
  });

  it("rejects SVG — it is a document that can carry script, not a picture", () => {
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
    expect(detectFormat(svg)).toBeNull();
    expect(describeNonImage(svg)).toBe("an SVG document");
  });

  it("rejects a buffer too short to identify", () => {
    expect(detectFormat(Buffer.from([0xff, 0xd8]))).toBeNull();
  });

  it("knows which declared types it will accept at all", () => {
    expect(isAcceptedMime("image/webp")).toBe(true);
    expect(isAcceptedMime("image/gif")).toBe(true);
    expect(isAcceptedMime("image/bmp")).toBe(true);
    expect(isAcceptedMime("image/svg+xml")).toBe(false);
    expect(isAcceptedMime("application/pdf")).toBe(false);
  });

  it("reads the legacy formats the archive actually contains", async () => {
    const gif = await sharp({ create: { width: 120, height: 80, channels: 3, background: { r: 20, g: 120, b: 60 } } })
      .gif()
      .toBuffer();
    expect(detectFormat(gif)?.format).toBe("gif");

    // sharp reads BMP but will not write it, so the signature is built by hand:
    // `BM`, file size, four reserved zero bytes, pixel-data offset.
    const bmp = Buffer.from([0x42, 0x4d, 0x3a, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x36, 0x00, 0x00, 0x00]);
    expect(detectFormat(bmp)?.format).toBe("bmp");
  });
});

describe("ingestImage", () => {
  const target: IngestTarget = { kind: "article-cover", slug: "cbn-drives-banks-to-sell-dollars" };

  it("turns a 12MP JPEG into three WebP derivatives under the convention", async () => {
    const { manifest, objects } = await ingestImage({
      bytes: await twelveMegapixelJpeg(),
      declaredType: "image/jpeg",
      alt: "A bank branch on a Lagos street",
      target,
    });

    expect(manifest.variants.map((v) => v.variant)).toEqual(["hero", "card", "thumb"]);
    expect(manifest.variants.map((v) => v.key)).toEqual([
      "articles/cbn-drives-banks-to-sell-dollars/hero-1600.webp",
      "articles/cbn-drives-banks-to-sell-dollars/card-800.webp",
      "articles/cbn-drives-banks-to-sell-dollars/thumb-400.webp",
    ]);
    expect(manifest.variants.map((v) => v.width)).toEqual([1600, 800, 400]);
    expect(objects).toHaveLength(3);

    // Every object really is WebP, not a renamed JPEG.
    for (const object of objects) {
      expect((await sharp(object.body).metadata()).format).toBe("webp");
      expect(object.contentType).toBe("image/webp");
    }
  });

  it("strips EXIF so a camera serial never reaches the CDN", async () => {
    const withExif = await sharp({
      create: { width: 1200, height: 800, channels: 3, background: { r: 10, g: 10, b: 10 } },
    })
      .withMetadata({ exif: { IFD0: { Copyright: "Lawyard-owned", Software: "Camera 1.2.3" } } })
      .jpeg()
      .toBuffer();

    expect((await sharp(withExif).metadata()).exif).toBeTruthy();

    const ingested = await ingestImage({ bytes: withExif, declaredType: "image/jpeg", alt: "Desk", target });
    const objects = ingested.objects;
    for (const object of objects) {
      expect((await sharp(object.body).metadata()).exif).toBeUndefined();
    }
  });

  it("refuses a file whose declared type disagrees with its bytes", async () => {
    await expect(
      ingestImage({ bytes: await png(), declaredType: "image/jpeg", alt: "Mismatch", target })
    ).rejects.toMatchObject({ code: "type-mismatch" });
  });

  it("refuses a renamed executable", async () => {
    const pe = Buffer.concat([Buffer.from("MZ"), Buffer.alloc(4096, 0x90)]);
    await expect(ingestImage({ bytes: pe, declaredType: "image/jpeg", alt: "Nice try", target })).rejects.toMatchObject({
      code: "not-an-image",
    });
  });

  it("requires alt text", async () => {
    await expect(
      ingestImage({ bytes: await png(), declaredType: "image/png", alt: "   ", target })
    ).rejects.toBeInstanceOf(IngestError);
  });

  it("caps the original at 10MB", () => {
    expect(MAX_UPLOAD_BYTES).toBe(10 * 1024 * 1024);
  });

  it("does not upscale a small cover past its own size", async () => {
    const small = await sharp({ create: { width: 600, height: 400, channels: 3, background: { r: 0, g: 0, b: 0 } } })
      .jpeg()
      .toBuffer();
    const ingested = await ingestImage({ bytes: small, declaredType: "image/jpeg", alt: "Small", target });
    const manifest = ingested.manifest;
    const hero = manifest.variants.find((v) => v.variant === "hero");
    expect(hero?.width).toBe(600);
  });

  it("content-addresses an ad creative so a replacement never collides", async () => {
    const ingested = await ingestImage({
      bytes: await png(),
      declaredType: "image/png",
      alt: "Banner",
      target: { kind: "ad-creative", adId: AD_ID },
    });
    const manifest = ingested.manifest;
    expect(manifest.variants[0].key).toBe(`ads/${AD_ID}/creative-${manifest.sha1}.webp`);
  });

  it("refuses a truncated JPEG by default, accepts it when told to", async () => {
    const full = await sharp({ create: { width: 400, height: 300, channels: 3, background: { r: 90, g: 20, b: 20 } } })
      .jpeg()
      .toBuffer();
    // Drop the end-of-image marker and a little more: exactly the defect in 22
    // covers on the old host, which browsers render anyway.
    const truncated = full.subarray(0, full.length - 8);

    await expect(
      ingestImage({ bytes: truncated, declaredType: "image/jpeg", alt: "Truncated", target })
    ).rejects.toBeTruthy();

    const lenient = await ingestImage({
      bytes: truncated,
      declaredType: "image/jpeg",
      alt: "Truncated",
      target,
      failOn: "none",
    });
    expect(lenient.objects).toHaveLength(3);
  });

  it("flattens a GIF to its first frame as WebP", async () => {    const gif = await sharp({ create: { width: 900, height: 300, channels: 3, background: { r: 200, g: 40, b: 90 } } })
      .gif()
      .toBuffer();
    const { manifest, objects } = await ingestImage({
      bytes: gif,
      declaredType: "image/gif",
      alt: "Legacy banner",
      target: { kind: "article-cover", slug: "legacy-banner" },
    });
    expect(manifest.sourceFormat).toBe("gif");
    expect(objects).toHaveLength(3);
    for (const object of objects) expect((await sharp(object.body).metadata()).format).toBe("webp");
  });

  it("gives the same bytes the same hash — the dedupe signal", async () => {
    const bytes = await png();
    const a = await ingestImage({ bytes, declaredType: "image/png", alt: "One", target });
    const b = await ingestImage({ bytes, declaredType: "image/png", alt: "Two", target });
    expect(a.manifest.sha1).toBe(b.manifest.sha1);
  });
});

describe("publishObjects", () => {
  function fakeStore(present: string[] = []) {
    const puts: string[] = [];
    const store: ObjectStore = {
      async head(key) {
        return { exists: present.includes(key) };
      },
      async put(key) {
        puts.push(key);
      },
    };
    return { store, puts };
  }

  it("writes nothing when the objects are already there", async () => {
    const bytes = await png();
    const { objects, manifest } = await ingestImage({
      bytes,
      declaredType: "image/png",
      alt: "Banner",
      target: { kind: "ad-creative", adId: AD_ID },
    });
    const keys = objects.map((o) => o.key);
    const { store, puts } = fakeStore(keys);

    const report = await publishObjects(objects, store);

    expect(puts).toHaveLength(0);
    expect(report.uploaded).toHaveLength(0);
    expect(report.skipped).toEqual(keys);
    expect(report.bytesWritten).toBe(0);
    expect(manifest.variants[0].key).toBe(keys[0]);
  });

  it("uploads only what is missing", async () => {
    const bytes = await png();
    const ingested = await ingestImage({
      bytes,
      declaredType: "image/png",
      alt: "Banner",
      target: { kind: "ad-creative", adId: AD_ID },
    });
    const objects = ingested.objects;
    const { store, puts } = fakeStore([]);

    const report = await publishObjects(objects, store);

    expect(puts).toEqual(objects.map((o) => o.key));
    expect(report.uploaded).toHaveLength(objects.length);
    expect(report.bytesWritten).toBe(objects.reduce((sum, o) => sum + o.body.length, 0));
  });
});
