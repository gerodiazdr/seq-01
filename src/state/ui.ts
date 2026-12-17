import { create } from 'zustand';

export type InputMode = 'pad' | 'keys' | 'step';
export const INPUT_MODES: readonly InputMode[] = ['pad', 'keys', 'step'];

/** Último parámetro tocado: el display lo muestra en grande durante ~1 s. */
export type TouchedParam = {
  label: string;
  text: string;
  /** Posición del encoder (0–7), define el color. */
  encoder: number;
  /** Valor normalizado 0–1. */
  n: number;
  /** `performance.now()` del último movimiento. */
  at: number;
};

type UiState = {
  mode: InputMode;
  groupIndex: number;
  soundIndex: number;
  paramPage: number;
  armedEncoder: number | null;
  touched: TouchedParam | null;
  setMode: (mode: InputMode) => void;
  selectGroup: (index: number) => void;
  selectSound: (index: number) => void;
  setParamPage: (page: number) => void;
  armEncoder: (index: number | null) => void;
  touchParam: (p: Omit<TouchedParam, 'at'>) => void;
};

const clampIndex = (i: number, n: number) => Math.min(n - 1, Math.max(0, i));

export const useUi = create<UiState>()((set) => ({
  mode: 'pad',
  groupIndex: 1,
  soundIndex: 0,
  paramPage: 0,
  armedEncoder: null,
  touched: null,
  setMode: (mode) => set({ mode }),
  selectGroup: (index) => set({ groupIndex: clampIndex(index, 8), paramPage: 0 }),
  selectSound: (index) => set({ soundIndex: clampIndex(index, 16), paramPage: 0 }),
  setParamPage: (paramPage) => set({ paramPage }),
  armEncoder: (armedEncoder) => set({ armedEncoder }),
  touchParam: (p) => set({ touched: { ...p, at: performance.now() } }),
}));
