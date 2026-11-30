/**
 * Generador QR ISO/IEC 18004 autónomo (Byte Mode, ECC-M, Versiones 1..8)
 * 100% local sin dependencias externas para proyectar códigos de sala en Bingo Pro.
 */
(function (global) {
  'use strict';

  // Tablas GF(256) con polinomio primitivo 0x11d
  const EXP = new Uint8Array(512);
  const LOG = new Uint8Array(256);
  (function initGF() {
    let x = 1;
    for (let i = 0; i < 255; i++) {
      EXP[i] = x;
      LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  })();

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return EXP[LOG[a] + LOG[b]];
  }

  function rsGeneratorPoly(ecLen) {
    let poly = [1];
    for (let i = 0; i < ecLen; i++) {
      const next = new Array(poly.length + 1).fill(0);
      const factor = EXP[i];
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], factor);
      }
      poly = next;
    }
    return poly;
  }

  function rsEncode(data, ecLen) {
    const gen = rsGeneratorPoly(ecLen);
    const res = new Uint8Array(ecLen);
    for (let i = 0; i < data.length; i++) {
      const coef = data[i] ^ res[0];
      for (let j = 0; j < ecLen - 1; j++) res[j] = res[j + 1];
      res[ecLen - 1] = 0;
      if (coef !== 0) {
        for (let j = 0; j < ecLen; j++) {
          res[j] ^= gfMul(gen[j + 1], coef);
        }
      }
    }
    return res;
  }

  // Especificación ECC-M para versiones 1..8:
  // [version, totalDataBytes, ecPerBlock, numBlocksGroup1, dataPerBlockG1, numBlocksGroup2, dataPerBlockG2, alignmentCenters]
  const VERSIONS_M = [
    null,
    [1, 16, 10, 1, 16, 0, 0, []],
    [2, 28, 16, 1, 28, 0, 0, [6, 18]],
    [3, 44, 26, 1, 44, 0, 0, [6, 22]],
    [4, 64, 18, 2, 32, 0, 0, [6, 26]],
    [5, 86, 24, 2, 43, 0, 0, [6, 30]],
    [6, 108, 16, 4, 27, 0, 0, [6, 34]],
    [7, 124, 18, 4, 31, 0, 0, [6, 22, 38]],
    [8, 154, 22, 2, 38, 2, 39, [6, 24, 42]]
  ];

  // Bits de formato precalculados para ECC-M (nivel 00) y máscaras 0..7 (con BCH y XOR 0x5412)
  const FORMAT_BITS_M = [
    0x5412, 0x5125, 0x5e7c, 0x5b4b,
    0x45f9, 0x40ce, 0x4f97, 0x4aa0
  ];

  // Bits de versión para V7 y V8 (BCH 18 bits)
  const VERSION_BITS = {
    7: 0x07c94,
    8: 0x085bc
  };

  function encodeQr(text) {
    const bytes = new TextEncoder().encode(String(text));
    let verSpec = null;
    for (let v = 1; v < VERSIONS_M.length; v++) {
      // Overhead Byte Mode: 4 bits mode + 8 bits len + 4 bits terminator = 16 bits = 2 bytes
      if (bytes.length + 2 <= VERSIONS_M[v][1]) {
        verSpec = VERSIONS_M[v];
        break;
      }
    }
    if (!verSpec) {
      throw new Error('Texto demasiado largo para QR compacto');
    }

    const [version, totalDataBytes, ecPerBlock, g1Count, g1Data, g2Count, g2Data, align] = verSpec;
    const size = version * 4 + 17;

    // 1. Flujo de bits en Byte Mode
    const bits = [];
    const pushBits = (val, count) => {
      for (let i = count - 1; i >= 0; i--) bits.push((val >>> i) & 1);
    };
    pushBits(0b0100, 4); // Byte mode
    pushBits(bytes.length, 8);
    for (let i = 0; i < bytes.length; i++) pushBits(bytes[i], 8);

    const totalDataBits = totalDataBytes * 8;
    const term = Math.min(4, totalDataBits - bits.length);
    for (let i = 0; i < term; i++) bits.push(0);
    while (bits.length % 8 !== 0) bits.push(0);

    const dataCodewords = new Uint8Array(totalDataBytes);
    for (let i = 0; i < bits.length / 8; i++) {
      let b = 0;
      for (let j = 0; j < 8; j++) b = (b << 1) | bits[i * 8 + j];
      dataCodewords[i] = b;
    }
    let padIdx = 0;
    const padBytes = [0xec, 0x11];
    for (let i = bits.length / 8; i < totalDataBytes; i++) {
      dataCodewords[i] = padBytes[padIdx++ & 1];
    }

    // 2. División en bloques + Reed-Solomon + Entrelazado
    const dataBlocks = [];
    const ecBlocks = [];
    let offset = 0;
    for (let i = 0; i < g1Count; i++) {
      const blk = dataCodewords.subarray(offset, offset + g1Data);
      offset += g1Data;
      dataBlocks.push(blk);
      ecBlocks.push(rsEncode(blk, ecPerBlock));
    }
    for (let i = 0; i < g2Count; i++) {
      const blk = dataCodewords.subarray(offset, offset + g2Data);
      offset += g2Data;
      dataBlocks.push(blk);
      ecBlocks.push(rsEncode(blk, ecPerBlock));
    }

    const interleaved = [];
    const maxDataLen = Math.max(g1Data, g2Data);
    for (let i = 0; i < maxDataLen; i++) {
      for (let b = 0; b < dataBlocks.length; b++) {
        if (i < dataBlocks[b].length) interleaved.push(dataBlocks[b][i]);
      }
    }
    for (let i = 0; i < ecPerBlock; i++) {
      for (let b = 0; b < ecBlocks.length; b++) {
        interleaved.push(ecBlocks[b][i]);
      }
    }

    // 3. Construir matriz base con patrones de función
    const modules = Array.from({ length: size }, () => new Uint8Array(size));
    const isFunc = Array.from({ length: size }, () => new Uint8Array(size));

    const setFunc = (r, c, dark) => {
      if (r < 0 || r >= size || c < 0 || c >= size) return;
      modules[r][c] = dark ? 1 : 0;
      isFunc[r][c] = 1;
    };

    const drawFinder = (top, left) => {
      for (let dr = -1; dr <= 7; dr++) {
        for (let dc = -1; dc <= 7; dc++) {
          const r = top + dr;
          const c = left + dc;
          if (r < 0 || r >= size || c < 0 || c >= size) continue;
          const dist = Math.max(Math.abs(dr - 3), Math.abs(dc - 3));
          setFunc(r, c, dist !== 2 && dist !== 4);
        }
      }
    };

    drawFinder(0, 0);
    drawFinder(0, size - 7);
    drawFinder(size - 7, 0);

    // Timing patterns
    for (let i = 8; i < size - 8; i++) {
      setFunc(6, i, i % 2 === 0);
      setFunc(i, 6, i % 2 === 0);
    }

    // Alignment patterns
    for (let i = 0; i < align.length; i++) {
      for (let j = 0; j < align.length; j++) {
        const cr = align[i];
        const cc = align[j];
        if (isFunc[cr][cc]) continue;
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const dist = Math.max(Math.abs(dr), Math.abs(dc));
            setFunc(cr + dr, cc + dc, dist !== 1);
          }
        }
      }
    }

    // Dark module & reserve format info areas
    setFunc(size - 8, 8, true);
    for (let i = 0; i < 9; i++) {
      if (!isFunc[8][i]) setFunc(8, i, false);
      if (!isFunc[i][8]) setFunc(i, 8, false);
    }
    for (let i = 0; i < 8; i++) {
      setFunc(8, size - 1 - i, false);
      if (i < 7) setFunc(size - 1 - i, 8, false);
    }

    // Version info for V7+
    if (version >= 7 && VERSION_BITS[version]) {
      const vb = VERSION_BITS[version];
      for (let i = 0; i < 18; i++) {
        const bit = ((vb >>> i) & 1) === 1;
        const a = Math.floor(i / 3);
        const b = size - 11 + (i % 3);
        setFunc(a, b, bit);
        setFunc(b, a, bit);
      }
    }

    // 4. Colocar bits de datos en zigzag
    let bitIdx = 0;
    const totalBits = interleaved.length * 8;
    let upward = true;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let v = 0; v < size; v++) {
        const r = upward ? size - 1 - v : v;
        for (let dx = 0; dx < 2; dx++) {
          const c = right - dx;
          if (!isFunc[r][c]) {
            let dark = 0;
            if (bitIdx < totalBits) {
              dark = (interleaved[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1;
              bitIdx++;
            }
            modules[r][c] = dark;
          }
        }
      }
      upward = !upward;
    }

    // 5. Evaluar las 8 máscaras y elegir la de menor penalización
    const maskCond = [
      (r, c) => (r + c) % 2 === 0,
      (r, _c) => r % 2 === 0,
      (_r, c) => c % 3 === 0,
      (r, c) => (r + c) % 3 === 0,
      (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
      (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
      (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
      (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0
    ];

    function applyFormat(mat, maskId) {
      const fb = FORMAT_BITS_M[maskId];
      for (let i = 0; i <= 5; i++) mat[8][i] = (fb >>> (14 - i)) & 1;
      mat[8][7] = (fb >>> 8) & 1;
      mat[8][8] = (fb >>> 7) & 1;
      mat[7][8] = (fb >>> 6) & 1;
      for (let i = 9; i < 15; i++) mat[14 - i][8] = (fb >>> (14 - i)) & 1;

      for (let i = 0; i < 8; i++) mat[8][size - 1 - i] = (fb >>> i) & 1;
      for (let i = 0; i < 7; i++) mat[size - 1 - i][8] = (fb >>> (14 - i)) & 1;
      mat[size - 8][8] = 1;
    }

    function penaltyScore(mat) {
      let score = 0;
      // Regla 1: rachas horizontales y verticales
      for (let r = 0; r < size; r++) {
        let runColor = mat[r][0], runLen = 1;
        for (let c = 1; c < size; c++) {
          if (mat[r][c] === runColor) {
            runLen++;
            if (runLen === 5) score += 3;
            else if (runLen > 5) score += 1;
          } else {
            runColor = mat[r][c];
            runLen = 1;
          }
        }
      }
      for (let c = 0; c < size; c++) {
        let runColor = mat[0][c], runLen = 1;
        for (let r = 1; r < size; r++) {
          if (mat[r][c] === runColor) {
            runLen++;
            if (runLen === 5) score += 3;
            else if (runLen > 5) score += 1;
          } else {
            runColor = mat[r][c];
            runLen = 1;
          }
        }
      }
      // Regla 2: bloques 2x2
      for (let r = 0; r < size - 1; r++) {
        for (let c = 0; c < size - 1; c++) {
          const v = mat[r][c];
          if (v === mat[r][c + 1] && v === mat[r + 1][c] && v === mat[r + 1][c + 1]) {
            score += 3;
          }
        }
      }
      // Regla 4: balance de módulos oscuros
      let darkCount = 0;
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) darkCount += mat[r][c];
      }
      const pct = (darkCount * 100) / (size * size);
      score += Math.floor(Math.abs(pct - 50) / 5) * 10;
      return score;
    }

    let bestMat = null;
    let bestScore = Infinity;

    for (let m = 0; m < 8; m++) {
      const cand = modules.map((row) => new Uint8Array(row));
      const fn = maskCond[m];
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          if (!isFunc[r][c] && fn(r, c)) {
            cand[r][c] ^= 1;
          }
        }
      }
      applyFormat(cand, m);
      const sc = penaltyScore(cand);
      if (sc < bestScore) {
        bestScore = sc;
        bestMat = cand;
      }
    }

    return { size, matrix: bestMat };
  }

  function renderToCanvas(canvas, text, opts) {
    const options = Object.assign({
      margin: 3,
      dark: '#060c12',
      light: '#ffffff',
      sizePx: 220
    }, opts);

    const qr = encodeQr(text);
    const totalMods = qr.size + options.margin * 2;
    const scale = Math.max(2, Math.floor(options.sizePx / totalMods));
    const dim = totalMods * scale;

    canvas.width = dim;
    canvas.height = dim;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = options.light;
    ctx.fillRect(0, 0, dim, dim);

    ctx.fillStyle = options.dark;
    for (let r = 0; r < qr.size; r++) {
      for (let c = 0; c < qr.size; c++) {
        if (qr.matrix[r][c]) {
          ctx.fillRect((c + options.margin) * scale, (r + options.margin) * scale, scale, scale);
        }
      }
    }
    return qr;
  }

  global.BingoQR = { encode: encodeQr, renderToCanvas };
})(typeof window !== 'undefined' ? window : globalThis);
