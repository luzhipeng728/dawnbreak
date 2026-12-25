/* =====================================================================
   06b. 打击感：命中那一瞬间看到 / 听到的东西（docs/HIT_FEEL.md）
   只管表现——受击姿势立刻摆出来、身体被打歪再弹回、刀口 / 血 / 冲击环、镜头顶一下、K.O. 定格；不改伤害、僵直、位置。
   入口：feelStruck（单机 / 主机 combat.js applyHit，联机 net/pvp.js hitFx，组队 net/coop.js）、feelSwing（出刀）、feelKO（决斗分胜负）
   ===================================================================== */
const FEEL = {
  flash: 0.05, flashHeavy: 0.066, flashA: 0.12,         // 闪白：官方打中时目标本身不变白（亮的是身上的火花），只留一点点提亮
  k: 430, d: 19,                                        // 身体弹簧（角频率约 21/秒，打歪后约 0.2 秒弹回、略微过头）
  lean: 0.06, leanHeavy: 0.12, leanAir: 0.12, leanAirHeavy: 0.22, sq: 0.02, sqHeavy: 0.04,   // 官方只换受击姿势、不变形：只留一点点
  airPose: 0.17,                                        // 空中挨打后，受击姿势停留多久再回到飘落姿势
  camK: 820, camD: 30, zoomOut: 8,                      // 镜头：弹簧回正、推近后每秒收回的速度
};
// 表现用的随机数单独一套：不占用 Math.random，固定种子的测试 / 回放不受影响
let feelSeed = 7;
const frnd = (a = 0, b = 1) => { feelSeed = (feelSeed * 16807) % 2147483647; return a + feelSeed / 2147483647 * (b - a); };
// 不流血的怪（机械 / 石头 / 骨头 / 灵体）：迸火星和碎屑
const FEEL_DRY = /mech|robot|golem|tank|skel|wisp|ghost|phantom|statue|furnace|cannon|gate|totem|shard|doll|drone|expeller|tesla|bone|lik|toy|pillar|block|crystal|heart|stone|rock|armor|spiz|hulk|lamp|shell|eye|obj/i;
const feelDry = t => !t.fighter && (t.bloodless ?? (t.bloodless = FEEL_DRY.test(t.kind || '') || !!(t.def_ && t.def_.msObj)));
// 这一下和我有没有关系：自己打的 / 打自己的 / 决斗双方全给，队友和召唤物的只给一点
const feelMine = (a, t) => (game.duel || a === game.player || t === game.player) ? 1 : a && a.owner === game.player ? 0.45 : 0.25;
// 命中特效跟着目标的个头走：打小怪不会整只被盖住
const feelSize = t => clamp((t.h || 100) * (t.scale || 1) / 100, 0.65, 1.2);
const bodyOf = e => e._bd || (e._bd = { l: 0, lv: 0, s: 0, sv: 0 });

/* ---- 身体：l = 往世界右边歪多少（站着是绕脚底错切，空中是绕腰转），s = 压扁多少 ---- */
function feelXf(c, e, sc) {
  const B = e._bd; if (!B) return;
  if (e.st === 'air' || e.st === 'dead' || e.z > 2) { const cy = -e.h * 0.42 * sc; c.translate(0, cy); c.rotate(B.l); c.scale(1 + B.s, 1 - B.s); c.translate(0, -cy); }
  else { c.transform(1, 0, -B.l, 1, 0, 0); c.scale(1 + B.s * 0.7, 1 - B.s); }
}
// 闪白强度（entity.js draw）：一开始最亮，3~4 帧内退掉
const feelFlashA = e => clamp(e.flash / 0.06, 0, 1) * FEEL.flashA;
// 顿帧里的抖动：刚打中最大，到顿帧结束收住
const feelShiver = e => { if (!(e.hitstop > 0)) return 0; const A = (e.hitHeavy || e.st === 'air' ? 3.6 : 2.4) * clamp(e.hitstop / 0.06, 0.35, 1); return Math.floor(game.t * 60) % 2 ? A : -A; };

