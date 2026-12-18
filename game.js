'use strict';

const COLS = 10;
const ROWS = 20;
const BLOCK = 30;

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

// Rectángulo con esquinas redondeadas (arcTo, sin depender de ctx.roundRect)
function roundedRectPath(context, x, y, w, h, r) {
  context.beginPath();
  context.moveTo(x + r, y);
  context.arcTo(x + w, y, x + w, y + h, r);
  context.arcTo(x + w, y + h, x, y + h, r);
  context.arcTo(x, y + h, x, y, r);
  context.arcTo(x, y, x + w, y, r);
  context.closePath();
}

// Skins: cada `colors` tiene 8 posiciones alineadas con PIECES (0 = vacía).
// `draw` recibe la esquina superior izquierda de la celda en píxeles.
const SKINS = {
  retro: {
    nombre: 'Retro',
    colors: [
      null,
      '#4dd0e1', // I - cyan
      '#ffd54f', // O - yellow
      '#ba68c8', // T - purple
      '#81c784', // S - green
      '#e57373', // Z - red
      '#90caf9', // J - azul pálido
      '#c5cae9', // L - azul pálido lavanda
    ],
    draw(context, px, py, size, color) {
      context.fillStyle = color;
      context.fillRect(px + 1, py + 1, size - 2, size - 2);
      context.fillStyle = themeColors.highlight;
      context.fillRect(px + 1, py + 1, size - 2, 4);
    },
  },
  neon: {
    nombre: 'Neon',
    colors: [null, '#00f0ff', '#fff200', '#ff00e6', '#39ff14', '#ff073a', '#2979ff', '#ff8c00'],
    draw(context, px, py, size, color) {
      context.save();
      context.shadowBlur = 12;
      context.shadowColor = color;
      context.globalAlpha *= 0.25;
      context.fillStyle = color;
      context.fillRect(px + 3, py + 3, size - 6, size - 6);
      context.globalAlpha /= 0.25;
      context.strokeStyle = color;
      context.lineWidth = 2;
      context.strokeRect(px + 3, py + 3, size - 6, size - 6);
      context.restore();
    },
  },
  pastel: {
    nombre: 'Pastel',
    colors: [null, '#a8e6e2', '#fdf3b0', '#d7c2f0', '#c1ecc1', '#f8c3c3', '#b8d8f8', '#f9d5b5'],
    draw(context, px, py, size, color) {
      const r = size * 0.25;
      roundedRectPath(context, px + 2, py + 2, size - 4, size - 4, r);
      context.fillStyle = color;
      context.fill();
      context.lineWidth = 1.5;
      context.strokeStyle = 'rgba(0,0,0,0.15)';
      context.stroke();
      // brillo suave
      roundedRectPath(context, px + 5, py + 4, size - 10, size * 0.25, r * 0.5);
      context.fillStyle = 'rgba(255,255,255,0.45)';
      context.fill();
    },
  },
  pixel: {
    nombre: 'Pixel art',
    colors: [null, '#3cbcfc', '#f8b800', '#b53cfc', '#58d854', '#f83800', '#0058f8', '#fc7460'],
    draw(context, px, py, size, color) {
      const p = size / 10; // tamaño de un "píxel"
      context.fillStyle = color;
      context.fillRect(px, py, size, size);
      // bisel: claro arriba/izquierda, oscuro abajo/derecha
      context.fillStyle = 'rgba(255,255,255,0.45)';
      context.fillRect(px, py, size - p, p);
      context.fillRect(px, py, p, size - p);
      context.fillStyle = 'rgba(0,0,0,0.4)';
      context.fillRect(px + p, py + size - p, size - p, p);
      context.fillRect(px + size - p, py + p, p, size - p);
      // punteado interior en tablero de ajedrez
      context.fillStyle = 'rgba(0,0,0,0.15)';
      for (let i = 2; i < 8; i++)
        for (let j = 2; j < 8; j++)
          if ((i + j) % 2 === 0) context.fillRect(px + i * p, py + j * p, p, p);
      // destello
      context.fillStyle = 'rgba(255,255,255,0.7)';
      context.fillRect(px + 2 * p, py + 2 * p, p, p);
    },
  },
};

