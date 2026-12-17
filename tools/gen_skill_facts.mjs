// 技能实测表：每个技能在测试房间里真放一次，量出段数、出手 / 能接 / 收招时间、有没有霸体 / 无敌 / 抓取 / 浮空 / 异常状态，写进 src/content/skill_facts.js（技能窗的标签和数值用它）。改了技能动作后重跑：node build.mjs --offline && node tools/gen_skill_facts.mjs [职业:转职,…|all] [--check]
import { launch, URL_BASE } from '../test/lib.mjs';
import { pageInit } from '../test/skill_probe.mjs';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('..', import.meta.url)), OUT = ROOT + 'src/content/skill_facts.js';
const arg = process.argv.slice(2).filter(a => !a.startsWith('--')), CHECK = process.argv.includes('--check');

const { browser, page, logs } = await launch({ width: 480, height: 270 });
page.setDefaultTimeout(0);
const ready = () => page.waitForFunction(() => window.__READY, null, { timeout: 60000 });
await page.goto(URL_BASE + '?mute'); await ready();
let jobs = await page.evaluate(() => openClasses().flatMap(c => openJobs(c).map(j => c + ':' + j)));
const full = !arg[0] || arg[0] === 'all'; if (!full) jobs = arg[0].split(',');
const old = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8').replace(/^[\s\S]*?const SKILL_FACTS = /, '').replace(/;\s*$/, '')) : {}, res = full ? {} : { ...old }, seen = new Set(), miss = [];
for (const item of jobs) {
  const [cls, job] = item.split(':'), spec = (() => { try { return JSON.parse(fs.readFileSync(ROOT + 'docs/skills/' + cls + '.json', 'utf8')).skills; } catch { return {}; } })();
  await page.goto(URL_BASE + '?test&mute&cls=' + cls + '&mobs=0'); await ready(); await page.evaluate(pageInit);
  for (const id of await page.evaluate(({ cls, job }) => M.setup(cls, job), { cls, job })) {
    if (seen.has(id)) continue; seen.add(id);
    const sp = spec[id + '@' + job] || spec[id] || {}, o = { pre: sp.pre, at: sp.at, hp: sp.hp, air: sp.air, airDelay: sp.airDelay, hold: sp.input === 'hold' ? (sp.holdT || 1) : 0 };
    const r = await page.evaluate(({ id, o }) => { try { return M.fact(id, o); } catch (e) { return String(e && e.message); } }, { id, o });
    if (Array.isArray(r)) res[id] = r; else { miss.push(item + ' ' + id + (r ? ' ' + r : '')); seen.delete(id); }
  }
  console.log(item, Object.keys(res).length);
}
await browser.close();
const left = [...new Set(miss.map(x => x.split(' ')[1]))].filter(id => !res[id]);
if (left.length) console.log('没量到（放不出来或条件不满足）：' + left.join(' '));
if (CHECK) {   // 和现在的表比：标签不同，或时间差 3 帧以上
  const bad = Object.keys(res).filter(id => { const a = res[id], b = old[id]; return !b || a[0] !== b[0] || [2, 3, 4].some(i => Math.abs(a[i] - b[i]) > 3); });
  console.log(bad.length ? '✗ 有 ' + bad.length + ' 个技能和表不一样，重跑 node tools/gen_skill_facts.mjs：' + bad.slice(0, 20).join(' ') : '✓ 技能实测表是最新的'); process.exit(bad.length ? 1 : 0);
}
fs.writeFileSync(OUT, `/* =====================================================================
   技能实测表（自动生成，别手改：node build.mjs --offline && node tools/gen_skill_facts.mjs）
   在测试房间对着一只哥布林真放一次量出来的，不看说明文字：id: [标签, 段数, 出手帧, 打中后能接技能的帧, 收招帧, 异常状态]（60 帧 = 1 秒，从按下算）
   标签：S 全程（一半以上时间）霸体 / s 一小段霸体 / I 无敌 / G 抓取 / L 浮空 / D 击倒。霸体只算动作自己写的：刷图时放技能本来就不会被打断，这个标签说的是决斗里扛不扛打
   ===================================================================== */
const SKILL_FACTS = {
${Object.keys(res).sort().map(id => JSON.stringify(id) + ': ' + JSON.stringify(res[id])).join(',\n')}
};
`);
console.log('写好 ' + OUT + '：' + Object.keys(res).length + ' 个技能', logs.filter(l => l.type === 'pageerror').slice(0, 2).map(l => l.text.slice(0, 150)).join('|'));
