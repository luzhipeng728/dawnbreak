/* =====================================================================
   能源中心（下）的地图规则（docs/POWER_STATION.md）：接在 room_rules_power.js 后面，写法一样（ROOM_RULES[kind]）
   polar 正负极：走近断电缆，身上就带那一极的电；打异极的怪伤害更高、还会放电连到附近的怪，打同极的会弹开
   gaze  虚无之眼：墙上的大眼睛每隔一阵睁开，脸朝着它的人忘掉技能、脸朝着它的怪看呆——站到眼睛那一侧，背对它
   还有：两张图小怪的新招（投弹航线 / 接地棒 / 隐身 / 蛛丝引线）和特性（接地 / 一击必杀 / 背后偷袭 / 供能柱），关着所长的笼子（领主房的帕特里斯看它）
   身上带哪一极的电只记在自己的客户端（组队时跟着位置一起发出去，net/coop.js sendSelf）；怪的正负按编号分，两边算出来一样
   ===================================================================== */

/* ================= 摆设 ================= */
class PwGridModel extends MtObjModel {
  draw(c, pose, t = 0) {
    const h = this.h, sh = this.shape, e = this.ent, S = this.state(), k0 = Math.floor(t * 9);
    const zap = (x, y, r, col, n = 2) => { for (let i = 0; i < n; i++) { const a = hash2(k0, i + 3) * TAU; drawBolt(c, x, y, x + Math.cos(a) * r, y + Math.sin(a) * r * 0.8, r * 0.75, col, i + k0); } };   // 往四周乱窜的小电弧
    c.save();
    if (sh === 'cab') {   // 从天花板垂下来的断电缆：铜芯露在外面
      const im = IMG[this.pol > 0 ? 'world/o_cable_r' : 'world/o_cable_b'], col = pwPolCol(this.pol), sw = Math.sin(t * 1.3 + this.pol) * 5, H = 152, y1 = 28 - h, y0 = y1 - H, pts = [], q = (a, b, d, g, u) => a * (1 - u) ** 3 + 3 * b * u * (1 - u) ** 2 + 3 * d * u * u * (1 - u) + g * u ** 3;
      for (let i = 0; i <= 14; i++) pts.push([q(-46, -60, sw * 0.6, sw * 0.6 - 1, i / 14), q(-460, -380, y0 - 60, y0 + 6, i / 14)]); drawChain(c, 'powercable', pts, 16);
      drawSpr(c, 'softglow', sw, y1 - 44, 120, 0, { col, alpha: 0.4 + 0.15 * Math.sin(t * 9) }); drawSpr(c, im, sw * 0.6, y0, 0, H, { add: false, ay: 0, rot: -sw * 0.004 }); zap(sw, y1 - 40, 34, col); if (hash2(k0, 9) > 0.6) drawBolt(c, sw, y1 - 6, sw + (hash2(k0, 4) - 0.5) * 60, 0, 26, col, k0); pwSign(c, sw * 0.6, y0 + 26, 12, this.pol);
    } else if (sh === 'root') {   // 帕特里斯从地里扯出来的电缆
      const col = pwPolCol(e && e.pwPol || 1), sw = Math.sin(t * 9 + this.seed) * 0.03; drawFlat(c, 'softglow', 0, -2, h * 0.8, { col, alpha: 0.5 }); c.transform(1, 0, sw, 1, 0, 0); const w = pwArt(c, this, 'o_cableroot', h * 1.12); if (w) { zap(0, -h * 0.86, 26, col); if (S.dmg > 0.3) zap(h * 0.1, -h * 0.4, 24, col); }
    } else if (sh === 'rod') {   // 接地棒
      if (pwArt(c, this, 'o_rod', h * 1.14)) { drawSpr(c, 'softglow', 0, -h * 1.02, 54, 0, { col: '#8ad0ff', alpha: 0.6 + 0.2 * Math.sin(t * 8) }); zap(0, -h * 1.02, 24, '#9adcff'); }
    } else if (sh === 'core') {   // 供能柱：铁座 + 玛格托姆水晶；打得越碎裂纹越亮、漏电越凶
      const d = S.dmg, hot = 0.5 + 0.3 * Math.sin(t * 5); drawSpr(c, 'softglow', 0, -h * 0.62, h * 1.7, 0, { col: '#5ad0ff', alpha: 0.55 * hot + 0.15 }); if (pwArt(c, this, 'o_core', h * 1.08)) { drawSpr(c, 'softglow', 0, -h * 0.72, h * 0.6, h * 0.8, { col: '#8af0ff', alpha: 0.5 * hot }); if (d > 0.2) drawSpr(c, 'glasscrack', 0, -h * 0.7, h * 0.62, h * 0.78, { alpha: d }); if (d > 0.5) zap(0, -h * 0.6, 40, '#9aecff', 3); }
    } else {   // cage：里面关着所长
      const N = NPCS[e && e.pwWho], im = N && IMG[N.art], sk = S.dmg > 0 ? Math.sin(t * 40) * 2 * S.dmg : 0; if (im && im.width) { const H = h * 0.82, w = H * im.width / im.height; c.drawImage(im, -w / 2 + Math.sin(t * 2) * 2, -H - 9, w, H); } c.translate(sk, 0); pwArt(c, this, 'o_cage', h * 1.08);
    }
    c.restore();
  }
}
const pwGrid = (name, shape, h, traits, o = {}) => ({ ...rrPropDef(name, { shape, h, w: 18, traits }), model: () => { const M = new PwGridModel(shape, '#8a9ab8', h); M.pol = o.pol || 0; return M; }, ...o });
const pwGridObj = (name, shape, h, hits, traits = {}) => { const D = mtObjDef(name, { shape, h, w: 20, traits: { hitHp: hits, ...traits } }); return { ...D, botFirst: true, model: () => new PwGridModel(shape, '#8a9ab8', h) }; };
Object.assign(MON, {
  pwCabP: pwGrid('断电缆（正极）', 'cab', 92, { hitHp: 99, pwCab: 1 }, { pol: 1 }), pwCabN: pwGrid('断电缆（负极）', 'cab', 92, { hitHp: 99, pwCab: -1 }, { pol: -1 }),
  pwRod: pwGrid('接地棒', 'rod', 84, { hitHp: 3, pwRod: {} }), pwCage: pwGrid('铁笼', 'cage', 128, { hitHp: 4, pwCage: {} }, { rrKeep: true }),
  pwRoot: pwGridObj('地下电缆', 'root', 78, 6), pwCore: pwGridObj('供能柱', 'core', 104, 12),
});

