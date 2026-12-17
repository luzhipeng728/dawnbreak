"""音效配方：每个音效由哪几条录音叠成（audio/tools/build_sfx.py 读这里）。

每条：名字: (音量 dB, [变体, 变体, …])。变体之间随机挑，连着两下不会是同一条。
变体 = 一层或几层录音，用 | 隔开；一层 = 简称:文件名[~第几声] 加上可选的
  g-6 音量 dB    r0.8 变速（<1 更低更沉）    @0.05 晚多少秒响    c0.1+0.4 从 0.1 秒起截 0.4 秒
  hp200 / lp4000 去掉低频 / 高频    rev 倒放
简称对应哪个素材包见 audio/sources.json。一条里录了好多声的，用 ~n 取第 n 声（按静音切，参数在 SEG）。

规矩（docs/SOUND.md）：只用真录音；不用长音、滑音、颤音和大混响——那几样叠在一起就是“鬼叫”。
"""
SEG = {'guns:cz': (-22, 0.25), 'guns:sks': (-22, 0.25), 'guns:mosin': (-22, 0.4), 'crackle:fire-1': (-20, 0.1), 'crackle:fire-1_0': (-20, 0.1)}


def arp(semis, step, at=0.0, g=0, r=1.0, inst='bell:sd_0'):
    """用一口真铃铛按音程敲出一串音"""
    return ' | '.join(f'{inst} r{r * 2 ** (s / 12):.4f} @{at + i * step:.3f} g{g - i * 0.4:.1f}' for i, s in enumerate(semis))


