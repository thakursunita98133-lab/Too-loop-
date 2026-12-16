import type { CartoonProject, Scene, VoiceStyle } from '../types/studio';
import {
  generateSceneVoice,
  getCachedSceneVoice,
  getSceneVoiceSignature,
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
  onVoiceError?: (message: string) => void;
}

/**
 * Web Audio engine for cartoon background melody, real Gemini AI character voices,
 * and recorded/uploaded voiceovers + MediaStream mixing for video export.
 * Includes synchronous mobile AudioContext unlock, HTML5 Audio fallback for speakers,
 * and automatic BGM ducking while characters speak.
 */
export class StudioAudioEngine {
  private ctx: AudioContext | null = null;
  private bgmTimer: number | null = null;
  private stepIndex = 0;
  private activeSources: AudioBufferSourceNode[] = [];
  private activeHtmlAudio: HTMLAudioElement | null = null;
  private streamDest: MediaStreamAudioDestinationNode | null = null;
  private keepaliveOsc: OscillatorNode | null = null;
  private scenePlayToken = 0;
  private isVoiceSpeaking = false;

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  /**
   * Synchronously unlocks Web Audio inside a user tap/click gesture (critical on
   * Android Chrome, iOS Safari, and mobile WebViews before any async TTS calls).
   */
  public unlock(): void {
    try {
      const ctx = this.ensureContext();
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      // Play a 1-sample silent buffer to unlock hardware output immediately
      const silentBuf = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource();
      src.buffer = silentBuf;
      src.connect(ctx.destination);
      src.start(0);
    } catch {
      // Ignore if AudioContext is unavailable
    }
  }

