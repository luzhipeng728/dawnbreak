/* =====================================================================
   1~30 级领主的打法（docs/BOSS_PLAN.md §2 的 B1~B3）：手写 AI 不动，用 defineBossKit 往上挂阶段 / 机制 / 招牌招
   原则：每个领主教会玩家一件事，而且 22 个领主教的不一样——
     首领：打断举石头 | 牛头兵首领：引它撞墙 | 牛头巨兽：跳 | 暗咒猫妖：黑暗里盯地上的圈 | 凯诺：站到空着的那道、贴身 | 毒猫王：别打背后的毒囊
     克拉赫：打碎冰柱 | 萨乌塔：格挡时绕后 | 彼诺修：躲火雨、落地打断 | 骨狱息：抢先打掉土堆
     鲁卡斯：按最大血量算的突刺 | 道格里：先打人偶 | 普拉塔尼：金壳只认次数 | 天之驱逐者：空铠甲里找真身 | 赛格哈特：限时打碎屏障 | 罪恶之眼：两只眼睛
     大主教：站进白圈 | 罗丁：砍断吸血根须、打背后 | 夜叉王：血月时更脆 | 多尼尔：找空道、拆炸弹 | 罗特斯：打触手脱身 | 马塞尔：转身背对
   只在当领主（boss: true）刷出来时生效；同一种怪当精英 / 小怪时还是原来的样子
   要放在 content/monsters/identity.js 之后（它会改写一部分怪的招式表）
   ===================================================================== */
{
  // 领主用新招代替的旧招：只对领主停掉，当小怪时照常
  const swapOut = (kind, i) => { const A = MON[kind].attacks[i], c = A.cond; MON[kind].attacks = MON[kind].attacks.map((x, j) => (j === i ? { ...x, cond: m => !m.boss && (!c || c(m)) } : x)); };
  Object.assign(MON, {
    lowIce: msObjDef('冰柱', { shape: 'crystal', col: '#bfe6ff', h: 100, w: 20, art: 'world/p_lowIce', sway: 0.002 }),   // 图：art/regions/low_bosses.json；没载完时先用程序画的形状
    lowGrave: msObjDef('乱葬土堆', { shape: 'block', col: '#6a5a4a', h: 62, w: 26, art: 'world/p_lowGrave', sway: 0.004 }),
    lowRoot: msObjDef('吸血根须', { shape: 'pillar', col: '#5a8a3a', h: 92, w: 20, art: 'world/p_lowRoot', sway: 0.03 }),
    lowTentacle: msObjDef('缠人触手', { shape: 'pillar', col: '#8a4aa0', h: 124, w: 18, art: 'world/p_lowTentacle', sway: 0.09 }),
    lowEgg: msObjDef('章鱼蛋', { shape: 'egg', col: '#ff9ad8', h: 58, w: 22, art: 'world/p_lowEgg', sway: 0.01 }),
  });

  /* ================= 格兰之森 ================= */
  const CHIEF_ROCK = { use: 'stagger', windup: 3.4, need: 0.05, stun: 3.5, clip: 'throw', prop: { img: 'rock', w: 96 }, say: '举起了巨石——趁现在猛打，打断它！',
    skill: { use: 'aoe', at: 'target', r: 120, windup: 1.0, dmg: 1.5, clip: 'throw', say: '接石头！' } };
  defineBossKit('goblinChief', { sig: ['举巨石', '投石三连'],
    skills: [{ use: 'shot', mode: 'arc', n: 3, r: 44, spread: 60, dmg: 0.7, cd: [7, 9], range: [80, 420], say: '三块，接着！' }],
    phases: [{ at: 0.6, mechs: [CHIEF_ROCK], skills: [{ use: 'mech', mech: CHIEF_ROCK, cd: [20, 26], gap: 12 }] }] });

  swapOut('tauSoldierBoss', 1);
  defineBossKit('tauSoldierBoss', { sig: ['冲撞撞墙', '来回冲撞'],
    skills: [{ use: 'dash', id: 'ram', wallStun: 2.6, windup: 1.1, speed: 520, hw: 30, dmg: 1.4, launch: 280, knock: 240, status: 'stun', sdur: 0.7, cd: [6, 8], w: 1.5, range: [80, 900], say: '低头冲撞——让它撞墙！' }],
    phases: [{ at: 0.5, say: '牛头兵首领红了眼——它会撞个来回！', skills: [{ use: 'dash', id: 'ram2', only: true, bounces: 1, wallStun: 3.2, windup: 1.2, speed: 620, hw: 30, dmg: 1.4, launch: 280, knock: 240, cd: [12, 15], w: 1.4, range: [0, 900], say: '来回冲撞！' }] }] });

  const STOMP = (r, o) => ({ use: 'aoe', clip: 'slam', at: 'self', r, windup: 0.95, jump: true, follow: false, dmg: 1.2, col: '#ffb060', ...o });
  defineBossKit('tauBeast', { sig: ['捶地震波', '三连震', '起身震波'],
    traits: { onGetup: { do: STOMP(130, { windup: 0.7, dmg: 1 }), cd: 7 } },
    skills: [STOMP(200, { id: 'quake', windup: 1.15, cd: [7, 9], range: [0, 280], say: '要捶地了——跳起来！' })],
    phases: [{ at: 0.5, say: '牛头巨兽发狂了——连着捶三下，跳三次！', skills: [{ use: 'seq', cd: [13, 16], range: [0, 300], say: '一、二、三！', steps: [STOMP(150), STOMP(200), STOMP(260)] }] }] });

  const CURSE_FOG = { use: 'arena', kind: 'fog', r: 230, dur: 15, say: '暗咒降临——看不远了，盯住脚下的圈！', col: '#b080ff' };
  defineBossKit('catCurse', { sig: ['影中连扑', '暗咒'],
    skills: [{ use: 'leap', id: 'pounce3', n: 3, crouch: 0.3, up: 0.3, track: 0.55, fall: 0.58, hover: 260, r: 70, dmg: 1, down: false, cd: [10, 13], col: '#b080ff', say: '盯住地上的圈！' }],
    phases: [{ at: 0.6, mechs: [CURSE_FOG], skills: [{ use: 'mech', mech: CURSE_FOG, cd: [28, 34], gap: 14 }] }] });

  defineBossKit('goblinShaman', { sig: ['直线落雷', '命令自爆', '环形落雷'],
    skills: [{ use: 'lanes', kind: 'bolt', lanes: 4, hit: 3, windup: 1.2, dmg: 1.2, col: '#ffe070', cd: [10, 13], say: '四道雷，只留一道空的！' }],
    phases: [
      { at: 0.65, say: '凯诺：抱住他，一起炸！', skills: [{ use: 'summon', kind: 'goblinBomber', n: 2, max: 3, lvlOff: -2, cd: [15, 19], say: '冲上去，炸！' }] },
      { at: 0.35, say: '雷在他身边转圈——贴着他反而安全', skills: [{ use: 'aoe', id: 'ringBolt', shape: 'ring', at: 'self', r0: 75, r: 300, windup: 1.4, dmg: 1.4, follow: false, range: [0, 500], dy: 300, col: '#ffe070', cd: [8, 11], w: 1.6, say: '躲远点？没用的！' }] }] });

  const CAT_RAGE = { use: 'stance', at: [0], modes: [{ id: 'rage', name: '炸毛', col: '#b05aff', atk: 1.12, speed: 1.25, say: '毒猫王炸毛了——更快，毒也更多！' }] };
  defineBossKit('catKing', { sig: ['毒囊', '毒地毯', '炸毛'],
    traits: { back: { do: { use: 'pool', zone: 'poison', at: 'self', r: 85, linger: 6, windup: 0.6, say: '背上的毒囊破了！' }, interrupt: false, cd: 6 } },
    phases: [{ at: 0.5, mechs: [CAT_RAGE], skills: [{ use: 'pool', zone: 'poison', at: 'target', n: 3, r: 64, scatter: 160, linger: 7, cd: [9, 12], say: '地毯，铺开！' }] }] });

  defineBossKit('frostMage', { sig: ['残留冰柱', '寒气爆发'],
    skills: [{ use: 'plant', kind: 'lowIce', n: 3, at: 'target', spread: 150, fuse: 6.5, hits: 3, onFuse: 'explode', r: 95, dmg: 1.1, max: 2, label: '炸裂', col: '#bfe6ff', cd: [13, 17], say: '冰柱要炸了——打碎它！' }],
    phases: [{ at: 0.5, say: '克拉赫身上冒出寒气——圈一亮就退开', skills: [{ use: 'aoe', id: 'chill', at: 'self', r: 130, windup: 1.0, dmg: 0.8, status: 'freeze', sdur: 0.9, down: false, col: '#bfe6ff', cd: [6, 8], range: [0, 180], w: 1.8, say: '寒气爆发！' }] }] });

  defineBossKit('tauKing', { sig: ['格挡反击', '斧波', '起身震波'],
    traits: { onGetup: { do: STOMP(140, { windup: 0.7 }), cd: 8 } },
    skills: [{ use: 'guard', id: 'block', dur: 2.2, reduce: 0.85, counter: { use: 'aoe', shape: 'circle', at: 'front', r: 120, windup: 0.5, dmg: 1.5 }, cd: [10, 13], range: [0, 170], say: '举斧格挡——绕到背后打！' }],
    phases: [{ at: 0.5, say: '萨乌塔：本王的角，还没断！', skills: [{ use: 'lanes', kind: 'wave', clip: 'axe', lanes: 3, hit: 2, windup: 1.2, from: 'boss', speed: 620, dmg: 1.4, col: '#ff8a4a', cd: [11, 14], say: '斧波——站到空着的那道！' }] }] });

  const FLAME_BIG = { use: 'stagger', windup: 3.2, need: 0.045, stun: 3.5, clip: 'cast', col: '#ff7a2a', prop: { img: 'orb', w: 84 }, say: '彼诺修在召唤大陨石——打断它！',
    skill: { use: 'aoe', at: 'target', r: 170, windup: 1.2, dmg: 1.8, elem: 'fire', col: '#ff5a2a', clip: 'cast', say: '大陨石！' } };
  const FLAME_FLY = { use: 'form', name: '升空', fly: 150, dur: 9, invulT: 1, col: '#ff8a3a', say: '彼诺修升上了天——躲开火雨，等它落下来！',
    skills: [{ use: 'rain', kind: 'hex', n: 5, r: 52, windup: 1.2, interval: 0.28, spread: 210, dmg: 1.2, elem: 'fire', cd: [2.8, 3.6] }, { use: 'pool', zone: 'fire', at: 'target', n: 2, r: 58, linger: 5, windup: 1.1, frac: 0.012, cd: [5, 6.5] }],
    land: { use: 'mech', mech: FLAME_BIG } };
  defineBossKit('flameMage', { sig: ['升空火雨', '大陨石'], phases: [{ at: 0.65, roar: false, mechs: [FLAME_FLY] }, { at: 0.3, roar: false, mechs: [FLAME_FLY] }] });

  defineBossKit('boneLord', { sig: ['寒气爆发', '乱葬土堆', '出血啃咬'],
    skills: [{ use: 'aoe', id: 'icy', at: 'self', r: 190, windup: 1.3, dmg: 1, status: 'freeze', sdur: 1.4, down: false, col: '#bfefff', cd: [10, 12], w: 2, range: [0, 700], dy: 400, say: '寒气爆发——离他远点！' }],
    phases: [
      { at: 0.65, say: '乱葬岗醒了——僵尸钻出来之前打掉土堆', skills: [{ use: 'plant', kind: 'lowGrave', n: 3, at: 'spots', fuse: 9, hits: 4, onFuse: 'release:zombie', max: 2, label: '钻出', col: '#9affc0', cd: [20, 25], w: 2, say: '都起来干活！' }] },
      { at: 0.3, say: '骨狱息饿了——别让他抓住', skills: [{ use: 'grab', reach: 74, windup: 0.75, hold: 0.9, dmg: 0.5, throwDmg: 1.2, status: 'bleed', sdur: 4, cd: [8, 10], w: 1.4, say: '让我啃一口！' }] }] });

  /* ================= 天空之城 ================= */
  defineBossKit('lucas', { hp: 0.88, sig: ['蓄力突刺', '内外电环'],
    skills: [{ use: 'dash', id: 'thrust', frac: 0.28, windup: 1.5, speed: 980, hw: 20, wallStun: 2.4, cd: [11, 14], range: [100, 900], dy: 60, w: 1.4, col: '#6ad8ff', say: '蓄力突刺——上下闪开！' }],
    phases: [{ at: 0.5, say: '鲁卡斯浑身冒电——先退开，再靠回来', skills: [{ use: 'seq', cd: [13, 17], range: [0, 420], dy: 300, w: 1.4, say: '内圈，外圈！', steps: [
      { use: 'aoe', at: 'self', r: 150, windup: 0.95, follow: false, dmg: 1, status: 'shock', sdur: 2, col: '#6ad8ff' }, { use: 'aoe', shape: 'ring', at: 'self', r0: 145, r: 340, windup: 0.95, follow: false, dmg: 1.2, status: 'shock', sdur: 2, col: '#6ad8ff' }] }] }] });

  const PUPPET = { use: 'tether', kind: 'puppeteerRock', mode: 'guard', mul: 0.25, hp: 0.09, onBreak: 'stun', stun: 4.5, col: '#c080ff', say: '道格里把线系在了人偶身上——先打人偶！' };
  defineBossKit('dogrey', { hp: 0.82, sig: ['提线替身', '天空果实'],
    skills: [{ use: 'rain', id: 'fruit', kind: 'hex', n: 5, r: 50, windup: 1.2, spread: 190, dmg: 1.1, col: '#8ade5a', cd: [10, 13], say: '天空果实，熟了！' }],
    phases: [{ at: 0.6, mechs: [PUPPET], skills: [{ use: 'mech', mech: PUPPET, cd: [28, 34], gap: 16 }] }] });

  const SHELL = { use: 'shield', hits: 14, dur: 9, punish: 'nova', onBreak: 'stun', stun: 4.5, col: '#ffd24a' };
  defineBossKit('platani', { sig: ['金壳', '落石', '反射罩'],
    traits: { reflectRanged: { on: 3, off: 9, k: 0.2, mul: 0.4 } },
    skills: [{ use: 'rain', id: 'rocks', kind: 'hex', n: 3, r: 64, windup: 1.2, spread: 150, dmg: 1.3, col: '#e8b84a', cd: [10, 13], say: '砸下来！' }],
    phases: [{ at: 0.55, say: '金壳合上了——不看伤害只认次数，连着打 14 下！', mechs: [SHELL], skills: [{ use: 'mech', mech: SHELL, cd: [24, 30], gap: 14, say: '再合上！' }] }] });

  MON.skyExpellerShade = { ...MON.skyExpeller, name: '空铠甲', msShadeOf: 'skyExpeller', boss_: false, bars: undefined, exp: 0, gold: [0, 0], summons: [], attacks: [] };
  MON_ART.skyExpellerShade = [[].concat(MON_ART.skyExpeller)[0], { bright: 0.6, sat: 0.4 }];
  const ARMOR = { use: 'clones', kind: 'skyExpellerShade', n: 3, hp: 0.012, dur: 13, punish: 'nova', r: 100, dmg: 1, say: '它混进了空铠甲里——找出颜色最亮的那副！' };
  defineBossKit('skyExpeller', { sig: ['混进空铠甲', '落雷列'],
    phases: [{ at: 0.65, mechs: [ARMOR], skills: [{ use: 'mech', mech: ARMOR, cd: [28, 34], gap: 16 }] }, { at: 0.3, mechs: [ARMOR] }] });

  const BARRIER = { use: 'shield', hp: 0.07, dur: 11, punish: 'heal', onBreak: 'stun', stun: 4.5, col: '#fff0a0' };
  defineBossKit('seghart', { sig: ['光之屏障', '扫射激光'],
    phases: [
      { at: 0.6, say: '光之屏障——11 秒内打碎它，不然他会回血', mechs: [BARRIER], skills: [{ use: 'mech', mech: BARRIER, cd: [28, 34], gap: 16, say: '光，护住我！' }] },
      { at: 0.3, mechs: [{ use: 'arena', kind: 'fog', r: 280, dur: 18, say: '赛格哈特熄了大殿的灯——跟着光束躲！', col: '#fff0a0' }], skills: [{ use: 'laser', id: 'sweep', sweep: 55, windup: 1.2, dur: 1.6, cd: [9, 12], range: [0, 900], dy: 300, w: 1.6, col: '#fff2a0', say: '扫射！' }] }] });

  // 悬空城：左右两只眼睛各有血条，倒一只另一只狂暴（深渊里降临的那只不带搭档）
  MON.sinEyeR = { ...MON.sinEye, name: '罪恶之眼 · 右眼', mateOf: 'sinEye', attacks: MON.sinEye.attacks.slice(0, -1) };   // 右眼不叫守卫：两只都叫，满地是盾兵
  MON_ART.sinEyeR = [[].concat(MON_ART.sinEye)[0], { hue: 150, sat: 1.1 }];
  CARD_DROPS.sinEyeR = CARD_DROPS.sinEye;   // 最后倒下的不管是哪只，都能掉卡片
  const EYES = { use: 'duo', with: ['sinEyeR'], hp: 0.25, onPartnerDown: 'enrage', atk: 1.15, speed: 1.2, say: '两只眼睛都睁开了——先倒一只，另一只会发狂！' };
  REGION_HOOKS.lowSinEye = { sig: ['双眼同场'], onSpawn(m) { if (!game.dungeon || game.dungeon.def.id !== 'floating_castle') return; m.hp = m.hpMax = Math.round(m.hpMax * 0.42); msMechStart(m, EYES); } };
  defineBossKit('sinEye', { hook: 'lowSinEye', sig: ['双眼同场', '凝视'],
    phases: [{ at: 0.5, say: '它盯上你了——别停下脚步！', skills: [{ use: 'mark', mode: 'move', delay: 1.2, dur: 3, frac: 0.03, cd: [18, 23], w: 1.5, col: '#ff70d0', say: '别停下！' }] }] });
  MON.sinEye.summons = [...MON.sinEye.summons, 'sinEyeR'];

  /* ================= 天帷巨兽 ================= */
  const JUDGE = { use: 'safezone', windup: 3.6, n: 2, r: 82, frac: 0.35, col: '#ffe070', safeCol: '#ffffff', say: '圣光审判——站进白圈！' };
  defineBossKit('gblArchbishop', { sig: ['圣光审判', '雷沃斯'],
    skills: [{ use: 'seq', cd: [11, 14], say: '雷沃斯，绕到他背后！', steps: [{ use: 'blink', to: 'behind', dist: 70 }, { use: 'aoe', at: 'front', r: 95, windup: 0.95, follow: false, dmg: 0.9, status: 'stun', sdur: 0.9, down: false, col: '#ffe070' }] }],
    phases: [{ at: 0.6, mechs: [JUDGE], skills: [{ use: 'mech', mech: JUDGE, cd: [22, 27], gap: 14 }] }] });

  defineBossKit('rodin', { hp: 0.65, sig: ['喷种子', '木刺列', '吸血根须', '背后打断'],
    traits: { back: { interrupt: true, stun: 2, cd: 9 } },
    skills: [
      { use: 'cone', id: 'seed', ang: 50, len: 300, windup: 1.0, dur: 0.8, dmg: 0.25, status: 'blind', sdur: 1.8, col: '#9aff6a', cd: [14, 18], say: '喷种子——绕到它背后！' },
      { use: 'lanes', kind: 'wave', lanes: 4, hit: 3, jump: true, windup: 1.2, from: 'boss', speed: 520, dmg: 1.2, col: '#7ac050', cd: [15, 19], say: '木刺——跳过去，或者换一道！' }],
    phases: [{ at: 0.55, say: '罗丁把根扎进土里吸血——砍断根须！', skills: [{ use: 'plant', kind: 'lowRoot', n: 2, at: 'spots', fuse: 9, hits: 5, onFuse: 'heal', heal: 0.015, max: 1, label: '吸血', col: '#8ade5a', cd: [24, 30], w: 2.5, say: '根，醒醒！' }] }] });

  const MOON = { use: 'stance', every: [9, 9], modes: [
    { id: 'blood', name: '血月', col: '#ff3a2a', speed: 1.3, atk: 1.15, dmgTaken: 1.35, say: '血月——它更快更疼，可也更脆，敢打就赚！' },
    { id: 'calm', name: '喘息', col: '#8ab0ff', speed: 0.85, say: '血月落下，夜叉王在喘气' }] };
  defineBossKit('yakshaKing', { sig: ['高跳践踏', '扇形喷毒', '血月', '起身龙之吼'],
    traits: { onGetup: { do: { use: 'pull', mode: 'out', r: 230, force: 360, dur: 0.5, windup: 0.6, dmg: 0.4, say: '龙之吼！', col: '#ff8a4a' }, cd: 8 } },
    skills: [
      { use: 'leap', id: 'stompLeap', r: 105, track: 1.0, fall: 0.55, dmg: 1.4, cd: [11, 14], say: '跳起来了——离开圈！' },
      { use: 'cone', id: 'venom', ang: 60, len: 270, windup: 0.95, dur: 1.0, dmg: 0.2, status: 'poison', sdur: 3, col: '#8aff5a', cd: [10, 13], say: '喷毒！' }],
    phases: [{ at: 0.55, mechs: [MOON] }] });

  defineBossKit('donnierEX', { hp: 0.75, sig: ['前后机枪', '空投炸弹'],
    skills: [{ use: 'lanes', kind: 'shot', lanes: 5, hit: 3, n: 2, gap: 1.2, windup: 1.1, dmg: 0.9, down: false, knock: 120, col: '#ff8a5a', cd: [11, 14], say: '前后机枪——找空着的那道！' }],
    phases: [{ at: 0.6, say: '弹药舱打开了——炸弹落地先拆掉', skills: [{ use: 'plant', kind: 'msPlant', n: 3, at: 'random', fuse: 6.5, hits: 3, onFuse: 'explode', r: 120, dmg: 1.4, max: 2, label: '炸弹', cd: [13, 17], w: 2, say: '投弹！' }] }] });

  const CEILING = { use: 'hazard', kind: 'debris', every: 3.4, n: 2, r: 52, dmg: 1, windup: 1.3, dur: 10, col: '#b09aff' };
  defineBossKit('lotus', { hp: 0.85, sig: ['触手缠身', '塌顶', '章鱼蛋'],
    skills: [{ use: 'plant', kind: 'lowTentacle', n: 1, at: 'target', root: true, fuse: 4.5, hits: 4, onFuse: 'explode', r: 90, dmg: 1.3, max: 1, label: '缠住', col: '#c080ff', cd: [24, 30], w: 1.5, say: '缠住他！' }],
    phases: [{ at: 0.6, say: '罗特斯砸塌了天花板——看地上的影子', mechs: [CEILING], skills: [{ use: 'mech', mech: CEILING, cd: [30, 36], gap: 12 }, { use: 'plant', kind: 'lowEgg', n: 1, at: 'spots', fuse: 8, hits: 3, onFuse: 'hatch:babyOcto', max: 1, label: '孵化', col: '#ff9ad8', cd: [24, 30], w: 1.5, say: '蛋里的孩子，醒醒！' }] }] });

  const EYE = { use: 'facing', mode: 'away', windup: 2.2, frac: 0.16, status: 'stun', sdur: 1.2, col: '#ff5a6a', say: '审判之眼——转过身，背对他！' };
  defineBossKit('marcel', { hp: 0.78, sig: ['审判之眼', '黑烟', '只怕抓取', '起身击退'],
    traits: { grabOnly: true, onGetup: { do: { use: 'aoe', at: 'self', r: 150, windup: 0.7, dmg: 1, knock: 320, col: '#ff5a6a' }, cd: 8 } },
    skills: [{ use: 'pool', id: 'smoke', zone: 'blind', at: 'target', n: 2, r: 80, linger: 6, scatter: 150, cd: [12, 15], say: '黑烟！' }],
    phases: [{ at: 0.6, mechs: [EYE], skills: [{ use: 'mech', mech: EYE, cd: [17, 22], gap: 11 }] }] });

  MON.skyExpeller.summons = MON.skyExpeller.summons.filter(s => s !== '#shade');   // 占位名只在区域文件里会换成真名，这里已经写明用 skyExpellerShade
}
