import { create } from 'zustand';
import type { FxTarget } from './fxTarget';
import type { GenerateParams } from '../sequencer/generate';
import type { LiveFxState } from '../audio/live/liveFx';
import type { ResampleBars, ResampleSource, ResampleStatus } from '../audio/resample';
import type { SharedProject } from '../persistence/share';

export type InputMode = 'pad' | 'keys' | 'step';
export type SeqView = 'grid' | 'roll' | 'song' | 'mix' | 'panel';
export const SEQ_VIEWS: readonly SeqView[] = ['grid', 'roll', 'song', 'mix', 'panel'];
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

/** Tecla mantenida que cambia lo que hacen los pads (M = mute, B = solo). */
export type PadHold = 'mute' | 'solo' | 'erase' | 'repeat' | 'fill' | null;

type UiState = {
  mode: InputMode;
  groupIndex: number;
  soundIndex: number;
  paramPage: number;
  armedEncoder: number | null;
  touched: TouchedParam | null;
  /** Velocity global para pads y notas (1–127). */
  velocity: number;
  hold: PadHold;
  /** `performance.now()` de la última interacción: el display vuelve al osciloscopio en reposo. */
  lastInteraction: number;
  /** Celda (de la grilla) seleccionada para editar sus propiedades, o null. */
  selectedStep: number | null;
  /** Página de 16 celdas visible en el secuenciador. */
  seqPage: number;
  /** Última escena lanzada (para Shift+, / Shift+.). */
  scene: number;
  /** Octava del modo KEYS: la tecla A es el C de esta octava (3 → C3 = 60). */
  octave: number;
  /** Notas MIDI sostenidas en el modo KEYS (para el teclado en pantalla). */
  heldNotes: number[];
  /** Parte de la cadena de efectos que editan los encoders (pestaña FX), o null. */
  fxTarget: FxTarget | null;
  /** Ventana abierta sobre el dispositivo: mapa de teclado o ajustes. */
  modal: Modal | null;
  /** Vista del secuenciador. */
  seqView: SeqView;
  /** Cuándo se eligió un pattern a mano: el display muestra su resumen un momento. */
  patternShownAt: number | null;
  /** Modo 16 velocidades (T en PAD): el sonido elegido ocupa los 16 pads. */
  velocityPads: boolean;
  /** Sesión de GENERAR (T en STEP) con su preview, o null. */
  generate: GenerateParams | null;
  /** Página KEYS de los encoders (Q en el modo KEYS). */
  keysPage: boolean;
  /** Ajustes de la página CHOP del sampler y la confirmación pendiente (tiempo). */
  chop: { slices: number; mode: number; sens: number; dest: number };
  chopConfirm: number | null;
  /** Aviso que el display muestra unos segundos (por ejemplo, un archivo que no se pudo leer). */
  notice: { title: string; body: string; at: number } | null;
  /** FX en vivo prendidos o por entrar (el display y los pads los muestran). */
  liveFx: LiveFxState[];
  /** Estado del resampleo y lo elegido en su panel. */
  resample: ResampleStatus;
  resampleOpts: { source: ResampleSource; bars: ResampleBars };
  /** Proyecto que llegó por un link (`#p=…`), esperando que se confirme abrirlo. */
  shared: SharedProject | null;
  /** `Mod+F`: el parámetro que se está por fijar en la MAIN propia (espera la ranura). */
  mainAssign: { paramId: string; label: string } | null;
  /** Vista a la que vuelve `Mod+E` desde PANEL. */
  viewBeforePanel: SeqView;
  /**
   * Comparar (vista PANEL): qué lado suena (`preset` o tus cambios) y el otro guardado,
   * para volver sin perder nada.
   */
  compare: {
    soundId: string;
    side: 'preset' | 'edits';
    other: { params: Record<string, number>; main: (string | null)[] | null };
  } | null;
  setMode: (mode: InputMode) => void;
  selectGroup: (index: number) => void;
  selectSound: (index: number) => void;
  setParamPage: (page: number) => void;
  armEncoder: (index: number | null) => void;
  touchParam: (p: Omit<TouchedParam, 'at'>) => void;
  setVelocity: (velocity: number) => void;
  setHold: (hold: PadHold) => void;
  noteInteraction: () => void;
  selectStep: (cell: number | null) => void;
  setSeqPage: (page: number) => void;
  setScene: (scene: number) => void;
  setOctave: (octave: number) => void;
  setHeldNotes: (notes: number[]) => void;
  showNotice: (title: string, body: string) => void;
  setFxTarget: (t: FxTarget | null) => void;
  setModal: (modal: Modal | null) => void;
  setSeqView: (view: SeqView) => void;
  showPatternSummary: () => void;
  setVelocityPads: (on: boolean) => void;
  setGenerate: (g: GenerateParams | null) => void;
  setKeysPage: (on: boolean) => void;
  setChopParam: (id: string, value: number) => void;
  setChopConfirm: (t: number | null) => void;
  setLiveFx: (states: LiveFxState[]) => void;
  setResample: (s: ResampleStatus) => void;
  setResampleOpts: (o: Partial<{ source: ResampleSource; bars: ResampleBars }>) => void;
  setShared: (s: SharedProject | null) => void;
  setMainAssign: (a: { paramId: string; label: string } | null) => void;
  setViewBeforePanel: (v: SeqView) => void;
  setCompare: (c: UiState['compare']) => void;
};

