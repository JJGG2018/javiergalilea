/**
 * Subproyecto #16: Salvapantallas — Motor Principal & Registro Modular
 * javiergalilea.es/pr_salvapantallas/
 *
 * Arquitectura orientada a prácticas:
 *  - Cada escena vive en `scenes/<nombre>.js` y se registra con:
 *      window.Salvapantallas.register({ id, name, shortName, subtitle, ... })
 *  - El dock, los atajos 1–9, los #hash y el carrusel se construyen solos.
 */

(function (global) {
  'use strict';

  const SCENE_REGISTRY = [];

  // ==========================================================================
  // UTILIDADES COMPARTIDAS PARA TODAS LAS ESCENAS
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

  function register(scene) {
    if (!scene || !scene.id || typeof scene.render !== 'function') {
      console.warn('[Salvapantallas] Escena inválida al registrar:', scene);
      return;
    }
    SCENE_REGISTRY.push(scene);
  }

  // Exponer API limpia para los archivos en scenes/*.js
  global.Salvapantallas = {
    register,
    getScenes: () => SCENE_REGISTRY.slice(),
    utils: { clamp, hexToRgb, rgba }
  };

  // ==========================================================================
  // ARRANQUE DEL REPRODUCTOR PANTALLA COMPLETA
  // ==========================================================================

  function bootstrap() {
    if (!SCENE_REGISTRY.length) {
      console.error('[Salvapantallas] No se ha registrado ninguna escena en scenes/.');
      return;
    }

    // Referencias DOM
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
    const maxKeyHintEl = document.getElementById('maxKeyHint');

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

    const STORAGE_KEY = 'jg_salvapantallas_v2';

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
      pointerX: 0,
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

    function getActiveScene() {
      return SCENE_REGISTRY[state.sceneIndex];
    }

    function getActivePalette(scene) {
      const chosenId = state.palettesByScene[scene.id] || scene.defaultPalette;
      return scene.palettes.find((p) => p.id === chosenId) || scene.palettes[0];
    }

    function getRuntimeContext() {
      return {
        wasm: state.wasm,
        wasmMem: state.wasmMem,
        wasmReady: state.wasmReady,
        intensity: state.intensity,
        speed: state.speed,
        pointerX: state.smoothPointerX,
        pointerY: state.smoothPointerY
      };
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
      } catch (_) {}
    }

    function loadPreferences() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return;
        const saved = JSON.parse(raw);
        if (!saved || typeof saved !== 'object') return;
        if (saved.palettesByScene && typeof saved.palettesByScene === 'object') {
          state.palettesByScene = saved.palettesByScene;
        }
        if (typeof saved.speed === 'number') state.speed = clamp(saved.speed, 0.3, 2.4);
        if (typeof saved.intensity === 'number') state.intensity = clamp(saved.intensity, 0.5, 1.6);
        if (typeof saved.showClock === 'boolean') state.showClock = saved.showClock;
        if (typeof saved.carouselSeconds === 'number') state.carouselSeconds = saved.carouselSeconds;
        if (typeof saved.sceneId === 'string') {
          const idx = SCENE_REGISTRY.findIndex((s) => s.id === saved.sceneId);
          if (idx >= 0) state.sceneIndex = idx;
        }
      } catch (_) {}
    }

    // ------------------------------------------------------------------------
    // CONSTRUCCIÓN DINÁMICA DEL DOCK
    // ------------------------------------------------------------------------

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
          <span class="scene-icon-wrap">${scene.iconSvg || '✦'}</span>
          <span class="scene-meta">
            <span class="scene-num">${numStr}</span>
            <span class="scene-name">${scene.shortName || scene.name}</span>
          </span>
        `;

        btn.addEventListener('click', () => {
          switchScene(index, true);
        });

        sceneListEl.appendChild(btn);
      });

      if (maxKeyHintEl) {
        maxKeyHintEl.textContent = String(Math.min(9, SCENE_REGISTRY.length));
      }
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

    function formatIntensity(val) {
      if (val <= 0.7) return 'Suave';
      if (val <= 1.15) return 'Normal';
      if (val <= 1.4) return 'Alta';
      return 'Máxima';
    }

    function syncDockState() {
      const buttons = sceneListEl.querySelectorAll('.scene-card-btn');
      buttons.forEach((btn, idx) => {
        const active = idx === state.sceneIndex;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-selected', active ? 'true' : 'false');
        if (active && typeof btn.scrollIntoView === 'function') {
          btn.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
        }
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

    // ------------------------------------------------------------------------
    // CAMBIO DE ESCENA Y TRANSICIÓN SUAVE
    // ------------------------------------------------------------------------

    let toastTimer = null;

    function showSceneToast(index) {
      const scene = SCENE_REGISTRY[index];
      toastIndex.textContent = String(index + 1).padStart(2, '0');
      toastTitle.textContent = scene.name;
      toastSubtitle.textContent = scene.subtitle || '';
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

        // Limpiar lienzo para evitar restos de escenas con persistencia (ej. Flow Field)
        ctx.fillStyle = '#02050a';
        ctx.fillRect(0, 0, state.width, state.height);

        const scene = getActiveScene();
        if (typeof scene.init === 'function') {
          scene.init(state.width, state.height, getRuntimeContext());
        }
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

    // ------------------------------------------------------------------------
    // PANTALLA COMPLETA, WAKE LOCK Y AUTO-OCULTACIÓN
    // ------------------------------------------------------------------------

    let idleTimer = null;
    const IDLE_MS = 3500;

    function scheduleIdleHide() {
      if (idleTimer) clearTimeout(idleTimer);
      if (state.uiHover) return;
      idleTimer = setTimeout(() => {
        if (!state.uiHover) document.body.classList.add('ui-idle');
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
        if (req) Promise.resolve(req.call(el)).catch(() => {});
      } else {
        const exit =
          document.exitFullscreen ||
          document.webkitExitFullscreen ||
          document.mozCancelFullScreen ||
          document.msExitFullscreen;
        if (exit) Promise.resolve(exit.call(document)).catch(() => {});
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

    // ------------------------------------------------------------------------
    // RELOJ DISCRETO EN ESQUINA
    // ------------------------------------------------------------------------

    const DATE_FMT = { weekday: 'short', day: 'numeric', month: 'short' };

    function updateCornerClock() {
      const now = new Date();
      const hh = String(now.getHours()).padStart(2, '0');
      const mm = String(now.getMinutes()).padStart(2, '0');
      cornerClockTime.textContent = `${hh}:${mm}`;
      cornerClockDate.textContent = now.toLocaleDateString('es-ES', DATE_FMT);
    }

    // ------------------------------------------------------------------------
    // REDIMENSIONADO Y EVENTOS
    // ------------------------------------------------------------------------

    function resize() {
      state.dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      state.width = window.innerWidth;
      state.height = window.innerHeight;
      canvas.width = Math.floor(state.width * state.dpr);
      canvas.height = Math.floor(state.height * state.dpr);
      ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
      const scene = getActiveScene();
      if (typeof scene.resize === 'function') {
        scene.resize(state.width, state.height, getRuntimeContext());
      }
    }

    function bindEvents() {
      window.addEventListener('resize', resize);

      let lastMouseX = -1;
      let lastMouseY = -1;
      window.addEventListener('mousemove', (e) => {
        state.pointerX = (e.clientX / Math.max(1, state.width)) * 2 - 1;
        state.pointerY = (e.clientY / Math.max(1, state.height)) * 2 - 1;
        if (lastMouseX < 0 || Math.hypot(e.clientX - lastMouseX, e.clientY - lastMouseY) > 6) {
          lastMouseX = e.clientX;
          lastMouseY = e.clientY;
          wakeUI();
        }
      });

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

      canvas.addEventListener('dblclick', toggleFullscreen);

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

      hideHudBtn.addEventListener('click', hideUINow);

      prevSceneBtn.addEventListener('click', () => {
        switchScene(state.sceneIndex - 1, true);
        wakeUI();
      });

      nextSceneBtn.addEventListener('click', () => {
        switchScene(state.sceneIndex + 1, true);
        wakeUI();
      });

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

      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') requestWakeLock();
      });
    }

    // ------------------------------------------------------------------------
    // BUCLE DE RENDERIZADO A 60 FPS
    // ------------------------------------------------------------------------

    let lastFrameTime = performance.now();
    let fpsFrames = 0;
    let fpsLastCheck = performance.now();

    function frame(now) {
      requestAnimationFrame(frame);

      const rawDt = (now - lastFrameTime) * 0.001;
      lastFrameTime = now;
      const dt = clamp(rawDt, 0.001, 0.05);

      fpsFrames++;
      if (now - fpsLastCheck >= 600) {
        const fps = Math.round((fpsFrames * 1000) / (now - fpsLastCheck));
        fpsValueEl.textContent = String(fps);
        fpsFrames = 0;
        fpsLastCheck = now;
      }

      state.smoothPointerX += (state.pointerX - state.smoothPointerX) * Math.min(1, dt * 3.5);
      state.smoothPointerY += (state.pointerY - state.smoothPointerY) * Math.min(1, dt * 3.5);

      if (!state.paused) {
        state.elapsed += dt;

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
          palette,
          pointerX: state.smoothPointerX,
          pointerY: state.smoothPointerY,
          wasm: state.wasm,
          wasmMem: state.wasmMem,
          wasmReady: state.wasmReady
        });
      }
    }

    // ------------------------------------------------------------------------
    // CARGA DEL MOTOR RUST WASM E INICIALIZACIÓN
    // ------------------------------------------------------------------------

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
        engineBadgeEl.textContent = 'WASM 21 KB';
      } catch (_) {
        state.wasmReady = false;
        engineBadgeEl.textContent = 'JS Canvas';
      }
    }

    async function start() {
      loadPreferences();

      const hashId = window.location.hash.replace('#', '').trim().toLowerCase();
      if (hashId) {
        const hashIdx = SCENE_REGISTRY.findIndex((s) => s.id === hashId);
        if (hashIdx >= 0) state.sceneIndex = hashIdx;
      }

      await loadWasmEngine();

      renderSceneSelector();
      syncDockState();
      resize();

      const active = getActiveScene();
      if (typeof active.init === 'function') {
        active.init(state.width, state.height, getRuntimeContext());
      }

      updateCornerClock();
      setInterval(updateCornerClock, 1000);

      bindEvents();
      requestWakeLock();
      showSceneToast(state.sceneIndex);
      scheduleIdleHide();

      lastFrameTime = performance.now();
      requestAnimationFrame(frame);
    }

    start();
  }

  document.addEventListener('DOMContentLoaded', bootstrap);
})(window);
