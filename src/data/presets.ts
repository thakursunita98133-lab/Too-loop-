import type {
  BackdropMeta,
  CartoonProject,
  CharacterAccessory,
  CharacterExpression,
  CharacterPose,
  CharacterPreset,
  Scene,
  SceneCharacter,
} from '../types/studio';

export const CHARACTER_PRESETS: CharacterPreset[] = [
  {
    id: 'raju',
    archetype: 'boy',
    label: 'Raju',
    role: 'Bachha · Boy',
    defaultName: 'Raju',
    skinColor: '#F3C09A',
    hairColor: '#1E1B2E',
    outfitColor: '#E11D48',
    accentColor: '#F59E0B',
    accessory: 'none',
    voicePitch: 1.25,
    defaultVoiceStyle: 'boy',
  },
  {
    id: 'chinki',
    archetype: 'girl',
    label: 'Chinki',
    role: 'Bachhi · Girl',
    defaultName: 'Chinki',
    skinColor: '#F5C6A5',
    hairColor: '#2A1810',
    outfitColor: '#0D9488',
    accentColor: '#F43F5E',
    accessory: 'bow',
    voicePitch: 1.48,
    defaultVoiceStyle: 'girl',
  },
  {
    id: 'chintu',
    archetype: 'sidekick',
    label: 'Chintu',
    role: 'Chhota Bachha',
    defaultName: 'Chintu',
    skinColor: '#E8B189',
    hairColor: '#3B2314',
    outfitColor: '#2563EB',
    accentColor: '#FACC15',
    accessory: 'cap',
    voicePitch: 1.38,
    defaultVoiceStyle: 'funny',
  },
  {
    id: 'saas',
    archetype: 'grandma',
    label: 'Saas Maa',
    role: 'Mother-in-Law',
    defaultName: 'Saas Maa',
    skinColor: '#E8B590',
    hairColor: '#334155',
    outfitColor: '#9D174D',
    accentColor: '#FACC15',
    accessory: 'none',
    voicePitch: 0.96,
    defaultVoiceStyle: 'woman',
  },
  {
    id: 'sasur',
    archetype: 'elder',
    label: 'Sasur Ji',
    role: 'Father-in-Law',
    defaultName: 'Sasur Ji',
    skinColor: '#DDA982',
    hairColor: '#CBD5E1',
    outfitColor: '#475569',
    accentColor: '#F59E0B',
    accessory: 'glasses',
    voicePitch: 0.82,
    defaultVoiceStyle: 'man',
  },
  {
    id: 'dada',
    archetype: 'elder',
    label: 'Dada Ji',
    role: 'Grandfather',
    defaultName: 'Dada Ji',
    skinColor: '#DFAA83',
    hairColor: '#E2E8F0',
    outfitColor: '#D97706',
    accentColor: '#FEF3C7',
    accessory: 'glasses',
    voicePitch: 0.78,
    defaultVoiceStyle: 'deep',
  },
  {
    id: 'dadi',
    archetype: 'grandma',
    label: 'Dadi Maa',
    role: 'Grandmother',
    defaultName: 'Dadi Maa',
    skinColor: '#E5B28D',
    hairColor: '#E2E8F0',
    outfitColor: '#BE185D',
    accentColor: '#FDE68A',
    accessory: 'glasses',
    voicePitch: 0.94,
    defaultVoiceStyle: 'woman',
  },
  {
    id: 'bahu',
    archetype: 'woman',
    label: 'Bahu / Maa',
    role: 'Mom · Ad Host',
    defaultName: 'Bahu',
    skinColor: '#F2BF9A',
    hairColor: '#1E1B2E',
    outfitColor: '#0F766E',
    accentColor: '#F59E0B',
    accessory: 'none',
    voicePitch: 1.08,
    defaultVoiceStyle: 'woman',
  },
  {
    id: 'papa',
    archetype: 'man',
    label: 'Papa / Host',
    role: 'Dad · Ad Anchor',
    defaultName: 'Papa',
    skinColor: '#E5B18B',
    hairColor: '#1E293B',
    outfitColor: '#1D4ED8',
    accentColor: '#F59E0B',
    accessory: 'none',
    voicePitch: 0.92,
    defaultVoiceStyle: 'man',
  },
  {
    id: 'sheru',
    archetype: 'lion',
    label: 'Sheru',
    role: 'Jungle Mascot',
    defaultName: 'Sheru',
    skinColor: '#F59E0B',
    hairColor: '#9A3412',
    outfitColor: '#16A34A',
    accentColor: '#FDE68A',
    accessory: 'none',
    voicePitch: 0.88,
    defaultVoiceStyle: 'deep',
  },
  {
    id: 'bolt',
    archetype: 'robot',
    label: 'Prof. Bolt',
    role: 'Quirky Bot',
    defaultName: 'Bolt',
    skinColor: '#94A3B8',
    hairColor: '#38BDF8',
    outfitColor: '#4F46E5',
    accentColor: '#22D3EE',
    accessory: 'none',
    voicePitch: 1.12,
    defaultVoiceStyle: 'robot',
  },
];

