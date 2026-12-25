// 只跑受影响的测试：按改动的文件挑测试，默认 2 路并行、低优先级，不卡电脑
// 用法：
//   node test/affected.mjs                 和 main 的分叉点比（在 main 上 = 只看没提交的改动）
//   node test/affected.mjs --base HEAD~3   指定比较起点
//   node test/affected.mjs --dry           只列出会跑哪些测试
//   node test/affected.mjs --no-build      已经构建过就跳过构建
//   node test/affected.mjs --only a,b      只跑挑出来的其中几项
//   J=1 node test/affected.mjs             并行数（默认 2）
// 规则表在下面 RULES：路径（正则）→ 测试。改了测试文件本身就跑它；只改 docs / 图片说明不跑测试。
// 改了核心文件（CORE）时会多跑冒烟测试，并提示合并前再跑一次 sh test/quick.sh。
// 和 quick.sh、boss.mjs 共用并发名额（test/testlock.mjs，默认同时 3 套，TEST_SLOTS 可改），名额满了排队。
import { execFileSync, spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(ROOT);
const argv = process.argv.slice(2), flag = k => argv.includes(k), opt = k => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : null; };
const run = (cmd, args) => { try { return execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 << 20 }).trim(); } catch (e) { return ''; } };
const git = (...a) => run('git', a);

// ---- 改了哪些文件 ----
function changedFiles() {
  const branch = git('rev-parse', '--abbrev-ref', 'HEAD');
  let base = opt('--base');
  if (!base) base = branch === 'main' ? 'HEAD' : (git('merge-base', 'HEAD', 'main') || 'HEAD');
  const list = [git('diff', '--name-only', base), git('diff', '--name-only', '--cached'), git('ls-files', '--others', '--exclude-standard')].join('\n');
  return { base, files: [...new Set(list.split('\n').map(s => s.trim()).filter(Boolean))] };
}

const T = (name, ...args) => ({ name, cmd: ['node', ...args] });
const nodeT = n => T(n, `test/${n}.mjs`);
const srvT = n => T(`srv_${n}`, '--disable-warning=ExperimentalWarning', `server/test/${n}.mjs`);

// 职业文件 → [职业, 转职]
const JOB_OF = { nen: 'nenmaster', infighter: 'monk', battle: 'battlemage', ghost: 'ghostblade', soul: 'soulbender' };
function classOf(f) {
  const m = f.match(/^src\/content\/classes\/([a-z]+?)(?:_([a-z]+?))?(?:_p\d)?\.js$/); if (!m || m[1] === 'common') return null;   // common.js 不是职业（见 RULES）
  if (!fs.existsSync(`src/content/classes/${m[1]}.js`)) return null;   // 职业的基础文件（sword.js / gunner.js / mage.js / fighter.js / 以后的新职业）
  const cls = { gunner: 'gun' }[m[1]] || m[1];
  return [cls, m[2] ? (JOB_OF[m[2]] || m[2]) : null, m[2]];
}
function classTests(cls, job, raw) {
  const out = [];
  const base = { gun: 'gunner' }[cls] || cls;
  if (!job) { if (fs.existsSync(`test/${base}.mjs`)) out.push(nodeT(base)); else out.push(T(`classes_${cls}`, 'test/classes.mjs', cls)); return out; }
  for (const n of new Set([job, raw, `${cls}_${job}`, `${cls}_${raw}`])) if (fs.existsSync(`test/${n}.mjs`)) out.push(nodeT(n));
  out.push(T(`classes_${job}`, 'test/classes.mjs', `${cls}:${job}`), T(`awk_${job}`, 'test/awkcancel.mjs', `${cls}:${job}`));
  return out;
}

