/* =====================================================================
   新手引导（docs/NEWBIE.md）：边玩边学，不看说明书
   coach    情境提示：用得上的那一刻才出现一句话（≤ 8 个字左右），做对了打个勾就不再出现；同一条最多出现 3 次
   gearup   捡到比身上好的装备：清完房 / 回城时弹一张小卡片，点一下直接换上
   nbShow   菜单按等级逐步出现（快捷键一直能用）
   “新手” = 这个账号里最高的角色还不到 15 级；老玩家开新角色不再教一遍。设置 → 画面 里都能关
   ===================================================================== */
const NB_LV = 15;
const nbTop = { t: -1e9, v: 1 };
function nbNew() {
  const now = performance.now();
  if (now - nbTop.t > 1000) { nbTop.t = now; nbTop.v = Math.max(1, ...(save.chars || []).map(c => (c && c.lvl) || 1)); }
  return Math.max(nbTop.v, game.lvl || 1) < NB_LV;
}

/* ---- 菜单按等级出现 ---- */
const NB_MENU = { achieve: 3, cash: 3, codex: 5, guild: 10, auction: 10, rank: 10, pvp: 10, abyss: NB_LV, raid: NB_LV, fate: FATE.minLv };
const nbGuild = () => { const g = typeof GD !== 'undefined' && GD.data; return !!g && !!(g.guild || (g.invites || []).length); };   // 已经进了公会 / 有人邀请：不管几级都要看得到
const nbShow = id => !NB_MENU[id] || id === 'guild' && nbGuild() || game.lvl >= NB_MENU[id] || uiPref('menuAll') || !nbNew();
bus.on('levelUp', e => {
  if (uiPref('menuAll') || (save.chars || []).some((c, i) => i !== save.cur && c && c.lvl >= NB_LV) || e.lvl > NB_LV) return;
  const L = Object.keys(NB_MENU).filter(id => NB_MENU[id] === e.lvl && (MENUBAR.some(b => b[0] === id) || SX_BAR.some(b => b[0] === id) && socialOn()));
  if (!L.length) return;
  const name = id => (MENUBAR.find(b => b[0] === id) || SX_BAR.find(b => b[0] === id))[1];
  game.after(1.6, () => toastMsg('菜单里多了：' + L.map(name).join('、'), '#8ae0ff'));
  for (const id of L) for (const b of [menubar.btns[id], sxbar.btns[id]]) if (b) { b.classList.add('nbnew'); setTimeout(() => b.classList.remove('nbnew'), 12000); }
});

addStyle(`
#coach{position:absolute;left:50%;bottom:calc(var(--u) * 152px);transform:translateX(-50%);z-index:3;pointer-events:none;display:flex;align-items:center;gap:.4em;padding:.34em 1em;border-radius:.6em;background:rgba(14,10,8,.84);border:.1em solid #e8c26a;color:#fff3d0;font-size:1.5em;font-weight:800;white-space:nowrap;box-shadow:0 .15em .6em rgba(0,0,0,.6);animation:coachin .22s ease-out}
#coach[hidden]{display:none}
#coach kbd{font-family:inherit;font-weight:900;color:#2a1a08;background:linear-gradient(#fff6dc,#e2c48a);border-radius:.28em;padding:.02em .45em;box-shadow:0 .14em 0 #8a6a3a;min-width:1.1em;text-align:center}
#coach em{font-style:normal;color:#ffd23a}
#coach img{width:1.5em;height:1.5em;border-radius:.2em}
#coach.ok{border-color:#7aff8a;color:#caffd0}
#coach.ok::after{content:'✓';color:#7aff8a;font-weight:900}
@keyframes coachin{from{opacity:0;transform:translateX(-50%) translateY(.5em)}}
body.touchui #coach{bottom:auto;top:calc(var(--u) * 190px);font-size:1.35em}
#touch .tbtn.cohl{animation:cohl .7s ease-in-out infinite alternate;z-index:5}
@keyframes cohl{from{box-shadow:0 0 0 2px rgba(255,210,58,.5)}to{box-shadow:0 0 0 5px #ffd23a,0 0 18px #ffd23a}}
#qguide button.cohl,#menubar button.nbnew,#sxbar button.nbnew{animation:cohl .7s ease-in-out infinite alternate}
#gearup{position:absolute;right:calc(var(--u) * 12px);bottom:calc(var(--u) * 330px);z-index:3;display:flex;gap:.6em;align-items:center;padding:.5em .7em;border-radius:.5em;background:rgba(18,13,9,.94);border:.1em solid #4fbf5c;color:#f0dcb0;box-shadow:0 .2em .8em rgba(0,0,0,.6);animation:gearin .25s ease-out}
@keyframes gearin{from{opacity:0;transform:translateX(1.5em)}}
#gearup .ic{width:2.8em;height:2.8em;flex:none}#gearup .ic img{width:100%;height:100%}
#gearup b{display:block;white-space:nowrap}#gearup .up{color:#5dff6a;font-weight:800;font-size:.9em;white-space:nowrap}
#gearup .acts{display:flex;flex-direction:column;gap:.25em}
body.touchui #gearup{right:auto;left:50%;transform:translateX(-50%);bottom:auto;top:calc(var(--u) * 190px);animation:none}
body.touchui #gearup .btn{min-height:30px}
`);

