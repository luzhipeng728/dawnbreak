# 怪物与地图特色设计（MONSTER_TRAITS）

状态：**已实现（2026-12-15）**。本文是设计说明，数据版见 [data/monster_traits.json](data/monster_traits.json)（结构：primitives / dungeons / monsters），游戏里实际用的是由它生成的 `src/content/monsters/identity.js`。

## 怎么改

1. 改 `docs/data/monster_traits.json`（某只怪的招式 / 特性、某张图的规则 / 怪表），需要的话改 `tools/gen_identity.mjs` 里的标题 `TITLE`、外观 `LOOK`、参数换算 `FIX` / `TRAIT`。
2. `node tools/gen_identity.mjs`（有没处理的参数会列出来并以 1 退出）→ `node build.mjs --offline`。
3. `node test/mon_traits.mjs`（`ONLY=怪或图` 只测一个，`V=1` 显示每项），联机部分 `node test/mp_traits.mjs [规则]`。

| 代码 | 内容 |
|---|---|
| `src/game/mon_traits.js` | 特性 `MS_TRAIT_HOOKS`（分裂、残骸重组、侧闪、持盾、光环、连线、伪装、残血变化、号令、弱点、受击留毒 / 冲击 / 召唤、成长、同伴死亡反应）、新招式（后撤射击、控线、偷钱、钻地、复活、连线、滚石 / 弹射）、小物件外观、`applyMonIdentity` 装配 |
| `src/game/room_rules.js` | 15 类房间规则 `ROOM_RULES`：cover 掩体 · dark 黑暗与火盆 · hazard 危险区 · flow 阵风 · ambush 伏击 · faction 内讧 · chain 连线 · timer 波次 · curse 诅咒 · order 顺序 · gravity 牵引 · shell 护壳 · shadow 影子 · ward 法阵 · sealGate 封印门 |
| `src/game/room_rules_power.js` | 能源中心的两类规则：boiler 锅炉压力 · belt 传送带，以及起重机电闸、燃烧的皮兹塌缩（[`POWER_STATION.md`](POWER_STATION.md)） |
| `src/game/room_rules_grid.js` | 能源中心（下）的两类规则：polar 正负极 · gaze 虚无之眼；新招 pwBombrun / pwRod / pwVeil / pwFuse，特性 pwGround / pwVeil / pwOneShot / pwStalk / pwWard；`frontShield` 加 `plain: true` 就不画盾（壳硬的怪） |
| `src/content/monsters/identity.js` | 生成物，不手改 |

约定：规则只在普通 / 精英房生效，领主房不加；环境伤害也打怪（把怪引进圈里是正经打法）；摆设（掩体、火盆、棺材）不算怪，清房、机器人、自动瞄准都不管它；衍生怪（分裂、复活、召唤出来的）不掉落，也不再衍生。组队：主机刷怪和改怪的状态，预警和伤害各端自己跑、谁挨打谁结算，事件用 `rrNet` / `msNetEv` 同步。

**和设计稿不一样的地方**：
- 比尔马克、悲鸣洞穴每个房间本来就有手写机制（`content/regions/ancient_rooms.js`），不再叠一层通用规则；法阵规则改放到天帷禁地。
- 护壳（shell）不是完全挡伤害，而是吸收 70%，打碎后几秒内受到的伤害更高。法阵里的怪也不是无敌，是只受 15% 伤害。
- 胆小哥布林平时见人就跑，被追到身边会偷一把钱再跑；其余偷钱只给设计稿里的盗贼类。偷的是身上的金币，打倒它拿回 1.5 倍，衍生怪不偷。
- 领主（有自己机制套件的）一律不动；老怪保留原来的精灵和没冲突的老招，换掉的是设计稿点名要换的。
- 路线分支（pathVariants）没有做。
- 四张只有准备房和领主房的团本图（幻影之城、无欲之棺：忘却、阴影之棺、安徒恩的心脏 5，`tools/gen_identity.mjs` 的 `LORD_ONLY`）没有能跑规则的房间，不配规则。
- 顺序规则里 1 秒内打掉多个标记都算对，是给范围技能留的余地。

**异常状态的上限**（普通怪给玩家的）：眩晕、冰冻、睡眠、定身、石化这类硬控最长 1.2 秒，解除后 1.5 秒内不再吃第二个；领主机制里写了 `force` 的照原来。以前怪物的异常大多被受击后那 0.2 秒保护挡掉，等于没有；现在会真正生效。

**奖励**：分裂、复活、召来的怪和摆设都不给经验、金币、掉落，也不计任务和击杀数。

目标：每个地下城一个进第一房间就能看出的招牌（rule），每种怪一个招牌行为（signature），同一张图里没有技能集合相同的怪，全游戏同一技能集合不超过 3 种怪。
标注约定：**有来源** = 设计员读到该页且页面支持该事实；**无来源（原创设计）** = 本作自设。

## 格兰之森 / 雷鸣废墟 / 营地等旧区

### 洛兰（lorien）

- 地图招牌：哥布林营地：木栅栏挡住投石，近战先砸栏再冲（无来源（原创设计））
- 规则：`{"use":"roomRule","kind":"cover","count":3,"hp":2,"blocks":"projectile","rebuild":false}`；配合：投掷哥布林躲栅栏后丢石头，玩家要拆栏或绕行；哥布林近战顶上
- 有来源：洛兰是哥布林占据的新手森林，怪物为哥布林与投掷哥布林，领主为投掷哥布林 <https://www.mingdnf.com/wiki/book/dxc_1.html>
- 无来源（原创设计）：原创：原创：洛兰地图招牌为 cover 木栅栏，官方只列出哥布林与投掷哥布林

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| goblin | 哥布林 | 有来源：哥布林按十夫长命令进行火属性自爆 <https://dnf.52pk.com/zl/730046.shtml> | 被十夫长点名后全身变黄、1s 后自爆；平时只是钝器砸 | swipe+explode |
| goblinThrower | 投掷哥布林 | 有来源：投掷哥布林背竹篓扔石头（后撤为原创） <https://baike.baidu.com/item/%E5%93%A5%E5%B8%83%E6%9E%97/8456947> | 丢一块石头就边退边躲到远处，被追到墙角才近身 | retreatShot |

### 洛兰深处（lorien_deep）

- 地图招牌：牛头怪巢穴外围：哥布林吹号增援，不清完也会涌来（无来源（原创设计））
- 规则：`{"use":"roomRule","kind":"timer","waves":3,"interval":16,"escalate":"count","clearGate":false}`；配合：十夫长吹号后增援波次变多，催促玩家先杀十夫长以停掉下一波
- 有来源：洛兰深处栖息牛头怪，哥布林仗着牛头怪的力量横行；怪物为哥布林、投掷哥布林 <https://www.mingdnf.com/wiki/book/dxc_1.html>
- 无来源（原创设计）：原创：原创：timer 增援波次（官方无）

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| goblin | 哥布林 | 有来源：哥布林按十夫长命令进行火属性自爆 <https://dnf.52pk.com/zl/730046.shtml> | 被十夫长点名后全身变黄、1s 后自爆；平时只是钝器砸 | swipe+explode |
| goblinThrower | 投掷哥布林 | 有来源：投掷哥布林背竹篓扔石头（后撤为原创） <https://baike.baidu.com/item/%E5%93%A5%E5%B8%83%E6%9E%97/8456947> | 丢一块石头就边退边躲到远处，被追到墙角才近身 | retreatShot |
| goblinCaptain | 哥布林十夫长 | 有来源：十夫长剑击暴击3倍、给予哥布林自爆命令 <https://dnf.52pk.com/zl/730274.shtml> | 吹号：范围内哥布林变黄自爆，自己周围的怪加速；暴击 3 倍的剑 | swipe+buff |

### 幽暗密林（dark_woods）

- 地图招牌：幽暗密林：只有玩家周围一圈亮，火球和灯笼是光源（无来源（原创设计））
- 规则：`{"use":"roomRule","kind":"dark","radius":180,"lamps":3,"lampHp":2,"relight":false}`；配合：赤哥布林的火球落地短暂照亮，青哥布林冰锥无光，黑暗中十夫长的号令靠黄色自爆光识别
- 有来源：幽暗密林怪物含哥布林、投掷哥布林、胆小哥布林、牛头兵、赤/青哥布林、十夫长，领主牛头巨兽 <https://www.mingdnf.com/wiki/book/dxc_2.html>
- 无来源（原创设计）：原创：原创：dark 暗林（官方无此机制，仅借“密林”主题）

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| goblin | 哥布林 | 有来源：哥布林按十夫长命令进行火属性自爆 <https://dnf.52pk.com/zl/730046.shtml> | 被十夫长点名后全身变黄、1s 后自爆；平时只是钝器砸 | swipe+explode |
| goblinThrower | 投掷哥布林 | 有来源：投掷哥布林背竹篓扔石头（后撤为原创） <https://baike.baidu.com/item/%E5%93%A5%E5%B8%83%E6%9E%97/8456947> | 丢一块石头就边退边躲到远处，被追到墙角才近身 | retreatShot |
| goblinBlue | 青哥布林 | 有来源：青哥布林用带贯穿效果的水属性投掷物 <https://dnf.52pk.com/zl/730046.shtml> | 冰锥贯穿一整条线，被打中减速；原地站着投，不后撤 | shot |
| goblinRed | 赤哥布林 | 有来源：赤/火焰哥布林用火属性投掷物 <https://dnf.52pk.com/zl/730310.shtml> | 火球抛物线落地留一团火，会点燃地面油/草 | shot |
| goblinCaptain | 哥布林十夫长 | 有来源：十夫长剑击暴击3倍、给予哥布林自爆命令 <https://dnf.52pk.com/zl/730274.shtml> | 吹号：范围内哥布林变黄自爆，自己周围的怪加速；暴击 3 倍的剑 | swipe+buff |
| tauSoldier | 牛头兵 | 有来源：牛头兵霸体斧击，霸体+眩晕的角攻击 <https://dnf.52pk.com/zl/730046.shtml> | 霸体斧劈，角冲眩晕：先出红线再冲 | swipe+dash |

### 幽暗密林深处（dark_woods_deep）

- 地图招牌：树冠伏击：踩进新区域时猫妖从头顶树冠扑下（无来源（原创设计））
- 规则：`{"use":"roomRule","kind":"ambush","from":"ceiling","n":3,"trigger":"step","tell":0.8}`；配合：猫妖落下前有 0.8s 树叶抖动+落点阴影，落地后接跳咬；其他怪是伏击后的第二拨
- 有来源：幽暗密林深处以猫妖、十夫长、投掷十夫长、赤/青哥布林为主，领主库罗猫妖 <https://www.mingdnf.com/wiki/book/dxc_2.html>
- 无来源（原创设计）：原创：原创：ceiling ambush 猫妖树冠伏击

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| catDemon | 猫妖 | 有来源：猫妖2段爪/跳跃/跳咬（侧闪原创） <https://dnf.52pk.com/zl/730274.shtml> | 被攻击时会侧闪/闪到背后再反爪；猫扑落地后留 0.5s 破绽 | swipe+leap+sidestep |
| goblinThrower | 投掷哥布林 | 有来源：投掷哥布林背竹篓扔石头（后撤为原创） <https://baike.baidu.com/item/%E5%93%A5%E5%B8%83%E6%9E%97/8456947> | 丢一块石头就边退边躲到远处，被追到墙角才近身 | retreatShot |
| tauVanguard | 牛头先锋 | 有来源：牛头前锋锤击+突进 <https://dnf.52pk.com/zl/730310.shtml> | 冲锋带人撞墙：被撞到墙上额外眩晕 | swipe+dash |
| goblinCaptain | 哥布林十夫长 | 有来源：十夫长剑击暴击3倍、给予哥布林自爆命令 <https://dnf.52pk.com/zl/730274.shtml> | 吹号：范围内哥布林变黄自爆，自己周围的怪加速；暴击 3 倍的剑 | swipe+buff |

### 雷鸣废墟（thunder_ruins）

- 地图招牌：雷鸣废墟：天上落雷，地面先出黄圈再劈（无来源（原创设计））
- 规则：`{"use":"roomRule","kind":"hazard","zone":"lightning","every":7,"n":3,"r":55,"windup":1.1,"linger":1,"dmg":0.6,"track":false}`；配合：落雷也会劈怪；荧光猫妖与冰霜哥布林站在圈里会被劈；胆小哥布林偷钱逃跑会跑进落雷区
- 有来源：雷鸣废墟描述：大量哥布林充斥其中，远程攻击哥布林很令人生厌；领主落雷凯诺用雷攻击并命令哥布林自爆 <https://dnf.52pk.com/zl/730274.shtml>

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| catDemon | 猫妖 | 有来源：猫妖2段爪/跳跃/跳咬（侧闪原创） <https://dnf.52pk.com/zl/730274.shtml> | 被攻击时会侧闪/闪到背后再反爪；猫扑落地后留 0.5s 破绽 | swipe+leap+sidestep |
| catGlow | 荧光猫妖 | 有来源：荧光猫妖恢复附近同伴HP <https://dnf.52pk.com/zl/730274.shtml> | 治疗圈：绿圈蓄力 1.0s 缓慢愈合同伴，施放中霸体 | swipe+buff |
| goblinCoward | 胆小哥布林 | 有来源：胆小哥布林数值随房间内其他哥布林死亡下降（偷钱为原创） <https://baike.baidu.com/item/%E5%86%B0%E9%9C%9C%E5%B9%BD%E6%9A%97%E5%AF%86%E6%9E%97/4612216> | 手快偷钱就跑；越多同伴死，它越弱 | steal |
| goblinFrost | 冰霜哥布林 | 有来源：冰霜哥布林投掷冰锥和三重冰锥，三重前摇长 <https://baike.baidu.com/item/%E5%86%B0%E9%9C%9C%E5%B9%BD%E6%9A%97%E5%AF%86%E6%9E%97/4612216> | 三重冰锥：长前摇扇形 3 锥，命中冻结感；冰气护身减伤 | shot |
| tauBeast | 牛头巨兽 | 有来源：牛头巨兽眩晕咆哮 <https://dnf.52pk.com/zl/730310.shtml> | 咆哮震地眩晕圈：红圈预警 1.0s，圈内眩晕 | swipe+aoe |

### 猛毒雷鸣废墟（venom_ruins）

- 地图招牌：毒沼废墟：紫色毒沼长时间铺在地上，要边打边找干地（有来源参照）
- 规则：`{"use":"roomRule","kind":"hazard","zone":"poison","every":5,"n":4,"r":70,"windup":0.8,"linger":8,"dmg":0.25,"track":false}`；配合：毒爪猫妖受击喷毒雾叠加毒沼，玩家被迫逼它离开沼泽；荧光猫妖治疗圈可能放在沼泽里
- 有来源：猛毒雷鸣废墟地面的紫色沼泽有毒，中毒状态持续掉血 <https://dnf.52pk.com/zl/730284.shtml>

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| catVenom | 毒爪猫妖 | 有来源：灰色/库罗猫妖跳咬成功提升能力；毒猫王受击喷毒雾 <https://dnf.52pk.com/zl/730284.shtml> | 受击喷毒雾、跳咬成功后越咬越强（叠 3 层） | swipe+leap+pool |
| catDemon | 猫妖 | 有来源：猫妖2段爪/跳跃/跳咬（侧闪原创） <https://dnf.52pk.com/zl/730274.shtml> | 被攻击时会侧闪/闪到背后再反爪；猫扑落地后留 0.5s 破绽 | swipe+leap+sidestep |
| catGlow | 荧光猫妖 | 有来源：荧光猫妖恢复附近同伴HP <https://dnf.52pk.com/zl/730274.shtml> | 治疗圈：绿圈蓄力 1.0s 缓慢愈合同伴，施放中霸体 | swipe+buff |
| tauBeast | 牛头巨兽 | 有来源：牛头巨兽眩晕咆哮 <https://dnf.52pk.com/zl/730310.shtml> | 咆哮震地眩晕圈：红圈预警 1.0s，圈内眩晕 | swipe+aoe |

### 冰霜幽暗密林（frozen_woods）

- 地图招牌：冰壳密林：怪物周期性披冰壳，只有裂壳窗口能伤（无来源（原创设计））
- 规则：`{"use":"roomRule","kind":"shell","layers":2,"vulnerableEvery":9,"window":2.5}`；配合：壳破窗口 2.5s 内集火；牛头护卫的防御与壳叠加，要用抓取或绕背破盾，冰霜哥布林三重冰锥在窗口外放
- 有来源：冰霜幽暗密林以冰属性攻击为主，部分攻击有几率冰冻；怪物含青/冰霜哥布林、胆小哥布林、十夫长、荧光猫妖、牛头护卫 <https://baike.baidu.com/item/%E5%86%B0%E9%9C%9C%E5%B9%BD%E6%9A%97%E5%AF%86%E6%9E%97/4612216>

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| goblinFrost | 冰霜哥布林 | 有来源：冰霜哥布林投掷冰锥和三重冰锥，三重前摇长 <https://baike.baidu.com/item/%E5%86%B0%E9%9C%9C%E5%B9%BD%E6%9A%97%E5%AF%86%E6%9E%97/4612216> | 三重冰锥：长前摇扇形 3 锥，命中冻结感；冰气护身减伤 | shot |
| tauGuard | 牛头护卫 | 有来源：牛头护卫防御模式物理攻击不僵直，抓取/魔法可解除 <https://baike.baidu.com/item/%E5%86%B0%E9%9C%9C%E5%B9%BD%E6%9A%97%E5%AF%86%E6%9E%97/4612216> | 举盾正面免伤，绕背/抓取才破 | swipe+guard+frontShield |
| catGlow | 荧光猫妖 | 有来源：荧光猫妖恢复附近同伴HP <https://dnf.52pk.com/zl/730274.shtml> | 治疗圈：绿圈蓄力 1.0s 缓慢愈合同伴，施放中霸体 | swipe+buff |
| goblinBlue | 青哥布林 | 有来源：青哥布林用带贯穿效果的水属性投掷物 <https://dnf.52pk.com/zl/730046.shtml> | 冰锥贯穿一整条线，被打中减速；原地站着投，不后撤 | shot |

### 格拉卡（graca）

- 地图招牌：牛头营地大门：清完一拨后营门打开，牛头冲锋涌入（无来源（原创设计））
- 规则：`{"use":"roomRule","kind":"ambush","from":"door","n":3,"trigger":"clear","tell":1}`；配合：清空后 1.0s 营门红光，牛头先锋/士兵按 dash 线冲入，玩家可站位让冲锋撞墙眩晕
- 有来源：格拉卡怪物含牛头兵、牛头前锋、牛头守卫、巨牛战士，领主牛头王萨乌塔 <https://dnf.52pk.com/zl/730310.shtml>
- 无来源（原创设计）：原创：原创：营门 ambush trigger clear

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| tauSoldier | 牛头兵 | 有来源：牛头兵霸体斧击，霸体+眩晕的角攻击 <https://dnf.52pk.com/zl/730046.shtml> | 霸体斧劈，角冲眩晕：先出红线再冲 | swipe+dash |
| tauVanguard | 牛头先锋 | 有来源：牛头前锋锤击+突进 <https://dnf.52pk.com/zl/730310.shtml> | 冲锋带人撞墙：被撞到墙上额外眩晕 | swipe+dash |
| tauGuard | 牛头护卫 | 有来源：牛头护卫防御模式物理攻击不僵直，抓取/魔法可解除 <https://baike.baidu.com/item/%E5%86%B0%E9%9C%9C%E5%B9%BD%E6%9A%97%E5%AF%86%E6%9E%97/4612216> | 举盾正面免伤，绕背/抓取才破 | swipe+guard+frontShield |
| tauBeast | 牛头巨兽 | 有来源：牛头巨兽眩晕咆哮 <https://dnf.52pk.com/zl/730310.shtml> | 咆哮震地眩晕圈：红圈预警 1.0s，圈内眩晕 | swipe+aoe |
| goblinRed | 赤哥布林 | 有来源：赤/火焰哥布林用火属性投掷物 <https://dnf.52pk.com/zl/730310.shtml> | 火球抛物线落地留一团火，会点燃地面油/草 | shot |

### 烈焰格拉卡（blazing_graca）

- 地图招牌：烈焰草场：地上周期性燃起火堆，火球落点引燃（有来源参照）
- 规则：`{"use":"roomRule","kind":"hazard","zone":"fire","every":6,"n":3,"r":60,"windup":1,"linger":4,"dmg":0.5,"track":false}`；配合：赤哥布林弧形火球和自爆哥布林爆炸都会点燃地面火堆，连锁起大片火
- 有来源：烈焰格拉卡燃烧草堆会持续造成伤害，亚德炎带灼烧，远程火哥布林数量多 <https://baike.baidu.com/item/%E7%83%88%E7%84%B0%E6%A0%BC%E6%8B%89%E5%8D%A1/6862080>

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| goblinRed | 赤哥布林 | 有来源：赤/火焰哥布林用火属性投掷物 <https://dnf.52pk.com/zl/730310.shtml> | 火球抛物线落地留一团火，会点燃地面油/草 | shot |
| goblinBomber | 自爆哥布林 | 无来源（原创设计） | 冲向玩家的自爆球：近身 0.8s 红圈爆炸，死亡也爆；远处丢两颗火弹 | explode+shot |
| tauSoldier | 牛头兵 | 有来源：牛头兵霸体斧击，霸体+眩晕的角攻击 <https://dnf.52pk.com/zl/730046.shtml> | 霸体斧劈，角冲眩晕：先出红线再冲 | swipe+dash |
| tauBeast | 牛头巨兽 | 有来源：牛头巨兽眩晕咆哮 <https://dnf.52pk.com/zl/730310.shtml> | 咆哮震地眩晕圈：红圈预警 1.0s，圈内眩晕 | swipe+aoe |
| goblinCaptain | 哥布林十夫长 | 有来源：十夫长剑击暴击3倍、给予哥布林自爆命令 <https://dnf.52pk.com/zl/730274.shtml> | 吹号：范围内哥布林变黄自爆，自己周围的怪加速；暴击 3 倍的剑 | swipe+buff |

### 暗黑雷鸣废墟（dark_thunder）

- 地图招牌：尸沼诅咒：僵尸区叠诅咒，点灯才能清（无来源（原创设计））
- 规则：`{"use":"roomRule","kind":"curse","stack":1,"every":6,"max":4,"cleanse":"lamp"}`；配合：饥饿僵尸暗黑球致盲，卡尔扎克吸收 buff 变大；光属性灯台（原创摆放）是清层手段
- 有来源：暗黑雷鸣废墟是僵尸类不死系隐藏图，用光属性攻击事半功倍 <https://dnf.52pk.com/zl/731596.shtml>
- 无来源（原创设计）：原创：原创：curse cleanse lamp，僵尸区叠诅咒（官方只有光属性有效的描述）

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| zombie | 饥饿僵尸 | 有来源：饥饿僵尸投暗黑球致盲，直线、距离短（伪装原创） <https://dnf.52pk.com/zl/731596.shtml> | 伪装成地上尸体，走近才站起；暗黑球致盲一条直线 | swipe+shot+disguise |
| zombieRed | 卡尔扎克 | 有来源：卡尔扎克感应 buff 越多身体越大 <https://dnfcn.huijiwiki.com/wiki/%E5%8D%A1%E5%B0%94%E6%89%8E%E5%85%8B> | 身上 buff 越多越大越强：吃玩家 buff 变巨人；冲刺撕咬出血 | swipe+dash |
| plague | 普拉格 | 无来源（原创设计） | 腐臭光环：附近玩家减速；毒瓶 2 连抛 | shot+aura |
| catVenom | 毒爪猫妖 | 有来源：灰色/库罗猫妖跳咬成功提升能力；毒猫王受击喷毒雾 <https://dnf.52pk.com/zl/730284.shtml> | 受击喷毒雾、跳咬成功后越咬越强（叠 3 层） | swipe+leap+pool |

### 格兰之森深渊（abyss_gf）

- 地图招牌：深渊封印门：打碎封印之门，守护者按血量段现身，门破后深渊怪登场（有来源参照）
- 规则：`{"use":"roomRule","kind":"sealGate","doorHp":12,"guardianAt":[0.66,0.33],"guardianN":2,"guardianKind":"zombieRed","boss":"abyssPillar"}`；配合：门周围小怪 mob 表加上深渊级怪物（权重0由机制放出）；门不破不放大怪，玩家控制节奏；自定义 kind 参数：doorHp 门 HP，guardianAt 门血量比例降到此值时出 guardianN 个守护者，前摇为门体红光 1.0s
- 有来源：深渊派对：破坏地图内的封印之门，封印之门HP下降到一定值时堕落守护者出现守护，门破后深渊级怪物登场 <http://dnf.qq.com/book2011/gdc/10023/10037/37.shtml>
- 无来源（原创设计）：原创：原创：sealGate 为自拟 roomRule（封印门/守护者出处见上），doorHp 12 / guardianAt [0.66,0.33] 数值为原创

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| zombieRed | 卡尔扎克 | 有来源：卡尔扎克感应 buff 越多身体越大 <https://dnfcn.huijiwiki.com/wiki/%E5%8D%A1%E5%B0%94%E6%89%8E%E5%85%8B> | 身上 buff 越多越大越强：吃玩家 buff 变巨人；冲刺撕咬出血 | swipe+dash |
| plague | 普拉格 | 无来源（原创设计） | 腐臭光环：附近玩家减速；毒瓶 2 连抛 | shot+aura |
| tauBeast | 牛头巨兽 | 有来源：牛头巨兽眩晕咆哮 <https://dnf.52pk.com/zl/730310.shtml> | 咆哮震地眩晕圈：红圈预警 1.0s，圈内眩晕 | swipe+aoe |
| goblinBomber | 自爆哥布林 | 无来源（原创设计） | 冲向玩家的自爆球：近身 0.8s 红圈爆炸，死亡也爆；远处丢两颗火弹 | explode+shot |
| catVenom | 毒爪猫妖 | 有来源：灰色/库罗猫妖跳咬成功提升能力；毒猫王受击喷毒雾 <https://dnf.52pk.com/zl/730284.shtml> | 受击喷毒雾、跳咬成功后越咬越强（叠 3 层） | swipe+leap+pool |
| zombie | 饥饿僵尸 | 有来源：饥饿僵尸投暗黑球致盲，直线、距离短（伪装原创） <https://dnf.52pk.com/zl/731596.shtml> | 伪装成地上尸体，走近才站起；暗黑球致盲一条直线 | swipe+shot+disguise |

### 本组未进入任何怪物表的种类（精英 / 备用）

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| golemMaster | 石巨人操纵师 | 有来源：地刺红圈；杀操控师石巨人变灵魂（kind stoneGolem 需工程师换成现有石巨人 id） <https://dnf.52pk.com/zl/733274.shtml> | 地刺红圈 + 拴着两只石魔像，杀了它魔像全崩 | aoe+tether |
| hughes | 雷环休斯 | 有来源：雷环休斯防御、牢笼、感电光屏障 <https://www.dnf.hk.cn/oiw/dungeons/47.html> | 牢笼困人 + 电环屏障；正面防御 | swipe+hold+aoe+frontShield |
| lucasClone | 鲁卡斯的分身 | 有来源：鲁卡斯分身防御/高速突刺/感电光屏障（电弧连线原创） <https://www.dnf.hk.cn/oiw/dungeons/46.html> | 分身之间拉电弧；高速突刺 + 近身电环 | dash+aoe+chain |
| dragonStatue | 龙之雕像 | 无来源（原创设计） | 静止的龙雕像，靠近 80px 揭开并喷一口电息 | cone+disguise |
| blackOctopus | 巨型黑章鱼 | 有来源：旋转连击、抱击、喷墨、受击召唤小章鱼（kind octopusSmall 需工程师改为现有小怪 id） <https://baike.baidu.com/item/%E7%AC%AC%E4%B8%80%E8%84%8A%E6%A4%8E/24144671> | 旋转连击 + 抱击(失明中毒) + 墨汁；受击常冒出小章鱼 | dash+grab+shot+summon |
| gardenerRul | 园丁鲁尔 | 有来源：园丁鲁尔猫妖系技能，冰霜幽暗密林版种悲鸣草 <https://dnf.52pk.com/zl/733304.shtml> | 随机种下悲鸣草；火属性攻击可点着它 | swipe+leap+plant |

## 天空之城 / 天帷巨兽等旧区

### 龙人之塔（dragon_tower）

- 地图招牌：进门第一间就有龙像：走过去会苏醒喷火，翼龙成群扑来（有来源参照）
- 规则：`{"use":"roomRule","kind":"ambush","from":"statue","n":2,"trigger":"step","tell":0.8}`；配合：龙像被踩到触发区时 0.8s 抖动后苏醒，喷火/冰扇面；翼龙与龙人趁乱夹击，建议先砸龙像
- 有来源：龙人之塔：走过龙的雕像时它会攻击你，建议优先解决；BOSS 房有火龙像与喷泉，打碎后喷泉会掉药 <https://dnf.52pk.com/zl/732110.shtml>
- 无来源（原创设计）：原创：龙像用 ambush(statue/step) 苏醒喷火冰扇面，参数 n=2 tell=0.8

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| wyvern | 翼龙 | 有来源：翼龙攻击前兆是扇动翅膀并伪霸体，一打就失效 <https://dnf.52pk.com/zl/732110.shtml> | 翼龙扇翅 0.8s 伪霸体后俯冲扑咬，任何一下命中就打断；成群时从多个纵深道依次扑来 | swipe+leap |
| wyvernBlue | 蓝翼龙 | 有来源：蓝翼龙与翼龙攻击方式基本一致，同样是伪霸体 <https://dnf.52pk.com/zl/732110.shtml> | 蓝翼龙更快，扇翅后贴地掠过一整条线并抓出血，撞墙会自己晕一下 | swipe+dash |
| dragonman | 龙人 | 有来源：龙人攻击速度慢得可以让他致命 <https://dnf.52pk.com/zl/732110.shtml> | 龙人挥治水大锤：锤落后沿身前打出一条冲击线，出手极慢，持续输出即可压死 | swipe+aoe |
| minius | 米尼乌斯 | 无来源（原创设计） | 蓝龙人米尼乌斯身带战吼光环：身边同伴攻击提升，先杀他再清场 | swipe+aura |

### 人偶玄关（puppet_hall）

- 地图招牌：一排排雕像之间牵着看得见的人偶丝线，杀一只会弹到另一只（无来源（原创设计））
- 规则：`{"use":"roomRule","kind":"chain","linkDist":240,"tick":0.6,"dmg":0.3}`；配合：人偶师把丝线连到附近怪物，线上玩家每 0.6s 受伤；杀掉一端断链，丝线闪烁 0.8s 才生效
- 有来源：人偶玄关：场景里耸立着无数与真人一样的石像，魔法师雕像绝不靠近只在远处蓄力 <https://dnf.52pk.com/zl/732006.shtml>
- 无来源（原创设计）：原创：人偶师丝线 chain 规则（linkDist 240，tick 0.6）

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| puppeteer | 污泥人偶师 | 有来源：污泥人偶师从脚下发地刺，脚下有红圈，后跳可避；离近还会用石头夹 <https://dnf.52pk.com/zl/732006.shtml> | 污泥人偶师在你脚下连续三处冒地刺，每处先有红圈 1.0s；贴身还会石头夹击 | swipe+aoe |
| puppeteerRock | 岩石人偶师 | 有来源：岩石人偶师的岩石攻击会令人石化，被群殴有危险 <https://dnf.52pk.com/zl/732006.shtml> | 岩石人偶师抛石后撤：被打中会石化 1.2s（连点解除），他自己边打边退 | retreatShot+aoe |
| puppeteerIce | 寒冰人偶师 沙杜 | 有来源：寒冰人偶师沙杜数量极少，好对付但不好找 <https://dnf.52pk.com/zl/732006.shtml> | 稀有寒冰人偶师沙杜：冰霜追踪弹 + 脚边留下冰面，冻结即被围殴 | shot+pool |
| minius | 米尼乌斯 | 无来源（原创设计） | 蓝龙人米尼乌斯身带战吼光环：身边同伴攻击提升，先杀他再清场 | swipe+aura |
| dragonman | 龙人 | 有来源：龙人攻击速度慢得可以让他致命 <https://dnf.52pk.com/zl/732110.shtml> | 龙人挥治水大锤：锤落后沿身前打出一条冲击线，出手极慢，持续输出即可压死 | swipe+aoe |

### 石巨人塔（golem_tower）

