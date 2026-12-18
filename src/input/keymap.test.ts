import { afterEach, describe, expect, it, vi } from 'vitest';
import { registerActions } from './actions';
import { formatBinding } from './keyLabels';
import { DEFAULT_KEYMAP, type KeyBinding } from './keymap';
import { KeyboardController } from './listener';
import { chordOf, findBinding, isEditableTarget } from './match';

const chordKey = (b: KeyBinding) => `${b.code}|${!!b.shift}|${!!b.mod}`;

describe('keymap por defecto', () => {
  it('no tiene conflictos dentro de un contexto ni contra global', () => {
    const global = new Set(DEFAULT_KEYMAP.filter((b) => b.context === 'global').map(chordKey));
    for (const ctx of ['global', 'pad', 'keys', 'step'] as const) {
      const chords = DEFAULT_KEYMAP.filter((b) => b.context === ctx).map(chordKey);
      expect(new Set(chords).size, ctx).toBe(chords.length);
      if (ctx !== 'global')
        for (const c of chords) expect(global.has(c), `${ctx} ${c}`).toBe(false);
    }
  });

  it('no usa Alt y solo usa event.code', () => {
    for (const b of DEFAULT_KEYMAP) expect(b.code).toMatch(/^[A-Z][A-Za-z0-9]+$/);
  });

  it('cubre los 16 pads, las 18 notas y los 16 pasos', () => {
    const count = (prefix: string) =>
      DEFAULT_KEYMAP.filter((b) => b.actionId.startsWith(prefix)).length;
    expect(count('pad.trigger.')).toBe(16);
    expect(count('keys.note.')).toBe(18);
    expect(count('step.toggle.')).toBe(16);
  });
});

describe('match', () => {
  const ev = (
    code: string,
    mods: Partial<Record<'shiftKey' | 'ctrlKey' | 'metaKey' | 'altKey', boolean>> = {},
  ) => ({
    code,
    shiftKey: false,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    ...mods,
  });

  it('Mod es Cmd en Mac y Ctrl afuera', () => {
    expect(chordOf(ev('KeyZ', { metaKey: true }), true)).toMatchObject({ mod: true, other: false });
    expect(chordOf(ev('KeyZ', { ctrlKey: true }), true)).toMatchObject({ mod: false, other: true });
    expect(chordOf(ev('KeyZ', { ctrlKey: true }), false)).toMatchObject({
      mod: true,
      other: false,
    });
  });

  it('el contexto del modo gana sobre global y Alt no matchea', () => {
    expect(findBinding(DEFAULT_KEYMAP, chordOf(ev('KeyZ'), false), 'pad')?.actionId).toBe(
      'pad.trigger.1',
    );
    expect(findBinding(DEFAULT_KEYMAP, chordOf(ev('KeyZ'), false), 'keys')?.actionId).toBe(
      'keys.octaveDown',
    );
    expect(findBinding(DEFAULT_KEYMAP, chordOf(ev('Space'), false), 'step')?.actionId).toBe(
      'transport.toggle',
    );
    expect(
      findBinding(DEFAULT_KEYMAP, chordOf(ev('Space', { altKey: true }), false), 'pad'),
    ).toBeUndefined();
    expect(
      findBinding(DEFAULT_KEYMAP, chordOf(ev('KeyZ', { ctrlKey: true }), false), 'pad')?.actionId,
    ).toBe('edit.undo');
  });

  it('detecta campos de texto', () => {
    expect(isEditableTarget({ tagName: 'INPUT', type: 'text' } as unknown as EventTarget)).toBe(
      true,
    );
    expect(isEditableTarget({ tagName: 'INPUT', type: 'checkbox' } as unknown as EventTarget)).toBe(
      false,
    );
    expect(
      isEditableTarget({ tagName: 'DIV', isContentEditable: true } as unknown as EventTarget),
    ).toBe(true);
    expect(isEditableTarget({ tagName: 'DIV' } as unknown as EventTarget)).toBe(false);
    expect(isEditableTarget(null)).toBe(false);
  });
});

