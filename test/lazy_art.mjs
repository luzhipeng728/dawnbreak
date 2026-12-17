// 图标边玩边下（网页版）：首屏下多少、窗口里的图标最后都补齐、断网重试、开打前特效齐、脚本坏了有提示。node test/lazy_art.mjs（要先 node build.mjs；自己起网页版，不用设 WEB）
process.env.WEB = '1'; delete process.env.GAME_URL;
const { launch, URL_BASE, chromium, CHROME_EXE, oldHand } = await import('./lib.mjs'); import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
let bad = 0; const ok = (c, t) => { console.log((c ? '  ✓ ' : '  ✗ ') + t); if (!c) bad++; };
const { browser, page, logs } = await launch(); const reqs = []; let slow = 0;
page.on('response', async r => { if (r.url().includes('/assets/')) reqs.push(decodeURIComponent(r.url().split('/assets/')[1]).replace(/\.webp(\?.*)?$/, '')); });
await page.route('**/assets/icon/**', async r => { if (slow) await new Promise(f => setTimeout(f, slow)); await r.continue().catch(() => {}); });


// 会出状况的服务器：/slow/ 页面发到一半停 1 秒、/cut/ 发到一半断线、/bad/ 正文有语法错误、/noise/ 正文前有无害的报错、/half/ 特效和图标的图分两段到
const WEB = fileURLToPath(new URL('../dist/web/', import.meta.url)), html = fs.readFileSync(WEB + 'index.html', 'utf8'), cutAt = html.indexOf('const ASSET_SRC') + 400000;
const srv = http.createServer(async (req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]), m = u.match(/^\/(slow|cut|bad|noise|half)\/(.*)$/); if (!m) { res.writeHead(404); res.end(); return; } const [, how, p] = m, nap = t => new Promise(f => setTimeout(f, t));
  if (!p || p === 'index.html') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'content-length': Buffer.byteLength(html) + (how === 'bad' ? 11 : how === 'noise' ? Buffer.byteLength(NOISE) : 0) });
    if (how === 'slow') { res.write(html.slice(0, cutAt)); await nap(1000); res.end(html.slice(cutAt)); } else if (how === 'cut') { res.write(html.slice(0, cutAt)); await nap(300); res.socket.destroy(); }
    else if (how === 'bad') res.end(html.replace('const ASSET_SRC', () => 'let 1x = ; const ASSET_SRC')); else if (how === 'noise') res.end(html.replace('<div id="stage">', () => NOISE + '<div id="stage">')); else res.end(html); return;
  }
  let b; try { b = fs.readFileSync(path.join(WEB, p)); } catch { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'content-type': 'image/webp', 'content-length': b.length });
  if (how === 'half' && /assets\/(fx|icon)\//.test(p)) { res.write(b.subarray(0, b.length >> 1)); await nap(250); res.end(b.subarray(b.length >> 1)); } else res.end(b);
}); const NOISE = "<script>setTimeout(function(){throw new Error('ResizeObserver loop')},0);window.dispatchEvent(new ErrorEvent('error',{message:'Script error.'}))</script>"; await new Promise(r => srv.listen(0, r)); srv.unref(); const ODD = 'http://127.0.0.1:' + srv.address().port;
console.log('== 首屏只下标题要用的');
await page.goto(ODD + '/slow/?mute&fresh', { waitUntil: 'commit' }); await page.waitForTimeout(500);
const early = await page.evaluate(() => { const E = document.getElementById('boot'); return { js: !!window.__js, txt: E ? E.innerText.replace(/\s+/g, ' ') : '', w: E ? parseFloat(E.querySelector('i').style.width) || 0 : 0 }; });
ok(!early.js && early.txt.includes('破晓') && early.w > 3 && early.w < 80, `页面只到一半、脚本还没跑：看得到「${early.txt}」，进度条 ${early.w}%`);
await page.waitForFunction(() => window.__READY, null, { timeout: 60000 }); await page.waitForTimeout(700); ok(await page.evaluate(() => !document.getElementById('boot')), '标题出来后进度条收掉了');
await page.route('**/*', async r => { if (/assets\/(?!title|class|avatar)/.test(r.request().url())) await new Promise(f => setTimeout(f, 300)); await r.fallback().catch(() => {}); });
await page.goto('about:blank'); reqs.length = 0; await page.goto(URL_BASE + '?mute&fresh', { waitUntil: 'commit' }); await page.waitForFunction(() => window.__READY, null, { timeout: 60000 });
{ const u = await page.evaluate(() => { const all = Object.values(ASSET_SRC), dir = k => ASSET_SRC[k].split('?v=')[1]; return { n: all.length, bad: all.filter(x => !/^assets\/.+\.webp\?v=[\w-]{4}$/.test(x)).slice(0, 3), spr: new Set(Object.keys(ASSET_SRC).filter(k => k.startsWith('spr/goblin/')).map(dir)).size, icon: new Set(Object.keys(ASSET_SRC).filter(k => k.startsWith('icon/')).map(dir)).size }; });
  ok(u.n > 15000 && !u.bad.length && u.spr === 1 && u.icon > 1000, `${u.n} 张素材的网址都带内容版本号（逐帧精灵整个目录共用一个）` + (u.bad.length ? JSON.stringify(u.bad) : '')); }
