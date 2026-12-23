import { outputLatencyOf } from '../../audio/clock';
import { getDrumModel, resolveDrumParams } from '../../audio/engines/drums';
import type { DrumGraph } from '../../audio/engines/drums/graph';
import { formatParam, plain } from '../../audio/params';
import { formatStripFilter } from '../../state/soundParams';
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
import { drawFm4, drawMiniKeys, type Fm4Info } from './fm4Draw';
import { drawSubtract, type SubtractInfo } from './subtractDraw';
import { drawNotice, drawSampler, type SamplerInfo } from './samplerDraw';
import { resolveSamplerParams } from '../../audio/engines/sampler/params';
import { engineLabel } from './engineLabel';
import { chordName } from '../../sequencer/chords';
import { FX_DEFS, isFxType, resolveFxParams } from '../../audio/fx/defs';
import {
  defaultDuckSource,
  DUCK_DEFAULTS,
  duckOf,
  duckSourceLabel,
  readTargetParam,
  slotSummary,
  targetKey,
  targetParams,
  targetSlot,
  type FxTarget,
} from '../../state/fxTarget';
import { audibleTime, readClock } from '../../audio/clock';
import { onPlayhead } from '../playhead';
import { LIVE_FX_LABEL } from '../../audio/live/liveFx';
import { drawLive, drawResample, liveColor } from './liveDraw';
import { drawLadder, drawMainSlots } from './ladderDraw';
import { currentMain } from '../../state/mainActions';
import { PPQ, TICKS_PER_16TH, TICKS_PER_BAR } from '../../audio/scheduler/timing';
import type { Project } from '../../state/projectModel';
import { drawFx, type ChainRow, type FxGraph, type FxInfo } from './fxDraw';
import { drawSong, type SongInfo } from './songDraw';
import { chopPageActive, chopPreview } from '../../state/chopActions';
import { drawEuclid } from './generateDraw';
import { euclid } from '../../sequencer/euclid';
import { CONDITION_OPTIONS } from '../../sequencer/conditions';
import { NOTE_NAMES, playScale, SCALE_LABEL, scalePitchClasses } from '../../sequencer/scales';
import { drawPatternSummary, patternCells, type PatternSummary } from './patternDraw';
import { songLengthTicks, songTimeline } from '../../sequencer/song';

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

type View = {
  key: string;
  render: (ctx: CanvasRenderingContext2D, w: number, h: number, alpha: number) => void;
};

