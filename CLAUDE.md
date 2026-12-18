# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Idioma

Trabajar todo en español: respuestas, comentarios, mensajes de commit y textos visibles en la interfaz del juego (p. ej. "Reiniciar", "Puntuación", "PAUSA").

## Ejecución

Proyecto de Tetris en JavaScript vanilla + Canvas 2D. No hay `package.json`, bundler, transpilador, linter ni tests: no hay nada que instalar ni compilar.

```bash
start index.html             # abrir directamente en Windows
python -m http.server 8000   # o servir estáticamente y abrir http://localhost:8000
```

Para verificar cambios hay que abrir el juego en el navegador y jugarlo.

## Arquitectura

Tres archivos: `index.html` (DOM y dos `<canvas>`), `style.css` (tema oscuro) y `game.js` (toda la lógica, script clásico en modo `'use strict'`, sin módulos).

Puntos clave de `game.js` que requieren leer varias partes para entenderse:

- **Estado global mutable**: `board`, `current`, `next`, `score`, `lines`, `level`, `paused`, `gameOver`, `lastTime`, `dropAccum`, `dropInterval`, `animId`, `ignoreRepeat`, `started`, `combo`, `maxCombo`, `pendingRecord` son variables de nivel superior que `init()` reinicia. `startLevel` (nivel inicial elegido en el menú de pausa) **no** lo reinicia `init()`: se aplica en la siguiente partida. Los botones "Reiniciar"/"Jugar" (overlay y menú de pausa) llaman a `startGame()`, que guarda el récord pendiente y llama a `init()`.
- **Codificación de piezas y colores**: el índice de tipo (1–7) se usa a la vez como índice en `PIECES`, valor de las celdas de la forma, valor guardado en `board` y índice en `colors` de cada skin. `0` = celda vacía. Añadir o reordenar piezas exige mantener alineados `PIECES` y **todas** las `SKINS[k].colors` (y el `* 7` de `randomPiece`).
- **Skins**: `SKINS` define por skin `colors` y `draw(context, px, py, size, color)`; `drawBlock()` delega en la skin activa (`skin`). `applySkin(id)` valida el id, pone `data-skin` en `<html>` (CSS puede sobrescribir `--board-bg`/`--grid`), guarda en `localStorage` (`tetris-skin`) y llama a `refreshCanvasColors()`, que relee las variables CSS y redibuja (compartida con `applyTheme`). Skin y tema oscuro/claro son independientes; las reglas `[data-skin]` de `style.css` van tras las de tema para ganar en la cascada.
- **Ciclo de vida de una pieza**: `spawn()` mueve `next` → `current` y genera una nueva `next`; si la pieza recién generada colisiona se llama a `endGame()`. Al fijar una pieza siempre se recorre `lockPiece()` → `merge()` → `clearLines()` → `spawn()`.
- **`collide(shape, ox, oy)`** es el único chequeo de colisión; lo usan movimiento, rotación (con wall kicks `[0,-1,1,-2,2]` en `tryRotate`), caída, `ghostY()` y la detección de game over. Permite `y < 0` (filas por encima del tablero).
- **Bucle de juego**: `loop(ts)` con `requestAnimationFrame` acumula `dt` en `dropAccum` y baja la pieza al superar `dropInterval`; redibuja todo el tablero cada frame. Pausa y game over usan `cancelAnimationFrame(animId)`.
- **Overlay y menú de pausa**: `showOverlay('start' | 'pause' | 'gameover')` fija título, texto y qué se ve (`#pause-menu` / `#controls-view` / `#restart-btn` / formulario de nombre / tabla de récords; en pausa no se muestran récords ni el botón "Reiniciar" del overlay); `hideOverlay()` lo oculta y quita el foco de sus botones. `P`/`Escape` llaman a `togglePause()` → `pause()` / `resume()` (o vuelven del submenú de controles). Con `paused || gameOver` el listener de teclado no toca la pieza; tras `resume()`/`init()`, `ignoreRepeat` descarta autorrepeticiones de teclas mantenidas hasta una pulsación nueva.
- **Nivel y velocidad** se fijan en `init()` (`level = startLevel`) y se recalculan solo en `clearLines()`: nivel = `startLevel + floor(lines/10)`, `dropInterval = speedFor(level) = max(100, 1000 − (level−1)·90)`.
- **HUD**: `updateHUD()` se llama tras cada tecla y al limpiar líneas; `drawNext()` se llama en cada `spawn()`.
- **Pantalla de inicio**: al cargar se llama a `showStartScreen()` (no a `init()`); `started` es `false` hasta pulsar "Jugar"/`Enter` (`startGame()` → `init()`), y mientras tanto el teclado y la pausa se ignoran.
- **Visibilidad en el overlay**: el formulario de nombre, el mensaje y la tabla de récords se ocultan con la clase `hidden`; `#pause-menu`, `#controls-view` y `#restart-btn` con el atributo `hidden`.
- **Récords**: objeto global `records` (`top`, `bestCombo`, `maxLines`, `lastName`) persistido en `localStorage` bajo `tetris-records` con `loadRecords()`/`saveRecords()`. `endGame()` actualiza los máximos globales y, si `qualifies(score)`, activa `pendingRecord` y pide el nombre; `startGame()` guarda el récord pendiente si no se pulsó "Guardar".
- **Combo**: `combo`/`maxCombo` se actualizan en `clearLines()` (piezas seguidas que limpian líneas; vuelve a 0 al fijar sin limpiar). No afecta a la puntuación.

## Restricciones

- Si se cambian `COLS`, `ROWS` o `BLOCK`, hay que ajustar `width`/`height` de `<canvas id="board">` en `index.html` (`COLS×BLOCK` × `ROWS×BLOCK`, actualmente 300×600). El canvas de siguiente pieza (120×120) asume formas de hasta 4×4 con bloques de 30 px.
- El README documenta controles, puntuación y parámetros configurables; mantenerlo sincronizado si se cambian.

