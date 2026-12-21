import { describe, expect, it } from "vitest";
import { mergeProgress, parseImport, sanitizeProgress, toExport } from "@/lib/browser-progress";
import type { ProgressMap } from "@/lib/types";

const entry = (updatedAt: string, position = 1) => ({ position, duration: 10, completed: false, updatedAt });

describe("progress export and import", () => {
  it("round-trips an export", () => {
    const progress: ProgressMap = { "A/1.mp4": entry("2026-01-01T00:00:00.000Z") };
    const exported = toExport(progress, new Date("2026-02-01T00:00:00Z"));
    expect(exported).toMatchObject({ app: "course-library", version: 1, exportedAt: "2026-02-01T00:00:00.000Z" });
    expect(parseImport(JSON.stringify(exported))).toEqual(progress);
  });

  it("accepts the self-hosted server's progress.json", () => {
    const server = { "A/1.mp4": entry("2026-01-01T00:00:00.000Z") };
    expect(parseImport(JSON.stringify(server))).toEqual(server);
  });

  it("rejects files without progress", () => {
    expect(() => parseImport("not json")).toThrow("not valid JSON");
    expect(() => parseImport("{}")).toThrow("No progress");
    expect(() => parseImport(JSON.stringify({ x: { position: "1" } }))).toThrow("No progress");
  });

  it("drops malformed entries", () => {
    expect(sanitizeProgress({ ok: entry("t"), bad: { position: 1 }, nan: { ...entry("t"), position: null } })).toEqual({
      ok: entry("t"),
    });
    expect(sanitizeProgress([entry("t")])).toEqual({});
  });

  it("keeps the most recently updated entry when merging", () => {
    const current = { a: entry("2026-01-02", 2), b: entry("2026-01-01", 1) };
    const incoming = { a: entry("2026-01-01", 9), b: entry("2026-01-03", 9), c: entry("2026-01-01", 9) };
    expect(mergeProgress(current, incoming)).toEqual({
      a: entry("2026-01-02", 2),
      b: entry("2026-01-03", 9),
      c: entry("2026-01-01", 9),
    });
  });
});
