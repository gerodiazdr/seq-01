/**
 * Dispara sonidos del proyecto: drums (voces nativas de un disparo, con choke y
 * retrigger) y sintes (un AudioWorkletNode por sonido, con noteOn/noteOff). Sirve
 * para golpes en vivo (`ctx.currentTime`) y para el secuenciador (tiempos programados).
 */
import { fm4Values } from './engines/fm4/params';
import { subtractValues } from './engines/subtract/params';
import { getDrumModel, resolveDrumParams } from './engines/drums';
import { VoiceBuilder } from './engines/drums/voice';
import { SynthNode, type SynthKind, type SynthLevels } from './engines/synth/node';
import type { Engine } from './engine';
import type { Mixer } from './mixer';
import { VoiceManager } from './voices';
import type { Project, Sound } from '../state/projectModel';

/** Resultado de un noteOn: −1 no sonó, 0 sonó sin necesitar noteOff (drum), > 0 id de la nota. */
export type NoteId = number;

export type Player = {
  noteOn: (group: number, sound: number, time: number, note: number, velocity: number) => NoteId;
  noteOff: (group: number, sound: number, time: number, id: NoteId) => void;
  /** Golpe completo: nota raíz y, en los sintes, noteOff después de `length` segundos. */
  trigger: (
    group: number,
    sound: number,
    time: number,
    velocity: number,
    length?: number,
  ) => boolean;
  cancelAfter: (time: number) => void;
  stopAll: (time: number) => void;
  syncParams: (project: Project) => void;
  setBpm: (bpm: number) => void;
  synthLevels: (group: number, sound: number) => SynthLevels | null;
  readonly activeVoices: number;
};

type SynthEntry = { kind: SynthKind; node: SynthNode };

const synthKind = (s: Sound | undefined): SynthKind | null =>
  s?.engine.type === 'fm4' || s?.engine.type === 'subtract' ? s.engine.type : null;

function synthValues(s: Sound): number[] {
  if (s.engine.type === 'fm4') return fm4Values(s.engine.params);
  if (s.engine.type === 'subtract') return subtractValues(s.engine.params);
  return [];
}

export function createPlayer(
  engine: Engine,
  mixer: Mixer,
  getProject: () => Project,
  synthsAvailable: () => boolean = () => false,
): Player {
  const voices = new VoiceManager();
  const synths = new Map<string, SynthEntry>();
  let bpm = 120;

  const synthFor = (gi: number, si: number, s: Sound): SynthNode | null => {
    const kind = synthKind(s);
    if (!kind || !synthsAvailable()) return null;
    const key = `${gi}:${si}`;
    let entry = synths.get(key);
    if (entry && entry.kind !== kind) {
      entry.node.dispose();
      entry = undefined;
    }
    if (!entry) {
      entry = { kind, node: new SynthNode(engine.ctx, kind, mixer.input(gi, si)) };
      entry.node.setParams(synthValues(s));
      entry.node.setBpm(bpm);
      synths.set(key, entry);
    }
    return entry.node;
  };

  /** Choke groups entre sintes: un golpe del grupo suelta sus notas. */
  const chokeSynths = (gi: number, si: number, chokeGroup: number | null, time: number) => {
    if (chokeGroup === null) return;
    const sounds = getProject().groups[gi]?.sounds ?? [];
    for (const [key, e] of synths) {
      const [g, s] = key.split(':').map(Number) as [number, number];
      if (g === gi && s !== si && sounds[s]?.chokeGroup === chokeGroup) e.node.allNotesOff(time);
    }
  };

  const noteOn: Player['noteOn'] = (gi, si, time, note, velocity) => {
    const s = getProject().groups[gi]?.sounds[si];
    if (!s || s.engine.type === 'empty') return -1;
    if (s.engine.type === 'drum') {
      const model = getDrumModel(s.engine.model);
      voices.prepare(gi, si, s.chokeGroup, time);
      chokeSynths(gi, si, s.chokeGroup, time);
      const v = new VoiceBuilder(engine.ctx, mixer.input(gi, si), time);
      model.play(v, resolveDrumParams(model, s.engine.params), velocity, note - s.rootNote);
      voices.add(gi, si, s.chokeGroup, v);
      return 0;
    }
    const node = synthFor(gi, si, s);
    if (!node) return -1;
    voices.prepare(gi, si, s.chokeGroup, time);
    chokeSynths(gi, si, s.chokeGroup, time);
    return node.noteOn(time, note, velocity);
  };

  return {
    noteOn,
    noteOff(gi, si, time, id) {
      if (id > 0) synths.get(`${gi}:${si}`)?.node.noteOff(time, id);
    },
    trigger(gi, si, time, velocity, length = 0.25) {
      const s = getProject().groups[gi]?.sounds[si];
      const id = noteOn(gi, si, time, s?.rootNote ?? 60, velocity);
      if (id > 0) synths.get(`${gi}:${si}`)?.node.noteOff(time + length, id);
      return id >= 0;
    },
    cancelAfter(time) {
      voices.cancelAfter(time);
      for (const e of synths.values()) e.node.stop(time);
    },
    stopAll(time) {
      voices.stopAll(time);
      for (const e of synths.values()) e.node.stop(time);
    },
    syncParams(project) {
      for (const [key, e] of synths) {
        const [gi, si] = key.split(':').map(Number) as [number, number];
        const s = project.groups[gi]?.sounds[si];
        if (!s || synthKind(s) !== e.kind) {
          e.node.dispose();
          synths.delete(key);
        } else e.node.setParams(synthValues(s));
      }
    },
    setBpm(b) {
      bpm = b;
      for (const e of synths.values()) e.node.setBpm(b);
    },
    synthLevels: (gi, si) => synths.get(`${gi}:${si}`)?.node.levels ?? null,
    get activeVoices() {
      let n = voices.size;
      for (const e of synths.values()) n += e.node.levels.voices;
      return n;
    },
  };
}
