import { soundParamPages } from '../state/soundParams';
import { currentSelection } from '../state/selection';
import { INPUT_MODES, SEQ_VIEWS, useUi } from '../state/ui';
import { cycleFxScope, stepFxPage, toggleFxLayer } from '../state/fxTarget';
import { toggleResamplePanel } from '../state/resampleActions';
import { startMainAssign } from '../state/mainActions';
import type { ActionDef } from './actions';

const ui = () => useUi.getState();

function rotateMode(dir: 1 | -1) {
  const i = INPUT_MODES.indexOf(ui().mode);
  ui().setMode(INPUT_MODES[(i + dir + INPUT_MODES.length) % INPUT_MODES.length]!);
}

function movePage(dir: 1 | -1) {
  if (stepFxPage(dir)) return;
  const count = soundParamPages(currentSelection().sound).length;
  if (count === 0) return;
  const next = Math.min(count - 1, Math.max(0, ui().paramPage + dir));
  ui().setParamPage(next);
}

/** `Mod+E`: salta a la vista PANEL y vuelve a la que estaba. */
function togglePanelView() {
  if (ui().seqView === 'panel') ui().setSeqView(ui().viewBeforePanel);
  else {
    ui().setViewBeforePanel(ui().seqView);
    ui().setSeqView('panel');
  }
}

/** Navegación global: modo, selección, páginas y Esc. */
export function uiActions(): ActionDef[] {
  return [
    { id: 'mode.next', label: 'Modo siguiente', run: () => rotateMode(1) },
    { id: 'mode.prev', label: 'Modo anterior', run: () => rotateMode(-1) },
    {
      id: 'ui.escape',
      label: 'Volver a PAD y deseleccionar',
      run: () => {
        ui().setMode('pad');
        ui().armEncoder(null);
        ui().setHold(null);
        ui().selectStep(null);
        ui().setFxTarget(null);
        ui().setVelocityPads(false);
        ui().setGenerate(null);
        ui().setKeysPage(false);
        ui().setMainAssign(null);
      },
    },
    {
      id: 'sound.prev',
      label: 'Sonido anterior',
      repeat: true,
      run: () => ui().selectSound(ui().soundIndex - 1),
    },
    {
      id: 'sound.next',
      label: 'Sonido siguiente',
      repeat: true,
      run: () => ui().selectSound(ui().soundIndex + 1),
    },
    { id: 'fx.layer', label: 'Encoders: capa SONIDO ↔ FX', run: toggleFxLayer },
    {
      id: 'main.assign',
      label: 'Fijar el encoder armado en la MAIN propia',
      run: startMainAssign,
    },
    {
      id: 'view.panel',
      label: 'Vista PANEL ↔ vista anterior',
      run: togglePanelView,
    },
    {
      id: 'view.next',
      label: 'Vista: GRID → PIANO ROLL → SONG → MIX → PANEL',
      run: () =>
        ui().setSeqView(SEQ_VIEWS[(SEQ_VIEWS.indexOf(ui().seqView) + 1) % SEQ_VIEWS.length]!),
    },
    { id: 'fx.scope', label: 'Alcance de la capa FX', run: cycleFxScope },
    { id: 'page.prev', label: 'Página anterior', run: () => movePage(-1) },
    { id: 'page.next', label: 'Página siguiente', run: () => movePage(1) },
    { id: 'group.prev', label: 'Grupo anterior', run: () => ui().selectGroup(ui().groupIndex - 1) },
    {
      id: 'help.keymap',
      label: 'Mapa de teclado',
      run: () => ui().setModal(ui().modal === 'keymap' ? null : 'keymap'),
    },
    { id: 'settings.open', label: 'Ajustes y atajos', run: () => ui().setModal('settings') },
    { id: 'export.open', label: 'Exportar WAV', run: () => ui().setModal('export') },
    { id: 'resample.open', label: 'Panel de resampleo', run: toggleResamplePanel },
    { id: 'projects.open', label: 'Proyectos', run: () => ui().setModal('projects') },
    {
      id: 'group.next',
      label: 'Grupo siguiente',
      run: () => ui().selectGroup(ui().groupIndex + 1),
    },
  ];
}