# ---------------------------------------------------------------- 战斗 + 界面
BATTLE = {
    # 挥空：短、干，重的更沉
    'swing': (-13, ['swi:swish-1 r0.8', 'swi:swish-2 r0.75', 'swi:swish-4 r0.8 | swi:swish-12 g-6', 'swi:swish-5 r0.78', 'swi:swish-6 r0.82', 'rpg:swing3 r0.8']),
    'swing_big': (-9, ['swi:swish-7 r0.55 | swd:sword.1 g-12 lp5000', 'swi:swish-9 r0.55 | swi:swish-1 r0.7 g-4 @0.04', 'swi:swish-4 r0.5 | swd:sword.7 g-13 lp5000', 'swi:swish-8 r0.5 | swi:swish-5 r0.65 g-3 @0.05']),
    # 命中：一下实的（拳肉）+ 一层材质
    'hit_slash': (1.5, ['imp:qubodupImpactMeat02 | punch:hit22 g-5 | swd:sword.5 g-9 hp1500', 'punch:hit11 | swd:sword.2 g-8 hp1500', 'punch:hit14 | rpgk:knifeSlice g-4', 'punch:hit23 | swd:sword.6 g-9 hp1500', 'punch:hit18 | mw:tools_07 g-10', 'imp:qubodupImpactMeat02 r0.9 | punch:hit32 g-4 | rpgk:knifeSlice2 g-7']),
    'hit_blunt': (1.5, ['punch:hit28', 'punch:hit32 | brk:bfh1_hit_06 g-6', 'punch:hit25', 'punch:hit30', 'punch:hit37', 'punch:hit27 | punch:hit11 g-7']),
    'hit_stab': (0.5, ['rpgk:knifeSlice c0+0.22 | punch:hit27 g-5', 'imp:qubodupImpactMeat02 r1.2 | swd:sword.2 g-9 hp2000', 'punch:hit12 | brk:bfh1_breaking_03 g-9', 'punch:hit18 r1.15 | rpgk:drawKnife1 g-9']),
    'hit_fire': (1.5, ['punch:hit22 | rpgs:spell_fire_07 g-3', 'punch:hit32 | flame:flame_0 r1.3 g-2', 'punch:hit28 | rpgs:spell_fire_06 c0.05+0.4 g-8', 'punch:hit25 | crackle:fire-1_0~1 c0+0.4 g-3']),
    'hit_elec': (1.5, ['punch:hit32 g-2 | sfx2:sfx100v2_misc_02 c0.06+0.32 g-5', 'punch:hit22 g-2 | rpgs:spell_fire_02 c0.05+0.32 g-5', 'punch:hit28 g-2 | buzz:buzz_0 c0.25+0.22 g-5', 'punch:hit30 g-2 | elec:groundhit g-4']),
    'hit_ice': (1.5, ['punch:hit32 g-2 | brk:bfh1_glass_breaking_05 g-3', 'punch:hit28 g-2 | sfx2:sfx100v2_glass_06 g-3', 'punch:hit25 g-2 | icesh:LedasLuzta2 g-6', 'punch:hit22 g-2 | brk:bfh1_glass_breaking_04 c0+0.4 g-4']),
    'hit_dark': (1.5, ['punch:hit19 r0.85 | rpgs:creature_misc_05 g-7 r0.8', 'punch:hit02 r0.95 | brk:bfh1_rock_breaking_01 g-10 lp2500', 'punch:hit37 r0.82 | mon:monster-3 g-6', 'punch:hit03 r0.88 | sfx1:slam_06 g-7']),
    'heavy': (-2, ['sci:explosionCrunch_000 r1.1 c0+0.45 | cre2:stomp_01 g-3', 'sf5:explosion_02 c0+0.5 | punch:hit02 r0.75 g-2', 'bang:bang_03 r0.85 | cre2:stomp_01 g-3']),
    'launch': (-6, ['swi:swish-7 r0.5 | punch:hit22 r0.85 g-5', 'swi:swish-9 r0.48 | punch:hit27 r0.85 g-5']),
    'crit': (-5, ['swd:sword_clash.5 | punch:hit14 g-3', 'swd:sword_clash.8 | punch:hit11 g-3', 'swd:sword_clash.4 | punch:hit23 g-3']),
    'ko': (5, ['punch:hit02 r0.65 | sci:explosionCrunch_000 g-2 | brk:bfh1_falling_05 g-12 @0.06', 'punch:hit37 r0.65 | sci:explosionCrunch_000 r0.9 g-2 | sfx1:slam_01 g-9 @0.08']),
    'ult': (3, ['boomc:Chunky_Explosion c0+1.7 | sci:explosionCrunch_003 g-3', 'sci:explosionCrunch_001 r0.85 | boomc:Chunky_Explosion c0+1.6 r0.9 g-4']),
    'thud': (-5, ['cre2:stomp_01 | rpgk:dropLeather g-4 | punch:hit29 g-6', 'punch:hit27 r0.75 | rpgk:cloth2 g-10', 'punch:hit29 r0.72 | sfx1:slam_04 g-8']),
    'jump': (-18, ['rpgk:cloth2 r1.1 | swi:swish-9 g-3', 'rpgk:cloth4 r1.15 | swi:swish-7 g-3']),
    # 技能的轰：按力度分三档，同一档里几条轮着来
    'boom_s': (-4, ['sci:explosionCrunch_000 r1.25 c0+0.42', 'bang:bang_02', 'rpgs:creature_misc_05 | punch:hit22 g-3', 'bang:bang_09 r1.2 c0+0.42', 'bang:bang_05 | cre2:stomp_01 g-6']),
    'boom': (-2, ['sci:explosionCrunch_000 | bang:bang_09 g-7', 'boom0:explosion r0.85 | cre2:stomp_01 g-5', 'bang:bang_06 r0.85 | sci:lowFrequency_explosion_001 g-6', 'sci:explosionCrunch_001 r1.1 c0+0.85', 'bang:bang_09 r0.8 | cre2:stomp_01 g-4']),
    'boom_l': (0, ['sci:explosionCrunch_003', 'sci:explosionCrunch_001 r0.85', 'boomc:Chunky_Explosion c0+1.5 | cre2:stomp_01 g-5']),
    # 蓄力：一股气往里收（倒放的火焰 / 气流）+ 握紧兵器，不用往上滑的电子音
    'charge': (-11, ['flame:flame_0 rev r1.05 | rpg:sword-unsheathe3 g-14 @0.2', 'rpgs:spell_fire_07 rev | rpgk:handleSmallLeather g-8', 'rpgs:spell_fire_06 c0.05+0.42 rev g-2 lp6000 | flame:flame_0 rev r1.2 g-3']),
    'iai': (-1, ['rpg:sword-unsheathe2 g-4 | swd:sword.5 g-3 @0.05 | punch:hit14 @0.07', 'rpg:sword-unsheathe4 g-4 | swd:sword.2 g-4 @0.05 | imp:qubodupImpactMeat02 @0.06', 'rpg:sword-unsheathe5 g-4 | swd:sword.6 g-4 @0.05 | punch:hit11 @0.07', 'swd:sword.8 g-3 | punch:hit18 @0.02']),
    'buff': (-10, ['cure:Cure3 | rpgk:cloth3 g-10', 'cure:Cure1 | rpgk:cloth1 g-10', 'cure:Cure2 | rpgk:cloth3 g-10']),
    'awaken': (0, ['sci:explosionCrunch_003 | cure:Cure6 g-7 @0.05 | sfx1:gong_02 r0.8 g-9', 'sci:explosionCrunch_001 r0.85 | cure:Cure7 g-7 @0.05 | sfx1:gong_01 r0.85 g-9']),
    'magic': (-11, ['cure:Cure2 r1.35 c0+0.42', 'cure:Cure1 r1.3 c0+0.4', 'cure:Cure3 r1.35 c0+0.4', 'magic:magical_5 r1.5 c0.08+0.6']),
    'zap': (-7, ['sfx2:sfx100v2_misc_02 c0.05+0.35', 'rpgs:spell_fire_02 c0.05+0.36', 'sf6:sfx_01a', 'buzz:buzz_0 c0.2+0.28 | elec:groundhit g-3']),
    'ice': (-8, ['icesh:LedasLuzta', 'icesh:LedasLuzta2', 'brk:bfh1_glass_breaking_05', 'icesp:ice c0.1+0.45']),
    'freeze': (-6, ['icesp:coldsnap c0+0.7', 'brk:bfh1_glass_breaking_04 | steam:steam_hisses_-_Marker_#3 g-10 lp9000']),
    'flame': (-12, ['crackle:fire-1_0~1 c0+0.35', 'flame:flame_0 r1.25', 'rpgs:spell_fire_06 c0.05+0.35', 'crackle:fire-1_0~2 c0+0.35']),
    'gun': (-3, ['guns:cz~1 c0+0.4', 'guns:cz~2 c0+0.4', 'guns:sks~3 c0+0.35', 'guns:sks~6 c0+0.35 r1.1']),
    'cannon': (0, ['guns:shotty | sci:explosionCrunch_000 g-2', 'bang:cannon_02 c0+0.7 | cre2:stomp_01 g-3', 'bang:cannon_03 r0.85 | sci:explosionCrunch_000 g-3']),
    'laser': (-9, ['sci:laserSmall_001', 'sci:laserSmall_003', 'sf6:sfx_15c']),
    'blade': (-8, ['swd:sword.3 c0.1+0.21 | sf6:sfx_22b g-9', 'swd:sword.6 | sf6:sfx_22a g-9']),
    'nitro': (-9, ['steam:steam_hisses_-_Marker_#1 c0+0.3 lp8000 | flame:flame_0 r1.3 g2', 'steam:steam_hisses_-_Marker_#2 c0+0.28 lp8000 | flame:flame_0 r1.45 g2']),
    'mech': (-14, ['reload:assaultriflereload1_0~1', 'rpgs:lock_01', 'reload:gunreload1~3']),
    'beep': (-20, ['sf5:beep_01']),
    'beep2': (-19, ['sf5:beep_02']),
    'roar': (3, ['troll:troll-roars_0~2 r0.8 | rpgs:creature_roar_02 r0.95 g-3', 'troll:troll-roars_0~1 r0.8 | gor:gorilla_roar r0.8 c0+1 g-4']),
    # 界面：一下就完的实物声
    'ready': (-17, ['rpg:metal-ringing r1.25']),
    'click': (-22, ['ui:click_003 | ui:switch_007 g-8']),
    'tick': (-24, ['ui:click_002']),
    'open': (-20, ['rpgk:bookFlip3', 'rpgk:bookOpen']),
    'error': (-18, ['ui:error_004 r0.8']),
    'coin': (-15, ['rpgk:handleCoins2', 'rpg:coin3']),
    'pickup': (-16, ['rpgk:handleSmallLeather2 | ui:select_001 g-8', 'rpgk:handleSmallLeather | ui:select_001 g-8']),
    'drop': (-17, ['rpg:metal-small2', 'rpgk:dropLeather', 'rpg:metal-small1']),
    'card': (-16, ['rpgk:bookFlip3', 'rpgk:bookFlip2']),
    'door': (-12, ['rpgk:doorOpen_1', 'sfx2:sfx100v2_door_03']),
    'shake': (-14, ['mw:wood_hit_03 | mw:keys_02 g-6 @0.06 | mw:wood_hit_05 @0.15 | mw:wood_hit_02 @0.3 | mw:keys_04 g-6 @0.36 | mw:wood_hit_04 @0.46']),
    'note': (-15, ['bell:sd_0']),
    # 一小串铃：升级、过关这些要有旋律的，用同一口真铃铛敲
    'jingle_level': (-5, [arp([0, 4, 7, 12, 16, 19, 24], 0.06) + ' | cure:Cure6 g-6 @0.25']),
    'jingle_clear': (-6, [arp([0, 7, 12, 16, 19, 24], 0.085, r=0.9) + ' | cure:Cure7 g-7 @0.3']),
    'jingle_job': (-3, [arp([0, 4, 7, 12, 16, 19, 24], 0.07, r=0.8) + ' | sci:explosionCrunch_003 g-6 | cure:Cure7 g-5 @0.3']),
    'enhance_ok': (-7, ['mw:hammer_01 | mw:hammer_02 g-1 @0.14 | ' + arp([0, 7, 12, 19], 0.06, at=0.26) + ' | cure:Cure3 g-6 @0.3']),
    'enhance_fail': (-7, ['mw:hammer_01 | brk:bfh1_glass_breaking_04 @0.12 | brk:bfh1_metal_falling_02 g-3 @0.16']),
    'game_over': (-9, [arp([0, -3, -7, -12], 0.2, r=0.9) + ' | sfx1:gong_01 r0.8 g-5']),
    'legend': (-9, [arp([0, 5, 9], 0.06) + ' | rpg:metal-ringing g-8']),
    'epic': (-5, [arp([0, 4, 7, 11, 14, 19], 0.085) + ' | cure:Cure7 g-5 @0.2']),
    'epic_rise': (-13, ['flame:flame_0 rev r1.1 | cure:Cure2 r1.5 g-5 @0.1']),
    'epic_drop': (0, ['sci:explosionCrunch_000 r0.75 | swd:sword_clash.9 r0.8 g-9 @0.02 | ' + arp([0, 4, 7, 12, 16, 19, 24], 0.055, at=0.14, g=-2) + ' | cure:Cure7 g-5 @0.3 | rpgs:item_coins_04 g-16 @0.12']),
    'quest_accept': (-12, ['rpgk:bookFlip2 g-6 | ' + arp([0, 7, 12], 0.07, at=0.08)]),
    'quest_ready': (-13, [arp([0, 4, 7], 0.06, r=1.35)]),
    'quest_done': (-8, [arp([0, 4, 7, 12], 0.09) + ' | cure:Cure6 g-6 @0.35 | rpgk:handleCoins g-14 @0.1']),
    'abyss': (-3, ['sfx1:gong_01 r0.6 | sci:explosionCrunch_004 g-4 c0+1.4 | brk:bfh1_rock_breaking_02 g-12 @0.1']),
}

