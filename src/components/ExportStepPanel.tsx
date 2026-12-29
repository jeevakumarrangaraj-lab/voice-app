import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  Film,
  Hash,
  Image as ImageIcon,
  Languages,
  Layers,
  Loader2,
  Share2,
  Subtitles,
  X,
} from 'lucide-react';
import type {
  ExportAspectRatio,
  GenerationMode,
  PreExportIssue,
  TakeRecord,
} from '../types/studio';
import { getAccentLabel } from '../utils/scriptUtils';
import { EXPORT_DIMENSIONS } from '../utils/videoExport';
import { formatBytes } from '../utils/wavUtils';

interface ExportStepPanelProps {
  activeTake: TakeRecord | null;
  previewedLineCount: number;
  lineCount: number;
  generationMode: GenerationMode;
  aspectRatio: ExportAspectRatio;
  coverHeadline: string;
  preExportIssues: PreExportIssue[];
  isExportingMp3: boolean;
  isExportingVideo: boolean;
  isExportingCover: boolean;
  isExportingBoth: boolean;
  videoProgress: number;
  exportStatusMessage: string | null;
  hasExactTimings: boolean;
  isLanguageOutdated: boolean;
  canExportBoth: boolean;
  onChangeCoverHeadline: (value: string) => void;
  onDownloadWav: () => void;
  onDownloadMp3: () => void;
  onExportVideo: () => void;
  onDownloadCover: () => void;
  onCancelVideo: () => void;
  onDownloadSrt: () => void;
  onShareAudio: () => void;
  onOpenReviewShare: () => void;
  onCombinePreviews: () => void;
  onExportBoth: () => void;
  onOpenCaptionGenerator: () => void;
  onOpenTakes: () => void;
}

