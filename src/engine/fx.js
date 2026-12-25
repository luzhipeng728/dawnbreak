/* =====================================================================
   06. 特效：刀光弧、打击火花、伤害数字、文字弹出（COUNTER / BACK ATTACK）、尘土、残影
   每个特效：{ y: 深度排序用, t, dur, draw(c) }；add 模式的光效用 'lighter' 混合
   ===================================================================== */
const fxList = [];
const numList = [];
let evoCur;   // 现在跑的回调属于哪一次"进化过的施放"（game/skill_evo.js）：它放出的特效 / 投射物 / 定时器 / 召唤物都记上
function addFx(f) { f.t = 0; if (evoCur) evoStamp(f, f.lite || f.over); fxList.push(f); return f; }
// 同屏特效预算：冷却很短时两三个人一起放大范围技能，特效会堆到几百个——超出上限先去掉最早的；发光特效多了整体调暗，免得叠加成一片白、也免得卡
// lite = 一闪而过的打击特效（火花 / 刀口 / 血 / 尘土）：单独有上限，超了先丢它们。dur >= 100 的是挂在场景里的东西（房间机制脚本、道具），里面带逻辑，从不丢——以前从最老的开始删，正好先删掉它们
const FX_CAP = 240, FX_LITE_CAP = 90, NUM_CAP = 110;
function fxDrop(n, ok) { for (let i = 0; i < fxList.length && n > 0;) if (ok(fxList[i])) { fxList.splice(i, 1); n--; } else i++; return n; }
let FX_DIM = 1;
function updateFx(dt) {
  for (let i = fxList.length - 1; i >= 0; i--) { const f = fxList[i]; if (f.hold && f.hold.hitstop > 0 && f.t >= f.dur * f.holdK && (f.held = (f.held || 0) + dt) < 0.2) continue; f.t += dt; if (f.update) { evoCur = f._evo || null; f.update(dt); evoCur = undefined; } if (f.t >= f.dur) fxList.splice(i, 1); }
  for (let i = numList.length - 1; i >= 0; i--) { const n = numList[i]; n.t += dt; if (n.t >= n.dur) numList.splice(i, 1); }
  let lite = 0; for (const f of fxList) if (f.lite) lite++;
  if (lite > FX_LITE_CAP) fxDrop(lite - FX_LITE_CAP, f => f.lite);
  let over = fxList.length - FX_CAP; if (over > 0 && (over = fxDrop(over, f => f.lite)) > 0 && (over = fxDrop(over, f => !f.update && !(f.dur >= 100))) > 0) fxDrop(over, f => !(f.dur >= 100));   // 先丢纯画面的，带 update（可能管着伤害）的最后才丢
  if (numList.length > NUM_CAP) numList.splice(0, numList.length - NUM_CAP);
  const heavyN = fxList.length - lite * 0.7; FX_DIM = heavyN > 70 ? Math.max(0.4, 70 / heavyN) : 1;
}

/* ---- 手绘特效素材：fx/<名字>；发光类用“叠加”混合绘制，可按颜色换色 ---- */
const FX_BASE_HUE = { orb: 300, slash: 195, thrust: 195, slashx: 200, rune: 220, hexagram: 220, aura: 48, burst: 48, spark: 50, wave: 205, shock: 30,
  ghost: 275, crossx: 355, swordrain: 190, bloodwave: 355, bloodhand: 355, bloodpillar: 355, lava: 25, dragonfang: 45, chaser: 50, laser: 190, flame: 25, quantum: 205, darkorb: 285, eel: 55, petal: 330, thunderbolt: 240,
  bolt1: 32, bolt2: 32, bolt3: 32, hitring: 33, groundring: 33, reticle: 200, dome: 205, orbit: 222, eclipse: 268, cutline: 208, arc: 203, slashband: 203, beam: 203, roar: 30, spikesburst: 33, embers: 20, soulfire: 275, portalring: 268, scythelight: 283, telering: 3, telearrow: 6, barrier: 205, starring: 40 };
