# Decisiones

Registro de decisiones donde el spec deja margen o donde elegí algo distinto. Una entrada por decisión, de 1 a 3 líneas. Las marcadas _(preliminar)_ son para fases futuras y se pueden revisar cuando lleguemos.

## Generales

- **D-001 · Nombre** _(reemplazada por D-123)_. El spec v1 decía **SEQ-O1** (con la letra O) y el canvas de diseño y la carpeta local dicen "SEQ-01" (con cero). Sigo el spec: "SEQ-O1" en la UI, slug `seq-o1`, extensión `.seqo1`. El nombre visible sale de una sola constante (`src/brand.ts`), así que cambiarlo es una línea.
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
- **D-026 · Ruta del metrónomo.** Entra al master después del nivel y de los inserts, antes del limiter: no pasa por los efectos y nunca entra en un export. (Desde D-153 entra después del limiter.)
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

## Fase 2 · Drums, pads y modo PAD

- **D-037 · Tests de audio en Chrome.** Los renders offline corren en el Chrome instalado (Vitest browser + Playwright). Con `PW_CHANNEL=chromium` usan el Chromium de Playwright (`npx playwright install chromium`).
- **D-038 · Drums monofónicos.** Cada sonido de drum es monofónico: un golpe nuevo corta el anterior con el mismo fade de 4 ms del choke. Evita barro y CPU, como en una caja de ritmos.
- **D-039 · Display en reposo.** El display muestra la gráfica del sonido seleccionado; tras 8 s sin tocar nada pasa al osciloscopio del master (y vuelve con cualquier interacción). Un pad vacío muestra el osciloscopio.
- **D-040 · Cuándo aplica un parámetro.** Los parámetros del engine se leen en cada golpe (afectan al próximo); level, pan, mute y solo del canal cambian en tiempo real con suavizado.
- **D-041 · "level" del sonido.** El `level` que la spec pide en todos los modelos es el level del canal del sonido: aparece en la página MAIN junto a los parámetros del modelo (como en el canvas). La página MIX tiene choke; los envíos A/B se suman en la Fase 6.
- **D-042 · Normalización.** Cada modelo, con sus defaults y velocity 127, pica en −6 dBFS (calibrado con render offline, `levels.ts`). El balance de cada kit se hace con el level del sonido; un beat de BOOM queda entre −12 y −3 dBFS.
- **D-043 · Velocity.** Ganancia = (v/127)^1,5: 100 ≈ −3 dB, 64 ≈ −9 dB.
- **D-044 · Decay.** El decay de los modelos es el tiempo hasta −60 dB relativos; de ahí baja a 0 en 5 ms en línea recta (sin escalón).
- **D-045 · Nombres sin marcas.** Los modelos se llaman `kick sub`, `snare punch`, etc. (D-126); los ids que se guardan tampoco usan marcas (`kickBoom`).
- **D-046 · Clap con tone.** El clap expone `tone`, `decay` y `spread` como dice su fila de la tabla, en lugar de `tune`.
- **D-047 · Bit perc.** La reducción de bits del bit perc es un WaveShaper en escalera; el crusher en worklet (con reducción de sample rate) llega en la Fase 6.
- **D-048 · Mute y solo en el canal.** Mute y solo silencian el canal del sonido (también los golpes en vivo), no solo lo que dispara el secuenciador.
- **D-049 · Browser con doble click.** Enter es REC, así que el browser carga con doble click: un kit va al grupo, un modelo va al pad seleccionado (con sus defaults).
- **D-050 · Ruido determinístico.** El ruido es un buffer xorshift fijo y cada voz lo lee desde un offset de una secuencia áurea: el mismo sonido en vivo y en el export.
- **D-051 · Teclas mantenidas.** M y B (mute/solo) funcionan desde la Fase 2; Backspace (borrar en vivo) y N (note repeat) llegan con el secuenciador en la Fase 3.
- **D-052 · EXTRAS.** 12 sonidos: los 9 FX de la tabla y 3 variaciones (laser, blip hi, bit low).

## Fase 3 · Secuenciador

- **D-053 · Pattern que suena.** El proyecto guarda qué slot toca cada grupo (`currentPatterns`, null = silencio). Cambiarlo no entra en el undo; los pedidos pendientes (cuantizados) viven en el store de transporte.
- **D-054 · Páginas de 16 celdas.** La grilla se ve y se toca de a 16 celdas: en 1/16 una página es un compás; en 1/32 medio, en 1/8 dos. El modo STEP siempre direcciona las 16 celdas de la página visible.
- **D-055 · Loops por grupo.** Cada pattern loopea con su propio largo desde que empezó a sonar. Los cambios de pattern y escena entran al final del compás (o al final del pattern, según la preferencia).
- **D-056 · Ratchet.** Divide el largo del evento (la duración del paso al crearlo) en N golpes iguales; el swing se aplica a cada golpe.
- **D-057 · Grabación.** El golpe se ubica en `currentTime − latencia de salida`, se le saca el swing y se cuantiza. Si la posición cuantizada todavía no se programó, no se repite en esa vuelta.
- **D-058 · Borrar en vivo.** `⌫` + pad borra en el momento todos los eventos de ese sonido en el pattern actual (una entrada de undo).
- **D-059 · Note repeat.** El primer golpe cae en la próxima posición de la grilla del transporte; con el transporte parado arranca en el acto con un reloj propio al tempo.
- **D-060 · Escenas en la Fase 3.** El demo necesita escenas, así que la fila de escenas ya las lanza (cuantizado) y `Shift+,` / `Shift+.` las recorren. Song y edición de escenas, en la Fase 8.
- **D-061 · Preferencias.** Count-in, cuantización de entrada, modo de lanzamiento, rate de note repeat y grilla van a localStorage (pesan poco). La pantalla de ajustes llega en la Fase 7.
- **D-062 · Autosave.** IndexedDB con debounce de 1 s y un guardado extra al ocultar la página. Al abrir se carga el último proyecto; si no hay ninguno, el demo.
- **D-063 · Qué no se deshace.** Tempo, swing y el pattern que suena se guardan pero no entran en el undo.
- **D-064 · Controles del pattern.** Renombrar: doble click en un slot o click en el nombre. Largo: click (+1, de 8 vuelve a 1) y Shift+click (−1). Grilla: click cicla 1/8 → 1/16 → 1/32 → 1/16T.
- **D-065 · Grupo en silencio.** Editar o grabar en un grupo que no suena lo pone a tocar el slot editado.

## Fase 4 · FM4 y modo KEYS

