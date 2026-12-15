/* =====================================================================
   06c. 大招的舞台：觉醒技能放出来以后的灯光、镜头和最后一击（docs/ULTIMATE.md）
   只管表现——压暗背景、镜头慢慢推近、最重那一下的反相 / 冲击线 / 冲击环 / 低频；不改伤害、时间和位置，联机两边各画各的。
   - 什么时候算"最后一击"：觉醒期间 cam.shake 突然跳到 ULT.shake 以上（各职业的大爆炸本来就会震屏）。所以新写觉醒时，最重的一下记得 cam.shake = 12 以上
   - 闪光 cam.flash 改成铺在背景上，人和爆炸留在前面（原来是盖住整个画面 85%、十几帧，最该看清的一下反而看不见）
   ===================================================================== */
const ULT = { dim: 0.7, up: 9, down: 3, hold: 0.45, linger: 8, gap: 0.5, max: 4, shake: 9, zoom: 0.055, punch: 0.13 };
const ult = {
  e: null, id: null, col: '#ffd070', tier: 1, w: 1, t: 0, dim: 0, live: false, n: 0, sh: 0, fl: 0, flT: 9, boomT: -9, k0: 0, hit: null, inv: 0, ray: null,
  start(e, id) {
    const S = SKILLS[id]; if (this.live && this.w === 1 && e !== game.player && !game.duel) return;   // 自己的大招正放着：队友的不抢 if (this.e === e && this.id === id && this.live) return;   // 同一招的后一段
    this.e = e; this.id = id; this.col = S.col || '#ffd070'; this.tier = duelAwTier(id); this.w = e === game.player || game.duel ? 1 : 0.35; this.t = 0; this.live = true; this.n = 0; this.boomT = -9; this.k0 = 0; this.hit = null; this.zx = undefined;
    if (game.cutin) { game.cutin.tier = this.tier; game.cutin.col = this.col; }
  },
  // 隔很久才引爆的觉醒（阿修罗的天穹之眼、魅惑魔女的谢幕）直接叫这个
  burst(e, id) { this.live = false; this.start(e, id); this.t = 1; if (this.w === 1) this.boom(1); },
  tick(dt) {
    const e = this.e, on = !!e && !e.dead && e.st === 'act' && e.act && e.act.skill === this.id; this.t += dt;
    if (this.live && !on && this.t > 0.1) { this.live = false; this.off = 0; } if (!this.live) this.off = (this.off || 0) + dt;
    const near = e && (this.live || this.off < ULT.linger), want = this.live || (this.boomT > -1 && game.t - this.boomT < ULT.hold) ? ULT.dim * this.w : 0;
    this.dim = Math.abs(want - this.dim) < 0.004 ? want : damp(this.dim, want, want > this.dim ? ULT.up : ULT.down, dt);
    if (cam.flash > this.fl + 0.01) this.flT = 0; this.flT += dt; this.fl = cam.flash;
    if (this.inv > 0) this.inv -= dt; if (this.ray && (this.ray.t += dt) >= this.ray.dur) this.ray = null;
    if (near && this.w === 1) {
      const k = cam.shake / 15; if (cam.shake >= ULT.shake && cam.shake > this.sh + 3 && this.n < ULT.max && (game.t - this.boomT > ULT.gap || k > this.k0 + 0.25) && this.t > 0.1) this.boom(clamp(k, 0.6, 1.4));
      if (this.live && uiPref('shake')) {   // 蓄势：慢慢推近，焦点跟着人平滑走
        const z = 1 + ULT.zoom * easeOut(Math.min(1, this.t / 1.4)), X = sx(e.x + e.face * 60), Y = sy(e.y, e.z + 60); if (this.zx === undefined) { this.zx = X; this.zy = Y; } this.zx = damp(this.zx, X, 5, dt); this.zy = damp(this.zy, Y, 5, dt);
        if ((cam.zoom || 1) <= z) { cam.zoom = z; cam.zx = this.zx; cam.zy = this.zy; cam.zoomT = 0.03; }
      }
    }
    this.sh = cam.shake;
  },
  boom(k) {
    const e = this.e, H = this.hit && game.t - this.hit.t < 0.25 ? this.hit : { x: e.x + e.face * 130, y: e.y, z: 50 }, c = this.col, hi = shade(c, 0.6); this.n++; this.k0 = k; this.boomT = game.t; this.dim = Math.min(1, this.dim + 0.22);
    this.ray = { x: H.x, y: H.y, z: H.z, t: 0, dur: 0.2 + 0.14 * k, k, A: Array.from({ length: 26 }, (_, i) => [i / 26 * TAU + frnd(-0.1, 0.1), frnd(0.012, 0.04), frnd(0.16, 0.42)]) };
    feelRing(H.x, H.y, 2, 190 * k, hi, 0.42, true); feelRing(H.x, H.y, 2, 300 * k, c, 0.6, true); feelRing(H.x, H.y, H.z, 150 * k, '#ffffff', 0.26); feelSparks(H.x, H.y + 1, H.z, 1, 12, hi); feelSparks(H.x, H.y + 1, H.z, -1, 12, hi); fxDust(H.x, H.y, 8, 46);
    if (uiPref('shake')) { feelZoom(1 + ULT.punch * k, { x: H.x, y: H.y, z: 0, h: H.z * 2 }, 0.1); if (k >= 0.85 && this.n === 1) this.inv = 0.034; }
    sfx.ult(Math.min(1.2, k));
  },
  // 画在背景之后、人之前
  back(c) {
    const a = clamp(cam.flash * 5, 0, 0.85); if (a > 0) { c.globalAlpha = a * 0.85; c.fillStyle = cam.flashCol; c.fillRect(0, 0, WW, WH); c.globalAlpha = 1; }
    if (this.dim < 0.01) return; const e = this.e; c.save(); c.globalAlpha = this.dim * (1 - a * 0.7); c.fillStyle = '#06040c'; c.fillRect(0, 0, WW, WH);
    if (e) { const X = sx(e.x), Y = sy(e.y, 40), G = c.createRadialGradient(X, Y, 10, X, Y, 330); G.addColorStop(0, shade(this.col, 0.1, 0.5)); G.addColorStop(1, shade(this.col, 0, 0)); c.globalCompositeOperation = 'lighter'; c.globalAlpha = this.dim * (0.55 + 0.1 * Math.sin(game.t * 11)); c.fillStyle = G; c.fillRect(X - 330, Y - 330, 660, 660); }
    c.restore();
  },
  // 画在所有人之上、血条之下
  front(c) {
    const a = clamp(cam.flash * 5, 0, 0.85); if (a > 0) { c.globalAlpha = this.flT < 0.04 ? a * 0.6 : a * 0.2; c.fillStyle = cam.flashCol; c.fillRect(0, 0, WW, WH); c.globalAlpha = 1; }
    const R = this.ray; if (R) { const X = sx(R.x), Y = sy(R.y, R.z), k = R.t / R.dur, L = 1150; c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = (1 - k) * 0.6 * Math.min(1, R.k); c.fillStyle = shade(this.col, 0.7);
      for (const [an, w, r] of R.A) { const r0 = (r + k * 0.5) * 420, C = Math.cos(an), N = Math.sin(an), hw = w * L * 0.5; c.beginPath(); c.moveTo(X + C * r0, Y + N * r0); c.lineTo(X + C * L - N * hw, Y + N * L + C * hw); c.lineTo(X + C * L + N * hw, Y + N * L - C * hw); c.fill(); } c.restore(); }
    if (this.inv > 0) { c.save(); c.globalCompositeOperation = 'difference'; c.fillStyle = '#ffffff'; c.fillRect(0, 0, WW, WH); c.restore(); }
  },
};
{ const d0 = Ent.prototype.doAct; Ent.prototype.doAct = function (def, ex) { const r = d0.call(this, def, ex), id = this.act && this.act.skill; if (this.fighter && id && SKILLS[id] && SKILLS[id].awaken && game.scene !== 'town') ult.start(this, id); return r; }; }
{ const h0 = applyHit; applyHit = function (a, t, h, o) { const r = h0.call(this, a, t, h, o); if (r && ult.e && t && (a === ult.e || (a && a.owner === ult.e))) ult.hit = { x: t.x, y: t.y, z: t.z + (t.h || 100) * 0.5, t: game.t }; return r; }; }
{ const u0 = updateFeel; updateFeel = function (dt) { u0(dt); ult.tick(dt); }; }
