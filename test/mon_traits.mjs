// 小怪特色 + 地图特色（docs/MONSTER_TRAITS.md）：数据体检、每种小怪每一招都能放、13 种特性和 15 类房间规则真的生效、每张图能清完房。用法：node test/mon_traits.mjs [data,natural,skills,traits,edge,rules,maps]
import { launch, URL_BASE } from './lib.mjs';
const parts = (process.argv[2] || 'data,natural,skills,traits,edge,rules,maps').split(','), only = process.env.ONLY ? process.env.ONLY.split(',') : null;
let fail = 0; const check = (ok, msg) => { if (!ok) { fail++; console.log('✗', msg); } else if (process.env.V) console.log('✓', msg); return ok; };
const { browser, page, logs } = await launch({ width: 960, height: 540 });
await page.goto(URL_BASE + '?test&mute&fresh&cls=sword&lv=60&mon=msLab'); await page.waitForFunction(() => window.__READY, null, { timeout: 60000 });
await page.evaluate(() => {
  game.paused = true;   // 画面循环停掉，测试自己一步步推
  const rnd0 = mulberry(7); Math.random = rnd0;
  window.T = {
    steps: 0, run(n, f) { for (let i = 0; i < n; i++) { T.steps++; const p = game.player; if (!T.mortal) { p.hp = p.hpMax; p.dead = false; if (game.dungeon && game.dungeon.state === 'dead') game.dungeon.state = 'play'; } step(1 / 60); if (f && f(i)) return true; } return false; },
    clear() { for (let i = ents.length - 1; i >= 0; i--) if (ents[i].team === 'e') ents.splice(i, 1); groundFx.length = 0; projs.length = 0; fxList.length = 0; game.timers.length = 0; msRoomReset(); MT_CORPSES.length = 0; MT_HOLD_T = 0; game.cutin = null; game.timeStop = 0; game.slowmo = false; const p = game.player; if (p.heldBy) releaseHeld(p); if (p.act) p.endAct(); p.x = 400; p.y = 100; p.z = 0; p.vx = p.vy = p.vz = 0; p.status = {}; p.invul = 0; p.setState('idle'); },
    mon(kind, x = 520, y = 100, o = {}) { const m = spawnMonster(kind, x, y, { lvl: MON[kind].lvl, ...o }); m.invul = 0; m.z = 0; m.setState('idle'); return m; },
    hit(t, h = {}, src) { t.invul = 0; return applyHit(game.player, t, { dmg: 1, sure: true, knock: 0, stun: 0.05, hs: 0, ...h }, { proj: true, ...(src ? { src: { x: src, y: t.y, z: 0, face: src < t.x ? 1 : -1 } } : {}) }); },
    errs() { const L = frameErrs.map(e => e.where + ': ' + e.msg + ' ' + (e.stack.split('\n')[1] || '').trim()); frameErrs.length = 0; return L; },
    enter(id, seed = 5) { const D = new Dungeon(DUNGEONS[id], 0, { seed }); D.start(); game.paused = true; const real = () => (D.roomRule || ANC.rooms[id]) && ents.some(e => e.team === 'e' && !rrProp(e)); if (!real()) for (const r of D.layout.rooms) { if (r === D.room || r.type === 'boss') continue; D.enter(r, null); if (real()) break; } return D; },   // 起点是准备房（没有怪）就换到第一个有怪的房间
  };
});
/* ---------------- 数据 ---------------- */
if (parts.includes('data')) {
  const R = await page.evaluate(() => {
    const E = [], uses = {}, maps = {}, N = { mon: 0, map: 0, skip: [] };
    for (const [k, I] of Object.entries(MON_IDENTITY)) { const D = MON[k]; if (!D) { E.push('没有这种怪 ' + k); continue; } if (D.boss_ || D.msKit || D.msObj || D.coward) { N.skip.push(k); continue; } N.mon++;
      if (!D.msTraits || !D.attacks.length) E.push(k + ' 没装上招式'); for (const t of Object.keys(I.t)) if (!MS_TRAIT_HOOKS[t] && !['sa', 'immune', 'onDeath', 'explode', 'regen', 'reflect', 'bond', 'weakenOnAllyDeath'].includes(t)) E.push(k + ' 特性没人认 ' + t);
      for (const q of [...I.s.flatMap(s => [s, ...(s.steps || [])]).filter(s => ['summon', 'tether', 'plant'].includes(s.use)).map(s => s.kind || 'msPlant'), ...['splitDeath', 'spawnOnHit'].map(t => I.t[t] && I.t[t].kind).filter(Boolean)]) if (!MON[q]) E.push(k + ' 引用了不存在的 ' + q); for (const A of D.attacks) if (!D.clips[A.clip] && !BEAST_CLIPS[A.clip]) E.push(k + ' 动作不存在 ' + A.clip); for (const s of I.s) uses[s.use] = (uses[s.use] || 0) + 1; }
    for (const [id, G] of Object.entries(MAP_IDENTITY)) { const D = DUNGEONS[id]; if (!D) { E.push('没有这张图 ' + id); continue; } N.map++; if (!D.roomRule) { if (!ANC.rooms[id] && genLayout(D, 11).rooms.some(r => r.type !== 'boss' && !(r.spec && r.spec.prep))) E.push(id + ' 没有装上规则'); continue; } if (!ROOM_RULES[D.roomRule.kind]) E.push(id + ' 规则不存在'); maps[D.roomRule.kind] = (maps[D.roomRule.kind] || 0) + 1;
      const L = D.mobs.filter(m => m[1] > 0); if (L.length < 2) E.push(id + ' 怪表太少'); const sig = new Map(); for (const [k] of L) { const I = MON_IDENTITY[k]; if (!I) { if (!MON[k].msObj) E.push(id + ' ' + k + ' 没有特色设计'); continue; } const s = JSON.stringify([I.s.map(x => x.use + (x.mode || x.shape || '')), Object.keys(I.t)]); if (sig.has(s)) E.push(id + ' 里 ' + k + ' 和 ' + sig.get(s) + ' 招式特性一样 ' + s); sig.set(s, k); } }
    for (const D of Object.values(DUNGEONS)) if (D.roomRule && D.roomRule.kind) { const rooms = genLayout(D, 11).rooms.filter(r => !(r.spec && r.spec.prep) && dungeonRoomRule(D, r)); if (!rooms.length) E.push(D.id + ' 配了规则「' + D.roomRule.label + '」，但没有能跑它的房间'); }
    const noRule = Object.values(DUNGEONS).filter(D => !D.roomRule && !D.town).map(D => D.id), all = new Map(); for (const [k, I] of Object.entries(MON_IDENTITY)) { const s = JSON.stringify([I.s.map(({ dmg, cd, w, say, col, ...x }) => x), I.t]); if (all.has(s)) E.push('两种怪完全一样 ' + k + ' = ' + all.get(s)); all.set(s, k); }
    // 任务要打的怪，指定的图里（或任意一张图里）得刷得出来
    const inMap = (id, k) => { const D = DUNGEONS[id]; if (!D) return true; const S = new Set(); const add = q => { if (!MON[q] || S.has(q)) return; S.add(q); (MON[q].summons || []).forEach(add); }; D.mobs.filter(m => m[1] > 0).forEach(m => add(m[0])); for (const q of [D.elite, D.boss && D.boss.kind, D.bossAlt && D.bossAlt.kind, D.preBoss && D.preBoss.kind]) if (q) add(q); const F = JSON.stringify(D.fixed || '') + (ANC.rooms[id] ? Object.values(ANC.rooms[id]).map(r => [r.start, r.update].join('').replace(/'/g, '"')).join('') : ''); return S.has(k) || F.includes('"' + k + '"'); };
    for (const [qid, Q] of Object.entries(QUESTS)) for (const g of [].concat(Q.goals || Q.goal || Q.need || [])) { const k = g.type === 'kill' ? g.kind : g.type === 'collect' ? g.from : null; if (!k || g.boss) continue; const K = [].concat(k).filter(q => MON[q]), ds = g.dungeon && g.dungeon !== 'any' ? [].concat(g.dungeon).filter(d => DUNGEONS[d]) : Object.keys(DUNGEONS); if (K.length && !ds.some(d => K.some(q => inMap(d, q)))) E.push('任务 ' + qid + ' 要打 ' + K + '，' + (g.dungeon || '所有图') + ' 刷不出来'); }
    return { E, uses, maps, N, noRule, q: Object.entries(QUESTS).slice(0, 2) };
  });
  for (const e of R.E) check(false, e); console.log('数据：' + R.N.mon + ' 种怪、' + R.N.map + ' 张图；领主套件不动 ' + R.N.skip.length + ' 种（' + R.N.skip.join(' ') + '）；没有规则的图 ' + R.noRule.join(' ')); console.log('招式用量', JSON.stringify(R.uses)); console.log('规则分布', JSON.stringify(R.maps)); if (process.env.V) console.log(JSON.stringify(R.q).slice(0, 900));
}
/* ---------------- 自然选招：不靠 monForceSkill，每一招的条件在某种正常场面里都要能成立 ---------------- */
if (parts.includes('natural')) {
  const R = await page.evaluate(() => {
    const E = [], N = { skills: 0, kinds: 0, use: {} }; game.mtNoDisguise = true;
    for (const [k, I] of Object.entries(MON_IDENTITY)) {
      const D = MON[k]; if (!D || D.boss_ || D.msKit || D.msObj || D.coward) continue; N.kinds++;
      const L = D.attacks.filter(A => A.ms && !(Array.isArray(A.p.hp) && A.p.hp[0] > 1)), ok = new Set();   // hp [2,3] = 只由十夫长点名触发
      for (const [hp, ally, corpse] of [[1, 0, 0], [1, 1, 0], [0.2, 0, 0], [0.2, 1, 0], [0.6, 1, 0], [1, 1, 1], [0.2, 1, 1]]) {
        T.clear(); const m = T.mon(k); m.hp = Math.round(m.hpMax * hp);
        if (ally) for (const [q, x] of [[k, 600], ['msLab', 460]]) { const o = T.mon(q, x); o.hp = Math.round(o.hpMax * (ally && hp < 1 ? 0.4 : 1)); }
        if (corpse) { const o = T.mon('msLab', 560); o.hp = 1; T.hit(o, { dmg: 50 }); }
        for (const A of L) if (!A.cond || A.cond(m)) ok.add(A);
        if (ok.size === L.length) break;
      }
      for (const A of L) { N.skills++; if (ok.has(A)) N.use[A.ms] = (N.use[A.ms] || 0) + 1; else E.push(k + ' 的 ' + A.ms + ' 在任何场面都选不到'); if (!Array.isArray(A.cd) || A.cd.length !== 2) E.push(k + ' 的 ' + A.ms + ' 冷却不是区间 ' + A.cd); }
    }
    // 真的放着打一会儿：tether / raise / plant 要自己用出来
    const cast = {}; for (const use of ['tether', 'raise', 'plant']) { const k = Object.keys(MON_IDENTITY).find(k => MON[k] && !MON[k].boss_ && !MON[k].msKit && !MON[k].msObj && MON_IDENTITY[k].s.some(s => s.use === use)); T.clear(); const c0 = MS_STATS.cast[use] || 0; for (let i = 0; i < 2; i++) T.mon(k, 560 + i * 60); T.run(60 * 40, i => { if (use === 'raise' && i % 240 === 0) { const o = T.mon('msLab', 600); o.hp = 1; T.hit(o, { dmg: 50 }); } return (MS_STATS.cast[use] || 0) > c0; }); cast[use] = [k, (MS_STATS.cast[use] || 0) - c0]; }
    game.mtNoDisguise = false; T.clear(); return { E, N, cast, errs: T.errs() };
  });
  for (const e of R.E) check(false, e); console.log('自然选招：' + R.N.kinds + ' 种怪 ' + R.N.skills + ' 招', JSON.stringify(R.N.use), '实际放出来', JSON.stringify(R.cast));
  for (const [u, [k, n]] of Object.entries(R.cast)) check(n > 0, u + '（' + k + '）40 秒里自己没放出来'); check(!R.errs.length, '自然选招报错 ' + R.errs.slice(0, 3).join('；'));
}
/* ---------------- 每种怪每一招 ---------------- */
if (parts.includes('skills')) {
  const kinds = (await page.evaluate(() => Object.keys(MON_IDENTITY).filter(k => MON[k] && !MON[k].boss_ && !MON[k].msKit && !MON[k].msObj && !MON[k].coward))).filter(k => !only || only.includes(k)); let n = 0;
  for (const k of kinds) {
    const R = await page.evaluate(k => { const D = MON[k], out = []; game.mtNoDisguise = true;
      for (let i = 0; i < D.attacks.length; i++) { const A = D.attacks[i]; if (A.cond && !A.ms && !MON_IDENTITY[k].s.length) continue; if (!A.ms) continue; T.clear(); let m; try { m = T.mon(k); } catch (e) { out.push('刷不出来 ' + e.message); break; } if (m.msDisg) mtDisgOff(m); m.aiCd = 99; T.run(4); const c0 = { ...MS_STATS.cast }; try { monForceSkill(m, i); m.aiCd = 99; T.run(200, () => { if (!m.act) m.aiCd = 99; return false; }); } catch (e) { out.push(A.ms + ' 抛错 ' + e.message + ' ' + (e.stack || '').split('\n')[1]); } if (!(MS_STATS.cast[A.ms] > (c0[A.ms] || 0))) out.push(A.ms + ' 没放出来'); if (!isFinite(m.x + m.y + m.hp)) out.push(A.ms + ' 数值坏了'); }
      // 再放着打 6 秒（特性、AI、死亡反应），最后打死
      T.clear(); game.mtNoDisguise = false; try { const L = [T.mon(k), T.mon(k, 640, 60)]; T.run(360); for (const m of L) if (!m.dead && !m.remove) { if (m.msDisg) T.hit(m); T.run(20); for (let j = 0; j < 400 && !m.dead && !m.remove; j++) { T.hit(m, { dmg: 60, launch: j % 5 ? 0 : 300 }, j % 2 ? m.x - 60 : m.x + 60); T.run(2); } if (!m.dead && !m.remove) out.push('打不死 hp ' + Math.round(m.hp) + '/' + m.hpMax); } T.run(330); } catch (e) { out.push('实战抛错 ' + e.message + ' ' + (e.stack || '').split('\n')[1]); }
      return out.concat(T.errs()); }, k);
    n++; check(!R.length, k + '：' + R.slice(0, 4).join('；'));
  }
  console.log('逐招播放：' + n + ' 种怪；' + JSON.stringify(await page.evaluate(() => ({ 模拟秒数: Math.round(T.steps / 60), 出招次数: Object.values(MS_STATS.cast).reduce((a, b) => a + b, 0), 特性触发: MS_STATS.mech }))));
}
/* ---------------- 特性 ---------------- */
if (parts.includes('traits')) {
  const R = await page.evaluate(() => {
    const out = {}, S = () => ({ ...MS_STATS.mech }), inc = (a, k) => (MS_STATS.mech[k] || 0) - (a[k] || 0);
    const lab = (traits, skills = [{ use: 'swipe' }]) => { const D = MON.mtTest = { ...MON.msLab, name: '测试', msTraits: traits, msAll: [], msKind: 'mtTest' }; D.attacks = skills.map(s => monSkill(s, D)); msTraitPrecompile(D); T.clear(); return D; };
    let s, m, o;
    lab({ frontShield: {} }); m = T.mon('mtTest'); m.aiCd = 99; m.face = -1; m.mtShield.face = -1; T.run(2); s = m.hp; T.hit(m, { dmg: 3 }, m.x - 50); const f = s - m.hp; m.hp = m.hpMax; game.player.x = m.x + 60; T.hit(m, { dmg: 3 }, m.x + 50); out.shield = { front: f, back: m.hpMax - m.hp, up: m.mtShield.up, stun: !!(m.status && m.status.stun) };
    lab({ rebuild: { delay: 2, hp: 0.5, hits: 3 } }); m = T.mon('mtTest'); m.hp = 1; T.hit(m, { dmg: 50 }); T.run(30); o = ents.find(e => e.kind === 'mtRubble'); out.rebuild = { rubble: !!o }; T.run(140); out.rebuild.back = ents.filter(e => e.kind === 'mtTest' && !e.dead).length; T.clear(); m = T.mon('mtTest'); m.hp = 1; T.hit(m, { dmg: 50 }); T.run(10); o = ents.find(e => e.kind === 'mtRubble'); for (let i = 0; i < 3; i++) { T.hit(o); T.run(4); } T.run(200); out.rebuild.broken = ents.filter(e => e.kind === 'mtTest' && !e.dead).length;
    lab({ splitDeath: { n: 2, hp: 0.3 } }); m = T.mon('mtTest'); m.hp = 1; T.hit(m, { dmg: 50 }); T.run(60); let L = ents.filter(e => e.kind === 'mtTest' && !e.dead); out.split = { n: L.length, hp: +(L[0] ? L[0].hpMax / m.hpMax : 0).toFixed(2) }; for (const k of L) { k.hp = 1; T.hit(k, { dmg: 50 }); } T.run(90); out.split.again = ents.filter(e => e.kind === 'mtTest' && !e.dead).length;
    lab({ bond: { with: 'same', react: 'rage', r: 300 } }); m = T.mon('mtTest'); o = T.mon('mtTest', 600); m.aiCd = o.aiCd = 99; s = o.atk; m.hp = 1; T.hit(m, { dmg: 50 }); T.run(60); out.bond = +(o.atk / s).toFixed(2);
    lab({ aura: { kind: 'rage', r: 200, amt: 0.25 } }); m = T.mon('mtTest'); o = T.mon('msLab', 600); m.aiCd = o.aiCd = 99; s = o.atk; T.run(40); out.aura = { on: +(o.atk / s).toFixed(2) }; m.hp = 1; T.hit(m, { dmg: 50 }); T.run(90); out.aura.off = +(o.atk / s).toFixed(2);
    lab({ aura: { kind: 'silence', r: 200, target: 'players' } }); m = T.mon('mtTest', 440); m.aiCd = 99; T.run(40); out.silence = !!(game.player.status && game.player.status.silence);
    lab({ sidestep: { r: 90, dist: 90, cd: 1 } }); m = T.mon('mtTest', 450); m.aiCd = 99; m.mtSide = undefined; s = S(); T.run(160); game.player.face = 1; game.player.doAct({ name: 'x', clip: 'idle', dur: 0.5, hits: [] }); m.x = 450; m.y = 100; T.run(20); out.sidestep = inc(s, 'sidestep');
    lab({ disguise: { as: 'statue', r: 80, then: { use: 'dash', len: 200 } } }); m = T.mon('mtTest', 700); T.run(60); out.disg = { hid: !!m.msDisg, x: Math.round(m.x) }; game.player.x = 640; T.run(60); out.disg.after = !!m.msDisg; T.clear(); m = T.mon('mtTest', 700); T.run(10); T.hit(m); T.run(30); out.disg.hit = !!(m.status && m.status.stun);
    lab({ chain: { with: 'same', r: 260, tick: 0.5, dmg: 0.3 } }); m = T.mon('mtTest', 340); o = T.mon('mtTest', 470); m.aiCd = o.aiCd = 99; m.msIdle = o.msIdle = 'still'; s = S(); T.run(160, () => { game.player.x = 400; game.player.y = 100; game.player.invul = 0; }); out.chain = inc(s, 'chainHit');
    lab({ splitDeath: null, lowHp: { at: 0.4, speed: 1.5 } }); delete MON.mtTest.msTraits.splitDeath; m = T.mon('mtTest'); s = m.speed; m.hp = m.hpMax * 0.3; T.run(5); out.lowHp = +(m.speed / s).toFixed(2);
    lab({}, [{ use: 'raise', cast: 0.3 }, { use: 'steal' }, { use: 'burrow', dur: 0.5 }, { use: 'tether', kind: 'msLab', n: 2 }, { use: 'retreatShot' }]); m = T.mon('mtTest'); o = T.mon('msLab', 560); o.hp = 1; T.hit(o, { dmg: 50 }); T.run(20); m.aiCd = 99; monForceSkill(m, 0); T.run(60); out.raise = ents.filter(e => e.kind === 'msLab' && !e.dead).length;
    T.clear(); m = T.mon('mtTest', 440); m.aiCd = 99; game.gold = 1e6; monForceSkill(m, 1); T.run(50); out.steal = { gold: 1e6 - game.gold, bag: !!m.mtBag }; s = m.x; T.run(60); out.steal.ran = Math.round(Math.abs(m.x - s)); T.run(300); out.steal.gone = !ents.includes(m);
    T.clear(); m = T.mon('mtTest', 560); m.aiCd = 99; monForceSkill(m, 2); let under = false, hitY = false; T.run(200, () => { if (m.mtUnder) under = true; if (game.player.st === 'air' || game.player.st === 'hit' || game.player.st === 'down') hitY = true; game.player.invul = 0; }); out.burrow = { under, hit: hitY, up: !m.mtUnder };
    T.clear(); m = T.mon('mtTest', 560); m.aiCd = 99; monForceSkill(m, 3); T.run(90); L = ents.filter(e => e.kind === 'msLab' && !e.dead); out.tether = { n: L.length }; m.hp = 1; T.hit(m, { dmg: 50 }); T.run(10); out.tether.after = ents.filter(e => e.kind === 'msLab' && !e.dead).length;
    T.clear(); m = T.mon('mtTest', 520); m.aiCd = 99; s = m.x; monForceSkill(m, 4); T.run(80); out.retreat = Math.round(m.x - s); T.clear(); out.errs = T.errs(); return out;
  });
  console.log('特性', JSON.stringify(R));
  check(R.shield.front < R.shield.back * 0.35 && !R.shield.up && R.shield.stun, '正面持盾：正面挡、绕背破'); check(R.rebuild.rubble && R.rebuild.back === 1 && R.rebuild.broken === 0, '残骸重组 / 打碎残骸'); check(R.split.n === 2 && R.split.again === 0, '死后分裂，且不再分裂'); check(R.bond > 1.15, '同伴死亡狂暴'); check(R.aura.on > 1.15 && R.aura.off === 1, '光环加攻 / 携带者死后消失'); check(R.silence, '沉默光环'); check(R.sidestep > 0, '侧闪'); check(R.disg.hid && R.disg.x === 700 && !R.disg.after && R.disg.hit, '伪装：靠近现身、先打晕它'); check(R.chain > 0, '连线伤人'); check(R.lowHp > 1.3, '残血加速'); check(R.raise === 1, '复活同伴'); check(R.steal.gold > 0 && R.steal.gold < 6000 && R.steal.ran > 100 && R.steal.gone, '偷钱逃跑'); check(R.burrow.under && R.burrow.hit && R.burrow.up, '钻地突袭'); check(R.tether.n === 2 && R.tether.after === 0, '控线傀儡'); check(R.retreat > 100, '边打边退'); check(!R.errs.length, '特性报错 ' + R.errs.slice(0, 4).join('；'));
}
/* ---------------- 边角：奖励不能刷、不会卡关、异常真的生效、状态不串场（2026-12-15 审查） ---------------- */
if (parts.includes('edge')) {
  const R = await page.evaluate(() => {
    const out = {}, P = game.player, lab = (traits, skills = [{ use: 'swipe' }], k = 'mtTest') => { const D = MON[k] = { ...MON.msLab, name: '测试', msTraits: traits, msAll: [], msKind: k }; D.attacks = skills.map(s => monSkill(s, D)); msTraitPrecompile(D); T.clear(); return D; };
    const kill = m => { m.hp = 1; T.hit(m, { dmg: 50 }); }; let m, o, s, L;
    // 偷钱：扣的是真钱包，打倒拿回 1.5 倍；衍生怪不偷
    lab({}, [{ use: 'steal' }]); m = T.mon('mtTest', 440); m.aiCd = 99; game.gold = 1e5; save.data.gold = 1e5; drops.length = 0; monForceSkill(m, 0); T.run(40); out.steal = { lost: 1e5 - game.gold, bag: m.mtBag && m.mtBag.amt }; kill(m); out.steal.back = drops.filter(d => d.kind === 'gold').reduce((a, d) => a + d.amount, 0); drops.length = 0;
    T.clear(); m = T.mon('mtTest', 440); m.mtKid = true; game.gold = 1e5; out.steal.kid = m.def_.attacks[0].cond(m); mtStealHit(m, P, { flee: 5, fleeSpeed: 400 }); out.steal.kidLost = 1e5 - game.gold;
    // 胆小哥布林：追上去会自己偷一把
    T.clear(); game.gold = 1e5; m = T.mon('goblinCoward', 420); s = MS_STATS.mech.steal || 0; T.run(60 * 25, () => { if (m.dead || m.remove) return true; if (!m.act && !m.mtBag) { P.x = clamp(m.x - m.face * 30, 30, 1500); P.y = m.y; P.invul = 0; } return (MS_STATS.mech.steal || 0) > s; }); out.coward = (MS_STATS.mech.steal || 0) - s;
    // 弱点：能打死
    lab({ weakTo: { elem: 'fire', mult: 2 } }); m = T.mon('mtTest'); m.hp = 5; T.hit(m, { dmg: 50, elem: 'fire' }); out.weak = { dead: m.dead, hp: m.hp };
    // 怪物命中带的异常真的上身；硬控不能接着来
    T.clear(); lab({}, [{ use: 'swipe', status: 'poison', reach: 80 }, { use: 'swipe', status: 'stun', reach: 80 }]); m = T.mon('mtTest', 450); m.aiCd = 99; P.invul = 0; P.status = {}; monForceSkill(m, 0); T.run(60, () => !!P.status.poison); out.hitStatus = !!P.status.poison; P.status = {}; P.ccFreeT = 0; P.invul = 0; addStatus(P, 'stun', 1, { src: m }); const st1 = P.status.stun && P.status.stun.t; T.run(70); addStatus(P, 'freeze', 1, { src: m }); out.cc = { first: st1, again: !!(P.status && P.status.freeze), force: (addStatus(P, 'freeze', 1, { src: m, force: true }), !!P.status.freeze) }; P.status = {}; P.ccFreeT = 0;
    // 真实伤害：只算一次被击
    T.clear(); P.invul = 0; P.hp = P.hpMax; let hurt = 0; const h0 = game.onPlayerHurt; game.onPlayerHurt = function (...a) { hurt++; return h0.apply(this, a); }; m = T.mon('msLab', 700); m.aiCd = 99; s = P.hp; msTrueHit(m, P, 0.1); out.trueHit = { hurt, lost: +((s - P.hp) / P.hpMax).toFixed(3), st: P.st }; game.onPlayerHurt = h0; T.run(90);
    // 临时狂暴到期只撤自己的倍率
    T.clear(); m = T.mon('msLab', 900); m.aiCd = 99; s = m.speed; msBuff(m, { kind: 'enrage', target: 'self', dur: 1, amt: 0.3 }); m.speed *= 1.3; T.run(70); out.buff = +(m.speed / s).toFixed(2);
    // once：一只怪只放一次
    lab({}, [{ use: 'summon', kind: 'msLab', n: 1, max: 9, once: true }]); m = T.mon('mtTest'); m.aiCd = 99; s = m.def_.attacks[0].cond(m); monForceSkill(m, 0); T.run(90); out.once = [s, m.def_.attacks[0].cond(m)];
    // 定格期间“先别清房”跟着停
    T.clear(); mtHoldRoom(0.5); game.timeStop = 0.9; T.run(54); out.hold = MT_HOLD_T > game.t; game.timeStop = 0; T.run(40); out.holdEnd = MT_HOLD_T > game.t;
    // 衍生怪：不给经验金币、不算击杀
    const dg = T.enter('lorien'); for (const e of ents) if (e.team === 'e') e.remove = true; T.run(2); drops.length = 0; dg.room.cleared = false; dg.waves = [{ n: 1, o: {}, pool: [['goblin', 1]] }]; m = T.mon('knightLight', 600); const G0 = { k: dg.kills, e: dg.expGot }; let ev = 0; const un = bus.on('kill', () => ev++);
    L = msSummon(m, 'msLab', 2); for (const k of L) { k.invul = 0; k.z = 0; k.setState('idle'); kill(k); } out.kid = { kills: dg.kills - G0.k, exp: dg.expGot - G0.e, gold: drops.length, ev }; if (typeof un === 'function') un();
    // 领主倒下连带清场：不再分裂
    lab({ splitDeath: { n: 2, hp: 0.3 } }); m = T.mon('mtTest'); dg.sweeping = true; kill(m); dg.sweeping = false; T.run(60); out.sweep = ents.filter(e => e.kind === 'mtTest' && !e.dead).length; game.dungeon = null;
    // 幼虫吞噬：分裂出来的不参与
    T.clear(); L = []; for (let i = 0; i < 3; i++) { o = T.mon('larva', 600 + i * 8); o.aiCd = 99; o.mtKid = true; L.push(o); } for (let i = 0; i < 400; i++) ancLarvaDevour(1 / 60); out.larva = { alive: L.filter(e => !e.remove).length, adult: ents.filter(e => e.kind === 'adultBug').length };
    // 深渊：火盆 / 石柱不算怪，能进第二轮
    out.abyss = {}; for (const id of ['abyss_timegate', 'abyss_train']) { const D = T.enter(id); const r = D.abyssRoom || D.layout.rooms.find(r => r.type !== 'boss' && r.type !== 'start'); if (D.room !== r) D.enter(r, null); T.run(30); const A = D.abyssRun; if (!A) { out.abyss[id] = '没有深渊柱'; continue; } A.pillar.invul = 0; A.pillar.hp = 1; T.hit(A.pillar, { dmg: 99 }); T.run(60); const r1 = A.round, props = ents.filter(e => rrProp(e) && !e.dead).length; for (let i = 0; i < 40 && A.round === 1; i++) { for (const e of ents.slice()) if (e.team === 'e' && !e.dead && !rrProp(e) && e !== A.block) { e.invul = 0; e.hp = 0; killEnt(e, P, {}); } T.run(30); } out.abyss[id] = { r1, props, round: A.round }; game.dungeon = null; T.clear(); }
    // 伏击 from 天花板 + 打到才触发
    { const D = T.enter('raid_si_day'), Q = D.roomRule; s = Q && Q.sprung; const e = ents.find(e => e.team === 'e' && !rrProp(e)); if (e) T.hit(e, { dmg: 0.1 }); out.dayAmbush = [Q && Q.kind, s, Q && Q.sprung]; game.dungeon = null; T.clear(); }
    // 掩体：贴着掩体的玩家也不中弹
    { const D = T.enter('raid_si_castle' in DUNGEONS && DUNGEONS.heis.roomRule.kind === 'cover' ? 'heis' : Object.values(DUNGEONS).find(D => D.roomRule && D.roomRule.kind === 'cover' && D.roomRule.blocks !== 'beam').id); for (const e of ents) if (e.team === 'e' && e.kind !== 'rrCover') e.remove = true; T.run(1); const C = ents.find(e => e.kind === 'rrCover'); let hit = 0; if (C) { D.waves = [{ n: 1, o: {}, pool: [['goblin', 1]] }]; o = T.mon('msLab', C.x + 300, C.y); o.aiCd = 99; const h1 = game.onPlayerHurt; game.onPlayerHurt = function (...a) { hit++; return h1.apply(this, a); }; for (let i = 0; i < 2; i++) { P.x = C.x - C.w - 4; P.y = C.y; P.invul = 0; spawnProj({ owner: o, x: C.x + 120, y: C.y, z: 40, vx: -900, life: 2, w: 40, face: -1, hit: { dmg: 0.5 } }); T.run(30, () => { P.x = C.x - C.w - 4; P.y = C.y; P.invul = 0; }); } game.onPlayerHurt = h1; } out.cover = { found: !!C, hit, blocked: MS_STATS.mech.rrCoverBlock || 0 }; game.dungeon = null; T.clear(); }
    // 回城清掉旧房间的计时器 / 尸体
    msTicker(() => false); MT_CORPSES.push({ kind: 'msLab', x: 1, y: 1, t: game.t }); mtHoldRoom(99); startTestRoom(); out.reset = [MS_TICKS.length, MT_CORPSES.length, MT_HOLD_T]; T.clear();
    out.errs = T.errs(); return out;
  });
  console.log('边角', JSON.stringify(R));
  check(R.steal.lost > 0 && R.steal.lost === R.steal.bag && R.steal.back >= R.steal.lost * 1.4, '偷钱扣真钱包、打倒拿回来 ' + JSON.stringify(R.steal)); check(!R.steal.kid && R.steal.kidLost === 0, '衍生怪不偷钱'); check(R.coward > 0, '胆小哥布林会偷钱');
  check(R.weak.dead, '弱点属性能打死'); check(R.hitStatus, '怪物命中带的异常上身'); check(R.cc.first > 0.5 && !R.cc.again && R.cc.force, '小怪硬控不能连着来，领主机制照常 ' + JSON.stringify(R.cc)); check(R.trueHit.hurt === 1 && R.trueHit.lost === 0.1 && R.trueHit.st !== 'idle', '真实伤害只算一次并击倒 ' + JSON.stringify(R.trueHit));
  check(R.buff === 1.3, '狂暴到期只撤自己的倍率 ' + R.buff); check(R.once[0] && !R.once[1], 'once 只放一次'); check(R.hold && !R.holdEnd, '定格期间不清房'); check(R.kid.kills === 0 && R.kid.exp === 0 && R.kid.gold === 0 && R.kid.ev === 0, '召来的帮手没有奖励 ' + JSON.stringify(R.kid)); check(R.sweep === 0, '领主倒下不再分裂');
  check(R.larva.alive === 3 && R.larva.adult === 0, '分裂出来的幼虫不再吞噬成精英'); for (const [id, a] of Object.entries(R.abyss)) check(a.round === 2, id + ' 清完第一轮能进第二轮 ' + JSON.stringify(a)); check(R.dayAmbush[0] === 'ambush' && R.dayAmbush[1] === 0 && R.dayAmbush[2] === 1, '归还之昼：打到怪触发伏击 ' + R.dayAmbush); check(R.cover.found && R.cover.hit === 0 && R.cover.blocked > 0, '贴着掩体不中弹 ' + JSON.stringify(R.cover));
  check(R.reset.every(v => v === 0), '换场景清掉旧状态 ' + R.reset); check(!R.errs.length, '边角报错 ' + R.errs.slice(0, 4).join('；'));
}
/* ---------------- 每类规则 ---------------- */
if (parts.includes('rules')) {
  const R = await page.evaluate(() => {
    const out = {}, byK = {}; for (const D of Object.values(DUNGEONS)) if (D.roomRule && D.roomRule.kind) (byK[D.roomRule.kind] ??= []).push(D.id);
    for (const k in byK) { const id = byK[k][0], s = { ...MS_STATS.mech }; T.mortal = false; const D = T.enter(id); const R0 = D.roomRule; let hurt = 0; const h0 = game.onPlayerHurt; game.onPlayerHurt = function (...a) { hurt++; return h0.apply(this, a); }; const n0 = ents.filter(e => e.team === 'e').length;
      T.run(60 * 24, i => { const p = game.player; p.invul = 0; if (k === 'shadow' && i % 30 === 0) for (const e of ents) if (e.team === 'e' && !e.dead) e.hp = e.hpMax; p.x = clamp(R0.W / 2 + Math.sin(i / 90) * R0.W * 0.42, 40, R0.W - 40); p.y = DEPTH / 2 + Math.cos(i / 70) * 60; if (i % 12 === 0) for (const e of ents) if (e.team === 'e' && !e.dead && Math.abs(e.x - p.x) < 90 && i % 60 === 0) T.hit(e, { dmg: rrProp(e) || e.def_.msObj ? 1 : 0.2 }); if (i % 40 === 0) { renderWorld(); ui.draw(); } });
      game.onPlayerHurt = h0; out[k] = { id, tip: R0.label + '：' + R0.counter, n0, hurt, st: Object.fromEntries(Object.entries(MS_STATS.mech).filter(([q, v]) => q.startsWith('rr') && v !== s[q]).map(([q, v]) => [q, v - (s[q] || 0)])), errs: T.errs() }; game.dungeon = null; }
    return out; });
  const need = { hazard: 'rrHazard', flow: 'rrGust', ambush: 'rrAmbush|rrHatch', timer: 'rrWave', order: 'rrOrder', gravity: 'rrPull', shell: 'rrShell', shadow: 'rrShadow', dark: 'rrLampOn', curse: 'rrCurseHit|rrCleanse' };
  for (const [k, r] of Object.entries(R)) { console.log(k.padEnd(9), r.id.padEnd(18), r.tip, JSON.stringify(r.st), '被击 ' + r.hurt); check(!r.errs.length, k + ' 报错 ' + r.errs.slice(0, 3).join('；')); if (need[k]) check(need[k].split('|').some(q => r.st[q] > 0), k + ' 没有生效'); }
  check(Object.keys(R).length >= 14, '规则种类 ' + Object.keys(R).length);
}
/* ---------------- 每张图的第一个房间能清完 ---------------- */
if (parts.includes('maps')) {
  const ids = (await page.evaluate(() => Object.keys(MAP_IDENTITY).filter(id => DUNGEONS[id]))).filter(k => !only || only.includes(k)), slow = [], tot = [], empty = []; let n = 0;
  for (const id of ids) {
    const r = await page.evaluate(id => { let D; try { D = T.enter(id, 11); } catch (e) { return { err: e.message + (e.stack || '').split('\n')[1] }; } const R0 = D.roomRule, room = D.room; let i = 0, max = 0;
      T.run(60 * 150, () => { i++; const p = game.player; p.invul = 1; const L = ents.filter(e => e.team === 'e' && !e.dead && !e.remove && !rrProp(e)); max = Math.max(max, L.length); if (i % 14 === 0 && L.length) { const t = L.sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0]; p.x = clamp(t.x - 50, 30, R0 ? R0.W - 30 : 1000); p.y = t.y; T.hit(t, { dmg: 1 }); if (t.hp > 0 && !t.def_.msObj) { t.hp -= t.hpMax * 0.16; } } return room.cleared; });
      const out = { ok: room.cleared, t: +(i / 60).toFixed(1), max, left: room.cleared ? '' : ents.filter(e => e.team === 'e' && !e.dead).map(e => e.kind + ':' + Math.round(e.hp)).join(','), waves: D.waves && D.waves.length, errs: T.errs(), props: ents.filter(e => rrProp(e) && !e.dead).length }; game.dungeon = null; return out; }, id);
    n++; tot.push(r.t); check(!r.err && r.ok && !r.errs.length && !r.props, id + ' ' + JSON.stringify(r).slice(0, 400)); if (r.t < 1) empty.push(id); if (r.t > 60 || r.max > 14) slow.push(id + ' ' + r.t + 's 同屏' + r.max);
  }
  console.log('清房：' + n + ' 张图，用时 ' + Math.min(...tot) + '~' + Math.max(...tot) + ' 秒（模拟）；偏慢 / 偏挤：' + (slow.join('，') || '无') + '；没有小怪房（只有领主）：' + (empty.join(' ') || '无'));
}
const bad = logs.filter(l => l.type === 'pageerror' || l.type === 'error' && !/Failed to load resource|net::ERR/.test(l.text)); check(!bad.length, '控制台报错 ' + bad.slice(0, 3).map(l => l.text.slice(0, 300)).join(' | '));
await browser.close(); console.log(fail ? '✗ ' + fail + ' 项不通过' : '✓ 小怪特色 / 地图特色全部通过'); process.exit(fail ? 1 : 0);
