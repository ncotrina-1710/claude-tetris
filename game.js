'use strict';

const COLS = 10;
const ROWS = 20;
const BLOCK = 30;

// ---- Skins ----
// Cada skin define su paleta (alineada con PIECES: índice 1–7, 0 = vacío),
// opcionalmente fondo y rejilla propios del canvas, y su función de dibujo de bloque.
// drawBlock(context, px, py, size, color) recibe coordenadas en píxeles.

function retroBlock(context, px, py, size, color) {
  context.fillStyle = color;
  context.fillRect(px + 1, py + 1, size - 2, size - 2);
  // brillo superior
  context.fillStyle = themeColors.highlight;
  context.fillRect(px + 1, py + 1, size - 2, 4);
}

function neonBlock(context, px, py, size, color) {
  context.save();
  context.shadowColor = color;
  context.shadowBlur = 12;
  // relleno translúcido + borde brillante
  context.fillStyle = color + '40';
  context.fillRect(px + 3, py + 3, size - 6, size - 6);
  context.strokeStyle = color;
  context.lineWidth = 2;
  context.strokeRect(px + 3, py + 3, size - 6, size - 6);
  // núcleo luminoso
  context.shadowBlur = 6;
  context.fillStyle = color;
  context.fillRect(px + size / 2 - 3, py + size / 2 - 3, 6, 6);
  context.restore();
}

function roundedRectPath(context, x, y, w, h, r) {
  context.beginPath();
  context.moveTo(x + r, y);
  context.arcTo(x + w, y, x + w, y + h, r);
  context.arcTo(x + w, y + h, x, y + h, r);
  context.arcTo(x, y + h, x, y, r);
  context.arcTo(x, y, x + w, y, r);
  context.closePath();
}

function pastelBlock(context, px, py, size, color) {
  const r = size * 0.22;
  roundedRectPath(context, px + 2, py + 2, size - 4, size - 4, r);
  context.fillStyle = color;
  context.fill();
  context.strokeStyle = 'rgba(255,255,255,0.55)';
  context.lineWidth = 1.5;
  context.stroke();
  // reflejo suave
  roundedRectPath(context, px + 6, py + 5, size - 12, size * 0.25, r / 2);
  context.fillStyle = 'rgba(255,255,255,0.35)';
  context.fill();
}

function pixelBlock(context, px, py, size, color) {
  const p = Math.max(2, Math.round(size / 10)); // tamaño de cada "píxel"
  context.fillStyle = color;
  context.fillRect(px, py, size, size);
  // bordes: luz arriba/izquierda, sombra abajo/derecha
  context.fillStyle = 'rgba(255,255,255,0.45)';
  context.fillRect(px, py, size - p, p);
  context.fillRect(px, py, p, size - p);
  context.fillStyle = 'rgba(0,0,0,0.4)';
  context.fillRect(px + p, py + size - p, size - p, p);
  context.fillRect(px + size - p, py + p, p, size - p);
  // textura de tramado (damero) en el interior
  context.fillStyle = 'rgba(0,0,0,0.18)';
  for (let j = 2; j * p < size - 2 * p; j += 2)
    for (let i = 2 + (j / 2) % 2; i * p < size - 2 * p; i += 2)
      context.fillRect(px + i * p, py + j * p, p, p);
  // brillo en la esquina
  context.fillStyle = 'rgba(255,255,255,0.7)';
  context.fillRect(px + p, py + p, p, p);
}

const SKINS = {
  retro: {
    name: 'Retro',
    colors: [null, '#4dd0e1', '#ffd54f', '#ba68c8', '#81c784', '#e57373', '#90caf9', '#c5cae9'],
    drawBlock: retroBlock,
  },
  neon: {
    name: 'Neón',
    colors: [null, '#00f0ff', '#fff200', '#d400ff', '#39ff14', '#ff2056', '#2f7bff', '#ff8c00'],
    boardBg: '#000000',
    grid: '#10101c',
    drawBlock: neonBlock,
  },
  pastel: {
    name: 'Pastel',
    colors: [null, '#a8e6ef', '#fdf1a8', '#d9c2f0', '#bfeac0', '#f8b8c0', '#b8d4f5', '#ffd3a8'],
    drawBlock: pastelBlock,
  },
  pixel: {
    name: 'Pixel art',
    colors: [null, '#3cbcfc', '#f8b800', '#b53ef0', '#58d854', '#e40058', '#0058f8', '#fc7460'],
    drawBlock: pixelBlock,
  },
};

