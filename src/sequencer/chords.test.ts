import { describe, expect, it } from 'vitest';
import { chordName } from './chords';

describe('chordName', () => {
  it('triadas, séptimas e inversiones', () => {
    expect(chordName([60, 64, 67])).toBe('C');
    expect(chordName([57, 60, 64])).toBe('Am');
    expect(chordName([53, 57, 60, 64])).toBe('Fmaj7');
    expect(chordName([64, 67, 72])).toBe('C');
    expect(chordName([55, 59, 62, 65])).toBe('G7');
  });

  it('una nota da su nombre; algo raro, null', () => {
    expect(chordName([60])).toBe('C3');
    expect(chordName([60, 61, 62])).toBeNull();
    expect(chordName([])).toBeNull();
  });
});
