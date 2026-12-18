'use strict';

const COLS = 10;
const ROWS = 20;
const BLOCK = 30;

const COLORS = [
  null,
  '#4dd0e1', // I - cyan
  '#ffd54f', // O - yellow
  '#ba68c8', // T - purple
  '#81c784', // S - green
  '#e57373', // Z - red
  '#90caf9', // J - azul pálido
  '#c5cae9', // L - azul pálido lavanda
];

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
    level = Math.floor(lines / 10) + 1;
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
  const color = COLORS[colorIndex];
  context.globalAlpha = alpha ?? 1;
  context.fillStyle = color;
  context.fillRect(x * size + 1, y * size + 1, size - 2, size - 2);
  // highlight
  context.fillStyle = themeColors.highlight;
  context.fillRect(x * size + 1, y * size + 1, size - 2, 4);
  context.globalAlpha = 1;
}

function drawGrid() {
  ctx.strokeStyle = themeColors.grid;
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
  nextCtx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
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

function togglePause() {
  if (gameOver) return;
  paused = !paused;
  if (!paused) {
    lastTime = performance.now();
    loop(lastTime);
  } else {
    cancelAnimationFrame(animId);
    showOverlay('pause');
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
  level = 1;
  combo = 0;
  maxCombo = 0;
  pendingRecord = null;
  savedRank = -1;
  newBest = { combo: false, lines: false };
  paused = false;
  gameOver = false;
  dropInterval = 1000;
  dropAccum = 0;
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
  if (e.code === 'KeyP') { togglePause(); return; }
  if (paused || gameOver) return;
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

applyTheme('dark');
showStart();
