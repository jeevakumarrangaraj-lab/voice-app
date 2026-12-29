import crypto from "crypto";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const SESSION_COOKIE_NAME = "vs_session";
export const PERSISTENT_SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 days
const MIN_SETUP_PASSWORD_LENGTH = 6;
const MAX_PASSWORD_LENGTH = 128;

const DEFAULT_AUTH_FILE = path.resolve(__dirname, "..", "data", "auth", "admin.json");
const EPHEMERAL_SESSION_SECRET = crypto.randomBytes(32).toString("hex");

interface StoredAdminHash {
  salt: string;
  hash: string;
  createdAt: string;
}

export interface AuthConfig {
  envPassword?: string;
  sessionSecret?: string;
  authFilePath?: string;
}

function getSessionSecret(config?: AuthConfig): string {
  const fromConfig = config?.sessionSecret?.trim();
  if (fromConfig) return fromConfig;
  const fromEnv = process.env.SESSION_SECRET?.trim();
  if (fromEnv) return fromEnv;
  return EPHEMERAL_SESSION_SECRET;
}

function getEnvPassword(config?: AuthConfig): string {
  if (config && typeof config.envPassword === "string") {
    return config.envPassword.trim();
  }
  return (process.env.STUDIO_PASSWORD || "").trim();
}

function getAuthFilePath(config?: AuthConfig): string {
  return config?.authFilePath ? path.resolve(config.authFilePath) : DEFAULT_AUTH_FILE;
}

function readStoredHash(authFilePath: string): StoredAdminHash | null {
  if (!fs.existsSync(authFilePath)) return null;
  try {
    const raw = fs.readFileSync(authFilePath, "utf8");
    const parsed = JSON.parse(raw) as unknown;
    if (
      parsed &&
      typeof parsed === "object" &&
      typeof (parsed as Record<string, unknown>).salt === "string" &&
      typeof (parsed as Record<string, unknown>).hash === "string"
    ) {
      return parsed as StoredAdminHash;
    }
    return null;
  } catch {
    return null;
  }
}

function writeStoredHash(authFilePath: string, record: StoredAdminHash): void {
  const dir = path.dirname(authFilePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const tmpFile = path.resolve(dir, `admin.${process.pid}.${Date.now()}.tmp`);
  fs.writeFileSync(tmpFile, JSON.stringify(record, null, 2), { encoding: "utf8", mode: 0o600 });
  fs.renameSync(tmpFile, authFilePath);
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const digestA = crypto.createHash("sha256").update(a, "utf8").digest();
  const digestB = crypto.createHash("sha256").update(b, "utf8").digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

export function hashPasswordWithSalt(password: string, salt?: string): StoredAdminHash {
  const usedSalt = salt || crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, usedSalt, 64).toString("hex");
  return {
    salt: usedSalt,
    hash: derived,
    createdAt: new Date().toISOString(),
  };
}

export function verifyScryptPassword(password: string, stored: StoredAdminHash): boolean {
  const derivedBuf = crypto.scryptSync(password, stored.salt, 64);
  const storedBuf = Buffer.from(stored.hash, "hex");
  if (derivedBuf.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derivedBuf, storedBuf);
}

export function getAuthStatus(config?: AuthConfig): {
  mode: "env" | "claimed" | "setup";
  passwordConfigured: boolean;
  setupRequired: boolean;
} {
  const envPw = getEnvPassword(config);
  if (envPw.length > 0) {
    return {
      mode: "env",
      passwordConfigured: true,
      setupRequired: false,
    };
  }
  const stored = readStoredHash(getAuthFilePath(config));
  if (stored) {
    return {
      mode: "claimed",
      passwordConfigured: true,
      setupRequired: false,
    };
  }
  return {
    mode: "setup",
    passwordConfigured: false,
    setupRequired: true,
  };
}

function computePasswordFingerprint(config?: AuthConfig): string {
  const envPw = getEnvPassword(config);
  const secret = getSessionSecret(config);
  const material = envPw
    ? `env:${envPw}`
    : (() => {
        const stored = readStoredHash(getAuthFilePath(config));
        return stored ? `claimed:${stored.salt}:${stored.hash}` : "unset";
      })();
  return crypto.createHmac("sha256", secret).update(material).digest("base64url").slice(0, 16);
}

export function claimInitialPassword(
  password: string,
  config?: AuthConfig
): { ok: true } | { ok: false; status: number; error: string } {
  const status = getAuthStatus(config);
  if (!status.setupRequired) {
    return {
      ok: false,
      status: 403,
      error: "A studio password is already configured.",
    };
  }
  if (typeof password !== "string" || password.length < MIN_SETUP_PASSWORD_LENGTH) {
    return {
      ok: false,
      status: 400,
      error: `Password must be at least ${MIN_SETUP_PASSWORD_LENGTH} characters.`,
    };
  }
  if (password.length > MAX_PASSWORD_LENGTH) {
    return {
      ok: false,
      status: 400,
      error: `Password must be ${MAX_PASSWORD_LENGTH} characters or fewer.`,
    };
  }
  const record = hashPasswordWithSalt(password);
  writeStoredHash(getAuthFilePath(config), record);
  return { ok: true };
}

export function verifyLoginPassword(password: string, config?: AuthConfig): boolean {
  if (typeof password !== "string" || password.length === 0 || password.length > MAX_PASSWORD_LENGTH) {
    return false;
  }
  const envPw = getEnvPassword(config);
  if (envPw.length > 0) {
    return timingSafeStringEqual(password, envPw);
  }
  const stored = readStoredHash(getAuthFilePath(config));
  if (!stored) return false;
  return verifyScryptPassword(password, stored);
}

export function createSessionToken(
  options?: { remember?: boolean; nowMs?: number },
  config?: AuthConfig
): string {
  const nowMs = options?.nowMs ?? Date.now();
  const ttlSeconds = options?.remember === false ? 60 * 60 * 12 : PERSISTENT_SESSION_MAX_AGE_SECONDS;
  const payload = {
    v: 1,
    iat: nowMs,
    exp: nowMs + ttlSeconds * 1000,
    fp: computePasswordFingerprint(config),
    jti: crypto.randomBytes(8).toString("hex"),
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSessionSecret(config))
    .update(encodedPayload)
    .digest("base64url");
  return `${encodedPayload}.${sig}`;
}

export function verifySessionToken(
  token: string | undefined,
  options?: { nowMs?: number },
  config?: AuthConfig
): boolean {
  if (!token || typeof token !== "string") return false;
  const dotIdx = token.indexOf(".");
  if (dotIdx <= 0) return false;

  const encodedPayload = token.slice(0, dotIdx);
  const providedSig = token.slice(dotIdx + 1);
  if (!encodedPayload || !providedSig) return false;

  const expectedSig = crypto
    .createHmac("sha256", getSessionSecret(config))
    .update(encodedPayload)
    .digest("base64url");

  const bufA = Buffer.from(providedSig, "utf8");
  const bufB = Buffer.from(expectedSig, "utf8");
  if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
    return false;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf8")
    ) as Record<string, unknown>;
    const nowMs = options?.nowMs ?? Date.now();
    if (
      parsed.v !== 1 ||
      typeof parsed.exp !== "number" ||
      parsed.exp <= nowMs ||
      typeof parsed.fp !== "string"
    ) {
      return false;
    }
    const expectedFp = computePasswordFingerprint(config);
    return timingSafeStringEqual(parsed.fp, expectedFp);
  } catch {
    return false;
  }
}

