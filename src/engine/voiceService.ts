import type { Scene, SceneAudio } from '../types/studio';
import {
  buildVoiceCacheKey,
  resolveCharacterVoiceProfile,
} from './voiceProfiles';

export interface GeneratedVoiceClip {
  signature: string;
  dataUrl: string;
  durationSec: number;
  voiceName: string;
  voiceLabel: string;
  fileName: string;
}

const DB_NAME = 'tooncraft_voices_v1';
const STORE_NAME = 'clips';

const memoryCache = new Map<string, GeneratedVoiceClip>();
const inFlightRequests = new Map<string, Promise<GeneratedVoiceClip>>();

const FALLBACK_CLOUD_API_BASE =
  'https://ais-pre-xsubtblv33lm7tk5yvzhbr-997915545953.asia-northeast1.run.app';

function getApiBaseUrl(): string {
  const configured =
    typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_BASE_URL
      ? String(import.meta.env.VITE_API_BASE_URL).replace(/\/+$/, '')
      : '';
  if (configured) return configured;

  if (typeof window !== 'undefined') {
    const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } })
      .Capacitor;
    const isNativeCap = Boolean(cap?.isNativePlatform?.());
    const isCapOrigin =
      window.location.protocol === 'capacitor:' ||
      (window.location.hostname === 'localhost' && window.location.port === '');
    if (isNativeCap || isCapOrigin) {
      return FALLBACK_CLOUD_API_BASE;
    }
  }
  return '';
}

function openVoiceDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'signature' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function readFromIdb(signature: string): Promise<GeneratedVoiceClip | null> {
  const db = await openVoiceDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(signature);
      req.onsuccess = () => {
        const val = req.result as GeneratedVoiceClip | undefined;
        resolve(val && typeof val.dataUrl === 'string' ? val : null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function writeToIdb(clip: GeneratedVoiceClip): Promise<void> {
  const db = await openVoiceDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(clip);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export function getSceneSpeaker(scene: Scene) {
  return scene.characters.find((c) => c.id === scene.speakerId) ?? null;
}

export function getSceneVoiceSignature(scene: Scene): string | null {
  const text = scene.dialogue.trim();
  if (!text || scene.voiceStyle === 'none') {
    return null;
  }
  const speaker = getSceneSpeaker(scene);
  return buildVoiceCacheKey(
    text,
    scene.voiceStyle,
    speaker?.archetype,
    speaker?.expression
  );
}

export function getSceneVoiceProfile(scene: Scene) {
  const speaker = getSceneSpeaker(scene);
  return resolveCharacterVoiceProfile(
    scene.voiceStyle,
    speaker?.archetype,
    speaker?.expression
  );
}

export function hasCustomUploadedVoice(scene: Scene): boolean {
  return Boolean(scene.audio?.dataUrl && !scene.audio.isGeneratedVoice);
}

export function hasMatchingGeneratedVoice(scene: Scene): boolean {
  const sig = getSceneVoiceSignature(scene);
  if (!sig) return false;
  if (scene.audio?.isGeneratedVoice && scene.audio.voiceSignature === sig) {
    return Boolean(scene.audio.dataUrl || memoryCache.has(sig));
  }
  return memoryCache.has(sig);
}

export function sceneNeedsVoiceGeneration(scene: Scene): boolean {
  const sig = getSceneVoiceSignature(scene);
  if (!sig) return false;
  if (hasCustomUploadedVoice(scene)) return false;
  return !hasMatchingGeneratedVoice(scene);
}

export function buildSceneAudioFromClip(
  clip: GeneratedVoiceClip,
  existingVolume = 1
): SceneAudio {
  return {
    dataUrl: clip.dataUrl,
    fileName: clip.fileName,
    durationSec: clip.durationSec,
    volume: existingVolume,
    isGeneratedVoice: true,
    voiceSignature: clip.signature,
  };
}

export async function getCachedSceneVoice(
  scene: Scene
): Promise<GeneratedVoiceClip | null> {
  const sig = getSceneVoiceSignature(scene);
  if (!sig) return null;

  if (
    scene.audio?.isGeneratedVoice &&
    scene.audio.voiceSignature === sig &&
    scene.audio.dataUrl
  ) {
    const profile = getSceneVoiceProfile(scene);
    const clip: GeneratedVoiceClip = {
      signature: sig,
      dataUrl: scene.audio.dataUrl,
      durationSec: scene.audio.durationSec ?? 0,
      voiceName: profile?.voiceName ?? 'Puck',
      voiceLabel: profile?.label ?? 'Character Voice',
      fileName: scene.audio.fileName ?? 'Character Voice',
    };
    memoryCache.set(sig, clip);
    return clip;
  }

  const fromMem = memoryCache.get(sig);
  if (fromMem) return fromMem;

  const fromIdb = await readFromIdb(sig);
  if (fromIdb) {
    memoryCache.set(sig, fromIdb);
    return fromIdb;
  }

  return null;
}

export async function generateSceneVoice(
  scene: Scene,
  options?: { force?: boolean; signal?: AbortSignal }
): Promise<GeneratedVoiceClip> {
  const text = scene.dialogue.trim();
  if (!text) {
    throw new Error('Add dialogue text first so the character has something to say.');
  }
  if (scene.voiceStyle === 'none') {
    throw new Error('Cartoon Voice is set to Silent. Pick a character voice first.');
  }

  const speaker = getSceneSpeaker(scene);
  const sig = buildVoiceCacheKey(
    text,
    scene.voiceStyle,
    speaker?.archetype,
    speaker?.expression
  );

  if (!options?.force) {
    const cached = await getCachedSceneVoice(scene);
    if (cached) return cached;
  }

  const existingInFlight = !options?.force ? inFlightRequests.get(sig) : undefined;
  if (existingInFlight) {
    return existingInFlight;
  }

  const requestPromise = (async () => {
    const url = `${getApiBaseUrl()}/api/tts/speak`;
    const bodyJson = JSON.stringify({
      text,
      voiceStyle: scene.voiceStyle,
      archetype: speaker?.archetype,
      expression: speaker?.expression,
    });

    type TtsSpeakApiResponse = {
      audioDataUrl?: string;
      durationSec?: number;
      voiceName?: string;
      voiceLabel?: string;
      error?: string;
    };

    let response: Response | null = null;
    let payload: TtsSpeakApiResponse | null = null;

    for (let attempt = 0; attempt < 2; attempt += 1) {
      response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: bodyJson,
        signal: options?.signal,
      });

      const rawJson: unknown = await response.json().catch(() => null);
      payload =
        rawJson && typeof rawJson === 'object' ? (rawJson as TtsSpeakApiResponse) : null;
      if (response.ok && payload?.audioDataUrl) {
        break;
      }
      if (attempt === 0 && (response.status === 429 || response.status === 503)) {
        await new Promise((resolve) => setTimeout(resolve, 2200));
        continue;
      }
      break;
    }

    if (!response?.ok || !payload?.audioDataUrl) {
      throw new Error(
        payload?.error || `Voice generation failed (HTTP ${response?.status ?? 'network'}).`
      );
    }

    const speakerName = speaker?.name || 'Narrator';
    const clip: GeneratedVoiceClip = {
      signature: sig,
      dataUrl: payload.audioDataUrl,
      durationSec: Number(payload.durationSec) || 0,
      voiceName: payload.voiceName || 'Puck',
      voiceLabel: payload.voiceLabel || 'Character Voice',
      fileName: `${speakerName} (${payload.voiceLabel || payload.voiceName || 'AI Voice'})`,
    };

    memoryCache.set(sig, clip);
    await writeToIdb(clip);
    return clip;
  })();

  inFlightRequests.set(sig, requestPromise);
  try {
    return await requestPromise;
  } finally {
    inFlightRequests.delete(sig);
  }
}
