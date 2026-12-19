import { describe, expect, it } from 'vitest';
import { patternFrom } from '../presets/demo';
import { createDefaultProject } from '../presets/defaultProject';
import { createEvent, type NoteEvent, type Project } from '../state/projectModel';
import type { Player } from './player';
import { Transport } from './scheduler/transport';
import { VisualQueue } from './scheduler/visualQueue';
import { Sequencer } from './sequencer';

function rig(project: Project) {
  let now = 0;
  const hits: { gi: number; sound: number; time: number; vel: number }[] = [];
  const player: Player = {
    noteOn: (gi, sound, time, _note, vel) => {
      hits.push({ gi, sound, time, vel });
      return 0;
    },
    noteOff: () => {},
    trigger: () => true,
    cancelAfter: () => {},
    stopAll: () => {},
    syncParams: () => {},
    setBpm: () => {},
    synthLevels: () => null,
    flush: () => Promise.resolve(),
    activeVoices: 0,
  };
  const queued: (number | null | undefined)[] = Array.from({ length: 8 }, () => undefined);
  const transport = new Transport(() => now, { bpm: 120, startDelay: 0 });
  const seq = new Sequencer({
    getProject: () => project,
    player,
    visual: new VisualQueue(),
    transport,
    queued: (gi) => queued[gi],
    switchTo: (gi, slot) => {
      project.currentPatterns[gi] = slot;
      queued[gi] = undefined;
    },
    launchMode: () => 'bar',
    viewGroup: () => 1,
    addEvent: (gi, slot, e) => {
      const ev: NoteEvent = createEvent(e);
      project.groups[gi]!.patterns[slot]!.events.push(ev);
      return ev;
    },
  });
  transport.addListener(seq);
  const run = (seconds: number) => {
    const end = now + seconds;
    while (now < end) {
      now += 0.025;
      transport.pump();
    }
  };
  return { hits, transport, seq, queued, run, setNow: (t: number) => (now = t) };
}

describe('Sequencer', () => {
  it('toca el pattern en loop con los tiempos justos', () => {
    const p = createDefaultProject();
    p.groups[1]!.patterns[0] = patternFrom('k', { 0: 'x...x...x...x...' });
    p.currentPatterns[1] = 0;
    const r = rig(p);
    r.transport.start(0);
    r.run(4.1); // 2 compases a 120 BPM
    const kicks = r.hits.filter((h) => h.sound === 0).map((h) => h.time);
    expect(kicks.slice(0, 9)).toEqual(
      [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4].map((t) => expect.closeTo(t, 9)),
    );
  });

  it('ratchet: varios golpes dentro del paso', () => {
    const p = createDefaultProject();
    p.groups[1]!.patterns[0] = patternFrom('r', { 6: '3...............' });
    p.currentPatterns[1] = 0;
    const r = rig(p);
    r.transport.start(0);
    r.run(0.3);
    const t = r.hits.map((h) => h.time);
    expect(t).toEqual([0, 0.125 / 3, (2 * 0.125) / 3].map((x) => expect.closeTo(x, 9)));
  });

  it('la probabilidad es la misma en cada render (mismo proyecto)', () => {
    const base = createDefaultProject();
    base.groups[1]!.patterns[0] = patternFrom('p', { 6: 'pppppppppppppppp' });
    base.currentPatterns[1] = 0;
    const make = () => {
      const r = rig(structuredClone(base));
      r.transport.start(0);
      r.run(8);
      return r.hits.map((h) => h.time.toFixed(4)).join(',');
    };
    const a = make();
    expect(a).toBe(make());
    const n = a.split(',').length;
    expect(n).toBeGreaterThan(64 * 0.4);
    expect(n).toBeLessThan(64 * 0.8);
  });

  it('el pattern pedido entra al final del compás', () => {
    const p = createDefaultProject();
    p.groups[1]!.patterns[0] = patternFrom('a', { 0: 'x...............' });
    p.groups[1]!.patterns[1] = patternFrom('b', { 2: 'x...............' });
    p.currentPatterns[1] = 0;
    const r = rig(p);
    r.transport.start(0);
    r.run(0.6);
    r.queued[1] = 1;
    r.run(2);
    expect(r.hits.find((h) => h.sound === 2)?.time).toBeCloseTo(2, 9);
    expect(p.currentPatterns[1]).toBe(1);
  });

  it('un sonido muteado no se dispara; un grupo en silencio tampoco', () => {
    const p = createDefaultProject();
    p.groups[1]!.patterns[0] = patternFrom('m', { 0: 'x...............', 2: 'x...............' });
    p.groups[1]!.sounds[0]!.mute = true;
    p.currentPatterns[1] = 0;
    p.groups[0]!.patterns[0] = patternFrom('s', { 0: 'x...............' });
    const r = rig(p);
    r.transport.start(0);
    r.run(0.2);
    expect(r.hits.map((h) => [h.gi, h.sound])).toEqual([[1, 2]]);
  });

  it('grabar cuantiza y no repite el golpe en la misma vuelta', () => {
    const p = createDefaultProject();
    p.groups[1]!.patterns[0] = patternFrom('rec', {});
    p.currentPatterns[1] = 0;
    const r = rig(p);
    r.transport.start(0);
    r.run(0.2);
    // Golpe un poco antes de la semicorchea 4 (tick 96 = 0,5 s), todavía no programada.
    r.seq.record(1, 3, 90, 100, 24);
    const ev = p.groups[1]!.patterns[0]!.events[0]!;
    expect(ev.tick).toBe(96);
    r.run(1);
    const firstLoop = r.hits.filter((h) => h.sound === 3 && h.time < 1.9);
    expect(firstLoop).toHaveLength(0);
    r.run(1.2);
    expect(r.hits.filter((h) => h.sound === 3)[0]?.time).toBeCloseTo(2.5, 9);
  });
});

