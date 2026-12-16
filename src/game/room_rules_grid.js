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
    const h = this.h, sh = this.shape, e = this.ent, S = this.state();
    c.save(); c.lineJoin = 'round'; c.lineCap = 'round'; c.strokeStyle = '#0c0e16'; c.lineWidth = 3;
    const box = (x, y, w, hh, f) => { c.fillStyle = f; c.fillRect(x, y, w, hh); c.strokeRect(x, y, w, hh); };
    const zap = (x, y, r, col, n = 3) => { c.save(); c.globalCompositeOperation = 'lighter'; c.strokeStyle = col; c.lineWidth = 2; const k = Math.floor(t * 14); for (let i = 0; i < n; i++) { let a = (k * 2.4 + i * TAU / n) % TAU, px = x, py = y; c.beginPath(); c.moveTo(px, py); for (let j = 1; j <= 3; j++) { a += ((k * 7 + i * 5 + j * 3) % 5 - 2) * 0.35; px += Math.cos(a) * r / 3; py += Math.sin(a) * r / 3; c.lineTo(px, py); } c.stroke(); } c.restore(); };
    if (sh === 'cab') {   // 从天花板垂下来的断电缆：铜芯露在外面
      const col = pwPolCol(this.pol), sw = Math.sin(t * 1.3 + this.pol) * 5, cable = (w, f) => { c.strokeStyle = f; c.lineWidth = w; c.beginPath(); c.moveTo(-46, -460); c.bezierCurveTo(-60, -260, 34 + sw, -210, sw, -h); c.stroke(); };
      cable(17, '#0c0e16'); cable(11, '#2a2f3c'); cable(3, '#4a5266'); box(sw - 9, -h - 4, 18, 12, col); c.fillStyle = '#d88a4a'; for (const x of [-6, 0, 6]) { c.beginPath(); c.moveTo(sw + x - 2.5, -h + 8); c.lineTo(sw + x * 1.7, -h + 26); c.lineTo(sw + x + 2.5, -h + 8); c.closePath(); c.fill(); c.stroke(); }
      zap(sw, -h + 28, 24, col); pwSign(c, sw, -h - 26, 11, this.pol);
    } else if (sh === 'root') {   // 帕特里斯从地里扯出来的电缆
      const col = pwPolCol(e && e.pwPol || 1), sw = Math.sin(t * 9 + this.seed) * 3; c.fillStyle = '#1a1c26'; c.beginPath(); c.ellipse(0, -2, h * 0.36, h * 0.13, 0, 0, TAU); c.fill(); c.stroke();
      for (const [w, f] of [[17, '#0c0e16'], [11, '#2c3242'], [4, col]]) { c.strokeStyle = f; c.lineWidth = w; c.beginPath(); c.moveTo(0, -3); c.bezierCurveTo(-h * 0.3, -h * 0.4, h * 0.34 + sw, -h * 0.6, sw, -h * 0.9); c.stroke(); } c.strokeStyle = '#0c0e16'; c.lineWidth = 3; box(sw - 8, -h * 0.98, 16, 11, '#d88a4a'); if (S.dmg > 0.3) zap(h * 0.1, -h * 0.5, 20, col, 2);
    } else if (sh === 'rod') {   // 接地棒
      box(-h * 0.2, -h * 0.08, h * 0.4, h * 0.08, '#4a4e58'); box(-h * 0.045, -h, h * 0.09, h * 0.94, '#c8803c'); for (const y of [0.3, 0.5, 0.7]) box(-h * 0.14, -h * y, h * 0.28, h * 0.09, '#f0ece4'); c.fillStyle = '#8ad0ff'; c.beginPath(); c.arc(0, -h * 1.04, h * 0.08, 0, TAU); c.fill(); c.stroke(); zap(0, -h * 1.04, 22, '#9adcff', 2);
    } else if (sh === 'core') {   // 供能柱：铁座 + 玛格托姆水晶
      const d = S.dmg, hot = 0.5 + 0.3 * Math.sin(t * 5); c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.35 * hot; c.fillStyle = this.gG ??= pwGrad(c.createRadialGradient(0, -h * 0.55, 4, 0, -h * 0.55, h * 0.7), [[0, '#8af0ff'], [1, 'rgba(60,160,255,0)']]); c.beginPath(); c.arc(0, -h * 0.55, h * 0.7, 0, TAU); c.fill(); c.restore();
      box(-h * 0.36, -h * 0.16, h * 0.72, h * 0.16, '#3a3e54'); box(-h * 0.28, -h * 0.26, h * 0.56, h * 0.11, '#565c7a'); c.fillStyle = '#6ac8e8'; c.beginPath(); c.moveTo(-h * 0.2, -h * 0.26); c.lineTo(-h * 0.26, -h * 0.66); c.lineTo(0, -h * 1.04); c.lineTo(h * 0.26, -h * 0.66); c.lineTo(h * 0.2, -h * 0.26); c.closePath(); c.fill(); c.stroke(); c.fillStyle = '#c8f6ff'; c.beginPath(); c.moveTo(-h * 0.1, -h * 0.3); c.lineTo(-h * 0.14, -h * 0.64); c.lineTo(0, -h * 0.96); c.lineTo(h * 0.02, -h * 0.3); c.closePath(); c.fill();
      if (d > 0.2) { c.lineWidth = 2; c.beginPath(); c.moveTo(h * 0.16, -h * 0.74); c.lineTo(h * 0.02, -h * 0.56); c.lineTo(h * 0.12, -h * 0.42); if (d > 0.55) { c.moveTo(-h * 0.2, -h * 0.6); c.lineTo(-h * 0.04, -h * 0.48); c.lineTo(-h * 0.1, -h * 0.3); } c.stroke(); } if (d > 0.5) zap(0, -h * 0.6, 30, '#9aecff');
    } else {   // cage：里面关着所长
      const who = e && e.pwWho, N = NPCS[who], im = N && IMG[N.art]; box(-h * 0.4, -8, h * 0.8, 8, '#3a3e4c'); c.fillStyle = 'rgba(8,12,24,.55)'; c.fillRect(-h * 0.36, -h, h * 0.72, h - 8);
      if (im) { const H = h * 0.82, w = H * im.width / im.height; c.save(); c.beginPath(); c.rect(-h * 0.36, -h, h * 0.72, h - 8); c.clip(); c.drawImage(im, -w / 2 + Math.sin(t * 2) * 2, -H - 8, w, H); c.restore(); }
      const sk = S.dmg > 0 ? Math.sin(t * 40) * 2 * S.dmg : 0; for (let i = 0; i <= 5; i++) { const x = -h * 0.36 + i * h * 0.144 + sk; c.strokeStyle = '#0c0e16'; c.lineWidth = 7; c.beginPath(); c.moveTo(x, -8); c.lineTo(x, -h + 6); c.stroke(); c.strokeStyle = '#9aa6bc'; c.lineWidth = 3.5; c.stroke(); } c.strokeStyle = '#0c0e16'; c.lineWidth = 3; box(-h * 0.42, -h - 4, h * 0.84, 11, '#565e72'); box(h * 0.08, -h * 0.56, h * 0.16, h * 0.15, '#e8b030');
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
// 正负号：红底加号 / 蓝底减号（形状也不一样，分不清颜色的人照样认得出）
function pwSign(c, x, y, r, s) {
  c.save(); c.fillStyle = pwPolCol(s); c.strokeStyle = '#0c0e16'; c.lineWidth = 2.5; c.beginPath(); if (s > 0) c.arc(x, y, r, 0, TAU); else c.roundRect(x - r, y - r, r * 2, r * 2, r * 0.35); c.fill(); c.stroke();
  c.strokeStyle = '#ffffff'; c.lineWidth = r * 0.36; c.lineCap = 'butt'; c.beginPath(); c.moveTo(x - r * 0.58, y); c.lineTo(x + r * 0.58, y); if (s > 0) { c.moveTo(x, y - r * 0.58); c.lineTo(x, y + r * 0.58); } c.stroke(); c.restore();
}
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
  if (e.team === 'p') { c.save(); c.globalAlpha = 0.55 + 0.2 * Math.sin(game.t * 6); c.strokeStyle = pwPolCol(e.pwPol); c.lineWidth = 3; c.beginPath(); c.ellipse(X, Y0, 27, 27 * GR, 0, 0, TAU); c.stroke(); c.restore(); pwSign(c, X - e.face * 25, Y0 + 2, 8, e.pwPol); return; }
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
  addFx({ x: x0, y: DEPTH + 10, z: 0, dur: 0.26, draw(c) { const k = this.t / this.dur; c.save(); c.globalCompositeOperation = 'lighter'; c.lineCap = 'round'; for (const [x, y, z] of P) { const X0 = sx(x0), Y0 = sy(y0, z0), X1 = sx(x), Y1 = sy(y, z); for (const [w, f] of [[6, col], [2.2, '#ffffff']]) { c.globalAlpha = (1 - k) * 0.9; c.strokeStyle = f; c.lineWidth = w; c.beginPath(); c.moveTo(X0, Y0); for (let i = 1; i < 6; i++) c.lineTo(X0 + (X1 - X0) * i / 6 + Math.sin(i * 9 + x) * 9, Y0 + (Y1 - Y0) * i / 6 + Math.cos(i * 7 + y + Math.floor(this.t * 30)) * 11); c.lineTo(X1, Y1); c.stroke(); } } c.restore(); } });
}
MS_MIRROR.pwArc = (m, d) => pwArcFx(msNetEnt(d.a), (d.l || []).map(id => msNetEnt(id)), pwPolCol(d.s));
const pwCabOn = (m, s) => { m.pwCab = s; m.invul = 1e9; pwPolStart(); msGround((c, g) => { if (m.dead || m.remove) { g.dur = 0; return; } const X = sx(m.x), Y = sy(m.y, 0), r = PW_POL.r; if (X < -80 || X > WW + 80) return; c.save(); c.globalAlpha = 0.2; c.fillStyle = pwPolCol(s); c.beginPath(); c.ellipse(X, Y, r, r * GR, 0, 0, TAU); c.fill(); c.globalAlpha = 0.85; c.strokeStyle = pwPolCol(s); c.lineWidth = 2.5; c.setLineDash([9, 6]); c.lineDashOffset = -game.t * 30 * s; c.stroke(); c.restore(); }); };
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
    c.save(); c.globalAlpha = a; c.fillStyle = 'rgba(10,8,30,.72)'; c.beginPath(); c.ellipse(X, Y, R * 1.26, R * 0.86, 0, 0, TAU); c.fill();
    const lid = () => { c.beginPath(); c.moveTo(X - R, Y); c.quadraticCurveTo(X, Y - H * 2, X + R, Y); c.quadraticCurveTo(X, Y + H * 1.7, X - R, Y); c.closePath(); };
    c.save(); lid(); c.clip(); c.fillStyle = '#f2e6c0'; c.fillRect(X - R, Y - R, R * 2, R * 2); const me = msSelf(), gx = X + (me ? clamp((sx(me.x) - X) * 0.06, -26, 26) : 0), gy = Y + 7; c.fillStyle = '#e8a020'; c.beginPath(); c.arc(gx, gy, R * 0.44, 0, TAU); c.fill(); c.strokeStyle = '#7a3a08'; c.lineWidth = 4; c.stroke(); c.fillStyle = '#120a18'; c.beginPath(); c.ellipse(gx, gy, R * (warn ? 0.06 : 0.13 + 0.04 * Math.sin(E.t * 18)), R * 0.36, 0, 0, TAU); c.fill(); c.fillStyle = 'rgba(255,255,255,.85)'; c.beginPath(); c.arc(gx - 14, gy - 15, 6, 0, TAU); c.fill(); c.restore();
    c.strokeStyle = '#1a1030'; c.lineWidth = 7; lid(); c.stroke(); c.strokeStyle = '#8a7ad8'; c.lineWidth = 2.5; c.stroke(); for (let i = -2; i <= 2; i++) { c.beginPath(); c.moveTo(X + i * 30, Y - H * (1 - Math.abs(i) * 0.2) - 4); c.lineTo(X + i * 38, Y - H - 22 + Math.abs(i) * 7); c.stroke(); }
    if (!warn) { c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.17 * a * o; c.fillStyle = '#ffd86a'; const x0 = X - E.s * R * 0.96; c.beginPath(); c.moveTo(x0, Y - 5); c.lineTo(x0, Y + 7); c.lineTo(E.s < 0 ? WW : 0, WH); c.lineTo(E.s < 0 ? WW : 0, 130); c.closePath(); c.fill(); }
    c.restore(); } });
}
// 最上层：眼睛在哪边、自己现在看没看它
function pwEyeOver(c, E) {
  if (!E) return; const me = msSelf(), warn = E.t < E.warn, bad = me && me.face === E.s, left = E.warn - E.t, go = warn && left > 0.5 && E.on && !E.on(), col = go ? '#ffd86a' : bad ? '#ff7a5a' : '#9affc0', X = WW / 2;   // go：领主扔出来的眼睛，先绕到它那一侧
  uiTextWorld(c, warn ? (go ? '绕到' + pwEyeSide(E.s) + '边，背对眼睛' : E.on ? bad ? '转身！背对眼睛' : '别动，让他看见自己' : pwEyeSide(E.s) + '边有只眼睛要睁开') + '　' + Math.max(0, left).toFixed(1) : bad ? '别看它！转身！' : '就这样，别回头', X, 112, warn && !bad ? '#ffe8a8' : col);
  if (me && !me.dead) { const x = sx(me.x), y = sy(me.y, me.z) - me.h - 34, d = go ? E.s : -E.s; c.save(); c.globalAlpha = 0.95; c.fillStyle = col; c.strokeStyle = '#140a1a'; c.lineWidth = 3; c.translate(x + d * (bad || go ? 4 * Math.sin(game.t * 14) : 0), y); c.scale(d, 1); c.beginPath(); c.moveTo(-15, -6); c.lineTo(2, -6); c.lineTo(2, -14); c.lineTo(18, 0); c.lineTo(2, 14); c.lineTo(2, 6); c.lineTo(-15, 6); c.closePath(); c.stroke(); c.fill(); c.restore(); }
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
function pwBatteryFx(x, y, d) { addFx({ x, y, z: 0, dur: d, draw(c) { const k = Math.min(1, this.t / 0.35), X = sx(x), Y = sy(y, 62 * (1 - k * k)), on = Math.sin(this.t * (12 + this.t * 40)) > 0; c.save(); c.translate(X, Y - 10); c.strokeStyle = '#0c0e16'; c.lineWidth = 2.5; c.fillStyle = '#5a6272'; c.fillRect(-8, -11, 16, 20); c.strokeRect(-8, -11, 16, 20); c.fillStyle = on ? '#ffe070' : '#c8803c'; c.fillRect(-5, -16, 10, 6); c.strokeRect(-5, -16, 10, 6); c.restore(); } }); }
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
      addFx({ x: e.x, y: DEPTH + 5, z: 0, dur: p.burn + 0.1, draw(c) { if (e.pwFuse !== F || e.dead) { this.t = this.dur; return; } const k = clamp(F.t / p.burn, 0, 1), X0 = sx(e.x) + e.face * 14, Y0 = sy(e.y, e.z + 34), X1 = sx(F.x), Y1 = sy(F.y, 42), sag = 22 * (1 - Math.min(1, Math.abs(X1 - X0) / p.max)), q = u => [X0 + (X1 - X0) * u, Y0 + (Y1 - Y0) * u + Math.sin(u * Math.PI) * sag]; c.save(); c.lineCap = 'round'; c.strokeStyle = '#14100c'; c.lineWidth = 5; c.beginPath(); for (let i = 0; i <= 10; i++) { const [x, y] = q(k + (1 - k) * i / 10); i ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke(); c.strokeStyle = '#f4ece0'; c.lineWidth = 2.6; c.stroke(); const [fx, fy] = q(k), r = 13 + Math.sin(F.t * 40) * 3; c.globalCompositeOperation = 'lighter'; c.fillStyle = '#ff8a2a'; c.beginPath(); c.arc(fx, fy, r, 0, TAU); c.fill(); c.fillStyle = '#ffeab0'; c.beginPath(); c.arc(fx, fy, r * 0.5, 0, TAU); c.fill(); c.restore(); } }); })],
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
function pwWardFx(m) { const core = () => (m.pwCore && !m.pwCore.dead ? m.pwCore : ents.find(e => e.kind === 'pwCore' && !e.dead && !e.remove)); addFx({ x: 0, y: -1, z: 0, dur: 1e9, draw(c) { if (m.dead || m.remove || !(m.msMul && m.msMul.pwWard)) { this.t = this.dur; return; } const o = core(); if (!o || !msShown(m)) return; const X0 = sx(o.x), Y0 = sy(o.y, 58), X1 = sx(m.x), Y1 = sy(m.y, m.z + m.h * 0.55); c.save(); c.globalCompositeOperation = 'lighter'; c.strokeStyle = '#5ad0ff'; c.globalAlpha = 0.5 + 0.2 * Math.sin(game.t * 12); c.lineWidth = 7; c.beginPath(); c.moveTo(X0, Y0); c.quadraticCurveTo((X0 + X1) / 2, Math.min(Y0, Y1) - 60, X1, Y1); c.stroke(); c.strokeStyle = '#e8fcff'; c.lineWidth = 2; c.setLineDash([14, 10]); c.lineDashOffset = -game.t * 160; c.stroke(); c.restore(); } }); }
