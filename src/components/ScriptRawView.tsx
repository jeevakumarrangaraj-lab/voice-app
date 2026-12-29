import { useState } from 'react';
import { Check, Copy, Download, RotateCcw } from 'lucide-react';
import type { PauseStyle, ScriptLine, ScriptTemplate } from '../types/studio';
import {
  SCRIPT_TEMPLATES,
  buildSrtCaptions,
  countWords,
  createSampleTemplateLines,
  joinScriptLines,
  parseScriptTextToLines,
} from '../utils/scriptUtils';

interface ScriptRawViewProps {
  lines: ScriptLine[];
  pauseStyle: PauseStyle;
  captionDuration: number;
  onReplaceLines: (lines: ScriptLine[]) => void;
  onApplyTemplate: (template: ScriptTemplate) => void;
  onResetScript: () => void;
  onDownloadSrt: () => void;
}

export function ScriptRawView({
  lines,
  pauseStyle,
  captionDuration,
  onReplaceLines,
  onApplyTemplate,
  onResetScript,
  onDownloadSrt,
}: ScriptRawViewProps) {
  const [draft, setDraft] = useState(() => joinScriptLines(lines));
  const [copiedScript, setCopiedScript] = useState(false);
  const [copiedSrt, setCopiedSrt] = useState(false);
  const [activeTemplateId, setActiveTemplateId] = useState<string>(
    () => SCRIPT_TEMPLATES[0]?.id ?? 'mix-ad-brand'
  );

  const srtPreview = buildSrtCaptions(
    lines,
    pauseStyle,
    Math.max(1, captionDuration)
  );
  const wordCount = countWords(lines);

  const handleApplyDraft = () => {
    const parsed = parseScriptTextToLines(draft);
    if (parsed.length > 0) {
      onReplaceLines(parsed);
    }
  };

  const handleTemplateSelect = (template: ScriptTemplate) => {
    setActiveTemplateId(template.id);
    setDraft(template.lines.join('\n'));
    onApplyTemplate(template);
  };

  const handleReset = () => {
    setActiveTemplateId(SCRIPT_TEMPLATES[0]?.id ?? 'mix-ad-brand');
    onResetScript();
    setDraft(joinScriptLines(createSampleTemplateLines()));
  };

  const copyText = async (content: string, kind: 'script' | 'srt') => {
    try {
      await navigator.clipboard.writeText(content);
      if (kind === 'script') {
        setCopiedScript(true);
        window.setTimeout(() => setCopiedScript(false), 1800);
      } else {
        setCopiedSrt(true);
        window.setTimeout(() => setCopiedSrt(false), 1800);
      }
    } catch {
      // Ignore if clipboard blocked
    }
  };

  return (
    <div className="space-y-6">
      <section
        aria-label="Voiceover script templates"
        className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6"
      >
        <h2 className="text-base font-semibold text-slate-900">
          Script Templates
        </h2>
        <p className="mt-0.5 text-xs text-slate-500">
          Start with a structured voiceover format and customize the lines
        </p>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {SCRIPT_TEMPLATES.map((tpl) => {
            const selected = activeTemplateId === tpl.id;
            return (
              <button
                key={tpl.id}
                type="button"
                aria-pressed={selected}
                onClick={() => handleTemplateSelect(tpl)}
                className={`rounded-lg border p-3.5 text-left transition-colors cursor-pointer ${
                  selected
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-white'
                }`}
              >
                <div className="text-sm font-semibold">{tpl.title}</div>
                <div
                  className={`mt-1 text-xs tabular-nums ${
                    selected ? 'text-slate-300' : 'text-slate-500'
                  }`}
                >
                  {tpl.category} · {tpl.lines.length} lines · ~{tpl.targetSeconds}s
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Full Script Editor
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                {lines.length} lines · {wordCount} words · One spoken line per row
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => copyText(joinScriptLines(lines), 'script')}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
              >
                {copiedScript ? (
                  <Check
                    className="h-3.5 w-3.5 text-emerald-700"
                    aria-hidden="true"
                  />
                ) : (
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{copiedScript ? 'Copied' : 'Copy'}</span>
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Reset</span>
              </button>
            </div>
          </div>

          <label htmlFor="raw-script-textarea" className="sr-only">
            Full Tamil script text
          </label>
          <textarea
            id="raw-script-textarea"
            rows={12}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            className="font-tamil mt-4 w-full resize-y rounded-lg border border-slate-200 bg-slate-50 p-4 text-[15px] leading-8 text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none"
          />

          <div className="mt-4 flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={!draft.trim()}
              onClick={handleApplyDraft}
              className="inline-flex h-10 items-center rounded-lg bg-slate-900 px-4 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-300 cursor-pointer"
            >
              Update Studio Lines
            </button>
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Timed Captions (SRT)
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                Timed across {captionDuration.toFixed(1)}s
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => copyText(srtPreview, 'srt')}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
              >
                {copiedSrt ? (
                  <Check
                    className="h-3.5 w-3.5 text-emerald-700"
                    aria-hidden="true"
                  />
                ) : (
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{copiedSrt ? 'Copied' : 'Copy SRT'}</span>
              </button>
              <button
                type="button"
                onClick={onDownloadSrt}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-900 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Download</span>
              </button>
            </div>
          </div>

          <pre className="font-mono mt-4 max-h-[348px] overflow-auto rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs leading-6 text-slate-700 whitespace-pre-wrap">
            {srtPreview}
          </pre>
        </section>
      </div>
    </div>
  );
}
