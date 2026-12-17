import { useProject } from './project';
import type { Group, Sound } from './projectModel';
import { useUi } from './ui';

export type Selection = { gi: number; si: number; group: Group; sound: Sound };

/** Grupo y sonido seleccionados (hook: re-renderiza cuando cambian). */
export function useSelection(): Selection {
  const gi = useUi((s) => s.groupIndex);
  const si = useUi((s) => s.soundIndex);
  const group = useProject((s) => s.project.groups[gi]!);
  return { gi, si, group, sound: group.sounds[si]! };
}

/** Lo mismo, leído en el momento (acciones, loops de dibujo). */
export function currentSelection(): Selection {
  const { groupIndex: gi, soundIndex: si } = useUi.getState();
  const group = useProject.getState().project.groups[gi]!;
  return { gi, si, group, sound: group.sounds[si]! };
}
