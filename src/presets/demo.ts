/**
 * Proyecto demo (124 BPM): escena 1 house (PUNCH), escena 2 electro (BOOM), escena 3
 * breakdown. Se completa con FM4 y SUBTRACT en las Fases 4 y 5.
 */
import {
  createEvent,
  type NoteEvent,
  type Pattern,
  type Project,
  type Scene,
} from '../state/projectModel';
import { newId } from '../state/projectModel';
import { createDefaultProject } from './defaultProject';

/**
 * Notación compacta, una letra por semicorchea (16 por compás):
 * `.` nada · `x` 110 · `X` 127 · `o` 80 · `g` 50 (ghost) · `p` 80 con 60 % de
 * probabilidad · `2`/`3` ratchet ×2/×3 a 90.
 */
const MARKS: Record<string, Partial<NoteEvent>> = {
  x: { velocity: 110 },
  X: { velocity: 127 },
  o: { velocity: 80 },
  g: { velocity: 50 },
  p: { velocity: 80, probability: 60 },
  '2': { velocity: 90, ratchet: 2 },
  '3': { velocity: 90, ratchet: 3 },
};

export function patternFrom(name: string, rows: Record<number, string>, bars = 1): Pattern {
  const events: NoteEvent[] = [];
  for (const [sound, line] of Object.entries(rows)) {
    [...line.replace(/\s/g, '')].forEach((ch, i) => {
      const mark = MARKS[ch];
      if (mark && i < bars * 16)
        events.push(createEvent({ sound: Number(sound), tick: i * 24, ...mark }));
    });
  }
  return { id: newId(), name, lengthTicks: bars * 384, events };
}

// PUNCH (grupo B): 0 kick · 2 snare · 4 clap · 5 clap room · 6 closed hat · 7 open hat ·
// 8 rim · 12 crash · 13 ride · 14 shaker · 15 tambourine
const house = patternFrom(
  'house',
  {
    0: 'x...x...x...x... x...x...x...x...',
    4: '....x.......x... ....x.......x...',
    6: '.g.g.g.g.g.p.g.g .g.g.g.g.g.p.g2',
    7: '..o...o...o...o. ..o...o...o...o.',
    8: '................ ...........o..o.',
    12: 'o............... ................',
    14: 'g.gpg.g.g.gpg.g. g.gpg.g.g.gpg.g.',
  },
  2,
);

const breakdown = patternFrom(
  'break',
  {
    5: '....o.......o... ....o.......o.o.',
    6: 'g.g.g.g.g.g.g.g. g.g.g.g.g.g.g3g.',
    13: 'o...p...o...p... o...p...o...p...',
    15: '..g...g...g...g. ..g...g...g...g.',
  },
  2,
);

// BOOM (grupo A): 0 kick · 2 snare · 4 closed hat · 5 open hat · 7 cowbell · 12 clave ·
// 14 low conga · 15 hi conga
const electro = patternFrom(
  'electro',
  {
    0: 'x.....x...x..... x.....x.x..x....',
    2: '....x.......x... ....x.......x...',
    4: 'o.g.o.g.o.g.o.g. o.g.o.g.o.g.o2..',
    5: '..............o. ................',
    7: '................ ..o......o......',
    12: '...p...p.....p.. ...p...p.....p..',
    14: '..........o..... ..........o.....',
    15: '...........o...o ...........o..g.',
  },
  2,
);

// EXTRAS (grupo E): 2 riser · 4 impact · 0 zap
const lift = patternFrom(
  'lift',
  {
    4: 'o............... ................',
    2: '................ x...............',
    0: '................ ..............o.',
  },
  2,
);

export function createDemoProject(): Project {
  const p = createDefaultProject();
  p.name = 'demo';
  p.bpm = 124;
  p.swing = 54;
  p.groups[1]!.patterns[0] = house;
  p.groups[1]!.patterns[1] = breakdown;
  p.groups[0]!.patterns[0] = electro;
  p.groups[4]!.patterns[0] = lift;
  const scene = (name: string, map: Record<number, number>): Scene => ({
    id: newId(),
    name,
    patternByGroup: Array.from({ length: 8 }, (_, g) => map[g] ?? null),
  });
  p.scenes = [scene('house', { 1: 0 }), scene('electro', { 0: 0 }), scene('break', { 1: 1, 4: 0 })];
  p.currentPatterns = [...p.scenes[0]!.patternByGroup];
  return p;
}
