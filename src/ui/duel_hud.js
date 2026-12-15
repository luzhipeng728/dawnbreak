/* =====================================================================
   21b. 决斗顶部界面（世界层坐标 960×540，画在 game/duel.js 的 drawOverlay 里）：头像、血条、蓝条、连招保护条、受身蹲伏、计时
   - 血条：25% 处一道白刻度（掉到这里进燃斗模式）；刚进燃斗时整条闪三下，名字旁边写“燃斗 攻击 +15%”
   - 连招保护条：四条只显示正在涨的那一条，写清楚是哪种保护、到了百分之几、上限多少（以前四条 2 像素的线，没有字，看不懂）；到 80% 开始闪
   - 阈值都从 game/duel.js 的 PVP_PROT 取，改数值这里跟着变
   ===================================================================== */
const DTOP_COL = { sword: '#3a4c9c', gun: '#8c5a2a', mage: '#7a3c9c', fighter: '#2c7a68', priest: '#8c7c40' };   // 头像底色
const DTOP = { face: 50, fx: 12, fy: 8, x: 70, y: 10, w: 336, h: 18, sk: 9 };
/* ---- 头像：直接画这个人现在的样子（时装 / 发型 / 转职外观都在），裁头部；素材是边打边加载的，开局头几秒每 1.2 秒重画一次 ---- */
function duelFace(p) {
  const now = performance.now(), F = p._dface || (p._dface = { t: -1e9, n: 0, cv: null });
  if (F.cv && (F.n > 5 || now - F.t < 1200 || p.st !== 'idle' || p.stT < 0.3)) return F.cv;   // 站稳了才画：刚挨打 / 起身时人是歪的，头会画到框外面
  F.t = now; F.n++;
  const R = DTOP.face * RS, M = p.model; if (!M) return null;
  if (!F.cv) [F.cv] = offCanvas(R, R);
  const g = F.cv.getContext('2d'), J = M.S && M.S.frames && M.S.frames.idle, hx = J && J.head ? (J.head.x - J.ax) / M.S.res : 0, hy = J && J.head ? (J.head.y - J.ay) / M.S.res : -(p.h || 110) * 0.8;
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, R, R);
  g.setTransform(RS * 0.92, 0, 0, RS * 0.92, R / 2, R / 2); g.translate(-hx - 2, -hy - 11);
  const keep = [M.eo, M.et, M.ed, M.ef, M.ec, M.eh];   // 画头像不能动到身体动画的换帧状态
  try { M.draw(g, { ...POSE.idle, __c: 'idle', __t: 0, __f: 1 }, 0, NO_OPTS); } catch (e) { /* 素材还没到，下次再画 */ }
  [M.eo, M.et, M.ed, M.ef, M.ec, M.eh] = keep;
  return F.cv;
}
// 正在生效的保护条：[名字, 现在（0~1 占最大 HP）, 上限, 颜色, 中间刻度]；先看后出现的（二次 → 倒地 → 浮空 → 平推）
function duelGuardInfo(p) {
  const c = p.cmb, H = p.hpMax, P = PVP_PROT, r = v => { const k = (v || 0) / H; return k < 0.005 ? 0 : k; };   // 不到 0.5% 不显示
  if (r(c.secDmg) > 0) return ['二次浮空保护', r(c.secDmg), P.sec, '#b070f0'];
  if (r(c.downDmg) > 0) return ['倒地保护', r(c.downDmg), P.down, '#e0b030'];
  if (r(c.airDmg) > 0) return r(c.airDmg) < P.air1 ? ['浮空保护', r(c.airDmg), P.air1, '#4a9aff'] : ['浮空保护 二段', r(c.airDmg), P.air2, '#ff8a4a'];
  if (r(c.standDmg) > 0) return ['平推保护', r(c.standDmg), P.stand, '#ff5a5a'];
  return null;
}
function drawDuelSide(c, p, right) {
  const D = DTOP, { x, y, w, h, sk } = D, f = clamp(p.hp / p.hpMax, 0, 1), now = game.t, F = '"PingFang SC","Microsoft YaHei",sans-serif';
  p._hpShow = p._hpShow === undefined || f > p._hpShow + 0.3 ? f : Math.max(f, p._hpShow - 0.004);
  if (p._hpWas !== undefined && f < p._hpWas - 1e-4) p._hpHitT = now; p._hpWas = f;
  if (p.burning && !p._burnT) p._burnT = now; else if (!p.burning) p._burnT = 0;
  const hurt = now - (p._hpHitT ?? -9), burn = p._burnT ? now - p._burnT : 9;
  const para = (x0, x1, yy, hh, k = sk) => { c.beginPath(); c.moveTo(x0, yy); c.lineTo(x1, yy); c.lineTo(x1 - k, yy + hh); c.lineTo(x0, yy + hh); c.closePath(); };
  c.save();
  if (right) { c.translate(WW, 0); c.scale(-1, 1); }   // 右边整个镜像着画（字单独画）
  // 头像
  const col = DTOP_COL[p.cls] || '#6a5a4a', sh = hurt < 0.14 ? (hurt * 60 | 0) % 2 ? 2 : -2 : 0;
  c.fillStyle = '#0c0808'; c.fillRect(D.fx - 3, D.fy - 3, D.face + 6, D.face + 6);
  const g0 = c.createLinearGradient(0, D.fy, 0, D.fy + D.face); g0.addColorStop(0, shade(col, 0.1)); g0.addColorStop(1, shade(col, -0.7)); c.fillStyle = g0; c.fillRect(D.fx, D.fy, D.face, D.face);
  const face = duelFace(p);
  if (face) { c.save(); c.beginPath(); c.rect(D.fx, D.fy, D.face, D.face); c.clip(); c.drawImage(face, D.fx + sh, D.fy, D.face, D.face); if (hurt < 0.14) { c.globalCompositeOperation = 'lighter'; c.fillStyle = 'rgba(255,60,40,.45)'; c.fillRect(D.fx, D.fy, D.face, D.face); } c.restore(); }
  c.strokeStyle = p.burning ? `rgba(255,${120 + Math.sin(now * 14) * 60 | 0},40,1)` : '#e8c070'; c.lineWidth = p.burning ? 3 : 2; c.strokeRect(D.fx - 1, D.fy - 1, D.face + 2, D.face + 2);
  // 血条
  c.fillStyle = 'rgba(8,5,7,.82)'; para(x - 3, x + w + 5, y - 3, h + 13, sk + 4); c.fill();
  c.fillStyle = '#330a0c'; para(x, x + w, y, h); c.fill();
  c.save(); para(x, x + w, y, h); c.clip();
  c.fillStyle = '#ffe0a0'; para(x, x + w * p._hpShow, y, h); c.fill();
  const g = c.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, p.burning ? '#ffb04a' : '#ff7a6a'); g.addColorStop(0.5, p.burning ? '#f0641a' : '#e0283a'); g.addColorStop(1, p.burning ? '#b8380a' : '#9a0c1c');
  if (f > 0) { c.fillStyle = g; para(x, x + w * f, y, h); c.fill(); c.fillStyle = 'rgba(255,255,255,.22)'; c.fillRect(x, y + 2, Math.max(0, w * f - 4), 3); }
  if (burn < 0.6 && (burn * 10 | 0) % 2 === 0) { c.fillStyle = 'rgba(255,255,255,.75)'; c.fillRect(x, y, w, h); }
  c.restore();
  c.fillStyle = p.burning ? '#ffd070' : 'rgba(255,255,255,.9)'; c.fillRect(x + w * 0.25 - 2, y, 2, h);   // 25%：燃斗线
  c.strokeStyle = '#f0cc80'; c.lineWidth = 1.5; para(x, x + w, y, h); c.stroke();
  // 蓝条
  const mp = clamp(p.mp / p.mpMax, 0, 1), mw = w - sk - 6; c.fillStyle = '#12244e'; para(x, x + mw, y + h + 3, 5, 3); c.fill(); if (mp > 0) { c.fillStyle = '#5ab8ff'; para(x, x + Math.max(4, mw * mp), y + h + 3, 5, 3); c.fill(); }
  // 连招保护条
  const G = p.dead ? null : duelGuardInfo(p), gy = y + h + 26, gw = 190;
  if (G) { const k = clamp(G[1] / G[2], 0, 1), hot = k >= 0.8 && Math.sin(now * 22) > 0; c.fillStyle = 'rgba(8,5,7,.78)'; para(x - 2, x + gw + 4, gy - 2, 11, 6); c.fill(); c.fillStyle = hot ? '#fff' : G[3]; para(x, x + Math.max(5, gw * k), gy, 7, 4); c.fill(); c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = 1; para(x, x + gw, gy, 7, 4); c.stroke(); }
  c.restore();
  // 字
  const X = v => (right ? WW - v : v), al = right ? 'right' : 'left', ar = right ? 'left' : 'right', t = (s, vx, vy, fs, colr, a = al, lw = 3) => { c.font = `800 ${fs}px ${F}`; c.textAlign = a; c.lineJoin = 'round'; c.lineWidth = lw; c.strokeStyle = 'rgba(10,4,4,.9)'; c.strokeText(s, X(vx), vy); c.fillStyle = colr; c.fillText(s, X(vx), vy); };
  t(fmtNum(Math.max(0, Math.round(p.hp))), x + 6, y + 13.5, 12, '#fff');
  t(Math.ceil(f * 100) + '%', x + w - sk - 6, y + 13.5, 11, '#ffe8c0', ar);
  const J = jobOf(p) && CLASSES[p.cls].jobs[jobOf(p)], nm = `${p.name}${J ? ' · ' + J.name : ''}`, ny = y + h + 20;
  t(nm, x, ny, 11.5, '#fff'); let nx = x + c.measureText(nm).width + 8;
  const chip = (s, bg, fg) => { c.font = `800 9.5px ${F}`; const tw = c.measureText(s).width + 8, x0 = right ? WW - nx - tw : nx; c.fillStyle = bg; c.fillRect(x0, ny - 9.5, tw, 12.5); c.textAlign = 'center'; c.fillStyle = fg; c.fillText(s, x0 + tw / 2, ny); nx += tw + 5; };
  if (p.burning) chip('燃斗 攻击 +15%', `rgba(220,70,20,${0.8 + Math.sin(now * 10) * 0.2})`, '#fff4d0');
  const rc = p.reboundCd || 0; chip(p.techHold ? '蹲伏中 无敌' : rc > 0 ? `受身 ${Math.ceil(rc)} 秒` : '受身 就绪', p.techHold ? '#2a86c8' : rc > 0 ? 'rgba(60,56,60,.85)' : 'rgba(30,110,60,.9)', p.techHold ? '#fff' : rc > 0 ? 'rgba(255,255,255,.6)' : '#c8ffd8');
  if (G) t(`${G[0]}  ${Math.round(G[1] * 100)} / ${Math.round(G[2] * 100)}%`, x + gw + 10, gy + 7.5, 10.5, G[1] / G[2] >= 0.8 ? '#fff' : shade(G[3], 0.35));
}
function drawDuelTop(c, D) {
  const inset = touch.on ? (touch.hudX - 20) / 2 + 2 : 0, k = inset > 4 ? 1 - inset / (WW / 2) : 1;   // 窄屏手机：按键列压在画面里，血条整体往中间收，别盖住头像
  c.save(); if (k < 1) { c.translate(WW / 2, 0); c.scale(k, k); c.translate(-WW / 2, 0); } drawDuelSide(c, D.a, false); drawDuelSide(c, D.b, true); c.restore();
  // 计时牌
  const X = WW / 2, tm = Math.max(0, Math.ceil(D.timer)), low = tm <= 10 && D.state === 'fight', fr = D.timer - Math.floor(D.timer), pop = low ? 1 + 0.16 * Math.max(0, fr - 0.6) / 0.4 : 1;
  c.save(); c.lineJoin = 'round';
  const hexa = (hw, y0, y1) => { c.beginPath(); c.moveTo(X - hw, (y0 + y1) / 2); c.lineTo(X - hw + 11, y0); c.lineTo(X + hw - 11, y0); c.lineTo(X + hw, (y0 + y1) / 2); c.lineTo(X + hw - 11, y1); c.lineTo(X - hw + 11, y1); c.closePath(); };
  hexa(41, 5, 47); c.fillStyle = 'rgba(14,9,11,.9)'; c.fill(); c.strokeStyle = low ? '#ff5a3a' : '#f0cc80'; c.lineWidth = 2; c.stroke();
  c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.font = `900 ${(27 * pop).toFixed(1)}px "Arial Black",sans-serif`; c.lineWidth = 4; c.strokeStyle = '#1a0806'; c.strokeText(tm, X, 36); c.fillStyle = low ? '#ff6a4a' : '#ffe8a8'; c.fillText(tm, X, 36);
  if (DUEL_CFG.rounds > 1) for (let i = 0; i < Math.ceil(DUEL_CFG.rounds / 2); i++) for (const [k, cx] of [[0, X - 34 - i * 13], [1, X + 34 + i * 13]]) { c.fillStyle = D.wins[k] > i ? '#ffd23a' : 'rgba(255,255,255,.25)'; c.beginPath(); c.arc(cx, 55, 4.5, 0, TAU); c.fill(); }   // 一局定胜负时不画胜点
  c.restore();
}
