/**
 * Secuenciador: escucha las ventanas del transporte y programa los eventos de los
 * patterns que suenan, con probabilidad y condiciones reproducibles, ratchets,
 * polimetría, cambio de pattern cuantizado y grabación en vivo.
 *
 * Polimetría (spec §3): cada fila (sonido) tiene su largo y su propio estado
 * `{anchor, len, loops}`. Un cambio de largo entra al terminar la vuelta de esa fila.
 * El contador de vueltas (para probabilidad y condiciones) arranca en 0 con play y se
 * mantiene en los cambios de pattern y de escena; Stop y ⇧Space lo reinician.
 */
import { passesCondition } from '../sequencer/conditions';
import { passesProbability } from '../sequencer/probability';
import { quantizeTick, wrapTick } from '../sequencer/ops';
import {
  computeGates,
  GROUP_COUNT,
  SOUNDS_PER_GROUP,
  type NoteEvent,
  type Pattern,
  type Project,
} from '../state/projectModel';
import type { Player } from './player';
import type { SceneSwitch } from './song';
import { BEATS_PER_BAR, PPQ, TICKS_PER_16TH, TICKS_PER_BAR, unswingTick } from './scheduler/timing';
import {
  ticksIn,
  type Transport,
  type TransportListener,
  type TransportWindow,
} from './scheduler/transport';
import type { VisualQueue } from './scheduler/visualQueue';

export type SequencerDeps = {
  getProject: () => Project;
  player: Player;
  visual: VisualQueue;
  transport: Transport;
  /** Pattern pedido por grupo (undefined = nada, null = silencio). */
  queued: (group: number) => number | null | undefined;
  /** Aplica el cambio: el grupo pasa a tocar `slot` (y se limpia su pedido). */
  switchTo: (group: number, slot: number | null) => void;
  launchMode: () => 'bar' | 'pattern';
  /** Grupo que se ve en la UI (para el playhead). */
  viewGroup: () => number;
  /** Agrega un evento grabado y devuelve su id. */
  addEvent: (group: number, slot: number, e: Omit<NoteEvent, 'id'>) => NoteEvent;
  /** Si la tecla de fill está mantenida (en el export, siempre false). */
  fill?: () => boolean;
};

/** Estado de una fila: dónde empezó su vuelta actual, cuánto dura y cuántas vueltas lleva. */
type Row = { anchor: number; len: number; loops: number };

/** Largo de la fila de un sonido: el suyo (en pasos de 1/16) o el del pattern. */
export function rowLength(pattern: Pattern | null, sound: number): number {
  if (!pattern) return TICKS_PER_BAR;
  const steps = pattern.soundLength?.[sound];
  return steps ? steps * TICKS_PER_16TH : pattern.lengthTicks;
}

export class Sequencer implements TransportListener {
  private readonly deps: SequencerDeps;
  /** Tick en que empezó el pattern actual de cada grupo (fase del loop). */
  private readonly starts = Array.from({ length: GROUP_COUNT }, () => 0);
  /** Eventos recién grabados que no tienen que volver a sonar en esta vuelta. */
  private readonly suppressed = new Set<string>();
  /** Cambio de escena en un tick exacto (modo song): gana sobre los pedidos cuantizados. */
  private pending: SceneSwitch | null = null;
  private readonly rows: Row[][] = Array.from({ length: GROUP_COUNT }, () =>
    Array.from({ length: SOUNDS_PER_GROUP }, () => ({ anchor: 0, len: TICKS_PER_BAR, loops: 0 })),
  );

  constructor(deps: SequencerDeps) {
    this.deps = deps;
  }

  setPending(sw: SceneSwitch | null): void {
    this.pending = sw;
  }

  onStart(_time: number, tick: number): void {
    const t = Math.max(0, tick);
    this.starts.fill(t);
    this.suppressed.clear();
    const p = this.deps.getProject();
    this.rows.forEach((rows, gi) => {
      const pattern = this.patternOf(p, gi);
      rows.forEach((r, s) => Object.assign(r, { anchor: t, len: rowLength(pattern, s), loops: 0 }));
    });
  }

  /**
   * Cambia el pattern de un grupo en `at`: las filas cuentan las vueltas que empezaron
   * en el pattern anterior y arrancan su vuelta de nuevo.
   */
  private switchGroup(gi: number, slot: number | null, at: number): void {
    const old = this.patternOf(this.deps.getProject(), gi);
    for (const r of this.rows[gi]!) {
      if (old && at > r.anchor) r.loops += Math.ceil((at - r.anchor) / r.len);
      r.anchor = at;
    }
    this.deps.switchTo(gi, slot);
    this.starts[gi] = at;
    const now = this.patternOf(this.deps.getProject(), gi);
    this.rows[gi]!.forEach((r, s) => (r.len = rowLength(now, s)));
  }

