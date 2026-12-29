import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  PERSISTENT_SESSION_MAX_AGE_SECONDS,
  SESSION_COOKIE_NAME,
  buildClearSessionSetCookieHeader,
  buildSessionSetCookieHeader,
  claimInitialPassword,
  createSessionToken,
  getAuthStatus,
  isAllowedCookieMutation,
  parseCookieHeader,
  verifyLoginPassword,
  verifySessionToken,
} from "./auth.ts";

function withTempAuthFile(fn: (authFilePath: string) => void): void {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vs-auth-test-"));
  const file = path.join(dir, "admin.json");
  try {
    fn(file);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test("env STUDIO_PASSWORD overrides claimed fallback hash and verifies constant-time", () => {
  withTempAuthFile((authFilePath) => {
    const config = {
      envPassword: "super-secret-studio-pass",
      sessionSecret: "signing-secret-123",
      authFilePath,
    };
    const status = getAuthStatus(config);
    assert.equal(status.mode, "env");
    assert.equal(status.passwordConfigured, true);
    assert.equal(status.setupRequired, false);

    assert.equal(verifyLoginPassword("super-secret-studio-pass", config), true);
    assert.equal(verifyLoginPassword("wrong-pass", config), false);
    assert.equal(verifyLoginPassword("", config), false);

    const claimResult = claimInitialPassword("another-pass-123", config);
    assert.equal(claimResult.ok, false);
    if (!claimResult.ok) assert.equal(claimResult.status, 403);
  });
});

test("first-run password claim hashes with scrypt, locks setup, and accepts login", () => {
  withTempAuthFile((authFilePath) => {
    const config = { envPassword: "", sessionSecret: "signing-secret-abc", authFilePath };
    assert.equal(getAuthStatus(config).setupRequired, true);

    const tooShort = claimInitialPassword("123", config);
    assert.equal(tooShort.ok, false);

    const claimed = claimInitialPassword("my-creator-pass", config);
    assert.equal(claimed.ok, true);
    assert.equal(getAuthStatus(config).mode, "claimed");
    assert.equal(getAuthStatus(config).setupRequired, false);

    // Ensure plaintext is not stored on disk
    const raw = fs.readFileSync(authFilePath, "utf8");
    assert.equal(raw.includes("my-creator-pass"), false);

    assert.equal(verifyLoginPassword("my-creator-pass", config), true);
    assert.equal(verifyLoginPassword("wrong-pass", config), false);

    // Subsequent claim must be blocked
    const secondClaim = claimInitialPassword("override-attempt", config);
    assert.equal(secondClaim.ok, false);
    if (!secondClaim.ok) assert.equal(secondClaim.status, 403);
  });
});

test("session tokens validate signature, expiry, and invalidate when server password changes", () => {
  withTempAuthFile((authFilePath) => {
    const cfg1 = {
      envPassword: "password-v1",
      sessionSecret: "signing-key-999",
      authFilePath,
    };
    const now = 1_700_000_000_000;
    const token = createSessionToken({ remember: true, nowMs: now }, cfg1);
    assert.equal(verifySessionToken(token, { nowMs: now + 1000 }, cfg1), true);

    // Tampered token must fail
    const parts = token.split(".");
    const tampered = `${parts[0]}.${parts[1].slice(0, -2)}AA`;
    assert.equal(verifySessionToken(tampered, { nowMs: now + 1000 }, cfg1), false);

    // Expired token must fail
    const afterExpiry = now + PERSISTENT_SESSION_MAX_AGE_SECONDS * 1000 + 5000;
    assert.equal(verifySessionToken(token, { nowMs: afterExpiry }, cfg1), false);

    // Changed STUDIO_PASSWORD must invalidate prior sessions automatically
    const cfg2 = {
      envPassword: "password-v2",
      sessionSecret: "signing-key-999",
      authFilePath,
    };
    assert.equal(verifySessionToken(token, { nowMs: now + 1000 }, cfg2), false);
  });
});

test("cookie helpers emit HttpOnly SameSite=None Secure Partitioned headers and parse cleanly", () => {
  const header = buildSessionSetCookieHeader("abc.def", { remember: true });
  assert.match(header, /HttpOnly/);
  assert.match(header, /SameSite=None/);
  assert.match(header, /Secure/);
  assert.match(header, /Partitioned/);
  assert.match(header, new RegExp(`Max-Age=${PERSISTENT_SESSION_MAX_AGE_SECONDS}`));

  const clear = buildClearSessionSetCookieHeader();
  assert.match(clear, /Max-Age=0/);

  const parsed = parseCookieHeader(`foo=1; ${SESSION_COOKIE_NAME}=abc%2Edef; bar=2`);
  assert.equal(parsed[SESSION_COOKIE_NAME], "abc.def");
});

test("isAllowedCookieMutation allows same-origin or X-Requested-With and blocks cross-site origin", () => {
  assert.equal(
    isAllowedCookieMutation({
      origin: "https://studio.example.com",
      host: "studio.example.com",
    }),
    true
  );
  assert.equal(
    isAllowedCookieMutation({
      origin: "https://studio.example.com",
      "x-forwarded-host": "studio.example.com",
      host: "127.0.0.1:3000",
    }),
    true
  );
  assert.equal(
    isAllowedCookieMutation({
      origin: "https://evil.attacker.com",
      host: "studio.example.com",
    }),
    false
  );
  assert.equal(
    isAllowedCookieMutation({
      origin: "https://evil.attacker.com",
      host: "studio.example.com",
      "x-requested-with": "VoiceStudio",
    }),
    true
  );
  assert.equal(isAllowedCookieMutation({ host: "studio.example.com" }), false);
});
