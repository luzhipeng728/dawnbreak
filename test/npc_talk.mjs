// 城里 NPC 的闲话（第四批第 7 轮）：台词表校验、闲聊轮换不重复、按进度解锁的话先说、头顶冒话和"…"小气泡、设置里能关
import { launch, URL_BASE } from './lib.mjs';
import fs from 'fs';
const out = 'test/shots/npc_talk'; fs.mkdirSync(out, { recursive: true });
let fail = 0; const ok = (c, m, x = '') => { console.log(c ? '  ✓' : '  ✗', m, x); if (!c) fail++; };
const { browser, page, logs } = await launch({ width: 1280, height: 720 });
await page.goto(`${URL_BASE}?town&mute&cls=gun&fresh`); await page.waitForFunction(() => window.__READY); await page.waitForTimeout(800);
const closeAll = () => page.evaluate(() => { while (menus.stack.length) menus.close(menus.stack[menus.stack.length - 1]); });
await closeAll();

// 1. 台词表：每个 NPC 都有，条件里的任务 / 地下城都存在，文字守规矩
const chk = await page.evaluate(() => {
  const E = [], txt = [], KEYS = ['lv', 'q', 'nq', 'job', 'clear', 'fate'];
  for (const id in NPCS) if (!NPC_TALK[id] || !(NPC_TALK[id].idle || []).length) E.push(`${id} 没有头顶冒的话`);
  let says = 0, idle = 0;
  for (const [id, T] of Object.entries(NPC_TALK)) {
    if (!NPCS[id]) E.push(`${id} 不是 NPC`);
    for (const s of T.idle || []) { idle++; txt.push([id, s]); if ([...s].length > 14) E.push(`${id} 冒的话太长：${s}`); }
    for (const r of T.says || []) {
      says++; const [w, ...L] = r;
      if (!w || !L.length || !Object.keys(w).length) E.push(`${id} says 格式不对`);
      for (const k in w) if (!KEYS.includes(k)) E.push(`${id} 未知条件 ${k}`);
      for (const k of ['q', 'nq']) if (w[k] && !QUESTS[w[k]]) E.push(`${id} 任务不存在 ${w[k]}`);
      if (w.clear && !DUNGEONS[w.clear]) E.push(`${id} 地下城不存在 ${w.clear}`);
      for (const s of L) txt.push([id, s]);
    }
  }
  for (const [id, s] of txt) { if (/[!！]/.test(s)) E.push(`${id} 感叹号：${s}`); if (/[—–]/.test(s)) E.push(`${id} 破折号：${s}`); if (/[A-Za-z]/.test(s)) E.push(`${id} 英文：${s}`); }
  return { E, n: Object.keys(NPC_TALK).length, npcs: Object.keys(NPCS).length, says, idle };
});
ok(!chk.E.length, `台词表：${chk.n}/${chk.npcs} 个 NPC，头顶 ${chk.idle} 句，进度台词 ${chk.says} 条`, chk.E.slice(0, 8).join(' | '));

// 2. 闲聊轮换：一轮里不重复，下一轮第一句不是上一轮最后一句
const rot = await page.evaluate(() => {
  const N = NPCS.linus, n = (N.lines || []).length + talkUnlocked(N).length, got = [];
  for (let i = 0; i < n; i++) got.push(npcChat(N).join('/'));
  const next = npcChat(N).join('/');
  return { n, uniq: new Set(got).size, last: got[n - 1], next };
});
ok(rot.uniq === rot.n && rot.next !== rot.last, `闲聊一轮 ${rot.n} 句不重复，换轮不接着说同一句`, JSON.stringify(rot).slice(0, 200));

// 3. 进度台词：条件满足后打开对话先说它，只先说一次，之后进入轮换
const prog = await page.evaluate(() => {
  const N = NPCS.ray, T = NPC_TALK.ray ??= { idle: ['……'], says: [] }, line = '测试：防线那边太平多了。';
  T.says.push([{ q: 'q_m03' }, line]);
  const before = npcChat(N, true)[0];
  save.data.questDone.q_m03 = Date.now();
  const fresh = !!talkFresh(N), first = npcChat(N, true)[0], again = npcChat(N, true)[0];
  const pool = []; for (let i = 0; i < 12; i++) pool.push(npcChat(N)[0]);
  T.says.pop(); delete save.data.questDone.q_m03;
  return { before, fresh, first, again, inPool: pool.includes(line), line };
});
ok(prog.before !== prog.line && prog.fresh && prog.first === prog.line && prog.again !== prog.line && prog.inPool, '做完任务后：打开对话先提这件事，只提一次，之后在闲聊里轮着说', JSON.stringify(prog).slice(0, 240));

