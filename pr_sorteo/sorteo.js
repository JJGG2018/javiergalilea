/**
 * Subproyecto #15: Bombo Digital Náutico — Capi Club (Rust + WASM)
 * Sorteo tipo bingo con física 2D en tiempo real, sonido procedural y Modo Proyector
 * javiergalilea.es/pr_sorteo/
 */

(function () {
  'use strict';

  const APP_VERSION = 'v4';
  const STORAGE_KEY = 'capi_club_sorteo_v4';
  const BALL_STRIDE = 7;

  // Paleta de bolas tipo bingo con inspiración náutica (5 grupos de color)
  const BALL_THEMES = [
    { hi: '#fde047', mid: '#f59e0b', lo: '#92400e', css: 'ball-c0' }, // Oro Náutico
    { hi: '#5eead4', mid: '#06b6d4', lo: '#155e75', css: 'ball-c1' }, // Cian Bahía
    { hi: '#93c5fd', mid: '#3b82f6', lo: '#1e3a8a', css: 'ball-c2' }, // Azul Regata
    { hi: '#fda4af', mid: '#f43f5e', lo: '#881337', css: 'ball-c3' }, // Coral Boya
    { hi: '#6ee7b7', mid: '#10b981', lo: '#065f46', css: 'ball-c4' }  // Esmeralda Mar
  ];

  // Configuración oficial por defecto para la Cena de Navidad 2026 de Capi Club
  // Ordenados de menor a mayor valor: 3 navajitas pequeñas -> Navaja Davis -> Anemómetro -> Leatherman
  function createDefaultState() {
    return {
      clubTitle: 'Capi Club · Club Náutico',
      clubSubtitle: 'Cena Navidad 2026 · Sorteo Regalos Náuticos',
      dinnerGuests: 60, // Comensales asistentes a la cena (1 bola por asistente)
      drawOrder: 'top-down', // Por defecto en orden de la lista (menor -> mayor valor)
      spinDurationMs: 4200,
      soundEnabled: true,
      voiceEnabled: false,
      mouseModeEnabled: false,
      poolMode: 'range', // 'range' | 'list'
      rangeMin: 1,
      rangeMax: 60, // Bolas del 1 al N comensales
      excludedText: '',
      participantsText: '',
      prizes: [
        {
          id: 'p1',
          title: 'KeyUnity KK06 Mini EDC (1 de 3)',
          desc: 'Navaja pequeña plegable de titanio con orificio para llavero náutico',
          image: 'assets/premio-navaja-keyunity.jpg',
          winner: null
        },
        {
          id: 'p2',
          title: 'KeyUnity KK06 Mini EDC (2 de 3)',
          desc: 'Navaja pequeña plegable de titanio con orificio para llavero náutico',
          image: 'assets/premio-navaja-keyunity.jpg',
          winner: null
        },
        {
          id: 'p3',
          title: 'KeyUnity KK06 Mini EDC (3 de 3)',
          desc: 'Navaja pequeña plegable de titanio con orificio para llavero náutico',
          image: 'assets/premio-navaja-keyunity.jpg',
          winner: null
        },
        {
          id: 'p4',
          title: 'Davis Navaja Multiusos Deluxe',
          desc: 'Navaja marinera multiusos, punzón desmanillador y rigging knife',
          image: 'assets/premio-navaja-davis.jpg',
          winner: null
        },
        {
          id: 'p5',
          title: 'Davis Anemómetro Turbo-Meter',
          desc: 'Mide la velocidad del viento con precisión marina',
          image: 'assets/premio-anemometro.jpg',
          winner: null
        },
        {
          id: 'p6',
          title: 'Leatherman Sidekick Inox',
          desc: 'Herramienta multifunción de acero inoxidable con alicates y navaja',
          image: 'assets/premio-leatherman.jpg',
          winner: null
        }
      ],
      history: [] // [{ itemId, number, name, colorIdx, status: 'won'|'absent', prizeId, prizeTitle, timestamp }]
    };
  }

  // ================================================================
  // ESTADO EN MEMORIA
  // ================================================================
  let state = loadState();
  let poolItems = []; // [{ id: 0..N-1, number: string, name: string, colorIdx: 0..4 }]
  let activePrizeIndex = 0;

  // Motor WASM
  let wasm = null;
  let wasmMemory = null;
  let renderPtr = 0;

  // Máquina de estados de animación del bombo
  // 'idle' | 'spinning' | 'chute' | 'revealed'
  let phase = 'idle';
  let spinStartTime = 0;
  let chuteStartTime = 0;
  let currentOmega = 0.22; // Velocidad angular suave en reposo
  let pendingDrawItem = null; // Objeto ganador saliendo por el raíl
  let revealOpenedAt = 0;
  let toastTimer = null;

  // Canvas del bombo
  const drumCanvas = document.getElementById('drumCanvas');
  const dCtx = drumCanvas.getContext('2d');
  let drumW = 0;
  let drumH = 0;

  // Canvas de confeti
  const confettiCanvas = document.getElementById('confettiCanvas');
  const cCtx = confettiCanvas.getContext('2d');
  let confettiPieces = [];
  let confettiAnimId = null;

  // Referencias DOM principales
  const topRemaining = document.getElementById('topRemaining');
  const topAttendeesPill = document.getElementById('topAttendeesPill');
  const topAttendeesCount = document.getElementById('topAttendeesCount');
  const wasmSizeLabel = document.getElementById('wasmSizeLabel');
  const clubTitleDisplay = document.getElementById('clubTitleDisplay');
  const clubSubtitleDisplay = document.getElementById('clubSubtitleDisplay');
  const stageAttendeesWidget = document.getElementById('stageAttendeesWidget');
  const stageAttendeesCount = document.getElementById('stageAttendeesCount');
  const stageRemainingCount = document.getElementById('stageRemainingCount');
  const stagePrizeProgress = document.getElementById('stagePrizeProgress');
  const activePrizeBanner = document.getElementById('activePrizeBanner');
  const activePrizeThumbBox = document.getElementById('activePrizeThumbBox');
  const activePrizePhoto = document.getElementById('activePrizePhoto');
  const activePrizeRank = document.getElementById('activePrizeRank');
  const activePrizeState = document.getElementById('activePrizeState');
  const activePrizeTitle = document.getElementById('activePrizeTitle');
  const activePrizeDesc = document.getElementById('activePrizeDesc');
  const drumViewport = document.getElementById('drumViewport');
  const drumStatusToast = document.getElementById('drumStatusToast');
  const spinDrawBtn = document.getElementById('spinDrawBtn');
  const spinBtnLabel = document.getElementById('spinBtnLabel');
  const mouseModeBtn = document.getElementById('mouseModeBtn');
  const mouseModeBadge = document.getElementById('mouseModeBadge');
  const prizesList = document.getElementById('prizesList');
  const recentBallsRow = document.getElementById('recentBallsRow');

  // Reveal Spotlight DOM
  const revealOverlay = document.getElementById('revealOverlay');
  const revealEyebrow = document.getElementById('revealEyebrow');
  const revealPrizePhotoBox = document.getElementById('revealPrizePhotoBox');
  const revealPrizePhoto = document.getElementById('revealPrizePhoto');
  const revealPrizeName = document.getElementById('revealPrizeName');
  const revealBall3d = document.getElementById('revealBall3d');
  const revealBallNumber = document.getElementById('revealBallNumber');
  const revealWinnerName = document.getElementById('revealWinnerName');
  const confirmWinnerBtn = document.getElementById('confirmWinnerBtn');
  const confirmWinnerText = document.getElementById('confirmWinnerText');
  const absentRedrawBtn = document.getElementById('absentRedrawBtn');

  // Modales DOM
  const configModal = document.getElementById('configModal');
  const boardModal = document.getElementById('boardModal');
  const podiumModal = document.getElementById('podiumModal');
  const printTicketsModal = document.getElementById('printTicketsModal');
  const installModal = document.getElementById('installModal');
  const ballsGrid = document.getElementById('ballsGrid');
  const boardSummaryText = document.getElementById('boardSummaryText');
  const podiumGrid = document.getElementById('podiumGrid');
  const podiumModalTitle = document.getElementById('podiumModalTitle');
  const podiumSubtitle = document.getElementById('podiumSubtitle');

  // Impresión de resguardos DOM
  const printFooterInput = document.getElementById('printFooterInput');
  const printRangeStart = document.getElementById('printRangeStart');
  const printRangeEnd = document.getElementById('printRangeEnd');
  const printSummaryText = document.getElementById('printSummaryText');
  const printPreviewArea = document.getElementById('printPreviewArea');
  const printSheetRoot = document.getElementById('printSheetRoot');

  // Aviso de nueva versión PWA DOM
  const pwaUpdateBanner = document.getElementById('pwaUpdateBanner');
  const pwaUpdateNowBtn = document.getElementById('pwaUpdateNowBtn');
  const pwaUpdateDismissBtn = document.getElementById('pwaUpdateDismissBtn');
  const checkUpdateBtn = document.getElementById('checkUpdateBtn');
  const appVersionLabel = document.getElementById('appVersionLabel');

  // Editor de configuración DOM
  const inputClubTitle = document.getElementById('inputClubTitle');
  const inputClubSubtitle = document.getElementById('inputClubSubtitle');
  const prizesEditorList = document.getElementById('prizesEditorList');
  const editorPrizeCount = document.getElementById('editorPrizeCount');
  const inputDinnerGuests = document.getElementById('inputDinnerGuests');
  const btnGuestsMinus5 = document.getElementById('btnGuestsMinus5');
  const btnGuestsMinus1 = document.getElementById('btnGuestsMinus1');
  const btnGuestsPlus1 = document.getElementById('btnGuestsPlus1');
  const btnGuestsPlus5 = document.getElementById('btnGuestsPlus5');
  const inputRangeMin = document.getElementById('inputRangeMin');
  const inputRangeMax = document.getElementById('inputRangeMax');
  const inputExcluded = document.getElementById('inputExcluded');
  const inputParticipants = document.getElementById('inputParticipants');
  const poolRangePanel = document.getElementById('poolRangePanel');
  const poolListPanel = document.getElementById('poolListPanel');
  const poolPreviewCount = document.getElementById('poolPreviewCount');
  const poolChangeWarning = document.getElementById('poolChangeWarning');
  const toggleMouseMode = document.getElementById('toggleMouseMode');
  const toggleSound = document.getElementById('toggleSound');
  const toggleVoice = document.getElementById('toggleVoice');
  const soundOnIcon = document.getElementById('soundOnIcon');
  const soundOffIcon = document.getElementById('soundOffIcon');
  const muteBtn = document.getElementById('muteBtn');

  let draftPrizes = [];
  let draftOrder = 'bottom-up';
  let draftPoolMode = 'range';

  // ================================================================
  // SINTETIZADOR DE SONIDO WEB AUDIO API (100% OFFLINE)
  // ================================================================
  const AudioFX = (function () {
    let ctx = null;
    let lastClackTime = 0;

    function ensure() {
      if (!state.soundEnabled) return null;
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        ctx = new AC();
      }
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      return ctx;
    }

    // Choque seco y realista de bola de bingo dentro del bombo
    function clack(intensity) {
      const ac = ensure();
      if (!ac) return;
      const now = ac.currentTime;
      if (now - lastClackTime < 0.042) return;
      lastClackTime = now;

      const vol = Math.min(0.24, Math.max(0.03, intensity * 0.16));

      // Golpe acrílico/madera mediante oscilador corto amortiguado
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      const freq = 950 + Math.random() * 1150;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.42, now + 0.032);

      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.038);

      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc.stop(now + 0.04);
    }

    // Clic metálico de la trampilla al salir la bola al raíl
    function chuteDrop() {
      const ac = ensure();
      if (!ac) return;
      const now = ac.currentTime;

      const freqs = [620, 940, 1480];
      freqs.forEach((f, idx) => {
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        osc.type = 'sine';
        const t = now + idx * 0.085;
        osc.frequency.setValueAtTime(f, t);
        osc.frequency.exponentialRampToValueAtTime(f * 1.15, t + 0.09);
        gain.gain.setValueAtTime(0.14, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
        osc.connect(gain);
        gain.connect(ac.destination);
        osc.start(t);
        osc.stop(t + 0.13);
      });
    }

    // Fanfarria náutica triunfal al revelar la bola ganadora
    function fanfare() {
      const ac = ensure();
      if (!ac) return;
      const now = ac.currentTime;

      // Acorde luminoso Do Mayor 9 (C5, E5, G5, B5, D6, C6)
      const notes = [
        { f: 523.25, t: 0.0, d: 0.45, v: 0.14 },
        { f: 659.25, t: 0.08, d: 0.45, v: 0.14 },
        { f: 783.99, t: 0.16, d: 0.55, v: 0.15 },
        { f: 1046.5, t: 0.25, d: 0.95, v: 0.18 },
        { f: 1318.5, t: 0.34, d: 0.9, v: 0.11 }
      ];

      notes.forEach((n) => {
        const osc = ac.createOscillator();
        const osc2 = ac.createOscillator();
        const gain = ac.createGain();

        osc.type = 'triangle';
        osc2.type = 'sine';
        osc.frequency.setValueAtTime(n.f, now + n.t);
        osc2.frequency.setValueAtTime(n.f * 2, now + n.t);

        gain.gain.setValueAtTime(0.001, now + n.t);
        gain.gain.linearRampToValueAtTime(n.v, now + n.t + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + n.t + n.d);

        const subGain = ac.createGain();
        subGain.gain.value = 0.25;

        osc.connect(gain);
        osc2.connect(subGain);
        subGain.connect(gain);
        gain.connect(ac.destination);

        osc.start(now + n.t);
        osc2.start(now + n.t);
        osc.stop(now + n.t + n.d + 0.02);
        osc2.stop(now + n.t + n.d + 0.02);
      });
    }

    // Voz locutora opcional en español
    function announceWinner(item, prize, rankNum) {
      if (!state.voiceEnabled || !('speechSynthesis' in window)) return;
      try {
        window.speechSynthesis.cancel();
        const namePart = item.name ? `, ${item.name},` : '';
        const text = `Número ${item.number}${namePart}. Ganador del ${rankNum}º premio: ${prize.title}.`;
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = 'es-ES';
        utter.rate = 0.95;
        utter.pitch = 1.02;
        window.speechSynthesis.speak(utter);
      } catch (_) {}
    }

    return { ensure, clack, chuteDrop, fanfare, announceWinner };
  })();

  // ================================================================
  // PERSISTENCIA Y GENERACIÓN DEL POOL DE BOLAS
  // ================================================================
  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createDefaultState();
      const parsed = JSON.parse(raw);
      const def = createDefaultState();
      return {
        ...def,
        ...parsed,
        prizes: Array.isArray(parsed.prizes) && parsed.prizes.length > 0 ? parsed.prizes : def.prizes,
        history: Array.isArray(parsed.history) ? parsed.history : []
      };
    } catch (_) {
      return createDefaultState();
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {}
  }

  function parseExcludedSet(text) {
    const set = new Set();
    if (!text) return set;
    const parts = text.split(/[,;\s]+/);
    for (const part of parts) {
      if (!part) continue;
      const rangeMatch = part.match(/^(\d+)-(\d+)$/);
      if (rangeMatch) {
        const a = parseInt(rangeMatch[1], 10);
        const b = parseInt(rangeMatch[2], 10);
        const lo = Math.min(a, b);
        const hi = Math.min(Math.max(a, b), lo + 1000);
        for (let n = lo; n <= hi; n++) set.add(n);
      } else {
        const val = parseInt(part, 10);
        if (!Number.isNaN(val)) set.add(val);
      }
    }
    return set;
  }

  function buildPoolItems(cfg) {
    const items = [];
    if (cfg.poolMode === 'list') {
      const lines = (cfg.participantsText || '')
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);

      const usedNumbers = new Set();
      let autoNum = 1;

      for (let i = 0; i < lines.length && items.length < 512; i++) {
        const line = lines[i];
        // Soporta "14 - Carlos Mendoza", "14, Carlos Mendoza", "14; Carlos Mendoza" o solo "Carlos Mendoza"
        const match = line.match(/^(\d{1,4})\s*[-,;:\t]\s*(.+)$/);
        let numStr;
        let nameStr;
        if (match) {
          numStr = String(parseInt(match[1], 10));
          nameStr = match[2].trim();
          usedNumbers.add(numStr);
        } else {
          while (usedNumbers.has(String(autoNum))) autoNum++;
          numStr = String(autoNum++);
          nameStr = line;
          usedNumbers.add(numStr);
        }
        items.push({
          id: items.length,
          number: numStr,
          name: nameStr,
          colorIdx: items.length % BALL_THEMES.length
        });
      }
    } else {
      const min = Math.max(0, parseInt(cfg.rangeMin, 10) || 1);
      let max = Math.max(min, parseInt(cfg.rangeMax, 10) || 90);
      if (max - min + 1 > 512) {
        max = min + 511;
      }
      const excluded = parseExcludedSet(cfg.excludedText);
      for (let n = min; n <= max && items.length < 512; n++) {
        if (excluded.has(n)) continue;
        items.push({
          id: items.length,
          number: String(n),
          name: '',
          colorIdx: (n - min) % BALL_THEMES.length
        });
      }
    }

    // Seguridad: si quedó vacío, volver a 1..90
    if (items.length === 0) {
      for (let n = 1; n <= 90; n++) {
        items.push({
          id: n - 1,
          number: String(n),
          name: '',
          colorIdx: (n - 1) % BALL_THEMES.length
        });
      }
    }
    return items;
  }

  function getCryptoSeeds() {
    const arr = new Uint32Array(2);
    if (window.crypto && window.crypto.getRandomValues) {
      window.crypto.getRandomValues(arr);
    } else {
      arr[0] = (Date.now() & 0xffffffff) >>> 0;
      arr[1] = (Math.floor(Math.random() * 0xffffffff)) >>> 0;
    }
    return [arr[0], arr[1]];
  }

  // Sincroniza el motor WASM con poolItems y retira las bolas que ya salieron (restauración)
  function syncWasmDrum() {
    poolItems = buildPoolItems(state);
    if (!wasm) return;

    const [sLo, sHi] = getCryptoSeeds();
    wasm.init_drum(poolItems.length, sLo, sHi);
    renderPtr = wasm.get_render_ptr();

    // Retirar del bombo todas las bolas presentes en el historial (premiadas o ausentes)
    for (const h of state.history) {
      const found = poolItems.find((p) => p.number === String(h.number) && p.name === (h.name || ''));
      if (found) {
        wasm.remove_item(found.id);
      }
    }
  }

  // ================================================================
  // SELECCIÓN INTELIGENTE DEL PREMIO EN JUEGO
  // ================================================================
  function getDrawSequenceIndices() {
    const indices = state.prizes.map((_, idx) => idx);
    if (state.drawOrder === 'bottom-up') {
      indices.reverse();
    }
    return indices;
  }

  function pickNextPendingPrizeIndex() {
    const seq = getDrawSequenceIndices();
    for (const idx of seq) {
      if (!state.prizes[idx].winner) {
        return idx;
      }
    }
    return seq[seq.length - 1] ?? 0;
  }

  function allPrizesAwarded() {
    return state.prizes.length > 0 && state.prizes.every((p) => Boolean(p.winner));
  }

  function getRemainingCount() {
    if (wasm) return wasm.get_remaining_count();
    const usedNums = new Set(state.history.map((h) => `${h.number}|${h.name || ''}`));
    return Math.max(0, poolItems.filter((p) => !usedNums.has(`${p.number}|${p.name || ''}`)).length);
  }

  // ================================================================
  // RENDERIZADO DE LA INTERFAZ (PREMIOS, BANNER, HISTORIAL)
  // ================================================================
  function renderAllUI() {
    clubTitleDisplay.textContent = state.clubTitle || 'Capi Club · Club Náutico';
    clubSubtitleDisplay.textContent = state.clubSubtitle || 'Cena Navidad 2026 · Sorteo Regalos Náuticos';

    const rem = getRemainingCount();
    const total = poolItems.length;
    topRemaining.textContent = `${rem}/${total}`;
    stageRemainingCount.textContent = String(rem);

    const attendees = state.dinnerGuests || state.rangeMax || total;
    if (topAttendeesCount) topAttendeesCount.textContent = String(attendees);
    if (stageAttendeesCount) stageAttendeesCount.textContent = String(attendees);

    const wonCount = state.prizes.filter((p) => Boolean(p.winner)).length;
    stagePrizeProgress.textContent = `${wonCount} / ${state.prizes.length}`;

    // Banner del premio activo
    const allDone = allPrizesAwarded();
    if (activePrizeIndex >= state.prizes.length) {
      activePrizeIndex = pickNextPendingPrizeIndex();
    }
    const currentPrize = state.prizes[activePrizeIndex];

    function isGrandPrizeIndex(idx) {
      if (state.prizes.length === 0) return false;
      return state.drawOrder === 'top-down' ? idx === state.prizes.length - 1 : idx === 0;
    }

    if (allDone && currentPrize && currentPrize.winner) {
      activePrizeBanner.classList.add('completed');
      activePrizeRank.textContent = 'SORTEO COMPLETADO';
      activePrizeState.textContent = `${wonCount} DE ${state.prizes.length} PREMIOS ENTREGADOS`;
      activePrizeTitle.textContent = '¡Enhorabuena a todos los ganadores!';
      activePrizeDesc.textContent = 'Pulsa en «Ver Cuadro de Honor» para proyectar el resumen oficial o selecciona un premio para re-sortear.';
      if (activePrizeThumbBox) activePrizeThumbBox.style.display = 'none';
    } else if (currentPrize) {
      activePrizeBanner.classList.remove('completed');
      const rankNum = activePrizeIndex + 1;
      activePrizeRank.textContent = isGrandPrizeIndex(activePrizeIndex)
        ? `${rankNum}.º PREMIO · GRAN PREMIO`
        : `${rankNum}.º PREMIO`;
      activePrizeState.textContent = currentPrize.winner
        ? `GANADOR: BOLA #${currentPrize.winner.number}`
        : 'EN JUEGO AHORA';
      activePrizeTitle.textContent = currentPrize.title;
      activePrizeDesc.textContent = currentPrize.desc || 'Sorteo oficial con bombo digital Capi Club';

      if (activePrizeThumbBox && activePrizePhoto) {
        if (currentPrize.image) {
          activePrizePhoto.src = currentPrize.image;
          activePrizeThumbBox.style.display = 'block';
        } else {
          activePrizeThumbBox.style.display = 'none';
        }
      }
    }

    // Botón principal de giro
    updatePrimaryButton();

    // Lista de tarjetas de premios
    prizesList.innerHTML = '';
    state.prizes.forEach((prize, idx) => {
      const rank = idx + 1;
      const isSelected = idx === activePrizeIndex;
      const isWon = Boolean(prize.winner);

      const card = document.createElement('div');
      card.className = `prize-card${isSelected ? ' active' : ''}${isWon ? ' won' : ''}`;
      card.dataset.index = String(idx);

      let rankClass = '';
      if (state.drawOrder === 'top-down') {
        const fromTop = state.prizes.length - idx; // 1 = mayor valor (último), 2 = penúltimo, 3 = antepenúltimo
        if (fromTop <= 3) rankClass = ` rank-${fromTop}`;
      } else if (rank <= 3) {
        rankClass = ` rank-${rank}`;
      }
      let rightHtml = '';

      if (isWon) {
        const theme = BALL_THEMES[prize.winner.colorIdx % BALL_THEMES.length];
        rightHtml = `
          <div class="prize-right-slot">
            <div class="mini-bingo-ball ${theme.css}" title="Bola ganadora #${escapeHtml(prize.winner.number)}">
              <span>${escapeHtml(prize.winner.number)}</span>
            </div>
            <button type="button" class="prize-redraw-btn" data-redraw-index="${idx}" title="No está presente · Re-sortear este premio">↻</button>
          </div>
        `;
      } else if (isSelected) {
        rightHtml = `
          <div class="prize-right-slot">
            <span class="prize-status-pill pill-active">En juego</span>
          </div>
        `;
      } else {
        rightHtml = `
          <div class="prize-right-slot">
            <span class="prize-status-pill pill-pending">Pendiente</span>
          </div>
        `;
      }

      const subLine = isWon && prize.winner.name
        ? `<div class="prize-winner-sub">★ ${escapeHtml(prize.winner.name)}</div>`
        : `<div class="prize-info-sub">${escapeHtml(prize.desc || (isWon ? `Bola #${prize.winner.number}` : 'Listo para sortear'))}</div>`;

      const thumbHtml = prize.image
        ? `<img src="${escapeHtml(prize.image)}" alt="${escapeHtml(prize.title)}" class="prize-card-thumb">`
        : `<div class="prize-card-thumb-placeholder" title="Regalo Náutico">🎁</div>`;

      card.innerHTML = `
        <div class="prize-rank-badge${rankClass}">${rank}.º</div>
        ${thumbHtml}
        <div class="prize-info">
          <div class="prize-info-title">${escapeHtml(prize.title)}</div>
          ${subLine}
        </div>
        ${rightHtml}
      `;

      card.addEventListener('click', (e) => {
        if (phase !== 'idle') return;
        const redrawBtn = e.target.closest('[data-redraw-index]');
        if (redrawBtn) {
          e.stopPropagation();
          redrawSpecificPrize(idx);
          return;
        }
        activePrizeIndex = idx;
        renderAllUI();
      });

      prizesList.appendChild(card);
    });

    // Tira inferior de historial de bolas extraídas
    renderRecentHistory();

    // Sincronizar chips de velocidad, sonido y modo ratón inalámbrico
    document.querySelectorAll('.speed-chip').forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.duration) === state.spinDurationMs);
    });
    updateSoundUI();
    updateMouseModeUI();
  }

  function renderRecentHistory() {
    recentBallsRow.innerHTML = '';
    if (state.history.length === 0) {
      recentBallsRow.innerHTML = '<span class="recent-empty">Aún no ha salido ninguna bola</span>';
      return;
    }
    // Mostrar las más recientes primero
    const recent = [...state.history].reverse();
    for (const h of recent) {
      const theme = BALL_THEMES[(h.colorIdx || 0) % BALL_THEMES.length];
      const chip = document.createElement('div');
      chip.className = `recent-ball-chip ${theme.css}${h.status === 'absent' ? ' is-absent' : ''}`;
      chip.title = h.status === 'absent'
        ? `Bola #${h.number}${h.name ? ' (' + h.name + ')' : ''} — Ausente / Descartada`
        : `Bola #${h.number}${h.name ? ' (' + h.name + ')' : ''} — ${h.prizeTitle}`;
      chip.innerHTML = `<span>${escapeHtml(h.number)}</span>`;
      recentBallsRow.appendChild(chip);
    }
  }

  function updateMouseModeUI() {
    const enabled = Boolean(state.mouseModeEnabled);
    document.body.classList.toggle('wireless-mouse-mode', enabled);
    if (drumViewport) {
      drumViewport.classList.toggle('mouse-ready', enabled && phase === 'idle');
    }
    if (mouseModeBtn) {
      mouseModeBtn.classList.toggle('active', enabled);
    }
    if (mouseModeBadge) {
      mouseModeBadge.textContent = enabled ? 'ON' : 'OFF';
    }
  }

  function toggleWirelessMouseMode(showFeedback = true) {
    state.mouseModeEnabled = !state.mouseModeEnabled;
    saveState();
    updateMouseModeUI();
    updatePrimaryButton();
    if (showFeedback) {
      showToast(
        state.mouseModeEnabled
          ? 'Modo Ratón Inalámbrico ACTIVADO · Pulsa cualquier botón del ratón para sortear'
          : 'Modo Ratón Inalámbrico desactivado',
        2600
      );
    }
  }

  function updatePrimaryButton() {
    const allDone = allPrizesAwarded();
    const currentPrize = state.prizes[activePrizeIndex];
    const rem = getRemainingCount();

    spinDrawBtn.classList.remove('spinning', 'is-complete');
    if (drumViewport) {
      drumViewport.classList.toggle('mouse-ready', Boolean(state.mouseModeEnabled) && phase === 'idle');
    }

    if (phase === 'spinning') {
      spinDrawBtn.disabled = true;
      spinDrawBtn.classList.add('spinning');
      spinBtnLabel.textContent = 'MEZCLANDO BOLAS EN EL BOMBO...';
      return;
    }

    if (phase === 'chute') {
      spinDrawBtn.disabled = true;
      spinBtnLabel.textContent = '¡BOLA EXTRAÍDA!';
      return;
    }

    spinDrawBtn.disabled = false;

    if (allDone && currentPrize && currentPrize.winner) {
      spinDrawBtn.classList.add('is-complete');
      spinBtnLabel.textContent = 'VER CUADRO DE HONOR DE GANADORES';
    } else if (rem === 0) {
      spinBtnLabel.textContent = 'BOMBO VACÍO · REINICIAR SORTEO';
    } else if (currentPrize && currentPrize.winner) {
      spinBtnLabel.textContent = `RE-SORTEAR ${activePrizeIndex + 1}.º PREMIO`;
    } else if (state.mouseModeEnabled) {
      spinBtnLabel.textContent = 'PULSA EL RATÓN INALÁMBRICO PARA GIRAR EL BOMBO';
    } else {
      spinBtnLabel.textContent = 'GIRAR BOMBO Y SACAR BOLA';
    }
  }

  function updateSoundUI() {
    soundOnIcon.style.display = state.soundEnabled ? 'block' : 'none';
    soundOffIcon.style.display = state.soundEnabled ? 'none' : 'block';
    muteBtn.classList.toggle('muted', !state.soundEnabled);
  }

  function showToast(msg, duration = 2400) {
    drumStatusToast.textContent = msg;
    drumStatusToast.classList.add('visible');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      drumStatusToast.classList.remove('visible');
    }, duration);
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // ================================================================
  // FLUJO PRINCIPAL DEL SORTEO (GIRO -> RAÍL -> REVELACIÓN)
  // ================================================================
  function startDrawSequence() {
    if (phase !== 'idle') return;

    const currentPrize = state.prizes[activePrizeIndex];
    if (!currentPrize) return;

    // Si todos los premios ya están entregados y el seleccionado también tiene ganador, abrir Cuadro de Honor
    if (allPrizesAwarded() && currentPrize.winner) {
      openPodiumModal();
      return;
    }

    // Si el bombo se quedó vacío
    if (getRemainingCount() === 0) {
      if (confirm('No quedan bolas disponibles en el bombo. ¿Deseas reiniciar el sorteo y devolver todas las bolas?')) {
        resetDrawKeepConfig();
      }
      return;
    }

    // Si el premio seleccionado ya tenía un ganador, marcar esa bola previa como ausente/reemplazada
    if (currentPrize.winner) {
      markPrizeWinnerAsAbsent(activePrizeIndex);
    }

    AudioFX.ensure();

    phase = 'spinning';
    spinStartTime = performance.now();
    pendingDrawItem = null;

    if (wasm) {
      wasm.agitate(3.4);
    }

    showToast(`Sorteando ${activePrizeIndex + 1}.º Premio · ${currentPrize.title}`, state.spinDurationMs);
    updatePrimaryButton();
  }

  function finishSpinAndExtractBall() {
    // Extraer bola sin reposición usando entropía criptográfica + motor WASM
    let chosenId = -1;
    if (wasm) {
      const [eLo, eHi] = getCryptoSeeds();
      chosenId = wasm.draw_ball(eLo, eHi);
    } else {
      // Respaldo JS por si WASM no cargase
      const usedSet = new Set(state.history.map((h) => `${h.number}|${h.name || ''}`));
      const avail = poolItems.filter((p) => !usedSet.has(`${p.number}|${p.name || ''}`));
      if (avail.length > 0) {
        const pick = avail[Math.floor(Math.random() * avail.length)];
        chosenId = pick.id;
      }
    }

    if (chosenId < 0 || !poolItems[chosenId]) {
      phase = 'idle';
      showToast('No quedan bolas disponibles en el bombo');
      renderAllUI();
      return;
    }

    pendingDrawItem = poolItems[chosenId];
    phase = 'chute';
    chuteStartTime = performance.now();
    AudioFX.chuteDrop();
    updatePrimaryButton();
  }

  function openWinnerReveal() {
    if (!pendingDrawItem) {
      phase = 'idle';
      renderAllUI();
      return;
    }

    const prize = state.prizes[activePrizeIndex];
    const rankNum = activePrizeIndex + 1;
    const item = pendingDrawItem;

    // Registrar ganador en el estado y guardar inmediatamente en localStorage
    prize.winner = {
      itemId: item.id,
      number: item.number,
      name: item.name,
      colorIdx: item.colorIdx
    };

    state.history.push({
      itemId: item.id,
      number: item.number,
      name: item.name,
      colorIdx: item.colorIdx,
      status: 'won',
      prizeId: prize.id,
      prizeTitle: `${rankNum}.º · ${prize.title}`,
      timestamp: new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    });
    saveState();

    // Poblar overlay de revelación
    const isGrand = state.drawOrder === 'top-down'
      ? activePrizeIndex === state.prizes.length - 1
      : activePrizeIndex === 0;
    revealEyebrow.textContent = isGrand
      ? `¡GRAN GANADOR DEL ${rankNum}.º PREMIO!`
      : `¡GANADOR DEL ${rankNum}.º PREMIO!`;
    revealPrizeName.textContent = prize.title;

    if (revealPrizePhotoBox && revealPrizePhoto) {
      if (prize.image) {
        revealPrizePhoto.src = prize.image;
        revealPrizePhotoBox.style.display = 'block';
      } else {
        revealPrizePhotoBox.style.display = 'none';
      }
    }

    const theme = BALL_THEMES[item.colorIdx % BALL_THEMES.length];
    revealBall3d.className = `reveal-ball-3d ${theme.css}`;
    // Reiniciar animación pop-in
    revealBall3d.style.animation = 'none';
    void revealBall3d.offsetWidth;
    revealBall3d.style.animation = '';

    revealBallNumber.textContent = item.number;
    revealBallNumber.className = 'reveal-ball-number';
    if (item.number.length === 3) revealBallNumber.classList.add('digits-3');
    else if (item.number.length >= 4) revealBallNumber.classList.add('digits-4');

    if (item.name) {
      revealWinnerName.textContent = item.name;
      revealWinnerName.style.display = 'inline-block';
    } else {
      revealWinnerName.style.display = 'none';
    }

    const willFinish = allPrizesAwarded();
    confirmWinnerText.textContent = willFinish
      ? 'Confirmar y Ver Cuadro de Honor'
      : 'Confirmar y Siguiente Premio';

    phase = 'revealed';
    revealOpenedAt = performance.now();
    revealOverlay.classList.add('open');
    revealOverlay.setAttribute('aria-hidden', 'false');

    AudioFX.fanfare();
    AudioFX.announceWinner(item, prize, rankNum);
    launchConfetti();
    renderAllUI();
  }

  function confirmWinnerAndContinue() {
    if (phase !== 'revealed') return;
    closeRevealOverlay();

    if (allPrizesAwarded()) {
      openPodiumModal();
    } else {
      activePrizeIndex = pickNextPendingPrizeIndex();
      renderAllUI();
    }
  }

  function markPrizeWinnerAsAbsent(prizeIdx) {
    const prize = state.prizes[prizeIdx];
    if (!prize || !prize.winner) return;

    // Actualizar en el historial la entrada de esa bola a 'absent'
    for (let i = state.history.length - 1; i >= 0; i--) {
      const h = state.history[i];
      if (h.prizeId === prize.id && h.status === 'won' && h.number === prize.winner.number) {
        h.status = 'absent';
        break;
      }
    }
    prize.winner = null;
    saveState();
  }

  function handleAbsentAndRedraw() {
    if (phase !== 'revealed') return;
    markPrizeWinnerAsAbsent(activePrizeIndex);
    closeRevealOverlay();
    renderAllUI();

    if (getRemainingCount() > 0) {
      showToast('Bola marcada como ausente · Girando de nuevo...');
      setTimeout(() => startDrawSequence(), 260);
    } else {
      showToast('No quedan más bolas en el bombo');
    }
  }

  function redrawSpecificPrize(prizeIdx) {
    const prize = state.prizes[prizeIdx];
    if (!prize) return;
    activePrizeIndex = prizeIdx;
    markPrizeWinnerAsAbsent(prizeIdx);
    renderAllUI();
    if (getRemainingCount() > 0) {
      showToast(`Re-sorteando ${prizeIdx + 1}.º Premio...`);
      setTimeout(() => startDrawSequence(), 220);
    }
  }

  function closeRevealOverlay() {
    revealOverlay.classList.remove('open');
    revealOverlay.setAttribute('aria-hidden', 'true');
    stopConfetti();
    pendingDrawItem = null;
    phase = 'idle';
    updatePrimaryButton();
  }

  function resetDrawKeepConfig() {
    if (phase !== 'idle') closeRevealOverlay();
    state.prizes.forEach((p) => { p.winner = null; });
    state.history = [];
    saveState();
    syncWasmDrum();
    activePrizeIndex = pickNextPendingPrizeIndex();
    renderAllUI();
    showToast('Bombo recargado · Listo para un nuevo sorteo');
  }

  // ================================================================
  // CONFETI CELEBRATORIO (CANVAS OVERLAY)
  // ================================================================
  function launchConfetti() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    confettiCanvas.width = Math.floor(w * dpr);
    confettiCanvas.height = Math.floor(h * dpr);
    cCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const colors = ['#fbbf24', '#00f5d4', '#38bdf8', '#f8fafc', '#f43f5e', '#10b981'];
    confettiPieces = [];
    for (let i = 0; i < 110; i++) {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.45;
      const speed = 7 + Math.random() * 14;
      confettiPieces.push({
        x: w * 0.5 + (Math.random() - 0.5) * 140,
        y: h * 0.45 + (Math.random() - 0.5) * 60,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 2,
        w: 6 + Math.random() * 7,
        h: 4 + Math.random() * 5,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.25,
        color: colors[i % colors.length],
        alpha: 1
      });
    }

    if (confettiAnimId) cancelAnimationFrame(confettiAnimId);

    function stepConfetti() {
      cCtx.clearRect(0, 0, w, h);
      let alive = 0;
      for (const p of confettiPieces) {
        p.vy += 0.24;
        p.vx *= 0.99;
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vrot;
        if (p.y > h * 0.82) p.alpha -= 0.025;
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
      if (alive > 0 && phase === 'revealed') {
        confettiAnimId = requestAnimationFrame(stepConfetti);
      } else {
        confettiAnimId = null;
      }
    }
    confettiAnimId = requestAnimationFrame(stepConfetti);
  }

  function stopConfetti() {
    if (confettiAnimId) {
      cancelAnimationFrame(confettiAnimId);
      confettiAnimId = null;
    }
    cCtx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
  }

  // ================================================================
  // RENDERIZADO DEL BOMBO DE BINGO 3D EN CANVAS 2D (60 FPS)
  // ================================================================
  function resizeDrumCanvas() {
    const rect = drumCanvas.parentElement.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    drumW = Math.max(280, Math.floor(rect.width));
    drumH = Math.max(260, Math.floor(rect.height));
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

    // Esfera principal con gradiente 3D
    const grad = ctx.createRadialGradient(-r * 0.32, -r * 0.34, r * 0.08, 0, 0, r);
    grad.addColorStop(0, theme.hi);
    grad.addColorStop(0.58, theme.mid);
    grad.addColorStop(1, theme.lo);

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Medallón blanco central con número (rota ligeramente con la bola)
    ctx.save();
    ctx.rotate(rot * 0.35);
    const medR = r * 0.62;
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(0, 0, medR, 0, Math.PI * 2);
    ctx.fill();

    // Número legible
    const digits = String(labelText).length;
    const fontScale = digits >= 3 ? 0.68 : 0.88;
    ctx.fillStyle = '#070b14';
    ctx.font = `800 ${Math.max(8, Math.round(r * fontScale))}px 'JetBrains Mono', monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(labelText), 0, 0.8);
    ctx.restore();

    // Brillo especular superior izquierdo
    ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.3, -r * 0.36, r * 0.34, r * 0.18, -0.5, 0, Math.PI * 2);
    ctx.fill();

    // Sutil borde de definición
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  let lastFrameTime = performance.now();

  function renderDrumLoop(now) {
    const dt = Math.min(0.033, Math.max(0.001, (now - lastFrameTime) / 1000));
    lastFrameTime = now;

    // 1. Calcular velocidad angular del bombo según la fase actual
    if (phase === 'spinning') {
      const elapsed = now - spinStartTime;
      const progress = Math.min(1, elapsed / state.spinDurationMs);

      // Curva de aceleración -> velocidad punta -> frenado de suspense
      if (progress < 0.16) {
        const t = progress / 0.16;
        currentOmega = 0.25 + t * 6.8;
      } else if (progress < 0.72) {
        currentOmega = 7.05 + Math.sin(elapsed * 0.008) * 0.65;
      } else {
        const t = (progress - 0.72) / 0.28;
        const ease = 1 - Math.pow(t, 2.2);
        currentOmega = 0.55 + ease * 6.5;
      }

      if (progress >= 1) {
        finishSpinAndExtractBall();
      }
    } else if (phase === 'chute') {
      currentOmega *= 0.92;
      const chuteElapsed = now - chuteStartTime;
      if (chuteElapsed >= 950) {
        openWinnerReveal();
      }
    } else {
      // Rotación ambiental muy suave en reposo para que el bombo se sienta vivo
      const targetIdle = 0.18;
      currentOmega += (targetIdle - currentOmega) * 0.05;
    }

    // 2. Paso de física en Rust WebAssembly
    let impactEnergy = 0;
    let drumAngle = 0;
    if (wasm) {
      impactEnergy = wasm.step_physics(dt, currentOmega);
      drumAngle = wasm.get_drum_angle();
    }

    // Disparar clacks de sonido realistas cuando hay colisiones durante el giro
    if (phase === 'spinning' && impactEnergy > 0.28) {
      AudioFX.clack(impactEnergy);
    }

    // 3. Dibujar el escenario completo del Bombo de Bingo
    dCtx.clearRect(0, 0, drumW, drumH);

    // Geometría responsiva del bombo dentro del lienzo
    const minDim = Math.min(drumW * 0.76, drumH * 0.84);
    const drumR = Math.max(92, minDim * 0.455);
    const cx = drumW * 0.44;
    const cy = drumH * 0.46;

    // Halo ambiental suave detrás del bombo
    const bgGlow = dCtx.createRadialGradient(cx, cy, drumR * 0.2, cx, cy, drumR * 1.45);
    if (phase === 'spinning') {
      bgGlow.addColorStop(0, 'rgba(251, 191, 36, 0.16)');
      bgGlow.addColorStop(0.55, 'rgba(0, 245, 212, 0.09)');
      bgGlow.addColorStop(1, 'rgba(5, 8, 17, 0)');
    } else {
      bgGlow.addColorStop(0, 'rgba(0, 245, 212, 0.11)');
      bgGlow.addColorStop(0.55, 'rgba(14, 165, 233, 0.06)');
      bgGlow.addColorStop(1, 'rgba(5, 8, 17, 0)');
    }
    dCtx.fillStyle = bgGlow;
    dCtx.fillRect(0, 0, drumW, drumH);

    // --- A. SOPORTE METÁLICO (PEDESTAL A-FRAME) ---
    const baseY = cy + drumR + Math.min(44, drumH * 0.11);
    const legSpread = drumR * 0.92;

    // Sombra en el suelo
    const floorGrad = dCtx.createRadialGradient(cx, baseY + 6, 10, cx, baseY + 6, legSpread * 1.35);
    floorGrad.addColorStop(0, 'rgba(0, 0, 0, 0.65)');
    floorGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    dCtx.fillStyle = floorGrad;
    dCtx.beginPath();
    dCtx.ellipse(cx, baseY + 6, legSpread * 1.35, 16, 0, 0, Math.PI * 2);
    dCtx.fill();

    // Patas del caballete izquierdo y derecho
    dCtx.lineCap = 'round';
    dCtx.lineJoin = 'round';
    const standGrad = dCtx.createLinearGradient(cx - legSpread, cy, cx + legSpread, baseY);
    standGrad.addColorStop(0, '#334155');
    standGrad.addColorStop(0.5, '#64748b');
    standGrad.addColorStop(1, '#1e293b');

    dCtx.strokeStyle = standGrad;
    dCtx.lineWidth = Math.max(7, drumR * 0.065);
    dCtx.beginPath();
    // Pata izquierda
    dCtx.moveTo(cx - drumR * 1.07, cy);
    dCtx.lineTo(cx - legSpread, baseY);
    // Pata derecha
    dCtx.moveTo(cx + drumR * 1.07, cy);
    dCtx.lineTo(cx + legSpread, baseY);
    // Base horizontal
    dCtx.moveTo(cx - legSpread * 1.08, baseY);
    dCtx.lineTo(cx + legSpread * 1.15, baseY);
    dCtx.stroke();

    // Detalle dorado en la barra base
    dCtx.strokeStyle = 'rgba(251, 191, 36, 0.45)';
    dCtx.lineWidth = 2;
    dCtx.beginPath();
    dCtx.moveTo(cx - legSpread, baseY - 2);
    dCtx.lineTo(cx + legSpread * 1.08, baseY - 2);
    dCtx.stroke();

    // --- B. RAÍL / CANALETA DE SALIDA DE BOLAS (DERECHA INFERIOR) ---
    const chuteStartX = cx + drumR * 0.66;
    const chuteStartY = cy + drumR * 0.72;
    const chuteBendX = cx + drumR * 1.02;
    const chuteBendY = baseY - 12;
    const chuteEndX = Math.min(drumW - 22, cx + drumR * 1.72);
    const chuteEndY = baseY - 12;

    // Tubo doble metálico del raíl
    dCtx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
    dCtx.lineWidth = 4;
    dCtx.beginPath();
    dCtx.moveTo(chuteStartX, chuteStartY - 8);
    dCtx.quadraticCurveTo(chuteBendX - 6, chuteBendY - 10, chuteEndX, chuteEndY - 9);
    dCtx.stroke();

    dCtx.strokeStyle = 'rgba(148, 163, 184, 0.65)';
    dCtx.lineWidth = 4;
    dCtx.beginPath();
    dCtx.moveTo(chuteStartX - 6, chuteStartY + 8);
    dCtx.quadraticCurveTo(chuteBendX - 12, chuteBendY + 7, chuteEndX, chuteEndY + 7);
    dCtx.stroke();

    // Tope final del raíl
    dCtx.strokeStyle = '#fbbf24';
    dCtx.lineWidth = 4;
    dCtx.beginPath();
    dCtx.moveTo(chuteEndX, chuteEndY - 15);
    dCtx.lineTo(chuteEndX, chuteEndY + 12);
    dCtx.stroke();

    // Pintar las bolas ya ganadas reposando en el raíl metálico
    const wonBalls = state.history.filter((h) => h.status === 'won').slice(-5);
    const trayBallR = Math.max(11, Math.min(16, drumR * 0.1));
    wonBalls.forEach((wb, idx) => {
      const bx = chuteEndX - trayBallR - 4 - idx * (trayBallR * 2.08);
      if (bx > chuteBendX - 6) {
        const theme = BALL_THEMES[(wb.colorIdx || 0) % BALL_THEMES.length];
        drawGlossyBall(dCtx, bx, chuteEndY - 2, trayBallR, 0, theme, wb.number, false);
      }
    });

    // --- C. INTERIOR OSCURO Y JAULA TRASERA DEL BOMBO ---
    dCtx.save();
    dCtx.beginPath();
    dCtx.arc(cx, cy, drumR, 0, Math.PI * 2);
    const innerGrad = dCtx.createRadialGradient(cx - drumR * 0.2, cy - drumR * 0.25, drumR * 0.1, cx, cy, drumR);
    innerGrad.addColorStop(0, 'rgba(15, 28, 52, 0.85)');
    innerGrad.addColorStop(0.75, 'rgba(7, 13, 26, 0.94)');
    innerGrad.addColorStop(1, 'rgba(3, 6, 14, 0.98)');
    dCtx.fillStyle = innerGrad;
    dCtx.fill();

    // Recortar al interior del bombo para radios traseros, palas y bolas
    dCtx.clip();

    // Radios traseros de la jaula giratoria
    dCtx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    dCtx.lineWidth = 1.5;
    const spokes = 12;
    for (let s = 0; s < spokes; s++) {
      const a = drumAngle + (s * Math.PI * 2) / spokes;
      dCtx.beginPath();
      dCtx.moveTo(cx, cy);
      dCtx.lineTo(cx + Math.cos(a) * drumR, cy + Math.sin(a) * drumR);
      dCtx.stroke();
    }

    // Anillos concéntricos internos de la jaula
    dCtx.strokeStyle = 'rgba(148, 163, 184, 0.11)';
    dCtx.beginPath();
    dCtx.arc(cx, cy, drumR * 0.68, 0, Math.PI * 2);
    dCtx.stroke();
    dCtx.beginPath();
    dCtx.arc(cx, cy, drumR * 0.36, 0, Math.PI * 2);
    dCtx.stroke();

    // 3 palas mezcladoras internas (sincronizadas con la física de Rust)
    for (let b = 0; b < 3; b++) {
      const ba = drumAngle + b * ((Math.PI * 2) / 3);
      const x1 = cx + Math.cos(ba) * (drumR * 0.42);
      const y1 = cy + Math.sin(ba) * (drumR * 0.42);
      const x2 = cx + Math.cos(ba) * (drumR * 0.96);
      const y2 = cy + Math.sin(ba) * (drumR * 0.96);

      dCtx.strokeStyle = 'rgba(251, 191, 36, 0.52)';
      dCtx.lineWidth = Math.max(4, drumR * 0.036);
      dCtx.lineCap = 'round';
      dCtx.beginPath();
      dCtx.moveTo(x1, y1);
      dCtx.lineTo(x2, y2);
      dCtx.stroke();
    }

    // --- D. BOLAS DE BINGO SIMULADAS POR RUST WASM ---
    if (wasm && wasmMemory && renderPtr) {
      const visCount = wasm.get_vis_count();
      const buf = new Float32Array(wasmMemory.buffer, renderPtr, visCount * BALL_STRIDE);

      for (let i = 0; i < visCount; i++) {
        const base = i * BALL_STRIDE;
        const active = buf[base + 6];
        if (active < 0.5) continue;

        const bx = cx + buf[base] * drumR;
        const by = cy + buf[base + 1] * drumR;
        const brot = buf[base + 2];
        const br = buf[base + 3] * drumR;
        const colorIdx = Math.floor(buf[base + 4]) % BALL_THEMES.length;
        const labelId = Math.floor(buf[base + 5]);

        const item = poolItems[labelId];
        const labelText = item ? item.number : String(labelId + 1);
        const theme = BALL_THEMES[colorIdx];

        drawGlossyBall(dCtx, bx, by, br, brot, theme, labelText, false);
      }
    }

    // --- E. REJILLA DELANTERA SUTIL Y REFLEJO DE CRISTAL ---
    dCtx.strokeStyle = 'rgba(226, 232, 240, 0.14)';
    dCtx.lineWidth = 1.6;
    for (let s = 0; s < 6; s++) {
      const a = drumAngle + (s * Math.PI) / 3;
      dCtx.beginPath();
      dCtx.moveTo(cx + Math.cos(a) * (drumR * 0.14), cy + Math.sin(a) * (drumR * 0.14));
      dCtx.lineTo(cx + Math.cos(a) * drumR, cy + Math.sin(a) * drumR);
      dCtx.stroke();
    }

    // Reflejo cristalino arqueado superior
    const glassGrad = dCtx.createLinearGradient(cx - drumR * 0.6, cy - drumR, cx + drumR * 0.3, cy);
    glassGrad.addColorStop(0, 'rgba(255, 255, 255, 0.13)');
    glassGrad.addColorStop(0.45, 'rgba(255, 255, 255, 0.02)');
    glassGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    dCtx.fillStyle = glassGrad;
    dCtx.beginPath();
    dCtx.ellipse(cx - drumR * 0.15, cy - drumR * 0.42, drumR * 0.72, drumR * 0.36, -0.35, 0, Math.PI * 2);
    dCtx.fill();

    dCtx.restore(); // Fin clip interior

    // --- F. ARO EXTERIOR METÁLICO DORADO / ACERO DEL BOMBO ---
    const rimGrad = dCtx.createLinearGradient(cx - drumR, cy - drumR, cx + drumR, cy + drumR);
    rimGrad.addColorStop(0, '#fde68a');
    rimGrad.addColorStop(0.28, '#f59e0b');
    rimGrad.addColorStop(0.55, '#94a3b8');
    rimGrad.addColorStop(0.8, '#00f5d4');
    rimGrad.addColorStop(1, '#b45309');

    dCtx.strokeStyle = rimGrad;
    dCtx.lineWidth = Math.max(7, drumR * 0.055);
    dCtx.beginPath();
    dCtx.arc(cx, cy, drumR, 0, Math.PI * 2);
    dCtx.stroke();

    // Remaches alrededor del aro giratorio
    dCtx.fillStyle = '#fef3c7';
    for (let k = 0; k < 12; k++) {
      const a = drumAngle + (k * Math.PI * 2) / 12;
      const rx = cx + Math.cos(a) * drumR;
      const ry = cy + Math.sin(a) * drumR;
      dCtx.beginPath();
      dCtx.arc(rx, ry, 2.2, 0, Math.PI * 2);
      dCtx.fill();
    }

    // Eje central metálico (buje del bombo)
    const hubGrad = dCtx.createRadialGradient(cx - 4, cy - 4, 2, cx, cy, drumR * 0.14);
    hubGrad.addColorStop(0, '#fde68a');
    hubGrad.addColorStop(0.6, '#b45309');
    hubGrad.addColorStop(1, '#1e293b');
    dCtx.fillStyle = hubGrad;
    dCtx.beginPath();
    dCtx.arc(cx, cy, drumR * 0.13, 0, Math.PI * 2);
    dCtx.fill();
    dCtx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    dCtx.lineWidth = 1.5;
    dCtx.stroke();

    // Punto cian luminoso en el centro del buje
    dCtx.fillStyle = phase === 'spinning' ? '#fbbf24' : '#00f5d4';
    dCtx.beginPath();
    dCtx.arc(cx, cy, drumR * 0.036, 0, Math.PI * 2);
    dCtx.fill();

    // Manivela derecha giratoria conectada al eje
    const crankPivotX = cx + drumR * 1.07;
    const crankPivotY = cy;
    const crankLen = drumR * 0.24;
    const crankHandleX = crankPivotX + Math.cos(drumAngle * 1.6) * crankLen * 0.45;
    const crankHandleY = crankPivotY + Math.sin(drumAngle * 1.6) * crankLen;

    dCtx.strokeStyle = '#cbd5e1';
    dCtx.lineWidth = 5;
    dCtx.beginPath();
    dCtx.moveTo(cx + drumR * 1.0, cy);
    dCtx.lineTo(crankPivotX + 6, crankPivotY);
    dCtx.stroke();

    dCtx.strokeStyle = '#f59e0b';
    dCtx.lineWidth = 5;
    dCtx.beginPath();
    dCtx.moveTo(crankPivotX + 4, crankPivotY);
    dCtx.lineTo(crankHandleX, crankHandleY);
    dCtx.stroke();

    // Pomo de la manivela
    dCtx.fillStyle = '#00f5d4';
    dCtx.beginPath();
    dCtx.arc(crankHandleX, crankHandleY, 7, 0, Math.PI * 2);
    dCtx.fill();
    dCtx.strokeStyle = '#07090e';
    dCtx.lineWidth = 2;
    dCtx.stroke();

    // --- G. ANIMACIÓN DE LA BOLA GANADORA SALIENDO POR EL RAÍL ---
    if (phase === 'chute' && pendingDrawItem) {
      const t = Math.min(1, (now - chuteStartTime) / 900);
      const ease = 1 - Math.pow(1 - t, 3);

      // Recorrido cuadrático desde la trampilla del bombo por el raíl
      const p0x = chuteStartX;
      const p0y = chuteStartY;
      const p1x = chuteBendX;
      const p1y = chuteBendY;
      const p2x = (chuteBendX + chuteEndX) * 0.55;
      const p2y = chuteEndY - 6;

      const inv = 1 - ease;
      const bx = inv * inv * p0x + 2 * inv * ease * p1x + ease * ease * p2x;
      const by = inv * inv * p0y + 2 * inv * ease * p1y + ease * ease * p2y;

      const ballR = Math.max(16, drumR * (0.11 + ease * 0.08));
      const theme = BALL_THEMES[pendingDrawItem.colorIdx % BALL_THEMES.length];
      drawGlossyBall(dCtx, bx, by, ballR, ease * 10, theme, pendingDrawItem.number, true);
    }

    requestAnimationFrame(renderDrumLoop);
  }

  // ================================================================
  // MODALES: CONFIGURACIÓN, TABLERO DE BOLAS, CUADRO DE HONOR
  // ================================================================
  function openModal(el) {
    el.classList.add('open');
    el.setAttribute('aria-hidden', 'false');
  }

  function closeModal(el) {
    el.classList.remove('open');
    el.setAttribute('aria-hidden', 'true');
  }

  function closeAllModals() {
    [configModal, boardModal, podiumModal, printTicketsModal, installModal].filter(Boolean).forEach(closeModal);
  }

  function isAnyModalOpen() {
    return (
      configModal.classList.contains('open') ||
      boardModal.classList.contains('open') ||
      podiumModal.classList.contains('open') ||
      (printTicketsModal && printTicketsModal.classList.contains('open')) ||
      (installModal && installModal.classList.contains('open'))
    );
  }

  // --- Configuración ---
  function openConfigModal(targetTabId = null) {
    if (phase === 'spinning' || phase === 'chute') return;
    inputClubTitle.value = state.clubTitle;
    inputClubSubtitle.value = state.clubSubtitle;
    draftOrder = state.drawOrder;
    draftPoolMode = state.poolMode;
    draftPrizes = state.prizes.map((p) => ({ ...p }));

    const guests = state.dinnerGuests || state.rangeMax || 60;
    if (inputDinnerGuests) {
      inputDinnerGuests.value = guests;
      syncDinnerChips(guests);
    }

    inputRangeMin.value = state.rangeMin;
    inputRangeMax.value = state.rangeMax;
    inputExcluded.value = state.excludedText || '';
    inputParticipants.value = state.participantsText || '';
    if (toggleMouseMode) toggleMouseMode.checked = Boolean(state.mouseModeEnabled);
    toggleSound.checked = state.soundEnabled;
    toggleVoice.checked = state.voiceEnabled;

    syncOrderButtons();
    syncPoolModeButtons();
    renderPrizesEditor();
    updatePoolPreview();

    if (targetTabId) {
      document.querySelectorAll('.config-tab').forEach((t) => {
        t.classList.toggle('active', t.dataset.tab === targetTabId);
      });
      document.querySelectorAll('.tab-panel').forEach((p) => {
        p.classList.toggle('active', p.id === targetTabId);
      });
    }

    poolChangeWarning.style.display = state.history.length > 0 ? 'block' : 'none';
    openModal(configModal);
  }

  function syncDinnerChips(val) {
    document.querySelectorAll('.dinner-chip').forEach((btn) => {
      btn.classList.toggle('active', parseInt(btn.dataset.guests, 10) === Number(val));
    });
  }

  function setDinnerGuestsValue(val) {
    const clamped = Math.max(2, Math.min(512, parseInt(val, 10) || 60));
    if (inputDinnerGuests) inputDinnerGuests.value = clamped;
    inputRangeMin.value = '1';
    inputRangeMax.value = clamped;
    syncDinnerChips(clamped);
    updatePoolPreview();
  }

  function syncOrderButtons() {
    document.querySelectorAll('[data-order]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.order === draftOrder);
    });
  }

  function syncPoolModeButtons() {
    document.querySelectorAll('[data-pool-mode]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.poolMode === draftPoolMode);
    });
    poolRangePanel.style.display = draftPoolMode === 'range' ? 'block' : 'none';
    poolListPanel.style.display = draftPoolMode === 'list' ? 'block' : 'none';
  }

  function renderPrizesEditor() {
    editorPrizeCount.textContent = String(draftPrizes.length);
    prizesEditorList.innerHTML = '';

    draftPrizes.forEach((p, idx) => {
      const row = document.createElement('div');
      row.className = 'editor-prize-row';
      const thumbSrc = p.image || '';
      row.innerHTML = `
        <div class="editor-rank">${idx + 1}.º</div>
        <div class="editor-prize-thumb-box" title="Foto del premio">
          <img src="${escapeHtml(thumbSrc)}" alt="" class="editor-prize-thumb" style="${thumbSrc ? '' : 'display:none;'}">
          <span class="editor-no-thumb" style="${thumbSrc ? 'display:none;' : ''}">🎁</span>
        </div>
        <div class="editor-inputs">
          <input type="text" class="title-input" value="${escapeHtml(p.title)}" placeholder="Nombre del premio">
          <input type="text" class="desc-input" value="${escapeHtml(p.desc || '')}" placeholder="Descripción breve o detalles">
          <select class="image-select" style="background:rgba(0,0,0,0.5); border:1px solid rgba(255,255,255,0.15); border-radius:6px; color:#fbbf24; font-size:0.75rem; padding:0.25rem 0.5rem; margin-top:0.25rem; width:100%;">
            <option value="" ${!p.image ? 'selected' : ''}>Sin foto</option>
            <option value="assets/premio-anemometro.jpg" ${p.image === 'assets/premio-anemometro.jpg' ? 'selected' : ''}>Davis Anemómetro Turbo-Meter</option>
            <option value="assets/premio-leatherman.jpg" ${p.image === 'assets/premio-leatherman.jpg' ? 'selected' : ''}>Leatherman Sidekick Inox</option>
            <option value="assets/premio-navaja-davis.jpg" ${p.image === 'assets/premio-navaja-davis.jpg' ? 'selected' : ''}>Davis Navaja Multiusos Deluxe</option>
            <option value="assets/premio-navaja-keyunity.jpg" ${p.image === 'assets/premio-navaja-keyunity.jpg' ? 'selected' : ''}>KeyUnity KK06 Mini EDC</option>
          </select>
        </div>
        <div class="editor-row-actions">
          <div class="editor-row-actions-top">
            <button type="button" class="row-mini-btn up" title="Subir" ${idx === 0 ? 'disabled' : ''}>▲</button>
            <button type="button" class="row-mini-btn down" title="Bajar" ${idx === draftPrizes.length - 1 ? 'disabled' : ''}>▼</button>
          </div>
          <button type="button" class="row-mini-btn del" title="Eliminar premio" ${draftPrizes.length <= 1 ? 'disabled' : ''}>✕</button>
        </div>
      `;

      row.querySelector('.title-input').addEventListener('input', (e) => {
        draftPrizes[idx].title = e.target.value;
      });
      row.querySelector('.desc-input').addEventListener('input', (e) => {
        draftPrizes[idx].desc = e.target.value;
      });
      row.querySelector('.image-select').addEventListener('change', (e) => {
        draftPrizes[idx].image = e.target.value;
        const imgEl = row.querySelector('.editor-prize-thumb');
        const iconEl = row.querySelector('.editor-no-thumb');
        if (e.target.value) {
          imgEl.src = e.target.value;
          imgEl.style.display = 'block';
          iconEl.style.display = 'none';
        } else {
          imgEl.style.display = 'none';
          iconEl.style.display = 'block';
        }
      });
      row.querySelector('.up').addEventListener('click', () => {
        if (idx > 0) {
          [draftPrizes[idx - 1], draftPrizes[idx]] = [draftPrizes[idx], draftPrizes[idx - 1]];
          renderPrizesEditor();
        }
      });
      row.querySelector('.down').addEventListener('click', () => {
        if (idx < draftPrizes.length - 1) {
          [draftPrizes[idx + 1], draftPrizes[idx]] = [draftPrizes[idx], draftPrizes[idx + 1]];
          renderPrizesEditor();
        }
      });
      row.querySelector('.del').addEventListener('click', () => {
        if (draftPrizes.length > 1) {
          draftPrizes.splice(idx, 1);
          renderPrizesEditor();
        }
      });

      prizesEditorList.appendChild(row);
    });
  }

  function updatePoolPreview() {
    const testCfg = {
      poolMode: draftPoolMode,
      rangeMin: inputRangeMin.value,
      rangeMax: inputRangeMax.value,
      excludedText: inputExcluded.value,
      participantsText: inputParticipants.value
    };
    const preview = buildPoolItems(testCfg);
    poolPreviewCount.textContent = `${preview.length} ${preview.length === 1 ? 'bola' : 'bolas'}`;
  }

  function saveConfigFromModal() {
    const newPoolMode = draftPoolMode;
    const newMin = Math.max(0, parseInt(inputRangeMin.value, 10) || 1);
    const newMax = Math.max(newMin, parseInt(inputRangeMax.value, 10) || 60);
    const newExcl = inputExcluded.value.trim();
    const newParts = inputParticipants.value;
    const newGuests = parseInt(inputDinnerGuests.value, 10) || newMax;

    const poolChanged =
      newPoolMode !== state.poolMode ||
      newMin !== state.rangeMin ||
      newMax !== state.rangeMax ||
      newExcl !== (state.excludedText || '') ||
      newParts !== (state.participantsText || '') ||
      newGuests !== (state.dinnerGuests || 60);

    state.clubTitle = inputClubTitle.value.trim() || 'Capi Club · Club Náutico';
    state.clubSubtitle = inputClubSubtitle.value.trim() || 'Cena Navidad 2026 · Sorteo Regalos Náuticos';
    state.drawOrder = draftOrder;
    if (toggleMouseMode) state.mouseModeEnabled = toggleMouseMode.checked;
    state.soundEnabled = toggleSound.checked;
    state.voiceEnabled = toggleVoice.checked;
    state.dinnerGuests = newGuests;

    const cleanPrizes = draftPrizes
      .map((p, idx) => ({
        id: p.id || `p_${Date.now()}_${idx}`,
        title: (p.title || '').trim() || `Premio ${idx + 1}`,
        desc: (p.desc || '').trim(),
        image: p.image || null,
        winner: poolChanged ? null : (p.winner || null)
      }));

    state.prizes = cleanPrizes.length > 0 ? cleanPrizes : createDefaultState().prizes;

    if (poolChanged) {
      state.poolMode = newPoolMode;
      state.rangeMin = newMin;
      state.rangeMax = newMax;
      state.excludedText = newExcl;
      state.participantsText = newParts;
      state.history = [];
      syncWasmDrum();
      activePrizeIndex = pickNextPendingPrizeIndex();
      showToast(`Bombo actualizado con ${poolItems.length} bolas`);
    } else {
      activePrizeIndex = pickNextPendingPrizeIndex();
      showToast('Configuración guardada');
    }

    saveState();
    renderAllUI();
    closeModal(configModal);
  }

  // --- Tablero de Bolas ---
  function openBoardModal() {
    ballsGrid.innerHTML = '';

    const statusByKey = new Map();
    for (const h of state.history) {
      statusByKey.set(`${h.number}|${h.name || ''}`, h);
    }

    let wonCount = 0;
    let absentCount = 0;

    for (const item of poolItems) {
      const key = `${item.number}|${item.name || ''}`;
      const rec = statusByKey.get(key);
      const cell = document.createElement('div');
      cell.className = 'board-cell';
      if (rec) {
        if (rec.status === 'won') {
          cell.classList.add('is-won');
          wonCount++;
          cell.title = `Premiada: ${rec.prizeTitle}${item.name ? ' — ' + item.name : ''}`;
        } else {
          cell.classList.add('is-absent');
          absentCount++;
          cell.title = `Ausente / Descartada${item.name ? ' — ' + item.name : ''}`;
        }
      } else {
        cell.title = item.name ? `#${item.number} · ${item.name} (En el bombo)` : `Bola #${item.number} (En el bombo)`;
      }
      cell.textContent = item.number;
      ballsGrid.appendChild(cell);
    }

    const inDrum = poolItems.length - wonCount - absentCount;
    boardSummaryText.textContent = `${inDrum} en el bombo · ${wonCount} premiadas · ${absentCount} ausentes`;
    openModal(boardModal);
  }

  // --- Cuadro de Honor / Podio ---
  function openPodiumModal() {
    podiumModalTitle.textContent = `Ganadores · ${state.clubTitle}`;
    podiumSubtitle.textContent = state.clubSubtitle;
    podiumGrid.innerHTML = '';

    state.prizes.forEach((prize, idx) => {
      const rank = idx + 1;
      const isGrand = state.drawOrder === 'top-down'
        ? idx === state.prizes.length - 1
        : idx === 0;
      const item = document.createElement('div');
      item.className = `podium-item${isGrand ? ' is-first' : ''}`;

      const thumbHtml = prize.image
        ? `<img src="${escapeHtml(prize.image)}" alt="${escapeHtml(prize.title)}" class="podium-item-thumb">`
        : '';

      if (prize.winner) {
        const theme = BALL_THEMES[prize.winner.colorIdx % BALL_THEMES.length];
        item.innerHTML = `
          ${thumbHtml}
          <div class="podium-item-ball ${theme.css}">
            <span>${escapeHtml(prize.winner.number)}</span>
          </div>
          <div class="podium-item-info">
            <div class="podium-rank-label">${isGrand ? `${rank}.º PREMIO · GRAN PREMIO` : `${rank}.º PREMIO`}</div>
            <div class="podium-prize-title">${escapeHtml(prize.title)}</div>
            <div class="podium-winner-text">${prize.winner.name ? escapeHtml(prize.winner.name) : `Bola ganadora #${escapeHtml(prize.winner.number)}`}</div>
          </div>
        `;
      } else {
        item.innerHTML = `
          ${thumbHtml}
          <div class="podium-item-ball empty">
            <span>?</span>
          </div>
          <div class="podium-item-info">
            <div class="podium-rank-label">${isGrand ? `${rank}.º PREMIO · GRAN PREMIO` : `${rank}.º PREMIO`}</div>
            <div class="podium-prize-title">${escapeHtml(prize.title)}</div>
            <div class="podium-winner-text" style="color: var(--text-muted)">Pendiente de sortear</div>
          </div>
        `;
      }
      podiumGrid.appendChild(item);
    });

    openModal(podiumModal);
  }

  // --- Generador de Folios A4 de Resguardos / Papeletas (20 por hoja · 4x5) ---
  function getTicketsListForPrint() {
    const startVal = parseInt(printRangeStart ? printRangeStart.value : '1', 10);
    const endVal = parseInt(printRangeEnd ? printRangeEnd.value : String(poolItems.length || 60), 10);
    const start = Number.isNaN(startVal) ? 1 : Math.max(0, startVal);
    let end = Number.isNaN(endVal) ? start + 19 : Math.max(start, endVal);
    if (end - start + 1 > 512) end = start + 511;

    // Si el rango coincide con el bombo actual, conservar nombres y colores exactos del bombo
    if (
      state.poolMode === 'list' &&
      poolItems.length > 0 &&
      start === 1 &&
      end === poolItems.length
    ) {
      return poolItems.map((it) => ({
        number: it.number,
        name: it.name || '',
        colorIdx: it.colorIdx
      }));
    }

    const excluded = state.poolMode === 'range' ? parseExcludedSet(state.excludedText) : new Set();
    const list = [];
    for (let n = start; n <= end; n++) {
      if (excluded.has(n)) continue;
      const match = poolItems.find((p) => p.number === String(n));
      list.push({
        number: String(n),
        name: match ? match.name : '',
        colorIdx: match ? match.colorIdx : Math.abs(n - start) % BALL_THEMES.length
      });
    }
    return list;
  }

  let cachedBlurredLogoUrl = null;
  function prepareBlurredClubLogo() {
    if (cachedBlurredLogoUrl) return Promise.resolve(cachedBlurredLogoUrl);
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        try {
          const size = 220;
          const off = document.createElement('canvas');
          off.width = size;
          off.height = size;
          const octx = off.getContext('2d');
          octx.filter = 'blur(3.2px) saturate(1.1)';
          octx.drawImage(img, 14, 14, size - 28, size - 28);
          cachedBlurredLogoUrl = off.toDataURL('image/png');
          resolve(cachedBlurredLogoUrl);
        } catch (_) {
          resolve('assets/logo-capi-club.jpg');
        }
      };
      img.onerror = () => resolve('assets/logo-capi-club.jpg');
      img.src = 'assets/logo-capi-club.jpg';
    });
  }

  function buildA4SheetHtml(chunk, footerText, bgLogoSrc) {
    const cardsHtml = [];
    for (let i = 0; i < 20; i++) {
      const t = chunk[i];
      if (!t) {
        cardsHtml.push('<div class="ticket-card" style="opacity:0; border-color:transparent; background:transparent;"></div>');
        continue;
      }
      const theme = BALL_THEMES[(t.colorIdx || 0) % BALL_THEMES.length];
      const digitsCls = String(t.number).length >= 3 ? ' digits-3' : '';
      const guestHtml = t.name ? `<div class="ticket-guest-name">${escapeHtml(t.name)}</div>` : '';
      cardsHtml.push(`
        <div class="ticket-card">
          <img src="${bgLogoSrc}" alt="" class="ticket-bg-logo">
          <div class="ticket-top-label">SORTEO CAPI CLUB</div>
          <div class="ticket-ball-wrap">
            <div class="ticket-ball ${theme.css}">
              <div class="ticket-ball-inner${digitsCls}">${escapeHtml(t.number)}</div>
            </div>
            ${guestHtml}
          </div>
          <div class="ticket-footer">${escapeHtml(footerText)}</div>
        </div>
      `);
    }
    return `<div class="a4-ticket-sheet">${cardsHtml.join('')}</div>`;
  }

  function renderPrintSheets() {
    if (!printPreviewArea || !printSheetRoot) return;
    const tickets = getTicketsListForPrint();
    const footerText = (printFooterInput && printFooterInput.value.trim()) || 'Navidad CAPICLUB 2026';
    const bgLogoSrc = cachedBlurredLogoUrl || 'assets/logo-capi-club.jpg';
    const perPage = 20;
    const totalPages = Math.max(1, Math.ceil(tickets.length / perPage));

    if (printSummaryText) {
      printSummaryText.textContent = `${tickets.length} resguardos · ${totalPages} ${totalPages === 1 ? 'folio A4' : 'folios A4'} (20 por hoja · rejilla 4×5 con guías de corte)`;
    }

    let previewHtml = '';
    let printHtml = '';
    for (let p = 0; p < totalPages; p++) {
      const chunk = tickets.slice(p * perPage, (p + 1) * perPage);
      const sheetMarkup = buildA4SheetHtml(chunk, footerText, bgLogoSrc);
      previewHtml += `<div class="preview-page-label">Folio ${p + 1} de ${totalPages} (${chunk.length} resguardos)</div>${sheetMarkup}`;
      printHtml += sheetMarkup;
    }

    printPreviewArea.innerHTML = previewHtml;
    printSheetRoot.innerHTML = printHtml;
  }

  function syncPrintRangeWithDrum() {
    if (!printRangeStart || !printRangeEnd) return;
    if (state.poolMode === 'list') {
      printRangeStart.value = '1';
      printRangeEnd.value = String(poolItems.length || 60);
    } else {
      printRangeStart.value = String(state.rangeMin ?? 1);
      printRangeEnd.value = String(state.rangeMax ?? state.dinnerGuests ?? 60);
    }
    renderPrintSheets();
  }

  async function openPrintTicketsModal() {
    if (phase === 'spinning' || phase === 'chute') return;
    await prepareBlurredClubLogo();
    syncPrintRangeWithDrum();
    openModal(printTicketsModal);
  }

  function triggerTicketsPrint() {
    renderPrintSheets();
    // Breve pausa para asegurar que el DOM y las imágenes están pintados antes de abrir impresión
    setTimeout(() => {
      window.print();
    }, 120);
  }

  // --- Exportar Acta Oficial del Sorteo ---
  function exportActaTxt() {
    const nowStr = new Date().toLocaleString('es-ES');
    const lines = [
      '====================================================',
      `ACTA OFICIAL DEL SORTEO — ${state.clubTitle.toUpperCase()}`,
      `Evento: ${state.clubSubtitle}`,
      `Fecha y hora: ${nowStr}`,
      `Total de bolas en bombo: ${poolItems.length}`,
      '====================================================',
      '',
      'PREMIOS Y GANADORES:',
      ''
    ];

    state.prizes.forEach((p, idx) => {
      const rank = `${idx + 1}.º Premio`;
      if (p.winner) {
        const who = p.winner.name ? ` — ${p.winner.name}` : '';
        lines.push(`${rank}: ${p.title}`);
        lines.push(`   -> Bola #${p.winner.number}${who}`);
      } else {
        lines.push(`${rank}: ${p.title}`);
        lines.push('   -> (Pendiente de sortear)');
      }
      lines.push('');
    });

    const absents = state.history.filter((h) => h.status === 'absent');
    if (absents.length > 0) {
      lines.push('BOLAS EXTRAÍDAS CON GANADOR AUSENTE (DESCARTADAS):');
      absents.forEach((a) => {
        lines.push(`- Bola #${a.number}${a.name ? ' (' + a.name + ')' : ''} [${a.timestamp}]`);
      });
      lines.push('');
    }

    lines.push('Generado con Bombo Digital Capi Club · javiergalilea.es/pr_sorteo/');

    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `acta_sorteo_capi_club_${new Date().toISOString().slice(0, 10)}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('Acta oficial descargada (.txt)');
  }

  // ================================================================
  // MODO PROYECTOR Y PANTALLA COMPLETA
  // ================================================================
  function toggleProjectorMode() {
    document.body.classList.toggle('projector-mode');
    setTimeout(resizeDrumCanvas, 380);
  }

  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  }

  // ================================================================
  // EVENTOS DE INTERFAZ Y ATAJOS DE TECLADO / MANDO DE PRESENTACIÓN
  // ================================================================
  function bindEvents() {
    spinDrawBtn.addEventListener('click', startDrawSequence);
    confirmWinnerBtn.addEventListener('click', confirmWinnerAndContinue);
    absentRedrawBtn.addEventListener('click', handleAbsentAndRedraw);

    // Barra superior
    document.getElementById('openConfigBtn').addEventListener('click', () => openConfigModal());
    const openPrintTicketsBtn = document.getElementById('openPrintTicketsBtn');
    if (openPrintTicketsBtn) openPrintTicketsBtn.addEventListener('click', openPrintTicketsModal);
    document.getElementById('openBoardBtn').addEventListener('click', openBoardModal);
    document.getElementById('openBoardLink').addEventListener('click', openBoardModal);
    document.getElementById('openPodiumBtn').addEventListener('click', openPodiumModal);
    document.getElementById('projectorModeBtn').addEventListener('click', toggleProjectorMode);
    document.getElementById('fullscreenBtn').addEventListener('click', toggleFullscreen);

    // Controles del modal de impresión de resguardos (20 por hoja A4)
    const openPrintFromConfigBtn = document.getElementById('openPrintFromConfigBtn');
    if (openPrintFromConfigBtn) {
      openPrintFromConfigBtn.addEventListener('click', () => {
        closeModal(configModal);
        openPrintTicketsModal();
      });
    }
    const syncPrintWithDrumBtn = document.getElementById('syncPrintWithDrumBtn');
    if (syncPrintWithDrumBtn) {
      syncPrintWithDrumBtn.addEventListener('click', syncPrintRangeWithDrum);
    }
    const triggerPrintBtn = document.getElementById('triggerPrintBtn');
    if (triggerPrintBtn) {
      triggerPrintBtn.addEventListener('click', triggerTicketsPrint);
    }
    [printFooterInput, printRangeStart, printRangeEnd].filter(Boolean).forEach((el) => {
      el.addEventListener('input', renderPrintSheets);
    });

    if (stageAttendeesWidget) {
      stageAttendeesWidget.addEventListener('click', () => openConfigModal('tabPool'));
    }
    if (topAttendeesPill) {
      topAttendeesPill.addEventListener('click', () => openConfigModal('tabPool'));
    }

    // Botones flotantes en Modo Proyector
    const projMouseBtn = document.getElementById('projMouseBtn');
    if (projMouseBtn) projMouseBtn.addEventListener('click', () => toggleWirelessMouseMode(true));
    document.getElementById('exitProjectorBtn').addEventListener('click', toggleProjectorMode);
    document.getElementById('projConfigBtn').addEventListener('click', () => openConfigModal());
    document.getElementById('projPodiumBtn').addEventListener('click', openPodiumModal);
    document.getElementById('projFullscreenBtn').addEventListener('click', toggleFullscreen);

    // Toggle Modo Ratón Inalámbrico (Comensales)
    if (mouseModeBtn) {
      mouseModeBtn.addEventListener('click', () => toggleWirelessMouseMode(true));
    }

    // Hacer clic directamente sobre el bombo también gira y saca bola
    drumCanvas.addEventListener('click', () => {
      if (phase === 'idle' && !isAnyModalOpen()) {
        startDrawSequence();
      }
    });

    // Disparo global con ratón inalámbrico (izquierdo, derecho o rueda) para hacer participar a los comensales
    window.addEventListener('contextmenu', (e) => {
      if (state.mouseModeEnabled && !isAnyModalOpen()) {
        e.preventDefault();
      }
    });

    window.addEventListener('mousedown', (e) => {
      if (!state.mouseModeEnabled) return;
      if (isAnyModalOpen()) return;
      if (e.button !== 0 && e.button !== 1 && e.button !== 2) return;

      if (phase === 'revealed') {
        if (e.button === 0 && e.target.closest('#confirmWinnerBtn, #absentRedrawBtn')) {
          return;
        }
        // Protección de 2 segundos para evitar que un doble clic nervioso cierre al ganador
        if (performance.now() - revealOpenedAt > 2000) {
          e.preventDefault();
          confirmWinnerAndContinue();
        }
        return;
      }

      if (phase !== 'idle') return;

      if (e.button === 0) {
        if (e.target.closest('button, a, input, textarea, select, label, .prize-card, .lab-topbar, .projector-floating-tools, #stageAttendeesWidget, #drumCanvas, #pwaUpdateBanner')) {
          return;
        }
      }

      e.preventDefault();
      startDrawSequence();
    });

    muteBtn.addEventListener('click', () => {
      state.soundEnabled = !state.soundEnabled;
      saveState();
      updateSoundUI();
      showToast(state.soundEnabled ? 'Sonido activado' : 'Sonido silenciado', 1500);
    });

    document.getElementById('quickResetBtn').addEventListener('click', () => {
      if (state.history.length === 0) {
        showToast('El bombo ya está completo');
        return;
      }
      if (confirm('¿Reiniciar el sorteo? Se devolverán todas las bolas al bombo manteniendo los premios configurados.')) {
        resetDrawKeepConfig();
      }
    });

    // Controles de comensales / asistentes a la cena
    if (inputDinnerGuests) {
      inputDinnerGuests.addEventListener('input', () => {
        setDinnerGuestsValue(inputDinnerGuests.value);
      });
      inputDinnerGuests.addEventListener('change', () => {
        setDinnerGuestsValue(inputDinnerGuests.value);
      });
    }

    if (btnGuestsMinus5) {
      btnGuestsMinus5.addEventListener('click', () => {
        const cur = parseInt(inputDinnerGuests.value, 10) || 60;
        setDinnerGuestsValue(cur - 5);
      });
    }
    if (btnGuestsMinus1) {
      btnGuestsMinus1.addEventListener('click', () => {
        const cur = parseInt(inputDinnerGuests.value, 10) || 60;
        setDinnerGuestsValue(cur - 1);
      });
    }
    if (btnGuestsPlus1) {
      btnGuestsPlus1.addEventListener('click', () => {
        const cur = parseInt(inputDinnerGuests.value, 10) || 60;
        setDinnerGuestsValue(cur + 1);
      });
    }
    if (btnGuestsPlus5) {
      btnGuestsPlus5.addEventListener('click', () => {
        const cur = parseInt(inputDinnerGuests.value, 10) || 60;
        setDinnerGuestsValue(cur + 5);
      });
    }

    document.querySelectorAll('.dinner-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        setDinnerGuestsValue(chip.dataset.guests);
      });
    });

    // Selector rápido de velocidad
    document.querySelectorAll('.speed-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.spinDurationMs = Number(btn.dataset.duration);
        saveState();
        renderAllUI();
      });
    });

    // Cerrar modales
    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = document.getElementById(btn.dataset.closeModal);
        if (target) closeModal(target);
      });
    });

    [configModal, boardModal, podiumModal, printTicketsModal, installModal].filter(Boolean).forEach((modal) => {
      modal.addEventListener('click', (e) => {
        if (e.target === modal) closeModal(modal);
      });
    });

    // Tabs de configuración
    document.querySelectorAll('.config-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        document.querySelectorAll('.config-tab').forEach((t) => t.classList.remove('active'));
        document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
        tab.classList.add('active');
        const panel = document.getElementById(tab.dataset.tab);
        if (panel) panel.classList.add('active');
      });
    });

    // Controles dentro de configuración
    document.querySelectorAll('[data-order]').forEach((btn) => {
      btn.addEventListener('click', () => {
        draftOrder = btn.dataset.order;
        syncOrderButtons();
      });
    });

    document.querySelectorAll('[data-pool-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        draftPoolMode = btn.dataset.poolMode;
        syncPoolModeButtons();
        updatePoolPreview();
      });
    });

    const addNavajitaBtn = document.getElementById('addNavajitaBtn');
    if (addNavajitaBtn) {
      addNavajitaBtn.addEventListener('click', () => {
        const navCount = draftPrizes.filter((p) => /keyunity|navajita/i.test(p.title)).length + 1;
        draftPrizes.push({
          id: `p_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          title: `KeyUnity KK06 Mini EDC (#${navCount})`,
          desc: 'Navaja pequeña plegable de titanio con orificio para llavero náutico',
          image: 'assets/premio-navaja-keyunity.jpg',
          winner: null
        });
        renderPrizesEditor();
      });
    }

    document.getElementById('addPrizeBtn').addEventListener('click', () => {
      draftPrizes.push({
        id: `p_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title: `Premio Especial ${draftPrizes.length + 1}`,
        desc: '',
        image: null,
        winner: null
      });
      renderPrizesEditor();
    });

    document.querySelectorAll('.preset-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        inputRangeMin.value = chip.dataset.min;
        inputRangeMax.value = chip.dataset.max;
        updatePoolPreview();
      });
    });

    [inputRangeMin, inputRangeMax, inputExcluded, inputParticipants].forEach((el) => {
      el.addEventListener('input', updatePoolPreview);
    });

    document.getElementById('importListFile').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        inputParticipants.value = String(reader.result || '');
        updatePoolPreview();
      };
      reader.readAsText(file);
      e.target.value = '';
    });

    document.getElementById('saveConfigBtn').addEventListener('click', saveConfigFromModal);
    document.getElementById('exportActaBtn').addEventListener('click', exportActaTxt);
    document.getElementById('podiumExportBtn').addEventListener('click', exportActaTxt);

    document.getElementById('resetDrawFromConfigBtn').addEventListener('click', () => {
      if (confirm('¿Devolver todas las bolas al bombo y limpiar los ganadores actuales?')) {
        resetDrawKeepConfig();
        closeModal(configModal);
      }
    });

    document.getElementById('factoryResetBtn').addEventListener('click', () => {
      if (confirm('¿Restaurar los 6 premios oficiales ordenados de menor a mayor valor (3 navajitas → navaja Davis → anemómetro → Leatherman) con sus fotos y 60 asistentes?')) {
        state = createDefaultState();
        saveState();
        syncWasmDrum();
        activePrizeIndex = pickNextPendingPrizeIndex();
        renderAllUI();
        closeModal(configModal);
        showToast('Premios oficiales de Cena de Navidad restaurados');
      }
    });

    // Atajos de teclado y mando de presentaciones (Presenter Clicker)
    window.addEventListener('keydown', (e) => {
      const tag = (e.target && e.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
        if (e.key === 'Escape') closeAllModals();
        return;
      }

      if (e.key === 'Escape') {
        if (isAnyModalOpen()) {
          closeAllModals();
        } else if (document.body.classList.contains('projector-mode')) {
          toggleProjectorMode();
        }
        return;
      }

      if (isAnyModalOpen()) return;

      // Mando de presentaciones / Espacio / Enter / AvPág / Flecha derecha
      if (e.code === 'Space' || e.key === 'Enter' || e.key === 'PageDown' || e.key === 'ArrowRight') {
        e.preventDefault();
        if (phase === 'idle') {
          startDrawSequence();
        } else if (phase === 'revealed' && performance.now() - revealOpenedAt > 750) {
          confirmWinnerAndContinue();
        }
        return;
      }

      const key = e.key.toLowerCase();
      if (key === 'r' && phase === 'revealed' && performance.now() - revealOpenedAt > 500) {
        e.preventDefault();
        handleAbsentAndRedraw();
      } else if (key === 'w') {
        e.preventDefault();
        toggleWirelessMouseMode(true);
      } else if (key === 'p') {
        e.preventDefault();
        toggleProjectorMode();
      } else if (key === 'f') {
        e.preventDefault();
        toggleFullscreen();
      } else if (key === 'm') {
        e.preventDefault();
        state.soundEnabled = !state.soundEnabled;
        saveState();
        updateSoundUI();
      } else if (key === 'c' && phase === 'idle') {
        e.preventDefault();
        openConfigModal();
      } else if (key === 'b' && phase === 'idle') {
        e.preventDefault();
        openBoardModal();
      } else if (key === 'h' && phase === 'idle') {
        e.preventDefault();
        openPodiumModal();
      }
    });

    window.addEventListener('resize', resizeDrumCanvas);
    document.addEventListener('fullscreenchange', () => setTimeout(resizeDrumCanvas, 120));
  }

  // ================================================================
  // INSTALACIÓN PWA + DETECCIÓN AUTOMÁTICA DE NUEVAS VERSIONES
  // ================================================================
  function initPwaInstall() {
    if (appVersionLabel) appVersionLabel.textContent = APP_VERSION;

    let swRegistration = null;
    let waitingWorker = null;
    let isRefreshing = false;

    function showUpdateBanner(worker) {
      waitingWorker = worker;
      if (pwaUpdateBanner) {
        pwaUpdateBanner.classList.add('visible');
      }
    }

    if (pwaUpdateNowBtn) {
      pwaUpdateNowBtn.addEventListener('click', () => {
        if (waitingWorker) {
          pwaUpdateNowBtn.disabled = true;
          pwaUpdateNowBtn.textContent = 'Actualizando...';
          waitingWorker.postMessage({ type: 'SKIP_WAITING' });
        } else {
          window.location.reload();
        }
      });
    }

    if (pwaUpdateDismissBtn && pwaUpdateBanner) {
      pwaUpdateDismissBtn.addEventListener('click', () => {
        pwaUpdateBanner.classList.remove('visible');
      });
    }

    if (checkUpdateBtn) {
      checkUpdateBtn.addEventListener('click', async () => {
        if (!swRegistration) {
          showToast(`Versión actual: ${APP_VERSION}`);
          return;
        }
        try {
          await swRegistration.update();
          if (swRegistration.waiting) {
            closeModal(configModal);
            showUpdateBanner(swRegistration.waiting);
          } else if (swRegistration.installing) {
            showToast('Descargando nueva versión...');
          } else {
            showToast(`Ya tienes la última versión instalada (${APP_VERSION})`);
          }
        } catch (_) {
          showToast('Sin conexión para comprobar actualizaciones');
        }
      });
    }

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (isRefreshing) return;
        isRefreshing = true;
        window.location.reload();
      });

      navigator.serviceWorker
        .register('./sw.js', { updateViaCache: 'none' })
        .then((reg) => {
          swRegistration = reg;

          // Si ya hay una versión nueva esperando a activarse
          if (reg.waiting && navigator.serviceWorker.controller) {
            showUpdateBanner(reg.waiting);
          }

          // Escuchar futuras actualizaciones descargadas en segundo plano
          reg.addEventListener('updatefound', () => {
            const newWorker = reg.installing;
            if (!newWorker) return;
            newWorker.addEventListener('statechange', () => {
              if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                showUpdateBanner(newWorker);
              }
            });
          });

          // Comprobar actualizaciones al volver a la pestaña/app y cada 30 min
          document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') {
              reg.update().catch(() => {});
            }
          });
          setInterval(() => {
            reg.update().catch(() => {});
          }, 30 * 60 * 1000);
        })
        .catch((err) => {
          console.warn('Service Worker no registrado:', err);
        });
    }

    const installAppBtn = document.getElementById('installAppBtn');
    const installModalBody = document.getElementById('installModalBody');
    if (!installAppBtn || !installModal || !installModalBody) return;

    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator.standalone === true;

    if (isStandalone) {
      installAppBtn.style.display = 'none';
      return;
    }

    let deferredPrompt = null;
    const isIos =
      /iphone|ipad|ipod/i.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

    if (isIos) {
      installAppBtn.style.display = 'inline-flex';
    }

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredPrompt = e;
      installAppBtn.style.display = 'inline-flex';
    });

    window.addEventListener('appinstalled', () => {
      deferredPrompt = null;
      installAppBtn.style.display = 'none';
      closeModal(installModal);
      showToast('App instalada correctamente · Disponible sin conexión');
    });

    function openInstallGuide() {
      if (isIos) {
        installModalBody.innerHTML = `
          <div class="install-step">
            <span class="install-step-num">1</span>
            <div>Pulsa el botón <strong>Compartir</strong> (cuadrado con flecha hacia arriba) en la barra de Safari.</div>
          </div>
          <div class="install-step">
            <span class="install-step-num">2</span>
            <div>Desliza hacia abajo y selecciona <strong>«Añadir a pantalla de inicio»</strong>.</div>
          </div>
          <div class="install-step">
            <span class="install-step-num">3</span>
            <div>Abre <strong>Capi Club</strong> desde el nuevo icono: funcionará a pantalla completa y sin conexión a internet.</div>
          </div>
        `;
      } else {
        installModalBody.innerHTML = `
          <div class="install-step">
            <span class="install-step-num">1</span>
            <div>Abre el menú del navegador (<strong>⋮</strong> en Chrome/Edge o el icono de instalación en la barra de direcciones).</div>
          </div>
          <div class="install-step">
            <span class="install-step-num">2</span>
            <div>Pulsa en <strong>«Instalar Capi Club»</strong> o <strong>«Añadir a pantalla de inicio»</strong>.</div>
          </div>
          <div class="install-step">
            <span class="install-step-num">3</span>
            <div>Podrás abrir el bombo directamente desde el escritorio del portátil del proyector aunque no haya Wi-Fi en el club.</div>
          </div>
        `;
      }
      openModal(installModal);
    }

    installAppBtn.addEventListener('click', async () => {
      if (deferredPrompt) {
        deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice && choice.outcome === 'accepted') {
          installAppBtn.style.display = 'none';
        }
        deferredPrompt = null;
      } else {
        openInstallGuide();
      }
    });
  }

  // ================================================================
  // ARRANQUE DEL MOTOR RUST WASM
  // ================================================================
  async function init() {
    // Soporte de parámetros URL para lanzar desde PowerPoint (?proyector=1&raton=1)
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('proyector') === '1') {
        document.body.classList.add('projector-mode');
      }
      if (params.get('raton') === '1') {
        state.mouseModeEnabled = true;
      }
    } catch (_) {}

    bindEvents();
    initPwaInstall();
    resizeDrumCanvas();

    try {
      const resp = await fetch('engine.wasm');
      const bytes = await resp.arrayBuffer();
      if (wasmSizeLabel) {
        wasmSizeLabel.textContent = `${(bytes.byteLength / 1024).toFixed(1)} KB`;
      }
      const result = await WebAssembly.instantiate(bytes, {});
      wasm = result.instance.exports;
      wasmMemory = wasm.memory;
    } catch (err) {
      console.warn('No se pudo cargar engine.wasm, usando respaldo JS:', err);
      if (wasmSizeLabel) wasmSizeLabel.textContent = 'JS';
    }

    syncWasmDrum();
    activePrizeIndex = pickNextPendingPrizeIndex();
    renderAllUI();
    requestAnimationFrame(renderDrumLoop);
  }

  init();
})();
