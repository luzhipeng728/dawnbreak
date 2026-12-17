/* =====================================================================
   小怪特色原语（docs/MONSTER_TRAITS.md）：让每种小怪有自己的招牌——在技能库（mon_skills*.js）之上补一批 DNF 小怪常见的行为
   - 技能：retreatShot 边打边退 · tether 控线召傀儡 · steal 偷钱就跑 · burrow 钻地突袭 · raise 复活尸体 · chain 放电连线 · selfCast 强化自己
   - 特性：sidestep 侧闪反击 · frontShield 正面持盾 · rebuild 残骸重组 · splitDeath 死后分裂 · bond 同伴死了有反应 · aura 光环 · chain 同伴连线 ·
           disguise 伪装物件 · lowHp 残血变快 · weakenOnAllyDeath 同伴死它变弱 · weakTo 怕某属性 · hitPool 受击喷雾 · spawnOnHit 命中生小怪 · pulse 定时震荡 · grow 站久变大
   和领主机制一样：改怪物状态只在主机（msAuth）；队员那边的傀儡靠 puppet 钩子 + msNetEv 重放表现，打到人由各自的客户端结算自己
   数据在 content/monsters/identity.js（每种小怪的招式 / 特性、每张图的规则 / 怪表），由 applyMonIdentity 装到 MON / DUNGEONS 上
   ===================================================================== */
const MT_CORPSES = [];        // 最近倒下的小怪（raise 用）：{ kind, x, y, t, lvl, hpMax, atk, scale }
let MT_HOLD_T = 0;            // 有怪正要从尸体里冒出来（分裂 / 重组 / 复活）：这段时间不算清房
const mtHoldRoom = s => { MT_HOLD_T = Math.max(MT_HOLD_T, game.t + s); };
const mtAlly = (m, t) => t !== m && t.team === m.team && !rival(m, t) && !t.dead && !t.remove && !(t.def_ && t.def_.msObj);
const mtGap = (a, b) => Math.hypot(a.x - b.x, (a.y - b.y) / GR);
const mtText = (m, txt, col = '#ffe070', size = 12) => fxText(txt, m.x, m.y, m.z + Math.max(0, m.h * (m.scale || 1) - 70), { col, size, dur: 0.9 });
const mtStat = k => { MS_STATS.mech[k] = (MS_STATS.mech[k] || 0) + 1; };
// 给队员发一次性表现（MS_MIRROR[h]）
const mtNet = (m, h, d) => msNetEv(m, null, 'hook', { h, ...d });
const mtRoomOk = room => room === (game.dungeon && game.dungeon.room) && !(room && room.cleared);   // 延迟出生：换了房间 / 已经清房就不出来了
// 刷一只“衍生”小怪（分裂 / 重组 / 复活 / 傀儡）：血量攻击按母体算，不掉落、不算击杀任务、不再衍生
function mtSpawn(m, kind, x, y, o = {}) {
  const k = spawnMonster(kind, clamp(x, 40, msRoomW() - 40), clamp(y, 8, DEPTH - 8), { lvl: m.lvl, ...skyMul() });
  if (o.hp) { const full = kind === m.kind ? m.champ && m.champ.hp0 || m.hpMax : k.hpMax; k.hp = k.hpMax = Math.max(1, Math.round(full * o.hp)); }   // 强化怪的加成不传给分出来的
  if (kind === m.kind) k.atk = m.champ && m.champ.atk0 || m.atk;
  if (o.scale) k.scale = (k.scale || 1) * o.scale;
  k.noLoot = true; k.mtKid = true; k.msRaised = !!o.raised; k.mtSeen = true; if (k.msDisg) mtDisgOff(k);
  return k;
}

