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

- **Estado global mutable**: `board`, `current`, `next`, `score`, `lines`, `level`, `paused`, `gameOver`, `lastTime`, `dropAccum`, `dropInterval`, `animId` son variables de nivel superior que `init()` reinicia. El botón "Reiniciar" llama directamente a `init()`.
- **Codificación de piezas y colores**: el índice de tipo (1–7) se usa a la vez como índice en `PIECES`, valor de las celdas de la forma, valor guardado en `board` y índice en `COLORS`. `0` = celda vacía. Añadir o reordenar piezas exige mantener alineados `PIECES` y la paleta `colors` de **cada** skin en `SKINS` (y el `* 7` de `randomPiece`).
- **Skins**: `COLORS` es la paleta de la skin activa (se reasigna en `applySkin()`). `drawBlock(context, x, y, colorIndex, size, alpha)` delega en `activeSkin.drawBlock`; cada función de skin debe dejar `shadowBlur` a 0 al terminar. `draw()`/`drawNext()` pintan fondo solo si la skin define `boardBg`; la rejilla usa `activeSkin.grid` o la del tema. La preferencia se guarda en `localStorage` (`tetris-skin`).
- **Ciclo de vida de una pieza**: `spawn()` mueve `next` → `current` y genera una nueva `next`; si la pieza recién generada colisiona se llama a `endGame()`. Al fijar una pieza siempre se recorre `lockPiece()` → `merge()` → `clearLines()` → `spawn()`.
- **`collide(shape, ox, oy)`** es el único chequeo de colisión; lo usan movimiento, rotación (con wall kicks `[0,-1,1,-2,2]` en `tryRotate`), caída, `ghostY()` y la detección de game over. Permite `y < 0` (filas por encima del tablero).
- **Bucle de juego**: `loop(ts)` con `requestAnimationFrame` acumula `dt` en `dropAccum` y baja la pieza al superar `dropInterval`; redibuja todo el tablero cada frame. Pausa y game over usan `cancelAnimationFrame(animId)`.
- **Nivel y velocidad** se fijan en `init()`, que copia `startLevel` (selector "Nivel inicial" del menú de pausa) a `gameStartLevel` para que el cambio solo afecte a la próxima partida, y se recalculan en `clearLines()`: nivel = `gameStartLevel + floor(lines/10)`, `dropInterval = max(100, 1000 − (level−1)·90)`.
- **HUD**: `updateHUD()` se llama tras cada tecla y al limpiar líneas; `drawNext()` se llama en cada `spawn()`.
- **Arranque y records** (bloques `// ---- Records ----` y `// ---- Pantalla de inicio ----` al final de `game.js`): al cargar se llama a `showStartScreen()`, no a `init()`; el botón "Jugar" pone `gameStarted = true` y llama a `init()`. El manejador de `keydown` ignora las teclas si `!gameStarted` o si el foco está en un `<input>` (nombre del récord). Ganchos en el código del juego: `lockPiece()` llama a `updateCombo()`, `init()` a `resetRecordsState()` y `endGame()` a `showGameOverRecords()`. Persistencia en `localStorage` (`tetris-records`, `tetris-stats`) con lectura tolerante a JSON inválido; los nombres se pintan siempre con `textContent`.

## Restricciones

- Si se cambian `COLS`, `ROWS` o `BLOCK`, hay que ajustar `width`/`height` de `<canvas id="board">` en `index.html` (`COLS×BLOCK` × `ROWS×BLOCK`, actualmente 300×600). El canvas de siguiente pieza (120×120) asume formas de hasta 4×4 con bloques de 30 px.
- El README documenta controles, puntuación y parámetros configurables; mantenerlo sincronizado si se cambian.

## Comportamientos actuales a tener en cuenta

- La pausa (`P`/`Escape`) abre un menú propio (`#pause-menu`, separado del overlay de game over `#overlay`). `togglePause()` lo muestra/oculta; al reanudar resetea `dropAccum`/`lastTime`, quita el foco de los botones del menú y activa `ignoreRepeat` para descartar la autorrepetición de teclas mantenidas. Con el menú abierto las teclas de juego se ignoran (solo navegan el menú).