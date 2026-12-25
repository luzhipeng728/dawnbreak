/* =====================================================================
   10b. 战斗结算：命中判定、伤害公式、受击反应（硬直 / 浮空 / 倒地 / 追击）、破招 / 背击、霸体与抓取、决斗场保护
   ---------------------------------------------------------------------
   伤害 = 攻击力(物理 atk / 魔法 matk / 独立 indep) × 技能倍率 × 防御减免(def / mdef) × 属性修正 × 浮动(±5%)
          × 暴击(critDmg) × 破招(1.25) × 决斗场修正 × 受伤倍率
     属性修正 = 1 + (攻击方属性强化 elem[e] − 受击方属性抗性 res[e]) / 220（与原作一致）
   命中：Miss 率 = 受击方回避 evade − 攻击方命中 hitRate（0..0.6）；抓取 / 觉醒等 sure 攻击必中
   硬直：stun × 僵直度修正（攻击方 stagger − 受击方 hardness，每 250 点 ±100%，限制在 0.5..1.6 倍）× 破招 1.5 倍
   浮空：见下面的 JUGGLE 参数表（docs/COMBAT_JUGGLE.md）：浮空力 ÷ 重量^0.5，空中普通受击“接住”下落，落地速度大就弹地一次；
         刷图按浮空点数的一级 / 二级保护（engine/juggle_core.js 的 JUGGLE_PROT，保护线之前不递减，没有浮空时限）；
         决斗同一轮连击里追加浮空逐次递减、越连越沉，另有决斗场浮空保护（src/game/duel.js）
   倒地：只有 downHit 攻击能打到倒地目标（追击）；刷图直接调 applyHit 的非追击攻击打倒地目标只扣血（pveDownBlock）；
         刷图追击按“招”算额度（第 5 招强制起身 + 无敌）/ 决斗场倒地累计伤害 → 强制起身 + 无敌；刷图扣地（spike）打站着的目标直接砸倒
   ===================================================================== */
/* 浮空参数表（刷图 + 决斗共用；技能里的写法：launch 挑空力 / airV 空中命中后的竖直速度 / airLift 空中托力 / spike 向下砸 + bounce 弹地倍率 / down 击倒 + downLift / otgLift 倒地追击托力）
   重力和各招的速度按官方录像逐帧量的（docs/OFFICIAL_FRAMES.md §3）：重力 1490；上挑离地 720~780，最高约 2 个身高、约 1.1 秒落地；
   空中每挨一下，竖直速度直接设成这一招自己的值，和原来下落多快无关——普攻写 airV（官方实测，像素 / 秒），其余技能写 airLift
   launch / airLift / downLift / otgLift 是旧重力（1150）下调好的数，用的时候 × vK，高度不变、起落更干脆 */
const JUGGLE = {
  grav: 1490, vK: 1.14,
  weightExp: 0.5, bossRes: 0.7,   // 浮空力 ÷ 重量^0.5；领主再 ×0.7
  airLift: 160,              // 刷图空中普通受击：接住下落，托力 160 × k（k 由 engine/juggle_core.js 的 JUGGLE_PROT 保护等级决定，自由段 1）
  riseKeep: 0.96,            // 上升中被普通攻击打到：保留 96% 上升速度（不会把挑空打断）
  ceil: 300,                 // 高度上限（我们自己加的，官方会飞出屏幕）：空中再挑最多挑到约 300 像素；空中受击的托力在 220 像素以上逐渐减到 20%（只托住、不再往上顶）
  // 刷图没有浮空时限（官方也没有）：以前“同一轮浮空超过 5 秒 → 重力 ×2、挑空 ×0.3、不再接住”的断崖已取消，连招长度只由浮空保护决定
  duelSumLateT: 5, duelSumLate: 0.3,   // 只剩决斗里召唤物 / 场地打决斗玩家（不按玩家对玩家结算）沿用的旧时限：浮空超过 5 秒后挑空 ×0.3、不再接住
  slamBounce: 0.4,                // 刷图扣地打站着的目标：砸倒后强制弹地的倍率（技能写了 bounce 就用技能的）
  bounceImp: 370, bounceK: 0.25,  // 落地速度 > 370 且这轮没弹过 → 弹地一次（官方约 0.12 个身高）；bounce: k 强制弹（速度 × k，至少 300）
  bounceMin: 300,
  otgLift: 110,                   // 倒地追击把目标轻轻托起（刷图：越打托得越低，额度按“招”算，见 JUGGLE_PROT 的 otgMax / otgSegMax / otgLiftStep）
};
/* 决斗（玩家对玩家）的浮空 / 扫地：docs/COMBAT_JUGGLE.md「决斗」
   浮空保护（20%）之前：重力固定、再挑不递减；普攻按招写死命中后的竖直速度（airV，官方实测）；其余技能每挨一下把人“稳”在够得着的高度（低了托高、高了压回来）；
   保护之后：每 5% 重一级，托得低、挑得低、落得快，到二段（30%）挑不起来，自己掉到地上；没有空中砸地、没有空中无敌；
   倒地：扫地把人弹离地面一小节，扣的倒地条越多弹得越低，满 15% 强制起身（duel.js） */