/* ================= 物件：残骸、棺材、灯、祭坛、宝箱…… 程序画的小道具（伪装、地图规则共用） ================= */
class MtObjModel extends MsObjModel {
  draw(c, pose, t = 0) {
    const h = this.h, col = this.col, sh = this.shape, dk = shade(col, -0.45, 1), lt = shade(col, 0.35, 1), S = this.state(), e = this.ent, off = e && e.mtOff;
    const box = (x, y, w, hh, f) => { c.fillStyle = f; c.fillRect(x, y, w, hh); c.strokeRect(x, y, w, hh); };
    if (!['rubble', 'coffin', 'lamp', 'altar', 'chest', 'cage', 'musicBox', 'gate', 'door', 'burrow', 'mirror', 'water', 'statue2', 'crate', 'brick'].includes(sh)) { super.draw(c, pose, t); return; }
    const shake = S.fuse > 0.6 || (e && e.mtTell > game.t) ? Math.sin(t * 60) * 2.5 : 0;
    c.save(); c.translate(shake, 0); c.lineJoin = 'round'; c.strokeStyle = '#140c18'; c.lineWidth = 3;
    const glow = (x, y, r, a, g = lt) => { c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = a; const gr = c.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, g); gr.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = gr; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); c.restore(); };
    if (sh === 'rubble') {
      const R = mulberry(this.seed); for (let i = 0; i < 9; i++) { const x = (i - 4) * h * 0.17 + (R() - 0.5) * 6, s = h * (0.16 + R() * 0.16); c.fillStyle = shade(col, (R() - 0.5) * 0.4, 1); c.beginPath(); c.moveTo(x - s, 0); c.lineTo(x - s * 0.7, -s); c.lineTo(x + s * 0.3, -s * 1.3); c.lineTo(x + s, -s * 0.4); c.lineTo(x + s * 0.8, 0); c.closePath(); c.fill(); c.stroke(); }
      glow(0, -h * 0.25, h * 0.6, 0.15 + S.fuse * 0.5);
    } else if (sh === 'coffin') {
      c.fillStyle = dk; c.beginPath(); c.moveTo(-h * 0.2, 0); c.lineTo(-h * 0.32, -h * 0.68); c.lineTo(-h * 0.18, -h); c.lineTo(h * 0.18, -h); c.lineTo(h * 0.32, -h * 0.68); c.lineTo(h * 0.2, 0); c.closePath(); c.fill(); c.stroke();
      if (off) { c.fillStyle = '#08060a'; c.fillRect(-h * 0.17, -h * 0.9, h * 0.34, h * 0.84); } else { c.strokeStyle = lt; c.lineWidth = 2.5; c.beginPath(); c.moveTo(0, -h * 0.86); c.lineTo(0, -h * 0.36); c.moveTo(-h * 0.11, -h * 0.68); c.lineTo(h * 0.11, -h * 0.68); c.stroke(); }
    } else if (sh === 'lamp') {
      // 石火盆：底座、石柱、敞口的盆；点着了有火苗
      box(-h * 0.19, -h * 0.08, h * 0.38, h * 0.08, dk); c.fillStyle = col; c.beginPath(); c.moveTo(-h * 0.12, -h * 0.08); c.lineTo(-h * 0.07, -h * 0.5); c.lineTo(h * 0.07, -h * 0.5); c.lineTo(h * 0.12, -h * 0.08); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = dk; c.beginPath(); c.moveTo(-h * 0.26, -h * 0.68); c.quadraticCurveTo(-h * 0.2, -h * 0.48, 0, -h * 0.48); c.quadraticCurveTo(h * 0.2, -h * 0.48, h * 0.26, -h * 0.68); c.closePath(); c.fill(); c.stroke(); c.fillStyle = off ? '#1c1822' : '#ff9a3a'; c.beginPath(); c.ellipse(0, -h * 0.68, h * 0.26, h * 0.055, 0, 0, TAU); c.fill(); c.stroke();
      if (!off) { for (const [f, w, k] of [['#ff7a2a', 0.17, 0.42], ['#ffc04a', 0.11, 0.3], ['#fff2b8', 0.055, 0.17]]) { const sw = Math.sin(t * 9 + w * 40) * h * 0.025, top = -h * (0.68 + k * (0.92 + 0.1 * Math.sin(t * 13 + k * 20))); c.fillStyle = f; c.beginPath(); c.moveTo(-h * w, -h * 0.68); c.quadraticCurveTo(-h * w * 1.1, -h * 0.82, sw, top); c.quadraticCurveTo(h * w * 1.1, -h * 0.82, h * w, -h * 0.68); c.closePath(); c.fill(); } glow(0, -h * 0.9, h * 0.55, 0.3 + 0.07 * Math.sin(t * 7), '#ffb050'); }
    } else if (sh === 'altar') {
      box(-h * 0.42, -h * 0.16, h * 0.84, h * 0.16, dk); box(-h * 0.28, -h * 0.62, h * 0.56, h * 0.46, col); box(-h * 0.4, -h * 0.74, h * 0.8, h * 0.13, lt); if (!off) { glow(0, -h * 0.86, h * 0.5, 0.5 + 0.2 * Math.sin(t * 4)); c.fillStyle = '#ffffff'; c.beginPath(); c.arc(0, -h * 0.88 + Math.sin(t * 3) * 3, h * 0.07, 0, TAU); c.fill(); }
    } else if (sh === 'chest') {
      box(-h * 0.55, -h * 0.5, h * 1.1, h * 0.5, '#8a5a2a'); c.fillStyle = '#a8703a'; c.beginPath(); c.ellipse(0, -h * 0.5, h * 0.55, h * 0.34, 0, Math.PI, TAU); c.fill(); c.stroke(); box(-h * 0.09, -h * 0.6, h * 0.18, h * 0.24, '#ffd23a'); c.strokeStyle = '#ffd23a'; c.strokeRect(-h * 0.55, -h * 0.5, h * 1.1, h * 0.07);
    } else if (sh === 'cage') {
      box(-h * 0.4, -8, h * 0.8, 8, dk); box(-h * 0.4, -h, h * 0.8, 9, dk); c.strokeStyle = lt; c.lineWidth = 3; for (let i = 0; i <= 5; i++) { const x = -h * 0.36 + i * h * 0.144; c.beginPath(); c.moveTo(x, -6); c.lineTo(x, -h + 6); c.stroke(); } c.fillStyle = 'rgba(0,0,0,.45)'; c.fillRect(-h * 0.36, -h + 8, h * 0.72, h - 16);
    } else if (sh === 'musicBox') {
      box(-h * 0.45, -h * 0.5, h * 0.9, h * 0.5, col); box(-h * 0.5, -h * 0.58, h, h * 0.1, lt); c.fillStyle = '#f4e8ff'; c.beginPath(); c.arc(0, -h * 0.86, h * 0.1, 0, TAU); c.fill(); c.stroke(); c.beginPath(); c.moveTo(-h * 0.14, -h * 0.58); c.lineTo(0, -h * 0.8); c.lineTo(h * 0.14, -h * 0.58); c.closePath(); c.fill(); c.stroke(); uiTextWorld2(c, '♪', Math.sin(t * 2) * h * 0.4, -h * 1.05 - (t * 14) % 16, '#ffd0ff');
    } else if (sh === 'gate' || sh === 'door') {
      box(-h * 0.5, -h, h, h, dk); for (let i = 0; i < 4; i++) box(-h * 0.44 + i * h * 0.22, -h * 0.94, h * 0.21, h * 0.94, off ? '#0a080c' : shade(col, (i % 2) * 0.12 - 0.1, 1)); if (!off) { c.fillStyle = '#ffd23a'; c.beginPath(); c.arc(0, -h * 0.45, 5, 0, TAU); c.fill(); } glow(0, -h * 0.5, h * 0.7, 0.12 + S.dmg * 0.35);
    } else if (sh === 'burrow' || sh === 'water') {
      c.fillStyle = sh === 'water' ? '#1a3a5a' : '#2a1c10'; c.beginPath(); c.ellipse(0, -2, h * 0.6, h * 0.2, 0, 0, TAU); c.fill(); c.strokeStyle = sh === 'water' ? '#8ad8ff' : '#8a6a44'; c.lineWidth = 4; c.stroke(); if (sh === 'water') { const k = (t * 0.7) % 1; c.globalAlpha = 1 - k; c.beginPath(); c.ellipse(0, -2, h * 0.6 * k, h * 0.2 * k, 0, 0, TAU); c.stroke(); } else for (let i = 0; i < 5; i++) { c.fillStyle = '#6a4c2c'; c.beginPath(); c.arc((i - 2) * h * 0.25, 2, h * 0.09, 0, TAU); c.fill(); }
    } else if (sh === 'crate') {   // 木栅栏
      for (let i = -2; i <= 2; i++) { const x = i * h * 0.17; c.fillStyle = shade(col, (i % 2) * 0.14, 1); c.beginPath(); c.moveTo(x - h * 0.07, 0); c.lineTo(x - h * 0.07, -h * 0.82); c.lineTo(x, -h); c.lineTo(x + h * 0.07, -h * 0.82); c.lineTo(x + h * 0.07, 0); c.closePath(); c.fill(); c.stroke(); } box(-h * 0.44, -h * 0.66, h * 0.88, h * 0.09, dk); box(-h * 0.44, -h * 0.28, h * 0.88, h * 0.09, dk);
    } else if (sh === 'brick') {
      for (let r = 0; r < 6; r++) for (let i = 0; i < 3; i++) { const w = h * 0.26, x = -h * 0.39 + i * w + (r % 2 ? w * 0.18 : -w * 0.1), y = -h * (r + 1) / 6; if (S.dmg > 0.5 && r > 3 && i === 2) continue; box(x, y, w, h / 6, shade(col, ((r * 3 + i) % 3 - 1) * 0.12, 1)); }
    } else if (sh === 'mirror') {
      c.fillStyle = dk; c.beginPath(); c.ellipse(0, -h * 0.5, h * 0.32, h * 0.5, 0, 0, TAU); c.fill(); c.stroke(); c.fillStyle = off ? '#0a0810' : '#cfe4ff'; c.beginPath(); c.ellipse(0, -h * 0.5, h * 0.25, h * 0.42, 0, 0, TAU); c.fill(); c.fillStyle = 'rgba(255,255,255,.6)'; c.beginPath(); c.ellipse(-h * 0.08, -h * 0.64, h * 0.05, h * 0.16, 0.5, 0, TAU); c.fill();
    } else {   // statue2：石像
      box(-h * 0.26, -h * 0.14, h * 0.52, h * 0.14, dk); c.fillStyle = col; c.beginPath(); c.moveTo(-h * 0.2, -h * 0.14); c.lineTo(-h * 0.16, -h * 0.6); c.lineTo(-h * 0.24, -h * 0.72); c.lineTo(h * 0.24, -h * 0.72); c.lineTo(h * 0.16, -h * 0.6); c.lineTo(h * 0.2, -h * 0.14); c.closePath(); c.fill(); c.stroke(); c.beginPath(); c.arc(0, -h * 0.84, h * 0.12, 0, TAU); c.fill(); c.stroke();
    }
    c.restore();
  }
}
const mtObjDef = (name, o) => ({ ...msObjDef(name, o), mtObj: true, model: () => new MtObjModel(o.shape, o.col, o.h), msTraits: o.traits || {} });
Object.assign(MON, {
  mtRubble: mtObjDef('残骸', { shape: 'rubble', col: '#9a8a78', h: 46, w: 24, traits: { hitHp: 3 } }),
  mtGate: mtObjDef('封印之门', { shape: 'gate', col: '#6a4a8a', h: 130, w: 46 }),
  confuseFlower: mtObjDef('迷魂花', { shape: 'egg', col: '#d07ac8', h: 58 }),
  darkBomb: mtObjDef('暗黑炸弹', { shape: 'bomb', col: '#7a4ad0', h: 56 }),
  gasBot: mtObjDef('毒气机器人', { shape: 'barrel', col: '#7ab85a', h: 60 }),
  mtTotem: mtObjDef('护阵图腾', { shape: 'totem', col: '#b070ff', h: 112, traits: { hitHp: 5 } }),
});

