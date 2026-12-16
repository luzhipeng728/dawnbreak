// 怪物图鉴（docs/BESTIARY.md）：说明齐不齐、打倒计数和星星、新怪卡片、倒下说明、奖励、老存档补记、窗口；以及"说明怎么写、怪就怎么打"的几条规则。node test/beast.mjs [data,play,ui,rules]
import { launch, URL_BASE } from './lib.mjs'; import fs from 'fs';
const parts = (process.argv[2] || 'data,play,ui,rules').split(','), out = 'test/shots/beast'; fs.mkdirSync(out, { recursive: true });
let bad = 0; const ok = (c, t, d) => { console.log((c ? '  ✓ ' : '  ✗ ') + t + (c || d === undefined ? '' : '  ' + JSON.stringify(d).slice(0, 400))); if (!c) bad++; };
const { browser, page, logs } = await launch({ width: 1280, height: 720 });
const open = async (q, f = () => game.player) => { await page.goto(URL_BASE + '?mute&fresh&' + q, { waitUntil: 'commit' }); await page.waitForFunction('window.__READY && (' + f + ')()', null, { timeout: 60000 }); };

if (parts.includes('data')) {
  console.log('== 说明');
  await open('town&cls=sword&lv=10');
  const r = await page.evaluate(() => {
    const need = new Set(); for (const id in DUNGEONS) { const D = DUNGEONS[id]; if (D.story) continue; for (const [k] of D.mobs || []) need.add(k); for (const [k] of (MAP_IDENTITY[id] || {}).mobs || []) need.add(k); for (const b of [].concat(D.boss || [])) { need.add(b.kind || b); for (const s of (MON[b.kind || b] || {}).summons || []) need.add(s); } for (const e of [].concat(D.elite || [], D.preBossKind || [], JSON.stringify(D.fixed || 0).match(/\w+/g) || [])) if (MON[e]) need.add(e); }
    const G = BEAST_GUIDE, all = Object.values(G).flatMap(g => [g.a, g.c]), I = beastIndex();
    return { n: need.size, miss: [...need].filter(k => MON[k] && !MON[k].msObj && (MON[k].attacks || []).length && !G[k]), lost: Object.keys(G).filter(k => !I.at[k]), ghost: Object.keys(G).filter(k => !MON[k]), long: all.filter(t => !t || t.length > 26 || t.length < 8), bang: all.filter(t => /[！!—…]|霸体伤害|windup|[a-z]{3,}/.test(t)), dup: all.length - new Set(all).size,
      nodg: Object.keys(DUNGEONS).filter(d => !DUNGEONS[d].story && !I.dg[d]), other: I.groups.filter(g => g[0] === '其他').length, noname: [...new Set(Object.keys(G).flatMap(k => (MON[k].attacks || []).filter(a => beastMove(a) === '攻击').map(a => k + ':' + (a.ms || a.clip))))] };
  });
  ok(r.n > 300 && !r.miss.length, `地下城里会碰到的 ${r.n} 种怪都有说明`, r.miss); ok(!r.lost.length, '每种写了说明的怪都翻得到', r.lost); ok(!r.ghost.length && !r.dup, '没有多余的、没有重复的句子', r); ok(!r.long.length, '每句 8~26 个字', r.long); ok(!r.bang.length, '没有感叹号、破折号、英文', r.bang);
  ok(!r.nodg.length && !r.other, '每张图都分进了区域', r.nodg); ok(!r.noname.length, '每一招都叫得出名字', r.noname);
}

