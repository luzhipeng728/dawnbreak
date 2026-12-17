// 1~30 级领主打法（content/monsters/low_bosses.js）：特性真的触发、只给领主、升空不发呆、格挡只反击正面、双眼结算、深渊领主死后收干净
//   node test/low_bosses.mjs
import { launch, URL_BASE } from './lib.mjs';
const { browser, page, logs } = await launch({ width: 1280, height: 720 });
let bad = 0, n = 0; const ok = (c, name, info) => { n++; if (!c) bad++; console.log(`${c ? '✓' : '✗'} ${name}${c ? '' : '  ' + JSON.stringify(info)}`); };
await page.goto(URL_BASE + '?test&cls=sword&lv=30&mute'); await page.waitForFunction(() => window.__READY && game.player, null, { timeout: 60000 });
await page.evaluate(() => {
  setPref('bossIn', false);
  // 进领主房：只留领主；手写 AI 停掉，想看哪一招就强制放哪一招
  window.T = {
    async enter(did) { const D = DUNGEONS[did]; await loadBundles(dungeonBundles(D)); save.data.fatigue = 999; const dg = new Dungeon(D, 0); dg.start(); for (let i = 0; i < 60 && game.dungeon !== dg; i++) await T.real(50); for (const r of dg.layout.rooms) if (r.type !== 'boss') r.visited = r.cleared = true; dg.enter(dg.layout.boss, 'left'); const b = dg.boss, p = game.player; p.hpMax = p.hp = 1e8; b.hpMax = b.hp = 1e7; await T.gw(0.3); return b; },
    real: ms => new Promise(r => setTimeout(r, ms)),
    gw: s => new Promise(r => { const t0 = game.t, iv = setInterval(() => { if (game.t - t0 >= s) { clearInterval(iv); r(); } }, 8); }),
    hit: (b, back, dmg = 0.01) => { const p = game.player; p.x = b.x + (back ? -1 : 1) * b.face * 60; p.y = b.y; b.invul = 0; applyHit(p, b, { dmg, sure: true }, { proj: true }); },
    calm: b => { for (const e of ents.slice()) if (e.team === 'e' && e !== b) { e.hp = 0; e.remove = true; } if (b.act) b.endAct(); b.setState('idle'); b.stun = 0; b.status = {}; b.msQueue = []; },
  };
});
const ev = (f, a) => page.evaluate(f, a);

// ---- 数据：22 个领主都有套件，特性里带的招都编译好了 ----
const K = await ev(() => Object.keys(MON).filter(k => MON[k].msKit && MON[k].msBossTraits).map(k => ({ k, miss: Object.entries(MON[k].msBossTraits).filter(([, c]) => c && typeof c === 'object' && (c.do || c.use) && !c._A).map(([t]) => t) })));
ok(K.length >= 7 && K.every(x => !x.miss.length), `领主特性带的招都编译好了（${K.length} 个领主）`, K);
const kits = await ev(() => Object.keys(DUNGEONS).filter(d => { const L = DUNGEONS[d].lvl; return L && L[1] <= 30 && !DUNGEONS[d].story && !DUNGEONS[d].abyss && !DUNGEONS[d].region && DUNGEONS[d].boss; }).map(d => [d, DUNGEONS[d].boss.kind, !!MON[DUNGEONS[d].boss.kind].msKit]));
ok(kits.length >= 22 && kits.every(x => x[2]), `30 级以内的领主都有自己的打法（${kits.length} 张图）`, kits.filter(x => !x[2]));

// ---- 背后 / 起身 ----
let r = await ev(async () => { const b = await T.enter('venom_ruins'); T.calm(b); const g0 = (MS_STATS.mech.backDo || 0); T.hit(b, false); const front = (MS_STATS.mech.backDo || 0) - g0; T.hit(b, true); return { front, back: (MS_STATS.mech.backDo || 0) - g0 }; });
ok(r.front === 0 && r.back === 1, '毒猫王：打正面没事，打背后毒囊破', r);
r = await ev(async () => { const b = await T.enter('dark_woods'); T.calm(b); const s0 = MS_STATS.mech.onGetup || 0, go = m => msTraitCall(m, 'getup'); go(b); const boss = (MS_STATS.mech.onGetup || 0) - s0; const m = spawnMonster('tauBeast', b.x - 200, b.y, { lvl: 7 }); go(m); const mob = (MS_STATS.mech.onGetup || 0) - s0 - boss; m.remove = true; return { boss, mob }; });
ok(r.boss === 1 && r.mob === 0, '牛头巨兽：当领主时起身有震波，普通的那只没有', r);

