/* =====================================================================
   03. 占位模型：角色 / 怪物 / NPC 的图还没下好时，脚下转一个召唤法阵、身子的位置一团柔光；图到了换成真正的模型并淡入
   ===================================================================== */
const SUMMON_IN = 0.4;   // 淡入多久
class SummonModel {
  constructor() { this.skel = { map: {} }; this.m = null; this.t0 = 0; this.next = 0; }
  // 去下这个实体自己的图；下不来过几秒再要一次（loadArt 自己也会重试）
  load(e) {
    if (game.t < this.next) return; this.next = game.t + 6;
    const N = e.npc, D = MON[e.kind], C = CLASSES[e.cls], make = N ? () => IMG[N.art] && new NpcModel(N.art, N.h, N.still) : D ? D.model : C && C.model; if (!make) return;
    (N ? loadArtKeys([N.art]) : loadBundles(D ? monBundles([e.kind]) : ['spr:' + e.cls])).then(() => { const m = make(); if (m && !(m instanceof SummonModel) && !this.m) { this.m = m; this.t0 = game.t; } });
  }
  draw(c, pose, t = 0, opts) {
    const e = this.e ??= ents.find(o => o.model === this || o.model && o.model.model === this), k = this.m ? clamp((game.t - this.t0) / SUMMON_IN, 0, 1) : 0; if (e && !this.m) this.load(e);
    const r = e ? Math.max(26, e.w * 2.4) : 32, h = e ? e.h : 96, col = e && e.team === 'e' ? '#c070ff' : '#8ac8ff', f = 0.85 + 0.15 * Math.sin(t * 5);
    if (k < 1) {
      c.save(); c.globalAlpha *= 1 - k;
      drawFlat(c, 'rune', 0, 0, r, { col, rot: t * 0.9, alpha: 0.9 * f }); drawFlat(c, 'groundring', 0, 0, r * 1.1, { col, rot: -t * 0.6, alpha: 0.5 });
      drawSpr(c, 'aura', 0, 4, 0, h * (0.9 + 0.1 * f), { ay: 1, col, alpha: 0.5 * f }); drawSpr(c, 'softglow', 0, -h * 0.45, h * 0.6, h * 0.95, { col, alpha: 0.5 * f });
      c.restore();
    }
    if (!this.m) return;
    c.save(); c.globalAlpha *= k; this.m.draw(c, pose, t, opts); c.restore(); if (k >= 1) { if (e.model === this) e.model = this.m; else if (e.model && e.model.model === this) e.model.model = this.m; }   // 装成尸体 / 石像的怪，真身包在伪装里面
  }
}
const summonModel = () => new SummonModel();
