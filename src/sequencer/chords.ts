/** Nombre de acorde para las notas sostenidas (display del modo KEYS). */
import { noteName } from '../audio/params';

const QUALITIES: [intervals: number[], suffix: string][] = [
  [[0, 4, 7, 11], 'maj7'],
  [[0, 4, 7, 10], '7'],
  [[0, 3, 7, 10], 'm7'],
  [[0, 3, 6, 10], 'm7b5'],
  [[0, 3, 6, 9], 'dim7'],
  [[0, 4, 7], ''],
  [[0, 3, 7], 'm'],
  [[0, 3, 6], 'dim'],
  [[0, 4, 8], 'aug'],
  [[0, 2, 7], 'sus2'],
  [[0, 5, 7], 'sus4'],
  [[0, 7], '5'],
];

export function chordName(notes: readonly number[]): string | null {
  const pcs = [...new Set(notes.map((n) => ((n % 12) + 12) % 12))].sort((a, b) => a - b);
  if (pcs.length < 2) return notes.length === 1 ? noteName(notes[0]!) : null;
  for (const root of pcs) {
    const set = pcs.map((pc) => (pc - root + 12) % 12).sort((a, b) => a - b);
    for (const [intervals, suffix] of QUALITIES) {
      if (set.length === intervals.length && set.every((v, i) => v === intervals[i])) {
        return noteName(root + 60).replace(/-?\d+$/, '') + suffix;
      }
    }
  }
  return null;
}
