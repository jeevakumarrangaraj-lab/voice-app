import { Download, Layers, Mic, Play, Trash2 } from 'lucide-react';
import type { TakeRecord } from '../types/studio';
import { evaluatePacing, formatTimecode } from '../utils/scriptUtils';
import { formatBytes } from '../utils/wavUtils';

interface TakesViewProps {
  takes: TakeRecord[];
  activeTakeId: string | null;
  previewedLineCount: number;
  pauseSeconds: number;
  onCombinePreviews: (downloadImmediately: boolean) => void;
  onLoadTake: (take: TakeRecord) => void;
  onDownloadTakeWav: (take: TakeRecord) => void;
  onDeleteTake: (id: string) => void;
  onGoToStudio: () => void;
}

function formatCreatedTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function TakesView({
  takes,
  activeTakeId,
  previewedLineCount,
  pauseSeconds,
  onCombinePreviews,
  onLoadTake,
  onDownloadTakeWav,
  onDeleteTake,
  onGoToStudio,
}: TakesViewProps) {
  if (takes.length === 0) {
    return (
      <section className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
        <Mic className="mx-auto h-6 w-6 text-slate-400" aria-hidden="true" />
        <h2 className="mt-3 text-base font-semibold text-slate-900">
          No takes recorded yet
        </h2>
        <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">
          Generate a full voiceover as one file, or preview individual lines
          and merge them into a single WAV download here.
        </p>
        <button
          type="button"
          onClick={onGoToStudio}
          className="mt-5 inline-flex h-10 items-center rounded-lg bg-slate-900 px-4 text-sm font-medium text-white transition-colors hover:bg-slate-800 cursor-pointer"
        >
          Open Studio
        </button>
      </section>
    );
  }

  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4 sm:px-6">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Session Takes
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            {previewedLineCount >= 2
              ? `${previewedLineCount} line previews ready to merge in script order with ${pauseSeconds}s pauses.`
              : 'Compare generated takes and export your preferred WAV file. Audio files remain available in this browser session.'}
          </p>
        </div>

        {previewedLineCount >= 2 && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onCombinePreviews(false)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap cursor-pointer"
            >
              <Layers className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Merge in Player</span>
            </button>
            <button
              type="button"
              onClick={() => onCombinePreviews(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-red-700 px-3.5 text-xs font-medium text-white transition-colors hover:bg-red-800 whitespace-nowrap cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Download All Lines (1 WAV)</span>
            </button>
          </div>
        )}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
              <th className="px-5 py-3 sm:px-6">Take</th>
              <th className="px-4 py-3">Voice</th>
              <th className="px-4 py-3 text-right">Duration</th>
              <th className="px-4 py-3">Pacing</th>
              <th className="px-4 py-3 text-right">Size</th>
              <th className="px-4 py-3 text-right">Time</th>
              <th className="px-5 py-3 text-right sm:px-6">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {takes.map((take) => {
              const isSelected = take.id === activeTakeId;
              const pacing = evaluatePacing(take.durationSeconds, take.targetSeconds);
              const playable = Boolean(take.audioBase64);

              return (
                <tr
                  key={take.id}
                  className={isSelected ? 'bg-red-50/50' : 'hover:bg-slate-50/80'}
                >
                  <td className="px-5 py-3.5 sm:px-6">
                    <div className="font-medium text-slate-900">
                      {take.label}
                    </div>
                    <div className="font-tamil mt-0.5 max-w-xs truncate text-xs text-slate-500">
                      {take.scriptText}
                    </div>
                  </td>
                  <td className="px-4 py-3.5 text-slate-700 whitespace-nowrap">
                    {take.voice}
                  </td>
                  <td className="px-4 py-3.5 text-right font-mono text-slate-900 tabular-nums whitespace-nowrap">
                    {formatTimecode(take.durationSeconds)}
                  </td>
                  <td className="px-4 py-3.5 text-xs whitespace-nowrap">
                    {take.isSingleLine ? (
                      <span className="text-slate-500">Line preview</span>
                    ) : !playable ? (
                      <span className="text-slate-400">Reloaded metadata</span>
                    ) : (
                      <span
                        className={
                          pacing.status === 'on-target'
                            ? 'font-medium text-emerald-700'
                            : pacing.status === 'slow'
                            ? 'font-medium text-amber-700'
                            : 'text-slate-600'
                        }
                      >
                        {pacing.label}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3.5 text-right font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                    {formatBytes(take.byteLength)}
                  </td>
                  <td className="px-4 py-3.5 text-right font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                    {formatCreatedTime(take.createdAt)}
                  </td>
                  <td className="px-5 py-3.5 text-right sm:px-6 whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={!playable}
                        onClick={() => onLoadTake(take)}
                        aria-label={`Load ${take.label}`}
                        className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:text-slate-300 cursor-pointer"
                      >
                        <Play className="h-3 w-3" aria-hidden="true" />
                        <span>Open</span>
                      </button>
                      <button
                        type="button"
                        disabled={!playable}
                        onClick={() => onDownloadTakeWav(take)}
                        aria-label={`Download ${take.label} WAV`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:text-slate-300 cursor-pointer"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteTake(take.id)}
                        aria-label={`Delete ${take.label}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-red-700 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
