// 测试浏览器的内存保险（2026-12-25 用户：测试把电脑搞崩了好多次）。单个无头浏览器会从几百 MB 慢慢涨到 8~11 GB，几个一起跑就把 24 GB 内存吃光，所以光在启动前看一眼没用。
// 每个 chromium.launch 都走这里（test/lib.mjs 导出的 chromium 已经包好）：
//   启动前：全机最多 TEST_BROWSERS（默认 2）个测试进程能开浏览器，空闲内存不到 40% 就排队等
//   运行中：每 3 秒查一次。这个进程开的浏览器合计超过 TEST_MEM_GB（默认 5），或整机空闲内存低于 22%，立刻关掉自己的浏览器并报错退出（退出码 86）
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFile } from 'child_process';

const MAX_GB = +(process.env.TEST_MEM_GB || 5), SLOTS = Math.max(1, +(process.env.TEST_BROWSERS || 2)), START = 40, STOP = 22, mac = process.platform === 'darwin';
const run = (cmd, args) => new Promise(r => execFile(cmd, args, { encoding: 'utf8' }, (e, out) => r(e ? '' : out)));   // 必须异步：top 要 0.3~0.4 秒，联机测试的服务端就在这个进程里，同步跑会把它卡住
const memFree = async () => mac ? +await run('sysctl', ['-n', 'kern.memorystatus_level']) || 100 : Math.round(os.freemem() / os.totalmem() * 100);   // 整机空闲内存百分比
const slot = i => path.join(os.tmpdir(), `dawnbreak-browser.slot.${i}`), alive = pid => { try { process.kill(pid, 0); return true; } catch (e) { return false; } };
const pidOf = f => { try { return +fs.readFileSync(f, 'utf8') || 0; } catch (e) { return 0; } };
let mine = null, timer = null;
function takeSlot() {
  if (mine) return true;
  for (let i = 1; i <= SLOTS; i++) {
    const f = slot(i), p = pidOf(f); if (p && !alive(p)) fs.rmSync(f, { force: true });
    try { fs.writeFileSync(f, String(process.pid), { flag: 'wx' }); mine = f; process.on('exit', () => { if (pidOf(f) === process.pid) fs.rmSync(f, { force: true }); }); return true; } catch (e) { /* 被占着 */ }
  }
  return false;
}
// 自己开的浏览器（连同它的子进程）：进程号和占的内存（含被系统压缩掉的部分，ps 的 rss 看不到那部分）
async function browsers() {
  const kids = new Map(); for (const l of (await run('ps', ['-axo', 'pid=,ppid=,comm='])).split('\n')) { const m = l.trim().match(/^(\d+)\s+(\d+)\s+(.*)$/); if (m) (kids.get(+m[2]) || kids.set(+m[2], []).get(+m[2])).push([+m[1], m[3]]); }
  const out = [], go = (pid, on) => { for (const [k, c] of kids.get(pid) || []) { const o = on || /chrom/i.test(c); if (o) out.push(k); go(k, o); } }; go(process.pid, false); return out;
}
async function usedGB(pids) {
  const U = { K: 1 / 1048576, M: 1 / 1024, G: 1, B: 1 / 1073741824 };
  if (!mac) return (await run('ps', ['-o', 'rss=', '-p', pids.join(',')])).split('\n').reduce((s, l) => s + (+l || 0) / 1048576, 0);
  return (await run('top', ['-l', '1', '-stats', 'mem', ...pids.flatMap(p => ['-pid', String(p)])])).split('\n').reduce((s, l) => { const m = l.trim().match(/^(\d+)([KMGB])[+-]?$/); return s + (m ? m[1] * U[m[2]] : 0); }, 0);
}
async function check() {
  const pids = await browsers(); if (!pids.length) return; const [free, gb] = await Promise.all([memFree(), usedGB(pids)]);
  if (process.env.TEST_MEM_LOG) console.log(`[内存] 浏览器 ${gb.toFixed(1)} GB，整机空闲 ${free}%`);
  if (gb <= MAX_GB && free >= STOP) return;
  for (const p of pids) try { process.kill(p, 'SIGKILL'); } catch (e) { /* 已经没了 */ }
  console.error(`✗ 内存保险：浏览器用了 ${gb.toFixed(1)} GB（上限 ${MAX_GB}），整机空闲 ${free}%（下限 ${STOP}%），已关掉这个测试的浏览器`); process.exit(86);
}
export function guard(chromium) {
  const launch = chromium.launch.bind(chromium);
  chromium.launch = async opt => {
    for (let said = false, free; !((free = await memFree()) >= START && takeSlot()); said = true) { if (!said) console.log(`内存保险：等机器空出来再开浏览器（整机空闲 ${free}%，最多 ${SLOTS} 个测试同时开）……`); await new Promise(r => setTimeout(r, 4000)); }
    const b = await launch(opt); if (!timer) { timer = setInterval(check, 3000); timer.unref(); } return b;
  };
  return chromium;
}