/* ================= polar 正负极 ================= */
const PW_POL = { r: 46, up: 0.35, down: 0.3, arc: 0.05, n: 3, R: 250, cd: 0.45 };
const pwPolCol = s => (s > 0 ? '#ff7a5a' : '#5ab8ff'), pwPolTxt = s => (s > 0 ? '正电 +' : '负电 −');
const pwPolBy = m => ((m.nid || m.id) % 2 ? 1 : -1);
// 正负号：红牌加号 / 蓝牌减号
const pwSign = (c, x, y, r, s) => drawSpr(c, s > 0 ? 'magnet_p' : 'magnet_n', x, y, r * 2.2, 0, { add: false });
function pwPolTake(e, s) {
  if ((e.pwPol || 0) === s) return; e.pwPol = s; mtStat(s ? 'pwPolTake' : 'pwPolLost'); sfx.swing(!!s); if (s) { fxAura(e, pwPolCol(s), 0.5); rrText(e.x, e.y, pwPolTxt(s), pwPolCol(s), 17); } else rrText(e.x, e.y, '电被导走了', '#c8d0dc', 15);
}
let PW_POL_FX = null;   // 这一间的正负号图层（换房间时特效清空，重新挂）
function pwPolStart() {
  if (PW_POL_FX && fxList.includes(PW_POL_FX)) return;
  const dg = game.dungeon; if (dg && !dg.pwPolOn) { dg.pwPolOn = true; for (const e of ents) if (e.team === 'p') e.pwPol = 0; }   // 进新的一趟：身上的电清掉；同一趟里换房间不掉
  PW_POL_FX = addFx({ x: 0, y: DEPTH + 60, z: 0, dur: 1e9, draw(c) { for (const e of ents) if (e.pwPol && !e.dead && !e.remove && !e.pwCab && !e.summon && !(e.pwHide && !(e.pwSeen > game.t))) pwPolBadge(c, e); } });
  msTicker(() => {
    if (!fxList.includes(PW_POL_FX)) return true; for (const e of ents) if (e.team === 'e' && !e.pwPol && !rrProp(e) && e.kind !== 'pwPatris') e.pwPol = pwPolBy(e);   // 编号在怪出生之后才分（net/coop.js hostMonster），所以在这里定
    const me = msSelf(); if (!me || me.dead) return false; const q = ents.find(o => o.pwCab && !o.dead && !o.remove && inGround(me, o.x, o.y, PW_POL.r)); if (q) pwPolTake(me, q.pwCab); return false; });
}
function pwPolBadge(c, e) {
  const X = sx(e.x), Y0 = sy(e.y, 0); if (X < -60 || X > WW + 60) return;
  if (e.team === 'p') { const col = pwPolCol(e.pwPol), k = Math.floor(game.t * 8) + e.id; drawFlat(c, 'hitring', X, Y0, 27 / 0.82, { col, rot: game.t * 2, alpha: 0.7 + 0.25 * Math.sin(game.t * 6) }); if (hash2(k, 5) > 0.35) { const a = hash2(k, 6) * TAU; drawBolt(c, X + Math.cos(a) * 27, Y0 + Math.sin(a) * 12, X + Math.cos(a + 1.3) * 27, Y0 + Math.sin(a + 1.3) * 12 - 8, 20, col, k, 0.9); } pwSign(c, X - e.face * 25, Y0 + 2, 8, e.pwPol); return; }
  pwSign(c, X, sy(e.y, e.z) - (e.boss ? Math.min(e.h * (e.scale || 1), 150) : e.h * (e.scale || 1)) - 14, e.boss ? 12 : 9, e.pwPol);
}
// 谁打的：召唤物算主人；a 是队友的影子时用他发过来的正负
const pwPolWho = a => { const p = a && a.summon ? a.owner : a; return p && p.team === 'p' ? p : null; };
const pwPolMul = (a, t) => { const p = pwPolWho(a), s = p && p.pwPol || 0; return !s || t.def_ && t.def_.msObj ? 1 : s === t.pwPol ? 1 - PW_POL.down : 1 + PW_POL.up; };   // 伤害倍率（engine/combat.js applyHit 里乘，跳的数字就是真的伤害）
// 打中带电的怪之后（msOnDamaged 里调）：弹开、放电、打电缆多顶一下，只在主机算
function pwPolHit(m, a) {
  const p = pwPolWho(a), s = p && p.pwPol || 0; if (!s || m.dead) return; const au = msAuth(m), same = s === m.pwPol;
  if (m.def_ && m.def_.msObj) { if (!same && au && m.hp > 0) m.hp -= 1; return; }   // 地下电缆：异极一下顶两下
  if (same) { if (au && !m.boss && !m.elite && m.st !== 'held' && !(m.pwPushT > game.t)) { m.pwPushT = game.t + 0.5; m.x = clamp(m.x + (Math.sign(m.x - p.x) || 1) * 16, 30, msRoomW() - 30); } if (p === msSelf() && !(m.pwTxT > game.t)) { m.pwTxT = game.t + 1.4; mtText(m, '同极 弹开', '#c8d0dc', 12); mtStat('pwSame'); } return; }
  if (p === msSelf() && !(m.pwTxT > game.t)) { m.pwTxT = game.t + 1.4; mtText(m, '异极 放电！', '#ffe070', 13); }
  if (!au || PW_POL.t > game.t && PW_POL.t < game.t + 5) return; PW_POL.t = game.t + PW_POL.cd;
  const L = ents.filter(e => e !== m && e.team === 'e' && e.pwPol === m.pwPol && !e.dead && !e.remove && !e.pwCab && !(e.invul > 0) && !(e.def_ && e.def_.msObj) && mtGap(e, m) < PW_POL.R).sort((x, y) => mtGap(x, m) - mtGap(y, m)).slice(0, PW_POL.n); if (!L.length) return;
  pwArcFx(m, L, pwPolCol(m.pwPol)); rrNet('pwArc', { a: m.nid, l: L.map(e => e.nid), s: m.pwPol }); mtStat('pwArc');
  for (const e of L) { const d = Math.max(1, Math.round(e.hpMax * PW_POL.arc * (e.boss ? 0.04 : e.elite ? 0.35 : 1))); e.hp -= d; addNumber(d, e.x, e.y, e.z + 14, { col: '#ffe890' }); if (e.hp <= 0) { e.hp = 0; killEnt(e, p, {}); } else { e.flash = 0.08; if (!e.boss && !e.elite && !hasSA(e) && e.st !== 'held' && e.st !== 'air' && e.st !== 'down') react(m, e, { stun: 0.22, knock: 20 }, m, false, false, null); } }
}
function pwArcFx(a, L, col) {
  if (!a) return; sfx.hit('crit', false); const P = L.filter(Boolean).map(e => [e.x, e.y, e.z + e.h * 0.5]), x0 = a.x, y0 = a.y, z0 = a.z + a.h * 0.5;
  addFx({ x: x0, y: DEPTH + 10, z: 0, dur: 0.26, draw(c) { const k = this.t / this.dur, X0 = sx(x0), Y0 = sy(y0, z0); for (const [i, [x, y, z]] of P.entries()) { const X1 = sx(x), Y1 = sy(y, z); drawBolt(c, X0, Y0, X1, Y1, 58, col, i, 1 - k); drawBolt(c, X0, Y0, X1, Y1, 30, '#ffffff', i + 1, (1 - k) * 0.8); drawSpr(c, 'spark', X1, Y1, 54 * (0.7 + k * 0.5), 0, { col, rot: i + k, alpha: 1 - k }); } } });
}
MS_MIRROR.pwArc = (m, d) => pwArcFx(msNetEnt(d.a), (d.l || []).map(id => msNetEnt(id)), pwPolCol(d.s));
const pwCabOn = (m, s) => { m.pwCab = s; m.invul = 1e9; pwPolStart(); msGround((c, g) => { if (m.dead || m.remove) { g.dur = 0; return; } rrRing(c, sx(m.x), sy(m.y, 0), PW_POL.r, pwPolCol(s), { a: 0.85 + 0.15 * Math.sin(game.t * 5), fill: 0.4, img: 'reticle', spin: s }); }); };
MS_TRAIT_HOOKS.pwCab = { spawn: pwCabOn, puppet: pwCabOn };
ROOM_RULES.polar = {
  tip: () => '走近断电缆，身上就带正电或负电。打异极的怪会放电，打同极的会弹开',
  start(dg, P) { P.col = '#9ad0ff'; pwPolStart(); loadArtKeys(PW_BOSSMEN.map(k => NPCS[k] && NPCS[k].art).filter(Boolean)); },
  spawned(dg, P) { rrSpawn(P, 'pwCabP', P.W * 0.27, DEPTH * 0.3); rrSpawn(P, 'pwCabN', P.W * 0.68, DEPTH * 0.72); pwCageAt(dg, P.W); },
  back(dg, W) { pwCageAt(dg, W); },
  // 机器人：身上没电、或者剩下的全是同极，就去碰另一根电缆
  bot(P, p) { const me = p.pwPol || 0, L = rrMobs().filter(m => m.pwPol); if (!L.length || me && L.some(m => m.pwPol === -me)) return null; const n = L.reduce((a, b) => (mtGap(b, p) < mtGap(a, p) ? b : a)), q = ents.find(e => e.pwCab === -n.pwPol && !e.remove); return q ? { x: q.x, y: q.y, why: 'polar' } : null; },
  hud: () => { const me = msSelf(), s = me && me.pwPol, T = pwBreakerRooms(game.dungeon).length, n = Object.keys(game.dungeon.pwFree || {}).length; return (s ? '身上：' + pwPolTxt(s) : '身上没电——去碰断电缆') + (T ? ' · 救出 ' + n + '/' + T : ''); },
  resync: pwSyncAll };