- 地图招牌：每个房间头顶符文编号，先杀操控师石巨人才会“变灵魂”（有来源参照）
- 规则：`{"use":"roomRule","kind":"order","n":2,"marks":"rune","penalty":"enrage"}`；配合：操控师（人偶师）符文 1，石巨人符文 2；先杀人偶师则石巨人失去护甲并进入灵魂态，反序击杀则其余石巨人狂暴 6s
- 有来源：石巨人塔：杀掉石巨人操控师后所有石巨人变为石巨人灵魂（防御降低），灵魂会自爆 <https://dnf.52pk.com/zl/733274.shtml>
- 有来源：石巨人塔：石巨人的霸体是伪霸体；泥土石巨人双手锤击发动时有霸体判定 <https://dnf.52pk.com/zl/733274.shtml>

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| golem | 泥土石巨人 | 无来源（原创设计） | 泥土石巨人被打碎后残骸 4s 内重新拼合（hp 40%），补刀残骸 3 下才能彻底击杀 | swipe+aoe+rebuild |
| golemBronze | 青铜石巨人 | 有来源：青铜石巨人举臂砸地致倒；操控师死后石巨人变灵魂 <https://dnf.52pk.com/zl/733274.shtml> | 青铜石巨人举臂砸地并蓄力冲撞，撞墙会晕；死亡化为灵魂小爆炸（官方：石巨人变灵魂自爆） | aoe+dash |
| puppeteer | 污泥人偶师 | 有来源：污泥人偶师从脚下发地刺，脚下有红圈，后跳可避；离近还会用石头夹 <https://dnf.52pk.com/zl/732006.shtml> | 污泥人偶师在你脚下连续三处冒地刺，每处先有红圈 1.0s；贴身还会石头夹击 | swipe+aoe |
| puppeteerRock | 岩石人偶师 | 有来源：岩石人偶师的岩石攻击会令人石化，被群殴有危险 <https://dnf.52pk.com/zl/732006.shtml> | 岩石人偶师抛石后撤：被打中会石化 1.2s（连点解除），他自己边打边退 | retreatShot+aoe |

### 黑暗玄廊（dark_corridor）

- 地图招牌：黑到只有脚边一圈亮，要先打吊灯杠杆，卡格偏偏专门来灭灯（有来源参照）
- 规则：`{"use":"roomRule","kind":"dark","radius":150,"lamps":3,"lampHp":2,"relight":true}`；配合：夜视镜卡格会去打灭灯笼并抛致盲弹；驱逐者伪装成雕像站在暗处，黑暗中近身才揭开
- 有来源：黑暗玄廊：灰暗房间里有杠杆开关控制吊灯，吊灯升起时命中率下降，小哥布林（夜视镜卡格）会来打灯 <https://dnf.52pk.com/zl/732030.shtml>
- 有来源：日服 闇の玄関：常暗的房间可敲开关明暗，暗时敌人 Stack 率上升，夜示镜卡格会去敲开关把灯关掉 <https://wikiwiki.jp/dnf/%E3%83%9E%E3%83%83%E3%83%97/%E5%A4%A9%E5%9F%8E/%E9%97%87%E3%81%AE%E7%8E%84%E9%96%A2>
- 无来源（原创设计）：原创：暗灯 dark 规则使用 relight=true，卡格 snuffLamp 特性

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| kargo | 卡格 | 有来源：卡格投飞镖，攻击对本身和其他单位均有伤害；日服有 3 连飞镖带毒（wikiwiki 闇の玄関） <https://dnf.52pk.com/zl/732030.shtml> | 卡格扇形三连飞镖（带毒）并边扔边退；飞镖也会误伤同伴 | swipe+retreatShot |
| kargoGoggle | 夜视镜卡格 | 有来源：夜视镜卡格在黑暗房间里活动，会去打熄机关灯；命中率下降（52pk 与日 wiki） <https://dnf.52pk.com/zl/732030.shtml> | 夜视镜卡格专门打灭灯笼（relight 被破坏），并对黑暗中的目标抛致盲弹 | shot |
| expeller | 驱逐者 | 有来源：驱逐者假扮成甲胄，被接近或攻击后露出本体，挥剑突刺，受伤依头手脚顺序破坏 <https://dnf.52pk.com/zl/732030.shtml> | 驱逐者伪装成铠甲雕像，靠近 80 或被打才揭开并先手长距突刺；受伤依次崩头 / 手 / 脚 | swipe+dash+disguise |
| expellerAxe | 斧之驱逐者 | 有来源：斧之驱逐者挥斧时霸体、前冲突刺；日服：遭远程攻击时 HA 化 <https://dnf.52pk.com/zl/732030.shtml> | 斧之驱逐者挥斧旋风带霸体，被远程打中会立刻进入霸体（日服 HA 化） | aoe+dash |

### 城主宫殿（lord_palace）

- 地图招牌：金光大殿里怪物一波波“重来一遍”：龙、人偶、驱逐者轮番出场（有来源参照）
- 规则：`{"use":"roomRule","kind":"timer","waves":3,"interval":15,"escalate":"count","clearGate":false}`；配合：每 15s 刷下一波，依次是龙人塔的怪、人偶/石巨人、驱逐者；不清完也会推进，催促节奏
- 有来源：城主宫殿：怪物是把之前小怪“再来一遍”，不管怎么走都会遇到以前的小怪；领主房间固定在最上方 <https://dnf.52pk.com/zl/733278.shtml>
- 无来源（原创设计）：原创：用 timer 规则把“重来一遍”做成三波增援

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| minius | 米尼乌斯 | 无来源（原创设计） | 蓝龙人米尼乌斯身带战吼光环：身边同伴攻击提升，先杀他再清场 | swipe+aura |
| puppeteerRock | 岩石人偶师 | 有来源：岩石人偶师的岩石攻击会令人石化，被群殴有危险 <https://dnf.52pk.com/zl/732006.shtml> | 岩石人偶师抛石后撤：被打中会石化 1.2s（连点解除），他自己边打边退 | retreatShot+aoe |
| golemBronze | 青铜石巨人 | 有来源：青铜石巨人举臂砸地致倒；操控师死后石巨人变灵魂 <https://dnf.52pk.com/zl/733274.shtml> | 青铜石巨人举臂砸地并蓄力冲撞，撞墙会晕；死亡化为灵魂小爆炸（官方：石巨人变灵魂自爆） | aoe+dash |
| expeller | 驱逐者 | 有来源：驱逐者假扮成甲胄，被接近或攻击后露出本体，挥剑突刺，受伤依头手脚顺序破坏 <https://dnf.52pk.com/zl/732030.shtml> | 驱逐者伪装成铠甲雕像，靠近 80 或被打才揭开并先手长距突刺；受伤依次崩头 / 手 / 脚 | swipe+dash+disguise |
| expellerAxe | 斧之驱逐者 | 有来源：斧之驱逐者挥斧时霸体、前冲突刺；日服：遭远程攻击时 HA 化 <https://dnf.52pk.com/zl/732030.shtml> | 斧之驱逐者挥斧旋风带霸体，被远程打中会立刻进入霸体（日服 HA 化） | aoe+dash |
| wyvern | 翼龙 | 有来源：翼龙攻击前兆是扇动翅膀并伪霸体，一打就失效 <https://dnf.52pk.com/zl/732110.shtml> | 翼龙扇翅 0.8s 伪霸体后俯冲扑咬，任何一下命中就打断；成群时从多个纵深道依次扑来 | swipe+leap |
| puppeteer | 污泥人偶师 | 有来源：污泥人偶师从脚下发地刺，脚下有红圈，后跳可避；离近还会用石头夹 <https://dnf.52pk.com/zl/732006.shtml> | 污泥人偶师在你脚下连续三处冒地刺，每处先有红圈 1.0s；贴身还会石头夹击 | swipe+aoe |

### 悬空城（floating_castle）

- 地图招牌：无重力的悬空走廊：每隔一阵所有东西被牵向墙边，骑士举盾顶上来（无来源（原创设计））
- 规则：`{"use":"roomRule","kind":"gravity","pull":0.45,"period":12,"hold":2,"target":"walls"}`；配合：牵引向左右墙时骑士顶盾冲撞，靠墙者被卡在墙与盾之间；翼龙借气流俯冲
- 有来源：悬空城：侍剑骑兵拟装成甲胄，接近或受击露出本体并格挡、移动挥剑；亚德炎冰奈斯等四精灵常见 <https://baike.baidu.com/item/%E6%82%AC%E7%A9%BA%E5%9F%8E/9849013>
- 有来源：悬空城第三图怪物会集体横冲（玩家刷图指南） <https://dnf.52pk.com/jingy/915606.shtml>
- 无来源（原创设计）：原创：悬空城的“无重力”用 gravity(target:walls) 规则表达（官方仅有“悬空城的无重力碎片”任务名）

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| knight | 侍剑骑兵 | 有来源：侍剑骑兵拟装成甲胄，接近或受击露出本体，格挡、移动挥剑 <https://baike.baidu.com/item/%E6%82%AC%E7%A9%BA%E5%9F%8E/9849013> | 侍剑骑兵举盾正面全挡，伪装成铠甲；绕背 / 抓取 / 重击破盾 | swipe+dash+disguise+frontShield |
| expeller | 驱逐者 | 有来源：驱逐者假扮成甲胄，被接近或攻击后露出本体，挥剑突刺，受伤依头手脚顺序破坏 <https://dnf.52pk.com/zl/732030.shtml> | 驱逐者伪装成铠甲雕像，靠近 80 或被打才揭开并先手长距突刺；受伤依次崩头 / 手 / 脚 | swipe+dash+disguise |
| wyvernBlue | 蓝翼龙 | 有来源：蓝翼龙与翼龙攻击方式基本一致，同样是伪霸体 <https://dnf.52pk.com/zl/732110.shtml> | 蓝翼龙更快，扇翅后贴地掠过一整条线并抓出血，撞墙会自己晕一下 | swipe+dash |
| kargo | 卡格 | 有来源：卡格投飞镖，攻击对本身和其他单位均有伤害；日服有 3 连飞镖带毒（wikiwiki 闇の玄関） <https://dnf.52pk.com/zl/732030.shtml> | 卡格扇形三连飞镖（带毒）并边扔边退；飞镖也会误伤同伴 | swipe+retreatShot |
| golemBronze | 青铜石巨人 | 有来源：青铜石巨人举臂砸地致倒；操控师死后石巨人变灵魂 <https://dnf.52pk.com/zl/733274.shtml> | 青铜石巨人举臂砸地并蓄力冲撞，撞墙会晕；死亡化为灵魂小爆炸（官方：石巨人变灵魂自爆） | aoe+dash |

### 神殿外围（temple_outskirts）

- 地图招牌：神殿石台与花瓶当掩体，信徒冲脸自爆，龙头炮隔着台子开火（无来源（原创设计））
- 规则：`{"use":"roomRule","kind":"cover","count":3,"hp":3,"blocks":"projectile","rebuild":false}`；配合：石台挡住龙头炮与神官飞刀；信徒自爆会炸掉石台，所以怪物也在抢掩体
- 有来源：神殿外围：GBL教信徒刀刃攻击、自杀并召唤章鱼系怪物；龙头炮发射远距离炮弹与中距离落下型炮弹 <https://dnf.52pk.com/zl/733292.shtml>
- 有来源：神殿外围场景有一人高的花瓶与台子上的球等建筑物（掉落材料） <https://dnf.52pk.com/zl/733292.shtml>
- 无来源（原创设计）：原创：cover(projectile) 把石台设计为挡远程的掩体

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| gblBeliever | GBL教信徒 | 有来源：信徒刀刃攻击，自杀并召唤章鱼系怪物 <https://dnf.52pk.com/zl/733292.shtml> | GBL教信徒近身刀砍，血少时抱住你自爆，爆后爬出一只小八爪 | swipe+explode |
| gblPriest | GBL教神官 | 有来源：神官投掷小刀，回复龙头炮系怪物的 HP <https://dnf.52pk.com/zl/737580.shtml> | GBL教神官边丢飞刀边后撤，周围光环为龙头炮回血 | swipe+retreatShot+aura |
| octopus | 章鱼怪 | 有来源：章鱼怪跳起来回旋攻击、吸附攻击 <https://dnf.52pk.com/zl/733292.shtml> | 章鱼怪原地回旋跳 + 吸附抱住（须连点挣脱），触手落点有圈 | leap+grab |
| dragonCannon | 龙头炮 | 有来源：龙头炮看不到你就不会攻击；远距炮弹加中距落下型炮弹 <https://dnf.52pk.com/zl/733304.shtml> | 龙头炮不动，只有看见你才开火：长直炮弹 + 抛物落弹，落点红圈 | shot |
| yaksha | 夜叉 | 有来源：夜叉霸体出血爪、混乱咆哮、血降速度上升 <https://dnf.52pk.com/zl/733292.shtml> | 夜叉霸体出爪（出血）+ 咆哮混乱圈 0.9s；血低于 40% 加速 40% | swipe+aoe |

### 树精丛林（treant_jungle）

- 地图招牌：地面藤蔓与花粉：站着不动 3 秒就被缠住，林间到处是黄圈（有来源参照）
- 规则：`{"use":"roomRule","kind":"hazard","zone":"thorn","every":7,"n":4,"r":56,"windup":1,"linger":5,"dmg":0.4,"track":false}`；配合：藤蔓圈周期性落在玩家附近；树精的木刺黄圈与之叠加，花粉混乱让人走进藤蔓
- 有来源：树精丛林：地上花粉导致混乱，花可被火属性烧毁；藤蔓草地站立超过 3 秒会被缠住无法移动 <https://dnf.52pk.com/zl/733304.shtml>
- 有来源：树精丛林：树精把手伸入地下后在脚下伸出木刺（黄圈提示，后跳可避）；被攻击会把手缩回，并吐出致盲种子 <https://dnf.52pk.com/zl/733304.shtml>

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| treant | 树精 | 有来源：树精手伸地下，脚下黄圈后木刺；被打会缩手，血低于40%加速 <https://dnf.52pk.com/zl/733304.shtml> | 树精把手插进地里不动，在你脚下 1.0s 黄圈后刺出木刺；被打就缩手 | swipe+aoe |
| treantDark | 树魔 | 有来源：树魔 HP 降低时短时无敌并回血、召唤产生混乱气体的花 <https://dnf.52pk.com/zl/733304.shtml> | 树魔极快低伤连拍，血低时无敌回血并种下一朵混乱花 | swipe+plant |
| flower | 混乱花 | 有来源：地上花的粉末导致混乱，花可被火属性攻击烧毁 <https://dnf.52pk.com/zl/733304.shtml> | 混乱花原地不动，持续散出花粉云令人混乱；怕火，被火击中即燃尽 | swipe+pool |
| octopus | 章鱼怪 | 有来源：章鱼怪跳起来回旋攻击、吸附攻击 <https://dnf.52pk.com/zl/733292.shtml> | 章鱼怪原地回旋跳 + 吸附抱住（须连点挣脱），触手落点有圈 | leap+grab |
| yaksha | 夜叉 | 有来源：夜叉霸体出血爪、混乱咆哮、血降速度上升 <https://dnf.52pk.com/zl/733292.shtml> | 夜叉霸体出爪（出血）+ 咆哮混乱圈 0.9s；血低于 40% 加速 40% | swipe+aoe |

### 炼狱（purgatory）

- 地图招牌：无光炼狱：祭坛前站久了诅咒叠层，要点亮祭坛才能净化（无来源（原创设计））
- 规则：`{"use":"roomRule","kind":"curse","stack":1,"every":5,"max":5,"cleanse":"altar"}`；配合：区域内每 5s 叠 1 层诅咒，满 5 层受罚；打碎祭坛（或站祭坛旁）清除；僵尸与夜叉在黑暗里逼人远离祭坛
- 有来源：炼狱：怪物以僵尸为主（暗属性，怕光），地图被花瓶祭坛隔开，打碎花瓶才会走出 BOSS；饥饿僵尸掷出暗黑目盲弹 <https://dnf.52pk.com/zl/737052.shtml>
- 无来源（原创设计）：原创：curse(altar) 规则（诅咒叠层，祭坛净化）

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| yaksha | 夜叉 | 有来源：夜叉霸体出血爪、混乱咆哮、血降速度上升 <https://dnf.52pk.com/zl/733292.shtml> | 夜叉霸体出爪（出血）+ 咆哮混乱圈 0.9s；血低于 40% 加速 40% | swipe+aoe |
| zombie | 饥饿僵尸 | 有来源：饥饿僵尸投暗黑球致盲，直线、距离短（伪装原创） <https://dnf.52pk.com/zl/731596.shtml> | 伪装成地上尸体，走近才站起；暗黑球致盲一条直线 | swipe+shot+disguise |
| gblBeliever | GBL教信徒 | 有来源：信徒刀刃攻击，自杀并召唤章鱼系怪物 <https://dnf.52pk.com/zl/733292.shtml> | GBL教信徒近身刀砍，血少时抱住你自爆，爆后爬出一只小八爪 | swipe+explode |
| gblShaman | GBL教祭司 | 有来源：祭司刀刃攻击并召唤暗属性瑟冥特克 <https://baike.baidu.com/item/%E7%AC%AC%E4%BA%8C%E8%84%8A%E6%A4%8E/5292852> | GBL教祭司放出暗之灵追踪弹（瑟冥特克），弹子碰墙消散 | swipe+shot |
| babyOcto | 小八爪 | 有来源：小八爪体型小速度快，跳起回旋攻击，不会浮空不会倒地 <https://dnf.52pk.com/zl/737052.shtml> | 小八爪速度极快，连续三连蹦扑；个头小，范围技能最有效 | leap |

### 极昼（polar_day）

- 地图招牌：白昼天空：飞艇在头顶，隔几秒从空中扔下一批信徒（有来源参照）
- 规则：`{"use":"roomRule","kind":"ambush","from":"ceiling","n":3,"trigger":"timer","tell":0.8}`；配合：飞艇投放点出现阴影圈 0.8s 后落下信徒（落地自爆）；撞车与火焰炮在地面封路
- 有来源：极昼：出现空中敌人飞艇，多尼尔一直悬浮、降下砸人并不断扔出自杀的信徒 <https://dnf.52pk.com/zl/737580.shtml>
- 有来源：极昼：火焰龙头炮喷火约 5 秒可被打断；锯角撞车攻击前摇极长、霸体、无法打断 <https://dnf.52pk.com/zl/737580.shtml>

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| gblBeliever | GBL教信徒 | 有来源：信徒刀刃攻击，自杀并召唤章鱼系怪物 <https://dnf.52pk.com/zl/733292.shtml> | GBL教信徒近身刀砍，血少时抱住你自爆，爆后爬出一只小八爪 | swipe+explode |
| gblBishop | GBL教主教 | 有来源：主教召唤雷沃斯；信徒被攻击时会被赋予霸体效果 <https://dnf.52pk.com/zl/737580.shtml> | GBL教主教被打时给周围信徒加霸体光环，并砸地震波 | swipe+buff+aura |
| donnier | 多尼尔 | 有来源：多尼尔悬浮空中，扔出信徒并俯冲压倒敌人 <https://dnf.52pk.com/zl/737580.shtml> | 多尼尔空中悬浮，丢下信徒，随后俯冲砸地 | summon+leap |
| sawCart | 锯角撞车 | 有来源：锯角撞车用头突刺、长期霸体、攻击前摇极长 <https://dnf.52pk.com/zl/737580.shtml> | 锯角撞车极长蓄力 1.2s 后撞墙冲锋，霸体、撞墙自晕 | swipe+dash |
| fireCannon | 火焰龙头炮 | 有来源：火焰龙头炮火属性投掷与火焰喷射，攻击可被打断，范围约 4 个人物 <https://dnf.52pk.com/zl/737580.shtml> | 火焰龙头炮持续 2.4s 喷火扇面，被打可中断；另抛火球点燃地面 | cone+shot |
| octopus | 章鱼怪 | 有来源：章鱼怪跳起来回旋攻击、吸附攻击 <https://dnf.52pk.com/zl/733292.shtml> | 章鱼怪原地回旋跳 + 吸附抱住（须连点挣脱），触手落点有圈 | leap+grab |

### 第二脊椎（second_spine）

- 地图招牌：巨大脊椎骨柱横在场中，激光龙头从远端扫过整条走廊（无来源（原创设计））
- 规则：`{"use":"roomRule","kind":"cover","count":3,"hp":4,"blocks":"beam","rebuild":false}`；配合：激光龙头的横向激光被骨柱挡住；触手章鱼在骨柱间突袭，骨柱被打爆后失效
- 有来源：第二脊椎：激光龙头炮的激光贯穿横向，蓄力霸体，应第一个解决 <https://baike.baidu.com/item/%E7%AC%AC%E4%BA%8C%E8%84%8A%E6%A4%8E/5292852>
- 无来源（原创设计）：原创：骨柱 cover(beam) 规则

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| octopus | 章鱼怪 | 有来源：章鱼怪跳起来回旋攻击、吸附攻击 <https://dnf.52pk.com/zl/733292.shtml> | 章鱼怪原地回旋跳 + 吸附抱住（须连点挣脱），触手落点有圈 | leap+grab |
| octopusBlue | 蓝章鱼 | 有来源：蓝章鱼回旋攻击，对同伴使用出血效果吸附并回复 HP <https://baike.baidu.com/item/%E7%AC%AC%E4%BA%8C%E8%84%8A%E6%A4%8E/5292852> | 蓝章鱼连续两次回旋，随后张口吸气把你拉近并流血 | leap+pull |
| babyOcto | 小八爪 | 有来源：小八爪体型小速度快，跳起回旋攻击，不会浮空不会倒地 <https://dnf.52pk.com/zl/737052.shtml> | 小八爪速度极快，连续三连蹦扑；个头小，范围技能最有效 | leap |
| gblBishop | GBL教主教 | 有来源：主教召唤雷沃斯；信徒被攻击时会被赋予霸体效果 <https://dnf.52pk.com/zl/737580.shtml> | GBL教主教被打时给周围信徒加霸体光环，并砸地震波 | swipe+buff+aura |
| laserCannon | 激光龙头 | 有来源：激光龙头炮的横向激光贯穿；激光蓄力时霸体 <https://dnf.52pk.com/zl/737682.shtml> | 激光龙头 1.1s 红线蓄力（蓄力霸体）打出贯穿全屏的横向激光 | laser |
| gblShaman | GBL教祭司 | 有来源：祭司刀刃攻击并召唤暗属性瑟冥特克 <https://baike.baidu.com/item/%E7%AC%AC%E4%BA%8C%E8%84%8A%E6%A4%8E/5292852> | GBL教祭司放出暗之灵追踪弹（瑟冥特克），弹子碰墙消散 | swipe+shot |

### 天帷禁地（forbidden_land）

- 地图招牌：复活的教徒守在紫色法阵里，阵里几乎打不动，先砸图腾（无来源（原创设计））
- 规则：`{"use":"roomRule","kind":"ward","n":2,"r":130,"core":{"hp":3}}`；配合：复活祭司在法阵里把倒下的教徒再拉起来；打碎图腾，阵里的怪会晕一下
- 有来源：天帷禁地：复活的 GBL 主教霸体举刀产生震波并召唤 5~6 个教徒，消灭宿主后被召唤者血量立刻减少 <https://dnf.52pk.com/zl/737696.shtml>
- 无来源（原创设计）：原创：ward 法阵规则

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| gblRevPriest | 复活的GBL神官 | 有来源：复活的神官攻速相当快，进入攻击距离迅速拔刀刺入 <https://dnf.52pk.com/zl/737696.shtml> | 复活神官极快三连刺：先 0.5s 举刀，随后短冲刺入 | swipe+dash |
| gblRevShaman | 复活的GBL祭司 | 有来源：复活祭司投飞刀并召唤教徒，应优先消灭 <https://dnf.52pk.com/zl/737696.shtml> | 复活祭司三连飞刀并复活 6 秒内倒下的同伴（hp 40%） | swipe+shot+raise |
| gblRevBishop | 复活的GBL主教 | 有来源：主教霸体举刀下刺产生震波，召唤 5~6 个教徒，消灭宿主后召唤物血量立刻减少 <https://dnf.52pk.com/zl/737696.shtml> | 复活主教举刀 1.2s 霸体砸出震波，并召唤 3 名教徒，主教一死召唤物崩塌 | aoe+tether |
| zombie | 饥饿僵尸 | 有来源：饥饿僵尸投暗黑球致盲，直线、距离短（伪装原创） <https://dnf.52pk.com/zl/731596.shtml> | 伪装成地上尸体，走近才站起；暗黑球致盲一条直线 | swipe+shot+disguise |

### 天空之城深渊（abyss_sky）

- 地图招牌：深渊天空：不断向上的气流托起人和怪，飞行落点随风偏移（无来源（原创设计））
- 规则：`{"use":"roomRule","kind":"flow","dir":"up","force":70,"period":9,"gust":2.5,"windup":1,"bend":true}`；配合：每 9s 阵风 2.5s 把人和投射物向上推；骑士盾阵借风推进，卡格飞镖被风偏转
- 无来源（原创设计）：原创：深渊天空 flow(up) 气流规则

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| knight | 侍剑骑兵 | 有来源：侍剑骑兵拟装成甲胄，接近或受击露出本体，格挡、移动挥剑 <https://baike.baidu.com/item/%E6%82%AC%E7%A9%BA%E5%9F%8E/9849013> | 侍剑骑兵举盾正面全挡，伪装成铠甲；绕背 / 抓取 / 重击破盾 | swipe+dash+disguise+frontShield |
| expellerAxe | 斧之驱逐者 | 有来源：斧之驱逐者挥斧时霸体、前冲突刺；日服：遭远程攻击时 HA 化 <https://dnf.52pk.com/zl/732030.shtml> | 斧之驱逐者挥斧旋风带霸体，被远程打中会立刻进入霸体（日服 HA 化） | aoe+dash |
| golemBronze | 青铜石巨人 | 有来源：青铜石巨人举臂砸地致倒；操控师死后石巨人变灵魂 <https://dnf.52pk.com/zl/733274.shtml> | 青铜石巨人举臂砸地并蓄力冲撞，撞墙会晕；死亡化为灵魂小爆炸（官方：石巨人变灵魂自爆） | aoe+dash |
| kargoGoggle | 夜视镜卡格 | 有来源：夜视镜卡格在黑暗房间里活动，会去打熄机关灯；命中率下降（52pk 与日 wiki） <https://dnf.52pk.com/zl/732030.shtml> | 夜视镜卡格专门打灭灯笼（relight 被破坏），并对黑暗中的目标抛致盲弹 | shot |
| puppeteerRock | 岩石人偶师 | 有来源：岩石人偶师的岩石攻击会令人石化，被群殴有危险 <https://dnf.52pk.com/zl/732006.shtml> | 岩石人偶师抛石后撤：被打中会石化 1.2s（连点解除），他自己边打边退 | retreatShot+aoe |

### 第二脊椎深渊（abyss_spine）

- 地图招牌：深渊脊椎：怪物外裹肉壳，每 8s 才裂开 2.5s 能打（无来源（原创设计））
- 规则：`{"use":"roomRule","kind":"shell","layers":2,"vulnerableEvery":8,"window":2.5}`；配合：每次肉壳裂开 2.5s 内才可造成伤害；小八爪和章鱼趁壳闭合时冲脸，激光龙头在窗口前蓄力
- 无来源（原创设计）：原创：深渊脊椎 shell 肉壳规则（layers 2, vulnerableEvery 8, window 2.5）

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| octopusBlue | 蓝章鱼 | 有来源：蓝章鱼回旋攻击，对同伴使用出血效果吸附并回复 HP <https://baike.baidu.com/item/%E7%AC%AC%E4%BA%8C%E8%84%8A%E6%A4%8E/5292852> | 蓝章鱼连续两次回旋，随后张口吸气把你拉近并流血 | leap+pull |
| octopus | 章鱼怪 | 有来源：章鱼怪跳起来回旋攻击、吸附攻击 <https://dnf.52pk.com/zl/733292.shtml> | 章鱼怪原地回旋跳 + 吸附抱住（须连点挣脱），触手落点有圈 | leap+grab |
| babyOcto | 小八爪 | 有来源：小八爪体型小速度快，跳起回旋攻击，不会浮空不会倒地 <https://dnf.52pk.com/zl/737052.shtml> | 小八爪速度极快，连续三连蹦扑；个头小，范围技能最有效 | leap |
| gblShaman | GBL教祭司 | 有来源：祭司刀刃攻击并召唤暗属性瑟冥特克 <https://baike.baidu.com/item/%E7%AC%AC%E4%BA%8C%E8%84%8A%E6%A4%8E/5292852> | GBL教祭司放出暗之灵追踪弹（瑟冥特克），弹子碰墙消散 | swipe+shot |
| laserCannon | 激光龙头 | 有来源：激光龙头炮的横向激光贯穿；激光蓄力时霸体 <https://dnf.52pk.com/zl/737682.shtml> | 激光龙头 1.1s 红线蓄力（蓄力霸体）打出贯穿全屏的横向激光 | laser |
| gblBeliever | GBL教信徒 | 有来源：信徒刀刃攻击，自杀并召唤章鱼系怪物 <https://dnf.52pk.com/zl/733292.shtml> | GBL教信徒近身刀砍，血少时抱住你自爆，爆后爬出一只小八爪 | swipe+explode |

### 天帷禁地深渊（abyss_forbidden）

- 地图招牌：禁地深渊：马塞尔的灵魂分裂出你的影子追着你打（无来源（原创设计））
- 规则：`{"use":"roomRule","kind":"shadow","count":2,"tell":1,"kill":"time"}`；配合：每隔一阵从玩家身上分出 2 个影子，1.0s 预警后攻击；影子存在 12s 后消散（kill:time），复活祭司趁机复活怪
- 无来源（原创设计）：原创：深渊禁地 shadow(time) 影子规则

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| gblRevPriest | 复活的GBL神官 | 有来源：复活的神官攻速相当快，进入攻击距离迅速拔刀刺入 <https://dnf.52pk.com/zl/737696.shtml> | 复活神官极快三连刺：先 0.5s 举刀，随后短冲刺入 | swipe+dash |
| gblRevShaman | 复活的GBL祭司 | 有来源：复活祭司投飞刀并召唤教徒，应优先消灭 <https://dnf.52pk.com/zl/737696.shtml> | 复活祭司三连飞刀并复活 6 秒内倒下的同伴（hp 40%） | swipe+shot+raise |
| gblRevBishop | 复活的GBL主教 | 有来源：主教霸体举刀下刺产生震波，召唤 5~6 个教徒，消灭宿主后召唤物血量立刻减少 <https://dnf.52pk.com/zl/737696.shtml> | 复活主教举刀 1.2s 霸体砸出震波，并召唤 3 名教徒，主教一死召唤物崩塌 | aoe+tether |
| zombie | 饥饿僵尸 | 有来源：饥饿僵尸投暗黑球致盲，直线、距离短（伪装原创） <https://dnf.52pk.com/zl/731596.shtml> | 伪装成地上尸体，走近才站起；暗黑球致盲一条直线 | swipe+shot+disguise |

## 暗精灵地区 · 暗黑城

### 浅栖之地（shallow_haunt）

- 地图招牌：浅栖之地：脚下踩到某格就有盗尸者破土而出，狭窄洞穴里土包满地。（有来源参照）
- 规则：`{"use":"roomRule","kind":"ambush","from":"burrow","n":3,"trigger":"step","tell":0.8}`；配合：盗尸者与骸骨投掷兵钻地待机，踩中触发线时破土，鬼魂与冰奈斯在外围骚扰。
- 有来源：浅栖之地地形狭小，怪物技能难躲；房间内不少怪从地下爬出。 <http://dnf.17173.com/ditu/anheicheng,1_1.shtml>
- 无来源（原创设计）：原创：浅栖之地招牌=脚下钻地伏击（ambush burrow），对应官方盗尸者/投掷兵"埋在地里"的习性。

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| corpseThief | 盗尸者 | 有来源：官方：盗尸者把自己埋在地里，靠近从地下爬出；背击有几率喷毒雾。 <http://dnf.17173.com/ditu/anheicheng,1_1.shtml> | 盗尸者从地里钻出：地面土包一路滑向你，停下0.7秒后冲出击飞；被打背后会喷毒雾。横移出圈，别绕背。 | swipe+burrow |
| boneThrower | 骸骨投掷兵 | 有来源：官方：骸骨投掷兵远程投头骨在地面滚动，可被打碎，被击中有几率晕眩，背击喷冰气。 <http://dnf.17173.com/ditu/anheicheng,1_1.shtml> | 骸骨投掷兵把头骨掷出后向后撤，头骨沿地面一路滚过去，被打中会晕；一刀就能把头骨打碎。 | swipe+retreatShot+shot |
| ghost | 鬼魂 | 有来源：官方：鬼魂接吻吸血，吸到的小怪会霸体+高移速+高攻速。 <http://dnf.17173.com/ditu/anheicheng,1_1.shtml> | 鬼魂接吻吸血：抓住你抽血回复自己；若吸到旁边的怪，那只怪会霸体加速。别让它碰到。 | swipe+grab |
| binness | 冰奈斯 | 有来源：官方：冰奈斯冰刺地面有提示，背击几率产生冰气冻结。 <http://dnf.17173.com/ditu/anheicheng,1_1.shtml> | 冰奈斯在你脚下先画出冰刺提示圈，1秒后冰刺顶出并冻结；被背击会冒冰雾。 | aoe+rain |

### 蜘蛛洞穴（spider_cave）

