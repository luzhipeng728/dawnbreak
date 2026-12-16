// 能源中心（docs/POWER_STATION.md）：锅炉压力 / 传送带 / 正负极 / 虚无之眼四条房间规则、起重机电闸和笼子、新小怪的招牌、四个领主的招牌机制、支线的"地图机关"目标、按任务出没的 NPC。用法：node test/power_station.mjs [boiler,belt,avenger,samuel,polar,patris,gaze,ferman,quest,town]
import { launch, URL_BASE } from './lib.mjs';
const parts = (process.argv[2] || 'boiler,belt,avenger,samuel,polar,patris,gaze,ferman,quest,town').split(',');
let fail = 0; const check = (ok, msg, x) => { if (!ok) fail++; console.log(ok ? '✓' : '✗', msg, x === undefined ? '' : JSON.stringify(x).slice(0, 500)); return ok; };
const { browser, page, logs } = await launch({ width: 960, height: 540 });
await page.goto(URL_BASE + '?test&mute&fresh&cls=sword&lv=64&mon=msLab'); await page.waitForFunction(() => window.__READY, null, { timeout: 60000 });
await page.evaluate(() => {
  game.paused = true; Math.random = mulberry(7);   // 画面循环停掉，测试自己一步步推
  game.lvl = 64; for (const s of Object.keys(SLOT_WEIGHT)) { const k = s === 'weapon' ? 'katana_60_2' : ARMOR_SLOTS.includes(s) ? masteryOf('sword', null) + '_' + s + '_60_2' : s + '_60_2'; inv.equip[s] = makeItem(k, 1, { grade: 2 }); } recalcStats(game.player);
  window.T = {
    run(sec, f) { for (let i = 0; i < Math.round(sec * 60); i++) { const p = game.player; if (!T.mortal) { p.hp = p.hpMax; p.dead = false; } step(1 / 60); if (f && f(i)) return true; } return false; },
    put(x, y) { const p = game.player; if (p.act) p.endAct(); p.setState('idle'); p.stun = 0; p.status = {}; p.x = x; p.y = y; p.z = 0; p.vx = p.vy = p.vz = 0; p.invul = 0; },
    hit(t, h = {}) { t.invul = 0; return applyHit(game.player, t, { dmg: 1, sure: true, knock: 0, stun: 0.05, hs: 0, ...h }, { proj: true }); },
    foes: () => ents.filter(e => e.team === 'e' && !e.dead && !rrProp(e) && e.kind !== 'pwGenerator'),
    keep(n, at) { const L = T.foes(); L.forEach((m, i) => { if (i >= n) { m.dead = true; m.remove = true; } else { m.ai = () => {}; m.def_ = { ...m.def_, speed: 0 }; m.aiCd = 1e9; if (at) { m.x = at[0] + i * 10; m.y = at[1]; m.z = 0; } } }); return T.foes(); },
    hold() { for (const m of T.foes()) { m.aiCd = 1e9; if (m.act) m.endAct(); } },
    room(id, pick) { const D = new Dungeon(DUNGEONS[id], 0, { seed: 5 }); D.start(); game.paused = true; if (pick) { const r = D.layout.rooms.find(pick); if (r && r !== D.room) D.enter(r, null); } return D; },
    errs() { const L = frameErrs.map(e => e.where + ': ' + e.msg + ' ' + (e.stack.split('\n')[1] || '').trim()); frameErrs.length = 0; return L; },
    stat: k => MS_STATS.mech[k] || 0,
  };
});
const errs = async n => { const E = await page.evaluate(() => T.errs()); check(!E.length, n + '：没有脚本报错', E.slice(0, 3)); };

if (parts.includes('boiler')) {
  const r = await page.evaluate(() => {
    const D = T.room('pw_kore', r => r.type === 'normal'), P = D.roomRule, o = { kind: P && P.kind, valves: ents.filter(e => e.kind === 'pwValve').length }; T.mortal = false; T.keep(2);
    const p0 = P.p; T.run(2, () => T.hold()); o.rise = +((P.p - p0) / 2).toFixed(2);
    const v = ents.find(e => e.kind === 'pwValve'), ms = T.foes(); P.p = 60; T.put(v.x + 200, 100); T.hit(v); o.one = P.p; T.run(0.3, () => T.hold()); const a = P.p; T.hit(v); o.vent = Math.round(a - P.p); o.col = P.cols.length;
    ms[0].x = v.x; ms[0].y = P.cols[0].y; ms[0].z = 0; ms[1].x = v.x + 320; ms[1].y = 100; const h0 = ms.map(m => m.hp); T.mortal = true; T.put(v.x + 20, P.cols[0].y); const me = game.player; me.hp = me.hpMax; T.run(2, () => { T.hold(); ms[0].x = v.x; ms[0].y = P.cols[0].y; ms[1].x = v.x + 320; });
    o.scald = ms.map((m, i) => +((h0[i] - m.hp) / m.hpMax).toFixed(3)); o.meIn = me.hp === me.hpMax; T.hit(v); T.hit(v); o.cool = P.cols.length;   // 放过气的阀门要等一阵子
    // 顶满：外面的人挨炸，怪狂暴
    P.cols.length = 0; P.p = 99.9; T.put(v.x + 320, 100); me.hp = me.hpMax; T.run(0.2, () => T.hold()); o.alarm = +P.warn.toFixed(1); T.run(3, () => { T.hold(); me.invul = 0; }); o.blast = +((me.hpMax - me.hp) / me.hpMax).toFixed(3); o.after = Math.round(P.p); o.want = +(0.28 * msPunishK()).toFixed(3);
    // 报警时敲一下就放气，站进蒸汽柱没事
    P.p = 99.9; T.run(0.2, () => T.hold()); const v2 = ents.filter(e => e.kind === 'pwValve').pop(); T.hit(v2); o.warnOne = P.cols.length; T.put(v2.x, P.cols.length ? P.cols[P.cols.length - 1].y : 100); me.hp = me.hpMax; T.run(3, () => { T.hold(); me.invul = 0; }); o.safe = me.hp === me.hpMax;
    T.mortal = false; for (const m of T.foes()) { m.hp = 0; killEnt(m, me, {}); } T.run(3); o.cleared = D.room.cleared; o.left = ents.filter(e => e.kind === 'pwValve' && !e.dead).length; renderWorld(); ui.draw(); game.dungeon = null; return o;
  });
  check(r.kind === 'boiler' && r.valves === 3, '克雷：锅炉规则，3 个阀门', r); check(Math.abs(r.rise - 100 / 22) < 0.4, '压力 22 秒顶满', r.rise); check(r.one >= 59 && r.vent >= 33 && r.col === 1, '敲 2 下放气 −34，冒一根蒸汽柱');
  check(r.scald[0] > 0.12 && r.scald[0] < 0.3 && r.scald[1] < 0.01, '蒸汽烫怪（2 秒约 18%），外面的怪没事', r.scald); check(r.meIn, '人站在蒸汽里不掉血'); check(r.cool <= 1, '刚放过气的阀门敲不出第二根');
  check(r.alarm > 2.4 && Math.abs(r.blast - r.want) < 0.03, '顶满报警 2.8 秒后炸，外面的人掉 ' + r.want, r.blast); check(r.after < 10, '炸完压力归零'); check(r.warnOne >= 1 && r.safe, '报警时敲一下就放气，蒸汽柱里不掉血'); check(r.cleared && !r.left, '清房后阀门收走');
  await errs('锅炉');
  const c = await page.evaluate(() => { const D = T.room('pw_kore', r => r.type === 'normal'); T.keep(0); const m = spawnMonster('pwPit', 520, 100, { lvl: 63 }); m.invul = 0; T.mortal = true; const me = game.player; T.put(430, 100); me.hp = me.hpMax; m.hp = 0; killEnt(m, me, {}); const x0 = me.x; T.run(1.2, () => { me.invul = 0; }); const pull = me.x - x0; T.run(1, () => { me.invul = 0; }); const h = 1 - me.hp / me.hpMax; T.put(120, 100); me.hp = me.hpMax; const m2 = spawnMonster('pwPit', 620, 100, { lvl: 63 }); m2.hp = 0; killEnt(m2, me, {}); T.run(2.4, () => { me.invul = 0; }); T.mortal = false; const o = { pull: Math.round(pull), hurt: +h.toFixed(2), far: me.hp === me.hpMax }; game.dungeon = null; return o; });
  check(c.pull > 15 && c.hurt > 0.03 && c.far, '燃烧的皮兹倒下后把人往里吸再炸，站远了没事', c); await errs('塌缩');
}

