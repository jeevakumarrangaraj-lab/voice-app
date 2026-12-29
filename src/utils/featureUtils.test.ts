import assert from 'node:assert/strict';
import test from 'node:test';
import { encodeWavToMp3Blob, mixVoiceWithMusicPcm } from './audioProcessing.ts';
import { buildBackupPayload, validateAndParseBackup } from './backupUtils.ts';
import {
  SAMPLE_BULK_CSV,
  estimateBulkRequests,
  parseBulkCsv,
  renderBulkTemplateScript,
} from './csvBulk.ts';
import { runPreExportChecks } from './preExportCheck.ts';
import { createInitialScriptLines, DEFAULT_SETTINGS } from './scriptUtils.ts';
import {
  buildSectionLineTimings,
  isLongScript,
  splitLinesIntoSections,
} from './sectionUtils.ts';
import { normalizeUsageForToday } from './usageTracker.ts';

function makeTestWav(pcm: Int16Array, sampleRate: number): Uint8Array {
  const dataSize = pcm.length * 2;
  const out = new Uint8Array(44 + dataSize);
  const view = new DataView(out.buffer);
  const ascii = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i += 1) view.setUint8(offset + i, s.charCodeAt(i));
  };
  ascii(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  ascii(8, 'WAVE');
  ascii(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  ascii(36, 'data');
  view.setUint32(40, dataSize, true);
  for (let i = 0; i < pcm.length; i += 1) {
    view.setInt16(44 + i * 2, pcm[i], true);
  }
  return out;
}

test('runPreExportChecks flags empty script as error', () => {
  const issues = runPreExportChecks({
    lines: [{ id: '1', text: '   ' }],
    durationSeconds: 0,
    targetSeconds: 20,
  });
  assert.equal(issues.length, 1);
  assert.equal(issues[0].id, 'empty-script');
  assert.equal(issues[0].severity, 'error');
});

test('runPreExportChecks detects past offer dates, over-target duration, and missing CTA for ads', () => {
  const now = new Date(2026, 11, 28);
  const issues = runPreExportChecks({
    lines: [
      { id: '1', text: 'Special sale at our store!' },
      { id: '2', text: 'Offer ends Jan 10, 2020.' },
    ],
    durationSeconds: 45,
    targetSeconds: 20,
    videoType: 'ad',
    now,
  });
  const ids = issues.map((i) => i.id);
  assert.ok(ids.includes('past-offer-date'), `expected past-offer-date in ${ids.join(',')}`);
  assert.ok(ids.includes('ad-over-target'), `expected ad-over-target in ${ids.join(',')}`);
  assert.ok(ids.includes('missing-cta'), `expected missing-cta in ${ids.join(',')}`);
});

test('runPreExportChecks skips missing-cta and ad-too-long warnings for non-ad video types', () => {
  const issues = runPreExportChecks({
    lines: [
      { id: '1', text: 'Today we will walk through how solar panels generate electricity.' },
      { id: '2', text: 'First, sunlight hits the photovoltaic cells on the roof.' },
    ],
    durationSeconds: 180,
    targetSeconds: 180,
    videoType: 'tutorial',
  });
  assert.equal(issues.length, 0);
});

test('runPreExportChecks passes clean ad with future date, good length, and Tamil/English CTA', () => {
  const now = new Date(2026, 0, 1);
  const issues = runPreExportChecks({
    lines: [
      { id: '1', text: 'Flat 30% off cakes until Jan 20, 2026.' },
      { id: '2', text: 'DM us today to order!' },
    ],
    durationSeconds: 18,
    targetSeconds: 20,
    videoType: 'ad',
    now,
  });
  assert.equal(issues.length, 0);
});

test('parseBulkCsv handles quoted commas, headers, and blank lines', () => {
  const csv = `Business Name,Offer,Deadline,CTA\n\n"A, B & C Bakery","20% off, plus free delivery",2027-01-31,DM CAKE\nNova Tech,Free trial,,Comment DEMO`;
  const rows = parseBulkCsv(csv);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].businessName, 'A, B & C Bakery');
  assert.equal(rows[0].offer, '20% off, plus free delivery');
  assert.equal(rows[0].deadline, '2027-01-31');
  assert.equal(rows[0].cta, 'DM CAKE');
  assert.equal(rows[1].businessName, 'Nova Tech');
  assert.equal(rows[1].deadline, undefined);

  const sampleRows = parseBulkCsv(SAMPLE_BULK_CSV);
  assert.equal(sampleRows.length, 3);
});

test('estimateBulkRequests calculates TTS and optional AI script counts', () => {
  assert.deepEqual(estimateBulkRequests(5, false), {
    aiRequests: 0,
    ttsRequests: 5,
    totalRequests: 5,
  });
  assert.deepEqual(estimateBulkRequests(5, true), {
    aiRequests: 5,
    ttsRequests: 5,
    totalRequests: 10,
  });
});

test('renderBulkTemplateScript fills placeholders with sensible fallbacks', () => {
  const rendered = renderBulkTemplateScript('{{business}} — {{offer}} until {{deadline}}. {{cta}}', {
    id: 'r1',
    businessName: 'Aura Silks',
    offer: '30% off',
    status: 'pending',
  });
  assert.equal(rendered, 'Aura Silks — 30% off until a limited time. DM us today');
});