- 地图招牌：蜘蛛洞穴：地面不断结出蛛网区域，踩上去大幅减速。（无来源（原创设计））
- 规则：`{"use":"roomRule","kind":"hazard","zone":"slow","every":7,"n":4,"r":56,"windup":1,"linger":6,"dmg":0.2,"track":false}`；配合：蛛网减速让毒蜘蛛口水与小蜘蛛的抓取更难躲，冤魂蝙蝠逼你冲出网。
- 有来源：蜘蛛洞穴的蜘蛛翻滚攻击，Boss艾克洛索喷蛛网（命中拘束）、空中坠落、蜘蛛导弹。 <https://6070dnf.yeast.ink/beta/1171.html>
- 无来源（原创设计）：原创：蜘蛛洞穴招牌=蛛网地面（hazard slow），官方有蛛网束缚但无地面区域。

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| poisonSpider | 毒蜘蛛 | 有来源：官方：毒蜘蛛远距离吐毒口水，近距离放毒雾。 <https://dnf.52pk.com/zl/738118.shtml> | 毒蜘蛛远处吐一道慢速毒口水，贴脸则喷毒雾圈；在地上留毒雾。 | swipe+shot+pool |
| smallSpider | 小型蜘蛛 | 有来源：官方：小型蜘蛛抓住后拘束+晕，只能狂按键盘。 <https://dnf.52pk.com/zl/738118.shtml> | 小型蜘蛛爬到脚边抓住你，被束缚时狂按键挣脱；它很小，要盯脚下。 | swipe+grab |
| wraith | 冤魂 | 有来源：官方：冤魂有超远程召唤蝙蝠攻击，是优先目标。 <https://dnf.52pk.com/zl/738118.shtml> | 冤魂远远举杖召出一群低速蝙蝠追踪你，念完发出一圈致盲环；优先压制。 | shot+aoe |
| fierceZombie | 凶残僵尸 | 有来源：官方：凶残僵尸会冲刺抓人，大半个屏幕的跨越距离。 <https://dnf.52pk.com/zl/738118.shtml> | 凶残僵尸蓄力后猛冲，抓住你一路拖到墙边；红线提示冲刺方向。 | swipe+dash |

### 暗精灵墓地（darkelf_tomb）

- 地图招牌：暗精灵墓地：区域内诅咒层数叠加，要靠打碎墓碑祭坛清除。（无来源（原创设计））
- 规则：`{"use":"roomRule","kind":"curse","stack":1,"every":6,"max":4,"cleanse":"altar"}`；配合：墓地骷髅蹦跳、岩石骷髅挡路逼你绕开，牺牲者相连，吞灵者削MP；要打碎祭坛清诅咒。
- 有来源：暗精灵墓地的邪龙头颅被封印，怪物为骷髅、鬼魂、冤魂、吞灵者与邪龙的牺牲者，墓地与邪念体相关。 <https://dnfcn.huijiwiki.com/wiki/%E6%9A%97%E7%B2%BE%E7%81%B5%E5%A2%93%E5%9C%B0>
- 无来源（原创设计）：原创：暗精灵墓地招牌=诅咒祭坛（curse）。

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| tombSkeleton | 墓地骷髅 | 有来源：官方：墓地骷髅像兔子跳来跳去，近距离攻速快，成群扑来，起跳时后跳可躲。 <https://www.mingdnf.com/wiki/dungeon/69.html> | 墓地骷髅像兔子一样蹦跳扑来，落地时造成小范围伤害；成群的时候看准落点后跳。 | swipe+leap |
| rockSkeleton | 岩石骷髅 | 无来源（原创设计） | 岩石骷髅举起石盾正面格挡（弹反火花），绕到背后、抓取、击倒或一记重击才能破盾。 | swipe+aoe+frontShield |
| ghost | 鬼魂 | 有来源：官方：鬼魂接吻吸血，吸到的小怪会霸体+高移速+高攻速。 <http://dnf.17173.com/ditu/anheicheng,1_1.shtml> | 鬼魂接吻吸血：抓住你抽血回复自己；若吸到旁边的怪，那只怪会霸体加速。别让它碰到。 | swipe+grab |
| wraith | 冤魂 | 有来源：官方：冤魂有超远程召唤蝙蝠攻击，是优先目标。 <https://dnf.52pk.com/zl/738118.shtml> | 冤魂远远举杖召出一群低速蝙蝠追踪你，念完发出一圈致盲环；优先压制。 | shot+aoe |
| soulEater | 吞灵者 | 有来源：官方：吞灵者受击放磁暴，爆炸降低玩家MP。 <https://www.mingdnf.com/wiki/dungeon/69.html> | 吞灵者每被击中几下就放一圈磁暴，爆炸会削掉MP；它还会吸魔把人拉近，吸完激光扫射。 | laser+pull+buff |
| spizVictim | 邪龙的牺牲者 | 有来源：官方：牺牲者由Boss吐出，数量多，刚吐出时集中；连线是原创。 <https://www.mingdnf.com/wiki/dungeon/69.html> | 邪龙的牺牲者成群时彼此连上电弧，伤害线上的人，杀一只断链。 | explode+chain |

### 熔岩穴（lava_cave）

- 地图招牌：熔岩穴：岩浆喷发区每隔几秒在地面喷出，红圈1秒后喷发。（有来源参照）
- 规则：`{"use":"roomRule","kind":"hazard","zone":"fire","every":5,"n":4,"r":64,"windup":1,"linger":5,"dmg":0.5,"track":false}`；配合：熔岩盗尸者与燃烧之赫拉本身带火，逼玩家在喷发区间走位；歌利亚残骸重组。
- 有来源：熔岩穴地面有岩浆，踏入会附带灼伤；地形需要注意脚下，且是三Boss关卡。 <https://news.7k7k.com/content/20080715/140382.html>
- 有来源：熔岩穴怪物有投掷燃烧头骨的油桶欧力克、自爆的亚德炎，以及歌莉娅/阿特拉斯/泰坦三Boss。 <https://6070dnf.yeast.ink/beta/1168.html>
- 无来源（原创设计）：原创：熔岩穴招牌=周期喷发熔岩区（hazard fire），官方为固定岩浆地形。

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| lavaThief | 熔岩盗尸者 | 有来源：官方：熔岩盗尸者是火属性僵尸，深藏于岩浆之下，一身通红。 <https://6070dnf.yeast.ink/beta/1168.html> | 熔岩盗尸者冲刺后在落脚处留下一滩岩浆，死亡再爆炸；别踩池子，远程补刀或站远击杀。 | swipe+dash+pool |
| boneThrower | 骸骨投掷兵 | 有来源：官方：骸骨投掷兵远程投头骨在地面滚动，可被打碎，被击中有几率晕眩，背击喷冰气。 <http://dnf.17173.com/ditu/anheicheng,1_1.shtml> | 骸骨投掷兵把头骨掷出后向后撤，头骨沿地面一路滚过去，被打中会晕；一刀就能把头骨打碎。 | swipe+retreatShot+shot |
| fierceZombie | 凶残僵尸 | 有来源：官方：凶残僵尸会冲刺抓人，大半个屏幕的跨越距离。 <https://dnf.52pk.com/zl/738118.shtml> | 凶残僵尸蓄力后猛冲，抓住你一路拖到墙边；红线提示冲刺方向。 | swipe+dash |
| burningHera | 燃烧之赫拉 | 有来源：官方：燃烧之赫拉身上冒火、移速极快、近身受火焰伤害、免疫火属性。 <https://6070dnf.yeast.ink/beta/1168.html> | 燃烧之赫拉飞奔过来，身后拖一条火焰痕，近身持续灼烧，免疫火；死亡炸一圈。 | swipe+explode |
| soulEater | 吞灵者 | 有来源：官方：吞灵者受击放磁暴，爆炸降低玩家MP。 <https://www.mingdnf.com/wiki/dungeon/69.html> | 吞灵者每被击中几下就放一圈磁暴，爆炸会削掉MP；它还会吸魔把人拉近，吸完激光扫射。 | laser+pull+buff |
| brokenGoliath | 残缺的歌利亚 | 有来源：官方：残缺的歌利亚近身霸体攻击、移速快，可用抓技破霸体。 <https://jingyan.baidu.com/article/73c3ce28c14abee50243d95d.html> | 残缺的歌利亚倒下后残骸抖动，4秒后以半血重新站起；补刀残骸可阻止。 | swipe+grab+rebuild |

### 王的遗迹（king_ruins）

- 地图招牌：王的遗迹：骑士头顶有序号旗，按序击杀，否则狂暴。（有来源参照）
- 规则：`{"use":"roomRule","kind":"order","n":3,"marks":"color","penalty":"enrage"}`；配合：五骑士各自带颜色：风白、盾黄、冰蓝、火红、光金，骷髅作兵卒。
- 有来源：王的遗迹是纯BOSS战（五骑士+锤王波罗丁）；骑士各带属性机制，需针对性应对。 <https://baike.baidu.com/item/%E7%8E%8B%E7%9A%84%E9%81%97%E8%BF%B9/8469798>
- 无来源（原创设计）：原创：王的遗迹招牌=五色骑士头顶序号（order color），借官方五骑士各属性的设定。

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| tombSkeleton | 墓地骷髅 | 有来源：官方：墓地骷髅像兔子跳来跳去，近距离攻速快，成群扑来，起跳时后跳可躲。 <https://www.mingdnf.com/wiki/dungeon/69.html> | 墓地骷髅像兔子一样蹦跳扑来，落地时造成小范围伤害；成群的时候看准落点后跳。 | swipe+leap |
| rockSkeleton | 岩石骷髅 | 无来源（原创设计） | 岩石骷髅举起石盾正面格挡（弹反火花），绕到背后、抓取、击倒或一记重击才能破盾。 | swipe+aoe+frontShield |
| wraith | 冤魂 | 有来源：官方：冤魂有超远程召唤蝙蝠攻击，是优先目标。 <https://dnf.52pk.com/zl/738118.shtml> | 冤魂远远举杖召出一群低速蝙蝠追踪你，念完发出一圈致盲环；优先压制。 | shot+aoe |
| knightWind | 风之涡苏 | 有来源：官方：风之涡苏速度快、会隐身、霸体攻击，血少更快。 <https://baike.baidu.com/item/%E7%8E%8B%E7%9A%84%E9%81%97%E8%BF%B9/8469798> | 风之涡苏隐身绕背再霸体连斩，血越少越快。 | swipe+blink+dash |
| knightGuard | 守护之迈拉 | 有来源：官方：守护之迈拉头上进度条红蓝变化，红物理反弹、蓝魔法反弹。 <https://baike.baidu.com/item/%E7%8E%8B%E7%9A%84%E9%81%97%E8%BF%B9/8469798> | 守护之迈拉头顶进度条红蓝交替：红色反弹物理，蓝色反弹魔法。 | swipe+mech+buff |
| knightIce | 冰之埃斯顿 | 有来源：官方：冰之埃斯顿咏唱追踪冰锥，脚下冰面妨碍，组队时说谁的名字冰锥追谁。 <https://baike.baidu.com/item/%E7%8E%8B%E7%9A%84%E9%81%97%E8%BF%B9/8469798> | 冰之埃斯顿点名一个人，冰锥追着那人，脚下留冰面。 | shot+mark+pool |
| knightFire | 炎之古拉德 | 有来源：官方：炎之古拉德被打不能超过五下，否则火苗爆炸；长时间不打会变大变快反弹。 <https://baike.baidu.com/item/%E7%8E%8B%E7%9A%84%E9%81%97%E8%BF%B9/8469798> | 炎之古拉德打到五下头顶火苗爆炸；太久不打则变大变快。 | swipe+rain |
| knightLight | 光之沃德咯斯 | 有来源：官方：光之沃德咯斯先眩晕再落雷，HP低召唤分身。 <https://baike.baidu.com/item/%E7%8E%8B%E7%9A%84%E9%81%97%E8%BF%B9/8469798> | 光之沃德咯斯先放眩晕闪光再落雷，血低召唤分身。 | swipe+lanes+summon |

### 暗黑城入口（darkcity_gate）

- 地图招牌：暗黑城入口：城门前立着石柱掩体，弓箭手与头骨抛射被挡。（无来源（原创设计））
- 规则：`{"use":"roomRule","kind":"cover","count":4,"hp":4,"blocks":"projectile","rebuild":false}`；配合：护卫弓箭手和无头骷髅头骨被石柱挡住，玩家可躲后面；歌利亚把石柱砸碎。
- 无来源（原创设计）：原创：暗黑城入口招牌=城门石柱掩体（cover），克制护卫弓箭手与投头骨。

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| darkElfGuard | 暗精灵护卫 | 有来源：官方：暗精灵护卫是弓箭手，锁敌一屏，玩家靠近会边射箭边后退。 <https://jingyan.baidu.com/article/73c3ce28c14abee50243d95d.html> | 暗精灵护卫远远开弓，被追近后一边后撤一边射；躺地时判定很小。 | swipe+retreatShot |
| headlessThief | 无头盗尸者 | 有来源：官方：无头盗尸者暗属性爪击，喜欢爪人，打到怪或玩家都会被打飞。 <https://jingyan.baidu.com/article/73c3ce28c14abee50243d95d.html> | 无头盗尸者暗属性三连爪，爪到谁就打飞谁（连同怪物）；它会跳扑过来，起跳前有红圈。 | swipe+leap |
| headlessSkel | 无头骷髅 | 有来源：官方：无头骷髅投掷骷髅头，然后自己跑去打头骨，被打飞的头骨弹道上的人会晕，玩家也可打回去。 <https://jingyan.baidu.com/article/73c3ce28c14abee50243d95d.html> | 无头骷髅甩出头骨，然后追上去把头骨踢飞，弹道上的人会被晕；可以把头骨打回给它。 | swipe+shot |
| brokenGoliath | 残缺的歌利亚 | 有来源：官方：残缺的歌利亚近身霸体攻击、移速快，可用抓技破霸体。 <https://jingyan.baidu.com/article/73c3ce28c14abee50243d95d.html> | 残缺的歌利亚倒下后残骸抖动，4秒后以半血重新站起；补刀残骸可阻止。 | swipe+grab+rebuild |

### 诺伊佩拉（neipera）

- 地图招牌：诺伊佩拉：被感染的怪与守备怪互相打架。（无来源（原创设计））
- 规则：`{"use":"roomRule","kind":"faction","a":["fierceZombie","poisonSpider","wraith"],"b":["darkElfGuard","searchPriest","diregieShard"],"infight":true}`；配合：玩家可站着看它们互相打，或拉仇恨；吞灵者中立。
- 有来源：诺伊佩拉怪物：哀嚎/悲鸣僵尸互相走近会融合成高攻僵尸；民兵队员低血自爆；伪装者落雷；祭司互相发虚无球。 <https://dnf.qq.com/act/chapter9/yg.shtml>
- 有来源：融合的僵尸有嚎叫全屏眩晕、落石、霸体爪击；先清掉一边防止合体。 <https://forum.gamer.com.tw/C.php?bsn=9895&snA=27229>
- 无来源（原创设计）：原创：诺伊佩拉招牌=感染者与守备者互相开战（faction），借官方"僵尸互相走近融合/民兵"的设定。

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| fierceZombie | 凶残僵尸 | 有来源：官方：凶残僵尸会冲刺抓人，大半个屏幕的跨越距离。 <https://dnf.52pk.com/zl/738118.shtml> | 凶残僵尸蓄力后猛冲，抓住你一路拖到墙边；红线提示冲刺方向。 | swipe+dash |
| wraith | 冤魂 | 有来源：官方：冤魂有超远程召唤蝙蝠攻击，是优先目标。 <https://dnf.52pk.com/zl/738118.shtml> | 冤魂远远举杖召出一群低速蝙蝠追踪你，念完发出一圈致盲环；优先压制。 | shot+aoe |
| soulEater | 吞灵者 | 有来源：官方：吞灵者受击放磁暴，爆炸降低玩家MP。 <https://www.mingdnf.com/wiki/dungeon/69.html> | 吞灵者每被击中几下就放一圈磁暴，爆炸会削掉MP；它还会吸魔把人拉近，吸完激光扫射。 | laser+pull+buff |
| poisonSpider | 毒蜘蛛 | 有来源：官方：毒蜘蛛远距离吐毒口水，近距离放毒雾。 <https://dnf.52pk.com/zl/738118.shtml> | 毒蜘蛛远处吐一道慢速毒口水，贴脸则喷毒雾圈；在地上留毒雾。 | swipe+shot+pool |
| darkElfGuard | 暗精灵护卫 | 有来源：官方：暗精灵护卫是弓箭手，锁敌一屏，玩家靠近会边射箭边后退。 <https://jingyan.baidu.com/article/73c3ce28c14abee50243d95d.html> | 暗精灵护卫远远开弓，被追近后一边后撤一边射；躺地时判定很小。 | swipe+retreatShot |
| searchPriest | 搜捕团祭司 | 有来源：官方：搜捕团祭司移速极快，冲刺闪避，减速、吸血。 <https://dnf.qq.com/act/chapter9/yg.shtml> | 搜捕团祭司被盯上就闪开，并吸血扇形，虚无球追人。 | shot+aoe+cone+sidestep |
| diregieShard | 狄瑞吉的碎片 | 有来源：官方：狂乱的伪装者邪念存在时打倒也继续存活（借为分裂）。 <https://dnf.qq.com/act/chapter9/yg.shtml> | 狄瑞吉的碎片死亡裂成两个小碎片。 | swipe+shot+splitDeath |

### 暗黑城深渊（abyss_darkelf）

- 地图招牌：暗黑城深渊：每隔一阵你的影子被分出来追你，要靠时间熄灭。（无来源（原创设计））
- 规则：`{"use":"roomRule","kind":"shadow","count":3,"tell":1.4,"kill":"time"}`；配合：无头系怪物围堵，影子趁乱追击，玩家需拖住或甩开影子到消散。
- 无来源（原创设计）：原创：暗黑城深渊没查到独立官方资料，沿用暗黑城入口的怪物阵容，机制自拟。
- 无来源（原创设计）：原创：暗黑城深渊招牌=玩家影子（shadow）。

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| headlessThief | 无头盗尸者 | 有来源：官方：无头盗尸者暗属性爪击，喜欢爪人，打到怪或玩家都会被打飞。 <https://jingyan.baidu.com/article/73c3ce28c14abee50243d95d.html> | 无头盗尸者暗属性三连爪，爪到谁就打飞谁（连同怪物）；它会跳扑过来，起跳前有红圈。 | swipe+leap |
| headlessSkel | 无头骷髅 | 有来源：官方：无头骷髅投掷骷髅头，然后自己跑去打头骨，被打飞的头骨弹道上的人会晕，玩家也可打回去。 <https://jingyan.baidu.com/article/73c3ce28c14abee50243d95d.html> | 无头骷髅甩出头骨，然后追上去把头骨踢飞，弹道上的人会被晕；可以把头骨打回给它。 | swipe+shot |
| nightmareShade | 影之梦魇 | 有来源：官方：影之梦魇由无头骑士召唤，沿方向奔走。 <https://jingyan.baidu.com/article/73c3ce28c14abee50243d95d.html> | 影之梦魇一阵黑影冲刺然后闪现到别处。 | dash+blink |
| hempley | 沉默的亨普利 | 有来源：官方：亨普利是小Boss，流星锤砸地，血少召唤2只歌利亚。 <https://jingyan.baidu.com/article/73c3ce28c14abee50243d95d.html> | 亨普利身边150内沉默（无法放技能，圈常亮），流星锤横扫一整条线；血低召两只歌利亚。 | aoe+summon+aura |
| searchPriest | 搜捕团祭司 | 有来源：官方：搜捕团祭司移速极快，冲刺闪避，减速、吸血。 <https://dnf.qq.com/act/chapter9/yg.shtml> | 搜捕团祭司被盯上就闪开，并吸血扇形，虚无球追人。 | shot+aoe+cone+sidestep |
| diregieShard | 狄瑞吉的碎片 | 有来源：官方：狂乱的伪装者邪念存在时打倒也继续存活（借为分裂）。 <https://dnf.qq.com/act/chapter9/yg.shtml> | 狄瑞吉的碎片死亡裂成两个小碎片。 | swipe+shot+splitDeath |
| brokenGoliath | 残缺的歌利亚 | 有来源：官方：残缺的歌利亚近身霸体攻击、移速快，可用抓技破霸体。 <https://jingyan.baidu.com/article/73c3ce28c14abee50243d95d.html> | 残缺的歌利亚倒下后残骸抖动，4秒后以半血重新站起；补刀残骸可阻止。 | swipe+grab+rebuild |
| darkElfGuard | 暗精灵护卫 | 有来源：官方：暗精灵护卫是弓箭手，锁敌一屏，玩家靠近会边射箭边后退。 <https://jingyan.baidu.com/article/73c3ce28c14abee50243d95d.html> | 暗精灵护卫远远开弓，被追近后一边后撤一边射；躺地时判定很小。 | swipe+retreatShot |

### 本组未进入任何怪物表的种类（精英 / 备用）

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| tinggao | 谨慎的仃高 | 有来源：官方：仃高进图就举盾防御，约90%攻击抵消并高速回血，抓技可破，血少召唤2个暗精灵护卫。 <https://jingyan.baidu.com/article/73c3ce28c14abee50243d95d.html> | 谨慎的仃高全程举盾，近乎免伤并回血；抓取可破，盾击眩晕，血低召两名护卫。 | swipe+guard+summon |
| morganSkull | 怨念骷髅头 | 无来源（原创设计） | 怨念骷髅头沿地面滚来，被打一下就碎。 | dash |

## 万年雪山 · 斯顿雪域

### 冰心少年（frozen_heart）

- 地图招牌：冰心少年：玩具士兵按波次冲向房间中央的冰之心，玩家要守心而不是追杀（有来源参照）
- 规则：`{"use":"roomRule","kind":"timer","waves":5,"interval":16,"escalate":"count","clearGate":false,"heart":{"kind":"charlieHeart","hp":60,"warnAt":[0.5,0.25]}}`；配合：每波玩具士兵优先攻击房间中央的冰之心；心脏被打到 0 则失败，量产型自爆会直伤心脏；打死 5 波才开 BOSS 门
- 有来源：官方：冰心少年需等怪物共刷 5 次才能打 BOSS，同时保护冰之心 <https://dnf.qq.com/act/a20080303test/guide_4.htm>
- 有来源：官方：BOSS 查理前期无敌并按波次召唤玩具士兵攻击冰之心，玩具士兵优先攻击冰之心 <https://baike.baidu.com/item/%E5%86%B0%E5%BF%83%E5%B0%91%E5%B9%B4/721369>

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| toySoldier | 普通型玩具士兵 | 有来源：官方普通型玩具士兵：拳头、投掷 <https://www.dnf.hk.cn/oiw/dungeons/57.html> | 普通型玩具士兵出拳后向后跳开并投出拳头抛物线炸弹，红圈落点提示；追上去或横移躲圈 | swipe+retreatShot |
| toyFine | 精巧型玩具士兵 | 有来源：官方精巧型玩具士兵：发射飞弹 <https://www.dnf.hk.cn/oiw/dungeons/57.html> | 精巧型玩具士兵放出一发缓慢的追踪飞弹后立刻闪到远处，飞弹可被打散；横移绕开再逼近 | swipe+shot+blink |
| toyMass | 量产型玩具士兵 | 有来源：官方量产型玩具士兵：冲撞 <https://www.dnf.hk.cn/oiw/dungeons/57.html> | 量产型玩具士兵成群直线冲撞，被打死或贴脸时原地鼓胀自爆；拉开距离、先打碎再撤 | dash+explode |
| toyBerserk | 狂暴型玩具士兵 | 无来源（原创设计） | 狂暴型玩具士兵三连快拳；同房间的玩具士兵被打死时会触发它自己进入狂暴；优先点杀它 | swipe+buff+bond |
| toyHard | 坚硬的玩具士兵 | 有来源：官方坚硬型玩具士兵：什么攻击都只受到 1 伤害；怪吼的玩具士兵：以自己为中心发出怪吼 <https://www.dnf.hk.cn/oiw/dungeons/57.html> | 坚硬型玩具士兵无论多高伤害都只受 1 点，靠打击次数（6 下）击碎；以自己为中心怪吼震退 | swipe+aoe |

### 利库天井（lik_well）

- 地图招牌：利库天井：漆黑的冰洞，只有玩家周围和几盏冰晶灯亮着，石巨人在暗处亮起魔法阵（无来源（原创设计））
- 规则：`{"use":"roomRule","kind":"dark","radius":165,"lamps":3,"lampHp":2,"relight":false,"lampKind":"iceCrystal"}`；配合：冰晶灯被打灭则亮圈缩小；闪电石巨人落雷会短暂照亮；冰霜哥布林在暗处偷袭；暴风石巨人魔法阵发光暴露位置
- 有来源：官方：利库天井怪物含班图战士、冰霜哥布林、哥布林投石车指挥官、班图精锐卫士、泡沫蜘蛛、暴风/闪电/冰霜石巨人 <https://dnf.17173.com/disanzhang/index2.html>
- 无来源（原创设计）：原创：dark 暗窟（冰晶灯）（官方未见对应描述，按本地原创设计）

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| frostGoblin | 冰霜哥布林 | 无来源（原创设计） | 冰霜哥布林摸走你一把金币后全速逃跑 5 秒，击杀掉回；追击或远程点杀 | swipe+steal |
| foamSpider | 泡沫蜘蛛 | 无来源（原创设计） | 泡沫蜘蛛被打爆后裂成两只小泡泡蜘蛛（血量 30%），小体不再分裂；范围技或站位分开 | swipe+shot+splitDeath |
| bantuWarrior | 班图战士 | 有来源：官方班图战士：近距离攻击、会使用背摔 <https://dnf.17173.com/ditu/xueshan,3.shtml> | 班图战士近身上勾拳，抓到后做背摔，前摇有抬手红线；侧向躲开 | swipe+grab |
| bantuElite | 班图精锐卫士 | 有来源：官方班图精锐卫士：抓握攻击、受到远距离攻击会霸体化 <https://www.dnf.hk.cn/oiw/dungeons/58.html> | 班图精锐卫士被远程命中会立刻霸体并怒吼冲锋，冲撞抓人；近战或绕背，别站在直线上 | swipe+dash+grab |
| stormGolem | 暴风石巨人 | 无来源（原创设计） | 暴风石巨人倒下后留下残骸堆，4 秒后半血复活；3 下补刀残骸或击飞让它碎掉 | swipe+aoe+rebuild |
| thunderGolem | 闪电石巨人 | 无来源（原创设计） | 闪电石巨人与近处其他怪拉出雷链，0.8s 后开始电击；先杀一端断链 | swipe+rain+chain |
| frostGolem | 冰霜石巨人 | 无来源（原创设计） | 冰霜石巨人用冰壳正面格挡，只有绕背、抓取、击倒才破盾；十字冰柱冻结 | swipe+aoe+frontShield |
| catapultCommander | 哥布林投石车指挥官 | 有来源：官方（7k7k 攻略）：投石车指挥官在投石车上攻击，破坏后下来并召唤自爆哥布林 <https://news.7k7k.com/content/20110713/141722_4.html> | 投石车指挥官站在投石车上：车承担一半伤害并抛落冰块红圈；车被打碎后他跳下召唤哥布林群 | rain+tether+summon |

### 山脊（ridge）

- 地图招牌：山脊：山顶暴风周期性预警后横吹，推人推怪并偏转投射物，班图图腾柱可躲风（无来源（原创设计））
- 规则：`{"use":"roomRule","kind":"flow","dir":"left","force":75,"period":9,"gust":2.5,"windup":1,"bend":true}`；配合：班图战士被吹到墙边硬直；图腾柱（obj）可站在后面躲风；雪崩拉比纳的雪浪与风同向叠加
- 有来源：官方：山脊怪物表含班图战士/女战士/精锐卫士、牛族巴斯图鲁、艾穆利、雪崩拉比纳、寒冰虎、冰霜哥布林、冰精灵史苏克 <https://www.dnf.hk.cn/oiw/dungeons/58.html>
- 有来源：官方（7k7k）：山脊中的班图图腾可用来躲避 BOSS 攻击；优先杀雪崩拉比纳 <https://news.7k7k.com/content/20110713/141722_4.html>
- 无来源（原创设计）：原创：flow 山脊横风（官方未见对应描述，按本地原创设计）

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| bantuWarrior | 班图战士 | 有来源：官方班图战士：近距离攻击、会使用背摔 <https://dnf.17173.com/ditu/xueshan,3.shtml> | 班图战士近身上勾拳，抓到后做背摔，前摇有抬手红线；侧向躲开 | swipe+grab |
| bantuElite | 班图精锐卫士 | 有来源：官方班图精锐卫士：抓握攻击、受到远距离攻击会霸体化 <https://www.dnf.hk.cn/oiw/dungeons/58.html> | 班图精锐卫士被远程命中会立刻霸体并怒吼冲锋，冲撞抓人；近战或绕背，别站在直线上 | swipe+dash+grab |
| iceTiger | 寒冰虎 | 有来源：官方寒冰虎：爪攻击、飞跃攻击 <https://www.dnf.hk.cn/oiw/dungeons/58.html> | 寒冰虎一爪一咬附带出血，然后高高飞跃扑下（落点红圈），落点躲开后背攻击 | swipe+leap |
| iceSprite | 冰精灵史苏克 | 无来源（原创设计） | 冰精灵史苏克与同伴之间拉出冰线，线上持续伤害减速；先杀一端断线 | shot+aoe+chain |
| frostGoblin | 冰霜哥布林 | 无来源（原创设计） | 冰霜哥布林摸走你一把金币后全速逃跑 5 秒，击杀掉回；追击或远程点杀 | swipe+steal |
| bullBastur | 野蛮牛族勇士巴斯图鲁 | 有来源：官方（韩服）：先杀艾穆利，巴斯图鲁会喊话 <https://seore.org/w/%EB%B0%98%ED%88%AC%EC%A1%B1(%EB%8D%98%EC%A0%84%20%EC%95%A4%20%ED%8C%8C%EC%9D%B4%ED%84%B0)> | 牛族勇士巴斯图鲁与艾穆利是搭档：艾穆利死亡时他大吼狂化；先杀巴斯图鲁或同时处理 | swipe+dash+bond |
| bullEmuli | 野蛮牛族勇士艾穆利 | 有来源：官方艾穆利：急退、受到远距离攻击会霸体化 <https://www.dnf.hk.cn/oiw/dungeons/58.html> | 艾穆利被盯上后第一次近身攻击会急退到侧面并践踏反击；假动作后趁 0.5 秒破绽 | swipe+aoe+sidestep |
| avalancheRabina | 雪崩拉比纳 | 有来源：官方雪崩拉比纳：引起雪崩，攻略建议优先杀死 <https://news.7k7k.com/content/20110713/141722_4.html> | 雪崩拉比纳引发雪崩：整行纵深条带的雪浪从一侧横扫，有红色预警；先杀它 | swipe+lanes |

### 白色废墟（white_ruins）

- 地图招牌：白色废墟：寒冰虎与雪魈互为敌人，两拨怪在房间里先打起来，玩家可以坐收渔利（有来源参照）
- 规则：`{"use":"roomRule","kind":"faction","a":["iceTiger"],"b":["snowApe","snowballRului"],"infight":true}`；配合：虎扑向雪魈，雪球噜噜伊的雪球误伤虎；青哥布林和库尼术士只打玩家；玩家可拉仇恨再收尾
- 有来源：官方（韩服）：寒冰虎对班图友好，与雪魈关系不好；雪球噜噜伊滚雪球是无法破坏的物体、可冻结 <https://seore.org/w/%EB%B0%98%ED%88%AC%EC%A1%B1(%EB%8D%98%EC%A0%84%20%EC%95%A4%20%ED%8C%8C%EC%9D%B4%ED%84%B0)>
- 有来源：官方：白色废墟怪物为雪魈、寒冰虎、青哥布林、雪球噜噜伊、库尼族图腾术士、塞斯基 <http://dnf.qq.com/webplat/info/news_version3/119/495/630/m397/200904/12121.shtml>

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| snowApe | 雪魈 | 无来源（原创设计） | 雪魈猛拍地面后潜进雪堆，雪堆沿地面追你，停下后红圈 0.7s 破雪冲出击飞 | swipe+burrow |
| iceTiger | 寒冰虎 | 有来源：官方寒冰虎：爪攻击、飞跃攻击 <https://www.dnf.hk.cn/oiw/dungeons/58.html> | 寒冰虎一爪一咬附带出血，然后高高飞跃扑下（落点红圈），落点躲开后背攻击 | swipe+leap |
| blueGoblin | 青哥布林 | 无来源（原创设计） | 青哥布林撒一颗地雷后跑开，几秒后爆炸；打碎地雷（1 下）或出圈 | swipe+plant |
| kuniShaman | 库尼族图腾术士 | 有来源：官方库尼族图腾术士：把图腾插在地面生成冰晶/冰球 <https://seore.org/w/%EB%B0%98%ED%88%AC%EC%A1%B1(%EB%8D%98%EC%A0%84%20%EC%95%A4%20%ED%8C%8C%EC%9D%B4%ED%84%B0)> | 库尼族图腾术士把图腾插在地上，数秒后喷出冰晶爆开；爆前打碎图腾（3 下） | swipe+plant+buff |
| snowballRului | 雪球噜噜伊 | 有来源：官方（韩服）：雪球噜噜伊滚雪球，无法破坏，可冻结 <https://seore.org/w/%EB%B0%98%ED%88%AC%EC%A1%B1(%EB%8D%98%EC%A0%84%20%EC%95%A4%20%ED%8C%8C%EC%9D%B4%ED%84%B0)> | 雪球噜噜伊远远滚出一颗不可破坏的大雪球，贯穿并冻结；跳起或换 Z 道躲开 | swipe+shot |
| avalancheRabina | 雪崩拉比纳 | 有来源：官方雪崩拉比纳：引起雪崩，攻略建议优先杀死 <https://news.7k7k.com/content/20110713/141722_4.html> | 雪崩拉比纳引发雪崩：整行纵深条带的雪浪从一侧横扫，有红色预警；先杀它 | swipe+lanes |

