import type {
  BrandKit,
  CaptionStyleId,
  DeliveryPreset,
  LineEmotion,
  LineTiming,
  PauseStyle,
  ScriptLanguage,
  ScriptLine,
  ScriptTemplate,
  StudioSettings,
  TakeRecord,
  TimedLineWindow,
  VideoType,
  VoiceOption,
} from '../types/studio';
import { DEFAULT_PRONUNCIATION_DICTIONARY } from './pronunciation';
import { getVideoTypeMeta } from './videoTypeConfig';

export const DEFAULT_SCRIPT_LINES: string[] = [];

export const SCRIPT_LANGUAGE_OPTIONS: {
  id: ScriptLanguage;
  label: string;
  shortLabel: string;
  defaultLocale: string;
}[] = [
  { id: 'ta', label: 'Tamil', shortLabel: 'Tamil', defaultLocale: 'ta-IN' },
  { id: 'en', label: 'English', shortLabel: 'English', defaultLocale: 'en-IN' },
  { id: 'mix', label: 'Tamil-English mix', shortLabel: 'Mix', defaultLocale: 'ta-IN' },
];

export interface AccentOption {
  id: string;
  label: string;
  shortLabel: string;
  group: 'Tamil' | 'English';
  supportedBy: 'Gemini 3.8 TTS';
}

/**
 * Verified BCP-47 locales supported by Gemini 3.8 TTS speech_config.
 */
export const ACCENT_OPTIONS: AccentOption[] = [
  { id: 'ta-IN', label: 'Tamil (India)', shortLabel: 'ta-IN', group: 'Tamil', supportedBy: 'Gemini 3.8 TTS' },
  { id: 'ta-SG', label: 'Tamil (Singapore)', shortLabel: 'ta-SG', group: 'Tamil', supportedBy: 'Gemini 3.8 TTS' },
  { id: 'en-IN', label: 'Indian English (en-IN)', shortLabel: 'en-IN', group: 'English', supportedBy: 'Gemini 3.8 TTS' },
  { id: 'en-US', label: 'American English (en-US)', shortLabel: 'en-US', group: 'English', supportedBy: 'Gemini 3.8 TTS' },
  { id: 'en-GB', label: 'British English (en-GB)', shortLabel: 'en-GB', group: 'English', supportedBy: 'Gemini 3.8 TTS' },
];

export function getAccentLabel(locale: string): string {
  return ACCENT_OPTIONS.find((a) => a.id === locale)?.label || locale;
}

export function getScriptLanguageLabel(lang?: ScriptLanguage): string {
  if (lang === 'ta') return 'Tamil';
  if (lang === 'en') return 'English';
  return 'Tamil-English mix';
}

export function getDefaultLocaleForScriptLanguage(lang: ScriptLanguage): string {
  return lang === 'en' ? 'en-IN' : 'ta-IN';
}

export const VOICE_SAMPLE_TEXT_BY_LANGUAGE: Record<ScriptLanguage, string> = {
  ta: 'வணக்கம்! இது உங்க வீடியோவுக்கான தெளிவான தமிழ் குரல் மாதிரி.',
  mix: 'வணக்கம்! இது உங்க video-க்கான natural voice sample.',
  en: 'Hello! This is a quick voice sample for your next video project.',
};

export const DEFAULT_STYLE_DIRECTION_TAMIL =
  'Natural, everyday spoken Tamil with a friendly, confident tone for a video voiceover. Keep pacing clear and engaging.';

export const DEFAULT_STYLE_DIRECTION_ENGLISH =
  'Natural, conversational, confident English voiceover. Keep pacing warm, engaging, and well articulated.';

export const DEFAULT_STYLE_DIRECTION =
  'Natural, everyday spoken Tamil mixed smoothly with common English words for a video voiceover. Say English words the way Tamil speakers normally do. Keep the delivery clear and engaging.';

export const DEFAULT_STYLE_DIRECTIONS: Record<ScriptLanguage, string> = {
  ta: DEFAULT_STYLE_DIRECTION_TAMIL,
  mix: DEFAULT_STYLE_DIRECTION,
  en: DEFAULT_STYLE_DIRECTION_ENGLISH,
};

const ENGLISH_ACCENT_HINTS: Record<string, string> = {
  'en-IN': 'Use a natural Indian English accent.',
  'en-US': 'Use a natural American English accent.',
  'en-GB': 'Use a natural British English accent.',
};

export function getDefaultStyleDirection(
  scriptLanguage: ScriptLanguage,
  locale?: string
): string {
  if (scriptLanguage === 'en') {
    const accentHint = locale ? ENGLISH_ACCENT_HINTS[locale] : ENGLISH_ACCENT_HINTS['en-IN'];
    return [DEFAULT_STYLE_DIRECTION_ENGLISH, accentHint].filter(Boolean).join(' ');
  }
  if (scriptLanguage === 'ta') {
    return DEFAULT_STYLE_DIRECTION_TAMIL;
  }
  return DEFAULT_STYLE_DIRECTION;
}

export function getDefaultStyleDirectionForVideoType(
  scriptLanguage: ScriptLanguage,
  locale: string | undefined,
  videoType: VideoType
): string {
  const presets = getDeliveryPresetsForVideoType(scriptLanguage, videoType);
  if (presets.length > 0) {
    const dir = presets[0].direction;
    if (scriptLanguage === 'en') {
      const accentHint = locale ? ENGLISH_ACCENT_HINTS[locale] : ENGLISH_ACCENT_HINTS['en-IN'];
      return accentHint && !dir.includes(accentHint) ? `${dir} ${accentHint}` : dir;
    }
    return dir;
  }
  return getDefaultStyleDirection(scriptLanguage, locale);
}

export function isKnownDefaultStyleDirection(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return true;
  if (trimmed === DEFAULT_STYLE_DIRECTION.trim()) return true;
  if (trimmed === DEFAULT_STYLE_DIRECTION_TAMIL.trim()) return true;
  if (trimmed === DEFAULT_STYLE_DIRECTION_ENGLISH.trim()) return true;
  return Object.values(DELIVERY_PRESETS_BY_LANGUAGE)
    .flat()
    .some((p) => trimmed.startsWith(p.direction.trim()));
}

export const DEFAULT_SETTINGS: StudioSettings = {
  voice: 'Kore',
  secondaryVoice: 'Puck',
  twoVoiceMode: false,
  model: 'gemini-3.8-flash-lite-tts',
  language: 'ta-IN',
  scriptLanguage: 'mix',
  videoType: 'short',
  pauseStyle: 'short',
  targetSeconds: 25,
  styleDirection: DEFAULT_STYLE_DIRECTION,
  musicBed: 'none',
  musicVolume: 0.14,
  autoDuck: true,
  duckStrength: 0.65,
  autoTrimSilence: true,
  normalizeLoudness: true,
  generationMode: 'single',
  captionStyle: 'bold-box',
  customMusicId: null,
  customMusicName: null,
  primaryColor: '#b91c1c',
  backgroundColor: '#111113',
  textColor: '#f8fafc',
  logoDataUrl: null,
  keepVideoAudio: true,
  videoAudioVolume: 0.45,
  duckVideoAudio: true,
};

