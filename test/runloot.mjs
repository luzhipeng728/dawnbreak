// 结算“本局收获”与键盘操作：node test/runloot.mjs（构建后运行；SHOT=目录 时存截图）
import { launch, URL_BASE, chromium, CHROME_EXE, oldHand, devices } from './lib.mjs';
import { mkdirSync } from 'node:fs';
const SHOT = process.env.SHOT || ''; if (SHOT) mkdirSync(SHOT, { recursive: true });
let pass = 0, fail = 0; const ok = (c, n, x) => { c ? pass++ : fail++; console.log((c ? '  ok ' : 'FAIL ') + n + (c || x === undefined ? '' : ' → ' + JSON.stringify(x))); };

// 进图 → 站在领主房之外也能直接 finish()：放几件掉落物再收尾
const setup = async (page, q = 'dungeon=lorien&cls=sword&lv=20') => {
  await page.goto(URL_BASE + '?' + q + '&fresh&mute&notype'); await page.waitForFunction(() => window.__ready !== false && typeof game !== 'undefined' && game.dungeon && game.player && !game.loading, null, { timeout: 60000 });
  await page.waitForTimeout(800);
};
const finish = page => page.evaluate(() => {
  const dg = game.dungeon, p = game.player; ents.forEach(e => { if (e.team !== p.team) e.remove = true; });
  const E = ITEM_LIST_EQ(); window.__E = E;
  for (const [it, ab] of E) drops.push({ kind: 'item', item: it, x: p.x + 300, y: p.y, z: 0, t: 0, abyss: ab });
  drops.push({ kind: 'gold', amount: 1234, x: p.x + 300, y: p.y, z: 0, t: 0 });
  window.__ann = []; bus.on('announce', e => __ann.push(e)); window.__g0 = game.gold;
  dg.finish();
});
const helpers = page => page.evaluate(() => {
  window.ITEM_LIST_EQ = () => {
    const eq = (slot, rar, lo, hi) => Object.values(ITEMS).find(D => D.kind === 'equip' && D.slot === slot && D.rar === rar && D.lvl >= lo && D.lvl <= hi && !D.cash && (slot !== 'weapon' || wtypeJobOk(D.wtype, game.job) && (!D.cls || D.cls === game.player.cls)) && (!D.atype || D.atype === CLASSES[game.player.cls].armor || true));
    const L = [];
    for (const [s, r, lo, hi] of [['weapon', 3, 15, 20], ['coat', 2, 15, 20], ['ring', 2, 10, 20], ['shoes', 1, 10, 20]]) { const D = eq(s, r, lo, hi); if (D) { const it = makeItem(D.key); it.grade = 4; normalizeItem(it); L.push([it, false]); if (s === 'ring') delete inv.equip.ring; } }   // 戒指位空着：一定有“更好的”可换
    const ep = Object.values(ITEMS).find(D => D.kind === 'equip' && D.rar === 5 && D.slot === 'weapon' && D.cls === game.player.cls); L.push([makeItem(ep.key), false]);
    L.push([makeItem('crystal', 7), false], [makeItem('crystal', 5), false]);
    return L;
  };
});
const st = page => page.evaluate(() => { const dg = game.dungeon, r = document.querySelector('#result'); return { open: menus.isOpen('result'), loot: dg && dg.loot && dg.loot.list.map(x => [x.key, x.n, x.rar]), gold: dg && dg.loot && dg.loot.gold, kf: r && r.querySelector('.kf') && (r.querySelector('.kf').textContent || 'card'), flip: r ? r.querySelectorAll('.card.flip').length : 0, btns: r ? [...r.querySelectorAll('.row .btn')].map(b => b.textContent) : [], scene: game.scene, dead: drops.length }; });