const DUEL_JUG = {
  hold: 46, holdAir: 0.7, holdMax: 112,   // 稳住的高度（脚底离地）；攻击者自己在空中时跟着抬高（× 攻击者高度，封顶 holdMax）
  lift: 185, liftFast: 95, liftK: 1.9, liftMin: 40, liftMax: 265,   // 受击后的竖直速度 = lift + (hold − 高度) × liftK；打得越密 lift 越小（间隔 gapFast → gapSlow 秒对应 liftFast → lift），一串小段不会把人顶上天
  gapFast: 0.1, gapSlow: 0.36,
  hurtLow: 24, hurtLowX: 40,   // 浮空时受击判定往下多算这么多（普攻多一点：连按 X 时下段踢、刚挑到最高点的那一下也接得住）
  launchMin: 170,              // 空中再挑：最高点到 JUGGLE.ceil 为止，至少给 launchMin
  bounceImp: 200, bounceV: 195,   // 第一次落地弹起一下（官方约 0.12 个身高、9~15 帧）：这一下还算在空中，能接上；进了二段就不弹
  grav: 0.5, liftLv: 0.82, launchLv: 0.8,   // 保护每一级：重力 +50%、托力 ×0.82、挑空力 ×0.8
  airT: 5, airRamp: 0.6,       // 同一轮浮空超过 5 秒：重力每秒再 +60%（伤害很低的连段也会掉下来）
  drift: 0.6, driftLaunch: 0.35, near: 55, far: 100, bigKnock: 200, front: 42, frontK: 5,   // 近身攻击的空中击退：离攻击者 near 以内照常，到 far 减到 0（不会越打越远）；击退 ≥ bigKnock 的重击照常打飞；贴得比 front 还近就往前推开一点（不会被冲到身后）
  otg: 235, otgDmgK: 0.65, otgHitK: 0.9, otgMin: 70, otgDrift: 0.25,   // 扫地弹起：× (1 − otgDmgK × 倒地条进度) × otgHitK^第几下
  relaunchDown: 0.78,          // 倒地再挑起（二次浮空）× 0.78：只挑到腰间，接普攻 / 抓取（官方：倒地的人只能轻微浮空）
};
const COMBAT = {
  protReset: 1.0,            // 刷图：可行动这么久后本轮连击统计清零（决斗用 PVP.protReset）
  counterMul: 1.25, counterStun: 1.5,
  backCrit: 0.1,             // 背击暴击率加成
};
// 决斗场（玩家对玩家）规则
const PVP = {
  dmg: 0.45,                 // 全局伤害修正（2026-12 连招能接满以后 0.35 → 0.45：一局仍在一分钟上下）（技能可用 pvp 字段单独修正）
  stun: 0.85,                // 硬直修正
  stunBase: 0.5, stunProj: 0.47, stunK: 0.45,   // 站立受击的硬直下限（近身 / 远程）= base + (招式硬直 − 0.3) × K，再乘上面的修正和连击衰减：普攻 / 小技能打中后接得上起手慢的技能，重的一下仍比轻的久；持续伤那种 0.18 秒以下的碎硬直不动
  airProt: 0.2, airStep: 0.05,     // 浮空保护：本轮浮空累计伤害 ≥20% 最大 HP 开始加速下落，之后每 +5% 加重一级
  downProt: 0.2,             // 倒地保护：倒地后累计伤害 ≥20% → 强制起身
  standProt: 0.25,           // 平推保护：站立挨打累计伤害 ≥25% → 强制击倒（官方 90 版红条 25%，duel.js 的 PVP_PROT.stand 覆盖）
  secProt: 0.15,             // 二次保护：落地后被重新挑成正常浮空，这一段再累计 15% → 强制落地站起 + 无敌（duel.js）
  protReset: 3,              // 保护清零：第一次落地 3 秒后、并且已经脱离浮空 / 倒地；没落过地的按能行动 3 秒（官方，duel.js）
  getupInvul: 0.7, techInvul: 0.6,
  grabProt: 1.5, throwProt: 0.5,   // 挣脱 / 打断抓取之后这段时间不能再被抓；被扔出去的只有 0.5 秒（官方“虎袭接星落打”：抛起来还能再抓，次数由浮空 / 倒地保护限制）
  downTime: 0.57,            // 决斗被砸倒后先躺这么久（官方实测 0.57 秒，起身再蹲 0.2 秒）：够对手扫一下，也够自己按跳跃受身蹲伏。连着被扫时 duel.js 会把起身再往后推
  hitCap: 0,                 // 决斗单下伤害上限（占最大 HP 的比例）。0 = 不封顶；duel.js 设成 0.09，避免一发大技能跨过两段保护
  stunDecay: 0.08, stunMin: 0.6,   // 连击硬直衰减：连续不能行动每多 1 秒，硬直 −8%，最低 60%（官方 2009-04-08：“受击时间越长，硬直恢复加得越多”——按时间，不按命中数，多段的招不吃亏）
};
// 普攻改成官方节奏后每一下的间隔变了，刷图时单下伤害按比例调，每秒伤害和原来持平（按 PVE_ASPD 的 130% 攻速算；test/feel_rules.mjs 按武器对着改前的数量）；决斗不调，由 PVP_JOB 调
const BASIC_PVE = { sword: 1.13, mage: 1.24, fighter: 1.24, 'w:gauntlet': 1.13, priest: 1.18, 'priest:monk': 1.02, 'priest:exorcist': 0.98, 'gun:paramedic': 1.13, 'w:revolver': 1.09, 'w:autopistol': 0.85, 'w:rifle': 1.1, 'w:handcannon': 1.4, 'w:bowgun': 0.84 };   // 'w:武器' = 节奏跟武器走的（枪、臂铠）
const SKILL_PVE = 1.1;   // 技能起手按官方变慢以后，同样时间里少放一两招，刷图慢一成上下；刷图的技能伤害补回来（决斗不补）。改了要用整局模拟对着改前比通关用时
const basicPve = a => BASIC_PVE[a.cls + ':' + (jobOf(a) || '')] ?? BASIC_PVE['w:' + (wtypeOf(a) || (a.cls !== 'gun' ? '' : jobOf(a) === 'launcher' ? 'handcannon' : 'revolver'))] ?? BASIC_PVE[a.cls] ?? 1;
const isPvp = (a, t) => !!(game.pvp && a && t && a.fighter && t.fighter && a.team !== t.team);
// 决斗：技能直接改对方状态 / 位置（磁场吸附、钉住、拖行）之前先问一下：无敌 / 起身 / 受身落地中的不能动；对方客户端的影子也不动（以主机为准）
const duelNoTouch = (o, t) => !!(game.pvp && t.fighter && (t.invul > 0 || t.st === 'getup' || t.recoverLand || t.ghost || (o && o.ghost)));
// 地下城里玩家的技能释放期间自带霸体（后来的官方版本也是大部分技能有霸体；用户反馈技能总被打断）。
// 普攻 / 跳跃攻击 / 冲刺攻击不带；决斗场保持技能原本的霸体设定；技能定义里写 noSA: true 可以单独关掉。
const skillSA = e => !game.pvp && e.team === 'p' && e.st === 'act' && !!e.act && !!e.act.skill && !e.act.noSA && !(SKILLS[e.act.skill] && SKILLS[e.act.skill].noSA);
const hasSA = e => e.superArmor > 0 || !!(e.st === 'act' && e.act && (e.act.superArmor === true || skillSA(e)));
const isCounter = t => t.st === 'act' && !!t.act && !t.act.noCounter && t.actT < t.act.counterEnd;
const rival = (a, b) => !!a.mtSide && !!b.mtSide && a.mtSide !== b.mtSide && !a.puppet && !b.puppet;   // 两伙互殴的怪（game/room_rules.js faction）；组队时只在主机上互打，队员那边的傀儡不结算
const foe = (e, t) => t !== e && (t.team !== e.team || rival(e, t)) && t.team !== 'n' && !t.dead && !t.remove;
const hittable = (e, t) => foe(e, t) && t.invul <= 0;
function resetCmb(e) { const c = e.cmb; c.air = 0; c.airDmg = 0; c.down = 0; c.downDmg = 0; c.standDmg = 0; c.hits = 0; c.dmg = 0; c.bounce = 0; c.launch = 0; c.airT = 0; e.juggle = 0; e.downHits = 0; e.recoverLand = false; e._plShown = 0; e.js = null; e._popLeft = null; }
// ---- 刷图浮空保护（engine/juggle_core.js）：决斗里的玩家之外都按这套算（怪物、地下城里的玩家、决斗召唤物不算决斗玩家）----
const pveJug = e => !(e.fighter && game.pvp);
const JUG_PROF = {};
// 参数档位：领主 boss / 精英 elite / 普通 normal；怪物定义里写 juggle: {...} 单独覆盖（缓存在实体上）
function jugProf(e) {
  const kind = e.boss ? 'boss' : e.elite ? 'elite' : 'normal', o = e.def_ && e.def_.juggle;
  if (o) { if (!e._jugP || e._jugP.kind !== kind) e._jugP = { kind, P: JUGGLE_CORE.profile(kind, o) }; return e._jugP.P; }
  return JUG_PROF[kind] || (JUG_PROF[kind] = JUGGLE_CORE.profile(kind));
}
const jugS = e => e.js || (e.js = JUGGLE_CORE.session());
// 这一下属于哪“一招”（倒地追击额度按招算，同一招的多段不重复扣）：投射物 / 召唤物出手按它自己（或它当前的动作），否则按攻击者当前的动作；
// 都没有（直接调用、攻击者没在出招）→ null，每下各算一招
let jugSeq = 0;
function jugInst(a, opt) {
  const o = opt && opt.src && opt.src !== a ? opt.src : a, k = (o && o.act) || (o !== a ? o : null);
  return k && typeof k === 'object' ? k._jid || (k._jid = ++jugSeq) : null;
}
// 决斗场浮空保护等级（0 = 未触发）
function airProtLv(e) {
  if (!e.fighter || !game.pvp) return 0;
  const r = e.cmb.airDmg / e.hpMax; return r < PVP.airProt ? 0 : 1 + Math.floor((r - PVP.airProt) / PVP.airStep + 1e-9);   // 1e-9：刚好 25% / 30% 时浮点误差会少算一级
}
function airGravity(e) {
  if (pveJug(e)) {   // 刷图：自由段重力固定，一级保护起变沉，二级 ×3（JUGGLE_PROT）；没有浮空时限
    return JUGGLE.grav / GRAV * JUGGLE_CORE.grav(e.js, jugProf(e), e.weight) * (e.gravMul || 1);
  }
  const J = DUEL_JUG, pl = airProtLv(e), T = e.cmb.airT || 0;   // 决斗：保护之前重力固定，之后每级加重
  let g = JUGGLE.grav / GRAV * (1 + J.grav * pl);
  if (T > J.airT) g *= 1 + (T - J.airT) * J.airRamp;
  return g * (e.gravMul || 1);
}
function downTimeOf(e) { if (e.fighter) return game.pvp ? PVP.downTime : 0.55; return e.boss ? 0.5 : (e.def_ && e.def_.downTime) || 0.75; }
function getupInvulOf(e, tech) { if (e.fighter) return game.pvp ? (tech ? PVP.techInvul : PVP.getupInvul) : (tech ? 1.2 : 1.1); return 0.55; }
// 攻击 / 防御 / 暴击读取（带回退值：没有魔攻就用物攻；BUFF 的攻击加成对魔攻 / 独立同样生效）
function atkOf(e, type) {
  if (type === 'mag') return e.matk !== undefined ? e.matk * (1 + buffVal(e, 'atk')) : e.atk;
  if (type === 'indep') return e.indep !== undefined ? e.indep * (1 + buffVal(e, 'atk')) : e.atk;
  return e.atk;
}
const defOf = (e, type) => type === 'mag' ? (e.mdef ?? e.def) : e.def;
const critOf = (e, type) => type === 'mag' && e.mcrit !== undefined ? e.mcrit + buffVal(e, 'crit') : (e.crit || 0);
function elemMul(a, t, elem) {
  if (!elem) return 1;
  if (Array.isArray(elem)) { let m = 0; for (const el of elem) m = Math.max(m, elemMul(a, t, el)); return m || 1; }
  return clamp(1 + (((a.elem && a.elem[elem]) || 0) - ((t.res && t.res[elem]) || 0)) / 220, 0.3, 3);
}
const stunMul = (a, t) => clamp(1 + ((a.stagger || 0) + buffVal(a, 'stagger') - (t.hardness || 0) - buffVal(t, 'hardness')) / 250, 0.5, 1.6);
// 武器 / 技能对这一下的修正（docs/PVP_HITSTUN.md）：h.stunX = 给对方的僵直倍率（在决斗的僵直公式之外单独乘，不会被压平），h.hs = 停顿，h.selfHs = 自己那份停顿的倍率。
// 来源：武器类型 WTYPE_HIT（普攻一定算；决斗里近身的武器 / 拳脚技能也算）、BUFF 的 stunUp（直接攻击僵直 +x）、职业钩子 CLASSES[cls].hitFeel(a, h, act, opt) → { stun, self }
const WPN_STOP_CAP = 0.14, SHAKE_MIN = 3.5;
function hitFeel(a, h, opt) {
  if (!a.fighter || h._feel) return h;
  const A = a.act, C = CLASSES[a.cls], near = !opt.proj && (opt.src || a) === a && !!h.box && !h.grab && !!A;
  let st = h.stunX || 1, hs = h.hs ?? 0.06, self = 1;
  if (near && (A.basic || (game.pvp && (a.cls !== 'mage' || jobOf(a) === 'battlemage') && (h.type || A.type || a.dmgType) !== 'mag' && !h.noWpn))) {
    const F = WTYPE_HIT[wtypeOf(a)]; if (F) { st *= F.stun; hs = F.stop > 1 ? Math.max(hs, Math.min(WPN_STOP_CAP, hs * F.stop)) : hs * F.stop; }
  }
  if (near) st *= 1 + buffVal(a, 'stunUp');
  // 飞行道具看发出它的那一招，不看人物现在在做什么
  const M = C && C.hitFeel && C.hitFeel(a, h, opt.srcProj ? opt.srcProj.srcAct : A, opt); if (M) { st *= M.stun || 1; self = M.self || 1; }
  // 刷图：普攻打中后的硬直至少撑到下一刀打到（官方低攻速也能 XXX 连到底）。在出手这边算好跟着命中走，组队时主机和队员算的一样
  let chainFloor = 0;
  if (!game.pvp && near && A.basic && A.chain) {   // 下一刀什么时候打到：判定 / 事件里开火的时刻（swingAt）；手炮下一发一出手就打到；里鬼连按技能键接的是 follow 那一刀（巨剑末刀点一下也要蓄两帧）
    const nx = a.acts && a.acts[typeof A.next === 'function' ? A.next(a) : A.next], rk = A.rk && A.follow ? A.follow(a) : null;
    const lead = Math.max(nx ? nx.hits && nx.hits[0] ? nx.hits[0].t0 : nx.swingAt ?? (/^shot/.test(nx.name) ? 0.04 : -1) : -1, rk ? rk.hits[0].t0 + (rk.charge ? 0.06 : 0) : -1);
    if (lead >= 0) chainFloor = Math.max(0, A.chain[0] - a.actT) / (A.spd || 1) + lead / (A.spd || 1) + Math.max(0, self - 1) * hs + 0.03;
  }
  return { ...h, _feel: true, stunX: st, hs, selfHs: self, chainFloor };
}
// 命中停顿 [基础, 额外]。额外：单下的重击多停 0.03 秒，轻重才拉得开——双方加一样长，谁先动不变；0.4 秒内只加一次，多段 / 连着砸的招不会越打越卡
function hitStopOf(t, h, crit, counter, proj) {
  const hs = h.hs ?? 0.06, one = h.heavy && !proj && !h.rep && !(h.max > 1) && !(Math.abs(game.t - (t._hvT ?? -9)) < 0.4); if (one) t._hvT = game.t;
  return [hs + (crit ? 0.02 : 0) + (counter ? 0.03 : 0), one ? clamp(0.12 - hs, 0, 0.03) : 0];
}
const ELEM_COL = { fire: '#ff9a50', ice: '#9fe6ff', light: '#fff38a', dark: '#c79aff' };
const ELEM_SND = { fire: 'fire', ice: 'ice', light: 'elec', dark: 'dark' };
function defaultHitSnd(a, h, elem) {
  if (h.snd) return h.snd;
  const wt = typeof wtypeOf === 'function' && a && a.fighter ? wtypeOf(a) : null;
  if (wt === 'club' || wt === 'gauntlet' || wt === 'boxing' || wt === 'knuckle' || wt === 'tonfa') return 'blunt';
  if (wt === 'claw' || wt === 'scythe') return 'slash';
  if (a && (a.cls === 'fighter' || a.cls === 'priest')) return 'blunt';
  if (elem && ELEM_SND[elem]) return ELEM_SND[elem];
  if (a && a.cls === 'gun') return 'stab';
  return 'slash';
}

