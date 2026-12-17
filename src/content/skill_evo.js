/* =====================================================================
   技能进化表：每个转职 6 招，每招两种形态（'名字|效果+效果'，效果见 game/skill_evo.js 的 EVO_MODS）
   选法：一种偏"这一下更狠 / 打领主"，一种偏"更顺手 / 清一片"；同一个转职里充能、重击各不超过 3 个，免得都一样
   量过：test/skill_evo.mjs 把每种形态真放一次，和没进化的比伤害、冷却、范围
   ===================================================================== */
/* ---- 鬼剑士 ---- */
defineEvo('blade', [
  ['rise', '霸山|big', '升龙不息|stack'],
  ['iai', '一刀入魂|exec+crush', '连环居合|stack'],
  ['dragon', '断空·聚|gather+hold', '逐龙|swift+refund'],
  ['phantom', '千影|wide+drain', '绝影|swift+exec'],
  ['wm_meteor', '陨星|echo+stun', '剑雨|wide+slow'],
  ['wm_kuubatto', '万钧|big+lord', '二段破空|stack']]);
defineEvo('berserker', [
  ['outrage', '血涌|wide+bleed', '怒意不息|guard+drain'],
  ['bz_whirl', '血旋|gather+hold', '连旋|stack'],
  ['bloodblade', '血爆|echo+crush', '连刺|stack'],
  ['quake', '山崩|big', '裂地|zone+slow'],
  ['bz_crusher', '压顶|lord+stun', '碎甲|swift+crush'],
  ['bz_boom', '血祭|wide+drain', '余烬|echo+bleed']]);
defineEvo('asura', [
  ['as_evil', '贯邪|wide+crush', '双邪光|stack'],
  ['as_ice', '冰棘|wide+slow', '疾冰|swift+refund'],
  ['as_fire', '焚天|echo', '灼域|zone+slow'],
  ['as_array', '困邪|gather+hold', '护身阵|guard+drain'],
  ['as_ice2', '极寒|big', '寒流|splash+slow'],
  ['as_fire2', '炎狱|zone+curse', '爆炎|swift+exec']]);
defineEvo('soulbender', [
  ['sb_whip', '勾魂|gather+hold', '连鞭|stack'],
  ['sb_tomb', '墓群|wide+slow', '守墓|guard+drain'],
  ['sb_fury', '鬼神怒|big', '怨爆|splash+curse'],
  ['sb_purgatory', '炼狱门|zone+slow', '斩魄|swift+exec'],
  ['sb_descent', '坠魂|echo+stun', '双降|stack'],
  ['sb_ferry', '摆渡人|lord+crush', '渡魂|drain+refund']]);
defineEvo('ghostblade', [
  ['gb_fang', '聚牙|gather+crush', '连牙|stack'],
  ['gb_break', '破魂|big', '余魂|echo+slow'],
  ['gb_kaiten', '广天|wide+hold', '疾天|swift+refund'],
  ['gb_behead', '断魂|exec+lord', '连断|stack'],
  ['gb_naraku', '深渊|big+stun', '裂地|splash+slow'],
  ['gb_dance', '噬魂舞|guard+drain', '快舞|swift+wide']]);
/* ---- 神枪手 ---- */
defineEvo('ranger', [
  ['g_head', '爆头|exec+crush', '双发|stack'],
  ['g_chain', '锁链聚击|gather+hold', '旋链|wide+bleed'],
  ['g_rapid', '死亡旋舞|wide+drain', '疾舞|swift+haste'],
  ['g_multi', '点杀|lord+exec', '散射|splash+swift'],
  ['g_suppress', '火力全开|big', '边打边走|guard+haste'],
  ['g_chaincut', '血链|echo+bleed', '连切|stack']]);
defineEvo('launcher', [
  ['gl_antitank', '穿甲弹|lord+crush', '双联|stack'],
  ['gl_laser', '过载|big', '折射|splash+shock'],
  ['gl_fm31', '燃烧弹|zone+burn', '快装|swift+refund'],
  ['gl_quantum', '二次轰炸|echo+stun', '广域|wide+slow'],
  ['gl_x1', '恒星坍缩|gather+crush', '太阳风|swift+burn'],
  ['gl_pt15', '压缩核|big', '连射|stack']]);
