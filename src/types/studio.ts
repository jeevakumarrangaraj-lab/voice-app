export type VoiceName =
  | 'Kore'
  | 'Zephyr'
  | 'Leda'
  | 'Aoede'
  | 'Callirrhoe'
  | 'Sulafat'
  | 'Despina'
  | 'Autonoe'
  | 'Puck'
  | 'Fenrir'
  | 'Orus'
  | 'Charon'
  | 'Achird'
  | 'Algieba'
  | 'Rasalgethi'
  | 'Alnilam';

export type VoiceGenderFilter = 'All' | 'Female' | 'Male' | 'Favourites';

export type TtsModel = 'gemini-3.8-flash-lite-tts' | 'gemini-3.8-flash-tts';

export type PauseStyle = 'tight' | 'short' | 'medium';

export type MusicBedType = 'none' | 'soft-ambient' | 'upbeat-reel' | 'custom';

export type GenerationMode = 'single' | 'per-line' | 'sections';

export type StudioStep = 'script' | 'voice' | 'style' | 'export';

export type ThemeMode = 'light' | 'dark';

export type ScriptLanguage = 'ta' | 'en' | 'mix';

export type VideoType =
  | 'ad'
  | 'youtube'
  | 'short'
  | 'explainer'
  | 'tutorial'
  | 'demo'
  | 'story'
  | 'documentary'
  | 'invitation'
  | 'custom';

export type LineEmotion =
  | 'auto'
  | 'excited'
  | 'friendly'
  | 'urgent'
  | 'calm'
  | 'confident';

export type CaptionStyleId =
  | 'bold-box'
  | 'karaoke-glow'
  | 'minimal-clean'
  | 'brand-bar';

export interface VoiceOption {
  id: VoiceName;
  label: string;
  gender: 'Female' | 'Male';
  pitch: string;
  description: string;
  bestFor: string;
  tags: string[];
}

export interface DeliveryPreset {
  id: string;
  label: string;
  description: string;
  direction: string;
  pauseStyle: PauseStyle;
  scriptLanguage?: ScriptLanguage;
  videoTypes?: VideoType[];
}

export interface ScriptTemplate {
  id: string;
  title: string;
  category: string;
  videoType: VideoType;
  targetSeconds: number;
  lines: string[];
  presetId: string;
  scriptLanguage?: ScriptLanguage;
}

export interface ScriptLine {
  id: string;
  text: string;
  estimatedSeconds?: number;
  /** Optional per-line speaker voice for two-voice mode. */
  speakerVoice?: VoiceName;
  /** Optional per-line delivery emotion override. */
  emotion?: LineEmotion;
  /** Optional per-line pause after this line in seconds. */
  pauseAfterSeconds?: number;
}

export interface TimedLineWindow {
  id: string;
  index: number;
  text: string;
  startSeconds: number;
  endSeconds: number;
  durationSeconds: number;
  isExact?: boolean;
}

export interface LineTiming {
  lineId: string;
  text: string;
  startSeconds: number;
  endSeconds: number;
  durationSeconds: number;
}

export interface PronunciationEntry {
  id: string;
  word: string;
  spokenAs: string;
}

export interface BrandKit {
  id: string;
  name: string;
  logoDataUrl: string | null;
  primaryColor: string;
  backgroundColor: string;
  textColor: string;
  voice: VoiceName;
  styleDirection: string;
  dictionary: PronunciationEntry[];
  captionStyle: CaptionStyleId;
}

export interface CustomMusicMeta {
  id: string;
  name: string;
  mimeType: string;
  durationSeconds: number;
  byteLength: number;
}

export interface StudioSettings {
  voice: VoiceName;
  secondaryVoice: VoiceName;
  twoVoiceMode: boolean;
  model: TtsModel;
  language: string;
  scriptLanguage: ScriptLanguage;
  videoType: VideoType;
  customVideoType?: string;
  pauseStyle: PauseStyle;
  targetSeconds: number;
  styleDirection: string;
  musicBed: MusicBedType;
  musicVolume: number;
  autoDuck: boolean;
  duckStrength: number;
  autoTrimSilence: boolean;
  normalizeLoudness: boolean;
  generationMode: GenerationMode;
  captionStyle: CaptionStyleId;
  customMusicId: string | null;
  customMusicName: string | null;
  primaryColor: string;
  backgroundColor: string;
  textColor: string;
  logoDataUrl: string | null;
  exportAspectRatio?: ExportAspectRatio;
  bgZoom?: BgZoomStyle;
  bgTransition?: BgTransitionStyle;
  bgOverlayOpacity?: number;
  keepVideoAudio?: boolean;
  videoAudioVolume?: number;
  duckVideoAudio?: boolean;
  coverHeadline?: string;
}

