import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

/** Creates a temp dir, writes the given files (relative path -> contents) into it, returns its path. */
export async function makeTempTree(files: Record<string, string | Buffer>): Promise<string> {
  const root = await mkdtemp(path.join(os.tmpdir(), "course-test-"));
  for (const [rel, contents] of Object.entries(files)) {
    const abs = path.join(root, rel);
    await mkdir(path.dirname(abs), { recursive: true });
    await writeFile(abs, contents);
  }
  return root;
}

export function removeTree(dir: string): Promise<void> {
  return rm(dir, { recursive: true, force: true });
}