const SKIN_STORAGE_KEY = 'tetris-skin';
let skin = SKINS.retro;
let COLORS = skin.colors;

const PIECES = [
  null,
  [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]], // I
  [[2,2],[2,2]],                               // O
  [[0,3,0],[3,3,3],[0,0,0]],                  // T
  [[0,4,4],[4,4,0],[0,0,0]],                  // S
  [[5,5,0],[0,5,5],[0,0,0]],                  // Z
  [[6,0,0],[6,6,6],[0,0,0]],                  // J
  [[0,0,7],[7,7,7],[0,0,0]],                  // L
];

const LINE_SCORES = [0, 100, 300, 500, 800];
const MAX_START_LEVEL = 15;

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const nextCanvas = document.getElementById('next-canvas');
const nextCtx = nextCanvas.getContext('2d');
const scoreEl = document.getElementById('score');
const linesEl = document.getElementById('lines');
const levelEl = document.getElementById('level');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayScore = document.getElementById('overlay-score');
const restartBtn = document.getElementById('restart-btn');

const themeToggle = document.getElementById('theme-toggle');
const themeColors = { grid: '#22222e', highlight: 'rgba(255,255,255,0.12)' };
const skinSelect = document.getElementById('skin-select');

const pauseMenu = document.getElementById('pause-menu');
const menuMain = document.getElementById('menu-main');
const menuControls = document.getElementById('menu-controls');
const startLevelSelect = document.getElementById('start-level');

let board, current, next, score, lines, level, paused, gameOver, lastTime, dropAccum, dropInterval, animId;
// Nivel con el que empieza la próxima partida (elegido en el menú de pausa)
let startLevel = 1;
// Tras cerrar el menú se ignoran las repeticiones de teclas que se mantenían pulsadas
let ignoreRepeat = false;

function speedFor(lvl) {
  return Math.max(100, 1000 - (lvl - 1) * 90);
}

function createBoard() {
  return Array.from({ length: ROWS }, () => new Array(COLS).fill(0));
}

function randomPiece() {
  const type = Math.floor(Math.random() * 7) + 1;
  const shape = PIECES[type].map(row => [...row]);
  return { type, shape, x: Math.floor(COLS / 2) - Math.floor(shape[0].length / 2), y: 0 };
}

function collide(shape, ox, oy) {
  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r].length; c++) {
      if (!shape[r][c]) continue;
      const nx = ox + c;
      const ny = oy + r;
      if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
      if (ny >= 0 && board[ny][nx]) return true;
    }
  }
  return false;
}

function rotateCW(shape) {
  const rows = shape.length, cols = shape[0].length;
  const result = Array.from({ length: cols }, () => new Array(rows).fill(0));
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      result[c][rows - 1 - r] = shape[r][c];
  return result;
}

function tryRotate() {
  const rotated = rotateCW(current.shape);
  const kicks = [0, -1, 1, -2, 2];
  for (const kick of kicks) {
    if (!collide(rotated, current.x + kick, current.y)) {
      current.shape = rotated;
      current.x += kick;
      return;
    }
  }
}

function merge() {
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        board[current.y + r][current.x + c] = current.shape[r][c];
}

function clearLines() {
  let cleared = 0;
  for (let r = ROWS - 1; r >= 0; r--) {
    if (board[r].every(v => v !== 0)) {
      board.splice(r, 1);
      board.unshift(new Array(COLS).fill(0));
      cleared++;
      r++;
    }
  }
  if (cleared) {
    lines += cleared;
    score += (LINE_SCORES[cleared] || 0) * level;
    level = startLevel + Math.floor(lines / 10);
    dropInterval = speedFor(level);
    updateHUD();
  }
}

function ghostY() {
  let gy = current.y;
  while (!collide(current.shape, current.x, gy + 1)) gy++;
  return gy;
}

function hardDrop() {
  const gy = ghostY();
  score += (gy - current.y) * 2;
  current.y = gy;
  lockPiece();
}

function softDrop() {
  if (!collide(current.shape, current.x, current.y + 1)) {
    current.y++;
    score += 1;
    updateHUD();
  } else {
    lockPiece();
  }
}

function lockPiece() {
  merge();
  clearLines();
  spawn();
}

function spawn() {
  current = next;
  next = randomPiece();
  if (collide(current.shape, current.x, current.y)) {
    endGame();
  }
  drawNext();
}