### 布万加的修炼场（bwanga_dojo）

- 地图招牌：布万加的修炼场：班图试炼，头顶浮现符文序号，必须按序击杀（无来源（原创设计））
- 规则：`{"use":"roomRule","kind":"order","n":3,"marks":"rune","penalty":"enrage"}`；配合：每间房选 3 只怪头顶亮符文 1/2/3；乱序击杀则其余怪狂暴 8 秒；图卢斯战士当守门，库尼术士的图腾可帮你分辨顺序
- 有来源：官方：布万加的修炼场是班图族考验，依次面对霍克伊、马拉加、美杜莎莎、拉里等 <https://www.dnf.hk.cn/oiw/dungeons/63.html>
- 无来源（原创设计）：原创：order 符文序号（官方未见对应描述，按本地原创设计）

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| tulusWarrior | 图卢斯族战士 | 无来源（原创设计） | 图卢斯族战士挥拳后重拳砸地，震出一条笔直的冲击波；站在预警线外或跳起 | swipe+aoe |
| kuniShaman | 库尼族图腾术士 | 有来源：官方库尼族图腾术士：把图腾插在地面生成冰晶/冰球 <https://seore.org/w/%EB%B0%98%ED%88%AC%EC%A1%B1(%EB%8D%98%EC%A0%84%20%EC%95%A4%20%ED%8C%8C%EC%9D%B4%ED%84%B0)> | 库尼族图腾术士把图腾插在地上，数秒后喷出冰晶爆开；爆前打碎图腾（3 下） | swipe+plant+buff |
| hokeyHawk | 霍克伊的猎鹰 | 无来源（原创设计） | 霍克伊的猎鹰俯冲出血后立刻拉远（俯冲-撤离）；打它回头的瞬间 | seq+swipe |
| bantuElite | 班图精锐卫士 | 有来源：官方班图精锐卫士：抓握攻击、受到远距离攻击会霸体化 <https://www.dnf.hk.cn/oiw/dungeons/58.html> | 班图精锐卫士被远程命中会立刻霸体并怒吼冲锋，冲撞抓人；近战或绕背，别站在直线上 | swipe+dash+grab |
| bantuMalaga | 勇士马拉加 | 有来源：官方（韩服）：用冰块铺地、冰柱攻击 <https://seore.org/w/%EB%B0%98%ED%88%AC%EC%A1%B1(%EB%8D%98%EC%A0%84%20%EC%95%A4%20%ED%8C%8C%EC%9D%B4%ED%84%B0)> | 勇士马拉加在你脚边插冰块，几秒后碎裂炸开（4 下打碎）；头顶还会砸落冰块 | swipe+plant+rain |
| bantuLerit | 勇士莱里特拉里 | 有来源：官方戴桂冠的拉里：强力旋转、召唤旋风 <https://www.dnf.hk.cn/oiw/dungeons/63.html> | 勇士莱里特拉里卷起旋风把你吸向她，然后旋转切刀；往外跑 | swipe+pull+dash |
| bantuMedusa | 勇士美杜莎莎 | 有来源：官方（韩服）：石化气体判定高 <https://seore.org/w/%EB%B0%98%ED%88%AC%EC%A1%B1(%EB%8D%98%EC%A0%84%20%EC%95%A4%20%ED%8C%8C%EC%9D%B4%ED%84%B0)> | 勇士美杜莎莎蓄力放出石化凝视，必须背对她；追踪蛇弹 | swipe+shot+mech |
| bantuHokey | 勇士霍克伊 | 有来源：官方霍克伊：召唤增益魔法与鸟攻击 <https://www.dnf.hk.cn/oiw/dungeons/63.html> | 勇士霍克伊用线牵着两只猎鹰（tether），鹰是傀儡，杀他则鹰崩塌；飞斧远程 | swipe+shot+tether |

### 冰雪宫殿（ice_palace）

- 地图招牌：冰雪宫殿：洛丝的壁钟每 9 秒鸣响，全体宫女与精灵披上冰壳免疫伤害 3 秒，只有钟声之间能打（无来源（原创设计））
- 规则：`{"use":"roomRule","kind":"shell","layers":1,"vulnerableEvery":9,"window":3,"clock":"壁钟"}`；配合：钟响前 1.5s 听到滴答；披壳时宫女抓紧回血加速；击杀节奏被钟声切成段
- 有来源：官方：冰雪宫殿含五宫女、阿奎利斯、克鲁斯、洛丝的壁钟（音波攻击） <https://dnf.52pk.com/zl/737850.shtml>
- 有来源：官方：冰雪女王洛丝无法离开宝座，命令部下和宫女战斗 <https://baike.baidu.com/item/%E5%86%B0%E9%9B%AA%E5%AE%AB%E6%AE%BF/9579729>
- 无来源（原创设计）：原创：shell 钟声披壳（官方未见对应描述，按本地原创设计）

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| maidKick | 踢腿宫女 | 无来源（原创设计） | 踢腿宫女被绕背攻击时会立刻后踢反击；前冲踢昏迷 0.6 秒；只打正面或假动作 | swipe+dash |
| maidLaunch | 击飞宫女 | 有来源：官方冰橙伊丝：击飞接近的敌人的技能和前冲踢 <https://dnf.52pk.com/zl/737850.shtml> | 击飞宫女举手格挡 2s，靠近会被反击圈击飞；她格挡时别去碰 | swipe+guard |
| maidHeal | 回复宫女 | 无来源（原创设计） | 回复宫女自带加速光环（200 范围，常亮），宫女死亡即消失；同时群体治疗；先杀她 | buff+shot+aura |
| maidConfuse | 混乱宫女 | 有来源：官方柑橘莱利雅：混乱之息、空中连续技 <https://dnf.52pk.com/zl/737850.shtml> | 混乱宫女的混乱之息扇形喷吐，被击中操作反向 2 秒；追踪混乱弹 | shot+cone |
| maidCaller | 召唤宫女 | 有来源：官方毒葡萄艾米迪：攻击时中毒、召唤班图女战士、吐息 <https://baike.baidu.com/item/%E5%86%B0%E9%9B%AA%E5%AE%AB%E6%AE%BF/9579729> | 召唤宫女用线牵着两名班图战士傀儡，宫女死则全灭；毒弹攻击 | tether+shot |
| iceSprite | 冰精灵史苏克 | 无来源（原创设计） | 冰精灵史苏克与同伴之间拉出冰线，线上持续伤害减速；先杀一端断线 | shot+aoe+chain |
| aquiles | 冰影阿奎利斯 | 有来源：官方冰影阿奎利斯：用落冰攻击，无法抓取/浮空/倒地 <https://dnf.52pk.com/zl/737850.shtml> | 冰影阿奎利斯降下三团落冰，落地后留冰面减速区；冰之吐息横扫；免疫抓取与冰冻 | laser+pool |
| kruse | 雷剑克鲁斯 | 有来源：官方雷剑克鲁斯：APC，会剑魂的拔刀斩等技能 <https://baike.baidu.com/item/%E5%86%B0%E9%9B%AA%E5%AE%AB%E6%AE%BF/9579729> | 雷剑克鲁斯蓄力 1s 后拔刀突进，随后落雷；看到收刀架势就横移 | swipe+seq+rain |
| tulusElite | 图卢斯族精英战士 | 有来源：官方图卢斯族精英战士：抓投和眩晕；frontShield 为原创加成 <https://www.dnf.hk.cn/oiw/dungeons/62.html> | 图卢斯族精英战士举盾格挡正面，打背后或抓取才破盾；抓投加十字砸地 | swipe+grab+aoe+frontShield |

### 斯卡萨之巢（skasa_nest）

- 地图招牌：斯卡萨之巢：山顶散落冰龙卵，打碎会孵出幼龙并流出毒液（有来源参照）
- 规则：`{"use":"roomRule","kind":"ambush","from":"egg","n":2,"trigger":"hit","tell":0.8}`；配合：冰龙之卵被打碎后孵出 2 只斯卡萨幼龙并留下毒液区；寒冰蜘蛛与潜伏者守卵；不碰蛋就不孵
- 有来源：官方：斯卡萨把龙蛋分散在山上，幼龙监视入侵者；打破龙蛋流出的液体会中毒 <https://baike.baidu.com/item/%E6%96%AF%E5%8D%A1%E8%90%A8%E4%B9%8B%E5%B7%A2/9579936>
- 有来源：官方：怪物为图卢斯族战士、寒冰蜘蛛、寒冰潜伏者、幼龙；斯卡萨冰息屏幕变暗 <https://www.dnf.hk.cn/oiw/dungeons/62.html>

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| tulusWarrior | 图卢斯族战士 | 无来源（原创设计） | 图卢斯族战士挥拳后重拳砸地，震出一条笔直的冲击波；站在预警线外或跳起 | swipe+aoe |
| iceSpider | 寒冰蜘蛛 | 有来源：官方寒冰蜘蛛：下颚/针攻击，激光炮，远离同直线 <https://baike.baidu.com/item/%E6%96%AF%E5%8D%A1%E8%90%A8%E4%B9%8B%E5%B7%A2/9579936> | 寒冰蜘蛛抬头蓄力后喷出一条笔直激光炮；别和它在同一条 Z 线上，红线 1s | swipe+laser |
| iceLurker | 寒冰潜伏者 | 有来源：官方寒冰潜伏者：跃至高处、落下喷蛛丝团，影子处是死角 <https://baike.baidu.com/item/%E6%96%AF%E5%8D%A1%E8%90%A8%E4%B9%8B%E5%B7%A2/9579936> | 寒冰潜伏者跃上高处，落下时往你脚下吐蛛丝团减速区；站到落点影子处最安全 | seq+leap+pool |
| babySkasa | 斯卡萨幼龙 | 无来源（原创设计） | 斯卡萨幼龙在原地喷出一小团扇形冰息并射冰弹；站到它侧面 | shot+cone |
| tulusElite | 图卢斯族精英战士 | 有来源：官方图卢斯族精英战士：抓投和眩晕；frontShield 为原创加成 <https://www.dnf.hk.cn/oiw/dungeons/62.html> | 图卢斯族精英战士举盾格挡正面，打背后或抓取才破盾；抓投加十字砸地 | swipe+grab+aoe+frontShield |
| aquiles | 冰影阿奎利斯 | 有来源：官方冰影阿奎利斯：用落冰攻击，无法抓取/浮空/倒地 <https://dnf.52pk.com/zl/737850.shtml> | 冰影阿奎利斯降下三团落冰，落地后留冰面减速区；冰之吐息横扫；免疫抓取与冰冻 | laser+pool |

### 万年雪山深渊（abyss_snow）

- 地图招牌：万年雪山深渊：冻伤诅咒每 4 秒叠一层，4 层冻结，击杀怪物可驱散（无来源（原创设计））
- 规则：`{"use":"roomRule","kind":"curse","stack":1,"every":4,"max":4,"cleanse":"kill"}`；配合：冰霜哥布林成群送人头驱散诅咒；石巨人和雪魈血厚不易清；潜伏者与阿奎利斯拖时间
- 有来源：官方：深渊派对需破坏隐藏的封印之门，封印之门血量降到一定值时出现堕落守护者 <http://dnf.qq.com/book2011/gdc/10023/10037/37.shtml>
- 无来源（原创设计）：原创：curse 冻伤诅咒（击杀驱散）（官方未见对应描述，按本地原创设计）

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| frostGoblin | 冰霜哥布林 | 无来源（原创设计） | 冰霜哥布林摸走你一把金币后全速逃跑 5 秒，击杀掉回；追击或远程点杀 | swipe+steal |
| iceLurker | 寒冰潜伏者 | 有来源：官方寒冰潜伏者：跃至高处、落下喷蛛丝团，影子处是死角 <https://baike.baidu.com/item/%E6%96%AF%E5%8D%A1%E8%90%A8%E4%B9%8B%E5%B7%A2/9579936> | 寒冰潜伏者跃上高处，落下时往你脚下吐蛛丝团减速区；站到落点影子处最安全 | seq+leap+pool |
| aquiles | 冰影阿奎利斯 | 有来源：官方冰影阿奎利斯：用落冰攻击，无法抓取/浮空/倒地 <https://dnf.52pk.com/zl/737850.shtml> | 冰影阿奎利斯降下三团落冰，落地后留冰面减速区；冰之吐息横扫；免疫抓取与冰冻 | laser+pool |
| stormGolem | 暴风石巨人 | 无来源（原创设计） | 暴风石巨人倒下后留下残骸堆，4 秒后半血复活；3 下补刀残骸或击飞让它碎掉 | swipe+aoe+rebuild |
| bantuMedusa | 勇士美杜莎莎 | 有来源：官方（韩服）：石化气体判定高 <https://seore.org/w/%EB%B0%98%ED%88%AC%EC%A1%B1(%EB%8D%98%EC%A0%84%20%EC%95%A4%20%ED%8C%8C%EC%9D%B4%ED%84%B0)> | 勇士美杜莎莎蓄力放出石化凝视，必须背对她；追踪蛇弹 | swipe+shot+mech |
| snowApe | 雪魈 | 无来源（原创设计） | 雪魈猛拍地面后潜进雪堆，雪堆沿地面追你，停下后红圈 0.7s 破雪冲出击飞 | swipe+burrow |

### 本组未进入任何怪物表的种类（精英 / 备用）

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| frostGiantLik | 寒冰巨人 | 无来源（原创设计） | 寒冰巨人倒下碎成两只小冰巨人，周身冰息减速地面；重拳与抓摔 | swipe+grab+pool+splitDeath |

## 诺斯玛尔 · 天界根特 / 远古地下城

### 堕落的盗贼（fallen_bandits）

- 地图招牌：被诅咒的市政厅每隔一会儿从大门放出新的疯狂盗匪，必须砸掉它（有来源参照）
- 规则：`{"use":"roomRule","kind":"ambush","from":"door","n":2,"trigger":"timer","interval":12,"tell":0.8,"obj":{"kind":"cursedHall","hp":6,"note":"市政厅被打碎后停止刷怪"}}`；配合：盗贼类持续涌入，妖变的石像与猎犬守在大门口
- 有来源：堕落的盗贼里被诅咒的市政厅会不断放出疯狂盗匪，要尽快解决它 <https://baike.baidu.com/item/%E5%A0%95%E8%90%BD%E7%9A%84%E7%9B%97%E8%B4%BC/2108161>

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| madBandit | 疯狂盗贼 | 无来源（原创设计） | 伸手偷金币后拔腿就跑，逃出屏幕金币就没了 | swipe+steal |
| madBanditF | 疯狂女盗贼 | 有来源：疯狂女盗贼：3way小刀投掷、瞬闪、反技 <https://dnf.52pk.com/zl/738204.shtml> | 扔出三向飞刀后向后瞬闪拉开，被贴身会瞬闪到背后 | swipe+retreatShot+blink |
| banditGang | 疯狂盗贼团 | 无来源（原创设计） | 同伙在身边倒下会狂暴 6 秒，抓取后摔出 | swipe+grab+bond |
| cursedStone | 妖变的石头 | 有来源：妖变的石像吐出把人炸飞的炸弹 <https://baike.baidu.com/item/%E5%A0%95%E8%90%BD%E7%9A%84%E7%9B%97%E8%B4%BC/2108161> | 吐出一枚带引信的黑炸弹，打碎它可拆弹，否则 2.5s 后把人炸飞 | swipe+plant |
| quakeHound | 魔震的猎犬 | 有来源：摩震的猎犬：近距离攻击，受到远距离攻击会霸体化 <https://dnf.52pk.com/zl/738204.shtml> | 被远程攻击时霸体化直接扑上来 | swipe+leap |
| shiningSaji | 闪灵萨吉 | 有来源：闪灵萨吉：分身突击、诅咒烟雾 <https://baike.baidu.com/item/%E5%A0%95%E8%90%BD%E7%9A%84%E7%9B%97%E8%B4%BC/2108161> | 分出两个分身围攻，本体死则分身消失；留下遮视野烟雾 | seq+tether+pool |

### 「迷乱之村」哈穆林（hamelin）

- 地图招牌：鼠洞遍地，踩到洞口边缘群鼠会从土里一起钻出（无来源（原创设计））
- 规则：`{"use":"roomRule","kind":"ambush","from":"burrow","n":4,"trigger":"step","tell":0.8}`；配合：巨鼠与食人鼠从洞里窜出，盗贼在后排扔刀
- 有来源：哈穆林领主魔笛使者皮特会吹笛召唤鼠群，音符颜色决定模式 <https://dnf.52pk.com/zl/738204.shtml>

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| giantRat | 巨鼠 | 无来源（原创设计） | 一见脚步就钻进地里，土包移动后从脚下窜出咬人 | swipe+burrow |
| maneater | 食人鼠 | 有来源：食人鼠：近接啃咬攻击 <https://dnf.52pk.com/zl/738204.shtml> | 锁定后跳起追踪落地，落点红圈 | swipe+leap |
| madBanditF | 疯狂女盗贼 | 有来源：疯狂女盗贼：3way小刀投掷、瞬闪、反技 <https://dnf.52pk.com/zl/738204.shtml> | 扔出三向飞刀后向后瞬闪拉开，被贴身会瞬闪到背后 | swipe+retreatShot+blink |
| madBandit | 疯狂盗贼 | 无来源（原创设计） | 伸手偷金币后拔腿就跑，逃出屏幕金币就没了 | swipe+steal |
| ratmanSiu | 鼠头人西乌 | 无来源（原创设计） | 召唤巨鼠群，并在目标位置投毒雾区 | swipe+summon+pool |
| rokusha | 老鼠商人洛克沙 | 无来源（原创设计） | 抛出金币炸弹后后撤，再放金币雨 | retreatShot+rain |

### 诺斯玛尔深渊（abyss_norsemar）

- 地图招牌：深渊：封印之门不断给全体玩家叠诅咒，必须砸掉封印之门（有来源参照）
- 规则：`{"use":"roomRule","kind":"curse","stack":1,"every":6,"max":4,"cleanse":"altar","altar":{"kind":"sealGate","hp":5,"note":"砸碎封印之门清空诅咒"}}`；配合：满层时受罚，怪物守在门前（猎犬、石像压制站位）
- 有来源：诺斯玛尔深渊在堕落的盗贼与哈穆林开启，深渊派对需破坏隐藏的封印之门 <https://dnf.52pk.com/zl/784036_4.shtml>

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| quakeHound | 魔震的猎犬 | 有来源：摩震的猎犬：近距离攻击，受到远距离攻击会霸体化 <https://dnf.52pk.com/zl/738204.shtml> | 被远程攻击时霸体化直接扑上来 | swipe+leap |
| maneater | 食人鼠 | 有来源：食人鼠：近接啃咬攻击 <https://dnf.52pk.com/zl/738204.shtml> | 锁定后跳起追踪落地，落点红圈 | swipe+leap |
| banditGang | 疯狂盗贼团 | 无来源（原创设计） | 同伙在身边倒下会狂暴 6 秒，抓取后摔出 | swipe+grab+bond |
| cursedStone | 妖变的石头 | 有来源：妖变的石像吐出把人炸飞的炸弹 <https://baike.baidu.com/item/%E5%A0%95%E8%90%BD%E7%9A%84%E7%9B%97%E8%B4%BC/2108161> | 吐出一枚带引信的黑炸弹，打碎它可拆弹，否则 2.5s 后把人炸飞 | swipe+plant |
| madBandit | 疯狂盗贼 | 无来源（原创设计） | 伸手偷金币后拔腿就跑，逃出屏幕金币就没了 | swipe+steal |
| dogmanHado | 犬人哈多 | 有来源：犬人哈多被攻击时会闪到背后攻击，并召猎犬 <https://baike.baidu.com/item/%E5%A0%95%E8%90%BD%E7%9A%84%E7%9B%97%E8%B4%BC/2108161> | 被盯上后第一下攻击会瞬闪到背后反击，并召猎犬 | swipe+summon+sidestep |
| ratmanSiu | 鼠头人西乌 | 无来源（原创设计） | 召唤巨鼠群，并在目标位置投毒雾区 | swipe+summon+pool |

### 根特外围（gent_outskirts）

- 地图招牌：房间里有几根立柱和掩体，远程弹药被挡，但掩体会被打碎（有来源参照）
- 规则：`{"use":"roomRule","kind":"cover","count":5,"hp":5,"blocks":"projectile","rebuild":false}`；配合：卡勒特射手躲在掩体后射击，近战绕后或打碎掩体
- 有来源：根特外围房间里有掩体，一般士兵和火种团员的子弹无法穿透 <http://www.dubu.com.cn/html/zhuanqu/dnf/201007/17455.shtml>

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| kartelGunner | 卡勒特弹药兵 | 有来源：一般士兵的子弹无法穿透房间中的掩体 <http://www.dubu.com.cn/html/zhuanqu/dnf/201007/17455.shtml> | 边退边打直射，再齐射三连 | retreatShot+shot |
| kartelGrenadier | 卡勒特放火兵 | 无来源（原创设计） | 投燃烧弹，落点留下燃烧地面 | shot+pool |
| kartelMedic | 卡勒特医疗兵 | 有来源：卡勒特医疗兵会给场上任意一个怪物回复少量血量 <https://dnf.qq.com/cp/a20131105strategy/page02.shtml> | 读条 1s 后给最近的受伤同伴回血并拉出一条线，被打断则取消 | buff+shot |
| rx78 | RX-78 追击者 | 有来源：苏雷德召唤 RX-78 追击者，血量低 <http://www.dubu.com.cn/html/zhuanqu/dnf/201007/17453.shtml> | 追击者贴身自爆，死亡前 0.8s 闪烁 | swipe |
| flameCorps | 炙炎魔团团员 | 无来源（原创设计） | 向前喷射火焰锥，并呼叫燃烧弹雨 | cone+rain |

### 根特东门（gent_east）

- 地图招牌：机动战斗队定时从东门增援，每一波更快，不清完也推进（无来源（原创设计））
- 规则：`{"use":"roomRule","kind":"timer","waves":3,"interval":14,"escalate":"speed","clearGate":false}`；配合：摩托车兵随波次加速，后方射手压制

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| kartelRider | 卡勒特摩托车兵 | 有来源：摩托车撞击前方，多次伤害，速度极快 <http://www.dubu.com.cn/html/zhuanqu/dnf/201007/17453.shtml> | 连续两次撞击冲锋，撞墙眩晕，并留下油迹 | dash |
| kartelGunner | 卡勒特弹药兵 | 有来源：一般士兵的子弹无法穿透房间中的掩体 <http://www.dubu.com.cn/html/zhuanqu/dnf/201007/17455.shtml> | 边退边打直射，再齐射三连 | retreatShot+shot |
| kartelMedic | 卡勒特医疗兵 | 有来源：卡勒特医疗兵会给场上任意一个怪物回复少量血量 <https://dnf.qq.com/cp/a20131105strategy/page02.shtml> | 读条 1s 后给最近的受伤同伴回血并拉出一条线，被打断则取消 | buff+shot |
| kartelGrenadier | 卡勒特放火兵 | 无来源（原创设计） | 投燃烧弹，落点留下燃烧地面 | shot+pool |
| kartelVanguard | 卡勒特强化先锋卫队 | 有来源：卡勒特先锋卫队：霸体，盾牌推击 <https://www.dnfziliao.com/monster/nanmen.asp> | 正面完全格挡，绕背、抓取或重击破盾，盾推击把人推开 | swipe+aoe+frontShield |

### 根特南门（gent_south）

- 地图招牌：GT-9600 的防御模式：全体怪物周期性披护盾，只有窗口期可伤（无来源（原创设计））
- 规则：`{"use":"roomRule","kind":"shell","layers":3,"vulnerableEvery":10,"window":2.5}`；配合：盾兵、炮台、腐蚀团配合；窗口期爆发输出

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| kartelGunner | 卡勒特弹药兵 | 有来源：一般士兵的子弹无法穿透房间中的掩体 <http://www.dubu.com.cn/html/zhuanqu/dnf/201007/17455.shtml> | 边退边打直射，再齐射三连 | retreatShot+shot |
| corroder | 腐蚀弹头团团员 | 有来源：腐蚀弹头团团员：群体机枪扫射，场景有障碍物可作掩体 <https://www.dnfziliao.com/monster/nanmen.asp> | 机枪扫射跳起可躲，五连毒弹腐蚀 | laser+shot |
| kartelVanguard | 卡勒特强化先锋卫队 | 有来源：卡勒特先锋卫队：霸体，盾牌推击 <https://www.dnfziliao.com/monster/nanmen.asp> | 正面完全格挡，绕背、抓取或重击破盾，盾推击把人推开 | swipe+aoe+frontShield |
| heavenCannon | 天堂炮 | 有来源：天堂炮：射程较远的炮弹，固定不动，只在 GT-9600 图出现 <https://www.dnfziliao.com/monster/nanmen.asp> | 固定炮台，红圈提示后连续四发炮击 | shot+rain |
| kartelMedic | 卡勒特医疗兵 | 有来源：卡勒特医疗兵会给场上任意一个怪物回复少量血量 <https://dnf.qq.com/cp/a20131105strategy/page02.shtml> | 读条 1s 后给最近的受伤同伴回血并拉出一条线，被打断则取消 | buff+shot |
| kartelGrenadier | 卡勒特放火兵 | 无来源（原创设计） | 投燃烧弹，落点留下燃烧地面 | shot+pool |

### 比尔马克帝国试验场（bilmark）

- 地图招牌：试验场两拨实验体互相打斗：猫妖类对牛头与机械（无来源（原创设计））
- 规则：`{"use":"roomRule","kind":"faction","a":["tauCalf","ivan","bmRobot"],"b":["bloodCat","fickleCat","hanik"],"infight":true}`；配合：玩家可拉仇恨坐收渔利，牛头统帅光环让 A 方更强

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| bloodCat | 嗜血猫妖 | 有来源：嗜血猫妖：出血效果的跳跃攻击，攻击速度快 <https://dnf.52pk.com/zl/731872.shtml> | 跳扑攻击附带出血，扑前压低身体 | swipe+dash |
| fickleCat | 善变猫妖 | 有来源：善变猫妖：受到攻击时随机决定攻击时的属性（属性变换为官方，此处以闪避代替） <https://dnf.52pk.com/zl/731872.shtml> | 被攻击后闪到侧面反爪，并随机换位突袭 | swipe+seq+sidestep |
| tauCalf | 幼小牛头 | 有来源：小型牛头兵越多，牛头统帅越强 <https://dnf.52pk.com/zl/731872.shtml> | 同伴牛头死亡时愤怒冲锋 | swipe+dash+bond |
| ivan | 疯狂伊凡 | 有来源：疯狂伊凡：受到远程攻击霸体化，血量降低追着玩家自爆 <https://dnf.52pk.com/zl/731872.shtml> | 近身冒出火光灼烧，低血量追着自爆，近战才能打 | swipe+explode |
| bmRobot | 实验机器人 | 无来源（原创设计） | 相邻机器人之间拉电弧，连线上持续伤害 | shot+chain |
| ivanColonel | 疯狂伊凡上校 | 有来源：疯狂伊凡上校：一直霸体，HP 降低时高速移动加自爆 <https://dnf.52pk.com/zl/731872.shtml> | 一直霸体，低血量高速冲上来自爆 | swipe+shot+explode |
| hanik | 倔强的哈尼克 | 有来源：倔强的哈尼克：HP 降到一定数值以下增加移动速度和霸体 <https://dnf.52pk.com/zl/731872.shtml> | 血量低于 35% 时全身亮起霸体并加速 | swipe+aoe+buff |

### 悲鸣洞穴（wailing_cave）

- 地图招牌：洞穴里有紫色法阵，阵内怪物无敌，打碎中间骷髅图腾才能破阵（有来源参照）
- 规则：`{"use":"roomRule","kind":"ward","n":2,"r":130,"core":{"hp":3,"kind":"skullTotem"},"effect":"阵内怪物无敌","tell":"紫圈脉动","official":true}`；配合：法布罗队长在阵内复活队员，幼虫群互相吞食，需要先打图腾
- 有来源：悲鸣洞穴有紫阵，阵内单位无敌，需先打掉中间的骷髅 <https://baike.baidu.com/item/%E6%82%B2%E9%B8%A3%E6%B4%9E%E7%A9%B4/5753711>

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| jungleZombie | 丛林僵尸 | 无来源（原创设计） | 倒下 4 秒后复活半血，打碎残骸 3 下才死透 | swipe+grab+rebuild |
| graveDigger | 盗墓者 | 无来源（原创设计） | 潜入地下穿梭，从脚下挖出 | swipe+burrow |
| larva | 戮蛊幼虫 | 有来源：戮蛊幼虫会互相吞食，恢复 HP 并演变成成虫 <https://baike.baidu.com/item/%E6%82%B2%E9%B8%A3%E6%B4%9E%E7%A9%B4/5753711> | 死后附近的幼虫吞食同伴恢复并狂暴 | swipe+bond |
| fabroMember | 法布罗队员 | 有来源：杀死队长后发掘者会在房间各处乱跑然后消失 <https://baike.baidu.com/item/%E6%82%B2%E9%B8%A3%E6%B4%9E%E7%A9%B4/5753711> | 队长死亡后惊慌逃跑 5 秒 | swipe+dash+bond |
| fabroCaptain | 法布罗队长 | 有来源：队长不死则发掘者无限复活，必须优先干掉 <https://baike.baidu.com/item/%E6%82%B2%E9%B8%A3%E6%B4%9E%E7%A9%B4/5753711> | 举杖 1s 让倒下的队员以半血复活 | swipe+buff+raise |
| apophis | 魔剑阿波菲斯 | 有来源：魔剑阿波菲斯：魔剑插地后发掘者变为魔剑傀儡 <https://baike.baidu.com/item/%E6%82%B2%E9%B8%A3%E6%B4%9E%E7%A9%B4/5753711> | 魔剑插地，让两个发掘者变成崩塌的傀儡 | swipe+tether+aoe |
| adultBug | 戮蛊成虫 | 有来源：幼虫互相吞食并演变成成虫 <https://baike.baidu.com/item/%E6%82%B2%E9%B8%A3%E6%B4%9E%E7%A9%B4/5753711> | 死后裂成三只幼虫 | swipe+shot+splitDeath |
| kain | 骷髅凯恩 | 有来源：骷髅凯恩：地面出现跟踪的眩晕黄圈；召唤物死亡会回大量 HP <https://baike.baidu.com/item/%E6%82%B2%E9%B8%A3%E6%B4%9E%E7%A9%B4/5753711> | 脚下追踪光圈落下，召唤物死亡会为他回血 | swipe+aoe+bond |

### 本组未进入任何怪物表的种类（精英 / 备用）

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| tauCommander | 牛头统帅 | 有来源：牛头统帅：受远距离攻击霸体突进，小牛头越多能力越强 <https://dnf.52pk.com/zl/731872.shtml> | 头顶红色光环让周围小牛头加速狂暴；受远程攻击会霸体突进 | swipe+dash+aura |

## 天界 · 海上列车

### 列车上的海贼（sea_pirates）

