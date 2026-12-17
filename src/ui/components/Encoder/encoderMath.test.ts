import { describe, expect, it } from 'vitest';
import type { ParamSpec } from '../../../audio/params';
import {
  angleOf,
  applyDrag,
  applyKey,
  applyWheel,
  arcPath,
  polar,
  wheelPixels,
} from './encoderMath';

const cont: ParamSpec = {
  id: 'c',
  label: 'c',
  min: 0,
  max: 100,
  default: 50,
  curve: 'lin',
  unit: '%',
  page: 'MAIN',
};
const disc: ParamSpec = { ...cont, id: 'd', min: 1, max: 11, default: 1, step: 1, unit: '' };

describe('drag', () => {
  it('200 px recorren todo el rango; con Shift hacen falta 2000', () => {
    expect(applyDrag(0, -200, false)).toBe(1);
    expect(applyDrag(0, -200, true)).toBeCloseTo(0.1, 9);
    expect(applyDrag(0.5, 50, false)).toBe(0.25);
  });

  it('no se sale de 0–1', () => {
    expect(applyDrag(0.9, -500, false)).toBe(1);
    expect(applyDrag(0.1, 500, false)).toBe(0);
  });
});

describe('rueda', () => {
  it('un paso = 1 % en continuos, 0,1 % con Shift', () => {
    expect(applyWheel(cont, 0.5, -100, false)).toBeCloseTo(0.51, 9);
    expect(applyWheel(cont, 0.5, -100, true)).toBeCloseTo(0.501, 9);
  });

  it('wheelStep fija el paso en unidades del parámetro (Shift = 1/10)', () => {
    const bpm: ParamSpec = { ...cont, min: 40, max: 240, default: 120, step: 0.1 };
    expect(applyWheel(bpm, 0.5, -100, false, 1)).toBeCloseTo(0.5 + 1 / 200, 9);
    expect(applyWheel(bpm, 0.5, -100, true, 1)).toBeCloseTo(0.5 + 0.1 / 200, 9);
  });

  it('el rango de drag se puede ajustar', () => {
    expect(applyDrag(0, -100, false, 400)).toBe(0.25);
  });

  it('un paso = un step en discretos', () => {
    expect(applyWheel(disc, 0, -100, false)).toBeCloseTo(0.1, 9);
  });

  it('usa deltaX si deltaY es 0 (Shift en macOS) y convierte líneas a px', () => {
    expect(wheelPixels({ deltaX: 40, deltaY: 0, deltaMode: 0 })).toBe(40);
    expect(wheelPixels({ deltaX: 0, deltaY: 3, deltaMode: 1 })).toBe(99);
  });
});

describe('teclas', () => {
  it('PageUp/PageDown/Home/End', () => {
    expect(applyKey(cont, 0.5, 'PageUp', false)).toBeCloseTo(0.6, 9);
    expect(applyKey(cont, 0.5, 'PageDown', true)).toBeCloseTo(0.49, 9);
    expect(applyKey(cont, 0.5, 'Home', false)).toBe(0);
    expect(applyKey(cont, 0.5, 'End', false)).toBe(1);
    expect(applyKey(cont, 0.5, 'ArrowUp', false)).toBeNull();
  });
});

describe('geometría', () => {
  it('ángulos de −135° a 135°', () => {
    expect(angleOf(0)).toBe(-135);
    expect(angleOf(0.5)).toBe(0);
    expect(angleOf(1)).toBe(135);
  });

  it('0° apunta arriba', () => {
    const [x, y] = polar(0, 10);
    expect(x).toBeCloseTo(24, 9);
    expect(y).toBeCloseTo(14, 9);
  });

  it('arco vacío si mide menos de 1°, large-arc si pasa de 180°', () => {
    expect(arcPath(10, 10.5, 21)).toBe('');
    expect(arcPath(-135, 135, 21)).toContain(' 0 1 1 ');
    expect(arcPath(-135, 0, 21)).toContain(' 0 0 1 ');
  });
});
