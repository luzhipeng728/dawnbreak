// 能源中心（docs/POWER_STATION.md）：锅炉压力 / 传送带两条房间规则、起重机电闸、燃烧的皮兹塌缩、两个领主的招牌机制、支线的"地图机关"目标。用法：node test/power_station.mjs [boiler,belt,avenger,samuel,quest]
import { launch, URL_BASE } from './lib.mjs';
const parts = (process.argv[2] || 'boiler,belt,avenger,samuel,quest').split(',');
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

if (parts.includes('quest')) {
  const r = await page.evaluate(() => {
    const d = save.data; d.questDone ??= {}; game.lvl = 65; for (const q of ['q_pw02', 'q_pw04', 'q_pw05']) d.questDone[q] = Date.now(); const o = { acc: ['s_pw_vent', 's_pw_hungry'].map(q => { questAccept(q); return questState(q); }) };
    const D = T.room('pw_kore', r => r.type === 'normal'), P = D.roomRule; T.keep(1); const v = ents.find(e => e.kind === 'pwValve'); T.hit(v); T.run(0.3, () => T.hold()); T.hit(v); T.run(0.1); o.vent = goalVal(QUESTS.s_pw_vent, questRec('s_pw_vent'), 0); game.dungeon = null;
    const E = T.room('pw_furtz', r => r.type === 'normal'); T.keep(1); const b = ents.find(e => e.kind === 'pwBreaker'); for (let i = 0; i < 5; i++) { T.hit(b); T.run(0.3, () => T.hold()); } o.brk = goalVal(QUESTS.s_pw_hungry, questRec('s_pw_hungry'), 0); o.text = goalText(QUESTS.s_pw_vent.goals[0]); o.to = guide.targetOf ? (guide.targetOf(QUESTS.s_pw_vent) || {}).gate : null; game.dungeon = null; return o;
  });
  check(r.acc.every(s => s === 'active'), '两条支线能接', r); check(r.vent === 1 && r.brk === 1, '敲阀门 / 关电闸算进任务', [r.vent, r.brk]); check(r.to === 'pw_kore', '自动前往知道去哪张图', r.to); await errs('支线');
}
const bad = logs.filter(l => l.type === 'pageerror'); check(!bad.length, '没有页面报错', bad.slice(0, 2).map(l => l.text.slice(0, 200)));
await browser.close(); console.log(fail ? '✗ ' + fail + ' 项不通过' : '✓ 能源中心全部通过'); process.exit(fail ? 1 : 0);
