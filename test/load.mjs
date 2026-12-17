// 第一次打开要等多久：本地 HTTP/2 服务（和线上一样 brotli、带版本号的素材长期缓存）+ 限速，量「看见东西 / 标题能点 / 选角 / 进城 / 进第一张图」各要几秒、下了多少。node test/load.mjs [线路,…]；DIR=目录 测别的构建；SHOT=目录 存每一步的截图；REPEAT=1 再开一次（有缓存）
import http2 from 'node:http2'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import zlib from 'node:zlib'; import { execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url'; import crypto from 'node:crypto';
import { chromium, CHROME_EXE, oldHand } from './lib.mjs';
const ROOT = process.env.DIR || fileURLToPath(new URL('../dist/web/', import.meta.url)), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dnf-load-'));
execFileSync('openssl', ['req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:prime256v1', '-nodes', '-keyout', tmp + '/k.pem', '-out', tmp + '/c.pem', '-days', '2', '-subj', '/CN=localhost'], { stdio: 'pipe' });
const spki = crypto.createHash('sha256').update(new crypto.X509Certificate(fs.readFileSync(tmp + '/c.pem')).publicKey.export({ type: 'spki', format: 'der' })).digest('base64');
const br = b => zlib.brotliCompressSync(b, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11, [zlib.constants.BROTLI_PARAM_LGWIN]: 24 } });
const T = { '.html': 'text/html; charset=utf-8', '.webp': 'image/webp', '.js': 'text/javascript', '.json': 'application/json' }, zip = {}, log = { n: 0, bytes: 0, hit: 0 };
const srv = http2.createSecureServer({ key: fs.readFileSync(tmp + '/k.pem'), cert: fs.readFileSync(tmp + '/c.pem') }, (req, res) => {
  const p = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html')); let b; try { b = fs.readFileSync(p); } catch { res.writeHead(404); res.end(); return; }
  const tag = '"' + crypto.createHash('md5').update(b).digest('hex').slice(0, 16) + '"', h = { 'content-type': T[path.extname(p)] || 'application/octet-stream', 'cache-control': /[?&]v=/.test(req.url) ? 'public, max-age=31536000, immutable' : 'no-cache', etag: tag }; log.n++;
  if (req.headers['if-none-match'] === tag) { log.hit++; res.writeHead(304, h); res.end(); return; }
  if (/\.(html|js|json)$/.test(p)) { b = zip[p] ??= br(b); h['content-encoding'] = 'br'; } log.bytes += b.length; h['content-length'] = b.length; res.writeHead(200, h); res.end(b);
}); await new Promise(r => srv.listen(0, r)); const URL0 = 'https://localhost:' + srv.address().port + '/'; { const p = path.join(ROOT, 'index.html'); zip[p] = br(fs.readFileSync(p)); }   // 页面先压好，别算进第一次打开的时间
const LINES = { '家用 20M': [20, 40, 1], '普通 10M': [10, 60, 1], '手机 4M': [4, 120, 4] }, want = (process.argv[2] || '').split(',').filter(Boolean), rows = [];
for (const [name, [mbps, rtt, cpu]] of Object.entries(LINES)) {
  if (want.length && !want.some(w => name.includes(w))) continue;
  const browser = await chromium.launch({ headless: true, executablePath: CHROME_EXE, args: ['--autoplay-policy=no-user-gesture-required', '--ignore-gpu-blocklist', '--ignore-certificate-errors-spki-list=' + spki] }), ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });   // 只信任这一张证书：整个忽略证书错误的话 Chrome 会停用缓存，第二次打开就量不准
  for (let rep = 0; rep <= (process.env.REPEAT ? 1 : 0); rep++) {
    const page = await ctx.newPage(), errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => /素材加载失败/.test(m.text()) && errs.push(m.text()));
    const cdp = await ctx.newCDPSession(page); await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: rtt, downloadThroughput: mbps * 125000, uploadThroughput: mbps * 30000 }); if (cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
    log.n = log.bytes = log.hit = 0; const t0 = Date.now(), row = { 线路: name + (rep ? '（第二次）' : '') }, mark = async k => { row[k] = +((Date.now() - t0) / 1000).toFixed(1); row[k + ' MB'] = +(log.bytes / 1048576).toFixed(1); if (process.env.SHOT) { fs.mkdirSync(process.env.SHOT, { recursive: true }); await page.screenshot({ path: `${process.env.SHOT}/${name.split(' ')[1]}_${rep}_${k}.png` }); } };
    await page.addInitScript(() => { window.__paint = 0; const f = () => { if (document.body && document.body.innerText.trim().length > 3 && !window.__paint) window.__paint = performance.now(); else if (!window.__paint) setTimeout(f, 50); }; f(); });
    await page.goto(URL0 + '?mute', { waitUntil: 'commit', timeout: 200000 });
    await page.waitForFunction(() => typeof menus !== 'undefined' && menus.isOpen('title'), null, { timeout: 200000 }); await mark('标题'); row['看见字'] = +((await page.evaluate(() => window.__paint)) / 1000).toFixed(1); row.请求 = log.n;
    const act = await page.evaluate(async () => { save.newGame('sword'); setPref('prologue', true); const t = performance.now(); await startGame('sword'); return (performance.now() - t) / 1000; }); await mark('进城'); row['进城用'] = +act.toFixed(1);
    const dg = await page.evaluate(async () => { for (const k of [...menus.stack]) menus.close(typeof k === 'string' ? k : k.id); const t = performance.now(); enterDungeon('lorien', 0); while (game.scene !== 'dungeon' && performance.now() - t < 120000) await new Promise(r => setTimeout(r, 50)); return (performance.now() - t) / 1000; }); await mark('进图'); row['进图用'] = +dg.toFixed(1); row.总请求 = log.n; if (rep) row['304'] = log.hit; if (errs.length) row.报错 = errs.slice(0, 2).join(' | ');
    rows.push(row); await page.close();
  }
  await browser.close();
}
console.table(rows); srv.close(); fs.rmSync(tmp, { recursive: true, force: true }); process.exit(0);
