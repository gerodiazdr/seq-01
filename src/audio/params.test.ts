import { describe, expect, it } from 'vitest';
import {
  clampParam,
  formatParam,
  fromNormalized,
  paginate,
  toNormalized,
  noteName,
  validateSpec,
  type ParamSpec,
} from './params';

const spec = (over: Partial<ParamSpec>): ParamSpec => ({
  id: 'p',
  label: 'p',
  min: 0,
  max: 100,
  default: 50,
  curve: 'lin',
  unit: '',
  page: 'MAIN',
  ...over,
});

describe('normalización', () => {
  it('lin ida y vuelta', () => {
    const s = spec({ min: -12, max: 12, default: 0 });
    expect(toNormalized(s, 0)).toBe(0.5);
    expect(fromNormalized(s, 0.25)).toBe(-6);
  });

  it('exp: la mitad del recorrido es la media geométrica', () => {
    const s = spec({ min: 20, max: 20000, default: 1000, curve: 'exp', unit: 'Hz' });
    expect(fromNormalized(s, 0.5)).toBeCloseTo(Math.sqrt(20 * 20000), 6);
    expect(toNormalized(s, 20)).toBe(0);
    expect(toNormalized(s, 20000)).toBeCloseTo(1, 12);
    for (const n of [0.1, 0.37, 0.9])
      expect(toNormalized(s, fromNormalized(s, n))).toBeCloseTo(n, 9);
  });

  it('recorta fuera de rango', () => {
    const s = spec({});
    expect(fromNormalized(s, -1)).toBe(0);
    expect(fromNormalized(s, 2)).toBe(100);
    expect(toNormalized(s, 500)).toBe(1);
  });

  it('cuantiza con step', () => {
    const s = spec({ min: 1, max: 11, default: 1, step: 1 });
    expect(fromNormalized(s, 0.52)).toBe(6);
    expect(clampParam(s, 3.4)).toBe(3);
  });
});

describe('formatParam', () => {
  it('formatea unidades como el diseño', () => {
    expect(formatParam(spec({ unit: 'Hz', max: 20000 }), 55)).toBe('55.0 Hz');
    expect(formatParam(spec({ unit: 'Hz', max: 20000 }), 250)).toBe('250 Hz');
    expect(formatParam(spec({ unit: 'Hz', max: 20000 }), 1200)).toBe('1.20 kHz');
    expect(formatParam(spec({ unit: 'ms', max: 4000 }), 340)).toBe('340 ms');
    expect(formatParam(spec({ unit: 'ms', max: 4000 }), 1250)).toBe('1.25 s');
    expect(formatParam(spec({ unit: 'dB', min: -60, max: 6 }), -3)).toBe('−3.0 dB');
    expect(formatParam(spec({ unit: 'dB', min: -60, max: 6 }), 0)).toBe('0.0 dB');
    expect(formatParam(spec({ unit: '%' }), 62.4)).toBe('62%');
    expect(formatParam(spec({ unit: 'st', min: -24, max: 24, step: 1 }), 14)).toBe('+14 st');
    expect(formatParam(spec({ unit: 'pan', min: -50, max: 50 }), 0)).toBe('C');
    expect(formatParam(spec({ unit: 'pan', min: -50, max: 50 }), -32)).toBe('L32');
  });

  it('usa options en los enumerados', () => {
    const s = spec({ min: 0, max: 2, step: 1, options: ['sine', 'tri', 'saw'] });
    expect(formatParam(s, 1)).toBe('tri');
  });
});

describe('validateSpec', () => {
  it('acepta un schema válido', () => {
    expect(validateSpec(spec({}))).toEqual([]);
  });

  it('acepta la letra de un bus en el label pero no un label en mayúscula', () => {
    expect(validateSpec(spec({ label: 'send A' }))).toEqual([]);
    expect(validateSpec(spec({ label: 'Tune' }))).toHaveLength(1);
  });

  it('rechaza exp con min ≤ 0 y default fuera de rango', () => {
    expect(validateSpec(spec({ curve: 'exp' }))).toHaveLength(1);
    expect(validateSpec(spec({ default: 200 }))).toHaveLength(1);
  });
});

describe('paginate', () => {
  it('agrupa por página y completa con null hasta 8', () => {
    const specs = [
      spec({ id: 'a', page: 'MAIN' }),
      spec({ id: 'b', page: 'ENV' }),
      spec({ id: 'c', page: 'MAIN' }),
    ];
    const pages = paginate(specs);
    expect(pages.map((p) => p.name)).toEqual(['MAIN', 'ENV']);
    expect(pages[0]!.params.map((p) => p?.id ?? null)).toEqual([
      'a',
      'c',
      null,
      null,
      null,
      null,
      null,
      null,
    ]);
  });

  it('parte las páginas de más de 8', () => {
    const specs = Array.from({ length: 10 }, (_, i) => spec({ id: `p${i}` }));
    expect(paginate(specs).map((p) => p.name)).toEqual(['MAIN', 'MAIN 2']);
  });
});

describe('noteName', () => {
  it('60 = C3, 61 = C#3, 48 = C2', () => {
    expect(noteName(60)).toBe('C3');
    expect(noteName(61)).toBe('C#3');
    expect(noteName(48)).toBe('C2');
    expect(noteName(0)).toBe('C-2');
  });

  it('format propio gana', () => {
    const s = spec({ format: (v) => `x${v}` });
    expect(formatParam(s, 3)).toBe('x3');
  });
});