export const BACKDROPS: BackdropMeta[] = [
  {
    id: 'village',
    name: 'Sunny Village',
    previewTop: '#38BDF8',
    previewBottom: '#4ADE80',
    accent: '#F59E0B',
  },
  {
    id: 'forest',
    name: 'Magical Forest',
    previewTop: '#0F766E',
    previewBottom: '#166534',
    accent: '#A3E635',
  },
  {
    id: 'park',
    name: 'City Park',
    previewTop: '#60A5FA',
    previewBottom: '#22C55E',
    accent: '#F97316',
  },
  {
    id: 'classroom',
    name: 'Classroom',
    previewTop: '#FEF3C7',
    previewBottom: '#92400E',
    accent: '#15803D',
  },
  {
    id: 'livingroom',
    name: 'Cozy Home',
    previewTop: '#FDE68A',
    previewBottom: '#B45309',
    accent: '#E11D48',
  },
  {
    id: 'rooftop',
    name: 'Night Rooftop',
    previewTop: '#0F172A',
    previewBottom: '#312E81',
    accent: '#FDE047',
  },
  {
    id: 'beach',
    name: 'Sunset Beach',
    previewTop: '#FB7185',
    previewBottom: '#FBBF24',
    accent: '#0EA5E9',
  },
  {
    id: 'space',
    name: 'Space Deck',
    previewTop: '#020617',
    previewBottom: '#1E1B4B',
    accent: '#38BDF8',
  },
];

export const POSE_OPTIONS: { id: CharacterPose; label: string }[] = [
  { id: 'idle', label: 'Idle' },
  { id: 'talk', label: 'Talk' },
  { id: 'wave', label: 'Wave' },
  { id: 'walk', label: 'Walk' },
  { id: 'run', label: 'Run' },
  { id: 'jump', label: 'Jump' },
  { id: 'dance', label: 'Dance' },
  { id: 'think', label: 'Think' },
  { id: 'celebrate', label: 'Celebrate' },
];

export const EXPRESSION_OPTIONS: { id: CharacterExpression; label: string }[] = [
  { id: 'happy', label: 'Happy' },
  { id: 'excited', label: 'Excited' },
  { id: 'laughing', label: 'Laughing' },
  { id: 'surprised', label: 'Surprised' },
  { id: 'thinking', label: 'Thinking' },
  { id: 'sad', label: 'Sad' },
  { id: 'angry', label: 'Angry' },
];

export const ACCESSORY_OPTIONS: { id: CharacterAccessory; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'glasses', label: 'Glasses' },
  { id: 'cap', label: 'Cap' },
  { id: 'crown', label: 'Crown' },
  { id: 'bow', label: 'Hair Bow' },
  { id: 'headband', label: 'Headband' },
];

