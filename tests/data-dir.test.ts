import { symlink } from "node:fs/promises";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { makeTempTree, removeTree } from "./helpers";

let base: string;
let dataDir: string;
let lib: typeof import("@/lib/data-dir");

beforeAll(async () => {
  base = await makeTempTree({
    "Data/Course/01 Intro.mp4": "video",
    "secret.txt": "outside",
  });
  dataDir = path.join(base, "Data");
  await symlink(path.join(base, "secret.txt"), path.join(dataDir, "Course", "escape.mp4"));
  await symlink(path.join(dataDir, "Course", "01 Intro.mp4"), path.join(dataDir, "inside.mp4"));
  vi.stubEnv("DATA_DIR", dataDir);
  vi.resetModules();
  lib = await import("@/lib/data-dir");
});

afterAll(async () => {
  vi.unstubAllEnvs();
  await removeTree(base);
});

describe("resolveSafePath", () => {
  it("resolves a path inside DATA_DIR", () => {
    expect(lib.resolveSafePath("Course/01 Intro.mp4")).toBe(path.join(dataDir, "Course", "01 Intro.mp4"));
  });

  it("ignores empty segments", () => {
    expect(lib.resolveSafePath("/Course//01 Intro.mp4")).toBe(path.join(dataDir, "Course", "01 Intro.mp4"));
  });

  it.each(["../secret.txt", "Course/../../secret.txt", "..", "Course/../.."])("rejects %s", (rel) => {
    expect(() => lib.resolveSafePath(rel)).toThrow();
  });

  it("allows .. that stays inside DATA_DIR", () => {
    expect(lib.resolveSafePath("Course/../Course/01 Intro.mp4")).toBe(
      path.join(dataDir, "Course", "01 Intro.mp4"),
    );
  });

  it("rejects a sibling folder that shares the DATA_DIR prefix", () => {
    expect(() => lib.resolveSafePath("../Data-other/x.mp4")).toThrow();
  });

  it("rejects null bytes", () => {
    expect(() => lib.resolveSafePath("Course/a\0.mp4")).toThrow();
  });
});

describe("resolveSafeRealPath", () => {
  it("rejects a symlink that points outside DATA_DIR", async () => {
    await expect(lib.resolveSafeRealPath("Course/escape.mp4")).rejects.toThrow();
  });

  it("allows a symlink that points inside DATA_DIR", async () => {
    await expect(lib.resolveSafeRealPath("inside.mp4")).resolves.toMatch(/01 Intro\.mp4$/);
  });

  it("rejects a missing file", async () => {
    await expect(lib.resolveSafeRealPath("Course/missing.mp4")).rejects.toThrow();
  });
});
