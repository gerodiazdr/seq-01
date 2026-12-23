# Mapa de teclado por defecto

Las teclas se reconocen por **posición física** (`event.code`), así que el mapa es el mismo en QWERTY US y en el teclado español latino. Las etiquetas de esta tabla son las de US. La app muestra las del layout real cuando el navegador lo permite (Chrome y Edge): en español latino, por ejemplo, `;` es `Ñ` y `?` es `⇧ -`.

`Mod` = Cmd en Mac, Ctrl en Windows/Linux. Ningún atajo por defecto usa Alt.

> **Estado:** este es el mapa por defecto (`src/input/keymap.ts`). Cada atajo se puede cambiar en **Ajustes → Atajos de teclado** (`Mod+,`). El mapa del teclado, con los cambios del usuario, se ve con `?`.

## Contextos

- `global`: siempre activo (salvo con el foco en un campo de texto o durante una composición IME).
- `pad`, `keys`, `step`: según el modo de entrada. `Tab` / `Shift+Tab` rotan PAD → KEYS → STEP; `Esc` vuelve a PAD.

## Global

| Atajo                   | Acción                                                                                                                       | actionId                              |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| `Space`                 | Play / Stop                                                                                                                  | `transport.toggle`                    |
| `Shift+Space`           | Volver al compás 1 y reproducir                                                                                              | `transport.restart`                   |
| `Enter`                 | REC on/off (con count-in, si está activado)                                                                                  | `transport.rec`                       |
| `Shift+Enter`           | Panel de resampleo                                                                                                           | `resample.open`                       |
| `Shift+M`               | Metrónomo on/off                                                                                                             | `transport.metronome`                 |
| `Tab` / `Shift+Tab`     | Modo siguiente / anterior                                                                                                    | `mode.next` / `mode.prev`             |
| `Esc`                   | Volver a PAD, cerrar paneles, deseleccionar (paso, FX)                                                                       | `ui.escape`                           |
| `↑` / `↓`               | Sonido anterior / siguiente del grupo                                                                                        | `sound.prev` / `sound.next`           |
| `←` / `→`               | Página de parámetros anterior / siguiente                                                                                    | `page.prev` / `page.next`             |
| `` ` ``                 | Encoders: capa SONIDO ↔ FX                                                                                                   | `fx.layer`                            |
| `` Shift+` ``           | Alcance de la capa FX: sonido → grupo → master                                                                               | `fx.scope`                            |
| `\`                     | Vista: GRID → PIANO ROLL → SONG → MIX → PANEL                                                                                | `view.next`                           |
| `Mod+E`                 | Vista PANEL del sonido ↔ vista anterior                                                                                      | `view.panel`                          |
| `Mod+F`                 | Fijar el encoder armado en la MAIN propia (después `5–8` / `Shift+5–8` eligen la ranura; `Esc` cancela)                      | `main.assign`                         |
| `[` / `]`               | Grupo anterior / siguiente (A–H)                                                                                             | `group.prev` / `group.next`           |
| `,` / `.`               | Pattern anterior / siguiente (cuantizado si está sonando)                                                                    | `pattern.prev` / `pattern.next`       |
| `Shift+,` / `Shift+.`   | Escena anterior / siguiente (en modo song: entrada de la lista)                                                              | `scene.prev` / `scene.next`           |
| `-` / `=`               | BPM −1 / +1                                                                                                                  | `bpm.dec` / `bpm.inc`                 |
| `Shift+-` / `Shift+=`   | BPM −10 / +10                                                                                                                | `bpm.dec10` / `bpm.inc10`             |
| `/`                     | Tap tempo                                                                                                                    | `bpm.tap`                             |
| `5` `6` `7` `8`         | Armar el encoder 1–4                                                                                                         | `encoder.arm.1`…`encoder.arm.4`       |
| `Shift+5` … `Shift+8`   | Armar el encoder 5–8                                                                                                         | `encoder.arm.5`…`encoder.arm.8`       |
| `9` / `0`               | Bajar / subir el encoder armado                                                                                              | `encoder.dec` / `encoder.inc`         |
| `Shift+9` / `Shift+0`   | Bajar / subir el encoder armado (fino)                                                                                       | `encoder.decFine` / `encoder.incFine` |
| `Shift+N`               | Cambiar el rate de note repeat                                                                                               | `noteRepeat.nextRate`                 |
| `Shift+Backspace`       | Limpiar el pattern entero (se puede deshacer)                                                                                | `pattern.clear`                       |
| `Mod+Z` / `Mod+Shift+Z` | Undo / Redo                                                                                                                  | `edit.undo` / `edit.redo`             |
| `Mod+S`                 | Guardar el proyecto                                                                                                          | `project.save`                        |
| `Mod+Enter`             | Aplicar: generar, chop, armar el resampleo (o cortarlo en el compás); en la vista PANEL, sin nada en preview: Guardar preset | `edit.apply`                          |
| `Mod+D`                 | Duplicar el pattern                                                                                                          | `pattern.duplicate`                   |
| `Mod+C` / `Mod+V`       | Copiar / pegar el pattern (en STEP: los pasos seleccionados)                                                                 | `edit.copy` / `edit.paste`            |
| `?` (`Shift+/`)         | Mapa de teclado (abre y cierra)                                                                                              | `help.keymap`                         |
| `Mod+,`                 | Ajustes y editor de atajos                                                                                                   | `settings.open`                       |
| `Mod+O`                 | Proyectos                                                                                                                    | `projects.open`                       |
| `Mod+Shift+E`           | Exportar WAV                                                                                                                 | `export.open`                         |

Se permite la autorrepetición (`event.repeat`) en BPM y encoders; en pads y notas se ignora.

## PAD

La mano izquierda es la grilla 4×4. El pad 1 es el de abajo a la izquierda.

```
1  2  3  4     →  pads 13 14 15 16
Q  W  E  R     →  pads  9 10 11 12
A  S  D  F     →  pads  5  6  7  8
Z  X  C  V     →  pads  1  2  3  4
```

| Atajo                        | Acción                                                    | actionId                         |
| ---------------------------- | --------------------------------------------------------- | -------------------------------- |
| tecla                        | Dispara el pad (y lo graba si REC está activo)            | `pad.trigger.1`…`pad.trigger.16` |
| `Shift` + tecla              | Selecciona el pad sin dispararlo                          | `pad.select.1`…`pad.select.16`   |
| `T`                          | Modo 16 velocidades (el sonido elegido en los 16 pads)    | `pad.velocity16`                 |
| mantener `M` + tecla         | Mute del sonido                                           | `hold.mute`                      |
| mantener `B` + tecla         | Solo del sonido                                           | `hold.solo`                      |
| mantener `Backspace` + tecla | Borra en vivo los eventos del sonido en el pattern actual | `hold.erase`                     |
| mantener `N` + tecla         | Note repeat                                               | `hold.repeat`                    |
| mantener `G`                 | Fill: suenan los pasos `fill` y se callan los `notFill`   | `hold.fill`                      |

Mientras `M` o `B` están apretadas, los pads muestran el estado de mute/solo.

### FX en vivo (mano derecha)

Suenan sobre todo lo que sale (suma de grupos y retornos) mientras se mantiene la tecla. Entran y salen en la próxima semicorchea; con el transporte parado, enseguida. `Shift` + tecla los deja prendidos (latch) hasta volver a apretar la tecla. No se graban en el pattern ni salen en el export WAV: para capturarlos, resampleá el master (`Shift+Enter`).

```
 Y  U  I  O  P        tape stop · crusher · delay throw · reverb throw · reverse
 H  J  K  L  ;  '     stutter 1/4 · 1/8 · 1/16 · 1/32 · filtro LP · filtro HP
