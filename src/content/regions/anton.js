/* =====================================================================
   区域：天界 · 吞噬能源者安徒恩（第八章，单人剧情；2026-12-15）。团本版在 content/raids/anton_raid.js，规则、数值、奖励各算各的。
   官方依据（https://dnfcn.huijiwiki.com/wiki/安徒恩）：第七使徒安徒恩背着塔尔坦人，吞掉天界的能源中心，皇都因此断电；天界总司令「鹰眼」杰克特坐镇苍穹贵族号，
     副官乌恩·莱奥尼尔、博士奈恩·希格；摄政尤尔根主张撤军；用魔刹石导弹打碎它的关节 → 黑色火山 → 塔尔坦首领「全能之玛特伽」（真正的大脑，把安徒恩当道具）→ 安徒恩的心脏；寂静城是它想回魔界的通道。
   本作原创：四张图的房间结构、小怪的名字和招式、领主的具体机制、对话。
   美术：精灵和场景复用安徒恩团本的素材；NPC 立绘（杰克特、奈恩·希格）和四扇门是新出的图。
   入口：天界之门往上（Lv.60），主线接第七章最后一个任务 q_si09。
   ===================================================================== */
// 读条没打断时放出来的那一下
const AT_DISCHARGE = { use: 'rain', clip: 'sigA', kind: 'bolt', n: 9, r: 52, spread: 260, windup: 0.9, dmg: 1.3, col: '#8ad0ff', say: '她吸满了——落雷！看地上的圈！' };
const AT_HEARTBEAT = { use: 'aoe', shape: 'circle', at: 'self', r: 420, windup: 1.0, dmg: 1.5, jump: true, col: '#ff5a6a', say: '心脏重新跳动——跳起来！' };
defineRegion({
  id: 'anton', name: '天界 · 吞噬能源者安徒恩', lvl: 60, power: 6.7, bossPower: 0.75, atkPower: 3.2,   // 难度和第七章同档
  entry: { scene: 'heaven_gate', side: 'up', x: 1960, to: 'anton_deck', minLv: 60, label: '苍穹贵族号（Lv.60）' },

  /* ---- 怪物：每种一个招牌动作（docs/MONSTER_TRAITS.md 的原则：特色不是难度）---- */
  monsters: {
    atCrew: { name: '黑雾里的船员', tier: 'normal', arch: 'aggressive', size: [14, 12, 104], elem: 'dark', art: ['raidAnCaptain', { sat: 0.45, bright: 0.8 }],
      skills: [{ use: 'swipe', n: 2, reach: 78, dmg: 0.95, cd: [1.7, 2.7], w: 2 }, { use: 'grab', reach: 60, hold: 0.7, throwDmg: 1.3, cd: [8, 11], say: '别……丢下我……' }] },
    atCrawler: { name: '船体爬行者', tier: 'swarm', arch: 'swarm', size: [13, 11, 70], elem: 'dark', art: 'raidAnHullCrawler',
      skills: [{ use: 'swipe', clip: 'bite', reach: 58, dmg: 0.75, cd: [1.5, 2.4] }, { use: 'leap', r: 66, dmg: 1.0, cd: [4, 6], crouch: 0.7 }] },
    atFog: { name: '黑雾幼体', tier: 'caster', arch: 'kiter', size: [13, 12, 80], elem: 'dark', art: 'raidAnFogWisp',
      skills: [{ use: 'retreatShot', shot: { mode: 'spread', n: 3, spread: 40, speed: 270, dmg: 0.7 }, back: 160, backSpeed: 320, cd: [3.6, 5] }, { use: 'pool', zone: 'blind', at: 'target', r: 72, windup: 1.0, linger: 4, dmg: 0.3, cd: [8, 11], say: '黑雾——看不见了！' }] },
    atCannon: { name: '失控的舰炮守卫', tier: 'brute', arch: 'guard', size: [20, 15, 118], weight: 3.5, hardness: 40, art: 'raidAnCannonGuard',
      skills: [{ use: 'swipe', clip: 'slam', reach: 92, width: 28, windup: 0.65, dmg: 1.2, down: true, cd: [2.6, 3.8], w: 2 }, { use: 'shot', mode: 'arc', n: 3, spread: 110, r: 58, dmg: 0.95, cd: [5, 7], say: '装填——发射！' }] },
    atSlag: { name: '熔渣巨像', tier: 'brute', arch: 'aggressive', size: [19, 16, 110], weight: 4, elem: 'fire', art: 'raidAnMagmaHound', traits: { rebuild: { delay: 4, hp: 0.5, hits: 3, max: 1 } },
      skills: [{ use: 'swipe', clip: 'slam', reach: 100, width: 32, windup: 0.7, dmg: 1.2, cd: [2.4, 3.4], w: 2 }, { use: 'aoe', shape: 'circle', at: 'self', r: 120, windup: 1.0, dmg: 1.1, elem: 'fire', status: 'burn', cd: [6, 8] }] },
    atImp: { name: '岩浆小鬼', tier: 'swarm', arch: 'swarm', size: [12, 10, 54], elem: 'fire', art: 'raidAnLavaImp', traits: { onDeath: 'explode', explode: { r: 74, windup: 0.8, dmg: 0.9 } },
      skills: [{ use: 'swipe', clip: 'scratch', reach: 48, dmg: 0.7, cd: [1.5, 2.4] }, { use: 'burrow', dur: 1.2, windup: 0.7, r: 56, speed: 260, dmg: 0.9, cd: [6, 9] }] },
    atTartan: { name: '塔尔坦战士', tier: 'normal', arch: 'guard', size: [17, 14, 120], weight: 2.5, scale: 0.86, elem: 'fire', art: 'raidAnCrusherAtor', traits: { sa: 'cast' },
      skills: [{ use: 'swipe', clip: 'slam', n: 2, reach: 96, width: 30, windup: 0.6, dmg: 1.05, cd: [2.2, 3.2], w: 2 }, { use: 'dash', len: 320, speed: 680, windup: 0.8, dmg: 1.2, down: true, cd: [6, 8], say: '为了塔尔坦！' }] },
    atSeer: { name: '塔尔坦祭司', tier: 'caster', arch: 'kiter', size: [15, 13, 108], scale: 0.86, elem: 'light', art: 'raidAnPatrolMelta',
      skills: [{ use: 'buff', kind: 'enrage', target: 'allies', r: 280, dur: 7, amt: 0.25, cd: [10, 13], say: '玛特伽大人在看着！' }, { use: 'laser', windup: 1.0, dur: 0.9, sweep: 60, dmg: 0.4, cd: [6, 8] }] },
    atPolyp: { name: '肉质增生体', tier: 'normal', arch: 'guard', size: [16, 14, 96], speed: 55, weight: 3, elem: 'dark', art: 'raidAnFleshPolyp', traits: { aura: { kind: 'heal', r: 180, amt: 0.03, target: 'allies' } },
      skills: [{ use: 'aoe', shape: 'ring', at: 'self', r: 170, r0: 70, windup: 1.0, dmg: 1.0, cd: [5, 7] }, { use: 'shot', mode: 'homing', n: 2, speed: 220, turn: 2, dmg: 0.8, cd: [4, 6] }] },
    atLeech: { name: '血管水蛭', tier: 'swarm', arch: 'swarm', size: [13, 10, 50], elem: 'dark', art: 'raidAnBloodLeech',
      skills: [{ use: 'swipe', clip: 'bite', reach: 50, dmg: 0.7, status: 'bleed', cd: [1.6, 2.6] }, { use: 'grab', reach: 48, hold: 0.9, throwDmg: 0.9, drain: true, cd: [7, 10], say: '' }] },
    atBrood: { name: '紫色感染体', tier: 'elite', arch: 'aggressive', size: [18, 15, 112], weight: 4, elem: 'dark', art: 'raidAnInfectedBrood', traits: { splitDeath: { kind: 'atLeech', n: 3, hp: 1 } },
      skills: [{ use: 'swipe', n: 2, reach: 92, dmg: 1.05, cd: [2, 3], w: 2 }, { use: 'pool', zone: 'poison', at: 'target', n: 2, r: 70, windup: 1.0, linger: 5, dmg: 0.4, cd: [7, 9] }] },
    atBoarder: { name: '登舰突击队长', tier: 'elite', arch: 'aggressive', size: [16, 13, 114], speed: 110, elem: 'dark', art: 'raidAnCaptain', traits: { sa: 'cast' },
      skills: [{ use: 'dash', len: 360, speed: 720, windup: 0.75, dmg: 1.2, cd: [5, 7] }, { use: 'shot', mode: 'straight', n: 3, speed: 520, dmg: 0.85, cd: [4, 6] }, { use: 'swipe', n: 2, reach: 86, dmg: 1.0, cd: [1.8, 2.8], w: 2 }] },
    atEgale: { name: '吞噬之厄伽勒', tier: 'elite', arch: 'aggressive', size: [20, 16, 124], weight: 6, elem: 'dark', art: 'raidAnEgalle', traits: { sa: 'cast' },
      skills: [{ use: 'swipe', clip: 'slam', reach: 104, width: 32, windup: 0.65, dmg: 1.25, cd: [2.4, 3.4], w: 2 }, { use: 'pull', mode: 'in', r: 280, force: 230, dur: 1.0, windup: 0.9, dmg: 0.4, cd: [9, 12], say: '能量……更多能量！' }, { use: 'aoe', shape: 'ring', at: 'self', r: 220, r0: 90, windup: 1.0, dmg: 1.1, cd: [7, 9] }] },
  },

  bosses: {
    // 歼灭之内尔贝：雷。落雷阵走位；残血前把全船的电吸到身上——打断她
    atNelbe: { name: '歼灭之内尔贝', lvl: 62, size: [18, 15, 124], speed: 100, elem: 'light', art: 'raidAnNerbe', scale: 1.1, pref: 140, sig: ['落雷阵', '吸干全船的电'],
      mechs: [{ use: 'groggy', max: 100, dur: 6 }],
      phases: [
        { at: 1, skills: [{ use: 'swipe', clip: 'sigB', n: 3, reach: 110, dmg: 0.95, cd: [2.2, 3.4], w: 2 }, { use: 'rain', clip: 'sigA', kind: 'bolt', n: 6, r: 50, spread: 200, windup: 1.0, dmg: 1.05, col: '#8ad0ff', cd: [6, 8], w: 1.5, say: '落雷阵——看地上的圈！' },
          { use: 'mark', clip: 'sigA', mode: 'burst', delay: 1.3, r: 80, n: 1, dmg: 1.2, col: '#8ad0ff', cd: [8, 11], w: 1.2, say: '雷标——走开再让它炸！' }] },
        { at: 0.55, enter: { say: '内尔贝把全船的电都吸到了身上——打断她！', col: '#8ad0ff', mechs: [{ use: 'stagger', windup: 3.4, need: 0.035, onBreak: 'groggy', col: '#8ad0ff', skill: AT_DISCHARGE }] },
          skills: [{ use: 'laser', clip: 'sigB', windup: 1.0, dur: 1.2, sweep: 80, dmg: 0.42, col: '#bfe8ff', cd: [7, 9] }, { use: 'mech', mech: { use: 'stagger', windup: 3.4, need: 0.035, onBreak: 'groggy', col: '#8ad0ff', say: '雷霆充能——打断她！', skill: AT_DISCHARGE }, cd: [24, 30] }] },
      ] },
    // 炽炎之艾格尼丝：睁眼时背对她；残血放出分身
    atAgnes: { name: '炽炎之艾格尼丝', lvl: 62, size: [18, 15, 124], speed: 95, elem: 'fire', art: 'raidAnAgnes', scale: 1.12, pref: 170, sig: ['睁眼', '炽炎分身'],
      mechs: [{ use: 'groggy', max: 100, dur: 6 }],
      phases: [
        { at: 1, skills: [{ use: 'swipe', n: 2, reach: 104, dmg: 1.0, cd: [2.2, 3.2], w: 1.8 }, { use: 'shot', clip: 'sigA', mode: 'spread', n: 5, spread: 70, speed: 310, dmg: 0.75, cd: [4.5, 6.5], w: 1.4 },
          { use: 'mech', mech: { use: 'facing', mode: 'away', windup: 1.8, frac: 0.12, status: 'burn', sdur: 3, col: '#ff8a4a', say: '她头顶的眼睛睁开了——背对她！' }, cd: [13, 17], gap: 4, w: 1.3 }] },
        { at: 0.5, enter: { say: '艾格尼丝分成了好几个——找出真身！', col: '#ff8a4a', mechs: [{ use: 'clones', n: 3, dur: 12, punish: 'nova' }] },
          skills: [{ use: 'rain', clip: 'sigB', kind: 'hex', n: 5, r: 50, spread: 190, windup: 1.0, dmg: 1.05, col: '#ff7a3a', cd: [7, 9] }, { use: 'mech', mech: { use: 'clones', n: 3, dur: 12, punish: 'nova' }, cd: [24, 30], say: '炽炎分身！' }] },
      ] },
    // 全能之玛特伽：能量罩（限时打碎 → 破招，打不碎就炸开），金 / 土 / 血 / 风四种力量轮流上身
    atMateka: { name: '全能之玛特伽', lvl: 63, size: [26, 20, 150], weight: 6, speed: 90, elem: 'fire', art: 'raidAnMagta', scale: 1.22, pref: 120, traits: { sa: 'cast' }, sig: ['能量罩', '四种力量'],
      mechs: [{ use: 'groggy', max: 115, dur: 7 }, { use: 'shield', hits: 14, dur: 18, punish: 'nova', onBreak: 'groggy', col: '#ffb04a', say: '玛特伽撑开了能量罩——在它炸开之前，连续命中打碎它！' }],
      phases: [
        { at: 1, skills: [{ use: 'swipe', clip: 'sigA', n: 2, reach: 128, width: 36, windup: 0.62, dmg: 1.15, cd: [2.6, 3.8], w: 2 }, { use: 'leap', clip: 'sigB', r: 125, dmg: 1.25, cd: [7, 9], say: '上勾拳——从影子里出来！' },
          { use: 'aoe', shape: 'line', at: 'target', hw: 32, windup: 1.0, dmg: 1.2, col: '#c8a060', cd: [7, 9], say: '「土」——裂开！' }] },
        { at: 0.6, enter: { say: '「你们，也是道具。」——玛特伽再次撑开能量罩！', col: '#ffb04a', mechs: [{ use: 'shield', hits: 16, dur: 18, punish: 'nova', onBreak: 'groggy', col: '#ffb04a' }] },
          skills: [{ use: 'pull', mode: 'out', r: 320, force: 260, dur: 1.0, windup: 0.9, dmg: 0.4, col: '#c8f0d0', cd: [10, 13], say: '「风」——站稳！' }, { use: 'pool', zone: 'fire', at: 'target', n: 2, r: 74, scatter: 130, windup: 1.0, linger: 5, dmg: 0.45, cd: [8, 11], say: '「血」——别踩！' }] },
        { at: 0.3, enter: { say: '玛特伽在抽干安徒恩的力量！', col: '#ff5a3a', mechs: [{ use: 'hazard', kind: 'debris', every: 5, n: 3 }] },
          skills: [{ use: 'mech', mech: { use: 'shield', hits: 14, dur: 18, punish: 'nova', onBreak: 'groggy', col: '#ffb04a' }, cd: [26, 32], say: '「金」——能量罩！' }] },
      ] },
    // 安徒恩的心脏：不会走，靠心跳、血管和防御细胞打人
    atHeart: { name: '安徒恩的心脏', tier: 'raid', lvl: 63, size: [30, 22, 160], weight: 99, speed: 0, elem: 'fire', art: 'raidAnHeart', scale: 1.3, pref: 200, traits: { rooted: true, sa: 'always' }, sig: ['心跳', '防御细胞', '心脏停跳'],
      mechs: [{ use: 'groggy', max: 120, dur: 8, mul: 1.6 }],
      phases: [
        { at: 1, skills: [{ use: 'aoe', id: 'beat', shape: 'circle', at: 'self', r: 330, windup: 1.3, dmg: 1.15, jump: true, col: '#ff5a6a', cd: [6, 8], w: 1.8, say: '咚——心跳！跳起来！' }, { use: 'swipe', n: 2, reach: 140, width: 40, windup: 0.6, dmg: 1.1, cd: [2.6, 3.8], w: 1.6 },
          { use: 'shot', mode: 'arc', n: 4, spread: 130, r: 64, dmg: 0.8, col: '#ff6a7a', cd: [5, 7], w: 1.3 }, { use: 'pull', mode: 'in', r: 420, force: 230, dur: 1.1, windup: 1.0, dmg: 0.3, col: '#ff5a6a', cd: [12, 15], say: '心脏收缩——往外跑！' }] },
        { at: 0.7, enter: { say: '防御细胞围上来了——清掉它们，心脏才会露出来！', col: '#ff6a7a', mechs: [{ use: 'invuln', until: 'adds', kind: 'atPolyp', n: 3, hide: false }] },
          skills: [{ use: 'summon', kind: 'atLeech', n: 3, max: 5, cd: [13, 17], w: 0.8 }, { use: 'laser', windup: 1.0, dur: 1.3, sweep: 80, dmg: 0.42, col: '#ff4a5a', cd: [8, 11] }] },
        { at: 0.35, enter: { say: '血管破裂——闪烁的地面马上会喷血！', col: '#ff4a5a', mechs: [{ use: 'arena', kind: 'tiles', cols: 6, hot: 0.42, every: 6, warn: 1.3, frac: 0.05, tick: 0.6, col: '#ff3a4a' }] } },
        { at: 0.12, enter: { say: '心跳乱了——在它重新跳动之前打断它！', col: '#ffd0d0', mechs: [{ use: 'stagger', windup: 4, need: 0.03, onBreak: 'groggy', col: '#ffd0d0', skill: AT_HEARTBEAT }] } },
      ] },
  },

  dungeons: {
    an_hull: { name: '船腹 · 黑雾舱', lvl: [60, 61], theme: 'raidAnFog', layout: 'standard', mobs: [['atCrew', 2], ['atCrawler', 2.5], ['atFog', 1.5], ['atCannon', 1]], elite: 'atBoarder', boss: 'atNelbe', bossAdds: 0, bgm: 'dungeon3', bossBgm: 'boss',
      roomRule: { use: 'roomRule', kind: 'dark', radius: 190, lamps: 3, lampHp: 2, relight: true, label: '断电的船舱', counter: '船舱里断电了——打亮应急灯就能看清，黑雾会把灯扑灭' },
      gate: { x: 520, col: '150,190,230' }, desc: '苍穹贵族号的下层被安徒恩喷出的黑雾吞没，电也断了。被雾缠住的船员已经认不出自己人。领主内尔贝会把全船的电吸到身上——在她充满之前打断她。',
      drops: { boss: [['crystal', 0.3]], mats: [['crystal', 0.12, 10], ['m_contra', 0.02, 1], ['m_soul', 0.003, 1]] } },
    an_pillar: { name: '擎天之柱', lvl: [60, 61], theme: 'raidAnVolcano', layout: 'standard', mobs: [['atSlag', 1.5], ['atImp', 2.5], ['atCannon', 0.8], ['atTartan', 1.5]], elite: 'atEgale', boss: 'atAgnes', bossAdds: 0, bgm: 'dungeon3', bossBgm: 'boss',
      roomRule: { use: 'roomRule', kind: 'flow', dir: 'right', force: 70, period: 9, gust: 2.4, windup: 1, label: '巨兽抬腿', counter: '安徒恩在迈步——晃动时往高的一侧站，把怪甩过去' },
      gate: { x: 1080, col: '255,160,80' }, desc: '安徒恩的腿像山一样高，从海里一直插进云里。魔刹石导弹只能打碎关节，得先有人爬上去，把关节外面的岩甲清掉。炽炎之艾格尼丝头顶的眼睛睁开时，背对她。',
      drops: { boss: [['crystal', 0.3]], mats: [['crystal', 0.12, 10], ['m_contra', 0.02, 1], ['m_soul', 0.003, 1]] } },
    an_volcano: { name: '黑色火山', lvl: [61, 62], bossLvl: 63, theme: 'raidAnVolcano', layout: 'short', mobs: [['atTartan', 2.5], ['atSeer', 1.5], ['atImp', 1.5], ['atSlag', 1]], elite: 'atEgale', boss: 'atMateka', bossAdds: 0, bgm: 'abyss', bossBgm: 'boss',
      roomRule: { use: 'roomRule', kind: 'hazard', zone: 'fire', every: 6, n: 3, r: 66, windup: 1.1, linger: 4, dmg: 0.5, track: true, label: '火山喷发', counter: '红圈是要喷发的地方——怪也怕烫，把它们引进去' },
      gate: { x: 1660, col: '255,100,50' }, desc: '安徒恩背上的火山，塔尔坦人的圣地。首领玛特伽自称「全能」，它的能量罩不打碎就会炸开——连续命中打碎它，它才会露出破绽。',
      drops: { boss: [['crystal', 0.35]], mats: [['crystal', 0.12, 12], ['m_contra', 0.03, 1], ['m_soul', 0.004, 1]] } },
    an_heart: { name: '安徒恩的心脏', lvl: [62, 63], bossLvl: 64, theme: 'raidAnHeart', layout: 'raid', mobs: [['atPolyp', 1.5], ['atLeech', 3], ['atBrood', 0.8]], elite: 'atBrood', boss: 'atHeart', bossAdds: 0, bgm: 'abyss', bossBgm: 'boss',
      roomRule: { use: 'roomRule', kind: 'gravity', pull: 0.8, period: 14, hold: 1.4, target: 'center', label: '心跳', counter: '每跳一下，周围的东西都会被吸过去——往外跑，把怪留在中间' },
      gate: { x: 2260, col: '255,90,110' }, desc: '【剧情】顺着能量管道走到最深处，就是巨兽的心脏。它不会动，可是每一次心跳都会震飞靠近的人——看见红圈铺开就跳起来。防御细胞围上来的时候，先清掉它们。',
      drops: { boss: [['crystal', 0.5], ['m_soul', 0.05]], mats: [['crystal', 0.14, 12], ['m_contra', 0.04, 2], ['m_soul', 0.004, 1]] } },
  },

  npcs: {
    jackter: { name: '杰克特', title: '天界总司令 · 修理 / 仓库', h: 122, services: ['quest', 'repair', 'storage'],
      greet: ['这里是苍穹贵族号。说重点，巨兽可不等人。'], lines: ['他们叫我鹰眼。其实我只是比别人多看一会儿。', '皇都断电那天晚上，我在城墙上看着灯一盏一盏灭掉。我不想再看第二次。', '撤军？摄政大人可以撤，我脚下这艘船不撤。'],
      look: 'Jackter the Hawkeye, commander-in-chief of the Heavenly Realm imperial army: a stern broad-shouldered veteran with short iron-grey hair and a trimmed grey beard, a long dark navy military greatcoat with gold epaulettes, a brass folding telescope' },
    naien: { name: '奈恩·希格', title: '天界博士 · 强化', h: 112, services: ['quest', 'enhance'],
      greet: ['别碰那个箱子。对，就是你手边那个。'], lines: ['魔刹石的硬度比龙鳞高，可是一敲就会顺着纹路裂开。很美，对吧？', '巨兽的心跳我录下来了。它跳得很慢，像在等什么人。', '我三天没睡了。没关系，再三天就好。'],
      look: 'Doctor Nain Sieger, a scientist of the Heavenly Realm: a slim scholar with messy silver-white hair, round brass goggles on the forehead, a long white lab coat with ink stains over a teal vest, holding a rolled blueprint and a dark purple crystal shard' },
  },
  scenes: {
    anton_deck: { name: '苍穹贵族号', area: '舰桥甲板', kind: 'town', width: 2300, theme: 'raidAnFog', bgm: 'guild', ambient: 'magic', map: [80, 0],
      props: [{ art: 'world/p_crates', x: 420, h: 80, y: 30 }, { art: 'world/p_telescope', x: 1010, h: 96, y: 24 }, { art: 'world/p_magiclamp', x: 700, h: 110, y: 20 }, { art: 'world/p_barrels', x: 1860, h: 76, y: 36 }, { art: 'world/p_magiclamp', x: 1560, h: 110, y: 20 }],
      npcs: [{ npc: 'jackter', x: 1160, y: 50 }, { npc: 'naien', x: 1640, y: 58 }],
      exits: [{ side: 'down', x: 260, to: 'heaven_gate' }, { side: 'right', to: 'anton_field' }] },
    anton_field: { name: '天界', area: '吞噬能源者安徒恩', kind: 'field', width: 2800, theme: 'raidAnVolcano', bgm: 'field', map: [90, -3],
      exits: [{ side: 'left', to: 'anton_deck' }] },
  },

  abyss: null,   // 这一章后面接安徒恩团本，装备从团本出，不另开深渊派对
  story: { chapter: '第八章 · 吞噬能源者安徒恩', prefix: 'q_at', pre: 'q_si09', npc: 'jackter', scene: 'anton_deck', steps: [
    { t: 'arrive', npc: 'agonzo', to: 'jackter', name: '断电的皇都', scene: 'anton_deck', reward: { exp: 0.05, gold: 3000 },
      desc: '天界的皇都一夜之间断了电。从天界之门往上走，登上旗舰「苍穹贵族号」，去见总司令杰克特。',
      talk: { offer: ['……卢克西还在睡。让她睡吧。', '刚才有一封天界来的信，玛琳·基希卡写的。皇都根特的灯，一夜之间全灭了。', '信上说，有一座会走路的山，爬上了他们的能源中心。', '我：会走路的山？', '那不是山。是第七使徒，安徒恩。', '从天界之门往上走，他们的旗舰在等你。'], doing: ['天界之门上方，Lv.60 才能登舰。'],
        done: ['你就是打倒希洛克的人？比我想的年轻。', '我是杰克特，天界的总司令。站稳了，这艘船现在就停在巨兽的嘴边上。'] } },
    { t: 'talk', with: 'naien', npc: 'jackter', to: 'naien', name: '会走路的山', reward: { exp: 0.04, gold: 3000 },
      desc: '杰克特让你去找甲板另一头的奈恩·希格博士，弄清楚安徒恩到底是什么。',
      talk: { offer: ['往那边看。海平线上那一整块黑的，全是它。', '它趴在能源中心上，把天界几百年攒下的能量当早饭吃。我们的炮打上去，它连头都不抬。', '去找奈恩·希格。甲板那头，头发乱糟糟、抱着图纸的那位。只有博士知道怎么让它疼。'], doing: ['奈恩·希格就在甲板右边。'],
        done: ['第七使徒，安徒恩。背上背着一座火山，火山上住着一整个种族——塔尔坦人。', '炮弹打不穿它，可是它也要走路。要走路，就有关节。', '我用魔刹石做了导弹，能把关节打碎。现在只缺两样东西：一条能开火的船，和一个敢爬上去的人。', '我：船不是有了吗？', '船腹那几层，昨晚被它喷的黑雾吞掉了。炮，就在那里面。'] } },
    { t: 'boss', dungeon: 'an_hull', npc: 'naien', to: 'jackter', name: '船腹里的黑雾', reward: { exp: 0.12, gold: 5000 },
      desc: '黑雾吞没了苍穹贵族号的船腹。打亮应急灯，穿过船舱，打倒占据炮台的歼灭之内尔贝。',
      talk: { offer: ['船腹里没电，灯要靠你自己打亮。', '雾里的船员……还在走动。他们已经听不见命令了。', '最里面有个东西在偷电，叫内尔贝。它把电吸满的那一下，整层船舱都会变成焦炭。别让它吸满。'], doing: ['它开始充能时，什么都别管，打断它。'],
        done: ['炮台的灯亮了。……下面的弟兄，你见到了？', '我：他们最后安静下来了。', '……好。名单我来写。每一个名字我都认得。'] } },
    { t: 'boss', dungeon: 'an_pillar', npc: 'naien', name: '擎天之柱', collect: { key: 'q_at_masha', item: '魔刹石弹芯', icon: 'q_si_memory', desc: '插在巨兽关节里的魔刹石弹芯。淡紫色的纹路还在发烫。' }, reward: { exp: 0.12, gold: 5000 },
      desc: '第一发魔刹石导弹卡在了安徒恩的膝盖里，没有引爆。爬上「擎天之柱」，打倒守在那里的炽炎之艾格尼丝，把弹芯带回来。',
      talk: { offer: ['第一发打中了。坏消息是没炸，卡在膝盖的岩甲里。', '那条腿，士兵们叫它“擎天之柱”。它会抬腿，你要抓稳。', '守在上面的叫艾格尼丝。她头顶还有一只眼睛——那只眼睛睁开的时候，转过身去。'], doing: ['她分成好几个的时候，只有一个会疼。'],
        done: ['弹芯完好。我重新接了引信，再打一次。', '……听见了吗？咚的一声。那是它跪下去的声音。', '使徒跪下了。我活了四十年，第一次觉得自己的算术有用。'] } },
    { t: 'talk', with: 'jackter', npc: 'naien', to: 'jackter', name: '撤军令', reward: { exp: 0.04, gold: 3000 },
      desc: '皇都送来了摄政尤尔根的命令。回到杰克特那里。',
      talk: { offer: ['皇都来人了。封蜡是摄政尤尔根的。', '杰克特看完以后一句话都没说。你去看看吧。'], doing: ['杰克特在甲板左边。'],
        done: ['摄政大人说，巨兽已经受伤，够了。命令舰队即刻撤回皇都，保护贵族们的安全。', '@naien：它只是跪下了，没有死。三天，最多三天，它就能重新站起来。', '我打了三十年仗，没有违抗过一次命令。', '我：那这一次呢？', '……这一次，无线电好像坏了。博士，你说是不是？', '@naien：坏了。被雷劈的。很严重。', '听见了？去火山。塔尔坦人的首领在那里。'] } },
    { t: 'boss', dungeon: 'an_volcano', name: '全能之玛特伽', reward: { exp: 0.14, gold: 7000 },
      desc: '安徒恩背上的黑色火山里，塔尔坦人的首领玛特伽正在操纵巨兽。打碎它的能量罩，打倒它。',
      talk: { offer: ['塔尔坦人在它背上住了很久很久，一直把它当神。', '可是奈恩听了三天心跳，说不对劲——它每次抬脚之前，火山里都会先响一声鼓。', '@naien：有人在给它下命令。', '玛特伽。它自称“全能”。它身上那层罩子放着不管就会炸开，别停手，打碎它。'], doing: ['罩子碎掉的那几秒，就是你的机会。'],
        done: ['它死之前说了什么？', '我：它对安徒恩说，“你只不过是个道具而已。”', '……那个大家伙，听见了吗？', '@naien：听见了。心跳，停了一拍。'] } },
    { t: 'raid', dungeon: 'an_heart', npc: 'naien', name: '安徒恩的心脏', reward: { exp: 0.2, gold: 10000, coins: 2 },
      desc: '没有了玛特伽，安徒恩反而狂暴了。沿着能量管道进入它的身体，停下它的心脏。',
      talk: { offer: ['它站起来了。没有人给它下命令，可它还是在吃，比以前吃得更凶。', '我把这三天的心跳翻译了一遍。只有一句话，一直重复。', '我：它说什么？', '“想回家。”', '它在攒力气，想撞开一条回魔界的路。天界的能源中心，正好在它回家的路上。', '……去停下它吧。再这样下去，皇都会先死掉。'], doing: ['地上铺开红圈的时候，跳起来。它的防御细胞要先清掉。'],
        done: ['停了。录音带转到头了。', '最后那一下很轻。我想，它是睡着了。'] } },
    { t: 'handin', to: 'jackter', npc: 'naien', name: '灯亮了', reward: { exp: 0.1, gold: 8000, items: [{ key: 'raid_an_core', n: 2 }, { key: 'raid_magic_ore', n: 10 }] },
      desc: '安徒恩倒下了。去甲板上找杰克特。',
      talk: { offer: ['去甲板上看看。总司令站在那里半个小时了，帽子都没戴。'],
        done: ['看那边。……第一盏。南门的。', '第二盏，第三盏。东门也亮了。', '摄政大人的第二封信到了，说要审判我抗命。随他吧，今晚他念信的时候，用的是我们抢回来的电。', '@naien：总司令，有一件事。心脏停下之前，有人在跟它说话。不是玛特伽。', '我：说了什么？', '@naien：“辛苦了，安徒恩。下一个。”是个女人的声音。', '……有人在一个一个地数使徒。', '暗黑城那边，圣职者们最近也不太平。他们说，有个几百年前就被封住的名字，又开始流血了。', '——吞噬能源者安徒恩篇 · 完——'] } },
  ] },

  art: {
    chars: {},
    gates: {
      an_hull: 'a torn open steel airlock hatch of a giant flying battleship used as a gate, riveted grey-blue armor plates bent outward, broken pipes, a pale steel-blue portal',
      an_pillar: 'a colossal rocky leg joint of a mountain-sized turtle beast used as a gate, cracked black basalt plates with glowing orange lava seams, dark purple crystal missiles stuck in the rock on both sides, an orange portal',
      an_volcano: 'a black volcano crater mouth used as a gate, jagged obsidian spikes forming an arch, old tribal stone carvings of a horned giant on both pillars, a deep red-orange portal',
      an_heart: 'a gate made of thick dark red muscle and giant ribs forming an arch, pulsing veins wrapped around broken steel energy pipes, a crimson portal',
    },
  },
});
