import { nudgeBpm, tapTempo } from '../state/project';
import { restart, togglePlay, toggleRec } from '../state/recording';
import { useTransport } from '../state/transport';
import type { ActionDef } from './actions';

const t = () => useTransport.getState();

/** Acciones de transporte y tempo (Fase 1). El resto del keymap se conecta en la Fase 2. */
export function transportActions(): ActionDef[] {
  return [
    { id: 'transport.toggle', label: 'Play / Stop', run: togglePlay },
    { id: 'transport.restart', label: 'Volver al compás 1 y reproducir', run: restart },
    { id: 'transport.rec', label: 'REC on/off', run: toggleRec },
    { id: 'transport.metronome', label: 'Metrónomo on/off', run: () => t().toggleMetronome() },
    { id: 'bpm.dec', label: 'BPM −1', repeat: true, run: () => nudgeBpm(-1) },
    { id: 'bpm.inc', label: 'BPM +1', repeat: true, run: () => nudgeBpm(1) },
    { id: 'bpm.dec10', label: 'BPM −10', repeat: true, run: () => nudgeBpm(-10) },
    { id: 'bpm.inc10', label: 'BPM +10', repeat: true, run: () => nudgeBpm(10) },
    { id: 'bpm.tap', label: 'Tap tempo', run: tapTempo },
  ];
}
