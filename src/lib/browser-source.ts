import type { BrowserLibrary } from "./browser-library";
import { saveBrowserProgress } from "./browser-progress";
import type { LibrarySource } from "./library-source";
import { srtToVtt } from "./subtitles";
import type { ProgressMap, TreeNode } from "./types";

export type BrowserSource = LibrarySource & {
  /** Points the source at a rescanned library. */
  setLibrary(library: BrowserLibrary): void;
  /** Frees every object URL the source created. */
  dispose(): void;
};

/**
 * Plays files from a folder picked in the browser. Videos get object URLs, which the
 * browser reads straight from disk (seeking included), and progress goes to localStorage.
 */
export function createBrowserSource(options: {
  library: BrowserLibrary;
  progress: { current: ProgressMap };
  rescan: () => Promise<TreeNode[] | null>;
}): BrowserSource {
  let library = options.library;
  // Only the playing video keeps an object URL; the previous one is freed on switch.
  let video: { path: string; url: string } | null = null;
  const subtitles = new Map<string, Promise<string>>();

  const fileFor = (path: string): File => {
    const entry = library.files.get(path);
    if (!entry) throw new Error(`Not in the library: ${path}`);
    return entry.file;
  };

  return {
    videoUrl(path) {
      if (video?.path === path) return video.url;
      if (video) URL.revokeObjectURL(video.url);
      const entry = library.files.get(path);
      video = entry ? { path, url: URL.createObjectURL(entry.file) } : null;
      return video?.url ?? "";
    },
    subtitleUrl(path) {
      let url = subtitles.get(path);
      if (!url) {
        url = (async () => {
          const file = fileFor(path);
          const text = await file.text();
          const vtt = path.toLowerCase().endsWith(".srt") ? srtToVtt(text) : text;
          return URL.createObjectURL(new Blob([vtt], { type: "text/vtt" }));
        })();
        subtitles.set(path, url);
      }
      return url;
    },
    saveProgress(path, _patch, next) {
      options.progress.current = { ...options.progress.current, [path]: next };
      saveBrowserProgress(options.progress.current);
    },
    rescan: options.rescan,
    setLibrary(next) {
      // The playing video keeps its URL: its File stays readable after a rescan.
      library = next;
    },
    dispose() {
      if (video) URL.revokeObjectURL(video.url);
      video = null;
      for (const url of subtitles.values()) url.then(URL.revokeObjectURL, () => {});
      subtitles.clear();
    },
  };
}
