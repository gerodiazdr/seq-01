/**
 * Piezas del DSP de LADDER (spec §5.4, puntos de falla 38–42), puras y sin allocations
 * por muestra: decimador de media banda (2× → 1×), oscilador de forma continua con
 * polyBLEP/polyBLAMP (también en el reset del sync), filtro ladder de retardo cero con
 * tanh por etapa, envolvente con delay y loop, LFO y bloqueador de DC.
 */

// ── Decimador ────────────────────────────────────────────────────────────────

/** Bessel I0 (serie): para la ventana de Kaiser. */
function besselI0(x: number): number {
  let sum = 1;
  let term = 1;
  for (let k = 1; k < 40; k++) {
    term *= (x / (2 * k)) ** 2;
    sum += term;
    if (term < 1e-12 * sum) break;
  }
  return sum;
}

/**
 * FIR de media banda (63 taps, Kaiser β 8: ~80 dB de rechazo) que baja de 2× a 1×. Los
 * taps a distancia par del centro valen 0, así cada salida cuesta 16 multiplicaciones.
 */
export class Halfband {
  static readonly TAPS = 63;
  private readonly odd: Float64Array;
  private readonly center: number;
  private readonly buf = new Float64Array(64);
  private w = 0;

  constructor() {
    const c = (Halfband.TAPS - 1) / 2;
    const beta = 8;
    const i0b = besselI0(beta);
    this.odd = new Float64Array((c + 1) / 2);
    let sum = 0.5;
    for (let j = 0; j < this.odd.length; j++) {
      const d = 2 * j + 1;
      const r = d / c;
      const win = besselI0(beta * Math.sqrt(Math.max(0, 1 - r * r))) / i0b;
      const h = (Math.sin((Math.PI * d) / 2) / (Math.PI * d)) * win;
      this.odd[j] = h;
      sum += 2 * h;
    }
    // Ganancia exacta 1 en continua.
    for (let j = 0; j < this.odd.length; j++) this.odd[j]! /= sum;
    this.center = 0.5 / sum;
  }

  /** Entra un par de muestras a 2× y sale una a 1×. */
  process(a: number, b: number): number {
    const buf = this.buf;
    buf[this.w] = a;
    this.w = (this.w + 1) & 63;
    buf[this.w] = b;
    this.w = (this.w + 1) & 63;
    // El centro está 31 muestras atrás de la última.
    const last = (this.w - 1) & 63;
    const c = (last - 31) & 63;
    let y = this.center * buf[c]!;
    for (let j = 0; j < this.odd.length; j++) {
      const d = 2 * j + 1;
      y += this.odd[j]! * (buf[(c - d) & 63]! + buf[(c + d) & 63]!);
    }
    return y;
  }

  reset(): void {
    this.buf.fill(0);
  }
}

// ── Oscilador ────────────────────────────────────────────────────────────────

/**
 * Forma continua `wave` 0–4: seno → triángulo → serrucho → cuadrada → pulso angosto (de
 * 50 % a 10 %). Entre dos formas se funden; ambas son de banda limitada, así la mezcla
 * también. `value` y `slope` describen la forma ingenua para calcular los saltos.
 */
export function shapeValue(wave: number, phase: number): number {
  const a = Math.min(3, Math.floor(wave));
  const f = wave - a;
  switch (a) {
    case 0:
      return (1 - f) * Math.sin(2 * Math.PI * phase) + f * tri(phase);
    case 1:
      return (1 - f) * tri(phase) + f * (2 * phase - 1);
    case 2:
      return (1 - f) * (2 * phase - 1) + f * (phase < 0.5 ? 1 : -1);
    default:
      return phase < pulseWidth(wave) ? 1 : -1;
  }
}

/** Pendiente de la forma (por ciclo) en `phase`. */
export function shapeSlope(wave: number, phase: number): number {
  const a = Math.min(3, Math.floor(wave));
  const f = wave - a;
  const triSlope = phase < 0.5 ? 4 : -4;
  switch (a) {
    case 0:
      return (1 - f) * 2 * Math.PI * Math.cos(2 * Math.PI * phase) + f * triSlope;
    case 1:
      return (1 - f) * triSlope + f * 2;
    case 2:
      return (1 - f) * 2;
    default:
      return 0;
  }
}

