/**
 * Accurately measures the playback duration (in seconds) of any uploaded or
 * recorded audio data URL (MP3, WAV, WebM, M4A, OGG) so scenes automatically
 * expand and never cut off customer voiceovers mid-sentence.
 */
export async function measureAudioDataUrlDuration(dataUrl: string): Promise<number> {
  if (!dataUrl || typeof window === 'undefined') return 0;

  // Primary: decode via Web Audio API (most reliable for recorded WebM blobs where
  // HTMLAudioElement can report Infinity duration).
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) {
      const ctx = new AudioCtx();
      try {
        const res = await fetch(dataUrl);
        const buf = await res.arrayBuffer();
        const decoded = await ctx.decodeAudioData(buf.slice(0));
        if (Number.isFinite(decoded.duration) && decoded.duration > 0) {
          return Math.round(decoded.duration * 100) / 100;
        }
      } finally {
        void ctx.close().catch(() => {});
      }
    }
  } catch {
    // Fall back to HTMLAudioElement metadata below
  }

  // Fallback: HTMLAudioElement metadata
  return new Promise<number>((resolve) => {
    try {
      const audio = new Audio();
      const finish = (sec: number) => {
        audio.onloadedmetadata = null;
        audio.onerror = null;
        resolve(Number.isFinite(sec) && sec > 0 ? Math.round(sec * 100) / 100 : 0);
      };
      const timer = window.setTimeout(() => finish(0), 3000);
      audio.onloadedmetadata = () => {
        window.clearTimeout(timer);
        finish(audio.duration);
      };
      audio.onerror = () => {
        window.clearTimeout(timer);
        finish(0);
      };
      audio.src = dataUrl;
    } catch {
      resolve(0);
    }
  });
}
