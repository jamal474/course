/** Converts SubRip (.srt) text to WebVTT, which is the only format browsers load in a <track>. */
export function srtToVtt(srt: string): string {
  const body = srt
    .replace(/^\uFEFF/, "")
    .replace(/\r\n?/g, "\n")
    // Cue numbers are optional in WebVTT, but timestamps need "." instead of ",".
    .replace(/(\d{1,2}:\d{2}:\d{2}),(\d{3})/g, "$1.$2")
    .trim();
  return `WEBVTT\n\n${body}\n`;
}