defineEvo('spitfire', [
  ['gs_g35', '高压|splash+crush', '多备一颗|stack'],
  ['gs_buster', '聚能|big', '快枪|swift+refund'],
  ['gs_napalm', '火海|wide+crush', '余火|zone+slow'],
  ['gs_lockon', '重点打击|lord+stun', '追加轰炸|echo'],
  ['gs_openfire', '全弹发射|big', '两轮|stack'],
  ['gs_photon', '磁暴|gather+shock', '护航|guard+haste']]);
defineEvo('mechanic', [
  ['gm_ez8', '大当量|big', '双子|stack'],
  ['gm_viper', '穿甲弹|lord+crush', '溅射弹|splash+slow'],
  ['gm_drop', '燃烧投放|wide+burn', '快速支援|swift+refund'],
  ['gm_hs12', '超载|big', '等离子残留|zone+shock'],
  ['gm_field', '强磁|gather+crush', '回收电能|refund+drain'],
  ['gm_hyper', '歼灭|lord+exec', '护卫队|guard+haste']]);
defineEvo('paramedic', [
  ['pm_strike', '重踢|big', '连续突击|stack'],
  ['pm_raid', '聚刃|gather+hold', '残刃|echo+swift'],
  ['pm_ray', '焦土|zone+burn', '扫射|splash+wide'],
  ['pm_field', '反制|shock+crush', '加固|guard+drain'],
  ['pm_annihilate', '斩首|lord+exec', '快速回收|swift+refund'],
  ['pm_overload', '临界|big+stun', '双机|stack']]);
/* ---- 魔法师 ---- */
defineEvo('elemental', [
  ['mg_flame', '火海|zone+burn', '连环火柱|stack'],
  ['mg_vortex', '雷暴|wide+shock', '电光|swift+refund'],
  ['mg_icefeast', '永冻|freeze+hold', '冰甲|guard+drain'],
  ['mg_hole', '坍缩|echo+crush', '重力井|big'],
  ['el_curtain', '灌注|lord+exec', '棱光|wide+splash'],
  ['el_quake', '大地之怒|big', '余震|echo+slow']]);
defineEvo('battlemage', [
  ['bm_double', '震荡|wide+stun', '连锤|stack'],
  ['bm_smash', '重扫|wide+hold', '快碎|swift+refund'],
  ['bm_flash', '瞬闪|swift+exec', '千刺|guard+drain'],
  ['bm_press', '强压|big', '余纹|echo+slow'],
  ['bm_raid', '牵引|gather+crush', '双流星|stack'],
  ['bm_dragon', '龙威|lord+stun', '龙息|zone+burn']]);
defineEvo('summoner', [
  ['sm_frit', '龙牙|lord+crush', '龙焰|splash+burn'],
  ['sm_sandor', '破甲剑|exec+crush', '誓约|drain+slow'],
  ['sm_sacrifice', '大献祭|big', '小献祭|stack'],
  ['sm_luise', '炎华|lord+burn', '冰华|splash+slow'],
  ['sm_kuruta', '狂怒|lord+exec', '震慑|splash+stun'],
  ['sm_shadow', '月蚀|echo+curse', '蚀域|wide+crush']]);
defineEvo('witch', [
  ['wt_swatter', '特大号|big', '连拍|stack'],
  ['wt_lava', '沸腾|wide+crush', '余温|echo+burn'],
  ['wt_spin', '漩涡|gather+hold', '不头晕|swift+drain'],
  ['wt_drill', '冰霜碾压|wide+slow', '装甲车|guard+lord'],
  ['wt_superswat', '苍蝇杀手|exec+stun', '冲击波|splash+slow'],
  ['wt_lollipop', '巨型糖|big', '双棒|stack']]);
defineEvo('enchantress', [
  ['en_rosewhip', '缠绕|gather+slow', '双鞭|stack'],
  ['en_thornspike', '血棘|wide+bleed', '疾棘|swift+refund'],
  ['en_bearfall', '巨熊坠|big', '震地|splash+stun'],
  ['en_rosejail', '绽放|echo+bleed', '养分|guard+drain'],
  ['en_lovesting', '专情|lord+crush', '刺雨|wide+slow'],
  ['en_garden', '荒庭|zone+curse', '速生|swift+exec']]);
