import type { Engine } from './engine';
import { PPQ, TICKS_PER_BAR } from './scheduler/timing';
import { ticksIn, type TransportListener } from './scheduler/transport';

export type Metronome = TransportListener & {
  enabled: boolean;
  /** 0–1. */
  level: number;
  dispose: () => void;
};

type Click = { time: number; osc: OscillatorNode; env: GainNode };

export type MetronomeOptions = {
  /** Se llama si un click se programó con el tiempo ya pasado (diagnóstico). */
  onLate?: (lateBy: number) => void;
};

/**
 * Click en cada negra, con acento en el 1 del compás. Escucha las ventanas del
 * transporte y programa cada click con `start(time)`; nunca con timers.
 */
export function createMetronome(engine: Engine, opts: MetronomeOptions = {}): Metronome {
  const { ctx } = engine;
  const active = new Set<Click>();

  const click = (time: number, accent: boolean, level: number) => {
    const late = ctx.currentTime - time;
    if (late > 0) opts.onLate?.(late);

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = accent ? 1760 : 1320;
    const env = ctx.createGain();
    const peak = (accent ? 0.4 : 0.25) * level;
    const decay = accent ? 0.06 : 0.04;
    // Sin saltos de ganancia (punto de falla 4): rampa de subida y caída exponencial a 0,0001.
    env.gain.setValueAtTime(0, time);
    env.gain.linearRampToValueAtTime(peak, time + 0.0015);
    env.gain.exponentialRampToValueAtTime(0.0001, time + decay);
    env.gain.setValueAtTime(0, time + decay);
    osc.connect(env).connect(engine.clickInput);
    osc.start(time);
    osc.stop(time + decay + 0.01);

    const c: Click = { time, osc, env };
    active.add(c);
    osc.onended = () => {
      osc.disconnect();
      env.disconnect();
      active.delete(c);
    };
  };

  const m: Metronome = {
    enabled: false,
    level: 1,
    onWindow(w) {
      for (const tick of ticksIn(w.fromTick, w.toTick, PPQ)) {
        // El count-in (ticks negativos) siempre suena, aunque el metrónomo esté apagado.
        if (!m.enabled && tick >= 0) continue;
        click(
          w.timeOf(tick),
          ((tick % TICKS_PER_BAR) + TICKS_PER_BAR) % TICKS_PER_BAR === 0,
          m.level,
        );
      }
    },
    onStop(time) {
      // Cancela los clicks programados que todavía no sonaron.
      for (const c of active) {
        if (c.time <= time) continue;
        c.env.gain.cancelScheduledValues(0);
        c.env.gain.setValueAtTime(0, time);
        c.osc.stop(time);
      }
    },
    dispose() {
      for (const c of active) {
        c.osc.onended = null;
        c.osc.disconnect();
        c.env.disconnect();
      }
      active.clear();
    },
  };
  return m;
}
