import { promises as fs } from "node:fs";
import path from "node:path";
import { DATA_DIR, VIDEO_EXTENSIONS } from "./data-dir";
import type { FolderNode, ProgressMap, TreeNode, VideoNode } from "./types";

/** Natural sort: "2_Foo" before "10_Foo", falls back to locale compare. */
function naturalCompare(a: string, b: string): number {
  const numA = /^(\d+)/.exec(a);
  const numB = /^(\d+)/.exec(b);
  if (numA && numB) {
    const diff = parseInt(numA[1], 10) - parseInt(numB[1], 10);
    if (diff !== 0) return diff;
  }
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
}

/** Scans DATA_DIR into a tree and merges in saved progress (leaves progress on video nodes, then recomputes folder aggregates). */
export async function buildTree(progress: ProgressMap): Promise<TreeNode[]> {
  const nodes = await scanDirWithProgress(DATA_DIR, "", progress);
  return nodes;
}

async function scanDirWithProgress(
  absDir: string,
  relDir: string,
  progress: ProgressMap,
): Promise<TreeNode[]> {
  let entries;
  try {
    entries = await fs.readdir(absDir, { withFileTypes: true });
  } catch {
    return [];
  }

  const nodes: TreeNode[] = [];

  for (const entry of entries) {
    if (entry.name.startsWith(".")) continue;
    const relPath = relDir ? `${relDir}/${entry.name}` : entry.name;
    const absPath = path.join(absDir, entry.name);

    if (entry.isDirectory()) {
      const children = await scanDirWithProgress(absPath, relPath, progress);
      if (children.length === 0) continue;
      const folder: FolderNode = {
        type: "folder",
        name: entry.name,
        path: relPath,
        children,
        totalVideos: 0,
        completedVideos: 0,
      };
      for (const child of children) {
        if (child.type === "video") {
          folder.totalVideos += 1;
          if (child.progress?.completed) folder.completedVideos += 1;
        } else {
          folder.totalVideos += child.totalVideos;
          folder.completedVideos += child.completedVideos;
        }
      }
      nodes.push(folder);
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      if (!VIDEO_EXTENSIONS.has(ext)) continue;
      const video: VideoNode = {
        type: "video",
        name: path.basename(entry.name, ext),
        path: relPath,
        ext,
        progress: progress[relPath] ?? null,
      };
      nodes.push(video);
    }
  }

  nodes.sort((a, b) => naturalCompare(a.name, b.name));
  return nodes;
}
