import { useRef } from 'react';
import { ArrowDown, ArrowUp, Film, Image as ImageIcon, Music, Trash2, Upload } from 'lucide-react';
import type {
  BackgroundMediaItem,
  BgTransitionStyle,
  BgZoomStyle,
  CaptionStyleId,
  CustomMusicMeta,
  ExportAspectRatio,
  MusicBedType,
  PauseStyle,
  StudioSettings,
} from '../types/studio';
import {
  CAPTION_STYLE_PRESETS,
  evaluatePacing,
  getDeliveryPresetsForVideoType,
  getScriptLanguageLabel,
} from '../utils/scriptUtils';
import { MUSIC_BED_OPTIONS } from '../utils/musicBed';
import { EXPORT_DIMENSIONS } from '../utils/videoExport';

interface MusicStyleStepPanelProps {
  settings: StudioSettings;
  estimatedDuration: number;
  actualDuration: number | null;
  customMusicList: CustomMusicMeta[];
  bgMedia: BackgroundMediaItem[];
  onUploadMusic: (file: File) => void;
  onSelectCustomMusic: (id: string) => void;
  onDeleteCustomMusic: (id: string) => void;
  onUploadLogo: (file: File) => void;
  onUploadBgMedia: (files: FileList) => void;
  onRemoveBgMedia: (id: string) => void;
  onMoveBgMedia: (index: number, direction: -1 | 1) => void;
  onChange: (patch: Partial<StudioSettings>) => void;
}

