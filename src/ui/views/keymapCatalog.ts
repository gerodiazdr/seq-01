/**
 * Cómo se presentan las acciones en el editor de atajos y en el mapa de teclado:
 * nombres, familias (los 16 pads, las 18 notas…), etiquetas cortas y categorías.
 */
import { getAction } from '../../input/actions';
import { bindingParts } from '../../input/keyLabels';
import { DEFAULT_KEYMAP, type ActionContext, type KeyBinding } from '../../input/keymap';
import { bindingId, type ActionRef } from '../../input/keymapEdit';

export const CONTEXTS: readonly { id: ActionContext; title: string; hint: string }[] = [
  { id: 'global', title: 'GLOBAL', hint: 'activos en todos los modos' },
  { id: 'pad', title: 'PAD', hint: 'la mano izquierda toca los pads' },
  { id: 'keys', title: 'KEYS', hint: 'el sonido elegido se toca cromático' },
  { id: 'step', title: 'STEP', hint: 'la grilla 4×4 son los 16 pasos del compás' },
];

/** Acciones numeradas que el editor agrupa en una fila desplegable. */
const FAMILIES: readonly { prefix: string; label: string; match?: (id: string) => boolean }[] = [
  { prefix: 'pad.trigger.', label: 'Disparar pads 1–16' },
  { prefix: 'pad.select.', label: 'Seleccionar sin disparar' },
  { prefix: 'keys.note.', label: 'Notas (de C a F de la octava siguiente)' },
  { prefix: 'step.toggle.', label: 'Prender o apagar pasos 1–16' },
  { prefix: 'step.select.', label: 'Elegir paso para editarlo' },
  { prefix: 'encoder.arm.', label: 'Armar encoders 1–8' },
  {
    prefix: 'live.hold',
    label: 'FX en vivo (mientras se mantiene la tecla)',
    match: (id) => id.startsWith('live.') && !id.endsWith('.latch'),
  },
  {
    prefix: 'live.latch',
    label: 'FX en vivo en latch',
    match: (id) => id.startsWith('live.') && id.endsWith('.latch'),
  },
];

export function familyOf(actionId: string): { prefix: string; label: string } | undefined {
  return FAMILIES.find((f) => (f.match ? f.match(actionId) : actionId.startsWith(f.prefix)));
}

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

/** Nombre de una acción para el editor. */
export function actionName(ref: ActionRef): string {
  const n = Number(ref.actionId.split('.').pop());
  if (ref.actionId.startsWith('pad.trigger.')) return `Disparar pad ${n}`;
  if (ref.actionId.startsWith('pad.select.')) return `Seleccionar pad ${n}`;
  if (ref.actionId.startsWith('step.toggle.')) return `Paso ${n}`;
  if (ref.actionId.startsWith('step.select.')) return `Elegir paso ${n}`;
  if (ref.actionId.startsWith('keys.note.'))
    return `Nota ${NOTE_NAMES[n % 12]}${n >= 12 ? ' (octava siguiente)' : ''}`;
  if (ref.actionId.startsWith('encoder.arm.')) return `Armar encoder ${n}`;
  return getAction(ref.actionId)?.label ?? ref.actionId;
}

const SHORT: Record<string, string> = {
  'transport.toggle': 'play / stop',
  'transport.restart': 'desde 1',
  'transport.rec': 'REC',
  'transport.metronome': 'metrónomo',
  'mode.next': 'modo',
  'mode.prev': 'modo ←',
  'ui.escape': 'volver',
  'sound.prev': 'sonido ↑',
  'sound.next': 'sonido ↓',
  'fx.layer': 'capa FX',
  'fx.scope': 'alcance',
  'page.prev': 'página ←',
  'page.next': 'página →',
  'group.prev': 'grupo ←',
  'group.next': 'grupo →',
  'pattern.prev': 'pattern ←',
  'pattern.next': 'pattern →',
  'scene.prev': 'escena ←',
  'scene.next': 'escena →',
  'bpm.dec': 'BPM −',
  'bpm.inc': 'BPM +',
  'bpm.tap': 'tap',
  'encoder.dec': 'gira −',
  'encoder.inc': 'gira +',
  'pad.velocity16': '16 vel',
  'hold.mute': 'mute · mant.',
  'hold.solo': 'solo · mant.',
  'hold.erase': 'borrar · mantener',
  'hold.repeat': 'repeat · mant.',
  'hold.fill': 'fill · mant.',
  'step.generate': 'generar',
  'step.lengthDown': 'largo −',
  'step.lengthUp': 'largo +',
  'keys.page': 'KEYS',
  'keys.octaveDown': 'octava −',
  'keys.octaveUp': 'octava +',
  'keys.velDown': 'vel −',
  'keys.velUp': 'vel +',
  'step.clearSound': 'borrar sonido',
  'view.next': 'vista',
  'view.panel': 'PANEL',
  'main.assign': 'fijar MAIN',
  'resample.open': 'resampleo',
  'live.tape': 'tape stop',
  'live.crusher': 'crusher',
  'live.delayThrow': 'delay throw',
  'live.reverbThrow': 'reverb throw',
  'live.reverse': 'reverse',
  'live.stutter4': 'stutter 1/4',
  'live.stutter8': 'stutter 1/8',
  'live.stutter16': 'stutter 1/16',
  'live.stutter32': 'stutter 1/32',
  'live.lp': 'filtro LP',
  'live.hp': 'filtro HP',
};

