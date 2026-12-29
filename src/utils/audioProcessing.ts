import { Mp3Encoder } from '@breezystack/lamejs';
import type { MusicBedType } from '../types/studio';
import { mixVoiceWithMusicBed } from './musicBed';
import { parseWavBuffer } from './wavUtils';

function writeAscii(view: DataView, offset: number, text: string): void {
  for (let i = 0; i < text.length; i += 1) {
    view.setUint8(offset + i, text.charCodeAt(i));
  }
}

function buildWavFromInt16(
  samples: Int16Array,
  sampleRate: number,
  channels: number
): Uint8Array {
  const frameSize = channels * 2;
  const dataSize = samples.length * 2;
  const out = new Uint8Array(44 + dataSize);
  const view = new DataView(out.buffer);

  writeAscii(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(view, 8, 'WAVE');
  writeAscii(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * frameSize, true);
  view.setUint16(32, frameSize, true);
  view.setUint16(34, 16, true);
  writeAscii(view, 36, 'data');
  view.setUint32(40, dataSize, true);

  for (let i = 0; i < samples.length; i += 1) {
    view.setInt16(44 + i * 2, samples[i], true);
  }
  return out;
}

function readInt16Samples(bytes: Uint8Array): {
  samples: Int16Array;
  sampleRate: number;
  channels: number;
} | null {
  const meta = parseWavBuffer(bytes);
  if (!meta || meta.bitsPerSample !== 16 || meta.dataSize === 0) return null;
  const totalSamples = Math.floor(meta.dataSize / 2);
  const samples = new Int16Array(totalSamples);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let i = 0; i < totalSamples; i += 1) {
    const pos = meta.dataOffset + i * 2;
    if (pos + 1 >= bytes.byteLength) break;
    samples[i] = view.getInt16(pos, true);
  }
  return { samples, sampleRate: meta.sampleRate, channels: meta.channels };
}

/**
 * Trims leading and trailing silence below threshold while leaving a clean padMs cushion.
 */
export function trimWavSilence(
  wavBytes: Uint8Array,
  threshold = 0.015,
  padMs = 28
): Uint8Array {
  const parsed = readInt16Samples(wavBytes);
  if (!parsed) return wavBytes;
  const { samples, sampleRate, channels } = parsed;
  const totalFrames = Math.floor(samples.length / channels);
  if (totalFrames === 0) return wavBytes;

  const ampThreshold = Math.max(1, Math.round(threshold * 32768));
  let firstFrame = -1;
  let lastFrame = -1;

  for (let f = 0; f < totalFrames; f += 1) {
    let loud = false;
    for (let ch = 0; ch < channels; ch += 1) {
      if (Math.abs(samples[f * channels + ch]) >= ampThreshold) {
        loud = true;
        break;
      }
    }
    if (loud) {
      if (firstFrame === -1) firstFrame = f;
      lastFrame = f;
    }
  }

  if (firstFrame === -1 || lastFrame === -1) return wavBytes;

  const padFrames = Math.round((padMs / 1000) * sampleRate);
  const start = Math.max(0, firstFrame - padFrames);
  const end = Math.min(totalFrames, lastFrame + 1 + padFrames);

  // If trimming barely changes length (< 40ms total), skip rewrite
  if (totalFrames - (end - start) < sampleRate * 0.04) {
    return wavBytes;
  }

  const trimmed = samples.subarray(start * channels, end * channels);
  return buildWavFromInt16(new Int16Array(trimmed), sampleRate, channels);
}

/**
 * Normalizes voice loudness toward targetRms with a soft peak limiter to avoid clipping.
 */
export function normalizeWavLoudness(
  wavBytes: Uint8Array,
  targetRms = 0.16,
  maxPeak = 0.94
): Uint8Array {
  const parsed = readInt16Samples(wavBytes);
  if (!parsed) return wavBytes;
  const { samples, sampleRate, channels } = parsed;
  if (samples.length === 0) return wavBytes;

  let sumSq = 0;
  let activeCount = 0;
  let peak = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const v = samples[i] / 32768;
    const abs = Math.abs(v);
    if (abs > peak) peak = abs;
    if (abs > 0.01) {
      sumSq += v * v;
      activeCount += 1;
    }
  }

  if (activeCount === 0 || peak < 0.005) return wavBytes;
  const currentRms = Math.sqrt(sumSq / activeCount);
  let gain = targetRms / Math.max(0.01, currentRms);
  // Cap gain so quiet clips don't amplify background noise excessively
  gain = Math.min(4.0, Math.max(0.35, gain));
  if (peak * gain > maxPeak) {
    gain = maxPeak / peak;
  }

  const out = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i += 1) {
    const scaled = (samples[i] / 32768) * gain;
    const clamped = Math.max(-0.98, Math.min(0.98, scaled));
    out[i] = Math.round(clamped * 32767);
  }
  return buildWavFromInt16(out, sampleRate, channels);
}

/**
 * Computes per-frame smooth ducking gain (0.2..1.0) so background music dips under active speech.
 */
