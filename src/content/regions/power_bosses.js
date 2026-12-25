/* =====================================================================
   能源中心：领主的自定义钩子（数据在 power.js，说明在 docs/POWER_STATION.md）
   复仇的皮兹：血量到 72% / 45% / 20% 放「业火」——整间烧一遍，只有右边发电机旁喷出来的蒸汽柱里没事；先把发电机砸了，他就放不出来，还会愣住
   熔弹之萨穆尔：饿了就走到地上的钢水边低头喝，喝一口长一截血；钢水有几摊看玩家关了几台起重机，全关掉他就只能干瞪眼
   闪电之帕特里斯：七成 / 四成血时从地里扯出六根电缆吃电回血，全打断就噎住；平时喊一声正 / 负再放风暴，换成和他同一极雷就绕开，放完他自己换极——正好变成异极
   虚空之弗曼：把自己的眼睛扔到他背后那面墙上再睁开（你正盯着他打，眼睛就在正前方）。转身背对它没事；绕到眼睛那一侧再转过身来，盯着你的弗曼就会看见自己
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
  const S = m.pw; S.warn = w; S.col = { x, y }; mtStat('pwFire'); toastMsg('他要放「业火」了——躲进右边的蒸汽柱！', '#ff8a5a', 'now'); msSay(m, '全部烧光——！', '#ff8a5a', 17); sfx.buff(); pwSteamFx(x, y, w + 0.6);
  msTicker(dt => { if (m.dead || !(S.warn > 0)) return true; if ((S.warn -= dt) > 0) return false; if (m.puppet) pwFireRun(m, [msSelf()]); else { pwFireStop(m); pwFireRun(m, msMine(m)); msBreakStun(m, 2.4); } return true; });
  addFx({ x: 0, y: -1, z: 0, dur: w, draw(c) { const L = msLive(m); if (!L || L.dead || !(S.warn > 0)) { this.t = this.dur; return; } pwFireSky(c, 1 - S.warn / w, this.t); uiTextWorld(c, S.warn.toFixed(1), WW / 2, 130, '#ffd0a0'); } });
}
// 业火将至：四周烧红、中间还看得清，地上的火苗越蹿越高，火星往上卷
function pwFireSky(c, k, t) {
  const a = 0.1 + 0.22 * k + 0.06 * Math.sin(t * 20), G = c.createRadialGradient(WW / 2, WH * 0.58, WH * 0.2, WW / 2, WH * 0.58, WW * 0.62); G.addColorStop(0, `rgba(255,90,20,${a * 0.45})`); G.addColorStop(0.55, `rgba(255,60,16,${a})`); G.addColorStop(1, `rgba(210,20,4,${Math.min(0.85, a * 2.2)})`); c.fillStyle = G; c.fillRect(0, 0, WW, WH);
  for (let i = 0; i < 9; i++) drawSpr(c, 'jv_flame', (i + 0.5) * WW / 9 + Math.sin(t * 2 + i) * 8, WH + 14, 150, (60 + 90 * k) * (0.85 + 0.15 * Math.sin(t * 11 + i * 1.9)), { ay: 1, flip: (Math.floor(t * 8) + i) % 2 === 1, alpha: 0.35 + 0.5 * k });
  for (let i = 0; i < 10; i++) { const u = (t * (0.35 + 0.04 * i) + i * 0.31) % 1; drawSpr(c, 'embers', WW * ((i * 0.37 + 0.05) % 1) + Math.sin(t * 2 + i) * 20, WH * (1.05 - u), 150, 0, { rot: -1.4, alpha: (0.4 + 0.6 * k) * Math.sin(u * Math.PI) }); }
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
  m.pwG = msGround((c, g) => { const L = msLive(m); if (!L || L.dead || L.remove && !L.msHidden) { g.dur = 0; return; } const S = L.pw || m.pw; if (!S || !S.pools) return;
    for (const q of S.pools) {   // 一摊钢水：图的边就是踩上去会烫的边，里面的亮光慢慢涌动
      const X = sx(q.x), Y = sy(q.y, 0), r = PW_SIP.r * (1 + 0.03 * Math.sin(game.t * 3 + q.i)); if (X < -80 || X > WW + 80) continue;
      drawFlat(c, 'pool_lava', X, Y, r * 1.12, { add: false, rot: q.i * 1.7 }); drawFlat(c, 'softglow', X, Y, r * 1.5, { col: '#ff7a1a', alpha: 0.32 + 0.12 * Math.sin(game.t * 4 + q.i) }); drawFlat(c, 'pool_lava', X, Y, r * 0.9, { rot: q.i * 1.7 + game.t * 0.25, alpha: 0.16 + 0.1 * Math.sin(game.t * 2.3 + q.i) });
      const u = (game.t * 0.6 + q.i * 0.37) % 1; drawSpr(c, 'embers', X + Math.sin(q.i * 3 + Math.floor(game.t * 0.6 + q.i * 0.37) * 2) * 20, Y - 6 - u * 34, 44, 0, { rot: -1.3, alpha: 0.9 * Math.sin(u * Math.PI) });
    } });
}
function pwPoolTick(m, dt) { const S = m.pw; if (!S.pools || (S.tk = (S.tk || 0) - dt) > 0) return; S.tk = 0.5; const me = msSelf(); if (!me || me.dead || me.invul > 0 || me.z > 14 || !S.pools.some(q => inGround(me, q.x, q.y, PW_SIP.r - me.w))) return; addStatus(me, 'burn', 1.4, { src: m, dps: m.atk * 0.06 }); msTrueHit(m, me, 0.025 * msPunishK()); }
function pwPour(m, x, y) { pwLadleFx(x, y, 1.6); telegraph({ x, y, r: PW_SIP.r + 4, dur: 1.6, col: '#ffb040', fire: g => { if (m.dead) return; fxBurst(g.x, g.y, 20, 150, '#ffb040'); sfx.boom(0.5); msArea(m, g.x, g.y, PW_SIP.r, { dmg: 0.6, elem: 'fire', status: 'burn', sdur: 1.5, knock: 60 }, 0); if (!m.puppet) { pwPoolAdd(m, x, y); pwPoolNet(m); } } }); }
function pwSipFx(m) { msSay(m, '咕嘟、咕嘟……', '#ffb040', 15); mtStat('pwDrink'); sfx.buff(); }
function pwSipEnd(m, ok) { const S = m.pw; S.drink = 0; msMulSet(m, 'pwSip', null); if (S.cur) { S.pools = S.pools.filter(q => q !== S.cur); S.cur = null; pwPoolNet(m); } pwSipEndFx(m, ok); msNetEv(m, null, 'hook', { h: 'sipEnd', ok: ok ? 1 : 0 }); msLog(ok ? 'fail' : 'solve', m, { id: 'pwDrink' }); if (!ok) msBreakStun(m, 3.2); }
function pwSipEndFx(m, ok) { msSay(m, ok ? '好喝！' : '咳——咳咳！', ok ? '#ffb040' : '#9affc0', 16); if (!ok) { toastMsg('它噎住了！', '#9affc0'); mtStat('pwChoke'); } }

/* ---- 闪电之帕特里斯：吃电 + 闪电风暴 ---- */
const PW_FEAST = { dur: 14, heal: 0.0055, every: 0.5, take: 0.12, blast: 0.06 }, PW_STORM = { warn: 2.2, dur: 5, every: 0.62, fall: 0.72, r: 56, gap: 12 };
const pwRoots = () => ents.filter(e => e.kind === 'pwRoot' && !e.dead && !e.remove);
REGION_HOOKS.pwPatris = {
  sig: ['电能吸收（打断地里扯出来的六根电缆）', '闪电风暴（换成和他喊的同一极，雷就绕开你）'],
  onSpawn(m) { m.pwPol = 1; m.pw = { at: [0.7, 0.4], feast: 0, storm: 0, next: 8, init: false }; },
  update(m, dt) {
    const S = m.pw; if (!S || m.puppet || m.msHidden) return; if (!S.init) { S.init = true; pwAddsIn(m); }
    if (S.feast > 0 || S.storm > 0) { m.vx = m.vy = 0; m.aiCd = Math.max(m.aiCd, 0.3); if (S.feast > 0 && !m.act && !(m.stun > 0)) pwPose(m, 'feast'); return true; }
    S.next -= dt; if (m.act || m.stun > 0 || m.st === 'air' || m.st === 'down' || m.st === 'held') return;   // 倒数一直走，不然一直在出招就永远轮不到
    if (S.at.length && m.hp <= m.hpMax * S.at[0]) { S.at.shift(); pwFeast(m); return true; }
    if (S.next <= 0) { pwStormStart(m, m.pwPol); pwPose(m, 'storm'); msNetEv(m, null, 'hook', { h: 'storm', s: m.pwPol }); return true; }
  },
  hud(c, m, x, y) { const S = m.pw; if (S) uiText(S.feast > 0 ? '他在吃电——打断电缆，还剩 ' + pwRoots().length + ' 根' : S.storm > 0 ? '闪电风暴：换成' + pwPolTxt(S.s) : '他现在带' + pwPolTxt(m.pwPol) + '，用异极打他', x + 790, y + 14, { size: 15, align: 'right', color: S.feast > 0 || S.storm > 0 ? '#ffe070' : '#cfe6ff', sw: 3 }); },
  bot(m, p) { const S = m.pw; if (!S || S.feast > 0) return null; const w = S.storm > 0 ? S.s : -m.pwPol; if (p.pwPol === w || S.storm <= 0 && m.stun > 0) return null; const q = ents.find(e => e.pwCab === w && !e.remove); return q ? { x: q.x, y: q.y, why: 'polar' } : null; },
  mirror: {
    feast(m) { m.pw ??= { at: [] }; pwFeastFx(m); }, feastEnd(m, d) { pwFeastOver(m, d.n, d.s); },
    storm(m, d) { m.pw ??= { at: [] }; pwStormStart(m, d.s); }, sync: pwPatSync, flip(m, d) { if (m.pw) m.pw.storm = 0; pwFlip(m, d.s); },
    adds(m, d) { pwAddOff(d.w, d.x, d.y); } },
  resync(m) { const S = m.pw; if (S) { pwSyncAll(); msNetEv(m, null, 'hook', { h: 'sync', s: m.pwPol, st: +S.storm.toFixed(2), ss: S.s, f: +S.feast.toFixed(2) }); } },
};
// 补同步发给全队：已经对得上的人什么都不变，漏掉的人从剩下的时间接着走
function pwPatSync(m, d) {
  const S = m.pw ??= { at: [] }; m.pwPol = d.s;
  if (!(d.st > 0)) S.storm = 0; else if (!(S.storm > 0)) pwStormStart(m, d.ss, PW_STORM.warn + PW_STORM.dur - d.st);
  if (!(d.f > 0)) { S.feast = 0; msMulSet(m, 'pwFeast', null); } else if (!(S.feast > 0)) pwFeastFx(m, d.f);
}
// 大招收尾后的眩晕里也先不进阶段：进阶段的咆哮会把眩晕吃掉
const pwHold = m => { m.msPhaseHold = true; m.pw.hold = null; };
function pwHoldOff(m, sec = 0) { const k = m.pw.hold = {}; msTicker(dt => { if (m.dead || m.pw.hold !== k) return true; if ((sec -= dt) > 0) return false; m.msPhaseHold = false; return true; }); }
function pwFlip(m, s) { if (m.pwPol === s) return; m.pwPol = s; fxAura(m, pwPolCol(s), 0.6); msSay(m, '……换！', pwPolCol(s), 16); mtStat('pwFlip'); }
// 开场两个帮手：救出来的所长会先来关掉一个
function pwAddsIn(m) {
  const free = game.dungeon && game.dungeon.pwFree || {};
  for (const [k, who, dx, y] of [['pwGreat', 'venas', -190, DEPTH * 0.24], ['pwParis', 'wedes', -130, DEPTH * 0.8]]) {
    const o = spawnMonster(k, clamp(m.x + dx, 80, msRoomW() - 80), y, { lvl: m.lvl - 1, elite: true, ...skyMul() }); o.hp = o.hpMax = Math.round(o.hpMax * 0.5); o.noLoot = o.mtKid = true; if (!free[who]) continue;
    o.aiCd = 3; game.after(1.6, () => { if (o.dead || m.dead) return; const d = { w: who, x: Math.round(o.x - 90), y: Math.round(o.y) }; pwAddOff(d.w, d.x, d.y); msNetEv(m, null, 'hook', { h: 'adds', ...d }); addStatus(o, 'stun', 4, { force: true }); game.after(1.1, () => { if (!o.dead) { o.hp = 0; killEnt(o, game.player || m, {}); } }); });
  }
}
function pwAddOff(who, x, y) { pwHelperFx(who, x, y, who === 'venas' ? '总闸在我手里。关。' : '帕里斯。下班了。', -1); mtStat('pwHelp'); sfx.buff(); }
/* 电能吸收 */
function pwFeast(m) {
  const S = m.pw, W = msRoomW(), cx = clamp(m.x, 350, W - 350); for (let i = 0; i < 6; i++) spawnMonster('pwRoot', cx + (i - 2.5) * 112, i % 2 ? DEPTH * 0.82 : DEPTH * 0.16, { lvl: m.lvl, drop: true });
  m.dotMul = PW_FEAST.take; pwHold(m); pwPose(m, 'feast'); pwFeastFx(m); msNetEv(m, null, 'hook', { h: 'feast' }); let hk = 1, help = game.dungeon && game.dungeon.pwFree && game.dungeon.pwFree.teles ? 1.7 : 0, cut = 3;
  msTicker(dt => {
    if (m.dead || !(S.feast > 0)) return true; const L = pwRoots(), n = L.length; if (S.up < 0.6) return false;
    if (!n || S.feast < 0.05) { pwFeastEnd(m, n); return true; }
    if (help && cut && (help -= dt) <= 0) { help = 0.35; cut--; const o = L[0]; fxBurst(o.x, o.y, 30, 160, '#ffe070'); o.hp = 0; killEnt(o, game.player || m, {}); }
    if (!(m.stun > 0) && (hk -= dt) <= 0) { hk = PW_FEAST.every; const h = Math.round(m.hpMax * PW_FEAST.heal * n / 6); m.hp = Math.min(m.hpMax, m.hp + h); addNumber(h, m.x, m.y, m.z + 40, { heal: true }); } return false; });
}
function pwFeastFx(m, left) {
  const S = m.pw; S.feast = left || PW_FEAST.dur; S.up = left ? PW_FEAST.dur - left : 0; msMulSet(m, 'pwFeast', PW_FEAST.take); mtStat('pwFeast'); msSay(m, '吃饭了——！', '#9ad0ff', 18); toastMsg('他扯出地下的电缆吃电回血——快把电缆打断！异极一下顶两下', '#ffe070'); sfx.buff();
  if (!left && game.dungeon && game.dungeon.pwFree && game.dungeon.pwFree.teles) game.after(1.2, () => { if (!m.dead && S.feast > 0) pwHelperFx('teles', clamp(m.x - 260, 70, msRoomW() - 70), DEPTH * 0.5, '电缆交给我！', 0); });
  msTicker(dt => { const L = msLive(m); if (!L || L.dead || !(S.feast > 0)) return true; S.up += dt; S.feast = Math.max(0.01, S.feast - dt); return false; });
  addFx({ x: 0, y: -1, z: 0, dur: 1e9, draw(c) { const L = msLive(m); if (!L || L.dead || !(S.feast > 0)) { this.t = this.dur; return; } const X1 = sx(L.x), Y1 = sy(L.y, L.z + 70); for (const o of pwRoots()) { const X0 = sx(o.x), Y0 = sy(o.y, 60), q = u => [X0 + (X1 - X0) * u, Y0 + (Y1 - Y0) * u + Math.sin(u * Math.PI) * 34], P = []; for (let i = 0; i <= 14; i++) P.push(q(i / 14)); drawChain(c, 'cablestrip', P, 15);
    for (let i = 0; i < 3; i++) { const u = (game.t * 1.3 + i / 3 + o.id * 0.17) % 1, [x, y] = q(u), [x1, y1] = q(Math.min(1, u + 0.14)); drawBolt(c, x, y, x1, y1, 26, '#8ad8ff', o.id + i, 0.9); drawSpr(c, 'quantum', x, y, 30, 0, { rot: game.t * 6 + i }); }   // 一股股电顺着电缆往他身上流
    drawSpr(c, 'softglow', X0, Y0, 60, 60, { col: '#6ac0ff', alpha: 0.6 }); }
    drawSpr(c, 'quantum', X1, Y1, 120 + 14 * Math.sin(game.t * 9), 0, { rot: game.t * 2, alpha: 0.6 }); } });
}
function pwFeastEnd(m, n) {
  for (const o of pwRoots()) { o.hp = 0; o.noLoot = true; killEnt(o, m, {}); } m.dotMul = 1; pwHoldOff(m, n ? 0 : 5); if (m.act) m.endAct(); const s = -m.pwPol; pwFeastOver(m, n, s); msNetEv(m, null, 'hook', { h: 'feastEnd', n, s }); m.pw.next = Math.max(m.pw.next, 6); if (n) return;
  m.hp = Math.max(1, m.hp - Math.round(m.hpMax * 0.04)); msBreakStun(m, 5); msLog('solve', m, { id: 'pwFeast' });
}
function pwFeastOver(m, n, s) {
  if (m.pw) m.pw.feast = 0; msMulSet(m, 'pwFeast', null); if (!n) { msSay(m, '……没、没电了……', '#9affc0', 17); toastMsg('电缆全断了——他没吃饱，趁现在！', '#9affc0'); mtStat('pwFeastCut'); } else {
    mtStat('pwFeastFull'); cam.shake = Math.max(cam.shake, 12); sfx.boom(1.2); fxShock(m.x, m.y, 520, '#9ad0ff'); msSay(m, '吃饱了！', '#9ad0ff', 18); const me = msSelf(); if (me && !me.dead && !(me.invul > 0)) { msTrueHit(m, me, PW_FEAST.blast * n * msPunishK()); addStatus(me, 'shock', 2, { src: m }); msLog('fail', m, { id: 'pwFeast' }); } }
  pwFlip(m, s);
}
/* 闪电风暴：s = 他喊的那一极，身上同极的人雷绕开；每个人只算落在自己头上的雷 */
function pwStormStart(m, s, t = 0) {   // t：已经过了多久（中途连回来的队员接着走）
  const S = m.pw; S.s = s; S.storm = PW_STORM.warn + PW_STORM.dur - t; let bk = 0; if (!m.puppet) pwHold(m); mtStat('pwStorm'); msSay(m, s > 0 ? '正——！' : '负——！', pwPolCol(s), 20); toastMsg('闪电风暴！去碰' + (s > 0 ? '正极' : '负极') + '电缆，雷就会绕开你', pwPolCol(s), 'now'); sfx.buff(); pwPolStart();
  msTicker(dt => {
    const L = msLive(m); if (!L || L.dead || !(S.storm > 0)) return true; t += dt; S.storm = Math.max(0.01, S.storm - dt); if (m.msMul && m.msMul.groggy) { pwStormEnd(m, false); return true; }
    if (t >= PW_STORM.warn + PW_STORM.dur) { pwStormEnd(m, true); return true; } if (t < PW_STORM.warn || (bk -= dt) > 0 || t > PW_STORM.warn + PW_STORM.dur - PW_STORM.fall) return false; bk = PW_STORM.every;
    const me = msSelf(), safe = me && me.pwPol === s, at = [[cam.x + rnd(50, WW - 50), rnd(14, DEPTH - 14)]]; if (me && !me.dead) at.push(safe ? [me.x + (Math.random() < 0.5 ? -1 : 1) * rnd(90, 140), me.y] : [me.x, me.y]);
    for (const [x, y] of at) telegraph({ x: clamp(x, 20, msRoomW() - 20), y, r: PW_STORM.r, dur: PW_STORM.fall, col: pwPolCol(s), fire: g => { lightningStrike({ x: g.x, y: g.y, r: PW_STORM.r }); const p = msSelf(); if (p && p.pwPol === s) { mtStat('pwStormSafe'); return; } msArea(L, g.x, g.y, PW_STORM.r, { dmg: 0.95, elem: 'light', status: 'shock', sdur: 1.2, stun: 0.35, knock: 40 }); } }); return false; });
  addFx({ x: 0, y: DEPTH + 62, z: 0, dur: 1e9, draw(c) { const L = msLive(m); if (!L || L.dead || !(S.storm > 0)) { this.t = this.dur; return; } const me = msSelf(), ok = me && me.pwPol === s, w = PW_STORM.warn - t; uiTextWorld(c, (ok ? '同极——雷会绕开你' : '闪电风暴：去碰' + (s > 0 ? '正极' : '负极') + '电缆') + (w > 0 ? '　' + w.toFixed(1) : ''), WW / 2, 112, ok ? '#9affc0' : pwPolCol(s)); pwSign(c, WW / 2, 60, 14, s); } });
}
function pwStormEnd(m, ok) {
  const S = m.pw; S.storm = 0; if (m.puppet) return; pwHoldOff(m, ok ? 2.2 : 0); S.next = PW_STORM.gap; if (m.act) m.endAct(); const s = -m.pwPol; pwFlip(m, s); msNetEv(m, null, 'hook', { h: 'flip', s }); if (ok) { msSay(m, '呼……呼……', '#cfe6ff', 15); addStatus(m, 'stun', 2.2, { force: true }); }
}

