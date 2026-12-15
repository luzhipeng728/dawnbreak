// 技能连贯的单测（docs/SKILL_FLOW.md）：全职业每一招都画自己的动作（不画成站姿）、空中 / 冷却快好时按的键不吞、提前搓的招放对、蓄力点按和抓取松手后能接招、接招中间不闪站姿、命中后的后摇能跳能走
// 用法：node test/skill_flow.mjs [职业:转职,...]
import { launch, URL_BASE, openLists } from './lib.mjs';
const { browser, page, logs } = await launch({ width: 480, height: 270 });
const go = async cls => { await page.goto(`${URL_BASE}?test&mute&fresh&mobs=0&fighter=1&priest=1&cls=${cls}`); await page.waitForFunction(() => window.__READY, null, { timeout: 120000 }); };
const init = () => {
  game.paused = true; window.toastMsg = () => {}; const p = game.player, T = window.T = {}; let s0 = 7; Math.random = () => (s0 = (s0 * 16807) % 2147483647) / 2147483647;
  T.run = n => { for (let i = 0; i < n; i++) step(1 / 60); };
  T.setup = job => { game.job = job || null; Object.assign((save.data.flags ??= {}), { awaken: true, awaken2: true, awaken3: true }); if (job) try { onJobChange(p, job); } catch (e) {} T.all = classSkills(p.cls, job); for (const id of T.all) { const S = SKILLS[id]; if (S) game.skillLv[id] = S.maxLv || (S.passive ? 1 : 10); } recalcStats(p); T.run(10); };
  T.reset = (dx = 60) => { for (const k in input.virt) delete input.virt[k]; input.buf.length = 0; input.dirHist.length = 0; input.runDir = 0; input.lastTap = { left: -9, right: -9 }; if (typeof clearAllSummons === 'function') clearAllSummons('t'); for (const e of ents) if (e !== p) e.remove = true; if (p.act) p.interrupt(); game.timeStop = 0; game.cutin = null; game.timers.length = 0; T.run(1); projs.length = groundFx.length = fxList.length = 0;
    Object.assign(p, { x: 500, y: 100, z: 0, vx: 0, vy: 0, vz: 0, face: 1, act: null, invul: 0, superArmor: 0, hitstop: 0, cool: {}, buffs: {}, stun: 0, grabbed: null, _cmdQ: null }); p.mpMax = p.mp = 99999; p.hp = p.hpMax; p.setState('idle'); game.skillBar.fill(null); T.run(2);
    T.m = null; if (dx) { const m = T.m = spawnMonster('goblin', 500 + dx, 100); m.control = null; m.hp = m.hpMax = 1e12; m.evade = 0; m.face = -1; m.invul = 0; T.run(1); } };
  T.tap = k => { input.virt[k] = 2; T.run(1); delete input.virt[k]; };
  T.idle = () => { const n = p.model.frameOf && p.model.frameOf(p.pose); return n === 'idle'; };
};
const bad = []; let n = 0, ok = 0; const chk = (c, m, d) => { n++; if (c) ok++; else bad.push(m + (d === undefined ? '' : ' ' + JSON.stringify(d))); if (c) console.log('✓ ' + m); else console.log('✗ ' + m + ' ' + JSON.stringify(d ?? '')); };
// ---- 一、每一招都有自己的动作 ----
const want = process.argv[2] ? process.argv[2].split(',') : (await openLists()).jobs; let cur = '', total = 0; const idle = [];
for (const J of want) { const [cls, job] = J.split(':'); if (cls !== cur) { await go(cls); await page.evaluate(init); cur = cls; }
  await page.evaluate(job => T.setup(job), job); await page.evaluate(() => loadBundles(['spr:' + game.player.cls, ...[...new Set(Object.values(ASSET_BUNDLE))].filter(b => b && b.startsWith('spr:') && b.includes(game.job))]));
  const r = await page.evaluate(job => { const p = game.player, out = []; let cnt = 0;
    for (const id of T.all) { const S = SKILLS[id]; if (!S || !S.act || S.passive || S.instant || S.whenHit || (S.recast && S.recast.instant)) continue; T.reset(0); if (S.airOnly) { p.vz = 420; p.z = 1; p.setState('jump'); T.run(8); } if (S.req && S.req(p) !== true) continue;
      game.skillBar[0] = id; input.virt.s0 = 2; T.run(1); delete input.virt.s0; if (!p.act || p.act.skill !== id) continue; cnt++; let f = 0, all = 0; const a0 = p.act; for (let i = 0; i < 480 && p.st === 'act' && p.act && p.act.skill === id; i++) { all++; if (p.drawOpts?.hidden !== true && T.idle() && p.z <= 2) f++; T.run(1); } if (f > 5) out.push([id, S.name, f, all, a0.clip]); }
    return { cnt, out }; }, job);
  total += r.cnt; for (const x of r.out) idle.push([J, ...x]); }
