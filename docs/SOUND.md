# 声音：听得出是哪张图、哪只怪

以前的问题（2026-12-17 量的）：134 张地下城只用 4 首场内曲，闭上眼睛分不清自己在哪；486 种怪发现你、挨打、倒下都没有自己的声音，除了领主，也没有一只小怪开口说过话。

全部声音都是浏览器里现场合成的，没有音频文件，不增加下载量。

## 1. 现在是什么样

| 部分 | 做法 | 代码 |
|---|---|---|
| 场内曲 | 每张单人图一首（团本按路线共用），共 89 首；同一地区用同一套乐器，听得出是一家，又分得清哪一张 | `src/content/music_maps.js` |
| 跟着战况走 | 没打起来只有旋律和铺底；怪一露面，鼓和失真吉他才进来；领主剩三成血，快 7%、镲片加密；清完房间又静下来 | `src/engine/music.js`（`music.heat`） |
| 领主曲 | 地区领主曲打底，中间插 8 小节**这张图自己的旋律**；安徒恩、能源中心、奥兹玛各有一首新的 | `src/content/music_bosses.js`（`mapBoss`） |
| 怪的叫声 | 29 种嗓子 × 发现你 / 出招 / 挨打 / 倒下四种状态；同一种嗓子里，体型越大声音越低 | `src/engine/voice.js`（`VOX_FAM`）、`src/game/mon_voice.js`（`VOX_OF`） |
| 头顶台词 | 610 句，156 种怪有自己的话，其余按嗓子共用 | `src/content/monsters/lines.js` |
| 环境声 | 34 种，按地图主题配：雪山风声冰裂、列车铁轨汽笛、发电站蒸汽……隔几秒响一下，不放持续的底噪 | `src/engine/voice.js`（`AMB_SND` / `AMB_OF`） |

设置 → 声音里多了"怪物叫声和环境声"滑块，设置 → 画面里可以关掉"怪物台词"。

## 2. 规矩

- **要躲的先响**：出招的叫声最大、不受数量限制；挨打的有间隔；同一瞬间倒一片只响三声。叫声峰值压在打击声的四成以下，不会盖过砍中的声音。
- **台词只管气氛**：不写和躲招、破解有关的话，免得和预警混在一起。一句最多 18 个字，同时最多两句，隔 2.2 秒以上，最近说过的 6 句先不重复。序章里不说话（那里只有赛丽亚和教学提示）。
- **台词和旋律都是自己写的**，不搬官方原句、原曲。第一稿有几十句其实是官方韩服台词的直译，审查对着存档站逐页比出来后整段重写了。以后写台词**先合上资料再动笔**：一个地区定一种脾气（哥布林偷懒、牛头爱面子、天空之城的守军等了五百年），从脾气里想句子。
- **不剧透**：伪装成尸体的、隐身的怪不出声；分身和真身的嗓子完全一样，有分身在场时真身不开口。
- **气泡不挡预警**：头顶弹感叹号时，气泡往上让一行。
- **不碰战斗代码**：`monVoice.tick` 每帧看一眼怪的状态，变了才出声。组队时各人听各人的，不多发网络消息。

## 3. 怎么加

- **新地图的曲子**：在 `music_maps.js` 加一行 `mapSong('图 id', 调式, 速度, 主音, 主歌和弦, 副歌和弦, 四小节旋律, 地区乐器, 覆盖)`，自动编成 16 小节。然后 `ONLY=图id VOL=1 node test/music_maps.mjs` 量出校准音量，写进 `MAP_VOL`。
- **新怪的嗓子**：`VOX_OF` 按 kind 名匹配，没匹配到的当"男人"。加完看一眼 `node test/voice.mjs` 打印的分类。坑：`/rat/` 会匹配 "pirate"。
- **新怪的台词**：`MON_LINES['kind'] = { a: [发现你], s: [出招], h: [残血], d: [倒下] }`；写 0 表示这种怪不说话。
- **新主题的环境声**：`AMB_OF[主题] = [...]`。

## 4. 怎么验

| 命令 | 查什么 |
|---|---|
| `node test/music_maps.mjs` | 每张图都有曲子；旋律两两不像（音程 + 时值一起比）；逐首离线渲染，响度差在 3 dB 内、不削波；没打起来时确实更轻。`WAV=目录` 导出试听文件 |
| `node test/voice.mjs` | 每种怪都有嗓子；每种嗓子四种状态都有声、不爆音；伪装的怪 / 分身 / 掉级不乱叫，一直挨打时出招声不丢；实战里真的会叫会说、死一片不炸。`PNG=目录` 出频谱图 |
| `node test/music_bosses.mjs` | 领主曲选得对、实放不静音不削波 |

CPU 降速 4 倍时的开销：配乐每秒 2~6 毫秒，叫声加台词每秒 2~6 毫秒，帧率没有变化。

**没法自动验的**：好不好听。这些声音是看频谱图和数字调出来的，没有人耳听过；觉得哪首难听、哪种怪叫得怪，直接改那一行。

## 5. 来源

- 官方几乎每张图一首场内曲加一首领主曲：[DNF OST 整理](https://hiy9.net/dnf-ost/)、[国服各图背景音乐文件表](https://vip.gmdnf.com/2024/dnf_jsfxjc/dnf_jxzy/music%C2%B7%E8%83%8C%E6%99%AF%E9%9F%B3%E4%B9%90/)、[VGMdb 曲目](https://vgmdb.net/album/71223)。只参考"每张图一首"的做法和氛围描述，旋律全部重写。
- 官方小怪会冒气泡说话（韩服台词存档）：[格兰之森](https://aradarchive.blogspot.com/p/blog-page_138.html)、[总目录](https://aradarchive.blogspot.com/p/blog-page_3.html)。只参考"什么时候说、说多长"。
- 按战况加减层：[Splice](https://splice.com/blog/interactive-music-system-video-games/)、[Game Developer](https://www.gamedeveloper.com/audio/horizontal-resequencing-and-dynamic-transitions-for-game-music-composers)。
- 怪物声音（一听就知道是谁、要躲的声音优先）：[怪物音效指南](https://sounds.moneywithjj.net/guides/monster-sound-effects-for-games/)、[Darktide 开发日志](https://darktide.gameslantern.com/news/darktide-101-the-sound-of-darktide-dev-blog)。
