/**
 * Acciones del secuenciador sobre el proyecto. El slot que se edita es el que va a
 * sonar: el pedido (en cola) o, si no hay, el actual.
 */
import type { Draft } from 'immer';
import {
  CELLS_PER_PAGE,
  eventsAt,
  GRID_TICKS,
  removeSoundEvents,
  setNudge,
  setPatternLength,
  toggleStep,
  cellCount,
} from '../sequencer/ops';
import { TICKS_PER_BAR } from '../audio/scheduler/timing';
import { update, useProject } from './project';
import {
  createEvent,
  createPattern,
  MAX_PATTERN_BARS,
  PATTERN_SLOTS,
  type NoteEvent,
  type Pattern,
  CONDITIONS,
} from './projectModel';
import { useSettings } from './settings';
import { useTransport } from './transport';
import { useUi } from './ui';

export const project = () => useProject.getState().project;

/** Slot que se ve y se edita en un grupo (si el grupo está en silencio, el 1). */
export function editSlot(gi: number): number {
  return useTransport.getState().queued[gi] ?? project().currentPatterns[gi] ?? 0;
}

/** Si el grupo estaba en silencio, editar o grabar lo pone a tocar el slot editado. */
function ensurePlaying(gi: number, slot: number): void {
  if (project().currentPatterns[gi] === null && useTransport.getState().queued[gi] === undefined) {
    update((d) => void (d.currentPatterns[gi] = slot), { history: false });
  }
}

export function stepTicks(): number {
  return GRID_TICKS[useSettings.getState().grid];
}

/** Edita (y crea si hace falta) el pattern de un slot. */
export function withPattern(gi: number, slot: number, fn: (p: Draft<Pattern>) => void): void {
  update((d) => {
    const g = d.groups[gi];
    if (!g || slot < 0 || slot >= PATTERN_SLOTS) return;
    g.patterns[slot] ??= createPattern(`pattern ${slot + 1}`);
    fn(g.patterns[slot]!);
  });
}

export function toggleStepAt(gi: number, sound: number, cell: number): void {
  const s = project().groups[gi]?.sounds[sound];
  if (!s || s.engine.type === 'empty') return;
  const slot = editSlot(gi);
  withPattern(gi, slot, (p) =>
    toggleStep(p, sound, cell, stepTicks(), {
      velocity: useUi.getState().velocity,
      note: s.rootNote,
    }),
  );
  ensurePlaying(gi, slot);
}

/** Elige el pattern de un grupo (null = silencio): entra al final del compás si está sonando (D-018). */
export function selectPattern(gi: number, slot: number | null): void {
  const t = useTransport.getState();
  const s = slot === null ? null : Math.max(0, Math.min(PATTERN_SLOTS - 1, slot));
  if (t.playing) {
    t.setQueued(gi, s === project().currentPatterns[gi] ? undefined : s);
    return;
  }
  t.setQueued(gi, undefined);
  update((d) => void (d.currentPatterns[gi] = s), { history: false });
}

export function stepPattern(dir: 1 | -1): void {
  const gi = useUi.getState().groupIndex;
  selectPattern(gi, editSlot(gi) + dir);
  useUi.getState().showPatternSummary();
}

/** Lanza una escena: cada grupo pide su pattern (los que no tienen, quedan en silencio). */
export function launchScene(index: number): void {
  const scene = project().scenes[index];
  if (!scene) return;
  scene.patternByGroup.forEach((slot, gi) => selectPattern(gi, slot));
  useUi.getState().setScene(index);
}

export function clearPattern(gi: number, slot = editSlot(gi)): void {
  if (!project().groups[gi]?.patterns[slot]) return;
  withPattern(gi, slot, (p) => void (p.events = []));
}

export function eraseSound(gi: number, sound: number): void {
  if (!project().groups[gi]?.patterns[editSlot(gi)]) return;
  withPattern(gi, editSlot(gi), (p) => void removeSoundEvents(p, sound));
}

