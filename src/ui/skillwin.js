// 冷却显示：实际冷却（乘上角色的冷却倍率，刷图基准 ×0.6 + 装备冷却减少），和表里的原始数值不同时括号里写原始值；决斗有单独冷却的写出来（以前暴走写 5 秒、决斗实际 40 秒）
const sk1 = v => Math.round(v * 10) / 10;
function skCdText(S) {
  const p = game.player, c = S.cd ?? 0, m = p && p.cdMul || 1, v = sk1(c * m), pv = c ? (S.id === 'gb_retrace' ? 20 : sk1(c * (S.pvpCd || 1))) : 0;
  if (game.pvp && p) return `${sk1(skillCdMax(p, S))} 秒${S.awaken ? '（一局一次）' : ''}`;
  return (v !== c ? `${v} 秒（原 ${c} 秒）` : `${c} 秒`) + (S.awaken ? ' · 决斗一局一次' : Math.abs(pv - c) > 0.5 ? ` · 决斗 ${pv} 秒` : '');
}
// MP：实际要花的（职业减耗算进去），和表里不同时括号写原始值
const skMpText = S => { const p = game.player, c = S.mp || 0, v = p && SKILLS[S.id] && (!S.cls || S.cls === p.cls) ? skillMpOf(p, S.id) : c; return v !== c ? `${v}（原 ${c}）` : `${c}`; };
/* ---- 技能标签：霸体 / 无敌 / 抓取 / 浮空……从实测表 SKILL_FACTS 来（tools/gen_skill_facts.mjs 在测试房间真放一次量的），不靠手写，和实际不会对不上 ---- */
const SK_TAG = { S: ['霸体', '#ffd24a', '施放中被打不会断'], s: ['起手霸体', '#d8b460', '只有一小段时间是霸体'], I: ['无敌', '#ffffff', '施放中有一段时间打不到'], G: ['抓取', '#cf96ff', '抓住对方，霸体也抓得起来'], L: ['浮空', '#6ab8ff', '把敌人挑到空中'], D: ['击倒', '#ff9a5a', '直接打倒'] };
function skillTags(id) {
  const S = SKILLS[id], F = SKILL_FACTS[id], L = []; if (!S || S.passive) return L;
  const noSA = typeof DUEL_OFFICIAL !== 'undefined' && DUEL_OFFICIAL[id] && DUEL_OFFICIAL[id].noSA;
  if (F) for (const k of F[0]) { const [n, c, d] = SK_TAG[k]; if (/[Ss]/.test(k) && noSA) { if (!game.pvp) L.push([n + '（决斗无）', c, '决斗场里这一招没有霸体']); } else L.push([n, c, d]); }
  if (F && F[5]) for (const k of F[5].split(',')) if (STATUS_NAME[k]) L.push([STATUS_NAME[k], STATUS_COL[k] === '#202030' ? '#9a9ac0' : STATUS_COL[k], '让敌人' + STATUS_NAME[k]]);
  if (S.air || S.airOnly) L.push([S.airOnly ? '只能空中放' : '空中可放', '#9fe0ff', '跳起来也能放']);
  if (S.whenHit) L.push(['受击可放', '#ff8a8a', '被打的时候也能放']);
  const q = game.player ? chargeMax(game.player, id) : S.charges; if (q) L.push([`可存 ${q} 次`, '#ffe070', '存着的次数用完才进冷却']);
  return L;
}
// 动作时间条：前摇（灰）→ 打出来（红）→ 打中后能接别的技能（绿）；数值同样来自实测表。没有命中段的（BUFF、召唤……）不画
function skillTiming(id) {
  const F = SKILL_FACTS[id], S = SKILLS[id]; if (!F || !S || S.passive || S.awaken || !F[1] || !F[2] || F[4] < 6 || F[2] > F[4]) return null;
  const s = f => (f / 60).toFixed(2), can = F[3] && F[3] < F[4] ? Math.max(F[2], F[3]) : 0; return { hits: F[1], first: F[2], can, end: F[4], s };
}
/* =====================================================================
   技能窗口 K（官方式）
   - 页签：基础技能（SKILLS[id].job 为空）/ 转职技能（当前 game.job 的技能）
   - SP、学习 / 升级（+）/ 降级（-）、等级要求、前置技能、说明；提示框显示当前级和下一级的数值
   - 技能图标拖到技能栏（窗口下方的技能栏预览，或屏幕下方 HUD 的技能栏）；右键技能图标 = 锁定 / 解锁指令释放
   技能数据由「战斗与动作」提供，字段都按可选处理：name desc lvReq maxLv mp cd job passive awaken type elem pre spCost info act
   ===================================================================== */