  onWindow(w: TransportWindow): void {
    const { deps } = this;
    if (w.fromTick < 1) this.pushCount(w);
    const project = deps.getProject();
    const gates = computeGates(project);
    const from0 = Math.max(0, w.fromTick);
    if (w.toTick <= from0) return;

    this.pushSteps(w, from0, project);

    const pend = this.pending;
    for (let gi = 0; gi < GROUP_COUNT; gi++) {
      let from = from0;
      let switched = false;
      while (from < w.toTick) {
        let end = w.toTick;
        if (pend && !switched && pend.tick < w.toTick) {
          if (pend.tick <= from) {
            this.switchGroup(gi, pend.slots[gi] ?? null, from);
            switched = true;
            continue;
          }
          end = pend.tick;
        }
        const q = pend && !switched && pend.tick < w.toTick ? undefined : deps.queued(gi);
        if (q !== undefined) {
          const b = this.boundary(gi, from, project);
          if (b <= from) {
            this.switchGroup(gi, q, from);
            continue;
          }
          end = Math.min(end, b);
        }
        this.scheduleGroup(
          gi,
          from,
          end,
          w,
          deps.getProject(),
          gates.groups[gi]! ? gates.sounds[gi]! : null,
        );
        from = end;
      }
    }
    if (pend && pend.tick < w.toTick && this.pending === pend) this.pending = null;
  }

  /** Próximo punto de cambio de pattern de un grupo, en o después de `tick`. */
  private boundary(gi: number, tick: number, p: Project): number {
    if (this.deps.launchMode() === 'pattern') {
      const len = this.patternOf(p, gi)?.lengthTicks ?? TICKS_PER_BAR;
      const start = this.starts[gi]!;
      return start + Math.ceil((tick - start) / len) * len;
    }
    return Math.ceil(tick / TICKS_PER_BAR) * TICKS_PER_BAR;
  }

  private patternOf(p: Project, gi: number): Pattern | null {
    const slot = p.currentPatterns[gi];
    return slot === null || slot === undefined ? null : (p.groups[gi]?.patterns[slot] ?? null);
  }

  private scheduleGroup(
    gi: number,
    from: number,
    to: number,
    w: TransportWindow,
    p: Project,
    soundGates: boolean[] | null,
  ): void {
    const pattern = this.patternOf(p, gi);
    if (!pattern) return;
    const bySound: NoteEvent[][] = Array.from({ length: SOUNDS_PER_GROUP }, () => []);
    for (const e of pattern.events) bySound[e.sound]?.push(e);
    const fill = this.deps.fill?.() ?? false;
    for (let s = 0; s < SOUNDS_PER_GROUP; s++) {
      // Las filas avanzan aunque estén muteadas: el mute no cambia el contador de vueltas.
      const row = this.rows[gi]![s]!;
      const desired = rowLength(pattern, s);
      let a = from;
      while (a < to) {
        let b = to;
        if (desired !== row.len) {
          // El largo nuevo entra al terminar la vuelta actual de la fila.
          const next = row.anchor + Math.ceil((a - row.anchor) / row.len) * row.len;
          if (next <= a) {
            row.loops += Math.round((a - row.anchor) / row.len);
            row.anchor = a;
            row.len = desired;
            continue;
          }
          if (next < to) b = next;
        }
        if (soundGates?.[s] && bySound[s]!.length)
          this.scheduleRow(gi, bySound[s]!, row, a, b, w, pattern.id, fill);
        a = b;
      }
    }
  }

  private scheduleRow(
    gi: number,
    events: readonly NoteEvent[],
    row: Row,
    from: number,
    to: number,
    w: TransportWindow,
    patternId: string,
    fill: boolean,
  ): void {
    const k0 = Math.floor((from - row.anchor) / row.len);
    // Sin épsilon: una ventana que termina apenas pasado el borde del loop tiene que
    // incluir el evento del borde (el `t >= to` de abajo descarta el de la vuelta siguiente).
    const k1 = Math.floor((to - row.anchor) / row.len);
    for (let k = k0; k <= k1; k++) {
      const base = row.anchor + k * row.len;
      const loop = row.loops + k;
      for (const e of events) {
        if (e.tick >= row.len) continue; // fuera del largo de la fila
        const t = base + e.tick;
        if (t < from || t >= to) continue;
        if (this.suppressed.delete(`${e.id}@${t}`)) continue;
        if (!passesCondition(e.cond ?? 'always', loop, fill)) continue;
        if (!passesProbability(patternId, loop, e.id, e.probability)) continue;
        const sub = e.lengthTicks / e.ratchet;
        for (let r = 0; r < e.ratchet; r++) {
          const on = t + r * sub;
          const time = w.timeOf(on);
          const id = this.deps.player.noteOn(gi, e.sound, time, e.note, e.velocity);
          if (id < 0) continue;
          if (id > 0) this.deps.player.noteOff(gi, e.sound, w.timeOf(on + sub), id);
          this.deps.visual.push({ time, kind: 'pad', ref: e.sound, group: gi, value: e.velocity });
        }
      }
    }
  }