export interface WavMetadata {
  channels: number;
  sampleRate: number;
  bitsPerSample: number;
  dataOffset: number;
  dataSize: number;
  durationSeconds: number;
}

export interface TakeRecord {
  id: string;
  projectId?: string;
  label: string;
  createdAt: string;
  voice: VoiceName;
  model: TtsModel;
  language: string;
  scriptLanguage?: ScriptLanguage;
  pauseStyle: PauseStyle;
  targetSeconds: number;
  scriptText: string;
  lineCount: number;
  durationSeconds: number;
  sampleRate: number;
  channels: number;
  bitsPerSample: number;
  byteLength: number;
  mimeType: string;
  isSingleLine: boolean;
  /** Matched strictly by stable ScriptLine.id instead of array index. */
  lineId?: string;
  lineIndex?: number;
  /** Signature of text + voice + style + model + emotion + pause when generated. */
  previewSignature?: string;
  /** Exact per-line timings captured when generated line-by-line or stitched. */
  lineTimings?: LineTiming[];
  /** Generated SRT subtitle text persisted alongside the take. */
  srtText?: string;
  peaks: number[];
  audioBase64?: string;
}

export interface CachedVoiceSample {
  cacheKey: string;
  voice: VoiceName;
  model: TtsModel;
  language: string;
  audioBase64: string;
  mimeType: string;
  durationSeconds: number;
  createdAt: string;
}

export interface ProjectRecord {
  id: string;
  name: string;
  updatedAt: string;
  scriptLanguage?: ScriptLanguage;
  videoType?: VideoType;
  customVideoType?: string;
  lines: ScriptLine[];
  settings: StudioSettings;
  dictionary: PronunciationEntry[];
  brandKitId: string | null;
}

export interface AiScriptOption {
  title: string;
  hook: string;
  lines: string[];
  estimatedSeconds: number;
}

export interface InstagramCaptionResult {
  caption: string;
  shortHook: string;
  cta: string;
  hashtags: string[];
}

export type ExportAspectRatio = '9:16' | '16:9' | '4:5' | '1:1';

export type BgZoomStyle = 'none' | 'zoom-in' | 'zoom-out' | 'ken-burns';

export type BgTransitionStyle = 'crossfade' | 'slide' | 'none';

export interface BackgroundMediaItem {
  id: string;
  kind: 'image' | 'video';
  name: string;
  mimeType: string;
  dataUrl: string;
  durationSeconds?: number;
}

export interface ScriptSection {
  id: string;
  index: number;
  title: string;
  lines: ScriptLine[];
  text: string;
  charCount: number;
  estimatedSeconds: number;
}

export type SectionStatus = 'pending' | 'generating' | 'done' | 'error';

export interface SectionGenerationState {
  section: ScriptSection;
  status: SectionStatus;
  error?: string;
  durationSeconds?: number;
  audioBase64?: string;
}

export interface ReviewComment {
  id: string;
  author: string;
  text: string;
  createdAt: string;
}

export interface ReviewSummary {
  id: string;
  title: string;
  brandName: string;
  languageLabel: string;
  voice: string;
  durationSeconds: number;
  scriptLines: string[];
  status: 'pending' | 'approved' | 'changes_requested';
  comments: ReviewComment[];
  createdAt: string;
  approvedAt?: string;
}

export interface CreatedReviewLink {
  id: string;
  ownerToken: string;
  title: string;
  reviewUrl: string;
  createdAt: string;
  status: 'pending' | 'approved' | 'changes_requested';
  commentsCount: number;
}

export interface DailyUsageStats {
  date: string;
  ttsRequests: number;
  aiRequests: number;
}

export interface PreExportIssue {
  id: string;
  severity: 'warning' | 'error';
  title: string;
  detail: string;
}

export interface BackupPayload {
  version: number;
  exportedAt: string;
  app: 'voice-studio' | 'ad-voice-studio';
  projects: ProjectRecord[];
  brandKits: BrandKit[];
  favourites: VoiceName[];
}

export interface BulkCsvRow {
  id: string;
  businessName: string;
  offer: string;
  deadline?: string;
  cta?: string;
  status: 'pending' | 'generating' | 'done' | 'error';
  error?: string;
  durationSeconds?: number;
  audioBase64?: string;
  scriptText?: string;
  filename?: string;
}

