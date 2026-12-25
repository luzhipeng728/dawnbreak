/* =====================================================================
   开场小剧情（docs/NEWBIE.md §2）：新账号建好第一个角色后先玩一段——三间房，一分多钟，边玩边学会 走 / 打 / 放技能 / 躲，最后砸开笼子救出赛丽亚
   （第一个主线任务的台词“是你把我从哥布林的笼子里救出来的”说的就是这一段）
   - 借用地下城系统（固定三间房 + 一条地图规则 ROOM_RULES.prologue），但不在 DUNGEONS 里登记：世界地图、图鉴、掉落表、每日任务都看不到它
   - story 标记（game/dungeon.js）：不扣疲劳、不算击杀、死了直接站起来；怪不掉落、不给经验。左上角随时可以跳过；说明窗口里可以再看一遍
   ===================================================================== */
const PROLOGUE = { id: 'prologue', name: '林间小路', story: 1, lvl: [1, 1], theme: 'forest', bgm: 'dungeon', mobs: [['goblin', 1]], boss: { kind: 'goblin', lvl: 1 }, roomRule: { kind: 'prologue' },
  fixed: { cols: 5, rows: 1, rooms: [{ at: [2, 0], prep: 1, w: 1150 }, { at: [3, 0], prep: 1, w: 1150 }, { at: [4, 0], prep: 1, w: 1150 }] } };
const PR_MOBS = ['goblin', 'goblinThrower', 'goblinCaptain'];
addStyle(`
#prline{position:absolute;left:50%;top:calc(var(--u) * 96px);transform:translateX(-50%);z-index:3;pointer-events:none;padding:.45em 1.2em;border-radius:.6em;background:rgba(10,8,12,.8);color:#fff;font-size:1.35em;font-weight:700;white-space:nowrap;animation:prin .25s ease-out}
#prline b{color:#8affc0;margin-right:.6em}
@keyframes prin{from{opacity:0}}
#prskip{position:absolute;left:calc(var(--u) * 24px);top:calc(var(--u) * 24px);z-index:4;opacity:.85}
#prfade{position:absolute;inset:0;background:#000;z-index:60;opacity:0;transition:opacity .7s;pointer-events:none}
#prfade.on{opacity:1}
body.touchui #prskip{min-height:34px;left:calc(var(--u) * 24px);top:calc(var(--u) * 108px)}
`);
const prologue = {
  on: false, els: [],
  // 什么时候放：这台机器没放过，而且账号里还没有 10 级以上的角色
  want: () => !uiPref('prologue') && !(save.chars || []).some(c => c && c.lvl >= 10),
  // 组队准备 / 决斗 / 已经在图里：不能放
  busy: () => game.scene !== 'town' || !!game.duel || coop.active(),
  // first = 刚建好角色（还没进过城）
  start(first) {
    if (!first && this.busy()) return toastMsg('现在不能看，忙完再来', '#ffb08a');
    setPref('prologue', true); const cls = save.data.cls;
    return loadArtKeys([NPCS.seria.art, 'world/o_cage']).then(() => withLoading(['spr:' + cls, 'bg:forest', ...monBundles(PR_MOBS)], () => {
      if (!first && this.busy()) return;   // 加载的这一会儿队长开图了
      if (first) { game.player = makePlayer(cls); save.apply(); cmdLabel(cls); recalcStats(game.player); game.player.hp = game.player.hpMax; game.player.mp = game.player.mpMax; }
      this.on = true;
      const dg = new Dungeon(PROLOGUE); dg.layout.boss.type = 'normal';   // 最后一间也是普通房：没有领主、不进结算翻牌
      dg.start(); this.skipBtn();
    }));
  },
  skipBtn() { const b = h('button', { class: 'btn', id: 'prskip', onclick: () => { sfx.click(); this.end(); } }, '跳过开场'); dom.append(b); this.els.push(b); },
  say(who, txt, sec = 3) { const o = document.getElementById('prline'); if (o) o.remove(); if (!txt) return; const e = h('div', { id: 'prline' }, who ? h('b', {}, who) : null, txt); dom.append(e); this.els.push(e); if (sec) game.after(sec, () => e.remove()); },
  end() { if (!this.on || this.ending) return; this.ending = true; const f = h('div', { id: 'prfade' }); dom.append(f); void f.offsetWidth; f.classList.add('on'); coach.clear(); setTimeout(() => { Promise.resolve(game.dungeon && game.dungeon.def === PROLOGUE ? goTown() : 0).then(() => afterEnterWorld()).finally(() => { this.ending = false; f.classList.remove('on'); setTimeout(() => f.remove(), 800); }); }, 700); },
  // 不管是演完、跳过还是从系统菜单回城，进城时统一收尾
  off() { this.on = false; coach.clear(); for (const e of this.els) e.remove(); this.els = []; },
  clean() { if (!this.on) return; this.off(); const p = game.player; p.hp = p.hpMax; p.mp = p.mpMax; save.write(); },
};
bus.on('sceneEnter', () => prologue.clean());
bus.on('charLeave', () => prologue.off());
bus.on('dungeonEnter', e => { if (prologue.on && e.id !== PROLOGUE.id) prologue.off(); });   // 被别的地下城顶掉

