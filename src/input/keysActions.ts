import { useUi } from '../state/ui';
import { keyNoteOff, keyNoteOn } from '../ui/performance';
import type { ActionDef } from './actions';
import { KEYS_NOTE_CODES } from './keymap';

const ui = () => useUi.getState();

/**
 * Modo KEYS: el sonido seleccionado se toca cromático (A = C de la octava). Cada
 * tecla guarda su nota en el keydown y la suelta en el keyup aunque cambie la
 * octava en el medio (punto de falla 16). `N` mantenida + notas = note repeat.
 */
export function keysActions(): ActionDef[] {
  return [
    ...KEYS_NOTE_CODES.map((_, i) => ({
      id: `keys.note.${i}`,
      label: `Nota ${i + 1}`,
      run: () => keyNoteOn(i),
      release: () => keyNoteOff(i),
    })),
    {
      id: 'keys.page',
      label: 'Página KEYS (escala, acordes, arpegiador)',
      run: () => ui().setKeysPage(!ui().keysPage),
    },
    { id: 'keys.octaveDown', label: 'Octava −1', run: () => ui().setOctave(ui().octave - 1) },
    { id: 'keys.octaveUp', label: 'Octava +1', run: () => ui().setOctave(ui().octave + 1) },
    {
      id: 'keys.velDown',
      label: 'Velocity −10',
      repeat: true,
      run: () => ui().setVelocity(ui().velocity - 10),
    },
    {
      id: 'keys.velUp',
      label: 'Velocity +10',
      repeat: true,
      run: () => ui().setVelocity(ui().velocity + 10),
    },
  ];
}