```

| Atajo                    | Acción                                                                      | actionId                          |
| ------------------------ | --------------------------------------------------------------------------- | --------------------------------- |
| mantener `Y`             | Tape stop: la cinta frena en ~0,6 s y al soltar vuelve rápido               | `live.tape`                       |
| mantener `U`             | Crusher: 6 bits a ~8 kHz sobre la mezcla                                    | `live.crusher`                    |
| mantener `I`             | Delay throw: la suma de grupos al send B; al soltar queda la cola           | `live.delayThrow`                 |
| mantener `O`             | Reverb throw: la suma de grupos al send A; al soltar queda la cola          | `live.reverbThrow`                |
| mantener `P`             | Reverse: el último tiempo, al revés                                         | `live.reverse`                    |
| mantener `H` `J` `K` `L` | Stutter de 1/4, 1/8, 1/16 y 1/32: repite el fragmento que empieza al entrar | `live.stutter4`…`live.stutter32`  |
| mantener `;` / `'`       | Filtro LP / HP: barre durante un compás y al soltar vuelve suave            | `live.lp` / `live.hp`             |
| `Shift` + tecla de FX    | El mismo efecto en latch (otra vez la tecla lo apaga)                       | `live.tape.latch`…`live.hp.latch` |

Si la pestaña pierde el foco, se apagan los que no están en latch.

## KEYS