// 打中的那一帧就把受击动作摆出来。以前要等顿帧结束才换，整个停顿里对方还是没挨打的站姿
function feelPose(t) {
  if (t.netMono) {   // 联机决斗的影子：主机的状态还在路上，先摆出受击
    if (t.act || t.netSt === 'held' || t.netSt === 'getup') return;
    const told = t.netSt === 'hit' || t.netSt === 'air' || t.netSt === 'down';   // 主机的受击状态已经到了：用它给的片段，不然会先摆一个再跳到另一个
    t.clipName = told && t.clips[t.netClip] ? t.netClip : t.z > 2 ? t.clipOr('air') : t.clipOr(t.hitHeavy ? 'hit2' : 'hit'); t.animT = 0;
    samplePose(t.clips[t.clipName] || t.clips.idle, 0, t.pose); return;
  }
  if (t.st === 'air' && !t.bouncing) { t._ahN = (t._ahN || 0) + 1; t._ahT = FEEL.airPose; }
  if (t.st === 'hit' || t.st === 'air' || t.st === 'down') t.animate(0);
}
// 空中挨打：仰身（hit2）和翻倒（air）轮着来，连招时看得出每一下都打到了
const feelAirClip = e => e._ahT > 0 && !e.bouncing ? (e._ahN % 2 ? e.clipOr('hit2', 'hit', 'air') : e.clipOr('air')) : null;

