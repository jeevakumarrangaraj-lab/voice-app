import { useEffect, useState } from 'react';
import { Loader2, Sparkles } from 'lucide-react';
import type { AiScriptOption, ScriptLanguage, VideoType } from '../types/studio';
import { apiFetch } from '../utils/authClient';
import { getScriptLanguageLabel } from '../utils/scriptUtils';
import {
  getVideoTypeLabel,
  getVideoTypeMeta,
  validateAiWriterInput,
} from '../utils/videoTypeConfig';
import { BottomSheet } from './BottomSheet';

interface AiScriptWriterModalProps {
  open: boolean;
  defaultTargetSeconds: number;
  scriptLanguage: ScriptLanguage;
  language: string;
  videoType: VideoType;
  customVideoType?: string;
  onClose: () => void;
  onUseScript: (option: AiScriptOption) => void;
  onRecordAiUsage?: () => void;
}

export function AiScriptWriterModal({
  open,
  defaultTargetSeconds,
  scriptLanguage,
  language,
  videoType,
  customVideoType,
  onClose,
  onUseScript,
  onRecordAiUsage,
}: AiScriptWriterModalProps) {
  const [topic, setTopic] = useState('');
  const [offer, setOffer] = useState('');
  const [deadline, setDeadline] = useState('');
  const [details, setDetails] = useState('');
  const [cta, setCta] = useState('');
  const [customTypeLabel, setCustomTypeLabel] = useState(customVideoType || '');
  const [targetSeconds, setTargetSeconds] = useState(defaultTargetSeconds || 25);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<AiScriptOption[]>([]);

  const typeMeta = getVideoTypeMeta(videoType);
  const langLabel = getScriptLanguageLabel(scriptLanguage);
  const videoTypeLabel = getVideoTypeLabel(videoType, customTypeLabel || customVideoType);

  useEffect(() => {
    if (open) {
      setTargetSeconds(defaultTargetSeconds || typeMeta.defaultTargetSeconds);
      if (customVideoType !== undefined) {
        setCustomTypeLabel(customVideoType);
      }
      setError(null);
    }
  }, [open, videoType, customVideoType, defaultTargetSeconds, typeMeta.defaultTargetSeconds]);

  const getFieldValue = (key: string): string => {
    if (key === 'topic') return topic;
    if (key === 'offer') return offer;
    if (key === 'deadline') return deadline;
    if (key === 'details') return details;
    if (key === 'cta') return cta;
    if (key === 'customTypeLabel') return customTypeLabel;
    return '';
  };

  const setFieldValue = (key: string, val: string) => {
    if (key === 'topic') setTopic(val);
    else if (key === 'offer') setOffer(val);
    else if (key === 'deadline') setDeadline(val);
    else if (key === 'details') setDetails(val);
    else if (key === 'cta') setCta(val);
    else if (key === 'customTypeLabel') setCustomTypeLabel(val);
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationError = validateAiWriterInput({ videoType, topic, offer });
    if (validationError) {
      setError(validationError);
      return;
    }

    setLoading(true);
    setError(null);
    setResults([]);
    try {
      const res = await apiFetch('/api/ai/scripts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          videoType,
          customVideoType: videoType === 'custom' ? customTypeLabel.trim() : undefined,
          topic: topic.trim(),
          businessType: topic.trim(),
          offer: videoType === 'ad' ? offer.trim() : '',
          deadline: videoType === 'ad' ? deadline.trim() : '',
          details: details.trim(),
          cta: cta.trim(),
          targetSeconds,
          scriptLanguage,
          language,
        }),
      });
      onRecordAiUsage?.();
      const data = (await res.json()) as {
        error?: string;
        scripts?: AiScriptOption[];
      };
      if (!res.ok || !data.scripts?.length) {
        throw new Error(data.error || 'Could not write scripts right now.');
      }
      setResults(data.scripts);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Request failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <BottomSheet open={open} title="AI Script Writer" onClose={onClose}>
      <form onSubmit={(e) => void handleGenerate(e)} className="flex flex-col gap-3">
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          Writing <span className="font-semibold text-zinc-800 dark:text-zinc-200">{videoTypeLabel}</span> scripts in{' '}
          <span className="font-semibold text-zinc-800 dark:text-zinc-200">{langLabel}</span>.
        </p>

        {typeMeta.aiFields.map((field) => {
          const val = getFieldValue(field.key);
          const label = field.label[scriptLanguage] || field.label.en;
          const placeholder = field.placeholder[scriptLanguage] || field.placeholder.en;

          return (
            <label
              key={`${videoType}-${field.key}`}
              className="flex flex-col gap-1 text-xs font-medium text-zinc-700 dark:text-zinc-300"
            >
              <span>
                {label}
                {field.required ? ' *' : ''}
              </span>
              <input
                type="text"
                value={val}
                onChange={(e) => setFieldValue(field.key, e.target.value)}
                placeholder={placeholder}
                required={field.required}
                className="font-tamil min-h-[44px] rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </label>
          );
        })}

        <label className="flex flex-col gap-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
          <span>Target length (seconds)</span>
          <input
            type="number"
            min={10}
            max={1800}
            value={targetSeconds}
            onChange={(e) => setTargetSeconds(Number(e.target.value) || typeMeta.defaultTargetSeconds)}
            className="min-h-[44px] rounded-lg border border-zinc-200 bg-zinc-50 px-3 font-mono text-sm text-zinc-900 tabular-nums dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
          />
        </label>

        {error && (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-950/40 dark:text-red-300">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="mt-1 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#b91c1c] px-4 py-2 text-sm font-semibold text-white hover:bg-[#991b1b] disabled:opacity-55 cursor-pointer"
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Writing 3 {langLabel} scripts…
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              Generate 3 Scripts
            </>
          )}
        </button>
      </form>

      {results.length > 0 && (
        <div className="mt-5 flex flex-col gap-3">
          {results.map((option, idx) => (
            <div
              key={`${option.title}-${idx}`}
              className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 dark:border-zinc-700 dark:bg-zinc-800/60"
            >
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  {option.title}
                </h3>
                <span className="font-mono text-[11px] text-zinc-500 tabular-nums">
                  ~{option.estimatedSeconds}s
                </span>
              </div>
              <ul className="font-tamil space-y-1 text-xs text-zinc-700 dark:text-zinc-300">
                {option.lines.map((line, lIdx) => (
                  <li key={lIdx}>{line}</li>
                ))}
              </ul>
              <button
                type="button"
                onClick={() => {
                  onUseScript(option);
                  onClose();
                }}
                className="mt-3 min-h-[40px] w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-900 hover:border-[#b91c1c] hover:text-[#b91c1c] dark:border-zinc-600 dark:bg-zinc-900 dark:text-zinc-100 cursor-pointer"
              >
                Use This Script
              </button>
            </div>
          ))}
        </div>
      )}
    </BottomSheet>
  );
}
