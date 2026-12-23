/**
 * Dispara sonidos del proyecto: drums (voces nativas de un disparo, con choke y
 * retrigger) y sintes (un AudioWorkletNode por sonido, con noteOn/noteOff). Sirve
 * para golpes en vivo (`ctx.currentTime`) y para el secuenciador (tiempos programados).
 */
import { fm4Values } from './engines/fm4/params';
import { subtractValues } from './engines/subtract/params';
import { ladderValues } from './engines/ladder/params';
import { getDrumModel, resolveDrumParams } from './engines/drums';
import { VoiceBuilder } from './engines/drums/voice';
import { SynthNode, type SynthKind, type SynthLevels } from './engines/synth/node';
import { resolveSamplerParams } from './engines/sampler/params';
import { SamplerVoice } from './engines/sampler/voice';
import type { SampleBank } from './samples';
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
  /** Espera a que los sintes procesen las notas enviadas (el export no puede adelantarse). */
  flush: (timeoutMs?: number) => Promise<void>;
  readonly activeVoices: number;
};

type SynthEntry = { kind: SynthKind; node: SynthNode };

const synthKind = (s: Sound | undefined): SynthKind | null =>
  s?.engine.type === 'fm4' || s?.engine.type === 'subtract' || s?.engine.type === 'ladder'
    ? s.engine.type
    : null;

function synthValues(s: Sound): number[] {
  if (s.engine.type === 'fm4') return fm4Values(s.engine.params);
  if (s.engine.type === 'subtract') return subtractValues(s.engine.params);
  if (s.engine.type === 'ladder') return ladderValues(s.engine.params);
  return [];
}

let nextSamplerId = 1;

export function createPlayer(
  engine: Engine,
  mixer: Mixer,
  getProject: () => Project,
  synthsAvailable: () => boolean = () => false,
  samples: SampleBank | null = null,
): Player {
  const voices = new VoiceManager();
  const synths = new Map<string, SynthEntry>();
  const samplerVoices = new Map<number, SamplerVoice>();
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

  const play: Player['noteOn'] = (gi, si, time, note, velocity) => {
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
    if (s.engine.type === 'sampler') {
      const loaded = samples?.get(s.engine.sampleId);
      if (!loaded) return -1;
      const p = resolveSamplerParams(s.engine.params);
      const oneShot = Math.round(p.mode!) === 0;
      // One-shot: monofónico como un drum; gate y loop: polifónico (acordes en KEYS).
      voices.prepare(gi, si, s.chokeGroup, time, oneShot);
      chokeSynths(gi, si, s.chokeGroup, time);
      const buffer = p.reverse! >= 0.5 ? loaded.reversed : loaded.buffer;
      const v = new SamplerVoice(
        engine.ctx,
        mixer.input(gi, si),
        buffer,
        p,
        time,
        note,
        s.rootNote,
        velocity,
      );
      voices.add(gi, si, s.chokeGroup, v);
      if (oneShot) return 0;
      const id = nextSamplerId++;
      samplerVoices.set(id, v);
      const done = v.onDone;
      v.onDone = () => {
        samplerVoices.delete(id);
        done?.();
      };
      return id;
    }
    const node = synthFor(gi, si, s);
    if (!node) return -1;
    voices.prepare(gi, si, s.chokeGroup, time);
    chokeSynths(gi, si, s.chokeGroup, time);
    return node.noteOn(time, note, velocity);
  };

  /** Cada golpe que suena avisa al ducking: los destinos que lo tienen de fuente bajan. */
  const noteOn: Player['noteOn'] = (gi, si, time, note, velocity) => {
    const id = play(gi, si, time, note, velocity);
    if (id >= 0) mixer.duckFrom(gi, si, time);
    return id;
  };

  return {
    noteOn,
    flush: (timeoutMs) =>
      Promise.all([...synths.values()].map((s) => s.node.flush(timeoutMs))).then(() => {}),
    noteOff(gi, si, time, id) {
      if (id <= 0) return;
      const sv = samplerVoices.get(id);
      if (sv) return sv.release(time);
      synths.get(`${gi}:${si}`)?.node.noteOff(time, id);
    },
    trigger(gi, si, time, velocity, length = 0.25) {
      const s = getProject().groups[gi]?.sounds[si];
      const id = noteOn(gi, si, time, s?.rootNote ?? 60, velocity);
      if (id > 0) {
        const sv = samplerVoices.get(id);
        if (sv) sv.release(time + length);
        else synths.get(`${gi}:${si}`)?.node.noteOff(time + length, id);
      }
      return id >= 0;
    },
    cancelAfter(time) {
      voices.cancelAfter(time);
      mixer.cancelDucksAfter(time);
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
