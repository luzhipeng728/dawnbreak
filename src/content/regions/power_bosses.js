/* =====================================================================
   能源中心：领主的自定义钩子（数据在 power.js，说明在 docs/POWER_STATION.md）
   复仇的皮兹：血量到 72% / 45% / 20% 放「业火」——整间烧一遍，只有右边发电机旁喷出来的蒸汽柱里没事；先把发电机砸了，他就放不出来，还会愣住
   熔弹之萨穆尔：饿了就走到地上的钢水边低头喝，喝一口长一截血；钢水有几摊看玩家关了几台起重机，全关掉他就只能干瞪眼
   组队：随机和结果只在主机，msNetEv(…'hook'…) 发给队员，伤害各人判自己
   ===================================================================== */
const pwPose = (m, id) => { if (!m || m.dead || m.puppet) return; const A = (m.def_.attacks || []).find(a => a.msId === id); if (A) { if (m.act) m.endAct(); msStart(m, A); } };

/* ---- 复仇的皮兹：业火 ---- */
const PW_FIRE = { warn: 3.8, r: 92, frac: 0.45 };
REGION_HOOKS.pwAvenger = {
  sig: ['业火（躲进蒸汽柱，或先砸掉发电机）', '地狱火焰（先吸后炸）'],
  onSpawn(m) { m.pw = { at: [0.72, 0.45, 0.2], warn: 0, off: false, gen: null }; },
  update(m, dt) {
    const S = m.pw; if (!S || m.puppet || m.msHidden) return;
    S.gen ??= ents.find(e => e.kind === 'pwGenerator') || null;
    if (S.gen && S.gen.dead && !S.off) { S.off = true; pwFireStop(m); pwGenOff(m); msNetEv(m, null, 'hook', { h: 'genOff' }); m.hp = Math.max(1, m.hp - Math.round(m.hpMax * 0.06)); msBreakStun(m, 4.5); mtStat('pwGenBreak'); msLog('solve', m, { id: 'pwGenerator' }); return; }
    if (S.warn > 0) { m.aiCd = Math.max(m.aiCd, 0.3); if (m.msMul && m.msMul.groggy) { pwFireStop(m); pwFireOff(m); msNetEv(m, null, 'hook', { h: 'fireOff' }); } return; }   // 倒计时在 pwFireStart 的 msTicker 里走（领主被打出停顿时这里不跑）
    if (!S.at.length || m.hp > m.hpMax * S.at[0] || m.stun > 0 || m.st === 'air' || m.st === 'down' || m.st === 'held') return;
    S.at.shift(); if (S.off) { msSay(m, '……压力呢？', '#ffd0a0', 16); msBreakStun(m, 2); return; }
    const W = msRoomW(), g = S.gen, x = Math.round(clamp((g ? g.x : W * 0.85) - 120, 120, W - 120)), y = Math.round(DEPTH * 0.58); pwFireStart(m, x, y, PW_FIRE.warn); msMulSet(m, 'pwFire', 0.35); m.msPhaseHold = true; pwPose(m, 'pwUlt'); msNetEv(m, null, 'hook', { h: 'fire', x, y, w: PW_FIRE.warn });
  },
  hud(c, m, x, y) { const S = m.pw; if (S) uiText(S.warn > 0 ? '业火！躲进右边的蒸汽柱，或打空破招槽' : S.off ? '发电机已停：放不出业火' : '发电机运转中', x + 790, y + 14, { size: 15, align: 'right', color: S.warn > 0 ? '#ffb080' : S.off ? '#9affc0' : '#ffd8a0', sw: 3 }); },
  bot(m, p) { const S = m.pw; return S && S.warn > 0 && S.col ? inGround(p, S.col.x, S.col.y, PW_FIRE.r - 36) ? { stay: true, why: 'pwFire' } : { x: S.col.x, y: S.col.y, why: 'pwFire' } : null; },
  mirror: {
    fire(m, d) { m.pw ??= { at: [] }; pwFireStart(m, d.x, d.y, d.w); },
    genOff(m) { m.pw ??= { at: [] }; m.pw.off = true; m.pw.warn = 0; pwGenOff(m); },
    fireOff(m) { if (m.pw) m.pw.warn = 0; pwFireOff(m); } },
};
const pwFireStop = m => { m.pw.warn = 0; m.msPhaseHold = false; msMulSet(m, 'pwFire', null); };
function pwFireOff(m) { toastMsg('业火被打断了！', '#9affc0'); mtStat('pwFireBreak'); msLog('solve', m, { id: 'pwFire' }); }
function pwFireStart(m, x, y, w) {
  const S = m.pw; S.warn = w; S.col = { x, y }; mtStat('pwFire'); toastMsg('他要放「业火」了——躲进右边的蒸汽柱！', '#ff8a5a'); msSay(m, '全部烧光——！', '#ff8a5a', 17); sfx.buff(); pwSteamFx(x, y, w + 0.6);
  msTicker(dt => { if (m.dead || !(S.warn > 0)) return true; if ((S.warn -= dt) > 0) return false; if (m.puppet) pwFireRun(m, [msSelf()]); else { pwFireStop(m); pwFireRun(m, msMine(m)); msBreakStun(m, 2.4); } return true; });
  addFx({ x: 0, y: -1, z: 0, dur: w, draw(c) { const L = msLive(m); if (!L || L.dead || !(S.warn > 0)) { this.t = this.dur; return; } const k = 1 - S.warn / w; c.save(); c.globalAlpha = 0.1 + 0.22 * k + 0.06 * Math.sin(this.t * 20); c.fillStyle = '#ff3a10'; c.fillRect(0, 0, WW, WH); c.restore(); uiTextWorld(c, S.warn.toFixed(1), WW / 2, 130, '#ffd0a0'); } });
}
function pwFireRun(m, who) {
  const S = m.pw, C = S.col; S.warn = 0; cam.flash = 0.2; cam.flashCol = '#ff9a50'; cam.shake = Math.max(cam.shake, 14); sfx.boom(1.4); for (let i = 0; i < 7; i++) meteorImpact({ x: cam.x + WW * (i + 0.5) / 7, y: rnd(16, DEPTH - 16), r: 70 }, 0.5);
  for (const t of who) { if (!t || t.dead || t.remove || t.summon) continue; if (C && inGround(t, C.x, C.y, PW_FIRE.r)) { fxText('蒸汽挡住了！', t.x, t.y, t.z + 60, { col: '#e8f4ff', size: 14 }); mtStat('pwFireSafe'); msLog('solve', m, { id: 'pwFire' }); } else { msTrueHit(m, t, PW_FIRE.frac * msPunishK()); msLog('fail', m, { id: 'pwFire' }); } }
}
function pwGenOff(m) { const S = m.pw; toastMsg('发电机停了——他放不出「业火」了！', '#9affc0'); msSay(m, '……压力……！', '#ffd0a0', 16); sfx.boom(1); if (S) S.col = null; }

