import type { PreExportIssue, ScriptLine, VideoType } from '../types/studio';

const MONTHS: Record<string, number> = {
  jan: 0, january: 0,
  feb: 1, february: 1,
  mar: 2, march: 2,
  apr: 3, april: 3,
  may: 4,
  jun: 5, june: 5,
  jul: 6, july: 6,
  aug: 7, august: 7,
  sep: 8, sept: 8, september: 8,
  oct: 9, october: 9,
  nov: 10, november: 10,
  dec: 11, december: 11,
};

const CTA_PATTERNS = [
  /\b(comment|dm|message|call|click|tap|visit|book|order|shop|sign up|signup|register|download|whatsapp|link in bio|grab|claim|try|start|swipe|follow|share|subscribe)\b/i,
  /(கமெண்ட்|comment-?னு|கருத்து|தொடர்பு|அழைக்க|செய்தி|ஆர்டர்|விவரங்களுக்கு|முன்பதிவு|வாங்க|கிளிக்|டவுன்லோட்|இணையதளம்|பின்தொடர்|சப்ஸ்கிரைப்)/i,
];

function extractOfferDates(text: string, referenceNow: Date): Date[] {
  const dates: Date[] = [];
  const currentYear = referenceNow.getFullYear();

  // ISO dates like 2026-01-10 or 2026/01/10
  for (const m of text.matchAll(/\b(20\d{2})[-/](\d{1,2})[-/](\d{1,2})\b/g)) {
    const year = Number(m[1]);
    const month = Number(m[2]) - 1;
    const day = Number(m[3]);
    if (month >= 0 && month <= 11 && day >= 1 && day <= 31) {
      dates.push(new Date(year, month, day, 23, 59, 59));
    }
  }

  // Month name + day like "January 10", "Jan 10", "Jan 10th", "Jan 10, 2026"
  const monthRegex =
    /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2})(?:st|nd|rd|th)?(?:\s*,?\s*(20\d{2}))?\b/gi;
  for (const m of text.matchAll(monthRegex)) {
    const monthIdx = MONTHS[m[1].toLowerCase()];
    const day = Number(m[2]);
    const explicitYear = m[3] ? Number(m[3]) : null;
    if (monthIdx !== undefined && day >= 1 && day <= 31) {
      const year = explicitYear ?? currentYear;
      dates.push(new Date(year, monthIdx, day, 23, 59, 59));
    }
  }

  // Day + Month name like "10 Jan", "10th January 2026"
  const dayMonthRegex =
    /\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)(?:\s*,?\s*(20\d{2}))?\b/gi;
  for (const m of text.matchAll(dayMonthRegex)) {
    const day = Number(m[1]);
    const monthIdx = MONTHS[m[2].toLowerCase()];
    const explicitYear = m[3] ? Number(m[3]) : null;
    if (monthIdx !== undefined && day >= 1 && day <= 31) {
      const year = explicitYear ?? currentYear;
      dates.push(new Date(year, monthIdx, day, 23, 59, 59));
    }
  }

  return dates;
}

/**
 * Runs a pre-export QA check on the active script & take duration.
 */
export function runPreExportChecks(params: {
  lines: ScriptLine[];
  durationSeconds: number;
  targetSeconds: number;
  videoType?: VideoType;
  now?: Date;
}): PreExportIssue[] {
  const now = params.now ?? new Date();
  const videoType = params.videoType ?? 'ad';
  const issues: PreExportIssue[] = [];
  const activeLines = params.lines.map((l) => l.text.trim()).filter(Boolean);
  const fullText = activeLines.join('\n');

  if (activeLines.length === 0) {
    issues.push({
      id: 'empty-script',
      severity: 'error',
      title: 'Empty script',
      detail: 'Add at least one script line before exporting.',
    });
    return issues;
  }

  // 1. Check dates that may already have passed
  const foundDates = extractOfferDates(fullText, now);
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
  const pastDate = foundDates.find((d) => d.getTime() < startOfToday.getTime());
  if (pastDate) {
    const formatted = pastDate.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
    issues.push({
      id: 'past-offer-date',
      severity: 'warning',
      title: `Date in script may have passed (${formatted})`,
      detail: 'Double-check your mentioned date or deadline before publishing this video.',
    });
  }

  // 2. Check pacing vs target length (and short-form sweet spot only for short/ad videos)
  const dur = params.durationSeconds;
  const isShortForm = videoType === 'ad' || videoType === 'short';
  if (isShortForm && dur > 90) {
    issues.push({
      id: 'ad-too-long',
      severity: 'warning',
      title: `Short-form script is long (${dur.toFixed(1)}s)`,
      detail: 'Short-form feeds perform best under 60s. Consider tightening lines or switching to a longer video type.',
    });
  } else if (params.targetSeconds > 0 && dur > params.targetSeconds + Math.max(6, params.targetSeconds * 0.25)) {
    issues.push({
      id: 'ad-over-target',
      severity: 'warning',
      title: `Over target length (${dur.toFixed(1)}s vs ${params.targetSeconds}s)`,
      detail: 'Try trimming pauses, removing extra words, or adjusting playback speed.',
    });
  }

  // 3. Check for a call-to-action on promotional Ads
  if (videoType === 'ad') {
    const hasCta = CTA_PATTERNS.some((re) => re.test(fullText));
    if (!hasCta) {
      issues.push({
        id: 'missing-cta',
        severity: 'warning',
        title: 'Missing call-to-action',
        detail: 'Add a clear closing action such as "Visit our site", "Message us", or "Book now".',
      });
    }
  }

  return issues;
}