/** La vista de base del display (sin el valor grande del encoder). */
function baseView(now: number): View {
  const ui = useUi.getState();
  const notice = ui.notice;
  if (notice && now - notice.at < NOTICE_MS) {
    const a = Math.min(1, (NOTICE_MS - (now - notice.at)) / 300);
    return {
      key: `notice:${notice.at}`,
      render: (c, w, h, alpha) => drawNotice(c, w, h, notice.title, notice.body, alpha * a),
    };
  }
  const assign = ui.mainAssign;
  if (assign) {
    return {
      key: `main:${assign.paramId}`,
      render: (c, w, h, a) => {
        const { sound } = currentSelection();
        const all = soundParamPages(sound).flatMap((pg) => pg.params);
        const ids = currentMain();
        const slots = ids.map((id) => (id ? (all.find((x) => x?.id === id)?.label ?? id) : null));
        drawMainSlots(c, w, h, { slots, placing: assign.label }, encoderColor, a);
      },
    };
  }
  if (ui.resample.phase !== 'idle')
    return { key: 'resample', render: (c, w, h, a) => drawResample(c, w, h, resampleInfo(), a) };
  if (ui.liveFx.length) {
    return {
      key: `live:${ui.liveFx.map((x) => x.id).join(',')}`,
      render: (c, w, h, a) => drawLive(c, w, h, liveInfo(), a),
    };
  }
  if (useTransport.getState().rec !== 'off')
    return { key: 'rec', render: (c, w, h, a) => drawRec(c, w, h, recInfo(), a) };
  const gen = ui.generate;
  if (gen) {
    return {
      key: 'generate',
      render: (c, w, h, a) => {
        const { group } = currentSelection();
        drawEuclid(
          c,
          w,
          h,
          {
            hits: euclid(gen.pulses, gen.steps, gen.rotate),
            pulses: gen.pulses,
            steps: gen.steps,
            rotate: gen.rotate,
            color: group.color,
            lines: [
              { color: encoderColor(2), text: `rotate ${gen.rotate}` },
              { color: encoderColor(3), text: `velocity ${gen.velocity}` },
              {
                color: encoderColor(4),
                text: `humanize vel ${gen.humVel}% · time ${gen.humTime}%`,
              },
              {
                color: encoderColor(6),
                text: `prob ${gen.probability}% · cond ${CONDITION_OPTIONS[gen.cond] ?? ''}`,
              },
              { color: color.displayInk2, text: `la fila queda de ${gen.steps} pasos` },
            ],
          },
          a,
        );
      },
    };
  }
  const step = ui.selectedStep;
  if (step !== null)
    return { key: 'step', render: (c, w, h, a) => drawStepDetail(c, w, h, stepInfo(step), a) };
  if (ui.patternShownAt !== null && now - ui.patternShownAt < PATTERN_MS) {
    const info = patternSummary();
    if (info) {
      return {
        key: `pattern:${info.title}`,
        render: (c, w, h, a) => drawPatternSummary(c, w, h, info, a),
      };
    }
  }
  if (songDisplay())
    return { key: 'song', render: (c, w, h, a) => drawSong(c, w, h, songInfo(), a) };
  const fx = ui.fxTarget;
  if (fx) {
    return {
      key: `fx:${targetKey(fx)}`,
      render: (c, w, h, alpha) => {
        const idleFx = now - ui.lastInteraction - IDLE_MS;
        const fxScope = Math.min(1, Math.max(0, idleFx / IDLE_FADE_MS));
        if (fxScope < 1) drawFx(c, w, h, fxInfo(fx), alpha * (1 - fxScope));
        if (fxScope > 0) {
          const { data, info } = scopeInfo();
          drawScope(c, w, h, data, alpha * fxScope, info);
        }
      },
    };
  }
  const { gi, si } = currentSelection();
  return { key: `sound:${gi}:${si}`, render: (c, w, h, a) => drawSound(c, w, h, now, a) };
}

/** Gráfica del engine del sonido elegido (o el osciloscopio en reposo) y el mini teclado en KEYS. */
function drawSound(ctx: CanvasRenderingContext2D, w: number, h: number, now: number, rest: number) {
  const ui = useUi.getState();
  const { gi, si, sound, group } = currentSelection();
  const g = graphOf(sound);
  const fm4 = sound.engine.type === 'fm4';
  const sub = sound.engine.type === 'subtract';
  const smp = sound.engine.type === 'sampler';
  const lad = sound.engine.type === 'ladder';
  const idle = now - ui.lastInteraction - IDLE_MS;
  const scopeMix =
    g || fm4 || sub || smp || lad ? Math.min(1, Math.max(0, idle / IDLE_FADE_MS)) : 1;
  const page = soundParamPages(sound)[ui.paramPage] ?? soundParamPages(sound)[0];
  const pos = new Map(page?.params.flatMap((p, i) => (p ? [[p.id, i] as const] : [])) ?? []);
  const colorOf = (param: string) => {
    const i = pos.get(param);
    return i === undefined ? color.displayInk2 : encoderColor(i);
  };

  if (g && scopeMix < 1) drawDrumGraph(ctx, w, h, g, colorOf, rest * (1 - scopeMix));
  // En KEYS el mini teclado ocupa la franja de abajo: las gráficas de sintes se achican.
  const fh = ui.mode === 'keys' ? h - 26 : h;
  const mix = rest * (1 - scopeMix);
  if (fm4 && scopeMix < 1)
    drawFm4(ctx, w, fh, fm4Info(gi, si, sound, page?.name ?? '', colorOf), mix);
  if (sub && scopeMix < 1) drawSubtract(ctx, w, fh, subtractInfo(gi, si, sound, colorOf), mix);
  if (smp && scopeMix < 1) drawSampler(ctx, w, fh, samplerInfo(sound, colorOf), mix);
  if (lad && scopeMix < 1) {
    const params = sound.engine.type === 'ladder' ? sound.engine.params : {};
    drawLadder(
      ctx,
      w,
      fh,
      {
        page: page?.name ?? 'MAIN',
        p: params,
        levels: getRuntime()?.player.synthLevels(gi, si)?.ops ?? [0, 0, -1, 0],
        colorOf,
      },
      mix,
    );
  }
  if (scopeMix > 0) {
    const { data, info } = scopeInfo();
    drawScope(ctx, w, h, data, rest * scopeMix, info);
  }
  if (ui.mode === 'keys') {
    const levels = getRuntime()?.player.synthLevels(gi, si);
    drawMiniKeys(
      ctx,
      w,
      h,
      {
        octave: ui.octave,
        held: ui.heldNotes,
        chord: chordName(ui.heldNotes),
        voices: fm4 || sub ? (levels?.voices ?? 0) : null,
        color: group.color,
        ...scaleInfo(),
      },
      rest,
    );
  }
}