if (parts.includes('belt')) {
  const r = await page.evaluate(() => {
    const D = T.room('pw_furtz', r => r.type === 'normal'), P = D.roomRule, me = game.player, o = { kind: P && P.kind, lever: ents.filter(e => e.kind === 'pwLever').length, breaker: ents.filter(e => e.kind === 'pwBreaker').length }; T.mortal = false; T.keep(1); T.run(Math.max(0, P.wait || 0) + 1, () => T.hold()); P.next = 1e9; P.pools.length = 0;
    const go = l => { T.put(P.W / 2, pwLaneY(l)); const x = me.x; T.run(0.5, () => T.hold()); return Math.round(me.x - x); }; o.lanes = [0, 1, 2].map(go); const lv = ents.find(e => e.kind === 'pwLever'); T.hit(lv); T.run(1.6, () => T.hold()); o.back = [0, 1, 2].map(go);
    // 怪被送进熔炉
    const m = T.foes()[0]; if (m) { m.kind === 'pwHauler'; const l = 1, [x] = ROOM_RULES.belt.mouth(P, l); m.x = x; m.y = pwLaneY(l); m.z = 0; m.invul = 0; const h = m.hp; T.run(0.3, () => T.hold()); o.furnace = +((h - m.hp) / m.hpMax).toFixed(2); }
    // 跳起来不跟着走
    T.put(P.W / 2, pwLaneY(1)); me.z = 60; me.vz = 0; const s0 = ROOM_RULES.belt.vel(P, me.y); o.vel = Math.round(s0);
    // 熔渣虫喝钢水变胖
    const w = spawnMonster('pwSlag', 500, pwLaneY(0), { lvl: 64 }); w.invul = 0; w.aiCd = 1e9; const hm = w.hpMax; P.pools.push({ i: 99, x: 500, y: pwLaneY(0), r: 46, t: 0, k: 0, life: 9 }); T.run(0.6, () => T.hold()); o.fat = [!!w.pwFat, +(w.hpMax / hm).toFixed(2)];
    // 钢包自己会倒钢水
    const n0 = T.stat('pwPour'); P.next = 0.1; T.run(2.2, () => T.hold()); o.pour = T.stat('pwPour') - n0; renderWorld(); ui.draw();
    // 电闸：清房后还在，敲 5 下关掉
    for (const q of T.foes()) { q.hp = 0; killEnt(q, me, {}); } T.run(3); o.cleared = D.room.cleared; let b = ents.find(e => e.kind === 'pwBreaker'); o.keep = !!b && !b.dead; const here = D.room, other = D.layout.rooms.find(r => r !== here && r.type !== 'boss'); o.up = Math.abs(b.x - P.W / 2) > 70; D.enter(other, null); D.enter(here, null); b = ents.find(e => e.kind === 'pwBreaker'); o.again = !!b && !b.dead; o.leverLeft = ents.filter(e => e.kind === 'pwLever' && !e.dead).length;
    for (let i = 0; i < 5 && b; i++) { T.hit(b); T.run(0.3); } o.off = D.pwOff; D.enter(other, null); D.enter(here, null); o.gone = !ents.some(e => e.kind === 'pwBreaker'); o.rooms = pwBreakerRooms(D).length; o.hud = ROOM_RULES.belt.hud(P); T.run(1); game.dungeon = null; return o;
  });
  check(r.again && r.gone && r.up, '没关的电闸走了再回来还在，关掉的不再出现，也不挡在门口', [r.again, r.gone, r.up]);
  check(r.kind === 'belt' && r.lever >= 1 && r.breaker === 1, '普鲁兹：传送带规则，有拨杆和 1 个电闸', r); check(r.lanes.every(v => Math.abs(v) > 20) && new Set(r.lanes.map(Math.sign)).size === 2, '三条带子推着人走，方向不全一样', r.lanes); check(r.back.every((v, i) => Math.sign(v) === -Math.sign(r.lanes[i]) && Math.abs(v) > 20), '打拨杆后全部反向', r.back);
  check(r.furnace > 0.05, '怪进熔炉口掉血', r.furnace); check(r.fat[0] && r.fat[1] === 1.5, '熔渣虫喝到钢水变胖', r.fat); check(r.pour >= 1, '钢包会倒钢水'); check(r.cleared && r.keep && !r.leverLeft, '清房后拨杆收走、电闸留着能打', r); check(r.off === 1 && r.rooms === 3, '敲掉电闸记 1/3', r.hud);
  await errs('传送带');
}

