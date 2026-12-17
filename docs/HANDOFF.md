# HANDOFF

Documento para retomar el trabajo en una sesión nueva sin contexto. Se actualiza al cierre de cada fase.

- **Spec:** el prompt original de SEQ-O1 (fases en su sección 11, puntos de falla en la 12).
- **Diseño:** `docs/design/` (copia del canvas "Pantallas de SEQ-01"; ver su README).
- **Decisiones:** `docs/DECISIONS.md` · **Teclado:** `docs/KEYMAP.md`.

## Estado

| Fase                                  | Estado                                                   |
| ------------------------------------- | -------------------------------------------------------- |
| 0 · Scaffold y sistema de diseño      | ✅ cerrada el 2026-12-17                                 |
| 1 · Núcleo de audio y transporte      | ✅ cerrada el 2026-12-17, esperando el OK para la Fase 2 |
| 2 · Drums, pads y modo PAD            | pendiente                                                |
| 3 · Secuenciador                      | pendiente                                                |
| 4 · FM4 y modo KEYS                   | pendiente                                                |
| 5 · SUBTRACT, SAMPLER y piano roll    | pendiente                                                |
| 6 · Efectos                           | pendiente                                                |
| 7 · Editor de atajos                  | pendiente                                                |
| 8 · Escenas, song, proyectos y export | pendiente                                                |
| 9 · Pulido y deploy                   | pendiente                                                |

## Cómo correrlo

Requiere Node ≥ 22 (desarrollado con Node 26 y npm 11).

```bash
npm install
npm run dev          # http://localhost:5173
npm run check        # typecheck + lint + prettier --check + tests (correrlo antes de cada commit)
npm run build        # tsc -b + build estático en dist/
npm run preview      # sirve dist/ (probar acá los worklets desde la Fase 4)
npm run test:watch
```

Todavía no hay remote de GitHub configurado: el repo es local (`~/dev/SEQ-01`).

En desarrollo, `window.__seq` expone el runtime de audio (contexto, motor, transporte, metrónomo, cola visual) para depurar desde la consola. Los avisos `[seq-o1] …` en la consola indican eventos programados tarde o saltos del reloj.

## Qué hay

```
src/
  brand.ts                    nombre visible (SEQ-O1), slug y extensión: una sola fuente
  App.tsx                     pantalla de arranque → dispositivo (teclado + loop visual)
  audio/
    params.ts                 schema de parámetros (ParamSpec), normalización lin/exp, formato, paginado de a 8
    engine.ts                 createEngine(ctx): master (input → level → limiter → destino), entrada de click, medidores
    metronome.ts              click en negras (acento en el 1), programado desde las ventanas del transporte
    runtime.ts                instancia en vivo: el único AudioContext, cableado con el store de transporte
    clock.ts                  tiempo audible (getOutputTimestamp / latencias) para sincronizar la UI
    meter.ts                  matemática del medidor de pico
    smoothing.ts              smoothSet(): cambios de AudioParam suavizados (~12 ms)
    scheduler/
      timing.ts               PPQ 96, TempoMap (ticks ↔ segundos con cambios de tempo), swing (D-017)
      transport.ts            Transport: lookahead, ventanas contiguas, tempo/swing en vivo, salto si se atrasa
      clock.ts, clock.worker.ts   reloj de 25 ms en un Web Worker
      visualQueue.ts          cola de eventos visuales {time, kind, ref}
  input/
    keymap.ts                 keymap por defecto completo, como datos (event.code)
    actions.ts                registro central actionId → handler
    match.ts, listener.ts     resolución de atajos (Mod, Alt, campos de texto, IME, repeat, preventDefault)
    transportActions.ts       acciones registradas hoy: transporte y tempo
    tapTempo.ts, keyLabels.ts, padLayout.ts
  state/
    ui.ts                     modo, grupo, sonido, página, encoder armado, último parámetro tocado
    transport.ts              playing, BPM, swing, metrónomo (+ schemas de BPM y swing)
  ui/
    tokens.css, palette.ts, color.ts, text.module.css, surfaces.module.css
    fit.ts, DeviceScaleContext.ts, padFlash.ts, playhead.ts, visualLoop.ts, useKeyboard.ts
    components/               Button, icons, Panel, Pad, DragReadout, useValueGesture, noMouseFocus,
                              Encoder/ (Encoder, EncoderBank, encoderMath), Display/ (Display, useCanvasLoop)
    views/                    DeviceFrame, Device, BootScreen, TopBar, MasterMeter, GroupsSection, DisplaySection,
                              displayDraw, EncoderSection, BrowserSection, PadsSection, SequencerSection,
                              sequencerLayout, placeholder.ts (datos de muestra)
  audio/{engines,fx}, sequencer, persistence, presets   vacías (.gitkeep)
```