function updateHUD() {
  scoreEl.textContent = score.toLocaleString();
  linesEl.textContent = lines;
  levelEl.textContent = level;
}

function drawBlock(context, x, y, colorIndex, size, alpha) {
  if (!colorIndex) return;
  context.globalAlpha = alpha ?? 1;
  skin.drawBlock(context, x * size, y * size, size, COLORS[colorIndex]);
  context.globalAlpha = 1;
}

// Limpia un canvas; si la skin define fondo propio lo pinta (si no, se ve el del CSS)
function clearCanvas(context, cnv) {
  context.clearRect(0, 0, cnv.width, cnv.height);
  if (skin.boardBg) {
    context.fillStyle = skin.boardBg;
    context.fillRect(0, 0, cnv.width, cnv.height);
  }
}

function drawGrid() {
  ctx.strokeStyle = skin.grid || themeColors.grid;
  ctx.lineWidth = 0.5;
  for (let c = 1; c < COLS; c++) {
    ctx.beginPath();
    ctx.moveTo(c * BLOCK, 0);
    ctx.lineTo(c * BLOCK, ROWS * BLOCK);
    ctx.stroke();
  }
  for (let r = 1; r < ROWS; r++) {
    ctx.beginPath();
    ctx.moveTo(0, r * BLOCK);
    ctx.lineTo(COLS * BLOCK, r * BLOCK);
    ctx.stroke();
  }
}

function draw() {
  clearCanvas(ctx, canvas);
  drawGrid();

  // board
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++)
      drawBlock(ctx, c, r, board[r][c], BLOCK);

  // ghost
  const gy = ghostY();
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        drawBlock(ctx, current.x + c, gy + r, current.shape[r][c], BLOCK, 0.2);

  // current piece
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      drawBlock(ctx, current.x + c, current.y + r, current.shape[r][c], BLOCK);
}

function drawNext() {
  const NB = 30;
  clearCanvas(nextCtx, nextCanvas);
  const shape = next.shape;
  const offX = Math.floor((4 - shape[0].length) / 2);
  const offY = Math.floor((4 - shape.length) / 2);
  for (let r = 0; r < shape.length; r++)
    for (let c = 0; c < shape[r].length; c++)
      drawBlock(nextCtx, offX + c, offY + r, shape[r][c], NB);
}

function endGame() {
  gameOver = true;
  cancelAnimationFrame(animId);
  overlayTitle.textContent = 'GAME OVER';
  overlayScore.textContent = `Puntuación: ${score.toLocaleString()}`;
  overlay.classList.remove('hidden');
}

function showMenuView(view) {
  const controls = view === 'controls';
  menuMain.classList.toggle('hidden', controls);
  menuControls.classList.toggle('hidden', !controls);
  const target = controls
    ? menuControls.querySelector('[data-action="back"]')
    : menuMain.querySelector(view === 'controls-back' ? '[data-action="controls"]' : '[data-action="resume"]');
  target.focus();
}

function openPauseMenu() {
  paused = true;
  cancelAnimationFrame(animId);
  startLevelSelect.value = String(startLevel);
  pauseMenu.classList.remove('hidden');
  showMenuView('main');
}

function closePauseMenu() {
  pauseMenu.classList.add('hidden');
  if (pauseMenu.contains(document.activeElement)) document.activeElement.blur();
}

function resume() {
  if (!paused || gameOver) return;
  closePauseMenu();
  paused = false;
  ignoreRepeat = true;
  lastTime = performance.now();
  loop(lastTime);
}

function togglePause() {
  if (gameOver) return;
  if (paused) resume();
  else openPauseMenu();
}

// Navegación del menú con teclado (los inputs del juego están bloqueados)
function handleMenuKey(e) {
  if (e.code !== 'ArrowUp' && e.code !== 'ArrowDown') return;
  if (e.target === startLevelSelect) return; // las flechas cambian el nivel
  const view = menuControls.classList.contains('hidden') ? menuMain : menuControls;
  const items = [...view.querySelectorAll('button, select')];
  if (!items.length) return;
  e.preventDefault();
  const i = items.indexOf(document.activeElement);
  const step = e.code === 'ArrowDown' ? 1 : -1;
  const nextIndex = i === -1 ? 0 : (i + step + items.length) % items.length;
  items[nextIndex].focus();
}

