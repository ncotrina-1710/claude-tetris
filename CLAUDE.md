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

- **Estado global mutable**: `board`, `current`, `next`, `score`, `lines`, `level`, `paused`, `gameOver`, `lastTime`, `dropAccum`, `dropInterval`, `animId` son variables de nivel superior que `init()` reinicia (también `combo`, `maxCombo` y el estado de récords pendientes). El botón "Reiniciar"/"Jugar" guarda el récord pendiente y llama a `init()`.
- **Codificación de piezas y colores**: el índice de tipo (1–7) se usa a la vez como índice en `PIECES`, valor de las celdas de la forma, valor guardado en `board` y índice en `COLORS`. `0` = celda vacía. Añadir o reordenar piezas exige mantener alineados `PIECES` y `COLORS` (y el `* 7` de `randomPiece`).
- **Ciclo de vida de una pieza**: `spawn()` mueve `next` → `current` y genera una nueva `next`; si la pieza recién generada colisiona se llama a `endGame()`. Al fijar una pieza siempre se recorre `lockPiece()` → `merge()` → `clearLines()` → `spawn()`.
- **`collide(shape, ox, oy)`** es el único chequeo de colisión; lo usan movimiento, rotación (con wall kicks `[0,-1,1,-2,2]` en `tryRotate`), caída, `ghostY()` y la detección de game over. Permite `y < 0` (filas por encima del tablero).
- **Bucle de juego**: `loop(ts)` con `requestAnimationFrame` acumula `dt` en `dropAccum` y baja la pieza al superar `dropInterval`; redibuja todo el tablero cada frame. Pausa y game over usan `cancelAnimationFrame(animId)`.
- **Nivel y velocidad** se recalculan en `init()` y `clearLines()`: nivel = `startLevel + floor(lines/10)`, `dropInterval = speedFor(level) = max(100, 1000 − (level−1)·90)`. `startLevel` se elige en el menú de pausa y solo se aplica al llamar a `init()`.
- **Menú de pausa** (`#pause-menu`, separado del overlay de game over): `openPauseMenu()` / `resume()` / `togglePause()`. Con `paused` activo, el `keydown` solo navega el menú (`handleMenuKey`); al reanudar o reiniciar, `ignoreRepeat` descarta repeticiones de teclas mantenidas.
- **HUD**: `updateHUD()` se llama tras cada tecla y al limpiar líneas; `drawNext()` se llama en cada `spawn()`.
- **Pantalla de inicio**: al cargar se llama a `showStart()` (no a `init()`): tablero vacío, `current`/`next` a `null` y `gameOver = true` para bloquear teclado y pausa hasta pulsar "Jugar". `draw()` y `drawNext()` toleran `current`/`next` nulos.
- **Overlay**: `showOverlay(mode)` con modos `'start'`, `'pause'` y `'gameover'` (se refleja en `overlay.dataset.mode`); decide título, texto del botón, y si se ven la tabla de récords y el formulario de nombre.
- **Récords**: objeto `records = { scores, bestCombo, maxLines }` en `localStorage` (`RECORDS_KEY`). `clearLines()` lleva `combo`/`maxCombo` (piezas seguidas que limpian líneas). `endGame()` actualiza mejor combo/líneas y, si `rankFor(score)` entra en el top, crea `pendingRecord`; se guarda con `commitPendingRecord()` (submit del formulario o al pulsar "Reiniciar"). El `keydown` global ignora eventos cuyo destino es un `<input>`.

## Restricciones

- Si se cambian `COLS`, `ROWS` o `BLOCK`, hay que ajustar `width`/`height` de `<canvas id="board">` en `index.html` (`COLS×BLOCK` × `ROWS×BLOCK`, actualmente 300×600). El canvas de siguiente pieza (120×120) asume formas de hasta 4×4 con bloques de 30 px.
- `NAME_MAX` en `game.js` debe coincidir con el `maxlength` de `#player-name` en `index.html`.
- El README documenta controles, puntuación y parámetros configurables; mantenerlo sincronizado si se cambian.