export const EMOTION_OPTIONS: { id: LineEmotion; label: string }[] = [
  { id: 'auto', label: 'Auto' },
  { id: 'excited', label: 'Excited' },
  { id: 'friendly', label: 'Friendly' },
  { id: 'urgent', label: 'Urgent' },
  { id: 'confident', label: 'Confident' },
  { id: 'calm', label: 'Calm' },
];

export const CAPTION_STYLE_PRESETS: {
  id: CaptionStyleId;
  label: string;
  description: string;
}[] = [
  { id: 'bold-box', label: 'Bold Box', description: 'Dark rounded card with accent word highlight' },
  { id: 'karaoke-glow', label: 'Karaoke Highlight', description: 'Moving accent pill behind active word' },
  { id: 'minimal-clean', label: 'Minimal Clean', description: 'Unboxed crisp type with accent word' },
  { id: 'brand-bar', label: 'Brand Bar', description: 'Full accent strip with gold active word' },
];

export const DEFAULT_BRAND_KITS: BrandKit[] = [
  {
    id: 'kit-default',
    name: 'Your Brand',
    logoDataUrl: null,
    primaryColor: '#b91c1c',
    backgroundColor: '#111113',
    textColor: '#f8fafc',
    voice: 'Kore',
    styleDirection: DEFAULT_STYLE_DIRECTION,
    dictionary: DEFAULT_PRONUNCIATION_DICTIONARY,
    captionStyle: 'bold-box',
  },
];

export const VOICE_OPTIONS: VoiceOption[] = [
  // Female voices (8)
  {
    id: 'Kore',
    label: 'Kore',
    gender: 'Female',
    pitch: 'Mid',
    description: 'Confident, firm, natural delivery',
    bestFor: 'Commercials & Promos',
    tags: ['Confident', 'Promo', 'Natural'],
  },
  {
    id: 'Zephyr',
    label: 'Zephyr',
    gender: 'Female',
    pitch: 'High',
    description: 'Bright, brisk, clear articulation',
    bestFor: 'Shorts & Reels',
    tags: ['Bright', 'Fast', 'Crisp'],
  },
  {
    id: 'Leda',
    label: 'Leda',
    gender: 'Female',
    pitch: 'High',
    description: 'Youthful, upbeat, cheerful energy',
    bestFor: 'Lifestyle & YouTube',
    tags: ['Youthful', 'Upbeat', 'Creator'],
  },
  {
    id: 'Aoede',
    label: 'Aoede',
    gender: 'Female',
    pitch: 'Mid',
    description: 'Breezy, conversational, lifelike',
    bestFor: 'Everyday Narration',
    tags: ['Conversational', 'Warm', 'Lifelike'],
  },
  {
    id: 'Callirrhoe',
    label: 'Callirrhoe',
    gender: 'Female',
    pitch: 'Mid',
    description: 'Easy-going, warm, approachable',
    bestFor: 'Tutorials & Community',
    tags: ['Friendly', 'Tutorial', 'Warm'],
  },
  {
    id: 'Sulafat',
    label: 'Sulafat',
    gender: 'Female',
    pitch: 'Mid',
    description: 'Warm, inviting, reassuring tone',
    bestFor: 'Invitations & Stories',
    tags: ['Inviting', 'Story', 'Soft'],
  },
  {
    id: 'Despina',
    label: 'Despina',
    gender: 'Female',
    pitch: 'Mid',
    description: 'Smooth, polished, studio quality',
    bestFor: 'Brand Films & Demos',
    tags: ['Smooth', 'Polished', 'Premium'],
  },
  {
    id: 'Autonoe',
    label: 'Autonoe',
    gender: 'Female',
    pitch: 'Mid',
    description: 'Lively, expressive, punchy delivery',
    bestFor: 'Offers & Announcements',
    tags: ['Punchy', 'Promo', 'Expressive'],
  },
  // Male voices (8)
  {
    id: 'Puck',
    label: 'Puck',
    gender: 'Male',
    pitch: 'Mid',
    description: 'Upbeat, lively, friendly host',
    bestFor: 'YouTube & Tech',
    tags: ['Upbeat', 'Tech', 'Host'],
  },
  {
    id: 'Fenrir',
    label: 'Fenrir',
    gender: 'Male',
    pitch: 'Low-Mid',
    description: 'Bold, passionate, high-energy promo',
    bestFor: 'Sales & Trailers',
    tags: ['Bold', 'Sale', 'Energetic'],
  },
  {
    id: 'Orus',
    label: 'Orus',
    gender: 'Male',
    pitch: 'Low-Mid',
    description: 'Calm, firm, trustworthy presence',
    bestFor: 'Product Demos & SaaS',
    tags: ['Trustworthy', 'Demo', 'Calm'],
  },
  {
    id: 'Charon',
    label: 'Charon',
    gender: 'Male',
    pitch: 'Low',
    description: 'Deep, steady, clear narrator',
    bestFor: 'Documentaries',
    tags: ['Deep', 'Steady', 'Narrator'],
  },
  {
    id: 'Achird',
    label: 'Achird',
    gender: 'Male',
    pitch: 'Low-Mid',
    description: 'Friendly, relaxed, next-door feel',
    bestFor: 'Storytelling',
    tags: ['Story', 'Relaxed', 'Friendly'],
  },
  {
    id: 'Algieba',
    label: 'Algieba',
    gender: 'Male',
    pitch: 'Low',
    description: 'Smooth, refined, executive warmth',
    bestFor: 'Events & Luxury',
    tags: ['Events', 'Refined', 'Warm'],
  },
  {
    id: 'Rasalgethi',
    label: 'Rasalgethi',
    gender: 'Male',
    pitch: 'Mid',
    description: 'Clear, informative, crisp pacing',
    bestFor: 'Explainers & Tutorials',
    tags: ['Explainer', 'Clear', 'Crisp'],
  },
  {
    id: 'Alnilam',
    label: 'Alnilam',
    gender: 'Male',
    pitch: 'Low-Mid',
    description: 'Strong, authoritative, commanding',
    bestFor: 'Launches & Keynotes',
    tags: ['Launch', 'Strong', 'Bold'],
  },
];

