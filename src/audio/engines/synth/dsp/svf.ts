/**
 * Filtro de estado variable TPT (Zavalishin/Simper): estable aunque se module el
 * cutoff muestra a muestra. LP24 = dos etapas en cascada.
 */
export const FILTER_TYPES = ['lp12', 'lp24', 'hp', 'bp'] as const;

export class Svf {
  private ic1 = 0;
  private ic2 = 0;
  private jc1 = 0;
  private jc2 = 0;
  private a1 = 0;
  private a2 = 0;
  private a3 = 0;
  private k = 2;

  /** `cutoff` en Hz, `reso` 0–1. */
  set(cutoff: number, reso: number, sampleRate: number): void {
    const fc = Math.min(sampleRate * 0.49, Math.max(10, cutoff));
    const g = Math.tan((Math.PI * fc) / sampleRate);
    this.k = 2 - 1.96 * Math.min(1, Math.max(0, reso));
    this.a1 = 1 / (1 + g * (g + this.k));
    this.a2 = g * this.a1;
    this.a3 = g * this.a2;
  }

  reset(): void {
    this.ic1 = this.ic2 = this.jc1 = this.jc2 = 0;
  }

  /** `type`: 0 lp12, 1 lp24, 2 hp, 3 bp. */
  process(x: number, type: number): number {
    const v3 = x - this.ic2;
    const v1 = this.a1 * this.ic1 + this.a2 * v3;
    const v2 = this.ic2 + this.a2 * this.ic1 + this.a3 * v3;
    this.ic1 = 2 * v1 - this.ic1;
    this.ic2 = 2 * v2 - this.ic2;
    if (type === 2) return x - this.k * v1 - v2;
    if (type === 3) return v1;
    if (type === 0) return v2;
    // Segunda etapa sin resonancia extra para el LP24.
    const w3 = v2 - this.jc2;
    const w1 = this.a1 * this.jc1 + this.a2 * w3;
    const w2 = this.jc2 + this.a2 * this.jc1 + this.a3 * w3;
    this.jc1 = 2 * w1 - this.jc1;
    this.jc2 = 2 * w2 - this.jc2;
    return w2;
  }
}
