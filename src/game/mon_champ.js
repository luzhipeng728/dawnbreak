/* =====================================================================
   强化怪（docs/MID_CURVE.md）：房间里随机一两只小怪名字变成橙色、脚下带光圈，数值高一点、经验双倍——
   并且一照面（或者第一次挨打）就先把自己的招牌招放出来，放完之前不会被秒。这样每张图、每种怪的特色至少看得见一次
   对照官方：강화(챔피언) 等级 = 进图时随机加在普通怪身上的强化，难度越高只数越多，经验 2 倍，老版本打倒 10 只以上结算有奖励
   改怪物状态只在主机；队员那边的傀儡由 mtNetState 的第 7 位补上光圈和减伤（net/coop.js snapshot）
   ===================================================================== */
const CHAMP_COL = '#ff9a3a';
const CHAMP_MODS = [null,
  { name: '狂暴的', atk: 1.25 },
  { name: '敏捷的', spd: 1.3 },
  { name: '坚硬的', hp: 1.5 },
  { name: '幸运的', gold: 5 },
];
const CHAMP_N = [1, 1.5, 2, 2.5];      // 每个房间几只（普通 / 冒险 / 勇士 / 王者；小数 = 按概率多一只）
const CHAMP_HOLD = 0.4, CHAMP_WAIT = 5;   // 亮招之前受到的伤害 ×0.4；从第一次挨打 / 出手算起最多护 5 秒（一直被控着也到点就没了）
const CHAMP_STATS = { n: 0, show: 0, skip: 0, kinds: {} };   // 测试用
// 能当众亮出来的招：这种怪自己的招牌招（applyMonIdentity 编译的），太长的（4 秒以上）不算；只有特性没有招的用冷却最长的那招
function champMoves(m) {
  const L = (m.def_.attacks || []).filter(A => A.act && A.act.dur <= 4 && !(m.msRooted && A.range[1] < 60)), S = L.filter(A => A.sig);
  return S.length ? S : L.filter(A => A.cd[1] >= 4);
}
// 会自爆的不等玩家动手就没了、偷了钱的会带着奖励跑掉：都不当强化怪
const champGone = D => (D.msAll || []).some(A => A.ms === 'steal' || A.ms === 'explode' && A.p.suicide);
const champOk = m => !m.boss && !m.elite && !m.dead && !m.remove && !m.botSkip && !(m.invul > 1e6) && !m.mtKid && !m.msDisg && !m.champ && !rrProp(m) && m.def_ && !m.def_.msObj && !m.def_.coward && !champGone(m.def_) && !!m.msHome && champMoves(m).length > 0;
function champOn(m, i) {
  const C = CHAMP_MODS[i]; m.champ = { i, t0: 0, wait: 0.7, done: false, hp0: m.hpMax, atk0: m.atk };
  m.hp = m.hpMax = Math.round(m.hpMax * 1.4 * (C.hp || 1)); m.atk *= C.atk || 1; m.speed *= C.spd || 1; m.exp = Math.round(m.exp * 2);
  m.name = C.name + m.name; m.scale = (m.scale || 1) * 1.06;
  msMulSet(m, 'champ', CHAMP_HOLD); champFx(m); CHAMP_STATS.n++;
}
// 进房刷完怪以后挑：这一趟里还没亮过相的怪优先，好让每种怪都轮得到
function champPick(dg, room) {
  if (room.type === 'boss' || dg.guest || dg.def.raid || dg.def.abyss || dg.def.story || dg.def.lvl[0] < 6) return;
  const k = CHAMP_N[dg.diff] || 1, n = Math.max(room.type === 'elite' ? 0 : 1, Math.floor(k + Math.random()) - (room.type === 'elite' ? 1 : 0)), seen = dg.champSeen ??= {};
  const L = ents.filter(champOk).map(m => [m, (seen[m.kind] || 0) + Math.random() * 0.9]).sort((a, b) => a[1] - b[1]), used = new Set();
  for (const [m] of L) { if (used.size >= n) break; if (used.has(m.kind)) continue; used.add(m.kind); seen[m.kind] = (seen[m.kind] || 0) + 1; champOn(m, 1 + Math.floor(Math.random() * (CHAMP_MODS.length - 1))); }
}
function champFind(m, p, slack) {
  const dx = Math.abs(p.x - m.x), dy = Math.abs(p.y - m.y);
  const L = champMoves(m).filter(A => dx <= A.range[1] * slack && (slack > 1 || dx >= A.range[0]) && dy <= A.dy * slack && (!A.cond || A.cond(m)));
  return L.length ? pick(L) : null;
}
function champEnd(m, shown) { m.champ.done = true; msMulSet(m, 'champ', null); CHAMP_STATS[shown ? 'show' : 'skip']++; if (shown) CHAMP_STATS.kinds[m.kind] = (CHAMP_STATS.kinds[m.kind] || 0) + 1; }
// 每帧（msTick 里、主机）：够得着就放；返回 true = 这一帧已经出招
function champTick(m, dt) {
  const C = m.champ, p = game.player;
  if (champLate(m)) return false;
  if (C.act) { if (m.act !== C.act && !m.act && !(m.msQueue && m.msQueue.length)) champEnd(m, true); return false; }   // 连招（seq / then）等最后一步放完
  if (!p || p.dead || m.busy || m.stun > 0 || m.z > 2 || m.invul > 0 || (C.wait -= dt) > 0 || !C.hit && cloaked(p)) return false;
  if (m.status && (m.status.stun || m.status.freeze || m.status.sleep || m.status.confuse)) return false;
  const A = champFind(m, p, 1) || (C.hit ? champFind(m, p, 1.6) : null);
  if (!A) {   // 够不着：走到放得出来的距离（平时站得远的怪，招牌招是贴身的也走过去）
    const W = champMoves(m)[0], s = Math.sign(m.x - p.x) || 1, R = game.room;
    if (Math.abs(p.x - m.x) < 420 && !m.msRooted) { m.goalX = clamp(p.x + s * clamp(m.def_.pref || 60, W.range[0] + 12, Math.max(20, W.range[1] - 14)), R.x0 + 30, R.x1 - 30); m.goalY = clamp(p.y, 8, DEPTH - 8); m.think = Math.max(m.think, 0.2); }
    return false;
  }
  C.t0 ||= game.t;
  const S = A.ms && MON_SKILLS[A.ms]; if (S && S.desc) fxText(S.desc + '！', m.x, m.y, m.z + Math.max(0, m.h * (m.scale || 1) - 70) + champTop(m) + 14, { col: '#ffe0a0', size: 15, dur: 1.1 });   // 比头顶的名字再高一行
  const ai = m.def_.attacks.indexOf(A); if (ai >= 0) m.acd[ai] = rnd(A.cd[0], A.cd[1]); m.aiCd = rnd(1, 1.8);
  msStart(m, A, { superArmor: true }); C.act = m.act; return true;
}
const champLate = m => { const C = m.champ, late = C.t0 && game.t - C.t0 > CHAMP_WAIT; if (late) champEnd(m, !!C.act); return late; };
// 挨打（msOnDamaged 里）：亮完之前留一口气；第一下顶住不硬直，下一帧就还手
function champHit(m, a) {
  if (!m.puppet && champLate(m)) return;
  const C = m.champ, low = Math.round(m.hpMax * 0.12); if (m.hp < low) m.hp = low;
  if (C.hit || m.puppet) return; C.hit = true; C.t0 ||= game.t; C.wait = 0; const who = a && a.summon ? a.owner : a;
  if (who && who.fighter && typeof coop !== 'undefined' && coop.role === 'host') { m.tgt = who; m.tgtT = game.t; }   // 组队：谁打的就还给谁
  if (!C.act && m.st !== 'held' && m.z <= 2) m.superArmor = Math.max(m.superArmor || 0, 0.35);
}
// 头顶名字的高度：身上有顺序标记 / 阵营旗就再往上让一格
const champTop = m => m.rrMark ? 54 : m.mtSide ? 38 : 16;
// 光圈画在脚下，名字画在最上层（不被自己和别的怪挡住）；主机、队员都画
function champFx(m) {
  addFx({ x: m.x, y: 1e4, z: 0, dur: 1e9, update() { if (m.dead || m.remove || m.champ.done) this.t = this.dur; }, draw(g) { if (msShown(m)) uiTextWorld2(g, m.name, sx(m.x), sy(m.y, m.z) - m.h * (m.scale || 1) - champTop(m), CHAMP_COL); } });
  addFx({ x: m.x, y: m.y - 1, z: 0, dur: 1e9, update() { this.x = m.x; this.y = m.y - 1; if (m.dead || m.remove) this.t = this.dur; }, draw(g) {
    if (!msShown(m)) return; const X = sx(m.x), Y = sy(m.y, 0), r = (m.w + 16) * (m.scale || 1), hot = m.champ && !m.champ.done, t = game.t;
    g.save(); g.globalCompositeOperation = 'lighter'; g.translate(X, Y); g.scale(1, 0.36);
    const G = g.createRadialGradient(0, 0, r * 0.3, 0, 0, r * 1.25); G.addColorStop(0, 'rgba(255,120,30,0)'); G.addColorStop(0.75, `rgba(255,140,40,${hot ? 0.5 : 0.28})`); G.addColorStop(1, 'rgba(255,120,30,0)'); g.fillStyle = G; g.beginPath(); g.arc(0, 0, r * 1.25, 0, TAU); g.fill();
    g.strokeStyle = CHAMP_COL; g.lineWidth = 2.5; g.globalAlpha = hot ? 0.95 : 0.5; g.rotate(t * 1.6); for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(0, 0, r, i * TAU / 4, i * TAU / 4 + 0.9); g.stroke(); }
    g.restore();  } });
}
// 队员：快照第 7 位（0 没有 / 1~4 亮过了 / 11~14 还没亮）
function champNet(m, v) {
  if (!v) return; const hot = v > 10, i = v % 10;
  if (!m.champ) { m.champ = { i, t0: 0, done: !hot }; champFx(m); }
  if (m.champ.done === hot) m.champ.done = !hot;
  msMulSet(m, 'champ', hot ? CHAMP_HOLD : null);
}
const champWire = m => m.champ ? m.champ.i + (m.champ.done ? 0 : 10) : 0;
