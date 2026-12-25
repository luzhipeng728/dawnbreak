/* =====================================================================
   地图特色规则（docs/MONSTER_TRAITS.md）：普通 / 精英房的“这张图的玩法”，def.roomRule = { use: 'roomRule', kind, …参数, label, counter }
   dark 黑暗与灯 · hazard 地面危险区（怪也会中招）· flow 阵风 · ambush 伏击 · faction 怪物互殴 · cover 掩体 · chain 连线 · timer 限时波次 ·
   curse 诅咒叠层 · order 按序击破 · gravity 牵引 · shell 护壳 · shadow 影子 · ward 图腾法阵 · sealGate 封印门
   每条规则 ROOM_RULES[kind] = { tip(P), mobK 初始怪数倍率, start, update, killed, hold 清房前还有事, ground, over, hud }；P = dungeon.roomRule
   组队：预警 / 伤害各端自己跑（谁挨打谁结算），刷怪和怪物状态只在主机，用 rrNet(名字, 数据) → 队员 MS_MIRROR[名字](null, 数据)
   ===================================================================== */
const ROOM_RULES = {};
const rrNow = () => (game.dungeon && game.dungeon.roomRule) || null;
const rrHost = () => !!game.dungeon && !game.dungeon.guest;
const rrProp = e => !!(e.def_ && e.def_.roomProp);                     // 房间摆设：不算怪（清房、机器人、自动瞄准都不管它）
const rrMobs = () => ents.filter(e => e.team === 'e' && !e.dead && !e.remove && !rrProp(e) && !(e.def_ && e.def_.msObj));
const rrNet = (h, d) => { if (msNet && rrHost()) msNet(null, null, 'room', { h, ...d }); };
const rrOn = P => rrNow() === P && !game.dungeon.room.cleared;
const rrText = (x, y, txt, col = '#ffe070', size = 14) => fxText(txt, x, y, 70, { col, size, dur: 1.1 });
// 地上的圈：边深里透的底 + 描边环，环正好压在判定边上（telering 的环在图的 0.77 处、reticle 在 0.8 处）；reticle 用在站进去有好处的圈
function rrRing(c, X, Y, r, col, { a = 1, fill = 0.34, img = 'telering', rune, spin = 0.4 } = {}) {
  if (X < -r || X > WW + r) return; const rot = game.t * spin, k = img === 'telering' ? 0.77 : 0.8;
  c.save(); c.globalAlpha *= a; teleShade(c, X, Y, r, 0, col, fill); if (rune) drawFlat(c, rune, X, Y, r * 0.94, { col, rot: -rot * 0.8, alpha: 0.4 }); drawFlat(c, img, X, Y, r / k, { col, rot, add: false, alpha: 0.75 }); drawFlat(c, img, X, Y, r / k, { col, rot, alpha: 0.6 }); c.restore();
}
const rrRed = (name, hue) => hue ? tintImg('fx/' + name, hue, hue < 100 ? 1.8 : hue < 200 ? 1.35 : 1.1, 1, [325, 392]) : IMG['fx/' + name];   // 只把图里红色的部分（旗面、牌面）换成别的颜色，金边不动
const rrPt = (P, pad = 80) => [Math.round(pad + P.rng() * (P.W - pad * 2)), Math.round(14 + P.rng() * (DEPTH - 28))];
// 环境伤害也打怪：把怪引进圈里是正经打法（只在主机结算；精英少掉一些）
function rrHurtMobs(P, x, y, r, frac = 0.12) {
  if (!rrHost()) return;
  for (const m of rrMobs()) { if (m.invul > 0 || m.boss || !inGround(m, x, y, r)) continue; const d = Math.max(1, Math.round(m.hpMax * frac * (m.elite ? 0.35 : 1))); m.hp -= d; addNumber(d, m.x, m.y, m.z + 10, { col: P.col || '#ffd070' }); mtStat('rrMobHurt'); if (m.hp <= 0) { m.hp = 0; killEnt(m, game.player, {}); } else if (!(m.superArmor > 0)) addStatus(m, 'stun', 0.5); }
}
const rrSpawn = (P, kind, x, y, o = {}) => spawnMonster(kind, clamp(x, 40, P.W - 40), clamp(y, 8, DEPTH - 8), { ...(game.dungeon.rrO || {}), drop: true, ...o });
const rrPick = () => dungeonMob(game.dungeon.rrPool || game.dungeon.def.mobs);

/* ---- 摆设（主机刷、和怪一样同步给队员；外观按这张图的 rule.look） ---- */
const rrPropDef = (name, o) => { const D = mtObjDef(name, { botSkip: true, ...o }); const s0 = D.onSpawn; return { ...D, roomProp: true, onSpawn(m, so) { const P = rrNow(), L = P && P.look; if (L && o.look) { m.name = L.name || m.name; m.model = new MtObjModel(L.shape || o.shape, L.col || o.col, L.h || o.h); m.model.ent = m; } s0(m, so); } }; };
Object.assign(MON, {
  rrCover: rrPropDef('掩体', { look: true, shape: 'cover', col: '#9a8a70', h: 92, w: 28, traits: { hitHp: 3, rrCover: {} } }),
  rrLamp: rrPropDef('火盆', { look: true, shape: 'lamp', col: '#7c7686', h: 104, traits: { hitHp: 99, rrLamp: {} } }),
  rrNest: rrPropDef('可疑的东西', { look: true, shape: 'coffin', col: '#6a5a4a', h: 96, w: 22, traits: { hitHp: 3, rrNest: {} } }),
});
MON.mtTotem.msTraits = { hitHp: 5, rrWard: {} }; MON.mtGate.msTraits = { hitHp: 12, rrGate: {} };
MS_TRAIT_HOOKS.rrCover = { spawn(m) { const P = rrNow(); if (P && P.hp) m.hp = m.hpMax = P.hp; } };

