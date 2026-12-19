import { describe, expect, it } from 'vitest';
import { audibleTime, LIMITER_LOOKAHEAD as L } from './clock';

describe('audibleTime', () => {
  it('usa getOutputTimestamp y suma lo transcurrido desde la lectura', () => {
    const t = audibleTime({
      currentTime: 10,
      outputTimestamp: { contextTime: 9.95, performanceTime: 1000 },
      perfNow: 1020,
    });
    expect(t).toBeCloseTo(9.97 - L, 9);
  });

  it('si no hay timestamp, descuenta las latencias', () => {
    expect(
      audibleTime({ currentTime: 10, baseLatency: 0.01, outputLatency: 0.03, perfNow: 0 }),
    ).toBeCloseTo(9.96 - L, 9);
    expect(audibleTime({ currentTime: 10, perfNow: 0 })).toBeCloseTo(10 - L, 9);
  });

  it('ignora un timestamp vacío o absurdo', () => {
    const base = { currentTime: 10, outputLatency: 0.02, perfNow: 5000 };
    expect(
      audibleTime({ ...base, outputTimestamp: { contextTime: 0, performanceTime: 0 } }),
    ).toBeCloseTo(9.98 - L, 9);
    expect(
      audibleTime({ ...base, outputTimestamp: { contextTime: 2, performanceTime: 100 } }),
    ).toBeCloseTo(9.98 - L, 9);
  });
});
