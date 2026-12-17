/* =====================================================================
   怪物图鉴：窗口（beast）、第一次见到新怪的小卡片、倒下时的"谁打倒了我"（规则在 game/beast.js，文字在 content/monsters/guide.js）
   打开：系统菜单 / 手机菜单的「怪物图鉴」、物品栏的「怪物」、进地下城窗口里"这里的怪"那一排
   ===================================================================== */
addStyle(`
.beastw>.bd>.col{gap:.45em}
.beastw .btop{display:flex;gap:.8em;align-items:center;font-size:.88em}.beastw .btop b{color:#ffe070}.beastw .btop input{flex:1;min-width:8em}
.beastw .bbody{display:flex;gap:.6em;height:29em;min-height:0}
.beastw .blist{width:12.5em;flex:none;overflow:auto;display:flex;flex-direction:column;gap:.18em;padding-right:.2em}
.beastw .barea{font-size:.76em;color:#b89a6a;font-weight:900;padding:.5em .2em .1em;letter-spacing:.08em}
.beastw .bdg{position:relative;display:flex;gap:.4em;align-items:center;padding:.32em .5em;border-radius:.25em;border:.08em solid #2e2838;background:#15111a;cursor:pointer;font-size:.86em}
.beastw .bdg:hover{border-color:#8a6a3a}.beastw .bdg.on{border-color:#ffd23a;background:linear-gradient(#4a3618,#221608);color:#ffe8a8}
.beastw .bdg span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.beastw .bdg small{color:#9a8f7c}.beastw .bdg.full small{color:#ffd23a}
.beastw .bdot{width:.55em;height:.55em;border-radius:50%;background:#ff4a3a;box-shadow:0 0 .35em #ff4a3a;flex:none}
.beastw .bmid{flex:1;min-width:0;display:flex;flex-direction:column;gap:.4em}
.beastw .bgrid{flex:1;min-height:0;overflow:auto;display:grid;grid-template-columns:repeat(auto-fill,minmax(6.3em,1fr));gap:.4em;align-content:start;padding-right:.2em}
.bcard{position:relative;display:flex;flex-direction:column;align-items:center;gap:.1em;padding:.3em .2em .35em;border-radius:.35em;border:.1em solid #332a3c;background:linear-gradient(#1c1622,#120e17);cursor:pointer;min-width:0}
.bcard:hover{border-color:#8a6a3a}.bcard.on{border-color:#fff1b8;box-shadow:0 0 .5em rgba(255,220,120,.4)}.bcard.s5{border-color:#d8a030;background:linear-gradient(#33270f,#171007)}
.bcard canvas{width:4.8em;height:4.4em}.bcard b{font-size:.8em;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.bcard .no{color:#6a6072}
.bcard .lord{position:absolute;left:.25em;top:.25em;font-size:.62em;font-weight:900;color:#ffb0a0;background:#4a1410;border:.08em solid #a04030;border-radius:.25em;padding:0 .35em}
.bstar{font-size:.7em;letter-spacing:.02em;color:#ffd23a;white-space:nowrap}.bstar i{font-style:normal;color:#3e3648}
.beastw .bgift{display:flex;gap:.4em}.beastw .bgift>div{flex:1;display:grid;grid-template-columns:1fr auto;align-items:center;gap:.05em .4em;min-height:3.2em;box-sizing:border-box;font-size:.78em;padding:.3em .5em;border-radius:.3em;border:.08em solid #2e2838;background:#15111a;color:#9a8f7c;min-width:0}
.beastw .bgift>div.can{border-color:#ffd23a;color:#ffe8a8}.beastw .bgift .rw{grid-column:1}.beastw .bgift .st{grid-column:2;grid-row:1/3}
.beastw .bdet{width:20em;flex:none;overflow:auto;display:flex;flex-direction:column;gap:.4em;padding-right:.2em}
.beastw .bstage{position:relative;border-radius:.35em;border:.08em solid #3a3040;background:radial-gradient(ellipse at 50% 88%,#3a2e26 0,#1a1420 55%,#0d0a11);flex:none}.beastw .bstage canvas{display:block;width:100%;height:auto}
.beastw .bstage .mv{position:absolute;left:.6em;top:.4em;font-size:.8em;color:#ffe8a8;font-weight:800;text-shadow:0 0 .3em #000}
.beastw .bname{font-size:1.15em;font-weight:900;color:#ffe8a8;display:flex;align-items:center;gap:.5em}.beastw .bname .bstar{font-size:.75em}
.beastw .bline{font-size:.88em;line-height:1.5}.beastw .bline b{display:inline-block;color:#8ad0ff;margin-right:.5em}.beastw .bline.how b{color:#ffd23a}.beastw .bline.lock{color:#746a7c}.beastw .bline.lock b{color:#746a7c}
.beastw .bchips{display:flex;flex-wrap:wrap;gap:.25em}.beastw .bchips span{font-size:.76em;font-weight:800;padding:.1em .5em;border-radius:.9em;border:.08em solid #4a3c2c;background:#1c1620;color:#d8c8a8;white-space:nowrap}
.beastw .bpip{display:grid;grid-template-columns:3em 1fr;gap:.1em .5em;font-size:.82em;align-items:center}.beastw .bpip i{display:inline-block;width:1.5em;height:.5em;border-radius:.15em;background:#2c2534;margin-right:.18em}.beastw .bpip i.on{background:#e0a040}
.beastw .bat a{color:#9ac8f0;cursor:pointer;margin-right:.7em;font-size:.84em;white-space:nowrap}.beastw .bat a:hover{color:#fff}
.bhere{display:flex;flex-wrap:wrap;gap:.25em;align-items:center}.bhere .bth{width:2.7em;height:2.5em;border:.08em solid #3a3040;border-radius:.25em;background:#15111a;cursor:pointer}.bhere .bth:hover{border-color:#ffd23a}.bhere .bth.lordb{border-color:#a04030}.bhere .bth canvas{width:100%;height:100%;display:block}
#beastcard{position:absolute;left:calc(var(--u) * 12px);top:calc(var(--u) * 300px);z-index:3;display:flex;flex-direction:column;gap:.35em;pointer-events:none}
#beastcard .p{display:flex;gap:.55em;align-items:center;padding:.3em .8em .3em .4em;border-radius:.45em;background:linear-gradient(90deg,rgba(18,13,9,.94),rgba(18,13,9,.72));border-left:.22em solid #8ad0ff;color:#f0e2c8;box-shadow:0 .15em .6em rgba(0,0,0,.5);animation:bcin .25s ease-out;max-width:24em}
#beastcard .p.lordp{border-color:#ff7a5a}#beastcard .p.out{opacity:0;transform:translateX(-1em);transition:.3s}
#beastcard canvas{width:3em;height:2.8em;flex:none}#beastcard b{display:block;color:#ffe8a8;font-size:.95em}#beastcard span{display:block;font-size:.84em;line-height:1.35}#beastcard .how{color:#ffd23a}
body.touchui #beastcard{top:calc(var(--u) * 110px);font-size:1.2em}
@keyframes bcin{from{opacity:0;transform:translateX(-1.2em)}}
#dom:has(#result) #beastcard,#dom:has(.win) #beastcard{display:none}
body.touchui .beastw{height:calc(var(--u) * 1080px)}body.touchui .beastw>.bd{flex:1;min-height:0;overflow:hidden;display:flex;flex-direction:column}body.touchui .beastw>.bd>.col{flex:1;min-height:0}body.touchui .beastw .bbody{flex:1;height:auto}
body.touchui .beastw .bdg{min-height:30px}
`);
const BEASTW = { dg: null, kind: null, q: '', gen: 0, at: null };
const beastStars = k => { const n = beast.star(k); return h('span', { class: 'bstar' }, '★'.repeat(n), h('i', {}, '★'.repeat(5 - n))); };
/* 缩略图：只用站姿那一张；没见过的画成剪影。图没下好先空着，下好了补上 */
function beastThumb(k, px = 96, dark) {
  const cv = h('canvas', { width: px, height: Math.round(px * 0.92) }), A = MON_ART[k], key = A && `spr/${A[0]}/idle`, has = key && ASSET_SRC[key];
  const put = () => {
    const x = cv.getContext('2d'), W1 = cv.width, H1 = cv.height; x.clearRect(0, 0, W1, H1);
    if (has) {
      const o = A[1] || {}; let im = tintImg(key, o.hue || 0, o.bright || 1, o.sat || 1, o.only); if (!im || !im.width) return; if (dark) im = sprSil(im, '#352c40');
      const s = Math.min((W1 - 6) / im.width, (H1 - 4) / im.height); x.imageSmoothingQuality = 'high'; x.drawImage(im, (W1 - im.width * s) / 2, H1 - 2 - im.height * s, im.width * s, im.height * s); return;
    }
    const D = MON[k], p = {}; samplePose(D.clips.idle, 0, p); p.__f = 1; const s = Math.min((H1 - 10) / (D.h * 1.15), (W1 - 8) / (Math.max(D.w || 30, 30) * 2)); x.translate(W1 / 2, H1 - 5); x.scale(s, s);
    try { D.model().draw(x, p, 0, {}); } catch (e) { return; }
    if (dark) { x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#352c40'; x.fillRect(0, 0, W1, H1); }
  };
  if (has && !artOk(key)) loadArtKeys([key]).then(() => { if (artOk(key)) put(); }); else put();
  return cv;
}
/* 会动的大图：站一会儿，出招解锁以后轮着把每一招做一遍 */
function beastStage(k, cv, label) {
  const D = MON[k], gen = ++BEASTW.gen, full = beast.star(k) >= 3;
  const run = () => {
    if (gen !== BEASTW.gen || !cv.isConnected) return;
    const model = D.model(), C = D.clips, moves = []; if (full) for (const a of D.attacks || []) if (a.clip && C[a.clip] && !moves.some(m => m[0] === a.clip)) moves.push([a.clip, beastMove(a)]);
    const x = cv.getContext('2d'), pose = {}, H1 = D.h * (D.scale || 1), s = Math.min(cv.height * 0.66 / H1, 5.2), t0 = performance.now(); let i = -1, at = t0, clip = 'idle', dur = 1.5;
    const step = now => {
      if (gen !== BEASTW.gen || !cv.isConnected) return; requestAnimationFrame(step);
      if (now - at > dur * 1000 && moves.length) { at = now; if (clip === 'idle') { i = (i + 1) % moves.length; clip = moves[i][0]; dur = clamp(C[clip].dur || 1, 0.6, 2); label.textContent = moves[i][1]; } else { clip = 'idle'; dur = 1; label.textContent = ''; } }
      for (const q in pose) delete pose[q]; samplePose(C[clip] || C.idle, (now - at) / 1000, pose); pose.__f = 1;
      x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, cv.width, cv.height); x.fillStyle = 'rgba(0,0,0,.4)'; x.beginPath(); x.ellipse(cv.width * 0.5, cv.height * 0.9, Math.min(150, (D.shadowR || 20) * s * 1.1), 11, 0, 0, TAU); x.fill();
      x.translate(cv.width * 0.5, cv.height * 0.9); x.scale(s * (D.scale || 1), s * (D.scale || 1)); model.draw(x, pose, (now - t0) / 1000, {});
    };
    requestAnimationFrame(step);
  };
  const need = monBundles([k]); if (need.some(b => Object.keys(ASSET_SRC).some(a => ASSET_BUNDLE[a] === b && !artOk(a)))) { label.textContent = '加载中……'; loadBundles(need).then(() => { label.textContent = ''; run(); }); } else requestAnimationFrame(run);
}
const beastMove = a => BEAST_MV[a.ms] || BEAST_MV['c:' + a.clip] || '攻击';
// 出招列表：同名的合并，后面带上会附加的状态 / 属性
function beastMoves(k) {
  const M = new Map(); for (const a of MON[k].attacks || []) { const n = beastMove(a), p = a.p || {}, S = M.get(n) || new Set(); if (p.status && STATUS_NAME[p.status]) S.add(STATUS_NAME[p.status]); if (ELEM_NAME_MS[p.elem]) S.add(ELEM_NAME_MS[p.elem] + '属性'); if (p.down) S.add('倒地'); M.set(n, S); }
  return [...M].map(([n, S]) => n + (S.size ? '（' + [...S].join('、') + '）' : ''));
}
// 血量 / 攻击 / 速度：和同类（小怪比小怪、领主比领主）比，排在第几档
const beastRankV = {};
function beastRank(k, f) {
  const b = beastIndex().boss.has(k), id = f + b, L = beastRankV[id] ??= Object.keys(beastIndex().at).filter(q => beastIndex().boss.has(q) === b).map(q => MON[q][f] || 0).sort((x, y) => x - y), v = MON[k][f] || 0;
  return clamp(Math.ceil((L.filter(x => x < v).length + L.filter(x => x <= v).length) / 2 / L.length * 5), 1, 5);
}
function beastDetail(el, k) {
  const s = beast.star(k), B = beast.data(), D = MON[k], boss = beastIndex().boss.has(k), G = BEAST_GUIDE[k], n = B.k[k] || 0, nd = beast.need(k), left = i => `再打倒 ${nd[i] - n} ${boss ? '次' : '只'}`;
  if (!s) return h('div', { class: 'bdet' }, h('div', { class: 'bstage', style: 'display:grid;place-items:center;padding:1.2em 0' }, (() => { const c = beastThumb(k, 220, true); c.style.cssText = 'width:11em;height:10em'; return c; })()), h('div', { class: 'bname' }, '？？？'), h('div', { class: 'bline lock' }, '还没见过。去 ' + beastIndex().at[k].slice(0, 3).map(d => DUNGEONS[d].name).join('、') + ' 找找。'));
  const T = boss && D.msBossTraits || D.msTraits || {}, cv = h('canvas', { width: 600, height: 400 }), mv = h('div', { class: 'mv' }), V = voxOf(k), L = MON_LINES[k] ?? (V && MON_LINES['@' + V.fam]), row = (b, t, cls = '') => h('div', { class: 'bline ' + cls }, h('b', {}, b), t);
  beastStage(k, cv, mv);
  const chips = []; if (T.weakTo) chips.push(`怕${ELEM_NAME_MS[T.weakTo.elem]}：伤害 ×${T.weakTo.mult || 2}`); if (T.immune && T.immune.length) chips.push('不吃：' + T.immune.map(i => STATUS_NAME[i]).filter(Boolean).join('、')); if (T.sa === 'always') chips.push('一直霸体'); if (T.rooted) chips.push('不会走动'); if (D.elem && ELEM_NAME_MS[D.elem]) chips.push(ELEM_NAME_MS[D.elem] + '属性');
  const pip = (nm, f) => [h('span', {}, nm), h('span', {}, [1, 2, 3, 4, 5].map(i => h('i', { class: i <= beastRank(k, f) ? 'on' : '' })))];
  const says = L ? [...new Set([...(L.a || []), ...(L.s || [])])].slice(0, 3) : [];
  return h('div', { class: 'bdet', 'data-sk': 'bt' + k },
    h('div', { class: 'bstage' }, cv, mv),
    h('div', { class: 'bname' }, D.name, beastStars(k)),
    h('div', { class: 'small dim' }, `打倒 ${n} ${boss ? '次' : '只'}` + (B.d[k] ? ` · 被它打倒 ${B.d[k]} 次` : '') + (s < 5 ? ` · ${left(s - 1)}升一星` : ' · 老对手')),
    row('会什么', G.a), beast.knows(k) ? row('怎么打', G.c, 'how') : row('怎么打', left(0) + '就知道了（被它打倒一次也会知道）', 'lock'),
    s >= 3 ? [h('div', { class: 'bchips' }, [...beastMoves(k), ...chips].map(t => h('span', {}, t))), h('div', { class: 'bpip' }, pip('血量', 'hp'), pip('攻击', 'atk'), pip('脚程', 'speed'))] : row('出招', left(1) + '就能看到每一招的动作', 'lock'),
    s >= 4 ? h('div', { class: 'bline' }, h('b', {}, '叫声'), V ? [['a', '发现你'], ['s', '出招'], ['h', '挨打'], ['d', '倒下']].map(([st, nm]) => h('button', { class: 'btn sm', style: 'margin-right:.3em', onclick: () => monVoice.cry({ kind: k, x: cam.x + WW / 2 }, st) }, nm)) : '不出声', says.length ? h('div', { class: 'dim' }, says.map(t => `“${t}”`).join(' ')) : null) : row('叫声', left(2) + '解锁', 'lock'),
    h('div', { class: 'bat' }, h('b', { class: 'small', style: 'color:#b89a6a;margin-right:.6em' }, '出没'), beastIndex().at[k].map(d => h('a', { onclick: () => { BEASTW.dg = d; BEASTW.q = ''; sfx.click(); el._render(); } }, DUNGEONS[d].name))));
}
function beastTake(el, list) { const G = beast.take(list); if (G) { sfx.coin(); toastMsg(`图鉴奖励：${beastGiftText(G)}`, '#ffe070', 'log'); } el._render(); }
const beastGiftText = G => `${fmtNum(G.gold)} G${G.coins ? ` + 复活币 ×${G.coins}` : ''}`;
Object.assign(menus, {
  w_beast(arg) {
    if (!save.data || !game.player) return null;
    const I = beastIndex(), cur = game.dungeon && game.dungeon.def.id; if (arg && arg.dungeon) { BEASTW.dg = arg.dungeon; BEASTW.kind = arg.kind || null; BEASTW.q = ''; } else if (cur && I.dg[cur] && BEASTW.at !== cur) { BEASTW.dg = cur; BEASTW.kind = null; BEASTW.q = ''; } BEASTW.at = cur;   // 换了一张图再打开：翻到这张图
    if (!I.dg[BEASTW.dg]) BEASTW.dg = I.groups[0][1][0];
    const el = itemWin('beast', '怪物图鉴', el => {
      const all = Object.keys(I.at), met = all.filter(k => beast.star(k)), q = BEASTW.q.trim().toLowerCase(), hit = k => beast.star(k) && MON[k].name.toLowerCase().includes(q), dgHit = id => DUNGEONS[id].name.toLowerCase().includes(q);
      const search = h('input', { class: 'txt', type: 'search', placeholder: '搜怪物 / 地下城的名字', value: BEASTW.q }); let comp = false;
      const apply = () => { BEASTW.q = search.value; BEASTW.kind = null; el._render(); const n = el.querySelector('.btop input'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); };
      search.addEventListener('keydown', e => { if (e.key === 'Escape' && !search.value) { e.preventDefault(); e.stopPropagation(); menus.close('beast'); } });   // 框里有字：Esc 先清字；空的：关窗口
      search.addEventListener('compositionstart', () => { comp = true; }); search.addEventListener('compositionend', () => { comp = false; apply(); }); search.addEventListener('input', e => { if (!comp && !e.isComposing) apply(); });
      const gl = beast.gifts(), top = h('div', { class: 'btop' }, h('span', {}, '见过 ', h('b', {}, `${met.length}/${all.length}`)), h('span', {}, '老对手 ', h('b', {}, met.filter(k => beast.star(k) >= 5).length)), search, gl.length > 1 ? h('button', { class: 'btn sm', 'data-gift': 'all', onclick: () => beastTake(el, beast.gifts()) }, `全部领取（${gl.length}）`) : h('span', { class: 'small dim' }, '所有角色共用'));
      const list = h('div', { class: 'blist', 'data-sk': 'bl' }, I.groups.map(([a, ids]) => { const L = ids.filter(id => !q || dgHit(id) || I.dg[id].some(hit)); return L.length ? [h('div', { class: 'barea' }, a), L.map(id => { const [n, m] = beast.sum(id); return h('div', { class: 'bdg' + (id === BEASTW.dg ? ' on' : '') + (n === m ? ' full' : ''), 'data-dg': id, onclick: () => { BEASTW.dg = id; BEASTW.kind = null; sfx.click(); el._render(); } }, h('span', {}, DUNGEONS[id].name), [0, 1, 2].some(i => beast.canTake(id, i)) ? h('em', { class: 'bdot' }) : null, h('small', {}, `★${n}/${m}`)); })] : null; }).flat(2).filter(Boolean));
      const fromQ = q && all.some(hit) && !dgHit(BEASTW.dg), kinds = fromQ ? all.filter(hit) : I.dg[BEASTW.dg]; if (!kinds.includes(BEASTW.kind)) BEASTW.kind = kinds.find(k => beast.star(k)) || kinds[0];
      const grid = h('div', { class: 'bgrid', 'data-sk': 'bg' }, kinds.map(k => { const s = beast.star(k); return h('div', { class: `bcard s${s}${k === BEASTW.kind ? ' on' : ''}`, 'data-k': k, onclick: () => { BEASTW.kind = k; sfx.click(); el._render(); } }, beastThumb(k, 120, !s), I.boss.has(k) ? h('span', { class: 'lord' }, '领主') : null, s ? h('b', {}, MON[k].name) : h('b', { class: 'no' }, '？？？'), beastStars(k)); }));
      const [n, m] = beast.sum(BEASTW.dg), got = beast.data().r[BEASTW.dg] || 0;
      const gifts = fromQ ? null : h('div', { class: 'bgift' }, BEAST_GIFT.map((g, i) => { const can = beast.canTake(BEASTW.dg, i); return h('div', { class: can ? 'can' : '' }, h('b', {}, `★${Math.ceil(m * g)}`), h('span', { class: 'rw' }, beastGiftText(beast.gift(BEASTW.dg, i))), got & 1 << i ? h('span', { class: 'st' }, '已领') : can ? h('button', { class: 'btn sm st', 'data-gift': i, onclick: () => beastTake(el, [[BEASTW.dg, i]]) }, '领取') : h('span', { class: 'st' }, `还差 ${Math.ceil(m * g) - n}`)); }));
      return [top, h('div', { class: 'bbody' }, list, h('div', { class: 'bmid' }, h('div', { class: 'small', style: 'color:#ffe8a8;font-weight:800' }, fromQ ? `找到 ${kinds.length} 种` : `${DUNGEONS[BEASTW.dg].name}　Lv.${DUNGEONS[BEASTW.dg].lvl[0]}~${DUNGEONS[BEASTW.dg].lvl[1]}`), grid, gifts), beastDetail(el, BEASTW.kind))];
    }, { w: 62 });
    el.classList.add('beastw'); setTimeout(() => { const on = el.querySelector('.bdg.on'); if (on) on.scrollIntoView({ block: 'center' }); }, 0);
    return el;
  },
});
/* 进地下城窗口里的"这里的怪"：点一只就翻到它那一页 */
function beastHere(id) {
  const L = beastIndex().dg[id]; if (!L) return null; const [n, m] = beast.sum(id);
  return h('div', {}, h('div', { class: 'small dim', style: 'margin-bottom:.2em' }, `这里的怪（图鉴 ★${n}/${m}）`),
    h('div', { class: 'bhere' }, L.map(k => h('div', { class: 'bth' + (beastIndex().boss.has(k) ? ' lordb' : ''), title: beast.star(k) ? MON[k].name : '？？？', 'data-k': k, onclick: () => { sfx.click(); menus.close('beast'); menus.show('beast', { dungeon: id, kind: k }); } }, beastThumb(k, 64, !beast.star(k))))));
}
/* ---- 入口 ---- */
{ const ws0 = menus.w_system; menus.w_system = function () { const el = ws0.apply(this, arguments), col = el && el.querySelector('.sysmenu'); if (col && game.player && !game.duel) col.insertBefore(h('button', { class: 'btn', 'data-beast': 1, onclick: () => { sfx.click(); this.close('system'); this.show('beast'); } }, '怪物图鉴', beast.anyGift() ? h('span', { class: 'kbd', style: 'color:#ff8a6a' }, '有奖励') : null), col.children[2] || null); return el; }; }