export function computeAutoDuckEnvelope(
  voiceMono: Float32Array,
  sampleRate: number,
  duckStrength = 0.65
): Float32Array {
  const safeStrength = Math.max(0, Math.min(0.9, duckStrength));
  const envelope = new Float32Array(voiceMono.length);
  const windowFrames = Math.max(1, Math.round(sampleRate * 0.04));
  const attackCoeff = Math.exp(-1 / Math.max(1, sampleRate * 0.025));
  const releaseCoeff = Math.exp(-1 / Math.max(1, sampleRate * 0.22));

  let smoothedGain = 1;
  for (let i = 0; i < voiceMono.length; i += windowFrames) {
    const end = Math.min(voiceMono.length, i + windowFrames);
    let sumSq = 0;
    for (let j = i; j < end; j += 1) {
      sumSq += voiceMono[j] * voiceMono[j];
    }
    const rms = Math.sqrt(sumSq / Math.max(1, end - i));
    const speechActive = rms > 0.025;
    const targetGain = speechActive ? Math.max(0.18, 1 - safeStrength) : 1;
    const coeff = targetGain < smoothedGain ? attackCoeff : releaseCoeff;

    for (let j = i; j < end; j += 1) {
      smoothedGain = smoothedGain * coeff + targetGain * (1 - coeff);
      envelope[j] = smoothedGain;
    }
  }
  return envelope;
}

/**
 * Mixes a PCM WAV voiceover with either a built-in music bed or decoded custom music PCM samples,
 * optionally applying smooth auto-ducking underneath speech.
 */
export function mixVoiceWithMusicPcm(options: {
  voiceWavBytes: Uint8Array;
  musicBed: MusicBedType;
  musicVolume: number;
  customMusicSamples?: Float32Array | null;
  customMusicSampleRate?: number;
  autoDuck: boolean;
  duckStrength: number;
  videoAudioSamples?: Float32Array | null;
  videoAudioSampleRate?: number;
  keepVideoAudio?: boolean;
  videoAudioVolume?: number;
  duckVideoAudio?: boolean;
}): Uint8Array {
  const {
    voiceWavBytes,
    musicBed,
    musicVolume,
    customMusicSamples,
    customMusicSampleRate,
    autoDuck,
    duckStrength,
    videoAudioSamples,
    videoAudioSampleRate,
    keepVideoAudio = true,
    videoAudioVolume = 0.45,
    duckVideoAudio = true,
  } = options;

  const safeVol = Math.max(0, Math.min(0.6, musicVolume));
  const safeVideoVol = Math.max(0, Math.min(1, videoAudioVolume));
  const hasMusic = musicBed !== 'none' && safeVol > 0.001;
  const hasVideoAudio =
    keepVideoAudio &&
    safeVideoVol > 0.001 &&
    Boolean(videoAudioSamples && videoAudioSamples.length > 0);

  if (!hasMusic && !hasVideoAudio) {
    return voiceWavBytes;
  }

  const parsed = readInt16Samples(voiceWavBytes);
  if (!parsed) return voiceWavBytes;
  const { samples, sampleRate, channels } = parsed;
  const totalFrames = Math.floor(samples.length / channels);
  if (totalFrames === 0) return voiceWavBytes;

  // For built-in synth beds without ducking and without video audio, reuse fast existing mixer
  if (hasMusic && !hasVideoAudio && musicBed !== 'custom' && !autoDuck) {
    return mixVoiceWithMusicBed(voiceWavBytes, musicBed, safeVol);
  }

  // Extract pure music signal aligned to voice frames
  const musicOnlyWav =
    hasMusic && musicBed !== 'custom'
      ? mixVoiceWithMusicBed(
          buildWavFromInt16(new Int16Array(totalFrames), sampleRate, 1),
          musicBed,
          1.0
        )
      : null;

  const synthMusicParsed = musicOnlyWav ? readInt16Samples(musicOnlyWav) : null;

  const voiceMono = new Float32Array(totalFrames);
  for (let f = 0; f < totalFrames; f += 1) {
    let sum = 0;
    for (let ch = 0; ch < channels; ch += 1) {
      sum += samples[f * channels + ch] / 32768;
    }
    voiceMono[f] = sum / channels;
  }

  const needsDuckEnv = (hasMusic && autoDuck) || (hasVideoAudio && duckVideoAudio);
  const duckEnv = needsDuckEnv
    ? computeAutoDuckEnvelope(voiceMono, sampleRate, duckStrength)
    : null;

  const duration = totalFrames / sampleRate;
  const fadeInSec = Math.min(0.35, duration * 0.12);
  const fadeOutSec = Math.min(0.9, duration * 0.22);

  const out = new Int16Array(samples.length);
  const customRateRatio =
    customMusicSampleRate && customMusicSampleRate > 0
      ? customMusicSampleRate / sampleRate
      : 1;
  const videoRateRatio =
    videoAudioSampleRate && videoAudioSampleRate > 0
      ? videoAudioSampleRate / sampleRate
      : 1;

  for (let f = 0; f < totalFrames; f += 1) {
    const t = f / sampleRate;
    let fade = 1;
    if (fadeInSec > 0 && t < fadeInSec) fade = t / fadeInSec;
    else if (fadeOutSec > 0 && duration - t < fadeOutSec) {
      fade = Math.max(0, (duration - t) / fadeOutSec);
    }

    let bedSample = 0;
    if (hasMusic) {
      let rawMusic = 0;
      if (musicBed === 'custom' && customMusicSamples && customMusicSamples.length > 0) {
        const idx = Math.floor(f * customRateRatio) % customMusicSamples.length;
        rawMusic = customMusicSamples[idx] ?? 0;
      } else if (synthMusicParsed) {
        rawMusic = (synthMusicParsed.samples[f] ?? 0) / 32768;
      }
      const duckGain = autoDuck && duckEnv ? duckEnv[f] : 1;
      bedSample += rawMusic * safeVol * fade * duckGain;
    }

    if (hasVideoAudio && videoAudioSamples && videoAudioSamples.length > 0) {
      const vIdx = Math.floor(f * videoRateRatio) % videoAudioSamples.length;
      const rawVid = videoAudioSamples[vIdx] ?? 0;
      const vidDuckGain = duckVideoAudio && duckEnv ? duckEnv[f] : 1;
      bedSample += rawVid * safeVideoVol * vidDuckGain;
    }

    for (let ch = 0; ch < channels; ch += 1) {
      const v = samples[f * channels + ch] / 32768;
      const mixed = Math.max(-0.98, Math.min(0.98, v + bedSample));
      out[f * channels + ch] = Math.round(mixed * 32767);
    }
  }

  return buildWavFromInt16(out, sampleRate, channels);
}