// 有人中途连回来：救出了谁、换过极 / 还隐着身的雷霆帕里斯（领主房没有 roomRule，由帕特里斯的 resync 调）
function pwSyncAll() { rrNet('pwFreeAll', { l: Object.keys(game.dungeon.pwFree || {}), p: rrMobs().filter(m => m.pwFlip || m.pwHide).map(m => [m.nid, m.pwPol, m.pwHide ? 1 : 0]) }); }

/* ---- 关着所长的笼子：前三个普通 / 精英房各一个，救出来的人在领主房各帮一个忙（power_bosses.js 读 dungeon.pwFree） ---- */
const PW_BOSSMEN = ['venas', 'teles', 'wedes'], PW_FREE_SAY = { venas: ['格莱尼那边的开关，我来拉。', '救出了维纳兹——领主房里他会停掉巨型格莱尼'], teles: ['电缆交给我，我枪准。', '救出了泰利斯特——帕特里斯吸电时她会打断三根电缆'], wedes: ['帕里斯怕我。它欠我一个月的电费。', '救出了韦德斯——领主房里她会停掉雷霆帕里斯'] };
const pwWhoOf = dg => PW_BOSSMEN[pwBreakerRooms(dg).indexOf(dg.room)];
function pwCageAt(dg, W) { if (pwWhoOf(dg) && !dg.room.pwFreed) rrSpawn({ W }, 'pwCage', W * 0.6, 8); }
MS_TRAIT_HOOKS.pwCage = { spawn(m) { m.pwWho = game.dungeon && pwWhoOf(game.dungeon); }, puppet(m) { m.pwWho = game.dungeon && pwWhoOf(game.dungeon); },
  death(m) { const dg = game.dungeon; if (!dg || m.puppet || !m.pwWho) return; dg.room.pwFreed = true; pwFreed(m.pwWho, m.x, m.y); rrNet('pwFree', { w: m.pwWho, x: Math.round(m.x), y: Math.round(m.y) }); } };