/* ---- 熔弹之萨穆尔：喝钢水 ---- */
const PW_SIP = { r: 50, dur: 2.8, heal: 0.008, every: 0.4, stop: 0.028, hits: 10 };   // 打断：伤害够 stop，或打中 hits 下（装备差的人也打得断）
REGION_HOOKS.pwSamuel = {
  sig: ['喝钢水回血（打够伤害就噎住；提前关掉起重机就没得喝）', '三发熔弹'],
  onSpawn(m) { m.pw = { pools: [], n: 0, next: 13, refill: 17, go: null, drink: 0, took: 0, tk: 0, left: -1 }; },
  update(m, dt) {
    const S = m.pw; if (!S || m.puppet || m.msHidden) return;
    if (S.left < 0) { const dg = game.dungeon, T = dg ? Math.max(1, pwBreakerRooms(dg).length) : 3; S.left = Math.max(0, Math.ceil(3 * (1 - (dg && dg.pwOff || 0) / T))); for (let i = 0; i < S.left * 2; i++) pwPoolAdd(m); pwPoolNet(m); if (!S.left) toastMsg('起重机全停了：地上没有钢水，萨穆尔喝不到了', '#9affc0'); }
    if (m.stun > 0 || m.st === 'air' || m.st === 'down' || m.st === 'held') { if (S.drink > 0) pwSipEnd(m, false); return; }
    if (S.drink > 0) { S.drink -= dt; if ((S.hk = (S.hk ?? 0) - dt) <= 0) { S.hk = PW_SIP.every; const h = Math.round(m.hpMax * PW_SIP.heal); m.hp = Math.min(m.hpMax, m.hp + h); addNumber(h, m.x, m.y, m.z + 40, { heal: true }); } if (S.drink <= 0) pwSipEnd(m, true); return; }
    if (S.left && (S.refill -= dt) <= 0) { S.refill = 17; if (S.pools.length < S.left * 2) { const x = Math.round(rnd(160, msRoomW() - 160)), y = Math.round(rnd(30, DEPTH - 30)); pwPour(m, x, y); msNetEv(m, null, 'hook', { h: 'pour', x, y }); } }
    if (S.go) { const q = S.go, dx = q.x - m.x, dy = q.y - m.y, d = Math.hypot(dx, dy / GR); if (!S.pools.includes(q) || (S.goT += dt) > 6) { S.go = null; S.next = 6; return; }
      if (m.busy || m.act) return; m.aiCd = Math.max(m.aiCd, 0.35); m.face = Math.sign(dx) || m.face; if (d > 42) { m.setState('walk'); m.vx = dx / d * 125; m.vy = dy / d * 125; return true; }   // 只管走过去，这一帧不跑普通 AI
      m.vx = m.vy = 0; S.go = null; S.drink = PW_SIP.dur; S.took = S.hit = 0; S.hk = 0.4; S.cur = q; msMulSet(m, 'pwSip', 1.35); pwPose(m, 'drink'); pwSipFx(m); msNetEv(m, null, 'hook', { h: 'sip' }); return; }
    if (m.hp > m.hpMax * 0.88 || (S.next -= dt) > 0) return; S.next = 15;
    if (S.pools.length) { S.go = S.pools.reduce((a, b) => (Math.abs(b.x - m.x) < Math.abs(a.x - m.x) ? b : a)); S.goT = 0; msSay(m, '我饿了！', '#ffb040', 17); toastMsg('萨穆尔要去喝钢水——趁它低头狠狠地打！', '#ffb040'); }
    else if (!S.left) { S.next = 1e9; msSay(m, '……我的钢水呢？', '#ffe0a0', 17); msBreakStun(m, 5); mtStat('pwHungry'); msLog('solve', m, { id: 'pwHungry' }); }
  },
  onPhase(m) { const S = m.pw; if (!S) return; S.go = null; if (S.drink > 0) pwSipEnd(m, false); },   // 喝到一半进阶段：呛住，不再接着回血
  onHit(m, dmg) { const S = m.pw; if (!S || !(S.drink > 0) || m.puppet) return; S.took += dmg; S.hit++; if (S.took > m.hpMax * PW_SIP.stop || S.hit >= PW_SIP.hits) pwSipEnd(m, false); },
  hud(c, m, x, y) { const S = m.pw; if (S) uiText(S.drink > 0 ? '正在喝钢水——打断它！' : S.pools.length ? '地上的钢水 ' + S.pools.length + ' 摊' : '没有钢水', x + 790, y + 14, { size: 15, align: 'right', color: S.drink > 0 ? '#ffb040' : '#ffd8a0', sw: 3 }); },
  bot(m, p) { const S = m.pw, q = S && S.pools.find(q => inGround(p, q.x, q.y, PW_SIP.r + 4)); return q ? { x: clamp(p.x + (p.x >= q.x ? 80 : -80), 30, msRoomW() - 30), y: clamp(p.y + (p.y >= q.y ? 40 : -40), 8, DEPTH - 8), why: 'pwPool' } : null; },
  mirror: {
    pools(m, d) { const S = m.pw ??= {}; S.pools = d.l.map(([i, x, y]) => ({ i, x, y })); S.left = d.n; pwPoolDraw(m); },
    pour(m, d) { pwPour(m, d.x, d.y); }, sip(m) { (m.pw ??= { pools: [] }).drink = PW_SIP.dur; pwSipFx(m); }, sipEnd(m, d) { if (m.pw) m.pw.drink = 0; pwSipEndFx(m, d.ok); },
    tick(m, dt) { const S = m.pw; if (S && S.drink > 0) S.drink -= dt; } },
  resync(m) { if (m.pw && m.pw.left >= 0) pwPoolNet(m); },   // 队员重连后补一次钢水
};
function pwPoolAdd(m, x, y) { const S = m.pw, W = msRoomW(), k = S.n++; S.pools.push({ i: k, x: x ?? Math.round(W * (0.16 + 0.68 * ((k * 0.37) % 1))), y: y ?? Math.round(k % 2 ? DEPTH * 0.76 : DEPTH * 0.26) }); pwPoolDraw(m); }
const pwPoolNet = m => msNetEv(m, null, 'hook', { h: 'pools', n: m.pw.left, l: m.pw.pools.map(q => [q.i, q.x, q.y]) });
function pwPoolDraw(m) {
  if (m.pwG && groundFx.includes(m.pwG)) return;
  msTicker(dt => { const L = msLive(m); if (!L || L.dead || L.remove && !L.msHidden) return true; if (L.pw) pwPoolTick(L, dt); return false; });   // 踩钢水：每个人按同一个节奏判自己
  m.pwG = msGround((c, g) => { const L = msLive(m); if (!L || L.dead || L.remove && !L.msHidden) { g.dur = 0; return; } const S = L.pw || m.pw; if (!S || !S.pools) return; c.save();
    for (const q of S.pools) { const X = sx(q.x), Y = sy(q.y, 0), r = PW_SIP.r * (1 + 0.03 * Math.sin(game.t * 3 + q.i)); if (X < -80 || X > WW + 80) continue; c.fillStyle = '#4a1606'; c.beginPath(); c.ellipse(X, Y, r * 1.08, r * 1.08 * GR, 0, 0, TAU); c.fill(); c.fillStyle = '#ff8a2a'; c.beginPath(); c.ellipse(X, Y, r * 0.94, r * 0.9 * GR, 0, 0, TAU); c.fill(); c.fillStyle = '#ffe9a0'; c.beginPath(); c.ellipse(X + Math.sin(game.t * 2 + q.i) * 8, Y + 2, r * 0.5, r * 0.4 * GR, 0, 0, TAU); c.fill(); } c.restore(); });
}
function pwPoolTick(m, dt) { const S = m.pw; if (!S.pools || (S.tk = (S.tk || 0) - dt) > 0) return; S.tk = 0.5; const me = msSelf(); if (!me || me.dead || me.invul > 0 || me.z > 14 || !S.pools.some(q => inGround(me, q.x, q.y, PW_SIP.r - me.w))) return; addStatus(me, 'burn', 1.4, { src: m, dps: m.atk * 0.06 }); msTrueHit(m, me, 0.025 * msPunishK()); }
function pwPour(m, x, y) { pwLadleFx(x, y, 1.6); telegraph({ x, y, r: PW_SIP.r + 4, dur: 1.6, col: '#ffb040', fire: g => { if (m.dead) return; fxBurst(g.x, g.y, 20, 150, '#ffb040'); sfx.boom(0.5); msArea(m, g.x, g.y, PW_SIP.r, { dmg: 0.6, elem: 'fire', status: 'burn', sdur: 1.5, knock: 60 }, 0); if (!m.puppet) { pwPoolAdd(m, x, y); pwPoolNet(m); } } }); }
function pwSipFx(m) { msSay(m, '咕嘟、咕嘟……', '#ffb040', 15); mtStat('pwDrink'); sfx.buff(); }
function pwSipEnd(m, ok) { const S = m.pw; S.drink = 0; msMulSet(m, 'pwSip', null); if (S.cur) { S.pools = S.pools.filter(q => q !== S.cur); S.cur = null; pwPoolNet(m); } pwSipEndFx(m, ok); msNetEv(m, null, 'hook', { h: 'sipEnd', ok: ok ? 1 : 0 }); msLog(ok ? 'fail' : 'solve', m, { id: 'pwDrink' }); if (!ok) msBreakStun(m, 3.2); }
function pwSipEndFx(m, ok) { msSay(m, ok ? '好喝！' : '咳——咳咳！', ok ? '#ffb040' : '#9affc0', 16); if (!ok) { toastMsg('它噎住了！', '#9affc0'); mtStat('pwChoke'); } }
