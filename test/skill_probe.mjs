// 在测试房间里把一个技能真放一次并量出来的页内工具（page.evaluate(pageInit) 后用 M.*）：tools/gen_skill_facts.mjs 和 test/skill_evo.mjs 共用
export function pageInit() {
  game.paused = true; window.toastMsg = () => {};
  const p = game.player, A = window.M = {};
  A.step = n => { for (let i = 0; i < n; i++) step(1 / 60); };
  A.seed = n => { let a = n >>> 0; Math.random = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const oh = game.onPlayerHit; game.onPlayerHit = function () { A.n++; return oh.apply(this, arguments); };
  A.setup = (cls, job) => {
    game.job = job || null; Object.assign((save.data.flags ??= {}), { awaken: true, awaken2: true, awaken3: true });
    if (job) try { onJobChange(p, job); } catch (e) { /* */ }
    const all = classSkills(cls, job);
    for (const id of all) { const S = SKILLS[id]; if (S) game.skillLv[id] = S.maxLv || (S.passive ? 1 : 10); }
    recalcStats(p); A.step(20);
    A.keys0 = new Set(Object.keys(p));
    A.base0 = Object.fromEntries(Object.keys(p).filter(k => p[k] === null || p[k] === undefined || typeof p[k] !== 'object' && typeof p[k] !== 'function').map(k => [k, p[k]]));
    return all.filter(id => SKILLS[id] && (SKILLS[id].act || SKILLS[id].instant) && !SKILLS[id].passive);
  };
  A.reset = () => {
    for (const k in input.virt) delete input.virt[k];
    input.buf.length = 0; input.dirHist.length = 0; input.down.clear(); input.runDir = 0;
    if (typeof clearAllSummons === 'function') clearAllSummons('facts');
    for (const e of ents) if (e !== p) e.remove = true;
    if (p.act) p.interrupt();
    game.timeStop = 0; game.cutin = null; game.timers.length = 0; A.step(1); projs.length = 0; groundFx.length = 0; fxList.length = 0;
    for (const k of Object.keys(p)) if (!A.keys0.has(k) && typeof p[k] !== 'function') delete p[k];
    for (const k in A.base0) p[k] = A.base0[k];
    Object.assign(p, { x: 500, y: 100, z: 0, vx: 0, vy: 0, vz: 0, face: 1, act: null, invul: 0, superArmor: 0, hitstop: 0, dead: false, cool: {}, buffs: {}, charges: {}, bsCd: 0, stun: 0, grabbed: null, chasers: [] });
    p.mpMax = Math.max(p.mpMax, 99999); p.hp = p.hpMax; p.mp = p.mpMax; p.setState('idle'); resetCmb(p);
    for (let i = 0; i < game.skillBar.length; i++) game.skillBar[i] = null;
    A.step(2);
  };
  A.pre = ids => { for (const id of ids || []) { game.skillBar[13] = id; input.virt.s13 = 2; A.step(1); delete input.virt.s13; for (let i = 0; i < 300 && (p.st === 'act' || game.timeStop > 0); i++) A.step(1); A.step(6); game.skillBar[13] = null; } for (const e of ents) if (e !== p && !e.summon) e.remove = true; A.step(1); p.cool = {}; p.mp = p.mpMax; Object.assign(p, { x: 500, y: 100, vx: 0, vy: 0, face: 1 }); input.buf.length = 0; };
  A.run = (id, o) => {
    A.seed(0x5eed); A.reset(); A.pre(o.pre); const S = SKILLS[id];
    const m = spawnMonster('goblin', 500 + o.at, 100); Object.assign(m, { control: null, act: null, hpMax: 1e9, hp: 1e9, invul: 0, evade: 0, face: -1 }); m.setState('idle');
    if (o.hp) p.hp = p.hpMax * o.hp;
    if (S.airOnly || o.air) { p.vz = 420; p.z = 1; p.setState('jump'); A.step(o.airDelay ?? 8); }
    if (typeof S.whenHit === 'function' ? S.whenHit(p) : S.whenHit) { p.setState('hit'); p.stun = 0.8; p.hurtT = game.t; }
    if (S.req && S.req(p) !== true) return null;
    game.skillBar[0] = id; const R = { hits: 0, first: 0, cancel: 0, end: 0, n: 0, sa: 0, inv: 0, grab: false, launch: false, down: false, st: new Set() }; let on = false, quiet = 0; A.n = 0;
    for (let f = 1; f <= 900; f++) {
      if (f === 1) input.virt.s0 = 2; else if (o.hold && f < o.hold * 60) input.virt.s0 = input.virt.s0 === 2 ? 2 : 1; else delete input.virt.s0;
      const h0 = A.n; step(1 / 60); const a = p.act, mine = p.st === 'act' && a && (a.skill === id || (S.morph && a.skill && SKILLS[a.skill] && SKILLS[a.skill].lvFrom === id));
      if (mine) { on = true; R.end = 0; R.n++; if (p.superArmor > 0 || a.superArmor === true) R.sa++; if (p.invul > 0) R.inv++; if (!R.cancel) { const at = skillCancelAt(a, SKILLS[a.skill]); if (at !== null && p.actT >= at) R.cancel = f; } } else if (on && !R.end) R.end = f;
      if (A.n > h0 && !R.first) R.first = f;
      if (m.st === 'held' || p.grabbed) R.grab = true;
      if (m.st === 'air' && m.z > 14) R.launch = true; if (m.st === 'down' && !R.launch) R.down = true;
      for (const k in m.status || {}) R.st.add(k);
      if (!on && f > 14 && !S.instant) return null;
      quiet = A.n > h0 ? 0 : quiet + 1; if ((R.end || S.instant) && quiet > 45) break;
    }
    R.hits = A.n; for (const k in input.virt) delete input.virt[k]; return R;
  };
  A.fact = (id, o) => {
    let best = null;
    for (const at of o.at ? [o.at, 70, 45, 130, 220, 320] : [70, 45, 130, 220, 320]) { const r = A.run(id, { ...o, at }); if (!r) { if (!best) continue; else break; } if (!best || (r.hits > 0 && !best.hits) || (r.hits > best.hits * 1.5 && best.at > 70)) best = { ...r, at }; if (best.hits && at >= 70) break; }
    if (!best) return null;
    const tag = (best.sa >= best.n * 0.5 ? 'S' : best.sa >= 5 ? 's' : '') + (best.inv >= best.n * 0.25 && best.inv >= 10 ? 'I' : '') + (best.grab ? 'G' : '') + (best.launch ? 'L' : best.down ? 'D' : '');
    return [tag, best.hits, best.first, best.cancel, best.end, [...best.st].sort().join(',')];
  };
  // 连放 n 次（中间不等冷却以外的东西），靶子钉在原地，返回总伤害
  A.evoTwice = (id, k, o, n) => {
    const S = SKILLS[id]; save.data.evo = { [id]: k }; A.seed(0x5eed); A.reset(); A.pre(o.pre); Object.defineProperty(p, 'crit', { get: () => -9, set() { }, configurable: true, enumerable: true }); p.wtForce = 'ok';
    const at = o.at || 70, L = [[at, 0], [at + 60, 10], [at + 150, -12]].map(([dx, dy]) => { const m = spawnMonster('goblin', 500 + dx, 100 + dy); Object.assign(m, { control: null, act: null, hpMax: 1e9, hp: 1e9, invul: 0, evade: 0, face: -1, _x: 500 + dx, _y: 100 + dy }); return m; });
    const pin = () => { for (const m of L) { m.x = m._x; m.y = m._y; m.z = 0; m.vx = m.vy = m.vz = 0; if (m.st !== 'held') { m.st = 'idle'; resetCmb(m); } } };
    for (let c = 0; c < n; c++) {
      Object.assign(p, { x: 500, y: 100, z: 0, vx: 0, vy: 0, vz: 0, face: 1 }); p.setState('idle'); p.mp = p.mpMax; if (o.hp) p.hp = p.hpMax * o.hp; pin();
      for (let i = 0; i < 90 && p.cool[id] > 0; i++) { A.step(1); pin(); }
      if (S.airOnly || o.air) { p.vz = 420; p.z = 1; p.setState('jump'); A.step(o.airDelay ?? 8); }
      if (typeof S.whenHit === 'function' ? S.whenHit(p) : S.whenHit) { p.setState('hit'); p.stun = 0.8; p.hurtT = game.t; }
      game.skillBar[0] = id; for (let f = 1; f <= 600; f++) { if (f === 1) input.virt.s0 = 2; else if (o.hold && f < o.hold * 60) input.virt.s0 = input.virt.s0 === 2 ? 2 : 1; else delete input.virt.s0; step(1 / 60); pin(); if (f > 6 && p.st !== 'act') break; }
    }
    for (let i = 0; i < 300; i++) { A.step(1); pin(); } for (const q in input.virt) delete input.virt[q]; save.data.evo = {}; return L.reduce((s, m) => s + m.hpMax - m.hp, 0);
  };
  // 技能进化：同一招按 没进化 / 形态一 / 形态二 各放一次，场上 5 只打不死的靶子（远近、上下错开），记伤害 / 冷却 / 收招 / 打中几只
  A.evoProbe = (id, o) => {
    const S = SKILLS[id], out = { name: S.name, charges: S.charges || 0 }, at = o.at || 70;
    for (let k = 0; k < 3; k++) {
      const R = out[k] = { dmg: 0, cd: 0, end: 0, ch: 0, foes: 0, n: '', mods: [], err: '' }; if (k) { const F = EVO_BY_ID[id][k]; R.n = F.n; R.mods = F.mods; }
      save.data.evo = k ? { [id]: k } : {};
      try {
        A.seed(0x5eed); A.reset(); A.pre(o.pre); Object.defineProperty(p, 'crit', { get: () => -9, set() { }, configurable: true, enumerable: true }); p.wtForce = 'ok';   // 魔道学者的成败是抽的：固定成"成功"才好比
        const L = [[at, 0], [at + 45, 14], [at + 110, -16], [at + 190, 8], [at + 300, -30]].map(([dx, dy]) => { const m = spawnMonster('goblin', 500 + dx, 100 + dy); Object.assign(m, { control: null, act: null, hpMax: 1e9, hp: 1e9, invul: 0, evade: 0, face: -1 }); m.setState('idle'); return m; });
        if (o.hp) p.hp = p.hpMax * o.hp;
        if (S.airOnly || o.air) { p.vz = 420; p.z = 1; p.setState('jump'); A.step(o.airDelay ?? 8); }
        if (typeof S.whenHit === 'function' ? S.whenHit(p) : S.whenHit) { p.setState('hit'); p.stun = 0.8; p.hurtT = game.t; }
        game.skillBar[0] = id; let on = false, quiet = 0, sum = 0;
        for (let f = 1; f <= 1200; f++) {
          if (f === 1) input.virt.s0 = 2; else if (o.hold && f < o.hold * 60) input.virt.s0 = input.virt.s0 === 2 ? 2 : 1; else delete input.virt.s0;
          const mp0 = p.mp; step(1 / 60); const mine = p.st === 'act' && p.act && p.act.skill === id;
          if (!on && (mine || p.mp < mp0 - 1 || p.cool[id] > 0)) { on = true; const F = evoFormOf(p, id); R.cd = F && F.stackN && !S.charges ? skillCdMax(p, S) : p.cool[id] || 0; R.ch = p.charges[id] ? p.charges[id].n : 0; R.mp = mp0 - p.mp; }
          if (mine) R.end = 0; else if (on && !R.end) R.end = f;
          if (!on && f > 20) break;
          const d = L.reduce((s, m) => s + m.hpMax - m.hp, 0); quiet = d > sum ? 0 : quiet + 1; sum = d; if (on && R.end && quiet > (SUMMONS.length ? 400 : sum ? 130 : 300)) break;   // 召唤物两次出手之间能隔两三秒
        }
        for (const q in input.virt) delete input.virt[q];
        R.dmg = sum; R.foes = L.filter(m => m.hp < m.hpMax).length; if (!on) return null;
      } catch (e) { R.err = String(e && e.stack || e).slice(0, 300); }
    }
    save.data.evo = {}; return out;
  };
}
