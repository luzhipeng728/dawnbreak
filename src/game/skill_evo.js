/* =====================================================================
   技能进化：同一招两种形态二选一（docs/SKILL_EVO.md）
   - 每个转职 6 招能进化（表在 content/skill_evo.js），每招两种形态，随时免费换；进化点 Lv.30 / 38 / 46 / 54 / 62 各 1 点
   - 选了什么存在 save.data.evo[技能 id] = 1 | 2；决斗场一律不生效（两边公平）
   - 形态 = 几种通用效果（EVO_MODS）拼起来，数值和说明都从这里算，文字不会和实际对不上
   - evoCur（engine/fx.js）= 正在跑的是哪一次施放（undefined = 不在任何回调里；null = 在，但那一招没进化）：动作的事件、它放出的投射物 / 特效 / 定时器 / 召唤物都继承这一次施放，
     所以飞出去以后才打中的、落地才炸的，也按形态算（Ent.update / updateFx / updateProjs / game.timers 进出时设置）
   ===================================================================== */
const EVO_LV = [30, 38, 46, 54, 62];
const EVO_COL = ['', '#ffb347', '#5ad8ff'];
/* ---- 通用效果：set = 改哪些倍率；txt = 说明（S = 技能）；k = 给窗口画标签的短名 ---- */
const EVO_MODS = {
  big: { k: '重击', set: { cd: 1.8, dmg: 2, size: 1.15, mp: 1.6 }, txt: () => '伤害 ×2、范围 +15%；冷却 ×1.8，耗蓝 ×1.6' },
  stack: { k: '充能', set: { stack: 2, reload: 0.55, dmg: 0.6 }, txt: S => S.charges ? `最多多存 1 次（共 ${S.charges + 1} 次）` : '能存 2 次，每次伤害 60%，补一次只要原来冷却的 55%' },
  swift: { k: '快放', set: { spd: 1.35, rec: 0.4, cd: 0.92 }, txt: () => '出手快 35%，打完马上能动；冷却 −8%' },
  wide: { k: '大范围', set: { size: 1.3 }, txt: () => '范围 +30%' },
  gather: { k: '聚怪', txt: () => '出手先把前方的敌人吸到身前' },
  guard: { k: '护身', txt: () => '施放中霸体，受到的伤害 −35%，打完再留 2 秒' },
  drain: { k: '吸血', txt: () => '每打中一个敌人回 1.2% 生命，一次最多 8%' },
  haste: { k: '加速', txt: () => '放完 6 秒内移速 +15%、攻速 +12%' },
  crush: { k: '破甲', txt: () => '打中的敌人 6 秒内多受你 10% 伤害' },
  exec: { k: '斩杀', txt: () => '敌人血量低于 40% 时伤害 +50%' },
  lord: { k: '克领主', txt: () => '打领主和精英伤害 +25%' },
  refund: { k: '回转', txt: () => '每打中一个不同的敌人冷却 −6%，最多 −36%' },
  hold: { k: '不打飞', txt: () => '不再把敌人打飞，让它们留在原地硬直' },
  echo: { k: '余爆', txt: () => '打完片刻后，挨过打的敌人再爆一次，伤害是刚才总和的 30%' },
  zone: { k: '余波', txt: () => '最后的落点留下 3 秒余波地带，总伤害是这一招的 35%' },
  splash: { k: '溅射', txt: () => '旁边没打中的敌人也会被溅到，伤害 45%' },
};
const EVO_ST = { burn: ['点燃', 4], shock: ['感电', 5], freeze: ['冰冻', 1.2], slow: ['减速', 5], stun: ['眩晕', 1], bleed: ['出血', 5], curse: ['诅咒', 6], poison: ['中毒', 5], blind: ['失明', 4] };
for (const s in EVO_ST) EVO_MODS[s] = { k: EVO_ST[s][0], st: s, txt: () => `打中的敌人${EVO_ST[s][0]} ${EVO_ST[s][1]} 秒` };
const EVO_MINOR = 1.06;   // 没有改伤害的形态统一多给一点，两种形态都不比原来弱
function evoBuild(id, k, spec) { const [n, m] = spec.split('|'); return evoFold(id, k, n, m.split('+')); }
function evoFold(id, k, n, mods) {
  const f = { id, k, n, mods, col: EVO_COL[k], cd: 1, dmg: 1, size: 1, mp: 1, spd: 1, rec: 1, stack: 0, reload: 1, st: [] };
  for (const x of mods) { const M = EVO_MODS[x]; if (!M) throw new Error(`技能进化 ${id}：没有效果 ${x}`); f[x] = f[x] || 1;
    for (const q in M.set || {}) f[q] = q === 'stack' ? M.set[q] : f[q] * M.set[q]; if (M.st) f.st.push(M.st); }
  f.stackN = mods.includes('stack') ? 1 : 0; if (!mods.includes('big') && !mods.includes('stack')) f.dmg *= EVO_MINOR;
  if (f.stackN && SKILLS[id] && SKILLS[id].charges) f.dmg /= EVO_MODS.stack.set.dmg;   // 本来就能存几次的：只多存 1 次，伤害不减
  f.txt = mods.map(x => EVO_MODS[x].txt(SKILLS[id] || {})); return f;
}
const EVO_BY_ID = {};   // 技能 id → [, 形态一, 形态二]
function defineEvo(job, rows) {
  for (const [id, a, b] of rows) EVO_BY_ID[id] = [null, evoBuild(id, 1, a), evoBuild(id, 2, b)];
  SKILL_EVO[job] = rows.map(r => r[0]);
}
const SKILL_EVO = {};
/* ---- 选择与点数 ---- */
const evoPoints = (lvl = game.lvl) => EVO_LV.filter(l => lvl >= l).length;
const evoPick = id => { const v = save.data && save.data.evo && save.data.evo[id]; return v === 1 || v === 2 ? v : 0; };
const evoDot = () => evoLeft() > 0 && (save.data.evoSeen || 0) < evoPoints() && SKILL_EVO[game.job].some(id => game.skillLv[id] > 0 && !evoPick(id));   // 红点：有点没用、也有招能选、这一点还没来看过
const evoUsed = (job = game.job) => (SKILL_EVO[job] || []).filter(evoPick).length;
const evoLeft = () => game.job && SKILL_EVO[game.job] ? Math.max(0, evoPoints() - evoUsed()) : 0;
function evoChoose(id, k) {   // 再点一次已选的 = 取消
  const E = save.data.evo ??= {}, cur = evoPick(id), p = game.player, left = p ? evoCdLeft(p, id) : 0;
  if (cur === k) { delete E[id]; sfx.click(); }
  else {
    if (!(game.skillLv[id] > 0)) { toastMsg(`先学会「${SKILLS[id].name}」`, '#ffb0a0'); sfx.error(); return false; }
    if (!cur && evoLeft() < 1) { const nx = EVO_LV[evoPoints()]; toastMsg(nx ? `进化点用完了：Lv.${nx} 再得 1 点，或先取消别的` : '进化点用完了：先取消别的', '#ffb0a0'); sfx.error(); return false; }
    E[id] = k; sfx.buff();
  }
  if (p) { evoCdSet(p, id, left); const F = evoFormOf(p, id), ev = F && evoNew(p, id, F); if (ev) ev.tailT = -9; if (p._evoLast) p._evoLast[id] = ev;
    for (const s of summonsOf(p)) if (s.bySkill === id) s._evo = ev; }
  save.write(); bus.emit('evoChange', { id, k: evoPick(id) }); return true;
}
// 还剩几成冷却（0 = 能放，1 = 刚放完）。充能形态：还差几次没补上就按差的那次算
function evoCdLeft(p, id) {
  const S = SKILLS[id], F = evoFormOf(p, id); if (S.charges) return 0;
  if (F && F.stackN) { const Q = p.charges && p.charges[id]; return !Q || Q.n >= 2 ? 0 : Q.n < 1 ? 1 : clamp(1 - Q.t / chargeReload(p, id), 0, 1); }
  return (p.cool[id] || 0) / skillCdMax(p, S);
}
function evoCdSet(p, id, k) {
  const S = SKILLS[id], F = evoFormOf(p, id); if (S.charges || k > 1.2) return;   // 1.2 以上：变身类用很大的数占着冷却，别动
  if (p.charges) delete p.charges[id];
  if (F && F.stackN && k > 0) { const r = chargeReload(p, id); p.charges[id] = { n: 0, t: r * (1 - k) }; p.cool[id] = r * k; } else p.cool[id] = k * skillCdMax(p, S);
}
// 这个人放这一招时用哪种形态（决斗不生效；影子 / 别的格斗者看自己身上的 evo 表）
function evoFormOf(p, id) {
  if (game.fate) return p && isHuman(p) ? fate.form(id) : null;   // 命运抉择：用这一局拼出来的（game/fate.js）
  const R = EVO_BY_ID[id]; if (!R || game.pvp || !p) return null;
  const k = p.ghost ? (p.evo && p.evo[id]) : isHuman(p) && !p.kit ? evoPick(id) : 0;
  return k ? R[k] : null;
}
/* ---- 装填：本来能存几次的 + 充能形态 ---- */
const chargeMax = (p, id) => { const S = SKILLS[id]; if (!S) return 0; const F = evoFormOf(p, id); return F && F.stackN ? (S.charges ? S.charges + 1 : 2) : S.charges || 0; };
const chargeReload = (p, id) => { const S = SKILLS[id]; return S.charges ? S.reload || 2 : (p.charges && p.charges[id] && p.charges[id].er) || S.cd * (p.cdMul || 1) * EVO_MODS.stack.set.reload; };
/* ---- 一次施放 ---- */
const evoNew = (p, id, f) => ({ p, id, f, t0: game.t, hitT: game.t, n: 0, sum: new Map(), win: new Map(), st: new Map(), seen: new Map(), heal: 0, healT: game.t, tailT: Infinity, x: p.x + p.face * 80, y: p.y, type: null, elem: null });
const evoOn = a => a.team !== 'p' ? null : evoCur !== undefined ? evoCur : (a.act && a.act.evo) || a._evo || null;
// 施放完成后：冷却、装填、出手特效
function evoCast(p, ev) {
  const f = ev.f, id = ev.id, S = SKILLS[id];
  if (f.stackN && !S.charges) { const Q = p.charges[id]; if (Q) { if (p.cool[id] > 0) Q.er = p.cool[id] * f.reload; p.cool[id] = Q.n > 0 ? Math.min(0.8, p.cool[id] || 0) : Math.max(0.1, chargeReload(p, id) - Q.t); } }
  else if (f.cd !== 1 && p.cool[id] > 0) p.cool[id] *= f.cd;
  const q = evoCur; evoCur = ev;
  if (f.col) fxEvoRing(p, f.col); if (f.gather) evoGather(p, ev);
  if (f.haste && p.buffs) p.buffs.evo_haste = { t: 6, mspd: 0.15, aspd: 0.12, name: f.n, col: f.col };
  ev.tailT = -9; evoTail(p, ev); evoCur = q;
}
function fxEvoRing(p, col) {
  addFx({ x: p.x, y: p.y - 0.4, dur: 0.38, lite: true, draw(c) { const k = this.t / this.dur, X = sx(this.x), Y = sy(this.y, 0), r = 18 + 46 * easeOut(k);
    c.save(); c.globalCompositeOperation = 'lighter'; c.strokeStyle = col; c.globalAlpha = 0.85 * (1 - k); c.lineWidth = 4 * (1 - k) + 1; c.beginPath(); c.ellipse(X, Y, r, r * 0.34, 0, 0, TAU); c.stroke();
    c.lineWidth = 1.5; for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + k * 2, x = X + Math.cos(a) * r * 0.8, y = Y + Math.sin(a) * r * 0.27; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - 26 * (1 - k)); c.stroke(); } c.restore(); } });
}
const evoMovable = t => !t.boss && !t.noGrab && !(t.weight > 2.2) && !t.heldBy && !rrProp(t);
function evoGather(p, ev) {
  const tx = p.x + p.face * 85, ty = p.y, L = ents.filter(t => foe(p, t) && !t.dead && t.invul <= 0 && evoMovable(t) && (t.x - p.x) * p.face > -70 && (t.x - p.x) * p.face < 380 && Math.abs(t.y - p.y) < 120);
  for (let i = L.length - 1; i >= 0; i--) { const t = L[i]; if (!t.puppet) continue; L.splice(i, 1); const d = (t.x - tx) * p.face; if (d > 20) applyHit(p, t, evoHitOf(ev, 0.01, { pull: true, knock: Math.min(900, d * 3.5), stun: 0.35 }), evoSrc(t, p)); }   // 组队的队员：怪在队长那边，发一下很轻的"拉过来"
  addFx({ x: tx, y: ty - 0.3, dur: 0.34, update(dt) { for (const t of L) if (!t.dead && evoMovable(t)) { const k = 1 - Math.pow(0.002, dt); t.x += (tx - t.x) * k * 0.9; t.y = clamp(t.y + (ty - t.y) * k * 0.8, 4, DEPTH - 4); } },
    draw(c) { const k = this.t / this.dur, X = sx(tx), Y = sy(ty, 36); c.save(); c.globalCompositeOperation = 'lighter'; c.strokeStyle = ev.f.col; c.lineWidth = 2.5; c.globalAlpha = 0.7 * Math.sin(k * Math.PI);
      for (let i = 0; i < 3; i++) { const r = (150 - i * 38) * (1 - k) + 14, a = k * 7 + i * 2.1; c.beginPath(); c.ellipse(X, Y, r, r * 0.5, 0, a, a + 2.4); c.stroke(); } c.restore(); } });
}
// 跟着这一次施放的脚本：护身、溅射、余爆、余波、冷却返还。打完一阵就收；召唤物之后又打中了，再起一轮（again：只管溅射 / 余爆 / 余波）
function evoTail(p, ev, again) {
  const f = ev.f; if (!(f.splash || f.echo || f.zone || (!again && (f.guard || f.refund)))) return;
  ev.tailT = game.t;   // 心跳：换房间会清掉所有脚本，靠它知道脚本还在不在
  addFx({ dur: 1e9, flushT: 0, idle: 0, update(dt) {
    ev.tailT = game.t; const live = p.act && p.act.evo === ev; this.idle = live ? 0 : this.idle + dt;
    if (p.dead || game.pvp) { ev.tailT = -9; this.t = this.dur; return; }
    if (f.guard && !again && this.idle < 2) { p.evoGuardT = game.t + 0.15; p.buffs.evo_guard = { t: 0.15, name: f.n, col: f.col }; if (live) p.superArmor = Math.max(p.superArmor, 0.1); }
    if (f.splash && (this.flushT += dt) >= 0.25) { this.flushT = 0; evoSplash(p, ev); }
    const quiet = game.t - ev.hitT; if (live || this.idle < 0.35 || (ev.n ? quiet < 0.75 : quiet < 4) && this.t < 14 || (f.guard && !again && this.idle < 2)) return;
    if (f.splash) evoSplash(p, ev);
    if (f.refund && !again && ev.sum.size) { const k = Math.min(0.36, 0.06 * ev.sum.size); if (p.cool[ev.id] > 0) { p.cool[ev.id] *= 1 - k; if (ev.sum.size > 1) fxText(`冷却 −${Math.round(k * 100)}%`, p.x, p.y, p.z + 120, { col: f.col, size: 10, dur: 0.7 }); } }
    if (f.echo) evoEcho(p, ev); if (f.zone && ev.sum.size) evoZone(p, ev);
    ev.sum.clear(); ev.tailT = -9; this.t = this.dur; }, draw() {} });
}
const evoHitOf = (ev, dmg, o) => ({ evoX: 1, evoId: ev.id, dmg, type: ev.type || 'phys', elem: ev.elem || undefined, sure: true, noCounterBonus: true, col: ev.f.col, knock: 0, stun: 0.2, ...o });
const evoSrc = (t, p) => ({ src: { x: t.x - p.face * 10, y: t.y, z: t.z, face: p.face }, mul: 1, proj: true, srcProj: { srcAct: null } });   // srcProj：不算当前动作打中的（不然余爆会让正在放的下一招提前能取消）
function evoSplash(p, ev) {
  const W = ev.win; if (!W.size) return; const out = new Map();
  for (const [s, v] of W) if (ents.includes(s)) for (const o of ents) if (o !== s && foe(p, o) && !o.dead && !W.has(o) && o.invul <= 0 && Math.abs(o.x - s.x) < 150 && Math.abs(o.y - s.y) < 70) out.set(o, Math.max(out.get(o) || 0, v));
  W.clear(); for (const [o, v] of out) { fxBurst(o.x, o.y, o.z + 40, 90, ev.f.col); applyHit(p, o, evoHitOf(ev, v * 0.45), evoSrc(o, p)); }
}
function evoEcho(p, ev) {
  let i = 0; for (const [t, v] of ev.sum) if (!t.dead && !t.remove && ents.includes(t) && i++ < 12) { fxBurst(t.x, t.y, t.z + 45, 170, ev.f.col); fxShock(t.x, t.y, 70, ev.f.col); applyHit(p, t, evoHitOf(ev, v * 0.3, { heavy: true, stun: 0.45 }), evoSrc(t, p)); }
  if (i) { sfx.boom(0.35); cam.shake = Math.max(cam.shake, 3); }
}
function evoZone(p, ev) {
  const R = 125, x = ev.x, y = ev.y, v = Math.max(...ev.sum.values()) * 0.35 / 6, col = ev.f.col;
  addFx({ x, y: y - 0.5, dur: 3.1, tick: 0.2, update(dt) { if ((this.tick -= dt) > 0) return; this.tick = 0.5; for (const t of ents) if (foe(p, t) && !t.dead && t.z < 60 && Math.hypot(t.x - x, (t.y - y) / 0.4) < R) applyHit(p, t, evoHitOf(ev, v, { stun: 0.08 }), evoSrc(t, p)); },
    draw(c) { const k = this.t / this.dur, a = k < 0.1 ? k * 10 : k > 0.8 ? (1 - k) * 5 : 1, X = sx(x), Y = sy(y, 0); c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.28 * a; c.fillStyle = col; c.beginPath(); c.ellipse(X, Y, R, R * 0.4, 0, 0, TAU); c.fill();
      c.strokeStyle = col; c.globalAlpha = 0.7 * a; c.lineWidth = 2; for (let i = 0; i < 3; i++) { const q = (this.t * 0.9 + i / 3) % 1; c.globalAlpha = 0.6 * a * (1 - q); c.beginPath(); c.ellipse(X, Y, R * (0.25 + 0.75 * q), R * 0.4 * (0.25 + 0.75 * q), 0, 0, TAU); c.stroke(); } c.restore(); } });
}
/* ---- 伤害结算里的三个口子（engine/combat.js applyHit） ---- */
function evoHit(ev, t, h) { return ev.f.hold && !t.boss && !h.grab && !h.throwHit && t.st !== 'air' && t.st !== 'down' && t.z <= 2 && (h.launch || h.down || h.spike || h.knock === undefined || h.knock > 0) ? { ...h, launch: 0, down: false, spike: 0, knock: 0, stun: Math.max(h.stun || 0.32, 0.5) } : h; }
const evoMul = (ev, t) => { const f = ev.f; return f.dmg * (f.exec && t.hp < t.hpMax * 0.4 ? 1.5 : 1) * (f.lord && (t.boss || t.elite) ? 1.25 : 1); };
function evoAfter(ev, a, t, h, k) {
  const f = ev.f, p = ev.p, fresh = !(ev.seen.get(t) > game.t - 6), c = (h.dmg ?? 1) * k * f.dmg;
  if (game.t - ev.tailT > 0.3) { ev.sum.clear(); ev.win.clear(); evoTail(p, ev, true); }
  ev.n++; ev.hitT = game.t; ev.x = t.x; ev.y = t.y; ev.type = h.type || (a.act && a.act.type) || ev.type || a.dmgType; ev.elem = h.elem || (a.act && a.act.elem) || ev.elem;
  ev.sum.set(t, (ev.sum.get(t) || 0) + c); if (f.splash) ev.win.set(t, (ev.win.get(t) || 0) + c);
  if (fresh) ev.seen.set(t, game.t); if (game.t - ev.healT > 10) { ev.heal = 0; ev.healT = game.t; }
  if (f.drain && fresh && !p.dead && ev.heal < 0.08) { const k1 = Math.min(0.012, 0.08 - ev.heal); ev.heal += k1; const n = Math.min(p.hpMax - p.hp, Math.round(p.hpMax * k1)); if (n > 0) { p.hp += n; addNumber(n, p.x, p.y, p.z, { heal: true }); } }
  if (f.crush) t.evoCrushT = game.t + 6;  if (f.st.length && !(ev.st.get(t) > game.t - 4)) { ev.st.set(t, game.t); for (const s of f.st) addStatus(t, s, EVO_ST[s][1], { src: p, dps: atkOf(p, ev.type || 'phys') * 0.06, hitDmg: s === 'shock' ? atkOf(p, ev.type || 'phys') * 0.03 : 0 }); }
}
// 放大的形态：特效和投射物跟着画大（以它自己的位置为中心）
function evoStamp(o, noScale, ev = evoCur) { o._evo = ev; if (!noScale && ev.f.size > 1) evoScaleDraw(o, ev.f.size, ev.p); }
function evoScaleDraw(o, k, p) {
  const d0 = o.draw; if (!d0) return; const X0 = p.x, Y0 = p.y;
  o.draw = function (c, q) { const s = q || this, o2 = s.x !== undefined ? s : s.s && s.s.x !== undefined ? s.s : s.ent && s.ent.x !== undefined ? s.ent : null, X = sx(o2 ? o2.x : X0), Y = sy(o2 ? o2.y : s.y ?? Y0, o2 && o2.z || 0); c.save(); c.translate(X, Y); c.scale(k, k); c.translate(-X, -Y); d0.call(this, c, q); c.restore(); };
}
// 新得到进化点：提醒一次
bus.on('levelUp', () => { if (EVO_LV.includes(game.lvl) && game.job && SKILL_EVO[game.job]) setTimeout(() => toastMsg(`得到 1 个进化点：${kt('按 ' + keyName('skills'), '点「技能」')} ▸ 技能进化，给一个主力技能选一种形态`, '#5ad8ff'), 900); });
