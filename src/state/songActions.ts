/**
 * Edición de escenas y de la song (lista de escenas con repeticiones). Todo pasa
 * por el undo; cambiar de modo o saltar de entrada no.
 */
import { getRuntime } from '../audio/runtime';
import { MAX_REPEATS, MAX_SCENES, songTimeline } from '../sequencer/song';
import { update, useProject } from './project';
import { launchScene } from './sequencerActions';
import { GROUP_COUNT, newId, PATTERN_SLOTS } from './projectModel';
import { useTransport } from './transport';
import { useUi } from './ui';

const project = () => useProject.getState().project;

/** Lo que suena ahora en cada grupo, con los pedidos pendientes ya aplicados. */
function currentSlots(): (number | null)[] {
  const queued = useTransport.getState().queued;
  return project().currentPatterns.map((slot, gi) =>
    queued[gi] !== undefined ? queued[gi]! : slot,
  );
}

/** Guarda lo que suena como una escena nueva. Devuelve su índice, o null si no hay lugar. */
export function captureScene(): number | null {
  const n = project().scenes.length;
  if (n >= MAX_SCENES) return null;
  const slots = currentSlots();
  update((d) => {
    d.scenes.push({ id: newId(), name: `escena ${n + 1}`, patternByGroup: slots });
  });
  useUi.getState().setScene(n);
  return n;
}

export function overwriteScene(i: number): void {
  if (!project().scenes[i]) return;
  const slots = currentSlots();
  update((d) => void (d.scenes[i]!.patternByGroup = slots));
}

export function renameScene(i: number, name: string): void {
  const clean = name.trim().slice(0, 24);
  if (!clean || !project().scenes[i]) return;
  update((d) => void (d.scenes[i]!.name = clean));
}

/** Borra la escena y sus entradas en la song. */
export function deleteScene(i: number): void {
  const scene = project().scenes[i];
  if (!scene) return;
  update((d) => {
    d.scenes.splice(i, 1);
    d.song = d.song.filter((e) => e.sceneId !== scene.id);
  });
  const ui = useUi.getState();
  if (ui.scene >= project().scenes.length) ui.setScene(Math.max(0, project().scenes.length - 1));
}

export function setScenePattern(i: number, gi: number, slot: number | null): void {
  if (!project().scenes[i] || gi < 0 || gi >= GROUP_COUNT) return;
  update((d) => void (d.scenes[i]!.patternByGroup[gi] = slot));
}

/** Recorre los patterns que existen en el grupo y el silencio (—). */
export function cycleScenePattern(i: number, gi: number, dir: 1 | -1 = 1): void {
  const scene = project().scenes[i];
  const group = project().groups[gi];
  if (!scene || !group) return;
  const options: (number | null)[] = [null];
  for (let s = 0; s < PATTERN_SLOTS; s++) if (group.patterns[s]) options.push(s);
  const at = Math.max(0, options.indexOf(scene.patternByGroup[gi] ?? null));
  setScenePattern(i, gi, options[(at + dir + options.length) % options.length]!);
}

export function addSongEntry(sceneIndex: number, repeats = 2): void {
  const scene = project().scenes[sceneIndex];
  if (!scene) return;
  update((d) => void d.song.push({ sceneId: scene.id, repeats }));
}

export function removeSongEntry(i: number): void {
  if (!project().song[i]) return;
  update((d) => void d.song.splice(i, 1));
}

export function setSongRepeats(i: number, repeats: number): void {
  const r = Math.max(1, Math.min(MAX_REPEATS, Math.round(repeats)));
  if (!project().song[i] || project().song[i]!.repeats === r) return;
  update((d) => void (d.song[i]!.repeats = r));
}

export function moveSongEntry(i: number, dir: 1 | -1): void {
  const j = i + dir;
  const song = project().song;
  if (!song[i] || !song[j]) return;
  update((d) => {
    const [e] = d.song.splice(i, 1);
    d.song.splice(j, 0, e!);
  });
}

/** En modo song y sonando: salta a la entrada anterior o siguiente en el próximo compás. */
export function jumpSong(dir: 1 | -1): boolean {
  const t = useTransport.getState();
  const rt = getRuntime();
  if (t.songMode !== 'song' || !t.playing || !rt) return false;
  const entries = songTimeline(project()).map((s) => s.entry);
  if (!entries.length) return false;
  const at = entries.indexOf(t.songPos?.entry ?? entries[0]!);
  rt.song.jumpTo(entries[(Math.max(0, at) + dir + entries.length) % entries.length]!);
  return true;
}

/** En modo song y sonando: salta a la primera entrada de esa escena (si está en la lista). */
export function jumpToScene(sceneIndex: number): boolean {
  const t = useTransport.getState();
  const rt = getRuntime();
  if (t.songMode !== 'song' || !t.playing || !rt) return false;
  const step = songTimeline(project()).find((s) => s.scene === sceneIndex);
  if (!step) return false;
  rt.song.jumpTo(step.entry);
  return true;
}

/** Click en una escena: en modo song salta a su entrada; si no, la lanza (cuantizada). */
export function launchOrJump(sceneIndex: number): void {
  if (!jumpToScene(sceneIndex)) launchScene(sceneIndex);
}