### Cómo fluye el tiempo

1. La UI cambia el store `useTransport` (botones, lecturas arrastrables o atajos).
2. `runtime.ts` escucha el store: arranca o para el `Transport` y el reloj del worker y le pasa BPM y swing.
3. Cada 25 ms el worker llama a `transport.pump()`, que emite la ventana de ticks entre lo ya programado y `currentTime + lookahead`. Los listeners (metrónomo y cola visual) programan con `w.timeOf(tick)`, que ya trae el swing aplicado.
4. Un único rAF (`ui/visualLoop.ts`) consume la cola cuando el tiempo audible alcanza cada evento: mueve el playhead (`ui/playhead.ts`) y alimenta el medidor. El display dibuja el osciloscopio en su propio loop, que solo corre si está visible.

Puntos de enganche para las próximas fases:

- **Sonidos programados:** sumar un `TransportListener` (como el metrónomo) que programe con `start(w.timeOf(tick))`. Lo que se programa a futuro hay que cancelarlo en `onStop`.
- **Flash de pads:** empujar a la cola visual un evento nuevo (por ejemplo `kind: 'pad'`) y llamar a `flashPad()` desde `visualLoop.ts`. Los golpes en vivo suenan en `ctx.currentTime`, sin scheduler.
- **Grafo:** los buses de grupo van a `engine.input`. El motor se crea con `createEngine(ctx)`, que también anda sobre un `OfflineAudioContext` (verificado).
- **Teclado:** registrar más acciones con `registerActions()`; el keymap ya tiene todos los bindings. Faltan las teclas mantenidas (keyup, liberar todo en `blur`/`visibilitychange` y al soltar Meta).
- **Grabación (Fase 3):** `transport.tempo.tickAt(audible)` + `unswingTick()` convierten el momento de un golpe a ticks. Hay que compensar `outputLatencyOf(ctx)`.

## Problemas conocidos y notas

- REC, M/S, ítems del browser y slots de pattern/escena **solo cambian de estado visual**. Los datos de `placeholder.ts` son de muestra (D-022).
- Responden solo los atajos de transporte y tempo; el resto del teclado se conecta en la Fase 2.
- El swing se ve en el playhead pero no se escucha todavía (el metrónomo marca negras; D-035).
- El limiter (`DynamicsCompressor`) suma ~+0,6 dB de makeup gain y ~6 ms de retardo (D-032).
- **No verificado automáticamente: la pestaña en segundo plano.** Playwright no oculta la página, así que la estabilidad con la pestaña oculta queda para el QA manual. La arquitectura la cubre: reloj en worker, lookahead de 250 ms con la pestaña oculta y salto si se atrasa.
- En dev, editar un archivo de `src/audio/runtime.ts` recarga la página entera (un AudioContext no sobrevive al reemplazo en caliente).
- `npm install` avisa de scripts de instalación (fsevents); es inofensivo.

## Verificado en la Fase 1

