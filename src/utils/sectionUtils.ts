import type {
  LineTiming,
  PauseStyle,
  ScriptLanguage,
  ScriptLine,
  ScriptSection,
} from '../types/studio';
import { buildTimedLineWindows, estimateTotalDuration } from './scriptUtils';

export interface SplitSectionsOptions {
  maxCharsPerSection?: number;
  maxLinesPerSection?: number;
  pauseStyle?: PauseStyle;
  scriptLanguage?: ScriptLanguage;
}

/**
 * Splits a multi-line script into balanced sections without ever cutting inside a line.
 * Each section stays compact enough for reliable single-request TTS generation on long scripts.
 */
function expandLongLine(line: ScriptLine, maxChars: number): ScriptLine[] {
  const trimmed = line.text.trim();
  if (trimmed.length <= maxChars && !trimmed.includes('\n')) return [line];

  const byNewline = trimmed
    .split(/\n+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const pieces: string[] = [];
  for (const part of byNewline) {
    if (part.length <= maxChars) {
      pieces.push(part);
      continue;
    }
    const sentences = part
      .split(/(?<=[.!?।|])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
    for (const s of sentences) {
      pieces.push(s);
    }
  }

  if (pieces.length <= 1) return [line];
  return pieces.map((text, idx) => ({
    ...line,
    id: idx === 0 ? line.id : `${line.id}-part-${idx + 1}`,
    text,
  }));
}

export function splitLinesIntoSections(
  lines: ScriptLine[],
  options: SplitSectionsOptions = {}
): ScriptSection[] {
  const maxChars = Math.max(120, options.maxCharsPerSection ?? 520);
  const maxLines = Math.max(2, options.maxLinesPerSection ?? 6);
  const pauseStyle = options.pauseStyle ?? 'short';
  const scriptLanguage = options.scriptLanguage ?? 'mix';

  const nonEmpty = lines
    .filter((l) => l.text.trim().length > 0)
    .flatMap((l) => expandLongLine(l, maxChars));
  if (nonEmpty.length === 0) return [];

  const buckets: ScriptLine[][] = [];
  let current: ScriptLine[] = [];
  let currentChars = 0;

  for (const line of nonEmpty) {
    const trimmed = line.text.trim();
    const addedChars = trimmed.length + (current.length > 0 ? 1 : 0);
    const exceedsChars = current.length > 0 && currentChars + addedChars > maxChars;
    const exceedsCount = current.length >= maxLines;

    if (exceedsChars || exceedsCount) {
      buckets.push(current);
      current = [line];
      currentChars = trimmed.length;
    } else {
      current.push(line);
      currentChars += addedChars;
    }
  }
  if (current.length > 0) {
    buckets.push(current);
  }

  return buckets.map((secLines, idx) => {
    const text = secLines.map((l) => l.text.trim()).join('\n');
    const charCount = text.length;
    const estimatedSeconds = estimateTotalDuration(secLines, pauseStyle, scriptLanguage);
    return {
      id: `sec-${idx + 1}-${secLines[0]?.id || idx}`,
      index: idx,
      title: `Section ${idx + 1}`,
      lines: secLines,
      text,
      charCount,
      estimatedSeconds,
    };
  });
}

/**
 * Converts a generated section's WAV duration into sequential LineTiming records
 * anchored at offsetSeconds inside the full combined video voiceover.
 */
export function buildSectionLineTimings(params: {
  lines: ScriptLine[];
  sectionDurationSeconds: number;
  offsetSeconds: number;
  pauseStyle: PauseStyle;
  scriptLanguage?: ScriptLanguage;
}): LineTiming[] {
  const { lines, sectionDurationSeconds, offsetSeconds, pauseStyle, scriptLanguage } = params;
  const windows = buildTimedLineWindows(
    lines,
    pauseStyle,
    Math.max(0.1, sectionDurationSeconds),
    scriptLanguage
  );
  return windows.map((w) => ({
    lineId: w.id,
    text: w.text,
    startSeconds: offsetSeconds + w.startSeconds,
    endSeconds: offsetSeconds + w.endSeconds,
    durationSeconds: w.durationSeconds,
  }));
}

export function isLongScript(lines: ScriptLine[], targetSeconds?: number): boolean {
  const nonEmpty = lines.filter((l) => l.text.trim().length > 0);
  const totalChars = nonEmpty.reduce((sum, l) => sum + l.text.trim().length, 0);
  return nonEmpty.length > 8 || totalChars > 520 || (targetSeconds ?? 0) > 60;
}
