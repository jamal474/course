import { readFile } from "node:fs/promises";
import path from "node:path";
import { SUBTITLE_EXTENSIONS, resolveSafePath, resolveSafeRealPath } from "@/lib/data-dir";
import { srtToVtt } from "@/lib/subtitles";

export const runtime = "nodejs";

const MAX_SUBTITLE_BYTES = 5 * 1024 * 1024;

type Params = { path: string[] };

/** Serves a subtitle file as WebVTT, converting .srt on the fly. */
export async function GET(_request: Request, context: { params: Promise<Params> }) {
  const { path: segments } = await context.params;
  const relPath = segments.map(decodeURIComponent).join("/");
  const ext = path.extname(relPath).toLowerCase();

  try {
    resolveSafePath(relPath);
  } catch {
    return new Response("Invalid path", { status: 400 });
  }
  if (!SUBTITLE_EXTENSIONS.has(ext)) {
    return new Response("Not a subtitle file", { status: 400 });
  }

  let text: string;
  try {
    const absPath = await resolveSafeRealPath(relPath);
    const data = await readFile(absPath);
    if (data.length > MAX_SUBTITLE_BYTES) return new Response("Subtitle file too large", { status: 413 });
    text = data.toString("utf-8");
  } catch {
    return new Response("Not found", { status: 404 });
  }

  const vtt = ext === ".srt" ? srtToVtt(text) : text.replace(/^\uFEFF/, "");
  return new Response(vtt, {
    headers: { "Content-Type": "text/vtt; charset=utf-8", "Cache-Control": "no-cache" },
  });
}
