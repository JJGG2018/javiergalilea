/**
 * Escena 07: Topografía Viva (Curvas de nivel 3D en perspectiva)
 * Motor WASM: `engine/src/topografia.rs` (`update_topo`, `get_topo_ptr`)
 */
(function () {
  'use strict';

  const { clamp, hexToRgb, rgba } = window.Salvapantallas.utils;

  const LAYERS = 26;
  const COLS = 84;
  const STRIDE = 3;
  const fallbackBuf = new Float32Array(LAYERS * COLS * STRIDE);

  function computeFallback(w, h, time, intensity, parallaxX) {
    const invL = 1 / (LAYERS - 1);
    const invC = 1 / (COLS - 1);
    const topY = h * 0.22;
    const botY = h * 0.94;
    const maxAmp = h * (0.14 + 0.08 * intensity);

    for (let l = 0; l < LAYERS; l++) {
      const v = l * invL;
      const persp = 0.22 + v * v * 0.78;
      const rowY = topY + (botY - topY) * (v * 0.35 + v * v * 0.65);
      const span = w * (0.82 + v * 0.36);
      const startX = (w - span) * 0.5 + parallaxX * (v * 34 - 12);
      const wz = l * 0.24 - time * 0.55;

      for (let c = 0; c < COLS; c++) {
        const u = c * invC;
        const sx = startX + u * span;
        const edge = Math.sin(u * Math.PI);
        const env = 0.32 + 0.68 * edge * edge;
        const wx = (u - 0.5) * 4.8 + parallaxX * 0.35;
        const wave =
          0.5 +
          0.28 * Math.sin(wx * 1.4 + wz * 1.1) +
          0.22 * Math.cos(wx * 2.7 - wz * 1.8);
        const elev = wave * wave * 1.25 * env;
        const sy = rowY - elev * maxAmp * persp;

        const idx = (l * COLS + c) * STRIDE;
        fallbackBuf[idx] = sx;
        fallbackBuf[idx + 1] = sy;
        fallbackBuf[idx + 2] = elev;
      }
    }
    return fallbackBuf;
  }

  window.Salvapantallas.register({
    id: 'topografia',
    name: 'Topografía Viva',
    shortName: 'Topografía Viva',
    subtitle: 'Cordilleras de curvas de nivel 3D en desplazamiento continuo',
    iconSvg:
      '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M2 17l5-6 4 4 5-8 6 10"/><path d="M2 20h20" opacity="0.5"/></svg>',
    defaultPalette: 'radar',
    palettes: [
      {
        id: 'radar',
        label: 'Radar',
        sky: ['#02060c', '#04121c'],
        fill: '#02070d',
        valley: '#0e7490',
        peak: '#00f5d4',
        glow: '#22d3ee'
      },
      {
        id: 'desierto',
        label: 'Duna',
        sky: ['#090503', '#190e07'],
        fill: '#080503',
        valley: '#9a3412',
        peak: '#fbbf24',
        glow: '#f59e0b'
      },
      {
        id: 'glaciar',
        label: 'Glaciar',
        sky: ['#020712', '#07182b'],
        fill: '#030812',
        valley: '#1d4ed8',
        peak: '#e0f2fe',
        glow: '#38bdf8'
      },
      {
        id: 'monolito',
        label: 'Monolito',
        sky: ['#030406', '#0a0d12'],
        fill: '#040507',
        valley: '#475569',
        peak: '#f8fafc',
        glow: '#cbd5e1'
      }
    ],

    init() {},
    resize() {},

    render(ctx, dt, elapsed, params) {
      const { width: w, height: h, speed, intensity, palette, pointerX, wasm, wasmMem, wasmReady } =
        params;
      const t = elapsed * speed;

      // 1. Fondo y resplandor suave en el horizonte
      const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
      bgGrad.addColorStop(0, palette.sky[0]);
      bgGrad.addColorStop(0.45, palette.sky[1]);
      bgGrad.addColorStop(1, palette.fill);
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      const glowRgb = hexToRgb(palette.glow);
      const horizonGlow = ctx.createRadialGradient(
        w * 0.5,
        h * 0.28,
        10,
        w * 0.5,
        h * 0.32,
        w * 0.55
      );
      horizonGlow.addColorStop(0, rgba(glowRgb, 0.14 * intensity));
      horizonGlow.addColorStop(1, rgba(glowRgb, 0));
      ctx.fillStyle = horizonGlow;
      ctx.fillRect(0, 0, w, h * 0.65);

      // 2. Calcular malla de elevación en Rust WASM o fallback JS
      let data;
      if (wasmReady) {
        wasm.update_topo(LAYERS, COLS, w, h, t, intensity, pointerX);
        data = new Float32Array(wasmMem.buffer, wasm.get_topo_ptr(), LAYERS * COLS * STRIDE);
      } else {
        data = computeFallback(w, h, t, intensity, pointerX);
      }

      const valleyRgb = hexToRgb(palette.valley);
      const peakRgb = hexToRgb(palette.peak);

      // 3. Dibujar capas de atrás hacia delante (algoritmo del pintor = oclusión 3D real)
      for (let l = 0; l < LAYERS; l++) {
        const depth = l / (LAYERS - 1); // 0 = fondo, 1 = primer plano
        const rowBase = l * COLS * STRIDE;

        // Polígono de oclusión bajo la cresta
        ctx.beginPath();
        const firstX = data[rowBase];
        const lastX = data[rowBase + (COLS - 1) * STRIDE];
        ctx.moveTo(firstX, h + 10);
        for (let c = 0; c < COLS; c++) {
          const idx = rowBase + c * STRIDE;
          ctx.lineTo(data[idx], data[idx + 1]);
        }
        ctx.lineTo(lastX, h + 10);
        ctx.closePath();

        // Relleno oscuro con sutil gradiente en la cresta
        ctx.fillStyle = palette.fill;
        ctx.fill();

        // Línea de curva de nivel con color interpolado por profundidad y elevación
        const lineGrad = ctx.createLinearGradient(0, h * 0.18, 0, h * 0.92);
        const alpha = 0.2 + depth * 0.78;
        lineGrad.addColorStop(0, rgba(peakRgb, clamp(alpha * 1.1, 0, 1)));
        lineGrad.addColorStop(0.55, rgba(glowRgb, alpha * 0.85));
        lineGrad.addColorStop(1, rgba(valleyRgb, alpha * 0.6));

        ctx.beginPath();
        for (let c = 0; c < COLS; c++) {
          const idx = rowBase + c * STRIDE;
          if (c === 0) ctx.moveTo(data[idx], data[idx + 1]);
          else ctx.lineTo(data[idx], data[idx + 1]);
        }
        ctx.strokeStyle = lineGrad;
        ctx.lineWidth = 0.9 + depth * 1.45;
        ctx.stroke();

        // Puntos luminosos discretos en las cimas más altas de las capas medias/cercanas
        if (l > 4 && l % 2 === 0) {
          for (let c = 3; c < COLS - 3; c += 4) {
            const idx = rowBase + c * STRIDE;
            const elev = data[idx + 2];
            if (elev > 0.72) {
              const a = clamp((elev - 0.72) * 1.4 * depth, 0, 0.75);
              ctx.fillStyle = rgba(peakRgb, a);
              ctx.beginPath();
              ctx.arc(data[idx], data[idx + 1], 1.2 + depth * 1.1, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
      }
    }
  });
})();
