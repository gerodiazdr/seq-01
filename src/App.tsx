import { useCallback, useState } from 'react';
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
import { KeymapOverlay } from './ui/views/KeymapOverlay';
import { SettingsDialog } from './ui/views/SettingsDialog';
import { ExportDialog } from './ui/views/ExportDialog';
import { ProjectsDialog } from './ui/views/ProjectsDialog';
import { useUi } from './state/ui';
import { useVisualLoop } from './ui/visualLoop';

export function App() {
  const [booted, setBooted] = useState(false);
  const onBooted = useCallback(() => setBooted(true), []);
  return booted ? <MainScreen /> : <BootScreen onBooted={onBooted} />;
}

function MainScreen() {
  useKeyboard();
  useVisualLoop();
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
  if (modal === 'keymap') return <KeymapOverlay />;
  if (modal === 'settings') return <SettingsDialog />;
  if (modal === 'export') return <ExportDialog />;
  if (modal === 'projects') return <ProjectsDialog />;
  return null;
}
