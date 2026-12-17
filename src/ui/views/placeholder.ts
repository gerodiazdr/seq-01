/**
 * Datos de muestra de la Fase 0, solo para ver el layout con contenido.
 * Desde la Fase 2 los reemplazan los kits, los presets y el schema real de cada engine.
 */
import type { ParamSpec } from '../../audio/params';
import type { GroupId } from '../palette';

export type PlaceholderGroup = {
  id: GroupId;
  name: string;
  engine: string;
  /** Lo que muestra el browser junto a la cantidad de sonidos. */
  kind: 'drums' | 'presets' | 'fx' | '';
  sounds: string[];
};

export const PLACEHOLDER_GROUPS: PlaceholderGroup[] = [
  {
    id: 'A',
    name: 'BOOM',
    engine: 'drum',
    kind: 'drums',
    sounds: [
      'kick',
      'kick long',
      'snare',
      'clap',
      'closed hat',
      'open hat',
      'rim',
      'cowbell',
      'low tom',
      'mid tom',
      'hi tom',
      'cymbal',
      'clave',
      'maracas',
      'low conga',
      'hi conga',
    ],
  },
  {
    id: 'B',
    name: 'PUNCH',
    engine: 'drum',
    kind: 'drums',
    sounds: [
      'kick',
      'kick drive',
      'snare',
      'snare tight',
      'clap',
      'clap room',
      'closed hat',
      'open hat',
      'rim',
      'low tom',
      'mid tom',
      'hi tom',
      'crash',
      'ride',
      'shaker',
      'tambourine',
    ],
  },
  {
    id: 'C',
    name: 'FM4',
    engine: 'fm4',
    kind: 'presets',
    sounds: [
      'e-piano',
      'bell',
      'glass',
      'fm bass',
      'sub bass',
      'pluck',
      'brass stab',
      'marimba',
      'metal perc',
      'fm zap',
    ],
  },
  {
    id: 'D',
    name: 'SUBTRACT',
    engine: 'subtract',
    kind: 'presets',
    sounds: ['acid bass', 'reese bass', 'square lead', 'soft pad', 'chord stab', 'sub'],
  },
  {
    id: 'E',
    name: 'EXTRAS',
    engine: 'drum',
    kind: 'fx',
    sounds: [
      'zap',
      'riser',
      'downlifter',
      'impact',
      'sub drop',
      'blip',
      'bit perc',
      'noise burst',
      'reverse crash',
    ],
  },
  { id: 'F', name: 'vacío', engine: '', kind: '', sounds: [] },
  { id: 'G', name: 'vacío', engine: '', kind: '', sounds: [] },
  { id: 'H', name: 'vacío', engine: '', kind: '', sounds: [] },
];

const p = (spec: Omit<ParamSpec, 'curve'> & { curve?: ParamSpec['curve'] }): ParamSpec => ({
  curve: 'lin',
  ...spec,
});

/** Parámetros de muestra para los encoders (forma de un kick). */
export const PLACEHOLDER_PARAMS: ParamSpec[] = [
  p({
    id: 'tune',
    label: 'tune',
    min: 30,
    max: 120,
    default: 55,
    curve: 'exp',
    unit: 'Hz',
    page: 'MAIN',
  }),
  p({ id: 'attack', label: 'attack', min: 0, max: 100, default: 62, unit: '%', page: 'MAIN' }),
  p({
    id: 'decay',
    label: 'decay',
    min: 50,
    max: 2000,
    default: 340,
    curve: 'exp',
    unit: 'ms',
    page: 'MAIN',
  }),
  p({
    id: 'pitch',
    label: 'pitch',
    min: 0,
    max: 36,
    default: 14,
    step: 1,
    unit: 'st',
    page: 'MAIN',
  }),
  p({ id: 'drive', label: 'drive', min: 0, max: 100, default: 18, unit: '%', page: 'MAIN' }),
  p({ id: 'level', label: 'level', min: -60, max: 6, default: -3, unit: 'dB', page: 'MAIN' }),
  p({
    id: 'pan',
    label: 'pan',
    min: -50,
    max: 50,
    default: 0,
    step: 1,
    unit: 'pan',
    page: 'MAIN',
    bipolar: true,
  }),
  p({ id: 'sendA', label: 'send A', min: 0, max: 100, default: 12, unit: '%', page: 'MAIN' }),
  p({ id: 'sendB', label: 'send B', min: 0, max: 100, default: 0, unit: '%', page: 'SEND' }),
  p({
    id: 'choke',
    label: 'choke',
    min: 0,
    max: 8,
    default: 0,
    step: 1,
    unit: '',
    page: 'SEND',
    options: ['off', '1', '2', '3', '4', '5', '6', '7', '8'],
  }),
];
