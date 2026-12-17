# Decisiones

Registro de decisiones donde el spec deja margen o donde elegí algo distinto. Una entrada por decisión, de 1 a 3 líneas. Las marcadas _(preliminar)_ son para fases futuras y se pueden revisar cuando lleguemos.

## Generales

- **D-001 · Nombre.** El spec dice **SEQ-O1** (con la letra O) y el canvas de diseño y la carpeta local dicen "SEQ-01" (con cero). Sigo el spec: "SEQ-O1" en la UI, slug `seq-o1`, extensión `.seqo1`. El nombre visible sale de una sola constante (`src/brand.ts`), así que cambiarlo es una línea.
- **D-002 · Referencia visual.** El canvas "Pantallas de SEQ-01" es la fuente de verdad visual; está copiado en `docs/design/`. Donde contradice al spec en algo funcional, manda el spec.
- **D-003 · Idioma.** Textos de la UI en español rioplatense (como el canvas: "PÁGINA", "apretá cualquier tecla"); nombres de parámetros en inglés y en minúscula (`tune`, `decay`), como pide el spec.

## Stack

- **D-004 · Versiones.** Vite 8, React 19.3, Vitest 5, ESLint 10 (flat config), Zustand 5. **TypeScript 6.0** y no 7: `typescript-eslint` todavía exige TS < 6.1.
- **D-005 · Sin `noUncheckedIndexedAccess`.** El DSP indexa typed arrays en loops calientes y la opción obliga a llenar todo de `!`. El resto de `strict` está activo.
- **D-006 · Tests con audio real, en la Fase 2.** Vitest en modo browser (Playwright + Chromium) se instala cuando hagan falta los tests de render offline. Hasta entonces, Vitest corre en Node con lógica pura.
- **D-007 · Fuentes.** Inter y JetBrains Mono (variables) desde los paquetes `@fontsource-variable/*`: Vite las copia al build, así que quedan autohosteadas, sin CDN.
- **D-008 · Immer cuando haya proyecto.** En la Fase 0 solo existe el store de UI (Zustand). Immer entra con el store del proyecto y el undo/redo.

## UI

- **D-009 · Lienzo escalado.** Lienzo fijo de 1440×900 escalado con `transform: scale(min(vw/1440, vh/900))` y centrado; escala hacia arriba y hacia abajo. Debajo de 1280 px de ancho no se bloquea nada: el spec es solo desktop y queda documentado.
- **D-010 · Medidas del canvas.** Cuerpo de 1392×852 con margen de 24 px; filas de 48 / 316 / 420 px; columnas de 316 / 692 / 316 y 316 / 1022, con 14 px de separación. Se respeta tal cual.
- **D-011 · Texto sobre color.** El texto sobre un color de grupo es tinta o blanco según cuál dé más contraste (WCAG). Con la paleta actual, solo el azul lleva blanco (coincide con el canvas).
- **D-012 · Flash de pads imperativo.** El flash (ataque de 60 ms, decay de 200 ms) es una Web Animation sobre una capa del pad, disparada por ref. No pasa por el estado de React: desde la Fase 1 lo va a disparar la cola visual del scheduler.
- **D-013 · Encoders y teclado.** El encoder es `role="slider"` y se puede enfocar, pero con foco solo responde a `PageUp/PageDown/Home/End`. Las flechas quedan para los atajos globales (sonido y página), si no un click en un encoder "secuestraría" ↑/↓.
- **D-014 · Sensibilidad del encoder.** Drag vertical: el rango completo en 200 px (con Shift, 10 veces más fino). Rueda: 1 % del rango por paso (con Shift, 0,1 %). Doble click: valor por defecto. Click: arma el encoder.
- **D-015 · Display en canvas.** Canvas 2D con backing store a `devicePixelRatio × escala del lienzo`, para que se vea nítido aunque el dispositivo esté escalado. El loop de rAF corre solo si el display es visible y la pestaña está activa.
- **D-016 · Elementos del canvas que el spec no nombra.** Se suman al layout: botones de proyectos, exportar, ajustes y mapa de teclado en la barra superior; pestañas KITS / PRESETS / SONIDOS / FX en el browser; vistas GRID / PIANO ROLL / SONG en el secuenciador.
- **D-021 · Pads con mouse vs. teclado.** Click en un pad = disparar y seleccionar; `Shift`+click = solo seleccionar. Con el teclado (Fase 2), la tecla solo dispara: así tocar no mueve los encoders a otro sonido.
- **D-022 · Datos de muestra en la Fase 0.** Nombres de kits y sonidos y un set de parámetros de kick viven en `src/ui/views/placeholder.ts` para ver el layout con contenido. M/S, REC y browser solo cambian de estado visual (el transporte funciona desde la Fase 1). Todo eso se reemplaza en las Fases 2–3.