/* ================= 死亡时的反应：分裂 / 重组 / 同伴的反应 / 尸体登记 ================= */
{ const k0 = killEnt; killEnt = function (t, a, h) {
    const was = t.dead; k0(t, a, h);
    if (was || !t.dead || t.team !== 'e' || t.puppet || game.duel) return;
    if (t.mtBag && t.mtBag.amt) spawnCoins(t, Math.round(t.mtBag.amt * 1.5));
    if (game.dungeon && game.dungeon.sweeping) return;   // 领主倒下连带清场：不再分裂 / 重组 / 触发同伴反应
    if (t.def_ && !t.def_.msObj && !t.boss) {
      if (!t.msRaised && !t.mtKid) { MT_CORPSES.push({ kind: t.kind, x: t.x, y: t.y, t: game.t, lvl: t.lvl, hpMax: t.hpMax, atk: t.atk, scale: t.scale }); if (MT_CORPSES.length > 12) MT_CORPSES.shift(); }
      for (const e of ents.slice()) { if (!mtAlly(t, e) || e.puppet) continue; const T = e.def_ && e.def_.msTraits; if (T && T.bond) mtBond(e, T.bond, t); if (T && T.weakenOnAllyDeath) mtWeaken(e, T.weakenOnAllyDeath); }
    }
    msTraitCall(t, 'death', a);
  }; }
MS_TRAIT_HOOKS.splitDeath = { death(m, c) {
  if (m.mtKid) return; const C = { n: 2, hp: 0.3, spread: 50, delay: 0.4, ...c }, kind = C.kind && MON[C.kind] ? C.kind : m.kind, x = m.x, y = m.y;
  const room = game.dungeon && game.dungeon.room; mtHoldRoom(C.delay + 0.3); fxAura(m, '#ffb0ff', C.delay); mtStat('splitDeath');
  game.after(C.delay, () => { if (!mtRoomOk(room)) return; fxBurst(x, y, 30, 150, '#e0a0ff'); for (let i = 0; i < C.n; i++) { const k = mtSpawn(m, kind, x + (i - (C.n - 1) / 2) * C.spread * 1.6, y + (i % 2 ? 14 : -14), { hp: C.hp, scale: kind === m.kind ? 0.72 : 0.9 }); k.vz = 180; k.z = 4; k.setState('jump'); } });
} };
// 残骸重组：死后留下残骸，delay 秒内打碎（hits 下）就彻底死了，否则按 hp 比例站起来
MS_TRAIT_HOOKS.rebuild = { death(m, c) {
  const C = { delay: 4, hp: 0.5, hits: 3, max: 1, ...c }; if (m.mtKid && !m.mtRebuilt || (m.mtRebuilt || 0) >= C.max || m.msRaised) return;
  mtHoldRoom(0.4); const x = m.x, y = m.y, o = spawnMonster('mtRubble', x, y, { lvl: m.lvl }); o.hp = o.hpMax = C.hits; o.noLoot = true; o.name = m.name + '的残骸'; mtStat('rebuild');
  mtRubbleFx(o, C.delay); mtNet(o, 'mtRubble', { d: C.delay });
  msTicker(dt => {
    if (o.dead || o.remove) { if (o.dead) { mtText(o, '打碎了残骸', '#ffd23a'); msLog('solve', m, { id: 'rebuild' }); } return true; }
    o.msFuseT += dt; if (o.msFuseT < C.delay) return false;
    o.remove = true; o.dead = true; o.deadT = 9; fxBurst(x, y, 40, 190, '#ffd0a0'); sfx.boom(0.7); cam.shake = Math.max(cam.shake, 5);
    const k = mtSpawn(m, m.kind, x, y, { hp: C.hp }); k.mtRebuilt = (m.mtRebuilt || 0) + 1; mtText(k, '重新拼起来了！', '#ff9a5a', 14); return true; });
} };
function mtRubbleFx(o, d) { o.msFuseT = 0; o.msFuseMax = d; msHeadBar(o, () => o.msFuseT / d, '#ffb050', '重组中——打碎它', () => !o.dead && !o.remove); }
MS_MIRROR.mtRubble = (o, d) => { mtRubbleFx(o, d.d); msTicker(dt => { if (o.dead || o.remove) return true; o.msFuseT += dt; return false; }); };
// 同伴倒下：react = rage 狂暴 | heal 回血 | shield 套盾 | flee 吓跑 | revive 把它拉起来
function mtBond(e, c, t) {
  const C = { with: 'any', r: 220, react: 'rage', dur: 6, amt: 0.3, ...c }, W = C.with;
  if (W !== 'any' && !(W === 'same' ? t.kind === e.kind : [].concat(W).includes(t.kind)) || mtGap(e, t) > C.r || e.mtBondT > game.t) return;
  e.mtBondT = game.t + 2; warnMark(e, '#ff3a2a'); mtStat('bond');
  game.after(0.5, () => { if (e.dead || e.remove) return; if (C.say) mtText(e, C.say, '#ff9a6a', 13);
    if (C.react === 'heal') { const h = Math.round(e.hpMax * C.amt); e.hp = Math.min(e.hpMax, e.hp + h); addNumber(h, e.x, e.y, e.z + 30, { heal: true }); }
    else if (C.react === 'shield') msBuff(e, { kind: 'shield', target: 'self', dur: C.dur, amt: C.amt });
    else if (C.react === 'flee') e.mtFleeT = game.t + C.dur;
    else if (C.react === 'revive') mtRaise(e, { r: C.r, n: 1, window: 6, hp: C.amt });
    else msBuff(e, { kind: 'enrage', target: 'self', dur: C.dur, amt: C.amt }); });
}
function mtWeaken(e, c) { const per = c.per ?? 0.12, min = c.min ?? 0.4, k0 = e.mtWeak ?? 1, k = Math.max(min, k0 - per); if (k === k0) return; e.mtWeak = k; e.atk *= k / k0; e.hp = Math.max(1, Math.round(e.hp * (1 - per))); mtText(e, '胆子变小了', '#c8c8c8', 11); }

/* ================= 特性 ================= */
// 侧闪 / 绕背：附近有人出手就闪开（闪完 0.6 秒是破绽），counter = 闪完接一招
MS_TRAIT_HOOKS.sidestep = {
  precompile(D, c) { if (c.counter && c.counter.use) msNestA(D, c, '_A', c.counter); },
  update(m, c, dt) {
    if (!msAuth(m) || m.dead) return; const S = m.mtStep ??= { cd: rnd(0.6, 2), t: 0 }; S.cd -= dt;
    if (S.t > 0) { if ((S.t -= dt) <= 0 && m.free) mtSidestep(m, c, S); return; }
    if (S.cd > 0 || !m.free || m.stun > 0 || m.status && (m.status.bind || m.status.root || m.status.freeze)) return;
    const r = c.r || 90, t = msFoes(m).find(t => t.st === 'act' && t.actT < 0.35 && mtGap(t, m) < r + m.w && Math.sign(m.x - t.x || 1) === t.face);
    if (t) { S.t = 0.12; S.foe = t; fxAfterimage(m, '#b0e0ff'); }
  } };
