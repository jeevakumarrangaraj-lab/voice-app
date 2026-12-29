import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";
import {
  addReviewComment,
  createReview,
  deleteReviewByOwner,
  getReviewAudioPath,
  getReviewById,
  isValidReviewId,
  toPublicReview,
  updateReviewStatus,
} from "./server/reviewStore.ts";
import {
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
} from "./server/auth.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const ALLOWED_VOICES = new Set([
  "Kore",
  "Zephyr",
  "Leda",
  "Aoede",
  "Callirrhoe",
  "Sulafat",
  "Despina",
  "Autonoe",
  "Puck",
  "Fenrir",
  "Orus",
  "Charon",
  "Achird",
  "Algieba",
  "Rasalgethi",
  "Alnilam",
]);
const ALLOWED_MODELS = new Set([
  "gemini-3.8-flash-lite-tts",
  "gemini-3.8-flash-tts",
]);
const ALLOWED_PAUSES = new Set(["tight", "short", "medium"]);

const PAUSE_INSTRUCTIONS = {
  tight: "Keep pauses between lines very crisp and brief (around 0.2 seconds).",
  short: "Leave a short, natural pause after each line (around 0.35 seconds).",
  medium: "Leave a clear, measured pause after each line (around 0.6 seconds).",
};

const ALLOWED_EMOTIONS = new Set([
  "auto",
  "excited",
  "friendly",
  "urgent",
  "calm",
  "confident",
]);

const EMOTION_INSTRUCTIONS: Record<string, string> = {
  auto: "",
  excited: "Deliver with bright, excited energy and crisp enthusiasm.",
  friendly: "Deliver warmly like a friendly conversation.",
  urgent: "Deliver urgently with crisp momentum to emphasize a limited-time offer.",
  calm: "Deliver calmly, smoothly, and reassuringly.",
  confident: "Deliver with confident, polished authority.",
};

// Audio TTS requires v1beta (SDK 3.0+ defaults to v1).
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

const textAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

// Simple sliding-window in-memory rate limiter keyed by client IP
function createRateLimiter(maxRequests: number, windowMs: number) {
  const buckets = new Map<string, number[]>();
  const cleanup = setInterval(() => {
    const cutoff = Date.now() - windowMs;
    for (const [key, timestamps] of buckets.entries()) {
      const fresh = timestamps.filter((t) => t > cutoff);
      if (fresh.length === 0) buckets.delete(key);
      else buckets.set(key, fresh);
    }
  }, Math.max(30_000, windowMs));
  cleanup.unref?.();

  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const ip = (req.ip || req.socket.remoteAddress || "unknown").toString();
    const now = Date.now();
    const cutoff = now - windowMs;
    const recent = (buckets.get(ip) || []).filter((t) => t > cutoff);

    if (recent.length >= maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((recent[0] + windowMs - now) / 1000));
      res.setHeader("Retry-After", String(retryAfterSec));
      res.status(429).json({
        error: `Too many requests. Please wait ${retryAfterSec}s before trying again.`,
      });
      return;
    }

    recent.push(now);
    buckets.set(ip, recent);
    next();
  };
}

function parseWavMetadata(buffer: Buffer) {
  if (buffer.length < 44) {
    return null;
  }
  const riff = buffer.toString("ascii", 0, 4);
  const wave = buffer.toString("ascii", 8, 12);
  if (riff !== "RIFF" || wave !== "WAVE") {
    return null;
  }

  let offset = 12;
  let channels = 1;
  let sampleRate = 24000;
  let bitsPerSample = 16;
  let dataSize = 0;

  while (offset + 8 <= buffer.length) {
    const chunkId = buffer.toString("ascii", offset, offset + 4);
    const chunkSize = buffer.readUInt32LE(offset + 4);
    const chunkStart = offset + 8;

    if (chunkId === "fmt " && chunkSize >= 16 && chunkStart + 16 <= buffer.length) {
      channels = buffer.readUInt16LE(chunkStart + 2);
      sampleRate = buffer.readUInt32LE(chunkStart + 4);
      bitsPerSample = buffer.readUInt16LE(chunkStart + 14);
    } else if (chunkId === "data") {
      dataSize = Math.min(chunkSize, Math.max(0, buffer.length - chunkStart));
      break;
    }

    offset = chunkStart + chunkSize + (chunkSize % 2);
  }

  const byteRate = sampleRate * channels * (bitsPerSample / 8);
  const durationSeconds = byteRate > 0 ? dataSize / byteRate : 0;

  return {
    channels,
    sampleRate,
    bitsPerSample,
    dataSize,
    durationSeconds,
  };
}

const ALLOWED_SCRIPT_LANGUAGES = new Set(["ta", "en", "mix"]);
const ALLOWED_VIDEO_TYPES = new Set([
  "ad",
  "youtube",
  "short",
  "explainer",
  "tutorial",
  "demo",
  "story",
  "documentary",
  "invitation",
  "custom",
]);

