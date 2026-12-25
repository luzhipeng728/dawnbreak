/* =====================================================================
   能源中心的地图规则（docs/POWER_STATION.md）：接在 room_rules.js 后面，写法和那里一样（ROOM_RULES[kind]）
   boiler 锅炉压力：压力一直涨，敲开阀门放气——蒸汽柱只烫怪；顶满以后整间爆一次，只有蒸汽柱里没事
   belt   传送带：三条带子各走各的，尽头是熔炉；打拨杆全部反向；头顶的钢包往带子上倒钢水，钢水会跟着带子走
   还有：燃烧的皮兹倒下后的塌缩（pwCollapse）、起重机电闸（pwBreaker，领主房的萨穆尔看它）
   ===================================================================== */
// 画好的摆设：脚底对地面、挨打抖一下；h = 图画出来多高。返回宽度，图没到就返回 0（IMG 一问就会自己去下）
function pwArt(c, M, key, h, img) {
  const im = img || IMG['world/' + key]; if (!im || !im.width) return 0; const d = M.state().dmg; if (d > (M.dmg0 || 0)) M.hitT = game.t; M.dmg0 = d;
  const w = h * im.width / im.height, k = M.hitT ? Math.max(0, 1 - (game.t - M.hitT) / 0.2) : 0; if (k) c.translate(Math.sin(game.t * 90) * 3 * k, 0); c.drawImage(im, -w / 2, -h * 0.985, w, h); return w;
}
// 图上斜着的轮子转起来：把 (cx, cy) 为中心、半轴 rx × ry 的椭圆（占整张图的比例）当成压扁的圆盘来转；W × H = 图画出来多大，脚底中心在原点
function pwSpin(c, im, W, H, cx, cy, rx, ry, a) {
  const X = (cx - 0.5) * W, Y = (cy - 0.985) * H; c.save(); c.translate(X, Y); c.beginPath(); c.ellipse(0, 0, rx * W, ry * H, 0, 0, TAU); c.clip(); c.scale(rx * W, ry * H);
  const G = c.createRadialGradient(0, 0, 0.2, 0, 0, 1); G.addColorStop(0, '#0e0908'); G.addColorStop(1, '#33201a'); c.fillStyle = G; c.fillRect(-1, -1, 2, 2);   // 先盖掉图里不动的那副辐条
  c.rotate(a); c.scale(1 / (rx * W), 1 / (ry * H)); c.drawImage(im, -cx * W, -cy * H, W, H); c.restore();
}
// 一缕缕往上冒的汽 / 烟；dark：黑烟
function pwPuff(c, x, y, t, { n = 4, r = 14, up = 46, a = 0.6, dark = false } = {}) {
  const im = dark ? tintImg('fx/steampuff', 0, 0.28, 0.6) : IMG['fx/steampuff']; for (let i = 0; i < n; i++) { const k = (t * 0.5 + i / n) % 1; drawSpr(c, im, x + Math.sin(i * 2.3 + t) * r * 0.4 + k * r * 0.7, y - k * up, r * 2 * (0.7 + k * 1.3), 0, { add: false, rot: i * 2 + t * 0.4, alpha: a * Math.min(1, k * 5) * (1 - k) }); }
}
class PwPropModel extends MtObjModel {
  draw(c, pose, t = 0) {
    const h = this.h, sh = this.shape, e = this.ent, off = e && e.mtOff; c.save();
    if (sh === 'valve') {   // 黄铜立管 + 红色手轮；压力高了手轮一闪一闪地发红，放过气的一阵子手轮发暗、一直转、两头漏汽
      const im = off ? tintImg('world/o_valve', 0, 0.62, 0.55) : IMG['world/o_valve'], H = h * 1.06, w = pwArt(c, this, 'o_valve', H, im); if (!w) { c.restore(); return; }
      if (off) { pwSpin(c, im, w, H, ...PW_WHEEL.valve, t * 3); for (const s of [-1, 1]) pwPuff(c, s * w * 0.46, -H * 0.3, t + s, { n: 3, r: 9, up: 34, a: 0.7 }); }
      else if (PW_HOT > 0.7) drawSpr(c, 'softglow', 0, -H * 0.78, w * 1.5, H * 0.95, { col: '#ff4a2a', alpha: 0.35 + 0.35 * Math.sin(t * 14) });
    } else if (sh === 'lever') {   // 拨杆：带子往哪边走，杆子就往哪边倒
      const P = rrNow(), f = P && P.kind === 'belt' ? P.lean ?? 1 : 1; this.f = (this.f ?? f) + (f - (this.f ?? f)) * 0.3; c.scale(Math.abs(this.f) < 0.08 ? 0.08 : -this.f, 1); pwArt(c, this, 'o_lever', h * 0.98);
    } else if (sh === 'pwGen') {   // 蒸汽发电机：卧式锅炉 + 飞轮 + 烟囱；快坏了整台打颤、冒黑烟、漏电
      const bad = e && e.hpMax ? 1 - clamp(e.hp / e.hpMax, 0, 1) : 0, H = h * 1.26, im = off ? tintImg('world/o_generator', 0, 0.6, 0.45) : IMG['world/o_generator']; if (bad > 0.5) c.translate(Math.sin(t * 50) * 1.6, 0);
      const w0 = im && im.height ? H * im.width / im.height : 0; pwPuff(c, w0 * 0.06, -H * 0.97, t, { n: 5, r: h * 0.11, up: h * 0.55, a: 0.75, dark: bad > 0.5 }); const w = pwArt(c, this, 'o_generator', H, im); if (!w) { c.restore(); return; }
      pwSpin(c, im, w, H, ...PW_WHEEL.gen, t * (off ? 0.4 : bad > 0.5 ? 3 : 6));
      if (!off) drawSpr(c, 'softglow', -w * 0.24, -H * 0.36, w * 0.62, 0, { col: '#ff9a3a', alpha: 0.42 + 0.16 * Math.sin(t * 11) + 0.08 * Math.sin(t * 23) });
      if (bad > 0.25) { drawSpr(c, tintWhite('fx/glasscrack', '#ffb050'), -w * 0.02, -H * 0.42, w * 0.6, 0, { alpha: bad * 0.8 }); if (Math.sin(t * 9) > 0.7 - bad) drawBolt(c, -w * 0.3, -H * 0.66, w * 0.34, -H * 0.3, 22, '#ffe070', 3, 0.9); }
    } else {   // breaker：起重机电闸箱，亮着绿灯 / 关了红灯
      const H = h * 1.06, w = pwArt(c, this, 'o_breaker', H, off ? tintImg('world/o_breaker', -130, 0.75, 1, [80, 175]) : IMG['world/o_breaker']); if (w) drawSpr(c, 'softglow', -w * 0.17, -H * 0.88, h * 0.42, 0, { col: off ? '#ff4a3a' : '#6aff5a', alpha: off ? 0.8 : 0.3 + 0.45 * Math.max(0, Math.sin(t * 5)) });
    }
    c.restore();
  }
}
const PW_WHEEL = { valve: [0.5, 0.222, 0.3, 0.172], gen: [0.838, 0.612, 0.122, 0.218] };   // 两张图里轮子的位置和大小（占整张图的比例）
MS_OBJ_CLS.pwGen = PwPropModel;
const pwProp = (name, shape, h, traits, o = {}) => ({ ...rrPropDef(name, { shape, h, w: 18, traits }), model: () => new PwPropModel(shape, '#b07a3a', h), ...o });
Object.assign(MON, {
  pwValve: pwProp('泄压阀', 'valve', 86, { hitHp: 99, pwValve: {} }),
  pwLever: pwProp('换向拨杆', 'lever', 74, { hitHp: 99, pwLever: {} }),
  pwBreaker: pwProp('起重机电闸', 'breaker', 88, { hitHp: 5, pwBreaker: {} }, { rrKeep: true }),
});
let PW_HOT = 0;   // 本机看到的压力（0~1），阀门手轮跟着闪

