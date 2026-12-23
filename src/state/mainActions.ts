/**
 * MAIN propia (spec §5.4): `Mod+F` fija el encoder armado en una de las 8 ranuras
 * (`5–8` las 1–4, `⇧5–8` las 5–8; `Esc` cancela). Si el parámetro ya estaba en la MAIN,
 * cambia de ranura. Vale para cualquier engine: sale del schema.
 */
import { update } from './project';
import { MAIN_SLOTS, type MainSlots } from './projectModel';
import { currentSelection } from './selection';
import { engineMain, soundParamPages } from './soundParams';
import { useUi } from './ui';

/** El parámetro de engine del encoder armado en la página actual, si hay uno. */
function armedParam(): { id: string; label: string } | null {
  const ui = useUi.getState();
  if (ui.armedEncoder === null || ui.fxTarget || ui.selectedStep !== null || ui.generate)
    return null;
  if (ui.keysPage && ui.mode === 'keys') return null;
  const pages = soundParamPages(currentSelection().sound);
  const p = pages[Math.min(ui.paramPage, pages.length - 1)]?.params[ui.armedEncoder];
  return p && p.target === 'engine' ? { id: p.id, label: p.label } : null;
}

/** `Mod+F`: espera la ranura para el encoder armado (o avisa qué falta). */
export function startMainAssign(): void {
  const ui = useUi.getState();
  if (ui.mainAssign) return ui.setMainAssign(null);
  const p = armedParam();
  if (!p) {
    ui.showNotice(
      'Armá un encoder primero',
      'Con 5–8 (⇧ para el 5–8) o un click en un parámetro del sonido; después Mod+F.',
    );
    return;
  }
  ui.setMainAssign({ paramId: p.id, label: p.label });
}

export function cancelMainAssign(): void {
  useUi.getState().setMainAssign(null);
}

/** Ranuras actuales del sonido elegido (la MAIN de fábrica si no tiene propia). */
export function currentMain(): MainSlots {
  const { sound } = currentSelection();
  const ids = sound.main ?? engineMain(sound.engine) ?? [];
  return Array.from({ length: MAIN_SLOTS }, (_, i) => ids[i] ?? null);
}

/** Pone `paramId` en la ranura `slot` (0–7) de la MAIN del sonido elegido (un solo undo). */
export function assignMainParam(paramId: string, slot: number): void {
  if (slot < 0 || slot >= MAIN_SLOTS) return;
  const { gi, si } = currentSelection();
  const next = currentMain().map((id) => (id === paramId ? null : id));
  next[slot] = paramId;
  update((d) => {
    const s = d.groups[gi]?.sounds[si];
    if (s) s.main = next.some((x) => x !== null) ? next : null;
  });
}

/** Vacía una ranura. */
export function clearMainSlot(slot: number): void {
  const { gi, si } = currentSelection();
  const next = currentMain();
  if (!next[slot]) return;
  next[slot] = null;
  update((d) => {
    const s = d.groups[gi]?.sounds[si];
    if (s) s.main = next.some((x) => x !== null) ? next : null;
  });
}

/** Con `Mod+F` en curso, 5–8 / ⇧5–8 eligen la ranura. Devuelve si lo atendió. */
export function chooseMainSlot(slot: number): boolean {
  const ui = useUi.getState();
  const a = ui.mainAssign;
  if (!a) return false;
  assignMainParam(a.paramId, slot);
  ui.setMainAssign(null);
  // Se ve el resultado: la página MAIN con ese encoder armado.
  ui.setParamPage(0);
  ui.armEncoder(slot);
  ui.showNotice(`${a.label} → MAIN ${slot + 1}`, 'Queda en la primera página de los encoders.');
  return true;
}
