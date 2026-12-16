/* =====================================================================
   08b. 更多乐器和打击乐（接着 engine/music.js）：给每张图的曲子用（content/music_maps.js）
   签名和 music.js 的 MI 一样：单音 (t, midi, 音量, 时长)；和弦 (t, [midi…], 音量, 时长)
   ===================================================================== */
Object.assign(MI, {
  marimba: (t, m, v) => { music.osc('sine', mtof(m), t, 0.42, v * 1.15, { a: 0.002 }); music.osc('sine', mtof(m) * 3.93, t, 0.09, v * 0.4, { a: 0.001 }); },
  mbox: (t, m, v) => { music.osc('sine', mtof(m + 12), t, 1.1, v * 0.8, { a: 0.002 }); music.osc('sine', mtof(m + 12) * 3.01, t, 0.35, v * 0.22, { a: 0.001 }); music.osc('triangle', mtof(m), t, 0.5, v * 0.22, { a: 0.002 }); },
  celesta: (t, m, v) => { music.osc('sine', mtof(m + 12), t, 1.5, v * 0.62, { a: 0.003 }); music.osc('triangle', mtof(m), t, 0.9, v * 0.5, { a: 0.003 }); },
  koto: (t, m, v, d) => { const o = music.osc('sawtooth', mtof(m), t, Math.max(0.5, d * 1.4), v, { a: 0.002, lp: 4200, lpEnd: 480, q: 1.5 }); o.frequency.setValueAtTime(mtof(m) * 1.018, t); o.frequency.exponentialRampToValueAtTime(mtof(m), t + 0.05); },
  clav: (t, m, v, d) => { music.osc('sawtooth', mtof(m), t, Math.max(0.28, d), v * 0.75, { a: 0.002, lp: 5200, lpEnd: 900, q: 1 }); music.osc('square', mtof(m + 12), t, 0.16, v * 0.16, { a: 0.001, lp: 5200 }); },
  organ: (t, m, v, d) => { for (const [k, a] of [[1, 0.6], [2, 0.42], [3, 0.2], [4, 0.16]]) music.osc('sine', mtof(m) * k, t, d, v * a, { a: 0.02, curve: 'lin' }); },
  organs: (t, ms, v, d) => { for (const m of ms) { music.osc('sine', mtof(m), t, d, v, { a: 0.05, curve: 'lin' }); music.osc('triangle', mtof(m + 12), t, d, v * 0.5, { a: 0.05, curve: 'lin' }); } },
  reed: (t, m, v, d) => { const o = music.osc('square', mtof(m), t, d, v * 0.8, { a: 0.03, curve: 'lin', lp: 1500, q: 2.5 }); music.vib(o, t, d, 12, 5, 0.12); },                // 双簧管 / 唢呐一类
  strings1: (t, m, v, d) => { for (const dt of [-5, 6]) { const o = music.osc('sawtooth', mtof(m), t, d, v * 0.6, { a: 0.05, curve: 'lin', lp: 3000, detune: dt }); music.vib(o, t, d, 13, 5.6, 0.14); } },   // 独奏提琴
  oboe: (t, m, v, d) => { const o = music.osc('sawtooth', mtof(m), t, d, v * 0.7, { a: 0.04, curve: 'lin', lp: 1900, q: 4 }); music.vib(o, t, d, 8, 5.2, 0.2); },
  accord: (t, m, v, d) => { for (const dt of [-11, 11]) { const o = music.osc('square', mtof(m), t, d, v * 0.42, { a: 0.03, curve: 'lin', lp: 2600, detune: dt }); music.vib(o, t, d, 5, 6.5, 0.02); } },
  accords: (t, ms, v, d) => { for (const m of ms) for (const dt of [-9, 9]) music.osc('square', mtof(m), t, d, v * 0.5, { a: 0.03, curve: 'lin', lp: 1700, detune: dt }); },
  harmon: (t, m, v, d) => { const o = music.osc('sawtooth', mtof(m), t, d, v * 0.75, { a: 0.025, curve: 'lin', lp: 3000, q: 3 }); o.frequency.setValueAtTime(mtof(m) * 0.965, t); o.frequency.linearRampToValueAtTime(mtof(m), t + 0.09); music.vib(o, t, d, 16, 6.2, 0.1); },   // 口琴：从下面滑上来
  whistle: (t, m, v, d) => { const o = music.osc('sine', mtof(m), t, d, v, { a: 0.03, curve: 'lin' }); music.vib(o, t, d, 14, 5.8, 0.1); music.noiseHit(t, 'bandpass', mtof(m), Math.min(0.1, d), v * 0.25, 6); },
  sq: (t, m, v, d) => { music.osc('square', mtof(m), t, d, v * 0.62, { a: 0.004, curve: 'lin', lp: 5200 }); },
  fm: (t, m, v, d) => { const c = sfx.ctx, f = mtof(m), o = music.osc('sine', f, t, Math.max(0.3, d), v, { a: 0.003 }), l = c.createOscillator(), g = c.createGain(); l.frequency.value = f * 1.41; g.gain.setValueAtTime(f * 2.6, t); g.gain.exponentialRampToValueAtTime(f * 0.1, t + Math.max(0.25, d)); l.connect(g); g.connect(o.frequency); l.start(t); l.stop(t + Math.max(0.3, d) + 0.2); l.onended = () => { l.disconnect(); g.disconnect(); }; },   // 金属 / 电气
  tuba: (t, m, v, d) => { music.osc('sawtooth', mtof(m), t, Math.max(0.18, d * 0.8), v, { a: 0.02, lp: 520, lpEnd: 220, q: 2 }); music.osc('sine', mtof(m), t, Math.max(0.2, d * 0.8), v * 0.8, { a: 0.015 }); },
  choir: (t, ms, v, d) => MI.vox(t, ms, v, d, 620, 1080),
  choiro: (t, ms, v, d) => MI.vox(t, ms, v, d, 380, 760),
  // 人声合唱垫：锯齿波过两个共振峰（啊 620/1080，呜 380/760）
  vox(t, ms, v, d, f1, f2) {
    const c = sfx.ctx, g = c.createGain(), a = c.createBiquadFilter(), b = c.createBiquadFilter(), at = Math.min(0.45, d * 0.3);
    a.type = b.type = 'bandpass'; a.frequency.value = f1; a.Q.value = 3.5; b.frequency.value = f2; b.Q.value = 5; a.connect(g); b.connect(g); g.connect(music.out);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v * 5, t + at); g.gain.setValueAtTime(v * 5, t + Math.max(at, d - 0.1)); g.gain.linearRampToValueAtTime(0.0001, t + d + 0.15);
    let last; for (const m of ms) for (const dt of [-10, 9]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = dt; music.vib(o, t, d, 9, 4.8, 0.2); o.connect(a); o.connect(b); o.start(t); o.stop(t + d + 0.2); last = o; o.onended = () => o.disconnect(); }
    const pv = last.onended; last.onended = () => { pv(); a.disconnect(); b.disconnect(); g.disconnect(); };
  },
  vsolo: (t, m, v, d) => MI.vox(t, [m], v * 0.55, d, 720, 1150),
});
// 打击乐：partDrums 的图样里直接写键名，例如 { ta: 'x...l...', ck: 'x.......' }
Object.assign(DRUMX, {
  ta: (t, v, ch) => { const f = ch === 'h' ? 120 : ch === 'l' ? 58 : 78, o = music.osc('sine', f * 1.6, t, 0.5, 0.5 * v, { a: 0.002 }); o.frequency.exponentialRampToValueAtTime(f * 0.7, t + 0.22); music.noiseHit(t, 'lowpass', 700, 0.07, 0.2 * v); },   // 太鼓
  cl: (t, v, ch) => { const f = ch === 'h' ? 880 : 610; for (const k of [1, 1.483, 2.77]) music.osc('square', f * k, t, 0.16, 0.028 * v, { a: 0.001, lp: 6000 }); music.noiseHit(t, 'bandpass', 3400, 0.06, 0.07 * v, 2); },   // 打铁
  ck: (t, v, ch) => music.noiseHit(t, 'bandpass', ch === 'o' ? 2100 : 3100, 0.018, 0.16 * v, 5),                                             // 钟表滴答
  wb: (t, v, ch) => { music.osc('sine', ch === 'h' ? 1180 : 820, t, 0.06, 0.12 * v, { a: 0.001 }); },                                        // 木鱼
  bo: (t, v, ch) => { music.noiseHit(t, 'bandpass', ch === 'h' ? 2500 : 1700, 0.03, 0.22 * v, 9); music.osc('triangle', ch === 'h' ? 1500 : 1020, t, 0.03, 0.05 * v, { a: 0.001 }); },   // 骨头相碰
  sl: (t, v) => { music.noiseHit(t, 'highpass', 8200, 0.06, 0.045 * v, 3); music.osc('sine', 5200, t, 0.05, 0.012 * v, { a: 0.001 }); },        // 雪橇铃
  st: (t, v) => music.noiseHit(t, 'highpass', 3600, 0.3, 0.06 * v, 0.6),                                                                      // 蒸汽
  hb: (t, v, ch) => { const o = music.osc('sine', ch === 'g' ? 62 : 74, t, 0.2, (ch === 'g' ? 0.34 : 0.5) * v, { a: 0.006 }); o.frequency.exponentialRampToValueAtTime(34, t + 0.16); },   // 心跳
  rl: (t, v, ch) => { music.noiseHit(t, 'bandpass', ch === 'h' ? 1500 : 950, 0.05, 0.2 * v, 2.2); music.osc('triangle', 180, t, 0.05, 0.08 * v, { a: 0.001 }); },   // 车轮压过轨缝
  gg: (t, v) => { for (const [k, a] of [[1, 1], [1.52, 0.6], [2.31, 0.35], [3.17, 0.2]]) music.osc('sine', 98 * k, t, 2.6 / k, 0.1 * v * a, { a: 0.01 }); },   // 锣
  cp: (t, v) => { for (const dt of [0, 0.012, 0.026]) music.noiseHit(t + dt, 'bandpass', 1500, 0.06, 0.13 * v, 1.3); },                        // 拍手
});
// 只在第 a~b 小节响（b 不含）
const barsOf = (P, a, b) => { const f = (t, bi, pos, root, tones, sd, S) => { if (bi >= a && bi < b) P(t, bi, pos, root, tones, sd, S); }; f.lv = P.lv; f.mel = P.mel; return f; };