// 刀口的角度：跟着这一刀的挥动方向（player.js slashAt 记在 e._sw）：往下劈 = 斜下，往上撩 = 斜上
const cutAngle = (a, face) => { const s = a._sw && game.t - a._sw[1] < 0.3 ? a._sw[0] : 0; if (!s) return undefined; const g = s * 0.95 + frnd(-0.22, 0.22); return face < 0 ? Math.PI - g : g; };
/* ---- 命中 ---- o: { dir 往哪边推, heavy, crit, counter, launch, spike, down, guard, kind 音效类别, hx, hz, big, col, proj, was 打中前的状态 } */
function feelStruck(a, t, o) {
  const dir = o.dir || 1, H = !!(o.heavy || o.counter), air = t.st === 'air' || t.z > 2, hurt = !o.guard && (t.st === 'hit' || t.st === 'air' || t.st === 'down' || !!t.netMono && !t.act && !(t.superArmor > 0));
  const X = sx(t.x), w = X < -30 || X > WW + 30 ? 0 : feelMine(a, t) * (hurt ? 1 : 0.5);   // 镜头只跟看得见的；霸体 / 打不动的目标减半
  t.flash = H || o.crit ? FEEL.flashHeavy : FEEL.flash;
  if (hurt) feelPose(t);
  const B = bodyOf(t), big = t.boss || (t.weight || 1) > 1.8 ? 0.35 : 1, k = (hurt ? 1 : 0.3) * big;   // 霸体 / 大块头：只晃一点
  const L = air ? (H ? FEEL.leanAirHeavy : FEEL.leanAir) : t.st === 'down' ? 0.05 : H ? FEEL.leanHeavy : FEEL.lean;
  B.l = clamp(B.l * 0.3 + dir * L * k * frnd(0.85, 1.15), -0.6, 0.6); B.lv = 0; B.s = (H || o.launch ? FEEL.sqHeavy : FEEL.sq) * k * (o.launch ? -1 : 1); B.sv = 0;
  if (a && !o.proj && a !== t) { const A = bodyOf(a); A.l += dir * 0.035; A.s = Math.max(A.s, H ? 0.045 : 0.02); }   // 出手的人也往前压一下
  // 血 / 火星
  const x = o.hx ?? t.x, z = o.hz ?? t.z + 50, fresh = game.t - (t._blT ?? -9) > 0.06 && feelN <= 5, n = fresh ? (H ? 13 : 7) + (o.crit ? 4 : 0) : 0; if (fresh) t._blT = game.t;
  if (!n) { /* 刚溅过 */ }
  else if (o.guard) feelSparks(x, t.y + 1, z, -dir, 7, '#ffe9a8');
  else if (feelDry(t)) feelSparks(x, t.y + 1, z, dir, n, '#ffd9a0');
  else if (o.kind !== 'ice' && o.kind !== 'elec' || H) feelBlood(x, t.y + 1, z, dir, n, H ? 1.3 : 1, o.launch ? 1 : o.spike ? -1 : 0);
  if (o.launch && hurt && fresh) { feelRing(t.x, t.y, 2, 64, '#e8f4ff', 0.22, true); fxDust(t.x, t.y, 5, 16); }
  if (o.spike && hurt) feelRing(x, t.y, z, 46, '#ffe0b0', 0.16);
  // 镜头：只有大技能（震屏 ≥ SHAKE_MIN）才顺着打的方向顶一下、推近一点；普攻和小技能镜头不动（官方）
  if (!(o.shake >= SHAKE_MIN)) return;
  if (game.t - (cam.kickT ?? -9) > 0.05) { cam.kickT = game.t; cam.kx = clamp((cam.kx || 0) + dir * (H ? 6 : 2.2) * w, -9, 9); cam.kz = clamp((cam.kz || 0) + (o.launch ? 5 : o.spike || o.down ? -5 : H ? -2 : 0) * w, -8, 8); }
  const zm = ((o.launch ? 0.03 : 0) + (H ? 0.034 : 0) + (o.crit ? 0.016 : 0)) * w; if (zm > 0.008) feelZoom(1 + Math.min(0.06, zm), t, 0.03);
}
// 出刀：身体往前压（加在美术帧上的重心移动）
function feelSwing(e, heavy) { const B = bodyOf(e); B.lv += e.face * (heavy ? 2.8 : 1.9); B.sv += heavy ? 0.8 : 0.5; }
// 出手时一点声音都没有的招（多是抓取）：补一下挥空声，抓取再带一道探手的风
function feelWhiff(e, h) {
  sfx.swing(!!(h.heavy || h.grab)); if (!h.grab) return;
  fxStreak({ x: e.x + e.face * 18, y: e.y, z: e.z + 56, face: e.face, len: 74, w: 9, col: '#ffe8c8', dur: 0.14 }); fxDust(e.x, e.y, 3, 10);
}
// 落地：越快砸得越重
function feelLand(e, imp) {
  const k = clamp((imp - 200) / 500, 0, 1) * (e.h > 60 ? 1 : 0.5); if (k <= 0) return;
  const B = bodyOf(e); B.s = 0.05 + 0.12 * k; B.sv = 0; B.l *= 0.3;
  if (k > 0.25) feelRing(e.x, e.y, 1, 40 + 50 * k, '#d8c8a8', 0.2, true);
  cam.kz = clamp((cam.kz || 0) - 5 * k * feelMine(null, e), -8, 8);
}
function feelZoom(z, t, hold) { if (z < (cam.zoom || 1)) return; cam.zoom = z; cam.zx = clamp(sx(t.x), 0, WW); cam.zy = clamp(sy(t.y, t.z + (t.h || 90) * 0.5), 0, WH); cam.zoomT = hold; }
// 决斗分出胜负：定格 → 慢放推近
function feelKO(t, dir = 1) {
  if (!t) return; cam.flash = 0.07; cam.flashCol = '#fff'; feelZoom(1.2, t, 0.34); cam.kx = dir * 9;
  feelRing(t.x, t.y, t.z + 50, 200, '#fff2c0', 0.34); feelBlood(t.x, t.y + 1, t.z + 55, dir, 22, 1.6, 1); sfx.ko();
}
// 每个逻辑步：身体弹簧（顿帧里保持打歪的样子，停完才弹回）、镜头弹簧、重击滑行的脚底扬尘
function updateFeel(dt) {
  for (const e of ents) {
    const B = e._bd;
    if (B && !(e.hitstop > 0)) {
      B.lv += (-FEEL.k * B.l - FEEL.d * B.lv) * dt; B.l = clamp(B.l + B.lv * dt, -0.7, 0.7); B.sv += (-FEEL.k * B.s - FEEL.d * B.sv) * dt; B.s = clamp(B.s + B.sv * dt, -0.2, 0.2);
      if (Math.abs(B.l) + Math.abs(B.s) < 0.002 && Math.abs(B.lv) + Math.abs(B.sv) < 0.05) e._bd = null;
    }
    if (e.st === 'hit' && e.z <= 0 && !(e.hitstop > 0) && Math.abs(e.vx) > 85 && (e._skT = (e._skT || 0) - dt) <= 0) { e._skT = 0.05; fxDust(e.x - Math.sign(e.vx) * 8, e.y, 1, 5); }
  }
  feelCam(dt);
}
function feelCam(dt) {
  for (const [p, v] of [['kx', 'kvx'], ['kz', 'kvz']]) if (cam[p] || cam[v]) {
    cam[v] = (cam[v] || 0) + (-FEEL.camK * cam[p] - FEEL.camD * (cam[v] || 0)) * dt; cam[p] += cam[v] * dt; if (Math.abs(cam[p]) < 0.2 && Math.abs(cam[v]) < 8) cam[p] = cam[v] = 0;
  }
  if (cam.zoom > 1) { if (cam.zoomT > 0) cam.zoomT -= dt; else { cam.zoom = 1 + (cam.zoom - 1) * Math.exp(-FEEL.zoomOut * dt); if (cam.zoom < 1.001) cam.zoom = 1; } }
}

