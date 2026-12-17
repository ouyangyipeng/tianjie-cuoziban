// 《天界错字办》 · 声音系统
// 程序化环境音与音效（WebAudio），加上预生成的 Qwen TTS 配音。

let ctx = null;
let master = null;
let sfxBus = null;
let ambientBus = null;
let windFilter = null;
let padOscs = [];
let ambientStarted = false;
let chimeTimer = null;
let muted = false;
let mood = 'title';
let voices = {};
let voicesLoaded = false;
let voiceAudio = null;
let voiceSeq = 0;

const MOODS = {
  title: { freq: [130.81, 196.00, 261.63], level: 0.72, wind: 0.05, scale: [293.66, 329.63, 392.00, 440.00, 523.25, 587.33] },
  game:  { freq: [130.81, 196.00, 261.63], level: 0.42, wind: 0.038, scale: [293.66, 329.63, 392.00, 440.00, 523.25] },
  true:  { freq: [146.83, 220.00, 293.66], level: 0.74, wind: 0.045, scale: [329.63, 392.00, 440.00, 493.88, 587.33, 659.25] },
  bad:   { freq: [110.00, 155.56, 220.00], level: 0.34, wind: 0.022, scale: [220.00, 233.08, 261.63, 311.13] },
};

function getCtx() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  try {
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 1;
    master.connect(ctx.destination);
    sfxBus = ctx.createGain();
    sfxBus.gain.value = 0.9;
    sfxBus.connect(master);
    ambientBus = ctx.createGain();
    ambientBus.gain.value = 0.001;
    ambientBus.connect(master);
    startAmbient();
  } catch (e) {
    ctx = null;
  }
  return ctx;
}

function makeNoiseBuffer(seconds = 3) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.02 * white) / 1.02;
    d[i] = last * 3.2;
  }
  return buf;
}

function startAmbient() {
  if (ambientStarted || !ctx) return;
  ambientStarted = true;
  try {
    // 风过天界纸檐：棕噪 → 带通，缓慢起伏
    const noise = ctx.createBufferSource();
    noise.buffer = makeNoiseBuffer(4);
    noise.loop = true;
    windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 540;
    windFilter.Q.value = 0.55;
    const windGain = ctx.createGain();
    windGain.gain.value = MOODS[mood].wind;
    noise.connect(windFilter).connect(windGain).connect(ambientBus);
    noise.start();
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 170;
    lfo.connect(lfoGain).connect(windFilter.frequency);
    lfo.start();

    // 三枚低音正弦，像远处印刷机缓慢呼吸
    const freqs = MOODS[mood].freq;
    const vols = [0.026, 0.017, 0.009];
    const types = ['sine', 'sine', 'triangle'];
    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = 620;
    lowpass.connect(ambientBus);
    padOscs = freqs.map((f, i) => {
      const osc = ctx.createOscillator();
      osc.type = types[i];
      osc.frequency.value = f;
      osc.detune.value = i === 1 ? 4 : -3;
      const g = ctx.createGain();
      g.gain.value = vols[i];
      // 极慢的音量呼吸
      const o = ctx.createOscillator();
      o.frequency.value = 0.045 + i * 0.017;
      const og = ctx.createGain();
      og.gain.value = vols[i] * 0.45;
      o.connect(og).connect(g.gain);
      o.start();
      osc.connect(g).connect(lowpass);
      osc.start();
      return { osc, gain: g, baseVol: vols[i] };
    });
    setMood(mood, true);
    scheduleChime();
  } catch (e) { /* 声音失败不影响游戏 */ }
}

function scheduleChime() {
  clearTimeout(chimeTimer);
  if (!ctx) return;
  const delay = 3800 + Math.random() * 4800;
  chimeTimer = setTimeout(() => {
    if (ctx && ctx.state === 'running' && !document.hidden) {
      const scale = (MOODS[mood] || MOODS.title).scale;
      const note = scale[Math.floor(Math.random() * scale.length)];
      bell(note, 0.03, 2.6, 0.01, ambientBus, 0.006);
      if (Math.random() < 0.35) bell(note * 1.5, 0.018, 2.2, 0.26, ambientBus, 0.006);
    }
    scheduleChime();
  }, delay);
}

