import { useEffect, useMemo, useState } from 'react';
import { PRODUCT_NAME } from '../../brand';
import { bindingParts } from '../../input/keyLabels';
import type { ActionContext, KeyBinding, ModeContext } from '../../input/keymap';
import { layoutLabel, useKeyLayout } from '../../input/layout';
import { sameChord } from '../../input/keymapEdit';
import { chordOf, isMacPlatform } from '../../input/match';
import { currentBinding, useKeymap } from '../../state/keymap';
import { useUi } from '../../state/ui';
import {
  actionName,
  categoryOf,
  CONTEXTS,
  familyOf,
  shortLabel,
  type KeyCategory,
} from './keymapCatalog';
import { Modal } from './Modal';
import styles from './KeymapOverlay.module.css';

const isMac = isMacPlatform();

/** Teclado ANSI: código físico y ancho en unidades de tecla. */
const ROWS: readonly (readonly [string, number])[][] = [
  [
    ['Backquote', 1],
    ...Array.from({ length: 10 }, (_, i) => [`Digit${(i + 1) % 10}`, 1] as const),
    ['Minus', 1],
    ['Equal', 1],
    ['Backspace', 2],
  ],
  [
    ['Tab', 1.5],
    ...[...'QWERTYUIOP'].map((c) => [`Key${c}`, 1] as const),
    ['BracketLeft', 1],
    ['BracketRight', 1],
    ['Backslash', 1.5],
  ],
  [
    ['CapsLock', 1.75],
    ...[...'ASDFGHJKL'].map((c) => [`Key${c}`, 1] as const),
    ['Semicolon', 1],
    ['Quote', 1],
    ['Enter', 2.25],
  ],
  [
    ['ShiftLeft', 2.25],
    ...[...'ZXCVBNM'].map((c) => [`Key${c}`, 1] as const),
    ['Comma', 1],
    ['Period', 1],
    ['Slash', 1],
    ['ShiftRight', 2.75],
  ],
  [
    ['ControlLeft', 1.25],
    ['AltLeft', 1.25],
    ['MetaLeft', 1.25],
    ['Space', 5.75],
    ['MetaRight', 1.25],
    ['AltRight', 1.25],
    ['ArrowLeft', 1],
    ['ArrowUpDown', 1],
    ['ArrowRight', 1],
  ],
];

const MOD_GLYPH: Record<string, string> = {
  CapsLock: '⇪',
  ShiftLeft: '⇧',
  ShiftRight: '⇧',
  ControlLeft: 'Ctrl',
  AltLeft: 'Alt',
  AltRight: 'Alt',
  MetaLeft: isMac ? '⌘' : 'Win',
  MetaRight: isMac ? '⌘' : 'Win',
  ArrowUpDown: '↑↓',
};

type Face = { glyph: string; text: string; cat: KeyCategory };

/** Atajo sin modificadores de una tecla en el contexto (o en global, que también corre). */
function plainAt(keymap: readonly KeyBinding[], code: string, ctx: ActionContext) {
  const hit = (b: KeyBinding) => b.code === code && !b.shift && !b.mod;
  return (
    keymap.find((b) => b.context === ctx && hit(b)) ??
    (ctx === 'global' ? undefined : keymap.find((b) => b.context === 'global' && hit(b)))
  );
}

function faceOf(
  code: string,
  ctx: ActionContext,
  keymap: readonly KeyBinding[],
  label: (c: string) => string,
): Face {
  const glyph = MOD_GLYPH[code] ?? label(code);
  if (code === 'ShiftLeft' || code === 'ShiftRight') {
    const select = keymap.some(
      (b) => b.context === ctx && b.shift && /^(pad|step)\.select\./.test(b.actionId),
    );
    const text =
      code === 'ShiftLeft'
        ? select
          ? ctx === 'step'
            ? 'elegir paso'
            : 'elegir sin tocar'
          : ''
        : '';
    return { glyph, text, cat: 'mod' };
  }
  const isModKey = isMac ? code.startsWith('Meta') : code === 'ControlLeft';
  if (isModKey) return { glyph, text: 'Mod', cat: 'mod' };
  if (code.startsWith('Alt') || code.startsWith('Meta') || code.startsWith('Control'))
    return { glyph, text: 'sin uso', cat: 'off' };
  if (code === 'ArrowUpDown') {
    const up = plainAt(keymap, 'ArrowUp', ctx);
    return up
      ? { glyph, text: shortLabel(up.actionId).replace(/ [↑↓]$/, ''), cat: 'nav' }
      : { glyph, text: '', cat: 'off' };
  }
  const b = plainAt(keymap, code, ctx);
  return b
    ? { glyph, text: shortLabel(b.actionId), cat: categoryOf(b.actionId) }
    : { glyph, text: '', cat: 'off' };
}

