/**
 * Tocar pads: el golpe en vivo suena en `ctx.currentTime` (sin scheduler) y el flash
 * sale enseguida. Lo usan el mouse y el teclado. Con REC, el golpe se graba.
 */
import { outputLatencyOf } from '../audio/clock';
import { getRuntime } from '../audio/runtime';
import { toggleSoundMute, toggleSoundSolo, useProject } from '../state/project';
import { eraseSound, setEventLength } from '../state/sequencerActions';
import { QUANTIZE_TICKS, useSettings } from '../state/settings';
import { useTransport } from '../state/transport';
import { useUi } from '../state/ui';
import { flashPad } from './padFlash';
import { keyNotes } from '../sequencer/scales';

/** Notas de sintes sostenidas por un pad apretado (se sueltan al levantar). */
const heldPadNotes = new Map<number, { group: number; sound: number; id: number }>();

/** Modo 16 velocidades: el pad 1 toca con velocity 8 y el 16 con 127. */
export function velocityForPad(index: number): number {
  return Math.round(8 + (Math.max(0, Math.min(15, index)) * (127 - 8)) / 15);
}

/** Qué sonido toca un pad y con qué velocity (en el modo 16 velocidades, el elegido). */
function padTarget(index: number): { sound: number; velocity: number } {
  const ui = useUi.getState();
  return ui.velocityPads
    ? { sound: ui.soundIndex, velocity: velocityForPad(index) }
    : { sound: index, velocity: ui.velocity };
}

export function hitPad(pad: number): boolean {
  const ui = useUi.getState();
  const rt = getRuntime();
  ui.noteInteraction();
  if (!rt) return false;
  const { sound: index, velocity } = padTarget(pad);
  const now = rt.ctx.currentTime;
  const sound = useProject.getState().project.groups[ui.groupIndex]?.sounds[index];
  const id = rt.player.noteOn(ui.groupIndex, index, now, sound?.rootNote ?? 60, velocity);
  if (id < 0) return false;
  if (id > 0) {
    const prev = heldPadNotes.get(pad);
    if (prev) rt.player.noteOff(prev.group, prev.sound, now, prev.id);
    heldPadNotes.set(pad, { group: ui.groupIndex, sound: index, id });
  }
  flashPad(pad, velocity);
  const t = useTransport.getState();
  if (t.rec !== 'off' && t.playing) {
    // Lo que se escucha ahora sonó hace `latencia`: el golpe va ahí (punto de falla 26).
    const tick = rt.sequencer.tickAt(
      now - outputLatencyOf(rt.ctx),
      useProject.getState().project.swing,
    );
    rt.sequencer.record(
      ui.groupIndex,
      index,
      tick,
      velocity,
      QUANTIZE_TICKS[useSettings.getState().inputQuantize],
    );
  }
  return true;
}

/**
 * Pad apretado (mouse o tecla). Con M, B o ⌫ mantenidas cambia mute, solo o borra
 * sus eventos; con N lo repite mientras se mantenga.
 */
export function pressPad(index: number, opts: { trigger: boolean; select: boolean }): void {
  const ui = useUi.getState();
  if (ui.velocityPads) {
    if (opts.trigger) hitPad(index);
    return;
  }
  if (ui.hold === 'mute') return toggleSoundMute(ui.groupIndex, index);
  if (ui.hold === 'solo') return toggleSoundSolo(ui.groupIndex, index);
  if (ui.hold === 'erase') return eraseSound(ui.groupIndex, index);
  if (ui.hold === 'repeat' && opts.trigger) {
    ui.noteInteraction();
    const root = useProject.getState().project.groups[ui.groupIndex]?.sounds[index]?.rootNote ?? 60;
    return getRuntime()?.noteRepeat.press(ui.groupIndex, index, ui.velocity, root);
  }
  if (opts.trigger) hitPad(index);
  if (opts.select) ui.selectSound(index);
}

/** Pad soltado: corta su note repeat y la nota sostenida (sintes). */
export function releasePad(index: number): void {
  const rt = getRuntime();
  if (!rt) return;
  const gi = useUi.getState().groupIndex;
  if (!useUi.getState().velocityPads)
    rt.noteRepeat.release(
      gi,
      index,
      useProject.getState().project.groups[gi]?.sounds[index]?.rootNote ?? 60,
    );
  const held = heldPadNotes.get(index);
  if (held) {
    heldPadNotes.delete(index);
    rt.player.noteOff(held.group, held.sound, rt.ctx.currentTime, held.id);
  }
}

