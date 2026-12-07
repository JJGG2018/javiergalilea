/**
 * Motor de Renderizado 3D WebGL2 para Cubo Soma 3D
 * - Cubos macizos con biseles reales (26 caras por vóxel) e iluminación de estudio lacada
 * - Jaula objetivo NxNxN, proyección/sombra de aterrizaje, pistas fantasma y animación de explosión
 * - Raycasting 3D para seleccionar piezas colocadas y ejes relativos a la cámara
 */
(function (global) {
  'use strict';

  // Paleta vibrante estilo juguete de madera lacada (16 colores diferenciados)
  const PALETTE_HEX = [
    '#ef4444', // 0: Rojo bermellón
    '#3b82f6', // 1: Azul cobalto
    '#f59e0b', // 2: Oro mostaza
    '#10b981', // 3: Verde esmeralda
    '#a855f7', // 4: Púrpura amatista
    '#06b6d4', // 5: Turquesa océano
    '#f97316', // 6: Naranja coral
    '#ec4899', // 7: Magenta frambuesa
    '#84cc16', // 8: Verde lima
    '#6366f1', // 9: Índigo real
    '#14b8a6', // 10: Verde jade
    '#eab308', // 11: Amarillo ámbar
    '#e11d48', // 12: Carmesí
    '#0ea5e9', // 13: Azul cielo
    '#d946ef', // 14: Fucsia
    '#fb7185'  // 15: Rosa salmón
  ];

  function hexToRgb(hex) {
    const v = parseInt(hex.slice(1), 16);
    return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
  }

  const PALETTE_RGB = PALETTE_HEX.map(hexToRgb);

  // ============================================================================
  // Utilidades Mat4 / Vec3 mínimas
  // ============================================================================
  function mat4Perspective(fovRad, aspect, near, far) {
    const f = 1.0 / Math.tan(fovRad * 0.5);
    const nf = 1.0 / (near - far);
    return new Float32Array([
      f / aspect, 0, 0, 0,
      0, f, 0, 0,
      0, 0, (far + near) * nf, -1,
      0, 0, (2 * far * near) * nf, 0
    ]);
  }

  function mat4LookAt(eye, target, up) {
    let zx = eye[0] - target[0], zy = eye[1] - target[1], zz = eye[2] - target[2];
    let zl = Math.hypot(zx, zy, zz) || 1;
    zx /= zl; zy /= zl; zz /= zl;

    let xx = up[1] * zz - up[2] * zy;
    let xy = up[2] * zx - up[0] * zz;
    let xz = up[0] * zy - up[1] * zx;
    let xl = Math.hypot(xx, xy, xz) || 1;
    xx /= xl; xy /= xl; xz /= xl;

    let yx = zy * xz - zz * xy;
    let yy = zz * xx - zx * xz;
    let yz = zx * xy - zy * xx;

    return new Float32Array([
      xx, yx, zx, 0,
      xy, yy, zy, 0,
      xz, yz, zz, 0,
      -(xx * eye[0] + xy * eye[1] + xz * eye[2]),
      -(yx * eye[0] + yy * eye[1] + yz * eye[2]),
      -(zx * eye[0] + zy * eye[1] + zz * eye[2]),
      1
    ]);
  }

  function mat4Mul(a, b) {
    const out = new Float32Array(16);
    for (let c = 0; c < 4; c++) {
      for (let r = 0; r < 4; r++) {
        out[c * 4 + r] =
          a[0 * 4 + r] * b[c * 4 + 0] +
          a[1 * 4 + r] * b[c * 4 + 1] +
          a[2 * 4 + r] * b[c * 4 + 2] +
          a[3 * 4 + r] * b[c * 4 + 3];
      }
    }
    return out;
  }

  // ============================================================================
  // Geometría procedural de cubo macizo con bisel (26 caras, 44 triángulos)
  // ============================================================================
  function buildBeveledCubeGeometry(half = 0.49, bevel = 0.065) {
    const a = half;
    const b = half - bevel;
    const positions = [];
    const normals = [];

    function pushTri(p0, p1, p2) {
      const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2];
      const vx = p2[0] - p0[0], vy = p2[1] - p0[1], vz = p2[2] - p0[2];
      let nx = uy * vz - uz * vy;
      let ny = uz * vx - ux * vz;
      let nz = ux * vy - uy * vx;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len; ny /= len; nz /= len;
      positions.push(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], p2[0], p2[1], p2[2]);
      normals.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    }

    function pushQuad(p0, p1, p2, p3) {
      pushTri(p0, p1, p2);
      pushTri(p0, p2, p3);
    }

    // 6 caras principales planas (CCW mirando desde fuera)
    pushQuad([-b, -b,  a], [ b, -b,  a], [ b,  b,  a], [-b,  b,  a]); // +Z
    pushQuad([ b, -b, -a], [-b, -b, -a], [-b,  b, -a], [ b,  b, -a]); // -Z
    pushQuad([ a, -b,  b], [ a, -b, -b], [ a,  b, -b], [ a,  b,  b]); // +X
    pushQuad([-a, -b, -b], [-a, -b,  b], [-a,  b,  b], [-a,  b, -b]); // -X
    pushQuad([-b,  a,  b], [ b,  a,  b], [ b,  a, -b], [-b,  a, -b]); // +Y
    pushQuad([-b, -a, -b], [ b, -a, -b], [ b, -a,  b], [-b, -a,  b]); // -Y

    // 12 aristas biseladas (45°)
    // 4 aristas paralelas a X (YZ)
    pushQuad([-b,  b,  a], [ b,  b,  a], [ b,  a,  b], [-b,  a,  b]); // +Y +Z
    pushQuad([ b,  b, -a], [-b,  b, -a], [-b,  a, -b], [ b,  a, -b]); // +Y -Z
    pushQuad([-b, -a,  b], [ b, -a,  b], [ b, -b,  a], [-b, -b,  a]); // -Y +Z
    pushQuad([ b, -a, -b], [-b, -a, -b], [-b, -b, -a], [ b, -b, -a]); // -Y -Z

    // 4 aristas paralelas a Y (XZ)
    pushQuad([ b, -b,  a], [ a, -b,  b], [ a,  b,  b], [ b,  b,  a]); // +X +Z
    pushQuad([ a, -b, -b], [ b, -b, -a], [ b,  b, -a], [ a,  b, -b]); // +X -Z
    pushQuad([-a, -b,  b], [-b, -b,  a], [-b,  b,  a], [-a,  b,  b]); // -X +Z
    pushQuad([-b, -b, -a], [-a, -b, -b], [-a,  b, -b], [-b,  b, -a]); // -X -Z

    // 4 aristas paralelas a Z (XY)
    pushQuad([ b,  a,  b], [ a,  b,  b], [ a,  b, -b], [ b,  a, -b]); // +X +Y
    pushQuad([-a,  b,  b], [-b,  a,  b], [-b,  a, -b], [-a,  b, -b]); // -X +Y
    pushQuad([ a, -b,  b], [ b, -a,  b], [ b, -a, -b], [ a, -b, -b]); // +X -Y
    pushQuad([-b, -a,  b], [-a, -b,  b], [-a, -b, -b], [-b, -a, -b]); // -X -Y

    // 8 esquinas triangulares
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const px = [sx * a, sy * b, sz * b];
          const py = [sx * b, sy * a, sz * b];
          const pz = [sx * b, sy * b, sz * a];
          if (sx * sy * sz > 0) {
            pushTri(px, py, pz);
          } else {
            pushTri(px, pz, py);
          }
        }
      }
    }

    return {
      positions: new Float32Array(positions),
      normals: new Float32Array(normals),
      vertexCount: positions.length / 3
    };
  }

  // ============================================================================
  // Shaders WebGL2 (Sólido lacado con especular cálido + Líneas/Proyección)
  // ============================================================================
  const SOLID_VS = `#version 300 es
    precision highp float;
    layout(location = 0) in vec3 aPos;
    layout(location = 1) in vec3 aNormal;

    uniform mat4 uViewProj;
    uniform vec3 uOffset;
    uniform float uScale;

    out vec3 vNormal;
    out vec3 vWorldPos;
    out vec3 vLocalPos;

    void main() {
      vec3 world = aPos * uScale + uOffset;
      vWorldPos = world;
      vNormal = aNormal;
      vLocalPos = aPos;
      gl_Position = uViewProj * vec4(world, 1.0);
    }
  `;

  const SOLID_FS = `#version 300 es
    precision highp float;
    in vec3 vNormal;
    in vec3 vWorldPos;
    in vec3 vLocalPos;

    uniform vec3 uColor;
    uniform vec3 uEyePos;
    uniform float uAlpha;
    uniform float uHighlight;
    uniform float uFlash;

    out vec4 fragColor;

    void main() {
      vec3 N = normalize(vNormal);
      vec3 V = normalize(uEyePos - vWorldPos);

      // Iluminación de estudio de 3 puntos (cálida + relleno frío + contraluz)
      vec3 L1 = normalize(vec3(0.55, 0.85, 0.62));
      vec3 L2 = normalize(vec3(-0.70, 0.35, -0.45));
      vec3 L3 = normalize(vec3(0.10, -0.80, -0.55));

      float diff1 = max(dot(N, L1), 0.0);
      float diff2 = max(dot(N, L2), 0.0);
      float diff3 = max(dot(N, L3), 0.0);

      // Especular satinado (acabado madera lacada / acrílico)
      vec3 H1 = normalize(L1 + V);
      float spec = pow(max(dot(N, H1), 0.0), 38.0) * 0.42;

      // Sutil veta de madera / variación táctil en superficie
      float grain = sin((vLocalPos.x * 18.0 + vLocalPos.y * 9.0 + vLocalPos.z * 14.0)) * 0.025;
      vec3 baseCol = clamp(uColor + vec3(grain), 0.0, 1.0);

      // Oclusión suave cerca del suelo (y=0)
      float ao = clamp(0.76 + vWorldPos.y * 0.09, 0.76, 1.0);

      vec3 lit = baseCol * (0.34 + diff1 * 0.68 + diff2 * 0.24 + diff3 * 0.08) * ao;
      lit += vec3(1.0, 0.96, 0.88) * spec;

      // Borde luminoso (Fresnel) si la pieza está seleccionada o encajada lista
      float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.4);
      lit += vec3(1.0, 0.92, 0.65) * fresnel * uHighlight * 0.55;

      // Flash rojo-coral al chocar sólidamente contra otra pieza
      lit = mix(lit, vec3(1.0, 0.25, 0.22), uFlash * 0.55);

      fragColor = vec4(lit, uAlpha);
    }
  `;

  const LINE_VS = `#version 300 es
    precision highp float;
    layout(location = 0) in vec3 aPos;
    uniform mat4 uViewProj;
    void main() {
      gl_Position = uViewProj * vec4(aPos, 1.0);
    }
  `;

  const LINE_FS = `#version 300 es
    precision highp float;
    uniform vec4 uColor;
    out vec4 fragColor;
    void main() {
      fragColor = uColor;
    }
  `;

  function compileProgram(gl, vsSrc, fsSrc) {
    function makeShader(type, src) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        console.error('Shader error:', gl.getShaderInfoLog(s));
      }
      return s;
    }
    const p = gl.createProgram();
    gl.attachShader(p, makeShader(gl.VERTEX_SHADER, vsSrc));
    gl.attachShader(p, makeShader(gl.FRAGMENT_SHADER, fsSrc));
    gl.linkProgram(p);
    return p;
  }

  // ============================================================================
  // Clase CuboRenderer3D
  // ============================================================================
  class CuboRenderer3D {
    constructor(canvas) {
      this.canvas = canvas;
      this.gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
      if (!this.gl) {
        throw new Error('Tu navegador no soporta WebGL2.');
      }

      this.yaw = 0.72;
      this.pitch = 0.52;
      this.distance = 9.5;
      this.target = [1.5, 1.5, 1.5];
      this.sizeN = 3;

      // Estado de animación suave por pieza (interpolación visual + rebote de colisión)
      this.visualPos = new Map();
      this.knockOffset = [0, 0, 0];
      this.knockFlash = 0;

      // Animación de explosión de desmontaje inicial
      this.explosionActive = false;
      this.explosionStart = 0;
      this.explosionDuration = 1650; // ms
      this.onExplosionDone = null;

      // Caché de cámara para raycasting
      this.lastViewProj = null;
      this.lastEye = [0, 0, 0];
      this.lastAspect = 1;

      this._initGL();
    }

    _initGL() {
      const gl = this.gl;
      this.solidProg = compileProgram(gl, SOLID_VS, SOLID_FS);
      this.lineProg = compileProgram(gl, LINE_VS, LINE_FS);

      const geom = buildBeveledCubeGeometry(0.488, 0.068);
      this.cubeVertCount = geom.vertexCount;

      this.cubeVao = gl.createVertexArray();
      gl.bindVertexArray(this.cubeVao);

      const posBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
      gl.bufferData(gl.ARRAY_BUFFER, geom.positions, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);

      const normBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, normBuf);
      gl.bufferData(gl.ARRAY_BUFFER, geom.normals, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);

      gl.bindVertexArray(null);

      // Buffer dinámico para líneas, jaula y sombras proyectadas
      this.lineVao = gl.createVertexArray();
      gl.bindVertexArray(this.lineVao);
      this.lineBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.lineBuf);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
      gl.bindVertexArray(null);

      // Uniform locations
      this.uSolid = {
        viewProj: gl.getUniformLocation(this.solidProg, 'uViewProj'),
        offset: gl.getUniformLocation(this.solidProg, 'uOffset'),
        scale: gl.getUniformLocation(this.solidProg, 'uScale'),
        color: gl.getUniformLocation(this.solidProg, 'uColor'),
        eyePos: gl.getUniformLocation(this.solidProg, 'uEyePos'),
        alpha: gl.getUniformLocation(this.solidProg, 'uAlpha'),
        highlight: gl.getUniformLocation(this.solidProg, 'uHighlight'),
        flash: gl.getUniformLocation(this.solidProg, 'uFlash')
      };
      this.uLine = {
        viewProj: gl.getUniformLocation(this.lineProg, 'uViewProj'),
        color: gl.getUniformLocation(this.lineProg, 'uColor')
      };

      gl.enable(gl.DEPTH_TEST);
      gl.enable(gl.CULL_FACE);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    }

    setCubeSize(n) {
      this.sizeN = n;
      const half = n * 0.5;
      this.target = [half, half * 0.92, half];
      this.distance = Math.max(6.8, n * 2.95 + 1.4);
      this.visualPos.clear();
    }

    resetCamera() {
      this.yaw = 0.72;
      this.pitch = 0.52;
      this.distance = Math.max(6.8, this.sizeN * 2.95 + 1.4);
    }

    triggerKnock(dx, dy, dz) {
      this.knockOffset = [dx * 0.22, dy * 0.22, dz * 0.22];
      this.knockFlash = 1.0;
    }

    startExplosion(onDone) {
      this.explosionActive = true;
      this.explosionStart = performance.now();
      this.onExplosionDone = onDone || null;
    }

    /**
     * Devuelve vectores unitarios enteros (dx, dz) en el plano horizontal
     * alineados con "Derecha" y "Adelante" según el ángulo actual de la cámara.
     */
    getCameraHorizontalAxes() {
      // Vector hacia donde mira la cámara en el plano XZ: (-sin(yaw), -cos(yaw))
      const fx = -Math.sin(this.yaw);
      const fz = -Math.cos(this.yaw);
      let forward;
      if (Math.abs(fx) >= Math.abs(fz)) {
        forward = [fx >= 0 ? 1 : -1, 0, 0];
      } else {
        forward = [0, 0, fz >= 0 ? 1 : -1];
      }
      // Derecha = forward × up(0,1,0) -> (-fz, 0, fx)
      const right = [-forward[2], 0, forward[0]];
      return { forward, right };
    }

    _getEyePos() {
      const cp = Math.cos(this.pitch);
      const sp = Math.sin(this.pitch);
      const sy = Math.sin(this.yaw);
      const cy = Math.cos(this.yaw);
      return [
        this.target[0] + this.distance * cp * sy,
        this.target[1] + this.distance * sp,
        this.target[2] + this.distance * cp * cy
      ];
    }

    _getFovRad(aspect) {
      const baseVRad = (42 * Math.PI) / 180;
      if (aspect >= 1.0) return baseVRad;
      // En pantallas verticales (móvil), amplía el FOV vertical para mantener encuadre horizontal cómodo
      const baseTanHalf = Math.tan(baseVRad * 0.5);
      const clampedAspect = Math.max(aspect, 0.52);
      const adaptedTanHalf = baseTanHalf / clampedAspect;
      return Math.min((70 * Math.PI) / 180, 2 * Math.atan(adaptedTanHalf));
    }

    /**
     * Raycasting 3D contra todas las piezas PLACED para seleccionar haciendo clic
     */
    pickPlacedPiece(clientX, clientY, snapshot) {
      if (!snapshot || !this.lastViewProj) return -1;
      const rect = this.canvas.getBoundingClientRect();
      const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
      const ndcY = 1 - ((clientY - rect.top) / rect.height) * 2;

      const eye = this.lastEye;
      const t = this.target;
      let zx = eye[0] - t[0], zy = eye[1] - t[1], zz = eye[2] - t[2];
      const zl = Math.hypot(zx, zy, zz) || 1;
      zx /= zl; zy /= zl; zz /= zl;
      let xx = zz, xy = 0, xz = -zx;
      const xl = Math.hypot(xx, xy, xz) || 1;
      xx /= xl; xy /= xl; xz /= xl;
      const yx = zy * xz - zz * xy;
      const yy = zz * xx - zx * xz;
      const yz = zx * xy - zy * xx;

      const tanHalfFov = Math.tan(this._getFovRad(this.lastAspect) * 0.5);
      const rx = -zx + xx * (ndcX * this.lastAspect * tanHalfFov) + yx * (ndcY * tanHalfFov);
      const ry = -zy + xy * (ndcX * this.lastAspect * tanHalfFov) + yy * (ndcY * tanHalfFov);
      const rz = -zz + xz * (ndcX * this.lastAspect * tanHalfFov) + yz * (ndcY * tanHalfFov);
      const rl = Math.hypot(rx, ry, rz) || 1;
      const dir = [rx / rl, ry / rl, rz / rl];

      let bestT = Infinity;
      let bestIdx = -1;

      for (const p of snapshot.pieces) {
        if (p.state !== 2) continue; // Solo PLACED
        for (const c of p.cells) {
          const minX = p.pos[0] + c[0];
          const minY = p.pos[1] + c[1];
          const minZ = p.pos[2] + c[2];
          const hitT = rayAabb(eye, dir, minX, minY, minZ, minX + 1, minY + 1, minZ + 1);
          if (hitT !== null && hitT < bestT) {
            bestT = hitT;
            bestIdx = p.index;
          }
        }
      }
      return bestIdx;
    }

    _drawLines(verts, rgba, mode = null) {
      const gl = this.gl;
      if (verts.length === 0) return;
      gl.useProgram(this.lineProg);
      gl.uniformMatrix4fv(this.uLine.viewProj, false, this.lastViewProj);
      gl.uniform4fv(this.uLine.color, rgba);
      gl.bindVertexArray(this.lineVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.lineBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.DYNAMIC_DRAW);
      gl.drawArrays(mode !== null ? mode : gl.LINES, 0, verts.length / 3);
      gl.bindVertexArray(null);
    }

    render(snapshot, nowMs, options = {}) {
      const gl = this.gl;
      const rect = this.canvas.parentElement.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(Math.floor(rect.width), 100);
      const h = Math.max(Math.floor(rect.height), 100);
      if (this.canvas.width !== Math.floor(w * dpr) || this.canvas.height !== Math.floor(h * dpr)) {
        this.canvas.width = Math.floor(w * dpr);
        this.canvas.height = Math.floor(h * dpr);
      }

      gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      gl.clearColor(0.043, 0.062, 0.105, 1.0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      const aspect = w / h;
      this.lastAspect = aspect;
      const eye = this._getEyePos();
      this.lastEye = eye;
      const proj = mat4Perspective(this._getFovRad(aspect), aspect, 0.1, 100.0);
      const view = mat4LookAt(eye, this.target, [0, 1, 0]);
      this.lastViewProj = mat4Mul(proj, view);

      // Amortiguar rebote de colisión sólida
      this.knockOffset[0] *= 0.78;
      this.knockOffset[1] *= 0.78;
      this.knockOffset[2] *= 0.78;
      this.knockFlash = Math.max(0, this.knockFlash - 0.08);

      const n = snapshot ? snapshot.sizeN : this.sizeN;

      // 1. Suelo de trabajo (cuadrícula sutil extendida + cuadrícula objetivo NxN)
      this._drawFloorAndCage(n, snapshot && snapshot.solved);

      if (!snapshot) return;

      // 2. Si está activa la animación de desmontaje ("Explosión"), dibujar las piezas saliendo en su orden real
      if (this.explosionActive) {
        const elapsed = nowMs - this.explosionStart;
        const holdMs = 450;
        const flyMs = this.explosionDuration - holdMs;
        if (elapsed >= this.explosionDuration) {
          this.explosionActive = false;
          if (this.onExplosionDone) {
            const cb = this.onExplosionDone;
            this.onExplosionDone = null;
            cb();
          }
        } else {
          this._renderExplosion(snapshot, elapsed, holdMs, flyMs);
          return;
        }
      }

      const maxVisibleLayer = options.sliceLayer !== undefined ? options.sliceLayer : n;

      // 3. Dibujar piezas PLACED (sólidas macizas)
      gl.useProgram(this.solidProg);
      gl.uniformMatrix4fv(this.uSolid.viewProj, false, this.lastViewProj);
      gl.uniform3fv(this.uSolid.eyePos, eye);
      gl.bindVertexArray(this.cubeVao);

      for (const p of snapshot.pieces) {
        if (p.state !== 2) continue;
        const col = PALETTE_RGB[p.colorId % PALETTE_RGB.length];
        const vpos = this._lerpVisualPos(p.index, p.pos);

        gl.uniform3fv(this.uSolid.color, col);
        gl.uniform1f(this.uSolid.scale, 1.0);
        gl.uniform1f(this.uSolid.alpha, 1.0);
        gl.uniform1f(this.uSolid.highlight, snapshot.solved ? 0.35 + Math.sin(nowMs * 0.004 + p.index) * 0.2 : 0.05);
        gl.uniform1f(this.uSolid.flash, 0.0);

        for (const c of p.cells) {
          const wy = p.pos[1] + c[1];
          if (wy >= maxVisibleLayer) continue;
          gl.uniform3f(this.uSolid.offset, vpos[0] + c[0] + 0.5, vpos[1] + c[1] + 0.5, vpos[2] + c[2] + 0.5);
          gl.drawArrays(gl.TRIANGLES, 0, this.cubeVertCount);
        }
      }

      // 4. Dibujar pieza HOLDING (con interpolación, rebote de choque y proyección de aterrizaje!)
      const holding = snapshot.holdingIdx >= 0 ? snapshot.pieces[snapshot.holdingIdx] : null;
      if (holding && holding.state === 1) {
        const col = PALETTE_RGB[holding.colorId % PALETTE_RGB.length];
        const vpos = this._lerpVisualPos(holding.index, holding.pos);
        const pulse = 0.45 + Math.sin(nowMs * 0.006) * 0.2;

        gl.useProgram(this.solidProg);
        gl.uniformMatrix4fv(this.uSolid.viewProj, false, this.lastViewProj);
        gl.uniform3fv(this.uSolid.eyePos, eye);
        gl.bindVertexArray(this.cubeVao);
        gl.uniform3fv(this.uSolid.color, col);
        gl.uniform1f(this.uSolid.scale, 1.0);
        gl.uniform1f(this.uSolid.alpha, 0.96);
        gl.uniform1f(this.uSolid.highlight, holding.insideTarget ? 0.95 : pulse);
        gl.uniform1f(this.uSolid.flash, this.knockFlash);

        for (const c of holding.cells) {
          gl.uniform3f(
            this.uSolid.offset,
            vpos[0] + c[0] + 0.5 + this.knockOffset[0],
            vpos[1] + c[1] + 0.5 + this.knockOffset[1],
            vpos[2] + c[2] + 0.5 + this.knockOffset[2]
          );
          gl.drawArrays(gl.TRIANGLES, 0, this.cubeVertCount);
        }
        gl.bindVertexArray(null);

        // Proyección/sombra de aterrizaje debajo de la pieza en mano
        this._drawLandingGuides(holding, snapshot, col);
      }

      // 5. Pista fantasma translúcida (si hay hint activo)
      if (snapshot.hintPieceIdx >= 0 && snapshot.hintPieceIdx < snapshot.pieces.length) {
        const hp = snapshot.pieces[snapshot.hintPieceIdx];
        const col = PALETTE_RGB[hp.colorId % PALETTE_RGB.length];
        const alpha = 0.24 + (Math.sin(nowMs * 0.005) * 0.5 + 0.5) * 0.18;

        gl.depthMask(false);
        gl.useProgram(this.solidProg);
        gl.uniformMatrix4fv(this.uSolid.viewProj, false, this.lastViewProj);
        gl.uniform3fv(this.uSolid.eyePos, eye);
        gl.bindVertexArray(this.cubeVao);
        gl.uniform3fv(this.uSolid.color, col);
        gl.uniform1f(this.uSolid.scale, 0.92);
        gl.uniform1f(this.uSolid.alpha, alpha);
        gl.uniform1f(this.uSolid.highlight, 1.0);
        gl.uniform1f(this.uSolid.flash, 0.0);

        for (const s of hp.sol) {
          gl.uniform3f(this.uSolid.offset, s[0] + 0.5, s[1] + 0.5, s[2] + 0.5);
          gl.drawArrays(gl.TRIANGLES, 0, this.cubeVertCount);
        }
        gl.bindVertexArray(null);
        gl.depthMask(true);
      }
    }

    _lerpVisualPos(idx, targetPos) {
      let cur = this.visualPos.get(idx);
      if (!cur) {
        cur = [targetPos[0], targetPos[1], targetPos[2]];
        this.visualPos.set(idx, cur);
      } else {
        const k = 0.34;
        cur[0] += (targetPos[0] - cur[0]) * k;
        cur[1] += (targetPos[1] - cur[1]) * k;
        cur[2] += (targetPos[2] - cur[2]) * k;
      }
      return cur;
    }

    _renderExplosion(snapshot, elapsed, holdMs, flyMs) {
      const gl = this.gl;
      const pc = Math.max(1, snapshot.pieces.length);
      gl.useProgram(this.solidProg);
      gl.uniformMatrix4fv(this.uSolid.viewProj, false, this.lastViewProj);
      gl.uniform3fv(this.uSolid.eyePos, this.lastEye);
      gl.bindVertexArray(this.cubeVao);

      for (const p of snapshot.pieces) {
        const col = PALETTE_RGB[p.colorId % PALETTE_RGB.length];
        let dist = 0;
        let alpha = 1.0;

        if (elapsed > holdMs) {
          const orderNorm = p.extractOrder / pc;
          const startAt = holdMs + orderNorm * (flyMs * 0.48);
          const localT = Math.max(0, Math.min(1, (elapsed - startAt) / (flyMs * 0.52)));
          const eased = localT * localT * (3 - 2 * localT);
          dist = eased * (snapshot.sizeN * 1.6 + 2.5);
          alpha = Math.max(0, 1.0 - Math.max(0, (localT - 0.55) / 0.45));
        }

        if (alpha <= 0.02) continue;

        gl.uniform3fv(this.uSolid.color, col);
        gl.uniform1f(this.uSolid.scale, 1.0);
        gl.uniform1f(this.uSolid.alpha, alpha);
        gl.uniform1f(this.uSolid.highlight, 0.15);
        gl.uniform1f(this.uSolid.flash, 0.0);

        const ox = p.extractDir[0] * dist;
        const oy = p.extractDir[1] * dist;
        const oz = p.extractDir[2] * dist;

        for (const s of p.sol) {
          gl.uniform3f(this.uSolid.offset, s[0] + 0.5 + ox, s[1] + 0.5 + oy, s[2] + 0.5 + oz);
          gl.drawArrays(gl.TRIANGLES, 0, this.cubeVertCount);
        }
      }
      gl.bindVertexArray(null);
    }

    _drawFloorAndCage(n, solved) {
      // Cuadrícula exterior sutil (-2..n+2)
      const outer = [];
      const minG = -2, maxG = n + 2;
      for (let i = minG; i <= maxG; i++) {
        outer.push(i, 0.001, minG, i, 0.001, maxG);
        outer.push(minG, 0.001, i, maxG, 0.001, i);
      }
      this._drawLines(outer, [0.35, 0.45, 0.62, 0.16]);

      // Base objetivo NxN destacada
      const base = [];
      for (let i = 0; i <= n; i++) {
        base.push(i, 0.004, 0, i, 0.004, n);
        base.push(0, 0.004, i, n, 0.004, i);
      }
      this._drawLines(base, [0.94, 0.72, 0.36, 0.42]);

      // Jaula wireframe del cubo objetivo NxNxN
      const cage = [
        // 4 aristas verticales
        0, 0, 0, 0, n, 0,
        n, 0, 0, n, n, 0,
        n, 0, n, n, n, n,
        0, 0, n, 0, n, n,
        // 4 aristas superiores
        0, n, 0, n, n, 0,
        n, n, 0, n, n, n,
        n, n, n, 0, n, n,
        0, n, n, 0, n, 0
      ];
      this._drawLines(cage, solved ? [0.2, 0.85, 0.6, 0.9] : [0.94, 0.72, 0.36, 0.58]);
    }

    _drawLandingGuides(holding, snapshot, col) {
      // Para cada columna (wx, wz) de la pieza en mano, encontrar la altura más alta ocupada por debajo
      const occ = new Set();
      for (const p of snapshot.pieces) {
        if (p.state !== 2) continue;
        for (const c of p.cells) {
          occ.add(`${p.pos[0] + c[0]},${p.pos[1] + c[1]},${p.pos[2] + c[2]}`);
        }
      }

      const quads = [];
      const rays = [];
      for (const c of holding.cells) {
        const wx = holding.pos[0] + c[0];
        const wy = holding.pos[1] + c[1];
        const wz = holding.pos[2] + c[2];

        let landY = 0;
        for (let y = wy - 1; y >= 0; y--) {
          if (occ.has(`${wx},${y},${wz}`)) {
            landY = y + 1;
            break;
          }
        }
        const yPad = landY + 0.012;
        const m = 0.08;
        quads.push(
          wx + m, yPad, wz + m,  wx + 1 - m, yPad, wz + m,  wx + 1 - m, yPad, wz + 1 - m,
          wx + m, yPad, wz + m,  wx + 1 - m, yPad, wz + 1 - m,  wx + m, yPad, wz + 1 - m
        );
        if (wy > landY) {
          rays.push(wx + 0.5, wy, wz + 0.5, wx + 0.5, yPad, wz + 0.5);
        }
      }

      const gl = this.gl;
      gl.disable(gl.CULL_FACE);
      this._drawLines(quads, [col[0], col[1], col[2], holding.insideTarget ? 0.36 : 0.22], gl.TRIANGLES);
      gl.enable(gl.CULL_FACE);
      this._drawLines(rays, [col[0], col[1], col[2], 0.32], gl.LINES);
    }
  }

  function rayAabb(ro, rd, minX, minY, minZ, maxX, maxY, maxZ) {
    let tmin = -Infinity, tmax = Infinity;
    const mins = [minX, minY, minZ], maxs = [maxX, maxY, maxZ];
    for (let i = 0; i < 3; i++) {
      if (Math.abs(rd[i]) < 1e-8) {
        if (ro[i] < mins[i] || ro[i] > maxs[i]) return null;
      } else {
        let t1 = (mins[i] - ro[i]) / rd[i];
        let t2 = (maxs[i] - ro[i]) / rd[i];
        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
        tmin = Math.max(tmin, t1);
        tmax = Math.min(tmax, t2);
        if (tmin > tmax) return null;
      }
    }
    return tmax >= 0 ? Math.max(0, tmin) : null;
  }

  global.CuboPaletteHex = PALETTE_HEX;
  global.CuboRenderer3D = CuboRenderer3D;
})(window);
