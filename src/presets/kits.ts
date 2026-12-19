/** Kits de fábrica como datos. Todos los sonidos son sintetizados. */
import type { DrumModelId } from '../audio/engines/drums';

export type KitSound = {
  name: string;
  model: DrumModelId;
  params?: Record<string, number>;
  /** dB. */
  level?: number;
  pan?: number;
  choke?: number;
};

export type Kit = { id: string; name: string; kind: 'drums' | 'fx'; sounds: KitSound[] };

/** BOOM: kit redondo y largo (kick sub, snare sub). */
export const KIT_BOOM: Kit = {
  id: 'boom',
  name: 'BOOM',
  kind: 'drums',
  sounds: [
    {
      name: 'kick',
      model: 'kickBoom',
      params: { tune: 49, decay: 650, pitch: 16, click: 15 },
      level: -1,
    },
    {
      name: 'kick long',
      model: 'kickBoom',
      params: { tune: 45, decay: 1600, pitch: 14, click: 8, drive: 15 },
      level: -2,
    },
    { name: 'snare', model: 'snareBoom', level: -4 },
    { name: 'clap', model: 'clap', params: { tone: 1100, decay: 260, spread: 10 }, level: -5 },
    {
      name: 'closed hat',
      model: 'hatClosed',
      params: { decay: 55, tone: 7000 },
      level: -11,
      pan: 8,
      choke: 1,
    },
    {
      name: 'open hat',
      model: 'hatOpen',
      params: { decay: 480, tone: 7000 },
      level: -9,
      pan: 8,
      choke: 1,
    },
    { name: 'rim', model: 'rim', level: -9, pan: -6 },
    { name: 'cowbell', model: 'cowbell', level: -12, pan: -10 },
    {
      name: 'low tom',
      model: 'tom',
      params: { tune: 80, decay: 500, pitch: 4, noise: 12 },
      level: -5,
      pan: -15,
    },
    {
      name: 'mid tom',
      model: 'tom',
      params: { tune: 120, decay: 420, pitch: 4, noise: 12 },
      level: -5,
    },
    {
      name: 'hi tom',
      model: 'tom',
      params: { tune: 165, decay: 360, pitch: 4, noise: 12 },
      level: -5,
      pan: 15,
    },
    {
      name: 'cymbal',
      model: 'cymbal',
      params: { decay: 1500, tone: 4000, noise: 45 },
      level: -12,
      pan: -8,
    },
    { name: 'clave', model: 'clave', level: -12, pan: 12 },
    {
      name: 'maracas',
      model: 'shaker',
      params: { tune: 5500, decay: 40, attack: 1 },
      level: -13,
      pan: 14,
    },
    {
      name: 'low conga',
      model: 'conga',
      params: { tune: 200, decay: 200, pitch: 3 },
      level: -7,
      pan: -12,
    },
    {
      name: 'hi conga',
      model: 'conga',
      params: { tune: 300, decay: 160, pitch: 3 },
      level: -7,
      pan: 12,
    },
  ],
};

/** PUNCH: kit seco y brillante (kick punch, snare punch). */
export const KIT_PUNCH: Kit = {
  id: 'punch',
  name: 'PUNCH',
  kind: 'drums',
  sounds: [
    {
      name: 'kick',
      model: 'kickPunch',
      params: { tune: 52, attack: 55, decay: 420, pitch: 24, drive: 35 },
      level: -1,
    },
    {
      name: 'kick drive',
      model: 'kickPunch',
      params: { tune: 50, attack: 70, decay: 520, pitch: 26, drive: 85 },
      level: -2,
    },
    { name: 'snare', model: 'snarePunch', level: -4 },
    {
      name: 'snare tight',
      model: 'snarePunch',
      params: { tune: 220, tone: 60, snappy: 45, decay: 90 },
      level: -5,
    },
    { name: 'clap', model: 'clap', params: { tone: 1200, decay: 200, spread: 9 }, level: -5 },
    { name: 'clap room', model: 'clap', params: { tone: 950, decay: 650, spread: 13 }, level: -7 },
    {
      name: 'closed hat',
      model: 'hatClosed',
      params: { tune: 1.5, decay: 45, tone: 8000 },
      level: -11,
      pan: 6,
      choke: 1,
    },
    {
      name: 'open hat',
      model: 'hatOpen',
      params: { tune: 1.5, decay: 380, tone: 8000 },
      level: -9,
      pan: 6,
      choke: 1,
    },
    { name: 'rim', model: 'rim', params: { tune: 2, decay: 14 }, level: -9, pan: -6 },
    {
      name: 'low tom',
      model: 'tom',
      params: { tune: 95, decay: 380, pitch: 9, noise: 20 },
      level: -5,
      pan: -15,
    },
    {
      name: 'mid tom',
      model: 'tom',
      params: { tune: 140, decay: 330, pitch: 9, noise: 20 },
      level: -5,
    },
    {
      name: 'hi tom',
      model: 'tom',
      params: { tune: 190, decay: 290, pitch: 9, noise: 20 },
      level: -5,
      pan: 15,
    },
    {
      name: 'crash',
      model: 'cymbal',
      params: { decay: 1700, tone: 4500, noise: 75 },
      level: -12,
      pan: -10,
    },
    {
      name: 'ride',
      model: 'cymbal',
      params: { tune: -2, decay: 1600, tone: 2600, noise: 15 },
      level: -13,
      pan: 10,
    },
    {
      name: 'shaker',
      model: 'shaker',
      params: { tune: 6500, decay: 90, attack: 22 },
      level: -13,
      pan: 14,
    },
    { name: 'tambourine', model: 'tambourine', level: -12, pan: -14 },
  ],
};

/** EXTRAS: efectos sintetizados. */
export const KIT_EXTRAS: Kit = {
  id: 'extras',
  name: 'EXTRAS',
  kind: 'fx',
  sounds: [
    { name: 'zap', model: 'zap', level: -6 },
    { name: 'laser', model: 'zap', params: { tune: 12, decay: 90, pitch: 36 }, level: -8 },
    { name: 'riser', model: 'riser', level: -8 },
    { name: 'downlifter', model: 'downlifter', level: -8 },
    { name: 'impact', model: 'impact', level: -3 },
    { name: 'sub drop', model: 'subDrop', level: -3 },
    { name: 'blip', model: 'blip', level: -10 },
    { name: 'blip hi', model: 'blip', params: { tune: 12, decay: 45, tone: 70 }, level: -12 },
    { name: 'bit perc', model: 'bitPerc', level: -9 },
    { name: 'bit low', model: 'bitPerc', params: { tune: -10, bits: 3, decay: 160 }, level: -8 },
    { name: 'noise burst', model: 'noiseBurst', level: -9 },
    { name: 'reverse crash', model: 'reverseCrash', level: -10 },
  ],
};

export const KITS: readonly Kit[] = [KIT_BOOM, KIT_PUNCH, KIT_EXTRAS];
