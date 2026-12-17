import { useEffect, useLayoutEffect, useRef } from 'react';
import { useDeviceScale } from '../../DeviceScaleContext';

export type DrawFn = (ctx: CanvasRenderingContext2D, w: number, h: number, now: number) => void;

/**
 * Loop de dibujo en canvas 2D (D-015): backing store a devicePixelRatio × escala del
 * lienzo, y rAF solo mientras el canvas es visible y la pestaña está activa.
 * `draw` recibe el contexto ya escalado a px CSS.
 */
export function useCanvasLoop(draw: DrawFn) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const scale = useDeviceScale();
  const drawRef = useRef(draw);
  const scaleRef = useRef(scale);
  useLayoutEffect(() => {
    drawRef.current = draw;
    scaleRef.current = scale;
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    let cssW = 0;
    let cssH = 0;
    let ratio = 0;
    let frame = 0;
    let onScreen = false;

    const fit = () => {
      const r = window.devicePixelRatio * scaleRef.current;
      const w = Math.round(cssW * r);
      const h = Math.round(cssH * r);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      ratio = r;
    };

    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      if (ratio !== window.devicePixelRatio * scaleRef.current) fit();
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, cssW, cssH);
      drawRef.current(ctx, cssW, cssH, now);
    };

    const update = () => {
      const run = onScreen && document.visibilityState === 'visible' && cssW > 0;
      if (run && !frame) frame = requestAnimationFrame(tick);
      if (!run && frame) {
        cancelAnimationFrame(frame);
        frame = 0;
      }
    };

    const resize = new ResizeObserver(([entry]) => {
      if (!entry) return;
      cssW = entry.contentRect.width;
      cssH = entry.contentRect.height;
      fit();
      update();
    });
    const visible = new IntersectionObserver(([entry]) => {
      onScreen = entry?.isIntersecting ?? false;
      update();
    });
    resize.observe(canvas);
    visible.observe(canvas);
    document.addEventListener('visibilitychange', update);

    return () => {
      resize.disconnect();
      visible.disconnect();
      document.removeEventListener('visibilitychange', update);
      cancelAnimationFrame(frame);
    };
  }, []);

  return canvasRef;
}