  /**
   * Checks whether the browser's Web Audio hardware clock actually advances.
   */
  public async probeAudioClockRunning(): Promise<boolean> {
    try {
      const ctx = this.ensureContext();
      if (ctx.state === 'suspended') {
        await Promise.race([
          ctx.resume(),
          new Promise<void>((r) => window.setTimeout(r, 150)),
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

      // Automatically duck BGM softly whenever a character is speaking so dialogue is crystal clear
      const duckFactor = this.isVoiceSpeaking ? 0.28 : 1;
      const peak = Math.max(0.005, Math.min(0.14, volume * 0.18 * duckFactor));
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

  private async dataUrlToArrayBuffer(dataUrl: string): Promise<ArrayBuffer> {
    if (dataUrl.startsWith('data:') && dataUrl.includes(';base64,')) {
      const base64 = dataUrl.slice(dataUrl.indexOf(';base64,') + 8);
      const bin = atob(base64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i += 1) {
        bytes[i] = bin.charCodeAt(i);
      }
      return bytes.buffer;
    }
    const res = await fetch(dataUrl);
    return res.arrayBuffer();
  }

  /**
   * Decodes a WAV/MP3/WebM data URL into an AudioBuffer ahead of time (used by video export
   * so each scene's character voice starts synchronously at frame 0 with zero delay).
   */
  public async decodeDataUrl(dataUrl: string): Promise<AudioBuffer | null> {
    try {
      const ctx = this.ensureContext();
      const arrayBuf = await this.dataUrlToArrayBuffer(dataUrl);
      return await ctx.decodeAudioData(arrayBuf.slice(0));
    } catch {
      return null;
    }
  }

  /**
   * Synchronously plays a pre-decoded AudioBuffer (ideal for frame-accurate video export).
   */
  public playPredecodedBuffer(
    buffer: AudioBuffer,
    volume: number,
    options: { toSpeakers: boolean; toStream: boolean }
  ): void {
    this.stopSceneAudio();
    const ctx = this.ensureContext();
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    source.buffer = buffer;
    gain.gain.value = Math.max(0.1, Math.min(1.5, volume));
    source.connect(gain);
    this.connectOutput(gain, options.toSpeakers, options.toStream);
    this.isVoiceSpeaking = true;
    source.onended = () => {
      this.isVoiceSpeaking = false;
    };
    source.start(0);
    this.activeSources.push(source);
  }

  private async playWithHtmlAudioFallback(
    dataUrl: string,
    volume: number,
    token: number
  ): Promise<boolean> {
    if (token !== this.scenePlayToken) return false;
    try {
      const el = new Audio(dataUrl);
      el.volume = Math.max(0, Math.min(1, volume));
      this.activeHtmlAudio = el;
      this.isVoiceSpeaking = true;
      el.onended = () => {
        if (this.activeHtmlAudio === el) {
          this.activeHtmlAudio = null;
        }
        this.isVoiceSpeaking = false;
      };
      el.onerror = () => {
        if (this.activeHtmlAudio === el) {
          this.activeHtmlAudio = null;
        }
        this.isVoiceSpeaking = false;
      };
      await el.play();
      if (token !== this.scenePlayToken) {
        el.pause();
        return false;
      }
      return true;
    } catch {
      this.isVoiceSpeaking = false;
      return false;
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
      if (ctx.state === 'suspended') {
        await Promise.race([
          ctx.resume(),
          new Promise<void>((r) => window.setTimeout(r, 120)),
        ]);
      }

      // If Web Audio stays suspended on a mobile speaker preview, use HTML5 Audio directly
      if (options.toSpeakers && !options.toStream && ctx.state !== 'running') {
        return this.playWithHtmlAudioFallback(dataUrl, volume, token);
      }

      const arrayBuf = await this.dataUrlToArrayBuffer(dataUrl);
      if (token !== this.scenePlayToken) return false;
      const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
      if (token !== this.scenePlayToken) return false;

      const source = ctx.createBufferSource();
      const gain = ctx.createGain();
      source.buffer = decoded;
      gain.gain.value = Math.max(0.1, Math.min(1.5, volume));
      source.connect(gain);
      this.connectOutput(gain, options.toSpeakers, options.toStream);
      this.isVoiceSpeaking = true;
      source.onended = () => {
        this.isVoiceSpeaking = false;
      };
      source.start(0);
      this.activeSources.push(source);
      return true;
    } catch {
      if (options.toSpeakers && !options.toStream) {
        return this.playWithHtmlAudioFallback(dataUrl, volume, token);
      }
      return false;
    }
  }

  /**
   * Plays a standalone preview of a character voice WAV clip in the studio inspector.
   */
  public async playClipPreview(dataUrl: string, volume = 1): Promise<boolean> {
    this.unlock();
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
   * (from scene data, cache, or on-demand generation), with browser TTS fallback if offline.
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

    // 2. If generated AI voice dataUrl is already attached for current dialogue, play immediately!
    const currentSig = getSceneVoiceSignature(scene);
    if (
      scene.audio?.dataUrl &&
      scene.audio.isGeneratedVoice &&
      (!currentSig || scene.audio.voiceSignature === currentSig)
    ) {
      const ok = await this.playDecodedDataUrl(
        scene.audio.dataUrl,
        scene.audio.volume ?? 1,
        options,
        token
      );
      if (ok) return;
    }

    // 3. Real Gemini AI character voice from memory / IndexedDB cache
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

    // 4. Generate character voice automatically on demand during live preview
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
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Unable to generate character voice.';
        options.onVoiceError?.(msg);
      }
    }

    if (token !== this.scenePlayToken) return;

    // 5. Offline browser SpeechSynthesis fallback (live preview only)
    if (options.useBrowserTts && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(scene.dialogue);
        const pitchMap: Record<VoiceStyle, number> = {
          boy: 1.3,
          girl: 1.55,
          woman: 1.2,
          man: 0.86,
          deep: 0.72,
          funny: 1.68,
          robot: 0.9,
          none: 1,
        };
        utter.pitch = pitchMap[scene.voiceStyle] ?? 1.1;
        utter.rate = 1.02;
        this.isVoiceSpeaking = true;
        utter.onend = () => {
          this.isVoiceSpeaking = false;
        };
        utter.onerror = () => {
          this.isVoiceSpeaking = false;
        };
        window.speechSynthesis.speak(utter);
      } catch {
        this.isVoiceSpeaking = false;
      }
    }
  }

  public stopSceneAudio() {
    this.scenePlayToken += 1;
    this.isVoiceSpeaking = false;
    for (const src of this.activeSources) {
      try {
        src.onended = null;
        src.stop();
      } catch {
        // Already stopped
      }
    }
    this.activeSources = [];
    if (this.activeHtmlAudio) {
      try {
        this.activeHtmlAudio.pause();
        this.activeHtmlAudio.currentTime = 0;
      } catch {
        // Ignore
      }
      this.activeHtmlAudio = null;
    }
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