/* ================= hazard 地面危险区 ================= */
const RR_ZONES = {
  lightning: { col: '#ffe070', elem: 'light', status: 'shock', name: '落雷', fx: g => lightningStrike(g) },
  poison: { col: '#b05aff', elem: 'poison', status: 'poison', name: '毒沼', fx: g => fxBurst(g.x, g.y, 20, g.r * 2, '#b05aff') },
  fire: { col: '#ff7a3a', elem: 'fire', status: 'burn', name: '地火', fx: g => meteorImpact(g, 0.5) },
  thorn: { col: '#7ac85a', elem: null, status: 'bleed', name: '荆棘', fx: g => skyRockFx(g.x, g.y, g.r, '#5a8a3a') },
  slow: { col: '#d8e0f0', elem: null, status: 'slow', name: '蛛网', fx: g => fxBurst(g.x, g.y, 10, g.r * 2, '#e8eef8') },
  steam: { col: '#e8f0f8', elem: 'fire', status: 'burn', name: '蒸汽', fx: g => rrSteamFx(g) },
  oil: { col: '#8a6a3a', elem: null, status: null, name: '油渍', fx: g => fxBurst(g.x, g.y, 6, g.r * 2, '#4a3a20') },
  ice: { col: '#8ad8ff', elem: 'ice', status: 'slow', name: '冰锥', fx: g => skyRockFx(g.x, g.y, g.r, '#a8e4ff') },
};
function rrSteamFx(g) { for (let i = 0; i < 7; i++) addFx({ x: g.x + rnd(-g.r * 0.6, g.r * 0.6), y: g.y + rnd(-8, 8), z: 0, dur: rnd(0.5, 0.9), v: rnd(160, 280), s: rnd(12, 26), rot: rnd(0, TAU), update(dt) { this.z += this.v * dt; }, draw(c) { const k = this.t / this.dur, s = this.s * (0.6 + k) * 2.9; drawSpr(c, 'steampuff', sx(this.x), sy(this.y, this.z), s, 0, { add: false, rot: this.rot + k, alpha: 0.9 * (1 - k) }); } }); sfx.swing(true); }
ROOM_RULES.hazard = {
  tip: P => ({ lightning: '黄圈落雷——把怪引进圈里一起劈', poison: '紫圈变成毒沼，绕开走，怪踩进去也掉血', fire: '红圈喷火，留一片火——怪也怕烫', thorn: '绿圈长出荆棘，踩上去流血', slow: '蛛网粘脚，别在网里挨打', steam: '蒸汽管道喷发，听见声音就换位', oil: '地上的油遇火会连环爆炸', ice: '冰锥从地里刺出，碎冰会滑慢你' })[P.zone] || '看预警圈换位',
  start(dg, P) { P.next = 2.8; P.Z = RR_ZONES[P.zone] || RR_ZONES.fire; P.col = P.Z.col; },
  update(dg, P, dt) {
    if ((P.next -= dt) > 0) return; P.next = Math.max(4, P.every); const Z = P.Z, n = Math.min(4, P.n), me = msSelf(); mtStat('rrHazard');
    for (let i = 0; i < n; i++) { const [x, y] = i === 0 && me && (P.track || P.rng() < 0.5) ? [Math.round(me.x), Math.round(me.y)] : rrPt(P);
      telegraph({ x, y, r: P.r, dur: P.windup, col: Z.col, fire: g => { if (!rrOn(P)) return; Z.fx(g); cam.shake = Math.max(cam.shake, 2);
        if (P.dmg > 0) { msArea(P.source, g.x, g.y, P.r, { dmg: P.dmg, elem: Z.elem, status: Z.status, sdur: 1.6, knock: 60, stun: 0.25 }, 0); rrHurtMobs(P, g.x, g.y, P.r); if (Z.elem === 'fire') msPoolIgnite(P.source, g.x, g.y, P.r); }
        msPoolAt(P.source, g.x, g.y, { r: P.r * 0.9, linger: Math.min(6, P.linger), zone: P.zone, tick: 0.6, frac: 0.008, col: Z.col, boom: 1 }); } }); }
  } };

/* ================= flow 阵风 ================= */
const RR_DIR = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
ROOM_RULES.flow = {
  tip: P => P.dir === 'swirl' ? '气流绕着房间打转——站中间最稳，被卷走时别硬顶' : '阵风来之前先靠上风口，顺风出招能追得更远',
  start(dg, P) { P.next = 4; P.st = 0; },
  vec(P, e) { if (P.dir !== 'swirl') return RR_DIR[P.dir] || RR_DIR.left; const dx = e.x - P.W / 2, dy = (e.y - DEPTH / 2) / GR, d = Math.hypot(dx, dy) || 1; return d < 70 ? [0, 0] : [-dy / d, dx / d * 0.8]; },
  update(dg, P, dt) {
    P.next -= dt; if (P.st === 0) { if (P.next <= 0) { P.st = 1; P.next = P.windup; sfx.swing(true); } return; }
    if (P.st === 1) { if (P.next <= 0) { P.st = 2; P.next = P.gust; mtStat('rrGust'); } return; }
    if (P.next <= 0) { P.st = 0; P.next = P.period; return; }
    const F = P.force * 1.5, push = (e, k) => { const [vx, vy] = this.vec(P, e); e.x = clamp(e.x + vx * F * k * dt, 24, P.W - 24); e.y = clamp(e.y + vy * F * k * GR * dt, 4, DEPTH - 4); };
    const me = msSelf(); if (me && !me.dead && me.st !== 'held' && me.st !== 'down') push(me, me.z > 4 ? 1.5 : 1);
    if (rrHost()) for (const m of rrMobs()) if (!m.boss && !m.msRooted && m.st !== 'held') push(m, (m.z > 4 ? 1.5 : 1) / Math.max(1, m.weight || 1));
    if (P.bend) for (const q of projs) { if (!q.hit) continue; const [vx, vy] = this.vec(P, q); q.vx += vx * F * 2 * dt; q.vy += vy * F * 1.2 * dt; }
  },
  over(c, P) {
    if (!P.st) return; const on = P.st === 2, n = on ? 26 : 10;
    if (P.dir === 'swirl') { const X = sx(P.W / 2), Y = sy(DEPTH / 2, 0); for (let i = 0; i < 4; i++) drawFlat(c, 'windswirl', X, Y, 130 + i * 125, { rot: game.t * (on ? 2.6 : 0.8) / (1 + i * 0.35) + i * 1.9, alpha: on ? 0.28 : 0.15 }); return; }
    const [vx, vy] = RR_DIR[P.dir] || RR_DIR.left, L = on ? 230 : 120;
    for (let i = 0; i < n; i++) { const h = hash2(i, 7), sp = on ? 900 : 260, t = game.t * sp * (0.7 + hash2(i, 3) * 0.6) + i * 137, o = { rot: Math.atan2(vy, vx) + Math.PI, alpha: (on ? 0.5 : 0.28) * (0.6 + 0.4 * hash2(i, 5)) };
      if (vx) drawSpr(c, 'windstreak', ((vx * t) % (WW + 400) + WW + 400) % (WW + 400) - 200, WH * 0.35 + h * WH * 0.62, L, 0, o); else drawSpr(c, 'windstreak', h * WW, ((vy * t * 0.5) % (WH + 200) + WH + 200) % (WH + 200) - 100, L * 0.7, 0, o); }
  },
  hud: P => (P.st === 1 ? '起风了……' : P.st === 2 ? '阵风！' : '') };

