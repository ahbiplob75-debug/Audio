export const DEFAULT_STORY_TITLE = 'বিয়ের আসরে ভিখারির রূপার বালা';

export const DEFAULT_STORY_TEXT = `বিয়ের আসরে এক ভিখারিকে গলা ধাক্কা দেওয়া হলো।
থালাটা গড়িয়ে গেল, আর পোটলা থেকে পড়ল একটা রূপার বালা।
বালার ভেতরে লেখা কনের নাম!
"এই বালা কে আনল?"
কনের বাবা ছুটে গিয়ে ভিখারির পায়ে পড়লেন।
"আমারে মাফ কইরা দেন, ভাই!"
ঠিক তখনই বরের বাবা ভিখারিকে দেখে চমকে উঠল।
"এই বুড়ারে বাইর না করলে বিয়া হইব না!"
তারপর কনের বাবা যা করলেন, কেউ ভাবেনি।
পুরো গল্পটা দেখুন আমাদের চ্যানেলে।`;

export const DEFAULT_STYLE_DIRECTION =
  'প্রমিত নয়, বাংলাদেশের গ্রামের গল্প বলার ভঙ্গিতে পড়ো। ধীরে, স্পষ্ট করে, টানটান আবেগ দিয়ে। প্রতি লাইনের পরে একটু থামবে।';

export interface VoiceOption {
  id: string;
  nameBn: string;
  toneBn: string;
  recommendedFor: string;
}

export const VOICE_OPTIONS: VoiceOption[] = [
  {
    id: 'Charon',
    nameBn: 'চারন (গভীর ও গম্ভীর)',
    toneBn: 'ভারী, অভিজ্ঞ গ্রাম্য কথকের মতো',
    recommendedFor: 'রহস্য ও আবেগঘন গল্প',
  },
  {
    id: 'Fenrir',
    nameBn: 'ফেনরির (দৃঢ় ও নাটকীয়)',
    toneBn: 'উত্তেজনা ও সংলাপে জোরালো অভিব্যক্তি',
    recommendedFor: 'সংঘাতের দৃশ্য ও সংলাপ',
  },
  {
    id: 'Puck',
    nameBn: 'পাক (প্রাণবন্ত ও স্পষ্ট)',
    toneBn: 'সহজ-সরল, দ্রুত ও সজীব বর্ণনা',
    recommendedFor: 'চটপটে গ্রাম্য আড্ডা',
  },
  {
    id: 'Kore',
    nameBn: 'কোর (কোমল ও আবেগী)',
    toneBn: 'শান্ত, করুণ ও স্পষ্ট উচ্চারণ',
    recommendedFor: 'মমতা ও পারিবারিক গল্প',
  },
  {
    id: 'Zephyr',
    nameBn: 'জেফির (স্নিগ্ধ ও মসৃণ)',
    toneBn: 'নরম সুরে ধীরে ধীরে গল্প বলা',
    recommendedFor: 'শান্ত ও মর্মস্পর্শী বর্ণনা',
  },
];

export interface NarrationPreset {
  id: 'village-suspense' | 'village-emotional' | 'village-mystery';
  labelBn: string;
  descriptionBn: string;
  stylePrompt: string;
  defaultPauseSeconds: number;
  defaultPace: 'slow' | 'medium' | 'dramatic';
}

export const NARRATION_PRESETS: NarrationPreset[] = [
  {
    id: 'village-suspense',
    labelBn: 'গ্রাম্য টানটান গল্প',
    descriptionBn: 'প্রমিত নয়, ধীরে ও স্পষ্ট করে টানটান আবেগ',
    stylePrompt: DEFAULT_STYLE_DIRECTION,
    defaultPauseSeconds: 0.9,
    defaultPace: 'slow',
  },
  {
    id: 'village-emotional',
    labelBn: 'করুণ ও মর্মস্পর্শী',
    descriptionBn: 'ভেজা গলায় ধীর লয়ে পারিবারিক আবেগ',
    stylePrompt:
      'বাংলাদেশের গ্রামের মানুষের মতো করুণ, কোমল ও মর্মস্পর্শী কণ্ঠে পড়ো। প্রমিত সংবাদ পাঠের মতো নয়। ধীরে, আবেগে গলা ভারী করে, প্রতিটি লাইনের পর একটু বিরতি নিয়ে পড়ো।',
    defaultPauseSeconds: 1.2,
    defaultPace: 'slow',
  },
  {
    id: 'village-mystery',
    labelBn: 'নাটকীয় রহস্য',
    descriptionBn: 'উদ্ধৃতি ও চমকের আগে গভীর বিরতি',
    stylePrompt:
      'বাংলাদেশের গ্রামীণ আসরে রহস্যময় গল্প বলার মতো নিচু ও নাটকীয় স্বরে পড়ো। সংলাপগুলো স্পষ্ট আঞ্চলিক টানে বলো এবং চমকের লাইনের আগে একটু থেমে উত্তেজনা তৈরি করো।',
    defaultPauseSeconds: 1.1,
    defaultPace: 'dramatic',
  },
];

export const HERO_COURTYARD_IMG =
  `${import.meta.env.BASE_URL}src/assets/images/rural_bengal_courtyard_1798200890858.jpg`;
export const SILVER_BANGLE_IMG =
  `${import.meta.env.BASE_URL}src/assets/images/silver_bangle_story_1798200891632.jpg`;

export const SHEETS_SCOPES = ['https://www.googleapis.com/auth/spreadsheets'];
