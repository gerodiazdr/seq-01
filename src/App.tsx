import { Panel } from './ui/components/Panel';
import { Device } from './ui/views/Device';
import { EncoderSection } from './ui/views/EncoderSection';

export function App() {
  return (
    <Device
      top={<Panel />}
      groups={<Panel title="Grupos" />}
      display={<div style={{ height: 198, background: 'var(--c-display)', borderRadius: 4 }} />}
      encoders={<EncoderSection />}
      browser={<Panel title="Browser" />}
      pads={<Panel title="Pads" />}
      sequencer={<Panel title="Secuenciador" />}
    />
  );
}