function hueOf(hex) { const [r, g, b] = hexRgb(hex), mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; if (!d) return { h: 0, s: 0 }; let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; if (h < 0) h += 360; return { h, s: d / mx }; }
const FX_WHITE = new Set(['softglow', 'speedlines', 'windswirl']);   // 白色素材：转色相没有用，直接乘上颜色
function tintWhite(key, col) {
  const im = IMG[key]; if (im !== artOk(key)) return im;   // 还没下完：先原样给回去，别存
  const ck = key + '|x' + col, had = tintCache.get(ck); if (had) { tintCache.delete(ck); tintCache.set(ck, had); return had; }
  const [cv, x] = offCanvas(im.width, im.height); x.drawImage(im, 0, 0);
  x.globalCompositeOperation = 'multiply'; x.fillStyle = col; x.fillRect(0, 0, cv.width, cv.height);
  x.globalCompositeOperation = 'destination-in'; x.drawImage(im, 0, 0);
  return tintKeep(ck, cv);
}
// 按目标颜色给发光素材换色（近白色 → 去饱和）
function fxTint(name, col) {
  if (!col || !IMG['fx/' + name]) return IMG['fx/' + name];
  if (FX_WHITE.has(name)) return tintWhite('fx/' + name, col);
  const { h, s } = hueOf(col), base = FX_BASE_HUE[name] ?? h;
  return s < 0.22 ? tintImg('fx/' + name, 0, 1.1, 0.25) : tintImg('fx/' + name, Math.round(h - base), 1, 1);
}
// 以 (x,y) 为锚点画一张素材；w/h 省略一个时按原比例；o: { rot, alpha, add(默认 true), flip, ax, ay }
function drawSpr(c, img, x, y, w, h, o = {}) {
  img = fxImg(img, o.col); if (!img) return;
  if (!h) h = w * img.height / img.width; if (!w) w = h * img.width / img.height;
  c.save(); if (o.add !== false) { c.globalCompositeOperation = 'lighter'; c.globalAlpha *= FX_DIM; } if (o.alpha !== undefined) c.globalAlpha *= clamp(o.alpha, 0, 1);
  c.translate(x, y);
  if (o.ground) { c.scale(1, h / w); if (o.rot) c.rotate(o.rot); c.drawImage(img, -w / 2, -w / 2, w, w); c.restore(); return; }   // 平躺在地面的法阵：在地面平面里转，再按透视压扁（不会像立着的圆盘那样原地转）
  if (o.rot) c.rotate(o.rot); if (o.flip) c.scale(-1, 1);
  c.drawImage(img, -w * (o.ax ?? 0.5), -h * (o.ay ?? 0.5), w, h); c.restore();
}
/* ---- 贴图画法：特效、物件一律用画好的素材，不用几何图形拼（test/no_vector.mjs 会查） ---- */
const fxImg = (img, col) => typeof img !== 'string' ? img : col ? fxTint(img, col) : IMG['fx/' + img];
// 沿 (x0,y0)→(x1,y1) 铺一张横图，w = 整张图画出来多粗；tile：按图自己的比例一段段接（锁链、绳子），不拉伸
function drawAlong(c, img, x0, y0, x1, y1, w, o = {}) {
  img = fxImg(img, o.col); const L = Math.hypot(x1 - x0, y1 - y0); if (!img || L < 1) return;
  c.save(); if (o.add !== false) { c.globalCompositeOperation = 'lighter'; c.globalAlpha *= FX_DIM; } if (o.alpha !== undefined) c.globalAlpha *= clamp(o.alpha, 0, 1);
  c.translate(x0, y0); c.rotate(Math.atan2(y1 - y0, x1 - x0)); if (o.flipY) c.scale(1, -1);
  if (o.tile) { const st = w * img.width / img.height; for (let x = 0; x < L; x += st) { const s = Math.min(st, L - x); c.drawImage(img, 0, 0, img.width * s / st, img.height, x, -w / 2, s + 0.5, w); } }
  else c.drawImage(img, 0, -w / 2, L, w);
  c.restore();
}
// 沿一串点铺（下垂的锁链、甩出去的绳子）：pts = [[x, y], …]，图按长度连续接下去，不在折点重新开头
function drawChain(c, img, pts, w, o = {}) {
  img = fxImg(img, o.col); if (!img) return; const st = w * img.width / img.height; let u = 0;
  c.save(); if (o.add) { c.globalCompositeOperation = 'lighter'; c.globalAlpha *= FX_DIM; } if (o.alpha !== undefined) c.globalAlpha *= clamp(o.alpha, 0, 1);
  for (let i = 1; i < pts.length; i++) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], L = Math.hypot(x1 - x0, y1 - y0); if (L < 0.5) continue; c.save(); c.translate(x0, y0); c.rotate(Math.atan2(y1 - y0, x1 - x0));
    for (let x = 0; x < L;) { const s = Math.min(st - u, L - x); c.drawImage(img, u / st * img.width, 0, s / st * img.width, img.height, x, -w / 2, s + 0.5, w); x += s; u = (u + s) % st; if (st - u < 0.01) u = 0; } c.restore(); }
  c.restore();
}
// 闪电：三张素材轮着闪；seed 让同时几道不一样
function drawBolt(c, x0, y0, x1, y1, w = 40, col = '#ffd84a', seed = 0, alpha = 1) {
  const f = Math.floor(game.t * 22) + seed * 7; drawAlong(c, 'bolt' + (f % 3 + 1), x0, y0, x1, y1, w, { col, alpha, flipY: (f >> 1) % 2 === 1 });
}
// 平铺在地上的圆形素材（地裂、液滩、法阵、光圈），r = 图的半径（世界像素），按 GR 压扁
function drawFlat(c, name, X, Y, r, o = {}) { const img = fxImg(name, o.col); if (img && r > 0.5) drawSpr(c, img, X, Y, r * 2, r * 2 * GR, { ...o, ground: true }); }
// 刀光带：把展开成横条的刀光（左 = 刀尾，右 = 刀头，上 = 刀口）沿圆弧弯过去。在当前坐标原点画，R 外缘半径、w 往里多宽
function drawArcBand(c, img, R, w, a0, a1, o = {}) {
  img = fxImg(img, o.col); const span = a1 - a0; if (!img || Math.abs(span) < 0.04) return;
  const N = Math.max(4, Math.ceil(Math.abs(span) / clamp(2 * Math.acos(1 - Math.min(1, 0.5 / R)), 0.075, 0.45))), d = Math.abs(span) / N, seg = 2 * R * Math.tan(d / 2), sw = img.width / N;
  c.save(); c.globalCompositeOperation = o.add === false ? 'source-over' : 'lighter'; c.globalAlpha *= FX_DIM * clamp(o.alpha ?? 1, 0, 1);
  for (let i = 0; i < N; i++) { c.save(); c.rotate(a0 + span * (i + 0.5) / N + Math.PI / 2); if (span < 0) c.scale(-1, 1); c.beginPath(); c.moveTo(0, 0); c.lineTo(-seg * 0.505, -R * 1.01); c.lineTo(seg * 0.505, -R * 1.01); c.clip(); c.drawImage(img, i * sw, 0, sw, img.height, -seg * 0.52, -R, seg * 1.04, w); c.restore(); }   // 每段裁成扇形：不裁的话内圈相邻两段重叠发亮，像一排鱼骨
  c.restore();
}
// 普攻的刀光（thin）：外缘白刃、往里带笔触渐隐，两头收成尖；盖不住打中的人
function drawTrail(c, f, k) {
  const g = easeOut(Math.min(1, k * 3.2)), a1 = f.a0 + (f.a1 - f.a0) * g, tail = f.a0 + (f.a1 - f.a0) * clamp((k - 0.18) / 0.82, 0, 1) * 0.9, R = f.r * (1.08 + k * 0.08), W = f.r * (f.heavy ? 0.95 : 0.72) * (1 - easeIn(k) * 0.45);
  c.save(); c.translate(sx(f.x + (f.off ? f.off[0] * f.face : 0)), sy(f.y, f.z + (f.off ? f.off[1] : 0))); c.scale(f.face, f.squash || 1);
  const al = 1 - easeIn(k); drawArcBand(c, 'slashband', R, W, tail, a1, { col: f.col || '#8fd8ff', alpha: al }); if (f.heavy || k < 0.3) drawArcBand(c, 'slashband', R * 0.985, W * 0.4, tail, a1, { col: '#ffffff', alpha: al * 0.45 });
  c.restore();
}
/* ---- 刀光：沿 a0→a1（弧度，0 = 朝右）扫出来，刀头先到、刀尾慢慢跟上 ---- */
function fxSlash(o) {
  const img = fxTint('slashband', o.col || '#8fd8ff');
  return addFx({ ...o, thin: o.thin ?? o.r <= 90, y: o.y + 0.5, dur: (o.dur || 0.16) * 1.4, add: true, img,
    draw(c) {
      const k = this.t / this.dur, img = this.img; if (this.thin) return drawTrail(c, this, k);
      const cx = sx(this.x + (this.off ? this.off[0] * this.face : 0)), cy = sy(this.y, this.z + (this.off ? this.off[1] : 0)), sw = this.a1 - this.a0;
      const head = this.a0 + sw * easeOut(Math.min(1, k * 3.2)), tail = this.a0 + sw * clamp((k - 0.3) / 0.7, 0, 1) * 0.8, R = this.r * (1.06 + k * 0.12), W = Math.min(R * 0.7, this.r * 0.42 + this.w * 1.1), al = 1 - easeIn(k);
      c.save(); c.translate(cx, cy); c.scale(this.face, this.squash || 1);
      drawArcBand(c, img, R, W, tail, head, { alpha: al, add: false }); drawArcBand(c, img, R, W, tail, head, { alpha: al * 0.3 });   // 主体盖上去保住颜色，再薄薄加一层光；全用叠加的话几层一重就糊成一片白
      c.restore();
    } });
}
/* ---- 直线刀光（突刺 / 拔刀）：光枪素材，尖端在前 ---- */
function fxStreak(o) {
  const img = fxTint('thrust', o.col || '#8fd8ff');
  return addFx({ ...o, y: o.y + 0.5, dur: o.dur || 0.18, add: true, img,
    draw(c) {
      const k = this.t / this.dur, len = this.len * (0.6 + 0.4 * easeOut(Math.min(1, k * 3))), h = Math.max(8, this.w * 2.2) * (1 - k * 0.5);
      drawSpr(c, this.img, sx(this.x) + (this.face > 0 ? 0 : 0), sy(this.y, this.z), len, h, { ax: 0, ay: 0.5, flip: this.face < 0, alpha: 1 - easeIn(k) });
    } });
}
/* ---- 打击火花：星形爆闪 + 染色外焰 + 斩击刀痕 / 钝击冲击环（暴击用更大的橙红十字爆闪） ---- */
// hold：被打的人——刀口 / 尖刺在顿帧里停在最亮的一刻；ang：刀口在画面上的角度（没给就按朝向斜着砍）
function fxHit(x, y, z, face = 1, { col = '#ffe7a0', big = 1, crit = false, kind = 'slash', heavy = false, counter = false, hold = null, ang } = {}) {
  const S = (crit ? 60 : heavy ? 50 : 38) * big, cut = kind === 'slash' || kind === 'stab', jx = x + frnd(-4, 4), jz = z + frnd(-5, 5);
  const c1 = counter ? '#ff7a3a' : crit ? '#ffd070' : col;
  const full = feelBudget();   // 同一帧打中一大片：前几个给全套，后面的只留火花和一道刀口
  addFx({ lite: true, x: jx, y: y + 1, z: jz, dur: cut ? 0.12 : 0.17, add: true, rot: frnd(0, TAU), S: S * (cut ? 0.85 : 1.1), crit, tint: fxTint('spark', col),
    draw(c) {
      const k = this.t / this.dur, e = easeOut(Math.min(1, k * 3.5)), s = this.S * (0.6 + e * 0.6), X = sx(this.x), Y = sy(this.y, this.z);
      drawSpr(c, this.tint, X, Y, s * 1.15, s * 1.15, { rot: this.rot + k * 0.5, alpha: (1 - k) * 0.8 });
      drawSpr(c, this.crit ? 'crit' : 'spark', X, Y, s * 0.8, s * 0.8, { rot: -this.rot + k * 0.4, alpha: 1 - k * k });
    } });
  if (cut) {
    const A = ang ?? (face < 0 ? Math.PI : 0) + frnd(-0.5, 0.5), st = kind === 'stab';
    feelCut(jx, y, jz, A, S * (st ? 2.1 : heavy ? 3.3 : 2.9), S * 0.085, c1, hold);
    if (full && (crit || counter)) feelCut(jx, y, jz, A + 1.2, S * 2.2, S * 0.07, c1, hold);
  }
  if (full && (!cut || heavy || counter)) { feelSpikes(jx, y, jz, S * (cut ? 1.2 : 1.35), c1, cut ? 7 : 9, hold); feelRing(jx, y, jz, S * (cut ? 0.95 : 1.05), c1, 0.16); }
}
/* ---- 迸射的小火星：n 颗从 (x,y,z) 向四周飞散（炫纹、元素突刺、扫把这类法术的余光） ---- */
function spark(x, y, z, col, n = 5, speed = 120, dur = 0.25) {
  const img = fxTint('spark', col);
  for (let i = 0; i < n; i++) {
    const a = rnd(0, TAU), v = speed * rnd(0.5, 1);
    addFx({ x, y: y + 0.4, z, vx: Math.cos(a) * v, vz: Math.sin(a) * v, r: rnd(9, 15), dur: dur * rnd(0.7, 1.1), rot: a, img,
      update(dt) { this.x += this.vx * dt; this.z = Math.max(1, this.z + this.vz * dt); this.vz -= 300 * dt; },
      draw(c) { const k = this.t / this.dur, s = this.r * (1 - k * 0.7); drawSpr(c, this.img, sx(this.x), sy(this.y, this.z), s, s, { rot: this.rot, alpha: 1 - k }); } });
  }
}
/* ---- 尘土：卡通烟团素材，向上飘散 ---- */
function fxDust(x, y, n = 4, spread = 10, col = '#b8a48a') {
  for (let i = 0; i < n; i++) {
    const vx = rnd(-30, 30), vz = rnd(8, 30), r = rnd(3, 6);
    addFx({ lite: true, x: x + rnd(-spread, spread), y: y + rnd(-3, 3), z: 1, vx, vz, r, dur: rnd(0.35, 0.6), rot: rnd(-0.4, 0.4),
      update(dt) { this.x += this.vx * dt; this.z += this.vz * dt; this.vx *= 0.92; this.vz *= 0.9; },
      draw(c) { const k = this.t / this.dur, s = this.r * 3.6 * (0.7 + k * 0.8); drawSpr(c, 'dust', sx(this.x), sy(this.y, this.z), s, 0, { add: false, rot: this.rot, alpha: 0.85 * (1 - k) }); } });
  }
}
/* ---- 伤害数字（原作风格：黄橙渐变 + 深色描边，暴击更大更红；连续命中向上叠） ---- */
const numRise = t => easeOut(Math.min(1, t / 0.2)) * 4;   // 官方：数字弹出来以后几乎不动；先白 12 帧，再黄 37 帧，最后 4 帧淡出
const numTop = t => clamp(t.hurtH() + 4, 46, 130);
function addNumber(n, x, y, z, { crit = false, player = false, heal = false, col, top = 70 } = {}) {
  let lv = z + top + 15, k = 0;   // 新数字出来，同一个目标头上的旧数字往上让，不叠在一起
  for (let i = numList.length - 1; i >= 0 && k < 6; i--) { const m = numList[i]; if (Math.abs(m.x - x) > 40 || Math.abs(m.y - y) > 14) continue; const now = m.z + m.top + numRise(m.t); if (now < lv) m.z += lv - now; else lv = now; lv += 15; k++; }
  numList.push({ n: Math.round(n), x: x + rnd(-6, 6), y, z, t: 0, dur: 0.88, crit, player, heal, col, top });
}
// 伤害数字的字形图集：每种（字号 × 描边色 × 填充）一张，0-9、逗号、负号；上一行是描边层、下一行是填充层（渐变按字高，和整串画时一样）。
// 画一串数字 = 先把每个字的描边层贴上去，再贴填充层，效果同 strokeText + fillText；大范围技能一次几十上百个数字时不用每帧重新排版、描边、建渐变（docs/PERF.md）
const NUM_GLYPHS = '0123456789,-', NUM_ATLAS = new Map(), NUM_GRAD = {
  heal: [[0, '#d6ffd0'], [1, '#3ad060']], player: [[0, '#ffd0d0'], [1, '#ff3040']], crit: [[0, '#ffe0d0'], [0.45, '#ff5a3a'], [1, '#c80a0a']], norm: [[0, '#fffbe8'], [1, '#ffd24a']] };
