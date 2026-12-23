/**
 * Display de LADDER (spec §5.4, §9): en MAIN, el flujo de la voz (osciladores → mix →
 * ladder → amp, con el lazo de feedback) y la curva del filtro; en cada página, su gráfica:
 * las formas de los osciladores, los niveles de la mezcla, la curva con la pendiente, las
 * envolventes (repetidas si están en loop), la voz, los LFO y las rutas de MOD.
 */
import { ladderDb, pulseWidth, shapeValue } from '../../audio/engines/ladder/dsp';
import {
  LADDER_LFO_WAVES,
  LADDER_SLOPES,
  MOD_DESTS,
  MOD_SOURCES,
} from '../../audio/engines/ladder/params';
import { color } from '../palette';

const MONO = "'JetBrains Mono Variable', 'JetBrains Mono', monospace";

export type LadderInfo = {
  page: string;
  p: Record<string, number>;
  /** [F-EG, A-EG, corte (0–1, log), notas mantenidas] del worklet. */
  levels: readonly number[];
  colorOf: (id: string) => string;
};

type Box = { x0: number; y0: number; x1: number; y1: number };

const v = (info: LadderInfo, id: string, def = 0) => info.p[id] ?? def;
const hz = (f: number) => (f >= 1000 ? `${(f / 1000).toFixed(1)} kHz` : `${Math.round(f)} Hz`);

function label(c: CanvasRenderingContext2D, text: string, x: number, y: number, col: string) {
  c.fillStyle = col;
  c.fillText(text, x, y);
}

/** Curva del ladder con la pendiente elegida (y el corte movido por la F-EG, punteado). */
function drawFilter(c: CanvasRenderingContext2D, b: Box, info: LadderInfo) {
  const cutoff = v(info, 'cutoff', 2000);
  const k = (v(info, 'reso', 10) / 100) * 4.4;
  const tap = Math.round(v(info, 'slope', 3));
  const X = (f: number) => b.x0 + (Math.log(f / 20) / Math.log(1000)) * (b.x1 - b.x0);
  const Y = (db: number) => b.y0 + ((18 - Math.max(-48, Math.min(18, db))) / 66) * (b.y1 - b.y0);
  c.strokeStyle = color.displayLine;
  c.lineWidth = 1;
  c.beginPath();
  c.moveTo(b.x0, Math.round(Y(0)) + 0.5);
  c.lineTo(b.x1, Math.round(Y(0)) + 0.5);
  c.stroke();
  c.fillStyle = color.displayInk2;
  c.textAlign = 'center';
  for (const [f, t] of [
    [100, '100'],
    [1000, '1k'],
    [10000, '10k'],
  ] as const)
    c.fillText(t, X(f), b.y1 + 10);
  c.textAlign = 'left';
  const curve = (fc: number, col: string, dashed: boolean) => {
    c.strokeStyle = col;
    c.lineWidth = dashed ? 1 : 1.8;
    c.setLineDash(dashed ? [3, 3] : []);
    c.beginPath();
    for (let i = 0; i <= 140; i++) {
      const f = 20 * 1000 ** (i / 140);
      const y = Y(ladderDb(f, fc, k, tap));
      if (i) c.lineTo(X(f), y);
      else c.moveTo(X(f), y);
    }
    c.stroke();
    c.setLineDash([]);
  };
  // El corte de ahora llega del worklet (con envolvente, key track y MOD).
  const live = 20 * 1000 ** Math.min(1, Math.max(0, info.levels[2] ?? -1));
  if ((info.levels[1] ?? 0) > 0.001 && Math.abs(Math.log2(live / cutoff)) > 0.05)
    curve(live, color.displayInk2, true);
  curve(cutoff, info.colorOf('cutoff'), false);
  label(c, `cutoff ${hz(cutoff)}`, b.x0 + 4, b.y0 + 8, info.colorOf('cutoff'));
  label(c, `reso ${Math.round(v(info, 'reso', 10))}%`, b.x0 + 4, b.y0 + 20, info.colorOf('reso'));
  label(c, LADDER_SLOPES[tap] ?? '24 dB', b.x0 + 4, b.y0 + 32, info.colorOf('slope'));
}

