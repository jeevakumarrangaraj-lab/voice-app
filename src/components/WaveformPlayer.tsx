import { useRef, useState } from 'react';
import {
  AlertTriangle,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Volume2,
} from 'lucide-react';
import type { TakeRecord, TimedLineWindow } from '../types/studio';
import {
  evaluatePacing,
  findActiveLineIndex,
  formatTimecode,
  getAccentLabel,
} from '../utils/scriptUtils';
import { formatBytes } from '../utils/wavUtils';

interface WaveformPlayerProps {
  activeTake: TakeRecord | null;
  windows: TimedLineWindow[];
  currentTime: number;
  durationSeconds: number;
  targetSeconds: number;
  estimatedDuration: number;
  isPlaying: boolean;
  isGenerating: boolean;
  progressText: string | null;
  progressPercent: number | null;
  playbackRate: number;
  brandTitle: string;
  musicLabel: string | null;
  isLanguageOutdated: boolean;
  canGenerate: boolean;
  onTogglePlay: () => void;
  onRestart: () => void;
  onSeek: (timeSeconds: number) => void;
  onChangeSpeed: (rate: number) => void;
  onGenerate: () => void;
}

const SPEED_OPTIONS = [0.85, 0.95, 1, 1.05, 1.15, 1.25];

export function WaveformPlayer({
  activeTake,
  windows,
  currentTime,
  durationSeconds,
  targetSeconds,
  estimatedDuration,
  isPlaying,
  isGenerating,
  progressText,
  progressPercent,
  playbackRate,
  brandTitle,
  musicLabel,
  isLanguageOutdated,
  canGenerate,
  onTogglePlay,
  onRestart,
  onSeek,
  onChangeSpeed,
  onGenerate,
}: WaveformPlayerProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [hoverRatio, setHoverRatio] = useState<number | null>(null);

  const hasPlayableAudio = Boolean(activeTake && activeTake.audioBase64);
  const rawDuration = activeTake?.durationSeconds ?? 0;
  const effectiveDuration =
    durationSeconds > 0 ? durationSeconds : rawDuration > 0 ? rawDuration / playbackRate : 0;
  const progressRatio =
    hasPlayableAudio && effectiveDuration > 0
      ? Math.min(1, Math.max(0, currentTime / effectiveDuration))
      : 0;

  const pacing = activeTake
    ? evaluatePacing(effectiveDuration, targetSeconds)
    : evaluatePacing(estimatedDuration, targetSeconds);

  const activeLineIndex = findActiveLineIndex(windows, currentTime);
  const activeWindow =
    activeLineIndex >= 0 && activeLineIndex < windows.length
      ? windows[activeLineIndex]
      : windows[0] ?? null;

  const targetMarkerRatio =
    hasPlayableAudio && effectiveDuration > 0
      ? targetSeconds / effectiveDuration
      : null;

  const handleTrackPointer = (clientX: number) => {
    if (!trackRef.current || !hasPlayableAudio || effectiveDuration <= 0) return;
    const rect = trackRef.current.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    onSeek(ratio * effectiveDuration);
  };

  const handleKeySeek = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!hasPlayableAudio || effectiveDuration <= 0) return;
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      onSeek(Math.min(effectiveDuration, currentTime + 1));
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      onSeek(Math.max(0, currentTime - 1));
    } else if (event.key === ' ') {
      event.preventDefault();
      onTogglePlay();
    }
  };

  const pacingToneClass =
    pacing.status === 'on-target'
      ? 'text-emerald-600 dark:text-emerald-400'
      : pacing.status === 'slow'
      ? 'text-amber-600 dark:text-amber-400'
      : 'text-zinc-500 dark:text-zinc-400';

  const peaks = activeTake?.peaks ?? [];

  return (
    <section
      aria-label="Audio waveform preview"
      className="flex flex-col gap-3.5 rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm sm:p-5 dark:border-zinc-800 dark:bg-zinc-900"
    >
      {/* Header & Metadata */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              {activeTake ? activeTake.label : brandTitle || 'Audio Waveform Preview'}
            </h2>
            {musicLabel && (
              <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                Music: {musicLabel}
              </span>
            )}
          </div>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-zinc-500 dark:text-zinc-400">
            {activeTake ? (
              <>
                <span>{activeTake.voice}</span>
                <span aria-hidden="true">·</span>
                <span>{getAccentLabel(activeTake.language)}</span>
                <span aria-hidden="true">·</span>
                <span>{Math.round(activeTake.sampleRate / 1000)} kHz</span>
                <span aria-hidden="true">·</span>
                <span>{formatBytes(activeTake.byteLength)}</span>
                <span aria-hidden="true">·</span>
                <span className={`font-medium ${pacingToneClass}`}>{pacing.label}</span>
              </>
            ) : (
              <>
                <span>Est. {estimatedDuration.toFixed(1)}s</span>
                <span aria-hidden="true">·</span>
                <span>Target {targetSeconds.toFixed(1)}s</span>
              </>
            )}
          </p>
        </div>

        <div className="font-mono text-sm font-semibold text-zinc-900 tabular-nums whitespace-nowrap dark:text-zinc-100">
          {hasPlayableAudio
            ? `${formatTimecode(currentTime)} / ${formatTimecode(effectiveDuration)}`
            : `00:00.0 / ${formatTimecode(targetSeconds)}`}
        </div>
      </div>

      {isLanguageOutdated && activeTake && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-900/70 dark:bg-amber-950/35 dark:text-amber-300">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            Outdated language/accent on current take. Regenerate to match your active script settings.
          </span>
        </div>
      )}

      {/* Waveform Stage */}
      <div>
        {isGenerating ? (
          <div
            aria-live="polite"
            className="flex h-36 flex-col items-center justify-center rounded-xl border border-zinc-200 bg-zinc-50 px-5 text-center dark:border-zinc-800 dark:bg-zinc-950/60"
          >
            <div className="flex items-end gap-1.5" aria-hidden="true">
              {[0.35, 0.72, 0.48, 0.92, 0.62, 0.85, 0.42, 0.68].map((h, idx) => (
                <span
                  key={idx}
                  className="w-1.5 rounded-full bg-[#b91c1c] animate-pulse"
                  style={{
                    height: `${Math.round(h * 34)}px`,
                    animationDelay: `${idx * 90}ms`,
                  }}
                />
              ))}
            </div>
            <p className="mt-3 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
              {progressText || 'Generating voiceover…'}
            </p>
            <div className="mt-2.5 h-1.5 w-48 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
              <div
                className="h-full rounded-full bg-[#b91c1c] transition-all duration-200"
                style={{ width: `${Math.max(8, progressPercent ?? 0)}%` }}
              />
            </div>
          </div>
        ) : hasPlayableAudio ? (
          <div
            ref={trackRef}
            role="slider"
            tabIndex={0}
            aria-label="Audio playback position"
            aria-valuemin={0}
            aria-valuemax={Math.round(effectiveDuration * 10) / 10}
            aria-valuenow={Math.round(currentTime * 10) / 10}
            onClick={(e) => handleTrackPointer(e.clientX)}
            onMouseMove={(e) => {
              if (!trackRef.current) return;
              const rect = trackRef.current.getBoundingClientRect();
              const innerWidth = Math.max(1, rect.width - 32);
              const relX = e.clientX - (rect.left + 16);
              setHoverRatio(Math.min(1, Math.max(0, relX / innerWidth)));
            }}
            onMouseLeave={() => setHoverRatio(null)}
            onKeyDown={handleKeySeek}
            data-testid="waveform-stage"
            className="flex h-36 cursor-pointer items-center rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-3 select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b91c1c] dark:border-zinc-800 dark:bg-zinc-950/70"
          >
            <div className="relative flex h-full w-full items-center gap-[2px] sm:gap-[3px]">
              {(peaks.length > 0 ? peaks : Array.from({ length: 72 }, () => 0.35)).map(
                (peak, index, arr) => {
                  const barRatio = index / Math.max(1, arr.length - 1);
                  const isPlayed = barRatio <= progressRatio;
                  const isHovered =
                    hoverRatio !== null &&
                    ((hoverRatio > progressRatio &&
                      barRatio > progressRatio &&
                      barRatio <= hoverRatio) ||
                      (hoverRatio < progressRatio &&
                        barRatio >= hoverRatio &&
                        barRatio <= progressRatio));

                  return (
                    <div
                      key={index}
                      className={`flex-1 rounded-full transition-colors ${
                        isPlayed
                          ? 'bg-[#b91c1c]'
                          : isHovered
                          ? 'bg-zinc-400 dark:bg-zinc-500'
                          : 'bg-zinc-300 dark:bg-zinc-700'
                      }`}
                      style={{ height: `${Math.max(12, Math.round(peak * 95))}%` }}
                    />
                  );
                }
              )}

              {/* Playhead line */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 w-[2px] bg-zinc-900 dark:bg-white"
                style={{ left: `calc(${(progressRatio * 100).toFixed(2)}% - 1px)` }}
              />

              {/* Target duration guide */}
              {targetMarkerRatio !== null &&
                targetMarkerRatio > 0.05 &&
                targetMarkerRatio < 0.98 &&
                !activeTake?.isSingleLine && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 flex flex-col items-center"
                    style={{ left: `${(targetMarkerRatio * 100).toFixed(2)}%` }}
                  >
                    <span className="h-full w-px border-l border-dashed border-zinc-400 dark:border-zinc-500" />
                    <span className="absolute -top-1 rounded bg-zinc-900 px-1 py-0.5 font-mono text-[10px] font-medium text-white dark:bg-zinc-700">
                      {targetSeconds}s
                    </span>
                  </div>
                )}

              {hoverRatio !== null && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute bottom-0 rounded bg-zinc-900 px-1.5 py-0.5 font-mono text-[10px] text-white dark:bg-zinc-700"
                  style={{
                    left: `clamp(0px, calc(${(hoverRatio * 100).toFixed(1)}% - 22px), calc(100% - 46px))`,
                  }}
                >
                  {formatTimecode(hoverRatio * effectiveDuration)}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="flex h-36 flex-col items-center justify-center rounded-xl border border-dashed border-zinc-300 bg-zinc-50 px-6 text-center dark:border-zinc-700 dark:bg-zinc-950/50">
            <Volume2 className="h-5 w-5 text-zinc-400" aria-hidden="true" />
            <p className="mt-2 text-sm font-medium text-zinc-800 dark:text-zinc-200">
              No audio generated yet
            </p>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              Click{' '}
              <button
                type="button"
                disabled={!canGenerate}
                onClick={onGenerate}
                className="inline-flex items-center gap-1 font-semibold text-[#b91c1c] underline underline-offset-2 hover:text-[#991b1b] disabled:text-zinc-400 disabled:no-underline cursor-pointer dark:text-red-400"
              >
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                Generate Voiceover
              </button>{' '}
              to preview waveform &amp; playback.
            </p>
          </div>
        )}
      </div>

      {/* Synced Line Monitor */}
      {activeWindow && (
        <div className="rounded-xl border border-zinc-200 bg-zinc-50/90 px-3.5 py-2.5 dark:border-zinc-800 dark:bg-zinc-950/60">
          <div className="mb-1 flex items-center justify-between text-[11px] font-mono text-zinc-500 tabular-nums dark:text-zinc-400">
            <span>Line {activeWindow.index + 1}</span>
            <span>
              {formatTimecode(activeWindow.startSeconds)} – {formatTimecode(activeWindow.endSeconds)}
            </span>
          </div>
          <p className="font-tamil text-sm leading-relaxed text-zinc-900 dark:text-zinc-100">
            {activeWindow.text}
          </p>
        </div>
      )}

      {/* Playback Controls Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200 pt-3 dark:border-zinc-800">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!hasPlayableAudio}
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Pause playback' : 'Play voiceover'}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#b91c1c] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#991b1b] disabled:cursor-not-allowed disabled:bg-zinc-200 disabled:text-zinc-400 dark:disabled:bg-zinc-800 dark:disabled:text-zinc-600 cursor-pointer whitespace-nowrap shrink-0"
          >
            {isPlaying ? (
              <>
                <Pause className="h-4 w-4" aria-hidden="true" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="h-4 w-4" aria-hidden="true" />
                <span>Play</span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={!hasPlayableAudio}
            onClick={onRestart}
            aria-label="Restart playback from beginning"
            className="inline-flex min-h-[42px] min-w-[42px] items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-700 transition-colors hover:border-[#b91c1c] disabled:cursor-not-allowed disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 cursor-pointer shrink-0"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-xs font-medium text-zinc-500 dark:text-zinc-400">
            <span>Speed</span>
            <select
              value={playbackRate}
              disabled={!hasPlayableAudio}
              onChange={(e) => onChangeSpeed(Number(e.target.value))}
              aria-label="Playback speed"
              className="min-h-[40px] rounded-lg border border-zinc-200 bg-white px-2.5 font-mono text-xs font-medium text-zinc-800 tabular-nums disabled:cursor-not-allowed disabled:opacity-45 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
            >
              {SPEED_OPTIONS.map((rate) => (
                <option key={rate} value={rate}>
                  {rate.toFixed(2)}x
                </option>
              ))}
              {!SPEED_OPTIONS.some((r) => Math.abs(r - playbackRate) < 0.005) && (
                <option value={playbackRate}>{playbackRate.toFixed(2)}x</option>
              )}
            </select>
          </label>

          {hasPlayableAudio &&
            !activeTake?.isSingleLine &&
            Math.abs(rawDuration - targetSeconds) > 1.5 &&
            Math.abs(playbackRate - rawDuration / targetSeconds) > 0.02 && (
              <button
                type="button"
                onClick={() =>
                  onChangeSpeed(
                    Math.round(
                      Math.min(1.35, Math.max(0.75, rawDuration / targetSeconds)) * 100
                    ) / 100
                  )
                }
                className="min-h-[40px] rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-xs font-medium text-zinc-800 hover:border-[#b91c1c] whitespace-nowrap shrink-0 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 cursor-pointer"
              >
                Fit to {targetSeconds}s
              </button>
            )}
        </div>
      </div>
    </section>
  );
}
