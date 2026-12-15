import type { CameraMotion, Scene, SceneCharacter } from '../types/studio';

export type MouthShape = 'closed' | 'small' | 'open' | 'wide' | 'oh';

export interface CameraTransform {
  zoom: number;
  offsetX: number; // normalized -0.25..0.25
  offsetY: number; // normalized -0.25..0.25
}

/**
 * Computes an expressive lip-sync mouth shape from dialogue text and local time.
 * Produces natural pauses on punctuation and spaces, and syllable rhythm on vowels/consonants.
 */
export function computeMouthShape(
  dialogue: string,
  localTime: number,
  sceneDuration: number,
  isSpeaking: boolean
): MouthShape {
  if (!isSpeaking || !dialogue.trim()) return 'closed';

  // Keep speech cadence lively over the active 88% of scene duration
  const activeSpan = Math.max(0.5, sceneDuration * 0.9);
  if (localTime > activeSpan) return 'closed';

  const chars = dialogue.trim();
  const speechRateCharsPerSec = Math.max(12, Math.min(22, chars.length / activeSpan));
  const charIndex = Math.floor(localTime * speechRateCharsPerSec);
  if (charIndex >= chars.length) return 'closed';

  const ch = chars[charIndex].toLowerCase();
  if (ch === ' ' || ch === '.' || ch === ',' || ch === '!' || ch === '?') {
    return 'closed';
  }
  if (ch === 'o' || ch === 'u' || ch === 'w') return 'oh';
  if (ch === 'a' || ch === 'h') return 'wide';
  if (ch === 'e' || ch === 'i' || ch === 'y') return 'open';

  // Alternate consonant openness cleanly with time
  const pulse = Math.sin(localTime * 22);
  return pulse > 0.25 ? 'open' : pulse > -0.35 ? 'small' : 'closed';
}

/**
 * Deterministic blink factor (0 = open eyes, 1 = closed blink)
 */
export function computeBlinkAmount(localTime: number, seedOffset: number): number {
  const period = 3.4 + (seedOffset % 1.3);
  const phase = (localTime + seedOffset) % period;
  if (phase > period - 0.14) {
    const t = (phase - (period - 0.14)) / 0.14;
    return Math.sin(t * Math.PI);
  }
  return 0;
}

/**
 * Interpolates a character's X position across the scene if `targetX` is set.
 */
export function computeCharacterX(character: SceneCharacter, progress: number): number {
  if (typeof character.targetX !== 'number' || Number.isNaN(character.targetX)) {
    return character.x;
  }
  const clamped = Math.max(0, Math.min(1, progress));
  // Smooth ease-in-out
  const eased = clamped < 0.5 ? 2 * clamped * clamped : 1 - Math.pow(-2 * clamped + 2, 2) / 2;
  return character.x + (character.targetX - character.x) * eased;
}

/**
 * Computes subtle, smooth camera zoom and pan offsets for cinematic cartoon shots.
 */
export function computeCameraTransform(
  motion: CameraMotion,
  progress: number,
  scene: Scene
): CameraTransform {
  const p = Math.max(0, Math.min(1, progress));
  // Smooth cubic ease
  const ease = p * p * (3 - 2 * p);

  switch (motion) {
    case 'zoom-in':
      return { zoom: 1 + ease * 0.14, offsetX: 0, offsetY: -ease * 0.02 };
    case 'zoom-out':
      return { zoom: 1.14 - ease * 0.14, offsetX: 0, offsetY: -(1 - ease) * 0.02 };
    case 'pan-right':
      return { zoom: 1.1, offsetX: -0.04 + ease * 0.08, offsetY: 0 };
    case 'pan-left':
      return { zoom: 1.1, offsetX: 0.04 - ease * 0.08, offsetY: 0 };
    case 'focus-speaker': {
      const speaker = scene.characters.find((c) => c.id === scene.speakerId);
      if (!speaker) return { zoom: 1.06, offsetX: 0, offsetY: 0 };
      const sx = computeCharacterX(speaker, p);
      // Shift view gently toward speaker's horizontal position
      const targetOffset = ((sx - 50) / 100) * 0.14;
      return {
        zoom: 1.04 + ease * 0.1,
        offsetX: targetOffset * ease,
        offsetY: -0.025 * ease,
      };
    }
    case 'static':
    default:
      return { zoom: 1, offsetX: 0, offsetY: 0 };
  }
}
