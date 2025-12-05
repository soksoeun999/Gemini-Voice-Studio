
export enum VoicePersona {
  Man = 'Man',
  Woman = 'Woman',
  YoungMan = 'Young Man',
  YoungWoman = 'Young Woman',
  OldMan = 'Old Man',
  OldWoman = 'Old Woman',
  Boy = 'Boy',
  Girl = 'Girl',
  Storyteller = 'Storyteller',
  NewsAnchor = 'News Anchor'
}

export enum SpeechSpeed {
  Slow = 'Slow',
  Normal = 'Normal',
  Fast = 'Fast'
}

export enum AudioEffect {
  None = 'None',
  SoftReverb = 'Soft Reverb',
  HeavyReverb = 'Heavy Reverb',
  Echo = 'Echo',
  Robotic = 'Robotic',
  DeepSpace = 'Deep Space',
  Cartoonish = 'Cartoonish',
  Underwater = 'Underwater'
}

export const SUPPORTED_LANGUAGES = [
  "Auto-detect",
  "Khmer",
  "English",
  "French",
  "Spanish",
  "Chinese",
  "Japanese",
  "Korean",
  "Thai",
  "Vietnamese",
  "German",
  "Russian",
  "Hindi",
  "Indonesian"
] as const;

export type InputLanguage = typeof SUPPORTED_LANGUAGES[number];

export interface GeneratedAudio {
  id: string;
  url: string; // Blob URL for playback/download
  persona: VoicePersona;
  speed: SpeechSpeed;
  effect: AudioEffect;
  pitch: number;
  volume: number;
  textSnippet: string;
  fullText: string;
  createdAt: number;
  duration: number; // Approximate duration in seconds
}

export interface VoicePreset {
  id: string;
  name: string;
  persona: VoicePersona;
  speed: SpeechSpeed;
  effect: AudioEffect;
  pitch: number;
  speechVolume: number;
}

// Helper mapping to Gemini prebuilt voices
export const PersonaVoiceMap: Record<VoicePersona, string> = {
  [VoicePersona.Man]: 'Fenrir', // Deep, strong
  [VoicePersona.Woman]: 'Kore', // Clear, feminine
  [VoicePersona.YoungMan]: 'Zephyr', // Youthful, energetic
  [VoicePersona.YoungWoman]: 'Kore', // Clear, bright
  [VoicePersona.OldMan]: 'Charon', // Deep, potentially gravelly
  [VoicePersona.OldWoman]: 'Puck', // Soft, can be styled
  [VoicePersona.Boy]: 'Zephyr', // Higher pitched, energetic
  [VoicePersona.Girl]: 'Kore', // Re-use Kore
  [VoicePersona.Storyteller]: 'Charon', // Engaging, deep
  [VoicePersona.NewsAnchor]: 'Fenrir', // Authoritative, clear
};
