import { describe, expect, it } from 'vitest';
import {
  clampBpm,
  clampSwing,
  PPQ,
  secondsPerTick,
  swingTick,
  TempoMap,
  TICKS_PER_16TH,
  TICKS_PER_BAR,
  unswingTick,
} from './timing';

describe('constantes', () => {
  it('PPQ 96: 1/16 = 24, 1/32 = 12, 1/16T = 16, compás = 384', () => {
    expect(PPQ / 4).toBe(24);
    expect(PPQ / 8).toBe(12);
    expect(PPQ / 6).toBe(16);
    expect(TICKS_PER_BAR).toBe(384);
  });

  it('a 120 BPM una negra dura 0,5 s', () => {
    expect(secondsPerTick(120) * PPQ).toBeCloseTo(0.5, 12);
  });

  it('recorta BPM (40–240, de a 0,1) y swing (50–75)', () => {
    expect(clampBpm(20)).toBe(40);
    expect(clampBpm(300)).toBe(240);
    expect(clampBpm(124.04)).toBe(124);
    expect(clampBpm(124.06)).toBe(124.1);
    expect(clampSwing(49)).toBe(50);
    expect(clampSwing(80)).toBe(75);
  });
});

describe('TempoMap', () => {
  it('ida y vuelta tick ↔ tiempo desde un ancla', () => {
    const m = new TempoMap();
    m.reset(0, 10, 120);
    expect(m.timeAt(PPQ * 4)).toBeCloseTo(12, 12);
    expect(m.tickAt(11)).toBeCloseTo(PPQ * 2, 9);
  });

  it('un cambio de tempo arranca donde termina el tramo anterior', () => {
    const m = new TempoMap();
    m.reset(0, 0, 120);
    m.setBpmAt(PPQ * 4, 60); // a los 2 s, pasa a 60 BPM
    expect(m.timeAt(PPQ * 4)).toBeCloseTo(2, 12);
    expect(m.timeAt(PPQ * 5)).toBeCloseTo(3, 12);
    // Momentos anteriores al cambio siguen usando el tempo viejo.
    expect(m.timeAt(PPQ * 2)).toBeCloseTo(1, 12);
    expect(m.tickAt(1)).toBeCloseTo(PPQ * 2, 9);
    expect(m.tickAt(3)).toBeCloseTo(PPQ * 5, 9);
  });

  it('re-anclar en el mismo tick reemplaza el tempo', () => {
    const m = new TempoMap();
    m.reset(0, 0, 120);
    m.setBpmAt(0, 90);
    expect(m.current).toEqual({ tick: 0, time: 0, bpm: 90 });
  });

  it('no deriva: un tick lejano se calcula exacto después de muchos cambios', () => {
    const m = new TempoMap(120, 8);
    m.reset(0, 0, 120);
    let tick = 0;
    for (let i = 0; i < 1000; i++) {
      tick += 37;
      m.setBpmAt(tick, 120); // mismo tempo: el tiempo tiene que seguir siendo lineal
    }
    expect(m.timeAt(tick)).toBeCloseTo(tick * secondsPerTick(120), 9);
  });
});

describe('swing', () => {
  it('50 % es la identidad', () => {
    for (const t of [0, 7, 24, 31, 48, 383]) expect(swingTick(t, 50)).toBe(t);
  });

  it('mueve la semicorchea del medio: 66,7 % → tresillo, 75 % → puntillo', () => {
    expect(swingTick(TICKS_PER_16TH, 66.6667)).toBeCloseTo(32, 0);
    expect(swingTick(TICKS_PER_16TH, 75)).toBe(36);
    expect(swingTick(48 + TICKS_PER_16TH, 75)).toBe(48 + 36);
  });

  it('no toca los tiempos ni las corcheas', () => {
    for (const t of [0, 48, 96, 144, 384]) expect(swingTick(t, 75)).toBe(t);
  });

  it('los eventos fuera de grilla se mueven en proporción', () => {
    expect(swingTick(12, 75)).toBe(18);
    expect(swingTick(36, 75)).toBe(42);
  });

  it('es monótono, solo retrasa y unswing es su inversa', () => {
    let prev = -1;
    for (let t = 0; t <= TICKS_PER_BAR; t += 0.5) {
      const w = swingTick(t, 62);
      expect(w).toBeGreaterThan(prev);
      expect(w).toBeGreaterThanOrEqual(t);
      expect(unswingTick(w, 62)).toBeCloseTo(t, 9);
      prev = w;
    }
  });
});
