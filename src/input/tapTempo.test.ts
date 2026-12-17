import { describe, expect, it } from 'vitest';
import { TapTempo } from './tapTempo';

describe('TapTempo', () => {
  it('necesita dos toques y promedia', () => {
    const t = new TapTempo();
    expect(t.tap(0)).toBeNull();
    expect(t.tap(500)).toBe(120);
    expect(t.tap(1000)).toBe(120);
    expect(t.tap(1480)).toBeCloseTo(121.6, 1);
  });

  it('una pausa larga reinicia', () => {
    const t = new TapTempo(2000);
    t.tap(0);
    t.tap(500);
    expect(t.tap(5000)).toBeNull();
    expect(t.tap(5250)).toBe(240);
  });

  it('recorta a 40–240 BPM', () => {
    const t = new TapTempo(5000);
    t.tap(0);
    expect(t.tap(1900)).toBe(40);
  });

  it('usa solo los últimos toques', () => {
    const t = new TapTempo(5000, 3);
    t.tap(0);
    t.tap(1000); // 60 BPM
    t.tap(1500);
    expect(t.tap(2000)).toBe(120); // ventana: 1000, 1500, 2000
  });
});
