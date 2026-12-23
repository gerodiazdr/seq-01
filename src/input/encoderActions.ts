import { formatParam, fromNormalized, toNormalized } from '../audio/params';
import { setSoundParam, useProject } from '../state/project';
import { readTargetParam, targetParams, writeTargetParam } from '../state/fxTarget';
import { generateParams, maxGenerateSteps, setGenerateParam } from '../state/generateActions';
import { KEYS_PARAMS, readKeysParam, writeKeysParam } from '../state/keysSettings';
import { editSlot, selectedStepEvents, setStepProp, stepTicks } from '../state/sequencerActions';
import { readStepProp, stepParams } from '../state/stepParams';
import { currentSelection } from '../state/selection';
import { readParam, soundParamPages } from '../state/soundParams';
import { useUi } from '../state/ui';
import { chooseMainSlot } from '../state/mainActions';
import { applyWheel, WHEEL_NOTCH_PX } from '../ui/components/Encoder/encoderMath';
import type { ActionDef } from './actions';

/** Mueve el encoder armado un paso (como un click de rueda; con `fine`, 10 veces más fino). */
export function nudgeArmedEncoder(dir: 1 | -1, fine: boolean): void {
  const ui = useUi.getState();
  const index = ui.armedEncoder;
  if (index === null) return;
  const { gi, si, sound, group } = currentSelection();
  if (ui.keysPage && ui.mode === 'keys') {
    const p = KEYS_PARAMS[index];
    if (!p) return;
    const cur = readKeysParam(useProject.getState().project.keys, p.id);
    const value = fromNormalized(
      p,
      applyWheel(p, toNormalized(p, cur), -dir * WHEEL_NOTCH_PX, fine),
    );
    writeKeysParam(p.id, value);
    ui.touchParam({
      label: p.label,
      text: formatParam(p, value),
      encoder: index,
      n: toNormalized(p, value),
    });
    return;
  }
  if (ui.generate) {
    const p = generateParams(maxGenerateSteps())[index];
    if (!p) return;
    const cur = (ui.generate as unknown as Record<string, number>)[p.id] ?? p.default;
    const value = fromNormalized(
      p,
      applyWheel(p, toNormalized(p, cur), -dir * WHEEL_NOTCH_PX, fine),
    );
    setGenerateParam(p.id, value);
    ui.touchParam({
      label: p.label,
      text: formatParam(p, value),
      encoder: index,
      n: toNormalized(p, value),
    });
    return;
  }
  if (ui.fxTarget) {
    const project = useProject.getState().project;
    const p = targetParams(project, gi, si, ui.fxTarget)[index];
    if (!p) return;
    const cur = readTargetParam(project, gi, si, ui.fxTarget, p.id);
    const value = fromNormalized(
      p,
      applyWheel(p, toNormalized(p, cur), -dir * WHEEL_NOTCH_PX, fine),
    );
    writeTargetParam(ui.fxTarget, p.id, value);
    ui.touchParam({
      label: p.label,
      text: formatParam(p, value),
      encoder: index,
      n: toNormalized(p, value),
    });
    return;
  }
  if (ui.selectedStep !== null) {
    const step = stepTicks();
    const e = selectedStepEvents()[0];
    const p = stepParams(step)[index];
    const pattern = group.patterns[editSlot(gi)];
    if (!e || !p || !pattern) return;
    const n = applyWheel(
      p,
      toNormalized(p, readStepProp(e, p, pattern, step)),
      -dir * WHEEL_NOTCH_PX,
      fine,
    );
    const value = fromNormalized(p, n);
    setStepProp(p.id, value);
    ui.touchParam({
      label: p.label,
      text: formatParam(p, value),
      encoder: index,
      n: toNormalized(p, value),
    });
    return;
  }
  const pages = soundParamPages(sound);
  const p = pages[Math.min(ui.paramPage, pages.length - 1)]?.params[index];
  if (!p) return;
  const n = applyWheel(p, toNormalized(p, readParam(sound, p)), -dir * WHEEL_NOTCH_PX, fine);
  const value = fromNormalized(p, n);
  setSoundParam(gi, si, p, value);
  ui.touchParam({
    label: p.label,
    text: formatParam(p, value),
    encoder: index,
    n: toNormalized(p, value),
  });
}

/** Encoders por teclado: 5–8 (Shift: 5–8 de la segunda mitad) arman; 9/0 bajan y suben. */
export function encoderActions(): ActionDef[] {
  return [
    ...Array.from({ length: 8 }, (_, i) => ({
      id: `encoder.arm.${i + 1}`,
      label: `Armar el encoder ${i + 1}`,
      // Con Mod+F en curso, la misma tecla elige la ranura de la MAIN.
      run: () => void (chooseMainSlot(i) || useUi.getState().armEncoder(i)),
    })),
    {
      id: 'encoder.dec',
      label: 'Bajar el encoder armado',
      repeat: true,
      run: () => nudgeArmedEncoder(-1, false),
    },
    {
      id: 'encoder.inc',
      label: 'Subir el encoder armado',
      repeat: true,
      run: () => nudgeArmedEncoder(1, false),
    },
    {
      id: 'encoder.decFine',
      label: 'Bajar fino',
      repeat: true,
      run: () => nudgeArmedEncoder(-1, true),
    },
    {
      id: 'encoder.incFine',
      label: 'Subir fino',
      repeat: true,
      run: () => nudgeArmedEncoder(1, true),
    },
  ];
}
