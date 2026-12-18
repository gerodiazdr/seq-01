/**
 * Modo song: recorre la lista de escenas y le pide al secuenciador el cambio de
 * patterns en el tick exacto en que termina cada entrada. Se usa igual en vivo y
 * en el export, así que la song suena igual en los dos.
 */
import { nextEntry, stepForEntry } from '../sequencer/song';
import type { Project } from '../state/projectModel';
import { TICKS_PER_BAR } from './scheduler/timing';
import type { TransportListener, TransportWindow } from './scheduler/transport';
import type { VisualQueue } from './scheduler/visualQueue';

export type SceneSwitch = { tick: number; slots: readonly (number | null)[] };

export type SongDeps = {
  getProject: () => Project;
  /** El secuenciador cambia todos los grupos a `slots` en `tick`. */
  setPending: (sw: SceneSwitch | null) => void;
  visual?: VisualQueue;
  /** Si el modo song está activo (en vivo se puede prender y apagar mientras suena). */
  enabled: () => boolean;
  /** Entrada con la que arranca (por defecto la primera). */
  startEntry?: () => number;
  /** Al terminar la última entrada: volver a empezar (en vivo) o parar (export). */
  loop?: boolean;
  onEnd?: () => void;
};

const nextBar = (tick: number) => Math.ceil(tick / TICKS_PER_BAR) * TICKS_PER_BAR;

export class SongConductor implements TransportListener {
  private readonly deps: SongDeps;
  private active = false;
  /** Entrada que suena (-1 = todavía ninguna). */
  private entry = -1;
  private entryStart = 0;
  private jump: number | null = null;
  private ended = false;

  constructor(deps: SongDeps) {
    this.deps = deps;
  }

  /** Salta a otra entrada en el próximo compás. */
  jumpTo(entry: number): void {
    this.jump = entry;
  }

  onStart(_time: number, tick: number): void {
    this.ended = false;
    this.jump = null;
    this.active = false;
    this.entry = -1;
    if (!this.deps.enabled()) {
      this.deps.setPending(null);
      return;
    }
    this.begin(this.deps.startEntry?.() ?? 0, Math.max(0, tick));
  }

  onStop(): void {
    this.active = false;
  }

  onWindow(w: TransportWindow): void {
    if (!this.deps.enabled()) {
      this.active = false;
      return;
    }
    const from = Math.max(0, w.fromTick);
    if (this.ended || w.toTick <= from) return;
    if (!this.active) {
      // Se prendió el modo song con el transporte andando: entra en el próximo compás.
      this.active = true;
      this.entry = -1;
      this.jump ??= this.deps.startEntry?.() ?? 0;
    }
    const p = this.deps.getProject();
    const step = this.entry >= 0 ? stepForEntry(p, this.entry) : undefined;
    let end: number;
    let next: number | null;
    if (this.jump !== null) {
      end = Math.min(
        step ? this.entryStart + step.repeats * step.loopTicks : Infinity,
        nextBar(from),
      );
      next = this.jump;
    } else if (step) {
      end = this.entryStart + step.repeats * step.loopTicks;
      const n = nextEntry(p, step.entry);
      next = n !== null && n <= step.entry && this.deps.loop === false ? null : n;
    } else {
      // La entrada que sonaba se borró: sigue con la próxima en el compás que viene.
      end = nextBar(from);
      next = nextEntry(p, this.entry);
    }
    if (step) this.pushLoops(w, step.scene, step.loopTicks, from, Math.min(end, w.toTick));
    if (end >= w.toTick) return;
    this.jump = null;
    if (next === null) {
      this.ended = true;
      this.deps.setPending(null);
      this.deps.onEnd?.();
      return;
    }
    this.begin(next, end, w);
  }

  private begin(entry: number, tick: number, w?: TransportWindow): void {
    const p = this.deps.getProject();
    const step = stepForEntry(p, entry);
    if (!step) {
      this.active = false;
      this.deps.setPending(null);
      return;
    }
    this.active = true;
    this.entry = entry;
    this.entryStart = tick;
    this.deps.setPending({ tick, slots: [...p.scenes[step.scene]!.patternByGroup] });
    // Al arrancar, la primera vuelta la avisa la primera ventana.
    if (w) this.pushLoops(w, step.scene, step.loopTicks, tick, w.toTick);
  }

  /** Un evento visual por cada vuelta de escena que empieza en [from, to). */
  private pushLoops(
    w: TransportWindow,
    scene: number,
    loopTicks: number,
    from: number,
    to: number,
  ): void {
    const v = this.deps.visual;
    if (!v) return;
    for (let k = Math.ceil((from - this.entryStart) / loopTicks); ; k++) {
      const t = this.entryStart + k * loopTicks;
      if (t >= to) break;
      v.push({ time: w.timeOf(t), kind: 'song', ref: this.entry, group: scene, value: k });
    }
  }
}
