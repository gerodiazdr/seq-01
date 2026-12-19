import { beforeEach, describe, expect, it } from 'vitest';
import { createDemoProject } from '../presets/demo';
import { applyGenerate, openGenerate, setGenerateParam } from './generateActions';
import { useProject } from './project';
import { useTransport } from './transport';
import { useUi } from './ui';

const p = () => useProject.getState().project;

describe('GENERAR', () => {
  beforeEach(() => {
    useProject.getState().replace(createDemoProject());
    useTransport.getState().clearQueue();
    useUi.setState({ groupIndex: 1, soundIndex: 15, generate: null });
  });

  it('un 5 en 12 reemplaza la fila, le fija 12 pasos y se deshace de una', () => {
    openGenerate();
    setGenerateParam('steps', 12);
    setGenerateParam('pulses', 5);
    const before = p().groups[1]!.patterns[0]!;
    expect(applyGenerate()).toBe(true);
    const pat = p().groups[1]!.patterns[0]!;
    expect(pat.events.filter((e) => e.sound === 15)).toHaveLength(5);
    expect(pat.soundLength[15]).toBe(12);
    expect(useUi.getState().generate).toBeNull();
    useProject.getState().undo();
    expect(p().groups[1]!.patterns[0]).toEqual(before);
  });

  it('pulses y rotate quedan dentro de steps; sin sesión no aplica nada', () => {
    openGenerate();
    setGenerateParam('pulses', 16);
    setGenerateParam('steps', 6);
    expect(useUi.getState().generate).toMatchObject({ steps: 6, pulses: 6 });
    useUi.getState().setGenerate(null);
    expect(applyGenerate()).toBe(false);
  });
});
