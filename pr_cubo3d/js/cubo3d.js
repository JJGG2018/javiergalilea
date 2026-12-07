/**
 * Cubo Soma 3D — Controlador principal del juego (Rust WASM + WebGL2 + Bandeja + PWA)
 */
(function () {
  'use strict';

  const MAX_CELLS = 16;
  const META_STRIDE = 12;

  let wasm = null;
  let wasmMem = null;
  let wasmBytesLen = 0;
  let renderer = null;
  let snapshot = null;

  let startTimeMs = 0;
  let elapsedSec = 0;
  let timerRunning = false;
  let victoryShown = false;
  let sliceLayer = 3;

  // --- LECTURA DEL ESTADO DESDE MEMORIA LINEAL WASM ---
  function readSnapshot() {
    if (!wasm || !wasmMem) return null;
    const gs = new Int32Array(wasmMem.buffer, wasm.get_game_state_ptr(), 16);
    const meta = new Int32Array(wasmMem.buffer, wasm.get_piece_meta_ptr(), 32 * META_STRIDE);
    const cells = new Int32Array(wasmMem.buffer, wasm.get_piece_cells_ptr(), 32 * MAX_CELLS * 3);
    const sol = new Int32Array(wasmMem.buffer, wasm.get_sol_cells_ptr(), 32 * MAX_CELLS * 3);

    const sizeN = gs[0];
    const pieceCount = gs[1];
    const pieces = [];

    for (let i = 0; i < pieceCount; i++) {
      const mb = i * META_STRIDE;
      const count = meta[mb + 1];
      const pCells = [];
      const pSol = [];
      const cb = i * MAX_CELLS * 3;
      for (let c = 0; c < count; c++) {
        pCells.push([cells[cb + c * 3], cells[cb + c * 3 + 1], cells[cb + c * 3 + 2]]);
        pSol.push([sol[cb + c * 3], sol[cb + c * 3 + 1], sol[cb + c * 3 + 2]]);
      }
      pieces.push({
        index: i,
        state: meta[mb + 0], // 0=TRAY, 1=HOLDING, 2=PLACED
        count,
        pos: [meta[mb + 2], meta[mb + 3], meta[mb + 4]],
        colorId: meta[mb + 5],
        extractOrder: meta[mb + 6],
        extractDir: [meta[mb + 7], meta[mb + 8], meta[mb + 9]],
        insideTarget: meta[mb + 10] === 1,
        cells: pCells,
        sol: pSol
      });
    }

    return {
      sizeN,
      pieceCount,
      placedCount: gs[2],
      holdingIdx: gs[3],
      moves: gs[4],
      solved: gs[5] === 1,
      seed: gs[6],
      mode: gs[7],
      hintPieceIdx: gs[8],
      lastCollision: gs[9],
      collDir: [gs[10], gs[11], gs[12]],
      filledVoxels: gs[13],
      totalVoxels: gs[14],
      complexity: gs[15],
      pieces
    };
  }

  // --- TOAST DE FEEDBACK ---
  let toastTimer = null;
  function showToast(msg, variant = '') {
    const el = document.getElementById('statusToast');
    if (!el) return;
    el.textContent = msg;
    el.className = `status-toast${variant ? ' ' + variant : ''}`;
    if (toastTimer) clearTimeout(toastTimer);
    if (variant === 'knock') {
      toastTimer = setTimeout(() => {
        el.className = 'status-toast';
      }, 1500);
    }
  }

  // --- MINIATURA ISOMÉTRICA 3D PARA CADA PIEZA DE LA BANDEJA ---
  function shadeHex(hex, mult) {
    const v = parseInt(hex.slice(1), 16);
    const r = Math.min(255, Math.max(0, Math.round(((v >> 16) & 255) * mult)));
    const g = Math.min(255, Math.max(0, Math.round(((v >> 8) & 255) * mult)));
    const b = Math.min(255, Math.max(0, Math.round((v & 255) * mult)));
    return `rgb(${r},${g},${b})`;
  }

  function drawTrayPiecePreview(canvas, piece) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = 96, h = 76;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    const hex = window.CuboPaletteHex[piece.colorId % window.CuboPaletteHex.length];
    const colTop = shadeHex(hex, 1.18);
    const colLeft = shadeHex(hex, 0.88);
    const colRight = shadeHex(hex, 0.64);

    // Calcular proyección isométrica para auto-centrar y escalar
    const rawPts = [];
    for (const [x, y, z] of piece.cells) {
      for (const dx of [0, 1]) for (const dy of [0, 1]) for (const dz of [0, 1]) {
        const px = (x + dx - (z + dz)) * 0.866;
        const py = (x + dx + (z + dz)) * 0.5 - (y + dy);
        rawPts.push([px, py]);
      }
    }
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const [px, py] of rawPts) {
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
    }
    const spanX = Math.max(1, maxX - minX);
    const spanY = Math.max(1, maxY - minY);
    const s = Math.min((w - 14) / spanX, (h - 12) / spanY, 18);
    const ox = w * 0.5 - ((minX + maxX) * 0.5) * s;
    const oy = h * 0.5 - ((minY + maxY) * 0.5) * s;

    function iso(x, y, z) {
      return [ox + (x - z) * 0.866 * s, oy + ((x + z) * 0.5 - y) * s];
    }

    // Orden pintor (de atrás hacia adelante)
    const sorted = [...piece.cells].sort((a, b) => (a[0] + a[2] + a[1] * 0.6) - (b[0] + b[2] + b[1] * 0.6));

    ctx.lineJoin = 'round';
    ctx.lineWidth = 0.85;
    ctx.strokeStyle = 'rgba(7, 11, 20, 0.55)';

    for (const [x, y, z] of sorted) {
      const p010 = iso(x, y + 1, z);
      const p110 = iso(x + 1, y + 1, z);
      const p111 = iso(x + 1, y + 1, z + 1);
      const p011 = iso(x, y + 1, z + 1);
      const p001 = iso(x, y, z + 1);
      const p101 = iso(x + 1, y, z + 1);
      const p100 = iso(x + 1, y, z);

      // Cara superior (+Y)
      ctx.fillStyle = colTop;
      ctx.beginPath();
      ctx.moveTo(p010[0], p010[1]); ctx.lineTo(p110[0], p110[1]);
      ctx.lineTo(p111[0], p111[1]); ctx.lineTo(p011[0], p011[1]);
      ctx.closePath(); ctx.fill(); ctx.stroke();

      // Cara izquierda (+Z)
      ctx.fillStyle = colLeft;
      ctx.beginPath();
      ctx.moveTo(p001[0], p001[1]); ctx.lineTo(p011[0], p011[1]);
      ctx.lineTo(p111[0], p111[1]); ctx.lineTo(p101[0], p101[1]);
      ctx.closePath(); ctx.fill(); ctx.stroke();

      // Cara derecha (+X)
      ctx.fillStyle = colRight;
      ctx.beginPath();
      ctx.moveTo(p100[0], p100[1]); ctx.lineTo(p110[0], p110[1]);
      ctx.lineTo(p111[0], p111[1]); ctx.lineTo(p101[0], p101[1]);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
  }

  // --- ACTUALIZACIÓN DE LA INTERFAZ ---
  function syncUI() {
    snapshot = readSnapshot();
    if (!snapshot) return;

    document.getElementById('placedStat').textContent = `${snapshot.placedCount}/${snapshot.pieceCount}`;
    document.getElementById('movesStat').textContent = String(snapshot.moves);
    document.getElementById('voxelProgressText').textContent = `${snapshot.filledVoxels} / ${snapshot.totalVoxels} cubos`;
    document.getElementById('seedPillBtn').textContent = `#${snapshot.seed}`;

    const pct = snapshot.totalVoxels > 0 ? Math.round((snapshot.filledVoxels / snapshot.totalVoxels) * 100) : 0;
    document.getElementById('voxelProgressBar').style.width = `${pct}%`;

    // Estado del dock de controles
    const dock = document.getElementById('controlDock');
    const lockBtn = document.getElementById('lockPieceBtn');
    const holding = snapshot.holdingIdx >= 0 ? snapshot.pieces[snapshot.holdingIdx] : null;
    dock.classList.toggle('idle', !holding);
    dock.classList.toggle('active-hold', !!holding);

    if (holding && holding.insideTarget) {
      lockBtn.classList.add('ready-pulse');
      lockBtn.textContent = '✓ Encajar';
    } else {
      lockBtn.classList.remove('ready-pulse');
      lockBtn.textContent = '✓ Encajar';
    }

    // Reconstruir tarjetas de la bandeja lateral
    const grid = document.getElementById('trayGrid');
    grid.innerHTML = '';

    snapshot.pieces.forEach((p) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'tray-card';
      if (p.state === 1) card.classList.add('holding');
      if (p.state === 2) card.classList.add('placed');
      if (snapshot.hintPieceIdx === p.index) card.classList.add('hinted');

      const cvs = document.createElement('canvas');
      card.appendChild(cvs);

      const meta = document.createElement('div');
      meta.className = 'tray-card-meta';
      const stHtml = p.state === 2
        ? '<span class="tray-badge-ok">✓ Puesta</span>'
        : p.state === 1
          ? '<span class="tray-badge-hold">✋ En mano</span>'
          : `<span>#${p.index + 1}</span>`;
      meta.innerHTML = `${stHtml}<span>${p.count} cubos</span>`;
      card.appendChild(meta);

      card.addEventListener('click', () => {
        if (renderer.explosionActive) return;
        if (p.state === 1) {
          wasm.return_to_tray(p.index);
          window.CuboAudio.slide();
          showToast(`Pieza #${p.index + 1} devuelta a la bandeja.`);
        } else {
          wasm.spawn_from_tray(p.index);
          window.CuboAudio.pick();
          showToast(`Pieza #${p.index + 1} seleccionada · Rótala o deslízala dentro del marco.`);
        }
        syncUI();
      });

      grid.appendChild(card);
      drawTrayPiecePreview(cvs, p);
    });

    // Comprobar victoria
    if (snapshot.solved && !victoryShown) {
      victoryShown = true;
      timerRunning = false;
      window.CuboAudio.victory();
      showToast('🏆 ¡Cubo reconstruido al 100%! ¡Enhorabuena!', 'ready');
      openVictoryModal();
    }
  }

  // --- GENERACIÓN DE NUEVO PUZLE ---
  function startNewPuzzle(customSeed) {
    if (!wasm) return;
    const modeVal = document.getElementById('sizeModeSelect').value;
    const compVal = parseInt(document.getElementById('complexitySelect').value, 10) || 1;
    const seed = customSeed !== undefined ? (customSeed >>> 0) : ((Math.random() * 900000 + 100000) >>> 0);

    if (modeVal === 'soma') {
      wasm.init_classic_soma(seed);
    } else {
      const n = parseInt(modeVal, 10) || 3;
      wasm.init_procedural_cube(n, compVal, seed);
    }

    victoryShown = false;
    closeModal('victoryModal');
    snapshot = readSnapshot();

    // Configurar barra de corte por capas
    const slider = document.getElementById('sliceSlider');
    slider.max = String(snapshot.sizeN);
    slider.value = String(snapshot.sizeN);
    sliceLayer = snapshot.sizeN;
    document.getElementById('sliceValLabel').textContent = 'Todas';

    renderer.setCubeSize(snapshot.sizeN);
    syncUI();

    // Lanzar animación de explosión sólida en orden de extracción real
    window.CuboAudio.explode();
    showToast(`💥 Desmontando cubo ${snapshot.sizeN}×${snapshot.sizeN}×${snapshot.sizeN} en ${snapshot.pieceCount} piezas macizas...`);
    timerRunning = false;
    elapsedSec = 0;
    document.getElementById('timerStat').textContent = '00:00';

    renderer.startExplosion(() => {
      startTimeMs = performance.now();
      timerRunning = true;
      showToast(`🧩 ¡Tu turno! Elige una pieza de la bandeja para empezar a montar.`);
    });
  }

  // --- ACCIONES DE MOVIMIENTO Y ROTACIÓN CON COLISIÓN SÓLIDA ---
  function handleMoveAction(dirKey) {
    if (!wasm || !snapshot || renderer.explosionActive) return;
    const idx = snapshot.holdingIdx;
    if (idx < 0) {
      showToast('Primero selecciona una pieza de la bandeja lateral.');
      return;
    }

    const { forward, right } = renderer.getCameraHorizontalAxes();
    let res = 0;

    if (dirKey === 'drop') {
      const steps = wasm.try_slide_to_stop(idx, 0, -1, 0);
      syncUI();
      if (steps > 0) {
        if (snapshot.lastCollision === 1) {
          window.CuboAudio.knock();
          renderer.triggerKnock(0, -1, 0);
          showToast('🪵 ¡Tope macizo sobre otra pieza!', 'knock');
        } else {
          window.CuboAudio.slide();
        }
        if (snapshot.pieces[idx].insideTarget) {
          showToast('✅ ¡Encaja dentro del cubo! Pulsa Espacio o «✓ Encajar».', 'ready');
        }
      } else {
        window.CuboAudio.knock();
        renderer.triggerKnock(0, -1, 0);
        showToast('🪵 Ya está apoyada en un tope sólido.', 'knock');
      }
      return;
    }

    let dx = 0, dy = 0, dz = 0;
    if (dirKey === 'right')   { dx = right[0];   dz = right[2]; }
    if (dirKey === 'left')    { dx = -right[0];  dz = -right[2]; }
    if (dirKey === 'forward') { dx = forward[0]; dz = forward[2]; }
    if (dirKey === 'back')    { dx = -forward[0]; dz = -forward[2]; }
    if (dirKey === 'up')      { dy = 1; }
    if (dirKey === 'down')    { dy = -1; }

    res = wasm.try_move_piece(idx, dx, dy, dz);
    syncUI();

    if (res === 0) {
      window.CuboAudio.knock();
      renderer.triggerKnock(dx, dy, dz);
      showToast(
        snapshot.lastCollision === 1
          ? '🪵 ¡Bloqueada! Una pieza maciza no puede atravesar otra.'
          : 'Límite del área de trabajo alcanzado.',
        'knock'
      );
    } else {
      window.CuboAudio.slide();
      if (res === 2) {
        showToast('✅ ¡Dentro del cubo! Pulsa Espacio o «✓ Encajar».', 'ready');
      }
    }
  }

  function handleRotateAction(axisChar, dir = 1) {
    if (!wasm || !snapshot || renderer.explosionActive) return;
    const idx = snapshot.holdingIdx;
    if (idx < 0) {
      showToast('Selecciona primero una pieza de la bandeja para rotarla.');
      return;
    }
    const axis = axisChar === 'x' ? 0 : axisChar === 'y' ? 1 : 2;
    const ok = wasm.try_rotate_piece(idx, axis, dir);
    syncUI();
    if (ok) {
      window.CuboAudio.rotate();
      if (snapshot.pieces[idx].insideTarget) {
        showToast('✅ ¡Encaja dentro del cubo! Pulsa Espacio o «✓ Encajar».', 'ready');
      }
    } else {
      window.CuboAudio.knock();
      renderer.triggerKnock(snapshot.collDir[0], snapshot.collDir[1], snapshot.collDir[2]);
      showToast('🪵 ¡Giro bloqueado! Sube o aparta la pieza antes de rotarla.', 'knock');
    }
  }

  function handleLockAction() {
    if (!wasm || !snapshot || renderer.explosionActive) return;
    const idx = snapshot.holdingIdx;
    if (idx < 0) return;

    // Si está flotando por encima del cubo, intentar bajarla primero hasta tope
    if (!snapshot.pieces[idx].insideTarget) {
      const steps = wasm.try_slide_to_stop(idx, 0, -1, 0);
      syncUI();
      if (steps > 0 && !snapshot.pieces[idx].insideTarget) {
        window.CuboAudio.slide();
        showToast('Desliza la pieza dentro de la jaula dorada para poder encajarla.');
        return;
      }
    }

    const r = wasm.lock_holding_piece();
    syncUI();
    if (r === 1) {
      window.CuboAudio.lock();
      showToast(`✓ Pieza encajada (${snapshot.placedCount}/${snapshot.pieceCount}). Elige la siguiente.`, 'ready');
    } else if (r === 2) {
      // Victoria manejada en syncUI()
    } else {
      window.CuboAudio.knock();
      renderer.triggerKnock(0, -1, 0);
      showToast('La pieza debe quedar completamente dentro del marco dorado del cubo.', 'knock');
    }
  }

  // --- CÁMARA ORBITAL Y SELECCIÓN 3D CON RATÓN / TÁCTIL ---
  function setupCanvasInput() {
    const canvas = document.getElementById('cuboCanvas');
    let pointerDown = false;
    let moved = false;
    let lastX = 0, lastY = 0;
    let pinchDist = 0;

    canvas.addEventListener('pointerdown', (e) => {
      pointerDown = true;
      moved = false;
      lastX = e.clientX;
      lastY = e.clientY;
      canvas.setPointerCapture(e.pointerId);
    });

    canvas.addEventListener('pointermove', (e) => {
      if (!pointerDown) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      if (Math.hypot(dx, dy) > 3) moved = true;
      lastX = e.clientX;
      lastY = e.clientY;

      renderer.yaw -= dx * 0.0085;
      renderer.pitch = Math.max(0.08, Math.min(1.45, renderer.pitch + dy * 0.0075));
    });

    canvas.addEventListener('pointerup', (e) => {
      if (!pointerDown) return;
      pointerDown = false;
      if (!moved && !renderer.explosionActive && snapshot) {
        const hitIdx = renderer.pickPlacedPiece(e.clientX, e.clientY, snapshot);
        if (hitIdx >= 0) {
          wasm.spawn_from_tray(hitIdx);
          window.CuboAudio.pick();
          showToast(`Pieza #${hitIdx + 1} levantada · Deslízala, róta o devuélvela a la bandeja.`);
          syncUI();
        }
      }
    });

    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      renderer.distance = Math.max(4.5, Math.min(22, renderer.distance * (e.deltaY > 0 ? 1.08 : 0.92)));
    }, { passive: false });

    // Pinch zoom en móvil
    canvas.addEventListener('touchstart', (e) => {
      if (e.touches.length === 2) {
        pinchDist = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
      }
    }, { passive: true });

    canvas.addEventListener('touchmove', (e) => {
      if (e.touches.length === 2 && pinchDist > 0) {
        const d = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
        renderer.distance = Math.max(4.5, Math.min(22, renderer.distance * (pinchDist / d)));
        pinchDist = d;
      }
    }, { passive: true });
  }

  // --- TECLADO Y EVENTOS DE INTERFAZ ---
  function openModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.remove('hidden');
  }
  function closeModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.add('hidden');
  }

  function formatTimer(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function openVictoryModal() {
    if (!snapshot) return;
    document.getElementById('vicSize').textContent = snapshot.mode === 0
      ? 'Soma 3×3×3'
      : `${snapshot.sizeN}×${snapshot.sizeN}×${snapshot.sizeN}`;
    document.getElementById('vicTime').textContent = formatTimer(elapsedSec);
    document.getElementById('vicMoves').textContent = String(snapshot.moves);
    document.getElementById('vicSeed').textContent = `#${snapshot.seed}`;
    openModal('victoryModal');
  }

  function setupUIEvents() {
    const sizeSel = document.getElementById('sizeModeSelect');
    const compSel = document.getElementById('complexitySelect');

    sizeSel.addEventListener('change', () => {
      compSel.disabled = sizeSel.value === 'soma';
      startNewPuzzle();
    });
    compSel.addEventListener('change', () => startNewPuzzle());
    document.getElementById('newPuzzleBtn').addEventListener('click', () => startNewPuzzle());

    // Botones del dock 3D
    document.querySelectorAll('[data-move]').forEach(btn => {
      btn.addEventListener('click', () => handleMoveAction(btn.dataset.move));
    });
    document.querySelectorAll('[data-rot]').forEach(btn => {
      btn.addEventListener('click', () => handleRotateAction(btn.dataset.rot, 1));
    });

    document.getElementById('lockPieceBtn').addEventListener('click', handleLockAction);
    document.getElementById('returnTrayBtn').addEventListener('click', () => {
      if (!wasm || !snapshot || snapshot.holdingIdx < 0) return;
      wasm.return_to_tray(snapshot.holdingIdx);
      window.CuboAudio.slide();
      syncUI();
    });

    document.getElementById('clearAllBtn').addEventListener('click', () => {
      if (!wasm) return;
      wasm.reset_all_to_tray();
      window.CuboAudio.slide();
      victoryShown = false;
      syncUI();
      showToast('Todas las piezas han vuelto a la bandeja.');
    });

    document.getElementById('hintBtn').addEventListener('click', () => {
      if (!wasm || !snapshot) return;
      const h = wasm.request_hint();
      syncUI();
      if (h >= 0) {
        window.CuboAudio.pick();
        showToast(`💡 Pista: la pieza #${h + 1} encaja en la silueta luminosa (sin bloquear el resto).`);
      } else {
        showToast('💡 Retira alguna pieza que esté bloqueando la solución o sigue probando otro encaje.');
      }
    });

    document.getElementById('replayExplodeBtn').addEventListener('click', () => {
      if (!snapshot) return;
      window.CuboAudio.explode();
      renderer.startExplosion(() => {
        showToast('💥 Así se desmonta este cubo sin que se atraviese ninguna pieza.');
      });
    });

    document.getElementById('resetCameraBtn').addEventListener('click', () => {
      renderer.resetCamera();
    });

    // Corte por capas
    const sliceSlider = document.getElementById('sliceSlider');
    sliceSlider.addEventListener('input', () => {
      sliceLayer = parseInt(sliceSlider.value, 10) || snapshot.sizeN;
      document.getElementById('sliceValLabel').textContent =
        sliceLayer >= snapshot.sizeN ? 'Todas' : `≤ Capa ${sliceLayer}`;
    });

    // Semilla compartible
    document.getElementById('seedPillBtn').addEventListener('click', () => {
      if (!snapshot) return;
      const entered = window.prompt(
        `Semilla actual: ${snapshot.seed}\nIntroduce un número de semilla para cargar un cubo idéntico (o cancela):`,
        String(snapshot.seed)
      );
      if (entered !== null) {
        const parsed = parseInt(entered.replace(/[^0-9]/g, ''), 10);
        if (!isNaN(parsed) && parsed > 0) {
          startNewPuzzle(parsed);
        }
      }
    });

    // Sonido
    const muteBtn = document.getElementById('muteBtn');
    muteBtn.addEventListener('click', () => {
      const next = !window.CuboAudio.isMuted();
      window.CuboAudio.setMuted(next);
      muteBtn.textContent = next ? '🔇' : '🔊';
    });

    // Ayuda & Victoria modales
    document.getElementById('helpBtn').addEventListener('click', () => openModal('helpModal'));
    document.getElementById('closeHelpBtn').addEventListener('click', () => closeModal('helpModal'));
    document.getElementById('helpOkBtn').addEventListener('click', () => closeModal('helpModal'));
    document.getElementById('helpBackdrop').addEventListener('click', () => closeModal('helpModal'));

    document.getElementById('victoryInspectBtn').addEventListener('click', () => closeModal('victoryModal'));
    document.getElementById('victoryBackdrop').addEventListener('click', () => closeModal('victoryModal'));
    document.getElementById('victoryNextBtn').addEventListener('click', () => startNewPuzzle());

    // Pantalla completa
    const fsBtn = document.getElementById('fullscreenBtn');
    const fsEnter = document.getElementById('fsEnterIcon');
    const fsExit = document.getElementById('fsExitIcon');
    function syncFs() {
      const isFs = !!(document.fullscreenElement || document.webkitFullscreenElement);
      fsBtn.classList.toggle('active', isFs);
      fsEnter.style.display = isFs ? 'none' : '';
      fsExit.style.display = isFs ? '' : 'none';
    }
    fsBtn.addEventListener('click', () => {
      const cur = document.fullscreenElement || document.webkitFullscreenElement;
      if (cur) {
        (document.exitFullscreen || document.webkitExitFullscreen).call(document).catch(() => {});
      } else {
        (document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen).call(document.documentElement).catch(() => {});
      }
    });
    document.addEventListener('fullscreenchange', syncFs);
    document.addEventListener('webkitfullscreenchange', syncFs);

    // Atajos de teclado
    window.addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
      const k = e.key.toLowerCase();
      if (k === 'arrowleft' || k === 'a') { e.preventDefault(); handleMoveAction('left'); }
      else if (k === 'arrowright' || k === 'd') { e.preventDefault(); handleMoveAction('right'); }
      else if (k === 'arrowup' || k === 'w') { e.preventDefault(); handleMoveAction('forward'); }
      else if (k === 'arrowdown' || k === 's') { e.preventDefault(); handleMoveAction('back'); }
      else if (k === 'e' || k === 'pageup') { e.preventDefault(); handleMoveAction('up'); }
      else if (k === 'c' || k === 'pagedown') { e.preventDefault(); handleMoveAction('down'); }
      else if (k === 'f') { e.preventDefault(); handleMoveAction('drop'); }
      else if (k === 'q' || k === '1') { e.preventDefault(); handleRotateAction('x', 1); }
      else if (k === 'r' || k === '2') { e.preventDefault(); handleRotateAction('y', 1); }
      else if (k === 't' || k === '3') { e.preventDefault(); handleRotateAction('z', 1); }
      else if (k === ' ' || k === 'enter') { e.preventDefault(); handleLockAction(); }
      else if (k === 'escape' || k === 'backspace') {
        if (snapshot && snapshot.holdingIdx >= 0) {
          wasm.return_to_tray(snapshot.holdingIdx);
          window.CuboAudio.slide();
          syncUI();
        }
      } else if (k === 'h') {
        document.getElementById('hintBtn').click();
      }
    });
  }

  // --- PWA INSTALABLE OFFLINE ---
  function setupPwa() {
    const installBtn = document.getElementById('installAppBtn');
    const modalBody = document.getElementById('installModalBody');
    const cacheBadge = document.getElementById('pwaCacheStatus');

    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator.standalone === true;
    const isIos =
      /iphone|ipad|ipod/i.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

    if (isStandalone && installBtn) installBtn.style.display = 'none';

    let deferredPrompt = null;
    let swReady = false;

    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => {});
      navigator.serviceWorker.ready.then(() => {
        swReady = true;
        if (cacheBadge) cacheBadge.textContent = '✅ Caché offline lista · 100% jugable sin Internet';
      });
    }

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredPrompt = e;
      if (installBtn && !isStandalone) installBtn.style.display = 'inline-flex';
    });

    window.addEventListener('appinstalled', () => {
      deferredPrompt = null;
      if (installBtn) installBtn.style.display = 'none';
      closeModal('installModal');
    });

    if (installBtn) {
      installBtn.addEventListener('click', async () => {
        if (deferredPrompt) {
          deferredPrompt.prompt();
          const ch = await deferredPrompt.userChoice;
          if (ch && ch.outcome === 'accepted') installBtn.style.display = 'none';
          deferredPrompt = null;
        } else {
          modalBody.innerHTML = isIos
            ? `<div class="pwa-step"><span class="pwa-num">1</span><div>En <strong>Safari</strong>, pulsa <strong>Compartir</strong> (cuadrado con flecha).</div></div>
               <div class="pwa-step"><span class="pwa-num">2</span><div>Elige <strong>«Añadir a pantalla de inicio»</strong> y confirma.</div></div>`
            : `<div class="pwa-step"><span class="pwa-num">1</span><div>Pulsa el icono de <strong>Instalar</strong> en la barra de direcciones o abre el menú <strong>⋮ → Instalar aplicación</strong>.</div></div>
               <div class="pwa-step"><span class="pwa-num">2</span><div>Confirma para jugar sin conexión desde tu escritorio o móvil.</div></div>`;
          if (cacheBadge && swReady) cacheBadge.textContent = '✅ Caché offline lista · 100% jugable sin Internet';
          openModal('installModal');
        }
      });
    }

    document.getElementById('closeInstallBtn').addEventListener('click', () => closeModal('installModal'));
    document.getElementById('installOkBtn').addEventListener('click', () => closeModal('installModal'));
    document.getElementById('installBackdrop').addEventListener('click', () => closeModal('installModal'));
  }

  // --- BUCLE PRINCIPAL DE RENDERIZADO Y CRONÓMETRO ---
  function mainLoop(now) {
    if (timerRunning && !victoryShown) {
      const sec = Math.floor((now - startTimeMs) / 1000);
      if (sec !== elapsedSec) {
        elapsedSec = sec;
        document.getElementById('timerStat').textContent = formatTimer(elapsedSec);
      }
    }
    if (renderer) {
      renderer.render(snapshot, now, { sliceLayer });
    }
    requestAnimationFrame(mainLoop);
  }

  // --- CARGA DEL MOTOR RUST WASM ---
  async function init() {
    renderer = new window.CuboRenderer3D(document.getElementById('cuboCanvas'));
    setupCanvasInput();
    setupUIEvents();
    setupPwa();

    try {
      const resp = await fetch('engine.wasm');
      const bytes = await resp.arrayBuffer();
      wasmBytesLen = bytes.byteLength;
      const { instance } = await WebAssembly.instantiate(bytes);
      wasm = instance.exports;
      wasmMem = wasm.memory;

      document.getElementById('wasmBadge').textContent = `🦀 Rust WASM · ${(wasmBytesLen / 1024).toFixed(1)} KB`;
      startNewPuzzle();
    } catch (err) {
      console.error('Error cargando engine.wasm:', err);
      document.getElementById('wasmBadge').textContent = '❌ Error cargando WASM';
      showToast('Error cargando engine.wasm (usa un servidor HTTP local o HTTPS).', 'knock');
    }

    requestAnimationFrame(mainLoop);
  }

  init();
})();