export const DELIVERY_PRESETS_BY_LANGUAGE: Record<ScriptLanguage, DeliveryPreset[]> = {
  mix: [
    {
      id: 'mix-short-hook',
      label: 'Brisk Short / Reel',
      description: 'Energetic, friendly Tamil-English creator tone',
      direction:
        'Deliver in brisk, natural everyday Tamil mixed with common English words like an engaging short-video creator. Keep sentences crisp, upbeat, and easy to catch.',
      pauseStyle: 'short',
      scriptLanguage: 'mix',
      videoTypes: ['short', 'ad', 'custom'],
    },
    {
      id: 'mix-ad-promo',
      label: 'High-Energy Promo',
      description: 'Urgent, upbeat promotional voiceover',
      direction:
        'Deliver in bright, confident, punchy spoken Tamil with natural English terms for a promotional ad. Emphasize numbers, benefits, and the call to action clearly.',
      pauseStyle: 'tight',
      scriptLanguage: 'mix',
      videoTypes: ['ad', 'short'],
    },
    {
      id: 'mix-youtube-host',
      label: 'YouTube Creator Host',
      description: 'Conversational, engaging long-form narration',
      direction:
        'Speak in warm, conversational, confident spoken Tamil mixed naturally with English like a seasoned YouTube creator talking directly to viewers. Vary emphasis naturally.',
      pauseStyle: 'short',
      scriptLanguage: 'mix',
      videoTypes: ['youtube', 'custom'],
    },
    {
      id: 'mix-explainer',
      label: 'Clear Explainer / Demo',
      description: 'Measured, crisp step-by-step clarity',
      direction:
        'Speak clearly and steadily in natural spoken Tamil with clean English product terms so every step, feature, and concept lands effortlessly.',
      pauseStyle: 'short',
      scriptLanguage: 'mix',
      videoTypes: ['explainer', 'tutorial', 'demo'],
    },
    {
      id: 'mix-storyteller',
      label: 'Warm Storyteller',
      description: 'Expressive, unhurried emotional storytelling',
      direction:
        'Read in warm, expressive everyday Tamil with subtle English words where natural. Let key moments breathe with measured pauses.',
      pauseStyle: 'medium',
      scriptLanguage: 'mix',
      videoTypes: ['story', 'invitation'],
    },
    {
      id: 'mix-documentary',
      label: 'Calm Documentary',
      description: 'Composed, authoritative narration',
      direction:
        'Read in calm, poised, authoritative spoken Tamil with steady rhythm and clear pauses between historical facts or sections.',
      pauseStyle: 'medium',
      scriptLanguage: 'mix',
      videoTypes: ['documentary', 'explainer'],
    },
  ],
  ta: [
    {
      id: 'ta-short-hook',
      label: 'வேகமான குறும்படம் / ரீல்',
      description: 'Energetic, conversational Tamil voiceover',
      direction: DEFAULT_STYLE_DIRECTION_TAMIL,
      pauseStyle: 'short',
      scriptLanguage: 'ta',
      videoTypes: ['short', 'ad', 'custom'],
    },
    {
      id: 'ta-ad-promo',
      label: 'விற்பனை விளம்பரம்',
      description: 'Crisp, upbeat promotional Tamil energy',
      direction:
        'Deliver in brisk, excited, punchy spoken Tamil for a promotional offer. Emphasize numbers, dates, and the call to action clearly with tight pauses.',
      pauseStyle: 'tight',
      scriptLanguage: 'ta',
      videoTypes: ['ad', 'short'],
    },
    {
      id: 'ta-youtube-host',
      label: 'YouTube தொகுப்பாளர்',
      description: 'Warm, engaging Tamil video host',
      direction:
        'Speak in warm, relaxed, engaging Tamil like a trusted YouTube video host guiding viewers smoothly through each point.',
      pauseStyle: 'short',
      scriptLanguage: 'ta',
      videoTypes: ['youtube', 'custom'],
    },
    {
      id: 'ta-explainer',
      label: 'தெளிவான விளக்கம் / பயிற்சி',
      description: 'Patient, easy-to-follow Tamil teaching tone',
      direction:
        'Speak clearly, patiently, and steadily in natural spoken Tamil for an educational tutorial or demo so every detail is easy to follow.',
      pauseStyle: 'short',
      scriptLanguage: 'ta',
      videoTypes: ['explainer', 'tutorial', 'demo'],
    },
    {
      id: 'ta-storyteller',
      label: 'கதைசொல்லி & அழைப்பு',
      description: 'Warm, heartfelt storytelling or event invite',
      direction:
        'Read in warm, expressive, heartfelt Tamil with natural cadence and gentle pauses suited for stories and family or community invitations.',
      pauseStyle: 'medium',
      scriptLanguage: 'ta',
      videoTypes: ['story', 'invitation'],
    },
    {
      id: 'ta-documentary',
      label: 'ஆவணப் படக் குரல்',
      description: 'Poised, authoritative documentary Tamil',
      direction:
        'Read in calm, deep, authoritative Tamil with composed pacing and thoughtful pauses between statements.',
      pauseStyle: 'medium',
      scriptLanguage: 'ta',
      videoTypes: ['documentary'],
    },
  ],
  en: [
    {
      id: 'en-short-hook',
      label: 'Brisk Short / Reel',
      description: 'Upbeat, scroll-stopping short-form read',
      direction:
        'Natural, conversational, energetic English voiceover for a short vertical video. Keep pacing brisk, clear, and engaging.',
      pauseStyle: 'short',
      scriptLanguage: 'en',
      videoTypes: ['short', 'ad', 'custom'],
    },
    {
      id: 'en-ad-promo',
      label: 'Commercial Promo',
      description: 'Punchy, persuasive offer delivery',
      direction:
        'Deliver in bright, confident, upbeat English for a promotional ad. Emphasize key benefits, pricing or dates, and the closing call to action with tight pacing.',
      pauseStyle: 'tight',
      scriptLanguage: 'en',
      videoTypes: ['ad', 'short'],
    },
    {
      id: 'en-youtube-host',
      label: 'YouTube Creator Host',
      description: 'Natural creator tone for longer videos',
      direction:
        'Speak in warm, conversational, confident English like an engaging YouTube host speaking naturally to the camera.',
      pauseStyle: 'short',
      scriptLanguage: 'en',
      videoTypes: ['youtube', 'custom'],
    },
    {
      id: 'en-explainer',
      label: 'Clear Explainer / Tutorial',
      description: 'Patient, structured instructional clarity',
      direction:
        'Speak clearly and steadily in crisp English for a step-by-step tutorial or product explainer so every instruction and feature lands cleanly.',
      pauseStyle: 'short',
      scriptLanguage: 'en',
      videoTypes: ['explainer', 'tutorial', 'demo'],
    },
    {
      id: 'en-storyteller',
      label: 'Warm Storyteller',
      description: 'Expressive narrative & invitation tone',
      direction:
        'Read in warm, expressive, genuine English with expressive inflection and breathing room between moments.',
      pauseStyle: 'medium',
      scriptLanguage: 'en',
      videoTypes: ['story', 'invitation'],
    },
    {
      id: 'en-documentary',
      label: 'Calm Documentary',
      description: 'Steady, resonant authoritative narrator',
      direction:
        'Read in calm, grounded, authoritative English with composed pacing and thoughtful pauses between observations.',
      pauseStyle: 'medium',
      scriptLanguage: 'en',
      videoTypes: ['documentary'],
    },
  ],
};

export const DELIVERY_PRESETS: DeliveryPreset[] = DELIVERY_PRESETS_BY_LANGUAGE.mix;

export function getDeliveryPresetsForLanguage(lang: ScriptLanguage): DeliveryPreset[] {
  return DELIVERY_PRESETS_BY_LANGUAGE[lang] || DELIVERY_PRESETS_BY_LANGUAGE.mix;
}

