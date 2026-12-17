import { describe, expect, it } from 'vitest';
import { PPQ, TICKS_PER_16TH } from './timing';
import { ticksIn, Transport, type TransportWindow } from './transport';

/** Reloj falso + registro de ventanas y negras programadas. */
function rig(opts: ConstructorParameters<typeof Transport>[1] = {}) {
  let now = 0;
  const tr = new Transport(() => now, opts);
  const windows: { from: number; to: number; pumpedAt: number }[] = [];
  const beats: { tick: number; time: number; pumpedAt: number }[] = [];
  const sixteenths: { tick: number; time: number }[] = [];
  tr.addListener({
    onWindow: (w: TransportWindow) => {
      windows.push({ from: w.fromTick, to: w.toTick, pumpedAt: now });
      for (const t of ticksIn(w.fromTick, w.toTick, PPQ))
        beats.push({ tick: t, time: w.timeOf(t), pumpedAt: now });
      for (const t of ticksIn(w.fromTick, w.toTick, TICKS_PER_16TH))
        sixteenths.push({ tick: t, time: w.timeOf(t) });
    },
  });
  /** Avanza el reloj llamando a pump() con intervalos irregulares de ~25 ms. */
  const run = (seconds: number, seed = 1) => {
    let s = seed;
    const end = now + seconds;
    while (now < end) {
      s = (s * 16807) % 2147483647;
      now += 0.02 + (s / 2147483647) * 0.01;
      tr.pump();
    }
  };
  return {
    tr,
    windows,
    beats,
    sixteenths,
    run,
    get now() {
      return now;
    },
    set now(v: number) {
      now = v;
    },
  };
}

describe('Transport', () => {
  it('el primer evento cae startDelay después del play', () => {
    const r = rig({ bpm: 120 });
    r.now = 3;
    r.tr.start();
    expect(r.beats[0]).toMatchObject({ tick: 0, time: 3.05 });
  });

  it('las ventanas son contiguas y crecientes', () => {
    const r = rig({ bpm: 133 });
    r.tr.start();
    r.run(10);
    for (let i = 1; i < r.windows.length; i++) {
      expect(r.windows[i]!.from).toBe(r.windows[i - 1]!.to);
      expect(r.windows[i]!.to).toBeGreaterThan(r.windows[i]!.from);
    }
  });

  it('5 minutos sin deriva: cada negra cae exacta, sin perder ni duplicar', () => {
    const bpm = 137;
    const r = rig({ bpm });
    r.tr.start();
    r.run(300);
    const beat = 60 / bpm;
    r.beats.forEach((b, i) => {
      expect(b.tick).toBe(i * PPQ);
      expect(b.time).toBeCloseTo(0.05 + i * beat, 9);
    });
    expect(r.beats.length).toBeGreaterThan(Math.floor((300 - 0.2) / beat));
  });

  it('siempre programa por delante del reloj', () => {
    const r = rig({ bpm: 240 });
    r.tr.start();
    r.run(30);
    for (const b of r.beats) expect(b.time).toBeGreaterThanOrEqual(b.pumpedAt);
  });

  it('funciona en los extremos de tempo (40 y 240 BPM)', () => {
    for (const bpm of [40, 240]) {
      const r = rig({ bpm });
      r.tr.start();
      r.run(20);
      const gaps = r.beats.slice(1).map((b, i) => b.time - r.beats[i]!.time);
      for (const g of gaps) expect(g).toBeCloseTo(60 / bpm, 9);
    }
  });

  it('un cambio de tempo en vivo no produce saltos', () => {
    const r = rig({ bpm: 120 });
    r.tr.start();
    r.run(5);
    r.tr.setBpm(180);
    r.run(5);
    const gaps = r.beats.slice(1).map((b, i) => b.time - r.beats[i]!.time);
    // Cada intervalo está entre el período viejo y el nuevo: nunca más corto ni más largo.
    for (const g of gaps) {
      expect(g).toBeGreaterThanOrEqual(60 / 180 - 1e-9);
      expect(g).toBeLessThanOrEqual(60 / 120 + 1e-9);
    }
    expect(gaps[0]).toBeCloseTo(0.5, 9);
    expect(gaps[gaps.length - 1]).toBeCloseTo(60 / 180, 9);
    // Los tiempos ya programados no se movieron.
    const times = r.beats.map((b) => b.time);
    expect([...times].sort((a, b) => a - b)).toEqual(times);
  });

  it('el swing se aplica a las semicorcheas impares y se puede cambiar en vivo', () => {
    const r = rig({ bpm: 120, swing: 50 });
    r.tr.start();
    r.run(2);
    r.tr.setSwing(75);
    r.run(2);
    const sixteenth = 60 / 120 / 4;
    const late = r.sixteenths.filter((s) => s.time > 2.2 && (s.tick / TICKS_PER_16TH) % 2 === 1);
    expect(late.length).toBeGreaterThan(0);
    for (const s of late) {
      const straight = 0.05 + (s.tick / TICKS_PER_16TH) * sixteenth;
      expect(s.time - straight).toBeCloseTo(sixteenth / 2, 9);
    }
    const early = r.sixteenths.filter((s) => s.time < 1.5);
    for (const s of early)
      expect(s.time).toBeCloseTo(0.05 + (s.tick / TICKS_PER_16TH) * sixteenth, 9);
  });

  it('stop corta las ventanas y avisa a los listeners', () => {
    const r = rig();
    let stoppedAt = -1;
    r.tr.addListener({ onStop: (t) => (stoppedAt = t) });
    r.tr.start();
    r.run(1);
    const t = r.now;
    r.tr.stop();
    const n = r.windows.length;
    r.run(1);
    expect(r.windows.length).toBe(n);
    expect(stoppedAt).toBe(t);
    expect(r.tr.isPlaying).toBe(false);
  });

  it('si el reloj se traba, salta lo perdido en vez de tirarlo todo junto', () => {
    const r = rig({ bpm: 120 });
    r.tr.start();
    r.run(1);
    const before = r.beats.length;
    r.now += 2; // el reloj se frenó 2 s
    r.tr.pump();
    const emitted = r.beats.slice(before);
    for (const b of emitted) expect(b.time).toBeGreaterThanOrEqual(r.now - 0.05);
    expect(r.tr.skips).toBe(1);
    r.run(1);
    const gaps = r.beats.slice(1).map((b, i) => b.time - r.beats[i]!.time);
    expect(Math.min(...gaps)).toBeCloseTo(0.5, 9);
  });
});

describe('ticksIn', () => {
  it('devuelve los múltiplos dentro de [from, to)', () => {
    expect([...ticksIn(0, 100, 24)]).toEqual([0, 24, 48, 72, 96]);
    expect([...ticksIn(24, 48, 24)]).toEqual([24]);
    expect([...ticksIn(24.0001, 48, 24)]).toEqual([]);
  });
});