/* ---- 第一次见到新怪：左边弹一张小卡片（最多同时三张，几秒就走） ---- */
const beastCard = {
  on: [],
  tick() {
    const now = performance.now(), Q = beast.cards, team = coop.state === 'play' ? 1 + coop.mates.size : 0;
    for (const c of this.on) { if (now > c.end && !c.out) { c.out = true; c.el.classList.add('out'); setTimeout(() => c.el.remove(), 320); } }
    this.on = this.on.filter(c => now < c.end + 320);
    if (!Q.length) return; if (!uiPref('beastCard') || !game.dungeon || game.dungeon.def.story) { Q.length = 0; return; }
    if (this.on.filter(c => !c.out).length >= (onTouch() || team ? 2 : 3) || prologue.on || game.paused || game.player && game.player.dead) return;
    const k = Q.shift(), boss = beastIndex().boss.has(k); let box = document.getElementById('beastcard'); if (!box) dom.append(box = h('div', { id: 'beastcard' }));
    box.style.top = team ? `calc(var(--u) * ${Math.max(158 + team * 60, onTouch() ? 0 : 300)}px)` : '';   // 组队时让到队友血条下面（net/coop.js 左侧队伍面板）
    const el = h('div', { class: 'p' + (boss ? ' lordp' : ''), 'data-k': k }, beastThumb(k, 90), h('div', {}, h('b', {}, MON[k].name), h('span', {}, BEAST_GUIDE[k].a)));
    box.append(el); this.on.push({ el, end: now + 5200 + (boss ? 1500 : 0) });
  },
};
bus.on('charLeave', () => { beast.cards.length = 0; });
bus.on('artBack', () => { if (menus.isOpen('beast')) menus.refresh('beast'); });   // 断网时没下来的图补上了
{ const draw0 = ui.draw; ui.draw = function () { draw0.apply(this, arguments); beastCard.tick(); }; }

