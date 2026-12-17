/* =====================================================================
   技能窗的「技能进化」页：6 招，每招左右两张卡片二选一，再点一次取消（规则在 game/skill_evo.js）
   ===================================================================== */
// 换上这种形态以后冷却变成多少（按现在的冷却缩减算）
function evoCdText(id, f) {
  const S = SKILLS[id], m = game.player && game.player.cdMul || 1, a = sk1((S.cd || 0) * m);
  if (f.stackN) return S.charges ? '' : `每 ${sk1(a * EVO_MODS.stack.set.reload)} 秒补 1 次`;
  return f.cd === 1 ? '' : `冷却 ${a} → ${sk1(a * f.cd)} 秒`;
}
function evoPanel(rf) {
  save.data.evoSeen = evoPoints();   // 来看过了：红点灭掉，下次得到新的点再亮
  const L = SKILL_EVO[game.job], got = evoPoints(), left = evoLeft(), nx = EVO_LV[got];
  if (!L) return h('div', { class: 'skempty dim' }, game.job ? '这个转职还没有技能进化' : '转职以后，从 Lv.30 开始可以给主力技能选形态');
  const pips = h('span', { class: 'evpips' }, EVO_LV.map((l, i) => h('i', { class: i < got - left ? 'use' : i < got ? 'has' : '', title: `Lv.${l}` }, i < got ? '' : String(l))));
  const card = (id, k) => {
    const f = EVO_BY_ID[id][k], on = evoPick(id) === k, cd = evoCdText(id, f), can = on || evoPick(id) || left > 0;
    return h('button', { class: 'evc' + (on ? ' on' : '') + (can ? '' : ' no'), style: `--c:${f.col}`, 'data-evo': id + ':' + k, onclick: () => { evoChoose(id, k); rf(); } },
      h('span', { class: 'n' }, f.n, ...f.mods.map(x => h('i', {}, EVO_MODS[x].k)), on ? h('em', {}, '✓ 使用中') : null),
      ...f.txt.map(t => h('span', { class: 't' }, t)), cd ? h('span', { class: 't c' }, cd) : null);
  };
  return h('div', { class: 'evwrap' },
    h('div', { class: 'evhd' }, h('b', {}, `进化点 ${left} / ${got}`), pips, h('span', { class: 'small dim' }, nx ? `Lv.${nx} 再得 1 点 · ` : '', '随时免费换，再点一次取消；决斗场不生效')),
    h('div', { class: 'evlist', 'data-scroll': '1' }, L.map(id => {
      const lv = game.skillLv[id] || 0, ic = h('div', { class: 'skic' + (lv ? '' : ' unl') }, h('img', { src: skillIconSrc(id, 56), draggable: 'false' })); menus.tipOn(ic, () => skillTipHtml(id));
      return h('div', { class: 'evrow' + (evoPick(id) ? ' set' : '') }, h('div', { class: 'evs' }, ic, h('b', {}, SKILLS[id].name), h('span', { class: 'small dim' }, lv ? `Lv.${lv}` : `Lv.${SKILLS[id].lvReq} 可学`)), card(id, 1), card(id, 2));
    })));
}
addStyle(`
.evwrap{display:flex;flex-direction:column;gap:.5em;min-width:0}
.evhd{display:flex;align-items:center;gap:.8em;flex-wrap:wrap}.evhd>b{color:#9fe8ff;font-size:1.05em}
.evpips{display:flex;gap:.45em}.evpips i{width:1.25em;height:1.25em;transform:rotate(45deg);border:.1em solid #4a4458;background:#17131d;font-style:normal;font-size:.8em;font-weight:800;color:#8a8498;display:flex;align-items:center;justify-content:center;line-height:1}
.evpips i.has{background:linear-gradient(135deg,#8af0ff,#2a8ac8);border-color:#c8f6ff;box-shadow:0 0 .5em #4ac8ff}.evpips i.use{background:#2a4a5a;border-color:#5a9ab8}
.evlist{display:flex;flex-direction:column;gap:.4em;max-height:30em;overflow-y:auto;padding-right:.2em;scrollbar-width:thin;scrollbar-color:#6a5436 #120e16}
.evrow{display:grid;grid-template-columns:7.6em minmax(0,1fr) minmax(0,1fr);gap:.45em;padding:.35em;border:.1em solid #3a3040;border-radius:.3em;background:#14101a}.evrow.set{border-color:#5a6a80}
.evs{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.15em;text-align:center;min-width:0}.evs b{color:#ffe8a8;font-size:.9em;line-height:1.25}
.evc{display:flex;flex-direction:column;align-items:flex-start;justify-content:flex-start;gap:.15em;text-align:left;padding:.45em .6em;border:.12em solid #3a3446;border-radius:.3em;background:#1b1622;color:#cfc6d8;font-family:inherit;font-size:1em;cursor:pointer;min-width:0}
.evc:hover{border-color:color-mix(in srgb,var(--c) 60%,#3a3446)}.evc.no{opacity:.55}
.evc .n{font-weight:900;color:var(--c);display:flex;flex-wrap:wrap;gap:.35em;align-items:center}.evc .n i{font-style:normal;font-size:.72em;font-weight:800;padding:0 .4em;border-radius:.25em;color:#e8e0f0;background:rgba(255,255,255,.09)}
.evc .n em{font-style:normal;font-size:.75em;color:#8aff9a}.evc .t{font-size:.84em;line-height:1.4}.evc .t.c{color:#ffd98a}
.evc.on{border-color:var(--c);background:color-mix(in srgb,var(--c) 14%,#1b1622);box-shadow:inset 0 0 1.2em color-mix(in srgb,var(--c) 22%,transparent)}.evc.on .t{color:#f4eefa}
body.touchui .evc .t{font-size:1.02em}body.touchui .evc .n{font-size:1.1em}body.touchui .evc .n i{font-size:.85em}
#menubar button.dot,.sktab.dot{position:relative}#menubar button.dot::after,.sktab.dot::after{content:'';position:absolute;right:.25em;top:.25em;width:.5em;height:.5em;border-radius:50%;background:#ff4a3a;box-shadow:0 0 .3em #ff4a3a}
`);
