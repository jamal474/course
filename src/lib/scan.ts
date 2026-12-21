import { watch, type FSWatcher } from "node:fs";
import { promises as fs } from "node:fs";
import path from "node:path";
import { DATA_DIR } from "./data-dir";
import { collectVideoPaths, sortNodes, videoNode, withProgress, type ScannedNode } from "./library-core";
import type { ProgressMap, TreeNode } from "./types";

async function scanDir(absDir: string, relDir: string): Promise<ScannedNode[]> {
  let entries;
  try {
    entries = await fs.readdir(absDir, { withFileTypes: true });
  } catch {
    return [];
  }

  const fileNames = entries.filter((e) => e.isFile()).map((e) => e.name);

  const scanned = await Promise.all(
    entries.map(async (entry): Promise<ScannedNode | null> => {
      if (entry.name.startsWith(".")) return null;
      const relPath = relDir ? `${relDir}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        const children = await scanDir(path.join(absDir, entry.name), relPath);
        return children.length > 0 ? { type: "folder", name: entry.name, path: relPath, children } : null;
      }
      if (entry.isFile()) return videoNode(entry.name, fileNames, relDir);
      return null;
    }),
  );

  return sortNodes(scanned.filter((n): n is ScannedNode => n !== null));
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

/** Returns the library tree with saved progress merged in. Pass `refresh` to rescan the disk. */
export async function buildTree(progress: ProgressMap, options: { refresh?: boolean } = {}): Promise<TreeNode[]> {
  return withProgress(await getScan(options.refresh), progress);
}