// ---- 格挡：正面反击，绕背不反击 ----
r = await ev(async () => { const b = await T.enter('graca'), i = b.def_.attacks.findIndex(a => a.act && a.act.msGuard), out = {}; for (const side of ['back', 'front']) { T.calm(b); b.msCounterNow = false; monForceSkill(b, i); await T.gw(0.2); T.hit(b, side === 'back'); out[side] = !!b.msCounterNow || !!(b.msGuard && b.msGuard.fired); b.msCounterNow = false; b.msGuard = null; } return { i, ...out }; });
ok(r.i >= 0 && r.front && !r.back, '牛头王：格挡时打正面会挨反击，绕到背后不会', r);

// ---- 罗丁：平时蹭到背后不吃掉打断机会 ----
r = await ev(async () => { const b = await T.enter('treant_jungle'); T.calm(b); T.hit(b, true); const i = b.def_.attacks.findIndex(a => a.id === 'seed' || a.p && a.p.id === 'seed'), s0 = MS_STATS.mech.backBreak || 0; monForceSkill(b, i); await T.gw(0.3); const sa = !!(b.act && b.act.superArmor); T.hit(b, true); return { i, sa, brk: (MS_STATS.mech.backBreak || 0) - s0, stun: !!(b.status && b.status.stun) }; });
ok(r.brk === 1 && r.stun, '罗丁：出招时绕到背后打得断', r);

// ---- 彼诺修：飞着的时候一直在下火雨 ----
r = await ev(async () => { const b = await T.enter('blazing_graca'); T.calm(b); b.invul = 0; const seen = {}; let idle = 0, tot = 0; bossPhaseSet(b, 1); await T.gw(0.5); const t0 = game.t; let act0 = null;
  while (game.t - t0 < 7.5) { await T.gw(0.05); tot++; if (!b.act) idle++; else if (b.act !== act0) { act0 = b.act; const k = b.msLast || b.act.name || 'x'; seen[k] = (seen[k] || 0) + 1; } } return { fly: b.z > 60, idle: +(idle / tot).toFixed(2), st: b.st, seen }; });
ok(r.fly && r.idle < 0.75 && Object.values(r.seen).reduce((a, b) => a + b, 0) >= 2, '彼诺修：飞上天后接着出招，不发呆', r);
// 同一口气打穿两个阶段，不叠两层升空
r = await ev(async () => { const b = await T.enter('blazing_graca'); T.calm(b); b.hp = b.hpMax * 0.2; msPhaseCheck(b); return { fly: (b.msMechs || []).filter(s => s.id === 'form' && !s.done).length, ph: b.msPhase }; });
ok(r.ph === 2 && r.fly === 1, '彼诺修：一下打穿两个阶段也只飞一次', r);

// ---- 读秒机制开始时打得动 ----
r = await ev(async () => { const b = await T.enter('lord_palace'); T.calm(b); bossPhaseSet(b, 1); return { inv: b.invul, sh: (b.msMechs || []).some(s => s.id === 'shield') }; });
ok(r.sh && r.inv <= 0, '赛格哈特：光之屏障一张开就打得动', r);

// ---- 夜叉王：残血加速不被血月抹掉 ----
r = await ev(async () => { const b = await T.enter('purgatory'); T.calm(b); const v0 = b.speed; bossPhaseSet(b, 1); const st = b.msMechs.find(s => s.id === 'stance'); b.speed *= 1.2; BOSS_MECHS.stance.update(b, { ...st }, st.p, 0); msStanceSet(b, st, st.p, 1, false); const calm = b.speed; msStanceSet(b, st, st.p, 0, false); const blood = b.speed; msStanceClear(b, st); return { calm: +(calm / v0).toFixed(3), blood: +(blood / v0).toFixed(3), end: +(b.speed / v0).toFixed(3) }; });
ok(Math.abs(r.calm - 1.02) < 0.02 && Math.abs(r.blood - 1.56) < 0.02 && Math.abs(r.end - 1.2) < 0.02, '夜叉王：换架势时保住残血加速', r);