const VIDEO_TYPE_PROMPT_LABELS: Record<string, string> = {
  ad: "promotional ad",
  youtube: "podcast or channel episode",
  short: "short audio clip",
  explainer: "explainer narration",
  tutorial: "step-by-step tutorial",
  demo: "product walkthrough",
  story: "narrative story",
  documentary: "documentary narration",
  invitation: "event invitation",
  custom: "custom audio",
};

const ACCENT_DESCRIPTIONS: Record<string, string> = {
  "en-IN": "natural Indian English accent",
  "en-US": "natural American English accent",
  "en-GB": "natural British English accent",
  "ta-IN": "natural Tamil Nadu accent",
  "ta-SG": "natural Singapore Tamil accent",
};

function getDefaultStyleForLanguage(
  language: string,
  scriptLanguage: string,
  videoType = "ad",
  customVideoType = ""
): string {
  const formatDesc =
    videoType === "custom" && customVideoType.trim()
      ? `${customVideoType.trim()} audio`
      : VIDEO_TYPE_PROMPT_LABELS[videoType] || "voiceover";
  const isEnglish = scriptLanguage === "en" || language.startsWith("en-");
  if (isEnglish) {
    const accent = ACCENT_DESCRIPTIONS[language] || "natural, clear English accent";
    return `Natural, conversational, confident English voiceover for a ${formatDesc}, using a ${accent}. Keep pacing clear, warm, and engaging.`;
  }
  if (scriptLanguage === "ta") {
    const accent = ACCENT_DESCRIPTIONS[language] || "natural Tamil Nadu accent";
    return `Natural, everyday spoken Tamil with a ${accent}, friendly and confident tone voicing a ${formatDesc}. Keep pacing clear and engaging.`;
  }
  return `Natural, everyday spoken Tamil mixed smoothly with common English words, friendly and confident tone voicing a ${formatDesc}. Say English words the way Tamil speakers normally do. Keep delivery clear and engaging.`;
}

function containsTamilStyleInstruction(text: string): boolean {
  return /\btamil\b|\btanglish\b|\btamil nadu\b/i.test(text);
}

function normalizeStyleDirection(
  direction: unknown,
  pauseStyle: string,
  targetSeconds: number,
  isSingleLine: boolean,
  emotion: string,
  language: string,
  scriptLanguage: string,
  videoType = "ad",
  customVideoType = ""
): string {
  const isEnglish = scriptLanguage === "en" || language.startsWith("en-");
  const raw = typeof direction === "string" ? direction.trim() : "";

  // Never send Tamil instructions when generating English audio
  const base =
    raw.length > 0 && !(isEnglish && containsTamilStyleInstruction(raw))
      ? raw
      : getDefaultStyleForLanguage(language, scriptLanguage, videoType, customVideoType);

  const emotionHint = EMOTION_INSTRUCTIONS[emotion] || "";

  if (isSingleLine) {
    return [base, emotionHint, "Read only this single line clearly and energetically."]
      .filter(Boolean)
      .join(" ");
  }

  const pauseHint =
    PAUSE_INSTRUCTIONS[pauseStyle as keyof typeof PAUSE_INSTRUCTIONS] ||
    PAUSE_INSTRUCTIONS.short;
  const targetHint =
    Number.isFinite(targetSeconds) && targetSeconds >= 3 && targetSeconds <= 1800
      ? `Aim for a total length of about ${Math.round(targetSeconds)} seconds.`
      : "";

  return [base, emotionHint, pauseHint, targetHint, "Read only the script."]
    .filter(Boolean)
    .join(" ");
}

function extractErrorStatus(error: unknown): number | undefined {
  if (error && typeof error === "object") {
    const rec = error as Record<string, unknown>;
    if (typeof rec.status === "number") return rec.status;
    if (typeof rec.code === "number") return rec.code;
  }
  return undefined;
}

function extractErrorMessage(error: unknown): string {
  if (!error) return "Failed to generate audio.";
  const status = extractErrorStatus(error);
  const rawMessage =
    error instanceof Error
      ? error.message
      : typeof error === "object" && "message" in error
      ? String((error as Record<string, unknown>).message)
      : String(error);

  if (status === 403 || rawMessage.includes("PERMISSION_DENIED") || rawMessage.includes("API_KEY_INVALID")) {
    return "Gemini API key is invalid or missing permissions. Please verify your key in Settings > Secrets.";
  }
  if (status === 429 || rawMessage.includes("RESOURCE_EXHAUSTED")) {
    return "API quota limit reached for the selected TTS engine. Try switching Engine to Persona Design, wait a moment, or check your billing-enabled key in Settings > Secrets.";
  }
  if (status === 404 || rawMessage.includes("NOT_FOUND")) {
    return "The selected Gemini TTS model was not found on the v1beta endpoint. Please try the Standard TTS engine.";
  }
  return rawMessage.length > 260 ? `${rawMessage.slice(0, 257)}...` : rawMessage;
}