/* ---- 特效：一次命中的血 / 火星各算一个特效（里面一组点）；全部标 lite，单独限量（engine/fx.js FX_LITE_CAP） ---- */
let feelT = -1, feelN = 0;
const feelBudget = () => { if (game.t !== feelT) { feelT = game.t; feelN = 0; } return ++feelN <= 4; };
// up：1 往上喷（挑空）、-1 往下（砸地）
function feelBlood(x, y, z, dir, n, pow = 1, up = 0) {
  const P = [], N = n * 2; for (let i = 0; i < N; i++) { const an = frnd(-0.7, 0.7) + (up > 0 ? 0.8 : up < 0 ? -0.8 : 0.2), v = frnd(0.25, 1) ** 1.5 * 520 * pow + 40; P.push({ x: frnd(-3, 3), z: frnd(-6, 6), vx: Math.cos(an) * v * dir, vz: Math.sin(an) * v, r: i < N * 0.2 ? frnd(1.5, 2.4) : frnd(0.5, 1.2), g: 0 }); }
  const mist = []; for (let i = 0; i < 5; i++) mist.push([frnd(4, 30) * pow * dir, frnd(-9, 9) + (up * 12), frnd(5, 11) * pow]);
  return addFx({ lite: true, x, y, z, dur: 0.55, P, mist, dir,
    update(dt) { for (const p of this.P) { if (p.g) continue; p.vz -= 1250 * dt; p.vx *= 0.955; p.x += p.vx * dt; p.z += p.vz * dt; if (this.z + p.z <= 0) { p.z = -this.z; p.g = 1; } } },
    draw(c) {
      const X = sx(this.x), Y = sy(this.y, this.z), k = this.t / this.dur; c.save();
      if (k < 0.3) { const q = k / 0.3, r = 0.5 + 0.8 * easeOut(q); c.fillStyle = '#a3101c'; c.globalAlpha = (1 - q) * 0.38; for (const [mx, mz, mr] of this.mist) { c.beginPath(); c.ellipse(X + mx * (0.4 + easeOut(q)), Y - mz, mr * r * 1.3, mr * r, 0, 0, TAU); c.fill(); } }
      c.globalAlpha = k > 0.65 ? (1 - k) / 0.35 : 1;
      for (const p of this.P) {
        if (p.g) { if (p.r < 0.9) continue; c.fillStyle = '#6d0a12'; c.beginPath(); c.ellipse(X + p.x, Y - p.z, p.r * 2, p.r * 0.7, 0, 0, TAU); c.fill(); continue; }
        const v = Math.hypot(p.vx, p.vz) || 1, L = Math.min(22, 3 + v * 0.034), ux = p.vx / v, uz = p.vz / v, hx = X + p.x, hy = Y - p.z;   // 头圆尾尖
        c.fillStyle = p.r > 1.4 ? '#9d111d' : '#c81c28'; c.beginPath(); c.moveTo(hx - ux * L, hy + uz * L); c.lineTo(hx + uz * p.r, hy + ux * p.r); c.arc(hx, hy, p.r, 0, TAU); c.lineTo(hx - uz * p.r, hy - ux * p.r); c.fill();
      }
      c.restore();
    } });
}
function feelSparks(x, y, z, dir, n, col) {
  const P = []; for (let i = 0; i < n; i++) { const an = frnd(-1, 1), v = frnd(160, 460); P.push({ x: 0, z: frnd(-6, 6), vx: Math.cos(an) * v * dir, vz: Math.sin(an) * v + 40, r: frnd(0.8, 1.8) }); }
  return addFx({ lite: true, x, y, z, dur: 0.3, P, col,
    update(dt) { for (const p of this.P) { p.vz -= 800 * dt; p.x += p.vx * dt; p.z += p.vz * dt; } },
    draw(c) { const X = sx(this.x), Y = sy(this.y, this.z); c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = (1 - this.t / this.dur) * FX_DIM; c.strokeStyle = this.col; c.lineCap = 'round';
      for (const p of this.P) { c.lineWidth = p.r; c.beginPath(); c.moveTo(X + p.x - p.vx * 0.03, Y - p.z + p.vz * 0.03); c.lineTo(X + p.x, Y - p.z); c.stroke(); } c.restore(); } });
}
// 冲击环：flat = 贴地
function feelRing(x, y, z, r, col, dur = 0.2, flat = false) {
  return addFx({ lite: true, x, y: y + (flat ? -0.5 : 0.8), z, dur, r, col, flat,
    draw(c) { const k = this.t / this.dur, e = easeOut(k), R = this.r * (0.3 + 0.7 * e); c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = (1 - k) * 0.85 * FX_DIM; c.strokeStyle = this.col; c.lineWidth = Math.max(0.5, Math.min(8, this.r * 0.11) * (1 - k));
      c.beginPath(); c.ellipse(sx(this.x), sy(this.y, this.z), R, R * (this.flat ? 0.3 : 0.92), 0, 0, TAU); c.stroke(); c.restore(); } });
}
// 刀口：贯穿身体的一道细长亮痕，顿帧里停在最亮的样子。ang = 画面上的角度
function feelCut(x, y, z, ang, len, wid, col, hold) {
  return addFx({ lite: true, x, y: y + 1.2, z, dur: 0.17, ang, len, wid, col, hold, holdK: 0.3,
    draw(c) {
      const k = this.t / this.dur, g = easeOut(Math.min(1, k * 4)), th = this.wid * (k < 0.3 ? 1 : 1 - (k - 0.3) / 0.7), L = this.len * (0.45 + 0.55 * g); if (th <= 0.2) return;
      c.save(); c.translate(sx(this.x), sy(this.y, this.z)); c.rotate(this.ang); c.globalCompositeOperation = 'lighter';
      const lens = (l, w) => { c.beginPath(); c.moveTo(-l * 0.5, 0); c.quadraticCurveTo(0, -w, l * 0.5, 0); c.quadraticCurveTo(0, w, -l * 0.5, 0); c.fill(); };
      c.globalAlpha = 0.38 * FX_DIM; c.fillStyle = this.col; lens(L, th * 2.4); c.globalAlpha = 0.95; c.fillStyle = '#ffffff'; lens(L * 0.94, th); c.restore();
    } });
}
// 钝击 / 重击：向外炸开的尖刺
function feelSpikes(x, y, z, r, col, n, hold) {
  const A = []; for (let i = 0; i < n; i++) A.push([i / n * TAU + frnd(-0.25, 0.25), frnd(0.6, 1.1), frnd(0.07, 0.14)]);
  return addFx({ lite: true, x, y: y + 1.1, z, dur: 0.15, r, col, A, hold, holdK: 0.35,
    draw(c) { const k = this.t / this.dur, e = easeOut(Math.min(1, k * 3)); c.save(); c.translate(sx(this.x), sy(this.y, this.z)); c.globalCompositeOperation = 'lighter'; c.globalAlpha = (1 - easeIn(k)) * 0.95 * FX_DIM;
      for (const [a, l, w] of this.A) { const r0 = this.r * (0.12 + 0.5 * k), r1 = this.r * l * (0.5 + 0.5 * e), hw = w * (1 - k); c.fillStyle = this.col; c.beginPath(); c.moveTo(Math.cos(a - hw) * r0, Math.sin(a - hw) * r0); c.lineTo(Math.cos(a) * r1, Math.sin(a) * r1); c.lineTo(Math.cos(a + hw) * r0, Math.sin(a + hw) * r0); c.fill(); }
      c.restore(); } });
}
