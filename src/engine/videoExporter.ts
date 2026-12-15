import { renderTimelineFrame } from '../renderer/stageRenderer';
import type { CartoonProject, ExportSettings } from '../types/studio';
import { StudioAudioEngine } from './audioEngine';
import { getTotalDuration, resolveTimeToScene } from './timeline';

export interface ExportProgress {
  percent: number;
  currentTime: number;
  totalDuration: number;
  sceneIndex: number;
  sceneCount: number;
  status: 'rendering' | 'finalizing' | 'complete' | 'cancelled' | 'error';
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
 * Exports an unlimited-length cartoon project into a downloadable WebM video file
 * by streaming frames directly from an offscreen HD canvas + mixed Web Audio track.
 * Chunks are flushed every second so long multi-minute/hour videos never hit fixed caps.
 */
export async function exportProjectToVideo(
  project: CartoonProject,
  settings: ExportSettings,
  onProgress: (progress: ExportProgress) => void,
  abortSignal: AbortSignal
): Promise<ExportResult> {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Video recording (MediaRecorder) is not supported in this browser.');
  }

  const totalDuration = getTotalDuration(project.scenes);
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
  const audioEngine = new StudioAudioEngine();
  const canvasStream = canvas.captureStream(settings.fps);
  const combinedTracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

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
  const initialLookup = resolveTimeToScene(project.scenes, 0);
  if (initialLookup) {
    renderTimelineFrame(ctx, initialLookup, width, height, {
      isPlaying: true,
      customImages,
      showSelectionRings: false,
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
          sceneCount: project.scenes.length,
          status: 'cancelled',
        });
        reject(new Error('Export cancelled'));
        return;
      }

      const elapsedSec = ((performance.now() - startWall) / 1000) * speed;
      const clampedTime = Math.min(elapsedSec, totalDuration);
      const lookup = resolveTimeToScene(project.scenes, clampedTime);

      if (lookup) {
        if (lookup.sceneIndex !== lastSceneIndex) {
          lastSceneIndex = lookup.sceneIndex;
          if (settings.includeVoiceAudio) {
            void audioEngine.playSceneAudio(lookup.scene, {
              toSpeakers: false,
              toStream: true,
              useBrowserTts: false,
              voiceSynthEnabled: project.voiceSynthEnabled,
            });
          }
        }

        renderTimelineFrame(ctx, lookup, width, height, {
          isPlaying: true,
          customImages,
          showSelectionRings: false,
        });

        onProgress({
          percent: Math.min(99, Math.round((clampedTime / Math.max(0.1, totalDuration)) * 100)),
          currentTime: clampedTime,
          totalDuration,
          sceneIndex: lookup.sceneIndex,
          sceneCount: project.scenes.length,
          status: 'rendering',
        });
      }

      if (elapsedSec >= totalDuration) {
        onProgress({
          percent: 100,
          currentTime: totalDuration,
          totalDuration,
          sceneIndex: project.scenes.length - 1,
          sceneCount: project.scenes.length,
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
          }, 120);
        }
        stopPromise
          .then((result) => {
            onProgress({
              percent: 100,
              currentTime: totalDuration,
              totalDuration,
              sceneIndex: project.scenes.length - 1,
              sceneCount: project.scenes.length,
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