if (parts.includes('play')) {
  console.log('== 打怪');
  await open('dungeon=lorien&cls=sword&lv=10', () => game.scene === 'dungeon');
  await page.evaluate(() => { Math.random = mulberry(7); for (const m of ents) if (m.team === 'e') m.aiCd = 1e9; window.keep = setInterval(() => { game.player.invul = 9; }, 30); });
  const card = await page.waitForFunction(() => document.querySelector('#beastcard .p span'), null, { timeout: 15000 }).then(() => page.evaluate(() => [...document.querySelectorAll('#beastcard .p')].map(e => [e.dataset.k, e.innerText])));
  ok(card.length && await page.evaluate(c => c.every(([k, t]) => t.includes(MON[k].name) && t.includes(BEAST_GUIDE[k].a)), card), `第一次见到：卡片写着名字和它会什么（${card.map(c => c[1].split('\n')[0]).join('、')}）`, card);
  await page.screenshot({ path: out + '/card.png' });
  const star = await page.evaluate(async () => { const k = ents.find(m => m.team === 'e' && BEAST_GUIDE[m.kind]).kind, L = []; for (let i = 1; i <= 80; i++) { const m = spawnMonster(k, 600, 100, { lvl: 1 }); m.hp = 0; killEnt(m, game.player, {}); if ([1, 3, 10, 30, 80].includes(i)) L.push(beast.star(k)); } return { k, L, n: beast.data().k[k], acct: save.acct.beast.k[k] }; });
  ok(star.n === 80 && star.acct === 80 && star.L.join() === '1,2,3,4,5', `打倒 1 / 3 / 10 / 30 / 80 只 → ${star.L.join(' / ')} 星`, star);
  const again = await page.evaluate(async () => { document.querySelectorAll('#beastcard .p').forEach(e => e.remove()); beastCard.on = []; beast.cards.length = 0; await new Promise(r => setTimeout(r, 900)); return document.querySelectorAll('#beastcard .p').length; }); ok(again === 0, '见过的不再弹');
  const off = await page.evaluate(async () => { setPref('beastCard', false); spawnMonster('goblinCaptain', game.player.x + 120, 100, { lvl: 1 }).aiCd = 1e9; await new Promise(r => setTimeout(r, 1200)); const n = document.querySelectorAll('#beastcard .p').length, met = !!beast.data().m.goblinCaptain; setPref('beastCard', true); return { n, met }; }); ok(off.n === 0 && off.met, '设置里关掉：不弹卡片，图鉴照记', off);
  const dis = await page.evaluate(async () => { const m = spawnMonster('riftCaster', game.player.x + 150, 100, { lvl: 1 }); m.msDisg = m.msDisg || true; await new Promise(r => setTimeout(r, 1000)); const a = !!beast.data().m.riftCaster; m.msDisg = null; await new Promise(r => setTimeout(r, 1000)); const b = !!beast.data().m.riftCaster; m.remove = true; return { a, b }; }); ok(!dis.a && dis.b, '伪装着的怪先不说破，露馅了才记', dis);

  console.log('== 倒下');
  const dead = await page.evaluate(async () => {
    clearInterval(window.keep); const p = game.player, B = beast.data(); for (const m of ents) if (m.team === 'e') m.remove = true; await new Promise(r => setTimeout(r, 200)); p.invul = 0; p.status = {}; p.hp = p.hpMax; beast.log.length = 0; delete B.k.goblinThrower; delete B.d.goblinThrower; const k0 = beast.knows('goblinThrower');
    const hit = (kind, frac, o) => { const m = spawnMonster(kind, p.x + 60, p.y, { lvl: 10 }); m.aiCd = 1e9; p.invul = 0; p.dead || applyHit(m, p, { dmg: 1, sure: true, knock: 0, stun: 0 }, o); const x = beast.log[beast.log.length - 1], real = p.hpMax * frac; p.hp = Math.max(0, p.hp + x.dmg - real); x.dmg = real; return m; };
    const g = hit('goblin', 0.6); await new Promise(r => setTimeout(r, 260)); const t = hit('goblinThrower', 0.39, { proj: true }); p.invul = 0; p.hp = 1; applyHit(t, p, { dmg: 5, sure: true, knock: 0 }, { proj: true, srcProj: {} });
    await new Promise(r => setTimeout(r, 400)); return { dead: p.dead, k0, R: beast.recap, d: B.d.goblinThrower, k1: beast.knows('goblinThrower'), tip: BEAST_GUIDE.goblinThrower.c, state: game.dungeon.state };
  });
  ok(dead.dead && dead.R && dead.R.kind === 'goblinThrower' && dead.R.mv === '远程攻击' && dead.R.tip === dead.tip, `说得出是谁、用什么打倒的：${dead.R && dead.R.name}（${dead.R && dead.R.mv}）`, dead);
  ok(dead.R && dead.R.parts[0][0] === '哥布林' && dead.R.parts[0][1] > 40 && dead.R.parts.reduce((s, x) => s + x[1], 0) >= 98, '刚才 10 秒各占多少：' + JSON.stringify(dead.R && dead.R.parts), dead.R); ok(!dead.k0 && dead.k1 && dead.d === 1, '被它打倒一次，就知道怎么打了', dead);
  await page.waitForTimeout(500); await page.screenshot({ path: out + '/dead.png' });
  const who = await page.evaluate(async () => {
    const p = game.player, wait = ms => new Promise(r => setTimeout(r, ms)); p.dead = false; p.hp = p.hpMax; p.setState('idle'); await wait(120); const cleared = beast.log.length === 0 && !beast.recap;
    const m = spawnMonster('goblin', p.x + 60, p.y, { lvl: 10 }), L = beast.log, last = () => { const x = L[L.length - 1]; return x && [x.name, x.mv]; }, up = () => { p.invul = 0; p.hp = p.hpMax; p.setState('idle'); }; m.aiCd = 1e9;
    up(); msArea(m, p.x, p.y, 120, { use: 'aoe', dmg: 0.1 }); const area = last(); up(); msTrueHit(m, p, 0.05); const tru = last(); up(); msReflectHit(m, p, 200, { type: 'phys' }, { type: 'all', k: 0.3 }); const refl = last();
    up(); addStatus(p, 'poison', 3, { src: m, dps: 40, force: true }); for (let i = 0; i < 60 && (last() || [])[1] !== STATUS_NAME.poison; i++) await wait(50); const dot = last(); p.status = {};
    const n = L.length; p.hp -= Math.round(p.hpMax * 0.1); await wait(150); const self = L.length === n; up(); const rp = game.player; game.realPlayer = p; game.player = Object.create(p); applyHit(m, p, { dmg: 0.1, sure: true, knock: 0 }); game.player = rp; game.realPlayer = null; const coopSeen = L.length === n + 1;
    document.querySelectorAll('#beastcard .p').forEach(e => e.remove()); beastCard.on = []; delete beast.data().m.forestCat; const K = Object.keys(BEAST_GUIDE).find(k => !beast.data().m[k] && !beastIndex().boss.has(k) && !(MON[k].msTraits || {}).disguise); const q = spawnMonster(K, p.x + 90, p.y, { lvl: 1 }); q.hp = 0; killEnt(q, p, {}); await wait(700); const quick = [...document.querySelectorAll('#beastcard .p')].some(e => e.dataset.k === K); return { cleared, area, tru, refl, dot, self, coopSeen, quick, K };
  });
  ok(who.area[1] === '范围攻击' && who.tru.join() === '哥布林,大招' && who.refl[1] === '反弹' && who.dot.join() === '哥布林,中毒', '分得清是范围攻击、大招、反弹还是中毒', who); ok(who.self && who.coopSeen && who.cleared, '自己放血的技能不算；组队时怪盯着队友、打中我也算；复活后重新记', who); ok(who.quick, '一照面就打死的怪，卡片照样弹', who);
}

