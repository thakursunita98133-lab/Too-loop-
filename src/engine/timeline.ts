import {
  BACKDROPS,
  CHARACTER_PRESETS,
  createCharacterFromPreset,
  makeId,
} from '../data/presets';
import type {
  BackdropId,
  CharacterExpression,
  CharacterPose,
  Scene,
  SceneCharacter,
  TimelineLookup,
} from '../types/studio';

const TRANSITION_DURATION_SEC = 0.65;

/**
 * Computes total duration across an unlimited list of scenes.
 */
export function getTotalDuration(scenes: Scene[]): number {
  return scenes.reduce((sum, s) => sum + Math.max(0.5, Number(s.duration) || 0.5), 0);
}

/**
 * Formats seconds into MM:SS.d or HH:MM:SS for long (1hr+) videos.
 */
export function formatTimecode(totalSeconds: number, showTenths = true): string {
  const clamped = Math.max(0, Number.isFinite(totalSeconds) ? totalSeconds : 0);
  const hours = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = Math.floor(clamped % 60);
  const tenths = Math.floor((clamped - Math.floor(clamped)) * 10);

  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');

  if (hours > 0) {
    const hh = String(hours).padStart(2, '0');
    return `${hh}:${mm}:${ss}`;
  }
  return showTenths ? `${mm}:${ss}.${tenths}` : `${mm}:${ss}`;
}

/**
 * Returns the start offset in seconds for each scene index.
 */
export function getSceneStartTimes(scenes: Scene[]): number[] {
  const starts: number[] = [];
  let cursor = 0;
  for (const scene of scenes) {
    starts.push(cursor);
    cursor += Math.max(0.5, scene.duration);
  }
  return starts;
}

/**
 * Resolves a global playback timestamp into the active scene, local time,
 * normalized progress, and incoming transition blend.
 */
export function resolveTimeToScene(scenes: Scene[], globalTime: number): TimelineLookup | null {
  if (scenes.length === 0) return null;

  const total = getTotalDuration(scenes);
  const t = Math.max(0, Math.min(globalTime, total));

  let elapsed = 0;
  for (let i = 0; i < scenes.length; i += 1) {
    const scene = scenes[i];
    const dur = Math.max(0.5, scene.duration);
    const isLast = i === scenes.length - 1;

    if (t < elapsed + dur || isLast) {
      const localTime = Math.max(0, Math.min(dur, t - elapsed));
      const progress = dur > 0 ? localTime / dur : 0;
      const transDur = Math.min(TRANSITION_DURATION_SEC, dur * 0.35);
      const transitionProgress =
        i > 0 && scene.transition !== 'cut' && transDur > 0 && localTime < transDur
          ? localTime / transDur
          : 1;

      return {
        sceneIndex: i,
        scene,
        localTime,
        progress,
        transitionProgress,
        previousScene: i > 0 ? scenes[i - 1] : null,
      };
    }
    elapsed += dur;
  }

  const last = scenes[scenes.length - 1];
  return {
    sceneIndex: scenes.length - 1,
    scene: last,
    localTime: last.duration,
    progress: 1,
    transitionProgress: 1,
    previousScene: scenes.length > 1 ? scenes[scenes.length - 2] : null,
  };
}

/**
 * Updates a scene's duration with NO artificial upper cap (only enforces >= 0.5s).
 */
export function sanitizeSceneDuration(value: number): number {
  if (!Number.isFinite(value) || value < 0.5) return 0.5;
  return Math.round(value * 10) / 10;
}

/**
 * Duplicates a scene right after its current index with fresh IDs.
 */
