import { watch, type FSWatcher } from "node:fs";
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

/** Folder structure as scanned from disk, before progress is merged in. */
type ScannedNode =
  | { type: "folder"; name: string; path: string; children: ScannedNode[] }
  | { type: "video"; name: string; path: string; ext: string };

async function scanDir(absDir: string, relDir: string): Promise<ScannedNode[]> {
  let entries;
  try {
    entries = await fs.readdir(absDir, { withFileTypes: true });
  } catch {
    return [];
  }

  const scanned = await Promise.all(
    entries.map(async (entry): Promise<ScannedNode | null> => {
      if (entry.name.startsWith(".")) return null;
      const relPath = relDir ? `${relDir}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        const children = await scanDir(path.join(absDir, entry.name), relPath);
        return children.length > 0 ? { type: "folder", name: entry.name, path: relPath, children } : null;
      }
      if (entry.isFile()) {
        const ext = path.extname(entry.name).toLowerCase();
        if (!VIDEO_EXTENSIONS.has(ext)) return null;
        // Slice rather than path.basename(name, ext): ext is lower-cased, the file name may not be.
        return { type: "video", name: entry.name.slice(0, -ext.length), path: relPath, ext };
      }
      return null;
    }),
  );

  const nodes = scanned.filter((n): n is ScannedNode => n !== null);
  nodes.sort((a, b) => naturalCompare(a.name, b.name));
  return nodes;
}

type LibraryCache = {
  dataDir: string;
  scan: Promise<ScannedNode[]> | null;
  videoPaths: Set<string>;
  watcher: FSWatcher | null;
};

// Kept on globalThis so the page and every route handler share one cache, and
// so dev-mode module reloads don't leak file watchers.
const globalCache = globalThis as typeof globalThis & { __courseLibrary?: LibraryCache };

function getCache(): LibraryCache {
  const existing = globalCache.__courseLibrary;
  if (existing && existing.dataDir === DATA_DIR) return existing;
  existing?.watcher?.close();
  const cache: LibraryCache = { dataDir: DATA_DIR, scan: null, videoPaths: new Set(), watcher: null };
  globalCache.__courseLibrary = cache;
  return cache;
}

/** Drops the cached scan whenever anything under DATA_DIR changes. Best effort: not every platform or drive supports recursive watching. */
function startWatching(cache: LibraryCache) {
  if (cache.watcher) return;
  try {
    cache.watcher = watch(cache.dataDir, { recursive: true, persistent: false }, () => {
      cache.scan = null;
    });
    cache.watcher.on("error", () => {
      cache.watcher?.close();
      cache.watcher = null;
    });
  } catch {
    cache.watcher = null;
  }
}

function collectVideoPaths(nodes: ScannedNode[], out: Set<string>): Set<string> {
  for (const node of nodes) {
    if (node.type === "video") out.add(node.path);
    else collectVideoPaths(node.children, out);
  }
  return out;
}

/**
 * Returns the scanned folder structure, scanning DATA_DIR only when there is no
 * cached result, the watcher saw a change, or `refresh` is true.
 */
async function getScan(refresh = false): Promise<ScannedNode[]> {
  const cache = getCache();
  if (refresh || !cache.scan) {
    startWatching(cache);
    const scan = scanDir(cache.dataDir, "");
    cache.scan = scan;
    const nodes = await scan;
    if (cache.scan === scan) cache.videoPaths = collectVideoPaths(nodes, new Set());
    return nodes;
  }
  return cache.scan;
}

/** True if `relPath` is a video in the library. */
export async function isKnownVideo(relPath: string): Promise<boolean> {
  await getScan();
  return getCache().videoPaths.has(relPath);
}

function withProgress(nodes: ScannedNode[], progress: ProgressMap): TreeNode[] {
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

/** Returns the library tree with saved progress merged in. Pass `refresh` to rescan the disk. */
export async function buildTree(progress: ProgressMap, options: { refresh?: boolean } = {}): Promise<TreeNode[]> {
  return withProgress(await getScan(options.refresh), progress);
}
