/**
 * Infraestructura de voces compartida por los sintes (FM4 y SUBTRACT): hasta 8 voces,
 * robo de voz sin clicks, modo mono con prioridad a la última nota y legato.
 */
export const MAX_VOICES = 8;

export abstract class VoiceBase {
  note = 60;
  id = -1;
  velocity = 100;
  gate = false;
  age = 0;
  /** Altura actual en semitonos (con glide) y la buscada. */
  pitch = 60;
  target = 60;
  /** Muestras desde el último noteOn. */
  t = 0;

  abstract get active(): boolean;

  get releasing(): boolean {
    return !this.gate;
  }
}

export abstract class PolySynth<V extends VoiceBase> {
  protected abstract readonly voices: V[];
  private age = 0;
  protected lastPitch = 60;
  private readonly monoStack: { id: number; note: number; velocity: number }[] = [];

  /** Cantidad de voces permitidas (1 = mono). */
  protected abstract voiceLimit(): number;
  /** Glide en ms. */
  protected abstract glideMs(): number;
  /** En mono, ¿el glide se aplica solo a notas ligadas (slide)? */
  protected glideOnlyLegato(): boolean {
    return false;
  }
  /** Dispara las envolventes; `fresh` = la voz estaba libre (se pueden resetear fases y filtros). */
  protected abstract onStart(v: V, fresh: boolean): void;
  protected abstract onRelease(v: V): void;
  protected abstract onKill(v: V): void;

  get activeVoices(): number {
    let n = 0;
    for (const v of this.voices) if (v.active) n++;
    return n;
  }

  noteOn(note: number, velocity: number, id: number): void {
    const limit = this.voiceLimit();
    if (limit <= 1) return this.monoOn(note, velocity, id);
    let voice: V | null = null;
    for (let i = 0; i < limit; i++) if (!this.voices[i]!.active) voice = voice ?? this.voices[i]!;
    voice ??= this.steal(limit);
    this.start(voice, note, velocity, id, !voice.active, this.glideMs() > 2);
  }

  noteOff(id: number): void {
    if (this.voiceLimit() <= 1) return this.monoOff(id);
    for (const v of this.voices) if (v.id === id && v.gate) this.release(v);
  }

  allNotesOff(): void {
    this.monoStack.length = 0;
    for (const v of this.voices) if (v.gate) this.release(v);
  }

  kill(): void {
    this.monoStack.length = 0;
    for (const v of this.voices) {
      v.gate = false;
      this.onKill(v);
    }
  }

  private steal(limit: number): V {
    let best: V | null = null;
    for (let i = 0; i < limit; i++) {
      const v = this.voices[i]!;
      // Primero la liberada más vieja; si no hay, la más vieja. Sigue su fase: sin clicks.
      if (
        !best ||
        (v.releasing && !best.releasing) ||
        (v.releasing === best.releasing && v.age < best.age)
      )
        best = v;
    }
    return best!;
  }

  private start(
    v: V,
    note: number,
    velocity: number,
    id: number,
    fresh: boolean,
    glide: boolean,
  ): void {
    v.note = note;
    v.target = note;
    v.pitch = glide ? this.lastPitch : note;
    v.id = id;
    v.velocity = velocity;
    v.gate = true;
    v.age = ++this.age;
    v.t = 0;
    this.onStart(v, fresh);
    this.lastPitch = note;
  }

  private release(v: V): void {
    v.gate = false;
    this.onRelease(v);
  }

  private monoOn(note: number, velocity: number, id: number): void {
    const v = this.voices[0]!;
    this.monoStack.push({ id, note, velocity });
    if (v.gate) {
      // Legato (slide): cambia la altura con glide, sin redisparar las envolventes.
      v.target = note;
      v.id = id;
      if (this.glideMs() <= 2) v.pitch = note;
      this.lastPitch = note;
      return;
    }
    this.start(v, note, velocity, id, !v.active, this.glideMs() > 2 && !this.glideOnlyLegato());
  }

  private monoOff(id: number): void {
    const i = this.monoStack.findIndex((n) => n.id === id);
    if (i < 0) return;
    this.monoStack.splice(i, 1);
    const v = this.voices[0]!;
    if (v.id !== id) return;
    const prev = this.monoStack[this.monoStack.length - 1];
    if (prev) {
      v.target = prev.note;
      v.id = prev.id;
      if (this.glideMs() <= 2) v.pitch = prev.note;
    } else this.release(v);
  }
}
