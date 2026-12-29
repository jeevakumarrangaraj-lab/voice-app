import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  LineTiming,
  ProjectRecord,
  PronunciationEntry,
  ScriptLanguage,
  ScriptLine,
  SectionGenerationState,
  StudioSettings,
  TakeRecord,
  VoiceName,
} from '../types/studio';
import {
  buildExportFilename,
  normalizeWavLoudness,
  trimWavSilence,
} from '../utils/audioProcessing';
import { apiFetch } from '../utils/authClient';
import { applyPronunciationForSpeech } from '../utils/pronunciation';
import {
  PAUSE_SECONDS_MAP,
  buildExactSrtCaptions,
  buildSrtCaptions,
  computeLinePreviewSignature,
  getDefaultStyleDirectionForVideoType,
  getScriptLanguageLabel,
  resolveLineVoice,
} from '../utils/scriptUtils';
import {
  buildSectionLineTimings,
  splitLinesIntoSections,
} from '../utils/sectionUtils';
import { triggerDownload } from '../utils/studioStorage';
import {
  base64ToUint8Array,
  extractWaveformPeaks,
  parseWavBuffer,
  stitchWavBuffersWithTimings,
  uint8ArrayToBase64,
} from '../utils/wavUtils';

interface UseTtsGenerationOptions {
  lines: ScriptLine[];
  takes: TakeRecord[];
  settings: StudioSettings;
  dictionary: PronunciationEntry[];
  activeProjectId: string;
  activeProjectName: string;
  activeBrandKitId: string | null;
  lastEnglishLocaleRef: React.MutableRefObject<string>;
  orderedPreviewList: { line: ScriptLine; take: TakeRecord }[];
  persistNewTake: (take: TakeRecord) => Promise<void>;
  onCreateTranslatedProject: (project: ProjectRecord) => void;
  onError: (message: string | null) => void;
  onExportStatus: (message: string | null) => void;
  onRecordUsage?: (kind: 'tts' | 'ai') => void;
  buildMixedWavForTake?: (take: TakeRecord, speed?: number) => Uint8Array;
}

