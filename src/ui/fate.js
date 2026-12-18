/* =====================================================================
   命运抉择的界面：城里的入口窗、三选一、商人、这一局的牌、结算；局内 HUD（层数条、命运金、机会）和门上的字（规则在 game/fate.js）
   ===================================================================== */
// 一张牌要写的东西：{ r 稀有度, kind 小类, name, icon 节点, tags [[字, 色]], text, deal }
function fateFace(c) {
  const R = game.fate, char = (t, col) => h('span', { class: 'fch', style: `--c:${col}` }, t), sk = id => h('img', { src: skillIconSrc(id, 72), draggable: 'false' });
  const jobName = id => { const j = SKILLS[id].job; return j ? CLASSES[SKILLS[id].cls].jobs[j].name : '基础'; }, cd = id => { const S = SKILLS[id], v = R.sk[id] ? skillCdMax(game.player, S) : fateCdNow(S) * (R.rule.includes('light') && fateCdNow(S) <= 5 ? 0.8 : 1); return `冷却 ${sk1(v)} 秒`; };
  if (c.k === 'skill') return { r: c.r, kind: '新技能', name: SKILLS[c.id].name, icon: sk(c.id), tags: [[jobName(c.id), fateForeign(c.id) ? '#8fe0b0' : '#e8c26a'], [cd(c.id), '#9ab0c8'], ...skillTags(c.id).slice(0, 4).map(t => [t[0], t[1]])], text: fateSkText(c.id) };
  if (c.k === 'up') { const lv = R.sk[c.id].lv; return { r: c.r, kind: '练熟', name: SKILLS[c.id].name, icon: sk(c.id), tags: [[`${'●'.repeat(lv)}${'○'.repeat(FATE.upMax - lv)}`, '#ffd24a']], text: `这一招的伤害 +30%（现在 +${(lv - 1) * 30}%，最多 +${(FATE.upMax - 1) * 30}%）` }; }
  if (c.k === 'mod') return { r: c.r, kind: '锤炼', name: EVO_MODS[c.m].k, icon: sk(c.id), tags: [[SKILLS[c.id].name, '#ffd24a'], ...R.sk[c.id].mods.map(m => [EVO_MODS[m].k, '#8a94a4'])], text: `「${SKILLS[c.id].name}」${EVO_MODS[c.m].txt(SKILLS[c.id])}` };
  if (c.k === 'stat') { const S = FATE_STATS[c.s], had = R.st.filter(x => x[0] === c.s).length; return { r: c.r, kind: '体魄', name: S.n, icon: char(S.c, FATE_RAR[c.r][1]), tags: had ? [[`已有 ${had} 张`, '#8a94a4']] : [], text: S.t(Math.round(S.v[c.r] * 100)) }; }
  if (c.k === 'relic') return { r: c.r, kind: '遗物', name: ITEMS[c.id].name, icon: h('img', { src: itemIconSrc(c.id, 72), draggable: 'false' }), tags: [], text: FATE_RELICS[c.id][1] };
  const U = FATE_RULES[c.id]; return { r: c.r, kind: U.deal ? '命格 · 有代价' : '命格', name: U.n, icon: char(U.c, U.deal ? '#ff6a5a' : FATE_RAR[c.r][1]), tags: [], text: U.t, deal: U.deal };
}
// 牌上的技能说明：键名按手机 / 电脑换，平时学技能才有的前提（要先学某招、转职自动学会）在这里不算
const fateSkText = id => keyText(SKILLS[id].desc || '', id).replace(/需要 [^。；]*?Lv\s*\d+[。；]?/g, '').replace(/【[^】]*自动学会[^】]*】|[（(][^（()）]*自动学会[^（()）]*[）)]/g, '').trim();
// 窗口里的按钮：方向键挑、攻击 / 回车 / 空格按（刚弹出来或连按时不算，kbGate 在 ui/runloot.js）
// sel 用 | 分组，先后就是方向键走的顺序
function fateKb(el, name, sel, at = 0) {
  const gate = kbGate(), L = () => sel.split('|').flatMap(s => [...el.querySelectorAll(s)]).filter(x => x.offsetParent && !x.classList.contains('off') && !x.classList.contains('sold')); let i = at;
  el._key = e => { if (menus.top() !== name) return false; const d = KB_DIR(e), A = L(); if (!A.length) return false;
    if (d) { i = (clamp(i, 0, A.length - 1) + (d === 'left' || d === 'up' ? -1 : 1) + A.length) % A.length; kbFocus(A, i); sfx.click(); return true; }
    if (KB_OK(e)) { if (gate.hit()) { const x = kbFocus(A, clamp(i, 0, A.length - 1)); x.click(); requestAnimationFrame(() => { const B = L(); if (B.length) kbFocus(B, clamp(i, 0, B.length - 1)); }); } return true; } return false; };
  requestAnimationFrame(() => { const A = L(); if (A.length) kbFocus(A, clamp(i, 0, A.length - 1)); });
}
// 点牌 / 点货：按下去那一刻这个窗口在最上面才算（系统菜单盖着时点到露出来的一角，会先关掉系统菜单再落到牌上）
const fateTap = (name, fn) => { let ok = false; return { onpointerdown: () => { ok = menus.top() === name; }, onclick: e => { const was = ok || e.detail === 0; ok = false; if (was) fn(e); } }; };   // detail 0 = 键盘按的（fateKb 里 click()）
const fatePut = (el, ...L) => el.replaceChildren(...L.filter(x => x));
const fateTags = L => L.length ? h('div', { class: 'ftags' }, ...L.map(([t, col]) => h('i', { style: `color:${col}` }, t))) : null;