if (parts.includes('avenger')) {
  const r = await page.evaluate(() => {
    const go = () => { const D = T.room('pw_kore', r => r.type === 'boss'); T.run(4); return [D, ents.find(e => e.kind === 'pwAvenger'), ents.find(e => e.kind === 'pwGenerator')]; }, me = game.player, o = {}; T.mortal = false;
    const calm = (m, sec, f) => T.run(sec, i => { for (const e of T.foes()) if (e !== m) { e.dead = true; e.remove = true; } groundFx.length = Math.min(groundFx.length, 40); me.invul = 0; return f && f(i); });
    let [D, m, g] = go(); o.has = [!!m, !!g]; T.mortal = true; m.invul = 0; m.hp = m.hpMax * 0.71; T.put(200, 60); calm(m, 0.4, () => { T.put(200, 60); me.hp = me.hpMax; return false; }); o.warn = +(m.pw.warn || 0).toFixed(1); const col = m.pw.col && { ...m.pw.col };
    let low = 1; calm(m, 4.2, () => { if (m.pw.warn > 0.2) me.hp = me.hpMax; T.put(200, 60); low = Math.min(low, me.hp / me.hpMax); }); o.out = +(1 - low).toFixed(2); o.want = +(0.45 * msPunishK()).toFixed(2); o.stun = m.stun > 0;
    m.hp = m.hpMax * 0.44; m.stun = 0; T.mortal = false; let t = 0; calm(m, 4, () => { t++; return m.pw.warn > 0; }); o.second = m.pw.warn > 0 || T.stat('pwFire') >= 2; T.mortal = true; const s0 = T.stat('pwFireSafe'); me.hp = me.hpMax; const C = m.pw.col || col; calm(m, 4.6, () => { T.put(C.x, C.y); }); o.safe = T.stat('pwFireSafe') - s0; T.mortal = false; game.dungeon = null;
    // 先砸掉发电机
    [D, m, g] = go(); m.invul = 0; const hp = m.hp; for (let i = 0; i < 40 && !g.dead; i++) { T.hit(g); calm(m, 0.15); } o.hits = g.dead; calm(m, 0.3); o.off = m.pw.off; o.cut = +((hp - m.hp) / m.hpMax).toFixed(3); o.offStun = +m.stun.toFixed(1); const f0 = T.stat('pwFire'); m.stun = 0; m.hp = m.hpMax * 0.7; calm(m, 4); o.noFire = T.stat('pwFire') === f0; renderWorld(); ui.draw(); game.dungeon = null;
    // 一直挨打（停顿不断）也按时落下；预警里不进阶段；破招槽打空就打断
    [D, m, g] = go(); m.invul = 0; m.hp = m.hpMax * 0.71; const ph = m.msPhase || 0, r0 = T.stat('pwFireSafe'); calm(m, 0.4, () => m.pw.warn > 0); const w0 = m.pw.warn, C2 = { ...m.pw.col }; m.hp = m.hpMax * 0.6; let n = 0; calm(m, 6, () => { n++; m.hitstop = 0.1; T.put(C2.x, C2.y); if (n === 60) o.held = (m.msPhase || 0) === ph; return T.stat('pwFireSafe') > r0; }); o.late = +(n / 60 - w0).toFixed(2); m.hitstop = 0; m.stun = 0; calm(m, 0.5); o.phAfter = (m.msPhase || 0) > ph; game.dungeon = null;
    [D, m, g] = go(); m.invul = 0; m.hp = m.hpMax * 0.71; calm(m, 0.5, () => m.pw.warn > 0); const b0 = T.stat('pwFireBreak'), s1 = T.stat('pwFireSafe'); msGroggyBreak(m); T.mortal = true; me.hp = me.hpMax; calm(m, 4.6, () => { T.put(200, 60); }); T.mortal = false; o.brk = [T.stat('pwFireBreak') - b0, T.stat('pwFireSafe') - s1, me.hp === me.hpMax]; game.dungeon = null; return o;
  });
  check(Math.abs(r.late) < 0.1 && r.held && r.phAfter, '一直打他，业火照样按倒计时落下；预警里不进阶段，落完再进', [r.late, r.held, r.phAfter]); check(r.brk[0] === 1 && r.brk[1] === 0 && r.brk[2], '预警时打空破招槽：业火取消', r.brk);
  check(r.has.every(Boolean), '领主房有复仇的皮兹和发电机', r); check(r.warn > 3 && Math.abs(r.out - r.want) < 0.08, '72% 放业火，外面掉约 ' + r.want, r.out); check(r.second && r.safe >= 1, '45% 再放一次，蒸汽柱里没事', r.safe); check(r.hits && r.off && r.cut > 0.05 && r.offStun > 3, '砸掉发电机：眩晕、掉一截血', [r.cut, r.offStun]); check(r.noFire, '发电机没了就放不出业火'); await errs('复仇的皮兹');
}

