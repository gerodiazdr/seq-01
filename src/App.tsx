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

export function App() {
  const [booted, setBooted] = useState(false);
  const onBooted = useCallback(() => setBooted(true), []);
  if (!booted) return <BootScreen onBooted={onBooted} />;
  return (
    <Device
      top={<TopBar />}
      groups={<GroupsSection />}
      display={<DisplaySection />}
      encoders={<EncoderSection />}
      browser={<BrowserSection />}
      pads={<PadsSection />}
      sequencer={<SequencerSection />}
    />
  );
}
