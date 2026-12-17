// 领主战看得清：敌方预警在亮地面上的对比度、领主血条常驻 + 阶段刻度 + 小怪细条、同一句话不叠两遍、领主房都有画好的背景、领主亮相（停手 / 跳过 / 再刷只出名牌）、精灵没有残留白底
//   node test/bossview.mjs          要先 node build.mjs；截图在 test/shots/bossview/
import { launch, URL_BASE } from './lib.mjs';
import { execFileSync } from 'child_process';
import fs from 'fs';
const dir = 'test/shots/bossview'; fs.mkdirSync(dir, { recursive: true });
let fail = 0; const check = (ok, name, x) => { console.log((ok ? '✔ ' : '✘ ') + name + (ok || x === undefined ? '' : '  ' + JSON.stringify(x).slice(0, 600))); if (!ok) fail++; };
const { browser, page, logs } = await launch({ width: 1280, height: 720 });
await page.goto(`${URL_BASE}?test&cls=sword&lv=40&mute`);
await page.waitForFunction(() => window.__READY && game.player, null, { timeout: 40000 });

// ---- 1. 预警对比度：在最亮 / 最花的几张地面上，画预警前后逐像素比（世界画布 wctx），量边线和里面两处 ----
const tele = await page.evaluate(async () => {
  const L = ['snRidge', 'snPalace', 'skyPalace', 'trArden', 'westcoast', 'deLava', 'raidAnVolcano', 'tgHoly', 'forest', 'deCave'].filter(t => ASSET_SRC[`bg/${t}_far`]); await loadBundles(L.map(t => 'bg:' + t));
  const kinds = { 圆: { r: 80, col: '#ffe070' }, 冰圆: { r: 80, col: '#bfefff', kind: 'frost' }, 陨石: { r: 80, col: '#ff5a2a', kind: 'hex' }, 环: { r: 90, r0: 45, col: '#e8f4ff' }, 直线: { kind: 'line', len: 300, face: 1, hw: 20, col: '#ffffff' } };
  const R = [], keep = game.room, S = WS; game.paused = true; cam.shake = cam.shx = cam.shy = 0;
  for (const t of L) {
    game.room = { x0: 0, x1: 1400, theme: t, seed: 3, doors: {} }; buildRoomArt(game.room); cam.x = 200;
    for (const [nm, o] of Object.entries(kinds)) for (const k of [0.3, 0.8]) {
      const line = o.kind === 'line', g = { t: k, dur: 1, x: line ? 500 : 650, y: 60, ...o }, X = sx(g.x), Y = sy(g.y, 0), shot = () => { wctx.setTransform(S, 0, 0, S, 0, 0); drawRoomBack(wctx, game.room); }, get = () => wctx.getImageData(0, 0, WW * S, WH * S);
      groundFx.length = 0; shot(); const a = get(); groundFx.push(g); drawGroundFx(wctx); const b = get(); groundFx.length = 0;
      const dif = (x, y) => { const i = (Math.round(y * S) * a.width + Math.round(x * S)) * 4; return Math.hypot(a.data[i] - b.data[i], a.data[i + 1] - b.data[i + 1], a.data[i + 2] - b.data[i + 2]); };
      let rim = [], ins = [];
      if (line) { for (let i = 10; i < 290; i += 4) { rim.push(Math.max(dif(X + i, Y - 20), dif(X + i, Y - 22)), Math.max(dif(X + i, Y + 20), dif(X + i, Y + 22))); ins.push(dif(X + i, Y - 8), dif(X + i, Y + 8)); } }
      else for (let i = 0; i < 72; i++) { const c = Math.cos(i / 72 * TAU), s = Math.sin(i / 72 * TAU) * GR; rim.push(Math.max(dif(X + c * o.r, Y + s * o.r), dif(X + c * (o.r + 2), Y + s * (o.r + 2)))); for (const f of [0.6, 0.75, 0.9]) ins.push(dif(X + c * o.r * f, Y + s * o.r * f)); }
      const pct = (A, v) => A.filter(d => d > v).length / A.length; R.push({ t, nm, k, rim: +pct(rim, 60).toFixed(2), ins: +pct(ins, 24).toFixed(2) });
    }
  }
  game.room = keep; game.paused = false; return R;
});
const worstR = tele.reduce((a, b) => (a.rim <= b.rim ? a : b)), worstI = tele.reduce((a, b) => (a.ins <= b.ins ? a : b));
check(tele.every(r => r.rim >= 0.95), `预警的边：${new Set(tele.map(r => r.t)).size} 种地面 × 5 种预警都看得清（最差 ${worstR.t}·${worstR.nm} ${Math.round(worstR.rim * 100)}%）`, tele.filter(r => r.rim < 0.95));
check(tele.every(r => r.ins >= 0.7), `预警的里面：和地面分得开（最差 ${worstI.t}·${worstI.nm} ${Math.round(worstI.ins * 100)}%）`, tele.filter(r => r.ins < 0.7));

