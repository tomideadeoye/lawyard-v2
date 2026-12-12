import { describe, expect, it } from "vitest";

import { looseKey, loosePattern } from "./legacy-slug";

describe("looseKey", () => {
  it("reads the three encodings of the same slug as one", () => {
    const stored = "serap-drags-cbn-to-court-over-6-23m-election-funds-and-%e2%82%a61-63tn-public-loans";
    const leaked = "serap-drags-cbn-to-court-over-6-23m-election-funds-and-e282a61-63tn-public-loans";
    const wanted = "serap-drags-cbn-to-court-over-6-23m-election-funds-and-₦1-63tn-public-loans";
    expect(looseKey(stored)).toBe(looseKey(wanted));
    expect(looseKey(leaked)).toBe(looseKey(wanted));
  });

  it("survives the non-breaking hyphen that leaked as e28091", () => {
    expect(looseKey("court-summons-dino-melaye-over-alleged-multie28091year")).toBe(
      looseKey("court-summons-dino-melaye-over-alleged-multi‑year")
    );
  });

  it("keeps different articles apart", () => {
    expect(looseKey("court-grants-bail")).not.toBe(looseKey("court-grants-bail-2"));
  });
});

describe("loosePattern", () => {
  it("turns the odd character into a wildcard", () => {
    expect(loosePattern("buratai-files-₦1-billion-defamation-suit")).toBe("buratai-files-%1-billion-defamation-suit");
  });

  it("returns null for a plain slug, so no extra query runs", () => {
    expect(loosePattern("buhari-withholds-assent-to-electoral-amendment-bill")).toBeNull();
  });

  it("refuses a pattern that is mostly wildcard", () => {
    expect(loosePattern("₦")).toBeNull();
    expect(loosePattern("a-₦-b")).toBeNull();
  });
});