chk(!idle.length, `${want.length} 个转职 ${total} 招：放的时候都画自己的动作`, idle.slice(0, 12).map(x => x.join(' ')));
{ await go('sword'); const miss = await page.evaluate(() => { const out = []; for (const c in SPR_ANIMS) { if (!SPR_DATA[c]) continue; for (const k in SPR_ANIMS[c]) { const A = SPR_ANIMS[c][k]; for (const f of A.frames || A.map(x => x[0])) if (!ASSET_SRC[`spr/${c}/${f}`]) out.push(c + '.' + k + ':' + f); } } return [...new Set(out)]; }); chk(!miss.length, '动画表里引用的帧都有图', miss.slice(0, 20)); }
// ---- 二、按键不吞、搓招放对、接得上 ----
await go('sword'); await page.evaluate(init);
const R = await page.evaluate(() => { T.setup('blade'); const p = game.player, out = {};
  // 空中按地面技能：落地就放
  out.air = [2, 6, 12].map(lead => { T.reset(0); game.skillBar[0] = 'upslash'; p.vz = 300; p.z = 1; p.setState('jump'); let k = 0; while (k++ < 200) { const t = (p.vz + Math.sqrt(p.vz * p.vz + 2 * GRAV * p.z)) / GRAV; if (t * 60 <= lead) break; T.run(1); } T.tap('s0'); const mp = p.cool.upslash || 0; let w = 0; while (!(p.act && p.act.skill === 'upslash') && w < 30) { T.run(1); w++; } return [lead, mp, w < 30 ? w : 'lost']; });
  // 冷却剩 0.2 秒时按：到点就放；剩 1 秒时按：照旧提示冷却中
  out.cd = [0.2, 1].map(c => { T.reset(0); game.skillBar[0] = 'upslash'; p.cool.upslash = c; T.tap('s0'); let w = 0; while (!(p.act && p.act.skill === 'upslash') && w < 30) { T.run(1); w++; } return w < 30 ? w : 'no'; });
  // 上挑后摇里提前搓 ↓→+Z（三段刃之类的多方向指令）：要放出指令那一招，不能变成单按 Z 的
  const C = CLASSES.sword, long = [...C.cmds].find(([s, id, k]) => s.length === 2 && s === 'df' && !k && SKILLS[id] && SKILLS[id].act && T.all.includes(id)) || [...C.cmds].find(([s, id, k]) => s.length === 2 && !k && /^[dfbu]+$/.test(s) && SKILLS[id] && SKILLS[id].act && !SKILLS[id].buff && !SKILLS[id].awaken && T.all.includes(id) && airOk(p, SKILLS[id]) && (!SKILLS[id].req || SKILLS[id].req(p) === true));
  out.cmdSkill = [long[0], long[1], SKILLS[long[1]].name]; const D = { d: 'down', f: 'right', b: 'left', u: 'up' };
  out.cmd = [6, 12, 16].map(lead => { T.reset(0); game.skillBar[0] = 'upslash'; T.tap('s0'); const a = p.act; let g = 0; while (p.act === a && (a.dur - p.actT) / (a.spd || 1) * 60 > lead + 4 && g++ < 200) T.run(1); for (const c of long[0]) { T.tap(D[c]); } T.tap('cmd'); let w = 0; while ((p.act === a || !p.act) && w < 40) { T.run(1); w++; } return [lead, p.act && p.act.skill]; });
  // 蓄力技能点按：崩山击命中后能接别的技能；放空照旧接不上
  const chain = (id, dx, hold) => { T.reset(dx); game.skillBar[0] = id; game.skillBar[1] = 'upslash'; T.tap('s0'); const a = p.act; let f = 0, hit = 0, idleN = 0; for (; f < 200; f++) { input.virt.s1 = 2; T.run(1); if (T.m && !hit && T.m.hp < T.m.hpMax) hit = f; if (p.act !== a) break; } delete input.virt.s1; return { hit, next: f, into: p.act && p.act.skill, dur: Math.round(a.dur * 60) }; };
  out.slam = chain('slam', 70); out.slamMiss = chain('slam', 0); out.rip = chain('rip', 50);
  // 接招：上一招放空结束 → 提前按好的下一招，中间不闪站姿
  T.reset(0); game.skillBar[0] = 'upslash'; game.skillBar[1] = 'triple'; T.tap('s0'); { const a = p.act; let n = 0, g = 0; while (p.act === a && g++ < 200) { if ((a.dur - p.actT) / (a.spd || 1) * 60 < 12 && !n) { T.tap('s1'); n = 1; continue; } T.run(1); if (p.act !== a && T.idle()) out.flash = 1; } T.run(1); out.flash = [out.flash || 0, T.idle() ? 1 : 0, p.act && p.act.skill]; }
  // 命中后：按住方向能提前走出后摇、按跳能起跳；放空不行
  const mv = (dx, key) => { T.reset(dx); game.skillBar[0] = 'upslash'; T.tap('s0'); const a = p.act; let f = 0; for (; f < 120; f++) { if (key === 'jump') input.virt.jump = 2; else input.virt[key] = 1; T.run(1); if (p.act !== a) break; } for (const k in input.virt) delete input.virt[k]; return [f, p.st]; };
  out.move = { hit: mv(60, 'left'), miss: mv(0, 'left'), jump: mv(60, 'jump'), jumpMiss: mv(0, 'jump') };
  return out; });
