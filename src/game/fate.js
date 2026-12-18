/* =====================================================================
   命运抉择：20 层随机爬塔（设计见 docs/FATE.md，表在 content/fate.js，界面在 ui/fate.js）
   - 不看装备、不耗疲劳：大家面板一样，开局只有三招，每打完一层三选一（学一招 / 给一招加效果 / 属性 / 遗物 / 命格），再从三扇门里挑下一间
   - 同一大职业的技能都能学，不管自己是哪个转职（skillFits，content/classes/common.js）
   - 打的时候存档停写（和闯塔一样借 netDuel.freeze），game.lvl / skillLv / skillBar 换成这一局自己的，回城时 save.apply() 还原；这一局的进度单独存在 save.data.fate.run，每进一层存一次
   - 给技能加效果用的是技能进化那一套（evoFold / evoNew，game/skill_evo.js）：evoFormOf 在这里返回 fate.form(id)
   ===================================================================== */
game.fate = null;   // 正在打的这一局（null = 没在打）
const FATE_STATUS = ['burn', 'shock', 'freeze', 'slow', 'stun', 'bleed', 'curse', 'poison', 'blind'];
const FATE_MOD_R = { swift: 0, haste: 0, slow: 0, blind: 0, curse: 0, guard: 1, drain: 1, crush: 1, exec: 1, hold: 0, refund: 1, burn: 1, shock: 1, bleed: 1, poison: 1, stun: 2, freeze: 2, lord: 1, wide: 1, gather: 2, splash: 2, zone: 2, echo: 2, big: 2, stack: 3 };
const fateSkIds = R => Object.keys(R.sk), fateSkN = R => fateSkIds(R).length;
const fateForeign = id => !!SKILLS[id].job && SKILLS[id].job !== game.job;
const fateHasStatus = R => R.rule.includes('storm') || fateSkIds(R).some(id => R.sk[id].mods.some(m => FATE_STATUS.includes(m))) || R.rel.some(k => [].concat(FATE_RELICS[k][2]).some(P => P.act === 'status'));
const fateSkR = id => { const S = SKILLS[id], t = tierOf(S); return t >= 2 || /awaken[23]$/.test(id) ? 3 : t === 1 ? 2 : (S.lvReq || 1) >= 17 ? 1 : 0; };
const fateHash = (...a) => { let x = 2166136261; for (const ch of a.join('|')) x = Math.imul(x ^ ch.charCodeAt(0), 16777619); return x >>> 0; };
const FATE_ONE = { rooms: [{ at: [0, 0] }] };
/* ---- 每一层敌人的血和攻击 ---- */
const fateHp = (n, heat) => FATE.hp[0] * Math.pow(FATE.hp[1], n - 1) * (1 + (heat >= 1 ? 0.25 : 0) + (heat >= 5 ? 0.35 : 0));
const fateBossHp = (n, heat) => fateHp(n, heat) * (FATE.boss[0] + n * FATE.boss[1]);
const fateAtk = (n, heat) => FATE.atk[0] * Math.pow(FATE.atk[1], n - 1) * (1 + (heat >= 2 ? 0.2 : 0) + (heat >= 5 ? 0.15 : 0));

