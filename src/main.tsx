import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter/wght.css';
import '@fontsource-variable/jetbrains-mono/wght.css';
import './ui/tokens.css';
import './ui/global.css';
import { App } from './App';
import { PRODUCT_NAME } from './brand';
import { loadLastProject, startAutosave } from './persistence/projects';
import { useProject } from './state/project';
import { useTransport } from './state/transport';
import { useUi } from './state/ui';

document.title = PRODUCT_NAME;

// Acceso a los stores desde la consola en desarrollo.
if (import.meta.env.DEV)
  Object.assign(window, { __stores: { ui: useUi, project: useProject, transport: useTransport } });

const root = document.getElementById('root');
if (!root) throw new Error('No se encontró #root');

// Abre el último proyecto guardado (o el demo) antes de mostrar nada.
void loadLastProject().then((project) => {
  if (project) useProject.getState().replace(project);
  startAutosave();
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
});
