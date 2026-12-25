// 构建：把 src/ 下的脚本按 src/ORDER 顺序拼进一个 <script>（共享同一作用域），输出两个版本：
//   dist/web/index.html + dist/web/assets/**   网页版：美术按分包按需加载（进城 / 进地下城时再加载对应素材）
//   dist/dawnbreak.html                        离线单文件：全部美术和音效以 data URI 内嵌，双击即可游玩
// 用法：node build.mjs            （两个都出；测试默认读离线单文件，quick.sh / all.sh 用这个）
//       node build.mjs --web      （只出网页版，快、不写 175 MB 的单文件；部署 tools/deploy.sh 用这个）  node build.mjs --offline（只出离线版）
// 版本号 BUILD_ID = 网页版页面内容的哈希（内容不变就不变，两个版本共用）；网页版另写 dist/web/version.json { id, time, notes }，
// 在线的页面轮询它发现新版本（net/liveupdate.js）；notes 用环境变量 NOTES，没给就取最近几条 feat / fix 提交的标题
// 网页版另写 dist/web/catalog.json（物品 / 职业目录，后台管理 /admin 用，见 tools/item_catalog.mjs）
import fs from 'fs';
import crypto from 'crypto';
import path from 'path';
import { execFileSync } from 'child_process';
import { writeCatalog } from './tools/item_catalog.mjs';
import { stripJs } from './tools/strip_js.mjs';
import { fileURLToPath } from 'node:url';
const ROOT = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(ROOT, 'src'), ART = path.join(ROOT, 'art', 'final'), DIST = path.join(ROOT, 'dist');
const args = process.argv.slice(2), want = k => !args.length || args.includes('--' + k);

const order = fs.readFileSync(path.join(SRC, 'ORDER'), 'utf8').split('\n').map(s => s.trim()).filter(s => s && !s.startsWith('#'));
const top = fs.readFileSync(path.join(SRC, 'shell_top.html'), 'utf8');
const bottom = fs.readFileSync(path.join(SRC, 'shell_bottom.html'), 'utf8');