const tri = (phase: number) => (phase < 0.5 ? 4 * phase - 1 : 3 - 4 * phase);

export const pulseWidth = (wave: number) => (wave <= 3 ? 0.5 : 0.5 - 0.4 * Math.min(1, wave - 3));

/**
 * Oscilador con polyBLEP (saltos) y polyBLAMP (quiebres) de 2 muestras. Sale con una
 * muestra de retardo: así la corrección de un salto puede tocar la muestra anterior.
 */
export class BlepOsc {
  phase = 0;
  private prev = 0;
  /** Fase donde estaba cuando se reseteó por sync en este paso (para el sub y los tests). */
  wrapped = false;
  /** Posición (0–1) dentro del paso en que dio la vuelta (si `wrapped`). */
  wrapAt = 0;

  reset(phase = 0): void {
    this.phase = phase;
    this.prev = 0;
  }

  /** Salto de altura `h` en la fracción `tau` (0–1) del paso actual. */
  private blep(cur: number, h: number, tau: number): number {
    this.prev += (h / 2) * (1 - tau) * (1 - tau);
    return cur - (h / 2) * tau * tau;
  }

  /** Quiebre de pendiente `ds` (por muestra) en la fracción `tau` del paso actual. */
  private blamp(cur: number, ds: number, tau: number): number {
    const a = 1 - tau;
    this.prev += (ds * a * a * a) / 6;
    return cur + (ds * tau * tau * tau) / 6;
  }

  /** Discontinuidades propias de la forma entre las fases `p0` y `p1` (sin vuelta). */
  private edges(
    cur: number,
    wave: number,
    dt: number,
    p0: number,
    p1: number,
    base: number,
  ): number {
    // Quiebre del triángulo en 0,5 (de +4 a −4 por ciclo) y borde del pulso en `pw`.
    const a = Math.min(3, Math.floor(wave));
    const f = wave - a;
    const triW = a === 0 ? f : a === 1 ? 1 - f : 0;
    if (triW > 0 && p0 < 0.5 && p1 >= 0.5) {
      const tau = base + (0.5 - p0) / dt;
      cur = this.blamp(cur, -8 * dt * triW, tau);
    }
    const sqW = a === 2 ? f : a >= 3 ? 1 : 0;
    if (sqW > 0) {
      const pw = pulseWidth(wave);
      if (p0 < pw && p1 >= pw) cur = this.blep(cur, -2 * sqW, base + (pw - p0) / dt);
    }
    return cur;
  }

  /** Discontinuidades al dar la vuelta en fase 0 (o al resetear desde `from`). */
  private wrapEdges(cur: number, wave: number, dt: number, from: number, tau: number): number {
    const h = shapeValue(wave, 0) - shapeValue(wave, from);
    if (h !== 0) cur = this.blep(cur, h, tau);
    const ds = (shapeSlope(wave, 0) - shapeSlope(wave, from)) * dt;
    if (ds !== 0) cur = this.blamp(cur, ds, tau);
    return cur;
  }

  /**
   * Avanza un paso. `syncTau` ≥ 0: el maestro dio la vuelta en esa fracción del paso y
   * esta fase se resetea ahí. Devuelve la muestra anterior (ya corregida).
   */
  step(wave: number, dt: number, syncTau = -1): number {
    const p0 = this.phase;
    let p1 = p0 + dt;
    this.wrapped = false;
    let cur: number;
    if (syncTau >= 0) {
      // Hasta el reset sigue la forma; ahí salta a fase 0 y sigue lo que queda del paso.
      const pr = p0 + syncTau * dt;
      const pAt = pr >= 1 ? pr - 1 : pr;
      p1 = (1 - syncTau) * dt;
      cur = shapeValue(wave, p1);
      if (pr < 1) cur = this.edges(cur, wave, dt, p0, pr, 0);
      cur = this.wrapEdges(cur, wave, dt, pAt, syncTau);
      cur = this.edges(cur, wave, dt, 0, p1, syncTau);
      this.wrapped = true;
      this.wrapAt = syncTau;
    } else if (p1 >= 1) {
      const tau = (1 - p0) / dt;
      p1 -= 1;
      cur = shapeValue(wave, p1);
      cur = this.edges(cur, wave, dt, p0, 1, 0);
      cur = this.wrapEdges(cur, wave, dt, 1 - 1e-12, tau);
      cur = this.edges(cur, wave, dt, 0, p1, tau);
      this.wrapped = true;
      this.wrapAt = tau;
    } else {
      cur = shapeValue(wave, p1);
      cur = this.edges(cur, wave, dt, p0, p1, 0);
    }
    this.phase = p1;
    const out = this.prev;
    this.prev = cur;
    return out;
  }
}

