/* =====================================================================
   怪会叫、会说话；曲子和环境声跟着战况走（docs/SOUND.md）
   - 不改任何招式 / 受击代码：每帧看一眼场上的怪，状态变了就出声（组队队员那边的傀儡也一样，各人听各人的）
   - 出声的规矩：要躲的先响（出招的叫声音量最大、不受限），挨打的有间隔，同一瞬间死一片只响三声、错开一点
   - 台词：头顶冒泡，同时最多两句，隔 2.2 秒以上；只是气氛，不写任何和躲招有关的话（那是预警的事）
   ===================================================================== */
// 怪 → 嗓子。按顺序匹配 kind，前面的优先；同一种嗓子里每种怪音高不同（体型 + 名字散列）
const VOX_OF = [
  [/^goblinChief|^goblinShaman|^catapultCommander|goblin|^fireChief|^blueGoblin|^plague$/i, 'goblin'],
  [/^labMechTau|^mechKing|^rx78|^gt9600|^cerbCage|sawCart|Cannon$|cannon|^kartelRider|^iceCart|^pwHauler|^labWalker|^pwTitan|^steamBoiler/i, 'mech'],
  [/^tau|^bull|^minius/i, 'tau'],
  [/^giantRat|^maneater|^ratman/i, 'rat'],
  [/^cat(?!apult)|Cat$/i, 'cat'],
  [/zombie|ghoul|^corpse|thief$|^binness|Victim|^anMob_fogling|^atFog|^atCrew|^siRaidMob_phantomAdd/i, 'zombie'],
  [/skel|^bone|^kain$|^kainPast|^morgan|^apophis|^plagueHeadless/i, 'skel'],
  [/ghost|wraith|^soul|shade|^burst|^riftEcho|^phantom|wisp|echo|^siRaidBoss_phantom|^siRaidBoss_nightmare|^hughes|^iceSprite|^fireSpirit/i, 'ghost'],
  [/golem(?!Master)|^cursedStone|goliath|^titan|^atlas|^platani|^dragonStatue|^anMob_slag|^atSlag|^ozma_golem|^kuniTotem/i, 'golem'],
  [/robot|^ivan|^bmEye|^labIvan|^pwLineman|^gasBot|^anElite_egale|^donnier/i, 'robot'],
  [/toy|^charlie/i, 'toy'],
  [/spider|^ekloso|^pwTaran/i, 'spider'],
  [/larva|bug|^bugKing|worm|crawler|leech|brood|polyp|flesh|infect|^anBoss_heart|^atHeart|^plagueHeart|^anMob|^pwSlag|^anBoss_hatch/i, 'worm'],
  [/octo|squid|^lotus/i, 'squid'],
  [/slime|^pwGoo|^siRaidBoss_grumi/i, 'slime'],
  [/treant|flower|^rodin|^gardener/i, 'plant'],
  [/wyvern|hawk|^pwFlyer/i, 'bird'],
  [/skasa|^spiz|dragon(?!man|Cannon|Statue)|^ozma_boss_despair_lunen|^siRaidMob_genbu/i, 'dragon'],
  [/tiger|^sabertooth|^cerberus|chaosBeast|^siRaidBoss_myungho/i, 'tiger'],
  [/ape$|yeti|^snowApe|^yaksha|^seski/i, 'ape'],
  [/hound|^dogman/i, 'hound'],
  [/eye|gazer|^sinEye|^siRaidMob_watcher|^siRaidMob_sirocoShard|^lawOrb/i, 'eye'],
  [/giant|^lik$|^pwBotura|^atTartan|^atMateka|^anBoss_mateka|^utara|^pwAvenger|^pwPit|^pwMagnium|^pwParis/i, 'giant'],
  [/^pw(Granet|Thrower|Leaver|Charger|Great)|^snowballRului|^kongkong|^atImp|^fireSeed|^kargo|^puppeteer|^siRaidMob_disguiser/i, 'child'],
  [/^maid|rose|mermaid|^madBanditF|^sniperAlleg|^burningHera|^siRaidBoss_haniel|^witCharm|^irisBard|^siRaidBoss_(lena|crone|luxi)|^luxi|^siRaidMob_(maid|kula|tanna)|^siRaidBoss_kulaTanna|^flameMage|^frostMage|^painVita|^siRaidBoss_vita|agnes|^kartelMedic|^bantuMedusa|^ozma_boss_despair_phylis/i, 'woman'],
  [/knight|headless|^expeller|^skyExpeller|^seghart|paladin|Guard$|^lucas|^ozma_gate|^gatekeeper|^siRaidBoss_gatekeeper|^lawWarden|^jailer|^boroding|^dragonman|^marcel|^nightmareBlade|^ktShield|^kartelVanguard|^anBoss_boarder|^atBoarder/i, 'knight'],
  [/gbl|priest|cultist|shaman|caster|seer|acolyte|^searchPriest|grim|binder|^nilbas|^ozma_archer/i, 'cult'],
  [/^ozma|^anElite|^anBoss|^at(Egale|Nelbe)|siroco|^siRaidBoss|^diregie|devour|^painNex|^nex|^assassin|^aquiles|^iceLurker|^riftStalker|^riftKeeper|^pw(Patris|Ferman|Samuel)/i, 'demon'],
];
const VOX_REF = { rat: 46, goblin: 72, tau: 118, cat: 86, zombie: 98, skel: 98, ghost: 84, golem: 115, robot: 80, mech: 100, spider: 58, worm: 66, slime: 46, squid: 70, plant: 112, bird: 76, dragon: 120, man: 104, woman: 102, knight: 116, cult: 98, child: 62, toy: 84, demon: 120, eye: 74, giant: 135, hound: 72, tiger: 80, ape: 110 };
const voxCache = {};
// { fam, pitch } 或 null（摆设不出声）
function voxOf(kind) {
  if (kind in voxCache) return voxCache[kind];
  const D = MON[kind], real = kind === 'lucasClone' ? 'lucas' : D && D.msShadeOf; if (real) return voxCache[kind] = voxOf(real);   // 分身和真身叫得一模一样
  if (!D || D.msObj || D.mute || /^(ms|mt|rr|rmObj|pw(Valve|Lever|Breaker|Cab|Rod|Cage|Root|Core|Generator)|abyss|bmPillar|bmBarricade|wcCore|crocPillar|fladinBomb|belitRock|tgBonfire|youngIce|iceBlock|prCage|darkBomb|kuniTotem|hokeyHawkX|siRaidMob_gate$)/.test(kind)) return voxCache[kind] = null;
  const fam = (VOX_OF.find(([re]) => re.test(kind)) || [0, 'man'])[1]; let s = 7; for (const ch of kind) s = (s * 31 + ch.charCodeAt(0)) % 9973;
  return voxCache[kind] = { fam, pitch: clamp(Math.pow((D.h * (D.scale || 1)) / VOX_REF[fam], -0.55), 0.55, 1.7) * (0.9 + (s % 100) / 100 * 0.24) };
}
const monVoice = {
  lastHurt: 0, said: [], dieT: [], sayT: 0, says: [], fakes: new Set(), stats: { a: 0, s: 0, h: 0, d: 0, say: 0 },
  cry(m, st, gain = 1, at = 0) {
    const V = voxOf(m.kind); if (!V) return false;
    const ok = vox.cry(V.fam, st, { max: st === 's' || m.boss ? 20 : 7, pitch: V.pitch * (m.elite || m.champ ? 0.9 : 1), pan: (m.x - cam.x - WW / 2) / (WW * 0.6), gain: gain * (m.boss ? 1.25 : 1), at }); if (ok) this.stats[st]++; return ok;
  },
  // 台词：LINES[kind] 优先，没有就用这种嗓子的；kind 写 0 = 这种怪不说话
  lineOf(m, st) { const V = voxOf(m.kind), L = MON_LINES[m.kind] ?? (V && MON_LINES['@' + V.fam]); let A = L === 0 ? null : L && L[st] || V && MON_LINES['@' + V.fam]?.[st]; if (!A || !A.length) return null; const B = A.filter(s => !this.said.includes(s)); if (B.length) A = B; return pick(A); },   // 刚说过的先不说
  say(m, st, force) {
    if (!uiPref('monTalk') || prologue.on || m.remove && st !== 'd' || game.scene === 'town' || m.msDisg || m.pwHide || st !== 'd' && (MON[m.kind]?.msShadeOf || m.kind === 'lucasClone' || this.fakes.has(m.kind))) return false; this.says = this.says.filter(f => game.t < f.until);   // 伪装的、隐身的、正在用分身骗人的不开口
    if (!force && (game.t - this.sayT < 2.2 || this.says.length >= 2) || m.champ && !m.champ.done || this.says.some(f => f.who === m && !force)) return false;
    const txt = this.lineOf(m, st); if (!txt) return false; for (const f of this.says) if (f.who === m) { f.dur = Math.min(f.dur, f.t); f.until = 0; } this.said.push(txt); if (this.said.length > 6) this.said.shift(); this.sayT = game.t; this.stats.say++; this.says.push(fxBubble(m, txt, st === 'd' ? 1.3 : clamp(1.3 + txt.length * 0.09, 1.6, 3))); return true;
  },
  tick(dt) {
    const p = msSelf(); if (!p) return; const now = game.t, fakes = this.fakes; let fight = false, rage = false, fresh = []; fakes.clear();
    for (const m of ents) if (m.team === 'e' && !m.dead && m.def_) { const k = m.kind === 'lucasClone' ? 'lucas' : m.def_.msShadeOf; if (k) fakes.add(k); }
    for (const m of ents) {
      if (m.team !== 'e' || !m.def_ || m.msObjD || m.fighter) continue; const V = m._vox || (m._vox = { hp: m.hp, mx: m.hpMax, act: null, t: 0, ts: 0, seen: false }), fake = !!m.def_.msShadeOf || m.kind === 'lucasClone';
      if (!m.dead && (m.msDisg || m.pwHide || !voxOf(m.kind))) { V.hp = m.hp; V.mx = m.hpMax; V.act = m.act; continue; }   // 还在装尸体 / 隐身：不出声，也不让曲子紧起来
      if (!m.dead && !rrProp(m)) { fight = true; if (m.boss && m.hpMax && m.hp < m.hpMax * 0.3) rage = true; }
      if (m.dead) { if (!V.dead) { V.dead = true; this.dieT = this.dieT.filter(t => now - t < 0.35); if (voxOf(m.kind) && (m.boss || this.dieT.length < 3)) { this.dieT.push(now); this.cry(m, 'd', 0.9, (this.dieT.length - 1) * 0.07); } if (!fake && Math.random() < (m.boss ? 1 : 0.16)) this.say(m, 'd', m.boss); } continue; }
      const on = m.x > cam.x - 40 && m.x < cam.x + WW + 40;
      if (!V.seen && on && m.invul < 1) { V.seen = true; if (!fake) fresh.push(m); }
      if (m.act !== V.act) { const A = m.act; V.act = A; if (A && on && m.st === 'act' && (A.sig || A.superArmor || m.boss || m.msNow || A.dur > 1.1 || Math.random() < 0.35) && now - V.ts > 0.5) { V.ts = now; this.cry(m, 's', 1.15); if (Math.random() < 0.3) this.say(m, 's'); } }
      if (m.hp < V.hp - 0.5 && m.hpMax === V.mx && on) { if (now - this.lastHurt > 0.16 && now - V.t > (m.boss ? 1.4 : 0.8) && now - V.ts > 0.3) { V.t = now; this.lastHurt = now; this.cry(m, 'h', 0.62); } if (!V.low && m.hp < m.hpMax * 0.4) { V.low = true; if (Math.random() < 0.3) this.say(m, 'h'); } }
      V.hp = m.hp; V.mx = m.hpMax;
    }
    // 一批新怪里只有一两只先叫，另有一只开口
    if (fresh.length) { const L = fresh.sort(() => Math.random() - 0.5); for (let i = 0; i < Math.min(2, L.length); i++) this.cry(L[i], 'a', 0.85, 0.15 + i * 0.35); this.talk = [L.find(m => this.lineOf(m, 'a')), now + 0.5]; }
    if (this.talk && now > this.talk[1]) { const [m] = this.talk; this.talk = null; if (m && !m.dead) this.say(m, 'a'); }
    music.heat = game.dungeon && game.dungeon.state === 'result' ? 1 : rage ? 2 : fight ? 1 : 0;
    if (game.room) amb.tick(dt, game.room.theme);
  },
  reset() { if (sfx.ok) vox.out; this.talk = null; this.says.length = 0; this.dieT.length = 0; this.sayT = -9; amb.t = frnd(1.5, 3); },
};
// 说话的气泡：跟着人走；人没了就停在原地
function fxBubble(m, txt, dur) {
  const near = monVoice.says.some(f => game.t < f.until - 0.3 && !f.up && Math.abs(f.x - m.x) < 130), top = m.h * (m.scale || 1) + (m.champ ? champTop(m) + 18 : m.rrMark ? 46 : m.mtSide ? 32 : 14) + (near ? 24 : 0);   // 挨着的两只：后说的往上让一行
  return addFx({ over: true, up: near, until: game.t + dur, lift: 0, who: m, x: m.x, y: m.y, z: m.z, dur, bubble: txt, draw(c) {
    const e = this.who; if (!e.remove && !e.dead) { this.x = e.x; this.y = e.y; this.z = e.z; }
    const k = this.t, a = Math.min(1, k / 0.1, (this.dur - k) / 0.2), pop = k < 0.12 ? 0.7 + k / 0.12 * 0.3 : 1; if (a <= 0) return;
    c.save(); c.font = '700 11px "PingFang SC","Microsoft YaHei",sans-serif'; const w = c.measureText(txt).width + 14, h = 19; let X = sx(this.x), Y = sy(this.y, this.z + top); this.lift += ((game.t - (e.warnT ?? -9) < 0.6 ? 26 : 0) - this.lift) * 0.5; X = clamp(X, w / 2 + 4, WW - w / 2 - 4); Y = Math.max(h + 8, Y - this.lift);   // 出招的感叹号要露出来
    c.globalAlpha = a; c.translate(X, Y); c.scale(pop, pop); const tx = clamp(sx(this.x) - X, -w / 2 + 9, w / 2 - 9);
    c.beginPath(); c.moveTo(-w / 2 + 6, -h); c.lineTo(w / 2 - 6, -h); c.quadraticCurveTo(w / 2, -h, w / 2, -h + 6); c.lineTo(w / 2, -6); c.quadraticCurveTo(w / 2, 0, w / 2 - 6, 0); c.lineTo(tx + 5, 0); c.lineTo(tx, 6); c.lineTo(tx - 5, 0); c.lineTo(-w / 2 + 6, 0); c.quadraticCurveTo(-w / 2, 0, -w / 2, -6); c.lineTo(-w / 2, -h + 6); c.quadraticCurveTo(-w / 2, -h, -w / 2 + 6, -h); c.closePath();
    c.fillStyle = 'rgba(250,244,226,.94)'; c.fill(); c.lineWidth = 1.5; c.strokeStyle = m.boss ? '#a03020' : '#4a3a26'; c.stroke(); c.fillStyle = '#2a1c10'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(txt, 0, -h / 2 + 0.5); c.restore();
  } });
}
bus.on('roomEnter', () => monVoice.reset());
