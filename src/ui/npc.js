/* =====================================================================
   NPC 对话窗口（参照 DNF：左侧立绘，中间台词分页推进，右侧列出该 NPC 的任务和功能按钮）
   - 任务：可交付（黄 ?）/ 可接（黄 !）/ 进行中（灰 ?），点一下进入任务对话：接受 / 拒绝 / 完成
   - 功能按钮由 NPC 定义里的 services 决定，每个功能对应一个处理函数（NPC_SERVICES），新增功能只要在这里注册
   ===================================================================== */
const NPC_SERVICES = {
  quest: { label: '任务', show: () => false, run: () => {} },   // 任务直接列在右侧列表里，不需要单独的按钮
  shop: { label: '商店', run: (N, arg) => menus.open('shop', { shop: arg, npc: N }) },
  storage: { label: '仓库', run: () => menus.open('storage') },
  repair: { label: '修理', run: () => { if (menus.w_repair) menus.open('repair'); else repairAll(true); } },
  enhance: { label: '强化', run: (N) => menus.open('enhance', N) },
  inherit: { label: '强化继承', run: (N) => menus.open('inherit', N) },
  disassemble: { label: '分解', run: () => menus.open('disassemble') },
  job: { label: '转职', show: N => typeof jobAvailable === 'function' && jobAvailable(N), run: (N) => menus.open('job', N) },
  cure: { label: '解除虚弱', show: () => !!(save.data.weak > Date.now()), run: () => cureWeak() },
};
// 对话状态：mode = greet（寒暄）/ talk（任务里的“与我对话”）/ offer（接任务）/ doing（进行中）/ done（交任务）/ after（刚接下）
const npcUI = { N: null, mode: 'greet', qid: null, pages: [], page: 0, typing: null, talks: [] };
function openNpc(N) {
  sfx.open();
  // 先记下“与此 NPC 对话”的任务目标，再发 npcTalk 事件（任务引擎监听它推进进度），窗口里播放这些目标的台词
  const talks = typeof questTalksFor === 'function' ? questTalksFor(N.id) : [];
  // 没有“与我对话”的目标时：有能交的任务就直接进入交任务，有能接的主线 / 转职任务就直接进入接任务（不用先点右侧列表）
  const pickQ = !talks.length && typeof questsOfNpc === 'function' ? npcAutoQuest(N) : null;
  if (pickQ) npcSet(N, pickQ.mode, pickQ.id);
  else npcSet(N, talks.length ? 'talk' : 'greet', null, talks.length ? talks.flatMap(t => (t.g.lines && t.g.lines.length ? t.g.lines : [`（关于「${t.q.name}」）……原来如此，我知道了。`]).map(questFmt)) : null);
  npcUI.talks = talks;
  if (typeof questsOnTalk === 'function') questsOnTalk(N.id);
  bus.emit('npcTalk', { id: N.id });
  if (menus.isOpen('npc')) menus.refresh('npc', N); else menus.open('npc', N);
}
function npcAutoQuest(N) {
  const qs = questsOfNpc(N.id), ready = qs.find(id => questState(id) === 'ready');
  if (ready) return { mode: 'done', id: ready };
  const offer = qs.find(id => questState(id) === 'avail' && ['main', 'job'].includes(QUESTS[id].type));
  return offer ? { mode: 'offer', id: offer } : null;
}
function npcGreet(N) { const L = N.greet && N.greet.length ? N.greet : N.lines; return questFmt(pick(L)); }
/* ---- 闲聊：NPC_TALK（content/world/npc_talk.js）里按进度解锁的话 + 原来的 lines 轮着说 ----
   打开对话时有刚解锁、还没说过的就先说它（条件多的先说，Valve《Dynamic Dialog》：越具体的越优先），没有就说开场白；
   点「闲聊」从能说的里挑这一轮还没说过的，一轮说完才重复（Hades 的做法）。
   说过什么记在 save.data.flags.talk[npc] = { t: 提过的进度台词, s: 这一轮说过的, l: 上一句 }，存的是台词的短哈希，改了台词顶多重说一次 */
