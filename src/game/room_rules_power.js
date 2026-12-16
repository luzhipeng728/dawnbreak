/* =====================================================================
   能源中心的地图规则（docs/POWER_STATION.md）：接在 room_rules.js 后面，写法和那里一样（ROOM_RULES[kind]）
   boiler 锅炉压力：压力一直涨，敲开阀门放气——蒸汽柱只烫怪；顶满以后整间爆一次，只有蒸汽柱里没事
   belt   传送带：三条带子各走各的，尽头是熔炉；打拨杆全部反向；头顶的钢包往带子上倒钢水，钢水会跟着带子走
   还有：燃烧的皮兹倒下后的塌缩（pwCollapse）、起重机电闸（pwBreaker，领主房的萨穆尔看它）
   ===================================================================== */
const pwGrad = (G, L) => { for (const [k, col] of L) G.addColorStop(k, col); return G; };   // 渐变在局部坐标里建一次，之后每帧复用
class PwPropModel extends MtObjModel {
  draw(c, pose, t = 0) {
    const h = this.h, sh = this.shape, e = this.ent, off = e && e.mtOff;
    c.save(); c.lineJoin = 'round'; c.strokeStyle = '#140c10'; c.lineWidth = 3;
    const box = (x, y, w, hh, f) => { c.fillStyle = f; c.fillRect(x, y, w, hh); c.strokeRect(x, y, w, hh); };
    if (sh === 'valve') {   // 黄铜立管 + 红色手轮；放过气的一阵子手轮发暗
      box(-h * 0.24, -h * 0.1, h * 0.48, h * 0.1, '#4a3a34'); box(-h * 0.1, -h * 0.62, h * 0.2, h * 0.54, '#b07a3a'); box(-h * 0.15, -h * 0.34, h * 0.3, h * 0.08, '#d8a050'); box(-h * 0.15, -h * 0.66, h * 0.3, h * 0.1, '#d8a050');
      const a = off ? t * 1.2 : Math.sin(t * 3) * 0.06, hot = !off && PW_HOT > 0.7; c.save(); c.translate(0, -h * 0.82); c.rotate(a); c.strokeStyle = '#140c10'; c.lineWidth = h * 0.15; c.beginPath(); c.arc(0, 0, h * 0.2, 0, TAU); c.stroke(); c.strokeStyle = off ? '#6a4a48' : hot && Math.sin(t * 14) > 0 ? '#ffb0a0' : '#e03a2a'; c.lineWidth = h * 0.085; c.beginPath(); c.arc(0, 0, h * 0.2, 0, TAU); c.stroke();
      for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(i * TAU / 4) * h * 0.19, Math.sin(i * TAU / 4) * h * 0.19); c.stroke(); } c.fillStyle = '#d8a050'; c.beginPath(); c.arc(0, 0, h * 0.06, 0, TAU); c.fill(); c.restore();
    } else if (sh === 'lever') {   // 拨杆：底座 + 往左 / 往右倒的杆
      box(-h * 0.32, -h * 0.2, h * 0.64, h * 0.2, '#3a3a42'); for (let i = 0; i < 4; i++) { c.fillStyle = i % 2 ? '#1c1c20' : '#f0c030'; c.fillRect(-h * 0.3 + i * h * 0.15, -h * 0.17, h * 0.15, h * 0.06); }
      const P = rrNow(), f = P && P.kind === 'belt' ? P.lean ?? 1 : 1; c.save(); c.translate(0, -h * 0.2); c.rotate(f * 0.55); c.lineWidth = h * 0.13; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -h * 0.62); c.stroke(); c.strokeStyle = '#b8c0c8'; c.lineWidth = h * 0.07; c.stroke(); c.fillStyle = '#ffb030'; c.strokeStyle = '#140c10'; c.lineWidth = 3; c.beginPath(); c.arc(0, -h * 0.68, h * 0.12, 0, TAU); c.fill(); c.stroke(); c.restore();
    } else if (sh === 'pwGen') {   // 蒸汽发电机：卧式锅炉 + 飞轮 + 烟囱；快坏了飞轮打颤、炉门冒黑烟
      const S = this.state(), bad = e && e.hpMax ? 1 - clamp(e.hp / e.hpMax, 0, 1) : 0, hot = e && e.mtOff ? 0 : 1, shk = bad > 0.5 ? Math.sin(t * 50) * 1.6 : 0; c.translate(shk, 0);
      for (let i = 0; i < 4; i++) { const k = (t * 0.45 + i / 4) % 1; c.globalAlpha = (1 - k) * 0.5; c.fillStyle = bad > 0.5 ? '#4a4048' : '#e8eef4'; c.beginPath(); c.arc(-h * 0.3 + Math.sin(i * 2 + t) * 5 + k * 10, -h * (1.04 + k * 0.5), h * (0.07 + k * 0.13), 0, TAU); c.fill(); } c.globalAlpha = 1;
      box(-h * 0.66, -h * 0.1, h * 1.3, h * 0.1, '#3a3440'); for (const x of [-0.46, 0.14]) box(h * x, -h * 0.2, h * 0.14, h * 0.12, '#55484e'); box(-h * 0.38, -h * 1.02, h * 0.16, h * 0.4, '#5c4a4c'); box(-h * 0.42, -h * 1.07, h * 0.24, h * 0.08, '#8a6a4a');
      c.fillStyle = this.gBody ??= pwGrad(c.createLinearGradient(0, -h * 0.72, 0, -h * 0.16), [[0, '#e2ac62'], [0.35, '#b0703a'], [1, '#5e3420']]); c.beginPath(); c.roundRect(-h * 0.6, -h * 0.72, h * 0.92, h * 0.56, h * 0.16); c.fill(); c.stroke();
      c.fillStyle = '#7c4a2a'; for (const x of [-0.5, 0.14]) { c.fillRect(h * x, -h * 0.71, h * 0.07, h * 0.54); c.strokeRect(h * x, -h * 0.71, h * 0.07, h * 0.54); } c.fillStyle = '#2a1c1c'; c.beginPath(); c.arc(-h * 0.16, -h * 0.4, h * 0.17, 0, TAU); c.fill(); c.stroke();
      c.fillStyle = (this.gFire ??= [])[hot] ??= pwGrad(c.createRadialGradient(-h * 0.16, -h * 0.36, 1, -h * 0.16, -h * 0.38, h * 0.15), hot ? [[0, '#fff0b0'], [0.5, '#ff9a3a'], [1, '#b83a1a']] : [[0, '#4a3a3a'], [0.5, '#33282a'], [1, '#2a1c1c']]); c.globalAlpha = 0.82 + 0.18 * Math.sin(t * 11); c.beginPath(); c.arc(-h * 0.16, -h * 0.4, h * 0.13, 0, TAU); c.fill(); c.globalAlpha = 1; c.lineWidth = 2.6; for (const x of [-0.22, -0.16, -0.1]) { c.beginPath(); c.moveTo(h * x, -h * 0.52); c.lineTo(h * x, -h * 0.28); c.stroke(); }
      c.save(); c.translate(h * 0.42, -h * 0.36); c.rotate(t * (bad > 0.5 ? 3 : 6)); c.strokeStyle = '#140c10'; c.lineWidth = h * 0.12; c.beginPath(); c.arc(0, 0, h * 0.25, 0, TAU); c.stroke(); c.strokeStyle = '#8e98a6'; c.lineWidth = h * 0.065; c.beginPath(); c.arc(0, 0, h * 0.25, 0, TAU); c.stroke(); c.lineWidth = h * 0.045; for (let i = 0; i < 5; i++) { const a = i * TAU / 5; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a) * h * 0.24, Math.sin(a) * h * 0.24); c.stroke(); } c.fillStyle = '#e0b050'; c.strokeStyle = '#140c10'; c.lineWidth = 2.6; c.beginPath(); c.arc(0, 0, h * 0.075, 0, TAU); c.fill(); c.stroke(); c.restore();
      c.fillStyle = '#ffd83a'; c.strokeStyle = '#140c10'; c.lineWidth = 2; c.beginPath(); c.moveTo(h * 0.04, -h * 0.66); c.lineTo(-h * 0.04, -h * 0.5); c.lineTo(h * 0.02, -h * 0.5); c.lineTo(-h * 0.01, -h * 0.38); c.lineTo(h * 0.09, -h * 0.55); c.lineTo(h * 0.03, -h * 0.55); c.closePath(); c.fill(); c.stroke();
      if (bad > 0.25) { c.lineWidth = 2; c.strokeStyle = '#1a1014'; c.beginPath(); c.moveTo(-h * 0.5, -h * 0.6); c.lineTo(-h * 0.36, -h * 0.5); c.lineTo(-h * 0.4, -h * 0.36); if (bad > 0.6) { c.moveTo(h * 0.26, -h * 0.64); c.lineTo(h * 0.12, -h * 0.46); c.lineTo(h * 0.2, -h * 0.3); } c.stroke(); } if (S.fuse > 0) c.globalAlpha = 1;
    } else {   // breaker：起重机电闸箱，亮着绿灯 / 关了红灯
      box(-h * 0.3, -h, h * 0.6, h * 0.96, off ? '#4a4a50' : '#d8902a'); box(-h * 0.22, -h * 0.9, h * 0.44, h * 0.34, '#22262c'); c.fillStyle = off ? '#ff4a3a' : Math.sin(t * 5) > -0.4 ? '#8aff7a' : '#3a7a34'; c.beginPath(); c.arc(0, -h * 0.73, h * 0.09, 0, TAU); c.fill(); c.stroke();
      c.fillStyle = '#f4ead0'; c.beginPath(); c.moveTo(h * 0.06, -h * 0.5); c.lineTo(-h * 0.1, -h * 0.26); c.lineTo(0, -h * 0.26); c.lineTo(-h * 0.06, -h * 0.06); c.lineTo(h * 0.12, -h * 0.34); c.lineTo(h * 0.02, -h * 0.34); c.closePath(); c.fill(); c.lineWidth = 2; c.stroke();
    }
    c.restore();
  }
}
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
    const X = WW / 2, Y = 62, r = 30, k = P.p / 100, warn = P.warn > 0, sh = warn ? Math.sin(game.t * 70) * 2.4 : k > 0.7 ? Math.sin(game.t * 40) * (k - 0.7) * 4 : 0, A = v => Math.PI * (0.8 + 1.4 * v);
    c.save(); c.translate(X + sh, Y); c.fillStyle = '#b07a3a'; c.strokeStyle = '#1a0e0a'; c.lineWidth = 3; c.beginPath(); c.arc(0, 0, r + 6, 0, TAU); c.fill(); c.stroke(); c.fillStyle = warn && Math.sin(game.t * 20) > 0 ? '#ffd0c0' : '#f6ecd6'; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill(); c.lineWidth = 2; c.stroke();
    c.lineWidth = 6; c.strokeStyle = '#5aa05a'; c.beginPath(); c.arc(0, 0, r - 6, A(0), A(0.6)); c.stroke(); c.strokeStyle = '#e8a030'; c.beginPath(); c.arc(0, 0, r - 6, A(0.6), A(0.82)); c.stroke(); c.strokeStyle = '#d83a2a'; c.beginPath(); c.arc(0, 0, r - 6, A(0.82), A(1)); c.stroke();
    c.rotate(A(k)); c.strokeStyle = '#1a0e0a'; c.lineWidth = 3.4; c.beginPath(); c.moveTo(-6, 0); c.lineTo(r - 8, 0); c.stroke(); c.fillStyle = '#1a0e0a'; c.beginPath(); c.arc(0, 0, 4, 0, TAU); c.fill(); c.restore();
    if (!warn) uiTextWorld2(c, '压力 ' + Math.round(P.p) + '%', X, Y + 51, k > 0.82 ? '#ff8a6a' : k > 0.6 ? '#ffd070' : '#f0e6d0');
    if (warn) { c.save(); c.globalAlpha = 0.1 + 0.08 * Math.sin(game.t * 18); c.fillStyle = '#ff4a2a'; c.fillRect(0, 0, WW, WH); c.restore(); uiTextWorld(c, P.warn.toFixed(1), X, Y + 70, '#ff8a6a'); }
  },
  hud: P => (P.warn > 0 ? '躲进蒸汽柱！' : '锅炉压力 ' + Math.round(P.p) + '%') };
