/**
 * Proyecto demo (124 BPM): escena 1 house (PUNCH + bajo FM + stabs de bell), escena 2
 * electro (BOOM + acid bass de SUBTRACT), escena 3 breakdown (con el drone en loop de
 * LADDER). Muestra probabilidad y ratchets en los hats, polimetría (shaker de 12 pasos),
 * una condición 1:2, un fill con G y ducking de los bajos con los kicks.
 */
import {
  createEvent,
  createPattern,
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
  return { ...createPattern(name, bars), events };
}

// PUNCH (grupo B): 0 kick · 2 snare · 4 clap · 5 clap room · 6 closed hat · 7 open hat ·
// 8 rim · 12 crash · 13 ride · 14 shaker · 15 tambourine
const house = (() => {
  const p = patternFrom(
    'house',
    {
      0: 'x...x...x...x... x...x...x...x...',
      4: '....x.......x... ....x.......x...',
      6: '.g.g.g.g.g.p.g.g .g.g.g.g.g.p.g2',
      7: '..o...o...o...o. ..o...o...o...o.',
      8: '................ ...........o..o.',
      12: 'o............... ................',
      // Polimetría: el shaker tiene 12 pasos contra los 16 del kick (vuelve a coincidir cada 3 compases).
      14: 'g.gpg.g.g.gp',
    },
    2,
  );
  p.soundLength[14] = 12;
  // Condición 1:2: el clap room del final suena una vuelta sí y otra no.
  p.events.push(createEvent({ sound: 5, tick: 30 * 24, velocity: 90, cond: '1:2' }));
  // Fill: redoble de snare al final del compás 2, solo con G mantenida.
  for (const [step, velocity, ratchet] of [
    [28, 70, 1],
    [29, 85, 1],
    [30, 100, 2],
    [31, 115, 3],
  ] as const) {
    p.events.push(createEvent({ sound: 2, tick: step * 24, velocity, ratchet, cond: 'fill' }));
  }
  return p;
})();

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

/** Notas sueltas: [paso (1/16), nota, largo en pasos, velocity]. */
function notesFrom(
  name: string,
  sound: number,
  notes: [number, number, number, number][],
  bars: number,
): Pattern {
  return {
    ...createPattern(name, bars),
    events: notes.map(([step, note, len, velocity]) =>
      createEvent({ sound, tick: step * 24, note, lengthTicks: len * 24, velocity }),
    ),
  };
}

// FM4 (grupo C): 1 bell · 3 fm bass. Bajo en contratiempo (La menor → Fa) y stabs de bell.
const A1 = 33;
const F1 = 29;
const G1 = 31;
const chord = (
  step: number,
  notes: number[],
  len = 2,
  vel = 88,
): [number, number, number, number][] => notes.map((n) => [step, n, len, vel]);
const houseKeys = (() => {
  const bass = notesFrom(
    'house fm',
    3,
    [
      [2, A1, 1, 110],
      [6, A1, 1, 100],
      [10, A1, 1, 110],
      [14, A1 + 12, 1, 96],
      [18, F1, 1, 110],
      [22, F1, 1, 100],
      [26, G1, 1, 110],
      [30, G1 + 12, 1, 96],
    ],
    2,
  );
  const stabs = notesFrom(
    'house fm',
    1,
    [
      ...chord(3, [57, 60, 64, 67]),
      ...chord(11, [57, 60, 64, 67], 2, 76),
      ...chord(19, [53, 57, 60, 64]),
      ...chord(27, [55, 59, 62, 65], 2, 76),
    ],
    2,
  );
  return { ...bass, events: [...bass.events, ...stabs.events] };
})();
// SUBTRACT (grupo D): 0 acid bass. Notas largas (2 pasos) se ligan = slide; velocity 120 = accent.
const acid = notesFrom(
  'acid',
  0,
  [
    [0, 33, 1, 100],
    [2, 33, 2, 120],
    [4, 45, 1, 100],
    [6, 43, 2, 100],
    [7, 45, 1, 120],
    [10, 36, 1, 100],
    [12, 33, 2, 120],
    [13, 40, 1, 100],
    [14, 43, 1, 100],
    [16, 33, 1, 120],
    [18, 33, 1, 100],
    [20, 45, 2, 100],
    [21, 48, 1, 120],
    [24, 36, 1, 100],
    [26, 38, 2, 100],
    [27, 40, 1, 120],
    [30, 43, 1, 100],
  ],
  2,
);

const breakPad = notesFrom(
  'break pad',
  15,
  [
    [0, 57, 16, 80],
    [0, 60, 16, 70],
    [0, 64, 16, 70],
    [16, 53, 16, 80],
    [16, 57, 16, 70],
    [16, 60, 16, 70],
  ],
  2,
);

// LADDER (grupo G): el drone en loop sostiene La debajo del breakdown (Am → F).
const drone = notesFrom('drone', 3, [[0, 45, 31, 96]], 2);

export function createDemoProject(): Project {
  const p = createDefaultProject();
  p.name = 'demo';
  p.bpm = 124;
  p.swing = 54;
  p.groups[1]!.patterns[0] = house;
  p.groups[1]!.patterns[1] = breakdown;
  p.groups[0]!.patterns[0] = electro;
  p.groups[4]!.patterns[0] = lift;
  p.groups[2]!.patterns[0] = houseKeys;
  p.groups[2]!.patterns[1] = breakPad;
  p.groups[3]!.patterns[0] = acid;
  p.groups[6]!.patterns[0] = drone;
  const scene = (name: string, map: Record<number, number>): Scene => ({
    id: newId(),
    name,
    patternByGroup: Array.from({ length: 8 }, (_, g) => map[g] ?? null),
  });
  p.scenes = [
    scene('house', { 1: 0, 2: 0 }),
    scene('electro', { 0: 0, 3: 0 }),
    scene('break', { 1: 1, 2: 1, 4: 0, 6: 0 }),
  ];
  p.currentPatterns = [...p.scenes[0]!.patternByGroup];
  const [houseScene, electroScene, breakScene] = p.scenes as [Scene, Scene, Scene];
  p.song = [
    { sceneId: houseScene.id, repeats: 2 },
    { sceneId: electroScene.id, repeats: 2 },
    { sceneId: breakScene.id, repeats: 1 },
    { sceneId: houseScene.id, repeats: 2 },
  ];
  // Envíos a los buses compartidos: A = reverb, B = delay.
  const send = (g: number, s: number, a: number, b = 0) => {
    const sound = p.groups[g]!.sounds[s]!;
    sound.sendA = a;
    sound.sendB = b;
  };
  send(1, 4, 25); // clap
  send(1, 5, 30); // clap room
  send(1, 8, 0, 20); // rim
  send(1, 12, 20); // crash
  send(0, 2, 12); // snare (BOOM)
  send(0, 7, 0, 18); // cowbell
  send(2, 1, 22, 15); // bell
  send(2, 15, 35); // break pad
  send(3, 0, 0, 12); // acid bass
  send(4, 2, 30); // riser
  // Ducking por disparos: el kick de PUNCH baja el bajo FM y el de BOOM, el acid.
  p.groups[2]!.sounds[3]!.duck = { source: { group: 1, sound: 0 }, amount: -9, release: 180 };
  p.groups[3]!.sounds[0]!.duck = { source: { group: 0, sound: 0 }, amount: -6, release: 140 };
  return p;
}