/* ================= ambush 伏击 ================= */
// from：ceiling 天上跳下来 | door 门外冲进来 | burrow 从地里钻出 | statue coffin egg mirror 藏在摆设里（先砸碎摆设就不会出来）
// trigger：step 走近 | clear 清完第一批 | timer 定时 | hit 打到它
const RR_NESTS = { statue: ['石像', 'statue2', '#8a8a94', 100], coffin: ['棺材', 'coffin', '#6a4a3a', 100], egg: ['卵', 'egg', '#c8b070', 70], mirror: ['镜子', 'mirror', '#7a6aa0', 110] };
ROOM_RULES.ambush = {
  mobK: 0.75,
  tip: P => RR_NESTS[P.from] ? RR_NESTS[P.from][0] + '里藏着东西——' + (P.trigger === 'hit' ? '没清完怪之前别乱碰' : '先砸碎它，里面的怪就出不来') : { ceiling: '头顶有动静，看见影子就躲开', door: '门外还有援军，别站在门口', burrow: '地面在动，土包鼓起来的地方会钻出怪' }[P.from],
  start(dg, P, room, first) {
    P.n = Math.min(4, P.n); P.sprung = 0; P.next = P.trigger === 'timer' ? P.interval || 8 : 0; const N = RR_NESTS[P.from]; if (N) P.look ??= { name: N[0], shape: N[1], col: N[2], h: N[3] };
  },
  spawned(dg, P) { if (!RR_NESTS[P.from]) return; for (let i = 0; i < P.n; i++) { const m = rrSpawn(P, 'rrNest', 300 + (P.W - 420) * (i + 0.5) / P.n, i % 2 ? DEPTH - 18 : 16); m.hp = m.hpMax = 3; } },
  foes: () => msFoes({ team: 'e' }).filter(t => !t.summon),
  update(dg, P, dt) {
    if (!rrHost()) return;
    if (RR_NESTS[P.from]) {
      const L = ents.filter(e => e.kind === 'rrNest' && !e.dead && !e.remove && !e.rrT); if (P.trigger === 'timer') { if ((P.next -= dt) <= 0 && L.length) { P.next = P.interval || 8; this.hatch(P, L[0]); } }
      else if (P.trigger === 'step') for (const e of L) if (this.foes().some(t => Math.hypot(t.x - e.x, (t.y - e.y) / GR) < 120)) this.hatch(P, e);
      return;
    }
    if (P.sprung >= (P.trigger === 'timer' ? 2 : 1)) return;
    if (P.trigger === 'timer' ? (P.next -= dt) <= 0 : P.trigger === 'step' && this.foes().some(t => Math.abs(t.x - P.W / 2) < 160)) { P.next = P.interval || 12; this.spring(P); }
  },
  hold(dg, P) { if (P.trigger !== 'clear' && !(P.trigger === 'hit' && !RR_NESTS[P.from]) || P.sprung) return false; this.spring(P); return true; },   // hit：一下都没打就清场了（环境伤害 / 怪自爆）也要出来
  struck(P) { if (P.trigger === 'hit' && !RR_NESTS[P.from] && !P.sprung) this.spring(P); },
  spring(P) {
    P.sprung++; mtStat('rrAmbush'); const L = [], me = this.foes()[0] || game.player, n = Math.min(3, P.n);
    for (let i = 0; i < n; i++) L.push(P.from === 'door' ? [i % 2 ? P.W - 36 : 36, Math.round(DEPTH * (i + 1) / (n + 1))] : [Math.round(clamp(me.x + (i - (n - 1) / 2) * 130, 60, P.W - 60)), Math.round(clamp(me.y + (i % 2 ? 26 : -22), 10, DEPTH - 10))]);
    mtHoldRoom(P.tell + 0.4); rrAmbushFx(P, L); rrNet('rrAmbush', { l: L });
    game.after(P.tell, () => { if (rrNow() !== P) return; for (const [x, y] of L) { const k = rrPick(); if (!k) continue; const m = rrSpawn(P, k, x, y); m.aiCd = 0.5; m.mtSeen = true; if (m.msDisg) mtDisgOff(m); if (P.from === 'ceiling') { m.z = 260; m.vz = -420; m.setState('jump'); } else if (P.from === 'burrow') { m.z = 2; m.vz = 300; m.setState('jump'); } else { m.face = x < P.W / 2 ? 1 : -1; m.vx = m.face * 260; } } });
  },
  hatch(P, e) { e.rrT = game.t + P.tell; e.mtTell = e.rrT; mtHoldRoom(P.tell + 0.3); rrNet('rrHatch', { id: e.nid }); mtStat('rrHatch'); sfx.swing(false);
    game.after(P.tell, () => { if (e.dead || e.remove || rrNow() !== P) return; e.remove = true; e.dead = true; e.deadT = 9; this.out(P, e.x, e.y); }); },
  out(P, x, y) { const k = rrPick(); if (!k) return; fxBurst(x, y, 40, 190, '#ffd0a0'); sfx.boom(0.5); const m = rrSpawn(P, k, x, y); m.mtSeen = true; if (m.msDisg) mtDisgOff(m); m.aiCd = 0.5; },
  ground() { } };
MS_TRAIT_HOOKS.rrNest = { spawn(m) { m.hp = m.hpMax = 3; }, death(m, c) { const P = rrNow(); if (!P || P.kind !== 'ambush') return; if (P.trigger === 'hit') { mtHoldRoom(0.8); const x = m.x, y = m.y; game.after(0.5, () => { if (rrNow() === P) ROOM_RULES.ambush.out(P, x, y); }); } else rrText(m.x, m.y, '里面的怪出不来了', '#9affc0'); } };
function rrAmbushFx(P, L) { for (const [x, y] of L) if (P.from === 'door') { const d = x < P.W / 2 ? 1 : -1; telegraph({ x, y, kind: 'line', len: 260 * d, face: 1, hw: 22, dur: P.tell, col: '#ff5a3a' }); } else telegraph({ x, y, r: 46, dur: P.tell, col: P.from === 'burrow' ? '#c8924a' : '#ff6a4a', fire: g => { fxDust(g.x, g.y, 12, 30); cam.shake = Math.max(cam.shake, 4); msArea(P.source, g.x, g.y, 46, { dmg: 0.6, stun: 0.3, knock: 120 }, 0); } }); rrText(L[0][0], L[0][1], { ceiling: '上面！', burrow: '脚下！', door: '援军来了！' }[P.from] || '伏击！', '#ff8a5a', 18); sfx.swing(true); }
MS_MIRROR.rrAmbush = (m, d) => { const P = rrNow(); if (P) rrAmbushFx(P, d.l); };
MS_MIRROR.rrHatch = (m, d) => { const e = msNetEnt(d.id); if (e) e.mtTell = game.t + 1; };

/* ================= faction 怪物互殴 ================= */
ROOM_RULES.faction = {
  tip: () => '两伙怪互相看不顺眼——先让它们打，再收拾剩下的',
  start(dg, P) { P.tk = 0; },
  update(dg, P, dt) {
    if ((P.tk -= dt) > 0) return; P.tk = 0.4;
    for (const m of rrMobs()) { if (m.rrF === P || m.elite) continue; const s = P.a.includes(m.kind) ? 1 : P.b.includes(m.kind) ? 2 : 0; if (!s) continue; m.rrF = P; m.mtSide = s; rrSideFx(m, s); if (rrHost()) rrRetarget(m, e => { const T = rrRival(e), pl = game.player; return T && mtGap(e, T) < 420 && !(e.rrHitT > game.t) && (!pl || mtGap(e, T) < mtGap(e, pl) + 60) ? T : null; }); }
  } };
const rrSideFx = (m, s) => addFx({ x: m.x, y: m.y, z: 0, dur: 1e9, update() { this.x = m.x; this.y = m.y; if (m.dead || m.remove || !m.mtSide) this.t = this.dur; }, draw(c) { if (m.msDisg) return; drawSpr(c, rrRed('warflag', s === 1 ? 0 : 215), sx(m.x) - 4, sy(m.y, m.z + m.h * (m.scale || 1)) - 8, 0, 30, { add: false, ax: 0.12, ay: 1, rot: 0.06 * Math.sin(game.t * 5 + m.id) }); } });
// 最近的对头（每 0.25 秒重新找一次）
function rrRival(e) {
  if (!(e.rrTgT > game.t)) { e.rrTgT = game.t + 0.25; let b = null, bd = 1e9; for (const t of ents) if (t.mtSide && t.mtSide !== e.mtSide && !t.dead && !t.remove && !t.msDisg && t.st !== 'down') { const d = mtGap(e, t); if (d < bd) { bd = d; b = t; } } e.rrTg = b; }
  const T = e.rrTg; return T && !T.dead && !T.remove && T.st !== 'down' ? T : null;
}
// 换目标：这一帧的 AI 把 game.player 换成 pick(怪) 返回的对象（和组队主机同一个办法）；返回 null = 照常打玩家
function rrRetarget(m, pick) {
  const base = m.aiInner || m.control, ctl = (e, dt) => { const T = !e.dead && !(e.status && e.status.taunt) ? pick(e) : null; if (!T) return base(e, dt); const p0 = game.player, r0 = game.realPlayer; game.realPlayer = r0 || p0; game.player = T; try { return base(e, dt); } finally { game.player = p0; game.realPlayer = r0; } };
  ctl.aiBase = base.aiBase || base; m.control = ctl;
}

