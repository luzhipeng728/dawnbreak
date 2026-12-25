/* =====================================================================
   好友决斗（1v1 PK）：发起方当主机，双方角色都在主机上模拟（沿用决斗场 game/duel.js 的规则：局数 / 时间看 DUEL_CFG、天平属性、PvP 伤害修正与保护机制）
   - 对方（队员）每帧记录手柄输入（按住 + 按下），30Hz 打包发给主机，主机按帧放进对方角色的 Pad（保留按键顺序，↓→Z 这类指令照样能搓出来）
   - 主机每 2 个逻辑帧下发一次快照（双方位置 / 状态 / 动画 / 血蓝 / 保护条 / 回合与计时，打中的那一帧立刻发、带上命中事件）+ 出招事件；对方那边两个角色都是“影子”，重放招式特效
   - 打击反馈：对方打中对手的当帧本地先出火花 / 音效 / 顿帧（hitGhost），主机的命中事件到了再补伤害数字、暴击 / 破招；对方没预测到的、以及自己挨打的，按命中事件整套播（docs/NETWORK.md「决斗的打击反馈」）
   - 对方自己的角色在本地模拟（按键当帧就出招 / 移动，不等主机），主机仍然裁决命中和受击：快照带上“主机处理到第几帧输入”（iq），
     对方拿本地同一帧的位置比对、慢慢收敛；主机发来的自己的出招事件本地已经出过就不重播，没出过（判断不一致）就以主机为准补上；
     被打中 / 倒地 / 回合之间跟随主机的快照（docs/NETWORK.md「决斗的操作延迟」）；对手按快照插值
   - 决斗不改存档：开始前存一次档并停写，结束后按存档重新进城；消耗品快捷栏在决斗中禁用
   - 结束：bus.emit('pvpResult', { win, vs, wins, draw })（社交组的胜场排行用）
   入口：点其他玩家 / 好友列表的“决斗”，或者维尔·克鲁的决斗场窗口里的“好友决斗”
   ===================================================================== */
