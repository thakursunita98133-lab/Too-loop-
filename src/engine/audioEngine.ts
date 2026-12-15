import type { CartoonProject, Scene, VoiceStyle } from '../types/studio';
import {
  generateSceneVoice,
  getCachedSceneVoice,
  hasCustomUploadedVoice,
  type GeneratedVoiceClip,
} from './voiceService';

const BGM_MELODIES: Record<CartoonProject['bgmMood'], number[]> = {
  playful: [261.63, 329.63, 392.0, 523.25, 392.0, 329.63, 293.66, 392.0],
  adventure: [293.66, 349.23, 440.0, 523.25, 440.0, 392.0, 349.23, 329.63],
  calm: [261.63, 293.66, 329.63, 392.0, 329.63, 293.66, 261.63, 220.0],
  mystery: [220.0, 261.63, 311.13, 293.66, 220.0, 246.94, 261.63, 196.0],
};

export interface PlaySceneAudioOptions {
  toSpeakers: boolean;
  toStream: boolean;
  useBrowserTts: boolean;
  voiceSynthEnabled: boolean;
  /** When true, automatically fetches Gemini AI character voice if not yet cached */
  autoGenerateAiVoice?: boolean;
  onVoiceGenerated?: (sceneId: string, clip: GeneratedVoiceClip) => void;
}

/**
 * Web Audio engine for cartoon background melody, real Gemini AI character voices,
 * and recorded/uploaded voiceovers + MediaStream mixing for video export.
 */
export class StudioAudioEngine {
  private ctx: AudioContext | null = null;
  private bgmTimer: number | null = null;
  private stepIndex = 0;
  private activeSources: AudioBufferSourceNode[] = [];
  private streamDest: MediaStreamAudioDestinationNode | null = null;
  private keepaliveOsc: OscillatorNode | null = null;
  private scenePlayToken = 0;

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  /**
   * Checks whether the browser's Web Audio hardware clock actually advances.
   * On devices with audio output this returns true in ~40ms; in headless or
   * audio-restricted environments where AudioContext.currentTime stays frozen,
   * it returns false so video export cleanly falls back to video-only WebM.
   */
  public async probeAudioClockRunning(): Promise<boolean> {
    try {
      const ctx = this.ensureContext();
      if (ctx.state === 'suspended') {
        await Promise.race([
          ctx.resume(),
          new Promise<void>((r) => window.setTimeout(r, 100)),
        ]);
      }
      if (ctx.state !== 'running') return false;
      const t0 = ctx.currentTime;
      await new Promise((r) => window.setTimeout(r, 80));
      return ctx.currentTime > t0 + 0.01;
    } catch {
      return false;
    }
  }

  /**
   * Returns a MediaStream containing mixed BGM + scene voice audio for video recording.
   * Connects a zero-gain keepalive oscillator so MediaRecorder immediately receives
   * continuous audio frames from t=0 (preventing 0-byte WebM muxer stalls).
   */
  public getExportAudioStream(): MediaStream {
    const ctx = this.ensureContext();
    if (!this.streamDest) {
      this.streamDest = ctx.createMediaStreamDestination();
    }
    if (!this.keepaliveOsc) {
      const osc = ctx.createOscillator();
      const silentGain = ctx.createGain();
      silentGain.gain.value = 0;
      osc.connect(silentGain);
      silentGain.connect(this.streamDest);
      osc.start();
      this.keepaliveOsc = osc;
    }
    return this.streamDest.stream;
  }

  private connectOutput(node: AudioNode, toSpeakers: boolean, toStream: boolean) {
    const ctx = this.ensureContext();
    if (toSpeakers) {
      node.connect(ctx.destination);
    }
    if (toStream && this.streamDest) {
      node.connect(this.streamDest);
    }
  }

