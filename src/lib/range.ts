export type ByteRange = { start: number; end: number };

/**
 * Parses a single-range `Range` header (`bytes=start-end`, `bytes=start-` or
 * `bytes=-suffixLength`) against a file of `size` bytes.
 *
 * Returns the inclusive byte range to send, or `null` when the range can't be
 * satisfied (the caller should answer 416).
 */
export function parseRange(header: string, size: number): ByteRange | null {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match || size <= 0) return null;
  const [, startText, endText] = match;

  if (!startText) {
    // Suffix range: the last N bytes of the file.
    if (!endText) return null;
    const suffix = parseInt(endText, 10);
    if (suffix <= 0) return null;
    return { start: Math.max(0, size - suffix), end: size - 1 };
  }

  const start = parseInt(startText, 10);
  if (start >= size) return null;
  let end = endText ? parseInt(endText, 10) : size - 1;
  if (end >= size) end = size - 1;
  if (end < start) return null;
  return { start, end };
}
