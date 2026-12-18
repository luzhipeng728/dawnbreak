// 手柄（第四批第 8 轮）：假手柄注入 navigator.getGamepads，查打架（走、跳、攻击、RB / LB 技能栏）、键名换成手柄键、震动、窗口（十字键焦点、A 点、B 关、LB / RB 换页、滑块）、光标点按钮、NPC 对话
import { launch, URL_BASE } from './lib.mjs';
import fs from 'fs';
const out = 'test/shots/gamepad'; fs.mkdirSync(out, { recursive: true });
let fail = 0; const ok = (c, m, x = '') => { console.log(c ? '  ✓' : '  ✗', m, x); if (!c) fail++; };
const { browser, page, logs } = await launch({ width: 1280, height: 720 });
await page.addInitScript(() => {
  const N = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'VIEW', 'START', 'L3', 'R3', 'UP', 'DOWN', 'LEFT', 'RIGHT', 'HOME'];
  const P = window.__pad = { id: 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)', index: 0, connected: true, mapping: 'standard', timestamp: 1,
    buttons: N.map(() => ({ pressed: false, touched: false, value: 0 })), axes: [0, 0, 0, 0], rumbles: [],
    vibrationActuator: { type: 'dual-rumble', playEffect(t, o) { P.rumbles.push({ t, ...o }); return Promise.resolve('complete'); } } };
  window.__padOn = false;
  Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => window.__padOn ? [P, null, null, null] : [null, null, null, null] });
  const fr = n => new Promise(r => { const f = () => (--n <= 0 ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); });
  window.padSet = (b, on) => { const x = P.buttons[N.indexOf(b)]; x.pressed = on; x.value = on ? 1 : 0; P.timestamp++; };
  window.padTap = async (...bs) => { for (const b of bs) padSet(b, true); await fr(4); for (const b of [...bs].reverse()) padSet(b, false); await fr(4); };
  window.padFr = fr;
});
const go = async q => { await page.goto(`${URL_BASE}?${q}`); await page.waitForFunction(() => window.__READY, null, { timeout: 120000 }); await page.waitForTimeout(600); };

// ---- 打架（测试房） ----
await go('test&mute&fresh&mobs=0&cls=sword');
const a = await page.evaluate(async () => {
  const p = game.player, r = { before: !!gpad.gp || document.body.classList.contains('padui') };
  __padOn = true; await padFr(3);
  r.conn = !!gpad.gp; r.padui0 = document.body.classList.contains('padui');
  padSet('A', true); let z = 0; for (let i = 0; i < 24; i++) { await padFr(1); z = Math.max(z, p.z); } padSet('A', false); await padFr(40);
  r.padui = document.body.classList.contains('padui'); r.jumpZ = Math.round(z);
  const x0 = p.x; __pad.axes[0] = 1; await padFr(30); __pad.axes[0] = 0; await padFr(6); r.walk = Math.round(p.x - x0);
  const st = new Set(); padSet('X', true); for (let i = 0; i < 12; i++) { await padFr(1); st.add(p.st); } padSet('X', false); await padFr(40); r.atk = [...st];
  const B6 = ['X', 'Y', 'B', 'A', 'RT', 'LT'], i = [0, 1, 2, 3, 4, 5].find(k => { const id = game.skillBar[k]; return id && SKILLS[id] && (game.skillLv[id] || 0) > 0 && SKILLS[id].cd > 0; });
  r.slot = i;
  if (i != null) { const id = game.skillBar[i]; p.cool[id] = 0; p.mp = p.mpMax; await padFr(30); padSet('RB', true); await padFr(2); await padTap(B6[i]); padSet('RB', false); await padFr(20); r.cool = +(p.cool[id] || 0).toFixed(2); r.skill = id; }
  r.names = { s0: keyName('s0'), s6: keyName('s6'), s12: keyName('s12'), s13: keyName('s13'), jump: keyName('jump'), cmd: keyName('cmd'), i0: keyName('i0'), text: keyText('按住 ↓ 再按 Z，空中按 C') };
  return r;
});
ok(!a.before && a.conn && !a.padui0, '没插手柄时不动；插上但没按键时还是键盘提示', JSON.stringify({ before: a.before, conn: a.conn, padui0: a.padui0 }));
ok(a.padui && a.jumpZ > 10, `按 A 跳起来（最高 ${a.jumpZ}），界面切成手柄提示`);
ok(a.walk > 40, `左摇杆往右推半秒走了 ${a.walk}`);
ok(a.atk.includes('act'), '按 X 普攻', a.atk.join(','));
ok(a.slot != null && a.cool > 0, `按住 RB 再按面键：放出技能栏第 ${(a.slot ?? -1) + 1} 格（${a.skill}，冷却 ${a.cool}）`);
const N = a.names;
ok(N.s0 === 'RB+X' && N.s6 === 'LB+X' && N.s12 === 'RT' && N.s13 === 'LT' && N.jump === 'A' && N.cmd === 'B' && N.i0 === 'R3' && N.text === '按住 ↓ 再按 B，空中按 A', '技能栏 / 提示 / 技能说明换成手柄键', JSON.stringify(N));
await page.screenshot({ path: `${out}/01-hud.png` });

