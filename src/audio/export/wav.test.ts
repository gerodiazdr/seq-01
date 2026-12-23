import { describe, expect, it } from 'vitest';
import { createDemoProject } from '../../presets/demo';
import { exportPlan, tailSeconds } from './render';
import { encodeWav } from './wav';

describe('WAV', () => {
  const l = Float32Array.from([0, 0.5, -1, 1]);
  const r = Float32Array.from([0.25, -0.5, 0, 0]);

  it('cabecera PCM estéreo', () => {
    const v = new DataView(encodeWav([l, r], 48000, 24));
    const s = (o: number) => String.fromCharCode(...new Uint8Array(v.buffer, o, 4));
    expect([s(0), s(8), s(12), s(36)]).toEqual(['RIFF', 'WAVE', 'fmt ', 'data']);
    expect(v.getUint16(22, true)).toBe(2);
    expect(v.getUint32(24, true)).toBe(48000);
    expect(v.getUint16(34, true)).toBe(24);
    expect(v.getUint32(40, true)).toBe(4 * 2 * 3);
    expect(v.byteLength).toBe(44 + 24);
  });

  it('24 bits exacto, 16 bits con dither de ±1 LSB y reproducible', () => {
    const v = new DataView(encodeWav([l, r], 44100, 24));
    const s24 = (i: number) => {
      const o = 44 + i * 3;
      const x = v.getUint8(o) | (v.getUint8(o + 1) << 8) | (v.getUint8(o + 2) << 16);
      return x & 0x800000 ? x - 0x1000000 : x;
    };
    expect([s24(0), s24(1), s24(2), s24(3), s24(4), s24(6)]).toEqual([
      0, 2097152, 4194304, -4194303, -8388607, 8388607,
    ]);
    const a = encodeWav([l, r], 44100, 16);
    const b = encodeWav([l, r], 44100, 16);
    expect(new Uint8Array(a)).toEqual(new Uint8Array(b));
    const v16 = new DataView(a);
    expect(Math.abs(v16.getInt16(44 + 2 * 2, true) - 16384)).toBeLessThanOrEqual(1);
  });
});

describe('plan del export', () => {
  it('pattern, escena y song con su duración', () => {
    const p = createDemoProject();
    const bar = (4 * 60) / 124;
    expect(exportPlan(p, { kind: 'pattern', group: 1, slot: 0 })?.seconds).toBeCloseTo(2 * bar);
    expect(exportPlan(p, { kind: 'scene', scene: 1 })?.seconds).toBeCloseTo(2 * bar);
    expect(exportPlan(p, { kind: 'song' })?.ticks).toBe((2 + 2 + 1 + 2) * 768);
    expect(exportPlan(p, { kind: 'pattern', group: 7, slot: 0 })).toBeNull();
    p.song = [];
    expect(exportPlan(p, { kind: 'song' })).toBeNull();
  });

  it('la cola alcanza para la reverb del demo', () => {
    const p = createDemoProject();
    expect(tailSeconds(p)).toBeGreaterThan(2.4);
    p.groups.forEach((g) => g.sounds.forEach((s) => ((s.sendA = 0), (s.sendB = 0))));
    expect(tailSeconds(p)).toBeCloseTo(0.75);
  });
});