/* ================= boiler 锅炉压力 ================= */
const PW_STEAM = { r: 84, life: 5.2 };
ROOM_RULES.boiler = {
  tip: () => '敲开红色阀门放气——蒸汽只烫怪；压力顶满时躲进蒸汽柱',
  start(dg, P) { P.p = 12; P.cols = []; P.warn = 0; P.beep = 0; P.col = '#e8f4ff'; PW_HOT = 0; },
  spawned(dg, P) { const n = Math.min(4, P.valves); for (let i = 0; i < n; i++) rrSpawn(P, 'pwValve', P.W * (i + 0.6) / n, i % 2 ? DEPTH - 14 : 12); },
  update(dg, P, dt) {
    for (const s of P.cols) s.t += dt; P.cols = P.cols.filter(s => s.t < PW_STEAM.life);
    for (const e of ents) if (e.kind === 'pwValve' && e.mtOff && (e.pwCd -= dt) <= 0) e.mtOff = false;
    if (rrHost()) for (const s of P.cols) if ((s.k -= dt) <= 0) { s.k = 0.5; this.scald(P, s); }
    PW_HOT = P.p / 100;
    if (P.warn > 0) { if ((P.warn -= dt) <= 0) this.blast(P); return; }
    P.p = Math.min(100, P.p + dt * 100 / P.rise);
    if (P.p > 70 && (P.beep -= dt) <= 0) { P.beep = 1.1 - (P.p - 70) / 60; sfx.hit('blunt', false); }
    if (P.p >= 100 && rrHost()) { this.alarm(P); rrNet('pwAlarm', {}); }
  },
  scald(P, s) {
    for (const m of rrMobs()) { if (m.boss || m.invul > 0 || !inGround(m, s.x, s.y, PW_STEAM.r)) continue;
      const d = Math.max(1, Math.round(m.hpMax * 0.045 * (m.elite ? 0.35 : 1))); m.hp -= d; addNumber(d, m.x, m.y, m.z + 10, { col: '#e8f4ff' }); mtStat('pwScald');
      if (m.hp <= 0) { m.hp = 0; killEnt(m, game.player, {}); } else if (!s.hit.has(m)) { s.hit.add(m); if (!(m.superArmor > 0)) addStatus(m, 'stun', 0.8); } else addStatus(m, 'slow', 0.8); }
  },
  vent(P, m) { P.p = Math.max(0, P.p - P.vent); this.steam(P, m, m.x, m.y); rrNet('pwVent', { id: m.nid, x: Math.round(m.x), y: Math.round(m.y), p: Math.round(P.p) }); mtStat('pwVent'); },
  steam(P, m, x, y) { const Y = clamp(y, 34, DEPTH - 34); if (m) { m.mtOff = true; m.pwCd = 9; } P.cols.push({ x, y: Y, t: 0, k: 0.05, hit: new Set() }); pwSteamFx(x, Y, PW_STEAM.life); sfx.swing(true); rrText(x, Y, '嗤——', '#e8f4ff', 16); bus.emit('mapAct', { act: 'pwVent' }); },
  alarm(P) { P.warn = 2.8; P.p = 100; for (const e of ents) if (e.kind === 'pwValve') { e.mtOff = false; e.pwCd = 0; } toastMsg('压力顶满了——敲开阀门，躲进蒸汽柱！', '#ff6a4a'); sfx.buff(); mtStat('pwAlarm'); },
  blast(P) {
    P.p = 0; P.warn = 0; cam.flash = 0.16; cam.flashCol = '#ffb070'; cam.shake = Math.max(cam.shake, 12); sfx.boom(1.3); for (let i = 0; i < 5; i++) fxBurst(cam.x + WW * (i + 0.5) / 5, rnd(20, DEPTH - 20), 30, 220, '#ff9a4a');
    const me = msSelf(); if (me && !me.dead) { if (P.cols.some(s => inGround(me, s.x, s.y, PW_STEAM.r))) { rrText(me.x, me.y, '蒸汽挡住了！', '#e8f4ff', 16); mtStat('pwSafe'); } else if (!(me.invul > 0)) { msTrueHit(P.source, me, P.blast * msPunishK()); mtStat('pwBlastHit'); } }
    if (rrHost()) for (const m of rrMobs()) if (!P.cols.some(s => inGround(m, s.x, s.y, PW_STEAM.r))) msBuff(m, { kind: 'enrage', target: 'self', dur: 6, amt: 0.25 });
  },
  // 机器人：报警时先去最近的蒸汽柱，没有就去敲阀门
  bot(P, p) {
    if (!(P.warn > 0)) return null; const near = L => L.reduce((a, b) => !a || Math.hypot(b.x - p.x, (b.y - p.y) / GR) < Math.hypot(a.x - p.x, (a.y - p.y) / GR) ? b : a, null);
    const s = near(P.cols.filter(s => PW_STEAM.life - s.t > P.warn)); if (s) return inGround(p, s.x, s.y, PW_STEAM.r - 30) ? { stay: true, why: 'boiler' } : { x: s.x, y: s.y, why: 'boiler' };
    const v = near(ents.filter(e => e.kind === 'pwValve' && !e.remove)); return v ? Math.abs(v.x - p.x) > 46 || Math.abs(v.y - p.y) > 14 ? { x: v.x - 34 * (Math.sign(v.x - p.x) || 1), y: clamp(v.y, 8, DEPTH - 8), why: 'boiler' } : { face: Math.sign(v.x - p.x) || 1, hit: true, why: 'boiler' } : null;
  },
  over(c, P) {   // 压力表：屏幕上方正中
    const X = WW / 2, Y = 62, k = P.p / 100, warn = P.warn > 0, sh = warn ? Math.sin(game.t * 70) * 2.4 : k > 0.7 ? Math.sin(game.t * 40) * (k - 0.7) * 4 : 0, hot = warn ? 0.55 + 0.45 * Math.sin(game.t * 20) : Math.max(0, k - 0.7) * 1.6;
    if (hot > 0) drawSpr(c, 'softglow', X + sh, Y, 190, 0, { col: '#ff4a2a', alpha: hot }); drawSpr(c, 'pgauge', X + sh, Y, 76, 0, { add: false, ay: 0.43 }); drawSpr(c, 'gaugeneedle', X + sh, Y, 30, 0, { add: false, ax: 0.07, rot: (146 + 248 * k) * Math.PI / 180 + (k > 0.5 ? Math.sin(game.t * 31) * 0.025 : 0) });
    if (!warn) uiTextWorld2(c, '压力 ' + Math.round(P.p) + '%', X, Y + 63, k > 0.82 ? '#ff8a6a' : k > 0.6 ? '#ffd070' : '#f0e6d0');
    if (warn) { const G = c.createRadialGradient(X, WH / 2, 250, X, WH / 2, 620), a = 0.36 + 0.2 * Math.sin(game.t * 18); G.addColorStop(0, 'rgba(255,74,42,0)'); G.addColorStop(1, `rgba(255,74,42,${a})`); c.save(); c.fillStyle = G; c.fillRect(0, 0, WW, WH); c.restore(); uiTextWorld(c, P.warn.toFixed(1), X, Y + 80, '#ff8a6a'); }
  },
  hud: P => (P.warn > 0 ? '躲进蒸汽柱！' : '锅炉压力 ' + Math.round(P.p) + '%') };
