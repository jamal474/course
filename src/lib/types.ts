export type VideoProgress = {
  position: number;
  duration: number;
  completed: boolean;
  updatedAt: string;
};

export type ProgressMap = Record<string, VideoProgress>;

export type SubtitleTrack = {
  /** Path of the .vtt or .srt file, relative to DATA_DIR. */
  path: string;
  /** Language code from the file name ("Intro.en.srt" -> "en"), if any. */
  lang: string | null;
  label: string;
};

export type VideoNode = {
  type: "video";
  name: string;
  path: string;
  ext: string;
  subtitles: SubtitleTrack[];
  progress: VideoProgress | null;
};

export type FolderNode = {
  type: "folder";
  name: string;
  path: string;
  children: TreeNode[];
  totalVideos: number;
  completedVideos: number;
};

export type TreeNode = FolderNode | VideoNode;
