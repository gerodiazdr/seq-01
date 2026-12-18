import { describe, expect, it } from 'vitest';
import { patternFrom } from '../presets/demo';
import { createDefaultProject } from '../presets/defaultProject';
import { sceneLengthTicks, songLengthTicks, songTimeline } from '../sequencer/song';
import { newId, type Project } from '../state/projectModel';
import type { Player } from './player';
import { Transport } from './scheduler/transport';
import { VisualQueue } from './scheduler/visualQueue';
import { Sequencer } from './sequencer';
import { SongConductor } from './song';

const B = 1;
const C = 2;

/** S1 = kick (B:0, 1 compás) · S2 = snare (B:1) + bell de 2 compases (C:0). Song: S1 ×2, S2 ×1. */
function songProject(): Project {
  const p = createDefaultProject();
  p.groups[B]!.patterns[0] = patternFrom('kick', { 0: 'x...x...x...x...' });
  p.groups[B]!.patterns[1] = patternFrom('snare', { 2: '....x.......x...' });
  p.groups[C]!.patterns[0] = patternFrom('bell', { 1: 'x............... ................' }, 2);
  const scene = (name: string, map: Record<number, number>) => ({
    id: newId(),
    name,
    patternByGroup: Array.from({ length: 8 }, (_, g) => map[g] ?? null),
  });
  p.scenes = [scene('S1', { [B]: 0 }), scene('S2', { [B]: 1, [C]: 0 })];
  p.song = [
    { sceneId: p.scenes[0]!.id, repeats: 2 },
    { sceneId: p.scenes[1]!.id, repeats: 1 },
  ];
  p.currentPatterns = Array.from({ length: 8 }, () => null);
  return p;
}

function rig(p: Project, opts: { enabled?: () => boolean; loop?: boolean } = {}) {
  let now = 0;
  const hits: { gi: number; sound: number; time: number }[] = [];
  const player = {
    noteOn: (gi: number, sound: number, time: number) => (hits.push({ gi, sound, time }), 0),
    noteOff: () => {},
  } as unknown as Player;
  const transport = new Transport(() => now, { bpm: 120, startDelay: 0 });
  const visual = new VisualQueue();
  const seq = new Sequencer({
    getProject: () => p,
    player,
    visual,
    transport,
    queued: () => undefined,
    switchTo: (gi, slot) => void (p.currentPatterns[gi] = slot),
    launchMode: () => 'bar',
    viewGroup: () => B,
    addEvent: () => {
      throw new Error('no se graba');
    },
  });
  let ended = 0;
  const song = new SongConductor({
    getProject: () => p,
    setPending: (sw) => seq.setPending(sw),
    visual,
    enabled: opts.enabled ?? (() => true),
    loop: opts.loop,
    onEnd: () => ended++,
  });
  transport.addListener(song);
  transport.addListener(seq);
  const run = (seconds: number) => {
    const end = now + seconds;
    while (now < end - 1e-9) {
      now += 0.025;
      transport.pump();
    }
  };
  return { hits, transport, song, visual, run, ended: () => ended };
}

const times = (hits: { gi: number; sound: number; time: number }[], gi: number, sound: number) =>
  hits.filter((h) => h.gi === gi && h.sound === sound).map((h) => Math.round(h.time * 1000) / 1000);

describe('song', () => {
  it('línea de tiempo: una vuelta = el pattern más largo de la escena', () => {
    const p = songProject();
    expect(sceneLengthTicks(p, p.scenes[1]!)).toBe(768);
    expect(songTimeline(p).map((s) => [s.scene, s.start, s.end])).toEqual([
      [0, 0, 768],
      [1, 768, 1536],
    ]);
    expect(songLengthTicks(p)).toBe(1536);
    // Una entrada con la escena borrada se saltea.
    p.song.push({ sceneId: 'no-existe', repeats: 3 });
    expect(songTimeline(p)).toHaveLength(2);
  });

  it('cambia de escena en el tick exacto y vuelve a empezar', () => {
    const r = rig(songProject());
    r.transport.start(0);
    r.run(10.05); // 120 BPM: 2 s por compás → S1 S1 S2(2 compases) y de nuevo S1
    expect(times(r.hits, B, 0)).toEqual([0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 8, 8.5, 9, 9.5, 10]);
    expect(times(r.hits, B, 2)).toEqual([4.5, 5.5, 6.5, 7.5]);
    expect(times(r.hits, C, 1)).toEqual([4]);
  });

  it('sin loop termina al final de la lista', () => {
    const r = rig(songProject(), { loop: false });
    r.transport.start(0);
    r.run(10.05);
    expect(r.ended()).toBe(1);
    // Después del final siguen los patterns de la última escena (el export corta antes).
    expect(times(r.hits, B, 0).filter((t) => t >= 8)).toEqual([]);
  });

  it('jumpTo salta en el próximo compás', () => {
    const r = rig(songProject());
    r.transport.start(0);
    r.run(0.6);
    r.song.jumpTo(1);
    r.run(4);
    expect(times(r.hits, B, 0)).toEqual([0, 0.5, 1, 1.5]);
    expect(times(r.hits, B, 2).slice(0, 2)).toEqual([2.5, 3.5]);
  });

  it('prender el modo song mientras suena arranca la lista en el próximo compás', () => {
    let on = false;
    const p = songProject();
    p.currentPatterns[B] = 1; // suena el snare
    const r = rig(p, { enabled: () => on });
    r.transport.start(0);
    r.run(1);
    on = true;
    r.run(3.05);
    expect(times(r.hits, B, 2)).toEqual([0.5, 1.5]);
    expect(times(r.hits, B, 0)).toEqual([2, 2.5, 3, 3.5, 4]);
  });

  it('avisa cada vuelta a la cola visual', () => {
    const r = rig(songProject());
    r.transport.start(0);
    r.run(8.05);
    const out: { kind: string; ref: number; value?: number }[] = [];
    r.visual.drainInto(100, out as never);
    expect(out.filter((e) => e.kind === 'song').map((e) => [e.ref, e.value])).toEqual([
      [0, 0],
      [0, 1],
      [1, 0],
      [0, 0],
    ]);
  });
});
