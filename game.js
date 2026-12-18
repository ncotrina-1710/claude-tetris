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

const newRecordForm = document.getElementById('new-record');
const newRecordMsg = document.getElementById('new-record-msg');
const playerNameInput = document.getElementById('player-name');
const recordsSection = document.getElementById('records');
const recordsBody = document.getElementById('records-body');
const bestComboEl = document.getElementById('best-combo');
const maxLinesEl = document.getElementById('max-lines');
const bestComboBox = document.getElementById('best-combo-box');
const maxLinesBox = document.getElementById('max-lines-box');
const resetRecordsBtn = document.getElementById('reset-records-btn');

// ---- Récords (localStorage) ----
const RECORDS_KEY = 'tetris-records';
const LAST_NAME_KEY = 'tetris-last-name';
const MAX_RECORDS = 5;
const NAME_MAX = 12;

let board, current, next, score, lines, level, paused, gameOver, lastTime, dropAccum, dropInterval, animId;
// Nivel con el que empieza la próxima partida (elegido en el menú de pausa)
let startLevel = 1;
// Tras cerrar el menú se ignoran las repeticiones de teclas que se mantenían pulsadas
let ignoreRepeat = false;

function speedFor(lvl) {
  return Math.max(100, 1000 - (lvl - 1) * 90);
}

let combo, maxCombo; // combo = piezas seguidas que limpian líneas en la partida actual

let records = loadRecords();
let pendingRecord = null; // { rank, entry } puntuación que entra en el top y aún no tiene nombre
let savedRank = -1;       // posición de la última puntuación guardada, para resaltarla
let newBest = { combo: false, lines: false };
let overlayMode = null;   // 'start' | 'pause' | 'gameover'

function emptyRecords() {
  return { scores: [], bestCombo: 0, maxLines: 0 };
}

function loadRecords() {
  try {
    const data = JSON.parse(localStorage.getItem(RECORDS_KEY));
    if (data && Array.isArray(data.scores)) {
      return {
        scores: data.scores
          .filter(e => e && typeof e.score === 'number')
          .slice(0, MAX_RECORDS)
          .map(e => ({ name: String(e.name || 'Anónimo').slice(0, NAME_MAX), score: e.score, lines: e.lines | 0, combo: e.combo | 0 })),
        bestCombo: data.bestCombo | 0,
        maxLines: data.maxLines | 0,
      };
    }
  } catch (e) { /* datos corruptos o localStorage no disponible */ }
  return emptyRecords();
}

function saveRecords() {
  try {
    localStorage.setItem(RECORDS_KEY, JSON.stringify(records));
  } catch (e) { /* localStorage no disponible: los récords solo duran esta sesión */ }
}

// Posición (0-based) que ocuparía una puntuación en el top, o -1 si no entra.
// Con empate, la puntuación nueva queda por debajo de la existente.
function rankFor(value) {
  if (value <= 0) return -1;
  const i = records.scores.findIndex(e => value > e.score);
  if (i !== -1) return i;
  return records.scores.length < MAX_RECORDS ? records.scores.length : -1;
}

function renderRecords() {
  let list = records.scores;
  let highlight = savedRank;
  if (pendingRecord) {
    list = records.scores.slice();
    list.splice(pendingRecord.rank, 0, { ...pendingRecord.entry, name: '???' });
    list = list.slice(0, MAX_RECORDS);
    highlight = pendingRecord.rank;
  }

  recordsBody.replaceChildren();
  if (!list.length) {
    const tr = document.createElement('tr');
    tr.className = 'empty';
    const td = document.createElement('td');
    td.colSpan = 4;
    td.textContent = 'Sin récords todavía';
    tr.appendChild(td);
    recordsBody.appendChild(tr);
  }
  list.forEach((e, i) => {
    const tr = document.createElement('tr');
    if (i === highlight) tr.className = 'highlight';
    for (const text of [i + 1, e.name, e.score.toLocaleString(), e.lines]) {
      const td = document.createElement('td');
      td.textContent = text; // textContent: el nombre nunca se interpreta como HTML
      tr.appendChild(td);
    }
    recordsBody.appendChild(tr);
  });

  bestComboEl.textContent = records.bestCombo;
  maxLinesEl.textContent = records.maxLines;
  bestComboBox.classList.toggle('is-new', newBest.combo);
  maxLinesBox.classList.toggle('is-new', newBest.lines);
  bestComboBox.title = newBest.combo ? '¡Nuevo mejor combo!' : '';
  maxLinesBox.title = newBest.lines ? '¡Nuevo máximo de líneas!' : '';
}

