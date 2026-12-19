import { describe, expect, it } from 'vitest';
import { usLabel } from '../../input/keyLabels';
import { DEFAULT_KEYMAP } from '../../input/keymap';
import { bindingId } from '../../input/keymapEdit';
import {
  actionName,
  categoryOf,
  CONTEXTS,
  familySummary,
  fold,
  shortcutRows,
  shortLabel,
} from './keymapCatalog';

describe('catálogo de atajos', () => {
  it('cada acción del mapa aparece una sola vez en el editor', () => {
    const ids = CONTEXTS.flatMap((c) =>
      shortcutRows(c.id).flatMap((r) => (r.kind === 'action' ? [r.ref] : r.refs)),
    ).map(bindingId);
    expect(ids.sort()).toEqual(DEFAULT_KEYMAP.map(bindingId).sort());
  });

  it('agrupa las familias numeradas en una fila', () => {
    const pad = shortcutRows('pad');
    const triggers = pad.find((r) => r.kind === 'family' && r.label.startsWith('Disparar'));
    expect(triggers?.kind === 'family' && triggers.refs.length).toBe(16);
    expect(
      pad.filter((r) => r.kind === 'action').map((r) => r.kind === 'action' && r.ref.actionId),
    ).toEqual([
      'pad.velocity16',
      'hold.mute',
      'hold.solo',
      'hold.erase',
      'hold.repeat',
      'hold.fill',
    ]);
  });

  it('resume las familias con las teclas actuales', () => {
    const fam = shortcutRows('pad').find(
      (r) => r.kind === 'family' && r.label.startsWith('Seleccionar'),
    );
    if (fam?.kind !== 'family') throw new Error('falta la familia');
    expect(familySummary(fam.refs, DEFAULT_KEYMAP, true, usLabel)).toBe(
      '⇧ Z X C V A S D F Q W E R 1 2 3 4',
    );
  });

  it('nombres, etiquetas cortas y categorías', () => {
    expect(actionName({ actionId: 'keys.note.13', context: 'keys' })).toBe(
      'Nota C# (octava siguiente)',
    );
    expect(shortLabel('keys.note.12')).toBe('C +1');
    expect(shortLabel('pad.trigger.5')).toBe('pad 5');
    expect(categoryOf('encoder.arm.6')).toBe('e1');
    expect(categoryOf('hold.solo')).toBe('hold');
    expect(fold('Metrónomo')).toBe('metronomo');
  });
});