const app = express();
app.set("trust proxy", 1);
app.use(express.json({ limit: "1mb" }));

const ttsRateLimiter = createRateLimiter(30, 60_000);
const aiTextRateLimiter = createRateLimiter(15, 60_000);
const reviewCreateRateLimiter = createRateLimiter(12, 60_000);
const reviewInteractRateLimiter = createRateLimiter(30, 60_000);
const authRateLimiter = createRateLimiter(15, 60_000);

function hasValidAuthCookie(req: express.Request): boolean {
  const cookies = parseCookieHeader(req.headers.cookie);
  return verifySessionToken(cookies[SESSION_COOKIE_NAME]);
}

// Public health check (reports service readiness and whether current device session is logged in)
app.get("/api/health", (req, res) => {
  const status = getAuthStatus();
  res.setHeader("Cache-Control", "no-store");
  res.json({
    ok: true,
    configured: Boolean(process.env.GEMINI_API_KEY),
    auth: {
      ...status,
      authenticated: hasValidAuthCookie(req),
    },
  });
});

// Login & one-time first-run password claim (only active when STUDIO_PASSWORD isn't configured yet)
app.post("/api/auth/login", authRateLimiter, (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (!isAllowedCookieMutation(req.headers)) {
    res.status(403).json({ error: "Cross-site login request blocked." });
    return;
  }

  const status = getAuthStatus();
  if (status.setupRequired) {
    res.status(400).json({ error: "No studio password is set yet. Create one first." });
    return;
  }

  const body =
    req.body && typeof req.body === "object" ? (req.body as Record<string, unknown>) : {};
  const password = typeof body.password === "string" ? body.password : "";
  const remember = body.remember !== false;

  if (!verifyLoginPassword(password)) {
    res.status(401).json({ error: "Incorrect password." });
    return;
  }

  const token = createSessionToken({ remember });
  res.setHeader("Set-Cookie", buildSessionSetCookieHeader(token, { remember }));
  res.json({ ok: true, authenticated: true });
});

app.post("/api/auth/setup", authRateLimiter, (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (!isAllowedCookieMutation(req.headers)) {
    res.status(403).json({ error: "Cross-site setup request blocked." });
    return;
  }

  const body =
    req.body && typeof req.body === "object" ? (req.body as Record<string, unknown>) : {};
  const password = typeof body.password === "string" ? body.password : "";
  const remember = body.remember !== false;

  const claimed = claimInitialPassword(password);
  if (!claimed.ok) {
    res.status(claimed.status).json({ error: claimed.error });
    return;
  }

  const token = createSessionToken({ remember });
  res.setHeader("Set-Cookie", buildSessionSetCookieHeader(token, { remember }));
  res.json({ ok: true, authenticated: true });
});

// Enforce valid login on EVERY remaining /api/* route
app.use("/api", (req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  if (!hasValidAuthCookie(req)) {
    res.status(401).json({ error: "Authentication required. Please log in." });
    return;
  }
  const method = req.method.toUpperCase();
  if (
    (method === "POST" || method === "PUT" || method === "PATCH" || method === "DELETE") &&
    !isAllowedCookieMutation(req.headers)
  ) {
    res.status(403).json({ error: "Cross-site request blocked." });
    return;
  }
  next();
});

app.get("/api/auth/session", (_req, res) => {
  res.json({ ok: true, authenticated: true });
});

app.post("/api/auth/logout", (_req, res) => {
  res.setHeader("Set-Cookie", buildClearSessionSetCookieHeader());
  res.json({ ok: true, authenticated: false });
});

