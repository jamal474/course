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

/** Resolves a relative "/"-separated path against DATA_DIR, rejecting traversal outside it. */
export function resolveSafePath(relPath: string): string {
  const segments = relPath.split("/").filter(Boolean);
  const resolved = path.resolve(DATA_DIR, ...segments);
  const rootWithSep = DATA_DIR.endsWith(path.sep) ? DATA_DIR : DATA_DIR + path.sep;
  if (resolved !== DATA_DIR && !resolved.startsWith(rootWithSep)) {
    throw new Error("Path traversal detected");
  }
  return resolved;
}