// ---- 悬空城：两只眼睛，先倒哪只都能结算 ----
for (const first of ['sinEye', 'sinEyeR']) {
  r = await ev(async first => { const b = await T.enter('floating_castle'), dg = game.dungeon, L = ents.filter(e => e.boss && e.team === 'e'); const kill = e => { e.invul = 0; e.hp = 0; killEnt(e, game.player, {}); }; const a = L.find(e => e.kind === first), o = L.find(e => e !== a); kill(a); await T.gw(0.4); const mid = { cleared: dg.room.cleared, rage: !!o.msDuoRage }; kill(o); await T.gw(0.4); return { n: L.map(e => e.kind), ...mid, end: dg.room.cleared, knights: MON.sinEyeR.attacks.length < MON.sinEye.attacks.length }; }, first);
  ok(r.n.length === 2 && !r.cleared && r.rage && r.end, `悬空城：先倒${first === 'sinEye' ? '左眼' : '右眼'}，另一只发狂；两只都倒才结算`, r);
  await ev(async () => { await T.real(300); if (game.dungeon) { game.slowmo = false; } });
}

// ---- 深渊领主：死了以后熄灯、种下的东西都收掉 ----
r = await ev(async () => {
  const D0 = DUNGEONS.abyss_sky; await loadBundles(dungeonBundles(D0)); D0.abyssLord = 'seghart'; const dg = new Dungeon(D0, 0); dg.start(); await T.real(400);
  const keep = Math.random; dg.abyssRun ??= { phase: 'round', round: 2 }; dg.def.abyssLord = 'seghart'; abyssLord(dg); const b = dg.abyssRun.lord; b.hpMax = b.hp = 1e6; b.z = 0; b.setState('idle'); const n0 = ents.filter(e => e.boss && e.kind === 'sinEyeR').length;
  bossPhaseSet(b, 2); await T.gw(0.3); const fog = (b.msMechs || []).some(s => s.id === 'arena');
  const S = MON_SKILLS.plant; msPlantRun(b, { ...S.defaults, kind: 'lowGrave', n: 2, at: 'spots', fuse: 9, hits: 4 }, 0); const seeded = ents.filter(e => e.msPlantBy === b && !e.dead).length;
  b.invul = 0; b.hp = 0; killEnt(b, game.player, {}); await T.gw(0.3);
  return { fog, seeded, n0, left: (b.msMechs || []).length, plants: ents.filter(e => e.msPlantBy === b && !e.dead && !e.remove).length, kind: b.kind }; });
ok(r.kind === 'seghart' && r.fog && r.seeded === 2 && r.left === 0 && r.plants === 0, '深渊领主：死了以后黑屏和种下的东西都收掉', r);

// ---- 图鉴 ----
r = await ev(() => { const I = beastIndex(); return { boss: I.boss.has('sinEyeR'), sky: (I.dg.abyss_sky || []).includes('sinEyeR'), castle: I.dg.floating_castle.includes('sinEyeR'), card: CARD_DROPS.sinEyeR === CARD_DROPS.sinEye }; });
ok(r.boss && !r.sky && r.castle && r.card, '图鉴：右眼按领主算、只算在悬空城，最后倒的是它也掉卡片', r);

// ---- 可打碎物件用正式的图 ----
r = await ev(async () => { const L = ['lowIce', 'lowGrave', 'lowRoot', 'lowTentacle', 'lowEgg'], keys = L.map(k => MON[k].objArt); await loadArtKeys(keys); return keys.map(k => [k, !!IMG[k]]); });
ok(r.every(x => x[0] && x[1]), '冰柱、土堆、根须、触手、章鱼蛋都有图', r);

const err = [...logs.filter(l => l.type === 'error' || l.type === 'pageerror').map(l => l.text), ...await ev(() => frameErrs.map(e => e.where + ': ' + e.msg))];
ok(!err.length, '页面没有报错', err.slice(0, 5));
await browser.close(); console.log(`low_bosses: ${n - bad}/${n}`); process.exit(bad ? 1 : 0);
