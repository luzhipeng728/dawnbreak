/* =====================================================================
   07. 音效（WebAudio 实时合成）。原则：只有短促的瞬态音，不放任何持续的噪声底
   ===================================================================== */
const sfx = {
  n: 0,   // 发过多少次声（静音时也数）：出招到出手一声没有的，补一下挥空声（engine/entity.js）
  ctx: null, muted: PARAMS.has('mute'), vol: { sfx: 0.9, music: 0.6 },
  init() {
    if (this.ctx) { if (this.ctx.state !== 'running' && !document.hidden) this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const c = this.ctx = new AC({ latencyHint: 'interactive' });
    const comp = this.chain(c);
    this.master = this.g(this.muted ? 0 : 0.85, comp);
    this.bus = this.g(this.vol.sfx, this.master); this.mus = this.g(this.vol.music, this.master);
    const n = c.sampleRate * 2, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; this.noiseBuf = b;
    this.analyser = c.createAnalyser(); this.analyser.fftSize = 1024; comp.connect(this.analyser);
    this.lastHit = 0; this.voices = 0;
    music.start(); applyVolumes();
  },
  // 总输出：压缩 → 软限幅。连招时挥刀、命中、落地叠在一起会超过 1，直接输出就是爆音；0.6 以下原样，往上渐渐压住，最高 0.98
  chain(c) {
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -12; comp.ratio.value = 4; comp.attack.value = 0.003; comp.release.value = 0.15;
    const pre = c.createGain(), lim = c.createWaveShaper(), n = 2049, cv = new Float32Array(n); pre.gain.value = 0.25;
    for (let i = 0; i < n; i++) { const x = (i / (n - 1) * 2 - 1) * 4, a = Math.abs(x); cv[i] = a < 0.6 ? x : Math.sign(x) * (0.6 + 0.38 * Math.tanh((a - 0.6) / 0.38)); }
    lim.curve = cv; comp.connect(pre); pre.connect(lim); lim.connect(c.destination); return comp;
  },
  get ok() { return this.ctx && this.ctx.state === 'running'; },
  g(v, to) { const n = this.ctx.createGain(); n.gain.value = v; if (to) n.connect(to); return n; },
  f(type, freq, q) { const n = this.ctx.createBiquadFilter(); n.type = type; n.frequency.value = freq; if (q) n.Q.value = q; return n; },
  env(p, t, a, peak, d) { p.setValueAtTime(0.0001, t); p.linearRampToValueAtTime(peak, t + a); p.exponentialRampToValueAtTime(0.0001, t + a + d); },
  done(src, nodes) { this.voices++; src.onended = () => { this.voices--; for (const x of nodes) x.disconnect(); }; },
  tone(type, f0, f1, dur, vol, { delay = 0, dest, attack = 0.004 } = {}) {
    this.n++; if (!this.ok || this.voices > 90) return; const t = this.ctx.currentTime + 0.003 + delay;
    const g = this.g(0, dest || this.bus), o = this.ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.9);
    o.connect(g); this.env(g.gain, t, attack, vol, dur); o.start(t); o.stop(t + attack + dur + 0.05); this.done(o, [g]);
  },
  // 混响总线（懒建）：接到这里的声音带约 2.4 秒的空间尾音，史诗掉落等“大场面”音效用
  rev() {
    if (this.revIn) return this.revIn;
    const c = this.ctx, n = Math.floor(c.sampleRate * 2.4), b = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3.2); }
    const cv = c.createConvolver(); cv.buffer = b; cv.connect(this.g(0.55, this.bus));
    this.revIn = this.g(1, this.bus); this.revIn.connect(cv);
    return this.revIn;
  },
  noise(type, f0, f1, dur, vol, q = 1, delay = 0, dest) {
    this.n++; if (!this.ok || this.voices > 90) return; const t = this.ctx.currentTime + 0.003 + delay;
    const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf; const fl = this.f(type, f0, q), g = this.g(0, dest || this.bus);
    fl.frequency.setValueAtTime(f0, t); if (f1 && f1 !== f0) fl.frequency.exponentialRampToValueAtTime(f1, t + dur);
    s.connect(fl); fl.connect(g); this.env(g.gain, t, 0.003, vol, dur); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.06); this.done(s, [fl, g]);
  },
  // ---- 战斗 ----
  swing(heavy) {
    const p = frnd(0.9, 1.12);
    if (heavy) { this.noise('bandpass', 360 * p, 1700 * p, 0.3, 0.42, 1.1); this.noise('highpass', 2600, 4400, 0.16, 0.08, 0.7, 0.03); this.tone('triangle', 380 * p, 900 * p, 0.16, 0.04); }
    else { this.noise('bandpass', 800 * p, 3000 * p, 0.17, 0.28, 1.4); this.noise('highpass', 3800, 5600, 0.09, 0.06, 0.7, 0.02); }
  },
  // 命中 = 三层叠在一起：最前面一下脆的（碰到了）、中间的材质（割开 / 砸实 / 火电冰）、底下一记低频（有分量）。每下音高随机差一点，连打不会像复读
  // 包络是指数衰减，写的时长 d 里真正听得见的只有前 1/3 左右：低频层至少给 0.2 秒，不然一个周期都没走完就没了（以前就是“嗒”的一声）
  hit(kind = 'slash', crit = false, heavy = false, launch = false) {
    const now = this.ctx ? this.ctx.currentTime : 0; if (now - this.lastHit < 0.022) return; this.lastHit = now;   // 同一瞬间多目标命中只响一次
    const p = frnd(0.9, 1.1), hv = heavy ? 1.4 : 1, lo = heavy ? 0.95 : 0.74;
    this.noise('highpass', 5200 * p, 3000, 0.022, 0.5, 0.7);
    if (kind === 'blunt') { this.tone('sine', 220 * p, 48, 0.26 * hv, lo + 0.12); this.tone('triangle', 130 * p, 42, 0.2 * hv, 0.42); this.noise('lowpass', 2400 * p, 260, 0.15 * hv, 0.62, 0.9); this.noise('bandpass', 1150 * p, 650, 0.08, 0.5, 1.5); }
    else if (kind === 'stab') { this.tone('sine', 240 * p, 66, 0.18 * hv, lo); this.noise('highpass', 2600 * p, 2200, 0.07, 0.36, 0.8); this.noise('bandpass', 4200 * p, 1400, 0.11, 0.36, 1.6); }
    else if (kind === 'fire') { this.noise('lowpass', 2400 * p, 320, 0.34 * hv, 0.5, 0.7); this.tone('sine', 170 * p, 46, 0.26 * hv, lo); }
    else if (kind === 'elec') { this.noise('bandpass', 3600 * p, 1300, 0.15, 0.42, 2); this.tone('sawtooth', 520 * p, 160, 0.12, 0.14); this.tone('sine', 190 * p, 56, 0.2, lo); }
    else if (kind === 'ice') { this.tone('sine', 1850 * p, 920, 0.14, 0.15); this.noise('highpass', 3200 * p, 1800, 0.1, 0.32, 1.2); this.tone('sine', 185 * p, 56, 0.2, lo); }
    else if (kind === 'dark') { this.tone('sawtooth', 140 * p, 46, 0.26 * hv, 0.24); this.noise('lowpass', 1600 * p, 300, 0.2 * hv, 0.44, 1.1); this.tone('sine', 160 * p, 44, 0.26 * hv, lo); }
    else { this.noise('bandpass', 2900 * p, 850, 0.17 * hv, 0.6, 1); this.noise('highpass', 3600 * p, 2300, 0.1, 0.28, 0.8, 0.006); this.tone('sine', 205 * p, 54, 0.23 * hv, lo); this.noise('lowpass', 1300, 300, 0.13, 0.42, 0.8, 0.01); }
    if (heavy) { this.tone('sine', 92, 32, 0.46, 0.72); this.noise('lowpass', 900, 140, 0.3, 0.46, 0.8, 0.01); }
    if (launch) { this.noise('bandpass', 480, 2600, 0.32, 0.24, 1.1, 0.03); this.tone('sine', 120, 42, 0.32, 0.5); }
    if (crit) { this.tone('sine', 2200, 2150, 0.28, 0.08); this.tone('sine', 3120, 3050, 0.22, 0.055); this.tone('sine', 115, 38, 0.3, 0.5); }
  },
  ko() { this.noise('highpass', 5200, 2400, 0.08, 0.6, 0.7); this.tone('sine', 150, 26, 1.1, 0.8); this.noise('lowpass', 1800, 90, 0.8, 0.5, 0.7); this.noise('bandpass', 3000, 450, 0.5, 0.28, 1, 0.02); },
  ult(v = 1) { this.tone('sine', 70, 24, 1.3, 0.75 * v); this.noise('lowpass', 1400, 70, 1.1, 0.42 * v, 0.7); this.noise('highpass', 4200, 1600, 0.12, 0.34 * v, 0.7); this.tone('triangle', 220, 46, 0.5, 0.2 * v, { delay: 0.02 }); },   // 大招最后一击：一声闷雷加长尾巴
  thud(v = 1) { this.tone('sine', 110, 42, 0.28, 0.58 * v); this.noise('lowpass', 560, 160, 0.22, 0.36 * v, 0.7); },
  ready() { this.tone('sine', 1180, 1180, 0.1, 0.05); this.tone('sine', 1770, 1770, 0.22, 0.045, { delay: 0.06 }); },   // 大技能冷却好了：两声轻的叮
  jump() { this.noise('bandpass', 380, 900, 0.1, 0.1, 1.2); },
  step() { this.tone('sine', 140, 90, 0.04, 0.06); },
  boom(v = 1) { this.tone('sine', 95, 32, 0.55, 0.6 * v); this.noise('lowpass', 900, 120, 0.45, 0.35 * v, 0.7); },
  charge() { this.tone('sawtooth', 160, 700, 0.38, 0.05, { attack: 0.05 }); this.tone('sine', 320, 1400, 0.38, 0.06, { attack: 0.05 }); },
  iai() { this.tone('sine', 3200, 2400, 0.4, 0.12); this.tone('sine', 4700, 3900, 0.3, 0.06); this.noise('bandpass', 2500, 900, 0.28, 0.3, 1.2); this.tone('sine', 150, 50, 0.3, 0.5); },
  buff() { [0, 4, 7, 12].forEach((s, i) => this.tone('triangle', 523 * Math.pow(2, s / 12), 0, 0.25, 0.1, { delay: i * 0.07 })); },
  awaken() { this.tone('sine', 80, 40, 1.2, 0.5); [0, 7, 12, 16, 19].forEach((s, i) => this.tone('sawtooth', 110 * Math.pow(2, s / 12), 0, 1.0, 0.035, { delay: 0.05 * i, attack: 0.2 })); this.noise('bandpass', 1200, 5000, 0.9, 0.08, 0.8); },
  // ---- 系统 ----
  coin() { this.tone('sine', 1900, 0, 0.06, 0.1); this.tone('sine', 2850, 0, 0.12, 0.08, { delay: 0.05 }); },
  pickup() { this.tone('triangle', 880, 1320, 0.08, 0.12); },
  drop(rar = 0) { const f = [700, 800, 900, 1000, 1100, 1200][rar] || 700; this.tone('triangle', f, f * 1.5, 0.12, 0.08); if (rar >= 5) this.epic(); },
  epic() { [0, 4, 7, 11, 14, 19].forEach((s, i) => { this.tone('sine', 784 * Math.pow(2, s / 12), 0, 0.5, 0.09, { delay: i * 0.09 }); this.tone('triangle', 392 * Math.pow(2, s / 12), 0, 0.4, 0.04, { delay: i * 0.09 }); }); },
  levelUp() { [0, 4, 7, 12, 16, 19, 24].forEach((s, i) => this.tone('triangle', 523 * Math.pow(2, s / 12), 0, 0.22, 0.12, { delay: i * 0.06 })); },
  click() { this.tone('sine', 1500, 0, 0.03, 0.06); },
  open() { this.tone('triangle', 660, 990, 0.07, 0.06); },
  error() { this.tone('square', 220, 180, 0.12, 0.05); },
  door() { this.tone('sine', 300, 600, 0.3, 0.12); this.noise('bandpass', 500, 1500, 0.3, 0.08, 1); },
  clear() { [0, 7, 12, 16, 19, 24].forEach((s, i) => this.tone('triangle', 440 * Math.pow(2, s / 12), 0, 0.3, 0.1, { delay: i * 0.08 })); },
  enhanceOk() { [0, 7, 12, 19, 24].forEach((s, i) => this.tone('sine', 660 * Math.pow(2, s / 12), 0, 0.3, 0.1, { delay: i * 0.07 })); },
  enhanceFail() { this.tone('sawtooth', 300, 90, 0.5, 0.08); this.noise('lowpass', 800, 200, 0.4, 0.12, 0.7); },
  card() { this.tone('triangle', 1100, 1650, 0.1, 0.1); },
  gameOver() { [0, -3, -7, -12].forEach((s, i) => this.tone('triangle', 330 * Math.pow(2, s / 12), 0, 0.4, 0.1, { delay: i * 0.2 })); },
  setMuted(m) { this.muted = m; if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.85, this.ctx.currentTime, 0.05); },
};
// 手机上（尤其 iOS）只有 touchend / click 这类手势才能解锁音频，全部挂上
for (const ev of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(ev, () => sfx.init(), { passive: true });
// 切到后台时暂停声音，回来再继续
document.addEventListener('visibilitychange', () => { if (!sfx.ctx) return; if (document.hidden) sfx.ctx.suspend(); else sfx.ctx.resume(); });