export function duplicateSceneAt(scenes: Scene[], index: number): { scenes: Scene[]; insertedIndex: number } {
  if (index < 0 || index >= scenes.length) {
    return { scenes, insertedIndex: Math.max(0, scenes.length - 1) };
  }
  const source = scenes[index];
  const idMap = new Map<string, string>();
  const clonedChars: SceneCharacter[] = source.characters.map((c) => {
    const newId = makeId('char');
    idMap.set(c.id, newId);
    return { ...c, id: newId };
  });

  const copy: Scene = {
    ...source,
    id: makeId('scene'),
    title: `${source.title} (Copy)`,
    characters: clonedChars,
    speakerId: source.speakerId ? (idMap.get(source.speakerId) ?? null) : null,
    audio: source.audio ? { ...source.audio } : undefined,
  };

  const next = [...scenes];
  next.splice(index + 1, 0, copy);
  return { scenes: next, insertedIndex: index + 1 };
}

/**
 * Removes a scene if more than one scene exists.
 */
export function deleteSceneAt(scenes: Scene[], index: number): { scenes: Scene[]; nextActiveIndex: number } {
  if (scenes.length <= 1 || index < 0 || index >= scenes.length) {
    return { scenes, nextActiveIndex: Math.min(index, Math.max(0, scenes.length - 1)) };
  }
  const next = scenes.filter((_, i) => i !== index);
  const nextActiveIndex = Math.min(index, next.length - 1);
  return { scenes: next, nextActiveIndex };
}

/**
 * Reorders a scene from fromIndex to toIndex.
 */
export function reorderScene(scenes: Scene[], fromIndex: number, toIndex: number): Scene[] {
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= scenes.length ||
    toIndex >= scenes.length
  ) {
    return scenes;
  }
  const next = [...scenes];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

/**
 * Creates a brand-new blank or contextual scene carrying over the previous backdrop.
 */
export function createBlankScene(sceneNumber: number, prevScene?: Scene): Scene {
  const preset = CHARACTER_PRESETS[(sceneNumber - 1) % CHARACTER_PRESETS.length];
  const char = createCharacterFromPreset(preset, {
    x: 42,
    y: 84,
    pose: 'talk',
    expression: 'happy',
  });

  return {
    id: makeId('scene'),
    title: `Scene ${sceneNumber}`,
    duration: 6,
    backdrop: prevScene?.backdrop ?? 'village',
    characters: [char],
    speakerId: char.id,
    dialogue: 'Naya scene yahan se shuru hota hai!',
    subtitleMode: 'bubble',
    cameraMotion: 'static',
    transition: 'fade',
    voiceStyle: preset.defaultVoiceStyle,
  };
}

function inferExpressionFromText(text: string): CharacterExpression {
  const lower = text.toLowerCase();
  if (lower.includes('haha') || lower.includes('hehe') || lower.includes('funny')) {
    return 'laughing';
  }
  if (lower.includes('?') || lower.includes('kaise') || lower.includes('kya')) {
    return 'surprised';
  }
  if (lower.includes('!') || lower.includes('wah') || lower.includes('great')) {
    return 'excited';
  }
  if (lower.includes('sorry') || lower.includes('sad') || lower.includes('dukhi')) {
    return 'sad';
  }
  if (lower.includes('gussa') || lower.includes('stop') || lower.includes('angry')) {
    return 'angry';
  }
  if (lower.includes('soch') || lower.includes('think') || lower.includes('hmm')) {
    return 'thinking';
  }
  return 'happy';
}

function inferPoseFromText(text: string): CharacterPose {
  const lower = text.toLowerCase();
  if (lower.includes('namaste') || lower.includes('hello') || lower.includes('good morning')) {
    return 'wave';
  }
  if (lower.includes('chalo') || lower.includes('walk') || lower.includes('badhte')) {
    return 'walk';
  }
  if (lower.includes('wah') || lower.includes('hooray') || lower.includes('yaadgaar')) {
    return 'celebrate';
  }
  if (lower.includes('soch') || lower.includes('hmm')) {
    return 'think';
  }
  return 'talk';
}

