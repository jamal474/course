"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Captions,
  CheckCircle2,
  Circle,
  CircleAlert,
  Keyboard,
  Maximize,
  Minimize,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  SkipBack,
  SkipForward,
  Volume1,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { Slider } from "@/components/ui/slider";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { formatDuration } from "@/lib/format";
import type { SubtitleTrack, VideoNode } from "@/lib/types";

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3];
const SETTINGS_KEY = "course-app:player-settings";

type PlayerSettings = {
  volume: number;
  muted: boolean;
  speed: number;
  /** Preferred subtitle language ("" for an untagged file), or null for captions off. */
  captions: string | null;
};

function loadSettings(): PlayerSettings {
  const defaults: PlayerSettings = { volume: 1, muted: false, speed: 1, captions: null };
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "{}") as Partial<PlayerSettings>;
    return {
      volume: typeof saved.volume === "number" ? Math.min(Math.max(saved.volume, 0), 1) : defaults.volume,
      muted: typeof saved.muted === "boolean" ? saved.muted : defaults.muted,
      speed: typeof saved.speed === "number" && SPEEDS.includes(saved.speed) ? saved.speed : defaults.speed,
      captions: typeof saved.captions === "string" ? saved.captions : defaults.captions,
    };
  } catch {
    return defaults;
  }
}

/** True when a key press is meant for a text field or menu rather than the player. */
function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  if (target.closest("[role=listbox], [role=menu], [role=slider]")) return true;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
}

const SHORTCUTS: Array<[string, string]> = [
  ["Space / K", "Play or pause"],
  ["J / L", "Back / forward 10 seconds"],
  ["← / →", "Back / forward 5 seconds"],
  ["↑ / ↓", "Volume up / down"],
  ["M", "Mute"],
  ["F", "Fullscreen"],
  ["< / >", "Slower / faster"],
  ["N / P", "Next / previous video"],
  ["S", "Subtitles on / off"],
  ["C", "Mark complete"],
  ["?", "Show shortcuts"],
];
const RESUME_THRESHOLD = 0.98;
const UP_NEXT_SECONDS = 5;
const SAVE_INTERVAL = 5;

/** Explains why a video failed to load, based on the HTMLMediaElement error code. */
function playbackErrorMessage(code: number | undefined, ext: string): string {
  if (code === 4 /* MEDIA_ERR_SRC_NOT_SUPPORTED */) {
    return `This browser can't play this ${ext} file. MP4 (H.264) and WebM play in every browser; convert the file, or try another browser.`;
  }
  if (code === 3 /* MEDIA_ERR_DECODE */) {
    return "The video stopped because the file couldn't be decoded. It may be damaged or use an unsupported codec.";
  }
  if (code === 2 /* MEDIA_ERR_NETWORK */) {
    return "The video couldn't be loaded from the server. Check that the server is still running.";
  }
  return "The video couldn't be played.";
}

export type PlayerSubtitle = SubtitleTrack & { url: string };

type VideoPlayerProps = {
  video: VideoNode;
  streamUrl: string;
  onProgress: (position: number, duration: number) => void;
  onToggleComplete: () => void;
  onEnded: () => void;
  /** Start playing as soon as the video loads. */
  autoPlay: boolean;
  subtitles: PlayerSubtitle[];
  prevTitle: string | null;
  nextTitle: string | null;
  onPrev: () => void;
  onNext: () => void;
};

