/**
 * Procedural WebAudio SFX & gentle Aegean lyre ambient soundtrack.
 * Zero external audio files — 100% synthesized on demand.
 */

export function createAudioEngine() {
  let ctx = null;
  let muted = true; // Starts muted until user taps the audio button (mobile autoplay friendly)
  let musicTimer = null;

  function ensureCtx() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    return ctx;
  }

  function playTone(freq, duration = 0.14, type = "triangle", gainPeak = 0.08, delay = 0) {
    if (muted) return;
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime + delay;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(g).connect(c.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  // Greek Dorian pentatonic notes for subtle lyre plucks
  const LYRE_NOTES = [293.66, 329.63, 392.0, 440.0, 523.25, 587.33];
  let noteIdx = 0;

  function startAmbience() {
    if (musicTimer) return;
    musicTimer = setInterval(() => {
      if (muted) return;
      const n = LYRE_NOTES[noteIdx % LYRE_NOTES.length];
      noteIdx = (noteIdx + 2) % LYRE_NOTES.length;
      playTone(n, 0.9, "sine", 0.025, 0);
    }, 1800);
  }

  function toggleMute() {
    muted = !muted;
    if (!muted) {
      ensureCtx();
      startAmbience();
      playTone(440, 0.12, "triangle", 0.07);
    }
    return muted;
  }

  return {
    toggleMute,
    isMuted: () => muted,
    playTap: () => playTone(520, 0.07, "sine", 0.05),
    playBuild: () => {
      playTone(260, 0.1, "triangle", 0.08, 0);
      playTone(390, 0.16, "triangle", 0.08, 0.08);
    },
    playHorn: () => {
      playTone(220, 0.22, "sawtooth", 0.05, 0);
      playTone(330, 0.26, "triangle", 0.06, 0.12);
    },
    playFanfare: () => {
      playTone(392, 0.14, "triangle", 0.07, 0);
      playTone(494, 0.14, "triangle", 0.07, 0.1);
      playTone(587, 0.28, "triangle", 0.08, 0.2);
    },
  };
}
