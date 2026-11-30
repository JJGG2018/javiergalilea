/**
 * Motor de Audio Procedural (Web Audio API) y Voz Locutora de Bingo Español
 * 100% sin dependencias externas.
 */
(function (global) {
  'use strict';

  // Apodos populares opcionales del bingo español tradicional
  const CLASSIC_CALLS = {
    1: 'El galán',
    2: 'El patito',
    7: 'La suerte',
    10: 'La rosa',
    11: 'Las banderillas',
    13: 'La mala pata',
    14: 'El borracho',
    15: 'La niña bonita',
    22: 'Los dos patitos',
    25: 'Navidad',
    33: 'La edad de Cristo',
    40: 'Las cuarenta',
    44: 'Las sillas',
    50: 'Medio siglo',
    55: 'Los civiles',
    66: 'Las piernas',
    69: 'Arriba y abajo',
    77: 'Las muletas',
    88: 'Las calabazas',
    90: 'El abuelo'
  };

  let ctx = null;
  let lastClackTime = 0;
  let soundEnabled = true;
  let voiceEnabled = true;
  let nicknamesEnabled = true;

  function setOptions(opts) {
    if (typeof opts.soundEnabled === 'boolean') soundEnabled = opts.soundEnabled;
    if (typeof opts.voiceEnabled === 'boolean') voiceEnabled = opts.voiceEnabled;
    if (typeof opts.nicknamesEnabled === 'boolean') nicknamesEnabled = opts.nicknamesEnabled;
  }

  function ensure() {
    if (!soundEnabled) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function clack(intensity) {
    const ac = ensure();
    if (!ac) return;
    const now = ac.currentTime;
    if (now - lastClackTime < 0.045) return;
    lastClackTime = now;

    const vol = Math.min(0.22, Math.max(0.025, intensity * 0.14));
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    const freq = 920 + Math.random() * 1120;
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.42, now + 0.032);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.038);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  function chuteDrop() {
    const ac = ensure();
    if (!ac) return;
    const now = ac.currentTime;
    [587.33, 880, 1318.5].forEach((f, idx) => {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      const t = now + idx * 0.065;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 1.12, t + 0.075);
      gain.gain.setValueAtTime(0.13, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(t);
      osc.stop(t + 0.11);
    });
  }

  function daubPop() {
    const ac = ensure();
    if (!ac) return;
    const now = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(860, now + 0.07);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  function invalidTap() {
    const ac = ensure();
    if (!ac) return;
    const now = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(175, now);
    osc.frequency.linearRampToValueAtTime(130, now + 0.11);
    gain.gain.setValueAtTime(0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  function playerJoin() {
    const ac = ensure();
    if (!ac) return;
    const now = ac.currentTime;
    [523.25, 659.25].forEach((f, i) => {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      const t = now + i * 0.07;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.09, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(t);
      osc.stop(t + 0.18);
    });
  }

  function lineFanfare() {
    const ac = ensure();
    if (!ac) return;
    const now = ac.currentTime;
    const notes = [
      { f: 523.25, t: 0.0, d: 0.25, v: 0.14 },
      { f: 659.25, t: 0.1, d: 0.25, v: 0.14 },
      { f: 783.99, t: 0.2, d: 0.35, v: 0.16 },
      { f: 1046.5, t: 0.32, d: 0.75, v: 0.18 }
    ];
    playChordNotes(ac, now, notes);
  }

  function bingoFanfare() {
    const ac = ensure();
    if (!ac) return;
    const now = ac.currentTime;
    const notes = [
      { f: 523.25, t: 0.0, d: 0.22, v: 0.15 },
      { f: 659.25, t: 0.1, d: 0.22, v: 0.15 },
      { f: 783.99, t: 0.2, d: 0.22, v: 0.16 },
      { f: 1046.5, t: 0.32, d: 0.3, v: 0.18 },
      { f: 987.77, t: 0.48, d: 0.18, v: 0.14 },
      { f: 1046.5, t: 0.62, d: 0.95, v: 0.2 },
      { f: 1318.5, t: 0.68, d: 0.9, v: 0.14 },
      { f: 1567.98, t: 0.74, d: 0.85, v: 0.12 }
    ];
    playChordNotes(ac, now, notes);
  }

  function playChordNotes(ac, now, notes) {
    notes.forEach((n) => {
      const osc = ac.createOscillator();
      const osc2 = ac.createOscillator();
      const gain = ac.createGain();
      const subGain = ac.createGain();
      osc.type = 'triangle';
      osc2.type = 'sine';
      osc.frequency.setValueAtTime(n.f, now + n.t);
      osc2.frequency.setValueAtTime(n.f * 2, now + n.t);
      subGain.gain.value = 0.22;
      gain.gain.setValueAtTime(0.001, now + n.t);
      gain.gain.linearRampToValueAtTime(n.v, now + n.t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + n.t + n.d);
      osc.connect(gain);
      osc2.connect(subGain);
      subGain.connect(gain);
      gain.connect(ac.destination);
      osc.start(now + n.t);
      osc2.start(now + n.t);
      osc.stop(now + n.t + n.d + 0.03);
      osc2.stop(now + n.t + n.d + 0.03);
    });
  }

  function speakText(text, rate) {
    if (!voiceEnabled || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'es-ES';
      utter.rate = rate || 1.0;
      utter.pitch = 1.02;
      window.speechSynthesis.speak(utter);
    } catch (_) {}
  }

  function callBall(num) {
    const n = Number(num);
    if (!n) return;
    const nick = nicknamesEnabled && CLASSIC_CALLS[n] ? `. ${CLASSIC_CALLS[n]}` : '';
    const digits = n >= 10 ? `, ${Math.floor(n / 10)} y ${n % 10}` : '';
    speakText(`El ${n}${digits}${nick}`, 1.02);
  }

  function announceEvent(text) {
    speakText(text, 0.96);
  }

  function getNickname(num) {
    return CLASSIC_CALLS[Number(num)] || '';
  }

  global.BingoAudio = {
    setOptions,
    ensure,
    clack,
    chuteDrop,
    daubPop,
    invalidTap,
    playerJoin,
    lineFanfare,
    bingoFanfare,
    callBall,
    announceEvent,
    getNickname
  };
})(typeof window !== 'undefined' ? window : globalThis);
