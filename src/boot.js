/* =====================================================================
   启动：先加载公共美术分包，再按启动参数进入标题 / 城镇 / 地下城 / 测试房间；全部就绪后才标记 __READY（测试脚本以此为准）
   ===================================================================== */
nameAllPoses();
const bootBar = window.__boot && window.__boot.set ? window.__boot : { set() {}, done() {}, fail() {} };   // 打开时的进度条（shell_top.html）
// 网页版：标题亮出来以后，趁玩家看标题、选角色，先下接下来一定用得到的（上次那个角色 + 那座城，新玩家是默认职业 + 序章；再下特效）
function prefetchArt() {
  if (BUILD_MODE !== 'web' || game.scene !== 'title') return;
  const d = save.chars[Math.max(0, save.cur)], S = d && SCENES[d.loc && d.loc.scene || START_SCENE];
  loadBundles(d ? ['spr:' + d.cls, S && 'bg:' + S.theme] : ['spr:sword', 'bg:forest', ...monBundles(PR_MOBS)], null, true); if (S) loadArtKeys(sceneArtKeys(S), null, true); loadBundles(['fx', 'fx:' + (d ? d.cls : 'sword')], null, true); loadBundles(['fx:mon'], null, true);
}
// 场上每个角色（自己、队友、决斗对手）的觉醒立绘：在后台下好，真放大招时不用等
function cutinPreload() {
  if (BUILD_MODE !== 'web') return;
  const L = new Set([game.player, ...ents].filter(e => e && CLASSES[e.cls]).flatMap(e => [e.cls, jobOf(e)]).filter(Boolean));
  if (L.size) loadArtKeys(Object.keys(ASSET_SRC).filter(k => { const m = k.match(/^cutin\/([a-z]+)\d?$/); return m && L.has(m[1]); }), null, true);
}
bus.on('sceneEnter', () => setTimeout(cutinPreload, 2500)); bus.on('dungeonEnter', () => { cutinPreload(); setTimeout(cutinPreload, 3000); }); bus.on('duelStart', cutinPreload);
// 音效包（engine/audio.js）：战斗和界面的标题亮出来就下；怪叫和环境声等进了城 / 进了图再下，不挤首屏。静音（?mute）或怪叫音量为 0 的不下
function soundPreload(k) { if (!sfx.muted && (k === 'battle' || uiPref('voice') > 0)) sfxBank.load(k); }
bus.on('sceneEnter', () => setTimeout(() => soundPreload('world'), 2000)); bus.on('dungeonEnter', () => soundPreload('world')); bus.on('duelStart', () => soundPreload('world'));
if (PARAMS.has('art')) { window.__js = true; loadBundles(allBundles()).then(() => { bootBar.done(); artLab(); }); }
else {
  touch.init(); gpad.init();
  window.__js = true; bootBar.set(0.8, '正在准备标题画面……');
  loadBundles(BUILD_MODE === 'web' ? ['core'] : ['core', 'icon', 'cutin', ...allBundles().filter(b => b.startsWith('fx'))], p => bootBar.set(0.8 + p * 0.1)).then(() => {
    requestAnimationFrame(frame);
    return PARAMS.has('duel') ? bootDuel() : boot();   // ?duel=…：决斗场（game/duel.js）
  }).then(() => { window.__READY = true; bootBar.done(); soundPreload('battle'); prefetchArt(); }, e => { bootBar.fail(e && e.message || e); throw e; });
}
// 调试钩子（测试脚本使用）
window.__G = { game, ents, input, cam, get player() { return game.player; }, SKILLS, fxList, projs, drops, spawnMonster, startTestRoom };
