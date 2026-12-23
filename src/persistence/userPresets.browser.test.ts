import { beforeEach, describe, expect, it } from 'vitest';
import { createDefaultProject } from '../presets/defaultProject';
import { assignMainParam } from '../state/mainActions';
import { loadUserPreset, presetOf, saveSoundAsPreset } from '../state/presetActions';
import { setSoundParam, useProject } from '../state/project';
import { soundParams } from '../state/soundParams';
import { useUi } from '../state/ui';
import { dbDelete, dbGetAll } from './db';
import { deleteUserPreset, refreshUserPresets, useUserPresets } from './userPresets';

const sound = (gi: number, si: number) => useProject.getState().project.groups[gi]!.sounds[si]!;

describe('presets propios en IndexedDB', () => {
  beforeEach(async () => {
    for (const p of await dbGetAll<{ id: string }>('presets')) await dbDelete('presets', p.id);
    await refreshUserPresets();
    useProject.getState().replace(createDefaultProject());
    useUi.getState().selectGroup(6);
    useUi.getState().selectSound(0);
  });

  it('guardo un preset con su MAIN, lo cargo en otro proyecto y vuelve igual', async () => {
    const cutoff = soundParams(sound(6, 0)).find((p) => p.id === 'cutoff')!;
    setSoundParam(6, 0, cutoff, 777);
    assignMainParam('feedback', 5);
    const saved = await saveSoundAsPreset('mi bass gordo', ['bass']);
    expect(saved?.main?.[5]).toBe('feedback');
    expect(useUserPresets.getState().list.map((p) => p.name)).toEqual(['mi bass gordo']);
    // El sonido pasa a llamarse como el preset y lo reconoce como propio.
    expect(sound(6, 0).name).toBe('mi bass gordo');
    expect(presetOf(sound(6, 0))?.source).toBe('user');

    // Otro proyecto: un pad cualquiera recibe el preset con sus valores y su MAIN.
    useProject.getState().replace(createDefaultProject());
    useUi.getState().selectGroup(7);
    useUi.getState().selectSound(3);
    await refreshUserPresets();
    loadUserPreset(useUserPresets.getState().list[0]!);
    const s = sound(7, 3);
    expect(s.engine.type).toBe('ladder');
    expect(s.engine.type === 'ladder' && s.engine.params.cutoff).toBe(777);
    expect(s.main?.[5]).toBe('feedback');
    // Un solo undo deshace la carga.
    useProject.getState().undo();
    expect(sound(7, 3).engine.type).toBe('empty');
  });

  it('guardar con el mismo nombre reemplaza; borrar lo saca de la lista', async () => {
    await saveSoundAsPreset('uno', []);
    await saveSoundAsPreset('uno', ['otra']);
    expect(useUserPresets.getState().list).toHaveLength(1);
    expect(useUserPresets.getState().list[0]!.tags).toEqual(['otra']);
    await deleteUserPreset(useUserPresets.getState().list[0]!.id);
    expect(useUserPresets.getState().list).toHaveLength(0);
  });
});