// 蒸汽柱：一团团往上冒的白气 + 地上的圈；y 排序跟着阀门走，人站进去能看见
function pwSteamFx(x, y, life) {
  msGround((c, g) => { const a = Math.min(1, g.t * 4) * Math.min(1, (1 - g.t / life) * 4); rrRing(c, sx(x), sy(y, 0), PW_STEAM.r, '#e8f4ff', { a, fill: 0.36, img: 'reticle' }); }, { dur: life });
  for (const [dy, al] of [[-26, 0.6], [24, 0.32]]) addFx({ x, y: y + dy, z: 0, dur: life, draw(c) {
    const a = Math.min(1, this.t * 4) * Math.min(1, (this.dur - this.t) * 1.6), X = sx(x), Y = sy(y + dy * 0.7, 0); if (X < -140 || X > WW + 140) return;
    for (let i = 0; i < 12; i++) { const u = (this.t * 0.75 + i / 12) % 1, w = Math.sin(i * 7.3 + this.t * 2) * PW_STEAM.r * 0.55; drawSpr(c, 'steampuff', X + w * (0.5 + u * 0.6), Y - u * 190, (20 + u * 34) * 2.7, 0, { add: false, rot: i * 1.7 + this.t * (i % 2 ? 0.5 : -0.5), alpha: al * a * Math.sin(Math.PI * Math.min(1, u * 1.1)) }); } } });
}
MS_TRAIT_HOOKS.pwValve = { damaged(m) { m.hp = m.hpMax; if (m.puppet || m.mtOff) return; const P = rrNow(); if (!P || P.kind !== 'boiler' || !rrOn(P) || m.pwHitT > game.t) return; m.pwHitT = game.t + 0.12; m.rrHits = (m.rrHits || 0) + 1; if (m.rrHits < (P.warn > 0 ? 1 : 2)) return; m.rrHits = 0; ROOM_RULES.boiler.vent(P, m); } };
MS_MIRROR.pwVent = (m, d) => { const P = rrNow(); if (P && P.kind === 'boiler') { P.p = d.p; ROOM_RULES.boiler.steam(P, msNetEnt(d.id), d.x, d.y); } };
MS_MIRROR.pwAlarm = () => { const P = rrNow(); if (P && P.kind === 'boiler') ROOM_RULES.boiler.alarm(P); };

