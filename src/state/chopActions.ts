/**
 * Página CHOP del sampler: corta el sample en slices y las reparte en los pads del grupo
 * (o del próximo grupo vacío). Se aplica con Mod ↵ en una sola entrada de undo; si va a
 * pisar pads con sonido, el primer Mod ↵ avisa y el segundo confirma.
 */
import { chopPoints, detectOnsets } from '../audio/chop';
import { getRuntime } from '../audio/runtime';
import { update, useProject } from './project';
import { createSound, groupIsEmpty, isEmptySound, SOUNDS_PER_GROUP } from './projectModel';
import { currentSelection } from './selection';
import { soundParamPages } from './soundParams';
import { useUi } from './ui';
import { CHOP_SLICES } from './chopParams';

/** Si la página CHOP es la visible (sampler elegido). */
export function chopPageActive(): boolean {
  const ui = useUi.getState();
  const { sound } = currentSelection();
  if (sound.engine.type !== 'sampler' || ui.fxTarget || ui.selectedStep !== null) return false;
  return soundParamPages(sound)[ui.paramPage]?.name === 'CHOP';
}

let cache: { key: string; points: number[] } | null = null;

/** Bordes de las slices en segundos del sample (con caché: el display los pide en cada frame). */
export function chopPreview(): { points: number[]; duration: number } | null {
  const { sound } = currentSelection();
  if (sound.engine.type !== 'sampler') return null;
  const loaded = getRuntime()?.samples.get(sound.engine.sampleId);
  if (!loaded) return null;
  const c = useUi.getState().chop;
  const b = loaded.buffer;
  const start = Math.round(((sound.engine.params.start ?? 0) / 100) * b.length);
  const end = Math.round(((sound.engine.params.end ?? 100) / 100) * b.length);
  const key = `${sound.engine.sampleId}|${start}|${end}|${c.slices}|${c.mode}|${c.sens}`;
  if (cache?.key !== key) {
    const onsets =
      c.mode === 1 ? detectOnsets(b.getChannelData(0), b.sampleRate, c.sens, start, end) : null;
    cache = { key, points: chopPoints(CHOP_SLICES[c.slices] ?? 8, start, end, onsets) };
  }
  return { points: cache.points.map((x) => x / b.sampleRate), duration: b.duration };
}

/** Mod ↵ con la página CHOP visible. Devuelve false si no correspondía. */
export function applyChop(): boolean {
  if (!chopPageActive()) return false;
  const ui = useUi.getState();
  const { gi, sound } = currentSelection();
  if (sound.engine.type !== 'sampler') return false;
  const prev = chopPreview();
  if (!prev) {
    ui.showNotice('Chop', 'El sample todavía no se cargó.');
    return true;
  }
  const project = useProject.getState().project;
  const target =
    ui.chop.dest === 0 ? gi : project.groups.findIndex((g, i) => i !== gi && groupIsEmpty(g));
  if (target < 0) {
    ui.showNotice('Chop', 'No hay ningún grupo vacío: elegí «este grupo» en destino.');
    return true;
  }
  const slices = prev.points.length - 1;
  const group = project.groups[target]!;
  const pisa = group.sounds
    .slice(0, slices)
    .filter((s, i) => !isEmptySound(s) && !(target === gi && i === ui.soundIndex)).length;
  // Avisar antes de pisar pads con sonido: el segundo Mod ↵ (dentro de 5 s) confirma.
  if (pisa > 0 && !(ui.chopConfirm && performance.now() - ui.chopConfirm < 5000)) {
    ui.setChopConfirm(performance.now());
    ui.showNotice(
      'Chop',
      `Se van a reemplazar ${pisa} pads con sonido. Mod ↵ otra vez para confirmar.`,
    );
    return true;
  }
  ui.setChopConfirm(null);
  const src = sound;
  const engine = src.engine;
  if (engine.type !== 'sampler') return false;
  const durPct = (s: number) => Math.max(0, Math.min(100, (s / prev.duration) * 100));
  update((d) => {
    const g = d.groups[target]!;
    if (!g.name || groupIsEmpty(g)) g.name = g.name || 'CHOP';
    for (let i = 0; i < slices && i < SOUNDS_PER_GROUP; i++) {
      g.sounds[i] = createSound({
        name: `${src.name || 'sample'} ${i + 1}`.slice(0, 48),
        engine: {
          type: 'sampler',
          sampleId: engine.sampleId,
          params: {
            ...engine.params,
            start: durPct(prev.points[i]!),
            end: durPct(prev.points[i + 1]!),
            mode: 0,
          },
        },
        level: src.level,
        rootNote: src.rootNote,
      });
    }
  });
  if (target !== gi) ui.selectGroup(target);
  ui.selectSound(0);
  ui.showNotice('Chop', `${slices} slices en el grupo ${'ABCDEFGH'[target]} · Mod+Z deshace.`);
  return true;
}
