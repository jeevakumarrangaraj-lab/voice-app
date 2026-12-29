import { useState } from 'react';
import { Check, Copy, Hash, Loader2 } from 'lucide-react';
import type { InstagramCaptionResult, ScriptLanguage, VideoType } from '../types/studio';
import { apiFetch } from '../utils/authClient';
import { getScriptLanguageLabel } from '../utils/scriptUtils';
import { BottomSheet } from './BottomSheet';

interface InstagramCaptionModalProps {
  open: boolean;
  scriptText: string;
  brandName: string;
  scriptLanguage: ScriptLanguage;
  videoType?: VideoType;
  customVideoType?: string;
  onClose: () => void;
  onRecordAiUsage?: () => void;
}

export function InstagramCaptionModal({
  open,
  scriptText,
  brandName,
  scriptLanguage,
  videoType,
  customVideoType,
  onClose,
  onRecordAiUsage,
}: InstagramCaptionModalProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<InstagramCaptionResult | null>(null);
  const [copied, setCopied] = useState(false);

  const langLabel = getScriptLanguageLabel(scriptLanguage);

  const handleGenerate = async () => {
    if (!scriptText.trim()) {
      setError('Add script lines first.');
      return;
    }
    setLoading(true);
    setError(null);
    setCopied(false);
    try {
      const res = await apiFetch('/api/ai/captions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          script: scriptText,
          brandName,
          scriptLanguage,
          videoType,
          customVideoType,
        }),
      });
      onRecordAiUsage?.();
      const data = (await res.json()) as InstagramCaptionResult & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Could not generate caption.');
      }
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Request failed.');
    } finally {
      setLoading(false);
    }
  };

  const fullText = result
    ? [
        result.shortHook,
        '',
        result.caption,
        '',
        result.cta,
        '',
        result.hashtags.join(' '),
      ]
        .join('\n')
        .trim()
    : '';

  const handleCopy = async () => {
    if (!fullText) return;
    try {
      await navigator.clipboard.writeText(fullText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback ignored
    }
  };

  return (
    <BottomSheet open={open} title="Caption & Hashtags" onClose={onClose}>
      <div className="flex flex-col gap-3">
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          Creates a ready-to-post {langLabel} description, hook, and hashtags from your script.
        </p>

        <button
          type="button"
          onClick={() => void handleGenerate()}
          disabled={loading || !scriptText.trim()}
          className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#b91c1c] px-4 py-2 text-sm font-semibold text-white hover:bg-[#991b1b] disabled:opacity-50 cursor-pointer"
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Generating caption…
            </>
          ) : (
            <>
              <Hash className="h-4 w-4" aria-hidden="true" />
              {result ? 'Regenerate Caption' : 'Generate Caption & Hashtags'}
            </>
          )}
        </button>

        {error && (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-950/40 dark:text-red-300">
            {error}
          </p>
        )}

        {result && (
          <div className="flex flex-col gap-3 rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 dark:border-zinc-700 dark:bg-zinc-800/60">
            <textarea
              value={fullText}
              readOnly
              rows={9}
              aria-label="Generated caption and hashtags"
              className="font-tamil w-full rounded-lg border border-zinc-200 bg-white p-3 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-zinc-300 bg-white px-4 py-2 text-xs font-semibold text-zinc-900 hover:border-[#b91c1c] dark:border-zinc-600 dark:bg-zinc-900 dark:text-zinc-100 cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                  Copied Caption
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" aria-hidden="true" />
                  Copy Caption &amp; Hashtags
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </BottomSheet>
  );
}
