import { Device } from './ui/views/Device';
import { BrowserSection } from './ui/views/BrowserSection';
import { DisplaySection } from './ui/views/DisplaySection';
import { GroupsSection } from './ui/views/GroupsSection';
import { EncoderSection } from './ui/views/EncoderSection';
import { PadsSection } from './ui/views/PadsSection';
import { SequencerSection } from './ui/views/SequencerSection';
import { TopBar } from './ui/views/TopBar';

export function App() {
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