/** Cuadrada del sub: cambia de signo en las vueltas del oscilador 1 (cada 1 o 2 vueltas). */
export class SubOsc {
  private sign = 1;
  private count = 0;
  private prev = 0;

  reset(): void {
    this.sign = 1;
    this.count = 0;
    this.prev = 0;
  }

  /** `wrapTau` ≥ 0 si el oscilador 1 dio la vuelta en este paso; `div` 1 (−1 oct) o 2 (−2). */
  step(wrapTau: number, div: number): number {
    let cur = this.sign;
    if (wrapTau >= 0 && ++this.count >= div) {
      this.count = 0;
      const h = -2 * this.sign;
      this.sign = -this.sign;
      cur = this.sign;
      this.prev += (h / 2) * (1 - wrapTau) * (1 - wrapTau);
      cur -= (h / 2) * wrapTau * wrapTau;
    }
    const out = this.prev;
    this.prev = cur;
    return out;
  }
}

// ── Filtro ladder ────────────────────────────────────────────────────────────

/** tanh(x·s)/(x·s): ganancia efectiva de la saturación (1 en 0). */
function tanhRatio(x: number, s: number): number {
  const v = x * s;
  if (Math.abs(v) < 1e-4) return 1 - (v * v) / 3;
  return Math.tanh(v) / v;
}

/** Cuánto satura cada etapa: suave, para que el filtro no se desafine al autooscilar. */
const STAGE_SAT = 0.2;
/** La realimentación satura más: limita la amplitud de la autooscilación. */
const FB_SAT = 3;

/**
 * Ladder de 4 polos de retardo cero (TPT, D-162). Cada etapa es `y' = ωc·(tanh(x) −
 * tanh(y))`; las tanh se linealizan alrededor del estado (la ganancia tanh(v)/v) y el
 * lazo se resuelve exacto en cada muestra, sin el retardo de una muestra del modelo
 * ingenuo (punto de falla 38). Con `k` ≥ 4 autooscila; la saturación de la realimentación
 * limita la amplitud.
 */
export class LadderFilter {
  private s1 = 0;
  private s2 = 0;
  private s3 = 0;
  private s4 = 0;
  /** Salidas de las 4 etapas (la pendiente elige cuál sale). */
  y1 = 0;
  y2 = 0;
  y3 = 0;
  y4 = 0;

  reset(): void {
    this.s1 = this.s2 = this.s3 = this.s4 = 0;
    this.y1 = this.y2 = this.y3 = this.y4 = 0;
  }

  /** `g` = tan(π·fc/fs) (ya limitado), `k` 0–4,5. Devuelve la salida de la etapa `tap` (0–3). */
  process(x: number, g: number, k: number, tap: number): number {
    const t1 = tanhRatio(this.s1, STAGE_SAT);
    const t2 = tanhRatio(this.s2, STAGE_SAT);
    const t3 = tanhRatio(this.s3, STAGE_SAT);
    const t4 = tanhRatio(this.s4, STAGE_SAT);
    const tf = tanhRatio(this.s4, FB_SAT);
    // Entrada (con la realimentación) estimada para su propia saturación.
    const t0 = tanhRatio(x - k * tf * this.s4, STAGE_SAT);
    const a1 = (g * t0) / (1 + g * t1);
    const a2 = (g * t1) / (1 + g * t2);
    const a3 = (g * t2) / (1 + g * t3);
    const a4 = (g * t3) / (1 + g * t4);
    const b1 = this.s1 / (1 + g * t1);
    const b2 = this.s2 / (1 + g * t2);
    const b3 = this.s3 / (1 + g * t3);
    const b4 = this.s4 / (1 + g * t4);
    const A = a1 * a2 * a3 * a4;
    const B = a4 * (a3 * (a2 * b1 + b2) + b3) + b4;
    // Compensación de graves: el ladder pierde nivel con la resonancia.
    const xin = x * (1 + 0.5 * k);
    const y4 = (A * xin + B) / (1 + k * tf * A);
    const u = xin - k * tf * y4;
    const y1 = a1 * u + b1;
    const y2 = a2 * y1 + b2;
    const y3 = a3 * y2 + b3;
    const y4b = a4 * y3 + b4;
    this.s1 = 2 * y1 - this.s1;
    this.s2 = 2 * y2 - this.s2;
    this.s3 = 2 * y3 - this.s3;
    this.s4 = 2 * y4b - this.s4;
    // Límite de estabilidad: si algo se fue de rango, el filtro se reinicia.
    if (!Number.isFinite(this.s4) || Math.abs(this.s4) > 1e3) {
      this.reset();
      return 0;
    }
    this.y1 = y1;
    this.y2 = y2;
    this.y3 = y3;
    this.y4 = y4b;
    return tap === 0 ? y1 : tap === 1 ? y2 : tap === 2 ? y3 : y4b;
  }
}

