// 电脑对手像不像真人：让电脑互打（不渲染、直接跑 step），量每一套连招接了几招、是不是连招表里的、一招打中以后接没接、对手放空以后抓没抓
// 用法：node test/ai_combo.mjs [难度=1,2,3] [每对几场=2] [职业:转职,...|all] [assert]   加 assert：低于门槛退出码 1（难度越高连招越完整、困难真的会打连招表）；OLD=1 关掉照连招表打和抓放空（对照以前）；PER=1 逐职业；OUT=文件 写 JSON
import fs from 'node:fs';
import { launch, URL_BASE } from './lib.mjs';
const lvs = (process.argv[2] || '1,2,3').split(',').map(Number), N = +(process.argv[3] || 2), only = (process.argv[4] || 'all').split(',').filter(x => x !== 'all');
const { browser, page, logs } = await launch({ width: 640, height: 360 });
await page.goto(`${URL_BASE}?duel=sword&vs=gun&auto&ai=3&mute&fighter=1&priest=1`);
await page.waitForFunction(() => window.__READY && game.duel, null, { timeout: 240000 });
if (process.env.OLD) await page.evaluate(() => { for (const L of Object.values(AI_LEVELS)) L.plan = L.punish = 0; });
const jobs = await page.evaluate(async () => {
  await loadBundles([...openClasses().map(c => 'spr:' + c), 'spr:pmsuit']); game.paused = true; window.toastMsg = () => {};
  const W0 = window.AIC = { hits: [] };
  // 每一下伤害记是哪一招打的（飞行物、召唤物都算回放它的那一招）
  const ah = applyHit; applyHit = function (a, t, h, opt) {
    const hp = t && t.hp, r = ah.apply(this, arguments);
    if (W0.P && t && W0.P.includes(t) && hp > t.hp) { const o = W0.P[1 - W0.P.indexOf(t)], src = (opt && opt.srcProj && opt.srcProj.srcAct) || (a === o ? a.act : null); W0.hits.push({ t, act: src, dmg: hp - t.hp, near: Math.abs(o.x - t.x) < 110 }); }
    return r;
  };
  return openClasses().flatMap(c => openJobs(c).length ? openJobs(c).map(j => c + ':' + j) : [c + ':']);
});
const L = jobs.filter(j => !only.length || only.includes(j) || only.includes(j.split(':')[0]));
const out = {};
for (const lv of lvs) {
  const A = { n: 0, steps: 0, s3: 0, s4: 0, table: 0, pct: 0, conf: 0, conf3: 0, confOk: 0, wh: 0, whOk: 0, idle: 0, neu: 0, rep: {} }, per = {}, seen = new Set();
  for (let q = 0; q < L.length; q++) for (let n = 0; n < N; n++) {
    const x = L[q], y = jobs[(jobs.indexOf(x) + 1 + n * 7) % jobs.length];
    const r = await page.evaluate(({ x, y, lv }) => {
      const [ca, ja] = x.split(':'), [cb, jb] = y.split(':'), W0 = AIC, done = [], S = { wh: 0, whOk: 0, idle: 0, neu: 0 };
      duel.start({ a: ca, ja: ja || null, b: cb, jb: jb || null, lv: DUEL_CFG.lv, ai: lv, auto: true, theme: 'ruinsDark' });
      const P = W0.P = [duel.a, duel.b], C = [null, null], key = a => a.skill || (a.basic ? 'X' : a.name), wh = [null, null], T = p => COMBO_LAB.filter(c => c.cls === p.cls && (!c.job || c.job === p.kit.job)).map(c => [c.id, c.steps.filter(s => !['jump', 'run', 'back'].includes(s)).map(s => s === 'dX' ? 'X' : s)]), TB = P.map(T); W0.hits.length = 0;
      for (let i = 0; i < 60 * 60 * 4 && duel.state !== 'result' && duel.state !== 'done'; i++) {
        step(1 / 60); const H = W0.hits.splice(0); if (duel.state !== 'fight' || game.timeStop > 0 || duel.guardT > 0) { C[0] = C[1] = null; continue; }
        for (const h of H) { const k = P.indexOf(h.t), c = C[k] ||= { seq: [], acts: [], dmg: 0, hits: 0, near: h.near }; c.hits++; c.dmg += h.dmg; if (h.act && !c.acts.includes(h.act)) { c.acts.push(h.act); c.seq.push(key(h.act)); } }
        P.forEach((p, k) => { const c = C[k], o = P[1 - k];
          if (c && (p.free || p.st === 'act' || p.dead)) { const s = c.seq.join(' '), m = TB[1 - k].find(([, st]) => (' ' + s + ' ').includes(' ' + st.join(' ') + ' ')); done.push({ k: 1 - k, seq: c.seq, hits: c.hits, pct: c.dmg / p.hpMax * 100, m: m ? m[0] : null, op: c.near && !!c.acts.length && (c.seq[0] === 'X' || (SKILLS[c.seq[0]] && /^(launch|gap|grab|poke)$/.test((SKILLS[c.seq[0]].ai || {}).kind))) }); C[k] = null; }
          // 放空：技能打完没碰到人、还没收住，对手离得不远
          const a = p.act; if (a && a.skill && !SKILLS[a.skill].buff && !SKILLS[a.skill].awaken && wh[k] !== a && (a.hits || []).length && p.actT > Math.max(...a.hits.map(h => h.t1 ?? h.t0)) + 0.03 && a.dur - p.actT > 0.22 && !(o.st === 'hit' || o.st === 'air' || o.st === 'down') && o.free && Math.abs(o.x - p.x) < 170 && Math.abs(o.y - p.y) < 40) { wh[k] = a; S.wh++; p._whT = i + Math.round((a.dur - p.actT) * 60) + 4; }
          if (p._whT && H.some(h => h.t === p)) { S.whOk++; p._whT = 0; } else if (p._whT && i > p._whT) p._whT = 0;
          if (!c && !C[1 - k] && p.free) { S.neu++; if (p.st === 'idle') S.idle++; } });
      }
      return { done, S, ids: [x, y] };
    }, { x, y, lv });
    for (const k of ['wh', 'whOk', 'idle', 'neu']) A[k] += r.S[k];
    for (const c of r.done) { if (c.seq.length < 1) continue; const d = c.seq.filter((s, i) => s !== c.seq[i - 1]).length, w = per[r.ids[c.k]] ||= { n: 0, steps: 0, table: 0, pct: 0 };
      A.n++; A.steps += d; A.pct += c.pct; if (c.op) { A.conf++; if (d > 1) A.confOk++; if (d > 2) A.conf3++; } if (d >= 3) A.s3++; if (d >= 4) A.s4++; if (c.m) { A.table++; seen.add(c.m); w.table++; } w.n++; w.steps += d; w.pct += c.pct; }
  }
  const p = (a, b) => +(a / Math.max(1, b) * 100).toFixed(1);
  out[lv] = { 连招数: A.n, 平均几种招: +(A.steps / A.n).toFixed(2), 近身起手后接上: p(A.confOk, A.conf), 接到三种以上: p(A.conf3, A.conf), 打出表里的连招: p(A.table, A.n), 表里用到几套: seen.size, 一套伤害: +(A.pct / A.n).toFixed(1), 放空次数: A.wh, 放空被抓: p(A.whOk, A.wh), 站着发呆: p(A.idle, A.neu) };
  console.log('难度 ' + lv + '　' + Object.entries(out[lv]).map(([k, v]) => k + ' ' + v).join('　'));
  if (process.env.PER) console.log('  ' + Object.entries(per).map(([k, w]) => `${k} ${(w.steps / w.n).toFixed(1)}招/${p(w.table, w.n)}%/${(w.pct / w.n).toFixed(1)}`).join('　'));
}
if (process.env.OUT) fs.writeFileSync(process.env.OUT, JSON.stringify(out, null, 1));
let bad = 0;
if (process.argv.includes('assert')) {
  const ok = (c, n, d) => { if (!c) bad++; console.log((c ? '✓ ' : '✗ ') + n, d); }, lo = out[Math.min(...lvs)], hi = out[Math.max(...lvs)];
  ok(hi.打出表里的连招 >= 7, '最高难度打出连招表里的整套 ≥ 7%', hi.打出表里的连招); ok(hi.表里用到几套 >= 18, '最高难度用到 ≥ 18 套', hi.表里用到几套);
  // 对手站着不动：半套连招不能卡住（以前跳起来没按出空中技，会一直按同一个键）
  const st = await page.evaluate(() => { let bad = 0; for (const jb of [null, 'blade', 'soulbender']) for (let g = 0; g < 14; g++) { duel.start({ a: 'sword', ja: null, b: 'sword', jb, lv: DUEL_CFG.lv, ai: 1, auto: false, theme: 'ruinsDark' }); const A = duel.a, B = duel.b; A.control = () => {}; for (let f = 0; f < 60 * 50 && duel.state !== 'result'; f++) { step(1 / 60); A.hp = A.hpMax; const Q = B.brain.plan; if (Q && B.brain.t - Q.t0 > 6) { bad++; break; } } } return bad; });
  ok(st === 0, '对手站着不动：42 局没有一局卡在半套连招里', st);
  if (lvs.length > 1) { ok(hi.平均几种招 >= lo.平均几种招 + 0.3, '难度越高，一套接得越长', [lo.平均几种招, hi.平均几种招]); ok(hi.站着发呆 < lo.站着发呆 - 8, '难度越高，站着发呆越少', [lo.站着发呆, hi.站着发呆]); }
}
const errs = logs.filter(l => l.type === 'pageerror'); if (errs.length) console.log('页面报错', JSON.stringify(errs.slice(0, 3)));
await browser.close(); process.exit(errs.length || bad ? 1 : 0);
