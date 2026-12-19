/**
 * Edición del keymap (Fase 7): los cambios del usuario se guardan como diferencias
 * sobre el mapa por defecto, por contexto y acción (`hold.repeat` está en PAD y en KEYS).
 */
import { LEGACY_SLUG, PRODUCT_SLUG } from '../brand';
import { DEFAULT_KEYMAP, type ActionContext, type KeyBinding } from './keymap';
import { reservedReason } from './reserved';

export type KeyChord = { code: string; shift?: boolean; mod?: boolean };
/** `null` = la acción quedó sin tecla. */
export type Overrides = Record<string, KeyChord | null>;
export type ActionRef = { actionId: string; context: ActionContext };

export const bindingId = (b: ActionRef): string => `${b.context}:${b.actionId}`;

export const sameChord = (a: KeyChord, b: KeyChord): boolean =>
  a.code === b.code && !!a.shift === !!b.shift && !!a.mod === !!b.mod;

/** Global choca con todos los modos; los modos entre sí no (nunca están activos a la vez). */
export const contextsCollide = (a: ActionContext, b: ActionContext): boolean =>
  a === b || a === 'global' || b === 'global';

export function applyOverrides(
  overrides: Overrides,
  defaults: readonly KeyBinding[] = DEFAULT_KEYMAP,
): KeyBinding[] {
  return defaults.flatMap((b) => {
    const id = bindingId(b);
    if (!(id in overrides)) return [b];
    const o = overrides[id];
    if (!o) return [];
    return [
      { actionId: b.actionId, context: b.context, code: o.code, shift: !!o.shift, mod: !!o.mod },
    ];
  });
}

/** Atajos que chocarían si `target` pasara a usar `chord`. */
export function conflictsFor(
  keymap: readonly KeyBinding[],
  target: ActionRef,
  chord: KeyChord,
): KeyBinding[] {
  return keymap.filter(
    (b) =>
      bindingId(b) !== bindingId(target) &&
      contextsCollide(b.context, target.context) &&
      sameChord(b, chord),
  );
}

/** Todos los pares en conflicto de un keymap. */
export function keymapConflicts(keymap: readonly KeyBinding[]): [KeyBinding, KeyBinding][] {
  const out: [KeyBinding, KeyBinding][] = [];
  keymap.forEach((a, i) => {
    for (const b of keymap.slice(i + 1))
      if (contextsCollide(a.context, b.context) && sameChord(a, b)) out.push([a, b]);
  });
  return out;
}

/** Diferencias de `keymap` respecto del mapa por defecto. */
export function diffFromDefaults(
  keymap: readonly KeyBinding[],
  defaults: readonly KeyBinding[] = DEFAULT_KEYMAP,
): Overrides {
  const byId = new Map(keymap.map((b) => [bindingId(b), b] as const));
  const out: Overrides = {};
  for (const d of defaults) {
    const b = byId.get(bindingId(d));
    if (!b) out[bindingId(d)] = null;
    else if (!sameChord(b, d)) out[bindingId(d)] = { code: b.code, shift: !!b.shift, mod: !!b.mod };
  }
  return out;
}

const FORMAT = `${PRODUCT_SLUG}-keymap`;
/** Formato con el nombre anterior de la app: se sigue aceptando al importar. */
const LEGACY_FORMAT = `${LEGACY_SLUG}-keymap`;

/** Exporta todas las acciones; las que quedaron sin tecla van con `code: null`. */
export function serializeKeymap(
  keymap: readonly KeyBinding[],
  defaults: readonly KeyBinding[] = DEFAULT_KEYMAP,
): string {
  const byId = new Map(keymap.map((b) => [bindingId(b), b] as const));
  const bindings = defaults.map(({ actionId, context }) => {
    const b = byId.get(bindingId({ actionId, context }));
    return b
      ? { actionId, context, code: b.code, shift: !!b.shift, mod: !!b.mod }
      : { actionId, context, code: null };
  });
  return JSON.stringify({ format: FORMAT, version: 1, bindings }, null, 2);
}

export type ImportResult =
  { ok: true; overrides: Overrides; ignored: number } | { ok: false; error: string };

const CODE_RE = /^[A-Za-z][A-Za-z0-9]{0,24}$/;

/**
 * Lee un keymap exportado. Las acciones que faltan en el archivo vuelven a su
 * atajo por defecto; las desconocidas se ignoran. No acepta combinaciones
 * reservadas ni conflictos.
 */
export function parseKeymap(
  text: string,
  isMac: boolean,
  label: (c: KeyChord) => string,
  name: (b: ActionRef) => string = (b) => b.actionId,
  defaults: readonly KeyBinding[] = DEFAULT_KEYMAP,
): ImportResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: 'El archivo no es JSON válido.' };
  }
  const d = data as { format?: unknown; bindings?: unknown };
  if (!d || (d.format !== FORMAT && d.format !== LEGACY_FORMAT) || !Array.isArray(d.bindings))
    return { ok: false, error: 'No es un keymap de este programa.' };
  const known = new Map(defaults.map((b) => [bindingId(b), b] as const));
  const seen = new Map<string, KeyBinding | null>();
  let ignored = 0;
  for (const raw of d.bindings as unknown[]) {
    const r = raw as Partial<KeyBinding> & { code?: unknown };
    const id =
      typeof r?.actionId === 'string' && typeof r.context === 'string'
        ? `${r.context}:${r.actionId}`
        : '';
    const def = known.get(id);
    if (!def) {
      ignored++;
      continue;
    }
    if (r.code === null) {
      seen.set(id, null);
      continue;
    }
    if (typeof r.code !== 'string' || !CODE_RE.test(r.code))
      return { ok: false, error: `Tecla inválida en «${name(def)}».` };
    const chord = { code: r.code, shift: r.shift === true, mod: r.mod === true };
    const why = reservedReason({ ...chord, other: false }, isMac, label(chord));
    if (why) return { ok: false, error: why };
    seen.set(id, { actionId: def.actionId, context: def.context, ...chord });
  }
  const keymap = defaults.flatMap((b) => {
    const id = bindingId(b);
    if (!seen.has(id)) return [b];
    const s = seen.get(id);
    return s ? [s] : [];
  });
  const clash = keymapConflicts(keymap)[0];
  if (clash) {
    const [a, b] = clash;
    return { ok: false, error: `${label(a)} está en «${name(a)}» y en «${name(b)}».` };
  }
  return { ok: true, overrides: diffFromDefaults(keymap, defaults), ignored };
}