app.post("/api/tts/generate", ttsRateLimiter, async (req, res) => {
  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({
      error: "GEMINI_API_KEY is not configured on the server. Please add your key in Settings > Secrets.",
    });
    return;
  }

  const body =
    req.body && typeof req.body === "object"
      ? (req.body as Record<string, unknown>)
      : {};
  const rawScript = typeof body.script === "string" ? body.script.trim() : "";
  if (!rawScript) {
    res.status(400).json({ error: "Script text cannot be empty." });
    return;
  }
  if (rawScript.length > 6000) {
    res.status(400).json({ error: "Section is too long (maximum 6,000 characters per request)." });
    return;
  }

  const voice =
    typeof body.voice === "string" && ALLOWED_VOICES.has(body.voice)
      ? body.voice
      : "Kore";
  const model =
    typeof body.model === "string" && ALLOWED_MODELS.has(body.model)
      ? body.model
      : "gemini-3.8-flash-lite-tts";
  const pauseStyle =
    typeof body.pauseStyle === "string" && ALLOWED_PAUSES.has(body.pauseStyle)
      ? body.pauseStyle
      : "short";
  const language =
    typeof body.language === "string" && /^[a-z]{2,3}(-[A-Z]{2})?$/.test(body.language.trim())
      ? body.language.trim()
      : "ta-IN";
  const scriptLanguage =
    typeof body.scriptLanguage === "string" && ALLOWED_SCRIPT_LANGUAGES.has(body.scriptLanguage)
      ? body.scriptLanguage
      : language.startsWith("en-")
      ? "en"
      : "mix";
  const targetSeconds =
    typeof body.targetSeconds === "number" && Number.isFinite(body.targetSeconds)
      ? Math.min(1800, Math.max(3, body.targetSeconds))
      : 25;
  const emotion =
    typeof body.emotion === "string" && ALLOWED_EMOTIONS.has(body.emotion)
      ? body.emotion
      : "auto";
  const isSingleLine = Boolean(body.isSingleLine);
  const videoType =
    typeof body.videoType === "string" && ALLOWED_VIDEO_TYPES.has(body.videoType)
      ? body.videoType
      : "ad";
  const customVideoType =
    typeof body.customVideoType === "string" ? body.customVideoType.trim().slice(0, 60) : "";

  const styleDirection = normalizeStyleDirection(
    body.styleDirection,
    pauseStyle,
    targetSeconds,
    isSingleLine,
    emotion,
    language,
    scriptLanguage,
    videoType,
    customVideoType
  );

  try {
    const interaction =
      model === "gemini-3.8-flash-tts"
        ? await audioAi.interactions.create({
            model: "gemini-3.8-flash-tts",
            input: [
              {
                type: "text" as const,
                text: rawScript,
                annotations: [
                  {
                    type: "speech_metadata" as const,
                    speaker: "Narrator",
                    style: styleDirection,
                  },
                ],
              },
            ],
            response_format: { type: "audio" as const },
            generation_config: {
              speech_config: {
                speakers: [
                  {
                    speaker: "Narrator",
                    voice,
                  },
                ],
              },
            } as Record<string, unknown>,
            store: false,
          })
        : await audioAi.interactions.create({
            model: "gemini-3.8-flash-lite-tts",
            input: [
              {
                type: "text" as const,
                text: rawScript,
                annotations: [
                  {
                    type: "speech_metadata" as const,
                    style: styleDirection,
                  },
                ],
              },
            ],
            response_format: { type: "audio" as const },
            generation_config: {
              speech_config: [
                {
                  language,
                  voice,
                },
              ],
            } as Record<string, unknown>,
            store: false,
          });

    const audio = interaction?.output_audio;

    if (!audio?.data) {
      res.status(502).json({
        error: "Gemini did not return audio data for this request. Please try again or switch engine.",
      });
      return;
    }

    const wavBuffer = Buffer.from(audio.data, "base64");
    const wavMeta = parseWavMetadata(wavBuffer);

    res.json({
      audioBase64: audio.data,
      mimeType: audio.mime_type || "audio/wav",
      byteLength: wavBuffer.length,
      durationSeconds: wavMeta?.durationSeconds ?? null,
      sampleRate: wavMeta?.sampleRate ?? 24000,
      channels: wavMeta?.channels ?? 1,
      bitsPerSample: wavMeta?.bitsPerSample ?? 16,
      voice,
      model,
      language,
    });
  } catch (error) {
    console.error("TTS generation error:", error);
    const code = extractErrorStatus(error);
    const status =
      code === 400 || code === 403 || code === 404 || code === 429 ? code : 500;
    res.status(status).json({ error: extractErrorMessage(error) });
  }
});

