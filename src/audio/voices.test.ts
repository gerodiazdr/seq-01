import { describe, expect, it } from 'vitest';
import { VoiceManager, type VoiceLike } from './voices';

function fake(time: number, end: number) {
  const v: VoiceLike & { chokedAt: number | null } = {
    time,
    end,
    chokedAt: null,
    onDone: null,
    choke(at) {
      v.chokedAt = at;
    },
  };
  return v;
}

describe('VoiceManager', () => {
  it('el retrigger del mismo sonido corta la voz que suena', () => {
    const m = new VoiceManager();
    const a = fake(0, 1);
    m.add(0, 3, null, a);
    m.prepare(0, 3, null, 0.5);
    expect(a.chokedAt).toBe(0.5);
  });

  it('el choke group corta solo dentro del grupo', () => {
    const m = new VoiceManager();
    const open = fake(0, 1);
    const otherGroup = fake(0, 1);
    const free = fake(0, 1);
    m.add(0, 5, 1, open);
    m.add(1, 5, 1, otherGroup);
    m.add(0, 9, null, free);
    m.prepare(0, 4, 1, 0.2); // closed hat
    expect(open.chokedAt).toBe(0.2);
    expect(otherGroup.chokedAt).toBeNull();
    expect(free.chokedAt).toBeNull();
  });

  it('no corta voces que ya terminaron ni las programadas para después', () => {
    const m = new VoiceManager();
    const done = fake(0, 0.1);
    const future = fake(0.8, 1.5);
    m.add(0, 1, 1, done);
    m.add(0, 2, 1, future);
    m.prepare(0, 3, 1, 0.5);
    expect(done.chokedAt).toBeNull();
    expect(future.chokedAt).toBeNull();
  });

  it('cancelAfter corta lo futuro; onDone limpia el registro', () => {
    const m = new VoiceManager();
    const now = fake(0, 1);
    const later = fake(2, 3);
    m.add(0, 1, null, now);
    m.add(0, 2, null, later);
    m.cancelAfter(1.5);
    expect(later.chokedAt).toBe(1.5);
    expect(now.chokedAt).toBeNull();
    now.onDone?.();
    expect(m.size).toBe(1);
  });
});
