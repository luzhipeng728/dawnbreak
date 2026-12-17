/* =====================================================================
   07b. 叫声和环境声（docs/SOUND.md）：真实录音，放在 world 包里（engine/audio.js 的 sfxBank），进城 / 进图时在后台下
   - vox.cry(嗓子, 状态, 参数)：怪的叫声。状态 a 发现你 / s 出招 / h 挨打 / d 倒下，对应录音名 嗓子_状态；体型越大放得越慢越低
   - amb：地图环境声（滴水、鸟叫、火星、蒸汽……），隔几秒响一下，不做持续的底噪。不放低语、吟唱、心跳、呜呜的风——那些听着像闹鬼
   音量走设置里的“怪物和环境音量”（uiPref voice），在音效总线旁边单开一条，怪叫再多也不会盖过打击声
   ===================================================================== */
const vox = {
  n: 0, voices: 0, stats: {},
  get out() { if (!this.bus || this.bus.context !== sfx.ctx) this.bus = sfx.g(uiPref('voice') ?? 0.7, sfx.master); return this.bus; },
  setVol(v) { if (this.bus) this.bus.gain.value = v; },
  // fam 嗓子，st 状态 a/s/h/d；pitch 音高倍率（体型越大越低；录音变速太多会失真，收窄到 0.75~1.35），pan -1~1，gain，at 晚多少秒，max 同时最多几声
  cry(fam, st, { pitch = 1, pan = 0, gain = 1, at = 0, max = 8 } = {}) {
    const name = fam + '_' + st; if (!sfxBank.def[name]) return false; this.n++; this.stats[fam + '.' + st] = (this.stats[fam + '.' + st] || 0) + 1;
    if (uiPref('voice') <= 0 || !sfx.ok) return false;
    return sfx.smp(name, gain, { rate: clamp(Math.pow(pitch, 0.6), 0.75, 1.35), jit: 0.05, gap: 0, pan, delay: at, dest: this.out, live: this, max }) > 0;
  },
};
// 地图主题 → 环境声。每个名字对应录音 amb_名字
const AMB_OF = {
  forest: ['bird', 'leaves', 'bird'], forestDark: ['cricket', 'leaves', 'frog'], frozenWoods: ['icecrack', 'leaves', 'creak'], ruins: ['thunder', 'rock', 'leaves'], ruinsPoison: ['gurgle', 'frog', 'drip'], ruinsDark: ['thunder', 'drip', 'rock'], camp: ['crackle', 'cricket', 'crackle'], campFire: ['crackle', 'crackle', 'rumble'],
  skyTower: ['chain', 'bell', 'bird'], skyHall: ['chain', 'clang', 'creak'], skyDark: ['chain', 'creak', 'rock'], skyPalace: ['bell', 'bird'],
  bhTemple: ['wave', 'bell', 'gull'], bhJungle: ['bird', 'frog', 'leaves'], bhPurgatory: ['lava', 'crackle', 'rock'], bhDay: ['wave', 'bird', 'gull'], bhSpine: ['gurgle', 'rumble', 'wave'], bhForbidden: ['bell', 'rock', 'drip'],
  deCave: ['drip', 'drip', 'rat'], deTomb: ['drip', 'rock', 'creak'], deLava: ['lava', 'rumble', 'crackle'], deGate: ['chain', 'rock', 'creak'], deNeipera: ['gurgle', 'drip', 'bell'],
  snCave: ['drip', 'icecrack', 'rock'], snRidge: ['icecrack', 'rock', 'leaves'], snRuins: ['icecrack', 'rock', 'creak'], snPalace: ['icecrack', 'bell', 'chain'], snNest: ['icecrack', 'rumble', 'rock'], snDojoBoss: ['icecrack', 'crackle'], snLikBoss: ['icecrack', 'rumble'],
  nmTown: ['rat', 'creak', 'cricket'], nmHamelin: ['rat', 'rat', 'creak'], nmTownHall: ['rat', 'creak'], nmPiperStage: ['rat', 'tock'], gtOut: ['cannon', 'gunfire', 'rock'], gtGate: ['cannon', 'gunfire', 'clang'], gtOutBoss: ['cannon', 'crackle'], gtGateBoss: ['cannon', 'gunfire'], gtSouthBoss: ['cannon', 'clang'],
  bmLab: ['beep', 'machine', 'buzz'], wcCave: ['drip', 'rock', 'gurgle'], trPort: ['wave', 'gull'], trDeck: ['rail', 'wave', 'gull'], trCar: ['rail', 'rail', 'steam'], trHeis: ['rail', 'steam', 'bell'], trArden: ['cannon', 'rail', 'gunfire'],
  tgFire: ['crackle', 'tock', 'lava'], tgPlague: ['gurgle', 'tock', 'rat'], tgDesert: ['tock', 'rock', 'creak'], tgHoly: ['cannon', 'bell', 'tock'], tgRift: ['tock', 'buzz', 'rock'],
  siroLaw: ['bell', 'chain', 'rock'], siroWit: ['tock', 'chain', 'drip'], siroPain: ['chain', 'drip', 'clang'], siroCoffin: ['rock', 'creak', 'drip'], siroRaidMirror: ['icecrack', 'tock'], siroRaidCoffin: ['rock', 'chain'], siroRaidGate: ['chain', 'bell'],
  raidAnFog: ['clang', 'wave', 'steam'], raidAnVolcano: ['lava', 'rumble', 'crackle'], raidAnHeart: ['gurgle', 'rumble', 'drip'], anRaidHull: ['clang', 'wave'], anRaidMagma: ['lava', 'rumble'], anRaidFlesh: ['gurgle', 'drip'],
  pwKore: ['steam', 'clang', 'steam'], pwFurtz: ['machine', 'clang', 'crackle'], pwTrombe: ['buzz', 'buzz', 'machine'], pwGrandine: ['machine', 'beep', 'buzz'],
  ozmaRuin: ['rock', 'rumble', 'crackle'], ozmaDespair: ['bell', 'rock', 'drip'], ozmaTerror: ['rumble', 'chain', 'rock'], ozmaElerinon: ['bell', 'crackle', 'chain'],
};
const amb = {
  t: 3, last: null, n: 0,
  tick(dt, theme) {
    if ((this.t -= dt) > 0) return; this.t = frnd(3.5, 8);
    const L = AMB_OF[theme] || (theme && theme.startsWith('abyss') ? ['rumble', 'rock', 'chain'] : null); if (!L) return;
    let k = L[Math.floor(Math.random() * L.length)]; if (k === this.last) k = L[(L.indexOf(k) + 1) % L.length]; this.last = k; this.n++; this.play(k, frnd(-0.8, 0.8));
  },
  play(k, pan = 0) { if (uiPref('voice') > 0 && sfx.ok) sfx.smp('amb_' + k, 1, { pan, dest: vox.out, live: vox, max: 6 }); },
};
