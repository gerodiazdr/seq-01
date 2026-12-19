import { describe, expect, it } from 'vitest';
import { Arpeggiator, arpSequence, type ArpSettings } from './arp';
import type { Player } from './player';
import { Transport } from './scheduler/transport';

describe('arpegiador', () => {
  it('secuencias: up, down, upDown, asPlayed y octavas', () => {
    expect(arpSequence([64, 60, 67], 'up', 1)).toEqual([60, 64, 67]);
    expect(arpSequence([64, 60, 67], 'down', 1)).toEqual([67, 64, 60]);
    expect(arpSequence([60, 64, 67], 'upDown', 1)).toEqual([60, 64, 67, 64]);
    expect(arpSequence([64, 60, 67], 'asPlayed', 1)).toEqual([64, 60, 67]);
    expect(arpSequence([60, 64], 'up', 2)).toEqual([60, 64, 72, 76]);
  });

  function rig(settings: Partial<ArpSettings> = {}) {
    let now = 0;
    const notes: { note: number; tick: number }[] = [];
    const s: ArpSettings = {
      mode: 'up',
      rateTicks: 24,
      octaves: 1,
      gate: 50,
      latch: false,
      ...settings,
    };
    const main = new Transport(() => now, { bpm: 120, startDelay: 0 });
    const recorded: number[] = [];
    const arp = new Arpeggiator({
      player: {
        noteOn: (_g: number, _s: number, time: number, note: number) => (
          notes.push({ note, tick: Math.round(time * 192) }),
          1
        ),
        noteOff: () => {},
      } as unknown as Player,
      main,
      now: () => now,
      bpm: () => 120,
      settings: () => s,
      record: (_g, _s, tick) => recorded.push(tick),
    });
    main.addListener(arp);
    const run = (seconds: number) => {
      const end = now + seconds;
      while (now < end - 1e-9) {
        now += 0.025;
        main.pump();
        arp.pump();
      }
    };
    return { arp, main, notes, recorded, run, s };
  }

  it('alineado a la grilla del transporte y grabable nota por nota', () => {
    const r = rig();
    r.main.start(0);
    r.arp.press(0, 0, 60, 100);
    r.arp.press(0, 0, 64, 100);
    r.run(0.55); // 1/16 = 24 ticks = 0,125 s
    // Lo que entra con el transporte andando cae en la grilla de 1/16 y se graba.
    expect(r.recorded.slice(0, 4)).toEqual([24, 48, 72, 96]);
    expect(r.notes.slice(0, 4).map((n) => n.note)).toEqual([60, 64, 60, 64]);
  });

  it('con el transporte parado usa su propio reloj; al soltar todo se corta', () => {
    const r = rig();
    r.arp.press(0, 0, 60, 100);
    r.run(0.3);
    const n = r.notes.length;
    expect(n).toBeGreaterThan(1);
    r.arp.release(60);
    r.run(0.5);
    expect(r.notes.length).toBe(n);
    expect(r.recorded).toEqual([]); // sin transporte no se graba
  });

  it('latch: sigue al soltar y la próxima tecla arranca otro acorde', () => {
    const r = rig({ latch: true });
    r.main.start(0);
    r.arp.press(0, 0, 60, 100);
    r.arp.press(0, 0, 67, 100);
    r.arp.release(60);
    r.arp.release(67);
    r.run(0.3);
    expect(r.arp.held).toEqual([60, 67]);
    r.arp.press(0, 0, 72, 100);
    expect(r.arp.held).toEqual([72]);
    r.arp.releaseAll();
    expect(r.arp.active).toBe(false);
  });
});