const fate = {
  tk: 0, saved: null, X: null, cur: null, shop: null, forms: new Map(), rt: { afterT: 0 },
  on() { return !!game.fate; },
  data() {
    const d = save.data; if (!d) return { wk: '', best: 0, got: [], top: 0, heat: 0, time: {}, run: null };
    const F = d.fate ??= { wk: '', best: 0, got: [], top: 0, heat: 0, time: {}, run: null }, wk = cashWeekKey();
    if (F.wk !== wk) { F.wk = wk; F.best = 0; F.got = []; } return F;
  },
  why() {
    if (!game.player || game.scene !== 'town' || !save.live) return '在城镇里才能进去';
    if (!game.job || game.lvl < FATE.minLv) return `Lv.${FATE.minLv} 并且转职以后才能进去`;
    if (netDuel.active() || arena.cur) return '正在决斗中';
    if (coop.active()) return '正在组队打地下城';
    return null;
  },
  make(heat) {
    const seed = (Math.random() * 2 ** 31) | 0, R = { v: 1, cls: save.data.cls, job: save.data.job, seed, heat, n: 1, sk: {}, bar: Array(SKILL_SLOTS).fill(null), st: [], rel: [], rule: [], hp: 1, gold: 10, lives: heat >= 5 ? 0 : 1, rr: 1, roll: 0, deny: 0, t: 0, kills: 0, init: 3, seen: [] };
    R.door = { k: 'skill', src: this.map(R, 1), seed: fateHash(seed, 1) }; return R;
  },
  rng(...tag) { const R = game.fate; return mulberry(fateHash(R.seed, R.n, R.roll, ...tag)); },
  // 这一层用哪张图：同一段里没用过的先来
  map(R, n, boss, rng = mulberry(fateHash(R.seed, n, 'map'))) {
    const L = (boss ? FATE_BOSS : FATE_MAPS)[FATE.seg(n)], fresh = L.filter(id => !R.seen.includes(id)), P = fresh.length ? fresh : L; return P[Math.floor(rng() * P.length)];
  },
  // 一间房：地图只借场景、怪、领主和玩法，别的（疲劳、掉落、评分、任务）一概不算（def.story）
  room(R, n, door) {
    const S = DUNGEONS[door.src], k = door.k, quiet = k === 'rest' || k === 'shop', boss = k === 'boss', rng = mulberry(fateHash(door.seed, 'room'));
    const def = { id: 'fate', name: '命运抉择', story: true, fate: true, lvl: [FATE.lv, FATE.lv], theme: S.theme, mobs: S.mobs, elite: S.elite, boss: { ...S.boss, lvl: FATE.lv }, bossTheme: boss ? S.bossTheme : null, bossAdds: 2, bgm: mapTrack(S), fixed: FATE_ONE, rooms: 1, roomRule: boss || quiet ? null : S.roomRule, hazards: S.hazards };
    const bundles = ['bg:' + S.theme, ...(boss && S.bossTheme ? ['bg:' + S.bossTheme] : []), ...(quiet ? [] : monBundles([...S.mobs.map(m => m[0]), boss && S.boss.kind, S.elite].filter(Boolean)))];
    const hps = S.mobs.filter(m => m[1] > 0).map(m => MON[m[0]]), mid = f => { const L = hps.map(f).sort((a, b) => a - b); return L[L.length >> 1] || 1; };
    return { gx: n, gy: 0, doors: {}, type: boss ? 'boss' : k === 'rule' ? 'elite' : 'normal', kind: k, n, src: door.src, seed: door.seed, def, bundles, refHp: mid(D => D.hp), refAtk: mid(D => D.atk), visited: false, cleared: false,
      spec: { w: quiet ? 1150 : boss ? 1400 : 1200 + Math.floor(rng() * 3) * 120, prep: quiet, n: quiet ? 0 : boss ? 2 : (k === 'rule' ? 3 : 4) + Math.floor(n / 5), roomRule: boss || quiet ? false : undefined },
      wave: quiet || boss ? 0 : (n >= 4 ? 1 : 0) + (n >= 13 ? 1 : 0) + (R.heat >= 3 ? 1 : 0) };
  },
  bundles(R) { const C = save.data.cls, rm = this.room(R, R.n, R.door); return ['spr:' + C, ...rm.bundles]; },
  /* ---------------- 进出 ---------------- */
  start(heat = 0) { const F = this.data(); if (heat > F.heat) { toastMsg('先打通上一个刻度', '#ffd0a0'); return; } return this.enter(this.make(heat)); },
  resume() {
    const R = this.data().run; if (!R) return;
    const why = R.cls !== save.data.cls || R.job !== save.data.job ? '转职变了' : !fateRunOk(R) ? '版本更新了' : null;
    if (why) { this.data().run = null; toastMsg(`${why}，上次那一局接不上了，重新开一局吧`, '#ffd0a0'); return; } return this.enter(JSON.parse(JSON.stringify(R)));
  },
  enter(R) {
    const why = this.why(); if (why) { toastMsg(why, '#ffd0a0'); sfx.error(); return; }
    if (arena.q) arena.leave();
    menus.closeAll(); input.clearAll(); const tk = ++this.tk;
    return withLoading(this.bundles(R), () => {
      if (tk !== this.tk || this.why()) return;
      netDuel.freeze.call(this); loadArtKeys(['world/npc_seria', 'world/npc_tuguan']); this.boot(R); return true;
    });
  },
  boot(R) {
    menus.closeAll(); game.fate = R; game.lvl = FATE.lv; game.job = R.job; this.cur = this.shop = null; this.rt = { afterT: 0 };
    game.skillLv = {}; for (const id of classSkills(R.cls, R.job)) { const S = SKILLS[id]; if (S && S.passive && !FATE_BAN.has(id)) game.skillLv[id] = S.maxLv || 1; }   // 自己转职的被动全会，主动技能一局一局现学
    learnCommon(); for (const id in R.sk) game.skillLv[id] = fateSkLv(id); game.skillBar = R.bar;
    this.forms.clear(); this.X = fateSum(R); this.art(fateSkIds(R));
    const p = game.player = makePlayer(R.cls); cmdLabel(R.cls); recalcStats(p); game.maxCombo = 0; game.combo = 0;
    const h0 = R.hp, dg = new FateRun(R); dg.start(); p.hp = Math.max(1, Math.round(p.hpMax * h0)); R.hp = h0;
    if (R.init > 0) game.after(0.7, () => this.initPick());
  },
  // 开局三选一选三次：第一招一定是自己这个转职（或基础）的
  initPick() { const R = game.fate; if (!R || !(R.init > 0)) return; const i = 4 - R.init; this.pick('skill', () => { R.init--; this.snap(); if (R.init > 0) this.initPick(); }, { title: `先挑三招带上（${i} / 3）`, own: i === 1, init: true, noSkip: true }); },
  // 每进一层存一次：关掉页面或先回城，下次从这一层开头接着打
  snap() { const R = game.fate, F = this.data(); if (!R) return; F.run = JSON.parse(JSON.stringify(R)); try { save.persist(); } catch (e) { /* 下一层再存 */ } },
  leave() { if (!game.fate) return; const R = game.fate; if (!this.data().run) { if (game.dungeon.state !== 'over') { this.end(false); return; } return this.back(); } toastMsg(`命运抉择先停在第 ${R.n} 层，回来从这一层开头接着打`, '#bfe8ff'); return this.back(); },
  giveUp() { const F = this.data(); F.run = null; save.write(); },
  drop() { this.tk++; game.fate = null; game.pvpNet = false; this.cur = this.shop = null; this.saved = null; },
  back() {
    const S = this.saved; this.tk++; this.cur = this.shop = null; menus.closeAll(); this.saved = null; game.fate = null; game.pvpNet = false; game.paused = false;
    game.dungeon = null; game.timeStop = 0; game.cutin = null; game.slowmo = false; game.timers.length = 0; clearAllSummons('room');
    ents.length = 0; projs.length = 0; drops.length = 0; fxList.length = 0; groundFx.length = 0; numList.length = 0;
    if (S) inv.quick = S.quick;
    if (save.data) return Promise.resolve(startGameNow(save.data.cls)).then(() => { achMark(); });
  },
  end(win) {
    const R = game.fate, dg = game.dungeon; if (!R || dg.state === 'over') return; dg.state = 'over'; const F = this.data(), n = win ? FATE.floors : R.n - 1, t = Math.round(R.t + dg.t);
    const first = win && R.heat >= F.heat && R.heat < FATE_HEAT.length - 1; if (win) { F.heat = Math.max(F.heat, Math.min(R.heat + 1, FATE_HEAT.length - 1)); if (!F.time[R.heat] || t < F.time[R.heat]) F.time[R.heat] = t; }
    const A = achData(); if (A) { A.c.fate = Math.max(A.c.fate | 0, F.top); if (win) { A.c.fateWin = (A.c.fateWin | 0) + 1; A.c.fateHeat = Math.max(A.c.fateHeat | 0, R.heat); } ACH.dirty = true; }
    F.run = null; try { save.persist(); } catch (e) { /* 回城时还会再写 */ }
    this.res = { win, n, t, first, heat: R.heat, kills: R.kills, combo: game.maxCombo }; music.play(win ? 'clear' : 'title'); menus.open('fateend');
  },
  passed(n) { const F = this.data(), A = achData(); F.best = Math.max(F.best, n); F.top = Math.max(F.top, n); if (A && (A.c.fate | 0) < F.top) { A.c.fate = F.top; ACH.dirty = true; } },
  /* ---------------- 每周奖励（城镇里领） ---------------- */
  canClaim(P) { const F = this.data(); return F.best >= P.n && !F.got.includes(P.n); },
  dot() { return !!save.data && !!game.job && FATE_PRIZES.some(P => this.canClaim(P)); },
  claim(P) {
    if (!save.live || !this.canClaim(P)) return false; const F = this.data();
    for (const [k, n] of P.items) giveItem(makeItem(k, n));
    F.got.push(P.n); game.gold += P.gold; if (game.lvl < MAX_LVL) gainExp(Math.round(expNeed(game.lvl) * P.exp)); sfx.buff(); save.write(); return true;
  },
  /* ---------------- 技能的形态：学来的招都按这里的算 ---------------- */
  form(id) {
    const R = game.fate; if (!R) return null; let f = this.forms.get(id); if (f) return f;
    const own = R.sk[id], b = own ? id : Object.keys(R.sk).find(k => SKILLS[k].morph && SKILLS[k].morph(game.player) === id), K = R.sk[b]; if (!K) return null;   // 变身后换成的招（阿修罗领域里的波动剑……）按原来那张牌算
    const S = SKILLS[id], G = R.rule.flatMap(r => FATE_RULES[r].mods || []), L = R.rule.includes('light') && fateCdNow(S) <= 5;
    f = evoFold(id, 0, '', [...new Set([...(own ? K.mods : []), ...G])]); f.dmg *= (1 + 0.3 * (K.lv - 1)) * (FATE_PW[id] || 1); if (L) f.cd *= 0.8; f.col = K.mods.length ? '#ffd24a' : ''; this.forms.set(id, f); return f;
  },
  sync() {
    const R = game.fate, p = game.player, h0 = p.hpMax; this.forms.clear(); this.X = fateSum(R); recalcStats(p);
    if (p.hpMax > h0) p.hp = Math.min(p.hpMax, p.hp + Math.round((p.hpMax - h0) * (1 - p.hp / p.hpMax)));
  },
  art(ids) { const J = new Set(ids.map(id => SKILLS[id].job).filter(Boolean)); if (J.size) fateJobArt([...J]); },
  /* ---------------- 抽牌 ---------------- */
  weights(n) { const k = (n - 1) / (FATE.floors - 1), a = [58, 31, 9, 2], b = [20, 38, 30, 12]; return a.map((v, i) => v + (b[i] - v) * k); },
  draw(L, rOf, rng, n) {   // 先抽稀有度，这一档没有就往旁边找
    const W = this.weights(n); let x = rng() * 100, r = 0; while (r < 3 && (x -= W[r]) > 0) r++;
    for (const q of [r, r - 1, r - 2, r - 3, r + 1, r + 2, r + 3]) { const C = L.filter(v => rOf(v) === q); if (C.length) return C[Math.floor(rng() * C.length)]; } return null;
  },
  // 能学的技能：自己的基础技能 + 这个大职业所有开放转职的主动技能；增益 / 开关类、这会儿放不了的不算
  pool() {
    const R = game.fate, p = game.player, C = CLASSES[R.cls], wt = wtypeOf(p), ok = id => { const S = SKILLS[id]; return !!S && !S.passive && !S.buff && !!(S.act || typeof S.instant === 'function') && !FATE_BAN.has(id) && S.cls === R.cls && !R.sk[id] && !(S.noWtype && S.noWtype.includes(wt)) && (!S.req || S.req(p) === true); };
    return [...C.skills.filter(id => SKILLS[id] && !SKILLS[id].job && skillAllowed(id, R.job)), ...openJobs(R.cls).flatMap(j => C.jobs[j].skills)].filter((id, i, A) => A.indexOf(id) === i && ok(id));
  },
  modsFor(id) {
    const S = SKILLS[id], K = game.fate.sk[id], g = /G/.test((SKILL_FACTS[id] || [''])[0]);
    return Object.keys(FATE_MOD_R).filter(m => !K.mods.includes(m) && !(m === 'stack' && (S.recast || S.summon || S.charges || S.awaken)) && !(m === 'swift' && S.summon) && !(m === 'hold' && (g || !(SKILL_FACTS[id] && /[LD]/.test(SKILL_FACTS[id][0])))) && !((m === 'big' && K.mods.includes('stack')) || (m === 'stack' && K.mods.includes('big'))) && !game.fate.rule.some(r => (FATE_RULES[r].mods || []).includes(m)));
  },
  cards(kind, o = {}) {
    const R = game.fate, rng = this.rng('card', kind, R.init, o.tag || ''), out = [], n = R.n, has = k => out.some(c => c.key === k), add = c => { if (c && !has(c.key)) out.push(c); };
    const statCard = () => { const ks = Object.keys(FATE_STATS).filter(k => !has('stat:' + k)), s = ks[Math.floor(rng() * ks.length)], W = this.weights(n); let x = rng() * 100, r = 0; while (r < 3 && (x -= W[r]) > 0) r++; return { k: 'stat', key: 'stat:' + s, s, r }; };
    const skillCard = own => { const P = this.pool().filter(id => !has('sk:' + id) && (own === undefined || fateForeign(id) === !own) && !(o.init && fateSkR(id) > 1)), id = this.draw(P, fateSkR, rng, o.init ? 1 : n); return id && { k: 'skill', key: 'sk:' + id, id, r: fateSkR(id) }; };
    const upCard = () => { const L = fateSkIds(R).filter(id => R.sk[id].lv < FATE.upMax && !has('up:' + id)), id = L[Math.floor(rng() * L.length)]; return id && { k: 'up', key: 'up:' + id, id, r: Math.min(3, R.sk[id].lv) }; };
    const modCard = () => { const L = fateSkIds(R).flatMap(id => R.sk[id].mods.length < 4 ? this.modsFor(id).map(m => [id, m]) : []).filter(([id, m]) => !out.some(c => c.k === 'mod' && (c.m === m || (c.id === id && fateSkN(R) > 2)))), v = this.draw(L, ([, m]) => FATE_MOD_R[m], rng, n); return v && { k: 'mod', key: `mod:${v[0]}:${v[1]}`, id: v[0], m: v[1], r: FATE_MOD_R[v[1]] }; };
    const relicCard = () => { const L = Object.keys(FATE_RELICS).filter(k => !R.rel.includes(k) && !has('rel:' + k)), id = this.draw(L, k => FATE_RELICS[k][0], rng, n); return id && { k: 'relic', key: 'rel:' + id, id, r: FATE_RELICS[id][0] }; };
    const ruleCard = () => { const L = Object.keys(FATE_RULES).filter(k => !R.rule.includes(k) && !has('rule:' + k) && (!FATE_RULES[k].need || FATE_RULES[k].need(R)) && !(FATE_RULES[k].deal && out.some(c => c.k === 'rule' && FATE_RULES[c.id].deal))), id = this.draw(L, k => FATE_RULES[k].r, rng, n + 4); return id && { k: 'rule', key: 'rule:' + id, id, r: FATE_RULES[id].r }; };
    const full = fateSkN(R) >= FATE.skMax;
    if (kind === 'skill') { if (o.own) { for (let i = 0; i < 3; i++) add(skillCard(true)); } else if (o.init) { add(skillCard(true)); add(skillCard(false)); add(skillCard(rng() < 0.5)); } else { if (!full) { add(skillCard(true)); add(skillCard(false)); } for (let i = 0; i < 3 && out.length < 3; i++) add(upCard()); if (!full && out.length < 3) add(skillCard()); } }
    else if (kind === 'forge') for (let i = 0; i < 6 && out.length < 3; i++) add(modCard());
    else if (kind === 'relic') for (let i = 0; i < 3; i++) add(relicCard());
    else if (kind === 'rule') for (let i = 0; i < 3; i++) add(ruleCard());
    for (let i = 0; i < 20 && out.length < 3; i++) add(statCard());   // 体魄；别的抽不满时也用它补
    return out;
  },
  pick(kind, cb, o = {}) { this.cur = { kind, cb, o, cards: this.cards(kind, o), sel: -1 }; if (!menus.isOpen('fatepick')) menus.open('fatepick'); },
  reroll() { const R = game.fate, C = this.cur; if (!C || !(R.rr > 0)) return false; R.rr--; R.roll++; C.cards = this.cards(C.kind, C.o); C.sel = -1; sfx.buff(); return true; },
  choose(i) { const C = this.cur, c = C && C.cards[i]; if (!c) return false; this.cur = null; menus.close('fatepick'); this.apply(c); if (C.cb) C.cb(c); return true; },
  skip() { const C = this.cur; if (!C || C.o.noSkip) return; this.cur = null; menus.close('fatepick'); this.gold(15); if (C.cb) C.cb(null); },
  gold(n) { const R = game.fate; R.gold += R.rule.includes('greed') && n > 0 ? n * 2 : n; },
  apply(c) {
    const R = game.fate, p = game.player;
    if (c.k === 'skill') { R.sk[c.id] = { lv: 1, mods: [] }; const i = R.bar.indexOf(null); if (i >= 0) R.bar[i] = c.id; game.skillLv[c.id] = fateSkLv(c.id); this.art([c.id]); }
    else if (c.k === 'up') R.sk[c.id].lv++;
    else if (c.k === 'mod') { R.sk[c.id].mods.push(c.m); delete p.charges[c.id]; }
    else if (c.k === 'stat') R.st.push([c.s, c.r]);
    else if (c.k === 'relic') R.rel.push(c.id);
    else if (c.k === 'rule') { R.rule.push(c.id); if (c.id === 'deny') R.deny = 1; if (c.id === 'greed') this.gold(20); }
    this.sync(); sfx.buff(); if (game.dungeon) fxAura(p, FATE_RAR[c.r][1], 0.9);
  },
  /* ---------------- 商人 ---------------- */
  stock() {
    const R = game.fate, n = R.n, pr = r => [22, 34, 52, 78][r], L = [];
    for (const k of ['skill', 'forge', 'relic', 'stat']) { const c = this.cards(k, { tag: 'shop' })[0]; if (c) L.push({ card: c, price: pr(c.r), kind: k }); }
    L.push({ own: 'heal', n: '热汤', t: '回 35% 生命', price: 18 }, { own: 'rr', n: '换牌签', t: '多一次重抽', price: 20 }); if (R.lives < 2) L.push({ own: 'life', n: '替身草人', t: '多一次重来的机会', price: 70 });
    return L;
  },
  buy(i) {
    const R = game.fate, g = this.shop && this.shop[i], p = game.player; if (!g || g.sold) return false; if (R.gold < g.price) { toastMsg('命运金不够', '#ffb0a0'); sfx.error(); return false; }
    R.gold -= g.price; g.sold = true; if (g.card) this.apply(g.card); else { if (g.own === 'heal') fateHeal(0.35); if (g.own === 'rr') R.rr++; if (g.own === 'life') R.lives++; sfx.buff(); } return true;
  },
};
const fateSkLv = id => SKILLS[id].maxLv || 10;
// 存着的一局还对得上现在的技能 / 遗物 / 命格 / 属性表吗（更新删改了东西就接不上）
const fateRunOk = R => R.v === 1 && !!DUNGEONS[R.door.src] && Object.keys(R.sk).every(id => SKILLS[id] && R.sk[id].mods.every(m => EVO_MODS[m])) && R.bar.every(id => !id || SKILLS[id]) && R.rel.every(k => FATE_RELICS[k] && ITEMS[k]) && R.rule.every(k => FATE_RULES[k]) && R.st.every(([s, r]) => FATE_STATS[s] && FATE_STATS[s].v[r] !== undefined);
// 有些转职的召唤物 / 机械 / 人偶有自己的素材包，平时只在那个转职进图时读；学了它的招就补读
const FATE_ART = { summoner: () => SM_BUNDLES, mechanic: () => MECH_ART.map(k => 'mech_' + k), witch: () => WT_BUNDLES, enchantress: () => ['madbear', 'zombiedoll', 'thornhut'], nenmaster: () => [FN_BEAST], paramedic: () => ['pmsuit'] };
function fateJobArt(jobs) { const have = new Set(Object.values(ASSET_BUNDLE)), L = jobs.flatMap(j => FATE_ART[j] ? FATE_ART[j]() : []).map(b => 'spr:' + b).filter(b => have.has(b)); if (L.length) loadBundles(L).catch(() => { }); }
function fateHeal(k) { const p = game.player, v = Math.min(p.hpMax - p.hp, Math.round(p.hpMax * k)); if (v > 0) { p.hp += v; addNumber(v, p.x, p.y, p.z, { heal: true }); } }
// 这一局所有加成的合计
function fateSum(R) {
  const X = { atk: 0, skill: 0, basic: 0, crit: 0, critDmg: 0, boss: 0, spd: 0, cd: 1, hp: 0, def: 1, heal: 0, run: 0, on: new Set(R.rule), cross: fateSkIds(R).filter(fateForeign).length, n: fateSkN(R) };
  for (const [s, r] of R.st) { const S = FATE_STATS[s]; if (S.mul) X[s] *= 1 - S.v[r]; else X[s] += S.v[r]; } return X;
}
// 面板：不看装备、等级、称号、宠物、公会
function fateStats(p) {
  const R = game.fate, X = fate.X, C = CLASSES[p.cls], B = FATE_BASE[p.cls], WT = WTYPES[wtypeOf(p)] || {}, J = C.jobs && C.jobs[game.job], on = X.on, hf = p.hpMax ? p.hp / p.hpMax : 1, mf = p.mpMax ? p.mp / p.mpMax : 1;
  const atk = FATE_ATK * (1 + X.atk), hpMax = Math.round(B.hp * (1 + X.hp) * (on.has('glass') ? 0.65 : 1)), mpMax = 9000, run = (1 + X.run) * 1.12, dmgType = (J && J.dmgType) || C.dmgType || 'phys', crit = 0.15 + X.crit;
  Object.assign(p, { lvl: FATE.lv, str: 0, int: 0, vit: 0, spr: 0, baseStats: { atk, matk: atk, indep: atk, speed: C.speed * run, runSpeed: C.runSpeed * run }, matk: atk, indep: atk, hpMax, mpMax, hp: Math.round(hpMax * hf), mp: Math.round(mpMax * mf), def: B.def, mdef: B.mdef,
    crit, baseCrit: crit, mcrit: crit, baseMcrit: crit, critDmg: 1.5 + X.critDmg, aspd: 1 + (WT.aspd || 0) + X.spd, cspd: 1 + (WT.cspd || 0) + X.spd, mspd: 1, hitRate: 0.1, evade: 0.02, elem: { fire: 0, ice: 0, light: 0, dark: 0 }, res: { fire: 0, ice: 0, light: 0, dark: 0 }, hardness: 0, stagger: 0, atkElem: null,
    dmgUp: 0, dmgTaken: X.def * (on.has('duelist') ? 1.2 : 1), cdMul: 0.6 * X.cd * (on.has('burnout') ? 0.65 : 1), mpRegen: 3, killHeal: 0, killMp: 0, goldUp: 0, expUp: 0, mastery: null, masteryN: 0, sets: [], weak: false,
    gearProcs: R.rel.flatMap(k => [].concat(FATE_RELICS[k][2]).map((P, i) => ({ on: 'hit', ...P, id: k + '#' + i, src: ITEMS[k].name }))) });
  p.stats = { str: 0, int: 0, vit: 0, spr: 0, atk, matk: atk, indep: atk, def: p.def, mdef: p.mdef, crit, mcrit: crit, critDmg: p.critDmg, aspd: p.aspd, cspd: p.cspd, mspd: 1, hitRate: 0.1, evade: 0.02, elem: p.elem, res: p.res, hardness: 0, stagger: 0, hpMax, mpMax, dmgUp: 0, dmgTaken: p.dmgTaken, cdr: 1 - p.cdMul, dmgType, weak: false };
  applyBuffs(p);
}
{ const rs0 = recalcStats; recalcStats = function (p) { if (game.fate && p && isHuman(p)) return fateStats(p); return rs0(p); }; }
{ const tu0 = tierUnlocked; tierUnlocked = function (n) { return game.fate ? true : tu0(n); }; }
{ const g0 = goTown; goTown = function () { return game.fate ? fate.leave() : g0.apply(this, arguments); }; }   // 系统菜单的“返回城镇”：进度留着
// 局里 game.lvl 临时是 50：别让“超等级装备到期”把真存档里高等级的装备脱下来；真装备也不许换
{ const x0 = expireOverlevelEquipmentAll; expireOverlevelEquipmentAll = function () { return game.fate ? 0 : x0.apply(this, arguments); }; }
{ const w0 = inv.wear; inv.wear = function () { return game.fate ? false : w0.apply(this, arguments); }; }
/* ---- 伤害：三组加成，组内相加、组间相乘（engine/combat.js applyHit 里乘上） ---- */
function fateMul(a, t, act, ev, h) {
  const R = game.fate, X = fate.X, on = X.on, p = game.player, S = SKILLS[ev ? ev.id : h.evoId], big = t.boss || t.elite, hp = t.hp / t.hpMax; let A = 0, B = 0, C = 0;
  if (on.has('reap') && !big && hp < 0.2) return 60;
  if (S) { A += X.skill + X.cross * (on.has('cross') ? 0.08 : 0); if (on.has('focus') && X.n <= 4) A += 0.45; if (on.has('heavy') && fateCdNow(S) >= 9) A += 0.45; if (on.has('light') && fateCdNow(S) <= 5) A += 0.3; }
  else if (act && act.basic && !h.gear) { A += X.basic; if (on.has('after') && fate.rt.afterT > game.t) A += 1.5; }
  if (big) { B += X.boss + (on.has('duelist') ? 0.7 : 0); if (on.has('reap') && hp < 0.3) B += 0.4; }
  if (on.has('wound') && t.status) B += 0.15 * Math.min(3, Object.keys(t.status).length);
  if (on.has('air') && t.st === 'air') B += 0.35; if (on.has('ground') && t.st === 'down') B += 0.6;
  if (on.has('chain')) C += Math.min(0.6, Math.floor((game.combo || 0) / 10) * 0.04);
  if (on.has('prime') && p.hp >= p.hpMax * 0.8) C += 0.3; if (on.has('brink')) C += 0.6 * (1 - p.hp / p.hpMax);
  if (on.has('hoard')) C += Math.min(0.5, Math.floor(R.gold / 10) * 0.02); if (on.has('glass')) C += 0.6; if (on.has('pact')) C += 0.45;
  return (1 + A) * (1 + B) * (1 + C);
}
bus.on('skillUse', e => {
  if (!game.fate || !e) return; const on = fate.X.on, p = game.player; fate.rt.afterT = game.t + 3;
  if (on.has('rush')) for (const k in p.cool) if (k !== e.id && p.cool[k] > 0 && p.cool[k] < 900) p.cool[k] = Math.max(0, p.cool[k] - 0.8);
  if (on.has('burnout') && !p.dead) p.hp = Math.max(1, p.hp - Math.round(p.hpMax * 0.025));
});

