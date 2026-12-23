# HANDOFF

Documento para retomar el trabajo en una sesión nueva sin contexto. Se actualiza al cierre de cada fase.

- **Spec:** el prompt de SEQ-01 v3 (fases 0–10 en su §11, puntos de falla en la §12). Suma a la v2 el instrumento LADDER, la vista PANEL, la MAIN propia y los presets propios. Se implementó como delta sobre la v2, que a su vez fue delta sobre la v1. El spec no está en el repo porque nombra marcas de terceros.
- **Diseño:** `docs/design/` (copia del canvas «Pantallas de SEQ-01»; ver su README).
- **Decisiones:** `docs/DECISIONS.md` (D-001…D-122 de la v1, D-123…D-158 de la v2, D-159…D-167 de la v3) · **Teclado:** `docs/KEYMAP.md`.
- **Modo de trabajo:** el spec pide frenar al final de cada fase y esperar el OK del usuario. Solo se pide confirmación para las acciones hacia afuera (push, deploy). El deploy en Vercel lo hace el usuario.

## Estado

Spec v3 completo el 2026-12-23. Cada fase cerró con typecheck, lint, formato y tests en verde (463 tests: unitarios en Node y de audio en Chrome) y `npm run build` OK. Cada commit se verificó solo, en un worktree aislado.

| Fase (spec v3)                                                           | Estado                                                       |
| ------------------------------------------------------------------------ | ------------------------------------------------------------ |
| 0 · Scaffold y schema (v3: MAIN propia, LADDER, presets propios)         | ✅ 2026-12-22                                                |
| 1–7 · Audio, drums, secuenciador, FM4, SUBTRACT, efectos, FX en vivo     | ✅ de la v2; la v3 no las cambia                             |
| 8 · LADDER, vista PANEL, MAIN propia, presets propios y editor de atajos | ✅ 2026-12-23                                                |
| 9 · Escenas, song, proyectos, export, stems y link                       | ✅ 2026-12-23 (repaso: export, stems y link con LADDER)      |
| 10 · Pulido y deploy                                                     | ✅ 2026-12-23 (performance y navegadores con LADDER sonando) |

Repo público en GitHub: https://github.com/gerodiazdr/seq-01 (rama `main`).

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

En desarrollo, `window.__seq` expone el runtime de audio y `window.__stores` los stores.

Con Docker:

```bash
docker build -t seq-01 .
docker run --rm -p 8080:80 seq-01   # http://localhost:8080 (localhost cuenta como contexto seguro)
```

## Deploy en Vercel

El usuario lo sube a Vercel (D-122). `vercel.json` ya trae:

- el build `npm run build` y la salida `dist/`;
- el fallback al `index.html`;
- la caché larga para `/assets/`;
- las mismas cabeceras de seguridad y CSP que el nginx del Dockerfile.

Vercel da HTTPS solo, que es lo que exigen los AudioWorklet (FM4, SUBTRACT, LADDER, crusher, FX en vivo y resampleo).

1. En Vercel: **Add New → Project**, importar el repo de GitHub y dejar lo que detecta (framework Vite). Node ≥ 22 sale de `engines`.
2. Deploy. Cada push a `main` genera un deploy nuevo y las ramas, previews.

Después del deploy, revisar:

- abre por HTTPS;
- «apretá cualquier tecla» arranca el audio;
- suenan FM4, SUBTRACT y LADDER (grupo G);
- un FX en vivo (`K` con el demo sonando) y un resampleo funcionan;
- la vista PANEL (`Mod+E`) y Guardar preset funcionan;
- exportar WAV funciona;
- abrir un link de proyecto (`#p=…`) muestra la preview;
- la consola no muestra errores de CSP.

La imagen Docker (`Dockerfile` + `deploy/nginx.conf`) queda como alternativa para cualquier hosting de contenedores.

## Navegadores

Chrome y Edge son el target. Firefox y Safari andan; se probaron con el Playwright del proyecto (Firefox y WebKit): arrancan, suenan con los worklets (LADDER incluido), y el stutter, el ducking, el resampleo (1 compás exacto), el link, la vista PANEL y los presets propios funcionan, sin errores en consola. Degradaciones (D-119):

