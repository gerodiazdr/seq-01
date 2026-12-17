import { envTrace, graphDuration, hz, ms, type GraphPoint } from '../graph';
import { norm } from '../levels';
import { EXP, param } from '../spec';
import { outputStage } from '../stages';
import { semi, type DrumModel, type DrumParams } from '../types';
import type { VoiceBuilder } from '../voice';
import { adEnv, ENV_FLOOR, ENV_TAIL, sweep, velocityGain } from '../voice';

const snareParams = (tune: number, tone: number, snappy: number, decay: number) => [
  param('tune', 120, 280, tune, 'Hz', EXP),
  param('tone', 0, 100, tone, '%'),
  param('snappy', 0, 100, snappy, '%'),
  param('decay', 50, 500, decay, 'ms', EXP),
];

/** Mezcla cuerpo/ruido según `tone` (crossfade de potencia constante). */
function balance(p: DrumParams) {
  const x = (p.tone! / 100) * (Math.PI / 2);
  return { body: Math.cos(x), noise: Math.sin(x) * (0.35 + 0.65 * (p.snappy! / 100)) };
}

function snareGraph(p: DrumParams, noiseBase: number, noiseSpan: number) {
  const { body, noise } = balance(p);
  const nd = noiseBase + noiseSpan * (p.snappy! / 100);
  const dur = graphDuration(Math.max(p.decay! / 1000, nd), 0.3);
  return {
    kind: 'time' as const,
    duration: dur,
    traces: [
      envTrace('decay', 0.001, p.decay! / 1000, 0.1 + 0.85 * body, 0, `cuerpo ${hz(p.tune!)}`),
      envTrace('snappy', 0.001, nd, 0.1 + 0.85 * Math.min(1, noise), 0, 'ruido'),
    ],
    markers: [{ param: 'tone', t: 0, label: `tone ${Math.round(p.tone!)}%` }],
  };
}

function snareBody(
  v: VoiceBuilder,
  out: AudioNode,
  f: number,
  ratio: number,
  peak: number,
  decay: number,
  drop: number,
) {
  const t = v.time;
  const env = v.gain(0);
  const end = adEnv(env.gain, t, peak, 0.001, decay);
  env.connect(out);
  for (const [mult, level] of [
    [1, 0.62],
    [ratio, 0.38],
  ] as const) {
    const o = v.osc('triangle', f * mult);
    if (drop > 1) sweep(o.frequency, t, f * mult * drop, f * mult, 0.012);
    const g = v.gain(level);
    o.connect(g).connect(env);
    v.run(o, t, end);
  }
}

/** Snare estilo 808: dos triángulos (~180/330 Hz) + ruido por highpass. */
export const snareBoom: DrumModel = {
  id: 'snareBoom',
  label: 'snare boom',
  params: snareParams(180, 45, 60, 140),
  play(v, p, vel, semis) {
    const g = velocityGain(vel);
    const t = v.time;
    const f = p.tune! * semi(semis);
    const out = outputStage(v, norm('snareBoom'));
    const { body, noise } = balance(p);
    snareBody(v, out, f, 1.83, g * body, p.decay! / 1000, 1);

    const nd = 0.08 + 0.22 * (p.snappy! / 100);
    const n = v.noise(t, t + nd + 0.02);
    const hp = v.filter('highpass', 1600 * semi(semis), 0.7);
    const env = v.gain(0);
    adEnv(env.gain, t, g * noise, 0.001, nd);
    n.connect(hp).connect(env).connect(out);
  },
  graph: (p) => snareGraph(p, 0.08, 0.22),
};