describe('borde del loop', () => {
  it('una ventana que termina apenas pasado el borde incluye el golpe del borde', () => {
    const p = createDefaultProject();
    p.groups[1]!.patterns[0] = patternFrom('k', { 0: 'x...............' });
    p.currentPatterns[1] = 0;
    const hits: number[] = [];
    const player = {
      noteOn: (_gi: number, _s: number, time: number) => (hits.push(time), 0),
      noteOff: () => {},
    } as unknown as Player;
    const seq = new Sequencer({
      getProject: () => p,
      player,
      visual: new VisualQueue(),
      transport: new Transport(() => 0),
      queued: () => undefined,
      switchTo: () => {},
      launchMode: () => 'bar',
      viewGroup: () => 1,
      addEvent: () => {
        throw new Error();
      },
    });
    const timeOf = (t: number) => t / 192;
    seq.onStart(0, 0);
    seq.onWindow({ fromTick: 0, toTick: 384 + 1e-11, timeOf });
    seq.onWindow({ fromTick: 384 + 1e-11, toTick: 800, timeOf });
    // Golpes en los ticks 0, 384 (el borde, en la primera ventana) y 768.
    expect(hits).toEqual([0, 2, 4]);
  });
});

describe('polimetría, condiciones y fill', () => {
  /** Rig mínimo con fill controlable; devuelve los ticks (no tiempos) de cada golpe. */
  function polyRig(p: ReturnType<typeof createDefaultProject>, fill = () => false) {
    let now = 0;
    const hits: { sound: number; tick: number }[] = [];
    const transport = new Transport(() => now, { bpm: 120, startDelay: 0 });
    const seq = new Sequencer({
      getProject: () => p,
      player: {
        noteOn: (_gi: number, sound: number, time: number) => (
          hits.push({ sound, tick: Math.round(time * 192) }),
          0
        ),
        noteOff: () => {},
      } as unknown as Player,
      visual: new VisualQueue(),
      transport,
      queued: () => undefined,
      switchTo: (gi, slot) => void (p.currentPatterns[gi] = slot),
      launchMode: () => 'bar',
      viewGroup: () => 1,
      addEvent: () => {
        throw new Error('no se graba');
      },
      fill,
    });
    transport.addListener(seq);
    return {
      hits,
      start: () => transport.start(0),
      run: (seconds: number) => {
        const end = now + seconds;
        while (now < end - 1e-9) {
          now += 0.025;
          transport.pump();
        }
      },
      ticks: (sound: number) => hits.filter((h) => h.sound === sound).map((h) => h.tick),
    };
  }

  it('un shaker de 12 pasos contra el kick de 16 se desfasa y vuelve a coincidir', () => {
    const p = createDefaultProject();
    p.groups[1]!.patterns[0] = patternFrom('poly', {
      0: 'x...............',
      14: 'x...............',
    });
    p.groups[1]!.patterns[0]!.soundLength[14] = 12;
    p.currentPatterns[1] = 0;
    const r = polyRig(p);
    r.start();
    r.run(6.05); // 3 compases a 120 BPM (2 s cada uno)
    expect(r.ticks(0)).toEqual([0, 384, 768, 1152]);
    // 12 pasos = 288 ticks: coincide con el kick cada 3 compases (1152).
    expect(r.ticks(14)).toEqual([0, 288, 576, 864, 1152]);
  });

  it('1:2 suena una vuelta sí y una no; first solo en la primera', () => {
    const p = createDefaultProject();
    p.groups[1]!.patterns[0] = patternFrom('cond', {
      2: 'x...............',
      4: 'x...............',
    });
    const [snare, clap] = p.groups[1]!.patterns[0]!.events;
    snare!.cond = '1:2';
    clap!.cond = 'first';
    p.currentPatterns[1] = 0;
    const r = polyRig(p);
    r.start();
    r.run(8.05);
    expect(r.ticks(2)).toEqual([0, 768, 1536]);
    expect(r.ticks(4)).toEqual([0]);
  });

  it('los pasos fill suenan solo con la tecla mantenida y los notFill se callan', () => {
    const p = createDefaultProject();
    p.groups[1]!.patterns[0] = patternFrom('fill', {
      2: 'x...............',
      4: 'x...............',
    });
    const [a, b] = p.groups[1]!.patterns[0]!.events;
    a!.cond = 'fill';
    b!.cond = 'notFill';
    p.currentPatterns[1] = 0;
    let fill = false;
    const r = polyRig(p, () => fill);
    r.start();
    // El fill se lee al programar (~100 ms antes de que suene): se prende antes del compás 2.
    r.run(1.5);
    fill = true;
    r.run(2);
    expect(r.ticks(2)).toEqual([384]);
    expect(r.ticks(4)).toEqual([0]);
  });

  it('el contador de vueltas sigue en un cambio de pattern', () => {
    const p = createDefaultProject();
    p.groups[1]!.patterns[0] = patternFrom('a', { 0: 'x...............' });
    p.groups[1]!.patterns[1] = patternFrom('b', { 2: 'x...............' });
    p.groups[1]!.patterns[1]!.events[0]!.cond = 'first';
    p.currentPatterns[1] = 0;
    const r = polyRig(p);
    r.start();
    r.run(1);
    // El grupo pasa al pattern b: su paso `first` ya no cae en la primera vuelta desde play.
    p.currentPatterns[1] = 1;
    r.run(4);
    expect(r.ticks(2)).toEqual([]);
  });

  it('un cambio de largo en vivo entra al terminar la vuelta de la fila', () => {
    const p = createDefaultProject();
    p.groups[1]!.patterns[0] = patternFrom('len', { 14: 'x...............' });
    p.currentPatterns[1] = 0;
    const r = polyRig(p);
    r.start();
    r.run(1); // mitad del primer compás
    p.groups[1]!.patterns[0]!.soundLength[14] = 8;
    r.run(4);
    // La vuelta de 16 pasos termina en 384; desde ahí la fila dura 8 pasos (192 ticks).
    expect(r.ticks(14)).toEqual([0, 384, 576, 768, 960]);
  });
});