- **D-066 · Núcleo DSP compartido.** El DSP de los sintes es TypeScript puro (`synth/dsp`, `fm4core.ts`), testeado en Node; el worklet solo lo envuelve. Se carga con `?worker&url`: Vite lo empaqueta con sus imports en un archivo autocontenido.
- **D-067 · Parámetros por mensaje.** Los ~70 parámetros de FM4 viajan como un array por el `port` (no como AudioParams); el núcleo los aplica cada 16 muestras.
- **D-068 · Páginas de FM4.** Cada operador tiene 12 parámetros, así que OSC A–D se parten en dos páginas (OSC A, OSC A 2…). Key track va en ALGO para que FILTER entre en una página.
- **D-069 · Nivel de operador cuadrático.** 50 % = −12 dB: más control en niveles bajos de modulación.
- **D-070 · Robo de voz sin clicks.** La voz robada conserva su fase y sus envolventes arrancan desde el valor actual.
- **D-071 · Tablas sin aliasing.** Además de los parciales elegidos, se baja la cantidad según la frecuencia para no pasar Nyquist.
- **D-072 · Sintes en los pads.** Un pad de sinte toca la nota raíz mientras se mantiene (noteOn al apretar, noteOff al soltar). En el secuenciador el noteOff sale del largo del evento.
- **D-073 · Stop.** Al parar el transporte los sintes descartan lo programado y sueltan todas las notas (también las sostenidas a mano).
- **D-074 · KEYS.** Octava 3 = C3 (60); A–' cubre de C a F de la octava siguiente. La nota se fija en el keydown, así que cambiar de octava con teclas apretadas no deja notas colgadas. La grabación cuantiza el inicio y guarda el largo real.
- **D-075 · Volumen de FM4.** Cada preset ajusta su `volume` (página ALGO): con una nota, pican entre −14 y −4 dBFS.

## Fase 5 · SUBTRACT, SAMPLER y piano roll

- **D-076 · PolySynth.** La asignación de voces (8 voces, robo sin clicks, mono con prioridad a la última nota y legato) es una clase base compartida por FM4 y SUBTRACT.
- **D-077 · Slide de SUBTRACT.** En mono, el glide se aplica solo a las notas ligadas (las que se superponen): las sueltas saltan, como en una línea acid. En poly, el glide arranca desde la última nota.
- **D-078 · Accent.** Con velocity ≥ 110 la envolvente del filtro abre hasta 2,5 veces más (según `accent`) y el volumen sube un poco.
- **D-079 · Páginas de SUBTRACT.** OSC (formas, pw, segundo oscilador, mezcla, sub, ruido), FILTER (cutoff, reso, drive, env y su ADSR), AMP, GLOBAL (voces, glide, accent, key track, transpose, volume) y LFO (destinos: pitch, filter, amp, pw).
- **D-080 · Sampler con nodos nativos.** BufferSource → lowpass → ADSR. La envolvente se calcula de forma analítica para soltarla en cualquier momento sin `cancelAndHoldAtTime`. El reverse usa una copia invertida del buffer que arma el banco.
- **D-081 · Modos del sampler.** One-shot: suena la región entera y es monofónico como un drum. Gate y loop: suenan mientras se mantiene la nota (polifónicos, para acordes en KEYS).
- **D-082 · Samples.** Se identifican por el SHA-256 de sus bytes (el mismo archivo se guarda una vez), se decodifican una sola vez y el AudioBuffer sirve en vivo y en el export. Un archivo que no se puede leer muestra un aviso en el display. El grupo vacío que recibe un sample pasa a llamarse SAMPLES.
- **D-083 · Piano roll.** Muestra las notas del sonido seleccionado en la página de 16 celdas; click dibuja (arrastrando se alarga), arrastrar mueve, el borde derecho estira, doble click borra y el carril de VEL se arrastra. La rueda sube y baja el rango de notas (Shift: de a octava). Solo para FM4, SUBTRACT y samples.

## Fase 6 · Efectos

- **D-084 · Un schema por efecto.** Cada efecto es un `FxDef`: sus parámetros como `ParamSpec` (los mismos encoders, formato y paginado que los sonidos) y un `create(ctx)` que arma los nodos en cualquier contexto, en vivo u offline. Los cambios de parámetro van suavizados, sin clicks.
- **D-085 · Slots con crossfade.** Cambiar el tipo de un insert o activar el bypass cruza seco y procesado en 10 ms. Un canal sin inserts no crea nodos: la cadena se arma la primera vez que se usa.
- **D-086 · Sends globales.** A = reverb y B = delay son dos buses compartidos con su efecto al 100 % de mezcla. Cada sonido manda de 0 a 100 después del nivel y el paneo, así que un sonido (o un grupo) muteado tampoco manda. El nivel del grupo no escala los envíos. Los buses vuelven a la entrada del master, antes de sus inserts.
- **D-087 · IR de la reverb.** Se genera ruido con caída exponencial (−60 dB en `decay`), un pasabajos que se cierra con el tiempo según `damp` y una subida inicial que crece con `size`. Al moverla se regenera con debounce de 150 ms y se cruza en 80 ms entre dos convolvers, para que girar el encoder no corte la cola.
- **D-088 · Crusher en el worklet.** Retención a `rate` y cuantización a `bits`, en el mismo archivo de worklet que los sintes. Sin worklets queda la escalera de bits con un WaveShaper (sin `rate`).
- **D-089 · Delay y drive.** El delay se sincroniza al tempo (de 1/16 a 1/2, con puntillos y tresillos), con un pasabajos en el feedback y ping-pong cruzando el feedback entre L y R. Todos los ciclos pasan por un DelayNode. El drive usa oversampling 4x, y el filter 2x cuando tiene drive.
- **D-090 · Techo del limiter editable.** `master.ceiling`, de −12 a 0 dB (por defecto −1).
- **D-091 · Pestaña FX.** La pestaña FX del browser lista la cadena del sonido elegido: sus 3 inserts, los dos envíos, los inserts y el nivel del grupo, y los inserts y el limiter del master. Con un click en una fila, los encoders editan eso (en los inserts, el encoder 1 elige el efecto y el 2 es el bypass). Otro click en la fila o `Esc` vuelve al sonido. Elegir un paso del secuenciador sale del modo FX, y viceversa.
- **D-092 · Display de FX.** La cadena va a la izquierda en 7 filas: el grupo y el master ocupan una fila cada uno, con el slot elegido o el resumen. A la derecha va la gráfica, calculada con las mismas fórmulas que los nodos: los biquads de la spec de Web Audio, la envolvente de la IR y la escalera del worklet. Con el bypass, la gráfica se atenúa.
- **D-093 · Envíos del demo.** Clap, crash, bell, pad y riser van a la reverb. Rim, cowbell, bell y el acid van al delay. Antes del limiter, las tres escenas pican en −2,2, −3,0 y −4,1 dBFS.

## Fase 7 · Editor de atajos

