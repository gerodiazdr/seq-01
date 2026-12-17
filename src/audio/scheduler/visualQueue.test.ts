import { describe, expect, it } from 'vitest';
import { VisualQueue, type VisualEvent } from './visualQueue';

const step = (time: number, ref = 0): VisualEvent => ({ time, kind: 'step', ref });

describe('VisualQueue', () => {
  it('entrega en orden de tiempo aunque se empuje desordenado', () => {
    const q = new VisualQueue();
    q.push(step(0.3, 3));
    q.push(step(0.1, 1));
    q.push(step(0.2, 2));
    const out: VisualEvent[] = [];
    expect(q.drainInto(0.25, out)).toBe(2);
    expect(out.map((e) => e.ref)).toEqual([1, 2]);
    expect(q.size).toBe(1);
  });

  it('es estable con tiempos iguales', () => {
    const q = new VisualQueue();
    q.push(step(1, 1));
    q.push(step(1, 2));
    const out: VisualEvent[] = [];
    q.drainInto(1, out);
    expect(out.map((e) => e.ref)).toEqual([1, 2]);
  });

  it('descarta los más viejos cuando se llena', () => {
    const q = new VisualQueue(3);
    for (let i = 0; i < 5; i++) q.push(step(i, i));
    const out: VisualEvent[] = [];
    q.drainInto(10, out);
    expect(out.map((e) => e.ref)).toEqual([2, 3, 4]);
  });

  it('clear vacía la cola', () => {
    const q = new VisualQueue();
    q.push(step(1));
    q.clear();
    expect(q.size).toBe(0);
  });
});
