'use strict';

const COLS = 10;
const ROWS = 20;
const BLOCK = 30;

// Paleta de la skin activa (índices 1–7 alineados con PIECES; 0 = vacío).
// Se reasigna en applySkin(); las paletas están en SKINS (sección "Skins").
let COLORS = [null];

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

let board, current, next, score, lines, level, paused, gameOver, lastTime, dropAccum, dropInterval, animId;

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
    level = gameStartLevel + Math.floor(lines / 10); // nunca baja del nivel inicial de esta partida
    dropInterval = Math.max(100, 1000 - (level - 1) * 90);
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
  const linesBefore = lines;
  merge();
  clearLines();
  updateCombo(lines > linesBefore);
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
  activeSkin.drawBlock(context, x, y, COLORS[colorIndex], size, alpha ?? 1);
  context.globalAlpha = 1;
}

function drawGrid() {
  ctx.strokeStyle = activeSkin.grid || themeColors.grid;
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
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  paintSkinBackground(ctx, canvas);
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
  nextCtx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
  paintSkinBackground(nextCtx, nextCanvas);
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
  showGameOverRecords();
  overlay.classList.remove('hidden');
}

function togglePause() {
  if (gameOver) return;
  paused = !paused;
  if (!paused) {
    hidePauseMenu();
    ignoreRepeat = true; // ignora la autorrepetición de teclas mantenidas al salir del menú
    dropAccum = 0;
    lastTime = performance.now();
    loop(lastTime);
  } else {
    cancelAnimationFrame(animId);
    showPauseMenu();
  }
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
  gameStartLevel = startLevel; // el selector solo afecta a la próxima partida
  level = gameStartLevel;
  ignoreRepeat = true; // p. ej. una flecha mantenida al pulsar "Reiniciar"
  paused = false;
  gameOver = false;
  dropInterval = Math.max(100, 1000 - (level - 1) * 90);
  dropAccum = 0;
  resetRecordsState();
  lastTime = performance.now();
  next = randomPiece();
  spawn();
  updateHUD();
  overlay.classList.add('hidden');
  hidePauseMenu();
  cancelAnimationFrame(animId);
  animId = requestAnimationFrame(loop);
}

// ---- Menú de pausa ----
const MAX_START_LEVEL = 10;
const pauseMenu = document.getElementById('pause-menu');
const pauseResumeBtn = document.getElementById('pause-resume-btn');
const pauseRestartBtn = document.getElementById('pause-restart-btn');
const pauseControlsBtn = document.getElementById('pause-controls-btn');
const pauseControls = document.getElementById('pause-controls');
const startLevelSelect = document.getElementById('start-level');

let startLevel = 1;      // nivel con el que empieza la próxima partida (selector)
let gameStartLevel = 1;  // nivel inicial de la partida en curso (fijado en init)
let ignoreRepeat = false; // true justo después de cerrar el menú hasta una pulsación nueva

for (let lv = 1; lv <= MAX_START_LEVEL; lv++) {
  startLevelSelect.add(new Option(String(lv), String(lv)));
}
startLevelSelect.value = String(startLevel);

function showPauseMenu() {
  pauseMenu.classList.remove('hidden');
  pauseResumeBtn.focus();
}

function hidePauseMenu() {
  // Quitar el foco evita que Espacio/Enter vuelvan a activar un botón del menú
  if (pauseMenu.contains(document.activeElement)) document.activeElement.blur();
  pauseMenu.classList.add('hidden');
  pauseControls.hidden = true;
  pauseControlsBtn.setAttribute('aria-expanded', 'false');
}

function pauseMenuItems() {
  return [pauseResumeBtn, pauseRestartBtn, pauseControlsBtn, startLevelSelect];
}

