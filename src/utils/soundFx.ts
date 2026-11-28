class SoundFxEngine {
  private ctx: AudioContext | null = null;
  public muted = false;

  private getContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private playTone(freq: number, durationSec: number, type: OscillatorType = 'sine', gainVal = 0.06, delaySec = 0) {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec);
  }

  move() {
    this.playTone(520, 0.08, 'triangle', 0.05);
  }

  flip() {
    this.playTone(420, 0.07, 'sine', 0.045);
  }

  eat() {
    this.playTone(660, 0.09, 'triangle', 0.06);
    this.playTone(880, 0.11, 'triangle', 0.05, 0.05);
  }

  match() {
    this.playTone(587.33, 0.1, 'sine', 0.06);
    this.playTone(880, 0.15, 'sine', 0.06, 0.07);
  }

  win() {
    this.playTone(523.25, 0.12, 'triangle', 0.07, 0);
    this.playTone(659.25, 0.12, 'triangle', 0.07, 0.09);
    this.playTone(783.99, 0.16, 'triangle', 0.07, 0.18);
    this.playTone(1046.5, 0.25, 'triangle', 0.07, 0.27);
  }

  gameOver() {
    this.playTone(300, 0.14, 'sawtooth', 0.05, 0);
    this.playTone(190, 0.24, 'sawtooth', 0.05, 0.11);
  }
}

export const soundFx = new SoundFxEngine();