/** Snare estilo 909: más brillante, con caída de pitch y ruido más largo y presente. */
export const snarePunch: DrumModel = {
  id: 'snarePunch',
  label: 'snare punch',
  params: snareParams(190, 55, 70, 160),
  play(v, p, vel, semis) {
    const g = velocityGain(vel);
    const t = v.time;
    const f = p.tune! * semi(semis);
    const out = outputStage(v, norm('snarePunch'));
    const { body, noise } = balance(p);
    snareBody(v, out, f, 1.78, g * body, p.decay! / 1000, 1.35);

    const nd = 0.12 + 0.25 * (p.snappy! / 100);
    const n = v.noise(t, t + nd + 0.02);
    const hp = v.filter('highpass', 1900 * semi(semis), 0.7);
    const presence = v.filter('peaking', 6000, 0.8);
    presence.gain.value = 6;
    const env = v.gain(0);
    adEnv(env.gain, t, g * noise * 1.2, 0.001, nd);
    n.connect(hp).connect(presence).connect(env).connect(out);
  },
  graph: (p) => snareGraph(p, 0.12, 0.25),
};

/**
 * Programa ráfagas (como el clap) en un AudioParam sin escalones: cada ráfaga sube
 * en 1 ms y cae a un 8 %, y después viene la cola. Devuelve cuándo llega a 0.
 */
export function burstEnv(
  param: AudioParam,
  t0: number,
  peak: number,
  bursts: number,
  spacing: number,
  tail: number,
): number {
  param.setValueAtTime(0, t0);
  for (let i = 0; i < bursts; i++) {
    const ti = t0 + i * spacing;
    param.linearRampToValueAtTime(peak, ti + 0.001);
    param.exponentialRampToValueAtTime(peak * 0.08, ti + spacing * 0.95);
  }
  const tt = t0 + bursts * spacing;
  param.linearRampToValueAtTime(peak * 0.75, tt + 0.001);
  param.exponentialRampToValueAtTime(peak * 0.75 * ENV_FLOOR, tt + 0.001 + tail);
  param.linearRampToValueAtTime(0, tt + 0.001 + tail + ENV_TAIL);
  return tt + 0.001 + tail + ENV_TAIL;
}

export function burstPoints(bursts: number, spacing: number, tail: number): GraphPoint[] {
  const pts: GraphPoint[] = [[0, 0]];
  for (let i = 0; i < bursts; i++) {
    pts.push([i * spacing + 0.001, 0.95], [i * spacing + spacing * 0.95, 0.08]);
  }
  const tt = bursts * spacing;
  for (let i = 0; i <= 32; i++)
    pts.push([tt + 0.001 + (i / 32) * tail, 0.7 * ENV_FLOOR ** (i / 32)]);
  return pts;
}

/** Clap: ruido por bandpass ~1,1 kHz en 3 ráfagas de ~10 ms + cola. */
export const clap: DrumModel = {
  id: 'clap',
  label: 'clap',
  params: [
    param('tone', 600, 2400, 1150, 'Hz', EXP),
    param('decay', 60, 800, 240, 'ms', EXP),
    param('spread', 4, 20, 10, 'ms'),
  ],
  play(v, p, vel, semis) {
    const g = velocityGain(vel);
    const t = v.time;
    const out = outputStage(v, norm('clap'));
    const env = v.gain(0);
    const end = burstEnv(env.gain, t, g, 3, p.spread! / 1000, p.decay! / 1000);
    const n = v.noise(t, end);
    const bp = v.filter('bandpass', p.tone! * semi(semis), 1.8);
    const hp = v.filter('highpass', 400);
    n.connect(bp).connect(hp).connect(env).connect(out);
  },
  graph(p) {
    const spacing = p.spread! / 1000;
    const tail = p.decay! / 1000;
    const pts = burstPoints(3, spacing, tail);
    const split = pts.findIndex(([t]) => t >= 3 * spacing);
    return {
      kind: 'time',
      duration: graphDuration(3 * spacing + tail, 0.25),
      traces: [
        { param: 'spread', points: pts.slice(0, split + 1), label: `${p.spread!.toFixed(0)} ms` },
        { param: 'decay', points: pts.slice(split) },
      ],
      markers: [
        { param: 'decay', t: 3 * spacing + tail, label: ms(tail) },
        { param: 'tone', t: 0, label: `tone ${hz(p.tone!)}` },
      ],
    };
  },
};