/* ---- 命中判定：每帧检查所有激活中的攻击框 ---- */
// 技能攻击范围倍率（a.rngMul，默认没有 = 1；战斗法师装矛 +20%）：只对带技能 id 的非觉醒技能生效，普攻和觉醒不受影响
const evoSize = a => { const ev = evoOn(a); return ev ? ev.f.size : 1; };   // 技能进化「大范围 / 重击」
const rngOf = a => a.rngMul && a.act && a.act.skill && !(SKILLS[a.act.skill] || {}).awaken ? a.rngMul : 1;
function atkBox(a, h, out = {}) {
  const m = rngOf(a) * evoSize(a), b = m === 1 ? h.box : [h.box[0] * m, h.box[1] * m, h.box[2] * m, h.box[3], h.box[4]]; out.x0 = a.face > 0 ? a.x + b[0] : a.x - b[1]; out.x1 = a.face > 0 ? a.x + b[1] : a.x - b[0];
  out.y0 = a.y - b[2]; out.y1 = a.y + b[2]; out.z0 = a.z + b[3]; out.z1 = a.z + b[4]; out.basic = !!(a.act && a.act.basic); return out;
}
function overlaps(B, t) {
  const low = t.st === 'air' && t.fighter && game.pvp ? (B.basic ? DUEL_JUG.hurtLowX : DUEL_JUG.hurtLow) : 0;   // 决斗：浮空的身体往下多算一截，刚挑起来 / 最高点也够得着
  return B.x1 >= t.x - t.w && B.x0 <= t.x + t.w && B.y1 >= t.y - t.d && B.y0 <= t.y + t.d && B.z1 >= t.z - low && B.z0 <= t.z + t.hurtH();
}
// 决斗扫地：倒地的人除了追击 / 抓倒地，低段（判定贴地、带 down / launch）也打得到。高段打空，所以要选低招。地下城仍只有 downHit
function pvpOtg(h) {
  if (!h || h.noPvpOtg) return false;   // noPvpOtg：官方写明决斗里打不到倒地的（剑影普攻第 2 刀）
  if (h.downHit || h.grabDown || h.down || h.launch) return true;
  const b = h.box;
  return !!(b && b.length >= 4 && b[3] <= 28);
}
// 能否打到：倒地目标只有追击判定（downHit）或能抓倒地的抓取（grabDown）能打到；决斗里低段也能扫地。被别人抓住的目标也能打（只受伤不反应）
const canHit = (a, t, h) => foe(a, t) && t.invul <= 0 && (t.st !== 'down' || !!h.downHit || !!h.grabDown || !!(game.pvp && t.fighter && pvpOtg(h)));
const BOX = {};
// 决斗：两个人的招在同一帧互相碰到 → 都算打中（原来排在前面的主机一方总是赢）；抓取和打击同时碰到，抓取优先；互相抓，轮流让
function duelClash() {
  const D = game.pvp && game.duel; if (!D || !D.a || !D.b) return null;
  const out = [];
  for (const [a, t] of [[D.a, D.b], [D.b, D.a]]) {
    const act = a.act; if (a.ghost || t.ghost || a.st !== 'act' || !act || !act.hits || a.hitstop > 0) return null;
    const hi = act.hits.findIndex((h, i) => a.actT >= h.t0 && a.actT < h.t1 && !(h.grab && grabFull(a, h)) && !a.hitsDone.has(t.id * 100 + i) && canHit(a, t, h) && overlaps(atkBox(a, h), t));
    if (hi < 0) return null;
    out.push({ a, t, act, h: act.hits[hi], key: t.id * 100 + hi });
  }
  return out;
}
function resolveHits() {
  const C = duelClash(), g0 = C && !!C[0].h.grab, g1 = C && !!C[1].h.grab;
  resolveHitsOf(C && g1 && (!g0 || Math.round(game.t * 60) % 2) ? [C[1].a, ...ents.filter(e => e !== C[1].a)] : ents);
  if (C) for (const c of C) {   // 同一帧被对面打断的那一招：补上
    const a = c.a, t = c.t; if (a.act === c.act || c.h.grab || a.st === 'held' || t.dead || t.invul > 0 || a.hitsDone.has(c.key)) continue;
    a.hitsDone.set(c.key, a.actT); if (c.act.skill) c.act.hitAny ??= false; const act0 = a.act; a.act = c.act;
    try { applyHit(a, t, c.h); } finally { if (a.act === c.act) a.act = act0; }
  }
}
function resolveHitsOf(L) {
  for (const a of L) {
    if (a.st !== 'act' || !a.act || !a.act.hits || a.hitstop > 0) continue;
    const act = a.act;
    for (let hi = 0; hi < act.hits.length; hi++) {
      const h = act.hits[hi];
      if (a.actT < h.t0 || a.actT >= h.t1 || (h.grab && grabFull(a, h))) continue;
      const B = atkBox(a, h, BOX);
      for (const t of ents) {
        if (!canHit(a, t, h) || !overlaps(B, t)) continue;
        const key = t.id * 100 + hi, last = a.hitsDone.get(key);
        if (last !== undefined && (!h.rep || (act.rk || act.name === 'dash2' ? Math.floor((a.actT - h.t0) / h.rep) === Math.floor((last - h.t0) / h.rep) : a.actT - last < h.rep))) continue;   // 里鬼、连突刺：第几下按判定开始的时间算，不从上一下实际命中的那一帧累计误差（不然最后一下会丢）
        const G = act.hitGroup;   // 共享“已命中”表（召唤框架 hitGroup：本体和召唤物同时出招，同一目标只结算一次）；在 max 计数之前判断，被去重的那一下不占次数
        if (G) { const l = G.last.get(t.id); if (l !== undefined && game.t - l < G.win) continue; }
        if (last !== undefined && h.max) { const nk = key + 50, n = a.hitsDone.get(nk) || 1; if (n >= h.max) continue; a.hitsDone.set(nk, n + 1); }
        if (act.skill && a.fighter) act.hitAny ??= false;   // 碰到了；真打中由 applyHit 标成 true（MISS 不算打中，取消规则 hitOk）
        if (G) G.last.set(t.id, game.t);
        a.hitsDone.set(key, a.actT);
        applyHit(a, t, h);
        if (a.act !== act || (h.grab && grabFull(a, h))) break;
      }
      if (a.act !== act) break;
    }
  }
}
// 立即判定（不依赖动作的命中窗口）：冲击波、拔刀等
function instantHit(e, h) {
  const B = atkBox(e, h); let n = 0;
  for (const t of ents) if (canHit(e, t, h) && overlaps(B, t)) { applyHit(e, t, h); n++; if (h.grab && grabFull(e, h)) break; }
  return n;
}