/** Soltar N: se cortan todas las repeticiones. */
export function stopRepeats(): void {
  getRuntime()?.noteRepeat.releaseAll();
}

// ── Modo KEYS ────────────────────────────────────────────────────────────────

type HeldKey = {
  group: number;
  sound: number;
  /** Notas que tocó la tecla (con acordes, varias; punto de falla 16). */
  notes: number[];
  /** Id de voz de cada nota (0 = drum o sin voz). */
  ids: number[];
  via: 'direct' | 'repeat' | 'arp';
  /** Eventos grabados (para fijar su largo en el noteOff) y tick de inicio. */
  rec: { slot: number; eventId: string }[];
  recTick: number;
};

const heldKeys = new Map<number, HeldKey>();

function publishHeld(): void {
  const direct = [...heldKeys.values()].flatMap((h) => h.notes);
  const arp = getRuntime()?.arp.held ?? [];
  useUi.getState().setHeldNotes([...new Set([...direct, ...arp])]);
}

/** Tecla del modo KEYS (índice 0–17 de KEYS_NOTE_CODES) apretada. */
export function keyNoteOn(index: number): void {
  const ui = useUi.getState();
  const rt = getRuntime();
  if (!rt || heldKeys.has(index)) return;
  const project = useProject.getState().project;
  // Con escala, la fila de arriba está apagada; con acorde, una tecla toca varias notas.
  const notes = keyNotes(index, ui.octave, project.keys);
  if (!notes?.length) return;
  ui.noteInteraction();
  const gi = ui.groupIndex;
  const si = ui.soundIndex;
  const base = { group: gi, sound: si, notes, ids: [] as number[], rec: [], recTick: 0 };
  if (ui.hold === 'repeat') {
    for (const n of notes) rt.noteRepeat.press(gi, si, ui.velocity, n);
    heldKeys.set(index, { ...base, via: 'repeat' });
    return publishHeld();
  }
  if (project.keys.arp.mode !== 'off') {
    for (const n of notes) rt.arp.press(gi, si, n, ui.velocity);
    heldKeys.set(index, { ...base, via: 'arp' });
    return publishHeld();
  }
  const now = rt.ctx.currentTime;
  const t = useTransport.getState();
  const recording = t.rec !== 'off' && t.playing;
  const tick = recording ? rt.sequencer.tickAt(now - outputLatencyOf(rt.ctx), project.swing) : 0;
  const q = QUANTIZE_TICKS[useSettings.getState().inputQuantize];
  const held: HeldKey = { ...base, via: 'direct', recTick: tick };
  for (const n of notes) {
    const id = rt.player.noteOn(gi, si, now, n, ui.velocity);
    held.ids.push(Math.max(0, id));
    if (id < 0) continue;
    if (recording) {
      const r = rt.sequencer.record(gi, si, tick, ui.velocity, q, q ?? 24, n);
      if (r) held.rec.push({ slot: r.slot, eventId: r.id });
    }
  }
  flashPad(si, ui.velocity);
  heldKeys.set(index, held);
  publishHeld();
}

/** Tecla del modo KEYS soltada: noteOff de sus notas y, si se grababa, su largo real. */
export function keyNoteOff(index: number): void {
  const rt = getRuntime();
  const h = heldKeys.get(index);
  if (!rt || !h) return;
  heldKeys.delete(index);
  if (h.via === 'repeat') {
    for (const n of h.notes) rt.noteRepeat.release(h.group, h.sound, n);
  } else if (h.via === 'arp') {
    for (const n of h.notes) rt.arp.release(n);
  } else {
    const now = rt.ctx.currentTime;
    h.ids.forEach((id) => rt.player.noteOff(h.group, h.sound, now, id));
    if (h.rec.length) {
      const off = rt.sequencer.tickAt(
        now - outputLatencyOf(rt.ctx),
        useProject.getState().project.swing,
      );
      for (const r of h.rec) setEventLength(h.group, r.slot, r.eventId, off - h.recTick);
    }
  }
  publishHeld();
}

/** Suelta todas las notas del modo KEYS y frena el arpegiador (foco, pestaña, modo). */
export function releaseAllKeys(): void {
  for (const index of [...heldKeys.keys()]) keyNoteOff(index);
  getRuntime()?.arp.releaseAll();
  publishHeld();
}
