import { envTrace, graphDuration, hline, hz, ms, sweepTrace } from '../graph';
import { norm } from '../levels';
import { EXP, param } from '../spec';
import { outputStage } from '../stages';
import { semi, type DrumModel } from '../types';
import { adEnv, sweep, velocityGain } from '../voice';

/** Kick largo y redondo (estilo 808): seno con caída de pitch de ~50 ms y "boom" largo. */
export const kickBoom: DrumModel = {
  id: 'kickBoom',
  label: 'kick boom',
  params: [
    param('tune', 35, 80, 49, 'Hz', EXP),
    param('decay', 100, 2500, 700, 'ms', EXP),
    param('pitch', 0, 36, 16, 'st', { step: 1 }),
    param('click', 0, 100, 15, '%'),
    param('drive', 0, 100, 0, '%'),
  ],
  play(v, p, vel, semis) {
    const g = velocityGain(vel);
    const t = v.time;
    const f = p.tune! * semi(semis);
    const out = outputStage(v, norm('kickBoom'), p.drive! / 100);

    const body = v.osc('sine', f);
    sweep(body.frequency, t, f * semi(p.pitch!), f, 0.016);
    const amp = v.gain(0);
    const end = adEnv(amp.gain, t, g, 0.001, p.decay! / 1000);
    body.connect(amp).connect(out);
    v.run(body, t, end);

    if (p.click! > 0) {
      const n = v.noise(t, t + 0.015);
      const bp = v.filter('bandpass', 3500, 0.8);
      const env = v.gain(0);
      adEnv(env.gain, t, 0.6 * g * (p.click! / 100), 0.0003, 0.007);
      n.connect(bp).connect(env).connect(out);
    }
  },
  graph(p) {
    const dur = graphDuration(p.decay! / 1000, 0.4);
    const top = p.tune! * semi(p.pitch!);
    return {
      kind: 'time',
      duration: dur,
      traces: [
        hline('tune', 0.22, dur, `tune ${hz(p.tune!)}`),
        sweepTrace('pitch', top, p.tune!, 0.016, Math.min(dur, 0.25), 0.22, 0.85, hz(top)),
        envTrace('decay', 0.001, p.decay! / 1000),
        envTrace('click', 0.0003, 0.007, 0.15 + 0.6 * (p.click! / 100)),
      ],
      markers: [{ param: 'decay', t: p.decay! / 1000, label: ms(p.decay! / 1000) }],
    };
  },
};

/** Kick seco con barrido rápido y click (estilo 909). */
export const kickPunch: DrumModel = {
  id: 'kickPunch',
  label: 'kick punch',
  params: [
    param('tune', 40, 80, 52, 'Hz', EXP),
    param('attack', 0, 100, 55, '%'),
    param('decay', 100, 1500, 420, 'ms', EXP),
    param('pitch', 0, 48, 24, 'st', { step: 1 }),
    param('drive', 0, 100, 35, '%'),
  ],
  play(v, p, vel, semis) {
    const g = velocityGain(vel);
    const t = v.time;
    const f = p.tune! * semi(semis);
    const out = outputStage(v, norm('kickPunch'), p.drive! / 100);

    const body = v.osc('sine', f);
    sweep(body.frequency, t, f * semi(p.pitch!), f, 0.009);
    const amp = v.gain(0);
    const end = adEnv(amp.gain, t, g, 0.001, p.decay! / 1000);
    body.connect(amp).connect(out);
    v.run(body, t, end);

    const click = (p.attack! / 100) * g;
    if (click > 0) {
      const imp = v.impulse(t);
      const hp = v.filter('highpass', 1200);
      const ig = v.gain(0.9 * click);
      imp.connect(hp).connect(ig).connect(out);
      const n = v.noise(t, t + 0.01);
      const bp = v.filter('bandpass', 5000, 0.9);
      const env = v.gain(0);
      adEnv(env.gain, t, 0.45 * click, 0.0002, 0.005);
      n.connect(bp).connect(env).connect(out);
    }
  },
  graph(p) {
    const dur = graphDuration(p.decay! / 1000, 0.4);
    const top = p.tune! * semi(p.pitch!);
    return {
      kind: 'time',
      duration: dur,
      traces: [
        hline('tune', 0.22, dur, `tune ${hz(p.tune!)}`),
        sweepTrace('pitch', top, p.tune!, 0.009, Math.min(dur, 0.2), 0.22, 0.85, hz(top)),
        envTrace('decay', 0.001, p.decay! / 1000),
        envTrace('attack', 0.0002, 0.005, 0.15 + 0.8 * (p.attack! / 100)),
      ],
      markers: [{ param: 'decay', t: p.decay! / 1000, label: ms(p.decay! / 1000) }],
    };
  },
};