- Tests unitarios: 101 en verde, entre ellos 5 minutos simulados sin deriva, cambios de tempo sin saltos, swing, 40 y 240 BPM, reloj trabado, cola visual, keymap sin conflictos y tap tempo.
- En Chrome (dev y build de producción):
  - 240 BPM durante 20 s: error de tiempo 0 µs, margen mínimo de 44 ms y ningún salto.
  - Swing al 75 %: semicorcheas de 181,5/60,5 ms a 124 BPM.
  - BPM en vivo: los intervalos cambian gradualmente y nunca se desordenan.
  - Render del motor y el metrónomo en `OfflineAudioContext`: clicks cada 0,500 s, estéreo, sin NaN, pico 0,42.

## QA manual de la Fase 1

1. `npm run dev`, abrir en Chrome. Aparece la pantalla de arranque; cualquier tecla o click entra al dispositivo.
2. Prender METRO (botón o `Shift+M`) y apretar `Space`: suena un click por negra, más agudo y fuerte en el 1. El play se pone verde, el playhead recorre los 16 pasos del secuenciador y el medidor MASTER se mueve. `Space` de nuevo para.
3. Escuchar: el click es parejo y sin "flams". Prender y apagar el play varias veces: el primer click sale enseguida y nunca aparece un click colgado después de parar.
4. Tempo: arrastrar BPM hacia arriba y abajo (Shift = fino, rueda = ±1, doble click = 120), y también `-` / `=` (con Shift: ±10) mientras suena. No debe haber saltos ni clicks dobles al cambiar. Probar 40 y 240.
5. Tap tempo: tocar `/` al ritmo varias veces y el BPM lo sigue.
6. Swing: arrastrar SWING a 75 %. El playhead "renguea" (paso largo, paso corto); el click sigue igual, porque marca negras.
7. `Shift+Space` mientras suena: vuelve al 1 sin cortes raros.
8. **Deriva:** dejarlo sonar 5 minutos a cualquier tempo; el click no se adelanta ni se atrasa respecto a un metrónomo externo o al playhead.
9. **Segundo plano:** con el metrónomo sonando, cambiar a otra pestaña 1–2 minutos y volver. El click no se corta ni se acelera mientras la pestaña está oculta, y en la consola no aparecen avisos `[seq-o1]`.
10. El display muestra el osciloscopio del master (el click aparece como un destello) y, a la derecha, la frecuencia de muestreo y la latencia.
11. Consola sin errores. `npm run build && npm run preview` se comporta igual.

## Próximo paso: Fase 2 (drums, pads y modo PAD)

Releer la sección 12 del spec (puntos 4, 7, 11, 13 y 14–21). Plan:

1. Tests de render offline: instalar Vitest en modo browser (Playwright + Chromium, D-006). Cada sonido renderizado 2 s → sin NaN, no silencioso, pico ≤ 0 dBFS y termina en silencio.
2. `audio/engines/drums/`: modelos de la tabla 5.1 con su schema de parámetros, voces de un disparo con nodos nativos, velocity y desconexión en `onended`. Choke groups con fade de 3–5 ms.
3. Grafo `Sound → (inserts, Fase 6) → bus de grupo → engine.input`, con nivel, pan y mute/solo.
4. Kits BOOM / PUNCH / EXTRAS como datos (`src/presets/`) y reemplazo de `placeholder.ts`.
5. Pads: golpe en vivo en `ctx.currentTime` y flash sincronizado. Encoders conectados al schema del sonido seleccionado. Display con la gráfica de cada drum.
6. Teclado: acciones globales (modo, sonido, página, grupo, encoders 5–0, Esc) + PAD (pads, Shift = seleccionar, M/B/N/Backspace mantenidas). Hacen falta keyup y liberar todo en `blur`, `visibilitychange` y al soltar Meta.
7. Criterio de cierre: todos los sonidos de BOOM, PUNCH y EXTRAS suenan desde el mouse y el teclado sin clicks; el closed hat corta al open; los encoders cambian el sonido en tiempo real; nada queda sonando al cambiar de pestaña.