/** Cambio de vista: la anterior se apaga y la nueva se prende en 150 ms (ease-out). */
const XFADE_MS = 150;
const PATTERN_MS = 1500;
let current: View | null = null;
let previous: View | null = null;
let switchedAt = 0;

function draw(ctx: CanvasRenderingContext2D, w: number, h: number, now: number) {
  // Se leen los stores en cada frame: el display no re-renderiza React.
  const ui = useUi.getState();
  const touchedAlpha = touchAlpha(ui.touched, now);
  if (ui.touched && touchedAlpha > 0) drawTouched(ctx, w, h, ui.touched, touchedAlpha);
  if (touchedAlpha >= 1) return;
  const rest = 1 - touchedAlpha;

  const view = baseView(now);
  if (current && view.key !== current.key) {
    previous = current;
    switchedAt = now;
  }
  current = view;
  const t = previous ? Math.min(1, (now - switchedAt) / XFADE_MS) : 1;
  const e = 1 - (1 - t) ** 2;
  if (previous && t < 1) previous.render(ctx, w, h, rest * (1 - e));
  else previous = null;
  view.render(ctx, w, h, rest * e);
}

const NOTICE_MS = 5000;

/** Escala del modo KEYS para el mini teclado. */
function scaleInfo(): { scale: Set<number> | null; root: number; scaleLabel: string | null } {
  const k = useProject.getState().project.keys;
  const scale = playScale(k);
  return {
    scale: scalePitchClasses(k),
    root: k.root,
    scaleLabel: scale ? `${NOTE_NAMES[k.root]} ${SCALE_LABEL[scale]}` : null,
  };
}

function patternSummary(): PatternSummary | null {
  const { gi, group } = currentSelection();
  const slot = editSlot(gi);
  const pattern = group.patterns[slot];
  if (!pattern) return null;
  const bars = barsOf(pattern);
  return {
    title: `${GROUP_IDS[gi]} ${group.name} · pattern ${slot + 1} · ${pattern.name}`,
    detail: `${bars} ${bars === 1 ? 'compás' : 'compases'} · ${pattern.events.length} eventos`,
    names: group.sounds.map((s) => s.name.slice(0, 11)),
    cells: patternCells(pattern.events, pattern.lengthTicks),
    color: group.color,
  };
}

/** El display muestra la song cuando la vista SONG está abierta en modo song. */
function songDisplay(): boolean {
  return useUi.getState().seqView === 'song' && useTransport.getState().songMode === 'song';
}

