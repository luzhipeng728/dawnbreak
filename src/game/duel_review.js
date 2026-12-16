/* =====================================================================
   91g. 打完告诉你这一局输在哪（说明见 docs/DUEL_AI.md）
   - 决斗里只旁听：谁用哪一招打中了谁、一套接了几招、哪一招放空以后被抓、倒地以后蹲没蹲。不改任何战斗规则
   - 结算时挑最要紧的一两条说清楚，再给一套适合现在练的连招；练习赛、闯塔当场显示，排位和好友决斗回城以后在决斗场窗口里看
   - 只看已经发生的事，不猜；好友决斗时主机把结果一起发给对方
   ===================================================================== */
const RV_HURT = new Set(['hit', 'air', 'down', 'held']);
const rvSide = () => ({ dmg: 0, sets: 0, steps: 0, best: { n: 0, pct: 0, name: '' }, by: {}, wh: 0, caught: {}, down: 0, rdy: 0, tech: 0, otg: 0 });
const review = {
  S: null, C: null, last: null, D: null,
  on() { return !!game.duel && game.pvp && !!duel.a && !!duel.b && !lab.on() && !(typeof netDuel !== 'undefined' && netDuel.role === 'guest'); },
  begin() { this.D = duel.a; if (this.on()) this.last = null; this.S = [rvSide(), rvSide()]; this.top = [0, 0]; this.C = [null, null]; this.A = [null, null]; this.ds = ['', '']; },
  name(id) { return id === 'X' ? '普攻' : SKILLS[id] ? SKILLS[id].name : '别的'; },
  // 打中一下：own 打的人，t 挨打的人，act 是哪一招（飞行物、召唤物都算放它的那一招）
  hit(own, t, dmg, id, act) {
    const k = own === duel.a ? 0 : own === duel.b ? 1 : -1; if (k < 0 || t === own || !this.S) return; const M = this.S[k], V = this.S[1 - k], c0 = this.C[1 - k];
    if (id === '<') id = c0 ? c0.seq[c0.seq.length - 1] : '';   // 被扔出去落地那一下：算在扔它的那一招上
    M.dmg += dmg; if (t._rvRdy) V.otg += dmg; if (!id) { if (c0) c0.dmg += dmg; return; } const B = M.by[id] || (M.by[id] = { n: 0, dmg: 0, act: null }); B.dmg += dmg; if (!act || B.act !== act) { B.n++; B.act = act || null; }
    const c = c0 || (this.C[1 - k] = { seq: [], acts: [], dmg: 0, hurt: false }); c.dmg += dmg; c.t = game.t; if (!act || !c.acts.includes(act)) { if (act) c.acts.push(act); if (c.seq[c.seq.length - 1] !== id) c.seq.push(id); }
    // 一套的第一下：它是不是刚放空、还没收住
    if (!c0) { const w = this.A[1 - k]; if (w && w.miss && !w.got && w.act === t._rvAct) { w.got = true; V.caught[w.id] = (V.caught[w.id] || 0) + 1; } }
    const q = this.A[k]; if (q && act === q.act) q.hit = true;
  },
  tick() {
    if (duel.state === 'ko') this.peak(); if (duel.state !== 'fight' || duel.guardT > 0 || !this.on()) return; if (this.D !== duel.a || !this.S) this.begin(); this.peak();
    [duel.a, duel.b].forEach((p, k) => {
      const a = p.st === 'act' ? p.act : null, w = this.A[k], S = this.S[k], c = this.C[k];
      p._rvAct = a;
      if (a !== (w && w.act)) this.A[k] = a && a.skill && SKILLS[a.skill] && !SKILLS[a.skill].buff && (a.hits || []).length ? { act: a, id: a.skill, end: Math.max(...a.hits.map(h => h.t1 ?? h.t0)), hit: false, miss: false } : null;
      else if (w && !w.miss && !w.hit && p.actT > w.end + 0.02 && !p.hitsDone.size && !projs.some(q => q.srcAct === a)) { w.miss = true; S.wh++; }
      if (p.st !== this.ds[k]) { if (p.st === 'down' && this.ds[k] !== 'down') { if (!p._rvDown) { S.down++; p._rvRdy = false; } p._rvDown = true; } if (p.st === 'getup') { if (p._rvDown && p.techHold && !p._pvpAutoRecover) S.tech++; p._rvDown = p._rvRdy = false; } if (p.free || p.st === 'act') p._rvDown = p._rvRdy = false; this.ds[k] = p.st; }
      if (p.st === 'down' && !p._rvRdy && p.reboundCd <= 0 && p.mp >= 1) { p._rvRdy = true; S.rdy++; }   // 蹲伏有 20 秒冷却：只算当时按得出来的
      if (c && (p.free || a || p.dead) && !RV_HURT.has(p.st) && game.t - c.t > 0.3) this.close(k);   // 霸体时挨打不硬直：隔 0.3 秒没再挨到才算断
    });
  },
  // 连击伤害按屏幕上那个计数算，和玩家看到的数字一致（它断得比「一套」晚）
  peak() { const me = game.player === duel.b ? 1 : 0, P = [duel.a, duel.b], up = (k, d) => { this.top[k] = Math.max(this.top[k], Math.min(100, d / P[1 - k].hpMax * 100)); }; up(me, game.comboDmg); up(1 - me, game.foeComboDmg); },
  close(k) { const c = this.C[k], M = this.S[1 - k], p = k ? duel.b : duel.a; this.C[k] = null; if (!c) return; const n = c.seq.length, pct = c.dmg / p.hpMax * 100; M.sets++; M.steps += n; if (pct > M.best.pct) M.best = { n, pct: Math.round(pct * 10) / 10, name: c.seq.slice(0, 6).map(id => this.name(id)).join(' → ') + (n > 6 ? ' …' : '') }; },
  // 结算：两边各一份，me = 看的人是哪一边
  pack(me) {
    if (!this.S) return null; if (!this.packed || this.packed !== this.S) { this.peak(); this.close(0); this.close(1); this.packed = this.S; } const M = this.S[me], F = this.S[1 - me], P = [duel.a, duel.b], mine = P[me], foe = P[1 - me], R = duel.result || { winner: -1 };
    const side = (s, hp, top) => { const C = Object.entries(s.caught).sort((a, b) => b[1] - a[1])[0]; return { avg: s.sets ? Math.round(s.steps / s.sets * 10) / 10 : 0, sets: s.sets, best: s.best, top: Math.round(top), wh: s.wh, caught: Object.values(s.caught).reduce((x, y) => x + y, 0), cid: C ? C[0] : '', cn: C ? C[1] : 0, down: s.down, rdy: s.rdy, tech: s.tech, otg: Math.round(s.otg / hp * 100) }; };
    const T = Object.entries(F.by).sort((a, b) => b[1].dmg - a[1].dmg)[0];
    return { win: R.winner === me, draw: R.winner < 0, cls: mine.cls, job: jobOf(mine), foe: foe.name, fj: foe.cls + ':' + (jobOf(foe) || ''), me: side(M, mine.hpMax, this.top[me]), it: side(F, foe.hpMax, this.top[1 - me]), top: T ? { id: T[0], n: T[1].n, pct: Math.round(T[1].dmg / mine.hpMax * 100) } : null };
  },
  // 一局打完：记下来；练习赛当场显示（闯塔在自己的面板里显示，排位和好友决斗回城再看）
  done() {
    this.last = this.pack(0); if (!this.last) return; const away = this.last.away = !!(netDuel.role || arena.aiFight()); if (away || tower.on() || duel.o.auto) return;
    this.el = h('div', { class: 'rvend' }, this.box(this.last)); dom.appendChild(this.el);
  },
  hide() { if (this.el) { this.el.remove(); this.el = null; } },
  // 该说的话，最要紧的在前：[标题, 怎么办]
  tips(v) {
    const L = [], m = v.me, it = v.it, nm = id => this.name(id), key = kt(` ${keyName('jump')} 键`, '跳跃键'), T = v.top;
    if (m.caught >= 2 || (m.caught && m.caught >= m.wh * 0.5)) L.push([m.caught * 9, `放空以后被抓了 ${m.caught} 次，最多的是「${nm(m.cid)}」`, '没打中的招会让你站着动不了一会儿。先用普攻碰到它，再接这一招']);
    if (m.rdy > m.tech && m.otg >= 4) L.push([m.otg * 1.6, `有 ${m.rdy - m.tech} 次倒地能蹲没蹲，躺着又挨了 ${m.otg}% 的血`, `倒地后按一下${key}，蹲着打不到你，按住可以多蹲一会儿（用一次要等 ${TECH_CD_PVP} 秒）`]);
    if (T && T.pct >= 12) L.push([T.pct * 0.8, `挨得最多的是「${nm(T.id)}」：${T.n} 次，${T.pct}% 的血`, this.dodge(T.id, v.fj)]);
    if (m.sets >= 3 && m.avg < 2 && it.avg > m.avg + 0.4) L.push([(it.avg - m.avg) * 16, `你打中以后平均只接 ${m.avg} 招，它接 ${it.avg} 招`, '打中第一下别停手，挑起来再接两招，伤害差很多']);
    return L.sort((a, b) => b[0] - a[0]).map(x => x.slice(1));
  },
  // 这一招怎么躲：逐招实测的表（content/dodge.js）
  dodge(id, fj) {
    const k = id === 'X' ? 'X:' + fj : id; if (!this.how) { this.how = {}; for (const w in DODGE_BY) for (const x of DODGE_BY[w].split(' ')) this.how[x] = w; } const H = this.how[k] || '', X = id === 'X', bs = kt(`${keyName('down')}+${keyName('jump')}`, '后跳键');
    return H.includes('y') ? '看见它起手就往上或往下走，来得及躲开' : H.includes('x') ? `看见它起手就后跳（${bs}），来得及退出去` : H.includes('j') ? '看见它起手就跳，能躲过去' :
      H.includes('s') ? (X ? '它的普攻打的是一条线：上下错开站着就打不到你，别在它正前方停下来' : '出手快，看见再躲来不及。平时和它上下错开站，别停在它正前方') : H.includes('d') ? (X ? '它的普攻只有贴身才够得着：隔开一点，等它挥空再上' : '出手快，但够不远。平时隔开一点，等它放空再上') : '范围大、出手快，看见再躲来不及。挨到以后倒地就蹲，少挨后面的';
  },
  // 给一套还没练会的，先挑宽松的。练习赛在单独的页面里（没有存档）：用自己的角色打的才知道练过哪些，用别的职业打的不推荐
  combo(v) { const me = save.key === 'dawnbreak_duel' ? duel.o && duel.o.me : save.data; if (!v || !me || me.cls !== v.cls) return null; const D = me.lab || {}, L = lab.list(v.cls, v.job).filter(c => c.start === 'stand'); return L.filter(c => !D[c.id]).sort((a, b) => b.tol - a.tol || (b.job ? 1 : 0) - (a.job ? 1 : 0))[0] || null; },
  // 面板内容（练习赛、闯塔结算、决斗场窗口共用）。go(连招 id) = 点了去练
  box(v, go) {
    const r = (t, a, b, good) => h('div', { class: 'rvr' }, h('i', {}, t), h('b', { class: good > 0 ? 'ok' : good < 0 ? 'no' : '' }, a), h('b', {}, b)), m = v.me, f = v.it, T = this.tips(v).slice(0, v.win ? 1 : 2), C = this.combo(v), cmp = (a, b) => Math.sign(a - b);
    return h('div', { class: 'rvbox' },
      h('div', { class: 'rvr rvh' }, h('i', {}, '这一局'), h('b', {}, '你'), h('b', {}, '对手')),
      r('一套平均接几招', m.avg, f.avg, cmp(m.avg, f.avg)), r('最高连击伤害', m.top + '%', f.top + '%', cmp(m.top, f.top)), r('放空被抓', m.caught + ' 次', f.caught + ' 次', cmp(f.caught, m.caught)), r('倒地 / 蹲下', m.down + ' / ' + m.tech, f.down + ' / ' + f.tech, 0),
      v.win && m.best.n > 1 ? h('div', { class: 'rvt ok' }, '打得最好的一套：', h('b', {}, m.best.name)) : null,
      ...T.map(([a, b]) => h('div', { class: 'rvt' }, h('b', {}, a), h('span', {}, b))),
      C && go ? h('button', { class: 'btn', onclick: () => { sfx.click(); go(C.id); } }, `去练一套「${C.name}」`) : C ? h('div', { class: 'dim small' }, `决斗场的「连招练习」里可以练「${C.name}」`) : null);
  },
};
/* ---- 这一下是哪一招打的：晚一会儿才炸的（定时器、地面预警、飞行物落地）按放出它的那一招算。rvE = 正在动的那个人，rvSrc = 正在跑的延时回调属于哪一招 ---- */
let rvE = null, rvSrc = null;
const rvNow = () => rvSrc || (rvE && (rvE.summon ? { skill: rvE.rvId || rvE.fromSkill || '' } : rvE.act)) || null, rvKeep = (act, fn) => function (...v) { const k = rvSrc; rvSrc = act; try { return fn.apply(this, v); } finally { rvSrc = k; } };
{ const u0 = Ent.prototype.update; Ent.prototype.update = function (dt) { if (!(this.fighter || this.summon) || !review.S || !game.duel) return u0.call(this, dt); const k = rvE; rvE = this; try { return u0.call(this, dt); } finally { rvE = k; } }; }
{ const c0 = castSkill; castSkill = function (p, id, v, key) { if (!review.S || !game.duel || !p.fighter) return c0.call(this, p, id, v, key); const tok = { skill: id }, k = rvSrc; rvSrc = tok; try { const r = c0.call(this, p, id, v, key); tok.real = p.act && p.act.skill === id ? p.act : null; return r; } finally { rvSrc = k; } }; }
{ const a0 = game.after; game.after = function (t, fn) { const act = review.S && game.duel && rvNow(); return a0.call(this, t, act ? rvKeep(act, fn) : fn); }; }
{ const t0 = telegraph; telegraph = function (o) { const g = t0(o), act = review.S && game.duel && rvNow(); if (act && g.fire) g.fire = rvKeep(act, g.fire); return g; }; }
{ const s0 = spawnProj; spawnProj = function (o) { const p = s0(o), act = p && review.S && game.duel && (rvSrc || (p.owner && p.owner.act)); if (act) { p.rvAct = act; for (const k of ['update', 'onEnd', 'onHitT', 'onGround']) if (p[k]) p[k] = rvKeep(act, p[k]); } return p; }; }
{ const s0 = summon; summon = function (owner, key, o) { const s = s0(owner, key, o); if (s && review.S && game.duel) { const a = rvE && rvE.summon ? rvNow() : rvSrc || (owner && owner.act), k = String(key).replace(/^[a-z]+_/, ''); s.rvId = (a && a.skill) || s.fromSkill || ['gm_' + k, 'g_' + k].find(x => SKILLS[x]) || ''; } return s; }; }
/* ---- 接进决斗：旁听命中、逐帧看状态、结算时打包 ---- */
let rvNest = 0;   // 命中回调里又打了一下：里面那一下自己会记，外面的要扣掉
{ const h0 = applyHit; applyHit = function (a, t, hh, opt) {
  if (!t || !t.fighter || !game.duel || !review.S || !a) return h0.call(this, a, t, hh, opt);
  const hp = t.hp, sp = opt && opt.srcProj, own = a.summon ? a.owner : a, sm = a.summon ? a : duelSumCtx, src = sp ? sp.rvAct || sp.srcAct : sm ? null : rvSrc || a.act, act = src && src.real || src, late = opt && opt.proj && !sp && !rvSrc, n0 = rvNest; rvNest = 0; const r = h0.call(this, a, t, hh, opt), all = hp - t.hp, d = all - rvNest; rvNest = n0 + Math.max(0, all);   // sm：召唤物 / 阵法打的；late：晚一会儿才炸的，不一定是手上这一招
  if (d > 0 && own && own.fighter) {
    const B = own.brain; if (B && !sm) { if (act) { act.aiHit = true; B.lastHit = act.skill; B.lastHitT = B.t; } if (B.plan) B.plan.n++; }   // 电脑接连招也靠这里知道打中没有；召唤物打中不算自己的
    if (review.on()) review.hit(own, t, d, sm ? sm.rvId || sm.fromSkill || '' : hh && hh.throwHit && late ? '<' : act ? act.skill || (act.basic && !late ? 'X' : '') : '', act);
  }
  return r;
}; }
{ const rr = duel.resetRound; duel.resetRound = function () { const r = rr.call(this); review.begin(); return r; }; }
{ const ds = duel.start; duel.start = function (o) { review.hide(); return ds.call(this, o); }; }
{ const up0 = duel.update; duel.update = function (dt) { const s0 = this.state; up0.call(this, dt); review.tick(); if (s0 !== 'result' && this.state === 'result' && review.on()) review.done(); }; }
// 闯塔的结算面板里加上这一局的对比
{ const se = tower.showEnd; tower.showEnd = function () { se.call(this); const v = review.last; if (this.el && v) v.win = !!(this.res && this.res.win), v.draw = false, this.el.insertBefore(review.box(v, id => Promise.resolve(tower.back()).then(() => lab.enter(id))), this.el.querySelector('.twbt')); }; }
// 好友决斗 / 真人排位：主机算好对方那一份，跟着结果一起发过去
{ const sd = netDuel.send; netDuel.send = function (d) { if (d && d.k === 'dend' && this.role === 'host') d.rv = review.pack(1); return sd.call(this, d); }; }
{ const ab = netDuel.abort; netDuel.abort = function (m) { if (this.state === 'fight') review.last = null; return ab.call(this, m); }; }   // 没打完就断了：没有回顾
{ const oe = netDuel.onEnd; netDuel.onEnd = function (d) { if (this.role === 'guest' && d) { const v = review.last = rvSafe(d.rv, (game.duel && game.duel.a && game.duel.a.name) || (this.peer && this.peer.name)); if (v) { v.win = d.winner === 1; v.draw = !(d.winner >= 0); } } return oe.call(this, d); }; }   // 胜负以结果为准；对方是旧版本没带回顾就没有
// 对方发来的数据只留认识的字段、该是数字的就是数字
function rvSafe(v, foe) {
  const num = x => Number.isFinite(x) ? clamp(x, 0, 9999) : 0, id = x => x === 'X' || (typeof x === 'string' && Object.prototype.hasOwnProperty.call(SKILLS, x)) ? x : '', p = game.player || {}; if (!v || typeof v !== 'object') return null;
  const side = s => { s = s && typeof s === 'object' ? s : {}; const b = s.best && typeof s.best === 'object' ? s.best : {}; return { avg: num(s.avg), sets: num(s.sets), best: { n: num(b.n), pct: num(b.pct), name: String(b.name || '').slice(0, 80) }, top: num(s.top), wh: num(s.wh), caught: num(s.caught), cid: id(s.cid), cn: num(s.cn), down: num(s.down), rdy: num(s.rdy), tech: num(s.tech), otg: num(s.otg) }; };
  return { away: true, win: !!v.win, draw: !!v.draw, cls: p.cls, job: game.job || null, foe: String(foe || '').slice(0, 24), fj: String(v.fj || '').slice(0, 40), me: side(v.me), it: side(v.it), top: v.top && id(v.top.id) ? { id: id(v.top.id), n: num(v.top.n), pct: num(v.top.pct) } : null };
}
// 排位 / 好友决斗打完马上回城：回城以后提一句，决斗场窗口里能看
bus.on('sceneEnter', () => { const v = review.last; if (!v || v.told || game.scene !== 'town' || !v.away) return; v.told = true; chatSys(`刚才和 ${v.foe} 这一局的回顾在决斗场窗口里：${kt(`按 ${keyName('pvp')} 打开`, '点「决斗」打开')}`); });
{ const w0 = menus.w_duel; menus.w_duel = function (arg) {
  const el = w0.call(this, arg), bd = el && el.querySelector('.duelwin'), v = review.last; if (!bd || !v) return el;
  const box = h('div', {}), t = h('div', { class: 'rvlast', onclick: () => { sfx.click(); box.hidden = !box.hidden; } }, `上一局：${v.draw ? '和' : v.win ? '赢了' : '输给了'} ${v.foe}${v.draw ? ' 打平' : ''}`, h('span', {}, '看回顾'));
  box.hidden = !v.away || !!v.seen; v.seen = true; box.append(review.box(v, id => { this.close('duel'); lab.enter(id); })); bd.insertBefore(box, bd.children[1] || null); bd.insertBefore(t, box); return el;
}; }
addStyle('.rvbox{display:flex;flex-direction:column;gap:.3em;text-align:left;font-size:.92em;border-top:.06em solid rgba(232,194,106,.3);padding-top:.5em}.rvr{display:grid;grid-template-columns:1fr 5em 5em;gap:.4em;align-items:baseline}.rvr i{font-style:normal;color:#b8aa98}.rvr b{text-align:center;font-weight:700}.rvh{font-size:.85em}.rvh b{color:#b8aa98;font-weight:400}.rvr b.ok{color:#a8f0b8}.rvr b.no{color:#ffa08a}' +
  '.rvt{display:flex;flex-direction:column;gap:.1em;background:rgba(255,150,90,.1);border-left:.2em solid #ff9a5a;padding:.35em .6em;line-height:1.5}.rvt b{color:#ffd0a8}.rvt span{color:#e8dcc8}.rvt.ok{display:block;background:rgba(120,220,150,.1);border-color:#7ad890}.rvt.ok b{color:#c8f5d0}.rvbox .btn{align-self:flex-start}' +
  '.rvend .rvt,.twend .rvt{max-width:27em}.rvend,.twend{max-height:calc(100% - .6em);overflow-y:auto;box-sizing:border-box}.twend .twbt{position:sticky;bottom:-1.1em;background:rgba(16,11,15,.96);padding:.5em 0;margin-bottom:-.5em}.rvend{position:absolute;left:50%;top:54%;transform:translateX(-50%);min-width:21em;padding:.5em 1.2em .8em;background:rgba(16,11,15,.92);border:.1em solid #7a6a5a;border-radius:.4em;z-index:8;pointer-events:auto}.rvend .rvbox{border-top:0;padding-top:0}.rvlast{cursor:pointer;display:flex;justify-content:space-between;font-size:.9em;background:rgba(0,0,0,.28);border:.06em solid rgba(232,194,106,.3);border-radius:.25em;padding:.3em .6em}.rvlast span{color:#ffd24a}');
