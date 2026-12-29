import { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  Play,
  Upload,
} from 'lucide-react';
import type {
  AiScriptOption,
  BulkCsvRow,
  StudioSettings,
  VoiceName,
} from '../types/studio';
import { buildExportFilename } from '../utils/audioProcessing';
import { apiFetch } from '../utils/authClient';
import {
  SAMPLE_BULK_CSV,
  estimateBulkRequests,
  parseBulkCsv,
  renderBulkTemplateScript,
} from '../utils/csvBulk';
import { triggerDownload } from '../utils/studioStorage';
import { base64ToUint8Array, parseWavBuffer, uint8ArrayToBase64 } from '../utils/wavUtils';
import { BottomSheet } from './BottomSheet';

interface BulkCsvModalProps {
  open: boolean;
  settings: StudioSettings;
  callTtsApi: (params: {
    script: string;
    voice: VoiceName;
    isSingleLine: boolean;
  }) => Promise<Uint8Array>;
  onRecordAiUsage: () => void;
  onClose: () => void;
}

const DEFAULT_BULK_TEMPLATE = `Special offer at {{business}}!
{{offer}}.
Valid until {{deadline}}.
{{cta}}!`;

export function BulkCsvModal({
  open,
  settings,
  callTtsApi,
  onRecordAiUsage,
  onClose,
}: BulkCsvModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [rows, setRows] = useState<BulkCsvRow[]>([]);
  const [useAiCopy, setUseAiCopy] = useState(false);
  const [templateText, setTemplateText] = useState(DEFAULT_BULK_TEMPLATE);
  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [progressNote, setProgressNote] = useState<string | null>(null);

  const estimate = estimateBulkRequests(rows.length, useAiCopy);

  const handleLoadCsvFile = (file: File) => {
    setError(null);
    if (file.size > 1024 * 1024) {
      setError('CSV file must be under 1 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const parsed = parseBulkCsv(text, 50);
      if (parsed.length === 0) {
        setError('No valid business rows found. Expected columns: business, offer, deadline, cta.');
      } else {
        setRows(parsed);
      }
    };
    reader.readAsText(file);
  };

  const handleLoadSample = () => {
    setError(null);
    setRows(parseBulkCsv(SAMPLE_BULK_CSV, 50));
  };

  const handleRunBatch = async () => {
    if (rows.length === 0) return;
    setIsRunning(true);
    setError(null);
    try {
      for (let i = 0; i < rows.length; i += 1) {
        const row = rows[i];
        setProgressNote(`Processing ${i + 1} of ${rows.length}: ${row.businessName}`);
        setRows((prev) =>
          prev.map((r) => (r.id === row.id ? { ...r, status: 'generating', error: undefined } : r))
        );
        try {
          let scriptText = renderBulkTemplateScript(templateText, row);
          if (useAiCopy) {
            const aiRes = await apiFetch('/api/ai/scripts', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                businessType: row.businessName,
                offer: row.offer,
                deadline: row.deadline || '',
                cta: row.cta || '',
                targetSeconds: settings.targetSeconds || 20,
                scriptLanguage: settings.scriptLanguage,
                language: settings.language,
              }),
            });
            onRecordAiUsage();
            const aiData = (await aiRes.json()) as {
              scripts?: AiScriptOption[];
              error?: string;
            };
            if (!aiRes.ok || !aiData.scripts?.[0]?.lines?.length) {
              throw new Error(aiData.error || 'AI copywriting failed for row.');
            }
            scriptText = aiData.scripts[0].lines.join('\n');
          }

          const wavBytes = await callTtsApi({
            script: scriptText,
            voice: settings.voice,
            isSingleLine: false,
          });
          const meta = parseWavBuffer(wavBytes);
          const filename = buildExportFilename(row.businessName, 'wav', 1, settings.language);
          setRows((prev) =>
            prev.map((r) =>
              r.id === row.id
                ? {
                    ...r,
                    status: 'done',
                    durationSeconds: meta?.durationSeconds ?? 0,
                    audioBase64: uint8ArrayToBase64(wavBytes),
                    scriptText,
                    filename,
                  }
                : r
            )
          );
        } catch (rowErr) {
          setRows((prev) =>
            prev.map((r) =>
              r.id === row.id
                ? {
                    ...r,
                    status: 'error',
                    error: rowErr instanceof Error ? rowErr.message : 'Generation failed.',
                  }
                : r
            )
          );
        }
      }
      setProgressNote('Batch complete.');
    } finally {
      setIsRunning(false);
    }
  };

  const handleDownloadRow = (row: BulkCsvRow) => {
    if (!row.audioBase64) return;
    const bytes = base64ToUint8Array(row.audioBase64);
    const exact = new Uint8Array(bytes.byteLength);
    exact.set(bytes);
    triggerDownload(
      new Blob([exact.buffer], { type: 'audio/wav' }),
      row.filename || buildExportFilename(row.businessName, 'wav', 1, settings.language)
    );
  };

  return (
    <BottomSheet open={open} title="Bulk CSV Batch" onClose={onClose}>
      <div className="flex flex-col gap-4">
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          Upload a CSV with columns <code className="font-mono">business, offer, deadline, cta</code> (up to 50 rows) to generate one voiceover per row.
        </p>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={isRunning}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3.5 text-xs font-semibold text-zinc-900 hover:border-[#b91c1c] disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            Upload CSV
          </button>
          <button
            type="button"
            disabled={isRunning}
            onClick={handleLoadSample}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-3.5 text-xs font-medium text-zinc-700 hover:border-[#b91c1c] disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 cursor-pointer"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
            Load Sample CSV
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleLoadCsvFile(file);
              e.target.value = '';
            }}
          />
        </div>

        <label className="flex min-h-[40px] items-center justify-between rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-800 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200 cursor-pointer">
          <span>Write unique script per row with AI</span>
          <input
            type="checkbox"
            checked={useAiCopy}
            disabled={isRunning}
            onChange={(e) => setUseAiCopy(e.target.checked)}
            className="h-4 w-4 accent-[#b91c1c]"
          />
        </label>

        {!useAiCopy && (
          <label className="flex flex-col gap-1 text-xs text-zinc-600 dark:text-zinc-400">
            <span>Script template (uses &#123;&#123;business&#125;&#125;, &#123;&#123;offer&#125;&#125;, &#123;&#123;deadline&#125;&#125;, &#123;&#123;cta&#125;&#125;)</span>
            <textarea
              value={templateText}
              onChange={(e) => setTemplateText(e.target.value)}
              rows={4}
              disabled={isRunning}
              className="font-tamil rounded-lg border border-zinc-200 bg-zinc-50 p-2.5 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
          </label>
        )}

        {rows.length > 0 && (
          <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-3 text-xs text-amber-900 dark:border-amber-900/70 dark:bg-amber-950/30 dark:text-amber-200">
            <strong>Request preview:</strong> {rows.length} rows will use{' '}
            <span className="font-mono font-semibold tabular-nums">
              {estimate.totalRequests}
            </span>{' '}
            total API requests ({estimate.ttsRequests} TTS
            {estimate.aiRequests > 0 ? ` + ${estimate.aiRequests} AI script` : ''}).
          </div>
        )}

        {error && (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-950/40 dark:text-red-300">
            {error}
          </p>
        )}

        {progressNote && (
          <p className="text-xs font-medium text-zinc-600 dark:text-zinc-300">{progressNote}</p>
        )}

        <button
          type="button"
          disabled={rows.length === 0 || isRunning}
          onClick={() => void handleRunBatch()}
          className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#b91c1c] px-4 py-2 text-xs font-semibold text-white hover:bg-[#991b1b] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
        >
          {isRunning ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Generating Batch…
            </>
          ) : (
            <>
              <Play className="h-4 w-4" aria-hidden="true" />
              Generate {rows.length} Voiceovers ({estimate.totalRequests} Requests)
            </>
          )}
        </button>

        {rows.length > 0 && (
          <ul className="max-h-72 space-y-2 overflow-y-auto pr-1">
            {rows.map((row) => (
              <li
                key={row.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-white p-3 text-xs dark:border-zinc-700 dark:bg-zinc-900"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-zinc-900 dark:text-zinc-100">
                    {row.businessName}
                  </p>
                  <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                    {row.offer}
                    {row.deadline ? ` · Until ${row.deadline}` : ''}
                  </p>
                  {row.error && (
                    <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-red-600 dark:text-red-400">
                      <AlertCircle className="h-3 w-3 shrink-0" aria-hidden="true" />
                      {row.error}
                    </p>
                  )}
                </div>
                <div className="shrink-0">
                  {row.status === 'generating' && (
                    <Loader2 className="h-4 w-4 animate-spin text-[#b91c1c]" aria-label="Generating" />
                  )}
                  {row.status === 'done' && (
                    <button
                      type="button"
                      onClick={() => handleDownloadRow(row)}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300 cursor-pointer"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <Download className="h-3 w-3" aria-hidden="true" />
                      WAV
                    </button>
                  )}
                  {row.status === 'pending' && (
                    <span className="text-[11px] text-zinc-400">Ready</span>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </BottomSheet>
  );
}
