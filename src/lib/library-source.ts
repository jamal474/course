import type { TreeNode, VideoProgress } from "./types";

export type ProgressPatch = Partial<Pick<VideoProgress, "position" | "duration" | "completed">>;

/** Where the player gets videos, subtitles and progress from. */
export type LibrarySource = {
  videoUrl(path: string): string;
  /** May resolve later when the file must be read and converted first. */
  subtitleUrl(path: string): string | Promise<string>;
  /** Saves progress for a video. `next` is the full new entry, `patch` only what changed. */
  saveProgress(path: string, patch: ProgressPatch, next: VideoProgress): void;
  /** Scans the library again. Resolves to null if nothing changed or it could not scan. */
  rescan(): Promise<TreeNode[] | null>;
};

function encodePath(path: string): string {
  return path.split("/").map(encodeURIComponent).join("/");
}

/** The self-hosted server: videos stream from DATA_DIR and progress is saved to disk. */
export const serverSource: LibrarySource = {
  videoUrl: (path) => `/api/video/${encodePath(path)}`,
  subtitleUrl: (path) => `/api/subtitles/${encodePath(path)}`,
  saveProgress(path, patch) {
    fetch("/api/progress", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path, ...patch }),
      keepalive: true,
    }).catch(() => {
      // Local disk write failed silently; the UI already shows the new state.
    });
  },
  async rescan() {
    try {
      const res = await fetch("/api/tree?refresh=1", { cache: "no-store" });
      const data = (await res.json()) as { tree: TreeNode[] };
      return data.tree;
    } catch {
      return null;
    }
  },
};
