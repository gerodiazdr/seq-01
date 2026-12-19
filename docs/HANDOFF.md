# HANDOFF

Documento para retomar el trabajo en una sesión nueva sin contexto. Se actualiza al cierre de cada fase.

- **Spec:** el prompt de SEQ-01 v2 (fases 0–10 en su sección 11, puntos de falla en la 12). Reemplaza al spec v1 (SEQ-O1, fases 0–9), que ya estaba implementado entero.
- **Diseño:** `docs/design/` (copia del canvas "Pantallas de SEQ-01"; ver su README).
- **Decisiones:** `docs/DECISIONS.md` · **Teclado:** `docs/KEYMAP.md`.
- **Modo de trabajo:** el usuario pidió seguir de fase en fase sin frenar hasta que todo funcione. Solo se pide confirmación para acciones hacia afuera. El repo se publicó en GitHub con su OK; el deploy (Vercel) lo hace el usuario.

## Estado

| Fase                                  | Estado                                               |
| ------------------------------------- | ---------------------------------------------------- |
| 0 · Scaffold y sistema de diseño      | ✅ 2026-12-17                                        |
| 1 · Núcleo de audio y transporte      | ✅ 2026-12-17                                        |
| 2 · Drums, pads y modo PAD            | ✅ 2026-12-17                                        |
| 3 · Secuenciador                      | ✅ 2026-12-17                                        |
| 4 · FM4 y modo KEYS                   | ✅ 2026-12-18                                        |
| 5 · SUBTRACT, SAMPLER y piano roll    | ✅ 2026-12-18                                        |
| 6 · Efectos                           | ✅ 2026-12-18                                        |
| 7 · Editor de atajos                  | ✅ 2026-12-18                                        |
| 8 · Escenas, song, proyectos y export | ✅ 2026-12-18                                        |
| 9 · Pulido y deploy                   | ✅ 2026-12-18 (deploy en Vercel a cargo del usuario) |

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

Con Docker:

```bash
docker build -t seq-01 .
docker run --rm -p 8080:80 seq-01   # http://localhost:8080 (localhost cuenta como contexto seguro)
```

## Deploy en Vercel

El usuario lo sube a Vercel (D-122). `vercel.json` ya trae todo:

- build `npm run build` y salida `dist/`;
- fallback al `index.html`;
- caché larga para `/assets/`;
- las mismas cabeceras de seguridad y CSP que el nginx del Dockerfile.

Vercel da HTTPS solo, que es lo que exigen los AudioWorklet.

1. En Vercel: **Add New → Project**, importar `gerodiazdr/seq-o1` y dejar los valores que detecta (framework Vite). Node ≥ 22 sale de `engines`.
2. Deploy. Cada push a `main` genera un deploy nuevo; las ramas, previews.

Checklist después del deploy: abre por HTTPS, «apretá cualquier tecla» arranca el audio, suenan FM4 y SUBTRACT (worklet), exportar WAV funciona y la consola no muestra errores de CSP.

La imagen Docker (`Dockerfile` + `deploy/nginx.conf`) queda como alternativa para cualquier hosting de contenedores.

## Navegadores

Chrome y Edge son el target. Firefox y Safari andan, con estas degradaciones (detalle en D-119):

- Etiquetas de teclas en US: no hay `getLayoutMap`.
- En Firefox, el export no muestra el progreso.
- Safari puede suspender el audio: se reanuda con el próximo gesto.

## Arquitectura

