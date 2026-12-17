import { beforeEach, describe, expect, it } from 'vitest';
import { createDefaultProject } from '../presets/defaultProject';
import { nudgeBpm, setBpm, setSwing, useProject } from './project';
import { useTransport } from './transport';

describe('tempo en el proyecto', () => {
  beforeEach(() => useProject.getState().replace({ ...createDefaultProject(), bpm: 120 }));

  it('nudge recorta y redondea a 0,1, sin entrar en el undo', () => {
    nudgeBpm(0.1);
    expect(useProject.getState().project.bpm).toBe(120.1);
    nudgeBpm(500);
    expect(useProject.getState().project.bpm).toBe(240);
    setBpm(10);
    expect(useProject.getState().project.bpm).toBe(40);
    expect(useProject.getState().canUndo).toBe(false);
  });

  it('swing recortado a 50–75', () => {
    setSwing(90);
    expect(useProject.getState().project.swing).toBe(75);
  });
});

describe('store de transporte', () => {
  beforeEach(() => useTransport.setState({ playing: false, restartSeq: 0 }));

  it('restart arranca y cambia la secuencia', () => {
    useTransport.getState().restart();
    expect(useTransport.getState()).toMatchObject({ playing: true, restartSeq: 1 });
  });

  it('cola de patterns por grupo', () => {
    useTransport.getState().setQueued(2, 5);
    expect(useTransport.getState().queued[2]).toBe(5);
    useTransport.getState().clearQueue();
    expect(useTransport.getState().queued[2]).toBeUndefined();
  });
});
