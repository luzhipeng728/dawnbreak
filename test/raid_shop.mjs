// 团本商店：融合装备只能用对应团本的材料兑换（随机掉落 / 领主 / 深渊 / 宇宙灵魂兑换 / 史诗自选都没有）、材料本身不卖；材料不够不扣东西；普通商店照旧收金币；价格约等于普通模式一周的收入
// 用法：node build.mjs && node test/raid_shop.mjs
import { launch, URL_BASE } from './lib.mjs';
import fs from 'node:fs';
const out = 'test/shots/raid_shop'; fs.mkdirSync(out, { recursive: true });
const { browser, page, logs } = await launch({ width: 1280, height: 720 });
let n = 0, bad = 0; const ok = (c, m, d = '') => { n++; if (!c) bad++; console.log((c ? '✓ ' : '✗ ') + m, d === '' ? '' : JSON.stringify(d).slice(0, 500)); };
try {
  await page.goto(URL_BASE + '?town&fresh&cls=sword&mute'); await page.waitForFunction(() => window.__READY && game.player && game.scene === 'town', null, { timeout: 60000 });
  const a = await page.evaluate(() => { const o = {}, R = ['siroco_raid', 'anton_raid', 'ozma_raid'], all = [...SIROCO_RAID_GEAR, ...ANTON_RAID_GEAR, ...OZMA_RAID_GEAR];
    game.lvl = 60; game.gold = 1e9; inv.ensure(); inv.cap = 60;
    const shelf = S => S.tabs.flatMap((T, i) => shopGoods(S, i)), mats = ['raid_petal', 'raid_immaterial', 'raid_magic_ore', 'raid_an_core', 'raid_ozma_grudge'];
    o.mats = Object.values(SHOPS).filter(S => shelf(S).some(k => mats.includes(k))).map(S => S.id);
    o.free = R.flatMap(id => shelf(SHOPS[id]).filter(k => all.includes(k) && !shopCost(SHOPS[id], k))); o.n = R.reduce((s, id) => s + shelf(SHOPS[id]).filter(k => all.includes(k)).length, 0);
    o.other = Object.values(SHOPS).filter(S => !R.includes(S.id) && shelf(S).some(k => all.includes(k))).map(S => S.id);
    // 别的来源一件都没有；团本翻牌的奖励表里还在
    game.lvl = 70; const F = new Set(all), own = k => F.has(k), hit = []; for (let i = 0; i < 4000; i++) for (const a of [0, 1]) { const it = rollEpic(60 + i % 8, { abyss: !!a }); if (it && own(it.key)) hit.push('rollEpic'); }
    for (const id in DUNGEONS) if ((autoDropTable(DUNGEONS[id]).boss || []).some(x => own(x[0]))) hit.push('领主 ' + id);
    for (const id in MON_DROPS) if (MON_DROPS[id].some(e => JSON.stringify(e).match(/raid_(si|an|oz)_[a-z]+_\d/))) hit.push('怪 ' + id);
    if (abyssExchangeKeys().some(own)) hit.push('宇宙灵魂'); if (epicChoiceKeys(70).some(own)) hit.push('自选礼盒'); if (GEAR.some(D => own(D.key))) hit.push('随机池');
    o.leak = [...new Set(hit)]; o.raid = ['siroco', 'anton', 'ozma'].map(r => JSON.stringify(RAID_DEFS[r].rewards).match(/raid_(si|an|oz)_[a-z]+_\d/g)?.length || 0); o.pool = abyssExchangeKeys().length; game.lvl = 60;
    const S = SHOPS.siroco_raid, k = SIROCO_RAID_GEAR[0], k2 = SIROCO_RAID_GEAR[1], C = shopCost(S, k), st = () => [inv.count('raid_petal'), inv.count('raid_immaterial'), inv.count(k) + inv.count(k2), 1e9 - game.gold];
    o.gold = [shopBuy([{ key: k, n: 1 }], S), ...st()];
    inv.add(makeItem('raid_petal', C.raid_petal * 2)); inv.add(makeItem('raid_immaterial', C.raid_immaterial * 2 - 1)); const full = st();
    o.lack2 = [shopBuy([{ key: k, n: 1 }, { key: k2, n: 1 }], S), JSON.stringify(st()) === JSON.stringify(full)];
    o.one = [shopBuy([{ key: k, n: 1 }], S), ...st()]; inv.add(makeItem('raid_immaterial', 1)); o.two = [shopBuy([{ key: k2, n: 1 }], S), ...st()];
    const g0 = game.gold; o.potion = [shopBuy([{ key: 'hpM', n: 2 }], S), g0 - game.gold === shopPrice(S, 'hpM') * 2 && shopPrice(S, 'hpM') > 0];
    // 一周（2 次）普通模式的平均收入能换几件
    o.week = R.map(id => { const raid = id.replace('_raid', ''), Q = SHOPS[id].tabs[0].cost, got = {}, N = 3000, s = RAID_CORE.init(raid, [{ uid: 1, cid: 1, name: 'a', cls: 'sword' }], 'normal', Date.now());
      for (let i = 0; i < N; i++) { const p1 = RAID_CORE.rollReward(s, 1, 1).cards, p2 = RAID_CORE.rollReward(s, 1, 2).cards; for (const c of [p1[i % p1.length], ...p2]) got[c.key] = (got[c.key] || 0) + (c.n || 1) * 2 / N; } return [raid, +Math.min(...Object.keys(Q).map(m => (got[m] || 0) / Q[m])).toFixed(2)]; });
    return o; });
  ok(!a.mats.length, '哪家商店都不卖团本材料', a.mats); ok(a.n === 52 && !a.free.length && !a.other.length, '52 件融合装备都要用材料兑换，别的商店没有', [a.n, a.free, a.other]);
  ok(!a.leak.length && a.pool > 50, '随机掉落、地下城领主、深渊、宇宙灵魂兑换、史诗自选里都没有融合装备', [a.leak, a.pool]); ok(a.raid.every(n => n >= 12), '团本翻牌照样能出', a.raid);
  ok(a.gold[0] === false && a.gold[3] === 0 && a.gold[4] === 0, '只有金币、没有材料：换不了，金币不扣', a.gold);
  ok(a.lack2[0] === false && a.lack2[1], '一次换两件、材料只够一件：整单不成，什么都不扣', a.lack2);  ok(a.one[0] && a.one[1] === 30 && a.one[2] === 5 && a.one[3] === 1 && a.one[4] === 0, '材料够：扣 30 花瓣 + 6 无形之息，金币不动', a.one); ok(a.two[0] && a.two[1] === 0 && a.two[2] === 0 && a.two[3] === 2, '刚好够：扣到 0', a.two);
  ok(a.potion[0] && a.potion[1], '团本补给还是收金币'); ok(a.week.every(w => w[1] >= 0.85 && w[1] <= 1.3), '普通模式一周的收入约换 1 件', a.week);
  // 窗口：材料持有 / 需要写在每一行，不够标红；选中后确认框写材料
  await page.evaluate(() => { inv.add(makeItem('raid_petal', 45)); inv.add(makeItem('raid_immaterial', 4)); menus.closeAll(); IW.shopCat = {}; IW.shopSel = {}; menus.open('shop', { shop: 'siroco_raid' }); }); await page.waitForTimeout(400);
  await page.locator('[data-win="shop"] .srow').first().click(); await page.waitForTimeout(200); await page.screenshot({ path: out + '/lack.png' });
  const u = await page.evaluate(() => { const w = menus.wins.shop, r = w.querySelector('.srow'), b = [...w.querySelectorAll('.shopfoot .btn')].pop(); return { row: r.querySelector('.pr').innerText.split('\n'), red: r.querySelectorAll('.pr .no').length, btn: b.textContent, off: b.classList.contains('off'), foot: w.querySelector('.shopfoot').innerText, over: r.scrollWidth > r.clientWidth + 1, gold: /\d G/.test(r.innerText) }; });
  ok(u.row.join() === '紫英花瓣 45/30,无形之息 4/6' && u.red === 1 && !u.gold && !u.over, '每一行写着持有 / 需要，不够的标红', u); ok(u.off && u.btn.startsWith('兑换'), '材料不够：兑换按钮是灰的', u.btn);
  await page.evaluate(() => { inv.add(makeItem('raid_immaterial', 4)); menus.wins.shop._render(); }); await page.locator('[data-win="shop"] .shopfoot .btn').last().click(); await page.waitForTimeout(300); await page.screenshot({ path: out + '/confirm.png' });
  ok(await page.evaluate(() => /确认兑换/.test(document.body.innerText) && /紫英花瓣 ×30、无形之息 ×6/.test(document.body.innerText)), '确认框写清楚要多少材料'); await page.keyboard.press('Enter'); await page.waitForTimeout(300);
  ok(await page.evaluate(() => inv.count('raid_petal') === 15 && inv.count('raid_immaterial') === 2), '确认后扣材料、给装备', await page.evaluate(() => [inv.count('raid_petal'), inv.count('raid_immaterial')]));
  await page.evaluate(() => { menus.closeAll(); IW.shopCat = {}; menus.open('shop', { shop: 'seria' }); }); await page.waitForTimeout(300);
  ok(await page.evaluate(() => { const w = menus.wins.shop; return /\d G/.test(w.querySelector('.srow .pr').textContent) && [...w.querySelectorAll('.shopfoot .btn')].pop().textContent === '购买选中'; }), '普通商店照旧');
  ok(!logs.some(l => l.type === 'pageerror'), '页面没有报错', logs.filter(l => l.type === 'pageerror').slice(0, 2));
} finally { await browser.close(); }
console.log(`\n${n - bad}/${n} 通过`); process.exit(bad ? 1 : 0);