describe('KeyboardController', () => {
  let off = () => {};
  afterEach(() => off());

  const opts = { keymap: () => DEFAULT_KEYMAP, mode: () => 'pad' as const, isMac: false };
  const kb = new KeyboardController(opts);
  const handleKeyDown = (e: Parameters<KeyboardController['keydown']>[0], _o?: unknown) =>
    kb.keydown(e);
  const key = (
    code: string,
    extra: Partial<{
      shiftKey: boolean;
      repeat: boolean;
      isComposing: boolean;
      target: unknown;
    }> = {},
  ) =>
    ({
      code,
      shiftKey: false,
      ctrlKey: false,
      metaKey: false,
      altKey: false,
      repeat: false,
      isComposing: false,
      target: null as EventTarget | null,
      preventDefault: vi.fn(),
      ...extra,
    }) as Parameters<KeyboardController['keydown']>[0] & {
      preventDefault: ReturnType<typeof vi.fn>;
    };

  it('ejecuta la acción registrada y anula el default', () => {
    const run = vi.fn();
    off = registerActions([{ id: 'transport.toggle', label: 'x', run }]);
    const e = key('Space');
    expect(handleKeyDown(e, opts)).toBe(true);
    expect(run).toHaveBeenCalledOnce();
    expect(e.preventDefault).toHaveBeenCalled();
  });

  it('ignora la autorrepetición salvo en acciones que la permiten', () => {
    const toggle = vi.fn();
    const inc = vi.fn();
    off = registerActions([
      { id: 'transport.toggle', label: 'x', run: toggle },
      { id: 'bpm.inc', label: 'x', repeat: true, run: inc },
    ]);
    handleKeyDown(key('Space', { repeat: true }), opts);
    handleKeyDown(key('Equal', { repeat: true }), opts);
    expect(toggle).not.toHaveBeenCalled();
    expect(inc).toHaveBeenCalledOnce();
  });

  it('no hace nada en un campo de texto ni durante una composición IME', () => {
    const run = vi.fn();
    off = registerActions([{ id: 'transport.toggle', label: 'x', run }]);
    handleKeyDown(key('Space', { target: { tagName: 'TEXTAREA' } }), opts);
    handleKeyDown(key('Space', { isComposing: true }), opts);
    expect(run).not.toHaveBeenCalled();
  });

  it('anula Tab y flechas aunque su acción no esté registrada', () => {
    const e = key('ArrowLeft');
    expect(handleKeyDown(e, opts)).toBe(false);
    expect(e.preventDefault).toHaveBeenCalled();
  });

  it('las teclas mantenidas se sueltan en el keyup aunque cambie Shift', () => {
    const release = vi.fn();
    off = registerActions([{ id: 'hold.mute', label: 'x', run: vi.fn(), release }]);
    const c = new KeyboardController(opts);
    c.keydown(key('KeyM'));
    expect(c.heldCount).toBe(1);
    c.keyup({ code: 'KeyM', key: 'M' });
    expect(release).toHaveBeenCalledOnce();
    expect(c.heldCount).toBe(0);
  });

  it('releaseAll suelta todo (blur, pestaña oculta) y Meta también', () => {
    const release = vi.fn();
    off = registerActions([
      { id: 'hold.mute', label: 'x', run: vi.fn(), release },
      { id: 'hold.solo', label: 'x', run: vi.fn(), release },
    ]);
    const c = new KeyboardController(opts);
    c.keydown(key('KeyM'));
    c.keydown(key('KeyB'));
    c.releaseAll();
    expect(release).toHaveBeenCalledTimes(2);
    c.keydown(key('KeyM'));
    c.keyup({ code: 'MetaLeft', key: 'Meta' });
    expect(release).toHaveBeenCalledTimes(3);
  });
});

describe('teclado bloqueado', () => {
  it('con una ventana abierta no corre atajos ni anula teclas', () => {
    let ran = 0;
    const off = registerActions([{ id: 'transport.toggle', label: 'x', run: () => ran++ }]);
    let blocked = true;
    const kb = new KeyboardController({
      keymap: () => DEFAULT_KEYMAP,
      mode: () => 'pad',
      isMac: true,
      blocked: () => blocked,
    });
    const prevent = vi.fn();
    const ev = {
      code: 'Space',
      shiftKey: false,
      ctrlKey: false,
      metaKey: false,
      altKey: false,
      repeat: false,
      isComposing: false,
      target: null,
      preventDefault: prevent,
    };
    expect(kb.keydown(ev)).toBe(false);
    expect(ran).toBe(0);
    expect(prevent).not.toHaveBeenCalled();
    blocked = false;
    expect(kb.keydown(ev)).toBe(true);
    expect(ran).toBe(1);
    off();
  });
});

describe('formatBinding', () => {
  it('etiquetas legibles', () => {
    expect(formatBinding({ code: 'Space' }, false)).toBe('Space');
    expect(formatBinding({ code: 'Space', shift: true }, false)).toBe('⇧Space');
    expect(formatBinding({ code: 'KeyZ', mod: true }, true)).toBe('⌘Z');
    expect(formatBinding({ code: 'KeyZ', mod: true }, false)).toBe('Ctrl+Z');
    expect(formatBinding({ code: 'Slash', shift: true }, false)).toBe('?');
  });
});
