window.NEU_WWZ = window.NEU_WWZ || {};

(function (ns) {
  'use strict';

  var ctx = null;
  var masterGain = null;
  var noiseBuffer = null;
  var volume = 0.65;
  var lastGroanTime = 0;

  function ensureContext() {
    if (!ctx) {
      var AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
      masterGain = ctx.createGain();
      masterGain.gain.value = volume;
      masterGain.connect(ctx.destination);

      // Create reusable white noise buffer (1.5s)
      var len = Math.floor(ctx.sampleRate * 1.5);
      noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
      var data = noiseBuffer.getChannelData(0);
      for (var i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(function () {});
    }
    return ctx;
  }

  function playNoise(duration, filterType, freqStart, freqEnd, gainPeak, startTime) {
    var c = ensureContext();
    if (!c) return;
    var t = startTime || c.currentTime;
    var src = c.createBufferSource();
    src.buffer = noiseBuffer;

    var filter = c.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freqStart, t);
    if (freqEnd && freqEnd !== freqStart) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), t + duration);
    }

    var gain = c.createGain();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(gainPeak, t + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);

    src.start(t);
    src.stop(t + duration + 0.02);
  }

  function playTone(type, freqStart, freqEnd, duration, gainPeak, startTime) {
    var c = ensureContext();
    if (!c) return;
    var t = startTime || c.currentTime;
    var osc = c.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, t);
    if (freqEnd && freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t + duration);
    }

    var gain = c.createGain();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(gainPeak, t + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);

    osc.connect(gain);
    gain.connect(masterGain);

    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  ns.Audio = {
    init: function () {
      ensureContext();
    },

    setVolume: function (v) {
      volume = Math.max(0, Math.min(1, v));
      if (masterGain && ctx) {
        masterGain.gain.setValueAtTime(volume, ctx.currentTime);
      }
    },

    getVolume: function () {
      return volume;
    },

    playGunshot: function (weaponId) {
      var c = ensureContext();
      if (!c) return;
      var t = c.currentTime;

      switch (weaponId) {
        case 'm1911':
          playNoise(0.11, 'bandpass', 1800, 420, 0.36, t);
          playTone('triangle', 220, 58, 0.09, 0.28, t);
          break;
        case 'mp5sd':
          playNoise(0.075, 'bandpass', 2400, 800, 0.19, t);
          playTone('sine', 190, 90, 0.055, 0.16, t);
          break;
        case 'm4a1':
          playNoise(0.13, 'bandpass', 2100, 480, 0.38, t);
          playTone('sawtooth', 165, 48, 0.09, 0.24, t);
          break;
        case 'ak47':
          playNoise(0.16, 'lowpass', 2400, 320, 0.45, t);
          playTone('sawtooth', 140, 40, 0.12, 0.32, t);
          break;
        case 'm870':
          playNoise(0.28, 'lowpass', 1700, 180, 0.65, t);
          playTone('sine', 125, 32, 0.24, 0.48, t);
          // Pump rack click shortly after
          playTone('square', 460, 260, 0.05, 0.07, t + 0.32);
          playTone('square', 340, 520, 0.06, 0.07, t + 0.42);
          break;
        case 'm249':
          playNoise(0.14, 'lowpass', 2800, 380, 0.42, t);
          playTone('sawtooth', 155, 45, 0.10, 0.26, t);
          break;
        case 'm14':
          playNoise(0.22, 'lowpass', 2600, 260, 0.56, t);
          playTone('sawtooth', 135, 34, 0.18, 0.38, t);
          break;
        case 'mgl140':
          // Iconic hollow thoomp
          playTone('sine', 180, 46, 0.24, 0.58, t);
          playNoise(0.2, 'bandpass', 620, 180, 0.35, t);
          break;
        default:
          playNoise(0.12, 'bandpass', 1800, 500, 0.35, t);
      }
    },

    playExplosion: function (intensity) {
      var c = ensureContext();
      if (!c) return;
      var k = intensity || 1.0;
      var t = c.currentTime;
      playTone('sine', 110, 24, 0.72 * k, 0.7 * Math.min(1.2, k), t);
      playNoise(0.95 * k, 'lowpass', 950, 90, 0.78 * Math.min(1.2, k), t);
      playNoise(0.35 * k, 'highpass', 1100, 400, 0.22 * Math.min(1.2, k), t);
    },

    playReload: function (stage) {
      var c = ensureContext();
      if (!c) return;
      var t = c.currentTime;
      if (stage === 'start') {
        playTone('square', 420, 210, 0.06, 0.11, t);
        playNoise(0.05, 'bandpass', 1900, 1200, 0.08, t);
      } else {
        playTone('square', 320, 620, 0.065, 0.13, t);
        playTone('triangle', 580, 880, 0.05, 0.1, t + 0.07);
      }
    },

    playHitmarker: function (isHeadshot) {
      var c = ensureContext();
      if (!c) return;
      var t = c.currentTime;
      if (isHeadshot) {
        playTone('triangle', 1650, 1200, 0.065, 0.22, t);
        playTone('sine', 2400, 1800, 0.08, 0.18, t + 0.025);
        playNoise(0.05, 'bandpass', 2800, 1500, 0.14, t);
      } else {
        playTone('triangle', 920, 480, 0.04, 0.14, t);
      }
    },

    playMelee: function () {
      var c = ensureContext();
      if (!c) return;
      var t = c.currentTime;
      playNoise(0.14, 'bandpass', 900, 240, 0.28, t);
      playTone('sine', 160, 52, 0.12, 0.24, t);
    },

    playEmptyClick: function () {
      var c = ensureContext();
      if (!c) return;
      playTone('square', 780, 420, 0.035, 0.09, c.currentTime);
    },

    playPickup: function () {
      var c = ensureContext();
      if (!c) return;
      var t = c.currentTime;
      playTone('sine', 520, 780, 0.09, 0.16, t);
      playTone('sine', 780, 1040, 0.12, 0.16, t + 0.08);
    },

    playPlayerHurt: function () {
      var c = ensureContext();
      if (!c) return;
      var t = c.currentTime;
      playTone('sawtooth', 120, 48, 0.18, 0.24, t);
      playNoise(0.14, 'lowpass', 580, 160, 0.22, t);
    },

    playWaveSiren: function () {
      var c = ensureContext();
      if (!c) return;
      var t = c.currentTime;
      playTone('sawtooth', 260, 490, 0.55, 0.15, t);
      playTone('sawtooth', 490, 310, 0.65, 0.15, t + 0.55);
      playTone('sawtooth', 310, 560, 0.6, 0.13, t + 1.2);
    },

    playScreamerShriek: function () {
      var c = ensureContext();
      if (!c) return;
      var t = c.currentTime;
      playTone('sawtooth', 620, 1280, 0.32, 0.18, t);
      playTone('sawtooth', 1280, 520, 0.68, 0.16, t + 0.32);
      playNoise(0.75, 'bandpass', 1800, 900, 0.12, t);
    },

    playZombieGroan: function () {
      var c = ensureContext();
      if (!c) return;
      var t = c.currentTime;
      if (t - lastGroanTime < 2.2) return;
      lastGroanTime = t;
      var base = 75 + Math.random() * 45;
      playTone('sawtooth', base, base * 0.68, 0.38, 0.06, t);
    }
  };
})(window.NEU_WWZ);
