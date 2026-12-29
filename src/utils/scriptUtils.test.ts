import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_BRAND_KITS,
  DEFAULT_SCRIPT_LINES,
  DELIVERY_PRESETS,
  SCRIPT_TEMPLATES,
  SCRIPT_TEMPLATES_BY_LANGUAGE,
  VOICE_OPTIONS,
  buildSrtCaptions,
  buildTimedLineWindows,
  countWords,
  createInitialScriptLines,
  createSampleTemplateLines,
  estimateTotalDuration,
  evaluatePacing,
  findActiveLineIndex,
  formatSrtTime,
  formatTimecode,
  getDeliveryPresetsForVideoType,
  getScriptTemplatesForVideoType,
  joinScriptLines,
  parseScriptTextToLines,
} from './scriptUtils';
import { DEFAULT_PRONUNCIATION_DICTIONARY } from './pronunciation';
import {
  VIDEO_TYPE_OPTIONS,
  getVideoTypeMeta,
  validateAiWriterInput,
} from './videoTypeConfig';
import {
  buildDownloadFilename,
  createSpeedAdjustedWav,
  extractWaveformPeaks,
  parseWavBuffer,
  stitchWavBuffers,
} from './wavUtils';
import { mixVoiceWithMusicBed } from './musicBed';

function buildSyntheticWav(sampleCount: number, sampleRate = 24000): Uint8Array {
  const dataSize = sampleCount * 2;
  const buffer = new Uint8Array(44 + dataSize);
  const view = new DataView(buffer.buffer);
  const write = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i += 1) view.setUint8(offset + i, s.charCodeAt(i));
  };

  write(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  write(8, 'WAVE');
  write(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  write(36, 'data');
  view.setUint32(40, dataSize, true);

  for (let i = 0; i < sampleCount; i += 1) {
    const val = Math.round(Math.sin((i / sampleRate) * 440 * Math.PI * 2) * 18000);
    view.setInt16(44 + i * 2, val, true);
  }
  return buffer;
}

test('new projects start with an empty script and zero YUJITECHS defaults', () => {
  assert.deepEqual(DEFAULT_SCRIPT_LINES, []);
  const lines = createInitialScriptLines();
  assert.equal(lines.length, 1);
  assert.equal(lines[0].text, '');
  assert.equal(DEFAULT_PRONUNCIATION_DICTIONARY.length, 0);
  assert.equal(DEFAULT_BRAND_KITS[0].name, 'Your Brand');

  const serializedTemplates = JSON.stringify(SCRIPT_TEMPLATES_BY_LANGUAGE);
  assert.equal(/yujitechs/i.test(serializedTemplates), false);
  assert.equal(/yujitechs/i.test(JSON.stringify(DEFAULT_BRAND_KITS)), false);
});

test('parseScriptTextToLines trims blank lines and counts words accurately', () => {
  const parsed = parseScriptTextToLines('  Line one  \n\n   \nLine two here\r\n');
  assert.equal(parsed.length, 2);
  assert.equal(countWords(parsed), 5);
});

test('estimateTotalDuration produces a realistic duration for multi-line sample templates', () => {
  const lines = createSampleTemplateLines();
  assert.ok(lines.length >= 4);
  const shortEst = estimateTotalDuration(lines, 'short');
  const mediumEst = estimateTotalDuration(lines, 'medium');
  assert.ok(shortEst >= 14 && shortEst <= 35, `Expected realistic sample length, got ${shortEst}s`);
  assert.ok(mediumEst > shortEst, 'Medium pauses should exceed short pauses');
});

test('buildTimedLineWindows scales accurately to actual audio duration and locates active line', () => {
  const lines = createSampleTemplateLines();
  const windows = buildTimedLineWindows(lines, 'short', 23.0);
  assert.equal(windows.length, lines.length);
  assert.equal(windows[0].startSeconds, 0);
  assert.equal(windows[lines.length - 1].endSeconds, 23.0);
  assert.equal(findActiveLineIndex(windows, 0.2), 0);
  assert.equal(findActiveLineIndex(windows, 22.9), lines.length - 1);
});

test('formatTimecode and formatSrtTime format boundaries cleanly', () => {
  assert.equal(formatTimecode(0), '00:00.0');
  assert.equal(formatTimecode(23.4), '00:23.4');
  assert.equal(formatTimecode(65.2), '01:05.2');
  assert.equal(formatSrtTime(23.456), '00:00:23,456');

  const sample = createSampleTemplateLines();
  const srt = buildSrtCaptions(sample, 'short', 23.0);
  assert.match(srt, /^1\n00:00:00,000 --> /);
  assert.ok(srt.includes(sample[sample.length - 1].text));
});

test('evaluatePacing distinguishes on-target, fast, and slow takes', () => {
  assert.equal(evaluatePacing(23.4, 23).status, 'on-target');
  assert.equal(evaluatePacing(19.0, 23).status, 'fast');
  assert.equal(evaluatePacing(27.5, 23).status, 'slow');
  assert.ok(evaluatePacing(27.5, 23).recommendedSpeed > 1.15);
});

test('WAV parser, peak extraction, and speed resampling work on PCM audio', () => {
  const wav = buildSyntheticWav(24000, 24000); // 1.0s
  const meta = parseWavBuffer(wav);
  assert.ok(meta);
  assert.equal(meta.sampleRate, 24000);
  assert.equal(meta.durationSeconds, 1.0);

  const peaks = extractWaveformPeaks(wav, 24);
  assert.equal(peaks.length, 24);
  assert.ok(peaks.every((p) => p >= 0.06 && p <= 1));

  const faster = createSpeedAdjustedWav(wav, 1.25);
  const fasterMeta = parseWavBuffer(faster);
  assert.ok(fasterMeta);
  assert.ok(Math.abs(fasterMeta.durationSeconds - 0.8) < 0.01);

  assert.equal(
    buildDownloadFilename('Launch Video Take 1', 'wav', 1.1),
    'launch-video-take-1-1.10x.wav'
  );
});

test('stitchWavBuffers merges multiple WAV clips into one seamless WAV with pause gaps', () => {
  const clipA = buildSyntheticWav(12000, 24000); // 0.5s
  const clipB = buildSyntheticWav(24000, 24000); // 1.0s
  const clipC = buildSyntheticWav(12000, 24000); // 0.5s

  const merged = stitchWavBuffers([clipA, clipB, clipC], 0.35);
  const meta = parseWavBuffer(merged);
  assert.ok(meta);
  assert.equal(meta.sampleRate, 24000);
  // 0.5 + 0.35 + 1.0 + 0.35 + 0.5 = 2.7s
  assert.ok(
    Math.abs(meta.durationSeconds - 2.7) < 0.01,
    `Expected ~2.7s, got ${meta.durationSeconds}s`
  );
  const peaks = extractWaveformPeaks(merged, 32);
  assert.equal(peaks.length, 32);
});

test('expanded voice library, video-type presets, templates, and music bed mixer work properly', () => {
  assert.equal(VOICE_OPTIONS.length, 16);
  assert.equal(VOICE_OPTIONS.filter((v) => v.gender === 'Female').length, 8);
  assert.equal(VOICE_OPTIONS.filter((v) => v.gender === 'Male').length, 8);
  assert.ok(DELIVERY_PRESETS.length >= 5);
  assert.ok(SCRIPT_TEMPLATES.length >= 10);
  assert.equal(VIDEO_TYPE_OPTIONS.length, 10);

  for (const vt of VIDEO_TYPE_OPTIONS) {
    assert.ok(getDeliveryPresetsForVideoType('en', vt.id).length >= 1);
    assert.ok(getScriptTemplatesForVideoType('en', vt.id).length >= 1);
    assert.ok(getScriptTemplatesForVideoType('ta', vt.id).length >= 1);
    assert.ok(getScriptTemplatesForVideoType('mix', vt.id).length >= 1);
  }

  assert.equal(getVideoTypeMeta('ad').hasOfferAndDeadline, true);
  assert.equal(getVideoTypeMeta('tutorial').hasOfferAndDeadline, false);
  assert.ok(validateAiWriterInput({ videoType: 'ad', topic: 'Cafe', offer: '' }));
  assert.equal(validateAiWriterInput({ videoType: 'ad', topic: 'Cafe', offer: '20% off' }), null);
  assert.equal(validateAiWriterInput({ videoType: 'tutorial', topic: 'How to brew pour-over', offer: '' }), null);

  const voice = buildSyntheticWav(24000, 24000);
  const unchanged = mixVoiceWithMusicBed(voice, 'none', 0.14);
  assert.equal(unchanged, voice);

  const mixed = mixVoiceWithMusicBed(voice, 'upbeat-reel', 0.18);
  const meta = parseWavBuffer(mixed);
  assert.ok(meta);
  assert.equal(meta.durationSeconds, 1.0);
  assert.notEqual(mixed[100], voice[100]);
});

import { applyPronunciationForSpeech } from './pronunciation';
import {
  computeLinePreviewSignature,
  buildExactSrtCaptions,
  DEFAULT_SETTINGS,
} from './scriptUtils';
import { stitchWavBuffersWithTimings } from './wavUtils';
import {
  trimWavSilence,
  normalizeWavLoudness,
  computeAutoDuckEnvelope,
} from './audioProcessing';
import {
  createUndoRedoState,
  pushUndoState,
  undoState,
  redoState,
} from '../hooks/useUndoRedo';

test('line preview signature detects text, voice, model, style, and emotion changes', () => {
  const line = { id: 'line-a', text: 'Vanakkam Chennai!', emotion: 'auto' as const };
  const baseSig = computeLinePreviewSignature(line, DEFAULT_SETTINGS);
  assert.equal(baseSig, computeLinePreviewSignature({ ...line }, DEFAULT_SETTINGS));
  assert.notEqual(
    baseSig,
    computeLinePreviewSignature({ ...line, text: 'Vanakkam Madurai!' }, DEFAULT_SETTINGS)
  );
  assert.notEqual(
    baseSig,
    computeLinePreviewSignature(line, { ...DEFAULT_SETTINGS, voice: 'Zephyr' })
  );
  assert.notEqual(
    baseSig,
    computeLinePreviewSignature(line, { ...DEFAULT_SETTINGS, model: 'gemini-3.8-flash-tts' })
  );
  assert.notEqual(
    baseSig,
    computeLinePreviewSignature({ ...line, emotion: 'excited' }, DEFAULT_SETTINGS)
  );
});

test('stitchWavBuffersWithTimings produces exact clip durations and SRT timings', () => {
  const clip1 = buildSyntheticWav(12000, 24000); // 0.5s
  const clip2 = buildSyntheticWav(24000, 24000); // 1.0s
  const result = stitchWavBuffersWithTimings([
    { lineId: 'l1', text: 'First line', wavBytes: clip1, pauseAfterSeconds: 0.4 },
    { lineId: 'l2', text: 'Second line', wavBytes: clip2, pauseAfterSeconds: 0 },
  ]);

  assert.equal(result.timings.length, 2);
  assert.equal(result.timings[0].lineId, 'l1');
  assert.ok(Math.abs(result.timings[0].startSeconds - 0) < 0.001);
  assert.ok(Math.abs(result.timings[0].endSeconds - 0.5) < 0.001);
  assert.ok(Math.abs(result.timings[1].startSeconds - 0.9) < 0.001);
  assert.ok(Math.abs(result.timings[1].endSeconds - 1.9) < 0.001);

  const srt = buildExactSrtCaptions(result.timings);
  assert.match(srt, /00:00:00,000 --> 00:00:00,500\nFirst line/);
  assert.match(srt, /00:00:00,900 --> 00:00:01,900\nSecond line/);
});

test('pronunciation dictionary replaces spoken words without altering original captions', () => {
  const dict = [{ id: '1', word: 'YourBrand', spokenAs: 'யுவர் பிராண்ட்' }];
  const original = 'Visit YourBrand today for fresh arrivals!';
  const spoken = applyPronunciationForSpeech(original, dict);
  assert.equal(spoken, 'Visit யுவர் பிராண்ட் today for fresh arrivals!');
  assert.equal(original, 'Visit YourBrand today for fresh arrivals!');
});

test('trimWavSilence removes leading/trailing silence and normalizeWavLoudness boosts quiet clips', () => {
  const sampleRate = 24000;
  const totalSamples = sampleRate * 2; // 2.0s: 0.5s silence, 1.0s quiet tone, 0.5s silence
  const buf = new Uint8Array(44 + totalSamples * 2);
  const view = new DataView(buf.buffer);
  const write = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i += 1) view.setUint8(offset + i, s.charCodeAt(i));
  };
  write(0, 'RIFF');
  view.setUint32(4, 36 + totalSamples * 2, true);
  write(8, 'WAVE');
  write(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  write(36, 'data');
  view.setUint32(40, totalSamples * 2, true);
  for (let i = sampleRate / 2; i < sampleRate * 1.5; i += 1) {
    const val = Math.round(Math.sin((i / sampleRate) * 440 * Math.PI * 2) * 1800);
    view.setInt16(44 + i * 2, val, true);
  }

  const trimmed = trimWavSilence(buf, 0.015, 25);
  const trimMeta = parseWavBuffer(trimmed);
  assert.ok(trimMeta && trimMeta.durationSeconds < 1.2 && trimMeta.durationSeconds > 0.98);

  const normalized = normalizeWavLoudness(trimmed, 0.2, 0.95);
  const normView = new DataView(normalized.buffer, normalized.byteOffset, normalized.byteLength);
  let maxNorm = 0;
  for (let i = 44; i < normalized.length; i += 2) {
    maxNorm = Math.max(maxNorm, Math.abs(normView.getInt16(i, true)));
  }
  assert.ok(maxNorm > 3000, `Expected normalized peak > 3000, got ${maxNorm}`);
});