- 地图招牌：列车甲板上的舱门：踩到铁门就有鳄鱼和人鱼从下面蹦出来夹击。（有来源参照）
- 规则：`{"use":"roomRule","kind":"ambush","from":"door","n":2,"trigger":"step","tell":0.8}`；配合：舱门蹦出鳄鱼投枪兵跳起抛枪、人鱼战士近战冲上来；海盗船炮台在远处开火，空空伊在甲板上乱窜。
- 有来源：官方：列车甲板地面有铁门，踩上褐色铁门会跳出海里的人鱼；绿色铁门要等刃牙鳄鱼打开才会放出鳄鱼投枪兵，需要打坏铁门才能关上。 <https://tcatmon.com/wiki/%EC%97%B4%EC%B0%A8_%EC%9C%84%EC%9D%98_%ED%95%B4%EC%A0%81>
- 有来源：官方：甲板舱门会不时跳出几只鳄鱼到空中向玩家掷标枪，打乱节奏；海上的海盗船会向玩家开炮，容易躲避。 <https://news.7k7k.com/content/20110613/141908.html>
- 有来源：官方：领主黑鳞莫贝尼的招式含插图腾、召鸟、霸体旋转突进（本组不改领主）。 <https://news.7k7k.com/content/20110630/141781.html>

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| seaPirate | 铁鳞海贼 | 无来源（原创设计） | 举钩索把玩家拽到跟前再近战：看到钩子红圈就横移或侧闪，被拽后立刻拉开距离。 | swipe+pull |
| spearPirate | 投枪海贼 | 有来源：官方雄鱼人投枪矛并投小鱼，踩上小鱼僵直。 <https://www.dnfziliao.com/monster/xibuxian.asp> | 投枪后立刻向后撤一步并在你脚边撒小鱼：追上去或把他堵在车厢边缘。 | retreatShot+aoe |
| bleedPirate | 鱼弹海贼 | 无来源（原创设计） | 鱼弹扇射后给你头顶挂“血腥味”倒数，倒数期间必须一直移动，站定掉血。 | shot+mark |
| blueMermaid | 蓝色人鱼 | 有来源：官方人鱼术士给自身与周围人鱼套泡沫护盾（对玩家无色大招有反应，尸体仍在也会触发）。 <https://tcatmon.com/wiki/%EC%97%B4%EC%B0%A8_%EC%9C%84%EC%9D%98_%ED%95%B4%EC%A0%81> | 同伴在她附近死亡时她立刻“泡沫护甲”给周围同伴套盾，先杀她或同时清场。 | buff+shot+bond |
| kongkong | 小人鱼空空 | 有来源：官方空空伊有鱼尾跃起攻击与四方落下爆弹的回避攻击。 <https://www.dnfziliao.com/monster/xibuxian.asp> | 小空空跃起甩尾，死亡时四方落下小爆弹：别在尸体边站太久。 | swipe+leap |
| crocPirate | 鳄鱼海贼 | 有来源：官方鳄鱼投枪兵跳起瞄准抛枪，落点提前显示，出血。 <https://tcatmon.com/wiki/%EC%97%B4%EC%B0%A8_%EC%9C%84%EC%9D%98_%ED%95%B4%EC%A0%81> | 跳起瞄准你抛出带出血的标枪，落点红圈提前显示。 | swipe+shot |
| pirateCannon | 海盗船炮 | 有来源：官方海盗船开炮，弹道易躲。 <https://news.7k7k.com/content/20110613/141908.html> | 固定炮台，三发弹着点红圈1.3s后落地；近身打坏炮身就停火。 | rain+shot |

### 夺回西部线（west_line）

- 地图招牌：车厢里蒸汽管周期性喷出白色蒸汽区，盾卫与锅炉一起守车厢。（无来源（原创设计））
- 规则：`{"use":"roomRule","kind":"hazard","zone":"steam","every":6,"n":3,"r":70,"windup":1,"linger":4,"dmg":0.5,"track":false}`；配合：过热锅炉自己也喷蒸汽，盾卫站在蒸汽区边缘逼玩家绕背；火焰兵在蒸汽里射击。
- 有来源：官方：夺回西部线里“靠海的窗户”接近后会有怪物砸窗跳进来；有宝物箱蹦出怪物；怪物以人鱼、海龟为主。 <https://www.dnfziliao.com/monster/xibuxian.asp>
- 无来源（原创设计）：原创：车厢蒸汽管周期性喷出蒸汽区（地面区域，蒸汽与过热锅炉呼应），不是官方机制。

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| ktMarine | 卡勒特海兵 | 有来源：官方卡勒特普通士兵有5发弹药，打完变近战。 <https://www.dnfziliao.com/monster/fangyuzhan.asp> | 连射5发后进入换弹空档（头顶弹夹图标），空档只能近战。 | seq+swipe |
| ktFlamer | 卡勒特火焰兵 | 有来源：官方防火兵为投掷手榴弹+弹药打完近战；本游戏的喷射扇形为原创延伸。 <https://www.dnfziliao.com/monster/fangyuzhan.asp> | 喷火扇形：预警扇形0.8s后持续喷1.2s，能点燃地面的油。 | cone+swipe |
| ktShield | 卡勒特盾卫 | 无来源（原创设计） | 正面盾牌完全格挡并弹反火花，绕背、抓取、击倒或重击破盾眩晕1.2s。 | swipe+aoe+frontShield |
| steamBoiler | 过热的锅炉 | 无来源（原创设计） | 受击会叠压力，满5层自行放蒸汽冲击；同时有定时过热爆炸。 | explode+pool |
| kartelMedic | 卡勒特医疗兵 | 有来源：卡勒特医疗兵会给场上任意一个怪物回复少量血量 <https://dnf.qq.com/cp/a20131105strategy/page02.shtml> | 读条 1s 后给最近的受伤同伴回血并拉出一条线，被打断则取消 | buff+shot |
| spearPirate | 投枪海贼 | 有来源：官方雄鱼人投枪矛并投小鱼，踩上小鱼僵直。 <https://www.dnfziliao.com/monster/xibuxian.asp> | 投枪后立刻向后撤一步并在你脚边撒小鱼：追上去或把他堵在车厢边缘。 | retreatShot+aoe |
| blueMermaid | 蓝色人鱼 | 有来源：官方人鱼术士给自身与周围人鱼套泡沫护盾（对玩家无色大招有反应，尸体仍在也会触发）。 <https://tcatmon.com/wiki/%EC%97%B4%EC%B0%A8_%EC%9C%84%EC%9D%98_%ED%95%B4%EC%A0%81> | 同伴在她附近死亡时她立刻“泡沫护甲”给周围同伴套盾，先杀她或同时清场。 | buff+shot+bond |

### 雾都赫伊斯（heis）

- 地图招牌：雾都街头：场地里立着三堆砖墙，机枪手和狙击手逼你躲掩体。（有来源参照）
- 规则：`{"use":"roomRule","kind":"cover","count":3,"hp":4,"blocks":"both","rebuild":false}`；配合：机枪手架在远端扫线，艾丽格红色准星要求躲到砖堆后，海兵在掩体后探头射击。
- 有来源：官方：狙击手艾丽格的强力狙击会让屏幕出现红色瞄准镜，需躲在场地里的砖墙/砖堆后面才能躲过。 <http://dnf.kuai8.com/gonglue/423699.html>
- 有来源：官方：雾都小怪以矮人、暴走族、无法者为主；暴走族摩托车形态打死后下车再战；怪力无法者扔油桶。 <https://dnf.17173.com/content/2014-06-27/1403884691.shtml>
- 无来源（原创设计）：原创：雾都的掩体点数、数量和HP为原创参数，官方是场地上的两面破砖墙。

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| ktMarine | 卡勒特海兵 | 有来源：官方卡勒特普通士兵有5发弹药，打完变近战。 <https://www.dnfziliao.com/monster/fangyuzhan.asp> | 连射5发后进入换弹空档（头顶弹夹图标），空档只能近战。 | seq+swipe |
| ktGunner | 卡勒特机枪手 | 有来源：官方机枪兵只能朝一个方向射击，无法转身。 <https://www.dnfziliao.com/monster/fangyuzhan.asp> | 架起机枪锁定一个方向：先出长条红线，1.2s后一整条线持续扫，不转向。 | laser |
| ktFlamer | 卡勒特火焰兵 | 有来源：官方防火兵为投掷手榴弹+弹药打完近战；本游戏的喷射扇形为原创延伸。 <https://www.dnfziliao.com/monster/fangyuzhan.asp> | 喷火扇形：预警扇形0.8s后持续喷1.2s，能点燃地面的油。 | cone+swipe |
| kartelMedic | 卡勒特医疗兵 | 有来源：卡勒特医疗兵会给场上任意一个怪物回复少量血量 <https://dnf.qq.com/cp/a20131105strategy/page02.shtml> | 读条 1s 后给最近的受伤同伴回血并拉出一条线，被打断则取消 | buff+shot |
| pipeJoe | 派普·乔 | 有来源：官方派普·乔极高物防（需打舵轮开门），肚子撞击与3连砍。 <https://www.dnfziliao.com/monster/heiz.asp> | 肥胖精英“防御极高”：只有抓取能打出硬直；肚皮撞冲击波。 | swipe+aoe+grab |
| pierre | 兜风皮埃尔 | 有来源：官方皮埃尔投3把飞刀（出血），召唤机械人放毒气 / 爆炸。 <https://www.dnfziliao.com/monster/heiz.asp> | 丢飞刀后在你脚边放两台毒气机械人，机械人接近或到点放毒气出血。 | shot+plant |
| sniperAlleg | 狙击手艾丽格 | 有来源：官方强力狙击红色瞄准镜，需躲到砖墙后面。 <http://dnf.kuai8.com/gonglue/423699.html> | 蹲下无敌+红色准星锁定你的位置：必须躲到掩体后才不吃高伤狙击。 | mark+shot+blink |

### 决战阿登高地（arden）

- 地图招牌：阿登高地战场：每隔几秒落下一堆汽油桶，火焰兵一喷就连环起火。（无来源（原创设计））
- 规则：`{"use":"roomRule","kind":"hazard","zone":"oil","every":7,"n":2,"r":70,"windup":1,"linger":8,"dmg":0,"track":false}`；配合：火焰兵喷射点燃油区连环爆炸，特雷克的地雷和伯纳的闪现会把人逼进油区。
- 有来源：官方：阿登高地怪物为人类狩猎者（毒针）、铁链暴走族、无法者（徒手无法者把场地油桶扔向玩家）、卡勒特暗杀团。 <http://dnf.17173.com/content/2014-06-27/1403884693.shtml>
- 无来源（原创设计）：原创：阿登高地油区由 hazard oil 表达，火焰兵喷火点燃油区连环爆炸；官方只有“扔油桶”的描述。

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| ktMarine | 卡勒特海兵 | 有来源：官方卡勒特普通士兵有5发弹药，打完变近战。 <https://www.dnfziliao.com/monster/fangyuzhan.asp> | 连射5发后进入换弹空档（头顶弹夹图标），空档只能近战。 | seq+swipe |
| ktFlamer | 卡勒特火焰兵 | 有来源：官方防火兵为投掷手榴弹+弹药打完近战；本游戏的喷射扇形为原创延伸。 <https://www.dnfziliao.com/monster/fangyuzhan.asp> | 喷火扇形：预警扇形0.8s后持续喷1.2s，能点燃地面的油。 | cone+swipe |
| ktShield | 卡勒特盾卫 | 无来源（原创设计） | 正面盾牌完全格挡并弹反火花，绕背、抓取、击倒或重击破盾眩晕1.2s。 | swipe+aoe+frontShield |
| kartelMedic | 卡勒特医疗兵 | 有来源：卡勒特医疗兵会给场上任意一个怪物回复少量血量 <https://dnf.qq.com/cp/a20131105strategy/page02.shtml> | 读条 1s 后给最近的受伤同伴回血并拉出一条线，被打断则取消 | buff+shot |
| ktGunner | 卡勒特机枪手 | 有来源：官方机枪兵只能朝一个方向射击，无法转身。 <https://www.dnfziliao.com/monster/fangyuzhan.asp> | 架起机枪锁定一个方向：先出长条红线，1.2s后一整条线持续扫，不转向。 | laser |
| trek | 告密者特雷克 | 有来源：官方特雷克埋设地雷（束缚）、召唤红/黄飞行机器人。 <http://dnf.17173.com/content/2014-06-27/1403884693.shtml> | 撒下束缚地雷并召唤自爆机器人：踩雷定身，先拆雷再杀他。 | plant+summon+blink |
| berner | 狂徒伯纳 | 有来源：官方伯纳高速位移留残影，最终一定闪到玩家身后，受击也会发动，出血。 <http://dnf.17173.com/content/2014-06-27/1403884693.shtml> | 被你攻击或接近时留下残影闪到你背后，并立即出手连斩。 | swipe+buff+sidestep |
| haas | 双枪哈斯 | 有来源：官方哈斯有无敌pose下的属性弹（含冰冻弹、银弹眩晕）、瞬步攻击。 <https://m.dnfziliao.com/monster/aldan.asp> | 无敌pose后打出冰冻属性弹；弹道慢但会冻结，另保留瞬步+近身爆射。 | shot+seq |

### 海上列车深渊（abyss_train）

- 地图招牌：深渊派对：房间中央的深渊柱子，击打后分三波刷出海陆混编怪。（有来源参照）
- 规则：`{"use":"roomRule","kind":"ambush","from":"statue","n":3,"trigger":"hit","tell":0.8}`；配合：每一波用不同怪混编（海贼系 / 卡勒特系），人鱼术士和卫生兵会互相护盾回血，需要一次清掉。
- 有来源：官方：海上列车深渊派对进入后第4个房间出现深渊柱子；清掉原有怪物后攻击柱子，依次出现三波深渊怪物（若干小怪、宇宙恶魔、APC）。 <https://dnf.qq.com/act/a20121026gbook/dgs05.html>
- 无来源（原创设计）：原创：深渊柱子的三波怪沿用官方三波结构，但把怪池换成海上列车全系怪混编。

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| ktMarine | 卡勒特海兵 | 有来源：官方卡勒特普通士兵有5发弹药，打完变近战。 <https://www.dnfziliao.com/monster/fangyuzhan.asp> | 连射5发后进入换弹空档（头顶弹夹图标），空档只能近战。 | seq+swipe |
| ktGunner | 卡勒特机枪手 | 有来源：官方机枪兵只能朝一个方向射击，无法转身。 <https://www.dnfziliao.com/monster/fangyuzhan.asp> | 架起机枪锁定一个方向：先出长条红线，1.2s后一整条线持续扫，不转向。 | laser |
| ktFlamer | 卡勒特火焰兵 | 有来源：官方防火兵为投掷手榴弹+弹药打完近战；本游戏的喷射扇形为原创延伸。 <https://www.dnfziliao.com/monster/fangyuzhan.asp> | 喷火扇形：预警扇形0.8s后持续喷1.2s，能点燃地面的油。 | cone+swipe |
| kartelMedic | 卡勒特医疗兵 | 有来源：卡勒特医疗兵会给场上任意一个怪物回复少量血量 <https://dnf.qq.com/cp/a20131105strategy/page02.shtml> | 读条 1s 后给最近的受伤同伴回血并拉出一条线，被打断则取消 | buff+shot |
| crocPirate | 鳄鱼海贼 | 有来源：官方鳄鱼投枪兵跳起瞄准抛枪，落点提前显示，出血。 <https://tcatmon.com/wiki/%EC%97%B4%EC%B0%A8_%EC%9C%84%EC%9D%98_%ED%95%B4%EC%A0%81> | 跳起瞄准你抛出带出血的标枪，落点红圈提前显示。 | swipe+shot |
| blueMermaid | 蓝色人鱼 | 有来源：官方人鱼术士给自身与周围人鱼套泡沫护盾（对玩家无色大招有反应，尸体仍在也会触发）。 <https://tcatmon.com/wiki/%EC%97%B4%EC%B0%A8_%EC%9C%84%EC%9D%98_%ED%95%B4%EC%A0%81> | 同伴在她附近死亡时她立刻“泡沫护甲”给周围同伴套盾，先杀她或同时清场。 | buff+shot+bond |
| seaPirate | 铁鳞海贼 | 无来源（原创设计） | 举钩索把玩家拽到跟前再近战：看到钩子红圈就横移或侧闪，被拽后立刻拉开距离。 | swipe+pull |
| pierre | 兜风皮埃尔 | 有来源：官方皮埃尔投3把飞刀（出血），召唤机械人放毒气 / 爆炸。 <https://www.dnfziliao.com/monster/heiz.asp> | 丢飞刀后在你脚边放两台毒气机械人，机械人接近或到点放毒气出血。 | shot+plant |
| pipeJoe | 派普·乔 | 有来源：官方派普·乔极高物防（需打舵轮开门），肚子撞击与3连砍。 <https://www.dnfziliao.com/monster/heiz.asp> | 肥胖精英“防御极高”：只有抓取能打出硬直；肚皮撞冲击波。 | swipe+aoe+grab |

### 本组未进入任何怪物表的种类（精英 / 备用）

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| crocMate | 副船长鳄鱼 | 有来源：官方刃牙甩牙降速且可叠加，并开铁门召鳄鱼。 <https://tcatmon.com/wiki/%EC%97%B4%EC%B0%A8_%EC%9C%84%EC%9D%98_%ED%95%B4%EC%A0%81> | 甩出的鳄牙落地成减速区（可叠加），并敲开舱门放出鳄鱼兵：先清牙区位置再站稳。 | swipe+pool+summon |

## 时空之门

### 格兰之火（grand_fire）

- 地图招牌：地面周期性喷出烈焰区，火线遍地，站桩必烧（有来源参照）
- 规则：`{"use":"roomRule","kind":"hazard","zone":"fire","every":7.5,"n":4,"r":60,"windup":1,"linger":4,"dmg":0.5,"track":false}`；配合：火瓶哥布林与火精灵把玩家逼进火区，树精的根须困住人站火区；火系怪不受火区伤害
- 有来源：官方：格兰之火一图的怪扔火瓶，火焰沿X轴燃烧，站在正前方会吃满；BOSS乌塔拉吸气时地图边缘的火会变大，不能靠近 <http://www.onijiang.com/bdcch.html>
- 有来源：官方：树上的精灵站在树上扔飞镖，命中会进入束缚状态；落地后读条，周围树叶乱飞 <http://www.onijiang.com/bdcch.html>
- 有来源：官方：下方路线的绿名怪会霸体并且满地放火；树上妖精是开图杀手 <https://news.4399.com/gonglue/dnf/xinde/201302-20-241014.html>
- 无来源（原创设计）：原创：地图招牌=周期性烈焰地面（hazard fire），官方只有火瓶落火和边缘火焰变大，没有周期性地面火区

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| fireGoblin | 燃烧的哥布林 | 有来源：官方扔火瓶怪火焰沿X轴燃烧，近身打不到 <http://www.onijiang.com/bdcch.html> | 投掷火瓶后退一步再扔，火瓶落地留下4秒火堆；站在它正前方吃满，贴脸反而安全 | swipe+retreatShot |
| fireSpirit | 火焰精灵 | 有来源：官方树上精灵远程骚扰束缚，落地后易击杀；连线为原创 <https://news.4399.com/gonglue/dnf/xinde/201302-20-241014.html> | 两只火精灵之间拉出火线，线上持续灼烧；杀掉其中一只线就断 | shot+chain |
| fireTreant | 燃烧的树精 | 有来源：官方树精硬直高、会霸体、满地放火 <https://news.4399.com/gonglue/dnf/xinde/201302-20-241014.html> | 扎根不动的树精，脚下伸根缠住人，随后在落点留下火区；绕开它的射程用远程打 | swipe+aoe |
| lavaGolem | 熔岩巨人 | 无来源（原创设计） | 熔岩巨人死后崩裂成两颗火种，连环追击；范围技能和站位处理 | swipe+rain+splitDeath |
| fireSeed | 燃烧的火种 | 无来源（原创设计） | 滚动的火种，走过的地面留下燃烧轨迹，不吃击晕冰冻；站在轨迹外打 | shot+dash |

### 瘟疫之源（plague_source）

- 地图招牌：区域内叠瘟疫诅咒，击杀感染者才能清除（无来源（原创设计））
- 规则：`{"use":"roomRule","kind":"curse","stack":1,"every":5,"max":5,"cleanse":"kill"}`；配合：尸体复活与蛛丝毒线拖长战斗，拖越久诅咒越多，逼玩家速杀携带者（紫阵心脏提供减伤，要先破）
- 有来源：官方：瘟疫之源有「紫阵」，使阵内怪物进入无敌状态；疾病之源喷出黑色毒气 <https://www.dnfziliao.com/monster/chuanranbing.asp>
- 有来源：官方：嗜血盗尸者HP接近0时自杀并排出毒气；瘟疫溶解怪死后变成液体喷出毒气；轻/中/重度感染者三档 <https://www.dnfziliao.com/monster/chuanranbing.asp>
- 无来源（原创设计）：原创：地图招牌=诅咒叠层（curse，击杀感染者清除），官方没有此规则

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| plagueGhoul | 染疫的食尸鬼 | 有来源：官方嗜血盗尸者HP接近0自杀排出毒气 <https://www.dnfziliao.com/monster/chuanranbing.asp> | 食尸鬼残血自爆，原地喷出毒气区；血量低时拉开距离打 | swipe+dash |
| plagueSkel | 瘟疫骷髅兵 | 无来源（原创设计） | 骷髅被打散后残骸在4秒后重新拼合；补刀残骸3下彻底粉碎 | swipe+shot+rebuild |
| plagueGhost | 瘟疫之灵 | 无来源（原创设计） | 瘟疫之灵举杖读条，令倒下的尸体半血复活；打断或先杀它 | shot+raise |
| plagueSpider | 变异的洞穴蜘蛛 | 无来源（原创设计） | 变异蜘蛛之间拉出蛛丝毒线，线上持续中毒；杀一只断一线 | swipe+chain |
| plagueHeart | 瘟疫之源 | 有来源：官方紫阵使阵内怪物无敌；疾病之源喷毒气 <https://www.dnfziliao.com/monster/chuanranbing.asp> | 瘟疫之源散出紫色光环，圈内怪物获得高额减伤；先打碎心脏 | aoe+aura |

### 卡勒特之初（kartel_origin）

- 地图招牌：沙暴把人往中央吸，沙坑拉扯整个战场（有来源参照）
- 规则：`{"use":"roomRule","kind":"gravity","pull":0.5,"period":10,"hold":2,"target":"center"}`；配合：盗贼趁吸力偷钱，枪手站在外圈射击，沙蛛从沙坑里钻出；破坏中央雕像可永久关闭（雕像=物件，3 HP）
- 有来源：官方：进入有贝勒特沙尘暴的房间会产生沙坑，玩家被持续吸引过去，破坏地图中央贝勒特雕像沙坑才消失 <http://dnf.17173.com/content/2014-12-27/20141227132659914_3.shtml>
- 有来源：官方：卡勒特之初小怪含定时炸弹、扔桶、连续射击、瞄准射击（连续4发）、毒针；玩家抱怨被乱枪与机器人撞死 <https://news.4399.com/gonglue/dnf/xinde/201302-21-241483.html>
- 有来源：官方：沙影贝利特抛沙使玩家短暂失明，沙暴中隐身/无敌 <https://news.4399.com/gonglue/dnf/xinde/201302-21-241483.html>
- 无来源（原创设计）：原创：沙暴把人往中央吸，沙坑拉扯整个战场

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| desertBandit | 沙漠盗贼 | 无来源（原创设计） | 沙漠盗贼贴身偷走金币后飞奔逃走，击杀可夺回，逃出屏幕就没了 | swipe+steal |
| youngKartel | 卡勒特的创始成员 | 有来源：官方有瞄准射击连续4发与定时炸弹 <https://news.4399.com/gonglue/dnf/xinde/201302-21-241483.html> | 卡勒特枪手瞄准连射4发，同时在脚边布下定时炸弹；拆炸弹或躲开红线 | shot+plant |
| sandSpider | 沙漠毒蛛 | 有来源：官方悲鸣蚂蚁有钻地 <https://m.dnfziliao.com/monster/old_beiming.asp> | 沙漠毒蛛钻入沙里，土包追到脚下再冲出；看土包横移 | swipe+burrow |
| labRobot | 试验型战斗机器人 | 有来源：官方机械哥布林放激光与导弹 <http://www.onijiang.com/dmza.html> | 战斗机器人开一发激光后向后滑退，躲到掩体后让它打不中 | swipe+laser+retreatShot |

### 暗黑圣战（holy_war）

- 地图招牌：两拨怪互相打：混沌阵营对堕落阵营，玩家可坐收渔利（无来源（原创设计））
- 规则：`{"use":"roomRule","kind":"faction","a":["ozmaCultist","fallenPaladin"],"b":["chaosBeast","chaosEye"],"infight":true}`；配合：信徒给圣骑士套盾，魔兽见同伴死亡会暴走，玩家可拉仇恨或趁乱输出
- 有来源：官方：暗黑圣战有敏捷的伪装者（瞬移、出血）、混沌之灵（使人混乱）、堕落阵营的怪；绿名怪有向后隐身、巨剑、霸体高伤 <https://www.dnfziliao.com/monster/heise.asp>
- 有来源：官方：黑色大地的叛变圣职者低血量会发动狂战士模式，堕落圣职者持镰刀并向前瞬移斩 <https://dnf.qq.com/cp/a20180524version/page4.shtml>
- 无来源（原创设计）：原创：地图招牌=两拨怪互相打的阵营战（faction），官方暗黑圣战没有怪物互殴

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| ozmaCultist | 奥兹玛的信徒 | 无来源（原创设计） | 奥兹玛信徒会给阵营里临近的圣骑士披上护盾，所以先杀信徒 | shot+buff+bond |
| fallenPaladin | 堕落的圣骑士 | 有来源：官方叛变圣职者低血量狂战士 <https://dnf.qq.com/cp/a20180524version/page4.shtml> | 正面举盾完全格挡，绕背、抓取或击倒才能破盾；低血时狂暴 | swipe+aoe+frontShield |
| chaosBeast | 混沌魔兽 | 无来源（原创设计） | 混沌魔兽被击倒起身的瞬间短暂无敌并咆哮，追击落地的它会白打；等起身后再打 | swipe+leap |
| chaosEye | 混沌之眼 | 无来源（原创设计） | 混沌之眼身周有沉默光环，进入后无法放技能；站圈外或远程点 | laser+shot+aura |

### 绝密区域（secret_zone）

- 地图招牌：实验室掩体墙挡激光与子弹，躲在后面才能活（有来源参照）
- 规则：`{"use":"roomRule","kind":"cover","count":3,"hp":3,"blocks":"both","rebuild":false}`；配合：机器人激光、伊凡自爆都被掩体挡住；牛头冲撞撞掩体自晕；猎犬绕掩体侧闪
- 有来源：官方：绝密区域六图机械哥布林放激光和导弹，身旁四个柱子定时出猫妖，先杀绿名柱子就不再出 <http://www.onijiang.com/dmza.html>
- 有来源：官方：帝国试验场疯狂伊凡受伤变红加速，亮红色后找最近目标自爆；牛头冲撞撞到障碍或墙壁会眩晕；可隔着炸药桶打 <https://www.19yxw.com/Article/2014-01-05/61670.html>
- 有来源：官方：伊凡上校低血量高速移动并跑到玩家身边爆炸；牛头冲击有明显读条，可引诱后错位 <https://ol.3dmgame.com/gl/270174.html>
- 无来源（原创设计）：原创：地图招牌=掩体（cover）挡激光/子弹，官方只有炸药桶/障碍物可当遮挡

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| labRobot | 试验型战斗机器人 | 有来源：官方机械哥布林放激光与导弹 <http://www.onijiang.com/dmza.html> | 战斗机器人开一发激光后向后滑退，躲到掩体后让它打不中 | swipe+laser+retreatShot |
| labIvan | 失控的伊凡 | 有来源：官方疯狂伊凡受伤变红、加速、自爆 <https://www.19yxw.com/Article/2014-01-05/61670.html> | 失控伊凡被打到30%血会变红加速追上玩家自爆，死亡也爆炸 | swipe+explode |
| labMechTau | 机械牛头试验体 | 有来源：官方牛头冲撞撞到障碍/墙壁眩晕，有读条 <https://ol.3dmgame.com/gl/270174.html> | 牛头冲撞，撞墙或撞掩体自晕；站掩体后诱它撞 | swipe+dash |
| labHound | 试验体猎犬 | 有来源：官方猫妖攻击速度极快；侧闪为原创 <https://ol.3dmgame.com/gl/270174.html> | 试验体猎犬被锁定后第一次遭到攻击会侧闪并反咬，闪后有硬直 | swipe+dash+sidestep |

### 昔日悲鸣（old_wail）

- 地图招牌：异界之风强制向左漂移，所有人（含怪物）被吹向左边（有来源参照）
- 规则：`{"use":"roomRule","kind":"flow","dir":"left","force":60,"period":8,"gust":2.5,"windup":1,"bend":true}`；配合：幼虫与蜘蛛被风吹向左墙，毒弹被风偏转；残影借风闪现
- 有来源：官方：昔日悲鸣第二房间起有异界之风，角色被强制向左侧漂移 <https://m.dnfziliao.com/monster/old_beiming.asp>
- 有来源：官方：悲鸣蚂蚁钻地、蚁穴要先打掉、悲鸣飞蛾喷毒、帝国士兵聚在一起加全队防御 <https://m.dnfziliao.com/monster/old_beiming.asp>
- 无来源（原创设计）：原创：异界之风强制向左漂移，所有人（含怪物）被吹向左边

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| pastLarva | 悲鸣洞穴的幼虫 | 有来源：官方蚁穴不停出蚂蚁 <https://m.dnfziliao.com/monster/old_beiming.asp> | 幼虫死后裂成两只微型幼虫（不再分裂）；用范围技能处理 | swipe+shot+splitDeath |
| caveSpider | 悲鸣洞穴的蜘蛛 | 无来源（原创设计） | 蜘蛛吐丝把玩家往自己身边拉扯并减速，拉近后咬；被拉时输出吐丝的蜘蛛 | swipe+pull |
| siroShade | 希洛克的残影 | 无来源（原创设计） | 希洛克残影被打时留下一道替身代替自己挨打，真身闪到背后 | seq+shot |

### 凛冬（old_winter）

- 地图招牌：冰龙石像区：踩进石像圈石像碎裂刷出冰兽（有来源参照）
- 规则：`{"use":"roomRule","kind":"ambush","from":"statue","n":3,"trigger":"step","tell":0.8}`；配合：冰虎伪装石像与雪人起身冰环叠加，班图寒气光环限制站位，飞龙从空中俯冲
- 有来源：官方：凛冬有蓝色冰龙石像，冰冻范围大，要先除掉石像；真龙武士有强制起身无敌；幼年斯皮兹死后倒数复活 <https://www.dnfziliao.com/monster/lindong.asp>
- 有来源：官方：幼年斯皮兹死后9秒复活，打完赶紧去下一张 <https://news.4399.com/gonglue/dnf/xinde/201302-22-242037.html>
- 无来源（原创设计）：原创：石像复苏（ambush statue）：踩到冰龙石像区域石像裂开，冰虎冲出，官方石像是建筑，不会孵怪

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| pastYeti | 昔日的雪人 | 有来源：官方真龙武士有强制起身 <https://www.dnfziliao.com/monster/lindong.asp> | 雪人倒地起身瞬间炸出一圈冰环，别在它身边追击；雪球冻结 | swipe+shot |
| pastTiger | 昔日的冰虎 | 有来源：官方凛冬有冰龙石像；伪装为原创 <https://www.dnfziliao.com/monster/lindong.asp> | 冰虎假扮成冰龙石像，靠近时碎裂扑出；远程打一下就现形 | swipe+dash+disguise |
| pastBantu | 昔日的班图战士 | 无来源（原创设计） | 班图战士身周寒气光环使圈内玩家减速；站圈外远程或先杀 | shot+aoe+aura |
| iceWyvern | 冰霜飞龙 | 无来源（原创设计） | 冰霜飞龙吐息后升空，随后追踪落点俯冲砸地；看地上圈 | aoe+leap |

### 谜之觉悟（iris_raid）

- 地图招牌：怪物头顶有音符颜色序号，要按顺序击杀否则惩罚（无来源（原创设计））
- 规则：`{"use":"roomRule","kind":"order","n":3,"marks":"color","penalty":"heal"}`；配合：八音盒咏唱者隐藏序号，回响复活会打乱次序；乱序击杀者治疗全体怪物
- 有来源：官方：谜之觉悟时间玩具士兵聚在一起出现加速buff；留声机闭合时防御高；人偶系（斧手/谋士/剑士/斗士） <https://m.dnfziliao.com/monster/juewu.asp>
- 有来源：官方：BOSS艾丽丝用木偶当盾牌并能复活木偶，消灭所有木偶BOSS受大伤害 <https://m.dnfziliao.com/monster/juewu.asp>
- 无来源（原创设计）：原创：地图招牌=音符顺序击杀（order color），官方没有此规则，借自BOSS木偶循环意象

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| riftGazer | 时空的凝视者 | 无来源（原创设计） | 凝视者先在玩家头顶打眼标，1秒后激光锁定扫射；眼标出现就换位 | laser+shot+mark |
| riftStalker | 时空潜行者 | 无来源（原创设计） | 潜行者被锁定后第一次受击会闪到背后反击，闪后有硬直 | seq+swipe+sidestep |
| riftCaster | 时空咏唱者 | 有来源：官方有留声机，闭合时防御高 <https://m.dnfziliao.com/monster/juewu.asp> | 咏唱者伪装成八音盒静止，靠近或被打时开盒先手一发，再继续落雷 | rain+shot+disguise |
| riftEcho | 过去的回响 | 无来源（原创设计） | 过去的回响倒下后4秒时间回溯，血量一半复活；补刀回响残骸 | swipe+mech+blink+rebuild |
| riftKeeper | 时空守门人 | 无来源（原创设计） | 守门人举盾反击，并用时空牵引把玩家吸到身前再重击 | guard+swipe+pull |

### 时空之门深渊（abyss_timegate）

