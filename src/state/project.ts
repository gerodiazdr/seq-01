import { applyPatches, enablePatches, produceWithPatches, type Draft, type Patch } from 'immer';
import { create } from 'zustand';
import type { DrumModelId } from '../audio/engines/drums';
import { clampBpm, clampSwing } from '../audio/scheduler/timing';
import { TapTempo } from '../input/tapTempo';
import { soundFromKit, soundFromModel } from '../presets/defaultProject';
import { createDemoProject } from '../presets/demo';
import type { Kit } from '../presets/kits';
import { createSound, SOUNDS_PER_GROUP, type Project, type Sound } from './projectModel';
import { writeParam, type SoundParam } from './soundParams';

enablePatches();

type HistoryEntry = { patches: Patch[]; inverse: Patch[] };
export type UpdateOptions = {
  /** `false` para cambios que no se deshacen (tempo, pattern que suena). */
  history?: boolean;
};

const MAX_HISTORY = 200;

/**
 * Store del proyecto. Todo cambio pasa por `update` (Immer con patches): cada cambio
 * es una entrada de undo, salvo dentro de un gesto (drag de encoder o de velocity,
 * una toma de grabación), que cuenta como una sola (punto de falla 25).
 */
type ProjectState = {
  project: Project;
  canUndo: boolean;
  canRedo: boolean;
  update: (recipe: (draft: Draft<Project>) => void, opts?: UpdateOptions) => void;
  beginGesture: () => void;
  endGesture: () => void;
  undo: () => void;
  redo: () => void;
  /** Reemplaza el proyecto entero y borra la historia (abrir, importar). */
  replace: (project: Project) => void;
};

export const useProject = create<ProjectState>()((set, get) => {
  let undoStack: HistoryEntry[] = [];
  let redoStack: HistoryEntry[] = [];
  let gesture: HistoryEntry | null = null;
  let depth = 0;

  const flags = () => ({
    canUndo: undoStack.length > 0 || (gesture?.patches.length ?? 0) > 0,
    canRedo: redoStack.length > 0,
  });
  const push = (e: HistoryEntry) => {
    undoStack.push(e);
    if (undoStack.length > MAX_HISTORY) undoStack.shift();
    redoStack = [];
  };
  const closeGesture = () => {
    if (gesture?.patches.length) push(gesture);
    gesture = null;
    depth = 0;
  };

  return {
    project: createDemoProject(),
    canUndo: false,
    canRedo: false,
    update(recipe, opts = {}) {
      const [next, patches, inverse] = produceWithPatches(get().project, recipe);
      if (patches.length === 0) return;
      if (opts.history !== false) {
        if (gesture) {
          gesture.patches.push(...patches);
          gesture.inverse.unshift(...inverse);
          redoStack = [];
        } else push({ patches, inverse });
      }
      set({ project: next, ...flags() });
    },
    beginGesture() {
      if (depth++ === 0) gesture = { patches: [], inverse: [] };
    },
    endGesture() {
      if (depth === 0) return;
      if (--depth === 0) closeGesture();
      set(flags());
    },
    undo() {
      if (gesture) closeGesture();
      const e = undoStack.pop();
      if (!e) return set(flags());
      redoStack.push(e);
      set({ project: applyPatches(get().project, e.inverse), ...flags() });
    },
    redo() {
      const e = redoStack.pop();
      if (!e) return;
      undoStack.push(e);
      set({ project: applyPatches(get().project, e.patches), ...flags() });
    },
    replace(project) {
      undoStack = [];
      redoStack = [];
      gesture = null;
      depth = 0;
      set({ project, canUndo: false, canRedo: false });
    },
  };
});

export const update = (recipe: (draft: Draft<Project>) => void, opts?: UpdateOptions) =>
  useProject.getState().update(recipe, opts);

// Tempo: vive en el proyecto (se guarda) pero no entra en el undo.

export function setBpm(bpm: number): void {
  update((d) => void (d.bpm = clampBpm(bpm)), { history: false });
}

export function nudgeBpm(delta: number): void {
  setBpm(useProject.getState().project.bpm + delta);
}

const tapper = new TapTempo();

export function tapTempo(): void {
  const bpm = tapper.tap(performance.now());
  if (bpm !== null) setBpm(bpm);
}

export function setSwing(swing: number): void {
  update((d) => void (d.swing = clampSwing(swing)), { history: false });
}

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

/** Pone un sonido armado (preset) en un pad. */
export function loadSound(gi: number, si: number, sound: Sound): void {
  update((d) => {
    const g = d.groups[gi];
    if (g && si >= 0 && si < SOUNDS_PER_GROUP) g.sounds[si] = sound;
  });
}

/** Pone un modelo de drum (con sus defaults) en un pad. */
export function loadDrumModel(gi: number, si: number, model: DrumModelId): void {
  update((d) => {
    const g = d.groups[gi];
    if (g && si >= 0 && si < SOUNDS_PER_GROUP) g.sounds[si] = soundFromModel(model);
  });
}