/* ---- 伤害与受击反应 ---- */
// 刷图：倒地的目标只有追击判定（downHit）/ 抓倒地（grabDown）/ 显式 force 才有受击反应。职业 / 怪物文件里有上百处直接调 applyHit（波动、场地、延迟出手……），
// 很多没查倒地，以前会把倒地的怪托起来、重置倒地时间、吃掉追击次数（5 下就强制起身 + 无敌）。这里统一挡掉反应、照常扣血（伤害输出不变）。
// 决斗不走这里：duel.js 包的那层 applyHit 直接打空（倒地只有扫地判定打得到）
const pveDownBlock = (t, h, opt) => t.st === 'down' && !(t.fighter && game.pvp) && !h.downHit && !h.grabDown && !h.force && !(opt && opt.force);
// 技能进化：这一下属于哪次施放（ev）先定下来；结算途中触发的怪物回调（还手、换阶段、死亡）不带这个上下文，只有技能自己的命中回调带
function applyHit(a, t, h, opt) {
  const q = evoCur, ev = h.evoX ? null : evoOn(a); evoCur = null;
  try { return applyHitBody(a, t, h, opt, ev); } finally { evoCur = q; }
}
function applyHitBody(a, t, h, opt = {}, ev) {
  if (!t.cmb) return false;   // 地图机关这类“伤害来源”不是场上的人：反击类技能打不着它（以前直接报错，断掉那一帧）
  h = hitFeel(a, h, opt);
  if (a.ghost || t.ghost) return game.hitGhost ? game.hitGhost(a, t, h, opt) : false;   // 组队刷图：队友的影子（net/coop.js）只做表现，不造成也不承受伤害（伤害由各自的客户端结算）；联机决斗：对方先播命中反馈（net/pvp.js）
  const src = opt.src || a, act = a.act; if (ev) h = evoHit(ev, t, h);   // 技能进化（game/skill_evo.js）
  // 受击前钩子（职业）：CLASSES[cls].beforeHurt(t, a, h, opt) → { block, mul, minHp, noStun, noStatus }（鬼剑士 自动格挡 / 心眼 / 狂气涌动……）
  const Ct = t.fighter && CLASSES[t.cls], bh = Ct && Ct.beforeHurt ? Ct.beforeHurt(t, a, h, opt) : null;
  if (bh && bh.block) return false;
  if (bh && bh.noStatus) t._noStatusT = game.t;
  let type = h.type || opt.type || (act && act.type) || a.dmgType || 'phys';
  // 普攻 / 跑攻 / 跳攻：物理、魔法攻击力哪个高按哪个算（官方“转换” 2017-09-21 起适用，决斗场不生效，docs/BASIC_ATTACK_SOURCES_mage.md）
  if (type === 'phys' && a.fighter && act && act.basic && !opt.proj && !game.pvp && !t.fighter && atkOf(a, 'mag') > atkOf(a, 'phys')) type = 'mag';
  const elems = h.elems || opt.elems || (act && act.elems) || (Array.isArray(h.elem) ? h.elem : null);
  let elem = h.elem || opt.elem || (act && act.elem) || a.atkElem || null;   // 没有指定属性时用武器附带属性
  if (elems && elems.length) {
    elem = elems[0]; let best = -Infinity;
    for (const el of elems) { const v = ((a.elem && a.elem[el]) || 0) - ((t.res && t.res[el]) || 0); if (v > best) { best = v; elem = el; } }
  }
  const pvp = isPvp(a.summon ? a.owner : a, t);   // 跟随型召唤物按主人算
  // ---- 命中 / 回避 ----
  if (!h.sure && !h.grab) {
    const miss = clamp((t.evade || 0) + buffVal(t, 'evade') - (a.hitRate || 0) - buffVal(a, 'hitRate'), 0, 0.6);
    if (miss > 0 && Math.random() < miss) { fxText('MISS', t.x, t.y, t.z, { col: '#d8d8d8', size: 12, dur: 0.5 }); return false; }
  }
  const counter = !h.noCounterBonus && isCounter(t);
  const back = Math.sign(src.x - t.x || 1) !== t.face && t.st !== 'down' && t.st !== 'air' && t.st !== 'held';
  // A successful front guard suppresses the critical bonus.  Guarded hits are
  // already reduced by the skill's absorption rate; letting a random critical
  // through can make one guarded hit exceed the normal unguarded hit, which
  // contradicts the PvE guard rule and makes the result depend on RNG.
  const guard = t.st === 'act' && t.act && t.act.guard && !h.grab && !h.unblockable && Math.sign(src.x - t.x || 1) === t.face;
  const crit = !guard && Math.random() < critOf(a, type) + (back ? COMBAT.backCrit : 0) + (h.critBonus || 0);
  const defV = Math.max(0, defOf(t, h.defType || type) || 0);
  let dmg = atkOf(a, type) * (h.dmg ?? 1) * (opt.mul || (act && !opt.proj ? act.dmgMul : 1) || 1) * (1 - defV / (defV + 1200)) * elemMul(a, t, elems || elem) * rnd(0.95, 1.05);
  if (crit) dmg *= (a.critDmg || 1.5) + buffVal(a, 'critDmg');
  if (counter) dmg *= COMBAT.counterMul;
  if (pvp) dmg *= PVP.dmg * (h.pvp ?? (act && act.pvp) ?? 1);
  else if (!game.pvp && a.fighter && (h.basic ?? !!(opt.srcProj ? opt.srcProj.srcAct && opt.srcProj.srcAct.basic : !opt.proj && act && act.basic))) dmg *= basicPve(a);   // h.basic：普攻带出来的爆炸 / 冲击波自己写明；召唤物、地面阵这类（opt.proj 又不是飞行物）不看主人正在做什么
  else if (!game.pvp && a.fighter && a.team === 'p') dmg *= SKILL_PVE;
  if (h.dmgKey) dmg *= 1 + 0.08 * Math.max(0, skLv(a, h.dmgKey) - 1);   // 普攻追加段按对应技能等级成长（里·鬼剑术、连突刺）
  dmg *= 1 + buffVal(a, 'dmg');                                      // 技能 BUFF / 被动的伤害加成
  if (a.dmgUp) dmg *= 1 + a.dmgUp;                                   // 额外伤害（装备词条）
  if (ev) dmg *= evoMul(ev, t);
  if (game.fate && a.team === 'p') dmg *= fateMul(a, t, act, ev, h);   // 命运抉择的属性 / 命格（game/fate.js）
  if (t.evoCrushT > game.t && a.team === 'p') dmg *= 1.1;
  if (t.evoGuardT > game.t) dmg *= 0.65;   // 护身单独相乘：和别的减伤直接相加会超过 100%
  dmg *= (t.dmgTaken ?? 1) * (t.dmgTakenMul || 1) * (1 + buffVal(t, 'taken'));
  if (t.pwPol) dmg *= pwPolMul(a, t);   // 正负极（特伦斯发电站，game/room_rules_grid.js）
  if (opt.duelHit) dmg *= opt.duelHit.scale;   // 决斗受击状态修正（duel.js）
  if (bh && bh.mul !== undefined) dmg *= bh.mul;
  if (t.status || a.status) dmg *= statusDmgMul(a, t);   // 异常状态：诅咒 / 睡眠唤醒（content/monsters/bestiary.js）
  // 格挡：正面的非抓取攻击被吸收大部分伤害，不硬直（被打会后退）
  if (guard) dmg *= 1 - t.act.guard;
  // 魔法护盾：一部分伤害改由 MP 承担
  const sh = buffVal(t, 'shield'); if (sh > 0 && t.mp > 0) { const take = Math.min(t.mp, dmg * sh); t.mp -= take; dmg -= take; }
  if (typeof absorbHit === 'function' && t.buffs) dmg = absorbHit(t, dmg, a, h);   // 吸收护盾（BUFF 上的 absorb 点数：协战师 / 小魔女的保护罩等，src/net/party.js 提供）
  if (rival(a, t)) dmg = t.hpMax * 0.06 * Math.min(1.5, h.dmg ?? 1);   // 怪打怪：按最大生命算，十几下能分出胜负
  dmg = Math.max(1, Math.round(dmg));
  if (pvp && PVP.hitCap) dmg = Math.min(dmg, Math.max(1, Math.round(t.hpMax * PVP.hitCap)));   // 决斗：单下封顶，大技能不能一击跨过两段保护
  if (opt.duelHit) opt.duelHit.dmg = dmg;
  t.hp -= dmg; t.lastDmg = dmg; t.lastHitBy = a; beast.hurt(t, a, dmg, { use: h.msUse, shot: !!opt.srcProj });
  if (bh && bh.minHp !== undefined && t.hp < bh.minHp) t.hp = bh.minHp;
  const c = t.cmb; c.hits++; c.dmg += dmg;
  if (t.st === 'air' || t.z > 2) c.airDmg += dmg;
  if (t.st === 'down') c.downDmg += dmg;
  else if (t.st !== 'air' && t.z <= 2) c.standDmg = (c.standDmg || 0) + dmg;
  // ---- 表现 ----
  const hz = clamp(src.z + (h.box ? (h.box[3] + h.box[4]) / 2 : src !== a && src.z > 25 ? 0 : 40), t.z + 10, t.z + t.hurtH() - 8);
  const hx = (Math.max(Math.min(t.x + t.w, src.x + (h.box ? h.box[1] : 20) * src.face), t.x - t.w) + t.x) / 2 + (hasSA(t) ? 0 : src.face * clamp((hz - t.z) * 0.17, 0, 14));   // 上半身会被打得往后仰，火花跟过去
  const snd = defaultHitSnd(a, h, elem);
  if (counter || (back && a.fighter)) fxHitLabel(t, counter);
  addNumber(dmg, t.x, t.y, t.z, { crit, player: t.team === 'p' && !t.summon, top: numTop(t) + hitLabTop(t) });
  fxHit(hx, t.y, hz, src.face, { col: h.col || (elem && ELEM_COL[elem]) || (a.team === 'p' ? '#bfe8ff' : '#ffd0a0'), big: (h.big || 1) * feelSize(t), crit, kind: snd, heavy: !!h.heavy, counter, hold: t, ang: opt.proj ? undefined : cutAngle(a, src.face) });
  const [hs, hx0] = hitStopOf(t, h, crit, counter, !!opt.proj); t._hsX = hx0;
  if (game.hitSink) game.hitSink(a, t, h, { dmg, crit, counter, back, guard, hx, hz, face: src.face, snd, elem, hs, hsX: hx0, proj: !!opt.proj });
  if (!opt.proj) a.hitstop = Math.max(a.hitstop, hs * (h.selfHs || 1) + hx0);
  t.hitstop = Math.max(t.hitstop, (hs + 0.01) / (1 + airProtLv(t)) + hx0);   // 决斗进了浮空保护：顿帧越来越短，不能靠密集的小段把人“冻”在天上
  const shk = h.shake >= SHAKE_MIN ? h.shake : 0;   // 官方：普攻和小技能打中不震屏，只有大技能震
  if (shk) cam.shake = Math.max(cam.shake, shk * (crit ? 1.35 : 1) * (counter ? 1.15 : 1));
  sfx.hit(snd, crit, !!h.heavy, !!h.launch);
  const feel = { dir: h.radial ? Math.sign(t.x - src.x || src.face) : h.pull ? -src.face : src.face, heavy: !!h.heavy, crit, counter, launch: !!h.launch, spike: !!h.spike, down: !!h.down, guard: !!guard, kind: snd, hx, hz, proj: !!opt.proj, shake: h.shake };
  if (a.team === 'p') {   // sk：这一下来自哪个技能（装备特效按它判"技能命中"）。飞行物按发出它的动作；召唤物按叫出它的技能；延迟命中 / 地面阵 / 爆炸这类动作已经结束的，按 3 秒内最后放的技能（这一下是普攻就不算）
    const sa = opt.srcProj ? opt.srcProj.srcAct : act, o = a.summon ? a.owner : a;
    let sk = (sa && sa.skill) || (a.summon && a.bySkill) || null;
    if (!sk && !(sa && sa.basic) && o && o.lastSk && game.t - o.lastSkT < 3) sk = o.lastSk;
    game.onPlayerHit(t, dmg, crit, counter, back, sk);
  }
  if (t.team === 'p' && !t.summon) game.onPlayerHurt(t, dmg, pvp && a.summon ? a.owner : a);   // 召唤物挨打不算玩家被击
  t._jInst = jugInst(a, opt);   // 组队：队员的命中包带上它（net/coop.js localHit），主机按同一招算追击额度
  evoCur = ev; if (h.onHit) h.onHit(a, t, dmg);
  if (ev) evoAfter(ev, a, t, h, opt.mul || (act && !opt.proj ? act.dmgMul : 1) || 1);
  const Ca = a.fighter && CLASSES[a.cls]; if (Ca && Ca.onHit) Ca.onHit(a, t, h, dmg, opt.proj ? null : act, opt); evoCur = null;   // 职业命中钩子（狂暴出血、炫纹……）
  if (t.onDamaged) t.onDamaged(t, a, dmg, crit, h);
  if (t.status) statusOnHit(t, a, dmg, h);   // 感电追加伤害、睡眠被打醒
  const hasFire = elem === 'fire' || (elems && elems.includes('fire'));
  if (hasFire && t.status && t.status.freeze) { delete t.status.freeze; if (t.st === 'hit') t.stun = Math.min(t.stun, 0.2); }   // 火属性攻击解冻
  // ---- 死亡 ----
  if (t.dead) return true;   // 感电追加那一下已经打死了
  if (t.hp <= 0) {
    t.hp = 0;
    if (dmg > t.hpMax * 0.3 && !t.fighter) fxText('OVER KILL', t.x, t.y, t.z + 14, { col: '#ffe070', size: 13 });
    killEnt(t, a, h); feelStruck(a, t, feel); return true;
  }
  if (guard) { feelStruck(a, t, feel); t.vx = -t.face * (h.knock ?? 80) * 0.8; fxGuard(t); if (t.onHurt) t.onHurt(a, h); return true; }
  if ((bh && bh.noStun) || (statusRooted(t) && !h.grab)) t.flash = 0.1;   // 按霸体处理（钩子）/ 定身：只受伤，不击退、不浮空
  else if (pveDownBlock(t, h, opt)) t.flash = 0.1;                     // 刷图倒地规则的统一入口：不是追击判定只扣血（见 pveDownBlock）
  else react(a, t, h, src, counter, pvp, t._jInst);
  feelStruck(a, t, feel);   // 受击姿势 / 身体晃动 / 血 / 镜头（engine/hitfeel.js）
  if (t.onHurt) t.onHurt(a, h);
  return true;
}
function react(a, t, h, src, counter, pvp, inst) {
  if (t.st === 'held') return;                                      // 被抓住：只受伤不反应
  // 怪物蓄力招式：被打出足够伤害 → 破招
  if (t.act && t.act.breakable && a.team !== t.team) { t.breakDmg = (t.breakDmg || 0) + t.lastDmg; if (t.breakDmg > t.hpMax * t.act.breakable) { breakAct(t); return; } }
  if (h.grab) { if (canGrab(a, t, h)) { startGrab(a, t, h); return; } if (h.onGrabFail) { h.onGrabFail(a, t, h); return; } if (hasSA(t)) { t.flash = 0.1; return; } }
  else if (hasSA(t) && !h.throwHit) { t.flash = 0.1; return; }      // 霸体：照常受伤，不硬直不浮空（抓取技的投掷无视霸体）
  t.interrupt();
  const dir = h.radial ? Math.sign(t.x - src.x || src.face) : h.pull ? -src.face : src.face;
  const kb = (h.knock ?? 80) / Math.max(0.5, t.weight), c = t.cmb;
  const airborne = t.st === 'air' || t.z > 2, sw = Math.sqrt(t.weight);
  if (pvp && (t._pvpDrop || duelAirLv(t) >= 2) && h.launch) { h = { ...h }; delete h.launch; }   // 二段保护之后挑不起来：按普通受击 / 扫地算
  // ---- 倒地追击 ----
  if (t.st === 'down' && pveJug(t)) { if (jugOtg(t, h, dir, kb, sw, inst)) return; }   // 刷图：按招算额度（engine/juggle_core.js）；挑空的继续走下面的浮空分支
  else if (t.st === 'down') {
    t.downHits++; c.down++;
    const prot = pvp && c.downDmg >= t.hpMax * PVP.downProt;
    if (prot) {
      t.startGetup();
      if (pvp) { t._pvpAutoRecover = true; t.techHold = true; }
      t.invul = Math.max(t.invul, pvp ? PVP.getupInvul : 0.7); fxText(pvp ? '倒地保护' : '起身', t.x, t.y, t.z, { col: '#9fe8ff', size: 10 }); return;
    }
    if (!h.launch) { duelOtg(t, h, dir, kb, sw); return; }
  }
  const pl = airProtLv(t);
  if (pvp && pl > (t._plShown || 0)) { t._plShown = pl; if (pl === 1) fxText('浮空保护', t.x, t.y, t.z + 30, { col: '#8ac8ff', size: 10 }); fxAura(t, '#6ab0ff', 0.35); }
  if ((h.launch || airborne || t.st === 'down') && pveJug(t)) jugAir(t, h, dir, kb, airborne);
  else if (h.launch || airborne || t.st === 'down') duelAir(a, t, h, src, dir, kb, sw, airborne, pl, pvp && !a.summon);
  else if (h.spike && pveJug(t)) {   // 刷图扣地（spike）打站着的目标：直接砸倒并弹一下（bounce 不写按 0.4），以前只有普通硬直
    const S = jugS(t), P = jugProf(t); JUGGLE_CORE.hit(S, P, { kind: 'spike', jp: h.jp, w: t.weight });
    t.vz = -Math.abs(h.spike); t.z = 1; t.vx = dir * kb * 0.5; t.setState('air'); t.bounced = false; t.bounceNext = JUGGLE_CORE.bounce(S, P) ? h.bounce ?? JUGGLE.slamBounce : 0; c.air++; t.juggle++;
    t.play(t.clipOr('air'), true);
  } else if (h.down) {
    const pj = pveJug(t), S = pj && jugS(t);
    if (pj) JUGGLE_CORE.hit(S, jugProf(t), { kind: 'down', jp: h.jp, w: t.weight });
    t.vz = (h.downLift ?? 230) * JUGGLE.vK / sw; t.z = 1; t.vx = dir * kb; t.setState('air'); t.bounced = false; c.air++; t.juggle++;
    if (h.bounce) t.bounceNext = !pj || JUGGLE_CORE.bounce(S, jugProf(t)) ? h.bounce : 0;
    t.play(t.clipOr('airUp', 'air'), true);
  } else if (pvp && (c.standDmg || 0) >= t.hpMax * PVP.standProt) {   // 平推保护：强制击倒
    c.standDmg = 0; t.vz = 300; t.z = 1; t.vx = dir * 70; t.setState('air'); t.bounced = true; c.air++;   // 倒下的瞬间还能用普攻接上（官方“保护瞬间用 X 扯上”，从这里起算浮空条）
    fxText('平推保护', t.x, t.y, t.z, { col: '#ff9a9a', size: 10 });
  } else {
    const s0 = h.stun ?? 0.32, st0 = (pvp && !a.summon && s0 >= 0.18 ? Math.max(s0, (src === a ? PVP.stunBase : PVP.stunProj) + (s0 - 0.3) * PVP.stunK) : s0) * (h.stunX || 1) * stunMul(a, t) * (counter ? COMBAT.counterStun : 1) * (pvp ? PVP.stun * Math.max(PVP.stunMin, 1 - PVP.stunDecay * (t.pvpLockT || 0)) : 1) / sw;
    const stun = pvp ? st0 : Math.max(st0, clamp(h.chainFloor || 0, 0, 1.5) / (t.boss || t.elite ? sw : 1), h.keepStun && t.st === 'hit' ? t.stun : 0);   // 精英、领主照样吃体重抗性；keepStun：跟着这一刀出去的剑气，不把这一刀的硬直改短
    t.setState('hit'); t.stun = stun; t.vx = dir * kb;
    t.hitHeavy = !!h.heavy || stun > 0.46 || kb > 190;
    t.play(t.hitHeavy ? t.clipOr('hit2', 'hit') : 'hit', true);
  }
}
// 决斗扫地：把倒地的人弹离地面一小节。倒地条越满、扫得越多弹得越低，最后几下几乎贴着地（官方：伤害越多弹起越低）
function duelOtg(t, h, dir, kb, sw) {
  const J = DUEL_JUG, c = t.cmb, k = (1 - J.otgDmgK * Math.min(1, (c.downDmg || 0) / (t.hpMax * PVP.downProt))) * Math.pow(J.otgHitK, Math.max(0, c.down - 1));
  t.vz = Math.max(J.otgMin, J.otg * k) * JUGGLE.vK / sw; t.z = Math.max(t.z, 1); t.vx = dir * Math.min(kb, J.bigKnock) * J.otgDrift; t.bouncing = false;
  t.setState('air'); t.bounced = true; t.play(t.clipOr('air'), true);
}
// 决斗的挑空 / 空中受击（参数见 DUEL_JUG）。pl = 浮空保护等级；pvp = false 是召唤物 / 场地打的（浮空太久后挑不高、接不住）
function duelAir(a, t, h, src, dir, kb, sw, airborne, pl, pvp) {
  const J = DUEL_JUG, c = t.cmb, late = !pvp && (c.airT || 0) > JUGGLE.duelSumLateT, gap = game.t - (t._duelAirT ?? -9); t._duelAirT = game.t + (t._hsX || 0);
  const dot = !h.launch && !h.box && !h.airLift && h.airV === undefined && !h.spike && !h.down && !(h.knock > 0);   // 无尽波动这类持续伤：只扣血，不把人托在天上
  if (c.landed && !t._pvpSec && !h.launch && !h.spike && !dot && t.st === 'air') { c.down++; duelOtg(t, h, dir, kb, sw); return; }   // 扫地弹起来的途中再挨打：还是扫地
  let vz;
  if (h.launch) {
    vz = h.launch * JUGGLE.vK * Math.pow(J.launchLv, pl) * (t.st === 'down' ? J.relaunchDown : 1) / sw * (late ? JUGGLE.duelSumLate : 1);
    if (airborne) vz = Math.min(vz, Math.max(J.launchMin * Math.pow(J.launchLv, pl), Math.sqrt(2 * JUGGLE.grav * Math.max(0, JUGGLE.ceil - t.z))));   // 空中再挑：最高点封顶
    c.launch = (c.launch || 0) + 1; t._duelUpT = game.t;
  } else if (dot || late) vz = t.vz;
  else if (h.airV !== undefined) {   // 普攻：直接设成这一下自己的速度（官方）
    vz = h.airV * Math.pow(J.liftLv, pl) / sw;
  } else {
    const hold = Math.min(J.holdMax, J.hold + Math.max(0, src === a ? a.z : 0) * J.holdAir), k = clamp((gap - J.gapFast) / (J.gapSlow - J.gapFast), 0, 1), fast = J.liftFast * clamp((h.airLift || 150) / 150, 0.8, 1.4), base = fast + (Math.max(J.lift, h.airLift || 0) - fast) * k;   // 高频小段也保留各招自己的托力差别
    vz = clamp(base + (hold - t.z) * J.liftK, J.liftMin, J.liftMax) * JUGGLE.vK * Math.pow(J.liftLv, pl) / sw;
    if (t.vz > vz && game.t - (t._duelUpT ?? -9) < 0.12) vz = t.vz;   // 刚挑起来的同一下附带的小段（武器光环、波动）：不把挑空压掉
  }
  if (t._pvpDrop || duelAirLv(t) >= 2) vz = Math.min(t.vz, 0);       // 二段保护：什么攻击都托不住了
  if (h.spike) vz = -h.spike;                                       // 向下砸地
  const near = src === a && h.knock !== undefined && h.knock >= J.bigKnock || src !== a ? 1 : clamp((J.far - Math.abs(t.x - a.x)) / (J.far - J.near), 0, 1);
  let vx = kb * (h.launch ? J.driftLaunch : J.drift) * near;
  if (src === a && kb >= 0 && !h.throwHit && !h.radial && !h.pull) vx = Math.max(vx, (J.front - (t.x - a.x) * dir) * J.frontK);
  t.vz = vz; t.z = Math.max(t.z, 1); t.vx = dir * vx; c.air++; t.juggle++; t.bouncing = false;
  if (!airborne) t.bounced = false;
  if (h.bounce) t.bounceNext = h.bounce;
  t.setState('air'); t.play(t.clipOr(vz > 80 ? 'airUp' : 'air', 'air'), true);
}
// 刷图倒地追击（打地 / 扫地）：按“一招”扣额度（同一招的多段都打得完），第 otgMax+1 招打到 → 强制起身 + 无敌；
// 同一招最多托 otgSegMax 段，之后只扣血；托起高度随本套追击段数降低；托起不重置倒地时间（落回地面只保证还剩 otgKeep 秒）。
// 返回 true = 处理完了；false = 这一下是挑空（倒地再挑），交给 jugAir
function jugOtg(t, h, dir, kb, sw, inst) {
  const S = jugS(t), P = jugProf(t), c = t.cmb;
  t.downHits++; c.down++;
  const r = JUGGLE_CORE.otg(S, P, inst);
  if (r.act === 'getup') { t._popLeft = null; t.startGetup(); t.invul = Math.max(t.invul, P.otgInvul); fxText('起身', t.x, t.y, t.z, { col: '#9fe8ff', size: 10 }); return true; }
  if (r.act === 'dmg') { t.flash = 0.1; return true; }
  if (h.launch) return false;
  JUGGLE_CORE.hit(S, P, { kind: 'otg', jp: h.jp, w: t.weight });
  if (t._popLeft === null || t._popLeft === undefined) t._popLeft = Math.max(0, (t.downTime || 0) - t.stT);   // 剩下的倒地时间，落回地面时接着躺
  t.vz = (h.otgLift ?? JUGGLE.otgLift) * JUGGLE.vK * r.liftK / sw; t.z = 1; t.vx = dir * kb * 0.3; t.setState('air'); t.bounced = true;
  return true;
}
// 刷图的挑空 / 空中受击（JUGGLE_PROT 一级 / 二级保护）：保护线之前再挑不递减、空中受击照样接住；一级起挑空 / 接住变弱、变沉；
// 二级挑不起来（挑空按普通空中受击算）、接不住，进二级那一下就开始往下掉。官方没有浮空时限，连招多长只看保护
function jugAir(t, h, dir, kb, airborne) {
  const S = jugS(t), P = jugProf(t), c = t.cmb, ground = t.st === 'down';
  const res = Math.pow(Math.max(0.5, t.weight), JUGGLE.weightExp) / (t.boss ? JUGGLE.bossRes : 1);
  const r = JUGGLE_CORE.hit(S, P, { kind: h.launch ? 'launch' : 'air', rep: !!h.rep, jp: h.jp, w: t.weight, ground });
  let vz;
  const room = Math.max(0, JUGGLE.ceil - t.z);
  if (h.launch && r.canLaunch) {
    vz = h.launch * JUGGLE.vK * r.launchK / res;
    if (airborne) vz = Math.min(vz, Math.max(JUGGLE.airLift / res, Math.sqrt(2 * JUGGLE.grav * room)));   // 空中再挑：最高点不超过 ceil
    if (airborne && t.vz > vz) vz = t.vz;   // 已经在更快地上升：不减速
    c.launch = (c.launch || 0) + 1; t._popLeft = null;   // 重新挑成正常浮空：落地按完整倒地时间算
  } else {   // 空中普通受击：下落中把速度拉回托力（力度 catchK），上升中基本不影响
    const k = r.catchK, lift = (h.airV ?? (h.airLift ?? JUGGLE.airLift) * JUGGLE.vK) * k / res * Math.min(1, Math.max(0.2, room / (JUGGLE.ceil * 0.26)));
    vz = h.airV !== undefined ? lift : t.vz > 0 ? Math.max(t.vz * JUGGLE.riseKeep, lift) : t.vz + (lift - t.vz) * k;   // 写了 airV 的：直接改成这一下自己的速度（官方）
  }
  if (r.lv >= 2) vz = Math.min(vz, 0);
  if (h.spike) vz = -h.spike;   // 向下砸地
  if (r.up) fxAura(t, r.lv >= 2 ? '#ffb060' : '#6ab0ff', 0.35);   // 进一级（蓝）/ 二级（橙）闪一下
  t.vz = vz; t.z = Math.max(t.z, 1); t.vx = dir * kb * (airborne ? 0.6 : 0.8); c.air++; t.juggle++; t.bouncing = false;
  if (!airborne) t.bounced = false;
  if (h.bounce) t.bounceNext = JUGGLE_CORE.bounce(S, P) ? h.bounce : 0;   // 强制弹地一套最多 bounceMax 次
  t.setState('air'); t.play(t.clipOr(vz > 80 ? 'airUp' : 'air', 'air'), true);
}
// 决斗浮空保护到顶：强制空中受身——马上无敌、不再被托起，落地直接受身站起（不倒地、不能追击）
function airRecover(t) {
  if (t.recoverLand) return;
  t.recoverLand = true; t.invul = Math.max(t.invul, PVP.techInvul + 0.4); t.vz = Math.min(t.vz, 60); t.bounceNext = 0; t.bounced = true;
  if (t.st === 'down') { t.recoverLand = false; t.startGetup(true); }
  fxText('受身', t.x, t.y, t.z + 30, { col: '#9fe8ff', size: 11 }); fxAura(t, '#9fe8ff', 0.5);
}
function killEnt(t, a, h) {
  if (t.fighter && !t.dead && !t.ghost && lifeSave(t)) return;   // 免死 BUFF（life）：不死、回复一部分 HP
  t.interrupt(); if (t.heldBy) { ungrab(t.heldBy, t); t.heldBy = null; } t.thrown = null;
  t.dead = true; t.setState('dead'); t.deadT = 0; t.act = null;
  t.vz = Math.max(t.vz, t.z > 2 ? 120 : 260); t.vx = (a ? a.face : -t.face) * 120; t.z = Math.max(t.z, 1);
  t.hitstop = 0.12;
  if (t.onDeath) t.onDeath(a);
  game.onKill(t, a);
}

