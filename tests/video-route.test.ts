import { symlink } from "node:fs/promises";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { makeTempTree, removeTree } from "./helpers";

const CONTENT = Buffer.from(Array.from({ length: 1000 }, (_, i) => i % 256));

let base: string;
let GET: typeof import("@/app/api/video/[...path]/route").GET;

function request(segments: string[], range?: string) {
  const headers = range ? { range } : undefined;
  return GET(new Request("http://localhost/api/video/x", { headers }), {
    params: Promise.resolve({ path: segments }),
  });
}

beforeAll(async () => {
  base = await makeTempTree({
    "Data/My Course/01 Intro.mp4": CONTENT,
    "outside.mp4": "secret",
  });
  await symlink(path.join(base, "outside.mp4"), path.join(base, "Data", "link.mp4"));
  vi.stubEnv("DATA_DIR", path.join(base, "Data"));
  vi.resetModules();
  ({ GET } = await import("@/app/api/video/[...path]/route"));
});

afterAll(async () => {
  vi.unstubAllEnvs();
  await removeTree(base);
});

describe("GET /api/video/[...path]", () => {
  it("serves the whole file without a Range header", async () => {
    const res = await request(["My%20Course", "01%20Intro.mp4"]);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("video/mp4");
    expect(res.headers.get("content-length")).toBe("1000");
    expect(res.headers.get("accept-ranges")).toBe("bytes");
    expect(Buffer.from(await res.arrayBuffer())).toEqual(CONTENT);
  });

  it("serves a byte range with 206", async () => {
    const res = await request(["My Course", "01 Intro.mp4"], "bytes=100-199");
    expect(res.status).toBe(206);
    expect(res.headers.get("content-range")).toBe("bytes 100-199/1000");
    expect(res.headers.get("content-length")).toBe("100");
    expect(Buffer.from(await res.arrayBuffer())).toEqual(CONTENT.subarray(100, 200));
  });

  it("serves an open-ended range for seeking", async () => {
    const res = await request(["My Course", "01 Intro.mp4"], "bytes=900-");
    expect(res.status).toBe(206);
    expect(res.headers.get("content-range")).toBe("bytes 900-999/1000");
    expect(Buffer.from(await res.arrayBuffer())).toEqual(CONTENT.subarray(900));
  });

  it("serves the last bytes for a suffix range", async () => {
    const res = await request(["My Course", "01 Intro.mp4"], "bytes=-10");
    expect(res.status).toBe(206);
    expect(res.headers.get("content-range")).toBe("bytes 990-999/1000");
    expect(Buffer.from(await res.arrayBuffer())).toEqual(CONTENT.subarray(990));
  });

  it("answers 416 for a range past the end", async () => {
    const res = await request(["My Course", "01 Intro.mp4"], "bytes=5000-");
    expect(res.status).toBe(416);
    expect(res.headers.get("content-range")).toBe("bytes */1000");
  });

  it("rejects path traversal with 400", async () => {
    const res = await request(["..", "outside.mp4"]);
    expect(res.status).toBe(400);
  });

  it("rejects encoded path traversal with 400", async () => {
    const res = await request(["%2E%2E", "outside.mp4"]);
    expect(res.status).toBe(400);
  });

  it("does not follow a symlink out of DATA_DIR", async () => {
    const res = await request(["link.mp4"]);
    expect(res.status).toBe(404);
  });

  it("answers 404 for a missing file or a folder", async () => {
    expect((await request(["My Course", "nope.mp4"])).status).toBe(404);
    expect((await request(["My Course"])).status).toBe(404);
  });
});
