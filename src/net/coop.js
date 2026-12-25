/* =====================================================================
   组队刷图（最多 4 人）：队长主机权威 + 各自结算自己
   - 进图：队长在地下城门口点“进入地下城”→ 开房间 → 把地图种子发给队员（全队同一张图）→ 大家加载完一起开始
   - 怪物：只在队长（主机）那边模拟（AI、血量、死亡、清房、开门）。主机 20Hz 广播怪物快照（位置 / 状态 / 血量），
     生成、出招、死亡、换房间、清房作为事件单独发。怪物血量按人数提高（COOP_HP）
   - 队员那边的怪物是“傀儡”：位置按快照插值；主机上怪物出招时，队员这边的傀儡播同一个招式（特效、投射物、预警都一样），
     只判定打没打中“我自己”（谁挨打谁结算：在自己屏幕上躲开了就是躲开了）
   - 打怪：每个人在自己的客户端判定命中（打的是屏幕上看到的位置），队员把伤害和受击反应（浮空 / 击退 / 硬直）发给主机，主机扣血并做受击反应
   - 队友：各自 20Hz 广播自己的位置 / 动作 / 血量；别人那边用“影子”显示（同样的职业模型和外观），出招时影子重放同一个技能（只有特效，不造成伤害）
   - 掉落、经验、翻牌：主机广播击杀事件，每个人在自己的客户端各拿各的（rollDrop / 金币 / 经验 / 任务计数）
   - 断线：队员掉线 → 宽限期后离队（主机继续）；队长掉线超时 → 房间关闭，队员回城（奖励保留）
   ===================================================================== */