/* ================= cover 掩体 ================= */
ROOM_RULES.cover = {
  tip: P => ({ projectile: '躲在掩体后面，远程打不到你；怪也会躲——砸了它', beam: '光束打不穿石柱，站到柱子后面', both: '掩体能挡子弹和光束，但挨多了会碎' })[P.blocks] || '利用掩体',
  start(dg, P) { P.tk = 0; },
  spawned(dg, P) { const n = Math.min(4, P.count); for (let i = 0; i < n; i++) this.put(P, i, n); },
  put(P, i, n) { const m = rrSpawn(P, 'rrCover', 300 + (P.W - 420) * (i + 0.5) / n, DEPTH * (i % 2 ? 0.7 : 0.3)); m.rrI = i; return m; },
  update(dg, P, dt) {
    const L = ents.filter(e => e.kind === 'rrCover' && !e.dead && !e.remove);
    if (P.rebuild && rrHost() && (P.tk += dt) > 18) { P.tk = 0; const n = Math.min(4, P.count), i = [...Array(n).keys()].find(i => !L.some(e => e.rrI === i)); if (i !== undefined) this.put(P, i, n); }
  } };
// 子弹被掩体挡住（engine/proj.js 在投射物移动之后、判命中之前问）
function rrShotBlocked(q) {
  const P = rrNow(); if (!P || P.kind !== 'cover' || P.blocks === 'beam' || q.w > 48 || q.noErase) return false;
  const C = ents.find(e => e.kind === 'rrCover' && !e.dead && !e.remove && Math.abs(q.x - e.x) < e.w + q.w && Math.abs(q.y - e.y) < 22 && q.z < e.h); if (!C) return false;
  spark(q.x, q.y, q.z, '#ffe0a0', 6, 160, 0.25); sfx.hit('blunt', false); q.hit = null; q.culled = true; mtStat('rrCoverBlock'); if (rrHost() && --C.hp <= 0) { C.hp = 0; killEnt(C, game.player, {}); } return true;
}
// 光束被掩体挡住：返回光束真正能打到的 x（激光招式每帧调）
function rrBeamClip(x0, x1, y, hw) { const P = rrNow(); if (!P || P.kind !== 'cover' || P.blocks === 'projectile') return x1; const d = Math.sign(x1 - x0) || 1; let x = x1; for (const e of ents) if (e.kind === 'rrCover' && !e.dead && !e.remove && Math.abs(e.y - y) < hw + 14 && (e.x - x0) * d > 0 && (e.x - x) * d < 0) x = e.x; if (x !== x1) mtStat('rrBeamBlock'); return x; }

/* ================= chain 连线 ================= */
ROOM_RULES.chain = {
  tip: () => '怪之间的连线会伤人——跳过去，或先杀一端',
  start(dg, P) { P.next = 2; },
  update(dg, P, dt) { if ((P.next -= dt) > 0) return; P.next = 9; for (const m of rrMobs().filter(m => !(m.mtLink && m.mtLink.o) && !m.msDisg).sort((a, b) => (a.nid || a.id) - (b.nid || b.id)).slice(0, 3)) mtChainOn(m, { with: 'any', r: P.linkDist, tick: P.tick, dmg: P.dmg || 0.3, col: P.col || '#d090ff' }, 6.5); } };

/* ================= timer 限时波次 ================= */
ROOM_RULES.timer = {
  mobK: 0.6,
  tip: P => P.heart ? '敌人会去砸中间的冰之心——守住它，别追太远' : '不等清完，下一波就会来——别磨蹭',
  start(dg, P) { P.left = P.waves - 1; P.wt = 0; P.need = P.waves - 1; if (P.heart) { P.hh = 100; rrHeartFx(P); } },
  spawned(dg, P, o, pool) { const n = P.waves > 3 ? 2 : 3; dg.waves = Array.from({ length: P.waves - 1 }, (_, i) => ({ n: n + (P.escalate === 'count' && i === P.waves - 2 ? 1 : 0), o: { ...o, ...(P.escalate === 'elite' && i === P.waves - 2 ? { rrElite: true } : {}) }, pool })); P.left = dg.waves.length; },
  update(dg, P, dt) {
    P.wt += dt; if (rrHost() && dg.waves) { if (dg.waves.length < P.left) this.wave(dg, P); else if (P.left && P.wt >= P.interval) { dg.nextWave(); this.wave(dg, P); } }
    if (P.heart && P.hh > 0) { let n = 0; for (const m of rrMobs()) { if (rrHost() && m.rrF !== P) { m.rrF = P; rrRetarget(m, e => { const p = game.player; if (!p || mtGap(e, p) <= 220 || !(P.hh > 0)) return null; if (P.hFor !== p) { P.hFor = p; P.hTg = Object.assign(Object.create(p), { x: P.W / 2, y: DEPTH / 2, z: 0 }); } return P.hTg; }); } if (Math.hypot(m.x - P.W / 2, (m.y - DEPTH / 2) / GR) < 110 && m.st !== 'down' && m.st !== 'hit') n++; } P.hh -= n * 2.2 * dt; if (P.hh <= 0) { P.hh = 0; fxBurst(P.W / 2, DEPTH / 2, 40, 260, '#8ad8ff'); sfx.boom(1); rrText(P.W / 2, DEPTH / 2, '冰之心碎了——敌人暴怒！', '#ff8a8a', 20); const me = msSelf(); if (me && !me.dead) msTrueHit(P.source, me, 0.12); if (rrHost()) for (const m of rrMobs()) msBuff(m, { kind: 'enrage', target: 'self', dur: 10, amt: 0.3 }); mtStat('rrHeartBroken'); } }
  },
  wave(dg, P) { P.left = dg.waves.length; P.wt = 0; mtStat('rrWave'); rrNet('rrWave', { l: P.left }); if (P.escalate === 'speed') for (const m of rrMobs()) if (!m.rrFast) { m.rrFast = true; m.speed *= 1.15; } },
  hud: P => (P.left > 0 ? '下一波 ' + Math.max(0, P.interval - P.wt).toFixed(0) + ' 秒 · 还有 ' + P.left + ' 波' : '最后一波') + (P.heart ? ' · 冰之心 ' + Math.ceil(P.hh) + '%' : '') };