- 地图招牌：深渊之暗：只有玩家和灯笼附近能看清，灯被打灭视野缩小（无来源（原创设计））
- 规则：`{"use":"roomRule","kind":"dark","radius":170,"lamps":3,"lampHp":2,"relight":false}`；配合：残影与潜行者从暗处闪现，凝视者的眼标和激光反而成为光源提示
- 有来源：官方：深渊派对进入后第四房间出现深渊柱子，击杀怪物后攻击柱子刷出三波深渊怪 <https://dnf.qq.com/act/a20121026gbook/dgs05.html>
- 无来源（原创设计）：原创：地图招牌=深渊之暗（dark，灯笼被打灭视野缩小），官方深渊没有视野规则

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| pastLarva | 悲鸣洞穴的幼虫 | 有来源：官方蚁穴不停出蚂蚁 <https://m.dnfziliao.com/monster/old_beiming.asp> | 幼虫死后裂成两只微型幼虫（不再分裂）；用范围技能处理 | swipe+shot+splitDeath |
| siroShade | 希洛克的残影 | 无来源（原创设计） | 希洛克残影被打时留下一道替身代替自己挨打，真身闪到背后 | seq+shot |
| riftStalker | 时空潜行者 | 无来源（原创设计） | 潜行者被锁定后第一次受击会闪到背后反击，闪后有硬直 | seq+swipe+sidestep |
| riftGazer | 时空的凝视者 | 无来源（原创设计） | 凝视者先在玩家头顶打眼标，1秒后激光锁定扫射；眼标出现就换位 | laser+shot+mark |
| pastTiger | 昔日的冰虎 | 有来源：官方凛冬有冰龙石像；伪装为原创 <https://www.dnfziliao.com/monster/lindong.asp> | 冰虎假扮成冰龙石像，靠近时碎裂扑出；远程打一下就现形 | swipe+dash+disguise |
| nightmareBlade | 噩梦中的剑士 | 无来源（原创设计） | 噩梦剑士给玩家头顶打上标记，1秒后瞬移到该处斩击；标记时位移走 | swipe+aoe+mark |
| frostApe | 冰原巨猿 | 无来源（原创设计） | 冰原巨猿被打越多越快（最多5层），抓取摔人；别用连打续加层 | swipe+grab+aoe |

### 本组未进入任何怪物表的种类（精英 / 备用）

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| fireChief | 焚烬的哥布林酋长 | 无来源（原创设计） | 酋长头顶火焰光环：圈内的怪攻击速度提升，且他的冲锋留下火焰；先杀酋长 | swipe+dash+aura |
| plagueHeadless | 染疫的无头骑士 | 无来源（原创设计） | 无头骑士伪装成倒地尸体，靠近时跃起先手一击；远程先点它 | swipe+dash+aoe+disguise |
| desertRider | 沙漠骑手 | 无来源（原创设计） | 沙漠骑手长距离冲锋撞墙会晕自己，扬沙致盲；骗它撞墙 | dash+aoe |
| chaosPriest | 混沌祭司 | 无来源（原创设计） | 混沌祭司召唤的魔兽由一根黑线连着，祭司一死魔兽立刻崩塌 | rain+tether+shot |
| labWalker | 试验型战斗兵器 | 无来源（原创设计） | 试验兵器正面装甲无法正面打穿，只有绕背才破盾；导弹+激光交替 | swipe+rain+laser+frontShield |

## 魔界 · 希洛克 / 希洛克攻坚

### 法则之门（law_gate）

- 地图招牌：每只怪头顶亮起1/2/3符文，必须按序击杀，乱序全场狂暴（有来源参照）
- 规则：`{"use":"roomRule","kind":"order","n":4,"marks":"rune","penalty":"enrage"}`；配合：序号错了其余怪攻速提升；残影爆炸可切断顺序
- 有来源：破坏之门共4个，需按领主体内被注入的灵魂数（1~4）决定通关顺序，顺序不对领主HP回满 <https://dnf.qq.com/cp/a20200922versionm/page1.html>

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| phantomBlade | 幻影剑士 | 无来源（原创设计） | 被盯上后一出手就残影闪到背后反斩；另甩直线剑气 | swipe+dash+shot+sidestep |
| hellHound | 魔界猎犬 | 无来源（原创设计） | 冲刺拖着火焰脚印，停留3秒 | swipe+dash |
| voidCaster | 虚空咏唱者 | 无来源（原创设计） | 扔出追踪弹后立刻后撤拉开距离 | swipe+retreatShot+aoe |
| burstShade | 爆裂残影 | 无来源（原创设计） | 死亡鼓胀0.4秒裂成2只迷你残影（30%血，不再分裂） | swipe+explode+splitDeath |

### 知性之门（wit_gate）

- 地图招牌：进门一片漆黑，只有玩家身周一圈亮（有来源参照）
- 规则：`{"use":"roomRule","kind":"dark","radius":145,"lamps":4,"lampHp":2,"relight":false}`；配合：潜伏者和眼魔躲在黑暗里偷袭；灯被打灭亮圈缩小
- 有来源：噩梦之夜未通关会对幻影之界施加妨碍视野效果（30秒间隔、持续20秒），玩家周围一圈外变暗 <https://dnf.qq.com/cp/a20200922versionm/page1.html>
- 有来源：视野妨碍可用解除异常的消耗品解除，未通关会间歇性重复施加 <https://m.17u1u.com/xiuxian/qqfszj/1000029.html>

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| phantomStalker | 暗影潜伏者 | 有来源：官方迷雾中的暗杀者靠2/3/4个分身迷惑玩家 <http://m.eirrann.com/gl/690862_1.htm> | 被重击留下替身、本体闪走再背后偷袭 | swipe+seq |
| soulBinder | 灵魂拘束者 | 无来源（原创设计） | 拉魂线召2只傀儡，杀主控傀儡崩塌 | swipe+shot+tether |
| gazer | 深渊眼魔 | 无来源（原创设计） | 常亮凝视光环，圈内玩家移速-25%，杀死消失 | laser+shot+aura |
| voidCaster | 虚空咏唱者 | 无来源（原创设计） | 扔出追踪弹后立刻后撤拉开距离 | swipe+retreatShot+aoe |

### 痛苦之门（pain_gate）

- 地图招牌：天花板落下暗红火球，红圈1秒后炸开留下火场（无来源（原创设计））
- 规则：`{"use":"roomRule","kind":"hazard","zone":"fire","every":7,"n":4,"r":56,"windup":1.1,"linger":4,"dmg":0.5}`；配合：猎犬在火场里更凶；狱卒顶火球逼站位
- 无来源（原创设计）：原创：天花板落下暗红火球，红圈1秒后炸开留下火场

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| hellHound | 魔界猎犬 | 无来源（原创设计） | 冲刺拖着火焰脚印，停留3秒 | swipe+dash |
| burstShade | 爆裂残影 | 无来源（原创设计） | 死亡鼓胀0.4秒裂成2只迷你残影（30%血，不再分裂） | swipe+explode+splitDeath |
| jailer | 碎颅狱卒 | 无来源（原创设计） | 举盾正面完全格挡，背后/抓取/击倒/重击破盾 | swipe+grab+aoe+frontShield |
| gazer | 深渊眼魔 | 无来源（原创设计） | 常亮凝视光环，圈内玩家移速-25%，杀死消失 | laser+shot+aura |

### 无形棺柩（siroco_coffin）

- 地图招牌：房间里摆着一排黑棺，踩近棺盖弹开冲出怪（无来源（原创设计））
- 规则：`{"use":"roomRule","kind":"ambush","from":"coffin","n":3,"trigger":"step","tell":0.8}`；配合：棺中冲出潜伏者和剑士；残影可引爆
- 无来源（原创设计）：原创：房间里摆着一排黑棺，踩近棺盖弹开冲出怪

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| phantomBlade | 幻影剑士 | 无来源（原创设计） | 被盯上后一出手就残影闪到背后反斩；另甩直线剑气 | swipe+dash+shot+sidestep |
| phantomStalker | 暗影潜伏者 | 有来源：官方迷雾中的暗杀者靠2/3/4个分身迷惑玩家 <http://m.eirrann.com/gl/690862_1.htm> | 被重击留下替身、本体闪走再背后偷袭 | swipe+seq |
| jailer | 碎颅狱卒 | 无来源（原创设计） | 举盾正面完全格挡，背后/抓取/击倒/重击破盾 | swipe+grab+aoe+frontShield |
| burstShade | 爆裂残影 | 无来源（原创设计） | 死亡鼓胀0.4秒裂成2只迷你残影（30%血，不再分裂） | swipe+explode+splitDeath |
| soulBinder | 灵魂拘束者 | 无来源（原创设计） | 拉魂线召2只傀儡，杀主控傀儡崩塌 | swipe+shot+tether |

### 魔界深渊（abyss_siroco）

- 地图招牌：每10秒深渊引力把全场扯向中心（无来源（原创设计））
- 规则：`{"use":"roomRule","kind":"gravity","pull":0.8,"period":14,"hold":1.5,"target":"center"}`；配合：残影被吸成一团连锁；眼魔在边缘射击
- 无来源（原创设计）：原创：每10秒深渊引力把全场扯向中心

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| phantomBlade | 幻影剑士 | 无来源（原创设计） | 被盯上后一出手就残影闪到背后反斩；另甩直线剑气 | swipe+dash+shot+sidestep |
| phantomStalker | 暗影潜伏者 | 有来源：官方迷雾中的暗杀者靠2/3/4个分身迷惑玩家 <http://m.eirrann.com/gl/690862_1.htm> | 被重击留下替身、本体闪走再背后偷袭 | swipe+seq |
| voidCaster | 虚空咏唱者 | 无来源（原创设计） | 扔出追踪弹后立刻后撤拉开距离 | swipe+retreatShot+aoe |
| hellHound | 魔界猎犬 | 无来源（原创设计） | 冲刺拖着火焰脚印，停留3秒 | swipe+dash |
| burstShade | 爆裂残影 | 无来源（原创设计） | 死亡鼓胀0.4秒裂成2只迷你残影（30%血，不再分裂） | swipe+explode+splitDeath |
| gazer | 深渊眼魔 | 无来源（原创设计） | 常亮凝视光环，圈内玩家移速-25%，杀死消失 | laser+shot+aura |

### 破坏之门（raid_si_law）

- 地图招牌：破坏之门：怪物全体披壳，每10秒仅2.5秒窗口可伤（有来源参照）
- 规则：`{"use":"roomRule","kind":"shell","layers":2,"vulnerableEvery":10,"window":2.5}`；配合：披壳时打狱卒背面；窗口开时爆发
- 有来源：破坏之门的精英怪“门”会间歇性无敌，位于领主房间前 <https://dnf.17173.com/content/09252020/090041383.shtml>

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| siRaidMob_grimFollower |  | 无来源（原创设计） | 同种教徒拉紫色连线，线上受电击；杀一只断一段 | swipe+shot+explode+chain |
| siRaidMob_grimWarrior |  | 无来源（原创设计） | 冲刺带人撞墙眩晕1.5秒 | swipe+dash+leap |
| jailer | 碎颅狱卒 | 无来源（原创设计） | 举盾正面完全格挡，背后/抓取/击倒/重击破盾 | swipe+grab+aoe+frontShield |

### 梦幻之黎明（raid_si_dawn）

- 地图招牌：梦幻之黎明：心跳计数每5秒+1，满5层僵直，拾爱心清零（有来源参照）
- 规则：`{"use":"roomRule","kind":"curse","stack":1,"every":7,"max":4,"cleanse":"altar"}`；配合：上级教徒在计数高时放沼泽；战士冲撞逼人离开
- 有来源：梦幻之黎明：哈尼尔的心给玩家带心跳计数器，到100僵直；靠近他人可转移，持心者可消除分身与魅惑沼泽 <https://ol.3dmgame.com/gl/108904.html>

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| siRaidMob_grimFollower |  | 无来源（原创设计） | 同种教徒拉紫色连线，线上受电击；杀一只断一段 | swipe+shot+explode+chain |
| siRaidMob_grimWarrior |  | 无来源（原创设计） | 冲刺带人撞墙眩晕1.5秒 | swipe+dash+leap |
| siRaidMob_grimElder |  | 无来源（原创设计） | 对近处尸体读条1秒，令倒下教徒以40%血爬起 | mark+shot+pool+raise |
| voidCaster | 虚空咏唱者 | 无来源（原创设计） | 扔出追踪弹后立刻后撤拉开距离 | swipe+retreatShot+aoe |

### 噩梦之夜（raid_si_night）

- 地图招牌：噩梦之夜：旋风绕场周期吹，弹道被气流扭曲（有来源参照）
- 规则：`{"use":"roomRule","kind":"flow","dir":"swirl","force":70,"period":9,"gust":2.5,"windup":1,"bend":true}`；配合：潜伏者借风闪现；散射被风带偏
- 有来源：幻影之界未通关时，噩梦之夜会生成旋风周期性攻击玩家 <https://m.17u1u.com/xiuxian/qqfszj/1000029.html>

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| siRaidMob_grimFollower |  | 无来源（原创设计） | 同种教徒拉紫色连线，线上受电击；杀一只断一段 | swipe+shot+explode+chain |
| siRaidMob_grimWarrior |  | 无来源（原创设计） | 冲刺带人撞墙眩晕1.5秒 | swipe+dash+leap |
| siRaidMob_grimElder |  | 无来源（原创设计） | 对近处尸体读条1秒，令倒下教徒以40%血爬起 | mark+shot+pool+raise |
| phantomStalker | 暗影潜伏者 | 有来源：官方迷雾中的暗杀者靠2/3/4个分身迷惑玩家 <http://m.eirrann.com/gl/690862_1.htm> | 被重击留下替身、本体闪走再背后偷袭 | swipe+seq |

### 记忆的碎片（raid_si_memory）

- 地图招牌：记忆的碎片：怪物头顶四色，必须按色序击杀，错序引爆（有来源参照）
- 规则：`{"use":"roomRule","kind":"order","n":4,"marks":"color","penalty":"explode"}`；配合：眼魔的属性球也带色；教徒护盾让同色怪变硬
- 有来源：记忆的碎片：古斯迪头顶和身前生成属性球（光冰火暗），吞下相反属性才虚弱，否则狂暴全屏爆炸 <https://dnf.52pk.com/jingy/7447387.shtml>

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| siRaidMob_grimFollower |  | 无来源（原创设计） | 同种教徒拉紫色连线，线上受电击；杀一只断一段 | swipe+shot+explode+chain |
| siRaidMob_grimWarrior |  | 无来源（原创设计） | 冲刺带人撞墙眩晕1.5秒 | swipe+dash+leap |
| siRaidMob_grimElder |  | 无来源（原创设计） | 对近处尸体读条1秒，令倒下教徒以40%血爬起 | mark+shot+pool+raise |
| gazer | 深渊眼魔 | 无来源（原创设计） | 常亮凝视光环，圈内玩家移速-25%，杀死消失 | laser+shot+aura |

### 痛苦之镜（raid_si_mirror）

- 地图招牌：痛苦之镜：限时，每12秒一波增援且越来越快（有来源参照）
- 规则：`{"use":"roomRule","kind":"timer","waves":4,"interval":12,"escalate":"speed","clearGate":false}`；配合：猎犬冲得快；教徒群速杀
- 有来源：痛苦之镜有5分钟限时，超时重置苦难之镜进度 <https://dnf.qq.com/cp/a20200922versionm/page1.html>
- 有来源：咕噜米向天空吐出暗红球后落下 <https://www.9game.cn/news/4723507.html>

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| siRaidMob_grimFollower |  | 无来源（原创设计） | 同种教徒拉紫色连线，线上受电击；杀一只断一段 | swipe+shot+explode+chain |
| siRaidMob_grimWarrior |  | 无来源（原创设计） | 冲刺带人撞墙眩晕1.5秒 | swipe+dash+leap |
| siRaidMob_grimElder |  | 无来源（原创设计） | 对近处尸体读条1秒，令倒下教徒以40%血爬起 | mark+shot+pool+raise |
| hellHound | 魔界猎犬 | 无来源（原创设计） | 冲刺拖着火焰脚印，停留3秒 | swipe+dash |

### 无形之门 1（raid_si_gate_l）

- 地图招牌：白之无形之门：地面长出白色荆棘藤蔓，踩中被缠（有来源参照）
- 规则：`{"use":"roomRule","kind":"hazard","zone":"thorn","every":7,"n":3,"r":56,"windup":1,"linger":5,"dmg":0.4}`；配合：傀儡把人逼进藤蔓；教徒站荆棘外放箭
- 有来源：白色无形之门：断层地板，藤蔓束缚后光束攻击 <https://ol.3dmgame.com/gl/108961.html>

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| siRaidMob_grimFollower |  | 无来源（原创设计） | 同种教徒拉紫色连线，线上受电击；杀一只断一段 | swipe+shot+explode+chain |
| siRaidMob_grimWarrior |  | 无来源（原创设计） | 冲刺带人撞墙眩晕1.5秒 | swipe+dash+leap |
| siRaidMob_grimElder |  | 无来源（原创设计） | 对近处尸体读条1秒，令倒下教徒以40%血爬起 | mark+shot+pool+raise |
| soulBinder | 灵魂拘束者 | 无来源（原创设计） | 拉魂线召2只傀儡，杀主控傀儡崩塌 | swipe+shot+tether |

### 无形之门 2（raid_si_gate_r）

- 地图招牌：黑之无形之门：全图怪被黑色锁链串起，通电伤线上的人（有来源参照）
- 规则：`{"use":"roomRule","kind":"chain","linkDist":200,"tick":0.6}`；配合：教徒自带连线；杀一端断链
- 有来源：黑色无形之门：移动的地板，锁链束缚后螺旋攻击 <https://ol.3dmgame.com/gl/108961.html>

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| siRaidMob_grimFollower |  | 无来源（原创设计） | 同种教徒拉紫色连线，线上受电击；杀一只断一段 | swipe+shot+explode+chain |
| siRaidMob_grimWarrior |  | 无来源（原创设计） | 冲刺带人撞墙眩晕1.5秒 | swipe+dash+leap |
| siRaidMob_grimElder |  | 无来源（原创设计） | 对近处尸体读条1秒，令倒下教徒以40%血爬起 | mark+shot+pool+raise |
| phantomBlade | 幻影剑士 | 无来源（原创设计） | 被盯上后一出手就残影闪到背后反斩；另甩直线剑气 | swipe+dash+shot+sidestep |

### 无形之门（raid_si_gate_duo）

- 地图招牌：无形之门：地板像传送带推着人和怪走（有来源参照）
- 规则：`{"use":"roomRule","kind":"flow","dir":"right","force":90,"period":7,"gust":3,"windup":0.8}`；配合：战士顺流冲刺更快；残影被带到身边爆炸
- 有来源：无形之门苏醒之路为会移动的地板，踏空被重置到起点 <https://ol.3dmgame.com/gl/108961.html>

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| siRaidMob_grimFollower |  | 无来源（原创设计） | 同种教徒拉紫色连线，线上受电击；杀一只断一段 | swipe+shot+explode+chain |
| siRaidMob_grimWarrior |  | 无来源（原创设计） | 冲刺带人撞墙眩晕1.5秒 | swipe+dash+leap |
| burstShade | 爆裂残影 | 无来源（原创设计） | 死亡鼓胀0.4秒裂成2只迷你残影（30%血，不再分裂） | swipe+explode+splitDeath |

### 无欲之棺（raid_si_sub）

- 地图招牌：无欲之棺：雷电球不时砸出落点，通电2秒（无来源（原创设计））
- 规则：`{"use":"roomRule","kind":"hazard","zone":"lightning","every":8,"n":3,"r":50,"windup":1,"linger":2,"dmg":0.6}`；配合：碎片闪现引人踩雷
- 有来源：无欲之棺：否定领主希洛克的噩梦：全屏爆炸与弹性球体撞击玩家 <http://m.eirrann.com/gl/690862_1.htm>
- 无来源（原创设计）：原创：无欲之棺：雷电球不时砸出落点，通电2秒

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| siRaidMob_grimFollower |  | 无来源（原创设计） | 同种教徒拉紫色连线，线上受电击；杀一只断一段 | swipe+shot+explode+chain |
| siRaidMob_grimWarrior |  | 无来源（原创设计） | 冲刺带人撞墙眩晕1.5秒 | swipe+dash+leap |
| siRaidMob_grimElder |  | 无来源（原创设计） | 对近处尸体读条1秒，令倒下教徒以40%血爬起 | mark+shot+pool+raise |
| siRaidMob_sirocoShard |  | 无来源（原创设计） | 死后留抖动碎片，4秒后50%血重聚；打3下碎 | seq+explode+pool+rebuild |

### 意识之棺（raid_si_con）

- 地图招牌：意识之棺：迷雾笼罩亮圈很小，灯会自己重新点燃（有来源参照）
- 规则：`{"use":"roomRule","kind":"dark","radius":140,"lamps":2,"lampHp":3,"relight":true}`；配合：碎片和潜伏者在雾里出没
- 有来源：迷雾中的暗杀者三次形成分身（2/3/4个，其一为本体），未清理则全屏剑气狂暴 <http://m.eirrann.com/gl/690862_1.htm>

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| siRaidMob_grimFollower |  | 无来源（原创设计） | 同种教徒拉紫色连线，线上受电击；杀一只断一段 | swipe+shot+explode+chain |
| siRaidMob_grimWarrior |  | 无来源（原创设计） | 冲刺带人撞墙眩晕1.5秒 | swipe+dash+leap |
| siRaidMob_grimElder |  | 无来源（原创设计） | 对近处尸体读条1秒，令倒下教徒以40%血爬起 | mark+shot+pool+raise |
| siRaidMob_sirocoShard |  | 无来源（原创设计） | 死后留抖动碎片，4秒后50%血重聚；打3下碎 | seq+explode+pool+rebuild |
| phantomStalker | 暗影潜伏者 | 有来源：官方迷雾中的暗杀者靠2/3/4个分身迷惑玩家 <http://m.eirrann.com/gl/690862_1.htm> | 被重击留下替身、本体闪走再背后偷袭 | swipe+seq |

### 扭曲的无欲之棺（raid_si_mutant）

- 地图招牌：扭曲的无欲之棺：教徒与战士两拨怪互相攻击（无来源（原创设计））
- 规则：`{"use":"roomRule","kind":"faction","a":["siRaidMob_grimFollower"],"b":["siRaidMob_grimWarrior"],"infight":true}`；配合：拉仇恨让战士冲撞教徒；碎片中立
- 有来源：扭曲的无欲之棺通关使连接的意识之棺领主虚弱 <https://dnf.qq.com/cp/a20200922versionm/page1.html>
- 无来源（原创设计）：原创：扭曲的无欲之棺：教徒与战士两拨怪互相攻击

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| siRaidMob_grimFollower |  | 无来源（原创设计） | 同种教徒拉紫色连线，线上受电击；杀一只断一段 | swipe+shot+explode+chain |
| siRaidMob_grimWarrior |  | 无来源（原创设计） | 冲刺带人撞墙眩晕1.5秒 | swipe+dash+leap |
| siRaidMob_sirocoShard |  | 无来源（原创设计） | 死后留抖动碎片，4秒后50%血重聚；打3下碎 | seq+explode+pool+rebuild |
| voidCaster | 虚空咏唱者 | 无来源（原创设计） | 扔出追踪弹后立刻后撤拉开距离 | swipe+retreatShot+aoe |

### 真理的意识之棺（raid_si_coffin）

- 地图招牌：真理的意识之棺：每18秒一波增援，波波带精英（有来源参照）
- 规则：`{"use":"roomRule","kind":"timer","waves":3,"interval":18,"escalate":"elite","clearGate":false}`；配合：碎片与眼魔随精英波出现
- 有来源：真理的意识之棺共3个，共享HP，有8分钟限制 <https://dnf.qq.com/cp/a20200922versionm/page1.html>

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| siRaidMob_grimFollower |  | 无来源（原创设计） | 同种教徒拉紫色连线，线上受电击；杀一只断一段 | swipe+shot+explode+chain |
| siRaidMob_grimWarrior |  | 无来源（原创设计） | 冲刺带人撞墙眩晕1.5秒 | swipe+dash+leap |
| siRaidMob_grimElder |  | 无来源（原创设计） | 对近处尸体读条1秒，令倒下教徒以40%血爬起 | mark+shot+pool+raise |
| siRaidMob_sirocoShard |  | 无来源（原创设计） | 死后留抖动碎片，4秒后50%血重聚；打3下碎 | seq+explode+pool+rebuild |
| gazer | 深渊眼魔 | 无来源（原创设计） | 常亮凝视光环，圈内玩家移速-25%，杀死消失 | laser+shot+aura |

### 幻影之界（raid_si_phantom）

- 地图招牌：幻影之界：黑白两块圆区，踩进去被大幅减速（有来源参照）
- 规则：`{"use":"roomRule","kind":"hazard","zone":"slow","every":9,"n":2,"r":90,"windup":0.8,"linger":6,"dmg":0.1}`；配合：潜伏者闪到区另一侧；拘束者在区里放傀儡
- 有来源：幻影之界黑白双子在场上生成黑、白区域，进入的玩家被减速 <https://m.17u1u.com/xiuxian/qqfszj/1000029.html>

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| siRaidMob_grimFollower |  | 无来源（原创设计） | 同种教徒拉紫色连线，线上受电击；杀一只断一段 | swipe+shot+explode+chain |
| siRaidMob_grimWarrior |  | 无来源（原创设计） | 冲刺带人撞墙眩晕1.5秒 | swipe+dash+leap |
| phantomStalker | 暗影潜伏者 | 有来源：官方迷雾中的暗杀者靠2/3/4个分身迷惑玩家 <http://m.eirrann.com/gl/690862_1.htm> | 被重击留下替身、本体闪走再背后偷袭 | swipe+seq |
| soulBinder | 灵魂拘束者 | 无来源（原创设计） | 拉魂线召2只傀儡，杀主控傀儡崩塌 | swipe+shot+tether |

### 归还之昼（raid_si_day）

- 地图招牌：归还之昼：房顶定时扑下玄武咬人（有来源参照）
- 规则：`{"use":"roomRule","kind":"ambush","from":"ceiling","n":2,"trigger":"hit","tell":0.9}`；配合：猎犬和狱卒被受击触发加入
- 有来源：明皓的玄武扑咬限制玩家，失败后消失；红玄武开场召唤，黑玄武在明皓被控制时登场 <https://www.9game.cn/news/4712303.html>
- 有来源：归还之昼未通关每30秒向幻影之界召唤“伪装者”、向梦幻之黎明召唤玄武 <https://dnf.qq.com/cp/a20200922versionm/page1.html>

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| siRaidMob_grimFollower |  | 无来源（原创设计） | 同种教徒拉紫色连线，线上受电击；杀一只断一段 | swipe+shot+explode+chain |
| siRaidMob_grimWarrior |  | 无来源（原创设计） | 冲刺带人撞墙眩晕1.5秒 | swipe+dash+leap |
| hellHound | 魔界猎犬 | 无来源（原创设计） | 冲刺拖着火焰脚印，停留3秒 | swipe+dash |
| jailer | 碎颅狱卒 | 无来源（原创设计） | 举盾正面完全格挡，背后/抓取/击倒/重击破盾 | swipe+grab+aoe+frontShield |

### 幻影之城（raid_si_castle）

- 地图招牌：幻影之城：废墟立柱挡路，远程要躲柱后（无来源（原创设计））
- 规则：`{"use":"roomRule","kind":"cover","count":4,"hp":4,"blocks":"both","rebuild":false}`；配合：散射被柱挡；战士冲撞撞碎立柱
- 有来源：幻影之城通关使连接的无形之门队伍攻击力叠加提升 <https://dnf.qq.com/cp/a20200922versionm/page1.html>
- 无来源（原创设计）：原创：幻影之城：废墟立柱挡路，远程要躲柱后

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| siRaidMob_grimFollower |  | 无来源（原创设计） | 同种教徒拉紫色连线，线上受电击；杀一只断一段 | swipe+shot+explode+chain |
| siRaidMob_grimWarrior |  | 无来源（原创设计） | 冲刺带人撞墙眩晕1.5秒 | swipe+dash+leap |
| siRaidMob_grimElder |  | 无来源（原创设计） | 对近处尸体读条1秒，令倒下教徒以40%血爬起 | mark+shot+pool+raise |
| jailer | 碎颅狱卒 | 无来源（原创设计） | 举盾正面完全格挡，背后/抓取/击倒/重击破盾 | swipe+grab+aoe+frontShield |
| phantomBlade | 幻影剑士 | 无来源（原创设计） | 被盯上后一出手就残影闪到背后反斩；另甩直线剑气 | swipe+dash+shot+sidestep |

### 无欲之棺：否定（raid_si_deny）

- 地图招牌：无欲之棺：否定：限时，每15秒一波，清空才开门（有来源参照）
- 规则：`{"use":"roomRule","kind":"timer","waves":3,"interval":15,"escalate":"count","clearGate":true}`；配合：碎片成群涌来；残影帮助清场
- 有来源：无欲之棺：否定有5分钟通关限制，超时1界进程初始化 <https://dnf.qq.com/cp/a20200922versionm/page1.html>

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| siRaidMob_grimFollower |  | 无来源（原创设计） | 同种教徒拉紫色连线，线上受电击；杀一只断一段 | swipe+shot+explode+chain |
| siRaidMob_grimWarrior |  | 无来源（原创设计） | 冲刺带人撞墙眩晕1.5秒 | swipe+dash+leap |
| siRaidMob_grimElder |  | 无来源（原创设计） | 对近处尸体读条1秒，令倒下教徒以40%血爬起 | mark+shot+pool+raise |
| siRaidMob_sirocoShard |  | 无来源（原创设计） | 死后留抖动碎片，4秒后50%血重聚；打3下碎 | seq+explode+pool+rebuild |
| burstShade | 爆裂残影 | 无来源（原创设计） | 死亡鼓胀0.4秒裂成2只迷你残影（30%血，不再分裂） | swipe+explode+splitDeath |

### 无欲之棺：压抑（raid_si_suppress）

- 地图招牌：无欲之棺：压抑：每12秒整图压向墙壁（有来源参照）
- 规则：`{"use":"roomRule","kind":"gravity","pull":0.6,"period":12,"hold":2.5,"target":"walls"}`；配合：战士被压向墙撞墙眩晕；上级教徒复活
- 有来源：无欲之棺：压抑通关后真理的意识之棺依次顺时针移动，需在共鸣期间通关 <https://dnf.qq.com/cp/a20200922versionm/page1.html>

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| siRaidMob_grimFollower |  | 无来源（原创设计） | 同种教徒拉紫色连线，线上受电击；杀一只断一段 | swipe+shot+explode+chain |
| siRaidMob_grimWarrior |  | 无来源（原创设计） | 冲刺带人撞墙眩晕1.5秒 | swipe+dash+leap |
| siRaidMob_grimElder |  | 无来源（原创设计） | 对近处尸体读条1秒，令倒下教徒以40%血爬起 | mark+shot+pool+raise |
| siRaidMob_sirocoShard |  | 无来源（原创设计） | 死后留抖动碎片，4秒后50%血重聚；打3下碎 | seq+explode+pool+rebuild |
| phantomBlade | 幻影剑士 | 无来源（原创设计） | 被盯上后一出手就残影闪到背后反斩；另甩直线剑气 | swipe+dash+shot+sidestep |

### 无欲之棺：忘却（raid_si_forget）

- 地图招牌：无欲之棺：忘却：每7秒+2层遗忘诅咒，移动清除（有来源参照）
- 规则：`{"use":"roomRule","kind":"curse","stack":2,"every":7,"max":4,"cleanse":"move"}`；配合：站定放技能就累层；追踪弹逼你移动
- 有来源：无欲之棺：忘却领主卢克西为被狂暴迷惑心智的暗精灵女鬼剑士，会吸取血液 <http://m.eirrann.com/gl/690862_1.htm>

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| siRaidMob_grimFollower |  | 无来源（原创设计） | 同种教徒拉紫色连线，线上受电击；杀一只断一段 | swipe+shot+explode+chain |
| siRaidMob_grimWarrior |  | 无来源（原创设计） | 冲刺带人撞墙眩晕1.5秒 | swipe+dash+leap |
| siRaidMob_grimElder |  | 无来源（原创设计） | 对近处尸体读条1秒，令倒下教徒以40%血爬起 | mark+shot+pool+raise |
| siRaidMob_sirocoShard |  | 无来源（原创设计） | 死后留抖动碎片，4秒后50%血重聚；打3下碎 | seq+explode+pool+rebuild |
| voidCaster | 虚空咏唱者 | 无来源（原创设计） | 扔出追踪弹后立刻后撤拉开距离 | swipe+retreatShot+aoe |

### 真理的意识之棺 · 基里（raid_si_truth_g）

