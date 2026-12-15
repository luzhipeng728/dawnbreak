// 连招练习（docs/COMBO_LAB.md）：每一套示范都能打完、手动按键能连上、断了说得出早 / 晚 / 打空 / 按错、进度落盘、回城恢复技能栏
import { launch, URL_BASE } from './lib.mjs';
const { browser, page, logs } = await launch({ width: 1280, height: 720 });
let pass = 0, fail = 0; const ok = (c, n, d = '') => { c ? pass++ : fail++; console.log((c ? '✓ ' : '✗ ') + n, d === '' ? '' : JSON.stringify(d).slice(0, 700)); };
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
    await loadBundles(openClasses().map(c => 'spr:' + c)); game.paused = true; const keep = { ...lab.kit }, out = [];
    for (const C of COMBO_LAB) { lab.kit = { ...duelKit(C.cls, C.job), cls: C.cls, job: C.job, name: 'T', bar: Array(SKILL_SLOTS).fill(null), wt: null, look: null }; lab.equip = null; lab.bar0 = lab.kit.bar; lab.L = [C]; lab.open(C);
      let best = null; for (let k = 0; k < 3 && !best; k++) { lab.demo(false); let f = 0; for (; f < 60 * 16 && lab.ph !== 'win' && lab.ph !== 'fail'; f++) step(1 / 60); if (lab.ph === 'win') best = lab.msg; else out.push([C.id, k, lab.ph, lab.why, lab.msg, lab.R.map(r => r.s + (r.hit !== null ? '+' : r.start !== null ? '?' : '-')).join(' ')]); lab.stopDemo(); }
      out.push([C.id, best ? 'ok' : 'NO']); }
    lab.kit = keep; return out; });
  const no = all.filter(r => r[1] === 'NO'), miss = all.filter(r => typeof r[1] === 'number'); ok(!no.length, `${all.filter(r => r[1] === 'ok').length} 套示范都能打完（每套最多试 3 次，重试 ${miss.length} 次）`, no.length ? miss.filter(m => no.some(x => x[0] === m[0] && m[1] === 0)) : miss);
  // ---- 手动：用脚本按键扮演玩家 ----
  const hand = await page.evaluate(() => {
    const C = COMBO_LAB.find(c => c.id === 'berserker:十字垫刀抓头'), o = {}; lab.kit = { ...duelKit('sword', 'berserker'), cls: 'sword', job: 'berserker', name: 'T', wt: null, look: null }; lab.equip = null; lab.bar0 = Array(SKILL_SLOTS).fill('moon'); lab.L = [C]; lab.open(C);
    o.bar = C.steps.filter(s => SKILLS[s]).every(s => game.skillBar.includes(s));
    const S = n => { for (let i = 0; i < n; i++) { step(1 / 60); for (const k in input.virt) delete input.virt[k]; } }, P = s => { input.virt[lab.btn(s)] = 2; S(1); };
    const until = (f, n = 200) => { for (let i = 0; i < n && !f(); i++) S(1); };
    const play = (late = 2, upto = 9, mod) => { lab.reset(); S(2); C.steps.forEach((s, i) => { if (i > upto || lab.ph === 'fail') return; if (i) until(() => lab.R[i - 1].hit !== null || lab.ph === 'fail'); S(late); const n0 = mod && mod[i]; for (let k = 0; k < 12 && lab.R[i].start === null && lab.ph !== 'fail'; k++) { P(n0 || s); S(5); } }); until(() => lab.ph === 'fail' || lab.ph === 'win', 400); return [lab.ph, lab.why, lab.msg]; };
    o.win = play(); o.n = save.data.lab[C.id]; { const C2 = COMBO_LAB.find(c => c.id === 'sword:两刀挑起'); lab.L = [C2]; lab.open(C2); S(2); P('X'); until(() => lab.R[0].hit !== null); until(() => duel.b.st === 'idle'); S(4); P('X'); until(() => lab.ph === 'fail', 120); o.late = [lab.ph, lab.why, lab.msg]; lab.L = [C]; lab.open(C); } o.none = play(2, 1); o.wrong = play(2, 2, { 2: 'moon' });
    lab.reset(); S(2); P('upslash'); until(() => lab.R[0].hit !== null); lab.press[lab.btn('cross')] = lab.f; until(() => lab.ph === 'fail', 300); o.early = [lab.ph, lab.why, lab.msg];
    lab.reset(); duel.a.x -= 220; S(1); P('upslash'); until(() => lab.ph === 'fail', 300); o.miss = [lab.ph, lab.why, lab.msg]; const d = JSON.parse(localStorage.getItem(save.key)); o.disk = d.chars[d.cur].lab; o.ach = save.data.ach.c.lab; S(150); o.re = lab.ph;
    return o; });
  ok(hand.bar, '技能栏没有空格时，要用的技能也换得上去'); ok(hand.win[0] === 'win' && hand.n >= 1, '按对了：判定连上', hand.win);
  ok(hand.late[1] === 'late' && /晚了 0\.\d+ 秒/.test(hand.late[2]), '它已经能动了才打到：说得出晚了多少', hand.late); ok(hand.none[1] === 'none', '下一步没按：提示要按哪个键', hand.none);
  ok(hand.wrong[1] === 'wrong', '按成别的招：说得出按成了什么', hand.wrong); ok(hand.early[1] === 'early', '按早了被吃掉：说得出早了', hand.early); ok(hand.miss[1] === 'miss' && /远/.test(hand.miss[2]), '够不着：说得出离得太远', hand.miss);
  ok(hand.disk && Object.keys(hand.disk).length === 1 && hand.ach === 1 && hand.re === 'ready', '连上的次数当场落盘、成就计数，断了自动回到起手', [hand.disk, hand.ach, hand.re]);
  // ---- 慢放 / 回城 ----
  ok(await page.evaluate(() => { lab.demo(true); const a = game.speedMul; lab.stopDemo(); return a < 0.6 && game.speedMul === 1 && duel.a.pad === input; }), '慢放只影响示范，停下来马上恢复');
  await page.evaluate(() => { game.paused = false; lab.back(); }); await W(() => game.scene === 'town' && save.live); await page.waitForTimeout(400);
  const b = await page.evaluate(() => ({ bar: JSON.stringify(game.skillBar), st: lab.state, el: !!document.querySelector('.lab'), pvp: game.pvp, sp: game.speedMul })); ok(b.bar === bar0 && b.st === 'none' && !b.el && !b.pvp && b.sp === 1, '回城：技能栏恢复原样，练习界面收掉', b);
} catch (e) { ok(false, '流程中断', String(e && e.stack || e).slice(0, 500)); }
const errs = logs.filter(l => l.type === 'pageerror'); ok(!errs.length, '没有页面报错', errs.slice(0, 3));
await browser.close(); console.log(`\n${pass} 通过，${fail} 失败`); process.exit(fail ? 1 : 0);
