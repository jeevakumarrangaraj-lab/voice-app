import type {
  BrandKit,
  ProjectRecord,
  StudioSettings,
  ThemeMode,
  VideoType,
  VoiceName,
} from '../types/studio';
import { DEFAULT_PRONUNCIATION_DICTIONARY } from './pronunciation';
import {
  DEFAULT_BRAND_KITS,
  DEFAULT_SETTINGS,
  createInitialScriptLines,
  getDefaultStyleDirectionForVideoType,
  getDeliveryPresetsForVideoType,
} from './scriptUtils';
import { getVideoTypeMeta } from './videoTypeConfig';

export const META_STORAGE_KEY = 'tamil-ad-voice-studio:meta:v2';

export interface StoredMeta {
  theme: ThemeMode;
  projects: ProjectRecord[];
  activeProjectId: string;
  brandKits: BrandKit[];
  activeBrandKitId: string | null;
  favourites: VoiceName[];
}

export function createDefaultProject(options?: {
  id?: string;
  name?: string;
  videoType?: VideoType;
  customVideoType?: string;
  baseSettings?: Partial<StudioSettings>;
  brandKitId?: string | null;
}): ProjectRecord {
  const videoType: VideoType = options?.videoType ?? 'short';
  const scriptLanguage = options?.baseSettings?.scriptLanguage ?? DEFAULT_SETTINGS.scriptLanguage;
  const language = options?.baseSettings?.language ?? DEFAULT_SETTINGS.language;
  const typeMeta = getVideoTypeMeta(videoType);
  const firstPreset = getDeliveryPresetsForVideoType(scriptLanguage, videoType)[0];
  const styleDirection = getDefaultStyleDirectionForVideoType(
    scriptLanguage,
    language,
    videoType
  );

  return {
    id: options?.id ?? 'project-default',
    name: options?.name?.trim() || 'Untitled Project',
    updatedAt: new Date().toISOString(),
    scriptLanguage,
    videoType,
    customVideoType: videoType === 'custom' ? options?.customVideoType?.trim() || undefined : undefined,
    lines: createInitialScriptLines(),
    settings: {
      ...DEFAULT_SETTINGS,
      ...(options?.baseSettings || {}),
      videoType,
      customVideoType: videoType === 'custom' ? options?.customVideoType?.trim() || undefined : undefined,
      targetSeconds: typeMeta.defaultTargetSeconds,
      pauseStyle: firstPreset?.pauseStyle ?? DEFAULT_SETTINGS.pauseStyle,
      styleDirection,
    },
    dictionary: [...DEFAULT_PRONUNCIATION_DICTIONARY],
    brandKitId:
      options?.brandKitId !== undefined
        ? options.brandKitId
        : DEFAULT_BRAND_KITS[0].id,
  };
}

export function loadStoredMeta(): StoredMeta {
  try {
    const raw = window.localStorage.getItem(META_STORAGE_KEY);
    if (!raw) {
      const def = createDefaultProject();
      return {
        theme: 'light',
        projects: [def],
        activeProjectId: def.id,
        brandKits: DEFAULT_BRAND_KITS,
        activeBrandKitId: DEFAULT_BRAND_KITS[0].id,
        favourites: ['Kore', 'Zephyr'],
      };
    }
    // Preserve user's saved projects and brand kits untouched
    const parsed = JSON.parse(raw) as Partial<StoredMeta>;
    const projects =
      Array.isArray(parsed.projects) && parsed.projects.length > 0
        ? parsed.projects.map((p) => {
            const mergedSettings: StudioSettings = {
              ...DEFAULT_SETTINGS,
              ...(p.settings || {}),
              videoType: p.videoType ?? p.settings?.videoType ?? 'short',
              customVideoType: p.customVideoType ?? p.settings?.customVideoType,
            };
            return {
              ...p,
              scriptLanguage: p.scriptLanguage ?? mergedSettings.scriptLanguage,
              videoType: p.videoType ?? mergedSettings.videoType,
              customVideoType: p.customVideoType ?? mergedSettings.customVideoType,
              settings: mergedSettings,
              dictionary: Array.isArray(p.dictionary)
                ? p.dictionary
                : [...DEFAULT_PRONUNCIATION_DICTIONARY],
            };
          })
        : [createDefaultProject()];
    const activeProjectId = projects.some((p) => p.id === parsed.activeProjectId)
      ? parsed.activeProjectId!
      : projects[0].id;
    const brandKits =
      Array.isArray(parsed.brandKits) && parsed.brandKits.length > 0
        ? parsed.brandKits
        : DEFAULT_BRAND_KITS;
    return {
      theme: parsed.theme === 'dark' ? 'dark' : 'light',
      projects,
      activeProjectId,
      brandKits,
      activeBrandKitId: parsed.activeBrandKitId ?? brandKits[0].id,
      favourites: Array.isArray(parsed.favourites) ? parsed.favourites : ['Kore'],
    };
  } catch {
    const def = createDefaultProject();
    return {
      theme: 'light',
      projects: [def],
      activeProjectId: def.id,
      brandKits: DEFAULT_BRAND_KITS,
      activeBrandKitId: DEFAULT_BRAND_KITS[0].id,
      favourites: ['Kore', 'Zephyr'],
    };
  }
}

export function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