/** Copia el pattern al próximo slot libre y lo elige. */
export function duplicatePattern(gi: number): void {
  const from = editSlot(gi);
  const src = project().groups[gi]?.patterns[from];
  if (!src) return;
  const target = project().groups[gi]!.patterns.findIndex((p, i) => i > from && !p);
  if (target < 0) return;
  update((d) => {
    d.groups[gi]!.patterns[target] = {
      ...structuredClone(src),
      id: crypto.randomUUID(),
      name: `${src.name} copia`,
      events: src.events.map((e) => ({ ...e, id: crypto.randomUUID() })),
    };
  });
  selectPattern(gi, target);
}

let clipboard: { pattern?: Pattern; event?: NoteEvent } = {};

export function copyPattern(gi: number): void {
  const src = project().groups[gi]?.patterns[editSlot(gi)];
  if (src) clipboard = { pattern: structuredClone(src) };
}

export function pastePattern(gi: number): void {
  const src = clipboard.pattern;
  if (!src) return;
  const slot = editSlot(gi);
  update((d) => {
    d.groups[gi]!.patterns[slot] = {
      ...structuredClone(src),
      id: crypto.randomUUID(),
      events: src.events.map((e) => ({ ...e, id: crypto.randomUUID() })),
    };
  });
  ensurePlaying(gi, slot);
}

export function renamePattern(gi: number, slot: number, name: string): void {
  const n = name.trim();
  if (n) withPattern(gi, slot, (p) => void (p.name = n.slice(0, 24)));
}

export function setPatternBars(gi: number, bars: number): void {
  const b = Math.max(1, Math.min(MAX_PATTERN_BARS, Math.round(bars)));
  withPattern(gi, editSlot(gi), (p) => setPatternLength(p, b * TICKS_PER_BAR));
}

// ── Pasos seleccionados (propiedades) ────────────────────────────────────────

export type StepProp =
  'velocity' | 'probability' | 'ratchet' | 'nudge' | 'note' | 'length' | 'cond';

/** Eventos del paso seleccionado (sonido + celda) en el pattern que se edita. */
export function selectedStepEvents(): NoteEvent[] {
  const ui = useUi.getState();
  if (ui.selectedStep === null) return [];
  const p = project().groups[ui.groupIndex]?.patterns[editSlot(ui.groupIndex)];
  return p ? eventsAt(p, ui.soundIndex, ui.selectedStep, stepTicks()) : [];
}

export function setStepProp(prop: StepProp, value: number): void {
  const ui = useUi.getState();
  const cell = ui.selectedStep;
  if (cell === null) return;
  const step = stepTicks();
  withPattern(ui.groupIndex, editSlot(ui.groupIndex), (p) => {
    const cells = cellCount(p, step);
    for (const e of eventsAt(p, ui.soundIndex, cell, step)) {
      if (prop === 'nudge') setNudge(e, value, step, cells);
      else if (prop === 'length') e.lengthTicks = Math.max(1, Math.round(value * step));
      else if (prop === 'ratchet')
        e.ratchet = Math.max(1, Math.min(4, Math.round(value))) as 1 | 2 | 3 | 4;
      else if (prop === 'cond') e.cond = CONDITIONS[Math.round(value)] ?? 'always';
      else e[prop] = Math.round(value);
    }
  });
}

export function copyStep(): void {
  const e = selectedStepEvents()[0];
  if (e) clipboard = { ...clipboard, event: { ...e } };
}

export function pasteStep(): void {
  const src = clipboard.event;
  const ui = useUi.getState();
  if (!src || ui.selectedStep === null) return;
  const step = stepTicks();
  const cell = ui.selectedStep;
  withPattern(ui.groupIndex, editSlot(ui.groupIndex), (p) => {
    const cells = cellCount(p, step);
    for (const e of eventsAt(p, ui.soundIndex, cell, step)) p.events.splice(p.events.indexOf(e), 1);
    const offset = src.tick - Math.floor((src.tick + step / 2) / step) * step;
    p.events.push({
      ...src,
      id: crypto.randomUUID(),
      sound: ui.soundIndex,
      tick: (((cell * step + offset) % (cells * step)) + cells * step) % (cells * step),
    });
  });
}