const SK_TYPE = { phys: '物理', mag: '魔法', indep: '独立攻击' };
const SK_ELEM = { fire: '火', ice: '冰', light: '光', dark: '暗' };
// 当前职业（+ 转职）能看到的技能：{ base: [...], job: [...] }
function skillPages(cls = game.player && game.player.cls, job = game.job) {
  const C = CLASSES[cls] || {}, ok = id => !!SKILLS[id];
  const base = (C.skills || []).filter(id => ok(id) && !SKILLS[id].job && (typeof skillAllowed !== 'function' || skillAllowed(id, job)));
  let jobs = [];
  if (job) {
    const J = C.jobs && C.jobs[job];
    jobs = J && J.skills ? J.skills.filter(ok) : Object.keys(SKILLS).filter(id => SKILLS[id].job === job && (!SKILLS[id].cls || SKILLS[id].cls === cls));
  }
  return { base, job: jobs };
}
const skMin = id => { if (commonFree(game.lvl).includes(id)) return 1; const C = game.player && CLASSES[game.player.cls], J = C && C.jobs && game.job && C.jobs[game.job]; return C && ((C.start || []).includes(id) || (J && J.auto && J.auto.includes(id))) ? 1 : 0; };
const skCost = (S, lv) => { try { if (typeof S.spCost === 'function') return Math.max(0, Math.round(S.spCost(lv))); } catch (e) { /* 回退 */ } return skillCost(S, lv); };
const skLvReq = (S, lv) => skillLvReq(S, lv);   // 学到第 lv 级需要的角色等级（规则在 game/progress.js：Lv30 以后普通主动技能上限继续涨）
const skCmd = id => { if (typeof cmdTextOf === 'function') return cmdTextOf(id) || ''; const C = game.player && CLASSES[game.player.cls], c = C && (C.cmds || []).find(x => x[1] === id); if (!c) return ''; const k = keyName({ attack: 'attack', buff: 'cmdB', jump: 'jump' }[c[2]] || 'cmd'); return c[0] === '' ? k : cmdText(c[0]) + '+' + k; };
const cmdLocked = id => !!(save.data && save.data.opts && save.data.opts.cmdLock && save.data.opts.cmdLock[id]);
// 为什么不能升级（返回 null 表示可以）
function skillUpBlock(id) {
  const S = SKILLS[id], lv = game.skillLv[id] || 0;
  if (!S) return '未知技能';
  if (S.job && S.job !== game.job) return '需要转职';
  if (typeof skillAllowed === 'function' && !skillAllowed(id, game.job)) return '该转职无法学习';
  if (lv >= skillMaxLv(S)) return '已满级';
  const need = skLvReq(S, lv + 1); if (game.lvl < need) return `需要等级 ${need}`;
  if (typeof tierOf === 'function' ? !tierUnlocked(tierOf(S)) : (S.awaken && typeof awakenUnlocked === 'function' && !awakenUnlocked())) return `需要完成${(typeof TIER_NAME !== 'undefined' && TIER_NAME[tierOf(S)]) || '觉醒'}任务`;
  for (const pid in S.pre || {}) if ((game.skillLv[pid] || 0) < S.pre[pid]) return `需要 ${SKILLS[pid] ? SKILLS[pid].name : pid} Lv.${S.pre[pid]}`;
  if ((game.sp || 0) < skCost(S, lv)) return 'SP 不足';
  return null;
}
function skillDownBlock(id) {
  const lv = game.skillLv[id] || 0;
  if (lv <= skMin(id)) return lv ? '初始技能不能降到 0 级' : '未学习';
  for (const k in SKILLS) { const S = SKILLS[k]; if ((game.skillLv[k] || 0) > 0 && S.pre && S.pre[id] >= lv) return `${S.name} 需要这个技能 Lv.${S.pre[id]}`; }
  return null;
}
// 前置技能没学够时，先把前置（和前置的前置）学到要求的等级；SP 不够或等级不够就不动，返回 false
function skillLearnPre(id, depth = 0) {
  const S = SKILLS[id]; if (!S || depth > 6) return false;
  const snap = { sp: game.sp, lv: { ...game.skillLv } };
  for (const pid in S.pre || {}) while ((game.skillLv[pid] || 0) < S.pre[pid]) {
    if (skillUpBlock(pid) && !(skillLearnPre(pid, depth + 1) && !skillUpBlock(pid))) { game.sp = snap.sp; game.skillLv = snap.lv; return false; }
    skillUpQuiet(pid);
  }
  return true;
}
function skillUpQuiet(id) {
  const S = SKILLS[id], lv = game.skillLv[id] || 0;
  game.sp -= skCost(S, lv); game.skillLv[id] = lv + 1;
  if (!lv && !S.passive && !game.skillBar.includes(id)) { const k = game.skillBar.indexOf(null); if (k >= 0) game.skillBar[k] = id; }
}
// 一键加点：按学习等级从低到高，基础技能先、转职技能后，能升就升，直到 SP 用完或全部学满（前置自然按顺序满足）
function skillAutoLearn(quiet) {
  const { base, job } = skillPages(), ids = [...base, ...job].filter(id => SKILLS[id]);
  const rank = id => skLvReq(SKILLS[id], 1) * 10 + (job.includes(id) ? 1 : 0);
  ids.sort((a, b) => rank(a) - rank(b));
  const sp0 = game.sp || 0; let n = 0, moved = true;
  while (moved) { moved = false; for (const id of ids) if (!skillUpBlock(id)) { skillUpQuiet(id); n++; moved = true; } }
  if (!n && quiet) return 0;
  if (!n) { toastMsg(game.sp > 0 ? '没有能升级的技能了（等级、觉醒任务或前置不够）' : 'SP 不足', '#ffb0a0'); sfx.error(); return 0; }
  if (game.player && typeof recalcStats === 'function') recalcStats(game.player);
  save.write(); if (quiet) return n;
  sfx.buff(); toastMsg(`一键加点：升级 ${n} 次，花费 SP ${fmtNum(sp0 - game.sp)}（剩余 ${fmtNum(game.sp)}）`, '#8aff9a');
  return n;
}
// 自动学技能（save.data.autoSk，新角色默认开）：升级时把能学的都学上、空着的技能栏自动摆上；自己降级 / 重置过就停，技能窗里可以再打开
function autoSkillRun(e) {
  if (!save.data || !save.data.autoSk) return;
  if (e && e.job && game.player) learnAutoSkills(game.player, e.job);   // 转职白送的技能先给，别花 SP 去学
  const has = id => (game.skillLv[id] || 0) > 0, old = new Set(Object.keys(game.skillLv).filter(has)); if (!skillAutoLearn(true)) return;
  const L = Object.keys(game.skillLv).filter(id => has(id) && !old.has(id) && SKILLS[id]), act = L.filter(id => !SKILLS[id].passive), on = act.filter(id => game.skillBar.includes(id));
  coach.fresh.push(...on); if (!game.player || !L.length) return;
  toastMsg('学会新技能：' + L.slice(0, 4).map(id => SKILLS[id].name).join('、') + (L.length > 4 ? ` 等 ${L.length} 个` : ''), '#8aff9a');
  if (on.length < act.length) toastMsg(`技能栏满了：${kt('按 ' + keyName('skills'), '点「技能」')} 可以把「${SKILLS[act.find(id => !on.includes(id))].name}」换上去`, '#ffe070');
}
for (const ev of ['levelUp', 'jobChange', 'questDone']) bus.on(ev, autoSkillRun);
function autoSkillOff() { if (save.data && save.data.autoSk) { save.data.autoSk = false; save.write(); toastMsg('已改成自己加点；想恢复，点技能窗口下面的「自动学习」', '#ffe070'); } }
const skPreOnly = why => !!why && /^需要 .+ Lv\.\d+$/.test(why);   // 只差前置：点 + 会先自动学前置
function skillUp(id) {
  let why = skillUpBlock(id);
  if (skPreOnly(why) && skillLearnPre(id)) { why = skillUpBlock(id); if (!why) toastMsg('已自动学会前置技能', '#8aff9a', 'log'); }
  if (why) { toastMsg(why, '#ffb0a0'); sfx.error(); return false; }
  const S = SKILLS[id], lv = game.skillLv[id] || 0;
  game.sp -= skCost(S, lv); game.skillLv[id] = lv + 1;
  if (!lv && !S.passive && !game.skillBar.includes(id)) { const k = game.skillBar.indexOf(null); if (k >= 0) game.skillBar[k] = id; }
  if (S.passive && typeof recalcStats === 'function' && game.player) recalcStats(game.player);
  sfx.buff(); save.write(); return true;
}
function skillDown(id) {
  const why = skillDownBlock(id); if (why) { toastMsg(why, '#ffb0a0'); sfx.error(); return false; }
  const S = SKILLS[id], lv = game.skillLv[id];
  game.sp = (game.sp || 0) + skCost(S, lv - 1); game.skillLv[id] = lv - 1;
  if (!game.skillLv[id]) { game.skillBar = game.skillBar.map(x => x === id ? null : x); if (save.data.evo) delete save.data.evo[id]; }   // 忘掉的技能不占进化点
  if (S.passive && typeof recalcStats === 'function' && game.player) recalcStats(game.player);
  sfx.click(); save.write(); return true;
}
// 技能数值（当前级 / 下一级）：优先 S.info(lv, p)，否则从 act(lv) 的判定里推算
function skillInfo(id, lv) {
  const S = SKILLS[id]; if (!S || lv <= 0) return [];
  try { if (typeof S.info === 'function') return (S.info(lv, game.player) || []).map(x => Array.isArray(x) ? x : [String(x), '']).filter(x => x[0] !== 'MP 消耗' && x[0] !== '冷却时间'); /* MP / 冷却上面单独写实际值，不重复写原始值 */ } catch (e) { /* 回退 */ }
  const out = [];
  try {
    if (S.act && !S.passive) {
      const a = S.act(lv, game.player), hits = (a && a.hits) || [], sum = hits.reduce((s, x) => s + (+x.dmg || 0), 0);
      if (sum > 0) out.push([S.type === 'mag' ? '魔法攻击' : '物理攻击', `${Math.round(sum * 100)}%` + (hits.length > 1 ? `（${hits.length} 段）` : '')]);
    }
  } catch (e) { /* 部分技能的动作需要战斗上下文，算不出来就不显示 */ }
  return out;
}
function skillTipHtml(id) {
  const S = SKILLS[id]; if (!S) return '';
  const lv = game.skillLv[id] || 0, max = skillMaxLv(S), cmd = skCmd(id), detail = uiPref('tipDetail');
  const kind = S.awaken ? '觉醒技能' : S.passive ? '被动技能' : '主动技能';
  let s = `<div class="nm" style="color:#ffe070">${S.name}</div><div class="dim small">${kind}${S.type ? ' · ' + (SK_TYPE[S.type] || S.type) : ''}${S.elem ? ' · ' + (SK_ELEM[S.elem] || S.elem) + '属性' : ''} · Lv.${lv}/${max}</div><hr>`;
  const tg = skillTags(id); if (tg.length) s += `<div class="sktg">${tg.map(([n, c]) => `<i style="--c:${c}">${n}</i>`).join('')}</div>`;
  if (!S.passive) s += `MP ${skMpText(S)} · 冷却 ${skCdText(S)}<br>`;
  if (cmd && !onTouch()) s += `<span class="gold">指令：${cmd}</span>${cmdLocked(id) ? ' <span style="color:#ff8a8a">（已锁定）</span>' : ''}<br>`;
  s += `<span class="small">${keyText(S.desc || '', id)}</span>`;
  const F = game.player && evoFormOf(game.player, id); if (F) s += `<br><span class="small" style="color:${F.col}">进化 · ${F.n}：${F.txt.join('；')}</span>`;
  if (detail) {
    const T = skillTiming(id); if (T) s += `<br><span class="small dim">出手 ${T.s(T.first)} 秒${T.hits > 1 ? ` · ${T.hits} 段` : ''}${T.can ? ` · 打中后 ${T.s(T.can)} 秒能接技能` : ''} · 全程 ${T.s(T.end)} 秒</span>`;
    const cur = skillInfo(id, lv), nxt = lv < max ? skillInfo(id, lv + 1) : [];
    if (cur.length) s += `<hr><span class="small dim">当前等级 Lv.${lv}</span><br>` + cur.map(([k, v]) => `${k} <b>${v}</b>`).join('<br>');
    if (lv < max) s += `<hr><span class="small dim">下一等级 Lv.${lv + 1}</span><br>` + (nxt.length ? nxt.map(([k, v]) => `${k} <b style="color:#8aff9a">${v}</b>`).join('<br>') + '<br>' : '') + `<span class="small">需要等级 ${skLvReq(S, lv + 1)} · SP ${skCost(S, lv)}</span>`;
    const pre = Object.entries(S.pre || {}); if (pre.length) s += `<hr><span class="small">前置技能：${pre.map(([p, l]) => `<span style="color:${(game.skillLv[p] || 0) >= l ? '#8aff9a' : '#ff8a8a'}">${SKILLS[p] ? SKILLS[p].name : p} Lv.${l}</span>`).join('、')}</span>`;
    s += onTouch() ? '' : `<hr><span class="small dim">${S.passive ? '' : '拖到技能栏使用 · '}${cmd ? '右键：锁定 / 解锁指令释放 · ' : ''}${keyName('tipDetail')} 切换简略说明</span>`;
  }
  return s;
}
Object.assign(menus, {
  w_skills() {
    if (!game.player) return null;
    const cls = game.player.cls, pages = skillPages(cls, game.job), C = CLASSES[cls] || {};
    const evo = this.skTab === 'evo'; let tab = evo || this.skTab === 'job' ? 'job' : 'base';
    const ids = [...pages[tab]].sort((a, b) => (SKILLS[a].lvReq || 1) - (SKILLS[b].lvReq || 1));   // 官方：按学习等级排列
    let sel = this.skSel && (ids.includes(this.skSel)) ? this.skSel : ids[0];
    const rf = () => this.refresh('skills');
    const jobName = game.job && C.jobs && C.jobs[game.job] ? C.jobs[game.job].name : game.job;
    const tabs = h('div', { class: 'sktabs' },
      h('div', { class: 'sktab' + (!evo && tab === 'base' ? ' on' : ''), onclick: () => { this.skTab = 'base'; sfx.click(); rf(); } }, '基础技能'),
      h('div', { class: 'sktab' + (!evo && tab === 'job' ? ' on' : ''), onclick: () => { this.skTab = 'job'; sfx.click(); rf(); } }, game.job ? `转职技能 · ${jobName}` : '转职技能'),
      h('div', { class: 'sktab' + (evo ? ' on' : '') + (evoDot() ? ' dot' : ''), 'data-tab': 'evo', onclick: () => { this.skTab = 'evo'; sfx.click(); rf(); } }, '技能进化'),
      h('span', { class: 'sp' }), h('b', { class: 'gold sksp' }, `SP ${fmtNum(game.sp || 0)}`));
    const icon = (id, size = 56) => {
      const S = SKILLS[id], lv = game.skillLv[id] || 0;
      const wrap = h('div', { class: 'skic' + (lv ? '' : ' unl'), 'data-id': id }, h('img', { src: skillIconSrc(id, size), draggable: 'false' }));
      if (cmdLocked(id)) wrap.appendChild(h('span', { class: 'lock', title: '指令已锁定' }, '锁'));
      if (S.passive) wrap.appendChild(h('span', { class: 'pas' }, '被动'));
      this.tipOn(wrap, () => skillTipHtml(id));
      if (typeof dnd !== 'undefined') dnd.source(wrap, () => {
        if (S.passive) { toastMsg('被动技能不用放进技能栏', '#ffd0a0'); return null; }
        if (!(game.skillLv[id] > 0)) { toastMsg('先学习这个技能，才能放进技能栏', '#ffd0a0'); return null; }
        return { type: 'skill', id, from: 'skills' };
      });
      wrap.addEventListener('contextmenu', ev => { ev.preventDefault(); toggleCmdLock(id); rf(); });
      return wrap;
    };
    let list;
    if (!ids.length) {
      const js = C.jobs ? Object.values(C.jobs).map(J => J.name).join('、') : '';
      list = h('div', { class: 'skempty dim' }, tab === 'job' ? (game.job ? '这个转职还没有技能数据' : `Lv.15 后到城镇导师处转职（${js || '转职方向待开放'}），就能在这里学习转职技能。`) : '没有技能');
    } else list = h('div', { class: 'sklist2' }, ids.map(id => {
      const S = SKILLS[id], lv = game.skillLv[id] || 0, upWhy = skillUpBlock(id), dnWhy = skillDownBlock(id);
      const lock = S.job && S.job !== game.job || game.lvl < (S.lvReq || 1);
      return h('div', { class: 'ski2' + (id === sel ? ' sel' : '') + (lock ? ' lock' : ''), onclick: () => { if (this.skSel !== id) { this.skSel = id; sfx.click(); rf(); } } },
        icon(id),
        h('div', { class: 'd' }, h('b', { title: S.name }, S.name), h('div', { class: 'small' }, `Lv.${lv}/${skillMaxLv(S)}`, lv < skillMaxLv(S) ? h('span', { class: 'dim' }, ` · 需 Lv.${skLvReq(S, lv + 1)}`) : null, skPreOnly(upWhy) ? h('span', { style: 'color:#ffb08a' }, ' · 缺前置') : null)),
        h('div', { class: 'pm' },
          h('button', { class: 'btn pmb' + (upWhy && !skPreOnly(upWhy) ? ' off' : ''), title: skPreOnly(upWhy) ? `${upWhy}：点 + 先自动学会前置` : upWhy || `升级（SP ${skCost(S, lv)}）`, onclick: ev => { ev.stopPropagation(); this.skSel = id; if (skillUp(id)) rf(); } }, '+'),
          h('button', { class: 'btn pmb' + (dnWhy ? ' off' : ''), title: dnWhy || '降级（返还 SP）', onclick: ev => { ev.stopPropagation(); this.skSel = id; if (skillDown(id)) { autoSkillOff(); rf(); } } }, '−')));
    }));
    // 详情
    const detail = h('div', { class: 'skdetail' });
    if (sel) {
      const S = SKILLS[sel], lv = game.skillLv[sel] || 0, upWhy = skillUpBlock(sel), cmd = skCmd(sel);
      const cur = skillInfo(sel, lv), nxt = lv < skillMaxLv(S) ? skillInfo(sel, lv + 1) : [];
      const kv = (arr, col) => arr.map(([k, v]) => h('div', { class: 'kv' }, h('span', {}, k), h('b', { style: col ? `color:${col}` : '' }, String(v))));
      const skBody = h('div', { class: 'skbody' }, ...[
        h('div', { class: 'row skhd' }, icon(sel, 64), h('div', { class: 'col', style: 'gap:.1em;min-width:0' }, h('b', { class: 'sknm' }, S.name), h('span', { class: 'small dim' }, `${S.awaken ? '觉醒技能' : S.passive ? '被动技能' : '主动技能'}${S.type ? ' · ' + (SK_TYPE[S.type] || S.type) : ''} · Lv.${lv}/${skillMaxLv(S)}`))),
        skillTags(sel).length ? h('div', { class: 'sktg' }, skillTags(sel).map(([n, c, d]) => h('i', { style: `--c:${c}`, title: d }, n))) : null,
        h('div', { class: 'small skdesc' }, keyText(S.desc || '', sel)),
        (T => T ? h('div', { class: 'sktm', title: '从按下算起（一般攻速）；绿色 = 打中人之后这段时间可以直接接别的技能' },
          h('div', { class: 'b' }, h('i', { class: 'w', style: `width:${T.first / T.end * 100}%` }), h('i', { class: 'h', style: `width:${((T.can || T.end) - T.first) / T.end * 100}%` }), T.can ? h('i', { class: 'c', style: `width:${(T.end - T.can) / T.end * 100}%` }) : null),
          h('div', { class: 'small t' }, h('span', { style: 'color:#b8b0a8' }, `出手 ${T.s(T.first)}`), h('span', { style: 'color:#ff8a7a' }, T.hits > 1 ? `打 ${T.hits} 段` : '打 1 下'), h('span', { style: 'color:#8aff9a' }, T.can ? `${T.s(T.can)} 起能接` : ''), h('span', {}, `全程 ${T.s(T.end)} 秒`))) : null)(skillTiming(sel)),
        !S.passive ? h('div', { class: 'kv' }, h('span', {}, 'MP / 冷却'), h('b', {}, `${skMpText(S)} / ${skCdText(S)}`)) : null,
        cmd && !onTouch() ? h('div', { class: 'kv' }, h('span', {}, '指令'), h('b', { class: 'gold' }, cmd, cmdLocked(sel) ? h('span', { style: 'color:#ff8a8a' }, '（已锁定）') : null)) : null,
        Object.keys(S.pre || {}).length ? h('div', { class: 'kv' }, h('span', {}, '前置技能'), h('b', {}, Object.entries(S.pre).map(([p, l]) => `${SKILLS[p] ? SKILLS[p].name : p} Lv.${l}`).join('、'))) : null,
        cur.length ? h('div', { class: 'sksec' }, h('div', { class: 'small dim' }, `当前 Lv.${lv}`), kv(cur)) : null,
        lv < skillMaxLv(S) ? h('div', { class: 'sksec' }, h('div', { class: 'small dim' }, `下一级 Lv.${lv + 1} · 需要等级 ${skLvReq(S, lv + 1)} · SP ${skCost(S, lv)}`), kv(nxt, '#8aff9a')) : h('div', { class: 'small gold' }, '已达到最高等级'),
      ].filter(Boolean));
      const why = upWhy && upWhy !== '已满级' ? h('div', { class: 'small', style: 'color:#ff9a8a' }, upWhy) : null;
      detail.append(...[skBody,
        h('div', { class: 'skacts' },
          h('button', { class: 'btn' + (upWhy && !skPreOnly(upWhy) ? ' off' : ''), onclick: () => { if (skillUp(sel)) rf(); } }, skPreOnly(upWhy) ? '学前置并学习' : lv ? '升级' : '学习'),
          h('button', { class: 'btn' + (skillDownBlock(sel) ? ' off' : ''), onclick: () => { if (skillDown(sel)) { autoSkillOff(); rf(); } } }, '降级'),
          cmd && !onTouch() ? h('button', { class: 'btn', onclick: () => { toggleCmdLock(sel); rf(); } }, cmdLocked(sel) ? '解锁指令' : '锁定指令') : null,
          S.switchOpt ? h('button', { class: 'btn sksw', onclick: () => { toggleSwitchOpt(sel); rf(); } }, switchBtnText(sel)) : null),
        why].filter(Boolean));
    }
    // 技能栏预览（可以拖进来、点键位设置、右键清空）
    const bar = h('div', { class: 'skbar' }, (onTouch() ? [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13] : [0, 1, 2, 3, 4, 5, 12, 6, 7, 8, 9, 10, 11, 13]).map(i => {   // 两排各 7 格：第 7 格是 s12 / s13；手机上排一行：1~10 = 圆键从里到外，滑 = 滑屏键四个方向
      const id = game.skillBar[i] || null, cell = h('div', { class: 'bs' + (id && id === sel ? ' on' : ''), 'data-slot': i }, id && SKILLS[id] ? h('img', { src: skillIconSrc(id, 48), draggable: 'false' }) : null, h('span', { class: 'k' }, keyName('s' + i)));
      if (typeof dnd !== 'undefined') {
        dnd.target(cell, { accept: p => p.type === 'skill' && SKILLS[p.id] && !SKILLS[p.id].passive, drop: p => { skillBarPut(i, p.id, p.from === 'bar' ? p.slot : undefined); rf(); } });
        if (id) dnd.source(cell, () => ({ type: 'skill', id, from: 'bar', slot: i, onVoid: () => { skillBarClear(i); rf(); } }));
      }
      if (id && SKILLS[id]) this.tipOn(cell, () => skillTipHtml(id));
      cell.addEventListener('click', () => { if (cell._dndJustDropped) return; if (onTouch() && id && id === sel) { skillBarClear(i); sfx.click(); rf(); return; } if (sel && game.skillLv[sel] > 0 && !SKILLS[sel].passive) { skillBarPut(i, sel); sfx.click(); rf(); } });
      cell.addEventListener('contextmenu', ev => { ev.preventDefault(); skillBarClear(i); sfx.click(); rf(); });
      return cell;
    }));
    const reset = () => this.ask({ title: '重置技能', text: '把所有技能降回初始等级，并返还全部 SP？', okText: '重置', danger: true, ok: () => { autoSkillOff(); resetSkills(); rf(); } });
    const body = h('div', { class: 'col skwin' }, tabs,
      evo ? evoPanel(rf) : h('div', { class: 'row skmain' }, list, detail),
      evo ? null : h('div', { class: 'row small dim', style: 'justify-content:space-between' }, h('span', {}, kt('技能栏：拖入技能 / 选中技能后点格子；拖出或右键清空', '选中技能 → 点下面的格子放进去；再点同一格 = 取下')), h('span', { class: 'row', style: 'gap:.4em' }, h('button', { class: 'btn' + (save.data.autoSk ? ' on' : ''), 'data-autosk': 1, style: 'font-size:.9em;padding:.2em .8em', title: '打开后每次升级自动学会新技能、摆进空着的技能栏', onclick: () => { save.data.autoSk = !save.data.autoSk; sfx.click(); autoSkillRun(); save.write(); rf(); } }, '自动学习：' + (save.data.autoSk ? '开' : '关')), h('button', { class: 'btn', 'data-autolearn': 1, style: 'font-size:.9em;padding:.2em .8em;background:linear-gradient(180deg,#c8902a,#7a4a10);border-color:#ffd070', title: '按学习等级从低到高自动升级所有能学的技能（前置会先学）', onclick: () => { if (skillAutoLearn()) rf(); } }, '一键加点'), h('button', { class: 'btn', style: 'font-size:.9em;padding:.2em .8em', onclick: reset }, '重置技能'))),
      evo ? null : bar);
    return this.win('技能', body, { w: 54 });
  },
});
function switchBtnText(id) {   // 长说明用技能自己的 switchLabel；短开关仍是「关闭 / 开启」+ switchOpt
  const S = SKILLS[id]; if (!S) return '';
  const off = !!((save.data && save.data.opts && save.data.opts.swOff) || {})[id];
  if (typeof S.switchLabel === 'function') return S.switchLabel(off);
  return (off ? '开启' : '关闭') + (S.switchOpt || '');
}
function toggleSwitchOpt(id) {   // 官方「可开关」技能（萨亚冰冻、恐惧光环减速）：save.data.opts.swOff[id] = 关
  if (!save.data) return;
  const O = (save.data.opts.swOff = save.data.opts.swOff || {});
  if (O[id]) delete O[id]; else O[id] = true;
  toastMsg(`${SKILLS[id].name}：${switchBtnText(id)}`, '#bfe8ff'); sfx.click(); save.write();
}
function toggleCmdLock(id) {
  if (!save.data) return;
  if (!skCmd(id)) { toastMsg('这个技能没有指令，不需要锁定', '#ffd0a0'); return; }
  const L = (save.data.opts.cmdLock = save.data.opts.cmdLock || {});
  if (L[id]) delete L[id]; else L[id] = true;
  toastMsg(`${SKILLS[id].name}：${L[id] ? '指令已锁定（只能用技能栏释放）' : '指令已解锁'}`, '#bfe8ff'); sfx.click(); save.write();
}
function resetSkills() {
  const { base, job } = skillPages();
  let back = 0;
  for (const id of [...base, ...job]) { const S = SKILLS[id], lv = game.skillLv[id] || 0, m = skMin(id); for (let l = m; l < lv; l++) back += skCost(S, l); if (lv > m) game.skillLv[id] = m; if (!game.skillLv[id] && save.data.evo) delete save.data.evo[id]; }
  game.sp = (game.sp || 0) + back;
  game.skillBar = game.skillBar.map(id => id && game.skillLv[id] ? id : null);
  if (game.player && typeof recalcStats === 'function') recalcStats(game.player);
  save.write(); sfx.buff(); toastMsg(`技能已重置，返还 SP ${fmtNum(back)}`, '#8aff9a');
}
addStyle(`
.skwin{gap:.55em;min-width:0;max-width:100%}
.win:has(.skwin)>.bd{overflow-x:hidden;overflow-y:auto}
.win.compact{width:30em!important}.win.compact .skdetail{display:none}
.sktabs{display:flex;gap:.3em;align-items:flex-end;border-bottom:.1em solid #5a4a36;min-width:0}
.sktab{padding:.35em 1em;border:.1em solid #5a4a36;border-bottom:0;border-radius:.3em .3em 0 0;background:#1a1420;color:#b8a888;cursor:pointer;font-weight:800;font-size:.95em}
.sktab.on{background:linear-gradient(180deg,#5a4020,#2a1c10);color:#ffe8a8}
.sksp{font-size:1.1em;padding-bottom:.2em}
.skmain{align-items:stretch;gap:.8em;min-width:0;max-width:100%}
.sklist2{flex:1.2 1 0;min-width:0;min-height:0;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));grid-auto-rows:minmax(3.7em,auto);gap:.35em;max-height:26em;overflow-x:hidden;overflow-y:auto;align-content:start;padding-right:.2em;scrollbar-width:thin;scrollbar-color:#6a5436 #120e16}
.sklist2::-webkit-scrollbar{width:.55em}.sklist2::-webkit-scrollbar-track{background:#120e16}.sklist2::-webkit-scrollbar-thumb{background:#6a5436;border-radius:.3em}
.ski2{display:flex;gap:.45em;align-items:center;padding:.3em;border:.1em solid #3a3040;border-radius:.25em;background:#16121a;cursor:pointer;min-width:0;min-height:3.7em;box-sizing:border-box;overflow:hidden}
.ski2:hover{border-color:#8a6a3a}.ski2.sel{border-color:#ffd23a;background:#2a2014}.ski2.lock .skic,.ski2.lock .d{opacity:.5}
.ski2 .d{flex:1;min-width:0;line-height:1.3}.ski2 .d b{color:#ffe8a8;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.skic{position:relative;width:2.9em;height:2.9em;flex:none;border:.1em solid #6a5436;border-radius:.2em;overflow:hidden;cursor:grab;touch-action:none}
.skic img{width:100%;height:100%;display:block}.skic.unl img{filter:grayscale(.85) brightness(.7)}
.skic .lock{position:absolute;right:0;top:0;font-size:.55em;padding:0 .2em;background:#a02020;color:#fff;font-weight:900}
.skic .pas{position:absolute;left:0;bottom:0;right:0;font-size:.5em;text-align:center;background:rgba(0,0,0,.7);color:#9fe0ff}
.pm{display:flex;flex-direction:column;gap:.15em;flex:none}.pmb{padding:0 .5em;min-width:1.8em;font-size:1em;line-height:1.3}
.skdetail{flex:0.9 1 22em;width:auto;min-width:0;max-width:46%;display:flex;flex-direction:column;gap:.35em;padding:.5em .6em;border:.1em solid #3a3040;border-radius:.25em;background:#120e16;min-height:16em;max-height:32em;overflow:hidden}
.skbody{flex:1;min-height:0;overflow-x:hidden;overflow-y:auto;display:flex;flex-direction:column;gap:.4em}
.skdetail .skhd{min-width:0;align-items:flex-start}
.skdetail .sknm{font-size:1.12em;color:#ffe070;line-height:1.35}
.skdetail .skic{width:3.4em;height:3.4em}
.skdesc{line-height:1.55}
.sktg{display:flex;flex-wrap:wrap;gap:.28em;margin:.15em 0}.sktg i{font-style:normal;font-weight:800;font-size:.78em;line-height:1.45;padding:0 .5em;border-radius:.25em;color:var(--c);border:.08em solid var(--c);background:color-mix(in srgb,var(--c) 16%,#0c0a0e)}
.sktm .b{display:flex;height:.5em;border-radius:.25em;overflow:hidden;background:#2a2430}.sktm .b i{display:block;height:100%}.sktm .b .w{background:#6a6468}.sktm .b .h{background:linear-gradient(#ff7a6a,#c8302a)}.sktm .b .c{background:linear-gradient(#9affaa,#2a9a4a)}
.sktm .t{display:flex;justify-content:space-between;gap:.4em;margin-top:.2em;white-space:nowrap}
.kv{display:flex;justify-content:space-between;gap:.6em;font-size:.88em;min-width:0}.kv b{color:#ffe8a8;text-align:right;min-width:0;overflow-wrap:anywhere}
.skacts{display:flex;flex-wrap:wrap;gap:.4em;flex:none;align-items:center}
.skacts>.btn{flex:0 0 auto;white-space:nowrap}
.skacts>.sksw{flex:1 1 100%;white-space:normal;height:auto;line-height:1.35;text-align:center;padding:.45em .7em}
.sksec{border-top:.08em solid #3a3040;padding-top:.3em;display:flex;flex-direction:column;gap:.15em}
.skempty{flex:1;padding:2em 1em;text-align:center;line-height:1.7}
.skbar{display:grid;grid-template-columns:repeat(7,3.1em);grid-auto-rows:3.1em;gap:.3em;justify-content:center;padding:.4em;border:.1em solid #3a3040;border-radius:.25em;background:#0e0b12}
.skbar .bs{position:relative;border:.1em solid #5a4a36;border-radius:.2em;background:#16121a;cursor:pointer;overflow:hidden;touch-action:none}
.skbar .bs img{width:100%;height:100%;display:block}.skbar .bs.on{border-color:#ffd23a}
.skbar .bs .k{position:absolute;left:.15em;top:0;font-size:.65em;font-weight:900;color:#fff;text-shadow:0 0 .2em #000,0 0 .2em #000}
`);
