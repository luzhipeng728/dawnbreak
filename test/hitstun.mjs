// 决斗平 A 体检：逐职业、逐武器量普攻每一下给对手的僵直、双方停顿、击倒 / 浮空，用来和官方排序、倍率对照（docs/PVP_HITSTUN.md）。
// 用法：WEB=1 node test/hitstun.mjs [职业:转职,...|all] [weapons]    加 weapons 时每种武器各量一遍，否则只量默认武器；OUT=文件 写 JSON
import fs from 'node:fs';
import { launch, URL_BASE } from './lib.mjs';
const [sel = 'all', mode = ''] = process.argv.slice(2);
const { browser, page, logs } = await launch({ width: 640, height: 360 });
await page.goto(URL_BASE + '?duel=sword&vs=gun&auto&ai=3&mute&fighter=1&priest=1');
await page.waitForFunction(() => window.__READY && game.duel, null, { timeout: 240000 });
const rows = await page.evaluate(async ([sel, allW]) => {
  await loadBundles(openClasses().map(c => 'spr:' + c)); game.paused = true; window.toastMsg = () => {};
  const jobs = openClasses().flatMap(c => [c + ':', ...openJobs(c).map(j => c + ':' + j)]).filter(j => sel === 'all' || sel.split(',').some(x => j === x || j.startsWith(x + ':')));
  const out = [];
  // 会换普攻 / 改僵直的状态：带着它再量一遍（+ 连着开）
  const BUFFS = { 'sword:berserker': ['frenzy', 'frenzy+rampage'], 'sword:soulbender': ['sb_kaiga', 'sb_karo'], 'sword:asura': ['as_domain'], 'fighter:nenmaster': ['fn_tiger'], 'fighter:striker': ['fs_power', 'fs_power+fs_burn'], 'priest:exorcist': ['pe_lotus'], 'priest:monk': ['pi_will'], 'mage:witch': ['wt_powder'], 'priest:avenger': ['pa_meta'], 'priest:crusader': ['pc_mace'] };
  for (const J of jobs) {
    const [cls, job] = J.split(':');
    const ws = allW ? CLASS_WTYPES(cls).filter(w => wtypeJobOk(w, job || null)) : [null];
    for (const w0 of ws) for (const bf of ['', ...(BUFFS[J] || [])]) {
      duel.start({ a: cls, ja: job || null, b: 'sword', jb: null, wa: w0, lv: DUEL_CFG.lv, ai: 3, auto: true, theme: 'ruinsDark' });
      const A = duel.a, B = duel.b; A.brain = B.brain = null; A.pad = new Pad(); B.pad = new Pad();
      A.control = (e, dt) => { e.pad.frame(game.t); playerControl(e, dt); }; B.control = e => e.pad.frame(game.t);
      for (let i = 0; i < 200 && duel.state !== 'fight'; i++) step(1 / 60);
      duel.guardT = 0; duel.timer = 9999;
      for (const id of bf ? bf.split('+') : []) { A.cool = {}; A.mp = A.mpMax; if (SKILLS[id]) castSkill(A, id); else console.log('没有技能', id); for (let i = 0; i < 90; i++) step(1 / 60); }
      for (let i = 0; i < 30; i++) step(1 / 60);
      const R = { job: J, bf, on: Object.keys(A.buffs).join(','), stg: Math.round((A.stagger || 0) + buffVal(A, 'stagger')), w: wtypeOf(A) || '-', aspd: +(A.aspd || 1).toFixed(2), acts: {} };
      for (const k of Object.keys(A.acts)) {
        const a = A.acts[k]; if (!a || !a.basic || k === 'back') continue;
        R.acts[k] = { dur: a.dur, hits: (a.hits || []).filter(h => h.box).map(h => {
          Object.assign(B, { hp: B.hpMax, z: 0, vz: 0, vx: 0, invul: 0, hitstop: 0, superArmor: 0, face: -1 }); B.act = null; B.setState('idle'); B.cmb = { ...B.cmb, hits: 0, dmg: 0, airDmg: 0, downDmg: 0, standDmg: 0, air: 0, down: 0, launch: 0, airT: 0, landed: false };
          A.hitstop = 0; A.act = { ...a }; A.setState('act'); A.x = 500; B.x = 550; A.y = B.y; A.face = 1;
          applyHit(A, B, { ...h, sure: true, dmg: 0.001 });
          const r = { n: h.max || (h.rep ? Math.max(1, Math.ceil((h.t1 - h.t0) / h.rep)) : 1), after: B.st, stun: +(B.stun || 0).toFixed(3), hsA: +A.hitstop.toFixed(3), hsB: +B.hitstop.toFixed(3), vz: Math.round(B.vz), vx: Math.round(B.vx) };
          if (B.st !== 'hit') r.stun = 0; return r;
        }) };
        if (!R.acts[k].hits.length && cls === 'gun') {   // 投射物普攻：真的打一枪，看第一发
          Object.assign(B, { hp: B.hpMax, z: 0, vz: 0, vx: 0, invul: 0, hitstop: 0, superArmor: 0, stun: 0 }); B.act = null; B.setState('idle'); B.cmb = { ...B.cmb, hits: 0, dmg: 0, airDmg: 0, downDmg: 0, standDmg: 0, air: 0, down: 0, launch: 0, airT: 0, landed: false };
          A.hitstop = 0; A.act = null; A.setState('idle'); A.x = 500; B.x = 640; A.y = B.y; A.face = 1; A.doAct(a);
          for (let i = 0; i < 40 && B.st === 'idle'; i++) step(1 / 60);
          if (B.st !== 'idle') R.acts[k].hits.push({ n: 1, after: B.st, stun: B.st === 'hit' ? +(B.stun || 0).toFixed(3) : 0, hsA: +(A.hitstop || 0).toFixed(3), hsB: +(B.hitstop || 0).toFixed(3), vz: Math.round(B.vz), vx: Math.round(B.vx) });
          for (let i = 0; i < 60; i++) step(1 / 60);
        }
      }
      A.act = null; A.setState('idle'); out.push(R);
    }
  }
  return out;
}, [sel, mode === 'weapons']);
for (const R of rows) {
  console.log(`${R.job.padEnd(20)} ${R.w}${R.bf ? ' 〔' + R.bf + '〕' : ''}  僵直度 ${R.stg}  状态 ${R.on}`);
  for (const k in R.acts) { const a = R.acts[k]; if (a.hits.length) console.log('    ' + k.padEnd(7) + `${a.dur}s `.padEnd(7) + a.hits.map(h => `${h.n > 1 ? h.n + '段×' : ''}${h.after === 'hit' ? '僵直 ' + h.stun.toFixed(2) : h.after === 'air' ? '浮空 vz ' + h.vz : h.after} 停顿 ${h.hsA}/${h.hsB} 推 ${h.vx}`).join(' | ')); }
}
if (process.env.OUT) fs.writeFileSync(process.env.OUT, JSON.stringify(rows));
const errs = logs.filter(l => /error/i.test(l)); if (errs.length) console.log(errs.slice(0, 5).join('\n'));
await browser.close();