/* ---- 格斗家 ---- */
defineEvo('nenmaster', [
  ['fn_nencannon2', '贯雷|wide+crush', '连炮|stack'],
  ['fn_roar', '狮威|wide+crush', '回气|refund+drain'],
  ['fn_thunderdrop', '雷落|echo+stun', '虎跃|swift+hold'],
  ['fn_field', '聚气场|gather+hold', '护体场|guard+drain'],
  ['fn_haitai', '巨兽|big', '双兽|stack'],
  ['fn_pillar', '天柱|lord+exec', '地脉|zone+slow']]);
defineEvo('striker', [
  ['fs_pusher', '崩山靠|big', '连靠|stack'],
  ['fs_close', '碎膝|crush+stun', '追击|swift+refund'],
  ['fs_dance', '雷舞|wide+shock', '吸劲|guard+drain'],
  ['fs_dragon', '贯穿|lord+exec', '连环|stack'],
  ['fs_whirl', '旋风眼|gather+hold', '疾旋|swift+haste'],
  ['fs_descent', '余劲|echo+crush', '焦土|zone+burn']]);
defineEvo('brawler', [
  ['fb_hook', '引爆|splash+burn', '连踢|stack'],
  ['fb_tackle', '扬沙|wide+blind', '滑步|swift+refund'],
  ['fb_mine', '大当量|big', '剧毒|zone+poison'],
  ['fb_lariat', '勾锁|gather+hold', '血锁|bleed+drain'],
  ['fb_barrel', '双桶|stack', '污染|zone+crush'],
  ['fb_cavein', '塌方|big+stun', '余震|echo+slow']]);
defineEvo('grappler', [
  ['fg_tackle', '蛮牛|big', '连撞|stack'],
  ['fg_breakdown', '碎骨|lord+crush', '震波|splash+stun'],
  ['fg_magnum', '震地|wide+slow', '连踏|stack'],
  ['fg_rolling', '烈轮|echo+burn', '疾转|swift+refund'],
  ['fg_pierce', '重坠|big', '彗尾|zone+burn'],
  ['fg_blacktornado', '斩首|lord+exec', '铁骨|guard+drain']]);
/* ---- 圣职者 ---- */
defineEvo('crusader', [
  ['pc_spear', '审判之矛|lord+crush', '双矛|stack'],
  ['pc_sphere', '大光球|wide+splash', '圣愈|guard+drain'],
  ['pc_hammer', '巨锤|big', '快锤|swift+refund'],
  ['pc_judge', '天罚|echo+stun', '圣域|zone+drain'],
  ['pc_splitter', '聚敌|gather+hold', '连袭|stack'],
  ['pc_doom', '末日|big', '余光|exec+slow']]);
defineEvo('monk', [
  ['pi_crush', '震波|wide+stun', '连锤|stack'],
  ['pi_mgjab', '贯注|lord+crush', '欧拉|swift+drain'],
  ['pi_cork', '旋吸|gather+hold', '护体|guard+refund'],
  ['pi_heavenly', '终结|exec+stun', '余拳|echo+slow'],
  ['pi_hurricane', '大飓风|wide+crush', '疾风|swift+haste'],
  ['pi_nuke', '核拳|big', '双核|stack']]);
defineEvo('exorcist', [
  ['pe_suzaku', '焚羽|zone+burn', '连召|stack'],
  ['pe_chaos', '震锤|wide+stun', '乱锤|swift+drain'],
  ['pe_byakko', '雷牙|lord+crush', '雷域|splash+shock'],
  ['pe_spin', '旋风眼|gather+hold', '金身|guard+haste'],
  ['pe_atomic', '碎岳|big', '余震|echo+slow'],
  ['pe_quake', '裂天|wide+exec', '连震|stack']]);
defineEvo('avenger', [
  ['pa_cutter', '巨镰|wide+exec', '双镰|stack'],
  ['pa_thorn', '棘狱|wide+slow', '血刺|bleed+drain'],
  ['pa_wheel', '碾压|big', '疾轮|swift+refund'],
  ['pa_fist', '爆拳|echo+crush', '噬魂|drain+guard'],
  ['pa_authority', '权柄|lord+exec', '支配|splash+curse'],
  ['pa_gate', '门中火|zone+curse', '双门|stack']]);
