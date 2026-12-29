import { Download, Play, Trash2 } from 'lucide-react';
import type { TakeRecord } from '../types/studio';
import { getAccentLabel } from '../utils/scriptUtils';
import { formatBytes } from '../utils/wavUtils';
import { BottomSheet } from './BottomSheet';

interface TakesDrawerProps {
  open: boolean;
  takes: TakeRecord[];
  activeTakeId: string | null;
  onLoadTake: (take: TakeRecord) => void;
  onDownloadWav: (take: TakeRecord) => void;
  onDownloadSrt: (take: TakeRecord) => void;
  onDeleteTake: (id: string) => void;
  onClose: () => void;
}

export function TakesDrawer({
  open,
  takes,
  activeTakeId,
  onLoadTake,
  onDownloadWav,
  onDownloadSrt,
  onDeleteTake,
  onClose,
}: TakesDrawerProps) {
  return (
    <BottomSheet open={open} title={`Saved Takes (${takes.length})`} onClose={onClose}>
      {takes.length === 0 ? (
        <p className="py-8 text-center text-sm text-zinc-500 dark:text-zinc-400">
          No takes saved yet. Generated takes and captions persist here automatically across refreshes.
        </p>
      ) : (
        <div className="flex flex-col gap-2.5">
          {takes.map((take) => {
            const active = take.id === activeTakeId;
            return (
              <div
                key={take.id}
                className={`rounded-xl border p-3.5 ${
                  active
                    ? 'border-[#b91c1c] bg-red-50/40 dark:bg-red-950/25'
                    : 'border-zinc-200 bg-white dark:border-zinc-700 dark:bg-zinc-900'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      {take.label}
                    </p>
                    <p className="mt-0.5 text-[11px] text-zinc-500 tabular-nums dark:text-zinc-400">
                      {take.voice} · {getAccentLabel(take.language)} · {take.durationSeconds.toFixed(1)}s ·{' '}
                      {formatBytes(take.byteLength)}
                      {take.lineTimings?.length ? ' · Exact SRT' : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteTake(take.id)}
                    aria-label={`Delete ${take.label}`}
                    className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-md text-zinc-400 hover:text-[#b91c1c] cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                <div className="mt-2.5 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onLoadTake(take);
                      onClose();
                    }}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#b91c1c] px-3 text-xs font-semibold text-white hover:bg-[#991b1b] cursor-pointer"
                  >
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    Load
                  </button>
                  <button
                    type="button"
                    onClick={() => onDownloadWav(take)}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-zinc-200 px-3 text-xs font-medium text-zinc-700 hover:border-[#b91c1c] dark:border-zinc-700 dark:text-zinc-200 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    WAV
                  </button>
                  {take.srtText && (
                    <button
                      type="button"
                      onClick={() => onDownloadSrt(take)}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-zinc-200 px-3 text-xs font-medium text-zinc-700 hover:border-[#b91c1c] dark:border-zinc-700 dark:text-zinc-200 cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      SRT
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </BottomSheet>
  );
}