if (parts.includes('samuel')) {
  const r = await page.evaluate(() => {
    const me = game.player, o = { pools: {} }; T.mortal = false;
    const go = n => { const D = T.room('pw_furtz'); pwBreakerRooms(D); D.pwOff = n; D.enter(D.layout.rooms.find(r => r.type === 'boss'), null); T.run(4); const m = ents.find(e => e.kind === 'pwSamuel'); m.invul = 0; return m; };
    for (const n of [0, 1, 3]) { const m = go(n); T.run(0.3); o.pools[n] = m.pw.pools.length; game.dungeon = null; }
    let m = go(0); m.hp = m.hpMax * 0.6; m.pw.next = 0.1; const me0 = () => { T.put(60, 180); me.invul = 1; }; T.run(8, () => { me0(); return m.pw.drink > 0; }); o.drink = m.pw.drink > 0; let h = m.hp; T.run(3.2, () => { me0(); return !(m.pw.drink > 0); }); o.heal = +((m.hp - h) / m.hpMax).toFixed(3); o.left = m.pw.pools.length;
    m.pw.next = 0.1; m.stun = 0; T.run(9, () => { me0(); return m.pw.drink > 0; }); const c0 = T.stat('pwChoke'); for (let i = 0; i < 9; i++) REGION_HOOKS.pwSamuel.onHit(m, 1); o.nine = T.stat('pwChoke') - c0; REGION_HOOKS.pwSamuel.onHit(m, 1); T.run(0.2, me0); o.choke = T.stat('pwChoke') - c0; o.chokeStun = +m.stun.toFixed(1); game.dungeon = null;
    m = go(3); m.hp = m.hpMax * 0.8; m.pw.next = 0.1; const n0 = T.stat('pwHungry'); T.run(2, me0); o.hungry = T.stat('pwHungry') - n0; o.hungryStun = +m.stun.toFixed(1); renderWorld(); ui.draw(); game.dungeon = null;
    // 喝到一半跌破阶段血量：呛住，不再接着回血；玩家在另一边时也走得到钢水
    m = go(0); m.hp = m.hpMax * 0.8; m.pw.next = 0.1; let t = 0; T.run(9, () => { t++; T.put(m.pw.go && m.pw.go.x > m.x ? 60 : msRoomW() - 60, 180); me.invul = 1; return m.pw.drink > 0; }); o.walk = +(t / 60).toFixed(1); const i0 = m.msPhase || 0; m.hp = m.hpMax * 0.5; T.run(0.2, me0); const h1 = m.hp; T.run(2.5, me0); o.phase = [(m.msPhase || 0) > i0, m.pw.drink > 0, +((m.hp - h1) / m.hpMax).toFixed(3)]; game.dungeon = null; return o;
  });
  check(r.pools[0] === 6 && r.pools[1] === 4 && r.pools[3] === 0, '关 0 / 1 / 3 台起重机，领主房钢水 6 / 4 / 0 摊', r.pools); check(r.drink && r.heal > 0.035 && r.heal < 0.07, '萨穆尔饿了去喝钢水回血', r.heal); check(r.left === 5, '喝掉的那摊没了'); check(r.nine === 0 && r.choke === 1 && r.chokeStun > 2, '打中 10 下就噎住、眩晕（伤害不够也行）', r.chokeStun); check(r.phase[0] && !r.phase[1] && r.phase[2] <= 0 && r.walk < 7, '喝到一半进阶段就停下，不再回血', [r.phase, r.walk]); check(r.hungry === 1 && r.hungryStun > 3, '全关：没得喝，饿得愣住', r.hungryStun); await errs('萨穆尔');
}

if (parts.includes('polar')) {
  const r = await page.evaluate(() => {
    const D = T.room('pw_trombe', r => r.type === 'normal'), P = D.roomRule, me = game.player, o = { kind: P && P.kind, cabs: ents.filter(e => e.pwCab).map(e => e.pwCab) }; T.mortal = false; T.keep(4, [700, 100]); T.run(0.3, () => T.hold());
    const L = T.foes(), cab = s => ents.find(e => e.pwCab === s), set = (m, s) => { m.pwPol = s; m.hp = m.hpMax; m.msMul = null; m.dmgTakenMul = 1; m.mtShield = null; }; o.pol = L.every(m => m.pwPol === 1 || m.pwPol === -1); o.none = me.pwPol || 0;
    T.put(cab(1).x + 20, cab(1).y); T.run(0.1, () => T.hold()); o.take = me.pwPol; T.put(P.W / 2, 100); T.run(0.5, () => T.hold()); o.keep = me.pwPol; T.put(cab(-1).x, cab(-1).y); T.run(0.1, () => T.hold()); o.swap = me.pwPol;
    // 伤害：异极 ×1.35、同极 ×0.7、没电 ×1；异极一下连到同极的同伴
    const m = L[0], dm = (a, b) => { L.forEach(set); set(m, b); me.pwPol = a; PW_POL.t = 1e12; m.pwPushT = 0; const h = m.hp; me.crit = 0; T.hit(m, { dmg: 0.2 }); const d = h - m.hp; T.run(0.2, () => T.hold()); return d; }; const s0 = Math.random; Math.random = () => 0.5; const d0 = dm(0, 1), dO = dm(-1, 1), dS = dm(1, 1); Math.random = s0; o.mul = [+(dO / d0).toFixed(2), +(dS / d0).toFixed(2)];
    L.forEach((e, i) => { set(e, i === 3 ? -1 : 1); e.x = 600 + i * 70; e.y = 100; e.z = 0; e.invul = 0; }); me.pwPol = -1; PW_POL.t = 0; const h = L.map(e => e.hp); T.hit(m, { dmg: 0.2 }); o.arc = L.map((e, i) => +((h[i] - e.hp) / e.hpMax).toFixed(3)); renderWorld(); ui.draw();
    // 换房间电还在；笼子：敲 4 下放人
    for (const q of T.foes()) { q.hp = 0; killEnt(q, me, {}); } T.run(3); o.cleared = D.room.cleared; const c = ents.find(e => e.kind === 'pwCage'); o.cage = !!c && !c.dead && c.pwWho; for (let i = 0; i < 4 && c; i++) { T.hit(c); T.run(0.3); } o.free = D.pwFree; o.pol2 = me.pwPol; const here = D.room, nx = D.layout.rooms.find(r => r !== here && r.type !== 'boss'); D.enter(nx, null); o.pol3 = me.pwPol; D.enter(here, null); o.gone = !ents.some(e => e.kind === 'pwCage'); o.who = pwBreakerRooms(D).length; o.hud = ROOM_RULES.polar.hud(P); game.dungeon = null;
    const E = T.room('pw_trombe'); o.fresh = me.pwPol || 0; game.dungeon = null; return o;
  });
  check(r.kind === 'polar' && r.cabs.length === 2 && r.cabs.includes(1) && r.cabs.includes(-1), '特伦斯：正负极规则，正负两根断电缆', r); check(r.pol && r.none === 0, '怪都带了电，自己刚进来没带'); check(r.take === 1 && r.keep === 1 && r.swap === -1, '碰哪根电缆就带哪一极，走开还在', [r.take, r.keep, r.swap]);
  check(Math.abs(r.mul[0] - 1.35) < 0.04 && Math.abs(r.mul[1] - 0.7) < 0.04, '异极 ×1.35，同极 ×0.7', r.mul); check(r.arc[1] > 0.04 && r.arc[2] > 0.04 && r.arc[3] === 0, '异极一下放电连到同极的同伴，不连另一极的', r.arc); check(r.cage && r.free && r.free[r.cage] && r.gone, '清房后笼子还在，敲 4 下放出所长，回来不会再有', [r.cage, r.free]); check(r.pol2 === -1 && r.pol3 === -1 && r.fresh === 0, '换房间电还在，重进一趟清掉', [r.pol2, r.pol3, r.fresh]); check(r.who === 3, '三间屋有笼子'); await errs('正负极');
  const c = await page.evaluate(() => {
    const o = {}, me = game.player, one = (k, x, f) => { const D = T.room('pw_trombe', r => r.type === 'normal'); T.keep(0); D.room.cleared = false; const m = spawnMonster(k, x, 100, { lvl: 66 }); m.invul = 0; T.run(0.6, () => { m.aiCd = 1; return false; }); const A = id => m.def_.attacks.find(a => a.msId === id || a.msUse === id) || m.def_.attacks[0]; const q = f(m, A); game.dungeon = null; return q; }; T.mortal = false;
    o.names = Object.fromEntries(['pwFlyer', 'pwLineman', 'pwParis', 'pwCharger'].map(k => [k, MON[k].attacks.map(a => a.msId || a.name)]));
    o.rod = one('pwLineman', 600, m => { T.put(300, 100); msStart(m, m.def_.attacks[0]); T.run(1.2, () => { m.aiCd = 9; }); const q = ents.find(e => e.kind === 'pwRod'); me.pwPol = 1; if (q) T.put(q.x, q.y); T.run(2.6, () => { m.aiCd = 9; me.invul = 0; }); const lost = me.pwPol; for (let i = 0; i < 3 && q; i++) { T.hit(q); T.run(0.2, () => { m.aiCd = 9; }); } return [!!q, lost, q && q.dead]; });
    o.bomb = one('pwFlyer', 700, m => { T.put(400, 100); m.face = -1; const g0 = groundFx.length; msStart(m, m.def_.attacks[0]); let n = 0; const x0 = m.x; T.run(2, () => { m.aiCd = 9; n = Math.max(n, groundFx.filter(g => g.r === 44).length); }); return [n, Math.round(x0 - m.x)]; });
    o.veil = one('pwParis', 600, m => { T.put(200, 60); const p0 = m.pwPol; msStart(m, m.def_.attacks[0]); T.run(1.2, () => { m.aiCd = 9; }); const hid = !!m.pwHide, kids = m.pwKids ? m.pwKids.length : 0, p1 = m.pwPol; renderWorld(); for (const k of m.pwKids || []) { k.hp = 0; killEnt(k, me, {}); } T.run(0.2); return [hid, kids, !!m.pwHide, m.pwPol === -p1, +m.stun.toFixed(1)]; });
    o.ground = one('pwLineman', 600, m => { T.put(580, 100); me.pwPol = 1; me.invul = 0; applyHit(m, me, { dmg: 0.2, sure: true, knock: 0, stun: 0, hs: 0 }, { proj: true }); return me.pwPol; });
    o.wall = one('pwCharger', 260, m => { T.put(70, 100); m.face = -1; msStart(m, m.def_.attacks[0]); T.run(3, () => { m.aiCd = 9; me.invul = 1; return m.stun > 1; }); return +m.stun.toFixed(1); });
    return o;
  });
  check(c.rod[0] && c.rod[1] === 0 && c.rod[2], '接地棒把身上的电导走，3 下打掉', c.rod); check(c.bomb[0] >= 2 && c.bomb[1] > 300, '飞行格莱尼沿路投弹', c.bomb); check(c.veil[0] && c.veil[1] === 3 && !c.veil[2] && c.veil[3] && c.veil[4] > 1, '雷霆帕里斯召瑞博后隐身，瑞博打完就现形、正负对调', c.veil); check(c.ground === 0, '被巡检机打中，身上的电也导走', c.ground); check(c.wall > 1.5, '冲锋格莱尼撞墙会晕', c.wall); await errs('特伦斯的怪');
}

