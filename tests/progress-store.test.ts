import { readFile } from "node:fs/promises";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { makeTempTree, removeTree } from "./helpers";

let dir: string;
let store: typeof import("@/lib/progress-store");

beforeAll(async () => {
  dir = await makeTempTree({});
  vi.spyOn(process, "cwd").mockReturnValue(dir);
  vi.resetModules();
  store = await import("@/lib/progress-store");
});

afterAll(async () => {
  vi.restoreAllMocks();
  await removeTree(dir);
});

describe("progress store", () => {
  it("returns an empty map before anything is saved", async () => {
    expect(await store.readProgress()).toEqual({});
  });

  it("saves and reads back progress", async () => {
    await store.upsertProgress("A/1.mp4", { position: 42, duration: 100 });
    const progress = await store.readProgress();
    expect(progress["A/1.mp4"]).toMatchObject({ position: 42, duration: 100, completed: false });
    await store.flushProgress();
    const onDisk = JSON.parse(await readFile(path.join(dir, ".data", "progress.json"), "utf-8"));
    expect(onDisk["A/1.mp4"].position).toBe(42);
  });

  it("merges a partial update with the saved fields", async () => {
    await store.upsertProgress("A/2.mp4", { position: 10, duration: 60 });
    const result = await store.upsertProgress("A/2.mp4", { completed: true });
    expect(result).toMatchObject({ position: 10, duration: 60, completed: true });
  });

  it("batches many saves into one delayed write", async () => {
    vi.useFakeTimers();
    try {
      await store.upsertProgress("C/1.mp4", { position: 1 });
      await store.upsertProgress("C/1.mp4", { position: 2 });
      const file = path.join(dir, ".data", "progress.json");
      const before = JSON.parse(await readFile(file, "utf-8").catch(() => "{}"));
      expect(before["C/1.mp4"]).toBeUndefined();
      await vi.advanceTimersByTimeAsync(1500);
      await store.flushProgress();
      const after = JSON.parse(await readFile(file, "utf-8"));
      expect(after["C/1.mp4"].position).toBe(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps every write when many happen at once", async () => {
    await Promise.all(
      Array.from({ length: 25 }, (_, i) => store.upsertProgress(`B/${i}.mp4`, { position: i })),
    );
    const progress = await store.readProgress();
    for (let i = 0; i < 25; i++) expect(progress[`B/${i}.mp4`]?.position).toBe(i);
    await store.flushProgress();
    const onDisk = JSON.parse(await readFile(path.join(dir, ".data", "progress.json"), "utf-8"));
    for (let i = 0; i < 25; i++) expect(onDisk[`B/${i}.mp4`]?.position).toBe(i);
  });

  it("loads saved progress from disk on start", async () => {
    await store.flushProgress();
    vi.resetModules();
    delete (globalThis as { __courseProgress?: unknown }).__courseProgress;
    const fresh = await import("@/lib/progress-store");
    expect((await fresh.readProgress())["A/1.mp4"]?.position).toBe(42);
  });
});
