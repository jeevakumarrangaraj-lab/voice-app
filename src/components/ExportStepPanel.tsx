import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  Hash,
  Languages,
  Layers,
  Loader2,
  Share2,
  Subtitles,
} from 'lucide-react';
import type {
  GenerationMode,
  PreExportIssue,
  TakeRecord,
} from '../types/studio';
import { getAccentLabel } from '../utils/scriptUtils';
import { formatBytes } from '../utils/wavUtils';

interface ExportStepPanelProps {
  activeTake: TakeRecord | null;
  previewedLineCount: number;
  lineCount: number;
  generationMode: GenerationMode;
  preExportIssues: PreExportIssue[];
  isExportingMp3: boolean;
  isExportingBoth: boolean;
  exportStatusMessage: string | null;
  hasExactTimings: boolean;
  isLanguageOutdated: boolean;
  canExportBoth: boolean;
  onDownloadWav: () => void;
  onDownloadMp3: () => void;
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
  preExportIssues,
  isExportingMp3,
  isExportingBoth,
  exportStatusMessage,
  hasExactTimings,
  isLanguageOutdated,
  canExportBoth,
  onDownloadWav,
  onDownloadMp3,
  onDownloadSrt,
  onShareAudio,
  onOpenReviewShare,
  onCombinePreviews,
  onExportBoth,
  onOpenCaptionGenerator,
  onOpenTakes,
}: ExportStepPanelProps) {
  const ready = Boolean(activeTake?.audioBase64);
  const bothRequestsEstimate =
    generationMode === 'per-line' ? Math.max(2, lineCount * 2) + 1 : 3;

  return (
    <div className="flex flex-col gap-4">
      {!ready && (
        <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-400">
          Generate your voiceover (or combine line previews) to enable MP3 and WAV downloads.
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

      {/* Primary Audio Export: Download MP3 (red), Download WAV below, Share MP3, optional SRT link */}
      <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
        <h3 className="mb-2.5 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
          Audio Export
        </h3>
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={onDownloadMp3}
            disabled={!ready || isExportingMp3}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#b91c1c] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#991b1b] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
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
            onClick={onDownloadWav}
            disabled={!ready}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-zinc-200 bg-white px-4 py-2 text-xs font-semibold text-zinc-900 hover:border-[#b91c1c] disabled:opacity-45 disabled:cursor-not-allowed dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 cursor-pointer"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Download WAV
          </button>

          <button
            type="button"
            onClick={onShareAudio}
            disabled={!ready || isExportingMp3}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-4 py-2 text-xs font-medium text-zinc-800 hover:border-[#b91c1c] disabled:opacity-45 disabled:cursor-not-allowed dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 cursor-pointer"
          >
            <Share2 className="h-4 w-4" aria-hidden="true" />
            Share Audio
          </button>
        </div>

        <button
          type="button"
          onClick={onDownloadSrt}
          className="mt-3 inline-flex items-center gap-1.5 text-xs text-zinc-500 underline underline-offset-2 hover:text-[#b91c1c] dark:text-zinc-400 dark:hover:text-red-400 cursor-pointer"
        >
          <Subtitles className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{hasExactTimings ? 'Optional: Download exact captions (.srt)' : 'Optional: Download captions (.srt)'}</span>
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
