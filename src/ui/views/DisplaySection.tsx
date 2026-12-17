import { outputLatencyOf } from '../../audio/clock';
import { paginate } from '../../audio/params';
import { getRuntime } from '../../audio/runtime';
import { useUi } from '../../state/ui';
import { Display } from '../components/Display/Display';
import { encoderColor } from '../palette';
import { drawScope, drawTouched, touchAlpha } from './displayDraw';
import { PLACEHOLDER_GROUPS, PLACEHOLDER_PARAMS } from './placeholder';

const PAGES = paginate(PLACEHOLDER_PARAMS);

let scopeBuf: Float32Array<ArrayBuffer> | null = null;

function scopeInfo(): { data: Float32Array | null; info: string } {
  const rt = getRuntime();
  const scope = rt?.engine.meters?.scope;
  if (!rt || !scope) return { data: null, info: 'sin audio' };
  if (rt.ctx.state !== 'running') return { data: null, info: 'audio suspendido · tocá una tecla' };
  if (scopeBuf?.length !== scope.fftSize) scopeBuf = new Float32Array(scope.fftSize);
  scope.getFloatTimeDomainData(scopeBuf);
  const khz = (rt.ctx.sampleRate / 1000).toFixed(1);
  const ms = Math.round(outputLatencyOf(rt.ctx) * 1000);
  return { data: scopeBuf, info: `${khz} kHz · ${ms} ms` };
}

function draw(ctx: CanvasRenderingContext2D, w: number, h: number, now: number) {
  // Se lee el store en cada frame: el display no re-renderiza React al mover un encoder.
  const touched = useUi.getState().touched;
  const alpha = touchAlpha(touched, now);
  if (touched && alpha > 0) drawTouched(ctx, w, h, touched, alpha);
  if (alpha < 1) {
    const { data, info } = scopeInfo();
    drawScope(ctx, w, h, data, 1 - alpha, info);
  }
}

export function DisplaySection() {
  const groupIndex = useUi((s) => s.groupIndex);
  const soundIndex = useUi((s) => s.soundIndex);
  const pageIndex = useUi((s) => s.paramPage);
  const group = PLACEHOLDER_GROUPS[groupIndex]!;
  const sound = group.sounds[soundIndex];
  const page = PAGES[Math.min(pageIndex, PAGES.length - 1)]!;
  const num = String(soundIndex + 1).padStart(2, '0');

  return (
    <Display
      context={`${group.id} ${group.name} › ${num} ${sound ?? 'vacío'}`}
      info={`${group.engine || 'vacío'} · ${page.name} ${pageIndex + 1}/${PAGES.length}`}
      legend={page.params
        .slice(0, 4)
        .flatMap((p, i) => (p ? [{ color: encoderColor(i), text: p.label }] : []))}
      draw={draw}
    />
  );
}
