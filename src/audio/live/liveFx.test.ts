import { describe, expect, it } from 'vitest';
import type { Engine } from '../engine';
import type { Mixer } from '../mixer';
import { TICKS_PER_16TH } from '../scheduler/timing';
import { Transport } from '../scheduler/transport';
import { LiveFx, type LiveFxState } from './liveFx';

/** AudioParam de mentira que guarda lo programado. */
function fakeGain() {
  const calls: string[] = [];
  const gain = {
    cancelScheduledValues: (t: number) => calls.push(`cancel ${t.toFixed(4)}`),
    setValueAtTime: (v: number, t: number) => calls.push(`set ${v} ${t.toFixed(4)}`),
    linearRampToValueAtTime: (v: number, t: number) => calls.push(`ramp ${v} ${t.toFixed(4)}`),
  };
  return { node: { gain } as unknown as GainNode, calls };
}

function setup() {
  const clock = { t: 10 };
  const ctx = { currentTime: 0, sampleRate: 48000 } as unknown as AudioContext;
  Object.defineProperty(ctx, 'currentTime', { get: () => clock.t });
  const transport = new Transport(() => clock.t, { bpm: 120, startDelay: 0 });
  const a = fakeGain();
  const b = fakeGain();
  const mixer = { throws: [a.node, b.node] } as unknown as Mixer;
  let states: LiveFxState[] = [];
  const live = new LiveFx({
    ctx,
    engine: {} as Engine,
    mixer,
    transport,
    bpm: () => 120,
    onChange: (s) => (states = s),
  });
  return { live, clock, transport, reverb: a.calls, delay: b.calls, states: () => states };
}

describe('FX en vivo (lado principal)', () => {
  it('con el transporte parado el throw entra ya; andando, en la próxima semicorchea', () => {
    const s = setup();
    s.live.press('delayThrow', false);
    expect(s.delay).toEqual(['cancel 10.0000', 'set 0 10.0000', 'ramp 1 10.0050']);
    expect(s.states()[0]).toMatchObject({ id: 'delayThrow', latched: false, at: 10 });
    // Soltar: nunca antes de una semicorchea (125 ms a 120 BPM).
    s.live.release('delayThrow');
    expect(s.delay.slice(3)).toEqual(['cancel 10.1250', 'set 1 10.1250', 'ramp 0 10.1300']);
    expect(s.states()).toEqual([]);

    s.transport.start(0);
    s.clock.t = 10.3;
    s.live.press('reverbThrow', false);
    // Tiempo audible 10,3 − 6 ms = 10,294 s → tick 56,4 (192 ticks/s) → la semicorchea del tick 72.
    expect(s.states()[0]!.at).toBeCloseTo(10 + (72 / TICKS_PER_16TH) * (15 / 120), 9);
  });

  it('latch: ⇧ lo deja prendido, soltar no lo apaga y la misma tecla sí', () => {
    const s = setup();
    s.live.press('reverbThrow', true);
    s.live.release('reverbThrow');
    expect(s.states()).toHaveLength(1);
    expect(s.states()[0]!.latched).toBe(true);
    s.live.press('reverbThrow', false);
    expect(s.states()).toEqual([]);
    // ⇧ mientras se mantiene la tecla también lo pasa a latch.
    s.live.press('delayThrow', false);
    s.live.press('delayThrow', true);
    s.live.release('delayThrow');
    expect(s.states()[0]).toMatchObject({ id: 'delayThrow', latched: true });
    s.live.stopAll();
    expect(s.states()).toEqual([]);
  });

  it('sin el worklet, los efectos de audio no hacen nada (los throws sí andan)', () => {
    const s = setup();
    s.live.press('stutter16', false);
    expect(s.states()).toEqual([]);
    expect(s.live.ready).toBe(false);
  });
});
