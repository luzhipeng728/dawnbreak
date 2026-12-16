/* =====================================================================
   91c. 电脑对手的打法（闯塔用，game/duel_tower.js）：同一个大脑（fighter_ai.js），换站位、出手时机和爱用的技能。练习赛 / 排位的电脑不走这里
   - rush 抢攻：一直贴脸，不怎么防；倒地也守在旁边等你起身
   - counter 反击：在出手范围外来回晃，自己很少先动手；你的招放完还没收住，它就冲进来
   - zone 牵制：站远处扔东西，被近身就手忙脚乱
   - kite 风筝：边打边退，一靠近就后跳；退到墙边就没地方跑了
   - grab 抓取：贴上来先抓；跳起来抓不到
   每种打法都有一个看得出来的弱点（tip），玩家能针对着打
   ===================================================================== */
const AI_STYLES = {
  rush: { name: '抢攻', col: '#ff8a4a', desc: '开局就冲，一套接一套，几乎不防', tip: '它出手很急：先后跳躲开第一下，再还手', L: b => ({ aggr: Math.min(1, 0.72 + b.aggr * 0.35), def: b.def * 0.3 }), want: 46, wake: 62 },
  counter: { name: '反击', col: '#7ac8ff', desc: '不先动手，专等你放空', tip: '别在远处空挥。走进去再停一下，骗它先出手', L: b => ({ aggr: 0.25, def: Math.min(0.95, b.def * 1.5), react: b.react * 0.75 }), want: 135, sway: 34, punish: 1, patience: 2.4 },
  zone: { name: '牵制', col: '#c08aff', desc: '站在远处不停放招', tip: '上下走位躲开再靠近，贴身以后它不会防', L: b => ({ aggr: Math.min(1, b.aggr + 0.2), def: b.def * 0.4 }), want: 265, prefer: ['proj', 'poke', 'aoe', 'gap'] },
  kite: { name: '风筝', col: '#8ae89a', desc: '边打边退，一靠近就跑', tip: '把它逼到墙边，它就没地方退了', L: b => ({ aggr: Math.min(1, b.aggr + 0.15), def: b.def }), want: 300, flee: 135, prefer: ['proj', 'poke'] },
  grab: { name: '抓取', col: '#ffd24a', desc: '贴上来就抓，格挡也没用', tip: '抓取只有贴身才够得着：隔开一点，它扑空的时候就是机会', L: b => ({ aggr: Math.min(1, b.aggr + 0.3), def: b.def * 0.5 }), want: 44, prefer: ['grab'] },
};
// 难度可以是小数：1.5 = 简单和普通的正中间；低于 1 = 比简单再弱一点（最低 0）
function aiLevelMix(v) { const i = clamp(Math.floor(v), 1, 2), k = v - i, A = AI_LEVELS[i], B = AI_LEVELS[i + 1], o = {}; for (const q in A) o[q] = Math.max(q === 'react' || q === 'think' ? 0.02 : 0, A[q] * (1 - k) + B[q] * k); return o; }
class StyleBrain extends FighterBrain {
  constructor(p, level, style) { super(p, 2); this.base = aiLevelMix(level); this.setStyle(style); }
  setStyle(s) { this.style = AI_STYLES[s] ? s : 'rush'; this.S = AI_STYLES[this.style]; this.L = { ...this.base, ...this.S.L(this.base) }; this.lastTouch = this.t; }
  reset() { super.reset(); this.lastTouch = 0; this.cornerT = -9; }
  // 爱用的技能先挑；挑不到再按原来的
  pickSkill(kinds, adx, ady, inAir) {
    const F = this.S.prefer; if (F && kinds.length > 1 && Math.random() < 0.8) { const k = kinds.filter(x => F.includes(x)), id = k.length ? super.pickSkill(k, adx, ady, inAir) : null; if (id) return id; }
    return super.pickSkill(kinds, adx, ady, inAir);
  }
  // 背后没地方退了（离墙 70 以内、对手在另一边）
  cornered(dir) { const R = game.room, p = this.p; return !!R && (dir > 0 ? p.x - R.x0 : R.x1 - p.x) < 70; }
  // 站远处的打法：两秒半没出手（那个距离够得着的招都在冷却）就一点点往前压，别站着发呆
  far() { const w = this.S.want; return w > 200 ? Math.max(95, w - Math.max(0, this.t - this.lastTouch - 2.5) * 80) : w; }
  fleeAt() { return Math.min(this.S.flee, this.far() - 25); }
  move(o, dx, dy, adx, ady, dir) {
    const p = this.p, P = p.pad, S = this.S; if (!p.free) return;
    const low = o.st === 'down' || o.st === 'getup', far = this.far(), want = low ? S.wake || Math.max(110, Math.min(200, far)) : far + (S.sway ? Math.sin(this.t * 2.6) * S.sway : 0);
    if (this.yWob <= 0 || Math.random() < 0.01) this.yWob = rnd(-1, 1) * (S.want > 150 ? 30 : 8);
    const ex = o.x - dir * want - p.x, ey = clamp(o.y + (adx > 150 ? this.yWob : 0), 8, DEPTH - 8) - p.y;
    if (Math.abs(ex) > 14) { const d = Math.sign(ex); P.hold(d > 0 ? 'right' : 'left'); if (Math.abs(ex) > 150 || (S.flee && d !== dir && adx < this.fleeAt())) P.runDir = d; }
    else if (p.face !== dir && adx > 20) P.hold(dir > 0 ? 'right' : 'left');
    if (Math.abs(ey) > 5) P.hold(ey > 0 ? 'down' : 'up');
  }
  attack(o, dx, dy, adx, ady, dir) {
    const p = this.p, P = p.pad, S = this.S, hurt = o.st === 'hit' || o.st === 'air' || o.st === 'down' || o.st === 'held';
    if (hurt || p.st === 'act') this.lastTouch = this.t;
    if (S.flee && p.free && !hurt && adx < this.fleeAt() && !this.cornered(dir) && Math.random() < 0.6) {   // 风筝：靠近了就退（能后跳就后跳，不能就转身跑）
      if (canBackstep(p) && Math.random() < 0.5) { P.hold('down'); P.tap('jump'); } else { P.hold(dir > 0 ? 'left' : 'right'); P.runDir = -dir; }
      return;
    }
    const L0 = this.L; let L = L0;
    if (S.punish) {   // 反击：对手的招已经打完、还没收住，或者正在挨打 → 全力上；太久没人动手也会自己来一下
      const open = o.st === 'act' && o.act && o.actT > (o.act.counterEnd || 0) + 0.02 && adx < 240;
      if (open || hurt) L = { ...L0, aggr: 1, combo: Math.max(L0.combo, 0.8) }; else if (this.t - this.lastTouch > S.patience) L = { ...L0, aggr: 0.75 };
      if (open && adx > 80 && p.free) { const id = super.pickSkill(['gap', 'launch', 'poke'], adx, ady, false); if (id && this.cast(id, dir)) return; P.hold(dir > 0 ? 'right' : 'left'); P.runDir = dir; return; }
    }
    this.L = L; try { super.attack(o, dx, dy, adx, ady, dir); } finally { this.L = L0; }
  }
}