export function getDeliveryPresetsForVideoType(
  lang: ScriptLanguage,
  videoType?: VideoType
): DeliveryPreset[] {
  const all = getDeliveryPresetsForLanguage(lang);
  if (!videoType) return all;
  const matching = all.filter(
    (p) => !p.videoTypes || p.videoTypes.includes(videoType)
  );
  const rest = all.filter(
    (p) => p.videoTypes && !p.videoTypes.includes(videoType)
  );
  return [...matching, ...rest];
}

export const SCRIPT_TEMPLATES_BY_LANGUAGE: Record<ScriptLanguage, ScriptTemplate[]> = {
  mix: [
    {
      id: 'mix-ad-brand',
      title: 'Product Promo Ad',
      category: 'Ad',
      videoType: 'ad',
      targetSeconds: 24,
      presetId: 'mix-ad-promo',
      scriptLanguage: 'mix',
      lines: [
        'உங்க daily work-ஐ இன்னும் easy ஆக்கணுமா?',
        'Your Brand இப்போ smart solution-ஓட வந்துருக்கு!',
        'Fast setup, zero tension, 100% reliable results.',
        'இந்த வாரம் மட்டும் 25 percent launch offer!',
        'Link-ஐ click பண்ணி இன்னைக்கே try பண்ணுங்க — Your Brand!',
      ],
    },
    {
      id: 'mix-youtube-intro',
      title: 'YouTube Video Intro',
      category: 'YouTube video',
      videoType: 'youtube',
      targetSeconds: 32,
      presetId: 'mix-youtube-host',
      scriptLanguage: 'mix',
      lines: [
        'வணக்கம் friends! இன்னைக்கு ஒரு super useful topic பார்க்கப் போறோம்.',
        'நம்மில் நிறைய பேர் தினமும் பண்ணுற 3 common mistakes பத்திதான் இந்த video.',
        'First point-ஐ கடைசி வரைக்கும் miss பண்ணாம பாருங்க.',
        'Bonus-ஆ ஒரு practical checklist-உம் share பண்றேன்.',
        'Video பிடிச்சா subscribe பண்ணிட்டு comment-ல உங்க கருத்து சொல்லுங்க!',
      ],
    },
    {
      id: 'mix-short-tip',
      title: 'Quick Tip Short / Reel',
      category: 'Short/Reel',
      videoType: 'short',
      targetSeconds: 18,
      presetId: 'mix-short-hook',
      scriptLanguage: 'mix',
      lines: [
        'இந்த ஒரு simple habit உங்க morning-ஐ total-ஆ மாத்தும்!',
        'முதல் 30 நிமிஷம் phone-ஐ touch பண்ணாம உங்க main task-ஐ start பண்ணுங்க.',
        'Focus automatically double ஆகுறத நீங்களே feel பண்ணுவீங்க.',
        'Save பண்ணிக்கோங்க, நாளையில இருந்தே try பண்ணுங்க!',
      ],
    },
    {
      id: 'mix-explainer',
      title: 'Concept Explainer',
      category: 'Explainer',
      videoType: 'explainer',
      targetSeconds: 26,
      presetId: 'mix-explainer',
      scriptLanguage: 'mix',
      lines: [
        'Cloud backup-னா என்னனு எளிமையா புரிஞ்சுக்கலாமா?',
        'உங்க phone அல்லது laptop crash ஆனாலும், files safe-ஆ இருக்க இதுதான் reason.',
        'Automatic sync ஆனதும், எந்த device-ல இருந்தும் உடனே access பண்ணலாம்.',
        'Simple security — Zero data loss!',
      ],
    },
    {
      id: 'mix-tutorial',
      title: 'Step-by-Step Tutorial',
      category: 'Tutorial',
      videoType: 'tutorial',
      targetSeconds: 28,
      presetId: 'mix-explainer',
      scriptLanguage: 'mix',
      lines: [
        'இன்னைக்கு studio quality voiceover எப்படி record பண்றதுனு பார்க்கலாம்.',
        'Step 1: Fan மற்றும் background noise இல்லாத quiet room select பண்ணுங்க.',
        'Step 2: Mic-ஐ mouth-க்கு 6 inch distance-ல slightly side-ஆ வைங்க.',
        'Step 3: Slow-ஆ clear-ஆ பேசி export பண்ணுங்க.',
        'Try பண்ணிட்டு எப்படி வந்துச்சுனு comment பண்ணுங்க!',
      ],
    },
    {
      id: 'mix-demo',
      title: 'Product Walkthrough Demo',
      category: 'Product demo',
      videoType: 'demo',
      targetSeconds: 24,
      presetId: 'mix-explainer',
      scriptLanguage: 'mix',
      lines: [
        'Your Brand dashboard-ல உங்க daily workflow எப்படி work ஆகுதுனு பாருங்க.',
        'Project create பண்ணின உடனே language மற்றும் voice select பண்ணலாம்.',
        'ஒரே click-ல clean audio மற்றும் synced captions ready.',
        'Download பண்ணி நேரடியா உங்க video-ல use பண்ணுங்க!',
      ],
    },
    {
      id: 'mix-story',
      title: 'Founder / Personal Story',
      category: 'Story',
      videoType: 'story',
      targetSeconds: 26,
      presetId: 'mix-storyteller',
      scriptLanguage: 'mix',
      lines: [
        'இரண்டு வருஷம் முன்னாடி ஒரு சின்ன idea-வோடு தான் இந்த பயணம் ஆரம்பிச்சது.',
        'ஆரம்பத்தில் resources கம்மியா இருந்தாலும், consistency மட்டும் விடல.',
        'முதல் நூறு customers கொடுத்த நம்பிக்கை எங்களை இன்னும் strong ஆக்குச்சு.',
        'சிறிய step-ஆ இருந்தாலும், இன்னைக்கே உங்க கனவை start பண்ணுங்க.',
      ],
    },
    {
      id: 'mix-documentary',
      title: 'Historical Mini-Doc',
      category: 'Documentary',
      videoType: 'documentary',
      targetSeconds: 30,
      presetId: 'mix-documentary',
      scriptLanguage: 'mix',
      lines: [
        'ஆயிரம் ஆண்டுகளுக்கு முன்னாடியே தமிழ் பொறியாளர்கள் நீர் மேலாண்மையில் சாதனை படைத்தார்கள்.',
        'ஒவ்வொரு ஏரியும் மழைநீரை சேமித்து பல கிராமங்களுக்கு உயிர் கொடுத்தது.',
        'காலம் மாறினாலும், அந்த பாரம்பரிய அறிவு இன்றும் நமக்கு வழிகாட்டுகிறது.',
      ],
    },
    {
      id: 'mix-invitation',
      title: 'Event / Launch Invite',
      category: 'Event invitation',
      videoType: 'invitation',
      targetSeconds: 20,
      presetId: 'mix-storyteller',
      scriptLanguage: 'mix',
      lines: [
        'ஒரு மகிழ்ச்சியான அழைப்பு!',
        'இந்த சனிக்கிழமை மாலை 5 மணிக்கு Your Brand Community Meetup நடக்கப் போகுது.',
        'Live showcase, Q&A, மற்றும் special networking session-உம் இருக்கு.',
        'குடும்பத்தோடும் நண்பர்களோடும் வந்து கலந்துக்கோங்க!',
      ],
    },
    {
      id: 'mix-custom',
      title: 'Podcast / Channel Opener',
      category: 'Custom',
      videoType: 'custom',
      targetSeconds: 18,
      presetId: 'mix-short-hook',
      scriptLanguage: 'mix',
      lines: [
        'Welcome back to Your Brand Show!',
        'ஒவ்வொரு வாரமும் புதிய ideas, real stories, மற்றும் honest conversations.',
        'Headphones போட்டுக்கோங்க — வாங்க episode-க்குள்ள போகலாம்!',
      ],
    },
  ],
  ta: [
    {
      id: 'ta-ad-brand',
      title: 'வணிக விளம்பரம்',
      category: 'Ad',
      videoType: 'ad',
      targetSeconds: 24,
      presetId: 'ta-ad-promo',
      scriptLanguage: 'ta',
      lines: [
        'உங்கள் அன்றாட பணிகளை இன்னும் எளிமையாக்க விரும்புகிறீர்களா?',
        'Your Brand உங்கள் தேவைக்கேற்ப சிறந்த தீர்வை வழங்குகிறது.',
        'விரைவான சேவை, நம்பகமான தரம், எளிய பயன்பாடு.',
        'இந்த வாரம் மட்டும் இருபத்தைந்து சதவீதம் சிறப்புச் சலுகை!',
        'உடனே எங்களைத் தொடர்பு கொண்டு தொடங்குங்கள்!',
      ],
    },
    {
      id: 'ta-youtube-intro',
      title: 'YouTube காணொளி அறிமுகம்',
      category: 'YouTube video',
      videoType: 'youtube',
      targetSeconds: 30,
      presetId: 'ta-youtube-host',
      scriptLanguage: 'ta',
      lines: [
        'அனைவருக்கும் வணக்கம்! இன்று மிகவும் பயனுள்ள ஒரு தலைப்பைப் பார்க்கப் போகிறோம்.',
        'பலரும் அடிக்கடி செய்யும் மூன்று முக்கியத் தவறுகளை இங்கே காணலாம்.',
        'இறுதி வரை தொடர்ந்து பாருங்கள், இறுதியில் ஒரு சிறப்பு வழிகாட்டியும் உள்ளது.',
        'பிடித்திருந்தால் சேனலைப் பின்தொடர்ந்து உங்கள் கருத்தைக் கூறுங்கள்!',
      ],
    },
    {
      id: 'ta-short-tip',
      title: 'விரைவுக் குறிப்பு குறும்படம்',
      category: 'Short/Reel',
      videoType: 'short',
      targetSeconds: 18,
      presetId: 'ta-short-hook',
      scriptLanguage: 'ta',
      lines: [
        'இந்த ஒரு எளிய பழக்கம் உங்கள் காலை நேரத்தை முழுமையாக மாற்றும்!',
        'விழித்த முதல் அரை மணி நேரம் கைபேசியைத் தொடாமல் முக்கியப் பணியைத் தொடங்குங்கள்.',
        'கவனம் இயல்பாகவே இரட்டிப்பாவதை நீங்களே உணர்வீர்கள்.',
        'சேமித்து வைத்துக் கொள்ளுங்கள், நாளையிலிருந்தே முயற்சி செய்யுங்கள்!',
      ],
    },
    {
      id: 'ta-explainer',
      title: 'கருத்து விளக்கக் காணொளி',
      category: 'Explainer',
      videoType: 'explainer',
      targetSeconds: 26,
      presetId: 'ta-explainer',
      scriptLanguage: 'ta',
      lines: [
        'மேகக்கணி சேமிப்பு எப்படி செயல்படுகிறது என்பதை எளிமையாகப் பார்ப்போமா?',
        'உங்கள் கணினி அல்லது கைபேசி பழுதானாலும் கோப்புகள் பாதுகாப்பாக இருக்கும்.',
        'தானியங்கி ஒத்திசைவு மூலம் எந்தக் கருவியிலிருந்தும் உடனே திறக்கலாம்.',
        'பாதுகாப்பான சேமிப்பு — எளிமையான அணுகல்!',
      ],
    },
    {
      id: 'ta-tutorial',
      title: 'படிப்படியான பயிற்சி',
      category: 'Tutorial',
      videoType: 'tutorial',
      targetSeconds: 28,
      presetId: 'ta-explainer',
      scriptLanguage: 'ta',
      lines: [
        'இன்று வீட்டிலிருந்தே தெளிவான குரல் பதிவு செய்வது எப்படி என்று பார்க்கலாம்.',
        'முதல் படி: வெளிச்சத்தம் இல்லாத அமைதியான அறையைத் தேர்ந்தெடுங்கள்.',
        'இரண்டாம் படி: ஒலிவாங்கியை சற்றுத் தள்ளி சரியான உயரத்தில் வையுங்கள்.',
        'மூன்றாம் படி: நிதானமாகவும் தெளிவாகவும் பேசிப் பதிவு செய்யுங்கள்.',
      ],
    },
    {
      id: 'ta-demo',
      title: 'தயாரிப்பு செயல்முறை விளக்கம்',
      category: 'Product demo',
      videoType: 'demo',
      targetSeconds: 24,
      presetId: 'ta-explainer',
      scriptLanguage: 'ta',
      lines: [
        'Your Brand செயலியில் உங்கள் பணிகளை எப்படி விரைவுபடுத்துவது எனக் காண்போம்.',
        'புதிய திட்டத்தைத் தொடங்கியதும் மொழியையும் குரலையும் தேர்ந்தெடுக்கலாம்.',
        'ஒரே அழுத்தத்தில் துல்லியமான ஒலியும் துணைத் தலைப்புகளும் தயாராகும்.',
        'உடனே தரவிறக்கி உங்கள் காணொளியில் இணையுங்கள்!',
      ],
    },
    {
      id: 'ta-story',
      title: 'ஊக்கமளிக்கும் கதை',
      category: 'Story',
      videoType: 'story',
      targetSeconds: 26,
      presetId: 'ta-storyteller',
      scriptLanguage: 'ta',
      lines: [
        'இரண்டு ஆண்டுகளுக்கு முன்பு ஒரு சிறிய எண்ணத்தோடு இந்தப் பயணம் தொடங்கியது.',
        'தொடக்கத்தில் தடைகள் பல இருந்தாலும் முயற்சியை மட்டும் கைவிடவில்லை.',
        'முதல் நூறு வாடிக்கையாளர்களின் நம்பிக்கையே எங்கள் உண்மையான பலம்.',
        'உங்கள் கனவு சிறிதாக இருந்தாலும், இன்றே முதல் அடியை எடுத்து வையுங்கள்.',
      ],
    },
    {
      id: 'ta-documentary',
      title: 'வரலாற்று ஆவண உரை',
      category: 'Documentary',
      videoType: 'documentary',
      targetSeconds: 30,
      presetId: 'ta-documentary',
      scriptLanguage: 'ta',
      lines: [
        'ஆயிரம் ஆண்டுகளுக்கு முன்பே தமிழர்கள் நீர் மேலாண்மையில் சிறந்த அறிவியலை உருவாக்கினர்.',
        'ஒவ்வொரு ஏரியும் மழைத்துளியைச் சேமித்துப் பல்லாயிரம் ஏக்கர் நிலங்களுக்கு உயிரூட்டியது.',
        'காலம் கடந்தாலும், இயற்கையோடு இணைந்த அந்த ஞானம் இன்றும் நம்மை வழிநடத்துகிறது.',
      ],
    },
    {
      id: 'ta-invitation',
      title: 'நிகழ்வு அழைப்பிதழ்',
      category: 'Event invitation',
      videoType: 'invitation',
      targetSeconds: 20,
      presetId: 'ta-storyteller',
      scriptLanguage: 'ta',
      lines: [
        'அன்பான அழைப்பு!',
        'வரும் சனிக்கிழமை மாலை ஐந்து மணிக்கு Your Brand சிறப்புச் சந்திப்பு நடைபெற உள்ளது.',
        'சிறப்புரைகள், கலந்துரையாடல் மற்றும் புதிய அறிமுகங்களும் இடம்பெறும்.',
        'குடும்பத்தினருடனும் நண்பர்களுடனும் அவசியம் கலந்துகொள்ளுங்கள்!',
      ],
    },
    {
      id: 'ta-custom',
      title: 'பொது அறிமுகக் குரல்',
      category: 'Custom',
      videoType: 'custom',
      targetSeconds: 18,
      presetId: 'ta-short-hook',
      scriptLanguage: 'ta',
      lines: [
        'Your Brand ஒலிபரப்புக்கு அன்புடன் வரவேற்கிறோம்!',
        'ஒவ்வொரு வாரமும் புதிய சிந்தனைகளும் பயனுள்ள உரையாடல்களும் உங்களுக்காக.',
        'வாருங்கள், இன்றைய பகுதியைத் தொடங்கலாம்!',
      ],
    },
  ],
  en: [
    {
      id: 'en-ad-brand',
      title: 'Product Promo Ad',
      category: 'Ad',
      videoType: 'ad',
      targetSeconds: 22,
      presetId: 'en-ad-promo',
      scriptLanguage: 'en',
      lines: [
        'Ready to save hours on your daily workflow?',
        'Meet Your Brand — built for speed, clarity, and effortless results.',
        'Get started in minutes with zero steep learning curve.',
        'Enjoy twenty-five percent off launch plans until this Sunday.',
        'Tap the link below to claim your spot today!',
      ],
    },
    {
      id: 'en-youtube-intro',
      title: 'YouTube Video Intro',
      category: 'YouTube video',
      videoType: 'youtube',
      targetSeconds: 28,
      presetId: 'en-youtube-host',
      scriptLanguage: 'en',
      lines: [
        'Hey everyone, welcome back to the channel!',
        'Today we are breaking down three subtle habits that silently slow down your progress.',
        'Stick around until tip number three because it is the easiest one to fix right away.',
        'Let us dive straight in — and feel free to subscribe if you find this helpful.',
      ],
    },
    {
      id: 'en-short-tip',
      title: 'Quick Tip Short / Reel',
      category: 'Short/Reel',
      videoType: 'short',
      targetSeconds: 16,
      presetId: 'en-short-hook',
      scriptLanguage: 'en',
      lines: [
        'This one simple morning rule can double your daily focus.',
        'Spend the first thirty minutes away from notifications and start your top priority first.',
        'You will feel the momentum shift on day one.',
        'Save this reminder and try it tomorrow morning!',
      ],
    },
    {
      id: 'en-explainer',
      title: 'Concept Explainer',
      category: 'Explainer',
      videoType: 'explainer',
      targetSeconds: 24,
      presetId: 'en-explainer',
      scriptLanguage: 'en',
      lines: [
        'Ever wondered how automatic cloud backups protect your work?',
        'Even if a device is lost or damaged, your latest files remain encrypted and intact.',
        'Every edit syncs quietly in the background, ready whenever you sign back in.',
        'Simple protection with zero manual effort.',
      ],
    },
    {
      id: 'en-tutorial',
      title: 'Step-by-Step Tutorial',
      category: 'Tutorial',
      videoType: 'tutorial',
      targetSeconds: 26,
      presetId: 'en-explainer',
      scriptLanguage: 'en',
      lines: [
        'In this quick tutorial, you will learn how to record studio-clean voiceovers at home.',
        'Step one: choose a quiet corner with soft curtains or cushions to absorb echo.',
        'Step two: stay about six inches off-axis from your microphone.',
        'Step three: pace each sentence naturally and export clean audio with captions.',
      ],
    },
    {
      id: 'en-demo',
      title: 'Product Walkthrough Demo',
      category: 'Product demo',
      videoType: 'demo',
      targetSeconds: 22,
      presetId: 'en-explainer',
      scriptLanguage: 'en',
      lines: [
        'Let us walk through how Your Brand streamlines your entire production workflow.',
        'Start by selecting your video format and preferred language.',
        'Paste or write your script, preview natural voices, and render synced captions in seconds.',
        'Everything exports clean and ready for your timeline.',
      ],
    },
    {
      id: 'en-story',
      title: 'Founder / Personal Story',
      category: 'Story',
      videoType: 'story',
      targetSeconds: 25,
      presetId: 'en-storyteller',
      scriptLanguage: 'en',
      lines: [
        'Two years ago, this entire studio began as a rough sketch in a tiny notebook.',
        'There were weeks when nothing seemed to click, and progress felt invisible.',
        'Then the first hundred listeners showed up and proved the idea mattered.',
        'Whatever you are building today — keep going, you are closer than you think.',
      ],
    },
    {
      id: 'en-documentary',
      title: 'Historical Mini-Doc',
      category: 'Documentary',
      videoType: 'documentary',
      targetSeconds: 28,
      presetId: 'en-documentary',
      scriptLanguage: 'en',
      lines: [
        'Long before modern pipelines, ancient engineers designed cascading tank networks across the plains.',
        'Each stone reservoir captured seasonal monsoon rains and sustained entire communities through dry months.',
        'Centuries later, those quiet earthworks still hold lessons in living in balance with water.',
      ],
    },
    {
      id: 'en-invitation',
      title: 'Event / Launch Invite',
      category: 'Event invitation',
      videoType: 'invitation',
      targetSeconds: 18,
      presetId: 'en-storyteller',
      scriptLanguage: 'en',
      lines: [
        'You are warmly invited!',
        'Join us this Saturday at five PM for the Your Brand Community Gathering.',
        'Expect live demonstrations, stories from creators, and light refreshments.',
        'Reserve your seat today — we cannot wait to welcome you!',
      ],
    },
    {
      id: 'en-custom',
      title: 'Podcast / Show Opener',
      category: 'Custom',
      videoType: 'custom',
      targetSeconds: 16,
      presetId: 'en-short-hook',
      scriptLanguage: 'en',
      lines: [
        'Welcome back to the Your Brand Podcast.',
        'Every week we explore practical ideas, real craft, and behind-the-scenes stories.',
        'Settle in, turn up the volume, and let us jump right into today’s episode.',
      ],
    },
  ],
};

