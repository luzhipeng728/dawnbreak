# 文档索引

按"你要做什么"找文档。**现行**＝描述现在的代码怎么工作，改代码时要同步维护；**过程记录**＝某次任务的规划、审计或交接，写完后一般不再更新，当历史背景看，以代码和现行文档为准。

脚本怎么找：[`SCRIPTS.md`](SCRIPTS.md)（所有构建 / 测试 / 美术 / 运维脚本，按用途分类，自动生成）。

## 1. 先读这几份（上手）

| 文档 | 状态 | 内容 |
|---|---|---|
| [`../README.md`](../README.md) | 现行 | 项目介绍、快速开始、架构图、测试与部署命令、"想加点东西"对照表 |
| [`../CLAUDE.md`](../CLAUDE.md) | 现行 | 给 AI 助手和新同事的项目地图：目录、常用命令、必须遵守的约定 |
| [`ARCHITECTURE.md`](ARCHITECTURE.md) | 现行 | 构建方式、模块划分、全局作用域约定、调试参数 |
| [`PLAYBOOK.md`](PLAYBOOK.md) | 现行 | 做事手册：常用命令、新增各类内容的步骤、踩过的坑 |
| [`PLAYER_GUIDE.md`](PLAYER_GUIDE.md) | 现行 | 游玩指南（键位、玩法） |

## 2. 战斗、职业与技能

