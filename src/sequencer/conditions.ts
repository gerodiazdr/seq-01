/**
 * Condiciones de paso (spec §3, §7): se evalúan con el contador de vueltas de la fila
 * del sonido (0 = la primera desde play), así el resultado es determinístico y el export
 * suena igual que en vivo (con fill apagado).
 */
import { CONDITIONS, type Condition } from '../state/projectModel';

export function passesCondition(cond: Condition, loop: number, fill: boolean): boolean {
  switch (cond) {
    case 'always':
      return true;
    case 'fill':
      return fill;
    case 'notFill':
      return !fill;
    case 'first':
      return loop === 0;
    case 'notFirst':
      return loop > 0;
    default: {
      // 'A:B': suena en la vuelta A de cada B.
      const [a, b] = cond.split(':').map(Number) as [number, number];
      return ((loop % b) + b) % b === a - 1;
    }
  }
}

/** Etiqueta corta para el encoder y la grilla. */
export const CONDITION_LABEL: Record<Condition, string> = {
  always: 'siempre',
  fill: 'fill',
  notFill: 'no fill',
  first: '1ª',
  notFirst: 'no 1ª',
  '1:2': '1:2',
  '2:2': '2:2',
  '1:3': '1:3',
  '2:3': '2:3',
  '3:3': '3:3',
  '1:4': '1:4',
  '2:4': '2:4',
  '3:4': '3:4',
  '4:4': '4:4',
};

export const CONDITION_OPTIONS: readonly string[] = CONDITIONS.map((c) => CONDITION_LABEL[c]);