if (parts.includes('patris')) {
  const r = await page.evaluate(() => {
    const me = game.player, o = {}, go = free => { const D = T.room('pw_trombe'); D.pwFree = free; D.enter(D.layout.rooms.find(r => r.type === 'boss'), null); T.run(4, () => { me.invul = 1; }); const m = ents.find(e => e.kind === 'pwPatris'); m.invul = 0; return m; }, adds = () => ents.filter(e => (e.kind === 'pwGreat' || e.kind === 'pwParis') && !e.dead).map(e => e.kind), solo = m => { for (const e of T.foes()) if (e !== m && e.kind !== 'pwRoot') { e.dead = e.remove = true; } }; T.mortal = false;
    let m = go({}); o.adds = adds(); o.cabs = ents.filter(e => e.pwCab).length; game.dungeon = null; m = go({ venas: 1, wedes: 1 }); T.run(1, () => { me.invul = 1; }); o.freed = adds(); solo(m);
    // 闪电风暴：同极没事，异极挨雷；放完换极 + 僵直
    m.hp = m.hpMax; m.pw.next = 0.05; T.put(200, 100); me.pwPol = m.pwPol; T.run(3, () => { me.invul = 0; m.status = {}; m.stun = 0; if (m.act) m.endAct(); return m.pw.storm > 0; }); o.storm = +(m.pw.storm || 0).toFixed(1); const s = m.pwPol; T.mortal = true; me.hp = me.hpMax; T.run(7.6, () => { T.put(200, 100); me.pwPol = s; return !(m.pw.storm > 0); }); o.same = me.hp === me.hpMax; o.flip = m.pwPol === -s; o.tired = +m.stun.toFixed(1);
    m.stun = 0; m.pw.next = 0.05; me.hp = me.hpMax; me.pwPol = s; let low = 1; T.run(6, () => { m.status = {}; m.stun = 0; me.hp = me.hpMax; return m.pw.storm > 0; }); T.run(8, () => { T.put(200, 100); me.pwPol = s; low = Math.min(low, me.hp / me.hpMax); me.hp = me.hpMax; return !(m.pw.storm > 0); }); o.other = +(1 - low).toFixed(2); T.mortal = false;
    // 吃电：没打断就一直回血、最后炸；全打断就噎住
    m.stun = 0; m.hp = m.hpMax * 0.69; m.pw.next = 99; T.run(1, () => { T.put(80, 10); me.invul = 1; return m.pw.feast > 0; }); o.roots = ents.filter(e => e.kind === 'pwRoot' && !e.dead).length; const h0 = m.hp; T.run(1, () => { T.put(80, 10); me.invul = 1; }); const d = m.hp; me.pwPol = 0; T.hit(m, { dmg: 0.5 }); o.cut = +((d - m.hp) / d).toFixed(4); T.run(5, () => { T.put(80, 10); me.invul = 1; }); o.heal = +((m.hp - h0) / m.hpMax).toFixed(3); renderWorld(); ui.draw();
    const q = ents.filter(e => e.kind === 'pwRoot' && !e.dead); o.rootPol = q.every(e => e.pwPol); me.pwPol = -q[0].pwPol; let n = 0; while (!q[0].dead && n < 9) { T.hit(q[0]); n++; } me.pwPol = q[1].pwPol; let n2 = 0; while (!q[1].dead && n2 < 9) { T.hit(q[1]); n2++; } o.hits = [n, n2]; for (const e of q.slice(2)) { e.hp = 0; killEnt(e, me, {}); } T.run(0.4); o.choke = [m.pw.feast > 0, +m.stun.toFixed(1), T.stat('pwFeastCut')];
    // 风暴快放完时血量掉到阶段线：先喘完再进阶段；贴着墙吃电，六根电缆不重叠
    m.pw.at = []; m.msPhase = 0; m.status = {}; m.stun = 0; m.invul = 0; if (m.act) m.endAct(); m.hp = m.hpMax; m.pw.next = 0.05; T.run(6, () => { me.invul = 1; if (m.act && !(m.pw.storm > 0)) m.endAct(); return m.pw.storm > 0; }); T.run(8, () => { me.invul = 1; return m.pw.storm < 0.8; }); m.hp = m.hpMax * 0.54; T.run(1.2, () => { me.invul = 1; return !(m.pw.storm > 0); }); T.run(0.3, () => { me.invul = 1; }); const p0 = m.msPhase || 0, s0 = +m.stun.toFixed(1); T.run(3, () => { me.invul = 1; return m.msPhase > 0; }); o.rest = [p0, s0, m.msPhase];
    T.run(2, () => { me.invul = 1; }); m.status = {}; m.stun = 0; if (m.act) m.endAct(); m.x = 80; m.pw.at = [0.9]; m.hp = m.hpMax * 0.5; m.pw.next = 99; T.run(3, () => { me.invul = 1; if (m.act && !(m.pw.feast > 0)) m.endAct(); return m.pw.feast > 0; }); const rx = ents.filter(e => e.kind === 'pwRoot' && !e.dead).map(e => Math.round(e.x)); o.rx = new Set(rx).size; T.run(0.8); const hs = m.hp; addStatus(m, 'stun', 3, { force: true }); T.run(1.5, () => { me.invul = 1; }); o.noheal = m.hp === hs;
    // 救了泰利斯特：她打断三根
    game.dungeon = null; m = go({ teles: 1, venas: 1, wedes: 1 }); T.run(1, () => { me.invul = 1; }); solo(m); m.hp = m.hpMax * 0.69; m.pw.next = 99; m.stun = 0; T.run(1, () => { T.put(80, 10); me.invul = 1; return m.pw.feast > 0; }); T.run(3.5, () => { T.put(80, 10); me.invul = 1; }); o.teles = ents.filter(e => e.kind === 'pwRoot' && !e.dead).length; T.mortal = true; let lo = 1; T.run(13, () => { T.put(80, 10); lo = Math.min(lo, me.hp / me.hpMax); me.hp = me.hpMax; return !(m.pw.feast > 0); }); T.mortal = false; o.full = [+(1 - lo).toFixed(2), ents.filter(e => e.kind === 'pwRoot' && !e.dead).length, T.stat('pwFeastFull')]; game.dungeon = null; return o;
  });
  check(r.adds.length === 2 && r.cabs === 2, '领主房有两根断电缆，一个所长都没救：两个帮手都在', r.adds); check(!r.freed.length, '救了维纳兹和韦德斯：两个帮手被关掉', r.freed); check(r.storm > 6 && r.same && r.other > 0.04, '闪电风暴：同极没事，不同极挨雷', [r.storm, r.same, r.other]); check(r.flip && r.tired > 1.5, '放完换极，自己愣住', [r.flip, r.tired]);
  check(r.roots === 6 && r.rootPol && r.heal > 0.03 && r.heal < 0.09, '吃电：六根电缆，一直回血', [r.roots, r.heal]); check(r.hits[0] === 3 && r.hits[1] === 6, '电缆异极 3 下、同极 6 下', r.hits); check(!r.choke[0] && r.choke[1] > 4, '全打断就噎住', r.choke); check(r.rest[0] === 0 && r.rest[1] > 1 && r.rest[2] > 0, '风暴刚放完先喘气，喘完才进阶段', r.rest); check(r.rx === 6 && r.noheal, '贴墙吃电电缆不重叠；被打晕时不回血', [r.rx, r.noheal]); check(r.teles === 3 && r.full[0] > 0.05 && !r.full[1], '救了泰利斯特：她打断三根；没打断完会炸一下，电缆收走', [r.teles, r.full]); await errs('帕特里斯');
}