// Navegación por teclado dentro del menú: ↑/↓ cambian de opción, ←/→ cambian el nivel.
// Enter/Espacio los gestiona el propio botón enfocado.
function handlePauseMenuKey(e) {
  if (e.code === 'ArrowUp' || e.code === 'ArrowDown') {
    e.preventDefault();
    const items = pauseMenuItems();
    const idx = items.indexOf(document.activeElement);
    const dir = e.code === 'ArrowDown' ? 1 : -1;
    const nextIdx = idx === -1 ? 0 : (idx + dir + items.length) % items.length;
    items[nextIdx].focus();
  } else if ((e.code === 'ArrowLeft' || e.code === 'ArrowRight') &&
             document.activeElement === startLevelSelect) {
    e.preventDefault();
    const dir = e.code === 'ArrowRight' ? 1 : -1;
    const lv = Math.min(MAX_START_LEVEL, Math.max(1, Number(startLevelSelect.value) + dir));
    startLevelSelect.value = String(lv);
    startLevel = lv;
  } else if (e.code === 'Space' && !pauseMenu.contains(document.activeElement)) {
    e.preventDefault(); // sin opción enfocada, Espacio no debe hacer scroll
  }
}

pauseResumeBtn.addEventListener('click', () => { if (paused) togglePause(); });
pauseRestartBtn.addEventListener('click', init);
pauseControlsBtn.addEventListener('click', () => {
  pauseControls.hidden = !pauseControls.hidden;
  pauseControlsBtn.setAttribute('aria-expanded', String(!pauseControls.hidden));
});
startLevelSelect.addEventListener('change', () => {
  startLevel = Number(startLevelSelect.value);
});

document.addEventListener('keydown', e => {
  // Sin partida iniciada o escribiendo el nombre del récord: ignorar las teclas del juego
  if (!gameStarted || e.target instanceof HTMLInputElement) return;
  if (e.code === 'KeyP' || e.code === 'Escape') {
    // Escape sobre el selector de nivel puede estar cerrando su desplegable:
    // no reanudar, solo devolver el foco a "Reanudar"
    if (paused && e.code === 'Escape' && document.activeElement === startLevelSelect) {
      pauseResumeBtn.focus();
      return;
    }
    if (!e.repeat) togglePause();
    return;
  }
  if (paused) { handlePauseMenuKey(e); return; }
  if (gameOver) return;
  if (e.repeat && ignoreRepeat) return;
  ignoreRepeat = false;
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

// ---- Records (localStorage) ----
const RECORDS_KEY = 'tetris-records';
const STATS_KEY = 'tetris-stats';
const MAX_RECORDS = 5;
const MAX_NAME_LENGTH = 12;

const startScreen = document.getElementById('start-screen');
const playBtn = document.getElementById('play-btn');
const resetRecordsBtn = document.getElementById('reset-records-btn');
const startRecordsBody = document.getElementById('start-records-body');
const startStats = document.getElementById('start-stats');
const gameoverRecords = document.getElementById('gameover-records');
const gameoverRecordsBody = document.getElementById('gameover-records-body');
const gameoverStats = document.getElementById('gameover-stats');
const newRecordMsg = document.getElementById('new-record-msg');
const recordForm = document.getElementById('record-form');
const recordName = document.getElementById('record-name');

let gameStarted = false;   // la partida no arranca hasta pulsar "Jugar"
let combo = 0;             // locks consecutivos que limpian líneas
let maxCombo = 0;          // mejor combo de la partida actual
let pendingRecord = null;  // récord pendiente de guardar (esperando nombre)

function readJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    const value = JSON.parse(raw);
    return value ?? fallback;
  } catch {
    return fallback;
  }
}

function writeJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // localStorage no disponible o lleno: los records no se guardan
  }
}

