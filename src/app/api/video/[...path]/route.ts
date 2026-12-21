import { createReadStream } from "node:fs";
import type { ReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { mimeForExt, resolveSafePath, resolveSafeRealPath } from "@/lib/data-dir";
import { parseRange } from "@/lib/range";
import path from "node:path";

export const runtime = "nodejs";

/**
 * Wraps a Node file stream as a web ReadableStream by hand. `Readable.toWeb` throws an
 * uncaught "Controller is already closed" error when the browser aborts a range request
 * mid-flight (e.g. switching videos) — this version guards enqueue/close and destroys the
 * underlying fd on cancel instead.
 */
function toWebStream(nodeStream: ReadStream): ReadableStream<Uint8Array> {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      nodeStream.on("data", (chunk) => {
        try {
          controller.enqueue(chunk as Uint8Array);
        } catch {
          nodeStream.destroy();
        }
      });
      nodeStream.on("end", () => {
        try {
          controller.close();
        } catch {
          // already closed by a cancel() race; nothing to do
        }
      });
      nodeStream.on("error", (err) => {
        try {
          controller.error(err);
        } catch {
          // already closed
        }
      });
    },
    cancel() {
      nodeStream.destroy();
    },
  });
}

type Params = { path: string[] };

export async function GET(
  request: Request,
  context: { params: Promise<Params> },
) {
  const { path: segments } = await context.params;
  const relPath = segments.map(decodeURIComponent).join("/");

  try {
    resolveSafePath(relPath);
  } catch {
    return new Response("Invalid path", { status: 400 });
  }

  // Follows symlinks: a link that points outside DATA_DIR is treated as missing.
  let absPath: string;
  let fileStat;
  try {
    absPath = await resolveSafeRealPath(relPath);
    fileStat = await stat(absPath);
  } catch {
    return new Response("Not found", { status: 404 });
  }
  if (!fileStat.isFile()) {
    return new Response("Not found", { status: 404 });
  }

  const ext = path.extname(relPath).toLowerCase();
  const mime = mimeForExt(ext);
  const fileSize = fileStat.size;
  const range = request.headers.get("range");

  const headers: Record<string, string> = {
    "Content-Type": mime,
    "Accept-Ranges": "bytes",
    "Cache-Control": "no-store",
  };

  if (range) {
    const byteRange = parseRange(range, fileSize);
    if (!byteRange) {
      return new Response("Range not satisfiable", {
        status: 416,
        headers: { "Content-Range": `bytes */${fileSize}` },
      });
    }
    const { start, end } = byteRange;
    const nodeStream = createReadStream(absPath, { start, end });

    headers["Content-Range"] = `bytes ${start}-${end}/${fileSize}`;
    headers["Content-Length"] = String(end - start + 1);

    return new Response(toWebStream(nodeStream), { status: 206, headers });
  }

  const nodeStream = createReadStream(absPath);
  headers["Content-Length"] = String(fileSize);

  return new Response(toWebStream(nodeStream), { status: 200, headers });
}
