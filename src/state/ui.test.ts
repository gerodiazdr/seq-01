import { beforeEach, describe, expect, it } from 'vitest';
import { useUi } from './ui';

describe('store de UI', () => {
  beforeEach(() => useUi.setState({ groupIndex: 0, soundIndex: 0, paramPage: 2 }));

  it('recorta los índices de grupo y sonido', () => {
    useUi.getState().selectGroup(12);
    expect(useUi.getState().groupIndex).toBe(7);
    useUi.getState().selectSound(-3);
    expect(useUi.getState().soundIndex).toBe(0);
  });

  it('cambiar de sonido vuelve a la primera página de parámetros', () => {
    useUi.getState().selectSound(4);
    expect(useUi.getState().paramPage).toBe(0);
  });

  it('touchParam sella el momento', () => {
    useUi.getState().touchParam({ label: 'tune', text: '55 Hz', encoder: 0, n: 0.4 });
    expect(useUi.getState().touched?.at).toBeGreaterThan(0);
  });
});
