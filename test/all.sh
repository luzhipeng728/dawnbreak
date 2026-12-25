#!/bin/sh
# 全套回归（主线程合并验收用）：依次运行所有测试，逐个记录退出码，最后汇总。
# 必须串行跑：同时开多个无头浏览器时，时序敏感的测试会偶发失败，内存也扛不住（test/memguard.mjs 会拦）。
# 用法：sh test/all.sh [quick]   —— quick 只跑核心的几项
cd "$(dirname "$0")/.." || exit 1
LOG=test/shots/all; mkdir -p $LOG; : > $LOG/summary.txt
if ! node build.mjs > $LOG/build.log 2>&1; then cat $LOG/build.log; exit 1; fi
tail -1 $LOG/build.log
if [ ! -d server/node_modules ] && ! npm ci --prefix server --no-audit --no-fund > $LOG/npm-ci.log 2>&1; then cat $LOG/npm-ci.log; exit 1; fi   # 联机测试要用真实服务端（本机临时库）
FAILS=0; TOTAL=0
run() { name=$1; shift; printf '== %-12s ' "$name"; start=$(date +%s); "$@" > $LOG/$name.log 2>&1; code=$?
  # 86 = 内存保险关掉的（多半是别的程序突然吃内存，test/memguard.mjs）：重跑，开浏览器前它自己会等机器空出来
  n=0; while [ $code -eq 86 ] && [ $n -lt 3 ]; do n=$((n + 1)); sleep 60; "$@" > $LOG/$name.log 2>&1; code=$?; done
  # 输出里出现页面错误也算失败（有些测试只打印 LOGS 不设退出码）
  if [ $code -eq 0 ] && grep -qE '"type": ?"pageerror"|✗' $LOG/$name.log; then code=99; fi
  TOTAL=$((TOTAL + 1)); [ $code -eq 0 ] || FAILS=$((FAILS + 1))
  echo "$([ $code -eq 0 ] && echo PASS || echo "FAIL($code)")  $(( $(date +%s) - start ))s" | tee -a $LOG/summary.txt; }