MS_MIRROR.rrWave = (m, d) => { const P = rrNow(); if (P && P.kind === 'timer') { P.left = d.l; P.wt = 0; } };
function rrHeartFx(P) { addFx({ x: P.W / 2, y: DEPTH / 2, z: 0, dur: 1e9, update() { if (rrNow() !== P || P.hh <= 0) this.t = this.dur; if (P.hh < (this.h0 ?? 100) - 0.4) { this.h0 = P.hh; this.hitT = game.t; } }, draw(c) {
  const X = sx(this.x), Y = sy(this.y, 0), k = 1 - P.hh / 100, bt = Math.max(0, Math.sin(game.t * (3 + k * 5))) ** 6, jx = this.hitT > game.t - 0.12 ? Math.sin(game.t * 90) * 2 : 0;
  drawFlat(c, 'pool_ice', X, Y, 66, { add: false, alpha: 0.85 }); drawSpr(c, 'softglow', X, Y - 50, 170 + bt * 26, 0, { col: '#6ac8ff', alpha: 0.4 + bt * 0.25 });
  drawSpr(c, IMG['world/o_iceheart'], X + jx, Y + 2, 0, 104 * (1 + bt * 0.05), { add: false, ay: 1 }); if (k > 0.15) drawSpr(c, 'glasscrack', X + jx, Y - 48, 92, 0, { rot: 0.7, alpha: k * 1.1 });
  const by = sy(this.y, 118); c.fillStyle = '#140c18'; c.fillRect(X - 42, by, 84, 8); c.fillStyle = P.hh > 40 ? '#8ad8ff' : '#ff8a6a'; c.fillRect(X - 41, by + 1, 82 * P.hh / 100, 6); } }); }

/* ================= curse 诅咒叠层 ================= */
ROOM_RULES.curse = {
  tip: P => '诅咒会越叠越厚，叠满就发作——' + ({ altar: '站到祭坛旁边净化', lamp: '站到火盆旁边净化', kill: '杀怪能消一层', move: '别停下脚步，走动能甩掉它' })[P.cleanse],
  start(dg, P) { P.st = 0; P.next = P.every; P.ck = 0; P.mv = 0; if (P.cleanse === 'altar' || P.cleanse === 'lamp') { P.pts = [[P.W * 0.3, 14], [P.W * 0.72, 14]]; const sh = P.altar && P.altar.kind === 'sealGate' ? 'gate' : P.cleanse === 'lamp' ? 'lamp' : 'altar'; for (const [x, y] of P.pts) rrDecor(P, x, y, new MtObjModel(sh, P.cleanse === 'lamp' ? '#7c7686' : '#8a6ab0', sh === 'gate' ? 110 : 92)); } },
  update(dg, P, dt) {
    const me = msSelf(); if (!me || me.dead) return; const near = P.pts && P.pts.some(([x, y]) => Math.hypot(me.x - x, (me.y - y) / GR) < 110), moving = P.cleanse === 'move' && Math.hypot(me.vx || 0, me.vy || 0) > 60;
    if (near || moving) { if (P.st > 0 && (P.ck += dt) > (near ? 0.35 : 1.1)) { P.ck = 0; P.st--; fxAura(me, '#fff0b0', 0.4); mtStat('rrCleanse'); } if (near) return; } else P.ck = 0;
    if ((P.next -= dt) > 0) return; P.next = P.every; P.st = Math.min(P.max, P.st + P.stack); fxAura(me, '#9a4ad0', 0.4);
    if (P.st >= P.max) { P.st = 0; addStatus(me, 'curse', 4, { src: P.source, amt: 0.15 }); msTrueHit(P.source, me, 0.1); rrText(me.x, me.y, '诅咒发作！', '#c080ff', 18); cam.shake = Math.max(cam.shake, 5); mtStat('rrCurseHit'); }
  },
  died(P) { if (P.cleanse === 'kill' && P.st > 0) { P.st--; const me = msSelf(); if (me) fxAura(me, '#fff0b0', 0.4); mtStat('rrCleanse'); } },
  over(c, P) { const me = msSelf(); if (!me || me.dead) return; const X = sx(me.x), Y = sy(me.y, me.z + me.h) - 22, w = Math.min(17, 90 / P.max);
    for (let i = 0; i < P.max; i++) { const on = i < P.st; drawSpr(c, on ? 'st_curse' : tintImg('fx/st_curse', 0, 0.35, 0.3), X + (i - (P.max - 1) / 2) * w, Y, 0, on ? 19 + Math.sin(game.t * 6 + i) : 15, { add: false, alpha: on ? 1 : 0.55 }); }
    if (P.pts) for (const [x, y] of P.pts) rrRing(c, sx(x), sy(y, 0), 110, '#ffe9a0', { a: 0.6 + 0.2 * Math.sin(game.t * 4), fill: 0.22, img: 'reticle' }); } };
const rrDecor = (P, x, y, M) => { const e = M.ent = { hp: 1, hpMax: 1, mtOff: false }; addFx({ x, y, z: 0, dur: 1e9, update() { if (rrNow() !== P) this.t = this.dur; }, draw(c) { c.save(); c.translate(sx(x), sy(y, 0)); M.draw(c, {}, game.t); c.restore(); } }); return e; };

/* ================= order 按序击破 ================= */
const RR_MARK = [0, 50, 215, 125, 285];   // 1~5 号牌面的颜色：红、黄、蓝、绿、紫
ROOM_RULES.order = {
  tip: P => '按头顶的数字顺序击破有奖励，打乱顺序剩下的会' + ({ enrage: '狂暴', heal: '回血', explode: '引爆符文' })[P.penalty],
  start(dg, P) { P.n = Math.min(4, P.n); P.next = 1; P.on = false; P.t0 = 0; },
  update(dg, P, dt) { if (!rrHost() || P.on || (P.t0 += dt) < 0.6) return; const L = rrMobs().filter(m => !m.msDisg); if (L.length < 2) return; P.on = true; const S = []; for (const m of L) if (!S.some(q => q.kind === m.kind)) S.push(m); for (const m of L) if (!S.includes(m)) S.push(m); P.marks_ = S.slice(0, P.n); P.marks_.forEach((m, i) => { m.rrMark = i + 1; rrMarkFx(m, i + 1, P); }); rrNet('rrMarks', { l: P.marks_.map(m => m.nid || 0) }); mtStat('rrOrder'); },
  killed(P, t) {
    const i = t.rrMark, L = P.marks_; if (!i || !L) return; const before = L.filter(m => m.rrMark < i && !m.dead);
    if (!before.length) { rrText(t.x, t.y, '第 ' + i + ' 个，对了！', '#9affc0'); if (L.every(m => m.dead) && !P.bad) this.reward(P, t); return; }
    game.after(1, () => { if (!rrOn(P) || !before.some(m => !m.dead)) return; P.bad = true; mtStat('rrOrderBad'); const R = rrMobs(); rrText(t.x, t.y, '顺序错了！', '#ff6a5a', 18);
      if (P.penalty === 'heal') for (const m of R) { const h = Math.round(m.hpMax * 0.35); m.hp = Math.min(m.hpMax, m.hp + h); addNumber(h, m.x, m.y, m.z + 30, { heal: true }); } else if (P.penalty === 'explode') { const L2 = R.map(m => [Math.round(m.x), Math.round(m.y)]); rrBoom(P, L2); rrNet('rrBoom', { l: L2 }); } else for (const m of R) msBuff(m, { kind: 'enrage', target: 'self', dur: 6, amt: 0.25 }); });
  },
  reward(P, t) { mtStat('rrOrderOk'); rrOrderOk(t.x, t.y); rrNet('rrOrderOk', { x: t.x, y: t.y }); for (const m of rrMobs()) addStatus(m, 'stun', 2.5, { force: true }); } };