export function VideoPlayer({
  video,
  streamUrl,
  onProgress,
  onToggleComplete,
  onEnded,
  autoPlay,
  subtitles,
  prevTitle,
  nextTitle,
  onPrev,
  onNext,
}: VideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const lastSavedRef = useRef(0);
  const resumeAppliedRef = useRef(false);

  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  // The player only mounts in the browser (after a course is picked), so reading
  // localStorage in the initializer can't cause a hydration mismatch.
  const [initialSettings] = useState(loadSettings);
  const [volume, setVolume] = useState(initialSettings.volume);
  const [muted, setMuted] = useState(initialSettings.muted);
  const [speed, setSpeed] = useState(initialSettings.speed);
  const [captions, setCaptions] = useState(initialSettings.captions);
  const [showShortcuts, setShowShortcuts] = useState(false);
  /** Seconds left before the next video starts, or null when no countdown is running. */
  const [upNext, setUpNext] = useState<number | null>(null);

  const [isFullscreen, setIsFullscreen] = useState(false);
  const [scrubbing, setScrubbing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify({ volume, muted, speed, captions }));
    } catch {
      // localStorage unavailable
    }
  }, [volume, muted, speed, captions]);

  // Which subtitle track is showing: the preferred language if this video has it, else the first.
  const activeTrack =
    captions === null || subtitles.length === 0
      ? -1
      : Math.max(
          subtitles.findIndex((t) => (t.lang ?? "") === captions),
          0,
        );

  const applyTracks = useCallback(() => {
    const tracks = videoRef.current?.textTracks;
    if (!tracks) return;
    for (let i = 0; i < tracks.length; i++) tracks[i].mode = i === activeTrack ? "showing" : "disabled";
  }, [activeTrack]);

  useEffect(applyTracks, [applyTracks, subtitles]);

  /** Cycles captions: off, then each track in turn, then off again. */
  const cycleCaptions = useCallback(() => {
    if (subtitles.length === 0) return;
    const next = activeTrack + 1;
    setCaptions(next >= subtitles.length ? null : (subtitles[next].lang ?? ""));
  }, [activeTrack, subtitles]);

  // "Up next" countdown after a video ends.
  useEffect(() => {
    if (upNext === null) return;
    const timer = setTimeout(() => {
      if (upNext <= 1) {
        setUpNext(null);
        onNext();
      } else {
        setUpNext(upNext - 1);
      }
    }, 1000);
    return () => clearTimeout(timer);
  }, [upNext, onNext]);

  // Reset player UI state during render when the video changes, rather than in an
  // effect, so the old video's stats never flash before the new one loads.
  const [loadedPath, setLoadedPath] = useState(video.path);
  if (loadedPath !== video.path) {
    setLoadedPath(video.path);
    setCurrentTime(0);
    setDuration(0);
    setPlaying(false);
    setError(null);
    setUpNext(null);
  }

  useEffect(() => {
    resumeAppliedRef.current = false;
    lastSavedRef.current = 0;
    videoRef.current?.load();
  }, [streamUrl]);

  const saveProgress = useCallback(
    (time: number, dur: number) => {
      lastSavedRef.current = time;
      onProgress(time, dur);
    },
    [onProgress],
  );

  const handleLoadedMetadata = useCallback(() => {
    const el = videoRef.current;
    if (!el) return;
    setDuration(el.duration);
    el.playbackRate = speed;
    el.volume = volume;
    el.muted = muted;
    if (!resumeAppliedRef.current && video.progress) {
      const { position, duration: savedDuration } = video.progress;
      const ratio = savedDuration > 0 ? position / savedDuration : 0;
      if (position > 1 && ratio < RESUME_THRESHOLD) {
        el.currentTime = position;
        setCurrentTime(position);
      }
    }
    resumeAppliedRef.current = true;
    applyTracks();
    if (autoPlay) el.play().catch(() => undefined);
  }, [video.progress, speed, volume, muted, applyTracks, autoPlay]);

  const handleTimeUpdate = useCallback(() => {
    const el = videoRef.current;
    if (!el) return;
    if (!scrubbing) setCurrentTime(el.currentTime);
    if (el.currentTime - lastSavedRef.current >= SAVE_INTERVAL) {
      saveProgress(el.currentTime, el.duration || duration);
    }
  }, [scrubbing, saveProgress, duration]);

  const handlePause = useCallback(() => {
    setPlaying(false);
    const el = videoRef.current;
    if (el) saveProgress(el.currentTime, el.duration || duration);
  }, [saveProgress, duration]);

  const handleEnded = useCallback(() => {
    setPlaying(false);
    const el = videoRef.current;
    if (el) saveProgress(el.duration, el.duration);
    onEnded();
    if (nextTitle) setUpNext(UP_NEXT_SECONDS);
  }, [saveProgress, onEnded, nextTitle]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  useEffect(() => {
    const flush = () => {
      const el = videoRef.current;
      if (el && el.currentTime > 0) saveProgress(el.currentTime, el.duration || duration);
    };
    document.addEventListener("visibilitychange", flush);
    window.addEventListener("beforeunload", flush);
    return () => {
      document.removeEventListener("visibilitychange", flush);
      window.removeEventListener("beforeunload", flush);
    };
  }, [saveProgress, duration]);

  const togglePlay = useCallback(() => {
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) {
      setUpNext(null);
      el.play().catch(() => undefined);
      setPlaying(true);
    } else {
      el.pause();
    }
  }, []);

  const skip = useCallback((delta: number) => {
    const el = videoRef.current;
    if (!el) return;
    el.currentTime = Math.min(Math.max(el.currentTime + delta, 0), el.duration || Infinity);
    setCurrentTime(el.currentTime);
    saveProgress(el.currentTime, el.duration || duration);
  }, [saveProgress, duration]);

  const toggleMute = useCallback(() => {
    const el = videoRef.current;
    if (!el) return;
    el.muted = !el.muted;
    setMuted(el.muted);
  }, []);

  const toggleFullscreen = useCallback(() => {
    const container = containerRef.current;
    if (!container) return;
    if (document.fullscreenElement) {
      document.exitFullscreen();
    } else {
      container.requestFullscreen();
    }
  }, []);

  const changeSpeed = useCallback((rate: number) => {
    setSpeed(rate);
    const el = videoRef.current;
    if (el) el.playbackRate = rate;
  }, []);

  const changeVolume = useCallback((next: number) => {
    const el = videoRef.current;
    const v = Math.min(Math.max(next, 0), 1);
    if (el) {
      el.volume = v;
      el.muted = v === 0;
    }
    setVolume(v);
    setMuted(v === 0);
  }, []);

  // Shortcuts work anywhere on the page, except while typing in a field or using a menu.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isTypingTarget(e.target)) return;
      const el = videoRef.current;
      let handled = true;
      switch (e.key) {
        case " ":
        case "k":
        case "K":
          // Let a focused button handle its own Space press.
          if (e.key === " " && e.target instanceof HTMLButtonElement) return;
          togglePlay();
          break;
        case "j":
        case "J":
          skip(-10);
          break;
        case "l":
        case "L":
          skip(10);
          break;
        case "ArrowLeft":
          skip(-5);
          break;
        case "ArrowRight":
          skip(5);
          break;
        case "ArrowUp":
          changeVolume((el?.muted ? 0 : (el?.volume ?? volume)) + 0.1);
          break;
        case "ArrowDown":
          changeVolume((el?.muted ? 0 : (el?.volume ?? volume)) - 0.1);
          break;
        case "f":
        case "F":
          toggleFullscreen();
          break;
        case "m":
        case "M":
          toggleMute();
          break;
        case "<":
        case ",": {
          const idx = SPEEDS.indexOf(speed);
          changeSpeed(SPEEDS[Math.max(idx - 1, 0)]);
          break;
        }
        case ">":
        case ".": {
          const idx = SPEEDS.indexOf(speed);
          changeSpeed(SPEEDS[Math.min(idx + 1, SPEEDS.length - 1)]);
          break;
        }
        case "c":
        case "C":
          onToggleComplete();
          break;
        case "n":
        case "N":
          onNext();
          break;
        case "p":
        case "P":
          onPrev();
          break;
        case "s":
        case "S":
          cycleCaptions();
          break;
        case "?":
          setShowShortcuts((v) => !v);
          break;
        case "Escape":
          if (!showShortcuts) return;
          setShowShortcuts(false);
          break;
        default:
          handled = false;
      }
      if (handled) e.preventDefault();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    togglePlay,
    skip,
    toggleFullscreen,
    toggleMute,
    changeVolume,
    changeSpeed,
    onToggleComplete,
    onNext,
    onPrev,
    cycleCaptions,
    speed,
    volume,
    showShortcuts,
  ]);

  const VolumeIcon = muted || volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2;
  const completed = video.progress?.completed ?? false;

  const progressPct = useMemo(
    () => (duration > 0 ? (currentTime / duration) * 100 : 0),
    [currentTime, duration],
  );

  return (
    <div
      ref={containerRef}
      className="flex flex-col gap-3"
    >
      <div className="relative overflow-hidden rounded-lg bg-black shadow-lg">
        <video
          ref={videoRef}
          src={streamUrl}
          className="aspect-video w-full bg-black"
          onLoadedMetadata={handleLoadedMetadata}
          onTimeUpdate={handleTimeUpdate}
          onPlay={() => setPlaying(true)}
          onPause={handlePause}
          onEnded={handleEnded}
          onClick={togglePlay}
          onError={() => {
            setPlaying(false);
            setError(playbackErrorMessage(videoRef.current?.error?.code, video.ext));
          }}
          onVolumeChange={() => {
            const el = videoRef.current;
            if (!el) return;
            setVolume(el.volume);
            setMuted(el.muted);
          }}
        >
          {subtitles.map((t) => (
            <track key={t.url} kind="subtitles" src={t.url} label={t.label} srcLang={t.lang ?? undefined} />
          ))}
        </video>
        {upNext !== null && nextTitle && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-black/80 p-6 text-center">
            <p className="text-xs uppercase tracking-wide text-white/60">Up next in {upNext}</p>
            <p className="max-w-md text-lg font-semibold text-white">{nextTitle}</p>
            <div className="flex gap-2">
              <Button
                size="sm"
                onClick={() => {
                  setUpNext(null);
                  onNext();
                }}
              >
                <Play className="size-4" /> Play now
              </Button>
              <Button size="sm" variant="secondary" onClick={() => setUpNext(null)}>
                Cancel
              </Button>
            </div>
          </div>
        )}
        {error && (
          <div
            role="alert"
            className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/85 p-6 text-center"
          >
            <CircleAlert className="size-8 text-amber-400" />
            <p className="max-w-md text-sm text-white/90">{error}</p>
            <p className="max-w-md truncate font-mono text-xs text-white/50">{video.path}</p>
          </div>
        )}
      </div>

      <div className="flex flex-col gap-2 rounded-lg border border-border bg-card px-4 py-3">
        <div className="flex items-center gap-3">
          <span className="w-12 shrink-0 text-right font-mono text-xs text-muted-foreground">
            {formatDuration(currentTime)}
          </span>
          <Slider
            value={[progressPct]}
            max={100}
            step={0.1}
            onPointerDown={() => setScrubbing(true)}
            onValueChange={([v]) => {
              const t = (v / 100) * duration;
              setCurrentTime(t);
            }}
            onValueCommit={([v]) => {
              const el = videoRef.current;
              const t = (v / 100) * duration;
              if (el) el.currentTime = t;
              setCurrentTime(t);
              setScrubbing(false);
              saveProgress(t, duration);
            }}
            className="flex-1 cursor-pointer"
            aria-label="Seek"
          />
          <span className="w-12 shrink-0 font-mono text-xs text-muted-foreground">
            {formatDuration(duration)}
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon" onClick={onPrev} disabled={!prevTitle} aria-label="Previous video">
                  <SkipBack className="size-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>{prevTitle ? `Previous: ${prevTitle}` : "No previous video"}</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon" onClick={() => skip(-10)} aria-label="Back 10 seconds">
                  <RotateCcw className="size-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Back 10s</TooltipContent>
            </Tooltip>

            <Button
              variant="secondary"
              size="icon"
              onClick={togglePlay}
              className="mx-1"
              aria-label={playing ? "Pause" : "Play"}
            >
              {playing ? <Pause className="size-4" /> : <Play className="size-4" />}
            </Button>

            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon" onClick={() => skip(10)} aria-label="Forward 10 seconds">
                  <RotateCw className="size-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Forward 10s</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon" onClick={onNext} disabled={!nextTitle} aria-label="Next video">
                  <SkipForward className="size-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>{nextTitle ? `Next: ${nextTitle}` : "No next video"}</TooltipContent>
            </Tooltip>

            <div className="ml-2 flex items-center gap-1.5">
              <Button variant="ghost" size="icon" onClick={toggleMute} aria-label={muted ? "Unmute" : "Mute"}>
                <VolumeIcon className="size-4" />
              </Button>
              <Slider
                value={[muted ? 0 : volume * 100]}
                max={100}
                step={1}
                onValueChange={([v]) => changeVolume(v / 100)}
                className="hidden w-20 sm:flex"
                aria-label="Volume"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            {subtitles.length > 0 && (
              <Button
                variant={activeTrack >= 0 ? "secondary" : "ghost"}
                size="sm"
                onClick={cycleCaptions}
                aria-label="Subtitles"
                aria-pressed={activeTrack >= 0}
                title="Subtitles (S)"
                className="gap-1.5"
              >
                <Captions className="size-4" />
                {activeTrack >= 0 && subtitles.length > 1 && (
                  <span className="text-xs">{subtitles[activeTrack].label}</span>
                )}
              </Button>
            )}
            <Select
              value={String(speed)}
              onValueChange={(v) => changeSpeed(Number(v))}
            >
              <SelectTrigger size="sm" className="w-[80px]" aria-label="Playback speed">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SPEEDS.map((s) => (
                  <SelectItem key={s} value={String(s)}>
                    {s}x
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Button
              variant={completed ? "default" : "outline"}
              size="sm"
              onClick={onToggleComplete}
              className={cn("gap-1.5", completed && "bg-emerald-600 text-white hover:bg-emerald-700")}
            >
              {completed ? <CheckCircle2 className="size-4" /> : <Circle className="size-4" />}
              {completed ? "Completed" : "Mark complete"}
            </Button>

            <Button
              variant="ghost"
              size="icon"
              onClick={() => setShowShortcuts(true)}
              aria-label="Keyboard shortcuts"
              className="hidden sm:inline-flex"
            >
              <Keyboard className="size-4" />
            </Button>

            <Button
              variant="ghost"
              size="icon"
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
            >
              {isFullscreen ? <Minimize className="size-4" /> : <Maximize className="size-4" />}
            </Button>
          </div>
        </div>
      </div>

      {showShortcuts && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => setShowShortcuts(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="shortcuts-title"
            className="w-full max-w-sm rounded-xl border border-border bg-card p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h2 id="shortcuts-title" className="text-sm font-semibold">
                Keyboard shortcuts
              </h2>
              <Button
                variant="ghost"
                size="icon"
                className="size-7"
                onClick={() => setShowShortcuts(false)}
                aria-label="Close"
                autoFocus
              >
                <X className="size-4" />
              </Button>
            </div>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
              {SHORTCUTS.map(([keys, action]) => (
                <div key={keys} className="contents">
                  <dt className="font-mono text-xs text-muted-foreground">{keys}</dt>
                  <dd>{action}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      )}
    </div>
  );
}
