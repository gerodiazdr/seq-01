import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { PRODUCT_SLUG } from '../../brand';
import { bindingParts } from '../../input/keyLabels';
import type { ActionContext, KeyBinding } from '../../input/keymap';
import {
  applyOverrides,
  bindingId,
  conflictsFor,
  keymapConflicts,
  parseKeymap,
  serializeKeymap,
  type ActionRef,
  type KeyChord,
} from '../../input/keymapEdit';
import { layoutLabel, useKeyLayout } from '../../input/layout';
import { chordOf, isMacPlatform } from '../../input/match';
import { MODIFIER_CODES, reservedReason } from '../../input/reserved';
import { GRID_RESOLUTIONS } from '../../sequencer/ops';
import { useKeymap } from '../../state/keymap';
import { REPEAT_RATES, useSettings } from '../../state/settings';
import { useUi } from '../../state/ui';
import {
  actionName,
  CONTEXTS,
  familySummary,
  fold,
  shortcutRows,
  type ShortcutRow,
} from './keymapCatalog';
import { KeyCaps, Modal } from './Modal';
import styles from './SettingsDialog.module.css';

const isMac = isMacPlatform();

type Page = 'keys' | 'rec';

/** Ajustes (Shortcuts.dc.html): atajos de teclado y grabación/lanzamiento. Esc cierra. */
export function SettingsDialog() {
  const [page, setPage] = useState<Page>('keys');
  const close = () => useUi.getState().setModal(null);
  return (
    <Modal label="Ajustes" onClose={close} className={styles.dialog}>
      <nav className={styles.nav}>
        <span className={styles.navTitle}>AJUSTES</span>
        {(
          [
            ['keys', 'Atajos de teclado'],
            ['rec', 'Grabación y lanzamiento'],
          ] as const
        ).map(([id, text]) => (
          <button
            key={id}
            type="button"
            className={styles.navItem}
            aria-current={page === id ? 'page' : undefined}
            onClick={() => setPage(id)}
          >
            {text}
          </button>
        ))}
        <span className={styles.navFoot}>Se guardan en este navegador. Esc cierra.</span>
      </nav>
      <div className={styles.main}>
        {page === 'keys' ? <ShortcutEditor /> : <RecordingSettings />}
      </div>
    </Modal>
  );
}

// ── Atajos ───────────────────────────────────────────────────────────────────

type Edit = {
  ref: ActionRef;
  /** Combinación elegida que choca con otras acciones. */
  chord?: KeyChord;
  conflicts?: KeyBinding[];
  /** Combinación reservada que se intentó (sigue esperando otra). */
  warning?: string;
};

const CONTEXT_TITLE = Object.fromEntries(CONTEXTS.map((c) => [c.id, c.title])) as Record<
  ActionContext,
  string
>;

