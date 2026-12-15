export type CharacterArchetype =
  | 'boy'
  | 'girl'
  | 'sidekick'
  | 'elder'
  | 'lion'
  | 'robot';

export type CharacterPose =
  | 'idle'
  | 'talk'
  | 'walk'
  | 'run'
  | 'wave'
  | 'jump'
  | 'dance'
  | 'think'
  | 'celebrate';

export type CharacterExpression =
  | 'happy'
  | 'excited'
  | 'surprised'
  | 'angry'
  | 'sad'
  | 'thinking'
  | 'laughing';

export type CharacterAccessory =
  | 'none'
  | 'glasses'
  | 'cap'
  | 'crown'
  | 'bow'
  | 'headband';

export type BackdropId =
  | 'village'
  | 'park'
  | 'classroom'
  | 'forest'
  | 'livingroom'
  | 'rooftop'
  | 'beach'
  | 'space';

export type CameraMotion =
  | 'static'
  | 'zoom-in'
  | 'zoom-out'
  | 'pan-right'
  | 'pan-left'
  | 'focus-speaker';

export type SceneTransition = 'cut' | 'fade' | 'slide' | 'iris';

export type SubtitleMode = 'both' | 'bubble' | 'subtitle' | 'none';

export type AspectRatio = '16:9' | '9:16';

export type VoiceStyle = 'boy' | 'girl' | 'deep' | 'funny' | 'robot' | 'none';

export interface SceneCharacter {
  id: string;
  archetype: CharacterArchetype;
  name: string;
  /** Horizontal position as percentage of stage width (0..100) */
  x: number;
  /** Vertical baseline as percentage of stage height (55..94) */
  y: number;
  /** Optional target X when walking/running across the scene */
  targetX?: number;
  scale: number;
  flipX: boolean;
  pose: CharacterPose;
  expression: CharacterExpression;
  skinColor: string;
  hairColor: string;
  outfitColor: string;
  accentColor: string;
  accessory: CharacterAccessory;
  voicePitch: number;
}

export interface SceneAudio {
  /** Base64 data URL for recorded mic or uploaded audio clip */
  dataUrl?: string;
  fileName?: string;
  durationSec?: number;
  volume: number;
}

export interface Scene {
  id: string;
  title: string;
  /** Unlimited positive duration in seconds (no upper cap) */
  duration: number;
  backdrop: BackdropId;
  customBackdropDataUrl?: string;
  characters: SceneCharacter[];
  /** Character id currently speaking (drives lip-sync & speech bubble tail) */
  speakerId: string | null;
  dialogue: string;
  subtitleMode: SubtitleMode;
  cameraMotion: CameraMotion;
  transition: SceneTransition;
  voiceStyle: VoiceStyle;
  audio?: SceneAudio;
}

export interface CartoonProject {
  id: string;
  title: string;
  aspectRatio: AspectRatio;
  fps: 24 | 30;
  bgmEnabled: boolean;
  bgmMood: 'playful' | 'adventure' | 'calm' | 'mystery';
  bgmVolume: number;
  voiceSynthEnabled: boolean;
  scenes: Scene[];
  updatedAt: number;
}

export interface CharacterPreset {
  archetype: CharacterArchetype;
  label: string;
  role: string;
  defaultName: string;
  skinColor: string;
  hairColor: string;
  outfitColor: string;
  accentColor: string;
  accessory: CharacterAccessory;
  voicePitch: number;
  defaultVoiceStyle: VoiceStyle;
}

export interface BackdropMeta {
  id: BackdropId;
  name: string;
  previewTop: string;
  previewBottom: string;
  accent: string;
}

export interface TimelineLookup {
  sceneIndex: number;
  scene: Scene;
  localTime: number;
  progress: number;
  /** 0..1 blend progress if inside the incoming transition window */
  transitionProgress: number;
  previousScene: Scene | null;
}

export interface ExportSettings {
  resolution: '720p' | '1080p';
  fps: 24 | 30;
  includeBgm: boolean;
  includeVoiceAudio: boolean;
  speedMultiplier: 1 | 2;
}
