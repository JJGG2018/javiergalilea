/**
 * Escena 03: Lluvia Digital
 * Motor WASM: `engine/src/lluvia.rs` (`init_rain`, `step_rain`, `get_rain_ptr`)
 */
(function () {
  'use strict';

  const { clamp, hexToRgb, rgba } = window.Salvapantallas.utils;

  const GLYPHS = 'ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜﾝ0123456789+=*<>:/|◈◇○';
  const STRIDE = 6;

  let cellSize = 20;
  let cols = 60;
  let rows = 40;
  let colGlyphGrid = new Uint8Array(0);
  let fallbackCols = [];
  let lastIntensityBucket = -1;

  function rebuildGrid(w, h, intensity, wasm, wasmReady) {
    cellSize = clamp(Math.round(24 - intensity * 4), 14, 24);
    cols = clamp(Math.ceil(w / cellSize), 20, 200);
    rows = Math.ceil(h / cellSize) + 2;
    lastIntensityBucket = Math.round(intensity * 10);

    colGlyphGrid = new Uint8Array(cols * (rows + 4));
    for (let i = 0; i < colGlyphGrid.length; i++) {
      colGlyphGrid[i] = (Math.random() * GLYPHS.length) | 0;
    }

    const seed = (Date.now() & 0xfffffff) ^ 0x9e37;
    if (wasmReady) {
      wasm.init_rain(seed, cols, rows);
    } else {
      fallbackCols = [];
      for (let i = 0; i < cols; i++) {
        const layer = i % 3 === 0 ? 0 : 1;
        fallbackCols.push({
          y: Math.random() * rows * 2 - rows,
          speed: layer ? 8.5 + Math.random() * 10.5 : 4.5 + Math.random() * 6,
          len: layer ? 10 + Math.random() * 14 : 7 + Math.random() * 9,
          layer,
          glow: 0.6 + Math.random() * 0.4
        });
      }
    }
  }

  window.Salvapantallas.register({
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

    init(w, h, runtime) {
      rebuildGrid(w, h, runtime.intensity, runtime.wasm, runtime.wasmReady);
    },

    resize(w, h, runtime) {
      rebuildGrid(w, h, runtime.intensity, runtime.wasm, runtime.wasmReady);
    },

    render(ctx, dt, elapsed, params) {
      const { width: w, height: h, speed, intensity, palette, wasm, wasmMem, wasmReady } = params;
      if (Math.round(intensity * 10) !== lastIntensityBucket) {
        rebuildGrid(w, h, intensity, wasm, wasmReady);
      }

      ctx.fillStyle = palette.bg;
      ctx.fillRect(0, 0, w, h);

      const mutations = Math.max(4, Math.floor(cols * 0.16));
      for (let m = 0; m < mutations; m++) {
        const pos = (Math.random() * colGlyphGrid.length) | 0;
        colGlyphGrid[pos] = (Math.random() * GLYPHS.length) | 0;
      }

      const primaryRgb = hexToRgb(palette.primary);
      const secondaryRgb = hexToRgb(palette.secondary);
      const headRgb = hexToRgb(palette.head);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';

      let buf = null;
      let count = cols;
      if (wasmReady) {
        count = wasm.step_rain(dt, speed, rows);
        buf = new Float32Array(wasmMem.buffer, wasm.get_rain_ptr(), count * STRIDE);
      } else {
        for (let i = 0; i < fallbackCols.length; i++) {
          const c = fallbackCols[i];
          c.y += dt * c.speed * speed;
          if (c.y - c.len > rows + 2) c.y = -c.len - Math.random() * 10;
        }
      }

      for (let pass = 0; pass < 2; pass++) {
        const isFront = pass === 1;
        const fontSize = isFront ? Math.round(cellSize * 0.86) : Math.round(cellSize * 0.68);
        ctx.font = `${isFront ? 600 : 500} ${fontSize}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;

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

            const gIdx =
              colGlyphGrid[i * strideRows + (((r % strideRows) + strideRows) % strideRows)];
            const ch = GLYPHS[gIdx % GLYPHS.length];

            if (k === 0) {
              const headAlpha = (isFront ? 0.96 : 0.45) * glow;
              if (isFront) {
                const rad = cellSize * 1.1;
                const rg = ctx.createRadialGradient(
                  x,
                  py + fontSize * 0.5,
                  1,
                  x,
                  py + fontSize * 0.5,
                  rad
                );
                rg.addColorStop(0, rgba(primaryRgb, 0.28 * glow));
                rg.addColorStop(1, rgba(primaryRgb, 0));
                ctx.fillStyle = rg;
                ctx.fillRect(x - rad, py + fontSize * 0.5 - rad, rad * 2, rad * 2);
              }
              ctx.fillStyle = rgba(headRgb, headAlpha);
            } else if (k <= 2) {
              ctx.fillStyle = rgba(primaryRgb, (isFront ? 0.85 : 0.36) * fade * glow);
            } else {
              const tailAlpha = fade * fade * (isFront ? 0.68 : 0.26) * glow;
              const col = k < trailLen * 0.45 ? primaryRgb : secondaryRgb;
              ctx.fillStyle = rgba(col, tailAlpha);
            }

            ctx.fillText(ch, x, py);
          }
        }
      }

      ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
      for (let y = 0; y < h; y += 4) {
        ctx.fillRect(0, y, w, 1);
      }
    }
  });
})();
