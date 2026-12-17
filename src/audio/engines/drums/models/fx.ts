import { envTrace, graphDuration, hz, ms, rampTrace, type GraphPoint } from '../graph';
import { norm } from '../levels';
import { EXP, param, tuneSemis } from '../spec';
import { crushCurve } from '../shapers';
import { outputStage } from '../stages';
import { semi, type DrumModel } from '../types';
import { adEnv, ENV_FLOOR, sweep, velocityGain } from '../voice';
import { metallic } from './metal';

const MAX_F = 16000;

/** Zap: seno con barrido exponencial de agudo a grave. */
export const zap: DrumModel = {
  id: 'zap',
  label: 'zap',
  params: [
    tuneSemis(24),
    param('decay', 30, 800, 160, 'ms', EXP),
    param('pitch', 12, 72, 52, 'st', { step: 1 }),
  ],
  play(v, p, vel, semis) {
    const g = velocityGain(vel);
    const t = v.time;
    const end = 80 * semi(p.tune! + semis);
    const start = Math.min(MAX_F, end * semi(p.pitch!));
    const decay = p.decay! / 1000;
    const out = outputStage(v, norm('zap'));
    const o = v.osc('sine', start);
    o.frequency.setValueAtTime(start, t);
    o.frequency.exponentialRampToValueAtTime(end, t + decay);
    const env = v.gain(0);
    const stop = adEnv(env.gain, t, g, 0.001, decay);
    o.connect(env).connect(out);
    v.run(o, t, stop);
  },
  graph(p) {
    const decay = p.decay! / 1000;
    const end = 80 * semi(p.tune!);
    const start = Math.min(MAX_F, end * semi(p.pitch!));
    return {
      kind: 'time',
      duration: graphDuration(decay, 0.15),
      traces: [
        rampTrace('pitch', start, end, decay, 0.15, 0.85, hz(start)),
        envTrace('decay', 0.001, decay, 0.6),
      ],
      markers: [{ param: 'tune', t: decay, label: hz(end) }],
    };
  },
};

function sweepModel(id: 'riser' | 'downlifter', label: string, rising: boolean): DrumModel {
  return {
    id,
    label,
    params: [
      tuneSemis(24),
      param('decay', 300, 3000, 1400, 'ms', EXP),
      param('reso', 1, 12, 4, 'x'),
    ],
    play(v, p, vel, semis) {
      const g = velocityGain(vel);
      const t = v.time;
      const decay = p.decay! / 1000;
      const r = semi(p.tune! + semis);
      const [lo, hi] = [250 * r, Math.min(MAX_F, 7000 * r)];
      const out = outputStage(v, norm(id));
      const bp = v.filter('bandpass', rising ? lo : hi, p.reso!);
      bp.frequency.setValueAtTime(rising ? lo : hi, t);
      bp.frequency.exponentialRampToValueAtTime(rising ? hi : lo, t + decay);
      const env = v.gain(0);
      let end: number;
      if (rising) {
        // Crece hasta el final y corta con una rampa corta.
        env.gain.setValueAtTime(0, t);
        env.gain.linearRampToValueAtTime(g * ENV_FLOOR, t + 0.002);
        env.gain.exponentialRampToValueAtTime(g, t + decay);
        env.gain.linearRampToValueAtTime(0, t + decay + 0.02);
        end = t + decay + 0.02;
      } else {
        end = adEnv(env.gain, t, g, 0.005, decay);
      }
      const n = v.noise(t, end);
      n.connect(bp).connect(env).connect(out);
    },
    graph(p) {
      const decay = p.decay! / 1000;
      const r = semi(p.tune!);
      const [lo, hi] = [250 * r, Math.min(MAX_F, 7000 * r)];
      const env: GraphPoint[] = [];
      for (let i = 0; i <= 40; i++) {
        const x = i / 40;
        env.push([x * decay, rising ? 0.9 * ENV_FLOOR ** (1 - x) : 0.9 * ENV_FLOOR ** x]);
      }
      if (rising) env.push([decay + 0.02, 0]);
      return {
        kind: 'time',
        duration: graphDuration(decay, 0.4),
        traces: [
          rampTrace(
            'tune',
            rising ? lo : hi,
            rising ? hi : lo,
            decay,
            0.1,
            0.95,
            hz(rising ? hi : lo),
          ),
          { param: 'decay', points: env },
        ],
        markers: [{ param: 'decay', t: decay, label: ms(decay) }],
      };
    },
  };
}

/** Riser: ruido por bandpass que sube y crece. */
export const riser = sweepModel('riser', 'riser', true);
/** Downlifter: ruido por bandpass que baja y se apaga. */
export const downlifter = sweepModel('downlifter', 'downlifter', false);