function bell(freq, vol = 0.08, dur = 1.2, when = 0, dest = sfxBus, attack = 0.006) {
  if (!ctx || !dest) return;
  const t = ctx.currentTime + when;
  try {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;
    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.value = freq * 2.01;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(vol, 0.0002), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const g2 = ctx.createGain();
    g2.gain.value = 0.2;
    osc.connect(g);
    osc2.connect(g2).connect(g);
    g.connect(dest);
    osc.start(t); osc2.start(t);
    osc.stop(t + dur + 0.05); osc2.stop(t + dur + 0.05);
  } catch (e) {}
}

function tone(freq, dur = 0.15, { type = 'sine', vol = 0.1, when = 0, glide = null, dest = null } = {}) {
  if (!ctx) return;
  const target = dest || sfxBus;
  if (!target) return;
  try {
    const t = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (glide) osc.frequency.exponentialRampToValueAtTime(Math.max(glide, 20), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(vol, 0.0002), t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(target);
    osc.start(t);
    osc.stop(t + dur + 0.04);
  } catch (e) {}
}

function noiseBurst(dur = 0.2, { vol = 0.08, freq = 1200, endFreq = null, q = 0.8, type = 'bandpass', when = 0 } = {}) {
  if (!ctx || !sfxBus) return;
  try {
    const t = ctx.currentTime + when;
    const len = Math.max(1, Math.floor(ctx.sampleRate * (dur + 0.03)));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(freq, t);
    filter.Q.value = q;
    if (endFreq) filter.frequency.exponentialRampToValueAtTime(Math.max(endFreq, 30), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(vol, 0.0002), t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter).connect(g).connect(sfxBus);
    src.start(t);
    src.stop(t + dur + 0.04);
  } catch (e) {}
}

export function unlock() {
  const c = getCtx();
  if (c && c.state === 'suspended') c.resume().catch(() => {});
}

export function isMuted() { return muted; }

export function setMuted(value) {
  muted = !!value;
  if (ctx && master) {
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.03);
  }
  if (muted) stopVoice();
  if (voiceAudio) voiceAudio.muted = muted;
}

export function setMood(next, immediate = false) {
  mood = next in MOODS ? next : 'title';
  const m = MOODS[mood];
  if (ctx && ambientBus) {
    const t = ctx.currentTime;
    ambientBus.gain.setTargetAtTime(m.level, t, immediate ? 0.2 : 0.9);
    if (windFilter) windFilter.frequency.setTargetAtTime(540, t, 1.2);
    padOscs.forEach((p, i) => {
      if (!p || !p.osc) return;
      p.osc.frequency.setTargetAtTime(m.freq[i], t, 1.2);
      p.gain.gain.setTargetAtTime(p.baseVol, t, 1.2);
    });
  }
}

