/* =====================================================================
   手机上的「菜单」：一屏图标九宫格，游戏里所有窗口都从这里进（电脑端用右下角菜单按钮栏 ui/menubar.js + 左侧社交按钮条，手机上这两样都不显示）
   - 来源：docs/MOBILE.md（官方手游主界面右下角点开再选功能；Apple 建议常用按钮 44pt、次要的不小于 28pt）
   - 有没处理的东西（没签到、新邮件、好友申请、公会申请、成就奖励、免费礼包）对应图标亮红点，左上角「菜单」键也亮
   - 触屏专用的窗口排版（按钮加大、技能窗一屏放下、世界地图手指滑动……）也写在这里
   ===================================================================== */
const TM_ICON = {   // 24×24 线条图标
  inv: 'M8 8V6.5a4 4 0 0 1 8 0V8M5 8h14l1.2 12.5H3.8zM9 12.5h6', status: 'M12 12a4.2 4.2 0 1 0 0-8.4 4.2 4.2 0 0 0 0 8.4zM4 21c.8-4.6 4-6.6 8-6.6s7.2 2 8 6.6', skills: 'M13 2.5 5 13.5h6L9.8 21.5 19 10h-6.4z',
  quests: 'M6 3.5h11a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H6zM9.5 8h6M9.5 12h6M9.5 16h3.5', map: 'M3.5 6 9 4l6 2 5.5-2v14L15 20l-6-2-5.5 2zM9 4v14M15 6v14', pvp: 'M4 4l11.5 11.5M20 4 8.5 15.5M13 18l5-5M11 18l-5-5M4.5 19.5 8 16M19.5 19.5 16 16',
  raid: 'M4 20.5V9l3 2V6.5L12 3l5 3.5V11l3-2v11.5zM10 20.5v-5h4v5', cash: 'M7 4h10l4 5.5L12 20.5 3 9.5zM3 9.5h18M9 9.5l3 11 3-11', achieve: 'M7.5 4h9v5a4.5 4.5 0 0 1-9 0zM7.5 5.5H4c0 3.5 1.8 4.8 4 4.8M16.5 5.5H20c0 3.5-1.8 4.8-4 4.8M12 13.5V17M8 20.5h8M9.5 17h5',
  codex: 'M3.5 5c3-1.2 6-1 8.5 1 2.5-2 5.5-2.2 8.5-1v13.5c-3-1.2-6-1-8.5 1-2.5-2-5.5-2.2-8.5-1zM12 6v13.5', abyss: 'M12 12m-2.2 0a2.2 2.2 0 1 0 4.4 0 2.2 2.2 0 1 0-4.4 0M12 3.5a8.5 8.5 0 0 1 8.5 8.5M20.5 12A8.5 8.5 0 0 1 12 20.5M12 20.5A8.5 8.5 0 0 1 3.5 12M12 6.8A5.2 5.2 0 0 0 6.8 12M17.2 12a5.2 5.2 0 0 1-5.2 5.2',
  friends: 'M9 11a3.4 3.4 0 1 0 0-6.8A3.4 3.4 0 0 0 9 11zM2.8 19.5c.6-4 3-5.6 6.2-5.6s5.6 1.6 6.2 5.6M16 5.2a3 3 0 0 1 0 5.8M17.5 14.2c2.2.5 3.4 2.2 3.8 5.3', party: 'M12 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM5.5 13a2.3 2.3 0 1 0 0-4.6M18.5 13a2.3 2.3 0 1 1 0-4.6M7 20c.3-4.3 2-6.3 5-6.3s4.7 2 5 6.3M2.5 18.5c.2-2 1-3.2 2.6-3.5M21.5 18.5c-.2-2-1-3.2-2.6-3.5',
  signin: 'M4 6h16v14.5H4zM4 10.5h16M8 3.5V8M16 3.5V8M8.8 15.3l2.3 2.2 4-4', mail: 'M3.5 6h17v12.5h-17zM3.8 6.5 12 13l8.2-6.5', guild: 'M12 3.2 19.5 6v6c0 4.6-3.3 7.4-7.5 9-4.2-1.6-7.5-4.4-7.5-9V6zM12 8v7M8.8 11.2h6.4', auction: 'M12.6 4.2l7.2 7.2-3 3-7.2-7.2zM10.6 9.2 4 15.8l2.8 2.8 6.6-6.6M13 20.5h7.5',
  rank: 'M4 20.5v-8h5v8M9.5 20.5V5h5v15.5M15 20.5v-11h5v11M3 20.5h18', settings: 'M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4zM12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.2 2.2M16.2 16.2l2.2 2.2M18.4 5.6l-2.2 2.2M7.8 16.2l-2.2 2.2', help: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM9.5 9.5c0-1.6 1.1-2.5 2.5-2.5s2.5.9 2.5 2.3c0 1.9-2.5 2-2.5 4M12 16.5v.3',
  beast: 'M5 10.5 3.5 3.5 9 7.2h6l5.5-3.7L19 10.5c.8 1.5.8 3.4 0 5l-4 5H9l-4-5c-.8-1.6-.8-3.5 0-5zM9 12.3l1.8 1M15 12.3l-1.8 1M9.5 16.8h5',
  full: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5', shot: 'M4 7.5h4L9.5 5h5L16 7.5h4v11.5H4zM12 16a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4z', account: 'M3.5 5.5h17v13h-17zM8.5 11.5a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6zM5.8 15.8c.3-1.8 1.3-2.5 2.7-2.5s2.4.7 2.7 2.5M14 9.5h4M14 13h4',
  quit: 'M6 6l12 12M18 6 6 18',
  chars: 'M4 8.5h13M13.5 5l3.5 3.5-3.5 3.5M20 15.5H7M10.5 12 7 15.5l3.5 3.5', exit: 'M13.5 4H5v16h8.5M10 12h10.5M17 8.5l3.5 3.5-3.5 3.5', gm: 'M12 3l2.6 5.6 6 .7-4.4 4.2 1.2 6L12 16.5 6.6 19.5l1.2-6L3.4 9.3l6-.7z',
};
// 没处理的东西
const TM_DOT = {
  signin: () => socialOn() && !SX.signed, mail: () => socialOn() && SX.unread + SX.pending > 0, friends: () => socialOn() && (netFriends.incoming || []).length > 0,
  guild: () => { const g = socialOn() && GD.data; return !!g && (g.guild ? g.reqs || [] : g.invites || []).length > 0; },
  skills: () => evoDot(), achieve: () => achUnclaimed() > 0, beast: () => !!beast.anyGift(), cash: () => ['pkg_newbie', 'pkg_lv10', 'pkg_lv20', 'pkg_lv30'].some(p => !cashGoodsBlock(cashGoods(p))),
};
const tmDot = { t: 0, v: false };
// 左上角「菜单」键要不要亮红点（engine/touch.js 每 0.1 秒问一次，这里 1.5 秒算一次）
function touchMenuDot() {
  const now = performance.now(); if (now - tmDot.t < 1500) return tmDot.v; tmDot.t = now;
  return tmDot.v = !!save.data && !game.duel && !game.fate && Object.entries(TM_DOT).some(([id, f]) => nbShow(id) && f());
}
function touchMenu() {
  const town = game.scene === 'town', dg = game.scene === 'dungeon', on = socialOn(), duel = !!game.duel;
  const win = n => () => { menus.close('system'); menus.show(n); };
  const play = duel ? [] : game.fate ? [['fate', '我的牌', win('fatebag')]] : [['inv', '物品', win('inv')], ['status', '个人', win('status')], ['skills', '技能', win('skills')], ['quests', '任务', win('quests')], ['map', '地图', win(dg ? 'dgmap' : 'worldmap')],
    town && ['pvp', '决斗场', win('duel')], town && ['raid', '团本', () => { menus.close('system'); uiKey('raid'); }], town && ['abyss', '深渊', win('abyss')], town && ['fate', '命运抉择', win('fate')], ['cash', '商城', win('cash')], ['achieve', '成就', win('achieve')], ['codex', '图鉴', win('codex')], ['beast', '怪物', win('beast')]];
  const soc = duel || !on || game.fate ? [] : [['signin', '签到', win('signin')], ['mail', '邮件', win('mail')], ['friends', '好友', win('friends')], ['party', '队伍', win('party')], ['guild', '公会', win('guild')], ['auction', '拍卖行', win('auction')], ['rank', '排行榜', win('rank')], sxAdmin() && ['gm', '管理', win('gm')]];
  const sys = [['settings', '设置', win('settings')], ['help', '说明', win('help')], document.documentElement.requestFullscreen && ['full', '全屏', () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {}); }],
    ['shot', '截图', () => { menus.close('system'); setTimeout(takeScreenshot, 60); }], netOn() && !duel && !game.fate && ['account', '账号', win('account')],
    town && !duel && ['chars', '换角色', () => backToCharSelect()], game.fate && ['quit', '放弃这局', () => fate.askQuit()],
    duel ? ['exit', '离开决斗', () => { menus.close('system'); if (tower.on()) { tower.back(); return; } if (lab.on()) { lab.back(); return; } location.href = location.pathname + '?resume' + (PARAMS.has('mute') ? '&mute' : ''); }]
      : game.fate ? ['exit', '先回城', () => { menus.close('system'); fate.leave(); }] : dg ? ['exit', '回城', () => menus.ask({ title: '返回城镇', text: '放弃这次地下城，返回城镇？', okText: '返回城镇', danger: true, ok: () => { menus.close('system'); game.paused = false; if (game.dungeon && game.dungeon.state === 'dead') { game.dungeon.fail(); return; } lootAll(); goTown(); } })]
        : ['exit', '回标题', () => { save.write(); menus.close('system'); location.href = location.pathname + (PARAMS.has('mute') ? '?mute' : ''); }]];
  const tile = ([id, name, fn]) => {
    const svg = h('span', { class: 'ic', html: `<svg viewBox="0 0 24 24"><path d="${TM_ICON[id]}"/></svg>` });
    return h('button', { class: 'tmb' + (id === 'exit' && dg ? ' red' : ''), 'data-tm': id, onclick: () => { sfx.click(); fn(); } }, svg, h('b', {}, name), TM_DOT[id] && TM_DOT[id]() ? h('span', { class: 'rd' }) : null);
  };
  const group = (t, L) => { L = L.filter(x => x && nbShow(x[0])); return L.length ? h('div', { class: 'tmg' }, h('span', { class: 'tmt' }, t), h('div', { class: 'tmr' }, L.map(tile))) : null; };
  const body = h('div', { class: 'tmenu' }, group('功能', play), group('社交', soc), !on && town && typeof net !== 'undefined' && net.avail ? h('div', { class: 'small dim' }, '登录后还有：签到、邮件、好友、组队、公会、拍卖行、排行榜') : null, group('系统', sys));
  return menus.win('菜单', body, { w: 52 });
}
{ const ws0 = menus.w_system; menus.w_system = function () { return onTouch() && game.player && game.scene !== 'title' ? touchMenu() : ws0.apply(this, arguments); }; }