/** Texto corto para la cara de una tecla en el mapa. */
export function shortLabel(actionId: string): string {
  const n = Number(actionId.split('.').pop());
  if (actionId.startsWith('pad.trigger.')) return `pad ${n}`;
  if (actionId.startsWith('step.toggle.')) return `paso ${n}`;
  if (actionId.startsWith('keys.note.')) return `${NOTE_NAMES[n % 12]}${n >= 12 ? ' +1' : ''}`;
  if (actionId.startsWith('encoder.arm.')) return `arma ${n}`;
  return SHORT[actionId] ?? getAction(actionId)?.label.toLowerCase() ?? actionId;
}

export type KeyCategory =
  | 'pad'
  | 'hold'
  | 'live'
  | 'e0'
  | 'e1'
  | 'e2'
  | 'e3'
  | 'turn'
  | 'rec'
  | 'play'
  | 'nav'
  | 'mod'
  | 'off';

export function categoryOf(actionId: string): KeyCategory {
  if (/^(pad\.trigger|step\.toggle|keys\.note)\./.test(actionId)) return 'pad';
  if (actionId.startsWith('hold.')) return 'hold';
  if (actionId.startsWith('live.')) return 'live';
  if (actionId.startsWith('encoder.arm.'))
    return `e${(Number(actionId.split('.').pop()) - 1) % 4}` as KeyCategory;
  if (actionId.startsWith('encoder.')) return 'turn';
  if (actionId === 'transport.rec') return 'rec';
  if (actionId === 'transport.toggle') return 'play';
  return 'nav';
}

export type ShortcutRow =
  | { kind: 'action'; ref: ActionRef }
  | { kind: 'family'; key: string; label: string; context: ActionContext; refs: ActionRef[] };

/** Filas del editor para un contexto, en el orden del mapa por defecto. */
export function shortcutRows(context: ActionContext): ShortcutRow[] {
  const rows: ShortcutRow[] = [];
  const families = new Map<string, Extract<ShortcutRow, { kind: 'family' }>>();
  for (const b of DEFAULT_KEYMAP) {
    if (b.context !== context) continue;
    const ref = { actionId: b.actionId, context: b.context };
    const fam = familyOf(b.actionId);
    if (!fam) {
      rows.push({ kind: 'action', ref });
      continue;
    }
    let row = families.get(fam.prefix);
    if (!row) {
      row = {
        kind: 'family',
        key: `${context}:${fam.prefix}`,
        label: fam.label,
        context,
        refs: [],
      };
      families.set(fam.prefix, row);
      rows.push(row);
    }
    row.refs.push(ref);
  }
  return rows;
}

/** Resumen de los atajos de una familia: `⇧ Z X C V …` o las teclas en orden. */
export function familySummary(
  refs: readonly ActionRef[],
  keymap: readonly KeyBinding[],
  isMac: boolean,
  label: (code: string) => string,
): string {
  const byId = new Map(keymap.map((b) => [bindingId(b), b] as const));
  const bound = refs.map((r) => byId.get(bindingId(r)));
  const shared = bound.every((b) => b?.shift) ? '⇧ ' : '';
  const keys = bound.map((b) => {
    if (!b) return '·';
    const parts = bindingParts(b, isMac, label);
    return shared ? parts[parts.length - 1] : parts.join('');
  });
  return shared + keys.join(' ');
}

/** Normaliza para buscar sin acentos ni mayúsculas. */
export const fold = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