test('auto-duck envelope reduces gain during active speech', () => {
  const sr = 24000;
  const mono = new Float32Array(sr); // 0.5s silence, 0.5s loud speech
  for (let i = sr / 2; i < sr; i += 1) mono[i] = 0.4;
  const env = computeAutoDuckEnvelope(mono, sr, 0.65);
  assert.ok(env[1000] > 0.95, `Expected full volume during silence, got ${env[1000]}`);
  assert.ok(env[sr - 500] < 0.5, `Expected ducked volume during speech, got ${env[sr - 500]}`);
});

test('undo/redo state transitions handle push, undo, redo cleanly', () => {
  let state = createUndoRedoState('v1');
  state = pushUndoState(state, 'v2');
  state = pushUndoState(state, 'v3');
  assert.equal(state.present, 'v3');
  state = undoState(state);
  assert.equal(state.present, 'v2');
  state = undoState(state);
  assert.equal(state.present, 'v1');
  state = redoState(state);
  assert.equal(state.present, 'v2');
});

import {
  ACCENT_OPTIONS,
  VOICE_SAMPLE_TEXT_BY_LANGUAGE,
  countEnglishSyllables,
  estimateTotalDuration as estimateDurationForLang,
  getDefaultStyleDirection,
  getDeliveryPresetsForLanguage,
  getScriptTemplatesForLanguage,
  isTakeOutdatedForLanguage,
} from './scriptUtils';
import { buildExportFilename } from './audioProcessing';