/** MAIN: el flujo de la voz, con el lazo de feedback de la salida del amp al mixer. */
function drawFlow(c: CanvasRenderingContext2D, b: Box, info: LadderInfo) {
  const ae = info.levels[1] ?? 0;
  const fe = info.levels[0] ?? 0;
  const midY = (b.y0 + b.y1) / 2;
  const box = (x: number, y: number, w: number, t: string, lit: number, col: string) => {
    c.strokeStyle = lit > 0.02 ? col : color.displayLine;
    c.lineWidth = 1;
    c.strokeRect(x + 0.5, y + 0.5, w, 18);
    if (lit > 0.02) {
      c.globalAlpha *= 0.25 + 0.75 * Math.min(1, lit);
      c.fillStyle = col;
      c.fillRect(x + 1, y + 1, w - 1, 17);
      c.globalAlpha /= 0.25 + 0.75 * Math.min(1, lit);
      c.fillStyle = color.display;
    } else c.fillStyle = color.displayInk;
    c.fillText(t, x + 5, y + 13);
  };
  const arrow = (x0: number, y0: number, x1: number, y1: number) => {
    c.strokeStyle = color.displayInk2;
    c.beginPath();
    c.moveTo(x0, y0);
    c.lineTo(x1, y1);
    c.stroke();
    c.beginPath();
    c.moveTo(x1 - 4, y1 - 3);
    c.lineTo(x1, y1);
    c.lineTo(x1 - 4, y1 + 3);
    c.stroke();
  };
  const srcs: [string, number][] = [
    ['osc 1', v(info, 'osc1Level', 80)],
    ['osc 2', v(info, 'osc2Level')],
    ['sub', v(info, 'subLevel')],
    ['noise', v(info, 'noise')],
  ];
  const x0 = b.x0;
  srcs.forEach(([t, level], i) => {
    const y = b.y0 + 4 + i * 24;
    box(x0, y, 50, t, (level / 100) * ae, color.orange);
    arrow(x0 + 51, y + 9, x0 + 74, midY);
  });
  const mixX = x0 + 76;
  box(mixX, midY - 9, 36, 'mix', ae, color.blue);
  arrow(mixX + 37, midY, mixX + 54, midY);
  const ladX = mixX + 56;
  box(ladX, midY - 9, 52, 'ladder', Math.max(fe, ae * 0.5), color.green);
  arrow(ladX + 53, midY, ladX + 70, midY);
  const ampX = ladX + 72;
  box(ampX, midY - 9, 36, 'amp', ae, color.yellow);
  arrow(ampX + 37, midY, ampX + 56, midY);
  label(c, 'out', ampX + 58, midY + 4, color.displayInk2);
  // Lazo de feedback: de la salida del amp, por abajo, de vuelta al mix.
  const fb = v(info, 'feedback');
  c.strokeStyle = fb > 0 ? info.colorOf('feedback') : color.displayLine;
  c.setLineDash(fb > 0 ? [] : [2, 3]);
  c.beginPath();
  const yb = midY + 26;
  c.moveTo(ampX + 18, midY + 10);
  c.lineTo(ampX + 18, yb);
  c.lineTo(mixX + 18, yb);
  c.lineTo(mixX + 18, midY + 12);
  c.stroke();
  c.setLineDash([]);
  label(
    c,
    `feedback ${Math.round(fb)}%`,
    mixX + 24,
    yb + 12,
    fb > 0 ? info.colorOf('feedback') : color.displayInk2,
  );
  label(c, `drive ${Math.round(v(info, 'drive'))}%`, ladX, midY - 16, info.colorOf('drive'));
}

