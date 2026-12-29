import type { WavMetadata } from '../types/studio';

export function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function readAscii(view: DataView, offset: number, length: number): string {
  let result = '';
  for (let i = 0; i < length; i += 1) {
    result += String.fromCharCode(view.getUint8(offset + i));
  }
  return result;
}

function writeAscii(view: DataView, offset: number, text: string): void {
  for (let i = 0; i < text.length; i += 1) {
    view.setUint8(offset + i, text.charCodeAt(i));
  }
}

export function parseWavBuffer(bytes: Uint8Array): WavMetadata | null {
  if (bytes.byteLength < 44) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  if (readAscii(view, 0, 4) !== 'RIFF' || readAscii(view, 8, 4) !== 'WAVE') {
    return null;
  }

  let offset = 12;
  let channels = 1;
  let sampleRate = 24000;
  let bitsPerSample = 16;
  let dataOffset = 44;
  let dataSize = 0;

  while (offset + 8 <= bytes.byteLength) {
    const chunkId = readAscii(view, offset, 4);
    const chunkSize = view.getUint32(offset + 4, true);
    const chunkStart = offset + 8;

    if (chunkId === 'fmt ' && chunkSize >= 16 && chunkStart + 16 <= bytes.byteLength) {
      channels = view.getUint16(chunkStart + 2, true);
      sampleRate = view.getUint32(chunkStart + 4, true);
      bitsPerSample = view.getUint16(chunkStart + 14, true);
    } else if (chunkId === 'data') {
      dataOffset = chunkStart;
      dataSize = Math.min(chunkSize, Math.max(0, bytes.byteLength - chunkStart));
      break;
    }

    offset = chunkStart + chunkSize + (chunkSize % 2);
  }

  const byteRate = sampleRate * channels * (bitsPerSample / 8);
  const durationSeconds = byteRate > 0 ? dataSize / byteRate : 0;

  return {
    channels,
    sampleRate,
    bitsPerSample,
    dataOffset,
    dataSize,
    durationSeconds,
  };
}

