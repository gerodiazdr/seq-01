import { beforeEach, describe, expect, it } from 'vitest';
import { useTransport } from './transport';

describe('store de transporte', () => {
  beforeEach(() => useTransport.setState({ playing: false, bpm: 120, swing: 50, restartSeq: 0 }));

  it('nudge recorta y redondea a 0,1', () => {
    const s = useTransport.getState();
    s.nudgeBpm(0.1);
    expect(useTransport.getState().bpm).toBe(120.1);
    s.nudgeBpm(500);
    expect(useTransport.getState().bpm).toBe(240);
    s.setBpm(10);
    expect(useTransport.getState().bpm).toBe(40);
  });

  it('restart arranca y cambia la secuencia', () => {
    useTransport.getState().restart();
    expect(useTransport.getState()).toMatchObject({ playing: true, restartSeq: 1 });
  });

  it('swing recortado a 50–75', () => {
    useTransport.getState().setSwing(90);
    expect(useTransport.getState().swing).toBe(75);
  });
});
