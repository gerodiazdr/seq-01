import { envTrace, graphDuration, hline, hz, ms, sweepTrace } from '../graph';
import { norm } from '../levels';
import { EXP, param } from '../spec';
import { outputStage } from '../stages';
import { semi, type DrumModel, type DrumParams } from '../types';
import type { VoiceBuilder } from '../voice';
import { adEnv, sweep, velocityGain } from '../voice';

function toneBody(
  v: VoiceBuilder,
  out: AudioNode,
  f: number,
  pitch: number,
  tau: number,
  peak: number,
  decay: number,
) {
  const t = v.time;
  const o = v.osc('sine', f);
  sweep(o.frequency, t, f * semi(pitch), f, tau);
  const env = v.gain(0);
  const end = adEnv(env.gain, t, peak, 0.001, decay);
  o.connect(env).connect(out);
  v.run(o, t, end);
}

function drumGraph(p: DrumParams, tau: number, extra?: 'noise') {
  const dur = graphDuration(p.decay! / 1000, 0.3);
  const top = p.tune! * semi(p.pitch!);
  const traces = [
    hline('tune', 0.22, dur, `tune ${hz(p.tune!)}`),
    sweepTrace('pitch', top, p.tune!, tau, Math.min(dur, tau * 6), 0.22, 0.6, hz(top)),
    envTrace('decay', 0.001, p.decay! / 1000),
  ];
  if (extra === 'noise') traces.push(envTrace('noise', 0.0005, 0.05, 0.1 + 0.6 * (p.noise! / 100)));
  return {
    kind: 'time' as const,
    duration: dur,
    traces,
    markers: [{ param: 'decay', t: p.decay! / 1000, label: ms(p.decay! / 1000) }],
  };
}

/** Tom: seno con caída de pitch leve y algo de ruido. */
export const tom: DrumModel = {
  id: 'tom',
  label: 'tom',
  params: [
    param('tune', 50, 320, 120, 'Hz', EXP),
    param('decay', 80, 1500, 380, 'ms', EXP),
    param('pitch', 0, 24, 5, 'st', { step: 1 }),
    param('noise', 0, 100, 15, '%'),
  ],
  play(v, p, vel, semis) {
    const g = velocityGain(vel);
    const t = v.time;
    const f = p.tune! * semi(semis);
    const out = outputStage(v, norm('tom'));
    toneBody(v, out, f, p.pitch!, 0.035, g, p.decay! / 1000);
    if (p.noise! > 0) {
      const n = v.noise(t, t + 0.08);
      const lp = v.filter('lowpass', Math.min(12000, f * 8), 0.7);
      const env = v.gain(0);
      adEnv(env.gain, t, 0.5 * g * (p.noise! / 100), 0.0005, 0.05);
      n.connect(lp).connect(env).connect(out);
    }
  },
  graph: (p) => drumGraph(p, 0.035, 'noise'),
};

/** Conga: más aguda, sin ruido, más corta y con un golpe de "slap". */
export const conga: DrumModel = {
  id: 'conga',
  label: 'conga',
  params: [
    param('tune', 120, 520, 260, 'Hz', EXP),
    param('decay', 40, 600, 170, 'ms', EXP),
    param('pitch', 0, 12, 3, 'st', { step: 1 }),
  ],
  play(v, p, vel, semis) {
    const g = velocityGain(vel);
    const t = v.time;
    const f = p.tune! * semi(semis);
    const out = outputStage(v, norm('conga'));
    toneBody(v, out, f, p.pitch!, 0.015, g, p.decay! / 1000);
    const imp = v.impulse(t);
    const bp = v.filter('bandpass', Math.min(8000, f * 2.5), 2);
    const ig = v.gain(0.5 * g);
    imp.connect(bp).connect(ig).connect(out);
  },
  graph: (p) => drumGraph(p, 0.015),
};
