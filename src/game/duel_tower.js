/* =====================================================================
   91d. 闯塔：15 层单挑，每层一个打法不同的电脑对手（打法见 game/fighter_style.js，说明见 docs/TOWER.md）
   - 决斗场窗口（P 键 / 维尔·克鲁）的「闯塔」页：15 格进度、对手是谁、怎么打、弱点是什么
   - 用自己的角色，公正决斗规则（装备不影响）；赢了直接上下一层，输了原地再来，不限次数；登录不登录都能玩
   - 每 5 层是守层人，带一条特别规则；规则只改这一局的对象，不动 DUEL_CFG / AI_LEVELS
   - 星：打赢 1 星，剩一半血以上 +1，50 秒以内 +1。进度在 save.data.tower = { f: 最高层, s: { 层: 星 }, t: { 层: 最快秒数 } }，老存档没有这一项 = 从第 1 层开始
   - 决斗期间存档是停写的（net/pvp.js freeze）：赢的那一刻只改进度这一项再落盘，关掉页面也不丢
   - 不发 pvpResult 事件（那是好友决斗 / 排位的成就和上报用的）
   ===================================================================== */
const TOWER_STAR = { hp: 0.5, sec: 50 };
const TOWER_RULES = {
  burn: { name: '烈火', desc: '对手一上来就是燃斗状态：攻击 +15%、少受 10% 伤害' },
  ult: { name: '全开', desc: '双方的大招和觉醒开局就能用' },
  time: { name: '限时', desc: '75 秒内没打倒它就算输；它每掉三分之一血换一种打法', sec: 75 },
};
// [名字, 职业, 转职, 难度, 打法（数组 = 按血量换）, 场景, 开打前的话, 输了时的话, 规则]；难度是量出来的（对普通难度的剑魂 AI 胜率由 2 成爬到 7 成，见 docs/TOWER.md），不同打法 / 职业的同一个数字强弱差很多，别按数字大小排
const TOWER = [
  ['石头', 'fighter', 'brawler', 0.2, 'rush', 'ruinsDark', '别躲，站着让我打！', '再来！我还没打够。'],
  ['阿禾', 'gun', 'ranger', 1.7, 'zone', 'ruinsDark', '你走不到我跟前的。', '你离得太远啦。'],
  ['铁栅', 'fighter', 'grappler', 0.3, 'grab', 'ruinsDark', '过来，让我抱一下。', '抓到就是我的。'],
  ['白砚', 'sword', 'blade', 1.8, 'counter', 'ruinsDark', '你先请。', '你太急了。'],
  ['余烬', 'sword', 'berserker', 0.2, 'rush', 'ruins', '火已经点着了。', '烧完了，就这样？', 'burn'],
  ['小满', 'mage', 'elemental', 2, 'zone', 'ruins', '今天的天气，我说了算。', '下次记得带伞。'],
  ['雁回', 'priest', 'exorcist', 2.5, 'counter', 'ruins', '施主，请出手。', '心浮气躁。'],
  ['罗针', 'gun', 'mechanic', 1.5, 'kite', 'ruins', '你追，我的小家伙们陪你玩。', '跑步也是一门手艺。'],
  ['拾音', 'fighter', 'nenmaster', 1.1, 'zone', 'ruins', '听见风声了吗？', '风停了，你也停了。'],
  ['霜刃', 'sword', 'ghostblade', 2.6, 'counter', 'skyTower', '两把刀，你看住哪一把？', '看错了。', 'ult'],
  ['梁上客', 'fighter', 'striker', 1.3, 'rush', 'skyTower', '三招之内。', '多给了你一招。'],
  ['纸鸢', 'mage', 'witch', 2.5, 'kite', 'skyTower', '抓得到我算你赢。', '我都飞累了。'],
  ['镇岳', 'priest', 'monk', 3.1, 'counter', 'skyTower', '山不动，你动。', '撞在山上了。'],
  ['无灯', 'priest', 'avenger', 1.5, 'rush', 'skyTower', '天黑了。', '睡吧。'],
  ['守塔人', 'sword', 'asura', 2.3, ['counter', 'zone', 'rush'], 'skyHall', '前面十四个，我都教过。', '回去，从他们身上再学一遍。', 'time'],
].map(([name, cls, job, lv, st, theme, say, taunt, rule], i) => ({ n: i + 1, name, cls, job, lv, styles: Array.isArray(st) ? st : [st], theme, say, taunt, rule: rule || null }));
const tower = {
  n: 0, state: 'none', tk: 0, saved: null, res: null, kit: null, look: null, box: null, sel: 0, el: null,
  on() { return this.state !== 'none'; },
  data() { const d = save.data; if (!d) return { f: 0, s: {}, t: {} }; const T = d.tower ??= { f: 0, s: {}, t: {} }; T.s ??= {}; T.t ??= {}; return T; },
  stars() { const s = this.data().s; let n = 0; for (const k in s) n += s[k] | 0; return n; },
  open(F) { return clsOpen(F.cls) && openJobs(F.cls).includes(F.job); },
  // 没开放的职业：换成同一种打法、已经开放的鬼剑士，层数不变
  foe(n) { const F = TOWER[n - 1]; return this.open(F) ? F : { ...F, cls: 'sword', job: firstJob('sword') }; },
  why() {
    if (!game.player || game.scene !== 'town' || !save.live) return '在城镇里才能闯塔';
    if (netDuel.active() || arena.cur) return '正在决斗中';
    if (typeof coop !== 'undefined' && coop.active()) return '组队地下城中不能闯塔';
    return null;
  },
  bundles(n) { const F = this.foe(n), L = ['spr:' + F.cls, 'bg:' + F.theme]; if (this.kit) { L.push('spr:' + this.kit.cls); if (this.kit.look && this.kit.look.set) L.push(`spr:${this.kit.cls}@${this.kit.look.set}`); } return L; },
  // 从城镇进塔
  enter(n) {
    const why = this.why(); if (why) { toastMsg(why, '#ffd0a0'); return; }
    if (n > this.data().f + 1) { toastMsg('先打过前面的层', '#ffd0a0'); return; }
    if (arena.q) arena.leave();
    const K = this.kit = netDuel.kit(); this.equip = { ...inv.equip };
    { const more = aiKit(K.cls, K.job).bar.filter(id => id && !K.bar.includes(id)); K.bar = Array.from({ length: SKILL_SLOTS }, (_, i) => K.bar[i] || more.shift() || null); }   // 决斗里技能是标准等级、全都会：空着的格子补上这个转职的技能，刚转职的角色也有招可放
    menus.closeAll(); input.clearAll(); this.state = 'load'; const tk = ++this.tk;   // 加载编号：读到一半离开又进来，前一次读完就作废
    return withLoading(this.bundles(n), () => {
      if (this.state !== 'load' || tk !== this.tk) return;
      if (game.scene !== 'town' || !save.live) { this.state = 'none'; return; }
      netDuel.freeze.call(this); this.fight(n);
    });
  },
  fight(n) {
    if (save.live) { this.state = 'none'; return; }   // 存档没停写就不能开打：决斗用的等级和技能会写进存档
    menus.closeAll(); const F = this.foe(n), K = this.kit, R = F.rule && TOWER_RULES[F.rule]; this.n = n; this.F = F; this.res = null; this.closeEnd(); input.clearAll();
    duel.start({ a: K.cls, b: F.cls, ja: K.job, jb: F.job, wa: K.wt, lv: DUEL_CFG.lv, ai: F.lv, auto: false, theme: F.theme, nameA: K.name, nameB: F.name, me: { skillBar: K.bar, equip: this.equip } });
    const b = duel.b, a = duel.a; b.brain = new StyleBrain(b, F.lv, F.styles[0]); this.ph = 0;
    if (F.rule === 'burn') { b.burning = true; b.buffs.burn_mode = { t: 999, atk: 0.15, taken: -0.1 }; }
    if (F.rule === 'ult') { a.cool = {}; b.cool = {}; }
    if (R && R.sec) duel.timer = R.sec;
    duel.say(`第 ${n} 层`, 1.1); this.state = 'fight'; this.maxCombo = 0;
    if (n < TOWER.length) loadBundles(this.bundles(n + 1));   // 下一层的素材边打边读，赢了不用等
  },
  tick() {
    const b = duel.b, F = this.F; if (duel.state !== 'fight' || !b) return;
    this.maxCombo = Math.max(this.maxCombo, game.combo | 0);
    const ph = Math.min(F.styles.length - 1, Math.floor((1 - b.hp / b.hpMax) * F.styles.length));
    if (ph > this.ph && b.brain && !b.dead) { this.ph = ph; b.brain.setStyle(F.styles[ph]); const S = AI_STYLES[F.styles[ph]]; fxText('换打法：' + S.name, b.x, b.y, b.z + (b.h || 100) + 24, { col: S.col, size: 16, dur: 1.4 }); sfx.buff(); }
  },
  // 打完：算星、落盘、弹结果
  finish() {
    const n = this.n, F = this.F, r = duel.result, g = (r && r.rounds && r.rounds[0]) || { hpA: 0, time: 0 }, R = F.rule && TOWER_RULES[F.rule];
    const win = !!r && r.winner === 0 && !(R && R.sec && !duel.b.dead), full = F.rule === 'time' ? TOWER_RULES.time.sec : DUEL_CFG.time, sec = Math.max(1, Math.ceil(full - Math.max(0, duel.timer) - 0.01)), hp = Math.floor(duel.a.hp / duel.a.hpMax * 100);   // 写出来的数和给星用同一个数：49.6% 写 49%，50.4 秒写 51 秒
    const star = win ? 1 + (hp >= TOWER_STAR.hp * 100 ? 1 : 0) + (sec <= TOWER_STAR.sec ? 1 : 0) : 0, T = this.data(), first = win && n > T.f, best = win && (!T.t[n] || sec < T.t[n]);
    if (win) {
      T.f = Math.max(T.f, n); T.s[n] = Math.max(T.s[n] | 0, star); if (best) T.t[n] = sec;
      const A = achData(); if (A) { A.c.tower = Math.max(A.c.tower | 0, T.f); A.c.towerStar = Math.max(A.c.towerStar | 0, this.stars()); ACH.dirty = true; }
      try { save.persist(); } catch (e) { /* 存不进去：回城时还会再写一次 */ }
    }
    this.res = { win, star, sec, hp, first, best, combo: this.maxCombo, why: win ? '' : R && R.sec && !duel.a.dead ? `${R.sec} 秒内没打倒它` : duel.a.dead && duel.b.dead ? '同归于尽，算没过' : duel.a.dead ? '' : hp > Math.floor(duel.b.hp / duel.b.hpMax * 100) ? '' : duel.a.hp / duel.a.hpMax === duel.b.hp / duel.b.hpMax ? '时间到了，血一样多，算没过' : '时间到了，剩的血比它少' }; this.state = 'end'; this.endT = 0;
    duel.msg = win ? (n === TOWER.length ? '登顶' : `第 ${n} 层 通过`) : '再来一次'; this.showEnd();
  },
  next() { if (this.state !== 'end') return; const n = this.res.win ? Math.min(this.n + 1, TOWER.length) : this.n; if (this.res.win && this.n === TOWER.length) { this.back(); return; } this.go(n); },
  go(n) { if (this.state !== 'end') return; this.state = 'load'; const tk = ++this.tk; this.closeEnd(); return withLoading(this.bundles(n), () => { if (this.state === 'load' && tk === this.tk) this.fight(n); }); },
  drop() { this.tk++; this.closeEnd(); this.state = 'none'; this.saved = this.F = null; },
  back() {
    const S = this.saved; this.tk++; this.sel = 0; this.closeEnd(); this.state = 'none'; this.saved = null; this.F = null; game.paused = false;
    game.pvp = false; game.pvpNet = false; game.duel = null; game.timeStop = 0; game.cutin = null; game.slowmo = false; duel.state = 'none';
    ents.length = 0; projs.length = 0; fxList.length = 0; groundFx.length = 0; numList.length = 0;
    if (S) inv.quick = S.quick;
    if (save.data) return Promise.resolve(startGameNow(save.data.cls)).then(() => achMark());
  },
  closeEnd() { if (this.el) { this.el.remove(); this.el = null; } },
  showEnd() {
    const r = this.res, F = this.F, S = AI_STYLES[F.styles[this.ph] || F.styles[0]], last = this.n === TOWER.length, k = keyName('attack');
    const st = i => h('span', { class: 'twst' + (r.star > i ? ' on' : ''), style: `animation-delay:${0.15 + i * 0.14}s` }, '★');
    const line = (ok, t) => h('div', { class: ok ? 'ok' : 'no' }, (ok ? '✓ ' : '· ') + t);
    const el = this.el = h('div', { class: 'twend' + (r.win ? ' win' : ''), dataset: {} },
      h('div', { class: 'twhd' }, r.win ? (last ? '十五层全部打通' : `打赢了 ${F.name}`) : `输给了 ${F.name}`),
      r.win ? h('div', { class: 'twsts' }, st(0), st(1), st(2)) : h('div', { class: 'twsay' }, `「${F.taunt}」`),
      r.win ? h('div', { class: 'twls' }, line(true, `用时 ${r.sec} 秒${r.best ? '（新纪录）' : ''}`), line(r.hp >= TOWER_STAR.hp * 100, `剩余 ${r.hp}% 血（一半以上 +1 星）`), line(r.sec <= TOWER_STAR.sec, `${TOWER_STAR.sec} 秒以内 +1 星`), h('div', { class: 'dim' }, `最高连击 ${r.combo}`))
        : h('div', { class: 'twls' }, h('div', {}, h('b', { style: `color:${S.col}` }, S.name), '　' + S.desc), h('div', { class: 'ok' }, '怎么打：' + S.tip), r.why ? h('div', { class: 'dim' }, r.why) : null),
      h('div', { class: 'twbt' },
        h('button', { class: 'btn big', onclick: () => { sfx.click(); this.next(); } }, r.win ? (last ? '回城镇' : '下一层') : '再打一次', h('span', { class: 'kbd' }, k)),
        r.win && !last ? h('button', { class: 'btn', onclick: () => { sfx.click(); this.go(this.n); } }, '重打这层') : null,
        last && r.win ? null : h('button', { class: 'btn', onclick: () => { sfx.click(); this.back(); } }, '回城镇')));
    dom.appendChild(el); sfx[r.win ? 'clear' : 'close'] ? sfx[r.win ? 'clear' : 'close']() : 0;
  },
  /* ---------------- 开打前的对手卡（倒计时期间画在下方） ---------------- */
  drawCard(c) {
    const F = this.F; if (!F) return;
    c.save(); c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.font = '800 12px "PingFang SC","Microsoft YaHei",sans-serif'; c.lineWidth = 3; c.lineJoin = 'round'; c.strokeStyle = '#1a0806'; c.strokeText(`闯塔 第 ${this.n} 层`, WW / 2, 63); c.fillStyle = '#ffe0a0'; c.fillText(`闯塔 第 ${this.n} 层`, WW / 2, 63); c.restore();
    if ( !(duel.state === 'intro' || (duel.state === 'fight' && duel.guardT > 0))) return;
    const k = duel.state === 'intro' ? clamp(duel.t / 0.25, 0, 1) : clamp(duel.guardT / 0.3, 0, 1), S = AI_STYLES[F.styles[0]], f = '"PingFang SC","Microsoft YaHei",sans-serif', R = F.rule && TOWER_RULES[F.rule], hh = R ? 98 : 80, y = 64, f12 = `600 12px ${f}`, L = touch.on;   // 血条下面、倒计时数字上面；手机右边是技能按钮，画到左边
    c.font = f12; const w = Math.max(400, 116 + c.measureText('怎么打：' + S.tip).width, R ? 50 + c.measureText(`规则 · ${R.name}：${R.desc}`).width : 0), x = L ? (touch.hudX - 20) / 2 - w * (1 - k) : WW - w * k, tx = x + (L ? 84 : 98);
    c.save(); c.globalAlpha = k; c.fillStyle = 'rgba(12,8,12,.86)'; c.beginPath(); c.moveTo(L ? x : x + 18, y); c.lineTo(x + w, y); c.lineTo(L ? x + w - 18 : x + w, y + hh); c.lineTo(x, y + hh); c.closePath(); c.fill(); c.fillStyle = S.col; c.beginPath(); c.moveTo(L ? x : x + 18, y); c.lineTo(L ? x + 6 : x + 24, y); c.lineTo(x + 6, y + hh); c.lineTo(x, y + hh); c.closePath(); c.fill();
    const face = duelFace(duel.b); if (face) c.drawImage(face, tx - 68, y + 12, 56, 56);
    const t = (s, sx, ty, font, col) => { c.font = font; c.fillStyle = col; c.textAlign = 'left'; c.fillText(s, sx, ty); return c.measureText(s).width; };
    let nx = tx; nx += t(F.name, nx, y + 25, `900 18px ${f}`, '#fff') + 8; nx += t(CLASSES[F.cls].jobs[F.job].name, nx, y + 25, `700 12px ${f}`, '#cdbfae') + 10;
    c.font = `800 12px ${f}`; const tw = c.measureText(S.name).width + 12; c.fillStyle = S.col; c.fillRect(nx, y + 12, tw, 17); t(S.name, nx + 6, y + 25, `800 12px ${f}`, '#1a0f0a');
    t(`「${F.say}」`, tx, y + 46, `600 13px ${f}`, '#ffe8c0'); t('怎么打：' + S.tip, tx, y + 66, `600 12px ${f}`, '#a8f0b8');
    if (R) t(`规则 · ${R.name}：${R.desc}`, tx - 66, y + 87, `600 12px ${f}`, '#ff9a7a');
    c.restore();
  },
  /* ---------------- 决斗场窗口里的「闯塔」页 ---------------- */
  draw() {
    const B = this.box; if (!B) return; const T = this.data(), cur = Math.min(TOWER.length, T.f + 1); if (!this.sel || this.sel > cur) this.sel = cur;
    const F = this.foe(this.sel), S = AI_STYLES[F.styles[0]], J = CLASSES[F.cls].jobs[F.job], R = F.rule && TOWER_RULES[F.rule];
    const cells = h('div', { class: 'twcells' }, ...TOWER.map(X => { const open = X.n <= cur, s = T.s[X.n] | 0; return h('div', { class: 'twc' + (X.n === this.sel ? ' sel' : '') + (X.n <= T.f ? ' done' : open ? ' now' : ' lock') + (X.rule ? ' boss' : ''), title: open ? X.name : '先打过前面的层', onclick: () => { if (!open) return; sfx.click(); this.sel = X.n; this.draw(); } }, h('b', {}, X.n), h('i', {}, X.n <= T.f ? '★'.repeat(s) : open ? '挑战' : '')); }));
    const card = h('div', { class: 'twcard', style: `border-color:${S.col}` },
      h('div', { class: 'row', style: 'gap:.6em;align-items:baseline;flex-wrap:wrap' }, h('b', { style: 'font-size:1.25em' }, F.name), h('span', { class: 'dim' }, J.name), ...F.styles.map(k => h('span', { class: 'twtag', style: `background:${AI_STYLES[k].col}` }, AI_STYLES[k].name)), h('span', { class: 'small dim' }, ['简单', '普通', '困难'][(F.n - 1) / 5 | 0])),
      h('div', {}, `「${F.say}」`), h('div', { class: 'small' }, S.desc), h('div', { class: 'small', style: 'color:#a8f0b8' }, '怎么打：' + S.tip),
      R ? h('div', { class: 'small', style: 'color:#ff9a7a' }, `规则 · ${R.name}：${R.desc}`) : null, T.t[F.n] ? h('div', { class: 'small dim' }, `最快 ${T.t[F.n]} 秒`) : null);
    B.replaceChildren(h('div', { class: 'row', style: 'justify-content:space-between' }, h('span', {}, T.f >= TOWER.length ? '已登顶' : `打到第 ${T.f} 层`), h('span', { style: 'color:#ffd24a' }, `★ ${this.stars()} / ${TOWER.length * 3}`)), cells, card,
      h('button', { class: 'btn big', onclick: () => this.enter(this.sel) }, `挑战第 ${this.sel} 层`),
      h('div', { class: 'dueltip' }, `用自己的角色单挑，装备不影响，空着的技能格会补上本职业的技能。赢了直接上下一层，输了马上再来，不限次数。三颗星：打赢、剩一半血以上、${TOWER_STAR.sec} 秒以内。时间到了血一样多、同归于尽都算没过。`));
  },
};
/* ---- 接进决斗流程：结果画面、开打前的卡、换打法 ---- */
{ const up0 = duel.update; duel.update = function (dt) {
  if (!tower.on()) return up0.call(this, dt);
  if (this.state === 'result') { if (tower.state === 'fight') tower.finish(); tower.endT += dt; if (tower.state === 'end' && tower.endT > 1 && !menus.top() && (input.hit('attack') || input.hit('confirm'))) tower.next(); return; }
  up0.call(this, dt); tower.tick();
}; }
{ const dr0 = duel.drawOverlay; duel.drawOverlay = function (c) {
  if (!tower.on()) return dr0.call(this, c);
  const s = this.state, mt = this.msgT, md = this.msgDur; if (s === 'result') { this.state = 'ko'; this.msgT = 0; }   // 结果用自己的面板，不画“再来一局”那行字
  try { dr0.call(this, c); } finally { this.state = s; this.msgT = mt; this.msgDur = md; }
  tower.drawCard(c);
}; }
// 决斗场窗口里多出来的页（闯塔、连招练习）：{ id, name, draw(box) }，夹在「排位赛」和「练习赛」中间
const DUEL_TABS = [{ id: 'tower', name: '闯塔', draw(box) { tower.box = box; tower.draw(); } }];
{ const w0 = menus.w_duel; menus.w_duel = function (arg) {
  const el = w0.call(this, arg), bd = el && el.querySelector('.duelwin'), tabs = bd && bd.querySelector('.itabs'); if (!tabs) return el;
  const all = [...tabs.parentNode.children], panes = all.slice(all.indexOf(tabs) + 1);
  const X = DUEL_TABS.map(T => { const box = h('div', { class: 'col', style: 'gap:.55em' }); bd.appendChild(box); return { T, box, tab: h('div', { class: 'itab' }, T.name) }; });
  const show = id => { arena.xtab = id; for (const x of X) { const on = x.T.id === id; x.box.hidden = !on; x.tab.classList.toggle('on', on); if (on) x.T.draw(x.box); }
    if (id) { arena.tab = id; for (const p of panes) p.hidden = true; for (const t of tabs.children) if (!X.some(x => x.tab === t)) t.classList.remove('on'); } };
  const put = () => { const at = tabs.children[1] || null; if (!X[0].tab.parentNode) for (const x of X) tabs.insertBefore(x.tab, at); };   // 点原来的两页时整排会重画，再插回去
  tabs.addEventListener('click', e => { const t = e.target.closest('.itab'); if (!t) return; const x = X.find(q => q.tab === t); put(); show(x ? x.T.id : null); });
  put(); show(arena.xtab === undefined ? (arena.on() ? null : 'tower') : arena.xtab); return el;   // 没登录时第一次打开停在闯塔
}; }
addStyle('.twcells{display:grid;grid-template-columns:repeat(5,1fr);gap:.35em}.twc{border:.08em solid rgba(232,194,106,.35);border-radius:.25em;padding:.25em 0;text-align:center;cursor:pointer;background:rgba(0,0,0,.3);display:flex;flex-direction:column;min-height:2.7em}.twc b{font-size:1.1em}.twc i{font-style:normal;font-size:.72em;color:#ffd24a;letter-spacing:.05em}' +
  '.twc.boss{border-color:#ff7a5a}.twc.now{border-color:#ffe08a;box-shadow:0 0 .5em rgba(255,208,90,.45)}.twc.lock{opacity:.4;cursor:default}.twc.sel{background:rgba(232,194,106,.28)}.twcard{border-left:.25em solid;padding:.4em .7em;background:rgba(0,0,0,.28);display:flex;flex-direction:column;gap:.2em}' +
  '.twtag{color:#1a0f0a;font-weight:800;font-size:.8em;padding:.05em .5em;border-radius:.2em}' +
  '.twend{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);min-width:21em;padding:1em 1.4em 1.1em;background:rgba(16,11,15,.94);border:.12em solid #7a6a5a;border-radius:.4em;text-align:center;display:flex;flex-direction:column;gap:.55em;z-index:9;pointer-events:auto;animation:twin .22s ease-out}.twend.win{border-color:#f0cc80}' +
  '.twhd{font-size:1.5em;font-weight:900;color:#cfd8e0}.twend.win .twhd{color:#ffe08a}.twsts{font-size:2.6em;line-height:1;letter-spacing:.12em}.twst{display:inline-block;color:#3a3230}.twst.on{color:#ffd24a;animation:twst .32s ease-out backwards}.twsay{font-size:1.1em;color:#ffe8c0}.twls{text-align:left;font-size:.95em;line-height:1.65}.twls .ok{color:#a8f0b8}.twls .no{color:#9a9088}' +
  '.twbt{display:flex;gap:.6em;justify-content:center;margin-top:.2em}.twbt .kbd{margin-left:.5em}@keyframes twin{from{opacity:0;transform:translate(-50%,-44%)}}@keyframes twst{0%{opacity:0;transform:scale(2.4)}70%{transform:scale(.9)}}');