const SPEAKER_ALIAS_PRESETS: Array<{ keywords: string[]; presetId: string }> = [
  { keywords: ['saas', 'sasu', 'sasuma', 'mother-in-law', 'mother in law'], presetId: 'saas' },
  { keywords: ['sasur', 'father-in-law', 'father in law'], presetId: 'sasur' },
  { keywords: ['dadi', 'nani', 'grandma', 'grandmother'], presetId: 'dadi' },
  { keywords: ['dada', 'nana', 'grandpa', 'grandfather', 'baba'], presetId: 'dada' },
  { keywords: ['bahu', 'mummy', 'maa', 'mata', 'mother', 'mom', 'wife', 'patni', 'aunty', 'bhabhi', 'behen', 'lady'], presetId: 'bahu' },
  { keywords: ['papa', 'dad', 'father', 'pati', 'husband', 'host', 'anchor', 'shopkeeper', 'dukaandar', 'doctor', 'uncle', 'bhai', 'seller'], presetId: 'papa' },
  { keywords: ['bachhi', 'beti', 'girl', 'ladki', 'daughter', 'chinki', 'guddi', 'sister'], presetId: 'chinki' },
  { keywords: ['bachhe', 'bachha', 'bacha', 'beta', 'boy', 'ladka', 'kid', 'child', 'son', 'raju', 'student'], presetId: 'raju' },
  { keywords: ['chintu', 'toddler', 'baby', 'chhota', 'funny'], presetId: 'chintu' },
  { keywords: ['sheru', 'lion', 'tiger', 'sher'], presetId: 'sheru' },
  { keywords: ['bolt', 'robot', 'bot', 'ai'], presetId: 'bolt' },
];

export function matchPresetByName(
  speakerName: string,
  characterOverrides?: Record<string, string>
) {
  const clean = speakerName.trim().toLowerCase();
  const overrideId = characterOverrides?.[clean];
  if (overrideId) {
    const foundOverride = CHARACTER_PRESETS.find((p) => p.id === overrideId);
    if (foundOverride) return foundOverride;
  }

  const exact = CHARACTER_PRESETS.find(
    (p) =>
      p.defaultName.toLowerCase() === clean ||
      p.label.toLowerCase() === clean ||
      p.id.toLowerCase() === clean
  );
  if (exact) return exact;

  for (const rule of SPEAKER_ALIAS_PRESETS) {
    if (rule.keywords.some((kw) => clean.includes(kw))) {
      const matched = CHARACTER_PRESETS.find((p) => p.id === rule.presetId);
      if (matched) return matched;
    }
  }

  // Deterministic hash fallback so any custom character name gets a consistent archetype
  let hash = 0;
  for (let i = 0; i < clean.length; i += 1) {
    hash = (hash * 31 + clean.charCodeAt(i)) >>> 0;
  }
  return CHARACTER_PRESETS[hash % CHARACTER_PRESETS.length];
}

function matchBackdropToken(token: string): BackdropId | null {
  const clean = token.trim().toLowerCase().replace(/[^a-z]/g, '');
  const found = BACKDROPS.find(
    (b) => b.id === clean || b.name.toLowerCase().replace(/[^a-z]/g, '').includes(clean)
  );
  return found ? found.id : null;
}

export function extractScriptSpeakers(
  scriptText: string,
  characterOverrides?: Record<string, string>
) {
  const seen = new Set<string>();
  const speakers: Array<{
    name: string;
    key: string;
    preset: (typeof CHARACTER_PRESETS)[number];
  }> = [];

  for (const rawLine of scriptText.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || /^\[[^\]]+\]$/.test(line)) continue;
    const colonIndex = line.indexOf(':');
    if (colonIndex > 0 && colonIndex < 32) {
      const name = line.slice(0, colonIndex).trim();
      const key = name.toLowerCase();
      if (name && !seen.has(key)) {
        seen.add(key);
        speakers.push({
          name,
          key,
          preset: matchPresetByName(name, characterOverrides),
        });
      }
    }
  }
  return speakers;
}

/**
 * Parses a long multi-line cartoon or ad script into unlimited timed Scene objects.
 * Supports optional `[backdrop]` headings (e.g. `[livingroom]`, `[village]`) and
 * `Speaker: Dialogue` lines with smart family/ad character matching and overrides.
 */