// 3b. 老存档第一次进城：已经解锁的进度台词都算提过，不会满城"…"（这些话照样在闲聊里轮）
const seed = await page.evaluate(() => {
  const keep = save.data.flags.talk, added = [];
  delete save.data.flags.talk;
  for (const q of Object.values(QUESTS)) if (q.type === 'main' && q.lvl <= 40 && !save.data.questDone[q.id]) { save.data.questDone[q.id] = 1; added.push(q.id); }
  const NS = Object.values(NPCS).filter(N => NPC_TALK[N.id]);
  const unlocked = NS.filter(N => talkUnlocked(N).some(x => x.news)).length, dots = NS.filter(N => talkFresh(N, true)).length;
  const sh = NS.find(N => talkUnlocked(N).some(x => x.news)), pool = []; for (let i = 0; i < 20; i++) pool.push(npcChat(sh).join('/'));
  const inPool = talkUnlocked(sh).filter(x => x.news).some(x => pool.includes(x.pages.map(questFmt).join('/')));
  for (const id of added) delete save.data.questDone[id]; save.data.flags.talk = keep;
  return { unlocked, dots, inPool, who: sh.id };
});
ok(seed.unlocked >= 10 && seed.dots === 0 && seed.inPool, '老存档第一次进城：不会满城"…"，以前的进度台词照样在闲聊里轮', JSON.stringify(seed));

// 4. 对话窗里的「闲聊」按钮
const win = await page.evaluate(async () => {
  openNpc(NPCS.linus); await new Promise(r => setTimeout(r, 300));
  const W = menus.wins.npc, b = [...W.querySelectorAll('button')].find(x => x.textContent === '闲聊'), seen = new Set();
  for (let i = 0; i < 4; i++) { b.click(); await new Promise(r => setTimeout(r, 120)); npcSkip && npcSkip(); seen.add(npcUI.pages.join('/')); }
  return { open: menus.isOpen('npc'), seen: seen.size };
});
ok(win.open && win.seen >= 3, `对话窗点 4 次「闲聊」说了 ${win.seen} 句不同的`);
await page.screenshot({ path: `${out}/01-chat.png` });
await closeAll();

// 5. 头顶冒话：站在 NPC 旁边会冒，同一时间只冒一个；设置关掉就不冒
const b1 = await page.evaluate(async () => {
  if (world.S.id !== 'elvenguard') { enterScene('elvenguard'); for (let i = 0; i < 40 && !(world && world.S.id === 'elvenguard' && world.npcs.length); i++) await new Promise(r => setTimeout(r, 100)); }
  const e = world.npcs.find(e => e.npc.id === 'linus'), p = game.player; p.x = e.x + 120; p.y = e.y;
  bark.who = null; bark.gap = 0; bark.cd = {}; await new Promise(r => setTimeout(r, 400));
  return { who: bark.who && bark.who.npc.id, text: bark.text.join('') };
});
ok(!!b1.who && b1.text.length > 0, '站在 NPC 旁边：头顶冒出一句', JSON.stringify(b1));
await page.waitForTimeout(500); await page.screenshot({ path: `${out}/02-bark.png` });
const b2 = await page.evaluate(async () => {
  setPref('npcTalk', false); bark.who = null; bark.gap = 0; bark.cd = {}; await new Promise(r => setTimeout(r, 600));
  const r = { who: bark.who }; setPref('npcTalk', true); return r;
});
ok(!b2.who, '设置里关掉「NPC 闲话」：不冒');

// 6. 有新话要说的 NPC 头上有"…"小气泡（画一帧不报错；没有任务标记时才画）
const dot = await page.evaluate(async () => {
  const e = world.npcs.find(e => !questMarkerInfo(e.npc.id)) || world.npcs[0], id = e.npc.id, T = NPC_TALK[id] ??= { idle: ['……'] }, line = '测试：新的话。';
  game.player.x = e.x - 90; bark.who = null; bark.gap = 99;
  T.says ??= []; T.says.push([{ lv: [1, 999] }, line]);
  const F = save.data.fate ??= {}, had = F.top, lvOnly = !!talkFresh(e.npc, true); T.says.pop(); T.says.push([{ fate: 1 }, line]); F.top = 99; e.talkT = 0;
  return { id, had, lvOnly, fresh: !!talkFresh(e.npc, true), mk: !!questMarkerInfo(id) };
});
await page.waitForTimeout(300); await page.screenshot({ path: `${out}/03-dot.png` });
await page.evaluate(([id, had]) => { NPC_TALK[id].says.pop(); bark.gap = 0; if (had === undefined) delete save.data.fate.top; else save.data.fate.top = had; }, [dot.id, dot.had]);
ok(dot.fresh && !dot.lvOnly && !dot.mk, '做了事才有的新话才画"…"，只看等级的不画', JSON.stringify(dot));

const errs = logs.filter(l => l.type === 'pageerror' || /逐帧出错/.test(l.text)); ok(!errs.length, '没有页面错误，也没有逐帧出错（画面代码的报错被 frameErr 接住，只在控制台）', errs.length ? errs[0].text.slice(0, 300) : '');
await browser.close();
console.log(fail ? `npc_talk: ${fail} 项失败` : 'npc_talk: 全部通过'); process.exit(fail ? 1 : 0);