export const SKIN_SWATCHES = ['#FDE2CA', '#F5C6A5', '#F3C09A', '#DFAA83', '#B87A52', '#7C4D31', '#F59E0B', '#94A3B8'];
export const OUTFIT_SWATCHES = ['#E11D48', '#0D9488', '#2563EB', '#D97706', '#16A34A', '#7C3AED', '#EA580C', '#334155'];
export const HAIR_SWATCHES = ['#1E1B2E', '#2A1810', '#6D3B1E', '#D97706', '#9A3412', '#E2E8F0', '#38BDF8', '#EC4899'];

let idCounter = 100;
export function makeId(prefix: string): string {
  idCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${idCounter.toString(36)}`;
}

export function createCharacterFromPreset(
  preset: CharacterPreset,
  overrides: Partial<SceneCharacter> = {}
): SceneCharacter {
  return {
    id: makeId('char'),
    archetype: preset.archetype,
    name: preset.defaultName,
    x: 34,
    y: 84,
    scale: 1,
    flipX: false,
    pose: 'talk',
    expression: 'happy',
    skinColor: preset.skinColor,
    hairColor: preset.hairColor,
    outfitColor: preset.outfitColor,
    accentColor: preset.accentColor,
    accessory: preset.accessory,
    voicePitch: preset.voicePitch,
    ...overrides,
  };
}

export function createStarterProject(): CartoonProject {
  const byId = (id: string) =>
    CHARACTER_PRESETS.find((p) => p.id === id) ?? CHARACTER_PRESETS[0];

  const raju1 = createCharacterFromPreset(byId('raju'), {
    id: 'char-raju-1',
    x: 30,
    y: 84,
    pose: 'wave',
    expression: 'excited',
  });
  const chinki1 = createCharacterFromPreset(byId('chinki'), {
    id: 'char-chinki-1',
    x: 68,
    y: 84,
    flipX: true,
    pose: 'idle',
    expression: 'happy',
  });

  const raju2 = createCharacterFromPreset(byId('raju'), {
    id: 'char-raju-2',
    x: 24,
    targetX: 40,
    y: 85,
    pose: 'walk',
    expression: 'happy',
  });
  const chinki2 = createCharacterFromPreset(byId('chinki'), {
    id: 'char-chinki-2',
    x: 64,
    y: 85,
    flipX: true,
    pose: 'talk',
    expression: 'surprised',
  });
  const sheru2 = createCharacterFromPreset(byId('sheru'), {
    id: 'char-sheru-2',
    x: 82,
    y: 85,
    flipX: true,
    scale: 1.08,
    pose: 'wave',
    expression: 'laughing',
  });

  const sheru3 = createCharacterFromPreset(byId('sheru'), {
    id: 'char-sheru-3',
    x: 32,
    y: 85,
    scale: 1.1,
    pose: 'talk',
    expression: 'happy',
  });
  const chintu3 = createCharacterFromPreset(byId('chintu'), {
    id: 'char-chintu-3',
    x: 66,
    y: 85,
    flipX: true,
    pose: 'jump',
    expression: 'excited',
  });

  const raju4 = createCharacterFromPreset(byId('raju'), {
    id: 'char-raju-4',
    x: 26,
    y: 84,
    pose: 'dance',
    expression: 'laughing',
  });
  const chinki4 = createCharacterFromPreset(byId('chinki'), {
    id: 'char-chinki-4',
    x: 50,
    y: 84,
    pose: 'celebrate',
    expression: 'excited',
  });
  const sheru4 = createCharacterFromPreset(byId('sheru'), {
    id: 'char-sheru-4',
    x: 74,
    y: 84,
    flipX: true,
    scale: 1.08,
    pose: 'dance',
    expression: 'happy',
  });

  const scenes: Scene[] = [
    {
      id: 'scene-1',
      title: 'Village Morning',
      duration: 7,
      backdrop: 'village',
      characters: [raju1, chinki1],
      speakerId: raju1.id,
      dialogue: 'Namaste dosto! Aaj hum magical jungle ka raaz dhundhne jaa rahe hain!',
      subtitleMode: 'bubble',
      cameraMotion: 'zoom-in',
      transition: 'fade',
      voiceStyle: 'boy',
    },
    {
      id: 'scene-2',
      title: 'Entering the Forest',
      duration: 8,
      backdrop: 'forest',
      characters: [raju2, chinki2, sheru2],
      speakerId: chinki2.id,
      dialogue: 'Dekho Raju! Woh toh hamara dost Sheru hai, jo humein aage ka raasta dikhayega!',
      subtitleMode: 'bubble',
      cameraMotion: 'pan-right',
      transition: 'slide',
      voiceStyle: 'girl',
    },
    {
      id: 'scene-3',
      title: 'Sheru Shares the Map',
      duration: 8,
      backdrop: 'forest',
      characters: [sheru3, chintu3],
      speakerId: sheru3.id,
      dialogue: 'Chalo sab milkar aage badhte hain—aaj ki kahani jitni chaho utni lambi banao!',
      subtitleMode: 'bubble',
      cameraMotion: 'focus-speaker',
      transition: 'fade',
      voiceStyle: 'deep',
    },
    {
      id: 'scene-4',
      title: 'Sunset Celebration',
      duration: 7,
      backdrop: 'beach',
      characters: [raju4, chinki4, sheru4],
      speakerId: chinki4.id,
      dialogue: 'Wah! Hamara adventure poora hua. Agle episode ke liye aur scenes add karo!',
      subtitleMode: 'bubble',
      cameraMotion: 'zoom-out',
      transition: 'iris',
      voiceStyle: 'girl',
    },
  ];

  return {
    id: 'project-starter-episode',
    title: 'Raju & Chinki — Jungle Mystery',
    aspectRatio: '16:9',
    fps: 30,
    renderStyle: 'ghibli',
    bgmEnabled: false,
    bgmMood: 'playful',
    bgmVolume: 0.25,
    voiceSynthEnabled: true,
    scenes,
    updatedAt: Date.now(),
  };
}

export const SAMPLE_LONG_SCRIPT = `[village]
Raju: Good morning dosto! Aaj ka din bahut hi khaas hai kyunki humein ek purana naksha mila hai.
Chinki: Sach mein Raju? Dikhao toh sahi, is nakshe mein aakhir kya chhupa hua hai?
Chintu: Arre wah! Kya ismein sone ke laddoo ya koi khazana milega? Haha!

[forest]
Dada Ji: Dhyan se suno bachcho, yeh jungle ka sabse purana aur jaadui raasta hai.
Sheru: Ghabrao mat dosto! Main Sheru hoon aur main tum sabke saath chalunga.
Raju: Chalo team! Ab bina ruke hamara lamba cartoon episode shuru karte hain!

[rooftop]
Bolt: Scanning complete! Mere sensors bata rahe hain ki aasman mein ek chamakta hua taara dikh raha hai.
Chinki: Kitna sundar nazara hai! Hum is story mein jitne chahein utne scenes jod sakte hain.

[beach]
Raju: Aaj ka safar yaadgaar ban gaya! Video export karke sabke saath share karte hain!`;

export const SAMPLE_AD_FAMILY_SCRIPT = `[livingroom]
Saas Maa: Bahu! Aaj chai mein itni der kyun ho rahi hai? Sasur Ji aur Dada Ji kab se intezaar kar rahe hain!
Bahu: Bas ek minute Saas Maa! Nayi Masala Chai patti se bana rahi hoon, poore ghar mein khushboo fail jayegi.
Sasur Ji: Wah Bahu! Is chai ka swad toh bilkul lajawab lag raha hai.

[village]
Dada Ji: Arre bachcho, Dadi Maa ke saath aakar subah ki taazi hawa mein nashta karo!
Dadi Maa: Haan Raju aur Chinki, sabke liye garma-garam chai aur laddoo taiyar hain!
Bachhe: Yay! Dadi Maa ke haath ke laddoo aur yeh chai sabse best hai!`;
