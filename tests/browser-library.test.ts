import { describe, expect, it } from "vitest";
import { buildBrowserLibrary, libraryFromFileList, treeFromPaths } from "@/lib/browser-library";
import type { ScannedNode } from "@/lib/library-core";

const names = (nodes: ScannedNode[]) => nodes.map((n) => n.name);

function fakeFile(relativePath: string): File {
  const file = new File([""], relativePath.split("/").pop()!);
  Object.defineProperty(file, "webkitRelativePath", { value: relativePath });
  return file;
}

describe("treeFromPaths", () => {
  const tree = treeFromPaths([
    "Course/10_Advanced/01 Deep dive.mp4",
    "Course/2_Basics/02 Second.webm",
    "Course/2_Basics/01 First.mp4",
    "Course/2_Basics/01 First.en.srt",
    "Course/2_Basics/notes.pdf",
    "Course/2_Basics/.hidden.mp4",
    "Course/.git/x.mp4",
    "Course/Empty/readme.txt",
    "Course/3_Extra/clip.MOV",
  ]);
  const course = tree[0] as Extract<ScannedNode, { type: "folder" }>;

  it("matches the server scan: natural order, no hidden files or empty folders", () => {
    expect(names(tree)).toEqual(["Course"]);
    expect(names(course.children)).toEqual(["2_Basics", "3_Extra", "10_Advanced"]);
    const basics = course.children[0] as Extract<ScannedNode, { type: "folder" }>;
    expect(names(basics.children)).toEqual(["01 First", "02 Second"]);
  });

  it("finds subtitles next to videos and keeps the original extension case", () => {
    const basics = course.children[0] as Extract<ScannedNode, { type: "folder" }>;
    const first = basics.children[0] as Extract<ScannedNode, { type: "video" }>;
    expect(first.subtitles).toEqual([{ path: "Course/2_Basics/01 First.en.srt", lang: "en", label: "EN" }]);
    const extra = course.children[1] as Extract<ScannedNode, { type: "folder" }>;
    expect(extra.children[0]).toMatchObject({ name: "clip", ext: ".mov", path: "Course/3_Extra/clip.MOV" });
  });
});

describe("buildBrowserLibrary", () => {
  const file = (path: string) => ({ path, file: new File([""], path.split("/").pop()!) });

  it("treats subfolders of the picked folder as courses", () => {
    const lib = buildBrowserLibrary("Videos", [file("A/1.mp4"), file("B/1.mp4"), file("B/notes.txt")]);
    expect(names(lib.nodes)).toEqual(["A", "B"]);
    expect([...lib.files.keys()].sort()).toEqual(["A/1.mp4", "B/1.mp4"]);
  });

  it("makes a single course when the picked folder holds videos directly", () => {
    const lib = buildBrowserLibrary("Python", [file("01 Intro.mp4"), file("02_Loops/01 For.mp4")]);
    expect(names(lib.nodes)).toEqual(["Python"]);
    expect(lib.files.has("Python/01 Intro.mp4")).toBe(true);
    expect(lib.files.has("Python/02_Loops/01 For.mp4")).toBe(true);
  });
});

describe("libraryFromFileList", () => {
  it("strips the picked folder's name from webkitdirectory paths", () => {
    const lib = libraryFromFileList([fakeFile("Data/Course/1.mp4"), fakeFile("Data/Course/1.vtt")]);
    expect(lib.rootName).toBe("Data");
    expect(names(lib.nodes)).toEqual(["Course"]);
    expect([...lib.files.keys()].sort()).toEqual(["Course/1.mp4", "Course/1.vtt"]);
  });
});
