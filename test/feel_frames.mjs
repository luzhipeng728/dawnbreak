// 手感帧数据体检：和官方视频逐帧量出来的时序对照（docs/OFFICIAL_FRAMES.md）。量普攻每一段的出手 / 衔接 / 收招、停顿、对手僵直、跳跃、后跳、走跑、挑空高度和滞空、倒地、起身、技能的出手和收招
// 用法：WEB=1 node test/feel_frames.mjs [职业:转职,...|all] [basic,move,air,skill] [check]    默认全部；check = 和 test/data/official_frames.json 比，超出容差退出码 1；OUT=文件 写 JSON
import fs from 'node:fs';
import { launch, URL_BASE } from './lib.mjs';
const [sel = 'all', what = 'basic,move,air,skill'] = process.argv.slice(2), W = new Set(what.split(','));
const REF = fs.existsSync('test/data/official_frames.json') ? JSON.parse(fs.readFileSync('test/data/official_frames.json', 'utf8')) : null;
const { browser, page, logs } = await launch({ width: 640, height: 360 });
await page.goto(URL_BASE + '?duel=sword&vs=gun&auto&ai=3&mute&fighter=1&priest=1');
await page.waitForFunction(() => window.__READY && game.duel, null, { timeout: 240000 });
const rows = await page.evaluate(async ([sel, W, REF]) => {
  await loadBundles([...openClasses().map(c => 'spr:' + c), 'spr:pmsuit']); game.paused = true; window.toastMsg = () => {};
  W = new Set(W);
  const jobs = openClasses().flatMap(c => [c + ':', ...openJobs(c).map(j => c + ':' + j)]).filter(j => sel === 'all' || sel.split(',').some(x => j === x || (j.startsWith(x + ':') && !x.includes(':'))));
  const F = 1 / 60, out = []; let A, B, hits = [], f = 0;
  const ah = applyHit; applyHit = function (a, t, h, o) { const hp = t && t.hp, r = ah.apply(this, arguments); if (r && t === B && hp > t.hp) hits.push({ f, act: A.act && A.act.name, hs: +A.hitstop.toFixed(3), hsB: +B.hitstop.toFixed(3) }); return r; };
  const setup = (J, dist = 55) => {
    const [cls, job] = J.split(':'), wa = REF && REF.basic[J] && REF.basic[J].weapon; duel.start({ a: cls, ja: job || null, b: 'sword', jb: null, ...(wa ? { wa } : {}), lv: DUEL_CFG.lv, ai: 3, auto: true, theme: 'ruinsDark' });
    A = duel.a; B = duel.b; A.brain = B.brain = null; A.pad = new Pad(); B.pad = new Pad(); A.keys = {}; A.taps = [];
    A.control = (e, dt) => { for (const k of A.taps) e.pad.tap(k); A.taps.length = 0; for (const k in A.keys) if (A.keys[k]) e.pad.hold(k); e.pad.frame(game.t); playerControl(e, dt); }; B.control = e => e.pad.frame(game.t);
    for (let i = 0; i < 200 && duel.state !== 'fight'; i++) step(F);
    duel.guardT = 0; duel.timer = 9999; for (let i = 0; i < 30; i++) step(F);
    const buff = REF && REF.basic[J] && REF.basic[J].buff; if (buff) { A.cool = {}; castSkill(A, buff, false); for (let i = 0; i < 90; i++) step(F); A.act = null; A.setState('idle'); B.act = null; B.setState('idle'); resetCmb(B); A.vx = B.vx = B.z = B.vz = 0; }   // 录像里开着的形态（血之狂暴、圣灵之槌、插巨兵）
    A.cool = {}; A.mp = A.mpMax; A.x = 500; B.x = 500 + dist; A.y = B.y = DEPTH / 2; A.face = 1; B.face = -1; hits = []; f = 0;
  };
  const tick = () => { step(F); f++; };
  const s = n => +(n / 60).toFixed(3);
  for (const J of jobs) {
    const R = { job: J, h: 0 };
    if (W.has('basic')) {
      setup(J, 55); R.weapon = wtypeOf(A) || '-'; R.aspd = +(1 + 0).toFixed(2); R.aspd = +A.aspd.toFixed(3); R.h = Math.round(A.h);
      // 打得到：按住 X，对手原地不动、每帧把他摆回原位（只量节奏）
      const st = []; let last = null; A.keys = { attack: 1 };
      for (let i = 0; i < 200 && st.length < 7; i++) { if (A.act && A.act !== last) { last = A.act; if (A.act.basic) st.push({ n: A.act.name, f: f - 1 }); } tick(); if (B.st !== 'idle') { B.act = null; B.st = 'idle'; B.z = 0; B.vz = 0; B.vx = 0; B.invul = 0; B.x = A.x + 55; resetCmb(B); B.hp = B.hpMax; } }
      R.chainHit = st.slice(0, 6).map((q, i) => ({ n: q.n, start: s(q.f - st[0].f), hit: (h => h ? s(h.f - q.f) : null)(hits.find(h => h.f >= q.f && (!st[i + 1] || h.f < st[i + 1].f))), hs: (h => h ? h.hs : null)(hits.find(h => h.f >= q.f && (!st[i + 1] || h.f < st[i + 1].f))), next: st[i + 1] ? s(st[i + 1].f - q.f) : null }));
      const hf = hits.map(h => h.f); R.hitGap = hf.slice(1, 7).map((x, i) => s(x - hf[i]));
      // 打空：连打一轮和只按一下
      setup(J, 600); A.keys = { attack: 1 }; const sw = []; last = null; for (let i = 0; i < 200 && sw.length < 6; i++) { if (A.act && A.act !== last) { last = A.act; if (A.act.basic) sw.push({ n: A.act.name, f }); } tick(); }
      R.chainMiss = sw.slice(0, 5).map((q, i) => ({ n: q.n, next: sw[i + 1] ? s(sw[i + 1].f - q.f) : null }));
      R.whole = {}; for (const k of ['atk1', 'atk2', 'atk3', 'atk4', 'dash']) if (A.acts[k]) { setup(J, 600); A.doAct(A.acts[k]); let n = 0; while (A.st === 'act' && n < 200) { tick(); n++; } R.whole[k] = s(n); }
      // 第一下打中后对手僵直多久（从命中到能动）
      setup(J, 55); A.taps = ['attack']; for (let i = 0; i < 60 && !hits.length; i++) tick(); if (hits.length) { const h0 = f; let n = 0; while ((B.st === 'hit' || B.hitstop > 0) && n < 120) { tick(); n++; } R.stun1 = s(f - h0 + 1); R.st1 = B.st; }
    }
    if (W.has('move')) {
      const M = R.move = {};
      setup(J, 900); A.x = 200; A.keys = { right: 1 }; for (let i = 0; i < 10; i++) tick(); let x0 = A.x; for (let i = 0; i < 30; i++) tick(); M.walk = Math.round((A.x - x0) * 2);
      setup(J, 900); A.x = 200; A.keys = { right: 1 }; A.pad.runDir = 1; for (let i = 0; i < 10; i++) { A.pad.runDir = 1; tick(); } x0 = A.x; for (let i = 0; i < 30; i++) tick(); M.run = Math.round((A.x - x0) * 2); M.runSt = A.st;
      setup(J, 900); A.taps = ['jump']; let n = 0, top = 0, t0 = -1; for (let i = 0; i < 120; i++) { tick(); if (A.z > 0 && t0 < 0) t0 = f; if (A.z > top) { top = A.z; M.jumpApexT = s(f - t0); } if (t0 >= 0 && A.z <= 0 && f > t0 + 2) break; } M.jumpT = s(f - t0); M.jumpH = Math.round(top);
      setup(J, 900); A.x = 500; A.keys = { down: 1 }; tick(); A.taps = ['jump']; tick(); A.keys = {}; const y0 = A.x; top = 0; n = 0; while ((A.st === 'act' || A.z > 0) && n < 120) { tick(); n++; top = Math.max(top, A.z); } M.backT = s(n + 1); M.backDx = Math.round(A.x - y0); M.backH = Math.round(top);
    }
    if (W.has('air')) {
      const L = { sword: 'upslash', gun: 'g_knee', mage: 'mg_sky', fighter: 'f_highkick', priest: 'p_launcher' }[J.split(':')[0]], R2 = R.air = { by: L };
      setup(J, 50); castSkill(A, L); let hf = -1, top = 0, topF = 0, bn = 0, land = -1; for (let i = 0; i < 400; i++) { tick(); if (hf < 0 && hits.length) hf = f; if (hf > 0) { if (B.z > top) { top = B.z; topF = f; } if (land < 0 && f > hf + 5 && (B.bouncing || B.st === 'down')) { land = f; } if (land > 0 && B.st === 'down' && !R2.down0) R2.down0 = f; if (R2.down0 && B.st === 'getup' && !R2.get0) R2.get0 = f; if (R2.get0 && B.st === 'idle') { R2.idle = f; break; } } }
      Object.assign(R2, { startup: s(hf), apexH: Math.round(top), apexT: s(topF - hf), airT: land > 0 ? s(land - hf) : null, bounce: R2.down0 ? s(R2.down0 - land) : null, lie: R2.get0 ? s(R2.get0 - R2.down0) : null, getup: R2.idle ? s(R2.idle - R2.get0) : null }); delete R2.down0; delete R2.get0; delete R2.idle;
    }
    if (W.has('skill')) {
      R.skill = {}; const k = duelKit(...J.split(':')), ids = Object.keys(k.lv).filter(id => { const S = SKILLS[id]; return k.lv[id] > 0 && S && S.act && !S.passive && !S.buff && !S.awaken && !S.airOnly && !S.whenHit; });
      for (const id of ids) {
        setup(J, 55); A.kit.bar[0] = id; castSkill(A, id, false, 's0'); let h1 = null; for (let i = 0; i < 90 && h1 === null; i++) { tick(); if (hits.length) h1 = f; }
        setup(J, 700); A.kit.bar[0] = id; castSkill(A, id, false, 's0'); let n = 0; while ((A.st === 'act' || A.z > 0) && n < 420) { tick(); n++; } R.skill[id] = [SKILLS[id].name, h1 === null ? null : s(h1), s(n)];
      }
    }
    out.push(R);
  }
  return out;
}, [sel, [...W], REF]);
const f2 = v => v === null || v === undefined ? '—' : (+v).toFixed(2);
for (const R of rows) {
  console.log('\n■ ' + R.job + (R.weapon ? '  武器 ' + R.weapon + '  攻速 ' + R.aspd : ''));
  if (R.chainHit) {
    console.log('  普攻（打中）' + R.chainHit.map(q => q.n + ' 出手' + f2(q.hit) + ' 停顿' + f2(q.hs) + ' 到下一刀' + f2(q.next)).join(' | '));
    console.log('  命中间隔 ' + R.hitGap.map(f2).join(' / ') + '   打空衔接 ' + R.chainMiss.map(q => q.n + ' ' + f2(q.next)).join(' / ') + '   整段 ' + Object.entries(R.whole).map(([k, v]) => k + ' ' + f2(v)).join(' / ') + '   第1下僵直 ' + f2(R.stun1) + (R.st1 !== 'idle' ? '(' + R.st1 + ')' : ''));
  }
  if (R.move) console.log('  走 ' + R.move.walk + ' 跑 ' + R.move.run + '（' + R.move.runSt + '） 跳 ' + f2(R.move.jumpT) + ' 秒 / 高 ' + R.move.jumpH + ' / 到顶 ' + f2(R.move.jumpApexT) + '   后跳 ' + f2(R.move.backT) + ' 秒 / ' + R.move.backDx + ' 像素 / 高 ' + R.move.backH);
  if (R.air) console.log('  挑空 ' + R.air.by + ' 出手 ' + f2(R.air.startup) + ' 最高 ' + R.air.apexH + '（' + f2(R.air.apexT) + ' 秒）落地 ' + f2(R.air.airT) + ' 小弹 ' + f2(R.air.bounce) + ' 躺 ' + f2(R.air.lie) + ' 起身 ' + f2(R.air.getup));
  if (R.skill) console.log('  技能 出手/整段：' + Object.entries(R.skill).map(([k, v]) => v[0] + ' ' + f2(v[1]) + '/' + f2(v[2])).join('，'));
}
if (process.argv[4] === 'check') {
  const bad = [], T = REF.tol; let n = 0; if (!rows.length) bad.push('没有匹配到任何职业'); if (sel === 'all') for (const j in REF.basic) if (!rows.some(R => R.job === j)) bad.push('没量到 ' + j);
  const near = (who, v, want, tol) => { n++; if (!Number.isFinite(v) || Math.abs(v - want) > tol + 1e-6) bad.push(`${who} ${v}（官方 ${want} ±${tol}）`); }, within = (who, v, [a, b]) => { n++; if (!(v >= a && v <= b)) bad.push(`${who} ${v}（官方 ${a}~${b}）`); };
  for (const R of rows) {
    const B = REF.basic[R.job];
    if (B && R.chainHit) { B.hit.forEach((x, i) => near(`${R.job} 普攻${i + 1} 出手`, R.chainHit[i] && R.chainHit[i].hit, x, T.hit)); B.gap.forEach((x, i) => near(`${R.job} 普攻${i + 1}→${i + 2} 命中间隔`, R.hitGap[i], x, T.gap)); (B.stroke || []).forEach((x, i) => near(`${R.job} 第 ${i + 1} 刀到下一刀`, R.chainHit[i + 1] && R.chainHit[i + 1].start - R.chainHit[i].start, x, T.gap)); }
    if (REF.basic[R.job] && !R.chainHit && process.argv[3] === undefined) bad.push(R.job + ' 没量到普攻');
    if (R.move) for (const k in REF.move) if (!(k.startsWith('jump') && R.job === 'mage:battlemage')) within(`${R.job} ${k}`, R.move[k], REF.move[k]);
    if (R.air && R.job !== 'priest:monk') { for (const k in REF.air) within(`${R.job} 倒地 ${k}`, R.air[k], REF.air[k]); if (REF.apex[R.air.by]) within(`${R.job} ${R.air.by} 最高点`, R.air.apexH, REF.apex[R.air.by]); }
    if (R.skill) for (const id in REF.skill) if (R.skill[id] && !(R.job === 'priest:monk' && id === 'p_launcher')) {   // 蓝拳插着巨兵，放不出空斩打
      const [h, w] = (REF.jobSkill[R.job] || {})[id] || REF.skill[id]; near(`${R.job} ${id} 出手`, R.skill[id][1], h, T.startup); near(`${R.job} ${id} 整段`, R.skill[id][2], w, T.whole); }
  }
  if (sel === 'all' && what.includes('skill')) for (const id in REF.skill) if (!rows.some(R => R.skill && R.skill[id])) bad.push('没有一个职业放得出 ' + id);
  console.log(`\n和官方录像比：${n - bad.length}/${n} 项在容差内`); for (const b of bad) console.log('✗ ' + b); if (bad.length) process.exitCode = 1;
}
if (process.env.OUT) fs.writeFileSync(process.env.OUT, JSON.stringify(rows, null, 1));
const errs = logs.filter(l => l.type === 'pageerror'); if (errs.length) console.log('页面报错', JSON.stringify(errs.slice(0, 3)));
await browser.close(); process.exit(errs.length ? 1 : process.exitCode || 0);