// 蒸汽柱：一团团往上冒的白气 + 地上的圈；y 排序跟着阀门走，人站进去能看见
function pwSteamFx(x, y, life) {
  msGround((c, g) => { const k = g.t / life, a = Math.min(1, g.t * 4) * Math.min(1, (1 - k) * 4), X = sx(x), Y = sy(y, 0), r = PW_STEAM.r; if (X < -r || X > WW + r) return; c.save(); c.globalAlpha = 0.26 * a; c.fillStyle = '#e8f4ff'; c.beginPath(); c.ellipse(X, Y, r, r * GR, 0, 0, TAU); c.fill(); c.globalAlpha = 0.85 * a; c.strokeStyle = '#ffffff'; c.lineWidth = 2.5; c.setLineDash([10, 7]); c.lineDashOffset = -game.t * 40; c.stroke(); c.restore(); }, { dur: life });
  for (const [dy, al] of [[-26, 0.3], [24, 0.16]]) addFx({ x, y: y + dy, z: 0, dur: life, draw(c) {
    const a = Math.min(1, this.t * 4) * Math.min(1, (this.dur - this.t) * 1.6), X = sx(x), Y = sy(y + dy * 0.7, 0); if (X < -140 || X > WW + 140) return; c.save(); c.fillStyle = '#f2f8ff';
    for (let i = 0; i < 11; i++) { const u = (this.t * 0.75 + i / 11) % 1, w = Math.sin(i * 7.3 + this.t * 2) * PW_STEAM.r * 0.55; c.globalAlpha = al * a * Math.sin(Math.PI * Math.min(1, u * 1.1)); c.beginPath(); c.arc(X + w * (0.5 + u * 0.6), Y - u * 190, 20 + u * 34, 0, TAU); c.fill(); } c.restore(); } });
}
MS_TRAIT_HOOKS.pwValve = { damaged(m) { m.hp = m.hpMax; if (m.puppet || m.mtOff) return; const P = rrNow(); if (!P || P.kind !== 'boiler' || !rrOn(P) || m.pwHitT > game.t) return; m.pwHitT = game.t + 0.12; m.rrHits = (m.rrHits || 0) + 1; if (m.rrHits < (P.warn > 0 ? 1 : 2)) return; m.rrHits = 0; ROOM_RULES.boiler.vent(P, m); } };
MS_MIRROR.pwVent = (m, d) => { const P = rrNow(); if (P && P.kind === 'boiler') { P.p = d.p; ROOM_RULES.boiler.steam(P, msNetEnt(d.id), d.x, d.y); } };
MS_MIRROR.pwAlarm = () => { const P = rrNow(); if (P && P.kind === 'boiler') ROOM_RULES.boiler.alarm(P); };

