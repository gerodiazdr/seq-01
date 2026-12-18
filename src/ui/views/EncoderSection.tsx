import { ENCODERS_PER_PAGE, type ParamPage } from '../../audio/params';
import { setSoundParam, useProject } from '../../state/project';
import { useSelection } from '../../state/selection';
import { editSlot, selectedStepEvents, setStepProp, stepTicks } from '../../state/sequencerActions';
import { useSettings } from '../../state/settings';
import { readParam, soundParamPages } from '../../state/soundParams';
import { readStepProp, stepParams, type StepParam } from '../../state/stepParams';
import { useTransport } from '../../state/transport';
import { useUi } from '../../state/ui';
import { readTargetParam, targetParams, writeTargetParam } from '../../state/fxTarget';
import { EncoderBank } from '../components/Encoder/EncoderBank';

const gestures = {
  onGestureStart: () => useProject.getState().beginGesture(),
  onGestureEnd: () => useProject.getState().endGesture(),
};

/**
 * Encoders: siguen al sonido seleccionado o, con un paso seleccionado, muestran la
 * página PASO (velocity, probability, ratchet, nudge, note, length).
 */
export function EncoderSection() {
  const { gi, si, group, sound } = useSelection();
  const pageIndex = useUi((s) => s.paramPage);
  const armed = useUi((s) => s.armedEncoder);
  const selectedStep = useUi((s) => s.selectedStep);
  const fxTarget = useUi((s) => s.fxTarget);
  const project = useProject((s) => s.project);
  useSettings((s) => s.grid);
  useTransport((s) => s.queued[gi]);
  const { setParamPage, armEncoder, touchParam } = useUi.getState();

  if (fxTarget) {
    const specs = targetParams(project, gi, si, fxTarget);
    const page: ParamPage = {
      name: specs[0]?.page ?? 'FX',
      params: Array.from({ length: ENCODERS_PER_PAGE }, (_, i) => specs[i] ?? null),
    };
    const values = Object.fromEntries(
      specs.map((p) => [p.id, readTargetParam(project, gi, si, fxTarget, p.id)]),
    );
    return (
      <EncoderBank
        pages={[page]}
        pageIndex={0}
        values={values}
        armed={armed}
        onPageChange={() => {}}
        onArm={armEncoder}
        onChange={(id, v) => writeTargetParam(fxTarget, id, v)}
        onTouch={touchParam}
        {...gestures}
      />
    );
  }

  if (selectedStep !== null) {
    const step = stepTicks();
    const pattern = group.patterns[editSlot(gi)] ?? null;
    const event = selectedStepEvents()[0];
    const specs = stepParams(step);
    const page: ParamPage<StepParam> = {
      name: 'PASO',
      params: Array.from({ length: ENCODERS_PER_PAGE }, (_, i) =>
        event ? (specs[i] ?? null) : null,
      ),
    };
    const values =
      event && pattern
        ? Object.fromEntries(specs.map((p) => [p.id, readStepProp(event, p, pattern, step)]))
        : {};
    return (
      <EncoderBank
        pages={[page]}
        pageIndex={0}
        values={values}
        armed={armed}
        onPageChange={() => {}}
        onArm={armEncoder}
        onChange={(id, v) => setStepProp(id as StepParam['id'], v)}
        onTouch={touchParam}
        {...gestures}
      />
    );
  }

  const pages = soundParamPages(sound);
  const params = pages.flatMap((p) => p.params).filter((p) => p !== null);
  const values = Object.fromEntries(params.map((p) => [p.id, readParam(sound, p)]));
  return (
    <EncoderBank
      pages={pages}
      pageIndex={Math.min(pageIndex, Math.max(0, pages.length - 1))}
      values={values}
      armed={armed}
      onPageChange={setParamPage}
      onArm={armEncoder}
      onChange={(id, v) => {
        const p = params.find((x) => x.id === id);
        if (p) setSoundParam(gi, si, p, v);
      }}
      onTouch={touchParam}
      {...gestures}
    />
  );
}
