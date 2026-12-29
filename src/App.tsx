/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, X } from 'lucide-react';
import { ExportStepPanel } from './components/ExportStepPanel';
import { MobileBottomNav } from './components/MobileBottomNav';
import { MusicStyleStepPanel } from './components/MusicStyleStepPanel';
import { OfflineBanner } from './components/OfflineBanner';
import { PhonePreview9x16 } from './components/PhonePreview9x16';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ScriptStepPanel } from './components/ScriptStepPanel';
import { StudioModals, type StudioModalId } from './components/StudioModals';
import { StudioToolbar } from './components/StudioToolbar';
import { TimelineBar } from './components/TimelineBar';
import { TopBar } from './components/TopBar';
import { VoiceStepPanel } from './components/VoiceStepPanel';
import { useExportHandlers } from './hooks/useExportHandlers';
import { useStudioAudio } from './hooks/useStudioAudio';
import { useStudioPersistence } from './hooks/useStudioPersistence';
import { useTtsGeneration } from './hooks/useTtsGeneration';
import { useUndoRedo } from './hooks/useUndoRedo';
import type {
  AiScriptOption,
  BackgroundMediaItem,
  BackupPayload,
  BrandKit,
  DailyUsageStats,
  ProjectRecord,
  PronunciationEntry,
  ScriptLanguage,
  ScriptLine,
  ScriptTemplate,
  StudioSettings,
  StudioStep,
  TakeRecord,
  VideoType,
  VoiceName,
} from './types/studio';
import { decodeAudioArrayBufferToMono } from './utils/audioProcessing';
import { MUSIC_BED_OPTIONS } from './utils/musicBed';
import { runPreExportChecks } from './utils/preExportCheck';
import {
  DEFAULT_SETTINGS,
  DELIVERY_PRESETS_BY_LANGUAGE,
  buildTimedLineWindows,
  createInitialScriptLines,
  estimateTotalDuration,
  getDefaultLocaleForScriptLanguage,
  getDefaultStyleDirectionForVideoType,
  getDeliveryPresetsForVideoType,
  isKnownDefaultStyleDirection,
  isTakeOutdatedForLanguage,
  joinScriptLines,
  lineTimingsToWindows,
} from './utils/scriptUtils';
import { isLongScript } from './utils/sectionUtils';
import { createDefaultProject, loadStoredMeta } from './utils/studioStorage';
import { incrementDailyUsage, loadDailyUsage } from './utils/usageTracker';
import { getVideoTypeMeta } from './utils/videoTypeConfig';

interface AppProps {
  onSignOut?: () => void;
}

