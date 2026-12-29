import { useState } from 'react';
import { GripVertical } from 'lucide-react';
import type { ScriptLine, TakeRecord, TimedLineWindow } from '../types/studio';
import { formatTimecode } from '../utils/scriptUtils';

interface TimelineBarProps {
  lines: ScriptLine[];
  windows: TimedLineWindow[];
  activeTake: TakeRecord | null;
  currentTime: number;
  durationSeconds: number;
  onSeek: (timeSeconds: number) => void;
  onReorderLines: (fromIndex: number, toIndex: number) => void;
}

export function TimelineBar({
  lines,
  windows,
  activeTake,
  currentTime,
  durationSeconds,
  onSeek,
  onReorderLines,
}: TimelineBarProps) {
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);

  const safeTotal = Math.max(
    0.5,
    durationSeconds ||
      (windows.length > 0 ? windows[windows.length - 1].endSeconds : 1)
  );
  const progressPct = Math.min(100, Math.max(0, (currentTime / safeTotal) * 100));
  const peaks = activeTake?.peaks ?? [];
  const hasExact = windows.some((w) => w.isExact);

  return (
    <section
      aria-label="Waveform timeline with draggable script blocks"
      className="rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 dark:border-zinc-800 dark:bg-zinc-900"
    >
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
        <span className="font-medium text-zinc-700 dark:text-zinc-200">
          Timeline · Drag blocks to reorder lines
        </span>
        <span className="font-mono tabular-nums">
          {formatTimecode(currentTime)} / {formatTimecode(safeTotal)}
          {hasExact ? ' · Exact' : ' · Est.'}
        </span>
      </div>

      {/* Interactive waveform scrub bar */}
      <button
        type="button"
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
          onSeek(ratio * safeTotal);
        }}
        disabled={!activeTake?.audioBase64}
        aria-label="Seek audio waveform"
        className="relative flex h-9 w-full items-center gap-[2px] overflow-hidden rounded-lg bg-zinc-100 px-2 disabled:cursor-default dark:bg-zinc-800/80 cursor-pointer"
      >
        {(peaks.length > 0 ? peaks : Array.from({ length: 64 }, (_, i) => 0.22 + Math.abs(Math.sin(i * 0.45)) * 0.45)).map(
          (peak, idx, arr) => {
            const pct = (idx / Math.max(1, arr.length - 1)) * 100;
            const filled = activeTake?.audioBase64 && pct <= progressPct;
            return (
              <span
                key={idx}
                className={`flex-1 rounded-full ${
                  filled
                    ? 'bg-[#b91c1c]'
                    : 'bg-zinc-300 dark:bg-zinc-600'
                }`}
                style={{ height: `${Math.max(14, Math.round(peak * 86))}%` }}
              />
            );
          }
        )}
        {activeTake?.audioBase64 && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-zinc-900 dark:bg-white"
            style={{ left: `${progressPct}%` }}
          />
        )}
      </button>

      {/* Draggable line blocks on the timeline */}
      <div className="studio-scroll mt-2 flex gap-1.5 overflow-x-auto pb-0.5">
        {lines.map((line, index) => {
          const win = windows.find((w) => w.id === line.id);
          const duration = win ? win.durationSeconds : 2;
          const widthPct = Math.max(11, Math.round((duration / safeTotal) * 100));
          const isCurrent =
            win &&
            currentTime >= win.startSeconds &&
            currentTime <= win.endSeconds &&
            Boolean(activeTake?.audioBase64);
          const isOver = overIndex === index && dragIndex !== null && dragIndex !== index;

          return (
            <div
              key={line.id}
              draggable
              onDragStart={(e) => {
                setDragIndex(index);
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', String(index));
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setOverIndex(index);
              }}
              onDragLeave={() => {
                if (overIndex === index) setOverIndex(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                const from = dragIndex ?? Number(e.dataTransfer.getData('text/plain'));
                if (Number.isFinite(from) && from !== index) {
                  onReorderLines(from, index);
                }
                setDragIndex(null);
                setOverIndex(null);
              }}
              onDragEnd={() => {
                setDragIndex(null);
                setOverIndex(null);
              }}
              onClick={() => {
                if (win && activeTake?.audioBase64) onSeek(win.startSeconds);
              }}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  if (win && activeTake?.audioBase64) onSeek(win.startSeconds);
                }
              }}
              style={{ flexBasis: `${widthPct}%`, minWidth: '88px' }}
              className={`group flex min-h-[42px] shrink-0 flex-col justify-between rounded-lg border px-2 py-1.5 text-left transition-colors cursor-grab active:cursor-grabbing ${
                isCurrent
                  ? 'border-[#b91c1c] bg-red-50 dark:bg-red-950/40'
                  : isOver
                  ? 'border-[#b91c1c] border-dashed bg-zinc-100 dark:bg-zinc-800'
                  : 'border-zinc-200 bg-zinc-50 hover:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-800/60 dark:hover:border-zinc-500'
              }`}
              aria-label={`Line ${index + 1}, ${duration.toFixed(1)} seconds, drag to reorder`}
            >
              <div className="flex items-center justify-between gap-1 text-[10px] font-mono text-zinc-500 tabular-nums dark:text-zinc-400">
                <span className="inline-flex items-center gap-0.5 font-semibold text-zinc-700 dark:text-zinc-200">
                  <GripVertical className="h-3 w-3 opacity-60" aria-hidden="true" />
                  L{index + 1}
                </span>
                <span>{duration.toFixed(1)}s</span>
              </div>
              <p className="font-tamil mt-0.5 truncate text-[11px] text-zinc-700 dark:text-zinc-300">
                {line.text || 'Empty line'}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