function loop(ts) {
  if (gameOver || paused) return;
  const dt = ts - lastTime;
  lastTime = ts;
  dropAccum += dt;
  if (dropAccum >= dropInterval) {
    dropAccum = 0;
    if (!collide(current.shape, current.x, current.y + 1)) {
      current.y++;
    } else {
      lockPiece();
      if (gameOver) return; // la partida terminó: no pedir más frames
    }
  }
  draw();
  animId = requestAnimationFrame(loop);
}

function init() {
  board = createBoard();
  score = 0;
  lines = 0;
  level = startLevel;
  paused = false;
  gameOver = false;
  ignoreRepeat = true;
  dropInterval = speedFor(level);
  dropAccum = 0;
  closePauseMenu();
  lastTime = performance.now();
  next = randomPiece();
  spawn();
  updateHUD();
  overlay.classList.add('hidden');
  cancelAnimationFrame(animId);
  animId = requestAnimationFrame(loop);
}

document.addEventListener('keydown', e => {
  if (e.target === skinSelect) return; // las flechas en el selector no mueven piezas
  if (e.code === 'KeyP' || e.code === 'Escape') {
    e.preventDefault();
    if (e.repeat) return;
    // Escape en la vista de controles vuelve al menú principal
    if (e.code === 'Escape' && paused && !menuControls.classList.contains('hidden')) {
      showMenuView('controls-back');
      return;
    }
    togglePause();
    return;
  }
  if (paused) { handleMenuKey(e); return; }
  if (gameOver) return;
  if (ignoreRepeat) {
    if (e.repeat) return;
    ignoreRepeat = false;
  }
  switch (e.code) {
    case 'ArrowLeft':
      if (!collide(current.shape, current.x - 1, current.y)) current.x--;
      break;
    case 'ArrowRight':
      if (!collide(current.shape, current.x + 1, current.y)) current.x++;
      break;
    case 'ArrowDown':
      softDrop();
      break;
    case 'ArrowUp':
    case 'KeyX':
      tryRotate();
      break;
    case 'Space':
      e.preventDefault();
      hardDrop();
      break;
  }
  updateHUD();
});

restartBtn.addEventListener('click', init);

for (let lvl = 1; lvl <= MAX_START_LEVEL; lvl++) {
  startLevelSelect.add(new Option(String(lvl), String(lvl)));
}
startLevelSelect.addEventListener('change', () => {
  startLevel = Number(startLevelSelect.value);
});

pauseMenu.addEventListener('click', e => {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  switch (btn.dataset.action) {
    case 'resume':   resume(); break;
    case 'restart':  init(); break;
    case 'controls': showMenuView('controls'); break;
    case 'back':     showMenuView('controls-back'); break;
  }
});

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const light = theme === 'light';
  themeToggle.setAttribute('aria-checked', String(light));
  themeToggle.textContent = light ? 'Modo oscuro' : 'Modo claro';
  const style = getComputedStyle(document.documentElement);
  themeColors.grid = style.getPropertyValue('--grid').trim();
  themeColors.highlight = style.getPropertyValue('--block-highlight').trim();
  // Redibujar para que el cambio se vea también en pausa o game over
  if (board && current && next) {
    draw();
    drawNext();
  }
}

themeToggle.addEventListener('click', () => {
  applyTheme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light');
  themeToggle.blur(); // evita que Espacio vuelva a activar el interruptor
});

function applySkin(id) {
  if (!SKINS[id]) id = 'retro';
  skin = SKINS[id];
  COLORS = skin.colors;
  document.documentElement.dataset.skin = id;
  skinSelect.value = id;
  try { localStorage.setItem(SKIN_STORAGE_KEY, id); } catch (_) { /* almacenamiento no disponible */ }
  // Redibujar al instante, también en pausa o game over
  if (board && current && next) {
    draw();
    drawNext();
  }
}

function loadSkin() {
  try { return localStorage.getItem(SKIN_STORAGE_KEY) || 'retro'; } catch (_) { return 'retro'; }
}

for (const [id, s] of Object.entries(SKINS)) {
  const opt = document.createElement('option');
  opt.value = id;
  opt.textContent = s.name;
  skinSelect.appendChild(opt);
}

skinSelect.addEventListener('change', () => {
  applySkin(skinSelect.value);
  skinSelect.blur(); // devuelve el teclado al juego
});

applyTheme('dark');
applySkin(loadSkin());
init();
