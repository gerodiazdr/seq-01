import { ENCODERS_PER_PAGE, type ParamPage } from '../../audio/params';
import { setSoundParam, useProject } from '../../state/project';
import { useSelection } from '../../state/selection';
import { editSlot, selectedStepEvents, setStepProp, stepTicks } from '../../state/sequencerActions';
import { useSettings } from '../../state/settings';
import { readParam, soundParamPages } from '../../state/soundParams';
import { readStepProp, stepParams, type StepParam } from '../../state/stepParams';
import { useTransport } from '../../state/transport';
import { useUi } from '../../state/ui';
import {
  fxPages,
  pageLabel,
  readTargetParam,
  SCOPE_NAME,
  scopeOf,
  targetKey,
  targetParams,
  writeTargetParam,
} from '../../state/fxTarget';
import { EncoderBank } from '../components/Encoder/EncoderBank';
import { KEYS_PARAMS, readKeysParam, writeKeysParam } from '../../state/keysSettings';
import { generateParams, maxGenerateSteps, setGenerateParam } from '../../state/generateActions';

const gestures = {
  onGestureStart: () => useProject.getState().beginGesture(),
  onGestureEnd: () => useProject.getState().endGesture(),
};

/**
 * Encoders. Capa SONIDO: las páginas del engine del sonido seleccionado. Capa FX (`):
 * las páginas del alcance elegido. Con un paso seleccionado, la página PASO.
 */
export function EncoderSection() {
  const { gi, si, group, sound } = useSelection();
  const pageIndex = useUi((s) => s.paramPage);
  const armed = useUi((s) => s.armedEncoder);
  const selectedStep = useUi((s) => s.selectedStep);
  const fxTarget = useUi((s) => s.fxTarget);
  const generate = useUi((s) => s.generate);
  const keysPage = useUi((s) => s.keysPage);
  // La página CHOP lee sus ajustes de la UI: hay que re-renderizar cuando cambian.
  useUi((s) => s.chop);
  const mode = useUi((s) => s.mode);
  const project = useProject((s) => s.project);
  useSettings((s) => s.grid);
  useTransport((s) => s.queued[gi]);
  const { setParamPage, armEncoder, touchParam } = useUi.getState();

  if (keysPage && mode === 'keys') {
    const page: ParamPage = {
      name: 'ESCALA · ARP',
      params: Array.from({ length: ENCODERS_PER_PAGE }, (_, i) => KEYS_PARAMS[i] ?? null),
    };
    const values = Object.fromEntries(
      KEYS_PARAMS.map((p) => [p.id, readKeysParam(project.keys, p.id)]),
    );
    return (
      <EncoderBank
        layer="KEYS"
        pages={[page]}
        pageIndex={0}
        values={values}
        armed={armed}
        onPageChange={() => {}}
        onArm={armEncoder}
        onChange={writeKeysParam}
        onTouch={touchParam}
      />
    );
  }

  if (generate) {
    const specs = generateParams(maxGenerateSteps());
    const page: ParamPage = {
      name: `${generate.pulses} en ${generate.steps}`,
      params: Array.from({ length: ENCODERS_PER_PAGE }, (_, i) => specs[i] ?? null),
    };
    const values = Object.fromEntries(
      specs.map((p) => [p.id, (generate as unknown as Record<string, number>)[p.id] ?? p.default]),
    );
    return (
      <EncoderBank
        layer="GENERAR"
        pages={[page]}
        pageIndex={0}
        values={values}
        armed={armed}
        onPageChange={() => {}}
        onArm={armEncoder}
        onChange={setGenerateParam}
        onTouch={touchParam}
      />
    );
  }

  if (fxTarget) {
    // Capa FX: las páginas del alcance (TIRA, INS 1–3… según sonido, grupo o master).
    const scope = scopeOf(fxTarget);
    const targets = fxPages(scope);
    const at = Math.max(
      0,
      targets.findIndex((t) => targetKey(t) === targetKey(fxTarget)),
    );
    const pages: ParamPage[] = targets.map((t) => {
      const specs = targetParams(project, gi, si, t);
      return {
        name: specs[0]?.page ?? pageLabel(t),
        params: Array.from({ length: ENCODERS_PER_PAGE }, (_, i) => specs[i] ?? null),
      };
    });
    const specs = targetParams(project, gi, si, fxTarget);
    const values = Object.fromEntries(
      specs.map((p) => [p.id, readTargetParam(project, gi, si, fxTarget, p.id)]),
    );
    return (
      <EncoderBank
        layer={`FX · ${SCOPE_NAME[scope]}`}
        pages={pages}
        pageIndex={at}
        values={values}
        armed={armed}
        onPageChange={(i) => targets[i] && useUi.getState().setFxTarget(targets[i])}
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
        layer="PASO"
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
      layer="SONIDO"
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
