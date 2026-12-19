/** Página KEYS de los encoders (Q en el modo KEYS): escala, acordes y arpegiador. */
import type { ParamSpec } from '../audio/params';
import { NOTE_NAMES, SCALE_LABEL } from '../sequencer/scales';
import { update } from './project';
import { ARP_MODES, RATES, SCALES, type KeysSettings } from './projectModel';

const CHORDS = ['off', 'triad', 'seventh'] as const;
const ARP_LABEL = {
  off: 'off',
  up: 'up',
  down: 'down',
  upDown: 'up-down',
  random: 'random',
  asPlayed: 'tocado',
};

const page = 'KEYS';
const spec = (
  p: Omit<ParamSpec, 'curve' | 'page' | 'unit'> & { unit?: ParamSpec['unit'] },
): ParamSpec => ({
  curve: 'lin',
  page,
  unit: '',
  ...p,
});
const opts = (id: string, label: string, options: readonly string[]): ParamSpec =>
  spec({ id, label, min: 0, max: options.length - 1, default: 0, step: 1, options });

export const KEYS_PARAMS: readonly ParamSpec[] = [
  opts(
    'scale',
    'scale',
    SCALES.map((s) => SCALE_LABEL[s]),
  ),
  opts('root', 'root', NOTE_NAMES),
  opts('chord', 'chord', ['off', 'tríada', 'séptima']),
  opts(
    'arp',
    'arp',
    ARP_MODES.map((m) => ARP_LABEL[m]),
  ),
  { ...opts('rate', 'rate', RATES), default: RATES.indexOf('1/16') },
  spec({ id: 'octaves', label: 'octaves', min: 1, max: 3, default: 1, step: 1 }),
  spec({ id: 'gate', label: 'gate', min: 5, max: 100, default: 50, step: 1, unit: '%' }),
  opts('latch', 'latch', ['off', 'on']),
];

export function readKeysParam(k: KeysSettings, id: string): number {
  switch (id) {
    case 'scale':
      return SCALES.indexOf(k.scale);
    case 'root':
      return k.root;
    case 'chord':
      return CHORDS.indexOf(k.chord);
    case 'arp':
      return ARP_MODES.indexOf(k.arp.mode);
    case 'rate':
      return RATES.indexOf(k.arp.rate);
    case 'octaves':
      return k.arp.octaves;
    case 'gate':
      return k.arp.gate;
    case 'latch':
      return k.arp.latch ? 1 : 0;
    default:
      return 0;
  }
}

/** Cambia un ajuste de KEYS (se guarda con el proyecto; no entra en el undo, como el tempo). */
export function writeKeysParam(id: string, value: number): void {
  const v = Math.round(value);
  update(
    (d) => {
      const k = d.keys;
      if (id === 'scale') k.scale = SCALES[v] ?? 'off';
      else if (id === 'root') k.root = Math.max(0, Math.min(11, v));
      else if (id === 'chord') k.chord = CHORDS[v] ?? 'off';
      else if (id === 'arp') k.arp.mode = ARP_MODES[v] ?? 'off';
      else if (id === 'rate') k.arp.rate = RATES[v] ?? '1/16';
      else if (id === 'octaves') k.arp.octaves = Math.max(1, Math.min(3, v)) as 1 | 2 | 3;
      else if (id === 'gate') k.arp.gate = Math.max(5, Math.min(100, v));
      else if (id === 'latch') k.arp.latch = v >= 1;
    },
    { history: false },
  );
}