export function sfx(name) {
  if (!ctx || ctx.state !== 'running' || muted) return;
  switch (name) {
    case 'select':
      tone(520, 0.09, { type: 'triangle', vol: 0.075 });
      tone(780, 0.07, { type: 'sine', vol: 0.04, when: 0.045 });
      break;
    case 'deselect':
      tone(420, 0.07, { type: 'triangle', vol: 0.05 });
      break;
    case 'tick':
      tone(660, 0.04, { type: 'triangle', vol: 0.035 });
      break;
    case 'place':
      tone(185, 0.12, { type: 'sine', vol: 0.16, glide: 120 });
      noiseBurst(0.05, { vol: 0.07, freq: 900 });
      break;
    case 'page':
      noiseBurst(0.34, { vol: 0.065, freq: 650, endFreq: 1700, q: 0.6 });
      break;
    case 'hint':
      bell(783.99, 0.075, 0.8, 0);
      bell(1046.5, 0.055, 1.1, 0.12);
      break;
    case 'correct':
      [523.25, 587.33, 659.25, 783.99, 880.0].forEach((f, i) => bell(f, 0.085 - i * 0.006, 1.25, i * 0.085));
      noiseBurst(0.5, { vol: 0.022, freq: 5200, q: 0.4, when: 0.08 });
      break;
    case 'wrong':
      tone(320, 0.3, { type: 'triangle', vol: 0.11, glide: 115 });
      tone(338, 0.32, { type: 'sawtooth', vol: 0.028, glide: 105, when: 0.02 });
      tone(95, 0.26, { type: 'sine', vol: 0.16, glide: 55, when: 0.2 });
      noiseBurst(0.22, { vol: 0.035, freq: 420, q: 0.5 });
      break;
    case 'rollback':
      tone(150, 0.24, { type: 'sine', vol: 0.09, glide: 440 });
      noiseBurst(0.24, { vol: 0.045, freq: 800, endFreq: 2400, q: 0.5 });
      break;
    case 'seal':
      tone(88, 0.34, { type: 'sine', vol: 0.26, glide: 48 });
      noiseBurst(0.18, { vol: 0.15, freq: 260, type: 'lowpass' });
      bell(523.25, 0.05, 1.3, 0.05);
      bell(783.99, 0.035, 1.3, 0.12);
      break;
    case 'success':
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => bell(f, 0.08, 1.5, i * 0.11));
      noiseBurst(0.6, { vol: 0.022, freq: 5600, q: 0.4, when: 0.12 });
      break;
    case 'ending-true':
      [261.63, 329.63, 392.0, 523.25, 659.25, 783.99].forEach((f, i) => bell(f, 0.075, 2.6, i * 0.2));
      tone(130.81, 3.2, { type: 'sine', vol: 0.06, when: 0.1 });
      break;
    case 'ending-bad':
      [220.0, 207.65, 196.0, 146.83].forEach((f, i) => bell(f, 0.07, 2.4, i * 0.28));
      tone(55, 3.4, { type: 'sine', vol: 0.1, when: 0.05 });
      break;
    case 'reset':
      tone(392, 0.16, { type: 'triangle', vol: 0.07 });
      tone(293.66, 0.24, { type: 'triangle', vol: 0.06, when: 0.12 });
      break;
    default:
      break;
  }
}

export async function loadVoices() {
  if (voicesLoaded) return voices;
  try {
    const res = await fetch('assets/audio/voices.json', { cache: 'force-cache' });
    if (res.ok) voices = await res.json();
  } catch (e) { voices = {}; }
  voicesLoaded = true;
  return voices;
}

export function voiceInfo(key) {
  return key && voices[key] ? voices[key] : null;
}

export function hasVoice(key) {
  return !!(key && voices[key]);
}

export function playVoice(key, onEnded) {
  stopVoice();
  if (muted) return false;
  const info = voices[key];
  if (!info || !info.file) return false;
  if (!voiceAudio) {
    voiceAudio = new Audio();
    voiceAudio.preload = 'auto';
    voiceAudio.muted = muted;
  }
  const seq = ++voiceSeq;
  voiceAudio.onended = () => {
    if (seq !== voiceSeq) return;
    if (typeof onEnded === 'function') onEnded();
  };
  voiceAudio.onerror = () => { if (seq === voiceSeq) voiceAudio.onended = null; };
  try {
    voiceAudio.src = info.file;
    voiceAudio.currentTime = 0;
    const p = voiceAudio.play();
    if (p && typeof p.catch === 'function') p.catch(() => {});
  } catch (e) { return false; }
  return true;
}

export function stopVoice() {
  voiceSeq++;
  if (voiceAudio) {
    voiceAudio.onended = null;
    voiceAudio.onerror = null;
    try { voiceAudio.pause(); voiceAudio.currentTime = 0; } catch (e) {}
  }
}

export function audioDebug() {
  return { ctxState: ctx ? ctx.state : 'none', muted, mood, voices: Object.keys(voices).length, ambient: ambientStarted };
}
