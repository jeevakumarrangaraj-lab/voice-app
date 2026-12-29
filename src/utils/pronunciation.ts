import type { PronunciationEntry } from '../types/studio';

export const DEFAULT_PRONUNCIATION_DICTIONARY: PronunciationEntry[] = [];

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Replaces words in the spoken TTS prompt using the pronunciation dictionary.
 * Captions, SRT exports, and the displayed script always keep the original spelling.
 */
export function applyPronunciationForSpeech(
  text: string,
  dictionary: PronunciationEntry[]
): string {
  if (!text || dictionary.length === 0) return text;
  let output = text;
  // Sort longest words first so partial prefixes don't shadow longer entries
  const sorted = [...dictionary]
    .filter((entry) => entry.word.trim().length > 0 && entry.spokenAs.trim().length > 0)
    .sort((a, b) => b.word.trim().length - a.word.trim().length);

  for (const entry of sorted) {
    const word = entry.word.trim();
    const spoken = entry.spokenAs.trim();
    const escaped = escapeRegExp(word);
    // Match whole word for ASCII entries, plain case-insensitive substring for Tamil/mixed entries
    const isAsciiWord = /^[A-Za-z0-9_-]+$/.test(word);
    const regex = isAsciiWord
      ? new RegExp(`(?<![A-Za-z0-9])${escaped}(?![A-Za-z0-9])`, 'gi')
      : new RegExp(escaped, 'gi');
    output = output.replace(regex, spoken);
  }
  return output;
}