/* ---- 剧情步骤：on 开始时做什么，ok 返回 true 就进下一步 ---- */
const prMob = (P, kind, x, y, o = {}) => { const m = spawnMonster(kind, x, y, { lvl: 1, mul: 0.55, atkMul: 0.5, ...o }); m.noLoot = true; m.face = -1; m.aiCd = 1.2; return m; };
const prClear = () => !rrMobs().length;
const PR_STEPS = [
  [   // 第 1 间：走路、普攻、跑
    { on(P) { P.mark = [430, DEPTH * 0.62]; coach.ask('spot'); game.after(0.8, () => prologue.say('？？？', '有人吗……救救我！')); }, ok: (P, p) => Math.hypot(p.x - P.mark[0], (p.y - P.mark[1]) / GR) < 46 },
    { on(P) { P.mark = null; prMob(P, 'goblin', 800, DEPTH * 0.62); coach.ask('attack'); }, ok: prClear },
    { on(P) { prMob(P, 'goblin', 860, DEPTH * 0.2); prMob(P, 'goblin', 940, DEPTH * 0.85); coach.ask('align'); }, ok: prClear },
    { on(P) { P.mark = [P.W - 120, DEPTH / 2]; coach.ask('run'); prologue.say('？？？', '我在前面的营地里！'); }, ok: (P, p) => p.x > P.W - 210 },
  ],
  [   // 第 2 间：技能
    { on(P) { P.sk0 = game.skillBar.some(id => id && SKILLS[id] && !SKILLS[id].passive && game.skillLv[id] > 0) ? coach.ev.skill : -1e9; for (const [x, y] of [[720, 0.5], [790, 0.25], [800, 0.75]]) prMob(P, 'goblin', x, DEPTH * y); if (P.sk0 > -1e9) coach.ask('skill'); },   // 技能栏空着（自己清掉了）就不教这一步
      ok(P, p) { p.mp = Math.max(p.mp, p.mpMax * 0.5); if (coach.ev.skill <= P.sk0) { if (prClear()) prMob(P, 'goblin', clamp(p.x + 260, 200, P.W - 80), DEPTH / 2); return false; } if (coach.forced) coach.good(); return prClear(); } },
    { on(P) { coach.clear(); prMob(P, 'goblinThrower', 1000, DEPTH * 0.5); prMob(P, 'goblin', 900, DEPTH * 0.3); prMob(P, 'goblin', 900, DEPTH * 0.7); }, ok: prClear },
  ],
  [   // 第 3 间：躲红圈、打十夫长、砸笼子
    { on(P) { P.cage = spawnMonster('prCage', 900, DEPTH * 0.4, { lvl: 1 }); P.cage.pwWho = 'seria'; P.cage.invul = 1e9; P.cap = prMob(P, 'goblinCaptain', 700, DEPTH * 0.5, { mul: 1.7 }); P.cap.aiCd = 99; P.next = 1.2; P.n = P.dodge = 0; prologue.say('赛丽亚', '小心！他要砸过来了！'); coach.ask('step'); },
      ok(P, p, dt) { P.cap.aiCd = 99; P.cap.invul = 0.3; if ((P.next -= dt) <= 0) { P.next = 2.6; prRock(P, p); } return P.dodge > 0 || P.n > 4; } },
    { on(P) { coach.good(); P.next = 5; P.cap.aiCd = 0.6; P.cap.invul = 0; prologue.say('赛丽亚', '就是现在，打他！'); }, ok(P, p, dt) { if ((P.next -= dt) <= 0) { P.next = 6; prRock(P, p); } return prClear(); } },
    { on(P) { P.cage.invul = 0; P.mark = [P.cage.x - 46, P.cage.y]; coach.ask('cage'); }, ok: P => P.cage.dead || P.cage.remove },
    { on(P) { P.mark = null; coach.good(); P.t0 = game.t; P.cage.remove = true; fxDust(P.cage.x, P.cage.y, 12, 40); const N = NPCS.seria, e = new Ent({ team: 'n', name: N.name, model: IMG[N.art] ? new NpcModel(N.art, N.h, N.still) : buildSwordsman(), clips: CLIPS.sword, x: P.cage.x, y: P.cage.y, face: -1, shadowR: 18 }); e.npc = N; ents.push(e); fxBurst(e.x, e.y, 60, 160, '#8affc0');
      for (const [t, s] of [[0.3, '谢谢你！我还以为再也出不去了……'], [3, '我叫赛丽亚。这里不安全，先去我住的旅馆吧。'], [5.8, '咦，你的伤……喂！醒醒——']]) game.after(t, () => prologue.on && prologue.say('赛丽亚', s, 2.7)); },
      ok: P => game.t - P.t0 > 8.2 },
    { on() { prologue.end(); }, ok: () => false },
  ],
];
// 一块石头砸向玩家脚下：红圈里的人会挨打，走开或后跳就没事
function prRock(P, p) {
  P.n++; if (P.cap && !P.cap.dead) P.cap.play('roar', true);
  telegraph({ x: p.x, y: p.y, r: 62, dur: 1.25, col: '#ff4a3a', fire: g => { if (!rrOn(P) || P.cap && P.cap.dead) return; const hit = inGround(p, g.x, g.y, g.r) && p.z < 20 && !(p.invul > 0);
    fxShock(g.x, g.y, g.r, '#ff8a5a'); fxDust(g.x, g.y, 10, 30); sfx.boom(0.6); cam.shake = Math.max(cam.shake, 4);
    if (hit) { msArea(P.source, g.x, g.y, g.r, { dmg: 0.3, knock: 90, stun: 0.3 }, 0); rrText(p.x, p.y, '再来一次！', '#ffd070'); } else { P.dodge++; rrText(p.x, p.y, '漂亮！', '#8aff9a'); } } });
}
MON.prCage = pwGrid('铁笼', 'cage', 128, { hitHp: 4 }, { rrKeep: true });
ROOM_RULES.prologue = {
  tip: () => '',
  start(dg, P, room) { P.S = PR_STEPS[dg.layout.rooms.indexOf(room)] || []; P.i = -1; P.mark = null; this.next(P); },
  next(P) { P.i++; P.mark = null; const S = P.S[P.i]; P.due = S ? 1 : 0; },   // on 放到下一帧：进房时怪表还没清完
  update(dg, P, dt) {
    const p = game.player, S = P.S[P.i]; p.hp = Math.max(p.hp, Math.min(p.hpMax * 0.4, p.hp + p.hpMax * 0.4 * dt)); if (!S) return;
    if (P.due) { P.due = 0; S.on(P, p); return; }
    if (S.ok(P, p, dt)) { if (coach.forced && P.i < P.S.length) coach.good(); this.next(P); }
  },
  hold: (dg, P) => P.i < P.S.length,
  over(c, P) {
    if (!P.mark) return; const X = sx(P.mark[0]), Y = sy(P.mark[1], 0), k = 0.5 + 0.5 * Math.sin(game.t * 5);
    c.save(); c.strokeStyle = '#ffd23a'; c.lineWidth = 3; c.globalAlpha = 0.6 + 0.4 * k; c.beginPath(); c.ellipse(X, Y, 40 + k * 5, (40 + k * 5) * GR, 0, 0, TAU); c.stroke(); c.globalAlpha = 0.22; c.fillStyle = '#ffd23a'; c.fill();
    c.globalAlpha = 1; c.fillStyle = '#ffd23a'; c.strokeStyle = '#3a2208'; const y = Y - 92 + k * 8; c.beginPath(); c.moveTo(X, y + 18); c.lineTo(X - 14, y); c.lineTo(X - 5, y); c.lineTo(X - 5, y - 16); c.lineTo(X + 5, y - 16); c.lineTo(X + 5, y); c.lineTo(X + 14, y); c.closePath(); c.stroke(); c.fill(); c.restore();
  },
};
