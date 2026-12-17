import { beforeEach, describe, expect, it } from 'vitest';
import { createDefaultProject } from '../presets/defaultProject';
import { useProject } from '../state/project';
import { readParam, soundParams } from '../state/soundParams';
import { useUi } from '../state/ui';
import { encoderActions, nudgeArmedEncoder } from './encoderActions';
import { padActions } from './padActions';
import { uiActions } from './uiActions';

const run = (defs: { id: string; run: () => void }[], id: string) =>
  defs.find((d) => d.id === id)!.run();

describe('acciones de teclado', () => {
  beforeEach(() => {
    useProject.getState().replace(createDefaultProject());
    useUi.setState({
      mode: 'pad',
      groupIndex: 0,
      soundIndex: 0,
      paramPage: 0,
      armedEncoder: null,
      hold: null,
    });
  });

  it('Tab rota PAD → KEYS → STEP → PAD; Esc vuelve a PAD y desarma', () => {
    const a = uiActions();
    run(a, 'mode.next');
    expect(useUi.getState().mode).toBe('keys');
    run(a, 'mode.prev');
    run(a, 'mode.prev');
    expect(useUi.getState().mode).toBe('step');
    useUi.setState({ armedEncoder: 3 });
    run(a, 'ui.escape');
    expect(useUi.getState()).toMatchObject({ mode: 'pad', armedEncoder: null });
  });

  it('flechas y corchetes mueven la selección con tope', () => {
    const a = uiActions();
    run(a, 'sound.prev');
    expect(useUi.getState().soundIndex).toBe(0);
    run(a, 'sound.next');
    run(a, 'group.next');
    expect(useUi.getState()).toMatchObject({ soundIndex: 1, groupIndex: 1 });
    run(a, 'page.next');
    run(a, 'page.next');
    expect(useUi.getState().paramPage).toBe(1); // MAIN, MIX
  });

  it('9/0 mueven el encoder armado: un paso en discretos, 1 % en continuos', () => {
    run(encoderActions(), 'encoder.arm.3'); // pitch del kick boom (discreto, 16 st)
    nudgeArmedEncoder(1, false);
    const kick = () => useProject.getState().project.groups[0]!.sounds[0]!;
    const pitch = soundParams(kick()).find((p) => p.id === 'pitch')!;
    expect(readParam(kick(), pitch)).toBe(17);
    expect(useUi.getState().touched?.label).toBe('pitch');
  });

  it('con M mantenida, la tecla del pad cambia el mute en vez de disparar', () => {
    const a = padActions();
    const mute = a.find((d) => d.id === 'hold.mute')!;
    mute.run();
    run(a, 'pad.trigger.3');
    expect(useProject.getState().project.groups[0]!.sounds[2]!.mute).toBe(true);
    mute.release!();
    expect(useUi.getState().hold).toBeNull();
  });

  it('Shift + tecla selecciona sin disparar', () => {
    run(padActions(), 'pad.select.6');
    expect(useUi.getState().soundIndex).toBe(5);
  });
});
