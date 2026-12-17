// 技能 / 决斗界面（docs/SKILL_UI.md）：冷却转好的提示、缺蓝按实际消耗、连击伤害%和对手连击、保护条文字、决斗底栏布局、破招提示、技能标签来自实测、提示框数值和实际一致
import { launch, URL_BASE } from './lib.mjs';
const { browser, page, logs } = await launch({ width: 1280, height: 720 });
let pass = 0, fail = 0; const ok = (c, n, d = '') => { c ? pass++ : fail++; console.log((c ? '✓ ' : '✗ ') + n, d === '' ? '' : JSON.stringify(d).slice(0, 400)); };
const open = async q => { await page.goto(URL_BASE + q); await page.waitForFunction(() => window.__READY, null, { timeout: 60000 }); await page.evaluate(() => { game.paused = true; window.S = n => { for (let i = 0; i < n; i++) step(1 / 60); }; }); };
try {
  // ---- 决斗 ----
  await open('?duel=sword&vs=fighter&job=berserker&mute');
  const d = await page.evaluate(() => {
    const o = {}, p = game.player, b = duel.b; b.control = null; S(330);
    // 字的基线
    numList.length = 0; addNumber(888, p.x, p.y, 0, { crit: true }); wctx.textBaseline = 'alphabetic'; drawNumbers(wctx); o.base = wctx.textBaseline;
    // 布局：每一格画在哪、点在哪一致；消耗品栏点不到；技能格在两个球之间
    o.slot = Array.from({ length: SKILL_SLOTS }, (_, i) => { const R = hudSkillRect(i); return hudSkillSlotAt(R.x + R.s / 2, R.y + R.s / 2); });
    o.quick = hudQuickSlotAt(HUD.quick.x + 10, HUD.quick.y + 10);
    const R0 = hudSkillRect(0), R1 = hudSkillRect(12), R2 = hudSkillRect(13); o.fit = R0.x > HUD_DUEL.hp.x + HUD_DUEL.hp.r + 9 && R1.x + R1.s < HUD_DUEL.mp.x - HUD_DUEL.mp.r - 9 && R2.y + R2.s <= 1080;
    // 冷却转好
    let ding = 0; const r0 = sfx.ready; sfx.ready = () => { ding++; }; const A = game.skillBar.filter(x => x && !SKILLS[x].awaken), x = A.find(k => skillCdMax(p, SKILLS[k]) >= 9), y = A.find(k => k !== x);
    p.cool[x] = 9; p.cool[y] = 3; ui.draw(); p.cool[x] = p.cool[y] = 0.05; ui.draw(); S(6); ui.draw(); o.rdy = [ui.rdy[x] !== undefined, ui.rdy[y] !== undefined, ding]; sfx.ready = r0;
    // 我的连击 / 对手的连击
    S(150); p.x = 420; b.x = 480; p.face = 1; b.face = -1; const h0 = b.hp, q0 = p.hp;
    for (let i = 0; i < 5; i++) applyHit(p, b, { dmg: 1, stun: 0.5 }); ui.draw(); o.mine = [game.combo, ui.combo.shown, Math.abs(ui.combo.dmg - (h0 - b.hp)) < 2, ui.combo.hp === b.hpMax];
    for (let i = 0; i < 4; i++) applyHit(b, p, { dmg: 1, stun: 0.5 }); ui.draw(); o.foe = [game.foeCombo, ui.foe.shown, Math.abs(ui.foe.dmg - (q0 - p.hp)) < 2]; S(110); o.foeEnd = [game.foeCombo, game.foeComboDmg];
    // 保护条
    const H = p.hpMax, G = c => { Object.assign(p.cmb, { standDmg: 0, airDmg: 0, downDmg: 0, secDmg: 0 }, c); const g = duelGuardInfo(p); return g && [g[0], Math.round(g[1] * 100), Math.round(g[2] * 100)]; };
    o.guard = [G({}), G({ standDmg: H * 0.1 }), G({ standDmg: H * 0.1, airDmg: H * 0.14 }), G({ airDmg: H * 0.24 }), G({ airDmg: H * 0.24, downDmg: H * 0.06 }), G({ airDmg: H * 0.24, downDmg: H * 0.06, secDmg: H * 0.05 })]; G({});
    // 破招：一个人身上只留一条，画在数字上面，数字从它上面开始
    resetCmb(b); S(150); fxList.length = 0; numList.length = 0; b.invul = 0; b.setState('idle'); b.doAct({ name: 'x', dur: 1, counterEnd: 1 }); const top0 = numTop(b); applyHit(p, b, { dmg: 1, stun: 0.5 });
    const L = fxList.filter(f => f.over); o.ctr = [L.length, L[0] && L[0].txt, numList.length && numList[numList.length - 1].top > top0 + 15];
    for (let i = 0; i < 6; i++) applyHit(p, b, { dmg: 0.2, stun: 0.5 }); o.one = fxList.filter(f => f.over && f.t < f.dur).length;
    duel.drawOverlay(wctx); ui.draw(); o.face = !!(p._dface && p._dface.cv) && !!(b._dface && b._dface.cv); o.err = frameErrs.length;
    return o;
  });
  ok(d.base === 'alphabetic', '暴击数字画完把基线还原（计时 / 名字不再往下掉）', d.base);
  ok(d.slot.every((v, i) => v === i) && d.quick === -1 && d.fit, '决斗底栏：技能格居中放大，画在哪点在哪；没有消耗品栏', d);
  ok(d.rdy[0] && d.rdy[1] && d.rdy[2] === 1, '冷却转好：两个都闪，只有 8 秒以上的响一声', d.rdy);
  ok(d.mine[0] === 5 && d.mine[1] === 5 && d.mine[2] && d.mine[3], '连击：段数和这一套打掉的血都对', d.mine);
  ok(d.foe[0] === 4 && d.foe[1] === 4 && d.foe[2] && d.foeEnd[0] === 0 && d.foeEnd[1] === 0, '对手连我：左边也记段数和伤害，断了清零', [d.foe, d.foeEnd]);
  ok(JSON.stringify(d.guard) === JSON.stringify([null, ['平推保护', 10, 25], ['浮空保护', 14, 20], ['浮空保护 二段', 24, 30], ['倒地保护', 6, 15], ['二次浮空保护', 5, 15]]), '保护条：只显示正在涨的那一条，名字 / 百分比 / 上限对', d.guard);
  ok(d.ctr[0] === 1 && d.ctr[1] === 'COUNTER' && d.ctr[2] && d.one === 1, '破招：COUNTER 画在数字上面、只留一条，数字往上让开', [d.ctr, d.one]);
  ok(d.face && d.err === 0, '双方头像画出来了，没有逐帧报错', [d.face, d.err]);
  // ---- 缺蓝按实际消耗 ----
  await open('?test&cls=gun&mobs=0&mute&fresh');
  const m = await page.evaluate(() => {
    const p = game.player, r = []; game.lvl = 60; game.job = 'launcher'; try { onJobChange(p, 'launcher'); } catch (e) { /* */ } game.skillLv.gl_hwmaster = 4; recalcStats(p);
    for (const id of ['g_gatling', 'gl_cannon', 'gl_laser', 'g_launch'].filter(i => SKILLS[i])) { game.skillLv[id] = 1; p.cool = {}; p.act = null; p.setState('idle'); p.mp = 500; const c = skillMpOf(p, id); if (castSkill(p, id)) r.push([id, SKILLS[id].mp, c, Math.round(500 - p.mp)]); S(2); p.interrupt(); S(2); }
    return r; });
  ok(m.length >= 2 && m.every(x => x[2] === x[3]) && m.some(x => x[2] < x[1]), '缺蓝 / 说明用的 MP = 真正扣掉的（枪炮师减耗也算）', m);
  // ---- 换招的格子 / 决斗连击只算对手（第 2 轮审查发现的问题）----
  await open('?duel=fighter&vs=mage&job=nenmaster&vjob=summoner&mute');
  const x = await page.evaluate(() => {
    const o = {}, p = game.player, b = duel.b; b.control = null; S(330); const id = game.skillBar.find(i => i && skillNow(p, i) !== i) || ['f_clone', 'f_nenshot'].find(i => skillNow(p, i) !== i), on = id && skillNow(p, id);
    o.id = [id, on]; if (id) { game.skillBar[0] = id; p.cool = {}; ui.draw(); p.cool[on] = 5; ui.draw(); o.top = ui.cdTop[on]; const T = []; const u0 = uiText; uiText = (s, ...a) => { T.push(String(s)); return u0(s, ...a); }; uctx.save(); ui.skillCell(uctx, p, 0, id, 900, 900, 52); uctx.restore(); uiText = u0; o.txt = T; p.cool[on] = 1e6; const T2 = []; uiText = (s, ...a) => { T2.push(String(s)); return u0(s, ...a); }; ui.skillCell(uctx, p, 0, id, 900, 900, 52); uiText = u0; o.big = T2; p.cool = {}; }
    S(120); const s = { summon: true, owner: b, team: 'e' }; game.combo = 0; game.comboDmg = 0; game.onPlayerHit(s, 100); o.sum = [game.combo, game.comboDmg];
    p.x = 420; b.x = 480; applyHit(p, b, { dmg: 1, stun: 0.5 }); const d0 = game.comboDmg, h0 = b.hp; addStatus(b, 'bleed', 3, { dps: 500, src: p }); for (let i = 0; i < 40; i++) updateStatus(b, 1 / 60); o.dot = [game.combo, Math.round(game.comboDmg - d0), Math.round(h0 - b.hp)];
    ui.combo.shown = 9; duel.resetRound(); o.reset = ui.combo.shown; return o; });
  ok(x.id[1] && x.id[0] !== x.id[1] && x.top === 5 && x.txt.includes('5'), '会换招的格子（气功师分身 / 念气波）显示真正放的那一招的冷却', [x.id, x.top, x.txt]);
  ok(!x.big.some(t => /\d{3,}/.test(t)), '占位用的超大冷却不写在格子里', x.big);
  ok(x.sum[0] === 0 && x.sum[1] === 0, '决斗里打召唤物不算连击', x.sum);
  ok(x.dot[0] === 1 && x.dot[1] > 0 && x.dot[1] === x.dot[2], '出血扣的血算进连击伤害，段数不变', x.dot);
  ok(x.reset === 0, '新一局开始时清掉上一局的连击显示', x.reset);
  // ---- 技能窗 ----
  await open('?test&cls=sword&mobs=0&mute&fresh');
  const w = await page.evaluate(() => {
    const o = {}; game.lvl = 60; game.job = 'berserker'; game.skillLv.rampage = 1; const t = id => skillTags(id).map(x => x[0]);
    o.tags = { rip: t('rip'), slam: t('slam'), upslash: t('upslash'), outrage: t('outrage'), step: t('gb_step'), pas: t('bz_vigor') };
    o.ramp = skillTipHtml('rampage'); o.awk = skCdText(SKILLS.awaken); o.tm = skillTiming('iai');
    const no = [], icon = []; for (const cls of openClasses()) for (const job of openJobs(cls)) { const g = skillPages(cls, job); for (const id of [...g.base, ...g.job]) { const S = SKILLS[id]; if (!S.passive && (S.act || S.instant) && !SKILL_FACTS[id]) no.push(id); if (!IMG['icon/' + id] && !IMG['icon/' + S.icon]) icon.push(id); } }
    o.no = [...new Set(no)]; o.icon = [...new Set(icon)]; menus.skTab = 'job'; menus.skSel = 'outrage'; menus.open('skills'); o.dom = [!!document.querySelector('.skdetail .sktg'), !!document.querySelector('.skdetail .sktm')]; return o; });
  ok(w.tags.rip.includes('抓取') && w.tags.slam.includes('霸体') && w.tags.upslash.includes('浮空') && w.tags.outrage.includes('霸体') && w.tags.outrage.includes('出血') && !w.tags.pas.length, '标签和实际一致：裂波斩抓取、崩山击霸体、怒气爆发霸体 + 出血……', w.tags);
  ok(w.tags.step.every(x => x !== '霸体'), '官方写明决斗里没有霸体的招单独标出来', w.tags.step);
  ok(/决斗 40 秒/.test(w.ramp) && /决斗一局一次/.test(w.awk), '提示框写出决斗里的冷却（暴走 40 秒、觉醒一局一次）', w.awk);
  ok(w.tm && w.tm.first < w.tm.can && w.tm.can < w.tm.end && w.dom[0] && w.dom[1], '动作时间条：出手 < 能接 < 收招，技能窗里画出来了', [w.tm, w.dom]);
  ok(w.no.length <= 20, '主动技能基本都有实测数据（放不出来的特殊技能除外）', w.no);
  ok(w.icon.length === 0, '每个技能都有图标，没有只显示一个字的', w.icon);
  ok(!logs.some(l => l.type === 'pageerror'), '页面没有报错', logs.filter(l => l.type === 'pageerror').slice(0, 2));
} finally { await browser.close(); }
console.log(`\n${pass}/${pass + fail} 通过`); process.exit(fail ? 1 : 0);
