/**
 * Escena 01: Aurora Boreal
 * Motor WASM: `engine/src/aurora.rs` (`update_aurora`, `get_aurora_ptr`)
 */
(function () {
  'use strict';

  const { clamp, hexToRgb, rgba } = window.Salvapantallas.utils;

  const RIBBONS = 5;
  const POINTS = 72;
  const STRIDE = 4;

  let stars = [];
  let mountains = [];
  let shootingStar = null;
  let nextShootIn = 4.5;
  const fallbackBuf = new Float32Array(RIBBONS * POINTS * STRIDE);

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

  window.Salvapantallas.register({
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

    render(ctx, dt, elapsed, params) {
      const { width: w, height: h, speed, intensity, palette, pointerX, wasm, wasmMem, wasmReady } =
        params;
      const t = elapsed * speed;
      const horizonY = h * 0.87;

      // 1. Cielo nocturno degradado
      const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY);
      skyGrad.addColorStop(0, palette.sky[0]);
      skyGrad.addColorStop(0.55, palette.sky[1]);
      skyGrad.addColorStop(1, palette.sky[2]);
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, w, h);

      // 2. Estrellas parpadeantes y estrella fugaz esporádica
      for (let i = 0; i < stars.length; i++) {
        const s = stars[i];
        const tw = 0.55 + 0.45 * Math.sin(elapsed * s.twinkle + s.phase);
        ctx.fillStyle = `rgba(226, 240, 255, ${(s.baseAlpha * tw).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }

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
          const g = ctx.createLinearGradient(shootingStar.x, shootingStar.y, tailX, tailY);
          g.addColorStop(0, `rgba(255, 255, 255, ${a.toFixed(3)})`);
          g.addColorStop(1, 'rgba(255, 255, 255, 0)');
          ctx.strokeStyle = g;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(shootingStar.x, shootingStar.y);
          ctx.lineTo(tailX, tailY);
          ctx.stroke();
        }
      }

      // 3. Cortinas en Rust WASM o fallback JS
      let data;
      if (wasmReady) {
        wasm.update_aurora(RIBBONS, POINTS, w, h, t, intensity, pointerX);
        data = new Float32Array(wasmMem.buffer, wasm.get_aurora_ptr(), RIBBONS * POINTS * STRIDE);
      } else {
        data = computeFallback(w, h, t, intensity, pointerX);
      }

      // 4. Cortinas sedosas continuas
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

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

        const baseAlpha = (0.24 + 0.1 * intensity) * (0.72 + (r / RIBBONS) * 0.35);
        const ribbonGrad = ctx.createLinearGradient(0, maxY + 18, 0, Math.max(0, minY - 20));
        ribbonGrad.addColorStop(0, rgba(rgb, 0));
        ribbonGrad.addColorStop(0.16, rgba(rgb, baseAlpha * 1.15));
        ribbonGrad.addColorStop(0.45, rgba(topRgb, baseAlpha * 0.62));
        ribbonGrad.addColorStop(0.78, rgba(topRgb, baseAlpha * 0.2));
        ribbonGrad.addColorStop(1, rgba(topRgb, 0));

        ctx.beginPath();
        for (let p = 0; p < POINTS; p++) {
          const idx = (r * POINTS + p) * STRIDE;
          if (p === 0) ctx.moveTo(data[idx], data[idx + 1]);
          else ctx.lineTo(data[idx], data[idx + 1]);
        }
        for (let p = POINTS - 1; p >= 0; p--) {
          const idx = (r * POINTS + p) * STRIDE;
          ctx.lineTo(data[idx], data[idx + 1] - data[idx + 2]);
        }
        ctx.closePath();
        ctx.fillStyle = ribbonGrad;
        ctx.fill();

        const coreGrad = ctx.createLinearGradient(0, maxY + 8, 0, minY + (maxY - minY) * 0.48);
        coreGrad.addColorStop(0, rgba(rgb, 0));
        coreGrad.addColorStop(0.22, rgba(rgb, baseAlpha * 0.9));
        coreGrad.addColorStop(1, rgba(rgb, 0));

        ctx.beginPath();
        for (let p = 0; p < POINTS; p++) {
          const idx = (r * POINTS + p) * STRIDE;
          if (p === 0) ctx.moveTo(data[idx], data[idx + 1]);
          else ctx.lineTo(data[idx], data[idx + 1]);
        }
        for (let p = POINTS - 1; p >= 0; p--) {
          const idx = (r * POINTS + p) * STRIDE;
          ctx.lineTo(data[idx], data[idx + 1] - data[idx + 2] * 0.42);
        }
        ctx.closePath();
        ctx.fillStyle = coreGrad;
        ctx.fill();

        for (let p = 2; p < POINTS - 2; p += 3) {
          const idx = (r * POINTS + p) * STRIDE;
          const x = data[idx];
          const yBase = data[idx + 1];
          const curtainH = data[idx + 2];
          const a = clamp(data[idx + 3], 0, 1);
          if (a < 0.32) continue;
          const rayW = (w / POINTS) * 4.2;
          const rg = ctx.createRadialGradient(
            x,
            yBase - curtainH * 0.25,
            1,
            x,
            yBase - curtainH * 0.25,
            rayW
          );
          rg.addColorStop(0, rgba(rgb, (a - 0.28) * 0.16 * intensity));
          rg.addColorStop(1, rgba(rgb, 0));
          ctx.fillStyle = rg;
          ctx.fillRect(x - rayW, yBase - curtainH, rayW * 2, curtainH + 10);
        }

        ctx.beginPath();
        for (let p = 0; p < POINTS; p++) {
          const idx = (r * POINTS + p) * STRIDE;
          if (p === 0) ctx.moveTo(data[idx], data[idx + 1]);
          else ctx.lineTo(data[idx], data[idx + 1]);
        }
        ctx.strokeStyle = rgba(rgb, 0.32 * intensity);
        ctx.lineWidth = 2.6;
        ctx.stroke();
      }
      ctx.restore();

      // 5. Lago ártico con reflejo
      const lakeGrad = ctx.createLinearGradient(0, horizonY, 0, h);
      lakeGrad.addColorStop(0, palette.lake);
      lakeGrad.addColorStop(1, '#010307');
      ctx.fillStyle = lakeGrad;
      ctx.fillRect(0, horizonY, w, h - horizonY);

      const reflectRgb = hexToRgb(palette.ribbons[0]);
      const reflectRgb2 = hexToRgb(palette.ribbons[1]);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 18; i++) {
        const ry = horizonY + 5 + i * ((h - horizonY) / 18);
        const waveX = Math.sin(t * 0.9 + i * 0.7) * 35;
        const rw = w * (0.28 + 0.22 * Math.sin(i * 1.3 + t * 0.5));
        const cx = w * 0.5 + waveX;
        const a = (1 - i / 18) * 0.14 * intensity;
        const rg = ctx.createLinearGradient(cx - rw, ry, cx + rw, ry);
        rg.addColorStop(0, rgba(reflectRgb, 0));
        rg.addColorStop(0.5, rgba(i % 2 === 0 ? reflectRgb : reflectRgb2, a));
        rg.addColorStop(1, rgba(reflectRgb, 0));
        ctx.fillStyle = rg;
        ctx.fillRect(cx - rw, ry, rw * 2, 2.2);
      }
      ctx.restore();

      // 6. Silueta de cordillera
      if (mountains.length > 1) {
        ctx.fillStyle = '#02060d';
        ctx.beginPath();
        ctx.moveTo(0, horizonY + 2);
        for (let i = 0; i < mountains.length; i++) {
          ctx.lineTo(mountains[i].x, mountains[i].y);
        }
        ctx.lineTo(w, horizonY + 2);
        ctx.closePath();
        ctx.fill();
      }
    }
  });
})();