/** Pares que se leen mejor juntos (`⌘ Z / ⌘ ⇧ Z`). */
const PAIRS: readonly [string, string, string][] = [
  ['transport.restart', '', 'volver al compás 1 y reproducir'],
  ['edit.undo', 'edit.redo', 'deshacer / rehacer'],
  ['edit.copy', 'edit.paste', 'copiar / pegar'],
  ['scene.prev', 'scene.next', 'escena anterior / siguiente'],
  ['bpm.dec10', 'bpm.inc10', 'BPM −10 / +10'],
  ['encoder.decFine', 'encoder.incFine', 'encoder fino − / +'],
  ['step.barPrev', 'step.barNext', 'compás anterior / siguiente'],
  ['mode.prev', '', 'modo anterior'],
];

type Combo = { keys: string; text: string };

function combosFor(
  keymap: readonly KeyBinding[],
  ctx: ActionContext,
  label: (c: string) => string,
): Combo[] {
  const fmt = (b: KeyBinding | undefined) => (b ? bindingParts(b, isMac, label).join(' ') : '—');
  const find = (id: string) =>
    currentBinding(keymap, id, ctx) ??
    (ctx === 'global' ? undefined : currentBinding(keymap, id, 'global'));
  const used = new Set<string>();
  const out: Combo[] = [];
  for (const [a, b, text] of PAIRS) {
    const ba = find(a);
    const bb = b ? find(b) : undefined;
    if (!ba && !bb) continue;
    used.add(a).add(b);
    out.push({ keys: bb ? `${fmt(ba)} / ${fmt(bb)}` : fmt(ba), text });
  }
  for (const bnd of keymap) {
    if (!(bnd.shift || bnd.mod) || used.has(bnd.actionId) || familyOf(bnd.actionId)) continue;
    if (bnd.context !== ctx && bnd.context !== 'global') continue;
    used.add(bnd.actionId);
    out.push({ keys: fmt(bnd), text: actionName(bnd).toLowerCase() });
  }
  return out;
}

type Legend = { cat: KeyCategory; title: string; text: string };

function legendFor(
  keymap: readonly KeyBinding[],
  ctx: ActionContext,
  label: (c: string) => string,
): Legend[] {
  const k = (id: string, c: ActionContext = ctx) => {
    const b = currentBinding(keymap, id, c) ?? currentBinding(keymap, id, 'global');
    return b ? bindingParts(b, isMac, label).join(' ') : '—';
  };
  const transport: Legend = {
    cat: 'play',
    title: 'TRANSPORTE',
    text: `${k('transport.toggle')} play/stop · ${k('transport.rec')} REC con count-in · ${k('transport.metronome')} metrónomo.`,
  };
  const encoders: Legend = {
    cat: 'e0',
    title: 'ENCODERS',
    text: `${k('encoder.arm.1')}–${k('encoder.arm.4')} arman los encoders 1–4 (${k('encoder.arm.5')}… los 5–8). ${k('encoder.dec')} y ${k('encoder.inc')} los giran.`,
  };
  const nav: Legend = {
    cat: 'nav',
    title: 'NAVEGAR',
    text: `${k('group.prev')} ${k('group.next')} grupo · ${k('pattern.prev')} ${k('pattern.next')} pattern · ${k('page.prev')} ${k('page.next')} página · ${k('sound.prev')} ${k('sound.next')} sonido.`,
  };
  switch (ctx) {
    case 'pad':
      return [
        {
          cat: 'pad',
          title: 'PADS',
          text: `La mano izquierda es la grilla 4×4: ${k('pad.trigger.1')} es el pad 1.`,
        },
        {
          cat: 'hold',
          title: 'MANTENER',
          text: `${k('hold.mute')} mute · ${k('hold.solo')} solo · ${k('hold.repeat')} note repeat · ${k('hold.erase')} borrar en vivo.`,
        },
        {
          cat: 'live',
          title: 'FX EN VIVO',
          text: `${k('live.tape')}–${k('live.reverse')} y ${k('live.stutter4')}–${k('live.hp')} mientras se mantienen; con ⇧ quedan prendidos (latch). Entran y salen en la semicorchea.`,
        },
        encoders,
        transport,
        nav,
      ];
    case 'keys':
      return [
        {
          cat: 'pad',
          title: 'NOTAS',
          text: `De ${k('keys.note.0')} (C) a ${k('keys.note.17')} (F de la octava siguiente), como un piano.`,
        },
        {
          cat: 'nav',
          title: 'OCTAVA Y VEL',
          text: `${k('keys.octaveDown')} ${k('keys.octaveUp')} octava · ${k('keys.velDown')} ${k('keys.velUp')} velocity ±10.`,
        },
        { cat: 'hold', title: 'MANTENER', text: `${k('hold.repeat')} + notas: note repeat.` },
        transport,
        nav,
      ];
    case 'step':
      return [
        {
          cat: 'pad',
          title: 'PASOS',
          text: `La grilla 4×4 son los 16 pasos del compás: ${k('step.toggle.1')} es el paso 1.`,
        },
        {
          cat: 'nav',
          title: 'EDITAR',
          text: `⇧ + paso lo elige para los encoders · ${k('step.barPrev')} ${k('step.barNext')} compás · ${k('step.clearSound')} borra el sonido.`,
        },
        encoders,
        transport,
        nav,
      ];
    default:
      return [
        transport,
        encoders,
        nav,
        {
          cat: 'turn',
          title: 'TEMPO',
          text: `${k('bpm.dec')} ${k('bpm.inc')} BPM ±1 · ${k('bpm.tap')} tap tempo.`,
        },
      ];
  }
}