/** Magnitud (dB) del ladder lineal para el display: `tap` 0–3, `k` 0–4,4. */
export function ladderDb(f: number, fc: number, k: number, tap: number): number {
  // G(jw) = 1/(1 + jw/wc); H = G^(tap+1)/(1 + k·G^4), con la misma compensación.
  const w = f / fc;
  const re = 1;
  const im = w;
  // 1/G = 1 + jw → G = (1 − jw)/(1 + w²)
  const den = 1 + w * w;
  const gRe = re / den;
  const gIm = -im / den;
  const pow = (n: number): [number, number] => {
    let r = 1;
    let i = 0;
    for (let j = 0; j < n; j++) {
      const nr = r * gRe - i * gIm;
      i = r * gIm + i * gRe;
      r = nr;
    }
    return [r, i];
  };
  const [g4r, g4i] = pow(4);
  const [nr, ni] = pow(tap + 1);
  const dr = 1 + k * g4r;
  const di = k * g4i;
  const mag = Math.hypot(nr, ni) / Math.hypot(dr, di);
  return 20 * Math.log10(Math.max(1e-9, mag * (1 + 0.5 * k)));
}

// ── Envolvente con delay y loop ──────────────────────────────────────────────

const IDLE = 0;
const DELAY = 1;
const ATTACK = 2;
const DECAY = 3;
const SUSTAIN = 4;
const RELEASE = 5;
const LN100 = Math.log(100);
const LN1000 = Math.log(1000);
/** Mínimo por etapa (punto de falla 42): un loop nunca dura cero. */
export const MIN_STAGE_S = 0.001;

/**
 * Delay → attack → decay → sustain → release, con `loop`: mientras la nota está apretada
 * repite delay → attack → decay (un LFO con forma). Corre por muestra, sin timers.
 */
export class LoopEnvelope {
  value = 0;
  stage = IDLE;
  private delayLeft = 0;
  private delaySamples = 0;
  private attackCoef = 0;
  private decayCoef = 0;
  private decaySamples = 1;
  private decayCount = 0;
  private releaseCoef = 0;
  private sustain = 1;
  private loop = false;
  private gateOn = false;

  /** Tiempos en segundos; sustain 0–1. */
  set(
    delay: number,
    attack: number,
    decay: number,
    sustain: number,
    release: number,
    loop: boolean,
    sr: number,
  ): void {
    this.delaySamples = delay > 0.00105 ? Math.round(delay * sr) : 0;
    // Ataque analógico: va hacia 1,3 y corta en 1 en el tiempo pedido.
    const tau = Math.max(MIN_STAGE_S, attack) / 1.466;
    this.attackCoef = 1 - Math.exp(-1 / (tau * sr));
    this.decaySamples = Math.max(1, Math.round(Math.max(MIN_STAGE_S, decay) * sr));
    this.decayCoef = Math.exp(-LN100 / this.decaySamples);
    this.releaseCoef = Math.exp(-LN1000 / Math.max(1, Math.max(MIN_STAGE_S, release) * sr));
    this.sustain = Math.min(1, Math.max(0, sustain));
    this.loop = loop;
  }