/* ================= belt 传送带 ================= */
const PW_LANES = 3, PW_MOUTH = 46; let PW_MOUTH_G = null;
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
    const st = 64, L0 = cam.x - st, L1 = cam.x + WW + st, hh = DEPTH / PW_LANES; c.save();
    for (let l = 0; l < PW_LANES; l++) {
      const y0 = sy(l * hh + 3, 0), y1 = sy((l + 1) * hh - 3, 0), s = Math.sign(P.dir[l] * (P.v || P.flip)) || 1, on = P.wait <= 0, off = ((P.roll[l] % st) + st) % st, a = Math.max(L0, 0), b = Math.min(L1, P.W);
      c.globalAlpha = 0.5; c.fillStyle = l % 2 ? '#1c1e24' : '#24262e'; c.fillRect(sx(a), y0, b - a, y1 - y0); c.globalAlpha = 0.9; c.fillStyle = '#0e0f13'; c.fillRect(sx(a), y0, b - a, 2); c.fillRect(sx(a), y1 - 2, b - a, 2);
      c.globalAlpha = on ? 0.75 : 0.3; c.strokeStyle = '#e8b030'; c.lineWidth = 5; c.lineCap = 'round'; const my = (y0 + y1) / 2, q = (y1 - y0) * 0.24;
      for (let x = Math.floor(a / st) * st + off; x < b; x += st) { if (x < a + 10 || x > b - 10) continue; const X = sx(x); c.beginPath(); c.moveTo(X - s * 8, my - q); c.lineTo(X + s * 6, my); c.lineTo(X - s * 8, my + q); c.stroke(); }
      const mx = s > 0 ? P.W - PW_MOUTH : PW_MOUTH, X = sx(mx); if (X > -80 && X < WW + 80) { const gl = 0.55 + 0.2 * Math.sin(game.t * 8 + l); c.globalAlpha = on ? gl : 0.25; c.save(); c.translate(X, 0); c.scale(s, 1); c.fillStyle = PW_MOUTH_G ??= pwGrad(c.createLinearGradient(-60, 0, 46, 0), [[0, 'rgba(255,120,30,0)'], [0.6, 'rgba(255,130,40,.9)'], [1, '#fff0b0']]); c.fillRect(-60, y0 + 2, 106, y1 - y0 - 4); c.restore(); }
    }
    for (const q of P.pools) { const X = sx(q.x), Y = sy(q.y, 0), k = Math.min(1, (q.life - q.t) / 1.5), r = q.r * (0.6 + 0.4 * k); if (X < -r || X > WW + r) continue; c.globalAlpha = 0.92 * k; c.fillStyle = '#5a1c08'; c.beginPath(); c.ellipse(X, Y, r, r * GR, 0, 0, TAU); c.fill(); c.fillStyle = '#ff8a2a'; c.beginPath(); c.ellipse(X, Y, r * 0.88, r * 0.86 * GR, 0, 0, TAU); c.fill(); c.fillStyle = '#ffe9a0'; c.beginPath(); c.ellipse(X + Math.sin(game.t * 3 + q.i) * 6, Y, r * 0.5, r * 0.44 * GR, 0, 0, TAU); c.fill(); }
    c.restore();
  },
  // 机器人：快被送进炉口就往回走；钢水绕开
  bot(P, p) { if (P.wait > 0) return null; const [x, s] = this.mouth(P, pwLane(p.y)); if (s && Math.abs(p.x - x) < 130) return { x: clamp(x - s * 260, 60, P.W - 60), y: p.y, why: 'belt' }; const q = P.pools.find(q => inGround(p, q.x, q.y, q.r + 12)); return q ? { x: p.x, y: clamp(p.y + (p.y > q.y ? 1 : -1) * 60, 8, DEPTH - 8), why: 'belt' } : null; },
  hud: P => { const n = game.dungeon && game.dungeon.pwOff || 0, T = game.dungeon ? pwBreakerRooms(game.dungeon).length : 0; return T ? '起重机电闸 ' + n + '/' + T : ''; } };
