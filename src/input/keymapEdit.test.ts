import { beforeEach, describe, expect, it } from 'vitest';
import { useKeymap } from '../state/keymap';
import { bindingParts, formatBinding } from './keyLabels';
import { DEFAULT_KEYMAP } from './keymap';
import {
  applyOverrides,
  conflictsFor,
  diffFromDefaults,
  keymapConflicts,
  parseKeymap,
  serializeKeymap,
  type KeyChord,
} from './keymapEdit';
import { layoutLabel, layoutName } from './layout';
import { reservedReason } from './reserved';

const label = (c: KeyChord) => formatBinding(c, true);
const metro = { actionId: 'transport.metronome', context: 'global' } as const;
const mute = { actionId: 'hold.mute', context: 'pad' } as const;

describe('conflictos', () => {
  it('el mapa por defecto no tiene', () => {
    expect(keymapConflicts(DEFAULT_KEYMAP)).toEqual([]);
  });

  it('global choca con los modos; los modos entre sí no', () => {
    // M sola: es Mute en PAD.
    expect(conflictsFor(DEFAULT_KEYMAP, metro, { code: 'KeyM' }).map((b) => b.actionId)).toEqual([
      'hold.mute',
    ]);
    // Z en PAD es el pad 1; en KEYS es octava −. Asignarle Z a un atajo de KEYS choca solo en KEYS.
    const octUp = { actionId: 'keys.octaveUp', context: 'keys' } as const;
    expect(conflictsFor(DEFAULT_KEYMAP, octUp, { code: 'KeyZ' }).map((b) => b.actionId)).toEqual([
      'keys.octaveDown',
    ]);
    // La misma combinación que ya tiene no es conflicto.
    expect(conflictsFor(DEFAULT_KEYMAP, metro, { code: 'KeyM', shift: true })).toEqual([]);
  });
});

describe('combinaciones reservadas', () => {
  const c = (code: string, o: Partial<{ shift: boolean; mod: boolean; other: boolean }> = {}) => ({
    code,
    shift: false,
    mod: false,
    other: false,
    ...o,
  });
  it('bloquea las del navegador, las del sistema y Alt', () => {
    expect(reservedReason(c('KeyW', { mod: true }), true, '⌘W')).toMatch(/navegador/);
    expect(reservedReason(c('KeyT', { mod: true, shift: true }), false, 'x')).toMatch(/navegador/);
    expect(reservedReason(c('Digit4', { mod: true }), false, 'x')).toMatch(/navegador/);
    expect(reservedReason(c('F11'), false, 'F11')).toMatch(/navegador/);
    expect(reservedReason(c('KeyH', { mod: true }), true, 'x')).toMatch(/sistema/);
    expect(reservedReason(c('KeyH', { mod: true }), false, 'x')).toBeNull();
    expect(reservedReason(c('KeyK', { other: true }), true, 'x')).toMatch(/Alt/);
  });
  it('deja las comunes', () => {
    expect(reservedReason(c('KeyS', { mod: true }), true, 'x')).toBeNull();
    expect(reservedReason(c('KeyM'), true, 'x')).toBeNull();
    expect(reservedReason(c('Comma', { mod: true }), true, 'x')).toBeNull();
  });
});

describe('export e import', () => {
  it('ida y vuelta conserva los cambios y las acciones sin tecla', () => {
    // Mod+I está libre en todos los contextos (I sola es un FX en vivo en PAD).
    const overrides = { 'global:bpm.tap': { code: 'KeyI', mod: true }, 'pad:hold.erase': null };
    const keymap = applyOverrides(overrides);
    expect(keymap.length).toBe(DEFAULT_KEYMAP.length - 1);
    const back = parseKeymap(serializeKeymap(keymap), true, label);
    expect(back).toEqual({
      ok: true,
      overrides: {
        'global:bpm.tap': { code: 'KeyI', shift: false, mod: true },
        'pad:hold.erase': null,
      },
      ignored: 0,
    });
  });

  it('rechaza archivos ajenos, combinaciones reservadas y conflictos', () => {
    expect(parseKeymap('nope', true, label)).toMatchObject({ ok: false });
    expect(parseKeymap('{"format":"otro","bindings":[]}', true, label)).toMatchObject({
      ok: false,
    });
    const file = (b: object[]) =>
      JSON.stringify({ format: 'seq-01-keymap', version: 1, bindings: b });
    const reserved = parseKeymap(
      file([{ actionId: 'project.save', context: 'global', code: 'KeyW', mod: true }]),
      true,
      label,
    );
    expect(reserved).toMatchObject({ ok: false, error: expect.stringMatching(/navegador/) });
    const clash = parseKeymap(
      file([{ actionId: 'bpm.tap', context: 'global', code: 'Space' }]),
      true,
      label,
    );
    expect(clash).toMatchObject({ ok: false, error: expect.stringMatching(/bpm.tap/) });
  });

  it('ignora acciones desconocidas y lo que falta vuelve al defecto', () => {
    const r = parseKeymap(
      JSON.stringify({
        format: 'seq-01-keymap',
        version: 1,
        bindings: [{ actionId: 'no.existe', context: 'global', code: 'KeyK' }],
      }),
      true,
      label,
    );
    expect(r).toEqual({ ok: true, overrides: {}, ignored: 1 });
    expect(diffFromDefaults(DEFAULT_KEYMAP)).toEqual({});
  });
});

describe('store del keymap', () => {
  beforeEach(() => useKeymap.getState().resetAll());

  it('asigna, intercambia y restablece', () => {
    const s = () => useKeymap.getState();
    s().swap(metro, { code: 'KeyM' }, mute);
    const find = (id: string) => s().keymap.find((b) => b.actionId === id)!;
    expect(find('transport.metronome')).toMatchObject({ code: 'KeyM', shift: false });
    expect(find('hold.mute')).toMatchObject({ code: 'KeyM', shift: true });
    expect(keymapConflicts(s().keymap)).toEqual([]);
    s().reset(metro);
    s().reset(mute);
    expect(s().overrides).toEqual({});
    s().assign(metro, null);
    expect(s().keymap.some((b) => b.actionId === 'transport.metronome')).toBe(false);
    // Volver a la tecla por defecto no deja una diferencia guardada.
    s().assign(metro, { code: 'KeyM', shift: true });
    expect(s().overrides).toEqual({});
  });
});

describe('etiquetas', () => {
  const latam = new Map([
    ['Semicolon', 'ñ'],
    ['Quote', '{'],
    ['Slash', '-'],
    ['KeyQ', 'q'],
  ]);
  it('usan el layout real cuando hay mapa', () => {
    expect(layoutLabel('Semicolon', latam)).toBe('Ñ');
    expect(layoutLabel('KeyQ', latam)).toBe('Q');
    expect(layoutLabel('Space', latam)).toBe('Space');
    expect(layoutLabel('Semicolon', null)).toBe(';');
    expect(layoutName(latam)).toBe('Español (Latinoamérica)');
    expect(layoutName(null)).toBe('etiquetas US');
  });
  it('`?` solo cuando la tecla es / (en latino es ⇧ -)', () => {
    const b = { code: 'Slash', shift: true };
    expect(bindingParts(b, true)).toEqual(['?']);
    expect(bindingParts(b, true, (c) => layoutLabel(c, latam))).toEqual(['⇧', '-']);
    expect(bindingParts({ code: 'KeyZ', mod: true, shift: true }, false)).toEqual([
      'Ctrl',
      '⇧',
      'Z',
    ]);
  });
});