test('English syllable duration estimator produces realistic English script length', () => {
  assert.ok(countEnglishSyllables('Running a small business without a website?') >= 10);
  const enLines = [
    { id: 'e1', text: 'Running a small business without a website?' },
    { id: 'e2', text: 'We build high-converting websites fast.' },
    { id: 'e3', text: 'Food business? We have you covered.' },
    { id: 'e4', text: 'Fashion store? Built to sell online.' },
    { id: 'e5', text: 'Launching soon? Ready on day one.' },
    { id: 'e6', text: 'Need billing software? That is included too.' },
    { id: 'e7', text: 'Get thirty percent off until January tenth.' },
    { id: 'e8', text: 'Visit YourBrand online to get started.' },
  ];
  const enDur = estimateDurationForLang(enLines, 'short', 'en');
  assert.ok(enDur >= 14 && enDur <= 26, `Expected realistic English duration, got ${enDur}s`);
  const enMed = estimateDurationForLang(enLines, 'medium', 'en');
  assert.ok(enMed > enDur);
});

test('English presets, style directions, templates, and voice samples contain zero Tamil text', () => {
  const tamilRegex = /[\u0B80-\u0BFF]|tamil/i;
  const enPresets = getDeliveryPresetsForLanguage('en');
  assert.ok(enPresets.length >= 4);
  for (const preset of enPresets) {
    assert.equal(tamilRegex.test(preset.direction), false, `Unexpected Tamil in preset ${preset.id}`);
    assert.equal(tamilRegex.test(preset.label), false);
  }
  const enStyle = getDefaultStyleDirection('en', 'en-GB');
  assert.equal(tamilRegex.test(enStyle), false);
  assert.match(enStyle, /British English/i);

  const enTemplates = getScriptTemplatesForLanguage('en');
  assert.ok(enTemplates.length >= 4);
  for (const tpl of enTemplates) {
    for (const line of tpl.lines) {
      assert.equal(/[\u0B80-\u0BFF]/.test(line), false, `Unexpected Tamil char in ${tpl.id}`);
    }
  }
  assert.equal(/[\u0B80-\u0BFF]/.test(VOICE_SAMPLE_TEXT_BY_LANGUAGE.en), false);
  assert.ok(ACCENT_OPTIONS.some((a) => a.id === 'en-IN'));
  assert.ok(ACCENT_OPTIONS.some((a) => a.id === 'en-US'));
  assert.ok(ACCENT_OPTIONS.some((a) => a.id === 'en-GB'));
});

