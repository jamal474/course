export type VideoProgress = {
  position: number;
  duration: number;
  completed: boolean;
  updatedAt: string;
};

export type ProgressMap = Record<string, VideoProgress>;

export type VideoNode = {
  type: "video";
  name: string;
  path: string;
  ext: string;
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
