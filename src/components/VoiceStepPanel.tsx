import { useState } from 'react';
import {
  AlertCircle,
  Check,
  Layers,
  Loader2,
  Play,
  RotateCcw,
  Scale,
  Star,
  Users,
} from 'lucide-react';
import type {
  GenerationMode,
  ScriptSection,
  SectionGenerationState,
  StudioSettings,
  TtsModel,
  VoiceGenderFilter,
  VoiceName,
} from '../types/studio';
import {
  ACCENT_OPTIONS,
  VOICE_OPTIONS,
  getDefaultStyleDirectionForVideoType,
  isKnownDefaultStyleDirection,
} from '../utils/scriptUtils';

interface VoiceStepPanelProps {
  settings: StudioSettings;
  lineCount: number;
  isLongScript: boolean;
  plannedSections: ScriptSection[];
  sectionStates: SectionGenerationState[];
  isGenerating: boolean;
  favourites: VoiceName[];
  compareVoices: VoiceName[];
  samplingVoice: VoiceName | null;
  onToggleFavourite: (voice: VoiceName) => void;
  onToggleCompareVoice: (voice: VoiceName) => void;
  onOpenCompare: () => void;
  onPlaySample: (voice: VoiceName) => void;
  onGenerateSections: () => void;
  onRetrySection: (sectionId: string) => void;
  onJoinSections: () => void;
  onChange: (patch: Partial<StudioSettings>) => void;
}

const FILTERS: VoiceGenderFilter[] = ['All', 'Female', 'Male', 'Favourites'];

