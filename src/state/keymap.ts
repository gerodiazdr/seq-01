/**
 * Keymap del usuario: el mapa por defecto más sus cambios, guardados en este
 * navegador (localStorage; pesa poco). El teclado y las etiquetas leen de acá.
 */
import { create } from 'zustand';
import { PRODUCT_SLUG } from '../brand';
import { DEFAULT_KEYMAP, type ActionContext, type KeyBinding } from '../input/keymap';
import {
  applyOverrides,
  bindingId,
  type ActionRef,
  type KeyChord,
  type Overrides,
} from '../input/keymapEdit';

const KEY = `${PRODUCT_SLUG}:keymap`;

function load(): Overrides {
  try {
    const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const known = new Set(DEFAULT_KEYMAP.map(bindingId));
    const out: Overrides = {};
    for (const [id, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (!known.has(id)) continue;
      const c = v as KeyChord | null;
      if (c === null) out[id] = null;
      else if (typeof c?.code === 'string')
        out[id] = { code: c.code, shift: !!c.shift, mod: !!c.mod };
    }
    return out;
  } catch {
    return {};
  }
}

function save(o: Overrides) {
  try {
    if (Object.keys(o).length) localStorage.setItem(KEY, JSON.stringify(o));
    else localStorage.removeItem(KEY);
  } catch {
    // Sin almacenamiento: los cambios valen solo para esta sesión.
  }
}

type KeymapState = {
  overrides: Overrides;
  keymap: KeyBinding[];
  /** Asigna un atajo (o ninguno, con `null`). */
  assign: (ref: ActionRef, chord: KeyChord | null) => void;
  /** Asigna `chord` a `ref` y le pasa a `other` el atajo que tenía `ref`. */
  swap: (ref: ActionRef, chord: KeyChord, other: ActionRef) => void;
  reset: (ref: ActionRef) => void;
  resetAll: () => void;
  replace: (overrides: Overrides) => void;
};

const defaultOf = (ref: ActionRef) => DEFAULT_KEYMAP.find((b) => bindingId(b) === bindingId(ref));

/** Guarda solo lo que difiere del mapa por defecto. */
function normalize(o: Overrides): Overrides {
  const out: Overrides = {};
  for (const [id, c] of Object.entries(o)) {
    const d = DEFAULT_KEYMAP.find((b) => bindingId(b) === id);
    if (!d) continue;
    const same = c && c.code === d.code && !!c.shift === !!d.shift && !!c.mod === !!d.mod;
    if (!same) out[id] = c ? { code: c.code, shift: !!c.shift, mod: !!c.mod } : null;
  }
  return out;
}

export const useKeymap = create<KeymapState>()((set, get) => {
  const commit = (o: Overrides) => {
    const overrides = normalize(o);
    save(overrides);
    set({ overrides, keymap: applyOverrides(overrides) });
  };
  const initial = load();
  return {
    overrides: initial,
    keymap: applyOverrides(initial),
    assign: (ref, chord) => commit({ ...get().overrides, [bindingId(ref)]: chord }),
    swap: (ref, chord, other) => {
      const current = get().keymap.find((b) => bindingId(b) === bindingId(ref)) ?? null;
      const prev = current ? { code: current.code, shift: current.shift, mod: current.mod } : null;
      commit({ ...get().overrides, [bindingId(ref)]: chord, [bindingId(other)]: prev });
    },
    reset: (ref) => {
      const { [bindingId(ref)]: _gone, ...rest } = get().overrides;
      commit(rest);
    },
    resetAll: () => commit({}),
    replace: (overrides) => commit(overrides),
  };
});

/** Atajo actual de una acción en un contexto (o undefined si quedó sin tecla). */
export function currentBinding(
  keymap: readonly KeyBinding[],
  actionId: string,
  context: ActionContext,
): KeyBinding | undefined {
  return keymap.find((b) => b.actionId === actionId && b.context === context);
}

export const isModified = (overrides: Overrides, ref: ActionRef): boolean =>
  bindingId(ref) in overrides;

export { defaultOf };
