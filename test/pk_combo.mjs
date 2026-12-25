// 决斗连招体检：模拟真人连按（不渲染、直接跑 step），逐职业量“A 接 B 连不连得上”，断在哪（对手先恢复 / 打空 / 技能没放出来），也能跑 test/data/pk_combos.json 里的官方经典连招。
// 用法：WEB=1 node test/pk_combo.mjs matrix [职业:转职,...|all]      两两衔接矩阵（连得上率 + 断点原因）
//       WEB=1 node test/pk_combo.mjs list [文件=test/data/pk_combos.json] [职业:转职,...|all]   跑连招表
//       WEB=1 node test/pk_combo.mjs one <职业:转职> X,X,upslash,...    跑一套，逐段打印
// 步骤：X 普攻、dX ↓+X（低射 / 低踢）、dashX 跑攻、jump、back 后跳、run、技能 id；连招表里 noHit 列出只要放出来就算数的技能（布雷、标记）。TRACE=1 打印逐帧位置
// OUT=文件 写 JSON；MIN=0.8 时 list 连通率低于它就退出码 1；LATE=毫秒 每一步晚按这么久（模拟反应，默认 0 = 连按）
import fs from 'node:fs';
import { launch, URL_BASE } from './lib.mjs';
const [mode = 'matrix', a1, a2] = process.argv.slice(2), LATE = +(process.env.LATE || 0);
const { browser, page, logs } = await launch({ width: 640, height: 360 });
await page.goto(URL_BASE + '?duel=sword&vs=gun&auto&ai=3&mute&fighter=1&priest=1');
await page.waitForFunction(() => window.__READY && game.duel, null, { timeout: 240000 });
const jobs = await page.evaluate(async () => {
  await loadBundles([...openClasses().map(c => 'spr:' + c), 'spr:pmsuit']); game.paused = true; window.toastMsg = () => {};
  const K = window.PK = { log: [], A: null, B: null };
  const ah = applyHit; applyHit = function (a, t, h, opt) {
    const st = t && t.st, z = t && t.z, hp = t && t.hp, r = ah.apply(this, arguments);
    if (K.B && t === K.B && (a === K.A || (a && a.owner === K.A)) && r && hp > t.hp) K.log.push({ f: K.f, act: (opt && opt.srcProj && opt.srcProj.srcAct) || K.A.act, st, z: Math.round(z), dmg: hp - t.hp, after: t.st });
    return r;
  };
  // 变形技能 / 无动作施放：按按下去的那个技能 id 记一次施放
  const cs = castSkill; castSkill = function (p, id, v, key) { const n = K.acts ? K.acts.length : 0, c0 = p.cool[id] || 0, r = cs.apply(this, arguments); if (r && p === K.A && K.acts) { if (K.acts.length > n) K.acts[K.acts.length - 1].id = id; else if ((p.cool[id] || 0) > c0) K.acts.push({ f: K.f, id, basic: false, act: { name: id, inst: true } }); } return r; };
  K.skills = (cls, job) => { const k = duelKit(cls, job); return Object.keys(k.lv).filter(id => { const S = SKILLS[id]; return k.lv[id] > 0 && S && S.act && !S.passive && !S.buff && !S.awaken && !(S.ai && ['buff', 'stance', 'mode'].includes(S.ai.kind)) && !S.whenHit; }); };
  K.setup = (cls, job, steps, dist = 60, vs = 'sword', start = 'stand') => {
    duel.start({ a: cls, ja: job || null, b: vs, jb: null, lv: DUEL_CFG.lv, ai: 3, auto: true, theme: 'ruinsDark' });
    const A = K.A = duel.a, B = K.B = duel.b; K.log = []; K.f = 0; K.acts = [];
    A.brain = B.brain = null; A.pad = new Pad(); B.pad = new Pad(); K.q = []; K.hold = 0; K.down = 0;
    const bar = [...new Set(steps.filter(s => SKILLS[s]))]; A.kit.bar = Array.from({ length: SKILL_SLOTS }, (_, i) => bar[i] || null);
    A.control = (e, dt) => { for (const k of K.q) e.pad.tap(k); K.q.length = 0; if (K.down) { e.pad.hold('down'); K.down--; } else if (K.hold) e.pad.hold(K.hold > 0 ? 'right' : 'left'); e.pad.frame(game.t); playerControl(e, dt); };
    B.control = e => { e.pad.frame(game.t); };
    const d0 = A.doAct; A.doAct = function (def, ex) { d0.call(this, def, ex); if (this.act) K.acts.push({ f: K.f, id: (ex && ex.skill) || def.name, basic: !!def.basic, act: this.act }); };
    K.cast = null;
    for (let i = 0; i < 200 && duel.state !== 'fight'; i++) step(1 / 60);
    duel.guardT = 0; duel.timer = 9999; A.cool = {}; B.cool = {}; A.mp = A.mpMax; A.x = 560 - dist / 2; B.x = 560 + dist / 2; A.y = B.y = DEPTH / 2; A.face = 1; B.face = -1;
    if (start === 'air') { B.z = 60; B.vz = 180; B.setState('air'); } else if (start === 'down') { B.z = 0; B.setState('down'); B.downTime = downTimeOf(B); B.cmb.landed = true; B.cmb.landT = game.t; }
  };
  const isSkill = s => !!SKILLS[s];
  // 前置条件：阿修罗带波动印
  const prep = (A, job) => { if (job === 'asura') { A.buffs.as_mark = { t: 999, n: 3 }; } };
  // 按顺序放 steps；返回每一步：放出来的时间、第一下命中、命中时对手状态、是否还在连段里
  K.run = (cls, job, steps, o = {}) => {
    K.setup(cls, job, steps, o.dist, o.vs, o.start); const { A, B } = K, R = steps.map(s => ({ s, start: null, hit: null, hits: 0 })), late = Math.round((o.late || 0) * 0.06), nh = o.noHit || [];
    prep(A, job);
    let i = 0, ri = 0, ready = 0, freeAt = null, broke = null, seen = 0, lastHit = null, tail = 0, hpm = B.hpMax;
    const free = () => B.st === 'idle' || B.st === 'walk' || B.st === 'run' || B.st === 'getup' || B.st === 'act' || B.st === 'jump';
    for (K.f = 0; K.f < 60 * (o.max || 9); K.f++) {
      const f = K.f, dx = B.x - A.x, S = R[i], prev = R[i - 1];
      K.hold = dx * A.face < -8 || (Math.abs(dx) > (o.keep || 46) && (!A.act || Math.abs(dx) > 70)) ? Math.sign(dx) : 0;   // 对手在身后 / 够不着：按住方向（出招时顺便转身）
      if (S && S.start === null) {
        const pa = prev && prev.act, go = !prev || prev.hit !== null || (nh.includes(prev.s) && prev.start !== null && f - prev.start > 6) || (prev.s === S.s && S.s === 'X' && prev.start !== null && f - prev.start > 4) || prev.s === 'jump' || prev.s === 'run' || prev.s === 'back' || (prev.start !== null && f - prev.start > 24 && A.act !== pa);
        if (ri !== i) { ri = i; ready = 0; } if (go) ready++; else ready = 0;   // 换到下一步就重新计时（原来不清零，LATE 只拖慢了第一步）
        if (go && ready > late && (f % 4 === 0) && airInReach(A, B, S.s === 'dashX' ? 'X' : S.s, R[i + 1] && R[i + 1].s)) {   // 还飞得太高：和真人一样等落下来再按
          if (S.s === 'X') K.q.push('attack');
          else if (S.s === 'jump') K.q.push('jump');
          else if (S.s === 'dashX') K.q.push('attack');
          else if (S.s === 'dX') { K.down = 5; K.q.push('attack'); }
          else if (S.s === 'back') { K.down = 5; K.q.push('jump'); }
          else if (isSkill(S.s)) K.q.push('s' + A.kit.bar.indexOf(S.s));
        }
        if (S.s === 'run' && go) { S.start = f; A.pad.runDir = Math.sign(dx) || 1; K.hold = A.pad.runDir; S.hit = null; i++; continue; }
        if (S.s === 'jump' && A.st === 'jump') { S.start = f; i++; K.hold = Math.sign(dx); step(1 / 60); continue; }
      }
      const n0 = K.acts.length, l0 = K.log.length; step(1 / 60);
      if (o.trace) { if (!f) K.tr = []; const a = A.act, ev = K.log.slice(l0).map(l => ' 命中 ' + Math.round(l.dmg / hpm * 1000) / 10 + '%').join(''); if (f % 3 === 0 || ev || K.acts.length > n0) K.tr.push(`${f} 我 ${Math.round(A.x)},${Math.round(A.z)} ${a ? (a.skill || a.name) + '@' + A.actT.toFixed(2) : A.st}  敌 ${Math.round(B.x)},${Math.round(B.z)} vz${Math.round(B.vz)} vx${Math.round(B.vx)} ${B.st} 距 ${Math.round((B.x - A.x) * A.face)} 空${(B.cmb.airDmg / hpm * 100).toFixed(1)}${ev}`); }
      for (const a of K.acts.slice(n0)) { const S2 = R[i]; if (!S2 || S2.start !== null) { if (!S2 || (R[i].act && a.id !== R[i].s)) continue; }
        const want = S2 && S2.start === null && (S2.s === a.id || (['X', 'dX', 'dashX'].includes(S2.s) && a.basic && a.id !== 'back') || (S2.s === 'back' && a.id === 'back'));
        if (want) { S2.start = f; S2.act = a.act; S2.geo = [Math.round((B.x - A.x) * A.face), Math.round(B.z), B.st]; } }
      const inv = free() && lastHit !== null; if (inv && freeAt === null) freeAt = f;
      for (; seen < K.log.length; seen++) { const L = K.log[seen]; let k = R.findIndex(r => r.act && r.act === L.act); if (k < 0) k = R[i] && R[i].start !== null ? i : Math.max(0, i - 1); const r = R[k];
        if (r) { r.hits++; r.dmg = (r.dmg || 0) + L.dmg; if (r.hit === null) { r.hit = f; r.st = L.st; r.z = L.z; r.ok = k === 0 || (freeAt === null && broke === null); r.lag = freeAt === null ? 0 : f - freeAt; if (!r.ok && broke === null) broke = k; } r.last = f; }
        lastHit = f; freeAt = null; }
      const cur = R[i]; if (cur && cur.start !== null && i < R.length - 1 && (cur.s === 'back' || (cur.s === 'X' && R[i + 1].s === 'X' && f - cur.start > 4) || cur.hit !== null || (A.act !== cur.act && f - cur.start > 3 && !projs.some(p => p.srcAct === cur.act)))) i++;
      if (i === R.length - 1 && R[i].start !== null && A.act !== R[i].act) { if (R[i].hit !== null || ++tail > 45) break; }
      if (R[i] && R[i].start === null && prev && f - (prev.last ?? prev.start ?? f) > 150) break;
      if (B.dead) break;
    }
    return R.map((r, k) => { const w = k === 0 ? null : r.start === null ? '没放出来' : r.hit === null ? '打空' : r.ok ? null : '对手先恢复'; return { s: r.s, start: r.start, hit: r.hit, hits: r.hits, pct: Math.round((r.dmg || 0) / hpm * 1000) / 10, st: r.st, z: r.z, lag: r.lag, geo: r.geo, why: r.s === 'jump' || r.s === 'run' || r.s === 'back' || (nh.includes(r.s) && r.start !== null) ? null : w }; });
  };
  return openClasses().flatMap(c => [c + ':', ...openJobs(c).map(j => c + ':' + j)]);
});
const sel = v => !v || v === 'all' ? jobs : jobs.filter(j => v.split(',').some(x => j === x || j.startsWith(x + ':') && !x.includes(':')));
const out = {}; let bad = 0;
if (mode === 'matrix') {
  const T = { n: 0, ok: 0, why: {} };
  for (const J of sel(a1)) {
    const r = await page.evaluate(([J, late]) => {
      const [cls, job] = J.split(':'), L = K_skills(cls, job), S1 = [['X'], ['X', 'X'], ['X', 'X', 'X'], ...L.map(s => [s])], rows = [], solo = {};
      function K_skills(c, j) { return PK.skills(c, j); }
      for (const s of L) { solo[s] = null; for (const d of [60, 110]) { const r = PK.run(cls, job, [s], { dist: d, max: 3 }); if (r[0].hit !== null) { solo[s] = d; break; } } }
      const S2 = ['X', ...L.filter(s => solo[s] !== null && !SKILLS[s].airOnly)];
      for (const s1 of S1) { if (s1.length === 1 && s1[0] !== 'X' && solo[s1[0]] === null) continue;
        for (const s2 of S2) { if (s1.length === 1 && s1[0] === s2) continue;
          const r = PK.run(cls, job, [...s1, s2], { dist: s1[0] === 'X' ? 60 : solo[s1[0]], late, max: 6 }), e = r[r.length - 1], p = r[r.length - 2]; if (p.hit === null) continue;
          rows.push({ a: s1.join(''), b: s2, ok: !e.why, why: e.why, gap: e.start !== null && p.hit !== null ? e.start - p.hit : null, lag: e.lag, geo: e.geo, st: e.st }); } }
      return rows;
    }, [J, LATE]);
    const ok = r.filter(x => x.ok).length, why = {}; for (const x of r) if (!x.ok) { why[x.why] = (why[x.why] || 0) + 1; T.why[x.why] = (T.why[x.why] || 0) + 1; }
    T.n += r.length; T.ok += ok; out[J] = r;
    const by = {}; for (const x of r) { const b = by[x.a] ||= [0, 0]; b[1]++; if (x.ok) b[0]++; }
    const nameOf = await page.evaluate(ids => Object.fromEntries(ids.map(i => [i, SKILLS[i] ? SKILLS[i].name : i])), Object.keys(by));
    console.log(J.padEnd(22) + (ok / Math.max(1, r.length) * 100).toFixed(0).padStart(4) + '%  ' + ok + '/' + r.length + '  ' + JSON.stringify(why) + '  最差起手：' + Object.entries(by).sort((p, q) => p[1][0] / p[1][1] - q[1][0] / q[1][1]).slice(0, 5).map(([k, v]) => nameOf[k] + ' ' + v[0] + '/' + v[1]).join('、'));
  }
  console.log('合计 ' + (T.ok / T.n * 100).toFixed(1) + '%（' + T.ok + '/' + T.n + '） ' + JSON.stringify(T.why));
} else {
  const L = mode === 'one' ? [{ cls: a1.split(':')[0], job: a1.split(':')[1] || null, name: '手写', steps: a2.split(','), dist: +(process.env.DIST || 60), start: process.env.START }] : JSON.parse(fs.readFileSync(a1 || 'test/data/pk_combos.json', 'utf8')).filter(c => sel(a2).includes(c.cls + ':' + (c.job && c.job !== 'none' ? c.job : '')));
  let n = 0, full = 0, seg = 0, segOk = 0;
  for (const c of L) {
    const r = await page.evaluate(([c, late, trace]) => PK.run(c.cls, c.job && c.job !== 'none' ? c.job : null, c.steps, { dist: c.dist || 60, start: c.start, late, max: 14, noHit: c.noHit, trace }), [c, LATE, !!process.env.TRACE]);
    if (process.env.TRACE) console.log((await page.evaluate(() => PK.tr)).join('\n'));
    const S = r.slice(1).filter(x => !['jump', 'run', 'back'].includes(x.s)), k = S.filter(x => !x.why).length; n++; seg += S.length; segOk += k; const first = r.find(x => !['jump', 'run', 'back'].includes(x.s)), all = k === S.length && !!first && (first.hit !== null || (c.noHit || []).includes(first.s)); if (all) full++;   // 起手打空也不算连上
    out[c.cls + ':' + (c.job || '') + ' ' + c.name] = r;
    console.log((all ? '✓ ' : '✗ ') + c.cls + ':' + (c.job || '') + ' ' + c.name + '  ' + k + '/' + S.length + '  共 ' + r.reduce((s, x) => s + x.hits, 0) + ' 段 ' + r.reduce((s, x) => s + x.pct, 0).toFixed(1) + '%  ' + r.map(x => x.s + (x.why ? '[' + x.why + (x.lag ? '晚 ' + x.lag + ' 帧' : '') + (x.geo ? ' ' + x.geo.join('/') : '') + ']' : x.hit !== null ? '(' + x.hits + ' ' + (x.st || '') + (x.z > 2 ? x.z : '') + ')' : '')).join(' → '));
  }
  console.log('整套连上 ' + full + '/' + n + '，分段衔接 ' + segOk + '/' + seg + '（' + (segOk / Math.max(1, seg) * 100).toFixed(1) + '%）');
  if (process.env.MIN && segOk / Math.max(1, seg) < +process.env.MIN) bad = 1;
}
const errs = logs.filter(l => l.type === 'pageerror'); if (errs.length) { console.log('页面报错', JSON.stringify(errs.slice(0, 3))); bad = 1; }
if (process.env.OUT) fs.writeFileSync(process.env.OUT, JSON.stringify(out, null, 1));
await browser.close(); process.exit(bad);
