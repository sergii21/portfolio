import type { WinTier } from '../math';

/** Sound moments the scene can trigger. An interface, so tests and muted builds can pass a silent one. */
export interface AudioCues {
  setMuted(muted: boolean): void;
  click(): void;
  spinStart(): void;
  reelStop(reel: number): void;
  /** `count` is how many scatters have landed in this spin so far. */
  scatterLand(count: number): void;
  anticipation(): void;
  win(tier: WinTier): void;
  lineWin(): void;
  coin(): void;
  banner(): void;
  destroy(): void;
}

interface Tone {
  frequency: number;
  /** When set, the pitch glides to this value over the duration. */
  endFrequency?: number;
  duration: number;
  type?: OscillatorType;
  gain?: number;
  delay?: number;
}

const VOLUME = 0.22;
/** C major pentatonic from C5, for win jingles. */
const SCALE = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51];

/**
 * All sound is synthesised with the Web Audio API: there are no audio files.
 * The context is created on the first cue, which always follows a user gesture,
 * as browsers require.
 */
export class WebAudioCues implements AudioCues {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private muted = false;

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : VOLUME;
  }

  click(): void {
    this.play({ frequency: 720, duration: 0.04, type: 'square', gain: 0.25 });
  }

  spinStart(): void {
    this.play({ frequency: 180, endFrequency: 420, duration: 0.18, type: 'triangle', gain: 0.5 });
  }

  reelStop(reel: number): void {
    this.play({ frequency: 150 - reel * 6, endFrequency: 62, duration: 0.11, gain: 0.9 });
    this.play({ frequency: 900, duration: 0.02, type: 'square', gain: 0.12 });
  }

  scatterLand(count: number): void {
    const frequency = SCALE[Math.min(count + 2, SCALE.length - 1)]!;
    this.play({ frequency, duration: 0.45, gain: 0.7 });
    this.play({ frequency: frequency * 2, duration: 0.3, gain: 0.25, delay: 0.03 });
  }

  anticipation(): void {
    this.play({ frequency: 220, endFrequency: 660, duration: 1.4, type: 'sawtooth', gain: 0.12 });
  }

  win(tier: WinTier): void {
    if (tier === 'none') return;
    const notes = tier === 'win' ? [0, 2, 3] : tier === 'big' ? [0, 2, 3, 5, 7] : [0, 2, 3, 5, 3, 5, 7, 7];
    notes.forEach((note, index) => {
      this.play({ frequency: SCALE[note]!, duration: 0.2, type: 'triangle', gain: 0.6, delay: index * 0.09 });
    });
    if (tier !== 'win') {
      const after = notes.length * 0.09;
      [0, 2, 3, 5].forEach((note) => this.play({ frequency: SCALE[note]! / 2, duration: 0.9, gain: 0.3, delay: after }));
    }
  }

  lineWin(): void {
    this.play({ frequency: SCALE[3]!, duration: 0.12, type: 'triangle', gain: 0.4 });
  }

  coin(): void {
    this.play({ frequency: 1400 + Math.random() * 700, duration: 0.05, gain: 0.25 });
  }

  banner(): void {
    [0, 3, 5].forEach((note, index) => {
      this.play({ frequency: SCALE[note]! / 2, duration: 0.8, type: 'triangle', gain: 0.45, delay: index * 0.05 });
    });
  }

  destroy(): void {
    void this.context?.close();
    this.context = null;
    this.master = null;
  }

  private play({ frequency, endFrequency, duration, type = 'sine', gain = 0.5, delay = 0 }: Tone): void {
    const output = this.output();
    if (!output) return;
    const { context, master } = output;
    const start = context.currentTime + delay;

    const oscillator = context.createOscillator();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    if (endFrequency) oscillator.frequency.exponentialRampToValueAtTime(endFrequency, start + duration);

    // A short attack and an exponential decay keep every cue free of clicks.
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.exponentialRampToValueAtTime(gain, start + 0.012);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    oscillator.connect(envelope).connect(master);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.03);
  }

  private output(): { context: AudioContext; master: GainNode } | null {
    if (this.muted || typeof AudioContext === 'undefined') return null;
    if (!this.context || !this.master) {
      this.context = new AudioContext();
      this.master = this.context.createGain();
      this.master.gain.value = VOLUME;
      this.master.connect(this.context.destination);
    }
    if (this.context.state === 'suspended') void this.context.resume();
    return { context: this.context, master: this.master };
  }
}