function pwFreed(who, x, y) { const dg = game.dungeon; (dg.pwFree ??= {})[who] = 1; sfx.clear(); mtStat('pwFree'); bus.emit('mapAct', { act: 'pwRescue' }); pwHelperFx(who, x, y, PW_FREE_SAY[who][0], 1); toastMsg(PW_FREE_SAY[who][1], '#9affc0'); }
MS_MIRROR.pwFree = (m, d) => pwFreed(d.w, d.x, d.y);
MS_MIRROR.pwFreeAll = (m, d) => { const dg = game.dungeon; for (const w of d.l || []) if (dg && !(dg.pwFree && dg.pwFree[w])) { (dg.pwFree ??= {})[w] = 1; bus.emit('mapAct', { act: 'pwRescue' }); } for (const [id, s, hide] of d.p || []) { const e = msNetEnt(id); if (e) { e.pwPol = s; e.pwHide = !!hide; } } };
// 所长出场：站一会儿说句话，然后跑开（run：1 往右、-1 往左、0 留在原地淡出）
function pwHelperFx(who, x, y, say, run = 0) {
  const N = NPCS[who]; if (!N) return; loadArtKeys([N.art]); fxText(N.name + '：' + say, x, y, N.h + 24, { col: '#fff0c0', size: 14, dur: 2.6 });
  addFx({ x, y, z: 0, dur: 3, draw(c) { const im = IMG[N.art]; if (!im) return; const k = Math.max(0, this.t - 1.3), X = sx(x + run * k * k * 150), Y = sy(y, 0) - Math.abs(Math.sin(this.t * (k ? 16 : 2))) * (k ? 7 : 2), w = N.h * im.width / im.height; c.save(); c.globalAlpha = Math.min(1, this.t * 5, (this.dur - this.t) * 2); c.translate(X, Y); if (run < 0) c.scale(-1, 1); c.drawImage(im, -w / 2, -N.h, w, N.h); c.restore(); } });
}

