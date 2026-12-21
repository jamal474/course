// Library logic shared by the server scanner and the browser-only mode.
// Must not import Node.js modules: it is bundled for the browser too.
import type { FolderNode, ProgressMap, SubtitleTrack, TreeNode, VideoNode } from "./types";

export const VIDEO_EXTENSIONS = new Set([".mp4", ".m4v", ".mov", ".webm", ".mkv", ".avi"]);

export const SUBTITLE_EXTENSIONS = new Set([".vtt", ".srt"]);

/** Lower-cased extension including the dot ("Intro.MP4" -> ".mp4"), or "" when there is none. */
export function extname(fileName: string): string {
  const dot = fileName.lastIndexOf(".");
  return dot > 0 ? fileName.slice(dot).toLowerCase() : "";
}

/** Natural sort: "2_Foo" before "10_Foo", falls back to locale compare. */
export function naturalCompare(a: string, b: string): number {
  const numA = /^(\d+)/.exec(a);
  const numB = /^(\d+)/.exec(b);
  if (numA && numB) {
    const diff = parseInt(numA[1], 10) - parseInt(numB[1], 10);
    if (diff !== 0) return diff;
  }
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
}

/** Folder structure as scanned, before progress is merged in. */
export type ScannedNode =
  | { type: "folder"; name: string; path: string; children: ScannedNode[] }
  | { type: "video"; name: string; path: string; ext: string; subtitles: SubtitleTrack[] };

/**
 * Finds subtitle files next to a video: "Intro.srt", "Intro.vtt" or "Intro.<lang>.srt".
 * `files` are the other file names in the same folder.
 */
export function findSubtitles(videoName: string, files: string[], relDir: string): SubtitleTrack[] {
  const tracks: SubtitleTrack[] = [];
  for (const file of files) {
    const ext = extname(file);
    if (!SUBTITLE_EXTENSIONS.has(ext)) continue;
    const stem = file.slice(0, -ext.length);
    let lang: string | null = null;
    if (stem !== videoName) {
      if (!stem.startsWith(`${videoName}.`)) continue;
      lang = stem.slice(videoName.length + 1);
      if (!/^[A-Za-z]{2,3}([-_][A-Za-z0-9]{2,8})*$/.test(lang)) continue;
    }
    tracks.push({
      path: relDir ? `${relDir}/${file}` : file,
      lang,
      label: lang ? lang.toUpperCase() : "Subtitles",
    });
  }
  // Prefer WebVTT when both formats exist for the same language.
  const byLang = new Map<string, SubtitleTrack>();
  for (const track of tracks.sort((a, b) => a.path.localeCompare(b.path))) {
    const key = track.lang ?? "";
    const existing = byLang.get(key);
    if (!existing || track.path.toLowerCase().endsWith(".vtt")) byLang.set(key, track);
  }
  // Untagged file first, then by language.
  return [...byLang.values()].sort((a, b) => (a.lang ?? "").localeCompare(b.lang ?? ""));
}

/** Returns a video node for `fileName`, or null if it is not a supported video. */
export function videoNode(fileName: string, siblingFiles: string[], relDir: string): ScannedNode | null {
  const ext = extname(fileName);
  if (!VIDEO_EXTENSIONS.has(ext)) return null;
  // Slice rather than lower-casing: ext is lower-cased, the file name may not be.
  const name = fileName.slice(0, -ext.length);
  const relPath = relDir ? `${relDir}/${fileName}` : fileName;
  return { type: "video", name, path: relPath, ext, subtitles: findSubtitles(name, siblingFiles, relDir) };
}

export function sortNodes(nodes: ScannedNode[]): ScannedNode[] {
  return nodes.sort((a, b) => naturalCompare(a.name, b.name));
}

export function collectVideoPaths(nodes: ScannedNode[], out: Set<string>): Set<string> {
  for (const node of nodes) {
    if (node.type === "video") out.add(node.path);
    else collectVideoPaths(node.children, out);
  }
  return out;
}

/** Merges saved progress into a scanned tree and computes per-folder totals. */
export function withProgress(nodes: ScannedNode[], progress: ProgressMap): TreeNode[] {
  return nodes.map((node) => {
    if (node.type === "video") {
      const video: VideoNode = { ...node, progress: progress[node.path] ?? null };
      return video;
    }
    const children = withProgress(node.children, progress);
    const folder: FolderNode = { ...node, children, totalVideos: 0, completedVideos: 0 };
    for (const child of children) {
      if (child.type === "video") {
        folder.totalVideos += 1;
        if (child.progress?.completed) folder.completedVideos += 1;
      } else {
        folder.totalVideos += child.totalVideos;
        folder.completedVideos += child.completedVideos;
      }
    }
    return folder;
  });
}
