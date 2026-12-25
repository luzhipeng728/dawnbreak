/* =====================================================================
   91f. 电脑对手的连招：照连招表（content/combos.js）按键，和人一样看打没打中再接下一招（说明见 docs/DUEL_AI.md）
   - 一套连招有五个接入点：从头打（stand）；普攻已经打中第 n 下，从第 n+1 下接（hit）；刚打中的正好是表里的某一招，从它后面接（after）；对手被挑起来了，从挑空那一招的后面接（air）；对手躺着（down）
   - 只按虚拟手柄，不改任何战斗规则；接不接得上看真的距离、冷却、蓝和对手能不能动
   - 难度决定：多大概率想到用连招（plan）、手慢多少秒（late）、每一步失误的概率（slip）、最多接几步（steps）、多难的连招会打（tol，毫秒）、第一下没打中还会不会愣着往下按（blind）
   - 还管三件事：对手放空了冲上去（punish）；对手霸体时改用抓取，抓不了就退开；离得近又没打中人的时候，不裸放起手慢的招
   ===================================================================== */
const AI_HURT = new Set(['hit', 'air', 'down', 'held']), AI_COMBO_T = {}, AI_LEAD = {};
const aiIsX = s => s === 'X' || s === 'dX' || s === 'dashX';
function aiCombos(cls, job) {
  const key = cls + ':' + (job || ''); if (AI_COMBO_T[key]) return AI_COMBO_T[key];
  const L = [];
  for (const C of COMBO_LAB) {
    if (C.cls !== cls || (C.job && C.job !== job)) continue;
    L.push({ C, st: C.steps, on: C.start, at: 0 });
    C.steps.forEach((s, i) => { const S = SKILLS[s]; if (i < C.steps.length - 1 && S && S.ai && S.ai.kind === 'launch') L.push({ C, st: C.steps.slice(i + 1), on: 'air', at: i + 1 }); });
  }
  return AI_COMBO_T[key] = L;
}
Object.assign(FighterBrain.prototype, {
  // 现在能接哪一套：返回一份计划，没有就 null。on = 接入点，force = 不掷骰子（抓到对手放空了）
  planPick(o, adx, ady, on, force) {
    const p = this.p, L = this.L; if (!(L.plan > 0) || ady > 26 || (!force && this.t < (this.planNo || 0))) return null;
    if (!force && Math.random() > L.plan) { this.planNo = this.t + rnd(0.4, 0.9); return null; }
    const wt = p.kit && p.kit.wtype, n = this.nX || 0, U = this.planUsed || (this.planUsed = {}), R = []; let sum = 0;
    for (const E of aiCombos(p.cls, jobOf(p))) {
      let i = 0;
      if (on === 'hit') { if (E.on !== 'stand' || E.at) continue; while (E.st[i] === 'X') i++; if (i < n) continue; i = n; }
      else if (on === 'after') { if (E.at || !(i = E.st.lastIndexOf(this.lastHit) + 1) || i >= E.st.length) continue; }   // 同一招在表里出现两次的（里·鬼）：按最后一次算，不然会一直重复它
      else if (E.on !== on) continue;
      if (E.C.tol < L.tol || (E.C.noWt && E.C.noWt === wt)) continue;
      const st = []; let mp = p.mp, cut = false;
      for (const s of E.st.slice(i, i + Math.max(2, Math.round(L.steps)))) { const S = SKILLS[s]; if (S) { if ((mp -= skillMpOf(p, s)) < 0 || (st.includes(s) && S.cd > 3) || !this.ready(s)) { cut = true; break; } } st.push(s); }
      if (cut && st.every(s => !SKILLS[s] || !(SKILLS[s].cd > 0))) continue;   // 后面的招还在冷却，只剩没有冷却的那一下（里·鬼）：别反复按它
      while (st.length && (st[st.length - 1] === 'jump' || st[st.length - 1] === 'run')) st.pop();
      if (!st.length || (on === 'stand' && st.length < 2) || (on !== 'stand' && !st.some(s => SKILLS[s] && s !== this.lastHit))) continue;
      if (on === 'stand' ? adx > this.planNear(E) + (this.pun ? 110 : 26) || (!aiIsX(st[0]) && adx < E.C.dist - 45) : adx > (on === 'down' ? 110 : 120)) continue;   // 只在够得着的时候开一套：走过去的路上什么都不做，等于送给对手先动手
      const w = (1 + st.length * 0.35) * (E.C.job ? 1.6 : 1) / (1 + (U[E.C.id] || 0)) ** 1.5; sum += w; R.push([w, E, st, i]);
    }
    if (!R.length) return null;
    let r = Math.random() * sum, q = R[R.length - 1]; for (const x of R) if ((r -= x[0]) <= 0) { q = x; break; }
    const [, E, st, i] = q; U[E.C.id] = (U[E.C.id] || 0) + 1;
    return { E, st, i: 0, t0: this.t, n: 0, cur: null, last: p.st === 'act' ? p.act : null, open: on !== 'stand' || AI_HURT.has(o.st), seen: this.t, rdy: null, next: 0, late: this.planLate(st[0], null), full: !i && !E.at && st.length === E.C.steps.length };
  },
  planNear(E) { const s = E.st[0], d = E.C.dist; return aiIsX(s) ? Math.max(d, 50) + 10 : s === 'jump' ? 60 : d + 24; },
  // 手慢多少：连按普攻几乎不停；血少的时候更容易慌
  planLate(s, pv) { const L = this.L, p = this.p; if (aiIsX(s) && aiIsX(pv)) return L.late * 0.2; return L.late * rnd(0.4, 1.6) + (Math.random() < L.slip * (p.hp < p.hpMax * 0.3 ? 1.6 : 1) ? rnd(0.18, 0.45) : 0); },
  planEnd(ok) { this.plan = null; this.planNo = this.t + (ok ? 0 : rnd(0.15, 0.4)); if (ok) this.nextThink = 0; return false; },
  // 每帧推进：认出自己这一步放出来没有、打中没有，再决定按不按下一步。返回 true = 这一帧归连招管
  planTick(o, dx, dy, adx, ady, dir) {
    const p = this.p, P = p.pad, Q = this.plan, t = this.t, a = p.st === 'act' ? p.act : null, hurt = AI_HURT.has(o.st), C = Q.E.C; let S = Q.st[Q.i];
    if (hurt) { Q.seen = t; if (Q.n) Q.open = true; }
    if (o.dead || o.st === 'getup' || (o.invul > 0 && o.st !== 'held') || (Q.open && !hurt && t - Q.seen > 0.06)) return this.planEnd(false);   // 它能动了 / 无敌了：断了
    const begin = (act, move) => { Q.cur = { s: S, act, move, t, n0: Q.n }; Q.last = act; Q.i++; Q.rdy = null; Q.late = this.planLate(Q.st[Q.i], S); S = Q.st[Q.i]; Q.cd = S ? p.cool[S] || 0 : 0; };
    if (S && a && a !== Q.last && (a.skill === S || (a.basic && aiIsX(S)) || (a.skill && Q.tapS === S && t - Q.tapT < 0.2 && !(Q.cur && a.skill === Q.cur.s)))) begin(a);   // 刚按的是 S、放出来的名字不一样：会变形的招（念气波 → 念气炮）
    else if (S === 'jump' && p.st === 'jump') begin(null, true);
    else if (S === 'run' && p.st === 'run') begin(null, true);
    else if (S && SKILLS[S] && Q.cur && (p.cool[S] || 0) > (Q.cd || 0) + 0.2) begin(a);   // 没有动作的招（引爆这类）：看冷却
    else if (a && a !== Q.last) { Q.last = a; if (Q.cur) Q.cur.act = a; }   // 同一招的后一段，或者普攻多按了一下
    const V = Q.cur, noHit = V && C.noHit.includes(V.s), hit = !V || V.move || V.hit || (V.hit = Q.n > V.n0 || !!(V.act && V.act.aiHit));   // aiHit：出手当帧就打中的，计数在认出这一步之前就加了
    if (V && !hit && !noHit && a !== V.act && t - V.t > 0.12 && !projs.some(q => q.srcAct === V.act) && (V.wait = (V.wait || 0) + 1) > 10) {   // 打空了：新手会愣着把下一招也按出去
      if (S && SKILLS[S] && Math.random() < this.L.blind) this.cast(S, dir); return this.planEnd(false); }
    if (V && (a !== V.act || (!a && p.free)) && t - V.t > 1.8) return this.planEnd(false);
    if (V && V.s === 'jump' && t - V.t > 0.15 && p.z <= 0 && p.st !== 'jump') return this.planEnd(false);   // 落地了还没按出来
    if (!V && a && a === Q.last) Q.t0 = t;   // 自己上一招还没放完，不算磨蹭
    if (!S) { if (a !== V.act || hit) return this.planEnd(true); return true; }
    if (!V && t - Q.t0 > 0.7) return this.planEnd(false);
    // 还没出手：走到够得着的地方
    const near = this.planNear(Q.E);
    if (!V && !Q.open && (adx > near || ady > 14)) { if (p.free) { if (adx > near) { P.hold(dir > 0 ? 'right' : 'left'); if (adx > near + 70) P.runDir = dir; } if (ady > 6) P.hold(dy > 0 ? 'down' : 'up'); } return true; }
    const go = !V || hit || (noHit && t - V.t > 0.1) || (V.s === S && S === 'X' && t - V.t > 0.07);
    if (go && Q.rdy === null) Q.rdy = t + Q.late;
    if (dx * p.face < -8 || (adx > 46 && (!a || adx > 70))) P.hold(dir > 0 ? 'right' : 'left');
    if (p.free && ady > 8 && p.z <= 0) P.hold(dy > 0 ? 'down' : 'up');
    if (!go || t < Q.rdy || t < Q.next) return true;
    if (!airInReach(p, o, S)) { Q.t0 = t; return true; }   // 挑得还太高：走到落点底下等它掉下来再接
    Q.next = t + 0.066;
    // 连到一半切大招：打中了、对手血还多，每一步问一次
    if (V && Q.n && this.t > 6 && Q.awk !== Q.i && o.hp > o.hpMax * 0.2) { Q.awk = Q.i; if (Math.random() < this.L.awaken * 0.6) { const id = this.pickSkill(['awaken'], adx, ady, false); if (id && canCancelInto(p, id) && this.cast(id, dir)) return this.planEnd(true), true; } }
    if (S === 'run') { P.runDir = dir; P.hold(dir > 0 ? 'right' : 'left'); Q.next = t; }
    else if (S === 'jump') P.tap('jump');
    else if (aiIsX(S)) { if (S === 'dX') P.hold('down'); P.tap('attack'); }
    else { let s = barOf(p).indexOf(S); if (s < 0) s = this.flexSlot(S); if (s < 0) return this.planEnd(false); if (p.cool[S] > 0.4) { this.planEnd(true); return false; } Q.tapS = S; Q.tapT = t; const U = this.used || (this.used = {}); if (!Q.cast || Q.cast !== Q.i + 1) { Q.cast = Q.i + 1; U[S] = (U[S] || 0) + 1; } P.tap('s' + s); this.lastCast = S; }
    return true;
  },
  // 该不该开一套（attack 里每次想事情时问一次）
  planTry(o, dx, dy, adx, ady, dir, inAir) {
    const p = this.p, L = this.L; if (!(L.plan > 0) || inAir || o.st === 'getup' || o.invul > 0) return false;
    const mine = o.lastHitBy === p, air = o.st === 'air' || o.z > 6, stun = o.st === 'hit' || o.st === 'held'; let on = 'stand';
    if (o.st === 'down') { if (o.techHold || (o.cmb.downDmg || 0) > o.hpMax * 0.1) return false; on = 'down'; }
    else if (air) { if (!mine || duelAirLv(o) >= 2) return false; on = 'air'; }
    else if (stun) { if (!mine) return false; if (p.st === 'act' && p.act && p.act.basic && this.nX) on = 'hit'; }
    else if (!this.pun && (adx > 190 || Math.random() > L.aggr)) return false;
    const Q = (mine && AI_HURT.has(o.st) && SKILLS[this.lastHit] && this.t - this.lastHitT < 0.8 && this.planPick(o, adx, ady, 'after')) || this.planPick(o, adx, ady, on, !!this.pun); if (!Q) return false;
    this.plan = Q; this.pun = null; this.planTick(o, dx, dy, adx, ady, dir); return true;
  },
  // 对手放空了（招打完、还没收住、没打到我）：反应过来就冲上去
  punishSee(o, adx) {
    const a = o.st === 'act' ? o.act : null, L = this.L;
    if (this.pun && this.t > this.pun.until) this.pun = null;
    const sa = hasSA(o) ? a || 1 : null; if (sa !== this.saA) { this.saA = sa; this.saT = this.t + L.react * rnd(0.8, 1.4); this.saDo = Math.random() < L.plan; }   // 看到霸体也要反应一下
    if (!a || a === this.punA || !(L.punish > 0) || adx > 240 || (SKILLS[a.skill] && SKILLS[a.skill].buff) || projs.some(q => q.owner === o && q.hit && Math.abs(q.x - this.p.x) < 260)) return;   // 放增益不算放空；它的弹还在飞也别迎上去
    const T = [...(a.hits || []).map(h => h.t1 ?? h.t0), ...(a.events || []).map(e => e.t)]; if (!T.length) return;
    const spd = a.spd || 1, end = Math.max(...T); if (o.actT < end + L.react * spd) return;
    this.punA = a; if ((a.dur - o.actT) / spd > 0.1 && Math.random() < L.punish) { this.pun = { until: this.t + 0.5 }; this.nextThink = 0; }
  },
  // 对手正霸体：普攻打不断它，抓取可以；抓不了就退开等它过去。返回 true = 这次别出手
  armored(o, adx, ady, dir) {
    const L = this.L, t = this.t; if (!(L.plan > 0) || AI_HURT.has(o.st) || o.st === 'getup' || !hasSA(o) || adx > 130 || ady > 40) return false;
    if (!this.saDo || !this.saA || t < this.saT) return false;
    if (!(o.grabProt > 0)) { const id = this.pickSkill(['grab'], adx, ady, false); if (id && canCancelInto(this.p, id) && this.cast(id, dir)) return true; }
    this.backTo = t + 0.2; return true;
  },
  // 对手没在挨打时不裸放起手慢的招（放空就是送），够远的时候随意
  rawSkill(kinds, adx, ady, inAir) {
    const id = this.pickSkill(kinds, adx, ady, inAir); if (!id || !(this.L.plan > 0) || adx > 170 || SKILLS[id].instant || Math.random() > this.L.plan) return id;
    if (Math.random() < 0.7 && aiCombos(this.p.cls, jobOf(this.p)).some(E => !E.at && E.st.indexOf(id) > 0) && !aiCombos(this.p.cls, jobOf(this.p)).some(E => E.st[0] === id && !E.at)) return null;   // 连招中间要用的招，别在外面就交掉
    const k = jobOf(this.p) + id; let t = AI_LEAD[k]; if (t === undefined) { const a = SKILLS[id].act ? SKILLS[id].act(1, this.p) : null; t = AI_LEAD[k] = a ? labLead(a) : 0; }
    return t > 20 ? null : id;
  },
  // 数一数普攻连到第几下
  countX() { const a = this.p.st === 'act' ? this.p.act : null; if (a !== this.lastA) { this.lastA = a; this.nX = a && a.basic && a.name !== 'back' ? (this.nX || 0) + 1 : 0; } },
});
