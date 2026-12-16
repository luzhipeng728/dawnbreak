/* =====================================================================
   07b. 叫声和环境声（docs/SOUND.md）：WebAudio 现场合成，和音效一样不用素材文件
   - vox.cry(家族, 状态, 参数)：怪的叫声。声带（锯齿波 / 方波 / 噪声）→ 低吼（振幅抖动）→ 嗓子（两三个共振峰）→ 音量曲线 → 左右声道
     家族 VOX_FAM：每个家族四种状态 a 发现你 / s 出招 / h 挨打 / d 倒下，一个状态 = 几个音节 [开始秒, 时长, [音高曲线…], 另外的参数]
   - amb：地图环境声（滴水、风、火星、蒸汽……），隔几秒响一下，不做持续的底噪
   音量走设置里的“怪物和环境音量”（uiPref voice），在音效总线旁边单开一条，怪叫再多也不会盖过打击声
   ===================================================================== */
const vox = {
  n: 0, live: 0, stats: {},
  get out() { if (this.bus && this.bus.context === sfx.ctx) return this.bus; this.bus = sfx.g(uiPref('voice') ?? 0.7, sfx.master); const r = sfx.g(0.5, this.bus); this.wet = sfx.ctx.createConvolver(); const c = sfx.ctx, n = Math.floor(c.sampleRate * 1.6), b = c.createBuffer(2, n, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2.8); } this.wet.buffer = b; this.wet.connect(r); return this.bus; },
  setVol(v) { if (this.bus) this.bus.gain.value = v; },
  // 一个音节
  syl(t, d, curve, o, dest) {
    const c = sfx.ctx, T = t + d, nodes = [], g = c.createGain(), src = [], k = o.pitch || 1; nodes.push(g);
    const at = o.at ?? 0.012, rel = Math.min(d * 0.6, o.r ?? 0.07), v = (o.v ?? 0.3) * (o.gain ?? 1);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + at); g.gain.setValueAtTime(v, Math.max(t + at, T - rel)); g.gain.linearRampToValueAtTime(0.0001, T); g.connect(dest);
    const mix = c.createGain(); nodes.push(mix); let pre = mix;
    if (o.growl) {   // 低吼：振幅按 18~60 Hz 抖，再加一点不规则
      const am = c.createGain(), l = c.createOscillator(), lg = c.createGain(); l.type = 'sawtooth'; l.frequency.value = o.growl; lg.gain.value = o.gd ?? 0.45; am.gain.value = 1 - (o.gd ?? 0.45) * 0.6; l.connect(lg); lg.connect(am.gain); mix.connect(am); pre = am; l.start(t); l.stop(T + 0.05); src.push(l); nodes.push(am, lg);
    }
    const form = o.form || [[700, 4, 1], [1300, 5, 0.6]], fm = o.glide || [1, 1];
    for (const [f, q, a] of form) { const b = c.createBiquadFilter(), bg = c.createGain(); b.type = 'bandpass'; b.Q.value = q; b.frequency.setValueAtTime(Math.min(9000, f * (o.fk || 1) * fm[0]), t); b.frequency.linearRampToValueAtTime(Math.min(9000, f * (o.fk || 1) * fm[1]), T); bg.gain.value = a * 1.6; pre.connect(b); b.connect(bg); bg.connect(g); nodes.push(b, bg); }
    if (o.raw) { const rg = c.createGain(); rg.gain.value = o.raw; pre.connect(rg); rg.connect(g); nodes.push(rg); }
    for (const [mul, amp, type] of o.osc || [[1, 1, 'sawtooth']]) {
      const s = c.createOscillator(), sg = c.createGain(); s.type = type || 'sawtooth'; sg.gain.value = amp; const f0 = o.f0 * k * mul;
      s.frequency.setValueAtTime(f0 * curve[0], t); curve.forEach((r, i) => { if (i) s.frequency.linearRampToValueAtTime(Math.max(20, f0 * r), t + d * i / (curve.length - 1)); });
      if (o.vib) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = o.vib[1]; lg.gain.value = o.vib[0]; l.connect(lg); lg.connect(s.detune); l.start(t); l.stop(T + 0.05); src.push(l); nodes.push(lg); }
      s.connect(sg); sg.connect(mix); s.start(t); s.stop(T + 0.05); src.push(s); nodes.push(sg);
    }
    if (o.nz) { const s = c.createBufferSource(), ng = c.createGain(); s.buffer = sfx.noiseBuf; s.loop = true; ng.gain.value = o.nz; s.connect(ng); ng.connect(mix); s.start(t, Math.random()); s.stop(T + 0.05); src.push(s); nodes.push(ng); }
    this.live++; src[src.length - 1].onended = () => { this.live--; for (const x of src) x.disconnect(); for (const x of nodes) x.disconnect(); };
  },
  // fam 家族，st 状态 a/s/h/d；pitch 音高倍率（体型越大越低），pan -1~1，gain
  cry(fam, st, { pitch = 1, pan = 0, gain = 1, at = 0, max = 26 } = {}) {
    const F = VOX_FAM[fam]; if (!F || !F[st]) return false; this.n++; this.stats[fam + '.' + st] = (this.stats[fam + '.' + st] || 0) + 1;
    if (!this.force && (!sfx.ok || uiPref('voice') <= 0) || this.live > max) return false;
    const c = sfx.ctx, out = this.out, t = c.currentTime + 0.004 + at, p = c.createStereoPanner ? c.createStereoPanner() : c.createGain(); if (p.pan) p.pan.value = clamp(pan, -0.8, 0.8); p.connect(out); if (F.wet) { const w = c.createGain(); w.gain.value = F.wet; p.connect(w); w.connect(this.wet); }
    const jit = frnd(0.95, 1.06); let end = 0;
    for (const [dt, d, curve, x] of F[st]) { const k = frnd(0.97, 1.03); this.syl(t + dt, d, curve, { ...F, ...x, pitch: pitch * jit * k, fk: (F.fk || 1) * Math.pow(pitch, 0.45), gain: gain * ((x && x.g) || 1) }, p); end = Math.max(end, dt + d); }
    setTimeout(() => p.disconnect(), (end + at + 2) * 1000); return true;
  },
};
const VOW = { a: [[780, 5, 1], [1250, 6, 0.7], [2700, 8, 0.3]], o: [[480, 5, 1], [880, 6, 0.6], [2500, 8, 0.15]], i: [[330, 5, 0.9], [2300, 7, 0.8], [3100, 8, 0.35]], e: [[560, 5, 1], [1850, 6, 0.7], [2600, 8, 0.3]], u: [[350, 5, 1], [760, 6, 0.4]] };
const clack = (n, gap, f0 = 2100, dn = 0.94) => Array.from({ length: n }, (_, i) => [i * gap * (1 + i * 0.08), 0.03, [1], { osc: [], nz: 1.6, form: [[f0 * Math.pow(dn, i), 9, 1], [f0 * 2.1 * Math.pow(dn, i), 10, 0.5]], at: 0.001, r: 0.02 }]);
const blup = (n, gap, f = 1) => Array.from({ length: n }, (_, i) => [i * gap, 0.09, [0.7 * f, 1.1 * f, 2.1 * f], { at: 0.008, r: 0.04 }]);
const VOX_FAM = {
  goblin: { f0: 300, form: [[950, 5, 1], [2350, 7, 0.8], [3500, 8, 0.35]], v: 0.51,   // 尖鼻音：嘎咿！
    a: [[0, 0.09, [1, 1.3]], [0.11, 0.2, [1.15, 1.75, 1.35], { glide: [0.9, 1.15] }]], s: [[0, 0.3, [1.1, 1.7, 1.5, 1.1]]], h: [[0, 0.13, [1.75, 1.15]]], d: [[0, 0.16, [1.8, 1.6]], [0.17, 0.4, [1.65, 1.3, 0.7], { vib: [60, 14] }]] },
  tau: { f0: 88, osc: [[1, 1], [0.5, 0.5]], growl: 27, gd: 0.4, form: [[330, 3, 1], [760, 4, 0.7], [1500, 6, 0.2]], v: 0.65, r: 0.14,   // 牛：哞——
    a: [[0, 0.62, [0.85, 1.2, 1.1, 0.9], { glide: [0.8, 1.2], at: 0.06 }]], s: [[0, 0.42, [1, 1.5, 1.25], { growl: 38, gd: 0.6 }]], h: [[0, 0.2, [1.35, 0.95]]], d: [[0, 0.95, [1.35, 1.1, 0.8, 0.5], { glide: [1.2, 0.7], gd: 0.6 }]] },
  cat: { f0: 520, form: [[1100, 4, 1], [2500, 6, 0.8]], v: 0.44,   // 猫：喵嗷 / 哈气
    a: [[0, 0.34, [0.8, 1.35, 1.15, 0.8], { glide: [0.6, 1.2] }]], s: [[0, 0.2, [1], { osc: [], nz: 1.1, form: [[4200, 2, 1], [6500, 3, 0.6]] }], [0.12, 0.22, [1.3, 1.9, 1.5], { growl: 44 }]], h: [[0, 0.13, [1.9, 1.35]]], d: [[0, 0.5, [1.7, 1.4, 0.95, 0.65], { glide: [1.2, 0.7] }]] },
  rat: { f0: 1250, osc: [[1, 1, 'triangle'], [2, 0.35, 'sine']], nz: 0.1, form: [[2400, 4, 1], [4200, 6, 0.6]], raw: 0.3, v: 0.3, at: 0.004, r: 0.03,   // 鼠：吱吱
    a: [[0, 0.07, [1, 1.35]], [0.1, 0.07, [1.1, 1.4]], [0.2, 0.1, [1.2, 1.5, 1.1]]], s: [[0, 0.24, [1, 1.7, 1.4], { growl: 60 }]], h: [[0, 0.1, [1.8, 1.3]]], d: [[0, 0.1, [1.7, 1.5]], [0.12, 0.34, [1.5, 1.1, 0.6], { vib: [70, 18] }]] },
  hound: { f0: 165, growl: 46, gd: 0.5, nz: 0.35, form: [[620, 3, 1], [1250, 4, 0.8]], v: 0.55,   // 狗：汪！汪！
    a: [[0, 0.1, [1.5, 0.95]], [0.17, 0.12, [1.6, 0.9]]], s: [[0, 0.38, [0.8, 1.05, 0.95], { growl: 33, gd: 0.75 }]], h: [[0, 0.16, [3.6, 2.7], { growl: 0, nz: 0.05, form: [[1100, 5, 1], [2300, 6, 0.5]] }]], d: [[0, 0.5, [3.8, 3.2, 2.1], { growl: 0, nz: 0.05, form: [[1100, 5, 1], [2300, 6, 0.5]], vib: [40, 9] }]] },
  tiger: { f0: 92, osc: [[1, 1], [1.02, 0.7]], growl: 31, gd: 0.7, nz: 0.55, form: [[480, 2.5, 1], [1100, 3, 0.8], [2300, 5, 0.3]], v: 0.36, r: 0.16,
    a: [[0, 0.55, [0.8, 1.35, 0.9], { at: 0.05, glide: [0.7, 1.15] }]], s: [[0, 0.4, [1.2, 1.7, 1.1], { glide: [0.8, 1.3] }]], h: [[0, 0.17, [1.9, 1.3]]], d: [[0, 0.7, [1.5, 1.1, 0.6], { glide: [1.2, 0.6] }]] },
  ape: { f0: 150, growl: 22, gd: 0.3, form: VOW.u, v: 0.63,   // 猿：呜、呜、吼
    a: [[0, 0.12, [0.9, 1.3]], [0.17, 0.12, [1, 1.45]], [0.34, 0.3, [1.1, 1.8, 1.3], { form: VOW.a }]], s: [[0, 0.4, [1.1, 1.9, 1.4], { form: VOW.a, growl: 36, gd: 0.6 }]], h: [[0, 0.16, [1.9, 1.3]]], d: [[0, 0.7, [1.8, 1.4, 0.7], { form: VOW.o }]] },
  zombie: { f0: 96, form: VOW.o, nz: 0.22, vib: [55, 5], growl: 19, gd: 0.35, v: 0.71, r: 0.2,   // 尸：呃啊——
    a: [[0, 0.8, [0.8, 1.05, 1, 0.75], { at: 0.12, glide: [0.8, 1.15] }]], s: [[0, 0.5, [0.95, 1.35, 1.1], { form: VOW.a }]], h: [[0, 0.22, [1.2, 0.85]]], d: [[0, 1, [1.2, 0.95, 0.7, 0.45], { glide: [1.1, 0.6] }]] },
  skel: { f0: 300, form: [[2000, 8, 1]], v: 0.48, wet: 0.35,   // 骷髅：骨头磕碰
    a: clack(4, 0.055), s: [...clack(3, 0.035, 2600), [0.11, 0.2, [0.55, 0.7], { form: VOW.u, nz: 0.8, v: 0.16 }]], h: clack(2, 0.04, 1800), d: clack(9, 0.05, 2400, 0.92) },
  ghost: { f0: 430, osc: [[1, 1, 'triangle'], [1.505, 0.3, 'sine']], nz: 0.12, form: [[700, 3, 1], [1500, 5, 0.6]], raw: 0.25, vib: [45, 6], v: 0.34, at: 0.1, wet: 1.1, r: 0.2,   // 鬼：呜——
    a: [[0, 0.75, [0.8, 1.2, 1.05, 0.7], { at: 0.2 }]], s: [[0, 0.5, [0.9, 1.7, 1.4], { at: 0.06 }]], h: [[0, 0.2, [1.6, 1.1], { at: 0.02 }]], d: [[0, 1.1, [1.5, 1.2, 0.8, 0.4], { at: 0.03 }]] },
  golem: { f0: 46, osc: [[1, 1], [1.49, 0.5]], growl: 17, gd: 0.8, nz: 1.1, form: [[180, 2, 1], [420, 3, 0.8], [1100, 5, 0.25]], v: 0.45, r: 0.15,   // 石头磨石头
    a: [[0, 0.5, [0.8, 1.1, 0.9], { at: 0.05 }]], s: [[0, 0.55, [0.8, 1.4, 1.6], { at: 0.04, growl: 24 }]], h: [[0, 0.14, [1.5, 1.1]]], d: [[0, 0.3, [1.2, 0.9]], [0.28, 0.7, [1, 0.6, 0.4], { growl: 11 }]] },
  robot: { f0: 440, osc: [[1, 1, 'square'], [1.26, 0.35, 'square']], form: [[1200, 2, 1], [3000, 3, 0.5]], raw: 0.2, growl: 90, gd: 0.3, v: 0.23, at: 0.003, r: 0.02,   // 机器：哔哔
    a: [[0, 0.08, [1, 1]], [0.1, 0.08, [1.5, 1.5]], [0.2, 0.12, [1.26, 1.26]]], s: [[0, 0.34, [0.7, 2.1], { growl: 60 }]], h: [[0, 0.1, [1.7, 0.9]]], d: [[0, 0.65, [1.6, 1.1, 0.3], { growl: 34, gd: 0.7, nz: 0.2 }]] },
  mech: { f0: 58, osc: [[1, 1], [2.01, 0.5, 'square']], growl: 24, gd: 0.5, nz: 0.35, form: [[260, 2, 1], [900, 3, 0.5], [2600, 4, 0.2]], v: 0.42,   // 引擎 / 大机械
    a: [[0, 0.5, [0.7, 1.4, 1.2], { at: 0.04 }]], s: [[0, 0.5, [1, 2.2], { growl: 40 }]], h: [[0, 0.12, [1], { osc: [[7.3, 0.6, 'square'], [11.1, 0.4, 'square']], nz: 0.6, form: [[1500, 5, 1], [3400, 6, 0.7]] }]], d: [[0, 0.9, [1.6, 1.1, 0.5, 0.3], { growl: 14, gd: 0.8 }]] },
  spider: { f0: 2100, osc: [[1, 0.25, 'square']], nz: 1, form: [[3900, 5, 1], [6200, 6, 0.5]], v: 0.37, at: 0.002, r: 0.012,   // 蛛：窸窸窣窣
    a: Array.from({ length: 7 }, (_, i) => [i * 0.031, 0.018, [1 + (i % 3) * 0.12]]), s: [...Array.from({ length: 5 }, (_, i) => [i * 0.024, 0.016, [1.2]]), [0.12, 0.2, [1.1, 1.5, 0.9], { nz: 0.6, growl: 70 }]], h: [[0, 0.08, [1.8, 1.2]]], d: [[0, 0.1, [1.7, 1.3]], ...Array.from({ length: 6 }, (_, i) => [0.12 + i * 0.055, 0.02, [1 - i * 0.08]])] },
  worm: { f0: 120, osc: [[1, 0.7, 'triangle']], nz: 0.9, growl: 30, gd: 0.6, form: [[420, 3, 1], [1300, 5, 0.6]], v: 0.79,   // 虫 / 肉块：湿的
    a: [[0, 0.28, [0.8, 1.6, 1], { glide: [0.6, 1.6] }]], s: [[0, 0.36, [1, 2.2, 1.4], { glide: [0.5, 2] }]], h: [[0, 0.12, [1.8, 1], { glide: [1.7, 0.7] }]], d: [[0, 0.5, [1.6, 0.9, 0.5], { glide: [1.8, 0.4], growl: 18 }]] },
  slime: { f0: 190, osc: [[1, 1, 'sine'], [2, 0.2, 'sine']], nz: 0.06, form: [[500, 1.5, 1], [1400, 3, 0.4]], raw: 0.5, v: 0.42, a: blup(2, 0.11), s: blup(3, 0.08, 1.2), h: blup(1, 0.1, 1.5), d: [[0, 0.1, [1.6, 2.4]], [0.1, 0.34, [1.9, 0.9, 0.4]]] },
  squid: { f0: 130, osc: [[1, 1, 'sine'], [1.5, 0.3, 'triangle']], nz: 0.25, form: [[420, 2.5, 1], [1100, 4, 0.6]], raw: 0.35, v: 0.54, wet: 0.4, a: [...blup(3, 0.09), [0.28, 0.3, [1.6, 1.1], { growl: 26 }]], s: [[0, 0.4, [0.9, 2, 1.3], { growl: 32, nz: 0.5 }]], h: blup(1, 0.1, 1.7), d: [...blup(2, 0.1, 1.6), [0.2, 0.6, [1.7, 1, 0.4], { growl: 22 }]] },
  plant: { f0: 64, growl: 12, gd: 0.9, nz: 0.3, form: [[540, 7, 1], [1150, 8, 0.8], [2100, 9, 0.3]], v: 0.76,   // 木头吱呀
    a: [[0, 0.6, [0.9, 1.5, 1.2], { glide: [0.8, 1.3] }]], s: [[0, 0.5, [1.1, 2, 1.4], { growl: 17, glide: [0.7, 1.4] }]], h: [[0, 0.12, [2, 1.3], { growl: 30 }]], d: [[0, 1, [1.6, 1.1, 0.6], { glide: [1.3, 0.6] }], [0.75, 0.12, [1], { osc: [], nz: 1.6, form: [[900, 2, 1]] }]] },
  bird: { f0: 900, growl: 62, gd: 0.5, nz: 0.2, form: [[1900, 4, 1], [3300, 5, 0.7]], v: 0.43,   // 飞的：唳——
    a: [[0, 0.4, [0.9, 1.45, 1.25, 0.8]]], s: [[0, 0.3, [1.1, 1.8, 1.6]]], h: [[0, 0.12, [1.9, 1.3]]], d: [[0, 0.6, [1.7, 1.35, 0.6]]] },
  dragon: { f0: 62, osc: [[1, 1], [1.03, 0.8], [0.5, 0.5]], growl: 25, gd: 0.65, nz: 0.7, form: [[300, 2, 1], [720, 2.5, 0.9], [1600, 4, 0.35]], v: 0.27, r: 0.3, wet: 0.5,   // 龙吼
    a: [[0, 1.05, [0.8, 1.5, 1.35, 0.8], { at: 0.1, glide: [0.7, 1.2] }]], s: [[0, 0.7, [1, 1.9, 1.5], { at: 0.05, glide: [0.7, 1.4] }]], h: [[0, 0.22, [1.8, 1.2]]], d: [[0, 1.5, [1.7, 1.4, 0.9, 0.4], { glide: [1.3, 0.5] }]] },
  man: { f0: 128, form: VOW.a, nz: 0.08, v: 0.7,   // 男：哈！
    a: [[0, 0.1, [1.1, 1.2], { form: VOW.e }], [0.13, 0.2, [1.25, 1]]], s: [[0, 0.32, [1.05, 1.5, 1.2], { glide: [0.8, 1.1], growl: 34, gd: 0.25 }]], h: [[0, 0.14, [1.3, 0.95], { form: VOW.u }]], d: [[0, 0.6, [1.5, 1.3, 1, 0.65], { glide: [1.1, 0.7] }]] },
  woman: { f0: 236, form: [[900, 5, 1], [1500, 6, 0.7], [3000, 8, 0.35]], nz: 0.07, v: 0.55,
    a: [[0, 0.09, [1.05, 1.15]], [0.12, 0.18, [1.2, 1]]], s: [[0, 0.3, [1.05, 1.5, 1.25], { glide: [0.85, 1.1] }]], h: [[0, 0.13, [1.45, 1.05]]], d: [[0, 0.6, [1.6, 1.4, 1.05, 0.75], { vib: [35, 7] }]] },
  knight: { f0: 100, form: [[420, 4, 1], [820, 5, 0.7], [1700, 9, 0.5]], nz: 0.1, v: 0.77, wet: 0.2,   // 头盔里的男声 + 盔甲响
    a: [[0, 0.06, [1], { osc: [[19, 0.5, 'square'], [27.3, 0.4, 'square']], form: [[2400, 6, 1], [4100, 7, 0.6]], v: 0.12 }], [0.05, 0.28, [1.1, 1.2, 0.9]]], s: [[0, 0.4, [1, 1.45, 1.15], { growl: 30, gd: 0.35 }]], h: [[0, 0.07, [1], { osc: [[21, 0.5, 'square'], [29.7, 0.4, 'square']], form: [[2700, 6, 1], [4600, 7, 0.6]], v: 0.14 }], [0.02, 0.14, [1.3, 0.95]]], d: [[0, 0.6, [1.35, 1.05, 0.6]], ...[0.45, 0.56, 0.7].map(t => [t, 0.07, [1], { osc: [[17 + t * 9, 0.5, 'square'], [26, 0.4, 'square']], form: [[2100, 6, 1], [3900, 7, 0.6]], v: 0.12 }])] },
  cult: { f0: 112, osc: [[1, 1], [1.5, 0.35]], form: VOW.o, nz: 0.1, vib: [20, 5], v: 0.66, wet: 0.7,   // 教徒：低声吟唱
    a: [[0, 0.22, [1, 1], { form: VOW.o }], [0.24, 0.34, [1.12, 1.12, 1], { form: VOW.u }]], s: [[0, 0.18, [1.1, 1.1], { form: VOW.a }], [0.19, 0.4, [1.33, 1.5, 1.4], { form: VOW.a }]], h: [[0, 0.15, [1.4, 1], { form: VOW.u }]], d: [[0, 0.8, [1.45, 1.2, 0.9, 0.6], { form: VOW.a }]] },
  child: { f0: 360, form: [[980, 5, 1], [2300, 7, 0.7], [3600, 8, 0.3]], v: 0.57,   // 小孩 / 小鬼：嘻嘻嘻
    a: [0, 0.11, 0.22].map((t, i) => [t, 0.08, [1.2 + i * 0.12, 1 + i * 0.12]]), s: [[0, 0.28, [1.1, 1.6, 1.8], { glide: [0.9, 1.2] }]], h: [[0, 0.12, [1.8, 1.4]]], d: [[0, 0.55, [1.8, 1.5, 1.6, 1], { vib: [70, 8] }]] },
  toy: { f0: 660, osc: [[1, 1, 'square']], form: [[1500, 3, 1], [3400, 5, 0.5]], v: 0.34, at: 0.003, r: 0.02,   // 玩具：发条 + 哨子
    a: [...clack(5, 0.04, 3200, 1), [0.22, 0.13, [1, 1.33]]], s: [[0, 0.09, [1, 1]], [0.1, 0.2, [1.5, 1.5, 1.6]]], h: [[0, 0.09, [1.6, 1.1]]], d: [[0, 0.5, [1.5, 1.2, 0.6, 0.3], { growl: 16, gd: 0.8 }], ...clack(5, 0.07, 2800, 0.9).map(x => [x[0] + 0.1, x[1], x[2], x[3]])] },
  demon: { f0: 78, osc: [[1, 1], [1.06, 0.8], [2.01, 0.3]], growl: 37, gd: 0.5, nz: 0.2, form: [[400, 3, 1], [950, 4, 0.8], [2400, 6, 0.3]], v: 0.46, wet: 0.6,   // 恶魔：两副嗓子叠在一起
    a: [[0, 0.6, [0.9, 1.15, 0.85], { at: 0.06, glide: [1.2, 0.8] }]], s: [[0, 0.5, [1, 1.7, 1.35], { glide: [0.8, 1.3] }]], h: [[0, 0.17, [1.6, 1.1]]], d: [[0, 1, [1.5, 1.1, 0.7, 0.45], { glide: [1.2, 0.6] }]] },
  eye: { f0: 310, osc: [[1, 1, 'sine'], [1.41, 0.5, 'sine']], form: [[600, 1.5, 1]], raw: 0.5, vib: [160, 13], v: 0.17, wet: 0.8,   // 眼魔：颤颤悠悠
    a: [[0, 0.5, [0.8, 1.4, 1.1], { at: 0.05 }]], s: [[0, 0.45, [1, 2.2], { vib: [220, 21] }]], h: [[0, 0.14, [2, 1.3]]], d: [[0, 0.8, [2, 1.2, 0.5], { vib: [260, 9] }]] },
  giant: { f0: 62, form: [[430, 4, 1], [820, 5, 0.7], [2000, 7, 0.2]], osc: [[1, 1], [0.5, 0.4]], nz: 0.18, growl: 21, gd: 0.4, v: 0.87, r: 0.2, wet: 0.3,   // 巨人：闷雷一样的男声
    a: [[0, 0.6, [0.9, 1.3, 1], { at: 0.05 }]], s: [[0, 0.6, [1, 1.7, 1.3], { glide: [0.8, 1.2] }]], h: [[0, 0.2, [1.5, 1]]], d: [[0, 1.1, [1.5, 1.2, 0.8, 0.5], { glide: [1.2, 0.6] }]] },
};

