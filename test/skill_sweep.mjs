// 全职业 × 全转职 × 全武器 × 全部主动技能各放一遍，抓两种平时碰不到的毛病：放的时候报错、动作结束不了（人物定住）。技能全满、觉醒全开，对着几只木桩放，中途挨一下地图机关的伤害、再按一次技能键
// 用法：node test/skill_sweep.mjs [职业,职业]      （离线版，逻辑一步步推，全部职业约一两分钟）
import { launch, URL_BASE } from './lib.mjs';
import { acquireSlot } from './testlock.mjs';
const list = (process.argv[2] || 'sword,gun,mage,fighter,priest').split(','); let fails = 0;
await acquireSlot();   // 和别的套件共用并发名额；自己最多同时开 2 个浏览器
const one = async cls => {
  const { browser, page, logs } = await launch({ width: 640, height: 360 });
  await page.goto(`${URL_BASE}?test&mute&fresh&cls=${cls}`); await page.waitForFunction(() => window.__READY && game.player && game.room, null, { timeout: 60000 });
  const r = await page.evaluate(async cls => {
    game.paused = true; menus.closeAll && menus.closeAll(); const p = game.player, out = [], seen = new Set(); let n = 0;
    game.lvl = 70; for (const f of ['awaken', 'awaken2', 'awaken3']) save.data.flags[f] = true;
    const env = { name: '环境', team: 'e', face: 1, fighter: false, atk: 100, def: 0, lvl: 70, hp: 1, hpMax: 1, x: 500, y: 90, z: 0 };
    const tick = t => { for (let i = 0; i < t * 60; i++) { try { step(1 / 60); } catch (e) { frameErr('step', e); } } };
    const note = (why, id, w, j) => { const k = why + id; if (seen.has(k)) return; seen.add(k); out.push(`${j} ${w} ${id}（${SKILLS[id].name}）：${why}`); };
    for (const j of Object.keys(CLASSES[cls].jobs)) { if (CLASSES[cls].jobs[j].ready === false) continue;
      game.job = save.data.job = j; onJobChange(p, j); const ids = classSkills(cls, j).filter(id => SKILLS[id] && !SKILLS[id].passive && (SKILLS[id].act || SKILLS[id].instant)); for (const id of classSkills(cls, j)) if (SKILLS[id]) game.skillLv[id] = skillMaxLv(SKILLS[id]);
      for (const w of CLASS_WTYPES(cls)) { const it = rollEquip({ slot: 'weapon', lvl: 70, rar: 3, cls, wtype: w }); if (!it) continue; inv.equip.weapon = it; recalcStats(p);
        for (const id of ids) {
          for (let i = ents.length - 1; i >= 0; i--) if (ents[i] !== p) ents.splice(i, 1); projs.length = 0; groundFx.length = 0; fxList.length = 0; game.timers.length = 0;
          if (p.act) p.endAct(); Object.assign(p, { x: 400, y: 90, z: 0, vx: 0, vy: 0, vz: 0, hp: p.hpMax, mp: p.mpMax, cool: {}, status: {}, dead: false, stun: 0, hitstop: 0, invul: 0, face: 1 }); p.setState('idle'); if (p.charges) p.charges = {};
          for (const [x, y] of [[480, 90], [560, 100], [640, 80]]) { const m = spawnMonster('goblin', x, y, { lvl: 70, mul: 5000, atkMul: 0.01 }); m.control = null; m.invul = 0; }
          const e0 = frameErrs.length, errs = () => frameErrs.slice(e0).map(e => e.msg + ' @' + (e.stack.split('\n')[1] || '').trim().slice(0, 60)); n++;
          try { castSkill(p, id, false, 's0'); } catch (e) { frameErr('cast', e); }
          tick(0.35); p.invul = 0; try { applyHit(env, p, { dmg: 0.01, stun: 0, sure: true }, { src: env }); castSkill(p, id, false, 's0'); } catch (e) { frameErr('cast', e); }
          const a = p.act; tick(3); if (p.st === 'act' && p.act === a) tick(Math.min(25, (a.dur || 1) + 4)); if (p.act === a && p.st === 'act' && a.charge) tick((a.charge.max || 3) + 4); if (p.act === a && p.st === 'act') note('动作结束不了', id, w, j);
          if (frameErrs.length > e0) { note('报错 ' + errs()[0], id, w, j); frameErrs.length = e0; }
        } await new Promise(r => setTimeout(r, 0)); } }
    return { n, out };
  }, cls);
  const bad = logs.filter(l => l.type === 'pageerror'); if (r.out.length || bad.length) fails++;
  console.log(`${r.out.length || bad.length ? '✗' : '✓'} ${cls}：放了 ${r.n} 次`); for (const s of r.out) console.log('    ' + s); if (bad.length) console.log('    页面报错', bad.slice(0, 2).map(l => l.text.slice(0, 300))); await browser.close();
};
await Promise.all([0, 1].map(async () => { while (list.length) await one(list.shift()); }));
console.log(fails ? `${fails} 个职业有问题` : '全部通过'); process.exit(fails ? 1 : 0);
