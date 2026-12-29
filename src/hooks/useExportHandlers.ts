import { useCallback, useRef, useState } from 'react';
import type {
  BackgroundMediaItem,
  ScriptLine,
  StudioSettings,
  TakeRecord,
  TimedLineWindow,
} from '../types/studio';
import { buildExportFilename, encodeWavToMp3Blob } from '../utils/audioProcessing';
import { buildExactSrtCaptions, buildSrtCaptions } from '../utils/scriptUtils';
import { triggerDownload } from '../utils/studioStorage';
import {
  EXPORT_DIMENSIONS,
  exportCoverThumbnail,
  exportReelVideo,
} from '../utils/videoExport';

interface UseExportHandlersOptions {
  activeTake: TakeRecord | null;
  lines: ScriptLine[];
  settings: StudioSettings;
  bgMedia: BackgroundMediaItem[];
  playbackRate: number;
  effectiveDuration: number;
  timedWindows: TimedLineWindow[];
  activeProjectName: string;
  brandTitle: string;
  buildMixedWavForTake: (take: TakeRecord, speed?: number) => Uint8Array;
  onError: (message: string | null) => void;
  onExportStatus: (message: string | null) => void;
}

export function useExportHandlers({
  activeTake,
  lines,
  settings,
  bgMedia,
  playbackRate,
  effectiveDuration,
  timedWindows,
  activeProjectName,
  brandTitle,
  buildMixedWavForTake,
  onError,
  onExportStatus,
}: UseExportHandlersOptions) {
  const [isExportingMp3, setIsExportingMp3] = useState(false);
  const [isExportingVideo, setIsExportingVideo] = useState(false);
  const [isExportingCover, setIsExportingCover] = useState(false);
  const [videoProgress, setVideoProgress] = useState(0);
  const videoAbortRef = useRef<AbortController | null>(null);

  const handleDownloadWav = useCallback(
    (take: TakeRecord, speed = 1) => {
      if (!take.audioBase64) return;
      const out = buildMixedWavForTake(take, speed);
      const copy = new Uint8Array(out.byteLength);
      copy.set(out);
      triggerDownload(
        new Blob([copy.buffer], { type: 'audio/wav' }),
        buildExportFilename(take.label, 'wav', speed, take.language)
      );
      onExportStatus('Downloaded WAV file.');
    },
    [buildMixedWavForTake, onExportStatus]
  );

  const handleDownloadMp3 = useCallback(async () => {
    if (!activeTake?.audioBase64) return;
    setIsExportingMp3(true);
    onError(null);
    try {
      const wav = buildMixedWavForTake(activeTake, playbackRate);
      const mp3Blob = encodeWavToMp3Blob(wav, 128);
      triggerDownload(
        mp3Blob,
        buildExportFilename(activeTake.label, 'mp3', playbackRate, activeTake.language)
      );
      onExportStatus('Downloaded MP3 file.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'MP3 export failed.');
    } finally {
      setIsExportingMp3(false);
    }
  }, [activeTake, playbackRate, buildMixedWavForTake, onError, onExportStatus]);

  const handleDownloadSrt = useCallback(
    (take?: TakeRecord) => {
      const target = take ?? activeTake;
      let srt = '';
      if (target?.lineTimings?.length) {
        const scaled = target.lineTimings.map((t) => ({
          ...t,
          startSeconds: t.startSeconds / playbackRate,
          endSeconds: t.endSeconds / playbackRate,
        }));
        srt = buildExactSrtCaptions(scaled);
      } else if (target?.srtText && Math.abs(playbackRate - 1) < 0.01) {
        srt = target.srtText;
      } else {
        srt = buildSrtCaptions(
          lines,
          settings.pauseStyle,
          effectiveDuration,
          target?.scriptLanguage ?? settings.scriptLanguage
        );
      }
      triggerDownload(
        new Blob([srt], { type: 'text/plain;charset=utf-8' }),
        buildExportFilename(
          target?.label || activeProjectName,
          'srt',
          undefined,
          target?.language ?? settings.language
        )
      );
      onExportStatus(
        target?.lineTimings?.length ? 'Downloaded exact SRT captions.' : 'Downloaded SRT captions.'
      );
    },
    [
      activeTake,
      playbackRate,
      lines,
      settings.pauseStyle,
      settings.scriptLanguage,
      settings.language,
      effectiveDuration,
      activeProjectName,
      onExportStatus,
    ]
  );

  const handleShareAudio = useCallback(async () => {
    if (!activeTake?.audioBase64) return;
    const out = buildMixedWavForTake(activeTake, playbackRate);
    const copy = new Uint8Array(out.byteLength);
    copy.set(out);
    const filename = buildExportFilename(
      activeTake.label,
      'wav',
      playbackRate,
      activeTake.language
    );
    const file = new File([copy.buffer], filename, { type: 'audio/wav' });
    if (navigator.share && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ title: activeTake.label, files: [file] });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }
    triggerDownload(new Blob([copy.buffer], { type: 'audio/wav' }), filename);
  }, [activeTake, playbackRate, buildMixedWavForTake]);

  const handleExportVideo = useCallback(async () => {
    if (!activeTake?.audioBase64) return;
    const controller = new AbortController();
    videoAbortRef.current = controller;
    setIsExportingVideo(true);
    setVideoProgress(0);
    onError(null);
    onExportStatus(null);
    try {
      const wav = buildMixedWavForTake(activeTake, playbackRate);
      const copy = new Uint8Array(wav.byteLength);
      copy.set(wav);
      const aspectRatio = settings.exportAspectRatio ?? '9:16';
      const result = await exportReelVideo({
        audioBlob: new Blob([copy.buffer], { type: 'audio/wav' }),
        durationSeconds: effectiveDuration,
        windows: timedWindows,
        peaks: activeTake.peaks,
        primaryColor: settings.primaryColor,
        backgroundColor: settings.backgroundColor,
        textColor: settings.textColor,
        logoDataUrl: settings.logoDataUrl,
        captionStyle: settings.captionStyle,
        brandTitle,
        aspectRatio,
        bgMedia,
        bgZoom: settings.bgZoom ?? 'ken-burns',
        bgTransition: settings.bgTransition ?? 'crossfade',
        bgOverlayOpacity: settings.bgOverlayOpacity ?? 0.55,
        onProgress: setVideoProgress,
        signal: controller.signal,
      });
      const aspectTag = EXPORT_DIMENSIONS[aspectRatio].tag;
      triggerDownload(
        result.blob,
        buildExportFilename(
          `${activeTake.label}-${aspectTag}`,
          result.extension,
          playbackRate,
          activeTake.language
        )
      );
      onExportStatus(
        `Exported ${EXPORT_DIMENSIONS[aspectRatio].label} video (${result.extension.toUpperCase()}).`
      );
    } catch (err) {
      if (!(err instanceof Error && err.message.includes('cancelled'))) {
        onError(err instanceof Error ? err.message : 'Video export failed.');
      }
    } finally {
      setIsExportingVideo(false);
      videoAbortRef.current = null;
    }
  }, [
    activeTake,
    playbackRate,
    effectiveDuration,
    timedWindows,
    settings,
    bgMedia,
    brandTitle,
    buildMixedWavForTake,
    onError,
    onExportStatus,
  ]);

  const handleDownloadCover = useCallback(async () => {
    setIsExportingCover(true);
    onError(null);
    try {
      const aspectRatio = settings.exportAspectRatio ?? '9:16';
      const headline =
        settings.coverHeadline?.trim() ||
        lines.find((l) => l.text.trim())?.text.trim() ||
        brandTitle;
      const blob = await exportCoverThumbnail({
        headline,
        brandTitle,
        primaryColor: settings.primaryColor,
        backgroundColor: settings.backgroundColor,
        textColor: settings.textColor,
        logoDataUrl: settings.logoDataUrl,
        aspectRatio,
        bgMedia,
        bgOverlayOpacity: settings.bgOverlayOpacity ?? 0.55,
      });
      const aspectTag = EXPORT_DIMENSIONS[aspectRatio].tag;
      triggerDownload(
        blob,
        buildExportFilename(`${activeProjectName}-cover-${aspectTag}`, 'png')
      );
      onExportStatus(`Downloaded ${EXPORT_DIMENSIONS[aspectRatio].shortLabel} cover thumbnail (PNG).`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Cover thumbnail export failed.');
    } finally {
      setIsExportingCover(false);
    }
  }, [settings, lines, brandTitle, bgMedia, activeProjectName, onError, onExportStatus]);

  const handleCancelVideo = useCallback(() => {
    videoAbortRef.current?.abort();
  }, []);

  return {
    isExportingMp3,
    isExportingVideo,
    isExportingCover,
    videoProgress,
    handleDownloadWav,
    handleDownloadMp3,
    handleDownloadSrt,
    handleShareAudio,
    handleExportVideo,
    handleDownloadCover,
    handleCancelVideo,
  };
}