- **D-094 · Cambios como diferencias.** El keymap del usuario se guarda en localStorage como las diferencias respecto del mapa por defecto, por contexto y acción (`pad:hold.repeat` y `keys:hold.repeat` son atajos distintos). Si una acción vuelve a su tecla original, la diferencia desaparece. Las acciones pueden quedar sin tecla.
- **D-095 · Conflictos.** Dos atajos chocan si usan la misma combinación en el mismo contexto, o si uno es global y el otro de un modo (el modo taparía al global). Los modos entre sí no chocan. Al asignar una combinación ocupada, el editor avisa y ofrece intercambiar: la otra acción se queda con la tecla anterior. Solo se ofrece si el intercambio no genera otro conflicto.
- **D-096 · Captura.** En la captura, Esc cancela y ⌫ deja la acción sin tecla, como en el diseño. Por eso Esc y ⌫ solos no se pueden asignar desde el editor; los defaults que los usan (Esc, borrar en vivo, borrar pasos) se recuperan con «restablecer». Las teclas modificadoras solas se ignoran: se espera la combinación completa.
- **D-097 · Combinaciones reservadas.** Se bloquean con un mensaje: Mod+W/T/N/Q/L/R/Tab, Mod+1…9 y sus variantes con ⇧, F5, F11 y F12, más Mod+H/M/Space y Mod+⇧3/4/5 en Mac. También se bloquean Alt, Ctrl en Mac y la tecla Windows.
- **D-098 · Export e import.** El JSON (`format: seq-01-keymap`; se sigue aceptando `seq-o1-keymap`) lista todas las acciones, con `code: null` para las que no tienen tecla. Al importar, las acciones desconocidas se ignoran y las que faltan vuelven a su default. Un archivo con combinaciones reservadas o con conflictos se rechaza entero.
- **D-099 · Etiquetas del layout real.** Con `navigator.keyboard.getLayoutMap()` (Chrome y Edge), las etiquetas de los pads, los pasos, las notas, el editor y el mapa siguen el teclado del sistema y se actualizan si cambia. El nombre del layout se deduce de algunas teclas (por ejemplo, Ñ y `{` = español latino). Sin la API quedan las etiquetas US. `?` se muestra como tal solo si la tecla es `/`; en latino se lee `⇧ -`.
- **D-100 · Ventanas.** El mapa (`?`) y los ajustes (`Mod+,`, nueva acción `settings.open`) se abren dentro del lienzo escalado, así que siguen la escala del dispositivo. Con una ventana abierta, el dispositivo queda `inert` y el teclado no corre atajos: la ventana maneja sus teclas, Esc cierra y el foco vuelve a donde estaba.
- **D-101 · Familias en el editor.** Los 16 pads, sus selecciones, las 18 notas, los 16 pasos y los 8 encoders se muestran como una fila desplegable con el resumen de sus teclas. Cada acción se puede remapear por separado. La búsqueda encuentra por nombre o por tecla.
- **D-102 · Ajustes de grabación.** En la misma ventana están count-in, cuantización de entrada, lanzamiento (al compás o al terminar el pattern), rate de note repeat y grilla. Se guardan en localStorage como el resto de las preferencias.

## Fase 8 · Escenas, song, proyectos y export

- **D-103 · Escenas.** Son una lista de hasta 16. «+ escena» (o el primer slot libre de la fila) guarda lo que suena en cada grupo, con los cambios pedidos ya aplicados. En la vista SONG, un click en una celda pasa al pattern siguiente que exista en el grupo (⇧, al anterior), incluido el silencio. Borrar una escena saca sus entradas de la song. Todo entra en el undo.
- **D-104 · Vuelta de escena.** Una vuelta dura lo que el pattern más largo con eventos de la escena, con un mínimo de un compás. Los patterns más cortos se repiten adentro.
- **D-105 · Modo song.** Un `SongConductor` le pide al secuenciador el cambio de todos los grupos en el tick exacto en que termina cada entrada; no depende del modo de lanzamiento. En vivo, al terminar la lista vuelve a empezar. Si se prende con el transporte andando, la lista arranca en el próximo compás. En modo song, `⇧,`/`⇧.` y el click en una escena saltan de entrada en el próximo compás. Las entradas cuya escena se borró se saltean.
- **D-106 · Modo song fuera del proyecto.** Loop de escena o song es estado del transporte (como el metrónomo); la lista de la song sí se guarda con el proyecto. El demo trae una song: house ×2, electro ×2, break ×1 y house ×2.
- **D-107 · Borde del loop.** Se corrigió un error del secuenciador: si una ventana terminaba apenas pasado el borde del loop (por redondeo), el golpe del borde no sonaba. Afectaba también al vivo.
- **D-108 · Qué exporta cada opción.** PATTERN: el pattern que se edita en el grupo elegido, solo, con sus efectos, sends y master. ESCENA: una vuelta de la escena elegida. SONG: la lista completa, sin repetir. Después de la música se suma la cola de la reverb y del delay (si algo les manda), con un tope de 10 s.
- **D-109 · Export reproducible.** El export usa el mismo engine, mixer, player, secuenciador y conductor que el vivo, sobre un OfflineAudioContext con los worklets cargados, y se programa por tramos de ~1 s con `suspend()`, 2 s por adelantado. Tres detalles lo hacen reproducible:
  - Antes de seguir cada tramo, se espera un `ping`/`pong` de cada sinte, para que sus notas (que viajan por mensajes) ya estén adentro.
  - Offline, las voces no se desconectan en `onended`, porque ese evento llega en un momento distinto cada vez y cortaba colas de filtros.
  - El largo es fijo (música + cola) con un fundido de 50 ms. Recortar por umbral no era reproducible: el convolver varía en el último bit.

  Con eso, dos exports del mismo proyecto difieren menos de 1e-5.

- **D-110 · WAV.** PCM entero estéreo de 16 o 24 bits, a 44,1 o 48 kHz. El de 16 bits lleva dither TPDF con seed fija, así que también sale idéntico.
- **D-111 · Proyectos.** La lista sale de IndexedDB, por fecha. El proyecto abierto no se puede borrar. Al borrar uno, se borran los samples que ningún otro proyecto usa, y la confirmación dice cuántos son. Importar siempre crea un proyecto nuevo, con id propio, para no pisar nada. La primera vez, el demo se guarda enseguida para que aparezca en la lista.
- **D-112 · Archivos de proyecto.** `.seq01.json` es `{format: "seq-01-project", version, project}` (se sigue aceptando `seq-o1-project`). El `.seq01.zip` lleva `project.json`, `samples.json` (id, nombre, tipo, archivo) y `samples/<sha256>.<ext>` con los bytes originales. El ícono de exportar baja un `.zip` si el proyecto usa samples y un `.json` si no. Al importar un zip, cada sample se guarda por el hash de sus bytes; si no coincide con el id del archivo, se corrigen las referencias. Si el formato no es válido, aparece un mensaje claro y no se toca nada.
- **D-113 · fflate.** Se fijó `fflate@0.8.3` exacta: la 0.8.4 tenía menos de dos semanas.
- **D-114 · Atajos nuevos.** `Mod+O` abre proyectos y `Mod+⇧E` abre el export. El nombre del proyecto en la barra también abre proyectos.

## Fase 9 · Pulido y deploy