/** Grabación en vivo: agrega un evento (la toma entera es un gesto de undo). */
export function addRecordedEvent(gi: number, slot: number, e: Omit<NoteEvent, 'id'>): NoteEvent {
  const ev = createEvent(e);
  withPattern(gi, slot, (p) => void p.events.push(ev));
  ensurePlaying(gi, slot);
  return ev;
}

export const PAGE_CELLS = CELLS_PER_PAGE;

/** Velocity de los eventos de una celda (drag vertical en la grilla). */
export function setCellVelocity(gi: number, sound: number, cell: number, velocity: number): void {
  const step = stepTicks();
  const v = Math.max(1, Math.min(127, Math.round(velocity)));
  withPattern(gi, editSlot(gi), (p) => {
    for (const e of eventsAt(p, sound, cell, step)) e.velocity = v;
  });
}

/** Largo de un evento recién grabado (modo KEYS: noteOff). */
export function setEventLength(gi: number, slot: number, id: string, lengthTicks: number): void {
  withPattern(gi, slot, (p) => {
    const e = p.events.find((x) => x.id === id);
    if (e) e.lengthTicks = Math.max(1, Math.min(p.lengthTicks, Math.round(lengthTicks)));
  });
}

// ── Piano roll ───────────────────────────────────────────────────────────────

export function addNote(
  gi: number,
  sound: number,
  tick: number,
  note: number,
  lengthTicks: number,
  velocity: number,
): string {
  const slot = editSlot(gi);
  const ev = createEvent({ sound, tick, note, lengthTicks, velocity });
  withPattern(gi, slot, (p) => void p.events.push(ev));
  ensurePlaying(gi, slot);
  return ev.id;
}

export function updateNote(
  gi: number,
  id: string,
  patch: Partial<Pick<NoteEvent, 'tick' | 'note' | 'lengthTicks' | 'velocity'>>,
): void {
  withPattern(gi, editSlot(gi), (p) => {
    const e = p.events.find((x) => x.id === id);
    if (!e) return;
    if (patch.tick !== undefined)
      e.tick = Math.max(0, Math.min(p.lengthTicks - 1, Math.round(patch.tick)));
    if (patch.note !== undefined) e.note = Math.max(0, Math.min(127, Math.round(patch.note)));
    if (patch.lengthTicks !== undefined)
      e.lengthTicks = Math.max(1, Math.min(p.lengthTicks, Math.round(patch.lengthTicks)));
    if (patch.velocity !== undefined)
      e.velocity = Math.max(1, Math.min(127, Math.round(patch.velocity)));
  });
}

export function deleteNote(gi: number, id: string): void {
  withPattern(gi, editSlot(gi), (p) => void (p.events = p.events.filter((e) => e.id !== id)));
}

/** Pasos de 1/16 del pattern (el tope del largo de una fila). */
const patternSteps = (p: Pattern) => Math.round(p.lengthTicks / GRID_TICKS['1/16']);

/**
 * ⇧↑/⇧↓ en STEP: largo propio del sonido de a 1 paso (polimetría). Volver al largo del
 * pattern lo deja en `null`. Entra en la próxima vuelta de la fila.
 */
export function nudgeSoundLength(gi: number, sound: number, dir: 1 | -1): void {
  const slot = editSlot(gi);
  withPattern(gi, slot, (p) => {
    const max = patternSteps(p);
    const cur = p.soundLength[sound] ?? max;
    const next = Math.max(1, Math.min(max, cur + dir));
    p.soundLength[sound] = next === max ? null : next;
  });
}

/** Largo de la fila de un sonido en pasos de 1/16 (el propio o el del pattern). */
export function soundSteps(p: Pattern, sound: number): number {
  return p.soundLength[sound] ?? patternSteps(p);
}