/** Mapa de teclado (`?`, KeyMap.dc.html): qué hace cada tecla en cada modo. */
export function KeymapOverlay() {
  const mode = useUi((s) => s.mode);
  const keymap = useKeymap((s) => s.keymap);
  const map = useKeyLayout((s) => s.map);
  const layout = useKeyLayout((s) => s.name);
  const [tab, setTab] = useState<ActionContext>(mode as ModeContext);
  const label = useMemo(() => (code: string) => layoutLabel(code, map), [map]);
  const close = () => useUi.getState().setModal(null);
  // El mismo atajo que lo abre lo cierra (con la ventana abierta el teclado está bloqueado).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const c = chordOf(e, isMac);
      const open = currentBinding(useKeymap.getState().keymap, 'help.keymap', 'global');
      if (open && !c.other && !e.repeat && sameChord(open, c)) {
        e.preventDefault();
        useUi.getState().setModal(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const rows = ROWS.map((r) =>
    r.map(([code, w]) => ({ code, w, ...faceOf(code, tab, keymap, label) })),
  );
  const legend = legendFor(keymap, tab, label);
  const combos = combosFor(keymap, tab, label);
  return (
    <Modal label="Mapa de teclado" onClose={close} className={styles.dialog}>
      <div className={styles.head}>
        <h1 className={styles.title}>Mapa de teclado</h1>
        <div className={styles.tabs} role="tablist" aria-label="Contexto">
          {CONTEXTS.map((c) => (
            <button
              key={c.id}
              type="button"
              role="tab"
              aria-selected={tab === c.id}
              className={styles.tab}
              onClick={() => setTab(c.id)}
            >
              {c.title}
            </button>
          ))}
        </div>
        <span className={styles.layout}>teclado: {layout}</span>
        <button
          type="button"
          className={styles.button}
          onClick={() => useUi.getState().setModal('settings')}
        >
          editar atajos
        </button>
        <button type="button" className={styles.button} aria-label="Cerrar" onClick={close}>
          Esc · cerrar
        </button>
      </div>
      <div className={styles.body}>
        <div className={styles.left}>
          <div className={styles.keyboard} aria-hidden="true">
            {rows.map((r, i) => (
              <div key={i} className={styles.row}>
                {r.map((k) => (
                  <span
                    key={k.code}
                    className={styles.key}
                    data-cat={k.cat}
                    style={{ width: Math.round(k.w * 55 - 5) }}
                  >
                    <span className={styles.glyph}>{k.glyph}</span>
                    <span className={styles.fn}>{k.text}</span>
                  </span>
                ))}
              </div>
            ))}
          </div>
          <div className={styles.notes}>
            <span>
              Las teclas se leen por posición física: el mapa es el mismo en QWERTY US y en español
              latino, y las etiquetas siguen tu teclado.
            </span>
            <span className={styles.muted}>
              Algunos teclados no registran tres o más teclas a la vez (ghosting). No es un error de{' '}
              {PRODUCT_NAME}.
            </span>
          </div>
        </div>
        <div className={styles.right}>
          {legend.map((l) => (
            <div key={l.title} className={styles.legend}>
              <span className={styles.swatch} data-cat={l.cat} />
              <div>
                <div className={styles.legendTitle}>{l.title}</div>
                <div className={styles.legendText}>{l.text}</div>
              </div>
            </div>
          ))}
          <div className={styles.legendTitle}>COMBINACIONES</div>
          <div className={styles.combos}>
            {combos.map((c) => (
              <div key={c.keys + c.text} className={styles.combo}>
                <span className={styles.comboKeys}>{c.keys}</span>
                <span>{c.text}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  );
}
