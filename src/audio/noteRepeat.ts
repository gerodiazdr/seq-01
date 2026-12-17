/**
 * Note repeat: mientras se mantiene un pad (con N), se repite alineado a la grilla
 * del transporte. Con el transporte parado usa un transporte propio al tempo.
 */
import type { Player } from './player';
import {
  ticksIn,
  Transport,
  type TransportListener,
  type TransportWindow,
} from './scheduler/transport';
import type { VisualQueue } from './scheduler/visualQueue';

type Held = { group: number; sound: number; velocity: number; note: number };

export type NoteRepeatDeps = {
  player: Player;
  visual: VisualQueue;
  main: Transport;
  now: () => number;
  rateTicks: () => number;
  bpm: () => number;
  /** Graba un golpe repetido en un tick exacto (solo si REC está activo). */
  record: (
    group: number,
    sound: number,
    tick: number,
    velocity: number,
    lengthTicks: number,
    note: number,
  ) => void;
  /** Avisa si el reloj tiene que seguir corriendo para el transporte propio. */
  onFreeRunning: (running: boolean) => void;
};

export class NoteRepeat implements TransportListener {
  private readonly deps: NoteRepeatDeps;
  private readonly held = new Map<string, Held>();
  private readonly free: Transport;

  constructor(deps: NoteRepeatDeps) {
    this.deps = deps;
    this.free = new Transport(deps.now, { bpm: deps.bpm() });
    this.free.addListener({ onWindow: (w) => this.fire(w, false) });
  }

  get active(): boolean {
    return this.held.size > 0;
  }

  /** El transporte propio (lo bombea el mismo reloj que el principal). */
  pump(): void {
    if (this.free.isPlaying) {
      this.free.setBpm(this.deps.bpm());
      this.free.pump();
    }
  }

  press(group: number, sound: number, velocity: number, note: number): void {
    this.held.set(`${group}:${sound}:${note}`, { group, sound, velocity, note });
    if (!this.deps.main.isPlaying && !this.free.isPlaying) {
      this.free.setBpm(this.deps.bpm());
      this.free.start(0);
      this.deps.onFreeRunning(true);
    }
  }

  release(group: number, sound: number, note: number): void {
    this.held.delete(`${group}:${sound}:${note}`);
    if (this.held.size === 0) this.stopFree();
  }

  releaseAll(): void {
    this.held.clear();
    this.stopFree();
  }

  onStart(): void {
    this.stopFree();
  }

  onWindow(w: TransportWindow): void {
    this.fire(w, true);
  }

  private stopFree(): void {
    if (!this.free.isPlaying) return;
    this.free.stop();
    this.deps.onFreeRunning(false);
  }

  private fire(w: TransportWindow, recordable: boolean): void {
    if (this.held.size === 0) return;
    const rate = this.deps.rateTicks();
    for (const t of ticksIn(Math.max(0, w.fromTick), w.toTick, rate)) {
      const time = w.timeOf(t);
      for (const h of this.held.values()) {
        const id = this.deps.player.noteOn(h.group, h.sound, time, h.note, h.velocity);
        if (id < 0) continue;
        if (id > 0) this.deps.player.noteOff(h.group, h.sound, w.timeOf(t + rate * 0.9), id);
        this.deps.visual.push({
          time,
          kind: 'pad',
          ref: h.sound,
          group: h.group,
          value: h.velocity,
        });
        if (recordable) this.deps.record(h.group, h.sound, t, h.velocity, rate, h.note);
      }
    }
  }
}
