import type { ScriptLanguage, VideoType } from '../types/studio';

export interface AiWriterFieldConfig {
  key: 'topic' | 'offer' | 'deadline' | 'details' | 'cta' | 'customTypeLabel';
  label: Record<ScriptLanguage, string>;
  placeholder: Record<ScriptLanguage, string>;
  required?: boolean;
}

export interface VideoTypeOption {
  id: VideoType;
  label: string;
  shortLabel: string;
  description: string;
  defaultTargetSeconds: number;
  hasOfferAndDeadline: boolean;
  aiFields: AiWriterFieldConfig[];
}

export const VIDEO_TYPE_OPTIONS: VideoTypeOption[] = [
  {
    id: 'ad',
    label: 'Ad',
    shortLabel: 'Ad',
    description: 'Promotional commercial, product offer, or service spot',
    defaultTargetSeconds: 25,
    hasOfferAndDeadline: true,
    aiFields: [
      {
        key: 'topic',
        required: true,
        label: {
          en: 'Product or business type',
          ta: 'தயாரிப்பு அல்லது தொழில் வகை',
          mix: 'Product / business type',
        },
        placeholder: {
          en: 'e.g. Specialty coffee shop, SaaS billing app, Skincare brand',
          ta: 'உ.ம்: பேக்கரி, ஆடைக் கடை, மென்பொருள் சேவை',
          mix: 'e.g. Home bakery, Fashion boutique, SaaS app',
        },
      },
      {
        key: 'offer',
        required: true,
        label: {
          en: 'Offer or main promise',
          ta: 'சலுகை அல்லது சிறப்பு அம்சம்',
          mix: 'Offer or key promise',
        },
        placeholder: {
          en: 'e.g. 25% off starter plans + free onboarding',
          ta: 'உ.ம்: முதல் ஆர்டருக்கு 25% தள்ளுபடி',
          mix: 'e.g. 25% off this weekend + free delivery',
        },
      },
      {
        key: 'deadline',
        label: {
          en: 'Deadline',
          ta: 'கடைசி தேதி / கால அளவு',
          mix: 'Deadline',
        },
        placeholder: {
          en: 'e.g. This Sunday, Ends Jan 31',
          ta: 'உ.ம்: இந்த ஞாயிறு வரை மட்டும்',
          mix: 'e.g. This Sunday only',
        },
      },
      {
        key: 'cta',
        label: {
          en: 'Call to action',
          ta: 'செயல் அழைப்பு (CTA)',
          mix: 'Call to action',
        },
        placeholder: {
          en: 'e.g. Visit YourBrand.com or tap Shop Now',
          ta: 'உ.ம்: உடனே பதிவு செய்யுங்கள் / செய்தி அனுப்புங்கள்',
          mix: 'e.g. Link-ஐ click பண்ணி book பண்ணுங்க',
        },
      },
    ],
  },
  {
    id: 'youtube',
    label: 'YouTube video',
    shortLabel: 'YouTube',
    description: 'Longer channel intro, talking-head, or full video narration',
    defaultTargetSeconds: 60,
    hasOfferAndDeadline: false,
    aiFields: [
      {
        key: 'topic',
        required: true,
        label: {
          en: 'Video topic or title',
          ta: 'வீடியோ தலைப்பு / பொருள்',
          mix: 'Video topic / title',
        },
        placeholder: {
          en: 'e.g. 5 budgeting habits that changed my year',
          ta: 'உ.ம்: பணத்தை சேமிக்கும் 5 எளிய வழிகள்',
          mix: 'e.g. Morning routine that doubles focus',
        },
      },
      {
        key: 'details',
        label: {
          en: 'Target audience & key takeaways',
          ta: 'பார்வையாளர்கள் & முக்கிய குறிப்புகள்',
          mix: 'Audience & key points',
        },
        placeholder: {
          en: 'e.g. Beginners; cover common mistakes, 3 practical steps, bonus tip',
          ta: 'உ.ம்: மாணவர்கள் மற்றும் இளைஞர்கள்; 3 முக்கிய படிகள்',
          mix: 'e.g. Young creators; 3 mistakes to avoid + quick checklist',
        },
      },
      {
        key: 'cta',
        label: {
          en: 'Subscribe / outro callout',
          ta: 'இறுதி அழைப்பு (Subscribe / கருத்து)',
          mix: 'Outro / Subscribe CTA',
        },
        placeholder: {
          en: 'e.g. Subscribe and share your thoughts in the comments',
          ta: 'உ.ம்: சேனலை Subscribe செய்து உங்கள் கருத்தை பதிவிடுங்கள்',
          mix: 'e.g. Subscribe பண்ணுங்க, comment-ல சொல்லுங்க',
        },
      },
    ],
  },
  {
    id: 'short',
    label: 'Short/Reel',
    shortLabel: 'Short/Reel',
    description: 'Fast vertical clip for Reels, Shorts, or TikTok',
    defaultTargetSeconds: 25,
    hasOfferAndDeadline: false,
    aiFields: [
      {
        key: 'topic',
        required: true,
        label: {
          en: 'Core idea or hook',
          ta: 'முக்கிய கருத்து / தொடக்க வரி',
          mix: 'Core idea or hook',
        },
        placeholder: {
          en: 'e.g. One keyboard shortcut that saves an hour a week',
          ta: 'உ.ம்: நேரத்தை மிச்சப்படுத்தும் ஒரு எளிய தந்திரம்',
          mix: 'e.g. 1 smartphone setting everyone should turn on',
        },
      },
      {
        key: 'details',
        label: {
          en: 'Key point or twist',
          ta: 'முக்கிய தகவல்',
          mix: 'Main point or twist',
        },
        placeholder: {
          en: 'e.g. Quick before/after contrast in 3 brisk beats',
          ta: 'உ.ம்: மூன்று நொடிகளில் வித்தியாசத்தை காட்டுவது',
          mix: 'e.g. Quick mistake vs right way comparison',
        },
      },
      {
        key: 'cta',
        label: {
          en: 'Ending prompt',
          ta: 'இறுதி வரி',
          mix: 'Ending prompt',
        },
        placeholder: {
          en: 'e.g. Save this for later and follow for part 2',
          ta: 'உ.ம்: இதை சேமித்து பின்தொடருங்கள்',
          mix: 'e.g. Save பண்ணிக்கோங்க, follow பண்ணுங்க',
        },
      },
    ],
  },
  {
    id: 'explainer',
    label: 'Explainer',
    shortLabel: 'Explainer',
    description: 'Clear breakdown of an idea, service, or concept',
    defaultTargetSeconds: 45,
    hasOfferAndDeadline: false,
    aiFields: [
      {
        key: 'topic',
        required: true,
        label: {
          en: 'Concept or solution to explain',
          ta: 'விளக்க வேண்டிய பொருள் / கருத்து',
          mix: 'Concept or topic to explain',
        },
        placeholder: {
          en: 'e.g. How cloud backups keep small business records safe',
          ta: 'உ.ம்: UPI AutoPay எப்படி வேலை செய்கிறது?',
          mix: 'e.g. How solar net metering lowers electricity bills',
        },
      },
      {
        key: 'details',
        label: {
          en: 'Problem & how it works',
          ta: 'சிக்கல் மற்றும் செயல்படும் விதம்',
          mix: 'Problem & how it works',
        },
        placeholder: {
          en: 'e.g. Pain point first, then 3 simple steps showing the outcome',
          ta: 'உ.ம்: முதலில் சிக்கல், பிறகு 3 எளிய விளக்கப் படிகள்',
          mix: 'e.g. Daily struggle first, then simple 3-step breakdown',
        },
      },
      {
        key: 'cta',
        label: {
          en: 'Closing takeaway',
          ta: 'இறுதிச் செய்தி',
          mix: 'Closing takeaway',
        },
        placeholder: {
          en: 'e.g. Learn more at YourBrand.com',
          ta: 'உ.ம்: மேலும் அறிய எங்கள் பக்கத்தைப் பாருங்கள்',
          mix: 'e.g. Try it once and feel the difference',
        },
      },
    ],
  },
  {
    id: 'tutorial',
    label: 'Tutorial',
    shortLabel: 'Tutorial',
    description: 'Step-by-step how-to guide or lesson voiceover',
    defaultTargetSeconds: 60,
    hasOfferAndDeadline: false,
    aiFields: [
      {
        key: 'topic',
        required: true,
        label: {
          en: 'Skill or task you are teaching',
          ta: 'கற்றுக்கொடுக்கும் திறன் / செயல்',
          mix: 'What are you teaching?',
        },
        placeholder: {
          en: 'e.g. How to record clean voiceovers in a small room',
          ta: 'உ.ம்: வீட்டிலேயே தெளிவான குரல் பதிவு செய்வது எப்படி',
          mix: 'e.g. How to edit crisp captions in 5 minutes',
        },
      },
      {
        key: 'details',
        label: {
          en: 'Tools needed & main steps',
          ta: 'தேவையான பொருட்கள் & முக்கிய படிகள்',
          mix: 'Tools & key steps',
        },
        placeholder: {
          en: 'e.g. Mic placement, noise check, pacing, final export',
          ta: 'உ.ம்: மைக் தூரம், இரைச்சல் குறைப்பு, வேகக் கட்டுப்பாடு',
          mix: 'e.g. Step 1 setup, Step 2 pacing, Step 3 export',
        },
      },
      {
        key: 'cta',
        label: {
          en: 'Next action for learners',
          ta: 'அடுத்த படி / பயிற்சி',
          mix: 'Next step for viewers',
        },
        placeholder: {
          en: 'e.g. Try step one now and drop questions below',
          ta: 'உ.ம்: இதை முயற்சி செய்து சந்தேகங்களை கேளுங்கள்',
          mix: 'e.g. Try பண்ணிட்டு doubt இருந்தா comment பண்ணுங்க',
        },
      },
    ],
  },
  {
    id: 'demo',
    label: 'Product demo',
    shortLabel: 'Demo',
    description: 'Focused product walkthrough highlighting real workflows',
    defaultTargetSeconds: 40,
    hasOfferAndDeadline: false,
    aiFields: [
      {
        key: 'topic',
        required: true,
        label: {
          en: 'Product or feature name',
          ta: 'தயாரிப்பு / அம்சத்தின் பெயர்',
          mix: 'Product or feature name',
        },
        placeholder: {
          en: 'e.g. YourBrand Smart Kettle, Invoice Dashboard v2',
          ta: 'உ.ம்: YourBrand ஸ்மார்ட் இன்வாய்ஸ் செயலி',
          mix: 'e.g. YourBrand Auto-Sync Dashboard',
        },
      },
      {
        key: 'details',
        label: {
          en: 'Key features to show on screen',
          ta: 'திரையில் காட்ட வேண்டிய முக்கிய அம்சங்கள்',
          mix: 'Key features to highlight',
        },
        placeholder: {
          en: 'e.g. One-tap setup, real-time alerts, instant PDF export',
          ta: 'உ.ம்: உடனடி கணக்கு, தானியங்கி நினைவூட்டல், PDF பகிர்வு',
          mix: 'e.g. Fast setup, live preview, one-click export',
        },
      },
      {
        key: 'cta',
        label: {
          en: 'Next step',
          ta: 'அடுத்த நடவடிக்கை',
          mix: 'Next step',
        },
        placeholder: {
          en: 'e.g. Start a free walkthrough on YourBrand.com',
          ta: 'உ.ம்: இன்றே இலவசமாகப் பயன்படுத்திப் பாருங்கள்',
          mix: 'e.g. Demo try பண்ண bio link பாருங்க',
        },
      },
    ],
  },
  {
    id: 'story',
    label: 'Story',
    shortLabel: 'Story',
    description: 'Narrative voiceover, personal tale, or founder journey',
    defaultTargetSeconds: 50,
    hasOfferAndDeadline: false,
    aiFields: [
      {
        key: 'topic',
        required: true,
        label: {
          en: 'Main character or premise',
          ta: 'கதைக் கரு / கதாபாத்திரம்',
          mix: 'Story premise or character',
        },
        placeholder: {
          en: 'e.g. A small town tailor building a global craft studio',
          ta: 'உ.ம்: சிறிய கிராமத்திலிருந்து தொடங்கிய ஒரு கைவினைஞரின் பயணம்',
          mix: 'e.g. How a weekend hobby turned into a studio',
        },
      },
      {
        key: 'details',
        label: {
          en: 'Turning point & emotion',
          ta: 'திருப்புமுனை & உணர்வு',
          mix: 'Turning point & mood',
        },
        placeholder: {
          en: 'e.g. Early setback, late-night breakthrough, hopeful ending',
          ta: 'உ.ம்: தொடக்கத் தோல்வி, விடாமுயற்சி, நெகிழ்ச்சியான வெற்றி',
          mix: 'e.g. Almost gave up, then one breakthrough changed everything',
        },
      },
      {
        key: 'cta',
        label: {
          en: 'Closing thought',
          ta: 'இறுதிச் சிந்தனை',
          mix: 'Closing message',
        },
        placeholder: {
          en: 'e.g. Keep building — your turning point might be next',
          ta: 'உ.ம்: உங்கள் முயற்சியை ஒருபோதும் கைவிடாதீர்கள்',
          mix: 'e.g. Share this with someone who needs it today',
        },
      },
    ],
  },
  {
    id: 'documentary',
    label: 'Documentary',
    shortLabel: 'Doc',
    description: 'Measured, authoritative narration for history or deep dives',
    defaultTargetSeconds: 75,
    hasOfferAndDeadline: false,
    aiFields: [
      {
        key: 'topic',
        required: true,
        label: {
          en: 'Documentary subject',
          ta: 'ஆவணப் படத்தின் பொருள்',
          mix: 'Documentary subject',
        },
        placeholder: {
          en: 'e.g. Ancient rainwater harvesting tanks of South India',
          ta: 'உ.ம்: தென்னிந்தியாவின் பழமையான ஏரிப் பாசன முறைகள்',
          mix: 'e.g. The forgotten maritime trade routes of Tamil Nadu',
        },
      },
      {
        key: 'details',
        label: {
          en: 'Era, location & key facts',
          ta: 'காலம், இடம் & முக்கிய தகவல்கள்',
          mix: 'Era, setting & key facts',
        },
        placeholder: {
          en: 'e.g. Chola-era engineering, stone sluices, living heritage today',
          ta: 'உ.ம்: சோழர் காலப் பொறியியல், இன்றைய பாதுகாப்பு',
          mix: 'e.g. 1000-year history, architectural genius, modern revival',
        },
      },
      {
        key: 'cta',
        label: {
          en: 'Closing reflection',
          ta: 'இறுதிப் பார்வை',
          mix: 'Closing reflection',
        },
        placeholder: {
          en: 'e.g. Wisdom carved in stone still guides our future.',
          ta: 'உ.ம்: கடந்த கால அறிவு நம் எதிர்காலத்திற்கு வழிகாட்டுகிறது.',
          mix: 'e.g. Lessons from history still shape tomorrow.',
        },
      },
    ],
  },
  {
    id: 'invitation',
    label: 'Event invitation',
    shortLabel: 'Invite',
    description: 'Warm announcement for launches, weddings, workshops, or meets',
    defaultTargetSeconds: 25,
    hasOfferAndDeadline: false,
    aiFields: [
      {
        key: 'topic',
        required: true,
        label: {
          en: 'Event name & occasion',
          ta: 'நிகழ்வின் பெயர் & விவரம்',
          mix: 'Event name & occasion',
        },
        placeholder: {
          en: 'e.g. Annual Design Meetup, Grand Store Opening, Wedding Reception',
          ta: 'உ.ம்: ஆண்டு வடிவமைப்பு சந்திப்பு, புதிய கிளை திறப்பு விழா',
          mix: 'e.g. Creator Meetup 2026 / Community Music Evening',
        },
      },
      {
        key: 'details',
        label: {
          en: 'Date, time & venue',
          ta: 'தேதி, நேரம் & இடம்',
          mix: 'Date, time & venue',
        },
        placeholder: {
          en: 'e.g. Saturday, May 16 at 5 PM · Town Hall Auditorium',
          ta: 'உ.ம்: மே 16 சனிக்கிழமை மாலை 5 மணி · நகர அரங்கம்',
          mix: 'e.g. Saturday 5 PM at City Hall Auditorium',
        },
      },
      {
        key: 'cta',
        label: {
          en: 'RSVP or entry note',
          ta: 'முன்பதிவு / அழைப்பு',
          mix: 'RSVP / entry note',
        },
        placeholder: {
          en: 'e.g. Reserve your free seat via the link below',
          ta: 'உ.ம்: குடும்பத்துடன் கலந்துகொள்ள முன்பதிவு செய்யுங்கள்',
          mix: 'e.g. Seat reserve பண்ண link click பண்ணுங்க',
        },
      },
    ],
  },
  {
    id: 'custom',
    label: 'Custom',
    shortLabel: 'Custom',
    description: 'Any custom format — podcast intro, course, announcement, or IVR',
    defaultTargetSeconds: 30,
    hasOfferAndDeadline: false,
    aiFields: [
      {
        key: 'customTypeLabel',
        label: {
          en: 'Custom format name',
          ta: 'உங்கள் வீடியோ வகை',
          mix: 'Custom video format',
        },
        placeholder: {
          en: 'e.g. Podcast intro, Course welcome, Audio guide',
          ta: 'உ.ம்: பாட்காஸ்ட் அறிமுகம், பயிற்சி வரவேற்பு',
          mix: 'e.g. Podcast intro, Course module, Event recap',
        },
      },
      {
        key: 'topic',
        required: true,
        label: {
          en: 'Main topic or purpose',
          ta: 'முக்கிய பொருள் / நோக்கம்',
          mix: 'Main topic or purpose',
        },
        placeholder: {
          en: 'e.g. Welcome listeners to our weekly tech podcast',
          ta: 'உ.ம்: வாராந்திர தொழில்நுட்ப உரையாடல் அறிமுகம்',
          mix: 'e.g. Welcome learners to Module 1',
        },
      },
      {
        key: 'details',
        label: {
          en: 'Tone & key points',
          ta: 'தொனி & முக்கிய குறிப்புகள்',
          mix: 'Tone & key points',
        },
        placeholder: {
          en: 'e.g. Friendly host tone, mention episode themes and schedule',
          ta: 'உ.ம்: இனிமையான குரல், முக்கியப் பகுதிகள்',
          mix: 'e.g. Warm host vibe + 3 quick highlights',
        },
      },
      {
        key: 'cta',
        label: {
          en: 'Closing line',
          ta: 'இறுதி வரி',
          mix: 'Closing line',
        },
        placeholder: {
          en: 'e.g. Let us jump right in.',
          ta: 'உ.ம்: வாருங்கள் தொடங்கலாம்.',
          mix: 'e.g. Let us get started!',
        },
      },
    ],
  },
];

export function getVideoTypeMeta(videoType?: VideoType): VideoTypeOption {
  return (
    VIDEO_TYPE_OPTIONS.find((item) => item.id === videoType) ||
    VIDEO_TYPE_OPTIONS[2] // default 'short' for existing neutral projects
  );
}

export function getVideoTypeLabel(videoType?: VideoType, customLabel?: string): string {
  if (videoType === 'custom' && customLabel?.trim()) {
    return customLabel.trim();
  }
  return getVideoTypeMeta(videoType).label;
}

export function validateAiWriterInput(params: {
  videoType: VideoType;
  topic: string;
  offer: string;
}): string | null {
  if (!params.topic.trim()) {
    return params.videoType === 'ad'
      ? 'Please enter the product or business type.'
      : 'Please enter the main topic or title for your video.';
  }
  if (params.videoType === 'ad' && !params.offer.trim()) {
    return 'Please enter the offer or main promise for your ad.';
  }
  return null;
}
