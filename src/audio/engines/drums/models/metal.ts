import { graphDuration, ms, type SpectrumGraph } from '../graph';
import { norm } from '../levels';
import { EXP, param, tuneSemis } from '../spec';
import { outputStage } from '../stages';
import { semi, type DrumModel, type DrumParams } from '../types';
import type { VoiceBuilder } from '../voice';
import { adEnv, velocityGain } from '../voice';
import { burstEnv, burstPoints } from './snares';

/** Relación metálica clásica: 6 cuadradas inarmónicas. */
export const METAL_FREQS = [205.3, 304.4, 369.6, 522.7, 540, 800] as const;

/** Suma de las 6 cuadradas (pico ≤ 1), sonando de `start` a `stop`. */
export function metallic(v: VoiceBuilder, ratio: number, start: number, stop: number): GainNode {
  const sum = v.gain(1 / METAL_FREQS.length);
  for (const f of METAL_FREQS) {
    const o = v.osc('square', f * ratio);
    o.connect(sum);
    v.run(o, start, stop);
  }
  return sum;
}

/** Parciales visibles (fundamentales + armónicos impares de las cuadradas) pesados por el highpass. */
function metalPartials(ratio: number, hp: number, mult = 1): SpectrumGraph['partials'] {
  const out: SpectrumGraph['partials'] = [];
  for (const f0 of METAL_FREQS) {
    for (const h of [1, 3, 5, 7, 9, 11, 13, 15]) {
      const f = f0 * ratio * mult * h;
      if (f > 20000) break;
      const rolloff = f < hp ? (f / hp) ** 2 : 1;
      out.push({ f, a: (1 / h) * rolloff });
    }
  }
  return out;
}

const metalGraph = (
  p: DrumParams,
  ratio: number,
  lo: number,
  hi: number,
  noise?: number,
): SpectrumGraph => ({
  kind: 'spectrum',
  partials: metalPartials(ratio, lo),
  partialParam: 'tune',
  band: { lo, hi, param: 'tone' },
  noise: noise === undefined ? undefined : { a: noise, param: 'noise' },
  decay: { ms: p.decay!, param: 'decay' },
});

/**
 * Hi-hat: metálico → bandpass 10 kHz → highpass `tone`. Cerrado y abierto son la misma
 * receta con otro decay por defecto (y el mismo choke group en los kits).
 */
const makeHat = (id: 'hatClosed' | 'hatOpen', label: string, decay: number): DrumModel => ({
  id,
  label,
  params: [
    tuneSemis(),
    param('decay', 20, 1500, decay, 'ms', EXP),
    param('tone', 3000, 12000, 7000, 'Hz', EXP),
  ],
  play(v, p, vel, semis) {
    const g = velocityGain(vel);
    const t = v.time;
    const out = outputStage(v, norm(id));
    const env = v.gain(0);
    const end = adEnv(env.gain, t, g, 0.0005, p.decay! / 1000);
    const src = metallic(v, semi(p.tune! + semis), t, end);
    const bp = v.filter('bandpass', 10000, 0.8);
    const hp = v.filter('highpass', p.tone!, 0.7);
    src.connect(bp).connect(hp).connect(env).connect(out);
  },
  graph: (p) => metalGraph(p, semi(p.tune!), p.tone!, 16000),
});

export const hatClosed = makeHat('hatClosed', 'hat closed', 60);
export const hatOpen = makeHat('hatOpen', 'hat open', 450);

/** Platillo, crash o ride: fuente metálica + ruido; el ride es más tonal, el crash más ruidoso. */
export const cymbal: DrumModel = {
  id: 'cymbal',
  label: 'cymbal',
  params: [
    tuneSemis(),
    param('decay', 300, 4000, 1400, 'ms', EXP),
    param('tone', 1500, 10000, 4500, 'Hz', EXP),
    param('noise', 0, 100, 50, '%'),
  ],
  play(v, p, vel, semis) {
    const g = velocityGain(vel);
    const t = v.time;
    const out = outputStage(v, norm('cymbal'));
    const env = v.gain(0);
    const end = adEnv(env.gain, t, g, 0.002, p.decay! / 1000);
    const mix = v.gain(1);
    const noise = p.noise! / 100;

    const metal = metallic(v, semi(p.tune! + semis), t, end);
    const bp = v.filter('bandpass', Math.min(12000, p.tone! * 1.6), 0.6);
    const mg = v.gain(1 - noise * 0.75);
    metal.connect(bp).connect(mg).connect(mix);

    const n = v.noise(t, end);
    const ng = v.gain(noise * 0.6);
    n.connect(ng).connect(mix);

    const hp = v.filter('highpass', p.tone!, 0.7);
    mix.connect(hp).connect(env).connect(out);
  },
  graph: (p) => metalGraph(p, semi(p.tune!), p.tone!, 18000, p.noise! / 100),
};

/** Pandereta: parciales metálicos agudos + ruido, en tres sacudidas rápidas. */
export const tambourine: DrumModel = {
  id: 'tambourine',
  label: 'tambourine',
  params: [
    tuneSemis(),
    param('decay', 60, 800, 220, 'ms', EXP),
    param('tone', 4000, 14000, 8000, 'Hz', EXP),
  ],
  play(v, p, vel, semis) {
    const g = velocityGain(vel);
    const t = v.time;
    const out = outputStage(v, norm('tambourine'));
    const env = v.gain(0);
    const end = burstEnv(env.gain, t, g, 3, 0.014, p.decay! / 1000);
    const mix = v.gain(1);
    const metal = metallic(v, 2.6 * semi(p.tune! + semis), t, end);
    const bp = v.filter('bandpass', 9000, 0.9);
    metal.connect(bp).connect(mix);
    const n = v.noise(t, end);
    const ng = v.gain(0.5);
    n.connect(ng).connect(mix);
    const hp = v.filter('highpass', p.tone!, 0.7);
    mix.connect(hp).connect(env).connect(out);
  },
  graph(p) {
    const tail = p.decay! / 1000;
    return {
      kind: 'time',
      duration: graphDuration(0.042 + tail, 0.25),
      traces: [{ param: 'decay', points: burstPoints(3, 0.014, tail) }],
      markers: [
        { param: 'decay', t: 0.042 + tail, label: ms(tail) },
        { param: 'tone', t: 0, label: `tone ${(p.tone! / 1000).toFixed(1)} kHz` },
      ],
    };
  },
};
