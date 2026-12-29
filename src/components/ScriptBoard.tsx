import {
  Check,
  Copy,
  Download,
  Loader2,
  Play,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import type { ScriptLine, TimedLineWindow } from '../types/studio';
import { countWords, formatTimecode } from '../utils/scriptUtils';

interface ScriptBoardProps {
  lines: ScriptLine[];
  windows: TimedLineWindow[];
  activeLineIndex: number;
  hasPlayableAudio: boolean;
  isGenerating: boolean;
  previewingLineId: string | null;
  previewedLineCount: number;
  onCombinePreviews: () => void;
  onUpdateLine: (id: string, text: string) => void;
  onAddLine: () => void;
  onRemoveLine: (id: string) => void;
  onResetScript: () => void;
  onPreviewLine: (line: ScriptLine, index: number) => void;
  onSeekToWindow: (startSeconds: number) => void;
}

export function ScriptBoard({
  lines,
  windows,
  activeLineIndex,
  hasPlayableAudio,
  isGenerating,
  previewingLineId,
  previewedLineCount,
  onCombinePreviews,
  onUpdateLine,
  onAddLine,
  onRemoveLine,
  onResetScript,
  onPreviewLine,
  onSeekToWindow,
}: ScriptBoardProps) {
  const [copied, setCopied] = useState(false);
  const wordCount = countWords(lines);

  const handleCopy = async () => {
    const text = lines
      .map((l) => l.text.trim())
      .filter(Boolean)
      .join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  return (
    <section
      aria-label="Voiceover script editor"
      className="rounded-xl border border-slate-200 bg-white"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4 sm:px-6">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Script Lines
          </h2>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 tabular-nums">
            <span className="whitespace-nowrap">{lines.length} lines</span>
            <span aria-hidden="true">·</span>
            <span className="whitespace-nowrap">{wordCount} words</span>
            <span aria-hidden="true" className="hidden sm:inline">
              ·
            </span>
            <span className="hidden sm:inline">
              Edit lines or preview pronunciation individually
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {previewedLineCount >= 2 && (
            <button
              type="button"
              onClick={onCombinePreviews}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-xs font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Download All ({previewedLineCount})</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Copy</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onResetScript}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reset Default</span>
          </button>
        </div>
      </div>

      <ol className="divide-y divide-slate-100">
        {lines.map((line, index) => {
          const win = windows[index];
          const isCurrent = hasPlayableAudio && activeLineIndex === index;
          const isPreviewing = previewingLineId === line.id;

          return (
            <li
              key={line.id}
              data-testid={`script-line-${index + 1}`}
              className={`group flex flex-col gap-2.5 px-5 py-3.5 transition-colors sm:flex-row sm:items-center sm:gap-4 sm:px-6 ${
                isCurrent ? 'bg-red-50/70' : 'hover:bg-slate-50/70'
              }`}
            >
              <div className="flex items-center justify-between gap-3 sm:w-32 sm:shrink-0 sm:flex-col sm:items-start sm:gap-0.5">
                <span
                  className={`font-mono text-xs font-medium tabular-nums ${
                    isCurrent ? 'text-red-700' : 'text-slate-400'
                  }`}
                >
                  {String(index + 1).padStart(2, '0')}
                </span>
                {win && (
                  <button
                    type="button"
                    disabled={!hasPlayableAudio}
                    onClick={() => onSeekToWindow(win.startSeconds)}
                    title={
                      hasPlayableAudio
                        ? `Jump to ${formatTimecode(win.startSeconds)}`
                        : 'Estimated timing window'
                    }
                    className={`whitespace-nowrap text-left font-mono text-[11px] tabular-nums ${
                      hasPlayableAudio
                        ? 'text-slate-600 underline decoration-slate-300 underline-offset-2 hover:text-red-700 cursor-pointer'
                        : 'text-slate-400 cursor-default'
                    }`}
                  >
                    {formatTimecode(win.startSeconds)} –{' '}
                    {formatTimecode(win.endSeconds)}
                  </button>
                )}
              </div>

              <div className="min-w-0 flex-1">
                <label htmlFor={`script-input-${line.id}`} className="sr-only">
                  Script line {index + 1}
                </label>
                <textarea
                  id={`script-input-${line.id}`}
                  rows={1}
                  value={line.text}
                  onChange={(e) => {
                    e.currentTarget.style.height = 'auto';
                    e.currentTarget.style.height = `${e.currentTarget.scrollHeight}px`;
                    onUpdateLine(line.id, e.target.value);
                  }}
                  placeholder="Enter spoken Tamil or mixed English line…"
                  className="font-tamil w-full resize-none overflow-hidden rounded-md border border-transparent bg-transparent px-2 py-1.5 text-[15px] leading-relaxed text-slate-900 placeholder:text-slate-400 [field-sizing:content] focus:border-slate-300 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={isGenerating || !line.text.trim()}
                  onClick={() => onPreviewLine(line, index)}
                  aria-label={`Preview line ${index + 1}`}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 disabled:cursor-not-allowed disabled:text-slate-300 whitespace-nowrap cursor-pointer"
                >
                  {isPreviewing ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-red-700" aria-hidden="true" />
                  ) : (
                    <Play className="h-3 w-3" aria-hidden="true" />
                  )}
                  <span>Preview</span>
                </button>

                <button
                  type="button"
                  disabled={lines.length <= 1}
                  onClick={() => onRemoveLine(line.id)}
                  aria-label={`Delete line ${index + 1}`}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-red-700 disabled:cursor-not-allowed disabled:opacity-30 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </li>
          );
        })}
      </ol>

      <div className="border-t border-slate-100 px-5 py-3 sm:px-6">
        <button
          type="button"
          onClick={onAddLine}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Add Line</span>
        </button>
      </div>
    </section>
  );
}
