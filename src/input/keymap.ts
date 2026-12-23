/**
 * Keymap por defecto como datos (docs/KEYMAP.md). Las teclas se identifican por
 * posición física (`event.code`). Ningún componente hardcodea teclas: todo pasa por
 * acá y por el registro de acciones.
 */
import { LIVE_FX_IDS } from '../audio/live/liveCore';
import { LIVE_FX_CODES } from '../audio/live/liveFx';
import { PAD_GRID_CODES, padCode } from './padLayout';

export type ModeContext = 'pad' | 'keys' | 'step';
export type ActionContext = 'global' | ModeContext;

export type KeyBinding = {
  actionId: string;
  context: ActionContext;
  code: string;
  shift?: boolean;
  /** Cmd en Mac, Ctrl en Windows/Linux. */
  mod?: boolean;
};

/** Teclas del modo KEYS: piano de DAW de C a F de la octava siguiente. */
export const KEYS_NOTE_CODES = [
  'KeyA',
  'KeyW',
  'KeyS',
  'KeyE',
  'KeyD',
  'KeyF',
  'KeyT',
  'KeyG',
  'KeyY',
  'KeyH',
  'KeyU',
  'KeyJ',
  'KeyK',
  'KeyO',
  'KeyL',
  'KeyP',
  'Semicolon',
  'Quote',
] as const;

/** Modo STEP: los 16 pasos en orden de lectura sobre la grilla 4×4. */
export const STEP_CODES: readonly string[] = PAD_GRID_CODES.flat();

const SHIFT = { shift: true };
const MOD = { mod: true };
const range = (n: number) => Array.from({ length: n }, (_, i) => i);

const bind =
  (context: ActionContext) =>
  (actionId: string, code: string, extra: Partial<KeyBinding> = {}): KeyBinding => ({
    actionId,
    context,
    code,
    ...extra,
  });
const g = bind('global');
const pad = bind('pad');
const keys = bind('keys');
const step = bind('step');

export const DEFAULT_KEYMAP: readonly KeyBinding[] = [
  g('transport.toggle', 'Space'),
  g('transport.restart', 'Space', SHIFT),
  g('transport.rec', 'Enter'),
  g('resample.open', 'Enter', SHIFT),
  g('transport.metronome', 'KeyM', SHIFT),
  g('mode.next', 'Tab'),
  g('mode.prev', 'Tab', SHIFT),
  g('ui.escape', 'Escape'),
  g('sound.prev', 'ArrowUp'),
  g('sound.next', 'ArrowDown'),
  g('fx.layer', 'Backquote'),
  g('fx.scope', 'Backquote', SHIFT),
  g('view.next', 'Backslash'),
  g('view.panel', 'KeyE', MOD),
  g('main.assign', 'KeyF', MOD),
  g('page.prev', 'ArrowLeft'),
  g('page.next', 'ArrowRight'),
  g('group.prev', 'BracketLeft'),
  g('group.next', 'BracketRight'),
  g('pattern.prev', 'Comma'),
  g('pattern.next', 'Period'),
  g('scene.prev', 'Comma', SHIFT),
  g('scene.next', 'Period', SHIFT),
  g('bpm.dec', 'Minus'),
  g('bpm.inc', 'Equal'),
  g('bpm.dec10', 'Minus', SHIFT),
  g('bpm.inc10', 'Equal', SHIFT),
  g('bpm.tap', 'Slash'),
  ...range(4).map((i) => g(`encoder.arm.${i + 1}`, `Digit${i + 5}`)),
  ...range(4).map((i) => g(`encoder.arm.${i + 5}`, `Digit${i + 5}`, SHIFT)),
  g('encoder.dec', 'Digit9'),
  g('encoder.inc', 'Digit0'),
  g('encoder.decFine', 'Digit9', SHIFT),
  g('encoder.incFine', 'Digit0', SHIFT),
  g('noteRepeat.nextRate', 'KeyN', SHIFT),
  g('pattern.clear', 'Backspace', SHIFT),
  g('edit.undo', 'KeyZ', MOD),
  g('edit.redo', 'KeyZ', { mod: true, shift: true }),
  g('project.save', 'KeyS', MOD),
  g('pattern.duplicate', 'KeyD', MOD),
  g('edit.copy', 'KeyC', MOD),
  g('edit.paste', 'KeyV', MOD),
  g('edit.apply', 'Enter', MOD),
  g('help.keymap', 'Slash', SHIFT),
  g('settings.open', 'Comma', MOD),
  g('export.open', 'KeyE', { mod: true, shift: true }),
  g('projects.open', 'KeyO', MOD),

  ...range(16).map((i) => pad(`pad.trigger.${i + 1}`, padCode(i))),
  ...range(16).map((i) => pad(`pad.select.${i + 1}`, padCode(i), SHIFT)),
  pad('pad.velocity16', 'KeyT'),
  pad('hold.mute', 'KeyM'),
  pad('hold.solo', 'KeyB'),
  pad('hold.erase', 'Backspace'),
  pad('hold.repeat', 'KeyN'),
  pad('hold.fill', 'KeyG'),
  ...LIVE_FX_IDS.map((id, i) => pad(`live.${id}`, LIVE_FX_CODES[i]!)),
  ...LIVE_FX_IDS.map((id, i) => pad(`live.${id}.latch`, LIVE_FX_CODES[i]!, SHIFT)),

  ...KEYS_NOTE_CODES.map((code, i) => keys(`keys.note.${i}`, code)),
  keys('keys.page', 'KeyQ'),
  keys('keys.octaveDown', 'KeyZ'),
  keys('keys.octaveUp', 'KeyX'),
  keys('keys.velDown', 'KeyC'),
  keys('keys.velUp', 'KeyV'),
  keys('hold.repeat', 'KeyN'),

  ...STEP_CODES.map((code, i) => step(`step.toggle.${i + 1}`, code)),
  ...STEP_CODES.map((code, i) => step(`step.select.${i + 1}`, code, SHIFT)),
  step('step.barPrev', 'ArrowLeft', SHIFT),
  step('step.barNext', 'ArrowRight', SHIFT),
  step('step.clearSound', 'Backspace'),
  step('step.generate', 'KeyT'),
  step('step.lengthDown', 'ArrowUp', SHIFT),
  step('step.lengthUp', 'ArrowDown', SHIFT),
];

/** Primer atajo de una acción (en su contexto o en global). */
export function bindingFor(
  keymap: readonly KeyBinding[],
  actionId: string,
): KeyBinding | undefined {
  return keymap.find((b) => b.actionId === actionId);
}
