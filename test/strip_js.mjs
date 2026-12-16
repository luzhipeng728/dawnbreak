// 网页版去注释的自检：拿 Node 自带的 acorn 把每个源码文件去注释前后各拆成词，逐个比对，必须一模一样。node --expose-internals test/strip_js.mjs
import { createRequire } from 'node:module'; import fs from 'node:fs'; import { execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url'; import { stripJs } from '../tools/strip_js.mjs';
if (!process.execArgv.includes('--expose-internals')) { try { process.stdout.write(execFileSync(process.execPath, ['--expose-internals', fileURLToPath(import.meta.url)])); process.exit(0); } catch (e) { process.stdout.write(e.stdout || ''); process.exit(1); } }
const { tokenizer, tokTypes } = createRequire(import.meta.url)('internal/deps/acorn/acorn/dist/acorn'), src = new URL('../src/', import.meta.url);
let bad = 0, a0 = 0, b0 = 0, words = 0; const toks = s => { const L = []; for (const t of tokenizer(s, { ecmaVersion: 'latest', sourceType: 'script' })) L.push(t.type.label + ':' + (t.value && t.value.pattern !== undefined ? t.value.pattern + '/' + t.value.flags : String(t.value))); return L; };
for (const f of fs.readFileSync(new URL('ORDER', src), 'utf8').split('\n').map(x => x.trim()).filter(x => x && x[0] !== '#')) {
  const s = fs.readFileSync(new URL(f, src), 'utf8'), t = stripJs(s); a0 += s.length; b0 += t.length;
  try { const A = toks(s), B = toks(t); words += A.length; const i = A.findIndex((x, k) => x !== B[k]); if (i >= 0 || A.length !== B.length) { bad++; console.log('✗', f, i, A.slice(i - 3, i + 4).join(' '), '→', B.slice(i - 3, i + 4).join(' ')); } } catch (e) { bad++; console.log('✗', f, e.message); }
  const nl = x => x.replace(/\/\*[\s\S]*?\*\//g, ''); void nl;
}
const left = (stripJs(fs.readFileSync(new URL('game/dungeon.js', src), 'utf8')).match(/^\s*\/\//gm) || []).length; if (left) { bad++; console.log('✗ 还留着注释', left); }
console.log(`${words} 个词；${(a0 / 1e6).toFixed(2)} → ${(b0 / 1e6).toFixed(2)} MB`); console.log(bad ? `失败 ${bad} 个文件` : '全部通过'); process.exit(bad ? 1 : 0);
