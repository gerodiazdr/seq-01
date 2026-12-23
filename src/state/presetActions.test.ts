import { beforeEach, describe, expect, it } from 'vitest';
import { parsePresetFile, presetFile, validatePreset } from '../persistence/userPresets';
import { createDefaultProject } from '../presets/defaultProject';
import { initSound, isEdited, presetOf, toggleCompare } from './presetActions';
import { setSoundParam, useProject } from './project';
import { soundParams } from './soundParams';
import { useUi } from './ui';

const sound = () => useProject.getState().project.groups[6]!.sounds[0]!;
const param = (id: string) => soundParams(sound()).find((p) => p.id === id)!;
const params = (): Record<string, number> => {
  const e = sound().engine;
  return e.type === 'empty' ? {} : e.params;
};

describe('presets en la vista PANEL', () => {
  beforeEach(() => {
    useProject.getState().replace(createDefaultProject());
    useUi.getState().selectGroup(6);
    useUi.getState().selectSound(0);
    useUi.getState().setCompare(null);
  });

  it('reconoce el preset de fábrica y marca "editado" al tocar algo', () => {
    const ref = presetOf(sound())!;
    expect(ref).toMatchObject({ source: 'factory', name: 'bass gordo' });
    expect(isEdited(sound(), ref)).toBe(false);
    setSoundParam(6, 0, param('cutoff'), 900);
    expect(isEdited(sound(), presetOf(sound())!)).toBe(true);
  });

  it('Comparar alterna entre el preset y tus cambios sin perder nada', () => {
    setSoundParam(6, 0, param('cutoff'), 900);
    expect(toggleCompare()).toBe(true);
    expect(useUi.getState().compare?.side).toBe('preset');
    expect(params().cutoff).toBe(260);
    // Lo que se toca del lado del preset también queda guardado.
    setSoundParam(6, 0, param('reso'), 70);
    toggleCompare();
    expect(useUi.getState().compare?.side).toBe('edits');
    expect(params().cutoff).toBe(900);
    expect(params().reso).toBe(30);
    toggleCompare();
    expect(params().cutoff).toBe(260);
    expect(params().reso).toBe(70);
  });

  it('Init deja todo en los valores por defecto y la MAIN de fábrica del engine', () => {
    initSound();
    expect(params().cutoff).toBe(2000);
    expect(params().drive).toBe(0);
    expect(sound().main).toBeNull();
    expect(useUi.getState().compare).toBeNull();
    useProject.getState().undo();
    expect(sound().main).not.toBeNull();
  });

  it('un .seq01preset.json ida y vuelta, y lo de afuera se valida (punto de falla 43)', () => {
    const p = validatePreset({
      name: 'mi bass',
      tags: ['bass', 7, 'x'.repeat(40)],
      engine: 'ladder',
      params: { cutoff: 99999, reso: 50, nope: 3, drive: 'x' },
      main: ['cutoff', 'nope', 'cutoff', 'reso'],
    });
    expect(p.params).toEqual({ cutoff: 20000, reso: 50 });
    expect(p.main).toEqual(['cutoff', null, null, 'reso', null, null, null, null]);
    expect(p.tags).toEqual(['bass', 'x'.repeat(16)]);
    const back = parsePresetFile(presetFile(p));
    expect(back).toMatchObject({
      name: 'mi bass',
      engine: 'ladder',
      params: p.params,
      main: p.main,
    });
    expect(back.id).not.toBe(p.id);
    expect(() => validatePreset({ engine: 'sampler', params: {} })).toThrow(/engine/);
    expect(() => validatePreset({ engine: 'drum', params: {} })).toThrow(/modelo/);
    expect(() => parsePresetFile('{"format":"otra-cosa"}')).toThrow(/preset/);
    expect(() => parsePresetFile('no json')).toThrow(/JSON/);
  });
});