function songInfo(): SongInfo {
  const p = useProject.getState().project;
  const pos = useTransport.getState().songPos;
  const tl = songTimeline(p);
  const cur = pos ? tl.findIndex((s) => s.entry === pos.entry) : -1;
  return {
    blocks: tl.map((s, k) => ({
      n: s.scene + 1,
      name: p.scenes[s.scene]?.name ?? '',
      repeats: s.repeats,
      state:
        cur < 0
          ? ''
          : k < cur
            ? 'done'
            : k === cur
              ? 'cur'
              : k === (cur + 1) % tl.length
                ? 'next'
                : '',
    })),
    repeat: pos?.repeat ?? 0,
    active: p.currentPatterns.flatMap((slot, gi) =>
      slot === null || !p.groups[gi]?.patterns[slot]
        ? []
        : [
            {
              color: p.groups[gi]!.color,
              text: `${GROUP_IDS[gi]} ${p.groups[gi]!.name} · P${slot + 1}`,
            },
          ],
    ),
  };
}

function songHeader(p: Project, pos: ReturnType<typeof useTransport.getState>['songPos']): string {
  const tl = songTimeline(p);
  const loops = tl.reduce((n, s) => n + s.repeats, 0);
  const k = pos ? tl.findIndex((s) => s.entry === pos.entry) : -1;
  if (k >= 0 && pos) {
    const done = tl.slice(0, k).reduce((n, s) => n + s.repeats, 0) + pos.repeat + 1;
    return `vuelta ${done} de ${loops} · escena ${tl[k]!.scene + 1} ${p.scenes[tl[k]!.scene]?.name ?? ''}`;
  }
  const secs = Math.round(((songLengthTicks(p) / PPQ) * 60) / p.bpm);
  return `${tl.length} entradas · ${loops} vueltas · ${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
}

const typesOf = (slots: Project['master']['inserts']) =>
  slots.flatMap((x) => (isFxType(x.type) ? [x.type] : []));

function fxChain(p: Project, gi: number, si: number, t: FxTarget): ChainRow[] {
  const sound = p.groups[gi]!.sounds[si]!;
  const group = p.groups[gi]!;
  const row = (section: string, text: string, state: ChainRow['state'], selected: boolean) => ({
    section,
    text,
    state,
    selected,
  });
  const slotRow = (section: string, scope: 'sound' | 'group' | 'master', i: number) => {
    const slot = targetSlot(p, gi, si, { scope, slot: i });
    const state = !slot || !isFxType(slot.type) ? 'empty' : slot.bypass ? 'bypass' : 'on';
    return row(
      section,
      `${i + 1} ${slotSummary(slot)}`,
      state,
      t.scope === scope && 'slot' in t && t.slot === i,
    );
  };
  // Grupo y master ocupan una fila cada uno: el slot elegido o el resumen de la cadena.
  const summary = (scope: 'group' | 'master', mix: 'groupMix' | 'masterMix', section: string) => {
    if (t.scope === scope) return slotRow(section, scope, t.slot);
    if (scope === 'group' && t.scope === 'duck' && t.of === 'group') {
      const d = group.duck;
      return row(
        section,
        d ? `duck ← ${duckSourceLabel(p, d.source)} · ${plain(d.amount, 0)}` : 'duck · sin ducking',
        d ? 'on' : 'empty',
        true,
      );
    }
    const types = typesOf(scope === 'group' ? group.inserts : p.master.inserts);
    const tail =
      scope === 'master'
        ? `limiter ${plain(p.master.ceiling ?? -1)}`
        : `nivel ${plain(group.level)} dB`;
    const text =
      t.scope === mix
        ? tail
        : [...types, ...(scope === 'master' ? [tail] : [])].join(' · ') || 'vacío';
    return row(
      section,
      text,
      types.length || t.scope === mix || scope === 'master' ? 'on' : 'empty',
      t.scope === mix,
    );
  };
  const st = sound.strip;
  const tira = [
    st.filter !== 0 ? formatStripFilter(st.filter) : '',
    st.drive > 0 ? `drive ${Math.round(st.drive)}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
  // Los dos envíos en una fila: la del que se edita, o el resumen de los dos.
  const sendText =
    t.scope === 'sendB'
      ? `B delay · ${Math.round(sound.sendB)}`
      : t.scope === 'sendA'
        ? `A reverb · ${Math.round(sound.sendA)}`
        : `A ${Math.round(sound.sendA)} · B ${Math.round(sound.sendB)}`;
  const duck = sound.duck;
  return [
    row('TIRA', tira || 'plana', tira ? 'on' : 'empty', t.scope === 'strip'),
    slotRow('SONIDO', 'sound', 0),
    slotRow('', 'sound', 1),
    slotRow('', 'sound', 2),
    row(
      'DUCK',
      duck ? `← ${duckSourceLabel(p, duck.source)} · ${plain(duck.amount, 0)}` : 'sin ducking',
      duck ? 'on' : 'empty',
      t.scope === 'duck' && t.of === 'sound',
    ),
    row(
      'SENDS',
      sendText,
      sound.sendA > 0 || sound.sendB > 0 ? 'on' : 'empty',
      t.scope === 'sendA' || t.scope === 'sendB',
    ),
    summary('group', 'groupMix', 'GRUPO'),
    summary('master', 'masterMix', 'MASTER'),
  ];
}