function drawOsc(c: CanvasRenderingContext2D, b: Box, info: LadderInfo) {
  const half = (b.x1 - b.x0 - 16) / 2;
  const sync = v(info, 'sync') >= 0.5;
  for (const [n, x0] of [
    [1, b.x0],
    [2, b.x0 + half + 16],
  ] as const) {
    const wave = v(info, `wave${n}`, 2);
    const mid = (b.y0 + b.y1) / 2 + 4;
    const amp = (b.y1 - b.y0) * 0.32;
    c.strokeStyle = color.displayLine;
    c.beginPath();
    c.moveTo(x0, mid + 0.5);
    c.lineTo(x0 + half, mid + 0.5);
    c.stroke();
    c.strokeStyle = info.colorOf(`wave${n}`);
    c.lineWidth = 1.8;
    c.beginPath();
    // Dos ciclos; el osc 2 con sync se resetea con cada ciclo del 1 (relación de 1,5).
    for (let i = 0; i <= 200; i++) {
      const t = (i / 200) * 2;
      const ph = n === 2 && sync ? ((t % 1) * 1.5) % 1 : t % 1;
      const y = mid - shapeValue(wave, ph) * amp;
      if (i) c.lineTo(x0 + (i / 200) * half, y);
      else c.moveTo(x0, y);
    }
    c.stroke();
    c.lineWidth = 1;
    const oct = Math.round(v(info, `oct${n}`));
    const extra =
      n === 2
        ? ` · ${Math.round(v(info, 'semi2'))} st ${Math.round(v(info, 'fine2'))} ct${sync ? ' · sync' : ''}`
        : '';
    const pw = wave > 3 ? ` · pw ${Math.round(pulseWidth(wave) * 100)}%` : '';
    label(
      c,
      `osc ${n} · oct ${oct > 0 ? '+' : ''}${oct}${pw}${extra}`,
      x0,
      b.y0 + 8,
      info.colorOf(`wave${n}`),
    );
  }
  label(c, `drift ${Math.round(v(info, 'drift'))}%`, b.x0, b.y1 + 10, info.colorOf('drift'));
}

function drawMix(c: CanvasRenderingContext2D, b: Box, info: LadderInfo) {
  const bars: [string, string][] = [
    ['osc1Level', 'osc 1'],
    ['osc2Level', 'osc 2'],
    ['subLevel', `sub ${Math.round(v(info, 'subOct')) ? '−2' : '−1'}`],
    ['noise', 'noise'],
    ['feedback', 'feedback'],
  ];
  const w = (b.x1 - b.x0) / bars.length;
  bars.forEach(([id, t], i) => {
    const x = b.x0 + i * w + 8;
    const hgt = (v(info, id) / 100) * (b.y1 - b.y0 - 20);
    c.strokeStyle = color.displayLine;
    c.strokeRect(x + 0.5, b.y0 + 12.5, w - 16, b.y1 - b.y0 - 20);
    c.fillStyle = info.colorOf(id);
    c.fillRect(x + 1, b.y1 - 8 - hgt, w - 17, hgt);
    label(c, t, x, b.y1 + 4, info.colorOf(id));
    label(c, `${Math.round(v(info, id))}`, x, b.y0 + 8, color.displayInk2);
  });
}

/** Envolvente con delay; en loop se repite delay → attack → decay. */
function drawEnv(c: CanvasRenderingContext2D, b: Box, info: LadderInfo, pre: 'f' | 'a') {
  const d = Math.max(0, v(info, `${pre}Delay`, 1) - 1) / 1000;
  const a = Math.max(0.001, v(info, `${pre}Attack`, 2) / 1000);
  const dec = Math.max(0.001, v(info, `${pre}Decay`, 400) / 1000);
  const s = v(info, `${pre}Sustain`, pre === 'a' ? 100 : 0) / 100;
  const r = Math.max(0.001, v(info, `${pre}Release`, 200) / 1000);
  const loop = v(info, `${pre}Loop`) >= 0.5;
  const cycle = d + a + dec;
  const hold = loop ? cycle * 2.2 : Math.max(0.15, cycle * 0.5);
  const total = (loop ? 0 : d + a + dec) + hold + r;
  const X = (t: number) => b.x0 + (t / total) * (b.x1 - b.x0);
  const Y = (val: number) => b.y1 - val * (b.y1 - b.y0 - 14);
  c.strokeStyle = info.colorOf(`${pre}Decay`);
  c.lineWidth = 1.8;
  c.beginPath();
  c.moveTo(X(0), Y(0));
  let t = 0;
  let val = 0;
  const seg = (dur: number, f: (x: number) => number) => {
    for (let i = 1; i <= 24; i++) {
      const x = i / 24;
      val = f(x);
      c.lineTo(X(t + x * dur), Y(val));
    }
    t += dur;
  };
  const run = () => {
    if (d > 0) {
      c.lineTo(X(t + d), Y(val));
      t += d;
    }
    const from = val;
    seg(a, (x) => from + ((1 - from) * (1 - Math.exp(-x * 3))) / (1 - Math.exp(-3)));
    seg(dec, (x) => s + (1 - s) * Math.exp(-x * 4.6));
  };
  if (loop) {
    while (t + cycle <= hold) run();
    c.lineTo(X(hold), Y(val));
    t = hold;
  } else {
    run();
    c.lineTo(X(t + hold), Y(s));
    t += hold;
    val = s;
  }
  const from = val;
  seg(r, (x) => from * Math.exp(-x * 6.9));
  c.stroke();
  c.lineWidth = 1;
  label(
    c,
    `${pre === 'f' ? 'F-EG' : 'A-EG'}${loop ? ' · loop' : ''}`,
    b.x0,
    b.y0 + 8,
    info.colorOf(`${pre}Decay`),
  );
  const now = info.levels[pre === 'f' ? 0 : 1] ?? 0;
  c.fillStyle = color.displayInk;
  c.fillRect(b.x1 - 6, Y(now) - 1, 6, 2);
}