/* ---- 情境提示 ----
   { id, scene: 'town' | 'dungeon'（缺省都行）, txt(p) 文字：{动作名} 会变成按键帽、[技能名] 会标黄, when(p) 该不该出现, done(c) 学会了没有, mark(p) 高亮哪里, dur 最多显示几秒, n 最多出现几次 }
   mark：{ slot } 技能栏第几格 · { quick } 药水第几格 · { btn } 手机按钮 data-id · { el } 选择器 */
const coachFoes = r => { const p = game.player; return ents.filter(e => e.team === 'e' && !e.dead && !e.remove && !rrProp(e) && !(e.def_ && e.def_.msObj) && Math.abs(e.x - p.x) < r); };
const coachDanger = p => groundFx.some(g => g.fire && g.kind !== 'line' && g.r && g.t < g.dur * 0.85 && Math.hypot(g.x - p.x, (g.y - p.y) / GR) < g.r + 6);
const coachSkill = p => game.skillBar.findIndex((id, i) => id && i < 10 && SKILLS[id] && !SKILLS[id].passive && !SKILLS[id].buff && (game.skillLv[id] || 0) > 0 && (p.cool[id] || 0) <= 0 && p.mp >= (SKILLS[id].mp || 0));
const coachSkSlot = p => { const i = coachSkill(p); return i >= 0 ? i : Math.max(0, game.skillBar.findIndex(id => id && SKILLS[id] && !SKILLS[id].passive)); };
const coachNear = () => { const n = guide.cur && guide.cur.next; return !!(n && n.final && Math.abs(n.x - game.player.x) < 620); };   // 要找的人就在画面里
const coachPot = re => inv.quick.findIndex(k => k && re.test(k) && inv.count(k) > 0);
const coachSlot = i => ({ slot: i, btn: i < 10 ? 'k' + i : 'slide' });
const coachSkName = i => { const S = SKILLS[game.skillBar[i]]; return S ? S.name : ''; };
const coachDoor = () => { const dg = game.dungeon; if (!dg || !dg.doorsOpen || !dg.room) return null; const L = Object.keys(dg.room.doors), un = L.find(d => !dg.room.doors[d].visited); return dg.layout.hideBoss ? un || null : bot.route(dg) || un || null; };   // 通往领主房的那扇门
const COACH = [
  { id: 'step', scene: 'dungeon', dur: 2.2, txt: () => kt('{down}+{jump} 躲开红圈', '点「后跳」躲开'), mark: () => ({ btn: 'bs' }), when: p => p.st !== 'down' && coachDanger(p), done: c => c.ev.step > c.t0 },
  { id: 'getup', scene: 'dungeon', dur: 2, txt: () => kt('倒地了：{jump} 起身', '倒地了：点「跳跃」'), mark: () => ({ btn: 'jump' }), when: p => p.st === 'down' && !(p.reboundCd > 0), done: c => c.ev.tech > c.t0 },
  { id: 'pot', scene: 'dungeon', dur: 8, txt: () => kt(`{i${coachPot(/^hp/)}} 喝药回血`, '点「HP」喝药'), mark: () => ({ quick: coachPot(/^hp/), sel: '#touch .pot.hp' }), when: p => p.hp < p.hpMax * 0.45 && inv.potCd <= 0 && coachPot(/^hp/) >= 0, done: c => c.ev.item > c.t0 },
  { id: 'mp', scene: 'dungeon', dur: 6, txt: () => kt(`{i${coachPot(/^mp/)}} 喝药回魔`, '点「MP」回魔'), mark: () => ({ quick: coachPot(/^mp/), sel: '#touch .pot.mp' }), when: p => p.mp < p.mpMax * 0.2 && inv.potCd <= 0 && coachPot(/^mp/) >= 0, done: c => c.ev.item > c.t0 },
  { id: 'align', scene: 'dungeon', dur: 5, txt: () => kt('打空了：{up}{down} 站到一条线', '打空了：上下对齐再打'), mark: () => ({ btn: 'atk' }), when: () => coach.whiff >= 2, done: c => c.ev.hit > c.t0 },
  { id: 'new', scene: 'dungeon', dur: 9, n: 99, txt: () => { const i = coach.freshSlot(); return kt(`新技能 [${coachSkName(i)}] {s${i}}`, `新技能 [${coachSkName(i)}]`); }, mark: () => coachSlot(coach.freshSlot()), when: p => coach.freshSlot() >= 0 && coachFoes(320).length > 0, done: c => c.ev.skill > c.t0 && c.ev.skId === c.arg, arg: () => game.skillBar[coach.freshSlot()], end() { coach.fresh.shift(); } },
  { id: 'skill', scene: 'dungeon', dur: 7, txt: p => { const i = coachSkSlot(p); return kt(`{s${i}} 放 [${coachSkName(i)}]`, `点亮着的键放 [${coachSkName(i)}]`); }, mark: p => coachSlot(coachSkSlot(p)), when: p => game.t - coach.ev.skill > 8 && coachFoes(220).length > 0 && coachSkill(p) >= 0, done: c => c.ev.skill > c.t0 },
  { id: 'attack', scene: 'dungeon', dur: 7, txt: () => kt('靠近了按 {attack}', '靠近了按住攻击键'), mark: () => ({ btn: 'atk' }), when: () => game.t - coach.ev.hit > 6 && coachFoes(200).length > 0, done: c => c.ev.hit > c.t0 },
  { id: 'door', scene: 'dungeon', dur: 12, n: 99, keep: 1, txt: () => `往${{ left: '左边', right: '右边', up: '上面', down: '下面' }[coachDoor()] || '发光'}的门走`, mark: () => ({ door: coachDoor() }), when: () => (coach.idle > 3.5 || coach.doorT > 8) && !!coachDoor(), done: () => !!(game.dungeon && game.dungeon.transition) },
  { id: 'run', dur: 6, txt: () => kt('双击 {right} 跑起来', '摇杆推到底 = 跑'), when: p => coach.walkT > 1.6 && !coachFoes(400).length, done: c => c.ev.run > c.t0 },
  { id: 'walk', dur: 12, txt: () => kt('{left}{up}{down}{right} 走一走', '左半边按住拖动 = 走'), when: () => true, done: c => c.moved - c.m0 > 160 },
  { id: 'talk', scene: 'town', dur: 8, txt: () => kt('{attack} 和他说话', '点「攻击键」说话'), mark: () => ({ btn: 'atk' }), when: () => world && world.near && guide.cur && guide.cur.T && guide.cur.T.npc === world.near.npc.id, done: c => c.ev.talk > c.t0 },
  { id: 'auto', scene: 'town', dur: 10, txt: () => kt('点左上角的「自动前往」', '点「自动前往」'), mark: () => ({ sel: '#qguide button' }), when: () => !guide.auto && guide.el && !guide.el.hidden && !!guide.el.querySelector('button') && !coachNear(), done: () => guide.auto },
  { id: 'goto', scene: 'town', dur: 8, txt: () => '走到箭头下面', when: () => coachNear() && coach.idle > 1.5 && !world.near, done: () => !!world.near },
  // 只给开场小剧情用（content/prologue.js 直接点名）
  { id: 'cage', only: 1, txt: () => kt('{attack} 砸开笼子', '按住攻击键砸开笼子'), mark: () => ({ btn: 'atk' }) },
  { id: 'spot', only: 1, txt: () => kt('{left}{up}{down}{right} 走到光圈里', '左半边按住拖动，走到光圈里') },
];
const coach = {
  el: null, cur: null, shown: {}, cool: {}, ev: { hit: -9, skill: -9, item: -9, step: -9, tech: -9, run: -9, talk: -9 }, fresh: [], whiff: 0, idle: 0, doorT: 0, walkT: 0, moved: 0, gap: 0, forced: false, last: null,
  learnt: id => !!(uiPref('coachDone') || {})[id],
  learn(id) { if (!this.learnt(id)) setPref('coachDone', { ...uiPref('coachDone'), [id]: 1 }); },
  reset() { setPref('coachDone', {}); setPref('coach', true); this.shown = {}; this.cool = {}; this.gap = 0; },
  // 刚学会、已经摆上技能栏、还没提示过怎么放的技能
  freshSlot() { while (this.fresh.length && !(game.skillBar.indexOf(this.fresh[0]) >= 0)) this.fresh.shift(); return this.fresh.length ? game.skillBar.indexOf(this.fresh[0]) : -1; },
  // 开场小剧情：点名要哪条，一直显示到剧情自己说“好了”
  ask(id) { const T = COACH.find(x => x.id === id); if (!T) return; this.forced = true; this.show(T); },
  good() { if (this.cur) this.finish(); this.forced = false; },
  clear() { this.forced = false; this.hide(); },
  show(T) {
    if (!this.el) { this.el = h('div', { id: 'coach', hidden: '' }); dom.append(this.el); }
    this.cur = { T, t0: game.t, at: performance.now(), ev: this.ev, m0: this.moved, get moved() { return coach.moved; }, arg: T.arg ? T.arg() : null }; this.okT = 0; this.sig = null;
    this.paint(); this.el.hidden = false; this.el.classList.remove('ok'); this.el.style.animation = 'none'; void this.el.offsetWidth; this.el.style.animation = '';
  },
  paint() {
    const p = game.player, T = this.cur.T, s = T.txt(p); if (s === this.sig) return; this.sig = s;
    const m = T.mark ? T.mark(p) : null, id = m && m.slot >= 0 && game.skillBar[m.slot];
    this.el.replaceChildren(...(id ? [h('img', { src: skillIconSrc(id, 48) })] : []), ...s.split(/(\{\w+\}|\[[^\]]+\])/).filter(Boolean).map(w => w[0] === '{' ? h('kbd', {}, keyName(w.slice(1, -1))) : w[0] === '[' ? h('em', {}, w.slice(1, -1)) : h('span', {}, w)));
    this.mark(m);
  },
  mark(m) {
    this.m = m; for (const b of document.querySelectorAll('.cohl')) b.classList.remove('cohl');
    if (!m) return; const b = touch.on && m.btn ? document.querySelector(`#touch .tbtn[data-id="${m.btn}"]`) : m.sel ? document.querySelector(m.sel) : null; if (b) b.classList.add('cohl');
  },
  finish() { const T = this.cur.T; if (T.id !== 'new' && !T.keep) this.learn(T.id); if (T.id === 'spot') this.learn('walk'); if (T.end) T.end(); this.cur = null; this.mark(null); this.okT = performance.now() + 700; this.el.classList.add('ok'); this.gap = performance.now() + 1500; },
  hide() { this.cur = null; this.okT = 0; this.mark(null); if (this.el) this.el.hidden = true; },
  // 没学会就到时间了：过一会儿再说，说够次数就算了
  drop() { const T = this.cur.T; if (T.end) T.end(); const n = this.shown[T.id] = (this.shown[T.id] || 0) + 1; this.cool[T.id] = performance.now() + 15000; if (n >= (T.n || 3)) this.learn(T.id); this.gap = performance.now() + 2500; this.hide(); },
  ok() {
    const dg = game.dungeon; if (!game.player || game.duel || game.pvp || game.cutin || (game.scene !== 'town' && game.scene !== 'dungeon') || !ui.panelOn() || menus.modal() || menus.top() || document.querySelector('#achpop > *')) return false;   // 开着窗口、成就提示还在时先不说
    if (gearup.cur || game.scene === 'town' && world && world.banner && !this.forced) return false;   // 地名大字、好装备卡片先过去
    return game.scene !== 'dungeon' || !!dg && !dg.raid && !dg.transition && dg.state === 'play' && !dg.combatLocked;
  },
  tick() {
    const p = game.player, now = performance.now(), t = game.t; if (!p) { if (this.cur) this.hide(); return; }
    const dt = clamp(t - (this.lt ?? t), 0, 0.1); this.lt = t;
    // 记下玩家做了什么
    const mv = this.lx == null ? 0 : Math.hypot(p.x - this.lx, p.y - this.ly); this.lx = p.x; this.ly = p.y; if (mv < 60) this.moved += mv;
    const E = this.ev; if (p.st === 'run') E.run = t; if (p.tech && p.st === 'getup') E.tech = t; if (p.act && p.act.name === 'back') E.step = t;
    this.walkT = p.st === 'walk' ? this.walkT + dt : 0; this.idle = p.st === 'idle' ? this.idle + dt : 0; this.doorT = game.dungeon && game.dungeon.doorsOpen ? this.doorT + dt : 0;
    if (game.scene === 'dungeon' && input.hit('attack') && !this.atkDn) { const F = coachFoes(130); if (F.length && t - E.hit > 0.8 && !F.some(e => Math.abs(e.y - p.y) < 22)) this.whiff++; } this.atkDn = input.hit('attack');
    if (this.cur && this.cur.T.done && !this.forced && this.cur.T.done(this.cur)) this.finish();
    if (this.okT && now > this.okT) { this.okT = 0; if (!this.cur) this.el.hidden = true; }
    const ok = this.ok() && (this.forced || uiPref('coach') !== false && nbNew());
    if (!ok) { if (this.cur && !this.forced) this.hide(); else if (this.el && this.cur) this.el.hidden = true; return; }
    if (this.cur) { this.el.hidden = false; this.paint(); if (!this.forced && (now - this.cur.at > this.cur.T.dur * 1000 || this.cur.T.scene && this.cur.T.scene !== game.scene)) this.drop(); return; }
    if (this.forced || prologue.on || now < this.gap || this.okT) return;
    for (const T of COACH) if (!T.only && (!T.scene || T.scene === game.scene) && !this.learnt(T.id) && !(this.cool[T.id] > now) && T.when(p)) { this.show(T); break; }
  },
  // 该走的那扇门上面画个箭头，门在画面外就贴着屏幕边指过去
  drawDoor(c, dir) {
    const W = game.room.x1, [dx, dy, up] = { left: [14, DEPTH / 2, 130], right: [W - 14, DEPTH / 2, 130], up: [W / 2, 0, 34], down: [W / 2, DEPTH, 100] }[dir];
    const X0 = sx(dx) * 2, X = clamp(X0, 90, 1830), k = 0.5 + 0.5 * Math.sin(performance.now() / 180), a = X0 < 90 - 60 ? Math.PI / 2 : X0 > 1830 + 60 ? -Math.PI / 2 : 0, Y = (sy(dy, 0) - up) * 2 - (a ? 40 : 0);
    c.save(); c.translate(X, Y); c.rotate(a); c.translate(0, -18 * k); c.fillStyle = '#ffd23a'; c.strokeStyle = '#3a2208'; c.lineWidth = 6; c.lineJoin = 'round'; c.beginPath(); c.moveTo(0, 0); c.lineTo(-30, -38); c.lineTo(-12, -38); c.lineTo(-12, -78); c.lineTo(12, -78); c.lineTo(12, -38); c.lineTo(30, -38); c.closePath(); c.stroke(); c.fill(); c.restore();
  },
  // 电脑端：技能栏 / 药水格子上画一圈呼吸的金框
  draw(c) {
    const m = this.m; if (m && m.door && this.el && !this.el.hidden && game.dungeon && game.room) return this.drawDoor(c, m.door); if (!m || touch.on || !this.el || this.el.hidden) return;
    const R = m.slot >= 0 ? hudSkillRect(m.slot) : m.quick >= 0 ? hudQuickRect(m.quick) : null; if (!R) return;
    const k = 0.5 + 0.5 * Math.sin(performance.now() / 160); c.save(); c.strokeStyle = '#ffd23a'; c.lineWidth = 4; c.globalAlpha = 0.55 + 0.45 * k; c.shadowColor = '#ffd23a'; c.shadowBlur = 14; c.strokeRect(R.x - 4 - k * 2, R.y - 4 - k * 2, R.s + 8 + k * 4, R.s + 8 + k * 4); c.restore();
  },
};
bus.on('playerHit', () => { coach.ev.hit = game.t; coach.whiff = 0; });
bus.on('skillUse', e => { coach.ev.skill = game.t; coach.ev.skId = e.id; const i = coach.fresh.indexOf(e.id); if (i >= 0 && !(coach.cur && coach.cur.T.id === 'new')) coach.fresh.splice(i, 1); });
bus.on('itemUse', () => { coach.ev.item = game.t; });
bus.on('npcTalk', () => { coach.ev.talk = game.t; });
for (const ev of ['sceneEnter', 'dungeonEnter', 'roomEnter']) bus.on(ev, () => { coach.lx = null; coach.whiff = 0; coach.walkT = coach.idle = coach.doorT = 0; });
/* ---- 说明窗口：先放“会这几个就能玩”，完整的按键表收在下面（老玩家直接展开） ---- */
addStyle(`
.helptop{display:grid;grid-template-columns:repeat(4,1fr);gap:.5em}.helptop>div{display:flex;flex-direction:column;align-items:center;gap:.3em;padding:.55em .3em;border:.08em solid #5a4830;border-radius:.45em;background:rgba(255,230,170,.05);text-align:center}
.helptop .k{min-height:1.9em;display:flex;gap:.2em;align-items:center}.helptop kbd{font-family:inherit;font-weight:900;font-size:1.05em;color:#2a1a08;background:linear-gradient(#fff6dc,#e2c48a);border-radius:.28em;padding:.05em .45em;box-shadow:0 .14em 0 #8a6a3a}
.helptop b{color:#ffe070}.helpall{margin-top:.7em}.helpall>summary{cursor:pointer;color:#e8c26a;font-weight:900;padding:.3em 0}.helpact{display:flex;gap:.6em;margin-top:.7em}
`);
function helpWrap(body) {
  const K = a => h('kbd', {}, keyNamePc(a)), T = s => h('kbd', {}, s);
  const L = onTouch() ? [[T('左半边拖动'), '走路'], [T('推到底'), '跑'], [T('攻击键'), '打 / 说话 / 捡东西'], [T('跳跃'), '跳'], [T('后跳'), '躲开红圈'], [T('圆键'), '放技能'], [T('HP / MP'), '喝药'], [T('菜单'), '别的都在这里']]
    : [[[K('left'), K('up'), K('down'), K('right')], '走路'], [['双击', K('right')], '跑'], [K('attack'), '打 / 说话 / 捡东西'], [K('jump'), '跳'], [[K('down'), '+', K('jump')], '往后跳，躲开红圈'], [[K('s0'), K('s1'), K('s2'), '…'], '放技能'], [[K('i0'), K('i1')], '喝药'], [[K('inv'), K('skills')], '物品 / 技能']];
  const town = game.scene === 'town' && !game.duel;
  return h('div', {}, h('div', { class: 'small gold', style: 'margin-bottom:.4em' }, '会这几个就能玩'),
    h('div', { class: 'helptop' }, L.map(([k, t]) => h('div', {}, h('div', { class: 'k' }, k), h('b', {}, t)))),
    h('details', { class: 'helpall', ...(nbNew() ? {} : { open: '' }) }, h('summary', {}, '全部按键和技巧'), body),
    h('div', { class: 'helpact' }, town ? h('button', { class: 'btn', 'data-help': 'prologue', onclick: () => { menus.closeAll(); sfx.click(); prologue.start(false); } }, '再看一遍开场') : null,
      nbNew() ? h('button', { class: 'btn', 'data-help': 'coach', onclick: () => { coach.reset(); sfx.click(); toastMsg('新手提示会重新出现', '#8aff9a'); } }, '重新显示新手提示') : null));
}
bus.on('charLeave', () => { coach.fresh.length = 0; coach.hide(); });

