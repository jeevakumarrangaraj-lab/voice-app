import assert from 'node:assert/strict';
import test from 'node:test';
import { mixVoiceWithMusicPcm } from './audioProcessing.ts';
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
import { EXPORT_DIMENSIONS } from './videoExport.ts';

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

test('backup roundtrip preserves projects and brand kits and strips unsafe logo URLs', () => {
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
        logoDataUrl: 'javascript:alert(1)',
        primaryColor: '#b91c1c',
        backgroundColor: '#111827',
        textColor: '#ffffff',
        voice: 'Kore',
        styleDirection: 'Crisp',
        dictionary: [],
        captionStyle: 'bold-box',
      },
    ],
    favourites: ['Kore', 'Puck'],
  });
  const parsed = validateAndParseBackup(JSON.stringify(payload));
  assert.equal(parsed.projects.length, 1);
  assert.equal(parsed.projects[0].name, 'Launch Ad');
  assert.equal(parsed.brandKits.length, 1);
  assert.equal(parsed.brandKits[0].logoDataUrl, null);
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

test('EXPORT_DIMENSIONS provides 9:16, 16:9, 4:5, and 1:1 presets', () => {
  assert.equal(EXPORT_DIMENSIONS['9:16'].width, 1080);
  assert.equal(EXPORT_DIMENSIONS['9:16'].height, 1920);
  assert.equal(EXPORT_DIMENSIONS['16:9'].width, 1920);
  assert.equal(EXPORT_DIMENSIONS['16:9'].height, 1080);
  assert.equal(EXPORT_DIMENSIONS['4:5'].width, 1080);
  assert.equal(EXPORT_DIMENSIONS['4:5'].height, 1350);
  assert.equal(EXPORT_DIMENSIONS['1:1'].width, 1080);
  assert.equal(EXPORT_DIMENSIONS['1:1'].height, 1080);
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

test('mixVoiceWithMusicPcm preserves and ducks original video audio during active voice speech', () => {
  const sampleRate = 8000;
  // 1s voice WAV: first 0.5s silent (0 amplitude), next 0.5s speech tone (0.35 amplitude)
  const pcm = new Int16Array(sampleRate);
  for (let i = Math.floor(sampleRate * 0.5); i < sampleRate; i += 1) {
    pcm[i] = Math.round(Math.sin((2 * Math.PI * 220 * i) / sampleRate) * 0.35 * 32767);
  }
  const voiceWavBytes = makeTestWav(pcm, sampleRate);

  // Constant original video background tone (0.5 amplitude)
  const videoSamples = new Float32Array(sampleRate);
  for (let i = 0; i < sampleRate; i += 1) {
    videoSamples[i] = 0.5;
  }

  const mixedBytes = mixVoiceWithMusicPcm({
    voiceWavBytes,
    musicBed: 'none',
    musicVolume: 0,
    autoDuck: true,
    duckStrength: 0.75,
    videoAudioSamples: videoSamples,
    videoAudioSampleRate: sampleRate,
    keepVideoAudio: true,
    videoAudioVolume: 0.6,
    duckVideoAudio: true,
  });

  // Read silent part (frame 1000..1500): pure unducked video level ~ 0.5 * 0.6 = 0.30
  const view = new DataView(mixedBytes.buffer, mixedBytes.byteOffset, mixedBytes.byteLength);
  let silentAvg = 0;
  for (let i = 1000; i < 1500; i += 1) {
    silentAvg += view.getInt16(44 + i * 2, true) / 32768;
  }
  silentAvg /= 500;

  // Read active speech part (frame 6500..7500): mean value reflects ducked video DC offset (~ 0.30 * 0.25 = 0.075)
  let speechMeanOffset = 0;
  for (let i = 6500; i < 7500; i += 1) {
    speechMeanOffset += view.getInt16(44 + i * 2, true) / 32768;
  }
  speechMeanOffset /= 1000;

  assert.ok(silentAvg > 0.24, `expected unducked video audio ~0.30 during silence, got ${silentAvg}`);
  assert.ok(
    speechMeanOffset < silentAvg * 0.5,
    `expected ducked video offset < half of silent (${silentAvg}), got ${speechMeanOffset}`
  );
});