/** Impacto: sub de ~40 Hz + ruido por lowpass + click. */
export const impact: DrumModel = {
  id: 'impact',
  label: 'impact',
  params: [
    param('tune', 25, 80, 42, 'Hz', EXP),
    param('decay', 300, 3000, 1300, 'ms', EXP),
    param('tone', 300, 8000, 2000, 'Hz', EXP),
  ],
  play(v, p, vel, semis) {
    const g = velocityGain(vel);
    const t = v.time;
    const f = p.tune! * semi(semis);
    const decay = p.decay! / 1000;
    const out = outputStage(v, norm('impact'));
    const sub = v.osc('sine', f);
    sweep(sub.frequency, t, f * 1.5, f, 0.05);
    const se = v.gain(0);
    const end = adEnv(se.gain, t, 0.8 * g, 0.002, decay);
    sub.connect(se).connect(out);
    v.run(sub, t, end);
    const n = v.noise(t, end);
    const lp = v.filter('lowpass', p.tone!, 0.7);
    const ne = v.gain(0);
    adEnv(ne.gain, t, 0.5 * g, 0.001, decay * 0.35);
    n.connect(lp).connect(ne).connect(out);
    const imp = v.impulse(t);
    const ig = v.gain(0.4 * g);
    imp.connect(ig).connect(out);
  },
  graph(p) {
    const decay = p.decay! / 1000;
    return {
      kind: 'time',
      duration: graphDuration(decay, 0.5),
      traces: [
        envTrace('decay', 0.002, decay, 0.85, 0, `sub ${hz(p.tune!)}`),
        envTrace('tone', 0.001, decay * 0.35, 0.55, 0, `ruido ${hz(p.tone!)}`),
      ],
      markers: [{ param: 'decay', t: decay, label: ms(decay) }],
    };
  },
};

/** Sub drop: seno que cae de grave a muy grave en un segundo largo. */
export const subDrop: DrumModel = {
  id: 'subDrop',
  label: 'sub drop',
  params: [
    param('tune', 25, 60, 32, 'Hz', EXP),
    param('decay', 300, 2500, 1300, 'ms', EXP),
    param('pitch', 12, 36, 24, 'st', { step: 1 }),
  ],
  play(v, p, vel, semis) {
    const g = velocityGain(vel);
    const t = v.time;
    const f = p.tune! * semi(semis);
    const top = f * semi(p.pitch!);
    const decay = p.decay! / 1000;
    const out = outputStage(v, norm('subDrop'));
    const o = v.osc('sine', top);
    o.frequency.setValueAtTime(top, t);
    o.frequency.exponentialRampToValueAtTime(f, t + decay * 0.8);
    const env = v.gain(0);
    const end = adEnv(env.gain, t, g, 0.005, decay);
    o.connect(env).connect(out);
    v.run(o, t, end);
  },
  graph(p) {
    const decay = p.decay! / 1000;
    const top = p.tune! * semi(p.pitch!);
    return {
      kind: 'time',
      duration: graphDuration(decay, 0.5),
      traces: [
        rampTrace('pitch', top, p.tune!, decay * 0.8, 0.15, 0.85, hz(top)),
        envTrace('decay', 0.005, decay, 0.6),
      ],
      markers: [{ param: 'tune', t: decay * 0.8, label: hz(p.tune!) }],
    };
  },
};

/** Blip: tono corto con un salto de quinta (glitch). `tone` mezcla seno y cuadrada. */
export const blip: DrumModel = {
  id: 'blip',
  label: 'blip',
  params: [tuneSemis(24), param('decay', 20, 300, 70, 'ms', EXP), param('tone', 0, 100, 40, '%')],
  play(v, p, vel, semis) {
    const g = velocityGain(vel);
    const t = v.time;
    const f = 1800 * semi(p.tune! + semis);
    const out = outputStage(v, norm('blip'));
    const env = v.gain(0);
    const end = adEnv(env.gain, t, g, 0.0005, p.decay! / 1000);
    env.connect(out);
    const sq = p.tone! / 100;
    for (const [type, level] of [
      ['sine', 1 - sq],
      ['square', sq * 0.5],
    ] as const) {
      if (level <= 0) continue;
      const o = v.osc(type, f);
      o.frequency.setValueAtTime(f, t);
      o.frequency.setValueAtTime(f * 1.5, t + 0.018);
      const lg = v.gain(level);
      o.connect(lg).connect(env);
      v.run(o, t, end);
    }
  },
  graph: (p) => ({
    kind: 'time',
    duration: graphDuration(p.decay! / 1000, 0.12),
    traces: [
      envTrace('decay', 0.0005, p.decay! / 1000, 0.95, 0, `${hz(1800 * semi(p.tune!))} → ×1.5`),
    ],
    markers: [{ param: 'decay', t: p.decay! / 1000, label: ms(p.decay! / 1000) }],
  }),
};