// ---- 美术素材清单：key = art/final 下的相对路径（去掉 .webp），分包规则见 bundleOf ----
// 特效再分包（models/imgmodel.js withLoading）：只有一个职业的技能用到的放 fx:<职业>，开打前只等本局出场的职业；只有地图机关 / 怪物技能用到的放 fx:mon，进地下城才等（game/flow.js dungeonBundles），决斗 / 练习 / 序章不等。
// 按源码里写到的名字找；别处也用、或名字是拼出来找不到的，留在大家都要等的 fx 包
const FX_SUB = (() => {
  const kind = f => (f.match(/^content\/classes\/(gun|sword|mage|fighter|priest)/) || [])[1] || (/^(content\/(regions|raids)\/|content\/monsters\/(sky_castle|behemoth)|game\/(room_rules|raid_|mon_))/.test(f) ? 'mon' : '');
  const src = order.filter(f => f !== 'engine/fx.js').map(f => [kind(f), fs.readFileSync(path.join(SRC, f), 'utf8')]), own = fs.readFileSync(path.join(SRC, 'engine/fx.js'), 'utf8').replace(/FX_BASE_HUE = [^;]*;/, ''), out = {};
  for (const f of fs.existsSync(path.join(ART, 'fx')) ? fs.readdirSync(path.join(ART, 'fx')) : []) {
    const n = f.replace('.webp', ''), re = new RegExp(`['"\`/]${n}['"\`]`), use = new Set(src.filter(([, t]) => re.test(t)).map(x => x[0]));
    if (use.size === 1 && !use.has('') && !re.test(own)) out[n] = [...use][0];
  }
  return out;
})();
function bundleOf(key) {
  const [a, b] = key.split('/');
  if (a === 'spr') return 'spr:' + b;                                  // 角色 / 怪物逐帧精灵：spr:sword、spr:goblin……
  if (a === 'bg') return 'bg:' + b.replace(/_(far|floor|edge|mid|fore)$/, '');   // 场景背景：bg:forest……
  if (a === 'npc') return 'npc';
  if (a === 'world' && b.startsWith('o_')) return 'fx:mon';             // 房间里能打的机关物件（掩体 / 图腾 / 铁笼……）
  if (a === 'world') return 'world';                                   // 城镇建筑、地下城门、NPC 立绘
  if (a === 'scene') return 'scene:' + b;                              // 城镇 / 区域场景的专用美术
  if (a === 'job') return 'job';
  if (a === 'weapon') return 'weapon';                                 // 拿在手里的武器图：用到哪把才加载哪把（loadArtKey），不进启动包
  if (a === 'cash' || a === 'pet' || a === 'aura') return 'cash';                     // 商城图标、宠物、光环（进城后后台加载 / 打开商城时加载）                                       // 转职立绘（和导师对话 / 打开转职窗口时才加载）
  if (a === 'fx' && FX_SUB[b]) return 'fx:' + FX_SUB[b];
  if (a === 'icon' || a === 'fx' || a === 'cutin') return a;             // 图标（用到哪个才下哪个）、特效（开打前要齐）、觉醒立绘（按职业下）
  return 'core';                                                       // 标题画面要等的：标题图、职业立绘、头像小件——越小越好，下完之前玩家只能看进度条
}
function collectArt() {
  const files = [], sprs = {};
  if (!fs.existsSync(ART)) return { files, sprs };
  const walk = rel => {
    for (const e of fs.readdirSync(path.join(ART, rel), { withFileTypes: true })) {
      const r = rel ? rel + '/' + e.name : e.name;
      if (e.isDirectory()) walk(r);
      else if (e.name.endsWith('.webp')) files.push(r);
      else if (e.name === 'spr.json') sprs[rel.replace(/^spr\//, '')] = JSON.parse(fs.readFileSync(path.join(ART, r), 'utf8'));
    }
  };
  walk('');
  return { files, sprs };
}
// 素材网址带 4 个字的内容版本号（?v=），内容没变网址就不变，服务器让浏览器存一年（server/deploy/Caddyfile.snippet）。逐帧精灵整个目录共用一个，别的每张一个——清单只多十几 KB
// 退回旧版以后又要把同一版重新发出去时，改一下 ART_SALT：退回期间没刷新的页面可能把旧图存在了这一版的网址下（docs/LOADING.md）
const ART_SALT = '', verMemo = {}, hash4 = L => { const h = crypto.createHash('sha256').update(ART_SALT); for (const f of L) h.update(f + '\n').update(fs.readFileSync(path.join(ART, f))); return h.digest('base64url').slice(0, 4); };   // 文件名也算进去：一组帧改了编号、内容顺序没变时，网址也要变
function verOf(f) {
  const d = f.slice(0, f.lastIndexOf('/')), whole = d.startsWith('spr/');
  return verMemo[whole ? d : f] ??= hash4(whole ? files.filter(x => x.slice(0, x.lastIndexOf('/')) === d) : [f]);
}
function artModule(mode, files, sprs, id) {
  const tail = `const BUILD_MODE = '${mode}';\nconst BUILD_ID = '${id}';\n`;
  if (mode === 'web') {   // 路径和分包都能从文件名推出来：只发一份清单（按目录合并），少下 1.4 MB
    const dirs = {}, vers = {}; for (const f of files) { const k = f.replace(/\.webp$/, ''), i = k.lastIndexOf('/'), d = k.slice(0, i + 1); (dirs[d] ??= []).push(k.slice(i + 1)); if (d.startsWith('spr/')) vers[d] = verOf(f); else vers[d] = (vers[d] || '') + verOf(f); }
    const spr = JSON.stringify(sprs); if (/['\\\n]/.test(spr)) throw new Error('spr.json 里有引号或反斜杠，不能直接放进单引号字符串');
    return `const ASSET_SRC = {}, ASSET_BUNDLE = {};\n{ const FX_SUB = ${JSON.stringify(FX_SUB)}, bundleOf = ${bundleOf}; const D = ${JSON.stringify(Object.fromEntries(Object.entries(dirs).map(([d, L]) => [d, L.join(' ')])))}; const V = ${JSON.stringify(vers)}; for (const d in D) D[d].split(' ').forEach((n, i) => { ASSET_SRC[d + n] = 'assets/' + d + n + '.webp?v=' + (d.startsWith('spr/') ? V[d] : V[d].substr(i * 4, 4)); ASSET_BUNDLE[d + n] = bundleOf(d + n); }); }\nconst SPR_DATA = JSON.parse('${spr}');\n` + tail;
  }
  const src = {}, bundle = {};
  for (const f of files) {
    const key = f.replace(/\.webp$/, '');
    src[key] = mode === 'offline' ? 'data:image/webp;base64,' + fs.readFileSync(path.join(ART, f)).toString('base64') : 'assets/' + f;
    bundle[key] = bundleOf(key);
  }
  return `const ASSET_SRC = ${JSON.stringify(src)};\nconst ASSET_BUNDLE = ${JSON.stringify(bundle)};\nconst SPR_DATA = ${JSON.stringify(sprs)};\n` + tail;
}
// ---- 音效：audio/final 下两个录音包和它们的目录 bank.json（audio/tools/build_sfx.py 生成，docs/SOUND.md） ----
// 文件名里也带版本：页面里写死了每一段的起止时间，没刷新的旧页面必须拿到旧包，不然整包声音都错位
const SND = path.join(ROOT, 'audio', 'final'), sndPacks = ['battle', 'world'].map(k => { const buf = fs.readFileSync(path.join(SND, k + '.mp3')), v = crypto.createHash('sha256').update(ART_SALT).update(buf).digest('hex').slice(0, 8); return { k, buf, v, name: `${k}.${v}.mp3` }; });
function sndModule(mode) {
  const src = Object.fromEntries(sndPacks.map(p => [p.k, mode === 'offline' ? 'data:audio/mpeg;base64,' + p.buf.toString('base64') : `assets/audio/${p.name}?v=${p.v}`]));
  return `const SFX_SRC = ${JSON.stringify(src)};\nconst SFX_BANK = ${fs.readFileSync(path.join(SND, 'bank.json'), 'utf8').trim()};\n`;
}
function bundleJs(art, strip) {   // strip：网页版去掉注释和缩进（少下四分之一）；离线版原样，方便看
  const read = f => { const s = fs.readFileSync(path.join(SRC, f), 'utf8'); return strip ? stripJs(s) : s; };
  const js = '"use strict";\n' + order.map(f => `// ==== ${f} ====\n` + read(f) + (f === 'engine/core.js' ? '\n// ==== art (generated) ====\n' + art : '')).join('\n');
  return js;
}
function syntaxCheck(js) {
  const tmp = path.join(ROOT, '.build-check.js');
  fs.writeFileSync(tmp, js);
  try { execFileSync(process.execPath, ['--check', tmp], { stdio: 'pipe' }); }
  catch (e) { console.error('语法错误：\n' + e.stderr.toString()); process.exit(1); }
  finally { fs.unlinkSync(tmp); }
}
const html = (js, pre = []) => top.replace('/*BOOT_SIZE*/0', () => String(js.length)).replace('/*BOOT_ART*/[]', () => JSON.stringify(pre)) + js.replace(/<\/script/gi, '<\\/script') + bottom;

function patchNotes() {
  if (process.env.NOTES !== undefined) return process.env.NOTES;
  try {
    const subj = execFileSync('git', ['log', '-20', '--no-merges', '--format=%s'], { cwd: ROOT, encoding: 'utf8' }).split('\n');
    return subj.filter(s => /^(feat|fix)\b/.test(s)).slice(0, 3).map(s => s.replace(/^\w+(\([^)]*\))?!?:\s*/, '')).join('；');
  } catch (e) { return ''; }
}

const { files, sprs } = collectArt(), preload = files.filter(f => bundleOf(f.replace(/\.webp$/, '')) === 'core').map(f => `assets/${f}?v=${verOf(f)}`);   // 标题要等的图，和页面一起开始下
const BUILD_ID = crypto.createHash('sha256').update(html(bundleJs(artModule('web', files, sprs, '') + sndModule('web'), true), preload)).digest('hex').slice(0, 12);
let checked = false;
if (want('web')) {
  const js = bundleJs(artModule('web', files, sprs, BUILD_ID) + sndModule('web'), true); syntaxCheck(js); checked = true;
  const out = path.join(DIST, 'web');
  fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(path.join(out, 'assets'), { recursive: true });
  for (const f of files) { const d = path.join(out, 'assets', f); fs.mkdirSync(path.dirname(d), { recursive: true }); fs.copyFileSync(path.join(ART, f), d); }
  fs.mkdirSync(path.join(out, 'assets', 'audio')); for (const p of sndPacks) fs.writeFileSync(path.join(out, 'assets', 'audio', p.name), p.buf);
  const page = html(js, preload); fs.writeFileSync(path.join(out, 'index.html'), page);
  fs.writeFileSync(path.join(out, 'version.json'), JSON.stringify({ id: BUILD_ID, time: new Date().toISOString(), notes: patchNotes() }));
  writeCatalog(js, out, BUILD_ID);
  const artKB = files.reduce((s, f) => s + fs.statSync(path.join(ART, f)).size, 0) / 1024;
  console.log(`dist/web/index.html: ${(page.length / 1024).toFixed(0)} KB + ${files.length} 个素材文件（${(artKB / 1024).toFixed(1)} MB，按需加载），版本 ${BUILD_ID}`);
}
if (want('offline')) {
  const art = artModule('offline', files, sprs, BUILD_ID), js = bundleJs(art + sndModule('offline')); if (!checked) syntaxCheck(js);
  fs.mkdirSync(DIST, { recursive: true });
  const page = html(js); fs.writeFileSync(path.join(DIST, 'dawnbreak.html'), page);
  console.log(`dist/dawnbreak.html: ${(page.length / 1024).toFixed(0)} KB（离线单文件，其中美术 ${(art.length / 1024).toFixed(0)} KB），${order.length} 个模块`);
}