/* ---------------- 三选一 ---------------- */
const FATE_ASK = { skill: '技艺 · 选一张', forge: '锤炼 · 选一张', stat: '体魄 · 选一张', relic: '遗物 · 选一张', rule: '命格 · 选一张' };
menus.w_fatepick = function () {
  const C = fate.cur; if (!C) return null; const el = h('div', { class: 'fpk', 'data-block': '1', 'data-hud': 'keep' }), born = performance.now(), gate = kbGate();
  const draw = flip => {
    const R = game.fate, cards = C.cards.map((c, i) => { const F = fateFace(c);
      return h('button', { class: `fcard r${F.r}${F.deal ? ' deal' : ''}${C.sel === i ? ' sel' : ''}${flip ? ' flip' : ''}`, style: `--c:${FATE_RAR[F.r][1]};animation-delay:${i * 0.07}s`, 'data-i': i, ...fateTap('fatepick', () => { if (performance.now() - born < 450) return; if (onTouch() && C.sel !== i) { C.sel = i; sfx.click(); draw(); return; } fate.choose(i); }) },
        h('span', { class: 'fk' }, `${FATE_RAR[F.r][0]} · ${F.kind}`), h('span', { class: 'fic' }, F.icon), h('b', {}, F.name), fateTags(F.tags), h('span', { class: 'ft' }, F.text), onTouch() ? (C.sel === i ? h('span', { class: 'fgo' }, '就选这张') : null) : h('span', { class: 'fkey' }, String(i + 1))); });
    if (!onTouch()) cards.forEach((b, i) => this.tipOn(b, () => `<b>${escHtml(fateFace(C.cards[i]).name)}</b><br>${escHtml(fateFace(C.cards[i]).text)}`));
    fatePut(el, h('div', { class: 'fhd' }, h('span', { class: 'fl' }, `第 ${R.n} 层`), h('b', {}, C.o.title || FATE_ASK[C.kind]), h('span', { class: 'fl r' }, `命运金 ${R.gold}`)), h('div', { class: 'fcards' }, ...cards), onTouch() ? h('div', { class: 'small dim', style: 'text-align:center' }, '点一下看全文，再点一下拿走') : null,
      h('div', { class: 'fft' }, h('button', { class: 'btn' + (R.rr > 0 ? '' : ' off'), 'data-rr': '1', onclick: () => { if (fate.reroll()) draw(true); else sfx.error(); } }, `重抽（剩 ${R.rr}）`, onTouch() ? null : h('span', { class: 'kbd' }, 'R')), C.o.noSkip ? null : h('button', { class: 'btn', 'data-skip': '1', onclick: () => fate.skip() }, `都不要，换 ${R.rule.includes('greed') ? 30 : 15} 命运金`), fateSkN(R) ? h('button', { class: 'btn', onclick: () => { sfx.open(); menus.show('fatebag'); } }, '我的牌') : null));
  };
  el._key = e => {   // 打怪时还按着攻击键：攻击键要先用方向键选中过才算，避免一开窗就选掉
    const n = C.cards.length, d = /^(Digit|Numpad)([1-3])$/.exec(e.code), a = actionsOf(e.code), k = e.code === 'ArrowLeft' || a.includes('left') ? -1 : e.code === 'ArrowRight' || a.includes('right') ? 1 : 0;
    if (e.code === 'Escape' || menus.top() !== 'fatepick') return false; if (performance.now() - born < 700) return true;   // 刚弹出来时手还在按打怪的键：吞掉，不算选牌
    if (d) { if (gate.hit()) fate.choose(+d[2] - 1); return true; } if (k) { C.sel = C.sel < 0 ? (k > 0 ? 0 : n - 1) : (C.sel + k + n) % n; sfx.click(); draw(); return true; }
    if (e.code === 'KeyR') { if (!gate.hit()) return true; if (fate.reroll()) draw(true); else sfx.error(); return true; }
    if ((e.code === 'Enter' || a.includes('attack') || a.includes('confirm')) && C.sel >= 0) { if (gate.hit()) fate.choose(C.sel); return true; } return false;
  };
  draw(true); sfx.open(); return el;
};
/* ---------------- 商人 ---------------- */
menus.w_fateshop = function () {
  if (!fate.shop) return null; const bd = h('div', { class: 'fshop' });
  const draw = () => { const R = game.fate; fatePut(bd, h('div', { class: 'row', style: 'justify-content:space-between' }, h('span', { class: 'dim' }, '罐子商人：「路还长着呢，带点什么？」'), h('b', { style: 'color:#ffe070' }, `命运金 ${R.gold}`)),
    h('div', { class: 'fsl' }, ...fate.shop.map((g, i) => { const F = g.card ? fateFace(g.card) : { r: 0, kind: '杂货', name: g.n, icon: h('span', { class: 'fch', style: '--c:#e8c26a' }, g.n[0]), tags: [], text: g.t };
      const b = h('button', { class: 'fsi' + (g.sold ? ' sold' : R.gold < g.price ? ' poor' : ''), style: `--c:${FATE_RAR[F.r][1]}`, 'data-i': i, ...fateTap('fateshop', () => { if (fate.buy(i)) draw(); }) }, h('span', { class: 'fic' }, F.icon), h('span', { class: 'fsx' }, h('span', { class: 'fk' }, F.kind), h('b', {}, F.name), fateTags(F.tags.slice(0, 2)), h('span', { class: 'ft' }, F.text)), h('span', { class: 'fpr' }, g.sold ? '卖掉了' : `${g.price}`)); if (!onTouch()) this.tipOn(b, () => `<b>${escHtml(F.name)}</b><br>${escHtml(F.text)}`); return b; })),
    h('button', { class: 'btn big', onclick: () => menus.close('fateshop') }, '走了，继续往上')); };
  draw(); fateKb(bd, 'fateshop', '.fsi|.btn.big');
  const W = this.win('罐子商人', bd, { w: 44, block: true, drag: false }); W._key = bd._key; return W;
};
{ const c0 = menus.close; menus.close = function (n) { const was = n === 'fateshop' && this.isOpen(n) && fate.shop; c0.apply(this, arguments); if (was) { fate.shop = null; const dg = game.dungeon; if (game.fate && dg && dg.next && !dg.doorsOpen) dg.next(); } }; }
{ const t0 = menus.closeTop; menus.closeTop = function () { if (this.top() === 'fatepick' || this.top() === 'fateshop') { this.show('system'); return; } if (this.top() === 'fateend') return; return t0.apply(this, arguments); }; }   // Esc 不能把三选一关掉
/* ---------------- 这一局的牌：技能（能换格子）、属性合计、遗物、命格 ---------------- */
menus.w_fatebag = function () {
  const R = game.fate; if (!R) return null; let from = -1; const bd = h('div', { class: 'fbag' });
  const draw = () => {
    const X = fate.X, p = game.player, S = [], add = (k, v) => S.push(h('span', {}, k, h('b', {}, v)));
    for (const k in FATE_STATS) { const D = FATE_STATS[k], v = D.mul ? 1 - X[k] : X[k]; if (v > 0.001) add(D.n, D.t(Math.round(v * 100)).replace(/^[^+−]*/, '').replace('，当场补上这一截', '')); }
    const slot = (id, i) => h('div', { class: 'fsk' + (id ? '' : ' no') + (from === i ? ' from' : ''), 'data-i': i, onclick: () => { if (from < 0) { if (!id) return; from = i; } else { const q = R.bar[from]; R.bar[from] = R.bar[i]; R.bar[i] = q; from = -1; } sfx.click(); draw(); } }, id ? h('img', { src: skillIconSrc(id, 56), draggable: 'false' }) : null, h('i', {}, onTouch() ? '' : keyName('s' + i)));
    const rows = fateSkIds(R).map(id => { const K = R.sk[id], el = h('div', { class: 'fbr' }, h('img', { src: skillIconSrc(id, 48), draggable: 'false' }), h('b', {}, SKILLS[id].name), h('span', { class: 'small dim' }, SKILLS[id].job ? CLASSES[R.cls].jobs[SKILLS[id].job].name : '基础'), K.lv > 1 ? h('span', { class: 'small', style: 'color:#ffd24a' }, `伤害 +${(K.lv - 1) * 30}%`) : null, fateTags(K.mods.map(m => [EVO_MODS[m].k, '#ffb347']))); this.tipOn(el, () => skillTipHtml(id)); return el; });
    const line = (ic, n, t, col) => h('div', { class: 'fbl' }, ic, h('span', {}, h('b', { style: `color:${col}` }, n), '　', t));
    fatePut(bd, h('div', { class: 'row', style: 'justify-content:space-between;flex-wrap:wrap' }, h('b', { style: 'color:#ffe8a8' }, `第 ${R.n} / ${FATE.floors} 层${R.heat ? ` · 刻度 ${R.heat}` : ''}`), h('span', { class: 'dim' }, `命运金 ${R.gold} · 重来 ${R.lives} 次 · 重抽 ${R.rr} 次`)),
      h('div', { class: 'fsec' }, '技能', h('span', { class: 'small dim' }, from < 0 ? '点两格可以对调位置' : '再点一格，和它对调')), h('div', { class: 'fbar' }, ...[0, 1, 2, 3, 4, 5, 12, 6, 7, 8, 9, 10, 11, 13].map(i => slot(R.bar[i], i))), h('div', { class: 'fbrs' }, ...rows),
      S.length ? h('div', { class: 'fsec' }, '体魄') : null, S.length ? h('div', { class: 'fst' }, ...S) : null,
      R.rel.length ? h('div', { class: 'fsec' }, '遗物') : null, ...R.rel.map(k => line(h('img', { src: itemIconSrc(k, 40), draggable: 'false' }), ITEMS[k].name, FATE_RELICS[k][1], FATE_RAR[FATE_RELICS[k][0]][1])),
      R.rule.length ? h('div', { class: 'fsec' }, '命格') : null, ...R.rule.map(k => line(h('span', { class: 'fch s', style: `--c:${FATE_RULES[k].deal ? '#ff6a5a' : FATE_RAR[FATE_RULES[k].r][1]}` }, FATE_RULES[k].c), FATE_RULES[k].n, FATE_RULES[k].t, FATE_RAR[FATE_RULES[k].r][1])));
  };
  draw(); return this.win('我的牌', bd, { w: 40 });
};
/* ---------------- 结算 ---------------- */
menus.w_fateend = function () {
  const r = fate.res, R = game.fate; if (!r || !R) return null; const F = fate.data(), tm = `${Math.floor(r.t / 60)} 分 ${r.t % 60} 秒`, P = FATE_PRIZES.filter(P => fate.canClaim(P));
  const out = again => { const heat = r.first ? r.heat + 1 : r.heat; Promise.resolve(fate.back()).then(() => { if (again) fate.start(Math.min(heat, fate.data().heat)); else menus.show('fate'); }); };
  const el = h('div', { class: 'fend' + (r.win ? ' win' : ''), 'data-block': '1' }, h('div', { class: 'fbig' }, r.win ? '登顶' : `停在第 ${R.n} 层`), h('div', { class: 'dim' }, r.win ? '二十层都走完了' : r.n ? `打完了 ${r.n} 层` : '第一层就倒下了，换个搭配再来'),
    h('div', { class: 'fen' }, ...[['用时', tm], ['打倒', `${r.kills} 个`], ['最高连击', String(r.combo)], ['本周最高', `${F.best} 层`]].map(([a, b]) => h('span', {}, a, h('b', {}, b)))),
    h('div', { class: 'fems' }, ...fateSkIds(R).map(id => h('img', { src: skillIconSrc(id, 48), title: SKILLS[id].name, draggable: 'false' })), ...R.rel.map(k => h('img', { src: itemIconSrc(k, 48), title: ITEMS[k].name, draggable: 'false' })), ...R.rule.map(k => h('span', { class: 'fch s', title: FATE_RULES[k].n, style: `--c:${FATE_RULES[k].deal ? '#ff6a5a' : FATE_RAR[FATE_RULES[k].r][1]}` }, FATE_RULES[k].c))),
    r.first ? h('div', { style: 'color:#ffd24a' }, `命运刻度 ${r.heat + 1} 开放了`) : null, P.length ? h('div', { style: 'color:#8aff9a' }, `回城可以领 ${P.map(x => x.n + ' 层').join('、')} 的每周奖励`) : null,
    h('div', { class: 'row', style: 'justify-content:center;gap:.7em' }, h('button', { class: 'btn big', 'data-again': '1', onclick: () => { sfx.click(); out(true); } }, r.first ? `挑战刻度 ${r.heat + 1}` : '再来一局'), h('button', { class: 'btn big', 'data-home': '1', onclick: () => { sfx.click(); out(false); } }, '回城镇')));
  fateKb(el, 'fateend', '[data-again],[data-home]'); sfx[r.win ? 'clear' : 'open'](); return el;
};
/* ---------------- 城里的入口窗 ---------------- */
menus.w_fate = function () {
  const bd = h('div', { class: 'ftw' }); let heat = fate.data().heat;
  const draw = () => {
    const F = fate.data(), run = F.run, why = fate.why(), chips = FATE_HEAT.map((t, i) => h('button', { class: 'fhc' + (i === heat ? ' on' : '') + (i > F.heat ? ' no' : ''), title: i > F.heat ? `打通刻度 ${i - 1} 开放` : t, onclick: () => { if (i > F.heat) { toastMsg(`打通刻度 ${i - 1} 才开放`, '#ffd0a0'); return; } heat = i; sfx.click(); draw(); } }, String(i)));
    const prize = P => { const ok = fate.canClaim(P), got = F.got.includes(P.n); return h('div', { class: 'fpz' + (got ? ' got' : ok ? ' ok' : '') }, h('b', {}, `${P.n} 层`), h('span', { class: 'fpi' }, ...P.items.map(([k, n]) => { const im = h('span', { class: 'fit' }, h('img', { src: itemIconSrc(k, 44), draggable: 'false' }), h('i', {}, '×' + n)); this.tipOn(im, () => `<b>${escHtml(ITEMS[k].name)}</b>`); return im; }), h('span', { class: 'small' }, `${fmtNum(P.gold)} 金币`, h('br'), game.lvl < MAX_LVL ? `经验 ${Math.round(P.exp * 100)}%` : '')), got ? h('span', { class: 'dim small' }, '领过了') : h('button', { class: 'btn' + (ok ? '' : ' off'), 'data-claim': P.n, onclick: () => { if (fate.claim(P)) { toastMsg(`领到命运抉择 ${P.n} 层的奖励`, '#ffe070'); draw(); } else sfx.error(); } }, '领取')); };
    fatePut(bd, h('div', { class: 'fl1' }, h('p', {}, '二十层，每一层打完三选一：学一招、给一招加效果、练属性、拿遗物，或者换一种命格。同一大职业的技能都能学，不管你是哪个转职。'), h('p', { class: 'dim' }, '不看装备，不耗疲劳。里面不会自己回血，打完一层回一点；倒下有一次重来的机会，再倒就结算。中途回城会停在这一层。'), h('p', { class: 'dim' }, '打怪攒命运金，到罐子商人那儿买东西；每次三选一能重抽，开局一次，打赢一个领主多一次。'),
      h('div', { class: 'frec' }, h('span', {}, '本周最高', h('b', {}, `${F.best} 层`)), h('span', {}, '历史最高', h('b', {}, `${F.top} 层`)), F.time[heat] ? h('span', {}, `刻度 ${heat} 最快`, h('b', {}, `${Math.floor(F.time[heat] / 60)}:${String(F.time[heat] % 60).padStart(2, '0')}`)) : null),
      h('div', { class: 'fhr' }, h('span', { class: 'dim' }, '命运刻度'), ...chips), h('div', { class: 'small', style: 'color:#ffb0a0;min-height:1.4em' }, heat ? FATE_HEAT.slice(1, heat + 1).map(t => t.replace('再加：', '')).join('；') : F.heat ? '没有加难' : '打通一次，下一个刻度就开放'),
      run ? h('div', { class: 'frun' }, h('span', {}, `上一局停在第 ${run.n} 层${run.heat ? `（刻度 ${run.heat}）` : ''}`), h('span', { class: 'fems' }, ...Object.keys(run.sk).filter(id => SKILLS[id]).map(id => h('img', { src: skillIconSrc(id, 40), title: SKILLS[id].name, draggable: 'false' })))) : null,
      why ? h('div', { style: 'color:#ffb0a0' }, why) : null,
      h('div', { class: 'row', style: 'gap:.6em' }, run ? h('button', { class: 'btn big' + (why ? ' off' : ''), 'data-go': 'resume', onclick: () => fate.resume() }, `接着打第 ${run.n} 层`) : null,
        h('button', { class: 'btn big' + (why ? ' off' : ''), 'data-go': 'new', onclick: () => { if (run) this.ask({ title: '重新开一局', text: `上一局停在第 ${run.n} 层，重开就接不上了。`, okText: '重新开', danger: true, ok: () => { fate.giveUp(); fate.start(heat); } }); else fate.start(heat); } }, run ? '重新开一局' : '进去'))),
      h('div', { class: 'fl2' }, h('div', { class: 'fsec' }, '每周奖励', h('span', { class: 'small dim' }, '按这周最高层数，每份一周领一次')), ...FATE_PRIZES.map(prize)));
  };
  draw(); fateKb(bd, 'fate', '[data-go]|.fhc|[data-claim]'); const W = this.win('命运抉择', bd, { w: 58 }); W._key = bd._key; return W;
};
menus.DUEL_OK.add('fatepick').add('fateshop').add('fatebag').add('fateend');
TM_ICON.fate = 'M7 3.5h9.5v13H7zM4.5 7v13.5H14M11.8 7l2.4 3-2.4 3-2.4-3z'; TM_DOT.fate = () => fate.dot();
// 局内的系统菜单：先回城（进度留着）和放弃这一局分开；城里多一个入口
{ const ws0 = menus.w_system; menus.w_system = function () {
  const B = (t, cls, fn, hint) => h('button', { class: 'btn' + (cls ? ' ' + cls : ''), onclick: () => { sfx.click(); fn(); } }, t, hint ? h('span', { class: 'kbd' }, hint) : null), to = n => () => { this.close('system'); this.show(n); };
  if (game.fate && !onTouch()) return this.win('系统菜单', h('div', { class: 'col sysmenu' }, B('继续游戏', 'big', () => this.close('system'), 'Esc'), menus.isOpen('fateend') ? null : B('我的牌', '', to('fatebag'), keyName('skills')), B('游戏设置', '', to('settings'), keyName('settings')), B('操作说明', '', to('help')),
    B('先回城（进度留着）', 'blue', () => { this.close('system'); fate.leave(); }), B('放弃这局', 'red', () => fate.askQuit())), { w: 20 });
  const el = ws0.apply(this, arguments), col = el && el.querySelector('.sysmenu'); if (col && game.scene === 'town' && game.player && game.job && game.lvl >= FATE.minLv) col.insertBefore(h('button', { class: 'btn', 'data-fate': 1, onclick: () => { sfx.click(); to('fate')(); } }, '命运抉择', fate.dot() ? h('span', { class: 'kbd', style: 'color:#ff8a6a' }, '有奖励') : null), col.children[2] || null); return el; }; }
