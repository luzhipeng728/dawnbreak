// 新地图不照抄（docs/ITERATE_B.md）：新区域的每张图，房间规则全游戏独一份、小怪不和别的图共用、招式 + 特性组合和所有老怪都不一样、领主有自己的钩子。用法：node test/map_identity.mjs [区域 id,...]
import { launch, URL_BASE } from './lib.mjs';
const only = process.argv[2] ? process.argv[2].split(',') : null;
let fail = 0; const check = (ok, msg) => { if (!ok) { fail++; console.log('✗', msg); } else console.log('✓', msg); return ok; };
const { browser, page, logs } = await launch({ width: 960, height: 540 });
await page.goto(URL_BASE + '?test&mute&fresh&cls=sword&lv=60&mon=msLab'); await page.waitForFunction(() => window.__READY, null, { timeout: 60000 });
const R = await page.evaluate(only => {
  const NEW = only || ['power'], out = { maps: [], mons: [], bosses: [] }, all = Object.values(DUNGEONS).filter(D => D.mobs && !D.abyss && !D.town);
  // 招式写法去掉数值和台词，只留"做什么动作、什么形状、带什么特性"
  const KEEP = new Set(['use', 'mode', 'shape', 'at', 'spin', 'jump', 'zone', 'n', 'steps', 'then', 'counter', 'kind', 'status', 'track', 'down']);
  const sh = s => s && typeof s === 'object' ? Array.isArray(s) ? s.map(sh) : Object.fromEntries(Object.entries(s).filter(([k, v]) => KEEP.has(k) && typeof v !== 'function').map(([k, v]) => [k, k === 'steps' ? v.map(sh) : typeof v === 'object' ? sh(v) : v]).sort()) : s;
  const specOf = {}; for (const R of Object.values(REGIONS)) for (const [k, M] of Object.entries((R.spec || {}).monsters || {})) specOf[k] = M;
  const I = typeof MON_IDENTITY === 'object' ? MON_IDENTITY : {};
  const sig = k => { const J = I[k], M = specOf[k]; const s = J ? J.s : M && M.skills, t = J ? J.t : M && M.traits; return s ? JSON.stringify([s.map(sh).map(x => JSON.stringify(x)).sort(), Object.keys(t || {}).sort()]) : null; };
  const sigs = {}; for (const k of Object.keys(MON)) { const s = sig(k); if (s) (sigs[s] ??= []).push(k); }
  for (const rid of NEW) { const R = REGIONS[rid]; if (!R) { out.maps.push({ id: rid, miss: true }); continue; }
    for (const id of R.dungeons) { const D = DUNGEONS[id], k = D.roomRule && D.roomRule.kind; out.maps.push({ id, name: D.name, rule: k, ruleOthers: all.filter(E => E.id !== id && E.roomRule && E.roomRule.kind === k).map(E => E.id), theme: D.theme, themeOthers: all.filter(E => E.id !== id && E.theme === D.theme).map(E => E.id), boss: D.boss.kind, bossHook: !!(MON[D.boss.kind] && REGION_HOOKS[MON[D.boss.kind].msHook || (R.spec.bosses[D.boss.kind] || {}).hook]) });
      for (const [m] of [...D.mobs.filter(m => m[1] > 0), [D.elite]]) out.mons.push({ map: id, k: m, name: MON[m].name, others: all.filter(E => E.id !== id && (E.elite === m || E.mobs.some(q => q[0] === m && q[1] > 0))).map(E => E.id), same: sigs[sig(m)].filter(q => q !== m), art: MON[m].art || (specOf[m] || {}).art, n: ((I[m] || {}).s || specOf[m].skills).length }); } }
  const rules = {}; for (const D of all) if (D.roomRule) (rules[D.roomRule.kind] ??= []).push(D.id);
  return { ...out, total: all.length, rules: Object.fromEntries(Object.entries(rules).map(([k, v]) => [k, v.length])) };
}, only);
for (const M of R.maps) { if (!check(!M.miss, '区域 ' + M.id + ' 存在') || M.miss) continue;
  check(M.rule && !M.ruleOthers.length, M.name + '：房间规则「' + M.rule + '」只有它在用 ' + M.ruleOthers.join(' ')); check(M.bossHook, M.name + '：领主 ' + M.boss + ' 有自己的机制钩子'); check(!M.themeOthers.length, M.name + '：场景不和别的图共用 ' + M.themeOthers.join(' ')); }
for (const m of R.mons) { check(!m.others.length, m.map + ' 的 ' + m.name + '：别的图里没有 ' + m.others.join(' ')); check(!m.same.length, m.name + '：招式 + 特性组合没有重样 ' + m.same.join(' ')); check(m.n >= 1, m.name + ' 有招式'); }
console.log('全部 ' + R.total + ' 张图的规则分布', JSON.stringify(R.rules));
const bad = logs.filter(l => l.type === 'pageerror'); check(!bad.length, '没有页面报错 ' + bad.slice(0, 2).map(l => l.text.slice(0, 200)).join(' | '));
await browser.close(); console.log(fail ? '✗ ' + fail + ' 项不通过' : '✓ 新地图全部独一份'); process.exit(fail ? 1 : 0);