// ---- 2. 领主房：写了 bossTheme 的都有画好的背景；摆设的图都在 ----
const bg = await page.evaluate(() => Object.values(DUNGEONS).flatMap(D => [...(D.bossTheme && !ASSET_SRC[`bg/${D.bossTheme}_far`] ? [D.id + ':' + D.bossTheme] : []), ...(D.bossProps || []).filter(P => !MON[P.kind] && !ASSET_SRC[P.art]).map(P => D.id + ':' + P.art)]));
check(!bg.length, '每个领主房都有画好的背景和摆设', bg);

// ---- 3. 血条 ----
const bar = await page.evaluate(async () => {
  await loadBundles(monBundles(['goblin', 'rose']));
  const D0 = DUNGEONS.ice_palace; await loadBundles(['bg:' + D0.theme, ...monBundles([D0.boss.kind, ...D0.mobs.map(m => m[0])])]);
  save.data.fatigue = 999; bot.on = false; const d = new Dungeon(D0, 0); d.start(); d.enter(d.layout.boss, 'left'); const b = d.boss, m = ents.find(e => e.team === 'e' && e !== b) || spawnMonster('goblin', 500, 60, { lvl: 40 }), R = {};
  game.lastTarget = m; game.lastTargetT = game.t; let q = ui.barOf(); R.hitMob = q.main === b && q.sub === m; game.lastTargetT = game.t - 30; q = ui.barOf(); R.idle = q.main === b && !q.sub;
  const txt = []; const u0 = uiText; uiText = (...a) => { txt.push(a[0] + ''); return u0(...a); }; try { b.hp = b.hpMax * 0.99; ui.drawTarget(uctx); } finally { uiText = u0; } R.txt = txt; R.n = (b.def_.msPhases || []).length;
  // 同一句话：进阶段时横幅有、头顶没有
  const say = (b.def_.msPhases || []).slice(1).map(p => p.enter && p.enter.say).find(Boolean), f0 = fxText; let over = 0; fxText = (...a) => { if (a[0] === say) over++; return f0(...a); }; toastList.length = 0;
  try { msEnterPhase(b, (b.def_.msPhases || []).findIndex(p => p.enter && p.enter.say === say)); } finally { fxText = f0; } R.say = say; R.over = over; R.toast = toastList.filter(t => t.msg === say).length; return R;
});
check(bar.hitMob, '打小怪时领主血条还在，小怪的是旁边一条细的'); check(bar.idle, '半分钟没打到领主，血条也不消失');
check(bar.n > 1 && bar.txt.some(t => t === `阶段 1/${bar.n}`), `血条写着第几阶段（${bar.n} 个阶段）`, bar.txt);
check(!bar.say || bar.over === 0 && bar.toast === 1, `「${bar.say}」只出现一次（横幅 ${bar.toast}、头顶 ${bar.over}）`);
await page.waitForTimeout(300); await page.screenshot({ path: `${dir}/bar.jpg`, type: 'jpeg', quality: 80 });

