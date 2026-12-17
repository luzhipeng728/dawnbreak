/* =====================================================================
   本局收获：这一局捡到 / 翻到的东西记在 dg.loot 上，结算画面左边按品级列出来（史诗单独亮相），能换的标 ▲ 并可以一键换上。
   还有：结算 / 选图 / NPC 菜单的键盘操作（kbGate 防止连按攻击键打完领主时误触）
   ===================================================================== */
const runLoot = {
  of: dg => dg.loot || (dg.loot = { gold: 0, list: [] }),
  on() { const dg = game.dungeon; return dg && game.scene === 'dungeon' && !(dg.def && dg.def.story) ? dg : null; },
  add(it) {
    const dg = this.on(); if (!dg || !it || it.kind === 'quest') return; const L = this.of(dg).list;
    const n = it.n || 1, same = it.kind !== 'equip' && L.find(x => x.key === it.key);
    if (same) same.n += n; else L.push({ key: it.key, name: it.name, rar: it.rar || 0, kind: it.kind, n, it });   // 数量当场记下：同种材料之后会并进背包里的那一堆
  },
  // 史诗 → 装备 → 材料；同类按品级从高到低
  sorted(dg) { const w = x => (x.kind === 'equip' ? 100 + x.rar * 10 + (x.it.lvl || 0) / 100 : x.rar * 10); return this.of(dg).list.slice().sort((a, b) => w(b) - w(a)); },
  // 每个部位最值得换上的一件（规则同“好装备提示”：会拆掉套装效果的不劝）
  upgrades(dg) {
    const best = {}; if (!game.player) return [];
    for (const x of this.of(dg).list) { if (x.kind !== 'equip') continue; const C = gearup.better(x.it); if (C && (!best[x.it.slot] || C.total > best[x.it.slot].gain)) best[x.it.slot] = { it: x.it, gain: C.total }; }
    return Object.values(best);
  },
  wearBest(dg) {
    let n = 0; for (let k = 0; k < 12; k++) { const U = this.upgrades(dg).sort((a, b) => b.gain - a.gain)[0]; if (!U || !inv.wear(U.it)) break; gearup.drop(U.it); n++; toastMsg(`换上了 ${U.it.name}`, RARITY[U.it.rar || 0].col, 'log'); }   // 换一件就重新比一次：套装、主武器会影响别的部位
    if (n) save.write(); return n;
  },
  panel(dg) {
    const el = h('div', { id: 'runloot' }); el._draw = () => this.draw(el, dg); el._draw(); return el;
  },
  draw(el, dg) {
    const L = this.sorted(dg), G = this.of(dg), eq = L.filter(x => x.kind === 'equip'), mt = L.filter(x => x.kind !== 'equip'), old = el._seen || 0, up = this.upgrades(dg); el._seen = L.length;
    const anim = i => old ? '' : `animation-delay:${Math.min(i, 14) * 70 + 350}ms`;
    const tip = (r, it) => { r.addEventListener('mousemove', ev => { if (!onTouch()) showItemTip(it, ev); }); r.addEventListener('mouseleave', hideItemTip); r.addEventListener('click', () => { if (onTouch()) touchItemTip(it, el); }); return r; };
    const row = (x, i) => {
      const C = inv.items.includes(x.it) ? equipCompare(x.it) : null, worn = inv.equip[x.it.slot] === x.it, ep = x.rar >= 5;
      const tag = worn ? h('span', { class: 'cmp on' }, '已换上') : C && C.v === 'up' && x.it.lvl > game.lvl ? h('span', { class: 'cmp na' }, `Lv.${x.it.lvl}`) : C && C.v === 'up' ? h('span', { class: 'cmp up' }, `▲${Math.max(1, Math.round(C.total * 100))}%`) : C && C.v === 'na' ? h('span', { class: 'cmp na' }, '别的职业') : null;
      const r = h('div', { class: 'lr' + (ep ? ' ep' : x.rar === 4 ? ' lg' : '') + (old ? ' still' : ''), style: anim(i) }, h('img', { src: itemIconURL(x.it), alt: '' }), h('span', { class: `nm q${x.rar}` }, x.name), tag);
      return tip(r, x.it);
    };
    const mat = (x, i) => tip(h('div', { class: 'lm' + (old ? ' still' : ''), style: anim(i + eq.length) }, h('img', { src: itemIconURL(x.it), alt: '' }), h('b', {}, fmtNum(x.n))), x.it);
    el.replaceChildren(...[
      h('div', { class: 'hd' }, '本局收获', G.gold ? h('span', { class: 'gold' }, `${fmtNum(G.gold)} G`) : null),
      L.length ? null : h('div', { class: 'dim small' }, '这一局没捡到东西'),
      eq.length ? h('div', { class: 'ls' }, eq.map(row)) : null,
      mt.length ? h('div', { class: 'ms' }, mt.map(mat)) : null,
      up.length ? h('button', { class: 'btn sm wear', 'data-kh': 'G', onclick: e => { e.currentTarget.blur(); if (this.wearBest(dg)) { sfx.pickup(); el._draw(); } } }, `换上更好的 ${up.length} 件`) : null,
    ].filter(Boolean));
  },
};
for (const ev of ['pickup', 'gotItem']) bus.on(ev, e => runLoot.add(e.item));
bus.on('gold', e => { const dg = runLoot.on(); if (dg && e && e.n > 0) runLoot.of(dg).gold += e.n; });