  public startBgm(
    mood: CartoonProject['bgmMood'],
    volume: number,
    options: { toSpeakers: boolean; toStream: boolean }
  ) {
    this.stopBgm();
    const ctx = this.ensureContext();
    const notes = BGM_MELODIES[mood] ?? BGM_MELODIES.playful;
    this.stepIndex = 0;

    const scheduleNote = () => {
      if (!this.ctx) return;
      const freq = notes[this.stepIndex % notes.length];
      this.stepIndex += 1;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = mood === 'mystery' ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime);

      const peak = Math.max(0.01, Math.min(0.18, volume * 0.22));
      gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(peak, ctx.currentTime + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.42);

      osc.connect(gain);
      this.connectOutput(gain, options.toSpeakers, options.toStream);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.45);
    };

    scheduleNote();
    this.bgmTimer = window.setInterval(scheduleNote, 460);
  }

  public stopBgm() {
    if (this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  private async playDecodedDataUrl(
    dataUrl: string,
    volume: number,
    options: { toSpeakers: boolean; toStream: boolean },
    token: number
  ): Promise<boolean> {
    try {
      const ctx = this.ensureContext();
      const res = await fetch(dataUrl);
      const arrayBuf = await res.arrayBuffer();
      if (token !== this.scenePlayToken) return false;
      const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
      if (token !== this.scenePlayToken) return false;

      const source = ctx.createBufferSource();
      const gain = ctx.createGain();
      source.buffer = decoded;
      gain.gain.value = volume;
      source.connect(gain);
      this.connectOutput(gain, options.toSpeakers, options.toStream);
      source.start(0);
      this.activeSources.push(source);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Plays a standalone preview of a character voice WAV clip in the studio inspector.
   */
  public async playClipPreview(dataUrl: string, volume = 1): Promise<boolean> {
    this.stopSceneAudio();
    const token = this.scenePlayToken;
    return this.playDecodedDataUrl(
      dataUrl,
      volume,
      { toSpeakers: true, toStream: false },
      token
    );
  }

  /**
   * Plays a scene's custom voiceover OR its real Gemini AI character voice
   * (hydrating from cache or generating on demand), with browser TTS fallback if offline.
   */
  public async playSceneAudio(scene: Scene, options: PlaySceneAudioOptions) {
    this.stopSceneAudio();
    const token = this.scenePlayToken;

    // 1. User's own mic recording or uploaded audio always takes top priority
    if (hasCustomUploadedVoice(scene) && scene.audio?.dataUrl) {
      const ok = await this.playDecodedDataUrl(
        scene.audio.dataUrl,
        scene.audio.volume ?? 1,
        options,
        token
      );
      if (ok) return;
    }

    if (!options.voiceSynthEnabled || scene.voiceStyle === 'none' || !scene.dialogue.trim()) {
      return;
    }

    // 2. Real Gemini AI character voice from memory / IndexedDB cache
    const cached = await getCachedSceneVoice(scene);
    if (token !== this.scenePlayToken) return;
    if (cached) {
      const ok = await this.playDecodedDataUrl(
        cached.dataUrl,
        scene.audio?.volume ?? 1,
        options,
        token
      );
      if (ok) return;
    }

    // 3. Generate character voice automatically on demand during live preview
    if (options.autoGenerateAiVoice) {
      try {
        const clip = await generateSceneVoice(scene);
        if (token !== this.scenePlayToken) return;
        options.onVoiceGenerated?.(scene.id, clip);
        const ok = await this.playDecodedDataUrl(
          clip.dataUrl,
          scene.audio?.volume ?? 1,
          options,
          token
        );
        if (ok) return;
      } catch {
        // Fall back to browser SpeechSynthesis below if offline/unreachable
      }
    }

    if (token !== this.scenePlayToken) return;

    // 4. Offline browser SpeechSynthesis fallback (live preview only)
    if (options.useBrowserTts && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(scene.dialogue);
        const pitchMap: Record<VoiceStyle, number> = {
          boy: 1.3,
          girl: 1.55,
          deep: 0.72,
          funny: 1.68,
          robot: 0.9,
          none: 1,
        };
        utter.pitch = pitchMap[scene.voiceStyle] ?? 1.1;
        utter.rate = 1.02;
        window.speechSynthesis.speak(utter);
      } catch {
        // Ignore if speechSynthesis is restricted
      }
    }
  }

  public stopSceneAudio() {
    this.scenePlayToken += 1;
    for (const src of this.activeSources) {
      try {
        src.stop();
      } catch {
        // Already stopped
      }
    }
    this.activeSources = [];
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
  }

  public stopAll() {
    this.stopBgm();
    this.stopSceneAudio();
    if (this.keepaliveOsc) {
      try {
        this.keepaliveOsc.stop();
        this.keepaliveOsc.disconnect();
      } catch {
        // Already stopped
      }
      this.keepaliveOsc = null;
    }
  }
}