export function MusicStyleStepPanel({
  settings,
  estimatedDuration,
  actualDuration,
  customMusicList,
  bgMedia,
  onUploadMusic,
  onSelectCustomMusic,
  onDeleteCustomMusic,
  onUploadLogo,
  onUploadBgMedia,
  onRemoveBgMedia,
  onMoveBgMedia,
  onChange,
}: MusicStyleStepPanelProps) {
  const musicInputRef = useRef<HTMLInputElement | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const bgMediaInputRef = useRef<HTMLInputElement | null>(null);
  const pacing = evaluatePacing(
    actualDuration ?? estimatedDuration,
    settings.targetSeconds
  );
  const presets = getDeliveryPresetsForVideoType(
    settings.scriptLanguage,
    settings.videoType
  );
  const activeAspect: ExportAspectRatio = settings.exportAspectRatio ?? '9:16';
  const activeZoom: BgZoomStyle = settings.bgZoom ?? 'ken-burns';
  const activeTransition: BgTransitionStyle = settings.bgTransition ?? 'crossfade';
  const activeOverlay = settings.bgOverlayOpacity ?? 0.55;

  return (
    <div className="flex flex-col gap-5">
      {/* Reel Format & Product Background Media */}
      <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Format &amp; Background Media
          </h3>
          <span className="font-mono text-[11px] text-zinc-500 tabular-nums dark:text-zinc-400">
            {EXPORT_DIMENSIONS[activeAspect].width}×{EXPORT_DIMENSIONS[activeAspect].height}
          </span>
        </div>

        <div
          role="group"
          aria-label="Export aspect ratio"
          className="mb-3 grid grid-cols-2 gap-1.5 rounded-lg bg-zinc-100 p-1 dark:bg-zinc-800"
        >
          {(['9:16', '16:9', '4:5', '1:1'] as ExportAspectRatio[]).map((ratio) => {
            const active = activeAspect === ratio;
            return (
              <button
                key={ratio}
                type="button"
                aria-pressed={active}
                onClick={() => onChange({ exportAspectRatio: ratio })}
                className={`min-h-[38px] rounded-md px-2 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-900 dark:text-zinc-100'
                    : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                }`}
              >
                {EXPORT_DIMENSIONS[ratio].label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-zinc-500 dark:text-zinc-400">
            Photos or video clips ({bgMedia.length}/6)
          </span>
          <button
            type="button"
            disabled={bgMedia.length >= 6}
            onClick={() => bgMediaInputRef.current?.click()}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:border-[#b91c1c] disabled:opacity-45 disabled:cursor-not-allowed dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            Add Media
          </button>
          <input
            ref={bgMediaInputRef}
            type="file"
            multiple
            accept="image/png,image/jpeg,image/webp,video/mp4,video/webm"
            className="hidden"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                onUploadBgMedia(e.target.files);
              }
              e.target.value = '';
            }}
          />
        </div>

        {bgMedia.length > 0 && (
          <div className="mt-3 flex flex-col gap-2">
            <ul className="flex flex-col gap-1.5">
              {bgMedia.map((item, idx) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs dark:border-zinc-700"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    {item.kind === 'image' ? (
                      <img
                        src={item.dataUrl}
                        alt={item.name}
                        className="h-7 w-7 shrink-0 rounded object-cover"
                      />
                    ) : (
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded bg-zinc-200 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                        <Film className="h-3.5 w-3.5" aria-hidden="true" />
                      </div>
                    )}
                    <span className="truncate font-medium text-zinc-800 dark:text-zinc-200">
                      {item.name}
                    </span>
                    <span className="shrink-0 text-[10px] uppercase text-zinc-400">
                      {item.kind === 'image' ? (
                        <ImageIcon className="inline h-3 w-3" aria-hidden="true" />
                      ) : (
                        'vid'
                      )}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-0.5">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => onMoveBgMedia(idx, -1)}
                      aria-label={`Move ${item.name} up`}
                      className="inline-flex min-h-[30px] min-w-[30px] items-center justify-center rounded text-zinc-500 hover:bg-zinc-100 disabled:opacity-30 dark:hover:bg-zinc-800 cursor-pointer"
                    >
                      <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === bgMedia.length - 1}
                      onClick={() => onMoveBgMedia(idx, 1)}
                      aria-label={`Move ${item.name} down`}
                      className="inline-flex min-h-[30px] min-w-[30px] items-center justify-center rounded text-zinc-500 hover:bg-zinc-100 disabled:opacity-30 dark:hover:bg-zinc-800 cursor-pointer"
                    >
                      <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveBgMedia(item.id)}
                      aria-label={`Remove ${item.name}`}
                      className="inline-flex min-h-[30px] min-w-[30px] items-center justify-center rounded text-zinc-400 hover:text-[#b91c1c] cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>

            <div className="grid grid-cols-2 gap-2 border-t border-zinc-200 pt-2.5 text-xs dark:border-zinc-800">
              <label className="flex flex-col gap-1 text-zinc-600 dark:text-zinc-400">
                <span>Zoom motion</span>
                <select
                  value={activeZoom}
                  onChange={(e) => onChange({ bgZoom: e.target.value as BgZoomStyle })}
                  aria-label="Background zoom motion"
                  className="min-h-[36px] rounded-md border border-zinc-200 bg-zinc-50 px-2 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                >
                  <option value="ken-burns">Ken Burns</option>
                  <option value="zoom-in">Slow Zoom In</option>
                  <option value="zoom-out">Slow Zoom Out</option>
                  <option value="none">Static</option>
                </select>
              </label>

              <label className="flex flex-col gap-1 text-zinc-600 dark:text-zinc-400">
                <span>Slide transition</span>
                <select
                  value={activeTransition}
                  onChange={(e) =>
                    onChange({ bgTransition: e.target.value as BgTransitionStyle })
                  }
                  aria-label="Background slide transition"
                  className="min-h-[36px] rounded-md border border-zinc-200 bg-zinc-50 px-2 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                >
                  <option value="crossfade">Crossfade</option>
                  <option value="slide">Slide</option>
                  <option value="none">Cut</option>
                </select>
              </label>
            </div>

            <label className="flex flex-col gap-1 text-xs">
              <div className="flex justify-between text-zinc-600 dark:text-zinc-400">
                <span>Caption backdrop dimness</span>
                <span className="font-mono tabular-nums">
                  {Math.round(activeOverlay * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.2}
                max={0.8}
                step={0.05}
                value={activeOverlay}
                onChange={(e) => onChange({ bgOverlayOpacity: Number(e.target.value) })}
                className="w-full accent-[#b91c1c]"
              />
            </label>

            {bgMedia.some((m) => m.kind === 'video') && (
              <div className="flex flex-col gap-2 border-t border-zinc-200 pt-2.5 dark:border-zinc-800">
                <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                  Original Video Sound
                </span>
                <label className="flex min-h-[36px] items-center justify-between text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
                  <span>Keep original video sound</span>
                  <input
                    type="checkbox"
                    checked={settings.keepVideoAudio ?? true}
                    onChange={(e) => onChange({ keepVideoAudio: e.target.checked })}
                    className="h-4 w-4 accent-[#b91c1c]"
                  />
                </label>

                {(settings.keepVideoAudio ?? true) && (
                  <>
                    <label className="flex flex-col gap-1 text-xs">
                      <div className="flex justify-between text-zinc-600 dark:text-zinc-400">
                        <span>Original video level</span>
                        <span className="font-mono tabular-nums">
                          {Math.round((settings.videoAudioVolume ?? 0.45) * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={0.9}
                        step={0.05}
                        value={settings.videoAudioVolume ?? 0.45}
                        onChange={(e) => onChange({ videoAudioVolume: Number(e.target.value) })}
                        className="w-full accent-[#b91c1c]"
                      />
                    </label>
                    <label className="flex min-h-[36px] items-center justify-between gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
                      <span>Lower original sound while voice speaks</span>
                      <input
                        type="checkbox"
                        checked={settings.duckVideoAudio ?? true}
                        onChange={(e) => onChange({ duckVideoAudio: e.target.checked })}
                        className="h-4 w-4 accent-[#b91c1c]"
                      />
                    </label>
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </div>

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

      {/* Reel Video Caption Style & Brand Appearance */}
      <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
        <h3 className="mb-2.5 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
          Caption Style &amp; Brand Look
        </h3>
        <div className="grid grid-cols-2 gap-1.5">
          {CAPTION_STYLE_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => onChange({ captionStyle: preset.id as CaptionStyleId })}
              className={`flex min-h-[48px] flex-col items-start rounded-lg border p-2.5 text-left transition-colors cursor-pointer ${
                settings.captionStyle === preset.id
                  ? 'border-[#b91c1c] bg-red-50/50 dark:bg-red-950/30'
                  : 'border-zinc-200 hover:border-zinc-400 dark:border-zinc-700'
              }`}
            >
              <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                {preset.label}
              </span>
              <span className="mt-0.5 text-[10px] leading-tight text-zinc-500 dark:text-zinc-400">
                {preset.description}
              </span>
            </button>
          ))}
        </div>

        <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
          <label className="flex flex-col gap-1 text-zinc-600 dark:text-zinc-400">
            <span>Accent</span>
            <input
              type="color"
              value={settings.primaryColor}
              onChange={(e) => onChange({ primaryColor: e.target.value })}
              className="h-9 w-full cursor-pointer rounded-md border border-zinc-200 bg-transparent p-0.5 dark:border-zinc-700"
            />
          </label>
          <label className="flex flex-col gap-1 text-zinc-600 dark:text-zinc-400">
            <span>Backdrop</span>
            <input
              type="color"
              value={settings.backgroundColor}
              onChange={(e) => onChange({ backgroundColor: e.target.value })}
              className="h-9 w-full cursor-pointer rounded-md border border-zinc-200 bg-transparent p-0.5 dark:border-zinc-700"
            />
          </label>
          <label className="flex flex-col gap-1 text-zinc-600 dark:text-zinc-400">
            <span>Text</span>
            <input
              type="color"
              value={settings.textColor}
              onChange={(e) => onChange({ textColor: e.target.value })}
              className="h-9 w-full cursor-pointer rounded-md border border-zinc-200 bg-transparent p-0.5 dark:border-zinc-700"
            />
          </label>
        </div>

        <div className="mt-3 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => logoInputRef.current?.click()}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:border-[#b91c1c] dark:border-zinc-700 dark:text-zinc-200 cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            {settings.logoDataUrl ? 'Change Logo' : 'Upload Logo'}
          </button>
          {settings.logoDataUrl && (
            <button
              type="button"
              onClick={() => onChange({ logoDataUrl: null })}
              className="min-h-[36px] rounded-md px-2.5 text-xs text-zinc-500 hover:text-[#b91c1c] cursor-pointer"
            >
              Remove Logo
            </button>
          )}
          <input
            ref={logoInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onUploadLogo(file);
              e.target.value = '';
            }}
          />
        </div>
      </div>
    </div>
  );
}
