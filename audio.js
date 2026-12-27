// All sound is synthesised, so there are no audio files to download.
const Sound = (() => {
  let ac, master, noise, muted = false, adMute = false, beat = 0, nextBeat = 0;
  const apply = () => { if (master) master.gain.setTargetAtTime(muted || adMute ? 0 : 0.5, ac.currentTime, 0.02); };
  function unlock() {
    if (!ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ac = new AC();
      master = ac.createGain(); master.gain.value = 0; master.connect(ac.destination);
      noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      apply();
    }
    if (ac.state === 'suspended') ac.resume();
  }
  const rand = (a, b) => a + Math.random() * (b - a);
  function tone(f, dur, type = 'triangle', vol = 0.25, when = 0, to = f) {
    if (!ac) return;
    const t = ac.currentTime + when, o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.02);
  }
  function hiss(dur, vol, freq, when = 0) {
    if (!ac) return;
    const t = ac.currentTime + when, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noise; f.type = 'bandpass'; f.frequency.value = freq;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(master); s.start(t, Math.random() * 0.5); s.stop(t + dur);
  }
  const TUNE = [0, 0, 7, 4, 5, 4, 2, 0, 0, 0, 7, 9, 12, 9, 7, 4];
  return {
    unlock,
    setMuted(m) { muted = m; apply(); },
    setAd(m) { adMute = m; apply(); },
    crack(p) { hiss(0.07, 0.5 + p * 0.5, 1900); tone(300 + p * 260, 0.09, 'square', 0.14, 0, 140); if (p > 0.8) tone(1320, 0.3, 'triangle', 0.2, 0.04); },
    swing() { hiss(0.12, 0.16, 800); },
    bounce() { hiss(0.05, 0.25, 420); },
    bowled() { hiss(0.25, 0.7, 900); for (let i = 0; i < 3; i++) tone(420 - i * 90, 0.12, 'square', 0.1, i * 0.06, 120); },
    glass() { for (let i = 0; i < 7; i++) tone(rand(1800, 4200), 0.16, 'square', 0.05, i * 0.035, 900); hiss(0.3, 0.6, 5200); },
    aunty() { tone(520, 0.18, 'sawtooth', 0.1, 0.35, 760); tone(760, 0.35, 'sawtooth', 0.1, 0.53, 380); },
    cheer(big) { hiss(big ? 1.5 : 0.7, big ? 0.35 : 0.2, 1100); hiss(big ? 1.2 : 0.5, big ? 0.25 : 0.12, 2100, 0.1); },
    run() { tone(523, 0.1); tone(659, 0.14, 'triangle', 0.2, 0.07); },
    four() { [0, 4, 7].forEach((n, i) => tone(523 * Math.pow(2, n / 12), 0.2, 'triangle', 0.22, i * 0.07)); },
    six() { [0, 4, 7, 12, 16].forEach((n, i) => tone(523 * Math.pow(2, n / 12), 0.28, 'triangle', 0.24, i * 0.07)); },
    out() { tone(330, 0.2, 'sawtooth', 0.1, 0, 240); tone(240, 0.35, 'sawtooth', 0.1, 0.18, 150); },
    nope() { tone(160, 0.12, 'square', 0.08); },
    win() { [0, 4, 7, 12].forEach((n, i) => tone(523 * Math.pow(2, n / 12), 0.3, 'triangle', 0.25, i * 0.1)); },
    buy() { tone(600, 0.1); tone(900, 0.15, 'triangle', 0.25, 0.08); },
    // Light tune over a tabla-like beat; speeds up in a tight chase.
    music(bpm) {
      if (!ac || ac.state !== 'running') return;
      if (nextBeat < ac.currentTime) nextBeat = ac.currentTime + 0.05;
      while (nextBeat < ac.currentTime + 0.12) {
        const w = nextBeat - ac.currentTime, b = beat++ % 16;
        tone(294 * Math.pow(2, TUNE[b] / 12), 0.22, 'triangle', 0.05, w);
        if (b % 4 === 0) tone(110, 0.16, 'sine', 0.22, w, 55);
        if (b % 4 > 1) hiss(0.05, 0.08, 3200, w);
        nextBeat += 30 / bpm;
      }
    },
  };
})();