export const SCRIPT_TEMPLATES: ScriptTemplate[] = SCRIPT_TEMPLATES_BY_LANGUAGE.mix;

export function getScriptTemplatesForLanguage(lang: ScriptLanguage): ScriptTemplate[] {
  return SCRIPT_TEMPLATES_BY_LANGUAGE[lang] || SCRIPT_TEMPLATES_BY_LANGUAGE.mix;
}

export function getScriptTemplatesForVideoType(
  lang: ScriptLanguage,
  videoType?: VideoType
): ScriptTemplate[] {
  const all = getScriptTemplatesForLanguage(lang);
  if (!videoType) return all;
  const matching = all.filter((tpl) => tpl.videoType === videoType);
  const rest = all.filter((tpl) => tpl.videoType !== videoType);
  return [...matching, ...rest];
}

export const PAUSE_SECONDS_MAP: Record<PauseStyle, number> = {
  tight: 0.2,
  short: 0.35,
  medium: 0.6,
};

/**
 * New projects always begin with an empty single-line script ready for the creator.
 */
export function createInitialScriptLines(): ScriptLine[] {
  return [
    {
      id: `line-${Date.now()}-1`,
      text: '',
    },
  ];
}

export function createSampleTemplateLines(
  lang: ScriptLanguage = 'mix',
  videoType: VideoType = 'short'
): ScriptLine[] {
  const tpl = getScriptTemplatesForVideoType(lang, videoType)[0];
  return (tpl?.lines || []).map((text, index) => ({
    id: `line-${index + 1}`,
    text,
  }));
}