/* ---- 抓取：抓取判定（hit.grab）可以抓住霸体目标；体型过大（noGrab / 领主）抓不住 ----
   抓住后目标进入 held 状态，位置跟随抓取者（act.hold(e, t, i) 可自定义，i = 第几个目标），抓取者的动作结束 / 被打断即释放；
   throwGrab(e, hit) 用一次攻击把目标扔出（必中，带正常的受击反应）
   格斗家组扩展（B0-E，docs/CLASS_PLAN_FIGHTER.md §2.4；字段不写 = 原来的行为）：
     h.grabInvul         抓住期间施放者无敌（官方：格斗家的抓取技抓住时自己无敌）
     h.grabMax           这一下最多抓几个（默认 1）。多目标：第一个是 a.grabbed（老代码照旧能用），其余在 a.grabMore；grabsOf(a) 取全部
     h.grabRange         抓住第一个之后，把周围 grabRange 像素内能抓的敌人一起卷过来（范围抓取；没写 grabMax 时最多 5 个）
     h.grabDown          能抓倒地的目标（也能打到倒地目标）
     h.grabAir           'only' = 只抓空中的目标（空中投）；false = 只抓地面上的；不写 = 不限（原来的行为）
     h.onGrabFail(a,t,h) 打中了但抓不住（领主 / noGrab / 太重 / 刚被抓过）时调用，之后不走普通受击反应（柔道家 抓轰炮：冲击波 + addStatus(t, 'hold')）
   throwGrab 只扔主目标（其余的顺延成主目标），throwAll 全部扔出；throwArc(a, t, o) 把人当投射物扔出去（见下方） */