export function extractWaveformPeaks(
  bytes: Uint8Array,
  barCount = 96
): number[] {
  const meta = parseWavBuffer(bytes);
  if (!meta || meta.bitsPerSample !== 16 || meta.dataSize === 0 || barCount <= 0) {
    return [];
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const bytesPerSample = 2;
  const totalSamples = Math.floor(meta.dataSize / bytesPerSample);
  const frameStep = Math.max(1, meta.channels);
  const totalFrames = Math.floor(totalSamples / frameStep);
  if (totalFrames === 0) return [];

  const framesPerBar = Math.max(1, Math.floor(totalFrames / barCount));
  const rawPeaks: number[] = [];
  let maxPeak = 0.001;

  for (let bar = 0; bar < barCount; bar += 1) {
    const startFrame = bar * framesPerBar;
    const endFrame =
      bar === barCount - 1 ? totalFrames : Math.min(totalFrames, startFrame + framesPerBar);
    if (startFrame >= totalFrames) {
      rawPeaks.push(0);
      continue;
    }

    let peak = 0;
    const stride = Math.max(1, Math.floor((endFrame - startFrame) / 160));
    for (let f = startFrame; f < endFrame; f += stride) {
      const bytePos = meta.dataOffset + f * frameStep * bytesPerSample;
      if (bytePos + 1 >= bytes.byteLength) break;
      const sample = Math.abs(view.getInt16(bytePos, true)) / 32768;
      if (sample > peak) peak = sample;
    }
    rawPeaks.push(peak);
    if (peak > maxPeak) maxPeak = peak;
  }

  return rawPeaks.map((value) => Math.max(0.06, Math.min(1, Math.round((value / maxPeak) * 100) / 100)));
}

/**
 * Generates a speed-adjusted 16-bit PCM WAV file via linear resampling so users
 * can export a file matched to their target duration (e.g., 23.0s).
 */
export function createSpeedAdjustedWav(
  bytes: Uint8Array,
  speed: number
): Uint8Array {
  const safeSpeed = Math.min(1.5, Math.max(0.65, speed));
  if (Math.abs(safeSpeed - 1) < 0.005) {
    return bytes;
  }

  const meta = parseWavBuffer(bytes);
  if (!meta || meta.bitsPerSample !== 16 || meta.dataSize === 0) {
    return bytes;
  }

  const srcView = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const bytesPerSample = 2;
  const frameSize = meta.channels * bytesPerSample;
  const srcFrames = Math.floor(meta.dataSize / frameSize);
  const dstFrames = Math.max(1, Math.floor(srcFrames / safeSpeed));
  const dstDataSize = dstFrames * frameSize;

  const out = new Uint8Array(44 + dstDataSize);
  const dstView = new DataView(out.buffer);

  // RIFF header
  writeAscii(dstView, 0, 'RIFF');
  dstView.setUint32(4, 36 + dstDataSize, true);
  writeAscii(dstView, 8, 'WAVE');
  writeAscii(dstView, 12, 'fmt ');
  dstView.setUint32(16, 16, true);
  dstView.setUint16(20, 1, true); // PCM
  dstView.setUint16(22, meta.channels, true);
  dstView.setUint32(24, meta.sampleRate, true);
  dstView.setUint32(28, meta.sampleRate * frameSize, true);
  dstView.setUint16(32, frameSize, true);
  dstView.setUint16(34, 16, true);
  writeAscii(dstView, 36, 'data');
  dstView.setUint32(40, dstDataSize, true);

  for (let i = 0; i < dstFrames; i += 1) {
    const srcPos = i * safeSpeed;
    const idx0 = Math.min(srcFrames - 1, Math.floor(srcPos));
    const idx1 = Math.min(srcFrames - 1, idx0 + 1);
    const frac = srcPos - idx0;

    for (let ch = 0; ch < meta.channels; ch += 1) {
      const s0 = srcView.getInt16(meta.dataOffset + idx0 * frameSize + ch * 2, true);
      const s1 = srcView.getInt16(meta.dataOffset + idx1 * frameSize + ch * 2, true);
      const interpolated = Math.max(-32768, Math.min(32767, Math.round(s0 + (s1 - s0) * frac)));
      dstView.setInt16(44 + i * frameSize + ch * 2, interpolated, true);
    }
  }

  return out;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) {
    return `${Math.round(bytes / 1024)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Merges multiple 16-bit PCM WAV buffers sequentially into a single WAV file
 * separated by silence matching pauseSeconds.
 */
export function stitchWavBuffers(
  clips: Uint8Array[],
  pauseSeconds = 0.35
): Uint8Array {
  const validClips = clips
    .map((bytes) => ({ bytes, meta: parseWavBuffer(bytes) }))
    .filter((item): item is { bytes: Uint8Array; meta: WavMetadata } => {
      return Boolean(item.meta && item.meta.bitsPerSample === 16 && item.meta.dataSize > 0);
    });

  if (validClips.length === 0) {
    throw new Error('No valid audio clips are available to combine.');
  }
  if (validClips.length === 1) {
    return validClips[0].bytes;
  }

  const targetSampleRate = validClips[0].meta.sampleRate;
  const targetChannels = validClips[0].meta.channels;
  const bytesPerSample = 2;
  const frameSize = targetChannels * bytesPerSample;
  const safePause = Math.max(0, Math.min(5, pauseSeconds));
  const pauseFrames = Math.round(targetSampleRate * safePause);

  // Convert each clip's PCM frames to target sample rate / channel count
  const normalizedChunks: Int16Array[] = validClips.map(({ bytes, meta }) => {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const srcFrameSize = meta.channels * bytesPerSample;
    const srcFrames = Math.floor(meta.dataSize / srcFrameSize);
    const rateRatio = meta.sampleRate / targetSampleRate;
    const dstFrames = Math.max(1, Math.round(srcFrames / rateRatio));
    const samples = new Int16Array(dstFrames * targetChannels);

    for (let i = 0; i < dstFrames; i += 1) {
      const srcPos = Math.min(srcFrames - 1, Math.floor(i * rateRatio));
      for (let ch = 0; ch < targetChannels; ch += 1) {
        const srcCh = Math.min(meta.channels - 1, ch);
        const bytePos = meta.dataOffset + srcPos * srcFrameSize + srcCh * 2;
        samples[i * targetChannels + ch] = view.getInt16(bytePos, true);
      }
    }
    return samples;
  });

  const totalAudioFrames = normalizedChunks.reduce(
    (sum, chunk) => sum + chunk.length / targetChannels,
    0
  );
  const totalPauseFrames = pauseFrames * Math.max(0, normalizedChunks.length - 1);
  const totalFrames = totalAudioFrames + totalPauseFrames;
  const dataSize = totalFrames * frameSize;

  const out = new Uint8Array(44 + dataSize);
  const outView = new DataView(out.buffer);

  writeAscii(outView, 0, 'RIFF');
  outView.setUint32(4, 36 + dataSize, true);
  writeAscii(outView, 8, 'WAVE');
  writeAscii(outView, 12, 'fmt ');
  outView.setUint32(16, 16, true);
  outView.setUint16(20, 1, true);
  outView.setUint16(22, targetChannels, true);
  outView.setUint32(24, targetSampleRate, true);
  outView.setUint32(28, targetSampleRate * frameSize, true);
  outView.setUint16(32, frameSize, true);
  outView.setUint16(34, 16, true);
  writeAscii(outView, 36, 'data');
  outView.setUint32(40, dataSize, true);

  let writeByteOffset = 44;
  normalizedChunks.forEach((chunk, index) => {
    for (let s = 0; s < chunk.length; s += 1) {
      outView.setInt16(writeByteOffset, chunk[s], true);
      writeByteOffset += 2;
    }
    if (index < normalizedChunks.length - 1 && pauseFrames > 0) {
      // Uint8Array is already zero-initialized (silence)
      writeByteOffset += pauseFrames * frameSize;
    }
  });

  return out;
}

export interface StitchedClipInput {
  lineId: string;
  text: string;
  wavBytes: Uint8Array;
  pauseAfterSeconds: number;
}

export interface StitchedWavResult {
  wavBytes: Uint8Array;
  durationSeconds: number;
  sampleRate: number;
  channels: number;
  bitsPerSample: number;
  timings: {
    lineId: string;
    text: string;
    startSeconds: number;
    endSeconds: number;
    durationSeconds: number;
  }[];
}

/**
 * Stitches ordered line clips with per-line pause durations and returns exact measured
 * start/end timings for every clip so SRT subtitles and timeline blocks match reality.
 */
export function stitchWavBuffersWithTimings(
  inputs: StitchedClipInput[]
): StitchedWavResult {
  const valid = inputs
    .map((item) => ({ item, meta: parseWavBuffer(item.wavBytes) }))
    .filter((x): x is { item: StitchedClipInput; meta: WavMetadata } =>
      Boolean(x.meta && x.meta.bitsPerSample === 16 && x.meta.dataSize > 0)
    );

  if (valid.length === 0) {
    throw new Error('No valid audio clips are available to combine.');
  }

  const targetSampleRate = valid[0].meta.sampleRate;
  const targetChannels = valid[0].meta.channels;
  const bytesPerSample = 2;
  const frameSize = targetChannels * bytesPerSample;

  const normalizedChunks: {
    item: StitchedClipInput;
    samples: Int16Array;
    frames: number;
    pauseFrames: number;
  }[] = valid.map(({ item, meta }, idx) => {
    const view = new DataView(
      item.wavBytes.buffer,
      item.wavBytes.byteOffset,
      item.wavBytes.byteLength
    );
    const srcFrameSize = meta.channels * bytesPerSample;
    const srcFrames = Math.floor(meta.dataSize / srcFrameSize);
    const rateRatio = meta.sampleRate / targetSampleRate;
    const dstFrames = Math.max(1, Math.round(srcFrames / rateRatio));
    const samples = new Int16Array(dstFrames * targetChannels);

    for (let i = 0; i < dstFrames; i += 1) {
      const srcPos = Math.min(srcFrames - 1, Math.floor(i * rateRatio));
      for (let ch = 0; ch < targetChannels; ch += 1) {
        const srcCh = Math.min(meta.channels - 1, ch);
        const bytePos = meta.dataOffset + srcPos * srcFrameSize + srcCh * 2;
        samples[i * targetChannels + ch] = view.getInt16(bytePos, true);
      }
    }

    const safePause =
      idx < valid.length - 1
        ? Math.max(0, Math.min(5, item.pauseAfterSeconds))
        : 0;
    const pauseFrames = Math.round(targetSampleRate * safePause);

    return { item, samples, frames: dstFrames, pauseFrames };
  });

  const totalFrames = normalizedChunks.reduce(
    (sum, chunk) => sum + chunk.frames + chunk.pauseFrames,
    0
  );
  const dataSize = totalFrames * frameSize;
  const out = new Uint8Array(44 + dataSize);
  const outView = new DataView(out.buffer);

  writeAscii(outView, 0, 'RIFF');
  outView.setUint32(4, 36 + dataSize, true);
  writeAscii(outView, 8, 'WAVE');
  writeAscii(outView, 12, 'fmt ');
  outView.setUint32(16, 16, true);
  outView.setUint16(20, 1, true);
  outView.setUint16(22, targetChannels, true);
  outView.setUint32(24, targetSampleRate, true);
  outView.setUint32(28, targetSampleRate * frameSize, true);
  outView.setUint16(32, frameSize, true);
  outView.setUint16(34, 16, true);
  writeAscii(outView, 36, 'data');
  outView.setUint32(40, dataSize, true);

  const timings: StitchedWavResult['timings'] = [];
  let writeByteOffset = 44;
  let frameCursor = 0;

  normalizedChunks.forEach((chunk) => {
    const startSeconds = frameCursor / targetSampleRate;
    for (let s = 0; s < chunk.samples.length; s += 1) {
      outView.setInt16(writeByteOffset, chunk.samples[s], true);
      writeByteOffset += 2;
    }
    frameCursor += chunk.frames;
    const endSeconds = frameCursor / targetSampleRate;

    timings.push({
      lineId: chunk.item.lineId,
      text: chunk.item.text,
      startSeconds,
      endSeconds,
      durationSeconds: endSeconds - startSeconds,
    });

    if (chunk.pauseFrames > 0) {
      writeByteOffset += chunk.pauseFrames * frameSize;
      frameCursor += chunk.pauseFrames;
    }
  });

  return {
    wavBytes: out,
    durationSeconds: frameCursor / targetSampleRate,
    sampleRate: targetSampleRate,
    channels: targetChannels,
    bitsPerSample: 16,
    timings,
  };
}

export function buildDownloadFilename(
  label: string,
  extension: 'wav' | 'srt',
  speed?: number
): string {
  const slug = label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'ad-voiceover';
  const speedTag = speed && Math.abs(speed - 1) >= 0.01 ? `-${speed.toFixed(2)}x` : '';
  return `${slug}${speedTag}.${extension}`;
}