const SKIN_KEY = 'tetris-skin';
let skin = SKINS.retro;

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
const pauseMenu = document.getElementById('pause-menu');
const controlsView = document.getElementById('controls-view');
const resumeBtn = document.getElementById('resume-btn');
const menuRestartBtn = document.getElementById('menu-restart-btn');
const controlsBtn = document.getElementById('controls-btn');
const controlsBackBtn = document.getElementById('controls-back-btn');
const startLevelSelect = document.getElementById('start-level');
const recordMsg = document.getElementById('record-msg');
const nameForm = document.getElementById('name-form');
const nameInput = document.getElementById('player-name');
const saveRecordBtn = document.getElementById('save-record-btn');
const recordsSection = document.getElementById('records');
const recordsBody = document.getElementById('records-body');
const recordsEmpty = document.getElementById('records-empty');
const recordsBests = document.getElementById('records-bests');
const resetRecordsBtn = document.getElementById('reset-records');

const themeToggle = document.getElementById('theme-toggle');
const skinSelect = document.getElementById('skin-select');
const themeColors = { grid: '#22222e', highlight: 'rgba(255,255,255,0.12)' };

const RECORDS_KEY = 'tetris-records';
const TOP_N = 5;
const DEFAULT_NAME = 'Anónimo';

let board, current, next, score, lines, level, paused, gameOver, lastTime, dropAccum, dropInterval, animId;
let started = false;      // false mientras se muestra la pantalla de inicio
let combo, maxCombo;      // piezas seguidas que limpian líneas (actual y máximo de la partida)
let pendingRecord = false; // la partida terminada entra en el top y aún no se ha guardado
let records = loadRecords();

// ---- Récords (localStorage) ----

function emptyRecords() {
  return { top: [], bestCombo: 0, maxLines: 0, lastName: '' };
}

function loadRecords() {
  try {
    const data = JSON.parse(localStorage.getItem(RECORDS_KEY));
    if (!data || !Array.isArray(data.top)) return emptyRecords();
    return {
      top: data.top
        .filter(e => e && typeof e.score === 'number')
        .map(e => ({ name: String(e.name || DEFAULT_NAME), score: e.score, lines: e.lines | 0, combo: e.combo | 0, date: e.date }))
        .sort((a, b) => b.score - a.score)
        .slice(0, TOP_N),
      bestCombo: data.bestCombo | 0,
      maxLines: data.maxLines | 0,
      lastName: typeof data.lastName === 'string' ? data.lastName : '',
    };
  } catch {
    return emptyRecords();
  }
}

function saveRecords() {
  try {
    localStorage.setItem(RECORDS_KEY, JSON.stringify(records));
  } catch {
    // localStorage no disponible (modo privado, cuota...): los récords solo duran la sesión
  }
}

function qualifies(value) {
  return value > 0 && (records.top.length < TOP_N || value > records.top[TOP_N - 1].score);
}

function insertRecord(name) {
  const entry = { name, score, lines, combo: maxCombo, date: Date.now() };
  records.top.push(entry);
  records.top.sort((a, b) => b.score - a.score);
  records.top = records.top.slice(0, TOP_N);
  records.lastName = name;
  saveRecords();
  return records.top.indexOf(entry);
}

function savePendingRecord() {
  if (!pendingRecord) return;
  pendingRecord = false;
  const name = nameInput.value.trim() || DEFAULT_NAME;
  const idx = insertRecord(name);
  nameForm.classList.add('hidden');
  recordMsg.textContent = idx >= 0 ? `¡Nuevo récord! Puesto #${idx + 1}` : '';
  renderRecords(idx);
}