  /**
   * Semicorcheas para el playhead del grupo visible: la posición dentro de su pattern y
   * la de cada fila (para las filas con largo propio).
   */
  private pushSteps(w: TransportWindow, from: number, p: Project): void {
    const gi = this.deps.viewGroup();
    const len = this.patternOf(p, gi)?.lengthTicks ?? TICKS_PER_BAR;
    const start = this.starts[gi]!;
    const rows = this.rows[gi]!;
    for (const t of ticksIn(from, w.toTick, TICKS_PER_16TH)) {
      this.deps.visual.push({
        time: w.timeOf(t),
        kind: 'step',
        ref: wrapTick(t - start, len),
        group: gi,
        phases: rows.map((r) => wrapTick(t - r.anchor, r.len)),
      });
    }
  }

  /** Tiempos del count-in (negativos) y, en el 0, el arranque de la grabación. */
  private pushCount(w: TransportWindow): void {
    for (const t of ticksIn(w.fromTick, Math.min(w.toTick, 1), PPQ)) {
      const time = w.timeOf(t);
      if (t === 0) this.deps.visual.push({ time, kind: 'recStart', ref: 0 });
      else if (t < 0)
        this.deps.visual.push({ time, kind: 'count', ref: BEATS_PER_BAR + t / PPQ + 1 });
    }
  }

  /** Slot donde se graba: el que suena (o el 1 si el grupo estaba en silencio). */
  private slotOf(p: Project, gi: number): number {
    return p.currentPatterns[gi] ?? 0;
  }

  /** Posición (tick absoluto sin swing) que sonaba en `audibleTime`. */
  tickAt(audibleTime: number, swing: number): number {
    return unswingTick(this.deps.transport.tempo.tickAt(audibleTime), swing);
  }

  /**
   * Graba un golpe en el pattern que suena. `tick` es el tick absoluto del golpe
   * (ya compensada la latencia, punto de falla 26); se cuantiza según `quantize`.
   */
  record(
    gi: number,
    sound: number,
    tick: number,
    velocity: number,
    quantize: number | null,
    lengthTicks = TICKS_PER_16TH,
    note = 60,
  ): { id: string; slot: number } | null {
    const p = this.deps.getProject();
    const slot = this.slotOf(p, gi);
    // La posición se toma en la vuelta de la fila (con largo propio, su largo).
    const row = this.rows[gi]![sound]!;
    const len = row.len;
    const start = row.anchor;
    if (tick < -(quantize ?? TICKS_PER_16TH) / 2) return null;
    const raw = Math.max(0, tick) - start;
    const pos = quantizeTick(raw, quantize, len);
    const ev = this.deps.addEvent(gi, slot, {
      sound,
      tick: pos,
      lengthTicks: quantize ?? lengthTicks,
      note,
      cond: 'always',
      velocity,
      probability: 100,
      ratchet: 1,
    });
    // Si la posición cuantizada cae más adelante y todavía no se programó, no la repito.
    const loop = Math.floor(raw / len);
    let abs = start + loop * len + pos;
    if (abs < tick - len / 2) abs += len;
    if (abs > tick) this.suppressed.add(`${ev.id}@${abs}`);
    return { id: ev.id, slot };
  }

  /** Igual que `record` pero en un tick exacto de grilla (note repeat). */
  recordAt(
    gi: number,
    sound: number,
    tick: number,
    velocity: number,
    lengthTicks: number,
    note = 60,
  ): void {
    const p = this.deps.getProject();
    const row = this.rows[gi]![sound]!;
    const pos = wrapTick(tick - row.anchor, row.len);
    this.deps.addEvent(gi, this.slotOf(p, gi), {
      sound,
      tick: pos,
      lengthTicks,
      note,
      cond: 'always',
      velocity,
      probability: 100,
      ratchet: 1,
    });
  }
}