/* ================= gaze 虚无之眼 ================= */
const PW_EYE = { warn: 1.7, open: 1.5, lock: 7, n: 3, mp: 0.08, daze: 2.4 };
const pwEyeNew = (s, o = {}) => ({ s, t: 0, warn: PW_EYE.warn, open: PW_EYE.open, look: 0, hit: false, seen: new Set(), ...o });
const pwEyeSide = s => (s < 0 ? '左' : '右');
// 每帧推进一只眼睛；mobs = 这一端能结算的怪；返回 true = 合上了
function pwEyeTick(E, dt, mobs, onSelf) {
  const t0 = E.t; E.t += dt; if (E.t < E.warn) return false; if (t0 < E.warn) { for (const m of mobs) m.pwLook = 0; sfx.boom(0.7); cam.shake = Math.max(cam.shake, 5); }
  const me = msSelf(), end = E.t >= E.warn + E.open;
  if (me && !me.dead && !E.hit) { const blind = !!(me.status && me.status.blind); if (me.face === E.s && !blind && !(me.invul > 0) && !(me.stun > 0) && !['held', 'air', 'down', 'getup'].includes(me.st)) {   // 被打得转不了身时不算
      if ((E.look += dt) > 0.28) { E.hit = true; onSelf(me); } } else E.look = 0; if (end && !E.hit) { rrText(me.x, me.y, blind ? '眼前一团黑，什么也没看见' : '没看它', '#9affc0', 14); mtStat('pwGazeSafe'); } }
  for (const m of mobs) { if (E.seen.has(m) || m.face !== E.s || m.st === 'held' || m.invul > 0) continue; if ((m.pwLook = (m.pwLook || 0) + dt) < 0.2) continue; m.pwLook = 0; E.seen.add(m); if (m.act) m.endAct(); addStatus(m, 'stun', m.elite ? PW_EYE.daze * 0.6 : PW_EYE.daze, { force: true }); mtText(m, '看呆了', '#ffe070', 14); mtStat('pwDazed'); }
  return end;
}
// 忘掉：随机几个能放的技能 lock 秒内放不出来，再掉一点蓝
function pwForget(p, n = PW_EYE.n, sec = PW_EYE.lock) {
  const L = [...new Set(game.skillBar)].filter(id => id && SKILLS[id] && (game.skillLv[id] || 0) > 0 && !(p.cool[id] > 0)); for (let i = L.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [L[i], L[j]] = [L[j], L[i]]; }
  const K = L.slice(0, n); for (const id of K) p.cool[id] = sec; p.mp = Math.max(0, p.mp - p.mpMax * PW_EYE.mp); fxAura(p, '#ffd86a', 0.8); sfx.hit('crit', false); mtStat('pwForget');
  rrText(p.x, p.y, '刚才想放什么来着……', '#ffd86a', 15); if (K.length) toastMsg('看了那只眼睛：忘了' + K.map(id => '「' + SKILLS[id].name + '」').join('') + '，' + sec + ' 秒', '#ffd86a');
}
// 画眼睛：贴在背景上，在所有人后面；睁开时一束光扫过来
function pwEyeFx(get) {
  addFx({ x: 0, y: -1, z: 0, dur: 1e9, draw(c) {
    const E = get(); if (E === false) { this.t = this.dur; return; } if (!E) return; const warn = E.t < E.warn, k = warn ? E.t / E.warn : 1, out = E.warn + E.open - E.t, o = warn ? (k < 0.35 ? k : 0.35 + 0.08 * Math.sin(E.t * 26)) : Math.min(1, (E.t - E.warn) * 9, Math.max(0, out) * 6), X = E.s < 0 ? 138 : WW - 138, Y = 132, R = 92, H = R * 0.62 * o, a = Math.min(1, E.t * 3, Math.max(0, out) * 5);
    const me = msSelf(), gx = X + (me ? clamp((sx(me.x) - X) * 0.06, -26, 26) : 0), gy = Y + 7, bl = warn ? 0.75 : 1;
    c.save(); c.globalAlpha = a; { const G = c.createRadialGradient(0, 0, 10, 0, 0, R * 1.3); G.addColorStop(0, 'rgba(10,8,30,.92)'); G.addColorStop(0.72, 'rgba(10,8,30,.8)'); G.addColorStop(1, 'rgba(10,8,30,0)'); c.save(); c.translate(X, Y); c.scale(1, 0.72); c.fillStyle = G; c.beginPath(); c.arc(0, 0, R * 1.3, 0, TAU); c.fill(); c.restore(); }   // 墙上裂开的黑窟窿
    drawSpr(c, 'portalring', X, Y, R * 1.95, R * 3.1, { rot: Math.PI / 2, alpha: 0.65 + 0.2 * Math.sin(E.t * 7) });
    c.save(); c.beginPath(); c.moveTo(X - R, Y); c.quadraticCurveTo(X, Y - H * 2, X + R, Y); c.quadraticCurveTo(X, Y + H * 1.7, X - R, Y); c.closePath(); c.clip(); drawSpr(c, tintImg('fx/gazeball', 0, bl, 1), gx, gy, R * 1.72 * (warn ? 1 : 1 + 0.03 * Math.sin(E.t * 18)), 0, { add: false }); if (!warn) drawSpr(c, 'softglow', gx, gy, R * 1.9, 0, { col: '#ffb030', alpha: 0.35 + 0.15 * Math.sin(E.t * 18) }); c.restore();
    for (const [s, e] of [[-1, H], [1, H * 0.85]]) { c.save(); c.translate(X, Y + s * (e - 3)); c.scale(1, -s); drawSpr(c, 'gazelid', 0, 0, R * 2.16, R * 1.4 * Math.max(0.6, e / 52) * (s > 0 ? 0.85 : 1), { add: false, ay: 0.593 }); c.restore(); }   // 上下眼皮：图里弧顶内沿在 0.593 处，压在眼缝的上下沿上，睁多大就分开多远
    if (!warn) { const L = E.s < 0 ? WW - X + R : X + R; for (const [al, hh] of [[0.42, 620], [0.3, 420]]) drawSpr(c, 'lightcone', X - E.s * R * 0.2, Y, L * 1.06, hh, { ax: 0, flip: E.s > 0, rot: -E.s * 0.2, alpha: al * o * (0.9 + 0.1 * Math.sin(E.t * 23)) }); }
    c.restore(); } });
}
// 最上层：眼睛在哪边、自己现在看没看它
function pwEyeOver(c, E) {
  if (!E) return; const me = msSelf(), warn = E.t < E.warn, bad = me && me.face === E.s, left = E.warn - E.t, go = warn && left > 0.5 && E.on && !E.on(), col = go ? '#ffd86a' : bad ? '#ff7a5a' : '#9affc0', X = WW / 2;   // go：领主扔出来的眼睛，先绕到它那一侧
  uiTextWorld(c, warn ? (go ? '绕到' + pwEyeSide(E.s) + '边，背对眼睛' : E.on ? bad ? '转身！背对眼睛' : '别动，让他看见自己' : pwEyeSide(E.s) + '边有只眼睛要睁开') + '　' + Math.max(0, left).toFixed(1) : bad ? '别看它！转身！' : '就这样，别回头', X, 112, warn && !bad ? '#ffe8a8' : col);
  if (me && !me.dead) { const y = sy(me.y, me.z) - me.h - 34, d = go ? E.s : -E.s, x = sx(me.x) + d * (bad || go ? 4 * Math.sin(game.t * 14) : 0); for (const [i, k] of [[0, 0.6], [1, 1]]) { const X = x + d * (i * 16 - 9), o = { flip: d < 0, alpha: k }; drawSpr(c, tintImg('fx/telearrow', 0, 0.12, 0), X, y, 54, 0, { ...o, add: false }); drawSpr(c, 'telearrow', X, y, 47, 0, { ...o, add: false, col }); drawSpr(c, 'telearrow', X, y, 47, 0, { ...o, col, alpha: k * 0.7 }); } }
}
function pwEyeOpen(P, s) { P.eye = pwEyeNew(s); P.next = P.every; sfx.buff(); mtStat('pwEye'); }   // 睁哪边、什么时候睁由主机定
MS_MIRROR.pwEye = (m, d) => { const P = rrNow(); if (P && P.kind === 'gaze') pwEyeOpen(P, d.s); };
const pwEyeBot = (E, p) => (E && E.t > E.warn - 0.6 ? { face: -E.s, why: 'gaze' } : null);
ROOM_RULES.gaze = {
  tip: () => '墙上的眼睛睁开时别看它。站到眼睛那一侧背对它，怪看着你，也就看见了它',
  start(dg, P) { P.col = '#ffd86a'; P.eye = null; P.next = 6; pwEyeFx(() => { if (rrNow() === P && !dg.room.cleared) return P.eye; P.eye = null; return false; }); },
  update(dg, P, dt) {
    if (!P.eye) { if ((P.next = Math.max(0, P.next - dt)) <= 0 && rrHost()) { const s = P.rng() < 0.5 ? -1 : 1; pwEyeOpen(P, s); rrNet('pwEye', { s }); } return; }
    if (pwEyeTick(P.eye, dt, rrHost() ? rrMobs() : [], me => { pwForget(me); msLog('fail', null, { id: 'gaze' }); })) P.eye = null;
  },
  bot: (P, p) => pwEyeBot(P.eye, p),
  over(c, P) { pwEyeOver(c, P.eye); },
  hud: P => (P.eye ? '背对' + pwEyeSide(P.eye.s) + '边！' : '虚无之眼 ' + Math.max(0, Math.ceil(P.next)) + ' 秒') };

