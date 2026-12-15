// 好友决斗的“跟手 / 打击感”测量（docs/NETWORK.md「决斗的打击反馈」）：非主机一方（对方）打中 / 挨打时的反馈是否齐全、快照节奏、对手移动是否平滑、本地先出的招被收回几次。
// 用法：node test/mp_duel_feel.mjs [延迟:抖动,...=0:0,60:20,120:40]   ASSERT=1：按目标值断言（不设 = 只测量）   CLS=0,0：主机 / 对方各建第几个职业（默认鬼剑士 / 枪手；近战对近战用 0,0）   OUT=文件：写出 JSON
import { startServer, launchPlayers, ok, result, sleep, until, uiRegister, uiCreateChar, dumpErrors } from './net_lib.mjs';
const NETS = (process.argv[2] || '0:0,60:20,120:40').split(',').map(s => s.split(':').map(Number)), ASSERT = !!process.env.ASSERT, CLS = (process.env.CLS || '0,1').split(',').map(Number);
const srv = await startServer();
const { players, close } = await launchPlayers(2);
const [A, B] = players.map(p => p.page);
const out = {}, r1 = v => Math.round(v * 10) / 10;
// 两边都装计数器：伤害数字 / 命中火花 / 命中音效 / 顿帧，按“谁挨打”分开
const install = side => {
  const W = window.__feel = { num: [0, 0], fx: [0, 0], snd: 0, stop: [0, 0], hits: [], retract: 0, adopt: 0, snaps: [], xs: [], rec: false };
  const me = () => side === 'host' ? [duel.a, duel.b] : [game.duel.a, game.duel.b];
  const n0 = addNumber; addNumber = function (v, x, y, z, o) { const [a, b] = me(), t = Math.abs(x - a.x) <= Math.abs(x - b.x) ? 0 : 1; W.num[t]++; return n0.apply(this, arguments); };
  const f0 = fxHit; fxHit = function (x) { const [a, b] = me(), t = Math.abs(x - a.x) <= Math.abs(x - b.x) ? 0 : 1; W.fx[t]++; return f0.apply(this, arguments); };
  const s0 = sfx.hit; sfx.hit = function () { W.snd++; return s0.apply(this, arguments); };
  const u0 = window.renderWorld; window.renderWorld = () => { u0(); const [a, b] = me(); if (a.hitstop > 0) W.stop[0]++; if (b.hitstop > 0) W.stop[1]++; if (W.rec) W.xs.push([performance.timeOrigin + performance.now(), a.x, b.x]); };
  if (side === 'host') { const h0 = applyHit; applyHit = function (a, t) { const r = h0.apply(this, arguments); if (r && (t === duel.a || t === duel.b)) W.hits.push(t === duel.a ? 0 : 1); return r; }; }
  else {
    const rc = netDuel.reconcile; netDuel.reconcile = function (P, iq) { const a = P.act; rc.call(this, P, iq); if (a && !P.act) W.retract++; };
    const oa = netDuel.onAct; netDuel.onAct = function (d) { const P = this.view && this.view.b, loc = d.w === 1 && P && P.self.mode === 'local', a = P && P.act; oa.call(this, d); if (loc && P.act !== a) W.adopt++; };
    const os = netDuel.onSnap; netDuel.onSnap = function (d) { W.snaps.push([d.ck, performance.now()]); os.call(this, d); };
  }
};
const reset = P => P.evaluate(() => { const W = window.__feel; Object.assign(W, { num: [0, 0], fx: [0, 0], snd: 0, stop: [0, 0], hits: [], retract: 0, adopt: 0, snaps: [], xs: [] }); });
const read = P => P.evaluate(() => JSON.parse(JSON.stringify(window.__feel)));
const stat = a => { const m = a.reduce((x, y) => x + y, 0) / Math.max(1, a.length), s = [...a].sort((x, y) => x - y); return { avg: r1(m), sd: r1(Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / Math.max(1, a.length))), p95: r1(s[Math.floor(s.length * 0.95)] || 0) }; };
// 主机上把两人放到指定距离、回满血、清保护条
const place = (gap, who) => A.evaluate(([gap, who]) => { const [p, q] = [duel.a, duel.b]; for (const e of [p, q]) { if (e.act) e.interrupt(); Object.assign(e, { hp: e.hpMax, mp: e.mpMax, vx: 0, vy: 0, vz: 0, z: 0, y: DEPTH / 2, invul: 0, status: {}, pvpLockT: 0, pvpDownT: 0 }); e.setState('idle'); resetCmb(e); for (const k in e.cool) e.cool[k] = 0; } const c = 560; p.x = c - gap / 2; q.x = c + gap / 2; p.face = 1; q.face = -1; duel.timer = 9999; }, [gap, who]);
try {
  for (const [i, P] of [A, B].entries()) { ok(await uiRegister(P, srv.url, ['alice', 'bob'][i]), ['alice', 'bob'][i] + ' 注册'); ok(await uiCreateChar(P, CLS[i]), '建角色进城'); }
  for (const P of [A, B]) await P.evaluate(() => worldTravel('elvenguard'));
  await until(A, () => netTown.peers.size === 1, null, 10000);
  await A.evaluate(() => { const p = [...netTown.peers.values()][0]; netPlayerMenu({ id: p.id, name: p.acct, char: p.char }); });
  await A.click('.pmenu button:has-text("发起决斗")');
  await until(B, () => menus.isOpen('nd_duelask'), null, 5000);
  await B.click('.netask button:has-text("接受决斗")');
  ok(await until(B, () => netDuel.state === 'fight' && game.duel && game.duel.a, null, 20000), '进入决斗场');
  await until(A, () => duel.state === 'fight' && !(duel.guardT > 0), null, 15000); await until(B, () => !(game.duel.guardT > 0), null, 10000);
  await A.evaluate(install, 'host'); await B.evaluate(install, 'guest');
  await A.evaluate(() => { duel.timer = 9999; });
  const cfg = srv.app.ctx.cfg;
  for (const [lag, jit] of NETS) {
    cfg.lagMs = lag; cfg.jitterMs = jit; const R = out[lag + ':' + jit] = {}; await sleep(800);
    // ① 对方（非主机）连续普攻打主机：两边反馈计数对比
    await reset(A); await reset(B); let g0 = { n: 0 };
    for (let k = 0; k < 4; k++) { await place(60); await sleep(350 + lag * 2); for (let i = 0; i < 8; i++) { await B.keyboard.press('KeyX'); await sleep(130); } await sleep(500 + lag * 2); }
    const h1 = await read(A), g1 = await read(B);
    R.atk = { hostHits: h1.hits.filter(t => t === 0).length, guestNum: g1.num[0], guestFx: g1.fx[0], guestSnd: g1.snd, hostStop: h1.stop, guestStop: g1.stop, retract: g1.retract, adopt: g1.adopt };
    // ② 主机连续普攻打对方：对方看到自己挨打的反馈
    await reset(A); await reset(B);
    for (let k = 0; k < 4; k++) { await place(60); await sleep(350 + lag * 2); for (let i = 0; i < 8; i++) { await A.keyboard.press('KeyX'); await sleep(130); } await sleep(500 + lag * 2); }
    const h2 = await read(A), g2 = await read(B);
    R.hurt = { hostHits: h2.hits.filter(t => t === 1).length, guestNum: g2.num[1], guestFx: g2.fx[1], guestSnd: g2.snd, guestStop: g2.stop };
    // ③ 主机来回走：对方屏幕上的对手平滑度、落后多少；快照节奏
    await place(400); await sleep(600 + lag * 2); await reset(A); await reset(B);
    await A.evaluate(() => { window.__feel.rec = true; }); await B.evaluate(() => { window.__feel.rec = true; });
    for (let k = 0; k < 3; k++) { await A.keyboard.down('ArrowLeft'); await sleep(700); await A.keyboard.up('ArrowLeft'); await A.keyboard.down('ArrowRight'); await sleep(700); await A.keyboard.up('ArrowRight'); }
    await sleep(300 + lag); await A.evaluate(() => { window.__feel.rec = false; }); await B.evaluate(() => { window.__feel.rec = false; });
    const h3 = await read(A), g3 = await read(B);
    const ck = g3.snaps.map(s => s[0]), gaps = ck.slice(1).map((v, i) => v - ck[i]);
    const at = (S, t) => { let lo = 0, hi = S.length - 1; if (t <= S[0][0]) return S[0][1]; if (t >= S[hi][0]) return S[hi][1]; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (S[m][0] <= t) lo = m; else hi = m; } const u = (t - S[lo][0]) / Math.max(1e-6, S[hi][0] - S[lo][0]); return S[lo][1] + (S[hi][1] - S[lo][1]) * u; };
    let best = [1e9, 0]; for (let d = 0; d <= 500; d += 4) { let e = 0, n = 0; for (const s of g3.xs) { const t = s[0] - d; if (t < h3.xs[0][0] || t > h3.xs[h3.xs.length - 1][0]) continue; e += (at(h3.xs, t) - s[1]) ** 2; n++; } e = Math.sqrt(e / Math.max(1, n)); if (n > 50 && e < best[0]) best = [e, d]; }
    const vel = S => S.slice(1).map((s, i) => (s[1] - S[i][1]) / Math.max(1, s[0] - S[i][0]) * 1000), jerk = v => stat(v.slice(1).map((x, i) => Math.abs(x - v[i])).filter(x => x > 0)).avg;
    R.move = { snapMs: stat(gaps), lagMs: best[1], err: r1(best[0]), jerkHost: jerk(vel(h3.xs)), jerkGuest: jerk(vel(g3.xs)) };
    console.log('网络 ' + lag + '±' + jit + 'ms'); for (const k in R) console.log('  ' + k + ' ' + JSON.stringify(R[k]));
    if (ASSERT) {
      const A1 = R.atk, H1 = R.hurt;
      ok(gaps.length > 20 && best[0] < 1e9, lag + 'ms：采到足够的位置样本（' + gaps.length + '）');
      ok(A1.hostHits > 5 && A1.guestNum >= A1.hostHits * 0.9, lag + 'ms：对方打中主机时看得到伤害数字（' + A1.guestNum + ' / ' + A1.hostHits + '）');
      ok(A1.guestFx >= A1.hostHits * 0.9 && A1.guestFx <= A1.hostHits * 1.25, lag + 'ms：打中有火花、不重复（' + A1.guestFx + ' / ' + A1.hostHits + '）');
      ok(A1.guestStop[0] > 0 && (CLS[1] === 1 || A1.guestStop[1] > 0), lag + 'ms：打中有顿帧（枪手只有对手顿）', A1.guestStop);
      ok(H1.hostHits > 5 && H1.guestNum >= H1.hostHits * 0.9 && H1.guestFx >= H1.hostHits * 0.9, lag + 'ms：对方挨打时有数字和火花（' + H1.guestNum + ' / ' + H1.guestFx + ' / ' + H1.hostHits + '）');
      ok(A1.retract <= 1, lag + 'ms：本地先出的招几乎不被收回（' + A1.retract + ' 次）');
      ok(R.move.snapMs.avg <= 36 && R.move.snapMs.p95 <= 40, lag + 'ms：快照节奏均匀（平均 ' + R.move.snapMs.avg + ' / 95% ' + R.move.snapMs.p95 + 'ms）');
    }
  }
  const errs = dumpErrors(players); ok(!errs.length, '页面没有报错', errs.slice(0, 5));
} catch (e) { ok(false, '异常：' + (e.stack || e)); }
if (process.env.OUT) (await import('node:fs')).writeFileSync(process.env.OUT, JSON.stringify(out, null, 1));
await close(); await srv.stop();
const r = result(); console.log('\n' + (r.total - r.fails) + '/' + r.total + ' 通过'); process.exit(r.fails ? 1 : 0);
