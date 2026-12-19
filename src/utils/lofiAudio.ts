/**
 * Zero-dependency procedural lo-fi ambient sound generator using the Web Audio API.
 * Synthesizes a warm Rhodes-style chord pad through a mellow low-pass filter
 * plus ultra-subtle vinyl warmth — no external audio files required.
 */

const CHORD_PROGRESSION_HZ: readonly (readonly number[])[] = [
  // Fmaj7 (F3, A3, C4, E4)
  [174.61, 220.0, 261.63, 329.63],
  // Em7 (E3, G3, B3, D4)
  [164.81, 196.0, 246.94, 293.66],
  // Dm9 (D3, A3, C4, E4)
  [146.83, 220.0, 261.63, 329.63],
  // Cmaj7 (C3, G3, B3, E4)
  [130.81, 196.0, 246.94, 329.63],
];

const CHORD_INTERVAL_MS = 5600;
const DUCK_MULTIPLIER = 0.2;
const MAX_MASTER_GAIN = 0.28;

class LofiAmbientGenerator {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private warmFilter: BiquadFilterNode | null = null;
  private padBus: GainNode | null = null;
  private vinylSource: AudioBufferSourceNode | null = null;
  private tremoloLfo: OscillatorNode | null = null;
  private chordTimer: number | null = null;
  private chordIndex = 0;

  private isStarted = false;
  private enabled = true;
  private volume = 0.42;
  private ducked = false;

  private ensureGraph(): AudioContext | null {
    if (typeof window === 'undefined') return null;

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;

      const ctx = new AudioCtx();
      this.ctx = ctx;

      // Master gain (handles user volume + on/off + smooth TTS ducking)
      const masterGain = ctx.createGain();
      masterGain.gain.value = 0.0001;
      masterGain.connect(ctx.destination);
      this.masterGain = masterGain;

      // Warm tape-like low-pass filter to keep tones soft and cozy
      const warmFilter = ctx.createBiquadFilter();
      warmFilter.type = 'lowpass';
      warmFilter.frequency.value = 780;
      warmFilter.Q.value = 0.65;
      warmFilter.connect(masterGain);
      this.warmFilter = warmFilter;

      // Pad bus with ultra-subtle tremolo warmth
      const padBus = ctx.createGain();
      padBus.gain.value = 0.72;
      padBus.connect(warmFilter);
      this.padBus = padBus;

      const tremoloLfo = ctx.createOscillator();
      const tremoloDepth = ctx.createGain();
      tremoloLfo.type = 'sine';
      tremoloLfo.frequency.value = 0.28;
      tremoloDepth.gain.value = 0.07;
      tremoloLfo.connect(tremoloDepth);
      tremoloDepth.connect(padBus.gain);
      tremoloLfo.start();
      this.tremoloLfo = tremoloLfo;

      // Start gentle looping vinyl warmth buffer
      this.startVinylWarmth(ctx, masterGain);
    }

