import { describe, expect, it } from 'vitest';
import { defaultKeys, type KeysSettings } from '../state/projectModel';
import { BOTTOM_ROW, keyNotes, scalePitchClasses } from './scales';

const keys = (patch: Partial<KeysSettings>): KeysSettings => ({ ...defaultKeys(), ...patch });

describe('escalas del modo KEYS', () => {
  it('sin escala es cromático desde el C de la octava (A = C3 = 60)', () => {
    expect(keyNotes(0, 3, defaultKeys())).toEqual([60]);
    expect(keyNotes(1, 3, defaultKeys())).toEqual([61]);
    expect(keyNotes(17, 3, defaultKeys())).toEqual([77]);
  });

  it('con A menor la fila de abajo toca 11 grados sin notas falsas y la de arriba se apaga', () => {
    const k = keys({ scale: 'minor', root: 9 });
    const notes = BOTTOM_ROW.map((i) => keyNotes(i, 3, k)![0]!);
    // A3 B3 C4 D4 E4 F4 G4 A4 B4 C5 D5
    expect(notes).toEqual([69, 71, 72, 74, 76, 77, 79, 81, 83, 84, 86]);
    const pcs = scalePitchClasses(k)!;
    expect(notes.every((n) => pcs.has(n % 12))).toBe(true);
    expect(keyNotes(1, 3, k)).toBeNull(); // W
    expect(keyNotes(15, 3, k)).toBeNull(); // P
  });

  it('acordes diatónicos: tríada y séptima de cada grado; sin escala usa mayor', () => {
    const cMaj = keys({ chord: 'triad' });
    expect(keyNotes(0, 3, cMaj)).toEqual([60, 64, 67]); // C mayor
    expect(keyNotes(2, 3, cMaj)).toEqual([62, 65, 69]); // D menor (grado II)
    expect(keyNotes(1, 3, cMaj)).toBeNull();
    const aMin7 = keys({ scale: 'minor', root: 9, chord: 'seventh' });
    expect(keyNotes(0, 3, aMin7)).toEqual([69, 72, 76, 79]); // Am7
  });

  it('pentatónica: 5 grados por octava', () => {
    const k = keys({ scale: 'pentMinor', root: 0 });
    expect(BOTTOM_ROW.slice(0, 6).map((i) => keyNotes(i, 3, k)![0])).toEqual([
      60, 63, 65, 67, 70, 72,
    ]);
  });
});
