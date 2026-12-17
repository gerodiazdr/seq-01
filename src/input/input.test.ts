import { describe, expect, it } from 'vitest';
import { usLabel } from './keyLabels';
import { padCode, padIndexAt } from './padLayout';

describe('grilla de pads', () => {
  it('el pad 1 es abajo a la izquierda (Z) y el 16 arriba a la derecha (4)', () => {
    expect(padIndexAt(3, 0)).toBe(0);
    expect(padIndexAt(0, 3)).toBe(15);
    expect(padCode(0)).toBe('KeyZ');
    expect(padCode(4)).toBe('KeyA');
    expect(padCode(15)).toBe('Digit4');
  });
});

describe('etiquetas US', () => {
  it('letras, dígitos y especiales', () => {
    expect(usLabel('KeyQ')).toBe('Q');
    expect(usLabel('Digit7')).toBe('7');
    expect(usLabel('Semicolon')).toBe(';');
    expect(usLabel('F13')).toBe('F13');
  });
});
