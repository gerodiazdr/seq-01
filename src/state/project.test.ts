import { beforeEach, describe, expect, it } from 'vitest';
import { getDrumModel } from '../audio/engines/drums';
import { createDefaultProject } from '../presets/defaultProject';
import { KITS } from '../presets/kits';
import {
  loadDrumModel,
  loadKit,
  setSoundParam,
  toggleGroupSolo,
  toggleSoundMute,
  toggleSoundSolo,
  useProject,
} from './project';
import { computeGates, createProject, dbToGain, groupIsEmpty } from './projectModel';
import {
  CHANNEL_PARAMS,
  formatStripFilter,
  readParam,
  soundParamPages,
  soundParams,
  TIRA_PARAMS,
  writeParam,
} from './soundParams';

describe('proyecto de fábrica', () => {
  const p = createDefaultProject();

  it('8 grupos de 16 sonidos con los kits de la spec', () => {
    expect(p.groups).toHaveLength(8);
    for (const g of p.groups) expect(g.sounds).toHaveLength(16);
    expect(p.groups.map((g) => g.name)).toEqual([
      'BOOM',
      'PUNCH',
      'FM4',
      'SUBTRACT',
      'EXTRAS',
      '',
      'LADDER',
      '',
    ]);
    expect(p.groups[0]!.sounds[0]!.name).toBe('kick');
    expect(p.groups[1]!.sounds[15]!.name).toBe('tambourine');
    expect(groupIsEmpty(p.groups[5]!)).toBe(true);
    expect(p.groups[4]!.sounds.filter((s) => s.engine.type === 'drum')).toHaveLength(12);
  });

  it('el closed hat y el open hat comparten choke group', () => {
    for (const g of p.groups.slice(0, 2)) {
      const closed = g.sounds.find((s) => s.name === 'closed hat')!;
      const open = g.sounds.find((s) => s.name === 'open hat')!;
      expect(closed.chokeGroup).toBe(1);
      expect(open.chokeGroup).toBe(1);
    }
  });

  it('los parámetros de los kits quedan resueltos y en rango', () => {
    for (const kit of KITS) {
      for (const k of kit.sounds) {
        const model = getDrumModel(k.model);
        for (const key of Object.keys(k.params ?? {})) {
          const spec = model.params.find((x) => x.id === key);
          expect(spec, `${kit.name}/${k.name}: ${key}`).toBeDefined();
          expect(k.params![key]).toBeGreaterThanOrEqual(spec!.min);
          expect(k.params![key]).toBeLessThanOrEqual(spec!.max);
        }
      }
    }
  });
});

describe('mute y solo (D-020)', () => {
  it('el solo de un sonido silencia a los otros de su grupo, no a otros grupos', () => {
    const p = createDefaultProject();
    p.groups[0]!.sounds[2]!.solo = true;
    const gates = computeGates(p);
    expect(gates.sounds[0]![2]).toBe(true);
    expect(gates.sounds[0]![0]).toBe(false);
    expect(gates.sounds[1]![0]).toBe(true);
  });

  it('el solo de un grupo silencia los otros grupos; mute gana sobre solo', () => {
    const p = createDefaultProject();
    p.groups[1]!.solo = true;
    p.groups[1]!.sounds[0]!.mute = true;
    const gates = computeGates(p);
    expect(gates.groups).toEqual([false, true, false, false, false, false, false, false]);
    expect(gates.sounds[1]![0]).toBe(false);
  });

  it('−60 dB es silencio', () => {
    expect(dbToGain(-60)).toBe(0);
    expect(dbToGain(0)).toBe(1);
  });
});

describe('parámetros de un sonido', () => {
  const p = createDefaultProject();
  const kick = p.groups[0]!.sounds[0]!;

  it('capa SONIDO: las páginas del engine y la página SONIDO (choke y nota raíz)', () => {
    const pages = soundParamPages(kick);
    expect(pages.map((pg) => pg.name)).toEqual(['MAIN', 'SONIDO']);
    expect(pages[0]!.params.map((x) => x?.id ?? null)).toEqual([
      'tune',
      'decay',
      'pitch',
      'click',
      'drive',
      null,
      null,
      null,
    ]);
    expect(pages[1]!.params.slice(0, 2).map((x) => x?.id)).toEqual(['choke', 'root']);
  });

  it('la tira (página TIRA de la capa FX) lee y escribe el sonido', () => {
    const s = structuredClone(kick);
    const spec = (id: string) => TIRA_PARAMS.find((x) => x.id === id)!;
    writeParam(s, spec('filter'), -0.5);
    writeParam(s, spec('drive'), 30);
    writeParam(s, spec('sendA'), 25);
    expect(s.strip).toMatchObject({ filter: -0.5, drive: 30 });
    expect(readParam(s, spec('sendA'))).toBe(25);
    expect(formatStripFilter(0)).toBe('off');
    expect(formatStripFilter(-1)).toBe('LP 80');
    expect(formatStripFilter(1)).toBe('HP 10k');
  });

  it('un sonido vacío no tiene parámetros', () => {
    expect(soundParams(p.groups[5]!.sounds[0])).toEqual([]);
  });

  it('lee engine y canal; choke null ↔ 0', () => {
    const tune = soundParams(kick).find((x) => x.id === 'tune')!;
    expect(readParam(kick, tune)).toBe(49);
    const choke = CHANNEL_PARAMS.find((x) => x.id === 'choke')!;
    expect(readParam(kick, choke)).toBe(0);
  });
});