function mtSidestep(m, c, S) {
  const t = S.foe, d = c.dist || 90, s = Math.sign(t.x - m.x) || 1; fxAfterimage(m, '#b0e0ff'); fxDust(m.x, m.y, 5, 14); sfx.swing(false);
  if (c.to === 'behind') { m.x = clamp(t.x + s * d * 0.7, 40, msRoomW() - 40); m.y = t.y; m.face = -s; } else { const up = m.y > DEPTH / 2; m.y = clamp(m.y + (up ? -1 : 1) * d * GR * 1.2, 8, DEPTH - 8); m.x = clamp(m.x - s * 18, 40, msRoomW() - 40); }
  m.invul = Math.max(m.invul, 0.22); S.cd = c.cd || 6; m.aiCd = Math.max(m.aiCd, 0.6); mtText(m, '闪！', '#c8f0ff'); mtStat('sidestep');
  if (c._A) (m.msQueue ??= []).unshift(c._A);
}
// 正面持盾：正面的伤害挡掉 block，绕背 / 抓取 / 打浮空击倒 / 重击破盾（晕 stun 秒，back 秒后重新举盾）。持盾时转身慢，可以绕
MS_TRAIT_HOOKS.frontShield = {
  spawn(m, c) { if (!msGuestSpawn()) mtShieldOn(m, c); }, puppet(m, c) { mtShieldOn(m, c); },
  update(m, c, dt) { const S = m.mtShield; if (!S) return; if (!S.up) { if ((S.t -= dt) <= 0) { S.up = true; fxAura(m, '#8ad8ff', 0.5); mtNet(m, 'mtShield', { u: 1 }); } return; } S.ft -= dt; m.superArmor = Math.max(m.superArmor || 0, 0.06); },
  post(m) { const S = m.mtShield; if (!S || !S.up || m.face === S.face) return; if (S.ft <= 0) { S.face = m.face; S.ft = 0.75; } else if (!m.act) m.face = S.face; else S.face = m.face; },
  damaged(m, c, a, dmg, crit, h) {
    const S = m.mtShield; if (!S || !S.up || m.msDisg) return; const C = { block: 0.85, heavy: 0.08, stun: 1.2, back: 7, ...c }, by = C.breakBy || ['back', 'grab', 'down', 'heavy'], f = m.puppet ? m.face : S.face;
    const hit = by.includes('back') && a && Math.sign(a.x - m.x || f) !== f || by.includes('grab') && (h.grab || h.grb) || by.includes('down') && (h.down || h.launch || h.spike) || by.includes('heavy') && dmg >= m.hpMax * C.heavy;
    if (hit) { S.up = false; S.t = C.back; S.mineT = game.t + 0.8; m.superArmor = 0; mtText(m, '破盾！', '#ffd23a', 16); fxBurst(m.x + f * 18, m.y, 50, 120, '#ffe0a0'); sfx.hit('crit', false); mtStat('shieldBreak'); msLog('solve', m, { id: 'frontShield' }); if (msAuth(m)) { addStatus(m, 'stun', C.stun, { force: true }); mtNet(m, 'mtShield', { u: 0 }); } return; }
    m.hp = Math.min(m.hpMax, m.hp + Math.round(dmg * C.block)); spark(m.x + f * 24, m.y, m.z + 55, '#cfe8ff', 5, 160, 0.25); mtStat('shieldBlock');
    if (!(m.mtShTxt > game.t)) { m.mtShTxt = game.t + 1.2; mtText(m, '格挡', '#a8d8ff', 11); }
  } };
function mtShieldOn(m, c) {
  const S = m.mtShield = { up: true, t: 0, face: m.face, ft: 0 };
  addFx({ x: m.x, y: m.y + 1, z: 0, dur: 1e9, update() { this.x = m.x; this.y = m.y + 1; if (m.dead || m.remove) this.t = this.dur; }, draw(g) {
    if (!S.up || c && c.plain || m.msDisg || !msShown(m)) return; const H = m.h * (m.scale || 1), X = sx(m.x) + m.face * (m.w + 12), Y = sy(m.y, m.z) - H * 0.48;
    g.save(); g.translate(X, Y); g.scale(m.face, 1); g.globalAlpha = 0.9; g.fillStyle = '#5a7aa0'; g.strokeStyle = '#122030'; g.lineWidth = 3; g.beginPath(); g.moveTo(-5, -H * 0.36); g.quadraticCurveTo(11, -H * 0.3, 11, 0); g.quadraticCurveTo(10, H * 0.26, -3, H * 0.4); g.quadraticCurveTo(1, 0, -5, -H * 0.36); g.closePath(); g.fill(); g.stroke();
    g.strokeStyle = '#d8ecff'; g.globalAlpha = 0.5 + 0.2 * Math.sin(game.t * 4); g.lineWidth = 2; g.beginPath(); g.moveTo(4, -H * 0.28); g.quadraticCurveTo(8, 0, 2, H * 0.28); g.stroke(); g.restore(); } });
}
MS_MIRROR.mtShield = (m, d) => { if (m.mtShield) m.mtShield.up = !!d.u; };
// 光环：haste 加速 | armor 减伤 | rage 攻击 | heal 回血（给同伴，amt = 每秒回多少，最多 5%；不给领主回，几个光环叠在一起也只算一份；携带者死了就没）；slow 减速 | silence 沉默（对玩家）；only = 只给这些怪
const MT_AURA_COL = { haste: '#ffe070', armor: '#8ad8ff', rage: '#ff6a4a', heal: '#8affb0', slow: '#8a9aff', silence: '#c080ff' };
MS_TRAIT_HOOKS.aura = { spawn(m, c) { if (!msGuestSpawn()) mtAuraOn(m, c); }, puppet(m, c) { mtAuraOn(m, c); } };
function mtAuraOn(m, c) {
  const C = { kind: 'rage', r: 180, amt: c && c.kind === 'heal' ? 0.03 : 0.25, ...c }, col = MT_AURA_COL[C.kind] || '#ffffff', foe = C.target === 'players' || C.kind === 'slow' || C.kind === 'silence'; let tk = 0;
  msGround((g, o) => { if (m.dead || m.remove || m.msDisg || !msShown(m)) { if (m.dead || m.remove) o.dur = 0; return; } const X = sx(m.x), Y = sy(m.y, 0); g.save(); g.globalAlpha = 0.5 + 0.15 * Math.sin(game.t * 3); g.strokeStyle = col; g.lineWidth = 2.5; g.setLineDash([14, 8]); g.lineDashOffset = -game.t * 26; g.beginPath(); g.ellipse(X, Y, C.r, C.r * GR, 0, 0, TAU); g.stroke(); g.globalAlpha = 0.09; g.fillStyle = col; g.fill(); g.restore(); });
  msTicker(dt => {
    if (m.dead || m.remove) return true; if ((tk -= dt) > 0 || m.msDisg) return false; tk = 0.5;
    if (foe) { const t = msSelf(); if (t && !t.dead && t.invul <= 0 && mtGap(t, m) < C.r) addStatus(t, C.kind === 'silence' ? 'silence' : 'slow', 0.8, { src: m }); return false; }
    if (!msAuth(m)) return false;
    for (const t of ents) if (mtAlly(m, t) && mtGap(t, m) < C.r && (!C.only || C.only.includes(t.kind))) mtAllyBuff(t, C.kind, C.amt); return false; });
}
function mtAllyBuff(t, kind, amt) {
  if (kind === 'heal') { if (t.boss || t.mtHealT > game.t) return; t.mtHealT = game.t + 0.45; const h = Math.round(t.hpMax * Math.min(amt, 0.05) * 0.5); if (t.hp < t.hpMax) { t.hp = Math.min(t.hpMax, t.hp + h); addNumber(h, t.x, t.y, t.z + 20, { heal: true }); } return; }
  const B = t.mtAu ??= {}; if (B[kind]) { B[kind].until = game.t + 0.8; return; }
  const b = B[kind] = { until: game.t + 0.8 }, k = 1 + amt; if (kind === 'rage') t.atk *= k; else if (kind === 'haste') t.speed *= k; else if (kind === 'armor') msMulSet(t, 'aura', 1 - amt);
  fxAura(t, MT_AURA_COL[kind], 0.5);
  msTicker(() => { if (t.dead || t.remove) return true; if (game.t < b.until) return false; delete B[kind]; if (kind === 'rage') t.atk /= k; else if (kind === 'haste') t.speed /= k; else if (kind === 'armor') msMulSet(t, 'aura', null); return true; });
}
// 同伴之间拉电弧 / 锁链：连上先闪 0.8 秒，之后线上每 tick 秒打一下（跳过去、绕开、先打死一端）
MS_TRAIT_HOOKS.chain = { spawn(m, c) { if (!msGuestSpawn()) mtChainOn(m, c); }, puppet(m, c) { mtChainOn(m, c); } };
const mtSegDist = (p, a, b) => { const ax = a.x, ay = a.y / GR, bx = b.x, by = b.y / GR, px = p.x, py = p.y / GR, dx = bx - ax, dy = by - ay, k = clamp(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1); return Math.hypot(px - ax - dx * k, py - ay - dy * k); };
function mtChainOn(m, c, life) {
  const C = { with: 'same', r: 200, tick: 0.5, dmg: 0.3, col: c && c.status === 'burn' ? '#ff9a4a' : c && c.status === 'poison' ? '#c080ff' : '#9ad8ff', ...c }, L = { o: null, t: 0, tk: 0 }, end = life ? game.t + life : 1e12; m.mtLink = L;
  const ok = o => !o.dead && !o.remove && !o.msDisg && mtGap(m, o) < C.r;
  addFx({ x: m.x, y: m.y, z: 0, dur: 1e9, update() { this.y = L.o ? Math.max(m.y, L.o.y) : m.y; if (m.dead || m.remove || game.t > end) this.t = this.dur; }, draw(g) {
    const o = L.o; if (!o || m.msDisg) return; const x0 = sx(m.x), y0 = sy(m.y, m.z + 48), x1 = sx(o.x), y1 = sy(o.y, o.z + 48), on = L.t > 0.8;
    g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = C.col; for (const [w, al, j] of on ? [[7, 0.25, 9], [2.5, 0.95, 7]] : [[2, 0.3 + 0.4 * (Math.floor(game.t * 12) % 2), 0]]) { g.lineWidth = w; g.globalAlpha = al; g.beginPath(); g.moveTo(x0, y0); for (let i = 1; i < 7; i++) g.lineTo(x0 + (x1 - x0) * i / 7 + rnd(-j, j) * 0.5, y0 + (y1 - y0) * i / 7 + rnd(-j, j)); g.lineTo(x1, y1); g.stroke(); } g.restore(); } });
  msTicker(dt => {
    if (m.dead || m.remove || game.t > end) { L.o = null; return true; } if (m.msDisg) return false;
    if (!L.o || !ok(L.o)) { L.t = 0; L.o = null; if ((L.sk = (L.sk || 0) - dt) > 0) return false; L.sk = 0.25; L.o = ents.filter(o => mtAlly(m, o) && ok(o) && (C.with === 'any' || o.kind === m.kind) && !(o.mtLink && o.mtLink.o === m)).sort((a, b) => mtGap(m, a) - mtGap(m, b))[0] || null; return false; }
    L.t += dt; if (L.t < 0.8 || (L.tk -= dt) > 0) return false; const t = msSelf(); if (!t || t.dead || t.ghost || t.invul > 0 || t.z > 40 || mtSegDist(t, m, L.o) > 14 + t.w) return false;
    L.tk = C.tick; applyHit(m, t, { dmg: C.dmg, stun: 0.16, knock: 0, hs: 0.03, snd: 'fire', elem: C.status === 'burn' ? 'fire' : undefined }, { proj: true, src: { x: t.x - t.face * -10, y: t.y, z: 0, face: -t.face } }); if (C.status) addStatus(t, C.status, 1.2, { src: m, dps: MS_DOT[C.status] ? m.atk * 0.05 : 0 }); mtStat('chainHit'); return false; });
}
// 伪装：扮成物件（corpse 倒在地上的尸体 | statue 石化的自己 | chest | cage | musicBox | barrel），靠近 r 或打到它才现身，现身前抖 tell 秒；then = 现身先手一招
MS_TRAIT_HOOKS.disguise = {
  precompile(D, c) { if (c.then && c.then.use) msNestA(D, c, '_A', c.then); },
  spawn(m, c, o) { if (msGuestSpawn() || o && (o.boss || o.elite) || m.mtKid || game.mtNoDisguise) return; mtDisgOn(m, c); }, puppet(m, c) { if (!m.boss && !m.elite && !m.mtSeen) mtDisgOn(m, c); },
  update(m, c) { if (!m.msDisg || !msAuth(m) || m.msDisg.t) return; const r = c.r || 80; if (c.reveal !== 'hit' && msFoes(m).some(t => mtGap(t, m) < r + m.w) || m.stT > 25 && m.msDisg.born + 25 < game.t) mtReveal(m, c); },
  damaged(m, c) { if (m.msDisg && !m.msDisg.t) { if (msAuth(m)) mtReveal(m, c, true); else mtDisgOff(m); } } };
