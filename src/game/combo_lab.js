/* =====================================================================
   91e. 连招练习：决斗场里对着木桩练连招（连招表在 content/combos.js，说明见 docs/COMBO_LAB.md）
   - 决斗场窗口的「连招练习」页：按职业列出连招，标出宽松 / 普通 / 紧（每一步晚按多久还能接上，实测）
   - 练的时候：上方一排步骤，打中一步亮一步；断了告诉你断在哪一步、为什么（按早了 / 按晚了多少 / 打空了：远了、高了、它已经起来了 / 按成别的了）
   - 「看示范」：电脑用同样的按键打一遍，可以放慢；示范和自己打走同一套判定
   - 不发金币点券；进度在 save.data.lab = { 连招 id: 连上次数 }，老存档没有这一项 = 都没练过
   - 判定只看真的动作和命中（doAct / applyHit），不改任何战斗规则
   ===================================================================== */
const LAB_FREE = new Set(['idle', 'walk', 'run', 'getup', 'act', 'jump']);   // 木桩能动了 = 连断了
const LAB_TOL = t => t >= 500 ? ['宽松', '#8ae89a'] : t >= 240 ? ['普通', '#ffd24a'] : ['紧', '#ff9a7a'];
const lab = {
  state: 'none', C: null, kit: null, saved: null, el: null, R: null, demoOn: false, slow: false, f: 0,
  on() { return this.state !== 'none'; },
  data() { const d = save.data; return d ? (d.lab ??= {}) : {}; },
  list(cls, job) { return COMBO_LAB.filter(c => c.cls === cls && (!c.job || c.job === job)).sort((a, b) => (a.job ? 1 : 0) - (b.job ? 1 : 0) || b.tol - a.tol); },
  /* ---------------- 进出 ---------------- */
  enter(id) {
    const why = tower.why(); if (why) { toastMsg(why, '#ffd0a0'); return; }
    const C = COMBO_LAB.find(c => c.id === id); if (!C) return;
    if (arena.q) arena.leave();
    const K = this.kit = netDuel.kit(); this.equip = { ...inv.equip }; this.bar0 = K.bar.slice(); this.L = this.list(K.cls, K.job);
    menus.closeAll(); input.clearAll(); this.state = 'load';
    const B = ['spr:' + K.cls, 'spr:sword', 'bg:ruinsDark']; if (K.look && K.look.set) B.push(`spr:${K.cls}@${K.look.set}`);
    return withLoading(B, () => { if (this.state !== 'load') return; if (game.scene !== 'town' || !save.live) { this.state = 'none'; return; } netDuel.freeze.call(this); this.open(C); });
  },
  // 换一套连招：要用到的技能不在技能栏上就补进空格，没有空格就从最后一格往前换
  open(C) {
    const K = this.kit, bar = this.bar0.slice(), need = [...new Set(C.steps.filter(s => SKILLS[s]))];
    for (const id of need) if (!bar.includes(id)) { let i = bar.indexOf(null); if (i < 0) for (i = bar.length - 1; i > 0 && need.includes(bar[i]); i--); bar[i] = id; }
    this.C = C; this.win = 0; this.try = 0; this.closeEl(); input.clearAll(); game.speedMul = 1; this.demoOn = false;
    duel.start({ a: K.cls, b: 'sword', ja: C.job, jb: null, wa: K.wt, lv: DUEL_CFG.lv, ai: 1, auto: false, theme: 'ruinsDark', nameA: K.name, nameB: '木桩', me: { skillBar: bar, equip: this.equip } });
    const b = duel.b, a = duel.a; b.brain = null; b.control = e => e.pad.frame(game.t); const c0 = a.control; a.control = (e, dt) => { if (lab.demoOn) lab.bot(e, dt); else c0(e, dt); };
    duel.state = 'fight'; duel.guardT = 0; duel.msgT = 0; this.state = 'on'; this.say0 = '打出第一下就开始'; this.reset(); this.build();
  },
  go(d) { const i = this.L.indexOf(this.C); this.open(this.L[(i + d + this.L.length) % this.L.length]); },
  back() { game.speedMul = 1; this.demoOn = false; this.closeEl(); return tower.back.call(Object.assign(this, { closeEnd() { } })); },
  closeEl() { if (this.el) { this.el.remove(); this.el = null; } },
  /* ---------------- 一次尝试 ---------------- */
  reset() {
    const A = duel.a, B = duel.b, C = this.C; projs.length = 0; groundFx.length = 0; game.timeStop = 0; game.cutin = null;
    [[A, 560 - C.dist / 2, 1], [B, 560 + C.dist / 2, -1]].forEach(([p, x, f]) => { if (p.grabbed) p.grabbed = null; p.heldBy = null; p.act = null; Object.assign(p, { x, y: DEPTH / 2, z: 0, vx: 0, vy: 0, vz: 0, face: f, hp: p.hpMax, mp: p.mpMax, invul: 0, superArmor: 0, stun: 0, hitstop: 0, status: {}, cool: {}, charges: {}, rot: 0, pvpLockT: 0, pvpDownT: 0, pvpImm: {}, techHold: false, recoverLand: false, burning: false }); p.setState('idle'); p.play('idle', true); resetCmb(p); });
    if (C.job === 'asura') A.buffs.as_mark = { t: 999, n: 3 };
    this.hold(true); game.combo = game.comboDmg = 0;
    this.R = C.steps.map(s => ({ s, start: null, hit: null, hits: 0, act: null })); this.ph = 'ready'; this.freeAt = null; this.lastHit = null; this.wrong = null; this.press = {}; this.acts = []; this.log = []; this.dmg = 0; this.nHit = 0; this.f = 0; this.botR = 0; this.botI = 0;
  },
  // 还没出手之前，让木桩一直保持起手状态（躺着 / 停在空中）
  hold(first) {
    const B = duel.b, C = this.C; if (C.start === 'down') { if (first || B.st !== 'down') B.setState('down'); B.stT = 0; B.downTime = downTimeOf(B); B.cmb.landed = true; B.cmb.landT = game.t; }
    else if (C.start === 'air') { if (first || B.st !== 'air') B.setState('air'); B.z = 60; B.vz = this.ph === 'ready' || first ? 0 : B.vz; }
  },
  cur() { return this.R.findIndex(r => r.start === null); },
  onAct(id, basic, act) { if (this.ph === 'ready' || this.ph === 'run') this.acts.push({ id, basic, act }); },
  onHit(act, dmg) { if (this.ph === 'run' || this.ph === 'ready') this.log.push({ act, dmg }); },
  same(s, a) { return s === a.id || ((s === 'X' || s === 'dX' || s === 'dashX') && a.basic && a.id !== 'back'); },
  // 每帧：先认动作，再认命中，再看断没断
  tick(dt) {
    const A = duel.a, B = duel.b, R = this.R; duel.timer = 99; duel.state = 'fight'; if (B.hp < B.hpMax * 0.3) B.hp = B.hpMax * 0.3;
    if (this.ph === 'fail' || this.ph === 'win') { this.endT -= dt; if (this.endT <= 0 && (A.free || this.endT < -1.5)) { if (this.demoOn) this.stopDemo(); this.reset(); this.paint(); } return; }
    const f = ++this.f; if (this.ph === 'ready') this.hold();
    if (!this.demoOn) for (const b of ['attack', 'jump', ...game.skillBar.map((_, i) => 's' + i)]) if (input.hit(b)) this.press[b] = f;
    let i = this.cur();
    if (i >= 0 && ((R[i].s === 'jump' && A.st === 'jump' && A.z > 0) || (R[i].s === 'run' && A.st === 'run')) && (i > 0 || this.ph === 'ready')) { R[i].start = R[i].hit = f; this.begin(); this.paint(); }
    for (const a of this.acts) { i = this.cur(); const pv = R[i - 1];
      if (i > 0 && pv.act && pv.hit === null && pv.s === a.id && pv.s === R[i].s) { pv.act = a.act; continue; }   // 同一招的后一段动作（里鬼剑术这类），不是又按了一次
      if (i >= 0 && this.same(R[i].s, a)) { R[i].start = f; R[i].act = a.act; if (R[i].s === 'back') R[i].hit = f; this.begin(); this.paint(); } else if (this.ph === 'run' && a.id !== 'back') this.wrong = { i, id: a.id, basic: a.basic }; }
    this.acts.length = 0;
    if (A.free) this.canF ||= f; else this.canF = 0;   // 我什么时候收住的（算按早了多少：按键最多替你留 0.3 秒 = 18 帧）
    const up = LAB_FREE.has(B.st); if (up && this.lastHit !== null && this.freeAt === null) this.freeAt = f;
    for (const L of this.log) {
      let k = R.findIndex(r => r.act && r.act === L.act); if (k < 0) k = this.lastStarted(); if (k < 0) continue; const r = R[k];
      if (r.hit === null && this.freeAt !== null) { r.late = f - this.freeAt; return this.fail(k, 'late', r.late); }
      r.hits++; if (r.hit === null) { r.hit = f; this.paint(); } this.lastHit = f; this.freeAt = null; this.dmg += L.dmg; this.nHit++;
    }
    this.log.length = 0; if (this.ph !== 'run') return;
    // 放出来了却没打中：动作结束、飞出去的东西也没了
    for (let k = 0; k < R.length; k++) { const r = R[k]; if (r.start === null || r.hit !== null || !r.act || this.C.noHit.includes(r.s)) continue; 
      if (A.act === r.act || f - r.start < 4 || projs.some(p => p.srcAct === r.act)) { r.over = 0; continue; }
      if (++r.over > (R[k].s === 'X' || R[k].s === 'dX' ? 10 : 45)) return this.fail(k, this.freeAt !== null ? 'late' : 'miss', this.freeAt !== null ? r.start - this.freeAt : 0); }   // 地上的火、雷这类晚一点才打中，多等一会儿
    i = this.cur();
    if (i < 0) { if (R.every(r => r.hit !== null || this.C.noHit.includes(r.s)) && (A.act !== R[R.length - 1].act || f - R[R.length - 1].start > 90)) this.done(); return; }
    // 下一步还没出来，木桩已经能动了：再等一会儿，看是晚了还是根本没按
    if (this.freeAt !== null && f - this.freeAt > 30) { const p = this.press[this.btn(R[i].s)], prev = R[i - 1]; const ear = p && prev && p >= prev.start && p < this.freeAt; this.fail(i, this.wrong && this.wrong.i === i ? 'wrong' : ear ? 'early' : 'none', ear && this.canF ? Math.max(0, this.canF - p - 18) : 0); }
  },
  lastStarted() { let k = -1; this.R.forEach((r, j) => { if (r.start !== null && r.act) k = j; }); return k; },
  begin() { if (this.ph === 'ready') { this.ph = 'run'; this.try++; } },
  btn(s) { return s === 'X' || s === 'dX' || s === 'dashX' ? 'attack' : s === 'jump' || s === 'back' ? 'jump' : 's' + game.skillBar.indexOf(s); },
  nameOf(s) { return s === 'X' ? '普攻' : s === 'dX' ? '↓+普攻' : s === 'dashX' ? '跑攻' : s === 'jump' ? '跳' : s === 'run' ? '往前跑' : s === 'back' ? '后跳' : SKILLS[s].name; },
  keyOf(s) { const k = a => keyName(a), dir = duel.a && duel.b && duel.b.x < duel.a.x ? '←←' : '→→'; if (touch.on) return ''; return s === 'run' ? dir : s === 'dX' ? '↓+' + k('attack') : s === 'back' ? '↓+' + k('jump') : k(this.btn(s)); },
  fail(k, why, n) {
    const r = this.R[k], A = duel.a, B = duel.b, nm = this.nameOf(r.s), sec = v => (v / 60).toFixed(2) + ' 秒', dx = Math.round((B.x - A.x) * A.face);
    const W = { late: `「${nm}」晚了 ${sec(Math.max(1, n))}，它已经能动了`, none: `「${nm}」没接上：上一下打中就要按${touch.on ? '' : ' ' + this.keyOf(r.s)}`,
      early: `「${nm}」按早了${n > 0 ? ' ' + sec(n) : ''}：上一招还没收住，这一下没算。晚一点按，或者连按几下`, wrong: `这一步是「${nm}」，你按成了「${this.wrong ? (this.wrong.basic ? '普攻' : SKILLS[this.wrong.id] ? SKILLS[this.wrong.id].name : '别的') : ''}」`,
      miss: `「${nm}」打空了：${dx < -10 ? '它在你身后，先转身' : B.z > 110 ? '它太高了，等它落下来一点' : dx > 90 ? '离得太远，往前走一步再按' : Math.abs(B.y - A.y) > 22 ? '上下没对齐' : B.st === 'down' ? '它已经落地，这招打不到躺着的' : '慢一点或快一点再试'}` };
    r.bad = true; this.why = why; this.ph = 'fail'; this.endT = this.demoOn ? 0.8 : 1.5; this.msg = W[why]; this.paint(); sfx.miss ? sfx.miss() : 0;
  },
  done() {
    this.ph = 'win'; this.endT = 1.6; const pc = (this.dmg / duel.b.hpMax * 100).toFixed(1), s = `${this.nHit} 段 · ${pc}% 伤害`;
    if (this.demoOn) { this.msg = `示范完毕：${s}。轮到你了`; this.paint(); return; }
    const D = this.data(), first = !D[this.C.id]; D[this.C.id] = (D[this.C.id] | 0) + 1; this.win++; this.msg = `连上了！${s}${first ? '　第一次连上这一套' : `　已连上 ${D[this.C.id]} 次`}`;
    if (first) { const X = achData(); if (X) { X.c.lab = Object.keys(D).length; ACH.dirty = true; } }
    try { save.persist(); } catch (e) { /* 存不进去：回城时还会再写 */ }
    sfx.clear ? sfx.clear() : 0; this.paint();
  },
  /* ---------------- 示范：电脑用真的按键打一遍（和 test/pk_combo.mjs 同一套打法） ---------------- */
  demo(slow) { if (this.state !== 'on') return; this.slow = !!slow; this.reset(); duel.a.pad = new Pad(); this.demoOn = true; game.speedMul = slow ? 0.45 : 1; this.paint(); },
  stopDemo() { this.demoOn = false; game.speedMul = 1; duel.a.pad = input; input.clearAll(); },
  bot(e, dt) {
    const A = e, B = duel.b, R = this.R, P = A.pad, dx = B.x - A.x, i = this.cur(), S = R[i], pv = R[i - 1]; let hold = dx * A.face < -8 || (Math.abs(dx) > 46 && (!A.act || Math.abs(dx) > 70)) ? Math.sign(dx) : 0;
    if (this.ph === 'ready' && this.f < 24) { P.frame(game.t); playerControl(e, dt); return; }
    if (S && (this.ph === 'run' || this.ph === 'ready')) {
      if (this.botI !== i) { this.botI = i; this.botR = 0; }
      const go = !pv || pv.hit !== null || (this.C.noHit.includes(pv.s) && this.f - pv.start > 6) || (pv.s === S.s && S.s === 'X' && this.f - pv.start > 4) || (pv.start !== null && this.f - pv.start > 24 && A.act !== pv.act); if (go) this.botR++;
      if (S.s === 'run' && go) { P.runDir = Math.sign(dx) || 1; hold = P.runDir; }
      else if (go && (this.f + this.try) % 4 === 0) { if (S.s === 'dX' || S.s === 'back') this.botD = 5; P.tap(this.btn(S.s)); }
    }
    if (this.botD > 0) { this.botD--; P.hold('down'); } else if (hold) P.hold(hold > 0 ? 'right' : 'left');
    P.frame(game.t); playerControl(e, dt);
  },
  /* ---------------- 界面：上方一排步骤 + 一句话 + 按钮 ---------------- */
  build() {
    const C = this.C, T = LAB_TOL(C.tol), B = (t, fn, k) => h('button', { class: 'btn', onclick: ev => { ev.currentTarget.blur(); sfx.click(); fn(); } }, t, k && !touch.on ? h('span', { class: 'kbd' }, k) : null);
    const icon = s => { if (!SKILLS[s]) return h('span', { class: 'lbi' }, s === 'X' || s === 'dX' ? '攻' : s === 'run' ? '跑' : '跳'); const c = document.createElement('canvas'); c.width = c.height = 48; c.getContext('2d').drawImage(skillIcon(s, 64), 0, 0, 48, 48); return c; };
    this.chips = C.steps.map(s => h('div', { class: 'lbs' }, icon(s), h('b', {}, this.nameOf(s)), touch.on ? null : h('i', {}, this.keyOf(s))));
    this.line = h('div', { class: 'lbm' }); this.cnt = h('span', { class: 'lbc' });
    this.el = h('div', { class: 'lab' + (C.steps.length > 6 ? ' many' : '') },
      h('div', { class: 'lbh' }, h('b', {}, C.name), h('span', { class: 'twtag', style: `background:${T[1]}` }, T[0]), C.start !== 'stand' ? h('span', { class: 'dim' }, C.start === 'down' ? '对手躺着开始' : '对手在空中开始') : null, this.cnt),
      h('div', { class: 'lbr' }, this.chips), this.line,
      h('div', { class: 'lbb' }, B('看示范', () => this.demo(false), '回车'), B('慢放', () => this.demo(true)), B('重来', () => { if (this.demoOn) this.stopDemo(); this.reset(); this.paint(); }, '退格'), B('上一套', () => this.go(-1)), B('下一套', () => this.go(1)), B('回城镇', () => this.back())));
    dom.appendChild(this.el); this.paint();
  },
  paint() {
    if (!this.el) return; const i = this.cur(), D = this.data()[this.C.id] | 0;
    this.chips.forEach((el, k) => { const r = this.R[k]; el.className = 'lbs' + (r.bad ? ' bad' : r.hit !== null ? ' ok' : r.start !== null ? ' go' : k === i && this.ph !== 'fail' ? ' cur' : ''); });
    this.line.className = 'lbm ' + (this.ph === 'win' ? 'ok' : this.ph === 'fail' ? 'bad' : '');
    this.line.textContent = this.ph === 'win' || this.ph === 'fail' ? this.msg : this.demoOn ? (this.slow ? '慢放示范中…' : '示范中…') : this.C.tip;
    this.cnt.textContent = D ? `连上 ${D} 次` : '';
  },
  /* ---------------- 决斗场窗口里的「连招练习」页 ---------------- */
  draw(box) {
    const p = game.player, job = game.job, L = p ? this.list(p.cls, job) : [], D = this.data(), n = L.filter(c => D[c.id]).length;
    box.replaceChildren(h('div', { class: 'row', style: 'justify-content:space-between' }, h('span', {}, `${CLASSES[p.cls].name}${job ? ' · ' + CLASSES[p.cls].jobs[job].name : ''}`), h('span', { style: 'color:#ffd24a' }, `练会 ${n} / ${L.length}`)),
      ...L.map(C => { const T = LAB_TOL(C.tol); return h('div', { class: 'lbrow' + (D[C.id] ? ' done' : ''), onclick: () => { sfx.click(); this.enter(C.id); } },
        h('div', { class: 'row', style: 'gap:.5em;align-items:center' }, h('b', {}, (D[C.id] ? '✓ ' : '') + C.name), h('span', { class: 'twtag', style: `background:${T[1]}` }, T[0]), C.job ? null : h('span', { class: 'small dim' }, '通用')),
        h('div', { class: 'small', style: 'color:#ffe8c0' }, C.steps.map(s => this.nameOf(s)).join(' → ')), h('div', { class: 'small dim' }, C.tip)); }),
      h('div', { class: 'dueltip' }, '对着木桩练，断了会告诉你断在哪一步、早了还是晚了，也可以先看电脑示范。「宽松」的每一步晚半秒也接得上。要用的技能会自动放到技能栏上，回城后恢复原样。'));
  },
};
/* ---- 认动作、认命中 ---- */
{ const d0 = Ent.prototype.doAct; Ent.prototype.doAct = function (def, ex) { const r = d0.call(this, def, ex); if (lab.state === 'on' && this === duel.a && this.act && def) lab.onAct((ex && ex.skill) || def.name, !!def.basic, this.act); return r; }; }
{ const c0 = castSkill; castSkill = function (p, id, v, key) {   // 变形 / 瞬发技能：动作名和技能 id 不一样，按按下去的那个技能算
  if (lab.state !== 'on' || p !== duel.a) return c0.call(this, p, id, v, key);
  const n = lab.acts.length, cd = p.cool[id] || 0, r = c0.call(this, p, id, v, key); if (r) { if (lab.acts.length > n) lab.acts[lab.acts.length - 1].id = id; else if ((p.cool[id] || 0) > cd) lab.onAct(id, false, { name: id }); } return r;
}; }
{ const h0 = applyHit; applyHit = function (a, t, hit, opt) {
  if (lab.state !== 'on' || t !== duel.b) return h0.call(this, a, t, hit, opt);
  const hp = t.hp, r = h0.call(this, a, t, hit, opt); if (r && hp > t.hp) lab.onHit((opt && opt.srcProj && opt.srcProj.srcAct) || duel.a.act, hp - t.hp); return r;
}; }
{ const u0 = duel.update; duel.update = function (dt) { if (lab.state !== 'on') return u0.call(this, dt); u0.call(this, dt); if (lab.state === 'on') lab.tick(dt); }; }
{ const o0 = duel.drawOverlay; duel.drawOverlay = function (c) { if (!lab.on()) o0.call(this, c); }; }   // 练习时不画血条和计时
window.addEventListener('keydown', e => { if (lab.state !== 'on' || menus.top()) return; if (e.code === 'Backspace') { if (lab.demoOn) lab.stopDemo(); lab.reset(); lab.paint(); e.preventDefault(); } else if (e.code === 'Enter') lab.demo(false); });
DUEL_TABS.push({ id: 'lab', name: '连招练习', draw(box) { lab.draw(box); } });
addStyle('.lab{position:absolute;left:50%;top:1.2em;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:.4em;z-index:20;pointer-events:none;max-width:96%;font-size:1.22em}.lab .twtag{text-shadow:none}.lab button{pointer-events:auto}.lbh{display:flex;gap:.6em;align-items:center;font-size:1.15em;text-shadow:0 0 .3em #000,0 .08em .1em #000}.lbh b{color:#ffe08a}.lbc{color:#a8f0b8;font-size:.8em}' +
  '.lbr{display:flex;gap:.35em;justify-content:center}.lbs{position:relative;display:flex;flex-direction:column;align-items:center;gap:.15em;min-width:4.7em;padding:.35em .3em .3em;background:rgba(14,9,12,.86);border:.12em solid rgba(232,194,106,.3);border-radius:.3em;opacity:.75}.lbs canvas,.lbi{width:2.5em;height:2.5em;border-radius:.2em}.lbi{display:flex;align-items:center;justify-content:center;background:#3a2c22;color:#ffe8c0;font-weight:900;font-size:1em}' +
  '.lbs b{font-size:.75em;font-weight:700;white-space:nowrap}.lbs i{font-style:normal;font-size:.8em;font-weight:800;color:#1a0f0a;background:#e8d8b0;border-radius:.2em;padding:0 .45em}.lbs.cur{border-color:#ffe08a;opacity:1;box-shadow:0 0 .7em rgba(255,208,90,.6)}.lbs.go{border-color:#7ac8ff;opacity:1}.lbs.ok{border-color:#5ad87a;background:rgba(18,60,32,.9);opacity:1}.lbs.bad{border-color:#ff5a4a;background:rgba(80,16,14,.92);opacity:1}' +
  '.lab.many{font-size:1.05em}.lbm{font-size:1em;font-weight:700;padding:.25em .9em;border-radius:.3em;background:rgba(14,9,12,.82);color:#ffe8c0}.lbm.ok{color:#8af0a0}.lbm.bad{color:#ffb0a0}.lbb{display:flex;gap:.35em}.lbb .btn{font-size:.78em;padding:.25em .7em}.lbb .kbd{margin-left:.4em}' +
  '.lbrow{border:.08em solid rgba(232,194,106,.3);border-radius:.25em;padding:.35em .6em;cursor:pointer;background:rgba(0,0,0,.28);display:flex;flex-direction:column;gap:.15em}.lbrow:hover{background:rgba(232,194,106,.16)}.lbrow.done{border-color:rgba(90,216,122,.5)}');