if (parts.includes('ui')) {
  console.log('== 窗口和奖励');
  await open('town&cls=sword&lv=20', () => game.scene === 'town');
  const old = await page.evaluate(() => { delete save.acct.beast; save.chars = save.chars.length ? save.chars : [save.data]; delete save.chars[0].bst; save.chars[0].best = { 'lorien:0': 'S' }; const B = beast.data(), L = beastIndex().dg.lorien; return { L: L.map(k => beast.star(k)), other: beast.star('skasa'), twice: (B.k = {}, beast.data().k) }; }); ok(old.L.every(s => s === 2) && old.other === 0 && !Object.keys(old.twice).length, '老玩家打通过的图，里面的怪都算认识（只补一次）', old);
  const gift = await page.evaluate(() => { const B = beast.data(), L = beastIndex().dg.lorien; for (const k of L) { B.m[k] = 1; B.k[k] = 0; } B.r = {}; const a = [0, 1, 2].map(i => beast.canTake('lorien', i)); for (const k of L) B.k[k] = 99; const g0 = game.gold, c0 = save.data.coins || 0, G = beast.take([['lorien', 0], ['lorien', 1]]), G2 = beast.take([['lorien', 0]]), only = beast.gifts().filter(x => x[0] === 'lorien').length; return { a, G, G2, gold: game.gold - g0, coins: save.data.coins - c0, only }; });
  ok(!gift.a[0] && gift.G.n === 2 && gift.gold === gift.G.gold && gift.coins === 1 && gift.G2 === null && gift.only === 1, '奖励：没够不能领、够了能领、领过不能再领', gift);
  await page.evaluate(() => { const B = beast.data(), L = beastIndex().dg.lorien; B.m = { goblin: 1, goblinThrower: 1 }; B.k = { goblin: 99 }; B.d = {}; B.r = {}; menus.show('beast', { dungeon: 'lorien', kind: 'goblinThrower' }); }); await page.waitForTimeout(700);
  const win = await page.evaluate(() => ({ cards: [...document.querySelectorAll('.bcard')].map(e => e.innerText.replace(/\s+/g, ' ')), det: document.querySelector('.bdet').innerText, boss: MON[DUNGEONS.lorien.boss.kind].name, tip: BEAST_GUIDE.goblinThrower.c, w: document.querySelector('.beastw').getBoundingClientRect().height }));
  ok(win.cards.length >= 3 && win.cards.some(t => t.includes('？？？')) && !win.cards.some(t => t.includes(win.boss)), '没见过的只有剪影和问号，不剧透名字', win); ok(win.det.includes('再打倒 3 只就知道了') && !win.det.includes(win.tip), '怎么打：没解锁时说还差几只', win.det);
  await page.click('.bcard[data-k="goblin"]'); await page.waitForTimeout(300); const g = await page.evaluate(() => document.querySelector('.bdet').innerText); ok(g.includes('怎么打') && g.includes('血量') && g.includes('出招'), '打够 80 只：怎么打、属性、叫声都看得到', g);
  const moving = await page.evaluate(async () => { const cv = document.querySelector('.bstage canvas'), snap = () => { const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let h = 0, n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) { n++; h = (h * 31 + d[i - 1] + i) | 0; } return [h, n]; }; const S = new Set(); let n = 0; for (let i = 0; i < 12; i++) { const [a, b] = snap(); S.add(a); n = b; await new Promise(r => setTimeout(r, 250)); } return { S: S.size, n }; }); ok(moving.S > 3 && moving.n > 3000, `大图在动（3 秒里 ${moving.S} 种画面）`, moving);
  await page.screenshot({ path: out + '/win.png' });
  await page.fill('.beastw .btop input', '投掷'); await page.waitForTimeout(300); const q = await page.evaluate(() => ({ c: [...document.querySelectorAll('.bcard')].map(e => e.dataset.k), focus: document.activeElement === document.querySelector('.beastw .btop input') })); ok(q.c.length === 1 && q.c[0] === 'goblinThrower' && q.focus, '搜索：只搜得到见过的，光标还在框里', q);
  await page.fill('.beastw .btop input', ''); await page.evaluate(() => { menus.close('beast'); menus.show('dungeon', { dungeon: 'lorien' }); }); await page.waitForTimeout(300);
  ok(await page.evaluate(() => document.querySelectorAll('.bhere .bth').length === beastIndex().dg.lorien.length), '进地下城窗口：列出这里的怪'); await page.click('.bhere .bth[data-k="goblin"]'); await page.waitForTimeout(400); ok(await page.evaluate(() => menus.isOpen('beast') && BEASTW.kind === 'goblin'), '点一只，翻到它那一页');
  await page.focus('.beastw .btop input'); await page.keyboard.press('Escape'); ok(await page.evaluate(() => !menus.isOpen('beast')), '光标在搜索框里，按 Esc 也关得掉'); ok(await page.evaluate(() => { menus.close('beast'); menus.close('dungeon'); menus.show('system'); return !!document.querySelector('.sysmenu [data-beast]'); }), '系统菜单里有入口');
  const save1 = await page.evaluate(() => { save.write(); return JSON.parse(JSON.stringify(save.acct.beast)).k.goblin; }); ok(save1 === 99, '跟着账号存');
}

