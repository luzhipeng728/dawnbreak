/* =====================================================================
   06c. 大招的舞台：觉醒技能放出来以后的灯光、镜头和最后一击（docs/ULTIMATE.md）
   只管表现——压暗背景、镜头慢慢推近、最重那一下的反相 / 冲击线 / 冲击环 / 低频；不改伤害、时间和位置，联机两边各画各的。
   - 什么时候算"最后一击"：觉醒期间 cam.shake 突然跳到 ULT.shake 以上（各职业的大爆炸本来就会震屏）；收招以后还要是这一招刚刚打中人的才算。所以新写觉醒时，最重的一下记得 cam.shake = 12 以上
   - 闪光 cam.flash 改成铺在背景上，人和爆炸留在前面（原来是盖住整个画面 85%、十几帧，最该看清的一下反而看不见）
   ===================================================================== */
const ULT = { dim: 0.7, up: 9, down: 3, hold: 0.45, linger: 8, gap: 0.5, max: 4, shake: 9, zoom: 0.055, punch: 0.13, flash: 2, mate: 7 };
const ult = {
  L: [], c: null, star: null, dim: 0, sh: 0, fl: 0, flT: 9, flOk: true, fls: [], inv: 0, ray: null, zx: undefined, zy: 0, at: null, mine: -9,   // L：每个人正在放 / 刚放完的那一招，各算各的；c：画面跟着谁；star：最近开场的那个
  get live() { return !!this.c && this.c.live; }, get e() { return this.c ? this.c.e : null; }, get id() { return this.c ? this.c.id : null; }, get n() { return this.c ? this.c.n : 0; }, get w() { return this.c ? this.c.w : 1; },
  reset() { this.L = []; this.c = this.star = this.ray = null; this.dim = this.inv = 0; this.zx = undefined; this.sh = cam.shake; },
  start(e, id) {
    let q = this.L.find(x => x.e === e);
    if (!q || q.id !== id || !q.live) {   // 同一招的后一段不重新开场
      q = { e, id, col: SKILLS[id].col || '#ffd070', tier: duelAwTier(id), w: e === game.player || game.duel ? 1 : 0.35, t: 0, live: true, off: 0, n: 0, k0: 0, boomT: -9, hit: null };
      this.L = this.L.filter(x => x.e !== e); this.L.push(q); this.pick(); if (this.c === q) { this.zx = undefined; this.inv = 0; this.ray = null; }
    }
    if (this.c === q || game.duel) { this.star = q; if (game.cutin) { game.cutin.tier = q.tier; game.cutin.col = q.col; } } return q;
  },
  // 画面跟着谁：自己正放着就是自己（队友、对手的不抢）；自己没在放，看还在放的；都放完了就留在最后那个
  pick() { const V = this.L.filter(q => q.live), q = V.find(x => x.e === game.player) || V.sort((a, b) => b.w - a.w)[0]; if (q) this.c = q; else if (!this.c) this.c = this.L[this.L.length - 1] || null; },
  // 隔很久才引爆的觉醒（阿修罗的天穹之眼、魅惑魔女的谢幕）直接叫这个
  burst(e, id) { if (!ents.includes(e)) return; const q = this.L.find(x => x.e === e && (x.live || x.id === id)) || this.start(e, id); q.t = Math.max(q.t, 1); if (q.w === 1) this.boom(q, 1); },
  tick(dt) {
    if (this.at !== game.room) { this.at = game.room; this.reset(); }   // 换了场地（再来一局、回城、进地下城）：上一场的灯光不带过去
    for (const q of this.L) { const e = q.e, in_ = ents.includes(e); q.t += dt; if (q.live && q.t > 0.1 && !(in_ && !e.dead && e.st === 'act' && e.act && e.act.skill === q.id)) q.live = false; if (!q.live) q.off += dt; if (!in_ || (!q.live && e.act && e.act.skill !== q.id)) q.off = 99; }   // 人走了、已经在放别的招了：后面的震屏和这一招无关
    this.L = this.L.filter(q => q.live || q.off < ULT.linger); this.pick(); const C = this.c, want = C && (C.live || game.t - C.boomT < ULT.hold) ? ULT.dim * C.w : 0;
    this.dim = Math.abs(want - this.dim) < 0.004 ? want : damp(this.dim, want, want > this.dim ? ULT.up : ULT.down, dt);
    if (cam.flash > this.fl + 0.01) { this.flT = 0; this.fls = this.fls.filter(t => game.t - t < 1); this.flOk = this.fls.length < ULT.flash; if (this.flOk) this.fls.push(game.t); } this.flT += dt; this.fl = cam.flash;   // 一秒里最多亮两次，再多就只亮一点（光敏安全）
    if (this.inv > 0) this.inv -= dt / (game.slowmo ? 0.35 : 1) / (game.speedMul || 1);   // 慢放里也只闪 2 帧
    if (this.ray && (this.ray.t += dt) >= this.ray.dur) this.ray = null;
    if (cam.shake > ULT.mate && cam.shake > this.sh && game.t - this.mine > 0.2 && !this.L.some(q => q.w === 1 && q.live) && this.L.some(q => q.w < 1 && (q.live || q.off < 1.5))) cam.shake = Math.max(this.sh, ULT.mate);   // 队友的大招不让我的画面猛震（我自己刚打中的照常）
    const k = cam.shake / 15; if (cam.shake >= ULT.shake && cam.shake > this.sh + 3) {
      const hot = q => q.hit && game.t - q.hit.t < 0.3 ? 1 : 0, q = this.L.filter(x => x.w === 1 && x.t > 0.1 && x.n < ULT.max && (x.live || hot(x)) && (game.t - x.boomT > ULT.gap || k > x.k0 + 0.25)).sort((a, b) => hot(b) - hot(a) || b.live - a.live || (b.e === game.player) - (a.e === game.player))[0]; if (q) this.boom(q, clamp(k, 0.6, 1.4));   // 两个人同时在放：算给刚打中人的那个
    }
    if (C && C.live && C.w === 1 && uiPref('shake')) {   // 蓄势：慢慢推近，焦点跟着人平滑走
      const e = C.e, z = 1 + ULT.zoom * easeOut(Math.min(1, C.t / 1.4)), X = clamp(sx(e.x + e.face * 60), 0, WW), Y = clamp(sy(e.y, e.z + 60), 0, WH); if (this.zx === undefined) { this.zx = X; this.zy = Y; } this.zx = damp(this.zx, X, 5, dt); this.zy = damp(this.zy, Y, 5, dt);
      if ((cam.zoom || 1) <= z) { cam.zoom = z; cam.zx = this.zx; cam.zy = this.zy; cam.zoomT = 0.03; }
    }
    this.sh = cam.shake;
  },
  boom(q, k) {
    const e = q.e, H = q.hit && game.t - q.hit.t < 0.25 ? q.hit : { x: e.x + e.face * 130, y: e.y, z: 50 }, c = q.col, hi = shade(c, 0.6); q.n++; q.k0 = k; q.boomT = game.t; if (!this.live) this.c = q; this.dim = Math.min(1, this.dim + 0.22);
    this.ray = { x: H.x, y: H.y, z: H.z, t: 0, dur: 0.2 + 0.14 * k, k, col: shade(c, 0.7), A: Array.from({ length: 26 }, (_, i) => [i / 26 * TAU + frnd(-0.1, 0.1), frnd(0.012, 0.04), frnd(0.16, 0.42)]) };
    feelRing(H.x, H.y, 2, 190 * k, hi, 0.42, true); feelRing(H.x, H.y, 2, 300 * k, c, 0.6, true); feelRing(H.x, H.y, H.z, 150 * k, '#ffffff', 0.26); feelSparks(H.x, H.y + 1, H.z, 1, 12, hi); feelSparks(H.x, H.y + 1, H.z, -1, 12, hi); fxDust(H.x, H.y, 8, 46);
    if (uiPref('shake')) { feelZoom(1 + ULT.punch * k, { x: H.x, y: H.y, z: 0, h: H.z * 2 }, 0.1); if (k >= 0.85 && q.n === 1 && this.flOk && uiPref('flash')) this.inv = 0.03; }
    sfx.ult(Math.min(1.2, k));
  },
  lit() { return clamp(cam.flash * 5, 0, 0.85) * (uiPref('flash') ? this.flOk ? 1 : 0.35 : 0.15); },
  // 画在背景之后、人之前
  back(c) {
    const a = this.lit(); if (a > 0) { c.globalAlpha = a * 0.85; c.fillStyle = cam.flashCol; c.fillRect(0, 0, WW, WH); c.globalAlpha = 1; }
    const C = this.c; if (this.dim < 0.01 || !C) return; const e = C.e; c.save(); c.globalAlpha = this.dim * (1 - a * 0.7); c.fillStyle = '#06040c'; c.fillRect(0, 0, WW, WH);
    const X = sx(e.x), Y = sy(e.y, 40), G = c.createRadialGradient(X, Y, 10, X, Y, 330); G.addColorStop(0, shade(C.col, 0.1, 0.5)); G.addColorStop(1, shade(C.col, 0, 0)); c.globalCompositeOperation = 'lighter'; c.globalAlpha = this.dim * (0.55 + 0.1 * Math.sin(game.t * 11)); c.fillStyle = G; c.fillRect(X - 330, Y - 330, 660, 660);
    c.restore();
  },
  // 画在所有人之上、血条之下。定格 / 暂停时时间不走：一闪而过的反相、冲击线不画，不然会一直停在屏幕上
  front(c) {
    const stop = game.timeStop > 0 || game.paused, a = this.lit(); if (a > 0) { c.globalAlpha = this.flT < 0.04 && !stop ? a * 0.6 : a * 0.2; c.fillStyle = cam.flashCol; c.fillRect(0, 0, WW, WH); c.globalAlpha = 1; } if (stop) return;
    const R = this.ray; if (R) { const X = sx(R.x), Y = sy(R.y, R.z), k = R.t / R.dur, L = 1150; c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = (1 - k) * 0.6 * Math.min(1, R.k); c.fillStyle = R.col;
      for (const [an, w, r] of R.A) { const r0 = (r + k * 0.5) * 420, C = Math.cos(an), N = Math.sin(an), hw = w * L * 0.5; c.beginPath(); c.moveTo(X + C * r0, Y + N * r0); c.lineTo(X + C * L - N * hw, Y + N * L + C * hw); c.lineTo(X + C * L + N * hw, Y + N * L - C * hw); c.fill(); } c.restore(); }
    if (this.inv > 0) { c.save(); c.globalCompositeOperation = 'difference'; c.fillStyle = '#ffffff'; c.fillRect(0, 0, WW, WH); c.restore(); }
  },
};
{ const d0 = Ent.prototype.doAct; Ent.prototype.doAct = function (def, ex) { const r = d0.call(this, def, ex), id = this.act && this.act.skill; if (this.fighter && id && SKILLS[id] && SKILLS[id].awaken && game.scene !== 'town') ult.start(this, id); return r; }; }
{ const h0 = applyHit; applyHit = function (a, t, h, o) { const r = h0.call(this, a, t, h, o); if (r && t && a && ult.L.length) { if (a === game.player || a.owner === game.player) ult.mine = game.t; const q = ult.L.find(x => x.e === a || x.e === a.owner); if (q) q.hit = { x: t.x, y: t.y, z: t.z + (t.h || 100) * 0.5, t: game.t }; } return r; }; }
{ const u0 = updateFeel; updateFeel = function (dt) { u0(dt); ult.tick(dt); }; }
