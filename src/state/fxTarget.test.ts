import { beforeEach, describe, expect, it } from 'vitest';
import { FX_TYPES } from '../audio/fx/defs';
import { createDefaultProject } from '../presets/defaultProject';
import {
  readTargetParam,
  slotSummary,
  targetParams,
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
});
