/**
 * Escena 02: Viaje Estelar (Hiperespacio 3D)
 * Motor WASM: `engine/src/estelar.rs` (`init_stars`, `step_stars`, `get_stars_ptr`)
 */
(function () {
  'use strict';

  const { clamp, hexToRgb, rgba } = window.Salvapantallas.utils;

  const STRIDE = 7;
  const BASE_COUNT = 540;
  let currentCount = BASE_COUNT;
  let fallbackStars = [];
  let lastIntensityBucket = -1;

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

  function syncStarCount(intensity, wasm, wasmReady) {
    const bucket = Math.round(intensity * 10);
    if (bucket === lastIntensityBucket && currentCount > 0) return;
    lastIntensityBucket = bucket;
    currentCount = clamp(Math.round(BASE_COUNT * intensity), 260, 880);
    const seed = (Date.now() & 0xfffffff) ^ 0x41a7;
    if (wasmReady) {
      wasm.init_stars(seed, currentCount);
    } else {
      initFallback(currentCount);
    }
  }

  window.Salvapantallas.register({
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

    init(w, h, runtime) {
      lastIntensityBucket = -1;
      syncStarCount(runtime.intensity, runtime.wasm, runtime.wasmReady);
    },

    resize() {},

    render(ctx, dt, elapsed, params) {
      const {
        width: w,
        height: h,
        speed,
        intensity,
        palette,
        pointerX,
        pointerY,
        wasm,
        wasmMem,
        wasmReady
      } = params;

      syncStarCount(intensity, wasm, wasmReady);

      ctx.fillStyle = palette.bg;
      ctx.fillRect(0, 0, w, h);

      // Nebulosas suaves a la deriva
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const maxDim = Math.max(w, h);
      for (let i = 0; i < 3; i++) {
        const nx =
          w * (0.28 + i * 0.24) + Math.cos(elapsed * 0.08 * (i + 1) + i * 2) * w * 0.12;
        const ny =
          h * (0.35 + (i % 2) * 0.28) + Math.sin(elapsed * 0.07 * (i + 1) + i) * h * 0.12;
        const nr = maxDim * (0.32 + i * 0.07);
        const rgb = hexToRgb(palette.nebulae[i]);
        const ng = ctx.createRadialGradient(nx, ny, 0, nx, ny, nr);
        ng.addColorStop(0, rgba(rgb, 0.11));
        ng.addColorStop(0.5, rgba(rgb, 0.04));
        ng.addColorStop(1, rgba(rgb, 0));
        ctx.fillStyle = ng;
        ctx.fillRect(0, 0, w, h);
      }
      ctx.restore();

      const swayX = Math.sin(elapsed * 0.22) * w * 0.045 - pointerX * w * 0.09;
      const swayY = Math.cos(elapsed * 0.17) * h * 0.035 - pointerY * h * 0.07;
      const starRgbs = palette.stars.map(hexToRgb);

      ctx.lineCap = 'round';

      if (wasmReady) {
        const count = wasm.step_stars(dt, speed, w, h, swayX, swayY);
        const buf = new Float32Array(wasmMem.buffer, wasm.get_stars_ptr(), count * STRIDE);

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

          ctx.strokeStyle = rgba(rgb, alpha * 0.82);
          ctx.lineWidth = Math.max(0.9, radius * 0.95);
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(sx, sy);
          ctx.stroke();

          ctx.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(sx, sy, radius * 0.82, 0, Math.PI * 2);
          ctx.fill();

          if (radius > 1.8) {
            ctx.fillStyle = rgba(rgb, alpha * 0.24);
            ctx.beginPath();
            ctx.arc(sx, sy, radius * 2.8, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      } else {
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
          const alpha = clamp(close * 1.1 + 0.06, 0, 1);
          const rgb = starRgbs[s.col & 3];

          ctx.strokeStyle = rgba(rgb, alpha * 0.82);
          ctx.lineWidth = Math.max(0.9, radius * 0.95);
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(sx, sy);
          ctx.stroke();

          ctx.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(sx, sy, radius * 0.82, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  });
})();