    return this.ctx;
  }

  private startVinylWarmth(ctx: AudioContext, destination: AudioNode): void {
    const sampleRate = ctx.sampleRate;
    const durationSec = 3;
    const length = sampleRate * durationSec;
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);

    // Pink-ish soft tape hiss with very sparse micro-crackles
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      const pink = (b0 + b1 + b2 + white * 0.08) * 0.14;

      // Ultra-sparse tiny warm vinyl dust tick
      const crackle = Math.random() < 0.00018 ? (Math.random() * 2 - 1) * 0.22 : 0;
      data[i] = pink + crackle;
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    const vinylBand = ctx.createBiquadFilter();
    vinylBand.type = 'bandpass';
    vinylBand.frequency.value = 1450;
    vinylBand.Q.value = 0.7;

    const vinylGain = ctx.createGain();
    vinylGain.gain.value = 0.05;

    source.connect(vinylBand);
    vinylBand.connect(vinylGain);
    vinylGain.connect(destination);
    source.start();
    this.vinylSource = source;
  }

  private triggerChord(): void {
    if (!this.ctx || !this.padBus || !this.enabled || this.ctx.state !== 'running') {
      return;
    }

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const notes = CHORD_PROGRESSION_HZ[this.chordIndex % CHORD_PROGRESSION_HZ.length];
    this.chordIndex += 1;

    // Gentle Rhodes-like electric piano voicing with warm envelope
    notes.forEach((freq, idx) => {
      // Slight human-like arpeggiated roll
      const start = now + idx * 0.065;
      const attack = 0.85;
      const decay = 1.9;
      const release = 3.4;
      const end = start + attack + decay + release + 0.15;

      const voiceGain = ctx.createGain();
      const peak = 0.21 / notes.length;
      voiceGain.gain.setValueAtTime(0.0001, start);
      voiceGain.gain.linearRampToValueAtTime(peak, start + attack);
      voiceGain.gain.exponentialRampToValueAtTime(peak * 0.58, start + attack + decay);
      voiceGain.gain.exponentialRampToValueAtTime(0.0001, end);

      // Pure warm fundamental (sine)
      const fund = ctx.createOscillator();
      fund.type = 'sine';
      fund.frequency.setValueAtTime(freq, start);
      // Tiny vintage tape pitch drift
      fund.detune.setValueAtTime((Math.random() - 0.5) * 6, start);

      // Subtle second-harmonic shimmer (triangle, very soft)
      const overtone = ctx.createOscillator();
      overtone.type = 'triangle';
      overtone.frequency.setValueAtTime(freq * 2, start);
      overtone.detune.setValueAtTime(idx % 2 === 0 ? 4 : -4, start);

      const overtoneGain = ctx.createGain();
      overtoneGain.gain.setValueAtTime(0.065, start);
      overtoneGain.gain.exponentialRampToValueAtTime(0.008, start + attack + decay);

      fund.connect(voiceGain);
      overtone.connect(overtoneGain);
      overtoneGain.connect(voiceGain);
      voiceGain.connect(this.padBus!);

      fund.start(start);
      overtone.start(start);
      fund.stop(end + 0.05);
      overtone.stop(end + 0.05);
    });
  }

  private applyGain(timeConstant = 0.22): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const target = this.enabled
      ? Math.max(0.0001, this.volume * MAX_MASTER_GAIN * (this.ducked ? DUCK_MULTIPLIER : 1))
      : 0.0001;
    try {
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(target, now, timeConstant);
    } catch {
      // ignore closed context scheduling edge cases
    }
  }

  private ensureScheduler(): void {
    if (this.chordTimer !== null) return;
    this.chordTimer = window.setInterval(() => {
      this.triggerChord();
    }, CHORD_INTERVAL_MS);
  }

  public start(): void {
    if (!this.enabled) return;
    const ctx = this.ensureGraph();
    if (!ctx) return;

    const resumeAndPlay = () => {
      if (!this.isStarted) {
        this.isStarted = true;
        this.triggerChord();
      }
      this.ensureScheduler();
      this.applyGain(0.45);
    };

    if (ctx.state === 'suspended') {
      ctx
        .resume()
        .then(resumeAndPlay)
        .catch(() => {
          // Browser blocked autoplay until next direct user gesture
        });
    } else {
      resumeAndPlay();
    }
  }

  public setEnabled(next: boolean): void {
    this.enabled = next;
    if (next) {
      this.start();
    } else {
      this.applyGain(0.18);
    }
  }

  public setVolume(next: number): void {
    this.volume = Math.max(0, Math.min(1, next));
    if (this.enabled && this.isStarted) {
      this.applyGain(0.08);
    }
  }

  public setDucked(next: boolean): void {
    if (this.ducked === next) return;
    this.ducked = next;
    // Duck quickly when Bytes starts talking; rise back gently when finished
    this.applyGain(next ? 0.14 : 0.6);
  }

  public isAudioEnabled(): boolean {
    return this.enabled;
  }

  public getVolume(): number {
    return this.volume;
  }

  public dispose(): void {
    if (this.chordTimer !== null) {
      window.clearInterval(this.chordTimer);
      this.chordTimer = null;
    }
    try {
      this.vinylSource?.stop();
    } catch {
      // ignore
    }
    try {
      this.tremoloLfo?.stop();
    } catch {
      // ignore
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.masterGain = null;
    this.warmFilter = null;
    this.padBus = null;
    this.isStarted = false;
  }
}

export const lofiAudio = new LofiAmbientGenerator();
