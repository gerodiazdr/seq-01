import { outputLatencyOf } from '../../audio/clock';
import { getDrumModel, resolveDrumParams } from '../../audio/engines/drums';
import type { DrumGraph } from '../../audio/engines/drums/graph';
import { formatParam } from '../../audio/params';
import { getRuntime } from '../../audio/runtime';
import type { Sound } from '../../state/projectModel';
import { currentSelection, useSelection } from '../../state/selection';
import { readParam, soundParamPages } from '../../state/soundParams';
import { useUi } from '../../state/ui';
import { Display } from '../components/Display/Display';
import { color, encoderColor, GROUP_IDS } from '../palette';
import {
  drawRec,
  drawScope,
  drawStepDetail,
  drawTouched,
  IDLE_FADE_MS,
  IDLE_MS,
  touchAlpha,
  type RecInfo,
  type StepInfo,
} from './displayDraw';
import { CELLS_PER_PAGE, cellCount, eventsAt, nudgeOf } from '../../sequencer/ops';
import { useProject } from '../../state/project';
import { barsOf } from '../../state/projectModel';
import { editSlot, stepTicks } from '../../state/sequencerActions';
import { useSettings } from '../../state/settings';
import { useTransport } from '../../state/transport';
import { drawDrumGraph } from './drumGraphDraw';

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

// La gráfica se recalcula solo cuando cambia el sonido (Immer comparte referencias).
let graphFor: Sound | null = null;
let graph: DrumGraph | null = null;

function graphOf(sound: Sound): DrumGraph | null {
  if (sound !== graphFor) {
    graphFor = sound;
    if (sound.engine.type === 'drum') {
      const model = getDrumModel(sound.engine.model);
      graph = model.graph(resolveDrumParams(model, sound.engine.params));
    } else graph = null;
  }
  return graph;
}

function recInfo(): RecInfo {
  const t = useTransport.getState();
  const { gi } = currentSelection();
  const p = useProject.getState().project;
  const slot = p.currentPatterns[gi] ?? 0;
  const pattern = p.groups[gi]?.patterns[slot];
  const rt = getRuntime();
  return {
    countIn: t.rec === 'countIn',
    beat: t.countBeat,
    rows: [
      { label: 'graba en', value: `pattern ${slot + 1} · ${pattern ? barsOf(pattern) : 1} comp.` },
      { label: 'modo', value: 'overdub sobre el loop' },
      { label: 'cuantización de entrada', value: useSettings.getState().inputQuantize },
      {
        label: 'latencia compensada',
        value: rt ? `${Math.round(outputLatencyOf(rt.ctx) * 1000)} ms` : '—',
      },
    ],
  };
}

function stepInfo(cell: number): StepInfo {
  const { gi, si, group } = currentSelection();
  const pattern = group.patterns[editSlot(gi)];
  const step = stepTicks();
  const first = Math.floor(cell / 4) * 4;
  const cells = Array.from({ length: 4 }, (_, i) => {
    const c = first + i;
    const e = pattern ? eventsAt(pattern, si, c, step)[0] : undefined;
    return {
      label: String(c + 1),
      on: !!e,
      velocity: e?.velocity ?? 0,
      ratchet: e?.ratchet ?? 1,
      nudge: e && pattern ? nudgeOf(e, step, cellCount(pattern, step)) : 0,
      selected: c === cell,
    };
  });
  const e = pattern ? eventsAt(pattern, si, cell, step)[0] : undefined;
  return {
    cells,
    probability: e?.probability ?? 100,
    velocity: e?.velocity ?? 0,
    ratchet: e?.ratchet ?? 1,
    nudge: cells.find((c) => c.selected)?.nudge ?? 0,
    empty: !e,
  };
}

function draw(ctx: CanvasRenderingContext2D, w: number, h: number, now: number) {
  // Se leen los stores en cada frame: el display no re-renderiza React.
  const ui = useUi.getState();
  const touchedAlpha = touchAlpha(ui.touched, now);
  if (ui.touched && touchedAlpha > 0) drawTouched(ctx, w, h, ui.touched, touchedAlpha);
  if (touchedAlpha >= 1) return;
  const rest = 1 - touchedAlpha;

  if (useTransport.getState().rec !== 'off') return drawRec(ctx, w, h, recInfo(), rest);
  if (ui.selectedStep !== null) return drawStepDetail(ctx, w, h, stepInfo(ui.selectedStep), rest);

  const { sound } = currentSelection();
  const g = graphOf(sound);
  const idle = now - ui.lastInteraction - IDLE_MS;
  const scopeMix = g ? Math.min(1, Math.max(0, idle / IDLE_FADE_MS)) : 1;

  if (g && scopeMix < 1) {
    const page = soundParamPages(sound)[ui.paramPage] ?? soundParamPages(sound)[0];
    const pos = new Map(page?.params.flatMap((p, i) => (p ? [[p.id, i] as const] : [])) ?? []);
    const colorOf = (param: string) => {
      const i = pos.get(param);
      return i === undefined ? color.displayInk2 : encoderColor(i);
    };
    drawDrumGraph(ctx, w, h, g, colorOf, rest * (1 - scopeMix));
  }
  if (scopeMix > 0) {
    const { data, info } = scopeInfo();
    drawScope(ctx, w, h, data, rest * scopeMix, info);
  }
}

export function DisplaySection() {
  const { gi, si, group, sound } = useSelection();
  const pageIndex = useUi((s) => s.paramPage);
  const selectedStep = useUi((s) => s.selectedStep);
  const rec = useTransport((s) => s.rec);
  const pages = soundParamPages(sound);
  const page = pages[Math.min(pageIndex, pages.length - 1)];
  const num = String(si + 1).padStart(2, '0');
  const engine =
    sound.engine.type === 'drum' ? `drum · ${getDrumModel(sound.engine.model).label}` : 'vacío';

  const context = `${GROUP_IDS[gi]} ${group.name || 'vacío'} › ${num} ${sound.name || 'vacío'}`;
  if (rec !== 'off') {
    return (
      <Display
        context={context}
        info={
          <span style={{ color: color.rec }}>
            ● {rec === 'countIn' ? 'COUNT-IN' : 'REC · overdub'}
          </span>
        }
        legend={[
          { color: color.displayInk2, text: 'Enter corta la grabación' },
          { color: color.displayInk2, text: 'Mod+Z deshace la toma entera' },
          { color: color.displayInk2, text: 'lo que toques se suma al loop' },
        ]}
        draw={draw}
      />
    );
  }
  if (selectedStep !== null) {
    return (
      <Display
        context={`${context} › paso ${selectedStep + 1}`}
        info={`PASO · ⇧ + tecla para elegir · página ${Math.floor(selectedStep / CELLS_PER_PAGE) + 1}`}
        legend={[]}
        draw={draw}
      />
    );
  }
  return (
    <Display
      context={context}
      info={page ? `${engine} · ${page.name} ${pageIndex + 1}/${pages.length}` : engine}
      legend={(page?.params ?? []).slice(0, 4).flatMap((p, i) =>
        p
          ? [
              {
                color: encoderColor(i),
                text: `${p.label} ${formatParam(p, readParam(sound, p))}`,
              },
            ]
          : [],
      )}
      draw={draw}
    />
  );
}