function fxGraph(p: Project, gi: number, si: number, t: FxTarget): FxGraph {
  const sound = p.groups[gi]!.sounds[si]!;
  if (t.scope === 'strip')
    return {
      kind: 'strip',
      strip: sound.strip,
      sendA: sound.sendA,
      sendB: sound.sendB,
      pan: sound.pan,
      level: sound.level,
    };
  if (t.scope === 'duck') {
    const duck = duckOf(p, gi, si, t.of);
    const src = duck?.source ?? defaultDuckSource(p, gi, t.of === 'sound' ? si : null);
    return {
      kind: 'duck',
      on: !!duck,
      amount: duck?.amount ?? DUCK_DEFAULTS.amount,
      release: duck?.release ?? DUCK_DEFAULTS.release,
      hits: sourceHits(p, src).map((tick) => tick / TICKS_PER_BAR),
      bar: ((TICKS_PER_BAR / PPQ) * 60) / p.bpm,
      source: duckSourceLabel(p, src),
      sourceColor: p.groups[src.group]?.color ?? color.displayInk2,
      live: liveDuckDb(t.of, gi, si),
      cursor: playTick === null ? null : (playTick % TICKS_PER_BAR) / TICKS_PER_BAR,
    };
  }
  if (t.scope === 'groupMix')
    return { kind: 'groupMix', level: p.groups[gi]!.level, pan: p.groups[gi]!.pan };
  if (t.scope === 'masterMix')
    return { kind: 'masterMix', level: p.master.level, ceiling: p.master.ceiling ?? -1 };
  const bpm = p.bpm;
  if (t.scope === 'sendA' || t.scope === 'sendB') {
    const type = t.scope === 'sendA' ? 'reverb' : 'delay';
    const params = resolveFxParams(FX_DEFS[type], p.master[t.scope].params);
    const send = t.scope === 'sendA' ? sound.sendA : sound.sendB;
    return { kind: 'fx', type, params, bypass: false, bpm, send };
  }
  const slot = targetSlot(p, gi, si, t);
  if (!slot || !isFxType(slot.type)) return { kind: 'empty' };
  const params = resolveFxParams(FX_DEFS[slot.type], slot.params);
  return { kind: 'fx', type: slot.type, params, bypass: slot.bypass, bpm };
}

/** Golpes de la fuente de un ducking en el primer compás de su pattern actual (ticks). */
function sourceHits(p: Project, src: { group: number; sound: number }): number[] {
  const slot = p.currentPatterns[src.group];
  const pattern = slot === null || slot === undefined ? null : p.groups[src.group]?.patterns[slot];
  if (!pattern) return [];
  const own = pattern.soundLength[src.sound];
  const row = own ? own * TICKS_PER_16TH : pattern.lengthTicks;
  const base = pattern.events.filter((e) => e.sound === src.sound && e.tick < row);
  const out: number[] = [];
  // Una fila más corta que el compás se repite adentro (polimetría).
  for (let k = 0; k * row < TICKS_PER_BAR; k++)
    for (const e of base) if (k * row + e.tick < TICKS_PER_BAR) out.push(k * row + e.tick);
  return out.sort((a, b) => a - b);
}