export function parseScriptToScenes(
  scriptText: string,
  options: {
    wordsPerSecond?: number;
    minSceneDuration?: number;
    defaultBackdrop?: BackdropId;
    characterOverrides?: Record<string, string>;
  } = {}
): Scene[] {
  const wps = options.wordsPerSecond ?? 2.3;
  const minDur = options.minSceneDuration ?? 3.5;
  let activeBackdrop: BackdropId = options.defaultBackdrop ?? 'village';

  const lines = scriptText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const parsedEntries: { speaker: string; dialogue: string; backdrop: BackdropId }[] = [];

  for (const line of lines) {
    const bracketMatch = line.match(/^\[([^\]]+)\]$/);
    if (bracketMatch) {
      const matchedBackdrop = matchBackdropToken(bracketMatch[1]);
      if (matchedBackdrop) {
        activeBackdrop = matchedBackdrop;
      }
      continue;
    }

    const colonIndex = line.indexOf(':');
    if (colonIndex > 0 && colonIndex < 32) {
      const speaker = line.slice(0, colonIndex).trim();
      const dialogue = line.slice(colonIndex + 1).trim();
      if (speaker && dialogue) {
        parsedEntries.push({ speaker, dialogue, backdrop: activeBackdrop });
      }
    } else {
      parsedEntries.push({ speaker: 'Narrator', dialogue: line, backdrop: activeBackdrop });
    }
  }

  return parsedEntries.map((entry, idx) => {
    const wordCount = entry.dialogue.split(/\s+/).filter(Boolean).length;
    const duration = sanitizeSceneDuration(Math.max(minDur, wordCount / wps + 1.4));
    const speakerPreset = matchPresetByName(entry.speaker, options.characterOverrides);
    const expression = inferExpressionFromText(entry.dialogue);
    const pose = inferPoseFromText(entry.dialogue);

    const isLeftSpeaker = idx % 2 === 0;
    const mainChar = createCharacterFromPreset(speakerPreset, {
      name: entry.speaker === 'Narrator' ? speakerPreset.defaultName : entry.speaker,
      x: isLeftSpeaker ? 32 : 68,
      y: 84,
      flipX: !isLeftSpeaker,
      pose,
      expression,
    });

    const characters: SceneCharacter[] = [mainChar];

    // Add companion listener from previous or next dialogue in the same backdrop
    const neighbor =
      (idx > 0 && parsedEntries[idx - 1].backdrop === entry.backdrop
        ? parsedEntries[idx - 1]
        : null) ||
      (idx + 1 < parsedEntries.length && parsedEntries[idx + 1].backdrop === entry.backdrop
        ? parsedEntries[idx + 1]
        : null);

    if (neighbor && neighbor.speaker.toLowerCase() !== entry.speaker.toLowerCase()) {
      const companionPreset = matchPresetByName(neighbor.speaker, options.characterOverrides);
      const companionChar = createCharacterFromPreset(companionPreset, {
        name: neighbor.speaker === 'Narrator' ? companionPreset.defaultName : neighbor.speaker,
        x: isLeftSpeaker ? 68 : 32,
        y: 84,
        flipX: isLeftSpeaker,
        pose: 'idle',
        expression: 'happy',
      });
      characters.push(companionChar);
    }

    const backdropChanged = idx > 0 && parsedEntries[idx - 1].backdrop !== entry.backdrop;

    return {
      id: makeId('scene'),
      title: `${entry.speaker} — ${entry.backdrop[0].toUpperCase()}${entry.backdrop.slice(1)}`,
      duration,
      backdrop: entry.backdrop,
      characters,
      speakerId: mainChar.id,
      dialogue: entry.dialogue,
      subtitleMode: 'bubble',
      cameraMotion: idx % 3 === 0 ? 'zoom-in' : idx % 3 === 1 ? 'focus-speaker' : 'static',
      transition: backdropChanged ? 'slide' : idx === 0 ? 'fade' : 'cut',
      voiceStyle: speakerPreset.defaultVoiceStyle,
    };
  });
}
