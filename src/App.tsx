import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { BootScreen } from './ui/views/BootScreen';
import { BrowserSection } from './ui/views/BrowserSection';
import { Device } from './ui/views/Device';
import { DisplaySection } from './ui/views/DisplaySection';
import { EncoderSection } from './ui/views/EncoderSection';
import { GroupsSection } from './ui/views/GroupsSection';
import { PadsSection } from './ui/views/PadsSection';
import { SequencerSection } from './ui/views/SequencerSection';
import { TopBar } from './ui/views/TopBar';
import { useKeyboard } from './ui/useKeyboard';
import { useUi } from './state/ui';
import { checkSharedLink } from './state/shareActions';

// Las ventanas se cargan recién cuando se abren (el bundle inicial queda más chico).
const KeymapOverlay = lazy(() =>
  import('./ui/views/KeymapOverlay').then((m) => ({ default: m.KeymapOverlay })),
);
const SettingsDialog = lazy(() =>
  import('./ui/views/SettingsDialog').then((m) => ({ default: m.SettingsDialog })),
);
const ExportDialog = lazy(() =>
  import('./ui/views/ExportDialog').then((m) => ({ default: m.ExportDialog })),
);
const ProjectsDialog = lazy(() =>
  import('./ui/views/ProjectsDialog').then((m) => ({ default: m.ProjectsDialog })),
);
const ResampleDialog = lazy(() =>
  import('./ui/views/ResampleDialog').then((m) => ({ default: m.ResampleDialog })),
);
const ShareDialog = lazy(() =>
  import('./ui/views/ShareDialog').then((m) => ({ default: m.ShareDialog })),
);
const SavePresetDialog = lazy(() =>
  import('./ui/views/SavePresetDialog').then((m) => ({ default: m.SavePresetDialog })),
);
import { useVisualLoop } from './ui/visualLoop';

export function App() {
  const [booted, setBooted] = useState(false);
  const onBooted = useCallback(() => setBooted(true), []);
  return booted ? <MainScreen /> : <BootScreen onBooted={onBooted} />;
}

function MainScreen() {
  useKeyboard();
  useVisualLoop();
  // Un link `#p=…` (al entrar o pegado en la misma pestaña) abre la preview del proyecto.
  useEffect(() => {
    void checkSharedLink();
    const onHash = () => void checkSharedLink();
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  const modal = useUi((s) => s.modal);
  return (
    <Device
      top={<TopBar />}
      groups={<GroupsSection />}
      display={<DisplaySection />}
      encoders={<EncoderSection />}
      browser={<BrowserSection />}
      pads={<PadsSection />}
      sequencer={<SequencerSection />}
      overlay={<Modals />}
      inert={modal !== null}
    />
  );
}

function Modals() {
  const modal = useUi((s) => s.modal);
  if (!modal) return null;
  return (
    <Suspense fallback={null}>
      {modal === 'keymap' && <KeymapOverlay />}
      {modal === 'settings' && <SettingsDialog />}
      {modal === 'export' && <ExportDialog />}
      {modal === 'projects' && <ProjectsDialog />}
      {modal === 'resample' && <ResampleDialog />}
      {modal === 'share' && <ShareDialog />}
      {modal === 'savePreset' && <SavePresetDialog />}
    </Suspense>
  );
}
