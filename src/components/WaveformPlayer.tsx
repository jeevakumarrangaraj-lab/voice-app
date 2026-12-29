import { useRef, useState } from 'react';
import {
  AlertCircle,
  Download,
  FileText,
  Pause,
  Play,
  RotateCcw,
  Share2,
  Volume2,
  X,
} from 'lucide-react';
import type { TakeRecord } from '../types/studio';
import { evaluatePacing, formatTimecode } from '../utils/scriptUtils';
import { formatBytes } from '../utils/wavUtils';

interface WaveformPlayerProps {
  activeTake: TakeRecord | null;
  isPlaying: boolean;
  isGenerating: boolean;
  generatingLabel: string;
  currentTime: number;
  playbackRate: number;
  targetSeconds: number;
  estimatedDuration: number;
  musicBedLabel: string | null;
  errorMessage: string | null;
  onDismissError: () => void;
  onTogglePlay: () => void;
  onRestart: () => void;
  onSeek: (timeSeconds: number) => void;
  onChangePlaybackRate: (rate: number) => void;
  onDownloadWav: () => void;
  onShareWav: () => void;
  onDownloadSrt: () => void;
  onGenerate: () => void;
  canGenerate: boolean;
}

const SPEED_OPTIONS = [0.85, 0.95, 1, 1.05, 1.15, 1.25];