/** Reducción del ducking que se escucha ahora, en dB (null con el transporte parado). */
function liveDuckDb(of: 'sound' | 'group', gi: number, si: number): number | null {
  const rt = getRuntime();
  if (!rt || !useTransport.getState().playing) return null;
  const env = rt.mixer.duckEnvelope(
    of === 'sound' ? { kind: 'sound', group: gi, sound: si } : { kind: 'group', group: gi },
  );
  if (!env) return null;
  return 20 * Math.log10(env.valueAt(audibleTime(readClock(rt.ctx))));
}

/** Tiempo que se está escuchando (o el del contexto, si todavía no hay audio). */
function heardNow(): number {
  const rt = getRuntime();
  return rt ? audibleTime(readClock(rt.ctx)) : 0;
}

function liveInfo() {
  const rt = getRuntime();
  return {
    states: useUi.getState().liveFx,
    now: heardNow(),
    peaks: rt?.live.peaks ?? new Float32Array(1),
  };
}

function resampleInfo() {
  const ui = useUi.getState();
  const s = ui.resample;
  const p = useProject.getState().project;
  return {
    status: s,
    // Lo que se graba es lo que sale por el contexto: se compara con `currentTime`.
    now: getRuntime()?.ctx.currentTime ?? 0,
    sampleRate: getRuntime()?.ctx.sampleRate ?? 48000,
    source:
      s.source === 'master'
        ? 'master'
        : `grupo ${GROUP_IDS[s.source]} ${p.groups[s.source]?.name ?? ''}`.trim(),
    live: ui.liveFx,
  };
}

// Paso que suena en el grupo visible (para el cursor del ducking).
let playTick: number | null = null;
onPlayhead((tick) => {
  playTick = tick;
});

function fxInfo(t: FxTarget): FxInfo {
  const p = useProject.getState().project;
  const { gi, si, sound } = currentSelection();
  const pos = new Map(targetParams(p, gi, si, t).map((s, i) => [s.id, i] as const));
  return {
    title: `CADENA · ${sound.name || 'vacío'}`,
    chain: fxChain(p, gi, si, t),
    graph: fxGraph(p, gi, si, t),
    colorOf: (id) => {
      const i = pos.get(id);
      return i === undefined ? color.displayInk2 : encoderColor(i);
    },
  };
}

/** Dónde está el objetivo, para el encabezado (`send A`, `grupo · insert 2`). */
function fxTargetLabel(t: FxTarget): string {
  switch (t.scope) {
    case 'strip':
      return 'tira';
    case 'duck':
      return t.of === 'sound' ? 'ducking' : 'grupo · ducking';
    case 'sound':
      return `insert ${t.slot + 1}`;
    case 'group':
      return `grupo · insert ${t.slot + 1}`;
    case 'master':
      return `master · insert ${t.slot + 1}`;
    case 'sendA':
      return 'send A';
    case 'sendB':
      return 'send B';
    case 'groupMix':
      return 'grupo · nivel';
    case 'masterMix':
      return 'master · nivel';
  }
}

function fxHeaderInfo(p: Project, gi: number, si: number, t: FxTarget): string {
  if (t.scope === 'strip') return 'filtro · drive · envíos · pan · nivel';
  if (t.scope === 'duck') {
    const duck = duckOf(p, gi, si, t.of);
    return duck ? `baja con ${duckSourceLabel(p, duck.source)}` : 'sidechain por disparos';
  }
  if (t.scope === 'sendA') return 'reverb · bus compartido';
  if (t.scope === 'sendB') return 'delay · bus compartido';
  if (t.scope === 'groupMix') return 'nivel y pan del bus del grupo';
  if (t.scope === 'masterMix') return 'nivel del master y techo del limiter';
  const slot = targetSlot(p, gi, si, t);
  if (!slot || !isFxType(slot.type)) return 'slot vacío';
  return `${slot.type}${slot.bypass ? ' · bypass' : ''}`;
}

