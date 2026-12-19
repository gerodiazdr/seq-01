import { useEffect, useRef, useState, type DragEvent, type ReactNode } from 'react';
import { PROJECT_EXTENSION } from '../../brand';
import {
  deleteProject,
  duplicateProject,
  exportProject,
  importProject,
  libraryOverview,
  newProject,
  openProject,
  orphansOf,
  projectForShare,
  renameProject,
  type ProjectSummary,
  type StorageSummary,
} from '../../persistence/library';
import { saveNow, usePersistence } from '../../persistence/projects';
import { useProject } from '../../state/project';
import { useUi } from '../../state/ui';
import { encodeShare, shareUrl } from '../../state/shareActions';
import { downloadBlob } from '../files';
import { formatBytes, relativeDate } from '../format';
import { Modal } from './Modal';
import styles from './ProjectsDialog.module.css';

type RowMode =
  { id: string; kind: 'rename' } | { id: string; kind: 'delete'; samples: number; bytes: number };

const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));

function Icon({ d }: { d: string }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <path
        d={d}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const ICONS = {
  open: 'M3 8 H12 M8.5 4.5 L12 8 L8.5 11.5',
  duplicate: 'M2.5 5 H10 V13.5 H2.5 Z M5.5 2.5 H13.5 V11',
  rename: 'M3 13.5 H13 M4.2 10.8 L10.6 4.4 L12.1 5.9 L5.7 12.3 H4.2 Z',
  export: 'M8 2.5 V9.6 M4.8 6.5 L8 9.7 L11.2 6.5 M3 13 H13',
  delete: 'M3 4.5 H13 M6.2 4.5 V2.8 H9.8 V4.5 M4.6 4.5 L5.2 13.3 H10.8 L11.4 4.5',
  upload: 'M8 13 V5.5 M4.8 8.5 L8 5.3 L11.2 8.5 M3 2.8 H13',
  link: 'M6.8 9.2 L9.2 6.8 M7.4 4.6 L8.6 3.4 A2.5 2.5 0 0 1 12.6 7.4 L11.4 8.6 M8.6 11.4 L7.4 12.6 A2.5 2.5 0 0 1 3.4 8.6 L4.6 7.4',
};

/** Proyectos (Projects.dc.html): los de este navegador, import y export. */
export function ProjectsDialog() {
  const currentId = useProject((s) => s.project.id);
  const currentName = useProject((s) => s.project.name);
  const [list, setList] = useState<ProjectSummary[] | null>(null);
  const [storage, setStorage] = useState<StorageSummary | null>(null);
  const [row, setRow] = useState<RowMode | null>(null);
  const [status, setStatus] = useState<{ text: string; error?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  /** Link para copiar a mano (si el portapapeles no dejó). */
  const [manual, setManual] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const close = () => useUi.getState().setModal(null);

  // La biblioteca se vuelve a leer al cambiar `version` (después de cada acción) o el nombre abierto.
  const [version, setVersion] = useState(0);
  const refresh = () => setVersion((v) => v + 1);
  useEffect(() => {
    let alive = true;
    // Lo que está sin guardar entra primero, así la lista siempre muestra el abierto al día.
    (usePersistence.getState().status === 'dirty' ? saveNow() : Promise.resolve())
      .then(libraryOverview)
      .then(
        (o) => {
          if (!alive) return;
          setList(o.projects);
          setStorage(o.storage);
        },
        (e: unknown) =>
          alive &&
          setStatus({ text: `No se pudo leer la biblioteca: ${errorText(e)}`, error: true }),
      );
    return () => {
      alive = false;
    };
  }, [version, currentName]);

  const run = async (job: () => Promise<string | void>, closeAfter = false) => {
    setBusy(true);
    try {
      const text = await job();
      if (text) setStatus({ text });
      setRow(null);
      if (closeAfter) close();
      else refresh();
    } catch (e) {
      setStatus({ text: errorText(e), error: true });
    } finally {
      setBusy(false);
    }
  };

  const importFiles = (files: FileList | File[]) =>
    run(async () => {
      const names: string[] = [];
      for (const f of files) {
        const r = await importProject(f);
        names.push(`«${r.name}»${r.samples ? ` con ${r.samples} samples` : ''}`);
      }
      return `Importado: ${names.join(', ')}.`;
    });

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOver(false);
    if (e.dataTransfer.files.length) void importFiles(e.dataTransfer.files);
  };

  const askDelete = async (p: ProjectSummary) => {
    const o = await orphansOf(p.id);
    setRow({ id: p.id, kind: 'delete', samples: o.count, bytes: o.bytes });
  };

  const actions = (p: ProjectSummary): ReactNode => {
    if (row?.id === p.id && row.kind === 'rename')
      return <span className={styles.mono}>↵ guardar · Esc cancelar</span>;
    if (row?.id === p.id && row.kind === 'delete')
      return (
        <span className={styles.actions}>
          <button
            type="button"
            className={styles.primarySmall}
            disabled={busy}
            onClick={() => void run(() => deleteProject(p.id).then(() => `Se borró «${p.name}».`))}
          >
            Borrar
          </button>
          <button type="button" className={styles.link} onClick={() => setRow(null)}>
            cancelar
          </button>
        </span>
      );
    const icon = (label: string, d: string, onClick: () => void) => (
      <button
        type="button"
        className={styles.iconButton}
        aria-label={label}
        title={label}
        disabled={busy}
        onClick={onClick}
      >
        <Icon d={d} />
      </button>
    );
    const exportIcon = icon(
      `Exportar ${p.samples ? `${PROJECT_EXTENSION}.zip` : `${PROJECT_EXTENSION}.json`}`,
      ICONS.export,
      () =>
        void run(async () => {
          const out = await exportProject(p.id);
          downloadBlob(out.blob, out.fileName);
          return `Exportado: ${out.fileName}${out.missing ? ` (faltan ${out.missing} samples en este navegador)` : ''}.`;
        }),
    );
    const linkIcon = icon(
      'Copiar link para compartir',
      ICONS.link,
      () =>
        void run(async () => {
          const link = await encodeShare(await projectForShare(p.id));
          const kb = (link.chars / 1024).toFixed(1).replace('.', ',');
          if (!link.ok)
            return `El link pasaría de 8 KB (${kb} KB): compartí el ${PROJECT_EXTENSION}.json (exportar).`;
          const url = shareUrl(link.hash);
          try {
            await navigator.clipboard.writeText(url);
          } catch {
            setManual(url);
            return 'No se pudo copiar solo: copiá el link de abajo.';
          }
          const empty = link.emptied
            ? ` Los ${link.emptied} pads con samples llegan vacíos (el link no lleva audio).`
            : '';
          return `Link copiado (${kb} KB).${empty}`;
        }),
    );
    // El abierto se guarda solo: se puede exportar, pero no abrir ni borrar.
    if (p.id === currentId)
      return (
        <span className={styles.icons}>
          {linkIcon}
          {exportIcon}
          <span className={styles.muted}>guardado solo</span>
        </span>
      );
    return (
      <span className={styles.icons}>
        {icon('Abrir', ICONS.open, () => void run(() => openProject(p.id), true))}
        {icon(
          'Duplicar',
          ICONS.duplicate,
          () => void run(() => duplicateProject(p.id).then(() => `Se duplicó «${p.name}».`)),
        )}
        {icon('Renombrar', ICONS.rename, () => setRow({ id: p.id, kind: 'rename' }))}
        {linkIcon}
        {exportIcon}
        {icon('Borrar', ICONS.delete, () => void askDelete(p))}
      </span>
    );
  };

  const total = storage ? storage.projectBytes + storage.sampleBytes : 0;
  const samplePct = total ? (storage!.sampleBytes / total) * 100 : 0;

  return (
    <Modal label="Proyectos" onClose={close} className={styles.dialog}>
      <div className={styles.head}>
        <h1 className={styles.title}>Proyectos</h1>
        <span className={styles.mono}>
          {list ? `${list.length} en este navegador · por fecha` : 'leyendo…'}
        </span>
        <button
          type="button"
          className={styles.button}
          disabled={busy}
          onClick={() => fileRef.current?.click()}
        >
          Importar {PROJECT_EXTENSION}.json o .zip
        </button>
        <button
          type="button"
          className={styles.primary}
          disabled={busy}
          onClick={() => void run(newProject, true)}
        >
          Nuevo proyecto
        </button>
        <button type="button" className={styles.esc} aria-label="Cerrar" onClick={close}>
          Esc
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".json,.zip,application/json,application/zip"
          multiple
          hidden
          onChange={(e) => {
            const files = e.target.files ? [...e.target.files] : [];
            e.target.value = '';
            if (files.length) void importFiles(files);
          }}
        />
      </div>

      <div className={styles.tableBox}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">NOMBRE</th>
              <th scope="col">BPM</th>
              <th scope="col">ESCENAS</th>
              <th scope="col">SAMPLES</th>
              <th scope="col">MODIFICADO</th>
              <th scope="col">ACCIONES</th>
            </tr>
          </thead>
          <tbody>
            {list?.map((p) => {
              const deleting = row?.id === p.id && row.kind === 'delete' ? row : null;
              const renaming = row?.id === p.id && row.kind === 'rename';
              return (
                <tr
                  key={p.id}
                  data-tone={deleting ? 'delete' : undefined}
                  data-current={p.id === currentId || undefined}
                >
                  <th scope="row">
                    {renaming ? (
                      <input
                        className={styles.rename}
                        aria-label="Nuevo nombre del proyecto"
                        defaultValue={p.name}
                        autoFocus
                        onFocus={(e) => e.target.select()}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter')
                            void run(() => renameProject(p.id, e.currentTarget.value));
                          if (e.key === 'Escape') {
                            // Cancela el renombre sin cerrar la ventana.
                            e.nativeEvent.stopImmediatePropagation();
                            setRow(null);
                          }
                        }}
                        onBlur={() => setRow(null)}
                      />
                    ) : (
                      <span className={styles.nameCell}>
                        <button
                          type="button"
                          className={styles.name}
                          onClick={() =>
                            p.id !== currentId && void run(() => openProject(p.id), true)
                          }
                          onDoubleClick={() => setRow({ id: p.id, kind: 'rename' })}
                        >
                          {p.name}
                        </button>
                        {p.id === currentId && <span className={styles.badge}>ABIERTO</span>}
                      </span>
                    )}
                  </th>
                  <td className={styles.m}>{Math.round(p.bpm)}</td>
                  <td className={styles.m}>{p.scenes}</td>
                  <td className={deleting ? undefined : styles.m}>
                    {deleting ? (
                      <span className={styles.warn}>
                        <span className={styles.dot} />
                        {deleting.samples
                          ? `se borran ${deleting.samples} samples (${formatBytes(deleting.bytes)})`
                          : 'no se borra ningún sample'}
                      </span>
                    ) : p.samples ? (
                      `${p.samples} · ${formatBytes(p.sampleBytes)}`
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className={styles.m}>{relativeDate(p.updatedAt)}</td>
                  <td>{actions(p)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div
        className={styles.drop}
        data-over={dragOver || undefined}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={onDrop}
      >
        <Icon d={ICONS.upload} />
        Soltá acá un {PROJECT_EXTENSION}.json (sin samples) o un {PROJECT_EXTENSION}.zip (con
        samples)
      </div>

      <div className={styles.foot}>
        <span className={styles.label}>ESTE NAVEGADOR</span>
        <span className={styles.meter} aria-hidden="true">
          <span style={{ width: `${samplePct}%` }} className={styles.meterSamples} />
          <span style={{ width: `${100 - samplePct}%` }} className={styles.meterProjects} />
        </span>
        <span className={styles.mono}>
          {storage
            ? `samples ${formatBytes(storage.sampleBytes)} · proyectos ${formatBytes(storage.projectBytes)}`
            : ''}
        </span>
        {manual && (
          <input
            className={styles.manual}
            readOnly
            value={manual}
            aria-label="Link del proyecto"
            autoFocus
            onFocus={(e) => e.currentTarget.select()}
          />
        )}
        <span
          className={styles.status}
          data-error={status?.error || undefined}
          role="status"
          title={status?.text}
        >
          {status?.text ?? 'Para llevar los samples a otra máquina, exportá el .zip.'}
        </span>
      </div>
    </Modal>
  );
}
