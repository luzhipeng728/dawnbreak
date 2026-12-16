/* =====================================================================
   希洛克攻坚战 · RA4 节点地下城
   每个节点使用独立主题、专属小怪和专属领主；规则核心仍在 raid_core.js。
   ===================================================================== */
const SIROCO_RAID_SPEC = { id: 'sirocoRaid', lvl: 63, power: 1.12, bossPower: 1.2, atkPower: 1.08 };
regionTheme('siroRaidMirror', { grade: { tint: 'rgba(40,170,200,0.13)', fog: 'rgba(90,220,255,0.1)' }, ambient: 'motes', rgb: '110,220,255', pal: { sky: ['#061d2b', '#0b4a5c', '#16849a'], far: '#03121b', haze: '#58ddf0', floor: ['#092d3b', '#0d5361', '#061d2b'], line: 'rgba(120,240,255,.5)' } });
regionTheme('siroRaidCoffin', { grade: { tint: 'rgba(170,50,190,0.16)', fog: 'rgba(230,120,255,0.1)' }, ambient: 'wisps', rgb: '220,120,255', pal: { sky: ['#16051f', '#42135c', '#812b95'], far: '#0b0312', haze: '#e078ff', floor: ['#25102f', '#4b1d58', '#1b0925'], line: 'rgba(236,130,255,.48)' } });
regionTheme('siroRaidGate', { grade: { tint: 'rgba(220,155,40,0.13)', fog: 'rgba(255,210,90,0.08)' }, ambient: 'motes', rgb: '255,205,110', pal: { sky: ['#211306', '#5c3410', '#a56a1b'], far: '#120a03', haze: '#ffd36a', floor: ['#38220c', '#674116', '#241407'], line: 'rgba(255,220,130,.48)' } });
// 官方小怪：被侵蚀的格里姆希克教徒系（一般教徒 / 战士 / 上级教徒，잠식된 그림시커 일반신도·전사·상급신도 [NAMU-DG][NAMU-LAW]）+ 希洛克的碎片（P2 第 1 界 [SR-P2]【存疑】）。
// 公开资料只写了“血量低、基本无威胁”[YW-忆][91-破]，没有技能表：每种怪按定位配了真实的技能组（近战 / 冲锋 / 施法 / 自爆，带状态和位移），不再是占位【原创，标存疑】。
const SIROCO_RAID_MOB_DEFS = {
  // 一般教徒：成群的杂兵——连击、散射、临死前自爆（逼人别扎堆）
  siRaidMob_grimFollower: { name: '被侵蚀的格里姆希克一般教徒', tier: 'swarm', arch: 'swarm', size: [13, 11, 92], elem: 'dark', art: ['voidcaster', { hue: -60, sat: 0.9, bright: 0.72 }], skills: [{ use: 'swipe', n: 2, reach: 70, dmg: 0.8, cd: [1.6, 2.4] }, { use: 'shot', mode: 'spread', n: 3, spread: 36, speed: 260, dmg: 0.65, cd: [3.5, 5] }, { use: 'explode', r: 64, windup: 0.9, dmg: 0.9, cd: [8, 11] }] },
  // 战士：重击 + 冲锋 + 跳劈（落点预警）
  siRaidMob_grimWarrior: { name: '被侵蚀的格里姆希克战士', arch: 'aggressive', size: [17, 14, 108], weight: 2, elem: 'dark', art: ['jailer', { hue: -80, sat: 0.85, bright: 0.74 }], skills: [{ use: 'swipe', clip: 'slam', reach: 96, width: 30, windup: 0.6, dmg: 1.15, cd: [2.2, 3.2] }, { use: 'dash', len: 280, speed: 640, windup: 0.65, dmg: 1, cd: [4, 6] }, { use: 'leap', r: 84, dmg: 1.1, cd: [7, 9] }] },
  // 上级教徒：远程施法——地面法阵、给友军上盾、追踪弹、黑暗泥沼（减速）
  siRaidMob_grimElder: { name: '被侵蚀的格里姆希克上级教徒', tier: 'caster', arch: 'kiter', elem: 'dark', art: ['archbishop', { hue: -50, sat: 0.9, bright: 0.75 }], skills: [{ use: 'mark', delay: 0.9, r: 60, dmg: 1, cd: [5, 7] }, { use: 'buff', kind: 'shield', target: 'allies', r: 240, amt: 0.1, dur: 6, cd: [11, 15] }, { use: 'shot', mode: 'homing', n: 2, speed: 230, turn: 2.2, dmg: 0.8, cd: [3.5, 5] }, { use: 'pool', at: 'target', r: 70, windup: 0.9, linger: 3, zone: 'slow', dmg: 0.25, cd: [9, 12] }] },
  // 希洛克的碎片：瞬移到身后连击 + 自爆 + 黑暗致盲泥沼
  siRaidMob_sirocoShard: { name: '希洛克的碎片', tier: 'swarm', arch: 'swarm', size: [11, 10, 60], scale: 0.8, elem: 'dark', art: ['siPhantom', { hue: 140, sat: 0.8, bright: 0.8 }], skills: [{ use: 'seq', cd: [5, 7], steps: [{ use: 'blink', to: 'behind', dist: 54 }, { use: 'swipe', n: 2, reach: 56, dmg: 0.72 }] }, { use: 'explode', r: 74, windup: 0.8, dmg: 1.1, cd: [6, 8] }, { use: 'pool', at: 'self', r: 52, windup: 0.6, linger: 3, zone: 'blind', dmg: 0.2, cd: [10, 13] }] },
  // ---- 精英（RAID_ELITE 破防条件 + 专属技能组，docs/RAID_SIROCO.md §精英）----
  // 门（破坏之门）：门身两侧各一台发电机，壳在时几乎不掉血；不断召唤教徒 + 激光 + 地面轰击 [91-破][NAMU-LAW]
  siRaidMob_gate: { name: '门', tier: 'elite', arch: 'guard', size: [26, 18, 150], weight: 9, speed: 0, noGrab: true, elem: 'dark', art: ['gatekeeper', { hue: -100, sat: 0.6, bright: 0.6 }], skills: [{ use: 'summon', kind: 'siRaidMob_grimFollower', n: 2, max: 6, lvlOff: -1, cd: [7, 9] }, { use: 'laser', windup: 1, dur: 0.9, sweep: 70, dmg: 0.5, cd: [6, 8] }, { use: 'mark', delay: 1, r: 70, dmg: 1.1, cd: [7, 9] }, { use: 'aoe', shape: 'ring', at: 'self', r: 210, r0: 90, windup: 1.2, dmg: 1.1, cd: [10, 13] }] },
  // 崔拉（幻影之界）：冲锋 + 蓄力重击，起手闪光时命中它能打断 → 破防
  siRaidMob_kula: { name: '崔拉', tier: 'elite', arch: 'aggressive', size: [16, 13, 108], elem: 'dark', art: ['siPhantom', { hue: 150, sat: 1 }], skills: [{ use: 'dash', len: 320, speed: 700, windup: 0.7, dmg: 1, cd: [4, 6] }, { use: 'swipe', n: 3, reach: 96, dmg: 1, cd: [3, 4.5] }, { use: 'aoe', shape: 'circle', at: 'self', r: 150, windup: 1, dmg: 1.15, cd: [8, 10] }] },
  // 昙娜（幻影之界）：远程散射 + 放出电球飞向自己回血，要拦截
  siRaidMob_tanna: { name: '昙娜', tier: 'elite', arch: 'kiter', size: [16, 13, 108], elem: 'dark', art: ['siPhantom', { hue: -150, sat: 1 }], skills: [{ use: 'shot', mode: 'spread', n: 3, spread: 40, speed: 340, dmg: 0.8, cd: [3, 5] }, { use: 'rain', kind: 'bolt', n: 4, r: 46, spread: 180, windup: 1, dmg: 1, cd: [7, 9] }, { use: 'blink', to: 'away', dist: 220, cd: [8, 11] }] },
  // 镜之侍女（梦幻之黎明）：读条召唤玩家的分身，读条结束前杀光才能打断
  siRaidMob_maid: { name: '魅惑的侍女', tier: 'elite', arch: 'kiter', size: [15, 13, 104], weight: 3, elem: 'dark', art: ['voidcaster', { hue: 300, sat: 1, bright: 0.85 }], skills: [{ use: 'shot', mode: 'homing', n: 2, speed: 240, turn: 2.4, dmg: 0.85, cd: [4, 6] }, { use: 'mark', delay: 1, r: 70, dmg: 1.05, cd: [6, 8] }, { use: 'seq', cd: [9, 12], steps: [{ use: 'blink', to: 'behind', dist: 80 }, { use: 'swipe', n: 2, reach: 80, dmg: 1 }] }] },
  // 吞噬者（记忆的碎片 / 痛苦之镜）：吐出属性球，打碎才不会被它吸收回血 [YW-忆]
  siRaidMob_devour: { name: '吞噬者', tier: 'elite', arch: 'aggressive', size: [20, 16, 120], weight: 5, elem: 'dark', art: ['jailer', { hue: 20, sat: 1, bright: 0.85 }], skills: [{ use: 'swipe', n: 2, reach: 110, width: 34, windup: 0.6, dmg: 1.2, cd: [3, 4.5] }, { use: 'pull', mode: 'in', r: 260, force: 260, dur: 0.9, windup: 0.8, dmg: 0.4, cd: [8, 11] }, { use: 'leap', r: 100, dmg: 1.2, cd: [7, 9] }] },
  // 凝视者（无形之门）：头顶睁眼时不能攻击它（反伤），先杀分身
  siRaidMob_watcher: { name: '凝视者', tier: 'elite', arch: 'guard', size: [18, 15, 124], weight: 5, speed: 60, elem: 'dark', art: ['sirocoRaidOracle', { hue: 40 }], skills: [{ use: 'laser', windup: 0.9, dur: 1, sweep: 50, dmg: 0.45, cd: [5, 7] }, { use: 'shot', mode: 'homing', n: 3, speed: 240, turn: 2.2, dmg: 0.8, cd: [4, 6] }, { use: 'cone', ang: 60, len: 280, windup: 1, dur: 1, dmg: 0.4, col: '#8aff9a', cd: [8, 10] }] },
};
for (const [id, M] of Object.entries(SIROCO_RAID_MOB_DEFS)) regionMonster(SIROCO_RAID_SPEC, id, M, false);
// 精英登记（破防条件见 game/raid_elite.js）：房间 spec 写 eliteSpec 引用；击杀上报 → raid_core 节点的 elites[id]
if (typeof defineRaidElite === 'function') {
  defineRaidElite('siEliteGate', { name: '门', mon: 'siRaidMob_gate', type: 'breakShell', p: { shells: 2, hits: 4, shieldMul: 0.1, weakDur: 10, regen: 22 }, hp: 1.1, text: '打碎两侧的发电机，门才吃得到伤害' });
  defineRaidElite('siEliteKula', { name: '崔拉', mon: 'siRaidMob_kula', type: 'counterBreak', p: { every: 9, windup: 2.4, flashAt: 1.4, flashLen: 0.8, punish: 0.25, weakDur: 6 }, text: '看到闪光的瞬间命中崔拉，打断她的蓄力' });
  defineRaidElite('siEliteTanna', { name: '昙娜', mon: 'siRaidMob_tanna', type: 'intercept', p: { every: 9, orbN: 2, travel: 6, need: 4, healPct: 0.05 }, text: '打掉飞向昙娜的电球，连续拦截 4 个让她破防' });
  defineRaidElite('siEliteMaid', { name: '魅惑的侍女', mon: 'siRaidMob_maid', type: 'killClone', p: { every: 14, cast: 9, cloneN: 2, punish: 0.4 }, text: '读条结束前杀光玩家的分身，打断侍女' });
  defineRaidElite('siEliteDevour', { name: '吞噬者', mon: 'siRaidMob_devour', type: 'elemBall', p: { every: 8, ballN: 2, need: 2, life: 9, healPct: 0.04 }, text: '打碎它吐出的属性球，否则它会吸收回血' });
  defineRaidElite('siEliteWatcher', { name: '凝视者', mon: 'siRaidMob_watcher', type: 'eyeGuard', p: { closed: 12, open: 12, cloneN: 2, reflect: 0.1, punish: 0.35 }, text: '睁眼时别攻击凝视者，先杀掉分身' });
}
// 领主模板：两阶段（100% / 50%），没有通用破招槽 / 狂暴（官方的虚弱只来自各自的机制，P3 由 raid_mech 脚本接管）
const raidBoss = (id, name, art, elem, first, second, extra = {}) => regionMonster(SIROCO_RAID_SPEC, id, { name, lvl: extra.lvl || 64, size: extra.size || [18, 15, 126], speed: extra.speed || 100, scale: extra.scale ?? 0.92, elem, art, hook: extra.hook, mechs: extra.mechs || [], phases: [{ at: 1, skills: first }, { at: 0.5, enter: extra.enter || { say: `${name}进入第二阶段！` }, skills: second }] }, true);
raidBoss('siRaidBoss_gatekeeper', '遗忘姓名的守门人', 'gatekeeper', 'light', [{ use: 'pull', clip: 'sigA', mode: 'in', r: 320, force: 300, dur: 1, windup: 0.8, dmg: 0.4, cd: [8, 11] }, { use: 'swipe', clip: 'sigB', n: 3, reach: 120, width: 34, windup: 0.6, dmg: 1.15, cd: [3, 4.5] }, { use: 'aoe', clip: 'charge', shape: 'ring', at: 'self', r: 230, r0: 90, windup: 1, dmg: 1.2, down: true, cd: [8, 10] }], [{ use: 'dash', clip: 'sigA', len: 360, speed: 690, windup: 0.8, dmg: 1.25, cd: [7, 9] }, { use: 'aoe', clip: 'sigB', shape: 'circle', at: 'self', r: 200, windup: 1.2, dmg: 1.3, cd: [9, 11] }], { scale: 0.84 });
raidBoss('siRaidBoss_haniel', '魅惑之哈妮尔', 'sirocoRaidMimic', 'dark', [{ use: 'shot', clip: 'sigA', mode: 'straight', n: 1, speed: 520, dmg: 1.05, cd: [4, 6] }, { use: 'aoe', clip: 'sigB', shape: 'circle', at: 'self', r: 150, windup: 0.9, dmg: 1.2, cd: [7, 9] }, { use: 'dash', clip: 'sigA', len: 300, speed: 700, windup: 0.6, dmg: 1.1, cd: [6, 8] }], [{ use: 'aoe', clip: 'rage', shape: 'ring', at: 'self', r: 300, r0: 120, windup: 1, dmg: 1.15, cd: [8, 10] }, { use: 'swipe', clip: 'sigB', n: 4, reach: 96, dmg: 1.05, cd: [4, 6] }], { scale: 0.78 });
// 蕾娜：7 招按顺序放（raid_mech 的 loop），每招之后回到中央、脚下黑雾站着不动（rest：短暂受伤 ×1.3）[91-夜][NAMU-WIT]；AI 自己不放（cd 很长）
raidBoss('siRaidBoss_lena', '魔弹持有者蕾娜', 'sirocoRaidFrost', 'dark', [
  { use: 'rain', id: 'lnRain', clip: 'sigA', kind: 'bolt', n: 7, r: 50, spread: 220, windup: 1, dmg: 1.05, cd: [60, 60], say: '雨点爆炸！' },
  { use: 'mark', id: 'lnBolt', clip: 'atk1', mode: 'burst', delay: 1.2, r: 80, dmg: 1.2, cd: [60, 60], say: '指定雷击！' },
  { use: 'dash', id: 'lnGrab', clip: 'sigB', carry: true, speed: 720, windup: 0.9, dmg: 1.1, cd: [60, 60], say: '抓住你了——枪舞！' },
  { use: 'mark', id: 'lnSnipe', clip: 'sigA', mode: 'burst', delay: 1.6, r: 110, dmg: 1.4, cd: [60, 60], say: '蓝色标记——爆裂射击！' },
  { use: 'shot', id: 'lnBarrage', clip: 'sigB', mode: 'spread', n: 12, spread: 330, speed: 300, dmg: 0.8, cd: [60, 60], say: '十二方向弹幕！' },
  { use: 'shot', id: 'lnHead', clip: 'atk1', mode: 'straight', n: 3, speed: 680, dmg: 1.15, cd: [60, 60], say: '三连爆头！' },
  { use: 'pool', id: 'lnFeather', clip: 'sigA', trail: true, zone: 'blind', dur: 5, every: 0.5, r: 40, cd: [60, 60], say: '黑羽散落……' }],
  [{ use: 'shot', clip: 'sigA', mode: 'straight', n: 3, speed: 620, dmg: 1.1, cd: [60, 60] }], { scale: 0.78 });
