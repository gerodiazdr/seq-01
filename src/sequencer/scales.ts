/**
 * Escalas y acordes del modo KEYS (spec §8.2). Con escala, la fila de abajo (A…')
 * toca 11 grados seguidos desde la tónica de la octava actual y la de arriba se apaga:
 * así no hay notas falsas. Con acorde, cada tecla toca la tríada o la séptima diatónica
 * de su grado (si la escala está en off, se usa mayor).
 */
import type { KeysSettings, ScaleId } from '../state/projectModel';

export const SCALE_STEPS: Record<Exclude<ScaleId, 'off'>, readonly number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  pentMajor: [0, 2, 4, 7, 9],
  pentMinor: [0, 3, 5, 7, 10],
  blues: [0, 3, 5, 6, 7, 10],
};

export const SCALE_LABEL: Record<ScaleId, string> = {
  off: 'off',
  major: 'mayor',
  minor: 'menor',
  dorian: 'dórica',
  phrygian: 'frigia',
  mixolydian: 'mixolidia',
  pentMajor: 'penta may',
  pentMinor: 'penta men',
  blues: 'blues',
};

export const NOTE_NAMES = [
  'C',
  'C#',
  'D',
  'D#',
  'E',
  'F',
  'F#',
  'G',
  'G#',
  'A',
  'A#',
  'B',
] as const;

/** Índices de KEYS_NOTE_CODES que son la fila de abajo: A S D F G H J K L ; '. */
export const BOTTOM_ROW = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17] as const;

/** Escala que se usa para tocar: la elegida, mayor si solo hay acordes, o ninguna (cromático). */
export function playScale(k: KeysSettings): Exclude<ScaleId, 'off'> | null {
  if (k.scale !== 'off') return k.scale;
  return k.chord !== 'off' ? 'major' : null;
}

/** Nota MIDI del grado `d` (0 = tónica) desde `base` (el C de la octava). */
export function degreeNote(
  scale: Exclude<ScaleId, 'off'>,
  root: number,
  base: number,
  d: number,
): number {
  const steps = SCALE_STEPS[scale];
  const n = steps.length;
  const oct = Math.floor(d / n);
  return base + root + steps[((d % n) + n) % n]! + 12 * oct;
}

/**
 * Notas que toca la tecla `index` (0–17 de KEYS_NOTE_CODES) en la octava `octave`
 * (3 = C3 = 60), o null si con escala esa tecla está apagada (fila de arriba).
 */
export function keyNotes(index: number, octave: number, k: KeysSettings): number[] | null {
  const base = (octave + 2) * 12;
  const scale = playScale(k);
  if (!scale) return inRange([base + index]);
  const deg = (BOTTOM_ROW as readonly number[]).indexOf(index);
  if (deg < 0) return null;
  const degrees =
    k.chord === 'off'
      ? [deg]
      : k.chord === 'triad'
        ? [deg, deg + 2, deg + 4]
        : [deg, deg + 2, deg + 4, deg + 6];
  return inRange(degrees.map((d) => degreeNote(scale, k.root, base, d)));
}

const inRange = (notes: number[]) => notes.filter((n) => n >= 0 && n <= 127);

/** Clases de altura (0–11) de la escala, para dibujarla sobre el mini teclado. */
export function scalePitchClasses(k: KeysSettings): Set<number> | null {
  const scale = playScale(k);
  if (!scale) return null;
  return new Set(SCALE_STEPS[scale].map((s) => (s + k.root) % 12));
}
