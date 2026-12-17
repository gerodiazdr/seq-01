# Mapa de teclado por defecto

Las teclas se reconocen por **posición física** (`event.code`), así que el mapa es el mismo en QWERTY US y en el teclado español latino. Las etiquetas de esta tabla son las de US; la app muestra las del layout real cuando el navegador lo permite (Fase 7).

`Mod` = Cmd en Mac, Ctrl en Windows/Linux. Ningún atajo por defecto usa Alt.

> **Estado:** el keymap completo ya existe como datos (`src/input/keymap.ts`) y el registro de acciones funciona desde la Fase 1. Hoy responden solo los atajos de **transporte y tempo** (`Space`, `Shift+Space`, `Shift+M`, `-`, `=`, `Shift+-`, `Shift+=`, `/`). El resto se conecta en la Fase 2 (globales + PAD), la Fase 3 (STEP) y la Fase 4 (KEYS). Este archivo se mantiene al día con el código.

## Contextos

- `global`: siempre activo (salvo con el foco en un campo de texto o durante una composición IME).
- `pad`, `keys`, `step`: según el modo de entrada. `Tab` / `Shift+Tab` rotan PAD → KEYS → STEP; `Esc` vuelve a PAD.

## Global

| Atajo                   | Acción                                                       | actionId                              |
| ----------------------- | ------------------------------------------------------------ | ------------------------------------- |
| `Space`                 | Play / Stop                                                  | `transport.toggle`                    |
| `Shift+Space`           | Volver al compás 1 y reproducir                              | `transport.restart`                   |
| `Enter`                 | REC on/off (con count-in, si está activado)                  | `transport.rec`                       |
| `Shift+M`               | Metrónomo on/off                                             | `transport.metronome`                 |
| `Tab` / `Shift+Tab`     | Modo siguiente / anterior                                    | `mode.next` / `mode.prev`             |
| `Esc`                   | Volver a PAD, cerrar paneles, deseleccionar                  | `ui.escape`                           |
| `↑` / `↓`               | Sonido anterior / siguiente del grupo                        | `sound.prev` / `sound.next`           |
| `←` / `→`               | Página de parámetros anterior / siguiente                    | `page.prev` / `page.next`             |
| `[` / `]`               | Grupo anterior / siguiente (A–H)                             | `group.prev` / `group.next`           |
| `,` / `.`               | Pattern anterior / siguiente (cuantizado si está sonando)    | `pattern.prev` / `pattern.next`       |
| `Shift+,` / `Shift+.`   | Escena anterior / siguiente                                  | `scene.prev` / `scene.next`           |
| `-` / `=`               | BPM −1 / +1                                                  | `bpm.dec` / `bpm.inc`                 |
| `Shift+-` / `Shift+=`   | BPM −10 / +10                                                | `bpm.dec10` / `bpm.inc10`             |
| `/`                     | Tap tempo                                                    | `bpm.tap`                             |
| `5` `6` `7` `8`         | Armar el encoder 1–4                                         | `encoder.arm.1`…`encoder.arm.4`       |
| `Shift+5` … `Shift+8`   | Armar el encoder 5–8                                         | `encoder.arm.5`…`encoder.arm.8`       |
| `9` / `0`               | Bajar / subir el encoder armado                              | `encoder.dec` / `encoder.inc`         |
| `Shift+9` / `Shift+0`   | Bajar / subir el encoder armado (fino)                       | `encoder.decFine` / `encoder.incFine` |
| `Shift+N`               | Cambiar el rate de note repeat                               | `noteRepeat.nextRate`                 |
| `Shift+Backspace`       | Limpiar el pattern entero (se puede deshacer)                | `pattern.clear`                       |
| `Mod+Z` / `Mod+Shift+Z` | Undo / Redo                                                  | `edit.undo` / `edit.redo`             |
| `Mod+S`                 | Guardar el proyecto                                          | `project.save`                        |
| `Mod+D`                 | Duplicar el pattern                                          | `pattern.duplicate`                   |
| `Mod+C` / `Mod+V`       | Copiar / pegar el pattern (en STEP: los pasos seleccionados) | `edit.copy` / `edit.paste`            |
| `?` (`Shift+/`)         | Overlay con el mapa de teclado                               | `help.keymap`                         |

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
| mantener `M` + tecla         | Mute del sonido                                           | `hold.mute`                      |
| mantener `B` + tecla         | Solo del sonido                                           | `hold.solo`                      |
| mantener `Backspace` + tecla | Borra en vivo los eventos del sonido en el pattern actual | `hold.erase`                     |
| mantener `N` + tecla         | Note repeat                                               | `hold.repeat`                    |

Mientras `M` o `B` están apretadas, los pads muestran el estado de mute/solo.

## KEYS

El sonido seleccionado se toca cromático, con el layout de piano de los DAWs.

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
| `C` / `V`            | Velocity −10 / +10                                                     | `keys.velDown` / `keys.velUp`       |
| mantener `N` + notas | Note repeat                                                            | `hold.repeat`                       |

## STEP

La grilla 4×4 son los 16 pasos del compás visible, en orden de lectura.

```
1  2  3  4     →  pasos  1  2  3  4
Q  W  E  R     →  pasos  5  6  7  8
A  S  D  F     →  pasos  9 10 11 12
Z  X  C  V     →  pasos 13 14 15 16
```

| Atajo                 | Acción                                                                      | actionId                         |
| --------------------- | --------------------------------------------------------------------------- | -------------------------------- |
| tecla                 | Toggle del paso para el sonido seleccionado (con la VEL y la nota actuales) | `step.toggle.1`…`step.toggle.16` |
| `Shift` + tecla       | Selecciona el paso para editarlo con los encoders                           | `step.select.1`…`step.select.16` |
| `Shift+←` / `Shift+→` | Compás anterior / siguiente del pattern                                     | `step.barPrev` / `step.barNext`  |
| `Backspace`           | Borra los pasos del sonido seleccionado en este pattern                     | `step.clearSound`                |

## Mouse

- **Encoders:** click = armar (anillo de su color) · drag vertical · rueda · `Shift` = ajuste fino · doble click = valor por defecto. Con foco: `PageUp`/`PageDown` (con `Shift`, fino), `Home`/`End`.
- **Pads:** click = disparar y seleccionar · `Shift`+click = solo seleccionar.

## Combinaciones reservadas

El navegador o el sistema no dejan capturarlas; el editor de atajos (Fase 7) las bloquea: `Mod+W`, `Mod+T`, `Mod+N`, `Mod+Q`, `Mod+Shift+T`, `Mod+Shift+N`, `Ctrl+Tab`, `Mod+1`…`Mod+9`, `F11`, entre otras.

## Ghosting

Muchos teclados no registran ciertos acordes de 3 o más teclas a la vez. Es una limitación del hardware, no un error de SEQ-O1.