const k = await page.evaluate(async () => {
  const r = {}; __pad.id = 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)'; await padTap('Y'); await padFr(20);
  r.ps = [keyName('jump'), keyName('s1'), keyName('menu')]; __pad.id = 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)'; await padFr(2);
  return r;
});
ok(k.ps.join() === '✕,R1+△,选项键', '索尼手柄自动换成 ✕ ○ □ △ / L1 R1', k.ps.join());
await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(100);
const kb = await page.evaluate(async () => { const off = !document.body.classList.contains('padui'), n = keyName('jump'); await padTap('A'); await padFr(30); return { off, n, back: document.body.classList.contains('padui') }; });
ok(kb.off && kb.n === 'C' && kb.back, '碰一下键盘就换回键盘提示，再按手柄又换回来', JSON.stringify(kb));

const rm = await page.evaluate(async () => {
  __pad.rumbles.length = 0; cam.shake = 0; await padFr(3); cam.shake = 12; await padFr(3);
  const on = __pad.rumbles.slice(); setPref('padRumble', 0); await padFr(30); cam.shake = 0; await padFr(3); cam.shake = 12; await padFr(3);
  const off = __pad.rumbles.length - on.length; setPref('padRumble', 0.7);
  const p = game.player, n0 = __pad.rumbles.length; await padFr(30); p.hp -= Math.round(p.hpMax * 0.2); await padFr(3);
  return { n: on.length, strong: on[0] && +on[0].strongMagnitude.toFixed(2), off, hurt: __pad.rumbles.length - n0 };
});
ok(rm.n > 0 && rm.strong > 0.3 && rm.strong <= 0.7 && rm.off === 0 && rm.hurt > 0, '震动：跟着镜头震动走、按设置的强度，关掉就不震；自己掉血也震', JSON.stringify(rm));

const hold = await page.evaluate(async () => {
  __pad.axes[0] = 1; await padFr(10); const mid = !!input.virt.right;
  menus.open('settings'); await padFr(10); const inWin = !!input.virt.right;
  menus.close('settings'); __pad.axes[0] = 0; await padFr(10);
  return { mid, inWin, after: !!input.virt.right };
});
ok(hold.mid && !hold.inWin && !hold.after, '推着摇杆打开窗口：方向松掉，关窗口后不会卡着一直走', JSON.stringify(hold));

