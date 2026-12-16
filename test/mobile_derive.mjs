// 手机上的「派生键」：键盘上出招中途按 Z / 空格接的动作（流心·升 / 狂、枪刃俯冲斩 / 起身斩、移动射击调头、恶魔残影、推进器急降……），触屏上能接的那一刻才冒出按钮，点了真的放出来
// 用法：node test/mobile_derive.mjs [shots]（约 30 秒；iPhone 13 横屏模拟 + CDP 真实触摸；先 node build.mjs）
import { chromium, devices, URL_BASE, CHROME_EXE, oldHand } from './lib.mjs';
import fs from 'fs';
const out = 'test/shots/mobile_derive', SHOTS = process.argv.includes('shots'); if (SHOTS) fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ headless: true, executablePath: CHROME_EXE, args: ['--autoplay-policy=no-user-gesture-required', '--ignore-gpu-blocklist'] });
let fails = 0; const errs = [];
const check = (ok, name, info) => { console.log(`${ok ? '✓' : '✗'} ${name}${info !== undefined && !ok ? '  ' + JSON.stringify(info) : ''}`); if (!ok) fails++; };
async function open(cls, job) {
  const ctx = await browser.newContext({ ...devices['iPhone 13 landscape'], viewport: { width: 844, height: 390 }, deviceScaleFactor: 1 }), page = await (await ctx.addInitScript(oldHand), ctx).newPage();
  page.on('pageerror', e => errs.push(job + ': ' + e.message));
  const cdp = await ctx.newCDPSession(page), ev = (f, a) => page.evaluate(f, a), wait = ms => page.waitForTimeout(ms);
  await page.goto(`${URL_BASE}?dungeon=lorien&lv=60&cls=${cls}&mute`);
  await page.waitForFunction(() => window.__READY && game.player && game.scene === 'dungeon', null, { timeout: 40000 }); await wait(400);
  await ev(job => {
    for (const e of ents) if (e.team === 'e') { e.x += 3000; e.hitstop = 1e9; }
    Object.assign((save.data.flags ??= {}), { awaken: true, awaken2: true, awaken3: true }); const p = game.player; game.job = job; save.data.job = job;
    for (const id in SKILLS) { const S = SKILLS[id]; if (S.cls === p.cls && (!S.job || S.job === job) && S.lvReq <= game.lvl) game.skillLv[id] = Math.max(game.skillLv[id] || 0, 1); }
    recalcStats(p); p.mpMax = p.mp = 99999; p.cool = {}; p.act = null; p.setState('idle');
  }, job);
  await ev(() => { window.__acts = []; const t0 = touch.tick; touch.tick = function () { t0.apply(this, arguments); const a = game.player.act; if (a) for (const k of [a.name, a.skill]) if (k && !__acts.includes(k)) __acts.push(k); }; });   // 动作可能只有几帧（贴地俯冲），在页面里每帧记
  const touchBtn = async re => {   // 等按钮冒出来，点它的正中间
    for (let k = 0; k < 60; k++) { const r = await ev(re => { const b = touch.zBtns.find(b => !b.classList.contains('hidden') && new RegExp(re).test(b.textContent)); if (!b) return null; const q = b.getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2, b.textContent]; }, re);
      if (r) { if (SHOTS) await page.screenshot({ path: `${out}/${job}_${r[2]}.png` }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: r[0], y: r[1], id: 3 }] }); await wait(50); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); return r[2]; } await wait(16); }
    return null; };
  const until = async (f, a, ms = 1500) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await ev(f, a)) return true; await wait(16); } return false; };
  const cast = id => ev(id => { const p = game.player; p.cool = {}; p.mp = 99999; p.act = null; p.setState('idle'); return castSkill(p, id); }, id);
  const jump = () => ev(() => { const p = game.player; p.cool = {}; p.act = null; p.setState('idle'); touch.tap('jump'); });
  const shown = () => ev(() => touch.zBtns.filter(b => !b.classList.contains('hidden')).map(b => b.textContent));
  return { ctx, page, ev, wait, touchBtn, until, cast, jump, shown };
}
const actIs = id => __acts.includes(id);
{ const G = await open('sword', 'blade');
  await G.wait(200); check(!(await G.shown()).length, '站着不动：没有派生键', await G.shown());
  await G.cast('flow'); check(await G.touchBtn('升') && await G.until(actIs, 'flow_rise'), '流心 → 点「升」= 流心：升');
  await G.wait(900); await G.cast('flow'); check(await G.touchBtn('狂') && await G.until(() => !!game.player.buffs.flow_frenzy), '流心 → 点「狂」= 流心：狂');
  await G.wait(700); await G.ev(() => { game.player.act = null; game.player.setState('idle'); }); await G.wait(200); check(!(await G.shown()).length, '架势结束：按钮收起', await G.shown()); await G.ctx.close(); }
{ const G = await open('gun', 'ranger');
  await G.jump(); check(await G.touchBtn('俯冲斩') && await G.until(actIs, 'g_bl_dive'), '漫游枪手：跳起 → 点「俯冲斩」');
  await G.until(() => game.player.grounded); await G.wait(400); await G.cast('g_moving'); const f0 = await G.ev(() => game.player.face);
  check(await G.touchBtn('调头') && await G.until(f => game.player.face === -f, f0), '移动射击 → 点「调头」');
  await G.ev(() => { const p = game.player; p.cool = {}; p.act = null; p.setState('idle'); p.doAct(p.acts.dash); });
  check(await G.touchBtn('起身斩') && await G.until(actIs, 'g_bl_rush'), '滑铲 → 点「起身斩」');
  // 问“能不能接”不能在角色身上留下记号（否则下一招会被当成后摇取消）
  check(await G.ev(() => { const p = game.player; p._gcancel = null; p._soft = null; touchDerive(p); return p._gcancel === null && p._soft === null; }), '查派生键不改角色状态'); await G.ctx.close(); }
{ const G = await open('priest', 'avenger'); await G.ev(() => { game.player._paE = 200; });
  await G.cast('pa_thorn'); check(await G.touchBtn('残影') && await G.until(() => (game.player._paDevilT || 0) > 0), '复仇者：出招中点「残影」放恶魔残影');
  // 推着摇杆、正好打中人顿帧的时候点，也要放得出来，而且不能放成“方向 + Z”的别的招；松开以后方向接着推
  await G.wait(700); await G.ev(() => { game.player._paDevilT = 0; game.player._paE = 200; __acts.length = 0; touch.stick = { id: 99, x0: 0, y0: 0, dx: 1, dy: 0, raw: 0.8, far: 1, t0: 0 }; }); await G.wait(80);
  await G.cast('pa_thorn'); await G.wait(140); await G.ev(() => { game.player.hitstop = 0.12; });
  const got = await G.touchBtn('残影') && await G.until(() => (game.player._paDevilT || 0) > 0); check(got && await G.ev(() => __acts.filter(a => SKILLS[a]).join() === 'pa_thorn'), '推着摇杆 + 顿帧：残影照样出，没放成别的招', await G.ev(() => __acts));
  await G.wait(150); check(await G.ev(() => !!touch.dirs.right && input.virt.right === 1 && input.runDir === 0), '放完以后摇杆方向还在，没有变成跑'); await G.ev(() => touch.releaseAll()); await G.ctx.close(); }
{ const G = await open('gun', 'spitfire');
  await G.jump(); check(await G.touchBtn('急降') && await G.until(actIs, 'sfDive'), '弹药专家：空中点「急降」'); await G.ctx.close(); }
check(!errs.length, '没有页面报错', errs.slice(0, 4));
console.log(fails ? `✗ ${fails} 项没过` : '✓ 全过'); await browser.close(); process.exit(fails ? 1 : 0);
