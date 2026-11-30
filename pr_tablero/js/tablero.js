/**
 * Tablero Multijugador Online · Motor de sala, turnos y tablero blanco/negro
 * Arquitectura Host Autoritativo sobre MQTT WSS + BroadcastChannel (TableroNet)
 */
(function () {
  'use strict';

  const STORAGE_KEY = 'jg_tablero_host_session_v1';
  const PLAYER_ID_KEY = 'jg_tablero_player_id_v1';

  const PLAYER_COLORS = [
    { hex: '#e11d48', name: 'Rojo Carmesí' },
    { hex: '#2563eb', name: 'Azul Cobalto' },
    { hex: '#10b981', name: 'Verde Esmeralda' },
    { hex: '#f59e0b', name: 'Ámbar Dorado' },
    { hex: '#f97316', name: 'Naranja Coral' },
    { hex: '#06b6d4', name: 'Cian Turquesa' },
    { hex: '#db2777', name: 'Rosa Fucsia' },
    { hex: '#84cc16', name: 'Lima Vivo' }
  ];

  const COL_LETTERS = 'ABCDEFGHIJKL';

  // --- Utilidades ---
  function getOrCreatePlayerId() {
    let id = sessionStorage.getItem(PLAYER_ID_KEY);
    if (!id) {
      id = 'p_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
      sessionStorage.setItem(PLAYER_ID_KEY, id);
    }
    return id;
  }

  function generateRoomCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = 'TB';
    for (let i = 0; i < 4; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    return code;
  }

  function cellCoord(row, col, size) {
    const letter = COL_LETTERS[col] || String(col + 1);
    const num = size - row;
    return `${letter}${num}`;
  }

  function sanitizeName(str, fallback) {
    const clean = String(str || '').trim().slice(0, 22);
    return clean || fallback;
  }

  function buildShareUrl(roomCode) {
    const url = new URL(window.location.href);
    url.search = '';
    url.hash = '';
    url.searchParams.set('sala', roomCode);
    return url.toString();
  }

  // --- Referencias DOM ---
  const el = {
    lobbyView: document.getElementById('lobbyView'),
    roomView: document.getElementById('roomView'),

    createRoomForm: document.getElementById('createRoomForm'),
    hostNameInput: document.getElementById('hostNameInput'),
    boardSizeSelect: document.getElementById('boardSizeSelect'),
    roomTitleInput: document.getElementById('roomTitleInput'),
    hostColorPicker: document.getElementById('hostColorPicker'),
    resumeRoomBtn: document.getElementById('resumeRoomBtn'),
    resumeCodeLabel: document.getElementById('resumeCodeLabel'),

    joinRoomForm: document.getElementById('joinRoomForm'),
    joinCodeInput: document.getElementById('joinCodeInput'),
    joinNameInput: document.getElementById('joinNameInput'),
    joinColorPicker: document.getElementById('joinColorPicker'),

    leaveRoomBtn: document.getElementById('leaveRoomBtn'),
    roomCodeDisplay: document.getElementById('roomCodeDisplay'),
    roomTitleDisplay: document.getElementById('roomTitleDisplay'),
    netStatusBadge: document.getElementById('netStatusBadge'),
    netStatusText: document.getElementById('netStatusText'),
    openQrBtn: document.getElementById('openQrBtn'),
    muteBtn: document.getElementById('muteBtn'),
    muteLabel: document.getElementById('muteLabel'),

    turnBanner: document.getElementById('turnBanner'),
    turnSwatch: document.getElementById('turnSwatch'),
    turnHeadline: document.getElementById('turnHeadline'),
    turnSub: document.getElementById('turnSub'),
    passTurnBtn: document.getElementById('passTurnBtn'),
    moveCounter: document.getElementById('moveCounter'),

    boardFrame: document.getElementById('boardFrame'),
    boardCoordsTop: document.getElementById('boardCoordsTop'),
    boardCoordsLeft: document.getElementById('boardCoordsLeft'),
    boardGrid: document.getElementById('boardGrid'),
    lastMoveText: document.getElementById('lastMoveText'),
    boardProgressText: document.getElementById('boardProgressText'),

    playersCountBadge: document.getElementById('playersCountBadge'),
    playersList: document.getElementById('playersList'),

    inviteUrlPreview: document.getElementById('inviteUrlPreview'),
    copyLinkBtn: document.getElementById('copyLinkBtn'),
    openNewTabBtn: document.getElementById('openNewTabBtn'),

    hostControlsPanel: document.getElementById('hostControlsPanel'),
    hostBoardSizeSelect: document.getElementById('hostBoardSizeSelect'),
    allowOverwriteToggle: document.getElementById('allowOverwriteToggle'),
    undoMoveBtn: document.getElementById('undoMoveBtn'),
    skipTurnHostBtn: document.getElementById('skipTurnHostBtn'),
    resetBoardBtn: document.getElementById('resetBoardBtn'),

    qrModal: document.getElementById('qrModal'),
    closeQrBtn: document.getElementById('closeQrBtn'),
    qrCanvas: document.getElementById('qrCanvas'),
    qrCodeBig: document.getElementById('qrCodeBig'),
    modalCopyLinkBtn: document.getElementById('modalCopyLinkBtn'),

    toastContainer: document.getElementById('toastContainer')
  };

  // --- Estado de la aplicación ---
  const myPlayerId = getOrCreatePlayerId();
  let selectedHostColor = PLAYER_COLORS[0].hex;
  let selectedJoinColor = PLAYER_COLORS[1].hex;

  let role = null; // 'host' | 'player'
  let net = null;
  let roomState = null;
  let hostHistory = [];
  let joinRetryTimer = null;
  let renderedBoardSize = 0;
  let lastNotifiedTurnKey = '';
  let lastAnimatedMoveCount = -1;

  // --- Toasts ---
  function showToast(message) {
    const node = document.createElement('div');
    node.className = 'toast';
    node.textContent = message;
    el.toastContainer.appendChild(node);
    setTimeout(() => {
      node.remove();
    }, 2800);
  }

  // --- Selector de colores en el Lobby ---
  function renderColorPicker(container, initialHex, onSelect) {
    container.innerHTML = '';
    PLAYER_COLORS.forEach((c) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'color-swatch' + (c.hex === initialHex ? ' active' : '');
      btn.style.setProperty('--sw', c.hex);
      btn.title = c.name;
      btn.setAttribute('aria-label', c.name);
      btn.addEventListener('click', () => {
        container.querySelectorAll('.color-swatch').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        onSelect(c.hex);
      });
      container.appendChild(btn);
    });
  }

  // --- Persistencia de sesión del Anfitrión ---
  function saveHostSession() {
    if (role !== 'host' || !roomState) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        roomState,
        hostHistory: hostHistory.slice(-40),
        savedAt: Date.now()
      }));
    } catch (_) {}
  }

  function loadSavedHostSession() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.roomState || !parsed.roomState.roomCode) return null;
      // Caduca tras 12 horas
      if (Date.now() - (parsed.savedAt || 0) > 12 * 3600 * 1000) return null;
      return parsed;
    } catch (_) {
      return null;
    }
  }

  function refreshResumeButton() {
    const saved = loadSavedHostSession();
    if (saved) {
      el.resumeCodeLabel.textContent = saved.roomState.roomCode;
      el.resumeRoomBtn.style.display = 'inline-flex';
    } else {
      el.resumeRoomBtn.style.display = 'none';
    }
  }

  // --- Gestión de vistas ---
  function showView(viewName) {
    el.lobbyView.classList.toggle('active', viewName === 'lobby');
    el.roomView.classList.toggle('active', viewName === 'room');
  }

  function updateNetStatus(status, label) {
    el.netStatusBadge.className = 'net-status ' + status;
    if (status === 'online') {
      el.netStatusText.textContent = 'En línea';
    } else if (status === 'local') {
      el.netStatusText.textContent = 'Local';
    } else if (status === 'reconnecting') {
      el.netStatusText.textContent = 'Reconectando...';
    } else {
      el.netStatusText.textContent = label || 'Conectando...';
    }
  }

  // --- Lógica de colores únicos (Host) ---
  function pickAvailableColor(preferredHex) {
    const used = new Set((roomState.players || []).map((p) => p.color.toLowerCase()));
    if (preferredHex && !used.has(preferredHex.toLowerCase())) {
      return preferredHex;
    }
    for (const c of PLAYER_COLORS) {
      if (!used.has(c.hex.toLowerCase())) {
        return c.hex;
      }
    }
    // Si hay más de 8 jugadores, genera un color HSL distinto
    const hue = ((roomState.players.length * 137) % 360);
    return `hsl(${hue}, 78%, 52%)`;
  }

  // --- Broadcast del estado autoritativo (Host) ---
  function broadcastState() {
    if (role !== 'host' || !roomState || !net) return;
    roomState.version = (roomState.version || 0) + 1;
    saveHostSession();
    net.send({ type: 'STATE_SYNC', state: roomState }, 'host');
  }

  // --- Acciones del juego (Host Autoritativo) ---
  function getActivePlayer(state) {
    if (!state || !state.players || state.players.length === 0) return null;
    const idx = ((state.turnIndex || 0) % state.players.length + state.players.length) % state.players.length;
    return state.players[idx];
  }

  function hostApplyMove(playerId, row, col) {
    if (role !== 'host' || !roomState) return;
    const active = getActivePlayer(roomState);
    if (!active || active.id !== playerId) return;

    const size = roomState.size;
    if (row < 0 || row >= size || col < 0 || col >= size) return;

    const idx = row * size + col;
    const prevOwner = roomState.cells[idx];
    if (prevOwner !== null && !roomState.allowOverwrite) return;

    hostHistory.push({
      idx,
      prevOwner,
      prevTurnIndex: roomState.turnIndex,
      prevLastMove: roomState.lastMove
    });
    if (hostHistory.length > 100) hostHistory.shift();

    roomState.cells[idx] = playerId;
    roomState.moveCount += 1;
    roomState.lastMove = {
      row,
      col,
      idx,
      playerId: active.id,
      playerName: active.name,
      color: active.color,
      coord: cellCoord(row, col, size)
    };
    roomState.turnIndex = (roomState.turnIndex + 1) % roomState.players.length;

    TableroAudio.playPlace(playerId === myPlayerId);
    renderAll();
    broadcastState();
  }

  function hostPassTurn(requesterId, forceByHost) {
    if (role !== 'host' || !roomState || roomState.players.length === 0) return;
    const active = getActivePlayer(roomState);
    if (!forceByHost && (!active || active.id !== requesterId)) return;

    roomState.turnIndex = (roomState.turnIndex + 1) % roomState.players.length;
    renderAll();
    broadcastState();
  }

  function hostUndoMove() {
    if (role !== 'host' || !roomState) return;
    if (hostHistory.length === 0) {
      showToast('No hay jugadas para deshacer');
      return;
    }
    const prev = hostHistory.pop();
    roomState.cells[prev.idx] = prev.prevOwner;
    roomState.turnIndex = prev.prevTurnIndex % Math.max(1, roomState.players.length);
    roomState.lastMove = prev.prevLastMove;
    roomState.moveCount = Math.max(0, roomState.moveCount - 1);
    renderAll();
    broadcastState();
    showToast('Última jugada deshecha');
  }

  function hostResetBoard(newSize) {
    if (role !== 'host' || !roomState) return;
    const size = newSize || roomState.size;
    roomState.size = size;
    roomState.cells = new Array(size * size).fill(null);
    roomState.moveCount = 0;
    roomState.lastMove = null;
    roomState.turnIndex = 0;
    hostHistory = [];
    renderAll();
    broadcastState();
    showToast(newSize ? `Tablero cambiado a ${size}×${size}` : 'Tablero limpiado');
  }

  function hostRemovePlayer(targetId, isKick) {
    if (role !== 'host' || !roomState) return;
    if (targetId === roomState.hostId) return;
    const idx = roomState.players.findIndex((p) => p.id === targetId);
    if (idx === -1) return;

    const removed = roomState.players[idx];
    roomState.players.splice(idx, 1);

    if (roomState.players.length > 0) {
      if (idx < roomState.turnIndex) {
        roomState.turnIndex -= 1;
      }
      roomState.turnIndex = roomState.turnIndex % roomState.players.length;
    } else {
      roomState.turnIndex = 0;
    }

    if (isKick && net) {
      net.send({ type: 'KICK', targetId }, 'host');
    }
    showToast(`${removed.name} salió de la sala`);
    renderAll();
    broadcastState();
  }

  // --- Recepción de mensajes de red ---
  function handleIncomingMessage(msg) {
    if (!msg || !msg.type) return;

    if (role === 'host') {
      if (msg.type === 'JOIN_REQ') {
        const pid = msg.playerId;
        if (!pid) return;
        const existing = roomState.players.find((p) => p.id === pid);
        if (existing) {
          existing.name = sanitizeName(msg.name, existing.name);
        } else {
          const assignedColor = pickAvailableColor(msg.color);
          const newPlayer = {
            id: pid,
            name: sanitizeName(msg.name, `Jugador ${roomState.players.length + 1}`),
            color: assignedColor,
            isHost: false
          };
          roomState.players.push(newPlayer);
          TableroAudio.playJoin();
          showToast(`${newPlayer.name} se ha unido`);
        }
        renderAll();
        broadcastState();
      } else if (msg.type === 'SYNC_REQ') {
        broadcastState();
      } else if (msg.type === 'MOVE_REQ') {
        hostApplyMove(msg.playerId, msg.row, msg.col);
      } else if (msg.type === 'PASS_REQ') {
        hostPassTurn(msg.playerId, false);
      } else if (msg.type === 'LEAVE_NOTICE') {
        hostRemovePlayer(msg.playerId, false);
      }
    } else if (role === 'player') {
      if (msg.type === 'STATE_SYNC' && msg.state) {
        const prevMoveCount = roomState ? roomState.moveCount : -1;
        const prevPlayersCount = roomState ? roomState.players.length : 0;
        roomState = msg.state;

        // Detener reintentos de JOIN si ya estamos registrados en la sala
        const amInRoom = roomState.players.some((p) => p.id === myPlayerId);
        if (amInRoom && joinRetryTimer) {
          clearInterval(joinRetryTimer);
          joinRetryTimer = null;
        }

        if (prevMoveCount >= 0 && roomState.moveCount > prevMoveCount) {
          const isOwn = roomState.lastMove && roomState.lastMove.playerId === myPlayerId;
          TableroAudio.playPlace(isOwn);
        } else if (prevPlayersCount > 0 && roomState.players.length > prevPlayersCount) {
          TableroAudio.playJoin();
        }

        renderAll();
      } else if (msg.type === 'KICK' && msg.targetId === myPlayerId) {
        showToast('El anfitrión te ha retirado de la sala');
        leaveRoom(false);
      }
    }
  }

  // --- Renderizado del tablero blanco y negro ---
  function buildBoardDom(size) {
    renderedBoardSize = size;
    el.boardFrame.style.setProperty('--board-size', String(size));

    // Coordenadas superiores (A, B, C...)
    el.boardCoordsTop.innerHTML = '';
    for (let c = 0; c < size; c++) {
      const span = document.createElement('span');
      span.className = 'coord-label';
      span.textContent = COL_LETTERS[c] || String(c + 1);
      el.boardCoordsTop.appendChild(span);
    }

    // Coordenadas izquierdas (size .. 1)
    el.boardCoordsLeft.innerHTML = '';
    for (let r = 0; r < size; r++) {
      const span = document.createElement('span');
      span.className = 'coord-label';
      span.textContent = String(size - r);
      el.boardCoordsLeft.appendChild(span);
    }

    // Celdas del tablero
    el.boardGrid.innerHTML = '';
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const cell = document.createElement('button');
        cell.type = 'button';
        cell.className = 'board-cell' + ((r + c) % 2 === 1 ? ' dark' : '');
        cell.dataset.row = String(r);
        cell.dataset.col = String(c);
        cell.setAttribute('aria-label', `Casilla ${cellCoord(r, c, size)}`);
        cell.addEventListener('click', () => onCellClick(r, c));
        el.boardGrid.appendChild(cell);
      }
    }
  }

  function onCellClick(row, col) {
    if (!roomState) return;
    const active = getActivePlayer(roomState);
    if (!active) return;

    if (active.id !== myPlayerId) {
      TableroAudio.playBlocked();
      showToast(`Es el turno de ${active.name}`);
      return;
    }

    const idx = row * roomState.size + col;
    if (roomState.cells[idx] !== null && !roomState.allowOverwrite) {
      TableroAudio.playBlocked();
      showToast('Esa casilla ya está pintada');
      return;
    }

    if (role === 'host') {
      hostApplyMove(myPlayerId, row, col);
    } else if (net) {
      net.send({ type: 'MOVE_REQ', playerId: myPlayerId, row, col }, 'client');
    }
  }

  function renderAll() {
    if (!roomState) return;

    const size = roomState.size;
    if (renderedBoardSize !== size) {
      buildBoardDom(size);
    }

    const me = roomState.players.find((p) => p.id === myPlayerId);
    const active = getActivePlayer(roomState);
    const isMyTurn = Boolean(active && active.id === myPlayerId);

    // Cabecera
    el.roomCodeDisplay.textContent = roomState.roomCode;
    el.roomTitleDisplay.textContent = roomState.roomTitle || 'Partida en Tablero';

    // Banner de turno
    if (active) {
      el.turnBanner.style.setProperty('--turn-color', active.color);
      el.turnBanner.classList.toggle('my-turn', isMyTurn);
      if (isMyTurn) {
        el.turnHeadline.textContent = 'Es tu turno';
        el.turnSub.textContent = roomState.allowOverwrite
          ? 'Clica cualquier casilla del tablero para pintarla de tu color.'
          : 'Clica una casilla libre (blanca o negra) para pintarla de tu color.';
      } else {
        el.turnHeadline.textContent = `Turno de ${active.name}`;
        el.turnSub.textContent = 'Esperando a que elija una casilla...';
      }

      // Aviso sonoro suave cuando pasa a ser tu turno (solo si hay más de 1 jugador)
      const turnKey = `${roomState.moveCount}_${active.id}`;
      if (isMyTurn && roomState.players.length > 1 && turnKey !== lastNotifiedTurnKey) {
        lastNotifiedTurnKey = turnKey;
        TableroAudio.playYourTurn();
      }
    } else {
      el.turnBanner.classList.remove('my-turn');
      el.turnHeadline.textContent = 'Conectando con la sala...';
      el.turnSub.textContent = 'Esperando sincronización del anfitrión.';
    }

    el.passTurnBtn.style.display = (isMyTurn && roomState.players.length > 1) ? 'inline-flex' : 'none';
    el.moveCounter.textContent = roomState.moveCount === 1 ? '1 jugada' : `${roomState.moveCount} jugadas`;

    // Mapa de colores y conteo de casillas por jugador
    const colorByPlayer = new Map();
    const scoreByPlayer = new Map();
    roomState.players.forEach((p) => {
      colorByPlayer.set(p.id, p.color);
      scoreByPlayer.set(p.id, 0);
    });

    let paintedTotal = 0;
    for (let i = 0; i < roomState.cells.length; i++) {
      const ownerId = roomState.cells[i];
      if (ownerId !== null) {
        paintedTotal += 1;
        if (scoreByPlayer.has(ownerId)) {
          scoreByPlayer.set(ownerId, scoreByPlayer.get(ownerId) + 1);
        }
      }
    }

    // Actualizar tablero
    el.boardGrid.classList.toggle('can-play', isMyTurn);
    if (me) {
      el.boardGrid.style.setProperty('--my-color', me.color);
    }

    const shouldAnimateLast = roomState.moveCount > lastAnimatedMoveCount && roomState.lastMove;
    if (shouldAnimateLast) {
      lastAnimatedMoveCount = roomState.moveCount;
    }

    const cellNodes = el.boardGrid.children;
    for (let i = 0; i < cellNodes.length; i++) {
      const node = cellNodes[i];
      const ownerId = roomState.cells[i];
      const isLast = Boolean(roomState.lastMove && roomState.lastMove.idx === i && ownerId !== null);
      const canClickThis = isMyTurn && (ownerId === null || roomState.allowOverwrite);

      node.classList.toggle('clickable', canClickThis);
      node.classList.toggle('last-move', isLast);

      if (ownerId !== null) {
        const ownerColor = colorByPlayer.get(ownerId) ||
          (roomState.lastMove && roomState.lastMove.playerId === ownerId ? roomState.lastMove.color : '#64748b');
        node.classList.add('painted');
        node.style.setProperty('--cell-owner-color', ownerColor);
        if (shouldAnimateLast && isLast) {
          node.classList.remove('just-painted');
          void node.offsetWidth;
          node.classList.add('just-painted');
        }
      } else {
        node.classList.remove('painted', 'just-painted');
        node.style.removeProperty('--cell-owner-color');
      }
    }

    // Pie del tablero
    if (roomState.lastMove) {
      el.lastMoveText.textContent = `Última jugada: ${roomState.lastMove.playerName} en ${roomState.lastMove.coord}`;
    } else {
      el.lastMoveText.textContent = 'Última jugada: —';
    }
    el.boardProgressText.textContent = `${paintedTotal} / ${size * size} casillas`;

    // Lista de jugadores
    el.playersCountBadge.textContent = String(roomState.players.length);
    el.playersList.innerHTML = '';
    roomState.players.forEach((p) => {
      const li = document.createElement('li');
      const isTurn = active && active.id === p.id;
      li.className = 'player-item' + (isTurn ? ' active-turn' : '');
      li.style.setProperty('--p-color', p.color);

      const swatch = document.createElement('span');
      swatch.className = 'player-swatch';

      const info = document.createElement('div');
      info.className = 'player-info';

      const nameRow = document.createElement('div');
      nameRow.className = 'player-name-row';

      const nameSpan = document.createElement('span');
      nameSpan.className = 'player-name';
      nameSpan.textContent = p.name;
      nameRow.appendChild(nameSpan);

      if (p.id === myPlayerId) {
        const tag = document.createElement('span');
        tag.className = 'player-tag';
        tag.textContent = 'TÚ';
        nameRow.appendChild(tag);
      }
      if (p.isHost) {
        const tag = document.createElement('span');
        tag.className = 'player-tag';
        tag.textContent = 'HOST';
        nameRow.appendChild(tag);
      }

      const sub = document.createElement('span');
      sub.className = 'player-turn-sub';
      sub.textContent = isTurn ? 'Jugando ahora' : 'En espera';

      info.appendChild(nameRow);
      info.appendChild(sub);

      const score = document.createElement('span');
      score.className = 'player-score';
      score.textContent = String(scoreByPlayer.get(p.id) || 0);
      score.title = 'Casillas de este color';

      li.appendChild(swatch);
      li.appendChild(info);
      li.appendChild(score);

      if (role === 'host' && !p.isHost) {
        const kickBtn = document.createElement('button');
        kickBtn.type = 'button';
        kickBtn.className = 'kick-btn';
        kickBtn.title = `Retirar a ${p.name}`;
        kickBtn.innerHTML = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>';
        kickBtn.addEventListener('click', () => hostRemovePlayer(p.id, true));
        li.appendChild(kickBtn);
      }

      el.playersList.appendChild(li);
    });

    // Controles del anfitrión
    el.hostControlsPanel.style.display = role === 'host' ? 'flex' : 'none';
    if (role === 'host') {
      el.hostBoardSizeSelect.value = String(roomState.size);
      el.allowOverwriteToggle.checked = Boolean(roomState.allowOverwrite);
    }

    // URL de invitación
    const shareUrl = buildShareUrl(roomState.roomCode);
    el.inviteUrlPreview.textContent = shareUrl;
  }

  // --- Conexión y entrada a sala ---
  function startRoomConnection(roomCode, userRole, onOnlineExtra) {
    if (net) {
      net.close();
      net = null;
    }
    net = TableroNet.createRoomClient({
      roomCode,
      role: userRole,
      senderId: myPlayerId,
      onMessage: handleIncomingMessage,
      onStatus: (status, label) => {
        updateNetStatus(status, label);
        if (status === 'online' && onOnlineExtra) {
          onOnlineExtra();
        }
      }
    });
  }

  function createRoom(hostName, roomTitle, size, hostColor) {
    const roomCode = generateRoomCode();
    role = 'host';
    hostHistory = [];
    lastAnimatedMoveCount = -1;
    lastNotifiedTurnKey = '';

    roomState = {
      roomCode,
      roomTitle: String(roomTitle || '').trim() || 'Partida en Tablero',
      size,
      allowOverwrite: false,
      cells: new Array(size * size).fill(null),
      players: [
        {
          id: myPlayerId,
          name: sanitizeName(hostName, 'Jugador 1'),
          color: hostColor,
          isHost: true
        }
      ],
      turnIndex: 0,
      moveCount: 0,
      lastMove: null,
      hostId: myPlayerId,
      version: 1
    };

    showView('room');
    renderAll();
    saveHostSession();
    startRoomConnection(roomCode, 'host', () => {
      broadcastState();
    });
    showToast(`Sala ${roomCode} creada`);
  }

  function resumeSavedHostRoom() {
    const saved = loadSavedHostSession();
    if (!saved) return;
    role = 'host';
    roomState = saved.roomState;
    // Asegurar que el host mantiene su id de esta sesión
    const hostPlayer = roomState.players.find((p) => p.isHost);
    if (hostPlayer) {
      const oldHostId = hostPlayer.id;
      hostPlayer.id = myPlayerId;
      roomState.hostId = myPlayerId;
      roomState.cells = roomState.cells.map((c) => (c === oldHostId ? myPlayerId : c));
      if (roomState.lastMove && roomState.lastMove.playerId === oldHostId) {
        roomState.lastMove.playerId = myPlayerId;
      }
    }
    hostHistory = Array.isArray(saved.hostHistory) ? saved.hostHistory : [];
    lastAnimatedMoveCount = roomState.moveCount;
    lastNotifiedTurnKey = '';

    showView('room');
    renderAll();
    startRoomConnection(roomState.roomCode, 'host', () => {
      broadcastState();
    });
    showToast(`Sala ${roomState.roomCode} reanudada`);
  }

  function joinRoom(roomCode, playerName, preferredColor) {
    const cleanCode = String(roomCode || '').trim().toUpperCase();
    if (!cleanCode) return;

    role = 'player';
    lastAnimatedMoveCount = -1;
    lastNotifiedTurnKey = '';
    roomState = {
      roomCode: cleanCode,
      roomTitle: 'Conectando...',
      size: 8,
      allowOverwrite: false,
      cells: new Array(64).fill(null),
      players: [],
      turnIndex: 0,
      moveCount: 0,
      lastMove: null,
      hostId: null,
      version: 0
    };

    const sendJoin = () => {
      if (!net) return;
      net.send({
        type: 'JOIN_REQ',
        playerId: myPlayerId,
        name: sanitizeName(playerName, 'Jugador'),
        color: preferredColor
      }, 'client');
    };

    showView('room');
    renderAll();
    startRoomConnection(cleanCode, 'player', () => {
      sendJoin();
    });

    // Enviar enseguida (funciona al instante por BroadcastChannel en local) y reintentar hasta recibir STATE_SYNC
    sendJoin();
    if (joinRetryTimer) clearInterval(joinRetryTimer);
    let retries = 0;
    joinRetryTimer = setInterval(() => {
      retries += 1;
      if (retries > 12) {
        clearInterval(joinRetryTimer);
        joinRetryTimer = null;
        return;
      }
      sendJoin();
    }, 1500);
  }

  function leaveRoom(notifyHost) {
    if (joinRetryTimer) {
      clearInterval(joinRetryTimer);
      joinRetryTimer = null;
    }
    if (notifyHost && role === 'player' && net) {
      net.send({ type: 'LEAVE_NOTICE', playerId: myPlayerId }, 'client');
    }
    if (net) {
      net.close();
      net = null;
    }
    role = null;
    roomState = null;
    hostHistory = [];
    showView('lobby');
    refreshResumeButton();
  }

  // --- Modal QR y copiar enlace ---
  function openQrModal() {
    if (!roomState) return;
    const url = buildShareUrl(roomState.roomCode);
    el.qrCodeBig.textContent = roomState.roomCode;
    if (window.BingoQR && typeof window.BingoQR.renderToCanvas === 'function') {
      window.BingoQR.renderToCanvas(el.qrCanvas, url, { sizePx: 210, margin: 2 });
    }
    el.qrModal.classList.add('open');
  }

  function closeQrModal() {
    el.qrModal.classList.remove('open');
  }

  async function copyShareLink() {
    if (!roomState) return;
    const url = buildShareUrl(roomState.roomCode);
    try {
      await navigator.clipboard.writeText(url);
      showToast('Enlace de invitación copiado');
    } catch (_) {
      showToast(`Código de sala: ${roomState.roomCode}`);
    }
  }

  // --- Eventos UI ---
  el.createRoomForm.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const hostName = el.hostNameInput.value;
    const roomTitle = el.roomTitleInput.value;
    const size = parseInt(el.boardSizeSelect.value, 10) || 8;
    createRoom(hostName, roomTitle, size, selectedHostColor);
  });

  el.resumeRoomBtn.addEventListener('click', () => {
    resumeSavedHostRoom();
  });

  el.joinRoomForm.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const code = el.joinCodeInput.value.trim().toUpperCase();
    const name = el.joinNameInput.value;
    if (!code) return;
    joinRoom(code, name, selectedJoinColor);
  });

  el.leaveRoomBtn.addEventListener('click', () => {
    leaveRoom(true);
  });

  el.openQrBtn.addEventListener('click', openQrModal);
  el.closeQrBtn.addEventListener('click', closeQrModal);
  el.qrModal.addEventListener('click', (ev) => {
    if (ev.target === el.qrModal) closeQrModal();
  });

  el.copyLinkBtn.addEventListener('click', copyShareLink);
  el.modalCopyLinkBtn.addEventListener('click', copyShareLink);

  el.openNewTabBtn.addEventListener('click', () => {
    if (!roomState) return;
    window.open(buildShareUrl(roomState.roomCode), '_blank');
  });

  el.muteBtn.addEventListener('click', () => {
    const nextMuted = !TableroAudio.isMuted();
    TableroAudio.setMuted(nextMuted);
    el.muteLabel.textContent = nextMuted ? 'Sonido OFF' : 'Sonido ON';
  });

  el.passTurnBtn.addEventListener('click', () => {
    if (!roomState) return;
    if (role === 'host') {
      hostPassTurn(myPlayerId, false);
    } else if (net) {
      net.send({ type: 'PASS_REQ', playerId: myPlayerId }, 'client');
    }
  });

  el.hostBoardSizeSelect.addEventListener('change', () => {
    const newSize = parseInt(el.hostBoardSizeSelect.value, 10) || 8;
    hostResetBoard(newSize);
  });

  el.allowOverwriteToggle.addEventListener('change', () => {
    if (role !== 'host' || !roomState) return;
    roomState.allowOverwrite = el.allowOverwriteToggle.checked;
    renderAll();
    broadcastState();
  });

  el.undoMoveBtn.addEventListener('click', hostUndoMove);
  el.skipTurnHostBtn.addEventListener('click', () => hostPassTurn(myPlayerId, true));
  el.resetBoardBtn.addEventListener('click', () => hostResetBoard());

  window.addEventListener('beforeunload', () => {
    if (role === 'player' && net) {
      net.send({ type: 'LEAVE_NOTICE', playerId: myPlayerId }, 'client');
    }
  });

  // --- Inicialización ---
  renderColorPicker(el.hostColorPicker, selectedHostColor, (hex) => {
    selectedHostColor = hex;
  });
  renderColorPicker(el.joinColorPicker, selectedJoinColor, (hex) => {
    selectedJoinColor = hex;
  });
  refreshResumeButton();

  // Comprobar si viene ?sala=XXXX en la URL (desde QR o enlace compartido)
  const params = new URLSearchParams(window.location.search);
  const salaParam = params.get('sala');
  if (salaParam) {
    el.joinCodeInput.value = salaParam.trim().toUpperCase();
    el.joinNameInput.focus();
  }
})();