/* ================= belt 传送带 ================= */
const PW_LANES = 3, PW_MOUTH = 46;
const pwLane = y => clamp(Math.floor(y / (DEPTH / PW_LANES)), 0, PW_LANES - 1), pwLaneY = l => (l + 0.5) * DEPTH / PW_LANES;
ROOM_RULES.belt = {
  tip: () => '带子尽头是熔炉——打拨杆让带子反过来，把怪送进去',
  start(dg, P) { const a = P.rng() < 0.5 ? 1 : -1; P.dir = [a, -a, a]; P.flip = 1; P.lean = 1; P.v = 0; P.wait = 2.4; P.next = P.pour * 0.7; P.pools = []; P.pn = 0; P.off = 0; P.roll = [0, 0, 0]; P.col = '#ffb040'; msGround(c => { if (rrOn(P)) this.draw(c, P); }, { pwBelt: true }); },
  spawned(dg, P) { rrSpawn(P, 'pwLever', P.W * 0.34, 8); rrSpawn(P, 'pwLever', P.W * 0.7, DEPTH - 8); this.breaker(dg, P); },
  back(dg, W) { this.breaker(dg, { W }); },
  breaker(dg, P) { if (pwBreakerRooms(dg).includes(dg.room) && !dg.room.pwOff) rrSpawn(P, 'pwBreaker', P.W * 0.6, 8); },   // 没关的电闸，走了再回来还在
  vel: (P, y) => P.dir[pwLane(y)] * P.v * P.speed,
  // 熔炉口在这条带子的下游
  mouth: (P, l) => { const s = Math.sign(P.dir[l] * P.v); return s ? [s > 0 ? P.W - PW_MOUTH : PW_MOUTH, s] : [0, 0]; },
  update(dg, P, dt) {
    if (P.wait > 0) { P.wait -= dt; return; }
    P.v += clamp(P.flip - P.v, -dt * 3, dt * 3); for (let l = 0; l < PW_LANES; l++) P.roll[l] += P.dir[l] * P.v * P.speed * dt;
    const go = (e, k) => { if (e.z > 4 || e.st === 'held') return; e.x = clamp(e.x + this.vel(P, e.y) * k * dt, 20, P.W - 20); };
    const me = msSelf(); if (me && !me.dead) { go(me, 1); const [x, s] = this.mouth(P, pwLane(me.y)); if (s && Math.abs(P.v) > 0.5 && me.z <= 4 && Math.abs(me.x - x) < 34 && !(me.invul > 0) && !(P.burnT > game.t)) { P.burnT = game.t + 1.4; applyHit(P.source, me, { dmg: 0.8, elem: 'fire', status: 'burn', sdur: 1.5, knock: 300, stun: 0.3, launch: 260 }, { proj: true, src: { x: x + s * 30, y: me.y, z: 0, face: -s } }); rrText(me.x, me.y, '烫！', '#ff8a4a'); mtStat('pwFurnaceMe'); } }
    if (rrHost()) for (const m of rrMobs()) { if (m.boss || m.msRooted) continue; go(m, m.kind === 'pwHauler' ? 0.45 : m.elite ? 0.6 : 1); const [x, s] = this.mouth(P, pwLane(m.y)); if (!s || Math.abs(P.v) < 0.5 || m.z > 4 || Math.abs(m.x - x) > 32 || m.pwBurnT > game.t || m.invul > 0) continue;
      m.pwBurnT = game.t + 1.6; const d = Math.max(1, Math.round(m.hpMax * (m.elite ? 0.1 : 0.34))); m.hp -= d; addNumber(d, m.x, m.y, m.z + 20, { col: '#ff9a3a' }); fxBurst(m.x, m.y, 30, 170, '#ff9a3a'); sfx.boom(0.5); mtStat('pwFurnaceMob');
      if (m.hp <= 0) { m.hp = 0; killEnt(m, game.player, {}); } else react(m, m, { launch: 300, knock: 220 }, { x: x + s * 30, y: m.y, z: 0, face: -s }, false, false, null); }
    for (const q of P.pools) { q.t += dt; q.x += this.vel(P, q.y) * dt; if (q.x < 24 || q.x > P.W - 24) q.t = 99; if ((q.k -= dt) <= 0) { q.k = 0.5; this.poolTick(P, q); } } P.pools = P.pools.filter(q => q.t < q.life);
    if ((P.next -= dt) <= 0) { P.next = P.pour; this.pour(P); }
  },
  poolTick(P, q) {
    const me = msSelf(); if (me && !me.dead && me.z <= 12 && !(me.invul > 0) && inGround(me, q.x, q.y, q.r - me.w)) { addStatus(me, 'burn', 1.4, { src: P.source, dps: P.source.atk * 0.06 }); msTrueHit(P.source, me, 0.02 * msPunishK()); }
    if (!rrHost()) return; const w = rrMobs().find(m => m.kind === 'pwSlag' && !m.pwFat && inGround(m, q.x, q.y, q.r + 8)); if (!w) return;   // 熔渣虫：喝到钢水就胖一圈
    this.sip(P, q.i, w); rrNet('pwSip', { i: q.i, id: w.nid }); w.hpMax = Math.round(w.hpMax * 1.5); w.hp = w.hpMax; w.atk *= 1.2;
  },
  sip(P, i, w) { const q = P.pools.find(q => q.i === i); if (q) q.t = 99; else (P.ate ??= new Set()).add(i); if (!w) return; w.pwFat = true; w.scale = (w.scale || 1) * 1.4; fxAura(w, '#ffb040', 0.8); mtText(w, '喝饱了！', '#ffb040', 14); mtStat('pwSip'); },
  // 钢包：滑到某条带子上方，倾倒
  pour(P) { const l = Math.floor(P.rng() * PW_LANES), me = msSelf(), x = Math.round(P.W * (0.2 + P.rng() * 0.6)), y = Math.round(pwLaneY(l)), i = P.pn++; pwLadleFx(x, y, 1.5); mtStat('pwPour');
    telegraph({ x, y, r: 50, dur: 1.5, col: '#ffb040', fire: g => { if (!rrOn(P)) return; fxBurst(g.x, g.y, 20, 150, '#ffb040'); sfx.boom(0.5); msArea(P.source, g.x, g.y, 50, { dmg: 0.7, elem: 'fire', status: 'burn', sdur: 1.5, knock: 60, stun: 0.25 }, 0); if (!(P.ate && P.ate.has(i))) P.pools.push({ i, x, y, r: 46, t: 0, k: 0.3, life: 9 }); } }); },
  pull(P, m) { P.flip *= -1; this.flipFx(P, m); rrNet('pwFlip', { f: P.flip }); mtStat('pwFlip'); },
  flipFx(P, m) { P.lean = P.flip; sfx.swing(true); cam.shake = Math.max(cam.shake, 4); rrText(m ? m.x : cam.x + WW / 2, m ? m.y : DEPTH / 2, '换向！', '#ffe070', 18); },
  draw(c, P) {
    const st = 58, L0 = cam.x - st, L1 = cam.x + WW + st, hh = DEPTH / PW_LANES, on = P.wait <= 0, plate = tintImg('fx/beltplate', 0, on ? 0.72 : 0.45, on ? 0.75 : 0.4), a = Math.max(L0, 0), b = Math.min(L1, P.W); c.save();
    c.beginPath(); c.rect(sx(0), sy(0, 0), P.W, DEPTH); c.clip(); { const G = c.createLinearGradient(0, sy(0, 0), 0, sy(DEPTH, 0)); G.addColorStop(0, '#08090c'); G.addColorStop(1, '#14161c'); c.fillStyle = G; c.fillRect(sx(a), sy(0, 0), b - a, DEPTH); }
    for (let l = 0; l < PW_LANES; l++) {
      const y0 = sy(l * hh, 0), my = y0 + hh / 2, s = Math.sign(P.dir[l] * (P.v || P.flip)) || 1, off = ((P.roll[l] % st) + st) % st;
      if (plate) for (let x = Math.floor(a / st) * st + off - st; x < b + st; x += st) { c.save(); c.translate(sx(x + st / 2), my); c.scale(s, 1); c.drawImage(plate, -st / 2 + 0.5, -hh / 2 + 4, st - 1, hh - 8); c.restore(); }
      const mx = s > 0 ? P.W - PW_MOUTH : PW_MOUTH, X = sx(mx); if (X > -160 && X < WW + 160) { const gl = on ? 0.75 + 0.2 * Math.sin(game.t * 8 + l) : 0.3; for (const k of [170, 90]) drawSpr(c, 'softglow', X + s * 24, my, k, hh * (k > 100 ? 2 : 1.5), { col: '#ff8a2a', alpha: gl }); }
    }
    for (let l = 0; l <= PW_LANES; l++) drawAlong(c, 'beltrail', sx(Math.floor(a / 200) * 200), sy(l * hh, 0), sx(b), sy(l * hh, 0), 11, { tile: true, add: false });
    c.restore();
    for (let l = 0; l < PW_LANES; l++) for (const s of [-1, 1]) {   // 两头的熔炉口：带子往哪头走，哪头烧着
      const X = sx(s > 0 ? P.W - 4 : 4), Y = sy((l + 1) * hh, 0) + 2, lit = on && s === Math.sign(P.dir[l] * (P.v || P.flip)); if (X < -90 || X > WW + 90) continue;
      drawSpr(c, lit ? 'furnacemouth' : tintImg('fx/furnacemouth', 0, 0.4, 0.35), X, Y, 0, hh * 1.32, { add: false, ax: 0.62, ay: 1, flip: s < 0 }); if (lit) drawSpr(c, 'flame', X - s * 26, Y - hh * 0.55, 74 + Math.sin(game.t * 17 + l * 2) * 9, 0, { flip: s > 0, ax: 0.15, alpha: 0.65 + 0.25 * Math.sin(game.t * 13 + l) });
    }
    for (const q of P.pools) { const X = sx(q.x), Y = sy(q.y, 0), k = Math.min(1, (q.life - q.t) / 1.5), r = q.r * (0.6 + 0.4 * k); if (X < -r || X > WW + r) continue; drawFlat(c, 'pool_molten', X, Y, r / 0.9, { add: false, rot: q.i * 1.7, alpha: k }); drawFlat(c, 'softglow', X, Y, r * 1.5, { col: '#ff8a2a', alpha: (0.5 + 0.15 * Math.sin(game.t * 5 + q.i)) * k }); pwPuff(c, X, Y - 6, game.t + q.i, { n: 2, r: 8, up: 34, a: 0.35 * k }); }
  },
  // 机器人：快被送进炉口就往回走；钢水绕开
  bot(P, p) { if (P.wait > 0) return null; const [x, s] = this.mouth(P, pwLane(p.y)); if (s && Math.abs(p.x - x) < 130) return { x: clamp(x - s * 260, 60, P.W - 60), y: p.y, why: 'belt' }; const q = P.pools.find(q => inGround(p, q.x, q.y, q.r + 12)); return q ? { x: p.x, y: clamp(p.y + (p.y > q.y ? 1 : -1) * 60, 8, DEPTH - 8), why: 'belt' } : null; },
  hud: P => { const n = game.dungeon && game.dungeon.pwOff || 0, T = game.dungeon ? pwBreakerRooms(game.dungeon).length : 0; return T ? '起重机电闸 ' + n + '/' + T : ''; } };
