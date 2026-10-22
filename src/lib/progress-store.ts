import { promises as fs } from "node:fs";
import path from "node:path";
import type { ProgressMap, VideoProgress } from "./types";

const STORE_DIR = path.resolve(process.cwd(), ".data");
const STORE_FILE = path.join(STORE_DIR, "progress.json");

// Serializes reads/writes so concurrent progress updates never clobber each other.
let queue: Promise<unknown> = Promise.resolve();
function enqueue<T>(fn: () => Promise<T>): Promise<T> {
  const result = queue.then(fn, fn);
  queue = result.catch(() => undefined);
  return result;
}

async function readStoreRaw(): Promise<ProgressMap> {
  try {
    const raw = await fs.readFile(STORE_FILE, "utf-8");
    return JSON.parse(raw) as ProgressMap;
  } catch {
    return {};
  }
}

async function writeStoreRaw(data: ProgressMap): Promise<void> {
  await fs.mkdir(STORE_DIR, { recursive: true });
  const tmpFile = `${STORE_FILE}.${process.pid}.tmp`;
  await fs.writeFile(tmpFile, JSON.stringify(data, null, 2), "utf-8");
  await fs.rename(tmpFile, STORE_FILE);
}

export function readProgress(): Promise<ProgressMap> {
  return enqueue(readStoreRaw);
}

export function upsertProgress(
  videoPath: string,
  update: Partial<Omit<VideoProgress, "updatedAt">>,
): Promise<VideoProgress> {
  return enqueue(async () => {
    const data = await readStoreRaw();
    const existing = data[videoPath];
    const next: VideoProgress = {
      position: update.position ?? existing?.position ?? 0,
      duration: update.duration ?? existing?.duration ?? 0,
      completed: update.completed ?? existing?.completed ?? false,
      updatedAt: new Date().toISOString(),
    };
    data[videoPath] = next;
    await writeStoreRaw(data);
    return next;
  });
}