const rrBoom = (P, L) => { for (const [x, y] of L) telegraph({ x, y, r: 80, dur: 0.8, col: '#ff7a5a', fire: g => { meteorImpact(g, 0.5); msArea(P.source, g.x, g.y, 80, { dmg: 0.8, knock: 160, down: true }, 0); } }); };
MS_MIRROR.rrBoom = (m, d) => { const P = rrNow(); if (P) rrBoom(P, d.l); };
function rrOrderOk(x, y) { const me = msSelf(); rrText(x, y, '顺序全对！恢复生命，敌人眩晕', '#ffe070', 18); sfx.clear(); if (me && !me.dead) { const h = Math.round(me.hpMax * 0.12); me.hp = Math.min(me.hpMax, me.hp + h); addNumber(h, me.x, me.y, me.z + 40, { heal: true }); } }
MS_MIRROR.rrOrderOk = (m, d) => rrOrderOk(d.x, d.y);
MS_MIRROR.rrMarks = (m, d) => { const P = rrNow(); d.l.forEach((id, i) => { const e = msNetEnt(id); if (e && P && !e.rrMark) rrMarkFx(e, e.rrMark = i + 1, P); }); };
const rrMarkFx = (m, i, P) => addFx({ x: m.x, y: m.y, z: 0, dur: 1e9, update() { this.x = m.x; this.y = m.y + 2; if (m.dead || m.remove) this.t = this.dur; }, draw(c) { const X = sx(m.x), Y = sy(m.y, m.z + m.h * (m.scale || 1)) - 30 + Math.sin(game.t * 3 + i) * 1.5; drawSpr(c, rrRed(P.marks === 'rune' ? 'markrune' : 'markmedal', RR_MARK[i - 1]), X, Y, 0, P.marks === 'rune' ? 40 : 33, { add: false }); uiTextWorld2(c, String(i), X, Y + 5, '#ffffff'); } });

/* ================= gravity 牵引 ================= */
ROOM_RULES.gravity = {
  tip: P => P.target === 'walls' ? '重力把人甩向墙壁，撞墙会晕——往房间中间跑' : '一切都会被吸到中间，吸完就炸——往外跑，把怪留在里面',
  start(dg, P) { P.next = 5; P.st = 0; },
  update(dg, P, dt) {
    P.next -= dt; const cx = P.W / 2, cy = DEPTH / 2, wall = P.target === 'walls';
    if (P.st === 0) { if (P.next > 0) return; P.st = 1; P.next = 1; sfx.boom(0.3); if (!wall) telegraph({ x: cx, y: cy, r: 110, dur: 1 + P.hold, col: '#a070ff', fire: g => { if (!rrOn(P)) return; meteorImpact(g, 0.7); msArea(P.source, g.x, g.y, 110, { dmg: 0.8, knock: 220, down: true }, 0); rrHurtMobs(P, g.x, g.y, 110, 0.18); } }); return; }
    if (P.st === 1) { if (P.next <= 0) { P.st = 2; P.next = P.hold; P.hitW = 0; mtStat('rrPull'); } return; }
    const F = 260 + P.pull * 200, go = (e, k) => { let vx, vy; if (wall) { vx = e.x < cx ? -1 : 1; vy = 0; } else { const dx = cx - e.x, dy = cy - e.y, d = Math.hypot(dx, dy / GR) || 1; if (d < 20) return; vx = dx / d; vy = dy / d; } e.x = clamp(e.x + vx * F * k * dt, 24, P.W - 24); e.y = clamp(e.y + vy * F * k * dt, 4, DEPTH - 4); };
    const me = msSelf(); if (me && !me.dead && me.st !== 'held') { go(me, 0.62); if (wall && !P.hitW && me.invul <= 0 && (me.x < 32 || me.x > P.W - 32)) { P.hitW = 1; applyHit(P.source, me, { dmg: 0.5, stun: 0.5, knock: 0, snd: 'blunt' }, { proj: true, src: { x: me.x - me.face * 10, y: me.y, z: 0, face: me.face } }); rrText(me.x, me.y, '撞墙！', '#ff8a6a'); } }
    if (rrHost()) for (const m of rrMobs()) if (!m.boss && !m.msRooted && m.st !== 'held') go(m, 0.8 / Math.max(1, m.weight || 1));
    if (P.next <= 0) { P.st = 0; P.next = P.period; }
  },
  over(c, P) { if (!P.st) return; const X = sx(P.W / 2), Y = sy(DEPTH / 2, 0), wall = P.target === 'walls', on = P.st === 2; for (let i = 0; i < 5; i++) { const f = (game.t * (on ? 1.2 : 0.7) + i / 5) % 1, r = (wall ? f : 1 - f) * 520; drawFlat(c, 'windswirl', X, Y, r / 0.81, { col: '#a884ff', rot: game.t * (wall ? 1 : 2.4) + i * 1.3, alpha: (on ? 0.4 : 0.22) * (1 - Math.abs(f - 0.5) * 2) }); } if (!wall) drawFlat(c, 'vortex', X, Y, 105, { rot: game.t * 4, alpha: on ? 0.7 : 0.4 }); },
  hud: P => (P.st === 1 ? '重力在聚集……' : '') };

/* ================= shell 护壳 ================= */
ROOM_RULES.shell = {
  tip: P => (P.clock ? '钟声一响，怪' : '怪会定期') + '披上硬壳——连续打碎它，破壳后的几秒伤害更高',
  start(dg, P) { P.next = 3; },
  update(dg, P, dt) { if (!rrHost() || (P.next -= dt) > 0) return; P.next = P.vulnerableEvery; const L = rrMobs().filter(m => !m.rrShell && !m.msDisg).sort((a, b) => b.hp / b.hpMax - a.hp / a.hpMax).slice(0, 3); if (!L.length) return; if (P.clock) { sfx.clear(); rrText(P.W / 2, DEPTH / 2, '当——', '#cfe8ff', 24); } const n = 2 + P.layers * 2; for (const m of L) rrShellOn(m, n); rrNet('rrShell', { l: L.map(m => m.nid || 0), n }); mtStat('rrShell'); } };