/* ---- 好装备提示：只看刚到手的，一次一张卡片 ---- */
const gearup = {
  el: null, q: [], cur: null, t: 0, until: 0,
  push(it) { if (it && it.kind === 'equip' && uiPref('gearCard') !== false && !this.q.includes(it)) this.q.push(it); if (this.q.length > 60) this.q.shift(); },
  ok() { const dg = game.dungeon; if (!game.player || game.duel || !ui.panelOn() || menus.modal() || menus.top()) return false; return game.scene === 'town' || game.scene === 'dungeon' && !!dg && !dg.raid && dg.doorsOpen && dg.room.cleared && !dg.transition && dg.state === 'play' && !game.player.dead; },
  // 会拆掉套装效果的不劝；老玩家的门槛高一些（强 3% 以上才提）
  better(it) { if (!inv.items.includes(it) || !inv.canWear(it, true)) return null; const C = equipCompare(it); return C && C.v === 'up' && C.total > (nbNew() ? 0.01 : 0.03) && !C.broken && !(C.lost && C.lost.length) ? C : null; },
  tick() {
    const now = performance.now(); if (now - this.t < 250) return; this.t = now;
    if (this.cur && (!this.ok() || now > this.until || !this.better(this.cur))) { if (now > this.until) this.drop(this.cur); this.close(); }
    if (this.cur || !this.q.length || !this.ok()) return;
    // 等级还差一点的先留着，升级后再提醒；别的不如身上的就不用管了
    this.q = this.q.filter(it => inv.items.includes(it) && (it.lvl > game.lvl ? it.lvl <= game.lvl + 3 : !!this.better(it)));
    let best = null, bt = 0; for (const it of this.q) { const C = this.better(it); if (C && C.total > bt) { best = it; bt = C.total; } }
    if (best) this.open(best, bt);
  },
  drop(it) { const i = this.q.indexOf(it); if (i >= 0) this.q.splice(i, 1); },
  open(it, gain) {
    this.cur = it; this.until = performance.now() + 20000; const old = inv.equip[it.slot];
    this.el = h('div', { id: 'gearup' }, h('div', { class: 'ic' }, h('img', { src: itemIconSrc(it, 64) })),
      h('div', {}, h('b', { style: `color:${RARITY[it.rar || 0].col}` }, it.name), h('div', { class: 'up' }, old ? `▲ 比身上的强 ${Math.max(1, Math.round(gain * 100))}%` : '▲ 这个部位还空着')),
      h('div', { class: 'acts' }, h('button', { class: 'btn', 'data-gear': 'wear', onclick: e => { e.currentTarget.blur(); this.wear(); } }, '换上'), h('button', { class: 'btn sm', 'data-gear': 'no', onclick: e => { e.currentTarget.blur(); sfx.click(); this.drop(it); this.close(); } }, '先不换')));
    dom.append(this.el); sfx.click();
  },
  wear() { const it = this.cur; this.drop(it); this.close(); if (it && inv.wear(it)) { save.write(); toastMsg(`换上了 ${it.name}`, RARITY[it.rar || 0].col, 'log'); } },
  close() { if (this.el) this.el.remove(); this.el = null; this.cur = null; },
};
for (const ev of ['pickup', 'gotItem']) bus.on(ev, e => gearup.push(e.item));   // 捡到的 / 奖励 / 买的 / 换的；从仓库取出、邮件退回的不算
bus.on('charLeave', () => { gearup.q.length = 0; gearup.close(); });
{ const draw0 = ui.draw; ui.draw = function () { draw0.apply(this, arguments); coach.tick(); gearup.tick(); if (coach.m) { uctx.setTransform(uiScale, 0, 0, uiScale, 0, 0); coach.draw(uctx); } }; }
