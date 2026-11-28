/**
 * Escena 04: Abismo Vivo (Medusas bioluminiscentes + plancton)
 * Motor WASM: `engine/src/abismo.rs` (`init_abyss`, `step_abyss`, `get_jellies_ptr`, `get_plankton_ptr`)
 */
(function () {
  'use strict';

  const { clamp, hexToRgb, rgba } = window.Salvapantallas.utils;

  const J_STRIDE = 9;
  const P_STRIDE = 5;
  let jellyCount = 11;
  let planktonCount = 130;
  let fallbackJellies = [];
  let fallbackPlankton = [];
  let lastIntensityBucket = -1;

  function initEntities(w, h, intensity, wasm, wasmReady) {
    jellyCount = clamp(Math.round(10 * intensity), 6, 16);
    planktonCount = clamp(Math.round(115 * intensity), 60, 180);
    lastIntensityBucket = Math.round(intensity * 10);

    const seed = (Date.now() & 0xfffffff) ^ 0x51a3;
    if (wasmReady) {
      wasm.init_abyss(seed, jellyCount, planktonCount, w, h);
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

  function drawJellyfish(ctx, x, y, r, phase, depth, tilt, elapsed, pal) {
    const pulse = Math.sin(phase);
    const bellW = r * (1.06 - pulse * 0.14);
    const bellH = r * (0.76 + pulse * 0.13);
    const alphaScale = 0.32 + depth * 0.65;

    const mainRgb = hexToRgb(pal.main);
    const coreRgb = hexToRgb(pal.core);
    const accentRgb = hexToRgb(pal.accent);

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);

    const halo = ctx.createRadialGradient(0, -bellH * 0.15, r * 0.1, 0, 0, r * 2.3);
    halo.addColorStop(0, rgba(mainRgb, 0.2 * alphaScale));
    halo.addColorStop(0.55, rgba(accentRgb, 0.06 * alphaScale));
    halo.addColorStop(1, rgba(mainRgb, 0));
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, r * 2.3, 0, Math.PI * 2);
    ctx.fill();

    const tentacles = 7;
    for (let t = 0; t < tentacles; t++) {
      const u = (t / (tentacles - 1)) * 2 - 1;
      const startX = u * bellW * 0.74;
      const startY = bellH * 0.12;
      const len = r * (2.15 + (1 - Math.abs(u)) * 1.15);
      const segs = 12;

      ctx.beginPath();
      ctx.moveTo(startX, startY);
      for (let s = 1; s <= segs; s++) {
        const f = s / segs;
        const sway =
          Math.sin(phase - f * 3.4 + t * 0.85 + elapsed * 0.6) * (bellW * 0.24 * f);
        ctx.lineTo(startX * (1 - f * 0.28) + sway, startY + f * len);
      }

      const tGrad = ctx.createLinearGradient(0, startY, 0, startY + len);
      tGrad.addColorStop(0, rgba(coreRgb, 0.55 * alphaScale));
      tGrad.addColorStop(0.45, rgba(mainRgb, 0.34 * alphaScale));
      tGrad.addColorStop(1, rgba(accentRgb, 0));
      ctx.strokeStyle = tGrad;
      ctx.lineWidth = Math.max(0.8, (1.9 - Math.abs(u) * 0.7) * depth);
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.moveTo(-bellW, bellH * 0.14);
    ctx.bezierCurveTo(-bellW * 1.04, -bellH * 1.08, bellW * 1.04, -bellH * 1.08, bellW, bellH * 0.14);
    const lobes = 4;
    const lobeW = (bellW * 2) / lobes;
    for (let l = lobes - 1; l >= 0; l--) {
      const x1 = -bellW + l * lobeW;
      ctx.quadraticCurveTo(x1 + lobeW * 0.5, bellH * 0.28 - pulse * 3, x1, bellH * 0.14);
    }
    ctx.closePath();

    const bellGrad = ctx.createRadialGradient(0, -bellH * 0.35, bellW * 0.08, 0, -bellH * 0.1, bellW * 1.12);
    bellGrad.addColorStop(0, rgba(coreRgb, 0.72 * alphaScale));
    bellGrad.addColorStop(0.55, rgba(mainRgb, 0.36 * alphaScale));
    bellGrad.addColorStop(1, rgba(accentRgb, 0.12 * alphaScale));
    ctx.fillStyle = bellGrad;
    ctx.fill();

    ctx.strokeStyle = rgba(coreRgb, 0.62 * alphaScale);
    ctx.lineWidth = Math.max(1, 1.5 * depth);
    ctx.stroke();

    ctx.strokeStyle = rgba(coreRgb, 0.26 * alphaScale);
    ctx.lineWidth = 1;
    for (let rib = -2; rib <= 2; rib++) {
      ctx.beginPath();
      ctx.moveTo(0, -bellH * 0.65);
      ctx.quadraticCurveTo(rib * bellW * 0.28, -bellH * 0.25, rib * bellW * 0.36, bellH * 0.12);
      ctx.stroke();
    }

    ctx.restore();
  }

  window.Salvapantallas.register({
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

    init(w, h, runtime) {
      initEntities(w, h, runtime.intensity, runtime.wasm, runtime.wasmReady);
    },

    resize(w, h, runtime) {
      initEntities(w, h, runtime.intensity, runtime.wasm, runtime.wasmReady);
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
        initEntities(w, h, intensity, wasm, wasmReady);
      }

      const waterGrad = ctx.createLinearGradient(0, 0, 0, h);
      waterGrad.addColorStop(0, palette.water[0]);
      waterGrad.addColorStop(0.5, palette.water[1]);
      waterGrad.addColorStop(1, palette.water[2]);
      ctx.fillStyle = waterGrad;
      ctx.fillRect(0, 0, w, h);

      const rayRgb = hexToRgb(palette.rays);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 5; i++) {
        const baseX = w * (0.14 + i * 0.19) + Math.sin(elapsed * 0.22 + i * 1.4) * 45;
        const topW = 34 + (i % 3) * 18;
        const botW = topW * 3.4;
        const drift = 90 + Math.sin(elapsed * 0.16 + i) * 35;
        const rayH = h * (0.72 + (i % 2) * 0.18);
        const a = (0.042 + 0.025 * Math.sin(elapsed * 0.4 + i * 2.1)) * intensity;

        const rg = ctx.createLinearGradient(baseX, 0, baseX + drift * 0.6, rayH);
        rg.addColorStop(0, rgba(rayRgb, a));
        rg.addColorStop(0.6, rgba(rayRgb, a * 0.35));
        rg.addColorStop(1, rgba(rayRgb, 0));

        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.moveTo(baseX - topW * 0.5, 0);
        ctx.lineTo(baseX + topW * 0.5, 0);
        ctx.lineTo(baseX + drift + botW * 0.5, rayH);
        ctx.lineTo(baseX + drift - botW * 0.5, rayH);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      const planktonRgb = hexToRgb(palette.plankton);
      if (wasmReady) {
        const jc = wasm.step_abyss(dt, speed, w, h, elapsed);
        const jBuf = new Float32Array(wasmMem.buffer, wasm.get_jellies_ptr(), jc * J_STRIDE);
        const pBuf = new Float32Array(
          wasmMem.buffer,
          wasm.get_plankton_ptr(),
          planktonCount * P_STRIDE
        );

        for (let i = 0; i < planktonCount; i++) {
          const b = i * P_STRIDE;
          const tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(pBuf[b + 3]));
          ctx.fillStyle = rgba(planktonRgb, tw * (0.2 + pBuf[b + 4] * 0.55));
          ctx.beginPath();
          ctx.arc(pBuf[b], pBuf[b + 1], pBuf[b + 2], 0, Math.PI * 2);
          ctx.fill();
        }

        for (let i = 0; i < jc; i++) {
          const b = i * J_STRIDE;
          drawJellyfish(
            ctx,
            jBuf[b] + pointerX * 26 * jBuf[b + 7],
            jBuf[b + 1] + pointerY * 18 * jBuf[b + 7],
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
          ctx.fillStyle = rgba(planktonRgb, tw * (0.2 + p.depth * 0.55));
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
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
            ctx,
            j.x + pointerX * 26 * j.depth,
            j.y + pointerY * 18 * j.depth,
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
  });
})();