export function VoiceStepPanel({
  settings,
  lineCount,
  isLongScript,
  plannedSections,
  sectionStates,
  isGenerating,
  favourites,
  compareVoices,
  samplingVoice,
  onToggleFavourite,
  onToggleCompareVoice,
  onOpenCompare,
  onPlaySample,
  onGenerateSections,
  onRetrySection,
  onJoinSections,
  onChange,
}: VoiceStepPanelProps) {
  const [filter, setFilter] = useState<VoiceGenderFilter>('All');

  const visibleVoices = VOICE_OPTIONS.filter((v) => {
    if (filter === 'Favourites') return favourites.includes(v.id);
    if (filter === 'All') return true;
    return v.gender === filter;
  });

  const doneSectionsCount = sectionStates.filter(
    (s) => s.status === 'done' && Boolean(s.audioBase64)
  ).length;
  const totalSectionDuration = plannedSections.reduce(
    (sum, sec) => sum + sec.estimatedSeconds,
    0
  );

  return (
    <div className="flex flex-col gap-5">
      {/* Generation mode with explicit request count & long-video section queue */}
      <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Generation Mode
          </h3>
          <span className="font-mono text-[11px] text-zinc-500 tabular-nums dark:text-zinc-400">
            {settings.generationMode === 'sections'
              ? `${plannedSections.length} req`
              : settings.generationMode === 'per-line' || settings.twoVoiceMode
              ? `${lineCount} req`
              : '1 req'}
          </span>
        </div>
        <div className="grid grid-cols-3 gap-1.5 rounded-lg bg-zinc-100 p-1 dark:bg-zinc-800">
          {([
            { id: 'single', label: 'Single Request' },
            { id: 'sections', label: 'By Section' },
            { id: 'per-line', label: 'Exact Timings' },
          ] as { id: GenerationMode; label: string }[]).map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() => onChange({ generationMode: mode.id })}
              className={`min-h-[40px] rounded-md px-2 text-xs font-medium transition-colors cursor-pointer ${
                settings.generationMode === mode.id
                  ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-900 dark:text-zinc-100'
                  : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
              }`}
            >
              {mode.label}
            </button>
          ))}
        </div>

        {settings.generationMode === 'per-line' ? (
          <div className="mt-2.5 flex items-start gap-2 rounded-lg bg-amber-50 p-2.5 text-xs text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <p>
              Generates each line separately and stitches with real pauses for exact SRT timings. Uses <strong>{lineCount} requests</strong> before starting.
            </p>
          </div>
        ) : settings.generationMode === 'sections' ? (
          <p className="mt-2 text-xs text-zinc-600 dark:text-zinc-400">
            Splits longer scripts into <strong>{plannedSections.length} {plannedSections.length === 1 ? 'section' : 'sections'}</strong> ({plannedSections.length} {plannedSections.length === 1 ? 'request' : 'requests'} before starting), keeps finished parts if one fails, and joins them into one file.
          </p>
        ) : (
          <div className="mt-2 flex flex-col gap-2">
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Uses 1 request for the entire script. Timings are estimated from line length.
            </p>
            {isLongScript && plannedSections.length >= 2 && (
              <div className="flex items-center justify-between gap-2 rounded-lg bg-amber-50 px-2.5 py-2 text-xs text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
                <span>
                  Long script detected ({plannedSections.length} sections recommended).
                </span>
                <button
                  type="button"
                  onClick={() => onChange({ generationMode: 'sections' })}
                  className="shrink-0 font-semibold underline hover:no-underline cursor-pointer"
                >
                  Use By Section
                </button>
              </div>
            )}
          </div>
        )}

        {(settings.generationMode === 'sections' || plannedSections.length >= 2) && (
          <div className="mt-3 border-t border-zinc-200 pt-3 dark:border-zinc-800">
            <div className="mb-2 flex items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-zinc-800 dark:text-zinc-200">
                <Layers className="h-3.5 w-3.5 text-[#b91c1c]" aria-hidden="true" />
                Section Queue ({plannedSections.length} {plannedSections.length === 1 ? 'request' : 'requests'} · ~{Math.round(totalSectionDuration)}s)
              </span>
            </div>

            {sectionStates.length > 0 && (
              <ul className="mb-2.5 flex flex-col gap-1.5">
                {sectionStates.map((item) => {
                  const statusColor =
                    item.status === 'done'
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                      : item.status === 'error'
                      ? 'bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300'
                      : item.status === 'generating'
                      ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
                      : 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400';
                  const statusLabel =
                    item.status === 'done'
                      ? `${item.durationSeconds ? item.durationSeconds.toFixed(1) + 's ' : ''}Done`
                      : item.status === 'error'
                      ? 'Failed'
                      : item.status === 'generating'
                      ? 'Generating…'
                      : 'Pending';

                  return (
                    <li
                      key={item.section.id}
                      className="rounded-lg border border-zinc-200 px-2.5 py-2 text-xs dark:border-zinc-700"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                              {item.section.title}
                            </span>
                            <span className="font-mono text-[10px] text-zinc-500 tabular-nums">
                              {item.section.lines.length} {item.section.lines.length === 1 ? 'line' : 'lines'} · {item.section.charCount} chars · ~{Math.round(item.section.estimatedSeconds)}s
                            </span>
                          </div>
                          {item.error && (
                            <p className="mt-0.5 text-[11px] text-red-600 dark:text-red-400">
                              {item.error}
                            </p>
                          )}
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${statusColor}`}>
                            {statusLabel}
                          </span>
                          {(item.status === 'error' || item.status === 'done') && (
                            <button
                              type="button"
                              disabled={isGenerating}
                              onClick={() => onRetrySection(item.section.id)}
                              aria-label={`${item.status === 'error' ? 'Retry' : 'Regenerate'} ${item.section.title}`}
                              className="inline-flex min-h-[28px] items-center gap-1 rounded border border-zinc-200 bg-white px-2 text-[11px] font-medium text-zinc-700 hover:border-[#b91c1c] hover:text-[#b91c1c] disabled:opacity-45 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 cursor-pointer"
                            >
                              <RotateCcw className="h-3 w-3" aria-hidden="true" />
                              {item.status === 'error' ? 'Retry' : 'Redo'}
                            </button>
                          )}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isGenerating || plannedSections.length === 0}
                onClick={onGenerateSections}
                className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#b91c1c] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#991b1b] disabled:opacity-45 cursor-pointer"
              >
                {isGenerating ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                Generate Sections ({plannedSections.length} req)
              </button>
              {doneSectionsCount > 0 && (
                <button
                  type="button"
                  disabled={isGenerating}
                  onClick={onJoinSections}
                  className="inline-flex min-h-[38px] items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-medium text-zinc-800 hover:border-[#b91c1c] disabled:opacity-45 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 cursor-pointer"
                >
                  Join ({doneSectionsCount}/{sectionStates.length})
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Engine & Two-Voice Mode */}
      <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex flex-col gap-3">
          <div>
            <span className="mb-1.5 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
              Engine
            </span>
            <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-zinc-100 p-1 dark:bg-zinc-800">
              {([
                { id: 'gemini-3.8-flash-lite-tts', label: 'Standard' },
                { id: 'gemini-3.8-flash-tts', label: 'Persona Design' },
              ] as { id: TtsModel; label: string }[]).map((engine) => (
                <button
                  key={engine.id}
                  type="button"
                  onClick={() => onChange({ model: engine.id })}
                  className={`min-h-[40px] rounded-md px-2 text-xs font-medium transition-colors cursor-pointer ${
                    settings.model === engine.id
                      ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-900 dark:text-zinc-100'
                      : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                  }`}
                >
                  {engine.label}
                </button>
              ))}
            </div>
          </div>

          <label className="flex items-center justify-between gap-2 text-xs text-zinc-700 dark:text-zinc-300">
            <span>Accent / Locale</span>
            <select
              value={settings.language}
              aria-label="Voice accent and locale"
              onChange={(e) => {
                const nextLocale = e.target.value;
                const nextIsEnglish = nextLocale.startsWith('en-');
                const nextScriptLang = nextIsEnglish
                  ? 'en'
                  : settings.scriptLanguage === 'en'
                  ? 'mix'
                  : settings.scriptLanguage;
                const shouldSwapStyle = isKnownDefaultStyleDirection(settings.styleDirection);
                onChange({
                  language: nextLocale,
                  scriptLanguage: nextScriptLang,
                  ...(shouldSwapStyle
                    ? {
                        styleDirection: getDefaultStyleDirectionForVideoType(
                          nextScriptLang,
                          nextLocale,
                          settings.videoType
                        ),
                      }
                    : {}),
                });
              }}
              className="min-h-[40px] max-w-[205px] rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
            >
              {settings.scriptLanguage === 'en' ? (
                <>
                  <optgroup label="English Accents">
                    {ACCENT_OPTIONS.filter((a) => a.group === 'English').map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.label}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Tamil Accents">
                    {ACCENT_OPTIONS.filter((a) => a.group === 'Tamil').map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.label}
                      </option>
                    ))}
                  </optgroup>
                </>
              ) : (
                <>
                  <optgroup label="Tamil Accents">
                    {ACCENT_OPTIONS.filter((a) => a.group === 'Tamil').map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.label}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="English Accents">
                    {ACCENT_OPTIONS.filter((a) => a.group === 'English').map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.label}
                      </option>
                    ))}
                  </optgroup>
                </>
              )}
            </select>
          </label>

          <label className="flex min-h-[44px] items-center justify-between gap-3 rounded-lg border border-zinc-200 px-3 py-2 text-xs dark:border-zinc-700 cursor-pointer">
            <span className="flex items-center gap-2 font-medium text-zinc-800 dark:text-zinc-200">
              <Users className="h-4 w-4 text-[#b91c1c]" aria-hidden="true" />
              Two-Voice Mode (per-line speakers)
            </span>
            <input
              type="checkbox"
              checked={settings.twoVoiceMode}
              onChange={(e) =>
                onChange({
                  twoVoiceMode: e.target.checked,
                  ...(e.target.checked ? { generationMode: 'per-line' } : {}),
                })
              }
              className="h-4 w-4 accent-[#b91c1c]"
            />
          </label>
        </div>
      </div>

      {/* Voice library with sample play, favourites, tags, and compare */}
      <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Voices ({visibleVoices.length})
          </h3>
          {compareVoices.length > 0 && (
            <button
              type="button"
              onClick={onOpenCompare}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#b91c1c] px-3 py-1 text-xs font-semibold text-white hover:bg-[#991b1b] cursor-pointer"
            >
              <Scale className="h-3.5 w-3.5" aria-hidden="true" />
              Compare ({compareVoices.length}/3)
            </button>
          )}
        </div>

        <div className="mb-3 flex flex-wrap gap-1 rounded-lg bg-zinc-100 p-1 dark:bg-zinc-800">
          {FILTERS.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`min-h-[36px] flex-1 rounded-md px-2 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                filter === f
                  ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-900 dark:text-zinc-100'
                  : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
              }`}
            >
              {f}
            </button>
          ))}
        </div>

        {visibleVoices.length === 0 ? (
          <p className="py-6 text-center text-xs text-zinc-500">
            No favourite voices yet. Tap the star on any voice card.
          </p>
        ) : (
          <div className="studio-scroll flex max-h-[380px] flex-col gap-2 overflow-y-auto pr-1">
            {visibleVoices.map((voice) => {
              const selected = settings.voice === voice.id;
              const isFav = favourites.includes(voice.id);
              const isCompared = compareVoices.includes(voice.id);
              const isSampling = samplingVoice === voice.id;

              return (
                <div
                  key={voice.id}
                  className={`rounded-xl border p-3 transition-colors ${
                    selected
                      ? 'border-[#b91c1c] bg-red-50/60 dark:bg-red-950/25'
                      : 'border-zinc-200 bg-zinc-50/60 dark:border-zinc-700/80 dark:bg-zinc-800/40'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onChange({ voice: voice.id })}
                      className="min-w-0 flex-1 text-left cursor-pointer"
                      aria-pressed={selected}
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                          {voice.label}
                        </span>
                        {selected && (
                          <Check className="h-3.5 w-3.5 text-[#b91c1c]" aria-hidden="true" />
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-zinc-600 dark:text-zinc-400">
                        {voice.description}
                      </p>
                      <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                        {voice.gender} · {voice.pitch} · {voice.tags.join(' · ')}
                      </p>
                    </button>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onPlaySample(voice.id)}
                        disabled={samplingVoice !== null}
                        aria-label={`Play cached sample for ${voice.label}`}
                        title="Play sample (cached to save quota)"
                        className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-700 hover:border-[#b91c1c] hover:text-[#b91c1c] disabled:opacity-45 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 cursor-pointer"
                      >
                        {isSampling ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Play className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleFavourite(voice.id)}
                        aria-label={`${isFav ? 'Remove' : 'Add'} ${voice.label} ${isFav ? 'from' : 'to'} favourites`}
                        className={`inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                          isFav
                            ? 'border-amber-300 bg-amber-50 text-amber-600 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-400'
                            : 'border-zinc-200 bg-white text-zinc-400 hover:text-amber-500 dark:border-zinc-700 dark:bg-zinc-900'
                        }`}
                      >
                        <Star
                          className={`h-3.5 w-3.5 ${isFav ? 'fill-current' : ''}`}
                          aria-hidden="true"
                        />
                      </button>
                    </div>
                  </div>

                  <div className="mt-2 flex items-center justify-between border-t border-zinc-200/70 pt-2 text-[11px] dark:border-zinc-700/70">
                    <span className="text-zinc-500 dark:text-zinc-400">
                      Best for {voice.bestFor}
                    </span>
                    <button
                      type="button"
                      onClick={() => onToggleCompareVoice(voice.id)}
                      className={`font-medium transition-colors cursor-pointer ${
                        isCompared
                          ? 'text-[#b91c1c] dark:text-red-400'
                          : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                      }`}
                    >
                      {isCompared ? 'In Compare ✓' : '+ Compare'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
