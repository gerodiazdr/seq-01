import { useEffect, useRef, useState } from 'react';
import { useUserPresets } from '../../persistence/userPresets';
import { presetEngine, saveSoundAsPreset } from '../../state/presetActions';
import { useSelection } from '../../state/selection';
import { useUi } from '../../state/ui';
import { Modal } from './Modal';
import styles from './SavePresetDialog.module.css';

/** Guardar preset (vista PANEL, `Mod ↵`): nombre y etiquetas; ↵ guarda, Esc cierra. */
export function SavePresetDialog() {
  const { sound } = useSelection();
  const list = useUserPresets((s) => s.list);
  const [name, setName] = useState(sound.name || 'preset');
  const [tags, setTags] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  // El Modal enfoca la ventana al abrir; después (este efecto corre más tarde) va al nombre.
  useEffect(() => {
    nameRef.current?.focus();
    nameRef.current?.select();
  }, []);
  const close = () => useUi.getState().setModal(null);
  const engine = presetEngine(sound);
  const model = sound.engine.type === 'drum' ? sound.engine.model : undefined;
  const clean = name.trim();
  const replaces = list.some((p) => p.name === clean && p.engine === engine && p.model === model);

  const save = async () => {
    if (busy || !clean) return;
    setBusy(true);
    try {
      const saved = await saveSoundAsPreset(
        clean,
        tags.split(',').map((t) => t.trim()),
      );
      if (!saved) throw new Error('Este sonido no se puede guardar como preset.');
      close();
      useUi
        .getState()
        .showNotice(
          `Preset «${saved.name}» guardado`,
          'Está en el browser, en PRESETS, marcado como tuyo.',
        );
    } catch (e) {
      // Sin espacio en IndexedDB o sin permiso: mensaje claro y el panel sigue abierto.
      const full = e instanceof DOMException && e.name === 'QuotaExceededError';
      setError(
        full
          ? 'El navegador no tiene más espacio: borrá proyectos o samples que no uses.'
          : e instanceof Error
            ? e.message
            : String(e),
      );
      setBusy(false);
    }
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      void save();
    }
  };

  return (
    <Modal label="Guardar preset" onClose={close} className={styles.dialog}>
      <div className={styles.head}>
        <h1 className={styles.title}>Guardar preset</h1>
        <button type="button" className={styles.esc} aria-label="Cerrar" onClick={close}>
          Esc
        </button>
      </div>
      <label className={styles.field}>
        <span className={styles.label}>NOMBRE</span>
        <span className={styles.input}>
          <input
            ref={nameRef}
            aria-label="Nombre del preset"
            value={name}
            maxLength={32}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={onKey}
          />
        </span>
        <span className={styles.mono}>
          {engine}
          {model ? ` · ${model}` : ''}
          {replaces ? ' · reemplaza el preset propio con ese nombre' : ''}
        </span>
      </label>
      <label className={styles.field}>
        <span className={styles.label}>ETIQUETAS</span>
        <span className={styles.input}>
          <input
            aria-label="Etiquetas"
            value={tags}
            placeholder="bass, oscuro"
            onChange={(e) => setTags(e.target.value)}
            onKeyDown={onKey}
          />
        </span>
        <span className={styles.mono}>separadas por comas (hasta 8)</span>
      </label>
      <div className={styles.foot}>
        {error && <span className={styles.error}>{error}</span>}
        <button type="button" className={styles.button} onClick={close}>
          Cancelar
        </button>
        <button
          type="button"
          className={styles.primary}
          disabled={!clean || busy}
          onClick={() => void save()}
        >
          Guardar
        </button>
      </div>
    </Modal>
  );
}
