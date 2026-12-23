import { beforeEach, describe, expect, it } from 'vitest';
import { createDefaultProject } from '../presets/defaultProject';
import { assignMainParam, chooseMainSlot, clearMainSlot, startMainAssign } from './mainActions';
import { useProject } from './project';
import { soundParamPages } from './soundParams';
import { useUi } from './ui';

const sound = () => {
  const ui = useUi.getState();
  return useProject.getState().project.groups[ui.groupIndex]!.sounds[ui.soundIndex]!;
};

describe('MAIN propia', () => {
  beforeEach(() => {
    useProject.getState().replace(createDefaultProject());
    useUi.setState({ fxTarget: null, selectedStep: null, generate: null, mainAssign: null });
  });

  it('LADDER trae su MAIN como primera página; FM4 no tiene hasta que se fija algo', () => {
    useUi.getState().selectGroup(6);
    useUi.getState().selectSound(0);
    const pages = soundParamPages(sound());
    expect(pages[0]!.name).toBe('MAIN');
    expect(pages[0]!.params.map((p) => p?.id ?? null)).toEqual([
      'cutoff',
      'reso',
      'envAmt',
      'drive',
      'feedback',
      'subLevel',
      'fDecay',
      'glide',
    ]);
    expect(pages.map((p) => p.name)).toEqual([
      'MAIN',
      'OSC',
      'MIX',
      'FILTER',
      'F-EG',
      'A-EG',
      'VOZ',
      'LFO',
      'MOD',
      'SONIDO',
    ]);
    useUi.getState().selectGroup(2);
    expect(soundParamPages(sound())[0]!.name).not.toBe('MAIN');
  });

  it('solo con el teclado: armar feedback, Mod+F y ⇧6 lo deja en la ranura 6 (y se mueve si ya estaba)', () => {
    useUi.getState().selectGroup(6);
    useUi.getState().selectSound(0);
    const pages = soundParamPages(sound());
    const mix = pages.findIndex((p) => p.name === 'MIX');
    useUi.getState().setParamPage(mix);
    useUi.getState().armEncoder(pages[mix]!.params.findIndex((p) => p?.id === 'feedback'));
    startMainAssign();
    expect(useUi.getState().mainAssign?.paramId).toBe('feedback');
    expect(chooseMainSlot(5)).toBe(true);
    const main = sound().main!;
    expect(main[5]).toBe('feedback');
    // Estaba en la 5: queda una sola vez.
    expect(main.filter((x) => x === 'feedback')).toHaveLength(1);
    expect(useUi.getState().paramPage).toBe(0);
    expect(useUi.getState().armedEncoder).toBe(5);
    useProject.getState().undo();
    expect(sound().main![4]).toBe('feedback');
  });

  it('en un drum la MAIN propia aparece primera y la del modelo pasa a llamarse DRUM', () => {
    useUi.getState().selectGroup(0);
    useUi.getState().selectSound(0);
    assignMainParam('decay', 0);
    const pages = soundParamPages(sound());
    expect(pages[0]!.name).toBe('MAIN');
    expect(pages[0]!.params[0]?.id).toBe('decay');
    expect(pages[1]!.name).toBe('DRUM');
    clearMainSlot(0);
    expect(sound().main).toBeNull();
    // Sin MAIN propia vuelve la página MAIN del modelo, con sus parámetros.
    const back = soundParamPages(sound());
    expect(back[0]!.name).toBe('MAIN');
    expect(back[0]!.params[0]?.id).not.toBe('decay');
  });

  it('sin encoder armado, Mod+F avisa en vez de esperar una ranura', () => {
    useUi.getState().armEncoder(null);
    startMainAssign();
    expect(useUi.getState().mainAssign).toBeNull();
    expect(useUi.getState().notice?.title).toMatch(/Armá un encoder/);
  });
});