export default function App({ onSignOut }: AppProps) {
  const initialMeta = useMemo(() => loadStoredMeta(), []);
  const initialProject =
    initialMeta.projects.find((p) => p.id === initialMeta.activeProjectId) ??
    initialMeta.projects[0];

  const [activeStep, setActiveStep] = useState<StudioStep>('script');
  const [rightTab, setRightTab] = useState<'voice' | 'style' | 'export'>('voice');
  const [compareVoices, setCompareVoices] = useState<VoiceName[]>(['Kore', 'Zephyr']);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [openModal, setOpenModal] = useState<StudioModalId>(null);
  const [bgMedia, setBgMedia] = useState<BackgroundMediaItem[]>([]);
  const [bgMediaAudioMap, setBgMediaAudioMap] = useState<
    Record<string, { samples: Float32Array; sampleRate: number }>
  >({});
  const blobUrlsRef = useRef<Set<string>>(new Set());
  const [usageStats, setUsageStats] = useState<DailyUsageStats>(() => loadDailyUsage());

  useEffect(() => {
    const urls = blobUrlsRef.current;
    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, []);

  const recordUsage = useCallback((kind: 'tts' | 'ai') => {
    setUsageStats(incrementDailyUsage(kind, 1));
  }, []);

  const linesHistory = useUndoRedo<ScriptLine[]>(initialProject.lines);
  const lines = linesHistory.value;
  const [settings, setSettings] = useState<StudioSettings>(initialProject.settings);
  const [dictionary, setDictionary] = useState<PronunciationEntry[]>(
    initialProject.dictionary
  );

  const lastEnglishLocaleRef = useRef<string>(
    initialProject.settings.language.startsWith('en-') ? initialProject.settings.language : 'en-IN'
  );

  const persistence = useStudioPersistence(
    lines,
    settings,
    dictionary,
    setErrorMessage,
    initialMeta
  );
  const {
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
    activeTakeId,
    setActiveTakeId,
    activeTake,
    customMusicList,
    customMusicPcm,
    persistNewTake,
    handleDeleteTake,
    handleUploadMusic,
    handleDeleteCustomMusic,
  } = persistence;

  // Match latest single-line preview strictly by stable lineId
  const linePreviewsById = useMemo(() => {
    const map = new Map<string, TakeRecord>();
    for (const take of takes) {
      if (take.isSingleLine && take.lineId && take.audioBase64 && !map.has(take.lineId)) {
        map.set(take.lineId, take);
      }
    }
    return map;
  }, [takes]);

  const orderedPreviewList = useMemo(() => {
    const list: { line: ScriptLine; take: TakeRecord }[] = [];
    for (const line of lines) {
      const take = linePreviewsById.get(line.id);
      if (take) list.push({ line, take });
    }
    return list;
  }, [lines, linePreviewsById]);

  const handleCreateTranslatedProject = useCallback(
    (newProject: ProjectRecord) => {
      setProjects((prev) => [newProject, ...prev]);
      setActiveProjectId(newProject.id);
      linesHistory.reset(newProject.lines);
      setSettings(newProject.settings);
    },
    [setProjects, setActiveProjectId, linesHistory]
  );

  const tts = useTtsGeneration({
    lines,
    takes,
    settings,
    dictionary,
    activeProjectId,
    activeProjectName: activeProject?.name || 'Untitled Project',
    activeBrandKitId,
    lastEnglishLocaleRef,
    orderedPreviewList,
    persistNewTake,
    onCreateTranslatedProject: handleCreateTranslatedProject,
    onError: setErrorMessage,
    onExportStatus: setExportStatus,
    onRecordUsage: recordUsage,
  });

  const nonEmptyScript = useMemo(() => joinScriptLines(lines), [lines]);
  const estimatedDuration = useMemo(
    () => estimateTotalDuration(lines, settings.pauseStyle, settings.scriptLanguage),
    [lines, settings.pauseStyle, settings.scriptLanguage]
  );

  const activeVideoAudioPcm = useMemo(() => {
    const tracks = bgMedia
      .filter((m) => m.kind === 'video')
      .map((m) => bgMediaAudioMap[m.id])
      .filter(Boolean);
    if (tracks.length === 0) return null;
    if (tracks.length === 1) return tracks[0];
    const targetRate = tracks[0].sampleRate;
    const totalLen = tracks.reduce(
      (sum, t) => sum + Math.max(1, Math.round((t.samples.length / t.sampleRate) * targetRate)),
      0
    );
    const merged = new Float32Array(totalLen);
    let offset = 0;
    for (const track of tracks) {
      if (track.sampleRate === targetRate) {
        merged.set(track.samples, offset);
        offset += track.samples.length;
      } else {
        const count = Math.max(
          1,
          Math.round((track.samples.length / track.sampleRate) * targetRate)
        );
        const ratio = track.sampleRate / targetRate;
        for (let i = 0; i < count; i += 1) {
          merged[offset + i] =
            track.samples[Math.min(track.samples.length - 1, Math.floor(i * ratio))] ?? 0;
        }
        offset += count;
      }
    }
    return { samples: merged, sampleRate: targetRate };
  }, [bgMedia, bgMediaAudioMap]);

  const audioStubDurationRef = useRef<number>(estimatedDuration);
  const audio = useStudioAudio({
    activeTake,
    activeTakeId,
    takes,
    settings,
    customMusicPcm,
    videoAudioPcm: activeVideoAudioPcm,
    effectiveDuration: audioStubDurationRef.current,
    callTtsApi: tts.callTtsApi,
    onError: setErrorMessage,
  });

  const timedWindows = useMemo(() => {
    if (activeTake && !activeTake.isSingleLine && activeTake.lineTimings?.length) {
      return lineTimingsToWindows(activeTake.lineTimings, audio.playbackRate);
    }
    const dur =
      activeTake && !activeTake.isSingleLine
        ? activeTake.durationSeconds / audio.playbackRate
        : undefined;
    return buildTimedLineWindows(lines, settings.pauseStyle, dur, settings.scriptLanguage);
  }, [activeTake, lines, settings.pauseStyle, settings.scriptLanguage, audio.playbackRate]);

  const effectiveDuration =
    activeTake && activeTake.durationSeconds > 0
      ? activeTake.durationSeconds / audio.playbackRate
      : estimatedDuration;
  audioStubDurationRef.current = effectiveDuration;

  const brandTitle = activeBrandKit?.name || activeProject?.name || 'Voice Studio';

  const exporter = useExportHandlers({
    activeTake,
    lines,
    settings,
    bgMedia,
    playbackRate: audio.playbackRate,
    effectiveDuration,
    timedWindows,
    activeProjectName: activeProject?.name || 'voiceover',
    brandTitle,
    buildMixedWavForTake: audio.buildMixedWavForTake,
    onError: setErrorMessage,
    onExportStatus: setExportStatus,
  });

  const handleUploadBgMedia = (fileList: FileList) => {
    const remaining = Math.max(0, 6 - bgMedia.length);
    const files = Array.from(fileList).slice(0, remaining);
    files.forEach((file) => {
      const isVideo = file.type.startsWith('video/');
      const isImage = file.type.startsWith('image/');
      if (!isVideo && !isImage) {
        setErrorMessage('Only PNG, JPG, WebP images or MP4/WebM videos are supported.');
        return;
      }
      const maxBytes = isVideo ? 60 * 1024 * 1024 : 5 * 1024 * 1024;
      if (file.size > maxBytes) {
        setErrorMessage(
          isVideo
            ? `"${file.name}" exceeds the 60 MB video limit.`
            : `"${file.name}" exceeds the 5 MB image limit.`
        );
        return;
      }
      const id = `bg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      if (isVideo) {
        const objectUrl = URL.createObjectURL(file);
        blobUrlsRef.current.add(objectUrl);
        const item: BackgroundMediaItem = {
          id,
          kind: 'video',
          name: file.name,
          mimeType: file.type,
          dataUrl: objectUrl,
        };
        setBgMedia((prev) => (prev.length >= 6 ? prev : [...prev, item]));
        void file
          .arrayBuffer()
          .then((buf) => decodeAudioArrayBufferToMono(buf))
          .then((decoded) => {
            if (decoded.samples.length > 0) {
              setBgMediaAudioMap((prev) => ({
                ...prev,
                [id]: { samples: decoded.samples, sampleRate: decoded.sampleRate },
              }));
              setBgMedia((prev) =>
                prev.map((m) =>
                  m.id === id ? { ...m, durationSeconds: decoded.durationSeconds } : m
                )
              );
            }
          })
          .catch(() => {
            // Video has no audio track or unsupported codec for audio extraction
          });
        return;
      }

      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          const item: BackgroundMediaItem = {
            id,
            kind: 'image',
            name: file.name,
            mimeType: file.type,
            dataUrl: reader.result,
          };
          setBgMedia((prev) => (prev.length >= 6 ? prev : [...prev, item]));
        }
      };
      reader.readAsDataURL(file);
    });
  };

  const handleMoveBgMedia = (index: number, direction: -1 | 1) => {
    setBgMedia((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
  };

  const handleUploadLogo = (file: File) => {
    if (file.size > 2 * 1024 * 1024) {
      setErrorMessage('Logo image must be under 2 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string' && reader.result.startsWith('data:image/')) {
        setSettings((prev) => ({ ...prev, logoDataUrl: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  // Global keyboard shortcuts: Space play/pause, Ctrl+Enter generate, Ctrl+Z undo, Ctrl+Shift+Z redo
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT';

      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        if (!tts.isGenerating && nonEmptyScript) void tts.handleGenerateFull();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !isTyping) {
        e.preventDefault();
        if (e.shiftKey) linesHistory.redo();
        else linesHistory.undo();
        return;
      }
      if (e.code === 'Space' && !isTyping && !openModal) {
        if (activeTake?.audioBase64) {
          e.preventDefault();
          void audio.handleTogglePlay();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [tts, nonEmptyScript, linesHistory, openModal, activeTake, audio]);

  const handleSelectStep = (step: StudioStep) => {
    setActiveStep(step);
    if (step === 'voice' || step === 'style' || step === 'export') {
      setRightTab(step);
    }
  };

  const handleUpdateLine = (id: string, patch: Partial<ScriptLine>) => {
    linesHistory.set((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  };

  const handleReorderLines = (fromIndex: number, toIndex: number) => {
    linesHistory.set((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(fromIndex, 1);
      copy.splice(toIndex, 0, moved);
      return copy;
    });
  };

  const handleChangeScriptLanguage = (nextLang: ScriptLanguage) => {
    tts.setTranslateNotice(null);
    setSettings((prev) => {
      if (prev.scriptLanguage === nextLang) return prev;
      if (prev.language.startsWith('en-')) {
        lastEnglishLocaleRef.current = prev.language;
      }
      const nextLocale =
        nextLang === 'en'
          ? lastEnglishLocaleRef.current || getDefaultLocaleForScriptLanguage('en')
          : prev.language.startsWith('ta-')
          ? prev.language
          : getDefaultLocaleForScriptLanguage(nextLang);
      const nextStyle = isKnownDefaultStyleDirection(prev.styleDirection)
        ? getDefaultStyleDirectionForVideoType(nextLang, nextLocale, prev.videoType)
        : prev.styleDirection;
      return {
        ...prev,
        scriptLanguage: nextLang,
        language: nextLocale,
        styleDirection: nextStyle,
      };
    });
  };

  const handleChangeVideoType = (nextVideoType: VideoType) => {
    const typeMeta = getVideoTypeMeta(nextVideoType);
    setSettings((prev) => {
      if (prev.videoType === nextVideoType) return prev;
      const presets = getDeliveryPresetsForVideoType(prev.scriptLanguage, nextVideoType);
      const topPreset = presets[0];
      const nextStyle = isKnownDefaultStyleDirection(prev.styleDirection)
        ? getDefaultStyleDirectionForVideoType(prev.scriptLanguage, prev.language, nextVideoType)
        : prev.styleDirection;
      return {
        ...prev,
        videoType: nextVideoType,
        targetSeconds: typeMeta.defaultTargetSeconds,
        styleDirection: nextStyle,
        pauseStyle: topPreset?.pauseStyle ?? prev.pauseStyle,
      };
    });
    setProjects((prev) =>
      prev.map((p) =>
        p.id === activeProjectId
          ? { ...p, videoType: nextVideoType, updatedAt: new Date().toISOString() }
          : p
      )
    );
  };

  const handleApplyTemplate = (template: ScriptTemplate) => {
    linesHistory.set(
      template.lines.map((text, idx) => ({ id: `tpl-${template.id}-${idx + 1}`, text }))
    );
    const allPresets = [
      ...DELIVERY_PRESETS_BY_LANGUAGE.mix,
      ...DELIVERY_PRESETS_BY_LANGUAGE.ta,
      ...DELIVERY_PRESETS_BY_LANGUAGE.en,
    ];
    const preset = allPresets.find((p) => p.id === template.presetId);
    setSettings((prev) => ({
      ...prev,
      targetSeconds: template.targetSeconds,
      ...(preset ? { styleDirection: preset.direction, pauseStyle: preset.pauseStyle } : {}),
    }));
  };

  const handleApplyAiScript = (option: AiScriptOption) => {
    linesHistory.set(
      option.lines.map((text, idx) => ({ id: `ai-${Date.now()}-${idx}`, text }))
    );
    setSettings((prev) => ({ ...prev, targetSeconds: option.estimatedSeconds }));
  };

  const handleSelectProject = (id: string) => {
    const project = projects.find((p) => p.id === id);
    if (!project) return;
    tts.setTranslateNotice(null);
    setActiveProjectId(project.id);
    linesHistory.reset(project.lines);
    const nextSettings: StudioSettings = {
      ...DEFAULT_SETTINGS,
      ...project.settings,
      scriptLanguage: project.scriptLanguage ?? project.settings.scriptLanguage ?? 'mix',
      videoType: project.videoType ?? project.settings.videoType ?? 'ad',
      customVideoType: project.customVideoType ?? project.settings.customVideoType,
    };
    if (nextSettings.language.startsWith('en-')) {
      lastEnglishLocaleRef.current = nextSettings.language;
    }
    setSettings(nextSettings);
    setDictionary(project.dictionary);
    setActiveBrandKitId(project.brandKitId);
  };

  const musicLabel =
    settings.musicBed === 'none'
      ? null
      : settings.musicBed === 'custom'
      ? settings.customMusicName || 'Custom track'
      : MUSIC_BED_OPTIONS.find((m) => m.id === settings.musicBed)?.label ?? null;

  const hasExactTimings = Boolean(activeTake?.lineTimings?.length);
  const isLanguageOutdated = isTakeOutdatedForLanguage(activeTake, settings);
  const activeLineCount = lines.filter((l) => l.text.trim()).length;
  const preExportIssues = useMemo(
    () =>
      runPreExportChecks({
        lines,
        durationSeconds: effectiveDuration,
        targetSeconds: settings.targetSeconds,
        videoType: settings.videoType,
      }),
    [lines, effectiveDuration, settings.targetSeconds, settings.videoType]
  );

  const handleImportBackup = (payload: BackupPayload) => {
    if (payload.projects.length > 0) {
      setProjects((prev) => {
        const byId = new Map<string, ProjectRecord>();
        prev.forEach((p) => byId.set(p.id, p));
        payload.projects.forEach((p) => byId.set(p.id, p));
        return Array.from(byId.values());
      });
    }
    if (payload.brandKits.length > 0) {
      setBrandKits((prev) => {
        const byId = new Map<string, BrandKit>();
        prev.forEach((k) => byId.set(k.id, k));
        payload.brandKits.forEach((k) => byId.set(k.id, k));
        return Array.from(byId.values());
      });
    }
    if (payload.favourites.length > 0) {
      setFavourites((prev) => Array.from(new Set([...prev, ...payload.favourites])));
    }
    setExportStatus(
      `Imported ${payload.projects.length} project(s) and ${payload.brandKits.length} brand kit(s).`
    );
  };

  const scriptPanelProps = {
    lines,
    windows: timedWindows,
    settings,
    dictionary,
    linePreviewsById,
    previewingLineId: tts.previewingLineId,
    isGenerating: tts.isGenerating,
    isTranslating: tts.isTranslating,
    translateNotice: tts.translateNotice,
    onUpdateLine: handleUpdateLine,
    onReplaceLines: (next: ScriptLine[]) => linesHistory.set(next),
    onAddLine: () =>
      linesHistory.set((prev) => [...prev, { id: `line-${Date.now()}`, text: '' }]),
    onRemoveLine: (id: string) =>
      linesHistory.set((prev) => (prev.length <= 1 ? prev : prev.filter((l) => l.id !== id))),
    onResetScript: () => {
      linesHistory.set(createInitialScriptLines());
      setSettings((prev) => ({
        ...DEFAULT_SETTINGS,
        videoType: prev.videoType,
        customVideoType: prev.customVideoType,
        scriptLanguage: prev.scriptLanguage,
        language: prev.language,
        styleDirection: getDefaultStyleDirectionForVideoType(
          prev.scriptLanguage,
          prev.language,
          prev.videoType
        ),
        targetSeconds: getVideoTypeMeta(prev.videoType).defaultTargetSeconds,
      }));
      tts.setTranslateNotice(null);
    },
    onApplyTemplate: handleApplyTemplate,
    onPreviewLine: (l: ScriptLine, idx: number) => void tts.handlePreviewLine(l, idx),
    onPlayLinePreview: (take: TakeRecord) => {
      setActiveTakeId(take.id);
      audio.setPlaybackRate(1);
    },
    onUpdateDictionary: setDictionary,
    onOpenAiWriter: () => setOpenModal('aiWriter'),
    onOpenBulkCsv: () => setOpenModal('bulkCsv'),
    onChangeScriptLanguage: handleChangeScriptLanguage,
    onChangeVideoType: handleChangeVideoType,
    onChangeCustomVideoType: (customVideoType: string) => {
      setSettings((prev) => ({ ...prev, customVideoType }));
      setProjects((prev) =>
        prev.map((p) =>
          p.id === activeProjectId
            ? { ...p, customVideoType, updatedAt: new Date().toISOString() }
            : p
        )
      );
    },
    onTranslateScript: () => void tts.handleTranslateScript(),
  };

  const voicePanelProps = {
    settings,
    lineCount: activeLineCount,
    isLongScript: isLongScript(lines),
    plannedSections: tts.plannedSections,
    sectionStates: tts.sectionStates,
    isGenerating: tts.isGenerating,
    favourites,
    compareVoices,
    samplingVoice: audio.samplingVoice,
    onToggleFavourite: (v: VoiceName) =>
      setFavourites((prev) => (prev.includes(v) ? prev.filter((x) => x !== v) : [...prev, v])),
    onToggleCompareVoice: (v: VoiceName) =>
      setCompareVoices((prev) =>
        prev.includes(v)
          ? prev.filter((x) => x !== v)
          : prev.length >= 3
          ? [...prev.slice(1), v]
          : [...prev, v]
      ),
    onOpenCompare: () => setOpenModal('compare'),
    onPlaySample: (v: VoiceName) => void audio.handlePlaySample(v),
    onGenerateSections: () => void tts.handleGenerateSections(),
    onRetrySection: (sectionId: string) => void tts.handleRetrySection(sectionId),
    onJoinSections: () => void tts.handleJoinCompletedSections(),
    onChange: (patch: Partial<StudioSettings>) => setSettings((prev) => ({ ...prev, ...patch })),
  };

  const stylePanelProps = {
    settings,
    estimatedDuration,
    actualDuration: activeTake && !activeTake.isSingleLine ? activeTake.durationSeconds : null,
    customMusicList,
    bgMedia,
    onUploadMusic: (file: File) =>
      void handleUploadMusic(file, (id, name) =>
        setSettings((prev) => ({
          ...prev,
          musicBed: 'custom',
          customMusicId: id,
          customMusicName: name,
        }))
      ),
    onSelectCustomMusic: (id: string) => {
      const found = customMusicList.find((m) => m.id === id);
      setSettings((prev) => ({
        ...prev,
        musicBed: 'custom',
        customMusicId: id,
        customMusicName: found?.name ?? null,
      }));
    },
    onDeleteCustomMusic: (id: string) =>
      handleDeleteCustomMusic(id, () =>
        setSettings((prev) => ({
          ...prev,
          musicBed: 'none',
          customMusicId: null,
          customMusicName: null,
        }))
      ),
    onUploadLogo: handleUploadLogo,
    onUploadBgMedia: handleUploadBgMedia,
    onRemoveBgMedia: (id: string) => {
      setBgMedia((prev) => {
        const target = prev.find((item) => item.id === id);
        if (target && target.dataUrl.startsWith('blob:')) {
          URL.revokeObjectURL(target.dataUrl);
          blobUrlsRef.current.delete(target.dataUrl);
        }
        return prev.filter((item) => item.id !== id);
      });
      setBgMediaAudioMap((prev) => {
        if (!(id in prev)) return prev;
        const copy = { ...prev };
        delete copy[id];
        return copy;
      });
    },
    onMoveBgMedia: handleMoveBgMedia,
    onChange: (patch: Partial<StudioSettings>) => setSettings((prev) => ({ ...prev, ...patch })),
  };

  const previewProps = {
    activeTake,
    windows: timedWindows,
    currentTime: audio.currentTime,
    durationSeconds: effectiveDuration,
    isPlaying: audio.isPlaying,
    isGenerating: tts.isGenerating,
    progressText: tts.progressText,
    progressPercent: tts.progressPercent,
    playbackRate: audio.playbackRate,
    primaryColor: settings.primaryColor,
    backgroundColor: settings.backgroundColor,
    textColor: settings.textColor,
    logoDataUrl: settings.logoDataUrl,
    brandTitle,
    captionStyle: settings.captionStyle,
    musicLabel,
    isLanguageOutdated,
    aspectRatio: settings.exportAspectRatio ?? '9:16',
    bgMedia,
    bgZoom: settings.bgZoom ?? 'ken-burns',
    bgTransition: settings.bgTransition ?? 'crossfade',
    bgOverlayOpacity: settings.bgOverlayOpacity ?? 0.55,
    onTogglePlay: () => void audio.handleTogglePlay(),
    onRestart: () => audio.handleSeek(0),
    onChangeSpeed: audio.setPlaybackRate,
  };

  const exportPanelProps = {
    activeTake,
    previewedLineCount: orderedPreviewList.length,
    lineCount: activeLineCount,
    generationMode: settings.generationMode,
    aspectRatio: settings.exportAspectRatio ?? '9:16',
    coverHeadline: settings.coverHeadline ?? '',
    preExportIssues,
    isExportingMp3: exporter.isExportingMp3,
    isExportingVideo: exporter.isExportingVideo,
    isExportingCover: exporter.isExportingCover,
    isExportingBoth: tts.isExportingBoth,
    videoProgress: exporter.videoProgress,
    exportStatusMessage: exportStatus,
    hasExactTimings,
    isLanguageOutdated,
    canExportBoth: Boolean(nonEmptyScript) && !tts.isGenerating,
    onChangeCoverHeadline: (coverHeadline: string) =>
      setSettings((prev) => ({ ...prev, coverHeadline })),
    onDownloadWav: () => activeTake && exporter.handleDownloadWav(activeTake, audio.playbackRate),
    onDownloadMp3: () => void exporter.handleDownloadMp3(),
    onExportVideo: () => void exporter.handleExportVideo(),
    onDownloadCover: () => void exporter.handleDownloadCover(),
    onCancelVideo: exporter.handleCancelVideo,
    onDownloadSrt: () => exporter.handleDownloadSrt(),
    onShareAudio: () => void exporter.handleShareAudio(),
    onOpenReviewShare: () => setOpenModal('clientReview'),
    onCombinePreviews: () => void tts.handleCombinePreviews(),
    onExportBoth: () => void tts.handleExportBoth(audio.buildMixedWavForTake),
    onOpenCaptionGenerator: () => setOpenModal('captions'),
    onOpenTakes: () => setOpenModal('takes'),
  };

  return (
    <div className="flex min-h-screen flex-col bg-zinc-100 text-zinc-900 transition-colors lg:h-screen lg:overflow-hidden dark:bg-zinc-950 dark:text-zinc-100">
      <audio ref={audio.audioRef} preload="auto" className="hidden" />
      <OfflineBanner />

      <TopBar
        activeStep={activeStep}
        onSelectStep={handleSelectStep}
        isGenerating={tts.isGenerating}
        canGenerate={Boolean(nonEmptyScript)}
        onGenerate={() => void tts.handleGenerateFull()}
      />

      <StudioToolbar
        projectName={activeProject?.name || 'Untitled Project'}
        brandKitName={activeBrandKit?.name || null}
        takesCount={takes.length}
        usageStats={usageStats}
        theme={theme}
        canUndo={linesHistory.canUndo}
        canRedo={linesHistory.canRedo}
        onUndo={linesHistory.undo}
        onRedo={linesHistory.redo}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        onOpenProjects={() => setOpenModal('projects')}
        onOpenBrandKits={() => setOpenModal('brandKits')}
        onOpenTakes={() => setOpenModal('takes')}
        onSignOut={onSignOut}
      />

      {errorMessage && (
        <div
          role="alert"
          className="mx-auto mt-3 flex w-full max-w-[1600px] items-center justify-between gap-3 px-4 sm:px-6"
        >
          <div className="flex flex-1 items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-200">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="flex-1">{errorMessage}</span>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              aria-label="Dismiss error"
              className="inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded-md hover:bg-red-100 dark:hover:bg-red-900/50 cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* Desktop 3-pane creator studio */}
      <main className="mx-auto hidden min-h-0 w-full max-w-[1600px] flex-1 flex-col gap-3 overflow-hidden px-6 py-3 lg:flex">
        <div className="grid min-h-0 flex-1 grid-cols-12 items-stretch gap-4 overflow-hidden">
          <section
            aria-label="Script editor panel"
            className="studio-scroll col-span-4 min-h-0 overflow-y-auto pr-1"
          >
            <ScriptStepPanel {...scriptPanelProps} />
          </section>

          <section
            aria-label="Live phone preview"
            className="col-span-4 flex min-h-0 flex-col items-center justify-center overflow-hidden py-1"
          >
            <PhonePreview9x16 {...previewProps} />
          </section>

          <aside
            aria-label="Voice, style, and export panel"
            className="studio-scroll col-span-4 min-h-0 overflow-y-auto pr-1"
          >
            <div className="mb-3 grid grid-cols-3 gap-1 rounded-lg bg-zinc-200/70 p-1 dark:bg-zinc-900">
              {([
                { id: 'voice', label: 'Voice' },
                { id: 'style', label: 'Music & Style' },
                { id: 'export', label: 'Export' },
              ] as const).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleSelectStep(tab.id)}
                  className={`min-h-[36px] rounded-md px-2 text-xs font-medium transition-colors cursor-pointer ${
                    rightTab === tab.id
                      ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-zinc-100'
                      : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {rightTab === 'voice' && <VoiceStepPanel {...voicePanelProps} />}
            {rightTab === 'style' && <MusicStyleStepPanel {...stylePanelProps} />}
            {rightTab === 'export' && <ExportStepPanel {...exportPanelProps} />}
          </aside>
        </div>

        <div className="shrink-0">
          <TimelineBar
            lines={lines}
            windows={timedWindows}
            activeTake={activeTake}
            currentTime={audio.currentTime}
            durationSeconds={effectiveDuration}
            onSeek={audio.handleSeek}
            onReorderLines={handleReorderLines}
          />
        </div>
      </main>

      {/* Mobile / Tablet: One step per screen */}
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-5 px-4 py-4 pb-24 lg:hidden">
        {activeStep === 'script' && <ScriptStepPanel {...scriptPanelProps} />}
        {activeStep === 'voice' && <VoiceStepPanel {...voicePanelProps} />}
        {activeStep === 'style' && <MusicStyleStepPanel {...stylePanelProps} />}
        {activeStep === 'export' && (
          <div className="flex flex-col gap-5">
            <PhonePreview9x16 {...previewProps} />
            <ExportStepPanel {...exportPanelProps} />
          </div>
        )}
      </main>

      <footer className="hidden border-t border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950 md:block">
        <div className="mx-auto flex max-w-[1600px] items-center justify-between px-6 py-2.5 text-xs text-zinc-500 dark:text-zinc-400">
          <span>Space: Play · Ctrl+Enter: Generate · Ctrl+Z: Undo</span>
          <PWAInstallButton />
        </div>
      </footer>

      <MobileBottomNav activeStep={activeStep} onSelectStep={handleSelectStep} />

      <StudioModals
        openModal={openModal}
        onClose={() => setOpenModal(null)}
        settings={settings}
        dictionary={dictionary}
        lines={lines}
        nonEmptyScript={nonEmptyScript}
        sampleLineText={lines[0]?.text || ''}
        compareVoices={compareVoices}
        brandKits={brandKits}
        favourites={favourites}
        activeBrandKitId={activeBrandKitId}
        activeBrandKitName={activeBrandKit?.name || activeProject?.name || ''}
        projects={projects}
        activeProjectId={activeProjectId}
        activeProjectName={activeProject?.name || 'Untitled Project'}
        takes={takes}
        activeTake={activeTake}
        activeTakeId={activeTakeId}
        playbackRate={audio.playbackRate}
        callTtsApi={tts.callTtsApi}
        buildMixedWavForTake={audio.buildMixedWavForTake}
        onRecordAiUsage={() => recordUsage('ai')}
        onApplyAiScript={handleApplyAiScript}
        onSelectVoice={(voice) => setSettings((prev) => ({ ...prev, voice }))}
        onRemoveCompareVoice={(voice) =>
          setCompareVoices((prev) => prev.filter((v) => v !== voice))
        }
        onApplyBrandKit={(kit: BrandKit) => {
          setActiveBrandKitId(kit.id);
          setSettings((prev) => ({
            ...prev,
            primaryColor: kit.primaryColor,
            backgroundColor: kit.backgroundColor,
            textColor: kit.textColor,
            logoDataUrl: kit.logoDataUrl,
            voice: kit.voice,
            styleDirection: kit.styleDirection,
            captionStyle: kit.captionStyle,
          }));
          setDictionary(kit.dictionary);
        }}
        onSaveNewBrandKit={(name) => {
          const kit: BrandKit = {
            id: `kit-${Date.now()}`,
            name,
            logoDataUrl: settings.logoDataUrl,
            primaryColor: settings.primaryColor,
            backgroundColor: settings.backgroundColor,
            textColor: settings.textColor,
            voice: settings.voice,
            styleDirection: settings.styleDirection,
            dictionary: [...dictionary],
            captionStyle: settings.captionStyle,
          };
          setBrandKits((prev) => [...prev, kit]);
          setActiveBrandKitId(kit.id);
        }}
        onUpdateBrandKitFromCurrent={(id) => {
          setBrandKits((prev) =>
            prev.map((k) =>
              k.id === id
                ? {
                    ...k,
                    logoDataUrl: settings.logoDataUrl,
                    primaryColor: settings.primaryColor,
                    backgroundColor: settings.backgroundColor,
                    textColor: settings.textColor,
                    voice: settings.voice,
                    styleDirection: settings.styleDirection,
                    dictionary: [...dictionary],
                    captionStyle: settings.captionStyle,
                  }
                : k
            )
          );
        }}
        onDeleteBrandKit={(id) => {
          setBrandKits((prev) => (prev.length <= 1 ? prev : prev.filter((k) => k.id !== id)));
          if (activeBrandKitId === id) setActiveBrandKitId(null);
        }}
        onSelectProject={handleSelectProject}
        onCreateProject={(name, videoType, customVideoType) => {
          const proj = createDefaultProject({
            id: `project-${Date.now()}`,
            name,
            videoType,
            customVideoType,
            baseSettings: { ...settings },
            brandKitId: activeBrandKitId,
          });
          proj.dictionary = [...dictionary];
          setProjects((prev) => [proj, ...prev]);
          setActiveProjectId(proj.id);
          linesHistory.reset(proj.lines);
          setSettings(proj.settings);
          tts.setTranslateNotice(null);
        }}
        onRenameProject={(id, name) =>
          setProjects((prev) => prev.map((p) => (p.id === id ? { ...p, name } : p)))
        }
        onDuplicateProject={(id) => {
          const src = projects.find((p) => p.id === id);
          if (!src) return;
          const dup: ProjectRecord = {
            ...src,
            id: `project-${Date.now()}`,
            name: `${src.name} (Copy)`,
            updatedAt: new Date().toISOString(),
            lines: src.lines.map((l) => ({ ...l })),
            settings: { ...src.settings },
            dictionary: src.dictionary.map((d) => ({ ...d })),
          };
          setProjects((prev) => [dup, ...prev]);
        }}
        onDeleteProject={(id) => {
          if (projects.length <= 1) return;
          const next = projects.filter((p) => p.id !== id);
          setProjects(next);
          if (activeProjectId === id) {
            handleSelectProject(next[0].id);
          }
        }}
        onImportBackup={handleImportBackup}
        onLoadTake={(take) => {
          setActiveTakeId(take.id);
          audio.setPlaybackRate(1);
        }}
        onDownloadWav={(take) => exporter.handleDownloadWav(take, 1)}
        onDownloadSrt={(take) => exporter.handleDownloadSrt(take)}
        onDeleteTake={handleDeleteTake}
      />
    </div>
  );
}
