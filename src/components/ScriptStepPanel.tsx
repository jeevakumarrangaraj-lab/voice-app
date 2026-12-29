import { useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  FileSpreadsheet,
  FileText,
  Languages,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  LineEmotion,
  PronunciationEntry,
  ScriptLanguage,
  ScriptLine,
  ScriptTemplate,
  StudioSettings,
  TakeRecord,
  TimedLineWindow,
  VideoType,
  VoiceName,
} from '../types/studio';
import {
  EMOTION_OPTIONS,
  PAUSE_SECONDS_MAP,
  SCRIPT_LANGUAGE_OPTIONS,
  VOICE_OPTIONS,
  computeLinePreviewSignature,
  formatTimecode,
  getScriptTemplatesForVideoType,
  joinScriptLines,
  parseScriptTextToLines,
} from '../utils/scriptUtils';
import { VIDEO_TYPE_OPTIONS, getVideoTypeLabel } from '../utils/videoTypeConfig';

interface ScriptStepPanelProps {
  lines: ScriptLine[];
  windows: TimedLineWindow[];
  settings: StudioSettings;
  dictionary: PronunciationEntry[];
  linePreviewsById: Map<string, TakeRecord>;
  previewingLineId: string | null;
  isGenerating: boolean;
  isTranslating: boolean;
  translateNotice: string | null;
  onUpdateLine: (id: string, patch: Partial<ScriptLine>) => void;
  onReplaceLines: (lines: ScriptLine[]) => void;
  onAddLine: () => void;
  onRemoveLine: (id: string) => void;
  onResetScript: () => void;
  onApplyTemplate: (template: ScriptTemplate) => void;
  onPreviewLine: (line: ScriptLine, index: number) => void;
  onPlayLinePreview: (take: TakeRecord) => void;
  onUpdateDictionary: (next: PronunciationEntry[]) => void;
  onOpenAiWriter: () => void;
  onOpenBulkCsv: () => void;
  onChangeScriptLanguage: (lang: ScriptLanguage) => void;
  onChangeVideoType: (videoType: VideoType) => void;
  onChangeCustomVideoType: (custom: string) => void;
  onTranslateScript: () => void;
}