/** Percusión de bits: cuadrada corta con caída de pitch y reducción de bits. */
export const bitPerc: DrumModel = {
  id: 'bitPerc',
  label: 'bit perc',
  params: [
    tuneSemis(24),
    param('decay', 20, 400, 110, 'ms', EXP),
    param('bits', 2, 8, 4, '', { step: 1 }),
  ],
  play(v, p, vel, semis) {
    const g = velocityGain(vel);
    const t = v.time;
    const f = 320 * semi(p.tune! + semis);
    const out = outputStage(v, norm('bitPerc'));
    const o = v.osc('square', f);
    sweep(o.frequency, t, f * 2, f, 0.01);
    const env = v.gain(0);
    const end = adEnv(env.gain, t, g, 0.0005, p.decay! / 1000);
    const crush = v.shaper(crushCurve(p.bits!), 'none');
    const lp = v.filter('lowpass', 9000);
    o.connect(env).connect(crush).connect(lp).connect(out);
    v.run(o, t, end);
  },
  graph(p) {
    // La envolvente en escalones muestra la reducción de bits.
    const decay = p.decay! / 1000;
    const levels = 2 ** (p.bits! - 1);
    const pts: GraphPoint[] = [[0, 0]];
    for (let i = 0; i <= 48; i++) {
      const x = i / 48;
      const v = Math.round(ENV_FLOOR ** x * levels) / levels;
      pts.push([0.0005 + x * decay, 0.95 * v]);
    }
    return {
      kind: 'time',
      duration: graphDuration(decay, 0.15),
      traces: [{ param: 'bits', points: pts, label: `${p.bits} bits` }],
      markers: [{ param: 'decay', t: decay, label: ms(decay) }],
    };
  },
};

/** Ráfaga de ruido filtrado; `tune` es la frecuencia del filtro y `reso` su resonancia. */
export const noiseBurst: DrumModel = {
  id: 'noiseBurst',
  label: 'noise burst',
  params: [
    param('tune', 200, 16000, 3000, 'Hz', EXP),
    param('decay', 30, 1500, 260, 'ms', EXP),
    param('reso', 0.5, 15, 1.5, 'x', EXP),
  ],
  play(v, p, vel, semis) {
    const g = velocityGain(vel);
    const t = v.time;
    const out = outputStage(v, norm('noiseBurst'));
    const env = v.gain(0);
    const end = adEnv(env.gain, t, g, 0.001, p.decay! / 1000);
    const n = v.noise(t, end);
    const bp = v.filter('bandpass', p.tune! * semi(semis), p.reso!);
    n.connect(bp).connect(env).connect(out);
  },
  graph: (p) => ({
    kind: 'time',
    duration: graphDuration(p.decay! / 1000, 0.15),
    traces: [envTrace('decay', 0.001, p.decay! / 1000, 0.95, 0, `bp ${hz(p.tune!)}`)],
    markers: [{ param: 'decay', t: p.decay! / 1000, label: ms(p.decay! / 1000) }],
  }),
};

/** Crash invertido: crece de forma exponencial y corta en seco (con una rampa corta). */
export const reverseCrash: DrumModel = {
  id: 'reverseCrash',
  label: 'reverse crash',
  params: [
    tuneSemis(),
    param('decay', 300, 1800, 1100, 'ms', EXP),
    param('tone', 1500, 10000, 4000, 'Hz', EXP),
  ],
  play(v, p, vel, semis) {
    const g = velocityGain(vel);
    const t = v.time;
    const decay = p.decay! / 1000;
    const out = outputStage(v, norm('reverseCrash'));
    const env = v.gain(0);
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(g * ENV_FLOOR, t + 0.002);
    env.gain.exponentialRampToValueAtTime(g, t + decay);
    env.gain.linearRampToValueAtTime(0, t + decay + 0.012);
    const end = t + decay + 0.012;
    const mix = v.gain(1);
    const metal = metallic(v, semi(p.tune! + semis), t, end);
    const mg = v.gain(0.5);
    metal.connect(mg).connect(mix);
    const n = v.noise(t, end);
    const ng = v.gain(0.45);
    n.connect(ng).connect(mix);
    const hp = v.filter('highpass', p.tone!, 0.7);
    mix.connect(hp).connect(env).connect(out);
  },
  graph(p) {
    const decay = p.decay! / 1000;
    const pts: GraphPoint[] = [];
    for (let i = 0; i <= 40; i++) pts.push([(i / 40) * decay, 0.95 * ENV_FLOOR ** (1 - i / 40)]);
    pts.push([decay + 0.012, 0]);
    return {
      kind: 'time',
      duration: graphDuration(decay, 0.4),
      traces: [{ param: 'decay', points: pts, label: `hp ${hz(p.tone!)}` }],
      markers: [{ param: 'decay', t: decay, label: ms(decay) }],
    };
  },
};
