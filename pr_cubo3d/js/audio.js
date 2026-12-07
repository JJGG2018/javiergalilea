/**
 * Sintetizador acústico de madera y encajes (Web Audio API, cero archivos externos)
 */
(function (global) {
  'use strict';

  let ctx = null;
  let muted = false;

  function ensureCtx() {
    if (muted) return null;
    if (!ctx) {
      const AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function playWoodTone(freqStart, freqEnd, duration, gainPeak, type = 'triangle') {
    const c = ensureCtx();
    if (!c) return;
    const t = c.currentTime;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t + duration);

    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(gainPeak, t + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);

    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(t);
    osc.stop(t + duration + 0.01);
  }

  function playClickNoise(freq, q, duration, gainPeak) {
    const c = ensureCtx();
    if (!c) return;
    const len = Math.max(1, Math.floor(c.sampleRate * duration));
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.28));
    }
    const src = c.createBufferSource();
    src.buffer = buf;

    const filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = q;

    const gain = c.createGain();
    gain.gain.value = gainPeak;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(c.destination);
    src.start();
  }

  const CuboAudio = {
    setMuted(v) {
      muted = !!v;
    },
    isMuted() {
      return muted;
    },
    // Paso suave al deslizar 1 vóxel
    slide() {
      playWoodTone(320, 210, 0.055, 0.08, 'triangle');
      playClickNoise(950, 3.0, 0.025, 0.05);
    },
    // Clack mecánico al rotar 90°
    rotate() {
      playWoodTone(480, 290, 0.065, 0.10, 'triangle');
      playClickNoise(1500, 4.0, 0.032, 0.07);
    },
    // Tope sólido macizo al chocar contra otra pieza
    knock() {
      playWoodTone(155, 78, 0.11, 0.22, 'sine');
      playClickNoise(420, 2.2, 0.055, 0.16);
    },
    // Encaje firme dentro del cubo
    lock() {
      playWoodTone(440, 660, 0.09, 0.13, 'triangle');
      setTimeout(() => playWoodTone(660, 880, 0.11, 0.09, 'sine'), 40);
      playClickNoise(1200, 3.5, 0.03, 0.06);
    },
    // Sacar pieza de la bandeja
    pick() {
      playWoodTone(360, 520, 0.07, 0.09, 'sine');
    },
    // Explosión de desmontaje
    explode() {
      playWoodTone(260, 140, 0.18, 0.12, 'triangle');
      playClickNoise(700, 1.5, 0.14, 0.09);
    },
    // Acorde de victoria tipo marimba de madera
    victory() {
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
      notes.forEach((f, idx) => {
        setTimeout(() => {
          playWoodTone(f, f * 0.995, 0.34, 0.14, 'triangle');
          playWoodTone(f * 2, f * 1.99, 0.18, 0.05, 'sine');
        }, idx * 85);
      });
    }
  };

  global.CuboAudio = CuboAudio;
})(window);
