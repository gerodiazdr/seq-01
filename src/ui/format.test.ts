import { describe, expect, it } from 'vitest';
import { formatBytes, relativeDate } from './format';

describe('formatos', () => {
  const now = new Date(2026, 11, 18, 15, 30).getTime();
  it('fechas relativas', () => {
    expect(relativeDate(now - 20_000, now)).toBe('recién');
    expect(relativeDate(now - 2 * 60_000, now)).toBe('hace 2 min');
    expect(relativeDate(new Date(2026, 11, 18, 9, 5).getTime(), now)).toBe('hoy 9:05');
    expect(relativeDate(new Date(2026, 11, 17, 23, 40).getTime(), now)).toBe('ayer 23:40');
    expect(relativeDate(new Date(2026, 11, 14, 10, 0).getTime(), now)).toBe('14 dic');
    expect(relativeDate(new Date(2025, 10, 28, 10, 0).getTime(), now)).toBe('28 nov 2025');
  });
  it('tamaños', () => {
    expect(formatBytes(0)).toBe('0 KB');
    expect(formatBytes(850 * 1024)).toBe('850 KB');
    expect(formatBytes(4.2 * 1024 * 1024)).toBe('4,2 MB');
    expect(formatBytes(1.1 * 1024 ** 3)).toBe('1,1 GB');
  });
});
