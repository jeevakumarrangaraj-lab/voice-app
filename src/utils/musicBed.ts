import type { MusicBedType } from '../types/studio';
import { parseWavBuffer } from './wavUtils';

export const MUSIC_BED_OPTIONS: {
  id: MusicBedType;
  label: string;
  description: string;
}[] = [
  {
    id: 'none',
    label: 'None',
    description: 'Clean voiceover only',
  },
  {
    id: 'soft-ambient',
    label: 'Soft Ambient',
    description: 'Warm, calm chord pad behind speech',
  },
  {
    id: 'upbeat-reel',
    label: 'Upbeat',
    description: 'Light rhythmic groove behind speech',
  },
];

function writeAscii(view: DataView, offset: number, text: string): void {
  for (let i = 0; i < text.length; i += 1) {
    view.setUint8(offset + i, text.charCodeAt(i));
  }
}

/**
 * Generates a subtle background sample at time t (seconds) for an ad bed.
 * Kept intentionally warm and low-mid focused so Tamil speech remains crisp.
 */
function sampleBed(type: MusicBedType, t: number): number {
  if (type === 'none') return 0;

  // Warm major-7 chord progression cycling every 4s: Cmaj7 -> Am7 -> Fmaj7 -> G6
  const chords: number[][] = [
    [130.81, 196.0, 246.94, 329.63],
    [110.0, 164.81, 196.0, 261.63],
    [174.61, 220.0, 261.63, 329.63],
    [196.0, 246.94, 293.66, 329.63],
  ];
  const barLength = 2.5;
  const chordIndex = Math.floor(t / barLength) % chords.length;
  const chordPos = (t % barLength) / barLength;
  const notes = chords[chordIndex];

  if (type === 'soft-ambient') {
    // Smooth crossfaded sine pad
    const env = Math.sin(Math.PI * Math.min(1, chordPos));
    let sum = 0;
    for (let i = 0; i < notes.length; i += 1) {
      sum += Math.sin(2 * Math.PI * notes[i] * t) * (i === 0 ? 0.35 : 0.22);
    }
    return sum * (0.45 + 0.55 * env) * 0.55;
  }

  // 'upbeat-reel': gentle plucked arp + soft warm bass pulse at ~118 BPM
  const beatLen = 60 / 118;
  const beatPos = (t % beatLen) / beatLen;
  const stepIndex = Math.floor(t / (beatLen / 2));
  const arpNote = notes[(stepIndex % 3) + 1] * 1.5;
  const subStepPos = (t % (beatLen / 2)) / (beatLen / 2);

  const kickEnv = Math.exp(-beatPos * 14);
  const kick = Math.sin(2 * Math.PI * (65 + 45 * kickEnv) * (t % beatLen)) * kickEnv * 0.42;

  const pluckEnv = Math.exp(-subStepPos * 7.5);
  const pluck = Math.sin(2 * Math.PI * arpNote * t) * pluckEnv * 0.24;

  const pad =
    (Math.sin(2 * Math.PI * notes[0] * t) * 0.2 +
      Math.sin(2 * Math.PI * notes[1] * t) * 0.14) *
    0.7;

  return kick + pluck + pad;
}

/**
 * Mixes a subtle synthesized background music bed underneath a 16-bit PCM WAV voiceover,
 * with smooth fade-in (0.3s) and fade-out (0.8s) so exports sound studio-ready.
 */
export function mixVoiceWithMusicBed(
  voiceWavBytes: Uint8Array,
  bedType: MusicBedType,
  musicVolume = 0.14
): Uint8Array {
  const safeVolume = Math.max(0, Math.min(0.45, musicVolume));
  if (bedType === 'none' || safeVolume <= 0.001) {
    return voiceWavBytes;
  }

  const meta = parseWavBuffer(voiceWavBytes);
  if (!meta || meta.bitsPerSample !== 16 || meta.dataSize === 0) {
    return voiceWavBytes;
  }

  const srcView = new DataView(
    voiceWavBytes.buffer,
    voiceWavBytes.byteOffset,
    voiceWavBytes.byteLength
  );
  const bytesPerSample = 2;
  const frameSize = meta.channels * bytesPerSample;
  const totalFrames = Math.floor(meta.dataSize / frameSize);
  const duration = totalFrames / meta.sampleRate;
  const fadeInSec = Math.min(0.35, duration * 0.15);
  const fadeOutSec = Math.min(0.9, duration * 0.25);

  const out = new Uint8Array(44 + meta.dataSize);
  const outView = new DataView(out.buffer);

  writeAscii(outView, 0, 'RIFF');
  outView.setUint32(4, 36 + meta.dataSize, true);
  writeAscii(outView, 8, 'WAVE');
  writeAscii(outView, 12, 'fmt ');
  outView.setUint32(16, 16, true);
  outView.setUint16(20, 1, true);
  outView.setUint16(22, meta.channels, true);
  outView.setUint32(24, meta.sampleRate, true);
  outView.setUint32(28, meta.sampleRate * frameSize, true);
  outView.setUint16(32, frameSize, true);
  outView.setUint16(34, 16, true);
  writeAscii(outView, 36, 'data');
  outView.setUint32(40, meta.dataSize, true);

  for (let i = 0; i < totalFrames; i += 1) {
    const t = i / meta.sampleRate;
    let fade = 1;
    if (fadeInSec > 0 && t < fadeInSec) {
      fade = t / fadeInSec;
    } else if (fadeOutSec > 0 && duration - t < fadeOutSec) {
      fade = Math.max(0, (duration - t) / fadeOutSec);
    }

    const bedSample = sampleBed(bedType, t) * safeVolume * fade;

    for (let ch = 0; ch < meta.channels; ch += 1) {
      const voiceFloat =
        srcView.getInt16(meta.dataOffset + i * frameSize + ch * 2, true) / 32768;
      // Soft clamp to prevent clipping when voice peaks overlap bed
      const mixed = Math.max(-0.98, Math.min(0.98, voiceFloat + bedSample));
      outView.setInt16(
        44 + i * frameSize + ch * 2,
        Math.round(mixed * 32767),
        true
      );
    }
  }

  return out;
}