export function ScriptStepPanel({
  lines,
  windows,
  settings,
  dictionary,
  linePreviewsById,
  previewingLineId,
  isGenerating,
  isTranslating,
  translateNotice,
  onUpdateLine,
  onReplaceLines,
  onAddLine,
  onRemoveLine,
  onResetScript,
  onApplyTemplate,
  onPreviewLine,
  onPlayLinePreview,
  onUpdateDictionary,
  onOpenAiWriter,
  onOpenBulkCsv,
  onChangeScriptLanguage,
  onChangeVideoType,
  onChangeCustomVideoType,
  onTranslateScript,
}: ScriptStepPanelProps) {
  const [subTab, setSubTab] = useState<'lines' | 'bulk' | 'dict'>('lines');
  const [rawText, setRawText] = useState(() => joinScriptLines(lines));
  const [newWord, setNewWord] = useState('');
  const [newSpoken, setNewSpoken] = useState('');
  const [showTemplates, setShowTemplates] = useState(false);

  const activeTemplates = getScriptTemplatesForVideoType(
    settings.scriptLanguage,
    settings.videoType
  );
  const translateLabel =
    settings.scriptLanguage === 'en' ? 'Translate to Tamil' : 'Translate to English';
  const isScriptEmpty = lines.every((l) => !l.text.trim());
  const videoTypeLabel = getVideoTypeLabel(settings.videoType, settings.customVideoType);

  const handleOpenBulk = () => {
    setRawText(joinScriptLines(lines));
    setSubTab('bulk');
  };

  const handleApplyBulk = () => {
    const parsed = parseScriptTextToLines(rawText);
    if (parsed.length > 0) {
      const merged = parsed.map((p, idx) => ({
        ...(lines[idx]
          ? {
              id: lines[idx].id,
              speakerVoice: lines[idx].speakerVoice,
              emotion: lines[idx].emotion,
              pauseAfterSeconds: lines[idx].pauseAfterSeconds,
            }
          : { id: `line-${Date.now()}-${idx}` }),
        text: p.text,
      }));
      onReplaceLines(merged);
    }
    setSubTab('lines');
  };

  const handleAddDictEntry = () => {
    if (!newWord.trim() || !newSpoken.trim()) return;
    onUpdateDictionary([
      ...dictionary,
      { id: `pron-${Date.now()}`, word: newWord.trim(), spokenAs: newSpoken.trim() },
    ]);
    setNewWord('');
    setNewSpoken('');
  };

  const defaultPause = PAUSE_SECONDS_MAP[settings.pauseStyle];

  return (
    <div className="flex flex-col gap-3">
      {/* Top Script Language Switcher: Tamil | English | Tamil-English mix */}
      <div
        role="group"
        aria-label="Script language"
        className="grid grid-cols-3 gap-1 rounded-lg bg-zinc-200/70 p-1 dark:bg-zinc-800"
      >
        {SCRIPT_LANGUAGE_OPTIONS.map((opt) => {
          const active = settings.scriptLanguage === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChangeScriptLanguage(opt.id)}
              aria-pressed={active}
              className={`min-h-[38px] rounded-md px-2 py-1 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                active
                  ? 'bg-[#b91c1c] text-white shadow-sm'
                  : 'text-zinc-700 hover:text-zinc-900 dark:text-zinc-300 dark:hover:text-zinc-100'
              }`}
            >
              <span className="hidden sm:inline">{opt.label}</span>
              <span className="sm:hidden">{opt.shortLabel}</span>
            </button>
          );
        })}
      </div>

      {/* Audio Format Selector */}
      <div className="flex flex-col gap-2 rounded-xl border border-zinc-200 bg-white p-2.5 dark:border-zinc-800 dark:bg-zinc-900">
        <label className="flex items-center justify-between gap-3 text-xs font-medium text-zinc-700 dark:text-zinc-300">
          <span className="shrink-0">Audio format</span>
          <select
            value={settings.videoType}
            onChange={(e) => onChangeVideoType(e.target.value as VideoType)}
            aria-label="Audio format"
            className="min-h-[38px] flex-1 max-w-[230px] rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 text-xs font-semibold text-zinc-900 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
          >
            {VIDEO_TYPE_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>
        {settings.videoType === 'custom' && (
          <input
            type="text"
            value={settings.customVideoType || ''}
            onChange={(e) => onChangeCustomVideoType(e.target.value)}
            placeholder="Specify audio format (e.g. Podcast intro, Course lesson)…"
            aria-label="Custom audio format name"
            className="min-h-[38px] w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
          />
        )}
      </div>

      <div className="flex flex-col gap-2">
        <div className="grid grid-cols-3 gap-1 rounded-lg bg-zinc-200/70 p-1 dark:bg-zinc-800">
          <button
            type="button"
            onClick={() => setSubTab('lines')}
            className={`min-h-[36px] rounded-md px-2 py-1 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
              subTab === 'lines'
                ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-900 dark:text-zinc-100'
                : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
            }`}
          >
            Lines ({lines.length})
          </button>
          <button
            type="button"
            onClick={handleOpenBulk}
            className={`min-h-[36px] rounded-md px-2 py-1 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
              subTab === 'bulk'
                ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-900 dark:text-zinc-100'
                : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
            }`}
          >
            Bulk
          </button>
          <button
            type="button"
            onClick={() => setSubTab('dict')}
            className={`min-h-[36px] rounded-md px-2 py-1 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
              subTab === 'dict'
                ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-900 dark:text-zinc-100'
                : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
            }`}
          >
            Pronounce ({dictionary.length})
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          <button
            type="button"
            onClick={onOpenAiWriter}
            className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-lg border border-zinc-200 bg-white px-2 py-1.5 text-xs font-medium text-zinc-800 whitespace-nowrap hover:border-[#b91c1c] hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#b91c1c]" aria-hidden="true" />
            <span>AI Write</span>
          </button>
          <button
            type="button"
            onClick={onTranslateScript}
            disabled={isTranslating || isScriptEmpty}
            title="Creates a translated copy as a new project and keeps the original"
            className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-lg border border-zinc-200 bg-white px-2 py-1.5 text-xs font-medium text-zinc-800 whitespace-nowrap hover:border-[#b91c1c] hover:bg-zinc-50 disabled:opacity-45 disabled:cursor-not-allowed dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
          >
            {isTranslating ? (
              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#b91c1c]" aria-hidden="true" />
            ) : (
              <Languages className="h-3.5 w-3.5 shrink-0 text-[#b91c1c]" aria-hidden="true" />
            )}
            <span className="truncate">{isTranslating ? 'Translating…' : 'Translate'}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowTemplates((v) => !v)}
            className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-lg border border-zinc-200 bg-white px-2 py-1.5 text-xs font-medium text-zinc-700 whitespace-nowrap hover:border-[#b91c1c] hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <FileText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Templates</span>
          </button>
          <button
            type="button"
            onClick={onOpenBulkCsv}
            className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-lg border border-zinc-200 bg-white px-2 py-1.5 text-xs font-medium text-zinc-700 whitespace-nowrap hover:border-[#b91c1c] hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Bulk CSV</span>
          </button>
        </div>
      </div>

      {translateNotice && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">
          {translateNotice}
        </div>
      )}

      {showTemplates && (
        <div className="flex flex-col gap-2 rounded-xl border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-900/70">
          <div className="flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400">
            <span>
              {settings.scriptLanguage === 'en'
                ? 'English Templates'
                : settings.scriptLanguage === 'ta'
                ? 'Tamil Templates'
                : 'Tamil-English Mix Templates'}
            </span>
            <button
              type="button"
              onClick={onTranslateScript}
              disabled={isTranslating || isScriptEmpty}
              className="font-medium text-[#b91c1c] hover:underline disabled:opacity-40 dark:text-red-400 cursor-pointer"
            >
              {translateLabel}
            </button>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {activeTemplates.map((tpl) => {
              const isMatchedType = tpl.videoType === settings.videoType;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => {
                    onApplyTemplate(tpl);
                    setShowTemplates(false);
                  }}
                  className={`flex flex-col items-start rounded-lg border bg-white p-3 text-left transition-colors hover:border-[#b91c1c] dark:bg-zinc-900 cursor-pointer ${
                    isMatchedType
                      ? 'border-[#b91c1c]/50 ring-1 ring-[#b91c1c]/20'
                      : 'border-zinc-200 dark:border-zinc-700'
                  }`}
                >
                  <span className="font-tamil text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    {tpl.title}
                  </span>
                  <span className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                    {tpl.category} · {tpl.lines.length} lines · {tpl.targetSeconds}s
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {subTab === 'lines' && (
        <div className="flex flex-col gap-3">
          {isScriptEmpty && (
            <div className="rounded-xl border border-dashed border-zinc-300 bg-zinc-50/90 p-3.5 text-xs dark:border-zinc-700 dark:bg-zinc-900/60">
              <p className="font-semibold text-zinc-800 dark:text-zinc-200">
                Ready for your {videoTypeLabel} script
              </p>
              <p className="mt-1 text-zinc-500 dark:text-zinc-400">
                Type your lines below, paste via Bulk, or generate ideas for this audio format.
              </p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={onOpenAiWriter}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-[#b91c1c] px-3 text-xs font-semibold text-white hover:bg-[#991b1b] cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  Write with AI
                </button>
                <button
                  type="button"
                  onClick={() => setShowTemplates(true)}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 text-xs font-medium text-zinc-800 hover:border-[#b91c1c] dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 cursor-pointer"
                >
                  <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                  Browse Templates
                </button>
              </div>
            </div>
          )}

          {lines.map((line, index) => {
            const win = windows.find((w) => w.id === line.id);
            const preview = linePreviewsById.get(line.id) ?? null;
            const currentSig = computeLinePreviewSignature(line, settings);
            const isOutdated = Boolean(
              preview && preview.previewSignature && preview.previewSignature !== currentSig
            );
            const isLineLoading = previewingLineId === line.id;

            return (
              <div
                key={line.id}
                className="rounded-xl border border-zinc-200 bg-white p-3 transition-colors dark:border-zinc-800 dark:bg-zinc-900"
              >
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs text-zinc-500 tabular-nums dark:text-zinc-400">
                    <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    {win && (
                      <span className="font-mono whitespace-nowrap">
                        {formatTimecode(win.startSeconds)} – {formatTimecode(win.endSeconds)}
                      </span>
                    )}
                    {isOutdated && (
                      <span className="inline-flex items-center gap-1 font-medium text-amber-700 dark:text-amber-400">
                        <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                        Outdated
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    {preview?.audioBase64 && (
                      <button
                        type="button"
                        onClick={() => onPlayLinePreview(preview)}
                        aria-label={`Play preview for line ${index + 1}`}
                        className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-md text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800 cursor-pointer"
                      >
                        <Play className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onPreviewLine(line, index)}
                      disabled={isGenerating || !line.text.trim()}
                      aria-label={preview ? `Regenerate line ${index + 1}` : `Preview line ${index + 1}`}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-md border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:border-[#b91c1c] hover:text-[#b91c1c] disabled:opacity-45 disabled:cursor-not-allowed dark:border-zinc-700 dark:text-zinc-200 dark:hover:border-red-400 dark:hover:text-red-400 cursor-pointer"
                    >
                      {isLineLoading ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <RefreshCw className="h-3 w-3" aria-hidden="true" />
                      )}
                      <span>{preview ? 'Regen' : 'Preview'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveLine(line.id)}
                      disabled={lines.length <= 1}
                      aria-label={`Delete line ${index + 1}`}
                      className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-md text-zinc-400 hover:bg-red-50 hover:text-[#b91c1c] disabled:opacity-30 dark:hover:bg-red-950/40 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <label htmlFor={`script-line-${line.id}`} className="sr-only">
                  Script line {index + 1}
                </label>
                <textarea
                  id={`script-line-${line.id}`}
                  value={line.text}
                  onChange={(e) => onUpdateLine(line.id, { text: e.target.value })}
                  rows={2}
                  placeholder={
                    settings.scriptLanguage === 'en'
                      ? 'Enter spoken English voiceover line…'
                      : settings.scriptLanguage === 'ta'
                      ? 'Enter spoken Tamil line…'
                      : 'Enter spoken Tamil or mixed English line…'
                  }
                  className="font-tamil w-full resize-y rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-[#b91c1c] focus:bg-white dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-red-400"
                />

                {/* Per-line emotion, pause, and two-voice speaker controls */}
                <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs">
                  <label className="flex items-center gap-1 text-zinc-500 dark:text-zinc-400">
                    <span>Tone</span>
                    <select
                      value={line.emotion || 'auto'}
                      onChange={(e) =>
                        onUpdateLine(line.id, { emotion: e.target.value as LineEmotion })
                      }
                      aria-label={`Tone for line ${index + 1}`}
                      className="min-h-[34px] rounded-md border border-zinc-200 bg-zinc-50 px-2 py-1 text-xs text-zinc-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                    >
                      {EMOTION_OPTIONS.map((em) => (
                        <option key={em.id} value={em.id}>
                          {em.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="flex items-center gap-1 text-zinc-500 dark:text-zinc-400">
                    <span>Pause</span>
                    <input
                      type="number"
                      min={0}
                      max={3}
                      step={0.05}
                      value={line.pauseAfterSeconds ?? defaultPause}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        if (Number.isFinite(val)) {
                          onUpdateLine(line.id, {
                            pauseAfterSeconds: Math.min(3, Math.max(0, val)),
                          });
                        }
                      }}
                      aria-label={`Pause after line ${index + 1} in seconds`}
                      className="min-h-[34px] w-16 rounded-md border border-zinc-200 bg-zinc-50 px-2 py-1 font-mono text-xs text-zinc-800 tabular-nums dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                    />
                    <span>s</span>
                  </label>

                  {settings.twoVoiceMode && (
                    <label className="flex items-center gap-1 text-zinc-500 dark:text-zinc-400">
                      <span>Speaker</span>
                      <select
                        value={line.speakerVoice || settings.voice}
                        onChange={(e) =>
                          onUpdateLine(line.id, {
                            speakerVoice: e.target.value as VoiceName,
                          })
                        }
                        aria-label={`Speaker voice for line ${index + 1}`}
                        className="min-h-[34px] rounded-md border border-zinc-200 bg-zinc-50 px-2 py-1 text-xs text-zinc-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                      >
                        {VOICE_OPTIONS.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.label} ({v.gender})
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>
              </div>
            );
          })}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={onAddLine}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-dashed border-zinc-300 px-4 py-2 text-xs font-medium text-zinc-700 hover:border-[#b91c1c] hover:text-[#b91c1c] dark:border-zinc-700 dark:text-zinc-200 cursor-pointer"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add Line
            </button>
            <button
              type="button"
              onClick={onResetScript}
              className="min-h-[40px] rounded-lg px-3 py-1.5 text-xs font-medium text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100 cursor-pointer"
            >
              Clear Script
            </button>
          </div>
        </div>
      )}

      {subTab === 'bulk' && (
        <div className="flex flex-col gap-3 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            One line per row. Saving keeps line IDs matched where positions stay aligned.
          </p>
          <textarea
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            rows={10}
            aria-label="Bulk script editor"
            className="font-tamil w-full rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setSubTab('lines')}
              className="min-h-[44px] rounded-lg border border-zinc-200 px-4 py-2 text-xs font-medium text-zinc-700 dark:border-zinc-700 dark:text-zinc-200 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleApplyBulk}
              className="min-h-[44px] rounded-lg bg-[#b91c1c] px-4 py-2 text-xs font-semibold text-white hover:bg-[#991b1b] cursor-pointer"
            >
              Apply Script
            </button>
          </div>
        </div>
      )}

      {subTab === 'dict' && (
        <div className="flex flex-col gap-3 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex items-start gap-2 text-xs text-zinc-600 dark:text-zinc-400">
            <BookOpen className="mt-0.5 h-4 w-4 shrink-0 text-[#b91c1c]" aria-hidden="true" />
            <p>
              Replace how words are spoken when generating voiceover audio. Original spelling stays untouched in captions and SRT exports.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_auto]">
            <input
              type="text"
              value={newWord}
              onChange={(e) => setNewWord(e.target.value)}
              placeholder="Word (e.g. YourBrand)"
              aria-label="Dictionary word"
              className="min-h-[44px] rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
            <input
              type="text"
              value={newSpoken}
              onChange={(e) => setNewSpoken(e.target.value)}
              placeholder="Speak as (e.g. யுவர் பிராண்ட்)"
              aria-label="Pronunciation replacement"
              className="font-tamil min-h-[44px] rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
            <button
              type="button"
              onClick={handleAddDictEntry}
              className="min-h-[44px] rounded-lg bg-[#b91c1c] px-4 text-xs font-semibold text-white hover:bg-[#991b1b] cursor-pointer"
            >
              Add
            </button>
          </div>

          {dictionary.length === 0 ? (
            <p className="py-4 text-center text-xs text-zinc-500">
              No pronunciation overrides yet.
            </p>
          ) : (
            <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {dictionary.map((entry) => (
                <li
                  key={entry.id}
                  className="flex items-center justify-between gap-3 py-2.5 text-sm"
                >
                  <div className="min-w-0">
                    <span className="font-medium text-zinc-900 dark:text-zinc-100">
                      {entry.word}
                    </span>
                    <span className="mx-2 text-zinc-400">→</span>
                    <span className="font-tamil text-zinc-700 dark:text-zinc-300">
                      {entry.spokenAs}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateDictionary(dictionary.filter((d) => d.id !== entry.id))
                    }
                    aria-label={`Remove ${entry.word}`}
                    className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-md text-zinc-400 hover:bg-red-50 hover:text-[#b91c1c] dark:hover:bg-red-950/40 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
