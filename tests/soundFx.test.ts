import assert from 'node:assert/strict';
import test from 'node:test';
import {
  SOUND_PREFERENCE_KEY,
  SOUND_SETTINGS_EVENT,
  soundFx,
} from '../src/utils/soundFx';

interface ToneRecord {
  frequency?: number;
  gain?: number;
  type?: OscillatorType;
  startAt?: number;
  stopAt?: number;
  stopCalls: Array<number | undefined>;
}

test('sound toggle persists its preference and preserves independent mini-game sounds', (t) => {
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const storedValues = new Map<string, string>();
  const dispatchedEvents: Event[] = [];
  const tones: ToneRecord[] = [];

  class FakeAudioContext {
    currentTime = 0;
    destination = {};
    state: AudioContextState = 'running';

    createOscillator() {
      const tone: ToneRecord = { stopCalls: [] };
      tones.push(tone);
      return {
        get type() {
          return tone.type ?? 'sine';
        },
        set type(value: OscillatorType) {
          tone.type = value;
        },
        frequency: {
          setValueAtTime: (value: number) => {
            tone.frequency = value;
          },
        },
        connect: () => undefined,
        disconnect: () => undefined,
        start: (at: number) => {
          tone.startAt = at;
        },
        stop: (at?: number) => {
          tone.stopCalls.push(at);
          if (at !== undefined) tone.stopAt = at;
        },
        onended: null as (() => void) | null,
      };
    }

    createGain() {
      const tone = tones.at(-1);
      return {
        gain: {
          setValueAtTime: (value: number) => {
            if (tone) tone.gain = value;
          },
          exponentialRampToValueAtTime: () => undefined,
        },
        connect: () => undefined,
        disconnect: () => undefined,
      };
    }

    resume() {
      return Promise.resolve();
    }
  }

  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      AudioContext: FakeAudioContext,
      localStorage: {
        getItem: (key: string) => storedValues.get(key) ?? null,
        setItem: (key: string, value: string) => storedValues.set(key, value),
      },
      dispatchEvent: (event: Event) => {
        dispatchedEvents.push(event);
        return true;
      },
    },
  });

  t.after(() => {
    soundFx.setEnabled(true);
    if (previousWindow) {
      Object.defineProperty(globalThis, 'window', previousWindow);
    } else {
      Reflect.deleteProperty(globalThis, 'window');
    }
  });

  soundFx.setEnabled(true);
  soundFx.unlock();

  const originalGameTones = [
    [520, 0.08, 'triangle', 0.05, 0],
    [420, 0.07, 'sine', 0.045, 0],
    [660, 0.09, 'triangle', 0.06, 0],
    [880, 0.11, 'triangle', 0.05, 0.05],
    [587.33, 0.1, 'sine', 0.06, 0],
    [880, 0.15, 'sine', 0.06, 0.07],
    [523.25, 0.12, 'triangle', 0.07, 0],
    [659.25, 0.12, 'triangle', 0.07, 0.09],
    [783.99, 0.16, 'triangle', 0.07, 0.18],
    [1046.5, 0.25, 'triangle', 0.07, 0.27],
    [300, 0.14, 'sawtooth', 0.05, 0],
    [190, 0.24, 'sawtooth', 0.05, 0.11],
  ] as const;

  soundFx.move();
  soundFx.flip();
  soundFx.eat();
  soundFx.match();
  soundFx.win();
  soundFx.gameOver();

  assert.deepEqual(
    tones.map((tone) => [
      tone.frequency,
      Number(((tone.stopAt ?? 0) - (tone.startAt ?? 0)).toFixed(3)),
      tone.type,
      tone.gain,
      tone.startAt,
    ]),
    originalGameTones
  );

  const miniGameSources = tones.slice();
  soundFx.click();
  assert.equal(tones.length, originalGameTones.length + 2);
  assert.ok(miniGameSources.every((tone) => tone.stopCalls.length === 1));

  soundFx.setEnabled(false);
  assert.equal(soundFx.enabled, false);
  assert.equal(soundFx.muted, true);
  assert.equal(storedValues.get(SOUND_PREFERENCE_KEY), 'false');
  assert.ok(tones.every((tone) => tone.stopCalls.at(-1) === undefined));
  assert.equal(tones.length, originalGameTones.length + 2);

  soundFx.move();
  assert.equal(tones.length, originalGameTones.length + 2);

  soundFx.setEnabled(true);
  assert.equal(soundFx.enabled, true);
  assert.equal(soundFx.muted, false);
  assert.equal(storedValues.get(SOUND_PREFERENCE_KEY), 'true');
  soundFx.move();
  assert.equal(tones.length, originalGameTones.length + 3);
  assert.ok(dispatchedEvents.length >= 3);
  assert.ok(dispatchedEvents.every((event) => event.type === SOUND_SETTINGS_EVENT));
});
