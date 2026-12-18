import { beforeEach, describe, expect, it } from 'vitest';
import { createDefaultProject } from '../presets/defaultProject';
import { useProject } from './project';
import { copyPattern, pastePattern, toggleStepAt } from './sequencerActions';
import { useTransport } from './transport';

const p = () => useProject.getState().project;

describe('editar un grupo en silencio lo pone a sonar (D-065)', () => {
  beforeEach(() => {
    // Un proyecto nuevo arranca con todos los grupos en silencio.
    useProject.getState().replace(createDefaultProject());
    useTransport.getState().clearQueue();
  });

  it('dibujar un paso en la grilla o en STEP', () => {
    expect(p().currentPatterns[3]).toBeNull();
    toggleStepAt(3, 0, 0);
    expect(p().groups[3]!.patterns[0]!.events).toHaveLength(1);
    expect(p().currentPatterns[3]).toBe(0);
  });

  it('pegar un pattern', () => {
    toggleStepAt(1, 0, 0);
    copyPattern(1);
    pastePattern(2);
    expect(p().currentPatterns[2]).toBe(0);
  });

  it('un grupo que ya suena no cambia de pattern', () => {
    useProject.getState().update((d) => void (d.currentPatterns[3] = 2), { history: false });
    toggleStepAt(3, 0, 0);
    expect(p().currentPatterns[3]).toBe(2);
    expect(p().groups[3]!.patterns[2]!.events).toHaveLength(1);
  });
});