fate.askQuit = () => menus.ask({ title: '放弃这局', text: '就到这里，结算这一局？', okText: '放弃', danger: true, ok: () => { menus.closeAll(); game.paused = false; fate.end(false); } });
NPC_SERVICES.fate = { label: '命运抉择', run: () => menus.open('fate') };
// 局内按 I / K / M：看这一局的牌（背包、加点在里面没用，存档也停写着）
{ const u0 = uiKey; uiKey = function (a) { if (game.fate && ['inv', 'skills', 'status', 'quests', 'map', 'pvp'].includes(a) && menus.top() !== 'ask') { const was = menus.isOpen('fatebag'); if (was) menus.close('fatebag'); else if (!menus.isOpen('fateend')) menus.open('fatebag'); sfx[was ? 'click' : 'open'](); return; } return u0(a); }; }

/* ---------------- 局内 HUD ---------------- */
FateRun.prototype.drawUI = function (c) {
  const R = this.R, n = R.n, rm = this.room, K = FATE_DOORS[rm.kind], S = DUNGEONS[rm.src], x1 = 1880, w = 400;
  c.fillStyle = 'rgba(8,6,10,.72)'; c.fillRect(x1 - w - 12, 18, w + 24, 132);
  uiText(`第 ${n} 层`, x1 - w, 52, { size: 30, color: '#ffe8a8', sw: 5, weight: 900 }); uiText(`${R.heat ? `刻度 ${R.heat} · ` : ''}${S.name}`, x1, 50, { size: 20, align: 'right', color: '#d8cdb8', sw: 4 });
  for (let i = 1; i <= FATE.floors; i++) {   // 层数条：方点是普通层，菱形是领主
    const x = x1 - w + 10 + (i - 1) * (w - 20) / (FATE.floors - 1), b = FATE.bossAt.includes(i), r = b ? 9 : 5.5; c.save(); c.translate(x, 80); c.rotate(b ? Math.PI / 4 : 0); c.fillStyle = i < n ? '#e8b84a' : i === n ? '#fff' : b ? '#5a2420' : '#332c38'; c.fillRect(-r, -r, r * 2, r * 2); if (i === n) { c.strokeStyle = '#ffd24a'; c.lineWidth = 3; c.strokeRect(-r - 3, -r - 3, r * 2 + 6, r * 2 + 6); } c.restore();
  }
  uiText(K.n, x1 - w, 130, { size: 20, color: K.col, sw: 4 }); uiText(`命运金 ${R.gold}`, x1 - 170, 130, { size: 20, align: 'right', color: '#ffe070', sw: 4 }); uiText(`重来 ×${R.lives}${R.rule.includes('deny') && R.deny ? ' 不屈' : ''}`, x1, 130, { size: 20, align: 'right', color: R.lives ? '#bfe8bf' : '#ff9a8a', sw: 4 });
  { const P = this.roomRule, Q = P && !rm.cleared && ROOM_RULES[P.kind], s = Q && Q.hud && Q.hud(P); if (s) uiText(s, x1, 178, { size: 20, align: 'right', color: '#ffe8a8', sw: 4 }); }
  const bt = game.t - this.banT; if (bt < 2.2 && !fate.cur && !bossIntro.b && this.state === 'play') { const a = clamp(bt / 0.25, 0, 1) * clamp((2.2 - bt) / 0.5, 0, 1); c.globalAlpha = a; uiText(`第 ${n} 层`, 960, 300, { size: 76, align: 'center', color: '#ffe8a8', sw: 10, weight: 900 }); uiText(`${S.name} · ${K.n}`, 960, 346, { size: 28, align: 'center', color: K.col, sw: 6 }); c.globalAlpha = 1; }
  if (this.state === 'fall') { const deny = R.rule.includes('deny') && R.deny > 0; c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(0, 0, 1920, 1080); uiText(deny ? '不屈' : R.lives > 0 ? '重来一次' : '命运到此为止', 960, 500, { size: 68, align: 'center', color: deny || R.lives > 0 ? '#ffe070' : '#ff6a6a', sw: 9, weight: 900 }); }
  if (this.state === 'play' && !menus.top()) drawToastBanner(c);
};
FateRun.prototype.drawDoors = function (c) {
  const rm = this.room; if (rm.kind === 'rest' || rm.kind === 'shop') this.drawHost(c, rm.kind); if (!this.doorsOpen) return;
  const D0 = rm.doors; Dungeon.prototype.drawDoors.call(this, c);
  const W = game.room.x1, T = onTouch(); for (const d in D0) { const K = FATE_DOORS[D0[d].kind], X = d === 'left' ? sx(12) + 8 : d === 'right' ? sx(W - 12) - 8 : sx(W / 2), Y = d === 'up' ? sy(0, 0) - 84 : d === 'down' ? sy(DEPTH, 0) - (T ? 170 : 140) : sy(DEPTH / 2, 0) - 132, bob = Math.sin(game.t * 2.4 + (d === 'up' ? 1 : 0)) * 2;
    const a = `${T ? { left: '← ', right: '→ ', up: '↑ ', down: '↓ ' }[d] : ''}${K.n}`, b = `${DUNGEONS[D0[d].src].name} · ${K.t}`; c.save(); c.font = '600 12px "PingFang SC","Microsoft YaHei",sans-serif'; const tw = Math.max(c.measureText(b).width, 60) + 46;
    let x = clamp(X - tw / 2, 6, WW - tw - 6), y = Y - 18 + bob; if (T && d === 'right') y = 96 + bob; else if (T && x + tw > WW * 0.56 && y > WH * 0.4) x = Math.max(6, WW * 0.56 - tw);   // 手机：右下是技能圆键，右门的牌子挂到右上，下门的往左让
    c.fillStyle = 'rgba(12,8,14,.84)'; c.fillRect(x, y, tw, 38); c.fillStyle = K.col; c.fillRect(x, y, 3, 38); c.save(); c.translate(x + 22, y + 19); c.rotate(Math.PI / 4); c.strokeStyle = K.col; c.lineWidth = 1.5; c.strokeRect(-9.5, -9.5, 19, 19); c.restore();
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = K.col; c.font = '900 14px "PingFang SC","Microsoft YaHei",sans-serif'; c.fillText(K.c, x + 22, y + 20); c.textAlign = 'left'; c.fillText(a, x + 40, y + 12); c.fillStyle = '#e8dfd0'; c.font = '600 12px "PingFang SC","Microsoft YaHei",sans-serif'; c.fillText(b, x + 40, y + 28); c.restore(); }
};
// 泉水的赛丽亚、商人土罐：站在房间中间
FateRun.prototype.drawHost = function (c, k) {
  const im = IMG[k === 'rest' ? 'world/npc_seria' : 'world/npc_tuguan'], X = sx(game.room.x1 * 0.26), Y = sy(DEPTH * 0.3, 0), hh = 112; c.save();   // 站在左半边，不挡上下两扇门
  c.globalCompositeOperation = 'lighter'; const g = c.createRadialGradient(0, 0, 0, 0, 0, 1), col = k === 'rest' ? '120,240,220' : '255,210,110'; g.addColorStop(0, `rgba(${col},.5)`); g.addColorStop(1, `rgba(${col},0)`); c.save(); c.translate(X, Y); c.scale(120, 34); c.fillStyle = g; c.fillRect(-1, -1, 2, 2); c.restore();
  for (let i = 0; i < 10; i++) { const q = (game.t * 0.4 + i / 10) % 1, a = i * 2.4; c.fillStyle = `rgba(${col},${0.8 * (1 - q)})`; c.fillRect(X + Math.cos(a) * 70 * (1 - q * 0.4), Y + Math.sin(a) * 18 - q * 80, 2, 5); }
  c.globalCompositeOperation = 'source-over'; if (im && im.width && artOk(k === 'rest' ? 'world/npc_seria' : 'world/npc_tuguan')) { const w = hh * im.width / im.height; c.drawImage(im, X - w / 2, Y - hh, w, hh); }
  uiTextWorld2(c, k === 'rest' ? '赛丽亚' : '罐子商人', X, Y - hh - 6, '#ffe8a8'); c.restore();
};
addStyle(`
.fpk{position:absolute;inset:0;font-size:1.1em;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1.1em;background:radial-gradient(ellipse at 50% 45%,rgba(18,12,24,.72),rgba(4,2,8,.93) 75%);pointer-events:auto}
.fhd{display:flex;align-items:baseline;gap:1.6em;color:#ffe8a8}.fhd b{font-size:1.9em;font-weight:900;letter-spacing:.06em;text-shadow:0 .06em .2em #000}.fhd .fl{min-width:8em;text-align:right;color:#cdbfae}.fhd .fl.r{text-align:left;color:#ffe070}
.fcards{display:flex;gap:1.3em;align-items:stretch}
.fcard{position:relative;width:15.5em;min-height:21em;display:flex;flex-direction:column;align-items:center;gap:.5em;padding:.9em 1em 2.2em;font-family:inherit;font-size:1em;color:#d9d2e2;text-align:center;cursor:pointer;background:linear-gradient(180deg,color-mix(in srgb,var(--c) 20%,#15101b),#15101b 46%,#0e0a13);border:.14em solid color-mix(in srgb,var(--c) 62%,#2a2430);border-radius:.5em;box-shadow:0 .5em 1.4em rgba(0,0,0,.6),inset 0 0 0 .28em #0e0a13,inset 0 0 0 .34em color-mix(in srgb,var(--c) 34%,transparent);transition:transform .14s,box-shadow .14s}
.fcard.flip{animation:fflip .34s cubic-bezier(.2,.8,.3,1.1) backwards}@keyframes fflip{from{opacity:0;transform:perspective(60em) rotateY(80deg) translateY(1.4em)}}
.fcard:hover,.fcard.sel{transform:translateY(-.5em);box-shadow:0 .9em 2em rgba(0,0,0,.7),0 0 1.6em color-mix(in srgb,var(--c) 55%,transparent),inset 0 0 0 .28em #0e0a13,inset 0 0 0 .36em var(--c)}
.fcard .fk,.fsi .fk{font-size:.84em;font-weight:800;color:var(--c);letter-spacing:.08em}.fcard>b{font-size:1.3em;font-weight:900;color:#fff;line-height:1.25}
.fic{display:flex;align-items:center;justify-content:center}.fcard .fic{margin:.35em 0 .1em}.fcard .fic img{width:4.4em;height:4.4em;border-radius:.3em;border:.12em solid color-mix(in srgb,var(--c) 70%,#222);image-rendering:auto}
.fch{display:flex;align-items:center;justify-content:center;width:2.2em;height:2.2em;margin:.5em;font-size:1.65em;font-weight:900;color:var(--c);position:relative}.fch::before{content:'';position:absolute;inset:.16em;transform:rotate(45deg);border:.07em solid var(--c);background:color-mix(in srgb,var(--c) 14%,#120d18);z-index:-1}.fch{z-index:0}.fch.s{font-size:1em;margin:0;flex:none;width:2.4em;height:2.4em}
.ftags{display:flex;flex-wrap:wrap;gap:.3em;justify-content:center}.ftags i{font-style:normal;font-size:.78em;font-weight:700;background:rgba(255,255,255,.07);border-radius:.25em;padding:.05em .45em}
.ft{font-size:.92em;line-height:1.5}.fcard .ft{text-align:left;display:-webkit-box;-webkit-line-clamp:6;-webkit-box-orient:vertical;overflow:hidden}.fcard .fk+.fic+b+.ft{text-align:center}
.fkey{position:absolute;left:50%;bottom:.5em;transform:translateX(-50%);min-width:1.6em;border-radius:.25em;background:rgba(0,0,0,.5);border:.08em solid color-mix(in srgb,var(--c) 45%,#333);color:var(--c);font-weight:900}
.fgo{position:absolute;left:.8em;right:.8em;bottom:.6em;padding:.35em 0;border-radius:.3em;background:var(--c);color:#140d08;font-weight:900}
.fcard.deal{background:linear-gradient(180deg,#3a1512,#170d12 46%,#0e0a13)}.fft{display:flex;gap:.7em}.fft .kbd{margin-left:.5em}
.fshop{display:flex;flex-direction:column;gap:.6em}.fsl{display:grid;grid-template-columns:1fr 1fr;gap:.5em}
.fsi{display:flex;gap:.6em;align-items:center;text-align:left;padding:.5em .6em;border:.1em solid color-mix(in srgb,var(--c) 45%,#2a2430);border-radius:.35em;background:#17121d;color:#cfc6d8;font-family:inherit;font-size:1em;cursor:pointer;min-width:0}.fsi:hover{border-color:var(--c)}.fsi.poor .fpr{color:#ff8a7a}.fsi.sold{opacity:.4;cursor:default}
.fsi .fic img{width:3em;height:3em}.fsi .fch{font-size:1.2em;margin:0}.fsx{display:flex;flex-direction:column;gap:.15em;flex:1;min-width:0}.fsx b{color:#fff}.fsx .ft{font-size:.82em;line-height:1.35;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}.fsx .ftags{justify-content:flex-start}.fpr{font-weight:900;color:#ffe070;font-size:1.1em;white-space:nowrap}
.fbag{display:flex;flex-direction:column;gap:.5em;max-height:34em;overflow-y:auto;padding-right:.3em;scrollbar-width:thin;scrollbar-color:#6a5436 #120e16}
.fsec{display:flex;align-items:baseline;gap:.8em;color:#e8c26a;font-weight:900;border-bottom:.08em solid rgba(232,194,106,.25);padding-bottom:.15em}
.fbar{display:grid;grid-template-columns:repeat(7,1fr);gap:.35em}.fsk{position:relative;aspect-ratio:1;max-height:3.6em;border:.1em solid #4a4050;border-radius:.25em;background:#120e16;cursor:pointer;display:flex;align-items:center;justify-content:center}.fsk img{width:2.8em;height:2.8em}.fsk i{position:absolute;right:.2em;bottom:0;font-style:normal;font-size:.75em;font-weight:800;color:#ffe8a8;text-shadow:0 0 .2em #000,0 0 .2em #000}.fsk.from{border-color:#ffd24a;box-shadow:0 0 .6em rgba(255,210,74,.6)}
.fbrs{display:grid;grid-template-columns:1fr 1fr;gap:.3em .8em}.fbr{display:flex;align-items:center;gap:.5em;flex-wrap:wrap}.fbr img{width:2em;height:2em}
.fst{display:flex;flex-wrap:wrap;gap:.3em 1.2em;color:#cdbfae}.fst b{margin-left:.4em;color:#8aff9a}
.fbl{display:flex;gap:.6em;align-items:center;font-size:.95em;line-height:1.45}.fbl img{width:2.2em;height:2.2em;flex:none}
.fend{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:34em;max-width:94%;padding:1.4em 1.8em 1.5em;display:flex;flex-direction:column;gap:.75em;text-align:center;background:linear-gradient(180deg,#1c1420,#0e0a12);border:.12em solid #7a6a5a;border-radius:.5em;box-shadow:0 1em 3em rgba(0,0,0,.8);pointer-events:auto}.fend.win{border-color:#ffd24a;box-shadow:0 0 3em rgba(255,210,74,.35)}
.fbig{font-size:2.3em;font-weight:900;color:#cfd8e0}.fend.win .fbig{color:#ffe08a}.fen{display:flex;justify-content:center;gap:1.8em;color:#b8ab98}.fen b{display:block;color:#fff;font-size:1.15em}
.fems{display:flex;flex-wrap:wrap;gap:.3em;justify-content:center;align-items:center}.fems img{width:2.4em;height:2.4em;border-radius:.2em}
.ftw{display:grid;grid-template-columns:1.15fr 1fr;gap:1.4em}.fl1,.fl2{display:flex;flex-direction:column;gap:.6em;min-width:0}.fl1 p{margin:0;line-height:1.6}
.frec{display:flex;gap:1.6em;color:#b8ab98}.frec b{display:block;font-size:1.3em;color:#ffe8a8}
.fhr{display:flex;align-items:center;gap:.4em}.fhc{width:2em;height:2em;border:.1em solid #6a5436;border-radius:.3em;background:#1a130d;color:#f0dcb0;font-family:inherit;font-weight:900;cursor:pointer}.fhc.on{border-color:#ffb52e;background:#6a3a12;color:#fff}.fhc.no{opacity:.35}
.frun{display:flex;flex-direction:column;gap:.3em;padding:.5em .7em;border-left:.2em solid #ffb52e;background:rgba(255,181,46,.08)}.frun .fems{justify-content:flex-start}
.fpz{display:grid;grid-template-columns:3.4em 1fr auto;align-items:center;gap:.6em;padding:.4em .5em;border:.1em solid #3a3040;border-radius:.3em;background:#14101a}.fpz.ok{border-color:#ffd24a;background:#2a2012}.fpz.got{opacity:.5}.fpz>b{color:#ffe8a8}
.fpi{display:flex;align-items:center;gap:.4em}.fit{position:relative;display:flex}.fit img{width:2.4em;height:2.4em}.fit i{position:absolute;right:.1em;bottom:-.1em;font-style:normal;font-size:.75em;font-weight:900;color:#fff;text-shadow:0 0 .2em #000,0 0 .2em #000}
body.touchui .fcard{width:17em;min-height:18em;padding-bottom:2.8em}body.touchui .fcard .ft{-webkit-line-clamp:5}body.touchui .fpk{gap:.6em}
`);
// 局里不弹“换上更好的装备”卡片（真装备一律不动）
{ const ok0 = gearup.ok; gearup.ok = function () { return !game.fate && ok0.call(this); }; }
addStyle('body .fcard.sel .ft,body.touchui .fcard.sel .ft{-webkit-line-clamp:unset;display:block;max-height:15em;overflow-y:auto}');   // 选中的那张显示全文（手机点一下、键盘方向键）
