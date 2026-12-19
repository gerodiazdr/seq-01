/** Arrastrar un archivo de audio sobre un pad lo convierte en sampler (spec §5.4). */
import { samplerDefaults } from '../audio/engines/sampler/params';
import { getRuntime } from '../audio/runtime';
import { sampleHash, storeSample } from '../persistence/samples';
import { update } from '../state/project';
import { createSound } from '../state/projectModel';
import { useUi } from '../state/ui';

export async function loadFileIntoPad(gi: number, si: number, file: File): Promise<void> {
  const rt = getRuntime();
  const ui = useUi.getState();
  if (!rt) return;
  const bytes = await file.arrayBuffer();
  const id = await sampleHash(bytes);
  try {
    await rt.samples.add(rt.ctx, id, file.name, bytes);
  } catch (e) {
    ui.showNotice(`No se pudo leer ${file.name}`, e instanceof Error ? e.message : String(e));
    return;
  }
  try {
    await storeSample(file.name, file.type, bytes);
  } catch (e) {
    // Punto de falla 32: sin espacio en IndexedDB hay que decirlo claro.
    const full = e instanceof DOMException && e.name === 'QuotaExceededError';
    ui.showNotice(
      `${file.name} se cargó`,
      full
        ? 'Pero el navegador no tiene más espacio para guardarlo: borrá proyectos o samples que no uses. Así se pierde al recargar.'
        : 'Pero no se pudo guardar en este navegador: se va a perder al recargar.',
    );
  }
  const name = file.name.replace(/\.[^.]+$/, '').slice(0, 24) || 'sample';
  update((d) => {
    const g = d.groups[gi];
    if (!g) return;
    g.sounds[si] = createSound({
      name,
      engine: { type: 'sampler', sampleId: id, params: samplerDefaults() },
      rootNote: 60,
    });
    if (!g.name) g.name = 'SAMPLES';
  });
  ui.selectSound(si);
}
