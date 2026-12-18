/* =====================================================================
   手柄（Gamepad API 标准布局，Xbox / PS / Switch 都按位置认）：参照 DNF 2023 年加的内置手柄支持
   （dnf.qq.com/cp/a20230921optimize：两个组合键、技能栏显示手柄键、震动、手柄光标、对话和菜单能用手柄选）
   打架：左摇杆 / 十字键 = 方向；X 攻击、A 跳跃、B 指令键（Z）、Y 指令键 2（Space）；RT / LT = 两排技能栏的第 7 格；
         按住 RB：X Y B A RT LT = 技能栏 1~6；按住 LB：同样六个键 = 扩展技能栏 1~6（按下那一刻看组合键，按住不放一直算那个技能，蓄力照常）；
         R3 / L3 = 消耗品 1 / 2；LB + RB 一起按住：X Y B A = 消耗品 3~6，RT = 团本特殊键，LT = 剑魂换武器；菜单键 = Esc；视图键 = 物品栏
   只认浏览器报成标准布局（mapping === 'standard'）的手柄；插着几个就跟着最近按过键的那个
   窗口：开着任何窗口时手柄就操作窗口（B 一路关掉就回到角色）。有键盘操作的窗口（结算、选图、NPC 对话……窗口的 _key）直接收方向键 / X / Enter / Esc；
         别的窗口十字键在能点的东西之间跳（找带手形光标的元素），A 点、X 右键（穿戴 / 使用）、B 返回、LB / RB 换页签、LT / RT 滚动；
         右摇杆随时能推出光标；没开窗口时光标停在右下菜单栏这类按钮上，A = 左键、X = 右键
   用手柄时 body.padui：keyName / keyText 换成手柄键名（core.js），技能栏、提示跟着变；碰键盘或鼠标就切回去
   震动：跟着镜头震动走（打得越重震得越大），自己掉血也震；设置 → 手柄 里调强弱（uiPref padRumble）
   ===================================================================== */
