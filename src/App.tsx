import { Panel } from './ui/components/Panel';
import { Device } from './ui/views/Device';
import { DisplaySection } from './ui/views/DisplaySection';
import { EncoderSection } from './ui/views/EncoderSection';
import { PadsSection } from './ui/views/PadsSection';
import { TopBar } from './ui/views/TopBar';

export function App() {
  return (
    <Device
      top={<TopBar />}
      groups={<Panel title="Grupos" />}
      display={<DisplaySection />}
      encoders={<EncoderSection />}
      browser={<Panel title="Browser" />}
      pads={<PadsSection />}
      sequencer={<Panel title="Secuenciador" />}
    />
  );
}
