/**
 * Secuenciador: escucha las ventanas del transporte y programa los eventos de los
 * patterns que suenan, con probabilidad reproducible, ratchets, cambio de pattern
 * cuantizado y grabación en vivo.
 */
import { passesProbability } from '../sequencer/probability';
import { quantizeTick, wrapTick } from '../sequencer/ops';
import {
  computeGates,
  GROUP_COUNT,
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
};

export class Sequencer implements TransportListener {
  private readonly deps: SequencerDeps;
  /** Tick en que empezó el pattern actual de cada grupo (fase del loop). */
  private readonly starts = Array.from({ length: GROUP_COUNT }, () => 0);
  /** Eventos recién grabados que no tienen que volver a sonar en esta vuelta. */
  private readonly suppressed = new Set<string>();
  /** Cambio de escena en un tick exacto (modo song): gana sobre los pedidos cuantizados. */
  private pending: SceneSwitch | null = null;

  constructor(deps: SequencerDeps) {
    this.deps = deps;
  }

  setPending(sw: SceneSwitch | null): void {
    this.pending = sw;
  }

  onStart(_time: number, tick: number): void {
    this.starts.fill(Math.max(0, tick));
    this.suppressed.clear();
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
            deps.switchTo(gi, pend.slots[gi] ?? null);
            this.starts[gi] = from;
            switched = true;
            continue;
          }
          end = pend.tick;
        }
        const q = pend && !switched && pend.tick < w.toTick ? undefined : deps.queued(gi);
        if (q !== undefined) {
          const b = this.boundary(gi, from, project);
          if (b <= from) {
            deps.switchTo(gi, q);
            this.starts[gi] = from;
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
    if (!pattern || pattern.events.length === 0 || !soundGates) return;
    const len = pattern.lengthTicks;
    const start = this.starts[gi]!;
    const k0 = Math.floor((from - start) / len);
    // Sin épsilon: una ventana que termina apenas pasado el borde del loop tiene que
    // incluir el evento del borde (el `t >= to` de abajo descarta el de la vuelta siguiente).
    const k1 = Math.floor((to - start) / len);
    for (let k = k0; k <= k1; k++) {
      const base = start + k * len;
      for (const e of pattern.events) {
        const t = base + e.tick;
        if (t < from || t >= to) continue;
        if (this.suppressed.delete(`${e.id}@${t}`)) continue;
        if (!soundGates[e.sound]) continue;
        if (!passesProbability(pattern.id, k, e.id, e.probability)) continue;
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

  /** Semicorcheas para el playhead del grupo visible (posición dentro de su pattern). */
  private pushSteps(w: TransportWindow, from: number, p: Project): void {
    const gi = this.deps.viewGroup();
    const len = this.patternOf(p, gi)?.lengthTicks ?? TICKS_PER_BAR;
    const start = this.starts[gi]!;
    for (const t of ticksIn(from, w.toTick, TICKS_PER_16TH)) {
      this.deps.visual.push({
        time: w.timeOf(t),
        kind: 'step',
        ref: wrapTick(t - start, len),
        group: gi,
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
    const pattern = this.patternOf(p, gi);
    const len = pattern?.lengthTicks ?? TICKS_PER_BAR;
    const start = this.starts[gi]!;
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
    const pattern = this.patternOf(p, gi);
    const len = pattern?.lengthTicks ?? TICKS_PER_BAR;
    const pos = wrapTick(tick - this.starts[gi]!, len);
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