/* ================= 特伦斯的怪 ================= */
// 飞行格莱尼：沿着一条线飞过去，一路扔电池
defineMonSkill('pwBombrun', { clip: 'charge', sa: false, desc: '投弹航线', defaults: { len: 420, speed: 400, n: 5, r: 44, windup: 0.45, fuse: 0.85, dmg: 0.85, status: 'shock', sdur: 1, down: false }, range: [50, 440], dy: 46, cd: [5.5, 7.5], ranged: true,
  act: p => { const T = p.len / p.speed; return { dur: p.windup + T + 0.35, update: e => { e.vx = e.actT >= p.windup && e.actT < p.windup + T ? e.face * p.speed : 0; }, onEnd: e => { e.vx = 0; },
    events: Array.from({ length: p.n }, (_, i) => evAt(p.windup + T * (i + 0.5) / p.n, e => { const x = e.x, y = e.y; sfx.swing(false); pwBatteryFx(x, y, p.fuse); telegraph({ x, y, r: p.r, dur: p.fuse, col: '#8ad0ff', fire: g => { fxShock(g.x, g.y, p.r * 1.2, '#8ad0ff'); fxBurst(g.x, g.y, 20, 130, '#bfe8ff'); sfx.boom(0.4); msArea(e, g.x, g.y, p.r, p); } }); })) }; } });
function pwBatteryFx(x, y, d) { addFx({ x, y, z: 0, dur: d, draw(c) { const k = Math.min(1, this.t / 0.35), X = sx(x), Y = sy(y, 62 * (1 - k * k)) - 13, on = Math.sin(this.t * (12 + this.t * 40)) > 0, rot = (1 - k) * 5 + 0.2; drawSpr(c, 'softglow', X, Y, 58, 0, { col: on ? '#6ad0ff' : '#ff9a3a', alpha: on ? 0.75 : 0.3 }); drawSpr(c, 'battery', X, Y, 0, 30, { add: false, rot }); if (on) drawSpr(c, 'battery', X, Y, 0, 30, { rot, alpha: 0.5 }); if (on && k === 1) drawBolt(c, X - 13, Y - 6, X + 14, Y + 5, 20, '#9adcff', Math.floor(this.t * 20)); } }); }
// 巡检机：插一根接地棒，棒子每隔一阵放一圈电，圈里的人身上的电也被导走
defineMonSkill('pwRod', { clip: 'cast', sa: true, desc: '插接地棒', defaults: { windup: 0.7, max: 2 }, range: [0, 500], dy: 500, cd: [9, 12], cond: p => () => ents.filter(o => o.kind === 'pwRod' && !o.dead && !o.remove).length < p.max,
  act: p => ({ dur: p.windup + 0.5, events: [evAt(p.windup, e => { fxDust(e.x + e.face * 46, e.y, 6, 16); if (e.puppet || !game.dungeon) return; spawnMonster('pwRod', clamp(e.x + e.face * 46, 40, msRoomW() - 40), clamp(e.y + 6, 8, DEPTH - 8), { lvl: e.lvl, drop: true }).pwBy = e; mtStat('pwRod'); })] }) });
const pwRodOn = m => { let t = 1.2, life = 14; msTicker(dt => { if (m.dead || m.remove) return true; if (!m.puppet && ((life -= dt) <= 0 || m.pwBy && (m.pwBy.dead || m.pwBy.remove))) { m.hp = 0; killEnt(m, game.player || m, {}); return true; }
  if ((t -= dt) > 0) return false; t = 3; telegraph({ x: m.x, y: m.y, r: 104, dur: 1.05, col: '#8ac8ff', fire: g => { if (m.dead || m.remove) return; fxShock(g.x, g.y, 116, '#8ac8ff'); sfx.boom(0.4); const P = rrNow(), me = msSelf(); if (P && P.source) msArea(P.source, g.x, g.y, 104, { dmg: 0.5, elem: 'light', status: 'shock', sdur: 1 }); if (me && !me.dead && me.pwPol && me.z < 40 && inGround(me, g.x, g.y, 104)) pwPolTake(me, 0); } }); return false; }); };
MS_TRAIT_HOOKS.pwRod = { spawn: pwRodOn, puppet: pwRodOn };
MS_TRAIT_HOOKS.pwGround = { spawn(m) { m.mtOnHit = true; }, puppet(m) { m.mtOnHit = true; }, hit(m, c, t) { if (t === msSelf() && t.pwPol) pwPolTake(t, 0); } };
// 雷霆帕里斯：召来三只瑞博，自己隐身；瑞博打完、或者过了 9 秒才现形，现形时愣一下、正负对调
defineMonSkill('pwVeil', { clip: 'cast', sa: true, desc: '召瑞博后隐身', defaults: { kind: 'pwLeaver', n: 3, dur: 9 }, range: [0, 900], dy: 900, cd: [15, 19], cond: p => m => !m.pwHide && skyAlive(p.kind) < 2,
  act: p => ({ dur: 1.1, events: [evAt(0.6, e => { e.pwHide = true; fxBurst(e.x, e.y, 60, 150, '#a08aff'); sfx.buff(); if (e.puppet) return; e.pwKids = msSummon(e, p.kind, p.n, 0); for (const k of e.pwKids) k.noLoot = k.mtKid = true; e.pwHideT = p.dur; mtStat('pwVeil'); })] }) });
