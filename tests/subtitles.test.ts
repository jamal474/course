import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { srtToVtt } from "@/lib/subtitles";
import { findVideo } from "@/lib/tree-utils";
import type { TreeNode } from "@/lib/types";
import { makeTempTree, removeTree } from "./helpers";

const SRT = "\uFEFF1\r\n00:00:01,000 --> 00:00:02,500\r\nHello\r\n\r\n2\r\n00:00:03,000 --> 00:00:04,000\r\nWorld\r\n";

describe("srtToVtt", () => {
  it("adds the header, fixes timestamps, line endings and the BOM", () => {
    expect(srtToVtt(SRT)).toBe(
      "WEBVTT\n\n1\n00:00:01.000 --> 00:00:02.500\nHello\n\n2\n00:00:03.000 --> 00:00:04.000\nWorld\n",
    );
  });

  it("leaves commas in the text alone", () => {
    expect(srtToVtt("1\n00:00:01,000 --> 00:00:02,000\nWell, 12:00:00,000 hm")).toContain("Well, 12:00:00.000 hm");
  });
});

let base: string;
let tree: TreeNode[];
let GET: typeof import("@/app/api/subtitles/[...path]/route").GET;

beforeAll(async () => {
  base = await makeTempTree({
    "Data/Course/01 Intro.mp4": "",
    "Data/Course/01 Intro.srt": SRT,
    "Data/Course/01 Intro.en.vtt": "WEBVTT\n\n00:00.000 --> 00:01.000\nHi\n",
    "Data/Course/01 Intro.en.srt": SRT,
    "Data/Course/01 Intro.es-MX.srt": SRT,
    "Data/Course/01 Intro extra.srt": SRT,
    "Data/Course/02 Next.mp4": "",
    "Data/Course/notes.txt": "not a subtitle",
  });
  vi.stubEnv("DATA_DIR", path.join(base, "Data"));
  vi.resetModules();
  const { buildTree } = await import("@/lib/scan");
  tree = await buildTree({});
  ({ GET } = await import("@/app/api/subtitles/[...path]/route"));
});

afterAll(async () => {
  vi.unstubAllEnvs();
  await removeTree(base);
});

describe("subtitle discovery", () => {
  it("finds same-name and language-tagged files, preferring .vtt per language", () => {
    expect(findVideo(tree, "Course/01 Intro.mp4")?.subtitles).toEqual([
      { path: "Course/01 Intro.srt", lang: null, label: "Subtitles" },
      { path: "Course/01 Intro.en.vtt", lang: "en", label: "EN" },
      { path: "Course/01 Intro.es-MX.srt", lang: "es-MX", label: "ES-MX" },
    ]);
  });

  it("returns no tracks for a video without subtitles", () => {
    expect(findVideo(tree, "Course/02 Next.mp4")?.subtitles).toEqual([]);
  });
});

describe("GET /api/subtitles/[...path]", () => {
  const get = (segments: string[]) =>
    GET(new Request("http://localhost/api/subtitles/x"), { params: Promise.resolve({ path: segments }) });

  it("serves .srt converted to WebVTT", async () => {
    const res = await get(["Course", "01%20Intro.srt"]);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("text/vtt; charset=utf-8");
    expect(await res.text()).toMatch(/^WEBVTT\n\n1\n00:00:01\.000/);
  });

  it("serves .vtt as is", async () => {
    expect(await (await get(["Course", "01 Intro.en.vtt"])).text()).toContain("Hi");
  });

  it("refuses other files, traversal and missing files", async () => {
    expect((await get(["Course", "notes.txt"])).status).toBe(400);
    expect((await get(["..", "other.srt"])).status).toBe(400);
    expect((await get(["Course", "missing.srt"])).status).toBe(404);
  });
});