/* ---- 窗口键盘操作 ---- */
const KB_OK = e => (KEYMAP.attack || []).includes(e.code) || e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space';
const KB_DIR = e => { for (const a of ['left', 'right', 'up', 'down']) if ((KEYMAP[a] || []).includes(e.code) || e.code === 'Arrow' + a[0].toUpperCase() + a.slice(1)) return a; return null; };
// 打领主时都在连按攻击键：窗口刚弹出来、或者手还没停（两次间隔太短）时按的都不算
const kbGate = (open = 700, gap = 380) => { let t0 = performance.now() + open, last = 0; return { hit() { const n = performance.now(), ok = n > t0 && n - last > gap; last = n; return ok; }, hold(ms) { t0 = performance.now() + ms; } }; };
const kbFocus = (list, i) => { list.forEach((e, k) => e.classList.toggle('kf', k === i)); const e = list[i]; if (e && e.scrollIntoView) e.scrollIntoView({ block: 'nearest' }); return e; };

addStyle(`
#runloot{position:absolute;left:3%;top:50%;transform:translateY(-50%);width:21em;font-size:1.08em;max-height:76%;display:flex;flex-direction:column;gap:.5em;padding:.7em .8em;background:linear-gradient(180deg,rgba(34,26,32,.94),rgba(14,10,16,.94));border:.1em solid #6a5436;border-radius:.4em;box-shadow:0 .4em 1.6em rgba(0,0,0,.6);text-align:left}
#runloot .hd{display:flex;justify-content:space-between;font-weight:900;color:#ffe8a8;border-bottom:.08em solid rgba(232,194,106,.35);padding-bottom:.35em}
#runloot .ls{display:flex;flex-direction:column;gap:.22em;overflow-y:auto;min-height:0}
#runloot .lr{display:flex;align-items:center;gap:.5em;padding:.18em .35em;border-radius:.25em;background:rgba(0,0,0,.28);font-size:.88em;font-weight:700}
#runloot .lr img{width:1.9em;height:1.9em;flex:none}#runloot .lr .nm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#runloot .cmp{font-size:.86em;font-weight:900;white-space:nowrap}#runloot .cmp.up{color:#5dff6a}#runloot .cmp.on{color:#8fe8ff}#runloot .cmp.na{color:#8a8090;font-weight:600}
#runloot .lr.lg{background:linear-gradient(90deg,rgba(255,140,40,.2),rgba(0,0,0,.28))}
#runloot .lr.ep{font-size:1.06em;padding:.4em .45em;background:linear-gradient(90deg,rgba(255,206,70,.34),rgba(120,70,10,.22));box-shadow:0 0 0 .08em #ffd23a,0 0 1.1em rgba(255,206,70,.5)}#runloot .lr.ep img{width:2.5em;height:2.5em;filter:drop-shadow(0 0 .35em rgba(255,220,120,.9))}
#runloot .lr,#runloot .lm{animation:rlin .28s ease-out both}#runloot .lr.ep{animation:rlep .6s cubic-bezier(.2,1.5,.4,1) both}#runloot .still{animation:none}
@keyframes rlin{from{opacity:0;transform:translateX(-1.2em)}}@keyframes rlep{0%{opacity:0;transform:scale(1.5);filter:brightness(3)}60%{filter:brightness(1.6)}}
#runloot .ms{display:flex;flex-wrap:wrap;gap:.3em;overflow-y:auto;max-height:8.6em;flex:none}
#runloot .lm{position:relative;width:2.5em;height:2.5em;background:rgba(0,0,0,.35);border:.07em solid #3a3040;border-radius:.25em;display:flex;align-items:center;justify-content:center}#runloot .lm img{width:2em;height:2em}
#runloot .lm b{position:absolute;right:.15em;bottom:-.05em;font-size:.68em;text-shadow:0 0 .2em #000,0 0 .2em #000,0 .08em 0 #000}
#runloot .wear{align-self:center}
#dom:has(#runloot) #achpop{left:auto;right:calc(var(--u) * 24px);top:calc(var(--u) * 24px);transform:none;align-items:flex-end}
body:not(.touchui) [data-kh]::after{content:attr(data-kh);margin-left:.5em;font-size:.72em;padding:0 .4em;border:.08em solid rgba(255,230,160,.4);border-radius:.2em;color:#e8dcc0;opacity:.8;font-weight:600}
body:not(.touchui) .kf{outline:.16em solid #ffe070;outline-offset:.12em;box-shadow:0 0 1em rgba(255,214,90,.55)}.card.kf{outline:none;box-shadow:none}body:not(.touchui) .card.kf .in{box-shadow:0 0 0 .16em #ffe070,0 0 1.2em rgba(255,210,100,.8)}
body.touchui #runloot{left:1%;width:13.5em;font-size:1em;padding:.4em .5em;max-height:92%;gap:.3em}body.touchui #runloot .ms{max-height:5.4em}
#result .more{display:flex;gap:1.2em;align-items:center;font-size:.9em;color:#c8bca8}
`);
