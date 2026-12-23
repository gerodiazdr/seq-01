import { useProject } from '../state/project';
import {
  stepPattern,
  clearPattern,
  duplicatePattern,
  copyPattern,
  pastePattern,
  launchScene,
  copyStep,
  pasteStep,
  toggleStepAt,
  eraseSound,
  editSlot,
  stepTicks,
  nudgeSoundLength,
} from '../state/sequencerActions';
import { useUi } from '../state/ui';
import { pageCount } from '../sequencer/ops';
import { saveNow } from '../persistence/projects';
import { jumpSong } from '../state/songActions';
import { applyResample } from '../state/resampleActions';
import { openSavePreset } from '../state/presetActions';
import { applyGenerate, toggleGenerate } from '../state/generateActions';
import { applyChop } from '../state/chopActions';
import type { ActionDef } from './actions';
import { nextRepeatRate } from './padActions';

const ui = () => useUi.getState();

function moveScene(dir: 1 | -1) {
  // En modo song, ⇧, / ⇧. saltan de entrada de la lista.
  if (jumpSong(dir)) return;
  const n = useProject.getState().project.scenes.length;
  if (n === 0) return;
  launchScene(Math.max(0, Math.min(n - 1, ui().scene + dir)));
}

function moveSeqPage(dir: 1 | -1) {
  const { groupIndex: gi, seqPage } = ui();
  const p = useProject.getState().project.groups[gi]?.patterns[editSlot(gi)];
  const pages = p ? pageCount(p, stepTicks()) : 1;
  ui().setSeqPage(Math.max(0, Math.min(pages - 1, seqPage + dir)));
}

/** Patterns, escenas, edición y modo STEP. */
export function sequencerActions(): ActionDef[] {
  const inStep = () => ui().mode === 'step' && ui().selectedStep !== null;
  return [
    { id: 'pattern.prev', label: 'Pattern anterior', run: () => stepPattern(-1) },
    { id: 'pattern.next', label: 'Pattern siguiente', run: () => stepPattern(1) },
    { id: 'scene.prev', label: 'Escena anterior', run: () => moveScene(-1) },
    { id: 'scene.next', label: 'Escena siguiente', run: () => moveScene(1) },
    { id: 'pattern.clear', label: 'Limpiar el pattern', run: () => clearPattern(ui().groupIndex) },
    {
      id: 'pattern.duplicate',
      label: 'Duplicar el pattern',
      run: () => duplicatePattern(ui().groupIndex),
    },
    { id: 'edit.undo', label: 'Deshacer', repeat: true, run: () => useProject.getState().undo() },
    { id: 'edit.redo', label: 'Rehacer', repeat: true, run: () => useProject.getState().redo() },
    {
      id: 'edit.copy',
      label: 'Copiar',
      run: () => (inStep() ? copyStep() : copyPattern(ui().groupIndex)),
    },
    {
      id: 'edit.paste',
      label: 'Pegar',
      run: () => (inStep() ? pasteStep() : pastePattern(ui().groupIndex)),
    },
    { id: 'project.save', label: 'Guardar el proyecto', run: () => void saveNow() },
    { id: 'noteRepeat.nextRate', label: 'Rate de note repeat', run: nextRepeatRate },
    ...Array.from({ length: 16 }, (_, i) => ({
      id: `step.toggle.${i + 1}`,
      label: `Paso ${i + 1}`,
      run: () => toggleStepAt(ui().groupIndex, ui().soundIndex, ui().seqPage * 16 + i),
    })),
    ...Array.from({ length: 16 }, (_, i) => ({
      id: `step.select.${i + 1}`,
      label: `Seleccionar el paso ${i + 1}`,
      run: () => {
        const cell = ui().seqPage * 16 + i;
        ui().selectStep(ui().selectedStep === cell ? null : cell);
      },
    })),
    { id: 'step.barPrev', label: 'Compás anterior', run: () => moveSeqPage(-1) },
    { id: 'step.generate', label: 'Generar (euclídeo)', run: toggleGenerate },
    {
      id: 'edit.apply',
      label: 'Aplicar (generar, chop, resampleo); en PANEL, guardar preset',
      run: () => void (applyGenerate() || applyChop() || applyResample() || openSavePreset()),
    },
    {
      id: 'step.lengthDown',
      label: 'Largo del sonido −1 paso',
      repeat: true,
      run: () => nudgeSoundLength(ui().groupIndex, ui().soundIndex, -1),
    },
    {
      id: 'step.lengthUp',
      label: 'Largo del sonido +1 paso',
      repeat: true,
      run: () => nudgeSoundLength(ui().groupIndex, ui().soundIndex, 1),
    },
    { id: 'step.barNext', label: 'Compás siguiente', run: () => moveSeqPage(1) },
    {
      id: 'step.clearSound',
      label: 'Borrar los pasos del sonido',
      run: () => eraseSound(ui().groupIndex, ui().soundIndex),
    },
  ];
}
