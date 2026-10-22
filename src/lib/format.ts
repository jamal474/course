export function formatDuration(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) return "0:00";
  const seconds = Math.floor(totalSeconds % 60);
  const minutes = Math.floor((totalSeconds / 60) % 60);
  const hours = Math.floor(totalSeconds / 3600);
  const pad = (n: number) => n.toString().padStart(2, "0");
  return hours > 0
    ? `${hours}:${pad(minutes)}:${pad(seconds)}`
    : `${minutes}:${pad(seconds)}`;
}

export function cleanTitle(name: string): string {
  return name.replace(/^\d+[\s._-]*/, "").replace(/[_-]+/g, " ").trim() || name;
}

export function folderTitle(name: string): string {
  return name.replace(/[_-]+/g, " ").trim() || name;
}
