import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { ancestorPaths, applyProgress, continueWatching, filterTree, findVideo, flattenVideos } from "@/lib/tree-utils";
import type { FolderNode, TreeNode, VideoNode, VideoProgress } from "@/lib/types";
import { makeTempTree, removeTree } from "./helpers";

let base: string;
let tree: TreeNode[];

beforeAll(async () => {
  base = await makeTempTree({
    "Course/10_Advanced/01 Deep dive.mp4": "",
    "Course/2_Basics/02 Second.webm": "",
    "Course/2_Basics/01 First.mp4": "",
    "Course/2_Basics/notes.pdf": "",
    "Course/2_Basics/.hidden.mp4": "",
    "Course/Empty/readme.txt": "",
    "Course/3_Extra/clip.MOV": "",
  });
  vi.stubEnv("DATA_DIR", base);
  vi.resetModules();
  const { buildTree } = await import("@/lib/scan");
  tree = await buildTree({ "Course/2_Basics/01 First.mp4": { position: 5, duration: 5, completed: true, updatedAt: "" } });
});

afterAll(async () => {
  vi.unstubAllEnvs();
  await removeTree(base);
});

const course = () => tree[0] as FolderNode;

describe("buildTree", () => {
  it("sorts folders naturally by numeric prefix", () => {
    expect(course().children.map((n) => n.name)).toEqual(["2_Basics", "3_Extra", "10_Advanced"]);
  });

  it("lists only visible video files, matching extensions case-insensitively", () => {
    expect(flattenVideos(tree).map((v) => v.path)).toEqual([
      "Course/2_Basics/01 First.mp4",
      "Course/2_Basics/02 Second.webm",
      "Course/3_Extra/clip.MOV",
      "Course/10_Advanced/01 Deep dive.mp4",
    ]);
  });

  it("skips folders with no videos", () => {
    expect(course().children.some((n) => n.name === "Empty")).toBe(false);
  });

  it("counts total and completed videos at every level", () => {
    expect(course()).toMatchObject({ totalVideos: 4, completedVideos: 1 });
    expect(course().children[0]).toMatchObject({ totalVideos: 2, completedVideos: 1 });
  });
});

describe("applyProgress", () => {
  it("updates the video and recounts its ancestors without touching other branches", () => {
    const next = applyProgress(tree, "Course/10_Advanced/01 Deep dive.mp4", {
      position: 1,
      duration: 1,
      completed: true,
      updatedAt: "",
    });
    const nextCourse = next[0] as FolderNode;
    expect(nextCourse.completedVideos).toBe(2);
    expect(nextCourse.children[2]).toMatchObject({ completedVideos: 1 });
    expect(nextCourse.children[0]).toBe(course().children[0]);
  });
});

describe("filterTree", () => {
  it("returns the tree unchanged for an empty query", () => {
    expect(filterTree(tree, "  ")).toBe(tree);
  });

  it("keeps matching videos and the folders that lead to them", () => {
    const result = filterTree(tree, "deep");
    expect(flattenVideos(result).map((v) => v.name)).toEqual(["01 Deep dive"]);
  });

  it("keeps a whole folder when the folder name matches", () => {
    const result = filterTree(tree, "basics");
    expect(flattenVideos(result)).toHaveLength(2);
  });
});

describe("findVideo", () => {
  it("finds a video by path and returns null for anything else", () => {
    expect(findVideo(tree, "Course/3_Extra/clip.MOV")?.name).toBe("clip");
    expect(findVideo(tree, "Course/3_Extra")).toBeNull();
    expect(findVideo(tree, "Course/3_Extra/missing.mp4")).toBeNull();
  });
});

describe("ancestorPaths", () => {
  it("lists each parent folder path", () => {
    expect(ancestorPaths("a/b/c.mp4")).toEqual(["a", "a/b"]);
    expect(ancestorPaths("c.mp4")).toEqual([]);
  });
});

describe("continueWatching", () => {
  const video = (path: string, progress: Partial<VideoProgress> | null): VideoNode => ({
    type: "video",
    name: path.split("/").pop()!,
    path,
    ext: ".mp4",
    subtitles: [],
    progress: progress
      ? { position: 0, duration: 100, completed: false, updatedAt: "2026-01-01T00:00:00Z", ...progress }
      : null,
  });
  const course = (name: string, videos: VideoNode[]): FolderNode => ({
    type: "folder",
    name,
    path: name,
    children: videos,
    totalVideos: videos.length,
    completedVideos: videos.filter((v) => v.progress?.completed).length,
  });

  it("resumes the most recently watched video, newest course first", () => {
    const a = course("A", [video("A/1", { updatedAt: "2026-01-02" }), video("A/2", null)]);
    const b = course("B", [video("B/1", { updatedAt: "2026-01-01" }), video("B/2", { updatedAt: "2026-01-05" })]);
    const result = continueWatching([a, b]);
    expect(result.map((r) => r.video.path)).toEqual(["B/2", "A/1"]);
  });

  it("moves on to the next unfinished video when the last one was finished", () => {
    const a = course("A", [
      video("A/1", { completed: true, updatedAt: "2026-01-03" }),
      video("A/2", { completed: true, updatedAt: "2026-01-01" }),
      video("A/3", null),
    ]);
    expect(continueWatching([a])[0].video.path).toBe("A/3");
  });

  it("skips courses never started or fully finished", () => {
    const fresh = course("Fresh", [video("Fresh/1", null)]);
    const done = course("Done", [video("Done/1", { completed: true })]);
    expect(continueWatching([fresh, done])).toEqual([]);
  });
});