function rrShellOn(m, n) { if (!m.boss && !(m.def_ && m.def_.msArch) && !m.puppet) msDriveLegacy(m); m.rrShell = { n, max: n }; msMulSet(m, 'rrShell', 0.3); fxAura(m, '#a8e0ff', 0.5); const S = m.rrShell; addFx({ x: m.x, y: m.y, z: 0, dur: 1e9, update() { this.x = m.x; this.y = m.y + 1; if (m.dead || m.remove || m.rrShell !== S) this.t = this.dur; }, draw(c) { const H = m.h * (m.scale || 1), X = sx(m.x), Y = sy(m.y, m.z) - H * 0.5, k = S.n / S.max, w = H * 0.98, h = H * 1.26; if (S.n !== this.n0) { this.n0 = S.n; this.hitT = game.t; } const p = Math.max(0, 1 - (game.t - this.hitT) / 0.18); drawSpr(c, 'crystalshell', X, Y, w, h, { add: false, alpha: 0.5 + 0.3 * k }); drawSpr(c, 'crystalshell', X, Y, w * (1 + p * 0.06), h * (1 + p * 0.06), { alpha: 0.25 + 0.2 * k + p * 0.5 }); if (k < 1) drawSpr(c, 'glasscrack', X, Y, w * 0.95, h * 0.85, { alpha: 1.15 * (1 - k) }); } }); }
function rrShellHit(m) { const S = m.rrShell; if (!S || m.puppet || --S.n > 0) return; rrShellOff(m); const P = rrNow(), w = P && P.window || 2.5; addStatus(m, 'stun', 0.8, { force: true }); rrNet('rrShellOff', { id: m.nid }); mtStat('rrShellBreak'); msMulSet(m, 'rrOpen', 1.5); game.after(w, () => msMulSet(m, 'rrOpen', null)); }
function rrShellOff(m) { m.rrShell = null; msMulSet(m, 'rrShell', null); fxBurst(m.x, m.y, 50, 170, '#cfe8ff'); sfx.hit('crit', false); mtText(m, '破壳！', '#ffe070', 16); }
MS_MIRROR.rrShell = (m, d) => { for (const id of d.l) { const e = msNetEnt(id); if (e) rrShellOn(e, d.n); } };
MS_MIRROR.rrShellOff = (m, d) => { const e = msNetEnt(d.id); if (e) rrShellOff(e); };

/* ================= shadow 影子 ================= */
ROOM_RULES.shadow = {
  mobK: 0.9,
  tip: P => '影子会沿着你走过的路追上来，' + (P.kill === 'light' ? '把它引进光圈里就散了' : '别原路折返，甩开几秒它就散了'),
  start(dg, P) { P.log = []; P.L = []; P.next = 5; P.hitT = 0; if (P.kill === 'light') { P.pts = [0.25, 0.55, 0.82].map((k, i) => [P.W * k, i % 2 ? DEPTH - 16 : 16]); for (const [x, y] of P.pts) rrDecor(P, x, y, new MtObjModel('lamp', '#7c7686', 100)); } },
  update(dg, P, dt) {
    const me = msSelf(); if (!me || me.dead) { P.L = []; return; } P.log.push([me.x, me.y, me.z]); if (P.log.length > 360) P.log.shift();
    if ((P.next -= dt) <= 0) { P.next = 11; mtStat('rrShadow'); for (let i = 0; i < Math.min(3, P.count); i++) P.L.push({ d: P.tell + 0.5 + i * 0.5, t: 0, life: P.kill === 'light' ? 10 : 6, x: me.x, y: me.y, z: 0 }); }
    for (const s of P.L) { s.t += dt; const q = P.log[Math.max(0, P.log.length - 1 - Math.round(s.d / Math.max(dt, 1 / 240)))]; if (q) { if (Math.abs(q[0] - s.x) > 0.5) s.f = q[0] < s.x; [s.x, s.y, s.z] = q; }
      if (P.pts && P.pts.some(([x, y]) => Math.hypot(s.x - x, (s.y - y) / GR) < 110)) { s.t = 99; fxBurst(s.x, s.y, 40, 130, '#ffe9a0'); mtStat('rrShadowLit'); }
      if (s.t > P.tell && s.t < s.life && me.invul <= 0 && game.t > P.hitT && me.st !== 'down' && Math.abs(s.x - me.x) < 26 && Math.abs(s.y - me.y) < 12 && Math.abs(s.z - me.z) < 50) { P.hitT = game.t + 1.2; s.t = 99; applyHit(P.source, me, { dmg: 0.6, stun: 0.3, knock: 60, hs: 0.05, elem: 'dark' }, { proj: true, src: { x: s.x, y: s.y, z: 0, face: me.x >= s.x ? 1 : -1 } }); fxBurst(s.x, s.y, 40, 140, '#4a2a6a'); } }
    P.L = P.L.filter(s => s.t < s.life);
  },
  over(c, P) { if (P.pts) for (const [x, y] of P.pts) { const X = sx(x), Y = sy(y, 0); drawFlat(c, 'softglow', X, Y, 170, { col: '#ffd070', alpha: 0.3 }); rrRing(c, X, Y, 110, '#ffe9a0', { a: 0.75, fill: 0.2, img: 'reticle' }); }
    for (const s of P.L) { const X = sx(s.x), Y = sy(s.y, s.z), a = Math.min(1, s.t / P.tell) * Math.min(1, (s.life - s.t) * 2), sw = Math.sin(game.t * 5 + s.d * 9); drawFlat(c, 'pool_dark', X, Y, 34, { add: false, alpha: 0.7 * a }); drawSpr(c, 'soulfire', X, Y - 30, 0, 62, { rot: -Math.PI / 2, flip: s.f, alpha: 0.5 * a }); drawSpr(c, 'shadowman', X, Y + 3 + sw * 3, 0, 104, { add: false, ay: 1, flip: s.f, rot: sw * 0.03, alpha: 0.92 * a }); } } };

/* ================= dark 黑暗与灯 ================= */
let RR_DARK = null;
ROOM_RULES.dark = {
  tip: P => '伸手不见五指——打燃火盆就能看清' + (P.relight ? '，但怪会把火弄灭' : ''),
  start(dg, P) { P.look ??= P.lampKind === 'iceCrystal' ? { name: '冰晶灯', shape: 'crystal', col: '#8ad8ff', h: 84 } : null; P.tk = 0; },
  spawned(dg, P) { const n = Math.min(4, P.lamps); for (let i = 0; i < n; i++) rrSpawn(P, 'rrLamp', P.W * (i + 0.6) / n, i % 2 ? DEPTH - 14 : 14); },
  update(dg, P, dt) { if (!rrHost() || !P.relight || (P.tk += dt) < 0.5) return; P.tk = 0; for (const l of ents) if (l.kind === 'rrLamp' && !l.mtOff && game.t - (l.rrLitT || 0) > 7) { const m = rrMobs().find(m => m.free && mtGap(m, l) < 90); if (m) { rrLampSet(l, false); rrNet('rrLamp', { id: l.nid, on: 0 }); mtText(m, '灭掉它！', '#8a7aff'); mtStat('rrLampOff'); } } },
  over(c, P) {
    const me = msSelf(); if (!me) return; const k = 4, w = Math.ceil(WW / k), h = Math.ceil(WH / k); if (!RR_DARK) { RR_DARK = document.createElement('canvas'); RR_DARK.width = w; RR_DARK.height = h; } const g = RR_DARK.getContext('2d');
    g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, w, h); g.fillStyle = 'rgba(4,3,12,.86)'; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'destination-out';
    const hole = (x, y, z, r, a) => { const X = sx(x) / k, Y = sy(y, z) / k, R = r / k; if (X < -R || X > w + R) return; const G = g.createRadialGradient(X, Y, R * 0.35, X, Y, R); G.addColorStop(0, 'rgba(0,0,0,' + a + ')'); G.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = G; g.beginPath(); g.arc(X, Y, R, 0, TAU); g.fill(); };
    for (const e of ents) if (e.team === 'p' && !e.dead && !e.summon) hole(e.x, e.y, e.z + 45, P.radius * 1.3, 1); else if (e.kind === 'rrLamp' && !e.mtOff) hole(e.x, e.y, 50, 290, 0.95); else if (e.team === 'e' && e.st === 'act' && !e.dead) hole(e.x, e.y, e.z + 40, 90, 0.5);
    for (const q of projs) hole(q.x, q.y, q.z, 70, 0.7); for (const q of groundFx) if (q.fire && q.x !== undefined) hole(q.x, q.y, 0, (q.r || 60) * 1.4, 0.45);
    c.drawImage(RR_DARK, 0, 0, w * k, h * k);
    for (const m of ents) if (m.team === 'e' && !m.dead && !rrProp(m) && !m.msDisg && !(m.def_ && m.def_.msObj)) { const X = sx(m.x) + m.face * 4, Y = sy(m.y, m.z + m.h * (m.scale || 1) * 0.86); for (const d of [-4, 4]) { drawSpr(c, 'softglow', X + d, Y, 13, 9, { col: '#ff3a2a' }); drawSpr(c, 'softglow', X + d, Y, 6, 4, { col: '#ffb09a' }); } }
  },
  hud() { const L = ents.filter(e => e.kind === 'rrLamp' && !e.remove); return L.length ? '火盆 ' + L.filter(e => !e.mtOff).length + '/' + L.length : ''; } };