| 文档 | 状态 | 内容 |
|---|---|---|
| [`COMBAT.md`](COMBAT.md) | 现行 | 战斗机制、新增技能 / 转职 / 动作帧的方法 |
| [`COMBAT_JUGGLE.md`](COMBAT_JUGGLE.md) | 现行 | 浮空、倒地、受身（刷图与决斗共用）；刷图一级 / 二级保护、打地 / 扣地规则（§5） |
| [`BASIC_ATTACK_SOURCES_gun.md`](BASIC_ATTACK_SOURCES_gun.md) | 现行 | 神枪手普攻联网考据（namu.wiki 原文引用）：武器发数 / 拔枪 / 后摇 / 空中反冲，漫游无体术普攻，滑铲跑攻 |
| [`BASIC_ATTACK_SOURCES_sword_fighter.md`](BASIC_ATTACK_SOURCES_sword_fighter.md) | 调研记录 | 鬼剑士 / 格斗家普攻的联网查证（namu.wiki 原文 + URL）：武器排序、阿修罗独立攻击、里·鬼剑术段数；未找到的项目（issue #3） |
| [`ANIMATION.md`](ANIMATION.md) | 现行 | 动作手感（跑动 / 攻击）的调整依据 |
| [`JOB_VISUALS.md`](JOB_VISUALS.md) | 现行 | 转职外观：常驻外观与状态特效（运行时覆盖层） |
| [`PVP.md`](PVP.md) | 现行 | 决斗场平衡：公正决斗、伤害修正、职业修正 |
| [`PVP_HITSTUN.md`](PVP_HITSTUN.md) | 现行 | 平 A 与对敌僵直对照官方：原地平 A、武器停顿 / 僵直、狂战士、剑影 / 小魔女决斗数值、各职业实测秒数，标明官方数字 / 本作自定 |
| [`OFFICIAL_FRAMES.md`](OFFICIAL_FRAMES.md) | 现行 | **官方录像逐帧数据**：普攻、后跳、跳跃、浮空、起手技的出手 / 间隔 / 收招，决斗攻速怎么换算，怎么用脚本验收 |
| [`HIT_FEEL.md`](HIT_FEEL.md) | 现行 | 打击感：命中当帧的受击姿势、刀口 / 血、镜头、重击停顿、命中音、K.O. 定格，以及特效上限的规矩 |
| [`SKILL_FLOW.md`](SKILL_FLOW.md) | 现行 | 技能连贯：每招都有动作、不吞键、搓招判定、蓄力 / 抓取后摇取消、命中后能走能跳；量到的前后对比和官方依据 |
| [`ULTIMATE.md`](ULTIMATE.md) | 现行 | 大招（觉醒）的灯光、镜头、最后一击、插图分档；新写觉醒时要注意什么 |
| [`COMBO_LAB.md`](COMBO_LAB.md) | 现行 | 连招练习：59 套连招、断在哪一步 / 早晚多少的判定、难度怎么量 |
| [`DUEL_AI.md`](DUEL_AI.md) | 现行 | 决斗电脑怎么照连招表打、难度表；打完的回顾怎么数；每一招怎么躲是怎么量的 |
| [`TOWER.md`](TOWER.md) | 现行 | 闯塔：15 层单挑、五种电脑打法、三条规则、难度怎么量出来的 |
| [`SKILL_EVO.md`](SKILL_EVO.md) | 现行 | 技能进化：每个转职 6 招各两种形态二选一，效果怎么写、飞出去的怎么算、怎么量 |
| [`FATE.md`](FATE.md) | 现行 | 命运抉择：20 层随机爬塔，三选一的牌、混学技能、伤害怎么算、难度怎么量、怎么加命格 / 遗物 / 地图 |
| [`SKILL_UI.md`](SKILL_UI.md) | 现行 | 技能和决斗界面：冷却 / 缺蓝提示、连击伤害、保护条、决斗上方头像血条、技能窗标签和时间条，以及技能实测表怎么重新生成 |
| [`ITERATE_5.md`](ITERATE_5.md) | 过程记录 | 第一批连续 5 轮优化的计划、每轮规范、红线和记录（已全部上线；规范仍在用） |
| [`ITERATE_B.md`](ITERATE_B.md) | 过程记录 | 第二批 5 轮优化：满级 70、新地图不照抄的规矩、每轮记录 |
| [`ITERATE_LOG.md`](ITERATE_LOG.md) | 现行 | **迭代总账**：每一轮最终做了什么，定新方向前先查，防止重复 |
| [`ITERATE_C.md`](ITERATE_C.md) | 过程记录 | 第三批 4 轮优化：声音、打开速度、怪物图鉴、决斗电脑，每轮记录 |
| [`ITERATE_D.md`](ITERATE_D.md) | 进行中 | 第四批 10 轮优化：每轮开头自己找方向、每轮记录 |
| [`PVP_COMBO_SOURCES.md`](PVP_COMBO_SOURCES.md) | 现行 | 决斗连招考据：官方 / 社区资料、和本作的差距、67 套连招回归用例（`test/data/pk_combos.json`）的来源 |
| [`dnf_reference.md`](dnf_reference.md) | 参考 | DNF 玩法机制参考（只描述机制，名称与美术须原创） |
| [`skills/`](skills) | 现行 | 每个职业 / 转职的官方技能规格（`<职业>.json` 供 `skillaudit --compare` 对比，`*_final.md` 为逐项对照） |
| [`SKILLS_OFFICIAL_*.md`](SKILLS_OFFICIAL_common.md) · [`SKILL_ALIGN_FINAL.md`](SKILL_ALIGN_FINAL.md) | 过程记录 | 各职业技能对齐官方的调研与要求（common / sword / gun / mage / fighter / priest） |
| [`BASIC_ATTACK_SOURCES_mage.md`](BASIC_ATTACK_SOURCES_mage.md) | 过程记录 | 魔法师普攻对齐（issue #3）：武器类型 / 战斗法师 / 天击龙牙霸体 / 魔道学者等的网页出处（URL + 原文）和未查到的项 |
| [`CLASS_PLAN_FIGHTER.md`](CLASS_PLAN_FIGHTER.md) · [`CLASS_PLAN_PRIEST.md`](CLASS_PLAN_PRIEST.md) | 过程记录 | 新增一个职业的完整做法：接入点、任务拆分、美术（格斗家是范例） |
| [`FIGHTER_ART_SAMPLES.md`](FIGHTER_ART_SAMPLES.md) · [`PRIEST_ART.md`](PRIEST_ART.md) · [`FIGHTER_GEAR_AUDIT.md`](FIGHTER_GEAR_AUDIT.md) | 过程记录 | 格斗家 / 圣职者的原装美术与装备审计 |
| [`BASIC_ATTACK_SOURCES_priest.md`](BASIC_ATTACK_SOURCES_priest.md) | 过程记录 | 圣职者（男）普攻 / 武器 / 空斩打的官方出处（namu 原文引用）和查不到的部分，issue #3 |
| [`BASIC_ATTACK_SOURCES_frames.md`](BASIC_ATTACK_SOURCES_frames.md) | 调研记录 | 普攻 / 天击 / 空斩打的帧数据、判定框 px、硬直数值查证（namu 경직页原文、PVF 教程 ani 格式、DFO fandom、GitHub）；结论：无可用硬数字，src 未改，附未找到清单（issue #3） |
| [`HANDOFF_PRIEST.md`](HANDOFF_PRIEST.md) | 已作废 | 文件内已声明作废，以 `CLASS_PLAN_PRIEST.md` 为准 |

## 3. 装备、商城与经济

| 文档 | 状态 | 内容 |
|---|---|---|
| [`GEAR.md`](GEAR.md) | 现行 | 装备深化：增幅、锻造、附魔、套装、图鉴 |
| [`GEAR_PLAN_60.md`](GEAR_PLAN_60.md) | 过程记录 | 装备 2.0 蓝图（满级 60） |
| [`SHOP.md`](SHOP.md) | 现行 | 商城与礼包设计 |
| [`SOCIAL.md`](SOCIAL.md) | 现行 | 社交与经济服务：拍卖行、邮件、排行榜、公告、签到、后台、公会、成就 |

## 4. 世界、区域与领主