function canGrab(a, t, h) {
  if (t.noGrab || (t.boss && !h.grabBoss) || t.grabProt > 0 || t.heldBy || t.dead || t.weight > (h.grabMaxW ?? 2.2)) return false;
  if (t.st === 'down' && !h.grabDown) return false;
  if (h.grabAir !== undefined) { const air = t.st === 'air' || t.z > 2; if (h.grabAir === 'only' ? !air : h.grabAir === false && air) return false; }
  return true;
}
const grabCap = h => h.grabMax || (h.grabRange ? 5 : 1);
const grabFull = (a, h) => !!a.grabbed && 1 + (a.grabMore ? a.grabMore.length : 0) >= grabCap(h);
const holdsGrab = (a, t) => a.grabbed === t || !!(a.grabMore && a.grabMore.includes(t));
function grabsOf(a) { return a.grabbed ? (a.grabMore && a.grabMore.length ? [a.grabbed, ...a.grabMore] : [a.grabbed]) : []; }
// 从抓取者的抓取列表里去掉 t（主目标去掉后，其余的顺延成主目标）
function ungrab(a, t) {
  if (!a) return;
  if (a.grabMore) { const i = a.grabMore.indexOf(t); if (i >= 0) a.grabMore.splice(i, 1); }
  if (a.grabbed === t) a.grabbed = a.grabMore && a.grabMore.length ? a.grabMore.shift() : null;
  if (!a.grabbed && a.act) a.act.relT = a.actT;   // 松手的时刻：后摇取消从这里算（game/skill_cancel.js）
}
function startGrab(a, t, h) {
  if (game.pvp && (a.ghost || t.ghost)) return;   // 联机决斗的客户端：抓没抓到以主机为准
  t.interrupt(); t.setState('held'); t.heldBy = a; t.vx = t.vy = t.vz = 0; t.heldT = 0; t.rot = 0; t.thrown = null; t.play(t.clipOr('held', 'hit2', 'hit'), true);
  const more = !!(a.grabbed && a.grabbed !== t && h && grabCap(h) > 1);   // 多目标：已经抓着别人 → 追加
  if (more) (a.grabMore || (a.grabMore = [])).push(t); else a.grabbed = t;
  t.face = -a.face; t.hitHeavy = true;
  if (h && h.grabInvul && a.act) a.act.grabInvul = true;
  sfx.hit('blunt', false); fxText('抓取', t.x, t.y, t.z + 10, { col: '#ffcf6a', size: 10, dur: 0.5 });
  if (a.act) { a.act.gotGrab = true; a.act.relT = undefined; }
  if (a.act && a.act.onGrab) a.act.onGrab(a, t);
  if (!more && h && h.grabRange) grabSweep(a, t, h);
  holdGrabbed(a);
}
// 范围抓取：离抓取者 grabRange 以内（纵深减半）能抓的敌人，由近到远卷过来
function grabSweep(a, t0, h) {
  const cap = grabCap(h), sub = { ...h, grabRange: 0, grabMax: cap };
  const L = ents.filter(t => t !== t0 && foe(a, t) && t.invul <= 0 && canGrab(a, t, h) && Math.abs(t.x - a.x) <= h.grabRange && Math.abs(t.y - a.y) <= h.grabRange * 0.5)
    .sort((p, q) => Math.abs(p.x - a.x) - Math.abs(q.x - a.x));
  for (const t of L) { if (grabFull(a, sub)) break; startGrab(a, t, sub); }
}
function holdGrabbed(a) {
  let t = a.grabbed; while (t && t.heldBy !== a) { ungrab(a, t); t = a.grabbed; }
  if (!t) return;
  if (a.act && a.act.grabInvul) a.invul = Math.max(a.invul, 0.05);   // 抓住期间无敌（h.grabInvul）
  const L = a.grabMore;
  if (a.act && a.act.hold) { a.act.hold(a, t, 0); if (L) L.forEach((x, i) => { if (x.heldBy === a) a.act.hold(a, x, i + 1); }); return; }
  const g = a.act && a.act.grabAt || GRAB_AT;
  t.x = a.x + a.face * g[0]; t.y = a.y + 0.5; t.z = Math.max(0, a.z + g[1]); t.face = -a.face;
  if (L) L.forEach((x, i) => { if (x.heldBy !== a) return; x.x = t.x + a.face * 12 * (i + 1); x.y = clamp(t.y + (i % 2 ? 7 : -7), 4, DEPTH - 4); x.z = t.z; x.face = -a.face; });   // 其余目标挤在主目标后面
}
const GRAB_AT = [34, 18];
function updateHeld(t, dt) {
  t.heldT += dt;
  const a = t.heldBy;
  if (!a || a.dead || !holdsGrab(a, t) || a.st !== 'act' || t.heldT > 4) releaseHeld(t);
}
function releaseHeld(t) {
  const a = t.heldBy; t.heldBy = null; t.heldClip = null; ungrab(a, t);
  t.grabProt = isPvp(a, t) ? PVP.grabProt : 0.3;
  if (t.z > 2) { t.setState('air'); t.vz = 0; t.bounced = false; } else { t.setState('hit'); t.stun = 0.15; }
}
function dropGrab(a) {
  const L = a.grabMore, t = a.grabbed; a.grabMore = null; a.grabbed = null;
  if (t && t.heldBy === a) releaseHeld(t);
  if (L) for (const x of L) if (x.heldBy === a) releaseHeld(x);
}
function throwGrab(a, h) {
  const t = a.grabbed; if (!t) return null;
  ungrab(a, t); t.heldBy = null; t.heldClip = null; t.setState('hit'); t.grabProt = isPvp(a, t) ? PVP.throwProt : 0.3;
  applyHit(a, t, { sure: true, noCounterBonus: true, throwHit: true, ...h }, { proj: !!h.proj });
  return t;
}
// 多目标：全部扔出（每个目标同一个攻击）
function throwAll(a, h) { const out = []; for (let n = 0; a.grabbed && n < 32; n++) { const t = throwGrab(a, h); if (t) out.push(t); } return out; }
/* ---- 投掷：throwArc(a, t, o) 把目标当投射物扔出去（格斗家 背摔 / 柔道家 / 街霸，B0-E） ----
   o = { dx 水平距离（默认 180）, dy 纵深位移（0）, h 弧线最高点（90）, dur 飞行秒数（0.45）, dir 方向（默认 a.face；-a.face = 往身后摔，方向键选摔向由技能自己算）,
         other 路上撞到别的敌人时对它的攻击（applyHit 的 h，每个敌人一次；默认 { dmg: 0.5, down: true, knock: 120 }；false = 不撞人），
         hit 落地时对被扔的人的攻击（默认 { dmg: 0.2, spike: 300 } 砸地倒下；写 bounce: k 强制弹地；false = 只是落地），
         onHitOther(a, t, o2) / onLand(a, t) 额外回调 }
   被扔的人：先从抓取里放开，飞行中是浮空状态、位置按弧线走（不受重力 / AI，撞墙停在墙边），落地结算 hit；返回 t。
   组队：队员扔主机的怪（傀儡）目前只在本地飞（主机那边照常放开），联机同步留给 B9 */