- Etiquetas de teclas en US: no hay `getLayoutMap`.
- En Firefox el export (y los stems) no muestran progreso: no hay `suspend()` en el contexto offline.
- Safari puede suspender el audio: se reanuda con el próximo gesto.
- Sin AudioWorklet (HTTP plano), no hay sintes, crusher, FX en vivo de audio ni resampleo; los throws siguen andando.

## Performance

Medido con Playwright en Chrome con el demo sonando: 60 fps estables (p95 16,7 ms), sin tareas largas y sin saltos del scheduler en todos los escenarios.

| Escenario                                         | Resultado |
| ------------------------------------------------- | --------- |
| GRID y MIX con medidores                          | 60 fps    |
| MIX con stutter y filtro en vivo                  | 60 fps    |
| Breakdown con el drone de LADDER y la vista PANEL | 60 fps    |
| PANEL con stutter y filtro en vivo                | 60 fps    |
| KEYS con LADDER en duo                            | 60 fps    |
| Heap de JS                                        | ~25 MB    |

Una voz de LADDER (osciladores, filtro y feedback a 2×) cuesta ~3 % de un núcleo: se renderiza entre 32 y 38 veces más rápido que el tiempo real.

## Arquitectura

```
src/
  audio/
    engine.ts            createEngine(ctx): suma de grupos + retornos → perform (FX en vivo) → inserts del master
                         → level → limiter → salida; click después del limiter; medidores (también offline)
    runtime.ts           el único AudioContext en vivo; cablea stores ↔ transporte, mixer, player, FX en vivo, resampleo
    mixer.ts             canal por sonido (tira, inserts, ducking, level/pan, envíos A/B) → bus por grupo (inserts,
                         ducking) → suma; throws suma → envíos; retornos después de la suma; máscara de stem; medidores
    strip.ts             tira fija: filtro de un knob (LP + HP en serie) y drive con crossfade
    duck.ts              envolvente de ducking por disparos, analítica (sin cancelAndHoldAtTime)
    live/                liveCore.ts (DSP de los FX en vivo, probado en Node) y liveFx.ts (cuantización, latch, throws)
    resample.ts          captura del master o de un grupo por compases, en tandas Transferable
    engines/schema.ts    el schema de parámetros de cada engine (encoders, PANEL, MAIN propia, validación)
    engines/ladder/      LADDER: params (schema y MAIN de fábrica), dsp (decimador, osciladores BLEP/BLAMP,
                         ladder TPT, envolvente con loop, LFO, ADAA) y core (voz mono/duo, glide, MOD)
    engines/synth/       worklet de FM4, SUBTRACT, LADDER, crusher, FX en vivo y captura (synth.worklet.ts)
    engines/drums/       24 modelos, voces, gráficas y normalización
    sequencer.ts         filas con largo propio (polimetría), condiciones, fill, grabación
    arp.ts, noteRepeat.ts arpegiador y note repeat alineados a la grilla (o con transporte propio)
    chop.ts              cortes iguales o por transientes
    export/              render offline (mismo engine, stems) y codificador WAV
    scheduler/           timing (PPQ 96, TempoMap, swing), transport (lookahead), worker clock, cola visual
  presets/               kits, presets de FM4, SUBTRACT y LADDER, proyecto de fábrica y demo; factory.ts: de qué
                         preset salió un sonido (base del link y de la marca "editado")
  sequencer/             condiciones, euclídeo (Bjorklund), GENERAR, escalas y acordes, song
  state/                 proyecto (Zustand + Immer), UI, selección, capa FX (fxTarget), KEYS, chop, resampleo, link,
                         MAIN propia (mainActions) y presets (presetActions: Comparar, Init, guardar, cargar)
  persistence/           IndexedDB (v2: proyectos, samples, meta y presets), autosave, migraciones v1 → v3
                         (migrate.ts valida campo por campo), library.ts (proyectos y archivos), share.ts (link #p=),
                         userPresets.ts (presets propios y .seq01preset.json), legacy.ts (datos de SEQ-O1)
  input/                 keymap por defecto (datos), acciones, KeyboardController, editor de atajos
  ui/                    componentes, vistas (MIX, PANEL, display de LADDER, FX en vivo y resampleo, paneles),
                         loop visual
```