const pwUnveil = m => { m.pwHide = false; m.pwFlip = true; m.pwPol = -(m.pwPol || 1); fxBurst(m.x, m.y, 60, 170, '#c8b8ff'); mtText(m, '现形了！', '#ffe070', 16); };
MS_TRAIT_HOOKS.pwVeil = { update(m, c, dt) { if (!m.pwHide || !msAuth(m)) return; if ((m.pwHideT -= dt) > 0 && m.pwKids && m.pwKids.some(k => !k.dead && !k.remove)) return; pwUnveil(m); mtNet(m, 'pwUnveil', { s: m.pwPol }); if (m.act) m.endAct(); addStatus(m, 'stun', 1.8, { force: true }); mtStat('pwUnveil'); }, damaged(m) { m.pwSeen = game.t + 0.35; } };
MS_MIRROR.pwUnveil = (m, d) => { if (!m) return; pwUnveil(m); m.pwPol = d.s; };
{ const d0 = Ent.prototype.draw; Ent.prototype.draw = function (c) { if (!this.pwHide || this.dead || this.pwSeen > game.t) { d0.call(this, c); return; } const sc = this.scale || 1; c.save(); c.globalAlpha = 0.1 + 0.05 * Math.sin(game.t * 5); c.translate(sx(this.x), sy(this.y, this.z)); c.scale(this.face * sc, sc); this.model.draw(c, this.pose, game.t + this.id, { sil: '#b8d4ff' }); c.restore(); }; }

/* ================= 格兰迪的怪 ================= */
// 魔刹石史莱姆：第一下没打死就裂成两只（官方支线「必须得一枪命中才行」）
MS_TRAIT_HOOKS.pwOneShot = {
  damaged(m) { m.pwHitT = game.t; if (!msAuth(m) || m.mtKid || m.pwSplit || m.hp <= 0 || m.hp >= m.hpMax) return; m.pwSplit = true; m.hpMax = Math.max(1, Math.round(m.hpMax * 0.5)); m.hp = Math.min(m.hp, m.hpMax); m.scale = (m.scale || 1) * 0.8; const k = mtSpawn(m, m.kind, m.x + 46, m.y + 12, { hp: 1, scale: 1 }); k.vz = 160; k.z = 4; k.setState('jump'); fxBurst(m.x, m.y, 24, 130, '#9ae0ff'); mtText(m, '没打死——裂开了！', '#9ae0ff', 13); mtNet(m, 'pwSplit', {}); mtStat('pwSplit'); },
  death(m) { if (m.mtKid || m.pwSplit || m.pwHitT !== game.t) return; const x = Math.round(m.x), y = Math.round(m.y); pwOneFx(x, y); rrNet('pwOne', { x, y }); } };
function pwOneFx(x, y) { fxText('一下就碎！', x, y, 46, { col: '#ffe070', size: 15 }); mtStat('pwOne'); bus.emit('mapAct', { act: 'pwOne' }); const p = msSelf(); if (p && !p.dead) { p.mp = Math.min(p.mpMax, p.mp + p.mpMax * 0.03); } }
MS_MIRROR.pwOne = (m, d) => pwOneFx(d.x, d.y);   // 队员那边史莱姆可能已经收走了
MS_MIRROR.pwSplit = m => { if (!m) return; fxBurst(m.x, m.y, 24, 130, '#9ae0ff'); mtText(m, '没打死——裂开了！', '#9ae0ff', 13); };
// 熔岩塔兰图拉：蛛丝粘住人，火顺着丝烧过来；打断它、或者跑出 max 就断
defineMonSkill('pwFuse', { clip: 'cast', sa: false, desc: '蛛丝引线', defaults: { windup: 0.45, burn: 1.5, r: 66, max: 360, dmg: 1.5, elem: 'fire', status: 'burn', zone: 'fire', linger: 2.6, frac: 0.01, tick: 0.6 }, range: [80, 320], dy: 150, cd: [6, 8], ranged: true,
  act: p => ({ dur: p.windup + p.burn + 0.4, onEnd: (e, broke) => { if (e.pwFuse && broke) { mtText(e, '引线断了', '#9affc0', 13); mtStat('pwFuseCut'); } e.pwFuse = null; },
    events: [evAt(p.windup, e => { const t = game.player; if (!t) return; const F = e.pwFuse = { t: 0, who: t, x: t.x, y: t.y }; sfx.swing(true); mtText(e, '粘住了——打断它，或者跑远扯断！', '#ffb070', 13); mtStat('pwFuse');
      addFx({ x: e.x, y: DEPTH + 5, z: 0, dur: p.burn + 0.1, draw(c) { if (e.pwFuse !== F || e.dead) { this.t = this.dur; return; } const k = clamp(F.t / p.burn, 0, 1), X0 = sx(e.x) + e.face * 14, Y0 = sy(e.y, e.z + 34), X1 = sx(F.x), Y1 = sy(F.y, 42), sag = 22 * (1 - Math.min(1, Math.abs(X1 - X0) / p.max)), q = u => [X0 + (X1 - X0) * u, Y0 + (Y1 - Y0) * u + Math.sin(u * Math.PI) * sag]; const pts = Array.from({ length: 11 }, (_, i) => q(k + (1 - k) * i / 10)), [fx, fy] = q(k), r = 13 + Math.sin(F.t * 40) * 3; drawChain(c, 'silkthread', pts, 26); drawSpr(c, 'softglow', fx, fy, r * 6, 0, { col: '#ff7a1a', alpha: 0.8 }); drawSpr(c, 'embers', fx, fy, r * 4.4, 0, { rot: Math.atan2(Y0 - Y1, X0 - X1), ax: 0.25 }); drawSpr(c, 'explosion', fx, fy, r * 2.4, 0, { rot: F.t * 9 }); } }); })],
    update: (e, dt) => { const F = e.pwFuse; e.vx = e.vy = 0; if (!F) return; F.x = F.who.x; F.y = F.who.y; F.t += dt; if (mtGap(e, F.who) > p.max) { e.pwFuse = null; rrText(F.x, F.y, '扯断了', '#9affc0', 14); mtStat('pwFuseSnap'); return; }
      if (F.t < p.burn) return; e.pwFuse = null; meteorImpact({ x: F.x, y: F.y, r: p.r }, 0.6); msArea(e, F.x, F.y, p.r, { ...p, down: true, knock: 160 }); msPoolAt(e, F.x, F.y, { r: 50, linger: p.linger, zone: 'fire', tick: p.tick, frac: p.frac }); } }) });