describe('store del proyecto', () => {
  beforeEach(() =>
    useProject.getState().replace(createProject('test', createDefaultProject().groups)),
  );

  it('setSoundParam es inmutable y recorta', () => {
    const before = useProject.getState().project;
    const kick = before.groups[0]!.sounds[0]!;
    const tune = soundParams(kick).find((x) => x.id === 'tune')!;
    setSoundParam(0, 0, tune, 500);
    const after = useProject.getState().project;
    expect(after).not.toBe(before);
    expect(after.groups[1]).toBe(before.groups[1]);
    expect(readParam(after.groups[0]!.sounds[0]!, tune)).toBe(80);
    expect(readParam(kick, tune)).toBe(49);
  });

  it('choke: 0 guarda null', () => {
    const choke = CHANNEL_PARAMS.find((x) => x.id === 'choke')!;
    setSoundParam(0, 4, choke, 0);
    expect(useProject.getState().project.groups[0]!.sounds[4]!.chokeGroup).toBeNull();
    setSoundParam(0, 4, choke, 3);
    expect(useProject.getState().project.groups[0]!.sounds[4]!.chokeGroup).toBe(3);
  });

  it('mute, solo y solo de grupo', () => {
    toggleSoundMute(0, 1);
    toggleSoundSolo(0, 2);
    toggleGroupSolo(4);
    const p = useProject.getState().project;
    expect(p.groups[0]!.sounds[1]!.mute).toBe(true);
    expect(p.groups[0]!.sounds[2]!.solo).toBe(true);
    expect(p.groups[4]!.solo).toBe(true);
  });

  it('cargar un kit o un modelo', () => {
    loadKit(6, KITS[0]!);
    loadDrumModel(7, 3, 'cowbell');
    const p = useProject.getState().project;
    expect(p.groups[6]!.name).toBe('BOOM');
    expect(p.groups[6]!.sounds[0]!.name).toBe('kick');
    expect(p.groups[7]!.sounds[3]!.engine).toMatchObject({ type: 'drum', model: 'cowbell' });
    expect(p.groups[7]!.sounds[3]!.name).toBe('cowbell');
  });
});

describe('undo / redo', () => {
  beforeEach(() => useProject.getState().replace(createDefaultProject()));
  const tune = () =>
    soundParams(useProject.getState().project.groups[0]!.sounds[0]!).find((x) => x.id === 'tune')!;
  const tuneValue = () => readParam(useProject.getState().project.groups[0]!.sounds[0]!, tune());

  it('cada cambio se deshace y se rehace', () => {
    setSoundParam(0, 0, tune(), 60);
    toggleSoundMute(0, 1);
    const s = useProject.getState();
    expect(s.canUndo).toBe(true);
    s.undo();
    expect(useProject.getState().project.groups[0]!.sounds[1]!.mute).toBe(false);
    s.undo();
    expect(tuneValue()).toBe(49);
    expect(useProject.getState().canUndo).toBe(false);
    s.redo();
    expect(tuneValue()).toBe(60);
  });

  it('un gesto (drag) es una sola entrada', () => {
    const s = useProject.getState();
    s.beginGesture();
    for (const v of [50, 55, 60, 65]) setSoundParam(0, 0, tune(), v);
    s.endGesture();
    s.undo();
    expect(tuneValue()).toBe(49);
    expect(useProject.getState().canUndo).toBe(false);
  });

  it('lo que no entra en la historia no se deshace', () => {
    useProject.getState().update((d) => void (d.bpm = 90), { history: false });
    expect(useProject.getState().canUndo).toBe(false);
  });

  it('un cambio nuevo borra el redo', () => {
    const s = useProject.getState();
    setSoundParam(0, 0, tune(), 60);
    s.undo();
    setSoundParam(0, 0, tune(), 70);
    expect(useProject.getState().canRedo).toBe(false);
  });
});
