/**
 * Registro de voces activas por sonido: cortes por choke group y retrigger mono.
 * Los sonidos de drums son monofónicos (D-038): un golpe nuevo corta el anterior.
 */
export type VoiceLike = {
  readonly time: number;
  readonly end: number;
  choke: (at: number) => void;
  onDone: (() => void) | null;
};

type Entry = { group: number; sound: number; chokeGroup: number | null; voice: VoiceLike };

export class VoiceManager {
  private readonly entries = new Set<Entry>();

  get size(): number {
    return this.entries.size;
  }

  /**
   * Antes de un golpe en `time`: corta las voces del mismo sonido y las del mismo
   * choke group (dentro del grupo) que estén sonando en ese momento.
   */
  prepare(
    group: number,
    sound: number,
    chokeGroup: number | null,
    time: number,
    monoSelf = true,
  ): void {
    for (const e of this.entries) {
      if (e.group !== group) continue;
      if (e.voice.time > time || e.voice.end <= time) continue;
      if ((monoSelf && e.sound === sound) || (chokeGroup !== null && e.chokeGroup === chokeGroup))
        e.voice.choke(time);
    }
  }

  add(group: number, sound: number, chokeGroup: number | null, voice: VoiceLike): void {
    const e: Entry = { group, sound, chokeGroup, voice };
    this.entries.add(e);
    voice.onDone = () => this.entries.delete(e);
  }

  /** Corta lo que todavía no empezó (stop del transporte). */
  cancelAfter(time: number): void {
    for (const e of this.entries) if (e.voice.time > time) e.voice.choke(time);
  }

  /** Corta todo desde `time`. */
  stopAll(time: number): void {
    for (const e of this.entries) e.voice.choke(time);
  }
}