function renderRecords(highlightIdx = -1) {
  recordsBody.replaceChildren();
  records.top.forEach((e, i) => {
    const tr = document.createElement('tr');
    if (i === highlightIdx) tr.classList.add('highlight');
    for (const text of [i + 1, e.name, e.score.toLocaleString(), e.lines, e.combo]) {
      const td = document.createElement('td');
      td.textContent = text;
      tr.appendChild(td);
    }
    recordsBody.appendChild(tr);
  });
  recordsEmpty.classList.toggle('hidden', records.top.length > 0);
  recordsBests.textContent = `Mejor combo: ${records.bestCombo} · Líneas máx.: ${records.maxLines}`;
}

function resetRecords() {
  if (!confirm('¿Borrar todos los récords?')) return;
  const lastName = records.lastName;
  records = emptyRecords();
  records.lastName = lastName;
  saveRecords(); // conserva solo el último nombre usado
  renderRecords();
  resetRecordsBtn.blur();
}

// Nivel con el que empieza la próxima partida (init() no lo reinicia)
let startLevel = 1;
// Tras reanudar, ignorar autorrepeticiones de teclas mantenidas desde el menú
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
  if (!cleared) {
    combo = 0;
    return;
  }
  combo++;
  maxCombo = Math.max(maxCombo, combo);
  lines += cleared;
  score += (LINE_SCORES[cleared] || 0) * level;
  level = startLevel + Math.floor(lines / 10);
  dropInterval = speedFor(level);
  updateHUD();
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
  scoreEl.classList.toggle('in-top', qualifies(score));
}

function drawBlock(context, x, y, colorIndex, size, alpha) {
  if (!colorIndex) return;
  context.globalAlpha = alpha ?? 1;
  skin.draw(context, x * size, y * size, size, skin.colors[colorIndex]);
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
  const shape = next.shape;
  const offX = Math.floor((4 - shape[0].length) / 2);
  const offY = Math.floor((4 - shape.length) / 2);
  for (let r = 0; r < shape.length; r++)
    for (let c = 0; c < shape[r].length; c++)
      drawBlock(nextCtx, offX + c, offY + r, shape[r][c], NB);
}

// Modos: 'start' (pantalla de inicio), 'pause' (menú de pausa) y 'gameover'
function showOverlay(mode) {
  const titles = { start: 'TETRIS', pause: 'PAUSA', gameover: 'GAME OVER' };
  const isPause = mode === 'pause';
  overlayTitle.textContent = titles[mode];
  overlayScore.textContent =
    mode === 'gameover' ? `Puntuación: ${score.toLocaleString()}` :
    mode === 'start' ? 'Pulsa Jugar o Enter para empezar' : '';
  pauseMenu.hidden = !isPause;
  controlsView.hidden = true;
  restartBtn.hidden = isPause;
  recordsSection.classList.toggle('hidden', isPause);
  if (mode !== 'gameover') {
    recordMsg.classList.add('hidden');
    nameForm.classList.add('hidden');
  }
  restartBtn.textContent = mode === 'start' ? 'Jugar' : 'Reiniciar';
  overlay.classList.remove('hidden');
}

function hideOverlay() {
  overlay.classList.add('hidden');
  // Evita que Espacio/Enter vuelvan a pulsar un botón del overlay ya oculto
  if (document.activeElement && overlay.contains(document.activeElement)) {
    document.activeElement.blur();
  }
}

function showControls(show) {
  pauseMenu.hidden = show;
  controlsView.hidden = !show;
  (show ? controlsBackBtn : controlsBtn).focus();
}

function pause() {
  if (!started || gameOver || paused) return;
  paused = true;
  cancelAnimationFrame(animId);
  startLevelSelect.value = String(startLevel);
  showOverlay('pause');
  resumeBtn.focus();
}

function resume() {
  if (gameOver || !paused) return;
  paused = false;
  hideOverlay();
  ignoreRepeat = true;
  lastTime = performance.now();
  cancelAnimationFrame(animId);
  animId = requestAnimationFrame(loop);
}