```
src/
  audio/
    engine.ts            createEngine(ctx): master → limiter → destino, entrada de click, medidores (también offline)
    runtime.ts           el único AudioContext en vivo; cablea stores ↔ transporte, mixer, player, metrónomo
    mixer.ts             canal por sonido (inserts, level, pan, mute/solo, sends A/B) → bus por grupo
                         (inserts) → engine.input; buses de send A (reverb) y B (delay) → engine.input
    fx/                  efectos con schema (defs.ts), reverb con IR generada, FxSlotNode/InsertChain
                         (crossfade en bypass y cambio de tipo)
    player.ts            trigger(grupo, sonido, tiempo, velocity, semis): arma la voz y aplica choke/retrigger
    voices.ts            VoiceManager: choke groups, retrigger mono, cancelar lo futuro
    engines/drums/       23 modelos (models/*), voice.ts (VoiceBuilder, envolventes sin clicks, choke),
                         graph.ts (gráficas como datos), levels.ts (normalización a −6 dBFS), buffers, shapers
    scheduler/           timing (PPQ 96, TempoMap, swing), transport (lookahead), worker clock, cola visual
    song.ts              SongConductor: recorre la song y pide el cambio de escena en el tick exacto
    export/              render offline (mismo engine, por tramos con suspend) y codificador WAV
    params.ts            ParamSpec, normalización, formato, paginado
    testing/render.ts    helpers de render offline para los tests *.browser.test.ts
  state/
    projectModel.ts      tipos del proyecto (spec §3), fábricas, computeGates (mute/solo)
    project.ts           store del proyecto (Zustand + Immer) y acciones
    soundParams.ts       parámetros editables de un sonido (engine + canal) → encoders
    selection.ts         grupo/sonido seleccionados
    fxTarget.ts          qué parte de la cadena editan los encoders desde la pestaña FX
    keymap.ts            keymap del usuario (defaults + cambios, en localStorage)
    songActions.ts       escenas (guardar, renombrar, borrar, celdas) y lista de la song
    settings.ts          preferencias (count-in, cuantización, lanzamiento, note repeat, grilla)
    transport.ts, ui.ts  transporte (playing, BPM, swing, metrónomo) y UI (modo, selección, VEL, holds)
  presets/               kits BOOM / PUNCH / EXTRAS y proyecto de fábrica
  sequencer/song.ts      vuelta de escena y línea de tiempo de la song
  persistence/           IndexedDB, autosave, migraciones; library.ts: proyectos y archivos .seq01.json/.zip; legacy.ts: datos del nombre anterior
  input/                 keymap por defecto (datos), registro de acciones, KeyboardController (keyup,
                         holds, blur), acciones; keymapEdit (diferencias, conflictos, JSON),
                         reserved (combos bloqueados), layout (etiquetas con getLayoutMap)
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

## QA manual de la Fase 6

1. Escena house: el clap y el crash suenan con reverb, el rim y el bell con delay. En la escena electro, el acid tiene un poco de delay.
2. Pestaña FX del browser con el clap (grupo B, pad 5): click en SONIDO 1, encoder 1 (tecla `5`, después `0`/`9`) elige el efecto. Probar los 8: filter, drive, crusher, delay, reverb, chorus, eq3 y comp. El display muestra la cadena y la gráfica de cada uno, y la gráfica se mueve con los encoders.
3. Cambiar de efecto o activar el bypass (encoder 2) mientras suena: no hay clicks.
4. SENDS A: los encoders editan la reverb compartida. Girar decay o size mientras suena no corta la cola. SENDS B: el delay se sincroniza al tempo (cambiar el BPM).
5. La página MIX de un sonido (sin modo FX) tiene sendA y sendB: subirlos con un hi-hat y escuchar.
6. GRUPO y MASTER: un comp en un insert del grupo, un eq3 en el master. En la fila del limiter: nivel del master y techo.
7. `Esc` vuelve al sonido. `Mod+Z` deshace los cambios de efectos. Recargar: los efectos siguen ahí.

## QA manual de la Fase 7

1. `?` abre el mapa de teclado en el modo actual; las pestañas GLOBAL · PAD · KEYS · STEP cambian lo que hace cada tecla. Las etiquetas siguen tu teclado (en español latino: Ñ, ´, +). `Esc` o `?` lo cierran.
2. `Mod+,` (o el botón del teclado en la barra) abre los ajustes. «cambiar» en Metrónomo → apretar `M` → avisa que M es Mute en PAD → **Intercambiar**. Cerrar y probar: `M` es metrónomo y `⇧M` es mute mantenido.
3. Intentar `Cmd+W` (o `Ctrl+W`) en cualquier acción: mensaje de combinación reservada, la pestaña no se cierra. `Esc` cancela la captura sin cerrar los ajustes.
4. Desplegar «Disparar pads 1–16», cambiar el pad 1 a `G`: el pad muestra G y la tecla lo dispara. «restablecer» lo devuelve a Z.
5. Exportar JSON, Restablecer todo, Importar el archivo: vuelven los cambios. Importar un JSON cualquiera: mensaje de error y nada cambia.
6. Buscar «metro» o una tecla en el buscador; filtrar por contexto.
7. Grabación y lanzamiento: apagar el count-in y grabar (arranca directo); cambiar la cuantización de entrada y el lanzamiento.
8. Recargar: los atajos y los ajustes siguen ahí.

## QA manual de la Fase 8

1. Vista SONG: la matriz muestra qué pattern toca cada grupo en cada escena. Un click en una celda cambia el pattern; «+ escena» guarda lo que suena; doble click en el nombre lo renombra; abajo están «guardar lo que suena» y «borrar».
2. LISTA: modo SONG y Space. El display muestra los bloques de la song, la vuelta actual y lo que suena; las escenas cambian solas al final de cada entrada. `⇧.` salta a la entrada siguiente en el próximo compás. Al terminar, vuelve a empezar.
3. Armar una canción de 3 escenas (agregar, cambiar vueltas con − y +, mover y quitar entradas). `Mod+Z` deshace.
4. `Mod+⇧E`: exportar SONG a 24 bits / 48 kHz. El WAV dura lo que dice la ventana más la cola de los efectos y suena igual que en vivo, incluida la probabilidad (exportar dos veces da el mismo archivo). Probar también PATTERN, ESCENA y 16 bits / 44,1 kHz, y cancelar a mitad de camino.
5. `Mod+O`: proyectos. Nuevo proyecto, volver a abrir el demo, duplicar, renombrar (doble click o el lápiz) y borrar (pide confirmación y dice cuántos samples se van).
6. Exportar un proyecto con un sample (arrastrar un WAV a un pad) → baja un `.seq01.zip`. Borrar el proyecto, importar el zip (botón o arrastrando sobre la zona punteada): vuelve con el sample. Un proyecto sin samples baja un `.seq01.json`.
7. Importar un archivo cualquiera: mensaje claro y no cambia nada.

## QA manual de la Fase 9

1. Arranque: la onda respira; al apretar una tecla, el punto pasa a amarillo y la pantalla se apaga antes de que aparezca el dispositivo.
2. Display: cambiar de sonido, abrir un FX o elegir un paso hace un fundido corto entre vistas. Con `,`/`.` se ve 1,5 s el resumen del pattern.
3. Con el demo sonando 5 minutos: sin cortes ni saltos (ver también la pestaña en segundo plano).
4. Firefox y Safari: arrancar, tocar el demo, un acorde en KEYS (grupo C), exportar un WAV y recargar.
5. `docker build` y `docker run` como arriba: todo funciona y la consola no muestra errores de CSP.
6. Después del deploy en Vercel: el checklist de «Deploy en Vercel».

## Próximo paso

- El repo está en GitHub (público): https://github.com/gerodiazdr/seq-o1. El deploy en Vercel lo hace el usuario.
- QA manual de las fases en Chrome y una pasada a mano en Safari real.
- Ideas fuera de la v1 (spec §13): parameter locks, MIDI, grabación de audio y compases distintos de 4/4.