if (parts.includes('gaze')) {
  const r = await page.evaluate(() => {
    const D = T.room('pw_grandine', r => r.type === 'normal'), P = D.roomRule, me = game.player, o = { kind: P && P.kind }; T.mortal = false; T.keep(2, [500, 100]); P.next = 0.1; T.run(0.3, () => T.hold()); let E = P.eye; o.eye = !!E; const [a, b] = T.foes(), S = () => { for (const m of [a, b]) { m.st = 'idle'; if (m.act) m.endAct(); } }; a.def_ = { ...a.def_, art: null };
    const step1 = (sec, f, look = 1) => T.run(sec, () => { T.put(450, 100); me.face = look; const s = P.eye ? P.eye.s : 1; a.x = 450 - s * 160; b.x = 450 + s * 160; a.y = b.y = 100; a.face = s; b.face = -s; S(); return f && f(); }); me.cool = {}; me.mp = me.mpMax; const skn = () => [...new Set(game.skillBar)].filter(id => id && SKILLS[id] && me.cool[id] > 0).length; o.bar = [...new Set(game.skillBar)].filter(id => id && SKILLS[id] && (game.skillLv[id] || 0) > 0).length;
    step1(4, () => !P.eye, E.s); o.forget = skn(); o.mp = +(me.mp / me.mpMax).toFixed(2); o.daze = [+a.stun.toFixed(1), +b.stun.toFixed(1)];
    P.next = 0.05; me.cool = {}; a.stun = b.stun = 0; step1(0.2); E = P.eye; const g0 = T.stat('pwGazeSafe'); step1(4, () => !P.eye, -E.s); o.safe = [skn(), T.stat('pwGazeSafe') - g0];
    P.next = 0.05; step1(0.2); E = P.eye; addStatus(me, 'blind', 9, { force: true }); const f0 = T.stat('pwForget'); T.run(4, () => { T.put(450, 100); addStatus(me, 'blind', 2, { force: true }); me.face = E.s; return !P.eye; }); o.blind = T.stat('pwForget') === f0; o.again = +P.next.toFixed(1); renderWorld(); ui.draw(); game.dungeon = null; return o;
  });
  check(r.kind === 'gaze' && r.eye, '格兰迪：虚无之眼', r); check(r.forget === Math.min(3, r.bar) && r.mp < 0.95, '看着它：忘掉 3 个技能、掉蓝', [r.forget, r.mp]); check(r.daze[0] > 0.5 && r.daze[1] === 0, '朝着眼睛的怪看呆，背对的没事', r.daze); check(r.safe[0] === 0 && r.safe[1] === 1, '背对它没事', r.safe); check(r.blind, '被墨汁糊了脸也没事'); check(r.again > 10, '11 秒一次', r.again); await errs('虚无之眼');
  const c = await page.evaluate(() => {
    const o = {}, me = game.player, one = (k, x, f, y = 100) => { const D = T.room('pw_grandine', r => r.type === 'normal'); T.keep(0); D.roomRule.next = 1e9; D.room.cleared = false; const m = spawnMonster(k, x, y, { lvl: 68, elite: k === 'pwBotura' }); m.invul = 0; T.run(0.6, () => { m.aiCd = 1; }); const q = f(m, D); game.dungeon = null; return q; }; T.mortal = false;
    o.one = one('pwGoo', 500, m => { const s0 = T.stat('pwOne'); m.hp = 1; T.hit(m); T.run(0.2); return [m.dead, ents.filter(e => e.kind === 'pwGoo' && !e.dead).length, T.stat('pwOne') - s0]; });
    o.split = one('pwGoo', 500, m => { const s0 = T.stat('pwOne'); T.hit(m, { dmg: 0.01 }); T.run(0.1); const L = ents.filter(e => e.kind === 'pwGoo' && !e.dead); const n = L.length; for (const e of L) { e.invul = 0; T.hit(e, { dmg: 0.01 }); } T.run(0.1); return [n, ents.filter(e => e.kind === 'pwGoo' && !e.dead).length, T.stat('pwOne') - s0]; });
    const fuse = f => one('pwTaran', 700, m => { T.put(500, 100); T.mortal = true; me.hp = me.hpMax; msStart(m, m.def_.attacks[0]); T.run(0.6, () => { me.invul = 0; }); const on = !!m.pwFuse; f(m); T.run(1.9, i => { me.invul = 0; m.aiCd = 9; }); T.mortal = false; return [on, +(1 - me.hp / me.hpMax).toFixed(2)]; }); o.fuse = fuse(() => {}); o.snap = fuse(m => { T.put(m.x - 420, 100); }); o.cut = fuse(m => { addStatus(m, 'stun', 1, { force: true }); if (m.act) m.endAct(true); });
    o.stalk = one('pwButcher', 600, m => { T.put(400, 100); me.face = 1; T.run(0.2, () => { me.face = 1; m.aiCd = 9; }); const a = m.speed; me.face = -1; T.run(0.2, () => { me.face = -1; m.aiCd = 9; }); return [Math.round(a), Math.round(m.speed)]; });
    o.ward = one('pwBotura', 700, m => { const q = ents.find(e => e.kind === 'pwCore'); const h = m.hp; T.hit(m, { dmg: 1 }); const a = h - m.hp; for (let i = 0; i < 12 && q; i++) T.hit(q); T.run(0.2); const s = m.stun; const h2 = m.hp; m.invul = 0; T.hit(m, { dmg: 1 }); return [!!q, +(a / (h2 - m.hp)).toFixed(3), +s.toFixed(1)]; });
    // 审查补的：柱子在时灼烧也减伤、波图拉先死柱子跟着碎；被烧死的史莱姆不算「一下打碎」；清房后墙上的眼睛收掉
    o.dot = one('pwBotura', 700, m => { const h = m.hp; addStatus(m, 'burn', 3, { dps: m.hpMax * 0.05, src: me }); T.run(3, () => { m.aiCd = 9; }); const lost = +((h - m.hp) / m.hpMax).toFixed(3); m.hp = 0; killEnt(m, me, {}); T.run(0.2); return [lost, ents.filter(e => e.kind === 'pwCore' && !e.dead).length]; });
    o.burnt = one('pwGoo', 500, m => { const s0 = T.stat('pwOne'); m.hp = 1; addStatus(m, 'burn', 3, { dps: 50, src: me }); T.run(1.5, () => { m.aiCd = 9; }); return [m.dead, T.stat('pwOne') - s0]; });
    { const D = T.room('pw_grandine', r => r.type === 'normal'), P = D.roomRule; P.next = 0.02; T.run(2.2, () => T.hold()); const on = !!P.eye; for (const m of T.foes()) { m.hp = 0; killEnt(m, me, {}); } T.run(1); renderWorld(); ui.draw(); o.gone = [on, D.room.cleared, P.eye]; game.dungeon = null; }
    o.squid = one('pwSquid', 600, m => { T.put(450, 100); const x = m.x; T.run(3, () => { me.invul = 1; }); return Math.round(m.x - x); });
    return o;
  });
  check(c.one[0] && c.one[1] === 0 && c.one[2] === 1, '史莱姆一下打死：碎掉，算进任务', c.one); check(c.split[0] === 2 && c.split[1] === 2 && c.split[2] === 0, '没打死就裂成两只，裂出来的不再裂', c.split); check(c.fuse[0] && c.fuse[1] > 0.02 && c.snap[1] === 0 && c.cut[1] === 0, '蛛丝引线：烧到就炸，跑远扯断 / 打断都没事', [c.fuse, c.snap, c.cut]); check(c.stalk[1] > c.stalk[0] * 2, '屠戮者：看着它就慢，背过身就冲', c.stalk); check(c.ward[0] && c.ward[1] < 0.1 && c.ward[2] > 3, '波图拉：供能柱没打掉几乎不掉血，打掉就愣住', c.ward); check(c.dot[0] < 0.02 && c.dot[1] === 0, '波图拉：柱子在时持续伤害也减，他先死柱子跟着碎', c.dot); check(c.burnt[0] && c.burnt[1] === 0, '烧死的史莱姆不算一下打碎', c.burnt); check(c.gone[0] && c.gone[1] && !c.gone[2], '清房后眼睛收掉', c.gone); check(c.squid === 0, '乌贼不挪窝'); await errs('格兰迪的怪');
}

