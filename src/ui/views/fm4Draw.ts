/** Display de FM4: diagrama del algoritmo (cajas que "respiran") y envolvente del operador. */
import { ALGORITHMS } from '../../audio/engines/fm4/params';
import { noteName } from '../../audio/params';
import { color } from '../palette';

const MONO = "'JetBrains Mono Variable', 'JetBrains Mono', monospace";
const LETTERS = ['A', 'B', 'C', 'D'] as const;
const BOX_W = 44;
const BOX_H = 28;

export type Fm4Info = {
  algorithm: number;
  /** Nivel real de cada operador (0–1, del worklet a ~30 Hz). */
  levels: readonly number[];
  feedback: readonly number[];
  /** Operador cuya envolvente se dibuja (0–3). */
  op: number;
  env: { attack: number; decay: number; sustain: number; release: number };
  envColors: { attack: string; decay: string; sustain: string; release: string };
};

/** Profundidad de cada operador: 0 los que salen, n+1 los que modulan a uno de profundidad n. */
export function opDepths(algorithm: number): number[] {
  const a = ALGORITHMS[algorithm - 1] ?? ALGORITHMS[0]!;
  const depth = [-1, -1, -1, -1];
  for (const c of a.carriers) depth[c] = 0;
  for (let pass = 0; pass < 4; pass++) {
    a.mods.forEach((mods, target) => {
      if (depth[target]! < 0) return;
      for (const m of mods) depth[m] = Math.max(depth[m]!, depth[target]! + 1);
    });
  }
  return depth.map((d) => Math.max(0, d));
}

/** Posición de cada caja (arriba a la izquierda) en el área del diagrama. */
export function opLayout(algorithm: number, x0: number, bottom: number): [number, number][] {
  const depths = opDepths(algorithm);
  const rows = new Map<number, number[]>();
  depths.forEach((d, op) => rows.set(d, [...(rows.get(d) ?? []), op]));
  const pos: [number, number][] = [
    [0, 0],
    [0, 0],
    [0, 0],
    [0, 0],
  ];
  for (const [d, ops] of rows) {
    ops.forEach((op, i) => (pos[op] = [x0 + i * 72, bottom - BOX_H - d * 42]));
  }
  return pos;
}

