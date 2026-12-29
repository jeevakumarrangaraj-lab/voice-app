import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  MessageSquare,
  Pause,
  Play,
  Send,
} from 'lucide-react';
import type { ReviewSummary } from '../types/studio';
import { apiFetch } from '../utils/authClient';
import { formatTimecode } from '../utils/scriptUtils';

interface ClientReviewPageProps {
  reviewId: string;
}

export function ClientReviewPage({ reviewId }: ClientReviewPageProps) {
  const [review, setReview] = useState<ReviewSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [author, setAuthor] = useState('');
  const [commentText, setCommentText] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    apiFetch(`/api/reviews/${encodeURIComponent(reviewId)}`)
      .then(async (res) => {
        const data = (await res.json()) as { review?: ReviewSummary; error?: string };
        if (!res.ok || !data.review) {
          throw new Error(data.error || 'Review link not found or expired.');
        }
        if (!cancelled) {
          setReview(data.review);
          setDuration(data.review.durationSeconds || 0);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Could not load review.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reviewId]);

  const handleTogglePlay = async () => {
    const el = audioRef.current;
    if (!el) return;
    if (el.paused) {
      try {
        await el.play();
      } catch {
        // Ignore playback block
      }
    } else {
      el.pause();
    }
  };

  const handleStatusUpdate = async (status: 'approved' | 'changes_requested') => {
    if (!review) return;
    setUpdatingStatus(true);
    setFeedbackMessage(null);
    setError(null);
    try {
      const res = await apiFetch(`/api/reviews/${encodeURIComponent(reviewId)}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      const data = (await res.json()) as { review?: ReviewSummary; error?: string };
      if (!res.ok || !data.review) {
        throw new Error(data.error || 'Could not update review status.');
      }
      setReview(data.review);
      setFeedbackMessage(
        status === 'approved'
          ? 'Thank you! This voiceover is marked as approved.'
          : 'Feedback status saved: changes requested.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update status.');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    setSubmittingComment(true);
    setFeedbackMessage(null);
    setError(null);
    try {
      const res = await apiFetch(`/api/reviews/${encodeURIComponent(reviewId)}/comments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          author: author.trim() || 'Client',
          text: commentText.trim(),
        }),
      });
      const data = (await res.json()) as { review?: ReviewSummary; error?: string };
      if (!res.ok || !data.review) {
        throw new Error(data.error || 'Could not post comment.');
      }
      setReview(data.review);
      setCommentText('');
      setFeedbackMessage('Your comment was posted.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not post comment.');
    } finally {
      setSubmittingComment(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-50 px-4 text-zinc-700 dark:bg-zinc-950 dark:text-zinc-200">
        <div className="flex items-center gap-2 text-sm font-medium">
          <Loader2 className="h-4 w-4 animate-spin text-[#b91c1c]" aria-hidden="true" />
          Loading client review…
        </div>
      </div>
    );
  }

  if (!review) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-50 px-4 dark:bg-zinc-950">
        <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 text-center shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          <AlertCircle className="mx-auto mb-3 h-8 w-8 text-[#b91c1c]" aria-hidden="true" />
          <h1 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
            Review link unavailable
          </h1>
          <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
            {error || 'This review link may have been revoked or expired.'}
          </p>
        </div>
      </div>
    );
  }

  const statusLabel =
    review.status === 'approved'
      ? 'Approved'
      : review.status === 'changes_requested'
      ? 'Changes requested'
      : 'Pending review';

  const statusClass =
    review.status === 'approved'
      ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900'
      : review.status === 'changes_requested'
      ? 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900'
      : 'bg-zinc-100 text-zinc-700 border-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700';

  return (
    <div className="min-h-screen bg-zinc-100 px-4 py-8 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <audio
        ref={audioRef}
        src={`/api/reviews/${encodeURIComponent(review.id)}/audio`}
        preload="metadata"
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={() => setIsPlaying(false)}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setDuration(d);
        }}
        className="hidden"
      />

      <main className="mx-auto flex w-full max-w-xl flex-col gap-4">
        <header className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                {review.brandName || 'Voice Studio'} · Client Review
              </p>
              <h1 className="mt-1 text-xl font-bold text-zinc-900 dark:text-zinc-100">
                {review.title}
              </h1>
              <p className="mt-1 text-xs text-zinc-500 tabular-nums dark:text-zinc-400">
                {review.languageLabel} · Voice: {review.voice} ·{' '}
                {formatTimecode(review.durationSeconds || duration)}
              </p>
            </div>
            <span className={`rounded-md border px-2.5 py-1 text-xs font-semibold ${statusClass}`}>
              {statusLabel}
            </span>
          </div>

          {/* Audio Player */}
          <div className="mt-5 flex items-center gap-3 rounded-xl border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-950">
            <button
              type="button"
              onClick={() => void handleTogglePlay()}
              aria-label={isPlaying ? 'Pause voiceover audio' : 'Play voiceover audio'}
              className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg bg-[#b91c1c] text-white hover:bg-[#991b1b] cursor-pointer"
            >
              {isPlaying ? (
                <Pause className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Play className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
            <div className="flex flex-1 flex-col gap-1">
              <input
                type="range"
                min={0}
                max={Math.max(0.1, duration || review.durationSeconds || 1)}
                step={0.05}
                value={currentTime}
                aria-label="Seek review audio"
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setCurrentTime(val);
                  if (audioRef.current) audioRef.current.currentTime = val;
                }}
                className="w-full accent-[#b91c1c]"
              />
              <div className="flex justify-between font-mono text-[11px] text-zinc-500 tabular-nums">
                <span>{formatTimecode(currentTime)}</span>
                <span>{formatTimecode(duration || review.durationSeconds)}</span>
              </div>
            </div>
          </div>

          {/* Approval actions */}
          <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              disabled={updatingStatus || review.status === 'approved'}
              onClick={() => void handleStatusUpdate('approved')}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#b91c1c] px-4 py-2 text-xs font-semibold text-white hover:bg-[#991b1b] disabled:opacity-50 cursor-pointer"
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              {review.status === 'approved' ? 'Approved' : 'Approve Audio'}
            </button>
            <button
              type="button"
              disabled={updatingStatus}
              onClick={() => void handleStatusUpdate('changes_requested')}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-zinc-300 bg-white px-4 py-2 text-xs font-semibold text-zinc-900 hover:border-[#b91c1c] disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 cursor-pointer"
            >
              Request Changes
            </button>
          </div>

          {feedbackMessage && (
            <p className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
              {feedbackMessage}
            </p>
          )}
          {error && (
            <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-950/40 dark:text-red-300">
              {error}
            </p>
          )}
        </header>

        {/* Read-only Script */}
        <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="mb-3 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Script
          </h2>
          <ol className="font-tamil space-y-2 text-sm leading-relaxed text-zinc-800 dark:text-zinc-200">
            {review.scriptLines.map((line, idx) => (
              <li key={idx} className="flex gap-2.5">
                <span className="shrink-0 font-mono text-xs text-zinc-400 tabular-nums pt-0.5">
                  {String(idx + 1).padStart(2, '0')}
                </span>
                <span>{line}</span>
              </li>
            ))}
          </ol>
        </section>

        {/* Client Comments */}
        <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            <MessageSquare className="h-4 w-4 text-[#b91c1c]" aria-hidden="true" />
            Feedback Comments ({review.comments.length})
          </h2>

          {review.comments.length === 0 ? (
            <p className="mb-4 text-xs text-zinc-500 dark:text-zinc-400">
              No comments yet. Leave any timing or pronunciation notes below.
            </p>
          ) : (
            <ul className="mb-4 space-y-2.5">
              {review.comments.map((c) => (
                <li
                  key={c.id}
                  className="rounded-xl border border-zinc-200 bg-zinc-50 p-3 text-xs dark:border-zinc-800 dark:bg-zinc-950"
                >
                  <div className="mb-1 flex items-center justify-between text-[11px] text-zinc-500">
                    <span className="font-semibold text-zinc-800 dark:text-zinc-200">
                      {c.author}
                    </span>
                    <span className="tabular-nums">
                      {new Date(c.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <p className="font-tamil text-zinc-700 dark:text-zinc-300">{c.text}</p>
                </li>
              ))}
            </ul>
          )}

          <form onSubmit={(e) => void handleAddComment(e)} className="flex flex-col gap-2.5">
            <input
              type="text"
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              maxLength={80}
              placeholder="Your name (optional)"
              aria-label="Your name"
              className="min-h-[42px] rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
            <textarea
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              maxLength={500}
              rows={3}
              required
              placeholder="Write feedback for the creator…"
              aria-label="Feedback comment"
              className="font-tamil rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
            <button
              type="submit"
              disabled={submittingComment || !commentText.trim()}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#b91c1c] px-4 py-2 text-xs font-semibold text-white hover:bg-[#991b1b] disabled:opacity-50 cursor-pointer"
            >
              {submittingComment ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Send className="h-4 w-4" aria-hidden="true" />
              )}
              Post Comment
            </button>
          </form>
        </section>

        <p className="text-center text-[11px] text-zinc-500">
          Read-only preview link · Clients cannot edit the script or access studio credentials.
        </p>
      </main>
    </div>
  );
}
