import { beforeEach, describe, expect, it } from 'vitest';
import { createDemoProject } from '../presets/demo';
import { songTimeline } from '../sequencer/song';
import { useProject } from './project';
import {
  addSongEntry,
  captureScene,
  cycleScenePattern,
  deleteScene,
  moveSongEntry,
  overwriteScene,
  removeSongEntry,
  renameScene,
  setSongRepeats,
} from './songActions';
import { useTransport } from './transport';
import { useUi } from './ui';

const p = () => useProject.getState().project;

describe('escenas y song', () => {
  beforeEach(() => {
    useProject.getState().replace(createDemoProject());
    useTransport.getState().clearQueue();
    useUi.getState().setScene(0);
  });

  it('el demo trae una song de 4 entradas', () => {
    expect(songTimeline(p()).map((s) => [s.scene, s.repeats])).toEqual([
      [0, 2],
      [1, 2],
      [2, 1],
      [0, 2],
    ]);
  });

  it('guardar lo que suena, con los pedidos pendientes aplicados', () => {
    useTransport.getState().setQueued(3, 0);
    const i = captureScene();
    expect(i).toBe(3);
    expect(p().scenes[3]!.patternByGroup.slice(0, 4)).toEqual([null, 0, 0, 0]);
    expect(useUi.getState().scene).toBe(3);
    useProject.getState().undo();
    expect(p().scenes).toHaveLength(3);
  });

  it('renombrar, actualizar y recorrer patterns de una celda', () => {
    renameScene(0, '  intro  ');
    expect(p().scenes[0]!.name).toBe('intro');
    renameScene(0, '   ');
    expect(p().scenes[0]!.name).toBe('intro');
    // Grupo B del demo tiene patterns en los slots 0 y 1: — → P1 → P2 → —.
    cycleScenePattern(2, 1, 1);
    expect(p().scenes[2]!.patternByGroup[1]).toBe(null);
    cycleScenePattern(2, 1, 1);
    expect(p().scenes[2]!.patternByGroup[1]).toBe(0);
    cycleScenePattern(2, 1, -1);
    cycleScenePattern(2, 1, -1);
    expect(p().scenes[2]!.patternByGroup[1]).toBe(1);
    useTransport.getState().setQueued(1, null);
    overwriteScene(0);
    expect(p().scenes[0]!.patternByGroup[1]).toBe(null);
  });

  it('borrar una escena saca sus entradas de la song', () => {
    deleteScene(0);
    expect(p().scenes.map((s) => s.name)).toEqual(['electro', 'break']);
    expect(p().song).toHaveLength(2);
    expect(songTimeline(p()).map((s) => s.scene)).toEqual([0, 1]);
  });

  it('lista: agregar, repeticiones con tope, mover y quitar', () => {
    addSongEntry(2, 3);
    expect(p().song.at(-1)).toMatchObject({ repeats: 3, sceneId: p().scenes[2]!.id });
    setSongRepeats(0, 0);
    expect(p().song[0]!.repeats).toBe(1);
    setSongRepeats(0, 500);
    expect(p().song[0]!.repeats).toBe(64);
    moveSongEntry(0, 1);
    expect(p().song[1]!.repeats).toBe(64);
    moveSongEntry(0, -1);
    expect(p().song[0]!.repeats).toBe(2);
    removeSongEntry(4);
    expect(p().song).toHaveLength(4);
  });
});