function mtDisgOn(m, c) {
  const model = m.model, as = c.as || 'chest'; m.msDisg = { model, t: 0, born: game.t }; m.msIdle = 'still'; m.aiCd = 1e9; m.mtPoseHold = as === 'corpse';
  if (as === 'corpse' || as === 'statue') m.model = new MtSelfProp(m, model, as);
  else { m.model = new MtObjModel(as, { chest: '#a8703a', cage: '#8a8a9a', musicBox: '#c88ad8', barrel: '#9a6a3a' }[as] || '#9a8a78', as === 'cage' ? 92 : 62); m.model.ent = m; }
}
class MtSelfProp {   // 用自己的精灵扮：尸体 = 倒地的姿势；石像 = 变灰、一动不动
  constructor(m, model, as) { this.m = m; this.model = model; this.as = as; this.skel = model.skel || { map: {} }; }
  get loopRate() { return null; }
  draw(c, pose, t, o) { const m = this.m, sh = m.msDisg && m.msDisg.t ? Math.sin(game.t * 70) * 2.5 : 0; c.save(); c.translate(sh, 0);
    if (this.as === 'statue') { c.filter = 'grayscale(1) brightness(0.8) contrast(1.1)'; this.model.draw(c, { ...m.mtPose0 || (m.mtPose0 = { ...pose }) }, 0, o); c.filter = 'none'; } else this.model.draw(c, pose, t, o); c.restore(); }
}
function mtReveal(m, c, hit) { const tell = hit ? 0.15 : c.tell ?? 0.5; m.msDisg.t = game.t + tell; m.mtTell = m.msDisg.t; mtNet(m, 'mtReveal', {}); sfx.swing(false);
  game.after(tell, () => { if (m.dead || m.remove) return; mtDisgOff(m); m.aiCd = hit ? 0.8 : 0.2; mtText(m, hit ? '被识破了！' : '现身！', hit ? '#ffd23a' : '#ff6a4a', 15); mtStat(hit ? 'disgSeen' : 'disgAmbush'); if (hit) addStatus(m, 'stun', 1, { force: true }); else if (c._A) (m.msQueue ??= []).unshift(c._A); }); }
function mtDisgOff(m) { if (!m.msDisg) return; m.model = m.msDisg.model; m.msDisg = null; m.mtSeen = true; m.msIdle = null; m.mtPoseHold = false; fxBurst(m.x, m.y, 40, 140, '#e8d8c0'); m.play('idle', true); }
MS_MIRROR.mtReveal = m => mtDisgOff(m);
// 残血变快 / 变凶：{ at: 0.4, speed: 1.3, atk: 1 }
MS_TRAIT_HOOKS.lowHp = { update(m, c) { if (m.mtLow || !msAuth(m) || m.hp > m.hpMax * (c.at ?? 0.4)) return; m.mtLow = true; m.speed *= c.speed || 1.3; if (c.atk) m.atk *= c.atk; if (c.sa) m.superArmor = Math.max(m.superArmor || 0, c.sa); fxAura(m, '#ff5a3a', 0.8); mtText(m, c.say || '拼命了！', '#ff6a4a', 13); } };
// 点名（哥布林十夫长）：每隔 every 秒点一个身边的哥布林，它全身发黄，1 秒后自爆（先杀十夫长 / 拉开距离 / 抢先打死它）
MS_TRAIT_HOOKS.cmd = { update(m, c, dt) {
  if (!msAuth(m) || (m.mtCmdT = (m.mtCmdT ?? 4) - dt) > 0 || m.busy) return; m.mtCmdT = c.every || 9;
  const g = ents.filter(t => mtAlly(m, t) && t.free && mtGap(m, t) < (c.r || 320) && t.def_.msAll && t.def_.msAll.some(A => A.ms === 'explode')).sort((a, b) => a.hp / a.hpMax - b.hp / b.hpMax)[0]; if (!g) return;
  mtText(m, '你，上！', '#ffe070', 15); fxAura(g, '#ffe070', 1); warnMark(g, '#ffe070'); (g.msQueue ??= []).unshift(g.def_.msAll.find(A => A.ms === 'explode')); mtStat('cmd'); } };
