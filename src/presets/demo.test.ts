import { describe, expect, it } from 'vitest';
import { createDemoProject, patternFrom } from './demo';

describe('demo', () => {
  it('notación compacta', () => {
    const p = patternFrom('t', { 3: 'x.o. g.p. 2...' });
    expect(p.lengthTicks).toBe(384);
    expect(p.events.map((e) => [e.tick, e.velocity, e.probability, e.ratchet])).toEqual([
      [0, 110, 100, 1],
      [48, 80, 100, 1],
      [96, 50, 100, 1],
      [144, 80, 60, 1],
      [192, 90, 100, 2],
    ]);
  });

  it('124 BPM, 3 escenas, la primera suena al apretar play', () => {
    const p = createDemoProject();
    expect(p.bpm).toBe(124);
    expect(p.scenes.map((s) => s.name)).toEqual(['house', 'electro', 'break']);
    expect(p.currentPatterns).toEqual([null, 0, 0, null, null, null, null, null]);
    expect(p.groups[1]!.patterns[0]!.events.length).toBeGreaterThan(20);
    // Usa probabilidad y ratchets para que se note que existen.
    const hats = p.groups[1]!.patterns[0]!.events.filter((e) => e.sound === 6);
    expect(hats.some((e) => e.probability < 100)).toBe(true);
    expect(hats.some((e) => e.ratchet > 1)).toBe(true);
  });

  it('electro con acid bass (slides y accents) en el grupo D', () => {
    const p = createDemoProject();
    expect(p.scenes[1]!.patternByGroup[3]).toBe(0);
    const acid = p.groups[3]!.patterns[0]!.events;
    expect(p.groups[3]!.sounds[0]!.name).toBe('acid bass');
    expect(acid.some((e) => e.velocity >= 110)).toBe(true);
    expect(acid.some((e) => e.lengthTicks > 24)).toBe(true);
  });

  it('house con bajo FM y stabs de bell en el grupo C', () => {
    const p = createDemoProject();
    const c = p.groups[2]!.patterns[0]!.events;
    expect(p.groups[2]!.sounds[3]!.name).toBe('fm bass');
    expect(p.groups[2]!.sounds[1]!.name).toBe('bell');
    expect(c.filter((e) => e.sound === 3).length).toBe(8);
    expect(c.filter((e) => e.sound === 1).length).toBe(16);
    expect(c.every((e) => e.lengthTicks > 0)).toBe(true);
  });

  it('los kicks hacen ducking de los bajos (PUNCH → bajo FM, BOOM → acid)', () => {
    const p = createDemoProject();
    expect(p.groups[2]!.sounds[3]!.duck).toEqual({
      source: { group: 1, sound: 0 },
      amount: -9,
      release: 180,
    });
    expect(p.groups[3]!.sounds[0]!.duck?.source).toEqual({ group: 0, sound: 0 });
    expect(p.groups[1]!.sounds[0]!.name).toContain('kick');
    expect(p.groups[0]!.sounds[0]!.name).toContain('kick');
  });

  it('el breakdown suma el drone en loop de LADDER (grupo G)', () => {
    const p = createDemoProject();
    expect(p.groups[6]!.name).toBe('LADDER');
    expect(p.groups[6]!.sounds[3]!.name).toBe('drone en loop');
    expect(p.groups[6]!.sounds[3]!.engine.type).toBe('ladder');
    expect(p.scenes[2]!.patternByGroup[6]).toBe(0);
    const ev = p.groups[6]!.patterns[0]!.events;
    expect(ev).toHaveLength(1);
    expect(ev[0]!.lengthTicks).toBeGreaterThan(384);
    // Los pads 13–16 quedan libres para los presets propios.
    expect(p.groups[6]!.sounds.slice(12).every((s) => s.engine.type === 'empty')).toBe(true);
  });
});