let numMeasure = null;
function numAtlas(size, stroke, fill) {
  const key = size + stroke + fill; let A = NUM_ATLAS.get(key); if (A) return A;
  const font = `900 ${size}px "Arial Black","Impact",sans-serif`, pad = 4, ch = Math.ceil(size * 0.8) * 2, G = {};
  if (!numMeasure) numMeasure = offCanvas(1, 1)[1];
  numMeasure.font = font; let W = 0;
  for (const g of NUM_GLYPHS) { const adv = numMeasure.measureText(g).width; G[g] = { x: W, w: Math.ceil(adv) + pad * 2, adv }; W += G[g].w + 2; }
  const [cv, x] = offCanvas(W * RS, ch * 2 * RS);
  x.setTransform(RS, 0, 0, RS, 0, 0); x.font = font; x.textAlign = 'left'; x.textBaseline = 'middle';
  x.lineWidth = 4; x.strokeStyle = stroke; x.lineJoin = 'round';
  for (const g of NUM_GLYPHS) x.strokeText(g, G[g].x + pad, ch / 2);
  let fs = fill; if (NUM_GRAD[fill]) { fs = x.createLinearGradient(0, ch * 1.5 - size * 0.5, 0, ch * 1.5 + size * 0.5); for (const [o, col] of NUM_GRAD[fill]) fs.addColorStop(o, col); }
  x.fillStyle = fs; for (const g of NUM_GLYPHS) x.fillText(g, G[g].x + pad, ch * 1.5);
  A = { cv, G, pad, ch }; NUM_ATLAS.set(key, A); return A;
}
function drawNumbers(c) {
  if (typeof uiPref === 'function' && !uiPref('dmgNum')) return;   // 设置里关闭了伤害数字
  for (const d of numList) {
    const pop = d.t < 0.08 ? 1.7 - d.t / 0.08 * 0.7 : 1, rise = numRise(d.t);
    const X = sx(d.x), Y = sy(d.y, d.z + rise + d.top);
    const txt = d.txt || (d.txt = fmtNum(d.n)), A = numAtlas(d.crit ? 21 : 15, d.player ? '#3a0008' : '#2a1400', d.col || (d.heal ? 'heal' : d.player ? 'player' : d.t < 0.2 ? '#ffffff' : d.crit ? 'crit' : 'norm'));
    let w = 0; for (const g of txt) { const G = A.G[g]; if (!G) { w = -1; break; } w += G.adv; }
    if (w < 0) continue;
    c.globalAlpha = Math.min(1, (d.dur - d.t) / 0.067);
    const y = Y - A.ch / 2 * pop, h = A.ch * pop, x0 = X - w * pop / 2;
    for (let row = 0; row < 2; row++) {
      let x = x0;
      for (const g of txt) { const G = A.G[g]; c.drawImage(A.cv, G.x * RS, row * A.ch * RS, G.w * RS, A.ch * RS, Math.round((x - A.pad * pop) * RS) / RS, y, G.w * pop, h); x += G.adv * pop; }
    }
    if (d.crit) { c.fillStyle = '#fff'; c.font = '900 9px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillText('★', X - w * pop / 2 - 7, Y - 3); }   // 星星贴在数字左边；基线要还原成 alphabetic，不然后面画的计时、名字都往下掉
  }
  c.globalAlpha = 1;
}
/* ---- 文字弹出：COUNTER / BACK ATTACK / 连击评价等 ---- */
function fxText(txt, x, y, z, { col = '#ff5a3a', size = 13, dur = 0.7 } = {}) {
  addFx({ x, y: y + 2, z, dur, txt, col, size,
    draw(c) {
      const k = this.t / this.dur, pop = this.t < 0.06 ? 1.6 - this.t / 0.06 * 0.6 : 1;
      c.save(); c.globalAlpha = k > 0.6 ? 1 - (k - 0.6) / 0.4 : 1;
      c.font = `italic 900 ${(this.size * pop).toFixed(1)}px "Arial Black",sans-serif`; c.textAlign = 'center';
      const X = sx(this.x), Y = sy(this.y, this.z + 92 + k * 8);
      c.lineWidth = 4; c.strokeStyle = '#1a0806'; c.strokeText(this.txt, X, Y); c.fillStyle = this.col; c.fillText(this.txt, X, Y);
      c.restore();
    } });
}
/* ---- 破招 / 背击提示：COUNTER、BACK ATTACK 写在头顶正上方、画在伤害数字上面（game.js renderWorld 的 over 层），数字从它上面开始叠；
   同一个人身上只留一条：连着背击不重复弹，破招顶掉背击 ---- */
const HIT_LAB = { h: 15 };
function fxHitLabel(t, counter) {
  const L = t._hitLab, live = L && L.t < L.dur && fxList.includes(L);
  if (live && (L.counter || !counter)) { if (game.t - L.t0 < 0.8) L.t = Math.min(L.t, 0.12); return; }
  if (!counter && L && game.t - L.t0 < 2) return;   // 一套连段全在背后打：提示一次就够，不一直挂着
  if (live) L.dur = 0;
  t._hitLab = addFx({ over: true, t0: game.t, x: t.x, y: t.y, z: t.z, dur: counter ? 0.85 : 0.6, counter, who: t, txt: counter ? 'COUNTER' : 'BACK ATTACK',
    draw(c) {
      if (this.t >= this.dur) return; const k = this.t / this.dur, e = this.who, pop = this.t < 0.08 ? 1.9 - this.t / 0.08 * 0.9 : 1, sz = (counter ? 21 : 11) * pop;
      c.save(); c.globalAlpha = k > 0.65 ? 1 - (k - 0.65) / 0.35 : 1; c.font = `italic 900 ${sz.toFixed(1)}px "Arial Black",sans-serif`; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.lineJoin = 'round';
      const X = sx(e.x), Y = sy(e.y, e.z + numTop(e) + 7);
      c.lineWidth = counter ? 6 : 4; c.strokeStyle = counter ? '#2a0004' : '#1a0806'; c.strokeText(this.txt, X, Y); c.fillStyle = counter ? '#ff3a24' : '#ffb030'; c.fillText(this.txt, X, Y);
      if (counter) { c.lineWidth = 1; c.strokeStyle = '#ffd9a0'; c.strokeText(this.txt, X, Y); }
      c.restore();
    } });
}
const hitLabTop = t => (t._hitLab && t._hitLab.t < t._hitLab.dur ? HIT_LAB.h + (t._hitLab.counter ? 18 : 3) : 0);   // 有提示时数字往上让
/* ---- 残影（技能突进 / 闪避时）：生成时把当前姿势画到离屏画布上，并蒙一层白色提亮成浅色剪影（只做一次）；
   逐帧只是 lighter 贴图——不用 c.filter（每帧滤镜会让 GPU 满载） ---- */
const GHOST = { list: [], i: 0, W: 280, H: 300, FY: 280 };
function ghostSnap(ent) {
  const G = GHOST; let cv = G.list[G.i % 8]; G.i++;
  if (!cv) { cv = document.createElement('canvas'); cv.width = G.W; cv.height = G.H; G.list.push(cv); }
  const g = cv.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.clearRect(0, 0, G.W, G.H);
  g.translate(G.W / 2, G.FY); g.scale(ent.face, 1);
  ent.model.draw(g, { ...ent.pose, r: ent.pose.r ? ent.pose.r.slice() : undefined }, 0, {});
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(235,245,255,.55)'; g.fillRect(0, 0, G.W, G.H);
  g.globalCompositeOperation = 'source-over';
  return cv;
}
function fxAfterimage(ent, col = '#6ad0ff') {
  const img = ghostSnap(ent), x = ent.x, y = ent.y, z = ent.z;
  addFx({ y: ent.y - 0.2, dur: 0.22, col, img,
    draw(c) {
      const k = this.t / this.dur;
      c.save(); c.globalAlpha = 0.45 * (1 - k); c.globalCompositeOperation = 'lighter';
      c.drawImage(this.img, sx(x) - GHOST.W / 2, sy(y, z) - GHOST.FY);
      c.restore();
    } });
}
/* ---- 强制取消的白色残影（DNF：普攻 / 技能被别的技能或强制后跳打断时，上一个动作的身体留在原地变成白色剪影，很快淡出；新动作画在它前面）。
   只画身体、不带武器（官方截图就是这样）；拳上武器那套帧图里拳头是抹掉的，改用完整绘制再涂白。触发在 engine/entity.js doAct → cancelGhostOk ---- */
const CGHOST = { list: [], n: 0, W: 340, H: 340, FY: 300, dur: 0.36, hold: 0.06, alpha: 0.82, sil: { sil: '#ffffff' } };
function fxCancelGhost(ent) {
  const G = CGHOST; if (ent.hidden || !ent.model || game.t - (ent._cgT ?? -9) < 0.05) return; ent._cgT = game.t; G.n++;
  const busy = new Set(fxList.filter(f => f.cg).map(f => f.img)); let cv = G.list.find(c => !busy.has(c));   // 挑一张没在用的画布（四人组队同时取消也不会抢到还没淡完的那张）
  if (!cv) { if (G.list.length >= 32) return; [cv] = offCanvas(G.W * RS, G.H * RS); G.list.push(cv); }
  const g = cv.getContext('2d'), k = ent.scale || 1, cy = -ent.h * 0.42, av = ent.model.av, fist = av && av.A && av.A.cover;
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.clearRect(0, 0, cv.width, cv.height);
  g.setTransform(RS, 0, 0, RS, G.W / 2 * RS, G.FY * RS); g.scale((ent.pose.__f || ent.face) * k, k);   // __f = 上一次画出来的朝向（放技能前 face 可能已经先转过去了）
  if (ent.rot) { g.translate(0, cy); g.rotate(ent.rot); g.translate(0, -cy); }
  ent.model.draw(g, ent.pose, game.t + ent.id, fist || !(ent.model instanceof SpriteModel) ? NO_OPTS : G.sil);
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-atop'; g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.globalCompositeOperation = 'source-over';
  const x = ent.x, y = ent.y, z = ent.z;
  addFx({ y: y - 0.3, dur: G.dur, img: cv, ghost: true, cg: true,
    draw(c) {
      c.globalAlpha = G.alpha * clamp(1 - (this.t - G.hold) / (this.dur - G.hold), 0, 1);
      c.drawImage(this.img, sx(x) - G.W / 2, sy(y, z) - G.FY, G.W, G.H); c.globalAlpha = 1;
    } });
}
/* ---- 地面冲击波：冲击环素材向外扩散 ---- */
function fxShock(x, y, r = 100, col) {
  addFx({ x, y: y + 1, z: 0, dur: 0.5, add: true, r, img: col ? fxTint('shock', col) : IMG['fx/shock'], draw(c) {
    const k = this.t / this.dur, w = this.r * 2 * (0.35 + easeOut(k) * 0.9);
    drawSpr(c, this.img, sx(this.x), sy(this.y, 0), w, 0, { alpha: 1 - k });
  } });
}
/* ---- 光柱（增益 / 升级）与爆闪 ---- */
function fxAura(e, col, dur = 0.8) {
  const img = col ? fxTint('aura', col) : IMG['fx/aura'];
  addFx({ x: e.x, y: e.y + 1, z: 0, dur, add: true, ent: e, img, draw(c) {
    const k = this.t / this.dur, h = 150 * (0.6 + easeOut(Math.min(1, k * 2)) * 0.5);
    drawSpr(c, this.img, sx(this.ent.x), sy(this.ent.y, this.ent.z) + 4, 0, h, { ay: 1, alpha: k < 0.2 ? k * 5 : 1 - (k - 0.2) / 0.8 });
  } });
}
function fxBurst(x, y, z, size = 160, col) {
  const img = col ? fxTint('burst', col) : IMG['fx/burst'];
  addFx({ x, y: y + 2, z, dur: 0.4, add: true, img, rot: rnd(0, TAU), draw(c) {
    const k = this.t / this.dur; drawSpr(c, this.img, sx(this.x), sy(this.y, this.z), size * (0.5 + easeOut(k) * 0.7), 0, { rot: this.rot + k * 0.3, alpha: Math.pow(1 - k, 1.4) });
  } });
}
function fxSlashX(x, y, z, size = 150, col) {
  const img = col ? fxTint('slashx', col) : IMG['fx/slashx'];
  addFx({ x, y: y + 2, z, dur: 0.35, add: true, img, rot: rnd(-0.4, 0.4), draw(c) {
    const k = this.t / this.dur; drawSpr(c, this.img, sx(this.x), sy(this.y, this.z), size * (0.6 + easeOut(Math.min(1, k * 3)) * 0.5), 0, { rot: this.rot, alpha: 1 - k * k });
  } });
}
/* ---- 通用手绘特效：一张素材做出现 / 缩放 / 旋转 / 淡出（技能特效大多用它） ----
   o：{ w, h, dur, rot, spin, flip, col（换色）, grow:[起始比例, 结束比例], ax, ay, add, follow（跟随实体）, fadeIn, alpha } */
function fxSpr(name, x, y, z, o = {}) {
  const img = fxImg(name, o.col);
  const g = o.grow || [1, 1];
  return addFx({ x, y: y + 1, yy: y, z, dur: o.dur || 0.4, add: o.add !== false, img, o, draw(c) {
    const k = this.t / this.dur, O = this.o, s = lerp(g[0], g[1], easeOut(k)), fi = O.fadeIn || 0.08;
    const a = (O.alpha ?? 1) * (k < fi ? k / fi : k > 0.6 ? 1 - (k - 0.6) / 0.4 : 1);
    const e = O.follow, X = sx(e ? e.x + (O.ox || 0) * e.face : this.x), Y = sy(e ? e.y : this.yy, e ? e.z + (O.oz || 0) : this.z);
    drawSpr(c, this.img, X, Y, O.w ? O.w * s : 0, O.h ? O.h * s : 0, { rot: (O.rot || 0) + (O.spin || 0) * this.t, flip: O.flip, alpha: a, ax: O.ax, ay: O.ay, add: O.add });
  } });
}
/* ---- 横向光束（激光炮等）：一段光束素材横向拉伸，宽度随时间收缩 ---- */
function fxBeam(x, y, z, len, face, o = {}) {
  const img = o.col ? fxTint(o.img || 'laser', o.col) : IMG['fx/' + (o.img || 'laser')];
  return addFx({ x, y: y + 1, z, dur: o.dur || 0.5, add: true, img, len, face, w: o.w || 40, ent: o.ent, dx: o.ent ? x - o.ent.x : 0, col: o.col || '#bfe8ff', hold: o.hold, held: 0, update(dt) { if (this.hold) { if ((this.held += dt) < 8 && this.hold()) this.t = Math.min(this.t, this.dur * 0.5); else { this.t = Math.max(this.t, this.dur * 0.5); this.hold = null; } } },   // hold() 为真时一直亮着，变假就收细消失
    draw(c) {
    const k = this.t / this.dur, h = this.w * (k < 0.1 ? k / 0.1 : 1 - easeIn(Math.max(0, (k - 0.5) / 0.5)) * 0.9); if (this.ent) this.x = this.ent.x + this.dx;   // ent：粗光束跟着炮口走（后坐力把人推开时不脱节）
    drawSpr(c, this.img, sx(this.x), sy(this.y, this.z), this.len, h, { ax: 0, ay: 0.5, flip: this.face < 0, alpha: k > 0.8 ? (1 - k) / 0.2 : 1 });
    if (this.w >= 90) { const X = sx(this.x), Y = sy(this.y, this.z), r = h * 0.72 * (1 + 0.06 * Math.sin(game.t * 60)), G = c.createRadialGradient(X, Y, 0, X, Y, r); G.addColorStop(0, '#ffffff'); G.addColorStop(0.45, shade(this.col, 0.3, 0.9)); G.addColorStop(1, shade(this.col, 0, 0)); c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = k > 0.8 ? (1 - k) / 0.2 : 1; c.fillStyle = G; c.beginPath(); c.arc(X, Y, r, 0, TAU); c.fill(); c.restore(); }   // 粗光束的起点是一团光，不是一刀切的直边
  } });
}
/* ---- 蓄力：光点向角色汇聚 ---- */
function fxCharge(e, col = '#ffe07a', n = 1) {
  for (let i = 0; i < n; i++) {
    const a = rnd(0, TAU), r = rnd(40, 70);
    addFx({ x: e.x, y: e.y + 1, z: e.z + 50, ax: Math.cos(a) * r, az: Math.sin(a) * r * 0.8, dur: 0.3, col, ent: e, draw(c) {
      const k = easeIn(this.t / this.dur), X = sx(this.ent.x + this.ax * (1 - k)), Y = sy(this.ent.y, this.ent.z + 50 + this.az * (1 - k));
      drawAlong(c, 'cutline', sx(this.ent.x + this.ax * Math.min(1, 1.25 - k)), sy(this.ent.y, this.ent.z + 50 + this.az * Math.min(1, 1.25 - k)), X, Y, 5, { col: this.col, alpha: 1 - k * 0.5 });
    } });
  }
}
/* ---- 格挡火花 ---- */
function fxGuard(e) {
  addFx({ x: e.x + e.face * 22, y: e.y + 2, z: e.z + 55, dur: 0.2, add: true, face: e.face, draw(c) {
    const k = this.t / this.dur; drawSpr(c, 'barrier', sx(this.x), sy(this.y, this.z), 0, 66 + k * 22, { flip: this.face < 0, alpha: 1 - k, col: '#a0dcff' });
    drawSpr(c, 'spark', sx(this.x), sy(this.y, this.z), 40 * (1 - k * 0.5), 0, { alpha: 1 - k });
  } });
}
