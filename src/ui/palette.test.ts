import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { color, encoderColor, groupColor, GROUP_IDS } from './palette';

const css = readFileSync(new URL('./tokens.css', import.meta.url), 'utf8');

function readTokens(): Map<string, string> {
  const raw = new Map<string, string>();
  for (const m of css.matchAll(/--(c-[a-z0-9-]+):\s*([^;]+);/g)) raw.set(m[1]!, m[2]!.trim());
  const resolve = (v: string): string => {
    const ref = /^var\(--([a-z0-9-]+)\)$/.exec(v);
    return ref ? resolve(raw.get(ref[1]!) ?? '') : v.toUpperCase();
  };
  return new Map([...raw].map(([k, v]) => [k, resolve(v)]));
}

const kebab = (s: string) => 'c-' + s.replace(/([A-Z0-9])/g, (c) => '-' + c.toLowerCase());

describe('palette', () => {
  const tokens = readTokens();

  it('coincide con tokens.css', () => {
    for (const [name, hex] of Object.entries(color)) {
      expect(tokens.get(kebab(name)), name).toBe(hex);
    }
  });

  it('los colores de grupo coinciden con tokens.css', () => {
    for (const id of GROUP_IDS) {
      expect(tokens.get(`c-group-${id.toLowerCase()}`)).toBe(groupColor[id]);
    }
  });

  it('los encoders repiten 1–4 en 5–8', () => {
    expect([0, 1, 2, 3].map(encoderColor)).toEqual([
      color.orange,
      color.blue,
      color.green,
      color.yellow,
    ]);
    expect([4, 5, 6, 7].map(encoderColor)).toEqual([0, 1, 2, 3].map(encoderColor));
    expect(tokens.get('c-enc-1')).toBe(encoderColor(0));
    expect(tokens.get('c-enc-4')).toBe(encoderColor(3));
  });
});