export function ExportStepPanel({
  activeTake,
  previewedLineCount,
  lineCount,
  generationMode,
  aspectRatio,
  coverHeadline,
  preExportIssues,
  isExportingMp3,
  isExportingVideo,
  isExportingCover,
  isExportingBoth,
  videoProgress,
  exportStatusMessage,
  hasExactTimings,
  isLanguageOutdated,
  canExportBoth,
  onChangeCoverHeadline,
  onDownloadWav,
  onDownloadMp3,
  onExportVideo,
  onDownloadCover,
  onCancelVideo,
  onDownloadSrt,
  onShareAudio,
  onOpenReviewShare,
  onCombinePreviews,
  onExportBoth,
  onOpenCaptionGenerator,
  onOpenTakes,
}: ExportStepPanelProps) {
  const ready = Boolean(activeTake?.audioBase64);
  const dimMeta = EXPORT_DIMENSIONS[aspectRatio];
  const bothRequestsEstimate =
    generationMode === 'per-line' ? Math.max(2, lineCount * 2) + 1 : 3;

  return (
    <div className="flex flex-col gap-4">
      {!ready && (
        <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-400">
          Generate your voiceover (or combine line previews) to enable WAV, MP3, and {dimMeta.width}×{dimMeta.height} video downloads.
        </div>
      )}

      {/* Pre-Export Check (offer date, length, CTA) */}
      <div
        role="region"
        aria-label="Pre-export check"
        className={`rounded-xl border p-3.5 text-xs ${
          preExportIssues.length === 0
            ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900 dark:border-emerald-900/70 dark:bg-emerald-950/30 dark:text-emerald-200'
            : preExportIssues.some((i) => i.severity === 'error')
            ? 'border-red-200 bg-red-50/80 text-red-900 dark:border-red-900/70 dark:bg-red-950/30 dark:text-red-200'
            : 'border-amber-200 bg-amber-50/80 text-amber-900 dark:border-amber-900/70 dark:bg-amber-950/30 dark:text-amber-200'
        }`}
      >
        {preExportIssues.length === 0 ? (
          <div className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            <span>Final check passed: script length, dates, and delivery look ready.</span>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-1.5 font-semibold">
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Final check ({preExportIssues.length} {preExportIssues.length === 1 ? 'note' : 'notes'})</span>
            </div>
            <ul className="space-y-1.5 pl-5 list-disc">
              {preExportIssues.map((issue) => (
                <li key={issue.id}>
                  <span className="font-semibold">{issue.title}</span> — {issue.detail}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {exportStatusMessage && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{exportStatusMessage}</span>
        </div>
      )}

      {activeTake && (
        <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                {activeTake.label}
              </h3>
              <p className="mt-0.5 text-xs text-zinc-500 tabular-nums dark:text-zinc-400">
                {activeTake.voice} · {getAccentLabel(activeTake.language)} ·{' '}
                {activeTake.durationSeconds.toFixed(1)}s ·{' '}
                {formatBytes(activeTake.byteLength)}
                {hasExactTimings ? ' · Exact SRT' : ' · Estimated SRT'}
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenTakes}
              className="text-xs font-medium text-[#b91c1c] hover:underline dark:text-red-400 cursor-pointer"
            >
              All takes
            </button>
          </div>
          {isLanguageOutdated && (
            <div className="mt-2.5 flex items-start gap-2 rounded-lg bg-amber-50 p-2.5 text-xs text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <p>
                <strong>Outdated audio:</strong> This take was generated for a different language or accent. Regenerate to match your current selection.
              </p>
            </div>
          )}
        </div>
      )}

      {/* Video Export */}
      <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Video Export ({dimMeta.shortLabel})
          </h3>
          <span className="font-mono text-[11px] text-zinc-500 tabular-nums">
            {dimMeta.width}×{dimMeta.height}
          </span>
        </div>
        <p className="mb-3 text-xs text-zinc-500 dark:text-zinc-400">
          Voice, music, animated waveform, synced captions, media background, logo, and brand colours. Exports MP4 where supported, otherwise WebM.
        </p>

        {isExportingVideo ? (
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between text-xs font-medium text-zinc-700 dark:text-zinc-200">
              <span className="inline-flex items-center gap-1.5">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#b91c1c]" aria-hidden="true" />
                Rendering {dimMeta.shortLabel} video…
              </span>
              <span className="font-mono tabular-nums">{videoProgress}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
              <div
                className="h-full rounded-full bg-[#b91c1c] transition-all duration-150"
                style={{ width: `${videoProgress}%` }}
              />
            </div>
            <button
              type="button"
              onClick={onCancelVideo}
              className="mt-1 inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              Cancel Export
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onExportVideo}
            disabled={!ready}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#b91c1c] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#991b1b] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
          >
            <Film className="h-4 w-4" aria-hidden="true" />
            Export Video ({dimMeta.shortLabel} · {dimMeta.width}×{dimMeta.height})
          </button>
        )}
      </div>

      {/* Cover / Thumbnail PNG */}
      <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Cover Thumbnail (PNG)
          </h3>
          <span className="font-mono text-[11px] text-zinc-500 tabular-nums">
            {dimMeta.shortLabel}
          </span>
        </div>
        <label className="mb-2.5 flex flex-col gap-1 text-xs text-zinc-600 dark:text-zinc-400">
          <span>Cover headline</span>
          <input
            type="text"
            value={coverHeadline}
            onChange={(e) => onChangeCoverHeadline(e.target.value)}
            placeholder="Defaults to your first script line…"
            aria-label="Cover thumbnail headline"
            className="font-tamil min-h-[40px] rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
          />
        </label>
        <button
          type="button"
          onClick={onDownloadCover}
          disabled={isExportingCover}
          className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg border border-zinc-300 bg-zinc-50 px-4 py-2 text-xs font-semibold text-zinc-900 hover:border-[#b91c1c] disabled:opacity-45 cursor-pointer dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
        >
          {isExportingCover ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <ImageIcon className="h-4 w-4 text-[#b91c1c]" aria-hidden="true" />
          )}
          {isExportingCover ? 'Rendering Cover…' : 'Download Cover PNG'}
        </button>
      </div>

      {/* Audio & Caption Downloads */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <button
          type="button"
          onClick={onDownloadWav}
          disabled={!ready}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-zinc-200 bg-white px-4 py-2 text-xs font-semibold text-zinc-900 hover:border-[#b91c1c] disabled:opacity-45 disabled:cursor-not-allowed dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 cursor-pointer"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          Download WAV
        </button>

        <button
          type="button"
          onClick={onDownloadMp3}
          disabled={!ready || isExportingMp3}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-zinc-200 bg-white px-4 py-2 text-xs font-semibold text-zinc-900 hover:border-[#b91c1c] disabled:opacity-45 disabled:cursor-not-allowed dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 cursor-pointer"
        >
          {isExportingMp3 ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Download className="h-4 w-4" aria-hidden="true" />
          )}
          {isExportingMp3 ? 'Encoding MP3…' : 'Download MP3'}
        </button>

        <button
          type="button"
          onClick={onDownloadSrt}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-zinc-200 bg-white px-4 py-2 text-xs font-medium text-zinc-800 hover:border-[#b91c1c] dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 cursor-pointer"
        >
          <Subtitles className="h-4 w-4" aria-hidden="true" />
          {hasExactTimings ? 'Download Exact SRT' : 'Download SRT'}
        </button>

        <button
          type="button"
          onClick={onShareAudio}
          disabled={!ready}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-zinc-200 bg-white px-4 py-2 text-xs font-medium text-zinc-800 hover:border-[#b91c1c] disabled:opacity-45 disabled:cursor-not-allowed dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 cursor-pointer"
        >
          <Share2 className="h-4 w-4" aria-hidden="true" />
          Share Audio
        </button>
      </div>

      {/* Export Both Languages (Tamil + English) */}
      <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mb-1.5 flex items-center gap-2">
          <Languages className="h-4 w-4 text-[#b91c1c]" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Export Both Languages
          </h3>
        </div>
        <p className="mb-2.5 text-xs text-amber-800 dark:text-amber-300">
          Generates both Tamil and English audio files with the language in each filename. Uses extra quota (~{bothRequestsEstimate} requests: 1 translate + 2 voice generations).
        </p>
        <button
          type="button"
          onClick={onExportBoth}
          disabled={!canExportBoth || isExportingBoth}
          className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-zinc-300 bg-zinc-50 px-4 py-2 text-xs font-semibold text-zinc-900 hover:border-[#b91c1c] disabled:opacity-45 disabled:cursor-not-allowed dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 cursor-pointer"
        >
          {isExportingBoth ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin text-[#b91c1c]" aria-hidden="true" />
              Exporting Tamil &amp; English…
            </>
          ) : (
            <>
              <Languages className="h-4 w-4" aria-hidden="true" />
              Export Both (Tamil + English)
            </>
          )}
        </button>
      </div>

      {previewedLineCount >= 2 && (
        <button
          type="button"
          onClick={onCombinePreviews}
          className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-zinc-300 bg-zinc-50 px-4 py-2 text-xs font-medium text-zinc-900 hover:border-[#b91c1c] dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 cursor-pointer"
        >
          <Layers className="h-4 w-4" aria-hidden="true" />
          Stitch All Line Previews ({previewedLineCount}) into 1 WAV
        </button>
      )}

      {/* Client Review Link */}
      <button
        type="button"
        onClick={onOpenReviewShare}
        className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-zinc-200 bg-white px-4 py-2 text-xs font-semibold text-zinc-900 hover:border-[#b91c1c] dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 cursor-pointer"
      >
        <ExternalLink className="h-4 w-4 text-[#b91c1c]" aria-hidden="true" />
        Create Client Review Link
      </button>

      {/* Caption & Hashtag Generator */}
      <button
        type="button"
        onClick={onOpenCaptionGenerator}
        className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-zinc-200 bg-white px-4 py-2 text-xs font-semibold text-zinc-900 hover:border-[#b91c1c] dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 cursor-pointer"
      >
        <Hash className="h-4 w-4 text-[#b91c1c]" aria-hidden="true" />
        Generate Caption &amp; Hashtags
      </button>
    </div>
  );
}
