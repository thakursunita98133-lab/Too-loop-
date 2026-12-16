import type {
  CharacterArchetype,
  CharacterExpression,
  VoiceStyle,
} from '../types/studio.ts';

export type GeminiVoiceName = 'Puck' | 'Charon' | 'Kore' | 'Fenrir' | 'Zephyr';

export interface CharacterVoiceProfile {
  voiceName: GeminiVoiceName;
  stylePrompt: string;
  label: string;
}

export interface ValidatedTtsRequest {
  text: string;
  voiceStyle: Exclude<VoiceStyle, 'none'>;
  archetype?: CharacterArchetype;
  expression?: CharacterExpression;
}

const VALID_VOICE_STYLES = new Set<Exclude<VoiceStyle, 'none'>>([
  'boy',
  'girl',
  'woman',
  'man',
  'funny',
  'deep',
  'robot',
]);

const VALID_ARCHETYPES = new Set<CharacterArchetype>([
  'boy',
  'girl',
  'sidekick',
  'elder',
  'grandma',
  'woman',
  'man',
  'lion',
  'robot',
]);

const VALID_EXPRESSIONS = new Set<CharacterExpression>([
  'happy',
  'excited',
  'laughing',
  'surprised',
  'thinking',
  'sad',
  'angry',
]);

const EXPRESSION_CUES: Record<CharacterExpression, string> = {
  happy: 'cheerful and warm tone',
  excited: 'very excited, energetic and enthusiastic tone',
  laughing: 'joyful, chuckling, playful tone',
  surprised: 'amazed, wide-eyed surprised tone',
  thinking: 'curious, thoughtful tone',
  sad: 'gentle, soft, slightly sad tone',
  angry: 'firm, dramatic cartoon-angry tone',
};

export const MAX_TTS_DIALOGUE_CHARS = 800;

export function getDefaultVoiceStyleForArchetype(
  archetype: CharacterArchetype
): VoiceStyle {
  switch (archetype) {
    case 'boy':
      return 'boy';
    case 'girl':
      return 'girl';
    case 'grandma':
    case 'woman':
      return 'woman';
    case 'man':
      return 'man';
    case 'sidekick':
      return 'funny';
    case 'elder':
    case 'lion':
      return 'deep';
    case 'robot':
      return 'robot';
  }
}

export function resolveCharacterVoiceProfile(
  voiceStyle: VoiceStyle,
  archetype?: CharacterArchetype,
  expression?: CharacterExpression
): CharacterVoiceProfile | null {
  if (voiceStyle === 'none') {
    return null;
  }

  let base: CharacterVoiceProfile;
  switch (voiceStyle) {
    case 'boy':
      base = {
        voiceName: 'Puck',
        stylePrompt:
          'Playful, expressive young Indian cartoon boy speaking lively animated dialogue naturally',
        label: 'Puck · Kid Boy',
      };
      break;
    case 'girl':
      base = {
        voiceName: 'Kore',
        stylePrompt:
          'Bright, sweet, expressive young Indian cartoon girl speaking lively animated dialogue clearly',
        label: 'Kore · Kid Girl',
      };
      break;
    case 'woman':
      if (archetype === 'grandma') {
        base = {
          voiceName: 'Kore',
          stylePrompt:
            'Expressive, mature Indian grandmother or mother-in-law (Dadi / Saas) speaking animated family story dialogue clearly',
          label: 'Kore · Saas / Dadi',
        };
      } else {
        base = {
          voiceName: 'Kore',
          stylePrompt:
            'Warm, confident, expressive Indian woman or ad presenter (Bahu / Maa) speaking natural dialogue clearly',
          label: 'Kore · Woman / Bahu',
        };
      }
      break;
    case 'man':
      base = {
        voiceName: 'Charon',
        stylePrompt:
          archetype === 'elder'
            ? 'Dignified, warm, expressive Indian father-in-law (Sasur Ji) speaking animated dialogue clearly'
            : 'Confident, engaging Indian father or commercial ad anchor speaking energetic dialogue clearly',
        label: archetype === 'elder' ? 'Charon · Sasur Ji' : 'Charon · Papa / Ad Host',
      };
      break;
    case 'funny':
      base = {
        voiceName: 'Zephyr',
        stylePrompt:
          'Animated, humorous, enthusiastic cartoon comedy sidekick voice with playful energy',
        label: 'Zephyr · Funny Buddy',
      };
      break;
    case 'deep':
      if (archetype === 'lion') {
        base = {
          voiceName: 'Fenrir',
          stylePrompt:
            'Bold, warm, friendly deep cartoon lion hero voice speaking with heroic energy',
          label: 'Fenrir · Lion Hero',
        };
      } else {
        base = {
          voiceName: 'Charon',
          stylePrompt:
            'Warm, deep, wise Indian grandfather (Dada Ji) cartoon storyteller voice speaking expressively',
          label: 'Charon · Dada Ji / Elder',
        };
      }
      break;
    case 'robot':
      base = {
        voiceName: 'Fenrir',
        stylePrompt:
          'Quirky, crisp, friendly cartoon robot inventor voice with cheerful rhythmic cadence',
        label: 'Fenrir · Quirky Bot',
      };
      break;
  }

  const moodCue = expression ? EXPRESSION_CUES[expression] : undefined;
  return {
    voiceName: base.voiceName,
    label: base.label,
    stylePrompt: moodCue ? `${base.stylePrompt}, ${moodCue}` : base.stylePrompt,
  };
}

