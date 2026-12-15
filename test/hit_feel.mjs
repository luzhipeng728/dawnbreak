// 打击感的单测（docs/HIT_FEEL.md）：砍中当帧就是受击姿势、重击额外停顿双方一样长且不连加、霸体不摆姿势、伤害数字不叠、镜头会回正、K.O. 定格、打击特效再多也不挤掉挂在场景里的机制
// 用法：node test/hit_feel.mjs
import { launch, URL_BASE } from './lib.mjs';
const { browser, page, logs } = await launch({ width: 640, height: 360 });
await page.goto(`${URL_BASE}?duel=sword&vs=gun&auto&ai=3&mute&fighter=1&priest=1`);
await page.waitForFunction(() => window.__READY && game.duel, null, { timeout: 120000 });
const R = await page.evaluate(async () => {
  await loadBundles(['sword', 'gun', 'mage', 'fighter', 'priest'].map(c => 'spr:' + c)); game.paused = true; window.toastMsg = () => {}; Math.random = () => 0.999;
  const out = { pose: {} }; let A, B;
  const run = n => { for (let i = 0; i < n; i++) step(1 / 60); };
  const start = (a, b) => {
    duel.start({ a, ja: null, b, jb: null, lv: DUEL_CFG.lv, ai: 3, auto: true, theme: 'ruinsDark' }); A = duel.a; B = duel.b; A.brain = B.brain = null; A.pad = new Pad(); B.pad = new Pad();
    A.control = B.control = e => e.pad.frame(game.t); for (let i = 0; i < 200 && duel.state !== 'fight'; i++) step(1 / 60); duel.guardT = 0; duel.timer = 9999;
  };
  const place = (z = 0) => { run(40); for (const e of [A, B]) { Object.assign(e, { hp: e.hpMax, z: 0, vz: 0, vx: 0, invul: 0, hitstop: 0, superArmor: 0, stun: 0, _hvT: -9, _bd: null }); e.act = null; resetCmb(e); e.setState('idle'); e.animate(1 / 60); } A.x = 500; B.x = 550; A.face = 1; B.face = -1; A.y = B.y = DEPTH / 2; if (z) { B.setState('air'); B.z = z; B.vz = 60; B.animate(1 / 60); } };
  const hit = (over = {}, opt) => { A.act = { name: 't', hits: [], dur: 1 }; applyHit(A, B, { dmg: 0.001, stun: 0.28, knock: 60, sure: true, hs: 0.06, ...over }, opt); A.act = null; };
  // 1. 砍中当帧的姿势 = 受击，不是站着
  for (const v of ['sword', 'gun', 'mage', 'fighter', 'priest']) { start('sword', v); place(); const was = B.clipName, key = () => JSON.stringify(B.pose); const p0 = key(); hit(); const g = [B.clipName, key() !== p0, B.hitstop > 0]; place(); hit({ heavy: true }); const h = B.clipName; place(90); hit(); const a1 = B.clipName; B.hitstop = 0; hit(); out.pose[v] = { was, g, h, air: [a1, B.clipName] }; }
  // 2. 霸体：不摆受击姿势，但身体会晃一下
  start('sword', 'sword'); place(); B.superArmor = 9; hit(); out.sa = { st: B.st, clip: B.clipName, lean: !!(B._bd && B._bd.l) };
  // 3. 停顿：普通 0.06 / 0.07；重击双方各多 0.03；0.4 秒内第二下重击不再加；多段和飞行道具不加
  const hs = () => [+A.hitstop.toFixed(3), +B.hitstop.toFixed(3)];
  place(); hit(); out.stop = { n: hs() }; place(); hit({ heavy: true }); out.stop.h = hs(); A.hitstop = B.hitstop = 0; hit({ heavy: true }); out.stop.h2 = hs(); place(); hit({ heavy: true, max: 3 }); out.stop.multi = hs(); place(); hit({ heavy: true }, { proj: true, srcProj: {} }); out.stop.proj = hs();
  // 4. 伤害数字：连打 5 下，彼此不重叠
  place(); numList.length = 0; for (let i = 0; i < 5; i++) { B.hitstop = A.hitstop = 0; hit({ dmg: 1 }); run(5); } out.num = numList.map(n => Math.round(n.z + n.top + easeOut(Math.min(1, n.t / 0.5)) * 18));
  // 5. 镜头：重击会顶、会推近，1 秒内回正
  place(); hit({ heavy: true, launch: 300 }); out.cam = { kx: !!cam.kx, zoom: cam.zoom > 1 }; run(60); out.cam.back = [cam.kx || 0, cam.kz || 0, cam.zoom]; out.body = B._bd;
  // 6. K.O.：推近 + 闪一下，3 秒内回正
  place(); B.hp = 1; hit({ dmg: 50 }); run(2); out.ko = { dead: B.hp <= 0, zoom: +(cam.zoom || 1).toFixed(2) }; run(180); out.ko.back = cam.zoom;
  // 7. 特效再多也不挤掉挂在场景里的（房间机制脚本就是一个 dur 很长的特效）
  start('sword', 'sword'); const keep = addFx({ x: 0, y: 0, z: 0, dur: 1e9, n: 0, update() { this.n++; }, draw() {} }), keep2 = addFx({ x: 0, y: 0, z: 0, dur: 999, draw() {} }); let mx = 0, lite = 0;
  for (let f = 0; f < 120; f++) { for (let i = 0; i < 12; i++) { fxHit(300 + i * 20, 80, 40, {}); feelBlood(300, 80, 40, 1, 6); addFx({ x: 0, y: 0, z: 0, dur: 2, draw() {} }); } step(1 / 60); mx = Math.max(mx, fxList.length); lite = Math.max(lite, fxList.filter(x => x.lite).length); }
  out.fx = { keep: fxList.includes(keep), keep2: fxList.includes(keep2), ran: keep.n, mx, lite, cap: [FX_CAP, FX_LITE_CAP] }; keep.dur = keep2.dur = 0; step(1 / 60);
  return out;
});
await browser.close();
let bad = 0; const ok = (c, m, d) => { console.log(`${c ? '✓' : '✗'} ${m}${c ? '' : '  ' + JSON.stringify(d)}`); if (!c) bad++; };
for (const [v, p] of Object.entries(R.pose)) ok(p.g[0] === 'hit' && p.g[1] && p.g[2] && p.h === 'hit2' && p.air[0] !== p.air[1], `${v}：砍中当帧就是受击姿势（普通 ${p.g[0]}、重击 ${p.h}、空中 ${p.air.join(' / ')} 轮着来）`, p);
ok(R.sa.st === 'idle' && !/^hit/.test(R.sa.clip) && R.sa.lean, '霸体挨打：不摆受击姿势，身体晃一下', R.sa);
const eq = (a, b) => Math.abs(a - b) < 0.0015, S = R.stop;
ok(eq(S.h[0] - S.n[0], 0.03) && eq(S.h[1] - S.n[1], 0.03), '重击双方各多停 0.03 秒', S);
ok(eq(S.h2[0], S.n[0]) && eq(S.multi[0], S.n[0]) && eq(S.proj[1], S.n[1]), '0.4 秒内第二下重击、多段、飞行道具都不再加', S);
ok(R.num.length === 5 && R.num.every((v, i) => !i || R.num[i - 1] - v >= 12), '连打 5 下，伤害数字一层层往上让，不叠在一起', R.num);
ok(R.cam.kx && R.cam.zoom && !R.cam.back[0] && !R.cam.back[1] && R.cam.back[2] === 1 && !R.body, '重击顶一下镜头并推近，1 秒内回正', [R.cam, R.body]);
ok(R.ko.dead && R.ko.zoom > 1.1 && R.ko.back === 1, 'K.O. 推近定格，之后回正', R.ko);
ok(R.fx.keep && R.fx.keep2 && R.fx.ran >= 120 && R.fx.mx <= R.fx.cap[0] + 60 && R.fx.lite <= R.fx.cap[1] + 60, '打击特效堆满时，挂在场景里的机制脚本还在跑', R.fx);
const errs = logs.filter(l => l.type === 'pageerror' || l.type === 'error'); ok(!errs.length, '无报错', errs.slice(0, 3));
console.log(bad ? `\n${bad} 项失败` : '\n全部通过'); process.exit(bad ? 1 : 0);