// ---- 窗口 ----
const w = await page.evaluate(async () => {
  const r = {}; while (menus.stack.length) menus.close(menus.stack[menus.stack.length - 1]); await padFr(5);
  await padTap('START'); await padFr(8); r.sys = menus.stack.slice(); await padTap('B'); await padFr(8); r.closed = menus.stack.length === 0;
  menus.setTab = 'video'; menus.open('settings'); await padFr(8);
  const W = menus.wins.settings, seen = [];
  for (let i = 0; i < 4; i++) { await padTap('DOWN'); await padFr(6); seen.push(gpad.focusEl && W.contains(gpad.focusEl) ? gpad.focusEl.textContent.slice(0, 8) || gpad.focusEl.className : null); }
  r.seen = seen; r.ring = getComputedStyle(document.getElementById('padring')).display;
  let clicked = null; const L = e => { clicked = e.target; }; document.addEventListener('click', L, true);
  const f = gpad.focusEl; await padTap('A'); await padFr(6); document.removeEventListener('click', L, true); r.clickOk = !!f && (clicked === f || f.contains(clicked));
  const t0 = menus.wins.settings.querySelector('.sktab.on').dataset.tab; await padTap('RB'); await padFr(8); r.tabs = [t0, menus.wins.settings.querySelector('.sktab.on').dataset.tab];
  menus.setTab = 'sound'; menus.refresh('settings'); await padFr(6);
  const rg = menus.wins.settings.querySelector('input[type=range][data-pref=music]'), m0 = uiPref('music'); gpad.focus(rg); await padTap('RIGHT'); await padFr(4); r.music = [m0, uiPref('music')]; setPref('music', m0);
  menus.setTab = 'pad'; menus.refresh('settings'); await padFr(6); r.padPage = !!menus.wins.settings.querySelector('.padmap') && /已连接/.test(menus.wins.settings.textContent);
  return r;
});
await page.screenshot({ path: `${out}/02-settings.png` });
ok(w.sys.length === 1 && w.closed, '菜单键打开系统菜单，B 关掉', JSON.stringify(w.sys));
ok(new Set(w.seen.filter(Boolean)).size >= 3 && w.ring === 'block', `十字键在设置窗口的按钮之间跳，有黄框：${w.seen.join(' / ')}`);
ok(w.clickOk, 'A 点的是黄框里的那个');
ok(w.tabs[0] !== w.tabs[1], `RB 换页签：${w.tabs.join(' → ')}`);
ok(w.music[1] > w.music[0], `焦点在滑块上：十字键右调大（${w.music.join(' → ')}）`);
ok(w.padPage, '设置里有「手柄」页：连接状态和按键表');

const w2 = await page.evaluate(async () => {
  const r = {}; while (menus.stack.length) menus.close(menus.stack[menus.stack.length - 1]); await padFr(4);
  menus.setTab = 'video'; menus.open('settings'); await padFr(6);
  const tog = menus.wins.settings.querySelector('.tog[data-pref=dmgNum]'), v0 = uiPref('dmgNum'); gpad.focus(tog);
  await padTap('A'); await padFr(6); const v1 = uiPref('dmgNum'); await padTap('A'); await padFr(6); r.refocus = [v0, v1, uiPref('dmgNum')];
  menus.setTab = 'keys'; menus.refresh('settings'); await padFr(6);
  const down0 = KEYMAP.down.join(), cell = menus.wins.settings.querySelector('.kcell[data-act=attack]'); gpad.focus(cell); await padTap('A'); await padFr(4);
  r.cap = !!menus.capturing; await padTap('DOWN'); await padTap('A'); await padFr(4); r.keysSame = KEYMAP.down.join() === down0 && KEYMAP.attack.join() === 'KeyX';
  await padTap('B'); await padFr(4); r.capOff = !menus.capturing && menus.isOpen('settings');
  const SW = menus.wins.settings; for (const e of SW.querySelectorAll('*')) e.scrollTop = 0; gpad.focusEl = gpad.fpos = null; padSet('RT', true); await padFr(20); padSet('RT', false); await padFr(2); r.scroll = Math.max(...[...SW.querySelectorAll('*')].map(e => e.scrollTop));
  menus.close('settings'); menus.open('inv'); await padFr(8);
  let okd = 0; itemDialog(menus.wins.inv, { msg: '测试确认', onOk: () => { okd++; } }); await padFr(3);
  await padTap('RIGHT'); await padFr(4); const first = gpad.focusEl && gpad.focusEl.textContent; await padTap('RIGHT'); await padFr(4); const inDlg = !!gpad.focusEl && !!gpad.focusEl.closest('.idlg-wrap');
  await padTap('A'); await padFr(4); r.dlg = { first, inDlg, ok: okd, open: !!menus.wins.inv.querySelector('.idlg-wrap'), inv: menus.isOpen('inv') };
  itemDialog(menus.wins.inv, { msg: '测试取消' }); await padFr(3); await padTap('B'); await padFr(4); r.dlgB = { gone: !menus.wins.inv.querySelector('.idlg-wrap'), inv: menus.isOpen('inv') };
  gpad.focusEl = null; gpad.cur.style.display = 'none'; gpad.key('KeyX'); r.leak = input.pressed.has('KeyX') || input.down.has('KeyX');
  menus.close('inv'); await padFr(4);
  r.i2 = keyName('i2'); padSet('LB', true); padSet('RB', true); await padFr(2); padSet('X', true); await padFr(3); r.i2held = !!input.virt.i2; padSet('X', false); padSet('LB', false); padSet('RB', false); await padFr(4);
  __pad.mapping = ''; await padFr(3); r.nonstd = { gp: !!gpad.gp, flag: gpad.nonstd }; __pad.mapping = 'standard'; await padFr(3); await padTap('LB'); await padFr(3);
  return r;
});
ok(w2.refocus[0] !== w2.refocus[1] && w2.refocus[2] === w2.refocus[0], '窗口重画后焦点留在原处：开关连按两下 A 是开了又关', JSON.stringify(w2.refocus));
ok(w2.cap && w2.keysSame && w2.capOff, '改键页等新键时，手柄的十字键 / A 不会被当成新键位，B 取消', JSON.stringify({ cap: w2.cap, same: w2.keysSame, off: w2.capOff }));
ok(w2.scroll > 0, `没焦点时按住 RT 滚动窗口（滚了 ${Math.round(w2.scroll)}）`);
ok(w2.dlg.first === '取消' && w2.dlg.inDlg && w2.dlg.ok === 1 && !w2.dlg.open && w2.dlg.inv && w2.dlgB.gone && w2.dlgB.inv, '物品窗里弹出的确认框：只在框里选（第一下落在「取消」上），A 确定，B 只关小框', JSON.stringify({ d: w2.dlg, b: w2.dlgB }));
ok(!w2.leak, '模拟给窗口的键不漏进角色输入');
ok(w2.i2 === 'LB+RB+X' && w2.i2held, 'LB + RB 一起按住：X = 消耗品 3', JSON.stringify({ n: w2.i2, held: w2.i2held }));
ok(!w2.nonstd.gp && w2.nonstd.flag, '浏览器认不出标准布局的手柄不读（免得按错键）', JSON.stringify(w2.nonstd));