function loadRecords() {
  const data = readJSON(RECORDS_KEY, []);
  if (!Array.isArray(data)) return [];
  return data
    .filter(r => r && typeof r === 'object' && Number.isFinite(r.score))
    .map(r => ({
      name: String(r.name ?? '').slice(0, MAX_NAME_LENGTH) || 'Anónimo',
      score: r.score,
      lines: Number.isFinite(r.lines) ? r.lines : 0,
      combo: Number.isFinite(r.combo) ? r.combo : 0,
      date: typeof r.date === 'string' ? r.date : '',
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_RECORDS);
}

function loadStats() {
  const data = readJSON(STATS_KEY, {});
  const safe = data && typeof data === 'object' ? data : {};
  return {
    bestCombo: Number.isFinite(safe.bestCombo) ? safe.bestCombo : 0,
    maxLines: Number.isFinite(safe.maxLines) ? safe.maxLines : 0,
  };
}

// Devuelve el puesto (0..4) que ocuparía la puntuación, o -1 si no entra en el top
function recordPosition(records, value) {
  if (value <= 0) return -1;
  const pos = records.findIndex(r => value > r.score);
  if (pos !== -1) return pos;
  return records.length < MAX_RECORDS ? records.length : -1;
}

// Rellena un <tbody> con la tabla de records (solo textContent: el nombre es dato del usuario)
function renderRecordsTable(tbody, records, highlightIndex) {
  tbody.replaceChildren();
  if (!records.length) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 5;
    td.className = 'empty';
    td.textContent = 'Sin records todavía';
    tr.appendChild(td);
    tbody.appendChild(tr);
    return;
  }
  records.forEach((r, i) => {
    const tr = document.createElement('tr');
    if (i === highlightIndex) tr.className = 'highlight';
    for (const text of [i + 1, r.name, r.score.toLocaleString(), r.lines, r.combo]) {
      const td = document.createElement('td');
      td.textContent = String(text);
      tr.appendChild(td);
    }
    tbody.appendChild(tr);
  });
}

function renderStats(el) {
  const stats = loadStats();
  el.textContent = `Mejor combo: ${stats.bestCombo} · Líneas máximas: ${stats.maxLines}`;
}

function renderStartScreen() {
  renderRecordsTable(startRecordsBody, loadRecords(), -1);
  renderStats(startStats);
}

// Se llama desde lockPiece(): cuenta locks consecutivos que limpian líneas
function updateCombo(clearedLines) {
  combo = clearedLines ? combo + 1 : 0;
  if (combo > maxCombo) maxCombo = combo;
}

// Se llama desde init(): reinicia el estado de records de la partida
function resetRecordsState() {
  combo = 0;
  maxCombo = 0;
  pendingRecord = null;
  gameoverRecords.hidden = true;
  recordForm.hidden = true;
  newRecordMsg.hidden = true;
}

// Se llama desde endGame(): actualiza históricos y muestra los records en el overlay
function showGameOverRecords() {
  const stats = loadStats();
  stats.bestCombo = Math.max(stats.bestCombo, maxCombo);
  stats.maxLines = Math.max(stats.maxLines, lines);
  writeJSON(STATS_KEY, stats);

  const records = loadRecords();
  const pos = recordPosition(records, score);
  renderRecordsTable(gameoverRecordsBody, records, -1);
  renderStats(gameoverStats);
  gameoverRecords.hidden = false;

  if (pos === -1) {
    pendingRecord = null;
    recordForm.hidden = true;
    newRecordMsg.hidden = true;
    return;
  }
  pendingRecord = { score, lines, combo: maxCombo };
  newRecordMsg.textContent = pos === 0
    ? '¡Nuevo récord!'
    : `¡Entras en el top ${MAX_RECORDS}! (puesto ${pos + 1})`;
  newRecordMsg.hidden = false;
  recordName.value = '';
  recordForm.hidden = false;
  recordName.focus();
}

function saveRecord() {
  if (!pendingRecord) return;
  const entry = {
    name: recordName.value.trim().slice(0, MAX_NAME_LENGTH) || 'Anónimo',
    score: pendingRecord.score,
    lines: pendingRecord.lines,
    combo: pendingRecord.combo,
    date: new Date().toISOString(),
  };
  pendingRecord = null;
  const records = loadRecords();
  records.push(entry);
  records.sort((a, b) => b.score - a.score);
  const top = records.slice(0, MAX_RECORDS);
  writeJSON(RECORDS_KEY, top);
  recordName.blur();
  recordForm.hidden = true;
  renderRecordsTable(gameoverRecordsBody, top, top.indexOf(entry));
}

// Enter dentro del input también envía el formulario
recordForm.addEventListener('submit', e => {
  e.preventDefault();
  saveRecord();
});

resetRecordsBtn.addEventListener('click', () => {
  resetRecordsBtn.blur();
  if (!confirm('¿Seguro que quieres borrar todos los records? Esta acción no se puede deshacer.')) return;
  try {
    localStorage.removeItem(RECORDS_KEY);
    localStorage.removeItem(STATS_KEY);
  } catch {
    // localStorage no disponible: nada que borrar
  }
  renderStartScreen();
});

// ---- Pantalla de inicio ----
function drawEmptyBoard() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  paintSkinBackground(ctx, canvas);
  drawGrid();
}

