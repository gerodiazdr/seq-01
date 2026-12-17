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
| 5 · SUBTRACT, SAMPLER y piano roll    | ✅ 2026-12-18 |
| 6 · Efectos                           | en curso      |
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

## QA manual de la Fase 5

1. Escena electro: suena el acid bass (grupo D, pad 1) con slides y accents. Escuchar que suene a acid: el filtro abre en los acentos y las notas ligadas glidean.
2. Grupo D: los 8 presets de SUBTRACT (acid bass, acid square, reese, square lead, soft pad, chord stab, sub, pluck bass) desde los pads y en KEYS. El display muestra la curva del filtro moviéndose con la envolvente.
3. Arrastrar un WAV o MP3 sobre un pad (por ejemplo del grupo F): queda como sampler, se toca en PAD y cromático en KEYS (root C3). Recargar: sigue ahí.
4. Encoders del sampler: start, end, tune, fine, reverse, mode (one-shot / gate / loop), cutoff, reso y la página ENV. El display muestra la forma de onda con la región.
5. Arrastrar un archivo que no sea audio: aviso "No se pudo leer…".
6. PIANO ROLL (con un sonido de FM4, SUBTRACT o sampler): click para dibujar (arrastrar alarga), arrastrar para mover, el borde derecho estira, doble click borra, el carril VEL se arrastra; la rueda cambia el rango de notas. `Mod+Z` deshace.

## Próximo paso

Fase 6 (efectos): inserts (3 por sonido, 3 por grupo, 3 en el master antes del limiter) y sends globales A = reverb y B = delay con nivel por sonido. Efectos: filter, drive (WaveShaper 4x), crusher (worklet), delay (tempo, ping-pong, filtro en el feedback), reverb (IR generada con debounce y crossfade), chorus, EQ3, comp. Cada efecto con su schema y su gráfica en el display.
