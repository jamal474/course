// Watch progress for the browser-only mode, kept in localStorage, plus export and import
// so it can be backed up or moved to another browser.
import type { ProgressMap, VideoProgress } from "./types";

const PROGRESS_KEY = "course-app:progress";
const EXPORT_APP = "course-library";

export type ProgressExport = {
  app: typeof EXPORT_APP;
  version: 1;
  exportedAt: string;
  progress: ProgressMap;
};

export function loadBrowserProgress(): ProgressMap {
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    return raw ? sanitizeProgress(JSON.parse(raw)) : {};
  } catch {
    return {};
  }
}

export function saveBrowserProgress(progress: ProgressMap): boolean {
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
    return true;
  } catch {
    return false;
  }
}

export function toExport(progress: ProgressMap, now = new Date()): ProgressExport {
  return { app: EXPORT_APP, version: 1, exportedAt: now.toISOString(), progress };
}

function isProgress(value: unknown): value is VideoProgress {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.position === "number" &&
    Number.isFinite(v.position) &&
    typeof v.duration === "number" &&
    Number.isFinite(v.duration) &&
    typeof v.completed === "boolean"
  );
}

/** Keeps only well-formed entries. */
export function sanitizeProgress(value: unknown): ProgressMap {
  const out: ProgressMap = {};
  if (!value || typeof value !== "object" || Array.isArray(value)) return out;
  for (const [path, entry] of Object.entries(value)) {
    if (!isProgress(entry)) continue;
    const updatedAt = typeof (entry as { updatedAt?: unknown }).updatedAt === "string" ? entry.updatedAt : "";
    out[path] = { position: entry.position, duration: entry.duration, completed: entry.completed, updatedAt };
  }
  return out;
}

/**
 * Reads an exported file. Also accepts the self-hosted server's `.data/progress.json`,
 * which is a bare progress map, so progress can move from the server to the browser.
 */
export function parseImport(text: string): ProgressMap {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("This file is not valid JSON.");
  }
  const wrapped = data && typeof data === "object" && (data as { app?: unknown }).app === EXPORT_APP;
  const progress = sanitizeProgress(wrapped ? (data as ProgressExport).progress : data);
  if (Object.keys(progress).length === 0) throw new Error("No progress found in this file.");
  return progress;
}

/** Merges imported progress into the current progress, keeping whichever entry was updated last. */
export function mergeProgress(current: ProgressMap, incoming: ProgressMap): ProgressMap {
  const merged: ProgressMap = { ...current };
  for (const [path, entry] of Object.entries(incoming)) {
    const existing = merged[path];
    if (!existing || (entry.updatedAt || "") >= (existing.updatedAt || "")) merged[path] = entry;
  }
  return merged;
}