function endGame() {
  gameOver = true;
  cancelAnimationFrame(animId);
  records.bestCombo = Math.max(records.bestCombo, maxCombo);
  records.maxLines = Math.max(records.maxLines, lines);
  saveRecords();
  pendingRecord = qualifies(score);
  recordMsg.classList.toggle('hidden', !pendingRecord);
  nameForm.classList.toggle('hidden', !pendingRecord);
  recordMsg.textContent = pendingRecord ? '¡Entras en el top! Escribe tu nombre' : '';
  renderRecords();
  showOverlay('gameover');
  if (pendingRecord) {
    nameInput.value = records.lastName;
    nameInput.focus();
    nameInput.select();
  } else {
    restartBtn.focus();
  }
}

function togglePause() {
  if (paused) resume();
  else pause();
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
  ignoreRepeat = true; // p. ej. Enter mantenido sobre "Reiniciar"
  started = true;
  combo = 0;
  maxCombo = 0;
  pendingRecord = false;
  dropInterval = speedFor(level);
  dropAccum = 0;
  lastTime = performance.now();
  next = randomPiece();
  spawn();
  updateHUD();
  hideOverlay();
  cancelAnimationFrame(animId);
  animId = requestAnimationFrame(loop);
}

function showStartScreen() {
  board = createBoard();
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawGrid();
  renderRecords();
  showOverlay('start');
}

function startGame() {
  savePendingRecord(); // si no pulsó "Guardar", se guarda con el nombre del campo
  restartBtn.blur();   // evita que Espacio vuelva a pulsar el botón durante la partida
  init();
}

document.addEventListener('keydown', e => {
  if (e.target === nameInput) return; // escribiendo el nombre: no mover piezas
  if (!started) {
    if (e.code === 'Enter' || e.code === 'NumpadEnter') { e.preventDefault(); startGame(); }
    return;
  }
  if (e.code === 'KeyP' || e.code === 'Escape') {
    e.preventDefault();
    if (e.repeat) return; // mantener la tecla no debe abrir/cerrar en bucle
    if (paused && !controlsView.hidden) showControls(false);
    else togglePause();
    return;
  }
  // Con el menú abierto o la partida terminada, el juego no recibe teclas
  if (paused || gameOver) return;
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

restartBtn.addEventListener('click', startGame);
menuRestartBtn.addEventListener('click', startGame);
resumeBtn.addEventListener('click', resume);
controlsBtn.addEventListener('click', () => showControls(true));
controlsBackBtn.addEventListener('click', () => showControls(false));
startLevelSelect.addEventListener('change', () => {
  startLevel = Number(startLevelSelect.value);
});
saveRecordBtn.addEventListener('click', savePendingRecord);
nameInput.addEventListener('keydown', e => {
  if (e.key === 'Enter') savePendingRecord();
});
resetRecordsBtn.addEventListener('click', resetRecords);

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const light = theme === 'light';
  themeToggle.setAttribute('aria-checked', String(light));
  themeToggle.textContent = light ? 'Modo oscuro' : 'Modo claro';
  refreshCanvasColors();
}

function refreshCanvasColors() {
  const style = getComputedStyle(document.documentElement);
  themeColors.grid = style.getPropertyValue('--grid').trim();
  themeColors.highlight = style.getPropertyValue('--block-highlight').trim();
  // Redibujar para que el cambio se vea también en pausa o game over
  if (board && current && next) {
    draw();
    drawNext();
  } else if (board) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawGrid(); // pantalla de inicio: solo la rejilla
  }
}

function applySkin(id) {
  if (!Object.prototype.hasOwnProperty.call(SKINS, id)) id = 'retro';
  skin = SKINS[id];
  document.documentElement.dataset.skin = id;
  skinSelect.value = id;
  try { localStorage.setItem(SKIN_KEY, id); } catch (_) { /* almacenamiento no disponible */ }
  refreshCanvasColors();
}

function loadSkin() {
  try { return localStorage.getItem(SKIN_KEY); } catch (_) { return null; }
}

skinSelect.addEventListener('change', () => {
  applySkin(skinSelect.value);
  skinSelect.blur(); // evita que flechas/Espacio sigan actuando sobre el selector
});

themeToggle.addEventListener('click', () => {
  applyTheme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light');
  themeToggle.blur(); // evita que Espacio vuelva a activar el interruptor
});

applyTheme('dark');
applySkin(loadSkin());
showStartScreen();
