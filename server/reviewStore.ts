import crypto from "crypto";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const BASE_DIR = path.resolve(__dirname, "..", "data", "reviews");
const INDEX_FILE = path.resolve(BASE_DIR, "index.json");
const SAFE_ID_RE = /^[A-Za-z0-9_-]{12,48}$/;
const MAX_REVIEWS = 50;
const MAX_COMMENTS_PER_REVIEW = 100;

export interface StoredReviewComment {
  id: string;
  author: string;
  text: string;
  createdAt: string;
}

export interface StoredReviewRecord {
  id: string;
  ownerTokenHash: string;
  title: string;
  brandName: string;
  languageLabel: string;
  voice: string;
  durationSeconds: number;
  scriptLines: string[];
  status: "pending" | "approved" | "changes_requested";
  comments: StoredReviewComment[];
  createdAt: string;
  approvedAt?: string;
  audioFile: string;
}

function ensureStoreDir(): void {
  if (!fs.existsSync(BASE_DIR)) {
    fs.mkdirSync(BASE_DIR, { recursive: true });
  }
}

function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function safeAudioPath(filename: string): string | null {
  const base = path.basename(filename);
  const resolved = path.resolve(BASE_DIR, base);
  if (!resolved.startsWith(BASE_DIR + path.sep)) return null;
  return resolved;
}

function readIndex(): StoredReviewRecord[] {
  ensureStoreDir();
  if (!fs.existsSync(INDEX_FILE)) return [];
  try {
    const raw = fs.readFileSync(INDEX_FILE, "utf8");
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as StoredReviewRecord[]) : [];
  } catch {
    return [];
  }
}

function writeIndex(records: StoredReviewRecord[]): void {
  ensureStoreDir();
  const tmpFile = path.resolve(BASE_DIR, `index.${process.pid}.${Date.now()}.tmp`);
  fs.writeFileSync(tmpFile, JSON.stringify(records, null, 2), "utf8");
  fs.renameSync(tmpFile, INDEX_FILE);
}

export function isValidReviewId(id: unknown): id is string {
  return typeof id === "string" && SAFE_ID_RE.test(id);
}

export function toPublicReview(record: StoredReviewRecord) {
  return {
    id: record.id,
    title: record.title,
    brandName: record.brandName,
    languageLabel: record.languageLabel,
    voice: record.voice,
    durationSeconds: record.durationSeconds,
    scriptLines: record.scriptLines,
    status: record.status,
    comments: record.comments,
    createdAt: record.createdAt,
    approvedAt: record.approvedAt,
  };
}

export function createReview(params: {
  title: string;
  brandName: string;
  languageLabel: string;
  voice: string;
  durationSeconds: number;
  scriptLines: string[];
  audioBuffer: Buffer;
}) {
  ensureStoreDir();
  const id = crypto.randomBytes(16).toString("base64url");
  const ownerToken = crypto.randomBytes(24).toString("base64url");
  const audioFile = `${id}.wav`;
  const targetAudioPath = safeAudioPath(audioFile);
  if (!targetAudioPath) {
    throw new Error("Invalid audio storage path.");
  }

  fs.writeFileSync(targetAudioPath, params.audioBuffer);

  const record: StoredReviewRecord = {
    id,
    ownerTokenHash: hashToken(ownerToken),
    title: params.title,
    brandName: params.brandName,
    languageLabel: params.languageLabel,
    voice: params.voice,
    durationSeconds: params.durationSeconds,
    scriptLines: params.scriptLines,
    status: "pending",
    comments: [],
    createdAt: new Date().toISOString(),
    audioFile,
  };

  let records = readIndex();
  records.unshift(record);
  if (records.length > MAX_REVIEWS) {
    const evicted = records.slice(MAX_REVIEWS);
    records = records.slice(0, MAX_REVIEWS);
    for (const old of evicted) {
      const oldPath = safeAudioPath(old.audioFile);
      if (oldPath && fs.existsSync(oldPath)) {
        try {
          fs.unlinkSync(oldPath);
        } catch {
          // Ignore cleanup errors
        }
      }
    }
  }
  writeIndex(records);

  return { record, ownerToken };
}

export function getReviewById(id: string): StoredReviewRecord | null {
  if (!isValidReviewId(id)) return null;
  return readIndex().find((r) => r.id === id) ?? null;
}

export function getReviewAudioPath(record: StoredReviewRecord): string | null {
  const filePath = safeAudioPath(record.audioFile);
  if (!filePath || !fs.existsSync(filePath)) return null;
  return filePath;
}

export function addReviewComment(
  id: string,
  author: string,
  text: string
): StoredReviewRecord | null {
  if (!isValidReviewId(id)) return null;
  const records = readIndex();
  const idx = records.findIndex((r) => r.id === id);
  if (idx < 0) return null;

  const comment: StoredReviewComment = {
    id: crypto.randomBytes(6).toString("hex"),
    author: author.trim().slice(0, 80) || "Client",
    text: text.trim().slice(0, 500),
    createdAt: new Date().toISOString(),
  };

  const updated = {
    ...records[idx],
    comments: [...records[idx].comments.slice(-(MAX_COMMENTS_PER_REVIEW - 1)), comment],
  };
  records[idx] = updated;
  writeIndex(records);
  return updated;
}

export function updateReviewStatus(
  id: string,
  status: "approved" | "changes_requested"
): StoredReviewRecord | null {
  if (!isValidReviewId(id)) return null;
  const records = readIndex();
  const idx = records.findIndex((r) => r.id === id);
  if (idx < 0) return null;

  const updated: StoredReviewRecord = {
    ...records[idx],
    status,
    approvedAt: status === "approved" ? new Date().toISOString() : undefined,
  };
  records[idx] = updated;
  writeIndex(records);
  return updated;
}

export function deleteReviewByOwner(id: string, ownerToken: string): boolean {
  if (!isValidReviewId(id) || !ownerToken) return false;
  const records = readIndex();
  const idx = records.findIndex((r) => r.id === id);
  if (idx < 0) return false;

  const expected = Buffer.from(records[idx].ownerTokenHash, "hex");
  const actual = Buffer.from(hashToken(ownerToken), "hex");
  if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
    return false;
  }

  const audioPath = safeAudioPath(records[idx].audioFile);
  if (audioPath && fs.existsSync(audioPath)) {
    try {
      fs.unlinkSync(audioPath);
    } catch {
      // Ignore cleanup errors
    }
  }
  records.splice(idx, 1);
  writeIndex(records);
  return true;
}