function ShortcutEditor() {
  const keymap = useKeymap((s) => s.keymap);
  const overrides = useKeymap((s) => s.overrides);
  const map = useKeyLayout((s) => s.map);
  const layout = useKeyLayout((s) => s.name);
  const label = useMemo(() => (code: string) => layoutLabel(code, map), [map]);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<ActionContext | 'all'>('all');
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const [edit, setEdit] = useState<Edit | null>(null);
  const [status, setStatus] = useState<{ text: string; error?: boolean } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const capturing = !!edit && !edit.chord;
  const byId = useMemo(() => new Map(keymap.map((b) => [bindingId(b), b] as const)), [keymap]);
  const text = (c: KeyChord) => bindingParts(c, isMac, label).join(' ');

  // Captura de la nueva tecla: antes que cualquier otro listener.
  useEffect(() => {
    if (!edit || edit.chord) return;
    const ref = edit.ref;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.repeat || MODIFIER_CODES.has(e.code)) return;
      const c = chordOf(e, isMac);
      const plain = !c.shift && !c.mod && !c.other;
      if (plain && e.code === 'Escape') return setEdit(null);
      if (plain && e.code === 'Backspace') {
        useKeymap.getState().assign(ref, null);
        return setEdit(null);
      }
      const why = reservedReason(c, isMac, text(c));
      if (why) return setEdit({ ref, warning: why });
      const chord = { code: c.code, shift: c.shift, mod: c.mod };
      const conflicts = conflictsFor(useKeymap.getState().keymap, ref, chord);
      if (conflicts.length) return setEdit({ ref, chord, conflicts });
      useKeymap.getState().assign(ref, chord);
      setEdit(null);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
    // `text` depende del layout, que no cambia mientras se captura.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [edit]);

  // Con un conflicto pendiente, Esc lo cancela en vez de cerrar los ajustes.
  useEffect(() => {
    if (!edit?.chord) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Escape') return;
      e.stopImmediatePropagation();
      setEdit(null);
    };
    // En captura: corre antes que el Esc del Modal, que escucha en burbuja.
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [edit]);

  const canSwap = (e: Edit): boolean => {
    if (!e.chord || e.conflicts?.length !== 1) return false;
    const other = e.conflicts[0]!;
    const cur = byId.get(bindingId(e.ref));
    const prev = cur ? { code: cur.code, shift: !!cur.shift, mod: !!cur.mod } : null;
    const tentative = applyOverrides({
      ...overrides,
      [bindingId(e.ref)]: e.chord,
      [bindingId(other)]: prev,
    });
    return keymapConflicts(tentative).length === 0;
  };

  const exportJson = () => {
    const blob = new Blob([serializeKeymap(keymap)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${PRODUCT_SLUG}-atajos.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatus({ text: 'Keymap exportado.' });
  };

  const importJson = async (file: File) => {
    const r = parseKeymap(await file.text(), isMac, text, actionName);
    if (!r.ok) return setStatus({ text: `No se importó: ${r.error}`, error: true });
    useKeymap.getState().replace(r.overrides);
    setEdit(null);
    setStatus({
      text: `Keymap importado${r.ignored ? ` (${r.ignored} acciones desconocidas ignoradas)` : ''}.`,
    });
  };

  const q = fold(query.trim());
  const matches = (ref: ActionRef) => {
    if (!q) return true;
    const b = byId.get(bindingId(ref));
    return fold(actionName(ref)).includes(q) || (!!b && fold(text(b)).includes(q));
  };

  const actionRow = (ref: ActionRef, nested = false) => {
    const id = bindingId(ref);
    const b = byId.get(id);
    const editing = edit && bindingId(edit.ref) === id ? edit : null;
    const clashWith = edit?.conflicts?.some((c) => bindingId(c) === id) ? edit.ref : null;
    const modified = id in overrides;
    let keys: ReactNode;
    let state: ReactNode;
    let tone: 'capture' | 'conflict' | undefined;
    if (editing && !editing.chord) {
      tone = 'capture';
      keys = (
        <span className={styles.capture}>
          apretá la nueva tecla
          <span className={styles.caret} />
        </span>
      );
      state = editing.warning ? (
        <span className={styles.warn}>
          <span className={styles.dot} data-tone="yellow" />
          {editing.warning}
        </span>
      ) : (
        <span className={styles.mono}>Esc cancela · ⌫ deja la acción sin tecla</span>
      );
    } else if (editing?.chord) {
      tone = 'conflict';
      const others = editing.conflicts ?? [];
      const where = (o: KeyBinding) =>
        o.context !== ref.context ? ` en ${CONTEXT_TITLE[o.context]}` : '';
      keys = (
        <span className={styles.keysRow}>
          <KeyCaps parts={bindingParts(editing.chord, isMac, label)} pending />
          <span className={styles.mono}>antes {b ? text(b) : 'sin tecla'}</span>
        </span>
      );
      state = (
        <span className={styles.warn}>
          <span className={styles.dot} data-tone="orange" />
          <span className={styles.clip}>
            {text(editing.chord)} ya es{' '}
            {others.map((o) => `«${actionName(o)}»${where(o)}`).join(' y ')}
          </span>
          {canSwap(editing) ? (
            <button
              type="button"
              className={styles.primary}
              onClick={() => {
                useKeymap.getState().swap(ref, editing.chord!, others[0]!);
                setEdit(null);
              }}
            >
              Intercambiar
            </button>
          ) : (
            <span className={styles.mono}>no se puede intercambiar</span>
          )}
          <button type="button" className={styles.link} onClick={() => setEdit(null)}>
            cancelar
          </button>
        </span>
      );
    } else {
      keys = b ? (
        <KeyCaps parts={bindingParts(b, isMac, label)} />
      ) : (
        <span className={styles.mono}>sin tecla</span>
      );
      state = clashWith ? (
        <span className={styles.muted}>en conflicto con «{actionName(clashWith)}»</span>
      ) : (
        <span className={styles.actions}>
          <button
            type="button"
            className={styles.link}
            onClick={() => {
              setStatus(null);
              setEdit({ ref });
            }}
          >
            cambiar
          </button>
          {modified && (
            <span className={styles.mono}>
              modificado ·{' '}
              <button
                type="button"
                className={styles.link}
                onClick={() => useKeymap.getState().reset(ref)}
              >
                restablecer
              </button>
            </span>
          )}
        </span>
      );
      if (clashWith) tone = 'conflict';
    }
    return (
      <tr key={id} data-tone={tone}>
        <th scope="row" className={nested ? styles.nested : undefined}>
          {actionName(ref)}
        </th>
        <td>{keys}</td>
        <td>{state}</td>
      </tr>
    );
  };

  const familyRows = (row: Extract<ShortcutRow, { kind: 'family' }>) => {
    const famMatch = !q || fold(row.label).includes(q);
    const members = row.refs.filter((r) => famMatch || matches(r));
    if (!members.length) return [];
    const involved = row.refs.some(
      (r) =>
        (edit && bindingId(edit.ref) === bindingId(r)) ||
        edit?.conflicts?.some((c) => bindingId(c) === bindingId(r)),
    );
    const expanded = open.has(row.key) || involved || (!!q && !famMatch);
    const modified = row.refs.filter((r) => bindingId(r) in overrides);
    const toggle = () =>
      setOpen((s) => {
        const n = new Set(s);
        if (n.has(row.key)) n.delete(row.key);
        else n.add(row.key);
        return n;
      });
    return [
      <tr key={row.key}>
        <th scope="row">
          <button
            type="button"
            className={styles.expander}
            aria-expanded={expanded}
            onClick={toggle}
          >
            <span className={styles.chev} data-open={expanded || undefined}>
              ▸
            </span>
            {row.label}
          </button>
        </th>
        <td>
          <span className={styles.summary}>{familySummary(row.refs, keymap, isMac, label)}</span>
        </td>
        <td>
          <span className={styles.actions}>
            <button type="button" className={styles.link} onClick={toggle}>
              {expanded ? 'cerrar' : `cambiar (${row.refs.length})`}
            </button>
            {modified.length > 0 && (
              <span className={styles.mono}>
                {modified.length} modificad{modified.length === 1 ? 'a' : 'as'} ·{' '}
                <button
                  type="button"
                  className={styles.link}
                  onClick={() => modified.forEach((r) => useKeymap.getState().reset(r))}
                >
                  restablecer
                </button>
              </span>
            )}
          </span>
        </td>
      </tr>,
      ...(expanded ? members.map((r) => actionRow(r, true)) : []),
    ];
  };

  const sections = CONTEXTS.filter((c) => filter === 'all' || filter === c.id).map((c) => {
    const rows = shortcutRows(c.id).flatMap((row) =>
      row.kind === 'action' ? (matches(row.ref) ? [actionRow(row.ref)] : []) : familyRows(row),
    );
    return { ...c, rows };
  });

  return (
    <div className={styles.editor} data-capturing={capturing || undefined}>
      <div className={styles.head}>
        <h1 className={styles.title}>Atajos de teclado</h1>
        <label className={styles.search}>
          <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
            <circle cx="5" cy="5" r="3.6" fill="none" stroke="currentColor" strokeWidth="1.5" />
            <path d="M8 8 L11 11" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
          <input
            aria-label="Buscar acción o tecla"
            placeholder="buscar acción o tecla"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <div className={styles.filters} role="radiogroup" aria-label="Contexto">
          {(['all', ...CONTEXTS.map((c) => c.id)] as const).map((f) => (
            <button
              key={f}
              type="button"
              role="radio"
              aria-checked={filter === f}
              className={styles.filter}
              onClick={() => setFilter(f)}
            >
              {f === 'all' ? 'TODOS' : CONTEXT_TITLE[f]}
            </button>
          ))}
        </div>
        <span className={styles.layout}>
          {layout} · {isMac ? '⌘' : 'Ctrl'} = Mod
        </span>
      </div>
      <div className={styles.scroll}>
        {sections.map((s) =>
          s.rows.length ? (
            <section key={s.id} className={styles.section}>
              <div className={styles.sectionHead}>
                <span className={styles.sectionTitle}>{s.title}</span>
                <span className={styles.muted}>{s.hint}</span>
              </div>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th scope="col">ACCIÓN</th>
                    <th scope="col">ATAJO</th>
                    <th scope="col">ESTADO</th>
                  </tr>
                </thead>
                <tbody>{s.rows}</tbody>
              </table>
            </section>
          ) : null,
        )}
        {sections.every((s) => !s.rows.length) && (
          <p className={styles.muted}>Ninguna acción coincide con «{query}».</p>
        )}
      </div>
      <div className={styles.foot}>
        {confirmReset ? (
          <>
            <button
              type="button"
              className={styles.primary}
              onClick={() => {
                useKeymap.getState().resetAll();
                setConfirmReset(false);
                setEdit(null);
                setStatus({ text: 'Se restablecieron todos los atajos.' });
              }}
            >
              Sí, restablecer todo
            </button>
            <button type="button" className={styles.button} onClick={() => setConfirmReset(false)}>
              Cancelar
            </button>
          </>
        ) : (
          <button
            type="button"
            className={styles.button}
            disabled={Object.keys(overrides).length === 0}
            onClick={() => setConfirmReset(true)}
          >
            Restablecer todo
          </button>
        )}
        <button type="button" className={styles.button} onClick={exportJson}>
          Exportar JSON
        </button>
        <button type="button" className={styles.button} onClick={() => fileRef.current?.click()}>
          Importar JSON
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) void importJson(f);
          }}
        />
        <span className={styles.status} data-error={status?.error || undefined} role="status">
          {status?.text ?? 'sin Alt en los atajos: abre menús y escribe símbolos'}
        </span>
      </div>
    </div>
  );
}