// ---- 规则：路径 → 测试 ----
const RULES = [
  [/^src\/(boot|shell_top|models\/imgmodel|models\/avatar|game\/(items|world|flow)|ui\/(hud|skillwin|coach|job)|engine\/touch)\.(js|html)$|^build\.mjs$|^tools\/strip_js\.mjs$/, [nodeT('lazy_art'), nodeT('strip_js')]],   // 打开速度 / 图标边玩边下（docs/LOADING.md）
  [/^src\/(engine\/(core|pad|rig|entity|combat)|game\/(player|skill_cancel)|content\/sprites)\.js$/, [nodeT('skill_flow'), nodeT('skill_cancel')]],   // 技能连贯（docs/SKILL_FLOW.md）
  [/^src\/(ui\/(hud|duel_hud|skillwin)|engine\/touch|content\/skill_facts)\.js$|^src\/shell_top\.html$|^tools\/gen_skill_facts\.mjs$/, [nodeT('skill_ui')]],   // 技能 / 决斗界面（docs/SKILL_UI.md）
  [/^src\/(engine\/(ult|fx|hitfeel)|content\/classes\/[^/]+)\.js$/, [nodeT('ultimate')]],   // 大招表现力（docs/ULTIMATE.md）：每个觉醒都有最后一击、不改伤害
  [/^src\/(game\/(combo_lab|duel_tower|duel|skill_cancel|player)|content\/combos|engine\/(combat|entity))\.js$/, [nodeT('combo_lab')]],   // 连招练习（docs/COMBO_LAB.md）：示范每一套都要打得完
  [/^src\/game\/(duel_tower|fighter_style|fighter_ai|duel)\.js$|^src\/net\/arena\.js$/, [nodeT('tower')]],   // 闯塔（docs/TOWER.md）
  [/^src\/(engine\/(fx|hitfeel|proj|ult)|content\/(classes|monsters|regions|raids)\/[^/]+|game\/(mon_\w+|room\w*|raid\w+|dungeon|themes|gear_fx|skill_evo|drops)|models\/\w+)\.js$/, [T('novec_skill', 'test/no_vector.mjs', 'skill:all'), T('novec_mon', 'test/no_vector.mjs', 'mon:all'), T('novec_room', 'test/no_vector.mjs', 'room:all')]],   // 不许用几何图形凑画面（docs/ART_PIPELINE.md §3.12）
  [/^src\/engine\/(hitfeel|fx|combat|entity)\.js$/, [nodeT('hit_feel')]],   // 打击感 / 特效上限（docs/HIT_FEEL.md）
  [/^src\/(engine\/(combat|entity|hitfeel)|game\/(player|duel|items)|content\/classes\/[^/]+|content\/sprites)\.js$|^test\/data\/official_frames\.json$/, [nodeT('feel_rules'), T('feel_frames', 'test/feel_frames.mjs', 'all', 'basic,move,air,skill', 'check')]],   // 手感：和官方录像逐帧比（docs/OFFICIAL_FRAMES.md）
  [/^src\/engine\/(combat|entity|proj)\.js$/, [nodeT('combat'), nodeT('juggle'), nodeT('skill_sa'), nodeT('pk_combo'), nodeT('basic_official')]],
  [/^src\/engine\/juggle_core\.js$|^test\/juggle_core\.mjs$/, [nodeT('juggle_core'), nodeT('juggle'), nodeT('combat')]],   // 刷图浮空保护核心：纯逻辑单元测试（毫秒级）+ 浏览器里的浮空定量
  [/^src\/content\/classes\/common\.js$/, [T('fighter_open', 'test/fighter.mjs', 'save,switch'), T('classes_base', 'test/classes.mjs', 'sword,fighter')]],   // 职业公共件：开放开关 / 技能登记 / 指令
  [/^src\/game\/player\.js$/, [nodeT('combat'), T('awk_sample', 'test/awkcancel.mjs', 'sword:berserker,fighter:striker')]],
  [/^src\/(game\/duel|net\/pvp|net\/arena)\.js$|^server\/modules\/arena\.js$/, [nodeT('duel_rules'), nodeT('pk_combo'), nodeT('basic_official'), T('duel_wakeup', 'test/duel_wakeup.mjs', 'asura,aura'), nodeT('fighter_pvp'), srvT('arena')]],
  [/^src\/net\/pvp\.js$/, [nodeT('mp_duel_feel'), nodeT('mp_duel_lag')]],
  [/^src\/game\/(items|gear|drops|shop|save)\.js$|^src\/content\/items\//, [nodeT('enh_nocap'), nodeT('items'), nodeT('gear'), nodeT('compare'), T('gear60', 'test/gear60.mjs', 'core'), nodeT('cdr60'), nodeT('shop'), nodeT('contract_rules'), nodeT('contract')]],
  [/^src\/content\/items\/(shops|raid_\w+)\.js$|^src\/ui\/items\/shop\.js$/, [nodeT('raid_shop')]],   // 团本商店：融合装备用团本材料兑换
  [/^src\/ui\/items\//, [nodeT('bag'), nodeT('items'), nodeT('bulk'), nodeT('compare'), nodeT('shop')]],
  [/^src\/ui\/cash\/|^src\/content\/cash\//, [nodeT('shop_econ'), nodeT('vanity'), nodeT('shop_synth'), nodeT('contract_rules'), nodeT('contract')]],
  [/^src\/ui\/skillwin\.js$|^src\/game\/progress\.js$/, [nodeT('skill_autolearn'), nodeT('levelcap')]],
  [/^src\/(engine\/touch|ui\/mobile)/, [nodeT('mobile'), nodeT('mobile_buff')]],
  [/^src\/ui\/(hud|charselect|login|menus|settings|worldmap)\.js$/, [nodeT('ui')]],
  [/^src\/(game\/quests|ui\/quest|ui\/job|ui\/npc)\.js$|^src\/content\/quests\//, [nodeT('quickquest'), nodeT('quests60')]],
  [/^src\/(ui\/npc|game\/world|content\/world\/npc_talk)\.js$|^src\/content\/quests\//, [nodeT('npc_talk')]],   // NPC 闲话：台词表里的任务 id 要存在、头顶冒话（docs/ITERATE_D.md 第 7 轮）
  [/^src\/(engine\/(gamepad|core|touch)|ui\/(menus|settings|npc|hud|charselect|runloot)|game\/game)\.js$/, [nodeT('gamepad')]],   // 手柄：打架、键名、窗口焦点、光标（docs/GAMEPAD.md）
  [/^src\/(game\/(drops|gear_fx|items|progress)|engine\/combat|content\/regions\/power|content\/items\/[^/]+)\.js$/, [nodeT('gear70')]],   // 61~70 级装备：史诗掉落等级、套装打法效果、团本装备增伤（docs/ITERATE_D.md 第 9 轮）
  [/^src\/net\/(coop|coop_mech|party_sync)\.js$|^server\/core\/(party|room)\.js$/, [T('mp_coop', 'test/mp_coop.mjs', '2'), nodeT('mp_coop_more')]],
  [/^src\/net\/(account|net|social|town)\.js$|^server\/(core|lib|index)/, [srvT('api'), nodeT('net_account')]],
  [/^server\/modules\/(mail|social|gm|auction)\.js$/, [srvT('api')]],
  [/^src\/game\/raid_core\.js$|^server\/modules\/raid\.js$|^server\/core\/party\.js$|^tools\/item_catalog\.mjs$/, [srvT('raid'), nodeT('raid_auction'), nodeT('raid_core_rules'), nodeT('raid_rewards')]],
  [/^src\/(net|ui)\/raid\.js$|^src\/game\/raid_core\.js$|^server\/modules\/raid\.js$|^src\/net\/coop\.js$/, [nodeT('raid_ui'), nodeT('mp_raid'), nodeT('raid_auction'), nodeT('raid_core_rules'), nodeT('raid_rewards')]],
  [/^src\/game\/raid_(core|elite|ozma|ozma_mech)\.js$|^src\/content\/raids\/ozma_raid\.js$|^src\/content\/items\/raid_ozma\.js$|^test\/ozma_(raid|content)\.mjs$|^test\/raid_(teams|elite)\.mjs$/, [nodeT('raid_teams'), nodeT('raid_elite'), nodeT('raid_siroco_rules'), nodeT('raid_siroco_teams'), nodeT('raid_siroco_elite')]],   // 多队模型 / 精英原语（纯逻辑，毫秒级）
  [/^src\/game\/raid_mech(_rt)?\.js$|^src\/content\/raids\/siroco_raid\.js$|^test\/(lib_raidmech|raid_(mech_multi|mech_rt_multi|mech_core|mech_lab|bosses))\.mjs$/, [nodeT('raid_mech_core'), nodeT('raid_mech_multi'), nodeT('raid_mech_rt_multi'), nodeT('raid_mech_lab'), nodeT('raid_bosses')]],   // 领主机制（纯逻辑 + 多人化 + 浏览器实验室）
  [/^src\/game\/raid_(core|anton)\.js$|^src\/content\/(raids\/anton_raid|items\/raid_anton)\.js$|^test\/anton_/, [nodeT('anton_rules'), nodeT('anton_bosses'), nodeT('anton_ui')]],   // 安徒恩团本（docs/RAID_ANTON.md）
  [/^src\/game\/ozma_core\.js$|^src\/content\/regions\/ozma\.js$/, [nodeT('ozma_core'), nodeT('ozma_maps'), nodeT('ozma_runtime'), nodeT('ozma_raid'), nodeT('ozma_content'), nodeT('ozma_ui')]],
  [/^src\/ui\/raid_ozma\.js$|^src\/content\/(raids\/ozma_raid|items\/raid_ozma)\.js$|^test\/ozma_ui\.mjs$/, [nodeT('ozma_ui')]],   // 奥兹玛理智 HUD / 内容注册（浏览器冒烟）
  [/^server\/(modules\/admin|admin\/)|^src\/ui\/social\/gm\.js$/, [srvT('admin'), nodeT('admin_console')]],
  [/^src\/game\/(mon_traits|room_rules|mon_skills|mon_skills_ext|region|dungeon)\.js$|^src\/content\/(monsters|regions)\/|^tools\/gen_identity\.mjs$/, [nodeT('mon_traits')]],   // 小怪特性 / 地图规则（docs/MONSTER_TRAITS.md）
  [/^src\/game\/(duel_review|fighter_combo|fighter_ai|duel_tower|duel|combo_lab)\.js$|^src\/content\/combos\.js$|^src\/net\/pvp\.js$/, [nodeT('duel_review')]],   // 打完决斗的回顾（docs/DUEL_AI.md）
  [/^src\/game\/(fighter_combo|fighter_ai|fighter_style)\.js$|^src\/content\/combos\.js$/, [T('ai_combo', 'test/ai_combo.mjs', '1,3', '2', 'all', 'assert')]],   // 决斗电脑照连招表打
  [/^src\/(game|content)\/skill_evo\.js$|^src\/ui\/skillevo\.js$|^src\/game\/(player|summon)\.js$|^src\/engine\/(combat|proj|fx|entity)\.js$|^test\/skill_probe\.mjs$/, [nodeT('skill_evo')]],   // 技能进化（docs/SKILL_EVO.md）
  [/^src\/game\/(mon_skills|mon_skills_ext|beast)\.js$|^src\/content\/(abyss|monsters\/low_bosses)\.js$/, [nodeT('low_bosses')]],   // 1~30 级领主的打法
  [/^src\/(game|ui)\/beast\.js$|^src\/content\/monsters\/|^src\/game\/mon_(skills|skills_ext|traits)\.js$|^docs\/data\/monster_traits\.json$/, [nodeT('beast')]],   // 怪物图鉴：说明和打法对得上（docs/BESTIARY.md）
  [/^src\/game\/(mon_traits|room_rules)\.js$|^src\/net\/coop_mech\.js$/, [nodeT('mp_traits')]],
  [/^src\/game\/room_rules_power\.js$|^src\/content\/regions\/power(_bosses)?\.js$/, [nodeT('power_station'), nodeT('map_identity'), T('mp_traits_pw', 'test/mp_traits.mjs', 'boiler,belt')]],   // 能源中心（docs/POWER_STATION.md）
  [/^src\/game\/(mon_skills|mon_skills_ext|region)\.js$|^src\/content\/regions\/siroco/, [T('region_siroco', 'test/region.mjs', 'siroco', 'data,skills,mechs')]],
  [/^src\/content\/abyss\.js$/, [T('region_abyss', 'test/region.mjs', 'siroco', 'abyss'), T('mp_abyss', 'test/mp_abyss.mjs', 'A')]],
  [/^src\/(content\/music_bosses|engine\/music)\.js$/, [nodeT('music_bosses')]],
  [/^src\/engine\/(audio|voice)\.js$|^src\/game\/(mon_voice|gear_fx)\.js$|^audio\/|^build\.mjs$/, [nodeT('voice'), nodeT('epicfx')]],   // 音效 / 怪叫（docs/SOUND.md）
  [/^src\/(content\/avatar|models)\//, [nodeT('avatar'), nodeT('jobvisuals')]],
  [/^art\/final\/spr\/fighter|^src\/content\/avatar\/.*fighter|^art\/tools\/fighter/, [nodeT('fighter_looks'), nodeT('infighter'), nodeT('infighter_contract'), nodeT('priest_infighter')]],
  [/^art\/final\/weapon\/|^src\/content\/avatar\/weapon_art\.js$/, [nodeT('weapons')]],
];
// 区域文件：content/regions/<id>.js / <id>_bosses.js → region.mjs <id>
function regionTests(f) {
  const m = f.match(/^src\/content\/regions\/([a-z]+?)(?:_bosses|_rooms)?\.js$/); if (!m || m[1] === 'siroco') return [];
  const out = [T(`region_${m[1]}`, 'test/region.mjs', m[1], 'data,skills,mechs')];
  if (fs.existsSync('test/boss.mjs')) out.push(T(`boss_${m[1]}`, 'test/boss.mjs', m[1], 'data,phases,skills,mechs'));
  return out;
}
// 改了这些就多跑冒烟测试，并提示合并前跑 quick.sh
const CORE = /^(build\.mjs|src\/game\/(game|save|flow|world|dungeon)\.js|src\/engine\/(core|render)\.js)$/;
const SMOKE = [nodeT('flow'), nodeT('ui')];
const SLOW = new Set(['duel', 'world', 'bestiary', 'botrun', 'sky', 'behemoth', 'region']);   // 同名但很慢的全量测试（all.sh 里跑），不自动挑
const SKIP = /^(docs\/|README|HANDOFF|\.team\/|art\/(work|src|tools\/.*\.json))/;

function pick(files) {
  const tests = new Map(), why = new Map(), add = (t, f) => { if (!tests.has(t.name)) { tests.set(t.name, t); why.set(t.name, f); } };
  let core = false;
  for (const f of files) {
    if (SKIP.test(f)) continue;
    const tm = f.match(/^test\/([a-z0-9_]+)\.mjs$/); if (tm && !['lib', 'net_lib', 'lib_bestkit', 'skill_probe', 'affected'].includes(tm[1])) { add(nodeT(tm[1]), f); continue; }
    if (/^server\/test\/([a-z]+)\.mjs$/.test(f)) { add(srvT(f.match(/([a-z]+)\.mjs$/)[1]), f); continue; }
    if (CORE.test(f)) core = true;
    const c = classOf(f); if (c) for (const t of classTests(...c)) add(t, f);
    for (const t of regionTests(f)) add(t, f);
    for (const [re, ts] of RULES) if (re.test(f)) for (const t of ts) add(t, f);
    const base = path.basename(f).replace(/\.(js|mjs|py)$/, '');
    if (/^src\//.test(f) && fs.existsSync(`test/${base}.mjs`) && !SLOW.has(base)) add(nodeT(base), f);   // 同名测试（src/.../foo.js ↔ test/foo.mjs）
  }
  const touchedCode = files.some(f => !SKIP.test(f));
  if (core || (touchedCode && !tests.size)) for (const t of SMOKE) add(t, core ? '核心文件' : '没有对应规则，跑冒烟');
  return { tests: [...tests.values()], why, core };
}

// ---- 并发名额（test/testlock.mjs，默认同时 3 套）----
import { acquireSlot } from './testlock.mjs';

// ---- 跑 ----
const { base, files } = changedFiles();
const picked = pick(files), only = opt('--only'), { why, core } = picked;
const tests = only ? picked.tests.filter(t => only.split(',').includes(t.name)) : picked.tests;
console.log(`比较起点 ${base}，改动 ${files.length} 个文件 → ${tests.length} 项测试`);
for (const t of tests) console.log(`  - ${t.name.padEnd(18)} ← ${why.get(t.name)}`);
if (!tests.length) { console.log('没有要跑的测试（只改了文档 / 说明）'); process.exit(0); }
if (flag('--dry')) process.exit(0);

await acquireSlot();
process.on('SIGINT', () => process.exit(130));
if (!flag('--no-build')) { const b = run('node', ['build.mjs']).split('\n').pop(); console.log(b || '构建失败'); if (!b) process.exit(1); }
const LOG = 'test/shots/affected'; fs.mkdirSync(LOG, { recursive: true });
const J = Math.max(1, +(process.env.J || 2)), t0 = Date.now(), res = [];
const runOne = t => new Promise(resolve => {
  const s = Date.now(), out = fs.openSync(`${LOG}/${t.name}.log`, 'w');
  const p = spawn('nice', ['-n', '10', ...t.cmd], { stdio: ['ignore', out, out] });
  p.on('close', code => {
    const txt = fs.readFileSync(`${LOG}/${t.name}.log`, 'utf8');
    if (code === 0 && /"type": ?"pageerror"|✗/.test(txt)) code = 99;
    const r = { name: t.name, ok: code === 0, sec: Math.round((Date.now() - s) / 1000) };
    console.log(`== ${t.name.padEnd(18)} ${r.ok ? 'PASS' : `FAIL(${code})`}  ${r.sec}s`); res.push(r); resolve();
  });
});
const queue = tests.slice();
await Promise.all(Array.from({ length: Math.min(J, queue.length) }, async () => { while (queue.length) await runOne(queue.shift()); }));
const fails = res.filter(r => !r.ok);
console.log(`受影响的测试：${res.length - fails.length}/${res.length} 通过，用时 ${Math.round((Date.now() - t0) / 1000)}s（日志 ${LOG}/<名字>.log）`);
if (fails.length) console.log(`失败：${fails.map(r => r.name).join('、')}（已知偶发的单独重跑一次再下结论）`);
if (core) console.log('提示：改了核心文件，合并 / 部署前由主线程跑一次 sh test/quick.sh');
process.exit(fails.length ? 1 : 0);