- 地图招牌：基里：全体怪三层壳，每9秒开2秒窗口（有来源参照）
- 规则：`{"use":"roomRule","kind":"shell","layers":3,"vulnerableEvery":9,"window":2}`；配合：猎犬冲刺撞壳；教徒为同伴补壳
- 有来源：真理的意识之棺希洛克分女王、少年、动物三形态，共享HP <http://m.eirrann.com/gl/690862_1.htm>

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| siRaidMob_grimFollower |  | 无来源（原创设计） | 同种教徒拉紫色连线，线上受电击；杀一只断一段 | swipe+shot+explode+chain |
| siRaidMob_grimWarrior |  | 无来源（原创设计） | 冲刺带人撞墙眩晕1.5秒 | swipe+dash+leap |
| siRaidMob_grimElder |  | 无来源（原创设计） | 对近处尸体读条1秒，令倒下教徒以40%血爬起 | mark+shot+pool+raise |
| siRaidMob_sirocoShard |  | 无来源（原创设计） | 死后留抖动碎片，4秒后50%血重聚；打3下碎 | seq+explode+pool+rebuild |
| hellHound | 魔界猎犬 | 无来源（原创设计） | 冲刺拖着火焰脚印，停留3秒 | swipe+dash |

### 真理的意识之棺 · 莱斯特（raid_si_truth_l）

- 地图招牌：莱斯特：地面冰区不断出现，减速（有来源参照）
- 规则：`{"use":"roomRule","kind":"hazard","zone":"ice","every":7,"n":3,"r":64,"windup":1,"linger":5,"dmg":0.3}`；配合：狱卒冲锋带冰区拉扯
- 有来源：真理的意识之棺希洛克分女王、少年、动物三形态，共享HP <http://m.eirrann.com/gl/690862_1.htm>

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| siRaidMob_grimFollower |  | 无来源（原创设计） | 同种教徒拉紫色连线，线上受电击；杀一只断一段 | swipe+shot+explode+chain |
| siRaidMob_grimWarrior |  | 无来源（原创设计） | 冲刺带人撞墙眩晕1.5秒 | swipe+dash+leap |
| siRaidMob_grimElder |  | 无来源（原创设计） | 对近处尸体读条1秒，令倒下教徒以40%血爬起 | mark+shot+pool+raise |
| siRaidMob_sirocoShard |  | 无来源（原创设计） | 死后留抖动碎片，4秒后50%血重聚；打3下碎 | seq+explode+pool+rebuild |
| jailer | 碎颅狱卒 | 无来源（原创设计） | 举盾正面完全格挡，背后/抓取/击倒/重击破盾 | swipe+grab+aoe+frontShield |

### 真理的意识之棺 · 拉维茜（raid_si_truth_v）

- 地图招牌：拉维茜：次元裂缝定时裂开，镜面冲出怪（有来源参照）
- 规则：`{"use":"roomRule","kind":"ambush","from":"mirror","n":3,"trigger":"timer","tell":0.8}`；配合：拘束者从裂缝放傀儡
- 有来源：拉维茜有次元裂缝机制，需跳另一个次元躲避 <https://www.163.com/dy/article/G2383SOR0546UD83.html>

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| siRaidMob_grimFollower |  | 无来源（原创设计） | 同种教徒拉紫色连线，线上受电击；杀一只断一段 | swipe+shot+explode+chain |
| siRaidMob_grimWarrior |  | 无来源（原创设计） | 冲刺带人撞墙眩晕1.5秒 | swipe+dash+leap |
| siRaidMob_grimElder |  | 无来源（原创设计） | 对近处尸体读条1秒，令倒下教徒以40%血爬起 | mark+shot+pool+raise |
| siRaidMob_sirocoShard |  | 无来源（原创设计） | 死后留抖动碎片，4秒后50%血重聚；打3下碎 | seq+explode+pool+rebuild |
| soulBinder | 灵魂拘束者 | 无来源（原创设计） | 拉魂线召2只傀儡，杀主控傀儡崩塌 | swipe+shot+tether |

### 阴影之棺（raid_si_shadow）

- 地图招牌：阴影之棺：玩家影子脱身攻击自己，被光照到消失（有来源参照）
- 规则：`{"use":"roomRule","kind":"shadow","count":3,"tell":0.8,"kill":"light"}`；配合：残影爆炸光能照亮；潜伏者混在影子里
- 有来源：阴影之棺与真理的意识之棺共享HP，移动后有30秒虚弱输出时间 <https://dnf.qq.com/cp/a20200922versionm/page1.html>

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| siRaidMob_grimFollower |  | 无来源（原创设计） | 同种教徒拉紫色连线，线上受电击；杀一只断一段 | swipe+shot+explode+chain |
| siRaidMob_grimWarrior |  | 无来源（原创设计） | 冲刺带人撞墙眩晕1.5秒 | swipe+dash+leap |
| siRaidMob_grimElder |  | 无来源（原创设计） | 对近处尸体读条1秒，令倒下教徒以40%血爬起 | mark+shot+pool+raise |
| siRaidMob_sirocoShard |  | 无来源（原创设计） | 死后留抖动碎片，4秒后50%血重聚；打3下碎 | seq+explode+pool+rebuild |
| phantomStalker | 暗影潜伏者 | 有来源：官方迷雾中的暗杀者靠2/3/4个分身迷惑玩家 <http://m.eirrann.com/gl/690862_1.htm> | 被重击留下替身、本体闪走再背后偷袭 | swipe+seq |
| burstShade | 爆裂残影 | 无来源（原创设计） | 死亡鼓胀0.4秒裂成2只迷你残影（30%血，不再分裂） | swipe+explode+splitDeath |

### 本组未进入任何怪物表的种类（精英 / 备用）

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| luxi | 被操纵的卢克西 | 有来源：官方卢克西是被狂暴迷惑心智的暗精灵女鬼剑士 <http://m.eirrann.com/gl/690862_1.htm> | 220内同伴死亡则狂暴6秒，攻击+30% | swipe+dash+rain+bond |
| lawOrb | 紫球 | 有来源：官方领主体内被注入1~4个灵魂球 <https://dnf.qq.com/cp/a20200922versionm/page1.html> | 紫色灵魂球，打4下碎；给同伴护甲光环 | aura |

## 奥兹玛攻坚（毁灭 / 绝望 / 恐怖 / 二阶段）

### 奥兹玛 · 毁灭之路 · Path to Ruin（ozma_ruin_path）

- 地图招牌：区域地下城：怪潮分三波定时涌入，不清完也会被推进（无来源（原创设计））
- 规则：`{"use":"roomRule","kind":"timer","waves":3,"interval":14,"escalate":"count","clearGate":false}`；配合：信徒与猎犬数量随波次增加，骑士带盾在前，催你速战速决
- 无来源（原创设计）：原创：设计：区域地下城：怪潮分三波定时涌入，不清完也会被推进

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| ozma_cultist | 奥兹玛混沌信徒 | 无来源（原创设计） | 同伴在附近倒下时头顶感叹号，随后狂暴攻速加快 | shot+buff+bond |
| ozma_hound | 混沌猎犬 | 无来源（原创设计） | 钻入地下留下土包，到你脚下停0.7秒后冲出击飞 | swipe+burrow |
| ozma_knight | 堕落混沌骑士 | 无来源（原创设计） | 正面举盾格挡弹反，绕背、抓取、击倒或重击破盾 | swipe+dash+frontShield |
| ozma_wisp | 黑雾残灵 | 无来源（原创设计） | 死亡时鼓胀0.4秒再裂成两个小雾，小体不再分裂 | shot+blink+splitDeath |
| ozma_golem | 黑焰混沌魔像 | 无来源（原创设计） | 被打倒后留下残骸，4秒后以一半血量复活 | swipe+aoe+rebuild |

### 奥兹玛 · 毁灭之路 · Resting Place（ozma_ruin_resting）

- 地图招牌：安息之墓：踏进房间棺盖震开，亡者破棺而出（无来源（原创设计））
- 规则：`{"use":"roomRule","kind":"ambush","from":"coffin","n":5,"trigger":"step","tell":1}`；配合：棺中钻出堕落骑士，祭司在后面把倒下的亡者拉起来
- 有来源：安息之墓的贝利亚斯机制：鬼火魔法阵与围绕旋转的厄运之源 <https://www.17u1u.com/xiuxian/gsgjz/213599.html>

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| ozma_knight | 堕落混沌骑士 | 无来源（原创设计） | 正面举盾格挡弹反，绕背、抓取、击倒或重击破盾 | swipe+dash+frontShield |
| ozma_cultist | 奥兹玛混沌信徒 | 无来源（原创设计） | 同伴在附近倒下时头顶感叹号，随后狂暴攻速加快 | shot+buff+bond |
| ozma_priest | 奥兹玛黑暗祭司 | 无来源（原创设计） | 举杖读条1秒，令附近尸体以40%血量爬起来 | aoe+raise |
| ozma_golem | 黑焰混沌魔像 | 无来源（原创设计） | 被打倒后留下残骸，4秒后以一半血量复活 | swipe+aoe+rebuild |
| ozma_hound | 混沌猎犬 | 无来源（原创设计） | 钻入地下留下土包，到你脚下停0.7秒后冲出击飞 | swipe+burrow |

### 奥兹玛 · 毁灭之路 · Beyond Chaos Gate（ozma_ruin_beyond）

- 地图招牌：混沌之门内部：怪物头顶浮现彩色序号，乱序击杀会回血（无来源（原创设计））
- 规则：`{"use":"roomRule","kind":"order","n":4,"marks":"color","penalty":"heal"}`；配合：信徒、残灵和眼魔带彩色序号，按序号击杀；乱序时剩余怪物回复血量
- 有来源：混沌之门内部的梵塔机制：按生成顺序打破彩色球才能使其破防 <https://www.17u1u.com/xiuxian/gsgjz/213599.html>

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| ozma_cultist | 奥兹玛混沌信徒 | 无来源（原创设计） | 同伴在附近倒下时头顶感叹号，随后狂暴攻速加快 | shot+buff+bond |
| ozma_wisp | 黑雾残灵 | 无来源（原创设计） | 死亡时鼓胀0.4秒再裂成两个小雾，小体不再分裂 | shot+blink+splitDeath |
| ozma_knight | 堕落混沌骑士 | 无来源（原创设计） | 正面举盾格挡弹反，绕背、抓取、击倒或重击破盾 | swipe+dash+frontShield |
| ozma_eye | 混沌之眼 | 无来源（原创设计） | 身边常亮一圈暗红光环，圈内玩家被减速 | laser+rain+aura |
| ozma_priest | 奥兹玛黑暗祭司 | 无来源（原创设计） | 举杖读条1秒，令附近尸体以40%血量爬起来 | aoe+raise |

### 奥兹玛 · 毁灭之路 · Gladden Plain of Ruin（ozma_ruin_gladden）

- 地图招牌：格拉登平原：旷野强风持续推着所有人往一侧飘（无来源（原创设计））
- 规则：`{"use":"roomRule","kind":"flow","dir":"right","force":60,"period":8,"gust":2.5,"windup":1}`；配合：顺风时飞行怪与弓手的投射物更难躲，逆风追猎犬很吃力，贴墙是对策
- 有来源：格拉登的德劳克用水泡禁锢玩家，并冲击带魔法阵的另一名玩家 <https://www.17u1u.com/xiuxian/gsgjz/213599.html>

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| ozma_wisp | 黑雾残灵 | 无来源（原创设计） | 死亡时鼓胀0.4秒再裂成两个小雾，小体不再分裂 | shot+blink+splitDeath |
| ozma_archer | 黑焰弓手 | 无来源（原创设计） | 射出一轮抛射箭后立刻向后撤，并给你头顶打黑焰标记，停下就被烧 | retreatShot+mark |
| ozma_eye | 混沌之眼 | 无来源（原创设计） | 身边常亮一圈暗红光环，圈内玩家被减速 | laser+rain+aura |
| ozma_hound | 混沌猎犬 | 无来源（原创设计） | 钻入地下留下土包，到你脚下停0.7秒后冲出击飞 | swipe+burrow |
| ozma_cultist | 奥兹玛混沌信徒 | 无来源（原创设计） | 同伴在附近倒下时头顶感叹号，随后狂暴攻速加快 | shot+buff+bond |

### 奥兹玛 · 毁灭之路 · Corridor of Dead（ozma_ruin_corridor）

- 地图招牌：亡者回廊：倒塌的石柱残骸遮住视线，可挡远程（无来源（原创设计））
- 规则：`{"use":"roomRule","kind":"cover","count":5,"hp":5,"blocks":"both","rebuild":false}`；配合：弓手和眼魔躲在柱后输出，玩家需借柱挡弹或打碎柱子逼出远程怪
- 有来源：亡者回廊是辅助地下城，通关后全体攻坚队员对敌伤害+20%（持续300秒） <https://dnf.qq.com/cp/a20210618ozma/page2m.html>

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| ozma_archer | 黑焰弓手 | 无来源（原创设计） | 射出一轮抛射箭后立刻向后撤，并给你头顶打黑焰标记，停下就被烧 | retreatShot+mark |
| ozma_knight | 堕落混沌骑士 | 无来源（原创设计） | 正面举盾格挡弹反，绕背、抓取、击倒或重击破盾 | swipe+dash+frontShield |
| ozma_eye | 混沌之眼 | 无来源（原创设计） | 身边常亮一圈暗红光环，圈内玩家被减速 | laser+rain+aura |
| ozma_hound | 混沌猎犬 | 无来源（原创设计） | 钻入地下留下土包，到你脚下停0.7秒后冲出击飞 | swipe+burrow |
| ozma_priest | 奥兹玛黑暗祭司 | 无来源（原创设计） | 举杖读条1秒，令附近尸体以40%血量爬起来 | aoe+raise |
| ozma_wisp | 黑雾残灵 | 无来源（原创设计） | 死亡时鼓胀0.4秒再裂成两个小雾，小体不再分裂 | shot+blink+splitDeath |

### 奥兹玛 · 绝望之路 · Crossroads of Despair（ozma_despair_crossroads）

- 地图招牌：绝望分岔路：清完一波后，岔路门后又涌出一批（无来源（原创设计））
- 规则：`{"use":"roomRule","kind":"ambush","from":"door","n":3,"trigger":"clear","tell":0.8}`；配合：猎犬与骑士冲在最前，信徒藏门后，清场后门板一齐震开
- 无来源（原创设计）：原创：设计：绝望分岔路：清完一波后，岔路门后又涌出一批

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| ozma_hound | 混沌猎犬 | 无来源（原创设计） | 钻入地下留下土包，到你脚下停0.7秒后冲出击飞 | swipe+burrow |
| ozma_knight | 堕落混沌骑士 | 无来源（原创设计） | 正面举盾格挡弹反，绕背、抓取、击倒或重击破盾 | swipe+dash+frontShield |
| ozma_cultist | 奥兹玛混沌信徒 | 无来源（原创设计） | 同伴在附近倒下时头顶感叹号，随后狂暴攻速加快 | shot+buff+bond |
| ozma_golem | 黑焰混沌魔像 | 无来源（原创设计） | 被打倒后留下残骸，4秒后以一半血量复活 | swipe+aoe+rebuild |
| ozma_archer | 黑焰弓手 | 无来源（原创设计） | 射出一轮抛射箭后立刻向后撤，并给你头顶打黑焰标记，停下就被烧 | retreatShot+mark |

### 奥兹玛 · 绝望之路 · Aventus Cradle（ozma_despair_aventus）

- 地图招牌：阿文图斯摇篮：绿色石板毒区周期性落下（有来源参照）
- 规则：`{"use":"roomRule","kind":"hazard","zone":"poison","every":6,"n":3,"r":60,"windup":1,"linger":4,"dmg":0.5,"track":false}`；配合：猎犬冲刺会逼玩家跳进毒区，魔像与祭司站在毒外守阵
- 有来源：阿文图斯的泰玛特冲击后留下大片绿色石板危险地带，需要跳跃远离 <https://www.17u1u.com/xiuxian/gsgjz/213599.html>

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| ozma_hound | 混沌猎犬 | 无来源（原创设计） | 钻入地下留下土包，到你脚下停0.7秒后冲出击飞 | swipe+burrow |
| ozma_golem | 黑焰混沌魔像 | 无来源（原创设计） | 被打倒后留下残骸，4秒后以一半血量复活 | swipe+aoe+rebuild |
| ozma_wisp | 黑雾残灵 | 无来源（原创设计） | 死亡时鼓胀0.4秒再裂成两个小雾，小体不再分裂 | shot+blink+splitDeath |
| ozma_priest | 奥兹玛黑暗祭司 | 无来源（原创设计） | 举杖读条1秒，令附近尸体以40%血量爬起来 | aoe+raise |
| ozma_eye | 混沌之眼 | 无来源（原创设计） | 身边常亮一圈暗红光环，圈内玩家被减速 | laser+rain+aura |

### 奥兹玛 · 绝望之路 · Phylis Path（ozma_despair_phylis）

- 地图招牌：费利斯之路：地面地刺追着玩家脚下破土（有来源参照）
- 规则：`{"use":"roomRule","kind":"hazard","zone":"thorn","every":7,"n":4,"r":50,"windup":1,"linger":5,"dmg":0.5,"track":true}`；配合：骑士与魔像近身缠斗时玩家被地刺逼出走位，弓手趁机放箭
- 有来源：费利斯的德斯佩罗在地图布置地刺，引导其冲撞地刺3次可破防（namu：撞到地刺则进入虚弱） <https://namu.wiki/w/%EC%A0%88%EB%A7%9D%EC%9D%98%20%EA%B0%88%EB%A6%BC%EA%B8%B8>

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| ozma_knight | 堕落混沌骑士 | 无来源（原创设计） | 正面举盾格挡弹反，绕背、抓取、击倒或重击破盾 | swipe+dash+frontShield |
| ozma_golem | 黑焰混沌魔像 | 无来源（原创设计） | 被打倒后留下残骸，4秒后以一半血量复活 | swipe+aoe+rebuild |
| ozma_hound | 混沌猎犬 | 无来源（原创设计） | 钻入地下留下土包，到你脚下停0.7秒后冲出击飞 | swipe+burrow |
| ozma_archer | 黑焰弓手 | 无来源（原创设计） | 射出一轮抛射箭后立刻向后撤，并给你头顶打黑焰标记，停下就被烧 | retreatShot+mark |

### 奥兹玛 · 绝望之路 · Lunen Silent Forest（ozma_despair_lunen）

- 地图招牌：沉默之森卢伦：漆黑的森林，只有玩家身边和灯笼有光（无来源（原创设计））
- 规则：`{"use":"roomRule","kind":"dark","radius":120,"lamps":5,"lampHp":2,"relight":false}`；配合：残灵与眼魔在暗处看不见，信徒在黑暗里放追踪弹，打灭灯笼视野更小
- 有来源：沉默之森卢伦的桀特用成排球体和冲击路线机制 <https://www.17u1u.com/xiuxian/gsgjz/213599.html>

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| ozma_wisp | 黑雾残灵 | 无来源（原创设计） | 死亡时鼓胀0.4秒再裂成两个小雾，小体不再分裂 | shot+blink+splitDeath |
| ozma_eye | 混沌之眼 | 无来源（原创设计） | 身边常亮一圈暗红光环，圈内玩家被减速 | laser+rain+aura |
| ozma_cultist | 奥兹玛混沌信徒 | 无来源（原创设计） | 同伴在附近倒下时头顶感叹号，随后狂暴攻速加快 | shot+buff+bond |
| ozma_priest | 奥兹玛黑暗祭司 | 无来源（原创设计） | 举杖读条1秒，令附近尸体以40%血量爬起来 | aoe+raise |

### 奥兹玛 · 绝望之路 · Serha Grief Swamp（ozma_despair_serha）

- 地图招牌：悲叹之沼赛赫：沼泽地面生出减速泥潭（无来源（原创设计））
- 规则：`{"use":"roomRule","kind":"hazard","zone":"slow","every":8,"n":4,"r":75,"linger":6,"dmg":0.2,"windup":1,"track":false}`；配合：魔像与弓手逼玩家陷泥后再打，祭司在泥潭外读条诅咒
- 有来源：悲叹之沼是辅助地下城，通关后提高理智上限，并在营地持续恢复理智 <https://dnf.qq.com/cp/a20210618ozma/page2m.html>

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| ozma_cultist | 奥兹玛混沌信徒 | 无来源（原创设计） | 同伴在附近倒下时头顶感叹号，随后狂暴攻速加快 | shot+buff+bond |
| ozma_golem | 黑焰混沌魔像 | 无来源（原创设计） | 被打倒后留下残骸，4秒后以一半血量复活 | swipe+aoe+rebuild |
| ozma_priest | 奥兹玛黑暗祭司 | 无来源（原创设计） | 举杖读条1秒，令附近尸体以40%血量爬起来 | aoe+raise |
| ozma_archer | 黑焰弓手 | 无来源（原创设计） | 射出一轮抛射箭后立刻向后撤，并给你头顶打黑焰标记，停下就被烧 | retreatShot+mark |
| ozma_wisp | 黑雾残灵 | 无来源（原创设计） | 死亡时鼓胀0.4秒再裂成两个小雾，小体不再分裂 | shot+blink+splitDeath |
| ozma_hound | 混沌猎犬 | 无来源（原创设计） | 钻入地下留下土包，到你脚下停0.7秒后冲出击飞 | swipe+burrow |

### 奥兹玛 · 恐怖之路 · Land of Terror（ozma_terror_land）

- 地图招牌：恐怖之地：全体怪物周期性披上护盾，只在窗口期可伤（无来源（原创设计））
- 规则：`{"use":"roomRule","kind":"shell","layers":4,"vulnerableEvery":12,"window":2.5}`；配合：盾期里骑士与魔像继续逼近，等窗口期集火；眼魔趁盾期开光环
- 无来源（原创设计）：原创：设计：恐怖之地：全体怪物周期性披上护盾，只在窗口期可伤

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| ozma_knight | 堕落混沌骑士 | 无来源（原创设计） | 正面举盾格挡弹反，绕背、抓取、击倒或重击破盾 | swipe+dash+frontShield |
| ozma_golem | 黑焰混沌魔像 | 无来源（原创设计） | 被打倒后留下残骸，4秒后以一半血量复活 | swipe+aoe+rebuild |
| ozma_cultist | 奥兹玛混沌信徒 | 无来源（原创设计） | 同伴在附近倒下时头顶感叹号，随后狂暴攻速加快 | shot+buff+bond |
| ozma_priest | 奥兹玛黑暗祭司 | 无来源（原创设计） | 举杖读条1秒，令附近尸体以40%血量爬起来 | aoe+raise |
| ozma_eye | 混沌之眼 | 无来源（原创设计） | 身边常亮一圈暗红光环，圈内玩家被减速 | laser+rain+aura |

### 奥兹玛 · 恐怖之路 · Grauben Sanctum（ozma_terror_grauben）

- 地图招牌：恐怖圣地格罗贝尼：全图怪物之间连着锁链，杀一只会电击相邻者（无来源（原创设计））
- 规则：`{"use":"roomRule","kind":"chain","linkDist":220,"tick":0.5}`；配合：信徒与残灵、眼魔彼此连线，绕开线或先杀一端断链
- 有来源：格罗贝尼的卡赞会用锁链禁锢玩家后施放红圈攻击，需击破锁链 <https://www.17u1u.com/xiuxian/gsgjz/213599.html>

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| ozma_cultist | 奥兹玛混沌信徒 | 无来源（原创设计） | 同伴在附近倒下时头顶感叹号，随后狂暴攻速加快 | shot+buff+bond |
| ozma_wisp | 黑雾残灵 | 无来源（原创设计） | 死亡时鼓胀0.4秒再裂成两个小雾，小体不再分裂 | shot+blink+splitDeath |
| ozma_eye | 混沌之眼 | 无来源（原创设计） | 身边常亮一圈暗红光环，圈内玩家被减速 | laser+rain+aura |
| ozma_knight | 堕落混沌骑士 | 无来源（原创设计） | 正面举盾格挡弹反，绕背、抓取、击倒或重击破盾 | swipe+dash+frontShield |

### 奥兹玛 · 恐怖之路 · Eldfell Infernal Gorge（ozma_terror_eldfell）

- 地图招牌：永燃溪谷：火焰从天空坠落烧灼地面（无来源（原创设计））
- 规则：`{"use":"roomRule","kind":"hazard","zone":"fire","every":9,"n":5,"r":60,"windup":1,"linger":4,"dmg":0.5,"track":false}`；配合：魔像与弓手本身带火，玩家被火区逼进猎犬扑击范围
- 有来源：永燃溪谷艾尔拉：先出魔法圈，再出现一群乌鸦攻击玩家 <https://www.17u1u.com/xiuxian/gsgjz/213599.html>

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| ozma_golem | 黑焰混沌魔像 | 无来源（原创设计） | 被打倒后留下残骸，4秒后以一半血量复活 | swipe+aoe+rebuild |
| ozma_archer | 黑焰弓手 | 无来源（原创设计） | 射出一轮抛射箭后立刻向后撤，并给你头顶打黑焰标记，停下就被烧 | retreatShot+mark |
| ozma_hound | 混沌猎犬 | 无来源（原创设计） | 钻入地下留下土包，到你脚下停0.7秒后冲出击飞 | swipe+burrow |
| ozma_knight | 堕落混沌骑士 | 无来源（原创设计） | 正面举盾格挡弹反，绕背、抓取、击倒或重击破盾 | swipe+dash+frontShield |
| ozma_wisp | 黑雾残灵 | 无来源（原创设计） | 死亡时鼓胀0.4秒再裂成两个小雾，小体不再分裂 | shot+blink+splitDeath |

### 奥兹玛 · 恐怖之路 · Martyr’s Chapel（ozma_terror_martyr）

- 地图招牌：殉教者礼拜堂：两拨怪互相敌对，玩家可坐收渔利（无来源（原创设计））
- 规则：`{"use":"roomRule","kind":"faction","a":["ozma_knight","ozma_golem"],"b":["ozma_cultist","ozma_priest","ozma_archer"],"infight":true}`；配合：骑士和魔像与信徒祭司弓手互殴，玩家引仇恨后补刀
- 有来源：殉教者礼拜堂：红色区域有步兵推进，玩家要从步兵空缺处通过 <https://www.17u1u.com/xiuxian/gsgjz/213599.html>

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| ozma_knight | 堕落混沌骑士 | 无来源（原创设计） | 正面举盾格挡弹反，绕背、抓取、击倒或重击破盾 | swipe+dash+frontShield |
| ozma_cultist | 奥兹玛混沌信徒 | 无来源（原创设计） | 同伴在附近倒下时头顶感叹号，随后狂暴攻速加快 | shot+buff+bond |
| ozma_priest | 奥兹玛黑暗祭司 | 无来源（原创设计） | 举杖读条1秒，令附近尸体以40%血量爬起来 | aoe+raise |
| ozma_archer | 黑焰弓手 | 无来源（原创设计） | 射出一轮抛射箭后立刻向后撤，并给你头顶打黑焰标记，停下就被烧 | retreatShot+mark |
| ozma_golem | 黑焰混沌魔像 | 无来源（原创设计） | 被打倒后留下残骸，4秒后以一半血量复活 | swipe+aoe+rebuild |

### 奥兹玛 · 恐怖之路 · Red Altar of Paradise（ozma_terror_red_altar）

- 地图招牌：赤红乐园祭坛：红色诅咒层层叠加，只能靠祭坛洗掉（无来源（原创设计））
- 规则：`{"use":"roomRule","kind":"curse","stack":1,"every":9,"max":3,"cleanse":"altar"}`；配合：祭司与信徒让诅咒叠得更快，猎犬逼玩家无法站在祭坛上
- 有来源：赤红乐园祭坛：进入三个魔法圈使其消失才能解除副官无敌；通关可解除卡赞的不死状态 <https://www.17u1u.com/xiuxian/gsgjz/213599.html>

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| ozma_cultist | 奥兹玛混沌信徒 | 无来源（原创设计） | 同伴在附近倒下时头顶感叹号，随后狂暴攻速加快 | shot+buff+bond |
| ozma_hound | 混沌猎犬 | 无来源（原创设计） | 钻入地下留下土包，到你脚下停0.7秒后冲出击飞 | swipe+burrow |
| ozma_priest | 奥兹玛黑暗祭司 | 无来源（原创设计） | 举杖读条1秒，令附近尸体以40%血量爬起来 | aoe+raise |
| ozma_eye | 混沌之眼 | 无来源（原创设计） | 身边常亮一圈暗红光环，圈内玩家被减速 | laser+rain+aura |
| ozma_wisp | 黑雾残灵 | 无来源（原创设计） | 死亡时鼓胀0.4秒再裂成两个小雾，小体不再分裂 | shot+blink+splitDeath |

### 奥兹玛 · 埃利诺 Elerinon（ozma_p2_elerinon）

- 地图招牌：埃利诺斯启示之塔：警告标志从天空坠下魔法雷，留下地面雷区（有来源参照）
- 规则：`{"use":"roomRule","kind":"hazard","zone":"lightning","every":5,"n":4,"r":55,"windup":1,"linger":3,"dmg":0.6,"track":false}`；配合：眼魔与弓手配合雷落点压制走位，残灵牵制
- 有来源：埃利诺斯（启示之塔）会在地图随机位置出现警告标志，从天空坠落魔法并留下地面区域 <https://dnf.qq.com/cp/a20210618ozma/page2m.html>

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| ozma_eye | 混沌之眼 | 无来源（原创设计） | 身边常亮一圈暗红光环，圈内玩家被减速 | laser+rain+aura |
| ozma_archer | 黑焰弓手 | 无来源（原创设计） | 射出一轮抛射箭后立刻向后撤，并给你头顶打黑焰标记，停下就被烧 | retreatShot+mark |
| ozma_wisp | 黑雾残灵 | 无来源（原创设计） | 死亡时鼓胀0.4秒再裂成两个小雾，小体不再分裂 | shot+blink+splitDeath |
| ozma_cultist | 奥兹玛混沌信徒 | 无来源（原创设计） | 同伴在附近倒下时头顶感叹号，随后狂暴攻速加快 | shot+buff+bond |
| ozma_knight | 堕落混沌骑士 | 无来源（原创设计） | 正面举盾格挡弹反，绕背、抓取、击倒或重击破盾 | swipe+dash+frontShield |

### 奥兹玛 · 阿尔米斯 Armis（ozma_p2_armis）

- 地图招牌：阿尔米斯镜之庭园：镜中分出玩家的影子来攻击自己（无来源（原创设计））
- 规则：`{"use":"roomRule","kind":"shadow","count":2,"tell":1,"kill":"light"}`；配合：信徒与残灵在镜面间游走，影子出现时必须用光处理，祭司诅咒加深影子
- 有来源：棱镜庭院阿尔米斯：黑白球碰撞与阴阳镜机制，把黑球放到白镜、白球放到黑镜 <https://www.17u1u.com/xiuxian/gsgjz/213599.html>

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| ozma_cultist | 奥兹玛混沌信徒 | 无来源（原创设计） | 同伴在附近倒下时头顶感叹号，随后狂暴攻速加快 | shot+buff+bond |
| ozma_wisp | 黑雾残灵 | 无来源（原创设计） | 死亡时鼓胀0.4秒再裂成两个小雾，小体不再分裂 | shot+blink+splitDeath |
| ozma_priest | 奥兹玛黑暗祭司 | 无来源（原创设计） | 举杖读条1秒，令附近尸体以40%血量爬起来 | aoe+raise |
| ozma_knight | 堕落混沌骑士 | 无来源（原创设计） | 正面举盾格挡弹反，绕背、抓取、击倒或重击破盾 | swipe+dash+frontShield |
| ozma_archer | 黑焰弓手 | 无来源（原创设计） | 射出一轮抛射箭后立刻向后撤，并给你头顶打黑焰标记，停下就被烧 | retreatShot+mark |

### 奥兹玛 · 混沌王座 Throne（ozma_p2_throne）

- 地图招牌：混沌王座：整个大厅周期性往中心塌陷牵引（无来源（原创设计））
- 规则：`{"use":"roomRule","kind":"gravity","pull":0.8,"period":18,"hold":1.5,"target":"center"}`；配合：猎犬与骑士被拉到中心群聚，魔像守中心，范围技能收割
- 有来源：混沌王座奥兹玛：夺命锁链，玩家两两连接，黑链需远离、红链需靠近 <https://www.17u1u.com/xiuxian/gsgjz/213599.html>

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| ozma_hound | 混沌猎犬 | 无来源（原创设计） | 钻入地下留下土包，到你脚下停0.7秒后冲出击飞 | swipe+burrow |
| ozma_knight | 堕落混沌骑士 | 无来源（原创设计） | 正面举盾格挡弹反，绕背、抓取、击倒或重击破盾 | swipe+dash+frontShield |
| ozma_golem | 黑焰混沌魔像 | 无来源（原创设计） | 被打倒后留下残骸，4秒后以一半血量复活 | swipe+aoe+rebuild |
| ozma_cultist | 奥兹玛混沌信徒 | 无来源（原创设计） | 同伴在附近倒下时头顶感叹号，随后狂暴攻速加快 | shot+buff+bond |
| ozma_eye | 混沌之眼 | 无来源（原创设计） | 身边常亮一圈暗红光环，圈内玩家被减速 | laser+rain+aura |
| ozma_priest | 奥兹玛黑暗祭司 | 无来源（原创设计） | 举杖读条1秒，令附近尸体以40%血量爬起来 | aoe+raise |
| ozma_archer | 黑焰弓手 | 无来源（原创设计） | 射出一轮抛射箭后立刻向后撤，并给你头顶打黑焰标记，停下就被烧 | retreatShot+mark |