// ── Grabación y lanzamiento ──────────────────────────────────────────────────

type Choice<T> = { value: T; text: string };

function Segmented<T extends string>({
  label,
  value,
  choices,
  onChange,
}: {
  label: string;
  value: T;
  choices: readonly Choice<T>[];
  onChange: (v: T) => void;
}) {
  return (
    <div className={styles.segmented} role="radiogroup" aria-label={label}>
      {choices.map((c) => (
        <button
          key={c.value}
          type="button"
          role="radio"
          aria-checked={c.value === value}
          className={styles.filter}
          onClick={() => onChange(c.value)}
        >
          {c.text}
        </button>
      ))}
    </div>
  );
}

const plainChoices = <T extends string>(list: readonly T[]): Choice<T>[] =>
  list.map((value) => ({ value, text: value }));

function RecordingSettings() {
  const s = useSettings();
  const rows: { label: string; hint: string; control: ReactNode }[] = [
    {
      label: 'Count-in',
      hint: 'Un compás de metrónomo antes de empezar a grabar.',
      control: (
        <Segmented
          label="Count-in"
          value={s.countIn ? 'on' : 'off'}
          choices={[
            { value: 'on', text: '1 COMPÁS' },
            { value: 'off', text: 'SIN COUNT-IN' },
          ]}
          onChange={(v) => s.set({ countIn: v === 'on' })}
        />
      ),
    },
    {
      label: 'Cuantización de entrada',
      hint: 'A qué grilla se corren los golpes que grabás en vivo.',
      control: (
        <Segmented
          label="Cuantización de entrada"
          value={s.inputQuantize}
          choices={[
            { value: 'off', text: 'OFF' },
            { value: '1/16', text: '1/16' },
            { value: '1/8', text: '1/8' },
          ]}
          onChange={(v) => s.set({ inputQuantize: v })}
        />
      ),
    },
    {
      label: 'Lanzamiento',
      hint: 'Cuándo entra el pattern o la escena que pediste mientras suena.',
      control: (
        <Segmented
          label="Lanzamiento"
          value={s.launchQuantize}
          choices={[
            { value: 'bar', text: 'AL COMPÁS' },
            { value: 'pattern', text: 'AL TERMINAR EL PATTERN' },
          ]}
          onChange={(v) => s.set({ launchQuantize: v })}
        />
      ),
    },
    {
      label: 'Note repeat',
      hint: 'Rate de los golpes mientras mantenés la tecla de note repeat.',
      control: (
        <Segmented
          label="Note repeat"
          value={s.repeatRate}
          choices={plainChoices(REPEAT_RATES)}
          onChange={(v) => s.set({ repeatRate: v })}
        />
      ),
    },
    {
      label: 'Grilla del secuenciador',
      hint: 'Resolución de la vista GRID y del modo STEP.',
      control: (
        <Segmented
          label="Grilla del secuenciador"
          value={s.grid}
          choices={plainChoices(GRID_RESOLUTIONS)}
          onChange={(v) => s.set({ grid: v })}
        />
      ),
    },
  ];
  return (
    <div className={styles.editor}>
      <div className={styles.head}>
        <h1 className={styles.title}>Grabación y lanzamiento</h1>
      </div>
      <div className={styles.scroll}>
        <table className={styles.table}>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label}>
                <th scope="row" className={styles.prefLabel}>
                  {r.label}
                  <span className={styles.prefHint}>{r.hint}</span>
                </th>
                <td>{r.control}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
