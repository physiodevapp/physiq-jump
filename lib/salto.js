'use strict';

// Vertical jump by video flight time — pure helpers, no UI and no app state.
// Source of truth for the ecosystem: physiq-jump uses it, and Escaleras copies it at
// build time from the hub (physiq/jump/lib/salto.js). Classic script that defines the
// global `Salto`.
//
//   Salto.G                          → 9.81 m/s²
//   Salto.alturaCm(flightTimeS)      → height in cm, h = g·t²/8 (not rounded)
//   Salto.FPS_STANDARD               → [24, 25, 30, 50, 60, 120, 240]
//   Salto.snapFPS(raw)               → nearest standard fps
//   await Salto.probeFPS(video)      → measured fps (rounded) or null; samples 8 frames with
//                                      requestVideoFrameCallback, gives up after 3.5 s.
//                                      Plays the video muted and rewinds it to 0 when done.
//   Salto.canProbeFPS()              → bool (requestVideoFrameCallback available)
//   Salto.recorderMime()             → first MediaRecorder type supported, or ''

const Salto = (() => {
  const G = 9.81;
  const FPS_STANDARD = Object.freeze([24, 25, 30, 50, 60, 120, 240]);
  const REC_MIMES = ['video/mp4', 'video/webm;codecs=h264', 'video/webm', 'video/ogg'];

  const alturaCm = t => (G * t * t) / 8 * 100;

  function snapFPS(raw) {
    return FPS_STANDARD.reduce((a, b) => Math.abs(b - raw) < Math.abs(a - raw) ? b : a);
  }

  function probeFPS(v) {
    return new Promise(resolve => {
      const times = [];
      let live = true;

      const cleanup = () => { live = false; v.pause(); v.currentTime = 0; };

      const cb = (_, meta) => {
        if (!live) return;
        times.push(meta.mediaTime);
        if (times.length >= 8) {
          cleanup();
          const diffs = [];
          for (let i = 1; i < times.length; i++) {
            const d = times[i] - times[i - 1];
            if (d > 0.001) diffs.push(d);
          }
          if (!diffs.length) { resolve(null); return; }
          const avg = diffs.reduce((a, b) => a + b, 0) / diffs.length;
          resolve(Math.round(1 / avg));
        } else {
          v.requestVideoFrameCallback(cb);
        }
      };

      v.muted = true;
      v.requestVideoFrameCallback(cb);
      v.play().catch(() => { live = false; resolve(null); });

      setTimeout(() => { if (!live) return; cleanup(); resolve(null); }, 3500);
    });
  }

  const canProbeFPS = () => 'requestVideoFrameCallback' in HTMLVideoElement.prototype;

  const recorderMime = () =>
    (typeof MediaRecorder !== 'undefined' && REC_MIMES.find(t => MediaRecorder.isTypeSupported(t))) || '';

  return Object.freeze({ G, alturaCm, FPS_STANDARD, snapFPS, probeFPS, canProbeFPS, recorderMime });
})();