const first = [...new Set(reqs)], odd = first.filter(k => !/^(title|class|avatar)\//.test(k) && !/^title/.test(k));
ok(first.length > 5 && first.length < 80, `标题出来前下了 ${first.length} 张图（以前 1939 张）`); ok(odd.length < 12, `其中不是标题要用的 ${odd.length} 张 ${odd.slice(0, 4).join(' ')}`);

console.log('== 窗口里的图标：第一次开（图标每张慢 250 毫秒）最后补成的，和图全齐以后重新画的一样');
await page.unroute('**/*');
const pics = () => page.evaluate(() => [...document.querySelectorAll('#stage img')].filter(i => !i.closest('#hud')).map(i => i.src.length > 400 ? i.src.length + i.src.slice(-60) + i.src.slice(400, 440) : i.src));
const stuck = () => page.evaluate(() => [...document.images].filter(i => /#z\d+$/.test(i.src)).length);
const idle = () => page.waitForFunction(() => !Object.keys(artImg).length, null, { timeout: 60000 });
await page.evaluate(async () => { save.newGame('sword'); await startGame('sword'); while (menus.stack.length) menus.close(menus.stack[menus.stack.length - 1]); const p = game.player; p.lvl = 70; save.data.lvl = 70; inv.gold = 1e8; let n = 0; for (const k in ITEMS) { const D = ITEMS[k]; if (n < 36 && (D.kind === 'equip' ? D.rar >= 3 : n % 3 === 0)) { try { inv.add(makeItem(k)); n++; } catch (e) { } } } });
slow = 250;
const WINS = ['inv', 'skills', 'status', 'cash', 'codex', 'quests', 'job', 'storage', 'shop', 'worldmap', 'enhance', 'achieve', 'signin', 'lotto', 'synth', 'pet', 'mail', 'dungeon', 'help', 'abyss', 'forge'].map(w => [w]), cmp = [];
for (const [w, arg] of WINS) {
  const open = () => page.evaluate(([w, a]) => { try { return !!menus['w_' + w] && !!menus.open(w, a) && menus.isOpen(w); } catch (e) { return false; } }, [w, arg]), shut = () => page.evaluate(() => { for (const n of [...menus.stack]) menus.close(n); });
  if (!await open()) { await shut(); continue; }
  const z = await stuck(); await page.waitForTimeout(400); await idle(); await page.waitForTimeout(120); const a = await pics(), left = await stuck(); await shut(); await page.evaluate(() => { iconUrlCache.clear(); for (const C of [iconCache, iconGrey]) for (const k in C) delete C[k]; }); await open(); await page.waitForTimeout(60); const b = await pics(); await shut();
  cmp.push({ w, n: a.length, z, left, same: a.length === b.length && a.every((x, i) => x === b[i]), d: a.findIndex((x, i) => x !== b[i]) });
}
ok(cmp.length >= 8, '开了 ' + cmp.map(c => `${c.w}(${c.n} 张，${c.z} 张后补)`).join(' ')); ok(cmp.some(c => c.z > 0), '有窗口真的走了"先占位后补图"');
for (const c of cmp) if (c.left || !c.same) ok(false, `${c.w}：还有 ${c.left} 张占位图没换掉，和再开一次${c.same ? '一样' : '不一样（第 ' + c.d + ' 张）'}`); ok(cmp.every(c => !c.left && c.same), '所有窗口的图标都补齐了');
const bar = await page.evaluate(async () => { const ids = game.skillBar.filter(Boolean); return { n: ids.length, blank: ids.filter(id => { const cv = skillIcon(id), d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; const s = new Set(); for (let i = 0; i < d.length; i += 64) s.add(d[i] >> 4 << 8 | d[i + 1] >> 4 << 4 | d[i + 2] >> 4); return artImg['icon/' + id] || s.size < 12; }) }; });
ok(bar.n > 0 && !bar.blank.length, `技能栏 ${bar.n} 个图标都是画好的 ${bar.blank.join(' ')}`);


console.log('== 后台下载让路、开打前特效齐'); slow = 0;
const pri = await page.evaluate(async () => {
  const fresh = (b, n) => Object.keys(ASSET_SRC).filter(k => b(ASSET_BUNDLE[k]) && !artOk(k) && !bundleLoads[k]).slice(0, n), all0 = b => !/^(icon|fx|core)$/.test(b);
  const left = fresh(all0, 30); let bgDone = 0; left.forEach(k => loadArt(k, true).then(() => bgDone++)); const most = bgN, q = bgQ.length;
  const urgent = fresh(b => b === 'icon', 40); await loadArtKeys(urgent); const at = bgDone; await Promise.all(left.map(k => loadArt(k, true)));
  const k = fresh(all0, 8); k.forEach(x => loadArt(x, true)); const was = !!bundleLoads[k[7]].go; await loadArt(k[7]); const got = !!artOk(k[7]); await Promise.all(k.map(x => loadArt(x)));
  return { n: left.length, u: urgent.length, most, q, at, all: left.every(artOk), was, got, k: k.length, fg: fgN, bg: bgN };
});
ok(pri.n === 30 && pri.u === 40 && pri.most <= 6 && pri.q > 0 && pri.at <= 8, `后台 ${pri.n} 张最多同时 ${pri.most} 张；急用的 ${pri.u} 张下完时后台只下了 ${pri.at} 张`);
ok(pri.k === 8 && pri.was && pri.got, '排着队的图忽然急用，立刻开始下'); ok(pri.all && !pri.fg && !pri.bg, '急用的下完后，后台的接着下完，计数归零');

console.log('== 网断了一下：自己重试、重试的空当不报错；真下不来：先用兜底图标，网好了换回来');
let cut = 0; await page.route('**/assets/icon/**', async r => { if (cut-- > 0) return r.abort(); await r.fallback(); });
cut = 1; const again = await page.evaluate(async () => {
  const k = Object.keys(ASSET_SRC).find(k => ASSET_BUNDLE[k] === 'icon' && !artOk(k) && !bundleLoads[k]), c = document.createElement('canvas').getContext('2d'); let n = 0, thrown = 0, over = false; loadArt(k).then(() => over = true);
  while (!over) { try { const im = IMG[k]; if (im) c.drawImage(im, 0, 0, 9, 9); n++; } catch (e) { thrown++; } await new Promise(r => requestAnimationFrame(r)); } return { ok: !!artOk(k), n, thrown };
}); ok(again.ok && again.n > 20 && !again.thrown, `断一次，重试后下好了；中间画了 ${again.n} 帧，报错 ${again.thrown} 次`);
cut = 3; const dead = await page.evaluate(async () => {
  const id = Object.keys(SKILLS).find(id => ASSET_SRC['icon/' + id] && !artOk('icon/' + id) && !bundleLoads['icon/' + id] && !ASSET_SRC['icon/' + SKILLS[id].icon]), im = document.createElement('img'), hold = () => im.src.startsWith(LAZY_PH), t = performance.now(); im.src = skillIconSrc(id); document.getElementById('stage').append(im); const first = hold();
  while (hold() && performance.now() - t < 9000) await new Promise(r => setTimeout(r, 50)); const vec = im.src, stuck = hold(), bad = artBad.has('icon/' + id); window.dispatchEvent(new Event('online')); await loadArt('icon/' + id); await new Promise(r => setTimeout(r, 50)); const back = skillIconSrc(id); im.remove(); return { first, stuck, bad, back: !!artOk('icon/' + id) && back !== vec && !back.startsWith(LAZY_PH), still: artBad.size };
});
ok(dead.first && !dead.stuck && dead.bad, '三次都断：换成代码画的兜底图标，不再一直等'); ok(dead.back && !dead.still, '网络恢复后换回真的图标');
const fe = logs.filter(l => l.type === 'pageerror' || /frame|InvalidState|drawImage/i.test(l.text)); ok(!fe.length, '没有报错（包括被每帧兜住的）' + (fe[0] ? fe[0].text.slice(0, 200) : ''));

console.log('== 图只到一半时染色：不会把空的存下来');
await page.goto(ODD + '/half/?mute&fresh', { waitUntil: 'commit' }); await page.waitForFunction(() => window.__READY, null, { timeout: 60000 });
const half = await page.evaluate(async () => {
  const sum = im => { const cv = document.createElement('canvas'); cv.width = im.width; cv.height = im.height; const c = cv.getContext('2d'); c.drawImage(im, 0, 0); const d = c.getImageData(0, 0, cv.width, cv.height).data; let s = 0; for (let i = 3; i < d.length; i += 4) s += d[i]; return s; };
  const L = Object.keys(ASSET_SRC).filter(k => ASSET_BUNDLE[k] === 'fx' && !artOk(k)).slice(0, 12), I = Object.keys(ASSET_SRC).filter(k => ASSET_BUNDLE[k] === 'icon' && !artOk(k)).slice(0, 6); let tries = 0, over = false; Promise.all([...L, ...I].map(k => loadArt(k))).then(() => over = true);
  while (!over) { for (const k of L) fxTint(k.slice(3), '#ff3040'); for (const k of I) tintImg(k, 40, 1, 1); tries++; await new Promise(r => setTimeout(r, 4)); }
  return { tries, n: L.length, bad: [...L.map(k => [k, fxTint(k.slice(3), '#ff3040')]), ...I.map(k => [k, tintImg(k, 40, 1, 1)])].filter(([k, im]) => !im || sum(im) < sum(IMG[k]) * 0.6).map(x => x[0]) };
}); ok(half.tries > 5 && half.n >= 4 && !half.bad.length, `边下边染了 ${half.tries} 遍，下完后 ${half.n} 张特效颜色都对 ${half.bad.join(' ')}`);

console.log('== 特效很慢时进地下城：等特效齐了才开打');
await page.goto('about:blank'); await page.route('**/assets/fx/**', async r => { await new Promise(f => setTimeout(f, 1500)); await r.fallback().catch(() => {}); }); await page.goto(URL_BASE + '?mute&fresh', { waitUntil: 'commit' }); await page.waitForFunction(() => window.__READY, null, { timeout: 60000 });
const fx = await page.evaluate(async () => { const miss = () => Object.keys(ASSET_SRC).filter(k => ASSET_BUNDLE[k] === 'fx' && !artOk(k)).length; save.newGame('sword'); await startGame('sword'); for (const n of [...menus.stack]) menus.close(n); const town = miss(); enterDungeon('lorien', 0); while (game.scene !== 'dungeon') await new Promise(r => setTimeout(r, 5)); return { town, dg: miss() }; });
ok(fx.town > 50 && fx.dg === 0, `进城时还差 ${fx.town} 张特效（不等），进地下城时差 ${fx.dg} 张`);
const errs = logs.filter(l => l.type === 'pageerror'); ok(!errs.length, '没有页面报错 ' + (errs[0] ? errs[0].text.slice(0, 200) : ''));
await browser.close();

console.log('== 手机：触屏按钮的图标会补上');
{
  const b = await chromium.launch({ headless: true, executablePath: CHROME_EXE, args: ['--autoplay-policy=no-user-gesture-required'] }), ctx = await b.newContext({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }), p = await ctx.newPage(), er = []; await p.addInitScript(oldHand); p.on('pageerror', e => er.push(e.message));
  await p.route('**/assets/icon/**', async r => { await new Promise(f => setTimeout(f, 600)); await r.continue().catch(() => {}); });
  await p.goto(URL_BASE + '?mute&fresh'); await p.waitForFunction(() => window.__READY, null, { timeout: 60000 });
  await p.evaluate(async () => { save.newGame('sword'); await startGame('sword'); for (const n of [...menus.stack]) menus.close(n); enterDungeon('lorien', 0); }); await p.waitForFunction(() => game.scene === 'dungeon', null, { timeout: 60000 }); await p.waitForTimeout(2500);
  const r = await p.evaluate(() => { const L = [...document.querySelectorAll('#touch *')].filter(e => /url\(/.test(e.style.backgroundImage)); return { n: L.length, ph: L.filter(e => /#z\d+/.test(e.style.backgroundImage)).length }; });
  ok(r.n > 0 && !r.ph, `技能按钮 ${r.n} 个都有图标，占位的 ${r.ph} 个`); ok(!er.length, '没有页面报错 ' + (er[0] || '')); await b.close();
}

console.log('== 打不开时有话说，打得开时不乱说');
{
  const b = await chromium.launch({ headless: true, executablePath: CHROME_EXE }), p = await b.newPage(), say = () => p.evaluate(() => { const E = document.getElementById('boot'); return E ? E.className + '|' + E.innerText.replace(/\s+/g, ' ') : ''; });
  await p.goto(ODD + '/bad/?mute'); await p.waitForTimeout(500); let s = await say(); ok(/^bad/.test(s) && /版本太旧/.test(s) && /刷新/.test(s), '脚本有旧浏览器不认识的写法：' + s.slice(0, 90));
  await p.clock.install(); await p.goto(ODD + '/cut/?mute', { waitUntil: 'commit' }).catch(() => {}); await p.waitForTimeout(1200); await p.clock.runFor(28000); s = await say(); ok(/^bad/.test(s) && /网络断了/.test(s) && /刷新/.test(s), '下到一半断线：' + s.slice(0, 90));
  await p.clock.resume();
  await p.goto(ODD + '/noise/?mute'); await p.waitForFunction(() => window.__READY, null, { timeout: 60000 }); await p.waitForTimeout(700); s = await say(); ok(!s, '路上有无害的报错：照常打开 ' + s.slice(0, 90)); await b.close();
}
console.log(bad ? `✗ ${bad} 项没过` : '全部通过'); process.exit(bad ? 1 : 0);
