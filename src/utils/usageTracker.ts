import type { DailyUsageStats } from '../types/studio';

const USAGE_STORAGE_KEY = 'ad-voice-studio:usage:v1';

export function getTodayKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function normalizeUsageForToday(
  raw: Partial<DailyUsageStats> | null | undefined,
  todayKey = getTodayKey()
): DailyUsageStats {
  if (!raw || raw.date !== todayKey) {
    return { date: todayKey, ttsRequests: 0, aiRequests: 0 };
  }
  return {
    date: todayKey,
    ttsRequests: Number.isFinite(raw.ttsRequests) && (raw.ttsRequests ?? 0) >= 0 ? Math.floor(raw.ttsRequests!) : 0,
    aiRequests: Number.isFinite(raw.aiRequests) && (raw.aiRequests ?? 0) >= 0 ? Math.floor(raw.aiRequests!) : 0,
  };
}

export function loadDailyUsage(): DailyUsageStats {
  try {
    const raw = window.localStorage.getItem(USAGE_STORAGE_KEY);
    if (!raw) return normalizeUsageForToday(null);
    return normalizeUsageForToday(JSON.parse(raw) as Partial<DailyUsageStats>);
  } catch {
    return normalizeUsageForToday(null);
  }
}

export function incrementDailyUsage(
  kind: 'tts' | 'ai',
  amount = 1
): DailyUsageStats {
  const current = loadDailyUsage();
  const next: DailyUsageStats = {
    ...current,
    ttsRequests: kind === 'tts' ? current.ttsRequests + amount : current.ttsRequests,
    aiRequests: kind === 'ai' ? current.aiRequests + amount : current.aiRequests,
  };
  try {
    window.localStorage.setItem(USAGE_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}