if (parts.includes('ferman')) {
  const r = await page.evaluate(() => {
    const me = game.player, o = {}, go = () => { const D = T.room('pw_grandine', r => r.type === 'boss'); T.run(4, () => { me.invul = 1; }); const m = ents.find(e => e.kind === 'pwFerman'); m.invul = 0; for (const e of T.foes()) if (e !== m) e.dead = e.remove = true; return m; }, start = (m, x, w = 0.5) => { if (m.act) m.endAct(); m.stun = 0; m.msQueue = []; m.x = 600; m.y = 100; m.pw.next = 0.02; m.aiCd = 0.5; T.run(w, () => { T.put(x, 100); m.status = {}; m.stun = 0; if (m.act) m.endAct(); return !!m.pw.eye; }); return m.pw.eye; }; T.mortal = false;
    let m = go(), E = start(m, 400); o.side = E && E.s; me.cool = {}; const n0 = T.stat('pwForget'); T.mortal = true; let low = 1; T.run(5, () => { T.put(400, 100); me.face = 1; low = Math.min(low, me.hp / me.hpMax); me.hp = me.hpMax; return !m.pw.eye; }); o.look = [T.stat('pwForget') - n0, +(1 - low).toFixed(2), +(0.16 * msPunishK()).toFixed(2)];
    // 原地背对：没事，但他也没看见自己
    E = start(m, 400); me.hp = me.hpMax; const mi = T.stat('pwMirror'); T.run(5, () => { T.put(400, 100); me.face = -1; return !m.pw.eye; }); o.back = [me.hp === me.hpMax, T.stat('pwMirror') - mi];
    // 绕到眼睛那一侧背对它：他看见自己
    E = start(m, 400); T.run(5, () => { T.put(800, 100); me.face = -1; return !m.pw.eye; }); o.mirror = [me.hp === me.hpMax, T.stat('pwMirror') - mi, +m.stun.toFixed(1)]; T.mortal = false; renderWorld(); ui.draw();
    // 半血以后没看见自己：马上再来一次
    m.stun = 0; m.hp = m.hpMax * 0.4; E = start(m, 400, 5); T.run(5, () => { T.put(400, 100); me.face = -1; return !m.pw.eye; }); o.again = [m.pw.again, +m.pw.next.toFixed(1)]; game.dungeon = null; return o;
  });
  check(r.side === 1, '眼睛扔到弗曼自己背后那一侧（玩家正前方）', r); check(r.look[0] === 1 && Math.abs(r.look[1] - r.look[2]) < 0.04, '看着它：忘技能、掉约 ' + r.look[2], r.look); check(r.back[0] && r.back[1] === 0, '原地背对：没事', r.back); check(r.mirror[0] && r.mirror[1] === 1 && r.mirror[2] > 4, '绕到眼睛那一侧：弗曼看见自己，眩晕 5 秒', r.mirror); check(r.again[0] && r.again[1] < 0.6, '半血以后没让他看见自己就马上再来一次', r.again); await errs('弗曼');
}

