import { describe, expect, it, vi } from 'vitest';
import { onPlayhead, setPlayhead } from './playhead';

describe('playhead', () => {
  it('avisa el paso actual al suscribirse y solo cuando cambia', () => {
    setPlayhead(3);
    const fn = vi.fn();
    const off = onPlayhead(fn);
    expect(fn).toHaveBeenLastCalledWith(3);
    setPlayhead(3);
    setPlayhead(4);
    setPlayhead(null);
    expect(fn.mock.calls.map((c) => c[0])).toEqual([3, 4, null]);
    off();
    setPlayhead(5);
    expect(fn).toHaveBeenCalledTimes(3);
  });
});