### 本组未进入任何怪物表的种类（精英 / 备用）

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| ozma_gate_ruin | 毁灭门将 | 无来源（原创设计） | 被锁定后第一次有攻击逼近就瞬步到背后，并用重击反击 | guard+swipe+dash+sidestep |
| ozma_gate_despair | 绝望门将 | 无来源（原创设计） | 召唤两只残灵傀儡并拉出可见的灵线，主控死亡傀儡立即崩塌 | guard+swipe+shot+aoe+tether |
| ozma_gate_terror | 恐怖门将 | 无来源（原创设计） | 身后常亮红色战旗光环：场内同伴受到的伤害大幅降低 | guard+swipe+aoe+rain+dash+aura |

## 安徒恩攻坚

### 黑雾之源（raid_an_fog）

- 地图招牌：黑雾吞没舞台，只有身边一圈和灯笼能看清（有来源参照）
- 规则：`{"use":"roomRule","kind":"dark","radius":160,"lamps":3,"lampHp":2,"relight":true}`；配合：黑雾幼体躲在雾里放扇形弹，爬行者摸黑扑出；打灭灯笼会缩圈，打亮灯笼才看得清
- 有来源：官方黑雾之源的地图小怪是塔尔坦降灵术士与塔尔坦暗杀者，精英吞噬魔会召唤血球，限时未打破就出现小血球导致黑雾扩散 <https://dnf.qq.com/act/a20150107chapter/page4.shtml>
- 无来源（原创设计）：原创：黑雾之源用 dark 规则（玩家周围亮，黑雾吞没其余）+ 灯笼可重新点亮，对应黑雾扩散主题

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| anMob_fogling |  | 无来源（原创设计） | 黑雾幼体放出扇形三连弹后向后飘退，再标记脚下延迟爆 | retreatShot+mark |
| anMob_crawler |  | 无来源（原创设计） | 爬行者前肢蓄力后跃扑落点红圈，扑完趴地硬直 | swipe+leap |

### 震颤的大地 A（raid_an_quake_a）

- 地图招牌：天花板不断落下钢管，钢管落地裂开爬出爬行者（有来源参照）
- 规则：`{"use":"roomRule","kind":"ambush","from":"ceiling","n":3,"trigger":"timer","tell":0.9}`；配合：钢管落点先出红圈，落地后爬出爬行者与幼虫；站场边跑动躲避，及时打碎钢管
- 有来源：震颤的大地左房弗雷伊内斯升空后向玩家脚下投掷炸药柱，场上柱子过多会狂暴并使周围玩家眩晕，需及时打掉 <https://dnf.qq.com/act/a20150107chapter/page4.shtml>
- 有来源：进房后需要有人跑到屏幕中间，绿名才会从异次元裂缝中出现，之后不停落下钢管，玩家需在场边跑动躲避 <https://ol.gamersky.com/z/dnf/202006/1293342.shtml>
- 无来源（原创设计）：原创：钢管落地后裂开爬出爬行者（ambush ceiling），对应官方落钢管、炸药柱但将其落地转为刷怪

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| anMob_crawler |  | 无来源（原创设计） | 爬行者前肢蓄力后跃扑落点红圈，扑完趴地硬直 | swipe+leap |
| anMob_larva |  | 有来源：官方熔岩虫成虫潜地不可攻击、冲出击飞；幼虫变异后进化 <https://dnf.qq.com/act/a20150107chapter/page4.shtml> | 孵化幼虫钻地潜行，土包追到脚下0.7秒后冲出击飞，随后自爆 | burrow+explode |
| anMob_slag |  | 无来源（原创设计） | 熔渣巨像被击杀后留下残骸堆，4秒后以半血复活，补刀残骸可碎 | swipe+aoe+rebuild |

### 震颤的大地 B（raid_an_quake_b）

- 地图招牌：周期性被黑暗禁域向场中央吸（有来源参照）
- 规则：`{"use":"roomRule","kind":"gravity","pull":0.8,"period":22,"hold":1.5,"target":"center"}`；配合：吸到中央时被肉质增生体的圆环范围罩住，幼体在中心放追踪弹；靠墙站位+跳起可抗拒
- 有来源：震颤的大地右房伊奥利有黑暗禁域（吸附玩家）与召唤4个血球，血球爆炸造成高伤害并为其回血 <https://dnf.qq.com/act/a20150107chapter/page4.shtml>
- 无来源（原创设计）：原创：gravity center 周期牵引对应黑暗禁域吸附

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| anMob_fogling |  | 无来源（原创设计） | 黑雾幼体放出扇形三连弹后向后飘退，再标记脚下延迟爆 | retreatShot+mark |
| anMob_flesh |  | 无来源（原创设计） | 增生体头顶常亮治疗光环，范围内的同伴持续回血，杀它光环消失 | aoe+shot+aura |
| anMob_crawler |  | 无来源（原创设计） | 爬行者前肢蓄力后跃扑落点红圈，扑完趴地硬直 | swipe+leap |

### 舰炮防御战（raid_an_cannon）

- 地图招牌：守炮：怪潮分四波持续涌来，不清完也推进（有来源参照）
- 规则：`{"use":"roomRule","kind":"timer","waves":4,"interval":12,"escalate":"count","clearGate":false}`；配合：每波追加一批爬行者与易爆幼虫，幼虫死亡自爆会炸开成群的爬行者；优先清自爆虫
- 有来源：舰炮防御战的怪物有易爆能量（接近目标或死亡时自爆）、青铜泰坦周期性伴随大量杂兵出现，击杀泰坦后出现能量球，集齐3颗主炮充能完毕通关 <https://dnf.qq.com/act/a20150107chapter/page4.shtml>
- 无来源（原创设计）：原创：timer 定时增援四波，每波数量递增；对应青铜泰坦伴随杂兵周期出现

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| anMob_crawler |  | 无来源（原创设计） | 爬行者前肢蓄力后跃扑落点红圈，扑完趴地硬直 | swipe+leap |
| anMob_larva |  | 有来源：官方熔岩虫成虫潜地不可攻击、冲出击飞；幼虫变异后进化 <https://dnf.qq.com/act/a20150107chapter/page4.shtml> | 孵化幼虫钻地潜行，土包追到脚下0.7秒后冲出击飞，随后自爆 | burrow+explode |
| anMob_fogling |  | 无来源（原创设计） | 黑雾幼体放出扇形三连弹后向后飘退，再标记脚下延迟爆 | retreatShot+mark |

### 擎天之柱（raid_an_pillar）

- 地图招牌：进房踩到光圈才会有尸体从棺中爬起（有来源参照）
- 规则：`{"use":"roomRule","kind":"ambush","from":"coffin","n":7,"trigger":"step","tell":1.2}`；配合：熔渣巨像从棺中起身，被打碎后残骸会复活，需补刀残骸；肉质增生体给它加血
- 有来源：擎天之柱的僵尸被击倒后倒地无敌，被杀死时出现回复100%HP的血球并在一段时间后复活，咬中玩家会为克瑞夫回血 <http://dnf.17173.com/content/2015-06-15/20150615114715464_all.shtml>
- 有来源：擎天之柱每隔一段时间出现两个光柱，需把僵尸搬进光柱内才能破除克瑞夫的无敌 <https://dnf.qq.com/act/a20150107chapter/page4.shtml>
- 无来源（原创设计）：原创：ambush coffin 踩光圈触发，熔渣巨像带 rebuild 对应僵尸复活

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| anMob_slag |  | 无来源（原创设计） | 熔渣巨像被击杀后留下残骸堆，4秒后以半血复活，补刀残骸可碎 | swipe+aoe+rebuild |
| anMob_flesh |  | 无来源（原创设计） | 增生体头顶常亮治疗光环，范围内的同伴持续回血，杀它光环消失 | aoe+shot+aura |
| anMob_larva |  | 有来源：官方熔岩虫成虫潜地不可攻击、冲出击飞；幼虫变异后进化 <https://dnf.qq.com/act/a20150107chapter/page4.shtml> | 孵化幼虫钻地潜行，土包追到脚下0.7秒后冲出击飞，随后自爆 | burrow+explode |

### 能量阻截战（raid_an_egale）

- 地图招牌：全体怪周期性披上能量护罩，只有窗口期能伤（有来源参照）
- 规则：`{"use":"roomRule","kind":"shell","layers":3,"vulnerableEvery":11,"window":2.5}`；配合：护罩撤掉的2.5秒里集火；爬行者类快怪没有，幼虫窗口期自爆，让玩家掌握节奏
- 有来源：能量阻截战的精英有粉碎之阿托尔、巡视者梅尔塔、熔岩虫、恐怖邪念体，小怪为塔尔坦弓箭手，精英平时处于无敌/封印状态需特定机制破除 <https://dnf.qq.com/act/a20150107chapter/page4.shtml>
- 无来源（原创设计）：原创：shell 规则让全体怪周期披甲，窗口期才可伤，对应精英平时无敌需机制破除

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| anMob_slag |  | 无来源（原创设计） | 熔渣巨像被击杀后留下残骸堆，4秒后以半血复活，补刀残骸可碎 | swipe+aoe+rebuild |
| anMob_larva |  | 有来源：官方熔岩虫成虫潜地不可攻击、冲出击飞；幼虫变异后进化 <https://dnf.qq.com/act/a20150107chapter/page4.shtml> | 孵化幼虫钻地潜行，土包追到脚下0.7秒后冲出击飞，随后自爆 | burrow+explode |
| anMob_fogling |  | 无来源（原创设计） | 黑雾幼体放出扇形三连弹后向后飘退，再标记脚下延迟爆 | retreatShot+mark |

### 孵化所 · 熔岩怪虫（raid_an_hatch_worm）

- 地图招牌：场内有可重建的龟壳掩体，幼虫钻地冲锋会撞坏它（有来源参照）
- 规则：`{"use":"roomRule","kind":"cover","count":2,"hp":3,"blocks":"both","rebuild":true}`；配合：躲龟壳后幼虫钻地冲出会撞壳眩晕；渣怪与爬行者在壳外逼玩家出来
- 有来源：熔岩虫平时潜地不可攻击，锁定一名玩家后连续冲锋3次，撞上熔岩巨龟被杀后留下的龟壳会眩晕破防；失败则在场中央释放吞噬并从四周生成地刺 <https://dnf.qq.com/act/a20150107chapter/page4.shtml>
- 有来源：熔岩虫吐出的幼虫会变异（不动且易受伤）再进化为成虫加入战斗，成虫潜地、喷火球、集体冲锋 <https://dnf.qq.com/act/a20150107chapter/page4.shtml>
- 有来源：左侧周期出现缓慢爬行的熔岩巨龟，击杀后留下坚硬龟壳，被锁定玩家躲到龟壳后让熔岩虫撞上 <https://ol.gamersky.com/z/dnf/202006/1294719_2.shtml>
- 无来源（原创设计）：原创：cover 龟壳（可重建），幼虫钻地冲锋可撞坏龟壳

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| anMob_larva |  | 有来源：官方熔岩虫成虫潜地不可攻击、冲出击飞；幼虫变异后进化 <https://dnf.qq.com/act/a20150107chapter/page4.shtml> | 孵化幼虫钻地潜行，土包追到脚下0.7秒后冲出击飞，随后自爆 | burrow+explode |
| anMob_slag |  | 无来源（原创设计） | 熔渣巨像被击杀后留下残骸堆，4秒后以半血复活，补刀残骸可碎 | swipe+aoe+rebuild |
| anMob_crawler |  | 无来源（原创设计） | 爬行者前肢蓄力后跃扑落点红圈，扑完趴地硬直 | swipe+leap |

### 孵化所 · 巡视者梅尔塔（raid_an_hatch_meltha）

- 地图招牌：魔眼凝视叠石化诅咒，打碎发电机灯可清除（有来源参照）
- 规则：`{"use":"roomRule","kind":"curse","stack":1,"every":4,"max":4,"cleanse":"lamp"}`；配合：黑雾幼体远程压制逼玩家站着不动，不打灯就叠满石化；增生体圆环封锁灯旁
- 有来源：巡视者梅尔塔吐出能量球（无人触碰会引爆），场地四角有带护罩的小发电机，被踩碎后出现追踪玩家爆炸的鬼火；低血量召唤魔眼赛尔，进入其范围者被石化 <https://dnf.qq.com/act/a20150107chapter/page4.shtml>
- 无来源（原创设计）：原创：curse 叠石化诅咒，击碎发电机灯清除

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| anMob_fogling |  | 无来源（原创设计） | 黑雾幼体放出扇形三连弹后向后飘退，再标记脚下延迟爆 | retreatShot+mark |
| anMob_flesh |  | 无来源（原创设计） | 增生体头顶常亮治疗光环，范围内的同伴持续回血，杀它光环消失 | aoe+shot+aura |
| anMob_slag |  | 无来源（原创设计） | 熔渣巨像被击杀后留下残骸堆，4秒后以半血复活，补刀残骸可碎 | swipe+aoe+rebuild |

### 孵化所 · 粉碎者阿托尔（raid_an_hatch_atol）

- 地图招牌：地面持续留下追着玩家的火路（有来源参照）
- 规则：`{"use":"roomRule","kind":"hazard","zone":"fire","every":5,"n":3,"r":70,"windup":1,"linger":5,"dmg":0.5,"track":true}`；配合：熔渣巨像圆形火圈叠在火路上，逼玩家贴身近战跳出
- 有来源：粉碎之阿托尔周期在脚下放置火路灼烧玩家；若1P不在其近战范围内会释放全屏火焰爆炸，需待在圈内；还会召唤可被打碎的落石 <https://dnf.qq.com/act/a20150107chapter/page4.shtml>
- 无来源（原创设计）：原创：hazard fire 追踪火路，对应脚下火路

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| anMob_slag |  | 无来源（原创设计） | 熔渣巨像被击杀后留下残骸堆，4秒后以半血复活，补刀残骸可碎 | swipe+aoe+rebuild |
| anMob_larva |  | 有来源：官方熔岩虫成虫潜地不可攻击、冲出击飞；幼虫变异后进化 <https://dnf.qq.com/act/a20150107chapter/page4.shtml> | 孵化幼虫钻地潜行，土包追到脚下0.7秒后冲出击飞，随后自爆 | burrow+explode |
| anMob_crawler |  | 无来源（原创设计） | 爬行者前肢蓄力后跃扑落点红圈，扑完趴地硬直 | swipe+leap |

### 孵化所 · 恐怖邪念体（raid_an_hatch_wraith）

- 地图招牌：玩家的影子被分出来攻击玩家，真假难辨（有来源参照）
- 规则：`{"use":"roomRule","kind":"shadow","count":3,"tell":1,"kill":"light"}`；配合：黑雾幼体负责假幻影（blink 假身），影子站在暗处出现，用光才能消灭
- 有来源：恐怖邪念体按中-下-上顺序召唤3次鲜血怨灵，其中两次是假的会造成多段伤害，真怨灵让玩家携带鬼火去触碰邪念体解除无敌；还会潜地猛咬与发射血池 <https://dnf.qq.com/act/a20150107chapter/page4.shtml>
- 无来源（原创设计）：原创：shadow 规则，玩家的影子被分出，需要光照/时间击杀，对应真假幻影

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| anMob_fogling |  | 无来源（原创设计） | 黑雾幼体放出扇形三连弹后向后飘退，再标记脚下延迟爆 | retreatShot+mark |
| anMob_flesh |  | 无来源（原创设计） | 增生体头顶常亮治疗光环，范围内的同伴持续回血，杀它光环消失 | aoe+shot+aura |
| anMob_crawler |  | 无来源（原创设计） | 爬行者前肢蓄力后跃扑落点红圈，扑完趴地硬直 | swipe+leap |

### 紫色感染孵化场（raid_an_infect）

- 地图招牌：感染孵化场定时孵蛋出虫（有来源参照）
- 规则：`{"use":"roomRule","kind":"ambush","from":"egg","n":4,"trigger":"timer","tell":0.8}`；配合：蛋裂开爬出幼虫，增生体光环让幼虫恢复；先打增生体再清蛋
- 有来源：感染孵化场的孵化母体本体不移动不攻击，持续孵化蛋并召唤小怪；其出现期间每45秒会在能源图与火山图召唤一波自爆虫子 <https://dnf.17173.com/content/2015-06-16/20150616094605658_all.shtml>
- 无来源（原创设计）：原创：ambush egg 定时孵蛋出虫

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| anMob_flesh |  | 无来源（原创设计） | 增生体头顶常亮治疗光环，范围内的同伴持续回血，杀它光环消失 | aoe+shot+aura |
| anMob_larva |  | 有来源：官方熔岩虫成虫潜地不可攻击、冲出击飞；幼虫变异后进化 <https://dnf.qq.com/act/a20150107chapter/page4.shtml> | 孵化幼虫钻地潜行，土包追到脚下0.7秒后冲出击飞，随后自爆 | burrow+explode |
| anMob_crawler |  | 无来源（原创设计） | 爬行者前肢蓄力后跃扑落点红圈，扑完趴地硬直 | swipe+leap |

### 黑色火山（raid_an_volcano）

- 地图招牌：地面一块块油坑，火一点就烧（无来源（原创设计））
- 规则：`{"use":"roomRule","kind":"hazard","zone":"oil","every":6,"n":3,"r":64,"windup":1,"linger":6,"dmg":0.5,"track":false}`；配合：熔渣巨像火焰圈会点燃油坑，玩家可借此烧一排虫；幼虫自爆也点火
- 有来源：黑色火山的精英有黑烟之克雷斯、魔刹石伊弗、深渊之梅迪尔，领主全能之玛特伽用魔法阵召唤金土血风幻象；梅迪尔场地分成地砖，需点亮才能伤害，点燃后地砖燃烧 <https://dnf.qq.com/act/a20150107chapter/page4.shtml>
- 无来源（原创设计）：原创：hazard oil 地面油坑，熔渣巨像的火焰范围可点燃

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| anMob_slag |  | 无来源（原创设计） | 熔渣巨像被击杀后留下残骸堆，4秒后以半血复活，补刀残骸可碎 | swipe+aoe+rebuild |
| anMob_larva |  | 有来源：官方熔岩虫成虫潜地不可攻击、冲出击飞；幼虫变异后进化 <https://dnf.qq.com/act/a20150107chapter/page4.shtml> | 孵化幼虫钻地潜行，土包追到脚下0.7秒后冲出击飞，随后自爆 | burrow+explode |
| anMob_fogling |  | 无来源（原创设计） | 黑雾幼体放出扇形三连弹后向后飘退，再标记脚下延迟爆 | retreatShot+mark |

### 安徒恩的心脏 1（raid_an_heart_1）

- 地图招牌：心脏内部感染叠层，击杀怪物才能清除（无来源（原创设计））
- 规则：`{"use":"roomRule","kind":"curse","stack":1,"every":7,"max":4,"cleanse":"kill"}`；配合：增生体与幼虫快速出现，鼓励速杀换净化
- 有来源：官方安徒恩的心脏房间只有心脏本体，怪物技能一栏标注无特殊技能 <https://dnf.qq.com/act/a20150107chapter/page4.shtml>
- 无来源（原创设计）：原创：curse 感染叠层，击杀清除

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| anMob_flesh |  | 无来源（原创设计） | 增生体头顶常亮治疗光环，范围内的同伴持续回血，杀它光环消失 | aoe+shot+aura |
| anMob_larva |  | 有来源：官方熔岩虫成虫潜地不可攻击、冲出击飞；幼虫变异后进化 <https://dnf.qq.com/act/a20150107chapter/page4.shtml> | 孵化幼虫钻地潜行，土包追到脚下0.7秒后冲出击飞，随后自爆 | burrow+explode |

### 安徒恩的心脏 2（raid_an_heart_2）

- 地图招牌：血管灵线把全图怪连成一串（无来源（原创设计））
- 规则：`{"use":"roomRule","kind":"chain","linkDist":180,"tick":0.8}`；配合：三只爬行者之间拉电弧，杀掉一端断链；黑雾幼体在后排喷弹
- 无来源（原创设计）：原创：chain 血管灵线，同类怪互相连电弧

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| anMob_crawler |  | 无来源（原创设计） | 爬行者前肢蓄力后跃扑落点红圈，扑完趴地硬直 | swipe+leap |
| anMob_fogling |  | 无来源（原创设计） | 黑雾幼体放出扇形三连弹后向后飘退，再标记脚下延迟爆 | retreatShot+mark |
| anMob_flesh |  | 无来源（原创设计） | 增生体头顶常亮治疗光环，范围内的同伴持续回血，杀它光环消失 | aoe+shot+aura |

### 安徒恩的心脏 3（raid_an_heart_3）

- 地图招牌：心脏舒张，周期性向墙壁牵引（无来源（原创设计））
- 规则：`{"use":"roomRule","kind":"gravity","pull":0.8,"period":16,"hold":1.5,"target":"walls"}`；配合：贴墙时被熔渣与幼虫夹击；趁舒张抓空档
- 无来源（原创设计）：原创：gravity walls 心脏舒张向墙牵引

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| anMob_flesh |  | 无来源（原创设计） | 增生体头顶常亮治疗光环，范围内的同伴持续回血，杀它光环消失 | aoe+shot+aura |
| anMob_slag |  | 无来源（原创设计） | 熔渣巨像被击杀后留下残骸堆，4秒后以半血复活，补刀残骸可碎 | swipe+aoe+rebuild |
| anMob_larva |  | 有来源：官方熔岩虫成虫潜地不可攻击、冲出击飞；幼虫变异后进化 <https://dnf.qq.com/act/a20150107chapter/page4.shtml> | 孵化幼虫钻地潜行，土包追到脚下0.7秒后冲出击飞，随后自爆 | burrow+explode |

### 安徒恩的心脏 4（raid_an_heart_4）

- 地图招牌：免疫排异：肉质增生体和寄生虫互相攻击（无来源（原创设计））
- 规则：`{"use":"roomRule","kind":"faction","a":["anMob_flesh"],"b":["anMob_larva","anMob_crawler"],"infight":true}`；配合：玩家可以引寄生虫去撞增生体坐收渔利
- 无来源（原创设计）：原创：faction 肉质增生体与寄生虫互相攻击

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| anMob_flesh |  | 无来源（原创设计） | 增生体头顶常亮治疗光环，范围内的同伴持续回血，杀它光环消失 | aoe+shot+aura |
| anMob_larva |  | 有来源：官方熔岩虫成虫潜地不可攻击、冲出击飞；幼虫变异后进化 <https://dnf.qq.com/act/a20150107chapter/page4.shtml> | 孵化幼虫钻地潜行，土包追到脚下0.7秒后冲出击飞，随后自爆 | burrow+explode |
| anMob_crawler |  | 无来源（原创设计） | 爬行者前肢蓄力后跃扑落点红圈，扑完趴地硬直 | swipe+leap |

### 安徒恩的心脏 5（raid_an_heart_5）

- 地图招牌：最后的血流漩涡，推着人和怪转圈（无来源（原创设计））
- 规则：`{"use":"roomRule","kind":"flow","dir":"swirl","force":60,"period":8,"gust":2.5,"windup":1,"bend":true}`；配合：五种怪混编被一起卷动，投射物也被偏转
- 无来源（原创设计）：原创：flow swirl 血流漩涡

| kind | 中文名 | 官方行为 | 我们的招牌行为 | 模板或新原语 |
|---|---|---|---|---|
| anMob_flesh |  | 无来源（原创设计） | 增生体头顶常亮治疗光环，范围内的同伴持续回血，杀它光环消失 | aoe+shot+aura |
| anMob_fogling |  | 无来源（原创设计） | 黑雾幼体放出扇形三连弹后向后飘退，再标记脚下延迟爆 | retreatShot+mark |
| anMob_slag |  | 无来源（原创设计） | 熔渣巨像被击杀后留下残骸堆，4秒后以半血复活，补刀残骸可碎 | swipe+aoe+rebuild |
| anMob_larva |  | 有来源：官方熔岩虫成虫潜地不可攻击、冲出击飞；幼虫变异后进化 <https://dnf.qq.com/act/a20150107chapter/page4.shtml> | 孵化幼虫钻地潜行，土包追到脚下0.7秒后冲出击飞，随后自爆 | burrow+explode |
| anMob_crawler |  | 无来源（原创设计） | 爬行者前肢蓄力后跃扑落点红圈，扑完趴地硬直 | swipe+leap |

## 新原语规格（共 14 个）

### retreatShot
- 参数（默认值）：`{"shot":"shot spec","back":170,"backSpeed":320,"backDelay":0.25}`
- 行为：先放一发 shot，随即向远离目标方向后撤 back 像素；被墙角堵住就原地硬直 0.6s。
- 前摇：shot 前摇 0.5~0.7s
- 对策：追上去或把它逼进墙角
- 使用者：goblinThrower、puppeteerRock、kargo、gblPriest、boneThrower、darkElfGuard、toySoldier、madBanditF、rokusha、kartelGunner、spearPirate、fireGoblin、labRobot、voidCaster、ozma_archer、anMob_fogling

### sidestep
- 参数（默认值）：`{"r":90,"dist":90,"cd":6,"to":"side|behind","counter":null}`
- 行为：被锁定后第一次有玩家攻击进入 r 内：留残影闪到侧面/背后，可接 counter 反击；闪后 0.5s 破绽。
- 前摇：闪前 0.2s 残影
- 对策：假动作引它闪；闪完立刻追击
- 使用者：catDemon、searchPriest、bullEmuli、dogmanHado、fickleCat、berner、labHound、riftStalker、phantomBlade、ozma_gate_ruin

### tether
- 参数（默认值）：`{"kind":"傀儡 kind","n":2,"max":3,"collapse":true,"share":0}`
- 行为：主控召唤 n 只傀儡并连可见线；主控死亡傀儡立刻崩塌（不触发 onDeath）；share>0 时主控受伤由傀儡分担。
- 前摇：召唤圈 0.9s
- 对策：先杀主控
- 使用者：golemMaster、gblRevBishop、catapultCommander、bantuHokey、maidCaller、shiningSaji、apophis、chaosPriest、soulBinder、ozma_gate_despair

### rebuild
- 参数（默认值）：`{"delay":4,"hp":0.5,"hits":3,"max":1}`
- 行为：死亡留残骸堆，delay 秒后以 hp 比例复活；残骸被打 hits 下碎掉不再复活。
- 前摇：残骸抖动并显示倒数
- 对策：补刀残骸 / 击飞
- 使用者：golem、brokenGoliath、stormGolem、jungleZombie、plagueSkel、riftEcho、siRaidMob_sirocoShard、ozma_golem、anMob_slag

### splitDeath
- 参数（默认值）：`{"kind":"小体 kind","n":2,"hp":0.3,"spread":50,"delay":0.4}`
- 行为：死亡裂成 n 个缩小体（继承 elem，小体自身 splitDeath:null 防无限分裂）。
- 前摇：死亡鼓胀 0.4s
- 对策：范围技能 / 站位
- 使用者：diregieShard、foamSpider、frostGiantLik、adultBug、lavaGolem、pastLarva、burstShade、ozma_wisp

### frontShield
- 参数（默认值）：`{"arc":"front","block":1,"breakBy":["back","grab","down","heavy"],"stun":1.2,"heavy":0.02}`
- 行为：正面完全格挡；背后、抓取、击倒、重击破盾并硬直 stun 秒。
- 前摇：盾亮起常驻提示
- 对策：绕背 / 抓取
- 使用者：tauGuard、hughes、knight、rockSkeleton、tulusElite、frostGolem、kartelVanguard、ktShield、fallenPaladin、labWalker、jailer、ozma_knight

### bond
- 参数（默认值）：`{"with":"any","r":220,"react":"rage|heal|shield|revive|flee|enrage-self","dur":6,"amt":0.3,"say":""}`
- 行为：同伴在 r 内死亡时触发反应（复仇、护卫、悲鸣）。
- 前摇：头顶感叹号 0.5s
- 对策：按顺序击杀或同时清掉
- 使用者：toyBerserk、bullBastur、banditGang、tauCalf、larva、fabroMember、kain、blueMermaid、ozmaCultist、luxi、ozma_cultist

### aura
- 参数（默认值）：`{"kind":"haste|armor|heal|rage|slow|silence","r":180,"amt":0.25,"target":"allies|players","visible":true}`
- 行为：持续光环，携带者死亡即消失。
- 前摇：光环圈常亮
- 对策：优先击杀携带者
- 使用者：plague、minius、gblPriest、gblBishop、hempley、maidHeal、tauCommander、fireChief、plagueHeart、chaosEye、pastBantu、gazer、lawOrb、ozma_eye、ozma_gate_terror、anMob_flesh

### steal
- 参数（默认值）：`{"reach":60,"take":"gold|hpPot","fleeSpeed":420,"flee":5,"windup":0.45}`
- 行为：近身偷取后逃跑 flee 秒，击杀掉落回归，逃出场景算损失。
- 前摇：伸手 0.45s
- 对策：打断 / 追击
- 使用者：goblinCoward、frostGoblin、madBandit、desertBandit

### chain
- 参数（默认值）：`{"with":"same|any","r":200,"tick":0.5,"dmg":0.3,"status":null}`
- 行为：同种怪在 r 内互相拉电弧/锁链，相连时每 tick 对线上目标造成伤害；杀一端断链。
- 前摇：连线闪 0.8s 后才开始伤害
- 对策：绕开线 / 先杀一端
- 使用者：lucasClone、spizVictim、iceSprite、thunderGolem、bmRobot、fireSpirit、plagueSpider、siRaidMob_grimFollower

### burrow
- 参数（默认值）：`{"dur":1.4,"windup":0.7,"r":60,"speed":260}`
- 行为：钻地不可选中，地面出土包轨迹，到目标脚下停 windup 秒后冲出（圆形命中，击飞）。
- 前摇：土包 + 红圈 0.7s
- 对策：横移出圈；冲出后 0.8s 破绽
- 使用者：corpseThief、snowApe、giantRat、graveDigger、sandSpider、ozma_hound、anMob_larva

### raise
- 参数（默认值）：`{"r":260,"n":1,"window":6,"hp":0.4,"cast":1}`
- 行为：对 r 内 n 具尸体（死后保留 window 秒）读条后以 hp 比例复活。
- 前摇：尸体发光 + 举杖 1.0s
- 对策：打断 / 先杀术士
- 使用者：gblRevShaman、fabroCaptain、plagueGhost、siRaidMob_grimElder、ozma_priest

### roomRule
- 参数（默认值）：`{"kind":"dark|hazard|flow|ambush|faction|cover|chain|timer|curse|order|gravity|shell|shadow（及少量自拟 kind，见各图）"}`
- 行为：房间规则目录，参数见 docs/MONSTER_TRAITS.md 末尾。
- 前摇：视 kind 而定，均有 ≥0.8s 预警
- 对策：视 kind 而定
- 使用者：（各地下城 rule 字段）

### disguise
- 参数（默认值）：`{"as":"chest|cage|musicBox|statue|corpse|barrel","r":80,"tell":0.5,"reveal":"near|hit","then":"spec"}`
- 行为：伪装成物件静止，靠近或被打时揭开并先手一击。
- 前摇：揭开前抖动 tell 秒
- 对策：先远程点它 / 听声
- 使用者：zombie、dragonStatue、expeller、knight、plagueHeadless、pastTiger、riftCaster

### roomRule 目录

- dark{radius=170, lamps=3, lampHp=2, relight=false}：玩家周围一圈亮，外面看不清；灯笼被打灭后缩小。
- hazard{zone, every=6, n=3, r=60, windup=1.0, linger=4, dmg=0.5, track=false}：周期性地面区域。
- flow{dir, force=60, period=8, gust=2.5, windup=1.0}：风 / 传送带 / 水流推人和怪。
- ambush{from, n=3, trigger, tell=0.8}：隐藏刷怪。
- faction{a, b, infight=true}：两拨怪互相打。
- cover{count=3, hp=3, blocks, rebuild=false}：掩体挡远程。
- chain{linkDist=220, tick=0.5}：全图怪物连灵线，杀一只断链。
- timer{waves=3, interval=14, escalate, clearGate=false}：定时增援。
- curse{stack=1, every=5, max=5, cleanse}：区域内叠诅咒。
- order{n=3, marks, penalty}：按序号击杀否则惩罚。
- gravity{pull=0.5, period=10, hold=2.0, target}：周期性牵引。
- shell{layers=2, vulnerableEvery=8, window=2.5}：全体周期性披盾，窗口期可伤。
- shadow{count=2, tell=1.0, kill}：玩家影子分出攻击。
- 少数自拟 kind（如 ward、sealGate）参数写在各图 rule 里。
- 合并时对 22 张图的 rule 数值做了微调以避免撞车，属设计值，可再调。

## 工程师须知

- 设计员自拟的少量非标准字段（weakenOnAllyDeath、snuffLamp、hpBelow、fakeSa、部分 mode 标签）需按引擎写法适配或忽略；部分 mode 标签只为让技能集合可区分。
- 占位 kind 已替换为现有 kind：golem、babyOcto、msPlant。
- 对象类（蛋 / 柱子 / 图腾等）未设计，规则里只引用。
