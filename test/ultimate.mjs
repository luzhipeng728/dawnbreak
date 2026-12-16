// 大招表现力（docs/ULTIMATE.md）：每个能打中的觉醒都有"最后一击"、压暗背景、闪光不盖住人、插图分三档、关震屏没有推镜 / 反相、队友的不抢镜头、决斗对手的也看得到、不改伤害和时间
import { launch, URL_BASE, oldHand } from './lib.mjs';
import fs from 'node:fs';
const first = await launch({ width: 320, height: 180 }), { browser, logs } = first; let page = first.page;
let pass = 0, fail = 0; const ok = (c, n, d = '') => { c ? pass++ : fail++; console.log((c ? '✓ ' : '✗ ') + n, d === '' ? '' : JSON.stringify(d).slice(0, 700)); };
// 离线版一页 260MB，同一个标签页连开三十次会把它撑爆：每次换一个新标签页
const open = async q => { const np = await browser.newPage({ viewport: { width: 320, height: 180 }, deviceScaleFactor: 1 }); await np.addInitScript(oldHand); await page.close(); page = np; page.setDefaultTimeout(0); page.on('pageerror', e => logs.push({ type: 'pageerror', text: String(e) })); await page.goto(URL_BASE + q); await page.waitForFunction(() => window.__READY, null, { timeout: 90000 }); await page.evaluate(init); };
function init() {
  game.paused = true; window.toastMsg = () => {}; window.S = n => { for (let i = 0; i < n; i++) step(1 / 60); };
  window.seed = n => { let a = n >>> 0; Math.random = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  window.clean = () => { const p = game.player; seed(7); if (typeof clearAllSummons === 'function') clearAllSummons('facts'); for (const e of ents) if (e !== p) e.remove = true; if (p.act) p.interrupt(); game.timeStop = 0; game.cutin = null; game.timers.length = 0; S(1); projs.length = 0; groundFx.length = 0; fxList.length = 0;
    Object.assign(p, { x: 500, y: 100, z: 0, vx: 0, vy: 0, vz: 0, face: 1, act: null, invul: 0, hitstop: 0, dead: false, cool: {}, buffs: {}, charges: {}, stun: 0, grabbed: null }); p.mpMax = Math.max(p.mpMax, 99999); p.hp = p.hpMax; p.mp = p.mpMax; p.setState('idle'); cam.shake = cam.flash = 0; cam.zoom = 1; ult.reset(); ult.fls = []; S(2); };
  window.dummy = (x = 650) => { const m = spawnMonster('goblin', x, 100); Object.assign(m, { control: null, act: null, hpMax: 1e9, hp: 1e9, invul: 0, evade: 0, face: -1 }); m.setState('idle'); return m; };
  window.setup = (cls, job) => { game.job = job; Object.assign((save.data.flags ??= {}), { awaken: true, awaken2: true, awaken3: true }); try { onJobChange(game.player, job); } catch (e) { /* 测试房里没有转职界面 */ } for (const id of classSkills(cls, job)) { const S = SKILLS[id]; if (S) game.skillLv[id] = S.maxLv || (S.passive ? 1 : 10); } recalcStats(game.player); S(20); return classSkills(cls, job).filter(i => SKILLS[i] && SKILLS[i].awaken && SKILLS[i].act); };
  window.cast = (p, id) => { const lv = skillLvOf(p, id) || 3; p.doAct(SKILLS[id].act(lv, p), { skill: id, lv, type: SKILLS[id].type || p.dmgType }); };
  // 放一次，记下：伤害、最后一击的次数、压暗多少、动作多长
  window.run = (id, o = {}) => { const p = game.player, m = dummy(); if (o.pre) for (const q of o.pre) { if (SKILLS[q] && SKILLS[q].act) { cast(p, q); for (let i = 0; i < 300 && (p.st === 'act' || game.timeStop > 0); i++) S(1); S(6); } } if (o.hp) p.hp = p.hpMax * o.hp; m.hp = 1e9; Object.assign(m, { x: 650, y: 100, z: 0, vx: 0, vz: 0 }); m.setState('idle'); Object.assign(p, { x: 500, y: 100, face: 1 }); p.cool = {};
    cast(p, id); const tier = game.cutin && (game.cutin.tier || 0); let end = 0, n = 0, dim = 0, zoom = 1, inv = 0, f = 0, last = 0, hp = m.hp; for (; f < 1500; f++) { const a = ult.n; S(1); if (ult.n > a) n++; dim = Math.max(dim, ult.dim); zoom = Math.max(zoom, cam.zoom || 1); inv = Math.max(inv, ult.inv); if (m.hp < hp) { last = f; hp = m.hp; } if (p.st === 'act' && p.act && p.act.skill === id) end = f; if (f > end + 270 && f > last + 60) break; }
    return { id, tier, dmg: Math.round(1e9 - m.hp), n, dim: +dim.toFixed(2), zoom: +zoom.toFixed(3), inv: +inv.toFixed(3), end, w: ult.w }; };
}
try {
  // ---- 全部觉醒 ----
  await open('?mute'); const jobs = await page.evaluate(() => openClasses().flatMap(c => openJobs(c).map(j => [c, j]))), all = [];
  for (const [cls, job] of jobs) { let spec = {}; try { spec = JSON.parse(fs.readFileSync(new URL('../docs/skills/' + cls + '.json', import.meta.url), 'utf8')).skills; } catch { /* 没有特殊起手 */ }
    await open('?test&mute&mobs=0&cls=' + cls); const ids = await page.evaluate(([c, j]) => setup(c, j), [cls, job]);
    for (const id of ids) { const sp = spec[id + '@' + job] || spec[id] || {}; all.push(await page.evaluate(([id, o]) => { clean(); return run(id, o); }, [id, { pre: sp.pre, hp: sp.hp }])); } }
  const hit = all.filter(a => a.dmg > 0), no = hit.filter(a => !a.n && !['as_awaken', 'en_awaken', 'en_awaken3'].includes(a.id)).map(a => a.id);   // 暗天波动眼、人偶剧场放出来只是开场，引爆 / 谢幕在后面单独查
  ok(hit.length >= 55 && !no.length, `${hit.length} 个能打中木桩的觉醒都有最后一击`, no);
  ok(all.every(a => a.n <= 5), '一次大招里最后一击的特写不超过 4 次（加上开头那次）', all.filter(a => a.n > 4).map(a => [a.id, a.n]));
  ok(all.filter(a => a.end > 40).every(a => a.dim >= 0.6), '放的时候背景都压暗', all.filter(a => a.end > 40 && a.dim < 0.6).map(a => [a.id, a.dim]));
  // ---- 狂战士：细看 ----
  await open('?test&mute&mobs=0&cls=sword'); const d = await page.evaluate(() => { const o = {}; setup('sword', 'berserker'); const p = game.player;
    clean(); const A = run('bz_awaken2'); const t0 = ult.tick, b0 = ult.back, f0 = ult.front; ult.tick = ult.back = ult.front = () => {}; clean(); const B = run('bz_awaken2'); Object.assign(ult, { tick: t0, back: b0, front: f0 }); o.same = [A.dmg, B.dmg, A.end, B.end]; o.A = A;
    clean(); setPref('shake', false); const C = run('bz_awaken2'); setPref('shake', true); o.off = [C.zoom, C.inv, C.n, C.dmg === A.dmg];
    o.tier = ['awaken', 'bz_awaken2', 'bz_awaken3'].filter(i => SKILLS[i]).map(i => { clean(); dummy(); cast(p, i); S(10); ui.draw(); return game.cutin ? [game.cutin.tier, game.cutin.col === (SKILLS[i].col || '#ffd070')] : [duelAwTier(i), 'none']; });
    // 亮度：压暗时人还是亮的；全屏闪光时人和背景分得开
    const lum = (x, y) => { const D = wctx.getImageData(Math.round(x * RS) - 6, Math.round(y * RS) - 6, 12, 12).data; let s = 0; for (let i = 0; i < D.length; i += 4) s += (D[i] + D[i + 1] + D[i + 2]) / 3; return s / 144; };
    clean(); S(30); renderWorld(); const bg0 = lum(120, 120); cast(p, 'bz_awaken2'); S(75); ult.ray = null; cam.flash = 0; renderWorld(); o.bg = [Math.round(bg0), Math.round(lum(120, 120))];
    clean(); fxList.length = 0; S(30); const mk = () => { let dark = 255; const D = wctx.getImageData(Math.round((sx(p.x) - 14) * RS), Math.round((sy(p.y, 0) - 60) * RS), 28 * RS, 60 * RS).data; for (let i = 0; i < D.length; i += 4) dark = Math.min(dark, (D[i] + D[i + 1] + D[i + 2]) / 3); return Math.round(dark); };
    cam.flash = 0.3; cam.flashCol = '#ffffff'; ult.flT = 1; renderWorld(); o.fl = [Math.round(lum(120, 120)), mk()]; cam.flash = 0;
    // 队友放：不推镜、不特写，压暗很轻
    clean(); const m = spawnMonster('goblin', 560, 100); m.control = null; ult.start(m, 'bz_awaken2'); o.mate = [ult.w]; clean(); dummy(); cast(p, 'bz_awaken2'); S(5); ult.start(m, 'bz_awaken'); o.keep = ult.e === p; return o; });
  ok(d.same[0] === d.same[1] && d.same[2] === d.same[3], '不改伤害、不改时间（关掉表现再放一遍完全一样）', d.same);
  ok(d.A.zoom > 1.1 && d.A.inv > 0, '最后一击推镜 + 反相一瞬', d.A);
  ok(d.off[0] <= 1.001 && d.off[1] === 0 && d.off[2] > 0 && d.off[3], '关了屏幕震动：没有推镜和反相，冲击线还在', d.off);
  ok(d.tier.length === 3 && d.tier.every((t, i) => t[0] === i + 1), '插图分一觉 / 二觉 / 三觉三档', d.tier);
  ok(d.bg[1] < d.bg[0] * 0.6, '背景压暗四成以上', d.bg);
  ok(d.fl[0] > 130 && d.fl[1] < d.fl[0] * 0.5, '闪光铺在背景上，人还看得清', d.fl);
  ok(d.mate[0] < 0.5 && d.keep, '队友的大招只轻轻压暗，也不抢我正在放的', [d.mate, d.keep]);
  const eye = await (async () => { await open('?test&mute&mobs=0&cls=sword'); return page.evaluate(() => { setup('sword', 'asura'); clean(); const p = game.player; dummy(); p.buffs.as_domain = { t: 40, lv: 1 }; asSkyEyes(p); S(1); return [ult.n, ult.ray !== null, ult.dim > 0]; }); })();
  ok(eye[0] === 1 && eye[1], '阿修罗领域结束时的天穹之眼也有最后一击', eye);
  await open('?test&mute&mobs=0&cls=mage'); const cur = await page.evaluate(() => { setup('mage', 'enchantress'); clean(); const p = game.player; dummy(); cast(p, 'en_awaken'); S(260); const on = !!p.enStage, n0 = ult.n; enStageEnd(p, true); S(40); return [on, n0, ult.n]; });
  ok(cur[0] && cur[2] === 1, '人偶剧场谢幕那一下也有最后一击', cur);
  // 再按一次才收尾的两招
  await open('?test&mute&mobs=0&cls=sword'); const re = await page.evaluate(() => [['blade', 'wm_awaken2'], ['berserker', 'bz_awaken']].map(([j, id]) => { setup('sword', j); clean(); const p = game.player, m = dummy(); cast(p, id); S(150); const h = m.hp; Object.assign(p, { x: 500, y: 100, face: 1 }); p.doAct(SKILLS[id].recast.act(3, p), { skill: id, lv: 3 }); let n = 0; for (let i = 0; i < 400; i++) { const a = ult.n; S(1); if (ult.n > a) n++; } return [id, m.hp < h, n]; }));
  ok(re.every(r => r[1] && r[2] > 0), '剑魂万剑诀、狂战士甩血剑（再按一次收尾）也有最后一击', re);
  // ---- 不留残余：换人 / 换场、定格、收招以后、两个人同时放 ----
  await open('?test&mute&mobs=0&cls=sword'); const k = await page.evaluate(() => { const o = {}; setup('sword', 'berserker'); const p = game.player;
    clean(); dummy(); cast(p, 'bz_awaken2'); S(100); const d0 = ult.dim; ents.splice(ents.indexOf(p), 1); S(90); o.gone = [d0, ult.dim, ult.live, cam.zoom || 1]; ents.push(p);
    clean(); dummy(); cast(p, 'bz_awaken2'); S(60); const r = game.room; game.room = { ...r }; S(1); o.room = [ult.dim, ult.live, ult.L.length]; game.room = r; S(1);
    clean(); const m = dummy(); cast(p, 'bz_awaken2'); S(30); Object.assign(ult, { inv: 0.03, ray: { x: 600, y: 100, z: 50, t: 0, dur: 0.3, k: 1, col: '#fff', A: [[0, 0.04, 0.2]] } }); const px = () => { const D = wctx.getImageData(0, 0, 60, 60).data; let s = 0; for (let i = 0; i < D.length; i += 4) s += D[i] + D[i + 1] + D[i + 2]; return Math.round(s / 10800); }; cam.flash = 0; game.timeStop = 0; game.paused = false; renderWorld(); const a = px(); game.timeStop = 1; renderWorld(); const b = px(); game.timeStop = 0; game.paused = true; renderWorld(); o.stop = [a, b, px()];
    // 收招以后：别人震的屏不算，自己刚打中的才算
    clean(); ult.start(p, 'bz_awaken2'); S(20); const n0 = ult.n; cam.shake = 14; S(1); o.other = ult.n - n0; S(60); ult.L[0].hit = { x: 650, y: 100, z: 50, t: game.t }; cam.shake = 14; S(1); o.mine = ult.n - n0;
    // 队友引爆，不动我正在放的
    clean(); const q = spawnMonster('goblin', 560, 100); q.control = null; dummy(); cast(p, 'bz_awaken2'); S(10); const n1 = ult.n; ult.burst(q, 'as_awaken'); o.burst = [ult.e === p, ult.id, ult.n - n1];
    // 队友的大招震不动我的画面
    clean(); ult.start(q, 'bz_awaken2'); S(1); cam.shake = 14; S(1); o.mate = cam.shake;
    // 一秒里连闪五次：只有两次是全亮的
    clean(); let full = 0; for (let i = 0; i < 5; i++) { cam.flash = 0; S(3); cam.flash = 0.3; S(1); if (ult.lit() > 0.6) full++; S(5); } o.fl = full; cam.flash = 0.3; setPref('flash', false); o.flOff = ult.lit(); setPref('flash', true); cam.flash = 0; return o; });
  ok(k.gone[0] > 0.5 && k.gone[1] < 0.02 && !k.gone[2] && k.gone[3] < 1.01, '放大招的人离场：画面恢复亮度，镜头放开', k.gone);
  ok(k.room[0] === 0 && !k.room[1] && !k.room[2], '换了场地：上一场的灯光不带过去', k.room);
  ok(k.stop[0] > k.stop[1] + 30 && k.stop[0] > k.stop[2] + 30, '定格 / 暂停时不画反相，不会停在屏幕上', k.stop);
  ok(k.other === 0 && k.mine === 1, '收招以后：别的震屏不算最后一击，自己刚打中的才算', [k.other, k.mine]);
  ok(k.burst[0] && k.burst[1] === 'bz_awaken2' && k.burst[2] === 0, '队友引爆不抢我正在放的', k.burst);
  ok(k.mate <= 7.01, '队友的大招不让我的画面猛震', k.mate);
  ok(k.fl === 2 && k.flOff < 0.2, '一秒最多全亮两次；设置里能关', [k.fl, k.flOff]);
  await open('?test&mute&mobs=0&cls=gun'); const beam = await page.evaluate(() => { setup('gun', 'launcher'); clean(); const p = game.player; dummy(800); const id = classSkills('gun', 'launcher').find(i => SKILLS[i] && SKILLS[i].awaken && SKILLS[i].tier === 1) || 'gl_awaken'; cast(p, id); let on = 0; for (let i = 0; i < 300 && !on; i++) { S(1); on = fxList.filter(f => f.hold && f.len).length; } S(30); ents.splice(ents.indexOf(p), 1); S(90); const left = fxList.filter(f => f.len && f.w >= 60).length; ents.push(p); return [id, on, left]; });
  ok(beam[1] > 0 && beam[2] === 0, '放粒子炮的人离场：光束收掉', beam);
  // ---- 决斗：对手的大招也看得到 ----
  await open('?duel=sword&vs=fighter&job=berserker&vjob=striker&mute'); const v = await page.evaluate(() => { S(330); const p = game.player, b = duel.b; b.control = p.control = null; for (const q of [p, b]) { if (q.act) q.interrupt(); q.z = q.vz = q.vx = 0; q.stun = 0; q.setState('idle'); } p.x = 480; b.x = 590; p.face = 1; b.face = -1; p.hp = p.hpMax; b.kit.lv.fs_awaken3 = 3; cast(b, 'fs_awaken3'); const w = ult.w, e = ult.e === b; let n = 0; for (let i = 0; i < 420; i++) { const a = ult.n; S(1); if (ult.n > a) n++; } return [e, w, n]; });
  ok(v[0] && v[1] === 1 && v[2] > 0, '决斗里对手放大招，同样压暗、有最后一击', v);
  const two = await page.evaluate(() => { const p = game.player, b = duel.b; S(120); ult.reset(); const A = ult.start(p, 'bz_awaken2'), B = ult.start(b, 'fs_awaken3'); A.t = B.t = 1; A.hit = { x: 500, y: 100, z: 50, t: game.t }; B.hit = null; const own = ult.e === p; ult.sh = 0; cam.shake = 14; ult.tick(0); return [own, A.n, B.n]; });
  ok(two[0] && two[1] === 1 && two[2] === 0, '两个人同时放：画面跟自己，最后一击算给刚打中人的', two);
  ok(!logs.some(l => l.type === 'pageerror'), '页面没有报错', logs.filter(l => l.type === 'pageerror').slice(0, 2));
} finally { await browser.close(); }
console.log(`\n${pass}/${pass + fail} 通过`); process.exit(fail ? 1 : 0);