const talkKey = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
function talkOk(w) {
  const d = save.data; if (!d) return false;
  if (w.lv && (game.lvl < w.lv[0] || game.lvl > (w.lv[1] ?? 999))) return false;
  if (w.q && !(d.questDone || {})[w.q]) return false;
  if (w.nq && (d.questDone || {})[w.nq]) return false;
  if (w.job && !d.job) return false;
  if (w.clear && !Object.keys(d.best || {}).some(k => k.startsWith(w.clear + ':'))) return false;
  if (w.fate && !(d.fate && d.fate.top >= w.fate)) return false;
  return true;
}
function talkState(N) {
  const F = save.data.flags ??= {};
  if (!F.talk) { F.talk = {}; for (const id in NPC_TALK) if (NPCS[id]) talkState(NPCS[id]).t.push(...talkUnlocked(NPCS[id]).map(x => x.k)); }   // 第一次建：已经解锁的都算提过，老存档进城不会满城"…"（这些话照样进闲聊轮换）
  return F.talk[N.id] ??= { t: [], s: [] };
}
function talkUnlocked(N) {
  const D = NPC_TALK[N.id]; if (!D || !D.says) return [];
  return D.says.filter(r => talkOk(r[0])).map(r => ({ k: r.k ??= talkKey(r.slice(1).join('|')), pages: r.slice(1), n: Object.keys(r[0]).length, news: ['q', 'clear', 'job', 'fate'].some(k => k in r[0]) }));
}
function talkFresh(N, news) { if (!save.data) return null; const T = talkState(N); return talkUnlocked(N).filter(x => !T.t.includes(x.k) && (!news || x.news)).sort((a, b) => (b.news - a.news) || (b.n - a.n))[0] || null; }
function npcChat(N, open) {
  const T = talkState(N), f = talkFresh(N);
  if (f) { T.t.push(f.k); T.s.push(f.k); T.l = f.k; for (const e of world.npcs) if (e.npc === N) e.talkT = 0; return f.pages.map(questFmt); }
  if (open) return [npcGreet(N)];
  const pool = [...(N.lines || []).map(l => ({ k: talkKey(l), pages: [l] })), ...talkUnlocked(N)];
  let left = pool.filter(x => !T.s.includes(x.k));
  if (!left.length) { T.s = []; left = pool.filter(x => x.k !== T.l); }   // 新一轮：只有第一句避开上一句
  const x = pick(left.length ? left : pool); T.s.push(x.k); T.l = x.k; return x.pages.map(questFmt);
}
/* ---- 头顶冒话：走近时 NPC 偶尔冒一句 NPC_TALK[npc].idle，同一时间只冒一个，同一个人 30~60 秒才冒一次；
   因为做了什么事（任务、通关、转职、命运抉择）才有新话要说、又没有任务标记的 NPC，名牌上面画个"…"小气泡（只看等级的不画，不然开局满城都是） ---- */