test('signature and isTakeOutdatedForLanguage detect language or accent switches', () => {
  const line = { id: 'l1', text: 'Limited offer this week!', emotion: 'auto' as const };
  const taSig = computeLinePreviewSignature(line, {
    ...DEFAULT_SETTINGS,
    language: 'ta-IN',
    scriptLanguage: 'ta',
  });
  const enSig = computeLinePreviewSignature(line, {
    ...DEFAULT_SETTINGS,
    language: 'en-US',
    scriptLanguage: 'en',
  });
  assert.notEqual(taSig, enSig);

  assert.equal(
    isTakeOutdatedForLanguage(
      { language: 'ta-IN', scriptLanguage: 'ta' },
      { language: 'en-IN', scriptLanguage: 'en' }
    ),
    true
  );
  assert.equal(
    isTakeOutdatedForLanguage(
      { language: 'en-IN', scriptLanguage: 'en' },
      { language: 'en-GB', scriptLanguage: 'en' }
    ),
    true
  );
  assert.equal(
    isTakeOutdatedForLanguage(
      { language: 'en-IN', scriptLanguage: 'en' },
      { language: 'en-IN', scriptLanguage: 'en' }
    ),
    false
  );
});

test('buildExportFilename embeds language tag cleanly', () => {
  assert.equal(
    buildExportFilename('Launch Video', 'wav', undefined, 'en-GB'),
    'launch-video-en-gb.wav'
  );
  assert.equal(
    buildExportFilename('Launch Video', 'mp3', 1.15, 'ta-IN'),
    'launch-video-ta-in-1.15x.mp3'
  );
});