function showStartScreen() {
  drawEmptyBoard();
  renderStartScreen();
  startScreen.classList.remove('hidden');
  playBtn.focus();
}

playBtn.addEventListener('click', () => {
  playBtn.blur(); // evita que Espacio vuelva a pulsar el botón durante la partida
  startScreen.classList.add('hidden');
  gameStarted = true;
  init();
});

// Antes de empezar no hay pieza actual: redibujar el tablero vacío al cambiar de tema
themeToggle.addEventListener('click', () => {
  if (!gameStarted) drawEmptyBoard();
});

// ---- Skins ----
// Cada skin define su paleta (índices 1–7 alineados con PIECES; 0 = null),
// un fondo opcional para los canvas (si falta, se usa el del tema CSS), un
// color de rejilla opcional (si falta, el del tema) y su función de dibujo
// drawBlock(context, x, y, color, size, alpha).

const SKIN_STORAGE_KEY = 'tetris-skin';

// Trazado de rectángulo con esquinas redondeadas (roundRect si existe)
function roundedRectPath(context, x, y, w, h, r) {
  context.beginPath();
  if (typeof context.roundRect === 'function') {
    context.roundRect(x, y, w, h, r);
    return;
  }
  context.moveTo(x + r, y);
  context.arcTo(x + w, y, x + w, y + h, r);
  context.arcTo(x + w, y + h, x, y + h, r);
  context.arcTo(x, y + h, x, y, r);
  context.arcTo(x, y, x + w, y, r);
  context.closePath();
}

// Retro: bloques cuadrados y colores planos con brillo superior
function drawRetroBlock(context, x, y, color, size, alpha) {
  context.globalAlpha = alpha;
  context.fillStyle = color;
  context.fillRect(x * size + 1, y * size + 1, size - 2, size - 2);
  context.fillStyle = themeColors.highlight;
  context.fillRect(x * size + 1, y * size + 1, size - 2, 4);
}

// Neón: relleno translúcido y borde luminoso con shadowBlur
function drawNeonBlock(context, x, y, color, size, alpha) {
  const px = x * size, py = y * size;
  const ghost = alpha < 1;
  context.shadowColor = color;
  context.shadowBlur = ghost ? 4 : 16;
  context.globalAlpha = alpha * 0.35;
  context.fillStyle = color;
  context.fillRect(px + 3, py + 3, size - 6, size - 6);
  context.globalAlpha = ghost ? Math.min(1, alpha * 2) : alpha;
  context.strokeStyle = color;
  context.lineWidth = 2;
  context.strokeRect(px + 3, py + 3, size - 6, size - 6);
  context.shadowBlur = 0;
  context.shadowColor = 'transparent';
}

// Pastel: colores suaves y esquinas redondeadas
function drawPastelBlock(context, x, y, color, size, alpha) {
  const px = x * size, py = y * size;
  const r = Math.max(2, size * 0.2);
  context.globalAlpha = alpha;
  context.fillStyle = color;
  roundedRectPath(context, px + 2, py + 2, size - 4, size - 4, r);
  context.fill();
  context.fillStyle = 'rgba(255,255,255,0.35)';
  roundedRectPath(context, px + 5, py + 4, size - 10, size * 0.25, r / 2);
  context.fill();
}

