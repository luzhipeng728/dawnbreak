// 联机：地图规则 + 小怪特性在队员那边也对得上（2 个真实客户端组队，每类规则进一张图打十几秒）
// 对比：规则种类一致、规则事件（rrNet）队员一一收到且时间差 < 0.3 秒、怪和摆设数量一致、两边都没有报错；
//       特性段：主机刷持盾 / 伪装 / 残骸重组 / 控线怪，队员那边的举盾、现身、残骸、连线状态跟着走
//       同步段：队员被偷的钱打倒后拿回来、衍生怪队员也没有奖励、漏掉的护壳 / 标记 / 火盆事件靠快照补上、命中包带属性
// 用法：node test/mp_traits.mjs [规则,规则…|traits|sync]   （不写 = 全部）
import fs from 'node:fs';
import { startServer, launchPlayers, ok, result, sleep, until, uiRegister, uiCreateChar, dumpErrors } from './net_lib.mjs';
const only = process.argv[2] ? process.argv[2].split(',') : null, LV = 60, out = 'test/shots/mp_traits'; fs.mkdirSync(out, { recursive: true });
const srv = await startServer();
const { players, close } = await launchPlayers(2);
const pages = players.map(p => p.page), names = ['alice', 'bob'], [H, G] = pages;
const PROBE = () => {
  if (window.__q) return; const Q = window.__q = { on: false, ev: [], err: [], hurt: 0 };
  const send0 = coop.send; coop.send = function (d, to) { if (Q.on && d && d.k === 'mech' && coop.role === 'host' && (d.e === 'room' || d.e === 'hook')) Q.ev.push({ h: d.d.h, T: Date.now() }); return send0.call(this, d, to); };
  const cr0 = window.coopMechRecv; window.coopMechRecv = function (d) { if (Q.on && d && (d.e === 'room' || d.e === 'hook')) Q.ev.push({ h: d.d && d.d.h, T: Date.now() }); return cr0.apply(this, arguments); };
  const ce = console.error; console.error = function (...a) { Q.err.push(a.map(x => x && x.stack || String(x)).join(' ').slice(0, 400)); return ce.apply(console, a); };
  const hu0 = game.onPlayerHurt; game.onPlayerHurt = function (p, dmg, a) { if (Q.on && p === game.player) Q.hurt++; return hu0.call(this, p, dmg, a); };
};
const town = async () => { for (const P of pages) await P.evaluate(() => { bot.on = false; if (game.scene === 'dungeon') { menus.closeAll(); lootAll(); goTown(); } }); for (const P of pages) await until(P, () => game.scene === 'town' && coop.state === 'none', null, 15000); };
const enter = async id => { await H.evaluate(id => enterDungeon(id, 0), id); return (await Promise.all(pages.map(P => until(P, id => game.scene === 'dungeon' && coop.state === 'play' && !game.dungeon.transition && game.dungeon.def.id === id, id, 45000)))).every(Boolean); };
const snap = P => P.evaluate(() => { const L = ents.filter(e => e.team === 'e' && !e.dead && !e.remove), cnt = {}; for (const e of L) if (e.nid) cnt[e.kind] = (cnt[e.kind] || 0) + 1; return { rule: game.dungeon.roomRule && game.dungeon.roomRule.kind, cnt, hud: !!game.dungeon.roomRule, cleared: !!game.dungeon.room.cleared }; });
try {
  for (let i = 0; i < 2; i++) {
    ok(await uiRegister(pages[i], srv.url, names[i]), `${names[i]} 注册`); ok(await uiCreateChar(pages[i], 0), `${names[i]} 建角色进城`);
    await pages[i].evaluate(lv => { testLoadout(lv); save.data.fatigue = 9999; save.data.questDone.q_an01 = Date.now(); save.write(); netTown.hello(true); }, LV); await pages[i].evaluate(PROBE);
  }
  await H.evaluate(() => netPartyInvite(null, 'bob')); await until(G, () => menus.isOpen('nd_pinv'), null, 8000); await G.click('.netask button:has-text("加入队伍")');
  ok(await until(H, () => netParty.p && netParty.p.members.length === 2, null, 8000), '组队 2 人');
  const maps = await H.evaluate(() => { const o = {}; for (const D of Object.values(DUNGEONS)) if (D.roomRule && D.roomRule.kind && !D.raid && !D.region?.raid && !/^(raid|ozma|abyss)/.test(D.id)) (o[D.roomRule.kind] ??= []).push(D.id); for (const D of Object.values(DUNGEONS)) if (D.roomRule && D.roomRule.kind && !o[D.roomRule.kind]) o[D.roomRule.kind] = [D.id]; return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v[0]])); });
  for (const [k, id] of Object.entries(maps)) {
    if (only && !only.includes(k)) continue;
    await town(); for (const P of pages) await P.evaluate(() => { const Q = window.__q; Q.ev = []; Q.err = []; Q.hurt = 0; Q.on = true; save.data.fatigue = 9999; inv.add(makeItem('abyss_ticket', 2)); save.write(); });
    if (!ok(await enter(id), `${k}：两人进图 ${id}`)) continue;
    // 主机无敌、到处走动，隔一会儿打一下附近的怪 / 摆设；队员在另一边走动挨打，不会死
    await H.evaluate(() => { let n = 0; window.__iv = setInterval(() => { const p = game.player; if (!game.dungeon || !p) return; n++; p.hp = p.hpMax; p.invul = 1; p.x = clamp(game.room.x1 * (0.5 + 0.4 * Math.sin(n / 22)), 40, game.room.x1 - 40); p.y = DEPTH / 2 + Math.cos(n / 17) * 60; const g = [...coop.mates.values()][0]; for (const e of ents) if (e.team === 'e' && !e.dead) { if (g && !(e.def_ && e.def_.msObj)) { e.tgt = g; e.tgtT = game.t + 5; } if (n % 12 === 0 && Math.abs(e.x - p.x) < 110) { e.invul = 0; applyHit(p, e, { dmg: e.def_ && (e.def_.roomProp || e.def_.msObj) ? 1 : 0.15, stun: 0.2, sure: true }, {}); } } }, 100); });
    await G.evaluate(() => { let n = 0; window.__iv = setInterval(() => { const p = game.player; if (!game.dungeon || !p) return; n++; p.hp = p.hpMax; p.invul = 0; if (p.free) { p.x = clamp(p.x + Math.sin(n / 14) * 22, 40, game.room.x1 - 40); p.y = clamp(DEPTH / 2 + Math.sin(n / 9) * 50, 8, DEPTH - 8); } }, 100); });
    await sleep(6500); await G.screenshot({ path: `${out}/${k}.png` }); const [a, b] = await Promise.all([snap(H), snap(G)]); await sleep(5500);
    for (const P of pages) await P.evaluate(() => { clearInterval(window.__iv); window.__q.on = false; });
    const [qa, qb] = await Promise.all(pages.map(P => P.evaluate(() => ({ ev: window.__q.ev, err: window.__q.err, hurt: window.__q.hurt }))));
    const A = {}, B = {}; let dt = 0; for (const e of qa.ev) (A[e.h] ??= []).push(e.T); for (const e of qb.ev) (B[e.h] ??= []).push(e.T); const miss = []; for (const h in A) { A[h].forEach((T, i) => { if (B[h] && B[h][i] !== undefined) dt = Math.max(dt, Math.abs(B[h][i] - T)); }); if (Math.abs((B[h] || []).length - A[h].length) > 1) miss.push(h + ' ' + A[h].length + '/' + (B[h] || []).length); }
    console.log(`  [${k}] 事件 ${JSON.stringify(Object.fromEntries(Object.entries(A).map(([h, v]) => [h, v.length])))} 最大时间差 ${dt}ms；怪 主机 ${JSON.stringify(a.cnt)} / 队员 ${JSON.stringify(b.cnt)}；队员挨打 ${qb.hurt}`);
    ok(a.rule === k && b.rule === k, `${k}：两边都装上这条规则`, [a.rule, b.rule]); ok(!miss.length && dt < 300, `${k}：规则事件队员都收到`, miss);
    const num = o => Object.values(o).reduce((x, y) => x + y, 0); ok(Math.abs(num(a.cnt) - num(b.cnt)) <= 1, `${k}：两边的怪和摆设一致`, [a.cnt, b.cnt]); ok(!qa.err.length && !qb.err.length, `${k}：两边没有报错`, [...qa.err.slice(0, 2), ...qb.err.slice(0, 2)]);
  }
  if (!only || only.includes('traits')) {
    await town(); for (const P of pages) await P.evaluate(() => { const Q = window.__q; Q.ev = []; Q.err = []; Q.hurt = 0; Q.on = true; }); ok(await enter('lorien'), '特性：进图');
    const T = await H.evaluate(() => { const find = f => Object.keys(MON).find(k => MON[k].msTraits && f(MON[k].msTraits)); return { shield: find(t => t.frontShield), rebuild: find(t => t.rebuild), disg: find(t => t.disguise), tether: Object.keys(MON).find(k => (MON[k].attacks || []).some(a => a.ms === 'tether')) }; });
    console.log('  用到的怪 ' + JSON.stringify(T)); ok(Object.values(T).every(Boolean), '特性：每种特性都有怪在用', T);
    const ids = await H.evaluate(async T => { await loadBundles(monBundles(Object.values(T))); for (const e of [...ents]) if (e.team === 'e' && !e.dead) e.remove = true; window.__hold = setInterval(() => { const p = game.player; p.hp = p.hpMax; p.invul = 1; p.x = 60; p.y = DEPTH / 2; }, 100); const o = {}; let x = 420; for (const [n, k] of Object.entries(T)) { const m = spawnMonster(k, x, DEPTH / 2, { lvl: 60 }); m.speed = 0; m.aiCd = 99; o[n] = m.nid; x += 110; } coop.flushSpawns && coop.flushSpawns(); window.__m = Object.fromEntries(Object.entries(o).map(([n, id]) => [n, ents.find(e => e.nid === id)])); return o; }, T);
    await G.evaluate(() => { window.__hold = setInterval(() => { const p = game.player; p.hp = p.hpMax; p.invul = 1; p.x = 120; p.y = 20; }, 100); }); await sleep(1500);
    const g0 = await G.evaluate(ids => { const P = n => coop.puppets.get(ids[n]); return { shield: !!(P('shield') && P('shield').mtShield && P('shield').mtShield.up), disg: !!(P('disg') && P('disg').msDisg) }; }, ids); ok(g0.shield, '特性：队员看到它举着盾', g0); ok(g0.disg, '特性：队员看到它伪装着', g0);
    await G.screenshot({ path: `${out}/traits-1.png` });
    await H.evaluate(() => { const M = window.__m, p = game.player; const back = M.shield; p.x = back.x - back.face * 60; applyHit(p, back, { dmg: 0.1, stun: 0.3, sure: true }, {}); applyHit(p, M.disg, { dmg: 0.1, stun: 0.2, sure: true }, {}); const i = M.tether.def_.attacks.findIndex(a => a.ms === 'tether'); monForceSkill(M.tether, i); M.rebuild.invul = 0; M.rebuild.hp = 0; killEnt(M.rebuild, p, {}); });
    await sleep(1300); const g1 = await G.evaluate(ids => { const P = n => coop.puppets.get(ids[n]); return { shield: !!(P('shield') && P('shield').mtShield && P('shield').mtShield.up), disg: !!(P('disg') && P('disg').msDisg), rubble: ents.filter(e => e.kind === 'mtRubble' && !e.dead).length }; }, ids); const h1 = await H.evaluate(() => ({ shield: !!window.__m.shield.mtShield.up, disg: !!window.__m.disg.msDisg, rubble: ents.filter(e => e.kind === 'mtRubble' && !e.dead).length }));
    console.log('  主机 ' + JSON.stringify(h1) + ' / 队员 ' + JSON.stringify(g1)); ok(JSON.stringify(h1) === JSON.stringify(g1) && !h1.disg && h1.rubble === 1, '特性：破盾 / 现身 / 留下残骸，队员看到的一样', [h1, g1]);
    await G.screenshot({ path: `${out}/traits-2.png` }); await sleep(5000); const e2 = await Promise.all(pages.map(P => P.evaluate(() => window.__q.err))); ok(!e2[0].length && !e2[1].length, '特性：两边没有报错', e2.map(x => x.slice(0, 3)));
  }
  if (!only || only.includes('sync')) {
    await town(); for (const P of pages) await P.evaluate(() => { const Q = window.__q; Q.ev = []; Q.err = []; Q.on = true; clearInterval(window.__hold); }); ok(await enter('lorien'), '同步：进图');
    const K = await H.evaluate(async () => { const k = Object.keys(MON).find(k => !MON[k].coward && (MON[k].attacks || []).some(A => A.ms === 'steal')), s = 'knightLight'; await loadBundles(monBundles([k, s, 'goblin']));
      for (const e of [...ents]) if (e.team === 'e' && !e.dead) e.remove = true; game.dungeon.waves = [{ n: 1, o: {}, pool: [['goblin', 1]] }, { n: 1, o: {}, pool: [['goblin', 1]] }];
      window.__hold = setInterval(() => { const p = game.player; p.hp = p.hpMax; p.invul = 1; p.x = 60; p.y = DEPTH / 2; }, 100);
      const mk = (k, x) => { const m = spawnMonster(k, x, DEPTH / 2, { lvl: 60 }); m.speed = 0; m.aiCd = 99; return m; }; window.__t = mk(k, 700); window.__s = mk('goblin', 900); window.__k = mk(s, 1000); coop.flushSpawns(); return { k, steal: window.__t.nid, shell: window.__s.nid }; });
    await G.evaluate(() => { game.gold = 100000; window.__hold = setInterval(() => { const p = game.player; p.hp = p.hpMax; p.invul = 0; p.x = 660; p.y = DEPTH / 2; }, 50); }); await sleep(900);
    await H.evaluate(() => { game.gold = 100000; const m = window.__t, g = [...coop.mates.values()][0]; m.tgt = g; m.tgtT = game.t + 9; m.face = -1; monForceSkill(m, m.def_.attacks.findIndex(A => A.ms === 'steal')); });
    await sleep(1500); const sg = await G.evaluate(id => { const m = coop.puppets.get(id); return { lost: 100000 - game.gold, bag: m && m.mtBag && m.mtBag.amt }; }, K.steal), sh = await H.evaluate(() => ({ bag: !!window.__t.mtBag, gold: game.gold }));
    console.log('  偷钱（' + K.k + '） 队员 ' + JSON.stringify(sg) + ' / 主机 ' + JSON.stringify(sh)); ok(sg.lost > 0 && sg.bag === sg.lost, '同步：队员被偷的是自己的钱', sg); ok(sh.bag && sh.gold === 100000, '同步：主机上这只怪背着包跑，主机的钱没动', sh);
    await H.evaluate(() => { const m = window.__t; m.invul = 0; m.hp = 0; m.noLoot = true; killEnt(m, game.player, {}); }); await sleep(900); const back = await G.evaluate(() => game.gold + drops.filter(d => d.kind === 'gold').reduce((a, d) => a + d.amount, 0) - 100000); ok(back > 0 && back <= sg.lost, '同步：打倒它，队员连本带利拿回来', back);
    const e0 = await G.evaluate(() => ({ e: game.dungeon.expGot, k: game.dungeon.kills })); await H.evaluate(() => { const L = msSummon(window.__k, 'goblin', 2); window.__kid = L; coop.flushSpawns(); }); await sleep(600); await H.evaluate(() => { for (const m of window.__kid) { m.invul = 0; m.hp = 0; killEnt(m, game.player, {}); } }); await sleep(700); const e1 = await G.evaluate(() => ({ e: game.dungeon.expGot, k: game.dungeon.kills })); ok(e1.e === e0.e && e1.k === e0.k, '同步：召来的帮手队员也没有经验', [e0, e1]);
    await H.evaluate(() => { const m = window.__s; rrShellOn(m, 4); m.rrShell.n = 3; m.rrMark = 2; }); await sleep(600); const q1 = await G.evaluate(id => { const m = coop.puppets.get(id); return m && { shell: m.rrShell && m.rrShell.n, mark: m.rrMark }; }, K.shell); ok(q1 && q1.shell === 3 && q1.mark === 2, '同步：没收到事件也能从快照补上护壳和标记', q1);
    await H.evaluate(() => { const m = window.__s; m.rrShell = null; msMulSet(m, 'rrShell', null); window.__el = null; const d0 = m.onDamaged; m.onDamaged = function (t, a, dmg, c, h) { window.__el = h.elem; return d0 && d0.call(this, t, a, dmg, c, h); }; }); await sleep(500);
    ok(await G.evaluate(id => { const m = coop.puppets.get(id); const gone = !m.rrShell; m.invul = 0; applyHit(game.player, m, { dmg: 0.01, sure: true, elem: 'fire' }, { proj: true }); return gone; }, K.shell), '同步：护壳没了队员那边也没了'); await sleep(500); ok(await H.evaluate(() => window.__el) === 'fire', '同步：队员的命中带着属性');
    const e3 = await Promise.all(pages.map(P => P.evaluate(() => window.__q.err))); ok(!e3[0].length && !e3[1].length, '同步：两边没有报错', e3.map(x => x.slice(0, 3)));
  }
} catch (e) { ok(false, '测试异常 ' + (e.stack || e)); }
const errs = [...new Set(dumpErrors(players).map(s => s.slice(0, 300)))]; ok(!errs.length, '页面没有报错', errs.slice(0, 5)); await close(); await srv.stop(); const r = result(); console.log(r.fails ? `✗ ${r.fails}/${r.total} 项不通过` : `✓ 全部 ${r.total} 项通过`); process.exit(r.fails ? 1 : 0);
