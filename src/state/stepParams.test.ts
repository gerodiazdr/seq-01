import { describe, expect, it } from 'vitest';
import { formatParam } from '../audio/params';
import { lengthLabel, stepParams } from './stepParams';

describe('parámetros de paso', () => {
  it('largo como fracción de compás', () => {
    expect(lengthLabel(24)).toBe('1/16');
    expect(lengthLabel(96)).toBe('1/4');
    expect(lengthLabel(72)).toBe('3/16');
    expect(lengthLabel(384)).toBe('1 comp.');
    expect(lengthLabel(16)).toBe('1/24');
  });

  it('formatos: ratchet, nudge con signo y nota', () => {
    const p = Object.fromEntries(stepParams(24).map((x) => [x.id, x]));
    expect(formatParam(p.ratchet!, 3)).toBe('×3');
    expect(formatParam(p.nudge!, 12)).toBe('+12%');
    expect(formatParam(p.nudge!, -7)).toBe('−7%');
    expect(formatParam(p.note!, 60)).toBe('C3');
    expect(formatParam(p.length!, 2)).toBe('1/8');
  });
});
