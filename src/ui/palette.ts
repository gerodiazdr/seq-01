/**
 * Paleta para el código que dibuja (canvas del display, SVG calculado).
 * Espejo de src/ui/tokens.css; palette.test.ts verifica que coincidan.
 */
export const color = {
  bg: '#D9D9D6',
  body: '#EDEDEA',
  panel: '#F7F7F5',
  ink: '#121212',
  ink2: '#6B6B67',
  line: '#C4C4BF',
  cell: '#EDEDEA',
  cellBeat: '#E4E4E0',
  meterOff: '#DCDCD8',
  display: '#0B0B0B',
  displayInk: '#F2F2F2',
  displayInk2: '#8A8A86',
  displayLine: '#333331',
  displayDot: '#262626',
  orange: '#FF5A1F',
  blue: '#2E6BFF',
  green: '#1FB35C',
  yellow: '#FFC21A',
  violet: '#8A6CFF',
  cyan: '#19B8D1',
  magenta: '#E0359B',
  gray: '#8C8C88',
  rec: '#FF3B30',
  orangeTint: '#FFD3C2',
  white: '#FFFFFF',
} as const;

export const GROUP_IDS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'] as const;
export type GroupId = (typeof GROUP_IDS)[number];

export const groupColor: Record<GroupId, string> = {
  A: color.orange,
  B: color.blue,
  C: color.green,
  D: color.yellow,
  E: color.violet,
  F: color.cyan,
  G: color.magenta,
  H: color.gray,
};

const ENCODER_COLORS = [color.orange, color.blue, color.green, color.yellow] as const;

/** Color de un encoder según su posición (0–7); del 5 al 8 se repiten. */
export function encoderColor(index: number): string {
  return ENCODER_COLORS[((index % 4) + 4) % 4]!;
}