const { browser, page, logs } = await launch();
try {
  await setup(page); await helpers(page);
  // 一边打一边收尾：连按攻击键不会误翻牌
  await finish(page);
  for (let i = 0; i < 12; i++) { await page.keyboard.press('KeyX'); await page.waitForTimeout(110); }
  let s = await st(page);
  ok(s.open && s.flip === 0, '打完领主还在连按 X：不会误翻牌', s);
  ok(s.dead === 0 && s.gold === 1234, '结算时地上的金币和物品都收进来了', [s.dead, s.gold]);
  ok(s.loot && s.loot.find(x => x[0] === 'crystal') && s.loot.find(x => x[0] === 'crystal')[1] === 12, '同种材料合并数量', s.loot);
  const ann = await page.evaluate(() => __ann.filter(a => a.kind === 'epic').map(a => a.via || 'drop'));
  ok(ann.length === 1 && ann[0] === 'drop', '地上收起来的史诗公告算掉落，不算翻牌', ann);
  const g1 = await page.evaluate(() => game.gold); for (let i = 0; i < 6; i++) { await page.keyboard.press('Digit1'); await page.waitForTimeout(90); }
  const g2 = await page.evaluate(() => game.gold); s = await st(page); ok(s.flip === 0 && g1 === g2, '连按喝药的数字键：不会翻牌，也不会花金币', [g1, g2, s.flip]);
  const row = await page.evaluate(() => [...document.querySelectorAll('#runloot .lr')].map(r => r.className + '|' + r.textContent));
  ok(row.length >= 4 && /\bep\b/.test(row[0]), '本局收获：史诗排第一个并单独亮相', row);
  await page.waitForTimeout(900); if (SHOT) await page.screenshot({ path: SHOT + '/result_1280.png' });
  const up0 = await page.evaluate(() => { const b = document.querySelector('#runloot .wear'); return b && b.textContent; });
  ok(/换上更好的 \d+ 件/.test(up0 || ''), '有“换上更好的 N 件”按钮', up0);
  await page.keyboard.press('KeyG'); await page.waitForTimeout(300);
  const worn = await page.evaluate(() => ({ worn: __E.map(x => x[0]).filter(it => it.kind === 'equip' && inv.equip[it.slot] === it).length, btn: !!document.querySelector('#runloot .wear'), left: runLoot.upgrades(game.dungeon).length }));
  ok(worn.worn >= 1 && !worn.btn && worn.left === 0, '按 G 一键换上，换完按钮消失', worn);
  // 选牌：→ 选第 2 张，X 翻开；键盘焦点落到“再次挑战”
  await page.keyboard.press('ArrowRight'); await page.waitForTimeout(60);
  ok(await page.evaluate(() => document.querySelectorAll('#result .card')[1].classList.contains('kf')), '← → 在卡牌之间移动');
  await page.waitForTimeout(420); await page.keyboard.press('KeyX'); await page.waitForTimeout(250);
  s = await st(page); ok(s.flip >= 1 && s.kf === '再次挑战', 'X 翻开选中的牌，然后选中“再次挑战”', s);
  await page.keyboard.press('KeyX'); await page.waitForTimeout(200); s = await st(page); ok(s.open, '刚翻完牌又按一下 X：不会直接再来一局', s);
  const nx = s.btns.find(b => /^挑战/.test(b));
  ok(!!nx, '已解锁下一难度：有直接挑战的按钮', s.btns);
  ok(await page.evaluate(() => /疲劳 \d+\/\d+ · 这张图还能打 \d+ 局/.test(document.querySelector('#result').textContent)), '显示疲劳还够打几局');
  await page.waitForTimeout(900); if (SHOT) await page.screenshot({ path: SHOT + '/result_after.png' });
  await page.keyboard.press('ArrowUp'); await page.waitForTimeout(60);
  ok(await page.evaluate(() => { const k = document.querySelector('#result .kf'); return k && k.classList.contains('card'); }), '↑ 移到黄金牌');
  await page.keyboard.press('ArrowDown'); await page.waitForTimeout(420);
  const d0 = await page.evaluate(() => game.dungeon.diff);
  await page.keyboard.press('ArrowRight'); await page.waitForTimeout(60); await page.keyboard.press('Enter'); await page.waitForTimeout(1500);
  const n1 = await page.evaluate(() => ({ scene: game.scene, diff: game.dungeon && game.dungeon.diff, st: game.dungeon && game.dungeon.state, loot: game.dungeon && game.dungeon.loot }));
  ok(n1.scene === 'dungeon' && n1.diff === d0 + 1 && n1.st === 'play' && !(n1.loot && n1.loot.list.length), '→ 回车：直接挑战下一难度，收获重新记', n1);
  // Esc：没翻牌先翻一张，再按回城
  await helpers(page); await finish(page); await page.waitForTimeout(800);
  await page.keyboard.press('Escape'); await page.waitForTimeout(300); s = await st(page); ok(s.open && s.flip >= 1, 'Esc：没翻牌时先翻一张', s);
  await page.waitForTimeout(800); await page.keyboard.press('Escape'); await page.waitForTimeout(1500); ok((await st(page)).scene === 'town', '再按 Esc：回城');

  // 选图窗口
  await page.evaluate(() => { const S = Object.values(SCENES).find(s => (s.gates || []).filter(gateVisible).length > 1 && s.gates.some(g => g.dungeon === 'lorien')) || Object.values(SCENES).find(s => (s.gates || []).filter(gateVisible).length > 1); for (const g of S.gates) save.data.unlocked[g.dungeon] = 2; menus.dgSel = null; menus.dgDiff = 0; menus.open('dungeon', { scene: S.id }); }); await page.waitForTimeout(500);
  const diffOf = () => page.evaluate(() => { const e = menus.wins.dungeon; return { d: [...e.querySelectorAll('.diff')].findIndex(x => x.classList.contains('sel')), i: [...e.querySelectorAll('.dgi')].findIndex(x => x.classList.contains('sel')), n: e.querySelectorAll('.dgi').length }; });
  const a0 = await diffOf(); await page.keyboard.press('ArrowRight'); const a1 = await diffOf();
  ok(a1.d === a0.d + 1, '选图：→ 换难度', [a0, a1]);
  if (a0.n > 1) { await page.keyboard.press('ArrowDown'); const a2 = await diffOf(); ok(a2.i === Math.min(a0.n - 1, a0.i + 1), '选图：↓ 换地下城', a2); await page.keyboard.press('ArrowUp'); }
  if (SHOT) await page.screenshot({ path: SHOT + '/pick.png' });
  await page.keyboard.press('KeyX'); await page.waitForTimeout(1500); ok((await st(page)).scene === 'dungeon', '选图：X 进入');

  // NPC 菜单
  await page.evaluate(() => { goTown(); }); await page.waitForTimeout(1200);
  await page.evaluate(() => { const N = Object.values(NPCS).find(n => n.services.some(s => s.startsWith('enhance'))); window.__N = N; menus.open('npc', N); }); await page.waitForTimeout(300);
  const find = await page.evaluate(() => { const L = [...menus.wins.npc.querySelectorAll('.npcmenu .qitem, .npcmenu .btn')]; return L.findIndex(b => /强化/.test(b.textContent) && !/继承/.test(b.textContent)); });
  for (let i = 0; i <= find; i++) await page.keyboard.press('ArrowDown');
  if (SHOT) await page.screenshot({ path: SHOT + '/npc.png' });
  await page.keyboard.press('KeyX'); await page.waitForTimeout(450);
  ok(await page.evaluate(() => menus.isOpen('enhance')), 'NPC 菜单：↓ 选中“强化”，X 打开', find);
  // 强化窗：X = 强化
  const e0 = await page.evaluate(() => { game.gold = 1e7; inv.add(makeItem('crystal', 500)); const it = inv.equip.weapon; it.enh = 0; IW.enhSrc = 'worn'; IW.enhSel = it; IW.enhMsg = null; menus.wins.enhance._render(); return it.enh; });
  await page.keyboard.press('KeyX'); await page.waitForTimeout(1500);
  ok(await page.evaluate(() => inv.equip.weapon.enh) === e0 + 1, '强化窗：X = 强化');
  if (SHOT) await page.screenshot({ path: SHOT + '/enhance.png' });
  // 有破碎风险：第一下回车只弹确认框，紧接着的第二下不算，停一下再按才强化
  await page.evaluate(() => { inv.equip.weapon.enh = 13; IW.enhGuard = false; IW.enhMsg = null; menus.wins.enhance._render(); }); await page.waitForTimeout(500);
  await page.keyboard.press('Enter'); await page.waitForTimeout(80); await page.keyboard.press('Enter'); await page.waitForTimeout(150);
  const dl = await page.evaluate(() => ({ dlg: !!document.querySelector('.idlg-wrap'), busy: !!IW.enhBusy })); ok(dl.dlg && !dl.busy, '强化有破碎风险：连按两下回车不会跳过确认', dl);
  await page.keyboard.press('Escape'); await page.waitForTimeout(100); ok(await page.evaluate(() => !document.querySelector('.idlg-wrap') && menus.isOpen('enhance')), 'Esc 只关确认框');
  // 改了攻击键：NPC 菜单跟着改
  await page.evaluate(() => { menus.closeAll(); window.__atk = KEYMAP.attack; KEYMAP.attack = ['KeyJ']; menus.open('npc', __N); }); await page.waitForTimeout(250);
  for (let i = 0; i <= find; i++) await page.keyboard.press('ArrowDown'); await page.keyboard.press('KeyJ'); await page.waitForTimeout(200);
  ok(await page.evaluate(() => { KEYMAP.attack = __atk; return menus.isOpen('enhance'); }), '攻击键改成 J 后，NPC 菜单用 J 确认');
  // 回车被窗口用掉以后，不再传给后面的监听（登录后回车会打开聊天）
  const ent = await page.evaluate(() => { menus.closeAll(); let n = 0; const f = e => { if (e.code === 'Enter') n++; }; addEventListener('keydown', f); menus.open('dungeon', { dungeon: 'lorien' }); dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter', key: 'Enter', cancelable: true })); removeEventListener('keydown', f); menus.closeAll(); return n; });
  ok(ent === 0, '选图按回车：不会再去打开聊天', ent);

  // 数据：所有装备的部位名都对；旧存档里写错的项链能戴上
  const bad = await page.evaluate(() => Object.values(ITEMS).filter(D => D.kind === 'equip' && !SLOTS.includes(D.slot)).map(D => D.key + ':' + D.slot)); ok(!bad.length, '所有装备的部位名都有效', bad);
  const nk = await page.evaluate(() => { menus.closeAll(); const it = makeItem('ep_pw_soul'); it.slot = 'necklace'; inv.equip = { ...inv.equip, necklace: it }; inv._normEq = null; inv.ensure(); const bag = inv.items.includes(it) && !inv.equip.necklace; game.lvl = 70; const w = inv.wear(it); return { bag, slot: it.slot, w: inv.equip.neck === it }; });
  ok(nk.bag && nk.slot === 'neck' && nk.w, '帕特里斯之魂：旧存档戴错格的放回背包，能戴到项链位', nk);
  const errs = logs.filter(l => l.type === 'pageerror'); ok(!errs.length, '没有页面报错', errs.slice(0, 3));
} finally { await browser.close(); }

// 手机横屏：左侧面板不盖住按钮
{
  const b = await chromium.launch({ headless: true, executablePath: CHROME_EXE }), cx = await b.newContext({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }); await cx.addInitScript(oldHand);
  const pg = await cx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
  try {
    await setup(pg); await helpers(pg); await finish(pg); await pg.waitForTimeout(2200);
    await pg.evaluate(() => document.querySelectorAll('#result .card')[0].click()); await pg.waitForTimeout(700);
    if (SHOT) await pg.screenshot({ path: SHOT + '/mobile.png' });
    const R = await pg.evaluate(() => { const r = e => e.getBoundingClientRect(), P = r(document.querySelector('#runloot')), hit = []; for (const e of document.querySelectorAll('#result .card, #result .row .btn')) { const q = r(e); if (q.width && q.left < P.right - 1 && q.right > P.left && q.top < P.bottom && q.bottom > P.top) hit.push(e.textContent || 'card'); } const bs = [...document.querySelectorAll('#result .row .btn')].map(r); return { hit, out: bs.filter(q => q.bottom > innerHeight || q.right > innerWidth || q.left < 0).length, P: [P.left, P.top, P.right, P.bottom].map(Math.round) }; });
    ok(!R.hit.length && !R.out, '手机：收获面板不盖卡牌和按钮，按钮都在屏幕里', R);
    ok(!errs.length, '手机：没有页面报错', errs.slice(0, 3));
  } finally { await b.close(); }
}
console.log(`\n${fail ? '失败' : '通过'}：${pass} 通过，${fail} 失败`); process.exit(fail ? 1 : 0);
