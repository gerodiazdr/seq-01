import { useEffect } from 'react';
import { audibleTime, readClock } from '../audio/clock';
import { getRuntime, type Runtime } from '../audio/runtime';
import type { VisualEvent } from '../audio/scheduler/visualQueue';
import { useTransport } from '../state/transport';
import { useUi } from '../state/ui';
import { flashPad } from './padFlash';
import { setPlayhead } from './playhead';

/** Golpes que llegan tarde (pestaña que vuelve de segundo plano) no se animan. */
const STALE_S = 0.1;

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
    const t = audibleTime(readClock(rt.ctx, now));
    rt.visual.drainInto(t, drained);
    const viewGroup = useUi.getState().groupIndex;
    let step: number | null | undefined;
    let phases: number[] | null = null;
    for (const e of drained) {
      switch (e.kind) {
        case 'step':
          if (e.group === viewGroup) {
            step = e.ref;
            phases = e.phases ?? null;
          }
          break;
        case 'stop':
          step = null;
          useTransport.getState().setSongPos(null);
          break;
        case 'song':
          useTransport
            .getState()
            .setSongPos({ entry: e.ref, scene: e.group ?? 0, repeat: e.value ?? 0 });
          useUi.getState().setScene(e.group ?? 0);
          break;
        case 'pad':
          if (e.group === viewGroup && t - e.time < STALE_S) flashPad(e.ref, e.value);
          break;
        case 'count':
          useTransport.getState().setCountBeat(e.ref);
          break;
        case 'recStart':
          if (useTransport.getState().rec === 'countIn') useTransport.getState().setRec('on');
          break;
      }
    }
    if (step !== undefined) setPlayhead(step, phases);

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
