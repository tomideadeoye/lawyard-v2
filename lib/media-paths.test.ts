import { describe, expect, it } from "vitest";

import {
  MEDIA_ORIGIN,
  MediaKeyError,
  adCreativeKey,
  articleCoverKey,
  articleInlineKey,
  firmGalleryKey,
  isMediaUrl,
  keyFromMediaUrl,
  mediaUrl,
  profileAvatarKey,
} from "./media-paths";

const AD = "bac8d88b-5be6-4cec-b250-95abd5afb8f4";
const USER = "22b5c5a2-6873-4a4b-8176-cecf3aa37dbe";
const FIRM = "70777982-8641-4435-b3d2-83b6abbfbbff";
const SHA = "a".repeat(40);

describe("article keys", () => {
  it("encodes the variant width in the name", () => {
    expect(articleCoverKey("cbn-drives-banks-to-sell-dollars", "hero")).toBe(
      "articles/cbn-drives-banks-to-sell-dollars/hero-1600.webp"
    );
    expect(articleCoverKey("cbn-drives-banks-to-sell-dollars", "card")).toBe(
      "articles/cbn-drives-banks-to-sell-dollars/card-800.webp"
    );
    expect(articleCoverKey("cbn-drives-banks-to-sell-dollars", "thumb")).toBe(
      "articles/cbn-drives-banks-to-sell-dollars/thumb-400.webp"
    );
  });

  it("normalises case rather than rejecting it", () => {
    expect(articleCoverKey("Supreme-Court-Ruling", "card")).toBe("articles/supreme-court-ruling/card-800.webp");
  });

  it("rejects a slug that would escape its directory", () => {
    for (const bad of ["../etc/passwd", "a/b", "trailing-", "-leading", "", "has space"]) {
      expect(() => articleCoverKey(bad, "card")).toThrow(MediaKeyError);
    }
  });

  it("content-addresses inline images", () => {
    expect(articleInlineKey("some-post", SHA)).toBe(`articles/some-post/inline-${SHA}.webp`);
    expect(() => articleInlineKey("some-post", "not-a-hash")).toThrow(MediaKeyError);
  });
});

describe("owner keys", () => {
  it("puts the ad id and the creative hash in the path", () => {
    expect(adCreativeKey(AD, SHA)).toBe(`ads/${AD}/creative-${SHA}.webp`);
  });

  it("rejects a non-UUID owner id — a bare slug would collide across slots", () => {
    expect(() => adCreativeKey("article-before", SHA)).toThrow(MediaKeyError);
  });

  it("has one avatar per profile", () => {
    expect(profileAvatarKey(USER)).toBe(`profiles/${USER}/avatar-320.webp`);
  });

  it("lets a firm hold many gallery images", () => {
    expect(firmGalleryKey(FIRM, SHA)).toBe(`firms/${FIRM}/gallery-${SHA}.webp`);
  });
});

describe("URL helpers", () => {
  it("builds and reverses a public URL", () => {
    const key = articleCoverKey("some-post", "hero");
    const url = mediaUrl(key);
    expect(url).toBe(`${MEDIA_ORIGIN}/articles/some-post/hero-1600.webp`);
    expect(keyFromMediaUrl(url)).toBe(key);
  });

  it("ignores query strings and hashes", () => {
    expect(keyFromMediaUrl(`${MEDIA_ORIGIN}/articles/x/card-800.webp?v=2#top`)).toBe("articles/x/card-800.webp");
  });

  it("returns null for a foreign origin", () => {
    expect(keyFromMediaUrl("https://www.lawyard.org/wp-content/uploads/2021/03/x.jpg")).toBeNull();
  });

  it("recognises its own URLs — the zero-reference gate depends on this", () => {
    expect(isMediaUrl(`${MEDIA_ORIGIN}/ads/x/creative-y.webp`)).toBe(true);
    expect(isMediaUrl("https://www.lawyard.org/wp-content/uploads/x.jpg")).toBe(false);
    expect(isMediaUrl(null)).toBe(false);
  });

  it("refuses to mint a URL from an empty key", () => {
    expect(() => mediaUrl("")).toThrow(MediaKeyError);
    expect(mediaUrl("/articles/x/card-800.webp")).toBe(`${MEDIA_ORIGIN}/articles/x/card-800.webp`);
  });
});
