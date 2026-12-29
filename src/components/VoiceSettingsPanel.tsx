import { useState } from 'react';
import type {
  MusicBedType,
  PauseStyle,
  StudioSettings,
  TtsModel,
  VoiceGenderFilter,
  VoiceName,
} from '../types/studio';
import {
  DEFAULT_STYLE_DIRECTION,
  DELIVERY_PRESETS,
  VOICE_OPTIONS,
  evaluatePacing,
} from '../utils/scriptUtils';
import { MUSIC_BED_OPTIONS } from '../utils/musicBed';

interface VoiceSettingsPanelProps {
  settings: StudioSettings;
  estimatedDuration: number;
  actualDuration: number | null;
  onChange: (patch: Partial<StudioSettings>) => void;
}

const PAUSE_OPTIONS: { id: PauseStyle; label: string; hint: string }[] = [
  { id: 'tight', label: 'Tight', hint: '0.2s' },
  { id: 'short', label: 'Short', hint: '0.35s' },
  { id: 'medium', label: 'Medium', hint: '0.6s' },
];

const MODEL_OPTIONS: { id: TtsModel; label: string; detail: string }[] = [
  {
    id: 'gemini-3.8-flash-lite-tts',
    label: 'Standard',
    detail: 'Fast, crisp everyday ad narration',
  },
  {
    id: 'gemini-3.8-flash-tts',
    label: 'Persona Design',
    detail: 'Richer vocal persona & expression (separate quota)',
  },
];

const LANGUAGE_OPTIONS = [
  { code: 'ta-IN', label: 'Tamil (India)' },
  { code: 'ta-SG', label: 'Tamil (Singapore)' },
  { code: 'en-IN', label: 'English (India)' },
];

const GENDER_FILTERS: VoiceGenderFilter[] = ['All', 'Female', 'Male'];

