// 连招练习（docs/COMBO_LAB.md）：每一套示范都能打完、手动按键能连上、断了说得出早 / 晚 / 打空 / 按错、格子亮起来按一次就接得上、重来清干净、手机上按钮点得到、进度落盘、回城恢复技能栏
import { launch, URL_BASE, oldHand } from './lib.mjs';
const { browser, page, logs } = await launch({ width: 1280, height: 720 });
let pass = 0, fail = 0, errs2 = []; const ok = (c, n, d = '') => { c ? pass++ : fail++; console.log((c ? '✓ ' : '✗ ') + n, d === '' ? '' : JSON.stringify(d).slice(0, 700)); };
const W = (f, a, t = 30000) => page.waitForFunction(f, a ?? null, { timeout: t });
try {
  await page.goto(URL_BASE + '?town&cls=sword&mute'); await W(() => window.__READY && game.scene === 'town', null, 90000); await page.waitForTimeout(600);
  const bar0 = await page.evaluate(() => JSON.stringify(game.skillBar));
  await page.evaluate(() => menus.open('duel')); await page.waitForTimeout(150);
  await page.evaluate(() => [...document.querySelectorAll('.duelwin .itab')].find(t => t.textContent === '连招练习').click()); await page.waitForTimeout(150);
  const w = await page.evaluate(() => ({ n: document.querySelectorAll('.lbrow').length, tower: tower.box.hidden, want: lab.list('sword', game.job).length })); ok(w.n === w.want && w.n >= 2 && w.tower, '窗口：列出本职业的连招，闯塔页收起', w);
  await page.click('.lbrow'); await W(() => lab.state === 'on'); ok(await page.evaluate(() => !duel.b.brain && duel.guardT === 0 && lab.chips.length === lab.C.steps.length && !save.live), '点一套就进场：木桩不动、没有倒计时、存档停写');
  // ---- 全部示范 ----
  const all = await page.evaluate(async () => {
    await loadBundles([...openClasses().map(c => 'spr:' + c), 'spr:pmsuit']); game.paused = true; const keep = { ...lab.kit }, out = [];
    for (const C of COMBO_LAB) { lab.kit = { ...duelKit(C.cls, C.job), cls: C.cls, job: C.job, name: 'T', bar: Array(SKILL_SLOTS).fill(null), wt: null, look: null }; lab.equip = null; lab.bar0 = lab.kit.bar; lab.L = [C]; lab.open(C);
      let best = null; for (let k = 0; k < 3 && !best; k++) { lab.demo(false); let f = 0; for (; f < 60 * 16 && lab.ph !== 'win' && lab.ph !== 'fail'; f++) step(1 / 60); if (lab.ph === 'win') best = lab.msg; else out.push([C.id, k, lab.ph, lab.why, lab.msg, lab.R.map(r => r.s + (r.hit !== null ? '+' : r.start !== null ? '?' : '-')).join(' ')]); lab.stopDemo(); }
      out.push([C.id, best ? 'ok' : 'NO']); }
    lab.kit = keep; return out; });
  const no = all.filter(r => r[1] === 'NO'), miss = all.filter(r => typeof r[1] === 'number'); ok(!no.length, `${all.filter(r => r[1] === 'ok').length} 套示范都能打完（每套最多试 3 次，重试 ${miss.length} 次）`, no.length ? miss.filter(m => no.some(x => x[0] === m[0] && m[1] === 0)) : miss);
  // ---- 格子亮起来以后过 0.2 秒按一次，就该接得上（这就是界面教玩家做的） ----
  const set = `window.LT = { open(C, wt = null) { lab.kit = { ...duelKit(C.cls, C.job, null, wt), cls: C.cls, job: C.job, name: 'T', bar: Array(SKILL_SLOTS).fill(null), wt, look: null }; lab.equip = null; lab.bar0 = lab.kit.bar; lab.L = [C]; lab.open(C); input.clearAll(); }, of: id => COMBO_LAB.find(c => c.id === id),
    once(d) { let q = 0, seen = -1; for (let f = 0; f < 1200 && lab.ph !== 'win' && lab.ph !== 'fail'; f++) { const A = duel.a, B = duel.b, i = lab.cur(), s = i >= 0 && lab.R[i].s, dx = B.x - A.x; for (const k in input.virt) delete input.virt[k];
      if (i !== seen) { seen = i; q = 0; } if (lab.ph === 'run' && (dx * A.face < -8 || (Math.abs(dx) > 46 && (!A.act || Math.abs(dx) > 70)))) input.virt[dx > 0 ? 'right' : 'left'] = 1;
      if (i >= 0 && (lab.ph === 'ready' ? f > 15 : lab.now || q > 0) && ++q === d) { if (s === 'run') { input.runDir = Math.sign(dx) || 1; q = d - 1; input.virt[dx > 0 ? 'right' : 'left'] = 1; } else { if (s === 'dX' || s === 'back') input.virt.down = 2; input.virt[lab.btn(s)] = 2; } } step(1 / 60); } for (const k in input.virt) delete input.virt[k]; return lab.ph; } };`;
  await page.evaluate(set);
  const once = await page.evaluate(() => { const keep = { ...lab.kit }, bad = []; let n = 0, w = 0; for (const C of COMBO_LAB) { LT.open(C); for (const d of [10, 12, 14]) { n++; lab.reset(); if (LT.once(d) === 'win') w++; else bad.push(C.id + ' ' + lab.why + ' ' + lab.msg); } } lab.kit = keep; return { n, w, bad }; });
  ok(once.w >= once.n * 0.95, `格子亮起来后 0.17~0.23 秒按一次：${once.w}/${once.n} 套连上`, once.bad);
  // ---- 重来：上一次留下的招（定时的、召唤物、扔出去的弧线）打不到新木桩 ----
  const clean = await page.evaluate(() => { const bad = []; let n = 0; for (const C of COMBO_LAB) { LT.open(C); for (const cut of [40, 75, 120, 180, 260]) { lab.reset(); lab.demo(false); for (let f = 0; f < cut; f++) step(1 / 60); lab.stopDemo(); lab.reset(); n++; for (let f = 0; f < 80; f++) step(1 / 60); const b = duel.b, p = []; if (b.hp < b.hpMax) p.push('掉血'); if (Math.abs(b.x - 560 - C.dist / 2) > 2) p.push('位置'); if (b.st !== (C.start === 'down' ? 'down' : C.start === 'air' ? 'air' : 'idle')) p.push(b.st); if (ents.length !== 2 && C.job !== 'enchantress') p.push('多出 ' + (ents.length - 2)); if (lab.ph !== 'ready') p.push(lab.ph); if (duel.a.st !== 'idle') p.push('我 ' + duel.a.st); if (p.length) bad.push([C.id, cut, p.join()]); } } return { n, bad }; });
  ok(!clean.bad.length, `打到一半重来 ${clean.n} 次：木桩没掉血、没挪位、没有多余的东西`, clean.bad);
  // ---- 手动：用脚本按键扮演玩家 ----
  const hand = await page.evaluate(() => {
    const C = COMBO_LAB.find(c => c.id === 'berserker:十字垫刀抓头'), o = {}; lab.kit = { ...duelKit('sword', 'berserker'), cls: 'sword', job: 'berserker', name: 'T', wt: null, look: null }; lab.equip = null; lab.bar0 = Array(SKILL_SLOTS).fill('moon'); lab.L = [C]; lab.open(C);
    o.bar = C.steps.filter(s => SKILLS[s]).every(s => game.skillBar.includes(s));
    const S = n => { for (let i = 0; i < n; i++) { step(1 / 60); for (const k in input.virt) delete input.virt[k]; } }, P = s => { input.virt[lab.btn(s)] = 2; S(1); };
    const until = (f, n = 200) => { for (let i = 0; i < n && !f(); i++) S(1); };
    const play = (late = 2, upto = 9, mod) => { lab.reset(); S(2); C.steps.forEach((s, i) => { if (i > upto || lab.ph === 'fail') return; if (i) until(() => lab.R[i - 1].hit !== null || lab.ph === 'fail'); S(late); const n0 = mod && mod[i]; for (let k = 0; k < 12 && lab.R[i].start === null && lab.ph !== 'fail'; k++) { P(n0 || s); S(5); } }); until(() => lab.ph === 'fail' || lab.ph === 'win', 400); return [lab.ph, lab.why, lab.msg]; };
    o.win = play(); o.n = save.data.lab[C.id]; { const C2 = COMBO_LAB.find(c => c.id === 'sword:两刀挑起'); lab.L = [C2]; lab.open(C2); S(2); P('X'); until(() => lab.R[0].hit !== null); until(() => duel.b.st === 'idle'); S(4); P('X'); until(() => lab.ph === 'fail', 120); o.late = [lab.ph, lab.why, lab.msg]; lab.L = [C]; lab.open(C); } o.none = play(2, 1); o.wrong = play(2, 2, { 2: 'moon' });
    lab.reset(); S(2); P('upslash'); until(() => lab.R[0].hit !== null); lab.press[lab.btn('cross')] = lab.f; until(() => lab.ph === 'fail', 300); o.early = [lab.ph, lab.why, lab.msg];
    lab.reset(); duel.a.x -= 220; S(1); P('upslash'); until(() => lab.ph === 'fail', 300); o.miss = [lab.ph, lab.why, lab.msg]; const d = JSON.parse(localStorage.getItem(save.key)); o.disk = d.chars[d.cur].lab; o.ach = save.data.ach.c.lab; o.n1 = Object.keys(save.data.lab).length; S(150); o.re = lab.ph;
    // 两刀之间只按了一次：是没接上，不是按早了；搓招搓早了也算早；跳起来没出招；起手按错
    const X2 = LT.of('sword:两刀挑起'); lab.L = [X2]; lab.open(X2); S(2); P('X'); until(() => lab.ph === 'fail', 200); o.oneX = [lab.why, lab.msg];
    lab.L = [C]; lab.open(C); S(2); P('upslash'); until(() => lab.R[0].hit !== null); lab.press.cmd = lab.f; until(() => lab.ph === 'fail', 300); o.cmd = [lab.why, lab.msg];
    { const J = LT.of('sword:银落转上挑'); lab.L = [J]; lab.open(J); S(2); P('jump'); until(() => lab.ph === 'fail', 200); o.jump = [lab.why, lab.msg]; }
    lab.L = [C]; lab.open(C); S(2); P('X'); S(60); o.first = [lab.ph, lab.say, duel.b.hp === duel.b.hpMax, duel.b.st]; P('upslash'); o.first.push(lab.ph, lab.say);
    lab.reset(); S(2); P('upslash'); until(() => lab.R[0].hit !== null); lab.onHit(null, 50); S(1); o.unk = lab.R.map(r => r.hits); // 认不出来源的伤害
    o.job = (() => { const K0 = lab.kit; lab.kit = { ...K0 }; lab.open(X2); const j = game.job; lab.kit = K0; return j; })();
    { LT.open(LT.of('ranger:烧烤三枪再浮空'), 'handcannon'); o.wt = [duel.a.kit.wtype, lab.say]; o.skip = [lab.list('gun', 'paramedic').some(c => c.steps.includes('g_m3')), lab.list('mage', 'battlemage').some(c => c.steps.includes('mg_cat')), lab.list('priest', null).length]; }
    return o; });
  ok(hand.oneX[0] === 'none', '连续两刀只按了一次：说没接上，不说按早了', hand.oneX); ok(hand.cmd[0] === 'early', '搓招搓早了：也说得出按早了', hand.cmd); ok(hand.jump[0] === 'none', '跳起来没出招就落地：判断开', hand.jump);
  ok(hand.first[0] === 'ready' && /第一步是/.test(hand.first[1] || '') && hand.first[2] && hand.first[3] === 'idle' && hand.first[4] === 'run' && !hand.first[5], '起手第一下就按错：说出来，木桩放回原位', hand.first); ok(hand.unk.slice(1).every(n => !n), '认不出来源的伤害：不算接上', hand.unk);
  ok(hand.job === 'berserker', '练通用连招时职业不变', hand.job); ok(hand.wt[0] !== 'handcannon' && /手炮/.test(hand.wt[1]) && !hand.skip[0] && !hand.skip[1], '手炮打不出的连招：练习里换武器并说明；转职没有的技能不列出来', [hand.wt, hand.skip]);
  ok(hand.bar, '技能栏没有空格时，要用的技能也换得上去'); ok(hand.win[0] === 'win' && hand.n >= 1, '按对了：判定连上', hand.win);
  ok(hand.late[1] === 'late' && /晚了 0\.\d+ 秒/.test(hand.late[2]), '它已经能动了才打到：说得出晚了多少', hand.late); ok(hand.none[1] === 'none', '下一步没按：提示要按哪个键', hand.none);
  ok(hand.wrong[1] === 'wrong', '按成别的招：说得出按成了什么', hand.wrong); ok(hand.early[1] === 'early', '按早了被吃掉：说得出早了', hand.early); ok(hand.miss[1] === 'miss' && /远/.test(hand.miss[2]), '够不着：说得出离得太远', hand.miss);
  ok(hand.disk && Object.keys(hand.disk).length === hand.n1 && hand.ach === hand.n1 && hand.re === 'ready', '连上的次数当场落盘、成就计数，断了自动回到起手', [hand.n1, hand.ach, hand.re]);
  // ---- 慢放 / 回城 ----
  ok(await page.evaluate(() => { lab.demo(true); const a = game.speedMul; lab.stopDemo(); return a < 0.6 && game.speedMul === 1 && duel.a.pad === input; }), '慢放只影响示范，停下来马上恢复');
  await page.evaluate(() => { game.paused = false; lab.back(); }); await W(() => game.scene === 'town' && save.live); await page.waitForTimeout(400);
  const b = await page.evaluate(() => ({ bar: JSON.stringify(game.skillBar), st: lab.state, el: !!document.querySelector('.lab'), pvp: game.pvp, sp: game.speedMul })); ok(b.bar === bar0 && b.st === 'none' && !b.el && !b.pvp && b.sp === 1, '回城：技能栏恢复原样，练习界面收掉', b);
  // ---- 手机 ----
  { await page.close(); const cx = await browser.newContext({ viewport: { width: 667, height: 375 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }), P = await (await cx.addInitScript(oldHand), cx).newPage(); P.on('pageerror', e => errs2.push(e.message)); {
    await P.goto(URL_BASE + '?town&cls=sword&mute&touch'); await P.waitForFunction(() => window.__READY && game.scene === 'town', null, { timeout: 90000 }); await P.waitForTimeout(500); await P.evaluate(() => { lab.enter('sword:两刀挑起'); }); await P.waitForFunction(() => lab.state === 'on'); await P.waitForTimeout(400);
    const m = await P.evaluate(() => ({ btn: [...document.querySelectorAll('.lbb .btn')].map(b => { const r = b.getBoundingClientRect(); return [b.textContent, Math.round(r.width), Math.round(r.height), [[3, 3], [r.width - 3, 3], [3, r.height - 3], [r.width - 3, r.height - 3]].every(([x, y]) => { const e = document.elementFromPoint(r.x + x, r.y + y); return e === b || b.contains(e); })]; }), slot: lab.C.steps.filter(s => SKILLS[s]).every(s => game.skillBar.indexOf(s) < 10), hint: [...document.querySelectorAll('.labhint')].map(e => e.dataset.id) }));
    ok(m.btn.length === 6 && m.btn.every(b => b[1] >= 44 && b[2] >= 32 && b[3]), '手机：六个按钮都够大、没有被摇杆区挡住', m.btn); ok(m.slot && m.hint.join() === 'atk', '手机：要用的技能都在一点就放的按钮上，该按哪个哪个亮', [m.slot, m.hint]);
    await P.evaluate(() => { const r = [...document.querySelectorAll('.lbb .btn')][0]; window.__xy = [r.getBoundingClientRect().x + 20, r.getBoundingClientRect().y + 15]; }); const [x, y] = await P.evaluate(() => __xy); await P.touchscreen.tap(x, y); await P.waitForTimeout(200); ok(await P.evaluate(() => lab.demoOn), '手机：点一下「看示范」真的开始');
  } }
} catch (e) { ok(false, '流程中断', String(e && e.stack || e).slice(0, 500)); }
const errs = [...logs.filter(l => l.type === 'pageerror'), ...errs2]; ok(!errs.length, '没有页面报错', errs.slice(0, 3));
await browser.close(); console.log(`\n${pass} 通过，${fail} 失败`); process.exit(fail ? 1 : 0);
