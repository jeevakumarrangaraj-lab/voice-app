import { useCallback, useState } from 'react';
import type { ScriptLine, StudioSettings, TakeRecord } from '../types/studio';
import { buildExportFilename, encodeWavToMp3Blob } from '../utils/audioProcessing';
import { buildExactSrtCaptions, buildSrtCaptions } from '../utils/scriptUtils';
import { triggerDownload } from '../utils/studioStorage';

interface UseExportHandlersOptions {
  activeTake: TakeRecord | null;
  lines: ScriptLine[];
  settings: StudioSettings;
  playbackRate: number;
  effectiveDuration: number;
  activeProjectName: string;
  buildMixedWavForTake: (take: TakeRecord, speed?: number) => Uint8Array;
  onError: (message: string | null) => void;
  onExportStatus: (message: string | null) => void;
}

export function useExportHandlers({
  activeTake,
  lines,
  settings,
  playbackRate,
  effectiveDuration,
  activeProjectName,
  buildMixedWavForTake,
  onError,
  onExportStatus,
}: UseExportHandlersOptions) {
  const [isExportingMp3, setIsExportingMp3] = useState(false);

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
    setIsExportingMp3(true);
    onError(null);
    try {
      const wav = buildMixedWavForTake(activeTake, playbackRate);
      const mp3Blob = encodeWavToMp3Blob(wav, 128);
      const filename = buildExportFilename(
        activeTake.label,
        'mp3',
        playbackRate,
        activeTake.language
      );
      const file = new File([mp3Blob], filename, { type: 'audio/mpeg' });
      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ title: activeTake.label, files: [file] });
          onExportStatus('Shared MP3 audio.');
          return;
        } catch (err) {
          if (err instanceof Error && err.name === 'AbortError') return;
        }
      }
      triggerDownload(mp3Blob, filename);
      onExportStatus('Downloaded MP3 file.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Share audio failed.');
    } finally {
      setIsExportingMp3(false);
    }
  }, [activeTake, playbackRate, buildMixedWavForTake, onError, onExportStatus]);

  return {
    isExportingMp3,
    handleDownloadWav,
    handleDownloadMp3,
    handleDownloadSrt,
    handleShareAudio,
  };
}