export function parseScriptTextToLines(rawText: string): ScriptLine[] {
  return rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .map((text, index) => ({
      id: `line-${index + 1}`,
      text,
    }));
}

export function joinScriptLines(lines: ScriptLine[]): string {
  return lines
    .map((line) => line.text.trim())
    .filter((text) => text.length > 0)
    .join('\n');
}

/**
 * Lightweight syllable counter tuned for spoken English scripts.
 */
export function countEnglishSyllables(word: string): number {
  const clean = word.toLowerCase().replace(/[^a-z]/g, '');
  if (!clean) return 0;
  if (clean.length <= 3) return 1;
  const trimmed = clean
    .replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '')
    .replace(/^y/, '');
  const groups = trimmed.match(/[aeiouy]{1,2}/g);
  return Math.max(1, groups ? groups.length : 1);
}

/**
 * Estimates spoken duration of a single line in seconds, tuned separately for
 * English (syllable-weighted ~4.3 syllables/sec) and Tamil/mixed scripts.
 */
export function estimateLineSpeechSeconds(
  text: string,
  scriptLanguage?: ScriptLanguage
): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;

  const hasAnyTamil = /[\u0B80-\u0BFF]/.test(trimmed);
  const useEnglishModel = scriptLanguage === 'en' || (!hasAnyTamil && !scriptLanguage);

  let weight = 0;
  const tokens = trimmed.split(/\s+/).filter(Boolean);

  if (useEnglishModel && !hasAnyTamil) {
    for (const token of tokens) {
      const cleaned = token.replace(/[^A-Za-z0-9]/g, '');
      if (!cleaned) continue;
      if (/^\d+$/.test(cleaned)) {
        weight += Math.max(0.32, cleaned.length * 0.22);
      } else if (cleaned.length >= 4 && cleaned === cleaned.toUpperCase() && /^[A-Z]+$/.test(cleaned)) {
        weight += Math.max(0.42, countEnglishSyllables(cleaned) * 0.28 + 0.14);
      } else {
        const syllables = countEnglishSyllables(cleaned);
        weight += Math.max(0.18, syllables * 0.225);
      }
    }
    const commaOrDash = (trimmed.match(/[,;—–-]/g) || []).length;
    const ellipsisCount = (trimmed.match(/\.\.\.|…/g) || []).length;
    const questionOrBang = (trimmed.match(/[?!]/g) || []).length;
    const innerPeriods = (trimmed.replace(/\.\.\./g, '').match(/\./g) || []).length;
    weight +=
      commaOrDash * 0.1 +
      ellipsisCount * 0.25 +
      Math.max(0, questionOrBang - 1) * 0.18 +
      Math.max(0, innerPeriods - 1) * 0.18;

    return Math.max(0.55, Math.round(weight * 100) / 100);
  }

  for (const token of tokens) {
    const hasTamil = /[\u0B80-\u0BFF]/.test(token);
    if (hasTamil) {
      const stripped = token.replace(/[\u0BBE-\u0BCD\u0BD7]/g, '');
      const tamilLetters = (stripped.match(/[\u0B80-\u0BFF]/g) || []).length;
      const latinChars = (token.match(/[A-Za-z]/g) || []).length;
      weight += tamilLetters * 0.15 + latinChars * 0.07;
    } else {
      const cleaned = token.replace(/[^A-Za-z0-9]/g, '');
      if (cleaned.length === 0) continue;
      const isAllCapsBrand =
        cleaned.length >= 4 && cleaned === cleaned.toUpperCase();
      if (isAllCapsBrand && cleaned.length <= 10) {
        weight += Math.max(0.38, cleaned.length * 0.09);
      } else {
        weight += Math.max(0.24, cleaned.length * 0.058);
      }
    }
  }

  const ellipsisCount = (trimmed.match(/\.\.\.|…/g) || []).length;
  const questionOrBang = (trimmed.match(/[?!]/g) || []).length;
  const innerPeriods = (trimmed.replace(/\.\.\./g, '').match(/\./g) || []).length;
  weight +=
    ellipsisCount * 0.22 +
    Math.max(0, questionOrBang - 1) * 0.18 +
    Math.max(0, innerPeriods - 1) * 0.18;

  return Math.max(0.6, Math.round(weight * 100) / 100);
}