// ---- 4. 亮相 ----
const intro = await page.evaluate(async () => {
  setPref('bossIn', true); bossIntro.seen.clear(); const D0 = DUNGEONS.king_ruins, nap = ms => new Promise(r => setTimeout(r, ms)); await loadBundles(['bg:' + D0.theme, 'bg:' + D0.bossTheme, ...monBundles([D0.boss.kind, ...D0.mobs.map(m => m[0])])]);
  const go = () => { const d = new Dungeon(D0, 0); d.start(); d.enter(d.layout.boss, 'left'); return d; }, R = {};
  let d = go(), b = d.boss; const p = game.player, x0 = b.x, t0 = d.t; R.full = bossIntro.full && bossIntro.frozen(); R.theme = game.room.theme; await nap(700); R.scr = Math.round(sx(b.x)); R.still = Math.abs(b.x - x0) < 4 && p.hp === p.hpMax; R.timer = d.t - t0;
  window.__BI = d; await nap(0); return R;
});
await page.screenshot({ path: `${dir}/intro.jpg`, type: 'jpeg', quality: 80 });
Object.assign(intro, await page.evaluate(async () => {
  const nap = ms => new Promise(r => setTimeout(r, ms)), p = game.player, R = {}; for (let i = 0; i < 60 && bossIntro.frozen(); i++) await nap(50); R.back = !bossIntro.frozen(); await nap(500); R.cam = Math.abs(cam.x - clamp(p.x + p.face * 70 - WW / 2, 0, game.room.x1 - WW)) < 60;
  const go = () => { const d = new Dungeon(DUNGEONS.king_ruins, 0); d.start(); d.enter(d.layout.boss, 'left'); return d; };
  go(); R.again = !bossIntro.full && !bossIntro.frozen() && bossIntro.b === game.dungeon.boss; await nap(700);
  bossIntro.seen.clear(); go(); await nap(400); input.virt.attack = 2; await nap(60); delete input.virt.attack; await nap(450); R.skip = !bossIntro.frozen();
  bossIntro.seen.clear(); bot.on = true; go(); R.bot = !bossIntro.frozen(); bot.on = false; setPref('bossIn', false); bossIntro.seen.clear(); go(); R.off = !bossIntro.frozen() && !!bossIntro.b; return R;
}));
check(intro.theme === 'deKingBoss', `王的遗迹领主房用上了自己的背景（${intro.theme}）`);
check(intro.full && intro.scr > 60 && intro.scr < 900, `第一次进领主房：镜头先给领主（在屏幕 ${intro.scr} / 960）`, intro); check(intro.still && intro.timer < 0.05, '亮相时双方不动手，也不算通关时间', intro);
check(intro.back && intro.cam, '亮相完镜头回到玩家身上', intro); check(intro.skip, '按攻击键跳过', intro); check(intro.again && intro.bot && intro.off, '再刷 / 机器人 / 设置里关掉：只出名牌，不停手', intro);

