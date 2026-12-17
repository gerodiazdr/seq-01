# HANDOFF

Documento para retomar el trabajo en una sesión nueva sin contexto. Se actualiza al cierre de cada fase.

- **Spec:** el prompt original de SEQ-O1 (fases en su sección 11, puntos de falla en la 12).
- **Diseño:** `docs/design/` (copia del canvas "Pantallas de SEQ-01"; ver su README).
- **Decisiones:** `docs/DECISIONS.md` · **Teclado:** `docs/KEYMAP.md`.
- **Modo de trabajo:** el usuario pidió seguir de fase en fase sin frenar hasta que todo funcione. Solo se pide confirmación para acciones hacia afuera (crear el repo en GitHub, deploy en Dokploy).

## Estado

| Fase                                  | Estado        |
| ------------------------------------- | ------------- |
| 0 · Scaffold y sistema de diseño      | ✅ 2026-12-17 |
| 1 · Núcleo de audio y transporte      | ✅ 2026-12-17 |
| 2 · Drums, pads y modo PAD            | ✅ 2026-12-17 |
| 3 · Secuenciador                      | en curso      |
| 4 · FM4 y modo KEYS                   | pendiente     |
| 5 · SUBTRACT, SAMPLER y piano roll    | pendiente     |
| 6 · Efectos                           | pendiente     |
| 7 · Editor de atajos                  | pendiente     |
| 8 · Escenas, song, proyectos y export | pendiente     |
| 9 · Pulido y deploy                   | pendiente     |

## Cómo correrlo

Requiere Node ≥ 22 (desarrollado con Node 26 y npm 11) y Chrome instalado para los tests de audio.

```bash
npm install
npm run dev          # http://localhost:5173
npm run check        # typecheck + lint + prettier --check + tests unitarios y de navegador
npm run test:unit    # solo Node
npm run test:browser # solo render offline en Chrome (PW_CHANNEL=chromium para el de Playwright)
npm run build && npm run preview
```

Todavía no hay remote de GitHub: el repo es local (`~/dev/SEQ-01`). En desarrollo, `window.__seq` expone el runtime de audio.

## Arquitectura

```
src/
  audio/
    engine.ts            createEngine(ctx): master → limiter → destino, entrada de click, medidores (también offline)
    runtime.ts           el único AudioContext en vivo; cablea stores ↔ transporte, mixer, player, metrónomo
    mixer.ts             canal por sonido (level, pan, mute/solo) → bus por grupo → engine.input
    player.ts            trigger(grupo, sonido, tiempo, velocity, semis): arma la voz y aplica choke/retrigger
    voices.ts            VoiceManager: choke groups, retrigger mono, cancelar lo futuro
    engines/drums/       23 modelos (models/*), voice.ts (VoiceBuilder, envolventes sin clicks, choke),
                         graph.ts (gráficas como datos), levels.ts (normalización a −6 dBFS), buffers, shapers
    scheduler/           timing (PPQ 96, TempoMap, swing), transport (lookahead), worker clock, cola visual
    params.ts            ParamSpec, normalización, formato, paginado
    testing/render.ts    helpers de render offline para los tests *.browser.test.ts
  state/
    projectModel.ts      tipos del proyecto (spec §3), fábricas, computeGates (mute/solo)
    project.ts           store del proyecto (Zustand + Immer) y acciones
    soundParams.ts       parámetros editables de un sonido (engine + canal) → encoders
    selection.ts         grupo/sonido seleccionados
    transport.ts, ui.ts  transporte (playing, BPM, swing, metrónomo) y UI (modo, selección, VEL, holds)
  presets/               kits BOOM / PUNCH / EXTRAS y proyecto de fábrica
  input/                 keymap (datos), registro de acciones, KeyboardController (keyup, holds, blur),
                         acciones de transporte, UI, encoders y pads
  ui/                    componentes, vistas, loop visual, playhead, flash de pads, performance.ts (hitPad/pressPad)
```

Flujo de un golpe en vivo: tecla o click → `pressPad` → `player.trigger(…, ctx.currentTime)` + `flashPad`. Flujo del tiempo: ver `transport.ts` (ventanas contiguas) y `visualLoop.ts` (cola visual por tiempo audible).

## Problemas conocidos y notas

- REC y los slots de pattern/escena todavía son visuales (Fase 3 en curso).
- La pestaña en segundo plano solo se puede verificar a mano (Playwright no oculta la página).
- El limiter (`DynamicsCompressor`) suma ~+0,6 dB y ~6 ms de retardo (D-032).
- Los sonidos se calibraron con mediciones (picos, frecuencias, largos); el carácter final se ajusta a oído.

## QA manual de la Fase 2

1. Entrar (cualquier tecla). Grupo B (PUNCH) seleccionado. Tocar pads con el mouse y con `1–4 / Q–R / A–F / Z–V`: suenan sin clicks; el pad se ilumina con el color del grupo.
2. `[` / `]` cambian de grupo (A BOOM, E EXTRAS). Recorrer los 16 sonidos de BOOM y PUNCH y los 12 de EXTRAS.
3. Choke: en BOOM, `S` (open hat) y enseguida `A` (closed hat): el abierto se corta.
4. `Shift` + tecla selecciona sin sonar. `↑` / `↓` cambian de sonido; `←` / `→` de página (MAIN / MIX).
5. Encoders: drag o `5` + `9` / `0` (Shift = fino). El sonido cambia en el próximo golpe; el display muestra la gráfica y el valor en grande. Level y pan cambian en vivo.
6. `M` mantenida + tecla = mute; `B` mantenida + tecla = solo. Los pads muestran M/S. Botones M/S del panel de grupos y de las filas.
7. Browser: doble click en un kit lo carga en el grupo; en SONIDOS, doble click carga el modelo en el pad seleccionado.
8. Cambiar de pestaña con `M` apretada: al volver no queda trabada. Nada queda sonando.
9. VEL (barra superior) cambia la fuerza de los golpes.

## Próximo paso

Fase 3 (secuenciador): eventos y patterns en el store con undo/redo (patches de Immer), vista GRID interactiva, modo STEP, propiedades de paso, cambio de pattern cuantizado, grabación en vivo con count-in, note repeat (N), borrado en vivo (Backspace), autosave en IndexedDB y proyecto demo.