const PAD_STD = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'VIEW', 'START', 'L3', 'R3', 'UP', 'DOWN', 'LEFT', 'RIGHT'];
const PAD_BIND = {
  attack: ['', 'X'], jump: ['', 'A'], cmd: ['', 'B'], cmdB: ['', 'Y'], s12: ['', 'RT'], s13: ['', 'LT'],
  s0: ['RB', 'X'], s1: ['RB', 'Y'], s2: ['RB', 'B'], s3: ['RB', 'A'], s4: ['RB', 'RT'], s5: ['RB', 'LT'],
  s6: ['LB', 'X'], s7: ['LB', 'Y'], s8: ['LB', 'B'], s9: ['LB', 'A'], s10: ['LB', 'RT'], s11: ['LB', 'LT'],
  i0: ['', 'R3'], i1: ['', 'L3'], i2: ['LB+RB', 'X'], i3: ['LB+RB', 'Y'], i4: ['LB+RB', 'B'], i5: ['LB+RB', 'A'], raidBt: ['LB+RB', 'RT'], wswap: ['LB+RB', 'LT'],
  menu: ['', 'START'], inv: ['', 'VIEW'], confirm: ['', 'A'],
};
const PAD_GLYPH = {
  xbox: { VIEW: '视图键', START: '菜单键' },
  ps: { A: '✕', B: '○', X: '□', Y: '△', LB: 'L1', RB: 'R1', LT: 'L2', RT: 'R2', VIEW: '分享键', START: '选项键' },
  ns: { A: 'B', B: 'A', X: 'Y', Y: 'X', LB: 'L', RB: 'R', LT: 'ZL', RT: 'ZR', VIEW: '－键', START: '＋键' },
};
const PAD_DIRS = { left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown' };
function padGlyph(b) { const t = uiPref('padGlyph') === 'auto' ? gpad.kind : uiPref('padGlyph'); return (PAD_GLYPH[t] || {})[b] || b; }
function padKeyName(a) {
  if (PAD_DIRS[a]) return { left: '←', right: '→', up: '↑', down: '↓' }[a];
  const B = PAD_BIND[a]; if (!B) return keyNamePc(a);
  return (B[0] ? B[0].split('+').map(padGlyph).join('+') + '+' : '') + padGlyph(B[1]);
}
// 技能说明里写的键盘键换成手柄键（X 攻击、C 跳跃、Z / Space 两个指令键）
function padText(s) { return String(s).replace(/(^|[^A-Za-z0-9])(X|C|Z|Space)(?! ?[形轴]|[A-Za-z0-9-])/g, (m, a, k) => a + padGlyph({ X: 'X', C: 'A', Z: 'B', Space: 'Y' }[k])); }
addStyle(`#padcur{position:fixed;z-index:999999;pointer-events:none;width:22px;height:22px;margin:-3px 0 0 -3px;display:none;
  background:conic-gradient(from 200deg,#ffe8a0 0 40deg,transparent 40deg);clip-path:polygon(0 0,100% 55%,55% 60%,40% 100%);filter:drop-shadow(0 0 2px #000) drop-shadow(0 0 1px #000)}
#padring{position:fixed;z-index:999998;pointer-events:none;display:none;border:2px solid #ffd76a;border-radius:6px;box-shadow:0 0 0 2px rgba(0,0,0,.55),0 0 10px rgba(255,210,90,.75);transition:left .08s,top .08s,width .08s,height .08s}`);
const gpad = {
  on: false, gp: null, kind: 'xbox', prev: {}, pd: {}, bound: {}, held: new Set(), rel: new Set(), rep: {}, sd: {},
  cx: 0, cy: 0, curT: -9, focusEl: null, hoverEl: null, lastShake: 0, lastHp: null, rmUntil: 0, rmM: 0,
  idx: -1, nonstd: false,
  get() {
    if (!navigator.getGamepads) return null;
    let L; try { L = [...(navigator.getGamepads() || [])].filter(p => p && p.connected); } catch (e) { return null; }
    this.nonstd = L.some(p => p.mapping !== 'standard'); L = L.filter(p => p.mapping === 'standard');   // 非标准布局按键序号对不上，不认
    let g = L.find(p => p.index === this.idx);
    const busy = p => p.buttons.some(b => b.pressed);
    if (!g || !busy(g)) { const o = L.find(p => p !== g && busy(p)); if (o || !g) { g = o || L[0] || null; if (g && g.index !== this.idx) { this.idx = g.index; this.prev = {}; this.pd = {}; } } }   // 跟着最近按过键的那个手柄
    return g;
  },
  init() {
    this.cur = h('div', { id: 'padcur' }); this.ring = h('div', { id: 'padring' }); document.body.append(this.cur, this.ring);
    this.cx = innerWidth / 2; this.cy = innerHeight / 2;
    addEventListener('keydown', e => { if (e.isTrusted && !e.repeat) this.setMode(false); }, true);
    addEventListener('mousemove', e => { if (e.isTrusted && (e.movementX || e.movementY) && !this.busy) this.setMode(false); }, true);   // 手柄还按着 / 推着时碰到鼠标不切（不然按着的键会松开又重按）
    addEventListener('pointerdown', e => { if (e.isTrusted) this.setMode(false); }, true);
    addEventListener('gamepadconnected', e => { toastMsg('手柄已连接：按任意键开始用手柄', '#bfe8ff', 'log'); });
    addEventListener('gamepaddisconnected', () => { this.setMode(false); toastMsg('手柄断开了', '#ffd0a0', 'log'); });
  },
  setMode(on) {
    if (on === this.on) return; this.on = on;
    document.body.classList.toggle('padui', on);
    if (on && typeof touch !== 'undefined' && touch.on) touch.setMode(false);   // 平板接手柄：收起屏幕按键，碰屏幕再出来
    if (!on) { this.releaseGame(); this.cur.style.display = 'none'; this.ring.style.display = 'none'; this.focusEl = this.fpos = null; }
  },
  tick(dt) {
    const gp = this.get(); this.gp = gp;
    if (!gp) { if (this.on) this.setMode(false); return; }
    this.kind = /xbox|045e/i.test(gp.id) ? 'xbox' : /054c|playstation|dualsense|dualshock|wireless controller/i.test(gp.id) ? 'ps' : /057e|nintendo|pro controller|joy-con/i.test(gp.id) ? 'ns' : 'xbox';
    const now = {}; PAD_STD.forEach((n, i) => { const b = gp.buttons[i]; now[n] = !!b && (b.pressed || b.value > 0.5); });
    const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0, rx = gp.axes[2] || 0, ry = gp.axes[3] || 0;
    const dirs = { left: now.LEFT, right: now.RIGHT, up: now.UP, down: now.DOWN };
    if (Math.hypot(ax, ay) > 0.3) {   // 摇杆：推过 0.5 算按下，回到 0.3 以内才算松开（不抖）
      const th = d => this.sd[d] ? 0.3 : 0.5;
      if (ax < -th('left')) dirs.left = true; if (ax > th('right')) dirs.right = true; if (ay < -th('up')) dirs.up = true; if (ay > th('down')) dirs.down = true;
    }
    for (const d in PAD_DIRS) this.sd[d] = dirs[d] && !now[d.toUpperCase()];
    const act = PAD_STD.some(n => now[n] && !this.prev[n]) || Math.hypot(ax, ay) > 0.5 || Math.hypot(rx, ry) > 0.5;
    this.busy = PAD_STD.some(n => now[n]) || Math.hypot(ax, ay) > 0.3 || Math.hypot(rx, ry) > 0.3;
    if (act) this.setMode(true);
    if (this.on) {
      const ui = menus.modal() || (menus.stack.length > 0 && !game.pvp);   // 开着任何窗口就操作窗口（B 一路关掉回到角色）；决斗里弹出的提示窗不打断打架
      if (ui) { this.releaseGame(); this.menuTick(now, dirs, dt); } else { this.rep = {}; this.gameTick(now, dirs); this.common(now); }
      this.cursorTick(rx, ry, dt, ui);
    }
    this.rumbleTick();
    this.prev = now; this.pd = dirs;
  },
  hit(now, b) { return now[b] && !this.prev[b]; },
  actOf(mod, b) { for (const a in PAD_BIND) { const B = PAD_BIND[a]; if (B[0] === mod && B[1] === b && a !== 'confirm' && a !== 'menu' && a !== 'inv') return a; } return null; },
  gameTick(now, dirs) {
    const want = new Set();
    for (const d in PAD_DIRS) if (dirs[d]) want.add(d);
    for (const b of ['X', 'Y', 'B', 'A', 'RT', 'LT', 'L3', 'R3']) {
      if (this.hit(now, b)) {
        const ui = (b === 'A' || b === 'X') && this.overUI();
        if (ui) { this.click(ui, b === 'X' ? 2 : 0); this.bound[b] = 'ui'; }
        else this.bound[b] = this.actOf(now.RB && now.LB ? 'LB+RB' : now.RB ? 'RB' : now.LB ? 'LB' : '', b);
      }
      if (!now[b]) delete this.bound[b];
      const a = this.bound[b]; if (a && a !== 'ui') want.add(a);
    }
    for (const a of want) { if (!this.held.has(a)) { input.virt[a] = 2; this.held.add(a); this.rel.delete(a); } else input.virt[a] ||= 1; }
    for (const a of [...this.held]) if (!want.has(a)) { this.held.delete(a); if (input.virt[a] === 2) this.rel.add(a); else delete input.virt[a]; }   // 按下又松开、还没轮到逻辑帧：撑到下一帧再松，不吞键
    for (const a of [...this.rel]) if (input.virt[a] !== 2) { if (!this.held.has(a)) delete input.virt[a]; this.rel.delete(a); }
  },
  releaseGame() { for (const a of this.held) delete input.virt[a]; for (const a of this.rel) delete input.virt[a]; this.held.clear(); this.rel.clear(); this.bound = {}; },
  common(now) {
    if (this.hit(now, 'START')) this.key('Escape');
    if (this.hit(now, 'VIEW') && typeof uiKey === 'function') uiKey('inv');
  },
  // ---- 窗口 ----
  menuTick(now, dirs, dt) {
    if (isTyping()) {   // 输入框：数字框十字键加减，A / B 退出输入；别的输入框只能用键盘打字
      const I = document.activeElement, num = I && I.matches('input[type=number]');
      if (num) for (const d in PAD_DIRS) if (dirs[d] && !this.pd[d]) { I.value = Math.max(+I.min || 0, Math.min(I.max === '' ? 1e9 : +I.max, (+I.value || 0) + (d === 'up' || d === 'right' ? 1 : -1))); I.dispatchEvent(new Event('input', { bubbles: true })); }
      if (this.hit(now, 'B') || this.hit(now, 'START') || (num && this.hit(now, 'A'))) { I.blur(); if (num) this.snap(null); }
      return;
    }
    for (const d in PAD_DIRS) {
      if (!dirs[d]) { delete this.rep[d]; continue; }
      if (!this.pd[d]) { this.rep[d] = 0.38; this.nav(d); } else if ((this.rep[d] -= dt) <= 0) { this.rep[d] = 0.1; this.nav(d); }
    }
    if (this.hit(now, 'A')) this.ok();
    if (this.hit(now, 'B') && menus.capturing) { menus.capturing = null; menus.refresh(menus.isOpen('settings') ? 'settings' : 'keyconfig'); return; }   // 改键页等新键时：B 取消
    if (this.hit(now, 'B')) { const ov = this.overlay(); if (ov && ov._close) { ov._close(); sfx.click(); } else this.key('Escape'); }
    if (this.hit(now, 'X')) { const t = this.target(); if (t) this.click(t, 2); }
    if (this.hit(now, 'LB')) this.tab(-1); if (this.hit(now, 'RB')) this.tab(1);
    if (now.LT || now.RT) this.scroll((now.RT ? 1 : 0) - (now.LT ? 1 : 0), dt);
    this.common(now);
  },
  // 模拟按一下键盘键；返回 true = 有窗口接了这个键（窗口的 _key 返回 true，或者窗口当场改了 DOM：NPC 的 ↑↓、选角的 ←→ 这类用自己监听的也算）
  key(code) {
    if (menus.capturing) return false;   // 改键页在等新键：模拟的键不能被当成新键位
    const el = menus.wins[menus.top()], k0 = el && el._key, mo = new MutationObserver(() => {}); let used = false;
    if (k0) el._key = e => { const r = k0.call(el, e); if (r === true) used = true; return r; };
    mo.observe(dom, { subtree: true, childList: true, attributes: true, characterData: true });
    try { for (const t of ['keydown', 'keyup']) dispatchEvent(new KeyboardEvent(t, { code, key: { KeyX: 'x', Space: ' ' }[code] || code, bubbles: true, cancelable: true })); }
    finally { if (k0 && el._key !== k0) el._key = k0; used = used || mo.takeRecords().length > 0; mo.disconnect(); input.pressed.delete(code); input.down.delete(code); input.released.delete(code); }   // 模拟的键只给窗口，不漏进角色输入（城里开着物品栏按 A 不会去找 NPC）
    return used;
  },
  fo() { const f = this.focusEl; return f && f.isConnected && this.root().contains(f) && this.vis(f) ? f : null; },   // 焦点在当前最上面的窗口里才算
  nav(d) {
    this.cur.style.display = 'none';
    const f = this.fo() || this.refocus();
    if (f && f.isConnected && f.matches('input[type=range]') && (d === 'left' || d === 'right')) {   // 滑块：左右调数值
      const st = +f.step || 1; f.value = clamp(+f.value + (d === 'right' ? st : -st), +f.min, +f.max);
      f.dispatchEvent(new Event('input', { bubbles: true })); f.dispatchEvent(new Event('change', { bubbles: true })); return;
    }
    if (!f && this.key(PAD_DIRS[d])) { this.ring.style.display = 'none'; return; }
    this.snap(d);
  },
  ok() {
    const t = this.target() || this.refocus(); if (t) { if (t.matches('select')) { t.selectedIndex = (t.selectedIndex + 1) % t.options.length; t.dispatchEvent(new Event('change', { bubbles: true })); } else this.click(t, 0); return; }
    if (this.key(KEYMAP.attack[0])) return;
    const el = menus.wins[menus.top()]; if (el && el._onConfirm) { el._onConfirm(); return; }
    this.snap(null);   // 什么都没接：先把焦点放到第一个能点的东西上，再按一次 A 就点它
  },
  target() {
    return this.fo() || this.overUI();
  },
  root() { const el = menus.wins[menus.top()]; return this.overlay() || (el && el.isConnected ? el : dom); },
  overlay() { const el = menus.wins[menus.top()]; if (!el || !el.isConnected) return null; const L = [...el.querySelectorAll('.idlg-wrap')].filter(e => this.vis(e)); return L[L.length - 1] || null; },   // 窗口里弹出的小确认框：只在它里面选
  // 窗口重画以后焦点元素没了：找原来位置附近的那个接着用
  refocus() {
    if (!this.fpos || this.fwin !== menus.top() + (this.overlay() ? ':ov' : '')) return null;   // 只在同一个窗口里接
    let best = null, bd = 90; for (const e of this.cands(this.root())) { const m = this.mid(e), d = Math.hypot(m.x - this.fpos.x, m.y - this.fpos.y); if (d < bd) { bd = d; best = e; } }
    if (best) this.focusEl = best; return best;
  },
  vis(e) { const r = e.getBoundingClientRect(); return r.width >= 6 && r.height >= 6 && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth && !e.closest('[hidden]'); },
  cands(root) {
    const R = [];
    for (const e of root.querySelectorAll('*')) {
      if (e.disabled || e === this.cur || e === this.ring || !this.vis(e)) continue;
      if (e.matches('button, a[href], input:not([type=hidden]), select, [role=button], .btn, .sktab, .tog, .cat')) { R.push(e); continue; }
      const p = e.parentElement; if (getComputedStyle(e).cursor === 'pointer' && !(p && getComputedStyle(p).cursor === 'pointer')) R.push(e);
    }
    return R;
  },
  mid(e) { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; },
  snap(d) {
    const C = this.cands(this.root()); if (!C.length) return false;
    const cur = this.focusEl && C.includes(this.focusEl) ? this.focusEl : this.refocus();
    let best = null;
    if (!cur || !d) best = cur || C.find(e => !e.closest('.hd')) || C[0];   // 第一下别落在标题栏的 ✕ 上
    else {
      const a = this.mid(cur); let bs = Infinity;
      for (const e of C) {
        if (e === cur || e.contains(cur) || cur.contains(e)) continue;
        const b = this.mid(e), dx = b.x - a.x, dy = b.y - a.y;
        const along = d === 'right' ? dx : d === 'left' ? -dx : d === 'down' ? dy : -dy, side = d === 'left' || d === 'right' ? Math.abs(dy) : Math.abs(dx);
        if (along <= 4) continue; const s = along + side * 2.5; if (s < bs) { bs = s; best = e; }
      }
      if (!best) return false;
    }
    this.focus(best); return true;
  },
  focus(e) {
    this.focusEl = e; try { e.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (er) { /* 老浏览器 */ }
    const m = this.mid(e); this.cx = m.x; this.cy = m.y; this.fpos = m; this.fwin = menus.top() + (this.overlay() ? ':ov' : ''); this.curT = -9; this.cur.style.display = 'none'; this.hover(e, m.x, m.y); sfx.click();
  },
  hover(e, x, y) {
    const o = { bubbles: true, clientX: x, clientY: y, view: window };
    for (let p = this.hoverEl; p && p !== e && !p.contains(e); p = p.parentElement) p.dispatchEvent(new MouseEvent('mouseleave', { clientX: x, clientY: y }));
    const prev = this.hoverEl; this.hoverEl = e; if (!e) return;
    e.dispatchEvent(new MouseEvent('mouseover', o));
    for (let p = e; p && !(prev && p.contains(prev)); p = p.parentElement) p.dispatchEvent(new MouseEvent('mouseenter', { clientX: x, clientY: y }));
    e.dispatchEvent(new MouseEvent('mousemove', o));
  },
  click(e, btn) {
    const m = this.focusEl === e ? this.mid(e) : { x: this.cx, y: this.cy };
    const o = { bubbles: true, cancelable: true, clientX: m.x, clientY: m.y, button: btn, buttons: btn ? 2 : 1, view: window }, po = { ...o, pointerType: 'mouse', isPrimary: true, pointerId: 1 };
    e.dispatchEvent(new PointerEvent('pointerdown', po)); e.dispatchEvent(new MouseEvent('mousedown', o));
    e.dispatchEvent(new PointerEvent('pointerup', po)); e.dispatchEvent(new MouseEvent('mouseup', o));
    e.dispatchEvent(new MouseEvent(btn ? 'contextmenu' : 'click', o));
  },
  tab(dir) {
    const T = [...this.root().querySelectorAll('.sktab, .cat, .tab')].filter(e => this.vis(e)); if (T.length < 2) return;
    const i = T.findIndex(e => e.matches('.on, .sel, .active')); if (i < 0) return; const n = T[(i + dir + T.length) % T.length];
    this.focusEl = this.fpos = null; this.click(n, 0);
  },
  scroll(dir, dt) {
    const can = e => e && /(auto|scroll)/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 2;
    let s = null; for (let e = this.target(); e && e !== document.body && !s; e = e.parentElement) if (can(e)) s = e;
    if (!s) { const R = this.root(); if (this.scR !== R || !(this.scE && this.scE.isConnected && R.contains(this.scE))) { this.scR = R; this.scE = can(R) ? R : [...R.querySelectorAll('*')].find(can) || null; } s = this.scE; }   // 没焦点：滚窗口里第一个能滚的
    if (s) s.scrollTop += dir * dt * 900;
  },
  // ---- 光标（右摇杆） ----
  overUI() {
    if (this.cur.style.display !== 'block') return null;
    const e = document.elementFromPoint(this.cx, this.cy); if (!e || e === wcan || e === ucan || e === document.body || e === stage || e === dom) return null;
    return dom.contains(e) ? e : null;   // 界面层里的东西（窗口、菜单栏、标题 / 选角画面、结算卡）
  },
  cursorTick(rx, ry, dt, ui) {
    const m = Math.hypot(rx, ry);
    if (m > 0.2) {
      const v = 950 * (uiPref('padCur') || 1) * Math.min(1, (m - 0.2) / 0.8) ** 2;
      this.cx = clamp(this.cx + rx / m * v * dt, 0, innerWidth - 2); this.cy = clamp(this.cy + ry / m * v * dt, 0, innerHeight - 2);
      this.curT = performance.now() / 1000; this.focusEl = this.fpos = null; this.cur.style.display = 'block';
      const e = document.elementFromPoint(this.cx, this.cy); if (e !== this.hoverEl) this.hover(e, this.cx, this.cy); else if (e) e.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: this.cx, clientY: this.cy }));
    } else if (this.cur.style.display === 'block' && performance.now() / 1000 - this.curT > 4) this.cur.style.display = 'none';
    this.cur.style.left = this.cx + 'px'; this.cur.style.top = this.cy + 'px';
    const f = ui && (this.fo() || (this.focusEl && !this.focusEl.isConnected && this.refocus()));
    if (f) { const r = f.getBoundingClientRect(); Object.assign(this.ring.style, { display: 'block', left: r.left - 3 + 'px', top: r.top - 3 + 'px', width: r.width + 2 + 'px', height: r.height + 2 + 'px' }); }
    else this.ring.style.display = 'none';   // 焦点元素被重画掉了先留着位置（refocus 按位置接上）
  },
  // ---- 震动：跟着镜头震动（打得越重越大）；自己掉血也震 ----
  rumbleTick() {   // 不在手柄模式也记着上一帧的值，切过来第一帧不会误震
    const s = cam.shake || 0, p = game.player, loss = p && this.lastHp != null && this.lastP === p ? (this.lastHp - p.hp) / (p.hpMax || 1) : 0; let m = 0;
    if (s > this.lastShake + 0.5) m = Math.min(1, s / 14);
    if (loss >= 0.01 && game.scene !== 'town') m = Math.max(m, 0.25 + Math.min(0.55, loss * 3));   // 中毒、灼烧这种一点点掉的不震
    this.lastShake = s; this.lastHp = p ? p.hp : null; this.lastP = p;
    if (m > 0.08 && this.on && !game.paused) this.rumble(m, 50 + m * 150);
  },
  rumble(m, ms) {
    const k = uiPref('padRumble'), v = this.gp && this.gp.vibrationActuator; if (!k || !v || !v.playEffect) return;
    const t = performance.now(); if (t < this.rmUntil && m <= this.rmM) return; this.rmUntil = t + ms; this.rmM = m;
    try { const r = v.playEffect('dual-rumble', { startDelay: 0, duration: ms, strongMagnitude: Math.min(1, m * k), weakMagnitude: Math.min(1, (m * 0.6 + 0.2) * k) }); if (r && r.catch) r.catch(() => {}); } catch (e) { /* 不支持震动 */ }
  },
};
