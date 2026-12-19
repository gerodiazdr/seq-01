/** Sesión de GENERAR (T en STEP): parámetros, preview y aplicar en un solo undo. */
import type { ParamSpec } from '../audio/params';
import { CONDITION_OPTIONS } from '../sequencer/conditions';
import { defaultGenerate, generateEvents, type GenerateParams } from '../sequencer/generate';
import { project, soundSteps, editSlot, withPattern } from './sequencerActions';
import { CONDITIONS, GRID_STEPS_MAX, newId } from './projectModel';
import { useUi } from './ui';

const page = 'GENERAR';
const spec = (p: Omit<ParamSpec, 'curve' | 'page'>): ParamSpec => ({ curve: 'lin', page, ...p });

/** Página GENERAR de los encoders. `steps` tiene de tope los pasos del pattern. */
export function generateParams(maxSteps: number): ParamSpec[] {
  return [
    spec({ id: 'pulses', label: 'pulses', min: 0, max: maxSteps, default: 4, unit: '', step: 1 }),
    spec({ id: 'steps', label: 'steps', min: 1, max: maxSteps, default: 16, unit: '', step: 1 }),
    spec({
      id: 'rotate',
      label: 'rotate',
      min: 0,
      max: maxSteps - 1,
      default: 0,
      unit: '',
      step: 1,
    }),
    spec({ id: 'velocity', label: 'velocity', min: 1, max: 127, default: 100, unit: '', step: 1 }),
    spec({ id: 'humVel', label: 'hum vel', min: 0, max: 100, default: 0, unit: '%', step: 1 }),
    spec({ id: 'humTime', label: 'hum time', min: 0, max: 100, default: 0, unit: '%', step: 1 }),
    spec({
      id: 'probability',
      label: 'probability',
      min: 0,
      max: 100,
      default: 100,
      unit: '%',
      step: 1,
    }),
    spec({
      id: 'cond',
      label: 'cond',
      min: 0,
      max: CONDITIONS.length - 1,
      default: 0,
      unit: '',
      step: 1,
      options: CONDITION_OPTIONS,
    }),
  ];
}

/** Pasos de 1/16 del pattern que se edita (el tope de `steps`). */
export function maxGenerateSteps(): number {
  const ui = useUi.getState();
  const p = project().groups[ui.groupIndex]?.patterns[editSlot(ui.groupIndex)];
  return Math.min(GRID_STEPS_MAX, p ? Math.round(p.lengthTicks / 24) : 16);
}

export function openGenerate(): void {
  const ui = useUi.getState();
  const s = project().groups[ui.groupIndex]?.sounds[ui.soundIndex];
  if (!s || s.engine.type === 'empty') return;
  const p = project().groups[ui.groupIndex]?.patterns[editSlot(ui.groupIndex)];
  const steps = p ? soundSteps(p, ui.soundIndex) : 16;
  ui.setGenerate(defaultGenerate(Math.min(steps, maxGenerateSteps()), ui.velocity));
}

export function toggleGenerate(): void {
  if (useUi.getState().generate) useUi.getState().setGenerate(null);
  else openGenerate();
}

export function setGenerateParam(id: string, value: number): void {
  const ui = useUi.getState();
  const g = ui.generate;
  if (!g) return;
  const next = { ...g, [id]: Math.round(value) } as GenerateParams;
  next.pulses = Math.min(next.pulses, next.steps);
  next.rotate = Math.min(next.rotate, Math.max(0, next.steps - 1));
  ui.setGenerate(next);
}

/** Preview: celdas (pasos de 1/16) con golpe en la fila generada. */
export function generatePreview(): Set<number> | null {
  const g = useUi.getState().generate;
  if (!g) return null;
  return new Set(generateEvents(g, 0, 60).map((e) => Math.round(e.tick / 24)));
}

/**
 * Mod ↵: reemplaza la fila del sonido por la generada y le fija el largo `steps` (un 5 en
 * 12 queda como fila de 12). Una sola entrada de undo. Devuelve false si no había sesión.
 */
export function applyGenerate(): boolean {
  const ui = useUi.getState();
  const g = ui.generate;
  if (!g) return false;
  const gi = ui.groupIndex;
  const si = ui.soundIndex;
  const sound = project().groups[gi]?.sounds[si];
  if (!sound || sound.engine.type === 'empty') return false;
  const evs = generateEvents(g, si, sound.rootNote);
  withPattern(gi, editSlot(gi), (p) => {
    p.events = p.events.filter((e) => e.sound !== si);
    for (const e of evs) p.events.push({ ...e, id: newId() });
    const full = Math.round(p.lengthTicks / 24);
    p.soundLength[si] = g.steps >= full ? null : g.steps;
  });
  ui.setGenerate(null);
  return true;
}