export function parseCookieHeader(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader || typeof cookieHeader !== "string") return out;
  const parts = cookieHeader.split(";");
  for (const part of parts) {
    const eqIdx = part.indexOf("=");
    if (eqIdx <= 0) continue;
    const key = part.slice(0, eqIdx).trim();
    const val = part.slice(eqIdx + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

export function buildSessionSetCookieHeader(
  token: string,
  options?: { remember?: boolean }
): string {
  const remember = options?.remember !== false;
  const attrs = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=None",
    "Secure",
    "Partitioned",
  ];
  if (remember) {
    attrs.push(`Max-Age=${PERSISTENT_SESSION_MAX_AGE_SECONDS}`);
  }
  return attrs.join("; ");
}

export function buildClearSessionSetCookieHeader(): string {
  return [
    `${SESSION_COOKIE_NAME}=`,
    "Path=/",
    "HttpOnly",
    "SameSite=None",
    "Secure",
    "Partitioned",
    "Max-Age=0",
  ].join("; ");
}

export function isAllowedCookieMutation(headers: {
  origin?: string | string[];
  referer?: string | string[];
  host?: string | string[];
  "x-forwarded-host"?: string | string[];
  "x-requested-with"?: string | string[];
}): boolean {
  const xrw = headers["x-requested-with"];
  if (typeof xrw === "string" && xrw.trim().length > 0) {
    return true;
  }

  const forwardedHost = Array.isArray(headers["x-forwarded-host"])
    ? headers["x-forwarded-host"][0]
    : headers["x-forwarded-host"];
  const rawHost = Array.isArray(headers.host) ? headers.host[0] : headers.host;
  const expectedHost = (forwardedHost || rawHost || "").split(",")[0].trim().toLowerCase();

  const origin = Array.isArray(headers.origin) ? headers.origin[0] : headers.origin;
  if (typeof origin === "string" && origin.trim().length > 0) {
    try {
      const originHost = new URL(origin).host.toLowerCase();
      return Boolean(expectedHost && originHost === expectedHost);
    } catch {
      return false;
    }
  }

  const referer = Array.isArray(headers.referer) ? headers.referer[0] : headers.referer;
  if (typeof referer === "string" && referer.trim().length > 0) {
    try {
      const refHost = new URL(referer).host.toLowerCase();
      return Boolean(expectedHost && refHost === expectedHost);
    } catch {
      return false;
    }
  }

  // Non-browser curl/API calls must present X-Requested-With or same-origin header for cookie mutations
  return false;
}
