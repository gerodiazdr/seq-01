/**
 * Resampleo desde la UI (spec §5.4): el panel (⇧↵), armar (Mod ↵) y guardar lo grabado
 * en el primer pad vacío como sampler.
 */
import { encodeWav } from '../audio/export/wav';
import { loadSynthWorklet } from '../audio/engines/synth/node';
import { getRuntime } from '../audio/runtime';
import { loadFileIntoPad } from '../ui/samplerDrop';
import { GROUP_IDS } from '../ui/palette';
import { useProject } from './project';
import { GROUP_COUNT, type Project } from './projectModel';
import { useUi } from './ui';

/** Primer pad vacío: en el grupo `gi` y después en los siguientes (dando la vuelta). */
export function findEmptyPad(p: Project, gi: number): { gi: number; si: number } | null {
  for (let k = 0; k < GROUP_COUNT; k++) {
    const g = (gi + k) % GROUP_COUNT;
    const si = p.groups[g]?.sounds.findIndex((s) => s.engine.type === 'empty') ?? -1;
    if (si >= 0) return { gi: g, si };
  }
  return null;
}

/** ⇧↵: abre o cierra el panel. */
export function toggleResamplePanel(): void {
  const ui = useUi.getState();
  ui.setModal(ui.modal === 'resample' ? null : 'resample');
}

/** Arma la grabación con lo elegido en el panel. */
export async function armResample(): Promise<boolean> {
  const rt = getRuntime();
  const ui = useUi.getState();
  if (!rt) return false;
  // Recién arrancado el worklet puede estar cargando todavía: se espera esa misma carga.
  if (!rt.synthsReady && !(await loadSynthWorklet(rt.ctx))) {
    ui.showNotice('Resampleo no disponible', 'Este navegador no cargó el AudioWorklet.');
    return false;
  }
  if (!findEmptyPad(useProject.getState().project, ui.groupIndex)) {
    ui.showNotice('No hay pads vacíos', 'Vaciá un pad para guardar el resampleo.');
    return false;
  }
  const { source, bars } = ui.resampleOpts;
  if (!rt.resampler.arm(source, bars, saveResample)) return false;
  ui.setModal(null);
  return true;
}

/** Mod ↵ con el panel abierto arma; grabando, corta en el próximo compás. */
export function applyResample(): boolean {
  const rt = getRuntime();
  if (useUi.getState().modal === 'resample') {
    void armResample();
    return true;
  }
  if (rt?.resampler.busy) {
    rt.resampler.stop();
    return true;
  }
  return false;
}

export function cancelResample(): void {
  getRuntime()?.resampler.cancel();
}

/** Guarda lo grabado en el primer pad vacío (el que esté libre ahora). */
export async function saveResample(
  channels: [Float32Array, Float32Array],
  sampleRate: number,
): Promise<void> {
  const ui = useUi.getState();
  const p = useProject.getState().project;
  const dest = findEmptyPad(p, ui.groupIndex);
  if (!dest) {
    ui.showNotice(
      'No hay pads vacíos',
      'El resampleo se descartó: vaciá un pad y grabalo de nuevo.',
    );
    return;
  }
  const taken = p.groups.flatMap((g) =>
    g.sounds.map((s) => Number(s.name.match(/^resample (\d+)$/)?.[1] ?? 0)),
  );
  const name = `resample ${Math.max(0, ...taken) + 1}`;
  const wav = encodeWav(channels, sampleRate, 24);
  await loadFileIntoPad(dest.gi, dest.si, new File([wav], `${name}.wav`, { type: 'audio/wav' }));
  const sound = useProject.getState().project.groups[dest.gi]?.sounds[dest.si];
  if (sound?.engine.type !== 'sampler') return;
  if (useUi.getState().groupIndex !== dest.gi) useUi.getState().selectGroup(dest.gi);
  useUi.getState().selectSound(dest.si);
  ui.showNotice(
    `${name} en ${GROUP_IDS[dest.gi]} ${dest.si + 1}`,
    `${(channels[0].length / sampleRate).toFixed(1).replace('.', ',')} s · se toca en PAD y KEYS, y se corta con CHOP`,
  );
}
