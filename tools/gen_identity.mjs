// 把小怪 / 地图特色设计稿（docs/data/monster_traits.json）归一化成游戏数据 src/content/monsters/identity.js；改设计稿后重跑：node tools/gen_identity.mjs
import { readFileSync, writeFileSync } from 'node:fs';
const root = new URL('..', import.meta.url);
const SRC = JSON.parse(readFileSync(new URL('docs/data/monster_traits.json', root), 'utf8'));
const warn = [];
const COMMON = 'use clip range dy cd w sa say fx fxCol then hp phase once dmg status sdur knock stun launch down elem col'.split(' ');
// 每种招式认识的参数（COMMON 之外）；设计稿里多出来的由 FIX 改名 / 换算，剩下不认识的报错
const ALLOW = {
  swipe: 'n reach width windup gap', dash: 'len speed windup hw carry spin bounces wallStun frac', shot: 'mode n speed spread pierce r turn life at size', aoe: 'shape at r r0 maxLen hw windup n scatter follow jump linger zone spike',
  rain: 'n interval r spread windup kind', grab: 'reach hold throwDmg windup drain', summon: 'kind n max lvlOff', blink: 'to dist at', buff: 'kind target r dur amt', laser: 'windup dur hw sweep', guard: 'dur reduce counter', explode: 'r windup suicide linger zone',
  seq: 'steps', mech: 'mech gap', hold: 'dur', leap: 'crouch up track fall r ring jump hover n', cone: 'ang len dur tick windup sweep', lanes: 'lanes hit kind speed windup from n', mark: 'delay r mode frac n dur tick still cover',
  plant: 'kind n at fuse hp hits onFuse r root operator spread max heal', pool: 'at n r windup linger zone frac scatter', pull: 'mode to r force dur windup',
  retreatShot: 'shot back backSpeed backDelay n', tether: 'kind n max collapse windup hp', steal: 'reach fleeSpeed flee windup', burrow: 'dur windup r speed', raise: 'r n window hp cast', chain: 'with r tick dur',
};
const DROP = new Set('hitAll fakeSa struggle label cmd hitAllies shape_ take'.split(' '));
const STATUS = { stone: 'stun', suck: null, knock: null };
const PLANT = { totem: 'msTotem', mine: 'msPlant' };
const below = v => [0, v];
function fixStatus(s) { if (s.status && typeof s.status === 'object') s.status = s.status.kind; if (s.status in STATUS) { if (s.status === 'suck') s.drain = true; if (s.status === 'knock') s.knock = 320; if (s.status === 'stone') s.col ??= '#b0b0a0'; const t = STATUS[s.status]; if (t) s.status = t; else delete s.status; } }
const FIX = {
  swipe(s) { delete s.mode; if (s.windup < 0.35) s.windup = 0.35; },
  dash(s) { const m = s.mode; delete s.mode; if (m === 'spin' || m === 'roll') s.spin = true; if (m === 'frenzy') s.bounces = s.n || 1; if (m === 'wall') s.wallStun ??= 1.5; if (m === 'horn') { s.knock ??= 300; } if (s.wallStun === true) s.wallStun = 1.5; if (!s.carry) delete s.carry; delete s.n; if (s.spin) delete s.status; },
  shot(s) { if (s.windup) { s.at ??= s.windup; delete s.windup; } for (const k of ['breakable', 'kick', 'gap', 'friendly', 'linger', 'zone']) delete s[k]; if (s.mode === 'bats') { s.mode = 'homing'; } if (s.at < 0.35) s.at = 0.35; },
  aoe(s) { if (s.shape === 'spike') { s.shape = 'circle'; s.spike = { thorn: '#5a8a3a', mud: '#7a5a34', ice: '#a8e4ff', fire: '#8a4a2a' }[s.zone] || '#a08a6a'; s.n ??= 1; } if (s.zone && !['poison', 'oil', 'ice', 'slow', 'blind', 'fire', 'thorn'].includes(s.zone)) delete s.zone; if (!s.linger) delete s.linger; if (!s.linger) delete s.zone; delete s.trigger; if (s.len && s.shape === 'line') s.maxLen = s.len; delete s.len; if (s.shape === 'line') delete s.r; if (s.shape === 'ring') s.r0 ??= 45; if (s.r0 && s.shape !== 'ring') delete s.r0; },
  leap(s) { const small = s.mode === 'pounce' || s.kind === 'pounce' || s.kind === 'hop' || !s.r || s.range; if (s.windup) { s.crouch ??= s.windup; } for (const k of ['windup', 'mode', 'kind', 'dist', 'to']) delete s[k]; if (small) Object.assign(s, { up: 0.3, track: 0.12, fall: 0.3, r: 50, hover: 120, dmg: 1, knock: 140, down: false, range: [70, 280], dy: 60, cd: [4, 6], ...s }); },
  cone(s) { if (s.arc) { s.ang = s.arc; delete s.arc; } for (const k of ['mode', 'kind', 'interruptible', 'drain']) delete s[k]; if (s.dmg > 0.6) s.dmg = 0.35; },
  blink(s) { if (s.windup) { s.at = s.windup; delete s.windup; } delete s.cloak; },
  retreatShot(s) { if (s.shot) { const t = fixSkill({ ...s.shot, use: 'shot' }); delete t.use; delete t.clip; delete t.cd; s.shot = t; } if (s.mode) { (s.shot ??= {}).mode ??= s.mode; delete s.mode; } },
  pool(s) { delete s.mode; if (s.status) delete s.status; if (s.zone === 'dark') s.zone = 'blind'; },
  buff(s) { if (s.to) { s.target = s.to; delete s.to; } if (s.mode) { s.kind = s.mode; delete s.mode; } delete s.windup; },
  explode(s) { if (s.mode === 'captainCmd') { s.hp = [2, 3]; s.w = 0.01; } if (s.hpBelow) { s.hp = s.hpBelow; delete s.hpBelow; } for (const k of ['mode', 'kind', 'n', 'speed']) delete s[k]; if (s.suicide === undefined && s.cd && s.cd[0] >= 4) s.suicide = false; },
  grab(s) { for (const k of ['kind', 'allyBuff']) delete s[k]; },
  summon(s) { delete s.windup; if (s.below) { s.hp = s.below; delete s.below; s.once = true; } },
  tether(s) { delete s.share; if (s.kind === 'sajiClone') { s.kind = 'shiningSaji'; s.hp = 0.35; } },
  plant(s) { s.kind = PLANT[s.kind] || s.kind; delete s.windup; delete s.shape; if (s.at === 'spots') s.at = 'target'; if (s.onFuse === 'pool') s.onFuse = 'explode'; s.max ??= 3; s.fuse ??= 5; },
  mark(s) { delete s.kind; if (s.windup) { s.delay ??= s.windup; delete s.windup; } s.r ??= 64; s.down ??= false; if (s.mode === 'cover') { delete s.mode; delete s.cover; } if (s.delay < 0.9) s.delay = 0.9; s.dmg ??= 1; },
  guard(s) { for (const k of ['mode', 'windup']) delete s[k]; if (s.counter) s.counter = fixSkill(s.counter); },
  pull(s) { s.mode = 'in'; },
  hold(s) { for (const k of ['mode', 'windup']) delete s[k]; },
  seq(s) { s.steps = s.steps.map(fixSkill); },
  chain(s) { delete s.windup; },
  lanes(s) { if (s.hit >= s.lanes) s.hit = s.lanes - 1; },
  steal(s) { delete s.take; }, raise() { }, rain() { }, laser() { }, burrow() { },
  mech(s) { if (s.mech.use === 'stance' && s.mech.kinds) s.mech = { use: 'stance', every: [4, 4], modes: s.mech.kinds.map(k => (k === 'phys' ? { id: 'red', name: '反弹物理', reflect: 'phys', reflectK: 0.2, col: '#ff5a5a' } : { id: 'blue', name: '反弹魔法', reflect: 'magic', reflectK: 0.2, col: '#6ab0ff' })) }; },
};
let who = '';
function fixSkill(o) {
  const s = { ...o }; if (!ALLOW[s.use]) throw new Error(who + '：不认识的招式 ' + s.use);
  fixStatus(s); FIX[s.use](s); if (s.then) s.then = fixSkill(s.then); if (typeof s.hp === 'number' && !['plant', 'raise', 'tether'].includes(s.use)) s.hp = below(s.hp);
  for (const k of Object.keys(s)) { if (DROP.has(k)) { delete s[k]; continue; } if (!COMMON.includes(k) && !ALLOW[s.use].split(' ').includes(k)) { if (k === 'drain') { delete s[k]; continue; } warn.push(who + ' ' + s.use + '.' + k + '=' + JSON.stringify(s[k])); delete s[k]; } if (s[k] === null || s[k] === undefined) delete s[k]; }
  return s;
}
const pick = (o, ks) => Object.fromEntries(ks.split(' ').filter(k => o[k] !== undefined && o[k] !== null).map(k => [k, o[k]]));
const counterOf = c => (c && c.use ? fixSkill(c) : null);
// 特性：TRAIT[名] = (值, 输出表, 怪) => 往输出表里写引擎认识的特性
const TRAIT = {
  sa(v, T) { T.sa = v === 'always' ? 'always' : 'cast'; }, saWhileCast(v, T) { T.sa ??= 'cast'; }, saWhileCharging(v, T) { T.sa ??= 'cast'; },
  aura(v, T) { T.aura = pick(v, 'kind r amt target only'); if (T.aura.kind === 'silence') T.aura.target = 'players'; },
  immune(v, T) { T.immune = v; }, hitHp(v, T) { T.hitHp = v; }, grabOnly(v, T) { T.grabOnly = true; }, rooted(v, T) { T.rooted = true; }, saVsRanged(v, T) { T.saVsRanged = v; },
  frontShield(v, T) { T.frontShield = { ...pick(v, 'breakBy stun'), heavy: Math.max(0.07, (v.heavy || 0) * 3) }; },
  bond(v, T) { T.bond = { ...pick(v, 'with r dur amt say'), react: v.react === 'enrage-self' ? 'rage' : v.react }; },
  sidestep(v, T) { T.sidestep = pick(v, 'r dist cd to'); const c = counterOf(v.counter); if (c) T.sidestep.counter = c; },
  onDeath(v, T) { const X = typeof v === 'object' ? v.explode || v : {}; T.onDeath = 'explode'; T.explode = { ...T.explode, ...pick(X, 'r dmg col zone linger') }; if (X.windup || X.delay) T.explode.windup = X.windup || X.delay; },
  explode(v, T, M) { if ((M.skills || []).some(s => s.use === 'explode')) return; T.onDeath = 'explode'; T.explode = { ...T.explode, ...pick(v, 'r windup dmg zone linger col') }; },
  rebuild(v, T) { T.rebuild = pick(v, 'delay hp hits max'); }, splitDeath(v, T) { T.splitDeath = pick(v, 'kind n hp spread delay'); },
  disguise(v, T) { T.disguise = pick(v, 'as r tell reveal'); const c = counterOf(v.then); if (c) T.disguise.then = c; },
  trail(v, T) { const o = typeof v === 'string' ? { zone: v } : v; T.trail = { zone: o.zone === 'dark' ? 'blind' : o.zone, every: o.every || 0.6, r: o.r || 30, linger: o.linger || o.dur || 2.5 }; },
  stacks(v, T) { if (v.n) T.stacks = v.do ? { ...v, do: fixSkill(v.do) } : v; else T.grow = { after: 9, scale: 1.18, speed: 1.1, atk: 1.2 }; },
  chain(v, T) { T.chain = pick(v, 'with r tick dmg status'); },
  back(v, T) { if (v.use === 'pool') T.hitPool = pick(v, 'zone r linger chance'); else T.back = { ...pick(v, 'interrupt stun cd'), do: fixSkill(v.do) }; },
  onGetup(v, T) { const { invuln, ...s } = v; T.onGetup = { do: fixSkill(s), cd: 6 }; }, substitute(v, T) { T.substitute = { ...pick(v, 'cd kind to'), heavy: Math.max(0.12, v.heavy || 0), cd: Math.max(10, v.cd || 10) }; },
  cmd(v, T) { T.cmd = { every: 9, r: 320 }; }, weakenOnAllyDeath(v, T) { T.weakenOnAllyDeath = v; },
  frostAura(v, T) { T.aura = { kind: 'slow', r: 105, target: 'players' }; }, onHitSpawn(v, T) { T.spawnOnHit = pick(v, 'kind chance'); },
  lowHpHaste(v, T) { T.lowHp = { at: v.hp, speed: v.mult }; }, lowHp(v, T) { T.lowHp = v; }, onHpBelow(v, T) { T.lowHp = { at: v.frac, speed: 1.1, atk: 1.15, sa: 2, say: '枯枝乱舞！' }; }, weakTo(v, T) { T.weakTo = v; },
  backFrost(v, T) { T.hitPool = pick(v, 'zone r linger chance'); }, magBurst(v, T) { T.pulse = pick(v, 'every r dmg windup'); T.pulse.col = '#a070ff'; }, regen(v, T) { T.regen = { rate: 0.02, delay: 3 }; },
  idleGrow(v, T) { T.grow = pick(v, 'after scale speed'); if (v.reflect) T.reflect = 0.1; },
};
const IGNORE = new Set('cmdBy kiteBack pierceLine crit wallStun tetherMaster plantFire fakeSa snuffLamp sightOnly skullBreak'.split(' '));
const MONS = {}, MAPS = {};
for (const [kind, M] of Object.entries(SRC.monsters)) {
  who = kind; const T = {}; let list = M.skills || [];
  for (const [k, v] of Object.entries(M.traits || {})) { if (IGNORE.has(k)) continue; if (!TRAIT[k]) { warn.push(kind + ' 特性 ' + k); continue; } TRAIT[k](v, T, M); }
  const S = list.map(fixSkill); if ((M.traits || {}).wallStun) for (const s of S) if (s.use === 'dash') s.wallStun ??= 1.5;
  MONS[kind] = { s: S, t: T, a: M.traits && M.traits.kiteBack ? 'kiter' : M.arch, sig: M.signature };
  if (M.keep && M.keep.length) MONS[kind].keep = M.keep.filter(i => typeof i === 'number');
}
// 每张图的玩法标题（进图时提示“标题：怎么应对”）和掩体 / 伏击物的外观 [名字, 形状, 颜色, 高]
const TITLE = Object.fromEntries(`lorien=木栅营地 lorien_deep=号角增援 dark_woods=幽暗密林 dark_woods_deep=树冠伏击 thunder_ruins=天雷落点 venom_ruins=蔓延毒沼 frozen_woods=冰壳怪群 graca=营门冲锋 blazing_graca=烈焰草场 dark_thunder=尸沼诅咒 abyss_gf=深渊封印门
dragon_tower=苏醒的龙像 puppet_hall=人偶丝线 golem_tower=符文顺序 dark_corridor=灭灯的走廊 lord_palace=轮番登场 floating_castle=失重悬廊 temple_outskirts=石台对峙 treant_jungle=缠人藤蔓 purgatory=无光炼狱 polar_day=空投信徒 second_spine=骨柱掩体 forbidden_land=复活法阵 abyss_sky=上升气流 abyss_spine=深渊肉壳 abyss_forbidden=灵魂分身
shallow_haunt=破土盗尸 spider_cave=蛛网洞穴 darkelf_tomb=墓地诅咒 lava_cave=岩浆喷口 king_ruins=骑士序旗 darkcity_gate=城门石柱 neipera=感染内斗 abyss_darkelf=追命影子 frozen_heart=守护冰之心 lik_well=漆黑天井 ridge=山顶暴风 white_ruins=虎猿相争 bwanga_dojo=班图试炼 ice_palace=壁钟鸣响 skasa_nest=冰龙卵 abyss_snow=冻伤诅咒
fallen_bandits=市政厅的门 hamelin=鼠洞遍地 abyss_norsemar=封印之门 gent_outskirts=战场掩体 gent_east=机动增援 gent_south=防御模式 bilmark=实验体互斗 wailing_cave=骷髅法阵 sea_pirates=甲板舱门 west_line=蒸汽车厢 heis=雾都砖墙 arden=汽油阵地 abyss_train=深渊石柱 grand_fire=烈焰火线 plague_source=瘟疫蔓延 kartel_origin=沙暴漩涡 holy_war=圣战双方 secret_zone=实验室掩体 old_wail=异界之风 old_winter=冰龙石像 iris_raid=音符顺序 abyss_timegate=深渊之暗
law_gate=法则符文 wit_gate=智慧暗室 pain_gate=坠落火球 siroco_coffin=黑棺开启 abyss_siroco=深渊引力 raid_si_law=破坏之壳 raid_si_dawn=黎明心跳 raid_si_night=噩梦旋风 raid_si_memory=记忆四色 raid_si_mirror=痛苦倒影 raid_si_gate_l=白色荆棘 raid_si_gate_r=黑色锁链 raid_si_gate_duo=无形传送带 raid_si_sub=雷电球 raid_si_con=意识迷雾 raid_si_mutant=教徒与战士 raid_si_coffin=棺中增援 raid_si_phantom=黑白幻区 raid_si_day=玄武扑落 raid_si_castle=废墟立柱 raid_si_deny=否定之潮 raid_si_suppress=压抑之壁 raid_si_forget=遗忘诅咒 raid_si_truth_g=三重外壳 raid_si_truth_l=蔓延冰区 raid_si_truth_v=镜中裂缝 raid_si_shadow=阴影脱身
ozma_ruin_path=混沌怪潮 ozma_ruin_resting=亡者破棺 ozma_ruin_beyond=彩色序号 ozma_ruin_gladden=旷野强风 ozma_ruin_corridor=倒塌石柱 ozma_despair_crossroads=岔路伏兵 ozma_despair_aventus=毒石板 ozma_despair_phylis=追命地刺 ozma_despair_lunen=沉默黑森 ozma_despair_serha=悲叹泥潭 ozma_terror_land=恐怖护盾 ozma_terror_grauben=信徒锁链 ozma_terror_eldfell=天火 ozma_terror_martyr=殉教者内斗 ozma_terror_red_altar=赤红诅咒 ozma_p2_elerinon=启示魔雷 ozma_p2_armis=镜中之影 ozma_p2_throne=王座塌陷
raid_an_fog=黑雾 raid_an_quake_a=坠落钢管 raid_an_quake_b=黑暗禁域 raid_an_cannon=守炮 raid_an_pillar=尸棺光圈 raid_an_egale=能量护罩 raid_an_hatch_worm=龟壳掩体 raid_an_hatch_meltha=魔眼石化 raid_an_hatch_atol=追身火路 raid_an_hatch_wraith=影子幻象 raid_an_infect=孵化场 raid_an_volcano=油坑 raid_an_heart_1=心脏感染 raid_an_heart_2=血管灵线 raid_an_heart_3=心脏舒张 raid_an_heart_4=免疫排异 raid_an_heart_5=血流漩涡`.split(/\s+/).map(x => x.split('=')));
const LOOK = {lorien: ['木栅栏','crate','#9a6a3a',78],temple_outskirts: ['神殿石台','altar','#b0a890',84],second_spine: ['巨兽骨柱','pillar','#e0d4b0',150],darkcity_gate: ['城门石柱','pillar','#6a6478',130],gent_outskirts: ['战场掩体','cover','#8a7a5a',88],heis: ['砖墙','brick','#8a4a3a',96],secret_zone: ['实验室掩体墙','cover','#7a98a8',100],raid_si_castle: ['废墟立柱','pillar','#8a7aa0',130],ozma_ruin_corridor: ['石柱残骸','pillar','#7a6a6a',92],raid_an_hatch_worm: ['龟壳','egg','#6a8a4a',74],dragon_tower: ['龙像','statue2','#8a8a94',112],old_winter: ['冰龙石像','statue2','#a8d8f0',112],skasa_nest: ['冰龙卵','egg','#cfeeff',72],siroco_coffin: ['黑棺','coffin','#3a3048',104],abyss_train: ['深渊石柱','pillar','#6a3a8a',130],raid_an_infect: ['感染卵','egg','#a86a7a',76],raid_an_pillar: ['尸棺','coffin','#4a3a30',100],raid_si_truth_v: ['次元镜','mirror','#8a6ac0',112],ozma_ruin_resting: ['亡者棺木','coffin','#5a4a5a',100]};
const KIND = { dark: '黑暗', hazard: '险地', flow: '阵风', ambush: '伏击', faction: '内讧', cover: '掩体', chain: '连线', timer: '波次', curse: '诅咒', order: '顺序', gravity: '牵引', shell: '护壳', shadow: '影子', ward: '法阵', sealGate: '封印' };
const HAND = ['bilmark', 'wailing_cave'];   // 每个房间已经有手写机制（content/regions/ancient_rooms.js），不再叠一层通用规则
const LORD_ONLY = ['raid_si_castle', 'raid_si_forget', 'raid_si_shadow', 'raid_an_heart_5'];   // 只有准备房 + 领主房，规则没有房间可跑（设计稿里的规则留作记录）
for (const [id, G] of Object.entries(SRC.dungeons)) {
  const { use, synergy, official, source, ...rule } = G.rule, L = LOOK[id]; if (L) rule.look = { name: L[0], shape: L[1], col: L[2], h: L[3] };
  if (rule.obj) delete rule.obj; if (rule.lampHp) rule.lampHp = Math.min(3, rule.lampHp);
  MAPS[id] = HAND.includes(id) || LORD_ONLY.includes(id) ? { name: TITLE[id], mobs: G.mobs } : { name: TITLE[id] || KIND[rule.kind], rule, mobs: G.mobs };
}
const line = (o) => Object.entries(o).map(([k, v]) => '  ' + (/^[\w$]+$/.test(k) ? k : JSON.stringify(k)) + ': ' + JSON.stringify(v).replace(/"([A-Za-z_]\w*)":/g, '$1:') + ',').join('\n');
writeFileSync(new URL('src/content/monsters/identity.js', root), '/* 小怪 / 地图特色数据：由 tools/gen_identity.mjs 从 docs/data/monster_traits.json 生成，不要手改（改设计稿后重跑脚本）。\n   MON_IDENTITY[怪物] = { s 招式, t 特性, a 行为原型, keep 保留的老招式序号, sig 招牌说明 }；MAP_IDENTITY[地下城] = { name, rule 房间规则, mobs 怪表 }；引擎见 game/mon_traits.js、game/room_rules.js */\nconst MON_IDENTITY = {\n' + line(MONS) + '\n};\nconst MAP_IDENTITY = {\n' + line(MAPS) + '\n};\napplyMonIdentity(MON_IDENTITY, MAP_IDENTITY);\n');
console.log('怪物 ' + Object.keys(MONS).length + '，地图 ' + Object.keys(MAPS).length + (warn.length ? '；没处理的参数 ' + warn.length + ' 处：\n' + warn.join('\n') : ''));
if (warn.length) process.exitCode = 1;
