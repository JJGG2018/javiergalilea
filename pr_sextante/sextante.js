/**
 * Sextante Marino & Navegación Astronómica (Marcq St. Hilaire)
 * Motor Rust no_std f64 (WebAssembly) + Carta Náutica de Trazado + Simulador Óptico
 */
(function () {
  'use strict';

  // --- CATÁLOGO DE ASTROS (sincronizado con engine/src/lib.rs) ---
  const BODIES = [
    { id: 0,  name: 'Sol',         tag: '☀️ Sol',         constellation: 'Sistema Solar' },
    { id: 1,  name: 'Polaris',     tag: '⭐ Polaris',     constellation: 'α UMi' },
    { id: 2,  name: 'Sirius',      tag: '⭐ Sirius',      constellation: 'α CMa' },
    { id: 3,  name: 'Vega',        tag: '⭐ Vega',        constellation: 'α Lyr' },
    { id: 4,  name: 'Capella',     tag: '⭐ Capella',     constellation: 'α Aur' },
    { id: 5,  name: 'Rigel',       tag: '⭐ Rigel',       constellation: 'β Ori' },
    { id: 6,  name: 'Procyon',     tag: '⭐ Procyon',     constellation: 'α CMi' },
    { id: 7,  name: 'Betelgeuse',  tag: '⭐ Betelgeuse',  constellation: 'α Ori' },
    { id: 8,  name: 'Altair',      tag: '⭐ Altair',      constellation: 'α Aql' },
    { id: 9,  name: 'Aldebaran',   tag: '⭐ Aldebaran',   constellation: 'α Tau' },
    { id: 10, name: 'Spica',       tag: '⭐ Spica',       constellation: 'α Vir' },
    { id: 11, name: 'Antares',     tag: '⭐ Antares',     constellation: 'α Sco' },
    { id: 12, name: 'Pollux',      tag: '⭐ Pollux',      constellation: 'β Gem' },
    { id: 13, name: 'Fomalhaut',   tag: '⭐ Fomalhaut',   constellation: 'α PsA' },
    { id: 14, name: 'Deneb',       tag: '⭐ Deneb',       constellation: 'α Cyg' },
    { id: 15, name: 'Arcturus',    tag: '⭐ Arcturus',    constellation: 'α Boo' }
  ];

  const LOP_COLORS = [
    '#38bdf8', // Sky cyan
    '#f0b95b', // Brass gold
    '#34d399', // Emerald
    '#c084fc', // Violet
    '#fb7185', // Rose
    '#2dd4bf', // Teal
    '#fb923c', // Orange
    '#a3e635'  // Lime
  ];

  // --- ESTADO GLOBAL ---
  let wasm = null;
  let wasmMem = null;
  let wasmByteLength = 0;

  let state = {
    seLat: 40.00,
    seLon: -10.20,
    cog: 270,
    sog: 6.0,
    observations: [],
    lastSolution: null,
    lastSightsOut: []
  };

  // Vista de la carta náutica de trazado (en grados y píxeles por milla náutica)
  const chartView = {
    centerLat: 40.2,
    centerLon: -10.0,
    pxPerNm: 7.0,
    dragging: false,
    dragStartX: 0,
    dragStartY: 0,
    dragStartLat: 0,
    dragStartLon: 0
  };

  // Estado del simulador óptico
  const opticsState = {
    targetHsDeg: 46.35, // Altura instrumental verdadera del Sol simulado
    deg: 44,
    min: 30.0,
    rollDeg: 0,
    filtersOn: true,
    autoRock: false,
    hasRocked: false,
    activeTab: 'calc'
  };

  // --- UTILIDADES DE FORMATO NÁUTICO ---
  function formatLatDms(lat) {
    const hemi = lat >= 0 ? 'N' : 'S';
    const a = Math.abs(lat);
    let d = Math.floor(a);
    let m = (a - d) * 60;
    if (m >= 59.95) { d += 1; m = 0; }
    return `${String(d).padStart(2, '0')}° ${m.toFixed(1).padStart(4, '0')}' ${hemi}`;
  }

  function formatLonDms(lon) {
    const hemi = lon >= 0 ? 'E' : 'W';
    const a = Math.abs(lon);
    let d = Math.floor(a);
    let m = (a - d) * 60;
    if (m >= 59.95) { d += 1; m = 0; }
    return `${String(d).padStart(3, '0')}° ${m.toFixed(1).padStart(4, '0')}' ${hemi}`;
  }

  function formatAngleDm(deg) {
    const sign = deg < 0 ? '−' : '';
    const a = Math.abs(deg);
    let d = Math.floor(a);
    let m = (a - d) * 60;
    if (m >= 59.95) { d += 1; m = 0; }
    return `${sign}${d}° ${m.toFixed(1).padStart(4, '0')}'`;
  }

  function formatSignedMin(min) {
    const sign = min >= 0 ? '+' : '−';
    return `${sign}${Math.abs(min).toFixed(1)}'`;
  }

  function degToParts(deg) {
    const a = Math.max(0, deg);
    let d = Math.floor(a);
    let m = Math.round((a - d) * 600) / 10;
    if (m >= 60) { d += 1; m = 0; }
    return { d, m };
  }

  function parseTimeToHours(timeStr) {
    const parts = (timeStr || '12:00:00').split(':').map(Number);
    const h = parts[0] || 0;
    const m = parts[1] || 0;
    const s = parts[2] || 0;
    return h + m / 60 + s / 3600;
  }

  function hoursToTimeStr(hFloat) {
    let totalSec = Math.round(((hFloat % 24) + 24) % 24 * 3600);
    const h = Math.floor(totalSec / 3600) % 24;
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function cardinalDir(deg) {
    const dirs = ['Norte', 'NE', 'Este', 'SE', 'Sur', 'SW', 'Oeste', 'NW'];
    const idx = Math.round((((deg % 360) + 360) % 360) / 45) % 8;
    return dirs[idx];
  }

  function backProject(latRef, lonRef, dtHours, cogDeg, sogKn) {
    if (Math.abs(dtHours) < 1e-6 || Math.abs(sogKn) < 1e-6) {
      return { lat: latRef, lon: lonRef };
    }
    const dist = sogKn * dtHours;
    const r = cogDeg * Math.PI / 180;
    const latObs = latRef - (dist * Math.cos(r)) / 60;
    const latMid = ((latRef + latObs) * 0.5) * Math.PI / 180;
    const lonObs = lonRef - (dist * Math.sin(r)) / (60 * Math.max(0.05, Math.cos(latMid)));
    return { lat: latObs, lon: lonObs };
  }

  // --- ESCENARIOS PRECARGADOS (GENERADOS CON EXACTITUD DESDE WASM) ---
  function buildPreset(name) {
    if (!wasm) return;

    if (name === 'sun_running') {
      // Barco navegando hacia el Oeste (270°) a 6 nudos en el Atlántico
      // Posición real a las 12:30 UTC: 40.35° N, -9.85° W
      const trueLatRef = 40.35, trueLonRef = -9.85;
      const cog = 270, sog = 6.0;
      const pos0915 = backProject(trueLatRef, trueLonRef, 12.5 - 9.25, cog, sog);

      const hs1 = wasm.compute_theoretical_hs(pos0915.lat, pos0915.lon, 2026, 6, 21, 9.25, -1.2, 3.0, 0, 0);
      const hs2 = wasm.compute_theoretical_hs(trueLatRef, trueLonRef, 2026, 6, 21, 12.50, -1.2, 3.0, 0, 0);

      state.seLat = 40.05;
      state.seLon = -10.15;
      state.cog = cog;
      state.sog = sog;
      state.observations = [
        makeObs({ bodyId: 0, limb: 0, date: '2026-06-21', time: '09:15:00', hsDeg: hs1, ie: -1.2, eye: 3.0 }),
        makeObs({ bodyId: 0, limb: 0, date: '2026-06-21', time: '12:30:00', hsDeg: hs2, ie: -1.2, eye: 3.0 })
      ];
    } else if (name === 'stars_3' || name === 'stars_outlier') {
      // Crepúsculo náutico frente a Cádiz (36° 30.0' N, 006° 18.0' W)
      const trueLat = 36.50, trueLon = -6.30;
      const hsVega = wasm.compute_theoretical_hs(trueLat, trueLon, 2026, 6, 21, 21.50, 0.5, 2.5, 3, 2);
      const hsArcturus = wasm.compute_theoretical_hs(trueLat, trueLon, 2026, 6, 21, 21.55, 0.5, 2.5, 15, 2);
      const hsPolaris = wasm.compute_theoretical_hs(trueLat, trueLon, 2026, 6, 21, 21.60, 0.5, 2.5, 1, 2);

      // Pequeña dispersión realista (~0.4') en stars_3; error intencionado de +9' en Arcturus para stars_outlier
      const errArcturus = name === 'stars_outlier' ? (9.0 / 60.0) : (0.4 / 60.0);
      const errVega = name === 'stars_outlier' ? 0.0 : (-0.3 / 60.0);
      const errPolaris = name === 'stars_outlier' ? 0.0 : (0.3 / 60.0);

      state.seLat = 36.35;
      state.seLon = -6.52;
      state.cog = 0;
      state.sog = 0.0;
      state.observations = [
        makeObs({ bodyId: 3,  limb: 2, date: '2026-06-21', time: '21:30:00', hsDeg: hsVega + errVega, ie: 0.5, eye: 2.5 }),
        makeObs({ bodyId: 15, limb: 2, date: '2026-06-21', time: '21:33:00', hsDeg: hsArcturus + errArcturus, ie: 0.5, eye: 2.5 }),
        makeObs({ bodyId: 1,  limb: 2, date: '2026-06-21', time: '21:36:00', hsDeg: hsPolaris + errPolaris, ie: 0.5, eye: 2.5 })
      ];
    } else if (name === 'single_lop') {
      // Una sola recta de altura por la mañana en el Atlántico
      const hs = wasm.compute_theoretical_hs(39.92, -9.90, 2026, 5, 1, 10.0, 0.0, 3.0, 0, 0);
      state.seLat = 40.00;
      state.seLon = -10.00;
      state.cog = 240;
      state.sog = 0.0;
      state.observations = [
        makeObs({ bodyId: 0, limb: 0, date: '2026-05-01', time: '10:00:00', hsDeg: hs, ie: 0.0, eye: 3.0 })
      ];
    }

    syncDrInputsFromState();
    renderObsList();
    solveAndRender(true);
  }

  let nextObsUid = 1;
  function makeObs({ bodyId = 0, limb = 0, date = '2026-06-21', time = '10:00:00', hsDeg = 45.0, ie = 0.0, eye = 3.0, enabled = true }) {
    const p = degToParts(hsDeg);
    return {
      uid: nextObsUid++,
      bodyId,
      limb,
      date,
      time,
      hsDegInt: p.d,
      hsMin: p.m,
      ie,
      eye,
      enabled
    };
  }

  // --- SINCRONIZACIÓN DE CONTROLES ---
  const seLatInput = document.getElementById('seLatInput');
  const seLonInput = document.getElementById('seLonInput');
  const cogInput = document.getElementById('cogInput');
  const sogInput = document.getElementById('sogInput');

  function syncDrInputsFromState() {
    seLatInput.value = state.seLat.toFixed(2);
    seLonInput.value = state.seLon.toFixed(2);
    cogInput.value = Math.round(state.cog);
    sogInput.value = state.sog.toFixed(1);
    updateDrHints();
  }

  function updateDrHints() {
    document.getElementById('seLatDms').textContent = formatLatDms(state.seLat);
    document.getElementById('seLonDms').textContent = formatLonDms(state.seLon);
    document.getElementById('cogHint').textContent = `${Math.round(((state.cog % 360) + 360) % 360)}° (${cardinalDir(state.cog)})`;
    document.getElementById('sogHint').textContent = state.sog > 0.05 ? `Running Fix · ${state.sog.toFixed(1)} kn` : 'Barco fondeado / sin traslado';
  }

  function renderObsList() {
    const container = document.getElementById('obsList');
    document.getElementById('obsCountBadge').textContent = String(state.observations.length);
    container.innerHTML = '';

    state.observations.forEach((obs, idx) => {
      const color = LOP_COLORS[idx % LOP_COLORS.length];
      const bodyOptions = BODIES.map(b =>
        `<option value="${b.id}" ${b.id === obs.bodyId ? 'selected' : ''}>${b.tag} (${b.constellation})</option>`
      ).join('');

      const el = document.createElement('div');
      el.className = `obs-item${obs.enabled ? '' : ' disabled'}`;
      el.dataset.index = String(idx);
      el.style.borderLeftColor = color;

      el.innerHTML = `
        <div class="obs-item-head">
          <div class="obs-head-left">
            <input type="checkbox" class="obs-enable" ${obs.enabled ? 'checked' : ''} title="Activar o desactivar esta observación">
            <span class="obs-swatch" style="background:${color}"></span>
            <span>Obs #${idx + 1}</span>
          </div>
          <button type="button" class="obs-del-btn" title="Eliminar observación">✕</button>
        </div>
        <div class="obs-grid">
          <div>
            <span class="obs-sublabel">Astro observado</span>
            <select class="obs-body">${bodyOptions}</select>
          </div>
          <div>
            <span class="obs-sublabel">Limbo (solo Sol)</span>
            <select class="obs-limb" ${obs.bodyId !== 0 ? 'disabled' : ''}>
              <option value="0" ${obs.limb === 0 ? 'selected' : ''}>Limbo Inferior (+SD)</option>
              <option value="1" ${obs.limb === 1 ? 'selected' : ''}>Limbo Superior (−SD)</option>
              <option value="2" ${obs.limb === 2 ? 'selected' : ''}>Centro (0')</option>
            </select>
          </div>
          <div>
            <span class="obs-sublabel">Fecha UTC</span>
            <input type="date" class="obs-date" value="${obs.date}">
          </div>
          <div>
            <span class="obs-sublabel">Hora UTC (HH:MM:SS)</span>
            <input type="time" step="1" class="obs-time" value="${obs.time}">
          </div>
        </div>
        <div class="obs-grid-3">
          <div>
            <span class="obs-sublabel">Sextante H<sub>s</sub> (° / ′)</span>
            <div class="hs-pair">
              <input type="number" class="obs-deg" min="0" max="90" step="1" value="${obs.hsDegInt}" title="Grados (Limbo)">
              <input type="number" class="obs-min" min="0" max="59.9" step="0.1" value="${obs.hsMin.toFixed(1)}" title="Minutos (Tambor)">
            </div>
          </div>
          <div>
            <span class="obs-sublabel">Error Índice (′)</span>
            <input type="number" class="obs-ie" step="0.1" min="-30" max="30" value="${obs.ie.toFixed(1)}">
          </div>
          <div>
            <span class="obs-sublabel">Ojo (m)</span>
            <input type="number" class="obs-eye" step="0.5" min="0" max="60" value="${obs.eye.toFixed(1)}">
          </div>
        </div>
        <div class="obs-inline-stats" id="obsInlineStats-${idx}">—</div>
      `;

      // Bindings
      el.querySelector('.obs-enable').addEventListener('change', (ev) => {
        obs.enabled = ev.target.checked;
        el.classList.toggle('disabled', !obs.enabled);
        solveAndRender(false);
      });

      el.querySelector('.obs-del-btn').addEventListener('click', () => {
        state.observations.splice(idx, 1);
        renderObsList();
        solveAndRender(true);
      });

      el.querySelector('.obs-body').addEventListener('change', (ev) => {
        obs.bodyId = parseInt(ev.target.value, 10);
        const limbSel = el.querySelector('.obs-limb');
        limbSel.disabled = obs.bodyId !== 0;
        if (obs.bodyId !== 0) {
          obs.limb = 2;
          limbSel.value = '2';
        }
        solveAndRender(false);
      });

      el.querySelector('.obs-limb').addEventListener('change', (ev) => {
        obs.limb = parseInt(ev.target.value, 10);
        solveAndRender(false);
      });

      el.querySelector('.obs-date').addEventListener('change', (ev) => {
        obs.date = ev.target.value || '2026-06-21';
        solveAndRender(false);
      });

      el.querySelector('.obs-time').addEventListener('change', (ev) => {
        obs.time = ev.target.value || '12:00:00';
        solveAndRender(false);
      });

      el.querySelector('.obs-deg').addEventListener('input', (ev) => {
        obs.hsDegInt = parseFloat(ev.target.value) || 0;
        solveAndRender(false);
      });

      el.querySelector('.obs-min').addEventListener('input', (ev) => {
        obs.hsMin = parseFloat(ev.target.value) || 0;
        solveAndRender(false);
      });

      el.querySelector('.obs-ie').addEventListener('input', (ev) => {
        obs.ie = parseFloat(ev.target.value) || 0;
        solveAndRender(false);
      });

      el.querySelector('.obs-eye').addEventListener('input', (ev) => {
        obs.eye = Math.max(0, parseFloat(ev.target.value) || 0);
        solveAndRender(false);
      });

      container.appendChild(el);
    });
  }

  // --- PERSISTENCIA OFFLINE LOCAL (BITÁCORA EN LOCALSTORAGE) ---
  const STORAGE_KEY = 'sextante_marino_state_v1';

  function saveStateLocal() {
    try {
      const payload = {
        seLat: state.seLat,
        seLon: state.seLon,
        cog: state.cog,
        sog: state.sog,
        observations: state.observations
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch (_) {}
  }

  function loadStateLocal() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return false;
      const saved = JSON.parse(raw);
      if (!saved || !Array.isArray(saved.observations) || saved.observations.length === 0) return false;
      state.seLat = typeof saved.seLat === 'number' ? saved.seLat : 40.0;
      state.seLon = typeof saved.seLon === 'number' ? saved.seLon : -10.0;
      state.cog = typeof saved.cog === 'number' ? saved.cog : 0;
      state.sog = typeof saved.sog === 'number' ? saved.sog : 0;
      state.observations = saved.observations.map(o => makeObs({
        bodyId: Number(o.bodyId) || 0,
        limb: Number(o.limb) || 0,
        date: o.date || '2026-06-21',
        time: o.time || '12:00:00',
        hsDeg: (Number(o.hsDegInt) || 0) + (Number(o.hsMin) || 0) / 60.0,
        ie: Number(o.ie) || 0,
        eye: Number(o.eye) || 3.0,
        enabled: o.enabled !== false
      }));
      return true;
    } catch (_) {
      return false;
    }
  }

  // --- EJECUCIÓN DEL SOLUCIONADOR RUST WASM ---
  function solveAndRender(autoFit) {
    if (!wasm || !wasmMem) return;
    saveStateLocal();

    const count = Math.min(state.observations.length, 16);
    const obsBuf = new Float64Array(wasmMem.buffer, wasm.get_obs_buf_ptr(), 16 * 10);

    for (let i = 0; i < count; i++) {
      const o = state.observations[i];
      const [y, m, d] = (o.date || '2026-06-21').split('-').map(Number);
      const hUtc = parseTimeToHours(o.time);
      const hsDeg = o.hsDegInt + o.hsMin / 60.0;
      const base = i * 10;
      obsBuf[base + 0] = y || 2026;
      obsBuf[base + 1] = m || 6;
      obsBuf[base + 2] = d || 21;
      obsBuf[base + 3] = hUtc;
      obsBuf[base + 4] = hsDeg;
      obsBuf[base + 5] = o.ie;
      obsBuf[base + 6] = o.eye;
      obsBuf[base + 7] = o.bodyId;
      obsBuf[base + 8] = o.limb;
      obsBuf[base + 9] = o.enabled ? 1.0 : 0.0;
    }

    const t0 = performance.now();
    const status = wasm.solve_navigation(count, state.seLat, state.seLon, state.cog, state.sog);
    const elapsedMs = performance.now() - t0;

    document.getElementById('wasmTimeStat').textContent = elapsedMs.toFixed(2);

    const resArr = new Float64Array(wasmMem.buffer, wasm.get_result_ptr(), 12);
    const outArr = new Float64Array(wasmMem.buffer, wasm.get_sight_out_ptr(), count * 14);

    const sol = {
      status,
      fixLat: resArr[1],
      fixLon: resArr[2],
      rmsNm: resArr[3],
      maxResNm: resArr[4],
      worstIdx: Math.round(resArr[5]),
      bestCutDeg: resArr[6],
      iters: Math.round(resArr[7]),
      seDistNm: resArr[8],
      seBrgDeg: resArr[9],
      refJd: resArr[10],
      activeCount: Math.round(resArr[11])
    };

    const sightsOut = [];
    for (let i = 0; i < count; i++) {
      const o = i * 14;
      sightsOut.push({
        jd: outArr[o + 0],
        gha: outArr[o + 1],
        dec: outArr[o + 2],
        dipMin: outArr[o + 3],
        refrMin: outArr[o + 4],
        sdMin: outArr[o + 5],
        haDeg: outArr[o + 6],
        hoDeg: outArr[o + 7],
        hcSeDeg: outArr[o + 8],
        zSeDeg: outArr[o + 9],
        interceptSeNm: outArr[o + 10],
        zFixDeg: outArr[o + 11],
        residualNm: outArr[o + 12],
        dtHours: outArr[o + 13]
      });
    }

    state.lastSolution = sol;
    state.lastSightsOut = sightsOut;

    updateSummaryUI(sol, sightsOut);
    updateReductionTable(sol, sightsOut);
    if (autoFit) fitChartToData();
    drawPlottingChart();
  }

  function updateSummaryUI(sol, sightsOut) {
    const labelEl = document.getElementById('fixStatusLabel');
    const nautEl = document.getElementById('fixCoordsNautical');
    const decEl = document.getElementById('fixCoordsDecimal');
    const osmEl = document.getElementById('openOsmLink');
    const metricSe = document.getElementById('metricSeDist');
    const metricCut = document.getElementById('metricCut');
    const metricRms = document.getElementById('metricRms');
    const metricIters = document.getElementById('metricIters');
    const banner = document.getElementById('diagnosticBanner');

    banner.className = 'diagnostic-banner hidden';
    banner.innerHTML = '';

    const hasOutlier = sol.status === 2 && sol.activeCount >= 3 && sol.maxResNm > 2.5 && sol.worstIdx >= 0;

    // Actualizar stats inline en cada tarjeta de observación
    state.observations.forEach((obs, i) => {
      const s = sightsOut[i];
      const cardEl = document.querySelector(`.obs-item[data-index="${i}"]`);
      const statEl = document.getElementById(`obsInlineStats-${i}`);
      if (!s || !statEl) return;

      const isBad = hasOutlier && i === sol.worstIdx;
      if (cardEl) cardEl.classList.toggle('outlier', isBad);

      const resText = sol.status === 2
        ? `<span class="${isBad ? 'badge-res-bad' : 'badge-res-ok'}">Res ${formatSignedMin(s.residualNm)} NM</span>`
        : '';
      const trTag = (s.dtHours > 0.01 && state.sog > 0.05) ? `<span>· trasl. ${s.dtHours.toFixed(2)}h</span>` : '';

      statEl.innerHTML = `
        <span>a<sub>v</sub> ${formatAngleDm(s.hoDeg)}</span>
        <span>· Z ${Math.round(s.zSeDeg)}°</span>
        <span>· Δa ${formatSignedMin(s.interceptSeNm)}</span>
        ${resText}
        ${trTag}
      `;
    });

    if (sol.status === 2) {
      labelEl.innerHTML = sol.activeCount >= 3
        ? `SITUACIÓN OBSERVADA (S<sub>o</sub>) · AJUSTE DE ${sol.activeCount} RECTAS`
        : 'SITUACIÓN OBSERVADA (S<sub>o</sub>) · CRUCE DE 2 RECTAS';
      nautEl.textContent = `${formatLatDms(sol.fixLat)}  ·  ${formatLonDms(sol.fixLon)}`;
      decEl.textContent = `${sol.fixLat.toFixed(5)}°, ${sol.fixLon.toFixed(5)}°`;
      osmEl.href = `https://www.openstreetmap.org/?mlat=${sol.fixLat.toFixed(5)}&mlon=${sol.fixLon.toFixed(5)}#map=10/${sol.fixLat.toFixed(5)}/${sol.fixLon.toFixed(5)}`;
      osmEl.style.pointerEvents = 'auto';
      osmEl.style.opacity = '1';

      metricSe.textContent = `${sol.seDistNm.toFixed(1)} NM · ${String(Math.round(sol.seBrgDeg)).padStart(3, '0')}°`;
      metricSe.className = 'metric-val';

      metricCut.textContent = `${sol.bestCutDeg.toFixed(1)}°`;
      metricCut.className = `metric-val ${sol.bestCutDeg >= 50 ? 'good' : sol.bestCutDeg >= 25 ? 'warn' : 'bad'}`;

      metricRms.textContent = `${sol.rmsNm.toFixed(2)} NM`;
      metricRms.className = `metric-val ${sol.rmsNm < 1.5 ? 'good' : sol.rmsNm < 3.0 ? 'warn' : 'bad'}`;

      metricIters.textContent = `${sol.iters} iter`;

      if (hasOutlier) {
        const badObs = state.observations[sol.worstIdx];
        const badBody = BODIES[badObs.bodyId] ? BODIES[badObs.bodyId].name : 'Astro';
        banner.className = 'diagnostic-banner error';
        banner.innerHTML = `
          <span>⚠️ <strong>Posible error detectado en Obs #${sol.worstIdx + 1} (${badBody}):</strong> residuo de <strong>${sol.maxResNm.toFixed(1)} NM</strong> (triángulo de error abierto). Comprueba la lectura del sextante o la hora UTC.</span>
          <button type="button" class="tool-btn" id="disableWorstBtn">Desactivar Obs #${sol.worstIdx + 1}</button>
        `;
        const btn = document.getElementById('disableWorstBtn');
        if (btn) {
          btn.addEventListener('click', () => {
            state.observations[sol.worstIdx].enabled = false;
            renderObsList();
            solveAndRender(true);
          });
        }
      } else if (sol.bestCutDeg < 28) {
        banner.className = 'diagnostic-banner warn';
        banner.innerHTML = `<span>⚠️ <strong>Ángulo de corte estrecho (${sol.bestCutDeg.toFixed(1)}°):</strong> las rectas se cruzan de forma muy aguda. En navegación real conviene esperar a que el azimut cambie al menos 30°–90°.</span>`;
      }
    } else if (sol.status === 1) {
      labelEl.innerHTML = 'RECTA DE ALTURA ÚNICA · PUNTO DETERMINANTE';
      nautEl.textContent = `${formatLatDms(sol.fixLat)}  ·  ${formatLonDms(sol.fixLon)}`;
      decEl.textContent = `Recta única (añade otra medida para fijar posición)`;
      osmEl.href = `https://www.openstreetmap.org/?mlat=${sol.fixLat.toFixed(5)}&mlon=${sol.fixLon.toFixed(5)}#map=9/${sol.fixLat.toFixed(5)}/${sol.fixLon.toFixed(5)}`;
      metricSe.textContent = `${sol.seDistNm.toFixed(1)} NM · ${String(Math.round(sol.seBrgDeg)).padStart(3, '0')}°`;
      metricCut.textContent = '1 recta';
      metricCut.className = 'metric-val warn';
      metricRms.textContent = '—';
      metricRms.className = 'metric-val';
      metricIters.textContent = '1 paso';

      banner.className = 'diagnostic-banner info';
      banner.innerHTML = `<span>ℹ️ Con <strong>1 sola observación</strong> conoces tu <strong>Recta de Altura</strong> (tu barco está en algún punto de esa línea). Añade una segunda medida con azimut distinto para hallar el punto exacto.</span>`;
    } else if (sol.status === -1) {
      labelEl.textContent = 'SIN CORTE GEOMÉTRICO (RECTAS PARALELAS)';
      nautEl.textContent = 'Ángulo de corte insuficiente';
      decEl.textContent = 'Los azimutes son casi idénticos u opuestos (0° / 180°).';
      metricCut.textContent = '≈ 0°';
      metricCut.className = 'metric-val bad';
      banner.className = 'diagnostic-banner error';
      banner.innerHTML = `<span>❌ Las rectas de altura son prácticamente paralelas. Toma una segunda observación con el astro en otro azimut (p. ej. 2–4 horas más tarde si es el Sol, o una estrella distinta).</span>`;
    } else if (sol.status === -2) {
      labelEl.textContent = 'EL SOLUCIONADOR NO CONVERGIÓ';
      nautEl.textContent = 'Revisa las medidas o la estima Se';
      decEl.textContent = 'Las alturas parecen incompatibles con la fecha/hora o la estima está muy lejos.';
      banner.className = 'diagnostic-banner error';
      banner.innerHTML = `<span>❌ No converge: verifica que la fecha/hora UTC y las alturas del sextante correspondan a la zona de tu estima S<sub>e</sub>.</span>`;
    } else {
      labelEl.textContent = 'SIN OBSERVACIONES ACTIVAS';
      nautEl.textContent = 'Activa o añade al menos 1 observación';
      decEl.textContent = '—';
      metricSe.textContent = '—';
      metricCut.textContent = '—';
      metricRms.textContent = '—';
      metricIters.textContent = '—';
    }
  }

  function updateReductionTable(sol, sightsOut) {
    const tbody = document.getElementById('reductionTableBody');
    tbody.innerHTML = '';

    const hasOutlier = sol.status === 2 && sol.activeCount >= 3 && sol.maxResNm > 2.5;

    state.observations.forEach((obs, i) => {
      const s = sightsOut[i];
      if (!s) return;
      const body = BODIES[obs.bodyId] || BODIES[0];
      const hsDeg = obs.hsDegInt + obs.hsMin / 60.0;
      const color = LOP_COLORS[i % LOP_COLORS.length];
      const isOutlier = hasOutlier && i === sol.worstIdx;

      const tr = document.createElement('tr');
      if (!obs.enabled) tr.className = 'row-disabled';
      else if (isOutlier) tr.className = 'row-outlier';

      tr.innerHTML = `
        <td><span class="obs-swatch" style="background:${color};margin-right:5px"></span>#${i + 1}</td>
        <td>${body.name} · ${obs.time.slice(0, 5)}</td>
        <td>${formatAngleDm(s.gha)}</td>
        <td>${formatAngleDm(s.dec)}</td>
        <td>${formatAngleDm(hsDeg)}</td>
        <td>${formatSignedMin(s.dipMin)}</td>
        <td>${formatSignedMin(s.refrMin)}</td>
        <td>${formatSignedMin(s.sdMin)}</td>
        <td><strong>${formatAngleDm(s.hoDeg)}</strong></td>
        <td>${formatAngleDm(s.hcSeDeg)}</td>
        <td>${s.zSeDeg.toFixed(1)}°</td>
        <td>${formatSignedMin(s.interceptSeNm)}</td>
        <td>${sol.status === 2 ? formatSignedMin(s.residualNm) + ' NM' : '—'}</td>
      `;
      tbody.appendChild(tr);
    });
  }

  // --- CARTA NÁUTICA DE TRAZADO (CANVAS INTERACTIVO) ---
  const plotCanvas = document.getElementById('plottingCanvas');
  const plotCtx = plotCanvas.getContext('2d');

  function latLonToNmOffset(lat, lon, refLat, refLon) {
    const dy = (lat - refLat) * 60.0; // Norte (+)
    const cosL = Math.max(0.05, Math.cos(refLat * Math.PI / 180));
    const dx = (lon - refLon) * 60.0 * cosL; // Este (+)
    return { x: dx, y: dy };
  }

  function latLonToScreen(lat, lon, w, h) {
    const nm = latLonToNmOffset(lat, lon, chartView.centerLat, chartView.centerLon);
    return {
      x: w * 0.5 + nm.x * chartView.pxPerNm,
      y: h * 0.5 - nm.y * chartView.pxPerNm
    };
  }

  function fitChartToData() {
    const sol = state.lastSolution;
    const pts = [{ lat: state.seLat, lon: state.seLon }];

    if (sol && (sol.status === 1 || sol.status === 2)) {
      pts.push({ lat: sol.fixLat, lon: sol.fixLon });
    }

    // Incluir puntos determinantes y posiciones previas si hay traslado
    const showTransferred = document.getElementById('toggleTransferred').checked;
    state.observations.forEach((obs, i) => {
      if (!obs.enabled) return;
      const s = state.lastSightsOut[i];
      if (!s) return;

      const zRad = s.zSeDeg * Math.PI / 180;
      const dLat = (s.interceptSeNm * Math.cos(zRad)) / 60;
      const cosL = Math.max(0.05, Math.cos(state.seLat * Math.PI / 180));
      const dLon = (s.interceptSeNm * Math.sin(zRad)) / (60 * cosL);
      pts.push({ lat: state.seLat + dLat, lon: state.seLon + dLon });

      if (showTransferred && s.dtHours > 0.01 && state.sog > 0.05) {
        const orig = backProject(state.seLat, state.seLon, s.dtHours, state.cog, state.sog);
        pts.push(orig);
      }
    });

    let minLat = Infinity, maxLat = -Infinity, minLon = Infinity, maxLon = -Infinity;
    for (const p of pts) {
      if (p.lat < minLat) minLat = p.lat;
      if (p.lat > maxLat) maxLat = p.lat;
      if (p.lon < minLon) minLon = p.lon;
      if (p.lon > maxLon) maxLon = p.lon;
    }

    chartView.centerLat = (minLat + maxLat) * 0.5;
    chartView.centerLon = (minLon + maxLon) * 0.5;

    const cosL = Math.max(0.1, Math.cos(chartView.centerLat * Math.PI / 180));
    const spanNmY = Math.max((maxLat - minLat) * 60, 8);
    const spanNmX = Math.max((maxLon - minLon) * 60 * cosL, 8);

    const rect = plotCanvas.parentElement.getBoundingClientRect();
    const w = Math.max(rect.width || 700, 320);
    const h = Math.max(rect.height || 460, 280);

    const pxX = (w * 0.62) / spanNmX;
    const pxY = (h * 0.62) / spanNmY;
    chartView.pxPerNm = Math.max(0.6, Math.min(35, Math.min(pxX, pxY)));
  }

  function chooseGridStepNm(pxPerNm) {
    const targetPx = 75;
    const rawNm = targetPx / pxPerNm;
    const candidates = [0.5, 1, 2, 5, 10, 15, 20, 30, 60, 120, 300];
    for (const c of candidates) {
      if (c >= rawNm) return c;
    }
    return 300;
  }

  function intersectLines2D(p1, d1, p2, d2) {
    const det = d1.x * d2.y - d1.y * d2.x;
    if (Math.abs(det) < 1e-6) return null;
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const t = (dx * d2.y - dy * d2.x) / det;
    return { x: p1.x + t * d1.x, y: p1.y + t * d1.y };
  }

  function drawPlottingChart() {
    const rect = plotCanvas.parentElement.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(Math.floor(rect.width), 100);
    const h = Math.max(Math.floor(rect.height), 100);

    if (plotCanvas.width !== Math.floor(w * dpr) || plotCanvas.height !== Math.floor(h * dpr)) {
      plotCanvas.width = Math.floor(w * dpr);
      plotCanvas.height = Math.floor(h * dpr);
    }

    plotCtx.save();
    plotCtx.scale(dpr, dpr);

    // Fondo marino profundo
    const bgGrad = plotCtx.createRadialGradient(w * 0.5, h * 0.5, 20, w * 0.5, h * 0.5, Math.max(w, h) * 0.75);
    bgGrad.addColorStop(0, '#0c1629');
    bgGrad.addColorStop(1, '#050a13');
    plotCtx.fillStyle = bgGrad;
    plotCtx.fillRect(0, 0, w, h);

    const stepNm = chooseGridStepNm(chartView.pxPerNm);
    const stepDegLat = stepNm / 60.0;
    const cosL = Math.max(0.1, Math.cos(chartView.centerLat * Math.PI / 180));
    const stepDegLon = stepNm / (60.0 * cosL);

    const halfNmX = (w * 0.5) / chartView.pxPerNm;
    const halfNmY = (h * 0.5) / chartView.pxPerNm;
    const minLat = chartView.centerLat - halfNmY / 60;
    const maxLat = chartView.centerLat + halfNmY / 60;
    const minLon = chartView.centerLon - halfNmX / (60 * cosL);
    const maxLon = chartView.centerLon + halfNmX / (60 * cosL);

    // Cuadrícula de paralelos (Latitud) y meridianos (Longitud)
    plotCtx.strokeStyle = 'rgba(148, 163, 184, 0.11)';
    plotCtx.lineWidth = 1;
    plotCtx.font = '10px ui-monospace, monospace';
    plotCtx.fillStyle = 'rgba(148, 163, 184, 0.65)';

    const firstLat = Math.floor(minLat / stepDegLat) * stepDegLat;
    for (let lat = firstLat; lat <= maxLat + stepDegLat; lat += stepDegLat) {
      const pt = latLonToScreen(lat, chartView.centerLon, w, h);
      if (pt.y < -10 || pt.y > h + 10) continue;
      plotCtx.beginPath();
      plotCtx.moveTo(0, pt.y);
      plotCtx.lineTo(w, pt.y);
      plotCtx.stroke();
      plotCtx.fillText(formatLatDms(lat), 8, pt.y - 4);
    }

    const firstLon = Math.floor(minLon / stepDegLon) * stepDegLon;
    for (let lon = firstLon; lon <= maxLon + stepDegLon; lon += stepDegLon) {
      const pt = latLonToScreen(chartView.centerLat, lon, w, h);
      if (pt.x < -10 || pt.x > w + 10) continue;
      plotCtx.beginPath();
      plotCtx.moveTo(pt.x, 0);
      plotCtx.lineTo(pt.x, h);
      plotCtx.stroke();
      plotCtx.fillText(formatLonDms(lon), pt.x + 4, 14);
    }

    // Rosa de los vientos discreta en esquina superior derecha
    drawCompassRose(plotCtx, w - 54, 56, 32);

    // Barra de escala en millas náuticas
    const scaleBarPx = stepNm * chartView.pxPerNm;
    const sbX = w - 24 - scaleBarPx;
    const sbY = h - 22;
    plotCtx.strokeStyle = 'rgba(240, 185, 91, 0.75)';
    plotCtx.lineWidth = 2;
    plotCtx.beginPath();
    plotCtx.moveTo(sbX, sbY - 5);
    plotCtx.lineTo(sbX, sbY);
    plotCtx.lineTo(sbX + scaleBarPx, sbY);
    plotCtx.lineTo(sbX + scaleBarPx, sbY - 5);
    plotCtx.stroke();
    plotCtx.fillStyle = 'rgba(240, 185, 91, 0.9)';
    plotCtx.textAlign = 'center';
    plotCtx.fillText(`${stepNm} NM`, sbX + scaleBarPx * 0.5, sbY - 7);
    plotCtx.textAlign = 'start';

    document.getElementById('plotScaleReadout').textContent = `Cuadrícula: ${stepNm} NM`;

    const sol = state.lastSolution;
    const showTransferred = document.getElementById('toggleTransferred').checked;
    const showAzimuth = document.getElementById('toggleAzimuth').checked;
    const seScreen = latLonToScreen(state.seLat, state.seLon, w, h);

    // Almacenamos las LoP en pantalla para calcular el Triángulo de Error (Cocked Hat)
    const activeLopsScreen = [];

    // 1. Dibujar traslado de estima (Running Fix) y Rectas de Altura (LoP)
    state.observations.forEach((obs, i) => {
      if (!obs.enabled) return;
      const s = state.lastSightsOut[i];
      if (!s) return;

      const color = LOP_COLORS[i % LOP_COLORS.length];
      const body = BODIES[obs.bodyId] || BODIES[0];

      // Si hubo movimiento del barco (dt > 0 y sog > 0), dibujar la posición previa y LoP original discontinua
      if (showTransferred && s.dtHours > 0.01 && state.sog > 0.05) {
        const origSe = backProject(state.seLat, state.seLon, s.dtHours, state.cog, state.sog);
        const origScreen = latLonToScreen(origSe.lat, origSe.lon, w, h);

        // Vector de derrota (flecha dorada discontinua)
        plotCtx.save();
        plotCtx.strokeStyle = 'rgba(240, 185, 91, 0.65)';
        plotCtx.lineWidth = 1.5;
        plotCtx.setLineDash([5, 4]);
        plotCtx.beginPath();
        plotCtx.moveTo(origScreen.x, origScreen.y);
        plotCtx.lineTo(seScreen.x, seScreen.y);
        plotCtx.stroke();
        plotCtx.setLineDash([]);

        // Punta de flecha en mitad del tramo
        const midX = (origScreen.x + seScreen.x) * 0.5;
        const midY = (origScreen.y + seScreen.y) * 0.5;
        const ang = Math.atan2(seScreen.y - origScreen.y, seScreen.x - origScreen.x);
        plotCtx.fillStyle = 'rgba(240, 185, 91, 0.85)';
        plotCtx.beginPath();
        plotCtx.moveTo(midX + Math.cos(ang) * 7, midY + Math.sin(ang) * 7);
        plotCtx.lineTo(midX + Math.cos(ang + 2.5) * 6, midY + Math.sin(ang + 2.5) * 6);
        plotCtx.lineTo(midX + Math.cos(ang - 2.5) * 6, midY + Math.sin(ang - 2.5) * 6);
        plotCtx.closePath();
        plotCtx.fill();

        const distRun = s.dtHours * state.sog;
        plotCtx.font = '600 10px ui-monospace, monospace';
        plotCtx.fillText(`Derrota ${distRun.toFixed(1)} NM · Rv ${Math.round(state.cog)}°`, midX + 8, midY - 6);

        // Recta original sin trasladar (discontinua suave)
        const zRad0 = s.zSeDeg * Math.PI / 180;
        const ux0 = Math.sin(zRad0);
        const uy0 = -Math.cos(zRad0);
        const px0 = -uy0;
        const py0 = ux0;
        const det0X = origScreen.x + ux0 * s.interceptSeNm * chartView.pxPerNm;
        const det0Y = origScreen.y + uy0 * s.interceptSeNm * chartView.pxPerNm;
        const ext = Math.max(w, h) * 1.4;

        plotCtx.strokeStyle = color;
        plotCtx.globalAlpha = 0.28;
        plotCtx.setLineDash([6, 6]);
        plotCtx.lineWidth = 1.4;
        plotCtx.beginPath();
        plotCtx.moveTo(det0X - px0 * ext, det0Y - py0 * ext);
        plotCtx.lineTo(det0X + px0 * ext, det0Y + py0 * ext);
        plotCtx.stroke();
        plotCtx.restore();
      }

      // Calcular el punto determinante de la Recta de Altura (trasladada a t_ref)
      // Si convergió el fix (status === 2), anclamos la recta exactamente usando su residuo respecto al Fix
      // para máxima fidelidad visual (sin distorsión si Se estaba a 200 NM).
      let detX, detY, ux, uy, px, py;
      if (sol && sol.status === 2) {
        const fixScreen = latLonToScreen(sol.fixLat, sol.fixLon, w, h);
        const zRad = s.zFixDeg * Math.PI / 180;
        ux = Math.sin(zRad);
        uy = -Math.cos(zRad);
        px = -uy;
        py = ux;
        detX = fixScreen.x + ux * s.residualNm * chartView.pxPerNm;
        detY = fixScreen.y + uy * s.residualNm * chartView.pxPerNm;
      } else {
        const zRad = s.zSeDeg * Math.PI / 180;
        ux = Math.sin(zRad);
        uy = -Math.cos(zRad);
        px = -uy;
        py = ux;
        detX = seScreen.x + ux * s.interceptSeNm * chartView.pxPerNm;
        detY = seScreen.y + uy * s.interceptSeNm * chartView.pxPerNm;
      }

      activeLopsScreen.push({ p: { x: detX, y: detY }, d: { x: px, y: py }, color });

      // Línea de azimut desde Se hacia el punto determinante (en modo Se)
      if (showAzimuth) {
        const zSeRad = s.zSeDeg * Math.PI / 180;
        const uxSe = Math.sin(zSeRad);
        const uySe = -Math.cos(zSeRad);
        const apX = seScreen.x + uxSe * s.interceptSeNm * chartView.pxPerNm;
        const apY = seScreen.y + uySe * s.interceptSeNm * chartView.pxPerNm;

        plotCtx.save();
        plotCtx.strokeStyle = color;
        plotCtx.globalAlpha = 0.45;
        plotCtx.setLineDash([3, 4]);
        plotCtx.lineWidth = 1.25;
        plotCtx.beginPath();
        plotCtx.moveTo(seScreen.x, seScreen.y);
        plotCtx.lineTo(apX, apY);
        plotCtx.stroke();
        plotCtx.setLineDash([]);

        // Flecha en dirección al astro (Azimut Z)
        const arrowLen = Math.min(34, Math.max(18, Math.abs(s.interceptSeNm * chartView.pxPerNm) * 0.5));
        const ax = seScreen.x + uxSe * arrowLen;
        const ay = seScreen.y + uySe * arrowLen;
        plotCtx.fillStyle = color;
        plotCtx.beginPath();
        plotCtx.arc(apX, apY, 3, 0, Math.PI * 2);
        plotCtx.fill();

        // Etiqueta de Δa y Z
        plotCtx.globalAlpha = 0.85;
        plotCtx.font = '10px ui-monospace, monospace';
        plotCtx.fillText(`Z ${Math.round(s.zSeDeg)}° · Δa ${formatSignedMin(s.interceptSeNm)}`, (seScreen.x + apX) * 0.5 + 5, (seScreen.y + apY) * 0.5 - 4);
        plotCtx.restore();
      }

      // Dibujar la Recta de Altura (LoP) principal
      const ext = Math.max(w, h) * 1.6;
      const isOutlier = sol && sol.status === 2 && sol.activeCount >= 3 && sol.maxResNm > 2.5 && i === sol.worstIdx;

      plotCtx.save();
      plotCtx.strokeStyle = isOutlier ? '#f87171' : color;
      plotCtx.lineWidth = isOutlier ? 2.6 : 2.2;
      if (isOutlier) plotCtx.setLineDash([8, 5]);
      plotCtx.shadowColor = isOutlier ? 'rgba(248,113,113,0.45)' : color;
      plotCtx.shadowBlur = 8;
      plotCtx.beginPath();
      plotCtx.moveTo(detX - px * ext, detY - py * ext);
      plotCtx.lineTo(detX + px * ext, detY + py * ext);
      plotCtx.stroke();
      plotCtx.restore();

      // Etiqueta de la Recta de Altura
      plotCtx.save();
      const labelDist = 85;
      let lx = detX + px * labelDist;
      let ly = detY + py * labelDist;
      // Mantener etiqueta dentro de la vista
      if (lx < 50 || lx > w - 120 || ly < 30 || ly > h - 35) {
        lx = detX - px * labelDist;
        ly = detY - py * labelDist;
      }
      lx = Math.max(16, Math.min(w - 135, lx));
      ly = Math.max(24, Math.min(h - 32, ly));

      const tagStr = `#${i + 1} ${body.name} ${obs.time.slice(0, 5)}${(s.dtHours > 0.01 && state.sog > 0.05) ? ' (trasl.)' : ''}`;
      plotCtx.font = '700 11px ui-monospace, monospace';
      const tw = plotCtx.measureText(tagStr).width;
      plotCtx.fillStyle = 'rgba(6, 11, 20, 0.85)';
      plotCtx.strokeStyle = isOutlier ? '#f87171' : color;
      plotCtx.lineWidth = 1;
      plotCtx.beginPath();
      plotCtx.roundRect(lx - 5, ly - 12, tw + 10, 18, 5);
      plotCtx.fill();
      plotCtx.stroke();
      plotCtx.fillStyle = isOutlier ? '#fca5a5' : color;
      plotCtx.fillText(tagStr, lx, ly + 1);
      plotCtx.restore();
    });

    // 2. Triángulo de Error (Cocked Hat) cuando hay exactamente 3 rectas activas
    if (activeLopsScreen.length === 3) {
      const v01 = intersectLines2D(activeLopsScreen[0].p, activeLopsScreen[0].d, activeLopsScreen[1].p, activeLopsScreen[1].d);
      const v12 = intersectLines2D(activeLopsScreen[1].p, activeLopsScreen[1].d, activeLopsScreen[2].p, activeLopsScreen[2].d);
      const v20 = intersectLines2D(activeLopsScreen[2].p, activeLopsScreen[2].d, activeLopsScreen[0].p, activeLopsScreen[0].d);
      if (v01 && v12 && v20) {
        const dMax = Math.max(
          Math.hypot(v01.x - v12.x, v01.y - v12.y),
          Math.hypot(v12.x - v20.x, v12.y - v20.y),
          Math.hypot(v20.x - v01.x, v20.y - v01.y)
        );
        if (dMax > 2 && dMax < Math.max(w, h) * 1.5) {
          const isBig = sol && sol.maxResNm > 2.5;
          plotCtx.save();
          plotCtx.fillStyle = isBig ? 'rgba(248, 113, 113, 0.22)' : 'rgba(251, 191, 36, 0.24)';
          plotCtx.strokeStyle = isBig ? 'rgba(248, 113, 113, 0.7)' : 'rgba(251, 191, 36, 0.75)';
          plotCtx.lineWidth = 1.5;
          plotCtx.beginPath();
          plotCtx.moveTo(v01.x, v01.y);
          plotCtx.lineTo(v12.x, v12.y);
          plotCtx.lineTo(v20.x, v20.y);
          plotCtx.closePath();
          plotCtx.fill();
          plotCtx.stroke();
          plotCtx.restore();
        }
      }
    }

    // 3. Situación Estimada (Se) — Cuadrado náutico
    plotCtx.save();
    plotCtx.strokeStyle = '#cbd5e1';
    plotCtx.fillStyle = 'rgba(15, 23, 42, 0.9)';
    plotCtx.lineWidth = 2;
    plotCtx.beginPath();
    plotCtx.rect(seScreen.x - 6, seScreen.y - 6, 12, 12);
    plotCtx.fill();
    plotCtx.stroke();
    plotCtx.fillStyle = '#cbd5e1';
    plotCtx.beginPath();
    plotCtx.arc(seScreen.x, seScreen.y, 2, 0, Math.PI * 2);
    plotCtx.fill();
    plotCtx.font = '700 11px ui-monospace, monospace';
    plotCtx.fillText('Se (Estima)', seScreen.x + 10, seScreen.y + 4);
    plotCtx.restore();

    // 4. Situación Observada (So) o Punto Determinante
    if (sol && (sol.status === 1 || sol.status === 2)) {
      const fixScreen = latLonToScreen(sol.fixLat, sol.fixLon, w, h);

      // Círculo RMS de incertidumbre
      if (sol.status === 2 && sol.rmsNm > 0.1) {
        const rmsPx = sol.rmsNm * chartView.pxPerNm;
        plotCtx.save();
        plotCtx.strokeStyle = sol.rmsNm > 2.5 ? 'rgba(248, 113, 113, 0.65)' : 'rgba(240, 185, 91, 0.5)';
        plotCtx.fillStyle = sol.rmsNm > 2.5 ? 'rgba(248, 113, 113, 0.08)' : 'rgba(240, 185, 91, 0.09)';
        plotCtx.setLineDash([4, 4]);
        plotCtx.lineWidth = 1.4;
        plotCtx.beginPath();
        plotCtx.arc(fixScreen.x, fixScreen.y, rmsPx, 0, Math.PI * 2);
        plotCtx.fill();
        plotCtx.stroke();
        plotCtx.restore();
      }

      // Símbolo náutico clásico de Situación Observada (círculo con punto + cruz)
      plotCtx.save();
      plotCtx.strokeStyle = '#fde068';
      plotCtx.fillStyle = 'rgba(240, 185, 91, 0.25)';
      plotCtx.lineWidth = 2.4;
      plotCtx.shadowColor = 'rgba(240, 185, 91, 0.8)';
      plotCtx.shadowBlur = 12;
      plotCtx.beginPath();
      plotCtx.arc(fixScreen.x, fixScreen.y, 9, 0, Math.PI * 2);
      plotCtx.fill();
      plotCtx.stroke();

      plotCtx.beginPath();
      plotCtx.moveTo(fixScreen.x - 14, fixScreen.y);
      plotCtx.lineTo(fixScreen.x - 5, fixScreen.y);
      plotCtx.moveTo(fixScreen.x + 5, fixScreen.y);
      plotCtx.lineTo(fixScreen.x + 14, fixScreen.y);
      plotCtx.moveTo(fixScreen.x, fixScreen.y - 14);
      plotCtx.lineTo(fixScreen.x, fixScreen.y - 5);
      plotCtx.moveTo(fixScreen.x, fixScreen.y + 5);
      plotCtx.lineTo(fixScreen.x, fixScreen.y + 14);
      plotCtx.stroke();

      plotCtx.fillStyle = '#fde068';
      plotCtx.beginPath();
      plotCtx.arc(fixScreen.x, fixScreen.y, 2.6, 0, Math.PI * 2);
      plotCtx.fill();

      plotCtx.shadowBlur = 0;
      plotCtx.font = '800 12px ui-monospace, monospace';
      plotCtx.fillText(sol.status === 2 ? 'So (Situación)' : 'Pto. Determinante', fixScreen.x + 14, fixScreen.y - 8);
      plotCtx.restore();
    }

    plotCtx.restore();
  }

  function drawCompassRose(ctx, cx, cy, r) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = 'rgba(240, 185, 91, 0.35)';
    ctx.fillStyle = 'rgba(240, 185, 91, 0.65)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    for (let a = 0; a < 360; a += 30) {
      const rad = a * Math.PI / 180;
      const inner = a % 90 === 0 ? r - 8 : r - 4;
      ctx.beginPath();
      ctx.moveTo(Math.sin(rad) * inner, -Math.cos(rad) * inner);
      ctx.lineTo(Math.sin(rad) * r, -Math.cos(rad) * r);
      ctx.stroke();
    }

    // Aguja Norte
    ctx.beginPath();
    ctx.moveTo(0, -r + 5);
    ctx.lineTo(4, 0);
    ctx.lineTo(-4, 0);
    ctx.closePath();
    ctx.fill();

    ctx.font = '700 10px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('N', 0, -r - 4);
    ctx.restore();
  }

  // --- INTERACCIÓN CON LA CARTA (PAN & ZOOM) ---
  function setupChartInteraction() {
    plotCanvas.addEventListener('mousedown', (e) => {
      chartView.dragging = true;
      chartView.dragStartX = e.clientX;
      chartView.dragStartY = e.clientY;
      chartView.dragStartLat = chartView.centerLat;
      chartView.dragStartLon = chartView.centerLon;
    });

    window.addEventListener('mousemove', (e) => {
      if (!chartView.dragging) return;
      const dxPx = e.clientX - chartView.dragStartX;
      const dyPx = e.clientY - chartView.dragStartY;
      const cosL = Math.max(0.1, Math.cos(chartView.dragStartLat * Math.PI / 180));
      chartView.centerLon = chartView.dragStartLon - (dxPx / chartView.pxPerNm) / (60 * cosL);
      chartView.centerLat = chartView.dragStartLat + (dyPx / chartView.pxPerNm) / 60;
      drawPlottingChart();
    });

    window.addEventListener('mouseup', () => {
      chartView.dragging = false;
    });

    plotCanvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.18 : 0.85;
      chartView.pxPerNm = Math.max(0.4, Math.min(60, chartView.pxPerNm * factor));
      drawPlottingChart();
    }, { passive: false });

    document.getElementById('zoomInChartBtn').addEventListener('click', () => {
      chartView.pxPerNm = Math.min(60, chartView.pxPerNm * 1.35);
      drawPlottingChart();
    });

    document.getElementById('zoomOutChartBtn').addEventListener('click', () => {
      chartView.pxPerNm = Math.max(0.4, chartView.pxPerNm * 0.74);
      drawPlottingChart();
    });

    document.getElementById('resetChartBtn').addEventListener('click', () => {
      fitChartToData();
      drawPlottingChart();
    });

    document.getElementById('toggleTransferred').addEventListener('change', drawPlottingChart);
    document.getElementById('toggleAzimuth').addEventListener('change', drawPlottingChart);
  }

  // ==========================================================================
  // SIMULADOR ÓPTICO DEL SEXTANTE (DOBLE REFLEXIÓN α = 2β + ANTEOJO)
  // ==========================================================================
  const opticsCanvas = document.getElementById('opticsDiagramCanvas');
  const opticsCtx = opticsCanvas.getContext('2d');
  const eyeCanvas = document.getElementById('eyepieceCanvas');
  const eyeCtx = eyeCanvas.getContext('2d');

  function getSimHsDeg() {
    return opticsState.deg + opticsState.min / 60.0;
  }

  function updateOpticsReadouts() {
    const hs = getSimHsDeg();
    const beta = hs * 0.5;
    const minInt = Math.floor(opticsState.min);
    const minDec = Math.round((opticsState.min - minInt) * 10) / 10;

    document.getElementById('simDegVal').textContent = `${opticsState.deg}°`;
    document.getElementById('simMinVal').textContent = `${opticsState.min.toFixed(1)}'`;
    document.getElementById('simRollVal').textContent = `${opticsState.rollDeg.toFixed(1)}°`;
    document.getElementById('betaReadout').textContent = `${beta.toFixed(2)}°`;
    document.getElementById('alphaReadout').textContent = formatAngleDm(hs);
    document.getElementById('simTotalReadout').textContent = formatAngleDm(hs);

    // Desglose de las 3 escalas (Limbo + Tambor + Nonio) y Libreta de Bitácora
    const limbEl = document.getElementById('scaleLimboVal');
    const drumEl = document.getElementById('scaleDrumVal');
    const vernEl = document.getElementById('scaleVernierVal');
    const logHsEl = document.getElementById('logHsValue');
    if (limbEl) limbEl.textContent = `${opticsState.deg}°`;
    if (drumEl) drumEl.textContent = `${String(minInt).padStart(2, '0')}′`;
    if (vernEl) vernEl.textContent = `${minDec.toFixed(1)}′`;
    if (logHsEl) logHsEl.textContent = formatAngleDm(hs);

    const errMin = (hs - opticsState.targetHsDeg) * 60.0;
    const fb = document.getElementById('simAccuracyFeedback');
    const pill = document.getElementById('trainerStatusPill');

    if (!opticsState.filtersOn) {
      fb.textContent = '⚠️ ¡Deslumbramiento! Abate los filtros solares antes de observar el Sol.';
      fb.style.color = '#f87171';
      pill.textContent = '⚠️ Sin filtros solares';
    } else if (Math.abs(errMin) <= 1.5 && Math.abs(opticsState.rollDeg) <= 3.0) {
      fb.textContent = `✅ ¡Tangencia perfecta en el fondo de la U! (Error: ${errMin >= 0 ? '+' : ''}${errMin.toFixed(1)}')`;
      fb.style.color = '#34d399';
      pill.textContent = '✅ ¡Listo para cantar hora!';
    } else if (Math.abs(errMin) <= 15) {
      const hint = errMin > 0 ? 'Baja un poco el tambor (el Sol está debajo del horizonte)' : 'Sube el tambor micrométrico (el Sol aún flota)';
      fb.textContent = `${hint} · Balancea la muñeca para verificar la U.`;
      fb.style.color = '#fde068';
      pill.textContent = 'Ajuste fino con tambor';
    } else {
      const hint = errMin > 0 ? 'Reduce grados en la alidada' : 'Aumenta grados en la alidada para bajar el Sol';
      fb.textContent = `${hint} (el Sol se acerca al horizonte).`;
      fb.style.color = '#38bdf8';
      pill.textContent = 'Bajando el Sol al horizonte';
    }

    updateGuidedSteps(errMin);
  }

  function updateGuidedSteps(errMin) {
    const absErrMin = Math.abs(errMin);
    const step1Done = opticsState.filtersOn;
    const step2Done = step1Done && absErrMin <= 70; // Dentro de ~1.1° del horizonte
    const step3Done = step2Done && absErrMin <= 3.0; // Dentro de 3 minutos de arco
    const step4Done = step3Done && opticsState.hasRocked && absErrMin <= 1.5 && Math.abs(opticsState.rollDeg) <= 3.0;

    let currentStep = 1;
    if (step4Done) currentStep = 5;
    else if (step3Done) currentStep = 4;
    else if (step2Done) currentStep = 3;
    else if (step1Done) currentStep = 2;

    const doneFlags = [false, step1Done, step2Done, step3Done, step4Done, false];

    document.querySelectorAll('#guidedStepsTrack .g-step').forEach(el => {
      const n = parseInt(el.dataset.step, 10);
      const isDone = doneFlags[n];
      const isActive = n === currentStep;
      el.classList.toggle('done', isDone && !isActive);
      el.classList.toggle('active', isActive);
      const numEl = el.querySelector('.g-num');
      if (numEl) numEl.textContent = (isDone && !isActive) ? '✓' : String(n);
    });

    // Resaltar el control correspondiente al paso actual
    const ctrlMap = {
      1: 'ctrlStepFilters',
      2: 'ctrlStepDeg',
      3: 'ctrlStepMin',
      4: 'ctrlStepRoll',
      5: 'ctrlStepSend'
    };
    Object.values(ctrlMap).forEach(id => {
      const el = document.getElementById(id);
      if (el) el.classList.remove('step-focus');
    });
    const activeCtrl = document.getElementById(ctrlMap[currentStep]);
    if (activeCtrl) activeCtrl.classList.add('step-focus');

    // Actualizar texto explicativo paso a paso
    const box = document.getElementById('guidedInstructionBox');
    const titleEl = document.getElementById('guidedStepTitle');
    const descEl = document.getElementById('guidedStepDesc');
    if (!box || !titleEl || !descEl) return;

    box.classList.toggle('completed', currentStep === 5);

    if (currentStep === 1) {
      titleEl.textContent = 'Paso 1 de 5 · Abate los filtros solares';
      descEl.textContent = 'Marca «🕶️ Paso 1: Filtros solares puestos» para bajar los cristales oscuros delante de los espejos. Nunca se apunta al Sol sin filtros.';
    } else if (currentStep === 2) {
      const dir = errMin < 0 ? 'hacia la derecha (sube grados)' : 'hacia la izquierda (baja grados)';
      titleEl.textContent = 'Paso 2 de 5 · Baja el Sol con la Alidada (grados enteros)';
      descEl.textContent = `Desliza la Alidada ${dir} hasta que el disco amarillo del Sol aparezca muy cerca de la línea azul del horizonte en el anteojo.`;
    } else if (currentStep === 3) {
      const dir = errMin < 0 ? 'aumenta minutos' : 'reduce minutos';
      titleEl.textContent = 'Paso 3 de 5 · Ajuste fino con el Tambor Micrométrico';
      descEl.textContent = `Ahora gira el Tambor micrométrico (${dir}) hasta que el borde inferior del Sol roce justo la línea azul del horizonte.`;
    } else if (currentStep === 4) {
      titleEl.textContent = 'Paso 4 de 5 · Balancea la muñeca (Arco en U)';
      descEl.textContent = opticsState.hasRocked
        ? '¡Bien balanceado! Vuelve el balanceo a 0° (punto más bajo de la U) y afina el tambor hasta dejar el borde inferior del Sol tangente al horizonte.'
        : 'Mueve el control «Balanceo de muñeca» a izquierda y derecha (o activa «Balanceo automático») para ver cómo el Sol dibuja una U, y comprueba que roza el mar justo en el fondo (0°).';
    } else {
      titleEl.textContent = '✅ Paso 5 de 5 · ¡TOP! Canta la hora y anota los 5 datos';
      descEl.textContent = `¡Tangencia clavada (${formatAngleDm(getSimHsDeg())})! Mira la «Libreta de Bitácora» a la izquierda: esos 5 datos son todo lo que necesitas apuntar en cubierta. Pulsa «⏱️ ¡TOP! Cantar Hora y Enviar a la Carta» para usarlo en el cálculo.`;
    }
  }

  function startGuidedPractice() {
    opticsState.targetHsDeg = 32 + Math.random() * 28; // Altura cómoda entre 32° y 60°
    opticsState.deg = 0;
    opticsState.min = 0.0;
    opticsState.rollDeg = 0;
    opticsState.filtersOn = false;
    opticsState.autoRock = false;
    opticsState.hasRocked = false;

    document.getElementById('simDegSlider').value = '0';
    document.getElementById('simMinSlider').value = '0.0';
    document.getElementById('simRollSlider').value = '0';
    document.getElementById('simFiltersCheck').checked = false;
    document.getElementById('simAutoRockCheck').checked = false;

    updateOpticsReadouts();
    drawOpticsDiagram();
  }

  function drawOpticsDiagram() {
    const rect = opticsCanvas.parentElement.getBoundingClientRect();
    if (rect.width < 10) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.floor(rect.width);
    const h = Math.floor(rect.height);

    if (opticsCanvas.width !== Math.floor(w * dpr) || opticsCanvas.height !== Math.floor(h * dpr)) {
      opticsCanvas.width = Math.floor(w * dpr);
      opticsCanvas.height = Math.floor(h * dpr);
    }

    const ctx = opticsCtx;
    ctx.save();
    ctx.scale(dpr, dpr);

    ctx.fillStyle = '#060b14';
    ctx.fillRect(0, 0, w, h);

    // Geometría del sextante (pivote espejo de índice en I, espejo de horizonte en H)
    const ix = w * 0.48;
    const iy = h * 0.30;
    const arcR = Math.min(w * 0.44, h * 0.56);

    const alphaDeg = getSimHsDeg();
    const betaDeg = alphaDeg * 0.5;
    const betaRad = betaDeg * Math.PI / 180;
    const alphaRad = alphaDeg * Math.PI / 180;

    // 1. Limbo físico de 60° (graduado de 0° a 120°)
    const arcStart = Math.PI * 0.5 + 0.52; // 0° a la izquierda-abajo (~120° en canvas)
    const arcEnd = arcStart - Math.PI / 3; // 60° físicos hacia la derecha-abajo

    // Radios del bastidor de latón
    ctx.strokeStyle = 'rgba(240, 185, 91, 0.32)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(ix, iy);
    ctx.lineTo(ix + Math.cos(arcStart) * arcR, iy + Math.sin(arcStart) * arcR);
    ctx.moveTo(ix, iy);
    ctx.lineTo(ix + Math.cos(arcEnd) * arcR, iy + Math.sin(arcEnd) * arcR);
    ctx.stroke();

    // Arco del limbo
    ctx.strokeStyle = '#f0b95b';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(ix, iy, arcR, arcEnd, arcStart);
    ctx.stroke();

    // Marcas de graduación del limbo (0° a 120° en 60° físicos)
    ctx.strokeStyle = '#0b101b';
    ctx.fillStyle = 'rgba(240, 185, 91, 0.85)';
    ctx.font = '700 10px ui-monospace, monospace';
    for (let deg = 0; deg <= 120; deg += 10) {
      const a = arcStart - (deg / 120) * (Math.PI / 3);
      const isMajor = deg % 20 === 0;
      ctx.lineWidth = isMajor ? 1.8 : 1;
      ctx.beginPath();
      ctx.moveTo(ix + Math.cos(a) * (arcR - 5), iy + Math.sin(a) * (arcR - 5));
      ctx.lineTo(ix + Math.cos(a) * (arcR + 5), iy + Math.sin(a) * (arcR + 5));
      ctx.stroke();
      if (isMajor) {
        const lx = ix + Math.cos(a) * (arcR + 18);
        const ly = iy + Math.sin(a) * (arcR + 18);
        ctx.textAlign = 'center';
        ctx.fillText(`${deg}°`, lx, ly + 3);
      }
    }
    ctx.textAlign = 'start';

    // 2. Brazo móvil (Alidada) girado exactamente β = α/2 desde la posición 0°
    const armAngle = arcStart - betaRad;
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(ix, iy);
    ctx.lineTo(ix + Math.cos(armAngle) * (arcR + 4), iy + Math.sin(armAngle) * (arcR + 4));
    ctx.stroke();

    // Marcador del tambor en la alidada
    const tipX = ix + Math.cos(armAngle) * arcR;
    const tipY = iy + Math.sin(armAngle) * arcR;
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(tipX, tipY, 6, 0, Math.PI * 2);
    ctx.fill();

    // 3. Espejo de Horizonte (fijo, a la izquierda-abajo del pivote)
    const hx = ix - arcR * 0.42;
    const hy = iy + arcR * 0.24;
    const horRayAngle = Math.atan2(hy - iy, hx - ix); // Dirección del rayo I -> H
    // Normal del espejo de horizonte para reflejar el rayo I->H hacia la derecha (0 rad, hacia el ojo)
    const hMirrorNormal = (horRayAngle + Math.PI) * 0.5;
    const hMirrorPlane = hMirrorNormal + Math.PI * 0.5;

    // 4. Espejo de Índice (gira β respecto al espejo de horizonte!)
    // Cuando β = 0, ambos espejos son paralelos (misma orientación de plano).
    const iMirrorPlane = hMirrorPlane - betaRad;

    // Rayo 1: Luz procedente del Sol/Astro con ángulo α sobre la horizontal (hacia abajo-izquierda al espejo I)
    const rayInLen = Math.min(w * 0.42, iy + 55);
    const sunX = ix + Math.cos(-alphaRad) * rayInLen;
    const sunY = iy + Math.sin(-alphaRad) * rayInLen;

    // Línea horizontal de referencia en el espejo I (para visualizar el ángulo α)
    ctx.save();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(ix, iy);
    ctx.lineTo(ix + 115, iy);
    ctx.stroke();
    ctx.restore();

    // Arco del ángulo α (altura del astro)
    ctx.save();
    ctx.strokeStyle = '#fde068';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ix, iy, 58, -alphaRad, 0);
    ctx.stroke();
    ctx.fillStyle = '#fde068';
    ctx.font = '700 11px ui-monospace, monospace';
    ctx.fillText(`α = ${alphaDeg.toFixed(1)}°`, ix + 64, iy - Math.max(8, Math.sin(alphaRad * 0.5) * 48));
    ctx.restore();

    // Arco del ángulo β en el limbo (desde 0° hasta la alidada)
    ctx.save();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ix, iy, arcR * 0.48, armAngle, arcStart);
    ctx.stroke();
    const midB = (armAngle + arcStart) * 0.5;
    ctx.fillStyle = '#38bdf8';
    ctx.font = '700 11px ui-monospace, monospace';
    ctx.fillText(`β = ${betaDeg.toFixed(1)}°`, ix + Math.cos(midB) * (arcR * 0.54) - 24, iy + Math.sin(midB) * (arcR * 0.54) + 12);
    ctx.restore();

    // Trazar los 3 rayos de luz (Sol -> Espejo Índice -> Espejo Horizonte -> Anteojo)
    ctx.save();
    ctx.strokeStyle = opticsState.filtersOn ? '#fbbf24' : '#ffffff';
    ctx.lineWidth = 2.4;
    ctx.shadowColor = 'rgba(251, 191, 36, 0.65)';
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.moveTo(sunX, sunY);
    ctx.lineTo(ix, iy);
    ctx.lineTo(hx, hy);
    ctx.lineTo(w - 28, hy);
    ctx.stroke();
    ctx.restore();

    // Rayo directo del Horizonte (izquierda -> pasa por mitad transparente de H -> Anteojo)
    ctx.save();
    ctx.strokeStyle = '#38bdf8';
    ctx.setLineDash([6, 4]);
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(18, hy);
    ctx.lineTo(w - 28, hy);
    ctx.stroke();
    ctx.fillStyle = '#38bdf8';
    ctx.font = '600 10px ui-monospace, monospace';
    ctx.fillText('HORIZONTE →', 20, hy - 8);
    ctx.restore();

    // Dibujar Sol en origen del rayo
    ctx.save();
    ctx.fillStyle = '#fde068';
    ctx.shadowColor = '#f59e0b';
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.arc(Math.min(w - 22, Math.max(22, sunX)), Math.max(22, sunY), 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Dibujar Espejo de Índice (en I)
    drawMirror(ctx, ix, iy, iMirrorPlane, 28, '#fde068');
    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 10px ui-monospace, monospace';
    ctx.fillText('Espejo Índice', ix - 34, iy - 30);

    // Dibujar Espejo de Horizonte (en H: mitad cristal, mitad espejo)
    drawMirror(ctx, hx, hy, hMirrorPlane, 22, '#38bdf8');
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText('Espejo Horizonte', hx - 44, hy + 34);

    // Filtros solares (si activos, mostrar lámina tintada delante del espejo I)
    if (opticsState.filtersOn) {
      ctx.save();
      ctx.strokeStyle = 'rgba(248, 113, 113, 0.85)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(ix + 18, iy - 22);
      ctx.lineTo(ix + 28, iy - 6);
      ctx.stroke();
      ctx.fillStyle = '#fca5a5';
      ctx.font = '600 9px ui-monospace, monospace';
      ctx.fillText('Filtro', ix + 30, iy - 12);
      ctx.restore();
    }

    // Anteojo / Ojo observador a la derecha de H
    const eyeX = w - 42;
    ctx.save();
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(eyeX - 36, hy - 9, 34, 18, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 10px ui-monospace, monospace';
    ctx.fillText('👁️ Anteojo', eyeX - 42, hy - 16);
    ctx.restore();

    // Etiqueta explicativa en la parte inferior
    ctx.fillStyle = 'rgba(148, 163, 184, 0.85)';
    ctx.font = '600 11px ui-monospace, monospace';
    ctx.fillText(`Ley doble reflexión: α = 2β  →  2 × ${betaDeg.toFixed(2)}° = ${alphaDeg.toFixed(2)}°`, 16, h - 14);

    ctx.restore();
  }

  function drawMirror(ctx, x, y, angleRad, halfLen, accent) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angleRad);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-halfLen, 0);
    ctx.lineTo(halfLen, 0);
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-halfLen + 2, -2);
    ctx.lineTo(halfLen - 2, -2);
    ctx.stroke();
    ctx.restore();
  }

  function drawEyepiece(nowMs) {
    const rect = eyeCanvas.parentElement.getBoundingClientRect();
    if (rect.width < 10) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.floor(rect.width);
    const h = Math.floor(rect.height);

    if (eyeCanvas.width !== Math.floor(w * dpr) || eyeCanvas.height !== Math.floor(h * dpr)) {
      eyeCanvas.width = Math.floor(w * dpr);
      eyeCanvas.height = Math.floor(h * dpr);
    }

    const ctx = eyeCtx;
    ctx.save();
    ctx.scale(dpr, dpr);

    ctx.fillStyle = '#04070e';
    ctx.fillRect(0, 0, w, h);

    const cx = w * 0.5;
    const cy = h * 0.5;
    const r = Math.min(w, h) * 0.44;

    // Oleaje suave de la cubierta: mueve a la vez el horizonte y el Sol reflejado (la magia del sextante)
    const swellPx = Math.sin(nowMs * 0.0016) * 5.5;
    const horizonY = cy + swellPx;

    // Máscara circular del anteojo
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();

    // --- MITAD DERECHA: Cristal transparente (Cielo + Mar real) ---
    const skyGrad = ctx.createLinearGradient(0, cy - r, 0, horizonY);
    skyGrad.addColorStop(0, '#0f2847');
    skyGrad.addColorStop(1, '#3b73a5');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(cx, cy - r, r + 4, (horizonY - (cy - r)) + 2);

    const seaGrad = ctx.createLinearGradient(0, horizonY, 0, cy + r);
    seaGrad.addColorStop(0, '#0a2540');
    seaGrad.addColorStop(1, '#030d1a');
    ctx.fillStyle = seaGrad;
    ctx.fillRect(cx, horizonY, r + 4, r * 2);

    // --- MITAD IZQUIERDA: Espejo (Campo reflejado con filtros solares) ---
    ctx.fillStyle = opticsState.filtersOn ? '#0a1220' : '#4a3518';
    ctx.fillRect(cx - r - 4, cy - r, r + 4, r * 2);

    // Proyección del Sol reflejado en la mitad izquierda (campo de visión vertical ~6° = 360')
    // Diámetro solar ~32' -> radio 16'
    const pxPerDeg = (r * 2) / 5.5;
    const sunRadiusPx = (16 / 60) * pxPerDeg; // ~16' de semidiámetro

    // Diferencia entre la lectura del sextante y la altura real del limbo inferior:
    // Si hs < targetHs -> el Sol está más alto que el horizonte (encima)
    // Si hs == targetHs y roll == 0 -> el limbo inferior roza exactamente horizonY!
    const hs = getSimHsDeg();
    const rollRad = opticsState.rollDeg * Math.PI / 180;

    // Efecto real del balanceo (Arco en U): al inclinar el sextante un ángulo roll,
    // el Sol se desplaza lateralmente y desciende/asciende formando una parábola cuyo vértice más bajo es roll=0!
    // (Cuando balanceas un sextante, el Sol describe una U; si está mal alineado corta el horizonte).
    const uLiftDeg = (1 - Math.cos(rollRad)) * 6.5; // Elevación en los extremos de la U
    const sunShiftX = Math.sin(rollRad) * r * 0.72;

    // Posición Y del limbo inferior:
    // deltaDeg > 0 significa que hemos bajado demasiado el Sol (se hunde bajo el horizonte)
    const deltaDeg = hs - opticsState.targetHsDeg;
    const lowerLimbY = horizonY + (deltaDeg - uLiftDeg) * pxPerDeg;
    const sunCenterX = cx - r * 0.34 + sunShiftX;
    const sunCenterY = lowerLimbY - sunRadiusPx;

    // Trazar la trayectoria guía del arco en U (muy sutil) para que el usuario vea el movimiento
    ctx.save();
    ctx.strokeStyle = 'rgba(253, 224, 104, 0.16)';
    ctx.setLineDash([3, 4]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let degR = -25; degR <= 25; degR += 2.5) {
      const rr = degR * Math.PI / 180;
      const ux = cx - r * 0.34 + Math.sin(rr) * r * 0.72;
      const uy = horizonY + (deltaDeg - (1 - Math.cos(rr)) * 6.5) * pxPerDeg - sunRadiusPx;
      if (degR === -25) ctx.moveTo(ux, uy);
      else ctx.lineTo(ux, uy);
    }
    ctx.stroke();
    ctx.restore();

    // Disco solar reflejado
    ctx.save();
    if (!opticsState.filtersOn) {
      // Sin filtros: destello cegador
      const glare = ctx.createRadialGradient(sunCenterX, sunCenterY, sunRadiusPx * 0.2, sunCenterX, sunCenterY, sunRadiusPx * 4.5);
      glare.addColorStop(0, '#ffffff');
      glare.addColorStop(0.4, 'rgba(255, 240, 180, 0.9)');
      glare.addColorStop(1, 'rgba(255, 180, 50, 0)');
      ctx.fillStyle = glare;
      ctx.beginPath();
      ctx.arc(sunCenterX, sunCenterY, sunRadiusPx * 4.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Con filtros solares: disco limpio y nítido de borde bien definido
      const discGrad = ctx.createRadialGradient(sunCenterX, sunCenterY, 2, sunCenterX, sunCenterY, sunRadiusPx);
      discGrad.addColorStop(0, '#fef08a');
      discGrad.addColorStop(0.85, '#f59e0b');
      discGrad.addColorStop(1, '#d97706');
      ctx.fillStyle = discGrad;
      ctx.beginPath();
      ctx.arc(sunCenterX, sunCenterY, sunRadiusPx, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fde68a';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    ctx.restore();

    // Línea de horizonte extendida por el retículo
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx, horizonY);
    ctx.lineTo(cx + r, horizonY);
    ctx.stroke();

    // Prolongación sutil del horizonte en la mitad espejada (referencia visual)
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(cx - r, horizonY);
    ctx.lineTo(cx, horizonY);
    ctx.stroke();
    ctx.setLineDash([]);

    // Línea divisoria vertical del espejo de horizonte partido
    ctx.strokeStyle = 'rgba(241, 245, 249, 0.45)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx, cy + r);
    ctx.stroke();

    ctx.restore(); // Fin máscara circular

    // Aro metálico del anteojo
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(240, 185, 91, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, r + 4, 0, Math.PI * 2);
    ctx.stroke();

    // Etiquetas laterales fuera del ocular
    ctx.fillStyle = 'rgba(148, 163, 184, 0.8)';
    ctx.font = '600 10px ui-monospace, monospace';
    ctx.fillText('MITAD ESPEJADA', 12, 20);
    ctx.fillText('(Astro reflejado)', 12, 33);
    ctx.textAlign = 'right';
    ctx.fillText('CRISTAL DIRECTO', w - 12, 20);
    ctx.fillText('(Horizonte real)', w - 12, 33);
    ctx.textAlign = 'start';

    ctx.restore();
  }

  let lastUtcTick = 0;
  function opticsLoop(now) {
    if (opticsState.activeTab === 'optics') {
      if (opticsState.autoRock) {
        opticsState.rollDeg = Math.sin(now * 0.0022) * 20;
        if (Math.abs(opticsState.rollDeg) >= 8) opticsState.hasRocked = true;
        document.getElementById('simRollSlider').value = opticsState.rollDeg.toFixed(1);
        updateOpticsReadouts();
      }
      if (now - lastUtcTick > 500) {
        lastUtcTick = now;
        const clockEl = document.getElementById('logUtcClock');
        if (clockEl) {
          const iso = new Date().toISOString();
          clockEl.textContent = `${iso.slice(0, 10)} · ${iso.slice(11, 19)} UTC`;
        }
      }
      drawEyepiece(now);
    }
    requestAnimationFrame(opticsLoop);
  }

  function setupOpticsUI() {
    const degSlider = document.getElementById('simDegSlider');
    const minSlider = document.getElementById('simMinSlider');
    const rollSlider = document.getElementById('simRollSlider');
    const filtersCheck = document.getElementById('simFiltersCheck');
    const autoRockCheck = document.getElementById('simAutoRockCheck');

    const onOpticsChange = () => {
      opticsState.deg = parseInt(degSlider.value, 10) || 0;
      opticsState.min = parseFloat(minSlider.value) || 0;
      opticsState.rollDeg = parseFloat(rollSlider.value) || 0;
      if (Math.abs(opticsState.rollDeg) >= 8) opticsState.hasRocked = true;
      opticsState.filtersOn = filtersCheck.checked;
      opticsState.autoRock = autoRockCheck.checked;
      updateOpticsReadouts();
      drawOpticsDiagram();
    };

    degSlider.addEventListener('input', onOpticsChange);
    minSlider.addEventListener('input', onOpticsChange);
    rollSlider.addEventListener('input', () => {
      opticsState.autoRock = false;
      autoRockCheck.checked = false;
      onOpticsChange();
    });
    filtersCheck.addEventListener('change', onOpticsChange);
    autoRockCheck.addEventListener('change', onOpticsChange);

    document.getElementById('restartGuidedBtn').addEventListener('click', startGuidedPractice);

    document.getElementById('simNewTargetBtn').addEventListener('click', () => {
      opticsState.targetHsDeg = 22 + Math.random() * 48;
      const startDeg = Math.max(0, Math.floor(opticsState.targetHsDeg) - 2);
      opticsState.deg = startDeg;
      opticsState.min = 15.0;
      opticsState.rollDeg = 0;
      opticsState.hasRocked = false;
      degSlider.value = String(startDeg);
      minSlider.value = '15.0';
      rollSlider.value = '0';
      updateOpticsReadouts();
      drawOpticsDiagram();
    });

    document.getElementById('sendSightToCalcBtn').addEventListener('click', () => {
      const now = new Date();
      const dateStr = now.toISOString().slice(0, 10);
      const timeStr = now.toISOString().slice(11, 19);
      const hsDeg = getSimHsDeg();

      state.observations.push(makeObs({
        bodyId: 0,
        limb: 0,
        date: dateStr,
        time: timeStr,
        hsDeg,
        ie: 0.0,
        eye: 3.0
      }));
      renderObsList();
      solveAndRender(true);
      switchTab('calc');
    });

    updateOpticsReadouts();
  }

  // --- CAMBIO DE PESTAÑAS Y EVENTOS GENERALES ---
  function switchTab(tabName) {
    opticsState.activeTab = tabName;
    document.querySelectorAll('.mode-tab').forEach(btn => {
      const active = btn.dataset.tab === tabName;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    document.querySelectorAll('.workspace-view').forEach(view => {
      view.classList.toggle('active', view.id === `tab-${tabName}`);
    });
    if (tabName === 'calc') {
      requestAnimationFrame(() => drawPlottingChart());
    } else if (tabName === 'optics') {
      requestAnimationFrame(() => {
        drawOpticsDiagram();
        drawEyepiece(performance.now());
      });
    }
  }

  function setupGlobalEvents() {
    document.querySelectorAll('.mode-tab').forEach(btn => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    const startGuidedBtn = document.getElementById('startGuidedBtn');
    if (startGuidedBtn) {
      startGuidedBtn.addEventListener('click', () => {
        switchTab('optics');
        startGuidedPractice();
      });
    }

    const openFieldSheetBtn = document.getElementById('openFieldSheetBtn');
    if (openFieldSheetBtn) {
      openFieldSheetBtn.addEventListener('click', () => switchTab('guide'));
    }

    const guideToOpticsBtn = document.getElementById('guideToOpticsBtn');
    if (guideToOpticsBtn) {
      guideToOpticsBtn.addEventListener('click', () => {
        switchTab('optics');
        startGuidedPractice();
      });
    }

    document.querySelectorAll('.preset-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.preset-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        buildPreset(btn.dataset.preset);
      });
    });

    const onDrInput = () => {
      state.seLat = parseFloat(seLatInput.value) || 0;
      state.seLon = parseFloat(seLonInput.value) || 0;
      state.cog = parseFloat(cogInput.value) || 0;
      state.sog = Math.max(0, parseFloat(sogInput.value) || 0);
      updateDrHints();
      solveAndRender(false);
    };

    seLatInput.addEventListener('input', onDrInput);
    seLonInput.addEventListener('input', onDrInput);
    cogInput.addEventListener('input', onDrInput);
    sogInput.addEventListener('input', onDrInput);

    document.getElementById('zeroSpeedBtn').addEventListener('click', () => {
      state.sog = 0;
      sogInput.value = '0.0';
      updateDrHints();
      solveAndRender(false);
    });

    document.getElementById('addObsBtn').addEventListener('click', () => {
      if (state.observations.length >= 16) return;
      const last = state.observations[state.observations.length - 1];
      const nextTime = last ? hoursToTimeStr(parseTimeToHours(last.time) + 2.0) : '12:00:00';
      let hsDeg = 45.0;
      if (wasm) {
        const refLat = state.lastSolution && state.lastSolution.status === 2 ? state.lastSolution.fixLat : state.seLat;
        const refLon = state.lastSolution && state.lastSolution.status === 2 ? state.lastSolution.fixLon : state.seLon;
        const dateStr = last ? last.date : '2026-06-21';
        const [y, m, d] = dateStr.split('-').map(Number);
        hsDeg = Math.max(5, wasm.compute_theoretical_hs(refLat, refLon, y, m, d, parseTimeToHours(nextTime), 0.0, 3.0, 0, 0));
      }
      state.observations.push(makeObs({
        bodyId: 0,
        limb: 0,
        date: last ? last.date : '2026-06-21',
        time: nextTime,
        hsDeg,
        ie: last ? last.ie : 0.0,
        eye: last ? last.eye : 3.0
      }));
      renderObsList();
      solveAndRender(true);
    });

    document.getElementById('copyCoordsBtn').addEventListener('click', () => {
      const sol = state.lastSolution;
      if (!sol || (sol.status !== 1 && sol.status !== 2)) return;
      const txt = `${sol.fixLat.toFixed(5)}, ${sol.fixLon.toFixed(5)} (${formatLatDms(sol.fixLat)} ${formatLonDms(sol.fixLon)})`;
      if (navigator.clipboard) {
        navigator.clipboard.writeText(txt).then(() => {
          const btn = document.getElementById('copyCoordsBtn');
          btn.textContent = '✅ Copiado';
          setTimeout(() => { btn.textContent = '📋 Copiar'; }, 1400);
        });
      }
    });

    window.addEventListener('resize', () => {
      if (opticsState.activeTab === 'calc') drawPlottingChart();
      else if (opticsState.activeTab === 'optics') drawOpticsDiagram();
    });

    // --- PANTALLA COMPLETA (APP COMPLETA Y CARTA NÁUTICA) ---
    const fsBtn = document.getElementById('fullscreenBtn');
    const fsEnterIcon = document.getElementById('fsEnterIcon');
    const fsExitIcon = document.getElementById('fsExitIcon');
    const chartFsBtn = document.getElementById('chartFullscreenBtn');
    const plottingCard = document.getElementById('plottingCard');

    function getFsElement() {
      return document.fullscreenElement || document.webkitFullscreenElement || null;
    }

    function toggleFullscreen(targetEl) {
      const current = getFsElement();
      if (current === targetEl) {
        const exit = document.exitFullscreen || document.webkitExitFullscreen;
        if (exit) exit.call(document).catch(() => {});
      } else if (current) {
        const exit = document.exitFullscreen || document.webkitExitFullscreen;
        if (exit) {
          Promise.resolve(exit.call(document)).then(() => {
            const req = targetEl.requestFullscreen || targetEl.webkitRequestFullscreen;
            if (req) req.call(targetEl).catch(() => {});
          }).catch(() => {});
        }
      } else {
        const req = targetEl.requestFullscreen || targetEl.webkitRequestFullscreen;
        if (req) req.call(targetEl).catch(() => {});
      }
    }

    function syncFullscreenUI() {
      const fsEl = getFsElement();
      const isAnyFs = !!fsEl;
      if (fsBtn) {
        fsBtn.classList.toggle('active', isAnyFs);
        fsBtn.title = isAnyFs ? 'Salir de pantalla completa (Esc)' : 'Pantalla completa';
      }
      if (fsEnterIcon) fsEnterIcon.style.display = isAnyFs ? 'none' : '';
      if (fsExitIcon) fsExitIcon.style.display = isAnyFs ? '' : 'none';
      if (chartFsBtn) {
        const isChartFs = fsEl === plottingCard;
        chartFsBtn.textContent = isChartFs ? '✕' : '⛶';
        chartFsBtn.title = isChartFs ? 'Salir de pantalla completa' : 'Carta a pantalla completa';
      }
      requestAnimationFrame(() => {
        if (opticsState.activeTab === 'calc') drawPlottingChart();
        else if (opticsState.activeTab === 'optics') drawOpticsDiagram();
      });
    }

    if (fsBtn) {
      fsBtn.addEventListener('click', () => toggleFullscreen(document.documentElement));
    }
    if (chartFsBtn && plottingCard) {
      chartFsBtn.addEventListener('click', () => toggleFullscreen(plottingCard));
    }

    document.addEventListener('fullscreenchange', syncFullscreenUI);
    document.addEventListener('webkitfullscreenchange', syncFullscreenUI);
  }

  // --- CARGA DEL MOTOR RUST WEBASSEMBLY ---
  async function initWasm() {
    const dot = document.getElementById('wasmStatusDot');
    const txt = document.getElementById('wasmStatusText');

    try {
      const resp = await fetch('engine.wasm');
      const bytes = await resp.arrayBuffer();
      wasmByteLength = bytes.byteLength;
      const { instance } = await WebAssembly.instantiate(bytes);
      wasm = instance.exports;
      wasmMem = wasm.memory;

      dot.classList.add('ready');
      txt.textContent = `Rust WASM · ${(wasmByteLength / 1024).toFixed(1)} KB`;

      // Restaurar bitácora offline si existe; si no, cargar escenario por defecto
      if (loadStateLocal()) {
        document.querySelectorAll('.preset-btn').forEach(b => b.classList.remove('active'));
        syncDrInputsFromState();
        renderObsList();
        solveAndRender(true);
      } else {
        buildPreset('sun_running');
      }
    } catch (err) {
      console.error('Error cargando engine.wasm:', err);
      txt.textContent = 'Error WASM';
    }
  }

  // --- PWA: INSTALACIÓN, SERVICE WORKER Y ESTADO OFFLINE ---
  function setupPwa() {
    const installBtn = document.getElementById('installAppBtn');
    const installModal = document.getElementById('installModal');
    const installModalBody = document.getElementById('installModalBody');
    const cacheStatusEl = document.getElementById('pwaCacheStatus');
    const offlinePill = document.getElementById('offlinePill');
    const offlineDot = document.getElementById('offlineStatusDot');
    const offlineText = document.getElementById('offlineStatusText');
    const updateBanner = document.getElementById('updateBanner');
    const reloadUpdateBtn = document.getElementById('reloadUpdateBtn');

    let deferredPrompt = null;
    let swReady = false;
    let isRefreshing = false;

    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator.standalone === true;

    const isIos =
      /iphone|ipad|ipod/i.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

    const isSafari = /^((?!chrome|android).)*safari/i.test(navigator.userAgent);

    if (isStandalone && installBtn) {
      installBtn.style.display = 'none';
    }

    function updateOfflineIndicator() {
      if (!offlinePill || !offlineDot || !offlineText) return;
      if (!navigator.onLine) {
        offlinePill.classList.add('is-offline');
        offlineDot.classList.remove('ready');
        offlineText.textContent = 'Modo Offline';
      } else if (swReady) {
        offlinePill.classList.remove('is-offline');
        offlineDot.classList.add('ready');
        offlineText.textContent = 'Offline listo';
      } else {
        offlinePill.classList.remove('is-offline');
        offlineDot.classList.remove('ready');
        offlineText.textContent = 'Online';
      }
      if (cacheStatusEl) {
        cacheStatusEl.textContent = swReady
          ? '✅ Caché offline lista · 100% operativa sin cobertura'
          : '⏳ Preparando caché local para uso sin conexión...';
      }
    }

    window.addEventListener('online', updateOfflineIndicator);
    window.addEventListener('offline', updateOfflineIndicator);

    function showUpdateBanner(worker) {
      if (!updateBanner || !reloadUpdateBtn) return;
      updateBanner.classList.remove('hidden');
      reloadUpdateBtn.onclick = () => {
        worker.postMessage({ type: 'SKIP_WAITING' });
      };
    }

    if ('serviceWorker' in navigator && (window.location.protocol === 'https:' || window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (isRefreshing) return;
        isRefreshing = true;
        window.location.reload();
      });

      navigator.serviceWorker
        .register('./sw.js', { updateViaCache: 'none' })
        .then((reg) => {
          if (reg.active) {
            swReady = true;
            updateOfflineIndicator();
          }
          if (reg.waiting && navigator.serviceWorker.controller) {
            showUpdateBanner(reg.waiting);
          }
          reg.addEventListener('updatefound', () => {
            const nw = reg.installing;
            if (!nw) return;
            nw.addEventListener('statechange', () => {
              if (nw.state === 'activated') {
                swReady = true;
                updateOfflineIndicator();
              }
              if (nw.state === 'installed' && navigator.serviceWorker.controller) {
                showUpdateBanner(nw);
              }
            });
          });
          document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') {
              reg.update().catch(() => {});
            }
          });
        })
        .catch(() => {});

      navigator.serviceWorker.ready.then(() => {
        swReady = true;
        updateOfflineIndicator();
      });
    }

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredPrompt = e;
      if (installBtn && !isStandalone) {
        installBtn.style.display = 'inline-flex';
      }
    });

    window.addEventListener('appinstalled', () => {
      deferredPrompt = null;
      if (installBtn) installBtn.style.display = 'none';
      closeInstallModal();
    });

    function openInstallModal() {
      if (!installModal || !installModalBody) return;
      if (isIos) {
        installModalBody.innerHTML = `
          <div class="pwa-step"><span class="pwa-step-num">1</span><div>Abre esta página en <strong>Safari</strong> y pulsa el botón <strong>Compartir</strong> (cuadrado con flecha hacia arriba) en la barra inferior.</div></div>
          <div class="pwa-step"><span class="pwa-step-num">2</span><div>Desliza hacia abajo y elige <strong>«Añadir a pantalla de inicio»</strong>.</div></div>
          <div class="pwa-step"><span class="pwa-step-num">3</span><div>Pulsa <strong>Añadir</strong>. Tendrás el icono <strong>Sextante</strong> listo para abrir sin cobertura en modo avión.</div></div>
        `;
      } else if (isSafari) {
        installModalBody.innerHTML = `
          <div class="pwa-step"><span class="pwa-step-num">1</span><div>En Safari (macOS), abre el menú <strong>Archivo → Añadir al Dock</strong> (o el icono de Compartir).</div></div>
          <div class="pwa-step"><span class="pwa-step-num">2</span><div>Confirma <strong>Añadir</strong> para ejecutarla como aplicación independiente sin conexión.</div></div>
        `;
      } else {
        installModalBody.innerHTML = `
          <div class="pwa-step"><span class="pwa-step-num">1</span><div>En Chrome, Edge o Android, pulsa el icono de <strong>Instalar aplicación</strong> en la barra de direcciones (o abre el menú <strong>⋮</strong> → <strong>Instalar aplicación / Añadir a pantalla de inicio</strong>).</div></div>
          <div class="pwa-step"><span class="pwa-step-num">2</span><div>Confirma <strong>Instalar</strong>. La app quedará guardada en tu dispositivo y funcionará sin conexión a Internet.</div></div>
        `;
      }
      updateOfflineIndicator();
      installModal.classList.remove('hidden');
    }

    function closeInstallModal() {
      if (installModal) installModal.classList.add('hidden');
    }

    if (installBtn) {
      installBtn.addEventListener('click', async () => {
        if (deferredPrompt) {
          deferredPrompt.prompt();
          const choice = await deferredPrompt.userChoice;
          if (choice && choice.outcome === 'accepted') {
            installBtn.style.display = 'none';
          }
          deferredPrompt = null;
        } else {
          openInstallModal();
        }
      });
    }

    const closeBtn = document.getElementById('closeInstallModalBtn');
    const okBtn = document.getElementById('installModalOkBtn');
    const backdrop = document.getElementById('installModalBackdrop');
    if (closeBtn) closeBtn.addEventListener('click', closeInstallModal);
    if (okBtn) okBtn.addEventListener('click', closeInstallModal);
    if (backdrop) backdrop.addEventListener('click', closeInstallModal);

    updateOfflineIndicator();
  }

  // --- ARRANQUE ---
  setupChartInteraction();
  setupOpticsUI();
  setupGlobalEvents();
  setupPwa();
  initWasm();
  requestAnimationFrame(opticsLoop);
})();
