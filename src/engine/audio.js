/* =====================================================================
   07. 音效（docs/SOUND.md）：全部是真实录音，剪好叠好打成两个包 audio/final/battle.mp3（战斗、界面）和 world.mp3（怪叫、环境声）
   - sfxBank：下载、解码、按名字找到那一段；SFX_BANK（每个音效的音量和各变体的起止时间）、SFX_SRC（网址）由 build.mjs 生成
   - sfx.smp(名字, 音量, 参数)：放一声。同一个音效有几条变体轮着来，音高每次差一点点，连打不会像复读
   原则：只有短促的声音，不放持续的底噪；不用振荡器现拼音效（长音、滑音、颤音加混响，听起来就是“鬼叫”）。配乐另算，见 music.js
   ===================================================================== */
const sfxBank = {
  buf: {}, job: {}, shift: {}, def: {},
  // 下载并解码一个包；解码不需要玩家先点屏幕，所以能提前做好。有画面素材正在前台下就先等它（最多 12 秒）。失败了过几秒、下次要用时再试
  load(k) {
    return this.job[k] ??= this.idle().then(() => fetch(SFX_SRC[k], { priority: 'low' })).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); }).then(b => this.decode(b, k === 'battle' ? 44100 : 32000)).then(b => {
      const d = b.getChannelData(0), n = Math.min(d.length, Math.floor(b.sampleRate * 0.25)); let i = 0; while (i < n && Math.abs(d[i]) < 0.3) i++;   // 包头 0.1 秒处有一声脉冲：各浏览器解 MP3 开头多出来的空白不一样，用它对齐
      this.shift[k] = i < n ? i / b.sampleRate - 0.1 : 0; return this.buf[k] = b;
    }).catch(e => { console.warn('音效包没下来', k, e); setTimeout(() => { this.job[k] = null; }, 5000); return null; });
  },
  async idle() { for (let i = 0; i < 40 && fgN > 0; i++) await new Promise(r => setTimeout(r, 300)); },   // fgN：前台还在下几张图（models/imgmodel.js）
  // 怪叫用低一点的采样率解，省三分之一内存；老 Safari 不支持低采样率就用 44100
  decode(data, sr) {
    const OC = window.OfflineAudioContext || window.webkitOfflineAudioContext; let c; try { c = new OC(1, 1, sr); } catch (e) { c = new OC(1, 1, 44100); }
    return new Promise((ok, no) => { const p = c.decodeAudioData(data, ok, no); if (p && p.catch) p.catch(no); });
  },
  all() { return Promise.all(Object.keys(SFX_SRC).map(k => this.load(k))); },
};
for (const k in SFX_BANK) for (const n in SFX_BANK[k]) { const D = SFX_BANK[k][n]; sfxBank.def[n] = { pack: k, vol: Math.pow(10, D.g / 20), v: D.v, last: 0, t: -9 }; }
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
  // 放一声。rate 变速（<1 更低更沉），jit 音高随机差多少，gap 秒内同名的只响一次（有 delay 的不限），live 记声数的对象（怪叫单独数，不挤占打击声）。返回时长，没响返回 0
  smp(name, vol = 1, { rate = 1, jit = 0.04, delay = 0, pan = 0, dest, gap = 0.03, live = this, max = 48 } = {}) {
    if (live === this) this.n++; const D = sfxBank.def[name]; if (!D || !this.ok || live.voices >= max) return 0;
    const b = sfxBank.buf[D.pack]; if (!b) { if (!this.muted) sfxBank.load(D.pack); return 0; }
    const c = this.ctx, t = c.currentTime; if (!delay) { if (Math.abs(t - D.t) < gap) return 0; D.t = t; }
    const k = D.v.length, i = D.last = k > 1 ? (D.last + 1 + Math.floor(Math.random() * (k - 1))) % k : 0, [at, dur] = D.v[i], r = rate * frnd(1 - jit, 1 + jit);
    const s = c.createBufferSource(), g = this.g(D.vol * vol, dest || this.bus); s.buffer = b; s.playbackRate.value = r; let p = null;
    if (pan && c.createStereoPanner) { p = c.createStereoPanner(); p.pan.value = clamp(pan, -0.8, 0.8); s.connect(p); p.connect(g); } else s.connect(g);
    live.voices++; s.onended = () => { live.voices--; s.disconnect(); g.disconnect(); if (p) p.disconnect(); };
    s.start(t + 0.002 + delay, Math.max(0, at + sfxBank.shift[D.pack]), dur); return dur / r;
  },
  // ---- 战斗 ----
  swing(heavy) { this.smp(heavy ? 'swing_big' : 'swing', 1, { jit: 0.08 }); },
  // 命中 = 材质那一下（割开 / 砸实 / 火电冰暗）；重击再垫一记低的，挑飞加一道风，暴击加一声金属脆响
  hit(kind = 'slash', crit = false, heavy = false, launch = false) {
    const now = this.ctx ? this.ctx.currentTime : 0; if (now - this.lastHit < 0.022) return; this.lastHit = now;   // 同一瞬间多目标命中只响一次
    const k = 'hit_' + kind; this.smp(sfxBank.def[k] ? k : 'hit_slash', heavy ? 1.12 : 1, { rate: heavy ? 0.9 : 1, jit: 0.07, gap: 0 });
    if (heavy) this.smp('heavy', 0.9); if (launch) this.smp('launch'); if (crit) this.smp('crit', 1, { jit: 0.06 });
  },
  ko() { this.smp('ko'); },
  ult(v = 1) { this.smp('ult', v); },   // 大招最后一击：一声闷雷加长尾巴
  thud(v = 1) { this.smp('thud', v); },
  ready() { this.smp('ready', 1, { jit: 0 }); },   // 大技能冷却好了：轻轻一声叮
  jump() { this.smp('jump'); },
  boom(v = 1) { if (v < 0.55) this.smp('boom_s', 0.45 + v, { gap: 0.05 }); else if (v < 1.2) this.smp('boom', 0.35 + v * 0.65, { gap: 0.05 }); else this.smp('boom_l', Math.min(1.25, 0.45 + v * 0.42), { gap: 0.05 }); },
  charge() { this.smp('charge'); },
  iai() { this.smp('iai'); },
  buff() { this.smp('buff', 1, { gap: 0.1 }); },
  awaken() { this.smp('awaken', 1, { gap: 0.1 }); },
  roar(k = 1) { this.smp('roar', Math.min(1, 0.5 + k * 0.5), { rate: 1 / Math.max(0.8, k) }); this.boom(1.3); },   // 怒吼（格斗家、复仇者）：k 越大越低越长
  // ---- 系统 ----
  coin() { this.smp('coin', 1, { gap: 0.05 }); },
  pickup() { this.smp('pickup', 1, { gap: 0.05 }); },
  drop(rar = 0) { this.smp('drop', 1, { gap: 0.05 }); if (rar >= 5) this.epic(); },
  epic() { this.smp('epic', 1, { jit: 0, gap: 0.3 }); },
  levelUp() { this.smp('jingle_level', 1, { jit: 0, gap: 0.2 }); },
  click() { this.smp('click'); },
  open() { this.smp('open'); },
  error() { this.smp('error', 1, { jit: 0 }); },
  door() { this.smp('door'); },
  clear() { this.smp('jingle_clear', 1, { jit: 0 }); },
  enhanceOk() { this.smp('enhance_ok', 1, { jit: 0 }); },
  enhanceFail() { this.smp('enhance_fail'); },
  card() { this.smp('card'); },
  gameOver() { this.smp('game_over', 1, { jit: 0 }); },
  setMuted(m) { this.muted = m; if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.85, this.ctx.currentTime, 0.05); },
};
// 手机上（尤其 iOS）只有 touchend / click 这类手势才能解锁音频，全部挂上
for (const ev of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(ev, () => sfx.init(), { passive: true });
// 切到后台时暂停声音，回来再继续
document.addEventListener('visibilitychange', () => { if (!sfx.ctx) return; if (document.hidden) sfx.ctx.suspend(); else sfx.ctx.resume(); });