function drawLfos(c: CanvasRenderingContext2D, b: Box, info: LadderInfo) {
  const half = (b.x1 - b.x0 - 16) / 2;
  for (const [n, x0] of [
    [1, b.x0],
    [2, b.x0 + half + 16],
  ] as const) {
    const wave = Math.round(v(info, `lfo${n}Wave`));
    const mid = (b.y0 + b.y1) / 2 + 4;
    const amp = (b.y1 - b.y0) * 0.3;
    c.strokeStyle = info.colorOf(`lfo${n}Wave`);
    c.lineWidth = 1.8;
    c.beginPath();
    let held = 0;
    for (let i = 0; i <= 160; i++) {
      const p = ((i / 160) * 2) % 1;
      if (wave === 4 && i % 40 === 0) held = Math.sin(i * 12.9898) * 0.9;
      const y =
        wave === 1
          ? p < 0.5
            ? 1
            : -1
          : wave === 2
            ? 2 * p - 1
            : wave === 3
              ? 1 - 2 * p
              : wave === 4
                ? held
                : 1 - 4 * Math.abs(p - 0.5);
      if (i) c.lineTo(x0 + (i / 160) * half, mid - y * amp);
      else c.moveTo(x0, mid - y * amp);
    }
    c.stroke();
    c.lineWidth = 1;
    const sync = Math.round(v(info, `lfo${n}Sync`));
    const rate = sync ? `sync` : `${v(info, `lfo${n}Rate`, 1).toFixed(2)} Hz`;
    label(
      c,
      `lfo ${n} · ${LADDER_LFO_WAVES[wave] ?? 'tri'} · ${rate}${v(info, `lfo${n}Reset`) >= 0.5 ? ' · key' : ''}`,
      x0,
      b.y0 + 8,
      info.colorOf(`lfo${n}Wave`),
    );
  }
}

function drawMod(c: CanvasRenderingContext2D, b: Box, info: LadderInfo) {
  const rows: [string, string, number][] = [];
  for (const n of [1, 2]) {
    const src = Math.round(v(info, `mod${n}Src`));
    if (!src) continue;
    rows.push([
      MOD_SOURCES[src] ?? '',
      MOD_DESTS[Math.round(v(info, `mod${n}Dst`, 4))] ?? '',
      v(info, `mod${n}Amt`),
    ]);
  }
  if (v(info, 'vibrato') > 0) rows.push(['lfo 1', 'pitch (vibrato)', v(info, 'vibrato')]);
  if (!rows.length) {
    c.textAlign = 'center';
    label(
      c,
      'sin rutas · src 1 elige la fuente',
      (b.x0 + b.x1) / 2,
      (b.y0 + b.y1) / 2,
      color.displayInk2,
    );
    c.textAlign = 'left';
    return;
  }
  rows.forEach(([src, dst, amt], i) => {
    const y = b.y0 + 14 + i * 32;
    const col = info.colorOf(i === 2 ? 'vibrato' : `mod${i + 1}Amt`);
    c.strokeStyle = color.displayInk2;
    c.strokeRect(b.x0 + 0.5, y - 10.5, 70, 18);
    label(c, src, b.x0 + 6, y + 2, color.displayInk);
    c.strokeStyle = col;
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(b.x0 + 74, y - 1);
    c.lineTo(b.x0 + 150, y - 1);
    c.stroke();
    c.lineWidth = 1;
    const mid = b.x0 + 112;
    c.fillStyle = col;
    c.fillRect(Math.min(mid, mid + (amt / 100) * 34), y + 4, Math.abs((amt / 100) * 34), 3);
    c.strokeStyle = color.displayInk2;
    c.strokeRect(b.x0 + 154.5, y - 10.5, 110, 18);
    label(c, dst, b.x0 + 160, y + 2, color.displayInk);
    label(c, `${amt > 0 ? '+' : ''}${Math.round(amt)}%`, b.x0 + 272, y + 2, col);
  });
}