function pwLadleFx(x, y, d) {
  addFx({ x, y: y + 2, z: 0, dur: d + 0.7, draw(c) {
    const k = Math.min(1, this.t / (d * 0.65)), X = sx(x) + (1 - k * k * (3 - 2 * k)) * 260, Y = sy(y, 210), pour = this.t > d - 0.25, tilt = pour ? Math.min(1, (this.t - d + 0.25) * 5) * 0.9 : 0, a = Math.min(1, (this.dur - this.t) * 3);
    c.save(); c.globalAlpha = a; c.strokeStyle = '#2a2a30'; c.lineWidth = 5; c.beginPath(); c.moveTo(X, -10); c.lineTo(X, Y - 46); c.stroke(); c.lineWidth = 3; c.beginPath(); c.moveTo(X - 30, Y - 20); c.lineTo(X, Y - 48); c.lineTo(X + 30, Y - 20); c.stroke();
    if (pour) { const w = 9 + Math.sin(this.t * 40) * 2, G = c.createLinearGradient(0, Y, 0, sy(y, 0)); G.addColorStop(0, '#fff3b0'); G.addColorStop(1, '#ff8a2a'); c.fillStyle = G; c.fillRect(X - w / 2, Y + 4, w, sy(y, 0) - Y - 4); }
    c.translate(X, Y); c.rotate(tilt * 0.5); c.fillStyle = '#4a4a54'; c.strokeStyle = '#141016'; c.lineWidth = 3; c.beginPath(); c.moveTo(-34, -22); c.lineTo(34, -22); c.lineTo(24, 24); c.lineTo(-24, 24); c.closePath(); c.fill(); c.stroke(); c.fillStyle = '#ffb040'; c.beginPath(); c.ellipse(0, -22, 34, 7, 0, 0, TAU); c.fill(); c.stroke(); c.fillStyle = '#e8b030'; c.fillRect(-29, -4, 58, 8); c.strokeRect(-29, -4, 58, 8); c.restore(); } });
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
  addFx({ x: d.x, y: d.y, z: 0, dur: C.dur, draw(c) { const k = this.t / this.dur, X = sx(d.x), Y = sy(d.y, 46), r = 34 + Math.sin(this.t * 30) * 3 - k * 14; c.save(); c.globalCompositeOperation = 'lighter'; const G = c.createRadialGradient(X, Y, 2, X, Y, r * 1.9); G.addColorStop(0, '#fff6c0'); G.addColorStop(0.4, '#ff9a3a'); G.addColorStop(1, 'rgba(255,60,10,0)'); c.fillStyle = G; c.beginPath(); c.arc(X, Y, r * 1.9, 0, TAU); c.fill(); c.strokeStyle = '#ffb060'; c.lineWidth = 2; for (let i = 0; i < 4; i++) { const f = 1 - (this.t * 1.5 + i / 4) % 1; c.globalAlpha = 0.5 * (1 - f); c.beginPath(); c.ellipse(X, sy(d.y, 0), C.r * f, C.r * f * GR, 0, 0, TAU); c.stroke(); } c.restore(); } });
  msTicker(dt => { if ((t += dt) > C.dur || !game.dungeon || game.dungeon.room !== room) return true; const me = msSelf(); if (!me || me.dead || me.st === 'held') return false; const dx = d.x - me.x, dy = d.y - me.y, D = Math.hypot(dx, dy / GR); if (D > C.r || D < 6) return false; const v = 130 * (me.z > 4 ? 1.3 : 1) * dt / D; me.x = clamp(me.x + dx * v, 20, msRoomW() - 20); me.y = clamp(me.y + dy * v, 4, DEPTH - 4); return false; });
}
MS_MIRROR.pwCollapse = (m, d) => pwCollapseRun(d);
