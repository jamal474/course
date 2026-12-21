"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  CheckCircle2,
  Circle,
  CircleAlert,
  Maximize,
  Minimize,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Volume1,
  Volume2,
  VolumeX,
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
import type { VideoNode } from "@/lib/types";

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
const RESUME_THRESHOLD = 0.98;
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

type VideoPlayerProps = {
  video: VideoNode;
  streamUrl: string;
  onProgress: (position: number, duration: number) => void;
  onToggleComplete: () => void;
  onEnded: () => void;
};

export function VideoPlayer({
  video,
  streamUrl,
  onProgress,
  onToggleComplete,
  onEnded,
}: VideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const lastSavedRef = useRef(0);
  const resumeAppliedRef = useRef(false);

  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [scrubbing, setScrubbing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Reset player UI state during render when the video changes, rather than in an
  // effect, so the old video's stats never flash before the new one loads.
  const [loadedPath, setLoadedPath] = useState(video.path);
  if (loadedPath !== video.path) {
    setLoadedPath(video.path);
    setCurrentTime(0);
    setDuration(0);
    setPlaying(false);
    setError(null);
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
  }, [video.progress, speed, volume, muted]);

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
  }, [saveProgress, onEnded]);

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
      el.play();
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

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      switch (e.key) {
        case " ":
        case "k":
          e.preventDefault();
          togglePlay();
          break;
        case "ArrowLeft":
          e.preventDefault();
          skip(-5);
          break;
        case "ArrowRight":
          e.preventDefault();
          skip(5);
          break;
        case "f":
          toggleFullscreen();
          break;
        case "m":
          toggleMute();
          break;
      }
    },
    [togglePlay, skip, toggleFullscreen, toggleMute],
  );

  const VolumeIcon = muted || volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2;
  const completed = video.progress?.completed ?? false;

  const progressPct = useMemo(
    () => (duration > 0 ? (currentTime / duration) * 100 : 0),
    [currentTime, duration],
  );

  return (
    <div
      ref={containerRef}
      onKeyDown={handleKeyDown}
      tabIndex={0}
      className="flex flex-col gap-3 outline-none"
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
        />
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
          />
          <span className="w-12 shrink-0 font-mono text-xs text-muted-foreground">
            {formatDuration(duration)}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon" onClick={() => skip(-10)}>
                  <RotateCcw className="size-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Back 10s</TooltipContent>
            </Tooltip>

            <Button variant="secondary" size="icon" onClick={togglePlay} className="mx-1">
              {playing ? <Pause className="size-4" /> : <Play className="size-4" />}
            </Button>

            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon" onClick={() => skip(10)}>
                  <RotateCw className="size-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Forward 10s</TooltipContent>
            </Tooltip>

            <div className="ml-2 flex items-center gap-1.5">
              <Button variant="ghost" size="icon" onClick={toggleMute}>
                <VolumeIcon className="size-4" />
              </Button>
              <Slider
                value={[muted ? 0 : volume * 100]}
                max={100}
                step={1}
                onValueChange={([v]) => {
                  const el = videoRef.current;
                  if (!el) return;
                  el.volume = v / 100;
                  el.muted = v === 0;
                  setVolume(v / 100);
                  setMuted(v === 0);
                }}
                className="w-20"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Select
              value={String(speed)}
              onValueChange={(v) => {
                const rate = Number(v);
                setSpeed(rate);
                const el = videoRef.current;
                if (el) el.playbackRate = rate;
              }}
            >
              <SelectTrigger size="sm" className="w-[80px]">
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

            <Button variant="ghost" size="icon" onClick={toggleFullscreen}>
              {isFullscreen ? <Minimize className="size-4" /> : <Maximize className="size-4" />}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