function pwLadleFx(x, y, d) {
  addFx({ x, y: y + 2, z: 0, dur: d + 0.7, draw(c) {
    const k = Math.min(1, this.t / (d * 0.65)), X = sx(x) + 27 + (1 - k * k * (3 - 2 * k)) * 260, Y = sy(y, 210), pour = this.t > d - 0.25, tilt = pour ? Math.min(1, (this.t - d + 0.25) * 5) : 0, a = Math.min(1, (this.dur - this.t) * 3), rot = Math.sin(this.t * 5) * 0.05 * (1 - k) - tilt * 0.5, hx = X + 60 * Math.sin(rot), hy = Y - 60 * Math.cos(rot);   // 绕桶身转；hx / hy：吊钩转到哪了，链子跟着
    c.save(); c.globalAlpha *= a; drawAlong(c, 'chainlink', hx, hy + 4, X, -10, 13, { tile: true, add: false });
    if (pour) { const x0 = sx(x), y0 = Y + 8, gy = sy(y, 0), w = 34 + Math.sin(this.t * 40) * 5; drawAlong(c, 'beam', x0, y0, x0, gy + 4, w, { add: false, col: '#ff7a1a' }); drawAlong(c, 'beam', x0, y0, x0, gy + 4, w * 0.6, { col: '#ff9a30', alpha: 0.6 }); drawSpr(c, 'lava', x0, gy + 6, 0, 62 + Math.sin(this.t * 33) * 8, { ay: 0.95, alpha: 0.9 }); }
    c.translate(X, Y); c.rotate(rot); drawSpr(c, 'ladle', 0, 0, 0, 122, { add: false }); drawSpr(c, 'softglow', -8, 2, 100, 44, { col: '#ff9a3a', alpha: 0.5 }); c.restore(); } });
}
MS_TRAIT_HOOKS.pwLever = { damaged(m) { m.hp = m.hpMax; const P = rrNow(); if (m.puppet || !P || P.kind !== 'belt' || !rrOn(P) || P.wait > 0 || m.pwHitT > game.t) return; m.pwHitT = game.t + 0.9; for (const e of ents) if (e.kind === 'pwLever') e.pwHitT = m.pwHitT; ROOM_RULES.belt.pull(P, m); } };
MS_MIRROR.pwFlip = (m, d) => { const P = rrNow(); if (P && P.kind === 'belt') { P.flip = d.f; ROOM_RULES.belt.flipFx(P, null); } };
MS_MIRROR.pwSip = (m, d) => { const P = rrNow(); if (P && P.kind === 'belt') ROOM_RULES.belt.sip(P, d.i, msNetEnt(d.id)); };

