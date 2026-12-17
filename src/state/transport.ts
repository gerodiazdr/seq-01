import { create } from 'zustand';
import type { ParamSpec } from '../audio/params';
import {
  BPM_MAX,
  BPM_MIN,
  clampBpm,
  clampSwing,
  SWING_MAX,
  SWING_MIN,
} from '../audio/scheduler/timing';
import { TapTempo } from '../input/tapTempo';

/**
 * Estado del transporte. La UI solo toca este store; el runtime de audio lo
 * escucha y actúa (D-030). BPM y swing pasan al proyecto en la Fase 3.
 */
type TransportState = {
  playing: boolean;
  bpm: number;
  swing: number;
  metronome: boolean;
  /** Se incrementa para pedir "volver al compás 1 y reproducir". */
  restartSeq: number;
  play: () => void;
  stop: () => void;
  togglePlay: () => void;
  restart: () => void;
  setBpm: (bpm: number) => void;
  nudgeBpm: (delta: number) => void;
  tapTempo: () => void;
  setSwing: (swing: number) => void;
  toggleMetronome: () => void;
};

export const DEMO_BPM = 124;

/** Schemas para las lecturas arrastrables de la barra superior. */
export const BPM_SPEC: ParamSpec = {
  id: 'bpm',
  label: 'bpm',
  min: BPM_MIN,
  max: BPM_MAX,
  default: 120,
  curve: 'lin',
  unit: '',
  page: 'TRANSPORT',
  step: 0.1,
};

export const SWING_SPEC: ParamSpec = {
  id: 'swing',
  label: 'swing',
  min: SWING_MIN,
  max: SWING_MAX,
  default: SWING_MIN,
  curve: 'lin',
  unit: '%',
  page: 'TRANSPORT',
  step: 1,
};

const tapper = new TapTempo();

export const useTransport = create<TransportState>()((set) => ({
  playing: false,
  bpm: DEMO_BPM,
  swing: 50,
  metronome: false,
  restartSeq: 0,
  play: () => set({ playing: true }),
  stop: () => set({ playing: false }),
  togglePlay: () => set((s) => ({ playing: !s.playing })),
  restart: () => set((s) => ({ playing: true, restartSeq: s.restartSeq + 1 })),
  setBpm: (bpm) => set({ bpm: clampBpm(bpm) }),
  nudgeBpm: (delta) => set((s) => ({ bpm: clampBpm(s.bpm + delta) })),
  tapTempo: () => {
    const bpm = tapper.tap(performance.now());
    if (bpm !== null) set({ bpm });
  },
  setSwing: (swing) => set({ swing: clampSwing(swing) }),
  toggleMetronome: () => set((s) => ({ metronome: !s.metronome })),
}));