# ---------------------------------------------------------------- 怪物（四种状态：a 发现你 / s 出招 / h 挨打 / d 倒下）+ 环境声
MON = {
    'goblin': dict(a=['gob:goblin-3', 'gob:goblin-14', 'gob:goblin-4'], s=['gob:goblin-15', 'gob:goblin-12 c0.1+0.5', 'gob:goblin-9'], h=['gob:goblin-1', 'gob:goblin-2', 'gob:goblin-8', 'gob:goblin-10', 'gob:goblin-11'], d=['gob:goblin-5 r0.85', 'gob:goblin-7 r0.85', 'gob:goblin-3 r0.88']),
    'tau': dict(a=['troll:troll-roars_0~4 c0+0.9', 'zom:zombie-3 r0.8'], s=['mon:monster-8 c0.1+0.75 r0.85', 'zom:zombie-3 r0.9', 'rpg:giant2 r0.8'], h=['rpg:giant3 r0.8', 'rpg:ogre1 r0.85', 'rpg:ogre5 r0.85'], d=['troll:troll-roars_0~6 r0.95', 'zom:zombie-4 r0.8']),
    'cat': dict(a=['meow:Meow', 'cat:cat_mewpurr c0+0.55'], s=['cre2:alien_09', 'cre:spit_01'], h=['cre:cute_06 r1.2', 'cre:cute_04 r1.2'], d=['meow:Meow r0.82', 'cat:cat_mewfood c0.4+0.46']),
    'rat': dict(a=['cre2:monster_14 r1.25', 'cre2:bug_05 r1.15', 'cre2:bug_06'], s=['cre2:alien_10', 'cre2:misc_14 r1.2'], h=['cre2:bug_13 r1.3', 'cre2:bug_06 r1.3'], d=['cre2:bug_05', 'cre2:monster_14 r1.05']),
    'hound': dict(a=['bark:dog_barking_mono~2', 'bark:dog_barking_mono~3', 'bark:dog_barking_mono~4', 'cre:barking_01'], s=['dog:dog-snarl', 'dog:dog-growl'], h=['cre:barking_02', 'bark:dog_barking_mono~1 r1.2'], d=['dog:dog-grumble r0.85', 'dog:dog-growl r0.85']),
    'tiger': dict(a=['zom:zombie-3', 'troll:troll-roars_0~1 c0+0.9'], s=['cre2:roar_05 c0.1+0.7', 'troll:troll-roars_0~2 r1.05 c0+0.8'], h=['rpg:mnstr2', 'rpg:mnstr3', 'rpg:mnstr13'], d=['rpg:mnstr5', 'troll:troll-roars_0~4 c0+0.8']),
    'ape': dict(a=['gor:gorilla_snarl_02 c0+0.9', 'gor:gorilla_grunt~2', 'gor:gorilla_snarl_03 c0+0.8'], s=['gor:gorilla_roar c0+0.9', 'gor:gorilla_snarl_04 c0+0.8'], h=['cre2:monster_08', 'cre2:monster_10', 'rpg:mnstr7'], d=['gor:gorilla_snarl_04 r0.85 c0+0.9', 'gor:gorilla_snarl_03 r0.85 c0+0.9']),
    'zombie': dict(a=['zom:zombie-8', 'zom:zombie-15', 'zom:zombie-1'], s=['zom:zombie-9', 'zom:zombie-13', 'zom:zombie-22'], h=['zom:zombie-24', 'zom:zombie-6', 'zom:zombie-5'], d=['zom:zombie-10', 'zom:zombie-11 r0.9', 'zom:zombie-23']),
    'skel': dict(a=['mw:wood_hit_05 r1.3 | mw:wood_hit_06 r1.3 @0.07 | mw:wood_hit_07 r1.3 @0.15', 'mw:wood_falling_04 r1.3'], s=['mw:wood_cracking_01 r1.2 | mw:wood_cracking_03 r1.2 @0.06 | mw:wood_cracking_04 r1.1 @0.12 | swi:swish-7 g-2 @0.1', 'mw:wood_breaking_01 r1.25'], h=['mw:wood_hit_09 r1.2', 'mw:wood_hit_07 r1.2', 'brk:bfh1_wood_hit_03 r1.2'], d=['mw:wood_falling_05 r1.2', 'mw:wood_falling_01 r1.2', 'brk:bfh1_wood_falling_01 r1.2']),
    'ghost': dict(a=['rpg:shade2', 'rpg:shade5'], s=['rpg:shade1', 'rpg:shade15', 'rpg:shade14'], h=['rpg:shade3 r1.15', 'rpg:shade5 r1.2'], d=['rpg:shade4', 'rpg:shade11']),
    'golem': dict(a=['brk:bfh1_rock_falling_03', 'rpgs:stones_02'], s=['brk:bfh1_rock_breaking_02', 'rpgs:stones_03 r0.8'], h=['imp:qubodupImpactStone', 'brk:bfh1_rock_falling_04', 'brk:bfh1_rock_breaking_03'], d=['brk:bfh1_rock_falling_01 | brk:bfh1_rock_breaking_02 r0.8', 'brk:bfh1_falling_04']),
    'robot': dict(a=['sf5:terminal_03', 'sf5:terminal_07 | sf5:beep_03 @0.18'], s=['sfx1:machine_01', 'sfx1:machine_03'], h=['mw:metal_hit_04', 'mw:metal_hit_02', 'mw:metal_hit_03'], d=['brk:bfh1_metal_falling_01 | sf5:terminal_05 @0.1 g-6', 'mw:metal_falling_02 | buzz:buzz_0 c0.25+0.3 g-8']),
    'mech': dict(a=['mw:metal_slam_01 r0.8 | steam:steam_hisses_-_Marker_#1 c0+0.5 lp7000 g-6 @0.08', 'sfx1:machine_01 r0.7 | mw:metal_hit_03 r0.7 @0.05'], s=['steam:steam_hisses_-_Marker_#2 c0+0.45 lp7000 g-4 | mw:metal_hit_05 r0.7 @0.1', 'mw:metal_close_01 r0.75 | sfx1:metal_05 r0.8 @0.12'], h=['mw:metal_hit_03 r0.75', 'mw:metal_sheet_02 r0.8', 'sfx1:metal_01 r0.85'], d=['brk:bfh1_metal_falling_01 r0.8 | steam:steam_hisses_-_Marker_#4 c0+0.6 lp7000 g-9 @0.2', 'mw:metal_falling_01 r0.85']),
    'spider': dict(a=['insect:insect0', 'insect:insect2'], s=['cre2:bug_08', 'cre2:attack_03'], h=['cre2:bug_11', 'cre2:bug_12'], d=['insect:insect1', 'cre2:bug_10']),
    'worm': dict(a=['cre:burble_02', 'wat:slime_09'], s=['cre:spit_02', 'cre2:slime_05'], h=['cre2:slime_04', 'wat:slime_12', 'cre2:slime_07'], d=['wat:slime_03', 'rpgs:creature_slime_01']),
    'slime': dict(a=['wat:bubble_02', 'rpg:slime9'], s=['wat:slime_13', 'wat:slime_09'], h=['cre2:slime_03', 'wat:slime_02', 'rpg:slime2'], d=['wat:slime_03', 'wat:splash_02 r0.9']),
    'squid': dict(a=['cre:burble_01 c0+0.7', 'wat:bubble_03'], s=['wat:splash_03', 'cre:spit_02 r0.85'], h=['wat:slime_07', 'cre:misc_02'], d=['wat:splash_05', 'cre:burble_02 r0.85']),
    'plant': dict(a=['rpgk:creak1', 'rpgk:creak3 r0.8'], s=['mw:wood_breaking_01', 'mw:wood_breaking_02 c0+0.35'], h=['mw:wood_cracking_02', 'brk:bfh1_wood_breaking_04', 'mw:wood_cracking_04'], d=['brk:bfh1_falling_01', 'mw:wood_breaking_02 | steps:leaves01 g-4 @0.1']),
    'bird': dict(a=['gull:Seagull_Ambient_7', 'gull:Seagull_Ambient_6'], s=['gull:Seagull_Ambient_4 c0+0.55', 'cre2:alien_07'], h=['gull:Seagull_Ambient_6 c0.3+0.22 r1.1', 'cre:alien_05'], d=['gull:Seagull_Ambient_5 c0.75+0.5 r0.85', 'gull:Seagull_Ambient_3 c0+0.6 r0.85']),
    'dragon': dict(a=['troll:troll-roars_0~4 r0.75', 'cre2:roar_05 r0.8'], s=['troll:troll-roars_0~2 r0.75', 'troll:troll-roars_0~1 r0.75 | rpgs:creature_roar_02 g-5'], h=['rpg:mnstr4 r0.8', 'mon:monster-1 r0.85'], d=['troll:troll-roars_0~6 r0.72', 'troll:scrapped-troll-sounds~5 r0.85']),
    'giant': dict(a=['rpg:giant5 r0.9', 'rpg:giant1'], s=['troll:troll-roars_0~5 c0+0.9', 'rpg:ogre3', 'rpg:ogre4'], h=['rpg:giant3', 'rpg:ogre1', 'rpg:ogre5'], d=['troll:scrapped-troll-sounds~1 c0+1', 'rpg:ogre2 r0.8']),
    'man': dict(a=['manv:slightscream-02', 'manv:slightscream-12', 'mang:death_pain_grunts~3'], s=['manv:slightscream-07', 'manv:slightscream-09', 'manv:slightscream-13', 'manv:slightscream-01'], h=['manv:slightscream-11', 'manv:slightscream-08', 'cre:hurt_04', 'cre:hurt_05', 'cre2:misc_15'], d=['mang:death_pain_grunts~4', 'mang:death_pain_grunts~16', 'mang:death_pain_grunts~10', 'manv:slightscream-10']),
    'woman': dict(a=['fem:Type_1/attack2', 'fem:Type_3/jump3', 'fem:Type_2/jump2'], s=['fem:Type_1/attack1', 'fem:Type_2/attack1', 'fem:Type_2/attack3', 'fem:Type_3/attack2', 'fem:Type_3/attack3'], h=['fem:Type_1/damaged1', 'fem:Type_2/damaged2', 'fem:Type_3/damaged2', 'fem:Type_3/damaged1'], d=['femh:female_hurt_grunts_groans_1~2', 'femh:female_hurt_grunts_groans_1~3', 'fem:Type_2/damaged1']),
    'knight': dict(a=['rpg:chainmail1 g-3 | manv:slightscream-12 r0.85 @0.05', 'rpg:chainmail2 g-3 | manv:slightscream-02 r0.85 @0.05'], s=['manv:slightscream-13 r0.85 | mw:metal_sheet_01 g-10', 'manv:slightscream-07 r0.85 | rpg:chainmail1 g-8', 'manv:slightscream-01 r0.85 | rpg:chainmail2 g-8'], h=['mw:metal_hit_02 g-3 | manv:slightscream-11 r0.85', 'mw:metal_hit_05 g-3 | manv:slightscream-08 r0.85', 'sfx1:metal_03 g-3 | cre:hurt_05 r0.85'], d=['mang:death_pain_grunts~4 r0.87 | brk:bfh1_metal_falling_02 g-4 @0.35', 'mang:death_pain_grunts~16 r0.87 | mw:metal_falling_02 g-4 @0.3']),
    'cult': dict(a=['manv:slightscream-12 r0.94', 'cre:cough_02'], s=['manv:slightscream-09 r0.92', 'manv:slightscream-05 r0.92', 'cre2:human_07'], h=['cre:hurt_05 r0.95', 'cre2:misc_15 r0.95', 'manv:slightscream-08 r0.95'], d=['mang:death_pain_grunts~11', 'mang:death_pain_grunts~18 c0+0.9']),
    'child': dict(a=['tiny:laugh c0+0.7 r1.1', 'tiny:battlecry0'], s=['tiny:battlecry1', 'tiny:battlecry2 r1.1'], h=['cre:cute_01 r1.2', 'cre:cute_10 r1.2'], d=['tiny:battlecry0 r0.85', 'cre:cute_05']),
    'toy': dict(a=['sfx1:spring_04', 'sfx1:spring_03'], s=['sfx1:spring_07', 'sfx1:spring_09'], h=['mw:wood_hit_08 r1.2', 'mw:wood_hit_06 r1.3'], d=['sfx1:spring_05 | mw:wood_falling_04 r1.2 g-3 @0.1', 'sfx1:spring_01 c0+0.6']),
    'demon': dict(a=['mon:monster-10', 'mon:monster-1'], s=['mon:monster-8 c0.1+0.75', 'rpg:mnstr14 r0.85'], h=['mon:monster-5', 'mon:monster-3', 'rpg:mnstr2 r0.85'], d=['mon:monster-1 r0.78', 'zom:zombie-7 r0.8']),
    'eye': dict(a=['cre:weird_02', 'cre2:weird_07'], s=['cre:alien_02', 'cre2:alien_08'], h=['cre2:weird_09', 'cre2:misc_21'], d=['cre2:misc_17 r0.85', 'cre:bug_04 r0.85']),
}
MON_VOL = {'rat': -11, 'spider': -11, 'slime': -10, 'worm': -10, 'squid': -10, 'skel': -10, 'ghost': -11, 'robot': -11, 'toy': -12, 'eye': -11, 'bird': -11, 'plant': -9, 'cat': -10}
AMB = {
    'bird': (-22, ['birds:birds-isaiah658_0~4', 'birds:birds-isaiah658_0~7', 'birds:birds-isaiah658_0~9', 'birds:birds-isaiah658_0~3 c0+2.2', 'chirp:birdchirping071414_0~3']),
    'cricket': (-23, ['grass:grasshopper lp8000', 'night:cricket | night:cricket @0.32 | night:cricket @0.64']),
    'frog': (-23, ['night:frog | night:frog r0.95 @0.4', 'cre:weird_03 | cre:weird_03 r0.94 @0.45']),
    'leaves': (-23, ['steps:leaves01 lp7000', 'rpgk:cloth1 hp600 | steps:leaves01 r0.9 g-3 @0.15']),
    'gull': (-22, ['gull:Seagull_Ambient_3', 'gull:Seagull_Ambient_5 c0.7+0.65', 'gull:Seagull_Ambient_4']),
    'thunder': (-15, ['sfx2:sfx100v2_thunder_01 c0.5+3']),
    'drip': (-22, ['wat:bubble_02 r1.7', 'cre2:misc_22 r1.2', 'rpg:slime1 r1.2 | rpg:slime1 r1.3 g-4 @0.5']),
    'crackle': (-20, ['crackle:fire-1_0~1 hp300', 'crackle:fire-1_0~2 hp300', 'fire:fire c3+1.6 hp400', 'fire:fire c9+1.6 hp400']),
    'lava': (-18, ['wat:loop_bubbles_1 c0.4+1.4 r0.6', 'cre:burble_01 r0.6', 'wat:bubble_01 r0.5']),
    'rumble': (-17, ['sci:lowFrequency_explosion_000', 'boomd:NenadSimic_-_Muffled_Distant_Explosion | brk:bfh1_rock_falling_03 g-14 lp2500 @0.2']),
    'rock': (-21, ['brk:bfh1_rock_falling_05', 'brk:bfh1_rock_falling_08', 'rpgs:stones_01 lp6000']),
    'chain': (-21, ['rpgs:chain_01', 'rpgs:chain_02', 'rpgs:chain_03']),
    'creak': (-22, ['vs:floor_creak3 c1.6+0.7', 'sfx1:door_02 c0.5+0.9 r0.85', 'rpgk:creak2 r0.85']),
    'bell': (-22, ['sfx1:bell_01 r0.5 c0+1.2', 'sfx1:bell_02 r0.5']),
    'wave': (-22, ['wat:loop_water_01 c0.2+2.4 lp4000', 'wat:splash_11 r0.6 lp3000']),
    'icecrack': (-22, ['icesh:LedasLuzta2 r0.8', 'freeze:freeze c0.6+0.9', 'icesh:LedasLuzta r0.75']),
    'cannon': (-18, ['boomd:NenadSimic_-_Muffled_Distant_Explosion', 'bang:cannon_02 lp700', 'guns:mosin~2 c0+1.4 lp900']),
    'gunfire': (-23, ['guns:sks~6 c0+0.6 lp1500 | guns:sks~3 c0+0.6 lp1500 @0.35', 'guns:cz~1 c0+0.6 lp1500 | guns:cz~1 c0+0.6 lp1500 @0.22 | guns:cz~2 c0+0.6 lp1500 @0.5']),
    'clang': (-23, ['mw:metal_slam_01 lp4000', 'vs:clang_metal lp5000', 'sfx1:metal_05 r0.85']),
    'steam': (-22, ['steam:steam_hisses_-_Marker_#1 lp7000', 'steam:steam_hisses_-_Marker_#3 lp7000', 'steam:steam_hisses_-_Marker_#4 lp7000']),
    'buzz': (-23, ['buzz:buzz_0 c0.2+0.5', 'sfx2:sfx100v2_misc_02']),
    'machine': (-24, ['loops:machine_01', 'sfx1:machine_01 r0.8']),
    'beep': (-26, ['sf5:terminal_03', 'sf5:terminal_07', 'sf5:terminal_04']),
    'rail': (-20, ['mw:metal_hit_05 r0.7 lp4000 | mw:metal_hit_01 r0.7 lp4000 @0.13 | mw:metal_hit_05 r0.7 lp4000 @0.6 | mw:metal_hit_01 r0.7 lp4000 @0.73']),
    'tock': (-24, ['mw:wood_hit_05 r1.3 | mw:wood_hit_05 r1.1 @0.5 | mw:wood_hit_05 r1.3 @1 | mw:wood_hit_05 r1.1 @1.5']),
    'gurgle': (-20, ['cre:burble_01 r0.7', 'wat:loop_bubbles_02 c0.3+1.5 r0.8', 'cre:burble_02 r0.7']),
    'rat': (-25, ['cre2:bug_06 r1.6 | cre2:bug_06 r1.7 @0.16', 'cre2:bug_05 r1.6']),
}
WORLD = {f'{f}_{s}': (MON_VOL.get(f, -8) + {'a': 0, 's': 1, 'h': -3, 'd': 0}[s], L) for f, S in MON.items() for s, L in S.items()}
WORLD.update({f'amb_{k}': v for k, v in AMB.items()})