finish() {
  echo "全套回归：$((TOTAL - FAILS))/$TOTAL 通过（详情 $LOG/<名字>.log）"
  [ "$FAILS" -eq 0 ]
}
run flow      node test/flow.mjs
run ui        node test/ui.mjs
run skill_layout node test/skill_layout.mjs
run items     node test/items.mjs
run compare   node test/compare.mjs
run bulk      node test/bulk.mjs
run gear      node test/gear.mjs
run gear60    node test/gear60.mjs core
run gear60mig node test/gear60.mjs migrate
run gear60job node test/gear60.mjs jobs
run gear60pow node test/gear60.mjs power
run gear60con node test/gear60.mjs content
run gearsim   node test/gear_sim.mjs 20
run cdr60     node test/cdr60.mjs
run gear70    node test/gear70.mjs
run contract_rules node test/contract_rules.mjs
run contract   node test/contract.mjs
run infighter_contract node test/infighter_contract.mjs
run raid_auction node test/raid_auction.mjs
run raid_core_rules node test/raid_core_rules.mjs
run raid_rewards node test/raid_rewards.mjs
run coop_mail node test/coop_mail.mjs
run ozma_core node test/ozma_core.mjs
run ozma_maps node test/ozma_maps.mjs
run ozma_runtime node test/ozma_runtime.mjs
run quests    node test/quests.mjs
run guide     node test/guide.mjs
run quickquest node test/quickquest.mjs
run quests60  node test/quests60.mjs
run levelcap  node test/levelcap.mjs
run world     node test/world.mjs
run polish    node test/polish.mjs
run combat    node test/combat.mjs
run skillsa   node test/skill_sa.mjs
run sword     node test/sword.mjs
run auditsw   node test/skillaudit.mjs sword,sword:blade,sword:berserker,sword:asura,sword:soulbender,sword:ghostblade --compare   # 鬼剑士技能机制 vs 官方规格 docs/skills/sword.json
run summon    node test/summon.mjs
run gunner    node test/gunner.mjs
run mage      node test/mage.mjs
run awkcancel node test/awkcancel.mjs   # 觉醒取消：15 个转职每个技能放到 30% 切觉醒
run summoner  node test/summoner.mjs
run paramedic node test/paramedic.mjs
run enchant   node test/enchantress.mjs
run witch     node test/witch.mjs
run fighter   node test/fighter.mjs   # 格斗家 B0：存档安全（未知 / 没开放职业的角色不丢）、id 预留、武器手感、开放开关、?fighter=1 建角色进地下城
run fighter_nen node test/fighter_nenmaster.mjs   # 气功师（B4）：29 个技能登记 + 23 个主动技能逐个放 / 命中 / MP / 冷却
run nenmaster node test/nenmaster.mjs   # 气功师机制：念气珠、龙虎啸换普攻、风雷能量 + HUD、念气罩（联机同步）、蓄念炮、幻影爆碎、三个觉醒
# 格斗家 B8：风振的转职任务链、四个转职各自的转职任务线、一觉剧情、一 / 二 / 三觉；没开放时老职业看不到
run fquests   node test/fighter_quests.mjs
run striker   node test/striker.mjs   # 散打（B5）：柔化肌肉 / 霸体护甲 / 烈焰焚步 / 双重施放 / 强袭拳·闪步 / 锁定最强敌人 / 范围 + 游戏内截图
run fgrappler node test/fighter_grappler.mjs   # 柔道家（B7）：登记、28 个技能逐个能放
run grappler  node test/grappler.mjs   # 柔道家机制：抓轰炮 / 暴力抓取 / 滑行 / 连环 / 二觉预约 / 领主不卡死
run brawler   node test/brawler.mjs   # 格斗家 B6 街霸：投掷物装填 / 强化投掷 / 两连投 / 异常加伤 / 抓取 / 锁链 / 三个觉醒
run fbrawler  node test/fighter_brawler.mjs
run fpvp      node test/fighter_pvp.mjs   # 格斗家 B9：决斗表登记、AI 用得出各转职全部主动技能（霹雳旋踢 / 空中技）、抓取公平（抓取保护 / 强制硬直 ≤1 秒）
run flaunch   node test/fighter_launch.mjs   # 格斗家上线整条流程：建 4 个转职、3 个转职打通地下城、决斗、存档往返（没开放时原样保留）、选角显示
run flooks    node test/fighter_looks.mjs   # 格斗家外观（B2）：转职动作片段、转职外观 / 头饰 / 道服色、拳上武器 50 张 + 图标、6 套时装、配件、路人
run priest    node test/priest.mjs   # 圣职者 B0 + 基础职业：开放开关（?priest=1 / 没开放时原样保留）、id / 转职登记 / 武器 / 动画契约、队伍原语（hot / life / d.to）、11 个基础技能逐个放 / 命中 / 冷却 / MP / 指令 / 机制
run infighter node test/infighter.mjs
run priest_infighter node test/priest_infighter.mjs
run audit_priest node test/skillaudit.mjs priest --compare   # 圣职者技能对官方规格 docs/skills/priest.json（转职块做完把 priest:<转职> 加进来）
run spitfire  node test/spitfire.mjs
run mechanic  node test/mechanic.mjs
run gunjobs   node test/gunner_jobs.mjs
run audit_gun node test/skillaudit.mjs gun,gun:ranger,gun:launcher,gun:mechanic,gun:spitfire,gun:paramedic --compare   # 神枪手技能对官方规格 docs/skills/gun.json
run avatar    node test/avatar.mjs
run weapons   node test/weapons.mjs   # 武器外观：史诗 / 品级外观齐全、握点、品级选择、联机外观
run hatcheck  python3 art/tools/avatar_hatcheck.py   # 神枪手 / 魔法师原装帧不能把帽子画丢
run shop      node test/shop.mjs
run raidshop  node test/raid_shop.mjs   # 团本商店：融合装备用团本材料兑换
run shopecon  node test/shop_econ.mjs
run shopsynth node test/shop_synth.mjs
run vanity    node test/vanity.mjs   # 强化 / 增幅武器光效、时装城镇移速、天空套特效、城镇 8 人帧率
run jobvisuals node test/jobvisuals.mjs   # 转职外观（鬼手 / 红眼 / 凯贾鬼影 / 狂暴血焰）、无敌半透明、光效在刀身后面、帧率
run acct      node test/acct.mjs
run bag       node test/bag.mjs
run skyguide  node test/skyguide.mjs
run epicfx    node test/epicfx.mjs
run voice     node test/voice.mjs
run maxlv     node test/maxlv.mjs
run maxlvacct node test/maxlv_acct.mjs
run box100    node test/box100.mjs
run repair    node test/repair.mjs
run classes   node test/classes.mjs sword,gun,mage,sword:blade,sword:berserker,sword:asura,sword:soulbender,sword:ghostblade,gun:ranger,gun:launcher,gun:mechanic,gun:spitfire,gun:paramedic,mage:elemental,mage:battlemage,mage:summoner,mage:witch,mage:enchantress
run audit_mage node test/skillaudit.mjs mage,mage:elemental,mage:battlemage,mage:summoner,mage:witch,mage:enchantress --compare   # 魔法师技能对官方规格 docs/skills/mage.json
[ "$1" = quick ] && { finish; exit $?; }
run bestiary  node test/bestiary.mjs   # 逐个怪物站着挨打 14 秒（快进，约 30 秒跑完）
run sky       node test/sky.mjs
run skyroute  node test/sky_route.mjs
run behemoth  node test/behemoth.mjs
run bhmroute  node test/behemoth_route.mjs
run region    node test/region.mjs siroco   # 区域流水线：数据 / 技能库 / 机制库 / 怪物 / 场景 / 任务 / 机器人通关（约 1 分钟）
run anton     node test/region.mjs anton   # 第八章安徒恩：数据 / 技能 / 场景 / 任务链 / 四张图机器人通关
run ozmastory node test/region.mjs ozma quest   # 第九章奥兹玛的任务链
run bossprims node test/boss_prims.mjs   # 领主差异化 P0 原语（docs/BOSS_SPEC.md）：每个技能的挨打 / 生路、机制的解开 / 失败、特性、defineBossKit、领主房
run skasa     node test/skasa_s1.mjs   # S1 样板斯卡萨之巢：逐招总览图 + 实机 40 秒（test/shots/skasa_s1/）
run boss      node test/boss.mjs all   # 领主专项：124 个领主逐阶段 / 逐招 / 逐机制 + 机器人打领主房（每图一个职业轮换，快进，约 6 分钟；总览图 test/shots/boss/）
run duel      node test/duel.mjs sword:gun,gun:mage,mage:sword 3
run pvpbal    node test/pvp_balance.mjs 4 all
run duelwake  node test/duel_wakeup.mjs   # 决斗一定站得起来：阿修罗无尽波动打倒地的人、硬控上限、23 种职业 AI 打人倒地 ≤1.6 秒 / 不能行动 ≤4 秒
run duelrules node test/duel_rules.mjs   # 决斗规则单测：HP 倍率、开局 3 秒倒计时、开局冷却、追加浮空 / 一级·二级保护 / 倒地·二次浮空 / 平推 / 硬直 / 时间保护 / 错位、指令缓冲
run duelstats node test/duel_stats.mjs 2 all   # 决斗节奏：一局用时、连招段数 / 时长 / 伤害占比（只打印，不判失败）
run juggle    node test/juggle.mjs
run basicoff  node test/basic_official.mjs   # 普攻 / 对敌僵直对照官方：原地平 A、武器僵直、暴走、里鬼段数、剑影 / 弹药决斗改动、按时间衰减
run feelrules node test/feel_rules.mjs       # 手感规则：起跳准备不残留、跳攻弧线、空中命中的固定速度、普攻不震屏、刷图连段不断、每秒伤害不变
run feelframe node test/feel_frames.mjs all basic,move,air,skill check   # 普攻 / 后跳 / 跳跃 / 浮空 / 起手技的时序和官方录像逐帧比
run novec_skill node test/no_vector.mjs skill:all   # 不许用几何图形凑画面：真放技能 / 真让怪出招 / 真渲染房间，平涂的多边形、椭圆、粗线都报出来
run novec_mon node test/no_vector.mjs mon:all
run novec_room node test/no_vector.mjs room:all
run hitfeel   node test/hit_feel.mjs         # 打击感：砍中当帧就是受击姿势、重击停顿双方对等、数字不叠、镜头回正、特效不挤掉房间机制
run skillflow node test/skill_flow.mjs       # 技能连贯：全职业每招都有动作、不吞键、搓招放对、蓄力 / 抓取后能接、命中后能走能跳
run skillui   node test/skill_ui.mjs         # 技能 / 决斗界面：冷却转好、缺蓝、连击伤害、保护条、技能窗标签和时间条
run tower     node test/tower.mjs            # 闯塔：窗口、赢输、落盘、规则、换打法、回城、五种打法站位不同
run duelrev   node test/duel_review.mjs      # 打完决斗的回顾：放空被抓 / 蹲伏 / 连击伤害数得对，面板时机，联机数据清洗
run aicombo   node test/ai_combo.mjs 1,3 2 all assert   # 决斗电脑照连招表打，难度越高接得越长
run ultimate  node test/ultimate.mjs         # 大招表现力：每个觉醒都有最后一击、闪光不盖住人、不改伤害和时间
run combolab  node test/combo_lab.mjs        # 连招练习：每一套示范打得完、断了说得出早 / 晚 / 打空 / 按错
run pkcombo   node test/pk_combo.mjs   # 决斗连招：官方常用连段能不能接上（普攻 → 技能 → 浮空 → 扫地）、连招上限
run skillevo node test/skill_evo.mjs   # 技能进化：每个转职 6 招 × 2 种形态都真放一次，伤害 / 冷却和说明对得上；点数、决斗不生效、窗口能点
run lowbosses node test/low_bosses.mjs   # 1~30 级领主的打法：特性触发、格挡 / 绕背、双眼结算、深渊领主死后收干净
run montraits node test/mon_traits.mjs   # 每只小怪的特色招式 / 特性、每张图的房间规则：数据、逐个触发、地图里真的出现
run mobile    node test/mobile.mjs
run mobilef   node test/mobile_fighter.mjs   # 格斗家手机操作：4 个转职的按键布局 / 状态键、空中 C、蹲伏、前踢、鹰踏、跑攻中 X、装填角标、风雷能量条
run botrun    node test/botrun.mjs lorien:3:0:sword,lorien_deep:4:0:gun,dark_woods:6:0:mage,dark_woods_deep:8:0:sword,thunder_ruins:10:0:gun,venom_ruins:11:0:mage,graca:14:0:sword,blazing_graca:16:0:gun,frozen_woods:12:0:mage,dark_thunder:19:0:sword,dragon_tower:15:0:gun,puppet_hall:16:0:mage,golem_tower:17:0:sword,dark_corridor:19:0:gun,lord_palace:21:0:mage,floating_castle:22:0:sword
run serverapi node server/test/api.mjs
run restore   node --disable-warning=ExperimentalWarning server/test/restore.mjs
run arenasrv  node --disable-warning=ExperimentalWarning server/test/arena.mjs
run adminsrv  node --disable-warning=ExperimentalWarning server/test/admin.mjs
run adminui   node test/admin_console.mjs
run netacct   node test/net_account.mjs
run liveupd   node test/liveupdate.mjs
# 社交组、联机组后续的测试加在这里
run svcapi    node test/svc_api.mjs
run svcplay   node test/svc_play.mjs
run svcguildapi node test/svc_guild_api.mjs
run svcguild  node test/svc_guild.mjs
run offflow   env OFFLINE=1 node test/flow.mjs   # 离线单文件也走一遍全流程（其他测试默认都用网页版）
# 联机（本机临时服务端 + 2~3 个无头页面，测完即关）
run mptown    node test/mp_town.mjs
run mpcoop    node test/mp_coop.mjs 2
run mpfighter node test/mp_fighter.mjs   # 组队：柔道家队员抓 / 扔主机的怪（抓倒地、多抓、throwArc 落点一致）、格斗家状态同步到影子、念气罩、一起通关
run mpdrop    node test/mp_coop_drop.mjs
run mpduel    node test/mp_duel.mjs
run duellag   env MAXMS=33 node test/mp_duel_lag.mjs 4 0,120   # 决斗：对方按键到自己出招（本地模拟，往返 120ms 下 ≤ 33ms）、不重播、位置一致
run arena     node test/arena.mjs
run mpmore    node test/mp_coop_more.mjs
run power     node test/power_station.mjs   # 能源中心：锅炉压力 / 传送带 / 起重机电闸 / 两个领主的招牌机制 / 地图机关任务
run mapid     node test/map_identity.mjs   # 新区域的图：规则独一份、怪不共用、招式不重样
run mptraits  node test/mp_traits.mjs   # 组队：小怪特性 / 房间规则两边一致
run mpfeel    env ASSERT=1 node test/mp_duel_feel.mjs   # 联机决斗手感：连招在两边画面里一致、不回拉
run mpbossprim node test/mp_bossprims.mjs   # 组队：新原语的 hook / 机制镜像两边一致、队员按自己的位置结算
run bosscoop  node test/boss.mjs graca,floating_castle,second_spine,darkcity_gate,skasa_nest,bilmark,arden,siroco_coffin coop   # 组队领主：8 个代表领主逐招 / 逐阶段，队员的预警 / 机制 / 钩子事件一一对应、队员挨打
run mpabyss   node test/mp_abyss.mjs   # 组队深渊：满级狂战士 + 冷却 ×0.34 打完两轮和三种深渊领主，两边不报错、每帧都画；队员逐招重播领主出招、会被打到；逐帧出错安全网
run raid_ui   node test/raid_ui.mjs
run mp_raid   node test/mp_raid.mjs
run srvraid   node --disable-warning=ExperimentalWarning server/test/raid.mjs
run mprestart node test/mp_restart.mjs
run findfriend node test/findfriend.mjs
run partyhud  node test/mp_party_hud.mjs
run inspect   node test/inspect.mjs
echo; cat $LOG/summary.txt
finish
