# Referencia de diseño

Copia de los artboards del canvas **"Pantallas de SEQ-01"** (claude.ai/artifact/TFizUfU7SPgHdPj4fG6P87), tomada el 2026-12-17. Es la fuente de verdad visual: medidas, colores y tipografía salen de los `style="…"` inline de cada archivo.

No son páginas ejecutables (dependen del runtime del canvas). Se leen como especificación:

- el markup trae medidas exactas en px sobre el lienzo de 1440×900;
- el bloque `<script type="text/x-dc">` de cada archivo tiene los datos de ejemplo y la lógica de estados (colores de pad encendido, mute/solo, paso seleccionado, etc.).

| Archivo | Pantalla | Fase |
|---|---|---|
| `Boot.dc.html` | 00 · Arranque ("apretá cualquier tecla") | 1 / 9 |
| `Main.dc.html` | 01 · PAD · grilla (layout general) | 0 |
| `Keys.dc.html` | 02 · KEYS · FM4 | 4 |
| `Step.dc.html` | 03 · STEP · propiedades del paso | 3 |
| `Rec.dc.html` | 04 · REC · count-in | 3 |
| `Roll.dc.html` | 05 · Piano roll · SUBTRACT | 5 |
| `Fx.dc.html` | 06 · FX · send y solo | 6 |
| `Sampler.dc.html` | 07 · Sampler · soltar un archivo | 5 |
| `Song.dc.html` | 08 · Escenas y song | 8 |
| `KeyMap.dc.html` | 09 · Mapa de teclado (`?`) | 7 |
| `Shortcuts.dc.html` | 10 · Ajustes · atajos | 7 |
| `Projects.dc.html` | 11 · Proyectos | 8 |
| `Export.dc.html` | 12 · Exportar WAV | 8 |
| `TopBar`, `Groups`, `Encoders`, `Browser`, `Pads`, `Seq` | Componentes base | 0 en adelante |

El canvas escribe el nombre como "SEQ-01" (con cero); la app usa **SEQ-O1** como pide el spec (ver `docs/DECISIONS.md`).