  get active(): boolean {
    return this.stage !== IDLE;
  }

  /** Nota nueva: arranca desde el valor actual (sin salto). */
  gate(): void {
    this.gateOn = true;
    this.start();
  }

  release(): void {
    this.gateOn = false;
    if (this.stage !== IDLE) this.stage = RELEASE;
  }

  kill(): void {
    this.gateOn = false;
    this.stage = IDLE;
    this.value = 0;
  }

  private start(): void {
    if (this.delaySamples > 0) {
      this.stage = DELAY;
      this.delayLeft = this.delaySamples;
    } else this.stage = ATTACK;
  }

  next(): number {
    switch (this.stage) {
      case DELAY:
        if (--this.delayLeft <= 0) this.stage = ATTACK;
        break;
      case ATTACK:
        this.value += (1.3 - this.value) * this.attackCoef;
        if (this.value >= 1) {
          this.value = 1;
          this.stage = DECAY;
          this.decayCount = 0;
        }
        break;
      case DECAY:
        this.value = this.sustain + (this.value - this.sustain) * this.decayCoef;
        if (++this.decayCount >= this.decaySamples) {
          if (this.loop && this.gateOn) this.start();
          else this.stage = SUSTAIN;
        }
        break;
      case SUSTAIN:
        this.value = this.sustain;
        break;
      case RELEASE:
        this.value *= this.releaseCoef;
        if (this.value < 1e-5) {
          this.value = 0;
          this.stage = IDLE;
        }
        break;
    }
    return this.value;
  }
}

// ── Saturación con antialiasing ──────────────────────────────────────────────

/** ln(cosh(x)) sin desbordes: la antiderivada de tanh. */
function logCosh(x: number): number {
  const a = Math.abs(x);
  return a + Math.log1p(Math.exp(-2 * a)) - Math.LN2;
}

/**
 * tanh con antialiasing de primer orden (ADAA): en vez de tanh(x) usa la pendiente media
 * de su antiderivada entre la muestra anterior y esta. Los armónicos que agrega la
 * saturación se doblan mucho menos (punto de falla 38).
 */
export class AdaaTanh {
  private x1 = 0;
  private f1 = 0;

  reset(): void {
    this.x1 = 0;
    this.f1 = 0;
  }

  process(x: number): number {
    const f = logCosh(x);
    const d = x - this.x1;
    const y = Math.abs(d) > 1e-5 ? (f - this.f1) / d : Math.tanh((x + this.x1) / 2);
    this.x1 = x;
    this.f1 = f;
    return y;
  }
}

// ── LFO y DC ─────────────────────────────────────────────────────────────────

/** LFO de LADDER: tri, square, saw, ramp o s&h (−1 a 1); `reset` en fase 0 con cada nota. */
export class LadderLfo {
  phase = 0;
  private held = 0;
  private seed: number;

  constructor(seed = 12345) {
    this.seed = seed;
  }

  reset(): void {
    this.phase = 0;
  }

  next(wave: number, hz: number, sr: number): number {
    const prev = this.phase;
    this.phase += hz / sr;
    if (this.phase >= 1) this.phase -= Math.floor(this.phase);
    const p = this.phase;
    switch (wave) {
      case 1:
        return p < 0.5 ? 1 : -1;
      case 2:
        return 2 * p - 1;
      case 3:
        return 1 - 2 * p;
      case 4:
        if (p < prev) {
          this.seed = (this.seed * 1103515245 + 12345) >>> 0;
          this.held = (this.seed / 4294967296) * 2 - 1;
        }
        return this.held;
      default:
        return 1 - 4 * Math.abs(p - 0.5);
    }
  }
}

/** Pasaaltos de un polo (~10 Hz): saca la continua del lazo de feedback y de la salida. */
export class DcBlocker {
  private x1 = 0;
  private y1 = 0;
  private r = 0.999;

  set(hz: number, sr: number): void {
    this.r = Math.exp((-2 * Math.PI * hz) / sr);
  }

  reset(): void {
    this.x1 = this.y1 = 0;
  }

  process(x: number): number {
    const y = x - this.x1 + this.r * this.y1;
    this.x1 = x;
    this.y1 = y;
    return y;
  }
}
