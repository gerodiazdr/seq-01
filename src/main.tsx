import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter/wght.css';
import '@fontsource-variable/jetbrains-mono/wght.css';
import './ui/tokens.css';
import './ui/global.css';
import { App } from './App';
import { PRODUCT_NAME } from './brand';
import { importLegacyData } from './persistence/legacy';
import { loadLastProject, saveNow, startAutosave } from './persistence/projects';
import { loadKeyboardLayout } from './input/layout';
import { refreshUserPresets } from './persistence/userPresets';
import { useProject } from './state/project';
import { useTransport } from './state/transport';
import { useUi } from './state/ui';

document.title = PRODUCT_NAME;

// Acceso a los stores desde la consola en desarrollo.
if (import.meta.env.DEV)
  Object.assign(window, { __stores: { ui: useUi, project: useProject, transport: useTransport } });

// Un archivo soltado fuera de un pad no tiene que abrirse en la pestaña.
const stopFileDrop = (e: DragEvent) => {
  if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) e.preventDefault();
};
window.addEventListener('dragover', stopFileDrop);
window.addEventListener('drop', stopFileDrop);

const root = document.getElementById('root');
if (!root) throw new Error('No se encontró #root');

// Abre el último proyecto guardado (o el demo) antes de mostrar nada.
void importLegacyData()
  .then(() => loadLastProject())
  .then((project) => {
    if (project) useProject.getState().replace(project);
    // La primera vez el demo se guarda enseguida: así aparece en la lista de proyectos.
    else void saveNow();
    startAutosave();
    void loadKeyboardLayout();
    void refreshUserPresets();
    createRoot(root).render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
  });