/* ---- 起重机电闸：普通 / 精英房里最多三台，关一台，领主房的钢水就少一份（power_bosses.js 读 dungeon.pwOff） ---- */
function pwBreakerRooms(dg) { return dg.pwRooms ??= dg.layout.rooms.filter(r => r.type === 'normal' || r.type === 'elite').slice(0, 3); }
MS_TRAIT_HOOKS.pwBreaker = { death(m) { const dg = game.dungeon; if (!dg || m.puppet) return; dg.room.pwOff = true; dg.pwOff = (dg.pwOff || 0) + 1; pwBreakerFx(dg.pwOff); rrNet('pwOff', { n: dg.pwOff }); mtStat('pwBreaker'); } };
function pwBreakerFx(n) { const T = pwBreakerRooms(game.dungeon).length; bus.emit('mapAct', { act: 'pwBreaker' }); sfx.clear(); toastMsg(n >= T ? '起重机全停了——领主房里一滴钢水都不会有' : '关掉了一台起重机（' + n + '/' + T + '）——领主房的钢水少了', '#ffe070'); }
MS_MIRROR.pwOff = (m, d) => { if (game.dungeon) { game.dungeon.pwOff = d.n; pwBreakerFx(d.n); } };
// 队员断线重连：带子方向、压力、电闸数对齐（错过的电闸照样算进任务）
ROOM_RULES.belt.resync = P => rrNet('pwState', { f: P.flip, n: game.dungeon.pwOff || 0 });
ROOM_RULES.boiler.resync = P => rrNet('pwState', { p: P.p });
MS_MIRROR.pwState = (m, d) => {
  const P = rrNow(), dg = game.dungeon; if (P && P.kind === 'belt' && d.f) { P.flip = d.f; P.lean = d.f; } if (P && P.kind === 'boiler' && d.p >= 0 && !(P.warn > 0)) P.p = d.p;
  if (dg && d.n > (dg.pwOff || 0)) { for (let i = dg.pwOff || 0; i < d.n; i++) bus.emit('mapAct', { act: 'pwBreaker' }); dg.pwOff = d.n; }
};

