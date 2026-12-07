/**
 * Javier Galilea — Home Interactiva & Visual
 * javiergalilea.es
 */

(function () {
  'use strict';

  // --- 1. FONDO DE ESTRELLAS Y CONSTELACIONES SUAVES ---
  function initAmbient() {
    const canvas = document.getElementById('ambientCanvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    let w = 0;
    let h = 0;
    const dots = [];
    const COUNT = 50;

    function resize() {
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = w;
      canvas.height = h;
    }

    for (let i = 0; i < COUNT; i++) {
      dots.push({
        x: Math.random() * window.innerWidth,
        y: Math.random() * window.innerHeight,
        vx: (Math.random() - 0.5) * 0.25,
        vy: (Math.random() - 0.5) * 0.25,
        r: Math.random() * 1.5 + 0.5,
        alpha: Math.random() * 0.5 + 0.2
      });
    }

    window.addEventListener('resize', resize);
    resize();

    function renderAmbient() {
      ctx.clearRect(0, 0, w, h);

      for (let i = 0; i < dots.length; i++) {
        const d = dots[i];
        d.x += d.vx;
        d.y += d.vy;
        if (d.x < 0) d.x = w;
        if (d.x > w) d.x = 0;
        if (d.y < 0) d.y = h;
        if (d.y > h) d.y = 0;

        ctx.fillStyle = `rgba(148, 163, 184, ${d.alpha})`;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fill();

        for (let j = i + 1; j < dots.length; j++) {
          const d2 = dots[j];
          const distSq = (d.x - d2.x) ** 2 + (d.y - d2.y) ** 2;
          if (distSq < 14000) {
            const a = (1 - distSq / 14000) * 0.08;
            ctx.strokeStyle = `rgba(0, 245, 212, ${a})`;
            ctx.beginPath();
            ctx.moveTo(d.x, d.y);
            ctx.lineTo(d2.x, d2.y);
            ctx.stroke();
          }
        }
      }
      requestAnimationFrame(renderAmbient);
    }
    requestAnimationFrame(renderAmbient);
  }

  // --- 2. MINIATURA VIVA: PARTÍCULAS (P01) ---
  function initThumbParticles() {
    const canvas = document.getElementById('thumbParticles');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let w = 0, h = 0;

    const particles = [];
    const COUNT = 75;
    const colors = ['#00f5d4', '#3b82f6', '#9d4edd', '#f72585'];

    function resize() {
      const rect = canvas.parentElement.getBoundingClientRect();
      w = canvas.width = Math.floor(rect.width);
      h = canvas.height = Math.floor(rect.height);
    }

    for (let i = 0; i < COUNT; i++) {
      particles.push({
        x: Math.random() * 300,
        y: Math.random() * 200,
        vx: (Math.random() - 0.5) * 1.5,
        vy: (Math.random() - 0.5) * 1.5,
        color: colors[i % colors.length],
        r: Math.random() * 2 + 1
      });
    }

    window.addEventListener('resize', resize);
    resize();

    function draw(now) {
      ctx.fillStyle = 'rgba(5, 7, 12, 0.35)';
      ctx.fillRect(0, 0, w, h);

      const cx = w * 0.5 + Math.cos(now * 0.0015) * (w * 0.25);
      const cy = h * 0.5 + Math.sin(now * 0.002) * (h * 0.25);

      for (const p of particles) {
        // Atracción suave al centro orbital
        const dx = cx - p.x;
        const dy = cy - p.y;
        p.vx += dx * 0.0004;
        p.vy += dy * 0.0004;
        p.vx *= 0.98;
        p.vy *= 0.98;
        p.x += p.vx;
        p.y += p.vy;

        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      requestAnimationFrame(draw);
    }
    requestAnimationFrame(draw);
  }

  // --- 3. MINIATURA VIVA: AUTÓMATAS (P02) ---
  function initThumbAutomata() {
    const canvas = document.getElementById('thumbAutomata');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const cols = 26;
    const rows = 14;

    function draw(now) {
      const rect = canvas.parentElement.getBoundingClientRect();
      if (canvas.width !== Math.floor(rect.width)) {
        canvas.width = Math.floor(rect.width);
        canvas.height = Math.floor(rect.height);
      }
      const w = canvas.width;
      const h = canvas.height;
      ctx.fillStyle = '#05070c';
      ctx.fillRect(0, 0, w, h);

      const cw = w / cols;
      const ch = h / rows;
      const t = now * 0.002;

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const val = Math.sin(c * 0.4 + t) * Math.cos(r * 0.5 - t * 0.7);
          if (val > 0.1) {
            const alpha = Math.min(0.85, (val - 0.1) * 1.1);
            ctx.fillStyle = val > 0.55 ? `rgba(0, 245, 212, ${alpha})` : `rgba(59, 130, 246, ${alpha * 0.7})`;
            ctx.beginPath();
            ctx.roundRect(c * cw + 2, r * ch + 2, cw - 4, ch - 4, 3);
            ctx.fill();
          }
        }
      }
      requestAnimationFrame(draw);
    }
    requestAnimationFrame(draw);
  }

  // --- 4. MINIATURA VIVA: ONDAS Y AUDIO (P03) ---
  function initThumbWaves() {
    const canvas = document.getElementById('thumbWaves');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    function draw(now) {
      const rect = canvas.parentElement.getBoundingClientRect();
      if (canvas.width !== Math.floor(rect.width)) {
        canvas.width = Math.floor(rect.width);
        canvas.height = Math.floor(rect.height);
      }
      const w = canvas.width;
      const h = canvas.height;
      ctx.fillStyle = '#05070c';
      ctx.fillRect(0, 0, w, h);

      const t = now * 0.0025;
      const waves = [
        { col: 'rgba(0, 245, 212, 0.75)', amp: 26, freq: 0.02, speed: 1.0 },
        { col: 'rgba(59, 130, 246, 0.6)', amp: 20, freq: 0.025, speed: -1.2 },
        { col: 'rgba(157, 78, 221, 0.5)', amp: 30, freq: 0.015, speed: 0.8 }
      ];

      for (const wave of waves) {
        ctx.strokeStyle = wave.col;
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let x = 0; x <= w; x += 4) {
          const y = h * 0.5 + Math.sin(x * wave.freq + t * wave.speed) * wave.amp * Math.sin((x / w) * Math.PI);
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      requestAnimationFrame(draw);
    }
    requestAnimationFrame(draw);
  }

  // --- 5. MINIATURA VIVA: DISPOSITIVO (P04) ---
  function initThumbDevice() {
    const canvas = document.getElementById('thumbDevice');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    function draw(now) {
      const rect = canvas.parentElement.getBoundingClientRect();
      if (canvas.width !== Math.floor(rect.width)) {
        canvas.width = Math.floor(rect.width);
        canvas.height = Math.floor(rect.height);
      }
      const w = canvas.width;
      const h = canvas.height;
      ctx.fillStyle = '#05070c';
      ctx.fillRect(0, 0, w, h);

      const t = now * 0.002;
      const bars = 16;
      const bw = (w - 40) / bars;

      for (let i = 0; i < bars; i++) {
        const val = (Math.sin(i * 0.45 + t) + 1) * 0.5;
        const bh = val * (h * 0.55);
        ctx.fillStyle = i % 2 === 0 ? 'rgba(0, 245, 212, 0.7)' : 'rgba(59, 130, 246, 0.7)';
        ctx.fillRect(20 + i * bw, h - 25 - bh, bw - 4, bh);
      }
      requestAnimationFrame(draw);
    }
    requestAnimationFrame(draw);
  }

  // --- 6. MINIATURA VIVA: FRACTALES (P05) ---
  function initThumbFractals() {
    const canvas = document.getElementById('thumbFractals');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    function draw(now) {
      const rect = canvas.parentElement.getBoundingClientRect();
      if (canvas.width !== Math.floor(rect.width)) {
        canvas.width = Math.floor(rect.width);
        canvas.height = Math.floor(rect.height);
      }
      const w = canvas.width;
      const h = canvas.height;
      ctx.fillStyle = 'rgba(5, 7, 12, 0.32)';
      ctx.fillRect(0, 0, w, h);

      const cx = w * 0.5;
      const cy = h * 0.5;
      const t = now * 0.0018;
      const arms = 5;
      const pointsPerArm = 26;
      const maxR = Math.min(w, h) * 0.42;
      const palette = ['#00f5d4', '#3b82f6', '#9d4edd', '#f72585'];

      for (let a = 0; a < arms; a++) {
        const baseAngle = (a * Math.PI * 2) / arms + t * 0.7;
        for (let i = 1; i <= pointsPerArm; i++) {
          const frac = i / pointsPerArm;
          const r = frac * maxR;
          const spiral = baseAngle + frac * 4.2 + Math.sin(t + frac * 6.0) * 0.35;
          const x = cx + Math.cos(spiral) * r;
          const y = cy + Math.sin(spiral) * r * 0.82;

          ctx.fillStyle = palette[(i + a) % palette.length];
          ctx.beginPath();
          ctx.arc(x, y, (1 - frac * 0.5) * 2.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      requestAnimationFrame(draw);
    }
    requestAnimationFrame(draw);
  }

  // --- 7. MINIATURA VIVA: RELOJ CÓSMICO (P06) ---
  function initThumbClock() {
    const canvas = document.getElementById('thumbClock');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    function draw(now) {
      const rect = canvas.parentElement.getBoundingClientRect();
      if (canvas.width !== Math.floor(rect.width)) {
        canvas.width = Math.floor(rect.width);
        canvas.height = Math.floor(rect.height);
      }
      const w = canvas.width;
      const h = canvas.height;
      ctx.fillStyle = '#020306';
      ctx.fillRect(0, 0, w, h);

      const cx = w * 0.5;
      const cy = h * 0.5;
      const t = now * 0.001;
      const rings = 12;
      const colors = ['#00f5d4', '#3b82f6', '#9d4edd', '#f72585'];

      for (let i = 0; i < rings; i++) {
        const rawZ = (i / rings + t * 0.4) % 1.0;
        const z = rawZ * rawZ;
        const r = z * (w * 0.48) + 2;
        const alpha = z * 0.85 + 0.1;

        ctx.strokeStyle = colors[i % colors.length];
        ctx.globalAlpha = alpha;
        ctx.lineWidth = Math.max(1, z * 2.2);

        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1.0;
      requestAnimationFrame(draw);
    }
    requestAnimationFrame(draw);
  }

  // --- 8. MINIATURA VIVA: NOTICIAS (P07) ---
  function initThumbNews() {
    const canvas = document.getElementById('thumbNews');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    function draw(now) {
      const rect = canvas.parentElement.getBoundingClientRect();
      if (canvas.width !== Math.floor(rect.width)) {
        canvas.width = Math.floor(rect.width);
        canvas.height = Math.floor(rect.height);
      }
      const w = canvas.width;
      const h = canvas.height;
      ctx.fillStyle = '#06080e';
      ctx.fillRect(0, 0, w, h);

      const t = now * 0.0015;
      const cards = 4;
      const cw = (w - 30) / cards;

      for (let i = 0; i < cards; i++) {
        const offset = Math.sin(t + i * 1.2) * 12;
        const x = 15 + i * cw;
        const y = 30 + offset;
        const cardH = h - 60;

        ctx.fillStyle = 'rgba(13, 17, 26, 0.85)';
        ctx.strokeStyle = 'rgba(0, 245, 212, 0.25)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(x, y, cw - 6, cardH, 8);
        ctx.fill();
        ctx.stroke();

        // Mini foto simulada
        ctx.fillStyle = i % 2 === 0 ? 'rgba(0, 245, 212, 0.2)' : 'rgba(59, 130, 246, 0.2)';
        ctx.fillRect(x + 4, y + 4, cw - 14, cardH * 0.42);

        // Líneas de texto simuladas
        ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
        ctx.fillRect(x + 4, y + cardH * 0.55, cw - 18, 3);
        ctx.fillStyle = 'rgba(148, 163, 184, 0.35)';
        ctx.fillRect(x + 4, y + cardH * 0.7, cw - 24, 3);
        ctx.fillRect(x + 4, y + cardH * 0.82, cw - 30, 3);
      }

      requestAnimationFrame(draw);
    }
    requestAnimationFrame(draw);
  }

  // --- 9. MINIATURA VIVA: TIPOGRAFÍA 3D (P08) ---
  function initThumbLetters3d() {
    const canvas = document.getElementById('thumbLetters3d');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    // Construir puntos 3D del texto "JG" + "JAVIER" en offscreen canvas
    const off = document.createElement('canvas');
    off.width = 120;
    off.height = 52;
    const octx = off.getContext('2d');
    octx.fillStyle = '#000';
    octx.fillRect(0, 0, 120, 52);
    octx.fillStyle = '#fff';
    octx.font = '900 22px -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif';
    octx.textAlign = 'center';
    octx.textBaseline = 'middle';
    octx.fillText('JAVIER', 60, 16);
    octx.font = '900 19px -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif';
    octx.fillText('GALILEA', 60, 38);

    const data = octx.getImageData(0, 0, 120, 52).data;
    const voxels = [];
    const zLayers = [-8, 0, 8];
    const palette = ['#00f5d4', '#3b82f6', '#9d4edd', '#f72585'];

    for (let y = 0; y < 52; y += 2) {
      for (let x = 0; x < 120; x += 2) {
        if (data[(y * 120 + x) * 4] > 128) {
          for (let l = 0; l < zLayers.length; l++) {
            if (l === 1 && (x + y) % 4 !== 0) continue;
            voxels.push({
              x: (x - 60) * 1.95,
              y: (y - 26) * 1.95,
              z: zLayers[l],
              col: palette[Math.floor((x / 120) * palette.length) % palette.length],
              front: l === zLayers.length - 1
            });
          }
        }
      }
    }

    function draw(now) {
      const rect = canvas.parentElement.getBoundingClientRect();
      if (canvas.width !== Math.floor(rect.width)) {
        canvas.width = Math.floor(rect.width);
        canvas.height = Math.floor(rect.height);
      }
      const w = canvas.width;
      const h = canvas.height;
      ctx.fillStyle = '#05070c';
      ctx.fillRect(0, 0, w, h);

      const t = now * 0.0016;
      const rotY = Math.sin(t) * 0.52;
      const rotX = Math.cos(t * 0.7) * 0.22;
      const sinY = Math.sin(rotY), cosY = Math.cos(rotY);
      const sinX = Math.sin(rotX), cosX = Math.cos(rotX);
      const cx = w * 0.5;
      const cy = h * 0.5;

      for (let i = 0; i < voxels.length; i++) {
        const v = voxels[i];
        const waveZ = v.z + Math.sin(t * 2.2 + v.x * 0.04) * 7;
        const rx = v.x * cosY + waveZ * sinY;
        const rz1 = -v.x * sinY + waveZ * cosY;
        const ry = v.y * cosX - rz1 * sinX;
        const rz = v.y * sinX + rz1 * cosX;

        const scale = 240 / (240 + rz);
        const sx = cx + rx * scale;
        const sy = cy + ry * scale;
        const sz = Math.max(1.5, 2.7 * scale);

        ctx.fillStyle = v.front ? v.col : 'rgba(59, 130, 246, 0.38)';
        ctx.fillRect(sx - sz * 0.5, sy - sz * 0.5, sz, sz);
      }

      requestAnimationFrame(draw);
    }
    requestAnimationFrame(draw);
  }

  // --- 10. MINIATURA VIVA: RADAR & TRACKS 3 LETRAS (P09) ---
  function initThumbTracks() {
    const canvas = document.getElementById('thumbTracks');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    const agents = [
      { id: 'JGG', col: '#00f5d4', phase: 0.0, speed: 1.0, rx: 0.34, ry: 0.28, trail: [] },
      { id: 'ANA', col: '#f72585', phase: 2.1, speed: -0.85, rx: 0.28, ry: 0.34, trail: [] },
      { id: 'MAX', col: '#3b82f6', phase: 4.2, speed: 0.72, rx: 0.38, ry: 0.22, trail: [] }
    ];

    function draw(now) {
      const rect = canvas.parentElement.getBoundingClientRect();
      if (canvas.width !== Math.floor(rect.width)) {
        canvas.width = Math.floor(rect.width);
        canvas.height = Math.floor(rect.height);
      }
      const w = canvas.width;
      const h = canvas.height;
      ctx.fillStyle = '#04060b';
      ctx.fillRect(0, 0, w, h);

      // Rejilla cartográfica oscura
      ctx.strokeStyle = 'rgba(0, 245, 212, 0.06)';
      ctx.lineWidth = 1;
      for (let x = 24; x < w; x += 32) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = 20; y < h; y += 32) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      const t = now * 0.0014;
      const cx = w * 0.5;
      const cy = h * 0.54;

      for (const a of agents) {
        const ang = t * a.speed + a.phase;
        const x = cx + Math.cos(ang) * (w * a.rx) + Math.sin(ang * 2.1) * 14;
        const y = cy + Math.sin(ang * 1.3) * (h * a.ry);

        a.trail.push({ x, y });
        if (a.trail.length > 42) a.trail.shift();

        if (a.trail.length > 1) {
          ctx.strokeStyle = a.col;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          for (let i = 0; i < a.trail.length; i++) {
            if (i === 0) ctx.moveTo(a.trail[i].x, a.trail[i].y);
            else ctx.lineTo(a.trail[i].x, a.trail[i].y);
          }
          ctx.stroke();
        }

        // Baliza y código de 3 letras
        ctx.fillStyle = a.col;
        ctx.beginPath();
        ctx.arc(x, y, 4, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = 'rgba(7, 10, 18, 0.88)';
        ctx.strokeStyle = a.col;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(x - 16, y - 20, 32, 13, 4);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#f8fafc';
        ctx.font = '800 8.5px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(a.id, x, y - 13);
      }

      requestAnimationFrame(draw);
    }
    requestAnimationFrame(draw);
  }

  // --- 11. MINIATURA VIVA: VISOR DE PIEZAS 3D (P10) ---
  function initThumbVisor3d() {
    const canvas = document.getElementById('thumbVisor3d');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    // Construir malla simplificada de piñón helicoidal 3D (top y bottom rings)
    const teeth = 12;
    const ringPts = [];
    for (let t = 0; t < teeth; t++) {
      const base = (t / teeth) * Math.PI * 2;
      const step = (Math.PI * 2) / teeth;
      ringPts.push([base, 0.72], [base + step * 0.2, 0.94], [base + step * 0.5, 0.94], [base + step * 0.7, 0.72]);
    }
    const pts3d = [];
    const edges = [];
    const twist = 0.18;
    const halfH = 0.24;
    const n = ringPts.length;
    for (let i = 0; i < n; i++) {
      const [a, r] = ringPts[i];
      pts3d.push([Math.cos(a) * r, -halfH, Math.sin(a) * r]);
      pts3d.push([Math.cos(a + twist) * r, halfH, Math.sin(a + twist) * r]);
      const ni = (i + 1) % n;
      edges.push([i * 2, ni * 2]);
      edges.push([i * 2 + 1, ni * 2 + 1]);
      if (i % 2 === 0) edges.push([i * 2, i * 2 + 1]);
    }

    // Anillo central del cubo
    const hubSegs = 16;
    const hubBase = pts3d.length;
    for (let i = 0; i < hubSegs; i++) {
      const a = (i / hubSegs) * Math.PI * 2;
      const r = 0.34;
      pts3d.push([Math.cos(a) * r, -0.32, Math.sin(a) * r]);
      pts3d.push([Math.cos(a) * r, 0.32, Math.sin(a) * r]);
      const ni = (i + 1) % hubSegs;
      edges.push([hubBase + i * 2, hubBase + ni * 2]);
      edges.push([hubBase + i * 2 + 1, hubBase + ni * 2 + 1]);
      if (i % 2 === 0) edges.push([hubBase + i * 2, hubBase + i * 2 + 1]);
    }

    function draw(now) {
      const rect = canvas.parentElement.getBoundingClientRect();
      if (canvas.width !== Math.floor(rect.width)) {
        canvas.width = Math.floor(rect.width);
        canvas.height = Math.floor(rect.height);
      }
      const w = canvas.width;
      const h = canvas.height;
      ctx.fillStyle = '#05070c';
      ctx.fillRect(0, 0, w, h);

      const t = now * 0.0012;
      const yaw = t * 0.85;
      const pitch = 0.55 + Math.sin(t * 0.7) * 0.16;
      const cy = Math.cos(yaw), sy = Math.sin(yaw);
      const cp = Math.cos(pitch), sp = Math.sin(pitch);

      // Rejilla CAD de fondo en perspectiva
      ctx.strokeStyle = 'rgba(0, 245, 212, 0.08)';
      ctx.lineWidth = 1;
      for (let g = -3; g <= 3; g++) {
        const yOff = h * 0.72 + g * 8;
        ctx.beginPath();
        ctx.moveTo(w * 0.15, yOff);
        ctx.lineTo(w * 0.85, yOff);
        ctx.stroke();
      }

      const scale = Math.min(w, h) * 0.39;
      const cx = w * 0.5;
      const cyPos = h * 0.48;
      const proj = new Array(pts3d.length);

      for (let i = 0; i < pts3d.length; i++) {
        const [x, y, z] = pts3d[i];
        const rx = x * cy - z * sy;
        const rz1 = x * sy + z * cy;
        const ry = y * cp - rz1 * sp;
        const rz = y * sp + rz1 * cp;
        const pScale = 3.2 / (3.2 - rz * 0.55);
        proj[i] = [cx + rx * scale * pScale, cyPos - ry * scale * pScale, rz];
      }

      // Ejes mini en esquina
      ctx.strokeStyle = 'rgba(59, 130, 246, 0.55)';
      ctx.lineWidth = 1.3;
      for (let i = 0; i < edges.length; i++) {
        const [a, b] = edges[i];
        const pa = proj[a], pb = proj[b];
        const depth = (pa[2] + pb[2]) * 0.5;
        ctx.strokeStyle = depth > 0
          ? 'rgba(0, 245, 212, 0.82)'
          : 'rgba(59, 130, 246, 0.35)';
        ctx.beginPath();
        ctx.moveTo(pa[0], pa[1]);
        ctx.lineTo(pb[0], pb[1]);
        ctx.stroke();
      }

      // Puntos destacados en los dientes frontales
      ctx.fillStyle = '#00f5d4';
      for (let i = 0; i < n * 2; i += 4) {
        const p = proj[i + 1];
        if (p[2] > 0) {
          ctx.beginPath();
          ctx.arc(p[0], p[1], 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      requestAnimationFrame(draw);
    }
    requestAnimationFrame(draw);
  }

  // --- 12. MINIATURA VIVA: ESCÁNER DE RED & PING LAN (P11) ---
  function initThumbNetPing() {
    const canvas = document.getElementById('thumbNetPing');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    const nodes = [
      { ang: 0.4, rad: 0.48, label: '.10 NAS', col: '#00f5d4' },
      { ang: 1.55, rad: 0.72, label: '.15 RPi', col: '#3b82f6' },
      { ang: 2.75, rad: 0.62, label: '.32 Mac', col: '#00f5d4' },
      { ang: 3.9, rad: 0.82, label: '.54 iOS', col: '#a855f7' },
      { ang: 5.1, rad: 0.56, label: '.70 Printer', col: '#ffbe0b' },
    ];

    function draw(now) {
      const rect = canvas.parentElement.getBoundingClientRect();
      if (canvas.width !== Math.floor(rect.width)) {
        canvas.width = Math.floor(rect.width);
        canvas.height = Math.floor(rect.height);
      }
      const w = canvas.width;
      const h = canvas.height;
      ctx.fillStyle = '#05070c';
      ctx.fillRect(0, 0, w, h);

      const t = now * 0.001;
      const cx = w * 0.36;
      const cy = h * 0.5;
      const maxR = Math.min(w * 0.28, h * 0.41);

      // Anillos de radar
      ctx.strokeStyle = 'rgba(0, 245, 212, 0.14)';
      ctx.lineWidth = 1;
      for (const f of [0.35, 0.68, 1]) {
        ctx.beginPath();
        ctx.arc(cx, cy, maxR * f, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Barrido sonar
      const sweep = (t * 1.45) % (Math.PI * 2);
      const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, maxR);
      grad.addColorStop(0, 'rgba(0, 245, 212, 0.03)');
      grad.addColorStop(1, 'rgba(0, 245, 212, 0.26)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, maxR, sweep - 0.65, sweep);
      ctx.closePath();
      ctx.fill();

      // Nodos LAN y enlaces
      for (const n of nodes) {
        const nx = cx + Math.cos(n.ang) * (maxR * n.rad);
        const ny = cy + Math.sin(n.ang) * (maxR * n.rad);
        ctx.strokeStyle = 'rgba(59, 130, 246, 0.25)';
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(nx, ny);
        ctx.stroke();

        ctx.fillStyle = n.col;
        ctx.beginPath();
        ctx.arc(nx, ny, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Gateway central
      ctx.fillStyle = '#3b82f6';
      ctx.beginPath();
      ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
      ctx.fill();

      // Mini osciloscopio Ping RTT a la derecha
      const gx = w * 0.65;
      const gw = w * 0.3;
      const gy = h * 0.34;
      const gh = h * 0.36;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.strokeRect(gx, gy, gw, gh);

      ctx.strokeStyle = '#00f5d4';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let i = 0; i <= 18; i++) {
        const px = gx + (i / 18) * gw;
        const amp = Math.sin(i * 0.65 - t * 3.8) * 0.26 + Math.cos(i * 1.3 - t * 2.1) * 0.14;
        const py = gy + gh * (0.52 - amp);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 9px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText('RTT 1.8 ms · OUI', gx, gy - 6);

      requestAnimationFrame(draw);
    }
    requestAnimationFrame(draw);
  }

  // Miniatura 12: Cámaras DGT en Tiempo Real
  function initThumbCamaras() {
    const canvas = document.getElementById('thumbCamaras');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let w = (canvas.width = canvas.offsetWidth || 300);
    let h = (canvas.height = canvas.offsetHeight || 160);

    let t = 0;
    function draw() {
      t += 0.025;
      ctx.fillStyle = '#0a0d16';
      ctx.fillRect(0, 0, w, h);

      // Perspectiva de carretera estilizada con líneas de fuga
      const horizonY = h * 0.42;
      const vanishX = w * 0.5;

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, horizonY);
      ctx.lineTo(w, horizonY);
      ctx.stroke();

      // Bordes de la calzada
      ctx.strokeStyle = 'rgba(0, 245, 212, 0.35)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(vanishX - 10, horizonY);
      ctx.lineTo(w * 0.08, h);
      ctx.moveTo(vanishX + 10, horizonY);
      ctx.lineTo(w * 0.92, h);
      ctx.stroke();

      // Línea discontinua central de la autovía
      ctx.strokeStyle = '#00f5d4';
      ctx.lineWidth = 2.2;
      const dashes = 6;
      for (let i = 0; i < dashes; i++) {
        const offset = ((i / dashes) + (t * 0.6)) % 1;
        const y1 = horizonY + offset * offset * (h - horizonY);
        const y2 = horizonY + Math.min(1, offset + 0.09) * Math.min(1, offset + 0.09) * (h - horizonY);
        const x1 = vanishX;
        const x2 = vanishX;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }

      // Cuadro delimitador de visor de cámara (CCTV / DGT)
      const bx = w * 0.16;
      const by = h * 0.15;
      const bw = w * 0.68;
      const bh = h * 0.72;

      ctx.strokeStyle = 'rgba(59, 130, 246, 0.45)';
      ctx.lineWidth = 1;
      const corner = 10;
      // Esquinas de visor HUD
      ctx.beginPath();
      ctx.moveTo(bx, by + corner); ctx.lineTo(bx, by); ctx.lineTo(bx + corner, by);
      ctx.moveTo(bx + bw - corner, by); ctx.lineTo(bx + bw, by); ctx.lineTo(bx + bw, by + corner);
      ctx.moveTo(bx + bw, by + bh - corner); ctx.lineTo(bx + bw, by + bh); ctx.lineTo(bx + bw - corner, by + bh);
      ctx.moveTo(bx + corner, by + bh); ctx.lineTo(bx, by + bh); ctx.lineTo(bx, by + bh - corner);
      ctx.stroke();

      // Punto rojo REC / LIVE parpadeante
      const blink = Math.sin(t * 5) > 0;
      ctx.fillStyle = blink ? '#ef4444' : 'rgba(239, 68, 68, 0.2)';
      ctx.beginPath();
      ctx.arc(bx + 12, by + 12, 3.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ef4444';
      ctx.font = '700 8.5px ui-monospace, monospace';
      ctx.fillText('LIVE DGT', bx + 20, by + 15);

      // Distintivo de Autovía y PK
      ctx.fillStyle = '#3b82f6';
      ctx.fillRect(bx + bw - 68, by + 6, 60, 14);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 9px ui-monospace, monospace';
      ctx.fillText('A-1 · PK 76', bx + bw - 64, by + 17);

      requestAnimationFrame(draw);
    }
    requestAnimationFrame(draw);
  }

  // Miniatura 13: Radares DGT & Cinemómetros
  function initThumbRadares() {
    const canvas = document.getElementById('thumbRadares');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let w = (canvas.width = canvas.offsetWidth || 300);
    let h = (canvas.height = canvas.offsetHeight || 160);

    const cx = w * 0.5;
    const cy = h * 0.5;
    const maxR = Math.min(w, h) * 0.42;

    const blips = [
      { angle: 0.6, dist: 0.38, type: 'fijo' },
      { angle: 1.8, dist: 0.65, type: 'tramo' },
      { angle: 3.4, dist: 0.82, type: 'fijo' },
      { angle: 4.9, dist: 0.52, type: 'fijo' }
    ];

    let sweepAngle = 0;
    function draw() {
      sweepAngle += 0.045;
      if (sweepAngle > Math.PI * 2) sweepAngle -= Math.PI * 2;

      ctx.fillStyle = '#080a12';
      ctx.fillRect(0, 0, w, h);

      // Círculos concéntricos de radar
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.2)';
      ctx.lineWidth = 1;
      for (let r = 1; r <= 3; r++) {
        ctx.beginPath();
        ctx.arc(cx, cy, (maxR / 3) * r, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Ejes en cruz
      ctx.beginPath();
      ctx.moveTo(cx - maxR, cy); ctx.lineTo(cx + maxR, cy);
      ctx.moveTo(cx, cy - maxR); ctx.lineTo(cx, cy + maxR);
      ctx.stroke();

      // Haz rotatorio de escaneo
      const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, maxR);
      grad.addColorStop(0, 'rgba(239, 68, 68, 0.35)');
      grad.addColorStop(1, 'rgba(239, 68, 68, 0.02)');

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, maxR, sweepAngle - 0.45, sweepAngle);
      ctx.closePath();
      ctx.fill();

      // Línea frontal de barrido
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(sweepAngle) * maxR, cy + Math.sin(sweepAngle) * maxR);
      ctx.stroke();

      // Blips / Ecos de radares detectados
      blips.forEach(b => {
        const bx = cx + Math.cos(b.angle) * (b.dist * maxR);
        const by = cy + Math.sin(b.angle) * (b.dist * maxR);

        let diff = (sweepAngle - b.angle + Math.PI * 2) % (Math.PI * 2);
        let alpha = diff < 1.2 ? 1 - diff / 1.2 : 0.2;

        const color = b.type === 'fijo' ? `rgba(239, 68, 68, ${alpha})` : `rgba(245, 158, 11, ${alpha})`;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(bx, by, 3.5, 0, Math.PI * 2);
        ctx.fill();

        if (diff < 0.3) {
          ctx.strokeStyle = color;
          ctx.beginPath();
          ctx.arc(bx, by, 7, 0, Math.PI * 2);
          ctx.stroke();
        }
      });

      // Centro del radar (usuario)
      ctx.fillStyle = '#00f5d4';
      ctx.beginPath();
      ctx.arc(cx, cy, 3, 0, Math.PI * 2);
      ctx.fill();

      // Señal de velocidad 120 en esquina
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(w - 24, 24, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = '#000000';
      ctx.font = '800 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('120', w - 24, 25);
      ctx.textAlign = 'start';
      ctx.textBaseline = 'alphabetic';

      requestAnimationFrame(draw);
    }
    requestAnimationFrame(draw);
  }

  // Miniatura 14: Radar Alert Móvil & Tablet
  function initThumbRadarAlert() {
    const canvas = document.getElementById('thumbRadarAlert');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let w = (canvas.width = canvas.offsetWidth || 300);
    let h = (canvas.height = canvas.offsetHeight || 160);

    let t = 0;
    function draw() {
      t += 0.035;
      ctx.fillStyle = '#05070d';
      ctx.fillRect(0, 0, w, h);

      const speed = Math.round(112 + Math.sin(t * 0.9) * 18);
      const overspeed = speed > 120;

      // Arco velocímetro izquierdo
      const gx = w * 0.34;
      const gy = h * 0.56;
      const r = Math.min(w, h) * 0.32;

      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.beginPath();
      ctx.arc(gx, gy, r, Math.PI * 0.78, Math.PI * 2.22);
      ctx.stroke();

      const frac = Math.min(1, speed / 180);
      ctx.strokeStyle = overspeed ? '#ef4444' : '#00f5d4';
      ctx.beginPath();
      ctx.arc(gx, gy, r, Math.PI * 0.78, Math.PI * 0.78 + frac * Math.PI * 1.44);
      ctx.stroke();

      ctx.fillStyle = overspeed ? '#fecaca' : '#ffffff';
      ctx.font = '900 24px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(speed), gx, gy - 2);

      ctx.fillStyle = '#94a3b8';
      ctx.font = '700 8px ui-monospace, monospace';
      ctx.fillText('KM/H', gx, gy + 16);

      // Señal R-301 + distancia derecha
      const rx = w * 0.74;
      const ry = h * 0.36;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(rx, ry, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.fillStyle = '#09090b';
      ctx.font = '900 13px sans-serif';
      ctx.fillText('120', rx, ry + 1);

      // Píldora distancia radar próximo
      const distM = Math.max(120, Math.round(680 - ((t * 45) % 550)));
      ctx.fillStyle = overspeed ? 'rgba(239,68,68,0.22)' : 'rgba(245,158,11,0.18)';
      ctx.strokeStyle = overspeed ? '#ef4444' : '#f59e0b';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(w * 0.56, h * 0.62, w * 0.36, 26, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#f8fafc';
      ctx.font = '700 10px ui-monospace, monospace';
      ctx.fillText(`📡 ${distM} m`, w * 0.74, h * 0.62 + 13);

      ctx.textAlign = 'start';
      ctx.textBaseline = 'alphabetic';
      requestAnimationFrame(draw);
    }
    requestAnimationFrame(draw);
  }

  // Miniatura 15: Bombo Digital · Capi Club
  function initThumbSorteo() {
    const canvas = document.getElementById('thumbSorteo');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const colors = ['#f59e0b', '#06b6d4', '#3b82f6', '#f43f5e', '#10b981'];
    const balls = [];
    for (let i = 0; i < 18; i++) {
      balls.push({
        angle: i * 2.39996, // ángulo áureo para distribución homogénea
        dist: 10 + ((i * 19) % 44),
        speed: 0.9 + (i % 4) * 0.25,
        col: colors[i % colors.length]
      });
    }

    function draw(now) {
      const rect = canvas.parentElement.getBoundingClientRect();
      if (canvas.width !== Math.floor(rect.width) && rect.width > 0) {
        canvas.width = Math.floor(rect.width);
        canvas.height = Math.floor(rect.height);
      }
      const w = canvas.width || 300;
      const h = canvas.height || 200;
      const t = now * 0.002;

      ctx.fillStyle = '#050811';
      ctx.fillRect(0, 0, w, h);

      const cx = w * 0.36;
      const cy = h * 0.52;
      const r = Math.min(w, h) * 0.36;

      // Jaula del bombo giratoria
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = '#0b1426';
      ctx.fill();
      ctx.clip();

      ctx.strokeStyle = 'rgba(148, 163, 184, 0.18)';
      ctx.lineWidth = 1.2;
      for (let s = 0; s < 8; s++) {
        const a = t + (s * Math.PI) / 4;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
        ctx.stroke();
      }

      // Bolas rebotando dentro
      for (let i = 0; i < balls.length; i++) {
        const b = balls[i];
        const a = b.angle + t * b.speed;
        const rad = Math.min(r - 9, (b.dist / 54) * (r - 10));
        const bx = cx + Math.cos(a) * rad;
        const by = cy + Math.sin(a) * rad * 0.92 + r * 0.08;
        ctx.fillStyle = b.col;
        ctx.beginPath();
        ctx.arc(bx, by, 7.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(bx, by, 4.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Aro dorado/cian del bombo
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();

      // Bola ganadora destacada a la derecha
      const gx = w * 0.77;
      const gy = h * 0.5;
      const gr = 27 + Math.sin(t * 2) * 1.5;

      const glow = ctx.createRadialGradient(gx, gy, 4, gx, gy, gr * 1.6);
      glow.addColorStop(0, 'rgba(251, 191, 36, 0.35)');
      glow.addColorStop(1, 'rgba(251, 191, 36, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(gx, gy, gr * 1.6, 0, Math.PI * 2);
      ctx.fill();

      const grad = ctx.createRadialGradient(gx - 8, gy - 8, 3, gx, gy, gr);
      grad.addColorStop(0, '#fde047');
      grad.addColorStop(0.6, '#f59e0b');
      grad.addColorStop(1, '#92400e');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(gx, gy, gr, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(gx, gy, gr * 0.62, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#070b14';
      ctx.font = '800 15px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('42', gx, gy + 1);

      ctx.fillStyle = '#00f5d4';
      ctx.font = '700 9px ui-monospace, monospace';
      ctx.fillText('CAPI CLUB', gx, gy + gr + 15);

      ctx.textAlign = 'start';
      ctx.textBaseline = 'alphabetic';
      requestAnimationFrame(draw);
    }
    requestAnimationFrame(draw);
  }

  // --- 17. MINIATURA VIVA: SALVAPANTALLAS GALERÍA (P16) ---
  function initThumbSalvapantallas() {
    const canvas = document.getElementById('thumbSalvapantallas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    const stars = [];
    for (let i = 0; i < 36; i++) {
      stars.push({
        x: Math.random(),
        y: Math.random() * 0.78,
        r: Math.random() * 1.2 + 0.4,
        p: Math.random() * Math.PI * 2
      });
    }

    function draw(now) {
      const rect = canvas.parentElement.getBoundingClientRect();
      if (canvas.width !== Math.floor(rect.width)) {
        canvas.width = Math.floor(rect.width);
        canvas.height = Math.floor(rect.height);
      }
      const w = canvas.width;
      const h = canvas.height;
      const t = now * 0.0014;

      // Cielo ártico degradado
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#020712');
      bg.addColorStop(0.65, '#041828');
      bg.addColorStop(1, '#02070e');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Estrellas suaves
      for (let i = 0; i < stars.length; i++) {
        const s = stars[i];
        const a = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(t * 2 + s.p));
        ctx.fillStyle = `rgba(226, 240, 255, ${a.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Cortinas de aurora boreales en miniatura
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const cols = 38;
      const cw = w / cols;
      const ribbons = [
        { base: 0.42, col: [0, 245, 184], spd: 1.0, ph: 0 },
        { base: 0.54, col: [56, 189, 248], spd: -0.75, ph: 1.8 }
      ];
      for (let r = 0; r < ribbons.length; r++) {
        const rb = ribbons[r];
        for (let i = 0; i <= cols; i++) {
          const u = i / cols;
          const x = u * w;
          const yBase =
            h * rb.base +
            Math.sin(u * 5.2 + t * rb.spd + rb.ph) * 18 +
            Math.cos(u * 9.0 - t * 1.1) * 7;
          const ch = h * (0.28 + 0.14 * Math.sin(u * 6 - t + rb.ph));
          const edge = Math.sin(u * Math.PI);
          const a = edge * 0.24;
          const g = ctx.createLinearGradient(x, yBase + 6, x, yBase - ch);
          g.addColorStop(0, `rgba(${rb.col[0]}, ${rb.col[1]}, ${rb.col[2]}, 0)`);
          g.addColorStop(0.22, `rgba(${rb.col[0]}, ${rb.col[1]}, ${rb.col[2]}, ${a.toFixed(3)})`);
          g.addColorStop(1, `rgba(${rb.col[0]}, ${rb.col[1]}, ${rb.col[2]}, 0)`);
          ctx.fillStyle = g;
          ctx.fillRect(x - cw * 0.7, yBase - ch, cw * 1.4, ch + 6);
        }
      }
      ctx.restore();

      // Silueta de horizonte montañoso
      ctx.fillStyle = '#02060c';
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let x = 0; x <= w; x += 14) {
        const u = x / Math.max(1, w);
        const peak =
          h * 0.84 -
          (Math.sin(u * 9.5 + 0.7) * 8 + Math.cos(u * 18) * 4 + 8);
        ctx.lineTo(x, peak);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      // Pequeña insignia de 4 escenas en la esquina inferior
      const dots = ['#00f5d4', '#bae6fd', '#10f5a0', '#38bdf8'];
      const activeDot = Math.floor(now / 1800) % 4;
      for (let d = 0; d < 4; d++) {
        ctx.fillStyle = d === activeDot ? dots[d] : 'rgba(148, 163, 184, 0.32)';
        ctx.beginPath();
        ctx.arc(w * 0.5 - 18 + d * 12, h - 12, d === activeDot ? 3.2 : 2.1, 0, Math.PI * 2);
        ctx.fill();
      }

      requestAnimationFrame(draw);
    }
    requestAnimationFrame(draw);
  }

  // --- 18. MINIATURA VIVA: BINGO PRO ONLINE (P17) ---
  function initThumbBingoPro() {
    const canvas = document.getElementById('thumbBingoPro');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const ballCols = ['#f5b938', '#e11d48', '#10b981', '#0ea5e9', '#ea580c', '#14b8a6'];
    const balls = [];
    for (let i = 0; i < 16; i++) {
      balls.push({
        a: (i / 16) * Math.PI * 2,
        r: 12 + (i % 3) * 11,
        spd: 0.9 + (i % 4) * 0.28,
        col: ballCols[i % ballCols.length]
      });
    }

    function draw(now) {
      const rect = canvas.parentElement.getBoundingClientRect();
      if (canvas.width !== Math.floor(rect.width)) {
        canvas.width = Math.floor(rect.width);
        canvas.height = Math.floor(rect.height);
      }
      const w = canvas.width;
      const h = canvas.height;
      const t = now * 0.0014;

      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, '#060c12');
      bg.addColorStop(1, '#0b1e24');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Bombo compacto a la izquierda
      const cx = w * 0.28;
      const cy = h * 0.52;
      const dr = Math.min(w * 0.2, h * 0.36);

      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, dr, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(8, 18, 28, 0.92)';
      ctx.fill();
      ctx.clip();
      for (const b of balls) {
        const ang = b.a + t * b.spd;
        const bx = cx + Math.cos(ang) * Math.min(b.r, dr - 7);
        const by = cy + Math.sin(ang * 1.15) * Math.min(b.r, dr - 7);
        ctx.fillStyle = b.col;
        ctx.beginPath();
        ctx.arc(bx, by, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fdf9f0';
        ctx.beginPath();
        ctx.arc(bx, by, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      ctx.strokeStyle = '#f5b938';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, dr, 0, Math.PI * 2);
      ctx.stroke();

      // Cartón 9x3 elegante a la derecha con línea brillando
      const cw = Math.min(w * 0.44, 152);
      const ch = cw * 0.44;
      const rx = w * 0.52;
      const ry = h * 0.52 - ch * 0.5;

      ctx.fillStyle = '#fdf9f0';
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(rx, ry, cw, ch, 6);
      ctx.fill();
      ctx.stroke();

      const cellW = (cw - 8) / 9;
      const cellH = (ch - 8) / 3;
      const pulseRow = Math.floor(now / 2200) % 3;
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 9; c++) {
          const filled = ((r * 4 + c * 3) % 9) < 5;
          const x = rx + 4 + c * cellW;
          const y = ry + 4 + r * cellH;
          if (!filled) {
            ctx.fillStyle = '#e2e8f0';
            ctx.fillRect(x + 1, y + 1, cellW - 2, cellH - 2);
          } else {
            ctx.fillStyle = r === pulseRow ? '#fde068' : '#ffffff';
            ctx.fillRect(x + 1, y + 1, cellW - 2, cellH - 2);
            if (r === pulseRow || ((r + c) % 3 === 0)) {
              ctx.fillStyle = r === pulseRow ? '#e11d48' : '#10b981';
              ctx.beginPath();
              ctx.arc(x + cellW * 0.5, y + cellH * 0.5, Math.min(cellW, cellH) * 0.34, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
      }

      ctx.fillStyle = '#fde068';
      ctx.font = '800 9px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('ONLINE · 90 BOLAS · LÍNEA', rx + cw * 0.5, ry + ch + 15);
      ctx.textAlign = 'start';

      requestAnimationFrame(draw);
    }
    requestAnimationFrame(draw);
  }

  // --- 18. MINIATURA VIVA: TABLERO MULTIJUGADOR ONLINE (P18) ---
  function initThumbTablero() {
    const canvas = document.getElementById('thumbTablero');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    const size = 6;
    const playerColors = ['#e11d48', '#2563eb', '#10b981', '#f59e0b'];
    const seq = [
      [2, 2], [2, 3], [3, 3], [3, 2],
      [1, 2], [2, 4], [4, 3], [3, 1],
      [1, 3], [1, 4], [4, 2], [2, 1],
      [0, 2], [3, 4], [5, 3], [4, 1]
    ];

    function draw(now) {
      const rect = canvas.parentElement.getBoundingClientRect();
      if (canvas.width !== Math.floor(rect.width) && rect.width > 0) {
        canvas.width = Math.floor(rect.width);
        canvas.height = Math.floor(rect.height);
      }
      const w = canvas.width || 300;
      const h = canvas.height || 180;

      ctx.fillStyle = '#0c1015';
      ctx.fillRect(0, 0, w, h);

      const boardPx = Math.min(w * 0.56, h * 0.78);
      const bx = (w - boardPx) * 0.5;
      const by = (h - boardPx) * 0.5;
      const cell = boardPx / size;

      // Marco
      ctx.fillStyle = '#141a22';
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(bx - 6, by - 6, boardPx + 12, boardPx + 12, 8);
      ctx.fill();
      ctx.stroke();

      const step = Math.floor((now / 480) % (seq.length + 4));
      const painted = new Map();
      let lastKey = null;
      for (let i = 0; i < Math.min(step, seq.length); i++) {
        const [r, c] = seq[i];
        const key = `${r},${c}`;
        painted.set(key, playerColors[i % playerColors.length]);
        lastKey = key;
      }

      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          const x = bx + c * cell;
          const y = by + r * cell;
          const key = `${r},${c}`;
          const col = painted.get(key);
          ctx.fillStyle = col || ((r + c) % 2 === 0 ? '#f5f3ed' : '#1b212b');
          ctx.fillRect(x, y, cell + 0.4, cell + 0.4);
          if (key === lastKey) {
            ctx.fillStyle = 'rgba(255,255,255,0.92)';
            ctx.beginPath();
            ctx.arc(x + cell * 0.5, y + cell * 0.5, cell * 0.16, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      requestAnimationFrame(draw);
    }
    requestAnimationFrame(draw);
  }

  // --- 19. MINIATURA VIVA: SEXTANTE MARINO & MARCQ ST. HILAIRE (P19) ---
  function initThumbSextante() {
    const canvas = document.getElementById('thumbSextante');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    function draw(now) {
      const rect = canvas.parentElement.getBoundingClientRect();
      if (canvas.width !== Math.floor(rect.width) && rect.width > 0) {
        canvas.width = Math.floor(rect.width);
        canvas.height = Math.floor(rect.height);
      }
      const w = canvas.width || 300;
      const h = canvas.height || 180;

      // Fondo nocturno oceánico
      const bg = ctx.createRadialGradient(w * 0.5, h * 0.45, 10, w * 0.5, h * 0.5, w * 0.7);
      bg.addColorStop(0, '#0e1d36');
      bg.addColorStop(1, '#060a14');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Cuadrícula sutil de carta náutica
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
      ctx.lineWidth = 1;
      for (let x = 24; x < w; x += 32) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
      }
      for (let y = 20; y < h; y += 32) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      }

      const t = now * 0.0012;
      // Izquierda: Arco de sextante de latón + alidada oscilando
      const sx = w * 0.30;
      const sy = h * 0.25;
      const sr = Math.min(w * 0.28, h * 0.56);
      const a0 = Math.PI * 0.5 + 0.48;
      const a1 = a0 - Math.PI / 3;
      const beta = 0.25 + (Math.sin(t) * 0.5 + 0.5) * 0.52;
      const arm = a0 - beta;

      ctx.strokeStyle = 'rgba(240, 185, 91, 0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx, sy); ctx.lineTo(sx + Math.cos(a0) * sr, sy + Math.sin(a0) * sr);
      ctx.moveTo(sx, sy); ctx.lineTo(sx + Math.cos(a1) * sr, sy + Math.sin(a1) * sr);
      ctx.stroke();

      ctx.strokeStyle = '#f0b95b';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, a1, a0);
      ctx.stroke();

      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + Math.cos(arm) * (sr + 3), sy + Math.sin(arm) * (sr + 3));
      ctx.stroke();

      // Rayo solar reflejado
      const alpha = beta * 2;
      ctx.strokeStyle = '#fde068';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(sx + Math.cos(-alpha) * 44, sy + Math.sin(-alpha) * 44);
      ctx.lineTo(sx, sy);
      ctx.lineTo(sx - 24, sy + 18);
      ctx.lineTo(sx + 28, sy + 18);
      ctx.stroke();

      ctx.fillStyle = '#fde068';
      ctx.beginPath();
      ctx.arc(sx + Math.cos(-alpha) * 44, sy + Math.sin(-alpha) * 44, 4.5, 0, Math.PI * 2);
      ctx.fill();

      // Derecha: Cruce de 3 Rectas de Altura (Marcq St. Hilaire) + So
      const fx = w * 0.72;
      const fy = h * 0.50;
      const lops = [
        { ang: -0.35, off: 2,  col: '#38bdf8' },
        { ang: 0.95,  off: -2, col: '#f0b95b' },
        { ang: 2.05,  off: 1.5, col: '#34d399' }
      ];

      lops.forEach(l => {
        const dx = Math.cos(l.ang), dy = Math.sin(l.ang);
        const nx = -dy * l.off, ny = dx * l.off;
        ctx.strokeStyle = l.col;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(fx + nx - dx * 52, fy + ny - dy * 52);
        ctx.lineTo(fx + nx + dx * 52, fy + ny + dy * 52);
        ctx.stroke();
      });

      // Punto So parpadeante
      const pulse = 5.5 + Math.sin(t * 2.5) * 1.5;
      ctx.strokeStyle = '#fde068';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(fx, fy, pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#fde068';
      ctx.beginPath();
      ctx.arc(fx, fy, 2.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#fde068';
      ctx.font = '700 9px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('α = 2β · MARCQ ST. HILAIRE · RUST WASM', w * 0.5, h - 10);
      ctx.textAlign = 'start';

      requestAnimationFrame(draw);
    }
    requestAnimationFrame(draw);
  }

  // --- 20. MINIATURA VIVA: CUBO SOMA 3D · PIEZAS MACIZAS (P20) ---
  function initThumbCubo3d() {
    const canvas = document.getElementById('thumbCubo3d');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    const pieces = [
      { col: [16, 185, 129], dir: [-0.8, 0, -0.4], cells: [[0,0,0],[0,0,1],[0,1,0],[1,0,0]] },
      { col: [59, 130, 246], dir: [0, 0, 1.0],    cells: [[0,0,2],[1,0,2],[1,1,2],[2,0,2]] },
      { col: [245, 158, 11], dir: [0, 0.9, 0.7],  cells: [[0,1,2],[0,2,2],[1,2,2],[2,2,2]] },
      { col: [168, 85, 247], dir: [0.9, 0, -0.3], cells: [[1,0,1],[2,0,0],[2,0,1],[2,1,0]] },
      { col: [6, 182, 212],  dir: [-0.6, 0.8, 0], cells: [[0,1,1],[0,2,0],[0,2,1],[1,2,0]] },
      { col: [239, 68, 68],  dir: [0.7, 0.9, 0.4],cells: [[1,1,0],[1,1,1],[2,1,1],[2,1,2],[1,2,1],[2,2,0],[2,2,1]] }
    ];

    function shade(rgb, f) {
      return `rgb(${Math.min(255, Math.round(rgb[0]*f))},${Math.min(255, Math.round(rgb[1]*f))},${Math.min(255, Math.round(rgb[2]*f))})`;
    }

    function draw(now) {
      const rect = canvas.parentElement.getBoundingClientRect();
      if (canvas.width !== Math.floor(rect.width) && rect.width > 0) {
        canvas.width = Math.floor(rect.width);
        canvas.height = Math.floor(rect.height);
      }
      const w = canvas.width || 300;
      const h = canvas.height || 180;

      const bg = ctx.createRadialGradient(w * 0.5, h * 0.45, 10, w * 0.5, h * 0.5, w * 0.65);
      bg.addColorStop(0, '#162238');
      bg.addColorStop(1, '#080c16');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Ciclo suave: montado -> se desmonta en piezas macizas -> vuelve a encajar
      const phase = (Math.sin(now * 0.0014 - 0.8) + 1) * 0.5;
      const explode = Math.max(0, (phase - 0.25) / 0.75) * 1.15;

      const s = Math.min(w, h) * 0.11;
      const cx = w * 0.5;
      const cy = h * 0.54;

      function iso(x, y, z) {
        return [cx + (x - z) * 0.866 * s, cy + ((x + z) * 0.5 - y) * s];
      }

      const voxels = [];
      for (const p of pieces) {
        for (const [x, y, z] of p.cells) {
          const vx = x - 1.5 + p.dir[0] * explode;
          const vy = y - 1.2 + p.dir[1] * explode;
          const vz = z - 1.5 + p.dir[2] * explode;
          voxels.push({ x: vx, y: vy, z: vz, col: p.col, depth: vx + vz + vy * 0.65 });
        }
      }
      voxels.sort((a, b) => a.depth - b.depth);

      ctx.lineWidth = 0.8;
      ctx.strokeStyle = 'rgba(7, 11, 20, 0.55)';
      for (const v of voxels) {
        const p010 = iso(v.x, v.y + 1, v.z);
        const p110 = iso(v.x + 1, v.y + 1, v.z);
        const p111 = iso(v.x + 1, v.y + 1, v.z + 1);
        const p011 = iso(v.x, v.y + 1, v.z + 1);
        const p001 = iso(v.x, v.y, v.z + 1);
        const p101 = iso(v.x + 1, v.y, v.z + 1);
        const p100 = iso(v.x + 1, v.y, v.z);

        ctx.fillStyle = shade(v.col, 1.15);
        ctx.beginPath();
        ctx.moveTo(p010[0], p010[1]); ctx.lineTo(p110[0], p110[1]); ctx.lineTo(p111[0], p111[1]); ctx.lineTo(p011[0], p011[1]);
        ctx.closePath(); ctx.fill(); ctx.stroke();

        ctx.fillStyle = shade(v.col, 0.88);
        ctx.beginPath();
        ctx.moveTo(p001[0], p001[1]); ctx.lineTo(p011[0], p011[1]); ctx.lineTo(p111[0], p111[1]); ctx.lineTo(p101[0], p101[1]);
        ctx.closePath(); ctx.fill(); ctx.stroke();

        ctx.fillStyle = shade(v.col, 0.64);
        ctx.beginPath();
        ctx.moveTo(p100[0], p100[1]); ctx.lineTo(p110[0], p110[1]); ctx.lineTo(p111[0], p111[1]); ctx.lineTo(p101[0], p101[1]);
        ctx.closePath(); ctx.fill(); ctx.stroke();
      }

      ctx.fillStyle = '#fde068';
      ctx.font = '700 9px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('2×2 A 5×5 · COLISIÓN MACIZA · RUST WASM', w * 0.5, h - 10);
      ctx.textAlign = 'start';

      requestAnimationFrame(draw);
    }
    requestAnimationFrame(draw);
  }

  // Iniciar
  initAmbient();
  initThumbParticles();
  initThumbAutomata();
  initThumbWaves();
  initThumbDevice();
  initThumbFractals();
  initThumbClock();
  initThumbNews();
  initThumbLetters3d();
  initThumbTracks();
  initThumbVisor3d();
  initThumbNetPing();
  initThumbCamaras();
  initThumbRadares();
  initThumbRadarAlert();
  initThumbSorteo();
  initThumbSalvapantallas();
  initThumbBingoPro();
  initThumbTablero();
  initThumbSextante();
  initThumbCubo3d();
})();
