/* =====================================================================
   怪物图鉴的规则（docs/BESTIARY.md；窗口和卡片在 ui/beast.js，文字在 content/monsters/guide.js）
   - 账号共享（官方也是）：save.acct.beast = { k: { 怪: 打倒几次 }, m: { 怪: 1 见过 }, d: { 怪: 被它打倒几次 }, r: { 地下城: 领过的奖励档（位） } }；角色身上的 bst: 1 = 这个角色打通过的图已经补记
   - 五颗星：见过 = ★（模样 + 它会什么），打倒次数再往上四档：怎么打 / 出招和属性 / 叫声和台词 / 老对手（金框）。被它打倒过一次，立刻就知道怎么打
   - 倒下时说清楚：谁、用哪一招、刚才 10 秒都是被谁打的、下次怎么躲
   ===================================================================== */
const BEAST_NEED = { mob: [3, 10, 30, 80], boss: [1, 2, 4, 8] }, BEAST_STAR = ['', '模样和本事', '怎么打', '出招和属性', '叫声和台词', '老对手'];
const BEAST_GIFT = [0.3, 0.65, 1];   // 每张图三档奖励：星数占比
const BEAST_WITH = { wailing_cave: ['apophis'], dragon_tower: ['dragonStatue'], raid_si_dawn: ['siRaidMob_phantomAdd', 'siRaidMob_genbu'], raid_si_phantom: ['siRaidMob_disguiser'] };   // 房间脚本刷出来的（地下城数据里看不到）
let beastIdxV = null;
// { groups: [[区域, [地下城…]]…], dg: { 地下城: [怪…] }, at: { 怪: [地下城…] }, boss: Set }
function beastIndex() {
  if (beastIdxV) return beastIdxV;
  const dg = {}, at = {}, boss = new Set(), area = {}, G = new Map();
  for (const s in SCENES) for (const g of SCENES[s].gates || []) if (g.dungeon) area[g.dungeon] ??= SCENES[s].area || SCENES[s].name;
  for (const id of Object.keys(DUNGEONS).sort((a, b) => DUNGEONS[a].lvl[0] - DUNGEONS[b].lvl[0])) {
    const D = DUNGEONS[id], B = [].concat(D.boss || []).map(b => b.kind || b); if (D.story) continue;
    const L = [...new Set([...(D.mobs || []).map(m => m[0]), ...((MAP_IDENTITY[id] || {}).mobs || []).map(m => m[0]), ...[].concat(D.elite || [], D.preBossKind || [], BEAST_WITH[id] || [], (JSON.stringify(D.fixed || 0).match(/\w+/g) || [])), ...B, ...B.flatMap(k => (MON[k] || {}).summons || [])])].filter(k => BEAST_GUIDE[k] && MON[k] && !(D.abyss && MON[k].mateOf)); if (!L.length) continue;   // 小怪、精英、守门的、团本固定房间里的、领主和他叫出来的
    dg[id] = L; for (const k of L) (at[k] ??= []).push(id); for (const k of B) boss.add(k); for (const k of L) if (B.includes(MON[k].mateOf)) boss.add(k);   /* 同场的搭档（悬空城右眼）也按领主算 */
    const a = /^abyss_/.test(id) ? '深渊派对' : D.raid ? ({ si: '团本 · 希洛克', an: '团本 · 安徒恩' }[id.slice(5, 7)] || '团本 · 奥兹玛') : area[id] || '其他'; if (!G.has(a)) G.set(a, []); G.get(a).push(id);
  }
  return beastIdxV = { groups: [...G], dg, at, boss };
}
const beast = {
  log: [], dead: false, scanT: 0, recap: null, cards: [],
  data() {
    const B = save.acct.beast ??= { k: {}, m: {}, d: {}, r: {} };
    for (const c of save.chars) if (c && !c.bst) {   // 老玩家（和后来导进账号的角色）：打通过的图，里面的怪早就认识了
      c.bst = 1; const I = beastIndex();
      for (const key in c.best || {}) for (const k of I.dg[key.split(':')[0]] || []) { B.m[k] = 1; B.k[k] = Math.max(B.k[k] || 0, I.boss.has(k) ? 1 : 3); }
    }
    return B;
  },
  need(k) { return BEAST_NEED[beastIndex().boss.has(k) ? 'boss' : 'mob']; },
  star(k) { const B = this.data(); return B.m[k] || B.k[k] ? 1 + this.need(k).filter(n => (B.k[k] || 0) >= n).length : 0; },
  knows(k) { return this.star(k) >= 2 || !!this.data().d[k]; },   // 知道怎么打：打倒够次数，或者吃过一次亏
  sum(id) { const L = beastIndex().dg[id] || []; return [L.reduce((s, k) => s + this.star(k), 0), L.length * 5]; },
  gift(id, i) { const lv = DUNGEONS[id].lvl[0]; return [{ gold: lv * 120 }, { gold: lv * 300, coins: 1 }, { gold: lv * 800, coins: 2 }][i]; },
  canTake(id, i) { const [n, all] = this.sum(id); return n >= Math.ceil(all * BEAST_GIFT[i]) && !((this.data().r[id] || 0) & 1 << i); },
  take(list) {   // [[地下城, 第几档]…]：能领的都领，返回一共多少
    const B = this.data(), T = { gold: 0, coins: 0, n: 0 };
    for (const [id, i] of list) if (this.canTake(id, i)) { const G = this.gift(id, i); B.r[id] = (B.r[id] || 0) | 1 << i; T.gold += G.gold; T.coins += G.coins || 0; T.n++; }
    if (!T.n) return null; game.gold += T.gold; save.data.coins = (save.data.coins || 0) + T.coins; save.write(); return T;
  },
  gifts() { return Object.keys(beastIndex().dg).flatMap(id => [0, 1, 2].filter(i => this.canTake(id, i)).map(i => [id, i])); },
  anyGift() { return Object.keys(beastIndex().dg).some(id => [0, 1, 2].some(i => this.canTake(id, i))); },
  meet(kind) { const B = this.data(); if (B.m[kind]) return; B.m[kind] = 1; if (!B.k[kind]) this.cards[beastIndex().boss.has(kind) ? 'unshift' : 'push'](kind); },   // 领主的卡片先出
  kill(kind) {
    if (!BEAST_GUIDE[kind] || this.story()) return; const B = this.data(), s0 = this.star(kind); this.meet(kind); B.k[kind] = (B.k[kind] || 0) + 1;   // 一照面就打死的也出卡片
    const s = this.star(kind); if (s > s0 && s > 1) toastMsg(`图鉴：${MON[kind].name} ${'★'.repeat(s)}，看得到${BEAST_STAR[s] === '老对手' ? '金框了' : BEAST_STAR[s] + '了'}`, '#e8c26a', 'log');
  },
  story() { return !!(game.dungeon && game.dungeon.def.story); },   // 开场剧情里的不算：到正式的图里再认识
  // 自己挨的每一下都从这里过（applyHit / msTrueHit / 持续伤害 / 反弹）：t 挨打的、a 谁打的；use = 技能库的哪一种、shot = 弹、mv = 直接给名字。自己放血的技能不经过这里
  hurt(t, a, dmg, o) {
    if (t !== msSelf() || !game.dungeon || !(dmg > 0)) return; if (a && a.team === 'p') a = null;
    const D = a && a.def_, A = a && a.act, env = a && /^环境·/.test(a.name || ''); let mv = o.mv || BEAST_MV[o.use] || '';
    if (!mv && o.shot) mv = '远程攻击'; if (!mv && A) { const ms = D && D.msAll && D.msAll[A.msIdx]; mv = BEAST_MV[ms ? ms.ms : ''] || BEAST_MV['c:' + A.clip] || ''; }
    this.log.push({ t: game.t, kind: a && a.kind, name: a ? env ? a.name.slice(3) : a.name || '' : '', mv: env ? '' : mv, dmg }); if (this.log.length > 80) this.log.shift();
  },
  tick() {
    const p = game.player, D = game.dungeon; if (!p || !D) return;
    if (p.dead && !this.dead) this.died(); else if (!p.dead && this.dead) { this.recap = null; this.log.length = 0; } this.dead = p.dead;
    if (!this.story() && (game.t - this.scanT > 0.35 || game.t < this.scanT)) {
      this.scanT = game.t;
      for (const m of ents) if (m.team === 'e' && !m.dead && BEAST_GUIDE[m.kind] && !m.msDisg && !m.pwHide && !m.msHidden && !(m.invul > 0.6) && Math.abs(m.x - cam.x - WW / 2) < WW / 2) this.meet(m.kind);   // 还在装尸体、隐身的先不说破
    }
  },
  died() {
    const L = this.log.filter(x => game.t - x.t < 10), last = L[L.length - 1], sum = new Map(), B = this.data(); if (!last) { this.recap = {}; return; }
    for (const x of L) { const n = x.name || x.mv; sum.set(n, (sum.get(n) || 0) + x.dmg); } const all = [...sum.values()].reduce((a, b) => a + b, 0) || 1;
    const k = last.kind && BEAST_GUIDE[last.kind] ? last.kind : null; if (k && !this.story()) { B.m[k] = 1; B.d[k] = (B.d[k] || 0) + 1; }
    this.recap = { kind: k, name: last.name, mv: last.mv, tip: k ? BEAST_GUIDE[k].c : '', parts: [...sum].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([n, d]) => [n, Math.round(d / all * 100)]) };
  },
};
// 招式叫什么（死因用）：技能库的 use；手写的老招式按动作片段
const BEAST_MV = { swipe: '挥击', dash: '冲撞', shot: '射击', aoe: '范围攻击', rain: '落下来的攻击', grab: '抓取', blink: '闪身突袭', laser: '光束', guard: '反击', explode: '自爆', mech: '机关', retreatShot: '射击', tether: '连线', steal: '偷袭', burrow: '钻地突袭', chain: '锁链', hold: '蓄力', leap: '跳砸', cone: '喷吐', lanes: '横扫', mark: '标记', plant: '陷阱', pool: '地上的危险区', pull: '拉扯', buff: '强化自己人', summon: '叫帮手', raise: '拉起同伴', seq: '连招', pwBombrun: '轰炸', pwRod: '电棒', pwFuse: '点火',
  'c:club': '挥击', 'c:axe': '劈砍', 'c:throw': '投掷', 'c:charge': '冲撞', 'c:chargeW': '冲撞', 'c:slam': '砸地', 'c:roar': '怒吼', 'c:cast': '法术', 'c:bite': '撕咬', 'c:scratch': '抓挠', 'c:pounce': '飞扑', 'c:atk1': '普通攻击', 'c:sigA': '大招', 'c:sigB': '大招', 'c:rage': '狂暴', 'c:heal': '治疗' };
bus.on('kill', e => beast.kill(e.kind));
bus.on('dungeonEnter', () => { beast.log.length = 0; beast.recap = null; beast.dead = false; beast.cards.length = 0; });