raidBoss('siRaidBoss_gusty', '灭食之古斯迪', 'sirocoRaidGorge', 'dark', [{ use: 'pull', clip: 'sigA', mode: 'out', r: 240, force: 300, dur: 0.8, windup: 0.6, dmg: 0.6, cd: [8, 11] }, { use: 'leap', clip: 'sigB', r: 110, dmg: 1.25, cd: [6, 8] }, { use: 'rain', clip: 'atk1', kind: 'hex', n: 5, r: 52, spread: 180, windup: 1, dmg: 1.05, cd: [7, 9] }], [{ use: 'pull', clip: 'rage', mode: 'in', r: 320, force: 300, dur: 1.2, windup: 0.9, dmg: 0.5, cd: [10, 13] }, { use: 'mark', clip: 'sigA', delay: 1, r: 64, dmg: 0.9, status: 'slow', cd: [8, 10] }], { scale: 0.86 });
raidBoss('siRaidBoss_grumi', '飘荡的咕噜米', 'sirocoRaidCinder', 'light', [{ use: 'shot', clip: 'sigA', mode: 'spread', n: 5, spread: 48, speed: 300, dmg: 0.72, cd: [4, 6] }, { use: 'rain', clip: 'sigB', kind: 'bolt', n: 5, r: 54, spread: 180, windup: 1.1, dmg: 1.1, cd: [7, 9] }], [{ use: 'shot', clip: 'sigA', mode: 'spread', n: 9, spread: 160, speed: 260, dmg: 0.7, cd: [5, 7] }, { use: 'laser', clip: 'sigB', windup: 0.8, dur: 1.2, sweep: 90, dmg: 0.42, cd: [7, 9] }], { scale: 0.8 });
raidBoss('siRaidBoss_vita', '慈悲之维塔', 'sirocoRaidDawn', 'light', [{ use: 'pool', clip: 'sigA', at: 'target', r: 90, windup: 1, linger: 4, zone: 'slow', dmg: 0.3, cd: [7, 9] }, { use: 'rain', clip: 'sigB', kind: 'bolt', n: 6, r: 44, spread: 200, windup: 0.9, dmg: 1.05, cd: [7, 9] }, { use: 'dash', clip: 'atk1', len: 380, speed: 760, windup: 0.7, dmg: 1.15, cd: [6, 8] }], [{ use: 'lanes', clip: 'sigA', kind: 'bolt', lanes: 5, hit: 3, windup: 0.85, dmg: 1.1, cd: [8, 10] }], { scale: 0.82 });
raidBoss('siRaidBoss_nex', '公义之奈克斯', 'sirocoRaidEclipse', 'dark', [{ use: 'aoe', clip: 'atk1', shape: 'line', at: 'target', hw: 30, windup: 0.8, dmg: 1.2, cd: [4, 6] }, { use: 'swipe', clip: 'sigA', n: 3, reach: 120, dmg: 1.15, cd: [3, 4.5] }, { use: 'pull', clip: 'sigB', mode: 'in', r: 300, force: 280, dur: 1, windup: 0.8, dmg: 0.4, cd: [8, 11] }], [{ use: 'rain', clip: 'sigA', kind: 'bolt', n: 5, r: 50, windup: 1, dmg: 1.15, cd: [7, 9] }], { scale: 0.82 });
raidBoss('siRaidBoss_nightmare', '惊悸梦魇', 'sirocoRaidNightmare', 'dark', [{ use: 'blink', clip: 'sigA', to: 'behind', dist: 100, cd: [5, 7] }, { use: 'aoe', clip: 'sigB', shape: 'cross', at: 'self', hw: 26, windup: 1, dmg: 1.2, cd: [7, 9] }, { use: 'rain', clip: 'rage', kind: 'bolt', n: 6, r: 50, spread: 200, windup: 0.9, dmg: 1.05, cd: [8, 10] }], [{ use: 'aoe', clip: 'sigA', shape: 'circle', at: 'self', r: 220, windup: 1.3, dmg: 1.35, cd: [10, 12] }], { scale: 0.8 });
raidBoss('siRaidBoss_phantom', '无形之希洛克', 'sirocoRaidPhantom', 'dark', [{ use: 'aoe', clip: 'sigA', shape: 'line', at: 'target', hw: 34, windup: 0.9, dmg: 1.2, cd: [5, 7] }, { use: 'seq', clip: 'atk1', cd: [8, 11], steps: [{ use: 'blink', to: 'behind', dist: 90 }, { use: 'swipe', n: 2, reach: 110, dmg: 1.2 }] }, { use: 'pool', clip: 'sigB', at: 'target', r: 80, windup: 0.9, linger: 3, zone: 'blind', dmg: 0.3, cd: [7, 9] }], [{ use: 'rain', clip: 'sigA', kind: 'bolt', n: 5, r: 50, spread: 160, windup: 0.9, dmg: 1.05, cd: [8, 10] }], { scale: 0.74 });
raidBoss('siRaidBoss_crone', '梦魇之沃德海格', 'sirocoRaidOracle', 'dark', [{ use: 'laser', clip: 'sigA', windup: 0.9, dur: 1, sweep: 0, dmg: 0.45, cd: [5, 7] }, { use: 'shot', clip: 'sigB', mode: 'homing', n: 3, speed: 240, turn: 2.2, dmg: 0.85, cd: [4, 6] }, { use: 'rain', clip: 'rage', kind: 'bolt', n: 5, r: 50, spread: 180, windup: 1, dmg: 1, cd: [8, 10] }], [{ use: 'cone', clip: 'sigA', ang: 60, len: 300, windup: 1, dur: 1.2, dmg: 0.4, col: '#8aff9a', cd: [7, 9] }], { scale: 0.8 });
raidBoss('siRaidBoss_siroco', '无形之希洛克', 'sirocoRaidFinal', 'dark', [{ use: 'swipe', clip: 'sigA', n: 4, reach: 128, width: 38, windup: 0.55, dmg: 1.32, cd: [2.4, 3.6] }, { use: 'shot', clip: 'sigB', mode: 'arc', n: 4, speed: 300, spread: 120, r: 72, dmg: 0.86, cd: [5, 7] }], [{ use: 'laser', clip: 'sigA', windup: 0.8, dur: 1.6, sweep: 110, dmg: 0.48, cd: [7, 9] }, { use: 'rain', clip: 'sigB', kind: 'bolt', n: 7, r: 50, spread: 220, windup: 0.9, dmg: 1.15, cd: [8, 10] }], { lvl: 64, scale: 0.76, size: [24, 18, 154], speed: 108 });
// ---- 阻截战补全的图（P1 全图）：幻影之界 / 归还之昼 / 幻影之城；讨伐战第 1 界：否定 / 压抑 / 忘却 / 真理之棺 ×3 / 阴影之棺。招式是占位，机制在 raid_mech（P2/P3） ----
raidBoss('siRaidBoss_kulaTanna', '崔拉 & 昙娜', ['sirocoRaidMimic', { hue: 150, sat: 0.9 }], 'dark', [{ use: 'seq', clip: 'atk1', cd: [6, 8], steps: [{ use: 'blink', to: 'behind', dist: 90 }, { use: 'swipe', n: 2, reach: 104, dmg: 1.1 }] }, { use: 'shot', clip: 'sigA', mode: 'spread', n: 4, spread: 50, speed: 360, dmg: 0.8, cd: [4, 6] }], [{ use: 'aoe', clip: 'sigB', shape: 'cross', at: 'self', hw: 26, windup: 1, dmg: 1.2, cd: [7, 9] }], { scale: 0.78 });
raidBoss('siRaidBoss_myungho', '万兽之皇明皓', ['jailer', { hue: 40, sat: 1.1, bright: 0.9 }], 'fire', [{ use: 'dash', len: 420, speed: 760, windup: 0.7, dmg: 1.2, cd: [5, 7] }, { use: 'leap', r: 120, dmg: 1.25, cd: [7, 9] }, { use: 'swipe', n: 3, reach: 110, width: 34, dmg: 1.1, cd: [3, 4.5] }], [{ use: 'aoe', shape: 'ring', at: 'self', r: 260, r0: 100, windup: 1, dmg: 1.2, cd: [8, 10] }], { scale: 1.05, size: [22, 16, 136] });
raidBoss('siRaidBoss_rodos', '破坏之洛多斯', ['gatekeeper', { hue: 150, sat: 0.8, bright: 0.8 }], 'dark', [{ use: 'swipe', n: 2, reach: 120, width: 36, windup: 0.7, dmg: 1.2, cd: [3, 4.5] }, { use: 'aoe', shape: 'line', at: 'target', hw: 30, windup: 0.9, dmg: 1.2, cd: [6, 8] }], [{ use: 'leap', r: 120, dmg: 1.3, cd: [7, 9] }], { scale: 0.8 });
raidBoss('siRaidBoss_nightmare2', '惊悸梦魇', ['sirocoRaidNightmare', { hue: 40 }], 'dark', [{ use: 'blink', clip: 'sigA', to: 'behind', dist: 100, cd: [5, 7] }, { use: 'aoe', clip: 'sigB', shape: 'cross', at: 'self', hw: 26, windup: 1, dmg: 1.2, cd: [7, 9] }], [{ use: 'rain', clip: 'sigA', kind: 'bolt', n: 6, r: 48, spread: 200, windup: 1, dmg: 1.1, cd: [8, 10] }]);
raidBoss('siRaidBoss_kain', '迷雾中的暗杀者凯恩', ['assassin', { hue: -40, sat: 0.9 }], 'dark', [{ use: 'seq', cd: [6, 8], steps: [{ use: 'blink', to: 'behind', dist: 70 }, { use: 'swipe', n: 2, reach: 90, windup: 0.3, dmg: 1.0 }] }, { use: 'dash', len: 400, speed: 780, windup: 0.7, dmg: 1.2, cd: [5, 7] }], [{ use: 'pool', at: 'target', r: 90, windup: 0.9, linger: 4, zone: 'blind', dmg: 0.3, cd: [8, 10] }], { scale: 0.92 });
raidBoss('siRaidBoss_luxi', '卢克西', ['sirocoRaidOracle', { hue: 120 }], 'dark', [{ use: 'shot', clip: 'sigB', mode: 'homing', n: 3, speed: 240, turn: 2.2, dmg: 0.85, cd: [4, 6] }, { use: 'laser', clip: 'sigA', windup: 0.9, dur: 1, sweep: 40, dmg: 0.45, cd: [6, 8] }], [{ use: 'rain', clip: 'sigA', kind: 'hex', n: 5, r: 50, spread: 180, windup: 1, dmg: 1.05, cd: [7, 9] }], { scale: 0.8 });
// 真理的意识之棺的三个形态（共享血量）：基里（无言）/ 莱斯特（无念）/ 拉维茜（无我）[QQ][NAMU-C1]
raidBoss('siRaidBoss_formGiri', '无言之希洛克-基里', ['siroco', { hue: 200, sat: 0.8 }], 'dark', [{ use: 'swipe', n: 3, reach: 120, width: 36, windup: 0.6, dmg: 1.2, cd: [3, 4.5] }, { use: 'aoe', shape: 'line', at: 'target', hw: 34, windup: 0.9, dmg: 1.2, cd: [5, 7] }], [{ use: 'rain', kind: 'bolt', n: 5, r: 50, spread: 180, windup: 1, dmg: 1.1, cd: [8, 10] }], { scale: 1.2 });
raidBoss('siRaidBoss_formLester', '无念之希洛克-莱斯特', ['siroco', { hue: 90, sat: 0.8 }], 'dark', [{ use: 'shot', mode: 'spread', n: 5, spread: 60, speed: 330, dmg: 0.85, cd: [4, 6] }, { use: 'pull', mode: 'in', r: 300, force: 280, dur: 1, windup: 0.8, dmg: 0.4, cd: [8, 11] }], [{ use: 'aoe', shape: 'ring', at: 'self', r: 280, r0: 110, windup: 1, dmg: 1.2, cd: [8, 10] }], { scale: 1.2 });
raidBoss('siRaidBoss_formLavicy', '无我之希洛克-拉维茜', ['siroco', { hue: -40, sat: 0.9 }], 'dark', [{ use: 'dash', len: 380, speed: 760, windup: 0.7, dmg: 1.2, cd: [5, 7] }, { use: 'aoe', shape: 'cross', at: 'self', hw: 28, windup: 1, dmg: 1.2, cd: [7, 9] }], [{ use: 'laser', windup: 0.9, dur: 1.2, sweep: 80, dmg: 0.45, cd: [7, 9] }], { scale: 1.2 });
// 跨图惩罚召唤的怪（raid_pen 在对方的图里刷）：高血量幻影（幻影之界）/ 玄武（归还之昼 → 黎明）/ 伪装者（归还之昼 → 幻影之界）[QQ][91-界]
const SIROCO_RAID_PEN_MOBS = {
  siRaidMob_phantomAdd: { name: '幻影', tier: 'brute', arch: 'aggressive', size: [15, 12, 100], weight: 3, elem: 'dark', art: ['siPhantom', { hue: -30, sat: 1.1, bright: 0.9 }], skills: [{ use: 'swipe', n: 2, reach: 86, dmg: 0.9, cd: [2, 3] }] },
  siRaidMob_genbu: { name: '玄武', tier: 'brute', arch: 'guard', size: [22, 18, 96], weight: 6, speed: 50, elem: 'water', art: ['jailer', { hue: 140, sat: 0.9, bright: 0.8 }], skills: [{ use: 'aoe', shape: 'circle', at: 'self', r: 130, windup: 1.1, dmg: 1.1, cd: [5, 7] }] },
  siRaidMob_disguiser: { name: '伪装者', arch: 'kiter', elem: 'dark', art: ['voidcaster', { hue: 60, sat: 0.9, bright: 0.85 }], skills: [{ use: 'shot', mode: 'straight', n: 1, speed: 420, dmg: 0.8, cd: [3, 4.5] }] },
};
for (const [id, M] of Object.entries(SIROCO_RAID_PEN_MOBS)) regionMonster(SIROCO_RAID_SPEC, id, M, false);
// ===================================================================== 
// P3 · 官方领主机制（raid_mech 脚本，docs/RAID_SIROCO.md §11）：每个领主一份数据，raidScript 运行时统一处理。
// 出场无敌都 ≤ 3 秒（机器人 / raidfast 照样能打）；数值能直接改这里。来源代号同 §9，【分歧】【存疑】见 §6 / §11。
// =====================================================================
const RS_CROUCH = (name, o = {}) => ({ use: 'crouch', name, windup: 2.0, hurt: 0.3, ...o });
const SIROCO_RAID_SCRIPTS = {
  // 守门人：进场吸入灵魂（= 这扇门的顺序），约 36 秒 BGM 换乐器提示顺序；逆时针紫气 + 砸地震倒（蹲伏可躲）；防御姿态（绝望技）：限时打掉，否则全屏爆炸；没有破防 [QQ][91-破][NAMU-LAW]
  siRaidBoss_gatekeeper: { intro: { dur: 3, say: '守门人吸入了灵魂……' }, orderCue: { at: 36 },
    atk: [{ every: [26, 32], first: 15, puzzle: RS_CROUCH('逆时针紫气 · 砸地') }],
    weak: { at: [0.55, 0.2], pool: [{ use: 'dps', name: '防御姿态', need: 0.05, dur: 10, onSolve: { dur: 0, say: '防御姿态被打破了！' }, cast: { name: '防御姿态（绝望技）' } }] },
    onFail: { frac: 1, down: true, say: '全屏爆炸！' }, lines: { intro: '……你们是来找回名字的吗？', cast: '退下！', low: '我的名字……' } },
  // 哈妮尔：虚弱三选一随机——魅惑之沼（清掉所有沼泽）/ 心灵之锁（按顺序踩 5 个法阵）/ 魅惑之舞（蓝条结束前打空橙条）；失败全屏秒杀 [233-黎]
  //   分身：持心者站进分身脚下的紫阵 ~1 秒消除 [233-黎] → 定时机制招 clear + heart（两人以上红心在人之间传递、只有持心者能消阵；一个人时降级成谁都能消）
  siRaidBoss_haniel: { intro: { dur: 2.5, say: '魅惑之哈妮尔现身了' },
    atk: [{ every: [30, 36], first: 20, puzzle: { use: 'clear', name: '分身之阵', n: 2, hold: 1, grow: 0, dur: 12, col: '#c060ff', failHurt: 0.2, heart: true } }],
    weak: { at: [0.75, 0.5, 0.25], pick: 'random', pool: [
      { use: 'clear', name: '魅惑之沼', n: 3, every: 4, max: 6, grow: 5, hold: 1.5, dur: 20, col: '#ff6ad0' },
      { use: 'pads', name: '心灵之锁', n: 5, peek: 6, dur: 16, maxWrong: 3 },
      { use: 'dps', name: '魅惑之舞', need: 0.08, dur: 12 }] },
    onSolve: { dur: 8, mul: 1.5 }, onFail: { frac: 1, down: true }, lines: { intro: '来吧，看着我的眼睛……', cast: '沉醉吧！', solve: '怎么会……', low: '我的心……还给我！' } },
  // 蕾娜：7 招按顺序（loop）+ 每招后回中央黑雾（rest）；希洛克之舞：碰到头顶粉字的真身，否则全屏秒杀 [91-夜]
  siRaidBoss_lena: { intro: { dur: 2.5 }, loop: ['lnRain', 'lnBolt', 'lnGrab', 'lnSnipe', 'lnBarrage', 'lnHead', 'lnFeather'], gap: [4.5, 5.5], rest: { dur: 2.2, mul: 1.3 },
    weak: { at: [0.5, 0.2], pool: [{ use: 'realBody', name: '希洛克之舞', n: 5, dur: 12, every: 2.5, col: '#ff8ad8', maxWrong: 1 }] },
    onSolve: { dur: 6, mul: 1.5 }, lines: { intro: '第六发魔弹，送给你。', cast: '跳一支希洛克之舞吧！', solve: '被看穿了？' } },
  // 崔拉 & 昙娜：开心的玩球啦（黑白两球相撞 → 破防，否则全屏爆炸）；弹球（多段攻击打断 → 短暂破防）[91-界][NAMU-WIT]
  //   each：两人以上每个球只认一个人（官方两名玩家各引一个）；一个人时降级成都由你引导【取舍】
  siRaidBoss_kulaTanna: { intro: { dur: 2.5, say: '崔拉和昙娜手拉着手出现了' },
    weak: { at: [0.65, 0.3], pool: [{ use: 'guide', name: '开心的玩球啦', n: 2, dur: 22, label: '球', goalLabel: '相撞点', each: true }, { use: 'dps', name: '弹球', need: 0.03, dur: 7, onSolve: { dur: 4 } }] },
    onSolve: { dur: 6, mul: 1.5 }, lines: { intro: '一起玩吧！', cast: '开心的玩球啦！', solve: '撞、撞到了……' } },
  // 明皓：召唤玄武束缚（连打挣脱）；必杀：黑红齿轮滚两次（定时机制招：只有蹲下的人躲得过滚过来的齿轮 → 用 lanes 招式见技能表）；没有破防 [YW-昼][NAMU-WIT]【分歧：两组招式描述差异大，取 [YW-昼] 为主】
  siRaidBoss_myungho: { intro: { dur: 2.5, say: '万兽之皇明皓咆哮着' },
    atk: [{ every: [24, 30], first: 12, puzzle: { use: 'burial', name: '玄武束缚', hits: 9, dur: 6, hurt: 0.3 } }, { every: [34, 40], first: 26, puzzle: RS_CROUCH('必杀 · 齿轮滚动') }],
    lines: { intro: '万兽，听我号令！', low: '必杀——！' } },
  // 古斯迪：吞噬属性（喂头顶的相反属性 → 虚弱 10 秒，否则全屏陨石雨）；吞人（打领主救人）[YW-忆][NAMU-PAIN]
  siRaidBoss_gusty: { intro: { dur: 2.5 },
    atk: [{ every: [30, 36], first: 22, puzzle: { use: 'burial', name: '吞噬', boss: true, hits: 8, dur: 6, hurt: 0.4 } }],
    weak: { at: [0.7, 0.4, 0.15], pool: [{ use: 'feed', name: '吞噬属性', dur: 12 }] }, onSolve: { dur: 10, mul: 1.5 }, onFail: { frac: 1, down: true, say: '陨石雨！' },
    lines: { intro: '饿……好饿……', cast: '吃掉……属性……', solve: '呕——！' } },
  // 咕噜米：天上聚集黄泡，被打中会加速聚集，满了大范围 AoE；没有破防 [NAMU-PAIN]
  siRaidBoss_grumi: { intro: { dur: 2 }, atk: [{ every: [36, 40], first: 6, puzzle: { use: 'gauge', name: '黄色泡泡', dur: 24, rate: 4.5, bump: 14, hurt: 0.3, maxBad: 9 } }] },
  // 维塔：苏醒之路（只踩白色地板，读条内走到维塔身边，否则强制苏醒高伤；引导模式没有）→ 慈悲的引导（能量球引到维塔身上 3 次 → 虚弱，否则全屏秒杀）；
  //   大招「我对你已经没有慈悲了」：白花碎裂震倒全员（蹲伏可躲）[YW-门][NAMU-PAIN]【分歧：引导次数 3（困难）/ 4（NAMU），取 3】
  siRaidBoss_vita: { intro: { dur: 2, say: '维塔在另一端沉睡着……' }, btNoBreak: true,   // 维塔虚弱期间子弹时间不能延长虚弱 [NAMU-PAIN]
    atk: [{ every: [30, 36], first: 24, puzzle: RS_CROUCH('我对你已经没有慈悲了') }],
    weak: { at: [1, 0.6, 0.25], pool: [
      { use: 'path', name: '苏醒之路', dur: 18, hurt: 0.12, skipGuide: true, onSolve: { dur: 0, say: '维塔醒了：「是谁想走进我的内心」' }, onFail: { frac: 0.5, down: true, say: '维塔强制苏醒！' }, cast: { name: '维塔强制苏醒' } },
      { use: 'guide', name: '慈悲的引导', n: 3, toBoss: true, goal: 70, dur: 26, label: '光', goalLabel: '维塔' },
      { use: 'guide', name: '慈悲的引导', n: 3, toBoss: true, goal: 70, dur: 26, label: '光', goalLabel: '维塔' }] },
    onSolve: { dur: 8, mul: 1.5 }, lines: { intro: '是谁想走进我的内心？', cast: '光不会再庇护你。', solve: '慈悲……' } },
  // 奈克斯：苏醒之路（浮动地板，不能踏空、也不能跳；从右往左）→ 公义的引导（白圈能量球引到奈克斯身上 3 次）；大招「把你们全部切碎」：地震震倒（蹲伏可躲）[YW-门][YW-Q1]
  siRaidBoss_nex: { intro: { dur: 2, say: '奈克斯在另一端沉睡着……' },
    atk: [{ every: [30, 36], first: 24, puzzle: RS_CROUCH('把你们全部切碎') }],
    weak: { at: [1, 0.6, 0.25], pool: [
      { use: 'path', name: '苏醒之路', dur: 18, hurt: 0.12, noJump: true, rtl: true, skipGuide: true, onSolve: { dur: 0, say: '奈克斯醒了：「是谁想看透我」' }, onFail: { frac: 0.5, down: true, say: '奈克斯强制苏醒！' }, cast: { name: '奈克斯强制苏醒' } },
      { use: 'guide', name: '公义的引导', n: 3, toBoss: true, goal: 70, dur: 26, label: '光', goalLabel: '奈克斯' },
      { use: 'guide', name: '公义的引导', n: 3, toBoss: true, goal: 70, dur: 26, label: '光', goalLabel: '奈克斯' }] },
    onSolve: { dur: 8, mul: 1.5 }, lines: { intro: '是谁想看透我？', cast: '不能再让你猖狂下去了。', solve: '公义……' } },
  // 洛多斯：举斧锤进地面（HELP，本人狂按键挣脱）、慢动作砸地 → 全屏震倒（蹲伏可躲）；没有破防 [YW-城][NAMU-PAIN]
  siRaidBoss_rodos: { intro: { dur: 2, say: '破坏之洛多斯举起了巨斧' },
    atk: [{ every: [22, 28], first: 10, puzzle: { use: 'burial', name: '举斧 · 锤进地面', hits: 10, dur: 5, hurt: 0.35 } }, { every: [30, 36], first: 20, puzzle: RS_CROUCH('慢动作砸地') }],
    lines: { intro: '碾碎！', low: '破坏……一切……' } },
  // 第 3 界 · 噩梦：W 形路径爆炸后中央砸地；没有破防 [NAMU-C32] → 地板路线做成定时机制招（只走安全的路）
  siRaidBoss_nightmare: { intro: { dur: 2.5 }, atk: [{ every: [30, 36], first: 14, puzzle: { use: 'path', name: 'W 形爆炸', cols: 6, rows: 3, dur: 12, hurt: 0.15, maxFalls: 99, failHurt: 0.2 } }] },
  // 第 2 界 · 老妪：破防「逃不掉的恐惧」（把激光反射到老妪身上 → 站进泪水洼）；眼波（看着会眩晕 → 背对）[NAMU-C32]；引导模式 1 分钟读条后自动破防 [DFO]
  siRaidBoss_crone: { intro: { dur: 2.5 },
    atk: [{ every: [22, 28], first: 12, puzzle: { use: 'facing', name: '眼波', mode: 'away', windup: 2.2, hurt: 0.15 } }],
    weak: { at: [0.6, 0.25], pool: [{ use: 'clear', name: '逃不掉的恐惧', n: 4, hold: 0.8, grow: 0, r: 42, dur: 16, col: '#8ad8ff', label: '泪' }] },
    onSolve: { dur: 8, mul: 1.5 }, lines: { intro: '嘻嘻嘻……做个好梦吧。', cast: '逃不掉的！', solve: '我的眼睛……' } },
  // 第 2 界 · 意识之棺的希洛克：进场无敌 3~4 秒；希洛克的气息（轮流吸，条满还吸 = 大爆炸）；唯一的破防来源是老妪被击杀（P1 的跨图效果）[NAMU-C32][3DM-意]
  siRaidBoss_phantom: { intro: { dur: 3, say: '无形之希洛克：进场无敌' },
    atk: [{ every: [34, 40], first: 18, puzzle: { use: 'absorb', name: '希洛克的气息', need: 6, dur: 24, failHurt: 0.15 } }],
    lines: { intro: '渺小的东西……', low: '我的结界……！' } },
  // 第 1 界 · 否定（噩梦 v2）：3 次全屏冲击波后破防 [NAMU-C1]
  siRaidBoss_nightmare2: { intro: { dur: 2.5 },
    weak: { every: 40, pool: [{ use: 'crouch', name: '全屏冲击波', windup: 2.4, hurt: 0.25, cast: { name: '全屏冲击波' } }] }, onSolve: { dur: 6, mul: 1.5 }, onFail: { frac: 0.3, down: true } },
  // 第 1 界 · 压抑（凯恩）：分身按波出现，击杀真身 3 次 → 破防（引导 2 波）[NAMU-C1]
  siRaidBoss_kain: { intro: { dur: 2.5, say: '迷雾中的暗杀者凯恩' },
    weak: { at: [0.6, 0.25], pool: [{ use: 'realBody', name: '残影', n: 4, rounds: 3, dur: 22, every: 2.2, col: '#8a8aa0', maxWrong: 2 }] }, onSolve: { dur: 8, mul: 1.5 },
    lines: { intro: '……', cast: '看得见我吗？', solve: '啧。' } },
  // 第 1 界 · 忘却（卢克西）：无敌期间拿宝玉撞她（共鸣 / 增伤由 P1 的规则核心处理）[PKVS-P2][NAMU-C1]；吸血：被连线的人要有队友站到连线中间挡住（leech，两人以上；一个人时降级成连线拉开距离 tether）
  siRaidBoss_luxi: { intro: { dur: 2.5 },
    atk: [{ every: [26, 32], first: 14, puzzle: { use: 'leech', name: '吸血', dur: 14, alt: { use: 'tether', name: '吸血', dur: 8, min: 220 } } }],
    weak: { at: [0.7, 0.35], pool: [{ use: 'gem', name: '宝玉撞击', n: 2, toBoss: true, dur: 24, label: '宝玉', altarLabel: '卢克西' }] }, onSolve: { dur: 8, mul: 1.5 },
    lines: { intro: '我会让你们忘掉一切。', cast: '来啊，撞过来！' } },
  // 真理的意识之棺 · 基里：绝望技「灵魂抽取」（灵魂换到别人身体里 → 只打同色的魂，中途互换）[NAMU-C1]
  siRaidBoss_formGiri: { intro: { dur: 2.5 },
    weak: { at: [0.7, 0.35], pool: [{ use: 'soulSwap', name: '灵魂抽取', dur: 18, need: 4 }] }, onSolve: { dur: 8, mul: 1.5 }, lines: { cast: '你的灵魂归我了。' } },
  // 真理的意识之棺 · 莱斯特：「月与日之剑」（站到亮出的剑那边）/ 绝望技「超新星」（把碎片搬到五角星的角，引导模式预先点亮 2 个）[NAMU-C1]
  siRaidBoss_formLester: { intro: { dur: 2.5 },
    weak: { at: [0.7, 0.35], pool: [{ use: 'swords', name: '月与日之剑', rounds: 3 }, { use: 'gem', name: '超新星', n: 3, dur: 26, label: '碎片', altarLabel: '五角星' }] }, onSolve: { dur: 8, mul: 1.5 }, lines: { cast: '日与月，选一个吧。' } },
  // 真理的意识之棺 · 拉维茜：紫水晶（打碎 8 颗，引导 4 颗）、朝向判定（粉色面向 / 紫色背对，之后蹲伏）、黑雾冲击（埋人）[PKVS-真][NAMU-C1]
  siRaidBoss_formLavicy: { intro: { dur: 2.5 },
    atk: [{ every: [26, 32], first: 14, puzzle: { use: 'facing', name: '朝向判定', mode: 'random', windup: 2.4, hurt: 0.2 } }, { every: [34, 40], first: 28, puzzle: { use: 'burial', name: '黑雾冲击', hits: 9, dur: 6 } }],
    weak: { at: [0.7, 0.35], pool: [{ use: 'crystals', name: '紫水晶', n: 8, hits: 2, dur: 18, col: '#c080ff' }] }, onSolve: { dur: 8, mul: 1.5 }, lines: { cast: '把水晶还给我！' } },
  // 阴影之棺 / 引导的真理之棺：无形之希洛克本体；合并后 30 秒虚弱由 P1 规则给（共享血量 + enterFx）；这里只有进场无敌和全屏震倒 [QQ][NAMU-C1]
  siRaidBoss_siroco: { intro: { dur: 3, say: '无形之希洛克' }, atk: [{ every: [30, 36], first: 16, puzzle: RS_CROUCH('无之冲击') }],
    lines: { intro: '你们……终于来了。', low: '无形……不会消失……' } },
};
for (const [id, spec] of Object.entries(SIROCO_RAID_SCRIPTS)) { const D = MON[id]; if (D) (D.msMechs ??= []).push({ use: 'raidScript', ...spec }); }
Object.assign(MON_ART, {
  siRaidBoss_gatekeeper: ['gatekeeper'], siRaidBoss_haniel: ['sirocoRaidMimic'],
  siRaidBoss_lena: ['sirocoRaidFrost'], siRaidBoss_gusty: ['sirocoRaidGorge'], siRaidBoss_grumi: ['sirocoRaidCinder'],
  siRaidBoss_vita: ['sirocoRaidDawn'], siRaidBoss_nex: ['sirocoRaidEclipse'], siRaidBoss_nightmare: ['sirocoRaidNightmare'],
  siRaidBoss_phantom: ['sirocoRaidPhantom'], siRaidBoss_crone: ['sirocoRaidOracle'], siRaidBoss_siroco: ['sirocoRaidFinal'],
  siRaidBoss_kulaTanna: ['sirocoRaidMimic'], siRaidBoss_myungho: ['jailer'], siRaidBoss_rodos: ['gatekeeper'], siRaidBoss_nightmare2: ['sirocoRaidNightmare'],
  siRaidBoss_kain: ['assassin'], siRaidBoss_luxi: ['sirocoRaidOracle'], siRaidBoss_formGiri: ['siroco'], siRaidBoss_formLester: ['siroco'], siRaidBoss_formLavicy: ['siroco'],
});
// 美术智能体产出的独立精灵（art/tools/raid_art_spec.py → art/final/spr/raidSi*，进度见 docs/RAID_ART_MANIFEST.json）：已出图的在这里注册，替换原来的换色复用；
// 没出图的保留原来的换色（先写数据、后出图也能跑）。精灵的 sigA / sigB 帧缺了会自动退回 atk / cast 帧。
const SIROCO_RAID_OWN_ART = {
  // 领主
  siRaidBoss_haniel: 'raidSiHanir',
  siRaidBoss_vita: 'raidSiVita',
  siRaidBoss_nex: 'raidSiNexJustice',
  siRaidBoss_rodos: 'raidSiRodos',
  siRaidBoss_gusty: 'raidSiGusdi',
  siRaidBoss_grumi: 'raidSiGulumi',
  siRaidBoss_lena: 'raidSiRena',
  siRaidBoss_myungho: 'raidSiMinhao',
  siRaidBoss_crone: 'raidSiCrone',
  // 精英怪
  siRaidMob_gate: 'raidSiGate',
  siRaidMob_kula: 'raidSiKula',
  siRaidMob_tanna: 'raidSiTanna',
  siRaidMob_maid: 'raidSiCrone',
  siRaidMob_genbu: 'raidSiGenbu',
  siRaidMob_disguiser: 'raidSiDisguiser',
  // 小怪
  siRaidMob_grimFollower: 'raidSiGrimFollower',
  siRaidMob_grimWarrior: 'raidSiGrimWarrior',
  siRaidMob_grimElder: 'raidSiGrimElder',
  siRaidMob_sirocoShard: 'raidSiShard',
};
for (const [k, a] of Object.entries(SIROCO_RAID_OWN_ART)) {
  MON_ART[k] = [a];
  if (MON[k]) MON[k].art = [a];
}
const SIROCO_RAID_COMMON = { raid: true, hidden: true, layout: 'raid', branches: 0, cols: 5, rows: 1, rooms: 5, bossAdds: 0, lvl: [62, 63], clearExp: 0, bgm: 'dungeon', bossBgm: 'boss' };
const SIROCO_RAID_MOBS = {
  cult: [['siRaidMob_grimFollower', 3], ['siRaidMob_grimWarrior', 2], ['siRaidMob_grimElder', 1]],
  gate: [['siRaidMob_grimFollower', 3], ['siRaidMob_grimWarrior', 2]],   // 「门」召唤的就是这两种 [NAMU-LAW]
  coffin: [['siRaidMob_grimFollower', 2], ['siRaidMob_grimWarrior', 2], ['siRaidMob_grimElder', 1.5], ['siRaidMob_sirocoShard', 1]],
  shard: [['siRaidMob_sirocoShard', 3], ['siRaidMob_grimElder', 1]],
};
// 官方固定房间结构（docs/RAID_SIROCO.md §地图）：line(n) = 一条直线 n 个房间，第一个是准备房（不刷怪），最后一个是领主房
const siLine = (n, o = {}) => ({ cols: n, rows: 1, rooms: Array.from({ length: n }, (_, i) => ({ at: [o.rtl ? n - 1 - i : i, 0], ...(i === 0 ? { prep: true } : {}), ...(i === n - 1 ? { type: 'boss' } : {}), ...((o.rooms || {})[i] || {}) })), start: 0, boss: n - 1 });
const SIROCO_RAID_LAYOUT = {
  law: siLine(5, { rooms: { 2: { type: 'elite', elite: 'siRaidMob_gate', eliteSpec: 'siEliteGate', name: '门' } } }),   // 准备 / 小怪 / 门 / 小怪 / 守门人 [91-破]
  dawn: siLine(5, { rooms: { 2: { type: 'elite', elite: 'siRaidMob_maid', eliteSpec: 'siEliteMaid', name: '魅惑的侍女' } } }),   // 准备 + 3 小怪 + 哈妮尔 [233-黎]
  // 噩梦之夜：5×2 共 10 房，随机出生在四角（1 / 5 / 6 / 10，空房），领主随机在 2 / 3 / 4 / 7 / 8 / 9 之一 [91-夜]
  night: { cols: 5, rows: 2, links: 'grid', hideBoss: true, rooms: Array.from({ length: 10 }, (_, i) => ({ at: [i % 5, Math.floor(i / 5)], ...([0, 4, 5, 9].includes(i) ? { prep: true } : {}) })), start: [0, 4, 5, 9], boss: [1, 2, 3, 6, 7, 8] },
  memory: siLine(4, { rooms: { 2: { type: 'elite', elite: 'siRaidMob_devour', eliteSpec: 'siEliteDevour', name: '吞噬者' } } }), mirror: siLine(4, { rooms: { 2: { type: 'elite', elite: 'siRaidMob_devour', eliteSpec: 'siEliteDevour', name: '吞噬者' } } }),   // 准备 / 小怪 / 小怪 / 领主 [YW-忆][YW-镜]
  gateL: siLine(3, { rooms: { 1: { type: 'elite', elite: 'siRaidMob_watcher', eliteSpec: 'siEliteWatcher', name: '凝视者' } } }), gateR: siLine(3, { rtl: true, rooms: { 1: { type: 'elite', elite: 'siRaidMob_watcher', eliteSpec: 'siEliteWatcher', name: '凝视者' } } }),   // 准备 / 小怪 / 领主；奈克斯那张左右镜像、从右往左走 [YW-门]
  // 无欲之棺：约 8 房、领主每次进图随机（不在准备房）[QQ][SR-P2]【存疑：具体形状】
  sub: { cols: 4, rows: 2, links: 'grid', hideBoss: true, rooms: Array.from({ length: 8 }, (_, i) => ({ at: [i % 4, Math.floor(i / 4)], ...(i === 0 ? { prep: true } : {}) })), start: 0, boss: [1, 2, 3, 4, 5, 6, 7] },
  twisted: siLine(4), con: siLine(3),   // 【存疑：房间数】
  coffin: siLine(3, { rooms: { 1: { mobs: SIROCO_RAID_MOBS.shard } } }),
  // 幻影之界：准备 / 小怪 / 崔拉（精英）/ 小怪 / 昙娜（精英）/ 小怪 / 崔拉 & 昙娜 [91-界]
  phantom: siLine(7, { rooms: { 2: { type: 'elite', elite: 'siRaidMob_kula', eliteSpec: 'siEliteKula' }, 4: { type: 'elite', elite: 'siRaidMob_tanna', eliteSpec: 'siEliteTanna' } } }),
  day: siLine(5), castle: siLine(2),   // 【存疑：房间数】
  deny: siLine(3), forget: siLine(2),
  // 压抑：4×4 迷雾，领主随机在外圈“┛”的 7 个房间之一 [NAMU-C1]【存疑：具体形状】
  suppress: { cols: 4, rows: 4, links: 'grid', hideBoss: true, rooms: Array.from({ length: 16 }, (_, i) => ({ at: [i % 4, Math.floor(i / 4)], ...(i === 0 ? { prep: true } : {}) })), start: 0, boss: [3, 7, 11, 15, 14, 13, 12] },
  truth: siLine(3, { rooms: { 1: { mobs: SIROCO_RAID_MOBS.shard } } }),
  shadow: { cols: 1, rows: 1, rooms: [{ at: [0, 0], type: 'boss' }], start: 0, boss: 0 },   // 阴影之棺：只有领主房
};
const defineSirocoRaid = (id, name, theme, mobs, elite, boss, extra = {}) => defineDungeon(id, { ...SIROCO_RAID_COMMON, ...extra, id, name, theme, mobs: SIROCO_RAID_MOBS[mobs] || mobs, elite, boss: { kind: boss, lvl: extra.bossLvl || 64 }, desc: `【希洛克攻坚】${name}。团本节点专用地图（官方固定房间结构），不消耗疲劳。` });
defineSirocoRaid('raid_si_law', '破坏之门', 'siroRaidGate', 'gate', 'siRaidMob_gate', 'siRaidBoss_gatekeeper', { fixed: SIROCO_RAID_LAYOUT.law, bossLvl: 62 });
defineSirocoRaid('raid_si_dawn', '梦幻之黎明', 'siroRaidMirror', 'cult', 'siRaidMob_grimElder', 'siRaidBoss_haniel', { fixed: SIROCO_RAID_LAYOUT.dawn, bossLvl: 62 });
defineSirocoRaid('raid_si_night', '噩梦之夜', 'siroRaidCoffin', 'cult', 'siRaidMob_grimElder', 'siRaidBoss_lena', { fixed: SIROCO_RAID_LAYOUT.night, bossLvl: 62 });
defineSirocoRaid('raid_si_memory', '记忆的碎片', 'siroRaidMirror', 'cult', 'siRaidMob_grimElder', 'siRaidBoss_gusty', { fixed: SIROCO_RAID_LAYOUT.memory, bossLvl: 63 });
defineSirocoRaid('raid_si_mirror', '痛苦之镜', 'siroRaidMirror', 'cult', 'siRaidMob_grimElder', 'siRaidBoss_grumi', { fixed: SIROCO_RAID_LAYOUT.mirror, bossLvl: 63 });
defineSirocoRaid('raid_si_gate_l', '无形之门 1', 'siroRaidGate', 'cult', 'siRaidMob_grimElder', 'siRaidBoss_vita', { fixed: SIROCO_RAID_LAYOUT.gateL, bossLvl: 63 });
defineSirocoRaid('raid_si_gate_r', '无形之门 2', 'siroRaidGate', 'cult', 'siRaidMob_grimElder', 'siRaidBoss_nex', { fixed: SIROCO_RAID_LAYOUT.gateR, bossLvl: 63 });
defineSirocoRaid('raid_si_gate_duo', '无形之门', 'siroRaidGate', 'cult', 'siRaidMob_grimElder', 'siRaidBoss_vita', { fixed: SIROCO_RAID_LAYOUT.gateL, bossLvl: 63 });
defineSirocoRaid('raid_si_sub', '无欲之棺', 'siroRaidCoffin', 'coffin', 'siRaidMob_grimElder', 'siRaidBoss_nightmare', { fixed: SIROCO_RAID_LAYOUT.sub, bossLvl: 63 });
defineSirocoRaid('raid_si_con', '意识之棺', 'siroRaidCoffin', 'coffin', 'siRaidMob_grimElder', 'siRaidBoss_phantom', { fixed: SIROCO_RAID_LAYOUT.con, bossLvl: 63 });
defineSirocoRaid('raid_si_mutant', '扭曲的无欲之棺', 'siroRaidMirror', 'coffin', 'siRaidMob_grimElder', 'siRaidBoss_crone', { fixed: SIROCO_RAID_LAYOUT.twisted, bossLvl: 63 });
defineSirocoRaid('raid_si_coffin', '真理的意识之棺', 'siroRaidCoffin', 'coffin', 'siRaidMob_grimElder', 'siRaidBoss_siroco', { fixed: SIROCO_RAID_LAYOUT.coffin, lvl: [63, 64], bossLvl: 64, bgm: 'abyss' });
defineSirocoRaid('raid_si_phantom', '幻影之界', 'siroRaidMirror', 'cult', 'siRaidMob_kula', 'siRaidBoss_kulaTanna', { fixed: SIROCO_RAID_LAYOUT.phantom, bossLvl: 62 });
defineSirocoRaid('raid_si_day', '归还之昼', 'siroRaidGate', 'cult', 'siRaidMob_grimElder', 'siRaidBoss_myungho', { fixed: SIROCO_RAID_LAYOUT.day, bossLvl: 62 });
defineSirocoRaid('raid_si_castle', '幻影之城', 'siroRaidGate', 'cult', 'siRaidMob_grimElder', 'siRaidBoss_rodos', { fixed: SIROCO_RAID_LAYOUT.castle, bossLvl: 63 });
defineSirocoRaid('raid_si_deny', '无欲之棺：否定', 'siroRaidCoffin', 'coffin', 'siRaidMob_grimElder', 'siRaidBoss_nightmare2', { fixed: SIROCO_RAID_LAYOUT.deny, bossLvl: 63 });
defineSirocoRaid('raid_si_suppress', '无欲之棺：压抑', 'siroRaidCoffin', 'coffin', 'siRaidMob_grimElder', 'siRaidBoss_kain', { fixed: SIROCO_RAID_LAYOUT.suppress, bossLvl: 63 });
defineSirocoRaid('raid_si_forget', '无欲之棺：忘却', 'siroRaidMirror', 'coffin', 'siRaidMob_grimElder', 'siRaidBoss_luxi', { fixed: SIROCO_RAID_LAYOUT.forget, bossLvl: 63 });
defineSirocoRaid('raid_si_truth_g', '真理的意识之棺 · 基里', 'siroRaidCoffin', 'coffin', 'siRaidMob_grimElder', 'siRaidBoss_formGiri', { fixed: SIROCO_RAID_LAYOUT.truth, lvl: [63, 64], bossLvl: 64 });
defineSirocoRaid('raid_si_truth_l', '真理的意识之棺 · 莱斯特', 'siroRaidCoffin', 'coffin', 'siRaidMob_grimElder', 'siRaidBoss_formLester', { fixed: SIROCO_RAID_LAYOUT.truth, lvl: [63, 64], bossLvl: 64 });
defineSirocoRaid('raid_si_truth_v', '真理的意识之棺 · 拉维茜', 'siroRaidCoffin', 'coffin', 'siRaidMob_grimElder', 'siRaidBoss_formLavicy', { fixed: SIROCO_RAID_LAYOUT.truth, lvl: [63, 64], bossLvl: 64 });
defineSirocoRaid('raid_si_shadow', '阴影之棺', 'siroRaidCoffin', 'coffin', 'siRaidMob_grimElder', 'siRaidBoss_siroco', { fixed: SIROCO_RAID_LAYOUT.shadow, lvl: [64, 64], bossLvl: 64, bgm: 'abyss' });
RAID_DEFS.siroco.rewards = { cur: 'raid_petal', p1: [{ cur: [3, 4] }, { key: 'raid_immaterial', n: [1, 2] }], p2: [{ cur: [12, 16] }, { table: [[82, { key: 'raid_immaterial', n: [2, 4] }], [18, { pick: SIROCO_RAID_GEAR, n: 1, gear: true }]] }] };