| 文档 | 状态 | 内容 |
|---|---|---|
| [`CONTENT_GUIDE.md`](CONTENT_GUIDE.md) | 现行 | 新增城镇、场景、NPC、地下城门 |
| [`REGION_PIPELINE.md`](REGION_PIPELINE.md) | 现行 | 区域生产线：写 spec → 跑美术命令 → 跑测试 → 审图 |
| [`MONSTER_TRAITS.md`](MONSTER_TRAITS.md) | 现行 | 小怪与地图特色：每种怪的招牌招式 / 特性、每张图的房间规则，标明有来源 / 原创；数据 [`data/monster_traits.json`](data/monster_traits.json) 生成游戏用的 `identity.js` |
| [`LOADING.md`](LOADING.md) | 现行 | 打开速度：素材分包、图标边玩边下、进度条；前后数字、写代码要注意什么、怎么验 |
| [`SOUND.md`](SOUND.md) | 现行 | 声音：每张图的曲子、怪物叫声和台词、环境声；怎么加、怎么验、来源 |
| [`BESTIARY.md`](BESTIARY.md) | 现行 | 怪物图鉴：新怪卡片、倒下说明、星和奖励；说明文字怎么写、顺手修的规则、已知出入 |
| [`BOSS_SPEC.md`](BOSS_SPEC.md) | 现行 | 领主 spec 写法与原语速查 |
| [`BOSS_PLAN.md`](BOSS_PLAN.md) · [`boss_inventory.json`](boss_inventory.json) | 过程记录 | 领主差异化规划与盘点数据（`tools/boss_inventory.mjs` 生成） |
| [`RAID_PLAN.md`](RAID_PLAN.md) | 过程记录 | 团本规划（文件内标明了已接入与待实现的部分） |
| [`RAID_SIROCO.md`](RAID_SIROCO.md) | 现行 | 团本 · 无形之希洛克：官方规则对照、两人版取舍、分歧项与来源、实现进度（P0~P4） |
| [`RAID_ANTON.md`](RAID_ANTON.md) | 现行 | 团本 · 安徒恩攻坚战（Neo 版）：流程、精英对应、来源 / 存疑 / 原创标注、奖励 |
| [`RAID_OZMA.md`](RAID_OZMA.md) | 现行 | 团本 · 奥兹玛攻坚战：节点图（三区域 / 功能图 / 倒计时 / 锁血）、理智与混沌、精英与领主机制、融合装备，来源 / 存疑 / 原创标注 |
| [`HANDOFF_RAID_REDESIGN.md`](HANDOFF_RAID_REDESIGN.md) | 交接 | 团本重设计（多队 / 精英 / 安徒恩 / 奥兹玛）进度、未完成项（美术、部署、线上验证）与下一步 |
| [`RAID_FRAMEWORK.md`](RAID_FRAMEWORK.md) | 现行 | 团本框架：多队模型、精英原语、通用机制、新增团本的注册流程 |
| [`POWER_STATION.md`](POWER_STATION.md) | 现行 | 能源中心（Lv61~70）：锅炉压力 / 传送带 / 正负极 / 虚无之眼规则的数值、怪和领主、官方依据与存疑 |
| [`REGION_HANDOFF.md`](REGION_HANDOFF.md) | 过程记录 | 海上列车 / 时空之门区域交接（已完成） |

## 5. 美术

| 文档 | 状态 | 内容 |
|---|---|---|
| [`ART_PIPELINE.md`](ART_PIPELINE.md) | 现行 | AI 美术流水线（gpt-image）：提示词模板、每个工具的命令、踩过的坑 |
| [`ASSET_AUDIT.md`](ASSET_AUDIT.md) | 过程记录 | 素材盘点与瘦身（`tools/asset_audit.mjs`） |
| [`img/`](img) | — | README 与文档用到的配图 |

## 6. 联机、性能与终端

| 文档 | 状态 | 内容 |
|---|---|---|
| [`NETWORK.md`](NETWORK.md) | 现行 | 联机设计：账号、云存档、同屏、组队、PK |
| [`PERF.md`](PERF.md) | 现行 | 性能与卡顿排查（帧率 / 网络 / 服务端） |
| [`MOBILE.md`](MOBILE.md) | 现行 | 手机触屏操作 |
| [`GAMEPAD.md`](GAMEPAD.md) | 现行 | 手柄：默认按键、窗口里怎么用、写新窗口时怎么让手柄能选到 |
| [`MID_CURVE.md`](MID_CURVE.md) | 现行 | 中段曲线：怪物等级跟着人走、各难度抬一档、强化怪亮招，前后实测和官方依据 |
| [`NEWBIE.md`](NEWBIE.md) | 现行 | 新手引导：开场小剧情、情境提示、自动学技能、好装备卡片、菜单按等级出现 |
| [`../server/deploy/DEPLOY.md`](../server/deploy/DEPLOY.md) | 现行 | 服务端部署（systemd、反向代理） |

## 写文档的约定

- 新增系统或流程：在上表对应分类加一行，并写明状态（现行 / 过程记录）。
- 过程记录类文档开头写日期；被取代时在开头加一句"已被 X 取代"，不要删。
- 新增脚本：文件最前面写一行说明，然后 `node tools/gen_scripts_index.mjs` 更新 [`SCRIPTS.md`](SCRIPTS.md)。