function rrLampSet(l, on) { l.mtOff = !on; l.rrHits = 0; l.invul = on ? 1e9 : 0; if (on) { l.rrLitT = game.t; fxBurst(l.x, l.y, 80, 130, '#ffe9a0'); sfx.buff(); } else fxDust(l.x, l.y, 6, 16); }
MS_TRAIT_HOOKS.rrLamp = { spawn(m) { m.mtOff = true; }, puppet(m) { m.mtOff = true; }, damaged(m) { m.hp = m.hpMax; if (m.puppet || !m.mtOff) return; const P = rrNow(); m.rrHits = (m.rrHits || 0) + 1; if (m.rrHits < (P && P.lampHp || 2)) return; rrLampSet(m, true); rrNet('rrLamp', { id: m.nid, on: 1 }); mtStat('rrLampOn'); } };
MS_MIRROR.rrLamp = (m, d) => { const l = msNetEnt(d.id); if (l) rrLampSet(l, !!d.on); };

/* ================= ward 图腾法阵 / sealGate 封印门 ================= */
ROOM_RULES.ward = { tip: () => '紫色法阵里的怪几乎打不动——先砸图腾，或把怪引出来', start() { }, spawned(dg, P) { for (let i = 0; i < P.n; i++) { const m = rrSpawn(P, 'mtTotem', P.W * (0.42 + i * 0.34), DEPTH * (i % 2 ? 0.7 : 0.35)); if (P.core) m.hp = m.hpMax = P.core.hp + 2; } } };
MS_TRAIT_HOOKS.rrWard = { spawn(m) { if (!msGuestSpawn()) rrWardOn(m); }, puppet(m) { rrWardOn(m); } };
function rrWardOn(m) {
  const P = rrNow(), r = P && P.r || 130; msGround((c, g) => { if (m.dead || m.remove) { g.dur = 0; return; } const X = sx(m.x), Y = sy(m.y, 0); rrRing(c, X, Y, r, '#b05aff', { a: 0.9 + 0.1 * Math.sin(game.t * 3), rune: 'hexagram' }); for (let i = 0; i < 6; i++) { const a = game.t * 0.6 + i * TAU / 6; drawSpr(c, 'soulfire', X + Math.cos(a) * r * 0.8, Y + Math.sin(a) * r * 0.8 * GR - 8, 0, 20, { rot: -Math.PI / 2, alpha: 0.75 + 0.25 * Math.sin(game.t * 8 + i * 2) }); } });
  const key = 'ward' + m.id, off = t => { if (t.msMul && t.msMul[key] !== undefined) msMulSet(t, key, null); };
  msTicker(() => { const dead = m.dead || m.remove; for (const t of rrMobs()) { if (!dead && inGround(t, m.x, m.y, r)) { if (!t.msMul || t.msMul[key] === undefined) { msMulSet(t, key, 0.15); mtText(t, '法阵庇护', '#d8a0ff'); } } else off(t); } if (dead && m.dead && !m.puppet) { mtStat('rrWardBreak'); for (const t of rrMobs()) if (inGround(t, m.x, m.y, r)) addStatus(t, 'stun', 1.5, { force: true }); } return dead; });
}
ROOM_RULES.sealGate = { mobK: 0.7, tip: () => '砸开封印之门——门每裂开一截就会冲出守门的怪', start() { }, spawned(dg, P) { const m = rrSpawn(P, 'mtGate', P.W - 150, DEPTH / 2); m.hp = m.hpMax = P.doorHp; } };
MS_TRAIT_HOOKS.rrGate = { damaged(m) { const P = rrNow(); if (m.puppet || !P || P.kind !== 'sealGate') return; const at = P.guardianAt || [0.66, 0.33], i = m.rrG || 0; if (i >= at.length || m.hp > m.hpMax * at[i]) return; m.rrG = i + 1; mtStat('rrGuardian'); mtHoldRoom(1.4); const L = [[m.x - 120, DEPTH * 0.3], [m.x - 120, DEPTH * 0.7]]; rrAmbushFx({ ...P, from: 'ceiling', tell: 1 }, L); rrNet('rrGateTell', { l: L }); game.after(1, () => { if (rrOn(P)) for (let k = 0; k < (P.guardianN || 2); k++) rrSpawn(P, MON[P.guardianKind] ? P.guardianKind : rrPick(), m.x - 120, DEPTH * (0.3 + k * 0.4)); }); } };
MS_MIRROR.rrGateTell = (m, d) => { const P = rrNow(); if (P && P.kind === 'sealGate') rrAmbushFx({ ...P, from: 'ceiling', tell: 1 }, d.l); };

/* ================= 接进地下城 ================= */
// 玩家打中了怪（主机：自己打的走 Dungeon.onHit，队员打的走 coop.remoteHit）：内讧的怪转头打玩家 4 秒；“打到才触发”的伏击
function rrStruck(t) { if (t.mtSide) t.rrHitT = game.t + 4; const P = rrNow(); if (P && P.kind === 'ambush' && rrHost() && !rrProp(t) && rrOn(P)) ROOM_RULES.ambush.struck(P); }
function rrStart(dg, P, room, first) { const K = ROOM_RULES[P.kind]; P.counter = P.counter || K.tip(P); if (P.look === undefined && P.kind !== 'dark') delete P.look; K.start(dg, P, room, first); }
// 有规则的房间怪死了：队员那边也会调（诅咒“杀怪消一层”是各人自己的）
function rrDied(t) { const P = rrNow(); if (!P || !P.kind || rrProp(t)) return; const K = ROOM_RULES[P.kind]; if (K.died) K.died(P, t); if (K.killed && !t.puppet) K.killed(P, t); }
// 清房：规则还有安排（伏击没出来、尸体正要站起来）就先等
const rrHolding = dg => { if (MT_HOLD_T > game.t) return true; const P = dg.roomRule, K = P && ROOM_RULES[P.kind]; return !!(K && K.hold && K.hold(dg, P)); };
function rrCleanup(dg) { for (const e of ents) if (rrProp(e) && !e.dead && !(e.def_ && e.def_.rrKeep)) { e.dead = true; e.remove = true; e.deadT = 9; fxDust(e.x, e.y, 4, 14); } }
