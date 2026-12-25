// 手感规则的单测（docs/OFFICIAL_FRAMES.md）：起跳准备不残留、跳攻不改弧线、后跳不带纵深、空中命中直接改竖直速度、普攻不震屏、连突刺 / 刷图连段不断、起手技打中后的完整时间轴、刷图普攻伤害补偿只算普攻而且每秒伤害和改前持平
// 用法：WEB=1 node test/feel_rules.mjs
import { launch, URL_BASE } from './lib.mjs';
const { browser, page, logs } = await launch({ width: 640, height: 360 });
await page.goto(`${URL_BASE}?test&mute&cls=sword&mobs=0&fighter=1&priest=1`);
await page.waitForFunction(() => window.__READY, null, { timeout: 180000 });
const R = await page.evaluate(async () => {
  await loadBundles([...openClasses().map(c => 'spr:' + c), 'spr:goblin']); game.paused = true; window.toastMsg = () => {}; const out = {};
  Math.random = (() => { let s = 5; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  let p, d; const run = n => { for (let i = 0; i < n; i++) step(1 / 60); };
  const setup = (cls, job, wt, asp = 0, dist = 50) => {
    for (const e of ents) e.remove = true; ents.length = 0; projs.length = 0; clearAllSummons(); game.job = job; const kit = aiKit(cls, job, 60); kit.wtype = wt;
    p = makePlayer(cls, { kit }); const W = WTYPES[wt] || {}; Object.assign(p, { hpMax: 1e9, hp: 1e9, mpMax: 1e6, mp: 1e6, atk: 1000, matk: 1000, indep: 1000, def: 0, mdef: 0, crit: 0, mcrit: 0, critDmg: 1.5, lvl: 60, team: 'p', aspd: 1 + (W.aspd || 0) + asp, cspd: 1, mspd: 1, x: 500, y: 100, face: 1 });
    p.baseStats = { atk: 1000, speed: p.speed, runSpeed: p.runSpeed }; p.pad = new Pad(); p.keys = {}; p.taps = []; p.control = (e, dt) => { for (const k in e.keys) if (e.keys[k]) e.pad.hold(k); for (const k of e.taps) e.pad.tap(k); e.taps = []; e.pad.frame(game.t); playerControl(e, dt); };
    d = new Ent({ team: 'e', x: 500 + dist, y: 100, face: -1, w: 16, d: 14, h: 100, hp: 1e12, weight: 1, name: 'dummy', clips: HUMAN_CLIPS, model: { draw() {} } }); d.hpMax = 1e12; d.def = 0; d.control = null; ents.push(p, d); run(40); };
  // 起跳准备：6 帧离地、落地蹲 4 帧；被打 / 死亡 / 缠住都不会过后自己跳起来
  setup('sword', null, 'katana'); p.taps = ['jump']; let n = 0; while (p.z <= 0 && n < 30) { run(1); n++; } let up = 0, top = 0; while (p.z > 0 && up < 120) { run(1); up++; top = Math.max(top, p.z); } let land = 0; while (p.clipName === 'land' && land < 30) { run(1); land++; } out.jump = { prep: n - 1, air: up, top: Math.round(top), land };
  const left = f => { setup('sword', null, 'katana'); p.taps = ['jump']; run(2); if (!(p.jumpPrep > 0)) return -2; f(); if (p.jumpPrep > 0) return -1; run(2); p.dead = false; p.hp = p.hpMax; p.interrupt(); p.setState('idle'); for (const k in p.status) delete p.status[k]; let z = 0; for (let i = 0; i < 20; i++) { run(1); z = Math.max(z, p.z); } return Math.round(z); };
  out.prepLeft = { hit: left(() => applyHit(d, p, { dmg: 0.001, stun: 0.3, sure: true })), dead: left(() => { p.dead = true; p.setState('dead'); }), room: left(() => clearCombatCarry(p)) };
  setup('sword', null, 'katana'); p.taps = ['jump']; run(2); addStatus(p, 'bind', 2, { src: d, force: true }); let bz = 0; for (let i = 0; i < 15; i++) { run(1); bz = Math.max(bz, p.z); } out.bind = Math.round(bz);
  // 跳攻：弧线和普通跳跃一样，挥出的姿势保持到落地
  out.jatk = {}; for (const [c, w] of [['sword', 'katana'], ['fighter', 'knuckle'], ['mage', 'rod'], ['priest', 'cross']]) { setup(c, null, w, 0.6, 900); p.taps = ['jump']; run(9); p.taps = ['attack']; let h = 0, a = 0, pose = 0; while (p.z > 0 && a < 90) { run(1); a++; h = Math.max(h, p.z); if (p.st === 'jump' && !p.airPose) pose++; } out.jatk[c] = [Math.round(h), a, pose]; }
  // 后跳：先按 ↓ 再按 C，不往纵深漂
  setup('sword', null, 'katana', 0, 900); p.keys = { down: 1 }; run(2); const y0 = p.y, x0 = p.x; p.taps = ['jump']; run(2); p.keys = {}; run(30); out.back = { dx: Math.round(p.x - x0), dy: Math.round(p.y - y0) };
  // airV：不管原来往上还是往下，都改成这一下自己的速度
  out.airV = [600, 100, -500].map(v => { setup('sword', null, 'katana'); d.setState('air'); d.z = 60; d.vz = v; p.act = null; applyHit(p, d, { dmg: 0.001, airV: 280, sure: true, box: [0, 90, 30, 0, 100], knock: 50 }); return Math.round(d.vz); });
  // 普攻不震屏
  out.shake = {}; for (const [c, j, w] of [['sword', null, 'club'], ['sword', null, 'greatsword'], ['gun', 'launcher', 'handcannon'], ['fighter', null, 'gauntlet'], ['priest', null, 'cross']]) { setup(c, j, w); cam.shake = 0; let m = 0; p.keys = { attack: 1 }; for (let i = 0; i < 160; i++) { run(1); m = Math.max(m, cam.shake); d.x = 550; d.z = 0; } out.shake[c + ':' + w] = m; }
  // 连突刺：各种武器都打满 5 刺 + 收尾
  out.dash2 = {}; for (const w of ['katana', 'lightsaber', 'greatsword', 'club', 'shortsword']) { setup('sword', null, w, 0.6); let c = 0; const a0 = addNumber; addNumber = () => { c++; }; p.doAct(p.acts.dash2); for (let i = 0; i < 70; i++) { d.superArmor = 9; d.x = p.x + 50; run(1); } addNumber = a0; out.dash2[w] = c; }
  // 刷图：按住 X 打站着的普通怪，中途它一直缓不过来
  out.gap = {}; for (const [c, w, j] of [['fighter', 'claw'], ['fighter', 'knuckle'], ['sword', 'greatsword'], ['sword', 'club'], ['priest', 'cross'], ['mage', 'staff'], ['gun', 'handcannon', 'launcher']]) { setup(c, j || null, w); p.keys = { attack: 1 }; let free = 0, k = 0; while (!d.cmb.hits && k++ < 60) run(1); const last = () => c === 'gun' ? d.cmb.hits >= 2 : p.act && p.act.basic && !p.act.next && p.hitsDone.size; for (let i = 0; i < 160 && !last(); i++) { run(1); d.x = p.x + 50; if (d.st === 'idle') free++; } out.gap[c + ':' + w] = free; }
  // 里鬼连按技能键：一轮打完之前对手缓不过来
  for (const w of ['katana', 'lightsaber', 'shortsword', 'club', 'greatsword']) { setup('sword', 'blade', w, -0.1); p.kit.bar[0] = 'rikiken'; let free = 0, hit = false, last = null; for (let i = 0; i < 300; i++) { if (i % 4 === 0) p.taps = ['s0']; run(1); d.x = p.x + 50; d.z = 0; if (p.act && p.act !== last) { if (p.act.name === 'rk1' && last) break; last = p.act; } if (d.cmb.hits) hit = true; if (hit && d.st === 'idle') free++; } out.gap['rk:' + w] = free; }
  // 按住 X 从 50 像素开始打，不挪目标：每一段都打得到（被自己推远了也够得着）
  out.chain = {}; for (const c of openClasses()) for (const j of [null, ...openJobs(c)]) { if (c === 'gun' && j !== 'paramedic') continue; setup(c, j, duelWtype(c, j, null)); if (j === 'monk') { castSkill(p, 'pi_will'); run(60); p.act = null; p.setState('idle'); d.setState('idle'); d.vx = 0; p.x = 500; d.x = 550; resetCmb(d); }
    let want = 0, a = p.acts.atk1; if (/^shot/.test(a.name)) continue; while (a && want < 9) { want++; const nx = typeof a.next === 'function' ? a.next(p) : a.next; a = nx && p.acts[nx]; } p.keys = { attack: 1 }; const got = new Set(); let last = null, first = 0; const a0 = addNumber; addNumber = () => { if (p.act) got.add(p.act.name); };
    for (let i = 0; i < 260; i++) { run(1); if (p.act && p.act !== last) { last = p.act; if (p.act.name === 'atk1' && first++) break; } } addNumber = a0; const n = [...got].filter(k => /^atk/.test(k)).length; if (n < want) out.chain[c + ':' + (j || '')] = [...got].join() + '/' + want; }
  // 空之连刃：最慢的武器也能打满三斩
  out.aircut = {}; for (const w of ['greatsword', 'club', 'shortsword', 'katana', 'lightsaber']) { setup('sword', null, w); p.taps = ['jump']; run(9); const got = new Set(), a0 = addNumber; addNumber = () => { if (p.act) got.add(p.act.name); }; p.keys = { attack: 1 }; for (let i = 0; i < 160 && p.z > 0; i++) { d.superArmor = 9; d.x = p.x + 45; run(1); } addNumber = a0; out.aircut[w] = got.size; }
  // 补偿只给普攻：召唤物的伤害不看主人正在做什么；决斗里不补
  const one = f => { let v = 0; const a0 = addNumber; addNumber = n => { v = n; }; f(); addNumber = a0; return v; };
  const S = { owner: null, x: 540, y: 100, face: 1, mul: 1, sdef: { type: 'phys' } };
  setup('sword', 'soulbender', 'shortsword'); S.owner = p; Math.random = () => 0.5; const idle = one(() => summonHit(S, d, { dmg: 1, sure: true })); p.doAct(p.acts.atk1); out.summon = [idle, one(() => summonHit(S, d, { dmg: 1, sure: true })), one(() => applyHit(p, d, { dmg: 1, sure: true, box: [0, 90, 30, 0, 100] })), BASIC_PVE.sword / SKILL_PVE];
  // 起手技贴身打中的完整时间轴（帧，从出招第一帧数起）：[每一下命中, 第一次位移, 回到能动]
  Math.random = () => 0.5;
  const line = (cls, job, w, id, dist, asp = 0, mash = 0) => {
    setup(cls, job, w, 0, dist); p.kit.bar[0] = id; p.aspd = 1 + asp; const hits = []; let f = 0, n0 = null, x = 0, mv = null, end = null, shots = 0; const a0 = addNumber; addNumber = () => hits.push(f); p.taps = ['s0'];
    for (; f < 150; f++) { if (mash && f % mash === 0) p.taps = ['s0']; run(1); if (p.act && p.act.shots) shots = p.act.shots; if (n0 === null && p.act) { n0 = f; x = p.x; } if (mv === null && Math.abs(p.x - x) > 2) mv = f - n0; if (n0 !== null && p.st !== 'act') { end = f - n0; if (!mash) break; } }
    addNumber = a0; return [[...new Set(hits.map(h => h - n0))], mv, end, shots]; };
  out.line = { ghost: line('sword', null, 'katana', 'ghost', 50), cross: line('sword', null, 'katana', 'cross', 50), upslash: line('sword', null, 'katana', 'upslash', 50), knee: line('fighter', null, 'knuckle', 'f_knee', 45), low: line('fighter', null, 'knuckle', 'f_lowkick', 50), lowG: line('fighter', 'grappler', 'gauntlet', 'f_lowkick', 50), bbq: line('gun', 'ranger', 'revolver', 'g_bbq', 45), slide: line('gun', null, 'revolver', 'g_slide', 110),
    rkK: line('sword', 'blade', 'katana', 'rikiken', 50, 1.68 / PVE_ASPD - 1, 4), rkL: line('sword', 'blade', 'lightsaber', 'rikiken', 50, 1.7 / PVE_ASPD - 1, 4), rkG: line('sword', 'blade', 'greatsword', 'rikiken', 50, 1.53 / PVE_ASPD - 1, 4) };
  // 每秒伤害和改前（7d0378a5）比
  Math.random = (() => { let s = 5; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  const BASE = { 'gun::revolver': 3553, 'gun::autopistol': 3505, 'gun::rifle': 3859, 'gun::handcannon': 2693, 'gun::bowgun': 2732, 'gun:launcher:revolver': 6351, 'sword::katana': 3661, 'sword::greatsword': 2726, 'sword::shortsword': 3200, 'fighter::knuckle': 3676, 'fighter::claw': 3661, 'fighter::gauntlet': 2900, 'priest::cross': 2514, 'priest:exorcist:battleaxe': 3753, 'priest:monk:totem': 5165, 'mage::staff': 2360, 'mage:battlemage:spear': 5933 };
  out.dps = {}; for (const k in BASE) { const [c, j, w] = k.split(':'); setup(c, j || null, w); p.keys = { attack: 1 }; const h0 = d.hp; for (let i = 0; i < 720; i++) { run(1); Object.assign(d, { x: 550, y: 100, z: 0, vz: 0, vx: 0, act: null, invul: 0 }); if (d.st !== 'idle') d.setState('idle'); resetCmb(d); p.x = 500; } out.dps[k] = +((h0 - d.hp) / 12 / BASE[k]).toFixed(2); }
  return out;
});
let bad = 0; const ok = (c, name, info) => { if (!c) bad++; console.log((c ? '✓ ' : '✗ ') + name + (c ? '' : '  ' + JSON.stringify(info))); };
ok(R.jump.prep === 6 && Math.abs(R.jump.air - 52) <= 2 && Math.abs(R.jump.top - 124) <= 4 && R.jump.land === 4, '起跳前蹲 6 帧、滞空 52 帧、最高 1.2 个身高、落地蹲 4 帧', R.jump);
ok(Object.values(R.prepLeft).every(z => z === 0), '蹲着准备起跳时被打 / 死亡 / 换房：过后不会自己跳起来', R.prepLeft);
ok(R.bind === 0, '准备起跳时被缠住：跳不起来', R.bind);
ok(Object.values(R.jatk).every(([h, a, pose]) => Math.abs(h - 124) <= 4 && a <= 54 && pose <= 3), '跳攻不改变跳跃弧线，挥出姿势保持到落地', R.jatk);
ok(R.back.dy === 0 && R.back.dx < -95 && R.back.dx > -135, '后跳直直往后退，不带走路的纵深速度', R.back);
ok(R.airV.every(v => v === 280), '空中命中：竖直速度直接改成这一招的固定值', R.airV);
ok(Object.values(R.shake).every(v => v === 0), '普攻打中不震屏', R.shake);
ok(Object.values(R.dash2).every(v => v === 6), '连突刺：各种武器都打满 6 下', R.dash2);
ok(Object.values(R.gap).every(v => v === 0), '刷图：普攻连段中间对手缓不过来', R.gap);
ok(R.summon[0] === R.summon[1] && Math.abs(R.summon[2] / R.summon[0] - R.summon[3]) < 0.01, '刷图的普攻补偿和技能补偿分开算，召唤物不跟着主人的普攻变', R.summon);
ok(!Object.keys(R.chain).length, '每个转职按住 X，普攻每一段都打得到', R.chain);
ok(Object.values(R.aircut).every(v => v === 3), '空之连刃：各种武器都打满三斩', R.aircut);
const L = R.line, nf = (v, want, tol = 3) => v !== null && v !== undefined && Math.abs(v - want) <= tol, seq = (h, W, tol = 3) => W.every((w, i) => nf(h[i], w, tol));
ok(L.ghost[0].length === 2 && seq(L.ghost[0], [7, 18]) && nf(L.ghost[2], 45), '鬼斩：第 7、18 帧两下，45 帧收招', L.ghost);
ok(L.cross[0].length === 3 && seq(L.cross[0], [5, 19, 33]) && nf(L.cross[2], 42), '十字斩：第 5、19、33 帧三下，42 帧收招', L.cross);
ok(seq(L.upslash[0], [8]) && nf(L.upslash[2], 30), '上挑：第 8 帧命中，30 帧收招', L.upslash);
ok(L.knee[0].length === 4 && nf(L.knee[0][0], 5) && nf(L.knee[0].at(-1), 26) && nf(L.knee[2], 40), '膝击：第 5 帧抓住，21 帧后挑起，40 帧收招', L.knee);
ok(seq(L.low[0], [5]) && nf(L.low[2], 15) && seq(L.lowG[0], [10]), '下段踢：第 5 帧命中、15 帧收招；柔道家第 10 帧', [L.low, L.lowG]);
ok(seq(L.bbq[0], [18, 28]) && nf(L.bbq[2], 97) && L.bbq[3] === 10, 'BBQ：第 18 帧抓住，28 帧开第一枪、打满 10 发，97 帧收招', L.bbq);
ok(nf(L.slide[1], 10) && nf(L.slide[2], 48), '浮空铲：第 10 帧才滑出去，48 帧收招', L.slide);
const gaps = (h, n) => h.filter((_, i) => i % 2 === 0).slice(0, n).map((v, i, a) => v - a[i - 1]).slice(1);
ok(L.rkK[0].length >= 8 && L.rkL[0].length >= 6 && L.rkG[0].length >= 2 && gaps(L.rkK[0], 4).every(g => nf(g, 17)) && nf(L.rkK[0][1] - L.rkK[0][0], 4, 1) && gaps(L.rkL[0], 3).every(g => nf(g, 16)) && nf(L.rkG[0][1] - L.rkG[0][0], 32), '里·鬼剑术：太刀每刀隔 17 帧、光剑 16 帧、巨剑 32 帧，一刀两下隔 4 帧', [L.rkK, L.rkL, L.rkG]);
ok(Object.values(R.dps).every(v => v > 0.85 && v < 1.15), '刷图普攻每秒伤害和改前相差 15% 以内', R.dps);
const errs = logs.filter(l => l.type === 'pageerror'); ok(!errs.length, '页面没有报错', errs.slice(0, 3));
await browser.close(); console.log(bad ? `✗ ${bad} 项失败` : '全部通过'); process.exit(bad ? 1 : 0);