if (parts.includes('rules')) {
  console.log('== 说明怎么写，怪就怎么打');
  await page.goto(URL_BASE + '?test&mute&mon=msLab', { waitUntil: 'commit' }); await page.waitForFunction(() => window.__READY && game.player, null, { timeout: 60000 });
  await page.evaluate(async () => {
    await loadBundles(monBundles(['msLab'])); game.paused = true; Math.random = mulberry(20261217); window.keepOn = true; const keep = () => { if (window.keepOn) { const q = game.player; q.hp = q.hpMax; q.dead = false; } };
    window.SIM = (sec, each) => { for (let i = 0, n = Math.round(sec * 60); i < n; i++) { if (each) each(i); step(1 / 60); keep(); } };
    window.LAB = { clear() { for (let k = ents.length - 1; k >= 0; k--) if (ents[k].team === 'e') ents.splice(k, 1); groundFx.length = projs.length = game.timers.length = MS_POOLS.length = MS_TICKS.length = 0; const p = game.player; if (p.act) p.endAct(); p.status = {}; p.invul = 0; p.x = 300; p.y = 100; p.z = p.vx = p.vy = p.vz = 0; p.setState('idle'); },
      spawn(kind, x = 520, o = {}) { const m = spawnMonster(kind, x, 100, { lvl: 20, ...o }); m.invul = 0; m.z = m.vz = 0; m.setState('idle'); const c = m.control; m.control = (e, dt) => { e.aiCd = 99; if (c) c(e, dt); }; return m; } };
  });
  const mark = await page.evaluate(() => {
    const run = (r, delay, react) => { LAB.clear(); const m = LAB.spawn('msLab', 900), p = game.player; window.keepOn = false; p.hp = p.hpMax; monForceSkill(m, { use: 'mark', delay, r, dmg: 1 }); let t = 0; SIM(3, () => { const g = groundFx.find(g => g.fire && g.r === r); if (!g) return; if (g.track) { p.x += 1; return; } t += 1 / 60; if (react !== null && t > react) p.x += p.runSpeed / 60; }); window.keepOn = true; return Math.round(p.hpMax - p.hp); };
    const S = [[56, 0.9], [70, 1], [90, 1], [110, 1.5], [150, 1.6]]; return { flee: S.map(([r, d]) => run(r, d, 0.25)), stay: S.map(([r, d]) => run(r, d, null)) };
  }); ok(mark.flee.every(d => d === 0) && mark.stay.every(d => d > 0), '头顶标记：圈停住后过 0.25 秒才反应过来，跑也跑得出去；站着不动照样挨', mark);
  const boom = await page.evaluate(() => { const run = (kind, early) => { LAB.clear(); const m = LAB.spawn(kind, 340), p = game.player; window.keepOn = false; p.hp = p.hpMax; monForceSkill(m, { use: 'explode', r: 110, windup: 1, dmg: 1 }); SIM(0.4); if (early) { m.hp = 0; killEnt(m, p, {}); } SIM(1.4); window.keepOn = true; return Math.round(p.hpMax - p.hp); }; return { late: run('goblin', false), early: run('goblin', true), dying: run('goblinBomber', true) }; }); ok(boom.late > 0 && boom.early === 0 && boom.dying > 0, '自爆：抢先打死就不炸；死后才炸的那种照炸', boom);
  const bind = await page.evaluate(() => {
    LAB.clear(); const m = LAB.spawn('msLab', 700), p = game.player; monForceSkill(m, { use: 'plant', n: 1, at: 'target', root: true, fuse: 8, hits: 2 }); SIM(1); const o = ents.find(e => e.kind === 'msPlant' && !e.dead), tied = hasStatus(p, 'bind') && !hasStatus(p, 'root'), x0 = p.x;
    input.virt.right = 1; SIM(0.6); const still = Math.abs(p.x - x0) < 3 && p.st !== 'hit'; input.virt.right = 0; SIM(0.1); if (!o) return { tied, o: false };
    let n = 0; for (; n < 12 && !o.dead; n++) { p.face = Math.sign(o.x - p.x) || 1; input.buf.push({ a: 'attack', t: input.t }); SIM(0.4); }
    SIM(0.3); const free = !hasStatus(p, 'bind'); addStatus(p, 'bind', 2, { src: m, force: true }); const xb = p.x; input.down.add(KEYMAP.down[0]); input.buf.push({ a: 'jump', t: input.t }); SIM(0.5); input.down.clear(); p.doAct({ name: 'slide', clip: 'idle', dur: 0.4, move: [[0, 0.4, 500]] }); p.vx = 500; SIM(0.5); const held = Math.abs(p.x - xb) < 3; delete p.status.bind; SIM(0.3); const x1 = p.x; input.virt.right = 1; SIM(0.6); input.virt.right = 0; return { tied, o: true, still, n, dead: o.dead, free, held, move: Math.round(p.x - x1) };
  }); ok(bind.tied && bind.still && bind.held && bind.dead && bind.free && bind.move > 40, `绊住：走不动、后跳和冲刺也带不走，但普攻打得到，${bind.n} 下打碎就能走`, bind);
  const chain = await page.evaluate(() => { LAB.clear(); const p = game.player, m = LAB.spawn('msLab', 700); let n = 0; SIM(12, () => { addStatus(p, 'bind', 1, { src: m }); if (hasStatus(p, 'bind')) n++; }); return n / 720; }); ok(chain < 0.35, `一群怪轮流缠：最多 ${Math.round(chain * 100)}% 的时间走不动`, chain);
  const refl = await page.evaluate(() => { const hit = (R, type) => { LAB.clear(); const m = LAB.spawn('msLab', 400), p = game.player; window.keepOn = false; p.hp = p.hpMax; msReflectHit(m, p, 900, { type }, { type: R, k: 0.3 }); window.keepOn = true; return p.hp < p.hpMax; }; return [hit('magic', 'mag'), hit('magic', 'phys'), hit('phys', 'phys'), hit('phys', 'mag')]; }); ok(refl.join() === 'true,false,true,false', '反弹魔法的认得出魔法伤害，反弹物理的不管魔法', refl);
  const ring = await page.evaluate(() => { const run = d => { LAB.clear(); const m = LAB.spawn('msLab', 900), p = game.player; msPoolAt(m, 500, 100, { ...MON_SKILLS.pool.defaults, zone: 'fire', r: 160, r0: 80, linger: 3 }); p.x = 500 + d; p.y = 100; window.keepOn = false; p.hp = p.hpMax; SIM(1.2); window.keepOn = true; return Math.round(p.hpMax - p.hp); }; return { mid: run(0), edge: run(120), out: run(220) }; }); ok(ring.mid === 0 && ring.edge > 0 && ring.out === 0, '留着内圈的火：站中间没事，站火上掉血', ring);
  const gran = await page.evaluate(() => { LAB.clear(); const m = spawnMonster('pwGranet', 520, 100, { lvl: 20 }), A = m.def_.attacks.find(a => a.ms === 'explode'); const can = () => !A.cond || A.cond(m); const full = can(); m.hp = m.hpMax * 0.3; return { full, low: can() }; }); ok(!gran.full && gran.low, '自爆格莱尼：血多的时候不自爆', gran);
  const brk = await page.evaluate(() => { const run = stun => { LAB.clear(); const m = LAB.spawn('msLab', 420), s0 = MS_STATS.cast.aoe || 0; monForceSkill(m, { use: 'guard', dur: 2 }); SIM(0.3); if (stun) addStatus(m, 'stun', 1.5, { src: game.player, force: true }); m.msCounterNow = true; SIM(0.5); return { c: (MS_STATS.cast.aoe || 0) - s0, stun: hasStatus(m, 'stun') }; }; return { plain: run(false), stun: run(true) }; }); ok(brk.plain.c > 0 && brk.stun.stun && brk.stun.c === 0, '格挡：平常打它会反击，被打晕了就不反击', brk);
  const cov = await page.evaluate(() => { LAB.clear(); const m = LAB.spawn('msLab', 900, { boss: true }); msMechStart(m, { use: 'arena', kind: 'cover', n: 2 }); SIM(0.3); const L = () => ents.filter(e => e.kind === 'msCover' && !e.dead && !e.remove).length, a = L(), o = ents.find(e => e.kind === 'msCover'); o.hp = 0; killEnt(o, game.player, {}); SIM(2); const b = L(); SIM(8); return { a, b, c: L() }; }); ok(cov.a === 2 && cov.b === 1 && cov.c === 2, '掩体打碎了，9 秒后补一块', cov);
  const ozma = await page.evaluate(() => { const k = Object.keys(MON).find(k => JSON.stringify(MON[k]).includes('王座终焉读条')); if (!k) return { k }; const P = MON[k].msPhases.find(x => JSON.stringify(x).includes('王座终焉读条')), M = (P.enter.mechs || []).find(x => x.use === 'stagger'); LAB.clear(); const m = LAB.spawn('msLab', 420, { boss: true }), p = game.player; window.keepOn = false; p.hp = p.hpMax; msMechStart(m, { ...M, windup: 0.6 }); SIM(2.6); window.keepOn = true; return { k, d: Math.round(p.hpMax - p.hp) }; }); ok(ozma.k && ozma.d > 0, '奥兹玛的终焉读条：没打断会挨一下大的', ozma);
}
const errs = logs.filter(l => /error|错误|出错/i.test(l) && !/favicon|ERR_/.test(l)); ok(!errs.length, '没有报错', errs.slice(0, 3));
await browser.close(); console.log(bad ? `${bad} 项失败` : '全部通过'); process.exit(bad ? 1 : 0);
