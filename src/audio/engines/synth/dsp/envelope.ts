/** ADSR por muestra: ataque lineal, decay y release exponenciales (−60 dB en el tiempo pedido). */
const IDLE = 0;
const ATTACK = 1;
const DECAY = 2;
const SUSTAIN = 3;
const RELEASE = 4;

const LN1000 = Math.log(1000);

export class Adsr {
  value = 0;
  private stage = IDLE;
  private attackStep = 1;
  private decayCoef = 0;
  private releaseCoef = 0;
  private sustain = 1;

  /** Tiempos en segundos; sustain 0–1. */
  set(attack: number, decay: number, sustain: number, release: number, sampleRate: number): void {
    this.attackStep = 1 / Math.max(1, Math.max(0.0005, attack) * sampleRate);
    this.decayCoef = Math.exp(-LN1000 / Math.max(1, decay * sampleRate));
    this.releaseCoef = Math.exp(-LN1000 / Math.max(1, release * sampleRate));
    this.sustain = sustain;
  }

  get active(): boolean {
    return this.stage !== IDLE;
  }

  get releasing(): boolean {
    return this.stage === RELEASE;
  }

  /** Dispara desde el valor actual (sin salto). */
  gate(): void {
    this.stage = ATTACK;
  }

  release(): void {
    if (this.stage !== IDLE) this.stage = RELEASE;
  }

  kill(): void {
    this.stage = IDLE;
    this.value = 0;
  }

  next(): number {
    switch (this.stage) {
      case ATTACK:
        this.value += this.attackStep;
        if (this.value >= 1) {
          this.value = 1;
          this.stage = DECAY;
        }
        break;
      case DECAY:
        this.value = this.sustain + (this.value - this.sustain) * this.decayCoef;
        if (Math.abs(this.value - this.sustain) < 1e-5) {
          this.value = this.sustain;
          this.stage = SUSTAIN;
        }
        break;
      case SUSTAIN:
        this.value = this.sustain;
        if (this.sustain <= 0) this.stage = IDLE;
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