export function useTtsGeneration({
  lines,
  takes,
  settings,
  dictionary,
  activeProjectId,
  activeProjectName,
  activeBrandKitId,
  lastEnglishLocaleRef,
  orderedPreviewList,
  persistNewTake,
  onCreateTranslatedProject,
  onError,
  onExportStatus,
  onRecordUsage,
}: UseTtsGenerationOptions) {
  const [isGenerating, setIsGenerating] = useState(false);
  const [progressText, setProgressText] = useState<string | null>(null);
  const [progressPercent, setProgressPercent] = useState<number | null>(null);
  const [previewingLineId, setPreviewingLineId] = useState<string | null>(null);
  const [isTranslating, setIsTranslating] = useState(false);
  const [translateNotice, setTranslateNotice] = useState<string | null>(null);
  const [isExportingBoth, setIsExportingBoth] = useState(false);
  const takeCounterRef = useRef(0);

  const plannedSections = useMemo(
    () =>
      splitLinesIntoSections(lines, {
        pauseStyle: settings.pauseStyle,
        scriptLanguage: settings.scriptLanguage,
      }),
    [lines, settings.pauseStyle, settings.scriptLanguage]
  );

  const [sectionStates, setSectionStates] = useState<SectionGenerationState[]>(() =>
    plannedSections.map((section) => ({ section, status: 'pending' }))
  );

  useEffect(() => {
    setSectionStates((prev) =>
      plannedSections.map((section) => {
        const existing = prev.find(
          (s) => s.section.index === section.index && s.section.text === section.text
        );
        if (existing && existing.status === 'done' && existing.audioBase64) {
          return { ...existing, section };
        }
        return { section, status: 'pending' };
      })
    );
  }, [plannedSections]);

  const callTtsApi = useCallback(
    async (params: {
      script: string;
      voice: VoiceName;
      isSingleLine: boolean;
      emotion?: string;
      language?: string;
      scriptLanguage?: ScriptLanguage;
      styleDirection?: string;
    }) => {
      const spokenScript = applyPronunciationForSpeech(params.script, dictionary);
      const effectiveScriptLang = params.scriptLanguage ?? settings.scriptLanguage;
      const effectiveLocale = params.language ?? settings.language;
      const effectiveStyle = params.styleDirection ?? settings.styleDirection;
      const response = await apiFetch('/api/tts/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          script: spokenScript,
          voice: params.voice,
          model: settings.model,
          language: effectiveLocale,
          scriptLanguage: effectiveScriptLang,
          videoType: settings.videoType,
          customVideoType: settings.customVideoType,
          pauseStyle: settings.pauseStyle,
          targetSeconds: settings.targetSeconds,
          styleDirection: effectiveStyle,
          emotion: params.emotion || 'auto',
          isSingleLine: params.isSingleLine,
        }),
      });
      onRecordUsage?.('tts');
      const data = (await response.json()) as {
        error?: string;
        audioBase64?: string;
        mimeType?: string;
      };
      if (!response.ok || !data.audioBase64) {
        throw new Error(data.error || 'Voiceover generation failed.');
      }
      let bytes = base64ToUint8Array(data.audioBase64);
      if (settings.autoTrimSilence) bytes = trimWavSilence(bytes);
      if (settings.normalizeLoudness) bytes = normalizeWavLoudness(bytes);
      return bytes;
    },
    [dictionary, settings, onRecordUsage]
  );

  const handlePreviewLine = useCallback(
    async (line: ScriptLine, index: number) => {
      if (!line.text.trim()) return;
      setIsGenerating(true);
      setPreviewingLineId(line.id);
      setProgressText(`Generating line ${index + 1} preview…`);
      setProgressPercent(50);
      onError(null);
      try {
        const voice = resolveLineVoice(line, settings) as VoiceName;
        const bytes = await callTtsApi({
          script: line.text.trim(),
          voice,
          isSingleLine: true,
          emotion: line.emotion,
        });
        const meta = parseWavBuffer(bytes);
        takeCounterRef.current += 1;
        const take: TakeRecord = {
          id: `take-line-${Date.now()}-${takeCounterRef.current}`,
          projectId: activeProjectId,
          label: `Line ${index + 1} Preview`,
          createdAt: new Date().toISOString(),
          voice,
          model: settings.model,
          language: settings.language,
          scriptLanguage: settings.scriptLanguage,
          pauseStyle: settings.pauseStyle,
          targetSeconds: settings.targetSeconds,
          scriptText: line.text.trim(),
          lineCount: 1,
          durationSeconds: meta?.durationSeconds ?? 0,
          sampleRate: meta?.sampleRate ?? 24000,
          channels: meta?.channels ?? 1,
          bitsPerSample: meta?.bitsPerSample ?? 16,
          byteLength: bytes.byteLength,
          mimeType: 'audio/wav',
          isSingleLine: true,
          lineId: line.id,
          lineIndex: index,
          previewSignature: computeLinePreviewSignature(line, settings),
          peaks: extractWaveformPeaks(bytes, 64),
          audioBase64: uint8ArrayToBase64(bytes),
        };
        await persistNewTake(take);
      } catch (err) {
        onError(err instanceof Error ? err.message : 'Preview failed.');
      } finally {
        setIsGenerating(false);
        setPreviewingLineId(null);
        setProgressText(null);
        setProgressPercent(null);
      }
    },
    [settings, callTtsApi, activeProjectId, persistNewTake, onError]
  );

  const stitchSectionStatesToTake = useCallback(
    async (states: SectionGenerationState[]) => {
      const completed = states.filter((s) => s.status === 'done' && s.audioBase64);
      if (completed.length === 0) return;

      const pauseGap = PAUSE_SECONDS_MAP[settings.pauseStyle];
      const inputs = completed.map((s, idx) => ({
        lineId: s.section.id,
        text: s.section.text,
        wavBytes: base64ToUint8Array(s.audioBase64!),
        pauseAfterSeconds: idx < completed.length - 1 ? pauseGap : 0,
      }));

      const stitched = stitchWavBuffersWithTimings(inputs);
      const allLineTimings: LineTiming[] = [];
      completed.forEach((s, idx) => {
        const secTiming = stitched.timings[idx];
        if (!secTiming) return;
        allLineTimings.push(
          ...buildSectionLineTimings({
            lines: s.section.lines,
            sectionDurationSeconds: secTiming.durationSeconds,
            offsetSeconds: secTiming.startSeconds,
            pauseStyle: settings.pauseStyle,
            scriptLanguage: settings.scriptLanguage,
          })
        );
      });

      const srtText = buildExactSrtCaptions(allLineTimings);
      const combinedLines = completed.flatMap((s) => s.section.lines);
      const nextNum = takes.filter((t) => !t.isSingleLine).length + 1;
      takeCounterRef.current += 1;

      const take: TakeRecord = {
        id: `take-sections-${Date.now()}-${takeCounterRef.current}`,
        projectId: activeProjectId,
        label: `Full Take ${nextNum} (${completed.length} Sections)`,
        createdAt: new Date().toISOString(),
        voice: settings.voice,
        model: settings.model,
        language: settings.language,
        scriptLanguage: settings.scriptLanguage,
        pauseStyle: settings.pauseStyle,
        targetSeconds: settings.targetSeconds,
        scriptText: combinedLines.map((l) => l.text.trim()).join('\n'),
        lineCount: combinedLines.length,
        durationSeconds: stitched.durationSeconds,
        sampleRate: stitched.sampleRate,
        channels: stitched.channels,
        bitsPerSample: stitched.bitsPerSample,
        byteLength: stitched.wavBytes.byteLength,
        mimeType: 'audio/wav',
        isSingleLine: false,
        lineTimings: allLineTimings,
        srtText,
        peaks: extractWaveformPeaks(stitched.wavBytes, 96),
        audioBase64: uint8ArrayToBase64(stitched.wavBytes),
      };
      await persistNewTake(take);
      onExportStatus(
        `Joined ${completed.length} section${completed.length === 1 ? '' : 's'} into one audio take.`
      );
    },
    [takes, activeProjectId, settings, persistNewTake, onExportStatus]
  );

  const handleGenerateSections = useCallback(async () => {
    if (plannedSections.length === 0) return;
    setIsGenerating(true);
    onError(null);
    onExportStatus(null);

    const working: SectionGenerationState[] = sectionStates.map((s) => ({ ...s }));
    let anyFailed = false;

    try {
      for (let i = 0; i < working.length; i += 1) {
        if (working[i].status === 'done' && working[i].audioBase64) {
          continue;
        }
        const sec = working[i].section;
        setProgressText(`Section ${i + 1} of ${working.length}`);
        setProgressPercent(Math.round(((i + 0.15) / working.length) * 100));
        working[i] = { ...working[i], status: 'generating', error: undefined };
        setSectionStates([...working]);

        try {
          const bytes = await callTtsApi({
            script: sec.text,
            voice: settings.voice,
            isSingleLine: false,
          });
          const meta = parseWavBuffer(bytes);
          working[i] = {
            ...working[i],
            status: 'done',
            audioBase64: uint8ArrayToBase64(bytes),
            durationSeconds: meta?.durationSeconds ?? sec.estimatedSeconds,
            error: undefined,
          };
          setSectionStates([...working]);
          setProgressPercent(Math.round(((i + 1) / working.length) * 100));
        } catch (secErr) {
          anyFailed = true;
          working[i] = {
            ...working[i],
            status: 'error',
            error: secErr instanceof Error ? secErr.message : 'Section generation failed.',
          };
          setSectionStates([...working]);
        }
      }

      if (!anyFailed && working.every((w) => w.status === 'done' && w.audioBase64)) {
        await stitchSectionStatesToTake(working);
        setProgressPercent(100);
      } else if (anyFailed) {
        onError('One or more sections failed. Retry the failed section(s) below without losing completed ones.');
      }
    } finally {
      setIsGenerating(false);
      setProgressText(null);
      setProgressPercent(null);
    }
  }, [plannedSections, sectionStates, settings.voice, callTtsApi, stitchSectionStatesToTake, onError, onExportStatus]);

  const handleRetrySection = useCallback(
    async (sectionId: string) => {
      const idx = sectionStates.findIndex((s) => s.section.id === sectionId);
      if (idx === -1) return;

      const sec = sectionStates[idx].section;
      setIsGenerating(true);
      onError(null);
      setProgressText(`Retrying ${sec.title}…`);
      setProgressPercent(50);

      const working = sectionStates.map((s, i) =>
        i === idx ? { ...s, status: 'generating' as const, error: undefined } : s
      );
      setSectionStates(working);

      try {
        const bytes = await callTtsApi({
          script: sec.text,
          voice: settings.voice,
          isSingleLine: false,
        });
        const meta = parseWavBuffer(bytes);
        const updated = working.map((s, i) =>
          i === idx
            ? {
                ...s,
                status: 'done' as const,
                audioBase64: uint8ArrayToBase64(bytes),
                durationSeconds: meta?.durationSeconds ?? sec.estimatedSeconds,
                error: undefined,
              }
            : s
        );
        setSectionStates(updated);

        if (updated.every((w) => w.status === 'done' && w.audioBase64)) {
          await stitchSectionStatesToTake(updated);
        }
        setProgressPercent(100);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Retry failed.';
        setSectionStates((prev) =>
          prev.map((s, i) => (i === idx ? { ...s, status: 'error', error: msg } : s))
        );
        onError(msg);
      } finally {
        setIsGenerating(false);
        setProgressText(null);
        setProgressPercent(null);
      }
    },
    [sectionStates, settings.voice, callTtsApi, stitchSectionStatesToTake, onError]
  );

  const handleJoinCompletedSections = useCallback(async () => {
    await stitchSectionStatesToTake(sectionStates);
  }, [sectionStates, stitchSectionStatesToTake]);

  const handleGenerateFull = useCallback(async () => {
    const activeLines = lines.filter((l) => l.text.trim().length > 0);
    if (activeLines.length === 0) return;

    if (settings.generationMode === 'sections' && !settings.twoVoiceMode) {
      await handleGenerateSections();
      return;
    }

    setIsGenerating(true);
    onError(null);
    onExportStatus(null);

    try {
      const nextNum = takes.filter((t) => !t.isSingleLine).length + 1;

      if (settings.generationMode === 'per-line' || settings.twoVoiceMode) {
        const inputs = [];
        for (let i = 0; i < activeLines.length; i += 1) {
          const line = activeLines[i];
          setProgressText(`Line ${i + 1} of ${activeLines.length}`);
          setProgressPercent(Math.round(((i + 0.2) / activeLines.length) * 100));

          const voice = resolveLineVoice(line, settings) as VoiceName;
          const bytes = await callTtsApi({
            script: line.text.trim(),
            voice,
            isSingleLine: true,
            emotion: line.emotion,
          });
          const pauseAfter =
            typeof line.pauseAfterSeconds === 'number'
              ? line.pauseAfterSeconds
              : PAUSE_SECONDS_MAP[settings.pauseStyle];
          inputs.push({
            lineId: line.id,
            text: line.text.trim(),
            wavBytes: bytes,
            pauseAfterSeconds: pauseAfter,
          });
          setProgressPercent(Math.round(((i + 1) / activeLines.length) * 100));
        }

        const stitched = stitchWavBuffersWithTimings(inputs);
        const srtText = buildExactSrtCaptions(stitched.timings);
        takeCounterRef.current += 1;
        const take: TakeRecord = {
          id: `take-exact-${Date.now()}-${takeCounterRef.current}`,
          projectId: activeProjectId,
          label: `Full Take ${nextNum} (Exact)`,
          createdAt: new Date().toISOString(),
          voice: settings.voice,
          model: settings.model,
          language: settings.language,
          scriptLanguage: settings.scriptLanguage,
          pauseStyle: settings.pauseStyle,
          targetSeconds: settings.targetSeconds,
          scriptText: activeLines.map((l) => l.text.trim()).join('\n'),
          lineCount: activeLines.length,
          durationSeconds: stitched.durationSeconds,
          sampleRate: stitched.sampleRate,
          channels: stitched.channels,
          bitsPerSample: stitched.bitsPerSample,
          byteLength: stitched.wavBytes.byteLength,
          mimeType: 'audio/wav',
          isSingleLine: false,
          lineTimings: stitched.timings,
          srtText,
          peaks: extractWaveformPeaks(stitched.wavBytes, 96),
          audioBase64: uint8ArrayToBase64(stitched.wavBytes),
        };
        await persistNewTake(take);
      } else {
        setProgressText(`Generating ${settings.voice} voiceover…`);
        setProgressPercent(45);
        const bytes = await callTtsApi({
          script: activeLines.map((l) => l.text.trim()).join('\n'),
          voice: settings.voice,
          isSingleLine: false,
        });
        const meta = parseWavBuffer(bytes);
        const duration = meta?.durationSeconds ?? 0;
        const srtText = buildSrtCaptions(
          activeLines,
          settings.pauseStyle,
          duration,
          settings.scriptLanguage
        );
        takeCounterRef.current += 1;
        const take: TakeRecord = {
          id: `take-full-${Date.now()}-${takeCounterRef.current}`,
          projectId: activeProjectId,
          label: `Full Take ${nextNum}`,
          createdAt: new Date().toISOString(),
          voice: settings.voice,
          model: settings.model,
          language: settings.language,
          scriptLanguage: settings.scriptLanguage,
          pauseStyle: settings.pauseStyle,
          targetSeconds: settings.targetSeconds,
          scriptText: activeLines.map((l) => l.text.trim()).join('\n'),
          lineCount: activeLines.length,
          durationSeconds: duration,
          sampleRate: meta?.sampleRate ?? 24000,
          channels: meta?.channels ?? 1,
          bitsPerSample: meta?.bitsPerSample ?? 16,
          byteLength: bytes.byteLength,
          mimeType: 'audio/wav',
          isSingleLine: false,
          srtText,
          peaks: extractWaveformPeaks(bytes, 96),
          audioBase64: uint8ArrayToBase64(bytes),
        };
        await persistNewTake(take);
      }
      setProgressPercent(100);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Generation failed.');
    } finally {
      setIsGenerating(false);
      setProgressText(null);
      setProgressPercent(null);
    }
  }, [lines, takes, settings, callTtsApi, activeProjectId, persistNewTake, handleGenerateSections, onError, onExportStatus]);

  const handleCombinePreviews = useCallback(async () => {
    if (orderedPreviewList.length < 2) return;
    try {
      const inputs = orderedPreviewList.map(({ line, take }) => ({
        lineId: line.id,
        text: line.text.trim(),
        wavBytes: base64ToUint8Array(take.audioBase64!),
        pauseAfterSeconds:
          typeof line.pauseAfterSeconds === 'number'
            ? line.pauseAfterSeconds
            : PAUSE_SECONDS_MAP[settings.pauseStyle],
      }));
      const stitched = stitchWavBuffersWithTimings(inputs);
      takeCounterRef.current += 1;
      const take: TakeRecord = {
        id: `take-merged-${Date.now()}-${takeCounterRef.current}`,
        projectId: activeProjectId,
        label: `Stitched ${inputs.length} Lines`,
        createdAt: new Date().toISOString(),
        voice: orderedPreviewList[0].take.voice,
        model: settings.model,
        language: settings.language,
        scriptLanguage: settings.scriptLanguage,
        pauseStyle: settings.pauseStyle,
        targetSeconds: settings.targetSeconds,
        scriptText: inputs.map((i) => i.text).join('\n'),
        lineCount: inputs.length,
        durationSeconds: stitched.durationSeconds,
        sampleRate: stitched.sampleRate,
        channels: stitched.channels,
        bitsPerSample: stitched.bitsPerSample,
        byteLength: stitched.wavBytes.byteLength,
        mimeType: 'audio/wav',
        isSingleLine: false,
        lineTimings: stitched.timings,
        srtText: buildExactSrtCaptions(stitched.timings),
        peaks: extractWaveformPeaks(stitched.wavBytes, 96),
        audioBase64: uint8ArrayToBase64(stitched.wavBytes),
      };
      await persistNewTake(take);
      const exactCopy = new Uint8Array(stitched.wavBytes.byteLength);
      exactCopy.set(stitched.wavBytes);
      triggerDownload(
        new Blob([exactCopy.buffer], { type: 'audio/wav' }),
        buildExportFilename('stitched-voiceover', 'wav', undefined, settings.language)
      );
      onExportStatus(`Stitched ${inputs.length} lines with exact SRT timings.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Stitch failed.');
    }
  }, [orderedPreviewList, settings, activeProjectId, persistNewTake, onError, onExportStatus]);

  const handleTranslateScript = useCallback(async () => {
    const activeLines = lines.filter((l) => l.text.trim().length > 0);
    if (activeLines.length === 0) {
      onError('Add script lines before translating.');
      return;
    }
    const targetLang: 'en' | 'ta' = settings.scriptLanguage === 'en' ? 'ta' : 'en';
    const targetLabel = targetLang === 'en' ? 'English' : 'Tamil';
    const targetLocale =
      targetLang === 'en' ? lastEnglishLocaleRef.current || 'en-IN' : 'ta-IN';

    setIsTranslating(true);
    onError(null);
    setTranslateNotice(null);
    try {
      const res = await apiFetch('/api/ai/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lines: activeLines.map((l) => l.text.trim()),
          sourceLanguage: settings.scriptLanguage,
          targetLanguage: targetLang,
        }),
      });
      onRecordUsage?.('ai');
      const data = (await res.json()) as { lines?: string[]; error?: string };
      if (!res.ok || !Array.isArray(data.lines) || data.lines.length === 0) {
        throw new Error(data.error || 'Could not translate script right now.');
      }

      const translatedLines: ScriptLine[] = data.lines.map((text, idx) => ({
        id: `tr-${Date.now()}-${idx + 1}`,
        text: text.trim(),
        speakerVoice: activeLines[idx]?.speakerVoice,
        emotion: activeLines[idx]?.emotion,
        pauseAfterSeconds: activeLines[idx]?.pauseAfterSeconds,
      }));
      const baseName = (activeProjectName || 'Untitled Project').replace(
        /\s*\((English|Tamil)\)\s*$/i,
        ''
      );
      const nextSettings: StudioSettings = {
        ...settings,
        scriptLanguage: targetLang,
        language: targetLocale,
        styleDirection: getDefaultStyleDirectionForVideoType(
          targetLang,
          targetLocale,
          settings.videoType
        ),
      };
      const newProject: ProjectRecord = {
        id: `project-${Date.now()}`,
        name: `${baseName} (${targetLabel})`,
        updatedAt: new Date().toISOString(),
        scriptLanguage: targetLang,
        videoType: settings.videoType,
        customVideoType: settings.customVideoType,
        lines: translatedLines,
        settings: nextSettings,
        dictionary: dictionary.map((d) => ({ ...d })),
        brandKitId: activeBrandKitId,
      };
      onCreateTranslatedProject(newProject);
      setTranslateNotice(
        `Created "${newProject.name}". Your original script is safely kept in Projects.`
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Translation failed.');
    } finally {
      setIsTranslating(false);
    }
  }, [
    lines,
    settings,
    dictionary,
    activeProjectName,
    activeBrandKitId,
    lastEnglishLocaleRef,
    onCreateTranslatedProject,
    onError,
    onRecordUsage,
  ]);

  const handleExportBoth = useCallback(
    async (mixFn: (take: TakeRecord, speed?: number) => Uint8Array) => {
      const activeLines = lines.filter((l) => l.text.trim().length > 0);
      if (activeLines.length === 0) {
        onError('Add script lines before exporting both languages.');
        return;
      }

      const currentLang = settings.scriptLanguage;
      const currentLocale = settings.language;
      const otherLang: 'en' | 'ta' = currentLang === 'en' ? 'ta' : 'en';
      const otherLocale =
        otherLang === 'en' ? lastEnglishLocaleRef.current || 'en-IN' : 'ta-IN';
      const otherStyle = getDefaultStyleDirectionForVideoType(
        otherLang,
        otherLocale,
        settings.videoType
      );
      const baseName = (activeProjectName || 'voiceover').replace(
        /\s*\((English|Tamil)\)\s*$/i,
        ''
      );

      setIsExportingBoth(true);
      setIsGenerating(true);
      onError(null);
      onExportStatus(null);
      try {
        setProgressText(`Translating to ${getScriptLanguageLabel(otherLang)}…`);
        setProgressPercent(10);
        const trRes = await apiFetch('/api/ai/translate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            lines: activeLines.map((l) => l.text.trim()),
            sourceLanguage: currentLang,
            targetLanguage: otherLang,
          }),
        });
        onRecordUsage?.('ai');
        const trData = (await trRes.json()) as { lines?: string[]; error?: string };
        if (!trRes.ok || !Array.isArray(trData.lines) || trData.lines.length === 0) {
          throw new Error(trData.error || 'Translation step failed for Export Both.');
        }

        const generateAndDownloadLanguage = async (
          targetLines: ScriptLine[],
          targetScriptLang: ScriptLanguage,
          targetLocale: string,
          targetStyle: string,
          progressStart: number,
          progressEnd: number
        ) => {
          const langName = getScriptLanguageLabel(targetScriptLang);
          let finalBytes: Uint8Array;
          let durationSeconds = 0;
          let lineTimings = undefined;
          let srtText = '';

          if (settings.generationMode === 'per-line' || settings.twoVoiceMode) {
            const inputs = [];
            for (let i = 0; i < targetLines.length; i += 1) {
              const line = targetLines[i];
              const pct = Math.round(
                progressStart + ((i + 0.5) / targetLines.length) * (progressEnd - progressStart)
              );
              setProgressText(`${langName}: Line ${i + 1} of ${targetLines.length}`);
              setProgressPercent(pct);
              const voice = resolveLineVoice(line, settings) as VoiceName;
              const bytes = await callTtsApi({
                script: line.text.trim(),
                voice,
                isSingleLine: true,
                emotion: line.emotion,
                language: targetLocale,
                scriptLanguage: targetScriptLang,
                styleDirection: targetStyle,
              });
              const pauseAfter =
                typeof line.pauseAfterSeconds === 'number'
                  ? line.pauseAfterSeconds
                  : PAUSE_SECONDS_MAP[settings.pauseStyle];
              inputs.push({
                lineId: line.id,
                text: line.text.trim(),
                wavBytes: bytes,
                pauseAfterSeconds: pauseAfter,
              });
            }
            const stitched = stitchWavBuffersWithTimings(inputs);
            finalBytes = stitched.wavBytes;
            durationSeconds = stitched.durationSeconds;
            lineTimings = stitched.timings;
            srtText = buildExactSrtCaptions(stitched.timings);
          } else {
            setProgressText(`Generating ${langName} audio…`);
            setProgressPercent(Math.round((progressStart + progressEnd) / 2));
            finalBytes = await callTtsApi({
              script: targetLines.map((l) => l.text.trim()).join('\n'),
              voice: settings.voice,
              isSingleLine: false,
              language: targetLocale,
              scriptLanguage: targetScriptLang,
              styleDirection: targetStyle,
            });
            durationSeconds = parseWavBuffer(finalBytes)?.durationSeconds ?? 0;
            srtText = buildSrtCaptions(
              targetLines,
              settings.pauseStyle,
              durationSeconds,
              targetScriptLang
            );
          }

          const meta = parseWavBuffer(finalBytes);
          takeCounterRef.current += 1;
          const take: TakeRecord = {
            id: `take-both-${targetScriptLang}-${Date.now()}-${takeCounterRef.current}`,
            projectId: activeProjectId,
            label: `${baseName} (${langName})`,
            createdAt: new Date().toISOString(),
            voice: settings.voice,
            model: settings.model,
            language: targetLocale,
            scriptLanguage: targetScriptLang,
            pauseStyle: settings.pauseStyle,
            targetSeconds: settings.targetSeconds,
            scriptText: targetLines.map((l) => l.text.trim()).join('\n'),
            lineCount: targetLines.length,
            durationSeconds,
            sampleRate: meta?.sampleRate ?? 24000,
            channels: meta?.channels ?? 1,
            bitsPerSample: meta?.bitsPerSample ?? 16,
            byteLength: finalBytes.byteLength,
            mimeType: 'audio/wav',
            isSingleLine: false,
            lineTimings,
            srtText,
            peaks: extractWaveformPeaks(finalBytes, 96),
            audioBase64: uint8ArrayToBase64(finalBytes),
          };
          await persistNewTake(take);

          const mixed = mixFn(take, 1);
          const copy = new Uint8Array(mixed.byteLength);
          copy.set(mixed);
          triggerDownload(
            new Blob([copy.buffer], { type: 'audio/wav' }),
            buildExportFilename(baseName, 'wav', undefined, targetLocale)
          );
        };

        const otherLines: ScriptLine[] = trData.lines.map((text, idx) => ({
          id: `both-${otherLang}-${Date.now()}-${idx + 1}`,
          text: text.trim(),
          speakerVoice: activeLines[idx]?.speakerVoice,
          emotion: activeLines[idx]?.emotion,
          pauseAfterSeconds: activeLines[idx]?.pauseAfterSeconds,
        }));

        await generateAndDownloadLanguage(
          activeLines,
          currentLang,
          currentLocale,
          settings.styleDirection,
          15,
          55
        );
        await generateAndDownloadLanguage(
          otherLines,
          otherLang,
          otherLocale,
          otherStyle,
          55,
          98
        );
        setProgressPercent(100);
        onExportStatus('Exported both Tamil and English WAV files.');
      } catch (err) {
        onError(err instanceof Error ? err.message : 'Export Both failed.');
      } finally {
        setIsExportingBoth(false);
        setIsGenerating(false);
        setProgressText(null);
        setProgressPercent(null);
      }
    },
    [
      lines,
      settings,
      activeProjectId,
      activeProjectName,
      lastEnglishLocaleRef,
      callTtsApi,
      persistNewTake,
      onError,
      onExportStatus,
      onRecordUsage,
    ]
  );

  return {
    isGenerating,
    progressText,
    progressPercent,
    previewingLineId,
    isTranslating,
    translateNotice,
    setTranslateNotice,
    isExportingBoth,
    plannedSections,
    sectionStates,
    callTtsApi,
    handlePreviewLine,
    handleGenerateFull,
    handleGenerateSections,
    handleRetrySection,
    handleJoinCompletedSections,
    handleCombinePreviews,
    handleTranslateScript,
    handleExportBoth,
  };
}
