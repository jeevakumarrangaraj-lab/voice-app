import { Pause, Play, RotateCcw } from 'lucide-react';
import type {
  BackgroundMediaItem,
  BgTransitionStyle,
  BgZoomStyle,
  CaptionStyleId,
  ExportAspectRatio,
  TakeRecord,
  TimedLineWindow,
} from '../types/studio';
import { formatTimecode } from '../utils/scriptUtils';
import { EXPORT_DIMENSIONS } from '../utils/videoExport';

interface PhonePreview9x16Props {
  activeTake: TakeRecord | null;
  windows: TimedLineWindow[];
  currentTime: number;
  durationSeconds: number;
  isPlaying: boolean;
  isGenerating: boolean;
  progressText: string | null;
  progressPercent: number | null;
  playbackRate: number;
  primaryColor: string;
  backgroundColor: string;
  textColor: string;
  logoDataUrl: string | null;
  brandTitle: string;
  captionStyle: CaptionStyleId;
  musicLabel: string | null;
  isLanguageOutdated?: boolean;
  aspectRatio?: ExportAspectRatio;
  bgMedia?: BackgroundMediaItem[];
  bgZoom?: BgZoomStyle;
  bgTransition?: BgTransitionStyle;
  bgOverlayOpacity?: number;
  onTogglePlay: () => void;
  onRestart: () => void;
  onChangeSpeed: (rate: number) => void;
}

const SPEEDS = [0.85, 0.95, 1, 1.05, 1.15, 1.25];