Flujo de un golpe en vivo: tecla o click → `pressPad` → `player.trigger(…, ctx.currentTime)` → el mixer dispara el ducking de los destinos + `flashPad`. Flujo de un FX en vivo: tecla → `LiveFx.press` → próxima semicorchea del tiempo audible → mensaje con timestamp al worklet `seq-01-live` (o rampa del throw). Flujo de `Mod+F`: encoder armado → `startMainAssign` → `5–8` / `⇧5–8` → `chooseMainSlot` → `sound.main` (un undo).

## Problemas conocidos y notas

- La pestaña en segundo plano solo se puede verificar a mano: Playwright no oculta la página.
- El limiter (`DynamicsCompressor`) retrasa la salida 6 ms. Se compensa en el tiempo audible y en la grabación en vivo (D-149).
- Los sonidos se calibraron con mediciones (picos, frecuencias, largos, aliasing); el carácter final se ajusta a oído.
- Ghosting: algunos teclados no registran tres o más teclas a la vez (por ejemplo, pads con una mano y FX con la otra). No es un bug; está en el mapa de teclado.
- Si cambian los presets o kits de fábrica, un link viejo abre con los valores nuevos de base (D-157).
- La vista PANEL reconoce el preset de un sonido por su nombre: si se renombra el sonido, deja de mostrar el preset (y la marca "editado").

## QA manual (spec v3)

Lo que pide cada fase del spec (§11), para probar a mano en Chrome. Todo arranca con el demo: Proyectos → nuevo, o borrar los datos del sitio.

**Fase 0 · schema v3**

1. Los proyectos guardados con versiones anteriores abren igual (se migran solos) y suenan igual.

**Fase 2 · tira, capa FX y 16 velocidades**

1. Con el kick de PUNCH (B1): `` ` `` pasa los encoders a la capa FX (página TIRA). Girar `filter` de lowpass a highpass mientras suena: no hay clicks. `drive` satura y entra sin saltos.
2. Los chips del panel SONIDO (`tira · INS 1–3`) abren su página; `⇧`+click hace bypass de un insert.
3. `T` en PAD: el sonido elegido ocupa los 16 pads, de suave a fuerte. `T` o `Esc` vuelven.

**Fase 3 · polimetría, condiciones, fill y GENERAR**

1. Space: el shaker de 12 pasos (B15) se desfasa contra el kick y vuelve a coincidir cada 3 compases. En la grilla, su fila tiene su propio playhead.
2. El clap room (B6) del compás 2 suena una vuelta sí y una no (`1:2`). Con `G` mantenida entra el redoble de snare.
3. STEP (`Tab` dos veces), `T`: GENERAR. 5 en 8 con los encoders, `Mod ↵` lo aplica; un solo `Mod+Z` lo deshace.

**Fase 4 · KEYS**

1. KEYS con el bajo FM (C4), `Q`: escala menor, tónica A. La fila de abajo no tiene notas falsas y la de arriba se apaga.
2. Acorde en tríadas: cada tecla toca la tríada de su grado. El arpegiador en 1/16 con el transporte andando queda en la grilla. Cambiar de pestaña lo corta, aunque esté en latch.

**Fase 5 · chop**

1. Arrastrar un break a un pad vacío (grupo F). En la página CHOP elegir 16 slices por transientes: la preview se ve en el display. `Mod ↵` (dos veces si pisa pads) reparte las slices. Se tocan en los pads y un `Mod+Z` deshace todo.

**Fase 6 · ducking y MIX**

1. Escena house: el bajo FM baja con cada kick de PUNCH. Con el bajo elegido, `` ` `` y `→` hasta DUCK: la curva muestra los golpes de la fuente y la reducción en vivo.
2. `\` hasta MIX: los 16 canales del grupo, su bus y el master. Faders, pan, envíos, M/S y los chips de inserts responden, y el medidor del bajo muestra la reducción en naranja.
3. El demo con efectos no satura el master: el medidor no llega al rojo.

**Fase 7 · FX en vivo y resampleo**

1. Con el demo sonando, mantener `K` (stutter 1/16): entra en la próxima semicorchea, repite y al soltar vuelve sin click. Probar `Y` (tape stop), `P` (reverse), `U` (crusher) y `;` / `'` (filtros).
2. `⇧Y`: el tape stop queda en latch, y `Y` otra vez lo apaga. Con `I` / `O` (throws), al soltar queda la cola del delay o de la reverb.
3. `⇧↵`: resampleo de 4 compases del master, `Mod ↵`. Durante la grabación, un stutter en el medio. El resultado queda en el primer pad vacío: se toca y se puede chopear.

