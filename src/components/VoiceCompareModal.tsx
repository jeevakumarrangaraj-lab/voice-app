import { useEffect, useRef, useState } from 'react';
import { Check, Loader2, Play, Square } from 'lucide-react';
import type { StudioSettings, VoiceName } from '../types/studio';
import { apiFetch } from '../utils/authClient';
import { VOICE_OPTIONS, VOICE_SAMPLE_TEXT_BY_LANGUAGE } from '../utils/scriptUtils';
import { base64ToUint8Array } from '../utils/wavUtils';
import { BottomSheet } from './BottomSheet';

interface VoiceCompareModalProps {
  open: boolean;
  compareVoices: VoiceName[];
  sampleLineText: string;
  settings: StudioSettings;
  onSelectVoice: (voice: VoiceName) => void;
  onRemoveVoice: (voice: VoiceName) => void;
  onClose: () => void;
}

export function VoiceCompareModal({
  open,
  compareVoices,
  sampleLineText,
  settings,
  onSelectVoice,
  onRemoveVoice,
  onClose,
}: VoiceCompareModalProps) {
  const [clips, setClips] = useState<Partial<Record<VoiceName, string>>>({});
  const [loadingVoice, setLoadingVoice] = useState<VoiceName | null>(null);
  const [playingVoice, setPlayingVoice] = useState<VoiceName | null>(null);
  const [error, setError] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const urlRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    };
  }, []);

  useEffect(() => {
    setClips({});
  }, [settings.language, settings.scriptLanguage, sampleLineText]);

  const fallbackSample =
    VOICE_SAMPLE_TEXT_BY_LANGUAGE[settings.scriptLanguage] ||
    VOICE_SAMPLE_TEXT_BY_LANGUAGE.en;
  const auditionLine = sampleLineText.trim() || fallbackSample;

  const stopPlayback = () => {
    if (audioRef.current) {
      audioRef.current.pause();
    }
    setPlayingVoice(null);
  };

  const playClip = async (voice: VoiceName, base64: string) => {
    stopPlayback();
    if (urlRef.current) {
      URL.revokeObjectURL(urlRef.current);
      urlRef.current = null;
    }
    const bytes = base64ToUint8Array(base64);
    const exactCopy = new Uint8Array(bytes.byteLength);
    exactCopy.set(bytes);
    const url = URL.createObjectURL(new Blob([exactCopy.buffer], { type: 'audio/wav' }));
    urlRef.current = url;

    const audio = audioRef.current || new Audio();
    audioRef.current = audio;
    audio.src = url;
    audio.onended = () => setPlayingVoice(null);
    setPlayingVoice(voice);
    await audio.play();
  };

  const handleAudition = async (voice: VoiceName) => {
    if (playingVoice === voice) {
      stopPlayback();
      return;
    }
    if (clips[voice]) {
      await playClip(voice, clips[voice]!);
      return;
    }
    setLoadingVoice(voice);
    setError(null);
    try {
      const res = await apiFetch('/api/tts/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          script: auditionLine,
          voice,
          model: settings.model,
          language: settings.language,
          scriptLanguage: settings.scriptLanguage,
          pauseStyle: settings.pauseStyle,
          targetSeconds: settings.targetSeconds,
          styleDirection: settings.styleDirection,
          isSingleLine: true,
        }),
      });
      const data = (await res.json()) as { audioBase64?: string; error?: string };
      if (!res.ok || !data.audioBase64) {
        throw new Error(data.error || 'Could not generate sample.');
      }
      setClips((prev) => ({ ...prev, [voice]: data.audioBase64 }));
      await playClip(voice, data.audioBase64);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Audition failed.');
    } finally {
      setLoadingVoice(null);
    }
  };

  return (
    <BottomSheet open={open} title="Compare Voices Side by Side" onClose={() => { stopPlayback(); onClose(); }}>
      <div className="flex flex-col gap-3">
        <div className="rounded-lg bg-zinc-50 p-3 text-xs dark:bg-zinc-800/60">
          <span className="font-medium text-zinc-500 dark:text-zinc-400">Audition line:</span>
          <p className="font-tamil mt-1 text-sm text-zinc-900 dark:text-zinc-100">
            {auditionLine}
          </p>
        </div>

        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
          Each voice audition uses 1 request when not yet cached in this dialog. Pick up to 3 voices from Step 2.
        </p>

        {error && (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-950/40 dark:text-red-300">
            {error}
          </p>
        )}

        {compareVoices.length === 0 ? (
          <p className="py-6 text-center text-xs text-zinc-500">
            Tap &ldquo;+ Compare&rdquo; on up to 3 voice cards in the Voice step.
          </p>
        ) : (
          <div className="flex flex-col gap-2.5">
            {compareVoices.map((voiceId) => {
              const info = VOICE_OPTIONS.find((v) => v.id === voiceId);
              const isActive = settings.voice === voiceId;
              const isLoading = loadingVoice === voiceId;
              const isPlaying = playingVoice === voiceId;
              return (
                <div
                  key={voiceId}
                  className={`rounded-xl border p-3.5 ${
                    isActive
                      ? 'border-[#b91c1c] bg-red-50/40 dark:bg-red-950/25'
                      : 'border-zinc-200 bg-white dark:border-zinc-700 dark:bg-zinc-900'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                        {info?.label || voiceId}
                      </p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        {info?.gender} · {info?.pitch} · {info?.description}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemoveVoice(voiceId)}
                      className="text-xs text-zinc-400 hover:text-[#b91c1c] cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>

                  <div className="mt-3 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleAudition(voiceId)}
                      disabled={loadingVoice !== null && loadingVoice !== voiceId}
                      className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-xs font-medium text-zinc-800 hover:border-[#b91c1c] disabled:opacity-45 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 cursor-pointer"
                    >
                      {isLoading ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : isPlaying ? (
                        <Square className="h-3.5 w-3.5 text-[#b91c1c]" aria-hidden="true" />
                      ) : (
                        <Play className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {isLoading ? 'Loading…' : isPlaying ? 'Stop' : clips[voiceId] ? 'Play Again' : 'Hear Voice'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectVoice(voiceId);
                        stopPlayback();
                        onClose();
                      }}
                      className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-lg bg-[#b91c1c] px-3.5 text-xs font-semibold text-white hover:bg-[#991b1b] cursor-pointer"
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      Use
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </BottomSheet>
  );
}
