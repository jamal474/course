import { promises as fs, mkdirSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { ProgressMap, VideoProgress } from "./types";

// Where watch progress is saved. Override with PROGRESS_DIR (the Docker image uses /config).
const STORE_DIR = process.env.PROGRESS_DIR
  ? path.resolve(process.env.PROGRESS_DIR)
  : path.resolve(process.cwd(), ".data");
const STORE_FILE = path.join(STORE_DIR, "progress.json");
const WRITE_DELAY_MS = 1000;

type Store = {
  file: string;
  data: Promise<ProgressMap> | null;
  /** Set once the file has been read, so the exit handler can save synchronously. */
  loaded: ProgressMap | null;
  dirty: boolean;
  timer: ReturnType<typeof setTimeout> | null;
  writing: Promise<void>;
  exitHooked: boolean;
};

// Shared across the page and route handlers, which can load this module separately.
const globalStore = globalThis as typeof globalThis & { __courseProgress?: Store };

function getStore(): Store {
  const existing = globalStore.__courseProgress;
  if (existing && existing.file === STORE_FILE) return existing;
  const store: Store = { file: STORE_FILE, data: null, loaded: null, dirty: false, timer: null, writing: Promise.resolve(), exitHooked: false };
  globalStore.__courseProgress = store;
  return store;
}

async function readFromDisk(): Promise<ProgressMap> {
  try {
    return JSON.parse(await fs.readFile(STORE_FILE, "utf-8")) as ProgressMap;
  } catch {
    return {};
  }
}

/** Loads the progress file once; after that, progress is served from memory. */
function load(store: Store): Promise<ProgressMap> {
  store.data ??= readFromDisk().then((data) => (store.loaded = data));
  return store.data;
}

async function writeToDisk(data: ProgressMap): Promise<void> {
  await fs.mkdir(STORE_DIR, { recursive: true });
  const tmpFile = `${STORE_FILE}.${process.pid}.tmp`;
  await fs.writeFile(tmpFile, JSON.stringify(data), "utf-8");
  await fs.rename(tmpFile, STORE_FILE);
}

/** Writes the current progress to disk now. Writes never overlap. */
export function flushProgress(): Promise<void> {
  const store = getStore();
  if (store.timer) {
    clearTimeout(store.timer);
    store.timer = null;
  }
  const data = store.loaded;
  if (!data || !store.dirty) return store.writing;
  store.dirty = false;
  store.writing = store.writing
    .then(() => writeToDisk(data))
    .catch((err) => {
      store.dirty = true;
      console.error("Failed to save progress:", err);
    });
  return store.writing;
}

/**
 * Saves pending progress when the server stops. Next.js calls process.exit on
 * SIGINT/SIGTERM, which only runs synchronous "exit" listeners, so this writes synchronously.
 */
function hookExit(store: Store) {
  if (store.exitHooked) return;
  store.exitHooked = true;
  process.once("exit", () => {
    if (!store.dirty || !store.loaded) return;
    try {
      mkdirSync(STORE_DIR, { recursive: true });
      const tmpFile = `${STORE_FILE}.${process.pid}.tmp`;
      writeFileSync(tmpFile, JSON.stringify(store.loaded), "utf-8");
      renameSync(tmpFile, STORE_FILE);
    } catch {
      // Nothing more can be done while exiting.
    }
  });
}

/** Batches writes: many saves within WRITE_DELAY_MS become one file write. */
function scheduleWrite(store: Store) {
  hookExit(store);
  if (store.timer) return;
  store.timer = setTimeout(() => {
    store.timer = null;
    void flushProgress();
  }, WRITE_DELAY_MS);
}

export async function readProgress(): Promise<ProgressMap> {
  return { ...(await load(getStore())) };
}

export async function upsertProgress(
  videoPath: string,
  update: Partial<Omit<VideoProgress, "updatedAt">>,
): Promise<VideoProgress> {
  const store = getStore();
  const data = await load(store);
  const existing = data[videoPath];
  const next: VideoProgress = {
    position: update.position ?? existing?.position ?? 0,
    duration: update.duration ?? existing?.duration ?? 0,
    completed: update.completed ?? existing?.completed ?? false,
    updatedAt: new Date().toISOString(),
  };
  data[videoPath] = next;
  store.dirty = true;
  scheduleWrite(store);
  return next;
}