**Fase 8 · LADDER, PANEL, MAIN propia, presets y atajos**

1. Grupo G, pad 1 «bass gordo» en KEYS: suena gordo. Con drive y feedback al máximo ensucia y engorda, sin pitidos agudos que no son de la nota (aliasing) ni clicks.
2. «perc ladder», o cualquiera con `reso` y `key track` al 100 %: el filtro silba afinado; las notas del teclado dan las alturas correctas.
3. «lead duo»: dos teclas (cada oscilador toca una, comparten el filtro, sin clicks); una tercera roba la más vieja; soltar una no hace saltar ni volver a disparar a la otra.
4. «drone en loop»: la F-EG en loop corre mientras se mantiene la nota; dejarlo 5 minutos con el breakdown sonando. La página F-EG del display dibuja el loop.
5. `Mod+E`: vista PANEL con todas las páginas. Un click en un knob lo arma y salta a su página; los knobs de la MAIN muestran su número.
6. Solo con el teclado: `→` hasta MIX, `⇧6` (feedback), `Mod+F`, `⇧6`: feedback queda en la ranura 6. `Mod ↵` (Guardar preset), un nombre, `↵`. En un proyecto nuevo, el preset aparece en PRESETS como «tuyo»; doble click en un pad: vuelve con su MAIN.
7. PANEL: tocar un knob (aparece «editado»); Comparar alterna con el preset sin perder los cambios; Init lleva todo al default. Exportar e importar un `.seq01preset.json`; un archivo cualquiera da un mensaje claro.
8. `Mod+,`: todas las acciones (capa FX, vista, PANEL, fijar en MAIN, resampleo, FX en vivo) aparecen con las teclas de tu teclado. Remapear una, probar un conflicto (ofrece intercambiar) y un combo reservado (`Cmd+W`, que lo bloquea). Exportar, restablecer e importar el JSON. `?` muestra la mano derecha en violeta (FX en vivo).

**Fase 9 · export, stems y link**

1. Armar una song de 3 escenas y exportarla a WAV (`Mod+⇧E`): suena igual que en vivo, con la probabilidad, las condiciones y el drone de LADDER en el breakdown.
2. Exportar la escena house en STEMS: baja un `.zip` con un WAV por grupo. Sumados en un editor, suenan como la mezcla.
3. En Proyectos (`Mod+O`), el ícono de cadena copia el link. Al abrirlo en otra ventana aparece la preview, y «abrir como proyecto nuevo» lo agrega sin pisar el abierto.

**Fase 10 · pulido y navegadores**

1. El demo con la vista MIX o PANEL y FX en vivo corre fluido (ver «Performance»).
2. Firefox y Safari: arrancar, tocar el demo, LADDER, un FX en vivo, la vista PANEL y exportar.
3. Después del deploy: el checklist de «Deploy en Vercel».

## Próximo paso

- QA manual de la lista de arriba en Chrome y una pasada a mano en Safari real.
- Fuera de alcance (spec §13): parameter locks, MIDI, grabación desde el micrófono, compases distintos de 4/4, mobile.