// Guarda la puntuación pendiente con el nombre escrito (o "Anónimo").
function commitPendingRecord() {
  if (!pendingRecord) return;
  const name = playerNameInput.value.trim().slice(0, NAME_MAX) || 'Anónimo';
  pendingRecord.entry.name = name;
  records.scores.splice(pendingRecord.rank, 0, pendingRecord.entry);
  records.scores = records.scores.slice(0, MAX_RECORDS);
  saveRecords();
  try { localStorage.setItem(LAST_NAME_KEY, name); } catch (e) { /* sin persistencia */ }
  savedRank = pendingRecord.rank;
  pendingRecord = null;
  newRecordForm.classList.add('hidden');
  renderRecords();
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
  combo = cleared ? combo + 1 : 0;
  maxCombo = Math.max(maxCombo, combo);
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

  if (!current) return; // pantalla de inicio: solo tablero vacío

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
  if (!next) return;
  const shape = next.shape;
  const offX = Math.floor((4 - shape[0].length) / 2);
  const offY = Math.floor((4 - shape.length) / 2);
  for (let r = 0; r < shape.length; r++)
    for (let c = 0; c < shape[r].length; c++)
      drawBlock(nextCtx, offX + c, offY + r, shape[r][c], NB);
}

const OVERLAY_TITLES = { start: 'TETRIS', pause: 'PAUSA', gameover: 'GAME OVER' };

function showOverlay(mode) {
  overlayMode = mode;
  overlay.dataset.mode = mode;
  overlayTitle.textContent = OVERLAY_TITLES[mode];
  overlayScore.textContent = mode === 'gameover'
    ? `Puntuación: ${score.toLocaleString()} · Líneas: ${lines} · Combo máx.: ${maxCombo}`
    : '';
  restartBtn.textContent = mode === 'start' ? 'Jugar' : 'Reiniciar';
  recordsSection.classList.toggle('hidden', mode === 'pause');
  newRecordForm.classList.toggle('hidden', !(mode === 'gameover' && pendingRecord));
  renderRecords();
  overlay.classList.remove('hidden');

  if (mode === 'gameover' && pendingRecord) {
    playerNameInput.focus();
    playerNameInput.select();
  } else if (mode !== 'pause') {
    restartBtn.focus(); // Enter / Espacio para empezar
  }
}

function showStart() {
  board = createBoard();
  current = null;
  next = null;
  score = 0;
  lines = 0;
  level = 1;
  combo = 0;
  maxCombo = 0;
  paused = false;
  gameOver = true; // bloquea teclado y pausa hasta pulsar "Jugar"
  updateHUD();
  draw();
  drawNext();
  showOverlay('start');
}

function endGame() {
  gameOver = true;
  cancelAnimationFrame(animId);

  records = loadRecords(); // por si otra pestaña los cambió
  newBest = { combo: maxCombo > records.bestCombo, lines: lines > records.maxLines };
  if (newBest.combo) records.bestCombo = maxCombo;
  if (newBest.lines) records.maxLines = lines;
  if (newBest.combo || newBest.lines) saveRecords();

  const rank = rankFor(score);
  pendingRecord = rank === -1 ? null : { rank, entry: { name: '', score, lines, combo: maxCombo } };
  savedRank = -1;
  if (pendingRecord) {
    newRecordMsg.textContent = rank === 0 ? '¡Nuevo récord! Puesto #1' : `¡Entras en el top! Puesto #${rank + 1}`;
    let lastName = '';
    try { lastName = localStorage.getItem(LAST_NAME_KEY) || ''; } catch (e) { /* sin persistencia */ }
    playerNameInput.value = lastName;
  }

  showOverlay('gameover');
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
  combo = 0;
  maxCombo = 0;
  pendingRecord = null;
  savedRank = -1;
  newBest = { combo: false, lines: false };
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
  overlayMode = null;
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); // que Espacio no pulse botones
  cancelAnimationFrame(animId);
  animId = requestAnimationFrame(loop);
}

document.addEventListener('keydown', e => {
  if (e.target instanceof HTMLInputElement) return; // escribiendo el nombre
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

restartBtn.addEventListener('click', () => {
  commitPendingRecord(); // si no pulsó "Guardar", se guarda igualmente con el nombre escrito
  init();
});

newRecordForm.addEventListener('submit', e => {
  e.preventDefault();
  commitPendingRecord();
  restartBtn.focus();
});

resetRecordsBtn.addEventListener('click', () => {
  resetRecordsBtn.blur();
  if (!confirm('¿Borrar todos los récords? Esta acción no se puede deshacer.')) return;
  records = emptyRecords();
  saveRecords();
  savedRank = -1;
  newBest = { combo: false, lines: false };
  if (pendingRecord) pendingRecord.rank = rankFor(pendingRecord.entry.score);
  renderRecords();
});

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
  if (board) {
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
  if (board) {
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
showStart();