/**
 * Decodes an uploaded audio file (MP3, WAV, OGG, M4A) into mono Float32Array PCM.
 */
export async function decodeAudioArrayBufferToMono(
  data: ArrayBuffer
): Promise<{ samples: Float32Array; sampleRate: number; durationSeconds: number }> {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    const copy = data.slice(0);
    const decoded = await ctx.decodeAudioData(copy);
    const len = decoded.length;
    const channels = decoded.numberOfChannels;
    const mono = new Float32Array(len);
    for (let ch = 0; ch < channels; ch += 1) {
      const channelData = decoded.getChannelData(ch);
      for (let i = 0; i < len; i += 1) {
        mono[i] += channelData[i] / channels;
      }
    }
    return {
      samples: mono,
      sampleRate: decoded.sampleRate,
      durationSeconds: decoded.duration,
    };
  } finally {
    void ctx.close();
  }
}

/**
 * Encodes a 16-bit PCM WAV buffer into a downloadable MP3 Blob in the browser.
 */
export function encodeWavToMp3Blob(wavBytes: Uint8Array, kbps = 128): Blob {
  const parsed = readInt16Samples(wavBytes);
  if (!parsed) {
    throw new Error('Could not read WAV audio for MP3 export.');
  }
  const { samples, sampleRate, channels } = parsed;
  const safeChannels = channels >= 2 ? 2 : 1;
  const encoder = new Mp3Encoder(safeChannels, sampleRate, kbps);
  const blockSize = 1152;
  const chunks: Uint8Array[] = [];

  if (safeChannels === 1) {
    for (let i = 0; i < samples.length; i += blockSize) {
      const slice = samples.subarray(i, i + blockSize);
      const mp3Buf = encoder.encodeBuffer(slice);
      if (mp3Buf.length > 0) chunks.push(new Uint8Array(mp3Buf));
    }
  } else {
    const left = new Int16Array(Math.floor(samples.length / 2));
    const right = new Int16Array(left.length);
    for (let i = 0; i < left.length; i += 1) {
      left[i] = samples[i * 2];
      right[i] = samples[i * 2 + 1];
    }
    for (let i = 0; i < left.length; i += blockSize) {
      const mp3Buf = encoder.encodeBuffer(
        left.subarray(i, i + blockSize),
        right.subarray(i, i + blockSize)
      );
      if (mp3Buf.length > 0) chunks.push(new Uint8Array(mp3Buf));
    }
  }

  const flush = encoder.flush();
  if (flush.length > 0) chunks.push(new Uint8Array(flush));

  const totalLen = chunks.reduce((sum, c) => sum + c.byteLength, 0);
  const merged = new Uint8Array(totalLen);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.byteLength;
  }
  return new Blob([merged.buffer], { type: 'audio/mpeg' });
}

export function buildExportFilename(
  label: string,
  extension: 'wav' | 'mp3' | 'srt' | 'mp4' | 'webm' | 'png',
  speed?: number,
  languageTag?: string
): string {
  const slug =
    label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 42) || 'voiceover';
  const langSlug = languageTag
    ? `-${languageTag.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`
    : '';
  const speedTag = speed && Math.abs(speed - 1) >= 0.01 ? `-${speed.toFixed(2)}x` : '';
  return `${slug}${langSlug}${speedTag}.${extension}`;
}