test('backup roundtrip preserves projects and brand kits cleanly', () => {
  const payload = buildBackupPayload({
    projects: [
      {
        id: 'p1',
        name: 'Launch Ad',
        updatedAt: '2026-01-01T00:00:00.000Z',
        scriptLanguage: 'en',
        lines: createInitialScriptLines(),
        settings: { ...DEFAULT_SETTINGS },
        dictionary: [],
        brandKitId: 'k1',
      },
    ],
    brandKits: [
      {
        id: 'k1',
        name: 'Aura',
        voice: 'Kore',
        styleDirection: 'Crisp',
        dictionary: [{ id: 'd1', word: 'Aura', spokenAs: 'Aw-ra' }],
      },
    ],
    favourites: ['Kore', 'Puck'],
  });
  const parsed = validateAndParseBackup(JSON.stringify(payload));
  assert.equal(parsed.projects.length, 1);
  assert.equal(parsed.projects[0].name, 'Launch Ad');
  assert.equal(parsed.brandKits.length, 1);
  assert.equal(parsed.brandKits[0].voice, 'Kore');
  assert.equal(parsed.brandKits[0].dictionary.length, 1);
  assert.deepEqual(parsed.favourites, ['Kore', 'Puck']);

  assert.throws(() => validateAndParseBackup('{not json'), /not valid JSON/i);
  assert.throws(() => validateAndParseBackup('{"projects":[]}'), /brandKits/i);
});

test('normalizeUsageForToday resets counts when date changes and clamps negatives', () => {
  assert.deepEqual(
    normalizeUsageForToday({ date: '2026-01-01', ttsRequests: 12, aiRequests: 4 }, '2026-01-02'),
    { date: '2026-01-02', ttsRequests: 0, aiRequests: 0 }
  );
  assert.deepEqual(
    normalizeUsageForToday({ date: '2026-01-02', ttsRequests: -3, aiRequests: 2.9 }, '2026-01-02'),
    { date: '2026-01-02', ttsRequests: 0, aiRequests: 2 }
  );
});

test('splitLinesIntoSections chunks long scripts without breaking lines and builds cumulative timings', () => {
  const longLines = Array.from({ length: 14 }, (_, idx) => ({
    id: `l-${idx + 1}`,
    text: `Section narration sentence number ${idx + 1} describing the full workflow clearly.`,
  }));

  assert.equal(isLongScript(longLines), true);
  assert.equal(isLongScript(longLines.slice(0, 3)), false);

  const sections = splitLinesIntoSections(longLines, {
    maxCharsPerSection: 280,
    maxLinesPerSection: 5,
    scriptLanguage: 'en',
  });
  assert.ok(sections.length >= 3, `expected at least 3 sections, got ${sections.length}`);
  assert.equal(sections[0].lines[0].id, 'l-1');
  const totalLinesRecovered = sections.reduce((sum, s) => sum + s.lines.length, 0);
  assert.equal(totalLinesRecovered, 14);

  const timings = buildSectionLineTimings({
    lines: sections[0].lines,
    sectionDurationSeconds: 4,
    offsetSeconds: 0,
    pauseStyle: 'short',
    scriptLanguage: 'en',
  });
  assert.equal(timings[0].startSeconds, 0);
  assert.equal(timings[timings.length - 1].endSeconds, 4);
});

test('mixVoiceWithMusicPcm ducks custom music under active voice speech and encodeWavToMp3Blob outputs audio/mpeg', async () => {
  const sampleRate = 24000;
  // 1s voice WAV: first 0.5s silent, next 0.5s speech tone
  const pcm = new Int16Array(sampleRate);
  for (let i = Math.floor(sampleRate * 0.5); i < sampleRate; i += 1) {
    pcm[i] = Math.round(Math.sin((2 * Math.PI * 220 * i) / sampleRate) * 0.35 * 32767);
  }
  const voiceWavBytes = makeTestWav(pcm, sampleRate);

  const musicSamples = new Float32Array(sampleRate);
  musicSamples.fill(0.5);

  const mixedBytes = mixVoiceWithMusicPcm({
    voiceWavBytes,
    musicBed: 'custom',
    musicVolume: 0.4,
    customMusicSamples: musicSamples,
    customMusicSampleRate: sampleRate,
    autoDuck: true,
    duckStrength: 0.75,
  });

  const view = new DataView(mixedBytes.buffer, mixedBytes.byteOffset, mixedBytes.byteLength);
  let silentAvg = 0;
  for (let i = 2000; i < 4000; i += 1) {
    silentAvg += view.getInt16(44 + i * 2, true) / 32768;
  }
  silentAvg /= 2000;

  let speechMeanOffset = 0;
  for (let i = 16000; i < 20000; i += 1) {
    speechMeanOffset += view.getInt16(44 + i * 2, true) / 32768;
  }
  speechMeanOffset /= 4000;

  assert.ok(silentAvg > 0.16, `expected unducked custom music ~0.20 during silence, got ${silentAvg}`);
  assert.ok(
    speechMeanOffset < silentAvg * 0.5,
    `expected ducked custom music offset < half of silent (${silentAvg}), got ${speechMeanOffset}`
  );

  const mp3Blob = encodeWavToMp3Blob(mixedBytes, 128);
  assert.equal(mp3Blob.type, 'audio/mpeg');
  assert.ok(mp3Blob.size > 1000, `expected non-empty MP3 output, got ${mp3Blob.size} bytes`);
  const mp3Head = new Uint8Array(await mp3Blob.slice(0, 2).arrayBuffer());
  assert.equal(mp3Head[0], 0xff);
  assert.ok((mp3Head[1] & 0xe0) === 0xe0, 'expected valid MP3 frame sync header');
});