/* ---------------- 一局就是一张一直往前走的图：同一时间只有一间房，打完现开下一间的门 ---------------- */
class FateRun extends Dungeon {
  constructor(R) { const rm = fate.room(R, R.n, R.door); super(rm.def, 0, { seed: 1 }); this.R = R; this.layout = { rooms: [rm], cols: 1, rows: 1, start: rm, boss: null }; this.t0 = R.t; }
  enter(room, from) {
    const R = this.R, p = game.player; R.n = room.n; R.door = { k: room.kind, src: room.src, seed: room.seed }; if (from) R.roll = 0; if (!R.seen.includes(room.src)) R.seen.push(room.src);
    this.def = room.def; this.D = { name: '', hp: 1, atk: 1, exp: 0, drop: 0, col: '#ffe8a8' }; this.up = 0; this.layout.rooms = [room]; this.boss = null; this.bossGroup = null; this.ruleTold = null; this.armed = false; this.paid = false; this.quietT = 0;
    super.enter(room, from); this.doorsOpen = false; if (room.kind === 'boss') music.play(bossTrack(DUNGEONS[room.src])); else if (from) music.play(room.def.bgm);
    if (from) R.hp = p.hp / p.hpMax; R.t = this.t0 + this.t; this.banT = game.t; fate.snap();   // 接着上次打时 start() 先把血加满了，血量和重抽次数用存着的
  }
  // 怪按层数定血和攻击；同一张图里谁厚谁薄的差别留着
  norm(m) {
    m._fate = 1; if (rrProp(m) || !m.def_ || m.def_.mtObj || m.def_.msObj || !(m.hpMax > 1)) return; const rm = this.room, D = m.def_, n = rm.n, h = this.R.heat, boss = m.boss;
    const hp = boss ? fateBossHp(n, h) : fateHp(n, h) * clamp(D.hp / rm.refHp, 0.55, 1.8) * (m.elite ? 3.4 : 1), k = hp / m.hpMax;
    if (!(m.msMul && m.msMul.hitHp)) { m.hpMax = Math.max(1, Math.round(hp)); m.hp = Math.max(1, Math.round(m.hp * k)); }   // 固定打几下才碎的（坚硬的玩具、船炮）不按血量算
    m.atk = fateAtk(n, h) * (boss ? 1.25 : clamp(D.atk / rm.refAtk, 0.85, 1.2) * (m.elite ? 1.15 : 1));
  }
  spawnRoom(room, W, first) { super.spawnRoom(room, W, first); const RK = this.roomRule && ROOM_RULES[this.roomRule.kind]; if (RK && RK.spawned) return;   // 限时波次这类自己排波次的规则不动
    this.waves = Array.from({ length: room.wave }, () => ({ n: 3 + Math.floor(room.n / 6), o: this.rrO, pool: this.rrPool })); }
  at(p) { const W = game.room.x1, mid = Math.abs(p.x - W / 2) < 60, row = Math.abs(p.y - DEPTH / 2) < 50; return row && p.x <= 30 ? 'left' : row && p.x >= W - 30 ? 'right' : mid && p.y <= 10 ? 'up' : mid && p.y >= DEPTH - 8 ? 'down' : null; }
  update(dt) {
    const p = game.player; for (const e of ents) if (e.team === 'e' && !e._fate) this.norm(e);
    if (this.state === 'over') return;
    if (this.state === 'fall') { if ((this.fallT -= dt) <= 0) this.rise(); return; }
    if (p.dead && !this.transition) { this.state = 'fall'; this.fallT = 1.5; sfx.gameOver(); this.fell(); return; }
    if (this.doorsOpen && !this.armed) {   // 选完牌正好站在门口：离开门口，或者松开以后再往门那边按一下才算
      const d = this.at(p); if (!d) this.armed = true; else { const on = input.is(d); if (!on) this.let = true; else if (this.let) this.armed = true; }
    }
    if (this.doorsOpen) for (const d in this.room.doors) { const rm = this.room.doors[d], W = game.room.x1; if (rm.pre || Math.hypot(p.x - (d === 'left' ? 0 : d === 'right' ? W : W / 2), (p.y - (d === 'up' ? 0 : d === 'down' ? DEPTH : DEPTH / 2)) * 2) > 420) continue;   // 走近哪扇门才在后台读它后面的素材（三扇都读太占内存）
      rm.pre = true; loadBundles(rm.bundles, null, true).then(() => { rm.ready = true; }, () => { }); }
    super.update(dt);
  }
  fell() {   // 倒下那一刻就记进存的那份进度，退出去重进也一样算
    const R = this.R, F = fate.data(); if (!F.run) return; this.run0 = F.run; F.run = JSON.parse(JSON.stringify(F.run)); if (R.rule.includes('deny') && R.deny > 0) F.run.deny = 0; else if (R.lives > 0) F.run.lives = R.lives - 1; else F.run = null; try { save.persist(); } catch (e) { /* 下一层再存 */ }
  }
  rise() {
    const R = this.R, p = game.player, won = this.room.cleared, deny = !won && R.rule.includes('deny') && R.deny > 0;
    if (won) { const F = fate.data(); F.run = this.run0 || F.run; try { save.persist(); } catch (e) { /* 下一层再存 */ } }   // 倒下以后领主才倒（持续伤害、召唤物）：这一层算打完，命不扣
    else if (!deny && !(R.lives > 0)) { fate.end(false); return; }
    else if (deny) R.deny = 0; else R.lives--;
    p.dead = false; p.hp = Math.round(p.hpMax * (won ? 0.2 : deny ? 0.4 : 0.7)); p.mp = p.mpMax; p.invul = 3; p.status = {}; p.setState('idle'); p.z = 0; p.vz = 0; this.state = 'play'; sfx.levelUp(); cam.flash = 0.2; cam.flashCol = '#fff';
    if (won) return; toastMsg(deny ? '不屈：又站起来了' : `重来一次（还剩 ${R.lives} 次机会）`, '#ffe070');
    for (const e of ents) if (e.team === 'e' && !e.dead && !e.boss && Math.abs(e.x - p.x) < 220 && !(e.act && e.act.superArmor)) { if (e.act && e.act.onEnd) e.act.onEnd(e, true); e.act = null; e.vx = Math.sign(e.x - p.x || 1) * 300 / Math.max(0.5, e.weight); e.vz = 230 / Math.sqrt(e.weight); e.z = 1; e.setState('air'); e.bounced = false; }
  }
  onKill(t, a) {
    if (rrProp(t)) return; rrDied(t); if (t.mtKid || t.msOver || t.def_ && t.def_.mtObj) return;
    this.kills++; const R = this.R, p = game.player, on = fate.X.on, left = t.boss ? this.bossLeft(t) : []; R.kills++;
    if (!this.sweeping) { gearFire('kill', { target: t }); if (on.has('feast')) for (const k in p.cool) if (p.cool[k] > 0 && p.cool[k] < 900) p.cool[k] *= 0.94; if (on.has('pact')) fateHeal(0.02); }
    const g = t.boss ? (left.length ? 0 : 30) : t.elite ? 9 : 2; if (g) { const g0 = R.gold; fate.gold(g); fxText('+' + (R.gold - g0), t.x, t.y, t.z + 20, { col: '#ffe070', size: 12, dur: 0.8 }); }
    if (t.boss && !left.length) this.bossDown(t);
  }
  onCleared(silent) { rrCleanup(this); if (silent) return; if (this.room.type !== 'boss') this.after(); }
  finish() { const p = game.player; if (game.dungeon !== this || this.state === 'over') return; if (p.dead) { p.dead = false; p.hp = Math.max(1, Math.round(p.hpMax * 0.2)); p.setState('idle'); p.z = p.vz = 0; this.state = 'play'; } this.after(); }
  // 这一层打完：记层数、回一点血、给奖励，再开门
  after() {
    if (this.paid) return; this.paid = true; const R = this.R, k = this.room.kind, on = fate.X.on; this.doorsOpen = false; fate.passed(R.n);
    if (k === 'rest') { this.quietT = game.t; game.after(0.8, () => { if (game.dungeon !== this) return; fateHeal(0.45); fxAura(game.player, '#8aff9a', 1.2); sfx.buff(); this.next(); }); return; }
    if (k === 'shop') { fate.shop = fate.stock(); game.after(0.8, () => { if (game.dungeon === this) menus.open('fateshop'); }); return; }
    sfx.clear(); if (k === 'boss') { R.rr++; if (on.has('deny')) R.deny = 1; }
    if (!on.has('pact')) fateHeal((0.05 + fate.X.heal + (k === 'boss' ? 0.25 : 0)) * (R.heat >= 4 ? 0.5 : 1));
    if (R.n >= FATE.floors) { game.after(1.2, () => { if (game.dungeon === this) fate.end(true); }); return; }
    game.after(1, () => this.prize());
  }
  prize() { if (game.dungeon !== this) return; if (this.state !== 'play' || game.player.dead) { game.after(0.5, () => this.prize()); return; } const k = this.room.kind; fate.pick(k === 'boss' ? 'rule' : k, () => this.next()); }
  next() {
    const R = this.R, n = R.n + 1, rng = fate.rng('door'), D = this.room.doors, put = (d, k) => { const src = fate.map({ ...R, seen: [...R.seen, ...Object.values(D).map(r => r.src)] }, n, k === 'boss', rng); D[d] = fate.room(R, n, { k, src, seed: fateHash(R.seed, n, d) }); };
    if (FATE.bossAt.includes(n)) put('right', 'boss');
    else {
      const L = Object.keys(FATE_DOORS).filter(k => FATE_DOORS[k].w > 0 && !(k === 'forge' && fateSkN(R) < 1) && !((k === 'rest' || k === 'shop') && (this.room.kind === 'rest' || this.room.kind === 'shop'))), picks = [];
      if (FATE.bossAt.includes(n + 1)) picks.push(rng() < 0.5 ? 'rest' : 'shop');   // 领主前一层一定有一扇门能歇脚
      while (picks.length < 3) { const P = L.filter(k => !picks.includes(k) && !((k === 'rest' || k === 'shop') && picks.some(q => q === 'rest' || q === 'shop'))); let x = rng() * P.reduce((s, k) => s + FATE_DOORS[k].w, 0), i = 0; while (i < P.length - 1 && (x -= FATE_DOORS[P[i]].w) > 0) i++; picks.push(P[i]); }
      picks.sort(() => rng() - 0.5).forEach((k, i) => put(['right', 'up', 'down'][i], k));
    }
    this.armed = this.let = false; this.doorsOpen = true; sfx.door();
  }
  go(dir) {
    const nx = this.room.doors[dir]; if (!nx || !this.armed || this.wait) return; if (nx.ready) { super.go(dir); return; }
    this.wait = true; withLoading(nx.bundles, () => { this.wait = false; nx.ready = true; if (game.dungeon === this && !this.transition) super.go(dir); });
  }
}
