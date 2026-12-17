/**
 * Schema versionado y migraciones desde el día 1 (punto de falla 24): un proyecto
 * viejo nunca se rompe. Cada migración lleva de la versión N a la N+1.
 */
import {
  createGroup,
  GROUP_COUNT,
  PATTERN_SLOTS,
  PROJECT_SCHEMA_VERSION,
  SOUNDS_PER_GROUP,
  createSound,
  defaultSend,
  type Project,
} from '../state/projectModel';

type Raw = Record<string, unknown> & { schemaVersion?: number };

/** `MIGRATIONS[n]` convierte un proyecto de la versión n a la n+1. */
export const MIGRATIONS: Record<number, (p: Raw) => Raw> = {};

export class ProjectFormatError extends Error {}

export function migrateProject(input: unknown): Project {
  if (!input || typeof input !== 'object') throw new ProjectFormatError('No es un proyecto');
  let p = structuredClone(input) as Raw;
  let v = typeof p.schemaVersion === 'number' ? p.schemaVersion : 1;
  if (v > PROJECT_SCHEMA_VERSION) {
    throw new ProjectFormatError('El proyecto es de una versión más nueva de la app');
  }
  while (v < PROJECT_SCHEMA_VERSION) {
    const step = MIGRATIONS[v];
    if (!step) throw new ProjectFormatError(`Falta la migración de la versión ${v}`);
    p = step(p);
    v++;
  }
  p.schemaVersion = PROJECT_SCHEMA_VERSION;
  return normalize(p);
}

/** Completa lo que falte para que la app nunca reciba un proyecto a medias. */
function normalize(raw: Raw): Project {
  const p = raw as unknown as Project;
  if (!Array.isArray(p.groups)) throw new ProjectFormatError('Faltan los grupos');
  p.name ||= 'sin título';
  p.bpm = typeof p.bpm === 'number' ? p.bpm : 120;
  p.swing = typeof p.swing === 'number' ? p.swing : 50;
  p.scenes ??= [];
  p.song ??= [];
  p.master ??= { level: 0, inserts: [], sendA: defaultSend('reverb'), sendB: defaultSend('delay') };
  if (p.master.sendA?.type !== 'reverb') p.master.sendA = defaultSend('reverb');
  if (p.master.sendB?.type !== 'delay') p.master.sendB = defaultSend('delay');
  p.master.inserts ??= [];
  p.master.ceiling ??= -1;
  for (let gi = 0; gi < GROUP_COUNT; gi++) {
    const g = (p.groups[gi] ??= createGroup(gi));
    g.sounds ??= [];
    while (g.sounds.length < SOUNDS_PER_GROUP) g.sounds.push(createSound());
    g.patterns ??= [];
    while (g.patterns.length < PATTERN_SLOTS) g.patterns.push(null);
    g.inserts ??= [];
  }
  p.groups.length = GROUP_COUNT;
  if (!Array.isArray(p.currentPatterns))
    p.currentPatterns = Array.from({ length: GROUP_COUNT }, () => null);
  while (p.currentPatterns.length < GROUP_COUNT) p.currentPatterns.push(null);
  return p;
}
