/**
 * Escena 06: Campos de Seda (Flow Field vectorial guiado por ruido 2D)
 * Motor WASM: `engine/src/flujo.rs` (`init_flow`, `step_flow`, `get_flow_ptr`)
 */
(function () {
  'use strict';

  const { clamp, hexToRgb, rgba } = window.Salvapantallas.utils;

  const STRIDE = 7;
  let count = 580;
  let lastIntensityBucket = -1;
  let lastPaletteId = '';
  let needsClear = true;
  let fallbackParticles = [];

  function initFlowParticles(w, h, intensity, wasm, wasmReady) {
    count = clamp(Math.round(540 * intensity), 280, 820);
    lastIntensityBucket = Math.round(intensity * 10);
    needsClear = true;

    const seed = (Date.now() & 0xfffffff) ^ 0x3f29;
    if (wasmReady) {
      wasm.init_flow(seed, count, w, h);
    } else {
      fallbackParticles = [];
      for (let i = 0; i < count; i++) {
        const x = Math.random() * w;
        const y = Math.random() * h;
        const maxAge = 3.2 + Math.random() * 4.8;
        fallbackParticles.push({
          x,
          y,
          px: x,
          py: y,
          age: Math.random() * maxAge,
          maxAge,
          col: i % 4,
          lw: 0.9 + Math.random() * 1.4,
          spd: 50 + Math.random() * 68
        });
      }
    }
  }

  window.Salvapantallas.register({
    id: 'flujo',
    name: 'Campos de Seda',
    shortName: 'Campos de Seda',
    subtitle: 'Corrientes vectoriales orgánicas tejidas con ruido 2D en Rust',
    iconSvg:
      '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8c4-3 7 3 11 0s5-3 7-1"/><path d="M3 13c4-3 7 3 11 0s5-3 7-1"/><path d="M3 18c4-3 7 3 11 0s5-3 7-1" opacity="0.65"/></svg>',
    defaultPalette: 'seda',
    palettes: [
      {
        id: 'seda',
        label: 'Seda',
        bg: '#02060c',
        colors: ['#00f5d4', '#38bdf8', '#6ee7b7', '#fde68a']
      },
      {
        id: 'brasas',
        label: 'Brasas',
        bg: '#080403',
        colors: ['#f59e0b', '#fb7185', '#fde047', '#fb923c']
      },
      {
        id: 'tinta',
        label: 'Tinta',
        bg: '#030508',
        colors: ['#f8fafc', '#cbd5e1', '#7dd3fc', '#94a3b8']
      },
      {
        id: 'bosque',
        label: 'Bosque',
        bg: '#020906',
        colors: ['#10b981', '#a3e635', '#14b8a6', '#a7f3d0']
      }
    ],

    init(w, h, runtime) {
      initFlowParticles(w, h, runtime.intensity, runtime.wasm, runtime.wasmReady);
    },

    resize(w, h, runtime) {
      initFlowParticles(w, h, runtime.intensity, runtime.wasm, runtime.wasmReady);
    },

    render(ctx, dt, elapsed, params) {
      const {
        width: w,
        height: h,
        speed,
        intensity,
        palette,
        pointerX,
        wasm,
        wasmMem,
        wasmReady
      } = params;

      if (Math.round(intensity * 10) !== lastIntensityBucket) {
        initFlowParticles(w, h, intensity, wasm, wasmReady);
      }

      if (palette.id !== lastPaletteId) {
        lastPaletteId = palette.id;
        needsClear = true;
      }

      const bgRgb = hexToRgb(palette.bg);
      if (needsClear) {
        ctx.fillStyle = palette.bg;
        ctx.fillRect(0, 0, w, h);
        needsClear = false;
      } else {
        // Desvanecimiento suave para crear estelas de seda luminosa persistentes
        const trailFade = clamp(0.032 + (speed - 1) * 0.012, 0.022, 0.065);
        ctx.fillStyle = rgba(bgRgb, trailFade);
        ctx.fillRect(0, 0, w, h);
      }

      const colRgbs = palette.colors.map(hexToRgb);
      const curl = clamp(0.95 + pointerX * 0.35, 0.45, 1.55);

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';

      if (wasmReady) {
        const n = wasm.step_flow(dt, speed, w, h, elapsed, curl);
        const buf = new Float32Array(wasmMem.buffer, wasm.get_flow_ptr(), n * STRIDE);

        for (let i = 0; i < n; i++) {
          const b = i * STRIDE;
          const x = buf[b];
          const y = buf[b + 1];
          const px = buf[b + 2];
          const py = buf[b + 3];
          const life = buf[b + 4];
          const colIdx = buf[b + 5] | 0;
          const lw = buf[b + 6];

          // Evitar líneas largas al reaparecer una partícula
          if (Math.abs(x - px) > 60 || Math.abs(y - py) > 60) continue;

          // Curva senoidal de entrada y salida para que no haya cortes bruscos
          const alpha = Math.sin(clamp(life, 0, 1) * Math.PI) * 0.48;
          if (alpha <= 0.01) continue;

          ctx.strokeStyle = rgba(colRgbs[colIdx & 3], alpha);
          ctx.lineWidth = lw;
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(x, y);
          ctx.stroke();
        }
      } else {
        const effDt = dt * speed;
        for (let i = 0; i < fallbackParticles.length; i++) {
          const p = fallbackParticles[i];
          p.age += effDt;
          if (p.age >= p.maxAge || p.x < -10 || p.x > w + 10 || p.y < -10 || p.y > h + 10) {
            p.x = Math.random() * w;
            p.y = Math.random() * h;
            p.px = p.x;
            p.py = p.y;
            p.age = 0;
            continue;
          }
          const angle =
            (Math.sin(p.x * 0.004 + elapsed * 0.2) + Math.cos(p.y * 0.004 - elapsed * 0.16)) *
            Math.PI *
            curl;
          p.px = p.x;
          p.py = p.y;
          p.x += Math.cos(angle) * p.spd * effDt;
          p.y += Math.sin(angle) * p.spd * effDt;

          const alpha = Math.sin(clamp(p.age / p.maxAge, 0, 1) * Math.PI) * 0.48;
          ctx.strokeStyle = rgba(colRgbs[p.col & 3], alpha);
          ctx.lineWidth = p.lw;
          ctx.beginPath();
          ctx.moveTo(p.px, p.py);
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
        }
      }

      ctx.restore();
    }
  });
})();