// 怕某种属性：{ elem: 'fire', mult: 2 }（打中多掉血 + 打断）
MS_TRAIT_HOOKS.weakTo = { damaged(m, c, a, dmg, crit, h) { const el = h.elem || (a && a.act && a.act.elem) || (a && a.atkElem); if (el !== c.elem || !msAuth(m)) return; m.hp = Math.max(0, m.hp - Math.round(dmg * ((c.mult || 2) - 1))); if (!(m.mtWkT > game.t)) { m.mtWkT = game.t + 1; mtText(m, '弱点！', '#ffd23a', 14); } } };
// 受击喷一摊：{ zone, r, linger, chance, cd }
MS_TRAIT_HOOKS.hitPool = { damaged(m, c) { if (!msAuth(m) || m.mtHpT > game.t || Math.random() > (c.chance ?? 0.35)) return; m.mtHpT = game.t + (c.cd ?? 4); const L = [[Math.round(m.x), Math.round(m.y)]], p = mtPoolP(c); msPoolDrop(m, p, L, true); mtNet(m, 'mtPool', { p, l: L }); } };
const mtPoolP = c => ({ zone: c.zone || 'poison', r: c.r || 50, linger: c.linger || 3, tick: 0.5, frac: c.frac ?? 0.01, boom: 1.2, dmg: 0, ...(c.col ? { col: c.col } : {}) });
MS_MIRROR.mtPool = (m, d) => msPoolDrop(m, d.p, d.l, true);
// 命中玩家时有几率生一只小怪：{ kind, chance }
MS_TRAIT_HOOKS.spawnOnHit = { spawn(m) { m.mtOnHit = true; }, hit(m, c, t) { if (!msAuth(m) || Math.random() > (c.chance ?? 0.15) || !MON[c.kind] || skyAlive(c.kind) >= (c.max || 3)) return; mtSpawn(m, c.kind, t.x + rnd(-40, 40), t.y, { hp: 0.5 }); } };
// 定时从身上震一圈：{ every, r, dmg, status, windup }
MS_TRAIT_HOOKS.pulse = { precompile(D, c) { msNestA(D, c, '_A', { use: 'aoe', shape: 'circle', at: 'self', r: c.r || 110, windup: c.windup || 0.7, dmg: c.dmg ?? 0.4, status: c.status, col: c.col, down: false }); },
  update(m, c, dt) { if (!msAuth(m) || (m.mtPuT = (m.mtPuT ?? rnd(2, c.every || 5)) - dt) > 0 || m.busy) return; m.mtPuT = c.every || 5; (m.msQueue ??= []).push(c._A); } };
// 放着不管会长大：{ after, scale, speed, atk }
MS_TRAIT_HOOKS.grow = { update(m, c, dt) { if (m.mtGrown || !msAuth(m)) return; m.mtGrT = (m.mtGrT || 0) + dt; if (m.mtGrT < (c.after || 8)) return; m.mtGrown = true; m.scale *= c.scale || 1.25; m.speed *= c.speed || 1.15; m.atk *= c.atk || 1.25; m.hpMax = Math.round(m.hpMax * 1.2); m.hp = Math.min(m.hpMax, Math.round(m.hp * 1.2)); fxAura(m, '#ff8a4a', 1); mtText(m, '长大了！', '#ff9a5a', 14); } };
// 命中回调：怪物打到玩家后（spawnOnHit 用）
{ const ph0 = game.onPlayerHurt; game.onPlayerHurt = function (p, dmg, a) { const r = ph0.call(this, p, dmg, a); if (a && a.mtOnHit && a.def_ && dmg > 0) msTraitCall(a, 'hit', p); return r; }; }
// 逃跑（被吓到 / 偷了东西）：远离最近的玩家；返回 true = 这一帧不跑 AI（msTick 调）
function mtRunaway(m, dt) {
  const B = m.mtBag; if (B && game.t > B.until) { mtText(m, B.amt ? '带着钱溜了！' : '溜了……', '#c8c8c8', 13); fxDust(m.x, m.y, 12, 26); m.remove = true; m.dead = true; m.deadT = 9; mtStat('stealEscape'); return true; }
  if (!B && !(m.mtFleeT > game.t) || !m.free || m.stun > 0) return false; mtFlee(m, dt, B ? B.sp : m.speed * 1.5); return true;
}
function mtFlee(m, dt, spd) { const P = msFoes(m).sort((a, b) => Math.abs(a.x - m.x) - Math.abs(b.x - m.x))[0]; if (!P || !m.free) return; const W = msRoomW(); let d = Math.sign(m.x - P.x) || 1; if (m.mtFleeD && !(m.x < 60 || m.x > W - 60)) d = m.mtFleeD; if (d > 0 && m.x > W - 70 || d < 0 && m.x < 70) d = m.mtFleeD = -d; m.vx = d * spd; m.vy = (P.y > DEPTH / 2 ? -1 : 1) * spd * 0.25; m.face = d; m.setState('run'); m.aiCd = Math.max(m.aiCd, 0.4); }

/* ================= 技能 ================= */
// 滚地投射物（雪球、酒桶、铁球：贴着地滚，跳起来躲）/ 弹墙投射物（碰到墙和上下边会弹回来）
function msRollShot(e, p, pl) {
  const roll = p.mode === 'roll', R = roll ? Math.max(20, p.size * 0.8) : p.size * 0.6, col = msCol(p), W = msRoomW(); sfx.swing(true);
  for (let i = 0; i < p.n; i++) spawnProj({ owner: e, x: e.x + e.face * 24, y: clamp(e.y + (i - (p.n - 1) / 2) * 34, 8, DEPTH - 8), z: roll ? 0 : 44, vx: e.face * p.speed * (roll ? 0.8 : 1), vy: roll ? 0 : (i % 2 ? -1 : 1) * p.speed * 0.45, life: roll ? 3 : 3.2, w: roll ? 18 : 10, d: roll ? 14 : 10, h: roll ? 34 : 14, face: e.face, pierce: true, shadow: R * 0.7, spin: 0,
    hit: msHit(p, roll ? { stun: 0.4, knock: 200, hs: 0.07, down: true, rep: 1 } : { stun: 0.3, knock: 90, hs: 0.05, rep: 0.8 }),
    update(q, dt) { q.spin += dt * (roll ? 9 : 14) * Math.sign(q.vx); if (roll) { if (Math.random() < 0.4) fxDust(q.x, q.y, 1, 8); return; } if (q.y < 10 && q.vy < 0 || q.y > DEPTH - 10 && q.vy > 0) { q.vy *= -1; sfx.hit('blunt', false); } if (q.x < 30 && q.vx < 0 || q.x > W - 30 && q.vx > 0) { q.vx *= -1; q.face *= -1; sfx.hit('blunt', false); } },
    draw(c, q) { const X = sx(q.x), Y = sy(q.y, q.z) - (roll ? R : 0); c.save(); c.translate(X, Y); c.rotate(q.spin); c.fillStyle = shade(col, -0.1, 1); c.strokeStyle = '#140c18'; c.lineWidth = 2.5; c.beginPath(); c.arc(0, 0, R, 0, TAU); c.fill(); c.stroke(); c.fillStyle = shade(col, 0.35, 1); c.beginPath(); c.arc(-R * 0.3, -R * 0.3, R * 0.32, 0, TAU); c.fill(); c.strokeStyle = shade(col, -0.4, 1); c.lineWidth = 2; c.beginPath(); c.arc(0, 0, R * 0.62, 0.4, 2.2); c.stroke(); c.restore(); } });
}
// 边打边退：放一发 shot，然后往后滑开 back 距离（追上去、堵墙角）
defineMonSkill('retreatShot', { clip: 'throw', desc: '射一发就后撤', defaults: { shot: { mode: 'straight' }, back: 170, backSpeed: 320, backDelay: 0.25 }, range: [60, 420], dy: 60, cd: [3, 4.4], ranged: true,
  act: p => { const S = { ...MON_SKILLS.shot.defaults, dmg: 0.8, elem: p.elem, ...p.shot }; if (p.col) S.col = p.col; if (p.n) S.n = p.n; if (p.mode) S.mode = p.mode; if (p.status && !S.status) S.status = p.status; const T = (S.at || 0.45) + p.backDelay, D = p.back / p.backSpeed;
    return { dur: T + D + 0.25, events: [evAt(S.at || 0.45, e => msShoot(e, S)), evAt(T, e => { fxDust(e.x, e.y, 5, 14); sfx.swing(false); })], update: e => { e.vx = e.actT >= T && e.actT < T + D ? -e.face * p.backSpeed : 0; } }; } });