chk(R.air.every(([l, c, w]) => w !== 'lost' && w <= l + 4), '空中按地面技能：留着，落地就放', R.air);
chk(R.cd[0] !== 'no' && R.cd[0] <= 14 && R.cd[1] === 'no', '冷却剩 0.2 秒时按：到点就放；剩 1 秒时按不会偷偷放出来', R.cd);
chk(R.cmd.every(x => x[1] === R.cmdSkill[1]), `后摇里提前搓「${R.cmdSkill[2]}」：放出来的就是它`, [R.cmd, R.cmdSkill]);
chk(R.slam.hit && R.slam.into === 'upslash' && R.slam.next < R.slam.dur + 2 && R.slam.next < R.slamMiss.next, '崩山击点按打中后能接招，放空照旧要等收招', [R.slam, R.slamMiss]);
chk(R.rip.hit && R.rip.into === 'upslash', '裂波斩把人扔出去以后能接招', R.rip);
chk(!R.flash[0] && !R.flash[1] && R.flash[2] === 'triple', '接招中间不闪站姿', R.flash);
chk(R.move.hit[0] < R.move.miss[0] && R.move.jump[0] < R.move.jumpMiss[0] && R.move.jump[1] === 'jump', '打中后的后摇能走、能跳；放空不行', R.move);
const errs = logs.filter(l => l.type === 'pageerror' || l.type === 'error'); chk(!errs.length, '无报错', errs.slice(0, 3));
await browser.close(); console.log(bad.length ? `\n${bad.length} 项失败` : '\n全部通过'); process.exit(bad.length ? 1 : 0);
