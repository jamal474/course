import { realpath } from "node:fs/promises";
import path from "node:path";

// The course video library lives one level up from the webapp, in `Data/`.
// Override with DATA_DIR env var if the library is moved elsewhere.
export const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.resolve(process.cwd(), "..", "Data");

export const VIDEO_EXTENSIONS = new Set([
  ".mp4",
  ".m4v",
  ".mov",
  ".webm",
  ".mkv",
  ".avi",
]);

export const SUBTITLE_EXTENSIONS = new Set([".vtt", ".srt"]);

export function mimeForExt(ext: string): string {
  switch (ext) {
    case ".mp4":
      return "video/mp4";
    case ".m4v":
      return "video/x-m4v";
    case ".mov":
      return "video/quicktime";
    case ".webm":
      return "video/webm";
    case ".mkv":
      return "video/x-matroska";
    case ".avi":
      return "video/x-msvideo";
    default:
      return "application/octet-stream";
  }
}

function isInside(root: string, target: string): boolean {
  const rootWithSep = root.endsWith(path.sep) ? root : root + path.sep;
  return target === root || target.startsWith(rootWithSep);
}

/** Resolves a relative "/"-separated path against DATA_DIR, rejecting traversal outside it. */
export function resolveSafePath(relPath: string): string {
  if (relPath.includes("\0")) throw new Error("Invalid path");
  const segments = relPath.split("/").filter(Boolean);
  const resolved = path.resolve(DATA_DIR, ...segments);
  if (!isInside(DATA_DIR, resolved)) {
    throw new Error("Path traversal detected");
  }
  return resolved;
}

/**
 * Like `resolveSafePath`, but also follows symlinks and rejects any path whose
 * real location is outside DATA_DIR. Throws if the file does not exist.
 */
export async function resolveSafeRealPath(relPath: string): Promise<string> {
  const resolved = resolveSafePath(relPath);
  const [realRoot, realTarget] = await Promise.all([realpath(DATA_DIR), realpath(resolved)]);
  if (!isInside(realRoot, realTarget)) {
    throw new Error("Path traversal detected");
  }
  return realTarget;
}