export function WaveformPlayer({
  activeTake,
  isPlaying,
  isGenerating,
  generatingLabel,
  currentTime,
  playbackRate,
  targetSeconds,
  estimatedDuration,
  musicBedLabel,
  errorMessage,
  onDismissError,
  onTogglePlay,
  onRestart,
  onSeek,
  onChangePlaybackRate,
  onDownloadWav,
  onShareWav,
  onDownloadSrt,
  onGenerate,
  canGenerate,
}: WaveformPlayerProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [hoverRatio, setHoverRatio] = useState<number | null>(null);

  const hasPlayableAudio = Boolean(activeTake && activeTake.audioBase64);
  const rawDuration = activeTake?.durationSeconds ?? 0;
  const effectiveDuration = rawDuration > 0 ? rawDuration / playbackRate : 0;
  const effectiveCurrent = currentTime / playbackRate;
  const progressRatio =
    rawDuration > 0 ? Math.min(1, Math.max(0, currentTime / rawDuration)) : 0;

  const pacing = activeTake
    ? evaluatePacing(effectiveDuration, targetSeconds)
    : evaluatePacing(estimatedDuration, targetSeconds);

  const targetMarkerRatio =
    hasPlayableAudio && effectiveDuration > 0
      ? targetSeconds / effectiveDuration
      : null;

  const handleTrackPointer = (clientX: number) => {
    if (!trackRef.current || !hasPlayableAudio || rawDuration <= 0) return;
    const rect = trackRef.current.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    onSeek(ratio * rawDuration);
  };

  const handleKeySeek = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!hasPlayableAudio || rawDuration <= 0) return;
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      onSeek(Math.min(rawDuration, currentTime + 1));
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
      ? 'text-emerald-700'
      : pacing.status === 'slow'
      ? 'text-amber-700'
      : 'text-slate-600';

  const peaks = activeTake?.peaks ?? [];

  return (
    <section
      aria-label="Audio player and waveform"
      className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-slate-900">
            {activeTake ? activeTake.label : 'Voiceover Preview'}
          </h2>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
            {activeTake ? (
              <>
                <span>Voice: {activeTake.voice}</span>
                <span aria-hidden="true">·</span>
                <span>{Math.round(activeTake.sampleRate / 1000)} kHz WAV</span>
                <span aria-hidden="true">·</span>
                <span>{formatBytes(activeTake.byteLength)}</span>
                {musicBedLabel && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Music: {musicBedLabel}</span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span className={`font-medium ${pacingToneClass}`}>
                  {pacing.label}
                </span>
              </>
            ) : (
              <>
                <span>24 kHz Mono WAV</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  Est. {estimatedDuration.toFixed(1)}s
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  Target {targetSeconds.toFixed(1)}s
                </span>
              </>
            )}
          </p>
        </div>

        <div className="font-mono text-sm font-medium text-slate-900 tabular-nums whitespace-nowrap">
          {hasPlayableAudio
            ? `${formatTimecode(effectiveCurrent)} / ${formatTimecode(effectiveDuration)}`
            : `00:00.0 / ${formatTimecode(targetSeconds)}`}
        </div>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="mt-4 flex items-start justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0 text-red-700"
              aria-hidden="true"
            />
            <p className="leading-relaxed">{errorMessage}</p>
          </div>
          <button
            type="button"
            onClick={onDismissError}
            aria-label="Dismiss error"
            className="rounded p-1 text-red-700 hover:bg-red-100 cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Waveform Canvas Stage */}
      <div className="mt-5">
        {isGenerating ? (
          <div
            aria-live="polite"
            className="flex h-28 flex-col items-center justify-center rounded-lg border border-slate-200 bg-slate-50 px-6 text-center"
          >
            <div className="flex items-end gap-1.5" aria-hidden="true">
              {[0.35, 0.7, 0.45, 0.9, 0.6, 0.85, 0.4, 0.65].map((h, idx) => (
                <span
                  key={idx}
                  className="w-1.5 rounded-full bg-red-700/70 animate-pulse"
                  style={{
                    height: `${Math.round(h * 34)}px`,
                    animationDelay: `${idx * 90}ms`,
                  }}
                />
              ))}
            </div>
            <p className="mt-3 text-sm font-medium text-slate-700">
              {generatingLabel}
            </p>
          </div>
        ) : hasPlayableAudio ? (
          <div
            ref={trackRef}
            role="slider"
            tabIndex={0}
            aria-label="Audio playback position"
            aria-valuemin={0}
            aria-valuemax={Math.round(effectiveDuration * 10) / 10}
            aria-valuenow={Math.round(effectiveCurrent * 10) / 10}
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
            className="flex h-28 cursor-pointer items-center rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"
          >
            <div className="relative flex h-full w-full items-center gap-px sm:gap-[3px]">
              {(peaks.length > 0 ? peaks : Array.from({ length: 80 }, () => 0.35)).map(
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
                          ? 'bg-red-700'
                          : isHovered
                          ? 'bg-slate-400'
                          : 'bg-slate-300'
                      }`}
                      style={{ height: `${Math.max(10, Math.round(peak * 100))}%` }}
                    />
                  );
                }
              )}

              {/* Playhead line */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 w-[2px] bg-slate-900"
                style={{ left: `calc(${(progressRatio * 100).toFixed(2)}% - 1px)` }}
              />

              {/* Target duration guide line */}
              {targetMarkerRatio !== null &&
                targetMarkerRatio > 0.05 &&
                targetMarkerRatio < 0.98 &&
                !activeTake?.isSingleLine && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 flex flex-col items-center"
                    style={{ left: `${(targetMarkerRatio * 100).toFixed(2)}%` }}
                  >
                    <span className="h-full w-px border-l border-dashed border-slate-400" />
                    <span className="absolute -top-1 rounded bg-slate-900 px-1 py-0.5 font-mono text-[10px] font-medium text-white">
                      {targetSeconds}s
                    </span>
                  </div>
                )}

              {hoverRatio !== null && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute bottom-0 rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] text-white"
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
          <div className="flex h-28 flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50 px-6 text-center">
            <Volume2 className="h-5 w-5 text-slate-400" aria-hidden="true" />
            <p className="mt-2 text-sm font-medium text-slate-700">
              No voiceover generated yet
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              Click{' '}
              <button
                type="button"
                disabled={!canGenerate}
                onClick={onGenerate}
                className="font-semibold text-red-700 underline underline-offset-2 hover:text-red-800 disabled:text-slate-400 cursor-pointer"
              >
                Generate Full Ad
              </button>{' '}
              to create all lines as one single {targetSeconds}-second WAV file.
            </p>
          </div>
        )}
      </div>

      {/* Controls Strip */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!hasPlayableAudio}
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Pause playback' : 'Play voiceover'}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-slate-900 px-4 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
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
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:text-slate-300 cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
          </button>

          <div className="ml-1 flex items-center gap-2">
            <label
              htmlFor="playback-speed"
              className="text-xs font-medium text-slate-500 whitespace-nowrap"
            >
              Speed
            </label>
            <select
              id="playback-speed"
              value={playbackRate}
              disabled={!hasPlayableAudio}
              onChange={(e) => onChangePlaybackRate(Number(e.target.value))}
              className="h-10 rounded-lg border border-slate-200 bg-white px-2.5 font-mono text-xs font-medium text-slate-800 tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 disabled:cursor-not-allowed disabled:text-slate-400"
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
          </div>

          {hasPlayableAudio &&
            !activeTake?.isSingleLine &&
            Math.abs(rawDuration - targetSeconds) > 1.5 &&
            Math.abs(playbackRate - rawDuration / targetSeconds) > 0.02 && (
              <button
                type="button"
                onClick={() =>
                  onChangePlaybackRate(
                    Math.round(
                      Math.min(1.35, Math.max(0.75, rawDuration / targetSeconds)) * 100
                    ) / 100
                  )
                }
                className="h-10 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Fit to {targetSeconds}s
              </button>
            )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!hasPlayableAudio}
            onClick={onShareWav}
            aria-label="Share audio file"
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:text-slate-300 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Share2 className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Share</span>
          </button>

          <button
            type="button"
            disabled={!hasPlayableAudio || activeTake?.isSingleLine}
            onClick={onDownloadSrt}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:text-slate-300 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileText className="h-4 w-4" aria-hidden="true" />
            <span>SRT</span>
          </button>

          <button
            type="button"
            disabled={!hasPlayableAudio}
            onClick={onDownloadWav}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-900 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:text-slate-300 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>
              {Math.abs(playbackRate - 1) >= 0.01
                ? `WAV (${playbackRate.toFixed(2)}x)`
                : 'Download WAV'}
            </span>
          </button>
        </div>
      </div>
    </section>
  );
}