function samplerInfo(sound: Sound, colorOf: (p: string) => string): SamplerInfo {
  const id = sound.engine.type === 'sampler' ? sound.engine.sampleId : '';
  const p = resolveSamplerParams(sound.engine.type === 'sampler' ? sound.engine.params : {});
  const loaded = getRuntime()?.samples.get(id) ?? null;
  return {
    peaks: loaded?.peaks ?? null,
    file: loaded?.info.name ?? sound.name,
    duration: loaded?.info.duration ?? 0,
    sampleRate: loaded?.info.sampleRate ?? 0,
    channels: loaded?.info.channels ?? 1,
    start: p.start!,
    end: p.end!,
    reverse: p.reverse! >= 0.5,
    label: chopPageActive()
      ? `chop · ${chopPreview() ? chopPreview()!.points.length - 1 : 0} slices · Mod ↵ aplica`
      : engineLabel(sound).replace(/^sampler · /, ''),
    colors: { start: colorOf('start'), end: colorOf('end') },
    cuts: chopPageActive() ? (chopPreview()?.points ?? null) : null,
    cutColor: color.orange,
  };
}

function subtractInfo(
  gi: number,
  si: number,
  sound: Sound,
  colorOf: (p: string) => string,
): SubtractInfo {
  const params = sound.engine.type === 'subtract' ? sound.engine.params : {};
  const v = (id: string) => params[id] ?? 0;
  const env = (pre: string) => ({
    attack: v(`${pre}Attack`) / 1000,
    decay: v(`${pre}Decay`) / 1000,
    sustain: v(`${pre}Sustain`) / 100,
    release: v(`${pre}Release`) / 1000,
  });
  const levels = getRuntime()?.player.synthLevels(gi, si)?.ops ?? [0, 0, 0, 0];
  return {
    cutoff: v('cutoff') || 2000,
    reso: v('reso') / 100,
    envNow: levels[0] ?? 0,
    envAmt: v('envAmt') / 100,
    amp: env('a'),
    filt: env('f'),
    colors: {
      cutoff: colorOf('cutoff'),
      reso: colorOf('reso'),
      amp: colorOf('aDecay') === color.displayInk2 ? color.displayInk : colorOf('aDecay'),
      filt: colorOf('fDecay') === color.displayInk2 ? color.blue : colorOf('fDecay'),
    },
  };
}

function fm4Info(
  gi: number,
  si: number,
  sound: Sound,
  pageName: string,
  colorOf: (p: string) => string,
): Fm4Info {
  const params = sound.engine.type === 'fm4' ? sound.engine.params : {};
  const v = (id: string) => params[id] ?? 0;
  const op = Math.max(0, 'ABCD'.indexOf(pageName.match(/^OSC ([A-D])/)?.[1] ?? 'A'));
  const k = 'abcd'[op]!;
  const levels = getRuntime()?.player.synthLevels(gi, si)?.ops ?? [0, 0, 0, 0];
  return {
    algorithm: Math.round(v('algorithm')) || 1,
    levels,
    feedback: ['a', 'b', 'c', 'd'].map((o) => v(`${o}Feedback`)),
    op,
    env: {
      attack: v(`${k}Attack`) / 1000,
      decay: v(`${k}Decay`) / 1000,
      sustain: v(`${k}Sustain`) / 100,
      release: v(`${k}Release`) / 1000,
    },
    envColors: {
      attack: colorOf(`${k}Attack`),
      decay: colorOf(`${k}Decay`),
      sustain: colorOf(`${k}Sustain`),
      release: colorOf(`${k}Release`),
    },
  };
}

