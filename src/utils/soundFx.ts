export const SOUND_PREFERENCE_KEY = 'nexus-sound-effects-enabled';
export const SOUND_SETTINGS_EVENT = 'nexus-sound-settings-change';

function readSoundPreference(): boolean {
  if (typeof window === 'undefined') return true;

  try {
    return window.localStorage.getItem(SOUND_PREFERENCE_KEY) !== 'false';
  } catch (error) {
    console.warn('Could not read the sound preference.', error);
    return true;
  }
}

class SoundFxEngine {
  private ctx: AudioContext | null = null;
  private unlocked = false;
  private lastEffectAt = 0;
  private menuOpen = false;
  private activeSources = new Set<AudioScheduledSourceNode>();
  private miniGameSources = new Set<AudioScheduledSourceNode>();
  private enabledValue = readSoundPreference();

  get enabled(): boolean {
    return this.enabledValue;
  }

  set enabled(enabled: boolean) {
    this.setEnabled(enabled);
  }

  get muted(): boolean {
    return !this.enabledValue;
  }

  set muted(muted: boolean) {
    this.setEnabled(!muted);
  }

  setEnabled(enabled: boolean) {
    this.enabledValue = enabled;

    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(SOUND_PREFERENCE_KEY, String(enabled));
      } catch (error) {
        console.warn('Could not save the sound preference.', error);
      }

      window.dispatchEvent(new Event(SOUND_SETTINGS_EVENT));
    }

    if (!enabled) this.stopAll();
  }

  unlock() {
    if (!this.enabledValue || typeof window === 'undefined') return;
    this.unlocked = true;
    this.getContext();
  }

  private getContext(): AudioContext | null {
    if (!this.enabledValue || !this.unlocked || typeof window === 'undefined') return null;

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;

      try {
        this.ctx = new AudioCtx();
      } catch (error) {
        console.warn('Could not initialize sound effects.', error);
        return null;
      }
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch((error: unknown) => {
        console.warn('Could not resume sound effects.', error);
      });
    }
    return this.ctx;
  }

  private beginEffect(force = false): boolean {
    if (!this.enabledValue) return false;
    if (!this.unlocked) this.unlock();

    const now = typeof performance === 'undefined' ? Date.now() : performance.now();
    if (!force && now - this.lastEffectAt < 55) return false;
    this.lastEffectAt = now;
    this.stopEffects();
    return true;
  }

  private playTone(
    freq: number,
    durationSec: number,
    type: OscillatorType = 'sine',
    gainVal = 0.045,
    delaySec = 0,
    sourceSet: Set<AudioScheduledSourceNode> = this.activeSources
  ) {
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
    sourceSet.add(osc);
    osc.onended = () => {
      sourceSet.delete(osc);
      osc.disconnect();
      gain.disconnect();
    };
    osc.start(now);
    osc.stop(now + durationSec);
  }

  private playMiniGameTone(
    freq: number,
    durationSec: number,
    type: OscillatorType = 'sine',
    gainVal = 0.06,
    delaySec = 0
  ) {
    this.playTone(freq, durationSec, type, gainVal, delaySec, this.miniGameSources);
  }

  private stopEffects() {
    for (const source of this.activeSources) {
      source.stop();
      source.disconnect();
    }
    this.activeSources.clear();
  }

  private stopAll() {
    for (const sources of [this.activeSources, this.miniGameSources]) {
      for (const source of sources) {
        source.stop();
        source.disconnect();
      }
      sources.clear();
    }
  }

  click() {
    if (!this.beginEffect()) return;
    this.playTone(760, 0.045, 'triangle', 0.0427);
    this.playTone(1120, 0.04, 'sine', 0.0268, 0.025);
  }

  success() {
    if (!this.beginEffect(true)) return;
    this.playTone(587.33, 0.09, 'sine', 0.0549);
    this.playTone(880, 0.12, 'sine', 0.0488, 0.075);
    this.playTone(1174.66, 0.14, 'triangle', 0.0427, 0.15);
  }

  error() {
    if (!this.beginEffect(true)) return;
    this.playTone(330, 0.075, 'triangle', 0.0342);
    this.playTone(247, 0.11, 'triangle', 0.0305, 0.065);
  }

  menu() {
    if (!this.beginEffect()) return;
    this.menuOpen = !this.menuOpen;
    const start = this.menuOpen ? 380 : 560;
    const end = this.menuOpen ? 560 : 380;
    this.playTone(start, 0.055, 'triangle', 0.0427);
    this.playTone(end, 0.07, 'sine', 0.0366, 0.045);
  }

  tournament() {
    if (!this.beginEffect()) return;
    this.playTone(520, 0.055, 'sine', 0.0342);
    this.playTone(700, 0.075, 'triangle', 0.0305, 0.045);
  }

  move() {
    this.playMiniGameTone(520, 0.08, 'triangle', 0.05);
  }

  flip() {
    this.playMiniGameTone(420, 0.07, 'sine', 0.045);
  }

  eat() {
    this.playMiniGameTone(660, 0.09, 'triangle', 0.06);
    this.playMiniGameTone(880, 0.11, 'triangle', 0.05, 0.05);
  }

  match() {
    this.playMiniGameTone(587.33, 0.1, 'sine', 0.06);
    this.playMiniGameTone(880, 0.15, 'sine', 0.06, 0.07);
  }

  win() {
    this.playMiniGameTone(523.25, 0.12, 'triangle', 0.07, 0);
    this.playMiniGameTone(659.25, 0.12, 'triangle', 0.07, 0.09);
    this.playMiniGameTone(783.99, 0.16, 'triangle', 0.07, 0.18);
    this.playMiniGameTone(1046.5, 0.25, 'triangle', 0.07, 0.27);
  }

  gameOver() {
    this.playMiniGameTone(300, 0.14, 'sawtooth', 0.05, 0);
    this.playMiniGameTone(190, 0.24, 'sawtooth', 0.05, 0.11);
  }
}

export const soundFx = new SoundFxEngine();