app.post("/api/ai/scripts", aiTextRateLimiter, async (req, res) => {
  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({
      error: "GEMINI_API_KEY is not configured on the server. Please add your key in Settings > Secrets.",
    });
    return;
  }

  const body =
    req.body && typeof req.body === "object"
      ? (req.body as Record<string, unknown>)
      : {};
  const videoType =
    typeof body.videoType === "string" && ALLOWED_VIDEO_TYPES.has(body.videoType)
      ? body.videoType
      : "ad";
  const customVideoType =
    typeof body.customVideoType === "string" ? body.customVideoType.trim().slice(0, 60) : "";
  const topicRaw = typeof body.topic === "string" ? body.topic.trim().slice(0, 140) : "";
  const businessType =
    typeof body.businessType === "string" ? body.businessType.trim().slice(0, 140) : "";
  const topic = topicRaw || businessType;
  const offer =
    typeof body.offer === "string" ? body.offer.trim().slice(0, 160) : "";
  const deadline =
    typeof body.deadline === "string" ? body.deadline.trim().slice(0, 100) : "";
  const details =
    typeof body.details === "string" ? body.details.trim().slice(0, 260) : "";
  const cta =
    typeof body.cta === "string" ? body.cta.trim().slice(0, 140) : "";
  const targetSeconds =
    typeof body.targetSeconds === "number" && Number.isFinite(body.targetSeconds)
      ? Math.min(1800, Math.max(10, Math.round(body.targetSeconds)))
      : 30;

  if (!topic) {
    res.status(400).json({ error: "Topic or business name is required." });
    return;
  }
  if (videoType === "ad" && !offer) {
    res.status(400).json({ error: "Offer / message is required for Ad scripts." });
    return;
  }

  const scriptLanguage =
    typeof body.scriptLanguage === "string" && ALLOWED_SCRIPT_LANGUAGES.has(body.scriptLanguage)
      ? body.scriptLanguage
      : "mix";
  const locale =
    typeof body.language === "string" && /^[a-z]{2,3}(-[A-Z]{2})?$/.test(body.language.trim())
      ? body.language.trim()
      : scriptLanguage === "en"
      ? "en-IN"
      : "ta-IN";

  const lineTarget = Math.max(4, Math.min(48, Math.round(targetSeconds / 4)));
  const formatLabel =
    videoType === "custom" && customVideoType
      ? `${customVideoType} audio`
      : VIDEO_TYPE_PROMPT_LABELS[videoType] || "audio";

  const langPrompt =
    scriptLanguage === "en"
      ? `Write exactly 3 distinct spoken voiceover scripts for a ${formatLabel} in crisp, natural spoken English (${ACCENT_DESCRIPTIONS[locale] || "conversational modern English"}). Do NOT include any Tamil text.`
      : scriptLanguage === "ta"
      ? `Write exactly 3 distinct spoken voiceover scripts for a ${formatLabel} in natural, everyday spoken Tamil script (${ACCENT_DESCRIPTIONS[locale] || "Tamil Nadu spoken style"}). Keep English words to a minimum, preferring natural Tamil equivalents.`
      : `Write exactly 3 distinct spoken voiceover scripts for a ${formatLabel} in natural, everyday spoken Tamil mixed with common English words (using Tamil script for Tamil words and English spelling for familiar English terms).`;

  const systemInstruction =
    scriptLanguage === "en"
      ? `You are a senior audio scriptwriter crafting natural ${formatLabel} voiceovers. Return clean JSON matching the requested schema. Scripts must read naturally aloud in spoken English without stage directions or emojis.`
      : scriptLanguage === "ta"
      ? `You are a senior Tamil audio scriptwriter crafting natural ${formatLabel} voiceovers. Return clean JSON matching the requested schema. Scripts must read naturally aloud in spoken Tamil without stage directions or emojis.`
      : `You are a senior Tamil Nadu audio scriptwriter crafting natural ${formatLabel} voiceovers. Return clean JSON matching the requested schema. Scripts must read naturally aloud in spoken Tamil-English mix without stage directions or emojis.`;

  try {
    const promptLines = [
      langPrompt,
      `Audio format: ${formatLabel}`,
      `${videoType === "ad" ? "Brand / business" : "Topic / subject"}: ${topic}`,
      videoType === "ad" ? `Offer: ${offer}` : "",
      videoType === "ad" && deadline ? `Deadline: ${deadline}` : "",
      details ? `Key points / angle: ${details}` : "",
      cta ? `Call to action / closing: ${cta}` : "",
      `Target length: about ${targetSeconds} seconds (~${lineTarget} spoken lines per script).`,
      `Rules: Keep each line natural for voiceover narration, tailored specifically to a ${formatLabel}, and ready to read aloud verbatim (no stage directions, no speaker labels, no emojis).`,
    ].filter(Boolean);
    const prompt = promptLines.join("\n");

    const interaction = await textAi.interactions.create({
      model: "gemini-helium",
      input: prompt,
      system_instruction: systemInstruction,
      store: false,
      response_format: {
        type: "text" as const,
        mime_type: "application/json" as const,
        schema: {
          type: "array",
          items: {
            type: "object",
            properties: {
              title: { type: "string" },
              hook: { type: "string" },
              lines: {
                type: "array",
                items: { type: "string" },
              },
              estimatedSeconds: { type: "number" },
            },
            required: ["title", "hook", "lines", "estimatedSeconds"],
          },
        },
      },
    });

    const raw = interaction.output_text?.trim() || "[]";
    const parsed = JSON.parse(raw) as unknown;
    const scripts = Array.isArray(parsed)
      ? parsed.slice(0, 3).map((item, idx) => {
          const rec = item && typeof item === "object" ? (item as Record<string, unknown>) : {};
          const lines = Array.isArray(rec.lines)
            ? rec.lines
                .map((l) => (typeof l === "string" ? l.trim() : ""))
                .filter(Boolean)
                .slice(0, 60)
            : [];
          return {
            title:
              typeof rec.title === "string" && rec.title.trim()
                ? rec.title.trim()
                : `Script Option ${idx + 1}`,
            hook:
              typeof rec.hook === "string" && rec.hook.trim()
                ? rec.hook.trim()
                : lines[0] || "",
            lines,
            estimatedSeconds:
              typeof rec.estimatedSeconds === "number" && Number.isFinite(rec.estimatedSeconds)
                ? Math.round(rec.estimatedSeconds)
                : targetSeconds,
          };
        })
      : [];

    if (scripts.length === 0 || scripts.every((s) => s.lines.length === 0)) {
      res.status(502).json({ error: "Could not generate valid script options. Please try again." });
      return;
    }

    res.json({ scripts });
  } catch (error) {
    console.error("AI script writer error:", error);
    const code = extractErrorStatus(error);
    const status = code === 400 || code === 403 || code === 404 || code === 429 ? code : 500;
    res.status(status).json({ error: extractErrorMessage(error) });
  }
});

