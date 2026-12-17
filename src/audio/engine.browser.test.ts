import { describe, expect, it } from 'vitest';
import { createEngine } from './engine';
import { createMetronome } from './metronome';
import { Transport } from './scheduler/transport';

describe('motor en OfflineAudioContext', () => {
  it('el mismo grafo renderiza offline: clicks exactos, estéreo y sin NaN', async () => {
    const sr = 44100;
    const off = new OfflineAudioContext(2, sr * 2, sr);
    const engine = createEngine(off, { meters: false });
    const metro = createMetronome(engine);
    metro.enabled = true;
    const tr = new Transport(() => off.currentTime, { bpm: 120, lookahead: 2, startDelay: 0 });
    tr.addListener(metro);
    tr.start(0);
    const buf = await off.startRendering();
    const l = buf.getChannelData(0);
    const r = buf.getChannelData(1);
    const onsets: number[] = [];
    let peak = 0;
    for (let i = 0; i < l.length; i++) {
      expect(Number.isNaN(l[i])).toBe(false);
      peak = Math.max(peak, Math.abs(l[i]!));
      if (
        Math.abs(l[i]!) > 0.01 &&
        (onsets.length === 0 || i - onsets[onsets.length - 1]! > sr * 0.2)
      )
        onsets.push(i);
    }
    expect(onsets).toHaveLength(4);
    const gaps = onsets.slice(1).map((o, i) => (o - onsets[i]!) / sr);
    for (const g of gaps) expect(g).toBeCloseTo(0.5, 3);
    expect(peak).toBeLessThan(1);
    expect(Math.max(...r.map(Math.abs))).toBeCloseTo(peak, 3);
  });
});