## Audio y secuenciador _(preliminares)_

- **D-017 · Swing como deformación del tiempo.** Dentro de cada corchea (48 ticks), el tick 24 se mueve a `48 × swing %` y el resto se interpola linealmente. Las semicorcheas en grilla quedan exactas y los eventos fuera de grilla se mueven en proporción.
- **D-018 · Lanzamiento cuantizado.** Por defecto, los cambios de pattern y de escena entran al final del compás; la opción "fin del pattern" queda en settings.
- **D-019 · PRNG de probabilidad.** mulberry32 con seed = hash(id del pattern, número de vuelta, id del evento): el mismo evento en la misma vuelta da siempre el mismo resultado, en vivo y en el export.
- **D-020 · Solo en dos niveles.** El solo de sonido actúa dentro de su grupo y el solo de grupo entre grupos; se combinan (un sonido suena si su grupo pasa el filtro de grupos y él pasa el de su grupo).

## Fase 1 · Audio, transporte y teclado

- **D-023 · Registro de acciones adelantado.** El registro, el keymap completo (como datos) y el listener existen desde la Fase 1, pero solo están registradas las acciones de transporte y tempo. Así el tap tempo (sin botón en el layout) se puede usar y Space no queda hardcodeado.
- **D-024 · Cambio de tempo en el borde de lo programado.** Un cambio de BPM se ancla en el último tick ya programado: lo que está en el lookahead (≤ 100 ms) no se mueve y el tempo nuevo arranca desde ahí. Nada se re-programa y no hay saltos.
- **D-025 · Lookahead adaptativo.** 100 ms con la pestaña visible y 250 ms oculta (el reloj puede atrasarse y nadie toca el BPM con la pestaña oculta). Si igual se atrasa más de 50 ms, se saltan los eventos perdidos en vez de dispararlos todos juntos.
- **D-026 · Ruta del metrónomo.** Entra al master después del nivel y de los inserts, antes del limiter: no pasa por los efectos y nunca entra en un export.
- **D-027 · Play desde el compás 1.** No hay pausa: Play siempre arranca en el compás 1. Se revisa con los patterns en la Fase 3.
- **D-028 · Tiempo audible.** La UI se sincroniza con `getOutputTimestamp()` cuando es confiable; si no, usa `currentTime − baseLatency − outputLatency`.
- **D-029 · Medidor del master.** Pico L/R en 24 segmentos de 2 dB (−48 a 0 dBFS), caída de 24 dB/s y lectura numérica 10 veces por segundo.
- **D-030 · Store de transporte.** `playing`, BPM, swing y metrónomo viven en un store; la UI solo toca el store y el runtime de audio lo escucha. BPM y swing pasan al proyecto en la Fase 3.
- **D-031 · BPM y SWING arrastrables.** Se ajustan como un encoder: BPM a 0,5 BPM/px y ±1 por paso de rueda (Shift: ±0,1); swing en 150 px y ±1 %. Doble click: 120 BPM / 50 %.
- **D-032 · Limiter.** `DynamicsCompressor` con umbral −1 dB, ratio 20 y knee 0. El nodo suma ~+0,6 dB de makeup gain automático y ~6 ms de retardo fijo, así que el techo real queda cerca de −0,4 dBFS. Si hace falta un techo exacto, va un soft clipper en worklet (Fase 6).
- **D-033 · Botones sin foco por mouse.** Un click no deja el foco en el botón; si no, Space o Enter lo volverían a activar además de disparar su atajo.
- **D-034 · Arranque.** Cualquier tecla o click crea y reanuda el AudioContext. Si ese gesto no habilita el audio (Esc, por ejemplo), se queda en la pantalla de arranque. Si después Safari lo suspende, se reanuda en el próximo gesto.
- **D-035 · Playhead sin pattern.** En la Fase 1 el playhead recorre los 16 pasos del compás. El swing se ve en el playhead pero recién se escucha con los hats de la Fase 3: el metrónomo marca negras y el swing no las mueve.
- **D-036 · Metrónomo apagado por defecto.** Se prende con METRO o `Shift+M`.
