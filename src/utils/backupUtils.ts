import type { BackupPayload, BrandKit, ProjectRecord, VoiceName } from '../types/studio';
import { DEFAULT_PRONUNCIATION_DICTIONARY } from './pronunciation';
import { DEFAULT_SETTINGS } from './scriptUtils';

export function buildBackupPayload(params: {
  projects: ProjectRecord[];
  brandKits: BrandKit[];
  favourites: VoiceName[];
}): BackupPayload {
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    app: 'voice-studio',
    projects: params.projects,
    brandKits: params.brandKits,
    favourites: params.favourites,
  };
}

export function validateAndParseBackup(rawJson: string): BackupPayload {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('This file is not valid JSON.');
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid backup format.');
  }
  const rec = parsed as Record<string, unknown>;
  if (!Array.isArray(rec.projects) || !Array.isArray(rec.brandKits)) {
    throw new Error('Backup file must contain projects and brandKits arrays.');
  }

  const projects: ProjectRecord[] = rec.projects
    .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === 'object'))
    .map((p, idx) => {
      const mergedSettings = {
        ...DEFAULT_SETTINGS,
        ...(p.settings && typeof p.settings === 'object' ? (p.settings as object) : {}),
      };
      const lines = Array.isArray(p.lines)
        ? p.lines
            .filter((l): l is Record<string, unknown> => Boolean(l && typeof l === 'object'))
            .map((l, lIdx) => ({
              id: typeof l.id === 'string' && l.id.trim() ? l.id : `imp-line-${idx}-${lIdx}`,
              text: typeof l.text === 'string' ? l.text : '',
              speakerVoice:
                typeof l.speakerVoice === 'string'
                  ? (l.speakerVoice as VoiceName)
                  : undefined,
              emotion: typeof l.emotion === 'string' ? (l.emotion as never) : undefined,
              pauseAfterSeconds:
                typeof l.pauseAfterSeconds === 'number' && Number.isFinite(l.pauseAfterSeconds)
                  ? l.pauseAfterSeconds
                  : undefined,
            }))
        : [{ id: `imp-line-${idx}-0`, text: '' }];

      return {
        id: typeof p.id === 'string' && p.id.trim() ? p.id : `imp-proj-${Date.now()}-${idx}`,
        name: typeof p.name === 'string' && p.name.trim() ? p.name.trim() : `Imported Project ${idx + 1}`,
        updatedAt:
          typeof p.updatedAt === 'string' ? p.updatedAt : new Date().toISOString(),
        scriptLanguage:
          p.scriptLanguage === 'ta' || p.scriptLanguage === 'en' || p.scriptLanguage === 'mix'
            ? p.scriptLanguage
            : mergedSettings.scriptLanguage,
        videoType:
          typeof p.videoType === 'string'
            ? (p.videoType as ProjectRecord['videoType'])
            : mergedSettings.videoType,
        customVideoType:
          typeof p.customVideoType === 'string'
            ? p.customVideoType
            : mergedSettings.customVideoType,
        lines,
        settings: mergedSettings,
        dictionary: Array.isArray(p.dictionary)
          ? (p.dictionary as ProjectRecord['dictionary'])
          : [...DEFAULT_PRONUNCIATION_DICTIONARY],
        brandKitId: typeof p.brandKitId === 'string' ? p.brandKitId : null,
      };
    });

  const brandKits: BrandKit[] = rec.brandKits
    .filter((k): k is Record<string, unknown> => Boolean(k && typeof k === 'object'))
    .map((k, idx) => ({
      id: typeof k.id === 'string' && k.id.trim() ? k.id : `imp-kit-${Date.now()}-${idx}`,
      name: typeof k.name === 'string' && k.name.trim() ? k.name.trim() : `Brand Kit ${idx + 1}`,
      logoDataUrl:
        typeof k.logoDataUrl === 'string' && k.logoDataUrl.startsWith('data:image/')
          ? k.logoDataUrl
          : null,
      primaryColor: typeof k.primaryColor === 'string' ? k.primaryColor : '#b91c1c',
      backgroundColor: typeof k.backgroundColor === 'string' ? k.backgroundColor : '#111827',
      textColor: typeof k.textColor === 'string' ? k.textColor : '#f9fafb',
      voice: (typeof k.voice === 'string' ? k.voice : 'Kore') as VoiceName,
      styleDirection: typeof k.styleDirection === 'string' ? k.styleDirection : DEFAULT_SETTINGS.styleDirection,
      dictionary: Array.isArray(k.dictionary)
        ? (k.dictionary as BrandKit['dictionary'])
        : [],
      captionStyle: (typeof k.captionStyle === 'string'
        ? k.captionStyle
        : 'bold-box') as BrandKit['captionStyle'],
    }));

  if (projects.length === 0 && brandKits.length === 0) {
    throw new Error('Backup file contained no valid projects or brand kits.');
  }

  return {
    version: 1,
    exportedAt: typeof rec.exportedAt === 'string' ? rec.exportedAt : new Date().toISOString(),
    app: 'voice-studio',
    projects,
    brandKits,
    favourites: Array.isArray(rec.favourites) ? (rec.favourites as VoiceName[]) : ['Kore'],
  };
}
