import { useEffect, useRef } from 'react';
import { audibleTime, readClock } from '../../audio/clock';
import { isFxType } from '../../audio/fx/defs';
import { formatDb, gainToDb, METER_FLOOR_DB, peakOf, PeakFollower } from '../../audio/meter';
import { formatParam, toNormalized, type ParamSpec } from '../../audio/params';
import { getRuntime } from '../../audio/runtime';
import { slotSummary, toggleBypass, writeTargetParam, type FxTarget } from '../../state/fxTarget';
import {
  setSoundParam,
  toggleGroupMute,
  toggleGroupSolo,
  toggleSoundMute,
  toggleSoundSolo,
  useProject,
} from '../../state/project';
import { computeGates, type FxSlot } from '../../state/projectModel';
import { useSelection } from '../../state/selection';
import { TIRA_PARAMS, type SoundParam } from '../../state/soundParams';
import { useUi } from '../../state/ui';
import { Button } from '../components/Button';
import { noMouseFocus } from '../components/noMouseFocus';
import { useValueGesture } from '../components/useValueGesture';
import { GROUP_IDS } from '../palette';
import { onVisualFrame } from '../visualLoop';
import styles from './MixView.module.css';

const spec = (id: string) => TIRA_PARAMS.find((p) => p.id === id)!;
const LEVEL = spec('level');
const PAN = spec('pan');
const SEND_A = spec('sendA');
const SEND_B = spec('sendB');
const SOUNDS = Array.from({ length: 16 }, (_, i) => i);
/** Índices de los medidores: 0–15 sonidos, 16 grupo, 17–18 master L/R. */
const GROUP_METER = 16;
const MASTER_L = 17;
const FADER_PX = 150;

const gestures = {
  onGestureStart: () => useProject.getState().beginGesture(),
  onGestureEnd: () => useProject.getState().endGesture(),
};

