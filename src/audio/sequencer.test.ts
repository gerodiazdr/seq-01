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
