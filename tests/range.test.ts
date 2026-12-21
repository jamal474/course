import { describe, expect, it } from "vitest";
import { parseRange } from "@/lib/range";

describe("parseRange", () => {
  const size = 1000;

  it("parses a closed range", () => {
    expect(parseRange("bytes=0-99", size)).toEqual({ start: 0, end: 99 });
  });

  it("parses an open-ended range to the end of the file", () => {
    expect(parseRange("bytes=500-", size)).toEqual({ start: 500, end: 999 });
  });

  it("returns the last N bytes for a suffix range", () => {
    expect(parseRange("bytes=-100", size)).toEqual({ start: 900, end: 999 });
  });

  it("clamps a suffix longer than the file to the whole file", () => {
    expect(parseRange("bytes=-5000", size)).toEqual({ start: 0, end: 999 });
  });

  it("clamps an end past the file size", () => {
    expect(parseRange("bytes=900-5000", size)).toEqual({ start: 900, end: 999 });
  });

  it.each(["bytes=1000-", "bytes=2000-3000", "bytes=-0", "bytes=-", "bytes=50-10", "items=0-10", "bytes=0-1,5-9"])(
    "rejects %s",
    (header) => {
      expect(parseRange(header, size)).toBeNull();
    },
  );

  it("rejects any range on an empty file", () => {
    expect(parseRange("bytes=0-", 0)).toBeNull();
  });
});