addStyle(`
.tmenu{display:flex;flex-direction:column;gap:.6em}
.tmg{display:flex;gap:.7em;align-items:stretch}.tmt{flex:none;width:1.6em;display:flex;align-items:center;justify-content:center;writing-mode:vertical-rl;letter-spacing:.3em;font-weight:900;color:#e8c26a;background:rgba(232,194,106,.08);border-radius:.3em}
.tmr{display:grid;grid-template-columns:repeat(8,1fr);gap:.45em;flex:1}
.tmb{position:relative;min-height:54px;padding:.35em 0;border:.1em solid #5a4830;border-radius:.45em;background:linear-gradient(#33281d,#17110c);color:#f0dcb0;font-family:inherit;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.15em;cursor:pointer}
.tmb:active{background:linear-gradient(#6a4e26,#2e2010);border-color:#ffd23a}.tmb b{font-size:1em;white-space:nowrap}
.tmb .ic{width:24px;height:24px}.tmb svg{width:100%;height:100%;fill:none;stroke:#e8c26a;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
.tmb.red{border-color:#8a3a3a}.tmb.red svg{stroke:#ff8a7a}
.tmb .rd,#touch .tcol.dot::after{content:'';position:absolute;right:.3em;top:.3em;width:9px;height:9px;border-radius:50%;background:#ff3a2a;box-shadow:0 0 5px #ff3a2a}
#touch .tcol.dot::after{right:-3px;top:-3px}
button.tapon{filter:brightness(1.6)}
/* ---- 手机上的窗口：按钮按手指大小来 ---- */
body.touchui .win .btn{min-height:30px}body.touchui .win .btn.sm,body.touchui #abynote .btn{min-height:28px;padding-left:.9em;padding-right:.9em}
body.touchui .win .kbd,body.touchui #sxbar{display:none}
body.touchui .win .hd{min-height:30px;padding-top:0;padding-bottom:0}body.touchui .win .hd .x{align-self:stretch;display:flex;align-items:center;min-width:40px;justify-content:center}
body.touchui :is(.itab,.sktab){min-height:28px;display:inline-flex;align-items:center}
body.touchui .sxw .sxchip{min-height:26px;display:inline-flex;align-items:center}
body.touchui .win :is(input:not([type=checkbox]):not([type=range]),select){min-height:28px}
body.touchui .islot{touch-action:pan-y}
body.touchui .qtyb{min-width:3.4em}
body.touchui .tog{font-size:1.8em}
body.touchui :is(.qtab,.qli,.achw .acat,.shopcats .cat,.cat,.cash-subs span,.csy-pick span,label.rar,label.opt,.win label.small){min-height:26px;box-sizing:border-box;display:inline-flex;align-items:center}
body.touchui :is(.qli,.achw .acat){display:flex}
body.touchui .win .btn{min-width:30px}body.touchui :is(.frname,.rkname){display:inline-block;min-width:28px;padding:7px 0}
body.touchui .wm-node{min-width:34px;min-height:26px}
body.touchui #qguide button{min-height:24px;padding:.2em 1em}
body.touchui #chatbox .chatbtn{min-height:24px;padding:.2em .8em}
/* 聊天：打字时挪到上方，不被手机键盘盖住 */
body.touchui #chatbox.open .chattop{display:none}body.touchui .iqty .btn{white-space:nowrap}
body.touchui #chatbox.open{left:23%;width:52%;max-width:none;bottom:auto;top:1%;z-index:70}body.touchui #chatbox.open .chatlog{max-height:5.5em}body.touchui #chatbox.open :is(input,button){min-height:30px}
body.touchui :is(.twbt,.npcbtns) .kbd{display:none}
/* 背包：格子自己滚，下面的操作按钮一直看得见 */
body.touchui .win[data-win=inv] .igrid{max-height:calc(var(--u) * 1080px - 19em);overflow-y:auto}body.touchui .win[data-win=inv] .ibar{gap:.35em}body.touchui .win[data-win=inv] .ibar .btn{padding-left:.4em;padding-right:.4em;white-space:nowrap}
/* 技能窗：一屏放下，只有技能列表自己滚；加减点在右边详情里按大按钮 */
body.touchui .win:has(.skwin){height:calc(var(--u) * 1080px)}body.touchui .win:has(.skwin)>.bd{flex:1;overflow:hidden;display:flex;padding:.5em .8em}
body.touchui .skwin{flex:1;min-height:0;gap:.4em}body.touchui .skmain{flex:1;min-height:0}
body.touchui .sklist2{max-height:none;height:100%}body.touchui .skdetail{max-height:none;min-height:0}body.touchui .ski2 .pm{display:none}
body.touchui .skbar{grid-template-columns:repeat(14,minmax(0,1fr));grid-auto-rows:auto;padding:.3em}body.touchui .skbar .bs{aspect-ratio:1;width:auto;height:auto;touch-action:none}
/* 商城：左边货架、右边预览各滚各的，外框不滚；图鉴同理 */
body.touchui .cashwin{height:calc(var(--u) * 1080px)}body.touchui .cashwin>.bd{flex:1;min-height:0;overflow:hidden;display:flex;flex-direction:column}body.touchui .cash-body{flex:1;height:auto;min-height:0}
body.touchui .codexwin{height:calc(var(--u) * 1080px)}body.touchui .codexwin>.bd{flex:1;min-height:0;overflow:hidden;display:flex;flex-direction:column}body.touchui .codexwin>.bd>*{flex:none}body.touchui .codexwin>.bd>.igrid{flex:1 1 0;min-height:0;max-height:none}
/* 世界地图：地图比屏幕高，手指上下滑；右边的地点说明跟着停在屏幕里 */
body.touchui .wm-info{position:sticky;top:0;align-self:flex-start;max-height:calc(var(--u) * 1080px - 5em);overflow-y:auto}
/* 成就提示：放到上方，不压在角色和怪身上 */
body.touchui #achpop{bottom:auto;top:calc(var(--u) * 110px);flex-direction:column}
body.touchui:has(.win) #abynote{display:none}
`);