const COOP_HP = [1, 1, 1.6, 2.2, 2.8];          // 怪物血量倍率（按人数，可调）
const COOP_SNAP_MS = 50;                        // 快照 / 自身状态发送间隔（20Hz）
const COOP_INTERP = 100;                        // 傀儡 / 影子的插值延迟（毫秒）
// 队员本地预测（打中傀儡后按单机规则跑浮空 / 倒地）：每次命中把预测上限往后推 PRED_EXT 毫秒（盖得住最后一下之后的下落 + 倒地 + 起身），
// 一套连招从第一下算总共最多 PRED_CAP 毫秒（刷图没有浮空时限，满连到二级保护落地约 10~11 秒）。以前第一下就定死 4 秒、之后不延长，长连段会被拉回主机的状态
const COOP_PRED_EXT = 4000, COOP_PRED_CAP = 20000;
const COOP_LAND_GRACE = 0.25;   // 主机收到“队员看到还在空中”的命中时，怪在主机上刚落地不到这么久（秒）：按空中受击处理一次（延迟造成的落地先后差）
const COOP_ST = ['idle', 'walk', 'run', 'jump', 'act', 'hit', 'air', 'down', 'getup', 'held', 'dead'];
// 这次进图是不是团本节点：团本图也能从野外的门进（练习 / 剧情），那种照常扣疲劳
function coopRaidEntry(def) { const C = typeof raidNet !== 'undefined' && raidNet.ctx; return !!(def.raid && C && !C.started && !C.done && C.dg === def.id); }
const coop = {
  role: null, room: null, state: 'none', dg: null, def: null, diff: 0, hostId: 0, mates: new Map(), puppets: new Map(), spawnInfo: new Map(),
  nid: 0, spawnQ: [], dmgQ: [], hitQ: [], pendingRel: [], relLog: [], sq: 0, lastSq: 0, stats: { remoteHits: 0, sentHits: 0, snaps: 0, kills: 0, mateActs: 0, monActs: 0 }, lastSnap: 0, lastSelf: 0, prep: null, waitT: 0, hostLag: false, lagSince: 0, hostClk: {},
  lootMode: 'owner', lootS: null, lootOffers: new Map(), lootApplied: new Set(),
  active() { return !!this.role && (this.state === 'play' || this.state === 'prep' || this.state === 'load'); },
  isGuest() { return this.role === 'guest' && this.state !== 'none'; },
  me() { return net.user ? net.user.id : 0; },
  walletSnapshot() {
    let vault = 0;
    if (typeof bank !== 'undefined' && bank && typeof bank.load === 'function') { bank.load(); vault = Math.max(0, Math.floor(Number(bank.gold) || 0)); }
    return { gold: Math.max(0, Math.floor(Number(game.gold) || 0)), vault, cap: (typeof RAID_CORE !== 'undefined' && RAID_CORE.AUCTION_GOLD_CAP) || 2_000_000_000 };
  },
  applyAuctionEffect(e) {
    if (!e || String(e.uid) !== String(this.me())) return;
    const k = `${e.offer || ''}:${e.kind}:${e.amount || 0}:${e.mail && e.mail.at || ''}`;
    if (this.lootApplied.has(k)) return;
    this.lootApplied.add(k);
    if (e.wallet) {
      game.gold = Math.max(0, Math.floor(Number(e.wallet.gold) || 0));
      if (typeof bank !== 'undefined' && bank && typeof bank.load === 'function') { bank.load(); bank.gold = Math.max(0, Math.floor(Number(e.wallet.vault) || 0)); bank.write(); }
    }
    if (e.mail && typeof save !== 'undefined' && save && save.data) {
      const M = save.data.coopAuctionMail || (save.data.coopAuctionMail = []), sig = JSON.stringify([e.offer, e.mail.kind, e.mail.amount, e.mail.at]);
      if (!M.some(x => x.sig === sig)) M.push({ sig, ...e.mail, claimed: false });
    }
    if (typeof save !== 'undefined' && save && save.data && save.live && typeof save.write === 'function') save.write();
  },
  applyAuctionEffects(list) { for (const e of list || []) this.applyAuctionEffect(e); },
  auctionMailPending() {
    const M = typeof save !== 'undefined' && save && save.data && save.data.coopAuctionMail;
    return Array.isArray(M) ? M.filter(x => x && !x.claimed) : [];
  },
  claimAuctionMail(sig) {
    const M = typeof save !== 'undefined' && save && save.data && save.data.coopAuctionMail;
    if (!Array.isArray(M)) return false;
    const m = M.find(x => x && !x.claimed && (sig == null || x.sig === sig));
    if (!m) return false;
    if (m.kind === 'gold') {
      const n = Math.max(0, Math.floor(Number(m.amount) || 0)), cap = this.walletSnapshot().cap;
      if (!n) { m.claimed = true; }
      else if (game.gold + n > cap) { toastMsg(`金币携带上限不足（需要 ${n.toLocaleString('en-US')} G）`, '#ffb08a'); return false; }
      else { game.gold += n; m.claimed = true; }
    } else if (m.kind === 'item' && m.item) {
      const it = typeof makeItem === 'function' && m.item.key ? makeItem(m.item.key, m.item.n || 1, m.item) : m.item;
      if (!it || typeof inv === 'undefined' || !inv || typeof inv.add !== 'function' || !inv.add(it)) {
        toastMsg('背包空间不足，暂时不能领取竞拍邮件', '#ffb08a'); return false;
      }
      m.claimed = true;
    } else return false;
    if (m.claimed) {
      if (typeof save.write === 'function') save.write();
      toastMsg(m.kind === 'item' ? `已领取竞拍物品：${m.item && (m.item.name || m.item.key)}` : `已领取竞拍邮件：${Number(m.amount || 0).toLocaleString('en-US')} G`, '#ffe8a8', 'log');
      bus.emit('coopAuctionMail', m);
      menus.refresh('party');
      return true;
    }
    return false;
  },
  claimAllAuctionMail() {
    let n = 0;
    for (const m of this.auctionMailPending().slice()) if (this.claimAuctionMail(m.sig)) n++;
    return n;
  },
  deliverAuctionItem(d) {
    if (!d || !d.item || String(d.winner) !== String(this.me())) return;
    const sig = `${d.id}:item:${this.me()}`;
    if (this.lootApplied.has(sig)) return;
    this.lootApplied.add(sig);
    if (typeof save !== 'undefined' && save && save.data) {
      const M = save.data.coopAuctionMail || (save.data.coopAuctionMail = []);
      if (!M.some(x => x.sig === sig)) M.push({ sig, kind: 'item', item: d.item, offer: d.id, claimed: false });
      if (save.live && typeof save.write === 'function') save.write();
    }
    toastMsg(`竞拍物品已进入邮件，请在队伍窗口领取：${d.item.name || d.item.key}`, '#ffe8a8', 'log');
  },
  setLootMode(mode) {
    mode = mode === 'free' ? 'owner' : mode;
    if (!['owner', 'leader', 'random', 'auction'].includes(mode)) return false;
    if (this.state !== 'none' && this.role !== 'host') return false;
    this.lootMode = mode;
    if (this.role === 'host' && this.lootS) { const r = RAID_CORE.setLootMode(this.lootS, this.me(), mode); if (!r.ok) return false; this.send({ k: 'lootMode', mode }, 'all'); }
    return true;
  },
  lootMembers() { return this.lootS ? this.lootS.members.filter(m => !m.left && m.online).map(m => m.uid) : [this.me()]; },
  offerLoot(item, source, pos) {
    if (this.role !== 'host' || !this.lootS || !item) return null;
    const out = RAID_CORE.lootOffer(this.lootS, item, source, Date.now()); if (!out.ok) return null;
    const O = out.offer; this.lootOffers.set(O.id, O);
    const payload = { id: O.id, item: O.item, mode: O.mode, status: O.status, winner: O.winner, source: O.source, minBid: O.minBid, bids: O.bids, delivery: O.delivery,
      x: Math.round(pos && pos.x || game.player.x), y: Math.round(pos && pos.y || game.player.y) };
    this.send({ k: 'loot', ...payload }, 'all');
    if (O.status === 'pending') menus.show('loot', O);
    else this.receiveLoot(payload);
    // 原始掉落只由分配窗口消费；否则获奖者会同时看到地面装备和分配结果两份。
    if (pos) { const i = drops.indexOf(pos); if (i >= 0) drops.splice(i, 1); }
    return O;
  },
  assignLoot(id, to) {
    if (this.role !== 'host' || !this.lootS) return false;
    const out = RAID_CORE.lootAssign(this.lootS, this.me(), id, to, Date.now()); if (!out.ok) { toastMsg(out.text, '#ffb08a'); return false; }
    const O = out.offer, p = { id: O.id, item: O.item, mode: O.mode, status: O.status, winner: O.winner, source: O.source, minBid: O.minBid, bids: O.bids, delivery: O.delivery, x: game.player.x, y: game.player.y };
    this.lootOffers.set(O.id, O); this.send({ k: 'loot', ...p }, 'all');
    if (O.winner === this.me()) this.receiveLoot(p); else menus.close('loot');
    return true;
  },
  receiveLoot(d) {
    if (!d || !d.id || !d.item) return;
    this.lootOffers.set(d.id, d);
    this.applyAuctionEffects(d.effects);
    if (d.status === 'pending') { menus.show('loot', d); return; }
    if (d.status === 'destroyed') { menus.close('loot'); toastMsg('无人出价，竞拍物品已销毁', '#c8b8a0', 'log'); return; }
    if (d.winner !== this.me()) { menus.close('loot'); return; }
    if (d.delivery === 'mail') { this.deliverAuctionItem(d); menus.close('loot'); return; }
    const it = typeof makeItem === 'function' && d.item.key ? makeItem(d.item.key, d.item.n || 1, d.item) : d.item;
    if (!it) return;
    spawnDrop({ kind: 'item', item: it, x: d.x || game.player.x, y: d.y || game.player.y, z: 30, lootId: d.id, owner: this.me() });
    menus.close('loot');
    toastMsg(`队伍分配：${it.name || d.item.key}`, '#ffe8a8', 'log');
  },
  bidLoot(id, amount, source) {
    if (!id || !(amount > 0)) return false;
    if (this.role === 'host') return this._bidLoot(this.me(), id, amount, { source });
    this.send({ k: 'lootBid', id, amount: Math.floor(amount), source: source || 'auto', wallet: this.walletSnapshot() }); return true;
  },
  _bidLoot(uid, id, amount, opt) {
    const out = RAID_CORE.lootBid(this.lootS, uid, id, amount, Date.now(), opt);
    if (!out.ok) {
      if (String(uid) === String(this.me())) toastMsg(out.text, '#ffb08a');
      else this.send({ k: 'lootBidResult', ok: false, id, code: out.code, text: out.text }, uid);
      return false;
    }
    const O = this.lootS.loot.offers[id]; this.lootOffers.set(id, O);
    const payload = { id, uid, amount, bids: out.bids, current: out.current, effects: out.effects || [], minBid: O.minBid };
    this.send({ k: 'lootBid', ...payload }, 'all'); this.applyAuctionEffects(out.effects);
    if (menus.isOpen('loot')) menus.refresh('loot', O); return true;
  },
  resolveLoot(id) {
    if (this.role !== 'host' || !this.lootS) return false;
    const out = RAID_CORE.lootResolve(this.lootS, id, Date.now()); if (!out.ok) return false;
    const O = out.offer, p = { id: O.id, item: O.item, mode: O.mode, status: O.status, winner: O.winner, source: O.source, minBid: O.minBid, bids: O.bids, price: O.price, fee: O.fee, pool: O.pool, settlement: O.settlement, delivery: O.delivery, effects: out.effects || [], x: game.player.x, y: game.player.y };
    this.lootOffers.set(O.id, O); this.send({ k: 'loot', ...p }, 'all'); this.receiveLoot(p);
    for (let i = drops.length - 1; i >= 0; i--) if (drops[i].lootId === id) drops.splice(i, 1);
    return true;
  },
  // 主机的关键事件（生成 / 击杀 / 换房间 / 清房）在断线期间先排队，重连后补发，免得队员漏掉奖励或卡在旧房间
  send(d, to) {
    if (this.role === 'host' && COOP_LOGGED.has(d.k) && to === undefined) { d.sq = ++this.sq; this.relLog.push(d); if (this.relLog.length > 600) this.relLog.splice(0, 200); }
    const m = to === undefined ? { t: 'r', d } : { t: 'r', d, to };
    if (net.send(m)) return true;
    if (this.role === 'host' && COOP_RELIABLE.has(d.k) && this.pendingRel.length < 500) this.pendingRel.push(m);
    return false;
  },
  flushPending() { const L = this.pendingRel; this.pendingRel = []; for (const m of L) net.send(m); },
  // 断线重连后让队员对齐：当前房间、清过的房间、当前房间里还活着的怪
  sendSync(to) {
    const dg = this.dg; if (!dg || this.role !== 'host') return;
    const rows = dg.transition ? [] : ents.filter(m => m.nid && !m.dead && m.team === 'e').map(m => this.spawnRow(m));
    const R = dg.transition ? dg.transition.room : dg.room;   // 正在换房间：直接告诉目标房间（怪物随后的生成事件会补上）
    this.send({ k: 'sync', gx: R.gx, gy: R.gy, cl: dg.layout.rooms.filter(r => r.cleared).map(r => r.gx + ',' + r.gy), vi: dg.layout.rooms.filter(r => r.visited).map(r => r.gx + ',' + r.gy), l: rows }, to);
  },
  // 队员重连后：把错过的生成 / 击杀补上（奖励不丢），再对齐房间
  onResync(uid, last) {
    const miss = this.relLog.filter(d => d.sq > last && (d.k === 'spawn' || d.k === 'kill'));
    if (miss.length) this.send({ k: 'replay', l: miss }, uid);
    this.sendSync(uid);
  },
  onReplay(d) {
    // 不按 lastSq 跳过：重连后新事件可能比补发先到（lastSq 已经跳过去了）；生成 / 击杀本身是幂等的（击杀奖励只发一次）
    for (const e of d.l) { if (e.k === 'spawn') this.onSpawn(e, true); else if (e.k === 'kill') this.onKill(e); }
  },
  onSync(d) {
    const dg = this.dg; if (!dg) return;
    for (const r of dg.layout.rooms) { const k = r.gx + ',' + r.gy; if (d.cl.includes(k)) r.cleared = true; if (d.vi.includes(k)) r.visited = true; }
    const here = dg.room.gx === d.gx && dg.room.gy === d.gy;
    for (const s of d.l) { s.rk = d.gx + ',' + d.gy; this.spawnInfo.set(s.id, s); }
    if (!here) { this.onRoom({ gx: d.gx, gy: d.gy, from: null }); return; }
    const alive = new Set(d.l.map(s => s.id));
    for (const [id, m] of this.puppets) if (!alive.has(id) && !m.dead) { const i = ents.indexOf(m); if (i >= 0) ents.splice(i, 1); this.puppets.delete(id); }
    for (const s of d.l) this.makePuppet(s);
    if (dg.room.cleared && !dg.doorsOpen) dg.onCleared(true);
  },
  rk(r = this.dg && this.dg.room) { return r ? r.gx + ',' + r.gy : ''; },
  /* ---------------- 进图 ---------------- */
  // 队长：从地下城门口开始
  // meta：附加到房间上的信息（团本一起进的节点：{ raid, node, run }，net/raid.js）；团本节点不耗疲劳（coopRaidEntry）
  lead(id, diff, meta) {
    const def = DUNGEONS[id]; if (!def) return false;
    save.daily();
    if (!coopRaidEntry(def) && save.data.fatigue < def.rooms) { toastMsg(`疲劳值不足：${def.name} 至少需要 ${def.rooms} 点疲劳`, '#ff6a6a'); sfx.error(); return false; }
    const cost = coopEntryCost(() => typeof def.beforeEnter === 'function' ? def.beforeEnter(diff) : true);
    if (cost === false) return false;
    const others = netParty.others().filter(m => m.online);
    if (meta && ['owner', 'leader', 'random', 'auction'].includes(meta.lootMode)) this.lootMode = meta.lootMode;
    this.reset(); this.entryCost = cost; this.role = 'host'; this.state = 'prep'; this.def = def; this.diff = diff; this.hostId = this.me();
    const seed = (Math.random() * 1e9) | 0, tmp = genLayout(def, seed);
    this.prep = { id, diff, seed, rs: tmp.rooms.map(() => (Math.random() * 1e9) | 0), resp: new Map(), mem: others.map(m => m.id), wallets: { [this.me()]: this.walletSnapshot() } };
    net.send({ t: 'room:open', kind: 'dungeon', meta: { ...meta, id, diff, lootMode: this.lootMode } });
    this.waitDialog();
    this.waitT = setTimeout(() => this.goNow(), 25000);
    // 服务端没有建好房间（例如刚好不再是队长 / 网络断了）：别一直卡在等待框
    this.roomT = setTimeout(() => { if (this.state === 'prep' && !this.room) this.abort('组队房间没有建好（网络不稳定，或者你已经不是队长），请再试一次'); }, 6000);
    return true;
  },
  waitDialog() {
    const P = this.prep; if (!P || this.role !== 'host') return;
    const names = id => { const m = netParty.p && netParty.p.members.find(x => x.id === id); return m ? (m.char ? m.char.name : m.name) : '?'; };
    const st = P.mem.map(id => { const r = P.resp.get(id); return `${escHtml(names(id))}：${r === undefined ? '加载中…' : r === true ? '<span style="color:#8aff9a">准备好了</span>' : `<span style="color:#ff9a7a">${escHtml(r)}</span>`}`; }).join('<br>');
    netAsk('coopwait', { title: `组队进入 · ${this.def.name}`, block: false, text: `等队友加载完一起进（最多等 25 秒）<br><br>${st}`, okText: '不等了，现在进', cancelText: '取消',
      ok: () => this.goNow(), cancel: () => { this.abort('队长取消了进图'); } });
  },
  // 收到队员的“准备好了 / 进不了”
  onResp(uid, ok, why, wallet) {
    const P = this.prep; if (!P || this.state !== 'prep') return;
    P.resp.set(uid, ok ? true : why || '进不了');
    if (ok && wallet && typeof wallet === 'object') P.wallets = P.wallets || {}, P.wallets[uid] = { gold: Math.max(0, Math.floor(Number(wallet.gold) || 0)), vault: Math.max(0, Math.floor(Number(wallet.vault) || 0)), cap: Math.max(1, Math.floor(Number(wallet.cap) || 2_000_000_000)) };
    if (!ok) chatSys(`${this.nameOf(uid)} 无法进入：${why}`);
    if (P.mem.every(id => P.resp.has(id)) && P.selfReady) this.goNow(); else if (menus.isOpen('nd_coopwait')) this.waitDialog();
  },
  goNow() {
    const P = this.prep; if (!P || this.state !== 'prep' || this.role !== 'host') return;
    if (!P.selfReady) { P.goWhenReady = true; return; }
    clearTimeout(this.waitT); if (menus.isOpen('nd_coopwait')) menus.close('nd_coopwait');
    const go = P.mem.filter(id => P.resp.get(id) === true);
    for (const id of P.mem) if (!go.includes(id)) this.send({ k: 'drop', why: P.resp.get(id) || '加载超时' }, id);
    if (!go.length) { toastMsg('没有队友能一起进，按单人进入', '#ffb08a'); this.entryCost = null; this.end('solo'); return withLoading(dungeonBundles(this.def), () => new Dungeon(this.def, this.diff).start()); }
    const n = go.length + 1, mul = COOP_HP[n] || 2.8;
    P.wallets = P.wallets || {}; P.wallets[this.me()] = this.walletSnapshot();
    this.send({ k: 'go', mem: [this.me(), ...go], mul, seed: P.seed, rs: P.rs, id: P.id, diff: P.diff, wallets: P.wallets });
    this.start({ seed: P.seed, roomSeeds: P.rs, hpMul: mul, wallets: P.wallets }, [this.me(), ...go]);
  },
  // 队员：收到队长的准备消息
  onPrep(d, from) {
    const def = DUNGEONS[d.id];
    const no = why => { this.send({ k: 'nope', why }); chatSys(`无法跟随队长进入地下城：${why}`); net.send({ t: 'room:leave' }); this.reset(); };
    if (!def) return no('没有这个地下城（请刷新页面更新版本）');
    if (['owner', 'leader', 'random', 'auction'].includes(d.lootMode)) this.lootMode = d.lootMode;
    if (game.scene !== 'town' || !game.player || !save.live || game.duel) return no(game.scene === 'dungeon' ? '正在别的地下城里' : '现在不在城镇里');
    save.daily();
    if (!coopRaidEntry(def) && save.data.fatigue < def.rooms) return no(`疲劳不足（需要 ${def.rooms}）`);
    const cost = coopEntryCost(() => typeof def.beforeEnter === 'function' ? def.beforeEnter(d.diff) : true);
    if (cost === false) return no('没有入场道具');
    if (d.boss && MON[d.boss.kind]) def.boss = { ...d.boss };   // 深渊领主等“进图时随机”的设定以队长为准（素材也按它加载）
    const room = this.room; this.reset(); this.room = room; this.entryCost = cost; this.role = 'guest'; this.state = 'load'; this.def = def; this.diff = d.diff; this.hostId = from;
    menus.closeAll(); input.clearAll();
    toastMsg(`队长带队进入 ${def.name}（${DIFFS[d.diff].name}）`, '#ffe8a8');
    this.gateLoc(def.id);
    withLoading(this.bundles(def), () => { if (this.state === 'load') this.send({ k: 'ready', wallet: this.walletSnapshot() }); });
  },
  // 回城时站在这个地下城的门口（和队长一样）
  gateLoc(id) {
    for (const sid in SCENES) { const g = SCENES[sid].gates.find(x => x.dungeon === id); if (g) { save.data.loc = { scene: sid, x: Math.round(g.x), y: 34 }; return; } }
  },
  bundles(def) {
    const list = [...dungeonBundles(def)];
    if (netParty.p) for (const m of netParty.p.members) if (m.char) { list.push('spr:' + m.char.cls); if (m.char.look && m.char.look.set) list.push(`spr:${m.char.cls}@${m.char.look.set}`); }
    return list;
  },
  // 全队开始（主机和队员都走这里）
  start(o, mem) {
    const guest = this.role === 'guest';
    this.entryCost = null;   // 真的进去了：入场道具不退
    this.state = 'play'; this.mem = mem;
    const wallets = o && o.wallets || {};
    this.lootS = { st: 'lobby', leader: mem[0], rs: (Math.random() * 0x7fffffff) | 0,
      members: mem.map(uid => { const w = wallets[uid] || wallets[String(uid)] || {}; return { uid, online: true, left: false, gold: w.gold, vaultGold: w.vault, goldCap: w.cap }; }),
      loot: { mode: this.lootMode, seq: 0, offers: {}, history: [], wallets } };
    RAID_CORE.setLootMode(this.lootS, mem[0], this.lootMode); this.lootS.st = 'routes';
    game.maxCombo = 0; game.combo = 0;
    const lvOf = uid => { const m = netParty.p && netParty.p.members.find(x => x.id === uid); return m && m.char && m.char.lvl || game.lvl; };
    const dg = new Dungeon(this.def, this.diff, { ...o, guest, lvl: Math.min(game.lvl, ...mem.filter(id => id !== this.me()).map(lvOf)) });   // 怪物等级跟着队里等级最低的人走
    this.dg = dg;
    this.hookDungeon(dg);
    dg.start();
    this.baseAttackers = game.maxAttackers; game.maxAttackers = 2 + mem.length - 1;
    for (const uid of mem) if (uid !== this.me()) this.addMate(uid);
    this.hookPlayer(game.player);
    chatSys(`组队进入 ${this.def.name}：${mem.map(id => this.nameOf(id)).join('、')}（怪物血量 ×${o.hpMul}）`);
    bus.emit('coopStart', { role: this.role, n: mem.length });
  },
  /* ---------------- 地下城钩子 ---------------- */
  hookDungeon(dg) {
    const C = this;
    if (this.role === 'host') {
      const go0 = dg.go.bind(dg);
      dg.go = function (dir) { const next = this.room.doors[dir]; go0(dir); if (this.transition && this.transition.room === next) C.send({ k: 'room', gx: next.gx, gy: next.gy, from: this.transition.from }); };
      const onCleared0 = dg.onCleared.bind(dg);
      dg.onCleared = function (silent) { onCleared0(silent); if (!silent) C.send({ k: 'clear', rk: C.rk() }); };
      const onKill0 = dg.onKill.bind(dg);
      dg.onKill = function (t, a) {
        if (t.nid) C.flushSpawns();
        const source = a && a.uid ? a.uid : a === game.player ? C.me() : C.me();
        if (t.nid) C.send({ k: 'kill', id: t.nid, a: source, ld: Math.round(t.lastDmg || 0), b: t.boss ? 1 : 0, ...(t.noLoot ? { nl: 1 } : {}), ...(t.mtKid || t.msOver ? { kid: 1 } : {}) });   // nl / kid：分裂、召来的衍生怪，队员那边也不给经验金币
        const n0 = drops.length; onKill0(t, a);
        // 主机是掉落权威：队员只重放经验 / 金币 / 领主结算，装备通过 loot 消息按策略分给唯一收件人。
        if (C.lootS && C.state === 'play') for (const d of drops.slice(n0)) if (d.kind === 'item' && d.item) C.offerLoot(d.item, source, d);
      };
    } else {
      dg.go = dir => { if (!this.doorAsk || performance.now() - this.doorAsk > 800) { this.doorAsk = performance.now(); this.send({ k: 'door', dir }); } };
    }
    const fin0 = dg.finish.bind(dg);
    dg.finish = function () { fin0(); C.state = 'result'; };
    const fail0 = dg.fail.bind(dg);
    dg.fail = function () { C.end(C.role === 'host' ? 'host-dead' : 'dead'); fail0(); };
  },
  // 本地玩家：出招时广播给队友（队友那边的影子重放同一个动作）
  hookPlayer(p) {
    const C = this;
    p.doAct = function (def, extra) {
      const prev = this.act;
      Ent.prototype.doAct.call(this, def, extra);
      if (C.state === 'play') C.onLocalAct(this, def, extra, prev);
    };
  },
  unhookPlayer(p) { if (p && Object.prototype.hasOwnProperty.call(p, 'doAct')) delete p.doAct; },
  onLocalAct(p, def, extra, prev) {
    const m = { k: 'a', f: p.face }; if (extra && extra.viaCancel) m.vc = 1; if (extra && extra.escape && !prev) m.es = 1;   // 取消残影：vc 技能收招接普攻、es 受击中后跳脱身
    if (extra && extra.skill) { m.s = extra.skill; m.lv = extra.lv || 1; if (prev && prev.skill === extra.skill && prev.follow) m.fo = 1; if (typeof extra.speed === 'number') m.sp = +extra.speed.toFixed(2); if (p.act && p.act.evo) m.ev = p.act.evo.f.k; if (def.rk) { m.rk = +def.name.slice(2); m.arc = arcanaLv(p); } if (def.rk || extra.speed === 'aspd') m.sp = +aspdOf(p).toFixed(2); }   // rk / arc：里鬼第几刀、武器奥义等级（短剑剑气、巨剑蓄力）
    else if (def === BACKSTEP || (p.acts && def === p.acts.back)) m.b = 'back';
    else { if (def.speed === 'aspd') m.sp = +aspdOf(p).toFixed(2);
      let key = null; if (p.acts) for (const k in p.acts) if (p.acts[k] === def) { key = k; break; } if (key) { m.b = key; if (!CLASSES[p.cls].acts[key]) { m.c = def.clip || def.name; m.du = +(def.dur || 0.5).toFixed(2); } } else { m.c = def.clip || def.name; m.du = +(def.dur || 0.5).toFixed(2); } }
    if (m.b || m.rk) { m.w = wtypeOf(p) || null; if (p.cls === 'priest' && p.acts === piFistActs(p)) m.pi = 1; }   // w：武器（普攻节奏跟武器走）；pi：蓝拳插着巨兵，用拳击那一套
    this.send(m, 'all');
  },
  /* ---------------- 队友影子 ---------------- */
  addMate(uid) {
    const info = netParty.p && netParty.p.members.find(m => m.id === uid), ch = info && info.char || { cls: 'sword', name: this.nameOf(uid), lvl: 1 };
    const cls = CLASSES[ch.cls] && SPR_DATA[ch.cls] ? ch.cls : 'sword';
    const g = makePlayer(cls, { team: 'p', kit: { bar: [], lv: {}, job: ch.job || null, wtype: null }, name: ch.name || this.nameOf(uid), pad: new Pad() });
    g.ghost = true; g.uid = uid; g.control = null; g.netBuf = []; g.netClip = 'idle'; g.netT = 0; g.lvl = ch.lvl || 1; g.char = ch;
    g.hp = g.hpMax = 1000; g.mp = g.mpMax = 1000; g.mpFrac = 1;
    g.update = coopGhostUpdate; g.draw = coopGhostDraw; g.drawShadow = function (c) { if (!this.away) Ent.prototype.drawShadow.call(this, c); };
    if (typeof avatarSetLook === 'function' && ch.look) avatarSetLook(g.model, ch.look);
    if (typeof cashAttach === 'function' && ch.look) { try { cashAttach(g, ch.look.cash || null); } catch (e) { /* 商城外观可选 */ } }
    const p = game.player; g.x = p.x - 40 * (this.mates.size + 1); g.y = p.y; g.away = false;
    this.mates.set(uid, g); ents.push(g);
    return g;
  },
  removeMate(uid, why) {
    const g = this.mates.get(uid); if (!g) return;
    this.mates.delete(uid); const i = ents.indexOf(g); if (i >= 0) ents.splice(i, 1);
    for (const m of ents) if (m.tgt === g) m.tgt = null;
    if (why) chatSys(`${this.nameOf(uid)} ${why}`);
  },
  nameOf(uid) { if (uid === this.me()) return net.user.name; const m = netParty.p && netParty.p.members.find(x => x.id === uid); return m ? (m.char ? m.char.name : m.name) : '队友'; },
  /* ---------------- 主机：怪物 ---------------- */
  // 主机上生成的怪物：编号、广播、换目标（game.player 在怪物 AI / 动作期间临时换成它的目标）
  hostMonster(m) {
    m.nid = ++this.nid; m.nrk = this.rk(); this.puppets.set(m.nid, m);
    const C = this, upd = m.update;
    // AI：每次都先在全队活着的人里选目标，AI 执行期间 game.player 临时换成目标。
    // 用访问器包住 control：生成之后再换 AI 的怪（龙之雕像 m.control = skyStatueAI 等）也照样走这一层，不会只盯着队长
    // 想在原 AI 外面再包一层的代码要读 m.aiInner：读 m.control 拿到的是这层包装，包进新 AI 里会“包装 → 新 AI → 包装”无限递归（深渊领主踩过）
    let ctl = m.control;
    // game.realPlayer：AI 执行期间 game.player 换成了目标，机制里要按“本机玩家”算的（属性法阵）读 msSelf()
    const wrapped = function (e, dt) { const P = game.player, R = game.realPlayer, tg = C.pickTarget(e); if (tg) { game.realPlayer = R || P; game.player = tg; } try { if (ctl) ctl(e, dt); } finally { game.player = P; game.realPlayer = R; } };
    Object.defineProperty(m, 'control', { configurable: true, enumerable: true, get() { return ctl ? wrapped : null; }, set(f) { ctl = f; } });
    Object.defineProperty(m, 'aiInner', { configurable: true, get() { return ctl; } });
    m.update = function (dt) { const P = game.player, R = game.realPlayer, tg = this.tgt && !this.tgt.dead ? this.tgt : null; if (tg) { game.realPlayer = R || P; game.player = tg; } try { (upd || Ent.prototype.update).call(this, dt); } finally { game.player = P; game.realPlayer = R; } };
    m.doAct = function (def, extra) { Ent.prototype.doAct.call(this, def, extra); this.actSeq = (this.actSeq || 0) + 1; C.monAct(this, def); };
    this.spawnQ.push(this.spawnRow(m));
  },
  spawnRow(m) { m._sent = m.hpMax + '|' + m.name + '|' + (m.scale || 1) + '|' + Math.round(m.atk); return { id: m.nid, rk: this.rk(), kind: m.kind, lvl: m.lvl, boss: m.boss ? 1 : 0, elite: m.elite ? 1 : 0, hp: Math.round(m.hp), hpMax: Math.round(m.hpMax), atk: Math.round(m.atk), def: Math.round(m.def), exp: m.exp, u: m.lvUp || 0, sc: +(m.scale || 1).toFixed(3), x: Math.round(m.x), y: Math.round(m.y), z: Math.round(m.z), f: m.face, name: m.name }; },
  pickTarget(m) {
    const now = game.t, cur = m.tgt;
    const ok = e => e && !e.dead && e.hp > 0 && !e.away && !e.lag && !(e.ghost && !net.connected);   // 自己断线期间队友的影子是旧的，不当目标
    if (ok(cur) && now - (m.tgtT || 0) < 2.2) return cur;
    const list = [game.player, ...this.mates.values()].filter(ok);
    if (!list.length) return cur && !cur.dead ? cur : game.player;
    // 队友用最新收到的位置（插值显示的位置慢 100ms，按它算距离会让怪总是先找队长）；已经被别的怪盯上的人稍微减分，怪物会分散到全队
    const busy = new Map(); for (const e of ents) if (e !== m && e.tgt && e.team === 'e' && !e.dead) busy.set(e.tgt, (busy.get(e.tgt) || 0) + 1);
    let best = list[0], bd = 1e9;
    for (const e of list) {
      const L = e.netBuf && e.netBuf[e.netBuf.length - 1], x = L ? L.x : e.x, y = L ? L.y : e.y;
      const d = Math.abs(x - m.x) + Math.abs(y - m.y) * 1.5 + (e === cur ? -60 : 0) + (busy.get(e) || 0) * 70 + rnd(0, 60);
      if (d < bd) { bd = d; best = e; }
    }
    m.tgt = best; m.tgtT = now;
    return best;
  },
  monAct(m, def) {
    if (!m.nid || this.state !== 'play') return;
    this.flushSpawns();   // 刚生成就出招的怪（召唤物）：生成信息要先到，不然队员那边找不到傀儡、这一招丢掉
    const D = m.def_, MA = D && D.msAll && def.msIdx !== undefined ? D.msAll[def.msIdx] : null, mi = MA && MA.act.onStart === def.onStart ? def.msIdx : undefined;   // 区域怪编译过的招式：按编号发（连招的每一步 / 反击也在内）
    // 手写招式表的招式：monsterAI / msStart 出招时带着序号 aIdx（同片段同时长的两招不会认错，例：罪恶之眼的追踪光柱和激光都是 cast / 1.8 秒）；
    // 别的地方直接 doAct 的（没有 aIdx）才按“片段 + 时长”找
    const i = D && D.attacks ? (mi !== undefined ? D.attacks.indexOf(MA) : def.aIdx !== undefined && D.attacks[def.aIdx] ? def.aIdx : D.attacks.findIndex(A => A.clip === def.clip && A.act.dur === def.dur)) : -1;
    const tg = m.tgt && m.tgt.uid ? m.tgt.uid : this.me();
    // 自带 AI 的怪（龙之雕像等）的招式不在招式表里：告诉队员是哪个 AI 函数，队员那边用同一个函数现场出招（事件、投射物都一样）；外面又包了一层的（深渊领主）按 aiBase 往里找
    let f = i < 0 && mi === undefined && def.msPhase === undefined ? m.aiInner : null; while (f && f.aiBase) f = f.aiBase;
    const ai = f && f !== monsterAI && f.name && typeof globalThis[f.name] === 'function' ? f.name : undefined;
    this.send({ k: 'ma', id: m.nid, i, mi, ph: def.msPhase, ai, c: def.clip || def.name, nm: def.name, du: +Math.min(999, def.dur || 1).toFixed(2), sa: def.superArmor === true ? 1 : 0, f: m.face, tg, sq: m.actSeq, x: Math.round(m.x), y: Math.round(m.y) });
  },
  // 队员打中了怪（队员客户端算好的伤害和受击反应）→ 主机扣血、做受击反应
  remoteHit(uid, r) {
    const m = this.puppets.get(r.id), g = this.mates.get(uid);
    // 主机上长期无敌的机关（路障 / 召唤柱 / 罪恶之眼 / 深渊门锁，invul = 1e9）：队员那边的傀儡看着能打，伤害不算
    if (!m || m.dead || !g || !ents.includes(m) || m.invul > 5) { const S = this.stats; S.hitDrop = S.hitDrop || {}; const k = !m ? 'none' : m.dead ? 'dead' : !g ? 'nomate' : m.invul > 5 ? 'invul' : 'gone'; S.hitDrop[k] = (S.hitDrop[k] || 0) + 1; return; }
    const em = typeof msElemMulFor === 'function' && m.msMul && m.msMul.element ? msElemMulFor(m, g) / m.msMul.element : 1;   // 属性法阵：按队员自己站的位置算（m.msMul.element 是主机本人的）
    const h = coopCleanHit(r.h), tm = clamp(+r.tm || 1, 0.05, 20), dmg = clamp(Math.round((+r.dmg || 0) * coopTakenMul(m) * em / tm), 1, 5e7); this.stats.remoteHits++;
    rrStruck(m);
    m.hp -= dmg; m.lastDmg = dmg; m.lastHitBy = g;
    const c = m.cmb; c.hits++; c.dmg += dmg; if (m.st === 'air' || m.z > 2) c.airDmg += dmg; if (m.st === 'down') c.downDmg += dmg;
    addNumber(dmg, m.x, m.y, m.z, { crit: !!r.cr, top: numTop(m) });
    m.flash = FEEL.flash; { const [hs, ex] = hitStopOf(m, h, !!r.cr, !!r.co, false); m.hitstop = Math.max(m.hitstop, hs + 0.01 + ex); }
    this.dmgQ.push([m.nid, dmg, r.cr ? 1 : 0, uid]);
    if (m.onDamaged) { try { m.onDamaged(m, g, dmg, !!r.cr, h); } catch (e) { console.error(e); } }
    if (m.hp <= 0) { m.hp = 0; killEnt(m, g, h); return; }
    // 队员那边命中时怪还在空中、主机这边刚落地（网络延迟造成的先后差）：按空中受击处理一次，别把队员的托空命中丢掉（二级保护强制落地的不算）
    if (m.st === 'down' && !h.downHit && +r.tz > 2 && m.stT < COOP_LAND_GRACE && !m.invul && !(m.js && m.js.lv >= 2)) { m.z = Math.min(clamp(+r.tz, 3, 60), 12); m.setState('air'); m.vz = 0; this.stats.landGrace = (this.stats.landGrace || 0) + 1; }
    if (m.invul > 0 || (m.st === 'down' && !h.downHit)) return;
    const P = game.player; game.player = g;
    try { react(g, m, h, { x: +r.x || g.x, y: m.y, z: +r.z || 0, face: r.f < 0 ? -1 : 1 }, !!r.co, false, h.ik ? uid + ':' + h.ik : null); } finally { game.player = P; }
    feelStruck(g, m, { dir: r.f < 0 ? -1 : 1, heavy: !!h.heavy, crit: !!r.cr, launch: !!h.launch, spike: !!h.spike, shake: h.shake });
    if (m.onHurt) { try { m.onHurt(g, h); } catch (e) { /* */ } }
  },
  // 队员抓住 / 放开了怪：主机把怪挂到这个队员的影子上（被抓状态照样同步给其他人）；抓取规则（领主、体重、刚被抓过、倒地）在主机上再判一次
  remoteGrab(uid, r) {
    const m = this.puppets.get(r.id), g = this.mates.get(uid);
    if (!m || m.dead || !g || !ents.includes(m)) return;
    if (r.g === 2) {   // 投掷：从主机上怪现在的位置飞到队员算好的落点（伤害 / 撞人 / 落地伤害都由队员的命中包结算，这里只飞）
      if (m.heldBy) releaseHeld(m);
      const R = game.room, x1 = clamp(+r.x1 || m.x, R ? R.x0 + m.w : -1e9, R ? R.x1 - m.w : 1e9);
      _coopThrowArc(g, m, { dx: 0, dir: r.dir < 0 ? -1 : 1, h: clamp(+r.h || 90, 0, 400), dur: clamp(+r.du || 0.45, 0.05, 3), other: false, hit: false });
      if (m.thrown) { m.thrown.x1 = x1; m.thrown.y1 = clamp(+r.y1 || m.y, 4, DEPTH - 4); }
      this.stats.throws = (this.stats.throws || 0) + 1; return;
    }
    if (r.g) {
      const h = { grabBoss: !!r.bw, grabMaxW: clamp(+r.mw || 2.2, 0.5, 9), grabDown: !!r.gd, grabMax: clamp(Math.round(+r.gm || 1), 1, 8) };
      if (m.heldBy === g) return;
      if (m.heldBy || !canGrab(g, m, h)) {
        const S = this.stats; S.grabRej = S.grabRej || []; if (S.grabRej.length < 20) S.grabRej.push({ id: m.nid, st: m.st, held: !!m.heldBy, prot: +(m.grabProt || 0).toFixed(2), noGrab: !!m.noGrab, boss: !!m.boss, w: m.weight });
        this.send({ k: 'gbx', id: m.nid }, uid); return;
      }
      if (g.grabbed && g.grabbed !== m && !(h.grabMax > 1 && grabsOf(g).length < h.grabMax)) dropGrab(g);   // 单抓：换目标；多抓：追加到 grabMore
      startGrab(g, m, h); this.stats.grabs = (this.stats.grabs || 0) + 1;
    } else if (m.heldBy === g) releaseHeld(m);
  },
  snapshot() {
    const rows = [];
    for (const m of ents) {
      if (!m.nid || m.dead || m.team !== 'e') continue;
      if (m._sent !== m.hpMax + '|' + m.name + '|' + (m.scale || 1) + '|' + Math.round(m.atk)) this.spawnQ.push(this.spawnRow(m));   // 血量上限 / 名字 / 体型 / 攻击力变了（深渊领主降临、狂暴等）：重发一次生成信息
      const x = m.kind === 'rrLamp' || m.mtSeen || m.rrMark || m.rrShell || m.mtShield || m.champ ? [m.mtSeen ? 1 : 0, m.mtOff ? 0 : 1, m.rrMark || 0, m.rrShell ? m.rrShell.n : 0, m.rrShell ? m.rrShell.max : 0, m.mtShield && !m.mtShield.up ? 1 : 0, champWire(m)] : null;   // 会持续的状态（现身 / 火盆 / 顺序标记 / 护壳 / 破盾 / 强化怪）：事件漏了（重连、转场）靠它补上
      rows.push([m.nid, Math.round(m.x), Math.round(m.y), Math.round(m.z), m.face < 0 ? -1 : 1, Math.max(0, COOP_ST.indexOf(m.st)), Math.max(0, Math.round(m.hp)), m.actSeq || 0, ...(x ? [x] : [])]);
    }
    const d = { k: 's', ts: Math.round(lastT), rk: this.rk(), m: rows };   // ts：这些位置是哪一帧的（发送方时钟），对方按它插值
    if (this.dmgQ.length) { d.d = this.dmgQ; this.dmgQ = []; }
    this.send(d);
  },
  flushSpawns() { if (!this.spawnQ.length) return; this.send({ k: 'spawn', rk: this.rk(), l: this.spawnQ }); this.spawnQ = []; },   // 击杀前也先调一次：刚生成就被秒的怪，生成信息必须先于击杀事件到达
  /* ---------------- 队员：怪物傀儡 ---------------- */
  onSpawn(d, replay) {
    for (const s of d.l) {
      s.rk = s.rk || d.rk; this.spawnInfo.set(s.id, s);
      const m = this.puppets.get(s.id); if (m && !m.dead) Object.assign(m, { hpMax: s.hpMax, name: s.name, scale: s.sc, lvl: s.lvl, atk: s.atk, exp: s.exp, boss: !!s.boss });   // 已有的傀儡：更新属性
    }
    if (!replay && this.dg && !this.dg.transition) for (const s of d.l) if (s.rk === this.rk()) this.makePuppet(s);
  },
  makePuppet(s) {
    if (this.puppets.has(s.id) || !MON[s.kind]) return;
    this.allowSpawn = true;
    let m; try { m = spawnMonster(s.kind, s.x, s.y, { lvl: s.lvl, boss: !!s.boss, elite: !!s.elite }); } finally { this.allowSpawn = false; }
    Object.assign(m, { nid: s.id, puppet: true, lvl: s.lvl, hp: s.hp, hpMax: s.hpMax, atk: s.atk, def: s.def, exp: s.exp, lvUp: s.u || 0, scale: s.sc, name: s.name, z: s.z, face: s.f, control: null, netBuf: [], netSt: 'idle', invul: 0 });
    m.update = coopPuppetUpdate;
    const od = m.onDamaged, C = this;
    // 本地打中傀儡：报给主机；怪物自带的受击效果（冰冻反击、毒雾、放电……）也在本地跑一遍，打到的是我自己（谁挨打谁结算）
    m.onDamaged = function (t, a, dmg, crit, h) { C.localHit(t, a, dmg, crit, h); if (od && a === game.player) { try { od(t, a, dmg, crit, h); } catch (e) { /* 表现用 */ } } };
    m.onHurt = null; m.onDeath = null;
    const need = typeof monBundles === 'function' ? monBundles([s.kind]).filter(b => !IMG[b.replace(/^spr:/, 'spr/') + '/idle']) : [];
    if (need.length) loadBundles(need).then(() => { if (!m.dead && MON[s.kind]) { const md = MON[s.kind].model(); if (md) m.model = md; } });   // 队长那边房间机关刷出来的怪（素材没预载）
    if (m.boss && this.dg) { const r = this.dg.room; if (r && r.type === 'boss' && !r.introDone) { r.introDone = true; bossIntro.start(this.dg, m); } this.dg.boss = m; game.lastTarget = m; game.lastTargetT = game.t; }
    this.puppets.set(s.id, m);
  },
  localHit(t, a, dmg, crit, h) {
    if (a !== game.player && !(a && a.owner === game.player)) return;
    t.hp = Math.max(1, t.hp);   // 傀儡不在本地死亡，等主机的击杀事件
    const now = performance.now();
    t.lockSt = now + Math.max(200, net.rtt + 100);
    // 本地预测：打中以后傀儡立刻按单机的受击规则动起来（浮空 / 弹地 / 倒地 / 起身），不等主机快照；恢复行动后再平滑回主机的位置
    if (!t.pred) {   // 新的一套：傀儡站着的话，上一套的连击统计 / 浮空会话清掉（傀儡不预测时不跑起身结束的清零，留着会让下一套一开始就进保护）
      t.predStart = now;
      if (t.st !== 'air' && t.st !== 'down' && t.st !== 'getup' && t.z <= 2) resetCmb(t);
    }
    t.predMax = Math.min((t.predStart || now) + COOP_PRED_CAP, Math.max(t.predMax || 0, now + COOP_PRED_EXT));   // 每下都延长（以前只在第一下定 4 秒）
    t.pred = now + 350 + Math.min(300, net.rtt || 60);
    const H = {}; for (const k of COOP_HIT_KEYS) if (h[k] !== undefined && h[k] !== null) H[k] = typeof h[k] === 'boolean' ? (h[k] ? 1 : 0) : h[k];
    if (h.grab) H.stun = Math.max(H.stun || 0, 0.6);
    if (t._jInst) H.ik = t._jInst % 2000 || 2000;   // 这一下属于哪一招（主机按招算倒地追击额度，engine/combat.js jugInst）
    const counter = isCounter(t); this.stats.sentHits++;
    const tz = t.st === 'air' || t.z > 2 ? Math.max(3, Math.round(t.z)) : 0;   // 我这边看到它还在空中（主机那边可能因为延迟已经落地）
    this.hitQ.push({ id: t.nid, dmg, cr: crit ? 1 : 0, co: counter ? 1 : 0, x: Math.round(a.x), z: Math.round(a.z || 0), f: a.face, h: H, tm: +coopTakenMul(t).toFixed(3), tz });   // 每 25ms 打包发一次
  },
  onSnap(d, recvT) {
    if (!this.dg || this.dg.transition) { this.misT = 0; return; }
    if (d.rk !== this.rk()) {   // 主机在别的房间（漏了换房间事件）：1.5 秒后自己跟过去，并要一次补发
      if (!this.misT) this.misT = recvT;
      else if (recvT - this.misT > 1500 && this.dg.state !== 'result') { this.misT = 0; const [gx, gy] = d.rk.split(',').map(Number); this.onRoom({ gx, gy, from: null }); this.send({ k: 'resync', last: this.lastSq }); }
      return;
    }
    this.misT = 0;
    this.stats.snaps++;
    const seen = new Set(), t = netClock(this.hostClk, d.ts, recvT, COOP_SNAP_MS);
    for (const r of d.m) {
      const [id, x, y, z, f, sti, hp, sq] = r; seen.add(id);
      let m = this.puppets.get(id);
      if (!m) { const s = this.spawnInfo.get(id); if (s && s.rk === d.rk) { this.makePuppet({ ...s, x, y, z, f, hp }); m = this.puppets.get(id); } if (!m) continue; }
      if (m.dead) continue;
      m.netBuf.push({ t, x, y, z, f }); if (m.netBuf.length > 20) m.netBuf.splice(0, m.netBuf.length - 20); m.seenT = recvT; m.netDelay = this.hostClk.delay;
      m.hp = hp; m.netSt = COOP_ST[sti] || 'idle'; m.netSq = sq; mtNetState(m, r[8]);
      if (m.act && m.netSt !== 'act' && sq >= (m.replaySq || 0)) { const a = m.act; m.act = null; if (a.onEnd) { const P = game.player; if (m.tgt) game.player = m.tgt; try { a.onEnd(m, true); } finally { game.player = P; } } }
      if (m.statue && m.statueLive && m.netSt !== 'act') { m.model = m.statueLive; m.statue = false; m.noGrab = false; m.statueLive = null; }
    }
    if (d.d) for (const [id, dmg, cr, uid] of d.d) { if (uid === this.me()) continue; const m = this.puppets.get(id); if (m && !m.dead) { addNumber(dmg, m.x, m.y, m.z, { crit: !!cr, top: numTop(m) }); m.flash = FEEL.flash; } }
  },
  onMonAct(d) {
    const m = this.puppets.get(d.id); if (!m || m.dead) return;
    // 我刚把它打飞 / 打倒（本地预测中）：主机那边这一招会被我的命中打断，不在空中 / 地上重播
    if (m.pred && (m.st === 'air' || m.st === 'down' || m.st === 'hit' || m.z > 2) && !d.sa) return;
    this.stats.monActs++; if (d.tg === this.me()) this.stats.monActsMe = (this.stats.monActsMe || 0) + 1; m.face = d.f; m.tgt = d.tg === this.me() ? game.player : (this.mates.get(d.tg) || game.player);
    if (d.c === 'idle' && d.nm === 'statue' && typeof skyMakeStatue === 'function') {   // 石像：用同一套表现（灰色石像，本地按最近的人苏醒）
      const live = m.model; skyMakeStatue(m); m.statueLive = live; m.replaySq = d.sq; return;
    }
    if (d.ph !== undefined && m.def_ && m.def_.msPhases && m.def_.msPhases[d.ph]) {   // 领主进阶段的咆哮：本地放同一个咆哮（震开的是自己）和台词；阶段机制只在主机上跑
      const P = game.player; game.player = m.tgt;
      try { msPhaseRoar(m, d.ph); } catch (e) { console.error('傀儡进阶段咆哮出错', e); } finally { game.player = P; }
      const E = m.def_.msPhases[d.ph].enter || {}; if (E.say) toastMsg(E.say, E.col || '#d8b0ff');
      m.msPhase = d.ph; m.replaySq = d.sq; m.lockSt = 0; return;
    }
    const MA = d.mi !== undefined && m.def_ && m.def_.msAll ? m.def_.msAll[d.mi] : null;
    if (!MA && d.i < 0 && d.ai && typeof globalThis[d.ai] === 'function' && /AI$/.test(d.ai)) {   // 自带 AI：让同一个 AI 函数在傀儡身上立刻出一招
      if (m.msQueue) m.msQueue.length = 0; m.msCounterNow = false;   // 连招后续 / 反击主机都会按编号单独发，本地重播留下的队列不能再放一遍
      const P = game.player; game.player = m.tgt;
      const was = m.act, aiCd = m.aiCd;
      try { if (m.act) { m.act = null; } m.setState('idle'); m.aiCd = 0; globalThis[d.ai](m, 1 / 60); } catch (e) { console.error('傀儡自带 AI 出招出错', e); } finally { game.player = P; }
      m.vx = m.vy = 0; if (aiCd !== undefined && m.act === was) m.aiCd = aiCd;
      if (m.act && m.act !== was) { m.replaySq = d.sq; m.lockSt = 0; return; }
    }
    const A = MA || (d.i >= 0 && m.def_ && m.def_.attacks ? m.def_.attacks[d.i] : null);
    const def = A ? { name: A.clip, clip: A.clip, ...A.act, hits: A.act.hits && A.act.hits.map(h => ({ ...h })) } : { name: d.c, clip: d.c, dur: d.du, superArmor: !!d.sa, noCounter: true };
    if (d.sa) def.superArmor = true;   // 强化怪亮招：同一招临时带霸体
    const P = game.player; game.player = m.tgt;
    try { Ent.prototype.doAct.call(m, def); } catch (e) { console.error('傀儡出招出错', e); m.act = null; }
    finally { game.player = P; }
    m.replaySq = d.sq; m.lockSt = 0;
    if (m.boss || m.elite || def.superArmor) warnMark(m, def.superArmor === true ? '#ff3a2a' : '#ffc02a');
  },
  onKill(d) {
    let m = this.puppets.get(d.id);
    if (!m) { const s = this.spawnInfo.get(d.id); if (!s || !MON[s.kind]) return; this.makePuppet(s); m = this.puppets.get(d.id); if (!m) return; }
    if (m._rewarded) return; m._rewarded = true; this.stats.kills++;
    m.lastDmg = d.ld || 0; if (d.nl) m.noLoot = true; if (d.kid) m.mtKid = true;
    if (m.mtBag && m.mtBag.amt) { spawnCoins(m, Math.round(m.mtBag.amt * 1.5)); m.mtBag.amt = 0; }   // 它偷的是我的钱：打倒了拿回来（mon_traits.js mtStealHit）
    if (d.b === 0) m.boss = false;   // 主机那边死的时候已经不算这张图的领主（深渊领主）：队员这边也不能按领主结算（不然会清场、直接出结算）
    const a = d.a === this.me() ? game.player : (this.mates.get(d.a) || game.player);
    if (!m.dead) { m.dead = true; m.setState('dead'); m.deadT = 0; m.act = null; m.vz = 0; }
    this.spawnInfo.delete(d.id);
    if (this.dg && this.dg.state !== 'failed') {
      // 客户端不再自行滚装备；否则每个队员都会得到一份，无法实现队长 / 随机 / 竞拍。
      const old = globalThis.rollDrop;
      if (this.role === 'guest') globalThis.rollDrop = () => {};
      try { this.dg.onKill(m, a); } finally { if (this.role === 'guest') globalThis.rollDrop = old; }
    }
  },
  onRoom(d) {
    const dg = this.dg; if (!dg) return;
    const next = dg.layout.rooms.find(r => r.gx === d.gx && r.gy === d.gy); if (!next || next === dg.room) return;
    if (dg.state === 'result') return;
    lootAll(); projs.length = 0; groundFx.length = 0;
    dg.transition = { phase: 'out', t: 0, room: next, from: d.from }; sfx.door();
    // 进新房间：清掉旧傀儡，建新房间已知的怪（快照 / 生成事件可能比换房间事件先到）
    this.afterEnter = () => { for (const [id, m] of this.puppets) if (!ents.includes(m)) this.puppets.delete(id); const rk = this.rk(); if (!dg.room.cleared) for (const s of this.spawnInfo.values()) if (s.rk === rk) this.makePuppet(s); };   // 清过的房间不按旧记录重建（逃走的 / 孵化掉的没有击杀消息）；真还有怪的话快照会补
  },
  onClear(d) { const dg = this.dg; if (!dg || d.rk !== this.rk()) return; if (!dg.room.cleared) { dg.room.cleared = true; dg.onCleared(false); } },
  /* ---------------- 自己的状态（20Hz 发给所有队友） ---------------- */
  sendSelf() {
    const p = game.player; if (!p || !this.dg) return;
    const st = COOP_ST.indexOf(p.st);
    this.send({ k: 'p', ts: Math.round(lastT), rk: this.rk(), x: Math.round(p.x), y: Math.round(p.y), z: Math.round(p.z), f: p.face < 0 ? -1 : 1, st: st < 0 ? 0 : st, c: p.clipName, t: +p.animT.toFixed(2),
      hp: +clamp(p.hp / p.hpMax, 0, 1).toFixed(3), mp: +clamp(p.mp / p.mpMax, 0, 1).toFixed(3), dd: p.dead ? 1 : 0, lv: game.lvl, ...(p.pwPol ? { pp: p.pwPol } : {}) }, 'all');   // pp：身上带的正 / 负电（特伦斯发电站，game/room_rules_grid.js）
  },
  onMateState(uid, d, recvT) {
    const g = this.mates.get(uid); if (!g) return;
    g.away = d.rk !== this.rk() || (this.dg && !!this.dg.transition);
    const C = g.clk || (g.clk = {}); g.netBuf.push({ t: netClock(C, d.ts, recvT, COOP_SNAP_MS), x: d.x, y: d.y, z: d.z, f: d.f }); g.netDelay = C.delay; if (g.netBuf.length > 20) g.netBuf.splice(0, g.netBuf.length - 20);
    const st = COOP_ST[d.st] || 'idle';
    g.netSt = st; g.netClip = d.c; g.netT = d.t; g.netT0 = performance.now();
    g.hp = d.hp * g.hpMax; g.mpFrac = d.mp; g.lvl = d.lv || g.lvl; g.pwPol = d.pp || 0;
    if (d.dd && !g.dead) { g.dead = true; g.deadT = 0; } else if (!d.dd && g.dead) { g.dead = false; g.deadT = 0; }
    if (g.act && st !== 'act' && performance.now() - (g.replayT || 0) > 250) { const a = g.act; g.act = null; coopSafe(() => { if (a.onEnd) a.onEnd(g, true); }); }
  },
  onMateAct(uid, d) {
    const g = this.mates.get(uid); if (!g || g.away) return;
    g.face = d.f < 0 ? -1 : 1; g.replayT = performance.now(); this.stats.mateActs++;
    coopSafe(() => {
      let def = null, extra;
      if (d.w === null || (WTYPES[d.w] && WTYPES[d.w].cls === g.cls)) g.kit.wtype = d.w;
      if (d.s && SKILLS[d.s] && SKILLS[d.s].act) {
        g.kit.lv[d.s] = d.lv || 1; extra = { skill: d.s, lv: d.lv || 1, type: SKILLS[d.s].type || g.dmgType, speed: d.sp || (SKILLS[d.s].cast ? 'cspd' : 1) };
        (g.evo ??= {})[d.s] = d.ev === 1 || d.ev === 2 ? d.ev : 0; const F = evoFormOf(g, d.s), was = g.act && g.act.skill === d.s && g.act.evo; if (F) { extra.evo = was || evoNew(g, d.s, F); evoCur = extra.evo; if (!was) fxEvoRing(g, F.col); }   // 技能进化的形态
        if (d.rk) g.kit.lv.wm_arcana = clamp(d.arc | 0, 0, 20);
        if (d.s === 'rikiken' && d.rk >= 1 && d.rk <= rkSegs(swWt(g)).length) def = rkStage(d.lv || 1, g, d.rk | 0);
        else if (d.fo && g.act && g.act.follow) def = g.act.follow(g); else def = SKILLS[d.s].act(d.lv || 1, g);
      } else if (d.b) shadowActs(g, d.pi), def = d.b === 'back' ? (g.acts && g.acts.back) || BACKSTEP : g.acts && g.acts[d.b];
      if (!def) def = { name: d.c || 'idle', clip: d.c || 'idle', dur: d.du || 0.4 };
      if (!d.s && d.sp > 0) extra = { speed: Math.min(5, d.sp) };
      if (d.vc) extra = { ...extra, viaCancel: true }; if (d.es) fxCancelGhost(g);
      g.doAct(def, extra);
    }); evoCur = undefined;
  },
  /* ---------------- 每 50ms：发快照 / 自己的状态；主机切到后台时靠这里推进模拟 ---------------- */
  tick() {
    if (this.state !== 'play' || !net.connected) return;
    const now = performance.now();
    if (this.role === 'host') {
      if (document.hidden) this.bgStep();
      // 队长倒下（复活倒计时）时 Dungeon.update 不判定清房：这里补上，别让队友干等
      const dg = this.dg;
      if (dg && dg.state === 'dead' && !dg.room.cleared && dg.room.type !== 'boss' && !(dg.waves && dg.waves.length) && !ents.some(e => e.team === 'e' && !e.dead && !rrProp(e)) && !rrHolding(dg)) { dg.room.cleared = true; dg.onCleared(false); }
      this.flushSpawns();
      if (now - this.lastSnap >= COOP_SNAP_MS - 5) { this.lastSnap = now; this.snapshot(); }
    }
    if (this.hitQ.length) { this.send({ k: 'hb', l: this.hitQ }); this.hitQ = []; }
    if (now - this.lastSelf >= COOP_SNAP_MS - 5) { this.lastSelf = now; this.sendSelf(); }
    // 队员：主机那边已经没有了的怪（快照里 1.5 秒没出现）→ 移除
    if (this.role === 'guest' && this.dg && !this.dg.transition && !this.hostLag) for (const [id, m] of this.puppets) {
      if (m.dead || !m.seenT || now - m.seenT < 1500) continue;
      const i = ents.indexOf(m); if (i >= 0) ents.splice(i, 1); this.puppets.delete(id); if (!m.boss) m.remove = true;   // 挂在它身上的光环 / 连线跟着停（领主藏起来再出来要留着）
    }
  },
  // 主机页面在后台时浏览器不画帧：靠收到的消息 / 定时器补跑逻辑（不渲染），队友那边的怪物照常动
  bgStep() {
    if (this.role !== 'host' || this.state !== 'play' || !document.hidden) return;
    const now = performance.now(), dt = Math.min(0.5, (now - (this.bgLast || lastT)) / 1000);
    if (dt < 1 / 60) return;
    this.bgLast = now; lastT = now;
    const n = Math.min(30, Math.floor(dt * 60));
    for (let i = 0; i < n; i++) { try { step(1 / 60); } catch (e) { console.error(e); break; } }
    this.flushSpawns(); this.snapshot(); this.lastSnap = now;
  },
  /* ---------------- 收消息 ---------------- */
  onRelay(from, d) {
    const recvT = performance.now();
    if (this.role === 'host') {
      if (d.k === 'ready') this.onResp(from, true, null, d.wallet);
      else if (d.k === 'nope') this.onResp(from, false, d.why);
      else if (d.k === 'hb' && this.state === 'play' && Array.isArray(d.l)) { for (const r of d.l.slice(0, 80)) if (r.g !== undefined) this.remoteGrab(from, r); else this.remoteHit(from, r); }
      else if (d.k === 'resync' && this.state === 'play') this.onResync(from, +d.last || 0);
      else if (d.k === 'st' && this.state === 'play') { const m = this.puppets.get(d.id); if (m && !m.dead && ents.includes(m) && STATUS_COL[d.kind]) _coopAddStatus(m, d.kind, clamp(+d.dur || 0, 0, 30), { dps: clamp(+d.dps || 0, 0, 1e7), src: this.mates.get(from) || null, force: !!d.fo }); }
      else if (d.k === 'steal' && this.state === 'play') { const m = this.puppets.get(d.id); if (m && ents.includes(m)) mtGuestRobbed(m); }
      else if (d.k === 'lootBid' && this.state === 'play') { this._bidLoot(from, d.id, d.amount, { source: d.source }); }
      else if (d.k === 'door' && this.state === 'play' && this.dg && this.dg.doorsOpen && !this.dg.transition && this.dg.room.doors[d.dir]) this.dg.go(d.dir);
      if (document.hidden) this.bgStep();
    } else if (from === this.hostId) {
      if (d.sq) this.lastSq = Math.max(this.lastSq, d.sq);
      if (d.k === 'prep') this.onPrep(d, from);
      else if (d.k === 'go' && this.state === 'load') this.start({ seed: d.seed, roomSeeds: d.rs, hpMul: d.mul, wallets: d.wallets }, d.mem);
      else if (d.k === 'drop') { chatSys(`没能跟上队伍：${d.why}`); net.send({ t: 'room:leave' }); this.reset(); }
      else if (this.state === 'play') {
        if (d.k === 's') this.onSnap(d, recvT);
        else if (d.k === 'spawn') this.onSpawn(d);
        else if (d.k === 'ma') this.onMonAct(d);
        else if (d.k === 'kill') this.onKill(d);
        else if (d.k === 'loot') { this.receiveLoot(d); }
        else if (d.k === 'lootBid') { const O = this.lootOffers.get(d.id); if (O) { O.bids = d.bids || O.bids; this.applyAuctionEffects(d.effects); if (menus.isOpen('loot')) menus.refresh('loot', O); } }
        else if (d.k === 'lootBidResult' && d.ok === false) toastMsg(d.text || '竞价失败', '#ffb08a');
        else if (d.k === 'lootMode' && ['owner', 'leader', 'random', 'auction'].includes(d.mode)) { this.lootMode = d.mode; if (this.lootS) this.lootS.loot.mode = d.mode; }
        else if (d.k === 'room') this.onRoom(d);
        else if (d.k === 'clear') this.onClear(d);
        else if (d.k === 'sync') this.onSync(d);
        else if (d.k === 'gbx') { const t = this.puppets.get(d.id); if (t && t.heldBy === game.player) releaseHeld(t); }   // 主机那边抓不住（领主 / 刚被抓过等）：本地也放开这一个（一次抓多个时其余的照常）
        else if (d.k === 'replay') this.onReplay(d);
      }
    }
    if (this.state === 'play') { if (d.k === 'p') this.onMateState(from, d, recvT); else if (d.k === 'a') this.onMateAct(from, d); }
  },
  onRoomMsg(m) {
    const R = m.room;
    if (R.kind !== 'dungeon') return;
    if (m.resume && this.state === 'none') { net.send({ t: 'room:leave' }); return; }   // 刷新过页面：服务端还记着旧房间，离开它
    this.room = R;
    if (m.resume) {
      this.hostLag = false; clearTimeout(this.resumeT);
      if (this.state === 'play') { chatSys('已恢复和队伍的连接'); if (this.role === 'host') { this.flushPending(); this.sendSync(); } else this.send({ k: 'resync', last: this.lastSq }); }
      return;
    }
    if (this.role === 'host' && this.state === 'prep' && R.host === this.me()) {
      const P = this.prep; P.mem = R.members.map(x => x.id).filter(id => id !== this.me());
      this.send({ k: 'prep', id: P.id, diff: P.diff, boss: this.def.boss ? { ...this.def.boss } : null, lootMode: this.lootMode });
      withLoading(this.bundles(this.def), () => { P.selfReady = true; if (P.goWhenReady || P.mem.every(id => P.resp.has(id))) this.goNow(); else this.waitDialog(); });
      if (!P.mem.length) this.goNow();
    } else if (R.host !== this.me()) { this.hostId = R.host; }
  },
  onRoomClosed(m) {
    if (!this.room || m.id !== this.room.id) return;
    const why = m.why;
    this.room = null;
    if (this.state === 'result' || this.state === 'none') { this.reset(); return; }
    if (this.role === 'guest' && this.state === 'load') { chatSys(why === 'host-lost' ? '队长掉线了，没能进图' : '队长取消了进图'); this.reset(); }
    else if (this.role === 'guest' && this.state === 'play') {
      const text = why === 'host-lost' ? '队长掉线了，地下城结束' : why === 'host-dead' ? '队长倒下了，地下城结束' : '队长离开了地下城';
      this.leaveToTown(`${text}，返回城镇（这次拿到的经验和物品都保留）`);
    } else if (this.role === 'host' && this.state === 'play') { chatSys('房间已关闭，队友和你断开了联机，地下城继续（单人）'); this.detach(); }
    else this.reset();
  },
  onRoomLeft(m) {
    if (!this.room || m.id !== this.room.id) return;
    if (this.state === 'prep') { if (this.prep && !this.prep.resp.has(m.user)) this.onResp(m.user, false, '离开了'); return; }
    this.removeMate(m.user, m.why === 'timeout' ? '掉线，离开了地下城' : '离开了地下城');
  },
  onRoomLag(m) {
    if (!this.room || m.id !== this.room.id) return;
    const g = this.mates.get(m.user); if (g) g.lag = m.on;
    if (m.user === this.hostId && this.role === 'guest') { this.hostLag = m.on; this.lagSince = performance.now(); if (m.on) chatSys('队长的连接中断了，正在等待重连…'); }
    else if (g) chatSys(`${this.nameOf(m.user)} ${m.on ? '连接中断，等待重连…' : '重新连上了'}`);
  },
  // 自己掉线重连后：服务端会补发 room { resume }；没有就说明房间已经没了
  onReconnect(restarted) {
    if (this.state === 'prep' || this.state === 'load') { if (restarted) this.abort('服务器重启了，这次进图取消了（入场道具已退还），请重新带队进入'); return; }
    if (this.state !== 'play') return;
    clearTimeout(this.resumeT);
    if (restarted) { chatSys(this.role === 'host' ? '服务器重启了，正在把队伍重新登记回服务器…' : '服务器重启了，正在重新加入队伍，稍等…'); this.hostLag = this.role === 'guest'; this.lagSince = performance.now(); }
    this.resumeT = setTimeout(() => {
      if (!this.room || this.state === 'none') return;
      if (this.role === 'guest') this.leaveToTown(restarted ? '服务器重启后没能重新加入队伍，返回城镇（这次拿到的经验和物品都保留）' : '和队伍的连接断开太久，已离开队伍，返回城镇（奖励保留）');
      else { chatSys(restarted ? '服务器重启后队友没有回来，地下城继续（单人）' : '和队友的联机断开太久，地下城继续（单人）'); this.detach(); }
    }, restarted ? 30000 : 4000);
  },
  leaveToTown(msg) {
    const dg = this.dg;
    toastMsg(msg, '#ffb08a'); chatSys(msg);
    this.end('left');
    if (dg && game.dungeon === dg && dg.state !== 'result') { menus.closeAll(); game.paused = false; lootAll(); goTown(); }
  },
  // 主机：断开联机但继续单人（队友全没了）
  detach() { for (const uid of [...this.mates.keys()]) this.removeMate(uid); this.cleanup(); this.role = null; this.state = 'none'; },
  // 结束组队刷图（回城 / 失败 / 放弃）
  end(why) {
    if (this.state === 'none' && !this.role) return;
    if (this.room) { if (this.role === 'host') net.send({ t: 'room:close', why: why === 'host-dead' ? 'host-dead' : 'end' }); else net.send({ t: 'room:leave' }); }
    this.cleanup(); this.reset();
  },
  cleanup() {
    for (const g of this.mates.values()) { const i = ents.indexOf(g); if (i >= 0) ents.splice(i, 1); }
    this.mates.clear();
    if (game.player) this.unhookPlayer(game.player);
    if (this.baseAttackers !== undefined) { game.maxAttackers = this.baseAttackers; this.baseAttackers = undefined; }
    if (menus.isOpen('nd_coopwait')) menus.close('nd_coopwait');
  },
  abort(msg) { if (msg) chatSys(msg); this.end('abort'); },
  reset() {
    if (this.entryCost && (this.state === 'prep' || this.state === 'load')) coopRefund(this.entryCost);   // 进图没成功：退还入场道具（深渊邀请函）
    this.entryCost = null;
    clearTimeout(this.waitT); clearTimeout(this.resumeT); clearTimeout(this.roomT);
    Object.assign(this, { role: null, room: null, state: 'none', dg: null, def: null, prep: null, hostLag: false, hostClk: {}, nid: 0, spawnQ: [], dmgQ: [], hitQ: [], pendingRel: [], relLog: [], sq: 0, lastSq: 0, mem: null, lootS: null });
    this.mates.clear(); this.puppets.clear(); this.spawnInfo.clear();
    this.lootOffers.clear();
    this.lootApplied.clear();
  },
};
// 入场消耗（深渊邀请函等）：对比 beforeEnter 前后的背包，记下扣掉了什么；进图没成功就原样退还
function coopEntryCost(fn) {
  const cnt = () => { const m = {}; for (const it of inv.items || []) if (it && it.key) m[it.key] = (m[it.key] || 0) + (it.n || 1); return m; };
  const a = cnt(), r = fn(); if (r === false) return false;
  const b = cnt(), used = [];
  for (const k in a) if ((b[k] || 0) < a[k]) used.push([k, a[k] - (b[k] || 0)]);
  return used.length ? used : null;
}
function coopRefund(list) {
  for (const [k, n] of list) { try { giveItem(makeItem(k, n)); toastMsg(`没有进入地下城：已退还 ${ITEMS[k] ? ITEMS[k].name : k} ×${n}`, '#bfe8ff'); } catch (e) { console.error('退还入场道具失败', e); } }
  if (save.data && save.live) save.write();
}
// 怪物当前的受伤倍率（圣光护盾、过热等临时效果）：队员看不到的由主机按比例补上
const coopTakenMul = t => (t.dmgTaken ?? 1) * (t.dmgTakenMul || 1) * (1 + buffVal(t, 'taken'));
const COOP_RELIABLE = new Set(['spawn', 'kill', 'room', 'clear', 'go', 'drop']);
const COOP_LOGGED = new Set(['spawn', 'kill', 'room', 'clear']);   // 带序号、主机保留最近的记录，给重连的队员补发
const COOP_HIT_KEYS = ['stun', 'knock', 'launch', 'airLift', 'down', 'downHit', 'spike', 'bounce', 'heavy', 'hs', 'radial', 'pull', 'otgLift', 'downLift', 'throwHit', 'rep', 'jp', 'ik', 'stunX', 'airV', 'chainFloor', 'shake', 'keepStun'];   // rep / jp：浮空点数；ik：第几招（倒地追击按招算）
function coopCleanHit(H) {
  const h = {}; if (!H || typeof H !== 'object') return h;
  for (const k of COOP_HIT_KEYS) { const v = H[k]; if (typeof v === 'number' && Number.isFinite(v)) h[k] = clamp(v, -2000, 2000); }
  for (const k of ['down', 'downHit', 'heavy', 'radial', 'pull', 'throwHit']) if (h[k] !== undefined) h[k] = !!h[k];
  if (ELEM_COL[H.elem]) h.elem = H.elem;   // 属性：怕火 / 属性机制按它判（队员 localHit 带上）
  return h;
}
// 影子重放技能时的保护：别让队友的觉醒冻住我的画面、抢我的镜头
function coopSafe(fn) {
  const s = { ts: game.timeStop, cut: game.cutin, sm: game.slowmo, sh: cam.shake, fl: cam.flash };
  try { fn(); } catch (e) { console.error('队友动作重放出错', e); }
  game.timeStop = s.ts; game.cutin = s.cut; game.slowmo = s.sm; cam.shake = Math.max(s.sh, Math.min(cam.shake, 3)); cam.flash = s.fl;
}
// 发送方的时间戳 → 本地时间：偏移取“到达 − 发送”的最小值（最快的一条 ≈ 纯网络延迟；每条允许涨 0.5ms，延迟整体变大时几秒内跟上），
// 比最快那条晚到的部分 = 抖动（衰减峰值），插值延迟 = max(COOP_INTERP, 发送间隔 + 一帧 + 抖动)。
// 以前按到达时间插值：发送是 25ms 定时器、位置是上一帧的，间隔忽长忽短，再叠上网络抖动，匀速跑动的队友 / 怪物会一顿一顿（docs/PERF.md）
function netClock(o, ts, recvT, every, min = COOP_INTERP) {
  if (typeof ts !== 'number') return recvT;   // 旧版本页面发来的（没有时间戳）
  const d = recvT - ts;
  o.off = o.off === undefined || d < o.off || d - o.off > 1000 ? d : Math.min(d, o.off + 0.5);   // 差出 1 秒以上 = 对方刷新过页面（时钟起点变了），重新对
  o.jit = Math.max(d - o.off, (o.jit || 0) * 0.98);
  o.delay = Math.max(min, every + 17 + o.jit);
  return ts + o.off;
}
// 按插值缓冲取位置（renderT = 现在 − 插值延迟）
function coopInterp(e, dt, k = 18, keepZ = false) {
  const B = e.netBuf; if (!B || !B.length) return;
  let rt = performance.now() - (e.netDelay || COOP_INTERP);
  if (e.netMono) { if (e.netRt && rt < e.netRt + dt * 400) rt = e.netRt + dt * 400; e.netRt = rt; }   // 决斗的影子：网络一抖插值延迟变大，时间不往回走，放慢到 0.4 倍速等它跟上（不然对手会往后抽一下）
  while (B.length > 2 && B[1].t <= rt) B.shift();
  const A = B[0], N = B[1];
  let tx, ty, tz;
  if (N && rt > A.t) { const u = clamp((rt - A.t) / Math.max(1, N.t - A.t), 0, 1.5); tx = lerp(A.x, N.x, u); ty = lerp(A.y, N.y, u); tz = Math.max(0, lerp(A.z, N.z, Math.min(1, u))); }
  else { tx = A.x; ty = A.y; tz = A.z; }
  if (keepZ) tz = 0;   // 预测刚结束：快照里的高度是主机那边晚一拍的同一次浮空，不跟
  if (Math.abs(tx - e.x) > 260 || Math.abs(ty - e.y) > 120) { e.x = tx; e.y = ty; e.z = tz; }
  else { e.x = damp(e.x, tx, k, dt); e.y = damp(e.y, ty, k, dt); e.z = damp(e.z, tz, k, dt); }
  const L = B[B.length - 1]; if (!e.act) e.face = L.f;
}
// 动作推进（傀儡 / 影子共用）：时间窗内的霸体 / 无敌、update、事件，没有物理（位置来自网络）
function coopActStep(e, dt) {
  const a = e.act; if (e.st !== 'act' || !a) return 1;
  const spd = a.spd || 1;
  if (a.invul && inWin(a.invul, e.actT)) e.invul = Math.max(e.invul, 0.02);   // 动作时间在实体上（e.actT），不在动作对象上
  if (a.superArmor && a.superArmor !== true && inWin(a.superArmor, e.actT)) e.superArmor = Math.max(e.superArmor, 0.02);
  if (a.charge && !a.chargeDone && e.actT >= a.charge.at) { a.chargeDone = true; if (a.charge.onRelease) a.charge.onRelease(e, 0); }
  e.actT += dt * spd;
  if (a.update) a.update(e, dt);
  if (a.events && e.act === a) for (const ev of a.events) if (!ev.done && e.actT >= ev.t) { ev.done = true; ev.fn(e); if (e.act !== a) break; }
  if (e.act === a && e.actT >= a.dur) { e.act = null; if (a.onEnd) a.onEnd(e); }
  return spd;
}
// 队员这边的怪物傀儡
function coopPuppetUpdate(dt) {
  if (this.flash > 0 && !this.pred) this.flash -= dt;
  if (this.dead) { this.deadT = (this.deadT || 0) + dt; this.animate(dt); return; }
  if (this.heldBy) { this.stT += dt; this.animT += dt; updateHeld(this, dt); this.animate(dt); return; }   // 被我抓住：位置由我的抓取动作决定
  if (this.pred) {   // 本地预测中：完整跑一遍单机的实体逻辑（重力、浮空、落地、倒地起身），位置暂时不跟快照
    const P = game.player; if (this.tgt) game.player = this.tgt;
    try { Ent.prototype.update.call(this, dt); } catch (e) { console.error('傀儡预测出错', e); this.pred = 0; } finally { game.player = P; }
    const now = performance.now();
    if ((now > this.pred && this.z <= 0 && (this.free || this.st === 'act')) || now > this.predMax) { this.pred = 0; this.settle = now + 3000; this.settleEnd = 0; this.vx = this.vy = this.vz = 0; }
    return;
  }
  let spd = 1;
  if (this.hitstop > 0) { this.hitstop -= dt; if (this.hitstop < 0.005) this.hitstop = 0; }
  else {
    this.stT += dt;
    if (this.invul > 0) this.invul -= dt;
    if (this.superArmor > 0) this.superArmor -= dt;
    const P = game.player; if (this.tgt) game.player = this.tgt;
    try { spd = coopActStep(this, dt); } catch (e) { console.error('傀儡动作出错', e); this.act = null; } finally { game.player = P; }
    this.animT += dt * spd;
  }
  // 预测刚结束：快照里“还在浮空 / 倒地”的是主机那边晚一拍的同一次受击（主机卡顿时会晚得更多），不再重播一遍。
  // 等到主机那边也恢复行动（最新快照不再是受击状态），再多等插值缓冲的时间，才完全跟回快照；最多 3 秒
  const now = performance.now(), reacting = this.netSt === 'air' || this.netSt === 'down' || this.netSt === 'getup' || this.netSt === 'hit';
  if (this.settle) {
    if (!reacting && !this.settleEnd) this.settleEnd = now + COOP_INTERP + 150;
    if ((this.settleEnd && now > this.settleEnd) || now > this.settle) { this.settle = 0; this.settleEnd = 0; }
  }
  const settling = !!this.settle;
  coopInterp(this, dt, settling ? 7 : 16, settling);
  const echo = settling && reacting;
  if (!this.act && !(this.lockSt > performance.now()) && !echo) { const s = this.netSt || 'idle'; if (this.st !== s) this.setState(s); }
  else if (!this.act && this.st === 'act') this.setState(this.netSt || 'idle');
  this.animate(dt);
}
// 队友影子
function coopGhostUpdate(dt) {
  if (this.flash > 0) this.flash -= dt;
  if (this.dead) this.deadT = (this.deadT || 0) + dt;
  this.stT += dt;
  if (this.invul > 0) this.invul -= dt;
  if (this.superArmor > 0) this.superArmor -= dt;
  let spd = 1;
  if (this.act) coopSafe(() => { spd = coopActStep(this, dt); });
  coopInterp(this, dt, 18);
  if (this.grabbed) holdGrabbed(this);   // 主机上：队员抓住的怪跟着队员的影子走
  if (this.act) { this.animT += dt * spd; this.animate(dt); return; }
  // 没在重放动作：动画直接用队友那边的片段和时间
  const want = this.dead ? 'dead' : this.netSt || 'idle';
  if (this.st !== want) this.setState(want);
  const clip = this.clips[this.netClip] ? this.netClip : 'idle';
  if (this.clipName !== clip) { this.clipName = clip; this.animT = this.netT || 0; }
  else { this.animT += dt; const want2 = (this.netT || 0) + (performance.now() - (this.netT0 || 0)) / 1000; if (Math.abs(this.animT - want2) > 0.25) this.animT = want2; }
  samplePose(this.clips[this.clipName] || this.clips.idle, this.animT, this.pose);
}
function coopGhostDraw(c) {
  if (this.away) return;
  if (this.dead && this.deadT > 1.2) return;
  Ent.prototype.draw.call(this, c);
}
// 队员：地下城里不自己刷怪（深渊波次、领主召唤等都以主机为准）
const _coopSpawnMonster = spawnMonster;
spawnMonster = function (kind, x, y, o) {
  const m = _coopSpawnMonster(kind, x, y, o);
  if (coop.state === 'play' || coop.state === 'result') {
    if (coop.role === 'guest' && !coop.allowSpawn) { const i = ents.indexOf(m); if (i >= 0) ents.splice(i, 1); m.remove = true; m.dead = true; return m; }
    if (coop.role === 'host' && game.dungeon === coop.dg) coop.hostMonster(m);
  }
  return m;
};
function netIsGuest() { return coop.isGuest(); }
// 队员的抓取：抓住 / 放开（含投掷）都按顺序排进命中包，主机照做
// 格斗家（B9）：抓倒地（gd）、一次抓多个（gm = 这一下最多抓几个，主机不再先放开前一个）、throwArc 投掷（g: 2，主机按同一条弧线飞，落点 / 高度 / 时长一样）
const _coopStartGrab = startGrab, _coopReleaseHeld = releaseHeld, _coopThrowGrab = throwGrab, _coopThrowArc = throwArc;
const coopGrabMine = (a, t) => coop.role === 'guest' && coop.state === 'play' && t && t.puppet && a === game.player;
startGrab = function (a, t, h) { _coopStartGrab(a, t, h); if (coopGrabMine(a, t) && t.heldBy === a) coop.hitQ.push({ id: t.nid, g: 1, bw: h && h.grabBoss ? 1 : 0, mw: h && h.grabMaxW !== undefined ? h.grabMaxW : 2.2, gd: h && h.grabDown ? 1 : 0, gm: h ? grabCap(h) : 1 }); };
releaseHeld = function (t) { const a = t.heldBy; _coopReleaseHeld(t); if (coopGrabMine(a, t)) coop.hitQ.push({ id: t.nid, g: 0 }); };
throwGrab = function (a, h) { const t = a.grabbed; if (coopGrabMine(a, t)) coop.hitQ.push({ id: t.nid, g: 0 }); return _coopThrowGrab(a, h); };
// 队友影子重放招式时不扔主机的怪（主机上的怪只听队员发来的 g: 2，免得和影子的重放各扔一次、时间对不上）；队员自己扔傀儡：本地照常飞（预测），并把弧线发给主机
throwArc = function (a, t, o = {}) {
  if (a && a.ghost) return null;
  const mine = coopGrabMine(a, t), r = _coopThrowArc(a, t, o);
  if (mine && r && t.thrown) {
    const A = t.thrown, now = performance.now();
    coop.hitQ.push({ id: t.nid, g: 2, x1: Math.round(A.x1), y1: Math.round(A.y1), h: Math.round(A.h), du: +A.dur.toFixed(3), dir: A.dir < 0 ? -1 : 1 });
    t.pred = Math.max(t.pred || 0, now + A.dur * 1000 + 350); t.predMax = Math.max(t.predMax || 0, now + A.dur * 1000 + 4000);   // 飞行中按本地物理走，不跟快照
  }
  return r;
};
// 队员给傀儡上的异常状态（灼烧 / 眩晕等）：转给主机结算，本地只保留表现（持续伤害由主机扣）
const _coopAddStatus = addStatus;
addStatus = function (t, kind, dur, o = {}) {
  if (t && t.ghost) return;   // 队友影子：异常状态由队友自己的客户端结算
  if (t && t.puppet && coop.role === 'guest' && coop.state === 'play') {
    coop.send({ k: 'st', id: t.nid, kind, dur: +(+dur || 0).toFixed(2), dps: Math.round(o.dps || 0), fo: o.force ? 1 : 0 });
    return _coopAddStatus(t, kind, dur, { ...o, dps: 0 });
  }
  return _coopAddStatus(t, kind, dur, o);
};
// 队员：傀儡被本地击杀（例如领主死亡时本地清场）不发奖励，奖励只认主机的击杀事件
const _coopOnKill = game.onKill;
game.onKill = function (t, a) {
  if (t && t.puppet && coop.role === 'guest') { if (!t.dead) { t.dead = true; t.deadT = 0; } return; }
  return _coopOnKill.call(this, t, a);
};
// 进地下城：在队伍里（有在线队友）时走组队流程
const _coopEnterDungeon = enterDungeon;
enterDungeon = function (id, diff) {
  const P = netParty.p, online = P ? P.members.filter(m => m.online && m.id !== coop.me()).length : 0;
  if (!netOn() || !net.connected || !P || !online || coop.state !== 'none') return _coopEnterDungeon(id, diff);
  if (!netParty.isLeader()) {
    netAsk('solo', { title: '单独进入？', text: '你在队伍里，组队刷图要由队长在地下城门口带队进入。<br>要自己单独进入这个地下城吗？', okText: '单独进入', cancelText: '取消', ok: () => { if (_coopEnterDungeon(id, diff)) menus.close('dungeon'); } });
    return false;
  }
  return coop.lead(id, diff);
};
// 组队时打开窗口不暂停（别人还在打）
const _coopMenusOpen = menus.open;
menus.open = function (name, arg) { const r = _coopMenusOpen.call(this, name, arg); if (coop.state === 'play' && game.dungeon && game.dungeon.state !== 'result') game.paused = false; return r; };
// 结算：组队时没有“再次挑战”（大家各自回城，队长在门口重新带队）
const _coopResult = menus.w_result;
menus.w_result = function (dg) {
  const el = _coopResult.call(this, dg);
  if (coop.role && el) { const b = [...el.querySelectorAll('button')].find(x => x.textContent === '再次挑战'); if (b) b.remove(); }
  return el;
};
// 回城 / 换场景：组队刷图结束
bus.on('sceneEnter', () => { if (coop.state !== 'none' && coop.state !== 'load' && coop.state !== 'prep') coop.end('town'); });
bus.on('charLeave', () => { if (coop.state !== 'none') coop.end('leave'); });
bus.on('partyChange', e => {
  if (e.party || coop.state === 'none' || coop.state === 'result') return;
  if (coop.role === 'guest') coop.leaveToTown('你已经不在队伍里了');
  else if (coop.state === 'play') { chatSys('队伍解散了，地下城继续（单人）'); coop.end('solo'); }
});
net.on('r', m => { if (coop.role || m.d.k === 'prep') coop.onRelay(m.f, m.d); });
net.on('room', m => coop.onRoomMsg(m));
net.on('room:closed', m => coop.onRoomClosed(m));
net.on('room:left', m => coop.onRoomLeft(m));
net.on('room:lag', m => coop.onRoomLag(m));
bus.on('netOpen', e => coop.onReconnect(e && e.restarted));
// 服务端重启后：队长 / 决斗发起方把队伍和房间重新登记回去，其他人认领自己的队长（服务端两边都对上才算数）
function netRestore() {
  if (!net.user) return;
  const me = net.user.id, P = netParty.prev;
  let room = null, host = 0;
  if (coop.state === 'play' && coop.room) {
    if (coop.role === 'host') room = { kind: 'dungeon', meta: coop.room.meta || {}, members: [...coop.mates.keys()] };
    else host = coop.hostId;
  } else if (netDuel.active() && netDuel.room && netDuel.peer) {
    if (netDuel.role === 'host') room = { kind: 'duel', meta: {}, members: [netDuel.peer.id] };
    else host = netDuel.room.host;
  }
  // 队友回来之前先当作“断线中”（怪物不追旧影子；决斗暂停）
  if (room && room.kind === 'dungeon') for (const g of coop.mates.values()) g.lag = true;
  if (room && room.kind === 'duel') netDuel.peerLag = true;
  const lead = P && P.leader === me;
  if (room || lead) net.send({ t: 'restore:host', party: lead ? P.members.map(m => m.id).filter(id => id !== me) : [], room });
  else if (host || P) net.send({ t: 'restore:claim', host: host || P.leader });
  netParty.restoredNote = false;
}
bus.on('netRestart', () => netRestore());
setInterval(() => coop.tick(), 25);
// 换房间以后（本地 enter 执行完）补建新房间的傀儡
const _coopDgEnter = Dungeon.prototype.enter;
Dungeon.prototype.enter = function (room, from) {
  _coopDgEnter.call(this, room, from);
  if (coop.dg === this && coop.role === 'guest' && coop.afterEnter) { const f = coop.afterEnter; coop.afterEnter = null; f(); }
  if (coop.dg === this) for (const g of coop.mates.values()) { g.x = game.player.x; g.y = game.player.y; g.netBuf.length = 0; }
  // 主机：清掉别的房间 / 已死的怪的登记（不能按“在不在 ents 里”判断：深渊领主会先藏起来，派对结束后才回到 ents）
  if (coop.dg === this && coop.role === 'host') { const rk = coop.rk(); for (const [id, m] of coop.puppets) if (m.dead || m.nrk !== rk) coop.puppets.delete(id); }
};
/* ---------------- 界面：队友头顶名字和血条、左侧队伍血条、队长掉线提示 ---------------- */
netUiHooks.push((c) => {
  if (coop.state !== 'play' && coop.state !== 'result') return;
  const inDg = game.scene === 'dungeon';
  if (inDg) for (const g of coop.mates.values()) {
    if (g.away || (g.dead && g.deadT > 1.2)) continue;
    const X = sx(g.x) * 2, Y = sy(g.y, g.z + (g.h || 104) + 18) * 2;
    if (X < -100 || X > 2020) continue;
    const w = 110, f = clamp(g.hp / g.hpMax, 0, 1);
    c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(X - w / 2 - 2, Y + 6, w + 4, 10);
    c.fillStyle = f > 0.3 ? '#4ae05a' : '#ff4a3a'; c.fillRect(X - w / 2, Y + 8, w * f, 6);
    uiText(`${g.name}${g.lag ? '（连接中断）' : ''}`, X, Y, { size: 20, align: 'center', color: g.lag ? '#aaa' : '#ffb24a', sw: 4 });
  }
  // 左侧队伍面板
  const list = [{ me: true, name: save.data ? save.data.name : '', lvl: game.lvl, hp: game.player ? game.player.hp / game.player.hpMax : 1, mp: game.player ? game.player.mp / game.player.mpMax : 1, dead: game.player && game.player.dead, host: coop.role === 'host' },
    ...[...coop.mates.values()].map(g => ({ name: g.name, lvl: g.lvl, hp: g.hp / g.hpMax, mp: g.mpFrac ?? 1, dead: g.dead, lag: g.lag, host: g.uid === coop.hostId, away: g.away }))];
  let y = 150;
  for (const m of list) {
    c.fillStyle = 'rgba(8,6,12,.62)'; c.fillRect(16, y, 250, 54);
    uiText(`${m.host ? '♛ ' : ''}Lv.${m.lvl} ${m.name}${m.me ? '（你）' : ''}`, 26, y + 22, { size: 18, color: m.me ? '#ffe8a8' : '#ffb24a', sw: 3 });
    c.fillStyle = '#300'; c.fillRect(26, y + 30, 230, 9); c.fillStyle = m.dead ? '#555' : '#e83a3a'; c.fillRect(26, y + 30, 230 * clamp(m.hp, 0, 1), 9);
    c.fillStyle = '#012'; c.fillRect(26, y + 42, 230, 5); c.fillStyle = '#3a8aff'; c.fillRect(26, y + 42, 230 * clamp(m.mp, 0, 1), 5);
    if (m.dead || m.lag || m.away) uiText(m.dead ? '倒下' : m.lag ? '断线中' : '在别的房间', 256, y + 22, { size: 15, align: 'right', color: '#ff9a8a', sw: 3 });
    y += 60;
  }
  if (coop.hostLag && coop.role === 'guest') {
    const s = Math.max(0, 20 - Math.floor((performance.now() - coop.lagSince) / 1000));
    uiText(`队长的连接中断了，等待重连…（${s}）`, 960, 300, { size: 34, align: 'center', color: '#ffb08a', sw: 6 });
  }
});