function drawVoice(c: CanvasRenderingContext2D, b: Box, info: LadderInfo) {
  const duo = Math.round(v(info, 'voices')) === 1;
  const held = Math.round(info.levels[3] ?? 0);
  label(c, duo ? 'DUO · una nota por oscilador' : 'MONO', b.x0, b.y0 + 10, info.colorOf('voices'));
  const prio = ['última', 'grave', 'aguda'][Math.round(v(info, 'priority'))] ?? 'última';
  label(
    c,
    duo ? 'la más grave en el osc 1 · la tercera roba la más vieja' : `prioridad: ${prio}`,
    b.x0,
    b.y0 + 26,
    color.displayInk2,
  );
  const g = v(info, 'glide', 1);
  label(
    c,
    g > 1.05
      ? `glide ${Math.round(g)} ms · ${Math.round(v(info, 'glideMode')) ? 'siempre' : 'legato'}`
      : 'glide off',
    b.x0,
    b.y0 + 44,
    info.colorOf('glide'),
  );
  label(c, `notas apretadas: ${held}`, b.x0, b.y0 + 62, color.displayInk2);
  label(
    c,
    `volume ${v(info, 'volume', -6).toFixed(1)} dB`,
    b.x0,
    b.y0 + 80,
    info.colorOf('volume'),
  );
}

export function drawLadder(
  c: CanvasRenderingContext2D,
  w: number,
  h: number,
  info: LadderInfo,
  alpha: number,
): void {
  c.globalAlpha = alpha;
  c.font = `10px ${MONO}`;
  c.textAlign = 'left';
  const b: Box = { x0: 12, y0: 6, x1: w - 12, y1: h - 18 };
  switch (info.page) {
    case 'MAIN': {
      drawFlow(c, { ...b, x1: 340 }, info);
      drawFilter(c, { x0: 380, y0: b.y0, x1: w - 12, y1: b.y1 }, info);
      break;
    }
    case 'OSC':
      drawOsc(c, b, info);
      break;
    case 'MIX':
      drawMix(c, b, info);
      break;
    case 'FILTER':
      drawFilter(c, b, info);
      break;
    case 'F-EG':
      drawEnv(c, b, info, 'f');
      break;
    case 'A-EG':
      drawEnv(c, b, info, 'a');
      break;
    case 'LFO':
      drawLfos(c, b, info);
      break;
    case 'MOD':
      drawMod(c, b, info);
      break;
    default:
      drawVoice(c, b, info);
  }
  c.globalAlpha = 1;
}

export type MainSlotsInfo = {
  /** Etiqueta de cada ranura (o null si está vacía). */
  slots: (string | null)[];
  /** El parámetro que se está fijando. */
  placing: string;
};

/** `Mod+F`: las 8 ranuras de la MAIN propia, con los colores de los encoders. */
export function drawMainSlots(
  c: CanvasRenderingContext2D,
  w: number,
  _h: number,
  info: MainSlotsInfo,
  encoderColor: (i: number) => string,
  alpha: number,
): void {
  c.globalAlpha = alpha;
  c.textAlign = 'left';
  c.font = `10px ${MONO}`;
  label(c, 'FIJAR EN LA MAIN PROPIA', 12, 16, color.displayInk2);
  c.font = `700 22px ${MONO}`;
  label(c, info.placing, 12, 42, color.orange);
  c.font = `10px ${MONO}`;
  const bw = (w - 24 - 3 * 8) / 4;
  info.slots.forEach((s, i) => {
    const x = 12 + (i % 4) * (bw + 8);
    const y = 62 + Math.floor(i / 4) * 34;
    c.strokeStyle = encoderColor(i);
    c.lineWidth = s ? 1.5 : 1;
    c.setLineDash(s ? [] : [3, 3]);
    c.strokeRect(x + 0.5, y + 0.5, bw, 28);
    c.setLineDash([]);
    label(c, `${i < 4 ? i + 5 : `⇧${i + 1}`}`, x + 6, y + 12, encoderColor(i));
    label(c, s ?? 'vacía', x + 6, y + 24, s ? color.displayInk : color.displayInk2);
  });
  c.globalAlpha = 1;
}