const DUEL_NET_ACTS = ['left', 'right', 'up', 'down', 'attack', 'jump', 'cmd', 'cmdB', 's0', 's1', 's2', 's3', 's4', 's5', 's6', 's7', 's8', 's9', 's10', 's11', 's12', 's13'];
const DUEL_THEME = 'ruinsDark';
const netDuel = {
  asking: null, role: null, state: 'none', room: null, peer: null, inQ: [], inDone: 0, inN: 0, lastHeld: 0, recs: [], saved: null, view: null, lastSnap: 0, endT: 0, result: null, t0: 0, hits: [], preds: [], fr: 0, qLow: 9, qN: 0,
  active() { return this.state !== 'none'; },
  send(d) { return net.send({ t: 'r', d }); },
  // 断线恢复：两边都从干净的状态接着打——主机丢掉没处理的旧按键；对方先跟一份主机快照，再接着本地模拟
  relink() {
    if (this.state !== 'fight') return;
    if (this.role === 'host') { if (this.inQ.length) this.inDone = this.inQ[this.inQ.length - 1][2]; this.inQ.length = 0; this.lastHeld = 0; return; }
    const V = this.view; if (!V) return; this.recs = []; this.preds = []; this.clk = null; input.clearAll();
    for (const p of [V.a, V.b]) { p.netBuf.length = 0; p.netRt = 0; }
    duelSelfFollow(V.b);
  },
  kit() { const d = save.data, p = game.player; return { cls: p.cls, job: game.job || null, lv: { ...game.skillLv }, bar: game.skillBar.slice(0, SKILL_SLOTS), wt: wtypeOf(p), sw: (d.opts && d.opts.swOff) || null, lk: Object.keys((d.opts && d.opts.cmdLock) || {}).filter(id => d.opts.cmdLock[id]), name: d.name || CLASSES[p.cls].name, look: netCharInfo() ? netCharInfo().look : null }; },
  // 房间建好了（双方都会收到）
  onRoom(m) {
    const R = m.room; if (R.kind !== 'duel') return;
    if (m.resume) {
      if (!this.active()) { net.send({ t: 'room:leave' }); return; }
      this.room = R; this.resumed = true; this.peerLag = false; clearTimeout(this.restoreT); this.relink();   // 服务端重启后恢复的房间 id 是新的
      chatSys(m.restored ? '服务器重启后，决斗已恢复' : '已恢复和对手的连接'); return;
    }
    if (!game.player || game.scene !== 'town' || !save.live) { net.send({ t: 'room:leave' }); return; }
    this.room = R; this.role = R.host === net.user.id ? 'host' : 'guest'; this.state = 'setup'; this.t0 = performance.now();
    const other = R.members.find(x => x.id !== net.user.id); this.peer = { id: other.id, name: other.name };
    this.asking = null; menus.closeAll(); input.clearAll();
    toastMsg(`和 ${other.name} 的决斗即将开始…`, '#ffe8a8');
    if (this.role === 'guest') this.send({ k: 'dk', kit: this.kit() });
    this.setupT = setTimeout(() => { if (this.state === 'setup') this.abort('对方迟迟没有准备好，决斗取消'); }, 25000);
  },
  bundles(a, b) {
    const L = ['spr:' + a.cls, 'spr:' + b.cls, 'bg:' + DUEL_THEME];
    for (const k of [a, b]) if (k.look && k.look.set) L.push(`spr:${k.cls}@${k.look.set}`);
    return L;
  },
  // 决斗期间：先存档、停写、禁用消耗品快捷栏
  freeze() {
    const p = game.player; if (save.data && game.scene === 'town' && world.S && p) save.data.loc = { scene: world.S.id, x: Math.round(p.x), y: Math.round(p.y), face: p.face };   // 决斗完回到开打前站的位置
    if (save.data && save.live) save.write();
    this.saved = { quick: inv.quick.slice(), cls: game.player.cls };
    save.live = false; inv.quick = [null, null, null, null, null, null];
    game.pvpNet = true; document.getElementById('abynote')?.remove();   // 城里的「深渊派对」提示会挡住对手信息
  },
  /* ---------------- 主机 ---------------- */
  onGuestKit(k0) {
    if (this.role !== 'host' || this.state !== 'setup') return;
    const k = duelKitSafe(k0); if (!k) { this.abort('对方的角色数据不对，决斗取消'); return; }
    this.peerKit = k; const mine = this.kit();
    this.myKit = mine;
    withLoading(this.bundles(mine, k), () => { if (this.state === 'setup') this.send({ k: 'dstart', a: mine, b: k, theme: DUEL_THEME }); });
  },
  hostStart() {
    if (this.role !== 'host' || this.state !== 'setup') return;
    clearTimeout(this.setupT);
    const mine = this.myKit, k = this.peerKit;
    this.freeze();
    const o = { a: mine.cls, b: k.cls, ja: mine.job, jb: k.job, lv: DUEL_CFG.lv, wa: mine.wt, wb: k.wt, ai: 2, auto: false, theme: DUEL_THEME, nameA: mine.name, me: { skillLv: mine.lv, skillBar: mine.bar } };
    duel.start(o);
    const b = duel.b;
    b.brain = null; b.kit = duelKit(k.cls, k.job, k.bar, k.wt); b.kit.cmdLock = k.cmdLock; b.kit.swOff = k.sw; b.netHuman = true; b.name = k.name;   // 公正决斗：标准技能等级（和对方的加点无关）
    b.pad = new Pad();
    b.control = (e, dt) => { if (duel.state === 'fight') { netDuel.feed(e); playerControl(e, dt); } else { const Q = netDuel.inQ; if (Q.length) netDuel.inDone = Q[Q.length - 1][2]; Q.length = 0; e.pad.frame(game.t); } };
    if (typeof avatarSetLook === 'function' && k.look) avatarSetLook(b.model, k.look);
    for (const [w, p] of [[0, duel.a], [1, duel.b]]) p.doAct = function (def, extra) { const prev = this.act; Ent.prototype.doAct.call(this, def, extra); netDuel.hostAct(w, this, def, extra, prev); };
    this.sentEnd = false;   // 同一个页面第二次当主机：不清的话打完不会发结果，卡在结算画面
    this.state = 'fight'; this.inQ = []; this.inDone = 0; this.inGot = 0; this.lastHeld = 0; this.hits = []; this.fr = 0; this.qLow = 9; this.qN = 0;
    game.hitSink = (a, t, h, o) => this.hostHit(a, t, h, o);
    chatSys(`决斗开始：你 vs ${k.name}（账号 ${this.peer.name}）`);
  },
  // 把对方的一帧输入放进 Pad（队列里保留 2~3 帧缓冲；积压太多时丢掉只有“按住”的帧追上）
  // 网络抖一下会让队列一次多出好几帧，两边都是 60 帧，不主动追就一直慢那么多：每 30 帧看一次最低水位，一直有多的就丢一帧“按住”
  feed(e) {
    const Q = this.inQ;
    this.qLow = Math.min(this.qLow, Q.length);
    if (++this.qN >= 30) { if (this.qLow > 2) { const i = Q.findIndex((r, i) => !r[1] && i < Q.length - 1 && r[0] === Q[i + 1][0]); if (i >= 0) Q.splice(i, 1); } this.qLow = 9; this.qN = 0; }
    while (Q.length > 8) { const i = Q.findIndex(r => !r[1]); if (i < 0 || i >= Q.length - 1) break; Q.splice(i, 1); }
    const r = Q.shift(); if (r) this.inDone = r[2];   // inDone：对方的第几帧输入已经处理过（每帧输入自带编号；快照里带给对方，对方拿本地同一帧的位置比对）
    const held = r ? r[0] : this.lastHeld, taps = r ? r[1] : 0;
    this.lastHeld = held;
    for (let i = 0; i < DUEL_NET_ACTS.length; i++) { const bit = 1 << i; if (taps & bit) e.pad.tap(DUEL_NET_ACTS[i]); else if (held & bit) e.pad.hold(DUEL_NET_ACTS[i]); }
    e.pad.frame(game.t);
  },
  onInput(l) {   // 对方的按键：[按住, 按下, 帧号]，帧号只能往前走
    if (!Array.isArray(l) || l.length > 8) return;
    const all = (1 << DUEL_NET_ACTS.length) - 1, Q = this.inQ;
    for (const r of l) if (Array.isArray(r) && Number.isInteger(r[2]) && r[2] > this.inGot && r[2] < this.inGot + 36000) { this.inGot = r[2]; Q.push([r[0] & all, r[1] & all, r[2]]); }
    if (Q.length > 40) Q.splice(0, Q.length - 40);
  },
  hostAct(w, p, def, extra, prev) {
    if (this.role !== 'host' || this.state !== 'fight') return;
    const m = { k: 'da', w, f: p.face }; if (extra && extra.viaCancel) m.vc = 1;   // vc：技能收招接的普攻（留取消残影）
    if (extra && extra.skill) { m.s = extra.skill; m.lv = extra.lv || 1; if (prev && prev.skill === extra.skill && prev.follow) m.fo = 1; if (typeof extra.speed === 'number') m.sp = +extra.speed.toFixed(2);
      if (def.gbStep) m.gs = 1; if (def.rk) { m.rk = +def.name.slice(2); m.sp = +p.act.spd.toFixed(2); } else if (extra.speed === 'aspd') m.sp = +aspdOf(p).toFixed(2); }   // gs：鬼步里放出来的剑术形态；rk：里鬼第几刀（影子那边可能已经收招，接不上 follow）
    else if (def === BACKSTEP || (p.acts && def === p.acts.back)) m.b = 'back';
    else { if (def.speed === 'aspd') m.sp = +aspdOf(p).toFixed(2);   // 影子不跑被动刷新，攻速以主机为准
      let key = null; if (p.acts) for (const k in p.acts) if (p.acts[k] === def) { key = k; break; } if (key) { m.b = key; if (!CLASSES[p.cls].acts[key]) { m.c = def.clip || def.name; m.du = +(def.dur || 0.5).toFixed(2); } if (p.cls === 'priest' && p.acts === piFistActs(p)) m.pi = 1; } else { m.c = def.clip || def.name; m.du = +(def.dur || 0.5).toFixed(2); } }   // pi：蓝拳插着巨兵，用拳击那一套
    this.send(m);
  },
  hostSnap() {
    const f = p => [Math.round(p.x), Math.round(p.y), Math.round(p.z), p.face < 0 ? -1 : 1, Math.max(0, COOP_ST.indexOf(p.st)), p.clipName, +p.animT.toFixed(2), Math.round(p.hp), Math.round(p.mp), p.invul > 0 ? 1 : 0, hasSA(p) ? 1 : 0, p.burning ? 1 : 0, Math.round(p.cmb.airDmg), Math.round(p.cmb.downDmg), p.dead ? 1 : 0, Math.round(p.hpMax), Math.round(p.mpMax), +(p.reboundCd || 0).toFixed(1), p.techHold && !p._pvpAutoRecover ? 1 : 0, Math.round(p.cmb.standDmg || 0), Math.round(p.cmb.secDmg || 0)];
    const cool = {}; for (const k in duel.b.cool) if (duel.b.cool[k] > 0.05) cool[k] = +duel.b.cool[k].toFixed(1);
    const b = duel.b, cr = {};   // 强制取消的次数 / 间隔（散打 柔化肌肉、蓝拳 干涸之泉）：两边判断不一致时以主机为准（时间都写成“过了多久”）
    if (b._fsm) cr.fs = [b._fsm.n, +(game.t - b._fsm.last).toFixed(2), +(game.t - (b._fsDuelT ?? game.t)).toFixed(2)];
    if (b._piDryT !== undefined) cr.pi = +(game.t - b._piDryT).toFixed(2);
    if (isSf(b)) cr.nt = [nitroLeft(b), +Math.max(0, b.nitroCd || 0).toFixed(2)];   // 弹药专家推进器：还剩几次、间隔还剩几秒
    const hs = this.hits.length ? this.hits : undefined; this.hits = []; this.lastSnap = performance.now(); this.fr = 0;
    this.send({ k: 'ds', ck: Math.round(lastT - Math.max(0, acc - 1 / 60) * 1000), hs, iq: this.inDone, a: f(duel.a), b: f(duel.b), tm: +duel.timer.toFixed(1), st: duel.state, r: duel.round, w: duel.wins, msg: duel.msg, mt: +Math.max(0, duel.msgT).toFixed(2), md: duel.msgDur || 1, cool, cr, ts: game.timeStop > 0 ? 1 : 0, gd: +Math.max(0, duel.guardT || 0).toFixed(2) });   // gd：开局倒计时还剩几秒（对方那边也不能攻击）
  },
  // 命中事件：随这一帧的快照下发（打中的那一帧立刻发，不等下一个 2 帧）。标志位：1 暴击 2 破招 4 背击 8 格挡 16 重击 32 投射物 64 挑空 128 砸地
  hostHit(a, t, h, o) {
    const w = t === duel.a ? 0 : t === duel.b ? 1 : -1; if (w < 0 || this.state !== 'fight' || this.hits.length > 24) return;
    const col = h.col || (o.elem && ELEM_COL[o.elem]) || 0;
    this.hits.push([w, o.dmg, (o.crit ? 1 : 0) | (o.counter ? 2 : 0) | (o.back ? 4 : 0) | (o.guard ? 8 : 0) | (h.heavy ? 16 : 0) | (o.proj ? 32 : 0) | (h.launch ? 64 : 0) | (h.spike ? 128 : 0), Math.round(o.hx), Math.round(t.y), Math.round(o.hz), o.face < 0 ? -1 : 1, o.snd, col, +(h.big || 1).toFixed(1), +o.hs.toFixed(3), +(h.shake || 0).toFixed(1), +(h.selfHs || 1).toFixed(2), +(o.hsX || 0).toFixed(3)]);
  },
  // 每个逻辑步之后（主机）：有命中立刻发快照，否则每 2 步一次 → 间隔均匀的 33ms（原来用定时器，实际 46ms 上下忽长忽短）
  afterStep() { if (this.hits.length || ++this.fr >= 2) this.hostSnap(); },
  /* ---------------- 对方（队员）：两个影子 + 预测 ---------------- */
  // 我的攻击在本地碰到了对手的影子：火花 / 音效 / 顿帧 / 闪白当帧就出（伤害数字等主机确认）。返回 true = 这一招算打中过（后摇取消按它放行，和主机一致）
  hitGhost(a, t, h, opt = {}) {
    const V = this.view; if (this.role !== 'guest' || this.state !== 'fight' || !V || V.state !== 'fight' || V.guardT > 0) return false;
    const own = a === V.b || (a && a.summon && a.owner === V.b);
    if (own && t === V.a && h.grab && a.act && a.act.netGrab === undefined) { a.act.netGrab = true; a.act.netGrabN = this.inN; a.act.relT = undefined; }   // 抓取由主机判定，本地不知道抓没抓住：先当抓住了，等快照说“抓着 / 松手了 / 没抓到”（onSnap）再放开取消（game/skill_cancel.js）
    if (!own || t !== V.a || h.grab || t.invul > 0 || t.netSt === 'getup' || (t.netSt === 'down' && !pvpOtg(h))) return false;
    const src = opt.src || a, elem = h.elem || opt.elem || (a.act && a.act.elem) || a.atkElem || null, snd = defaultHitSnd(a, h, elem), now = performance.now();
    const hx = (Math.max(Math.min(t.x + t.w, src.x + (h.box ? h.box[1] : 20) * src.face), t.x - t.w) + t.x) / 2, hz = clamp((src.z || 0) + (h.box ? (h.box[3] + h.box[4]) / 2 : 40), t.z + 10, t.z + t.hurtH() - 8);
    const guard = t.act && t.act.guard && !h.unblockable && Math.sign(src.x - t.x || 1) === t.face;
    this.preds.push({ f: this.inN, p: !!opt.proj }); const stop = hitStopOf(t, h, false, false, !!opt.proj);
    this.hitFx(a, t, { hx, y: t.y, hz, face: src.face, snd, col: h.col || (elem && ELEM_COL[elem]) || '#bfe8ff', big: h.big || 1, heavy: !!h.heavy, shake: h.shake || 0, hs: stop[0], hsX: stop[1], selfHs: h.selfHs, proj: !!opt.proj, launch: !!h.launch, spike: !!h.spike, guard: !!guard, dir: h.radial ? Math.sign(t.x - src.x || src.face) : h.pull ? -src.face : src.face });
    if (!guard && !t.act && !(t.superArmor > 0) && !DUEL_HURT_ST.has(t.netSt)) { t.predHurt = now + Math.min(450, (net.rtt || 60) + 130); t.hitHeavy = !!h.heavy; }   // 先摆出受击姿势，等主机的状态
    return true;
  },
  hitFx(a, t, o) {
    fxHit(o.hx, o.y, o.hz, o.face, { col: o.col, big: o.big * feelSize(t), crit: o.crit, kind: o.snd, heavy: o.heavy, counter: o.counter, hold: t, ang: o.proj || !a ? undefined : cutAngle(a, o.face) });
    t.hitHeavy = !!o.heavy;
    feelStruck(a, t, { ...o, dir: o.dir || o.face, kind: o.snd });
    if (!o.proj && a) a.hitstop = Math.max(a.hitstop || 0, o.hs * (o.selfHs || 1) + (o.hsX || 0));
    t.hitstop = Math.max(t.hitstop || 0, (o.hs + 0.01) / (1 + airProtLv(t)) + (o.hsX || 0));   // 和主机一样：浮空保护里顿帧越来越短
    const shk = o.shake >= SHAKE_MIN ? o.shake : 0; if (shk) cam.shake = Math.max(cam.shake, shk * (o.crit ? 1.35 : 1) * (o.counter ? 1.15 : 1));
    sfx.hit(o.snd, !!o.crit, !!o.heavy, !!o.launch);
  },
  // 主机的命中事件：伤害数字一定播；本地已经先播过火花的（preds 按先后对上号）不重播
  // 对号：同类（近身 / 飞行物）、帧号差不多；主机处理到那一帧之后好一会儿还没打中的预测 = 打空了，作废（不然会吞掉下一次真命中的火花）
  onHits(L, iq = 0) {
    const V = this.view;
    this.preds = this.preds.filter(p => iq - p.f < (p.p ? 45 : 18));
    for (const [w, dmg, fl, x, y, z, f, snd, col, big, hs, shake, selfHs, hsX = 0] of L) {
      const t = w ? V.b : V.a, a = w ? V.a : V.b, crit = !!(fl & 1), counter = !!(fl & 2);
      const pi = w ? -1 : this.preds.findIndex(p => p.p === !!(fl & 32)), seen = pi >= 0; if (seen) this.preds.splice(pi, 1);
      if (counter || fl & 4) fxHitLabel(t, counter);
      addNumber(dmg, t.x, t.y, t.z, { crit, player: !!w, top: numTop(t) + hitLabTop(t) });
      if (!seen) this.hitFx(a, t, { hx: w ? x : t.x + clamp(x - t.x, -t.w, t.w), y: t.y, hz: w ? z : clamp(z, t.z + 10, t.z + t.hurtH() - 8), face: f, snd, col: col || (w ? '#ffd0a0' : '#bfe8ff'), big, crit, counter, heavy: !!(fl & 16), shake, hs, hsX, selfHs, guard: !!(fl & 8), launch: !!(fl & 64), spike: !!(fl & 128), proj: !!(fl & 32) || (!w && a.self.mode === 'local') });   // 没预测到的：自己的动作不补顿帧（已经过去了）
      else if (crit || counter) fxHit(t.x, t.y, clamp(z, t.z + 10, t.z + t.hurtH() - 8), f, { col: col || '#bfe8ff', big, crit, kind: snd, counter });
      if (fl & 8) fxGuard(t);
      else if (!w && t.act && t.netSt !== 'act') { const A = t.act; t.act = null; try { if (A.onEnd) A.onEnd(t, true); } catch (e) { /* */ } }   // 对手的招被我打断了：影子立刻停下，不再把剩下的动作播完
      if (w) game.onPlayerHurt(t, dmg, a); else game.onPlayerHit(t, dmg, crit, counter, !!(fl & 4));
    }
  },
  guestStart(d) {
    if (this.role !== 'guest' || this.state !== 'setup') return;
    d.a = duelKitSafe(d.a); d.b = duelKitSafe(d.b); if (!d.a || !d.b) { this.abort('对方的角色数据不对，决斗取消'); return; }
    withLoading(this.bundles(d.a, d.b), () => {
      if (this.state !== 'setup') return;
      clearTimeout(this.setupT);
      this.freeze(); msRoomReset();
      ents.length = 0; projs.length = 0; fxList.length = 0; drops.length = 0; groundFx.length = 0; numList.length = 0;
      game.scene = 'test'; game.pvp = true; game.dungeon = null; game.lvl = DUEL_CFG.lv; game.timeStop = 0; game.cutin = null; game.slowmo = false;
      game.room = { x0: 0, x1: 1120, theme: d.theme || DUEL_THEME, seed: 11 }; buildRoomArt(game.room);
      const mk = (k, team) => {
        const p = makePlayer(k.cls, { team, kit: duelKit(k.cls, k.job, k.bar, k.wt), name: k.name, pad: new Pad() });
        p.kit.swOff = k.sw; duelStats(p); p.ghost = true; p.control = null; p.netMono = true; p.netBuf = []; p.netClip = 'idle'; p.netT = 0; p.update = duelViewUpdate;
        if (typeof avatarSetLook === 'function' && k.look) avatarSetLook(p.model, k.look);
        return p;
      };
      const A = mk(d.a, 'e'), B = mk(d.b, 'p');
      // 自己的角色：本地模拟（键盘直接操作），不是影子——对手是影子，applyHit 两边都不结算，伤害 / 受击以主机为准
      Object.assign(B, { ghost: false, pad: input, control: duelSelfControl, update: duelSelfUpdate, self: { mode: 'follow', hist: [], log: [], pend: [0, 0], corr: [0, 0], base: 0 } });
      const doAct0 = B.doAct;
      B.doAct = function (def, extra) { doAct0.call(this, def, extra); const S = this.self; if (S.mode === 'local' && !S.adopt) S.log.push({ k: duelActKey(this, def, extra), sk: (extra && extra.skill) || null, f: netDuel.inN, t: performance.now(), act: this.act }); };
      A.x = 330; A.y = B.y = DEPTH / 2; B.x = 790; A.face = 1; B.face = -1;
      ents.push(A, B); game.player = B; cmdLabel(d.b.cls);
      const V = this.view = { a: A, b: B, timer: DUEL_CFG.time, wins: [0, 0], round: 1, state: 'intro', msg: 'ROUND 1', msgT: 1, msgDur: 1,
        focusX() { return (this.a.x + this.b.x) / 2; }, update() { }, onKill() { }, drawOverlay(c) { duel.drawOverlay.call(this, c); } };
      game.duel = V; music.play('boss');
      this.state = 'fight'; this.recs = []; this.inN = 0; this.preds = [];
      game.hitGhost = (a, t, h, opt) => this.hitGhost(a, t, h, opt);
      this.send({ k: 'dready' });
    });
  },
  // 每个逻辑帧记录自己的按键（step 之前）
  record() {
    if (this.role !== 'guest' || this.state !== 'fight') return;
    let held = 0, taps = 0;
    for (let i = 0; i < DUEL_NET_ACTS.length; i++) { const a = DUEL_NET_ACTS[i]; if (input.is(a)) held |= 1 << i; if (input.hit(a)) taps |= 1 << i; }
    if (isTyping()) held = taps = 0;
    this.recs.push([held, taps, ++this.inN]);   // 带上帧号：丢了 / 合并了几帧，两边也不会错位
    if (taps || this.recs.length >= 2) { this.send({ k: 'in', l: this.recs }); this.recs = []; }
  },
  // 每个逻辑帧之后：记下用完第 inN 帧输入时本地的位置（主机处理完同一帧时应该也在这里）
  recordPos() {
    const B = this.view && this.view.b, S = B && B.self; if (this.role !== 'guest' || this.state !== 'fight' || !S || S.mode !== 'local') return;
    S.hist.push([this.inN, B.x, B.y, S.corr[0], S.corr[1]]); if (S.hist.length > 180) S.hist.splice(0, S.hist.length - 180);
  },
  onSnap(d) {
    const V = this.view; if (!V || !duelRowOk(d.a) || !duelRowOk(d.b) || !d.cool || !Array.isArray(d.w)) return;
    const now = performance.now();
    const B = V.b, local = B.self.mode === 'local', mp0 = B.mp, t = netClock(this.clk || (this.clk = {}), d.ck, now, 33, 50);   // ck：快照是主机哪一帧的（主机时钟）
    for (const [p, r] of [[V.a, d.a], [V.b, d.b]]) {
      const [x, y, z, f, st, clip, at, hp, mp, inv, sa, burn, ad, dd, dead, hpMax, mpMax, rcd, th, sd = 0, scd = 0] = r;
      p.reboundCd = rcd || 0; p.techHold = !!th; if (th && now - (p._crFx || 0) > 220) { p._crFx = now; fxAura(p, '#8fd8ff', 0.28); }   // 受身蹲伏：冷却 / 蹲伏提示
      p.netBuf.push({ t, x, y, z, f }); p.netDelay = this.clk.delay; if (p.netBuf.length > 20) p.netBuf.splice(0, p.netBuf.length - 20);
      p.netSt = COOP_ST[st] || 'idle'; p.netClip = clip; p.netT = at; p.netT0 = now;
      p.hp = hp; p.mp = mp; p.hpMax = hpMax; p.mpMax = mpMax; p.invul = inv ? 0.05 : 0; p.superArmor = sa ? 0.05 : 0; p.burning = !!burn; p.cmb.airDmg = ad; p.cmb.downDmg = dd; p.cmb.standDmg = sd; p.cmb.secDmg = scd;
      p.dead = !!dead; p.last = { x, y, z, f, t: now };
    }
    const G = B.act; if (G && G.netGrab && G.relT === undefined) { if (V.a.netSt === 'held') G.netHeld = true; else if (G.netHeld) G.relT = B.actT; else if (d.iq > G.netGrabN + 2) G.netGrab = false; }
    V.timer = d.tm; V.round = d.r; V.wins = d.w; if (d.st === 'ko' && V.state === 'fight' && V.timer > 0) { const L = d.a[14] ? V.a : V.b, K = L === V.a ? V.b : V.a; feelKO(L, L.x < K.x ? -1 : 1); } V.state = d.st; V.guardT = +d.gd || 0;
    const msg = this.flip(d.msg);
    if (msg !== V.msg || d.mt > V.msgT + 0.3) { V.msg = msg; V.msgT = d.mt; V.msgDur = d.md; }
    if (!local) { B.cool = {}; for (const k in d.cool) B.cool[k] = d.cool[k]; }
    else {   // 本地模拟中：冷却取两边较长的、MP 取较少的（主机的数据晚一个往返，本地刚放的技能它还不知道）
      for (const k in d.cool) B.cool[k] = Math.max(B.cool[k] || 0, d.cool[k]);
      const mp1 = B.mp; B.mp = Math.min(mp0, B.mp);
      if (d.st !== 'fight' || DUEL_HURT_ST.has(B.netSt) || B.dead) duelSelfFollow(B);
      else if (d.iq !== undefined) this.reconcile(B, d.iq, d.cool, mp1);
    }
    if (d.cr && B.self.mode === 'follow' && isSf(B) && Array.isArray(d.cr.nt) && d.cr.nt.length === 2 && d.cr.nt.every(Number.isFinite)) [B.nitro, B.nitroCd] = d.cr.nt;   // 跟随主机时本地不跑推进器计时，直接抄
    if (d.cr && !B.self.log.some(e => e.sk && !e.ok && e.f > d.iq)) {   // 还有主机没处理到的出招时先不动，等它处理完
      if (Array.isArray(d.cr.fs) && d.cr.fs.every(Number.isFinite)) { const [n, t0, t1] = d.cr.fs; B._fsm = { n, last: game.t - t0 }; B._fsDuel = game.duel; B._fsDuelT = game.t - t1; }
      if (d.cr.pi >= 0) B._piDryT = game.t - d.cr.pi;
    }
    if (Array.isArray(d.hs)) this.onHits(d.hs, d.iq);
    if (d.st === 'result' && !this.resultShown) { this.resultShown = true; V.msgT = 99; }
  },
  flip(m) { return m === 'YOU WIN' ? 'YOU LOSE' : m === 'YOU LOSE' ? 'YOU WIN' : m; },   // 主机的输赢文字是从主机角度写的
  onAct(d) {
    const V = this.view; if (!V) return;
    const g = d.w === 0 ? V.a : V.b, S = g.self;
    if (S && S.mode === 'local') {   // 自己的出招：本地已经先出过（同一招、还没对上号的）就不重播；没出过 = 本地判断和主机不一致，以主机为准现在补上
      const now = performance.now(), key = d.s ? d.s + (d.rk || '') : d.b || d.c; S.log = S.log.filter(e => now - e.t < 3000);
      const e = S.log.find(e => !e.ok && e.k === key); if (e) { e.ok = true; return; }
      S.adopt = true;
    }
    g.face = d.f < 0 ? -1 : 1; g.replayT = performance.now();
    try {
      let def = null, extra; if (d.b) shadowActs(g, d.pi);
      if (d.s && SKILLS[d.s] && SKILLS[d.s].act) { const lv = clamp(d.lv | 0, 1, 60); g.kit.lv[d.s] = lv; if (GB_SWORD.has(d.s)) g._gbStepT = d.gs ? game.t : 0; extra = { skill: d.s, lv, type: SKILLS[d.s].type || g.dmgType, speed: d.sp > 0 ? Math.min(5, d.sp) : SKILLS[d.s].cast ? 'cspd' : 1 }; def = d.s === 'rikiken' && d.rk >= 1 && d.rk <= rkSegs(swWt(g)).length ? rkStage(lv, g, d.rk | 0) : d.fo && g.act && g.act.follow ? g.act.follow(g) : SKILLS[d.s].act(lv, g); }
      else if (d.b) def = d.b === 'back' ? (g.acts && g.acts.back) || BACKSTEP : g.acts && g.acts[d.b];
      if (!def) def = { name: d.c || 'idle', clip: d.c || 'idle', dur: d.du || 0.4 };
      if (!d.s && d.sp > 0) extra = { speed: Math.min(5, d.sp) };
      if (d.vc) extra = { ...extra, viaCancel: true };
      g.doAct(def, extra);   // 决斗里觉醒的定格 / 插图两边都要看到：这里不屏蔽 timeStop / cutin
    } catch (e) { console.error('决斗动作重放出错', e); }
    if (S) S.adopt = false;
  },
  // 本地模拟的自己 vs 主机：主机处理完第 iq 帧输入时的位置 − 本地同一帧的位置（扣掉那之后已经做过的校正）= 还差多少，接下来几帧慢慢补上；差太多直接对齐
  reconcile(B, iq, cool, mp) {
    const S = B.self;
    for (const e of S.log) {   // 主机处理完那一帧之后 15 帧（0.25 秒）还没出：主机没认这一招，动作收回，冷却 / MP / 装填也退回主机的
      if (e.ok || iq < e.f + 15) continue;
      e.ok = true;
      if (e.sk) { B.cool[e.sk] = cool[e.sk] || 0; B.mp = mp; const n = (SKILLS[e.sk] || {}).charges, Q = B.charges && B.charges[e.sk]; if (n && Q) Q.n = Math.min(n, Q.n + 1); }
      if (e.act === B.act && B.netSt !== 'act') { B.interrupt(); B.setState('idle'); }
    }
    const h = S.hist.find(e => e[0] === iq); if (!h) return;
    const ex = B.last.x - h[1] - (S.corr[0] - h[3]), ey = B.last.y - h[2] - (S.corr[1] - h[4]);
    if (Math.hypot(ex, ey) > 150) { B.x += ex; B.y += ey; S.corr[0] += ex; S.corr[1] += ey; S.pend = [0, 0]; } else S.pend = [ex, ey];
  },
  /* ---------------- 结束 ---------------- */
  onEnd(d) {
    if (!this.active()) return;
    const meIdx = this.role === 'host' ? 0 : 1, w = d.w || [0, 0], win = d.winner === meIdx, draw = d.winner < 0;
    this.result = { win, draw, wins: [w[meIdx], w[1 - meIdx]] };
    this.state = 'end'; this.endT = performance.now();
    chatSys(`决斗结束：${draw ? '平局' : win ? '你赢了' : '你输了'}（${this.result.wins[0]} : ${this.result.wins[1]}）`);
    bus.emit('pvpResult', { win, vs: this.peer.name, wins: this.result.wins, draw });
    setTimeout(() => this.backToTown(), 1500);
  },
  abort(msg) {
    if (!this.active()) return;
    const inDuel = this.state === 'fight' || this.state === 'end';
    if (msg) { chatSys(msg); toastMsg(msg, '#ffb08a'); }
    if (this.room) net.send({ t: this.role === 'host' ? 'room:close' : 'room:leave' });
    if (inDuel) this.backToTown(); else this.reset();
  },
  backToTown() {
    if (!this.saved && this.state === 'none') return;
    const S = this.saved;
    if (this.room && this.role === 'host') net.send({ t: 'room:close', why: 'end' });
    else if (this.room) net.send({ t: 'room:leave' });
    game.pvp = false; game.pvpNet = false; game.hitSink = game.hitGhost = null; game.duel = null; game.timeStop = 0; game.cutin = null; game.slowmo = false; duel.state = 'none';
    ents.length = 0; projs.length = 0; fxList.length = 0; groundFx.length = 0; numList.length = 0;
    if (S) inv.quick = S.quick;
    this.reset();
    if (save.data) return startGameNow(save.data.cls);
  },
  reset() { clearTimeout(this.setupT); clearTimeout(this.restoreT); if (this.netWait) { this.netWait = false; game.paused = false; } Object.assign(this, { peerLag: false, resumed: false, role: null, state: 'none', room: null, peer: null, inQ: [], recs: [], clk: null, saved: null, view: null, result: null, resultShown: false, peerKit: null, myKit: null }); },
  tick() {
    // 自己断线或对方断线时两边都暂停（对方没法操作，不能白挨打），恢复后继续
    if (this.role && this.state === 'fight') { const wait = !net.connected || !!this.peerLag; if (wait !== !!this.netWait) { this.netWait = wait; game.paused = wait; } }
    if (this.role === 'host' && this.state === 'fight') {
      const now = performance.now();
      if (now - this.lastSnap >= 150) this.hostSnap();   // 平时由逻辑步发（afterStep）；暂停 / 觉醒定格时逻辑步不走，这里兜底
      if (duel.state === 'result' && !this.sentEnd) {
        this.sentEnd = true; const R = duel.result || { winner: -1, wins: duel.wins };
        this.send({ k: 'dend', winner: R.winner, w: R.wins }); this.onEnd({ winner: R.winner, w: R.wins });
      }
    }
  },
};
// 对手发来的角色数据 / 快照先看一眼对不对：职业、技能要认识，数字要是数字（坏数据会把位置、时钟算成 NaN）
function duelKitSafe(k) {
  if (!k || typeof k !== 'object' || !Object.prototype.hasOwnProperty.call(CLASSES, k.cls)) return null;
  const C = CLASSES[k.cls], sw = {}; if (k.sw && typeof k.sw === 'object') for (const id in k.sw) if (SKILLS[id]) sw[id] = !!k.sw[id];
  const lk = {}; if (Array.isArray(k.lk)) for (const id of k.lk) if (typeof id === 'string' && SKILLS[id]) lk[id] = true;
  return { cls: k.cls, job: C.jobs && C.jobs[k.job] ? k.job : null, wt: duelWtype(k.cls, C.jobs && C.jobs[k.job] ? k.job : null, k.wt), lv: k.lv && typeof k.lv === 'object' ? k.lv : {}, bar: Array.isArray(k.bar) ? k.bar.slice(0, SKILL_SLOTS).map(id => typeof id === 'string' && SKILLS[id] ? id : null) : [], name: String(k.name || C.name).slice(0, 24), look: k.look && typeof k.look === 'object' ? k.look : null, sw, cmdLock: lk };
}
const duelRowOk = r => Array.isArray(r) && r.length >= 19 && r.every((v, i) => i === 5 ? typeof v === 'string' : Number.isFinite(v));
// 对方那边的影子（决斗）：位置按快照（对手插值，自己预测），动作重放
function duelViewUpdate(dt) {
  if (this.flash > 0) this.flash -= dt;
  if (this.hitstop > 0) { this.hitstop -= dt; if (this.hitstop < 0.005) this.hitstop = 0; return; }
  this.stT += dt;
  let spd = 1;
  if (this.act) { try { spd = coopActStep(this, dt); } catch (e) { this.act = null; } }
  if (this.act && this.netSt !== 'act' && performance.now() - (this.replayT || 0) > 200) { const a = this.act; this.act = null; try { if (a.onEnd) a.onEnd(this, true); } catch (e) { /* */ } }
  coopInterp(this, dt, 40);
  if (this.act) { this.animT += dt * spd; this.animate(dt); return; }
  if (this.predHurt) {   // 我刚打中它：主机的受击状态还在路上，先播受击姿势
    if (DUEL_HURT_ST.has(this.netSt) || performance.now() > this.predHurt) this.predHurt = 0;
    else { if (this.st !== 'hit') this.setState('hit'); this.animT += dt; this.animate(dt); return; }
  }
  const want = this.netSt || 'idle'; if (this.st !== want) this.setState(want);
  const clip = this.clips[this.netClip] ? this.netClip : 'idle';
  if (this.clipName !== clip) { this.clipName = clip; this.animT = this.netT || 0; }
  else { this.animT += dt; const w2 = (this.netT || 0) + (performance.now() - (this.netT0 || 0)) / 1000; if (Math.abs(this.animT - w2) > 0.25) this.animT = w2; }
  samplePose(this.clips[this.clipName] || this.clips.idle, this.animT, this.pose);
}
// 对方页面上自己的角色：local = 本地模拟（键盘直接操作，按下当帧出招），follow = 跟随主机快照（被打中 / 倒地 / 被抓 / 回合之间 / 刚开场）
// 影子（别人的角色）不跑被动刷新：重放普攻前先按他的转职 / BUFF 选好普攻表，不然剑影第 4 刀、战斗法师 / 魔女的普攻在基础表里找不到（组队刷图也用，net/coop.js）
function shadowActs(g, fists) {
  if (!g.ghost || g.enStage || g._pmSuit) return;
  if (fists && g.cls === 'priest') { g.acts = piFistActs(g); return; }
  const f = { sword: swordActs, priest: priestActs, fighter: fighterActs, mage: isWitch(g) ? witchActs : mageActs }[g.cls];
  if (f) g.acts = f(g);
}
const DUEL_HURT_ST = new Set(['hit', 'air', 'down', 'getup', 'held', 'dead']), DUEL_FREE_ST = new Set(['idle', 'walk', 'run']);
function duelSelfControl(e, dt) { if (e.self.mode === 'local') playerControl(e, dt); }
function duelSelfUpdate(dt) {
  const S = this.self;
  if (S.mode === 'follow') {
    duelViewUpdate.call(this, dt);
    if (game.duel && game.duel.state === 'fight' && !this.dead && !this.act && DUEL_FREE_ST.has(this.netSt)) duelSelfLocal(this);   // 主机那边能自由行动了：接着本地模拟
    return;
  }
  Ent.prototype.update.call(this, dt);
  const k = 1 - Math.exp(-10 * dt), dx = S.pend[0] * k, dy = S.pend[1] * k;   // 往主机的位置收敛（误差在 reconcile 里算）
  S.pend[0] -= dx; S.pend[1] -= dy; S.corr[0] += dx; S.corr[1] += dy; this.x += dx; this.y += dy;
}
function duelSelfLocal(p) { const S = p.self; S.mode = 'local'; S.hist.length = 0; S.log.length = 0; S.pend = [0, 0]; p.vx = p.vy = p.vz = 0; p.z = 0; p.setState('idle'); }
function duelSelfFollow(p) { const S = p.self; S.mode = 'follow'; S.pend = [0, 0]; p._cmdQ = null; if (p.act) p.interrupt(); p.vx = p.vy = p.vz = 0; p.setState(p.netSt || 'idle'); }
// 出招的名字，和主机的出招事件（hostAct → da）同一套：技能 id / acts 里的键（普攻 atk1…、后跳 back）/ 片段名
function duelActKey(p, def, extra) {
  if (extra && extra.skill) return extra.skill + (def.rk ? def.name.slice(2) : '');
  if (def === BACKSTEP || (p.acts && def === p.acts.back)) return 'back';
  if (p.acts) for (const k in p.acts) if (p.acts[k] === def) return k;
  return def.clip || def.name;
}
// 每个逻辑帧之前：记录对方的输入
const _duelStep = step;
step = function (dt) {
  const on = netDuel.state === 'fight', R = netDuel.role;
  if (on && R === 'guest') netDuel.record();
  else if (on && R === 'host' && duel.b && duel.state === 'fight' && (duel.b.hitstop > 0 || game.timeStop > 0)) netDuel.feed(duel.b);   // 顿帧 / 觉醒定格时 control 不跑，输入照样按帧收：不然每打中一下队列就多积几帧，对方越打越慢
  const r = _duelStep(dt);
  if (on && R === 'guest') netDuel.recordPos();
  if (on && R === 'host' && netDuel.state === 'fight') netDuel.afterStep();
  return r;
};
setInterval(() => netDuel.tick(), 16);
/* ---------------- 邀请 ---------------- */
function netDuelAsk(p) {
  if (!p || !net.connected) { toastMsg('没有连上服务器', '#ff9a6a'); return; }
  if (game.scene !== 'town') { toastMsg('在城镇里才能发起决斗', '#ffd0a0'); return; }
  if (typeof coop !== 'undefined' && coop.active()) { toastMsg('地下城里不能发起决斗', '#ffd0a0'); return; }
  netDuel.asking = { id: p.id, name: p.name, t: Date.now() };
  net.send({ t: 'duel:ask', to: p.id });
}
net.on('duel:asked', m => {
  const f = m.from, busy = game.scene !== 'town' || (typeof coop !== 'undefined' && coop.active()) || !game.player || netDuel.active();
  if (busy) { net.send({ t: 'duel:decline', from: f.id, why: 'busy' }); chatSys(`${f.name} 向你发起了决斗（你正忙，已自动拒绝）`); return; }
  const warn = f.build && f.build !== netBuild();
  sfx.open && sfx.open();
  netAsk('duelask', { title: '决斗邀请', block: false, timeout: 19000,
    text: `<b>${escHtml(f.char ? f.char.name : f.name)}</b>（${escHtml(f.char ? netCharLine(f.char) : '')}，账号 ${escHtml(f.name)}）向你发起决斗！<br><span class="small dim">${DUEL_CFG.rounds > 1 ? DUEL_CFG.rounds + ' 局 ' + (Math.floor(DUEL_CFG.rounds / 2) + 1) + ' 胜' : '一局定胜负'}，每局 ${DUEL_CFG.time} 秒；双方属性由天平系统统一，不影响装备和存档。</span>` +
      (warn ? '<br><span style="color:#ffb08a">对方的游戏版本和你不一样，请双方刷新页面后再决斗。</span>' : ''),
    okText: '接受决斗', cancelText: '拒绝',
    ok: () => net.send({ t: 'duel:accept', from: f.id }), cancel: () => net.send({ t: 'duel:decline', from: f.id }) });
});
net.on('duel:cancelled', () => { if (menus.isOpen('nd_duelask')) menus.close('nd_duelask'); chatSys('对方取消了决斗邀请'); });
net.on('duel:declined', m => { netDuel.asking = null; const t = m.why === 'timeout' ? `${m.by} 没有回应决斗邀请` : m.why === 'busy' ? `${m.by} 正忙，没法决斗` : `${m.by} 拒绝了决斗`; chatSys(t); toastMsg(t, '#ffb08a'); });
net.on('room', m => netDuel.onRoom(m));
const netDuelRanked = () => !!(netDuel.room && netDuel.room.meta && netDuel.room.meta.arena);   // 决斗场排位赛：中途掉线 / 离开按逃跑判负（服务端结算，见 server/modules/arena.js）
net.on('room:closed', m => {
  if (!netDuel.room || m.id !== netDuel.room.id) return;
  const ranked = netDuelRanked(); netDuel.room = null;
  if (netDuel.state === 'end' || netDuel.state === 'none') return;
  netDuel.abort(m.why === 'host-lost' || m.why === 'peer-left' || m.why === 'timeout' ? `对方掉线了，决斗结束${ranked ? '（排位赛按对方逃跑结算）' : '（不计胜负）'}` : '对方离开了决斗');
});
net.on('room:left', m => { if (netDuel.room && m.id === netDuel.room.id && netDuel.state !== 'end') netDuel.abort(`对方掉线了，决斗结束${netDuelRanked() ? '（排位赛按对方逃跑结算）' : '（不计胜负）'}`); });
net.on('room:lag', m => { if (netDuel.room && m.id === netDuel.room.id && netDuel.active()) { netDuel.peerLag = m.on; if (!m.on) netDuel.relink(); chatSys(m.on ? '对方的连接中断了，决斗暂停，等待重连…' : '对方重新连上了，决斗继续'); } });
net.on('r', m => {
  if (!netDuel.room || !netDuel.peer || m.f !== netDuel.peer.id) return;
  const d = m.d;
  if (netDuel.role === 'host') {
    if (d.k === 'dk') netDuel.onGuestKit(d.kit);
    else if (d.k === 'dready') netDuel.hostStart();
    else if (d.k === 'in' && netDuel.state === 'fight') netDuel.onInput(d.l);
  } else {
    if (d.k === 'dstart') netDuel.guestStart(d);
    else if (d.k === 'ds' && netDuel.state === 'fight') netDuel.onSnap(d);
    else if (d.k === 'da' && netDuel.state === 'fight') netDuel.onAct(d);
    else if (d.k === 'dend') netDuel.onEnd(d);
  }
});
// 断线：自己重连回来时如果房间已经没了（超时），结束决斗
// 重连后等服务端补发房间（resume）；服务端重启过就多等一会儿（要等双方重新登记）
bus.on('netOpen', e => {
  if (!netDuel.active() || netDuel.state === 'end') return;
  netDuel.resumed = false; clearTimeout(netDuel.restoreT);
  netDuel.restoreT = setTimeout(() => { if (netDuel.active() && netDuel.state !== 'end' && !netDuel.resumed) netDuel.abort(e && e.restarted ? '服务器重启了，决斗没能恢复，返回城镇' : '和对手的连接断开太久，决斗结束'); }, e && e.restarted ? 25000 : 4000);
});
bus.on('netClose', () => { if (netDuel.active()) chatSys('和服务器的连接断开了，正在重连…'); });
// 决斗中：主机那边的结算界面不要“按 X 再来一局”（结束后双方自动回城）
const _duelUpdate = duel.update;
duel.update = function (dt) { if (netDuel.role === 'host' && this.state === 'result') { this.t += dt; return; } return _duelUpdate.call(this, dt); };
// 结算画面：联机决斗不显示“按 X 再来一局”，改成“即将返回城镇”
const _duelDraw = duel.drawOverlay;
duel.drawOverlay = function (c) {
  if (!netDuel.active() || this.state !== 'result') return _duelDraw.call(this, c);
  const s = this.state, mt = this.msgT, md = this.msgDur; this.state = 'ko'; this.msgT = 99; this.msgDur = 99;
  try { _duelDraw.call(this, c); } finally { this.state = s; this.msgT = mt; this.msgDur = md; }
  c.save(); c.textAlign = 'center'; c.font = 'bold 16px "PingFang SC",sans-serif'; c.lineWidth = 4; c.strokeStyle = '#1a0806';
  const t = `${this.wins[0]} : ${this.wins[1]}　即将返回城镇…`; c.strokeText(t, WW / 2, 268); c.fillStyle = '#fff'; c.fillText(t, WW / 2, 268); c.restore();
};
// 决斗场窗口（维尔·克鲁 / P 键）：登录后多一栏“好友决斗”
const _wDuel = menus.w_duel;
menus.w_duel = function (arg) {
  const el = _wDuel.call(this, arg);
  if (!netOn() || !el) return el;
  const bd = el.querySelector('.duelwin'); if (!bd) return el;
  const box = h('div', { class: 'col', style: 'gap:.35em;margin-top:.4em;padding-top:.5em;border-top:.06em solid rgba(232,194,106,.3)' }, h('b', {}, '好友决斗（真人对战）'));
  const on = netFriends.list.filter(f => f.online);
  if (!on.length) box.append(h('div', { class: 'small dim' }, '没有在线的好友。也可以在城镇里点其他玩家选“发起决斗”。'));
  for (const f of on) box.append(h('div', { class: 'row', style: 'gap:.5em;align-items:center' }, h('span', { style: 'flex:1' }, f.name, f.char ? h('span', { class: 'small dim' }, '  ' + netCharLine(f.char)) : null),
    h('button', { class: 'btn', onclick: () => { this.close('duel'); netDuelAsk({ id: f.id, name: f.name, char: f.char }); } }, '发起决斗')));
  bd.append(box);
  return el;
};
// 决斗中聊天框是隐藏的：在右下角显示到服务器的延迟
netUiHooks.push(c => {
  if (!netDuel.active() || !game.duel) return;
  const r = net.connected ? Math.round(net.rtt) : -1;
  uiText(r < 0 ? '● 连接中断' : `● 延迟 ${r} ms`, 1900, 1066, { size: 18, align: 'right', color: r < 0 ? '#ff6a5a' : r < 100 ? '#6aff8a' : r < 300 ? '#ffd24a' : '#ff8a4a', sw: 3 });
});
