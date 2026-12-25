// 查还有没有用几何图形凑出来的东西（平涂的多边形 / 椭圆 / 粗线）：真放技能、真让怪出招、真渲染每个房间，画布上每一笔都记下是哪行代码画的。渐变填充、发光叠加、文字、面积很小的不算
// 用法：WEB=1 node test/no_vector.mjs skill:priest:monk,sword:blade | skill:all | mon:0-60 | mon:puppeteer,rose | mon:all | room:0-20 | room:pw_furtz | room:all
//   打印每一处：源码行、谁触发的、平涂面积；缩略图总览写到 test/shots/no_vector/<范围>.png（room 模式只有文字）。有超标的退出码 1。JOBS=3 并行页数
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
import { launch, URL_BASE } from './lib.mjs'; import { pageInit } from './skill_probe.mjs';
const ROOT = fileURLToPath(new URL('..', import.meta.url)), [mode, ...restA] = (process.argv[2] || 'skill:all').split(':'), rest = restA.join(':') || 'all', OUT = ROOT + 'test/shots/no_vector/'; fs.mkdirSync(OUT, { recursive: true });
const MIN = 320, LINE = 700;   // 平涂面积（像素²）、粗线占的面积：低于这个的是小火星、小血滴这类，不管
// 明确允许的：文字旁边的进度条 / 血条这类界面，和地上的影子
const ALLOW = [/^src\/ui\//, /^src\/engine\/entity\.js/, /^src\/game\/jugdbg\.js/, /^src\/models\/(avatar|imgmodel)\.js/];
/* ---- 源码定位：函数文本 → 文件:行 ---- */
const S = []; { const walk = d => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) walk(f); else if (f.endsWith('.js')) { const raw = fs.readFileSync(f, 'utf8').replace(/(^|[^:\\'"`])\/\/[^\n]*/g, (m, a) => a + ' '.repeat(m.length - a.length)).replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' ')); let t = '', pos = [], line = 1; for (const ch of raw) { if (ch === '\n') line++; else if (!/\s/.test(ch)) { t += ch; pos.push(line); } } S.push([path.relative(ROOT, f), t, pos]); } } }; walk(ROOT + 'src'); }
const where = k => { const n = k.replace(/\s+/g, ''); if (n.startsWith('MODEL')) return n.slice(0, 80); const q0 = n.replace(/^ENT[\w]*/, ''); for (const L of [400, 200, 120, 70, 45]) for (const st of [0, 20, 60]) { const q = q0.slice(st, st + L); if (q.length < 40) continue; for (const [f, t, p] of S) { const i = t.indexOf(q); if (i >= 0) return f + ':' + p[i]; } } return '?' + n.slice(0, 60); };
const whereAt = (s, c) => { for (const [L, b] of [[90, 45], [60, 45], [45, 50], [60, 0]]) { const q = s.slice(Math.max(0, c - b), c - b + L).replace(/\s+/g, ''); if (q.length < 24) continue; const H = S.filter(([, t]) => t.includes(q)); if (H.length === 1) return H[0][0] + ':' + H[0][2][H[0][1].indexOf(q)]; } return '?' + s.slice(c, c + 40); };
const spy = () => {
  const [cv, C] = offCanvas(WW, WH); const S = window.SPY = { T: new Map(), on: null, ctx: null };
  let seg = 0, bb = null, cur = null; const M = () => C.getTransform();
  const pt = (x, y) => { const m = M(), X = m.a * x + m.c * y + m.e, Y = m.b * x + m.d * y + m.f; if (!bb) bb = [X, Y, X, Y]; else { bb[0] = Math.min(bb[0], X); bb[1] = Math.min(bb[1], Y); bb[2] = Math.max(bb[2], X); bb[3] = Math.max(bb[3], Y); } seg++; };
  const area = b => b ? Math.max(0, Math.min(WW, b[2]) - Math.max(0, b[0])) * Math.max(0, Math.min(WH, b[3]) - Math.max(0, b[1])) : 0;
  const P = {
    beginPath() { seg = 0; bb = null; C.beginPath(); }, moveTo(x, y) { pt(x, y); C.moveTo(x, y); }, lineTo(x, y) { pt(x, y); C.lineTo(x, y); }, closePath() { C.closePath(); },
    arc(x, y, r, a, b, d) { pt(x - r, y - r); pt(x + r, y + r); C.arc(x, y, Math.max(0, r), a, b, d); }, ellipse(x, y, rx, ry, ...q) { pt(x - rx, y - ry); pt(x + rx, y + ry); C.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), ...q); },
    rect(x, y, w, h) { pt(x, y); pt(x + w, y + h); C.rect(x, y, w, h); }, roundRect(x, y, w, h, r) { pt(x, y); pt(x + w, y + h); C.roundRect(x, y, w, h, r); },
    bezierCurveTo(a, b, c, d, e, f) { pt(a, b); pt(c, d); pt(e, f); C.bezierCurveTo(a, b, c, d, e, f); }, quadraticCurveTo(a, b, c, d) { pt(a, b); pt(c, d); C.quadraticCurveTo(a, b, c, d); },
    fill(...a) { C.fill(...a); rec('fill'); }, stroke(...a) { C.stroke(...a); rec('stroke'); }, fillRect(x, y, w, h) { C.fillRect(x, y, w, h); if (h <= 14 || w >= WW && h >= WH) return; bb = null; pt(x, y); pt(x + w, y + h); rec('fill'); /* 矮的是血条 / 进度条，铺满整屏的是清屏底色 */ }, strokeRect(x, y, w, h) { C.strokeRect(x, y, w, h); },
    drawImage(...a) { C.drawImage(...a); if (cur) { cur.img++; const m = M(), w = a.length > 5 ? a[7] : a[3] ?? a[0].width, h = a.length > 5 ? a[8] : a[4] ?? a[0].height; cur.imgA = Math.max(cur.imgA, Math.abs(w * h * (m.a * m.d - m.b * m.c)) || 0); } },
  };
  const rec = k => { if (!cur || !bb) return; const add = C.globalCompositeOperation === 'lighter', al = C.globalAlpha; const A = area(bb); if (al < 0.15 || A < 60) return; if (k === 'fill') { if (add || typeof C.fillStyle !== 'string') cur.glow += A; else { cur.solid += A * al; cur.nf++; } } else { cur.line += Math.min(A, 4000) * al; cur.ns++; }
    if (!cur.bb) cur.bb = bb.slice(); else { cur.bb[0] = Math.min(cur.bb[0], bb[0]); cur.bb[1] = Math.min(cur.bb[1], bb[1]); cur.bb[2] = Math.max(cur.bb[2], bb[2]); cur.bb[3] = Math.max(cur.bb[3], bb[3]); } };
  const X = S.ctx = new Proxy(C, { get(t, k) { if (Object.prototype.hasOwnProperty.call(P, k)) return P[k]; const v = t[k]; return typeof v === 'function' ? v.bind(t) : v; }, set(t, k, v) { t[k] = v; return true; } });
  S.look = (o, fn, tag) => {
    const key = fn.toString(); let R = S.T.get(key); if (!R) S.T.set(key, R = { key: key.slice(0, 1500), frames: 0, best: 0, solid: 0, line: 0, glow: 0, nf: 0, ns: 0, img: 0, from: new Set(), shot: null }); if (R.frames > 400) { R.frames++; return; }
    cur = { solid: 0, line: 0, glow: 0, nf: 0, ns: 0, img: 0, imgA: 0, bb: null }; C.setTransform(1, 0, 0, 1, 0, 0); C.globalAlpha = 1; C.globalCompositeOperation = 'source-over'; C.clearRect(0, 0, WW, WH);
    C.save(); try { fn.call(o, X, o); } catch (e) { R.err = String(e).slice(0, 160); cur = null; return; } finally { C.restore(); }
    const r = cur; cur = null; R.frames++; if (R.from.size < 6) R.from.add(tag); const sc = r.solid + r.line * 0.5;
    if (sc > R.best) { R.best = sc; Object.assign(R, { solid: Math.round(r.solid), line: Math.round(r.line), glow: Math.round(r.glow), nf: r.nf, ns: r.ns, img: r.img, imgA: Math.round(r.imgA) }); const b = r.bb;
      if (b) { const x = Math.max(0, b[0] - 12), y = Math.max(0, b[1] - 12), w = Math.min(WW, b[2] + 12) - x, h = Math.min(WH, b[3] + 12) - y; if (w > 4 && h > 4) { const s = Math.min(1.6, 200 / w, 150 / h), [q, qc] = offCanvas(200, 150); qc.fillStyle = '#4a5468'; qc.fillRect(0, 0, 200, 150); qc.drawImage(cv, x, y, w, h, 100 - w * s / 2, 75 - h * s / 2, w * s, h * s); R.shot = q.toDataURL('image/webp', 0.8); } } }
  };
  const seen = tag => { for (const L of [fxList, groundFx, projs]) for (const o of L) if (o.draw) S.look(o, o.draw, tag); for (const e of ents) { if (e === game.player || e.kind === 'goblin') continue; if (e.model && e.model.constructor && !/^(Sprite|Static)Model$/.test(e.model.constructor.name)) { const m = e.model; S.look(e, m.draw && !Object.prototype.hasOwnProperty.call(m, 'draw') ? Object.assign(c => e.draw(c), { toString: () => 'MODEL ' + m.constructor.name + ' ' + (e.kind || e.skey || e.name) }) : Object.assign(c => e.draw(c), { toString: () => 'ENT ' + (e.kind || e.skey || e.name) + ' ' + String(m.draw).slice(0, 1200) }), tag); } } };
  S.seen = seen; let n = 0; const st = step; S.tag = ''; step = function (dt) { st(dt); if (++n % 3 === 0) seen(S.tag); };
  S.dump = () => [...S.T.values()].map(r => ({ ...r, from: [...r.from] }));
};
const pages = [];
const open = async q => { const b = await launch({ width: 1280, height: 720 }); pages.push(b); await b.page.goto(URL_BASE + q); await b.page.waitForFunction(() => window.__READY, null, { timeout: 180000 }); return b.page; };
const res = [];
const p0 = await open('?mute&fighter=1&priest=1');
const par = async (L, n, fn) => { let i = 0; await Promise.all(Array.from({ length: Math.min(n, L.length) }, async (_, w) => { while (i < L.length) await fn(L[i++], w); })); };
const N = +(process.env.JOBS || 3);
if (mode === 'skill') {
  const L = rest === 'all' ? await p0.evaluate(() => openClasses().flatMap(c => [c + ':', ...openJobs(c).map(j => c + ':' + j)])) : rest.split(',');
  await par(L, N, async J => { const [cls, job] = J.split(':'), page = await open('?test&mute&fresh&mobs=0&fighter=1&priest=1&cls=' + cls); let spec = {}; try { spec = JSON.parse(fs.readFileSync(ROOT + 'docs/skills/' + cls + '.json', 'utf8')).skills; } catch { /* */ }
    await page.evaluate(pageInit); await page.evaluate(spy); await page.evaluate(() => loadBundles([...new Set(Object.values(ASSET_BUNDLE))].filter(b => b.startsWith('fx') || b === 'cutin')));
    const r = await page.evaluate(async ([cls, job, spec]) => { const ids = M.setup(cls, job || null); for (const id of ids) { SPY.tag = id; const sp = spec[id + '@' + job] || spec[id] || {}; try { M.run(id, { pre: sp.pre, at: sp.at || 90, hp: sp.hp, air: sp.air, airDelay: sp.airDelay, hold: sp.input === 'hold' ? (sp.holdT || 1) : 0 }); M.step(150); } catch (e) { console.log(id + e.message); } } return SPY.dump(); }, [cls, job, spec]);
    res.push(...r.map(x => ({ ...x, job: J }))); await page.close(); });
} else if (mode === 'mon') {
  const all = await p0.evaluate(() => Object.keys(MON)), m = rest.match(/^(\d+)-(\d+)$/), L = rest === 'all' ? all : m ? all.slice(+m[1], +m[2]) : rest.split(','), G = []; for (let i = 0; i < L.length; i += 30) G.push(L.slice(i, i + 30));
  await par(G, N, async ks => { const page = await open('?test&mute&mon=goblin&fighter=1&priest=1&cls=sword'); await page.evaluate(spy); await page.evaluate(() => loadBundles([...new Set(Object.values(ASSET_BUNDLE))].filter(b => b.startsWith('fx') || b === 'world')));
    for (const k of ks) await page.evaluate(async k => { SPY.tag = k; game.paused = true; const D = MON[k]; if (!D) return; await loadBundles(monBundles([k])).catch(() => {}); for (const e of ents) if (e !== game.player) e.remove = true; projs.length = groundFx.length = fxList.length = 0; const p = game.player; let m; try { m = spawnMonster(k, p.x + 150, p.y, { boss: !!D.bars }); } catch { return; }
      for (let i = 0; i < 1100; i++) { p.hp = p.hpMax; p.dead = false; p.invul = 0; if (p.st !== 'idle' && i % 30 === 0) { p.interrupt(); p.setState('idle'); p.z = 0; } p.x = clamp(p.x, 300, 700); if (m.acd && i % 40 === 0) m.acd = m.acd.map(() => 0); if (i % 200 === 0) m.hp = Math.max(1, m.hpMax * (1 - i / 1400)); m.aiCd = Math.min(m.aiCd || 0, 0.2); try { step(1 / 60); } catch { break; } if (m.remove || m.dead) break; if (i % 100 === 99) await new Promise(r => setTimeout(r)); } }, k);
    res.push(...(await page.evaluate(() => SPY.dump())).map(x => ({ ...x, job: 'mon' }))); await page.close(); });
} else {
  const all = await p0.evaluate(() => Object.keys(DUNGEONS)), m = rest.match(/^(\d+)-(\d+)$/), L = rest === 'all' ? all : m ? all.slice(+m[1], +m[2]) : rest.split(','), G = []; for (let i = 0; i < L.length; i += 12) G.push(L.slice(i, i + 12));
  await par(G, N, async ids => { const page = await open('?test&mute&cls=sword&lv=60&fighter=1&priest=1');
    await page.evaluate(() => { const P = CanvasRenderingContext2D.prototype, S = window.CAP = { on: false, T: new Map(), tag: '' }; let bb = null; const o = {};
      const pt = (c, x, y) => { const m = c.getTransform(), X = m.a * x + m.c * y + m.e, Y = m.b * x + m.d * y + m.f; if (!bb) bb = [X, Y, X, Y]; else { bb[0] = Math.min(bb[0], X); bb[1] = Math.min(bb[1], Y); bb[2] = Math.max(bb[2], X); bb[3] = Math.max(bb[3], Y); } };
      const W = (k, f) => { o[k] = P[k]; P[k] = function (...a) { if (S.on && this === wctx) f(this, a); return o[k].apply(this, a); }; };
      W('beginPath', () => { bb = null; }); for (const k of ['moveTo', 'lineTo']) W(k, (c, a) => pt(c, a[0], a[1])); W('arc', (c, a) => { pt(c, a[0] - a[2], a[1] - a[2]); pt(c, a[0] + a[2], a[1] + a[2]); }); W('ellipse', (c, a) => { pt(c, a[0] - a[2], a[1] - a[3]); pt(c, a[0] + a[2], a[1] + a[3]); }); W('rect', (c, a) => { pt(c, a[0], a[1]); pt(c, a[0] + a[2], a[1] + a[3]); }); W('roundRect', (c, a) => { pt(c, a[0], a[1]); pt(c, a[0] + a[2], a[1] + a[3]); }); W('quadraticCurveTo', (c, a) => { pt(c, a[0], a[1]); pt(c, a[2], a[3]); }); W('bezierCurveTo', (c, a) => { pt(c, a[0], a[1]); pt(c, a[4], a[5]); });
      const rec = (c, k, b) => { if (!b || c.globalAlpha < 0.15) return; const A = Math.max(0, Math.min(wctx.canvas.width, b[2]) - Math.max(0, b[0])) * Math.max(0, Math.min(wctx.canvas.height, b[3]) - Math.max(0, b[1])) / (WS * WS); if (A < 80 || c.globalCompositeOperation === 'lighter' || k !== 'stroke' && typeof c.fillStyle !== 'string') return;
        const st = new Error().stack.split('\n').slice(3, 6).map(s => (s.match(/at (\S+)?.*?:(\d+):(\d+)\)?$/) || []).slice(1)).filter(x => x.length); const key = st.map(x => x[1] + ':' + x[2]).join('|'); let R = S.T.get(key); if (!R) S.T.set(key, R = { st, n: 0, A: 0, k, tags: new Set(), bb: null }); R.n++; if (R.tags.size < 5) R.tags.add(S.tag); if (A > R.A) { R.A = Math.round(A); R.bb = b.map(v => Math.round(v / WS)); R.tag = S.tag; } };
      W('fill', c => rec(c, 'fill', bb)); W('stroke', c => rec(c, 'stroke', bb)); W('fillRect', (c, a) => { if (a[3] <= 14 || a[2] >= WW && a[3] >= WH) return; bb = null; pt(c, a[0], a[1]); pt(c, a[0] + a[2], a[1] + a[3]); rec(c, 'rect', bb); });
    });

    await page.evaluate(() => loadBundles([...new Set(Object.values(ASSET_BUNDLE))].filter(b => b.startsWith('fx') || b === 'world')));
    for (const id of ids) await page.evaluate(async id => { game.paused = true; const def = DUNGEONS[id]; if (!def) return; await loadBundles([...dungeonBundles(def), ...(def.bossTheme ? ['bg:' + def.bossTheme] : [])]).catch(() => {}); game.scene = 'dungeon'; const D = game.dungeon = new Dungeon(def, 0); D.start(); game.paused = true; await new Promise(r => setTimeout(r, 300));
      for (const [r, R] of D.layout.rooms.slice(0, 9).entries()) { CAP.tag = id + '#' + r; try { D.enter(R, null); const p = game.player; p.invul = 1e9; p.hp = p.hpMax = 1e8; for (let i = 0; i < 150; i++) { step(1 / 60); if (i % 50 === 49) { CAP.on = true; renderWorld(); CAP.on = false; } } } catch (e) { CAP.on = false; console.log(id, e.message); } } }, id);
    const u = new URL(page.url()), lines = (u.protocol === 'file:' ? fs.readFileSync(fileURLToPath(u.origin === 'null' ? 'file://' + u.pathname : u), 'utf8') : await (await fetch(u)).text()).split('\n'), R = await page.evaluate(() => [...CAP.T.values()].map(r => ({ ...r, tags: [...r.tags] })));
    for (const r of R) { const w = r.st.slice(1, 3).map(([, l, c]) => whereAt(lines[l - 1] || '', +c)); res.push({ key: w[0], where: w[0] + (w[1] ? ' < ' + w[1] : ''), solid: r.k === 'stroke' ? 0 : r.A, line: r.k === 'stroke' ? Math.min(r.A, 4000) : 0, frames: r.n * 5, from: r.tags, job: 'room', best: r.A }); } await page.close(); });
}
await Promise.all(pages.map(b => b.browser.close()));
const errs = [...new Set(res.filter(r => r.err).map(r => where(r.key) + '  ' + r.err))]; for (const e of errs) console.log('✗ 画的时候报错 ' + e);
const R = new Map(); for (const r of res) { if (!(r.best > 0)) continue; const w = r.where || where(r.key), o = R.get(w); if (!o || r.best > o.best) R.set(w, { ...r, where: w, frames: r.frames + (o ? o.frames : 0) }); else o.frames += r.frames; }
const bad = [...R.values()].filter(r => (r.solid > MIN || r.line > LINE) && r.frames >= 3 && !ALLOW.some(q => q.test(r.where))).sort((a, b) => b.best - a.best);
for (const r of bad) console.log(`✗ ${r.where}  平涂 ${r.solid} 粗线 ${r.line}  ${r.job} ${(r.from || []).slice(0, 4).join(',')}`);
const name = (mode + '_' + rest).replace(/[^\w-]+/g, '_').slice(0, 80), pic = bad.filter(r => r.shot);
if (pic.length) { fs.writeFileSync(OUT + name + '.json', JSON.stringify(pic.map(r => [r.shot, r.where, (r.from || []).join(',')]))); try { execFileSync('python3', ['-c', "import json,sys,io,base64\nfrom PIL import Image,ImageDraw,ImageFont\nL=json.load(open(sys.argv[1]));c=8;im=Image.new('RGB',(c*200,((len(L)+c-1)//c)*186),(20,22,28));d=ImageDraw.Draw(im)\ntry: ft=ImageFont.truetype('/System/Library/Fonts/Hiragino Sans GB.ttc',11)\nexcept Exception: ft=None\nfor i,(s,w,t) in enumerate(L):\n x,y=(i%c)*200,(i//c)*186; im.paste(Image.open(io.BytesIO(base64.b64decode(s.split(',')[1]))).convert('RGB'),(x,y)); d.text((x+3,y+152),w[-32:],fill=(255,230,120),font=ft); d.text((x+3,y+167),t[:30],fill=(190,200,220),font=ft)\nim.save(sys.argv[2])", OUT + name + '.json', OUT + name + '.png']); console.log('缩略图 test/shots/no_vector/' + name + '.png'); } catch (e) { console.log('缩略图没拼出来：' + e.message.slice(0, 120)); } }
console.log(bad.length ? `✗ ${bad.length} 处还在用几何图形画` : '✓ 没有几何图形凑出来的东西'); process.exit(bad.length || errs.length ? 1 : 0);
