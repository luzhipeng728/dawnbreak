/* =====================================================================
   01. 画布与绘图工具
   - 世界层：960×540 的像素画布，CSS 最近邻放大（复古像素质感，接近原作 800×600 放大后的颗粒感）
   - UI 层：按设备像素比的高清画布，逻辑坐标 1920×1080
   ===================================================================== */
const WW = 960, WH = 540;                 // 世界层逻辑分辨率
const RS = 2;                             // 手绘美术的像素密度：素材和离屏画布都按 2 倍做
let WS = RS;                              // 世界画布实际按几倍像素画（1~2）：电脑端固定 2；手机上按屏幕真实像素来，见 worldScale / gfxAuto
const UW = 1920, UH = 1080;               // UI 逻辑分辨率
const FLOOR_Y = 318;                      // 地面纵深 y=0 对应的屏幕 y
const DEPTH = 196;                        // 可行走纵深范围（y ∈ [0, DEPTH]）
const stage = document.getElementById('stage');
const wcan = document.getElementById('world'), wctx = wcan.getContext('2d');
const ucan = document.getElementById('ui'), uctx = ucan.getContext('2d');
const dom = document.getElementById('dom');
let uiScale = 1, stageW = 1920, stageH = 1080;
function resize() {
  const ar = 16 / 9, w = innerWidth, h = innerHeight;
  stageW = Math.floor(Math.min(w, h * ar)); stageH = Math.floor(stageW / ar);
  stage.style.width = stageW + 'px'; stage.style.height = stageH + 'px';
  const dpr = Math.min(devicePixelRatio || 1, 2);
  ucan.width = Math.round(stageW * dpr); ucan.height = Math.round(stageH * dpr);
  uiScale = ucan.width / UW;
  document.documentElement.style.setProperty('--u', (stageW / UW).toFixed(4));
  worldScale();
}
/* ---- 画面精细度（设置 → 画面）：自动 / 高 / 流畅 ----
   手机屏幕装不下 1920×1080 时，多画的像素全是白费电（实测 CPU ×4 降速下 13 帧 → 30 帧以上），所以自动档按屏幕真实像素画；
   真机还是持续掉帧就再降一档，降了没变快（系统锁帧 / 瓶颈不在这）就退回来，不再试 */
const GFX_COARSE = matchMedia('(pointer: coarse)').matches;
const gfxA = { drop: 0, sum: 0, n: 0, ref: 0, off: false, at: '', skip: 0 };
function worldScale() {
  const mode = uiPref('gfx'), fit = GFX_COARSE ? stageW * (devicePixelRatio || 1) / WW : RS;
  WS = mode === 'high' ? RS : mode === 'low' ? 1 : Math.min(RS, Math.max(1, Math.min(RS, fit) * 0.75 ** gfxA.drop));
  const w = Math.round(WW * WS), h = Math.round(WH * WS);
  if (wcan.width !== w || wcan.height !== h) { wcan.width = w; wcan.height = h; }
}
// 每 0.5 秒喂一次帧率（game.js frameBody），4 秒算一次平均
function gfxAuto(f) {
  if (!GFX_COARSE || gfxA.off || uiPref('gfx') !== 'auto') return;
  const at = `${game.scene}|${game.dungeon ? game.dungeon.def.id : ''}`;
  if (at !== gfxA.at) { gfxA.at = at; gfxA.skip = 4; gfxA.sum = gfxA.n = 0; if (gfxA.ref) { gfxA.ref = 0; gfxA.drop--; worldScale(); } }   // 换了地方：两边的帧率不能比，刚降的那档撤回重新量；刚进场加载素材的 2 秒不算
  if (gfxA.skip > 0) { gfxA.skip--; return; }
  gfxA.sum += f; if (++gfxA.n < 8) return;
  const avg = gfxA.sum / gfxA.n; gfxA.sum = gfxA.n = 0;
  if (gfxA.ref) { if (avg < gfxA.ref * 1.1) { gfxA.drop--; gfxA.off = true; worldScale(); } gfxA.ref = 0; return; }
  if (avg < 42 && WS > 1) { gfxA.ref = avg; gfxA.drop++; worldScale(); }
}
addEventListener('resize', resize); resize();

const cam = { x: 0, shake: 0, shx: 0, shy: 0, zoom: 1, flash: 0, flashCol: '#fff' };
// 世界坐标 → 世界画布坐标
const sx = x => Math.round((x - cam.x + cam.shx) * WS) / WS;
const sy = (y, z = 0) => Math.round((FLOOR_Y + y - z + cam.shy) * WS) / WS;

/* ---- 颜色 ---- */
function hexRgb(h) { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
function rgb(r, g, b, a = 1) { return a >= 1 ? `rgb(${r | 0},${g | 0},${b | 0})` : `rgba(${r | 0},${g | 0},${b | 0},${a})`; }
function shade(h, f, a = 1) { const [r, g, b] = hexRgb(h); return f >= 0 ? rgb(r + (255 - r) * f, g + (255 - g) * f, b + (255 - b) * f, a) : rgb(r * (1 + f), g * (1 + f), b * (1 + f), a); }
function mixHex(a, b, t) { const A = hexRgb(a), B = hexRgb(b); return rgb(lerp(A[0], B[0], t), lerp(A[1], B[1], t), lerp(A[2], B[2], t)); }
const OUTLINE = '#120b16';

/* ---- 路径工具 ---- */
// 锥形胶囊：从 (0,0) 半径 r0 到 (0,len) 半径 r1（骨骼局部坐标，骨骼沿 +y）
function capsulePath(c, len, r0, r1) {
  c.beginPath();
  c.arc(0, 0, r0, Math.PI, 0, false);
  c.lineTo(r1, len);
  c.arc(0, len, r1, 0, Math.PI, false);
  c.closePath();
}
function polyPath(c, pts) { c.beginPath(); c.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]); c.closePath(); }
function smoothPolyPath(c, pts) {   // 经过中点的二次曲线平滑多边形
  const n = pts.length / 2;
  c.beginPath();
  const mx = (i) => (pts[(i % n) * 2] + pts[((i + 1) % n) * 2]) / 2, my = (i) => (pts[(i % n) * 2 + 1] + pts[((i + 1) % n) * 2 + 1]) / 2;
  c.moveTo(mx(n - 1), my(n - 1));
  for (let i = 0; i < n; i++) c.quadraticCurveTo(pts[i * 2], pts[i * 2 + 1], mx(i), my(i));
  c.closePath();
}
function fillStroke(c, fill, lw = 1.4, stroke = OUTLINE) { c.fillStyle = fill; c.fill(); if (lw > 0) { c.lineWidth = lw; c.strokeStyle = stroke; c.lineJoin = 'round'; c.stroke(); } }

/* ---- 文字（UI 层） ---- */
function uiText(txt, x, y, { size = 28, color = '#fff', align = 'left', base = 'alphabetic', weight = 700, stroke = 'rgba(0,0,0,.85)', sw = 5, font } = {}) {
  const c = uctx;
  c.font = `${weight} ${size}px ${font || '"PingFang SC","Microsoft YaHei",sans-serif'}`;
  c.textAlign = align; c.textBaseline = base;
  if (sw > 0) { c.lineJoin = 'round'; c.lineWidth = sw; c.strokeStyle = stroke; c.strokeText(txt, x, y); }
  c.fillStyle = color; c.fillText(txt, x, y);
}
