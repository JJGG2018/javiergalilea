/**
 * Subproyecto #17: Bingo Pro Online · 90 Bolas Español (Rust WASM + Tiempo Real)
 * javiergalilea.es/pr_bingo/
 */
(function () {
  'use strict';

  const HOST_STORAGE_KEY = 'jg_bingo_pro_host_v1';
  const PLAYER_STORAGE_KEY = 'jg_bingo_pro_player_v1';
  const BALL_STRIDE = 7;

  // Paleta de 6 grupos de bolas (1-15, 16-30, 31-45, 46-60, 61-75, 76-90)
  const BALL_THEMES = [
    { hi: '#fde068', mid: '#f59e0b', lo: '#92400e', css: 'ball-c0' },
    { hi: '#fda4af', mid: '#e11d48', lo: '#881337', css: 'ball-c1' },
    { hi: '#6ee7b7', mid: '#10b981', lo: '#065f46', css: 'ball-c2' },
    { hi: '#7dd3fc', mid: '#0284c7', lo: '#0c4a6e', css: 'ball-c3' },
    { hi: '#fdba74', mid: '#ea580c', lo: '#7c2d12', css: 'ball-c4' },
    { hi: '#5eead4', mid: '#0d9488', lo: '#134e4a', css: 'ball-c5' }
  ];

  const AVATAR_COLORS = ['#10b981', '#f59e0b', '#e11d48', '#0ea5e9', '#14b8a6', '#f97316'];

  function ballThemeIndex(num) {
    const n = Number(num);
    if (n <= 15) return 0;
    if (n <= 30) return 1;
    if (n <= 45) return 2;
    if (n <= 60) return 3;
    if (n <= 75) return 4;
    return 5;
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function getCryptoSeeds() {
    const arr = new Uint32Array(2);
    if (window.crypto && window.crypto.getRandomValues) {
      window.crypto.getRandomValues(arr);
    } else {
      arr[0] = (Date.now() & 0xffffffff) >>> 0;
      arr[1] = Math.floor(Math.random() * 0xffffffff) >>> 0;
    }
    return [arr[0], arr[1]];
  }

  function generateRoomCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let out = 'BG';
    const [r1, r2] = getCryptoSeeds();
    let mix = (BigInt(r1) << 32n) | BigInt(r2);
    for (let i = 0; i < 4; i++) {
      out += chars[Number(mix % BigInt(chars.length))];
      mix = mix / BigInt(chars.length) + 17n;
    }
    return out;
  }

  function formatEuro(val) {
    const num = Number(val) || 0;
    return num % 1 === 0 ? `${num} €` : `${num.toFixed(2)} €`;
  }

  // =========================================================================
  // MOTOR RUST WEBASSEMBLY (+ RESPALDO JS IDÉNTICO)
  // =========================================================================
  let wasm = null;
  let wasmMemory = null;
  let renderPtr = 0;

  async function initWasmEngine() {
    try {
      const resp = await fetch('./engine.wasm');
      if (!resp.ok) throw new Error('HTTP ' + resp.status);
      const buf = await resp.arrayBuffer();
      const sizeKb = (buf.byteLength / 1024).toFixed(1) + ' KB';
      const lbl = document.getElementById('wasmSizeLabel');
      if (lbl) lbl.textContent = sizeKb;

      const res = await WebAssembly.instantiate(buf);
      wasm = res.instance.exports;
      wasmMemory = wasm.memory;
      renderPtr = wasm.get_render_ptr();
    } catch (err) {
      console.warn('Bingo WASM fallback activo:', err);
      wasm = null;
    }
  }

  // Genera una serie oficial de 6 cartones españoles (1..90 sin repetición)
  function generateOfficialStrip() {
    const [sLo, sHi] = getCryptoSeeds();
    if (wasm && wasmMemory) {
      const ptr = wasm.generate_strip(sLo, sHi);
      const view = new Uint8Array(wasmMemory.buffer, ptr, 162);
      const cards = [];
      for (let k = 0; k < 6; k++) {
        cards.push(Array.from(view.subarray(k * 27, (k + 1) * 27)));
      }
      return cards;
    }
    return generateOfficialStripFallback();
  }

  function generateOfficialStripFallback() {
    const colExtra = [3, 4, 4, 4, 4, 4, 4, 4, 5];
    const counts = Array.from({ length: 6 }, () => Array(9).fill(1));
    const cardRem = Array(6).fill(6);
    const colOrder = [0, 1, 2, 3, 4, 5, 6, 7, 8].sort(() => Math.random() - 0.5);

    for (const c of colOrder) {
      const cards = [0, 1, 2, 3, 4, 5].sort((a, b) => (cardRem[b] - cardRem[a]) || (Math.random() - 0.5));
      for (let i = 0; i < colExtra[c]; i++) {
        counts[cards[i]][c]++;
        cardRem[cards[i]]--;
      }
    }
    for (let t = 0; t < 36; t++) {
      const k1 = Math.floor(Math.random() * 6);
      const k2 = Math.floor(Math.random() * 6);
      const c1 = Math.floor(Math.random() * 9);
      const c2 = Math.floor(Math.random() * 9);
      if (k1 !== k2 && c1 !== c2 && counts[k1][c1] < 3 && counts[k2][c2] < 3 && counts[k1][c2] > 1 && counts[k2][c1] > 1) {
        counts[k1][c1]++; counts[k2][c2]++; counts[k1][c2]--; counts[k2][c1]--;
      }
    }
    const pools = [];
    for (let c = 0; c < 9; c++) {
      const lo = c === 0 ? 1 : c * 10;
      const hi = c === 8 ? 90 : c * 10 + 9;
      const arr = [];
      for (let n = lo; n <= hi; n++) arr.push(n);
      arr.sort(() => Math.random() - 0.5);
      pools.push(arr);
    }
    const strip = [];
    for (let k = 0; k < 6; k++) {
      const mask = [Array(9).fill(0), Array(9).fill(0), Array(9).fill(0)];
      const rowRem = [5, 5, 5];
      for (const target of [3, 2, 1]) {
        const cols = [0, 1, 2, 3, 4, 5, 6, 7, 8].sort(() => Math.random() - 0.5);
        for (const c of cols) {
          if (counts[k][c] !== target) continue;
          if (target === 3) {
            mask[0][c] = mask[1][c] = mask[2][c] = 1;
            rowRem[0]--; rowRem[1]--; rowRem[2]--;
          } else {
            const rows = [0, 1, 2].sort((a, b) => (rowRem[b] - rowRem[a]) || (Math.random() - 0.5));
            for (let p = 0; p < target; p++) {
              mask[rows[p]][c] = 1;
              rowRem[rows[p]]--;
            }
          }
        }
      }
      const cells = Array(27).fill(0);
      for (let c = 0; c < 9; c++) {
        const vals = pools[c].splice(0, counts[k][c]).sort((a, b) => a - b);
        let vi = 0;
        for (let r = 0; r < 3; r++) {
          if (mask[r][c]) cells[r * 9 + c] = vals[vi++];
        }
      }
      strip.push(cells);
    }
    return strip;
  }

  // Evalúa un cartón de 27 celdas frente a las bolas extraídas (usa WASM cuando está sincronizado)
  function evaluateCard(cells, drawnSet, useWasmMask) {
    if (useWasmMask && wasm && wasmMemory) {
      const ptr = wasm.get_eval_card_ptr();
      const mem = new Uint8Array(wasmMemory.buffer, ptr, 27);
      for (let i = 0; i < 27; i++) mem[i] = cells[i] || 0;
      const packed = wasm.evaluate_card();
      return {
        rowHits: [packed & 0xf, (packed >>> 4) & 0xf, (packed >>> 8) & 0xf],
        totalHits: (packed >>> 12) & 0x1f,
        hasLine: ((packed >>> 17) & 1) === 1,
        hasBingo: ((packed >>> 18) & 1) === 1,
        lineMask: (packed >>> 19) & 0x7,
        minToLine: (packed >>> 22) & 0xf,
        toBingo: (packed >>> 26) & 0x1f
      };
    }

    const rowHits = [0, 0, 0];
    let totalHits = 0;
    let lineMask = 0;
    let minToLine = 5;
    for (let r = 0; r < 3; r++) {
      let rh = 0;
      for (let c = 0; c < 9; c++) {
        const n = cells[r * 9 + c];
        if (n > 0 && drawnSet.has(n)) {
          rh++;
          totalHits++;
        }
      }
      rowHits[r] = rh;
      if (rh === 5) lineMask |= (1 << r);
      const rem = 5 - rh;
      if (rem < minToLine) minToLine = rem;
    }
    return {
      rowHits,
      totalHits,
      hasLine: lineMask !== 0,
      hasBingo: totalHits === 15,
      lineMask,
      minToLine,
      toBingo: 15 - totalHits
    };
  }

  // =========================================================================
  // ESTADO GLOBAL DE LA APP (ROL ACTIVO: 'lobby' | 'host' | 'player')
  // =========================================================================
  let currentRole = 'lobby';
  let netClient = null;
  let hostState = null;
  let hostPresenceTimer = null;
  let hostAutoSyncTimer = null;

  // Animación del Bombo (Host)
  let drumPhase = 'idle'; // 'idle' | 'spinning' | 'chute'
  let spinStartTime = 0;
  let chuteStartTime = 0;
  let currentOmega = 0.22;
  let pendingDrawnBall = null;
  let drumAnimRunning = false;
  let lastFrameTime = performance.now();
  let autoCallerTimer = null;
  let isAutoCalling = false;
  let toastTimer = null;

  // Estado del Jugador (Player)
  let playerConfig = null; // { roomCode, playerId, name, color, requestedCards, autoDaub }
  let playerRoomState = null; // último state_sync recibido del director
  let playerManualMarks = new Set(); // "cardId:num"
  let playerLastSeenBall = null;
  let playerHeartbeatTimer = null;
  let playerRetryJoinTimer = null;
  let playerSoundEnabled = true;

  // Series generadas para impresión A4
  let printStripsCache = [];

  // Confeti
  let confettiPieces = [];
  let confettiAnimId = null;

  // =========================================================================
  // REFERENCIAS DOM
  // =========================================================================
  const lobbyView = document.getElementById('lobbyView');
  const hostView = document.getElementById('hostView');
  const playerView = document.getElementById('playerView');

  // Lobby
  const lobbyRoomTitleInput = document.getElementById('lobbyRoomTitleInput');
  const lobbyRuleModeSelect = document.getElementById('lobbyRuleModeSelect');
  const lobbyCardPriceInput = document.getElementById('lobbyCardPriceInput');
  const createRoomBtn = document.getElementById('createRoomBtn');
  const resumeRoomBtn = document.getElementById('resumeRoomBtn');
  const resumeRoomCodeLabel = document.getElementById('resumeRoomCodeLabel');
  const playerJoinForm = document.getElementById('playerJoinForm');
  const joinRoomCodeInput = document.getElementById('joinRoomCodeInput');
  const joinCardsCountSelect = document.getElementById('joinCardsCountSelect');
  const joinPlayerNameInput = document.getElementById('joinPlayerNameInput');
  const joinColorPicker = document.getElementById('joinColorPicker');
  let selectedJoinColor = AVATAR_COLORS[0];

  // Host
  const hostRoomCodeDisplay = document.getElementById('hostRoomCodeDisplay');
  const hostNetPill = document.getElementById('hostNetPill');
  const hostNetLabel = document.getElementById('hostNetLabel');
  const hostBallsStat = document.getElementById('hostBallsStat');
  const hostPlayersStat = document.getElementById('hostPlayersStat');
  const hostCardsStat = document.getElementById('hostCardsStat');
  const hostRoomTitleDisplay = document.getElementById('hostRoomTitleDisplay');
  const hostPhaseBadge = document.getElementById('hostPhaseBadge');
  const hostPotSummary = document.getElementById('hostPotSummary');
  const heroBall3d = document.getElementById('heroBall3d');
  const heroBallNumber = document.getElementById('heroBallNumber');
  const heroBallCallText = document.getElementById('heroBallCallText');
  const heroBallNickname = document.getElementById('heroBallNickname');
  const recentBallsStrip = document.getElementById('recentBallsStrip');
  const drumCanvas = document.getElementById('drumCanvas');
  const dCtx = drumCanvas.getContext('2d');
  let drumW = 320, drumH = 280;
  const drumToast = document.getElementById('drumToast');
  const drawBallBtn = document.getElementById('drawBallBtn');
  const drawBallBtnLabel = document.getElementById('drawBallBtnLabel');
  const autoPlayBtn = document.getElementById('autoPlayBtn');
  const autoPlayIcon = document.getElementById('autoPlayIcon');
  const autoPlayLabel = document.getElementById('autoPlayLabel');
  const masterBoardGrid = document.getElementById('masterBoardGrid');
  const boardDrawnCounter = document.getElementById('boardDrawnCounter');
  const boardRemCounter = document.getElementById('boardRemCounter');
  const playersLiveSub = document.getElementById('playersLiveSub');
  const tensionBanner = document.getElementById('tensionBanner');
  const tensionBannerText = document.getElementById('tensionBannerText');
  const winnersRecapStrip = document.getElementById('winnersRecapStrip');
  const hostPlayersList = document.getElementById('hostPlayersList');
  const hostMuteBtn = document.getElementById('hostMuteBtn');
  const hostSoundOnIcon = document.getElementById('hostSoundOnIcon');
  const hostSoundOffIcon = document.getElementById('hostSoundOffIcon');

  // Player
  const playerRoomCodeBadge = document.getElementById('playerRoomCodeBadge');
  const playerNetPill = document.getElementById('playerNetPill');
  const playerNetLabel = document.getElementById('playerNetLabel');
  const playerAvatarDot = document.getElementById('playerAvatarDot');
  const playerNameBadge = document.getElementById('playerNameBadge');
  const pBall3d = document.getElementById('pBall3d');
  const pBallNumber = document.getElementById('pBallNumber');
  const pPhaseBadge = document.getElementById('pPhaseBadge');
  const pDrawnCount = document.getElementById('pDrawnCount');
  const pBallTitle = document.getElementById('pBallTitle');
  const pRecentBalls = document.getElementById('pRecentBalls');
  const pHitAlert = document.getElementById('pHitAlert');
  const playerAutoDaubToggle = document.getElementById('playerAutoDaubToggle');
  const playerCardsMeta = document.getElementById('playerCardsMeta');
  const playerRequestCardBtn = document.getElementById('playerRequestCardBtn');
  const playerClaimBar = document.getElementById('playerClaimBar');
  const playerClaimBtn = document.getElementById('playerClaimBtn');
  const playerClaimBtnText = document.getElementById('playerClaimBtnText');
  const playerWaitingBox = document.getElementById('playerWaitingBox');
  const waitingRoomCode = document.getElementById('waitingRoomCode');
  const playerCardsContainer = document.getElementById('playerCardsContainer');
  const playerRoomPulseText = document.getElementById('playerRoomPulseText');
  const playerMuteBtn = document.getElementById('playerMuteBtn');

  // Modales y Overlay
  const celebrationOverlay = document.getElementById('celebrationOverlay');
  const confettiCanvas = document.getElementById('confettiCanvas');
  const cCtx = confettiCanvas.getContext('2d');
  const celebEyebrow = document.getElementById('celebEyebrow');
  const celebTitle = document.getElementById('celebTitle');
  const celebSubtitle = document.getElementById('celebSubtitle');
  const celebMetaPills = document.getElementById('celebMetaPills');
  const celebWinningCards = document.getElementById('celebWinningCards');
  const celebActions = document.getElementById('celebActions');
  const celebPrimaryBtn = document.getElementById('celebPrimaryBtn');
  const celebSecondaryBtn = document.getElementById('celebSecondaryBtn');
  const celebPlayerWaitHint = document.getElementById('celebPlayerWaitHint');

  const qrModal = document.getElementById('qrModal');
  const qrCanvas = document.getElementById('qrCanvas');
  const qrRoomCodeText = document.getElementById('qrRoomCodeText');
  const qrShareUrlInput = document.getElementById('qrShareUrlInput');

  const playersModal = document.getElementById('playersModal');
  const playersModalSummary = document.getElementById('playersModalSummary');
  const playersManagerList = document.getElementById('playersManagerList');
  const addLocalPlayerForm = document.getElementById('addLocalPlayerForm');
  const localPlayerNameInput = document.getElementById('localPlayerNameInput');
  const localPlayerCardsSelect = document.getElementById('localPlayerCardsSelect');

  const inspectPlayerModal = document.getElementById('inspectPlayerModal');
  const inspectPlayerTitle = document.getElementById('inspectPlayerTitle');
  const inspectPlayerSubtitle = document.getElementById('inspectPlayerSubtitle');
  const inspectCardsGrid = document.getElementById('inspectCardsGrid');

  const printCardsModal = document.getElementById('printCardsModal');
  const printEventLabelInput = document.getElementById('printEventLabelInput');
  const printSheetsCountInput = document.getElementById('printSheetsCountInput');
  const printCardsSummary = document.getElementById('printCardsSummary');
  const printPreviewArea = document.getElementById('printPreviewArea');
  const printSheetRoot = document.getElementById('printSheetRoot');

  const configModal = document.getElementById('configModal');
  const cfgRoomTitleInput = document.getElementById('cfgRoomTitleInput');
  const cfgMaxCardsSelect = document.getElementById('cfgMaxCardsSelect');
  const cfgRuleModeSelect = document.getElementById('cfgRuleModeSelect');
  const cfgSpinSpeedSelect = document.getElementById('cfgSpinSpeedSelect');
  const cfgCardPriceInput = document.getElementById('cfgCardPriceInput');
  const cfgLinePctInput = document.getElementById('cfgLinePctInput');
  const cfgBingoPctInput = document.getElementById('cfgBingoPctInput');
  const cfgSoundToggle = document.getElementById('cfgSoundToggle');
  const cfgVoiceToggle = document.getElementById('cfgVoiceToggle');
  const cfgNicknamesToggle = document.getElementById('cfgNicknamesToggle');
  const cfgAllowLateJoinToggle = document.getElementById('cfgAllowLateJoinToggle');

  const playerBoardModal = document.getElementById('playerBoardModal');
  const playerBoardSummary = document.getElementById('playerBoardSummary');
  const playerMiniBoardGrid = document.getElementById('playerMiniBoardGrid');
  const playerModalRoster = document.getElementById('playerModalRoster');

  // =========================================================================
  // UTILIDADES DE NAVEGACIÓN, MODALES Y CONFETI
  // =========================================================================
  function switchView(role) {
    currentRole = role;
    lobbyView.classList.toggle('active', role === 'lobby');
    hostView.classList.toggle('active', role === 'host');
    playerView.classList.toggle('active', role === 'player');
    document.body.classList.remove('projector-mode');

    if (role === 'host') {
      setTimeout(() => {
        resizeDrumCanvas();
        startDrumLoop();
      }, 40);
    }
  }

  function openModal(el) {
    if (!el) return;
    el.classList.add('open');
    el.setAttribute('aria-hidden', 'false');
  }

  function closeModal(el) {
    if (!el) return;
    el.classList.remove('open');
    el.setAttribute('aria-hidden', 'true');
  }

  function closeAllModals() {
    [qrModal, playersModal, inspectPlayerModal, printCardsModal, configModal, playerBoardModal].forEach(closeModal);
  }

  function isAnyModalOpen() {
    return [qrModal, playersModal, inspectPlayerModal, printCardsModal, configModal, playerBoardModal]
      .some((m) => m && m.classList.contains('open'));
  }

  function showHostToast(msg, duration = 2600) {
    if (!drumToast) return;
    drumToast.textContent = msg;
    drumToast.classList.add('visible');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => drumToast.classList.remove('visible'), duration);
  }

  function setNetBadge(pillEl, labelEl, status, detail) {
    if (!pillEl || !labelEl) return;
    pillEl.classList.remove('is-online', 'is-local');
    if (status === 'online') {
      pillEl.classList.add('is-online');
      labelEl.textContent = 'ONLINE';
      pillEl.title = `Conectado en tiempo real (${detail})`;
    } else if (status === 'local') {
      pillEl.classList.add('is-local');
      labelEl.textContent = 'LOCAL';
    } else {
      labelEl.textContent = detail || 'Conectando...';
    }
  }

  function launchConfetti() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    confettiCanvas.width = Math.floor(w * dpr);
    confettiCanvas.height = Math.floor(h * dpr);
    cCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const colors = ['#fde068', '#f5b938', '#10b981', '#e11d48', '#38bdf8', '#ffffff'];
    confettiPieces = [];
    for (let i = 0; i < 120; i++) {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.5;
      const speed = 7 + Math.random() * 14;
      confettiPieces.push({
        x: w * 0.5 + (Math.random() - 0.5) * 180,
        y: h * 0.45 + (Math.random() - 0.5) * 60,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 2.5,
        w: 6 + Math.random() * 7,
        h: 4 + Math.random() * 5,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.25,
        color: colors[i % colors.length],
        alpha: 1
      });
    }
    if (confettiAnimId) cancelAnimationFrame(confettiAnimId);
    function step() {
      cCtx.clearRect(0, 0, w, h);
      let alive = 0;
      for (const p of confettiPieces) {
        p.vy += 0.24;
        p.vx *= 0.99;
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vrot;
        if (p.y > h * 0.84) p.alpha -= 0.025;
        if (p.alpha > 0.02 && p.y < h + 40) {
          alive++;
          cCtx.save();
          cCtx.globalAlpha = Math.max(0, p.alpha);
          cCtx.translate(p.x, p.y);
          cCtx.rotate(p.rot);
          cCtx.fillStyle = p.color;
          cCtx.fillRect(-p.w * 0.5, -p.h * 0.5, p.w, p.h);
          cCtx.restore();
        }
      }
      if (alive > 0 && celebrationOverlay.classList.contains('open')) {
        confettiAnimId = requestAnimationFrame(step);
      } else {
        confettiAnimId = null;
      }
    }
    confettiAnimId = requestAnimationFrame(step);
  }

  function stopConfetti() {
    if (confettiAnimId) {
      cancelAnimationFrame(confettiAnimId);
      confettiAnimId = null;
    }
    cCtx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
  }

  // =========================================================================
  // RENDERIZADOR COMPARTIDO DE CARTÓN OFICIAL 9x3
  // =========================================================================
  function renderBingoCardElement(card, opts) {
    const options = Object.assign({
      drawnSet: new Set(),
      latestBall: null,
      interactive: false,
      autoDaub: true,
      manualMarks: null,
      highlightLineMask: 0,
      isBingoWin: false,
      phase: 'line',
      ownerName: null,
      onCellClick: null
    }, opts);

    const evalRes = evaluateCard(card.cells, options.drawnSet, false);
    const themeIdx = (card.themeIdx || 0) % 6;

    const cardEl = document.createElement('article');
    cardEl.className = `bingo-card theme-${themeIdx}`;

    const isHot = (options.phase === 'line' && evalRes.minToLine === 1) ||
                  (options.phase === 'bingo' && evalRes.toBingo <= 2);
    if (isHot && !options.isBingoWin) cardEl.classList.add('is-hot');
    if (options.isBingoWin || evalRes.hasBingo) cardEl.classList.add('is-bingo-winner');

    let statusText = '';
    let statusClass = '';
    if (options.isBingoWin || evalRes.hasBingo) {
      statusText = '¡BINGO! 15/15';
      statusClass = 'status-win';
    } else if (options.phase === 'line') {
      if (evalRes.hasLine) {
        statusText = '¡LÍNEA!';
        statusClass = 'status-win';
      } else if (evalRes.minToLine === 1) {
        statusText = '¡A 1 DE LÍNEA!';
        statusClass = 'status-hot';
      } else {
        statusText = `A ${evalRes.minToLine} de línea · ${evalRes.totalHits}/15`;
      }
    } else {
      if (evalRes.toBingo === 1) {
        statusText = '¡A 1 DE BINGO!';
        statusClass = 'status-hot';
      } else {
        statusText = `A ${evalRes.toBingo} de bingo · ${evalRes.totalHits}/15`;
      }
    }

    const headTitle = options.ownerName
      ? `${escapeHtml(options.ownerName)} · CARTÓN #${card.id}`
      : `CARTÓN #${card.id}`;

    const header = document.createElement('div');
    header.className = 'bingo-card-header';
    header.innerHTML = `
      <span class="bingo-card-id">${headTitle}</span>
      <span class="bingo-card-status ${statusClass}">${statusText}</span>
    `;
    cardEl.appendChild(header);

    const grid = document.createElement('div');
    grid.className = 'bingo-card-grid';

    for (let r = 0; r < 3; r++) {
      const rowIsHighlighted = ((options.highlightLineMask >>> r) & 1) === 1;
      for (let c = 0; c < 9; c++) {
        const num = card.cells[r * 9 + c];
        const cell = document.createElement('div');
        if (!num) {
          cell.className = 'b-cell is-blank';
        } else {
          const isCalled = options.drawnSet.has(num);
          const markKey = `${card.id}:${num}`;
          const isMarked = options.autoDaub
            ? isCalled
            : Boolean(options.manualMarks && options.manualMarks.has(markKey));

          cell.className = 'b-cell is-num';
          if (isMarked) cell.classList.add('is-marked');
          else if (isCalled && !options.autoDaub) cell.classList.add('is-called-unmarked');
          if (rowIsHighlighted) cell.classList.add('is-line-win');
          if (options.latestBall === num) cell.classList.add('is-latest-hit');

          cell.innerHTML = `<span>${num}</span>`;

          if (options.interactive && options.onCellClick) {
            cell.addEventListener('click', () => options.onCellClick(card, num, cell));
          }
        }
        grid.appendChild(cell);
      }
    }

    cardEl.appendChild(grid);
    return cardEl;
  }

  // =========================================================================
  // MODO DIRECTOR / SALA (HOST)
  // =========================================================================
  function createFreshHostState(opts) {
    return {
      roomCode: (opts && opts.roomCode) || generateRoomCode(),
      roomTitle: (opts && opts.roomTitle) || 'Sala Bingo Pro',
      ruleMode: (opts && opts.ruleMode) || 'auto',
      cardPrice: Math.max(0, Number(opts && opts.cardPrice) || 0),
      linePct: 30,
      bingoPct: 70,
      spinDurationMs: 1800,
      autoIntervalMs: 6000,
      maxCardsPerPlayer: 6,
      soundEnabled: true,
      voiceEnabled: true,
      nicknamesEnabled: true,
      allowLateJoin: true,
      gameRound: 1,
      phase: 'line', // 'line' | 'bingo' | 'finished'
      drawnBalls: [],
      nextCardSeq: 101,
      stripPool: [],
      players: [],
      lineWinners: [],
      bingoWinners: [],
      activeOverlay: null
    };
  }

  function loadSavedHostState() {
    try {
      const raw = localStorage.getItem(HOST_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.roomCode) return null;
      return Object.assign(createFreshHostState({ roomCode: parsed.roomCode }), parsed);
    } catch (_) {
      return null;
    }
  }

  function saveHostState() {
    if (!hostState) return;
    try {
      localStorage.setItem(HOST_STORAGE_KEY, JSON.stringify(hostState));
    } catch (_) {}
  }

  function allocateCardsForHost(count) {
    const out = [];
    const safeCount = Math.max(1, Math.min(6, Number(count) || 1));
    for (let i = 0; i < safeCount; i++) {
      if (!hostState.stripPool || hostState.stripPool.length === 0) {
        const strip = generateOfficialStrip();
        hostState.stripPool = strip.map((cells, idx) => ({ cells, themeIdx: idx }));
      }
      const next = hostState.stripPool.shift();
      out.push({
        id: hostState.nextCardSeq++,
        themeIdx: next.themeIdx,
        cells: next.cells
      });
    }
    return out;
  }

  function syncWasmWithHostState() {
    if (!wasm || !hostState) return;
    const [sLo, sHi] = getCryptoSeeds();
    wasm.init_drum(sLo, sHi);
    renderPtr = wasm.get_render_ptr();
    for (const b of hostState.drawnBalls) {
      wasm.mark_drawn_ball(b);
    }
  }

  function getRoomShareUrl() {
    if (!hostState) return window.location.href;
    const url = new URL(window.location.href);
    url.search = `?join=${encodeURIComponent(hostState.roomCode)}`;
    url.hash = '';
    return url.toString();
  }

  function buildMasterBoardDOM(container) {
    container.innerHTML = '';
    for (let n = 1; n <= 90; n++) {
      const cell = document.createElement('div');
      cell.className = 'board-cell';
      cell.dataset.num = String(n);
      cell.textContent = String(n);
      container.appendChild(cell);
    }
  }

  function updateBoardDOM(container, drawnBalls) {
    const drawnSet = new Set(drawnBalls);
    const latest = drawnBalls.length > 0 ? drawnBalls[drawnBalls.length - 1] : null;
    const cells = container.querySelectorAll('.board-cell');
    cells.forEach((cell) => {
      const n = Number(cell.dataset.num);
      cell.classList.toggle('is-drawn', drawnSet.has(n));
      cell.classList.toggle('is-latest', n === latest);
    });
  }

  function enterHostMode(stateObj) {
    stopAutoCaller();
    disconnectNet();

    hostState = stateObj;
    // Al restaurar, marcar jugadores remotos como reconectando hasta que respondan
    const now = Date.now();
    hostState.players.forEach((p) => {
      if (!p.isLocal && now - (p.lastSeen || 0) > 35000) p.online = false;
    });

    BingoAudio.setOptions({
      soundEnabled: hostState.soundEnabled,
      voiceEnabled: hostState.voiceEnabled,
      nicknamesEnabled: hostState.nicknamesEnabled
    });

    saveHostState();
    buildMasterBoardDOM(masterBoardGrid);
    syncWasmWithHostState();
    switchView('host');

    // Conectar red online en tiempo real
    netClient = BingoNet.createRoomClient({
      roomCode: hostState.roomCode,
      role: 'host',
      senderId: 'host_' + hostState.roomCode,
      onStatus: (status, detail) => {
        setNetBadge(hostNetPill, hostNetLabel, status, detail);
        if (status === 'online') {
          broadcastHostState();
        }
      },
      onMessage: handleHostIncomingMessage
    });

    // Monitor de presencia de jugadores remotos
    if (hostPresenceTimer) clearInterval(hostPresenceTimer);
    hostPresenceTimer = setInterval(() => {
      if (!hostState) return;
      let changed = false;
      const t = Date.now();
      for (const p of hostState.players) {
        if (!p.isLocal && p.online && t - (p.lastSeen || 0) > 34000) {
          p.online = false;
          changed = true;
        }
      }
      if (changed) {
        renderHostPlayersUI();
      }
    }, 10000);

    // Latido de sincronización periódica para mantener nuevos dispositivos al día
    if (hostAutoSyncTimer) clearInterval(hostAutoSyncTimer);
    hostAutoSyncTimer = setInterval(() => {
      if (hostState && hostState.players.some((p) => !p.isLocal)) {
        broadcastHostState();
      }
    }, 9000);

    renderAllHostUI();
    if (hostState.activeOverlay) {
      openCelebrationOverlay(hostState.activeOverlay, true);
    }

    // Actualizar URL limpia sin recargar
    try {
      const u = new URL(window.location.href);
      u.search = `?host=${encodeURIComponent(hostState.roomCode)}`;
      window.history.replaceState({}, '', u.toString());
    } catch (_) {}
  }

  function broadcastHostState() {
    if (!netClient || !hostState) return;
    const payload = {
      type: 'state_sync',
      roomCode: hostState.roomCode,
      roomTitle: hostState.roomTitle,
      ruleMode: hostState.ruleMode,
      cardPrice: hostState.cardPrice,
      linePct: hostState.linePct,
      bingoPct: hostState.bingoPct,
      maxCardsPerPlayer: hostState.maxCardsPerPlayer,
      gameRound: hostState.gameRound,
      phase: hostState.phase,
      drawnBalls: hostState.drawnBalls,
      players: hostState.players.map((p) => ({
        id: p.id,
        name: p.name,
        color: p.color,
        isLocal: Boolean(p.isLocal),
        online: Boolean(p.online || p.isLocal),
        cards: p.cards
      })),
      lineWinners: hostState.lineWinners,
      bingoWinners: hostState.bingoWinners,
      activeOverlay: hostState.activeOverlay
    };
    netClient.send(payload, 'host');
  }

  function handleHostIncomingMessage(msg) {
    if (!hostState || !msg || !msg.type) return;

    if (msg.type === 'join') {
      const pid = String(msg.playerId || '').slice(0, 32);
      const name = String(msg.name || 'Jugador').trim().slice(0, 24) || 'Jugador';
      const color = AVATAR_COLORS.includes(msg.color) ? msg.color : AVATAR_COLORS[hostState.players.length % AVATAR_COLORS.length];
      const reqCards = Math.max(1, Math.min(hostState.maxCardsPerPlayer, Number(msg.requestedCards) || 2));
      if (!pid) return;

      let existing = hostState.players.find((p) => p.id === pid);
      if (existing) {
        existing.name = name;
        existing.color = color;
        existing.online = true;
        existing.lastSeen = Date.now();
        saveHostState();
        renderAllHostUI();
        broadcastHostState();
        return;
      }

      if (!hostState.allowLateJoin && hostState.drawnBalls.length > 0) {
        netClient.send({
          type: 'join_denied',
          targetId: pid,
          reason: 'La partida ya está iniciada y el director bloqueó nuevas entradas.'
        }, 'host');
        return;
      }

      const newPlayer = {
        id: pid,
        name,
        color,
        isLocal: false,
        online: true,
        lastSeen: Date.now(),
        cards: allocateCardsForHost(reqCards)
      };
      hostState.players.push(newPlayer);
      saveHostState();
      BingoAudio.playerJoin();
      showHostToast(`${name} se ha conectado online (${newPlayer.cards.length} cartones)`);
      renderAllHostUI();
      broadcastHostState();
    } else if (msg.type === 'sync_req') {
      const p = hostState.players.find((x) => x.id === msg.playerId);
      if (p) {
        p.online = true;
        p.lastSeen = Date.now();
      }
      broadcastHostState();
      renderHostPlayersUI();
    } else if (msg.type === 'heartbeat') {
      const p = hostState.players.find((x) => x.id === msg.playerId);
      if (p) {
        const wasOffline = !p.online;
        p.online = true;
        p.lastSeen = Date.now();
        if (wasOffline) renderHostPlayersUI();
      }
    } else if (msg.type === 'request_card') {
      const p = hostState.players.find((x) => x.id === msg.playerId);
      if (!p) return;
      p.online = true;
      p.lastSeen = Date.now();
      if (p.cards.length < hostState.maxCardsPerPlayer) {
        p.cards.push(...allocateCardsForHost(1));
        saveHostState();
        showHostToast(`${p.name} recibió un cartón adicional (#${p.cards[p.cards.length - 1].id})`);
        renderAllHostUI();
        broadcastHostState();
      }
    } else if (msg.type === 'claim') {
      handleManualClaimFromPlayer(msg);
    } else if (msg.type === 'leave') {
      const p = hostState.players.find((x) => x.id === msg.playerId);
      if (p) {
        p.online = false;
        renderHostPlayersUI();
      }
    }
  }

  function handleManualClaimFromPlayer(msg) {
    if (!hostState || hostState.activeOverlay) return;
    const player = hostState.players.find((p) => p.id === msg.playerId);
    if (!player) return;

    const drawnSet = new Set(hostState.drawnBalls);
    const winningBall = hostState.drawnBalls[hostState.drawnBalls.length - 1] || null;
    const claimType = msg.claimType;

    if (claimType === 'line' && hostState.phase === 'line') {
      const verified = [];
      for (const card of player.cards) {
        const ev = evaluateCard(card.cells, drawnSet, true);
        if (ev.hasLine) {
          verified.push({
            playerId: player.id,
            playerName: player.name,
            cardId: card.id,
            cells: card.cells,
            themeIdx: card.themeIdx,
            lineMask: ev.lineMask,
            winningBall
          });
        }
      }
      if (verified.length > 0) {
        triggerLineVictory(verified, winningBall);
      } else {
        netClient.send({ type: 'claim_rejected', targetId: player.id, reason: 'Aún no hay una línea completa verificada.' }, 'host');
      }
    } else if (claimType === 'bingo' && hostState.phase === 'bingo') {
      const verified = [];
      for (const card of player.cards) {
        const ev = evaluateCard(card.cells, drawnSet, true);
        if (ev.hasBingo) {
          verified.push({
            playerId: player.id,
            playerName: player.name,
            cardId: card.id,
            cells: card.cells,
            themeIdx: card.themeIdx,
            lineMask: 0b111,
            winningBall
          });
        }
      }
      if (verified.length > 0) {
        triggerBingoVictory(verified, winningBall);
      } else {
        netClient.send({ type: 'claim_rejected', targetId: player.id, reason: 'El cartón aún no tiene los 15 números cantados.' }, 'host');
      }
    }
  }

  // =========================================================================
  // DETECCIÓN AUTOMÁTICA DE LÍNEA Y BINGO (AUTORITATIVA CON RUST WASM)
  // =========================================================================
  function evaluateAllPlayersAndAutoDetect(winningBall) {
    if (!hostState) return;
    const drawnSet = new Set(hostState.drawnBalls);

    if (hostState.ruleMode !== 'auto') {
      // En modo manual solo avisamos si alguien ya puede cantar
      return;
    }

    if (hostState.phase === 'line') {
      const lineWinners = [];
      for (const p of hostState.players) {
        for (const card of p.cards) {
          const ev = evaluateCard(card.cells, drawnSet, true);
          if (ev.hasLine) {
            lineWinners.push({
              playerId: p.id,
              playerName: p.name,
              cardId: card.id,
              cells: card.cells,
              themeIdx: card.themeIdx,
              lineMask: ev.lineMask,
              winningBall
            });
          }
        }
      }
      if (lineWinners.length > 0) {
        triggerLineVictory(lineWinners, winningBall);
      }
    } else if (hostState.phase === 'bingo') {
      const bingoWinners = [];
      for (const p of hostState.players) {
        for (const card of p.cards) {
          const ev = evaluateCard(card.cells, drawnSet, true);
          if (ev.hasBingo) {
            bingoWinners.push({
              playerId: p.id,
              playerName: p.name,
              cardId: card.id,
              cells: card.cells,
              themeIdx: card.themeIdx,
              lineMask: 0b111,
              winningBall
            });
          }
        }
      }
      if (bingoWinners.length > 0) {
        triggerBingoVictory(bingoWinners, winningBall);
      }
    }
  }

  function computePotBreakdown() {
    if (!hostState) return { total: 0, linePrize: 0, bingoPrize: 0, totalCards: 0 };
    const totalCards = hostState.players.reduce((acc, p) => acc + p.cards.length, 0);
    const total = totalCards * (Number(hostState.cardPrice) || 0);
    const linePrize = total * ((Number(hostState.linePct) || 30) / 100);
    const bingoPrize = total * ((Number(hostState.bingoPct) || 70) / 100);
    return { total, linePrize, bingoPrize, totalCards };
  }

  function triggerLineVictory(winners, winningBall) {
    stopAutoCaller();
    hostState.lineWinners = winners;
    hostState.phase = 'bingo';
    const pot = computePotBreakdown();
    const overlayData = {
      type: 'line',
      winners,
      winningBall,
      drawnCount: hostState.drawnBalls.length,
      prizeTotal: pot.linePrize
    };
    hostState.activeOverlay = overlayData;
    saveHostState();
    renderAllHostUI();
    broadcastHostState();

    BingoAudio.lineFanfare();
    const names = [...new Set(winners.map((w) => w.playerName))].join(' y ');
    BingoAudio.announceEvent(`¡Línea verificada! Enhorabuena a ${names}, con la bola ${winningBall}.`);
    openCelebrationOverlay(overlayData, true);
  }

  function triggerBingoVictory(winners, winningBall) {
    stopAutoCaller();
    hostState.bingoWinners = winners;
    hostState.phase = 'finished';
    const pot = computePotBreakdown();
    const overlayData = {
      type: 'bingo',
      winners,
      winningBall,
      drawnCount: hostState.drawnBalls.length,
      prizeTotal: pot.bingoPrize
    };
    hostState.activeOverlay = overlayData;
    saveHostState();
    renderAllHostUI();
    broadcastHostState();

    BingoAudio.bingoFanfare();
    const names = [...new Set(winners.map((w) => w.playerName))].join(' y ');
    BingoAudio.announceEvent(`¡Bingo! ¡Bingo verificado! Ganador: ${names}, con la bola ${winningBall}. ¡Enhorabuena!`);
    openCelebrationOverlay(overlayData, true);
  }

  function openCelebrationOverlay(data, isHost) {
    if (!data) return;
    const isBingo = data.type === 'bingo';
    const uniqueNames = [...new Set(data.winners.map((w) => w.playerName))];
    const isTie = uniqueNames.length > 1;

    celebEyebrow.textContent = isBingo
      ? (isTie ? '¡BINGO COMPARTIDO VERIFICADO!' : '¡BINGO OFICIAL VERIFICADO!')
      : (isTie ? '¡LÍNEA COMPARTIDA VERIFICADA!' : '¡LÍNEA OFICIAL VERIFICADA!');

    celebTitle.textContent = uniqueNames.join(' · ');
    celebSubtitle.textContent = isBingo
      ? `Cartón completo de 15 aciertos en la bola #${data.drawnCount} (número ${data.winningBall})`
      : `Primera línea de 5 números completada con la bola ${data.winningBall}`;

    celebMetaPills.innerHTML = '';
    const pills = [
      `Bola ganadora: ${data.winningBall}`,
      `Bolas cantadas: ${data.drawnCount}/90`
    ];
    if (data.prizeTotal > 0) {
      const share = data.prizeTotal / data.winners.length;
      pills.push(isTie
        ? `Premio: ${formatEuro(data.prizeTotal)} (${formatEuro(share)} c/u)`
        : `Premio: ${formatEuro(data.prizeTotal)}`);
    }
    pills.forEach((txt) => {
      const s = document.createElement('span');
      s.className = 'celeb-pill';
      s.textContent = txt;
      celebMetaPills.appendChild(s);
    });

    const drawnSet = new Set(
      isHost ? hostState.drawnBalls : (playerRoomState ? playerRoomState.drawnBalls : [])
    );
    celebWinningCards.innerHTML = '';
    data.winners.slice(0, 3).forEach((w) => {
      const cardEl = renderBingoCardElement(
        { id: w.cardId, themeIdx: w.themeIdx, cells: w.cells },
        {
          drawnSet,
          latestBall: w.winningBall,
          interactive: false,
          autoDaub: true,
          highlightLineMask: w.lineMask || (isBingo ? 0b111 : 0),
          isBingoWin: isBingo,
          phase: isBingo ? 'finished' : 'line',
          ownerName: w.playerName
        }
      );
      celebWinningCards.appendChild(cardEl);
    });

    if (isHost) {
      celebActions.style.display = 'flex';
      celebPlayerWaitHint.style.display = 'none';
      if (isBingo) {
        celebPrimaryBtn.textContent = '🎉 Nueva Partida (repartir cartones)';
        celebSecondaryBtn.style.display = 'inline-flex';
      } else {
        celebPrimaryBtn.textContent = 'Continuar jugando por BINGO →';
        celebSecondaryBtn.style.display = 'none';
      }
    } else {
      celebActions.style.display = 'none';
      celebPlayerWaitHint.style.display = 'block';
      celebPlayerWaitHint.textContent = isBingo
        ? 'Partida finalizada · Esperando a que el director inicie la siguiente ronda...'
        : '¡Enhorabuena! Esperando a que el director continúe para jugar por BINGO...';
    }

    celebrationOverlay.classList.add('open');
    celebrationOverlay.setAttribute('aria-hidden', 'false');
    launchConfetti();
  }

  function closeCelebrationOverlay() {
    celebrationOverlay.classList.remove('open');
    celebrationOverlay.setAttribute('aria-hidden', 'true');
    stopConfetti();
  }

  // =========================================================================
  // EXTRACCIÓN DE BOLAS Y AUTO-CANTADOR (HOST)
  // =========================================================================
  function startBallDraw() {
    if (!hostState || drumPhase !== 'idle') return;
    if (hostState.activeOverlay) return;
    if (hostState.phase === 'finished') {
      showHostToast('Partida finalizada · Pulsa «Nueva Partida» para empezar otra ronda');
      return;
    }
    if (hostState.drawnBalls.length >= 90) {
      showHostToast('Ya han salido las 90 bolas del bombo');
      stopAutoCaller();
      return;
    }

    BingoAudio.ensure();
    drumPhase = 'spinning';
    spinStartTime = performance.now();
    pendingDrawnBall = null;
    if (wasm) wasm.agitate(3.4);
    updateHostDrawButton();
  }

  function extractBallFromWasm() {
    let ballNum = -1;
    if (wasm) {
      const [eLo, eHi] = getCryptoSeeds();
      ballNum = wasm.draw_ball(eLo, eHi);
    } else {
      const drawn = new Set(hostState.drawnBalls);
      const avail = [];
      for (let n = 1; n <= 90; n++) if (!drawn.has(n)) avail.push(n);
      if (avail.length > 0) {
        ballNum = avail[Math.floor(Math.random() * avail.length)];
      }
    }

    if (ballNum < 1 || ballNum > 90) {
      drumPhase = 'idle';
      stopAutoCaller();
      updateHostDrawButton();
      return;
    }

    pendingDrawnBall = ballNum;
    drumPhase = 'chute';
    chuteStartTime = performance.now();
    BingoAudio.chuteDrop();
    updateHostDrawButton();
  }

  function commitDrawnBall() {
    const ballNum = pendingDrawnBall;
    pendingDrawnBall = null;
    drumPhase = 'idle';
    if (!ballNum || !hostState) return;

    if (!hostState.drawnBalls.includes(ballNum)) {
      hostState.drawnBalls.push(ballNum);
    }
    saveHostState();
    renderAllHostUI(true);
    broadcastHostState();

    // Cantar bola con voz española
    BingoAudio.callBall(ballNum);

    // Evaluar automáticamente Línea y Bingo en todos los cartones activos
    evaluateAllPlayersAndAutoDetect(ballNum);

    // Programar siguiente bola si Auto-cantador sigue activo y no saltó celebración
    if (isAutoCalling && !hostState.activeOverlay && hostState.phase !== 'finished' && hostState.drawnBalls.length < 90) {
      scheduleNextAutoBall();
    }
  }

  function scheduleNextAutoBall() {
    if (autoCallerTimer) clearTimeout(autoCallerTimer);
    const delay = Math.max(1500, (hostState.autoIntervalMs || 6000) - (hostState.spinDurationMs || 1800));
    autoCallerTimer = setTimeout(() => {
      if (isAutoCalling && currentRole === 'host' && drumPhase === 'idle' && !hostState.activeOverlay && hostState.phase !== 'finished') {
        startBallDraw();
      }
    }, delay);
  }

  function toggleAutoCaller() {
    if (!hostState) return;
    if (isAutoCalling) {
      stopAutoCaller();
      showHostToast('Auto-cantador en pausa');
    } else {
      if (hostState.phase === 'finished') {
        showHostToast('Pulsa «Nueva Partida» antes de iniciar el auto-cantador');
        return;
      }
      BingoAudio.ensure();
      isAutoCalling = true;
      updateAutoPlayUI();
      showHostToast(`Auto-cantador activado (cada ${hostState.autoIntervalMs / 1000} s)`);
      if (drumPhase === 'idle' && !hostState.activeOverlay) {
        startBallDraw();
      }
    }
  }

  function stopAutoCaller() {
    isAutoCalling = false;
    if (autoCallerTimer) {
      clearTimeout(autoCallerTimer);
      autoCallerTimer = null;
    }
    updateAutoPlayUI();
  }

  function startNewGameRound(redealCards) {
    if (!hostState) return;
    stopAutoCaller();
    closeCelebrationOverlay();
    drumPhase = 'idle';
    pendingDrawnBall = null;

    hostState.gameRound = (hostState.gameRound || 1) + 1;
    hostState.phase = 'line';
    hostState.drawnBalls = [];
    hostState.lineWinners = [];
    hostState.bingoWinners = [];
    hostState.activeOverlay = null;
    hostState.stripPool = [];

    if (redealCards) {
      for (const p of hostState.players) {
        const cnt = Math.max(1, p.cards.length);
        p.cards = allocateCardsForHost(cnt);
      }
    }

    syncWasmWithHostState();
    saveHostState();
    renderAllHostUI();
    broadcastHostState();
    showHostToast(`Ronda #${hostState.gameRound} lista · Bombo de 90 bolas recargado`);
  }

  // =========================================================================
  // RENDERIZADO DE INTERFAZ HOST (BOMBO, TABLERO, JUGADORES Y TERMÓMETRO)
  // =========================================================================
  function renderAllHostUI(animateHeroBall) {
    if (!hostState) return;

    hostRoomCodeDisplay.textContent = hostState.roomCode;
    hostRoomTitleDisplay.textContent = hostState.roomTitle;

    const drawnCount = hostState.drawnBalls.length;
    const remCount = 90 - drawnCount;
    const totalCards = hostState.players.reduce((s, p) => s + p.cards.length, 0);

    hostBallsStat.textContent = `${drawnCount}/90`;
    hostPlayersStat.textContent = String(hostState.players.length);
    hostCardsStat.textContent = String(totalCards);
    boardDrawnCounter.textContent = `${drawnCount} / 90`;
    boardRemCounter.textContent = `${remCount} en bombo`;

    // Fase y Bote
    hostPhaseBadge.className = 'phase-pill';
    if (hostState.phase === 'line') {
      hostPhaseBadge.classList.add('phase-line');
      hostPhaseBadge.textContent = 'FASE 1 · POR LÍNEA';
    } else if (hostState.phase === 'bingo') {
      hostPhaseBadge.classList.add('phase-bingo');
      hostPhaseBadge.textContent = 'FASE 2 · POR BINGO';
    } else {
      hostPhaseBadge.classList.add('phase-finished');
      hostPhaseBadge.textContent = 'PARTIDA FINALIZADA';
    }

    const pot = computePotBreakdown();
    if (pot.total > 0) {
      hostPotSummary.style.display = 'inline-block';
      hostPotSummary.textContent = `Bote ${formatEuro(pot.total)} · Línea ${formatEuro(pot.linePrize)} · Bingo ${formatEuro(pot.bingoPrize)}`;
    } else {
      hostPotSummary.style.display = 'none';
    }

    // Bola actual Hero
    const latest = drawnCount > 0 ? hostState.drawnBalls[drawnCount - 1] : null;
    if (latest) {
      const theme = BALL_THEMES[ballThemeIndex(latest)];
      heroBall3d.className = `hero-ball-3d ${theme.css}`;
      if (animateHeroBall) {
        void heroBall3d.offsetWidth;
        heroBall3d.classList.add('pop-in');
      }
      heroBallNumber.textContent = String(latest);
      heroBallCallText.textContent = `Número ${latest}`;
      const nick = hostState.nicknamesEnabled ? BingoAudio.getNickname(latest) : '';
      heroBallNickname.textContent = nick ? `«${nick}»` : `Bola #${drawnCount} de 90`;
    } else {
      heroBall3d.className = 'hero-ball-3d ball-idle';
      heroBallNumber.textContent = '—';
      heroBallCallText.textContent = `Ronda #${hostState.gameRound} · Listo para empezar`;
      heroBallNickname.textContent = 'Pulsa «Sacar Bola» o comparte el QR para conectar móviles';
    }

    // Últimas 7 bolas
    recentBallsStrip.innerHTML = '';
    if (drawnCount === 0) {
      recentBallsStrip.innerHTML = '<span class="recent-placeholder">Últimas bolas extraídas aparecerán aquí</span>';
    } else {
      const recent = hostState.drawnBalls.slice(-7).reverse();
      recent.forEach((b, idx) => {
        const theme = BALL_THEMES[ballThemeIndex(b)];
        const el = document.createElement('div');
        el.className = `mini-ball ${theme.css}${idx === 0 ? ' is-latest' : ''}`;
        el.innerHTML = `<span>${b}</span>`;
        recentBallsStrip.appendChild(el);
      });
    }

    // Tablero 1-90
    updateBoardDOM(masterBoardGrid, hostState.drawnBalls);

    // Jugadores, termómetro y botones
    renderHostPlayersUI();
    updateHostDrawButton();
    updateAutoPlayUI();
    updateHostSoundUI();

    // Sincronizar chips de intervalo
    document.querySelectorAll('.interval-chip').forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.ms) === hostState.autoIntervalMs);
    });
  }

  function renderHostPlayersUI() {
    if (!hostState) return;
    const drawnSet = new Set(hostState.drawnBalls);
    const totalCards = hostState.players.reduce((s, p) => s + p.cards.length, 0);
    const onlineCount = hostState.players.filter((p) => p.online || p.isLocal).length;
    playersLiveSub.textContent = `${onlineCount}/${hostState.players.length} activos · ${totalCards} cartones en juego`;

    // Resumen de ganadores de la ronda
    winnersRecapStrip.innerHTML = '';
    const recapItems = [];
    if (hostState.lineWinners.length > 0) {
      const names = [...new Set(hostState.lineWinners.map((w) => w.playerName))].join(', ');
      recapItems.push(`⭐ LÍNEA: ${names}`);
    }
    if (hostState.bingoWinners.length > 0) {
      const names = [...new Set(hostState.bingoWinners.map((w) => w.playerName))].join(', ');
      recapItems.push(`🏆 BINGO: ${names}`);
    }
    if (recapItems.length > 0) {
      winnersRecapStrip.style.display = 'flex';
      recapItems.forEach((t) => {
        const span = document.createElement('span');
        span.className = 'winner-chip';
        span.textContent = t;
        winnersRecapStrip.appendChild(span);
      });
    } else {
      winnersRecapStrip.style.display = 'none';
    }

    // Evaluar proximidad de cada jugador (en WASM)
    let hotOneAwayCount = 0;
    let bestMetric = 99;
    const playerSummaries = hostState.players.map((p) => {
      let minLine = 5;
      let minBingo = 15;
      let bestHits = 0;
      let hasLine = false;
      let hasBingo = false;
      for (const c of p.cards) {
        const ev = evaluateCard(c.cells, drawnSet, true);
        if (ev.minToLine < minLine) minLine = ev.minToLine;
        if (ev.toBingo < minBingo) minBingo = ev.toBingo;
        if (ev.totalHits > bestHits) bestHits = ev.totalHits;
        if (ev.hasLine) hasLine = true;
        if (ev.hasBingo) hasBingo = true;
      }
      const metric = hostState.phase === 'line' ? minLine : minBingo;
      if (metric < bestMetric) bestMetric = metric;
      if (metric === 1) hotOneAwayCount++;
      return { player: p, minLine, minBingo, bestHits, hasLine, hasBingo, metric };
    });

    // Ordenar jugadores: más cerca de ganar arriba
    playerSummaries.sort((a, b) => a.metric - b.metric || b.bestHits - a.bestHits);

    // Termómetro de tensión en vivo
    tensionBanner.classList.remove('is-hot', 'is-critical');
    if (hostState.players.length === 0) {
      tensionBannerText.textContent = 'Comparte el QR o pulsa «+ Pestaña Jugador» para conectar jugadores online';
    } else if (hostState.phase === 'finished') {
      tensionBanner.classList.add('is-hot');
      tensionBannerText.textContent = '¡Ronda completada! Pulsa «Nueva Partida» para repartir nuevos cartones';
    } else if (hotOneAwayCount > 0) {
      tensionBanner.classList.add('is-critical');
      const goal = hostState.phase === 'line' ? 'LÍNEA' : 'BINGO';
      tensionBannerText.textContent = hotOneAwayCount === 1
        ? `🔥 ¡1 jugador a SOLO 1 BOLA de cantar ${goal}!`
        : `🔥 ¡${hotOneAwayCount} jugadores a SOLO 1 BOLA de cantar ${goal}!`;
    } else if (bestMetric <= 2 && hostState.drawnBalls.length > 0) {
      tensionBanner.classList.add('is-hot');
      const goal = hostState.phase === 'line' ? 'LÍNEA' : 'BINGO';
      tensionBannerText.textContent = `⚡ Tensión en la sala: el mejor cartón está a ${bestMetric} bolas de ${goal}`;
    } else {
      const goal = hostState.phase === 'line' ? 'LÍNEA' : 'BINGO';
      tensionBannerText.textContent = `Evaluación WASM activa · ${totalCards} cartones compitiendo por ${goal}`;
    }

    // Lista de jugadores en vivo
    hostPlayersList.innerHTML = '';
    if (playerSummaries.length === 0) {
      hostPlayersList.innerHTML = `
        <div class="empty-players-state">
          <span>Aún no hay jugadores en la sala.</span>
          <button type="button" class="btn-small-gold" id="emptyOpenQrBtn">Mostrar QR para conectar móviles</button>
        </div>
      `;
      const btn = document.getElementById('emptyOpenQrBtn');
      if (btn) btn.addEventListener('click', openQrModal);
    } else {
      playerSummaries.forEach(({ player, minLine, minBingo, hasLine, hasBingo }) => {
        const row = document.createElement('div');
        row.className = 'player-row-card';
        row.title = 'Pulsa para inspeccionar sus cartones en vivo';

        const initials = player.name.slice(0, 2).toUpperCase();
        let tagText = '';
        let tagClass = '';
        if (hasBingo) {
          tagText = '🏆 BINGO';
          tagClass = 'tag-win';
        } else if (hostState.phase === 'line') {
          if (hasLine) { tagText = '⭐ LÍNEA'; tagClass = 'tag-win'; }
          else if (minLine === 1) { tagText = '🔥 A 1 LÍNEA'; tagClass = 'tag-hot'; }
          else { tagText = `A ${minLine} línea`; }
        } else {
          if (minBingo === 1) { tagText = '🔥 A 1 BINGO'; tagClass = 'tag-hot'; }
          else { tagText = `A ${minBingo} bingo`; }
        }

        const connType = player.isLocal ? 'Presencial' : (player.online ? 'Online' : 'Reconectando');
        row.innerHTML = `
          <div class="player-row-left">
            <div class="player-avatar-circle" style="background:${escapeHtml(player.color)}">
              ${escapeHtml(initials)}
              <span class="player-online-indicator ${player.online || player.isLocal ? 'online' : ''}"></span>
            </div>
            <div class="player-row-meta">
              <div class="player-row-name">${escapeHtml(player.name)}</div>
              <div class="player-row-sub">${player.cards.length} ${player.cards.length === 1 ? 'cartón' : 'cartones'} · ${connType}</div>
            </div>
          </div>
          <div class="player-row-right">
            <span class="progress-tag ${tagClass}">${tagText}</span>
          </div>
        `;
        row.addEventListener('click', () => openInspectPlayerModal(player.id));
        hostPlayersList.appendChild(row);
      });
    }

    // Si el modal de gestión de jugadores está abierto, refrescarlo también
    if (playersModal.classList.contains('open')) {
      renderPlayersManagerModal();
    }
  }

  function updateHostDrawButton() {
    if (!hostState) return;
    if (drumPhase === 'spinning') {
      drawBallBtn.disabled = true;
      drawBallBtnLabel.textContent = 'MEZCLANDO BOLAS...';
    } else if (drumPhase === 'chute') {
      drawBallBtn.disabled = true;
      drawBallBtnLabel.textContent = `¡BOLA ${pendingDrawnBall}!`;
    } else if (hostState.phase === 'finished') {
      drawBallBtn.disabled = false;
      drawBallBtnLabel.textContent = 'PARTIDA FINALIZADA · NUEVA RONDA';
    } else {
      drawBallBtn.disabled = false;
      drawBallBtnLabel.textContent = hostState.drawnBalls.length === 0 ? 'GIRAR BOMBO Y SACAR 1.ª BOLA' : 'SACAR BOLA';
    }
  }

  function updateAutoPlayUI() {
    autoPlayBtn.classList.toggle('is-running', isAutoCalling);
    autoPlayIcon.textContent = isAutoCalling ? '⏸' : '▶';
    autoPlayLabel.textContent = isAutoCalling ? 'Pausar Auto' : 'Auto';
  }

  function updateHostSoundUI() {
    if (!hostState) return;
    hostSoundOnIcon.style.display = hostState.soundEnabled ? 'block' : 'none';
    hostSoundOffIcon.style.display = hostState.soundEnabled ? 'none' : 'block';
    hostMuteBtn.classList.toggle('muted', !hostState.soundEnabled);
  }

  // =========================================================================
  // RENDERIZADO DEL BOMBO 3D EN CANVAS 2D (60 FPS · RUST WASM)
  // =========================================================================
  function resizeDrumCanvas() {
    if (!drumCanvas || !drumCanvas.parentElement) return;
    const rect = drumCanvas.parentElement.getBoundingClientRect();
    if (rect.width < 20 || rect.height < 20) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    drumW = Math.floor(rect.width);
    drumH = Math.floor(rect.height);
    drumCanvas.width = Math.floor(drumW * dpr);
    drumCanvas.height = Math.floor(drumH * dpr);
    dCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function drawGlossyBall(ctx, x, y, r, rot, theme, labelText, glow) {
    ctx.save();
    ctx.translate(x, y);
    if (glow) {
      ctx.shadowColor = theme.hi;
      ctx.shadowBlur = r * 1.1;
    }
    const grad = ctx.createRadialGradient(-r * 0.32, -r * 0.34, r * 0.08, 0, 0, r);
    grad.addColorStop(0, theme.hi);
    grad.addColorStop(0.58, theme.mid);
    grad.addColorStop(1, theme.lo);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.save();
    ctx.rotate(rot * 0.35);
    const medR = r * 0.62;
    ctx.fillStyle = '#fdf9f0';
    ctx.beginPath();
    ctx.arc(0, 0, medR, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#111827';
    ctx.font = `800 ${Math.max(8, Math.round(r * 0.85))}px 'JetBrains Mono', monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(labelText), 0, 0.8);
    ctx.restore();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.3, -r * 0.36, r * 0.34, r * 0.18, -0.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function startDrumLoop() {
    if (drumAnimRunning) return;
    drumAnimRunning = true;
    lastFrameTime = performance.now();
    requestAnimationFrame(renderDrumLoop);
  }

  function renderDrumLoop(now) {
    if (currentRole !== 'host') {
      drumAnimRunning = false;
      return;
    }
    const dt = Math.min(0.033, Math.max(0.001, (now - lastFrameTime) / 1000));
    lastFrameTime = now;

    if (drumPhase === 'spinning') {
      const elapsed = now - spinStartTime;
      const dur = (hostState && hostState.spinDurationMs) || 1800;
      const progress = Math.min(1, elapsed / dur);
      if (progress < 0.18) {
        currentOmega = 0.25 + (progress / 0.18) * 7.0;
      } else if (progress < 0.72) {
        currentOmega = 7.25 + Math.sin(elapsed * 0.009) * 0.65;
      } else {
        const t = (progress - 0.72) / 0.28;
        currentOmega = 0.55 + (1 - Math.pow(t, 2.2)) * 6.7;
      }
      if (progress >= 1) extractBallFromWasm();
    } else if (drumPhase === 'chute') {
      currentOmega *= 0.91;
      if (now - chuteStartTime >= 680) {
        commitDrawnBall();
      }
    } else {
      currentOmega += (0.2 - currentOmega) * 0.05;
    }

    let impactEnergy = 0;
    let drumAngle = 0;
    if (wasm) {
      impactEnergy = wasm.step_physics(dt, currentOmega);
      drumAngle = wasm.get_drum_angle();
    }
    if (drumPhase === 'spinning' && impactEnergy > 0.28) {
      BingoAudio.clack(impactEnergy);
    }

    dCtx.clearRect(0, 0, drumW, drumH);

    const minDim = Math.min(drumW * 0.74, drumH * 0.86);
    const drumR = Math.max(82, minDim * 0.45);
    const cx = drumW * 0.43;
    const cy = drumH * 0.46;

    // Halo cálido detrás del bombo
    const bgGlow = dCtx.createRadialGradient(cx, cy, drumR * 0.2, cx, cy, drumR * 1.48);
    if (drumPhase === 'spinning') {
      bgGlow.addColorStop(0, 'rgba(245, 185, 56, 0.18)');
      bgGlow.addColorStop(0.55, 'rgba(16, 185, 129, 0.09)');
      bgGlow.addColorStop(1, 'rgba(6, 12, 18, 0)');
    } else {
      bgGlow.addColorStop(0, 'rgba(16, 185, 129, 0.13)');
      bgGlow.addColorStop(0.55, 'rgba(245, 185, 56, 0.06)');
      bgGlow.addColorStop(1, 'rgba(6, 12, 18, 0)');
    }
    dCtx.fillStyle = bgGlow;
    dCtx.fillRect(0, 0, drumW, drumH);

    // Pedestal metálico A-Frame
    const baseY = cy + drumR + Math.min(36, drumH * 0.1);
    const legSpread = drumR * 0.92;
    const floorGrad = dCtx.createRadialGradient(cx, baseY + 5, 8, cx, baseY + 5, legSpread * 1.35);
    floorGrad.addColorStop(0, 'rgba(0, 0, 0, 0.65)');
    floorGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    dCtx.fillStyle = floorGrad;
    dCtx.beginPath();
    dCtx.ellipse(cx, baseY + 5, legSpread * 1.35, 14, 0, 0, Math.PI * 2);
    dCtx.fill();

    dCtx.lineCap = 'round';
    dCtx.lineJoin = 'round';
    const standGrad = dCtx.createLinearGradient(cx - legSpread, cy, cx + legSpread, baseY);
    standGrad.addColorStop(0, '#334155');
    standGrad.addColorStop(0.5, '#64748b');
    standGrad.addColorStop(1, '#1e293b');
    dCtx.strokeStyle = standGrad;
    dCtx.lineWidth = Math.max(6, drumR * 0.062);
    dCtx.beginPath();
    dCtx.moveTo(cx - drumR * 1.07, cy);
    dCtx.lineTo(cx - legSpread, baseY);
    dCtx.moveTo(cx + drumR * 1.07, cy);
    dCtx.lineTo(cx + legSpread, baseY);
    dCtx.moveTo(cx - legSpread * 1.06, baseY);
    dCtx.lineTo(cx + legSpread * 1.15, baseY);
    dCtx.stroke();

    // Raíl / canaleta de salida
    const chuteStartX = cx + drumR * 0.66;
    const chuteStartY = cy + drumR * 0.72;
    const chuteBendX = cx + drumR * 1.02;
    const chuteBendY = baseY - 10;
    const chuteEndX = Math.min(drumW - 20, cx + drumR * 1.78);
    const chuteEndY = baseY - 10;

    dCtx.strokeStyle = 'rgba(245, 185, 56, 0.6)';
    dCtx.lineWidth = 3.5;
    dCtx.beginPath();
    dCtx.moveTo(chuteStartX, chuteStartY - 7);
    dCtx.quadraticCurveTo(chuteBendX - 6, chuteBendY - 9, chuteEndX, chuteEndY - 8);
    dCtx.stroke();

    dCtx.strokeStyle = 'rgba(148, 163, 184, 0.6)';
    dCtx.beginPath();
    dCtx.moveTo(chuteStartX - 6, chuteStartY + 7);
    dCtx.quadraticCurveTo(chuteBendX - 12, chuteBendY + 6, chuteEndX, chuteEndY + 6);
    dCtx.stroke();

    dCtx.strokeStyle = '#f5b938';
    dCtx.beginPath();
    dCtx.moveTo(chuteEndX, chuteEndY - 13);
    dCtx.lineTo(chuteEndX, chuteEndY + 10);
    dCtx.stroke();

    // Últimas 5 bolas reposando en el raíl
    if (hostState && hostState.drawnBalls.length > 0) {
      const trayBalls = hostState.drawnBalls.slice(-5);
      const trayR = Math.max(10, Math.min(15, drumR * 0.1));
      trayBalls.forEach((b, idx) => {
        const bx = chuteEndX - trayR - 4 - idx * (trayR * 2.08);
        if (bx > chuteBendX - 4) {
          drawGlossyBall(dCtx, bx, chuteEndY - 2, trayR, 0, BALL_THEMES[ballThemeIndex(b)], b, false);
        }
      });
    }

    // Interior del bombo + jaula giratoria + bolas Rust WASM
    dCtx.save();
    dCtx.beginPath();
    dCtx.arc(cx, cy, drumR, 0, Math.PI * 2);
    const innerGrad = dCtx.createRadialGradient(cx - drumR * 0.2, cy - drumR * 0.25, drumR * 0.1, cx, cy, drumR);
    innerGrad.addColorStop(0, 'rgba(16, 36, 48, 0.88)');
    innerGrad.addColorStop(0.75, 'rgba(8, 18, 28, 0.95)');
    innerGrad.addColorStop(1, 'rgba(4, 9, 14, 0.99)');
    dCtx.fillStyle = innerGrad;
    dCtx.fill();
    dCtx.clip();

    dCtx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    dCtx.lineWidth = 1.4;
    for (let s = 0; s < 12; s++) {
      const a = drumAngle + (s * Math.PI * 2) / 12;
      dCtx.beginPath();
      dCtx.moveTo(cx, cy);
      dCtx.lineTo(cx + Math.cos(a) * drumR, cy + Math.sin(a) * drumR);
      dCtx.stroke();
    }
    dCtx.beginPath();
    dCtx.arc(cx, cy, drumR * 0.68, 0, Math.PI * 2);
    dCtx.stroke();
    dCtx.beginPath();
    dCtx.arc(cx, cy, drumR * 0.36, 0, Math.PI * 2);
    dCtx.stroke();

    // 3 palas mezcladoras internas doradas
    for (let b = 0; b < 3; b++) {
      const ba = drumAngle + b * ((Math.PI * 2) / 3);
      dCtx.strokeStyle = 'rgba(245, 185, 56, 0.56)';
      dCtx.lineWidth = Math.max(4, drumR * 0.036);
      dCtx.lineCap = 'round';
      dCtx.beginPath();
      dCtx.moveTo(cx + Math.cos(ba) * drumR * 0.42, cy + Math.sin(ba) * drumR * 0.42);
      dCtx.lineTo(cx + Math.cos(ba) * drumR * 0.96, cy + Math.sin(ba) * drumR * 0.96);
      dCtx.stroke();
    }

    // Dibujar las bolas físicas desde memoria lineal Rust WASM
    if (wasm && wasmMemory && renderPtr) {
      const visCount = wasm.get_vis_count();
      const buf = new Float32Array(wasmMemory.buffer, renderPtr, visCount * BALL_STRIDE);
      for (let i = 0; i < visCount; i++) {
        const base = i * BALL_STRIDE;
        if (buf[base + 6] < 0.5) continue;
        const bx = cx + buf[base] * drumR;
        const by = cy + buf[base + 1] * drumR;
        const brot = buf[base + 2];
        const br = buf[base + 3] * drumR;
        const cIdx = Math.floor(buf[base + 4]) % BALL_THEMES.length;
        const num = Math.floor(buf[base + 5]);
        drawGlossyBall(dCtx, bx, by, br, brot, BALL_THEMES[cIdx], num, false);
      }
    }

    // Rejilla frontal y reflejo cristalino
    dCtx.strokeStyle = 'rgba(226, 232, 240, 0.12)';
    dCtx.lineWidth = 1.5;
    for (let s = 0; s < 6; s++) {
      const a = drumAngle + (s * Math.PI) / 3;
      dCtx.beginPath();
      dCtx.moveTo(cx + Math.cos(a) * drumR * 0.14, cy + Math.sin(a) * drumR * 0.14);
      dCtx.lineTo(cx + Math.cos(a) * drumR, cy + Math.sin(a) * drumR);
      dCtx.stroke();
    }
    const glassGrad = dCtx.createLinearGradient(cx - drumR * 0.6, cy - drumR, cx + drumR * 0.3, cy);
    glassGrad.addColorStop(0, 'rgba(255, 255, 255, 0.13)');
    glassGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.02)');
    glassGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    dCtx.fillStyle = glassGrad;
    dCtx.beginPath();
    dCtx.ellipse(cx - drumR * 0.15, cy - drumR * 0.42, drumR * 0.72, drumR * 0.36, -0.35, 0, Math.PI * 2);
    dCtx.fill();
    dCtx.restore();

    // Aro metálico dorado/acero del bombo
    const rimGrad = dCtx.createLinearGradient(cx - drumR, cy - drumR, cx + drumR, cy + drumR);
    rimGrad.addColorStop(0, '#fde068');
    rimGrad.addColorStop(0.32, '#f59e0b');
    rimGrad.addColorStop(0.6, '#94a3b8');
    rimGrad.addColorStop(0.82, '#10b981');
    rimGrad.addColorStop(1, '#b45309');
    dCtx.strokeStyle = rimGrad;
    dCtx.lineWidth = Math.max(6, drumR * 0.055);
    dCtx.beginPath();
    dCtx.arc(cx, cy, drumR, 0, Math.PI * 2);
    dCtx.stroke();

    // Remaches
    dCtx.fillStyle = '#fef3c7';
    for (let k = 0; k < 12; k++) {
      const a = drumAngle + (k * Math.PI * 2) / 12;
      dCtx.beginPath();
      dCtx.arc(cx + Math.cos(a) * drumR, cy + Math.sin(a) * drumR, 2.1, 0, Math.PI * 2);
      dCtx.fill();
    }

    // Eje central y manivela
    const hubGrad = dCtx.createRadialGradient(cx - 3, cy - 3, 2, cx, cy, drumR * 0.13);
    hubGrad.addColorStop(0, '#fde068');
    hubGrad.addColorStop(0.6, '#b45309');
    hubGrad.addColorStop(1, '#1e293b');
    dCtx.fillStyle = hubGrad;
    dCtx.beginPath();
    dCtx.arc(cx, cy, drumR * 0.125, 0, Math.PI * 2);
    dCtx.fill();

    dCtx.fillStyle = drumPhase === 'spinning' ? '#fde068' : '#10b981';
    dCtx.beginPath();
    dCtx.arc(cx, cy, drumR * 0.036, 0, Math.PI * 2);
    dCtx.fill();

    const crankPivotX = cx + drumR * 1.07;
    const crankLen = drumR * 0.24;
    const crankX = crankPivotX + Math.cos(drumAngle * 1.6) * crankLen * 0.45;
    const crankY = cy + Math.sin(drumAngle * 1.6) * crankLen;
    dCtx.strokeStyle = '#cbd5e1';
    dCtx.lineWidth = 4.5;
    dCtx.beginPath();
    dCtx.moveTo(cx + drumR, cy);
    dCtx.lineTo(crankPivotX + 5, cy);
    dCtx.stroke();
    dCtx.strokeStyle = '#f59e0b';
    dCtx.beginPath();
    dCtx.moveTo(crankPivotX + 4, cy);
    dCtx.lineTo(crankX, crankY);
    dCtx.stroke();
    dCtx.fillStyle = '#10b981';
    dCtx.beginPath();
    dCtx.arc(crankX, crankY, 6.5, 0, Math.PI * 2);
    dCtx.fill();

    // Animación de bola saliendo por la canaleta
    if (drumPhase === 'chute' && pendingDrawnBall) {
      const t = Math.min(1, (now - chuteStartTime) / 640);
      const ease = 1 - Math.pow(1 - t, 3);
      const inv = 1 - ease;
      const p2x = (chuteBendX + chuteEndX) * 0.56;
      const p2y = chuteEndY - 5;
      const bx = inv * inv * chuteStartX + 2 * inv * ease * chuteBendX + ease * ease * p2x;
      const by = inv * inv * chuteStartY + 2 * inv * ease * chuteBendY + ease * ease * p2y;
      const ballR = Math.max(15, drumR * (0.11 + ease * 0.08));
      drawGlossyBall(dCtx, bx, by, ballR, ease * 10, BALL_THEMES[ballThemeIndex(pendingDrawnBall)], pendingDrawnBall, true);
    }

    requestAnimationFrame(renderDrumLoop);
  }

  // =========================================================================
  // MODALES DEL HOST: QR, GESTIÓN DE JUGADORES, INSPECTOR, IMPRESIÓN A4, CONFIG
  // =========================================================================
  function openQrModal() {
    if (!hostState) return;
    const shareUrl = getRoomShareUrl();
    qrRoomCodeText.textContent = hostState.roomCode;
    qrShareUrlInput.value = shareUrl;
    try {
      BingoQR.renderToCanvas(qrCanvas, shareUrl, { sizePx: 230, margin: 3, dark: '#060c12', light: '#ffffff' });
    } catch (e) {
      console.warn('Error generando QR:', e);
    }
    openModal(qrModal);
  }

  function renderPlayersManagerModal() {
    if (!hostState) return;
    const totalCards = hostState.players.reduce((s, p) => s + p.cards.length, 0);
    playersModalSummary.textContent = `${hostState.players.length} jugadores registrados · ${totalCards} cartones oficiales en juego`;
    playersManagerList.innerHTML = '';

    if (hostState.players.length === 0) {
      playersManagerList.innerHTML = '<div class="empty-players-state">Todavía no hay jugadores. Añade uno presencial arriba o invita con el código QR.</div>';
      return;
    }

    hostState.players.forEach((p) => {
      const item = document.createElement('div');
      item.className = 'manager-player-item';
      const statusTxt = p.isLocal ? 'Presencial' : (p.online ? '🟢 Online' : '⚪ Desconectado');
      item.innerHTML = `
        <div class="player-row-left">
          <div class="player-avatar-circle" style="background:${escapeHtml(p.color)}">${escapeHtml(p.name.slice(0, 2).toUpperCase())}</div>
          <div class="player-row-meta">
            <div class="player-row-name">${escapeHtml(p.name)}</div>
            <div class="player-row-sub">${statusTxt} · Cartones: ${p.cards.map((c) => '#' + c.id).join(', ')}</div>
          </div>
        </div>
        <div class="manager-player-controls">
          <button type="button" class="step-btn" data-act="minus" title="Quitar 1 cartón">−</button>
          <span style="font-family:var(--font-mono);font-size:0.82rem;min-width:24px;text-align:center;">${p.cards.length}</span>
          <button type="button" class="step-btn" data-act="plus" title="Añadir 1 cartón">+</button>
          <button type="button" class="mini-pill-btn" data-act="inspect">Ver</button>
          <button type="button" class="kick-btn" data-act="remove">Quitar</button>
        </div>
      `;

      item.querySelector('[data-act="minus"]').addEventListener('click', () => {
        if (p.cards.length <= 1) return;
        p.cards.pop();
        saveHostState();
        renderAllHostUI();
        broadcastHostState();
      });

      item.querySelector('[data-act="plus"]').addEventListener('click', () => {
        if (p.cards.length >= 6) return;
        p.cards.push(...allocateCardsForHost(1));
        saveHostState();
        renderAllHostUI();
        broadcastHostState();
      });

      item.querySelector('[data-act="inspect"]').addEventListener('click', () => {
        openInspectPlayerModal(p.id);
      });

      item.querySelector('[data-act="remove"]').addEventListener('click', () => {
        hostState.players = hostState.players.filter((x) => x.id !== p.id);
        if (!p.isLocal && netClient) {
          netClient.send({ type: 'kicked', targetId: p.id }, 'host');
        }
        saveHostState();
        renderAllHostUI();
        broadcastHostState();
      });

      playersManagerList.appendChild(item);
    });
  }

  function openInspectPlayerModal(playerId) {
    if (!hostState) return;
    const p = hostState.players.find((x) => x.id === playerId);
    if (!p) return;
    const drawnSet = new Set(hostState.drawnBalls);
    inspectPlayerTitle.textContent = `Cartones de ${p.name}`;
    inspectPlayerSubtitle.textContent = `${p.cards.length} ${p.cards.length === 1 ? 'cartón oficial' : 'cartones oficiales'} · ${p.isLocal ? 'Jugador presencial' : (p.online ? 'Conectado online' : 'Desconectado')}`;
    inspectCardsGrid.innerHTML = '';
    const latest = hostState.drawnBalls[hostState.drawnBalls.length - 1] || null;
    p.cards.forEach((card) => {
      inspectCardsGrid.appendChild(renderBingoCardElement(card, {
        drawnSet,
        latestBall: latest,
        interactive: false,
        autoDaub: true,
        phase: hostState.phase
      }));
    });
    openModal(inspectPlayerModal);
  }

  // Impresión de series de 6 cartones en A4
  function buildPrintStrips(sheetCount) {
    const sheets = Math.max(1, Math.min(12, Number(sheetCount) || 2));
    printStripsCache = [];
    let serial = (hostState ? hostState.nextCardSeq : 101) + 500;
    for (let s = 0; s < sheets; s++) {
      const strip = generateOfficialStrip();
      printStripsCache.push({
        sheetNum: s + 1,
        cards: strip.map((cells, idx) => ({ id: serial++, themeIdx: idx, cells }))
      });
    }
    renderPrintStripsPreview();
  }

  function renderPrintStripsPreview() {
    const title = (printEventLabelInput.value || 'BINGO PRO · SALA OFICIAL').trim();
    const roomTag = hostState ? `SALA ${hostState.roomCode}` : '90 BOLAS';
    const totalCards = printStripsCache.length * 6;
    printCardsSummary.textContent = `${totalCards} cartones oficiales · ${printStripsCache.length} ${printStripsCache.length === 1 ? 'folio A4' : 'folios A4'} (6 cartones por serie = 90 bolas completas)`;

    const renderSheetsInto = (target) => {
      target.innerHTML = '';
      printStripsCache.forEach((sheet) => {
        const sheetEl = document.createElement('div');
        sheetEl.className = 'a4-sheet';
        sheetEl.innerHTML = `
          <div class="a4-sheet-head">
            <span>${escapeHtml(title)} · ${escapeHtml(roomTag)}</span>
            <span>SERIE #${sheet.sheetNum} (6 CARTONES · BOLAS 1–90)</span>
          </div>
          <div class="a4-strip-grid"></div>
        `;
        const grid = sheetEl.querySelector('.a4-strip-grid');
        sheet.cards.forEach((card) => {
          const cEl = document.createElement('div');
          cEl.className = 'print-card';
          let cellsHtml = '';
          for (let i = 0; i < 27; i++) {
            const v = card.cells[i];
            cellsHtml += v ? `<div class="print-cell">${v}</div>` : `<div class="print-cell is-empty"></div>`;
          }
          cEl.innerHTML = `
            <div class="print-card-head">
              <span>${escapeHtml(title)}</span>
              <span>CARTÓN #${card.id}</span>
            </div>
            <div class="print-card-cells">${cellsHtml}</div>
          `;
          grid.appendChild(cEl);
        });
        target.appendChild(sheetEl);
      });
    };

    renderSheetsInto(printPreviewArea);
    renderSheetsInto(printSheetRoot);
  }

  function openConfigModal() {
    if (!hostState) return;
    cfgRoomTitleInput.value = hostState.roomTitle;
    cfgMaxCardsSelect.value = String(hostState.maxCardsPerPlayer);
    cfgRuleModeSelect.value = hostState.ruleMode;
    cfgSpinSpeedSelect.value = String(hostState.spinDurationMs);
    cfgCardPriceInput.value = String(hostState.cardPrice);
    cfgLinePctInput.value = String(hostState.linePct);
    cfgBingoPctInput.value = String(hostState.bingoPct);
    cfgSoundToggle.checked = hostState.soundEnabled;
    cfgVoiceToggle.checked = hostState.voiceEnabled;
    cfgNicknamesToggle.checked = hostState.nicknamesEnabled;
    cfgAllowLateJoinToggle.checked = hostState.allowLateJoin;
    openModal(configModal);
  }

  function exportGameActaTxt() {
    if (!hostState) return;
    const pot = computePotBreakdown();
    const lines = [
      '====================================================',
      `ACTA OFICIAL · BINGO PRO ONLINE (90 BOLAS)`,
      `Sala: ${hostState.roomTitle} (${hostState.roomCode}) · Ronda #${hostState.gameRound}`,
      `Fecha: ${new Date().toLocaleString('es-ES')}`,
      '====================================================',
      '',
      `Bolas cantadas (${hostState.drawnBalls.length}/90):`,
      hostState.drawnBalls.join(', ') || '(ninguna)',
      '',
      `Jugadores (${hostState.players.length}) · Cartones totales (${pot.totalCards}):`
    ];
    hostState.players.forEach((p) => {
      lines.push(`- ${p.name} [${p.isLocal ? 'Presencial' : 'Online'}]: ${p.cards.length} cartones (${p.cards.map((c) => '#' + c.id).join(', ')})`);
    });
    lines.push('');
    if (pot.total > 0) {
      lines.push(`Bote total: ${formatEuro(pot.total)} | Línea (${hostState.linePct}%): ${formatEuro(pot.linePrize)} | Bingo (${hostState.bingoPct}%): ${formatEuro(pot.bingoPrize)}`);
      lines.push('');
    }
    lines.push('GANADORES DE LÍNEA:');
    if (hostState.lineWinners.length === 0) lines.push('  (pendiente)');
    hostState.lineWinners.forEach((w) => lines.push(`  * ${w.playerName} — Cartón #${w.cardId} (Bola ${w.winningBall})`));
    lines.push('');
    lines.push('GANADORES DE BINGO:');
    if (hostState.bingoWinners.length === 0) lines.push('  (pendiente)');
    hostState.bingoWinners.forEach((w) => lines.push(`  * ${w.playerName} — Cartón #${w.cardId} (Bola ${w.winningBall})`));

    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `acta_bingo_${hostState.roomCode}_ronda${hostState.gameRound}.txt`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  // =========================================================================
  // MODO JUGADOR ONLINE (MÓVIL / TABLET / WEB)
  // =========================================================================
  function savePlayerConfig() {
    if (!playerConfig) return;
    try {
      localStorage.setItem(PLAYER_STORAGE_KEY, JSON.stringify(playerConfig));
    } catch (_) {}
  }

  function loadPlayerConfig() {
    try {
      const raw = localStorage.getItem(PLAYER_STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  function enterPlayerMode(cfg) {
    disconnectNet();
    playerConfig = cfg;
    playerRoomState = null;
    playerLastSeenBall = null;
    playerManualMarks = new Set();
    savePlayerConfig();

    BingoAudio.setOptions({ soundEnabled: playerSoundEnabled, voiceEnabled: false, nicknamesEnabled: true });

    playerRoomCodeBadge.textContent = `SALA ${cfg.roomCode}`;
    playerNameBadge.textContent = cfg.name;
    playerAvatarDot.style.background = cfg.color;
    playerAutoDaubToggle.checked = cfg.autoDaub !== false;
    waitingRoomCode.textContent = cfg.roomCode;
    playerWaitingBox.style.display = 'flex';
    playerCardsContainer.innerHTML = '';
    buildMasterBoardDOM(playerMiniBoardGrid);

    switchView('player');

    netClient = BingoNet.createRoomClient({
      roomCode: cfg.roomCode,
      role: 'player',
      senderId: cfg.playerId,
      onStatus: (status, detail) => {
        setNetBadge(playerNetPill, playerNetLabel, status, detail);
        if (status === 'online') {
          sendPlayerJoinPacket();
        }
      },
      onMessage: handlePlayerIncomingMessage
    });

    // Enviar petición de unión inmediatamente (funciona al instante también vía BroadcastChannel)
    sendPlayerJoinPacket();

    // Reintentar unión hasta recibir confirmación del director
    if (playerRetryJoinTimer) clearInterval(playerRetryJoinTimer);
    playerRetryJoinTimer = setInterval(() => {
      if (!playerRoomState || !getMyPlayerRecord()) {
        sendPlayerJoinPacket();
      } else {
        clearInterval(playerRetryJoinTimer);
        playerRetryJoinTimer = null;
      }
    }, 2400);

    // Latido de presencia cada 12s
    if (playerHeartbeatTimer) clearInterval(playerHeartbeatTimer);
    playerHeartbeatTimer = setInterval(() => {
      if (netClient && playerConfig) {
        netClient.send({ type: 'heartbeat', playerId: playerConfig.playerId }, 'client');
      }
    }, 12000);
  }

  function sendPlayerJoinPacket() {
    if (!netClient || !playerConfig) return;
    netClient.send({
      type: 'join',
      playerId: playerConfig.playerId,
      name: playerConfig.name,
      color: playerConfig.color,
      requestedCards: playerConfig.requestedCards
    }, 'client');
  }

  function getMyPlayerRecord() {
    if (!playerRoomState || !playerConfig) return null;
    return (playerRoomState.players || []).find((p) => p.id === playerConfig.playerId) || null;
  }

  function handlePlayerIncomingMessage(msg) {
    if (!msg || !msg.type || !playerConfig) return;

    if (msg.type === 'join_denied' && msg.targetId === playerConfig.playerId) {
      alert(msg.reason || 'No ha sido posible entrar en la sala.');
      leaveToLobby();
      return;
    }

    if (msg.type === 'kicked' && msg.targetId === playerConfig.playerId) {
      alert('El director de sala te ha desconectado de la partida.');
      leaveToLobby();
      return;
    }

    if (msg.type === 'claim_rejected' && msg.targetId === playerConfig.playerId) {
      BingoAudio.invalidTap();
      alert(msg.reason || 'El canto no ha podido verificarse todavía.');
      return;
    }

    if (msg.type === 'state_sync') {
      const prevRound = playerRoomState ? playerRoomState.gameRound : null;
      const prevOverlay = playerRoomState ? playerRoomState.activeOverlay : null;
      playerRoomState = msg;

      if (prevRound !== null && prevRound !== msg.gameRound) {
        playerManualMarks.clear();
        playerLastSeenBall = null;
      }

      // Si el director aún no nos tiene en la lista, re-enviar join
      const me = getMyPlayerRecord();
      if (!me) {
        sendPlayerJoinPacket();
        return;
      }

      const drawnBalls = msg.drawnBalls || [];
      const latest = drawnBalls.length > 0 ? drawnBalls[drawnBalls.length - 1] : null;
      const isNewBall = latest !== null && latest !== playerLastSeenBall;
      playerLastSeenBall = latest;

      if (isNewBall) {
        BingoAudio.chuteDrop();
        if (navigator.vibrate) {
          const hitMine = me.cards.some((c) => c.cells.includes(latest));
          if (hitMine) navigator.vibrate([45, 35, 65]);
        }
      }

      // Sincronizar overlay de LÍNEA / BINGO con el director
      if (msg.activeOverlay) {
        const isNewOverlay = !prevOverlay || prevOverlay.type !== msg.activeOverlay.type || prevOverlay.winningBall !== msg.activeOverlay.winningBall;
        if (isNewOverlay) {
          if (msg.activeOverlay.type === 'bingo') BingoAudio.bingoFanfare();
          else BingoAudio.lineFanfare();
        }
        openCelebrationOverlay(msg.activeOverlay, false);
      } else if (celebrationOverlay.classList.contains('open')) {
        closeCelebrationOverlay();
      }

      renderPlayerUI(isNewBall);
    }
  }

  function renderPlayerUI(animateBall) {
    const me = getMyPlayerRecord();
    if (!me || !playerRoomState) return;

    playerWaitingBox.style.display = 'none';

    const drawnBalls = playerRoomState.drawnBalls || [];
    const drawnSet = new Set(drawnBalls);
    const latest = drawnBalls.length > 0 ? drawnBalls[drawnBalls.length - 1] : null;

    // Fase y contadores
    pPhaseBadge.className = 'phase-pill';
    if (playerRoomState.phase === 'line') {
      pPhaseBadge.classList.add('phase-line');
      pPhaseBadge.textContent = 'POR LÍNEA';
    } else if (playerRoomState.phase === 'bingo') {
      pPhaseBadge.classList.add('phase-bingo');
      pPhaseBadge.textContent = 'POR BINGO';
    } else {
      pPhaseBadge.classList.add('phase-finished');
      pPhaseBadge.textContent = 'FINALIZADA';
    }
    pDrawnCount.textContent = `${drawnBalls.length} / 90 bolas`;

    if (latest) {
      const theme = BALL_THEMES[ballThemeIndex(latest)];
      pBall3d.className = `player-ball-3d ${theme.css}`;
      if (animateBall) {
        void pBall3d.offsetWidth;
        pBall3d.classList.add('pop-in');
      }
      pBallNumber.textContent = String(latest);
      const nick = BingoAudio.getNickname(latest);
      pBallTitle.textContent = nick ? `Bola ${latest} · «${nick}»` : `Última bola: ${latest}`;
    } else {
      pBall3d.className = 'player-ball-3d ball-idle';
      pBallNumber.textContent = '—';
      pBallTitle.textContent = `${playerRoomState.roomTitle} · Esperando bola`;
    }

    // Últimas 5 bolas
    pRecentBalls.innerHTML = '';
    drawnBalls.slice(-5).reverse().forEach((b, idx) => {
      const theme = BALL_THEMES[ballThemeIndex(b)];
      const chip = document.createElement('div');
      chip.className = `mini-ball ${theme.css}${idx === 0 ? ' is-latest' : ''}`;
      chip.innerHTML = `<span>${b}</span>`;
      pRecentBalls.appendChild(chip);
    });

    // Alerta instantánea si el número actual está en alguno de mis cartones
    if (latest) {
      const hitCards = me.cards.filter((c) => c.cells.includes(latest));
      if (hitCards.length > 0) {
        pHitAlert.style.display = 'block';
        const ids = hitCards.map((c) => `#${c.id}`).join(', ');
        pHitAlert.textContent = `✨ ¡Tienes el ${latest} en ${hitCards.length === 1 ? 'el cartón' : 'los cartones'} ${ids}!`;
      } else {
        pHitAlert.style.display = 'none';
      }
    } else {
      pHitAlert.style.display = 'none';
    }

    // Toolbar y botón pedir más cartones
    playerCardsMeta.textContent = `${me.cards.length} ${me.cards.length === 1 ? 'cartón' : 'cartones'}`;
    playerRequestCardBtn.style.display = me.cards.length < (playerRoomState.maxCardsPerPlayer || 6) ? 'inline-flex' : 'none';

    // Evaluar elegibilidad de canto manual (si modo === 'manual')
    let claimCandidate = null;
    if (playerRoomState.ruleMode === 'manual' && !playerRoomState.activeOverlay) {
      for (const c of me.cards) {
        const ev = evaluateCard(c.cells, drawnSet, false);
        if (playerRoomState.phase === 'line' && ev.hasLine) {
          claimCandidate = { type: 'line', cardId: c.id };
          break;
        }
        if (playerRoomState.phase === 'bingo' && ev.hasBingo) {
          claimCandidate = { type: 'bingo', cardId: c.id };
          break;
        }
      }
    }
    if (claimCandidate) {
      playerClaimBar.style.display = 'block';
      playerClaimBtn.dataset.claimType = claimCandidate.type;
      playerClaimBtn.dataset.cardId = String(claimCandidate.cardId);
      playerClaimBtnText.textContent = claimCandidate.type === 'bingo'
        ? `🏆 ¡CANTAR BINGO! (Cartón #${claimCandidate.cardId})`
        : `⭐ ¡CANTAR LÍNEA! (Cartón #${claimCandidate.cardId})`;
    } else {
      playerClaimBar.style.display = 'none';
    }

    // Renderizar cartones del jugador
    const autoDaub = playerAutoDaubToggle.checked;
    playerCardsContainer.innerHTML = '';
    me.cards.forEach((card) => {
      const cardEl = renderBingoCardElement(card, {
        drawnSet,
        latestBall: latest,
        interactive: true,
        autoDaub,
        manualMarks: playerManualMarks,
        phase: playerRoomState.phase,
        onCellClick: (clickedCard, num, cellEl) => {
          BingoAudio.ensure();
          if (playerAutoDaubToggle.checked) return;
          if (!drawnSet.has(num)) {
            BingoAudio.invalidTap();
            cellEl.classList.remove('shake-wrong');
            void cellEl.offsetWidth;
            cellEl.classList.add('shake-wrong');
            return;
          }
          const key = `${clickedCard.id}:${num}`;
          if (playerManualMarks.has(key)) playerManualMarks.delete(key);
          else {
            playerManualMarks.add(key);
            BingoAudio.daubPop();
          }
          renderPlayerUI(false);
        }
      });
      playerCardsContainer.appendChild(cardEl);
    });

    // Modal tablero del jugador + pie
    updateBoardDOM(playerMiniBoardGrid, drawnBalls);
    playerBoardSummary.textContent = `${drawnBalls.length} de 90 bolas cantadas · ${playerRoomState.players.length} jugadores en sala`;
    playerModalRoster.innerHTML = '';
    playerRoomState.players.forEach((p) => {
      const div = document.createElement('div');
      div.className = 'player-row-card';
      div.innerHTML = `
        <div class="player-row-left">
          <div class="player-avatar-circle" style="background:${escapeHtml(p.color)}">${escapeHtml(p.name.slice(0, 2).toUpperCase())}</div>
          <div class="player-row-meta">
            <div class="player-row-name">${escapeHtml(p.name)}${p.id === playerConfig.playerId ? ' (Tú)' : ''}</div>
            <div class="player-row-sub">${p.cards.length} ${p.cards.length === 1 ? 'cartón' : 'cartones'}</div>
          </div>
        </div>
      `;
      playerModalRoster.appendChild(div);
    });

    const totalCards = playerRoomState.players.reduce((s, p) => s + p.cards.length, 0);
    playerRoomPulseText.textContent = `${playerRoomState.roomTitle} · ${playerRoomState.players.length} jugadores · ${totalCards} cartones · Modo ${playerRoomState.ruleMode === 'auto' ? 'Automático Pro' : 'Canto Verificado'}`;
  }

  function disconnectNet() {
    if (netClient) {
      netClient.close();
      netClient = null;
    }
    if (hostPresenceTimer) { clearInterval(hostPresenceTimer); hostPresenceTimer = null; }
    if (hostAutoSyncTimer) { clearInterval(hostAutoSyncTimer); hostAutoSyncTimer = null; }
    if (playerHeartbeatTimer) { clearInterval(playerHeartbeatTimer); playerHeartbeatTimer = null; }
    if (playerRetryJoinTimer) { clearInterval(playerRetryJoinTimer); playerRetryJoinTimer = null; }
  }

  function leaveToLobby() {
    if (currentRole === 'player' && netClient && playerConfig) {
      netClient.send({ type: 'leave', playerId: playerConfig.playerId }, 'client');
    }
    stopAutoCaller();
    closeCelebrationOverlay();
    closeAllModals();
    disconnectNet();
    refreshLobbyResumeButton();
    switchView('lobby');
    try {
      const u = new URL(window.location.href);
      u.search = '';
      window.history.replaceState({}, '', u.toString());
    } catch (_) {}
  }

  function refreshLobbyResumeButton() {
    const saved = loadSavedHostState();
    if (saved) {
      resumeRoomBtn.style.display = 'inline-flex';
      resumeRoomCodeLabel.textContent = saved.roomCode;
    } else {
      resumeRoomBtn.style.display = 'none';
    }
  }

  // =========================================================================
  // EVENTOS Y ATAJOS DE TECLADO
  // =========================================================================
  function bindEvents() {
    // Selector de color en Lobby
    joinColorPicker.querySelectorAll('.color-swatch').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedJoinColor = btn.dataset.color;
        joinColorPicker.querySelectorAll('.color-swatch').forEach((b) => b.classList.toggle('active', b === btn));
      });
    });

    // Crear nueva sala (Host)
    createRoomBtn.addEventListener('click', () => {
      BingoAudio.ensure();
      const fresh = createFreshHostState({
        roomTitle: lobbyRoomTitleInput.value.trim() || 'Sala Bingo Pro',
        ruleMode: lobbyRuleModeSelect.value,
        cardPrice: parseFloat(lobbyCardPriceInput.value) || 0
      });
      enterHostMode(fresh);
    });

    // Reanudar sala guardada
    resumeRoomBtn.addEventListener('click', () => {
      BingoAudio.ensure();
      const saved = loadSavedHostState();
      if (saved) enterHostMode(saved);
    });

    // Unirse como Jugador
    playerJoinForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const roomCode = joinRoomCodeInput.value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
      const name = joinPlayerNameInput.value.trim().slice(0, 24);
      const requestedCards = parseInt(joinCardsCountSelect.value, 10) || 2;
      if (roomCode.length < 3) {
        joinRoomCodeInput.focus();
        return;
      }
      if (!name) {
        joinPlayerNameInput.focus();
        return;
      }
      BingoAudio.ensure();
      const prev = loadPlayerConfig();
      const reuseId = prev && prev.roomCode === roomCode ? prev.playerId : ('p_' + Math.random().toString(36).slice(2, 10));
      enterPlayerMode({
        roomCode,
        playerId: reuseId,
        name,
        color: selectedJoinColor,
        requestedCards,
        autoDaub: true
      });
    });

    // Controles Host
    drawBallBtn.addEventListener('click', () => {
      if (hostState && hostState.phase === 'finished') {
        startNewGameRound(true);
      } else {
        startBallDraw();
      }
    });

    autoPlayBtn.addEventListener('click', toggleAutoCaller);

    document.querySelectorAll('.interval-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!hostState) return;
        hostState.autoIntervalMs = Number(btn.dataset.ms);
        saveHostState();
        renderAllHostUI();
        if (isAutoCalling) showHostToast(`Ritmo actualizado a ${hostState.autoIntervalMs / 1000} segundos`);
      });
    });

    document.getElementById('newGameBtn').addEventListener('click', () => {
      if (!hostState) return;
      if (hostState.drawnBalls.length > 0 && hostState.phase !== 'finished') {
        if (!confirm('¿Empezar una nueva partida? Se reiniciará el bombo y se repartirán cartones nuevos a todos los jugadores.')) return;
      }
      startNewGameRound(true);
    });

    document.getElementById('topRoomCodeBtn').addEventListener('click', openQrModal);
    document.getElementById('openQrModalBtn').addEventListener('click', openQrModal);
    document.getElementById('projQrBtn').addEventListener('click', openQrModal);

    document.getElementById('openPlayersModalBtn').addEventListener('click', () => {
      renderPlayersManagerModal();
      openModal(playersModal);
    });

    document.getElementById('quickAddLocalBtn').addEventListener('click', () => {
      renderPlayersManagerModal();
      openModal(playersModal);
      setTimeout(() => localPlayerNameInput.focus(), 80);
    });

    const openDemoPlayerTab = () => {
      if (!hostState) return;
      window.open(getRoomShareUrl(), '_blank', 'noopener');
    };
    document.getElementById('quickOpenDemoPlayerBtn').addEventListener('click', openDemoPlayerTab);
    document.getElementById('openTestPlayerTabBtn').addEventListener('click', openDemoPlayerTab);

    // Añadir jugador presencial / local
    addLocalPlayerForm.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!hostState) return;
      const name = localPlayerNameInput.value.trim().slice(0, 24);
      const count = parseInt(localPlayerCardsSelect.value, 10) || 2;
      if (!name) return;
      const p = {
        id: 'loc_' + Math.random().toString(36).slice(2, 9),
        name,
        color: AVATAR_COLORS[hostState.players.length % AVATAR_COLORS.length],
        isLocal: true,
        online: true,
        lastSeen: Date.now(),
        cards: allocateCardsForHost(count)
      };
      hostState.players.push(p);
      localPlayerNameInput.value = '';
      saveHostState();
      renderAllHostUI();
      broadcastHostState();
      showHostToast(`Jugador presencial ${name} añadido (${count} cartones)`);
    });

    document.getElementById('redealAllCardsBtn').addEventListener('click', () => {
      if (!hostState || hostState.players.length === 0) return;
      if (!confirm('¿Repartir cartones nuevos a todos los jugadores?')) return;
      hostState.stripPool = [];
      hostState.players.forEach((p) => { p.cards = allocateCardsForHost(p.cards.length); });
      saveHostState();
      renderAllHostUI();
      broadcastHostState();
      showHostToast('Cartones renovados para toda la sala');
    });

    document.getElementById('exportRosterActaBtn').addEventListener('click', exportGameActaTxt);
    document.getElementById('cfgExportActaBtn').addEventListener('click', exportGameActaTxt);

    // QR copiar y compartir
    document.getElementById('copyShareUrlBtn').addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(qrShareUrlInput.value);
        const btn = document.getElementById('copyShareUrlBtn');
        btn.textContent = '¡Copiado!';
        setTimeout(() => { btn.textContent = 'Copiar'; }, 1800);
      } catch (_) {
        qrShareUrlInput.select();
        document.execCommand('copy');
      }
    });

    document.getElementById('nativeShareBtn').addEventListener('click', async () => {
      const shareUrl = qrShareUrlInput.value;
      if (navigator.share) {
        try {
          await navigator.share({
            title: `Bingo Pro · Sala ${hostState.roomCode}`,
            text: `¡Únete a nuestra partida de Bingo Pro Online! Código: ${hostState.roomCode}`,
            url: shareUrl
          });
        } catch (_) {}
      } else {
        document.getElementById('copyShareUrlBtn').click();
      }
    });

    // Impresión A4
    document.getElementById('openPrintCardsBtn').addEventListener('click', () => {
      if (hostState) printEventLabelInput.value = hostState.roomTitle.toUpperCase();
      buildPrintStrips(printSheetsCountInput.value);
      openModal(printCardsModal);
    });
    document.getElementById('regeneratePrintStripsBtn').addEventListener('click', () => buildPrintStrips(printSheetsCountInput.value));
    printSheetsCountInput.addEventListener('change', () => buildPrintStrips(printSheetsCountInput.value));
    printEventLabelInput.addEventListener('input', renderPrintStripsPreview);
    document.getElementById('triggerPrintCardsBtn').addEventListener('click', () => window.print());

    // Configuración Host
    document.getElementById('openConfigModalBtn').addEventListener('click', openConfigModal);
    document.getElementById('saveConfigBtn').addEventListener('click', () => {
      if (!hostState) return;
      hostState.roomTitle = cfgRoomTitleInput.value.trim() || 'Sala Bingo Pro';
      hostState.maxCardsPerPlayer = parseInt(cfgMaxCardsSelect.value, 10) || 6;
      hostState.ruleMode = cfgRuleModeSelect.value;
      hostState.spinDurationMs = parseInt(cfgSpinSpeedSelect.value, 10) || 1800;
      hostState.cardPrice = Math.max(0, parseFloat(cfgCardPriceInput.value) || 0);
      hostState.linePct = Math.max(0, Math.min(90, parseInt(cfgLinePctInput.value, 10) || 30));
      hostState.bingoPct = Math.max(10, Math.min(100, parseInt(cfgBingoPctInput.value, 10) || 70));
      hostState.soundEnabled = cfgSoundToggle.checked;
      hostState.voiceEnabled = cfgVoiceToggle.checked;
      hostState.nicknamesEnabled = cfgNicknamesToggle.checked;
      hostState.allowLateJoin = cfgAllowLateJoinToggle.checked;

      BingoAudio.setOptions({
        soundEnabled: hostState.soundEnabled,
        voiceEnabled: hostState.voiceEnabled,
        nicknamesEnabled: hostState.nicknamesEnabled
      });
      saveHostState();
      renderAllHostUI();
      broadcastHostState();
      closeModal(configModal);
      showHostToast('Configuración aplicada y sincronizada');
    });

    document.getElementById('cfgResetRoomBtn').addEventListener('click', () => {
      if (!confirm('¿Reiniciar la partida y devolver las 90 bolas al bombo?')) return;
      closeModal(configModal);
      startNewGameRound(true);
    });

    // Sonido, Proyector, Pantalla completa, Salir (Host)
    hostMuteBtn.addEventListener('click', () => {
      if (!hostState) return;
      hostState.soundEnabled = !hostState.soundEnabled;
      BingoAudio.setOptions({ soundEnabled: hostState.soundEnabled });
      saveHostState();
      updateHostSoundUI();
    });

    const toggleProjector = () => {
      document.body.classList.toggle('projector-mode');
      setTimeout(resizeDrumCanvas, 320);
    };
    document.getElementById('projectorModeBtn').addEventListener('click', toggleProjector);
    document.getElementById('exitProjectorBtn').addEventListener('click', toggleProjector);

    const toggleFullscreen = () => {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(() => {});
      } else {
        document.exitFullscreen().catch(() => {});
      }
    };
    document.getElementById('fullscreenBtn').addEventListener('click', toggleFullscreen);
    document.getElementById('projFullscreenBtn').addEventListener('click', toggleFullscreen);

    document.getElementById('hostExitBtn').addEventListener('click', () => {
      if (confirm('¿Volver a la pantalla de inicio? Tu sala quedará guardada para poder reanudarla.')) {
        leaveToLobby();
      }
    });

    // Botones del Overlay de Celebración (Host)
    celebPrimaryBtn.addEventListener('click', () => {
      if (!hostState || !hostState.activeOverlay) return;
      const wasBingo = hostState.activeOverlay.type === 'bingo';
      hostState.activeOverlay = null;
      closeCelebrationOverlay();
      if (wasBingo) {
        startNewGameRound(true);
      } else {
        saveHostState();
        renderAllHostUI();
        broadcastHostState();
        showHostToast('¡Continuamos jugando por el BINGO!');
      }
    });
    celebSecondaryBtn.addEventListener('click', exportGameActaTxt);

    // Controles del Jugador
    playerAutoDaubToggle.addEventListener('change', () => {
      if (playerConfig) {
        playerConfig.autoDaub = playerAutoDaubToggle.checked;
        savePlayerConfig();
      }
      renderPlayerUI(false);
    });

    playerRequestCardBtn.addEventListener('click', () => {
      if (!netClient || !playerConfig) return;
      netClient.send({ type: 'request_card', playerId: playerConfig.playerId }, 'client');
    });

    playerClaimBtn.addEventListener('click', () => {
      if (!netClient || !playerConfig) return;
      BingoAudio.ensure();
      netClient.send({
        type: 'claim',
        playerId: playerConfig.playerId,
        claimType: playerClaimBtn.dataset.claimType,
        cardId: Number(playerClaimBtn.dataset.cardId)
      }, 'client');
    });

    document.getElementById('playerRetrySyncBtn').addEventListener('click', sendPlayerJoinPacket);
    document.getElementById('playerBoardBtn').addEventListener('click', () => openModal(playerBoardModal));
    playerMuteBtn.addEventListener('click', () => {
      playerSoundEnabled = !playerSoundEnabled;
      BingoAudio.setOptions({ soundEnabled: playerSoundEnabled });
      playerMuteBtn.textContent = playerSoundEnabled ? '🔊' : '🔇';
    });
    document.getElementById('playerLeaveBtn').addEventListener('click', () => {
      if (confirm('¿Salir de la sala actual?')) leaveToLobby();
    });

    // Cierre de modales genérico
    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => closeModal(document.getElementById(btn.dataset.closeModal)));
    });
    [qrModal, playersModal, inspectPlayerModal, printCardsModal, configModal, playerBoardModal].forEach((m) => {
      m.addEventListener('click', (e) => {
        if (e.target === m) closeModal(m);
      });
    });

    // Atajos de teclado (Host)
    window.addEventListener('keydown', (e) => {
      if (currentRole !== 'host') return;
      const tag = document.activeElement && document.activeElement.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.code === 'Escape') {
        closeAllModals();
        return;
      }
      if (isAnyModalOpen()) return;

      if (e.code === 'Space') {
        e.preventDefault();
        if (hostState && hostState.activeOverlay) {
          celebPrimaryBtn.click();
        } else {
          startBallDraw();
        }
      } else if (e.key === 'a' || e.key === 'A') {
        toggleAutoCaller();
      } else if (e.key === 'p' || e.key === 'P') {
        toggleProjector();
      } else if (e.key === 'f' || e.key === 'F') {
        toggleFullscreen();
      } else if (e.key === 'q' || e.key === 'Q') {
        openQrModal();
      } else if (e.key === 'j' || e.key === 'J') {
        renderPlayersManagerModal();
        openModal(playersModal);
      } else if (e.key === 'c' || e.key === 'C') {
        openConfigModal();
      } else if (e.key === 'm' || e.key === 'M') {
        hostMuteBtn.click();
      }
    });

    window.addEventListener('resize', () => {
      if (currentRole === 'host') resizeDrumCanvas();
    });
  }

  // =========================================================================
  // ARRANQUE INICIAL Y RUTEO POR PARÁMETROS URL (?join=XXXX / ?host=XXXX)
  // =========================================================================
  async function boot() {
    await initWasmEngine();
    bindEvents();
    refreshLobbyResumeButton();

    // Registrar Service Worker PWA
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }

    const params = new URLSearchParams(window.location.search);
    const joinParam = (params.get('join') || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    const hostParam = (params.get('host') || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');

    if (joinParam) {
      joinRoomCodeInput.value = joinParam;
      const prev = loadPlayerConfig();
      if (prev && prev.name) {
        joinPlayerNameInput.value = prev.name;
      }
      switchView('lobby');
      // Destacar y enfocar tarjeta de jugador para entrada instantánea en móvil
      const pCard = document.getElementById('lobbyPlayerCard');
      if (pCard) pCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setTimeout(() => joinPlayerNameInput.focus(), 180);
      return;
    }

    if (hostParam) {
      const saved = loadSavedHostState();
      if (saved && saved.roomCode === hostParam) {
        enterHostMode(saved);
        return;
      }
    }

    switchView('lobby');
  }

  boot();
})();
