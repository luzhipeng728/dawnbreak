/* =====================================================================
   命运抉择的表：选图、领主、体魄、遗物、命格、路口、刻度、每周奖励（规则在 game/fate.js，界面在 ui/fate.js，设计见 docs/FATE.md）
   ===================================================================== */
const FATE = { floors: 20, lv: 50, minLv: 20, skMax: 8, upMax: 4, bossAt: [5, 10, 15, 20], hp: [70000, 1.14], boss: [15, 0.5], atk: [5200, 1.055], seg: n => Math.min(3, Math.floor((n - 1) / 5)) };
const FATE_RAR = [['普通', '#cfd6e0'], ['稀有', '#6ab8ff'], ['史诗', '#d27bff'], ['传说', '#ffb52e']];
// 每一段（1~5 / 6~10 / 11~15 / 16~20 层）从哪些图里抽：用它的场景、怪和地图玩法
const FATE_MAPS = [
  ['lorien_deep', 'dark_woods_deep', 'thunder_ruins', 'venom_ruins', 'frozen_woods', 'graca', 'blazing_graca', 'dragon_tower', 'puppet_hall', 'golem_tower'],
  ['dark_corridor', 'temple_outskirts', 'treant_jungle', 'purgatory', 'polar_day', 'second_spine', 'shallow_haunt', 'spider_cave', 'lava_cave', 'king_ruins'],
  ['frozen_heart', 'ridge', 'white_ruins', 'bwanga_dojo', 'skasa_nest', 'fallen_bandits', 'hamelin', 'gent_outskirts', 'gent_east', 'gent_south'],
  ['sea_pirates', 'west_line', 'heis', 'arden', 'grand_fire', 'plague_source', 'holy_war', 'secret_zone', 'law_gate', 'pain_gate', 'an_volcano'],
];
// 领主层：整张图的领主。只选单独一个、不靠场地道具的
const FATE_BOSS = [
  ['graca', 'blazing_graca', 'dragon_tower', 'puppet_hall', 'golem_tower', 'frozen_woods'],
  ['dark_corridor', 'polar_day', 'second_spine', 'shallow_haunt', 'spider_cave', 'lava_cave'],
  ['frozen_heart', 'ridge', 'white_ruins', 'bwanga_dojo', 'skasa_nest', 'gent_east'],
  ['heis', 'arden', 'plague_source', 'holy_war', 'old_wail', 'secret_zone'],
];
// 每个大职业的统一面板（和 50 级穿普通史诗差不多）；物攻、魔攻一样高，学别的转职的招不吃亏
const FATE_BASE = {
  sword: { hp: 26000, def: 5800, mdef: 5400 }, gun: { hp: 24000, def: 5400, mdef: 5500 }, mage: { hp: 23000, def: 5200, mdef: 6000 },
  fighter: { hp: 26500, def: 5900, mdef: 5500 }, priest: { hp: 27500, def: 6600, mdef: 5900 },
};
const FATE_ATK = 18000;
// 拿不进来的技能：单独拿出来放不了、或者没有原来的被动 / 变身就几乎没伤害（test/fate.mjs 逐个真放一次核对）；被动里会动真装备的（剑魂换武器）也不白送
const FATE_BAN = new Set(`wm_swap wm_swap2 guard mg_phase mg_dispel f_clone f_flash f_crouch silver f_airwalk f_chain backslash flow flow_leap flow_rise wm_reverse wm_awaken2 bz_scratch bz_enrage bz_twister bloodblade quake bz_awaken as_orb as_evil as_musou as_fudo as_awaken as_vajra sb_plemon sb_flash sb_karoblade sb_swamp fn_cannon fn_blast fn_guard fs_dual fb_strong fg_breakdown fg_snapshot fg_airsteiner fg_slamkick fg_blacktornado mg_flame mg_thunder bm_chaser bm_cluster sm_dismiss sm_sacrifice sm_teleport sm_thousand sm_hilun sm_ring sm_roar sm_blackmoon sm_lamoseclipse sm_supreme wt_shululu en_mend en_scratch en_rocket en_guard en_bearfall en_firstaid en_bigbear en_awaken en_possession en_wakaka en_roarbear pc_wall pc_astrape pi_duck pi_sway pi_gorgeous pi_counter pi_chop pi_mgjab pi_gatling pa_claw pa_execute pa_rapture g_guard g_revenge g_backshot g_moving gl_cannon gs_cross gs_buster gs_napalm gs_openfire gs_standby gm_detonate gm_g1 gm_g2 gm_hold gm_g3 gm_magnet gm_factory gm_g0 gm_falcon gm_stardust pm_strike`.split(/\s+/));
// 各招在这里的伤害倍数：拿每一招真打五个靶子量过（test/fate.mjs --table），按冷却该有的伤害画一条线，低得太多的往上提、高得离谱的往下压，免得抽到基础小技能等于白抽
const FATE_PW = Object.fromEntries(`as_fire:1.3 as_ice:2.5 as_ice2:2.5 as_indra:1.5 awaken:1.1 bm_light:0.54 bm_round:1.6 bm_super:1.1 bz_snatch:1.5 el_crystal:0.66 el_curtain:0.97 el_quake:0.99 el_symphony:0.63
  en_awaken2:0.84 en_awaken3:2.5 en_hotfeet:0.6 en_hut:2.5 en_lovecage:0.92 en_lovesting:2.5 en_madcall:0.35 f_hammer:1.4 f_highkick:1.3 f_knee:2.5 f_lowkick:1.4 f_nenshot:1.8
  f_sand:1.1 fb_brick:2.5 fb_cavein:1.1 fb_lariat:1.2 fb_mount:2.5 fb_needle:1.1 fb_net:1.5 fb_poison:1.3 fb_tackle:1.3 fg_awaken:1.1 fg_awaken2:1.7 fg_awaken3:2.5 fg_cannonspike:2.5
  fg_fling:2.4 fg_fury:2 fg_necksnap:2.5 fg_rolling:2.5 flow_stab:2.2 fn_blade:2.5 fn_field:1.4 fn_legstrike:1.5 fn_pillar:1.7 fn_spear:2.5 fs_awaken:2.5 fs_awaken2:1.2
  fs_awaken3:1.2 fs_bone:2.5 fs_close:1.8 fs_dance:1.2 fs_elbow:1.7 fs_flamekick:1.5 fs_rush:2.2 g_awaken:1.1 g_awaken2:1.1 g_bbq:1.8 g_bloodspike:1.4 g_deathchain:2.5 g_dust:2.5
  g_flash:2 g_gatling:2.3 g_hawk:1.5 g_head:0.85 g_knee:1.5 g_launch:2.5 g_multi:1.9 g_rapid:2.4 g_ruin:0.92 g_slide:2.2 g_spin:2.2 g_stomp:1.1 g_suppress:2.2 gb_chain:1.1
  gb_riko:1.9 gl_awaken2:1.5 gl_awaken3:1.5 gl_fm31:1.1 gl_fm92:2.3 gl_fm92sw:1.1 gl_laser:0.96 gl_uht03:0.93 gl_x1:0.98 gm_bolt:1.5 gm_frisbee:2.5 gm_gale:2.5 gm_hs12:1.2
  gm_hyper:1.9 gm_viper:0.88 gs_dday:1.2 gs_emp:1.2 gs_g18:1.3 gs_lockon:2.2 mg_awaken:1.2 mg_cat:0.36 mg_hodor:2.5 mg_icewall:2.1 mg_orb:0.69 mg_sky:1.5 moon:2.2 outrage:1.1
  p_lucky:1.1 pa_awaken:2.5 pa_disaster:0.83 pa_fist:0.92 pa_mine:1.7 pa_smite:0.96 pa_stream:0.93 pc_awaken:2.3 pc_cross:1.3 pc_flash:1.1 pc_punish:1.2 pe_byakko:2.4 pe_star:1.8
  pi_awaken:1.6 pi_awaken2:1.3 pi_cork:1.2 pi_dbody:1.3 pi_dstraight:1.3 pi_dupper:1.3 pi_furious:0.93 pm_annihilate:1.3 pm_assault:2.5 pm_awk1:2.5 pm_awk2:1.3 pm_awk3:1.4
  pm_breakout:2.1 pm_evade:2.5 pm_field:1.9 pm_lockshot:2.4 pm_mark:2.5 pm_overlimit:2.5 rikiken:2.3 sb_blade:0.81 sb_rasha:1.1 sb_tomb:2.5 sm_awaken:1.2 sm_awaken2:1.3 sm_bind:2.5
  sm_flamehulk:0.77 sm_glarelin:1.7 sm_lesser:0.35 sm_mark:0.9 sm_merkle:2.5 sm_sandor:2.4 soulhand:1.2 triple:2.1 wm_dragonrush:1.1 wm_hakuu:0.94 wm_kuubatto:1.2 wt_awaken2:0.94
  wt_missile:1.4 wt_tesla:1.8`.split(/\s+/).map(s => { const [k, v] = s.split(':'); return [k, +v]; }));
