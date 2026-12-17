/* =====================================================================
   领主亮相：进领主房先给它一个镜头 + 一声吼 + 名牌，再把镜头还给玩家（以前领主站在屏幕右边外面，打了几秒才看到它长什么样）
   - 每次打开网页后第一次碰到这个领主：完整版（约 1.4 秒，期间双方都不出手、不算通关时间，按任意动作键 / 点一下就跳过）
   - 之后再刷、组队、团本、机器人代打，或者在设置里关掉（bossIn）：只出名牌，不停手
   - 名牌第二行：图鉴里知道怎么打的写怎么打（game/beast.js 的 knows），不知道的写等级和图名
   ===================================================================== */
const BOSS_IN = { hold: 1.05, back: 0.36, plate: 2.2, brief: 1.7 }, BOSS_IN_SKIP = ['attack', 'jump', 'cmd', 'cmdB', ...Array.from({ length: 14 }, (_, i) => 's' + i)];
const biWidth = (s, z) => [...s].reduce((a, ch) => a + (ch.charCodeAt(0) > 255 ? z : z * 0.56), 0);
const bossIntro = {
  b: null, t: 0, full: false, seen: new Set(),
  start(dg, b) {
    const p = game.player, co = typeof coop !== 'undefined' && coop.role;
    this.b = b; this.t = 0; this.dg = dg; this.full = uiPref('bossIn') && !this.seen.has(b.kind) && !co && !dg.def.raid && !bot.on && !b.remove && !(p && p.st === 'act'); this.seen.add(b.kind);   // 开着载具进来的（动作跨房间）不打断
    if (!this.full) return;
    if (p && b.x) b.face = p.x < b.x ? -1 : 1;
    for (const e of ents) if (e.team === 'p' && e !== p && !e.act && e.setState && (e.st === 'walk' || e.st === 'run')) { e.vx = e.vy = 0; e.setState('idle'); }   // 召唤物也站住
    if (!b.act && b.doAct) b.doAct({ name: 'intro', clip: 'roar', dur: BOSS_IN.hold, superArmor: true });
    this.cx = clamp(b.x - WW * 0.6, game.room.x0, Math.max(game.room.x0, game.room.x1 - WW)); cam.x = this.cx;
    game.after(0.32, () => { if (this.b === b && this.frozen()) { cam.shake = Math.max(cam.shake, 5); sfx.boom(0.7); } });
  },
  on() { return !!this.b && game.dungeon === this.dg; },   // 亮相到一半放弃回城 / 进决斗：不再算数（不然城里的镜头会停在领主那边）
  frozen() { return this.full && this.t < BOSS_IN.hold + BOSS_IN.back && this.on(); },
  skip() { if (this.frozen() && this.t > 0.3 && this.t < BOSS_IN.hold) { this.t = BOSS_IN.hold; if (this.b.act && this.b.act.name === 'intro') this.b.endAct(); } },
  camX(want) { const k = clamp((this.t - BOSS_IN.hold) / BOSS_IN.back, 0, 1); return this.cx + (want - this.cx) * (k * k * (3 - 2 * k)); },
  tick(dt) {
    if (!this.b) return; this.t += dt; if (this.b.dead || this.t > (this.full ? BOSS_IN.plate : BOSS_IN.brief)) { this.b = null; return; }
    if (this.full && BOSS_IN_SKIP.some(a => input.hit(a))) this.skip();
  },
  sub(b) { const G = typeof BEAST_GUIDE !== 'undefined' && BEAST_GUIDE[b.kind]; return G && beast.knows(b.kind) ? '怎么打：' + G.c : `Lv.${b.lvl} · ${this.dg.def.name}`; },
  draw(c) {
    const b = this.b; if (!this.on()) return; const rare = !!this.dg.def.bossAlt && this.dg.def.bossAlt.kind === b.kind, T = this.full ? BOSS_IN.plate : BOSS_IN.brief, t = this.t - (this.full ? 0.22 : 0.3); if (t < 0) return;
    const a = Math.min(1, t / 0.14, (T - this.t) / 0.3), k = easeOut(Math.min(1, t / 0.22)), big = this.full, Y = big ? 690 : touch.on ? 500 : 250, size = big ? 92 : 52, x = (big ? 130 : 110) - (1 - k) * 160, tag = rare ? '稀有领主' : '领主';
    const nw = Math.max(biWidth(b.name, size), biWidth(this.sub(b), big ? 30 : 24)), w = Math.max(big ? 760 : 460, x + nw + 130);
    c.save(); c.globalAlpha = Math.max(0, a); const G = c.createLinearGradient(0, 0, w, 0); G.addColorStop(0, 'rgba(10,4,6,.86)'); G.addColorStop(0.72, 'rgba(10,4,6,.7)'); G.addColorStop(1, 'rgba(10,4,6,0)');
    c.fillStyle = G; c.fillRect(0, Y - size * 1.5, w, size * 2.25); c.fillStyle = rare ? '#ffd23a' : '#ff4a2e'; c.fillRect(0, Y - size * 1.5, w * 0.7 * k, 4); c.fillRect(0, Y + size * 0.75 - 4, w * 0.7 * k, 4); c.fillRect(x - 34, Y - size * 0.82, 9, size * 0.98);
    uiText(tag, x, Y - size * 1.0, { size: big ? 28 : 21, color: rare ? '#ffe07a' : '#ff8a6a', sw: 5, weight: 900 });
    uiText(b.name, x, Y, { size, color: '#fff4e0', sw: big ? 12 : 8, stroke: '#2a0a08', weight: 900, font: '"PingFang SC","Microsoft YaHei",serif' });
    uiText(this.sub(b), x + 2, Y + size * 0.52, { size: big ? 30 : 24, color: '#ffdcb0', sw: 5 });
    c.restore();
  },
};
document.addEventListener('pointerdown', () => bossIntro.skip());
