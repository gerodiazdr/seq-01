import { setSoundParam } from '../../state/project';
import { useSelection } from '../../state/selection';
import { readParam, soundParamPages } from '../../state/soundParams';
import { useUi } from '../../state/ui';
import { EncoderBank } from '../components/Encoder/EncoderBank';

/** Encoders conectados al schema del sonido seleccionado. */
export function EncoderSection() {
  const { gi, si, sound } = useSelection();
  const pageIndex = useUi((s) => s.paramPage);
  const armed = useUi((s) => s.armedEncoder);
  const { setParamPage, armEncoder, touchParam } = useUi.getState();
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
    />
  );
}
