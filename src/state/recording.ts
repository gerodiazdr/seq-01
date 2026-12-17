/** Transporte y grabación: play, stop y REC con count-in (la toma entera es un gesto de undo). */
import { useProject } from './project';
import { useSettings } from './settings';
import { useTransport } from './transport';

/** Con el transporte parado, los patterns pedidos entran ya. */
export function applyQueuedNow(): void {
  const { queued, clearQueue } = useTransport.getState();
  if (queued.every((q) => q === undefined)) return;
  useProject.getState().update(
    (d) => {
      queued.forEach((q, gi) => {
        if (q !== undefined) d.currentPatterns[gi] = q;
      });
    },
    { history: false },
  );
  clearQueue();
}

function endTake(): void {
  const t = useTransport.getState();
  if (t.rec === 'off') return;
  t.setRec('off');
  useProject.getState().endGesture();
}

export function play(): void {
  useTransport.getState().play();
}

export function stop(): void {
  endTake();
  useTransport.getState().stop();
  applyQueuedNow();
}

export function togglePlay(): void {
  if (useTransport.getState().playing) stop();
  else play();
}

export function restart(): void {
  useTransport.getState().restart();
}

/** Enter: arranca o corta la grabación. Con el transporte parado, primero un compás de count-in. */
export function toggleRec(): void {
  const t = useTransport.getState();
  if (t.rec !== 'off') return endTake();
  useProject.getState().beginGesture();
  if (t.playing) return t.setRec('on');
  t.setRec(useSettings.getState().countIn ? 'countIn' : 'on');
  t.play();
}
