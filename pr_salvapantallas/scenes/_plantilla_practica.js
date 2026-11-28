/**
 * ============================================================================
 * PLANTILLA DE PRÁCTICAS — CREA TU PROPIA ESCENA (Ej. Escena 08: Sistema Solar)
 * ============================================================================
 *
 * Cómo activarla en 2 pasos:
 *   1. Copia este archivo como `scenes/mi_escena.js` (o edítalo directamente).
 *   2. En `index.html`, descomenta la línea:
 *        <script src="scenes/_plantilla_practica.js"></script>
 *   3. Recarga la página: aparecerá automáticamente en el dock, en los atajos
 *      de teclado (tecla `8`), en el carrusel automático y como `#practica`.
 *
 * Lee `GUIA_PRACTICAS.md` para ver retos guiados de JS + Canvas y Rust WASM.
 */
(function () {
  'use strict';

  // Utilidades compartidas del motor principal
  const { hexToRgb, rgba } = window.Salvapantallas.utils;

  // Estado interno de tu escena (se inicializa en `init`)
  const planetas = [
    { radioOrbita: 0.12, radio: 5, vel: 1.8, fase: 0.3, colIdx: 0 },
    { radioOrbita: 0.2, radio: 8, vel: 1.15, fase: 2.1, colIdx: 1 },
    { radioOrbita: 0.29, radio: 11, vel: 0.72, fase: 4.0, colIdx: 2 },
    { radioOrbita: 0.39, radio: 7, vel: 0.45, fase: 1.2, colIdx: 3 }
  ];

  window.Salvapantallas.register({
    // Identificador único (se usa en la URL como #practica y en localStorage)
    id: 'practica',
    name: 'Sistema Orbital',
    shortName: 'Sistema Orbital',
    subtitle: 'Escena de práctica lista para personalizar y ampliar',

    // Icono SVG minimalista de 18x18 para el botón del dock
    iconSvg:
      '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="8" stroke-dasharray="3 3"/></svg>',

    // Paletas seleccionables desde el botón "Atmósfera" del dock
    defaultPalette: 'solar',
    palettes: [
      {
        id: 'solar',
        label: 'Solar',
        bg: '#03060d',
        sol: '#fbbf24',
        orbita: '#334155',
        planetas: ['#38bdf8', '#00f5d4', '#fb7185', '#fde68a']
      },
      {
        id: 'artico',
        label: 'Ártico',
        bg: '#020710',
        sol: '#e0f2fe',
        orbita: '#1e3a5f',
        planetas: ['#7dd3fc', '#38bdf8', '#2dd4bf', '#bae6fd']
      }
    ],

    // Se ejecuta al entrar en la escena
    init(width, height, runtime) {
      // Aquí puedes inicializar arrays o llamar a `runtime.wasm.init_mi_escena(...)`
    },

    // Se ejecuta si cambia el tamaño de la ventana
    resize(width, height, runtime) {},

    // Se ejecuta en cada fotograma (~60 veces por segundo)
    render(ctx, dt, elapsed, params) {
      const { width: w, height: h, speed, intensity, palette, pointerX, pointerY } = params;
      const t = elapsed * speed;

      // 1. Fondo limpio
      ctx.fillStyle = palette.bg;
      ctx.fillRect(0, 0, w, h);

      // Centro con suave paralaje al mover el ratón
      const cx = w * 0.5 + pointerX * 28;
      const cy = h * 0.5 + pointerY * 20;
      const baseDim = Math.min(w, h);

      // 2. Estrella central
      const solRgb = hexToRgb(palette.sol);
      const glow = ctx.createRadialGradient(cx, cy, 4, cx, cy, 75 * intensity);
      glow.addColorStop(0, rgba(solRgb, 0.9));
      glow.addColorStop(0.35, rgba(solRgb, 0.25));
      glow.addColorStop(1, rgba(solRgb, 0));
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, 75 * intensity, 0, Math.PI * 2);
      ctx.fill();

      // 3. Órbitas y planetas (RETO: añade lunas, anillos o estelas)
      for (let i = 0; i < planetas.length; i++) {
        const p = planetas[i];
        const rOrb = baseDim * p.radioOrbita;
        const angulo = p.fase + t * p.vel;
        const px = cx + Math.cos(angulo) * rOrb;
        const py = cy + Math.sin(angulo) * rOrb * 0.72; // Inclinación elíptica 3D

        // Trazo de órbita
        ctx.strokeStyle = palette.orbita;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rOrb, rOrb * 0.72, 0, 0, Math.PI * 2);
        ctx.stroke();

        // Planeta
        ctx.fillStyle = palette.planetas[p.colIdx % palette.planetas.length];
        ctx.beginPath();
        ctx.arc(px, py, p.radio * (0.7 + intensity * 0.3), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });
})();
