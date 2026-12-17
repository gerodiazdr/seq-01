import { describe, expect, it } from 'vitest';
import { createDemoProject } from '../presets/demo';
import { listProjects, loadLastProject, saveProject, usePersistence } from './projects';

describe('persistencia en IndexedDB', () => {
  it('guarda y vuelve a abrir el último proyecto igual', async () => {
    const p = createDemoProject();
    p.name = 'prueba';
    p.groups[1]!.patterns[0]!.events[0]!.velocity = 33;
    await saveProject(p);
    expect(usePersistence.getState().status).toBe('saved');
    const back = await loadLastProject();
    expect(back).toEqual(p);
    expect((await listProjects()).some((r) => r.id === p.id && r.name === 'prueba')).toBe(true);
  });
});