app.post("/api/ai/captions", aiTextRateLimiter, async (req, res) => {
  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({
      error: "GEMINI_API_KEY is not configured on the server. Please add your key in Settings > Secrets.",
    });
    return;
  }

  const body =
    req.body && typeof req.body === "object"
      ? (req.body as Record<string, unknown>)
      : {};
  const script = typeof body.script === "string" ? body.script.trim().slice(0, 6000) : "";
  const brandName =
    typeof body.brandName === "string" ? body.brandName.trim().slice(0, 100) : "";

  if (!script) {
    res.status(400).json({ error: "Script text cannot be empty." });
    return;
  }

  const scriptLanguage =
    typeof body.scriptLanguage === "string" && ALLOWED_SCRIPT_LANGUAGES.has(body.scriptLanguage)
      ? body.scriptLanguage
      : "mix";
  const videoType =
    typeof body.videoType === "string" && ALLOWED_VIDEO_TYPES.has(body.videoType)
      ? body.videoType
      : "ad";
  const customVideoType =
    typeof body.customVideoType === "string" ? body.customVideoType.trim().slice(0, 60) : "";
  const formatLabel =
    videoType === "custom" && customVideoType
      ? `${customVideoType} audio`
      : VIDEO_TYPE_PROMPT_LABELS[videoType] || "audio";

  try {
    const langInstruction =
      scriptLanguage === "en"
        ? `Create an engaging post description/caption and relevant hashtags in crisp, natural English for this ${formatLabel} voiceover script. Do NOT include Tamil text.`
        : scriptLanguage === "ta"
        ? `Create an engaging post description/caption and relevant hashtags in natural spoken Tamil for this ${formatLabel} voiceover script.`
        : `Create an engaging post description/caption and relevant hashtags mixing natural Tamil and English for this ${formatLabel} voiceover script.`;

    const captionSystem =
      scriptLanguage === "en"
        ? "You are an audio content strategist. Return clean JSON matching the schema in natural English."
        : "You are a Tamil audio content strategist. Return clean JSON matching the schema.";

    const prompt = [
      langInstruction,
      brandName ? `Brand / channel: ${brandName}` : "",
      `Script:\n${script}`,
      "Include: a punchy shortHook line, a concise natural caption, a clear cta line, and 10 to 15 targeted hashtags (without duplicating # symbols inside each tag text if already formatted as #tag).",
    ]
      .filter(Boolean)
      .join("\n\n");

    const interaction = await textAi.interactions.create({
      model: "gemini-helium",
      input: prompt,
      system_instruction: captionSystem,
      store: false,
      response_format: {
        type: "text" as const,
        mime_type: "application/json" as const,
        schema: {
          type: "object",
          properties: {
            shortHook: { type: "string" },
            caption: { type: "string" },
            cta: { type: "string" },
            hashtags: {
              type: "array",
              items: { type: "string" },
            },
          },
          required: ["shortHook", "caption", "cta", "hashtags"],
        },
      },
    });

    const raw = interaction.output_text?.trim() || "{}";
    const rec = JSON.parse(raw) as Record<string, unknown>;
    const hashtags = Array.isArray(rec.hashtags)
      ? rec.hashtags
          .map((h) => {
            if (typeof h !== "string") return "";
            const cleaned = h.trim().replace(/\s+/g, "");
            if (!cleaned) return "";
            return cleaned.startsWith("#") ? cleaned : `#${cleaned}`;
          })
          .filter(Boolean)
          .slice(0, 20)
      : [];

    res.json({
      shortHook: typeof rec.shortHook === "string" ? rec.shortHook.trim() : "",
      caption: typeof rec.caption === "string" ? rec.caption.trim() : "",
      cta: typeof rec.cta === "string" ? rec.cta.trim() : "",
      hashtags,
    });
  } catch (error) {
    console.error("AI caption generator error:", error);
    const code = extractErrorStatus(error);
    const status = code === 400 || code === 403 || code === 404 || code === 429 ? code : 500;
    res.status(status).json({ error: extractErrorMessage(error) });
  }
});

