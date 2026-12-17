import { envTrace, graphDuration, hz, ms, type GraphPoint } from '../graph';
import { norm } from '../levels';
import { EXP, param, tuneSemis } from '../spec';
import { outputStage } from '../stages';
import { semi, type DrumModel, type DrumParams } from '../types';
import { adEnv, ENV_FLOOR, ENV_TAIL, sweep, velocityGain } from '../voice';

const simpleGraph = (p: DrumParams, label: string, attack = 0.0005) => ({
  kind: 'time' as const,
  duration: graphDuration(attack + p.decay! / 1000, 0.15),
  traces: [envTrace('decay', attack, p.decay! / 1000, 0.95, 0, label)],
  markers: [{ param: 'decay', t: attack + p.decay! / 1000, label: ms(p.decay! / 1000) }],
});

/** Rim: dos resonancias muy cortas (~450 Hz y ~1,7 kHz) + click, por highpass. */
export const rim: DrumModel = {
  id: 'rim',
  label: 'rim',
  params: [tuneSemis(), param('decay', 5, 80, 18, 'ms', EXP)],
  play(v, p, vel, semis) {
    const g = velocityGain(vel);
    const t = v.time;
    const r = semi(p.tune! + semis);
    const out = outputStage(v, norm('rim'));
    const hp = v.filter('highpass', 350, 0.7);
    hp.connect(out);
    const env = v.gain(0);
    const end = adEnv(env.gain, t, g, 0.0002, p.decay! / 1000);
    env.connect(hp);
    for (const [f, level] of [
      [455, 0.6],
      [1700, 0.4],
    ] as const) {
      const o = v.osc('sine', f * r);
      const lg = v.gain(level);
      o.connect(lg).connect(env);
      v.run(o, t, end);
    }
    const n = v.noise(t, t + 0.01);
    const nhp = v.filter('highpass', 2500);
    const ne = v.gain(0);
    adEnv(ne.gain, t, 0.3 * g, 0.0002, 0.004);
    n.connect(nhp).connect(ne).connect(hp);
  },
  graph: (p) => simpleGraph(p, `${hz(455 * semi(p.tune!))} + ${hz(1700 * semi(p.tune!))}`, 0.0002),
};

/** Cowbell: dos cuadradas (~540/800 Hz) → bandpass, envolvente de dos etapas. */
export const cowbell: DrumModel = {
  id: 'cowbell',
  label: 'cowbell',
  params: [tuneSemis(), param('decay', 50, 1200, 320, 'ms', EXP)],
  play(v, p, vel, semis) {
    const g = velocityGain(vel);
    const t = v.time;
    const r = semi(p.tune! + semis);
    const out = outputStage(v, norm('cowbell'));
    const env = v.gain(0);
    const decay = p.decay! / 1000;
    // Caída rápida al 35 % en 30 ms y después la cola.
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(g, t + 0.0008);
    env.gain.exponentialRampToValueAtTime(g * 0.35, t + 0.03);
    env.gain.exponentialRampToValueAtTime(g * 0.35 * ENV_FLOOR, t + 0.03 + decay);
    env.gain.linearRampToValueAtTime(0, t + 0.03 + decay + ENV_TAIL);
    const end = t + 0.03 + decay + ENV_TAIL;
    const sum = v.gain(0.5);
    for (const f of [540, 800]) {
      const o = v.osc('square', f * r);
      o.connect(sum);
      v.run(o, t, end);
    }
    const bp = v.filter('bandpass', 900 * r, 1.4);
    const hp = v.filter('highpass', 350, 0.7);
    sum.connect(bp).connect(hp).connect(env).connect(out);
  },
  graph(p) {
    const decay = p.decay! / 1000;
    const pts: GraphPoint[] = [
      [0, 0],
      [0.0008, 0.95],
      [0.03, 0.95 * 0.35],
    ];
    for (let i = 1; i <= 32; i++)
      pts.push([0.03 + (i / 32) * decay, 0.95 * 0.35 * ENV_FLOOR ** (i / 32)]);
    return {
      kind: 'time',
      duration: graphDuration(0.03 + decay, 0.2),
      traces: [
        {
          param: 'decay',
          points: pts,
          label: `${hz(540 * semi(p.tune!))} + ${hz(800 * semi(p.tune!))}`,
        },
      ],
      markers: [{ param: 'decay', t: 0.03 + decay, label: ms(decay) }],
    };
  },
};

/** Clave: seno de ~2,5 kHz muy corto. */
export const clave: DrumModel = {
  id: 'clave',
  label: 'clave',
  params: [tuneSemis(), param('decay', 10, 120, 40, 'ms', EXP)],
  play(v, p, vel, semis) {
    const g = velocityGain(vel);
    const t = v.time;
    const f = 2500 * semi(p.tune! + semis);
    const out = outputStage(v, norm('clave'));
    const o = v.osc('sine', f);
    sweep(o.frequency, t, f * 1.04, f, 0.004);
    const env = v.gain(0);
    const end = adEnv(env.gain, t, g, 0.0002, p.decay! / 1000);
    o.connect(env).connect(out);
    v.run(o, t, end);
  },
  graph: (p) => simpleGraph(p, hz(2500 * semi(p.tune!)), 0.0002),
};

/** Maracas y shaker: ruido por highpass; el shaker con ataque más lento. */
export const shaker: DrumModel = {
  id: 'shaker',
  label: 'shaker',
  params: [
    param('tune', 2000, 10000, 5000, 'Hz', EXP),
    param('decay', 15, 300, 45, 'ms', EXP),
    param('attack', 0.5, 80, 1, 'ms', EXP),
  ],
  play(v, p, vel, semis) {
    const g = velocityGain(vel);
    const t = v.time;
    const out = outputStage(v, norm('shaker'));
    const env = v.gain(0);
    const end = adEnv(env.gain, t, g, p.attack! / 1000, p.decay! / 1000);
    const n = v.noise(t, end);
    const hp = v.filter('highpass', p.tune! * semi(semis), 0.9);
    n.connect(hp).connect(env).connect(out);
  },
  graph(p) {
    const a = p.attack! / 1000;
    const g = simpleGraph(p, `hp ${hz(p.tune!)}`, a);
    g.traces.push({
      param: 'attack',
      points: [
        [0, 0],
        [a, 0.95],
      ],
    });
    return g;
  },
};