if (parts.includes('quest')) {
  const r = await page.evaluate(() => {
    const d = save.data; d.questDone ??= {}; game.lvl = 65; for (const q of ['q_pw02', 'q_pw04', 'q_pw05']) d.questDone[q] = Date.now(); const o = { acc: ['s_pw_vent', 's_pw_hungry'].map(q => { questAccept(q); return questState(q); }) };
    const D = T.room('pw_kore', r => r.type === 'normal'), P = D.roomRule; T.keep(1); const v = ents.find(e => e.kind === 'pwValve'); T.hit(v); T.run(0.3, () => T.hold()); T.hit(v); T.run(0.1); o.vent = goalVal(QUESTS.s_pw_vent, questRec('s_pw_vent'), 0); game.dungeon = null;
    const E = T.room('pw_furtz', r => r.type === 'normal'); T.keep(1); const b = ents.find(e => e.kind === 'pwBreaker'); for (let i = 0; i < 5; i++) { T.hit(b); T.run(0.3, () => T.hold()); } o.brk = goalVal(QUESTS.s_pw_hungry, questRec('s_pw_hungry'), 0); o.text = goalText(QUESTS.s_pw_vent.goals[0]); o.to = guide.targetOf ? (guide.targetOf(QUESTS.s_pw_vent) || {}).gate : null; game.dungeon = null; return o;
  });
  check(r.acc.every(s => s === 'active'), '两条支线能接', r); check(r.vent === 1 && r.brk === 1, '敲阀门 / 关电闸算进任务', [r.vent, r.brk]); check(r.to === 'pw_kore', '自动前往知道去哪张图', r.to); await errs('支线');
}
if (parts.includes('town')) {   // 泰利斯特不在城里的那一步：她的任务由纳乐凯代收代发，自动前往也带去找他
  const r = await page.evaluate(async () => {
    const d = save.data, o = {}; game.lvl = 68; for (const q of ['q_at08', 'q_pw01', 'q_pw02', 'q_pw03', 'q_pw04', 'q_pw05']) d.questDone[q] = Date.now(); d.quests = {}; delete d.questDone.s_pw_vent; game.paused = false; await enterScene('power_town', 'right'); const who = () => world.npcs.map(e => e.npc.id).sort().join(); questAccept('s_pw_vent'); questRec('s_pw_vent').p[0] = 10; const at = () => { guide.pin = 's_pw_vent'; return guide.focus().npc; };
    o.a = [who(), at(), questsOfNpc('teles').includes('s_pw_vent')]; questAccept('q_pw06'); o.b = [who(), at(), questsOfNpc('narke').includes('s_pw_vent')]; npcSet(NPCS.narke, 'done', 's_pw_vent'); o.say = npcUI.pages; d.questDone.q_pw06 = 1; delete d.quests.q_pw06; bus.emit('questDone', { id: 'q_pw06' }); o.c = [who(), at()]; return o;
  });
  check(r.a[0] === 'narke,teles' && r.a[1] === 'teles' && r.a[2], '平时任务找泰利斯特', r.a); check(r.b[0] === 'narke' && r.b[1] === 'narke' && r.b[2] && r.say.length === 1 && r.say[0].includes('总监不在'), '她不在时纳乐凯代收', [r.b, r.say]); check(r.c[0] === 'narke,teles,venas,wedes' && r.c[1] === 'teles', '第 6 步做完，三个人都在城里', r.c); await errs('城里');
}
const bad = logs.filter(l => l.type === 'pageerror'); check(!bad.length, '没有页面报错', bad.slice(0, 2).map(l => l.text.slice(0, 200)));
await browser.close(); console.log(fail ? '✗ ' + fail + ' 项不通过' : '✓ 能源中心全部通过'); process.exit(fail ? 1 : 0);
