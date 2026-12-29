import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Loader2,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import type {
  CreatedReviewLink,
  ReviewSummary,
  ScriptLine,
  TakeRecord,
} from '../types/studio';
import { apiFetch } from '../utils/authClient';
import { getAccentLabel } from '../utils/scriptUtils';
import { uint8ArrayToBase64 } from '../utils/wavUtils';
import { BottomSheet } from './BottomSheet';

const REVIEWS_STORAGE_KEY = 'ad-voice-studio:reviews:v1';

interface ClientReviewModalProps {
  open: boolean;
  activeTake: TakeRecord | null;
  lines: ScriptLine[];
  brandName: string;
  projectName: string;
  buildMixedWavForTake: (take: TakeRecord, speed?: number) => Uint8Array;
  playbackRate: number;
  onClose: () => void;
}

function loadSavedLinks(): CreatedReviewLink[] {
  try {
    const raw = window.localStorage.getItem(REVIEWS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as CreatedReviewLink[]) : [];
  } catch {
    return [];
  }
}

export function ClientReviewModal({
  open,
  activeTake,
  lines,
  brandName,
  projectName,
  buildMixedWavForTake,
  playbackRate,
  onClose,
}: ClientReviewModalProps) {
  const [links, setLinks] = useState<CreatedReviewLink[]>(() => loadSavedLinks());
  const [title, setTitle] = useState(projectName || activeTake?.label || 'Voiceover Draft');
  const [creating, setCreating] = useState(false);
  const [refreshingId, setRefreshingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [detailsById, setDetailsById] = useState<Record<string, ReviewSummary>>({});

  useEffect(() => {
    if (open) {
      setTitle(projectName || activeTake?.label || 'Voiceover Draft');
      setError(null);
    }
  }, [open, projectName, activeTake?.label]);

  useEffect(() => {
    try {
      window.localStorage.setItem(REVIEWS_STORAGE_KEY, JSON.stringify(links));
    } catch {
      // Ignore storage quota errors
    }
  }, [links]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTake?.audioBase64) {
      setError('Generate a voiceover take before creating a review link.');
      return;
    }
    setCreating(true);
    setError(null);
    try {
      const mixed = buildMixedWavForTake(activeTake, playbackRate);
      if (mixed.byteLength > 12 * 1024 * 1024) {
        throw new Error('Audio clip is larger than 12 MB. Try a shorter clip or faster speed.');
      }
      const audioBase64 = uint8ArrayToBase64(mixed);
      const scriptLines = lines.map((l) => l.text.trim()).filter(Boolean);
      const res = await apiFetch('/api/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim() || projectName || 'Voiceover Draft',
          brandName: brandName || 'Voice Studio',
          languageLabel: getAccentLabel(activeTake.language),
          voice: activeTake.voice,
          durationSeconds: activeTake.durationSeconds / playbackRate,
          scriptLines,
          audioBase64,
        }),
      });
      const data = (await res.json()) as {
        id?: string;
        ownerToken?: string;
        review?: ReviewSummary;
        error?: string;
      };
      if (!res.ok || !data.id || !data.ownerToken || !data.review) {
        throw new Error(data.error || 'Could not create review link.');
      }
      const reviewUrl = `${window.location.origin}/review/${data.id}`;
      const created: CreatedReviewLink = {
        id: data.id,
        ownerToken: data.ownerToken,
        title: data.review.title,
        reviewUrl,
        createdAt: data.review.createdAt,
        status: data.review.status,
        commentsCount: data.review.comments.length,
      };
      setLinks((prev) => [created, ...prev]);
      setDetailsById((prev) => ({ ...prev, [data.id!]: data.review! }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create review link.');
    } finally {
      setCreating(false);
    }
  };

  const handleRefresh = async (id: string) => {
    setRefreshingId(id);
    setError(null);
    try {
      const res = await apiFetch(`/api/reviews/${encodeURIComponent(id)}`);
      const data = (await res.json()) as { review?: ReviewSummary; error?: string };
      if (!res.ok || !data.review) {
        throw new Error(data.error || 'Review link is no longer available.');
      }
      setDetailsById((prev) => ({ ...prev, [id]: data.review! }));
      setLinks((prev) =>
        prev.map((l) =>
          l.id === id
            ? {
                ...l,
                status: data.review!.status,
                commentsCount: data.review!.comments.length,
              }
            : l
        )
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not refresh review.');
    } finally {
      setRefreshingId(null);
    }
  };

  const handleRevoke = async (link: CreatedReviewLink) => {
    setError(null);
    try {
      const res = await apiFetch(`/api/reviews/${encodeURIComponent(link.id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${link.ownerToken}` },
      });
      if (!res.ok && res.status !== 404) {
        const data = (await res.json()) as { error?: string };
        throw new Error(data.error || 'Could not revoke review link.');
      }
      setLinks((prev) => prev.filter((l) => l.id !== link.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Revoke failed.');
    }
  };

  const handleCopy = async (link: CreatedReviewLink) => {
    try {
      await navigator.clipboard.writeText(link.reviewUrl);
      setCopiedId(link.id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  return (
    <BottomSheet open={open} title="Client Review Links" onClose={onClose}>
      <div className="flex flex-col gap-4">
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          Share a read-only link where your client can listen, approve, or comment without seeing your editor or API key.
        </p>

        <form onSubmit={(e) => void handleCreate(e)} className="flex flex-col gap-2.5">
          <label className="flex flex-col gap-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
            <span>Review title</span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={120}
              placeholder="e.g. YourBrand – Launch Video v2"
              className="min-h-[44px] rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
          </label>
          <button
            type="submit"
            disabled={creating || !activeTake?.audioBase64}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#b91c1c] px-4 py-2 text-xs font-semibold text-white hover:bg-[#991b1b] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
          >
            {creating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Publishing review link…
              </>
            ) : (
              <>
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
                Create Shareable Link
              </>
            )}
          </button>
          {!activeTake?.audioBase64 && (
            <p className="text-[11px] text-amber-700 dark:text-amber-400">
              Generate a voiceover take first to share for review.
            </p>
          )}
        </form>

        {error && (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-950/40 dark:text-red-300">
            {error}
          </p>
        )}

        <div className="flex flex-col gap-2.5 border-t border-zinc-200 pt-3 dark:border-zinc-800">
          <h3 className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
            Published Links ({links.length})
          </h3>
          {links.length === 0 ? (
            <p className="py-3 text-center text-xs text-zinc-500">
              No active client review links yet.
            </p>
          ) : (
            links.map((link) => {
              const details = detailsById[link.id];
              const status = details?.status ?? link.status;
              const statusText =
                status === 'approved'
                  ? 'Approved'
                  : status === 'changes_requested'
                  ? 'Changes requested'
                  : 'Pending';
              return (
                <div
                  key={link.id}
                  className="rounded-xl border border-zinc-200 bg-white p-3 text-xs dark:border-zinc-700 dark:bg-zinc-900"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-zinc-900 dark:text-zinc-100">
                        {link.title}
                      </p>
                      <p className="mt-0.5 text-[11px] text-zinc-500 tabular-nums">
                        {statusText} · {details?.comments.length ?? link.commentsCount} comments ·{' '}
                        {new Date(link.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => void handleRefresh(link.id)}
                        disabled={refreshingId === link.id}
                        aria-label={`Refresh status for ${link.title}`}
                        className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-md text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                      >
                        <RefreshCw
                          className={`h-3.5 w-3.5 ${refreshingId === link.id ? 'animate-spin' : ''}`}
                          aria-hidden="true"
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleRevoke(link)}
                        aria-label={`Revoke link for ${link.title}`}
                        className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-md text-zinc-400 hover:text-[#b91c1c] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-2 flex items-center gap-1.5">
                    <input
                      type="text"
                      readOnly
                      value={link.reviewUrl}
                      aria-label="Shareable review URL"
                      className="min-h-[34px] flex-1 truncate rounded-md border border-zinc-200 bg-zinc-50 px-2 font-mono text-[11px] text-zinc-700 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300"
                    />
                    <button
                      type="button"
                      onClick={() => void handleCopy(link)}
                      className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-md border border-zinc-300 px-2.5 text-[11px] font-medium text-zinc-800 hover:border-[#b91c1c] dark:border-zinc-600 dark:text-zinc-200 cursor-pointer"
                    >
                      {copiedId === link.id ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" aria-hidden="true" />
                          Copy
                        </>
                      )}
                    </button>
                  </div>

                  {details && details.comments.length > 0 && (
                    <ul className="mt-2.5 space-y-1.5 border-t border-zinc-200 pt-2 dark:border-zinc-800">
                      {details.comments.slice(-3).map((c) => (
                        <li key={c.id} className="text-[11px] text-zinc-600 dark:text-zinc-400">
                          <span className="font-semibold text-zinc-800 dark:text-zinc-200">
                            {c.author}:
                          </span>{' '}
                          {c.text}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </BottomSheet>
  );
}
