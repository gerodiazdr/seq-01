import { create } from 'zustand';
import { clampBpm, clampSwing } from '../audio/scheduler/timing';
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
