import { rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { flattenVideos } from "@/lib/tree-utils";
import { makeTempTree, removeTree } from "./helpers";

let base: string;
let scan: typeof import("@/lib/scan");
let progressRoute: typeof import("@/app/api/progress/route");

beforeAll(async () => {
  base = await makeTempTree({ "Data/Course/01 Intro.mp4": "" });
  vi.stubEnv("DATA_DIR", path.join(base, "Data"));
  vi.spyOn(process, "cwd").mockReturnValue(base);
  vi.resetModules();
  scan = await import("@/lib/scan");
  progressRoute = await import("@/app/api/progress/route");
});

afterAll(async () => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  await removeTree(base);
});

const videoPaths = async (refresh = false) =>
  flattenVideos(await scan.buildTree({}, { refresh })).map((v) => v.path);

describe("library cache", () => {
  it("rescans on refresh and picks up new and deleted files", async () => {
    expect(await videoPaths()).toEqual(["Course/01 Intro.mp4"]);
    await writeFile(path.join(base, "Data", "Course", "02 Next.mp4"), "");
    expect(await videoPaths(true)).toEqual(["Course/01 Intro.mp4", "Course/02 Next.mp4"]);
    await rm(path.join(base, "Data", "Course", "02 Next.mp4"));
    expect(await videoPaths(true)).toEqual(["Course/01 Intro.mp4"]);
  });

  it("knows which paths are videos in the library", async () => {
    expect(await scan.isKnownVideo("Course/01 Intro.mp4")).toBe(true);
    expect(await scan.isKnownVideo("Course/nope.mp4")).toBe(false);
    expect(await scan.isKnownVideo("Course")).toBe(false);
  });
});

describe("POST /api/progress", () => {
  const post = (body: string) =>
    progressRoute.POST(new Request("http://localhost/api/progress", { method: "POST", body }));

  it("saves progress for a known video", async () => {
    const res = await post(JSON.stringify({ path: "Course/01 Intro.mp4", position: 12, duration: 60 }));
    expect(res.status).toBe(200);
    expect((await res.json()).progress).toMatchObject({ position: 12, duration: 60 });
  });

  it("rejects a path that isn't a video in the library", async () => {
    expect((await post(JSON.stringify({ path: "../../etc/passwd", position: 1 }))).status).toBe(404);
  });

  it("rejects invalid JSON, a missing path and oversized bodies", async () => {
    expect((await post("{not json")).status).toBe(400);
    expect((await post(JSON.stringify({ position: 1 }))).status).toBe(400);
    expect((await post(JSON.stringify({ path: "x".repeat(10_000) }))).status).toBe(413);
  });
});
