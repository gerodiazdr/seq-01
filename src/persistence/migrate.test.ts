import { describe, expect, it } from 'vitest';
import { createDemoProject } from '../presets/demo';
import { PROJECT_SCHEMA_VERSION } from '../state/projectModel';
import { migrateProject, ProjectFormatError } from './migrate';

/** Un proyecto guardado con el schema v1 (antes de la tira, el ducking y las condiciones). */
function v1Project() {
  const p = JSON.parse(JSON.stringify(createDemoProject()));
  p.schemaVersion = 1;
  delete p.keys;
  for (const g of p.groups) {
    delete g.duck;
    for (const s of g.sounds) {
      delete s.strip;
      delete s.duck;
      delete s.main;
      if (s.engine.type === 'drum' && s.engine.model.startsWith('hat')) s.engine.model = 'hat';
    }
    for (const pat of g.patterns) {
      if (!pat) continue;
      delete pat.soundLength;
      for (const e of pat.events) delete e.cond;
    }
  }
  return p;
}

describe('migraciones', () => {
  it('un proyecto actual pasa igual (vía JSON)', () => {
    const p = createDemoProject();
    const back = migrateProject(JSON.parse(JSON.stringify(p)));
    expect(back).toEqual(p);
  });

  it('v1 → v2: agrega tira, ducking, largos, condiciones y KEYS; separa el hat', () => {
    const p = v1Project();
    // Un hat abierto se reconoce por su decay largo.
    p.groups[1].sounds[7].engine.params.decay = 450;
    p.groups[1].sounds[6].engine.params.decay = 60;
    const back = migrateProject(p);
    expect(back.schemaVersion).toBe(PROJECT_SCHEMA_VERSION);
    expect(back.groups[0]!.sounds[0]!.strip).toEqual({ filter: 0, reso: 10, drive: 0 });
    expect(back.groups[0]!.duck).toBeNull();
    expect(back.groups[1]!.patterns[0]!.soundLength).toHaveLength(16);
    expect(back.groups[1]!.patterns[0]!.events.every((e) => e.cond === 'always')).toBe(true);
    expect(back.keys.scale).toBe('off');
    const model = (si: number) => {
      const e = back.groups[1]!.sounds[si]!.engine;
      return e.type === 'drum' ? e.model : null;
    };
    expect(model(6)).toBe('hatClosed');
    expect(model(7)).toBe('hatOpen');
  });

  it('v2 → v3: la MAIN propia arranca en null y se valida contra el schema del engine', () => {
    const p = JSON.parse(JSON.stringify(createDemoProject()));
    p.schemaVersion = 2;
    for (const g of p.groups) for (const s of g.sounds) delete s.main;
    // Bajo FM (C4): ids que existen, uno que ya no, uno repetido, basura y de más.
    p.groups[2].sounds[3].main = [
      'cutoff',
      'nope',
      'algorithm',
      'cutoff',
      7,
      null,
      'reso',
      'x y',
      'aLevel',
    ];
    // Un sonido vacío no tiene parámetros: su MAIN no puede tener nada.
    p.groups[5].sounds[0].main = ['cutoff'];
    // LADDER valida contra su schema: los ids que no existen (o con otra forma) se vacían.
    p.groups[6].sounds[0] = {
      ...p.groups[6].sounds[0],
      name: 'bass',
      engine: { type: 'ladder', params: { cutoff: 0.3, bogus: 'x' } },
      main: ['cutoff', 'feedback', '../etc', 'nope'],
    };
    const back = migrateProject(p);
    expect(back.schemaVersion).toBe(PROJECT_SCHEMA_VERSION);
    expect(back.groups[0]!.sounds[0]!.main).toBeNull();
    expect(back.groups[2]!.sounds[3]!.main).toEqual([
      'cutoff',
      null,
      'algorithm',
      null,
      null,
      null,
      'reso',
      null,
    ]);
    expect(back.groups[5]!.sounds[0]!.main).toBeNull();
    const ladder = back.groups[6]!.sounds[0]!;
    expect(ladder.engine).toEqual({ type: 'ladder', params: { cutoff: 0.3 } });
    expect(ladder.main).toEqual(['cutoff', 'feedback', null, null, null, null, null, null]);
  });

  it('completa campos que falten', () => {
    const p = JSON.parse(JSON.stringify(createDemoProject()));
    delete p.currentPatterns;
    delete p.scenes;
    p.groups[0].patterns.length = 3;
    const back = migrateProject(p);
    expect(back.currentPatterns).toHaveLength(8);
    expect(back.scenes).toEqual([]);
    expect(back.song).toEqual([]); // las entradas de escenas que ya no existen se van
    expect(back.groups[0]!.patterns).toHaveLength(16);
  });

  it('valida tipos, rangos y tamaños (nada se asigna tal cual)', () => {
    const p = JSON.parse(JSON.stringify(createDemoProject()));
    p.bpm = 9999;
    p.swing = 'mucho';
    p.name = 'x'.repeat(500);
    p.groups[0].color = 'javascript:alert(1)';
    p.groups[0].sounds[0].level = Infinity;
    p.groups[0].sounds[0].engine = { type: 'drum', model: 'noExiste', params: {} };
    p.groups[0].sounds[1].engine = { type: 'sampler', sampleId: '../../etc', params: {} };
    p.groups[0].sounds[2].chokeGroup = undefined;
    p.groups[0].inserts = [{ type: 'virus', bypass: 1, params: { a: 'b' } }, {}, {}, {}, {}];
    p.groups[1].patterns[0].events.push({ sound: 99, tick: 10_000, velocity: 900 });
    p.groups[1].patterns[0].events.push({ sound: 99, tick: 12, velocity: 900, cond: 'jamás' });
    p.keys = { scale: 'klingon', root: 40, arp: { octaves: 9 } };
    const back = migrateProject(p);
    expect(back.bpm).toBe(240);
    expect(back.swing).toBe(50);
    expect(back.name).toHaveLength(48);
    expect(back.groups[0]!.color).toMatch(/^#/);
    expect(back.groups[0]!.sounds[0]!.level).toBe(0);
    expect(back.groups[0]!.sounds[0]!.engine).toEqual({ type: 'empty' });
    expect(back.groups[0]!.sounds[1]!.engine).toEqual({ type: 'empty' });
    expect(back.groups[0]!.sounds[2]!.chokeGroup).toBeNull();
    expect(back.groups[0]!.inserts).toHaveLength(3);
    expect(back.groups[0]!.inserts[0]).toEqual({ type: 'empty', bypass: false, params: {} });
    const evs = back.groups[1]!.patterns[0]!.events;
    expect(evs.some((e) => e.tick === 10_000)).toBe(false);
    expect(evs.at(-1)).toMatchObject({ sound: 15, tick: 12, velocity: 127, cond: 'always' });
    expect(back.keys).toMatchObject({ scale: 'off', root: 11, arp: { octaves: 3 } });
  });

  it('rechaza un proyecto de una versión más nueva o algo que no es un proyecto', () => {
    expect(() => migrateProject({ schemaVersion: PROJECT_SCHEMA_VERSION + 1, groups: [] })).toThrow(
      ProjectFormatError,
    );
    expect(() => migrateProject('hola')).toThrow(ProjectFormatError);
    expect(() => migrateProject({ schemaVersion: 1 })).toThrow(ProjectFormatError);
  });
});
