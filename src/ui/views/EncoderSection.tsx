import { useState } from 'react';
import { paginate } from '../../audio/params';
import { useUi } from '../../state/ui';
import { EncoderBank } from '../components/Encoder/EncoderBank';
import { PLACEHOLDER_PARAMS } from './placeholder';

const PAGES = paginate(PLACEHOLDER_PARAMS);

/** Encoders conectados al store de UI. En la Fase 2 siguen al schema del sonido seleccionado. */
export function EncoderSection() {
  const pageIndex = useUi((s) => s.paramPage);
  const armed = useUi((s) => s.armedEncoder);
  const setParamPage = useUi((s) => s.setParamPage);
  const armEncoder = useUi((s) => s.armEncoder);
  const touchParam = useUi((s) => s.touchParam);
  const [values, setValues] = useState<Record<string, number>>({});

  return (
    <EncoderBank
      pages={PAGES}
      pageIndex={Math.min(pageIndex, PAGES.length - 1)}
      values={values}
      armed={armed}
      onPageChange={setParamPage}
      onArm={armEncoder}
      onChange={(id, v) => setValues((prev) => ({ ...prev, [id]: v }))}
      onTouch={touchParam}
    />
  );
}