- **D-115 · Bundle.** Las ventanas (mapa, ajustes, export, proyectos) se cargan cuando se abren y `fflate` cuando se importa o exporta un proyecto. React, Immer y Zustand van en un chunk `vendor` aparte, que queda en caché entre deploys. Gzip: app ~69 kB y vendor ~80 kB. Con el demo sonando no hay tareas largas en el hilo principal ni eventos perdidos.
- **D-116 · Transiciones del display.** Cada vista del display tiene una clave (sonido, FX, paso, REC, song, resumen del pattern, aviso). Al cambiar de clave, la anterior se apaga y la nueva se prende en 150 ms con ease-out. El valor grande del encoder sigue por encima, con su propio fundido.
- **D-117 · Resumen del pattern.** Al elegir un pattern a mano (`,`/`.` o un click en su número), el display muestra 1,5 s el pattern entero: los 16 sonidos por los pasos, con la intensidad según la velocity y separadores de compás.
- **D-118 · Arranque.** Mientras espera, la onda respira (cambia solo la amplitud). Al primer gesto, el punto de estado pasa a «arrancando el audio…»; si el audio no arranca, avisa y espera otra tecla. Al arrancar, la pantalla se apaga en 160 ms y el dispositivo aparece en 180 ms. Con `prefers-reduced-motion` no hay animaciones.
- **D-119 · Navegadores.** Probados con Playwright en Firefox y WebKit: arrancan, suenan (worklet incluido), tocan acordes, guardan en IndexedDB y exportan la song con el mismo largo y el mismo pico que Chrome. Degradaciones:
  - Firefox y Safari no tienen `navigator.keyboard.getLayoutMap()`, así que se ven las etiquetas US. Las teclas igual se reconocen por posición física.
  - Firefox no tiene `suspend()` en el contexto offline: el export programa todo antes de renderizar y no muestra el progreso. Cancelar solo descarta el resultado.
  - Safari puede volver a suspender el audio; se reanuda en el próximo gesto (D-030).
  - Falta una pasada a mano en Safari real (WebKit de Playwright no es idéntico).