/* ---- 倒下时：谁、用哪一招、下次怎么躲、刚才 10 秒都是被谁打的（game/dungeon.js 倒地画面里画） ---- */
let beastFace = null;
function beastRecapDraw(c) {
  const R = beast.recap; if (!R || !R.parts) return; const k = onTouch() ? 1.22 : 1, X = onTouch() ? 400 : 480, Y = 700, W1 = onTouch() ? 1060 : 960, H1 = (R.tip ? 186 : 120) * k;
  c.save(); c.fillStyle = 'rgba(16,11,14,.86)'; c.strokeStyle = '#8a4a3a'; c.lineWidth = 2; c.beginPath(); c.roundRect(X, Y, W1, H1, 12); c.fill(); c.stroke(); c.restore();
  let tx = X + 28;
  if (R.kind) { if (!beastFace || beastFace.k !== R.kind) beastFace = { k: R.kind, cv: beastThumb(R.kind, 150) }; c.drawImage(beastFace.cv, X + 16, Y + H1 / 2 - 64, 139, 128); tx = X + 172; }
  uiText(`打倒你的是 ${R.name || R.mv}${R.name && R.mv ? `（${R.mv}）` : ''}`, tx, Y + 46 * k, { size: 30 * k, color: '#ffb0a0', sw: 5 });
  if (R.tip) uiText('下次：' + R.tip, tx, Y + 98 * k, { size: 25 * k, color: '#ffe070', sw: 4 });
  uiText('刚才 10 秒：' + R.parts.map(([n, p]) => `${n} ${p}%`).join('　'), tx, Y + H1 - 28, { size: 20 * k, color: '#c8bca8', sw: 3 });
}