/* ---- 燃烧的皮兹：倒下后缩成一团火，把人往里吸，到点炸开 ---- */
MS_TRAIT_HOOKS.pwCollapse = { death(m, c) { if (m.mtKid) return; const d = { x: Math.round(m.x), y: Math.round(m.y), c: { r: 230, boom: 120, dur: 1.7, dmg: 2, ...c }, atk: Math.round(m.atk) }; mtHoldRoom(d.c.dur + 0.4); pwCollapseRun(d); rrNet('pwCollapse', d); mtStat('pwCollapse'); } };
function pwCollapseRun(d) {
  const C = d.c, src = { name: '燃烧的皮兹', team: 'e', face: 1, fighter: false, atk: d.atk, def: 0, lvl: game.lvl || 1, hp: 1, hpMax: 1 }, room = game.dungeon && game.dungeon.room; let t = 0;
  rrText(d.x, d.y, '要炸了——快跑开！', '#ff9a4a', 18); sfx.buff();
  telegraph({ x: d.x, y: d.y, r: C.boom, dur: C.dur, col: '#ff7a2a', fire: g => { fxShock(g.x, g.y, C.boom * 1.2, '#ff9a3a'); fxBurst(g.x, g.y, 50, 260, '#ff9a3a'); sfx.boom(1.1); cam.shake = Math.max(cam.shake, 10); msArea(src, g.x, g.y, C.boom, { dmg: C.dmg, elem: 'fire', status: 'burn', sdur: 2, knock: 260, down: true }, 0); } });
  addFx({ x: d.x, y: d.y, z: 0, dur: C.dur, draw(c) { const k = this.t / this.dur, X = sx(d.x), Y = sy(d.y, 46), r = 34 + Math.sin(this.t * 30) * 3 - k * 14; for (let i = 0; i < 3; i++) { const f = 1 - (this.t * 1.5 + i / 3) % 1; drawFlat(c, 'windswirl', X, sy(d.y, 0), C.r * f / 0.81, { col: '#ff9a4a', rot: this.t * 5 + i * 2, alpha: 0.9 * (1 - f) + 0.1 }); }
    drawSpr(c, 'softglow', X, Y, r * 6, 0, { col: '#ff7a1a', alpha: 0.9 }); drawSpr(c, 'eclipse', X, Y, r * 4.2, 0, { col: '#ff7a2a', rot: this.t * 3 }); drawSpr(c, 'explosion', X, Y, r * 2.3, 0, { rot: -this.t * 5, add: false }); drawSpr(c, 'softglow', X, Y, r * 2.2, 0, { alpha: 0.6 + 0.4 * k }); } });
  msTicker(dt => { if ((t += dt) > C.dur || !game.dungeon || game.dungeon.room !== room) return true; const me = msSelf(); if (!me || me.dead || me.st === 'held') return false; const dx = d.x - me.x, dy = d.y - me.y, D = Math.hypot(dx, dy / GR); if (D > C.r || D < 6) return false; const v = 130 * (me.z > 4 ? 1.3 : 1) * dt / D; me.x = clamp(me.x + dx * v, 20, msRoomW() - 20); me.y = clamp(me.y + dy * v, 4, DEPTH - 4); return false; });
}
MS_MIRROR.pwCollapse = (m, d) => pwCollapseRun(d);