- **D-120 · Deploy.** El Dockerfile es multi-stage: `node:22-alpine` hace `npm ci` y `npm run build`, y `nginx:1.27-alpine` sirve `dist/`.
  - **Caché:** los `/assets/` (con hash) llevan un año e `immutable`; el `index.html` va sin caché.
  - **nginx:** gzip, fallback al index, `/healthz` y cabeceras de seguridad. La CSP permite solo el mismo origen, `data:` en fuentes (Vite incrusta algunas chicas) y `blob:` en workers, imágenes y media.
  - **HTTPS:** lo pone Dokploy (Traefik + Let's Encrypt). Sin HTTPS, los AudioWorklet no andan (punto de falla 9).
- **D-121 · Proyecto abierto exportable.** En la ventana de proyectos, la fila del abierto tiene el botón de exportar (abrir y borrar no aplican).
- **D-122 · Vercel en lugar de Dokploy.** El usuario decidió subirlo a Vercel, no a Dokploy. `vercel.json` replica la caché y las cabeceras del nginx. El repo es público en GitHub (todavía como `seq-o1`, ver D-123).

## Spec v2 · Fase 0 (delta)

El usuario pasó un spec v2 (SEQ-01, fases 0–10) que suma tira fija, ducking, FX en vivo, resampleo, chop, condiciones, polimetría, generador euclídeo, escalas y arpegiador, vista MIX, stems y link para compartir. Lo que ya estaba hecho del v1 se conserva; cada fase implementa solo lo que falta.

- **D-123 · Nombre SEQ-01.** El spec v2 pide **SEQ-01** (con cero), slug `seq-01` y extensión `.seq01`; reemplaza a D-001 y D-122. La primera vez que abre con el nombre nuevo, la app copia lo guardado con el anterior: la base `seq-o1` (proyectos, samples y meta) y las claves `seq-o1:*` de localStorage. No borra nada. Los archivos `.seqo1` y los keymaps viejos se siguen importando. El repo de GitHub se renombró a `seq-01` al cerrar la v2, con el OK del usuario.
- **D-124 · Schema v2.** El spec pide que todo el modelo exista desde el schema v1, pero ya había proyectos guardados con el v1 anterior, así que el modelo completo es el schema **v2** y la migración 1 → 2 agrega lo que falta:
  - en cada sonido, `strip` (filtro, reso y drive en 0, 10 y 0) y `duck: null`;
  - en cada grupo, `duck: null`;
  - en cada pattern, `soundLength` con 16 `null`;
  - en cada evento, `cond: 'always'`;
  - en el proyecto, `keys` (escala off, arpegiador off).
- **D-125 · Validación al cargar.** `migrateProject` ya no completa el JSON en el lugar: `sanitize` arma un proyecto nuevo campo por campo (tipos, rangos, enums y tamaños). Los ids raros se reemplazan, los modelos, efectos y samples desconocidos quedan vacíos, y los eventos fuera del largo del pattern se descartan. El color de cada grupo sale de su letra. Lo mismo se usa para archivos y para el link para compartir (punto de falla 36).
- **D-126 · Modelos sin números de marca.** Los labels quedan `kick sub`, `kick punch`, `snare sub`, `snare punch`, `hat closed` y `hat open`; en el código y los docs tampoco se mencionan los números de las cajas de ritmos. El hat se separó en dos modelos con la misma receta y otro decay por defecto. Al migrar, un hat guardado con decay < 150 ms pasa a cerrado y uno más largo, a abierto.

## Spec v2 · Fase 1 (delta)

- **D-127 · Grafo completo.** Cada canal de sonido es: tira → inserts → `duck` (ganancia propia del ducking, separada del `level`; punto de falla 29) → level/pan → bus de grupo, con los envíos post-fader. Cada grupo: inserts → `duck` → level/pan → suma de grupos.
  - De la suma salen dos `throws` (en 0) hacia los envíos A/B; los FX en vivo los abren.
  - Los retornos de los envíos entran después de la suma, así un throw nunca arma un ciclo (punto de falla 31).
  - Suma + retornos pasan por el punto `perform` (por ahora directo; la Fase 7 pone ahí el worklet) y siguen a los inserts del master y al limiter.
- **D-128 · Tira fija.** El filtro de un knob usa un lowpass y un highpass en serie y solo mueve sus cutoffs, en recorrido exponencial: de −1 a 0 el lowpass va de 80 Hz a 20 kHz, y de 0 a +1 el highpass va de 20 Hz a 10 kHz. La resonancia (Q de 0,71 a 11,7) va solo al filtro activo. El drive usa la curva de los drums con oversampling 2x. El WaveShaper se crea al pasar de 0 y entra y sale con un crossfade de 10 ms; al volver a 0 se desconecta a los ~90 ms. Las colas de los biquads de la tira quedan por debajo de −200 dB: los tests de silencio usan un umbral.

## Spec v2 · Fase 2 (delta)

- **D-129 · Capas de los encoders.** La capa SONIDO tiene las páginas del engine más una página SONIDO (`choke` y `root`, la nota raíz). Nivel, paneo y envíos se fueron a la página TIRA de la capa FX, como pide §6.1. `` ` `` alterna SONIDO ↔ FX y vuelve a la última página FX usada; `⇧`` ` `` recorre el alcance sonido → grupo → master, y `←`/`→` se mueven por las páginas del alcance. Páginas: sonido = TIRA, INS 1–3 (DUCK llega en la Fase 6); grupo = INS 1–3; master = INS 1–3, SEND A, SEND B, LIMITER. El título de la columna de página muestra la capa activa: SONIDO, FX · sonido, PASO…
- **D-130 · Chips de la cadena.** El panel SONIDO muestra `tira · INS 1 · INS 2 · INS 3`. Con un click se abre esa página en la capa FX; con `⇧`+click se hace bypass de un insert (la tira no tiene bypass: se aplana con sus knobs). Los vacíos van punteados y los bypaseados, tachados. La pestaña FX del browser también suma la fila TIRA.
- **D-131 · Modo 16 velocidades.** `T` en PAD: los 16 pads tocan el sonido elegido, de velocity 8 (pad 1) a 127 (pad 16), en escalones de ~8. `T` o `Esc` vuelven a los pads normales. Los pads muestran `vel N` y el header, `T · 16 vel`. En este modo las teclas mantenidas (M, B, N, ⌫) no aplican.

## Spec v2 · Fase 3 (delta)

- **D-132 · Polimetría con estado por fila.** Cada sonido tiene su fila con `{anchor, len, loops}`: dónde empezó la vuelta, cuánto dura (su `soundLength` en pasos de 1/16 o el largo del pattern) y cuántas vueltas lleva.
  - Un cambio de largo en vivo entra al terminar la vuelta actual de esa fila.
  - En un cambio de pattern o de escena, las filas suman las vueltas empezadas y arrancan de nuevo en el punto del cambio.
  - Las filas avanzan aunque estén muteadas.
  - Los pasos fuera del largo de la fila no suenan y en la grilla se ven atenuados.
- **D-133 · Contador de vueltas.** Probabilidad y condiciones usan el número de vuelta de la fila desde play. Se reinicia con Stop y ⇧Space, no con los cambios de pattern ni de escena (punto de falla 35). La seed de la probabilidad pasa a ser (pattern, vuelta de la fila, evento): sigue siendo reproducible en el export.
- **D-134 · Fill.** Se lee al programar, unos 100 ms antes de que suene: mantener `G` en PAD prende los pasos `fill` y calla los `notFill` desde el próximo evento programado. En el export, fill está apagado.
- **D-135 · Playhead por fila.** Cada semicorchea de la cola visual lleva la posición de las 16 filas (`phases`). La grilla marca con un recuadro el paso actual de cada fila con largo propio, por refs, sin re-render. La línea general sigue al largo del pattern.
- **D-136 · GENERAR.** `T` en STEP abre una sesión de preview: los parámetros viven en la UI y no tocan el proyecto hasta aplicar. Página: pulses, steps, rotate, velocity, humanize de velocity y de tiempo, probability y cond.
  - **Generador:** el algoritmo es Bjorklund con el primer golpe en el paso 1, y `rotate` corre el patrón a la derecha.
  - **Humanize:** el tiempo se corre hasta ±medio paso y la velocity varía ±%. Usa una seed fija por sesión y consume dos números por paso, así mover un parámetro no cambia el azar del resto.
  - **Aplicar:** `Mod ↵` reemplaza la fila y le fija el largo `steps` (o `null` si es el del pattern), en una sola entrada de undo. `T` o `Esc` cancelan.
  - **Tope:** `steps` va hasta los pasos del pattern.
- **D-137 · Largo por teclado.** `⇧↑`/`⇧↓` en STEP cambian el largo del sonido de a 1 paso, entre 1 y el largo del pattern; llegar al largo del pattern lo deja en `null`.
- **D-138 · Demo.** El shaker de PUNCH tiene 12 pasos contra el kick de 16 (vuelven a coincidir cada 3 compases). El clap room del final del compás 2 tiene `1:2`. Hay un redoble de snare (con ratchets) que solo suena con `G` mantenida.

## Spec v2 · Fase 4 (delta)

- **D-139 · Escalas y acordes.** Con escala, la fila de abajo de KEYS (A S D F G H J K L ; ') toca 11 grados seguidos desde la tónica de la octava actual (octava 3: C3 = 60, más la tónica). La fila de arriba queda apagada y en pantalla se ve deshabilitada. Con acorde, cada tecla toca la tríada o la séptima diatónica de su grado, apilando terceras de la escala; en las pentatónicas eso da acordes abiertos. Con escala en off y acorde prendido se usa mayor: el teclado pasa a tocar grados, como pide el spec. Ajustes de escala: mayor, menor, dórica, frigia, mixolidia, pentatónicas y blues.
- **D-140 · Teclas con varias notas.** Cada tecla guarda en el keydown las notas y voces que disparó, así el keyup las suelta aunque mientras tanto cambien la octava, la escala o el acorde (punto de falla 16). Con REC, cada nota del acorde se graba como un evento con su largo real.
- **D-141 · Arpegiador.** Es una clase hermana del note repeat: va alineado a la grilla del transporte y, con el transporte parado, usa un transporte propio al tempo.
  - **Modos:** up, down, up-down (sin repetir los extremos), random y tocado (en el orden en que se apretaron), con 1 a 3 octavas y un gate del 5 al 100 % del paso.
  - **Latch:** mantiene el acorde al soltar; la próxima tecla, con todo suelto, arranca otro.
  - **Cuándo se frena:** con blur, con la pestaña oculta y al salir de KEYS, aunque esté en latch.
  - **REC:** con REC y el transporte andando, cada nota del arpegio se graba por separado.
- **D-142 · Página KEYS.** `Q` en KEYS abre la página KEYS de los encoders (scale, root, chord, arp, rate, octaves, gate, latch). Esos ajustes viven en `project.keys`: se guardan con el proyecto pero no entran en el undo, como el tempo. El mini teclado del display marca la escala con puntos (la tónica, en color).

## Spec v2 · Fase 5 (delta)

- **D-143 · Chop.** El sampler suma la página CHOP: slices 4/8/16, modo iguales o por transientes, sensibilidad y destino (este grupo o el próximo grupo vacío). Esos ajustes viven en la UI, no en el sonido.
  - **Transientes:** se detectan por la suba de energía en dB entre ventanas de 512 muestras (salto de 256), con un umbral adaptativo (media + k·desvío, donde k baja con la sensibilidad) y un mínimo de 50 ms entre cortes. Se usan los N−1 cortes más fuertes; si hay menos, quedan menos slices.
  - **Preview:** el display la dibuja sobre la forma de onda (con caché, porque se pide en cada frame).
  - **Aplicar:** `Mod ↵` crea sonidos sampler que apuntan al mismo sample con otro `start`/`end` (one-shot), en una sola entrada de undo. Si va a pisar pads con sonido, el primer `Mod ↵` avisa y el segundo, dentro de 5 s, confirma. Un grupo destino vacío pasa a llamarse CHOP.
- **D-144 · Carril de velocity.** Ya distinguía los acentos (≥ 110) en tinta, en el carril y sobre la nota; queda igual.

## Spec v2 · Fase 6 (delta)

- **D-145 · Ducking por disparos.** Cada nota que suena de verdad (pads, KEYS, arpegiador, note repeat, pasos del secuenciador y el export offline) avisa al mixer, y cada destino que tiene ese sonido de fuente baja.
  - **Envolvente:** baja a `amount` con una rampa lineal de 3 ms y vuelve a 0 dB con una rampa exponencial (lineal en dB) que dura `release`. Va en el GainNode `duck` del canal, separado del `level` (punto de falla 29).
  - **Golpes encimados:** la envolvente también se lleva de forma analítica, así un golpe nuevo reprograma desde el valor actual sin `cancelAndHoldAtTime`, que no está en Firefox (punto de falla 5).
  - **Stop:** descarta los duckings programados a futuro y vuelve a 0 dB en 10 ms.
  - **Fuente muteada:** una fuente que no se escucha (mute, o solo de otro canal) no baja nada.
  - **Canal destino:** si el canal de un sonido destino todavía no existe, se crea con el primer golpe de la fuente, así el ducking ya está puesto si empieza a sonar en medio de la bajada.
- **D-146 · Página DUCK.** La capa FX suma DUCK al sonido (TIRA, DUCK, INS 1–3) y al grupo (DUCK, INS 1–3), con `duck` (off/on), `group` y `sound` (la fuente), `amount` (0 a −24 dB, por defecto −8) y `release` (20–600 ms, por defecto 160).
  - **Prender:** cualquier encoder de la página lo prende.
  - **Fuente por defecto:** el primer kick del proyecto que no sea el destino. Para un grupo, uno de otro grupo, porque si no el kick se bajaría a sí mismo. Entre esos, mejor uno que esté sonando.
  - **Apagar y prender:** vuelve con los últimos ajustes. Se recuerdan en memoria y no se guardan con el proyecto.
- **D-147 · Display del ducking.** Dibuja la curva de ganancia a lo largo de un compás del pattern actual de la fuente, con los golpes marcados abajo en el color de su grupo.
  - **Qué compás:** se dibuja el primero. Si la fila de la fuente es más corta, se repite adentro (polimetría). Los golpes del final del compás anterior siguen bajando el principio, y los ratchets no se dibujan.
  - **Marcas:** el `amount` va como línea punteada y el `release`, como un tramo desde el primer golpe.
  - **Con el transporte andando:** una barra y el texto "ahora" muestran la reducción que se escucha, y un cursor marca la semicorchea que suena.
  - **Cadena:** suma una fila DUCK. Las filas bajan a 15 px para que entren 8 en el canvas de 136 px.
- **D-148 · Vista MIX.** `\` rota GRID → PIANO ROLL → SONG → MIX. Muestra los 16 canales del grupo visible, el bus del grupo y el master.
  - **Canal de sonido:**
    - Arriba, el nombre (un click lo selecciona) y los chips de los inserts: un click abre su página en la capa FX y `⇧`+click hace bypass. El chip D abre la página DUCK y se pinta naranja si el ducking está prendido.
    - Debajo, barras de send A, send B y pan.
    - El fader va de −60 a +6 dB, lineal en dB: un arrastre de 150 px recorre todo el rango, `⇧` da ajuste fino y doble click vuelve a 0 dB.
    - Al lado del fader, un medidor de pico post-fader (−48 a 0 dB). La reducción del ducking cuelga en naranja desde arriba del medidor.
    - Abajo, el nivel en dB y M/S.
  - **Canales atenuados:** un canal que no se escucha por mute o solo se ve atenuado.
  - **Undo:** cada arrastre es una sola entrada de undo. Barras y fader responden a drag vertical, rueda y doble click, como los encoders.
  - **Bus del grupo:** inserts, ducking, pan, fader, medidor y M/S.
  - **Master:** inserts, accesos a SEND A/B, fader, medidor L/R y techo del limiter.
  - **Medidores:** AnalyserNodes de 1024 muestras (~21 ms: no pierden picos entre frames). Se crean solo mientras la vista está abierta y solo para canales que ya existen (no se crean canales para medir), y se sueltan al salir. Se actualizan por refs desde el loop visual (punto de falla 3).
- **D-149 · Lookahead del limiter.** El DynamicsCompressorNode del master retrasa toda la salida 6 ms; Chrome, Firefox y Safari heredan la misma implementación. Como corre todo por igual, no cambia el groove. Esos 6 ms se suman a la latencia que compensan la grabación en vivo (punto de falla 26) y al tiempo audible que sincroniza lo visual. Los tests de render lo tienen en cuenta.
- **D-150 · Demo con ducking.** El bajo FM (C4) baja −9 dB con el kick de PUNCH (B1) con 180 ms de release, y el acid (D1) baja −6 dB con el kick de BOOM (A1) con 140 ms.

## Spec v2 · Fase 7 (delta)

- **D-151 · Núcleo de los FX en vivo.** El DSP vive en `audio/live/liveCore.ts`, sin el AudioWorklet alrededor, así se prueba en Node. El worklet `seq-01-live` va en el punto `perform` (suma de grupos + retornos, antes de los inserts del master) y comparte módulo con los sintes.
  - **Buffer circular:** estéreo de 12 s, reservado una sola vez. Se escribe siempre, aunque no haya efectos: el stutter necesita lo anterior a la entrada y el reverse, el último tiempo.
  - **Crossfades:** 4 ms en cada borde (entrada, salida, vuelta de un fragmento). Al terminar, la salida vuelve a ser la entrada bit a bit; está probado para cada efecto.
  - **Stutter:** la primera pasada es la entrada misma, así entrar no salta. Al final de cada vuelta se funde con lo que venía justo antes del fragmento, que desemboca en su primera muestra: la vuelta no tiene salto ni baja de volumen.
  - **Reverse:** lee el último tiempo hacia atrás, en loop, con el mismo crossfade.
  - **Tape stop:** la velocidad baja lineal a 0 en 0,6 s, con interpolación lineal, y el volumen baja con la raíz de la velocidad (sin DC al quedar quieta). Al soltar vuelve en 120 ms mientras la salida vuelve a la entrada.
  - **Crusher:** 6 bits con sample & hold a ~8 kHz.
  - **Filtros:** un SVF (TPT) que barre en un compás. El LP va de 18 kHz a 250 Hz y el HP, de 20 Hz a 2,5 kHz, exponencial, con la resonancia subiendo. Al soltar vuelven al punto abierto en 250 ms.
  - **Varios a la vez:** dos voces de tiempo alcanzan para pasar de un stutter a un reverse con crossfade. El orden es tiempo → crusher → LP → HP.
- **D-152 · Cuantización, latch y throws.** La entrada va a la próxima semicorchea después de lo que se está escuchando (tiempo audible); con el transporte parado, enseguida. Si ese momento ya pasó en el contexto, entra en el próximo bloque. Igual el stutter usa el frame exacto de la semicorchea para saber dónde empieza el fragmento.
  - **Salida:** también va a la grilla, y nunca antes de que haya sonado una semicorchea.
  - **Latch:** `⇧`+tecla lo deja prendido. La misma tecla, con o sin `⇧`, lo apaga, y `⇧` mientras se mantiene la tecla lo pasa a latch. Al perder el foco se apagan los que no están en latch (punto de falla 16).
  - **Throws:** no pasan por el worklet: rampan en 5 ms el GainNode de la suma de grupos al envío (A reverb, B delay), así al soltar queda la cola. Nunca toman el master ni los retornos (punto de falla 31).
  - **Qué no tocan:** nada de esto pasa por el proyecto. No entra al undo, al autosave ni al export, que no tiene el worklet.
- **D-153 · Metrónomo después del limiter.** El click ahora entra después del limiter (como en los equipos), así el resampleo del master y los medidores no lo graban. Reemplaza la ruta de D-026. El click es corto y suave (pico 0,4), así que no hace falta otro limiter.
- **D-154 · Resampleo.** `⇧↵` abre el panel: fuente (master, o el bus de un grupo sin envíos), largo (1, 2, 4, 8 compases o libre) y destino (el primer pad vacío desde el grupo actual). `Mod ↵` arma.
  - **Cuándo graba:** arranca en el próximo compás. Con el transporte parado espera el play y graba desde el compás 1.
  - **Cortar y descartar:** `Mod ↵` lo corta en el próximo compás, una libre o una fija antes de tiempo. "Descartar", en el panel, lo tira.
  - **Topes:** una libre corta sola a los 64 s, y siempre se corta en `to` aunque nadie la frene (punto de falla 32).
  - **Transferencia:** el worklet `seq-01-capture` copia a buffers de 0,5 s y los pasa como Transferable. El hilo principal los copia y los devuelve a un pool de 6, así `process()` no reserva memoria. Si el pool se vacía, cuenta lo perdido.
  - **Guardado:** se guarda como WAV de 24 bits por el mismo camino que un archivo arrastrado, con el nombre `resample N`. Un `QuotaExceededError` de IndexedDB se avisa con un mensaje claro. Después selecciona el pad.
- **D-155 · Display en vivo.** Con FX en vivo prendidos, el display muestra el último en grande con su color, si está en latch o si todavía no entró, y una gráfica propia:
  - **stutter:** el fragmento (64 picos que manda el worklet al terminar la primera pasada) con el cursor de la vuelta;
  - **reverse:** una flecha que recorre el tiempo al revés;
  - **tape:** la curva de velocidad;
  - **crusher:** los escalones;
  - **filtros:** la respuesta con el corte actual;
  - **throws:** la suma de grupos yendo al bus y la cola.

  Mientras resamplea, el display muestra la espera o la forma de onda en rojo con el progreso. Es el rojo de REC, como pide §9. El header de los pads muestra el FX activo con su color.

## Spec v2 · Fase 9 (delta)

- **D-156 · Stems.** "Salida: STEMS" en el export arma un `.zip` con un WAV por grupo que suena en lo que se exporta: tiene que tener un pattern con eventos y ser audible (respeta mute y solo).
  - **Qué lleva cada stem:** el grupo solo, con sus envíos (reverb y delay), los inserts y el nivel del master, y sin el limiter. Los inserts del master quedan para que un EQ o un filtro en el master se mantengan. Un compresor o drive en el master hace que la suma no sea exacta; con el master plano los stems suman la mezcla sin limiter.
  - **Máscara de salida:** el solo no sale de cambiar el mute del proyecto sino de una máscara del mixer. Los demás grupos siguen sonando por dentro, así el ducking entre grupos se conserva (el bajo de C sigue bajando con el kick de B en su stem).
  - **Memoria y progreso:** se renderizan de a uno, cada uno se codifica y se suelta antes del próximo, y el progreso dice qué stem va (punto de falla 37). El zip va sin comprimir porque el WAV casi no comprime.
  - **Test:** en la escena house del demo, la suma de los stems difiere de la mezcla en menos de −60 dB.
- **D-157 · Formato compacto del link.** El JSON tal cual del demo comprimido pesaba 19 KB en base64, más que los 8 KB del spec, así que el link usa un formato propio (`seq-01-share`, v1):
  - **Fuera:** los ids (se regeneran; la song apunta a las escenas por índice) y los campos que valen lo de fábrica.
  - **Eventos:** van como tuplas `[sonido, tick, largo, nota, vel, prob, ratchet, cond]` sin la cola de valores por defecto.
  - **Parámetros:** se escriben solo cuando difieren del preset o del kit del mismo nombre (o de los defaults del modelo).
  - **Números:** se redondean a 4 decimales.

  Así, el demo queda en 2,8 KB y un proyecto nuevo en 1,5 KB. Si cambian los presets de fábrica, un link viejo abre con los nuevos valores de base.

- **D-158 · Abrir un link.** Lo que viene en la URL no es confiable (punto de falla 36). Se rechaza un payload que no sea base64url o que pase de 16 K caracteres. Se descomprime en streaming con un tope de 1 MB, que corta las bombas de descompresión. El JSON se expande al formato normal y pasa por `migrateProject`, que reconstruye campo por campo con rangos y tipos.
  - **Preview:** muestra nombre, tempo, patterns, escenas, song y grupos, con "abrir como proyecto nuevo": se guarda con un id propio y el abierto queda como estaba.
  - **Samples:** los pads que tenían samples llegan vacíos y la preview lo avisa (el link no lleva audio).
  - **El hash:** se borra de la URL apenas se lee, así recargar no vuelve a preguntar. Un link pegado en la misma pestaña (`hashchange`) también abre la preview.
  - **Copiar:** el link se copia desde Proyectos, con el ícono de cadena de cada proyecto. Si pasa de 8 KB, se ofrece el `.seq01.json`; si el portapapeles no deja, aparece el link para copiarlo a mano.

## Spec v3 · Fase 0 (delta)

- **D-159 · Schema v3 y MAIN propia.** `Sound.main` guarda la página MAIN propia como 8 ranuras con ids de parámetro, nunca índices. El spec la tipa como `string[]`; acá es `(string | null)[]`, con `null` para una ranura vacía. Sin ninguna ranura usada queda `null`, que es la MAIN del engine.
  - **Validación al cargar** (archivo, link o IndexedDB): solo quedan ids que existen en el schema del engine (los que ya no existen se vacían). Un id repetido se queda en la primera ranura.
  - **LADDER:** todavía no tiene schema (llega en la Fase 8), así que por ahora acepta ids con forma válida.
  - **Migración v2 → v3:** agrega `main: null` a cada sonido.
- **D-160 · LADDER y presets propios en el modelo.** El engine `ladder` ya existe en el modelo: un sonido LADDER se guarda, se valida y viaja en el link, pero no suena hasta que llegue su worklet en la Fase 8. El tipo `UserPreset` está definido; su store de IndexedDB llega con la biblioteca en la Fase 8. El link lleva la MAIN propia y los sonidos LADDER; los presets de LADDER como base de los parámetros llegan con ellos.
- **D-161 · Qué cambia de la v2 a la v3.** Solo cambian:
  - los campos del modelo de arriba;
  - el instrumento LADDER (§5.4) y su grupo G de fábrica;
  - la vista PANEL, la MAIN propia con `Mod+F` y los presets propios (Fase 8);
  - los puntos de falla 38–43.

  Las fases 1–7 no necesitan cambios. Los FX en vivo y el resampleo siguen en `audio/live/` y `audio/resample.ts`: la estructura del spec (`perform/`, `capture/`) es una sugerencia. «Moog» se suma a las marcas que no pueden aparecer; no hay ninguna mención.

## Spec v3 · Fase 8 (delta)

- **D-162 · Filtro ladder.** Es un ladder de 4 polos de retardo cero (TPT) con tanh por etapa y en la realimentación (punto de falla 38).
  - **Resolución:** cada tanh se linealiza alrededor del estado (la ganancia tanh(v)/v) y el lazo se resuelve exacto en cada muestra, sin el retardo de una muestra del modelo ingenuo.
  - **Saturación:** la de las etapas es suave y la de la realimentación, más fuerte. Así la amplitud de la autooscilación queda chica y el filtro no se desafina: con la resonancia al 100 % y key track al 100 % suena a ±3 cents en tres octavas (el test pide ±15).
  - **Resonancia:** `reso` 0–100 % va a k 0–4,4, así autooscila arriba del ~90 %. Se compensa la pérdida de graves con (1 + k/2).
  - **Pendientes:** cada una sale de una etapa (6/12/18/24 dB/oct).
  - **Límite de estabilidad:** si el estado se va de rango, el filtro se reinicia.
- **D-163 · La voz de LADDER.** Una sola voz a 2× (osciladores, mixer, drive, filtro, VCA y el lazo de feedback), que baja a 1× con un FIR de media banda de 63 taps (Kaiser, ~80 dB).
  - **Osciladores:** forma continua seno → triángulo → serrucho → cuadrada → pulso (del 50 % al 10 %), fundiendo formas vecinas. Llevan polyBLEP en los saltos y polyBLAMP en los quiebres, también en el reset del sync (punto de falla 40), con una muestra de retardo para poder corregir la anterior. El sub es una cuadrada que cambia en las vueltas del oscilador 1.
  - **Drive:** con antialiasing de primer orden (ADAA): baja ~14 dB el aliasing de la saturación.
  - **Aliasing medido:** el bass gordo con drive y feedback al máximo queda a −75 dB (C1) y −62 dB (C2); el triángulo, a −87 dB.
  - **Feedback:** la salida del VCA vuelve al mixer por un bloqueador de DC de 10 Hz y una tanh, con ganancia de lazo menor que 1 (punto de falla 39). La salida lleva otro bloqueador (5 Hz).
  - **Mono:** prioridad última, grave o aguda; las notas ligadas glidean sin retrigger.
  - **Duo:** las dos notas más recientes, la más grave en el osc 1; una tercera roba la más vieja. Con una sola nota, los dos osciladores la tocan, y al soltar una de dos la que queda no se mueve de oscilador (punto de falla 41). Solo la primera nota (con todo suelto) dispara las envolventes.
- **D-164 · Envolventes y modulación.** Delay → attack (curva analógica, hacia 1,3) → decay → sustain → release, por muestra.
  - **Loop:** mientras la nota está apretada repite delay → attack → decay. Cada etapa dura al menos 1 ms, así un loop con attack y decay en 0 nunca es un ciclo de duración cero (punto de falla 42): está probado 5 minutos.
  - **LFO:** dos, con tri, square, saw, ramp y s&h, rate libre o sincronizado y reset libre o con cada nota.
  - **MOD:** dos rutas, más vibrato (LFO 1 → pitch, ±1 st). Escalas al 100 %: pitch ±24 st, wave ±2 formas, cutoff ±6 octavas, reso, drive, feedback y noise ±100 %, rate del LFO 1 ±3 octavas y amp ×(1 + amt).
  - **Deriva:** `drift` mueve cada oscilador hasta ±15 cents con un paseo aleatorio lento.
- **D-165 · MAIN propia.** La primera página de los encoders es la MAIN cuando el sonido tiene una propia, o cuando el engine trae una de fábrica (LADDER: cutoff, reso, env amt, drive, wave 1, osc 2, feedback, a decay).
  - **Engines con página MAIN propia del schema:** en drums y sampler, si el sonido tiene MAIN propia, aquella pasa a llamarse DRUM o SAMPLER.
  - **Fijar con el teclado:** `Mod+F` toma el parámetro del encoder armado (solo de engine); `5–8` o `⇧5–8` eligen la ranura y `Esc` cancela. Si ya estaba, cambia de ranura. Al terminar, muestra la MAIN con ese encoder armado.
  - **Con el mouse:** se arrastra el nombre de un knob de la vista PANEL a una ranura, y la × de una ranura la vacía.
  - **Ranuras iniciales:** en un engine sin MAIN de fábrica, la propia arranca vacía.
- **D-166 · Vista PANEL, Comparar e Init.** `\` suma PANEL a la rotación y `Mod+E` salta a PANEL y vuelve a la vista anterior.
  - **Secciones:** salen del schema (LADDER usa su orden: OSC → MIX → FILTER, VOZ y SONIDO arriba; F-EG, A-EG, LFO y MOD abajo). La de la página activa toma los colores de los encoders, un click en un knob lo arma y cambia de página, y los knobs que están en la MAIN muestran su ranura.
  - **El preset:** es el propio con el mismo nombre del sonido, o el de fábrica. "Editado" compara parámetros y MAIN.
  - **Comparar:** intercambia dos lados (el preset y tus cambios). Lo que no suena queda guardado, incluso lo que se toque mientras se compara, así nada se pierde.
  - **Init:** pone los defaults del schema y la MAIN de fábrica del engine.
  - **Undo:** Comparar, Init y cargar un preset son una sola entrada de undo cada uno.
- **D-167 · Presets propios.** Viven en un store `presets` de IndexedDB (la base pasa a la versión 2) y se cargan al arrancar.
  - **Guardar preset:** `Mod ↵` en PANEL, o el botón, con nombre y etiquetas. Si ya hay uno propio con ese nombre y engine, lo reemplaza. El sonido toma el nombre del preset, así la vista PANEL lo reconoce.
  - **Browser:** PRESETS los lista marcados "tuyo", junto con los de fábrica (sumados los de LADDER), y permite exportar, borrar e importar.
  - **Cargar:** copia nombre, parámetros y MAIN en el sonido; nivel, envíos, tira e inserts no cambian.
  - **`.seq01preset.json`:** se valida como un link (punto de falla 43): engine, modelo, ids del schema, rangos (se recortan) y MAIN.
  - **El sampler:** no se guarda como preset, porque depende de su audio.