/* ---- 虚空之弗曼：虚无凝视 ---- */
const PW_VOID = { every: 16, warn: 2.8, open: 1.4, frac: 0.16, stun: 5 };
REGION_HOOKS.pwFerman = {
  sig: ['虚无凝视（背对那只眼睛；绕到眼睛那一侧，他会看见自己）', '粉碎拳（先吸过去再砸）'],
  onSpawn(m) { m.pw = { eye: null, next: 8, again: false }; },
  update(m, dt) {
    const S = m.pw, p = game.player; if (!S || m.puppet || m.msHidden) return;
    if (S.eye) { m.vx = m.vy = 0; m.aiCd = Math.max(m.aiCd, 0.4); if (p && S.eye.t < S.eye.warn - 0.12 && m.st !== 'held' && !(m.stun > 0)) m.face = Math.sign(p.x - m.x) || m.face; return true; }
    if ((S.next -= dt) > 0 || m.act || !p || m.stun > 0 || m.st === 'air' || m.st === 'down' || m.st === 'held') return;
    const s = p.x < m.x ? 1 : -1, w = S.again ? 1.9 : PW_VOID.warn; pwHold(m); pwPose(m, 'gaze'); pwVoidEye(m, s, w); msNetEv(m, null, 'hook', { h: 'eye', s, w }); return true;
  },
  hud(c, m, x, y) { const S = m.pw; if (S) uiText(S.eye ? '跑到' + pwEyeSide(S.eye.s) + '边，背对那只眼睛' : '他在找你的眼睛', x + 790, y + 14, { size: 15, align: 'right', color: S.eye ? '#ffd86a' : '#c8d0ff', sw: 3 }); },
  bot(m, p) { const E = m.pw && m.pw.eye; if (!E) return null; if (E.t > E.warn - 0.45) return { face: -E.s, why: 'gaze' }; const x = clamp(m.x + E.s * 90, 40, msRoomW() - 40); return (p.x - m.x) * E.s > 30 ? { face: -E.s, why: 'gaze' } : { x, y: p.y, why: 'gaze' }; },
  mirror: { eye(m, d) { m.pw ??= {}; pwVoidEye(m, d.s, d.w); }, eyeOff(m, d) { if (m.pw) m.pw.eye = null; if (d.ok) pwMirrored(m); } },
};
function pwVoidEye(m, s, w) {
  const S = m.pw, E = S.eye = pwEyeNew(s, { warn: w, open: PW_VOID.open, on: () => { const me = msSelf(), L = msLive(m); return !!me && (me.x - L.x) * s > 20; } }), live = () => { const L = msLive(m); return L && !L.dead && S.eye === E ? E : false; }; let seen = 0;
  mtStat('pwVoid'); msSay(m, '看、着、我。', '#ffd86a', 18); sfx.buff(); pwEyeFx(live); addFx({ x: 0, y: DEPTH + 62, z: 0, dur: 1e9, draw(c) { const e = live(); if (!e) { this.t = this.dur; return; } pwEyeOver(c, e); } });
  msTicker(dt => {
    if (!live()) return true; const L = msLive(m), end = pwEyeTick(E, dt, [], me => { pwForget(me); msTrueHit(L, me, PW_VOID.frac * msPunishK()); addStatus(me, 'stun', 0.7, { src: L }); msLog('fail', L, { id: 'pwVoid' }); }); if (m.puppet) { if (end) S.eye = null; return end; }
    if (E.t > E.warn && m.face === s && (seen += dt) > 0.15) { pwVoidEnd(m, true); return true; } if (end) { pwVoidEnd(m, false); return true; } return false; });
}
function pwVoidEnd(m, ok) {
  const S = m.pw; S.eye = null; pwHoldOff(m, ok ? PW_VOID.stun : 0); if (m.act) m.endAct(); msNetEv(m, null, 'hook', { h: 'eyeOff', ok: ok ? 1 : 0 });
  if (ok) { S.again = false; S.next = PW_VOID.every; pwMirrored(m); m.hp = Math.max(1, m.hp - Math.round(m.hpMax * 0.03)); msBreakStun(m, PW_VOID.stun); msLog('solve', m, { id: 'pwVoid' }); return; }
  S.again = !S.again && m.hp < m.hpMax * 0.5; S.next = S.again ? 0.5 : PW_VOID.every;   // 半血以后，没让他看见自己就马上再来一次
}
function pwMirrored(m) { msSay(m, '……那是……我？', '#9affc0', 18); toastMsg('弗曼看见了自己——他愣住了！', '#9affc0'); mtStat('pwMirror'); bus.emit('mapAct', { act: 'pwMirror' }); }
