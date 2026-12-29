import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { AlertCircle, Eye, EyeOff, Loader2, Lock } from 'lucide-react';
import {
  AuthRequestError,
  fetchAuthStatus,
  loginWithPassword,
  logoutStudio,
  setupInitialPassword,
  subscribeUnauthorized,
  type AuthStatusState,
} from '../utils/authClient';

interface AuthGateProps {
  children: (onSignOut: () => void) => ReactNode;
}

export function AuthGate({ children }: AuthGateProps) {
  const [status, setStatus] = useState<AuthStatusState | null>(null);
  const [checking, setChecking] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberDevice, setRememberDevice] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const checkSession = useCallback(async () => {
    setChecking(true);
    setLoadError(null);
    try {
      const next = await fetchAuthStatus();
      setStatus(next);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Unable to verify session status.'
      );
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    void checkSession();
  }, [checkSession]);

  // Refresh lock state when user returns to tab (e.g. after setting STUDIO_PASSWORD in Secrets)
  useEffect(() => {
    if (status?.authenticated) return;
    const refreshSilently = () => {
      void fetchAuthStatus()
        .then((next) => {
          setStatus(next);
          if (!next.setupRequired) {
            setConfirmPassword('');
          }
        })
        .catch(() => {
          // Ignore transient focus check failures
        });
    };
    const onFocus = () => refreshSilently();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') refreshSilently();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [status?.authenticated]);

  useEffect(() => {
    return subscribeUnauthorized(() => {
      setStatus((prev) =>
        prev ? { ...prev, authenticated: false } : prev
      );
      setFormError('Your session expired. Please enter your password again.');
    });
  }, []);

  // Apply stored theme before entering main workspace so the lock screen matches user preference
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem('ad-voice-studio:meta:v1');
      if (raw) {
        const parsed = JSON.parse(raw) as { theme?: string };
        document.documentElement.classList.toggle('dark', parsed.theme === 'dark');
      }
    } catch {
      // Ignore storage read errors
    }
  }, []);

  const handleSignOut = useCallback(() => {
    void logoutStudio().finally(() => {
      setPassword('');
      setConfirmPassword('');
      setFormError(null);
      setStatus((prev) =>
        prev ? { ...prev, authenticated: false } : { mode: 'env', passwordConfigured: true, setupRequired: false, authenticated: false }
      );
    });
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!password) {
      setFormError('Please enter your password.');
      return;
    }

    if (status?.setupRequired) {
      if (password.length < 6) {
        setFormError('Password must be at least 6 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setFormError('Passwords do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (status?.setupRequired) {
        await setupInitialPassword(password, rememberDevice);
      } else {
        await loginWithPassword(password, rememberDevice);
      }
      setPassword('');
      setConfirmPassword('');
      await checkSession();
    } catch (err) {
      if (err instanceof AuthRequestError && (err.status === 403 || err.status === 400)) {
        const next = await fetchAuthStatus().catch(() => null);
        if (next) {
          setStatus(next);
          if (!next.setupRequired && status?.setupRequired) {
            setConfirmPassword('');
            setPassword('');
            setFormError(
              'A studio password is already configured (for example via STUDIO_PASSWORD in Settings → Secrets). Enter that password below to unlock.'
            );
            return;
          }
        }
      }
      setFormError(err instanceof Error ? err.message : 'Login failed.');
    } finally {
      setSubmitting(false);
    }
  };

  if (checking && !status) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-100 p-4 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
        <div className="flex items-center gap-3 rounded-2xl border border-zinc-200 bg-white px-6 py-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          <Loader2 className="h-5 w-5 animate-spin text-[#b91c1c]" aria-hidden="true" />
          <span className="text-sm font-medium">Checking studio session…</span>
        </div>
      </div>
    );
  }

  if (status?.authenticated) {
    return <>{children(handleSignOut)}</>;
  }

  const isSetup = Boolean(status?.setupRequired);

  return (
    <main className="flex min-h-screen items-center justify-center bg-zinc-100 p-4 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm sm:p-8 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mb-6 flex flex-col items-center text-center">
          <img
            src="/icon.svg"
            alt="Voice Studio icon"
            width={48}
            height={48}
            referrerPolicy="no-referrer"
            className="mb-3 h-12 w-12 rounded-xl shadow-sm"
          />
          <h1 className="text-xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
            {isSetup ? 'Create Studio Password' : 'Voice Studio'}
          </h1>
          <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-400">
            {isSetup
              ? 'Set a password to lock this studio, or set STUDIO_PASSWORD in Settings → Secrets.'
              : 'Enter your password to unlock your studio on this device.'}
          </p>
        </div>

        {loadError && (
          <div
            role="alert"
            className="mb-4 flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-200"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{loadError}</span>
            </div>
            <button
              type="button"
              onClick={() => void checkSession()}
              className="shrink-0 font-semibold underline cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {formError && (
          <div
            role="alert"
            className="mb-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-200"
          >
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{formError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="studio-password-input"
              className="text-xs font-semibold text-zinc-700 dark:text-zinc-300"
            >
              {isSetup ? 'New studio password' : 'Studio password'}
            </label>
            <div className="relative">
              <input
                id="studio-password-input"
                type={showPassword ? 'text' : 'password'}
                autoComplete={isSetup ? 'new-password' : 'current-password'}
                autoFocus
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={isSetup ? 'At least 6 characters' : 'Enter password'}
                className="min-h-[44px] w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 pr-11 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-[#b91c1c] focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-1.5 top-1/2 inline-flex min-h-[36px] min-w-[36px] -translate-y-1/2 items-center justify-center rounded-lg text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200 cursor-pointer"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {isSetup && (
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="studio-password-confirm"
                className="text-xs font-semibold text-zinc-700 dark:text-zinc-300"
              >
                Confirm password
              </label>
              <input
                id="studio-password-confirm"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
                className="min-h-[44px] w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-[#b91c1c] focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </div>
          )}

          <label className="flex min-h-[40px] items-center justify-between gap-2 rounded-xl border border-zinc-200 px-3.5 py-2 text-xs text-zinc-700 dark:border-zinc-800 dark:text-zinc-300 cursor-pointer">
            <span>Stay logged in on this device</span>
            <input
              type="checkbox"
              checked={rememberDevice}
              onChange={(e) => setRememberDevice(e.target.checked)}
              className="h-4 w-4 accent-[#b91c1c]"
            />
          </label>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#b91c1c] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#991b1b] disabled:opacity-50 cursor-pointer"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>{isSetup ? 'Saving password…' : 'Unlocking…'}</span>
              </>
            ) : (
              <>
                <Lock className="h-4 w-4" aria-hidden="true" />
                <span>{isSetup ? 'Set Password & Unlock' : 'Unlock Studio'}</span>
              </>
            )}
          </button>
        </form>
      </div>
    </main>
  );
}
