import { useEffect } from 'react';
import { audibleTime, readClock } from '../audio/clock';
import { getRuntime, type Runtime } from '../audio/runtime';
import type { VisualEvent } from '../audio/scheduler/visualQueue';
import { setPlayhead } from './playhead';

export type FrameFn = (rt: Runtime, dt: number) => void;

const frameListeners = new Set<FrameFn>();

/** Se llama en cada frame mientras corre el loop visual (medidores, etc.). */
export function onVisualFrame(fn: FrameFn): () => void {
  frameListeners.add(fn);
  return () => {
    frameListeners.delete(fn);
  };
}

/**
 * Un único rAF que consume la cola visual cuando el tiempo audible la alcanza y
 * avisa a los consumidores por frame. Nada de esto re-renderiza React.
 */
export function startVisualLoop(rt: Runtime): () => void {
  const drained: VisualEvent[] = [];
  let raf = 0;
  let last = performance.now();

  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    drained.length = 0;
    rt.visual.drainInto(audibleTime(readClock(rt.ctx, now)), drained);
    let step: number | null | undefined;
    for (const e of drained) step = e.kind === 'step' ? e.ref : null;
    if (step !== undefined) setPlayhead(step);

    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    for (const fn of frameListeners) fn(rt, dt);
  };

  raf = requestAnimationFrame(frame);
  return () => cancelAnimationFrame(raf);
}

export function useVisualLoop(): void {
  useEffect(() => {
    const rt = getRuntime();
    if (!rt) return;
    return startVisualLoop(rt);
  }, []);
}
