/**
 * Arpegiador del modo KEYS (spec §8.2): arpegia las notas mantenidas al `rate` elegido,
 * alineado a la grilla del transporte. Con el transporte parado usa uno propio al tempo
 * (como el note repeat). `latch` mantiene las notas al soltar: la próxima tecla, con
 * todas sueltas, arranca un acorde nuevo. Con REC, cada nota se graba por separado.
 */
import type { ArpMode } from '../state/projectModel';
import type { Player } from './player';
import {
  ticksIn,
  Transport,
  type TransportListener,
  type TransportWindow,
} from './scheduler/transport';
import type { VisualQueue } from './scheduler/visualQueue';

export type ArpSettings = {
  mode: ArpMode;
  rateTicks: number;
  octaves: number;
  /** Largo de cada nota, % del paso. */
  gate: number;
  latch: boolean;
};

export type ArpDeps = {
  player: Player;
  visual?: VisualQueue;
  main: Transport;
  now: () => number;
  bpm: () => number;
  settings: () => ArpSettings;
  record?: (
    group: number,
    sound: number,
    tick: number,
    velocity: number,
    lengthTicks: number,
    note: number,
  ) => void;
  onFreeRunning?: (running: boolean) => void;
  /** Azar del modo random (inyectable en los tests). */
  random?: () => number;
};

/** Secuencia de notas para un modo (sin random, que elige paso a paso). */
export function arpSequence(notes: readonly number[], mode: ArpMode, octaves: number): number[] {
  if (!notes.length) return [];
  const base = mode === 'asPlayed' ? [...notes] : [...notes].sort((a, b) => a - b);
  const up: number[] = [];
  for (let o = 0; o < Math.max(1, octaves); o++) for (const n of base) up.push(n + 12 * o);
  const valid = up.filter((n) => n >= 0 && n <= 127);
  if (mode === 'down') return valid.reverse();
  if (mode === 'upDown')
    return valid.length > 2 ? [...valid, ...valid.slice(1, -1).reverse()] : valid;
  return valid;
}

export class Arpeggiator implements TransportListener {
  private readonly deps: ArpDeps;
  private readonly free: Transport;
  /** Notas del acorde (en el orden en que se tocaron). */
  private notes: number[] = [];
  /** Notas físicamente mantenidas. */
  private readonly physical = new Set<number>();
  private group = 0;
  private sound = 0;
  private velocity = 100;
  private step = 0;

  constructor(deps: ArpDeps) {
    this.deps = deps;
    this.free = new Transport(deps.now, { bpm: deps.bpm() });
    this.free.addListener({ onWindow: (w) => this.fire(w, false) });
  }

  get active(): boolean {
    return this.notes.length > 0;
  }

  /** Notas que suenan ahora (para el teclado en pantalla). */
  get held(): readonly number[] {
    return this.notes;
  }

  pump(): void {
    if (this.free.isPlaying) {
      this.free.setBpm(this.deps.bpm());
      this.free.pump();
    }
  }

  press(group: number, sound: number, note: number, velocity: number): void {
    // Con latch y todo suelto, una tecla nueva arranca otro acorde.
    if (this.deps.settings().latch && this.physical.size === 0) {
      this.notes = [];
      this.step = 0;
    }
    if (group !== this.group || sound !== this.sound) {
      this.notes = [];
      this.step = 0;
    }
    this.group = group;
    this.sound = sound;
    this.velocity = velocity;
    this.physical.add(note);
    if (!this.notes.includes(note)) this.notes.push(note);
    if (!this.deps.main.isPlaying && !this.free.isPlaying) {
      this.free.setBpm(this.deps.bpm());
      this.free.start(0);
      this.deps.onFreeRunning?.(true);
    }
  }

  release(note: number): void {
    this.physical.delete(note);
    if (!this.deps.settings().latch) this.notes = this.notes.filter((n) => n !== note);
    if (this.notes.length === 0) this.stop();
  }

  /** Cambio de pestaña, foco o de modo: se frena aunque esté en latch (punto de falla 16). */
  releaseAll(): void {
    this.physical.clear();
    this.notes = [];
    this.stop();
  }

  onStart(): void {
    if (this.free.isPlaying) {
      this.free.stop();
      this.deps.onFreeRunning?.(false);
    }
  }

  onWindow(w: TransportWindow): void {
    this.fire(w, true);
  }

  private stop(): void {
    this.step = 0;
    if (!this.free.isPlaying) return;
    this.free.stop();
    this.deps.onFreeRunning?.(false);
  }

  private fire(w: TransportWindow, recordable: boolean): void {
    const s = this.deps.settings();
    // Apagar el latch con todo suelto corta el acorde que quedaba.
    if (!s.latch && this.physical.size === 0 && this.notes.length) this.notes = [];
    if (!this.notes.length || s.mode === 'off') return;
    const rate = Math.max(1, s.rateTicks);
    const gate = Math.max(1, rate * (Math.min(100, Math.max(5, s.gate)) / 100));
    for (const t of ticksIn(Math.max(0, w.fromTick), w.toTick, rate)) {
      const seq = arpSequence(this.notes, s.mode, s.octaves);
      if (!seq.length) return;
      const note =
        s.mode === 'random'
          ? seq[Math.floor((this.deps.random ?? Math.random)() * seq.length)]!
          : seq[this.step % seq.length]!;
      this.step++;
      const time = w.timeOf(t);
      const id = this.deps.player.noteOn(this.group, this.sound, time, note, this.velocity);
      if (id < 0) continue;
      if (id > 0) this.deps.player.noteOff(this.group, this.sound, w.timeOf(t + gate), id);
      this.deps.visual?.push({
        time,
        kind: 'pad',
        ref: this.sound,
        group: this.group,
        value: this.velocity,
      });
      if (recordable)
        this.deps.record?.(this.group, this.sound, t, this.velocity, Math.round(gate), note);
    }
  }
}