// Pixel art: bisel claro/oscuro y textura de píxeles en damero
function drawPixelBlock(context, x, y, color, size, alpha) {
  const px = x * size, py = y * size;
  const p = Math.max(1, Math.floor(size / 10)); // tamaño de un "píxel"
  const n = Math.floor(size / p);               // píxeles por lado
  context.globalAlpha = alpha;
  context.fillStyle = color;
  context.fillRect(px, py, size, size);
  context.fillStyle = 'rgba(255,255,255,0.45)';
  context.fillRect(px, py, size, p);
  context.fillRect(px, py, p, size);
  context.fillStyle = 'rgba(0,0,0,0.4)';
  context.fillRect(px, py + size - p, size, p);
  context.fillRect(px + size - p, py, p, size);
  context.fillStyle = 'rgba(0,0,0,0.15)';
  for (let r = 2; r < n - 2; r++)
    for (let c = 2; c < n - 2; c++)
      if ((r + c) % 2 === 0) context.fillRect(px + c * p, py + r * p, p, p);
  // contorno de 1 px para separar bloques vecinos
  context.fillStyle = 'rgba(0,0,0,0.6)';
  context.fillRect(px, py, size, 1);
  context.fillRect(px, py, 1, size);
}

const SKINS = {
  retro: {
    colors: [null, '#4dd0e1', '#ffd54f', '#ba68c8', '#81c784', '#e57373', '#90caf9', '#c5cae9'],
    drawBlock: drawRetroBlock,
  },
  neon: {
    colors: [null, '#00f0ff', '#fff200', '#ff00ff', '#39ff14', '#ff073a', '#1f51ff', '#ff8c00'],
    boardBg: '#000000',
    grid: '#0d0d16',
    drawBlock: drawNeonBlock,
  },
  pastel: {
    colors: [null, '#a8e6f0', '#fff3b0', '#d7b8f3', '#b8e6c1', '#f7b7b7', '#b5d3f7', '#f9d5a7'],
    drawBlock: drawPastelBlock,
  },
  pixel: {
    colors: [null, '#29adff', '#ffec27', '#a05fd0', '#00e436', '#ff004d', '#3b5dc9', '#ffa300'],
    drawBlock: drawPixelBlock,
  },
};

let activeSkin = SKINS.retro;
COLORS = activeSkin.colors;

// Pinta el fondo del canvas solo si la skin lo define
function paintSkinBackground(context, cnv) {
  if (!activeSkin.boardBg) return;
  context.fillStyle = activeSkin.boardBg;
  context.fillRect(0, 0, cnv.width, cnv.height);
}

function isValidSkin(name) {
  return typeof name === 'string' && Object.prototype.hasOwnProperty.call(SKINS, name);
}

function loadSkin() {
  try {
    const saved = localStorage.getItem(SKIN_STORAGE_KEY);
    if (isValidSkin(saved)) return saved;
  } catch (e) { /* localStorage no disponible */ }
  return 'retro';
}

const skinSelect = document.getElementById('skin-select');

function applySkin(name) {
  if (!isValidSkin(name)) name = 'retro';
  activeSkin = SKINS[name];
  COLORS = activeSkin.colors;
  skinSelect.value = name;
  try { localStorage.setItem(SKIN_STORAGE_KEY, name); } catch (e) { /* sin persistencia */ }
  // Redibujar para que el cambio se vea también en pausa o game over
  if (board && current && next) {
    draw();
    drawNext();
  } else if (!gameStarted) {
    drawEmptyBoard();
  }
}

skinSelect.addEventListener('change', () => {
  applySkin(skinSelect.value);
  skinSelect.blur(); // las flechas deben mover la pieza, no cambiar la skin
});

// Con el selector enfocado (clic sin cambiar o Tab), las flechas y el espacio
// controlan la pieza: se evita que además cambien la skin o abran la lista.
const SKIN_SELECT_GAME_KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'];
skinSelect.addEventListener('keydown', e => {
  if (SKIN_SELECT_GAME_KEYS.includes(e.code)) e.preventDefault();
});

applySkin(loadSkin());

applyTheme('dark');
showStartScreen();
