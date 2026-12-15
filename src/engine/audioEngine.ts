import type { CartoonProject, Scene, VoiceStyle } from '../types/studio';

const BGM_MELODIES: Record<CartoonProject['bgmMood'], number[]> = {
  playful: [261.63, 329.63, 392.0, 523.25, 392.0, 329.63, 293.66, 392.0],
  adventure: [293.66, 349.23, 440.0, 523.25, 440.0, 392.0, 349.23, 329.63],
  calm: [261.63, 293.66, 329.63, 392.0, 329.63, 293.66, 261.63, 220.0],
  mystery: [220.0, 261.63, 311.13, 293.66, 220.0, 246.94, 261.63, 196.0],
};

/**
 * Lightweight Web Audio synthesizer for cartoon background melody and
 * optional recorded/uploaded scene voiceover playback + MediaStream mixing for video export.
 */
export class StudioAudioEngine {
  private ctx: AudioContext | null = null;
  private bgmTimer: number | null = null;
  private stepIndex = 0;
  private activeSources: AudioBufferSourceNode[] = [];
  private streamDest: MediaStreamAudioDestinationNode | null = null;
  private keepaliveOsc: OscillatorNode | null = null;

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

      const peak = Math.max(0.01, Math.min(0.22, volume * 0.28));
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

  /**
   * Plays a scene's uploaded/recorded audio clip, OR synthesizes expressive cartoon
   * voice chimes / browser speech synthesis during live preview.
   */
  public async playSceneAudio(
    scene: Scene,
    options: {
      toSpeakers: boolean;
      toStream: boolean;
      useBrowserTts: boolean;
      voiceSynthEnabled: boolean;
    }
  ) {
    this.stopSceneAudio();
    const ctx = this.ensureContext();

    if (scene.audio?.dataUrl) {
      try {
        const res = await fetch(scene.audio.dataUrl);
        const arrayBuf = await res.arrayBuffer();
        const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
        const source = ctx.createBufferSource();
        const gain = ctx.createGain();
        source.buffer = decoded;
        gain.gain.value = scene.audio.volume ?? 1;
        source.connect(gain);
        this.connectOutput(gain, options.toSpeakers, options.toStream);
        source.start(0);
        this.activeSources.push(source);
        return;
      } catch {
        // Fall back gracefully if audio clip fails decoding
      }
    }

    if (!options.voiceSynthEnabled || scene.voiceStyle === 'none' || !scene.dialogue.trim()) {
      return;
    }

    // Play subtle cartoon syllable voice synth into Web Audio (works in both preview & WebM export!)
    this.scheduleCartoonSyllables(scene.dialogue, scene.voiceStyle, scene.duration, options);

    // Additionally speak via browser SpeechSynthesis in live preview if available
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
        utter.rate = 1.05;
        window.speechSynthesis.speak(utter);
      } catch {
        // Ignore if speechSynthesis is restricted
      }
    }
  }

  private scheduleCartoonSyllables(
    dialogue: string,
    style: VoiceStyle,
    sceneDuration: number,
    options: { toSpeakers: boolean; toStream: boolean }
  ) {
    const ctx = this.ensureContext();
    const baseFreq: Record<VoiceStyle, number> = {
      boy: 330,
      girl: 430,
      deep: 165,
      funny: 510,
      robot: 240,
      none: 0,
    };
    const freq0 = baseFreq[style];
    if (!freq0) return;

    const words = dialogue.trim().split(/\s+/).slice(0, 28);
    const maxSpan = Math.max(0.5, sceneDuration * 0.84);
    const step = Math.min(0.24, maxSpan / Math.max(1, words.length));

    words.forEach((word, idx) => {
      const startTime = ctx.currentTime + idx * step;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = style === 'robot' ? 'square' : 'triangle';
      const pitchVar = ((word.charCodeAt(0) % 7) - 3) * 18;
      osc.frequency.setValueAtTime(freq0 + pitchVar, startTime);
      osc.frequency.exponentialRampToValueAtTime(freq0 + pitchVar * 0.4 + 24, startTime + step * 0.65);

      const amp = options.toStream ? 0.06 : 0.035;
      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.exponentialRampToValueAtTime(amp, startTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + step * 0.78);

      osc.connect(gain);
      this.connectOutput(gain, options.toSpeakers, options.toStream);
      osc.start(startTime);
      osc.stop(startTime + step * 0.8);
    });
  }

  public stopSceneAudio() {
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
