// 手机界面体检：iPhone 13 / iPhone SE 横屏模拟（登录状态），把所有窗口逐个打开，查 出界 / 双层滚动 / 键鼠用语 / 太小的点击目标；再查菜单入口齐不齐、背包能不能用手指滚和操作
// 用法：node test/mobile_ui.mjs [shots] [only=窗口名,窗口名]   （shots：截图存 test/shots/mobile_ui/；先 node build.mjs，读的是 dist/web）
import { startHost } from './svc_host.mjs';
import { chromium, devices, CHROME_EXE, oldHand } from './lib.mjs';
import { uiLogin, uiCreateChar, until } from './net_lib.mjs';
import fs from 'fs';
const out = 'test/shots/mobile_ui'; fs.mkdirSync(out, { recursive: true });
const SHOTS = process.argv.includes('shots'), ONLY = (process.argv.find(a => a.startsWith('only=')) || '').slice(5).split(',').filter(Boolean);
const SIZES = [['iPhone13', 844, 390], ['iPhoneSE', 667, 375]];
const MIN_TAP = 24;   // 可点的东西最短边至少这么多 CSS 像素（苹果建议常用 44、次要 28；密排的格子放宽到 24）
let fails = 0; const ok = (c, m, x) => { console.log(c ? '  ✓' : '  ✗', m, x === undefined || c ? '' : typeof x === 'string' ? x : JSON.stringify(x)); if (!c) fails++; return !!c; };
const H = await startHost({ admins: ['gm'], ws: false });
const browser = await chromium.launch({ headless: true, executablePath: CHROME_EXE, args: ['--autoplay-policy=no-user-gesture-required', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ ...devices['iPhone 13 landscape'], viewport: { width: 844, height: 390 }, deviceScaleFactor: SHOTS ? 2 : 1 });
await ctx.addInitScript(() => { const a0 = EventTarget.prototype.addEventListener; EventTarget.prototype.addEventListener = function (t) { if (t === 'click' && this instanceof HTMLElement) this._tap = 1; return a0.apply(this, arguments); }; });   // 记下哪些元素能点
await ctx.addInitScript(oldHand); const page = await ctx.newPage(), errs = [];
page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
const cdp = await ctx.newCDPSession(page), ev = (f, a) => page.evaluate(f, a), wait = ms => page.waitForTimeout(ms);
const T = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
const tap = async (x, y, ms = 40) => { await T('touchStart', [{ x, y, id: 1 }]); await wait(ms); await T('touchEnd', []); await wait(120); };
const swipe = async (x, y, dy) => { await T('touchStart', [{ x, y, id: 1 }]); for (let k = 1; k <= 10; k++) { await T('touchMove', [{ x, y: y + dy * k / 10, id: 1 }]); await wait(16); } await T('touchEnd', []); await wait(350); };
const mid = sel => ev(s => { const e = typeof s === 'string' ? document.querySelector(s) : null; if (!e) return null; const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, sel);
if (!await uiLogin(page, H.url, 'alice') || !await uiCreateChar(page, 0, '爱丽丝')) { console.log('登录 / 建角色失败'); process.exit(1); }
await until(page, () => cloudSave.checked && socialOn(), null, 10000);
// 准备：45 级、转职、一背包东西、钱，窗口里有真实内容
await ev(() => { menus.closeAll(); game.lvl = 45; game.job = 'blade'; game.gold = 5e6; for (let i = 0; i < 70; i++) inv.add(rollEquip({ slot: pick(['top', 'weapon', 'ring']), lvl: 40, rar: i % 4 })); inv.add(makeItem('hpM', 30)); save.write(); });
// ---- 窗口体检 ----
const WINS = [['system'], ['help'], ['settings', null, 'sound'], ['settings', null, 'video'], ['settings', null, 'touch'], ['inv'], ['status'], ['skills'], ['quests'], ['worldmap'], ['duel'], ['raid'], ['cash'], ['achieve'], ['codex'], ['friends'], ['signin'], ['mail'], ['guild'], ['auction'], ['rank'], ['account'], ['shop'], ['storage'], ['enhance'], ['amplify'], ['forge'], ['enchant'], ['disassemble'], ['repair'], ['bulk'], ['synth'], ['pet'], ['party'], ['abyss'], ['dungeon']];
const audit = min => {   // 签到 / 深渊窗口里的奖励小图标只是预览，不算点击目标
  const n = menus.top(), w = n && menus.wins[n]; if (!w) return null;
  const vis = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
  const r = w.getBoundingClientRect(), out = r.left < -2 || r.top < -2 || r.right > innerWidth + 2 || r.bottom > innerHeight + 2;
  const scr = [...w.querySelectorAll('*')].filter(e => vis(e) && e.scrollHeight > e.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(e).overflowY));
  const nest = scr.filter(e => scr.some(o => o !== e && o.contains(e))).map(e => e.className || e.tagName);
  const wide = [...w.querySelectorAll('*')].filter(e => vis(e) && e.scrollWidth > e.clientWidth + 4 && /auto|scroll/.test(getComputedStyle(e).overflowX)).map(e => e.className || e.tagName);
  const words = [], tw = document.createTreeWalker(w, NodeFilter.SHOW_TEXT); for (let t; (t = tw.nextNode());) { const s = t.textContent.trim(); if (s && vis(t.parentElement) && /右键|Shift|Esc|F12|鼠标|快捷键|双击|悬停|拖到|拖进|拖入|左键|键盘|(^|[^A-Za-z])Tab([^A-Za-z]|$)/.test(s)) words.push(s.slice(0, 60)); }
  const small = {}; for (const e of w.querySelectorAll('*')) if ((e.onclick || e.tagName === 'BUTTON' || e._tap) && !(/^(signin|abyss)$/.test(n) && e.matches('.islot')) && vis(e) && !e.disabled) { const q = e.getBoundingClientRect(), m = Math.min(q.width, q.height); if (m < min) { const k = (e.className || e.tagName) + ''; if (!small[k] || small[k][0] > m) small[k] = [Math.round(m * 10) / 10, (e.textContent || '').trim().slice(0, 12)]; } }
  return { n, box: [r.left, r.top, r.width, r.height].map(Math.round), out, nest, wide, words, small };
};
const bad = { out: [], nest: [], wide: [], words: [], small: [] };
for (const [dev, w, hh] of SIZES) {
  await page.setViewportSize({ width: w, height: hh }); await wait(250);
  for (const [name, arg, tab] of WINS) {
    if (ONLY.length && !ONLY.includes(name)) continue;
    const st = await ev(([name, arg, tab]) => { menus.closeAll(); menus.setTab = tab || menus.setTab; try { menus.open(name, arg || undefined); } catch (e) { return 'ERR ' + e.message; } return menus.isOpen(name) ? '' : 'closed'; }, [name, arg, tab]);
    await wait(280); const id = name + (tab ? ':' + tab : '');
    if (st) { console.log(`  - ${dev} ${id} 没打开 ${st}`); continue; }
    const a = await ev(audit, MIN_TAP); if (SHOTS) await page.screenshot({ path: `${out}/${dev}_${id.replace(':', '-')}.png` });
    if (!a) continue;
    if (a.out) bad.out.push([dev, id, a.box]);
    if (a.nest.length) bad.nest.push([dev, id, a.nest]);
    if (a.wide.length) bad.wide.push([dev, id, a.wide]);
    if (a.words.length && dev === 'iPhone13') bad.words.push([id, a.words]);
    if (Object.keys(a.small).length) bad.small.push([dev, id, a.small]);
  }
}
ok(!bad.out.length, '所有窗口都在屏幕里', bad.out);
ok(!bad.nest.length, '没有滚动框套滚动框', bad.nest);
ok(!bad.wide.length, '没有要横着滚的地方', bad.wide);
ok(!bad.words.length, '手机上看不到键盘 / 鼠标用语', bad.words);
ok(!bad.small.length, `可点的东西最短边 ≥ ${MIN_TAP}px`, bad.small);
if (!ONLY.length) {
  // ---- 用手指真的点一遍 ----
  await page.setViewportSize({ width: 844, height: 390 }); await ev(() => { menus.closeAll(); document.querySelectorAll('.abypop').forEach(e => e.remove()); }); await wait(500);
  const shot = n => SHOTS ? page.screenshot({ path: `${out}/tap_${n}.png` }) : null;
  await shot('town');
  // 城镇画面上每个看得见的按钮，手指点它的正中间要落在它身上（或者落在摇杆区，再由摇杆区转给它）
  const miss = await ev(() => [...document.querySelectorAll('#dom button')].filter(b => { const r = b.getBoundingClientRect(); return r.width && getComputedStyle(b).visibility !== 'hidden'; }).map(b => { const r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, t = document.elementFromPoint(x, y); return t === b || b.contains(t) || (t === touch.zone && touch.under(x, y) === b) ? null : [b.textContent.slice(0, 8), t && (t.id || t.className)]; }).filter(Boolean));
  ok(!miss.length, '城镇画面上的按钮都点得中', miss);
  const tapSel = async sel => { const p = await mid(sel); if (!p) return false; await tap(...p); await wait(150); return true; };
  const tapText = async (sel, txt) => { const p = await ev(([s, t]) => { const e = [...document.querySelectorAll(s)].find(b => b.textContent.trim().startsWith(t) && b.getBoundingClientRect().width); if (!e) return null; const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, [sel, txt]); if (!p) return false; await tap(...p); await wait(150); return true; };
  // 摇杆区里的按钮：点 = 按钮；从按钮上拖开 = 走路
  await tapText('#chatbox button', '好友'); ok(await ev(() => menus.isOpen('friends')), '聊天框上的「好友」点得开'); await ev(() => menus.closeAll()); await wait(250);   // 等虚拟按键层回来
  { const p = await ev(() => { const b = [...document.querySelectorAll('#chatbox button')].find(b => b.textContent.startsWith('好友')), r = b.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }); await T('touchStart', [{ x: p[0], y: p[1], id: 1 }]); for (let k = 1; k <= 8; k++) { await T('touchMove', [{ x: p[0] + 8 * k, y: p[1], id: 1 }]); await wait(16); } const on = await ev(() => !!touch.stick && !menus.top()); await T('touchEnd', []); ok(on, '从按钮上拖开 = 摇杆'); await wait(200); ok(await ev(() => !menus.top() && !touch.stick), '松手后不会误开窗口'); }
  await tapText('#chatbox button', '发言'); ok(await ev(() => document.activeElement === chat.inp), '「发言」能直接打字'); await shot('chat'); await ev(() => chat.close());
  // 菜单九宫格：每个图标都能打开东西
  const tiles = await (async () => { await tapText('.tcol', '菜单'); await shot('menu'); return ev(() => [...document.querySelectorAll('.tmb')].map(b => b.dataset.tm)); })();
  ok(tiles.length >= 18, '菜单里的入口齐全', tiles);
  const dead = []; for (const id of tiles.filter(t => !['full', 'shot', 'chars', 'exit'].includes(t))) { await ev(() => { menus.closeAll(); menus.open('system'); }); await wait(60); await tapSel(`.tmb[data-tm=${id}]`); await wait(120); if (!await ev(() => menus.top() && menus.top() !== 'system')) dead.push(id); }
  ok(!dead.length, '菜单里的窗口都点得开', dead);
  // 背包：手指滚动、点一下看说明、穿戴；装备栏点一下卸下
  await ev(() => { menus.closeAll(); menus.open('inv'); }); await wait(200);
  { const p = await mid('.win[data-win=inv] .igrid'); await swipe(p[0], p[1] + 40, -90); ok(await ev(() => document.querySelector('.win[data-win=inv] .igrid').scrollTop > 30 && !dnd.cur), '背包能用手指上下滚（不会变成拖物品）'); }
  await ev(() => { document.querySelector('.win[data-win=inv] .igrid').scrollTop = 0; }); await wait(100);
  { const k = await ev(() => { const L = [...document.querySelectorAll('.win[data-win=inv] .igrid .islot')], i = inv.items.filter(x => TAB_OF(x) === IW.invTab).findIndex(it => inv.canWear(it, true)); return Math.max(0, i); });
    const p = await ev(i => { const r = document.querySelectorAll('.win[data-win=inv] .igrid .islot')[i].getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, k); await tap(...p); await wait(150); await shot('inv');
    const st = await ev(() => { const r = itipEl && !itipEl.hidden && itipEl.getBoundingClientRect(), w = document.querySelector('.win[data-win=inv]').getBoundingClientRect(); return r && { r: [r.left, r.top, r.right, r.bottom].map(Math.round), w: Math.round(w.left), in: r.left >= 0 && r.top >= 0 && r.right <= w.left + 2 && r.bottom <= innerHeight + 1 }; });
    ok(st && st.in, '点一下物品：说明在窗口旁边，完整露出', st); }
  { const e0 = await ev(() => Object.keys(inv.equip).filter(s => inv.equip[s]).length); await ev(() => { for (const s in inv.equip) if (inv.equip[s]) { window._s = s; break; } menus.closeAll(); menus.open('status'); }); await wait(200); await tapSel('.win[data-win=status] .islot:not(.empty)'); await shot('status'); await tapText('#itip .btn', '卸下'); ok(await ev(n => Object.keys(inv.equip).filter(s => inv.equip[s]).length === n - 1, e0), '装备栏：点一下 → 卸下'); }
  // 商店：点一下勾选，点 ×1 改数量
  await ev(() => { menus.closeAll(); menus.open('shop'); }); await wait(200); await tapSel('.win[data-win=shop] .srow .nm'); await tapSel('.win[data-win=shop] .qtyb'); ok(await ev(() => !!document.querySelector('.iqty input')), '商店：勾选后能改数量'); await shot('shop'); await ev(() => { closeItemDialog(); menus.closeAll(); });
}
if (process.argv.includes('json')) fs.writeFileSync(out + '/bad.json', JSON.stringify(bad, null, 1));
ok(!errs.length, '没有页面报错', errs.slice(0, 5));
console.log(fails ? `✗ ${fails} 项没过` : '✓ 全过');
await browser.close(); await H.stop?.(); process.exit(fails ? 1 : 0);
