/**
 * Escena 05: Cristal Nocturno (Lluvia sobre ventana con luces bokeh)
 * Motor WASM: `engine/src/cristal.rs` (`init_cristal`, `step_cristal`, `get_drops_ptr`, `get_mist_ptr`)
 */
(function () {
  'use strict';

  const { clamp, hexToRgb, rgba } = window.Salvapantallas.utils;

  const DROP_STRIDE = 6;
  const MIST_STRIDE = 4;

  let dropCount = 72;
  let mistCount = 180;
  let bokehLights = [];
  let fallbackDrops = [];
  let fallbackMist = [];
  let lastIntensityBucket = -1;

  function buildBokeh(w, h) {
    bokehLights = [];
    const count = 26;
    for (let i = 0; i < count; i++) {
      bokehLights.push({
        x: Math.random() * w,
        y: h * (0.12 + Math.random() * 0.82),
        r: Math.min(w, h) * (0.045 + Math.random() * 0.095),
        colIdx: i % 4,
        phase: Math.random() * Math.PI * 2,
        pulseSpd: 0.35 + Math.random() * 0.65,
        depth: 0.3 + Math.random() * 0.7
      });
    }
  }

  function initDrops(w, h, intensity, wasm, wasmReady) {
    dropCount = clamp(Math.round(68 * intensity), 35, 118);
    mistCount = clamp(Math.round(160 * intensity), 80, 250);
    lastIntensityBucket = Math.round(intensity * 10);

    const seed = (Date.now() & 0xfffffff) ^ 0x77c1;
    if (wasmReady) {
      wasm.init_cristal(seed, dropCount, mistCount, w, h);
    } else {
      fallbackDrops = [];
      for (let i = 0; i < dropCount; i++) {
        const radius = 2.6 + Math.random() * 5.6;
        fallbackDrops.push({
          x: 12 + Math.random() * (w - 24),
          y: Math.random() * h,
          r: radius,
          vy: 18 + radius * radius * 2.1,
          trail: 24 + Math.random() * 55 + radius * 6,
          alpha: 0.3 + Math.random() * 0.4,
          phase: Math.random() * Math.PI * 2
        });
      }
      fallbackMist = [];
      for (let i = 0; i < mistCount; i++) {
        fallbackMist.push({
          x: Math.random() * w,
          y: Math.random() * h,
          r: 0.9 + Math.random() * 1.8,
          a: 0.14 + Math.random() * 0.32
        });
      }
    }
  }

  function drawRaindrop(ctx, x, y, r, trailLen, streakAlpha, tintRgb, warmRgb) {
    // 1. Estela húmeda fina sobre el cristal
    const trailGrad = ctx.createLinearGradient(x, y - trailLen, x, y);
    trailGrad.addColorStop(0, 'rgba(200, 225, 255, 0)');
    trailGrad.addColorStop(0.65, rgba(tintRgb, streakAlpha * 0.14));
    trailGrad.addColorStop(1, rgba(tintRgb, streakAlpha * 0.32));
    ctx.strokeStyle = trailGrad;
    ctx.lineWidth = Math.max(1, r * 0.42);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y - trailLen);
    ctx.lineTo(x, y);
    ctx.stroke();

    // 2. Cuerpo elíptico de la gota (más pesado abajo por la gravedad)
    const rx = r * 0.86;
    const ry = r * 1.24;

    // Sombra suave inferior
    ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
    ctx.beginPath();
    ctx.ellipse(x, y + ry * 0.22, rx * 1.04, ry * 0.96, 0, 0, Math.PI * 2);
    ctx.fill();

    // Refracción interior cálida/fría (efecto lente invertida)
    const dropGrad = ctx.createRadialGradient(
      x - rx * 0.22,
      y - ry * 0.28,
      r * 0.1,
      x,
      y + ry * 0.12,
      ry * 1.15
    );
    dropGrad.addColorStop(0, 'rgba(255, 255, 255, 0.24)');
    dropGrad.addColorStop(0.5, rgba(tintRgb, 0.2));
    dropGrad.addColorStop(0.86, rgba(warmRgb, 0.34));
    dropGrad.addColorStop(1, 'rgba(255, 255, 255, 0.45)');

    ctx.fillStyle = dropGrad;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();

    // Contorno vítreo sutil
    ctx.strokeStyle = 'rgba(226, 240, 255, 0.26)';
    ctx.lineWidth = 0.75;
    ctx.stroke();

    // Brillo especular nítido superior
    ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.beginPath();
    ctx.ellipse(x - rx * 0.28, y - ry * 0.34, rx * 0.26, ry * 0.18, -0.4, 0, Math.PI * 2);
    ctx.fill();
  }

  window.Salvapantallas.register({
    id: 'cristal',
    name: 'Cristal Nocturno',
    shortName: 'Cristal Nocturno',
    subtitle: 'Gotas de lluvia resbalando por una ventana sobre luces bokeh',
    iconSvg:
      '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.5C12 3.5 6.5 10 6.5 14a5.5 5.5 0 0 0 11 0c0-4-5.5-10.5-5.5-10.5z"/><path d="M9.5 14.5a2.5 2.5 0 0 0 2.5 2.5" opacity="0.65"/></svg>',
    defaultPalette: 'ciudad',
    palettes: [
      {
        id: 'ciudad',
        label: 'Ciudad',
        bg: ['#040812', '#0b1322', '#070c16'],
        bokeh: ['#f59e0b', '#38bdf8', '#fb923c', '#2dd4bf'],
        tint: '#bae6fd',
        warm: '#fbbf24'
      },
      {
        id: 'tokio',
        label: 'Nocturno',
        bg: ['#060711', '#11101d', '#090912'],
        bokeh: ['#fb7185', '#22d3ee', '#fbbf24', '#38bdf8'],
        tint: '#cffafe',
        warm: '#fb7185'
      },
      {
        id: 'tormenta',
        label: 'Tormenta',
        bg: ['#03070e', '#081422', '#040911'],
        bokeh: ['#60a5fa', '#94a3b8', '#38bdf8', '#e2e8f0'],
        tint: '#e0f2fe',
        warm: '#7dd3fc'
      },
      {
        id: 'ambar',
        label: 'Atardecer',
        bg: ['#0c0705', '#1b110b', '#0d0806'],
        bokeh: ['#f59e0b', '#fb923c', '#fde047', '#f97316'],
        tint: '#fef3c7',
        warm: '#f59e0b'
      }
    ],

    init(w, h, runtime) {
      buildBokeh(w, h);
      initDrops(w, h, runtime.intensity, runtime.wasm, runtime.wasmReady);
    },

    resize(w, h, runtime) {
      buildBokeh(w, h);
      initDrops(w, h, runtime.intensity, runtime.wasm, runtime.wasmReady);
    },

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

      if (Math.round(intensity * 10) !== lastIntensityBucket) {
        initDrops(w, h, intensity, wasm, wasmReady);
      }

      // 1. Fondo nocturno desenfocado detrás del cristal
      const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
      bgGrad.addColorStop(0, palette.bg[0]);
      bgGrad.addColorStop(0.55, palette.bg[1]);
      bgGrad.addColorStop(1, palette.bg[2]);
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      // 2. Luces bokeh suaves de la ciudad
      const bokehRgbs = palette.bokeh.map(hexToRgb);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < bokehLights.length; i++) {
        const b = bokehLights[i];
        const bx = b.x - pointerX * 22 * b.depth + Math.sin(elapsed * 0.18 + b.phase) * 8;
        const by = b.y - pointerY * 14 * b.depth;
        const pulse = 0.72 + 0.28 * Math.sin(elapsed * b.pulseSpd + b.phase);
        const rgb = bokehRgbs[b.colIdx];

        const rg = ctx.createRadialGradient(bx, by, b.r * 0.15, bx, by, b.r);
        rg.addColorStop(0, rgba(rgb, 0.2 * pulse));
        rg.addColorStop(0.65, rgba(rgb, 0.12 * pulse));
        rg.addColorStop(0.88, rgba(rgb, 0.04 * pulse));
        rg.addColorStop(1, rgba(rgb, 0));
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.arc(bx, by, b.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Velo sutil de vaho sobre el cristal
      ctx.fillStyle = 'rgba(4, 9, 16, 0.28)';
      ctx.fillRect(0, 0, w, h);

      const tintRgb = hexToRgb(palette.tint);
      const warmRgb = hexToRgb(palette.warm);
      const wind = pointerX * 0.8 + Math.sin(elapsed * 0.35) * 0.35;

      // 3. Microgotas de condensación + gotas cayendo (WASM o fallback JS)
      if (wasmReady) {
        const mBuf = new Float32Array(wasmMem.buffer, wasm.get_mist_ptr(), mistCount * MIST_STRIDE);
        for (let i = 0; i < mistCount; i++) {
          const b = i * MIST_STRIDE;
          ctx.fillStyle = rgba(tintRgb, mBuf[b + 3] * 0.65);
          ctx.beginPath();
          ctx.arc(mBuf[b], mBuf[b + 1], mBuf[b + 2], 0, Math.PI * 2);
          ctx.fill();
        }

        const dc = wasm.step_cristal(dt, speed, w, h, wind);
        const dBuf = new Float32Array(wasmMem.buffer, wasm.get_drops_ptr(), dc * DROP_STRIDE);
        for (let i = 0; i < dc; i++) {
          const b = i * DROP_STRIDE;
          drawRaindrop(
            ctx,
            dBuf[b],
            dBuf[b + 1],
            dBuf[b + 2],
            dBuf[b + 4],
            dBuf[b + 5],
            tintRgb,
            warmRgb
          );
        }
      } else {
        for (let i = 0; i < fallbackMist.length; i++) {
          const m = fallbackMist[i];
          ctx.fillStyle = rgba(tintRgb, m.a * 0.65);
          ctx.beginPath();
          ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
          ctx.fill();
        }
        const effDt = dt * speed;
        for (let i = 0; i < fallbackDrops.length; i++) {
          const d = fallbackDrops[i];
          d.phase += effDt * (2.5 + d.r * 0.2);
          const slip = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(d.phase));
          d.x += (Math.sin(d.phase * 1.6 + i) * 8 + wind * 20) * effDt * slip;
          d.y += d.vy * effDt * slip;
          if (d.y - d.trail > h + 30) {
            d.y = -40 - Math.random() * 50;
            d.x = 12 + Math.random() * (w - 24);
          }
          drawRaindrop(ctx, d.x, d.y, d.r, d.trail, d.alpha, tintRgb, warmRgb);
        }
      }
    }
  });
})();