export function estimateTotalDuration(
  lines: ScriptLine[],
  pauseStyle: PauseStyle,
  scriptLanguage?: ScriptLanguage
): number {
  const nonEmpty = lines.filter((line) => line.text.trim().length > 0);
  if (nonEmpty.length === 0) return 0;

  const pauseGap = PAUSE_SECONDS_MAP[pauseStyle];
  const speechTotal = nonEmpty.reduce(
    (sum, line) => sum + estimateLineSpeechSeconds(line.text, scriptLanguage),
    0
  );
  const pauseTotal = Math.max(0, nonEmpty.length - 1) * pauseGap;

  return Math.round((speechTotal + pauseTotal) * 10) / 10;
}

export function buildTimedLineWindows(
  lines: ScriptLine[],
  pauseStyle: PauseStyle,
  actualTotalSeconds?: number,
  scriptLanguage?: ScriptLanguage
): TimedLineWindow[] {
  const nonEmpty = lines.filter((line) => line.text.trim().length > 0);
  if (nonEmpty.length === 0) return [];

  const pauseGap = PAUSE_SECONDS_MAP[pauseStyle];
  const estimatedSpeech = nonEmpty.map((line) =>
    estimateLineSpeechSeconds(line.text, scriptLanguage)
  );
  const rawTotal =
    estimatedSpeech.reduce((sum, sec) => sum + sec, 0) +
    Math.max(0, nonEmpty.length - 1) * pauseGap;

  const scale =
    actualTotalSeconds && actualTotalSeconds > 0 && rawTotal > 0
      ? actualTotalSeconds / rawTotal
      : 1;

  let cursor = 0;
  return nonEmpty.map((line, index) => {
    const duration = estimatedSpeech[index] * scale;
    const startSeconds = cursor;
    const endSeconds =
      index === nonEmpty.length - 1 && actualTotalSeconds
        ? actualTotalSeconds
        : startSeconds + duration;
    cursor = endSeconds + (index < nonEmpty.length - 1 ? pauseGap * scale : 0);

    return {
      id: line.id,
      index,
      text: line.text.trim(),
      startSeconds,
      endSeconds,
      durationSeconds: Math.max(0.1, endSeconds - startSeconds),
    };
  });
}

