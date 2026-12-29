import { useRef } from 'react';
import { Music, Trash2, Upload } from 'lucide-react';
import type {
  CustomMusicMeta,
  MusicBedType,
  PauseStyle,
  StudioSettings,
} from '../types/studio';
import { MUSIC_BED_OPTIONS } from '../utils/musicBed';
import {
  evaluatePacing,
  getDeliveryPresetsForVideoType,
  getScriptLanguageLabel,
} from '../utils/scriptUtils';

interface MusicStyleStepPanelProps {
  settings: StudioSettings;
  estimatedDuration: number;
  actualDuration: number | null;
  customMusicList: CustomMusicMeta[];
  onUploadMusic: (file: File) => void;
  onSelectCustomMusic: (id: string) => void;
  onDeleteCustomMusic: (id: string) => void;
  onChange: (patch: Partial<StudioSettings>) => void;
}

export function MusicStyleStepPanel({
  settings,
  estimatedDuration,
  actualDuration,
  customMusicList,
  onUploadMusic,
  onSelectCustomMusic,
  onDeleteCustomMusic,
  onChange,
}: MusicStyleStepPanelProps) {
  const musicInputRef = useRef<HTMLInputElement | null>(null);
  const pacing = evaluatePacing(
    actualDuration ?? estimatedDuration,
    settings.targetSeconds
  );
  const presets = getDeliveryPresetsForVideoType(
    settings.scriptLanguage,
    settings.videoType
  );

  return (
    <div className="flex flex-col gap-5">
      {/* Background music + Upload custom track + Auto-ducking */}
      <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Background Music
          </h3>
          <button
            type="button"
            onClick={() => musicInputRef.current?.click()}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:border-[#b91c1c] dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            Upload Track
          </button>
          <input
            ref={musicInputRef}
            type="file"
            accept="audio/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onUploadMusic(file);
              e.target.value = '';
            }}
          />
        </div>

        <div className="grid grid-cols-3 gap-1.5 rounded-lg bg-zinc-100 p-1 dark:bg-zinc-800">
          {MUSIC_BED_OPTIONS.map((bed) => (
            <button
              key={bed.id}
              type="button"
              onClick={() => onChange({ musicBed: bed.id as MusicBedType })}
              className={`min-h-[38px] rounded-md px-2 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                settings.musicBed === bed.id
                  ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-900 dark:text-zinc-100'
                  : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
              }`}
            >
              {bed.id === 'soft-ambient'
                ? 'Ambient'
                : bed.id === 'upbeat-reel'
                ? 'Upbeat'
                : 'None'}
            </button>
          ))}
        </div>

        {customMusicList.length > 0 && (
          <div className="mt-3 flex flex-col gap-1.5">
            {customMusicList.map((track) => {
              const active =
                settings.musicBed === 'custom' &&
                settings.customMusicId === track.id;
              return (
                <div
                  key={track.id}
                  className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-xs ${
                    active
                      ? 'border-[#b91c1c] bg-red-50/50 dark:bg-red-950/30'
                      : 'border-zinc-200 dark:border-zinc-700'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectCustomMusic(track.id)}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer"
                  >
                    <Music className="h-3.5 w-3.5 shrink-0 text-[#b91c1c]" aria-hidden="true" />
                    <span className="truncate font-medium text-zinc-900 dark:text-zinc-100">
                      {track.name}
                    </span>
                    <span className="shrink-0 font-mono text-[11px] text-zinc-500 tabular-nums">
                      {track.durationSeconds.toFixed(1)}s
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteCustomMusic(track.id)}
                    aria-label={`Remove music track ${track.name}`}
                    className="inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded-md text-zinc-400 hover:text-[#b91c1c] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {settings.musicBed !== 'none' && (
          <div className="mt-3 flex flex-col gap-2.5 border-t border-zinc-200 pt-3 dark:border-zinc-800">
            <label className="flex flex-col gap-1 text-xs">
              <div className="flex justify-between text-zinc-600 dark:text-zinc-400">
                <span>Music level</span>
                <span className="font-mono tabular-nums">
                  {Math.round(settings.musicVolume * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.05}
                max={0.4}
                step={0.01}
                value={settings.musicVolume}
                onChange={(e) => onChange({ musicVolume: Number(e.target.value) })}
                className="w-full accent-[#b91c1c]"
              />
            </label>

            <label className="flex min-h-[40px] items-center justify-between text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
              <span>Auto-duck music under voice</span>
              <input
                type="checkbox"
                checked={settings.autoDuck}
                onChange={(e) => onChange({ autoDuck: e.target.checked })}
                className="h-4 w-4 accent-[#b91c1c]"
              />
            </label>

            {settings.autoDuck && (
              <label className="flex flex-col gap-1 text-xs">
                <div className="flex justify-between text-zinc-600 dark:text-zinc-400">
                  <span>Duck strength</span>
                  <span className="font-mono tabular-nums">
                    {Math.round(settings.duckStrength * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.25}
                  max={0.85}
                  step={0.05}
                  value={settings.duckStrength}
                  onChange={(e) => onChange({ duckStrength: Number(e.target.value) })}
                  className="w-full accent-[#b91c1c]"
                />
              </label>
            )}
          </div>
        )}
      </div>

      {/* Audio cleanup: Auto-trim silence & Normalize loudness */}
      <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
        <h3 className="mb-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
          Audio Cleanup
        </h3>
        <div className="flex flex-col gap-1">
          <label className="flex min-h-[40px] items-center justify-between text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
            <span>Auto-trim leading &amp; trailing silence</span>
            <input
              type="checkbox"
              checked={settings.autoTrimSilence}
              onChange={(e) => onChange({ autoTrimSilence: e.target.checked })}
              className="h-4 w-4 accent-[#b91c1c]"
            />
          </label>
          <label className="flex min-h-[40px] items-center justify-between text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
            <span>Normalise voice loudness</span>
            <input
              type="checkbox"
              checked={settings.normalizeLoudness}
              onChange={(e) => onChange({ normalizeLoudness: e.target.checked })}
              className="h-4 w-4 accent-[#b91c1c]"
            />
          </label>
        </div>
      </div>

      {/* Pacing & Delivery Direction */}
      <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mb-3 flex items-center justify-between text-xs">
          <span className="font-semibold text-zinc-900 dark:text-zinc-100">
            Pacing &amp; Delivery Style
          </span>
          <span className="font-mono text-zinc-500 tabular-nums dark:text-zinc-400">
            {(actualDuration ?? estimatedDuration).toFixed(1)}s · {pacing.label}
          </span>
        </div>

        <div className="mb-3 grid grid-cols-3 gap-1.5 rounded-lg bg-zinc-100 p-1 dark:bg-zinc-800">
          {([
            { id: 'tight', label: 'Tight 0.2s' },
            { id: 'short', label: 'Short 0.35s' },
            { id: 'medium', label: 'Medium 0.6s' },
          ] as { id: PauseStyle; label: string }[]).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onChange({ pauseStyle: p.id })}
              className={`min-h-[38px] rounded-md px-2 text-xs font-medium transition-colors cursor-pointer ${
                settings.pauseStyle === p.id
                  ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-900 dark:text-zinc-100'
                  : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <label className="mb-3 flex items-center justify-between text-xs text-zinc-600 dark:text-zinc-400">
          <span>Target Length (seconds)</span>
          <input
            type="number"
            min={5}
            max={1800}
            value={settings.targetSeconds}
            onChange={(e) => {
              const val = Number(e.target.value);
              if (Number.isFinite(val)) {
                onChange({ targetSeconds: Math.min(1800, Math.max(5, val)) });
              }
            }}
            className="min-h-[38px] w-20 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 font-mono text-xs text-zinc-900 tabular-nums dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
          />
        </label>

        <div className="mb-2.5 flex flex-wrap gap-1.5">
          {presets.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() =>
                onChange({
                  styleDirection: preset.direction,
                  pauseStyle: preset.pauseStyle,
                })
              }
              className={`min-h-[34px] rounded-md border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                settings.styleDirection.trim() === preset.direction.trim()
                  ? 'border-[#b91c1c] bg-red-50 text-[#b91c1c] dark:bg-red-950/40 dark:text-red-300'
                  : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>

        <label className="mb-1 block text-[11px] text-zinc-500 dark:text-zinc-400">
          Voice style direction ({getScriptLanguageLabel(settings.scriptLanguage)})
        </label>
        <textarea
          value={settings.styleDirection}
          onChange={(e) => onChange({ styleDirection: e.target.value })}
          rows={3}
          aria-label="Delivery style direction"
          className="w-full rounded-lg border border-zinc-200 bg-zinc-50 p-2.5 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
        />
      </div>
    </div>
  );
}