export function PhonePreview9x16({
  activeTake,
  windows,
  currentTime,
  durationSeconds,
  isPlaying,
  isGenerating,
  progressText,
  progressPercent,
  playbackRate,
  primaryColor,
  backgroundColor,
  textColor,
  logoDataUrl,
  brandTitle,
  captionStyle,
  musicLabel,
  isLanguageOutdated,
  aspectRatio = '9:16',
  bgMedia = [],
  bgZoom = 'ken-burns',
  bgOverlayOpacity = 0.55,
  onTogglePlay,
  onRestart,
  onChangeSpeed,
}: PhonePreview9x16Props) {
  const safeDuration = Math.max(0.1, durationSeconds || 23);
  const progress = Math.min(1, Math.max(0, currentTime / safeDuration));
  const segDur = bgMedia.length > 0 ? safeDuration / bgMedia.length : safeDuration;
  const activeMediaIdx =
    bgMedia.length > 0
      ? Math.min(bgMedia.length - 1, Math.floor(currentTime / Math.max(0.1, segDur)))
      : -1;
  const activeMedia = activeMediaIdx >= 0 ? bgMedia[activeMediaIdx] : null;
  const localMediaProgress =
    activeMediaIdx >= 0
      ? Math.max(0, Math.min(1, (currentTime - activeMediaIdx * segDur) / Math.max(0.1, segDur)))
      : 0;
  const previewScale =
    bgZoom === 'zoom-in'
      ? 1 + localMediaProgress * 0.14
      : bgZoom === 'zoom-out'
      ? 1.14 - localMediaProgress * 0.14
      : bgZoom === 'ken-burns'
      ? activeMediaIdx % 2 === 0
        ? 1 + localMediaProgress * 0.14
        : 1.14 - localMediaProgress * 0.14
      : 1;
  const isWide = aspectRatio === '16:9';
  const aspectClass =
    isWide
      ? 'aspect-video max-w-[360px] lg:max-w-[340px] xl:max-w-[390px]'
      : aspectRatio === '1:1'
      ? 'aspect-square max-w-[300px] lg:max-w-[290px] xl:max-w-[310px]'
      : aspectRatio === '4:5'
      ? 'aspect-[4/5] max-w-[295px] lg:max-w-[260px] xl:max-w-[280px]'
      : 'aspect-[9/16] max-w-[290px] lg:max-w-[225px] xl:max-w-[245px]';
  const dimMeta = EXPORT_DIMENSIONS[aspectRatio];

  const activeWin =
    windows.find((w) => currentTime >= w.startSeconds && currentTime <= w.endSeconds) ||
    windows.find((w, idx) =>
      idx < windows.length - 1
        ? currentTime > w.endSeconds && currentTime < windows[idx + 1].startSeconds
        : currentTime >= w.endSeconds
    ) ||
    windows[0];

  const words = activeWin ? activeWin.text.split(/\s+/).filter(Boolean) : [];
  const winDuration = activeWin
    ? Math.max(0.1, activeWin.endSeconds - activeWin.startSeconds)
    : 1;
  const activeWordIdx = activeWin
    ? Math.min(
        words.length - 1,
        Math.max(
          0,
          Math.floor(((currentTime - activeWin.startSeconds) / winDuration) * words.length)
        )
      )
    : -1;

  const peaks =
    activeTake?.peaks && activeTake.peaks.length > 0
      ? activeTake.peaks.slice(0, 36)
      : Array.from({ length: 32 }, (_, i) =>
          Math.max(0.18, Math.min(0.95, 0.35 + Math.abs(Math.sin(i * 0.65)) * 0.52))
        );

  const hasAudio = Boolean(activeTake?.audioBase64);

  return (
    <div className="flex w-full flex-col items-center gap-2.5 lg:gap-2">
      <div
        className={`relative flex w-full flex-col justify-between overflow-hidden rounded-[1.75rem] border border-zinc-300 shadow-lg dark:border-zinc-700 ${aspectClass}`}
        style={{ backgroundColor, color: textColor }}
        aria-label={`Live ${dimMeta.label} preview`}
      >
        {activeMedia ? (
          <>
            {activeMedia.kind === 'image' ? (
              <img
                src={activeMedia.dataUrl}
                alt=""
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 h-full w-full object-cover transition-transform duration-150"
                style={{ transform: `scale(${previewScale})` }}
              />
            ) : (
              <video
                src={activeMedia.dataUrl}
                muted
                loop
                playsInline
                autoPlay={isPlaying}
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 h-full w-full object-cover transition-transform duration-150"
                style={{ transform: `scale(${previewScale})` }}
              />
            )}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{ backgroundColor: `rgba(0,0,0,${Math.max(0.15, Math.min(0.85, bgOverlayOpacity))})` }}
            />
          </>
        ) : (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background: `radial-gradient(circle at 50% 24%, ${primaryColor}33 0%, transparent 65%)`,
            }}
          />
        )}

        {/* Top Reel progress bar */}
        <div className="relative z-10 px-4 pt-3.5">
          <div className="h-1 w-full overflow-hidden rounded-full bg-white/20">
            <div
              className="h-full rounded-full transition-transform duration-150"
              style={{
                backgroundColor: primaryColor,
                width: `${Math.max(2, progress * 100)}%`,
              }}
            />
          </div>
          <div className="mt-1.5 flex items-center justify-between gap-1 text-[10px] opacity-75 tabular-nums">
            <span className="truncate">{musicLabel ? `Music: ${musicLabel}` : 'Voice only'}</span>
            {isLanguageOutdated ? (
              <span className="shrink-0 rounded bg-amber-500/25 px-1.5 py-0.5 text-[9px] font-semibold text-amber-200">
                Outdated
              </span>
            ) : (
              <span className="shrink-0">{dimMeta.label}</span>
            )}
          </div>
        </div>

        {/* Logo + Brand */}
        <div
          className={`relative z-10 flex items-center justify-center px-4 ${
            isWide ? 'flex-row gap-2 pt-0.5' : 'flex-col gap-1.5 pt-1'
          }`}
        >
          {logoDataUrl ? (
            <img
              src={logoDataUrl}
              alt={`${brandTitle} logo`}
              className={`${isWide ? 'h-8 w-8 rounded-lg' : 'h-11 w-11 rounded-xl'} object-cover shadow-md`}
              referrerPolicy="no-referrer"
            />
          ) : (
            <div
              className={`flex items-center justify-center font-bold text-white shadow-md ${
                isWide ? 'h-8 w-8 rounded-lg text-xs' : 'h-11 w-11 rounded-xl text-base'
              }`}
              style={{ backgroundColor: primaryColor }}
            >
              {(brandTitle.trim().slice(0, 2) || 'VS').toUpperCase()}
            </div>
          )}
          <span className="max-w-full truncate text-[11px] font-semibold tracking-wide opacity-90">
            {brandTitle || 'Voice Studio'}
          </span>
        </div>

        {/* Animated waveform bars */}
        <div
          className={`relative z-10 flex items-center justify-center gap-[3px] px-4 ${
            isWide ? 'h-9' : 'h-16'
          }`}
          aria-hidden="true"
        >
          {peaks.map((peak, idx) => {
            const ratio = idx / Math.max(1, peaks.length - 1);
            const active = hasAudio && ratio <= progress;
            const pulse = isPlaying ? 0.72 + Math.abs(Math.sin(currentTime * 10 + idx * 0.7)) * 0.28 : 1;
            const heightPct = Math.max(14, Math.round(peak * pulse * 100));
            return (
              <div
                key={idx}
                className="w-[3px] rounded-full transition-opacity duration-150"
                style={{
                  height: `${heightPct}%`,
                  backgroundColor: active ? primaryColor : textColor,
                  opacity: active ? 1 : 0.32,
                }}
              />
            );
          })}
        </div>

        {/* Live caption preview with word highlighting */}
        <div
          className={`relative z-10 flex items-center justify-center overflow-hidden px-3.5 pb-1 ${
            isWide ? 'max-h-[44%] min-h-[44px]' : 'max-h-[42%] min-h-[82px]'
          }`}
        >
          {isGenerating ? (
            <div className="w-full rounded-xl bg-black/65 px-3 py-2.5 text-center text-white">
              <p className="text-[11px] font-medium">{progressText || 'Generating voiceover…'}</p>
              {typeof progressPercent === 'number' && (
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/20">
                  <div
                    className="h-full rounded-full transition-all duration-200"
                    style={{
                      width: `${progressPercent}%`,
                      backgroundColor: primaryColor,
                    }}
                  />
                </div>
              )}
            </div>
          ) : activeWin ? (
            <div
              className={`font-tamil w-full text-center font-bold leading-snug ${
                isWide ? 'text-[12px]' : 'text-[13px] leading-relaxed xl:text-[14px]'
              } ${
                captionStyle === 'bold-box'
                  ? 'rounded-2xl bg-black/70 px-3 py-1.5 text-white'
                  : captionStyle === 'brand-bar'
                  ? 'rounded-xl px-3 py-1.5 text-white'
                  : 'px-2 py-1'
              }`}
              style={
                captionStyle === 'brand-bar'
                  ? { backgroundColor: primaryColor }
                  : captionStyle === 'minimal-clean'
                  ? { color: textColor }
                  : undefined
              }
            >
              <span className={isWide ? 'line-clamp-2' : 'line-clamp-4'}>
                {words.map((word, idx) => {
                  const isWordActive = hasAudio && idx === activeWordIdx;
                  if (captionStyle === 'karaoke-glow' && isWordActive) {
                    return (
                      <span
                        key={`${word}-${idx}`}
                        className="mx-0.5 inline-block rounded-md px-1.5 py-0.5 text-white"
                        style={{ backgroundColor: primaryColor }}
                      >
                        {word}
                      </span>
                    );
                  }
                  return (
                    <span
                      key={`${word}-${idx}`}
                      className="mx-0.5 inline-block transition-colors duration-100"
                      style={
                        isWordActive
                          ? {
                              color:
                                captionStyle === 'brand-bar' ? '#fde68a' : primaryColor,
                            }
                          : undefined
                      }
                    >
                      {word}
                    </span>
                  );
                })}
              </span>
            </div>
          ) : (
            <p className="text-center text-xs opacity-60">Add script lines to preview</p>
          )}
        </div>

        {/* Footer timecode */}
        <div className="relative z-10 pb-3.5 text-center font-mono text-[10px] opacity-70 tabular-nums">
          {formatTimecode(currentTime)} / {formatTimecode(durationSeconds)}
        </div>
      </div>

      {/* Compact playback controls below frame */}
      <div
        className={`flex w-full items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-white px-2.5 py-1.5 dark:border-zinc-800 dark:bg-zinc-900 ${
          isWide ? 'max-w-[360px] lg:max-w-[340px] xl:max-w-[390px]' : 'max-w-[290px] lg:max-w-[225px] xl:max-w-[245px]'
        }`}
      >
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onTogglePlay}
            disabled={!hasAudio}
            aria-label={isPlaying ? 'Pause voiceover' : 'Play voiceover'}
            title="Play / Pause (Space)"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg bg-[#b91c1c] text-white transition-colors hover:bg-[#991b1b] disabled:opacity-40 disabled:cursor-not-allowed lg:min-h-[36px] lg:min-w-[36px] cursor-pointer"
          >
            {isPlaying ? (
              <Pause className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Play className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            onClick={onRestart}
            disabled={!hasAudio}
            aria-label="Restart playback"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-zinc-600 hover:bg-zinc-100 disabled:opacity-40 disabled:cursor-not-allowed lg:min-h-[36px] lg:min-w-[36px] dark:text-zinc-300 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <label className="flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
          <span className="sr-only sm:not-sr-only">Speed</span>
          <select
            value={playbackRate}
            onChange={(e) => onChangeSpeed(Number(e.target.value))}
            disabled={!hasAudio}
            aria-label="Playback speed"
            className="min-h-[34px] rounded-md border border-zinc-200 bg-zinc-50 px-1.5 py-1 font-mono text-xs text-zinc-800 tabular-nums disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
          >
            {SPEEDS.map((s) => (
              <option key={s} value={s}>
                {s.toFixed(2)}x
              </option>
            ))}
          </select>
        </label>
      </div>
    </div>
  );
}
