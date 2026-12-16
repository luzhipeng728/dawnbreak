// 去掉 JS 里的注释、行首缩进和空行（网页版构建用，build.mjs 调用）：只删不改写，换行保留（不动自动分号）；字符串 / 模板 / 正则原样。自检 node --expose-internals test/strip_js.mjs（拿 Node 自带的 acorn 比对前后每一个词）
const KW = new Set(['return', 'typeof', 'case', 'in', 'of', 'delete', 'void', 'throw', 'new', 'do', 'else', 'instanceof', 'yield', 'await']);
export function stripJs(s) {
  const out = []; let i = 0, last = '', lastWord = '', from = 0, bol = true; const n = s.length, stack = [];   // stack：模板字符串里 ${ … } 的花括号层数；last：上一个有意义的字符
  const isId = c => c >= 'a' && c <= 'z' || c >= 'A' && c <= 'Z' || c >= '0' && c <= '9' || c === '_' || c === '$' || c > '\x7f';
  const die = w => { throw new Error(`strip_js：第 ${s.slice(0, i).split('\n').length} 行附近的${w}没有收尾（多半是把除号认成了正则，换个写法）：${s.slice(Math.max(0, i - 60), i).split('\n').pop()}`); };
  const flush = to => { if (to > from) out.push(s.slice(from, to)); };
  const tmpl = () => { while (i < n) { const c = s[i]; if (c === '\\') i += 2; else if (c === '`') { i++; last = '`'; lastWord = ''; return; } else if (c === '$' && s[i + 1] === '{') { i += 2; stack.push(0); last = '{'; lastWord = ''; return; } else i++; } };
  while (i < n) {
    const c = s[i];
    if (c === '\n') { let j = i + 1; while (j < n && (s[j] === ' ' || s[j] === '\t' || s[j] === '\n' || s[j] === '\r')) j++; let e = i; while (e > from && (s[e - 1] === ' ' || s[e - 1] === '\t')) e--; flush(e); if (!bol) out.push('\n'); bol = true; from = i = j; continue; }
    if (c === ' ' || c === '\t' || c === '\r') { i++; continue; }
    if (c === '/' && s[i + 1] === '/') { let e = i; while (e > from && (s[e - 1] === ' ' || s[e - 1] === '\t')) e--; flush(e); while (i < n && s[i] !== '\n') i++; from = i; continue; }
    if (c === '/' && s[i + 1] === '*') { flush(i); const j = s.indexOf('*/', i + 2) + 2, nl = s.slice(i, j).includes('\n'); from = i = j; if (nl) { if (!bol) out.push('\n'); bol = true; while (s[i] === ' ') i++; from = i; } else if (!bol) out.push(' '); continue; }
    bol = false;
    if (c === "'" || c === '"') { i++; while (s[i] !== c) { if (i >= n || s[i] === '\n') die('字符串'); i += s[i] === '\\' ? 2 : 1; } i++; last = c; lastWord = ''; continue; }
    if (c === '`') { i++; tmpl(); continue; }
    if (c === '/') {
      const re = !/(\+\+|--)\s*$/.test(s.slice(Math.max(0, i - 4), i)) && (last === '' || '([{,;=:?!&|+-*%~^<>'.includes(last) || last === '}' && s.lastIndexOf('\n', i) >= s.lastIndexOf('}', i) || lastWord && KW.has(lastWord));   // 这些后面的 / 是正则，不是除号（i++ / 2 除外）
      i++; if (re) { let cls = false; while (cls || s[i] !== '/') { if (i >= n || s[i] === '\n') die('正则'); if (s[i] === '\\') i++; else if (s[i] === '[') cls = true; else if (s[i] === ']') cls = false; i++; } i++; while (isId(s[i])) i++; last = '/'; lastWord = ''; last = 'r'; continue; }
      last = '/'; lastWord = ''; continue;
    }
    if (isId(c)) { const a = i; while (i < n && isId(s[i])) i++; lastWord = s[a - 1] === '.' ? '' : s.slice(a, i); last = 'a'; continue; }
    if (c === '{' && stack.length) stack[stack.length - 1]++;
    if (c === '}' && stack.length) { if (stack[stack.length - 1] === 0) { stack.pop(); i++; tmpl(); continue; } stack[stack.length - 1]--; }
    last = c; lastWord = ''; i++;
  }
  flush(n); return out.join('');
}
