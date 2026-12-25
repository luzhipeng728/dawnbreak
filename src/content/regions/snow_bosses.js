/* =====================================================================
   万年雪山 · 领主的自定义钩子（机制库覆盖不到的部分；其余全部在 snow.js 的数据里，规划见 docs/BOSS_PLAN.md §2 万年雪山）
   - 冰雪女王洛丝的壁钟（REGION_HOOKS.roseClock，官方 HK61「洛丝的壁钟」）：左墙上的壁钟每隔十几秒敲响，2.6 秒后一道寒潮从壁钟那边横扫宫殿——
       只有躲到王座后面（王座右边）的人没事，其余的挨 22% 最大 HP 的真实伤害并被冻住（普通难度打折）。
       组队：主机敲钟时发 hook 事件，队员这边同样出预警、到点只判定自己；平时的倒数本地走（HUD）
   - 洛丝走下王座（最后一个阶段）：不再固定不动（形态机制 form 在 snow.js，这里只解开 rooted）
   ===================================================================== */
REGION_HOOKS.roseClock = {
  sig: ['洛丝的壁钟（钟响时躲到王座后）'],
  onSpawn(m) { m.clock = { next: 12, warn: 0, tx: Math.round(m.x) }; snClockProp(m); },
  update(m, dt) {   // 领主没在出手（test/boss.mjs 安抚着它逐招测、车轮战观战）时壁钟不走
    const C = m.clock; if (!C || m.msHidden || m.msIdle || m.aiCd > 20) return; if (C.warn > 0) { C.warn -= dt; return; } C.next -= dt; if (C.next <= 0) snClockStart(m); },
  onPhase(m, i) { if (i === m.def_.msPhases.length - 1) m.msRooted = false; },
  hud(c, m, x, y) { const C = m.clock; if (!C) return; uiText(C.warn > 0 ? '钟响了——躲到王座后面！' : `壁钟 ${Math.ceil(C.next)}s`, x + 790, y + 14, { size: 15, align: 'right', color: C.warn > 0 ? '#bfe6ff' : '#c8d8e8', sw: 3 }); },
  mirror: {
    clock(m, d) { const C = m.clock ??= { next: 0, warn: 0, tx: d.tx }; C.tx = d.tx; C.warn = d.w; C.next = d.n; snClockRun(m, C); },
    tick(m, dt) { const C = m.clock; if (!C) return; if (C.warn > 0) C.warn = Math.max(0, C.warn - dt); else C.next = Math.max(0, C.next - dt); } },
};
function snClockStart(m) {
  const C = m.clock; C.warn = 2.6; C.next = m.msPhase >= 2 ? 16 : 20;
  MS_STATS.mech.roseClock = (MS_STATS.mech.roseClock || 0) + 1;
  snClockRun(m, C);
  msNetEv(m, null, 'hook', { h: 'clock', w: C.warn, n: C.next, tx: C.tx });
}
// 预警：从左墙到王座前面、整条纵深闪烁（安全的只有王座后面那一段，画一条绿线 + 往那边走的箭头）；地面层自己画，到点结算
function snClockRun(m, C) {
  const S = C.tx - 20;
  toastMsg('洛丝的壁钟敲响了——躲到王座后面！', '#bfe6ff', 'now'); msSay(m, '时间……冻结吧。', '#bfe6ff', 15); sfx.buff();
  msGround((c, g) => {
    const k = g.t / g.dur, blink = Math.floor(g.t * (5 + k * 12)) % 2, X0 = sx(20), X1 = sx(S), Y0 = sy(0, 0), Y1 = sy(DEPTH, 0);
    const Xe = X0 + (X1 - X0) * Math.min(1, 0.3 + k), h = Y1 - Y0, in0 = Math.min(1, g.t * 8), G = c.createLinearGradient(X0, 0, Xe, 0), V = c.createLinearGradient(0, Y0, 0, Y1);
    V.addColorStop(0, 'rgba(8,16,48,.62)'); V.addColorStop(0.5, 'rgba(8,16,48,.4)'); V.addColorStop(1, 'rgba(8,16,48,.62)'); G.addColorStop(0, 'rgba(110,190,255,.3)'); G.addColorStop(0.7, 'rgba(150,215,255,.45)'); G.addColorStop(1, 'rgba(235,250,255,.85)');
    c.save(); c.beginPath(); c.rect(X0, Y0 - 2, X1 - X0, h + 4); c.clip(); c.globalAlpha = in0; c.fillStyle = V; c.fillRect(X0, Y0, X1 - X0, h); c.globalAlpha = in0 * (0.45 + 0.2 * k + 0.2 * blink); c.fillStyle = G; c.fillRect(X0, Y0, Xe - X0, h);
    for (let i = 0; i < 11; i++) { const u = (g.t * (0.5 + 0.06 * i) + i * 0.37) % 1; drawSpr(c, 'icespike', X0 + (Xe - X0) * u, Y0 + h * ((i * 0.29 + 0.1) % 1), 120, 0, { alpha: Math.sin(u * Math.PI) }); } c.restore();   // 寒气从壁钟那边一股股涌过来
    drawAlong(c, 'laser', Xe, Y0, Xe, Y1, 16, { alpha: 0.5 + 0.5 * k });
    for (const y of [Y0, Y1]) { drawAlong(c, 'cutline', X0 - 40, y, X1 + 40, y, 30, { col: TELE_RED, alpha: in0 }); drawAlong(c, 'cutline', X0 - 40, y, X1 + 40, y, 20, { add: false, col: TELE_RED, alpha: in0 * 0.8 }); }
    for (const w of [34, 18]) drawAlong(c, 'cutline', X1, Y0 - 34, X1, Y1 + 34, w, { col: '#8affc8', alpha: (0.75 + 0.25 * blink) * in0 }); for (let i = 0; i < 4; i++) drawSpr(c, 'telearrow', X1 + 20 + ((g.t * 50 + i * 7) % 34), Y0 + h * (i + 0.5) / 4, 0, 32, { col: '#5affb0', alpha: 0.95 * in0 });   // 安全线：绿的，箭头指向王座后面
  }, { dur: C.warn, kind: 'roseClock', fire: () => snClockFire(m, S) });
}
function snClockFire(m, S) {
  if (msLive(m).dead) return;
  cam.flash = 0.2; cam.flashCol = '#dff6ff'; cam.shake = Math.max(cam.shake, 6); sfx.boom(1.1);
  for (let x = 80; x < S; x += 150) fxBurst(x, DEPTH * (0.2 + 0.6 * ((x / 150) % 2)), 30, 150, '#dff6ff');
  for (const t of msMine(m)) {
    if (t.team !== 'p' || t.summon || t.dead || t.remove || t.invul > 0) continue;
    if (t.x >= S) { fxText('躲在王座后面', t.x, t.y, t.z + 60, { col: '#e8f4ff', size: 12 }); MS_STATS.mech.roseClockSafe = (MS_STATS.mech.roseClockSafe || 0) + 1; msLog('solve', m, { id: 'roseClock' }); continue; }
    msTrueHit(m, t, 0.22 * msPunishK()); addStatus(t, 'freeze', 1.5, { src: m, force: true }); msLog('fail', m, { id: 'roseClock' });
  }
}
// 左墙上的壁钟：钟面的指针按倒数走，敲响时摆锤晃、指针飞转
let snClockFxNow = null;
// o_iceclock 图上的位置（占图高的比例）：钟面圆心 (cx 占图宽, cy)、半径 r；摆锤格子上沿 wy、高 wh、半宽 ww
const SN_CLOCK = { h: 230, cx: 0.503, cy: 0.291, r: 0.141, wy: 0.5, wh: 0.355, ww: 0.058 };
function snClockDraw(c, X, base, a, sw, warn) {   // X = 钟面圆心，base = 底座落地的高度
  const im = IMG['world/o_iceclock']; if (!im) { loadArtKeys(['world/o_iceclock']); return; }
  const K = SN_CLOCK, h = K.h, w = h * im.width / im.height, x0 = X - K.cx * w, y0 = base - h, Y = y0 + K.cy * h, r = K.r * h, f = warn && Math.floor(game.t * 6) % 2;
  drawSpr(c, 'softglow', X, Y, r * (warn ? 6.5 + f : 4.5), 0, { col: '#8ad0ff', alpha: warn ? 0.8 : 0.35 }); c.drawImage(im, x0, y0, w, h);
  c.save(); c.beginPath(); c.rect(X - K.ww * h, y0 + K.wy * h, K.ww * h * 2, K.wh * h); c.clip(); drawSpr(c, 'clockpend', X, y0 + K.wy * h - 4, 0, K.wh * h * 0.94, { add: false, ay: 0, rot: -sw * 0.24 }); c.restore();
  if (f) drawSpr(c, im, x0 + w / 2, y0 + h / 2, w, h, { alpha: 0.45 });
  drawSpr(c, 'clockhand', X, Y, 0, r * 0.62, { add: false, ay: 0.92, rot: (a + Math.PI / 2) / 12 }); drawSpr(c, 'clockhand', X, Y, 0, r * 0.92, { add: false, ay: 0.92, rot: a + Math.PI / 2 });
}
function snClockProp(m) {
  if (snClockFxNow) snClockFxNow.t = snClockFxNow.dur;
  const fx = snClockFxNow = addFx({ x: 80, y: 1, z: 0, dur: 1e9, draw(c) {
    const E = msLive(m); if (E.dead || snClockFxNow !== fx) { this.t = this.dur; return; }
    const C = E.clock || m.clock; if (!C) return;
    const X = sx(80), base = sy(1, 0) + 4, warn = C.warn > 0, a = warn ? game.t * 9 : -Math.PI / 2 + (1 - Math.min(1, C.next / 20)) * TAU, sw = Math.sin(game.t * (warn ? 9 : 3)) * (warn ? 0.5 : 0.25);
    snClockDraw(c, X, base, a, sw, warn);
    if (warn) uiTextWorld(c, C.warn.toFixed(1), X, base - SN_CLOCK.h - 8, '#bfe6ff');
  } });
}
