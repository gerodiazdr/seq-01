import { paginate } from '../../audio/params';
import { useUi } from '../../state/ui';
import { Display } from '../components/Display/Display';
import { encoderColor } from '../palette';
import { drawIdleScope, drawTouched, touchAlpha } from './displayDraw';
import { PLACEHOLDER_GROUPS, PLACEHOLDER_PARAMS } from './placeholder';

const PAGES = paginate(PLACEHOLDER_PARAMS);

function draw(ctx: CanvasRenderingContext2D, w: number, h: number, now: number) {
  // Se lee el store en cada frame: el display no re-renderiza React al mover un encoder.
  const touched = useUi.getState().touched;
  const alpha = touchAlpha(touched, now);
  if (touched && alpha > 0) drawTouched(ctx, w, h, touched, alpha);
  drawIdleScope(ctx, w, h, 1 - alpha);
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
