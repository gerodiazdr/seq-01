import { produce, type Draft } from 'immer';
import { create } from 'zustand';
import type { DrumModelId } from '../audio/engines/drums';
import { createDefaultProject, soundFromKit, soundFromModel } from '../presets/defaultProject';
import type { Kit } from '../presets/kits';
import { createSound, SOUNDS_PER_GROUP, type Project } from './projectModel';
import { writeParam, type SoundParam } from './soundParams';

/**
 * Store del proyecto. Todo cambio pasa por `update` (Immer): en la Fase 3 se suma
 * el historial de undo/redo con patches sin tocar a quien llama.
 */
type ProjectState = {
  project: Project;
  update: (recipe: (draft: Draft<Project>) => void) => void;
  replace: (project: Project) => void;
};

export const useProject = create<ProjectState>()((set) => ({
  project: createDefaultProject(),
  update: (recipe) => set((s) => ({ project: produce(s.project, recipe) })),
  replace: (project) => set({ project }),
}));

const update = (recipe: (draft: Draft<Project>) => void) => useProject.getState().update(recipe);

export function setSoundParam(gi: number, si: number, p: SoundParam, value: number): void {
  update((d) => {
    const s = d.groups[gi]?.sounds[si];
    if (s) writeParam(s, p, value);
  });
}

export function toggleSoundMute(gi: number, si: number): void {
  update((d) => {
    const s = d.groups[gi]?.sounds[si];
    if (s) s.mute = !s.mute;
  });
}

export function toggleSoundSolo(gi: number, si: number): void {
  update((d) => {
    const s = d.groups[gi]?.sounds[si];
    if (s) s.solo = !s.solo;
  });
}

export function toggleGroupMute(gi: number): void {
  update((d) => {
    const g = d.groups[gi];
    if (g) g.mute = !g.mute;
  });
}

export function toggleGroupSolo(gi: number): void {
  update((d) => {
    const g = d.groups[gi];
    if (g) g.solo = !g.solo;
  });
}

/** Reemplaza los 16 sonidos del grupo por los del kit (y le pone su nombre). */
export function loadKit(gi: number, kit: Kit): void {
  update((d) => {
    const g = d.groups[gi];
    if (!g) return;
    g.name = kit.name;
    g.sounds = Array.from({ length: SOUNDS_PER_GROUP }, (_, i) => {
      const k = kit.sounds[i];
      return k ? soundFromKit(k) : createSound();
    });
  });
}

/** Pone un modelo de drum (con sus defaults) en un pad. */
export function loadDrumModel(gi: number, si: number, model: DrumModelId): void {
  update((d) => {
    const g = d.groups[gi];
    if (g && si >= 0 && si < SOUNDS_PER_GROUP) g.sounds[si] = soundFromModel(model);
  });
}