app.post("/api/ai/translate", aiTextRateLimiter, async (req, res) => {
  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({
      error: "GEMINI_API_KEY is not configured on the server. Please add your key in Settings > Secrets.",
    });
    return;
  }

  const body =
    req.body && typeof req.body === "object"
      ? (req.body as Record<string, unknown>)
      : {};
  const rawLines = Array.isArray(body.lines)
    ? body.lines
        .map((l) => (typeof l === "string" ? l.trim() : ""))
        .filter((l) => l.length > 0)
        .slice(0, 80)
    : [];
  const targetLanguage =
    typeof body.targetLanguage === "string" && ALLOWED_SCRIPT_LANGUAGES.has(body.targetLanguage)
      ? body.targetLanguage
      : "en";

  if (rawLines.length === 0) {
    res.status(400).json({ error: "Provide at least one script line to translate." });
    return;
  }

  const targetDesc =
    targetLanguage === "en"
      ? "crisp, natural, punchy spoken English suitable for a spoken audio voiceover (no Tamil words)"
      : targetLanguage === "ta"
      ? "natural, everyday spoken Tamil script suitable for a spoken audio voiceover"
      : "natural, everyday spoken Tamil mixed with common English words (using Tamil script for Tamil words and English spelling for familiar English terms)";

  try {
    const prompt = [
      `Translate/adapt each numbered voiceover script line below into ${targetDesc}.`,
      "Rules:",
      "- Return the EXACT same number of lines in the same order.",
      "- Preserve brand or product names (e.g. YourBrand), numbers, percentages, dates, and call-to-action keywords accurately.",
      "- Adapt phrasing naturally so it sounds like a native voiceover, not a stiff literal translation.",
      "- Do NOT add line numbers, stage directions, speaker labels, or emojis.",
      "",
      "Lines:",
      ...rawLines.map((l, idx) => `${idx + 1}. ${l}`),
    ].join("\n");

    const interaction = await textAi.interactions.create({
      model: "gemini-helium",
      input: prompt,
      system_instruction:
        "You are an expert bilingual Tamil-English voiceover scriptwriter. Return clean JSON matching the requested schema with exact line count preserved.",
      store: false,
      response_format: {
        type: "text" as const,
        mime_type: "application/json" as const,
        schema: {
          type: "object",
          properties: {
            lines: {
              type: "array",
              items: { type: "string" },
            },
          },
          required: ["lines"],
        },
      },
    });

    const raw = interaction.output_text?.trim() || "{}";
    const parsed = JSON.parse(raw) as { lines?: unknown };
    const translated = Array.isArray(parsed.lines)
      ? parsed.lines
          .map((l) => (typeof l === "string" ? l.trim() : ""))
          .filter(Boolean)
          .slice(0, 80)
      : [];

    if (translated.length === 0) {
      res.status(502).json({ error: "Could not translate script. Please try again." });
      return;
    }

    res.json({ lines: translated, targetLanguage });
  } catch (error) {
    console.error("AI translate error:", error);
    const code = extractErrorStatus(error);
    const status = code === 400 || code === 403 || code === 404 || code === 429 ? code : 500;
    res.status(status).json({ error: extractErrorMessage(error) });
  }
});

// Client Review Links (read-only playback + approve/comment; no editor or Gemini key access)
app.post(
  "/api/reviews",
  reviewCreateRateLimiter,
  express.json({ limit: "16mb" }),
  (req, res) => {
    const body =
      req.body && typeof req.body === "object"
        ? (req.body as Record<string, unknown>)
        : {};
    const title = typeof body.title === "string" ? body.title.trim().slice(0, 120) : "";
    const brandName =
      typeof body.brandName === "string" ? body.brandName.trim().slice(0, 100) : "";
    const languageLabel =
      typeof body.languageLabel === "string" ? body.languageLabel.trim().slice(0, 60) : "English";
    const voice = typeof body.voice === "string" ? body.voice.trim().slice(0, 40) : "Kore";
    const durationSeconds =
      typeof body.durationSeconds === "number" && Number.isFinite(body.durationSeconds)
        ? Math.max(0, Math.min(600, body.durationSeconds))
        : 0;
    const scriptLines = Array.isArray(body.scriptLines)
      ? body.scriptLines
          .map((l) => (typeof l === "string" ? l.trim().slice(0, 400) : ""))
          .filter(Boolean)
          .slice(0, 40)
      : [];
    const audioBase64 = typeof body.audioBase64 === "string" ? body.audioBase64 : "";

    if (!title || !audioBase64) {
      res.status(400).json({ error: "Review title and generated audio are required." });
      return;
    }

    let audioBuffer: Buffer;
    try {
      audioBuffer = Buffer.from(audioBase64, "base64");
    } catch {
      res.status(400).json({ error: "Invalid audio payload." });
      return;
    }
    if (audioBuffer.length < 44 || audioBuffer.length > 12 * 1024 * 1024) {
      res.status(400).json({ error: "Audio clip must be between 44 bytes and 12 MB." });
      return;
    }
    const riff = audioBuffer.toString("ascii", 0, 4);
    const wave = audioBuffer.toString("ascii", 8, 12);
    if (riff !== "RIFF" || wave !== "WAVE") {
      res.status(400).json({ error: "Only valid WAV audio clips can be shared for review." });
      return;
    }

    try {
      const { record, ownerToken } = createReview({
        title,
        brandName,
        languageLabel,
        voice,
        durationSeconds,
        scriptLines,
        audioBuffer,
      });
      res.status(201).json({
        id: record.id,
        ownerToken,
        review: toPublicReview(record),
      });
    } catch (err) {
      console.error("Create review error:", err);
      res.status(500).json({ error: "Could not create client review link." });
    }
  }
);