// 控线召唤：刷 n 只傀儡并拉一根看得见的线，主控一死傀儡全崩
defineMonSkill('tether', { clip: 'cast', sa: true, desc: '控线召傀儡', defaults: { kind: null, n: 2, max: 3, collapse: true, windup: 0.9, hp: 0.6, col: '#e0a0ff' }, range: [0, 900], dy: 900, cd: [12, 16],
  cond: p => m => !m.mtKid && !!MON[p.kind] && ents.filter(e => e.mtBy === m && !e.dead).length < Math.max(1, p.max - p.n + 1),
  act: p => ({ dur: p.windup + 0.4, onStart: e => telegraph({ x: e.x + e.face * 70, y: e.y, r: 60, dur: p.windup, col: p.col, mark: true }), events: [evAt(p.windup, e => { if (e.puppet) return; const L = []; for (let i = 0; i < p.n; i++) { const k = mtSpawn(e, p.kind, e.x + e.face * (60 + i * 46), e.y + (i % 2 ? 26 : -26), { hp: p.hp }); k.mtBy = e; L.push(k); } fxBurst(e.x + e.face * 70, e.y, 40, 150, p.col); sfx.buff(); mtTetherFx(e, L, p.col); mtNet(e, 'mtTether', { o: L.map(k => k.nid || 0), c: p.col }); mtStat('tether');
    if (p.collapse) msTicker(() => { if (!e.dead && !e.remove) return L.every(k => k.dead); for (const k of L) if (!k.dead) { mtText(k, '线断了', '#e0c0ff'); k.hp = 0; killEnt(k, game.player || k, {}); } return true; }); })] }) });
function mtTetherFx(m, L, col) { for (const k of L) if (k) addFx({ x: k.x, y: k.y, z: 0, dur: 1e9, update() { this.y = Math.max(m.y, k.y) - 1; if (m.dead || m.remove || k.dead || k.remove) this.t = this.dur; }, draw(g) { const x0 = sx(m.x), y0 = sy(m.y, m.z + 80), x1 = sx(k.x), y1 = sy(k.y, k.z + k.h * (k.scale || 1)); g.save(); g.globalAlpha = 0.75; g.strokeStyle = col; g.lineWidth = 1.6; for (const s of [-7, 7]) { g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo((x0 + x1) / 2 + s, Math.min(y0, y1) - 50, x1 + s, y1); g.stroke(); } g.restore(); } }); }
MS_MIRROR.mtTether = (m, d) => mtTetherFx(m, (d.o || []).map(id => msNetEnt(id)).filter(Boolean), d.c);
// 偷钱就跑：摸到人就带走一点金币（很少），flee 秒内打倒它连本带利掉出来，跑掉就没了
defineMonSkill('steal', { clip: 'club', desc: '偷钱就跑', defaults: { reach: 60, fleeSpeed: 420, flee: 5, windup: 0.45, dmg: 0.4 }, range: p => [0, p.reach], cd: [6, 9], cond: () => m => !m.mtBag && !m.mtKid,
  act: p => ({ dur: p.windup + 0.4, hits: [{ t0: p.windup, t1: p.windup + 0.1, box: [0, p.reach, 20, 0, 90], ...msHit(p, { stun: 0.2, knock: 30, snd: 'slash' }), onHit: (a, t) => mtStealHit(a, t, p) }] }) });
// 偷的是被打中的人自己的钱包（谁挨打谁结算）：本机扣掉、记在这只怪身上；组队时队员告诉主机“它得手了”，主机让它背着包逃跑，打倒它的消息回来时各人拿回自己的
function mtStealHit(m, t, p) {
  if (!t || t !== msSelf() || t.summon || m.mtBag && m.mtBag.amt || m.mtKid) return;
  const amt = Math.max(0, Math.min(Math.round((m.lvl - (m.lvUp || 0)) * 12), Math.floor((game.gold || 0) * 0.005))); game.gold -= amt;
  mtText(m, amt ? '偷走了 ' + amt + ' 金币！' : '摸了个空', '#ffd23a', 14); mtStat('steal');
  mtBagOn(m, { amt, flee: p.flee, sp: p.fleeSpeed }); if (m.puppet) { if (typeof coop !== 'undefined') coop.send({ k: 'steal', id: m.nid }); } else mtNet(m, 'mtBag', { f: p.flee });
}
function mtBagOn(m, o) {
  if (m.mtBag) { m.mtBag.amt = Math.max(m.mtBag.amt, o.amt || 0); return; }
  m.mtBag = { amt: o.amt || 0, until: game.t + (o.flee || 5), sp: o.sp || 420 }; addFx({ x: m.x, y: m.y + 1, z: 0, dur: 1e9, update() { this.x = m.x; this.y = m.y + 1; if (m.dead || m.remove) this.t = this.dur; }, draw(g) { const X = sx(m.x) - m.face * 14, Y = sy(m.y, m.z + 62); g.save(); g.fillStyle = '#c8a050'; g.strokeStyle = '#2a1a08'; g.lineWidth = 2.5; g.beginPath(); g.arc(X, Y, 13, 0, TAU); g.fill(); g.stroke(); g.restore(); uiTextWorld2(g, '$ ' + Math.max(0, m.mtBag.until - game.t).toFixed(1), X, Y - 20, '#ffd23a'); } });
}
MS_MIRROR.mtBag = (m, d) => mtBagOn(m, { flee: d.f });
// 队员：快照里的持续状态（net/coop.js snapshot）→ 傀儡补上：现身、火盆、顺序标记、护壳、破盾
function mtNetState(m, x) {
  if (!x) { if (m.rrShell) rrShellOff(m); return; } const [seen, lit, mark, n, max, broke, champ] = x, P = rrNow(); champNet(m, champ);
  if (seen && m.msDisg) mtDisgOff(m);
  if (m.kind === 'rrLamp' && !!m.mtOff === !!lit) rrLampSet(m, !!lit);
  if (mark && !m.rrMark && P) rrMarkFx(m, m.rrMark = mark, P);
  if (n) { if (!m.rrShell) rrShellOn(m, max); m.rrShell.n = n; } else if (m.rrShell) rrShellOff(m);
  if (m.mtShield && (broke || !(m.mtShield.mineT > game.t))) m.mtShield.up = !broke;   // 我刚在本地打破的：主机确认之前别又举起来
}
// 主机：队员报告自己被这只怪偷了（net/coop.js）
function mtGuestRobbed(m) { const A = m.def_ && m.def_.msAll && m.def_.msAll.find(A => A.ms === 'steal'); if (!A || m.dead || m.remove || m.mtBag || m.mtKid) return; mtBagOn(m, { flee: A.p.flee, sp: A.p.fleeSpeed }); mtNet(m, 'mtBag', { f: A.p.flee }); }
// 钻地：钻进地里（打不到）追到脚下，红圈 windup 秒后冲出来把人顶飞；冲出来后 0.8 秒是破绽
defineMonSkill('burrow', { clip: 'charge', sa: true, desc: '钻地突袭', defaults: { dur: 1.4, windup: 0.7, r: 60, speed: 260, dmg: 1, launch: 300 }, range: [60, 700], dy: 400, cd: [7, 10],
  act: p => { const T0 = 0.35, T1 = T0 + p.dur, T2 = T1 + p.windup; return { dur: T2 + 0.8, invul: [T0, T2], hurtH: 60,
    onStart: e => { fxDust(e.x, e.y, 10, 22); e.mtUnder = false; }, onEnd: e => { e.mtUnder = false; e.vx = e.vy = 0; },
    update: e => { const t = e.actT, pl = game.player; if (t >= T0 && t < T2) e.mtUnder = true; if (t >= T0 && t < T1 && pl && !e.puppet) { const dx = pl.x - e.x, dy = pl.y - e.y, d = Math.hypot(dx, dy) || 1, k = Math.min(1, d / 20); e.vx = dx / d * p.speed * k; e.vy = dy / d * p.speed * 0.6 * k; } else if (t >= T1) e.vx = e.vy = 0; if (e.mtUnder && Math.random() < 0.4) fxDust(e.x + rnd(-12, 12), e.y, 2, 9, '#7a5a34'); },
    events: [evAt(T0, e => { e.mtUnder = true; fxDust(e.x, e.y, 12, 26, '#7a5a34'); }), evAt(T1, e => telegraph({ x: e.x, y: e.y, r: p.r, dur: p.windup, col: msCol(p), fire: g => { if (e.dead) return; e.mtUnder = false; fxDust(g.x, g.y, 16, 34, '#8a6a44'); fxShock(g.x, g.y, p.r * 1.2, msCol(p)); sfx.boom(0.6); cam.shake = Math.max(cam.shake, 5); msArea(e, g.x, g.y, p.r, p); } }))] }; } });
{ const d0 = Ent.prototype.draw; Ent.prototype.draw = function (c) { if (!this.mtUnder) { d0.call(this, c); return; } const X = sx(this.x), Y = sy(this.y, 0); c.save(); c.fillStyle = '#5a4026'; c.strokeStyle = '#2a1a0c'; c.lineWidth = 2.5; c.beginPath(); c.ellipse(X, Y, 26, 13 + Math.sin(game.t * 20) * 2, 0, Math.PI, TAU); c.closePath(); c.fill(); c.stroke(); c.restore(); }; }
// 复活尸体：读条 cast 秒，把 window 秒内倒在附近的同伴拉起来（打断读条、先杀术士）
defineMonSkill('raise', { clip: 'cast', desc: '复活同伴', defaults: { r: 260, n: 1, window: 6, hp: 0.4, cast: 1, col: '#9affc0' }, range: [0, 900], dy: 900, cd: [8, 11],
  cond: p => m => mtCorpses(m, p).length > 0,
  act: p => ({ dur: p.cast + 0.4, onStart: e => { for (const C of mtCorpses(e, p).slice(0, p.n)) telegraph({ x: C.x, y: C.y, r: 34, dur: p.cast, col: p.col, mark: true }); mtText(e, '起来！', p.col, 13); }, events: [evAt(p.cast, e => { if (!e.puppet) mtRaise(e, p); })] }) });
