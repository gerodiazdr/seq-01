# HANDOFF

Documento para retomar el trabajo en una sesión nueva sin contexto. Se actualiza al cierre de cada fase.

- **Spec:** el prompt original de SEQ-O1 (fases en su sección 11, puntos de falla en la 12).
- **Diseño:** `docs/design/` (copia del canvas "Pantallas de SEQ-01"; ver su README).
- **Decisiones:** `docs/DECISIONS.md` · **Teclado:** `docs/KEYMAP.md`.

## Estado

| Fase                                  | Estado                                                   |
| ------------------------------------- | -------------------------------------------------------- |
| 0 · Scaffold y sistema de diseño      | ✅ cerrada el 2026-12-17, esperando el OK para la Fase 1 |
| 1 · Núcleo de audio y transporte      | pendiente                                                |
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

## Qué hay (Fase 0)

```
src/
  brand.ts                    nombre visible (SEQ-O1), slug y extensión: una sola fuente
  main.tsx, App.tsx           fuentes + tokens + layout
  audio/params.ts             schema de parámetros (ParamSpec), normalización lin/exp, formato, paginado de a 8
  input/keyLabels.ts          etiquetas US por event.code
  input/padLayout.ts          grilla 4×4 de la mano izquierda (pad 1 = abajo a la izquierda)
  state/ui.ts                 store de UI (Zustand): modo, grupo, sonido, página, encoder armado, último parámetro tocado
  ui/tokens.css               paleta, tipografía, radios, duraciones (custom properties)
  ui/palette.ts               los mismos colores para código que dibuja; un test verifica que coincidan con tokens.css
  ui/color.ts                 mix() y onColor() (tinta o blanco según contraste)
  ui/fit.ts                   escala y centrado del lienzo de 1440×900
  ui/padFlash.ts              registro imperativo de flashes de pad (flashPad(index, velocity))
  ui/text.module.css          estilos tipográficos compartidos (con `composes`)
  ui/components/              Button, icons, Panel, Pad, Encoder/ (Encoder, EncoderBank, encoderMath), Display/ (Display, useCanvasLoop)
  ui/views/                   Device (lienzo + layout), TopBar, GroupsSection, DisplaySection, EncoderSection,
                              BrowserSection, PadsSection, SequencerSection, placeholder.ts (datos de muestra)
  audio/{scheduler,engines,fx}, sequencer, persistence, presets   vacías (.gitkeep), para las fases que vienen
```

Puntos de enganche pensados para las próximas fases:

- **Flash de pads:** `flashPad(index, velocity)` en `ui/padFlash.ts`. La cola visual del scheduler lo llama cuando `ctx.currentTime` alcanza el evento; no pasa por React.
- **Display:** `Display` recibe una función `draw(ctx, w, h, now)` que corre a 60 fps solo si es visible. `DisplaySection` lee el store en cada frame (sin re-render). El osciloscopio del master reemplaza a `drawIdleScope`.
- **Encoders:** se generan desde `ParamSpec[]` con `paginate()`. `Encoder` expone `onGestureStart`/`onGestureEnd` para agrupar un drag o una ráfaga de rueda en una sola entrada de undo.
- **Medidor del master:** en `TopBar` hay 2×24 segmentos estáticos; en la Fase 1 se manejan por refs desde un `AnalyserNode`.

## Decisiones importantes

Todas están en `docs/DECISIONS.md`. Las que más condicionan el trabajo:

- **D-001:** se usa **SEQ-O1** (con letra O) como pide el spec, aunque el canvas y la carpeta dicen "SEQ-01". Hay que confirmarlo con el usuario.
- **D-004:** TypeScript 6.0 (typescript-eslint todavía no soporta TS 7).
- **D-009/D-010:** lienzo fijo de 1440×900 con `transform: scale`, medidas exactas del canvas de diseño.
- **D-012:** el flash de los pads es imperativo (Web Animations API).
- **D-013/D-014:** comportamiento de los encoders con mouse y teclado.

## Problemas conocidos y notas

- Transporte, botones M/S, ítems del browser y slots de pattern/escena **solo cambian de estado visual** o son estáticos; nada suena todavía (D-022).
- Los datos de `src/ui/views/placeholder.ts` (nombres de kits, parámetros de kick) son de muestra y se reemplazan en la Fase 2.
- El panel de pads siempre muestra la grilla 4×4; las vistas de KEYS (teclado) y STEP (pasos) del diseño llegan en las Fases 3 y 4.
- En dev, si se agrega una dependencia nueva con el servidor andando, Vite reoptimiza y puede tirar un "Invalid hook call" transitorio: se arregla recargando.
- `npm install` avisa de scripts de instalación (fsevents); es inofensivo.

## QA manual de la Fase 0

1. `npm run dev` y abrir en Chrome. Se ve un único dispositivo gris claro centrado sobre fondo neutro, con barra superior, grupos, display negro con grilla de puntos, 8 encoders, browser, pads 4×4 y secuenciador.
2. Achicar y agrandar la ventana: el dispositivo escala proporcionalmente, queda centrado y nunca aparece scroll.
3. Encoders: drag vertical cambia el valor; con Shift es más fino; la rueda también mueve (Shift = fino); doble click vuelve al default; el click arma el encoder (anillo de su color: 1 naranja, 2 azul, 3 verde, 4 amarillo, 5–8 se repiten). Al moverlo, el display muestra el nombre y el valor en grande ~1 s.
4. Flechas `‹ ›` de PÁGINA: pasan a la página SEND (con encoders vacíos atenuados) y vuelven.
5. Pads: click = flash con el color del grupo (rápido, corto) y el pad queda seleccionado (borde negro); Shift + click selecciona sin flash. En el grupo B (azul) el texto se pone blanco durante el flash.
6. Grupos: click en A–H cambia el color de los flashes, los nombres de pads y filas del secuenciador y el encabezado del display.
7. MODE: click en PAD / KEYS / STEP cambia el modo marcado y la etiqueta del panel de pads.
8. Consola del navegador sin errores. `npm run build && npm run preview` también abre sin errores.

## Próximo paso: Fase 1 (núcleo de audio y transporte)

Releer la sección 12 del spec (puntos 1–4, 9–11 y 26). Plan:

1. `audio/context.ts`: un solo `AudioContext` (`latencyHint: 'interactive'`), creado y reanudado en el primer gesto (pantalla "apretá cualquier tecla": `docs/design/Boot.dc.html`).
2. `createEngine(ctx: BaseAudioContext)`: buses (master → limiter → destination) y medidor; nada de singletons.
3. `audio/scheduler/`: worker del reloj (~25 ms), lookahead de ~100 ms, matemática tick↔tiempo (PPQ 96) y swing según D-017, con tests.
4. Transporte (play/stop/BPM/swing/tap) y metrónomo conectados a la barra superior; cola visual + rAF (playhead y flashes por refs).
5. Criterio de cierre: metrónomo estable de 40 a 240 BPM, sin deriva tras 5 minutos ni con la pestaña en segundo plano; cambiar BPM y swing en vivo no produce saltos.
