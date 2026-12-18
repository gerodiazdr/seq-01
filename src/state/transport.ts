import { create } from 'zustand';
import type { ParamSpec } from '../audio/params';
import { BPM_MAX, BPM_MIN, SWING_MAX, SWING_MIN } from '../audio/scheduler/timing';

/** Pedido de grabación: apagado, esperando el count-in o grabando. */
export type RecState = 'off' | 'countIn' | 'on';

/** Loop de escena (las escenas se lanzan a mano) o song (se recorre la lista). */
export type SongMode = 'loop' | 'song';
export type SongPos = { entry: number; scene: number; repeat: number };

/**
 * Estado del transporte. La UI solo toca este store; el runtime de audio lo escucha y
 * actúa (D-030). BPM y swing viven en el proyecto (se guardan con él).
 */
type TransportState = {
  playing: boolean;
  metronome: boolean;
  rec: RecState;
  /** Tiempo del count-in que está sonando (1–4) o 0. */
  countBeat: number;
  /** Pattern pedido por grupo, que entra al final del compás (`undefined` = nada pendiente, null = silencio). */
  queued: (number | null | undefined)[];
  /** Se incrementa para pedir "volver al compás 1 y reproducir". */
  restartSeq: number;
  songMode: SongMode;
  /** Entrada de la song que se escucha ahora (null si no suena en modo song). */
  songPos: SongPos | null;
  play: () => void;
  stop: () => void;
  togglePlay: () => void;
  restart: () => void;
  toggleMetronome: () => void;
  setRec: (rec: RecState) => void;
  setCountBeat: (beat: number) => void;
  setQueued: (group: number, slot: number | null | undefined) => void;
  clearQueue: () => void;
  setSongMode: (mode: SongMode) => void;
  setSongPos: (pos: SongPos | null) => void;
};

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

export const useTransport = create<TransportState>()((set) => ({
  playing: false,
  metronome: false,
  rec: 'off',
  countBeat: 0,
  queued: Array.from({ length: 8 }, () => undefined),
  restartSeq: 0,
  songMode: 'loop',
  songPos: null,
  play: () => set({ playing: true }),
  stop: () => set({ playing: false }),
  togglePlay: () => set((s) => ({ playing: !s.playing })),
  restart: () => set((s) => ({ playing: true, restartSeq: s.restartSeq + 1 })),
  toggleMetronome: () => set((s) => ({ metronome: !s.metronome })),
  setRec: (rec) => set({ rec, countBeat: 0 }),
  setCountBeat: (countBeat) => set({ countBeat }),
  setQueued: (group, slot) =>
    set((s) => ({ queued: s.queued.map((q, i) => (i === group ? slot : q)) })),
  clearQueue: () => set({ queued: Array.from({ length: 8 }, () => undefined) }),
  setSongMode: (songMode) => set({ songMode }),
  setSongPos: (songPos) => set({ songPos }),
}));
