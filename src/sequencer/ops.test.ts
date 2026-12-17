import { describe, expect, it } from 'vitest';
import { createEvent, createPattern } from '../state/projectModel';
import {
  cellCount,
  cellOf,
  eventsAt,
  nudgeOf,
  pageCount,
  quantizeTick,
  removeSoundEvents,
  setNudge,
  setPatternLength,
  toggleStep,
} from './ops';

const D = { velocity: 100, note: 60 };

describe('grilla', () => {
  it('celdas y páginas según la resolución', () => {
    const p = createPattern('p', 2);
    expect(cellCount(p, 24)).toBe(32);
    expect(pageCount(p, 24)).toBe(2);
    expect(pageCount(p, 12)).toBe(4);
    expect(pageCount(p, 48)).toBe(1);
  });

  it('el nudge no cambia la celda y envuelve al final', () => {
    expect(cellOf(24 + 11, 24, 16)).toBe(1);
    expect(cellOf(24 - 12, 24, 16)).toBe(1);
    expect(cellOf(384 - 6, 24, 16)).toBe(0);
  });
});

describe('pasos', () => {
  it('toggle prende y apaga', () => {
    const p = createPattern();
    expect(toggleStep(p, 2, 4, 24, D)).toBe(true);
    expect(p.events[0]).toMatchObject({ sound: 2, tick: 96, lengthTicks: 24, velocity: 100 });
    expect(eventsAt(p, 2, 4, 24)).toHaveLength(1);
    expect(toggleStep(p, 2, 4, 24, D)).toBe(false);
    expect(p.events).toHaveLength(0);
  });

  it('un evento fuera de grilla se ve en su celda', () => {
    const p = createPattern();
    p.events.push(createEvent({ sound: 0, tick: 30 }));
    expect(eventsAt(p, 0, 1, 24)).toHaveLength(1);
    expect(eventsAt(p, 0, 2, 24)).toHaveLength(0);
  });

  it('borrar los eventos de un sonido', () => {
    const p = createPattern();
    toggleStep(p, 1, 0, 24, D);
    toggleStep(p, 1, 4, 24, D);
    toggleStep(p, 2, 4, 24, D);
    expect(removeSoundEvents(p, 1)).toBe(2);
    expect(p.events.map((e) => e.sound)).toEqual([2]);
  });

  it('nudge ida y vuelta, también hacia atrás en la celda 0', () => {
    const p = createPattern();
    toggleStep(p, 0, 0, 24, D);
    const e = p.events[0]!;
    setNudge(e, -25, 24, 16);
    expect(e.tick).toBe(384 - 6);
    expect(nudgeOf(e, 24, 16)).toBe(-25);
    setNudge(e, 80, 24, 16);
    expect(cellOf(e.tick, 24, 16)).toBe(0);
    expect(nudgeOf(e, 24, 16)).toBeGreaterThan(40);
    expect(nudgeOf(e, 24, 16)).toBeLessThan(50);
  });

  it('cuantización de entrada', () => {
    expect(quantizeTick(37, 24, 384)).toBe(48);
    expect(quantizeTick(37, null, 384)).toBe(37);
    expect(quantizeTick(380, 24, 384)).toBe(0);
  });

  it('acortar el pattern descarta lo que queda afuera', () => {
    const p = createPattern('p', 2);
    toggleStep(p, 0, 20, 24, D);
    toggleStep(p, 0, 2, 24, D);
    setPatternLength(p, 384);
    expect(p.events.map((e) => e.tick)).toEqual([48]);
  });
});
