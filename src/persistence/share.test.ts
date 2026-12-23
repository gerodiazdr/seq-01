import { describe, expect, it } from 'vitest';
import { deflateSync, strToU8 } from 'fflate';
import { createDemoProject } from '../presets/demo';
import { createSound, type Project } from '../state/projectModel';
import { decodeShare, encodeShare, MAX_SHARE_CHARS, SHARE_FORMAT, SHARE_PREFIX } from './share';

/** El proyecto sin ids, para comparar la ida y vuelta. */
function noIds(p: Project): unknown {
  return JSON.parse(
    JSON.stringify(p, (k, v: unknown) => (k === 'id' || k === 'sceneId' ? undefined : v)),
  );
}

const b64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

describe('link para compartir', () => {
  it('el demo entra en ~8 KB y vuelve igual (salvo los ids)', async () => {
    const p = createDemoProject();
    const link = await encodeShare(p);
    expect(link.ok).toBe(true);
    if (!link.ok) return;
    expect(link.chars).toBeLessThanOrEqual(MAX_SHARE_CHARS);
    expect(link.hash.startsWith(SHARE_PREFIX)).toBe(true);
    const back = await decodeShare(link.hash);
    expect(back.emptied).toBe(0);
    expect(back.project.id).not.toBe(p.id);
    expect(noIds(back.project)).toEqual(noIds(p));
    // La song apunta a las escenas nuevas.
    expect(
      back.project.song.map((e) => back.project.scenes.findIndex((s) => s.id === e.sceneId)),
    ).toEqual([0, 1, 2, 0]);
  });

  it('la MAIN propia y un sonido LADDER viajan en el link', async () => {
    const p = createDemoProject();
    p.groups[2]!.sounds[3]!.main = ['cutoff', null, 'algorithm', null, null, null, null, 'reso'];
    p.groups[6]!.sounds[0] = createSound({
      name: 'bass',
      engine: { type: 'ladder', params: { cutoff: 300 } },
      main: ['cutoff', null, null, null, null, null, null, null],
    });
    const link = await encodeShare(p);
    if (!link.ok) throw new Error('no entra');
    const back = await decodeShare(link.hash);
    expect(back.project.groups[2]!.sounds[3]!.main).toEqual(p.groups[2]!.sounds[3]!.main);
    const eng = back.project.groups[6]!.sounds[0]!.engine;
    expect(eng.type).toBe('ladder');
    // Lo que no viaja vale lo de fábrica: el resultado suena igual.
    expect(eng.type === 'ladder' && eng.params.cutoff).toBe(300);
    // Los presets de fábrica de LADDER viajan con su MAIN sin escribirla.
    expect(back.project.groups[6]!.sounds[1]!.main).toEqual(p.groups[6]!.sounds[1]!.main);
    expect(back.project.groups[6]!.sounds[0]!.main?.[0]).toBe('cutoff');
  });

  it('los pads con samples quedan vacíos y se cuentan', async () => {
    const p = createDemoProject();
    p.groups[5]!.sounds[0] = createSound({
      name: 'break',
      engine: { type: 'sampler', sampleId: 'ab12cd34ef', params: {} },
    });
    const link = await encodeShare(p);
    if (!link.ok) throw new Error('no entra');
    expect(link.emptied).toBe(1);
    const back = await decodeShare(link.hash);
    expect(back.emptied).toBe(1);
    expect(back.project.groups[5]!.sounds[0]!.engine.type).toBe('empty');
  });

  it('un proyecto enorme no entra: se ofrece el archivo', async () => {
    const p = createDemoProject();
    for (const g of p.groups)
      g.patterns = g.patterns.map((_, i) => ({
        id: `x${i}`,
        name: `p${i}`,
        lengthTicks: 384 * 8,
        events: Array.from({ length: 128 }, (_, k) => ({
          id: `e${k}`,
          sound: k % 16,
          tick: (k * 23 + i * 7) % 3072,
          lengthTicks: 13 + (k % 7),
          note: 30 + ((k * 7) % 60),
          velocity: 1 + ((k * 37) % 127),
          probability: (k * 13) % 101,
          ratchet: 1,
          cond: 'always',
        })),
        soundLength: Array.from({ length: 16 }, () => null),
      }));
    const link = await encodeShare(p);
    expect(link.ok).toBe(false);
    expect(link.chars).toBeGreaterThan(MAX_SHARE_CHARS);
  });

  it('lo que viene en la URL no es confiable: se valida o se rechaza', async () => {
    await expect(decodeShare('#x=abc')).rejects.toThrow();
    await expect(decodeShare('#p=%%%')).rejects.toThrow(/dañado/);
    await expect(decodeShare(`#p=${'A'.repeat(20000)}`)).rejects.toThrow(/largo/);
    const pack = (o: unknown) => `#p=${b64url(deflateSync(strToU8(JSON.stringify(o))))}`;
    await expect(decodeShare(pack({ f: 'otra-cosa', v: 1, p: {} }))).rejects.toThrow(/programa/);
    // Valores fuera de rango y tipos raros se recortan o se descartan.
    const evil = {
      f: SHARE_FORMAT,
      v: 1,
      e: 9999,
      p: {
        n: 'x'.repeat(500),
        bpm: 99999,
        sw: -5,
        g: [
          {
            n: { toString: 1 },
            level: 'mucho',
            s: [
              { t: 'drum', m: 'noexiste' },
              { t: 'fm4', p: { aRatio: 'x', __proto__: 5 } },
            ],
            p: [
              {
                n: 'p',
                b: 99,
                e: [
                  [0, -5, 24, 60, 100],
                  [0, 0, 24, 999, 9999, 500, 9, 77],
                ],
              },
            ],
          },
        ],
      },
    };
    const back = await decodeShare(pack(evil));
    expect(back.emptied).toBe(128);
    expect(back.project.name.length).toBeLessThanOrEqual(48);
    expect(back.project.bpm).toBeLessThanOrEqual(240);
    expect(back.project.groups).toHaveLength(8);
    expect(back.project.groups[0]!.sounds[0]!.engine.type).toBe('empty');
    expect(back.project.groups[0]!.level).toBe(0);
    const ev = back.project.groups[0]!.patterns[0]!.events;
    expect(ev).toHaveLength(1);
    expect(ev[0]).toMatchObject({
      note: 127,
      velocity: 127,
      probability: 100,
      ratchet: 4,
      cond: 'always',
    });
    // Una bomba de descompresión se corta.
    const bomb = `#p=${b64url(deflateSync(new Uint8Array(3 << 20)))}`;
    await expect(decodeShare(bomb)).rejects.toThrow(/grande|dañado/);
  });
});