// ---- 5. 容易出岔子的情况 ----
const edge = await page.evaluate(async () => {
  const nap = ms => new Promise(r => setTimeout(r, ms)), R = {}, p = game.player, D0 = DUNGEONS.king_ruins, go = () => { const d = new Dungeon(D0, 0); d.start(); d.enter(d.layout.boss, 'left'); return d; };
  // 亮相到一半放弃回城：镜头不能停在领主那边
  setPref('bossIn', true); bossIntro.seen.clear(); let d = go(); await nap(300); const was = bossIntro.frozen(); game.dungeon = null; R.leave = was && !bossIntro.frozen() && !bossIntro.on(); game.dungeon = d;
  // 点一下跳过
  bossIntro.seen.clear(); d = go(); await nap(500); document.dispatchEvent(new Event('pointerdown')); await nap(450); R.tap = !bossIntro.frozen(); setPref('bossIn', false);
  // 双环跳砸：自己带画法又带半径的，底圈也要画
  const S = WS, get = () => wctx.getImageData(0, 0, WW * S, WH * S).data, g = { t: 0.5, dur: 1, x: cam.x + 400, y: 60, r: 90, col: '#ffb060', draw() {} }; groundFx.length = 0; wctx.setTransform(S, 0, 0, S, 0, 0); drawRoomBack(wctx, game.room); const a = get(); groundFx.push(g); drawGroundFx(wctx); const b2 = get(); groundFx.length = 0; let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b2[i]) + Math.abs(a[i + 1] - b2[i + 1]) > 30) n++; R.ring = n;
  // 本体先倒、另一个领主还在：血条换过去
  const b = d.boss, o = spawnMonster('rose', b.x + 60, b.y, { lvl: 40 }); o.boss = true; game.lastTarget = null; const dead = b.dead; b.dead = true; b.deadT = 5; R.other = ui.barOf().main === o; b.dead = dead; b.deadT = 0;
  // 车轮战：主血条给正在打的那个，领主退到后面
  o.boss = false; const M = b.msMechs, U = b.msMul; b.msMechs = [{ id: 'gauntlet', cur: [o] }]; b.msMul = { gauntlet: 0 }; const q = ui.barOf(); R.gaunt = q.main === o && q.host === b; b.msMechs = M; b.msMul = U; o.remove = true;
  // 回了血阶段不倒退
  const P = b.def_.msPhases, ph = b.msPhase, hp = b.hp; b.def_.msPhases = [{}, { at: 0.6 }, { at: 0.3 }]; b.msPhase = 1; b.hp = b.hpMax; const txt = [], u0 = uiText; uiText = (...A) => { txt.push(A[0] + ''); return u0(...A); }; try { ui.drawTarget(uctx); } finally { uiText = u0; } R.phase = txt.find(t => t.startsWith('阶段')); b.def_.msPhases = P; b.msPhase = ph; b.hp = hp;
  // 要马上躲的提示不排队
  toastList.length = 0; toastMsg('甲'); toastMsg('乙'); toastList[0].t = 0.6; toastMsg('快躲', '#fff', 'now'); R.now = toastList[0].msg; toastList.length = 0; toastMsg('甲'); toastMsg('快躲', '#fff', 'now'); R.keep = toastList.map(t => t.msg).join(); toastList.length = 0; return R;
});
check(edge.leave, '亮相到一半放弃回城：镜头不会停在领主那边'); check(edge.tap, '点一下也能跳过'); check(edge.ring > 400, '自己带画法的双环预警，底圈也画出来了', edge.ring);
check(edge.other, '本体先倒：血条换成还活着的那个领主'); check(edge.gaunt, '车轮战：主血条是正在打的那个'); check(edge.phase === '阶段 2/3', `回了血阶段不倒退（${edge.phase}）`); check(edge.now === '快躲' && edge.keep === '快躲,甲', '要马上躲的提示立刻出现，不排队', edge);

// ---- 6. 精灵残留白底（要 python3 + numpy + Pillow，没有就跳过） ----
let py = true; try { execFileSync('python3', ['-c', 'import numpy, PIL'], { stdio: 'ignore' }); } catch { py = false; console.log('· 没有 numpy / Pillow，跳过精灵白底检查'); }
if (py) { let out = '', ok = true; try { out = execFileSync('python3', ['art/tools/spr_clean.py', '--check'], { maxBuffer: 1 << 24 }).toString(); } catch (e) { ok = false; out = String(e.stdout || e); } check(ok, '怪物精灵没有残留的白底方块', out); }

const errs = logs.filter(l => l.type !== 'warning' && !/素材加载失败/.test(l.text)), fe = await page.evaluate(() => frameErrs.map(e => `${e.where} ×${e.n}：${e.msg}`));
check(!errs.length && !fe.length, `页面报错 ${errs.length} 条、逐帧报错 ${fe.length} 条`, [errs.slice(0, 3), fe]);
await browser.close(); console.log(fail ? `bossview: ${fail} 项失败` : 'bossview: 全部通过'); process.exit(fail ? 1 : 0);