export type Modal =
  'keymap' | 'settings' | 'export' | 'projects' | 'resample' | 'share' | 'savePreset';

const clampIndex = (i: number, n: number) => Math.min(n - 1, Math.max(0, i));

const now = () => performance.now();

export const useUi = create<UiState>()((set) => ({
  mode: 'pad',
  groupIndex: 1,
  soundIndex: 0,
  paramPage: 0,
  armedEncoder: null,
  touched: null,
  velocity: 100,
  hold: null,
  lastInteraction: 0,
  selectedStep: null,
  seqPage: 0,
  scene: 0,
  octave: 3,
  heldNotes: [],
  notice: null,
  fxTarget: null,
  modal: null,
  seqView: 'grid',
  patternShownAt: null,
  velocityPads: false,
  generate: null,
  keysPage: false,
  chop: { slices: 1, mode: 0, sens: 50, dest: 0 },
  chopConfirm: null,
  liveFx: [],
  resample: { phase: 'idle', source: 'master', bars: 4, from: 0, to: 0, peaks: [] },
  resampleOpts: { source: 'master', bars: 4 },
  shared: null,
  mainAssign: null,
  viewBeforePanel: 'grid',
  compare: null,
  setMode: (mode) => set({ mode }),
  selectGroup: (index) =>
    set({
      groupIndex: clampIndex(index, 8),
      paramPage: 0,
      selectedStep: null,
      seqPage: 0,
      lastInteraction: now(),
    }),
  selectSound: (index) =>
    set({
      soundIndex: clampIndex(index, 16),
      paramPage: 0,
      selectedStep: null,
      lastInteraction: now(),
    }),
  setParamPage: (paramPage) => set({ paramPage: Math.max(0, paramPage), lastInteraction: now() }),
  armEncoder: (armedEncoder) => set({ armedEncoder, lastInteraction: now() }),
  touchParam: (p) => set({ touched: { ...p, at: now() }, lastInteraction: now() }),
  setVelocity: (velocity) => set({ velocity: Math.round(Math.min(127, Math.max(1, velocity))) }),
  setHold: (hold) => set({ hold }),
  noteInteraction: () => set({ lastInteraction: now() }),
  selectStep: (selectedStep) =>
    set({ selectedStep, fxTarget: null, paramPage: 0, lastInteraction: now() }),
  setSeqPage: (seqPage) => set({ seqPage: Math.max(0, seqPage), selectedStep: null }),
  setScene: (scene) => set({ scene }),
  setOctave: (octave) => set({ octave: Math.min(7, Math.max(-1, octave)) }),
  setHeldNotes: (heldNotes) => set({ heldNotes }),
  showNotice: (title, body) => set({ notice: { title, body, at: now() } }),
  setFxTarget: (fxTarget) =>
    set({ fxTarget, selectedStep: null, paramPage: 0, lastInteraction: now() }),
  setModal: (modal) => set({ modal }),
  setSeqView: (seqView) => set({ seqView }),
  showPatternSummary: () => set({ patternShownAt: now(), lastInteraction: now() }),
  setVelocityPads: (velocityPads) => set({ velocityPads }),
  setGenerate: (generate) => set({ generate, lastInteraction: now() }),
  setKeysPage: (keysPage) => set({ keysPage, lastInteraction: now() }),
  setChopParam: (id, value) =>
    set((s) => ({
      chop: { ...s.chop, [id]: Math.round(value) },
      chopConfirm: null,
      lastInteraction: now(),
    })),
  setChopConfirm: (chopConfirm) => set({ chopConfirm }),
  setLiveFx: (liveFx) => set({ liveFx, lastInteraction: now() }),
  setResample: (resample) => set({ resample }),
  setResampleOpts: (o) => set((s) => ({ resampleOpts: { ...s.resampleOpts, ...o } })),
  setShared: (shared) => set({ shared, modal: shared ? 'share' : null }),
  setMainAssign: (mainAssign) => set({ mainAssign, lastInteraction: now() }),
  setViewBeforePanel: (viewBeforePanel) => set({ viewBeforePanel }),
  setCompare: (compare) => set({ compare }),
}));