export function buildVoiceCacheKey(
  text: string,
  voiceStyle: VoiceStyle,
  archetype?: CharacterArchetype,
  expression?: CharacterExpression
): string {
  const normalizedText = text.trim().replace(/\s+/g, ' ');
  return `v1|${voiceStyle}|${archetype ?? 'any'}|${expression ?? 'happy'}|${normalizedText}`;
}

export function validateTtsRequestBody(
  body: unknown
): { ok: true; data: ValidatedTtsRequest } | { ok: false; error: string } {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Request body must be a JSON object.' };
  }

  const record = body as Record<string, unknown>;
  const rawText = typeof record.text === 'string' ? record.text.trim() : '';
  if (!rawText) {
    return { ok: false, error: 'Dialogue text is required to generate a character voice.' };
  }
  if (rawText.length > MAX_TTS_DIALOGUE_CHARS) {
    return {
      ok: false,
      error: `Dialogue text must be ${MAX_TTS_DIALOGUE_CHARS} characters or fewer.`,
    };
  }

  const rawVoiceStyle = typeof record.voiceStyle === 'string' ? record.voiceStyle : '';
  if (!VALID_VOICE_STYLES.has(rawVoiceStyle as Exclude<VoiceStyle, 'none'>)) {
    return { ok: false, error: 'Please select a valid speaking character voice style.' };
  }

  let archetype: CharacterArchetype | undefined;
  if (record.archetype !== undefined && record.archetype !== null && record.archetype !== '') {
    if (
      typeof record.archetype !== 'string' ||
      !VALID_ARCHETYPES.has(record.archetype as CharacterArchetype)
    ) {
      return { ok: false, error: 'Invalid character archetype.' };
    }
    archetype = record.archetype as CharacterArchetype;
  }

  let expression: CharacterExpression | undefined;
  if (record.expression !== undefined && record.expression !== null && record.expression !== '') {
    if (
      typeof record.expression !== 'string' ||
      !VALID_EXPRESSIONS.has(record.expression as CharacterExpression)
    ) {
      return { ok: false, error: 'Invalid character expression.' };
    }
    expression = record.expression as CharacterExpression;
  }

  return {
    ok: true,
    data: {
      text: rawText,
      voiceStyle: rawVoiceStyle as Exclude<VoiceStyle, 'none'>,
      archetype,
      expression,
    },
  };
}

/**
 * Estimates duration in seconds for Gemini TTS unary WAV output (24kHz, mono, 16-bit PCM = 48,000 B/s + 44-byte RIFF header).
 */
export function estimateWavDurationFromBase64(base64Audio: string): number {
  const clean = base64Audio.replace(/\s+/g, '');
  if (!clean) return 0;
  const padding = clean.endsWith('==') ? 2 : clean.endsWith('=') ? 1 : 0;
  const byteLength = Math.max(0, Math.floor((clean.length * 3) / 4) - padding);
  const pcmBytes = Math.max(0, byteLength - 44);
  return Math.round((pcmBytes / 48000) * 100) / 100;
}

export function computeAutoFitDuration(
  currentDuration: number,
  audioDurationSec: number
): number {
  if (!Number.isFinite(audioDurationSec) || audioDurationSec <= 0) {
    return currentDuration;
  }
  const needed = Math.ceil((audioDurationSec + 0.65) * 2) / 2;
  return needed > currentDuration ? needed : currentDuration;
}