export function drawFm4(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  info: Fm4Info,
  alpha: number,
): void {
  ctx.globalAlpha = alpha;
  const algo = ALGORITHMS[info.algorithm - 1] ?? ALGORITHMS[0]!;
  const outY = h - 26;
  const pos = opLayout(info.algorithm, 24, outY - 10);

  ctx.strokeStyle = color.displayInk;
  ctx.fillStyle = color.displayInk;
  ctx.lineWidth = 1.5;
  // Flechas modulador → modulado.
  algo.mods.forEach((mods, target) => {
    for (const m of mods) {
      const [mx, my] = pos[m]!;
      const [tx, ty] = pos[target]!;
      const x1 = mx + BOX_W / 2;
      const y1 = my + BOX_H;
      const x2 = tx + BOX_W / 2;
      const y2 = ty;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2 - 2);
      ctx.stroke();
      const ang = Math.atan2(y2 - y1, x2 - x1);
      ctx.beginPath();
      ctx.moveTo(x2, y2);
      ctx.lineTo(x2 - 6 * Math.cos(ang - 0.5), y2 - 6 * Math.sin(ang - 0.5));
      ctx.lineTo(x2 - 6 * Math.cos(ang + 0.5), y2 - 6 * Math.sin(ang + 0.5));
      ctx.closePath();
      ctx.fill();
    }
  });
  // Salida.
  const xs = algo.carriers.map((c) => pos[c]![0] + BOX_W / 2);
  ctx.beginPath();
  for (const c of algo.carriers) {
    const [cx, cy] = pos[c]!;
    ctx.moveTo(cx + BOX_W / 2, cy + BOX_H);
    ctx.lineTo(cx + BOX_W / 2, outY);
  }
  ctx.moveTo(Math.min(...xs), outY);
  ctx.lineTo(Math.max(...xs) + 40, outY);
  ctx.stroke();
  ctx.fillStyle = color.displayInk2;
  ctx.font = `10px ${MONO}`;
  ctx.fillText('out', Math.max(...xs) + 46, outY + 4);

  // Cajas: borde más claro y barra según el nivel real del operador.
  for (let op = 0; op < 4; op++) {
    const [x, y] = pos[op]!;
    const lvl = Math.min(1, info.levels[op] ?? 0);
    ctx.fillStyle = color.display;
    ctx.fillRect(x, y, BOX_W, BOX_H);
    ctx.strokeStyle =
      op === info.op ? color.displayInk : lvl > 0.01 ? color.displayInk : color.displayInk2;
    ctx.lineWidth = op === info.op ? 2 : 1;
    ctx.strokeRect(x + 0.5, y + 0.5, BOX_W - 1, BOX_H - 1);
    ctx.fillStyle = color.displayInk;
    ctx.font = `${op === info.op ? '600 ' : ''}11px ${MONO}`;
    ctx.fillText(LETTERS[op]!, x + 7, y + 16);
    ctx.fillRect(x + 6, y + 20, Math.max(0, (BOX_W - 12) * lvl), 3);
    if ((info.feedback[op] ?? 0) > 0) {
      ctx.strokeStyle = color.displayInk2;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x + BOX_W, y + 8);
      ctx.lineTo(x + BOX_W + 10, y + 8);
      ctx.lineTo(x + BOX_W + 10, y + 22);
      ctx.lineTo(x + BOX_W + 4, y + 22);
      ctx.stroke();
      ctx.fillStyle = color.displayInk2;
      ctx.font = `10px ${MONO}`;
      ctx.fillText('fb', x + BOX_W + 14, y + 18);
    }
  }
  // El número de algoritmo ya está en el encabezado del display: acá taparía las cajas de arriba.
  ctx.font = `10px ${MONO}`;

  // Envolvente ADSR del operador.
  const ex0 = 330;
  const ex1 = w - 12;
  const ey0 = 16;
  const ey1 = outY;
  const { attack, decay, sustain, release } = info.env;
  const hold = 0.25;
  const total = attack + decay + hold * Math.max(attack + decay, 0.2) + release;
  const X = (t: number) => ex0 + (t / total) * (ex1 - ex0);
  const Y = (v: number) => ey1 - v * (ey1 - ey0);
  const tA = attack;
  const tD = tA + decay;
  const tS = tD + hold * Math.max(attack + decay, 0.2);
  ctx.strokeStyle = color.displayLine;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(ex0, ey1 + 0.5);
  ctx.lineTo(ex1, ey1 + 0.5);
  ctx.stroke();
  const seg = (c: string, pts: [number, number][]) => {
    ctx.strokeStyle = c;
    ctx.lineWidth = 2;
    ctx.beginPath();
    pts.forEach(([t, v], i) => (i ? ctx.lineTo(X(t), Y(v)) : ctx.moveTo(X(t), Y(v))));
    ctx.stroke();
  };
  const curve = (t0: number, t1: number, v0: number, v1: number): [number, number][] =>
    Array.from({ length: 24 }, (_, i) => {
      const x = i / 23;
      return [t0 + x * (t1 - t0), v1 + (v0 - v1) * Math.exp(-x * 5)];
    });
  seg(info.envColors.attack, [
    [0, 0],
    [tA, 1],
  ]);
  seg(info.envColors.decay, curve(tA, tD, 1, sustain));
  seg(info.envColors.sustain, [
    [tD, sustain],
    [tS, sustain],
  ]);
  seg(info.envColors.release, curve(tS, total, sustain, 0));
  ctx.fillStyle = color.displayInk;
  for (const [t, v] of [
    [tA, 1],
    [tD, sustain],
    [tS, sustain],
  ] as const) {
    ctx.beginPath();
    ctx.arc(X(t), Y(v), 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = color.displayInk2;
  ctx.textAlign = 'right';
  ctx.fillText(`envolvente · op ${LETTERS[info.op]}`, ex1, 10);
  ctx.textAlign = 'left';
  ctx.globalAlpha = 1;
}

export type MiniKeysInfo = {
  octave: number;
  held: readonly number[];
  chord: string | null;
  voices: number | null;
  color: string;
  /** Escala activa (clases de altura) y su tónica, o null en cromático. */
  scale?: Set<number> | null;
  root?: number;
  scaleLabel?: string | null;
};

/** Mini teclado del modo KEYS (abajo del display): octava, notas sostenidas, acorde y voces. */
export function drawMiniKeys(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  k: MiniKeysInfo,
  alpha: number,
): void {
  ctx.globalAlpha = alpha;
  const y = h - 22;
  ctx.fillStyle = color.display;
  ctx.fillRect(0, y - 4, w, 26);
  const base = (k.octave + 2) * 12;
  ctx.font = `10px ${MONO}`;
  ctx.fillStyle = color.displayInk2;
  ctx.textBaseline = 'middle';
  const label = k.scaleLabel
    ? `${k.scaleLabel} · OCT ${k.octave}`
    : `OCT ${k.octave} · ${noteName(base)}–${noteName(base + 17)}`;
  ctx.fillText(label, 0, y + 11);
  const x0 = ctx.measureText(label).width + 12;
  const whites = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17];
  const blacks = [1, 3, 6, 8, 10, 13, 15];
  whites.forEach((i, n) => {
    ctx.fillStyle = k.held.includes(base + i) ? k.color : color.displayInk;
    ctx.fillRect(x0 + n * 19, y, 18, 22);
  });
  blacks.forEach((i) => {
    const n = whites.indexOf(i - 1) + 1;
    ctx.fillStyle = k.held.includes(base + i) ? k.color : color.display;
    ctx.fillRect(x0 + n * 19 - 6, y, 12, 13);
  });
  // La escala sobre el teclado: un punto en cada nota de la escala (la tónica, en color).
  if (k.scale) {
    const dot = (cx: number, cy: number, pc: number) => {
      if (!k.scale!.has(pc)) return;
      ctx.fillStyle = pc === k.root ? k.color : color.displayInk2;
      ctx.beginPath();
      ctx.arc(cx, cy, pc === k.root ? 3 : 2, 0, Math.PI * 2);
      ctx.fill();
    };
    whites.forEach((i, n) => dot(x0 + n * 19 + 9, y + 17, (base + i) % 12));
    blacks.forEach((i) => dot(x0 + (whites.indexOf(i - 1) + 1) * 19, y + 8, (base + i) % 12));
  }
  let x = x0 + whites.length * 19 + 12;
  if (k.chord) {
    ctx.fillStyle = color.displayInk;
    ctx.fillText(k.chord, x, y + 11);
    x += ctx.measureText(k.chord).width + 12;
  }
  if (k.voices !== null) {
    ctx.fillStyle = color.displayInk2;
    ctx.fillText(`${k.voices} de 8 voces`, x, y + 11);
  }
  ctx.textBaseline = 'alphabetic';
  ctx.globalAlpha = 1;
}
