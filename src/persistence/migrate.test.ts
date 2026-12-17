import { describe, expect, it } from 'vitest';
import { createDemoProject } from '../presets/demo';
import { PROJECT_SCHEMA_VERSION } from '../state/projectModel';
import { migrateProject, ProjectFormatError } from './migrate';

describe('migraciones', () => {
  it('un proyecto actual pasa igual (vía JSON)', () => {
    const p = createDemoProject();
    const back = migrateProject(JSON.parse(JSON.stringify(p)));
    expect(back).toEqual(p);
  });

  it('completa campos que falten', () => {
    const p = JSON.parse(JSON.stringify(createDemoProject()));
    delete p.currentPatterns;
    delete p.scenes;
    p.groups[0].patterns.length = 3;
    const back = migrateProject(p);
    expect(back.currentPatterns).toHaveLength(8);
    expect(back.scenes).toEqual([]);
    expect(back.groups[0]!.patterns).toHaveLength(16);
  });

  it('rechaza un proyecto de una versión más nueva o algo que no es un proyecto', () => {
    expect(() => migrateProject({ schemaVersion: PROJECT_SCHEMA_VERSION + 1, groups: [] })).toThrow(
      ProjectFormatError,
    );
    expect(() => migrateProject('hola')).toThrow(ProjectFormatError);
    expect(() => migrateProject({ schemaVersion: 1 })).toThrow(ProjectFormatError);
  });
});
