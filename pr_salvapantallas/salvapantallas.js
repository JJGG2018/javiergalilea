/**
 * Subproyecto #16: Salvapantallas — Galería Pantalla Completa (Rust + WASM)
 * Arquitectura extensible basada en SCENE_REGISTRY: añadir nuevas escenas solo
 * requiere registrar un nuevo objeto en SCENE_REGISTRY.
 * javiergalilea.es/pr_salvapantallas/
 */

(function () {
  'use strict';

  // ==========================================================================
  // REFERENCIAS DOM Y ESTADO GLOBAL
  // ==========================================================================

  const canvas = document.getElementById('screensaverCanvas');
  const ctx = canvas.getContext('2d', { alpha: false });

  const transitionVeil = document.getElementById('transitionVeil');
  const sceneToast = document.getElementById('sceneToast');
  const toastIndex = document.getElementById('toastIndex');
  const toastTitle = document.getElementById('toastTitle');
  const toastSubtitle = document.getElementById('toastSubtitle');

  const cornerClock = document.getElementById('cornerClock');
  const cornerClockTime = document.getElementById('cornerClockTime');
  const cornerClockDate = document.getElementById('cornerClockDate');

  const topbar = document.getElementById('topbar');
  const controlDock = document.getElementById('controlDock');
  const sceneListEl = document.getElementById('sceneList');
  const paletteGroupEl = document.getElementById('paletteGroup');
  const carouselGroupEl = document.getElementById('carouselGroup');
  const carouselProgressEl = document.getElementById('carouselProgress');

  const fpsValueEl = document.getElementById('fpsValue');
  const engineBadgeEl = document.getElementById('engineBadge');
  const wakeBadgeEl = document.getElementById('wakeBadge');

  const pauseBtn = document.getElementById('pauseBtn');
  const pauseIcon = document.getElementById('pauseIcon');
  const playIcon = document.getElementById('playIcon');
  const clockToggleBtn = document.getElementById('clockToggleBtn');
  const hideHudBtn = document.getElementById('hideHudBtn');
  const fullscreenBtn = document.getElementById('fullscreenBtn');
  const fullscreenLabel = document.getElementById('fullscreenLabel');
  const fsEnterIcon = document.getElementById('fsEnterIcon');
  const fsExitIcon = document.getElementById('fsExitIcon');
  const prevSceneBtn = document.getElementById('prevSceneBtn');
  const nextSceneBtn = document.getElementById('nextSceneBtn');

  const speedSlider = document.getElementById('speedSlider');
  const speedValueEl = document.getElementById('speedValue');
  const intensitySlider = document.getElementById('intensitySlider');
  const intensityValueEl = document.getElementById('intensityValue');

  const STORAGE_KEY = 'jg_salvapantallas_v1';

  const state = {
    width: window.innerWidth,
    height: window.innerHeight,
    dpr: Math.min(window.devicePixelRatio || 1, 1.5),
    sceneIndex: 0,
    palettesByScene: {},
    speed: 1.0,
    intensity: 1.0,
    paused: false,
    showClock: false,
    carouselSeconds: 0,
    carouselElapsed: 0,
    elapsed: 0,
    pointerX: 0, // normalizado -1..1
    pointerY: 0,
    smoothPointerX: 0,
    smoothPointerY: 0,
    uiHover: false,
    isTransitioning: false,
    wasm: null,
    wasmMem: null,
    wasmReady: false,
    wakeLock: null
  };

  // ==========================================================================
  // UTILIDADES
  // ==========================================================================

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function hexToRgb(hex) {
    const clean = hex.replace('#', '');
    const num = parseInt(clean, 16);
    return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
  }

  function rgba(rgb, a) {
    return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${a.toFixed(3)})`;
  }

  function getActiveScene() {
    return SCENE_REGISTRY[state.sceneIndex];
  }

  function getActivePalette(scene) {
    const chosenId = state.palettesByScene[scene.id] || scene.defaultPalette;
    return scene.palettes.find((p) => p.id === chosenId) || scene.palettes[0];
  }

  function savePreferences() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          sceneId: getActiveScene().id,
          palettesByScene: state.palettesByScene,
          speed: state.speed,
          intensity: state.intensity,
          showClock: state.showClock,
          carouselSeconds: state.carouselSeconds
        })
      );
    } catch (_) {
      // Silencioso en navegación privada
    }
  }

  function loadPreferences() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (saved && typeof saved === 'object') {
        if (saved.palettesByScene && typeof saved.palettesByScene === 'object') {
          state.palettesByScene = saved.palettesByScene;
        }
        if (typeof saved.speed === 'number') {
          state.speed = clamp(saved.speed, 0.3, 2.4);
        }
        if (typeof saved.intensity === 'number') {
          state.intensity = clamp(saved.intensity, 0.5, 1.6);
        }
        if (typeof saved.showClock === 'boolean') {
          state.showClock = saved.showClock;
        }
        if (typeof saved.carouselSeconds === 'number') {
          state.carouselSeconds = saved.carouselSeconds;
        }
        if (typeof saved.sceneId === 'string') {
          const idx = SCENE_REGISTRY.findIndex((s) => s.id === saved.sceneId);
          if (idx >= 0) state.sceneIndex = idx;
        }
      }
    } catch (_) {
      // Ignorar datos corruptos
    }
  }

  // ==========================================================================
  // ESCENA 01: AURORA BOREAL (Rust WASM + Cortinas polares + Horizonte ártico)
  // ==========================================================================

  function createAuroraScene() {
    const RIBBONS = 5;
    const POINTS = 72;
    const STRIDE = 4;

    let stars = [];
    let mountains = [];
    let shootingStar = null;
    let nextShootIn = 4.5;
    let fallbackBuf = new Float32Array(RIBBONS * POINTS * STRIDE);

    function buildBackdrop(w, h) {
      stars = [];
      const count = Math.min(190, Math.max(90, Math.floor((w * h) / 9500)));
      for (let i = 0; i < count; i++) {
        stars.push({
          x: Math.random() * w,
          y: Math.random() * h * 0.78,
          r: Math.random() * 1.35 + 0.35,
          phase: Math.random() * Math.PI * 2,
          twinkle: 0.7 + Math.random() * 1.8,
          baseAlpha: 0.25 + Math.random() * 0.65
        });
      }

      // Silueta de cordillera nórdica suave
      mountains = [];
      const ridgePoints = 26;
      const horizonY = h * 0.87;
      for (let i = 0; i <= ridgePoints; i++) {
        const u = i / ridgePoints;
        const ridge =
          Math.sin(u * Math.PI * 3.2 + 0.8) * 0.45 +
          Math.cos(u * Math.PI * 7.5 + 1.4) * 0.28 +
          Math.sin(u * Math.PI * 13.0) * 0.14;
        const peak = (0.5 + ridge * 0.5) * (h * 0.085);
        mountains.push({ x: u * w, y: horizonY - Math.max(4, peak) });
      }
    }

    function computeFallback(w, h, time, intensity, parallaxX) {
      const invP = 1 / (POINTS - 1);
      for (let r = 0; r < RIBBONS; r++) {
        const depth = (r + 1) / RIBBONS;
        const baseY = h * (0.24 + r * 0.085);
        const speedR = 0.28 + r * 0.09;
        const phaseR = r * 1.65;
        const ampMain = h * (0.045 + 0.025 * intensity);
        for (let p = 0; p < POINTS; p++) {
          const u = p * invP;
          const x = -w * 0.08 + u * w * 1.16 + parallaxX * (18 + r * 10);
          const w1 = Math.sin(u * 4.8 + time * speedR + phaseR);
          const w2 = Math.cos(u * 9.2 - time * speedR * 1.35 + phaseR * 1.7) * 0.5;
          const w3 = Math.sin(u * 16.5 + time * speedR * 0.65 - r * 0.9) * 0.25;
          const yBase = baseY + (w1 + w2 + w3) * ampMain;
          const curtainMod = 0.55 + 0.45 * Math.sin(u * 7.5 - time * 0.42 + r * 2.1);
          const curtainH = h * (0.19 + 0.16 * depth * intensity) * curtainMod;
          const shimmer = 0.45 + 0.55 * Math.sin(u * 13.0 + time * 0.85 + r * 1.3);
          const edgeFade = Math.sin(u * Math.PI);
          const alpha = (0.22 + 0.52 * shimmer) * edgeFade * (0.65 + 0.35 * intensity);

          const idx = (r * POINTS + p) * STRIDE;
          fallbackBuf[idx] = x;
          fallbackBuf[idx + 1] = yBase;
          fallbackBuf[idx + 2] = curtainH;
          fallbackBuf[idx + 3] = alpha;
        }
      }
      return fallbackBuf;
    }

    return {
      id: 'aurora',
      name: 'Aurora Boreal',
      shortName: 'Aurora Boreal',
      subtitle: 'Cortinas de luz polar sobre horizonte ártico',
      iconSvg:
        '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 16c3-7 6-9 9-5s6 2 9-6"/><path d="M3 20c3-4 6-5 9-2s6 1 9-4" opacity="0.6"/></svg>',
      defaultPalette: 'boreal',
      palettes: [
        {
          id: 'boreal',
          label: 'Boreal',
          sky: ['#020712', '#041423', '#07222e'],
          ribbons: ['#00f5b8', '#22d3ee', '#34d399', '#38bdf8', '#a7f3d0'],
          lake: '#020b14'
        },
        {
          id: 'artico',
          label: 'Ártico',
          sky: ['#020814', '#061a2e', '#0c2940'],
          ribbons: ['#38bdf8', '#67e8f9', '#60a5fa', '#bae6fd', '#22d3ee'],
          lake: '#030d19'
        },
        {
          id: 'solar',
          label: 'Solar',
          sky: ['#09060b', '#171019', '#221818'],
          ribbons: ['#f59e0b', '#fb7185', '#fde047', '#fb923c', '#34d399'],
          lake: '#0c080d'
        },
        {
          id: 'jade',
          label: 'Jade',
          sky: ['#020a09', '#051c19', '#092d26'],
          ribbons: ['#10b981', '#2dd4bf', '#6ee7b7', '#06b6d4', '#bef264'],
          lake: '#020e0c'
        }
      ],

      init(w, h) {
        buildBackdrop(w, h);
      },

      resize(w, h) {
        buildBackdrop(w, h);
      },

      render(ctx2d, dt, elapsed, params) {
        const { width: w, height: h, speed, intensity, palette } = params;
        const t = elapsed * speed;
        const horizonY = h * 0.87;

        // 1. Cielo nocturno degradado
        const skyGrad = ctx2d.createLinearGradient(0, 0, 0, horizonY);
        skyGrad.addColorStop(0, palette.sky[0]);
        skyGrad.addColorStop(0.55, palette.sky[1]);
        skyGrad.addColorStop(1, palette.sky[2]);
        ctx2d.fillStyle = skyGrad;
        ctx2d.fillRect(0, 0, w, h);

        // 2. Estrellas parpadeantes
        for (let i = 0; i < stars.length; i++) {
          const s = stars[i];
          const tw = 0.55 + 0.45 * Math.sin(elapsed * s.twinkle + s.phase);
          ctx2d.fillStyle = `rgba(226, 240, 255, ${(s.baseAlpha * tw).toFixed(3)})`;
          ctx2d.beginPath();
          ctx2d.arc(s.x, s.y, s.r, 0, Math.PI * 2);
          ctx2d.fill();
        }

        // Estrella fugaz esporádica
        nextShootIn -= dt;
        if (!shootingStar && nextShootIn <= 0) {
          shootingStar = {
            x: w * (0.15 + Math.random() * 0.65),
            y: h * (0.06 + Math.random() * 0.22),
            vx: (Math.random() > 0.5 ? 1 : -1) * (320 + Math.random() * 220),
            vy: 110 + Math.random() * 90,
            life: 0,
            maxLife: 0.75 + Math.random() * 0.4
          };
          nextShootIn = 7 + Math.random() * 11;
        }
        if (shootingStar) {
          shootingStar.life += dt;
          shootingStar.x += shootingStar.vx * dt;
          shootingStar.y += shootingStar.vy * dt;
          const p = shootingStar.life / shootingStar.maxLife;
          if (p >= 1) {
            shootingStar = null;
          } else {
            const a = Math.sin(p * Math.PI) * 0.85;
            const tailX = shootingStar.x - shootingStar.vx * 0.14;
            const tailY = shootingStar.y - shootingStar.vy * 0.14;
            const g = ctx2d.createLinearGradient(
              shootingStar.x,
              shootingStar.y,
              tailX,
              tailY
            );
            g.addColorStop(0, `rgba(255, 255, 255, ${a.toFixed(3)})`);
            g.addColorStop(1, 'rgba(255, 255, 255, 0)');
            ctx2d.strokeStyle = g;
            ctx2d.lineWidth = 1.6;
            ctx2d.beginPath();
            ctx2d.moveTo(shootingStar.x, shootingStar.y);
            ctx2d.lineTo(tailX, tailY);
            ctx2d.stroke();
          }
        }

        // 3. Cálculo de cortinas en Rust WASM (o fallback JS)
        let data;
        if (state.wasmReady) {
          state.wasm.update_aurora(
            RIBBONS,
            POINTS,
            w,
            h,
            t,
            intensity,
            state.smoothPointerX
          );
          const ptr = state.wasm.get_aurora_ptr();
          data = new Float32Array(state.wasmMem.buffer, ptr, RIBBONS * POINTS * STRIDE);
        } else {
          data = computeFallback(w, h, t, intensity, state.smoothPointerX);
        }

        // 4. Renderizado aditivo de cortinas sedosas continuas (sin bandas discretas)
        ctx2d.save();
        ctx2d.globalCompositeOperation = 'lighter';

        for (let r = 0; r < RIBBONS; r++) {
          const rgb = hexToRgb(palette.ribbons[r % palette.ribbons.length]);
          const topRgb = hexToRgb(palette.ribbons[(r + 1) % palette.ribbons.length]);

          let minY = h;
          let maxY = 0;
          for (let p = 0; p < POINTS; p++) {
            const idx = (r * POINTS + p) * STRIDE;
            const yb = data[idx + 1];
            const yt = yb - data[idx + 2];
            if (yt < minY) minY = yt;
            if (yb > maxY) maxY = yb;
          }

          // Velo continuo principal (seda polar fluida)
          const baseAlpha = (0.24 + 0.1 * intensity) * (0.72 + (r / RIBBONS) * 0.35);
          const ribbonGrad = ctx2d.createLinearGradient(0, maxY + 18, 0, Math.max(0, minY - 20));
          ribbonGrad.addColorStop(0, rgba(rgb, 0));
          ribbonGrad.addColorStop(0.16, rgba(rgb, baseAlpha * 1.15));
          ribbonGrad.addColorStop(0.45, rgba(topRgb, baseAlpha * 0.62));
          ribbonGrad.addColorStop(0.78, rgba(topRgb, baseAlpha * 0.2));
          ribbonGrad.addColorStop(1, rgba(topRgb, 0));

          ctx2d.beginPath();
          for (let p = 0; p < POINTS; p++) {
            const idx = (r * POINTS + p) * STRIDE;
            const x = data[idx];
            const y = data[idx + 1];
            if (p === 0) ctx2d.moveTo(x, y);
            else ctx2d.lineTo(x, y);
          }
          for (let p = POINTS - 1; p >= 0; p--) {
            const idx = (r * POINTS + p) * STRIDE;
            const x = data[idx];
            const yTop = data[idx + 1] - data[idx + 2];
            ctx2d.lineTo(x, yTop);
          }
          ctx2d.closePath();
          ctx2d.fillStyle = ribbonGrad;
          ctx2d.fill();

          // Segunda pasada interior más luminosa en el borde inferior del pliegue
          const coreGrad = ctx2d.createLinearGradient(0, maxY + 8, 0, minY + (maxY - minY) * 0.48);
          coreGrad.addColorStop(0, rgba(rgb, 0));
          coreGrad.addColorStop(0.22, rgba(rgb, baseAlpha * 0.9));
          coreGrad.addColorStop(1, rgba(rgb, 0));

          ctx2d.beginPath();
          for (let p = 0; p < POINTS; p++) {
            const idx = (r * POINTS + p) * STRIDE;
            const x = data[idx];
            const y = data[idx + 1];
            if (p === 0) ctx2d.moveTo(x, y);
            else ctx2d.lineTo(x, y);
          }
          for (let p = POINTS - 1; p >= 0; p--) {
            const idx = (r * POINTS + p) * STRIDE;
            const x = data[idx];
            const yMid = data[idx + 1] - data[idx + 2] * 0.42;
            ctx2d.lineTo(x, yMid);
          }
          ctx2d.closePath();
          ctx2d.fillStyle = coreGrad;
          ctx2d.fill();

          // Haces suaves esporádicos de luz vertical (sin aspecto de rejilla)
          for (let p = 2; p < POINTS - 2; p += 3) {
            const idx = (r * POINTS + p) * STRIDE;
            const x = data[idx];
            const yBase = data[idx + 1];
            const curtainH = data[idx + 2];
            const a = clamp(data[idx + 3], 0, 1);
            if (a < 0.32) continue;
            const rayW = (w / POINTS) * 4.2;
            const rg = ctx2d.createRadialGradient(
              x,
              yBase - curtainH * 0.25,
              1,
              x,
              yBase - curtainH * 0.25,
              rayW
            );
            rg.addColorStop(0, rgba(rgb, (a - 0.28) * 0.16 * intensity));
            rg.addColorStop(1, rgba(rgb, 0));
            ctx2d.fillStyle = rg;
            ctx2d.fillRect(x - rayW, yBase - curtainH, rayW * 2, curtainH + 10);
          }

          // Filo inferior luminoso sedoso de la cortina
          ctx2d.beginPath();
          for (let p = 0; p < POINTS; p++) {
            const idx = (r * POINTS + p) * STRIDE;
            const x = data[idx];
            const y = data[idx + 1];
            if (p === 0) ctx2d.moveTo(x, y);
            else ctx2d.lineTo(x, y);
          }
          ctx2d.strokeStyle = rgba(rgb, 0.32 * intensity);
          ctx2d.lineWidth = 2.6;
          ctx2d.stroke();
        }
        ctx2d.restore();

        // 5. Lago ártico inferior con reflejo sutil de la aurora
        const lakeGrad = ctx2d.createLinearGradient(0, horizonY, 0, h);
        lakeGrad.addColorStop(0, palette.lake);
        lakeGrad.addColorStop(1, '#010307');
        ctx2d.fillStyle = lakeGrad;
        ctx2d.fillRect(0, horizonY, w, h - horizonY);

        const reflectRgb = hexToRgb(palette.ribbons[0]);
        const reflectRgb2 = hexToRgb(palette.ribbons[1]);
        ctx2d.save();
        ctx2d.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 18; i++) {
          const ry = horizonY + 5 + i * ((h - horizonY) / 18);
          const waveX = Math.sin(t * 0.9 + i * 0.7) * 35;
          const rw = w * (0.28 + 0.22 * Math.sin(i * 1.3 + t * 0.5));
          const cx = w * 0.5 + waveX;
          const a = (1 - i / 18) * 0.14 * intensity;
          const rg = ctx2d.createLinearGradient(cx - rw, ry, cx + rw, ry);
          rg.addColorStop(0, rgba(reflectRgb, 0));
          rg.addColorStop(0.5, rgba(i % 2 === 0 ? reflectRgb : reflectRgb2, a));
          rg.addColorStop(1, rgba(reflectRgb, 0));
          ctx2d.fillStyle = rg;
          ctx2d.fillRect(cx - rw, ry, rw * 2, 2.2);
        }
        ctx2d.restore();

        // 6. Silueta de montañas en primer plano del horizonte
        if (mountains.length > 1) {
          ctx2d.fillStyle = '#02060d';
          ctx2d.beginPath();
          ctx2d.moveTo(0, horizonY + 2);
          for (let i = 0; i < mountains.length; i++) {
            ctx2d.lineTo(mountains[i].x, mountains[i].y);
          }
          ctx2d.lineTo(w, horizonY + 2);
          ctx2d.closePath();
          ctx2d.fill();
        }
      }
    };
  }

  // ==========================================================================
  // ESCENA 02: VIAJE ESTELAR (Hiperespacio 3D en Rust WASM + Nebulosas)
  // ==========================================================================

  function createStarfieldScene() {
    const STRIDE = 7;
    const BASE_COUNT = 540;
    let currentCount = BASE_COUNT;
    let fallbackStars = [];
    let lastIntensityBucket = 10;

    function initFallback(count) {
      fallbackStars = [];
      for (let i = 0; i < count; i++) {
        fallbackStars.push({
          x: (Math.random() - 0.5) * 2.6,
          y: (Math.random() - 0.5) * 2.0,
          z: 0.08 + Math.random() * 0.92,
          mul: 0.65 + Math.random() * 0.9,
          col: i % 4
        });
      }
    }

    function syncStarCount(intensity) {
      const bucket = Math.round(intensity * 10);
      if (bucket === lastIntensityBucket && currentCount > 0) return;
      lastIntensityBucket = bucket;
      currentCount = clamp(Math.round(BASE_COUNT * intensity), 260, 880);
      const seed = (Date.now() & 0xfffffff) ^ 0x41a7;
      if (state.wasmReady) {
        state.wasm.init_stars(seed, currentCount);
      } else {
        initFallback(currentCount);
      }
    }

    return {
      id: 'estelar',
      name: 'Viaje Estelar',
      shortName: 'Viaje Estelar',
      subtitle: 'Travesía por el hiperespacio 3D con estelas de velocidad',
      iconSvg:
        '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="2"/><line x1="12" y1="2" x2="12" y2="6"/><line x1="12" y1="18" x2="12" y2="22"/><line x1="4.93" y1="4.93" x2="7.76" y2="7.76"/><line x1="16.24" y1="16.24" x2="19.07" y2="19.07"/><line x1="2" y1="12" x2="6" y2="12"/><line x1="18" y1="12" x2="22" y2="12"/><line x1="4.93" y1="19.07" x2="7.76" y2="16.24"/><line x1="16.24" y1="7.76" x2="19.07" y2="4.93"/></svg>',
      defaultPalette: 'profundo',
      palettes: [
        {
          id: 'profundo',
          label: 'Profundo',
          bg: '#02040a',
          nebulae: ['#0ea5e9', '#14b8a6', '#f59e0b'],
          stars: ['#f8fafc', '#bae6fd', '#99f6e4', '#fde68a']
        },
        {
          id: 'ambar',
          label: 'Ámbar',
          bg: '#060402',
          nebulae: ['#f59e0b', '#ea580c', '#fbbf24'],
          stars: ['#fffbeb', '#fde68a', '#fdba74', '#e2e8f0']
        },
        {
          id: 'glacial',
          label: 'Glacial',
          bg: '#01060d',
          nebulae: ['#0284c7', '#22d3ee', '#38bdf8'],
          stars: ['#ffffff', '#e0f2fe', '#7dd3fc', '#67e8f9']
        },
        {
          id: 'mono',
          label: 'Plata',
          bg: '#020305',
          nebulae: ['#64748b', '#94a3b8', '#475569'],
          stars: ['#ffffff', '#f1f5f9', '#cbd5e1', '#94a3b8']
        }
      ],

      init() {
        lastIntensityBucket = -1;
        syncStarCount(state.intensity);
      },

      resize() {},

      render(ctx2d, dt, elapsed, params) {
        const { width: w, height: h, speed, intensity, palette } = params;
        syncStarCount(intensity);

        // 1. Fondo espacial profundo
        ctx2d.fillStyle = palette.bg;
        ctx2d.fillRect(0, 0, w, h);

        // 2. Nebulosas suaves a la deriva
        ctx2d.save();
        ctx2d.globalCompositeOperation = 'lighter';
        const maxDim = Math.max(w, h);
        for (let i = 0; i < 3; i++) {
          const nx =
            w * (0.28 + i * 0.24) + Math.cos(elapsed * 0.08 * (i + 1) + i * 2) * w * 0.12;
          const ny =
            h * (0.35 + (i % 2) * 0.28) +
            Math.sin(elapsed * 0.07 * (i + 1) + i) * h * 0.12;
          const nr = maxDim * (0.32 + i * 0.07);
          const rgb = hexToRgb(palette.nebulae[i]);
          const ng = ctx2d.createRadialGradient(nx, ny, 0, nx, ny, nr);
          ng.addColorStop(0, rgba(rgb, 0.11));
          ng.addColorStop(0.5, rgba(rgb, 0.04));
          ng.addColorStop(1, rgba(rgb, 0));
          ctx2d.fillStyle = ng;
          ctx2d.fillRect(0, 0, w, h);
        }
        ctx2d.restore();

        // 3. Balanceo sutil de cámara + paralaje suave
        const swayX = Math.sin(elapsed * 0.22) * w * 0.045 - state.smoothPointerX * w * 0.09;
        const swayY = Math.cos(elapsed * 0.17) * h * 0.035 - state.smoothPointerY * h * 0.07;

        const starRgbs = palette.stars.map(hexToRgb);

        ctx2d.lineCap = 'round';

        if (state.wasmReady) {
          const count = state.wasm.step_stars(dt, speed, w, h, swayX, swayY);
          const ptr = state.wasm.get_stars_ptr();
          const buf = new Float32Array(state.wasmMem.buffer, ptr, count * STRIDE);

          for (let i = 0; i < count; i++) {
            const b = i * STRIDE;
            const sx = buf[b];
            const sy = buf[b + 1];
            const px = buf[b + 2];
            const py = buf[b + 3];
            const radius = buf[b + 4];
            const alpha = Math.min(1, buf[b + 5] * 1.18);
            const colIdx = buf[b + 6] | 0;

            if (sx < -20 || sx > w + 20 || sy < -20 || sy > h + 20) continue;
            const rgb = starRgbs[colIdx & 3];

            // Estela de velocidad con contraste nítido
            ctx2d.strokeStyle = rgba(rgb, alpha * 0.82);
            ctx2d.lineWidth = Math.max(0.9, radius * 0.95);
            ctx2d.beginPath();
            ctx2d.moveTo(px, py);
            ctx2d.lineTo(sx, sy);
            ctx2d.stroke();

            // Núcleo luminoso de la estrella
            ctx2d.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(3)})`;
            ctx2d.beginPath();
            ctx2d.arc(sx, sy, radius * 0.82, 0, Math.PI * 2);
            ctx2d.fill();

            // Halo discreto en estrellas cercanas
            if (radius > 1.8) {
              ctx2d.fillStyle = rgba(rgb, alpha * 0.24);
              ctx2d.beginPath();
              ctx2d.arc(sx, sy, radius * 2.8, 0, Math.PI * 2);
              ctx2d.fill();
            }
          }
        } else {
          // Fallback JS equivalente
          const cx = w * 0.5 + swayX;
          const cy = h * 0.5 + swayY;
          const fov = maxDim * 0.62;
          const trailScale = 0.022 + speed * 0.028;

          for (let i = 0; i < fallbackStars.length; i++) {
            const s = fallbackStars[i];
            const dz = dt * speed * 0.36 * s.mul;
            s.z -= dz;
            if (s.z <= 0.025) {
              s.x = (Math.random() - 0.5) * 2.6;
              s.y = (Math.random() - 0.5) * 2.0;
              s.z = 0.94 + Math.random() * 0.06;
            }
            const pz = Math.min(1, s.z + dz + trailScale * s.mul);
            const sx = cx + (s.x * fov) / s.z;
            const sy = cy + (s.y * fov) / s.z;
            const px = cx + (s.x * fov) / pz;
            const py = cy + (s.y * fov) / pz;
            if (sx < -40 || sx > w + 40 || sy < -40 || sy > h + 40) {
              s.z = 0.98;
              continue;
            }
            const close = 1 - s.z;
            const radius = 0.65 + close * close * 2.4;
            const alpha = clamp(close * 0.95 + 0.05, 0, 0.96);
            const rgb = starRgbs[s.col & 3];

            ctx2d.strokeStyle = rgba(rgb, alpha * 0.72);
            ctx2d.lineWidth = Math.max(0.7, radius * 0.85);
            ctx2d.beginPath();
            ctx2d.moveTo(px, py);
            ctx2d.lineTo(sx, sy);
            ctx2d.stroke();

            ctx2d.fillStyle = rgba(rgb, alpha);
            ctx2d.beginPath();
            ctx2d.arc(sx, sy, radius * 0.72, 0, Math.PI * 2);
            ctx2d.fill();
          }
        }
      }
    };
  }

  // ==========================================================================
  // ESCENA 03: LLUVIA DIGITAL (Cascada multicapa con profundidad en Rust WASM)
  // ==========================================================================

  function createRainScene() {
    const GLYPHS =
      'ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜﾝ0123456789+=*<>:/|◈◇○';
    const STRIDE = 6;

    let cellSize = 20;
    let cols = 60;
    let rows = 40;
    let colGlyphGrid = [];
    let fallbackCols = [];
    let lastIntensityBucket = -1;

    function rebuildGrid(w, h, intensity) {
      cellSize = clamp(Math.round(24 - intensity * 4), 14, 24);
      cols = clamp(Math.ceil(w / cellSize), 20, 200);
      rows = Math.ceil(h / cellSize) + 2;
      lastIntensityBucket = Math.round(intensity * 10);

      // Matriz estable de caracteres por columna/fila con mutación sutil
      colGlyphGrid = new Uint8Array(cols * (rows + 4));
      for (let i = 0; i < colGlyphGrid.length; i++) {
        colGlyphGrid[i] = (Math.random() * GLYPHS.length) | 0;
      }

      const seed = (Date.now() & 0xfffffff) ^ 0x9e37;
      if (state.wasmReady) {
        state.wasm.init_rain(seed, cols, rows);
      } else {
        fallbackCols = [];
        for (let i = 0; i < cols; i++) {
          const layer = i % 3 === 0 ? 0 : 1;
          fallbackCols.push({
            y: Math.random() * rows * 2 - rows,
            speed: layer ? 8.5 + Math.random() * 10.5 : 4.5 + Math.random() * 6,
            len: layer ? 10 + Math.random() * 14 : 7 + Math.random() * 9,
            layer,
            glyph: (Math.random() * 64) | 0,
            glow: 0.6 + Math.random() * 0.4
          });
        }
      }
    }

    return {
      id: 'lluvia',
      name: 'Lluvia Digital',
      shortName: 'Lluvia Digital',
      subtitle: 'Cascada de glifos luminosos en dos planos de profundidad',
      iconSvg:
        '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><line x1="6" y1="4" x2="6" y2="14"/><line x1="12" y1="8" x2="12" y2="20"/><line x1="18" y1="3" x2="18" y2="12"/><circle cx="6" cy="17" r="1" fill="currentColor"/><circle cx="18" cy="15" r="1" fill="currentColor"/></svg>',
      defaultPalette: 'fosforo',
      palettes: [
        {
          id: 'fosforo',
          label: 'Fósforo',
          bg: '#020906',
          head: '#ecfdf5',
          primary: '#10f5a0',
          secondary: '#059669'
        },
        {
          id: 'ambar',
          label: 'Ámbar',
          bg: '#090602',
          head: '#fffbeb',
          primary: '#fbbf24',
          secondary: '#b45309'
        },
        {
          id: 'cian',
          label: 'Cian',
          bg: '#02080d',
          head: '#f0f9ff',
          primary: '#22d3ee',
          secondary: '#0369a1'
        },
        {
          id: 'plata',
          label: 'Plata',
          bg: '#040507',
          head: '#ffffff',
          primary: '#cbd5e1',
          secondary: '#475569'
        }
      ],

      init(w, h) {
        rebuildGrid(w, h, state.intensity);
      },

      resize(w, h) {
        rebuildGrid(w, h, state.intensity);
      },

      render(ctx2d, dt, elapsed, params) {
        const { width: w, height: h, speed, intensity, palette } = params;
        if (Math.round(intensity * 10) !== lastIntensityBucket) {
          rebuildGrid(w, h, intensity);
        }

        // Fondo limpio
        ctx2d.fillStyle = palette.bg;
        ctx2d.fillRect(0, 0, w, h);

        // Mutar suavemente unos pocos glifos por fotograma para que el código "respire"
        const mutations = Math.max(4, Math.floor(cols * 0.16));
        for (let m = 0; m < mutations; m++) {
          const pos = (Math.random() * colGlyphGrid.length) | 0;
          colGlyphGrid[pos] = (Math.random() * GLYPHS.length) | 0;
        }

        const primaryRgb = hexToRgb(palette.primary);
        const secondaryRgb = hexToRgb(palette.secondary);
        const headRgb = hexToRgb(palette.head);

        ctx2d.textAlign = 'center';
        ctx2d.textBaseline = 'top';

        let buf = null;
        let count = cols;
        if (state.wasmReady) {
          count = state.wasm.step_rain(dt, speed, rows);
          const ptr = state.wasm.get_rain_ptr();
          buf = new Float32Array(state.wasmMem.buffer, ptr, count * STRIDE);
        } else {
          for (let i = 0; i < fallbackCols.length; i++) {
            const c = fallbackCols[i];
            c.y += dt * c.speed * speed;
            if (c.y - c.len > rows + 2) {
              c.y = -c.len - Math.random() * 10;
            }
          }
        }

        // Dibujamos en 2 pasadas: primero fondo (layer 0), luego primer plano (layer 1)
        for (let pass = 0; pass < 2; pass++) {
          const isFront = pass === 1;
          const fontSize = isFront ? Math.round(cellSize * 0.86) : Math.round(cellSize * 0.68);
          ctx2d.font = `${isFront ? 600 : 500} ${fontSize}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;

          for (let i = 0; i < count; i++) {
            let yHead, trailLen, layer, glow;
            if (buf) {
              const b = i * STRIDE;
              yHead = buf[b];
              trailLen = buf[b + 2];
              layer = buf[b + 3] > 0.5 ? 1 : 0;
              glow = buf[b + 5];
            } else {
              const c = fallbackCols[i];
              yHead = c.y;
              trailLen = c.len;
              layer = c.layer;
              glow = c.glow;
            }

            if (layer !== pass) continue;

            const headRow = Math.floor(yHead);
            const lenInt = Math.ceil(trailLen);
            const x = i * cellSize + cellSize * 0.5;
            const strideRows = rows + 4;

            for (let k = 0; k <= lenInt; k++) {
              const r = headRow - k;
              if (r < -1 || r > rows) continue;

              const py = r * cellSize;
              const fade = 1 - k / (trailLen + 0.01);
              if (fade <= 0.02) continue;

              const gIdx = colGlyphGrid[i * strideRows + ((r % strideRows) + strideRows) % strideRows];
              const ch = GLYPHS[gIdx % GLYPHS.length];

              if (k === 0) {
                const headAlpha = (isFront ? 0.96 : 0.45) * glow;
                if (isFront) {
                  // Resplandor focal suave en la cabeza
                  const rad = cellSize * 1.1;
                  const rg = ctx2d.createRadialGradient(
                    x,
                    py + fontSize * 0.5,
                    1,
                    x,
                    py + fontSize * 0.5,
                    rad
                  );
                  rg.addColorStop(0, rgba(primaryRgb, 0.28 * glow));
                  rg.addColorStop(1, rgba(primaryRgb, 0));
                  ctx2d.fillStyle = rg;
                  ctx2d.fillRect(x - rad, py + fontSize * 0.5 - rad, rad * 2, rad * 2);
                }
                ctx2d.fillStyle = rgba(headRgb, headAlpha);
              } else if (k <= 2) {
                ctx2d.fillStyle = rgba(primaryRgb, (isFront ? 0.85 : 0.36) * fade * glow);
              } else {
                const tailAlpha = fade * fade * (isFront ? 0.68 : 0.26) * glow;
                const col = k < trailLen * 0.45 ? primaryRgb : secondaryRgb;
                ctx2d.fillStyle = rgba(col, tailAlpha);
              }

              ctx2d.fillText(ch, x, py);
            }
          }
        }

        // Textura ultra-sutil de líneas horizontales CRT para profundidad táctil
        ctx2d.fillStyle = 'rgba(0, 0, 0, 0.14)';
        for (let y = 0; y < h; y += 4) {
          ctx2d.fillRect(0, y, w, 1);
        }
      }
    };
  }

  // ==========================================================================
  // ESCENA 04: ABISMO VIVO (Medusas bioluminiscentes + Plancton + Rayos de luz)
  // ==========================================================================

  function createAbyssScene() {
    const J_STRIDE = 9;
    const P_STRIDE = 5;
    let jellyCount = 11;
    let planktonCount = 130;
    let fallbackJellies = [];
    let fallbackPlankton = [];
    let lastIntensityBucket = -1;

    function initAbyssEntities(w, h, intensity) {
      jellyCount = clamp(Math.round(10 * intensity), 6, 16);
      planktonCount = clamp(Math.round(115 * intensity), 60, 180);
      lastIntensityBucket = Math.round(intensity * 10);

      const seed = (Date.now() & 0xfffffff) ^ 0x51a3;
      if (state.wasmReady) {
        state.wasm.init_abyss(seed, jellyCount, planktonCount, w, h);
      } else {
        fallbackJellies = [];
        for (let i = 0; i < jellyCount; i++) {
          const depth = 0.32 + (i / jellyCount) * 0.68;
          fallbackJellies.push({
            x: w * (0.08 + Math.random() * 0.84),
            y: h * (0.08 + Math.random() * 0.96),
            vx: (Math.random() - 0.5) * 16 * depth,
            vy: -(10 + Math.random() * 14) * depth,
            r: (22 + depth * 36) * (0.86 + Math.random() * 0.3),
            phase: Math.random() * Math.PI * 2,
            pulseSpd: 1.45 + Math.random() * 0.9,
            depth,
            tilt: 0
          });
        }
        fallbackPlankton = [];
        for (let i = 0; i < planktonCount; i++) {
          const depth = 0.2 + Math.random() * 0.8;
          fallbackPlankton.push({
            x: Math.random() * w,
            y: Math.random() * h,
            size: 0.7 + depth * 2.2,
            phase: Math.random() * Math.PI * 2,
            depth
          });
        }
      }
    }

    function drawJellyfish(ctx2d, x, y, r, phase, depth, tilt, elapsed, pal) {
      const pulse = Math.sin(phase);
      const bellW = r * (1.06 - pulse * 0.14);
      const bellH = r * (0.76 + pulse * 0.13);
      const alphaScale = 0.32 + depth * 0.65;

      const mainRgb = hexToRgb(pal.main);
      const coreRgb = hexToRgb(pal.core);
      const accentRgb = hexToRgb(pal.accent);

      ctx2d.save();
      ctx2d.translate(x, y);
      ctx2d.rotate(tilt);

      // 1. Halo bioluminiscente ambiental
      const halo = ctx2d.createRadialGradient(0, -bellH * 0.15, r * 0.1, 0, 0, r * 2.3);
      halo.addColorStop(0, rgba(mainRgb, 0.2 * alphaScale));
      halo.addColorStop(0.55, rgba(accentRgb, 0.06 * alphaScale));
      halo.addColorStop(1, rgba(mainRgb, 0));
      ctx2d.fillStyle = halo;
      ctx2d.beginPath();
      ctx2d.arc(0, 0, r * 2.3, 0, Math.PI * 2);
      ctx2d.fill();

      // 2. Tentáculos ondulantes con desfase orgánico
      const tentacles = 7;
      for (let t = 0; t < tentacles; t++) {
        const u = (t / (tentacles - 1)) * 2 - 1; // -1..1
        const startX = u * bellW * 0.74;
        const startY = bellH * 0.12;
        const len = r * (2.15 + (1 - Math.abs(u)) * 1.15);
        const segs = 12;

        ctx2d.beginPath();
        ctx2d.moveTo(startX, startY);
        for (let s = 1; s <= segs; s++) {
          const f = s / segs;
          const sway =
            Math.sin(phase - f * 3.4 + t * 0.85 + elapsed * 0.6) *
            (bellW * 0.24 * f);
          const tx = startX * (1 - f * 0.28) + sway;
          const ty = startY + f * len;
          ctx2d.lineTo(tx, ty);
        }

        const tGrad = ctx2d.createLinearGradient(0, startY, 0, startY + len);
        tGrad.addColorStop(0, rgba(coreRgb, 0.55 * alphaScale));
        tGrad.addColorStop(0.45, rgba(mainRgb, 0.34 * alphaScale));
        tGrad.addColorStop(1, rgba(accentRgb, 0));
        ctx2d.strokeStyle = tGrad;
        ctx2d.lineWidth = Math.max(0.8, (1.9 - Math.abs(u) * 0.7) * depth);
        ctx2d.stroke();
      }

      // 3. Campana translúcida (cúpula orgánica)
      ctx2d.beginPath();
      ctx2d.moveTo(-bellW, bellH * 0.14);
      ctx2d.bezierCurveTo(
        -bellW * 1.04,
        -bellH * 1.08,
        bellW * 1.04,
        -bellH * 1.08,
        bellW,
        bellH * 0.14
      );
      // Borde inferior festoneado suavemente
      const lobes = 4;
      const lobeW = (bellW * 2) / lobes;
      for (let l = lobes - 1; l >= 0; l--) {
        const x1 = -bellW + l * lobeW;
        const xm = x1 + lobeW * 0.5;
        ctx2d.quadraticCurveTo(xm, bellH * 0.28 - pulse * 3, x1, bellH * 0.14);
      }
      ctx2d.closePath();

      const bellGrad = ctx2d.createRadialGradient(
        0,
        -bellH * 0.35,
        bellW * 0.08,
        0,
        -bellH * 0.1,
        bellW * 1.12
      );
      bellGrad.addColorStop(0, rgba(coreRgb, 0.72 * alphaScale));
      bellGrad.addColorStop(0.55, rgba(mainRgb, 0.36 * alphaScale));
      bellGrad.addColorStop(1, rgba(accentRgb, 0.12 * alphaScale));
      ctx2d.fillStyle = bellGrad;
      ctx2d.fill();

      // Filo brillante de la campana
      ctx2d.strokeStyle = rgba(coreRgb, 0.62 * alphaScale);
      ctx2d.lineWidth = Math.max(1, 1.5 * depth);
      ctx2d.stroke();

      // Nervios internos luminosos
      ctx2d.strokeStyle = rgba(coreRgb, 0.26 * alphaScale);
      ctx2d.lineWidth = 1;
      for (let rib = -2; rib <= 2; rib++) {
        ctx2d.beginPath();
        ctx2d.moveTo(0, -bellH * 0.65);
        ctx2d.quadraticCurveTo(
          rib * bellW * 0.28,
          -bellH * 0.25,
          rib * bellW * 0.36,
          bellH * 0.12
        );
        ctx2d.stroke();
      }

      ctx2d.restore();
    }

    return {
      id: 'abismo',
      name: 'Abismo Vivo',
      shortName: 'Abismo Vivo',
      subtitle: 'Medusas bioluminiscentes, plancton y rayos de luz submarina',
      iconSvg:
        '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M5 11a7 7 0 0 1 14 0c0 1.2-.8 2-2 2H7c-1.2 0-2-.8-2-2z"/><path d="M8 13c0 3-1 5-1 7"/><path d="M12 13c0 3 1 5 0 8"/><path d="M16 13c0 3 1 5 1 7"/></svg>',
      defaultPalette: 'biolumen',
      palettes: [
        {
          id: 'biolumen',
          label: 'Biolumen',
          water: ['#031526', '#020a16', '#010409'],
          rays: '#38bdf8',
          main: '#06b6d4',
          core: '#cffafe',
          accent: '#2dd4bf',
          plankton: '#67e8f9'
        },
        {
          id: 'coral',
          label: 'Coral',
          water: ['#160912', '#0a050c', '#030206'],
          rays: '#fb923c',
          main: '#fb7185',
          core: '#fef3c7',
          accent: '#f59e0b',
          plankton: '#fdba74'
        },
        {
          id: 'jade',
          label: 'Jade',
          water: ['#031817', '#020c0c', '#010506'],
          rays: '#34d399',
          main: '#10b981',
          core: '#d1fae5',
          accent: '#22d3ee',
          plankton: '#6ee7b7'
        },
        {
          id: 'polar',
          label: 'Polar',
          water: ['#041322', '#020812', '#010308'],
          rays: '#bae6fd',
          main: '#60a5fa',
          core: '#f8fafc',
          accent: '#93c5fd',
          plankton: '#e0f2fe'
        }
      ],

      init(w, h) {
        initAbyssEntities(w, h, state.intensity);
      },

      resize(w, h) {
        initAbyssEntities(w, h, state.intensity);
      },

      render(ctx2d, dt, elapsed, params) {
        const { width: w, height: h, speed, intensity, palette } = params;
        if (Math.round(intensity * 10) !== lastIntensityBucket) {
          initAbyssEntities(w, h, intensity);
        }

        // 1. Degradado abisal
        const waterGrad = ctx2d.createLinearGradient(0, 0, 0, h);
        waterGrad.addColorStop(0, palette.water[0]);
        waterGrad.addColorStop(0.5, palette.water[1]);
        waterGrad.addColorStop(1, palette.water[2]);
        ctx2d.fillStyle = waterGrad;
        ctx2d.fillRect(0, 0, w, h);

        // 2. Rayos de luz volumétricos descendiendo desde la superficie
        const rayRgb = hexToRgb(palette.rays);
        ctx2d.save();
        ctx2d.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 5; i++) {
          const baseX = w * (0.14 + i * 0.19) + Math.sin(elapsed * 0.22 + i * 1.4) * 45;
          const topW = 34 + (i % 3) * 18;
          const botW = topW * 3.4;
          const drift = 90 + Math.sin(elapsed * 0.16 + i) * 35;
          const rayH = h * (0.72 + (i % 2) * 0.18);
          const a = (0.042 + 0.025 * Math.sin(elapsed * 0.4 + i * 2.1)) * intensity;

          const rg = ctx2d.createLinearGradient(baseX, 0, baseX + drift * 0.6, rayH);
          rg.addColorStop(0, rgba(rayRgb, a));
          rg.addColorStop(0.6, rgba(rayRgb, a * 0.35));
          rg.addColorStop(1, rgba(rayRgb, 0));

          ctx2d.fillStyle = rg;
          ctx2d.beginPath();
          ctx2d.moveTo(baseX - topW * 0.5, 0);
          ctx2d.lineTo(baseX + topW * 0.5, 0);
          ctx2d.lineTo(baseX + drift + botW * 0.5, rayH);
          ctx2d.lineTo(baseX + drift - botW * 0.5, rayH);
          ctx2d.closePath();
          ctx2d.fill();
        }
        ctx2d.restore();

        // 3. Actualizar simulación física en Rust WASM (o fallback JS)
        const planktonRgb = hexToRgb(palette.plankton);
        if (state.wasmReady) {
          const jc = state.wasm.step_abyss(dt, speed, w, h, elapsed);
          const jPtr = state.wasm.get_jellies_ptr();
          const pPtr = state.wasm.get_plankton_ptr();
          const jBuf = new Float32Array(state.wasmMem.buffer, jPtr, jc * J_STRIDE);
          const pBuf = new Float32Array(
            state.wasmMem.buffer,
            pPtr,
            planktonCount * P_STRIDE
          );

          // Plancton flotante
          for (let i = 0; i < planktonCount; i++) {
            const b = i * P_STRIDE;
            const px = pBuf[b];
            const py = pBuf[b + 1];
            const sz = pBuf[b + 2];
            const ph = pBuf[b + 3];
            const dp = pBuf[b + 4];
            const tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(ph));
            ctx2d.fillStyle = rgba(planktonRgb, tw * (0.2 + dp * 0.55));
            ctx2d.beginPath();
            ctx2d.arc(px, py, sz, 0, Math.PI * 2);
            ctx2d.fill();
          }

          // Medusas ordenadas por profundidad (ya inicializadas de menor a mayor depth)
          for (let i = 0; i < jc; i++) {
            const b = i * J_STRIDE;
            drawJellyfish(
              ctx2d,
              jBuf[b] + state.smoothPointerX * 26 * jBuf[b + 7],
              jBuf[b + 1] + state.smoothPointerY * 18 * jBuf[b + 7],
              jBuf[b + 4],
              jBuf[b + 5],
              jBuf[b + 7],
              jBuf[b + 8],
              elapsed,
              palette
            );
          }
        } else {
          const effDt = dt * speed;
          for (let i = 0; i < fallbackPlankton.length; i++) {
            const p = fallbackPlankton[i];
            p.phase += effDt * (1.2 + p.depth * 0.8);
            p.x += Math.sin(p.phase + elapsed * 0.25) * 9 * p.depth * effDt;
            p.y -= (6 + p.depth * 14) * effDt;
            if (p.y < -12) {
              p.y = h + 12;
              p.x = Math.random() * w;
            }
            const tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(p.phase));
            ctx2d.fillStyle = rgba(planktonRgb, tw * (0.2 + p.depth * 0.55));
            ctx2d.beginPath();
            ctx2d.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            ctx2d.fill();
          }

          for (let i = 0; i < fallbackJellies.length; i++) {
            const j = fallbackJellies[i];
            j.phase += effDt * j.pulseSpd;
            const pulse = Math.sin(j.phase);
            const thrust = pulse > 0 ? pulse * pulse : 0;
            const drift = Math.sin(elapsed * 0.35 + i * 1.4) * 16 * j.depth;
            j.vx += (drift - j.vx) * effDt * 0.9;
            j.vy += (-(9 + thrust * 34) * j.depth - j.vy) * effDt * 1.8;
            j.x += j.vx * effDt;
            j.y += j.vy * effDt;
            if (j.y < -j.r * 3.8) {
              j.y = h + j.r * 1.6;
              j.x = w * (0.08 + Math.random() * 0.84);
            }
            j.tilt = clamp(j.vx * 0.014, -0.32, 0.32);
            drawJellyfish(
              ctx2d,
              j.x + state.smoothPointerX * 26 * j.depth,
              j.y + state.smoothPointerY * 18 * j.depth,
              j.r,
              j.phase,
              j.depth,
              j.tilt,
              elapsed,
              palette
            );
          }
        }
      }
    };
  }

  // ==========================================================================
  // REGISTRO EXTENSIBLE DE SALVAPANTALLAS
  // Para añadir nuevas opciones en el futuro, basta con añadir una entrada aquí
  // ==========================================================================

  const SCENE_REGISTRY = [
    createAuroraScene(),
    createStarfieldScene(),
    createRainScene(),
    createAbyssScene()
  ];

  // ==========================================================================
  // CONSTRUCCIÓN DINÁMICA DEL DOCK Y CONTROLES
  // ==========================================================================

  function renderSceneSelector() {
    sceneListEl.innerHTML = '';
    SCENE_REGISTRY.forEach((scene, index) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'scene-card-btn' + (index === state.sceneIndex ? ' active' : '');
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', index === state.sceneIndex ? 'true' : 'false');
      btn.dataset.index = String(index);

      const numStr = String(index + 1).padStart(2, '0');
      btn.innerHTML = `
        <span class="scene-icon-wrap">${scene.iconSvg}</span>
        <span class="scene-meta">
          <span class="scene-num">${numStr}</span>
          <span class="scene-name">${scene.shortName}</span>
        </span>
      `;

      btn.addEventListener('click', () => {
        switchScene(index, true);
      });

      sceneListEl.appendChild(btn);
    });
  }

  function renderPaletteSelector() {
    const scene = getActiveScene();
    const activePal = getActivePalette(scene);
    paletteGroupEl.innerHTML = '';

    scene.palettes.forEach((pal) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'seg-btn' + (pal.id === activePal.id ? ' active' : '');
      btn.textContent = pal.label;
      btn.addEventListener('click', () => {
        state.palettesByScene[scene.id] = pal.id;
        renderPaletteSelector();
        savePreferences();
        wakeUI();
      });
      paletteGroupEl.appendChild(btn);
    });
  }

  function syncDockState() {
    const buttons = sceneListEl.querySelectorAll('.scene-card-btn');
    buttons.forEach((btn, idx) => {
      const active = idx === state.sceneIndex;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });

    renderPaletteSelector();

    speedSlider.value = String(state.speed);
    speedValueEl.textContent = `${state.speed.toFixed(1)}×`;

    intensitySlider.value = String(state.intensity);
    intensityValueEl.textContent = formatIntensity(state.intensity);

    carouselGroupEl.querySelectorAll('.seg-btn').forEach((btn) => {
      const secs = Number(btn.dataset.interval);
      btn.classList.toggle('active', secs === state.carouselSeconds);
    });

    cornerClock.classList.toggle('hidden', !state.showClock);
    clockToggleBtn.classList.toggle('active', state.showClock);

    pauseIcon.classList.toggle('hidden', state.paused);
    playIcon.classList.toggle('hidden', !state.paused);
    pauseBtn.classList.toggle('active', state.paused);
  }

  function formatIntensity(val) {
    if (val <= 0.7) return 'Suave';
    if (val <= 1.15) return 'Normal';
    if (val <= 1.4) return 'Alta';
    return 'Máxima';
  }

  // ==========================================================================
  // CAMBIO DE ESCENA CON TRANSICIÓN SUAVE Y AVISO FLOTANTE
  // ==========================================================================

  let toastTimer = null;

  function showSceneToast(index) {
    const scene = SCENE_REGISTRY[index];
    toastIndex.textContent = String(index + 1).padStart(2, '0');
    toastTitle.textContent = scene.name;
    toastSubtitle.textContent = scene.subtitle;
    sceneToast.classList.add('visible');

    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      sceneToast.classList.remove('visible');
    }, 2500);
  }

  function switchScene(targetIndex, withToast = true) {
    const total = SCENE_REGISTRY.length;
    const nextIdx = ((targetIndex % total) + total) % total;
    if (nextIdx === state.sceneIndex && !state.isTransitioning) {
      if (withToast) showSceneToast(nextIdx);
      return;
    }

    state.isTransitioning = true;
    transitionVeil.classList.add('active');

    setTimeout(() => {
      state.sceneIndex = nextIdx;
      state.carouselElapsed = 0;
      carouselProgressEl.style.width = '0%';

      const scene = getActiveScene();
      scene.init(state.width, state.height);
      syncDockState();
      savePreferences();

      if (window.history && window.history.replaceState) {
        window.history.replaceState(null, '', `#${scene.id}`);
      }

      if (withToast) showSceneToast(nextIdx);

      requestAnimationFrame(() => {
        transitionVeil.classList.remove('active');
        state.isTransitioning = false;
      });
    }, 240);
  }

  // ==========================================================================
  // PANTALLA COMPLETA, WAKE LOCK Y AUTO-OCULTACIÓN DEL HUD
  // ==========================================================================

  let idleTimer = null;
  const IDLE_MS = 3500;

  function scheduleIdleHide() {
    if (idleTimer) clearTimeout(idleTimer);
    if (state.uiHover) return;
    idleTimer = setTimeout(() => {
      if (!state.uiHover) {
        document.body.classList.add('ui-idle');
      }
    }, IDLE_MS);
  }

  function wakeUI() {
    document.body.classList.remove('ui-idle');
    scheduleIdleHide();
  }

  function hideUINow() {
    if (idleTimer) clearTimeout(idleTimer);
    state.uiHover = false;
    document.body.classList.add('ui-idle');
  }

  function isFullscreen() {
    return Boolean(
      document.fullscreenElement ||
        document.webkitFullscreenElement ||
        document.mozFullScreenElement
    );
  }

  function updateFullscreenUI() {
    const fs = isFullscreen();
    fsEnterIcon.classList.toggle('hidden', fs);
    fsExitIcon.classList.toggle('hidden', !fs);
    fullscreenLabel.textContent = fs ? 'Salir' : 'Pantalla completa';
  }

  function toggleFullscreen() {
    if (!isFullscreen()) {
      const el = document.documentElement;
      const req =
        el.requestFullscreen ||
        el.webkitRequestFullscreen ||
        el.mozRequestFullScreen ||
        el.msRequestFullscreen;
      if (req) {
        Promise.resolve(req.call(el)).catch(() => {});
      }
    } else {
      const exit =
        document.exitFullscreen ||
        document.webkitExitFullscreen ||
        document.mozCancelFullScreen ||
        document.msExitFullscreen;
      if (exit) {
        Promise.resolve(exit.call(document)).catch(() => {});
      }
    }
  }

  async function requestWakeLock() {
    if (!('wakeLock' in navigator)) return;
    try {
      state.wakeLock = await navigator.wakeLock.request('screen');
      wakeBadgeEl.classList.remove('hidden');
      state.wakeLock.addEventListener('release', () => {
        wakeBadgeEl.classList.add('hidden');
      });
    } catch (_) {
      wakeBadgeEl.classList.add('hidden');
    }
  }

  // ==========================================================================
  // RELOJ DISCRETO EN ESQUINA
  // ==========================================================================

  const DATE_FMT = { weekday: 'short', day: 'numeric', month: 'short' };

  function updateCornerClock() {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    cornerClockTime.textContent = `${hh}:${mm}`;
    cornerClockDate.textContent = now.toLocaleDateString('es-ES', DATE_FMT);
  }

  // ==========================================================================
  // REDIMENSIONADO Y EVENTOS
  // ==========================================================================

  function resize() {
    state.dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    state.width = window.innerWidth;
    state.height = window.innerHeight;
    canvas.width = Math.floor(state.width * state.dpr);
    canvas.height = Math.floor(state.height * state.dpr);
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    getActiveScene().resize(state.width, state.height);
  }

  function bindEvents() {
    window.addEventListener('resize', resize);

    // Movimiento de ratón con umbral mínimo para evitar micro-jitter
    let lastMouseX = -1;
    let lastMouseY = -1;
    window.addEventListener('mousemove', (e) => {
      state.pointerX = (e.clientX / Math.max(1, state.width)) * 2 - 1;
      state.pointerY = (e.clientY / Math.max(1, state.height)) * 2 - 1;
      if (
        lastMouseX < 0 ||
        Math.hypot(e.clientX - lastMouseX, e.clientY - lastMouseY) > 6
      ) {
        lastMouseX = e.clientX;
        lastMouseY = e.clientY;
        wakeUI();
      }
    });

    // Mantener HUD visible mientras el cursor está encima de los controles
    [topbar, controlDock].forEach((el) => {
      el.addEventListener('mouseenter', () => {
        state.uiHover = true;
        if (idleTimer) clearTimeout(idleTimer);
        document.body.classList.remove('ui-idle');
      });
      el.addEventListener('mouseleave', () => {
        state.uiHover = false;
        scheduleIdleHide();
      });
    });

    // Doble clic en el lienzo -> Pantalla completa
    canvas.addEventListener('dblclick', () => {
      toggleFullscreen();
    });

    // Tocar lienzo en móvil: despertar HUD o deslizar izquierda/derecha para cambiar escena
    let touchStartX = 0;
    let touchStartY = 0;
    canvas.addEventListener(
      'touchstart',
      (e) => {
        if (e.touches.length === 1) {
          touchStartX = e.touches[0].clientX;
          touchStartY = e.touches[0].clientY;
        }
        wakeUI();
      },
      { passive: true }
    );

    canvas.addEventListener(
      'touchend',
      (e) => {
        if (!e.changedTouches.length) return;
        const dx = e.changedTouches[0].clientX - touchStartX;
        const dy = e.changedTouches[0].clientY - touchStartY;
        if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.4) {
          switchScene(state.sceneIndex + (dx < 0 ? 1 : -1), true);
        }
      },
      { passive: true }
    );

    // Botones de cabecera
    fullscreenBtn.addEventListener('click', toggleFullscreen);
    document.addEventListener('fullscreenchange', updateFullscreenUI);
    document.addEventListener('webkitfullscreenchange', updateFullscreenUI);

    pauseBtn.addEventListener('click', () => {
      state.paused = !state.paused;
      syncDockState();
      wakeUI();
    });

    clockToggleBtn.addEventListener('click', () => {
      state.showClock = !state.showClock;
      syncDockState();
      savePreferences();
      wakeUI();
    });

    hideHudBtn.addEventListener('click', () => {
      hideUINow();
    });

    // Flechas anterior/siguiente
    prevSceneBtn.addEventListener('click', () => {
      switchScene(state.sceneIndex - 1, true);
      wakeUI();
    });

    nextSceneBtn.addEventListener('click', () => {
      switchScene(state.sceneIndex + 1, true);
      wakeUI();
    });

    // Sliders
    speedSlider.addEventListener('input', (e) => {
      state.speed = parseFloat(e.target.value);
      speedValueEl.textContent = `${state.speed.toFixed(1)}×`;
      savePreferences();
      wakeUI();
    });

    intensitySlider.addEventListener('input', (e) => {
      state.intensity = parseFloat(e.target.value);
      intensityValueEl.textContent = formatIntensity(state.intensity);
      savePreferences();
      wakeUI();
    });

    // Carrusel automático
    carouselGroupEl.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.carouselSeconds = Number(btn.dataset.interval);
        state.carouselElapsed = 0;
        carouselProgressEl.style.width = '0%';
        syncDockState();
        savePreferences();
        wakeUI();
      });
    });

    // Atajos de teclado
    window.addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) {
        if (e.key === 'Escape') e.target.blur();
        return;
      }

      const key = e.key.toLowerCase();

      if (key >= '1' && key <= '9') {
        const idx = parseInt(key, 10) - 1;
        if (idx < SCENE_REGISTRY.length) {
          switchScene(idx, true);
          wakeUI();
        }
        return;
      }

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        switchScene(state.sceneIndex + 1, true);
        wakeUI();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        switchScene(state.sceneIndex - 1, true);
        wakeUI();
      } else if (e.key === ' ') {
        e.preventDefault();
        state.paused = !state.paused;
        syncDockState();
        wakeUI();
      } else if (key === 'f') {
        toggleFullscreen();
      } else if (key === 'c') {
        state.showClock = !state.showClock;
        syncDockState();
        savePreferences();
        wakeUI();
      } else if (key === 'h') {
        if (document.body.classList.contains('ui-idle')) wakeUI();
        else hideUINow();
      } else if (key === 'r') {
        const intervals = [0, 30, 60, 180];
        const nextPos = (intervals.indexOf(state.carouselSeconds) + 1) % intervals.length;
        state.carouselSeconds = intervals[nextPos];
        state.carouselElapsed = 0;
        carouselProgressEl.style.width = '0%';
        syncDockState();
        savePreferences();
        wakeUI();
      }
    });

    // Re-adquirir Wake Lock al volver a la pestaña
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        requestWakeLock();
      }
    });
  }

  // ==========================================================================
  // BUCLE PRINCIPAL DE RENDERIZADO
  // ==========================================================================

  let lastFrameTime = performance.now();
  let fpsFrames = 0;
  let fpsLastCheck = performance.now();

  function frame(now) {
    requestAnimationFrame(frame);

    const rawDt = (now - lastFrameTime) * 0.001;
    lastFrameTime = now;
    const dt = clamp(rawDt, 0.001, 0.05);

    // Contador FPS
    fpsFrames++;
    if (now - fpsLastCheck >= 600) {
      const fps = Math.round((fpsFrames * 1000) / (now - fpsLastCheck));
      fpsValueEl.textContent = String(fps);
      fpsFrames = 0;
      fpsLastCheck = now;
    }

    // Suavizado del puntero para paralaje orgánico
    state.smoothPointerX += (state.pointerX - state.smoothPointerX) * Math.min(1, dt * 3.5);
    state.smoothPointerY += (state.pointerY - state.smoothPointerY) * Math.min(1, dt * 3.5);

    if (!state.paused) {
      state.elapsed += dt;

      // Avance del carrusel automático
      if (state.carouselSeconds > 0 && !state.isTransitioning) {
        state.carouselElapsed += dt;
        const pct = Math.min(100, (state.carouselElapsed / state.carouselSeconds) * 100);
        carouselProgressEl.style.width = `${pct.toFixed(1)}%`;
        if (state.carouselElapsed >= state.carouselSeconds) {
          switchScene(state.sceneIndex + 1, true);
        }
      }

      const scene = getActiveScene();
      const palette = getActivePalette(scene);
      scene.render(ctx, dt, state.elapsed, {
        width: state.width,
        height: state.height,
        speed: state.speed,
        intensity: state.intensity,
        palette
      });
    }
  }

  // ==========================================================================
  // CARGA DEL MOTOR RUST WASM E INICIO
  // ==========================================================================

  async function loadWasmEngine() {
    try {
      const resp = await fetch('engine.wasm');
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      let result;
      if (WebAssembly.instantiateStreaming) {
        try {
          result = await WebAssembly.instantiateStreaming(resp.clone(), {});
        } catch (_) {
          const bytes = await resp.arrayBuffer();
          result = await WebAssembly.instantiate(bytes, {});
        }
      } else {
        const bytes = await resp.arrayBuffer();
        result = await WebAssembly.instantiate(bytes, {});
      }
      state.wasm = result.instance.exports;
      state.wasmMem = result.instance.exports.memory;
      state.wasmReady = true;
      engineBadgeEl.textContent = 'WASM 11 KB';
    } catch (_) {
      state.wasmReady = false;
      engineBadgeEl.textContent = 'JS Canvas';
    }
  }

  async function bootstrap() {
    loadPreferences();

    // Permitir abrir una escena concreta por hash (#aurora, #estelar, #lluvia, #abismo)
    const hashId = window.location.hash.replace('#', '').trim().toLowerCase();
    if (hashId) {
      const hashIdx = SCENE_REGISTRY.findIndex((s) => s.id === hashId);
      if (hashIdx >= 0) state.sceneIndex = hashIdx;
    }

    await loadWasmEngine();

    renderSceneSelector();
    syncDockState();
    resize();
    getActiveScene().init(state.width, state.height);

    updateCornerClock();
    setInterval(updateCornerClock, 1000);

    bindEvents();
    requestWakeLock();
    showSceneToast(state.sceneIndex);
    scheduleIdleHide();

    lastFrameTime = performance.now();
    requestAnimationFrame(frame);
  }

  bootstrap();
})();
