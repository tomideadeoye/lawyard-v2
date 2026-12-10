import { describe, expect, it } from "vitest";

import { DocumentError, MAX_DOCUMENT_BYTES, ingestDocument } from "./documents";

const PDF = (label: string) => Buffer.concat([Buffer.from("%PDF-1.7\n"), Buffer.from(label), Buffer.alloc(64, 0x20)]);

describe("ingestDocument", () => {
  it("keys a PDF by its content and serves the right type", () => {
    const document = ingestDocument({ bytes: PDF("judgment"), sourceUrl: "https://www.lawyard.org/wp-content/uploads/2022/01/judgment.pdf" });
    expect(document.extension).toBe("pdf");
    expect(document.contentType).toBe("application/pdf");
    expect(document.key).toMatch(/^documents\/[0-9a-f]{40}\.pdf$/);
    expect(document.url).toBe(`https://media.lawyard.org/${document.key}`);
  });

  it("gives the same bytes the same key, wherever they are linked from", () => {
    const a = ingestDocument({ bytes: PDF("same"), sourceUrl: "https://www.lawyard.org/wp-content/uploads/a.pdf" });
    const b = ingestDocument({ bytes: PDF("same"), sourceUrl: "https://www.lawyard.org/wp-content/uploads/other-name.pdf" });
    expect(a.key).toBe(b.key);
  });

  it("keeps a .docx a .docx even though the container is a ZIP", () => {
    const zip = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.alloc(64, 0)]);
    const document = ingestDocument({ bytes: zip, sourceUrl: "https://www.lawyard.org/wp-content/uploads/brief.docx" });
    expect(document.extension).toBe("docx");
    expect(document.contentType).toBe("application/vnd.openxmlformats-officedocument.wordprocessingml.document");
  });

  it("refuses bytes that are not a document at all", () => {
    const exe = Buffer.concat([Buffer.from("MZ"), Buffer.alloc(64, 0x90)]);
    expect(() => ingestDocument({ bytes: exe, sourceUrl: "https://www.lawyard.org/wp-content/uploads/report.pdf" })).toThrow(
      DocumentError
    );
  });

  it("recognises an MP4 by its ftyp box", () => {
    const mp4 = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from("ftypmp42"), Buffer.alloc(64, 0)]);
    const document = ingestDocument({ bytes: mp4, sourceUrl: "https://www.lawyard.org/wp-content/uploads/clip.mp4" });
    expect(document.contentType).toBe("video/mp4");
    expect(document.key.endsWith(".mp4")).toBe(true);
  });

  it("caps the file size", () => {
    expect(MAX_DOCUMENT_BYTES).toBe(40 * 1024 * 1024);
  });
});
