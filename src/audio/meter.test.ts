import { describe, expect, it } from 'vitest';
import { formatDb, gainToDb, litSegments, peakOf, PeakFollower, segmentZone } from './meter';

describe('medidor', () => {
  it('pico absoluto', () => {
    expect(peakOf(new Float32Array([0.1, -0.7, 0.5]))).toBeCloseTo(0.7, 6);
    expect(peakOf(new Float32Array(4))).toBe(0);
  });

  it('dB', () => {
    expect(gainToDb(1)).toBe(0);
    expect(gainToDb(0.5)).toBeCloseTo(-6.02, 2);
    expect(gainToDb(0)).toBe(-Infinity);
  });

  it('segmentos de 2 dB entre −48 y 0', () => {
    expect(litSegments(-Infinity)).toBe(0);
    expect(litSegments(-48)).toBe(0);
    expect(litSegments(-6)).toBe(21);
    expect(litSegments(-0.5)).toBe(23);
    expect(litSegments(0)).toBe(24);
    expect(litSegments(3)).toBe(24);
  });

  it('zonas de color como el canvas', () => {
    expect(segmentZone(0)).toBe('ok');
    expect(segmentZone(17)).toBe('ok');
    expect(segmentZone(18)).toBe('hot');
    expect(segmentZone(21)).toBe('hot');
    expect(segmentZone(22)).toBe('peak');
    expect(segmentZone(23)).toBe('peak');
  });

  it('formato con menos tipográfico e infinito', () => {
    expect(formatDb(-6.84)).toBe('−6.8');
    expect(formatDb(-Infinity)).toBe('−∞');
    expect(formatDb(0)).toBe('0.0');
  });

  it('el seguidor sube al instante y cae 24 dB/s', () => {
    const f = new PeakFollower();
    expect(f.update(1, 0.016)).toBe(1);
    f.update(0, 0.5);
    expect(gainToDb(f.value)).toBeCloseTo(-12, 6);
  });
});