export function VoiceSettingsPanel({
  settings,
  estimatedDuration,
  actualDuration,
  onChange,
}: VoiceSettingsPanelProps) {
  const [genderFilter, setGenderFilter] = useState<VoiceGenderFilter>('All');

  const filteredVoices = VOICE_OPTIONS.filter((voice) =>
    genderFilter === 'All' ? true : voice.gender === genderFilter
  );

  const referenceDuration = actualDuration ?? estimatedDuration;
  const pacing = evaluatePacing(referenceDuration, settings.targetSeconds);

  return (
    <aside
      aria-label="Voice and delivery settings"
      className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6"
    >
      <div className="border-b border-slate-100 pb-4">
        <h2 className="text-base font-semibold text-slate-900">
          Voice &amp; Delivery
        </h2>
        <p className="mt-0.5 text-xs text-slate-500">
          {VOICE_OPTIONS.length} studio voices tuned for spoken Tamil
        </p>
      </div>

      {/* Voice selector with gender filter */}
      <fieldset className="mt-5">
        <div className="flex items-center justify-between gap-2">
          <legend className="text-xs font-semibold text-slate-700">
            Voice ({filteredVoices.length})
          </legend>
          <div className="inline-flex rounded-lg bg-slate-100 p-0.5">
            {GENDER_FILTERS.map((filter) => {
              const active = genderFilter === filter;
              return (
                <button
                  key={filter}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setGenderFilter(filter)}
                  className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {filter}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-2.5 max-h-64 space-y-1.5 overflow-y-auto pr-1">
          {filteredVoices.map((voice) => {
            const selected = settings.voice === voice.id;
            return (
              <button
                key={voice.id}
                type="button"
                aria-pressed={selected}
                onClick={() => onChange({ voice: voice.id as VoiceName })}
                className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 ${
                  selected
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                }`}
              >
                <span className="min-w-0">
                  <span className="flex items-center gap-1.5 text-sm font-medium leading-tight">
                    <span>{voice.label}</span>
                    <span
                      className={`text-[11px] font-normal ${
                        selected ? 'text-slate-300' : 'text-slate-400'
                      }`}
                    >
                      · {voice.bestFor}
                    </span>
                  </span>
                  <span
                    className={`mt-0.5 block text-xs ${
                      selected ? 'text-slate-300' : 'text-slate-500'
                    }`}
                  >
                    {voice.description}
                  </span>
                </span>
                <span
                  className={`ml-2 text-right text-[11px] shrink-0 ${
                    selected ? 'text-slate-200' : 'text-slate-400'
                  }`}
                >
                  {voice.gender}
                  <span className="block text-[10px] opacity-80">
                    {voice.pitch}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </fieldset>

      {/* Engine selector */}
      <fieldset className="mt-5">
        <legend className="text-xs font-semibold text-slate-700">Engine</legend>
        <div className="mt-2 grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
          {MODEL_OPTIONS.map((opt) => {
            const active = settings.model === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                onClick={() => onChange({ model: opt.id })}
                className={`rounded-md px-2.5 py-2 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
        <p className="mt-1.5 text-xs text-slate-500">
          {MODEL_OPTIONS.find((o) => o.id === settings.model)?.detail}
        </p>
      </fieldset>

      {/* Background Music Bed */}
      <fieldset className="mt-5">
        <legend className="text-xs font-semibold text-slate-700">
          Background Music
        </legend>
        <div className="mt-2 grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1">
          {MUSIC_BED_OPTIONS.map((opt) => {
            const active = settings.musicBed === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                onClick={() => onChange({ musicBed: opt.id as MusicBedType })}
                className={`rounded-md px-2 py-2 text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label === 'Soft Ambient'
                  ? 'Ambient'
                  : opt.label === 'Upbeat Reel'
                  ? 'Upbeat'
                  : 'None'}
              </button>
            );
          })}
        </div>
        <p className="mt-1.5 text-xs text-slate-500">
          {MUSIC_BED_OPTIONS.find((m) => m.id === settings.musicBed)?.description}
        </p>

        {settings.musicBed !== 'none' && (
          <div className="mt-3">
            <div className="flex items-center justify-between text-[11px] text-slate-600">
              <label htmlFor="music-volume" className="font-medium">
                Music level
              </label>
              <span className="font-mono tabular-nums">
                {Math.round(settings.musicVolume * 100)}%
              </span>
            </div>
            <input
              id="music-volume"
              type="range"
              min={0.05}
              max={0.35}
              step={0.01}
              value={settings.musicVolume}
              onChange={(e) =>
                onChange({ musicVolume: Number(e.target.value) })
              }
              className="mt-1.5 w-full accent-red-700 cursor-pointer"
            />
          </div>
        )}
      </fieldset>

      {/* Line pause */}
      <fieldset className="mt-5">
        <legend className="text-xs font-semibold text-slate-700">
          Line Pause
        </legend>
        <div className="mt-2 grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1">
          {PAUSE_OPTIONS.map((opt) => {
            const active = settings.pauseStyle === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                onClick={() => onChange({ pauseStyle: opt.id })}
                className={`rounded-md px-2 py-2 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}{' '}
                <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                  {opt.hint}
                </span>
              </button>
            );
          })}
        </div>
      </fieldset>

      {/* Target duration & Language */}
      <div className="mt-5 grid grid-cols-2 gap-3">
        <div>
          <label
            htmlFor="target-seconds"
            className="block text-xs font-semibold text-slate-700"
          >
            Target Length (s)
          </label>
          <input
            id="target-seconds"
            type="number"
            min={5}
            max={120}
            step={1}
            value={settings.targetSeconds}
            onChange={(e) => {
              const num = Number(e.target.value);
              if (Number.isFinite(num)) {
                onChange({ targetSeconds: Math.min(120, Math.max(5, num)) });
              }
            }}
            className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm text-slate-900 tabular-nums focus:border-slate-900 focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor="language-select"
            className="block text-xs font-semibold text-slate-700"
          >
            Accent / Locale
          </label>
          <select
            id="language-select"
            value={settings.language}
            onChange={(e) => onChange({ language: e.target.value })}
            className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
          >
            {LANGUAGE_OPTIONS.map((lang) => (
              <option key={lang.code} value={lang.code}>
                {lang.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Pacing Summary */}
      <div className="mt-4 flex items-center justify-between border-t border-b border-slate-100 py-3 text-xs">
        <span className="text-slate-500">
          {actualDuration !== null ? 'Last take vs target' : 'Estimated pace'}
        </span>
        <span
          className={`font-mono font-medium tabular-nums ${
            pacing.status === 'on-target'
              ? 'text-emerald-700'
              : pacing.status === 'slow'
              ? 'text-amber-700'
              : 'text-slate-700'
          }`}
        >
          {referenceDuration.toFixed(1)}s · {pacing.label}
        </span>
      </div>

      {/* Delivery Style Presets */}
      <div className="mt-5">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="style-direction"
            className="text-xs font-semibold text-slate-700"
          >
            Delivery Style
          </label>
          {settings.styleDirection !== DEFAULT_STYLE_DIRECTION && (
            <button
              type="button"
              onClick={() =>
                onChange({ styleDirection: DEFAULT_STYLE_DIRECTION })
              }
              className="text-xs font-medium text-slate-500 underline underline-offset-2 hover:text-slate-900 cursor-pointer"
            >
              Restore
            </button>
          )}
        </div>

        <div className="mt-2 flex flex-wrap gap-1.5">
          {DELIVERY_PRESETS.map((preset) => {
            const active = settings.styleDirection === preset.direction;
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={active}
                onClick={() =>
                  onChange({
                    styleDirection: preset.direction,
                    pauseStyle: preset.pauseStyle,
                  })
                }
                className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                  active
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        <textarea
          id="style-direction"
          rows={4}
          value={settings.styleDirection}
          onChange={(e) => onChange({ styleDirection: e.target.value })}
          className="mt-2.5 w-full resize-y rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs leading-relaxed text-slate-800 focus:border-slate-900 focus:bg-white focus:outline-none"
        />
        <p className="mt-1.5 text-[11px] text-slate-500">
          Sent as voice style metadata only. The voice reads only your script.
        </p>
      </div>
    </aside>
  );
}
