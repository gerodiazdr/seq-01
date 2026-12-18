import { useState, type CSSProperties } from 'react';
import { PPQ } from '../../audio/scheduler/timing';
import { songLengthTicks, songTimeline, MAX_SCENES } from '../../sequencer/song';
import { useProject } from '../../state/project';
import {
  addSongEntry,
  captureScene,
  launchOrJump,
  cycleScenePattern,
  deleteScene,
  moveSongEntry,
  overwriteScene,
  removeSongEntry,
  renameScene,
  setSongRepeats,
} from '../../state/songActions';
import { useTransport, type SongMode } from '../../state/transport';
import { useUi } from '../../state/ui';
import { noMouseFocus } from '../components/noMouseFocus';
import { GROUP_IDS } from '../palette';
import styles from './SongView.module.css';

function duration(ticks: number, bpm: number): string {
  const s = Math.round(((ticks / PPQ) * 60) / bpm);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

const MODES: { id: SongMode; label: string }[] = [
  { id: 'loop', label: 'LOOP ESCENA' },
  { id: 'song', label: 'SONG' },
];

/** Vista SONG: qué pattern toca cada grupo en cada escena, y la lista de la song. */
export function SongView() {
  const project = useProject((s) => s.project);
  const scene = useUi((s) => s.scene);
  const songMode = useTransport((s) => s.songMode);
  const songPos = useTransport((s) => s.songPos);
  const [renaming, setRenaming] = useState<number | null>(null);
  const { scenes, groups } = project;
  const timeline = songTimeline(project);
  const curStep = songPos ? timeline.findIndex((s) => s.entry === songPos.entry) : -1;
  const sel = scenes[scene];
  const loops = timeline.reduce((n, s) => n + s.repeats, 0);

  const status = (entry: number): { text: string; state?: 'done' | 'cur' | 'next' } => {
    const k = timeline.findIndex((s) => s.entry === entry);
    if (k < 0) return { text: 'sin escena' };
    if (curStep < 0) return { text: '' };
    if (k < curStep) return { text: '✓', state: 'done' };
    if (k === curStep)
      return { text: `▶ ${(songPos?.repeat ?? 0) + 1}/${timeline[k]!.repeats}`, state: 'cur' };
    if (k === (curStep + 1) % timeline.length) return { text: 'siguiente', state: 'next' };
    return { text: '' };
  };

  return (
    <div className={styles.song}>
      <div className={styles.matrixBox}>
        <div className={styles.matrix}>
          <div className={styles.row}>
            <span className={styles.groupHead}>GRUPO</span>
            {scenes.map((sc, i) =>
              renaming === i ? (
                <input
                  key={sc.id}
                  className={styles.rename}
                  defaultValue={sc.name}
                  aria-label={`Nombre de la escena ${i + 1}`}
                  autoFocus
                  onFocus={(e) => e.target.select()}
                  onBlur={(e) => {
                    renameScene(i, e.target.value);
                    setRenaming(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') e.currentTarget.blur();
                    if (e.key === 'Escape') {
                      e.currentTarget.value = sc.name;
                      e.currentTarget.blur();
                    }
                  }}
                />
              ) : (
                <button
                  key={sc.id}
                  type="button"
                  className={styles.sceneHead}
                  data-cur={i === scene || undefined}
                  onMouseDown={noMouseFocus}
                  onClick={() => launchOrJump(i)}
                  onDoubleClick={() => setRenaming(i)}
                  title="click: lanzar · doble click: renombrar"
                >
                  <span className={styles.mono}>{i + 1}</span>
                  <span className={styles.sceneName}>{sc.name}</span>
                </button>
              ),
            )}
            {scenes.length < MAX_SCENES && (
              <button
                type="button"
                className={styles.capture}
                onMouseDown={noMouseFocus}
                onClick={() => captureScene()}
                title="Guardar lo que suena como escena nueva"
              >
                + escena
              </button>
            )}
          </div>
          {groups.map((g, gi) => (
            <div key={g.id} className={styles.row}>
              <span className={styles.groupHead}>
                <span className={styles.dot} style={{ background: g.color }} />
                <span className={styles.groupId}>{GROUP_IDS[gi]}</span>
                <span className={styles.groupName}>{g.name || 'vacío'}</span>
              </span>
              {scenes.map((sc, i) => {
                const slot = sc.patternByGroup[gi] ?? null;
                return (
                  <button
                    key={sc.id}
                    type="button"
                    className={styles.cell}
                    data-on={slot !== null || undefined}
                    data-cur={i === scene || undefined}
                    style={{ '--group': g.color } as CSSProperties}
                    aria-label={`Escena ${i + 1}, grupo ${GROUP_IDS[gi]}: ${slot === null ? 'silencio' : `pattern ${slot + 1}`}`}
                    onMouseDown={noMouseFocus}
                    onClick={(e) => cycleScenePattern(i, gi, e.shiftKey ? -1 : 1)}
                  >
                    {slot === null ? '—' : `P${slot + 1}`}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
        <div className={styles.sceneBar}>
          {sel ? (
            <>
              <span className={styles.selName}>
                escena {scene + 1} · {sel.name}
              </span>
              <button type="button" className={styles.link} onClick={() => launchOrJump(scene)}>
                lanzar
              </button>
              <button type="button" className={styles.link} onClick={() => overwriteScene(scene)}>
                guardar lo que suena
              </button>
              <button type="button" className={styles.link} onClick={() => setRenaming(scene)}>
                renombrar
              </button>
              <button type="button" className={styles.link} onClick={() => deleteScene(scene)}>
                borrar
              </button>
              <span className={styles.hint}>
                click en una celda: pattern siguiente · ⇧: anterior
              </span>
            </>
          ) : (
            <span className={styles.hint}>
              Todavía no hay escenas: «+ escena» guarda lo que suena en cada grupo.
            </span>
          )}
        </div>
      </div>

      <div className={styles.list}>
        <div className={styles.listHead}>
          <span className={styles.title}>LISTA</span>
          <div className={styles.modes} role="radiogroup" aria-label="Modo de reproducción">
            {MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                role="radio"
                aria-checked={songMode === m.id}
                className={styles.mode}
                onMouseDown={noMouseFocus}
                onClick={() => useTransport.getState().setSongMode(m.id)}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>
        <div className={styles.entries}>
          {project.song.map((e, i) => {
            const idx = scenes.findIndex((s) => s.id === e.sceneId);
            const st = status(i);
            return (
              <div key={`${e.sceneId}-${i}`} className={styles.entry} data-state={st.state}>
                <span className={styles.mono}>{idx + 1 || '?'}</span>
                <span className={styles.entryName}>{scenes[idx]?.name ?? 'escena borrada'}</span>
                <span className={styles.repeats}>
                  <button
                    type="button"
                    className={styles.mini}
                    aria-label="Una vuelta menos"
                    onMouseDown={noMouseFocus}
                    onClick={() => setSongRepeats(i, e.repeats - 1)}
                  >
                    −
                  </button>
                  <span className={styles.mono}>×{e.repeats}</span>
                  <button
                    type="button"
                    className={styles.mini}
                    aria-label="Una vuelta más"
                    onMouseDown={noMouseFocus}
                    onClick={() => setSongRepeats(i, e.repeats + 1)}
                  >
                    +
                  </button>
                </span>
                <span className={styles.status}>{st.text}</span>
                <span className={styles.entryTools}>
                  <button
                    type="button"
                    className={styles.mini}
                    aria-label="Subir"
                    disabled={i === 0}
                    onMouseDown={noMouseFocus}
                    onClick={() => moveSongEntry(i, -1)}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className={styles.mini}
                    aria-label="Bajar"
                    disabled={i === project.song.length - 1}
                    onMouseDown={noMouseFocus}
                    onClick={() => moveSongEntry(i, 1)}
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    className={styles.mini}
                    aria-label="Quitar de la lista"
                    onMouseDown={noMouseFocus}
                    onClick={() => removeSongEntry(i)}
                  >
                    ×
                  </button>
                </span>
              </div>
            );
          })}
        </div>
        <button
          type="button"
          className={styles.add}
          disabled={!sel}
          onMouseDown={noMouseFocus}
          onClick={() => addSongEntry(scene)}
        >
          + agregar {sel ? `«${sel.name}»` : 'escena'} a la lista
        </button>
        <span className={styles.total}>
          {timeline.length
            ? `${timeline.length} ${timeline.length === 1 ? 'entrada' : 'entradas'} · ${loops} vueltas · ${duration(songLengthTicks(project), project.bpm)}`
            : 'lista vacía'}
        </span>
      </div>
    </div>
  );
}
