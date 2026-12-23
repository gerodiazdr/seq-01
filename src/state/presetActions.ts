/**
 * Presets en la vista PANEL y el browser (spec §7, §10): de qué preset salió el sonido,
 * si está editado, Comparar, Init, Guardar preset y cargar uno propio. Cargar copia los
 * valores en el sonido: los pads que ya lo usaban no cambian.
 */
import { engineSchema } from '../audio/engines/schema';
import { saveUserPreset, useUserPresets } from '../persistence/userPresets';
import { factoryPreset } from '../presets/factory';
import { update } from './project';
import { newId, type MainSlots, type Sound, type UserPreset } from './projectModel';
import { currentSelection } from './selection';
import { useUi } from './ui';

export type PresetRef = {
  source: 'factory' | 'user';
  name: string;
  params: Record<string, number>;
  main: MainSlots | null;
};

/** Engines que se guardan como preset (el sampler depende de su audio). */
export function presetEngine(s: Sound): UserPreset['engine'] | null {
  const t = s.engine.type;
  return t === 'drum' || t === 'fm4' || t === 'subtract' || t === 'ladder' ? t : null;
}

const sameModel = (s: Sound, p: UserPreset) =>
  p.engine === s.engine.type &&
  (s.engine.type !== 'drum' || (p.engine === 'drum' && p.model === s.engine.model));

/** Preset propio con el nombre del sonido (y su engine). */
export function userPresetFor(s: Sound): UserPreset | undefined {
  return useUserPresets.getState().list.find((p) => p.name === s.name && sameModel(s, p));
}

/** De qué preset salió el sonido: uno propio con su nombre, o el de fábrica. */
export function presetOf(s: Sound): PresetRef | null {
  if (!presetEngine(s)) return null;
  const user = userPresetFor(s);
  if (user) return { source: 'user', name: user.name, params: user.params, main: user.main };
  const f = factoryPreset(s.engine, s.name);
  return f ? { source: 'factory', name: s.name, ...f } : null;
}

const sameMain = (a: MainSlots | null, b: MainSlots | null) =>
  (a ?? []).every((x, i) => x === (b ?? [])[i]) && (b ?? []).every((x, i) => x === (a ?? [])[i]);

/** ¿El sonido difiere de su preset? (parámetros o MAIN). */
export function isEdited(s: Sound, ref: PresetRef): boolean {
  if (s.engine.type === 'empty') return false;
  const schema = engineSchema(s.engine) ?? [];
  for (const spec of schema) {
    const a = s.engine.params[spec.id] ?? spec.default;
    const b = ref.params[spec.id] ?? spec.default;
    if (Math.abs(a - b) > 1e-6 * Math.max(1, Math.abs(b))) return true;
  }
  return !sameMain(s.main, ref.main);
}

/** Pone parámetros y MAIN en el sonido elegido (un solo undo). */
function applyValues(params: Record<string, number>, main: MainSlots | null, name?: string): void {
  const { gi, si } = currentSelection();
  update((d) => {
    const s = d.groups[gi]?.sounds[si];
    if (!s || s.engine.type === 'empty') return;
    s.engine.params = { ...params };
    s.main = main ? [...main] : null;
    if (name !== undefined) s.name = name;
  });
}

/**
 * Comparar: alterna entre el preset cargado y tus cambios. Lo que no suena queda guardado
 * (también lo que toques mientras comparás), así nada se pierde (D-166).
 */
export function toggleCompare(): boolean {
  const ui = useUi.getState();
  const { sound } = currentSelection();
  if (sound.engine.type === 'empty') return false;
  const ref = presetOf(sound);
  const c = ui.compare?.soundId === sound.id ? ui.compare : null;
  if (!ref || (!c && !isEdited(sound, ref))) return false;
  const current = { params: { ...sound.engine.params }, main: sound.main ? [...sound.main] : null };
  const target = c ? c.other : { params: ref.params, main: ref.main };
  applyValues(target.params, target.main);
  ui.setCompare({
    soundId: sound.id,
    side: c ? (c.side === 'preset' ? 'edits' : 'preset') : 'preset',
    other: current,
  });
  return true;
}

/** Init: todos los parámetros a su valor por defecto y la MAIN de fábrica del engine. */
export function initSound(): void {
  const { sound } = currentSelection();
  if (sound.engine.type === 'empty') return;
  const schema = engineSchema(sound.engine) ?? [];
  applyValues(Object.fromEntries(schema.map((s) => [s.id, s.default])), null);
  useUi.getState().setCompare(null);
}

/** Carga un preset propio en el sonido elegido (copia los valores). */
export function loadUserPreset(p: UserPreset): void {
  const { gi, si } = currentSelection();
  update((d) => {
    const s = d.groups[gi]?.sounds[si];
    if (!s) return;
    s.name = p.name;
    s.engine =
      p.engine === 'drum'
        ? { type: 'drum', model: p.model!, params: { ...p.params } }
        : { type: p.engine, params: { ...p.params } };
    s.main = p.main ? [...p.main] : null;
  });
  useUi.getState().setCompare(null);
}

/**
 * Guarda el sonido elegido como preset propio. Si ya hay uno con ese nombre y engine, lo
 * reemplaza. El sonido pasa a llamarse como el preset (así la vista PANEL lo reconoce).
 */
export async function saveSoundAsPreset(name: string, tags: string[]): Promise<UserPreset | null> {
  const { sound } = currentSelection();
  const engine = presetEngine(sound);
  if (!engine || sound.engine.type === 'empty' || sound.engine.type === 'sampler') return null;
  const clean = name.trim().slice(0, 32) || sound.name || 'preset';
  const model = sound.engine.type === 'drum' ? sound.engine.model : undefined;
  const existing = useUserPresets
    .getState()
    .list.find((p) => p.name === clean && p.engine === engine && p.model === model);
  const preset: UserPreset = {
    id: existing?.id ?? newId(),
    name: clean,
    tags: tags
      .map((t) => t.trim().slice(0, 16))
      .filter(Boolean)
      .slice(0, 8),
    createdAt: Date.now(),
    engine,
    model,
    params: { ...sound.engine.params },
    main: sound.main ? [...sound.main] : null,
  };
  await saveUserPreset(preset);
  if (sound.name !== clean) applyValues(preset.params, preset.main, clean);
  useUi.getState().setCompare(null);
  return preset;
}

/** `Mod ↵` en la vista PANEL sin nada en preview: abre Guardar preset. */
export function openSavePreset(): boolean {
  const ui = useUi.getState();
  if (ui.seqView !== 'panel' || !presetEngine(currentSelection().sound)) return false;
  if (currentSelection().sound.engine.type === 'sampler') return false;
  ui.setModal('savePreset');
  return true;
}