function throwArc(a, t, o = {}) {
  if (!t || t.dead) return null;
  if (t.heldBy) { releaseHeld(t); if (isPvp(a, t)) t.grabProt = PVP.throwProt; }
  const dir = o.dir ?? a.face, R = game.room;
  let x1 = t.x + dir * (o.dx ?? 180); if (R) x1 = clamp(x1, R.x0 + t.w, R.x1 - t.w);
  t.interrupt(); t.setState('air'); t.vx = t.vy = t.vz = 0; t.bounced = true; t.bouncing = false;
  t.thrown = { src: a, dir, x0: t.x, y0: t.y, z0: t.z, x1, y1: clamp(t.y + (o.dy || 0), 4, DEPTH - 4), h: o.h ?? 90, dur: Math.max(0.05, o.dur ?? 0.45), k: 0, hitSet: new Set(), o };
  t.play(t.clipOr('air'), true);
  return t;
}
// 被扔出去的目标每帧（entity.update 调用）：沿弧线移动、撞人、落地
function updateThrown(t, dt) {
  const A = t.thrown, o = A.o, a = A.src;
  A.k = Math.min(1, A.k + dt / A.dur); const k = A.k;
  t.x = A.x0 + (A.x1 - A.x0) * k; t.y = A.y0 + (A.y1 - A.y0) * k; t.z = Math.max(0, A.z0 * (1 - k) + 4 * A.h * k * (1 - k));
  t.rot = -A.dir * 0.5 * Math.sin(k * Math.PI);
  if (o.other !== false) for (const e of ents) {   // 路上撞到的敌人（每个一次）
    if (e === t || A.hitSet.has(e) || !foe(a, e) || e.invul > 0 || e.st === 'down' || e.heldBy || e.thrown) continue;
    if (Math.abs(e.x - t.x) > e.w + t.w || Math.abs(e.y - t.y) > e.d + t.d || t.z > e.z + e.hurtH() || t.z + t.h * 0.55 < e.z) continue;
    A.hitSet.add(e); applyHit(a, e, { sure: true, dmg: 0.5, down: true, knock: 120, hs: 0.05, radial: true, ...(o.other || {}) }, { proj: true, src: t });   // radial：从飞过来的人身上往外撞开
    if (o.onHitOther) o.onHitOther(a, t, e);
  }
  if (k < 1 || t.thrown !== A) return;
  t.thrown = null; t.z = 0.5; t.vz = -60; t.rot = 0;
  if (o.hit !== false) applyHit(a, t, { sure: true, noCounterBonus: true, throwHit: true, dmg: 0.2, spike: 300, hs: 0.08, snd: 'blunt', shake: 3, ...(o.hit || {}) }, { proj: true, src: { x: t.x - A.dir * 10, y: t.y, z: 0, face: A.dir } });   // 击退方向 = 扔的方向
  fxDust(t.x, t.y, 6, 18);
  if (o.onLand) o.onLand(a, t);
}