app.get("/api/reviews/:id", (req, res) => {
  const { id } = req.params;
  if (!isValidReviewId(id)) {
    res.status(400).json({ error: "Invalid review link." });
    return;
  }
  const record = getReviewById(id);
  if (!record) {
    res.status(404).json({ error: "Review link not found or expired." });
    return;
  }
  res.json({ review: toPublicReview(record) });
});

app.get("/api/reviews/:id/audio", (req, res) => {
  const { id } = req.params;
  if (!isValidReviewId(id)) {
    res.status(400).json({ error: "Invalid review link." });
    return;
  }
  const record = getReviewById(id);
  if (!record) {
    res.status(404).json({ error: "Audio not found." });
    return;
  }
  const audioPath = getReviewAudioPath(record);
  if (!audioPath) {
    res.status(404).json({ error: "Audio file unavailable." });
    return;
  }
  res.setHeader("Content-Type", "audio/wav");
  res.setHeader("Cache-Control", "private, max-age=3600");
  fs.createReadStream(audioPath).pipe(res);
});

app.post("/api/reviews/:id/comments", reviewInteractRateLimiter, (req, res) => {
  const { id } = req.params;
  if (!isValidReviewId(id)) {
    res.status(400).json({ error: "Invalid review link." });
    return;
  }
  const body =
    req.body && typeof req.body === "object" ? (req.body as Record<string, unknown>) : {};
  const author = typeof body.author === "string" ? body.author.trim().slice(0, 80) : "Client";
  const text = typeof body.text === "string" ? body.text.trim().slice(0, 500) : "";
  if (!text) {
    res.status(400).json({ error: "Comment cannot be empty." });
    return;
  }
  const updated = addReviewComment(id, author, text);
  if (!updated) {
    res.status(404).json({ error: "Review link not found." });
    return;
  }
  res.json({ review: toPublicReview(updated) });
});

app.post("/api/reviews/:id/status", reviewInteractRateLimiter, (req, res) => {
  const { id } = req.params;
  if (!isValidReviewId(id)) {
    res.status(400).json({ error: "Invalid review link." });
    return;
  }
  const body =
    req.body && typeof req.body === "object" ? (req.body as Record<string, unknown>) : {};
  const status = body.status;
  if (status !== "approved" && status !== "changes_requested") {
    res.status(400).json({ error: "Status must be 'approved' or 'changes_requested'." });
    return;
  }
  const updated = updateReviewStatus(id, status);
  if (!updated) {
    res.status(404).json({ error: "Review link not found." });
    return;
  }
  res.json({ review: toPublicReview(updated) });
});

app.delete("/api/reviews/:id", reviewInteractRateLimiter, (req, res) => {
  const { id } = req.params;
  const authHeader = req.headers.authorization || "";
  const ownerToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!isValidReviewId(id) || !ownerToken) {
    res.status(401).json({ error: "Owner authorization required." });
    return;
  }
  const deleted = deleteReviewByOwner(id, ownerToken);
  if (!deleted) {
    res.status(403).json({ error: "Invalid owner token or review not found." });
    return;
  }
  res.json({ ok: true });
});

async function startServer() {
  const isProd = process.env.NODE_ENV === "production";

  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      plugins: [
        {
          name: "disable-hmr-client-ws",
          enforce: "post" as const,
          transform(code: string, id: string) {
            if (id.includes("vite/dist/client/client.mjs")) {
              const transportBlock =
                /const transport = normalizeModuleRunnerTransport\(\(\(\) => \{[\s\S]*?\}\)\(\)\);/;
              if (transportBlock.test(code)) {
                return code.replace(
                  transportBlock,
                  "const transport = { async connect() {}, async disconnect() {}, async send() {}, async invoke() {} };"
                );
              }
            }
            return null;
          },
        },
      ],
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get("*", (_req, res) => {
        res.sendFile(path.join(distDir, "index.html"));
      });
    }
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Voice Studio running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