/* ---- 环境声 ---- */
const AMB_SND = {
  bird(t, d) { const f = frnd(2200, 3600); for (let i = 0; i < 2 + Math.random() * 2; i++) vox.syl(t + i * 0.1, 0.06, [1, 1.35], { f0: f, osc: [[1, 1, 'sine']], form: [[f * 1.1, 1, 1]], raw: 0.4, v: 0.07, at: 0.006 }, d); },
  owl(t, d) { for (const [a, b] of [[0, 0.22], [0.34, 0.5]]) vox.syl(t + a, b, [1, 1.08, 0.94], { f0: 390, osc: [[1, 1, 'sine']], form: [[420, 2, 1]], raw: 0.4, v: 0.1, at: 0.05, r: 0.12 }, d); },
  cricket(t, d) { for (let i = 0; i < 6; i++) vox.syl(t + i * 0.055, 0.03, [1], { f0: 4300, osc: [[1, 1, 'sine']], form: [[4300, 4, 1]], raw: 0.3, v: 0.03, at: 0.004, r: 0.015 }, d); },
  frog(t, d) { for (let i = 0; i < 3; i++) vox.syl(t + i * 0.2, 0.13, [1, 1.2], { f0: 120, growl: 38, gd: 0.9, form: [[600, 4, 1], [1400, 6, 0.5]], v: 0.1 }, d); },
  crow(t, d) { for (let i = 0; i < 2; i++) vox.syl(t + i * 0.34, 0.22, [1.1, 1, 0.85], { f0: 480, growl: 70, gd: 0.6, form: [[1300, 4, 1], [2300, 5, 0.7]], v: 0.09 }, d); },
  wind(t, d) { vox.syl(t, 2.6, [1], { osc: [], nz: 1.2, form: [[420, 2.2, 1], [880, 4, 0.5]], glide: [0.7, 1.5], v: 0.13, at: 1.1, r: 1.3 }, d); },
  snowwind(t, d) { vox.syl(t, 3, [1], { osc: [], nz: 1.2, form: [[760, 5, 1], [1500, 8, 0.6]], glide: [0.75, 1.35], v: 0.12, at: 1.2, r: 1.5 }, d); },
  leaves(t, d) { for (let i = 0; i < 5; i++) vox.syl(t + i * 0.07, 0.09, [1], { osc: [], nz: 1, form: [[3800, 1.5, 1]], v: 0.045, at: 0.02, r: 0.05 }, d); },
  thunder(t, d) { vox.syl(t, 2.2, [1], { osc: [], nz: 2.2, growl: 9, gd: 0.7, form: [[110, 1.2, 1], [260, 2, 0.7]], glide: [1.6, 0.6], v: 0.3, at: 0.05, r: 1.7 }, d); },
  drip(t, d) { const f = frnd(900, 1500); vox.syl(t, 0.07, [1, 1.9], { f0: f, osc: [[1, 1, 'sine']], form: [[f * 1.4, 1, 1]], raw: 0.5, v: 0.11, at: 0.002, r: 0.05 }, d); },
  crackle(t, d) { for (let i = 0, a = 0; i < 6; i++, a += frnd(0.03, 0.13)) vox.syl(t + a, 0.015, [1], { osc: [], nz: 2, form: [[frnd(1500, 4200), 3, 1]], v: 0.12, at: 0.001, r: 0.01 }, d); },
  lava(t, d) { for (let i = 0; i < 2; i++) vox.syl(t + i * frnd(0.16, 0.3), 0.16, [0.6, 1.9], { f0: 85, osc: [[1, 1, 'sine']], nz: 0.2, form: [[260, 1.5, 1]], raw: 0.6, v: 0.2, at: 0.02, r: 0.08 }, d); },
  rumble(t, d) { vox.syl(t, 1.8, [1, 0.8], { f0: 38, osc: [[1, 1, 'triangle']], nz: 1.4, growl: 7, gd: 0.5, form: [[90, 1.2, 1], [180, 2, 0.5]], v: 0.28, at: 0.5, r: 1 }, d); },
  chain(t, d) { for (let i = 0; i < 4; i++) vox.syl(t + i * frnd(0.05, 0.09), 0.05, [1], { f0: frnd(1700, 2600), osc: [[1, 0.6, 'square'], [1.47, 0.4, 'square']], form: [[3400, 5, 1]], v: 0.05, at: 0.001, r: 0.04 }, d); },
  bell(t, d) { for (const [k, a, l] of [[1, 1, 2.6], [2.76, 0.35, 1.3], [5.4, 0.15, 0.6]]) vox.syl(t, l, [1], { f0: 294 * k, osc: [[1, 1, 'sine']], form: [[294 * k, 1, 1]], raw: 0.3, v: 0.09 * a, at: 0.004, r: l * 0.9 }, d); },
  mbox(t, d) { [0, 4, 2, 5, 3].forEach((x, i) => vox.syl(t + i * 0.23, 0.5, [1], { f0: 880 * Math.pow(2, [0, 3, 7, 10, 12, 8][x] / 12), osc: [[1, 1, 'sine']], form: [[1500, 0.8, 1]], raw: 0.4, v: 0.05, at: 0.002, r: 0.45 }, d)); },
  chant(t, d) { for (const [i, k] of [[0, 1], [1, 1.12], [2, 1]]) vox.syl(t + i * 0.5, 0.55, [k, k], { f0: 110, osc: [[1, 1], [1.5, 0.4]], form: VOW.o, vib: [18, 5], v: 0.07, at: 0.12, r: 0.2 }, d); },
  wave(t, d) { vox.syl(t, 3.2, [1], { osc: [], nz: 1, form: [[520, 0.8, 1], [1400, 1, 0.4]], glide: [0.7, 1.2], v: 0.1, at: 1.4, r: 1.7 }, d); },
  heart(t, d) { for (const [a, g] of [[0, 1], [0.24, 0.7]]) vox.syl(t + a, 0.2, [1, 0.55], { f0: 66, osc: [[1, 1, 'sine']], form: [[90, 1, 1]], raw: 0.8, v: 0.26 * g, at: 0.01, r: 0.14 }, d); },
  gurgle(t, d) { for (let i = 0; i < 4; i++) vox.syl(t + i * 0.1, 0.12, [0.8, 1.7], { f0: frnd(90, 150), osc: [[1, 1, 'sine']], nz: 0.4, form: [[380, 2, 1]], raw: 0.4, v: 0.12, at: 0.02, r: 0.06 }, d); },
  icecrack(t, d) { for (let i = 0; i < 4; i++) vox.syl(t + i * frnd(0.03, 0.11), 0.04, [1.4, 0.7], { f0: 2600, osc: [[1, 0.5, 'triangle']], nz: 0.9, form: [[3100, 4, 1], [5200, 5, 0.6]], v: 0.09, at: 0.001, r: 0.03 }, d); },
  rat(t, d) { for (let i = 0; i < 3; i++) vox.syl(t + i * 0.09, 0.05, [1.2, 1], { f0: 2900, osc: [[1, 1, 'triangle']], form: [[3200, 3, 1]], raw: 0.2, v: 0.05, at: 0.004, r: 0.02 }, d); },
  cannon(t, d) { vox.syl(t, 1.1, [1, 0.5], { f0: 52, osc: [[1, 1, 'sine']], nz: 1.8, form: [[140, 1, 1], [320, 2, 0.5]], v: 0.26, at: 0.008, r: 0.95 }, d); },
  siren(t, d) { vox.syl(t, 2, [1, 1.35, 1, 1.35, 1], { f0: 430, osc: [[1, 1, 'triangle']], form: [[520, 2, 1]], v: 0.06, at: 0.3, r: 0.6 }, d); },
  rail(t, d) { for (const a of [0, 0.12, 0.55, 0.67]) vox.syl(t + a, 0.05, [1], { osc: [], nz: 1.6, form: [[950, 2.4, 1], [2100, 4, 0.4]], v: 0.13, at: 0.002, r: 0.04 }, d); },
  horn(t, d) { vox.syl(t, 1.1, [1, 1.01], { f0: 233, osc: [[1, 0.6], [1.26, 0.5], [1.5, 0.5]], form: [[700, 1.5, 1]], v: 0.07, at: 0.06, r: 0.3 }, d); },
  steam(t, d) { vox.syl(t, 0.9, [1], { osc: [], nz: 1.2, form: [[4600, 0.9, 1]], glide: [1.2, 0.7], v: 0.08, at: 0.03, r: 0.7 }, d); },
  clang(t, d) { vox.syl(t, 0.9, [1], { f0: 310, osc: [[1, 0.6, 'square'], [1.48, 0.5, 'square'], [2.77, 0.3, 'square']], form: [[900, 2, 1], [2200, 3, 0.6]], v: 0.07, at: 0.002, r: 0.85 }, d); },
  buzz(t, d) { vox.syl(t, 0.42, [1], { f0: 100, osc: [[1, 1, 'sawtooth']], growl: 50, gd: 0.8, nz: 0.4, form: [[2300, 2, 1], [4200, 3, 0.8]], v: 0.08, at: 0.004, r: 0.05 }, d); },
  beep(t, d) { for (const a of [0, 0.16]) vox.syl(t + a, 0.07, [1], { f0: 1320, osc: [[1, 1, 'sine']], form: [[1320, 1, 1]], raw: 0.3, v: 0.045, at: 0.003, r: 0.02 }, d); },
  whisper(t, d) { for (let i = 0; i < 5; i++) vox.syl(t + i * 0.14, 0.12, [1], { osc: [], nz: 1.2, form: i % 2 ? VOW.i : VOW.a, v: 0.07, at: 0.03, r: 0.05 }, d); },
  tock(t, d) { for (const [a, f] of [[0, 1900], [0.5, 1500], [1, 1900], [1.5, 1500]]) vox.syl(t + a, 0.03, [1], { osc: [], nz: 2, form: [[f, 9, 1]], v: 0.16, at: 0.001, r: 0.02 }, d); },
  swell(t, d) { vox.syl(t, 2.2, [0.7, 1.6], { f0: 220, osc: [[1, 0.5], [1.06, 0.5]], nz: 0.3, form: [[700, 3, 1], [1700, 5, 0.5]], v: 0.07, at: 1.9, r: 0.12 }, d); },
  servo(t, d) { vox.syl(t, 0.4, [0.8, 1.4, 1.2], { f0: 260, osc: [[1, 1, 'square']], growl: 48, gd: 0.4, form: [[1600, 3, 1]], v: 0.045, at: 0.02, r: 0.05 }, d); },
};
// 场景主题 → 会响哪几种；every = 平均隔几秒
const AMB_OF = {
  forest: ['bird', 'leaves', 'bird'], forestDark: ['owl', 'cricket', 'leaves'], frozenWoods: ['snowwind', 'icecrack', 'owl'], ruins: ['thunder', 'wind', 'crow'], ruinsPoison: ['gurgle', 'frog', 'thunder'], ruinsDark: ['thunder', 'crow', 'whisper'], camp: ['crackle', 'crow', 'crackle'], campFire: ['crackle', 'crackle', 'rumble'],
  skyTower: ['wind', 'chain', 'bell'], skyHall: ['mbox', 'chain', 'whisper'], skyDark: ['whisper', 'wind', 'chain'], skyPalace: ['bell', 'wind'],
  bhTemple: ['chant', 'wave', 'wind'], bhJungle: ['bird', 'frog', 'leaves'], bhPurgatory: ['lava', 'chant', 'crackle'], bhDay: ['wind', 'wave', 'bird'], bhSpine: ['heart', 'gurgle', 'rumble'], bhForbidden: ['chant', 'heart', 'bell'],
  deCave: ['drip', 'drip', 'rat'], deTomb: ['drip', 'wind', 'whisper'], deLava: ['lava', 'rumble', 'crackle'], deGate: ['wind', 'chain', 'crow'], deNeipera: ['whisper', 'gurgle', 'bell'],
  snCave: ['drip', 'icecrack', 'mbox'], snRidge: ['snowwind', 'snowwind', 'icecrack'], snRuins: ['snowwind', 'crow', 'icecrack'], snPalace: ['icecrack', 'bell', 'snowwind'], snNest: ['icecrack', 'rumble', 'snowwind'], snDojoBoss: ['snowwind', 'crackle'], snLikBoss: ['snowwind', 'rumble'],
  nmTown: ['crow', 'rat', 'wind'], nmHamelin: ['rat', 'rat', 'whisper'], nmTownHall: ['rat', 'chain'], nmPiperStage: ['rat', 'whisper'], gtOut: ['cannon', 'siren', 'wind'], gtGate: ['cannon', 'siren', 'clang'], gtOutBoss: ['cannon', 'crackle'], gtGateBoss: ['cannon', 'siren'], gtSouthBoss: ['cannon', 'clang'],
  bmLab: ['beep', 'servo', 'buzz'], wcCave: ['drip', 'whisper', 'gurgle'], trPort: ['wave', 'horn'], trDeck: ['rail', 'wave', 'horn'], trCar: ['rail', 'rail', 'steam'], trHeis: ['horn', 'steam', 'bell'], trArden: ['cannon', 'rail', 'siren'],
  tgFire: ['crackle', 'tock', 'lava'], tgPlague: ['gurgle', 'crow', 'tock'], tgDesert: ['wind', 'tock', 'wind'], tgHoly: ['cannon', 'bell', 'tock'], tgRift: ['tock', 'swell', 'whisper'],
  siroLaw: ['bell', 'chain', 'swell'], siroWit: ['mbox', 'whisper', 'swell'], siroPain: ['chain', 'whisper', 'heart'], siroCoffin: ['swell', 'heart', 'whisper'], siroRaidMirror: ['mbox', 'swell'], siroRaidCoffin: ['swell', 'whisper'], siroRaidGate: ['chain', 'bell'],
  raidAnFog: ['clang', 'wave', 'horn'], raidAnVolcano: ['lava', 'rumble', 'crackle'], raidAnHeart: ['heart', 'gurgle', 'heart'], anRaidHull: ['clang', 'wave'], anRaidMagma: ['lava', 'rumble'], anRaidFlesh: ['heart', 'gurgle'],
  pwKore: ['steam', 'clang', 'steam'], pwFurtz: ['servo', 'clang', 'crackle'], pwTrombe: ['buzz', 'buzz', 'servo'], pwGrandine: ['whisper', 'swell', 'buzz'],
  ozmaRuin: ['wind', 'rumble', 'whisper'], ozmaDespair: ['whisper', 'bell', 'swell'], ozmaTerror: ['rumble', 'heart', 'chain'], ozmaElerinon: ['bell', 'chant', 'swell'],
};
const amb = {
  t: 3, last: null, n: 0,
  tick(dt, theme) {
    if ((this.t -= dt) > 0) return; this.t = frnd(3.2, 7.5);
    const L = AMB_OF[theme] || (theme && theme.startsWith('abyss') ? ['whisper', 'heart', 'swell'] : null); if (!L) return;
    let k = L[Math.floor(Math.random() * L.length)]; if (k === this.last) k = L[(L.indexOf(k) + 1) % L.length]; this.last = k; this.n++; this.play(k, frnd(-0.8, 0.8));
  },
  play(k, pan = 0) { if (!vox.force && (!sfx.ok || uiPref('voice') <= 0) || vox.live > 20) return; const c = sfx.ctx, p = c.createStereoPanner ? c.createStereoPanner() : c.createGain(), w = c.createGain(); if (p.pan) p.pan.value = pan; p.connect(vox.out); w.gain.value = 0.6; p.connect(w); w.connect(vox.wet); AMB_SND[k](c.currentTime + 0.01, p); setTimeout(() => { p.disconnect(); w.disconnect(); }, 5000); },
};
