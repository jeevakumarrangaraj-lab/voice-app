import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  BrandKit,
  CustomMusicMeta,
  ProjectRecord,
  PronunciationEntry,
  ScriptLine,
  StudioSettings,
  TakeRecord,
  ThemeMode,
  VoiceName,
} from '../types/studio';
import { decodeAudioArrayBufferToMono } from '../utils/audioProcessing';
import { DEFAULT_SETTINGS } from '../utils/scriptUtils';
import {
  deleteCustomMusicFromDb,
  deleteTakeFromDb,
  loadAllCustomMusicMetaFromDb,
  loadAllTakesFromDb,
  loadCustomMusicFromDb,
  saveCustomMusicToDb,
  saveTakeToDb,
} from '../utils/storageDb';
import { META_STORAGE_KEY, StoredMeta, loadStoredMeta } from '../utils/studioStorage';

export function useStudioPersistence(
  lines: ScriptLine[],
  settings: StudioSettings,
  dictionary: PronunciationEntry[],
  onError: (msg: string | null) => void,
  initialMetaArg?: StoredMeta
) {
  const initialMeta = useMemo(() => initialMetaArg ?? loadStoredMeta(), [initialMetaArg]);

  const [theme, setTheme] = useState<ThemeMode>(initialMeta.theme);
  const [projects, setProjects] = useState<ProjectRecord[]>(initialMeta.projects);
  const [activeProjectId, setActiveProjectId] = useState<string>(initialMeta.activeProjectId);
  const [brandKits, setBrandKits] = useState<BrandKit[]>(initialMeta.brandKits);
  const [activeBrandKitId, setActiveBrandKitId] = useState<string | null>(
    initialMeta.activeBrandKitId
  );
  const [favourites, setFavourites] = useState<VoiceName[]>(initialMeta.favourites);
  const [takes, setTakes] = useState<TakeRecord[]>([]);
  const [activeTakeId, setActiveTakeId] = useState<string | null>(null);
  const [customMusicList, setCustomMusicList] = useState<CustomMusicMeta[]>([]);
  const [customMusicPcm, setCustomMusicPcm] = useState<{
    samples: Float32Array;
    sampleRate: number;
  } | null>(null);

  const hydratedRef = useRef(false);

  // Sync Tailwind v4 class-based dark mode on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  // Hydrate persisted takes & custom music from IndexedDB
  useEffect(() => {
    if (hydratedRef.current) return;
    hydratedRef.current = true;
    let active = true;
    void (async () => {
      const [dbTakes, dbMusic] = await Promise.all([
        loadAllTakesFromDb(),
        loadAllCustomMusicMetaFromDb(),
      ]);
      if (!active) return;
      if (dbTakes.length > 0) {
        setTakes(dbTakes);
        setActiveTakeId((prev) => prev ?? dbTakes[0].id);
      }
      setCustomMusicList(dbMusic);
    })();
    return () => {
      active = false;
    };
  }, []);

  // Load selected custom music PCM into memory when active
  useEffect(() => {
    if (settings.musicBed !== 'custom' || !settings.customMusicId) {
      setCustomMusicPcm(null);
      return;
    }
    let cancelled = false;
    void (async () => {
      const entry = await loadCustomMusicFromDb(settings.customMusicId!);
      if (!entry || cancelled) return;
      try {
        const decoded = await decodeAudioArrayBufferToMono(entry.data);
        if (!cancelled) {
          setCustomMusicPcm({
            samples: decoded.samples,
            sampleRate: decoded.sampleRate,
          });
        }
      } catch {
        if (!cancelled) onError('Could not decode uploaded music track.');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [settings.musicBed, settings.customMusicId, onError]);

  // Keep active project synced in projects array
  useEffect(() => {
    setProjects((prev) =>
      prev.map((p) =>
        p.id === activeProjectId
          ? {
              ...p,
              scriptLanguage: settings.scriptLanguage,
              lines,
              settings,
              dictionary,
              brandKitId: activeBrandKitId,
              updatedAt: new Date().toISOString(),
            }
          : p
      )
    );
  }, [lines, settings, dictionary, activeBrandKitId, activeProjectId]);

  // Persist metadata to localStorage
  useEffect(() => {
    try {
      const payload: StoredMeta = {
        theme,
        projects,
        activeProjectId,
        brandKits,
        activeBrandKitId,
        favourites,
      };
      window.localStorage.setItem(META_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore quota errors
    }
  }, [theme, projects, activeProjectId, brandKits, activeBrandKitId, favourites]);

  const persistNewTake = useCallback(async (take: TakeRecord) => {
    setTakes((prev) => [take, ...prev]);
    setActiveTakeId(take.id);
    await saveTakeToDb(take);
  }, []);

  const handleDeleteTake = useCallback((id: string) => {
    void deleteTakeFromDb(id);
    setTakes((prev) => {
      const next = prev.filter((t) => t.id !== id);
      setActiveTakeId((curr) => (curr === id ? next[0]?.id ?? null : curr));
      return next;
    });
  }, []);

  const handleUploadMusic = useCallback(
    async (
      file: File,
      onApply: (musicId: string, musicName: string) => void
    ) => {
      if (file.size > 15 * 1024 * 1024) {
        onError('Music file must be under 15 MB.');
        return;
      }
      try {
        const arrayBuf = await file.arrayBuffer();
        const decoded = await decodeAudioArrayBufferToMono(arrayBuf);
        const id = `music-${Date.now()}`;
        const entry = {
          id,
          name: file.name,
          mimeType: file.type || 'audio/mpeg',
          durationSeconds: decoded.durationSeconds,
          byteLength: arrayBuf.byteLength,
          data: arrayBuf,
        };
        await saveCustomMusicToDb(entry);
        setCustomMusicList((prev) => [
          {
            id,
            name: entry.name,
            mimeType: entry.mimeType,
            durationSeconds: entry.durationSeconds,
            byteLength: entry.byteLength,
          },
          ...prev,
        ]);
        onApply(id, file.name);
      } catch {
        onError('Could not decode this audio file. Try MP3, WAV, or OGG.');
      }
    },
    [onError]
  );

  const handleDeleteCustomMusic = useCallback(
    (id: string, onClearIfActive: () => void) => {
      void deleteCustomMusicFromDb(id);
      setCustomMusicList((prev) => prev.filter((m) => m.id !== id));
      if (settings.customMusicId === id) {
        onClearIfActive();
      }
    },
    [settings.customMusicId]
  );

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) ?? projects[0],
    [projects, activeProjectId]
  );

  const activeBrandKit = useMemo(
    () => brandKits.find((k) => k.id === activeBrandKitId) ?? null,
    [brandKits, activeBrandKitId]
  );

  const activeTake = useMemo(
    () => takes.find((t) => t.id === activeTakeId) ?? null,
    [takes, activeTakeId]
  );

  return {
    theme,
    setTheme,
    projects,
    setProjects,
    activeProjectId,
    setActiveProjectId,
    activeProject,
    brandKits,
    setBrandKits,
    activeBrandKitId,
    setActiveBrandKitId,
    activeBrandKit,
    favourites,
    setFavourites,
    takes,
    setTakes,
    activeTakeId,
    setActiveTakeId,
    activeTake,
    customMusicList,
    customMusicPcm,
    persistNewTake,
    handleDeleteTake,
    handleUploadMusic,
    handleDeleteCustomMusic,
    defaultSettings: DEFAULT_SETTINGS,
  };
}