const cur = await page.evaluate(async () => {
  while (menus.stack.length) menus.close(menus.stack[menus.stack.length - 1]); await padFr(6);
  const b = [...document.querySelectorAll('#menubar button')].find(x => /物品/.test(x.textContent)); if (!b) return { none: true };
  const R = b.getBoundingClientRect(); gpad.cx = R.left + R.width / 2; gpad.cy = R.top + R.height / 2; __pad.axes[2] = 0.22; await padFr(2); __pad.axes[2] = 0; await padFr(2);
  const vis = getComputedStyle(document.getElementById('padcur')).display; await padTap('A'); await padFr(8);
  const r = { vis, inv: menus.isOpen('inv') }; await padTap('B'); await padFr(6); r.closed = !menus.isOpen('inv'); return r;
});
ok(cur.vis === 'block' && cur.inv && cur.closed, '右摇杆推出光标，停在「物品」按钮上按 A 打开物品栏，B 关掉', JSON.stringify(cur));

// ---- NPC 对话（城里） ----
await go('town&mute&fresh&cls=sword');
const npc = await page.evaluate(async () => {
  __padOn = true; await padTap('Y'); await padFr(5); while (menus.stack.length) menus.close(menus.stack[menus.stack.length - 1]); await padFr(4);
  openNpc(NPCS.linus); await padFr(10);
  const W = menus.wins.npc; await padTap('DOWN'); await padFr(6);
  const kf = W.querySelector('.kf'), r = { kf: kf && kf.textContent.slice(0, 8), ring: getComputedStyle(document.getElementById('padring')).display, focus: !!gpad.focusEl };
  const s0 = menus.stack.join() + npcUI.mode + npcUI.page; await padTap('A'); await padFr(10); r.changed = s0 !== menus.stack.join() + npcUI.mode + npcUI.page;
  for (let i = 0; i < 4 && menus.stack.length; i++) { await padTap('B'); await padFr(8); }
  r.closed = menus.stack.length === 0; return r;
});
ok(!!npc.kf && npc.ring === 'none' && !npc.focus, `NPC 对话：十字键走窗口自己的选择（${npc.kf}），不另画黄框`, JSON.stringify(npc));
ok(npc.changed && npc.closed, 'A 选中、B 一路关掉', JSON.stringify(npc));

const errs = logs.filter(l => l.type === 'pageerror' || /逐帧出错/.test(l.text)); ok(!errs.length, '没有页面错误，也没有逐帧出错', errs.length ? errs[0].text.slice(0, 300) : '');
await browser.close();
console.log(fail ? `gamepad: ${fail} 项失败` : 'gamepad: 全部通过'); process.exit(fail ? 1 : 0);