El sonido seleccionado se toca cromático, con el layout de piano de los DAWs. Con una **escala** (página KEYS, `Q`), la fila de abajo toca 11 grados seguidos desde la tónica y la de arriba se apaga; con **acorde**, cada tecla toca la tríada o la séptima diatónica de su grado. El **arpegiador** arpegia lo que se mantiene, alineado a la grilla.

```
  W E   T Y U   O P
 A S D F G H J K L ; '
```

| Tecla | A   | W   | S   | E   | D   | F   | T   | G   | Y   | H   | U   | J   | K   | O    | L   | P    | ;   | '   |
| ----- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | ---- | --- | ---- | --- | --- |
| Nota  | C   | C#  | D   | D#  | E   | F   | F#  | G   | G#  | A   | A#  | B   | C+1 | C#+1 | D+1 | D#+1 | E+1 | F+1 |

| Atajo                | Acción                                                                 | actionId                            |
| -------------------- | ---------------------------------------------------------------------- | ----------------------------------- |
| tecla de nota        | Toca la nota (acordes en los sonidos polifónicos; en drums, transpone) | `keys.note.0`…`keys.note.17`        |
| `Z` / `X`            | Octava −1 / +1                                                         | `keys.octaveDown` / `keys.octaveUp` |
| `Q`                  | Página KEYS de los encoders: escala, tónica, acorde y arpegiador       | `keys.page`                         |
| `C` / `V`            | Velocity −10 / +10                                                     | `keys.velDown` / `keys.velUp`       |
| mantener `N` + notas | Note repeat                                                            | `hold.repeat`                       |
| mantener `G`         | Fill: suenan los pasos `fill` y se callan los `notFill`                | `hold.fill`                         |

## STEP

La grilla 4×4 son los 16 pasos del compás visible, en orden de lectura.

```
1  2  3  4     →  pasos  1  2  3  4
Q  W  E  R     →  pasos  5  6  7  8
A  S  D  F     →  pasos  9 10 11 12
Z  X  C  V     →  pasos 13 14 15 16
```

| Atajo                 | Acción                                                                              | actionId                            |
| --------------------- | ----------------------------------------------------------------------------------- | ----------------------------------- |
| tecla                 | Toggle del paso para el sonido seleccionado (con la VEL y la nota actuales)         | `step.toggle.1`…`step.toggle.16`    |
| `Shift` + tecla       | Selecciona el paso para editarlo con los encoders                                   | `step.select.1`…`step.select.16`    |
| `Shift+←` / `Shift+→` | Compás anterior / siguiente del pattern                                             | `step.barPrev` / `step.barNext`     |
| `Shift+↑` / `Shift+↓` | Largo del sonido elegido −/+ 1 paso (polimetría)                                    | `step.lengthDown` / `step.lengthUp` |
| `T`                   | GENERAR (euclídeo + humanize) para el sonido elegido; `Mod+↵` aplica, `Esc` cancela | `step.generate`                     |
| `Backspace`           | Borra los pasos del sonido seleccionado en este pattern                             | `step.clearSound`                   |

## Mouse

- **Encoders:** click = armar (anillo de su color) · drag vertical · rueda · `Shift` = ajuste fino · doble click = valor por defecto. Con foco: `PageUp`/`PageDown` (con `Shift`, fino), `Home`/`End`.
- **Pads:** click = disparar y seleccionar · `Shift`+click = solo seleccionar.

## Editor de atajos

- Click en «cambiar» → apretá la nueva combinación. `Esc` cancela; `⌫` deja la acción sin tecla.
- Si la combinación ya la usa otra acción del mismo contexto (o de global contra un modo), avisa y ofrece **Intercambiar**.
- «restablecer» vuelve una acción a su tecla por defecto; **Restablecer todo** vuelve al mapa de esta página.
- **Exportar / Importar JSON** lleva el keymap a otro navegador. Un archivo con conflictos o combinaciones reservadas se rechaza.
- Los cambios se guardan en este navegador.

## Combinaciones reservadas

El navegador o el sistema no dejan capturarlas y el editor no las acepta: `Mod+W`, `Mod+T`, `Mod+N`, `Mod+Q`, `Mod+L`, `Mod+R`, `Mod+Tab` (y sus variantes con `Shift`), `Mod+1`…`Mod+9`, `F5`, `F11`, `F12`; en Mac, además, `Cmd+H`, `Cmd+M`, `Cmd+Space` y `Cmd+Shift+3/4/5`. Tampoco se usa Alt (abre menús en Windows y escribe símbolos en Mac), ni Ctrl en Mac, ni la tecla Windows.

## Ghosting

Muchos teclados no registran ciertos acordes de 3 o más teclas a la vez. Es una limitación del hardware, no un error de SEQ-01.
