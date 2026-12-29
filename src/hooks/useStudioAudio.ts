import { useCallback, useEffect, useRef, useState } from 'react';
import type { StudioSettings, TakeRecord, VoiceName } from '../types/studio';
import {
  mixVoiceWithMusicPcm,
  normalizeWavLoudness,
  trimWavSilence,
} from '../utils/audioProcessing';
import { VOICE_SAMPLE_TEXT_BY_LANGUAGE } from '../utils/scriptUtils';
import { loadVoiceSampleFromDb, saveVoiceSampleToDb } from '../utils/storageDb';
import {
  base64ToUint8Array,
  createSpeedAdjustedWav,
  parseWavBuffer,
  uint8ArrayToBase64,
} from '../utils/wavUtils';

interface UseStudioAudioOptions {
  activeTake: TakeRecord | null;
  activeTakeId: string | null;
  takes: TakeRecord[];
  settings: StudioSettings;
  customMusicPcm: { samples: Float32Array; sampleRate: number } | null;
  videoAudioPcm?: { samples: Float32Array; sampleRate: number } | null;
  effectiveDuration: number;
  callTtsApi: (params: {
    script: string;
    voice: VoiceName;
    isSingleLine: boolean;
  }) => Promise<Uint8Array>;
  onError: (message: string | null) => void;
}

export function useStudioAudio({
  activeTake,
  activeTakeId,
  takes,
  settings,
  customMusicPcm,
  videoAudioPcm = null,
  effectiveDuration,
  callTtsApi,
  onError,
}: UseStudioAudioOptions) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [samplingVoice, setSamplingVoice] = useState<VoiceName | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const sampleAudioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);

  const buildMixedWavForTake = useCallback(
    (take: TakeRecord, speed = 1): Uint8Array => {
      let bytes = base64ToUint8Array(take.audioBase64!);
      if (settings.autoTrimSilence && take.isSingleLine) {
        bytes = trimWavSilence(bytes);
      }
      if (settings.normalizeLoudness) {
        bytes = normalizeWavLoudness(bytes);
      }
      bytes = mixVoiceWithMusicPcm({
        voiceWavBytes: bytes,
        musicBed: settings.musicBed,
        musicVolume: settings.musicVolume,
        customMusicSamples: customMusicPcm?.samples ?? null,
        customMusicSampleRate: customMusicPcm?.sampleRate,
        autoDuck: settings.autoDuck,
        duckStrength: settings.duckStrength,
        videoAudioSamples: videoAudioPcm?.samples ?? null,
        videoAudioSampleRate: videoAudioPcm?.sampleRate,
        keepVideoAudio: settings.keepVideoAudio ?? true,
        videoAudioVolume: settings.videoAudioVolume ?? 0.45,
        duckVideoAudio: settings.duckVideoAudio ?? true,
      });
      if (Math.abs(speed - 1) >= 0.01) {
        bytes = createSpeedAdjustedWav(bytes, speed);
      }
      return bytes;
    },
    [settings, customMusicPcm, videoAudioPcm]
  );

  // Sync audio element whenever active take or mix settings change
  useEffect(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    }
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    setIsPlaying(false);
    setCurrentTime(0);

    if (!activeTake?.audioBase64) return;
    const processed = buildMixedWavForTake(activeTake, 1);
    const exactCopy = new Uint8Array(processed.byteLength);
    exactCopy.set(processed);
    const url = URL.createObjectURL(new Blob([exactCopy.buffer], { type: 'audio/wav' }));
    objectUrlRef.current = url;

    if (audio) {
      audio.src = url;
      audio.playbackRate = playbackRate;
      audio.load();
    }

    return () => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    activeTakeId,
    takes,
    settings.musicBed,
    settings.musicVolume,
    settings.autoDuck,
    settings.duckStrength,
    settings.normalizeLoudness,
    settings.keepVideoAudio,
    settings.videoAudioVolume,
    settings.duckVideoAudio,
    customMusicPcm,
    videoAudioPcm,
  ]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.playbackRate = playbackRate;
    if ('preservesPitch' in audio) audio.preservesPitch = true;
  }, [playbackRate]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const onTimeUpdate = () => setCurrentTime(audio.currentTime / Math.max(0.5, playbackRate));
    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);
    const onEnded = () => {
      setIsPlaying(false);
      setCurrentTime((audio.duration || 0) / Math.max(0.5, playbackRate));
    };
    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('ended', onEnded);
    return () => {
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('ended', onEnded);
    };
  }, [playbackRate]);

  const handleTogglePlay = useCallback(async () => {
    const audio = audioRef.current;
    if (!audio || !activeTake?.audioBase64) return;
    if (audio.paused) {
      if (audio.ended || (audio.duration > 0 && audio.currentTime >= audio.duration - 0.05)) {
        audio.currentTime = 0;
      }
      try {
        await audio.play();
      } catch {
        onError('Browser blocked audio playback. Click Play again.');
      }
    } else {
      audio.pause();
    }
  }, [activeTake, onError]);

  const handleSeek = useCallback(
    (timeSeconds: number) => {
      const audio = audioRef.current;
      if (!audio || !activeTake?.audioBase64) return;
      const clamped = Math.max(0, Math.min(effectiveDuration, timeSeconds));
      audio.currentTime = clamped * playbackRate;
      setCurrentTime(clamped);
    },
    [activeTake, effectiveDuration, playbackRate]
  );

  const handlePlaySample = useCallback(
    async (voice: VoiceName) => {
      setSamplingVoice(voice);
      onError(null);
      const cacheKey = `${voice}|${settings.model}|${settings.language}|${settings.scriptLanguage}`;
      try {
        let cached = await loadVoiceSampleFromDb(cacheKey);
        if (!cached) {
          const sampleText =
            VOICE_SAMPLE_TEXT_BY_LANGUAGE[settings.scriptLanguage] ||
            VOICE_SAMPLE_TEXT_BY_LANGUAGE.en;
          const bytes = await callTtsApi({
            script: sampleText,
            voice,
            isSingleLine: true,
          });
          const meta = parseWavBuffer(bytes);
          cached = {
            cacheKey,
            voice,
            model: settings.model,
            language: settings.language,
            audioBase64: uint8ArrayToBase64(bytes),
            mimeType: 'audio/wav',
            durationSeconds: meta?.durationSeconds ?? 2,
            createdAt: new Date().toISOString(),
          };
          await saveVoiceSampleToDb(cached);
        }

        const bytes = base64ToUint8Array(cached.audioBase64);
        const copy = new Uint8Array(bytes.byteLength);
        copy.set(bytes);
        const url = URL.createObjectURL(new Blob([copy.buffer], { type: 'audio/wav' }));
        const audio = sampleAudioRef.current || new Audio();
        sampleAudioRef.current = audio;
        audio.src = url;
        audio.onended = () => URL.revokeObjectURL(url);
        await audio.play();
      } catch (err) {
        onError(err instanceof Error ? err.message : 'Could not play voice sample.');
      } finally {
        setSamplingVoice(null);
      }
    },
    [settings.model, settings.language, settings.scriptLanguage, callTtsApi, onError]
  );

  return {
    audioRef,
    isPlaying,
    currentTime,
    playbackRate,
    setPlaybackRate,
    samplingVoice,
    buildMixedWavForTake,
    handleTogglePlay,
    handleSeek,
    handlePlaySample,
  };
}