export function DisplaySection() {
  const { gi, si, group, sound } = useSelection();
  const pageIndex = useUi((s) => s.paramPage);
  const selectedStep = useUi((s) => s.selectedStep);
  const fxTarget = useUi((s) => s.fxTarget);
  const generate = useUi((s) => s.generate);
  useUi((s) => s.chop);
  const seqView = useUi((s) => s.seqView);
  const songMode = useTransport((s) => s.songMode);
  const songPos = useTransport((s) => s.songPos);
  const project = useProject((s) => s.project);
  const rec = useTransport((s) => s.rec);
  const liveFx = useUi((s) => s.liveFx);
  const mainAssign = useUi((s) => s.mainAssign);
  const resamplePhase = useUi((s) => s.resample.phase);
  const pages = soundParamPages(sound);
  const page = pages[Math.min(pageIndex, pages.length - 1)];
  const num = String(si + 1).padStart(2, '0');
  const engine = engineLabel(sound);

  const context = `${GROUP_IDS[gi]} ${group.name || 'vacío'} › ${num} ${sound.name || 'vacío'}`;
  if (mainAssign) {
    return (
      <Display
        context={`${context} › MAIN propia`}
        info={`fijar ${mainAssign.label}`}
        legend={[
          { color: color.displayInk2, text: '5–8: ranuras 1–4 · ⇧5–8: ranuras 5–8' },
          { color: color.displayInk2, text: 'Esc cancela' },
          { color: color.displayInk2, text: 'si ya estaba, cambia de ranura' },
        ]}
        draw={draw}
      />
    );
  }
  if (resamplePhase !== 'idle') {
    return (
      <Display
        context="RESAMPLEO"
        info={
          <span style={{ color: resamplePhase === 'recording' ? color.rec : undefined }}>
            {resamplePhase === 'waiting'
              ? 'esperando play'
              : resamplePhase === 'saving'
                ? 'guardando…'
                : 'arranca y corta en el compás'}
          </span>
        }
        legend={[
          { color: color.displayInk2, text: 'Mod ↵ corta en el próximo compás' },
          { color: color.displayInk2, text: '⇧ ↵ abre el panel' },
          { color: color.displayInk2, text: 'los FX en vivo se graban' },
        ]}
        draw={draw}
      />
    );
  }
  if (liveFx.length) {
    return (
      <Display
        context="FX EN VIVO"
        info="⇧ + tecla = latch · entran y salen en la semicorchea"
        legend={liveFx.map((x) => ({
          color: liveColor(x.id),
          text: `${LIVE_FX_LABEL[x.id]}${x.latched ? ' · latch' : ''}`,
        }))}
        draw={draw}
      />
    );
  }
  if (generate && rec === 'off') {
    return (
      <Display
        context={`${context} › generar`}
        info={`euclídeo · ${generate.pulses} en ${generate.steps}`}
        legend={[
          { color: color.displayInk2, text: 'Mod ↵ aplica (un solo undo)' },
          { color: color.displayInk2, text: 'Esc cancela' },
        ]}
        draw={draw}
      />
    );
  }
  if (seqView === 'song' && songMode === 'song' && rec === 'off' && selectedStep === null) {
    return (
      <Display
        context={`SONG · ${project.name} · ${Math.round(project.bpm)}`}
        info={songHeader(project, songPos)}
        legend={[
          { color: color.displayInk2, text: '⇧ , / ⇧ . saltan de escena' },
          { color: color.displayInk2, text: 'el cambio entra al final del compás' },
        ]}
        draw={draw}
      />
    );
  }
  if (fxTarget && rec === 'off' && selectedStep === null) {
    const specs = targetParams(project, gi, si, fxTarget);
    return (
      <Display
        context={`${context} › ${fxTargetLabel(fxTarget)}`}
        info={fxHeaderInfo(project, gi, si, fxTarget)}
        legend={specs
          .flatMap((p, i) =>
            p.id === 'fx' || p.id === 'bypass' || i > 7
              ? []
              : [
                  {
                    color: encoderColor(i),
                    text: `${p.label} ${formatParam(p, readTargetParam(project, gi, si, fxTarget, p.id))}`,
                  },
                ],
          )
          .slice(0, 5)}
        draw={draw}
      />
    );
  }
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