const bark = { who: null, text: [], t: 0, gap: 3, cd: {} };
function npcBarkTick(dt) {
  if (bark.who) { if ((bark.t += dt) > 4.2 || !world.npcs.includes(bark.who) || menus.modal() || uiPref('npcTalk') === false) bark.who = null; return; }
  if ((bark.gap -= dt) > 0 || menus.modal() || uiPref('npcTalk') === false) return;
  const p = game.player, L = world.npcs.filter(e => { const D = NPC_TALK[e.npc.id]; return D && D.idle && D.idle.length && Math.abs(e.x - p.x) < 380 && (bark.cd[e.npc.id] || 0) <= game.t; });
  if (!L.length) { bark.gap = 1; return; }
  const e = pick(L), s = questFmt(pick(NPC_TALK[e.npc.id].idle)), lines = [];
  for (let i = 0; i < s.length; i += 14) lines.push(s.slice(i, i + 14));
  Object.assign(bark, { who: e, text: lines, t: 0, gap: rnd(7, 12) }); bark.cd[e.npc.id] = game.t + rnd(30, 60);
}
function npcTalkDraw(c, e, X, Y) {   // 名牌循环里：记下冒话的位置（npcBarkDraw 在所有名牌画完后再画，免得被后面的名牌盖住），画"…"
  const mk = questMarkerInfo(e.npc.id);
  if (bark.who === e) { bark.X = X; bark.Y = Y; bark.mk = !!mk; return; }
  if (mk || uiPref('npcTalk') === false) return;
  if (!(game.t < e.talkT)) { e.talkT = game.t + 0.5; e.talkV = !!talkFresh(e.npc, true); }
  if (!e.talkV) return;
  const bob = Math.sin(game.t * 3) * 1.5, by = Y - 34 + bob; c.save();
  c.fillStyle = 'rgba(255,250,236,0.92)'; c.strokeStyle = '#6a5236'; c.lineWidth = 1;
  c.beginPath(); c.roundRect ? c.roundRect(X - 9, by, 18, 11, 4) : c.rect(X - 9, by, 18, 11); c.moveTo(X - 3, by + 11); c.lineTo(X, by + 15); c.lineTo(X + 3, by + 11); c.fill(); c.stroke();
  c.fillStyle = '#3a2a18'; c.font = 'bold 9px sans-serif'; c.textAlign = 'center'; c.fillText('…', X, by + 8); c.restore();
}
function npcBarkDraw(c) {
  if (!bark.who || bark.X == null) return;
  const X = bark.X, Y = bark.Y, a = Math.min(1, bark.t * 5, (4.2 - bark.t) * 3), L = bark.text, lh = 11; bark.X = null; c.save(); c.globalAlpha = Math.max(0, a);
  c.font = 'bold 9px "PingFang SC","Microsoft YaHei",sans-serif'; c.textAlign = 'center';
  const w = Math.max(...L.map(s => c.measureText(s).width)) + 10, hh = L.length * lh + 6, by = Y - (bark.mk ? 56 : 30) - hh;
  c.fillStyle = 'rgba(255,250,236,0.95)'; c.strokeStyle = '#6a5236'; c.lineWidth = 1;
  c.beginPath(); c.roundRect ? c.roundRect(X - w / 2, by, w, hh, 4) : c.rect(X - w / 2, by, w, hh); c.moveTo(X - 4, by + hh); c.lineTo(X, by + hh + 5); c.lineTo(X + 4, by + hh); c.fill(); c.stroke();
  c.fillStyle = '#3a2a18'; L.forEach((s, i) => c.fillText(s, X, by + 13 + i * lh)); c.restore();
}
function npcSet(N, mode, qid, pages) {
  npcUI.N = N; npcUI.mode = mode; npcUI.qid = qid; npcUI.page = 0;
  if (pages) npcUI.pages = pages;
  else if (mode === 'greet') npcUI.pages = npcChat(N, true);
  else {
    const q = QUESTS[qid], T = q.talk;
    const src = mode === 'offer' ? (T.offer.length ? T.offer : [q.desc || '有件事想拜托你。'])
      : mode === 'doing' ? (T.doing.length ? T.doing : ['事情办得怎么样了？'])
      : mode === 'done' ? (T.done.length ? T.done : ['辛苦了，这是给你的谢礼。'])
      : [T.accept || '那就拜托你了。'];
    const own = mode === 'done' ? q.to : q.npc, sub = own !== N.id && qNpcAway(own); if (sub && sub.sub !== N.id) console.error('代收的人不对', qid, N.id);
    npcUI.pages = (sub ? [sub.subSay, ...(mode === 'offer' ? [q.desc] : [])] : src).map(questFmt);   // 替不在的人收发：不念那个人的台词
  }
}
const npcPortrait = (N, cls = 'npcpt') => IMG[N.art] ? h('img', { class: cls, src: IMG[N.art].src }) : h('div', { class: cls });
// 台词前缀：「我：」是玩家说的；「@npcId：」是别的 NPC 说的
function npcSpeaker(N, line) {
  if (line.startsWith('我：')) return { who: (save.data && save.data.name) || '我', me: true, text: line.slice(2) };
  const m = line.match(/^@(\w+)：/); if (m && NPCS[m[1]]) return { who: NPCS[m[1]].name, npc: NPCS[m[1]], text: line.slice(m[0].length) };
  return { who: N.name, npc: N, text: line };
}
addStyle(`
.npcwin{align-items:stretch}
.npcwin .npctalk{min-width:0}
.npcwin .npcpt{transition:filter .18s}.npcwin .npcpt.dim{filter:brightness(.5) saturate(.7)}.npcwin .npcpt.in{animation:npcptin .2s ease-out}
@keyframes npcptin{from{transform:translateX(-.8em);opacity:.2}}
.npcwin .qline{cursor:pointer;position:relative;min-height:5.2em;white-space:pre-line}
.npcwin .qline .spk{display:block;font-size:.8em;font-weight:900;color:#ffd24a;margin-bottom:.2em}.npcwin .qline .spk.me{color:#8fd8ff}
.npcwin .qline .more{position:absolute;right:.6em;bottom:.3em;color:#ffd24a;font-size:.8em;animation:npcmore .8s ease-in-out infinite alternate}
@keyframes npcmore{to{transform:translateY(.25em);opacity:.5}}
.npcwin .qextra{display:flex;flex-direction:column;gap:.4em;background:rgba(0,0,0,.2);border-radius:.3em;padding:.5em .7em}
.npcwin .qextra .lbl{font-size:.78em;color:#c8a870;font-weight:900}
.npcwin .qbtns{display:flex;gap:.5em;justify-content:flex-end;min-height:2.3em}
.npcwin .qhead{display:flex;align-items:center;gap:.5em;font-weight:900;color:#ffe8a8}
.npcmenu{width:14em!important;align-self:stretch!important;justify-content:flex-end}
.npcmenu .qitems{display:flex;flex-direction:column;gap:.25em;max-height:14em;overflow-y:auto;margin-bottom:.4em}
.npcmenu .qitem{display:flex;align-items:center;gap:.4em;padding:.35em .5em;border-radius:.25em;cursor:pointer;background:rgba(0,0,0,.3);border:.08em solid #4a3a2a;font-size:.9em;font-weight:700}
.npcmenu .qitem:hover{border-color:#c8a050;background:rgba(80,60,20,.35)}.npcmenu .qitem.sel{border-color:#ffd23a;background:rgba(120,90,20,.35)}
.npcmenu .btn.hot{border-color:#ffd23a;color:#fff6c0;box-shadow:0 0 .8em rgba(255,210,60,.55),inset 0 .08em 0 rgba(255,230,160,.35);animation:npchot 1.2s ease-in-out infinite alternate}
@keyframes npchot{to{box-shadow:0 0 1.4em rgba(255,210,60,.85),inset 0 .08em 0 rgba(255,230,160,.35)}}
.npcmenu .qitem .nm{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
`);
Object.assign(menus, {
  w_npc(N) {
    if (npcUI.N !== N) npcSet(N, 'greet');
    if (npcUI.typing) { clearInterval(npcUI.typing); npcUI.typing = null; }
    const U = npcUI, q = U.qid && QUESTS[U.qid], last = U.page >= U.pages.length - 1;
    const quests = typeof questsOfNpc === 'function' ? questsOfNpc(N.id) : [];
    // 右侧：任务列表 + 功能按钮
    const list = h('div', { class: 'npcmenu' });
    if (quests.length) list.append(h('div', { class: 'qitems' }, quests.map(id => {
      const Q = QUESTS[id], st = questState(id);
      return h('div', { class: 'qitem' + (U.qid === id ? ' sel' : ''), onclick: () => { sfx.click(); npcSet(N, st === 'ready' ? 'done' : st === 'avail' ? 'offer' : 'doing', id); this.refresh('npc', N); } },
        questIco(st), h('span', { class: 'nm', style: `color:${QTYPES[Q.type].col}` }, Q.name));
    })));
    for (const s of N.services) {
      const [id, arg] = s.split(':'), S = NPC_SERVICES[id];
      if (!S || (S.show && !S.show(N))) continue;
      list.append(h('button', { class: 'btn' + (id === 'job' ? ' hot' : ''), onclick: () => { sfx.click(); this.close('npc'); S.run(N, arg); } }, S.label));
    }
    list.append(h('button', { class: 'btn', onclick: () => { sfx.click(); npcSet(N, 'greet', null, npcChat(N)); this.refresh('npc', N); } }, '闲聊'), h('button', { class: 'btn blue', onclick: () => { sfx.click(); this.close('npc'); } }, '离开'), onTouch() ? '' : h('div', { class: 'small dim', style: 'text-align:center' }, `↑ ↓ 选择　${keyName('attack')} 确认`));
    // 中间：台词（打字机效果，点击 / X / 空格 / 回车推进）
    const sp = npcSpeaker(N, U.pages[U.page] || '……');
    // 立绘跟着说话的人换（「我：」时留着刚才那位、变暗）；别的 NPC 不在这个场景里，立绘可能还没加载
    const face = sp.npc || (U.face && U.page > 0 ? U.face : N), swap = !!U.face && U.face !== face; U.face = face;
    const ptCls = 'npcpt' + (sp.me ? ' dim' : swap ? ' in' : ''), pt = npcPortrait(face, ptCls);
    if (!IMG[face.art] && typeof loadArtKeys === 'function') loadArtKeys([face.art]).then(() => { if (IMG[face.art] && pt.isConnected) pt.replaceWith(npcPortrait(face, ptCls)); });
    const txt = h('span'), more = h('span', { class: 'more' }, '▼');
    const line = h('div', { class: 'npcline qline', onclick: () => npcAdvance() }, h('span', { class: 'spk' + (sp.me ? ' me' : '') }, sp.who), txt, last ? null : more);
    let k = 0; const full = sp.text;
    const tick = () => { k = Math.min(full.length, k + 2); txt.textContent = full.slice(0, k); if (k >= full.length && npcUI.typing) { clearInterval(npcUI.typing); npcUI.typing = null; } };
    if (PARAMS.has('bot') || PARAMS.has('notype')) txt.textContent = full; else { tick(); npcUI.typing = setInterval(() => { if (!line.isConnected) { clearInterval(npcUI.typing); npcUI.typing = null; return; } tick(); }, 28); }
    npcUI.finishTyping = () => { if (!npcUI.typing) return false; clearInterval(npcUI.typing); npcUI.typing = null; txt.textContent = full; return true; };
    // 最后一页：目标 / 奖励 / 按钮
    const extra = h('div', { class: 'qextra' }), btns = h('div', { class: 'qbtns' });
    let showExtra = false;
    if (q && last && (U.mode === 'offer' || U.mode === 'doing' || U.mode === 'done')) {
      showExtra = true;
      extra.append(h('div', { class: 'qhead' }, questTag(q), q.name, q.to !== q.npc && U.mode === 'offer' ? h('span', { class: 'small dim' }, `（完成后找 ${qNpcName(q.to)}）`) : null));
      if (U.mode !== 'done') extra.append(h('div', { class: 'lbl' }, '任务目标'), questGoalsEl(q));
      extra.append(h('div', { class: 'lbl' }, '任务奖励'), questRewardsEl(q));
    }
    if (!last) btns.append(h('button', { class: 'btn', onclick: () => npcAdvance() }, '下一页 ▶'), h('button', { class: 'btn blue', title: '跳过剧情，直接到接受 / 完成', onclick: () => npcSkip() }, kt(`跳过 ${keyName('menu')}`, '跳过')));
    else if (q && U.mode === 'offer') btns.append(h('button', { class: 'btn big', onclick: () => { if (questAccept(q.id)) { npcSet(N, 'after', q.id); this.refresh('npc', N); } } }, '接受'), h('button', { class: 'btn blue', onclick: () => { sfx.click(); npcSet(N, 'greet', null, ['……是吗，那等你改变主意了再来找我吧。']); this.refresh('npc', N); } }, '拒绝'));
    else if (q && U.mode === 'done') btns.append(h('button', { class: 'btn big', onclick: () => npcFinish(N, q) }, '完成任务'));
    else if (q && U.mode === 'doing' && q.goals.some(g => g.type === 'job') && typeof jobAvailable === 'function' && jobAvailable(N)) btns.append(h('button', { class: 'btn big', onclick: () => { sfx.click(); this.open('job', N); } }, '去转职'));   // 转职任务：直接从这里打开转职窗口
    else if (U.mode !== 'greet') btns.append(h('button', { class: 'btn', onclick: () => { sfx.click(); npcSet(N, 'greet'); this.refresh('npc', N); } }, '确定'));
    const el = h('div', { class: 'npcwin', 'data-block': '1', 'data-hud': 'hide' },
      pt,
      h('div', { class: 'npctalk' }, h('div', { class: 'npcname' }, face.name, face.title ? h('span', { class: 'npctitle' }, face.title) : null), line, showExtra ? extra : null, btns),
      list);
    el._arg = N; return el;
  },
});
function npcAdvance() {
  if (!menus.isOpen('npc') || !npcUI.N) return;
  if (npcUI.finishTyping && npcUI.finishTyping()) return;   // 先把这一页的字显示完
  if (npcUI.page < npcUI.pages.length - 1) { npcUI.page++; sfx.click(); menus.refresh('npc', npcUI.N); return; }
  if (npcUI.mode === 'talk' || npcUI.mode === 'after') { npcSet(npcUI.N, 'greet', null, [npcUI.mode === 'talk' ? '还有别的事吗？' : npcGreet(npcUI.N)]); menus.refresh('npc', npcUI.N); }
}
// 跳过剧情：直接翻到最后一页（接受 / 完成任务的那页）；已经在最后一页时返回 false
function npcSkip() {
  if (!menus.isOpen('npc') || !npcUI.N) return false;
  if (npcUI.finishTyping) npcUI.finishTyping();
  if (npcUI.page >= npcUI.pages.length - 1) return false;
  npcUI.page = npcUI.pages.length - 1; sfx.click(); menus.refresh('npc', npcUI.N); return true;
}
// Esc：对话还没到最后一页时先跳到最后一页，不关窗口（捕获阶段，抢在窗口框架的 Esc 关闭之前）
addEventListener('keydown', e => {
  if (e.repeat || !(KEYMAP.menu || []).includes(e.code) || menus.top() !== 'npc' || npcUI.mode === 'greet') return;   // 闲聊的话不用跳，Esc 直接关
  if (npcSkip()) { e.preventDefault(); e.stopImmediatePropagation(); }
}, true);
function npcFinish(N, q) {
  const got = questComplete(q.id); if (!got) { sfx.error(); return; }
  const next = typeof questsOfNpc === 'function' ? questsOfNpc(N.id).find(id => questState(id) === 'avail' && QUESTS[id].pre.includes(q.id)) : null;
  // 有后续任务：直接接着说下一段（官方连续剧情的感觉）
  if (next) npcSet(N, 'offer', next); else npcSet(N, 'greet', null, [q.talk.thanks ? questFmt(q.talk.thanks) : npcGreet(N)]);
  menus.refresh('npc', N);
  menus.open('npcquest', { q, got });
}
// 键盘：X / 空格 / 回车 推进对话；最后一页时触发主按钮（接受 / 完成 / 确定）
addEventListener('keydown', e => {
  if (e.repeat || !menus.isOpen('npc') || menus.stack[menus.stack.length - 1] !== 'npc') { if (!e.repeat && menus.isOpen('npcquest') && KB_OK(e) && menus.stack[menus.stack.length - 1] === 'npcquest') { e.preventDefault(); const b = menus.wins.npcquest.querySelector('.btn'); if (b) b.click(); } return; }
  const d = KB_DIR(e);
  if (d === 'up' || d === 'down') { const L = [...menus.wins.npc.querySelectorAll('.npcmenu .qitem, .npcmenu .btn')], i = L.findIndex(x => x.classList.contains('kf')); if (L.length) { kbFocus(L, i < 0 ? (d === 'down' ? 0 : L.length - 1) : (i + (d === 'down' ? 1 : L.length - 1)) % L.length); sfx.click(); } return; }
  if (!KB_OK(e)) return;
  e.preventDefault();
  if (npcUI.finishTyping && npcUI.finishTyping()) return;
  if (npcUI.page < npcUI.pages.length - 1 || npcUI.mode === 'talk') { npcAdvance(); return; }
  const kf = menus.wins.npc && menus.wins.npc.querySelector('.npcmenu .kf'); if (kf) { kf.click(); return; }   // 用 ↑ ↓ 选中了右边的一项
  const b = menus.wins.npc && menus.wins.npc.querySelector('.qbtns .btn'); if (b) { b.click(); return; }
  const qi = npcUI.mode === 'greet' && menus.wins.npc && menus.wins.npc.querySelector('.npcmenu .qitem'); if (qi) qi.click();   // 寒暄页按 X：打开第一个任务
});

/* ---- 解除虚弱（修理 repairCost / repairAll 在装备与经济的 game/items.js） ---- */
function cureWeak() {
  const cost = 200 + game.lvl * 60;
  if (game.gold < cost) { toastMsg(`金币不足，需要 ${fmtNum(cost)} G`, '#ff6a6a'); sfx.error(); return; }
  game.gold -= cost; save.data.weak = 0; recalcStats(game.player); sfx.buff(); save.write(); toastMsg(`神的光辉驱散了虚弱（花费 ${fmtNum(cost)} G）`, '#8aff9a');
}
