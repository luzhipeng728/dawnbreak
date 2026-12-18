/* =====================================================================
   游戏设置 O（官方式分页）：声音 / 画面 / 按键设置 / 手机按钮
   - 全部存在本机（localStorage dawnbreak_ui_v1，见 core.js 的 uiPrefs），与角色无关
   - 按键设置：点按键格 → 按下新键；同一个键只能属于一个动作（官方规则，被占用的动作会失去这个键）；可恢复默认
   - 窗口名 keyconfig = 直接打开“按键设置”页
   ===================================================================== */
Object.assign(menus, {
  w_keyconfig() { this.setTab = 'keys'; return this.w_settings(); },
  w_settings(arg) {
    if (arg && arg.tab) this.setTab = arg.tab;
    const tab = this.setTab || 'sound', rf = () => this.refresh(this.isOpen('settings') ? 'settings' : 'keyconfig');
    const tabs = h('div', { class: 'sktabs' }, [['sound', '声音'], ['video', '画面'], ['keys', '按键设置'], ['pad', '手柄'], ['touch', '手机按钮']].filter(([id]) => (id !== 'keys' && id !== 'pad') || !onTouch()).map(([id, t]) =>
      h('div', { class: 'sktab' + (tab === id ? ' on' : ''), 'data-tab': id, onclick: () => { this.setTab = id; this.capturing = null; sfx.click(); rf(); } }, t)));
    const slider = (label, k, min, max, step, fmt, after) => {
      const val = h('b', { class: 'sv' }, fmt(uiPref(k)));
      return h('label', { class: 'setrow' }, h('span', {}, label), h('input', { type: 'range', min, max, step, value: uiPref(k), 'data-pref': k, oninput: e => { setPref(k, +e.target.value); val.textContent = fmt(+e.target.value); if (after) after(); } }), val);
    };
    const toggle = (label, k, hint, invert) => {
      const on = invert ? !uiPref(k) : !!uiPref(k);
      return h('div', { class: 'setrow' }, h('span', {}, label, hint ? h('span', { class: 'small dim' }, `  ${hint}`) : null),
        h('div', { class: 'tog' + (on ? ' on' : ''), 'data-pref': k, onclick: () => { setPref(k, !uiPref(k)); if (k.startsWith('touch') && touch.applyPrefs) touch.applyPrefs(); sfx.click(); rf(); } }, h('i')));
    };
    const pct = v => Math.round(v * 100) + '%';
    let page;
    if (tab === 'sound') sfxBank.load('world');   // 下面拖“怪物叫声”滑块时要马上能听到
    if (tab === 'sound') page = h('div', { class: 'col' },
      slider('音乐音量', 'music', 0, 1, 0.05, pct, applyVolumes), slider('音效音量', 'sfx', 0, 1, 0.05, pct, () => { applyVolumes(); sfx.click(); }),
      slider('怪物叫声和环境声', 'voice', 0, 1, 0.05, pct, () => { applyVolumes(); vox.cry('goblin', 'a'); }),
      h('div', { class: 'setrow', 'data-epicsnd': 1 }, h('span', {}, '史诗掉落音效', h('span', { class: 'small dim' }, epicSnd.name() ? `  自定义：${epicSnd.name()}` : '  内置')),
        h('div', { class: 'row' },
          h('button', { class: 'btn', onclick: () => epicSnd.preview() }, '试听'),
          h('button', { class: 'btn', onclick: () => epicSnd.pick(rf) }, '用本地文件'),
          epicSnd.name() ? h('button', { class: 'btn', onclick: () => { epicSnd.clear(); sfx.click(); rf(); } }, '恢复内置') : null)),
      h('div', { class: 'small dim' }, '可以换成你电脑里的任意音频（几秒的短音效，800 KB 以内）；只保存在本机浏览器，不会上传'),
      sfx.muted ? h('div', { class: 'small dim' }, '当前以 ?mute 参数启动，声音已静音') : null);
    else if (tab === 'video') page = h('div', { class: 'col' },
      toggle('伤害数字', 'dmgNum', '打中敌人时弹出的数字'),
      toggle('领主亮相', 'bossIn', '第一次进领主房时镜头先给领主，按任意动作键跳过；关掉就只显示名牌'),
      toggle('屏幕震动', 'shake', '重击、爆炸时的镜头震动'),
      toggle('全屏闪光', 'flash', '大爆炸时整个画面亮一下；对闪烁敏感就关掉，只留一点点'),
      toggle('技能插图特效', 'cutin', '觉醒技能的角色插图'),
      toggle('怪物台词', 'monTalk', '小怪头顶冒出来的话'),
      toggle('NPC 闲话', 'npcTalk', '城里走近 NPC 时头顶偶尔冒出来的话，有新话要说的 NPC 头上有个小气泡'),
      toggle('掉落物名称', 'dropNames', kt(`快捷键 ${keyName('dropNames')}`, '')),
      toggle('进图自动修理', 'autoRepair', '进地下城前自动把装备修好（金币够才修）；物品栏里也能一键修理'),
      toggle('小地图', 'minimap', '城镇 / 区域地图右上角的小地图（点击打开世界地图）'),
      toggle('任务指引', 'questGuide', '左上角的任务路线、头顶的指引箭头和“自动前往”'),
      toggle('新手提示', 'coach', '用得上的时候才出现的一句话提示，学会就不再出现（账号里有 15 级以上的角色后不再显示）'),
      toggle('好装备提示', 'gearCard', '拿到比身上好的装备时弹一张小卡片，点一下直接换上'),
      toggle('新怪提示', 'beastCard', '第一次见到一种怪时，左边弹一张小卡片说它会什么'),
      toggle('显示全部菜单', 'menuAll', kt('关闭时，15 级前的菜单按等级逐步出现（快捷键一直能用）', '关闭时，15 级前的菜单按等级逐步出现')),
      toggle('实时评价', 'hideRank', kt(`右下角的操作 / 技巧评价，快捷键 ${keyName('hideRank')}`, '小地图旁边的操作 / 技巧评价'), true),
      toggle('详细说明', 'tipDetail', `技能 / 装备提示框显示详细数值${kt(`，快捷键 ${keyName('tipDetail')}`, '')}`),
      toggle('显示帧率', 'fps', '右上角显示 FPS'),
      h('div', { class: 'setrow' }, h('span', {}, '画面精细度', h('span', { class: 'small dim' }, kt('  觉得卡就选流畅', '  自动：按屏幕清晰度画，掉帧时自动调低'))),
        h('div', { class: 'row seg' }, [['auto', '自动'], ['high', '高'], ['low', '流畅']].map(([v, t]) => h('button', { class: 'btn' + (uiPref('gfx') === v ? ' on' : ''), 'data-gfx': v, onclick: () => { setPref('gfx', v); gfxA.drop = 0; gfxA.off = false; gfxA.ref = gfxA.sum = gfxA.n = 0; worldScale(); sfx.click(); rf(); } }, t)))),
      h('div', { class: 'setrow' }, h('span', {}, '界面显示', h('span', { class: 'small dim' }, kt(`  快捷键 ${keyName('uiMode')}`, ''))),
        h('div', { class: 'row seg' }, [['full', '完整'], ['lite', '简洁']].map(([v, t]) => h('button', { class: 'btn' + (uiPref('hudMode') === v ? ' on' : ''), 'data-hud': v, onclick: () => { setPref('hudMode', v); sfx.click(); rf(); } }, t)))),
      h('div', { class: 'row', style: 'margin-top:.4em' },
        h('button', { class: 'btn', onclick: () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {}); } }, '全屏切换'),
        h('button', { class: 'btn', onclick: () => { setPref('winPos', {}); toastMsg('窗口位置已重置（下次打开生效）', '#bfe8ff'); sfx.click(); } }, '重置窗口位置')));
    else if (tab === 'keys') page = this.keyPage(rf);
    else if (tab === 'pad') page = this.padPage(rf, slider, pct);
    else page = h('div', { class: 'col' },
      h('div', { class: 'small dim' }, touch.on ? '调整屏幕上的虚拟摇杆和按键（关闭设置后即可看到效果）' : '当前不是触屏设备；在手机 / 平板上打开游戏会自动显示虚拟按键（电脑上可以加 ?touch 参数预览）'),
      slider('按钮大小', 'touchSize', 0.7, 1.4, 0.05, pct, () => touch.applyPrefs && touch.applyPrefs()),
      slider('按钮不透明度', 'touchAlpha', 0.3, 1, 0.05, pct, () => touch.applyPrefs && touch.applyPrefs()),
      toggle('左右互换', 'touchSwap', '摇杆放右边、按键放左边（左撇子）'),
      toggle('固定摇杆', 'touchStickFixed', '关闭时摇杆跟着手指走（按左半屏任意位置）'),
      h('div', { class: 'row' },
        h('button', { class: 'btn', 'data-act': 'touch-edit', onclick: () => { if (!touch.on) return; this.closeAll(); touch.edit(true); sfx.click(); } }, '拖动调整按钮位置'),
        h('button', { class: 'btn', onclick: () => { for (const [k, v] of [['touchSize', 1], ['touchAlpha', 1], ['touchSwap', false], ['touchStickFixed', false], ['touchPos', {}]]) setPref(k, v); if (touch.applyPrefs) touch.applyPrefs(); sfx.click(); rf(); } }, '恢复默认布局')));
    const body = h('div', { class: 'col setwin' }, tabs, h('div', { class: 'setpage' }, page));
    return this.win('游戏设置', body, { w: tab === 'keys' ? 50 : tab === 'pad' ? 46 : 34 });
  },
  // 手柄页（engine/gamepad.js）：连接状态、按键图标、震动、光标速度，加一张按键表
  padPage(rf, slider, pct) {
    const G = padGlyph, six = ['X', 'Y', 'B', 'A', 'RT', 'LT'].map(G).join(' ');
    const tbl = (title, rows) => h('div', { class: 'padmap' }, h('div', { class: 'kgt' }, title), rows.map(([a, b]) => h('div', { class: 'krow' }, h('span', { class: 'kn' }, a), h('b', {}, b))));
    return h('div', { class: 'col' },
      h('div', { class: 'setrow' }, h('span', {}, '手柄', h('span', { class: 'small dim', 'data-padstate': gpad.gp ? 1 : 0 }, gpad.gp ? `  已连接，按${{ xbox: '微软', ps: '索尼', ns: '任天堂' }[gpad.kind]}手柄认键` : !navigator.getGamepads || !window.isSecureContext ? '  这个网址用不了手柄：要用 https 打开' : gpad.nonstd ? '  插着的手柄浏览器认不出标准布局，换个浏览器（推荐 Chrome / Edge）或换个手柄试试' : '  没检测到：插上手柄后按一下手柄上的任意键')),
        h('button', { class: 'btn', onclick: () => { sfx.click(); rf(); } }, '刷新')),
      h('div', { class: 'setrow' }, h('span', {}, '按键图标', h('span', { class: 'small dim' }, '  技能栏和提示里的键名')),
        h('div', { class: 'row seg padseg' }, [['auto', '自动'], ['xbox', '微软'], ['ps', '索尼'], ['ns', '任天堂']].map(([v, t]) => h('button', { class: 'btn' + (uiPref('padGlyph') === v ? ' on' : ''), 'data-glyph': v, onclick: () => { setPref('padGlyph', v); sfx.click(); rf(); } }, t)))),
      h('div', { class: 'row' }, slider('震动强度', 'padRumble', 0, 1, 0.1, pct), h('button', { class: 'btn', onclick: () => gpad.rumble(0.9, 350) }, '试一下')),
      slider('光标速度', 'padCur', 0.5, 2, 0.1, v => (+v).toFixed(1) + ' 倍'),
      h('div', { class: 'padmaps' },
        tbl('打架', [['移动', '左摇杆 / 十字键，快推两下跑'], ['攻击 / 拾取 / 对话', G('X')], ['跳跃', `${G('A')}（↓+${G('A')} 后跳）`], ['指令键（Z 类技能）', G('B')], ['指令键 2（Space 类）', G('Y')],
          ['技能栏 1~6', `按住 ${G('RB')}：${six}`], ['技能栏 7', G('RT')], ['扩展技能栏 1~6', `按住 ${G('LB')}：${six}`], ['扩展技能栏 7', G('LT')], ['消耗品 1 / 2', `${G('R3')} / ${G('L3')}`], ['消耗品 3~6', `按住 ${G('LB')}+${G('RB')}：${['X', 'Y', 'B', 'A'].map(G).join(' ')}`],
          ['团本特殊键 / 剑魂换武器', `按住 ${G('LB')}+${G('RB')}：${G('RT')} / ${G('LT')}`], ['系统菜单', G('START')], ['物品栏', G('VIEW')]]),
        tbl('窗口', [['选', '十字键 / 左摇杆'], ['确定', G('A')], ['返回 / 关窗口', G('B')], ['穿戴 / 使用（右键）', G('X')], ['换页签', `${G('LB')} / ${G('RB')}`], ['滚动', `${G('LT')} / ${G('RT')}`], ['光标', `右摇杆，停在按钮上按 ${G('A')}`]])),
      h('div', { class: 'small dim' }, '按下技能键那一刻按着 ' + G('RB') + ' / ' + G('LB') + ' 就算那一排的技能，按住不放一直算它（蓄力照常）。碰一下键盘或鼠标就切回键盘提示。'));
  },
  // 按键设置页
  keyPage(rf) {
    const cap = this.capturing;
    const cell = (a, slot) => {
      const code = KEYMAP[a][slot], on = cap && cap.a === a && cap.slot === slot, fixed = KEY_FIXED.has(a);
      return h('div', { class: 'kcell' + (on ? ' wait' : '') + (code ? '' : ' none') + (fixed ? ' fixed' : ''), 'data-act': a, 'data-slot': slot,
        onclick: ev => { ev.stopPropagation(); if (fixed) { toastMsg('这个按键不能修改', '#ffd0a0'); return; } this.capturing = on ? null : { a, slot: Math.min(slot, KEYMAP[a].length) }; sfx.click(); rf(); },
        oncontextmenu: ev => { ev.preventDefault(); if (fixed || !code) return; unbindKey(a, slot); sfx.click(); rf(); } },
        on ? '请按键…' : code ? keyLabel(code) : '—');
    };
    const groups = [...KEY_GROUPS.map(([g, acts]) => [g, acts]), ['系统', ['menu']]];
    const missing = Object.keys(KEYMAP_DEFAULT).filter(a => !KEYMAP[a].length && !['cmdB', 'pvp', 'tipDetail', 'shot', 'hideRank', 'uiMode', 'dropNames'].includes(a));
    return h('div', { class: 'col' },
      h('div', { class: 'small dim' }, '点击按键格后按下新的键（Esc 取消）；右键清除。同一个键只能分配给一个动作，重复分配时旧的会被清除。'),
      missing.length ? h('div', { class: 'small', style: 'color:#ff9a8a' }, `以下动作没有按键：${missing.map(a => ACTION_NAME[a]).join('、')}`) : null,
      h('div', { class: 'keygrid' }, groups.map(([g, acts]) => h('div', { class: 'kgroup' }, h('div', { class: 'kgt' }, g),
        acts.map(a => h('div', { class: 'krow' }, h('span', { class: 'kn' }, ACTION_NAME[a] || a), cell(a, 0), cell(a, 1)))))),
      h('div', { class: 'row', style: 'justify-content:flex-end' },
        h('button', { class: 'btn red', onclick: () => this.ask({ title: '恢复默认按键', text: '所有按键恢复为默认设置？', okText: '恢复默认', ok: () => { resetKeys(); this.capturing = null; toastMsg('按键已恢复默认', '#bfe8ff'); rf(); } }) }, '恢复默认')));
  },
});
// 改键：捕获阶段拦截下一次按键，不让它传给游戏
addEventListener('keydown', e => {
  const cap = menus.capturing; if (!cap || !e.isTrusted) return;   // 手柄模拟出来的键不算改键
  e.preventDefault(); e.stopImmediatePropagation();
  const rf = () => menus.refresh(menus.isOpen('settings') ? 'settings' : 'keyconfig');
  if (e.code === 'Escape') { menus.capturing = null; rf(); return; }
  if (KEY_BANNED.has(e.code)) { toastMsg(`${keyLabel(e.code)} 不能用作游戏按键`, '#ff9a8a'); sfx.error(); return; }
  const lost = bindKey(cap.a, e.code, cap.slot);
  menus.capturing = null;
  if (lost === null) { toastMsg('这个键不能修改', '#ff9a8a'); sfx.error(); }
  else { sfx.click(); if (lost.length) toastMsg(`${keyLabel(e.code)} 原来是「${lost.map(a => ACTION_NAME[a] || a).join('、')}」，已改给「${ACTION_NAME[cap.a]}」`, '#ffd23a'); }
  rf();
}, true);
addStyle('.padseg .btn{white-space:nowrap}.padmaps{display:flex;gap:1em;align-items:flex-start}.padmap .kn{white-space:nowrap}.padmap{flex:1}.padmap .krow{display:flex;justify-content:space-between;gap:.6em;padding:.12em 0;border-bottom:1px solid rgba(255,255,255,.06)}.padmap .krow b{color:#ffe08a;font-weight:600;text-align:right}');
addEventListener('pointerdown', e => { if (menus.capturing && !e.target.closest('.kcell')) { menus.capturing = null; menus.refresh(menus.isOpen('settings') ? 'settings' : 'keyconfig'); } }, true);
addStyle(`
.setwin{gap:.6em}.setpage{min-height:16em}
.setrow{display:flex;align-items:center;gap:.8em;justify-content:space-between;padding:.35em .2em;border-bottom:.06em solid #2a2230}
.setrow input[type=range]{flex:1;accent-color:#e8c26a;min-width:6em}.setrow .sv{width:3.2em;text-align:right;color:#ffe8a8}
.tog{width:2.8em;height:1.4em;border-radius:.7em;background:#3a3040;position:relative;cursor:pointer;flex:none;transition:background .15s}
.tog i{position:absolute;left:.15em;top:.15em;width:1.1em;height:1.1em;border-radius:50%;background:#bbb;transition:left .15s}
.tog.on{background:#8a6a24}.tog.on i{left:1.55em;background:#ffe8a8}
.seg{gap:0}.seg .btn{border-radius:0;opacity:.5}.seg .btn:first-child{border-radius:.25em 0 0 .25em}.seg .btn:last-child{border-radius:0 .25em .25em 0}.seg .btn.on{opacity:1;border-color:#ffd23a;color:#fff}
.keygrid{display:grid;grid-template-columns:repeat(2,1fr);gap:.4em 1em;max-height:24em;overflow:auto;padding-right:.3em}
.kgroup{display:flex;flex-direction:column;gap:.15em}.kgt{color:#e8c26a;font-weight:900;font-size:.9em;border-bottom:.06em solid #5a4a36;margin-top:.2em}
.krow{display:grid;grid-template-columns:1fr 5.4em 5.4em;gap:.3em;align-items:center;font-size:.85em}
.kcell{text-align:center;padding:.15em .2em;border:.1em solid #5a4a36;border-radius:.2em;background:#1e1810;cursor:pointer;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.kcell:hover{border-color:#e8c26a}.kcell.none{color:#6a5a4a}.kcell.fixed{opacity:.55;cursor:default}
.kcell.wait{background:#6a4a24;color:#fff;border-color:#ffd23a;animation:kblink .8s infinite}
@keyframes kblink{50%{background:#3a2610}}
`);
