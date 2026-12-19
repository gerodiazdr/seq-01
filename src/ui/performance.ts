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

type HeldNote = {
  group: number;
  sound: number;
  note: number;
  id: number;
  repeat: boolean;
  /** Evento grabado (para fijar su largo en el noteOff) y tick de inicio. */
  rec: { slot: number; eventId: string; tick: number } | null;
};

const heldKeys = new Map<number, HeldNote>();

function publishHeld(): void {
  useUi.getState().setHeldNotes([...heldKeys.values()].map((h) => h.note));
}

/** Nota del modo KEYS (índice 0–17 desde el C de la octava actual) apretada. */
export function keyNoteOn(index: number): void {
  const ui = useUi.getState();
  const rt = getRuntime();
  if (!rt || heldKeys.has(index)) return;
  ui.noteInteraction();
  const gi = ui.groupIndex;
  const si = ui.soundIndex;
  const note = (ui.octave + 2) * 12 + index;
  if (note < 0 || note > 127) return;
  if (ui.hold === 'repeat') {
    rt.noteRepeat.press(gi, si, ui.velocity, note);
    heldKeys.set(index, { group: gi, sound: si, note, id: 0, repeat: true, rec: null });
    return publishHeld();
  }
  const now = rt.ctx.currentTime;
  const id = rt.player.noteOn(gi, si, now, note, ui.velocity);
  if (id < 0) return;
  flashPad(si, ui.velocity);
  let rec: HeldNote['rec'] = null;
  const t = useTransport.getState();
  if (t.rec !== 'off' && t.playing) {
    const tick = rt.sequencer.tickAt(
      now - outputLatencyOf(rt.ctx),
      useProject.getState().project.swing,
    );
    const q = QUANTIZE_TICKS[useSettings.getState().inputQuantize];
    const r = rt.sequencer.record(gi, si, tick, ui.velocity, q, q ?? 24, note);
    if (r) rec = { slot: r.slot, eventId: r.id, tick };
  }
  heldKeys.set(index, { group: gi, sound: si, note, id, repeat: false, rec });
  publishHeld();
}

/** Nota del modo KEYS soltada: noteOff y, si se estaba grabando, el largo real. */
export function keyNoteOff(index: number): void {
  const rt = getRuntime();
  const h = heldKeys.get(index);
  if (!rt || !h) return;
  heldKeys.delete(index);
  publishHeld();
  if (h.repeat) return rt.noteRepeat.release(h.group, h.sound, h.note);
  const now = rt.ctx.currentTime;
  rt.player.noteOff(h.group, h.sound, now, h.id);
  if (h.rec) {
    const off = rt.sequencer.tickAt(
      now - outputLatencyOf(rt.ctx),
      useProject.getState().project.swing,
    );
    setEventLength(h.group, h.rec.slot, h.rec.eventId, off - h.rec.tick);
  }
}

/** Suelta todas las notas del modo KEYS (pérdida de foco, cambio de modo). */
export function releaseAllKeys(): void {
  for (const index of [...heldKeys.keys()]) keyNoteOff(index);
}
