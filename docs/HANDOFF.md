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
| 3 · Secuenciador                      | ✅ 2026-12-17 |
| 4 · FM4 y modo KEYS                   | ✅ 2026-12-18 |
| 5 · SUBTRACT, SAMPLER y piano roll    | en curso      |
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

- La pestaña en segundo plano solo se puede verificar a mano (Playwright no oculta la página).
- El limiter (`DynamicsCompressor`) suma ~+0,6 dB y ~6 ms de retardo (D-032).
- Los sonidos se calibraron con mediciones (picos, frecuencias, largos); el carácter final se ajusta a oído.

## QA manual de la Fase 4

1. `Space`: la escena house ahora tiene bajo FM (pad 4 del grupo C) y stabs de bell (pad 2).
2. Grupo C: los 16 presets de FM4 suenan desde los pads mientras se mantienen. Escuchar que sean musicales (e-piano, bell, glass, bajos, pluck, brass, marimba, metal perc, zap, organ, lead, pad).
3. `Tab` → KEYS: A–' tocan cromático (W, E, T, Y, U, O, P son las negras). Acordes en los presets polifónicos; `Z` / `X` octava, `C` / `V` velocity. Con un drum seleccionado, la tecla lo transpone.
4. Display: el diagrama del algoritmo (las cajas "respiran" con el nivel de cada operador), la envolvente del operador de la página (OSC A, OSC B…) y, en KEYS, el mini teclado con el acorde y las voces.
5. Encoders: recorrer las páginas OSC A … LFO; cambiar el algoritmo mientras suena no salta el volumen.
6. Tocar acordes rápido y soltar: no queda nada sonando. Cambiar de pestaña con teclas apretadas: se sueltan.
7. Grabar en KEYS (`Enter`): las notas quedan con su largo real; `Mod+Z` deshace la toma.
8. Browser → PRESETS: doble click carga un preset de FM4 en el pad seleccionado.
9. `npm run build && npm run preview`: FM4 suena igual (el worklet se empaqueta aparte).

## Próximo paso

Fase 5: worklet de SUBTRACT (2 osciladores polyBLEP con PWM, sub, ruido, LP24 con drive, accent, slide en mono, LFO) sobre el mismo núcleo de voces; presets en el grupo D y acid bass en la escena electro; SAMPLER (arrastrar un archivo a un pad, IndexedDB con hash, start/end/tune/reverse/modo/ADSR/filtro, cromático por `rootNote`); piano roll para los sonidos melódicos.