// 电光屠戮者：你看着它，它就慢慢挪；你一背过身，它就冲上来
MS_TRAIT_HOOKS.pwStalk = { update(m) {
  if (!msAuth(m)) return; const p = game.player; if (!p) return; const seen = !!(Math.sign(m.x - p.x) === p.face && Math.abs(m.x - p.x) < 520 && !(p.status && p.status.blind)), k = seen ? 0.5 : 1.9; if (k !== (m.pwStK || 1)) { m.speed *= k / (m.pwStK || 1); m.pwStK = k; if (!seen) { m.aiCd = Math.min(m.aiCd, 0.15); if (!(m.pwStT > game.t)) { m.pwStT = game.t + 4; mtText(m, '……', '#8af0ff', 16); mtStat('pwStalk'); } } }
  if (!seen && m.st === 'walk' && Math.random() < 0.2) fxAfterimage(m, '#7ae8ff'); } };
// 巨人波图拉：屋里的供能柱还在，就几乎打不动；柱子碎了他当场愣住
MS_TRAIT_HOOKS.pwWard = {
  spawn(m) { if (msGuestSpawn() || !game.dungeon) return; const W = msRoomW(), o = spawnMonster('pwCore', clamp(m.x > W / 2 ? m.x - 330 : m.x + 330, 90, W - 90), m.y > DEPTH / 2 ? 26 : DEPTH - 26, { lvl: m.lvl, drop: true }); o.botSkip = false; m.pwCore = o; msMulSet(m, 'pwWard', 0.04); m.dotMul = 0.04; pwWardFx(m); },
  death(m) { const o = m.pwCore; if (o && msAuth(m) && !o.dead && !o.remove) { o.noLoot = true; o.hp = 0; killEnt(o, game.player || m, {}); } },
  puppet(m) { msMulSet(m, 'pwWard', 0.04); pwWardFx(m); let t = 1.5; msTicker(dt => { if (m.dead || m.remove || !(m.msMul && m.msMul.pwWard)) return true; if (ents.some(e => e.kind === 'pwCore' && !e.dead && !e.remove)) { t = 1.5; return false; } if ((t -= dt) > 0) return false; msMulSet(m, 'pwWard', null); return true; }); },   // 断线时柱子被打碎的队员收不到通知，自己看柱子还在不在
  update(m) { const o = m.pwCore; if (!o || !msAuth(m) || !o.dead && !o.remove) return; m.pwCore = null; m.dotMul = 1; pwWardOff(m); mtNet(m, 'pwWardOff', {}); if (m.act) m.endAct(); msBreakStun(m, 4); mtStat('pwWardOff'); msLog('solve', m, { id: 'pwWard' }); },
  damaged(m) { if (m.msMul && m.msMul.pwWard && !(m.pwWdT > game.t)) { m.pwWdT = game.t + 1.6; mtText(m, '供能柱还在——打不动！', '#8af0ff', 13); } } };
function pwWardOff(m) { msMulSet(m, 'pwWard', null); toastMsg('供能柱碎了——波图拉没电了！', '#9affc0'); }
MS_MIRROR.pwWardOff = m => { if (m) pwWardOff(m); };
function pwWardFx(m) { const core = () => (m.pwCore && !m.pwCore.dead ? m.pwCore : ents.find(e => e.kind === 'pwCore' && !e.dead && !e.remove)); addFx({ x: 0, y: -1, z: 0, dur: 1e9, draw(c) { if (m.dead || m.remove || !(m.msMul && m.msMul.pwWard)) { this.t = this.dur; return; } const o = core(); if (!o || !msShown(m)) return; const X0 = sx(o.x), Y0 = sy(o.y, 58), X1 = sx(m.x), Y1 = sy(m.y, m.z + m.h * 0.55); const Xm = (X0 + X1) / 2, Ym = Math.min(Y0, Y1) - 60, pts = Array.from({ length: 13 }, (_, i) => { const u = i / 12; return [X0 * (1 - u) ** 2 + 2 * Xm * u * (1 - u) + X1 * u * u, Y0 * (1 - u) ** 2 + 2 * Ym * u * (1 - u) + Y1 * u * u]; }); drawChain(c, 'laser', pts, 17, { add: true, col: '#5ad0ff', alpha: 0.65 + 0.2 * Math.sin(game.t * 12) }); for (let i = 0; i < 4; i++) drawBolt(c, ...pts[i * 3], ...pts[i * 3 + 3], 34, '#8ae4ff', i, 0.8); for (let i = 0; i < 4; i++) { const u = (game.t * 0.9 + i / 4) % 1 * 12, j = Math.floor(u), f = u - j; drawSpr(c, 'spark', lerp(pts[j][0], pts[Math.min(12, j + 1)][0], f), lerp(pts[j][1], pts[Math.min(12, j + 1)][1], f), 26, 0, { col: '#bff4ff' }); } } }); }
