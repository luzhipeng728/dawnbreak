// 逐招实测「怎么躲」（决斗回顾的提示用，docs/DUEL_AI.md）：对着站着的人放一次，0.25 秒后按一种躲法，看还挨不挨打；结果写进 src/content/dodge.js
// 用法：先 node build.mjs，再 node tools/gen_dodge.mjs [--check]（--check 只比对，不写文件；改了技能范围 / 出手时间以后重跑）
import fs from 'node:fs';
import { launch, URL_BASE } from '../test/lib.mjs';
const OUT = new URL('../src/content/dodge.js', import.meta.url), check = process.argv.includes('--check');
const { browser, page, logs } = await launch({ width: 640, height: 360 });
await page.goto(URL_BASE + '?duel=sword&vs=gun&ai=2&mute&fighter=1&priest=1', { waitUntil: 'commit' });
await page.waitForFunction(() => window.__READY && game.duel, null, { timeout: 240000 });
const jobs = await page.evaluate(async () => {
  await loadBundles([...openClasses().map(c => 'spr:' + c), 'spr:pmsuit']); game.paused = true; window.toastMsg = () => {};
  // 躲法：y 上下走开、x 后跳再往后走、j 跳一下；s 一开始就上下错开 65、d 一开始就离得远（300）；'' 站着不动（对照）
  const D = window.DG = { how: '', t: -1 };
  D.mk = (c, j) => { duel.start({ a: c, ja: j || null, b: 'sword', jb: 'blade', lv: DUEL_CFG.lv, ai: 2, auto: false, theme: 'ruinsDark' });
    const { a, b } = duel; a.brain = b.brain = null; a.pad = new Pad(); b.pad = new Pad(); a.control = (e, dt) => { if (D.mash && D.f % 6 === 0) e.pad.tap('attack'); e.pad.frame(game.t); playerControl(e, dt); };
    b.control = (e, dt) => { const P = e.pad, n = D.t; if (n >= 15) { if (D.how === 'y') P.hold('down'); if (D.how === 'j' && n === 15) P.tap('jump'); if (D.how === 'x') { if (n < 19) { P.hold('down'); if (n === 16) P.tap('jump'); } else P.hold('right'); } } P.frame(game.t); playerControl(e, dt); }; };
  D.shot = (id, dx, how) => {
    duel.resetRound(); game.timers.length = 0; projs.length = 0; duel.state = 'fight'; duel.guardT = 0; duel.timer = 90; const { a, b } = duel; ents.length = 0; ents.push(a, b);
    a.x = 420; a.y = DEPTH / 2 - (how === 's' ? 32 : 0); b.x = 420 + (how === 'd' ? 300 : dx); b.y = DEPTH / 2 + (how === 's' ? 33 : 0); a.face = 1; b.face = -1; a.cool = {}; b.cool = {}; a.evade = b.evade = 0; a.hitRate = 1e3; a.mp = a.mpMax; a.thrown = b.thrown = null; a.grabProt = b.grabProt = 0; a.invul = b.invul = 0;
    D.how = how; D.t = -1; D.f = 0; D.mash = id === 'X'; if (id !== 'X' && !castSkill(a, id)) return null;
    let held = false, t = 0, idle = 0; const hp = b.hp; for (let i = 0; i < 60 * 6; i++) { if (id === 'X' && i > 90) D.mash = false; if (!(game.timeStop > 0)) { if (a.act || D.t >= 0) D.t++; D.f++; t++; } step(1 / 60); if (b.st === 'held') held = true; if (t > 70 && !a.act && !projs.length && ++idle > 40) break; if (how === '' && i > 60 && b.hp < hp - b.hpMax * 0.5) break; }
    return { d: hp - b.hp, held }; };
  return openClasses().flatMap(c => [c + ':', ...openJobs(c).map(j => c + ':' + j)]);
});
const R = {}; let none = 0;
for (const x of jobs) {
  const r = await page.evaluate(({ x, done }) => {
    const [c, j] = x.split(':'); DG.mk(c, j); const O = {}, K = duel.a.kit.lv;
    const L = Object.keys(K).filter(id => { const S = SKILLS[id]; return K[id] > 0 && S && !S.passive && !S.buff && (S.act || S.instant) && !S.airOnly && S.ai && !['buff', 'guard', 'summon', 'air'].includes(S.ai.kind) && !done.includes(id); });
    for (const id of ['X', ...L]) { const T = id === 'X' && c === 'gun' ? [70, 200] : id === 'X' ? [45] : [70, 150], ok = {}; let n = 0;
      const far = T.map(dx => DG.shot(id, dx, '')); if (far.some(q => !q)) continue; const use = T.filter((dx, i) => far[i].d > 0 || far[i].held); if (!use.length && id !== 'X') { const q = DG.shot(id, 240, ''); if (q && (q.d > 0 || q.held)) use.push(240), far[T.length] = q, T.push(240); }
      if (!use.length) { O[id] = null; continue; }
      for (const h of ['y', 'x', 'j', 's', 'd']) { let good = true; for (const dx of use) { const base = far[T.indexOf(dx)]; for (let k = 0; k < 3 && good; k++) { const q = DG.shot(id, dx, h); if (!q || q.held || q.d > base.d * 0.15) good = false; } } if (good) ok[h] = 1; }
      O[id === 'X' ? 'X:' + x : id] = Object.keys(ok).join(''); }
    return O;
  }, { x, done: Object.keys(R) });
  for (const k in r) if (r[k] === null) none++; else R[k] = r[k];
}
const errs = logs.filter(l => l.type === 'pageerror'); await browser.close();
// 按躲法分组写，省地方；n = 都躲不开
const G = {}; for (const k of Object.keys(R).sort()) (G[R[k] || 'n'] ||= []).push(k);
const src = `// 每一招在决斗里怎么躲（tools/gen_dodge.mjs 实测生成，别手改）：键 = 管用的躲法，y 看见起手上下走、x 看见起手后跳、j 看见起手跳、s 平时上下错开站、d 平时离远点、n 都不管用\nconst DODGE_BY = ${JSON.stringify(Object.fromEntries(Object.entries(G).map(([k, v]) => [k, v.join(' ')])), null, 1)};\n`;
const cnt = k => Object.values(R).filter(v => v.includes(k)).length; console.log(`${Object.keys(R).length} 招：上下走 ${cnt('y')}　后跳 ${cnt('x')}　跳 ${cnt('j')}　错开站 ${cnt('s')}　离远 ${cnt('d')}　都不行 ${(G.n || []).length}　打不到站着的人 ${none}`);
if (errs.length) console.log('页面报错', JSON.stringify(errs.slice(0, 3)));
if (check) { const old = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '', A = {}; for (const m of old.matchAll(/"(\w+)": "([^"]*)"/g)) for (const id of m[2].split(' ')) A[id] = m[1] === 'n' ? '' : m[1]; const diff = Object.keys({ ...A, ...R }).filter(k => A[k] !== R[k]); console.log(diff.length ? `和现在的表不一样：${diff.map(k => `${k} ${A[k]}→${R[k]}`).join('　').slice(0, 1500)}` : '和现在的表一样'); process.exit(diff.length > Object.keys(R).length * 0.08 || errs.length ? 1 : 0); }
fs.writeFileSync(OUT, src); process.exit(errs.length ? 1 : 0);