/** Fader vertical (drag, rueda, doble click = 0 dB), con el medidor y la reducción del ducking. */
function Fader({
  value,
  onChange,
  label,
  meters,
  registerMeter,
  registerGr,
}: {
  value: number;
  onChange: (v: number) => void;
  label: string;
  meters: number[];
  registerMeter: (i: number, el: HTMLElement | null) => void;
  registerGr?: (el: HTMLElement | null) => void;
}) {
  const { ref, dragging, handlers } = useValueGesture<HTMLDivElement>({
    spec: LEVEL,
    value,
    onChange,
    dragRangePx: FADER_PX,
    ...gestures,
  });
  const n = toNormalized(LEVEL, value);
  const zero = toNormalized(LEVEL, 0);
  return (
    <div className={styles.faderBox}>
      <div
        ref={ref}
        className={styles.fader}
        role="slider"
        tabIndex={0}
        aria-label={`${label} level`}
        aria-valuemin={LEVEL.min}
        aria-valuemax={LEVEL.max}
        aria-valuenow={value}
        aria-valuetext={`${formatParam(LEVEL, value)}`}
        data-dragging={dragging || undefined}
        {...handlers}
      >
        <span className={styles.zero} style={{ bottom: `${zero * 100}%` }} />
        <span className={styles.track} />
        <span className={styles.thumb} style={{ bottom: `calc(${n * 100}% - 3px)` }} />
      </div>
      <div className={styles.meters}>
        {meters.map((i) => (
          <span key={i} className={styles.meter}>
            <span ref={(el) => registerMeter(i, el)} className={styles.meterFill} />
            {registerGr && i === meters[0] && (
              <span ref={registerGr} className={styles.gr} title="reducción del ducking" />
            )}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Barra chica (envío o paneo): drag vertical, rueda y doble click como los encoders. */
function MiniBar({
  spec: s,
  value,
  onChange,
  label,
  tone,
}: {
  spec: ParamSpec;
  value: number;
  onChange: (v: number) => void;
  label: string;
  tone: string;
}) {
  const { ref, handlers } = useValueGesture<HTMLDivElement>({
    spec: s,
    value,
    onChange,
    dragRangePx: 120,
    ...gestures,
  });
  const n = toNormalized(s, value);
  const fill = s.bipolar
    ? { left: `${Math.min(n, 0.5) * 100}%`, width: `${Math.abs(n - 0.5) * 100}%` }
    : { left: 0, width: `${n * 100}%` };
  return (
    <div
      ref={ref}
      className={styles.bar}
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={s.min}
      aria-valuemax={s.max}
      aria-valuenow={value}
      aria-valuetext={formatParam(s, value)}
      title={`${label} ${formatParam(s, value)}`}
      {...handlers}
    >
      <span className={styles.barLabel}>
        {label} {formatParam(s, value).replace(/ ?%$/, '')}
      </span>
      <span className={styles.barTrack}>
        <span className={styles.barFill} style={{ ...fill, background: tone }} />
        {s.bipolar && <span className={styles.barMid} />}
      </span>
    </div>
  );
}

/** Chips de los inserts (click abre su página en la capa FX, ⇧ + click hace bypass) y del ducking. */
function Chips({
  slots,
  target,
  duck,
  onOpen,
}: {
  slots: readonly FxSlot[];
  target: (slot: number) => FxTarget;
  duck?: boolean | null;
  onOpen: (t: FxTarget, bypass: boolean) => void;
}) {
  return (
    <div className={styles.chips}>
      {[0, 1, 2].map((i) => {
        const slot = slots[i];
        const state = !slot || !isFxType(slot.type) ? 'empty' : slot.bypass ? 'bypass' : 'on';
        return (
          <button
            key={i}
            type="button"
            className={styles.chip}
            data-state={state}
            title={`insert ${i + 1} · ${slotSummary(slot)}`}
            aria-label={`Insert ${i + 1}: ${slotSummary(slot)}`}
            onMouseDown={noMouseFocus}
            onClick={(e) => onOpen(target(i), e.shiftKey)}
          />
        );
      })}
      {duck !== undefined && (
        <button
          type="button"
          className={styles.duckChip}
          data-on={duck || undefined}
          title={duck ? 'ducking' : 'sin ducking'}
          aria-label="Ducking"
          onMouseDown={noMouseFocus}
          onClick={() => onOpen(target(-1), false)}
        >
          D
        </button>
      )}
    </div>
  );
}

/**
 * Vista MIX (spec §6.3, §9): los 16 canales del grupo visible, el canal del grupo y el
 * master. Medidores y reducción del ducking se actualizan por refs desde el loop visual.
 */
export function MixView() {
  const { gi, si, group } = useSelection();
  const project = useProject((s) => s.project);
  const meterEls = useRef<(HTMLElement | null)[]>([]);
  const grEls = useRef<(HTMLElement | null)[]>([]);
  const gates = computeGates(project);
  const ui = useUi.getState();

  useEffect(() => {
    const followers = Array.from({ length: MASTER_L + 2 }, () => new PeakFollower());
    const zones: (string | undefined)[] = [];
    const bufs = new Map<number, Float32Array<ArrayBuffer>>();
    const read = (a: AnalyserNode | null | undefined, i: number, dt: number) => {
      let peak = 0;
      if (a) {
        let buf = bufs.get(a.fftSize);
        if (!buf) bufs.set(a.fftSize, (buf = new Float32Array(a.fftSize)));
        a.getFloatTimeDomainData(buf);
        peak = peakOf(buf);
      }
      const db = gainToDb(followers[i]!.update(peak, dt));
      const el = meterEls.current[i];
      if (!el) return;
      const pos = Math.max(0, Math.min(1, (db - METER_FLOOR_DB) / -METER_FLOOR_DB));
      el.style.transform = `scaleY(${pos})`;
      const zone = db > -1 ? 'peak' : db > -6 ? 'hot' : undefined;
      if (zone !== zones[i]) {
        zones[i] = zone;
        el.dataset.zone = zone ?? '';
      }
    };
    const gr = (el: HTMLElement | null | undefined, gain: number) => {
      if (el) el.style.transform = `scaleY(${Math.min(1, -gainToDb(gain) / 24)})`;
    };
    const off = onVisualFrame((rt, dt) => {
      const p = useProject.getState().project;
      const now = audibleTime(readClock(rt.ctx));
      for (let i = 0; i < 16; i++) {
        read(rt.mixer.meter({ kind: 'sound', group: gi, sound: i }), i, dt);
        const env = p.groups[gi]?.sounds[i]?.duck
          ? rt.mixer.duckEnvelope({ kind: 'sound', group: gi, sound: i })
          : null;
        gr(grEls.current[i], env?.valueAt(now) ?? 1);
      }
      read(rt.mixer.meter({ kind: 'group', group: gi }), GROUP_METER, dt);
      const genv = p.groups[gi]?.duck ? rt.mixer.duckEnvelope({ kind: 'group', group: gi }) : null;
      gr(grEls.current[GROUP_METER], genv?.valueAt(now) ?? 1);
      read(rt.engine.meters?.left, MASTER_L, dt);
      read(rt.engine.meters?.right, MASTER_L + 1, dt);
    });
    return () => {
      off();
      getRuntime()?.mixer.releaseMeters();
    };
  }, [gi]);

  const registerMeter = (i: number, el: HTMLElement | null) => {
    meterEls.current[i] = el;
  };
  const open = (sound: number | null) => (t: FxTarget, bypass: boolean) => {
    if (sound !== null) ui.selectSound(sound);
    if (bypass) toggleBypass(t);
    else ui.setFxTarget(t);
  };
  const master = project.master;

  return (
    <div className={styles.mix}>
      {SOUNDS.map((i) => {
        const s = group.sounds[i]!;
        const empty = s.engine.type === 'empty';
        const set = (p: SoundParam) => (v: number) => setSoundParam(gi, i, p, v);
        return (
          <div
            key={i}
            className={styles.channel}
            data-selected={i === si || undefined}
            data-empty={empty || undefined}
            data-dim={(!empty && !(gates.sounds[gi]![i] && gates.groups[gi])) || undefined}
            style={{ '--tint': group.color } as React.CSSProperties}
          >
            <button
              type="button"
              className={styles.head}
              onMouseDown={noMouseFocus}
              onClick={() => ui.selectSound(i)}
              title={s.name}
            >
              <span className={styles.idx}>{String(i + 1).padStart(2, '0')}</span>
              <span className={styles.name}>{empty ? 'vacío' : s.name}</span>
            </button>
            {empty ? (
              <div className={styles.emptyBody} />
            ) : (
              <>
                <Chips
                  slots={s.inserts}
                  target={(slot) =>
                    slot < 0 ? { scope: 'duck', of: 'sound' } : { scope: 'sound', slot }
                  }
                  duck={!!s.duck}
                  onOpen={open(i)}
                />
                <MiniBar
                  spec={SEND_A}
                  value={s.sendA}
                  onChange={set(SEND_A)}
                  label="A"
                  tone="var(--c-blue)"
                />
                <MiniBar
                  spec={SEND_B}
                  value={s.sendB}
                  onChange={set(SEND_B)}
                  label="B"
                  tone="var(--c-green)"
                />
                <MiniBar
                  spec={PAN}
                  value={s.pan}
                  onChange={set(PAN)}
                  label="pan"
                  tone="var(--c-ink)"
                />
                <Fader
                  value={s.level}
                  onChange={set(LEVEL)}
                  label={s.name}
                  meters={[i]}
                  registerMeter={registerMeter}
                  registerGr={(el) => (grEls.current[i] = el)}
                />
                <span className={styles.value}>{formatDb(s.level)}</span>
                <div className={styles.ms}>
                  <Button
                    size="xs"
                    active={s.mute}
                    aria-pressed={s.mute}
                    aria-label={`Mute ${s.name}`}
                    onClick={() => toggleSoundMute(gi, i)}
                  >
                    M
                  </Button>
                  <Button
                    size="xs"
                    tone="yellow"
                    active={s.solo}
                    aria-pressed={s.solo}
                    aria-label={`Solo ${s.name}`}
                    onClick={() => toggleSoundSolo(gi, i)}
                  >
                    S
                  </Button>
                </div>
              </>
            )}
          </div>
        );
      })}

      <div
        className={styles.channel}
        data-bus
        data-dim={!gates.groups[gi] || undefined}
        style={{ '--tint': group.color } as React.CSSProperties}
      >
        <div className={styles.head}>
          <span className={styles.idx}>GRUPO {GROUP_IDS[gi]}</span>
          <span className={styles.name}>{group.name || 'vacío'}</span>
        </div>
        <Chips
          slots={group.inserts}
          target={(slot) => (slot < 0 ? { scope: 'duck', of: 'group' } : { scope: 'group', slot })}
          duck={!!group.duck}
          onOpen={open(null)}
        />
        <span className={styles.note}>bus</span>
        <MiniBar
          spec={PAN}
          value={group.pan}
          onChange={(v) => writeTargetParam({ scope: 'groupMix' }, 'pan', v)}
          label="pan"
          tone="var(--c-ink)"
        />
        <Fader
          value={group.level}
          onChange={(v) => writeTargetParam({ scope: 'groupMix' }, 'level', v)}
          label={`grupo ${GROUP_IDS[gi]}`}
          meters={[GROUP_METER]}
          registerMeter={registerMeter}
          registerGr={(el) => (grEls.current[GROUP_METER] = el)}
        />
        <span className={styles.value}>{formatDb(group.level)}</span>
        <div className={styles.ms}>
          <Button
            size="xs"
            active={group.mute}
            aria-pressed={group.mute}
            aria-label={`Mute grupo ${GROUP_IDS[gi]}`}
            onClick={() => toggleGroupMute(gi)}
          >
            M
          </Button>
          <Button
            size="xs"
            tone="yellow"
            active={group.solo}
            aria-pressed={group.solo}
            aria-label={`Solo grupo ${GROUP_IDS[gi]}`}
            onClick={() => toggleGroupSolo(gi)}
          >
            S
          </Button>
        </div>
      </div>

      <div className={styles.channel} data-bus data-master>
        <div className={styles.head}>
          <span className={styles.idx}>MASTER</span>
          <span className={styles.name}>lim {formatDb(master.ceiling ?? -1)}</span>
        </div>
        <Chips
          slots={master.inserts}
          target={(slot) => ({ scope: 'master', slot })}
          onOpen={open(null)}
        />
        <button
          type="button"
          className={styles.note}
          onMouseDown={noMouseFocus}
          onClick={() => ui.setFxTarget({ scope: 'sendA' })}
          title="Send A · reverb"
        >
          A reverb
        </button>
        <button
          type="button"
          className={styles.note}
          onMouseDown={noMouseFocus}
          onClick={() => ui.setFxTarget({ scope: 'sendB' })}
          title="Send B · delay"
        >
          B delay
        </button>
        <Fader
          value={master.level}
          onChange={(v) => writeTargetParam({ scope: 'masterMix' }, 'level', v)}
          label="master"
          meters={[MASTER_L, MASTER_L + 1]}
          registerMeter={registerMeter}
        />
        <span className={styles.value}>{formatDb(master.level)}</span>
        <div className={styles.ms} />
      </div>
    </div>
  );
}