export function findActiveLineIndex(
  windows: TimedLineWindow[],
  currentTime: number
): number {
  if (windows.length === 0 || currentTime < 0) return -1;
  for (let i = 0; i < windows.length; i += 1) {
    const win = windows[i];
    if (currentTime >= win.startSeconds && currentTime <= win.endSeconds) {
      return i;
    }
    if (
      i < windows.length - 1 &&
      currentTime > win.endSeconds &&
      currentTime < windows[i + 1].startSeconds
    ) {
      return i;
    }
  }
  return currentTime >= windows[windows.length - 1].endSeconds
    ? windows.length - 1
    : 0;
}

export function formatTimecode(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds >= 0 ? seconds : 0;
  const totalTenths = Math.round(safe * 10);
  const tenths = totalTenths % 10;
  const totalSeconds = Math.floor(totalTenths / 10);
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

export function formatSrtTime(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds >= 0 ? seconds : 0;
  const totalMs = Math.round(safe * 1000);
  const hours = Math.floor(totalMs / 3600000);
  const minutes = Math.floor((totalMs % 3600000) / 60000);
  const secs = Math.floor((totalMs % 60000) / 1000);
  const ms = totalMs % 1000;

  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}

export function buildSrtCaptions(
  lines: ScriptLine[],
  pauseStyle: PauseStyle,
  totalSeconds: number,
  scriptLanguage?: ScriptLanguage
): string {
  const windows = buildTimedLineWindows(lines, pauseStyle, totalSeconds, scriptLanguage);
  return windows
    .map((win, index) => {
      return [
        String(index + 1),
        `${formatSrtTime(win.startSeconds)} --> ${formatSrtTime(win.endSeconds)}`,
        win.text,
      ].join('\n');
    })
    .join('\n\n');
}

export type PacingStatus = 'on-target' | 'fast' | 'slow';

export interface PacingEvaluation {
  status: PacingStatus;
  deltaSeconds: number;
  label: string;
  recommendedSpeed: number;
}

export function evaluatePacing(
  actualSeconds: number,
  targetSeconds: number
): PacingEvaluation {
  const safeTarget = Math.max(1, targetSeconds);
  const deltaSeconds = Math.round((actualSeconds - safeTarget) * 10) / 10;
  const rawSpeed = actualSeconds / safeTarget;
  const recommendedSpeed =
    Math.round(Math.min(1.35, Math.max(0.75, rawSpeed)) * 100) / 100;

  if (Math.abs(deltaSeconds) <= 1.5) {
    return {
      status: 'on-target',
      deltaSeconds,
      label: 'On target',
      recommendedSpeed,
    };
  }
  if (deltaSeconds < 0) {
    return {
      status: 'fast',
      deltaSeconds,
      label: `${Math.abs(deltaSeconds).toFixed(1)}s under target`,
      recommendedSpeed,
    };
  }
  return {
    status: 'slow',
    deltaSeconds,
    label: `${deltaSeconds.toFixed(1)}s over target`,
    recommendedSpeed,
  };
}

export function countWords(lines: ScriptLine[]): number {
  return lines
    .map((l) => l.text.trim())
    .filter(Boolean)
    .join(' ')
    .split(/\s+/)
    .filter(Boolean).length;
}

/**
 * Resolves the effective speaker voice for a line (honoring two-voice mode).
 */
export function resolveLineVoice(
  line: ScriptLine,
  settings: Pick<StudioSettings, 'voice' | 'twoVoiceMode'>
): string {
  if (settings.twoVoiceMode && line.speakerVoice) {
    return line.speakerVoice;
  }
  return settings.voice;
}

/**
 * Deterministic signature used to mark line previews as "outdated" whenever
 * the line's text, voice, model, style direction, emotion, or pause changes.
 */
export function computeLinePreviewSignature(
  line: ScriptLine,
  settings: Pick<
    StudioSettings,
    'voice' | 'twoVoiceMode' | 'model' | 'styleDirection' | 'language' | 'scriptLanguage'
  >
): string {
  const effectiveVoice = resolveLineVoice(line, settings);
  const emotion = line.emotion || 'auto';
  return [
    line.text.trim(),
    effectiveVoice,
    settings.model,
    settings.language,
    settings.scriptLanguage || 'mix',
    settings.styleDirection.trim(),
    emotion,
  ].join('||');
}

/**
 * Returns true if a saved take was generated with a different language/accent
 * than the currently selected studio settings.
 */
export function isTakeOutdatedForLanguage(
  take: Pick<TakeRecord, 'language' | 'scriptLanguage'> | null,
  settings: Pick<StudioSettings, 'language' | 'scriptLanguage'>
): boolean {
  if (!take) return false;
  if (take.language && take.language !== settings.language) return true;
  if (take.scriptLanguage && take.scriptLanguage !== settings.scriptLanguage) return true;
  return false;
}

/**
 * Generates exact SRT captions from real measured line clip timings.
 */
export function buildExactSrtCaptions(timings: LineTiming[]): string {
  return timings
    .filter((t) => t.text.trim().length > 0)
    .map((t, index) => {
      return [
        String(index + 1),
        `${formatSrtTime(t.startSeconds)} --> ${formatSrtTime(t.endSeconds)}`,
        t.text.trim(),
      ].join('\n');
    })
    .join('\n\n');
}

/**
 * Converts persisted LineTiming records into TimedLineWindow objects for playback/video sync.
 */
export function lineTimingsToWindows(
  timings: LineTiming[],
  speedScale = 1
): TimedLineWindow[] {
  const safeSpeed = Math.max(0.5, speedScale);
  return timings.map((t, index) => ({
    id: t.lineId,
    index,
    text: t.text,
    startSeconds: t.startSeconds / safeSpeed,
    endSeconds: t.endSeconds / safeSpeed,
    durationSeconds: Math.max(0.05, t.durationSeconds / safeSpeed),
    isExact: true,
  }));
}

export function getSuggestedProjectName(videoType: VideoType, customLabel?: string): string {
  if (videoType === 'custom' && customLabel?.trim()) {
    return customLabel.trim();
  }
  return `Untitled ${getVideoTypeMeta(videoType).label}`;
}
