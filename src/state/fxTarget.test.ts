import { beforeEach, describe, expect, it } from 'vitest';
import { FX_TYPES } from '../audio/fx/defs';
import { createDefaultProject } from '../presets/defaultProject';
import {
  cycleFxScope,
  defaultDuckSource,
  fxPages,
  pageLabel,
  readTargetParam,
  scopeOf,
  slotSummary,
  stepFxPage,
  targetKey,
  targetParams,
  toggleBypass,
  toggleFxLayer,
  writeTargetParam,
  type FxTarget,
} from './fxTarget';
import { useProject } from './project';
import { createProject } from './projectModel';
import { useUi } from './ui';

const project = () => useProject.getState().project;
const read = (t: FxTarget, id: string) => readTargetParam(project(), 1, 4, t, id);

describe('objetivos de la pestaña FX', () => {
  beforeEach(() => {
    useProject.getState().replace(createProject('test', createDefaultProject().groups));
    useUi.getState().selectGroup(1);
    useUi.getState().selectSound(4);
  });

  it('el encoder 1 elige el efecto de un insert y se puede deshacer', () => {
    const t: FxTarget = { scope: 'sound', slot: 0 };
    expect(targetParams(project(), 1, 4, t).map((p) => p.id)).toEqual(['fx']);
    writeTargetParam(t, 'fx', FX_TYPES.indexOf('filter') + 1);
    expect(project().groups[1]!.sounds[4]!.inserts[0]!.type).toBe('filter');
    expect(targetParams(project(), 1, 4, t).map((p) => p.id)).toEqual([
      'fx',
      'bypass',
      'type',
      'cutoff',
      'reso',
      'drive',
    ]);
    writeTargetParam(t, 'cutoff', 800);
    writeTargetParam(t, 'bypass', 1);
    expect(read(t, 'cutoff')).toBe(800);
    expect(read(t, 'bypass')).toBe(1);
    writeTargetParam(t, 'fx', 0);
    expect(read(t, 'fx')).toBe(0);
    useProject.getState().undo();
    expect(read(t, 'cutoff')).toBe(800);
  });

  it('cada objetivo entra en una página de 8 encoders', () => {
    for (let i = 0; i < FX_TYPES.length; i++) {
      writeTargetParam({ scope: 'group', slot: 2 }, 'fx', i + 1);
      expect(targetParams(project(), 1, 4, { scope: 'group', slot: 2 }).length).toBeLessThanOrEqual(
        8,
      );
    }
    for (const scope of ['sendA', 'sendB', 'groupMix', 'masterMix'] as const) {
      expect(targetParams(project(), 1, 4, { scope }).length).toBeLessThanOrEqual(8);
    }
  });

  it('sends, nivel del grupo y techo del limiter', () => {
    writeTargetParam({ scope: 'sendA' }, 'decay', 3200);
    expect(project().master.sendA.params.decay).toBe(3200);
    writeTargetParam({ scope: 'groupMix' }, 'level', -3.04);
    expect(project().groups[1]!.level).toBe(-3);
    writeTargetParam({ scope: 'masterMix' }, 'ceiling', -0.5);
    expect(read({ scope: 'masterMix' }, 'ceiling')).toBe(-0.5);
  });

  it('el resumen de la cadena funciona con todos los efectos', () => {
    expect(slotSummary(undefined)).toBe('vacío');
    const summaries = FX_TYPES.map((type) => slotSummary({ type, bypass: false, params: {} }));
    expect(summaries).toEqual([
      'filter · lp 2.4k',
      'drive · soft 40%',
      'crusher · 8 bits',
      'delay · 1/8.',
      'reverb · 2.4 s',
      'chorus · 0.80 Hz',
      'eq3 · 1.2k',
      'comp · 4.0:1',
    ]);
    expect(slotSummary({ type: 'comp', bypass: true, params: {} })).toBe('comp · bypass');
  });

  it('capa FX: páginas por alcance, ` y ⇧` y ← →', () => {
    useUi.getState().setFxTarget(null);
    expect(fxPages('sound').map(pageLabel)).toEqual(['TIRA', 'DUCK', 'INS 1', 'INS 2', 'INS 3']);
    expect(fxPages('group').map(pageLabel)).toEqual(['DUCK', 'INS 1', 'INS 2', 'INS 3']);
    expect(fxPages('master').map(pageLabel)).toEqual([
      'INS 1',
      'INS 2',
      'INS 3',
      'SEND A',
      'SEND B',
      'LIMITER',
    ]);
    const cur = () => useUi.getState().fxTarget;
    toggleFxLayer();
    expect(cur()).toEqual({ scope: 'strip' });
    stepFxPage(1);
    expect(cur()).toEqual({ scope: 'duck', of: 'sound' });
    stepFxPage(1);
    expect(cur()).toEqual({ scope: 'sound', slot: 0 });
    toggleFxLayer();
    expect(cur()).toBeNull();
    toggleFxLayer(); // vuelve a la última página
    expect(cur()).toEqual({ scope: 'sound', slot: 0 });
    cycleFxScope();
    expect(scopeOf(cur()!)).toBe('group');
    cycleFxScope();
    expect(targetKey(cur()!)).toBe('master:0');
    stepFxPage(-1); // tope
    expect(targetKey(cur()!)).toBe('master:0');
    cycleFxScope();
    expect(cur()).toEqual({ scope: 'strip' });
    useUi.getState().setFxTarget(null);
    expect(stepFxPage(1)).toBe(false);
  });

  it('TIRA edita la tira, los envíos, el paneo y el nivel del sonido', () => {
    const t: FxTarget = { scope: 'strip' };
    expect(targetParams(project(), 1, 4, t).map((x) => x.id)).toEqual([
      'filter',
      'reso',
      'drive',
      'sendA',
      'sendB',
      'pan',
      'level',
    ]);
    writeTargetParam(t, 'filter', 0.4);
    writeTargetParam(t, 'level', -3);
    expect(project().groups[1]!.sounds[4]!.strip.filter).toBe(0.4);
    expect(read(t, 'level')).toBe(-3);
  });

  it('DUCK: cualquier encoder lo prende con el primer kick; apagar y prender lo deja igual', () => {
    const t: FxTarget = { scope: 'duck', of: 'sound' };
    const duck = () => project().groups[1]!.sounds[4]!.duck;
    expect(targetParams(project(), 1, 4, t).map((x) => x.id)).toEqual([
      'on',
      'group',
      'sound',
      'amount',
      'release',
    ]);
    expect(read(t, 'on')).toBe(0);
    const src = defaultDuckSource(project(), 1, 4);
    const engine = project().groups[src.group]!.sounds[src.sound]!.engine;
    expect(engine.type === 'drum' && engine.model.startsWith('kick')).toBe(true);
    writeTargetParam(t, 'amount', -12.04);
    expect(duck()).toEqual({ source: src, amount: -12, release: 160 });
    writeTargetParam(t, 'release', 300);
    writeTargetParam(t, 'on', 0);
    expect(duck()).toBeNull();
    writeTargetParam(t, 'on', 1);
    expect(duck()).toEqual({ source: src, amount: -12, release: 300 });
    useProject.getState().undo();
    expect(duck()).toBeNull();

    // El de un grupo toma un kick de otro grupo (si no, el kick se bajaría a sí mismo).
    const g: FxTarget = { scope: 'duck', of: 'group' };
    writeTargetParam(g, 'on', 1);
    expect(project().groups[1]!.duck!.source.group).not.toBe(1);
    writeTargetParam(g, 'group', 5);
    writeTargetParam(g, 'sound', 3);
    expect(project().groups[1]!.duck!.source).toEqual({ group: 5, sound: 3 });
    expect(readTargetParam(project(), 1, 4, g, 'sound')).toBe(3);
  });

  it('⇧ + click en un chip hace bypass del insert', () => {
    const t: FxTarget = { scope: 'sound', slot: 1 };
    toggleBypass(t); // vacío: nada
    expect(project().groups[1]!.sounds[4]!.inserts[1]?.bypass ?? false).toBe(false);
    writeTargetParam(t, 'fx', 1);
    toggleBypass(t);
    expect(project().groups[1]!.sounds[4]!.inserts[1]!.bypass).toBe(true);
  });
});