// 牌上写的冷却：这个模式统一 ×0.6，再算冷却属性和透支（不算轻刃自己的 −20%）。重锤 / 轻刃按它分
const fateCdNow = S => (S.cd || 0) * ((game.player && game.player.cdMul) || 0.6);
/* ---- 体魄：四档数值，同一种可以反复拿，一直累加；mul = 相乘的 ---- */
const FATE_STATS = {
  atk: { n: '攻击力', c: '攻', v: [0.08, 0.12, 0.18, 0.26], t: v => `攻击力 +${v}%` },
  skill: { n: '技能伤害', c: '技', v: [0.1, 0.15, 0.22, 0.32], t: v => `技能伤害 +${v}%` },
  basic: { n: '普攻伤害', c: '斩', v: [0.25, 0.4, 0.6, 0.9], t: v => `普通攻击伤害 +${v}%` },
  crit: { n: '暴击率', c: '暴', v: [0.05, 0.08, 0.12, 0.18], t: v => `暴击率 +${v}%` },
  critDmg: { n: '暴击伤害', c: '裂', v: [0.14, 0.22, 0.32, 0.48], t: v => `暴击伤害 +${v}%` },
  boss: { n: '猎首', c: '猎', v: [0.12, 0.18, 0.26, 0.38], t: v => `打领主和精英伤害 +${v}%` },
  spd: { n: '出手速度', c: '疾', v: [0.05, 0.08, 0.12, 0.17], t: v => `攻击和施放速度 +${v}%` },
  cd: { n: '冷却', c: '转', v: [0.07, 0.1, 0.14, 0.2], mul: true, t: v => `所有技能冷却 −${v}%` },
  hp: { n: '生命', c: '命', v: [0.12, 0.18, 0.26, 0.38], t: v => `生命上限 +${v}%，当场补上这一截` },
  def: { n: '坚韧', c: '盾', v: [0.06, 0.09, 0.13, 0.18], mul: true, t: v => `受到的伤害 −${v}%` },
  heal: { n: '调息', c: '息', v: [0.05, 0.08, 0.12, 0.17], t: v => `每打完一层多回 ${v}% 生命（泉水和商人那层不算）` },
  run: { n: '步法', c: '步', v: [0.06, 0.09, 0.12, 0.16], t: v => `移动速度 +${v}%` },
};
/* ---- 遗物：真装备的特效（图标、名字用那件装备的），数值按这个玩法另定；写法同装备的 proc（game/gear_fx.js） ---- */
const FATE_RELICS = {
  ep_brace_thunder: [1, '打中敌人时 14% 几率引下落雷，造成 150% 光属性伤害（0.8 秒一次）', { chance: 0.14, cd: 0.8, act: 'strike', mul: 1.5, elem: 'light', vis: 'bolt', name: '落雷' }],
  ep_top_gurad: [2, '打中敌人时 10% 几率喷出领主之火，周围受到 200% 火属性伤害（1.2 秒一次）', { chance: 0.1, cd: 1.2, act: 'strike', mul: 2, aoe: 150, elem: 'fire', vis: 'fire', name: '领主之火' }],
  ep_pl_frost: [2, '打中敌人时 8% 几率放出绝对零度：周围受到 160% 冰属性伤害；6% 几率把敌人冻住 1.2 秒（3 秒一次，领主只冻三成时间）', [{ chance: 0.08, cd: 1.2, act: 'strike', mul: 1.6, aoe: 150, elem: 'ice', vis: 'ice', name: '绝对零度' }, { chance: 0.06, cd: 3, act: 'status', status: 'freeze', dur: 1.2 }]],
  ep_rv_belit: [1, '暴击时 15% 几率留下沙影，周围受到 200% 暗属性伤害（1 秒一次）', { on: 'crit', chance: 0.15, cd: 1, act: 'strike', mul: 2, aoe: 130, elem: 'dark', vis: 'dark', col: '#e8b860', name: '沙影印痕' }],
  ep_shortsword: [1, '暴击时 25% 几率挥出看不见的一剑，造成 180% 伤害（0.7 秒一次）', { on: 'crit', chance: 0.25, cd: 0.7, act: 'strike', mul: 1.8, vis: 'slash', col: '#bfe8ff', name: '无影斩' }],
  ep_cb_heart: [3, '每次打中都追加伤害，敌人血越少加得越多（4% 到 30%）', { act: 'extra', frac: 0.04, exec: 0.26 }],
  ep_ap_heckler: [2, '打中敌人时 12% 几率点燃 4 秒；打着火的敌人追加 16% 伤害', [{ chance: 0.12, act: 'status', status: 'burn', dur: 4, dps: 0.15, name: '灼伤' }, { vs: 'burn', act: 'extra', frac: 0.16 }]],
  ep_rv_plague: [2, '打中敌人时 12% 几率让它中毒 5 秒；打中毒的敌人 14% 几率引爆瘟疫，周围受到 190% 伤害（1.2 秒一次）', [{ chance: 0.12, act: 'status', status: 'poison', dur: 5, dps: 0.12, name: '疫弹' }, { vs: 'poison', chance: 0.14, cd: 1.2, act: 'strike', mul: 1.9, aoe: 130, elem: 'dark', vis: 'dark', col: '#c8c070', name: '瘟疫爆发' }]],
  ep_ls_elegy: [1, '暴击时 20% 几率让敌人大出血 5 秒', { on: 'crit', chance: 0.2, act: 'status', status: 'bleed', dur: 5, dps: 0.22, name: '挽歌' }],
  ep_cb_whitetiger: [2, '打中敌人时 8% 几率震晕它 1 秒（2 秒一次，领主只晕三成时间）；打晕着的敌人追加 25% 伤害', [{ chance: 0.08, cd: 2, act: 'status', status: 'stun', dur: 1, name: '震天' }, { vs: 'stun', act: 'extra', frac: 0.25 }]],
  ep_sup_bwanga: [1, '每打倒一个敌人，攻击力 +6%，最多叠 5 层，持续 12 秒', { on: 'kill', act: 'buff', buff: { atk: 0.06 }, dur: 12, stack: 5, key: 'fbwanga', name: '族长的战吼', col: '#ffb24a' }],
  ep_neck_hunter: [2, '打倒敌人时 25% 几率吞噬灵魂：15 秒内攻击力 +30%', { on: 'kill', chance: 0.25, act: 'buff', buff: { atk: 0.3 }, dur: 15, key: 'fhunter', name: '灵魂猎者', col: '#c080ff' }],
  ep_gs_lionheart: [1, '挨打时 35% 几率反击，周围受到 260% 伤害（1.5 秒一次）', { on: 'hurt', chance: 0.35, cd: 1.5, act: 'strike', mul: 2.6, aoe: 150, vis: 'nova', name: '守护反击' }],
  nm_ga_podir: [1, '挨打时 22% 几率举起烈焰盾，6 秒内挡住最多 15% 生命上限的伤害（10 秒一次）', { on: 'hurt', chance: 0.22, cd: 10, act: 'shield', amt: 0.15, dur: 6, name: '烈焰盾' }],
  nm_top_headless: [2, '血量低于 30% 时幽魂护体，10 秒内挡住 35% 生命上限的伤害（40 秒一次，会被烈焰盾顶掉）', { on: 'lowhp', cd: 40, act: 'shield', amt: 0.35, dur: 10, name: '幽魂' }],
  ep_pl_sprout: [1, '打中敌人时 8% 几率回 2% 生命（3 秒一次）', { chance: 0.08, cd: 3, act: 'heal', hp: 0.02, name: '森之息' }],
  ep_ss_hourglass: [2, '放技能时 40% 几率引发波动爆发，周围受到 190% 伤害（1 秒一次）', { on: 'skill', chance: 0.4, cd: 1, act: 'strike', mul: 1.9, aoe: 170, vis: 'nova', col: '#7fe0ff', name: '波动爆发' }],
  ep_pl_breaker: [2, '打中敌人时 5% 几率破极：8 秒内攻击力 +35%（12 秒一次）', { chance: 0.05, cd: 12, act: 'buff', buff: { atk: 0.35 }, dur: 8, key: 'fbreaker', name: '破极', col: '#ff9a4a' }],
  ep_rv_cobra: [3, '放技能时 18% 几率，这一招马上又能放', { on: 'skill', chance: 0.18, act: 'reset', name: '无冷却' }],
  ep_kt_ninedragon: [3, '暴击时 12% 几率九龙齐啸，周围受到 280% 伤害（1 秒一次）', { on: 'crit', chance: 0.12, cd: 1, act: 'strike', mul: 2.8, aoe: 160, vis: 'swords', col: '#6fe0a8', name: '九龙啸' }],
};
/* ---- 命格：改玩法的，决定这一局往哪个方向走。r 稀有度；need(R) = 手上有什么才会出现；deal = 有代价；mods = 所有技能都带上的进化效果 ---- */
const FATE_RULES = {
  chain: { r: 1, n: '千连', c: '连', t: '连击每 10 段，伤害 +4%，最多 +60%' },
  wound: { r: 2, n: '破绽', c: '破', t: '敌人身上每有一种异常状态，受到你的伤害 +15%，最多算 3 种', need: R => fateHasStatus(R) },
  brink: { r: 2, n: '背水', c: '血', t: '血越少打得越狠，最多 +60% 伤害' },
  prime: { r: 1, n: '盛气', c: '盛', t: '血量在 80% 以上时，伤害 +30%' },
  reap: { r: 2, n: '断头', c: '断', t: '小怪血量低于 20% 时受到的伤害 ×60；领主和精英低于 30% 时多受 40% 伤害' },
  after: { r: 1, n: '余势', c: '势', t: '放技能以后 3 秒内，普通攻击伤害 +150%' },
  rush: { r: 2, n: '连环', c: '环', t: '每放一个技能，别的技能冷却 −0.8 秒', need: R => fateSkN(R) >= 3 },
  feast: { r: 1, n: '急转', c: '急', t: '每打倒一个敌人，所有技能冷却 −6%' },
  heavy: { r: 2, n: '重锤', c: '重', t: '冷却 9 秒以上的技能，伤害 +45%', need: R => fateSkIds(R).some(id => fateCdNow(SKILLS[id]) >= 9) },
  light: { r: 2, n: '轻刃', c: '轻', t: '冷却 5 秒以内的技能，伤害 +30%，冷却再 −20%', need: R => fateSkIds(R).filter(id => fateCdNow(SKILLS[id]) <= 5).length >= 2 },
  air: { r: 1, n: '逐空', c: '空', t: '打浮在空中的敌人，伤害 +35%' },
  ground: { r: 1, n: '扫地', c: '扫', t: '打倒在地上的敌人，伤害 +60%' },
  cross: { r: 2, n: '百家', c: '百', t: '每学会一个别的转职的技能，技能伤害 +8%', need: R => fateSkIds(R).filter(id => fateForeign(id)).length >= 2 },
  focus: { r: 2, n: '专精', c: '专', t: '带的技能不超过 4 个时，技能伤害 +45%' },
  echo: { r: 3, n: '回响', c: '响', t: '所有技能打完片刻后再爆一次，伤害是刚才总和的 30%', mods: ['echo'] },
  pull: { r: 2, n: '归流', c: '归', t: '所有技能出手先把前方的敌人吸到身前', mods: ['gather'] },
  vamp: { r: 2, n: '饮血', c: '饮', t: '所有技能打中敌人都回血，一次最多 8% 生命', mods: ['drain'] },
  storm: { r: 2, n: '霜雷', c: '霜', t: '所有技能打中敌人都会感电和减速', mods: ['shock', 'slow'] },
  wide: { r: 2, n: '开阔', c: '阔', t: '所有技能范围 +30%', mods: ['wide'] },
  deny: { r: 3, n: '不屈', c: '屈', t: '倒下时不用掉重来的机会，直接站起来并回 40% 生命；每打赢一个领主恢复一次' },
  hoard: { r: 1, n: '守财', c: '财', t: '身上每有 10 枚命运金，伤害 +2%，最多 +50%' },
  greed: { r: 1, n: '点金', c: '金', t: '得到的命运金翻倍，当场拿到 40 枚' },
  glass: { r: 2, n: '玻璃', c: '碎', deal: true, t: '伤害 +60%，但生命上限 −35%' },
  burnout: { r: 2, n: '透支', c: '透', deal: true, t: '所有技能冷却 −35%，但每放一个技能掉 2.5% 生命' },
  duelist: { r: 2, n: '孤注', c: '孤', deal: true, t: '打领主和精英伤害 +70%，但挨打多受 20% 伤害' },
  pact: { r: 3, n: '血契', c: '契', deal: true, t: '伤害 +45%、打倒敌人回 2% 生命，但打完一层不再回血' },
};
/* ---- 路口：门上写着下一间打完能拿什么 ---- */
const FATE_DOORS = {
  skill: { n: '技艺', c: '技', col: '#6ab8ff', t: '学一招，或把会的招练强', w: 30 },
  forge: { n: '锤炼', c: '锻', col: '#ffb347', t: '给一招加上特殊效果', w: 24 },
  stat: { n: '体魄', c: '体', col: '#7ae08a', t: '提升自己的属性', w: 18 },
  relic: { n: '遗物', c: '遗', col: '#d27bff', t: '拿一件有特效的遗物', w: 17 },
  rule: { n: '命格', c: '命', col: '#ff6a5a', t: '有精英守着，打赢了能改变打法', w: 11 },
  rest: { n: '泉水', c: '泉', col: '#7fe8ff', t: '没有敌人，回 45% 生命', w: 5 },
  shop: { n: '商人', c: '商', col: '#ffe070', t: '没有敌人，用命运金换东西', w: 7 },
  boss: { n: '领主', c: '主', col: '#ff4a3a', t: '打赢领主，拿一个命格', w: 0 },
};
/* ---- 命运刻度：打通一次，下一刻度开放；每一条都是在前一条上再加 ---- */
const FATE_HEAT = [
  '没有加难',
  '敌人生命 +25%',
  '再加：敌人攻击 +20%',
  '再加：每一层多来一波敌人',
  '再加：打完一层回的血减半',
  '再加：敌人生命再 +35%、攻击再 +15%，开局没有重来的机会',
];
/* ---- 每周奖励：这周最高打到第几层，能领哪几份。exp = 当前等级升级所需的比例（满级不给） ---- */
const FATE_PRIZES = [
  { n: 5, exp: 0.06, gold: 8000, items: [['coin', 2], ['m_cosmos', 1]] },
  { n: 10, exp: 0.08, gold: 14000, items: [['abyss_ticket', 3], ['m_cosmos', 3]] },
  { n: 15, exp: 0.1, gold: 20000, items: [['m_cosmos', 5], ['m_otherworld', 1], ['guard', 1]] },
  { n: 20, exp: 0.14, gold: 32000, items: [['m_otherworld', 3], ['m_cosmos', 6], ['guard', 2]] },
];