const mtCorpses = (m, p) => MT_CORPSES.filter(C => MON[C.kind] && game.t - C.t < p.window && mtGap(m, C) < p.r).reverse();
function mtRaise(m, p) { for (const C of mtCorpses(m, p).slice(0, p.n)) { MT_CORPSES.splice(MT_CORPSES.indexOf(C), 1); const k = mtSpawn({ ...C, team: m.team }, C.kind, C.x, C.y, { hp: p.hp, raised: true }); fxAura(k, '#9affc0', 0.9); fxBurst(C.x, C.y, 40, 140, '#9affc0'); mtText(k, '又站起来了！', '#9affc0', 13); mtStat('raise'); } }
// 放电连线（技能版）：接下来 dur 秒和最近的同伴连一条会伤人的线
defineMonSkill('chain', { clip: 'cast', desc: '和同伴拉电弧', defaults: { with: 'same', r: 220, tick: 0.5, dmg: 0.3, dur: 5 }, range: [0, 700], dy: 700, cd: [9, 12],
  cond: p => m => !(m.mtLink && m.mtLink.o) && ents.some(o => mtAlly(m, o) && (p.with === 'any' || o.kind === m.kind) && mtGap(m, o) < p.r),
  act: p => ({ dur: 0.9, events: [evAt(0.5, e => mtChainOn(e, p, p.dur))] }) });

/* ================= 装到怪物 / 地下城上 ================= */
// MON_IDENTITY[kind] = { s: [招式 spec], t: 特性, a: 行为原型, c: { 招式序号: clip } }；DUNGEON_IDENTITY[id] = { name, tip, rule, mobs }（content/monsters/identity.js）
function applyMonIdentity(IDS, MAPS) {
  for (const [kind, I] of Object.entries(IDS)) {
    const D = MON[kind]; if (!D || D.msObj || D.boss_ || D.msKit) continue;   // 领主有自己的机制套件，不动
    const legacy = !D.msArch, A = MS_ARCH[I.a] || D.msArch || MS_ARCH.aggressive;
    const T = { ...(legacy ? {} : D.msTraits && D.msTraits.immune ? { immune: D.msTraits.immune } : {}), ...I.t };
    D.msKind = D.msKind || kind; D.msTraits = T; D.msSa = T.sa; D.msAll = []; if (!legacy) D.msArch = A;
    const clip = n => (D.clips && D.clips[n] || BEAST_CLIPS[n] ? n : null), old = D.attacks || [];
    const mk = s => { const S = MON_SKILLS[s.use]; if (!S) throw new Error('小怪特色：技能库里没有 ' + s.use); return monSkill((s.clip ? clip(s.clip) : clip(S.clip)) ? s : { ...s, clip: (S.ranged ? clip('throw') : null) || (old[0] && old[0].clip) || 'club' }, D); };
    const add = D.coward ? [] : I.s.map(mk); for (const A of add) A.sig = true; if (D.coward) D.mtSteal = I.s.filter(s => s.use === 'steal').map(mk)[0];   // 胆小哥布林：自己的逃跑 AI（monsters.js cowardAI），只在擦肩而过时偷一把
    D.attacks = legacy ? [...old.map((O, i) => ((I.keep ? I.keep.includes(i) : !add.length) ? O : { ...O, cond: () => false })), ...add] : add;
    if (!legacy) { D.pref = I.pref ?? A.pref; D.speed = I.speed ?? A.speed; }
    msTraitPrecompile(D);
    D.summons = [...new Set([...(D.summons || []), ...regionKinds([I.s, T])])].filter(k => MON[k]);
    if (legacy) { const os = D.onSpawn; D.onSpawn = (m, o) => { if (os) os(m, o); mtLegacySpawn(m, o); }; }
  }
  for (const [id, G] of Object.entries(MAPS)) { const D = DUNGEONS[id]; if (!D) continue; if (G.mobs) D.mobs = [...G.mobs.filter(([k]) => MON[k]), ...D.mobs.filter(([k, w]) => (!(w > 0) || D.abyss) && !G.mobs.some(q => q[0] === k)).map(([k]) => [k, 0])];   /* 权重 0 的只为预载精灵，留着；深渊派对的波次还会点名用原来的怪 */ if (G.rule) D.roomRule = { ...G.rule, label: G.name, counter: G.tip }; }
}
// 老区域的小怪（哥布林、牛头人、猫妖……）：手写 AI 外面包一层机制 AI，特性 / 连招队列才会跑
function mtLegacySpawn(m, o) {
  const D = m.def_, T = D.msTraits || {}; m.msHome = m.x;
  if (T.immune) m.statusImmune = { ...(m.statusImmune || {}), ...Object.fromEntries(T.immune.map(k => [k, 1])) };
  const X = msDeathExplode(D); if (X) { const d0 = m.onDeath; m.onDeath = a => { if (d0) d0.call(m, a); msExplodeAt(m, m.x, m.y, X, null); }; }
  if (T.regen) m.msRegen = { rate: 0.006, delay: 4, ...T.regen, last: game.t, tick: 0 };
  msTraitCall(m, 'spawn', o || {}); if (!m.msDrive) msDriveLegacy(m);
}
