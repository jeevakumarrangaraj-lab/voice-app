export interface AuthStatusState {
  mode: 'env' | 'claimed' | 'setup';
  passwordConfigured: boolean;
  setupRequired: boolean;
  authenticated: boolean;
}

type UnauthorizedListener = () => void;
const listeners = new Set<UnauthorizedListener>();

export function subscribeUnauthorized(fn: UnauthorizedListener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function notifyUnauthorized(): void {
  listeners.forEach((fn) => fn());
}

export async function apiFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  if (!headers.has('X-Requested-With')) {
    headers.set('X-Requested-With', 'VoiceStudio');
  }
  const res = await fetch(input, {
    ...init,
    credentials: 'same-origin',
    headers,
  });
  if (res.status === 401) {
    notifyUnauthorized();
  }
  return res;
}

export async function fetchAuthStatus(): Promise<AuthStatusState> {
  const res = await fetch('/api/health', {
    credentials: 'same-origin',
    cache: 'no-store',
    headers: { 'X-Requested-With': 'VoiceStudio' },
  });
  if (!res.ok) {
    throw new Error('Could not reach the Voice Studio server.');
  }
  const data = (await res.json()) as {
    ok?: boolean;
    auth?: Partial<AuthStatusState>;
  };
  return {
    mode: data.auth?.mode ?? 'env',
    passwordConfigured: Boolean(data.auth?.passwordConfigured),
    setupRequired: Boolean(data.auth?.setupRequired),
    authenticated: Boolean(data.auth?.authenticated),
  };
}

export class AuthRequestError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'AuthRequestError';
    this.status = status;
  }
}

export async function loginWithPassword(password: string, remember = true): Promise<void> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'VoiceStudio',
    },
    body: JSON.stringify({ password, remember }),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) {
    throw new AuthRequestError(data.error || 'Incorrect password.', res.status);
  }
}

export async function setupInitialPassword(password: string, remember = true): Promise<void> {
  const res = await fetch('/api/auth/setup', {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'VoiceStudio',
    },
    body: JSON.stringify({ password, remember }),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) {
    throw new AuthRequestError(data.error || 'Could not save studio password.', res.status);
  }
}

export async function logoutStudio(): Promise<void> {
  try {
    await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'X-Requested-With': 'VoiceStudio' },
    });
  } catch {
    // Even if offline, clear local UI gate cleanly
  }
}
