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
| 4 · FM4 y modo KEYS                   | en curso      |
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

- La pestaña en segundo plano solo se puede verificar a mano (Playwright no oculta la página).
- El limiter (`DynamicsCompressor`) suma ~+0,6 dB y ~6 ms de retardo (D-032).
- Los sonidos se calibraron con mediciones (picos, frecuencias, largos); el carácter final se ajusta a oído.

## QA manual de la Fase 3

1. Recargar con IndexedDB limpio: abre el demo (124 BPM). `Space`: suena el house de PUNCH (hats con probabilidad y un ratchet al final del compás 2).
2. Escenas: click en `electro` o `break` (o `Shift+.`): el cambio entra al final del compás. `,` / `.` cambian el pattern del grupo (el slot pedido se marca con borde naranja).
3. GRID: click prende o apaga un paso; drag vertical sobre un paso cambia la velocity; `Shift`+click selecciona el paso y los encoders pasan a la página PASO (velocity, probability, ratchet, nudge, note, length).
4. STEP (`Tab` dos veces): las teclas 1–4 / Q–R / A–F / Z–V prenden los 16 pasos del sonido seleccionado; `Shift` + tecla selecciona; `Shift + ← / →` cambian de compás; `⌫` borra los pasos del sonido.
5. Grabar: parado, `Enter` → count-in de un compás (el display cuenta 1–4) y graba; tocar pads; `Enter` corta. `Mod+Z` deshace la toma entera y `Mod+Shift+Z` la rehace. Lo grabado cae en la grilla, cuantizado a 1/16.
6. Note repeat: mantener `N` + un pad (también con el transporte parado). `Shift+N` cambia el rate (se ve en el panel de pads).
7. `⌫` mantenida + pad borra los eventos de ese sonido. `Mod+D` duplica el pattern; `Mod+C` / `Mod+V` copian y pegan (en STEP con un paso seleccionado, el paso); `Shift+⌫` limpia el pattern.
8. Largo del pattern (click en "1 compás"), grilla (click en "grilla 1/16") y renombrar (doble click en un slot).
9. Recargar la página: está todo como lo dejaste (la barra superior dice "guardado").

## Próximo paso

Fase 4 (FM4 y modo KEYS): worklet de FM4 (PM, 11 algoritmos, wavetables, feedback, SVF, LFO, pitch env, glide, 8 voces), presets en el grupo C, display del algoritmo y modo KEYS (octava, velocity, acordes, noteOn/noteOff, grabación con duración real). Probar `build && preview` apenas exista el worklet.
