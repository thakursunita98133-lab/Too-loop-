import { renderTimelineFrame } from '../renderer/stageRenderer';
import type { CartoonProject, ExportSettings, Scene } from '../types/studio';
import { measureAudioDataUrlDuration } from './audioDuration';
import { StudioAudioEngine } from './audioEngine';
import { getTotalDuration, resolveTimeToScene } from './timeline';
import { computeAutoFitDuration } from './voiceProfiles';
import {
  buildSceneAudioFromClip,
  generateSceneVoice,
  getCachedSceneVoice,
  hasCustomUploadedVoice,
} from './voiceService';

export interface ExportProgress {
  percent: number;
  currentTime: number;
  totalDuration: number;
  sceneIndex: number;
  sceneCount: number;
  status:
    | 'preparing_voices'
    | 'rendering'
    | 'finalizing'
    | 'complete'
    | 'cancelled'
    | 'error';
  voicePrepCurrent?: number;
  voicePrepTotal?: number;
  errorMessage?: string;
}

export interface ExportResult {
  blob: Blob;
  url: string;
  fileName: string;
  mimeType: string;
}

function pickSupportedMimeType(hasAudio: boolean): string {
  const candidates = hasAudio
    ? [
        'video/webm;codecs=vp8,opus',
        'video/webm;codecs=vp9,opus',
        'video/webm',
      ]
    : ['video/webm;codecs=vp8', 'video/webm;codecs=vp9', 'video/webm'];
  for (const mime of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return 'video/webm';
}

async function preloadCustomImages(project: CartoonProject): Promise<Map<string, HTMLImageElement>> {
  const map = new Map<string, HTMLImageElement>();
  const urls = Array.from(
    new Set(project.scenes.map((s) => s.customBackdropDataUrl).filter(Boolean) as string[])
  );
  await Promise.all(
    urls.map(
      (url) =>
        new Promise<void>((resolve) => {
          const img = new Image();
          img.onload = () => {
            map.set(url, img);
            resolve();
          };
          img.onerror = () => resolve();
          img.src = url;
        })
    )
  );
  return map;
}

/**
 * Ensures every speaking scene has its real AI character voice cached & attached
 * before MediaRecorder starts so exported WebM videos include spoken character dialogue.
 */
async function prepareScenesWithCharacterVoices(
  scenes: Scene[],
  totalDuration: number,
  includeAiVoices: boolean,
  onProgress: (progress: ExportProgress) => void,
  abortSignal: AbortSignal
): Promise<Scene[]> {
  const resolved: Scene[] = [...scenes];
  const pendingIndices: number[] = [];

  for (let i = 0; i < scenes.length; i += 1) {
    const scene = scenes[i];

    // 1. Customer's own recorded or uploaded voiceover: measure & fit duration so it NEVER cuts off!
    if (hasCustomUploadedVoice(scene) && scene.audio?.dataUrl) {
      const measuredSec =
        scene.audio.durationSec && scene.audio.durationSec > 0
          ? scene.audio.durationSec
          : await measureAudioDataUrlDuration(scene.audio.dataUrl);
      if (measuredSec > 0) {
        resolved[i] = {
          ...scene,
          duration: computeAutoFitDuration(scene.duration, measuredSec),
          audio: { ...scene.audio, durationSec: measuredSec },
        };
      }
      continue;
    }

    if (!includeAiVoices || !scene.dialogue.trim() || scene.voiceStyle === 'none') {
      continue;
    }

    // 2. Cached Gemini AI character voice: attach & auto-fit scene duration so dialogue finishes completely!
    const cached = await getCachedSceneVoice(scene);
    if (cached) {
      resolved[i] = {
        ...scene,
        duration: computeAutoFitDuration(scene.duration, cached.durationSec),
        audio: buildSceneAudioFromClip(cached, scene.audio?.volume ?? 1),
      };
    } else {
      pendingIndices.push(i);
    }
  }

  let failedCount = 0;
  let lastVoiceErr: string | null = null;

  for (let k = 0; k < pendingIndices.length; k += 1) {
    if (abortSignal.aborted) {
      throw new Error('Export cancelled');
    }
    const sceneIdx = pendingIndices[k];
    const scene = resolved[sceneIdx];

    onProgress({
      percent: Math.round((k / Math.max(1, pendingIndices.length)) * 100),
      currentTime: 0,
      totalDuration,
      sceneIndex: sceneIdx,
      sceneCount: scenes.length,
      status: 'preparing_voices',
      voicePrepCurrent: k + 1,
      voicePrepTotal: pendingIndices.length,
    });

    try {
      const clip = await generateSceneVoice(scene, { signal: abortSignal });
      resolved[sceneIdx] = {
        ...scene,
        duration: computeAutoFitDuration(scene.duration, clip.durationSec),
        audio: buildSceneAudioFromClip(clip, scene.audio?.volume ?? 1),
      };
      if (k < pendingIndices.length - 1) {
        await new Promise((r) => window.setTimeout(r, 180));
      }
    } catch (err) {
      if (abortSignal.aborted) {
        throw new Error('Export cancelled');
      }
      failedCount += 1;
      lastVoiceErr =
        err instanceof Error ? err.message : 'Character voice generation failed.';
      console.warn(`Voice generation failed for scene ${sceneIdx + 1}:`, err);
    }
  }

  if (failedCount > 0 && failedCount === pendingIndices.length) {
    throw new Error(
      lastVoiceErr ||
        'Could not generate character dialogue voices. Please check internet connection or record My Voiceover.'
    );
  }

  return resolved;
}

/**
 * Exports an unlimited-length cartoon project into a downloadable WebM video file
 * by streaming frames directly from an offscreen HD canvas + mixed Web Audio track
 * (real Gemini AI character voices + recorded voiceovers + optional BGM).
 */
export async function exportProjectToVideo(
  project: CartoonProject,
  settings: ExportSettings,
  onProgress: (progress: ExportProgress) => void,
  abortSignal: AbortSignal,
  preUnlockedAudioEngine?: StudioAudioEngine
): Promise<ExportResult> {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Video recording (MediaRecorder) is not supported in this browser.');
  }

  // Unlock AudioContext immediately before any async TTS network calls expire the tap gesture
  const audioEngine = preUnlockedAudioEngine ?? new StudioAudioEngine();
  audioEngine.unlock();

  const baseDuration = getTotalDuration(project.scenes);
  const scenesToExport = settings.includeVoiceAudio
    ? await prepareScenesWithCharacterVoices(
        project.scenes,
        baseDuration,
        true,
        onProgress,
        abortSignal
      )
    : project.scenes;

  if (abortSignal.aborted) {
    throw new Error('Export cancelled');
  }

  const totalDuration = getTotalDuration(scenesToExport);
  const isVertical = project.aspectRatio === '9:16';
  const baseShort = settings.resolution === '1080p' ? 1080 : 720;
  const baseLong = settings.resolution === '1080p' ? 1920 : 1280;
  const width = isVertical ? baseShort : baseLong;
  const height = isVertical ? baseLong : baseShort;

  // Keep export canvas subtly mounted in viewport so browser compositor never culls frames
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.style.position = 'fixed';
  canvas.style.left = '0';
  canvas.style.top = '0';
  canvas.style.width = '2px';
  canvas.style.height = '2px';
  canvas.style.opacity = '0.01';
  canvas.style.pointerEvents = 'none';
  document.body.appendChild(canvas);

  const cleanupCanvas = () => {
    if (canvas.parentNode) {
      canvas.parentNode.removeChild(canvas);
    }
  };

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    cleanupCanvas();
    throw new Error('Could not initialize 2D canvas context for video export.');
  }

  const customImages = await preloadCustomImages(project);
  const canvasStream = canvas.captureStream(settings.fps);
  const combinedTracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

  // Pre-decode every scene's voice track BEFORE recording starts so speech plays synchronously at frame 0
  const predecodedVoices = new Map<string, AudioBuffer>();
  if (settings.includeVoiceAudio) {
    await Promise.all(
      scenesToExport.map(async (scene) => {
        if (!scene.audio?.dataUrl) return;
        const decoded = await audioEngine.decodeDataUrl(scene.audio.dataUrl);
        if (decoded) {
          predecodedVoices.set(scene.id, decoded);
        }
      })
    );
  }

  let hasAudioTrack = false;
  const wantsAudio = settings.includeBgm || settings.includeVoiceAudio;
  if (wantsAudio) {
    try {
      const clockLive = await audioEngine.probeAudioClockRunning();
      if (clockLive) {
        const audioStream = audioEngine.getExportAudioStream();
        const audioTracks = audioStream.getAudioTracks();
        if (audioTracks.length > 0) {
          combinedTracks.push(...audioTracks);
          hasAudioTrack = true;
        }
      }
    } catch {
      // Export video-only if audio context is restricted
    }
  }

  const combinedStream = new MediaStream(combinedTracks);
  const mimeType = pickSupportedMimeType(hasAudioTrack);
  const recorder = new MediaRecorder(combinedStream, {
    mimeType,
    videoBitsPerSecond: settings.resolution === '1080p' ? 5_000_000 : 2_800_000,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) {
      chunks.push(ev.data);
    }
  };

  const stopPromise = new Promise<ExportResult>((resolve, reject) => {
    recorder.onstop = () => {
      audioEngine.stopAll();
      combinedTracks.forEach((t) => t.stop());
      cleanupCanvas();
      if (abortSignal.aborted) {
        reject(new Error('Export cancelled'));
        return;
      }
      const blob = new Blob(chunks, { type: mimeType });
      if (blob.size === 0) {
        reject(new Error('Video encoder produced an empty file. Please try again.'));
        return;
      }
      const url = URL.createObjectURL(blob);
      const safeTitle =
        project.title
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '') || 'cartoon-video';
      resolve({
        blob,
        url,
        fileName: `${safeTitle}-${settings.resolution}.webm`,
        mimeType,
      });
    };
    recorder.onerror = () => {
      audioEngine.stopAll();
      combinedTracks.forEach((t) => t.stop());
      cleanupCanvas();
      reject(new Error('MediaRecorder encountered an encoding error.'));
    };
  });

  // Render first frame before starting recorder so frame 0 is never black
  const initialLookup = resolveTimeToScene(scenesToExport, 0);
  if (initialLookup) {
    renderTimelineFrame(ctx, initialLookup, width, height, {
      isPlaying: true,
      customImages,
      showSelectionRings: false,
      renderStyle: project.renderStyle ?? 'ghibli',
    });
  }

  recorder.start(500); // Flush chunks every 500ms for smooth long-video memory behavior

  if (settings.includeBgm && project.bgmEnabled) {
    audioEngine.startBgm(project.bgmMood, project.bgmVolume, {
      toSpeakers: false,
      toStream: true,
    });
  }

  let lastSceneIndex = -1;
  const startWall = performance.now();
  const speed = settings.speedMultiplier;

  return new Promise<ExportResult>((resolve, reject) => {
    const tick = () => {
      if (abortSignal.aborted) {
        audioEngine.stopAll();
        if (recorder.state !== 'inactive') recorder.stop();
        onProgress({
          percent: 0,
          currentTime: 0,
          totalDuration,
          sceneIndex: 0,
          sceneCount: scenesToExport.length,
          status: 'cancelled',
        });
        reject(new Error('Export cancelled'));
        return;
      }

      const elapsedSec = ((performance.now() - startWall) / 1000) * speed;
      const clampedTime = Math.min(elapsedSec, totalDuration);
      const lookup = resolveTimeToScene(scenesToExport, clampedTime);

      if (lookup) {
        if (lookup.sceneIndex !== lastSceneIndex) {
          lastSceneIndex = lookup.sceneIndex;
          if (settings.includeVoiceAudio) {
            const predecoded = predecodedVoices.get(lookup.scene.id);
            if (predecoded) {
              audioEngine.playPredecodedBuffer(predecoded, lookup.scene.audio?.volume ?? 1, {
                toSpeakers: false,
                toStream: true,
              });
            } else {
              void audioEngine.playSceneAudio(lookup.scene, {
                toSpeakers: false,
                toStream: true,
                useBrowserTts: false,
                voiceSynthEnabled: project.voiceSynthEnabled,
                autoGenerateAiVoice: false,
              });
            }
          }
        }

        renderTimelineFrame(ctx, lookup, width, height, {
          isPlaying: true,
          customImages,
          showSelectionRings: false,
          renderStyle: project.renderStyle ?? 'ghibli',
        });

        onProgress({
          percent: Math.min(99, Math.round((clampedTime / Math.max(0.1, totalDuration)) * 100)),
          currentTime: clampedTime,
          totalDuration,
          sceneIndex: lookup.sceneIndex,
          sceneCount: scenesToExport.length,
          status: 'rendering',
        });
      }

      if (elapsedSec >= totalDuration) {
        onProgress({
          percent: 100,
          currentTime: totalDuration,
          totalDuration,
          sceneIndex: scenesToExport.length - 1,
          sceneCount: scenesToExport.length,
          status: 'finalizing',
        });
        if (recorder.state === 'recording') {
          try {
            recorder.requestData();
          } catch {
            // Ignore if requestData is unsupported
          }
          window.setTimeout(() => {
            if (recorder.state !== 'inactive') {
              recorder.stop();
            }
          }, 350);
        }
        stopPromise
          .then((result) => {
            onProgress({
              percent: 100,
              currentTime: totalDuration,
              totalDuration,
              sceneIndex: scenesToExport.length - 1,
              sceneCount: scenesToExport.length,
              status: 'complete',
            });
            resolve(result);
          })
          .catch(reject);
        return;
      }

      window.setTimeout(tick, Math.max(16, Math.round(1000 / settings.fps)));
    };

    tick();
  });
}
