/* Suoni sintetizzati: cannoni, esplosioni, dadi, motori, ambiente */
(function () {
  let ctx = null, master = null, amb = null, on = true, noiseBuf = null;
  let mus = null, musOn = true, musTimer = 0, nextT = 0, step = 0, loops = 0, wantMusic = false;
  try { musOn = localStorage.getItem('fg_music') !== '0'; } catch (e) { }
  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain(); master.gain.value = on ? .8 : 0;
      const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
      master.connect(comp); comp.connect(ctx.destination);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0); let b = 0;
      for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b = (b + .02 * w) / 1.02; d[i] = w * .6 + b * 3; }
      ambient(); setupMusic(); if (wantMusic && musOn) startMusic();
    } catch (e) { ctx = null; }
  }
  function noise(t0, dur, f0, f1, vol, type = 'lowpass', q = .7, dest) {
    const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.playbackRate.value = .7 + Math.random() * .3;
    const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t0); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + .008); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f); f.connect(g); g.connect(dest || master); s.start(t0, Math.random()); s.stop(t0 + dur + .05);
  }
  function tone(t0, dur, f0, f1, vol, type = 'sine', dest) {
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t0); o.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(dest || master); o.start(t0); o.stop(t0 + dur + .05);
  }
  function ambient() {
    // vento lontano e un pedale grave, molto bassi
    const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 380; f.Q.value = .6;
    const lfo = ctx.createOscillator(); lfo.frequency.value = .07; const lg = ctx.createGain(); lg.gain.value = 160; lfo.connect(lg); lg.connect(f.frequency); lfo.start();
    amb = ctx.createGain(); amb.gain.value = .045; s.connect(f); f.connect(amb); amb.connect(master); s.start();
    [55, 82.4].forEach((hz, i) => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz; o.detune.value = i * 7; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 180; const g = ctx.createGain(); g.gain.value = .018; o.connect(lp); lp.connect(g); g.connect(amb); o.start(); });
  }

  // ---------------- colonna sonora di guerra: re minore, 76 bpm, archi in ostinato, corni, tamburi da guerra ----------------
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);
  const S16 = 60 / 76 / 4, E8 = S16 * 2;            // 16 sedicesimi per battuta (4/4)
  const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const note = s => { const r = /^([A-G])(#|b)?(\d)$/.exec(s); return r ? 12 * (+r[3] + 1) + PC[r[1]] + (r[2] === '#' ? 1 : r[2] === 'b' ? -1 : 0) : 0; };
  const chord = s => { const r = /^([A-G])(#|b)?(.*)$/.exec(s), root = PC[r[1]] + (r[2] === '#' ? 1 : r[2] === 'b' ? -1 : 0), q = r[3];
    return { root, iv: q === 'm' ? [0, 3, 7] : q === '7' ? [0, 4, 7, 10] : [0, 4, 7] }; };
  // melodia: "nota:durata" in ottavi (8 per battuta), "|" separa le battute; R = pausa
  const line = str => { const out = []; let pos = 0; str.split(/[\s|]+/).filter(Boolean).forEach(tok => { const [n, d] = tok.split(':'); const len = +d * 2; if (n !== 'R') out.push({ at: pos, len, m: note(n) }); pos += len; }); return out; };
  const SEC = {
    I: { ch: 'Dm Dm Dm A', kind: 'intro', mel: [] },
    A: { ch: 'Dm Dm Bb Bb Gm Gm A A', kind: 'build', mel: line('D4:6 E4:1 F4:1 | A4:8 | Bb4:6 A4:1 G4:1 | F4:8 | G4:4 Bb4:4 | D5:6 C5:2 | C#5:8 | A4:6 R:2') },
    B: { ch: 'Dm Bb F C Gm Bb A A', kind: 'march', mel: line('D5:6 E5:1 F5:1 | A5:6 G5:2 | F5:4 E5:2 D5:2 | E5:8 | D5:4 G5:4 | F5:6 E5:2 | E5:8 | C#5:6 R:2') },
    C: { ch: 'Dm Bb Gm A Dm Bb A A', kind: 'battle', mel: line('A5:6 G5:1 F5:1 | F5:6 E5:1 D5:1 | D5:4 Bb4:4 | C#5:8 | D5:6 E5:1 F5:1 | G5:4 F5:4 | E5:8 | E5:6 R:2') },
    D: { ch: 'Dm Bb Gm A Dm Bb Gm A', kind: 'lament', mel: line('R:8 | D5:4 F5:4 | Bb4:6 A4:2 | A4:8 | R:4 F5:2 E5:2 | D5:6 F5:2 | E5:4 D5:4 | C#5:8') },
  };
  for (const k in SEC) { const s = SEC[k]; s.ch = s.ch.split(' ').map(chord); s.bars = s.ch.length; }
  // introduzione una volta, poi: tensione, avanzata, battaglia, lamento sul campo
  const FORM = [['I', 0], ['A', 0], ['B', 0], ['C', 0], ['D', 0], ['A', 1], ['B', 1], ['C', 1], ['D', 1]];
  const SONG = []; FORM.forEach(([k, v]) => { for (let b = 0; b < SEC[k].bars; b++) SONG.push({ k, b, v }); });
  const LOOP_AT = SEC.I.bars;
  let bus = {}, far = null;
  function setupMusic() {
    mus = ctx.createGain(); mus.gain.value = 0;
    // timbro "grammofono": niente bassi profondi né acuti taglienti, un po' di presenza a metà
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 32;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 9000; lp.Q.value = .5;
    const pk = ctx.createBiquadFilter(); pk.type = 'peaking'; pk.frequency.value = 1400; pk.Q.value = .8; pk.gain.value = 1;
    mus.connect(hp); hp.connect(pk); pk.connect(lp); lp.connect(master);
    // riverbero stereo da sala/piazza d'armi
    const rev = ctx.createConvolver(), sr = ctx.sampleRate, len = sr * 3.2 | 0, ir = ctx.createBuffer(2, len, sr);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lpv = 0; for (let i = 0; i < len; i++) { const pre = i < sr * .018 ? 0 : 1; lpv += ((Math.random() * 2 - 1) - lpv) * (.55 - .4 * i / len); d[i] = lpv * pre * Math.pow(1 - i / len, 2.6); } }
    rev.buffer = ir; const wet = ctx.createGain(); wet.gain.value = .32; mus.connect(rev); rev.connect(wet); wet.connect(lp);
    const mk = (pan, vol, send = 0) => { const g = ctx.createGain(); g.gain.value = vol; let out = g; if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); out = p; } out.connect(mus); if (send) { const s = ctx.createGain(); s.gain.value = send; out.connect(s); s.connect(rev); } return g; };
    bus = { mel: mk(0, 1, .25), mel2: mk(-.2, 1, .2), horn: mk(-.38, 1, .3), tuba: mk(.12, 1), ost: mk(.18, 1, .1), choir: mk(-.1, 1, .5), drum: mk(-.08, 1, .15), str: mk(0, 1, .4), tim: mk(.3, 1, .3) };
    far = ctx.createGain(); far.gain.value = .9; const flp = ctx.createBiquadFilter(); flp.type = 'lowpass'; flp.frequency.value = 380; far.connect(flp); flp.connect(rev); const fd = ctx.createGain(); fd.gain.value = .25; flp.connect(fd); fd.connect(mus);
  }
  function env(g, t, a, peak, sus, rel, end) { g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.linearRampToValueAtTime(sus, t + a + .08); g.gain.setValueAtTime(sus, end); g.gain.linearRampToValueAtTime(.0001, end + rel); }
  // ottone: due seghe stonate di poco, attacco con "scoop" d'intonazione, filtro che si apre, vibrato che arriva dopo
  function brass(t, dur, m, vol, bright, dest, o = {}) {
    const f = hz(m), g = ctx.createGain(), lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 1.1;
    lp.frequency.setValueAtTime(bright * .28, t); lp.frequency.exponentialRampToValueAtTime(bright, t + .045); lp.frequency.exponentialRampToValueAtTime(bright * .55, t + Math.max(.1, dur));
    env(g, t, .025, vol * 1.25, vol, o.rel || .09, t + dur); lp.connect(g); g.connect(dest);
    let vg = null;
    if (dur > .4) { const v = ctx.createOscillator(); v.frequency.value = 5.3 + Math.random() * .6; vg = ctx.createGain(); vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(0, t + .22); vg.gain.linearRampToValueAtTime(o.vib || 9, t + .55); v.connect(vg); v.start(t); v.stop(t + dur + .3); }
    (o.voices || [-7, 6]).forEach((dt, i) => {
      const osc = ctx.createOscillator(); osc.type = i === 2 ? 'square' : 'sawtooth'; osc.frequency.value = f;
      osc.detune.setValueAtTime(dt - (o.scoop ?? 35), t); osc.detune.linearRampToValueAtTime(dt, t + .05);
      if (vg) vg.connect(osc.detune); osc.connect(lp); osc.start(t); osc.stop(t + dur + .3);
    });
  }
  function tuba(t, dur, m, vol) {
    const f = hz(m), g = ctx.createGain(), lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = .9;
    lp.frequency.setValueAtTime(220, t); lp.frequency.exponentialRampToValueAtTime(620, t + .04); lp.frequency.exponentialRampToValueAtTime(260, t + dur);
    env(g, t, .02, vol * 1.3, vol, .07, t + dur); lp.connect(g); g.connect(bus.tuba);
    [['sawtooth', 0], ['sine', 0], ['sine', -1200]].forEach(([ty, dt], i) => { const osc = ctx.createOscillator(); osc.type = ty; osc.frequency.value = f; osc.detune.value = dt; const og = ctx.createGain(); og.gain.value = [1, .9, .35][i]; osc.connect(og); og.connect(lp); osc.start(t); osc.stop(t + dur + .2); });
  }
  // ottavino: triangolo + soffio filtrato
  function strings(t, dur, notes, vol) {
    const g = ctx.createGain(), lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1300; lp.Q.value = .4;
    g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(vol, t + .6); g.gain.setValueAtTime(vol, t + dur - .1); g.gain.linearRampToValueAtTime(.0001, t + dur + .7);
    lp.connect(g); g.connect(bus.str);
    notes.forEach(m => [-11, 9].forEach(dt => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(m); o.detune.value = dt + (Math.random() * 4 - 2); o.connect(lp); o.start(t); o.stop(t + dur + .8); }));
  }
  function snare(t, a) {
    noise(t, .13, 1900, 1400, .17 * a, 'bandpass', .9, bus.drum);
    noise(t, .09, 6500, 4500, .07 * a, 'highpass', .6, bus.drum);
    tone(t, .05, 195, 165, .05 * a, 'triangle', bus.drum);
  }
  function roll(t, n, a0, a1) { for (let k = 0; k < n; k++) snare(t + k * S16 / 2 + (Math.random() - .5) * .006, a0 + (a1 - a0) * k / n); }
  function bassDrum(t, a) { tone(t, .5, 64, 41, .42 * a, 'sine', bus.drum); noise(t, .09, 320, 90, .16 * a, 'lowpass', .7, bus.drum); }
  function cymbal(t, a) { noise(t, 1.5, 9500, 6500, .045 * a, 'highpass', .5, bus.drum); noise(t, .5, 4200, 3000, .03 * a, 'bandpass', 1.5, bus.drum); }
  function timpani(t, m, a) { const f = hz(m); tone(t, 1.5, f * 1.02, f, .3 * a, 'sine', bus.tim); tone(t, .5, f * 2.01, f * 2, .06 * a, 'sine', bus.tim); noise(t, .12, 600, 120, .12 * a, 'lowpass', .7, bus.tim); }
  function artillery(t) { noise(t, 2.8, 700, 35, .5, 'lowpass', .7, far); tone(t, 1.4, 48, 26, .35, 'sine', far); }

  // coro maschile lontano: seghe filtrate su due formanti di "ah"
  function choir(t, dur, notes, vol) {
    const g = ctx.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(vol, t + .9); g.gain.setValueAtTime(vol, t + dur - .2); g.gain.linearRampToValueAtTime(.0001, t + dur + 1);
    g.connect(bus.choir);
    [[650, 6, 1], [1080, 7, .6], [2450, 9, .18]].forEach(([fq, q, a]) => { const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = fq; bp.Q.value = q; const ag = ctx.createGain(); ag.gain.value = a * 3; bp.connect(ag); ag.connect(g);
      notes.forEach(m => [-9, 8].forEach(dt => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(m); o.detune.value = dt; const v = ctx.createOscillator(), vg = ctx.createGain(); v.frequency.value = 4.6 + Math.random(); vg.gain.value = 8; v.connect(vg); vg.connect(o.detune); o.connect(bp); o.start(t); o.stop(t + dur + 1.1); v.start(t); v.stop(t + dur + 1.1); })); });
  }
  // violoncelli e contrabbassi in ostinato: note corte e marcate
  function cello(t, m, vol) {
    const g = ctx.createGain(), lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 1.4;
    lp.frequency.setValueAtTime(1500, t); lp.frequency.exponentialRampToValueAtTime(420, t + .16);
    g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(vol, t + .012); g.gain.exponentialRampToValueAtTime(vol * .35, t + .1); g.gain.linearRampToValueAtTime(.0001, t + S16 * 1.6);
    lp.connect(g); g.connect(bus.ost);
    [[-8, 0], [7, 0], [0, -1200]].forEach(([dt, oc]) => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(m); o.detune.value = dt + oc; o.connect(lp); o.start(t); o.stop(t + S16 * 1.8); });
    noise(t, .03, 2400, 1200, vol * .25, 'bandpass', 2, bus.ost); // attacco dell'arco
  }
  function warDrum(t, a) { tone(t, .9, 95, 46, .55 * a, 'sine', bus.drum); tone(t, .25, 180, 90, .12 * a, 'triangle', bus.drum); noise(t, .22, 900, 120, .28 * a, 'lowpass', .8, bus.drum); }
  function tick(t, a) { noise(t, .025, 5200, 4800, .05 * a, 'bandpass', 8, bus.tim); }
  function swell(t, dur) { // piatto sospeso al contrario: cresce fino al colpo
    const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true; const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 5000;
    const g = ctx.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.09, t + dur); g.gain.linearRampToValueAtTime(.0001, t + dur + .05);
    s.connect(f); f.connect(g); g.connect(bus.drum); s.start(t); s.stop(t + dur + .1);
  }
  const voice = (c, base) => c.iv.slice(0, 3).map(iv => base + ((c.root + iv - base % 12 + 24) % 12));

  function playStep(t, bar, i) {
    const S = SEC[bar.k], b = bar.b, v = bar.v, c = S.ch[b], last = b === S.bars - 1, K = S.kind;
    let root = 36 + c.root; if (root > 43) root -= 12;               // registro grave: C2..G2
    const nextBar = SONG[(SONG.indexOf(bar) + 1) % SONG.length], nextK = nextBar ? SEC[nextBar.k].kind : '';
    // ---- tappeti armonici a inizio battuta
    if (i === 0) {
      const dur = S16 * 16;
      if (K === 'intro') { strings(t, dur, [root, root + 12], .012); if (b % 2 === 0) artillery(t + .4 + Math.random()); }
      if (K === 'build') { strings(t, dur, [root + 12, ...voice(c, 50)], .009 + v * .003); timpani(t, root + 12, .7); }
      if (K === 'march') { strings(t, dur, [root + 12, ...voice(c, 50)], .011); choir(t, dur, voice(c, 50), .006 + v * .002); }
      if (K === 'battle') { choir(t, dur, voice(c, 53), .009); voice(c, 50).forEach((m, k) => brass(t, dur - .15, m, .02, 1100, bus.horn, { scoop: 10, vib: 4 })); brass(t, dur - .2, root + 12, .035, 700, bus.tuba, { scoop: 8 }); brass(t, dur - .2, root, .03, 500, bus.tuba, { scoop: 5 }); }
      if (K === 'lament') { strings(t, dur, [root + 12, ...voice(c, 55)], .008); if (b === 1 || b === 5) artillery(t + 1 + Math.random()); }
    }
    // ---- ostinato degli archi gravi (galoppo "ta-ta-TAM")
    const gallop = [1, 0, .6, .7, 1, 0, .6, .7, 1, 0, .6, .7, 1, 0, .6, .7];
    if ((K === 'build' || K === 'march' || K === 'battle') && gallop[i]) {
      const up = K === 'battle' && (i === 8 || i === 12) ? 7 : (K !== 'build' && i === 12 ? 3 : 0);
      cello(t, root + 12 + up, (K === 'battle' ? .05 : K === 'march' ? .042 : .034) * gallop[i]);
    }
    if (K === 'intro' && b >= 2 && i % 4 === 0) cello(t, root + 12, .02 + b * .006);
    // ---- percussioni
    if (K === 'intro' || K === 'build' || K === 'lament') { if (i % 2 === 0) tick(t, i % 4 === 0 ? 1 : .55); }
    if (K === 'intro') { if (i === 0) warDrum(t, .4 + b * .15); if (b === 3 && i === 8) roll(t, 16, .15, .7); }
    if (K === 'build') { if (i === 0 || (i === 10 && b % 2)) warDrum(t, .6 + v * .2); if (last && i === 8) { roll(t, 16, .2, .9); swell(t, S16 * 8); } }
    if (K === 'march') {
      const sn = [0, 0, .25, 0, 1, 0, .3, .25, 0, .25, .3, 0, 1, 0, .35, .5];
      if (sn[i]) snare(t, sn[i] * (.75 + v * .2));
      if (i === 0 || i === 6 || i === 10) warDrum(t, i === 0 ? 1 : .7);
      if (b === 0 && i === 0) cymbal(t, 1);
      if (last && i === 8) { roll(t, 16, .3, 1.1); swell(t, S16 * 8); }
    }
    if (K === 'battle') {
      if ([0, 3, 6, 8, 10, 12, 14].includes(i)) warDrum(t, i === 0 || i === 8 ? 1.2 : .75);
      if (i === 4 || i === 12) { snare(t, 1); bassDrum(t, .8); }
      if (i === 0 && b % 4 === 0) cymbal(t, 1.4);
      if (i === 0 || i === 8) timpani(t, root + 12, .9);
      if (b % 2 === 1 && i === 14) roll(t, 4, .5, .9);
      if (last && i === 0) { roll(t, 32, .3, .8); }
    }
    if (K === 'lament') { if (i === 0 && b % 2 === 0) timpani(t, root + 12, .45); if (last && i === 4) roll(t, 24, .1, .6); }
    // ---- melodia
    for (const n of S.mel) {
      if (n.at !== b * 16 + i) continue;
      const dur = n.len * S16 * .97;
      if (K === 'build') { brass(t, dur, n.m, .045, 900, bus.mel, { vib: 6, scoop: 12, rel: .4, voices: [-6, 5] }); if (v) brass(t, dur, n.m - 12, .03, 600, bus.mel2, { vib: 4, scoop: 8, rel: .4, voices: [-5, 5] }); }
      if (K === 'march') { brass(t, dur, n.m, .05, 1600 + v * 500, bus.mel, { vib: 8, scoop: 22, rel: .3, voices: [-7, 6, 0] }); brass(t, dur, n.m - 12, .035, 900, bus.mel2, { vib: 5, scoop: 10, rel: .3, voices: [-5, 5] }); }
      if (K === 'battle') { brass(t, dur, n.m, .06, 2600, bus.mel, { vib: 9, scoop: 28, rel: .35, voices: [-8, 7, 0] }); brass(t, dur, n.m - 12, .045, 1400, bus.mel2, { vib: 6, scoop: 15, rel: .35, voices: [-6, 6] }); }
      if (K === 'lament') brass(t, dur, n.m, .045, 1300, bus.mel, { vib: 14, scoop: 30, rel: .6, voices: [-3, 3] });
    }
  }
  function schedule() {
    if (!ctx) return;
    while (nextT < ctx.currentTime + .4) {
      let bi = Math.floor(step / 16); if (bi >= SONG.length) { step = LOOP_AT * 16; bi = LOOP_AT; loops++; }
      try { playStep(nextT, SONG[bi], step % 16); } catch (e) { if (!A.err) console.warn('music', A.err = e); }
      nextT += S16; step++;
    }
  }
  function startMusic() {
    if (!ctx || !mus || musTimer) return;
    nextT = ctx.currentTime + .15; step = loops ? LOOP_AT * 16 : 0;
    mus.gain.cancelScheduledValues(ctx.currentTime); mus.gain.setTargetAtTime(.7, ctx.currentTime, .8);
    musTimer = setInterval(schedule, 80); schedule();
  }
  function stopMusic() {
    if (!ctx || !musTimer) return;
    mus.gain.setTargetAtTime(0, ctx.currentTime, .4);
    clearInterval(musTimer); musTimer = 0; loops = loops || 1;
  }
  const A = {
    init,
    get on() { return on; },
    get musicOn() { return musOn; },
    music(play) { wantMusic = play; if (play && musOn) startMusic(); else stopMusic(); },
    toggleMusic() { musOn = !musOn; try { localStorage.setItem('fg_music', musOn ? '1' : '0'); } catch (e) { } if (musOn && wantMusic) startMusic(); else stopMusic(); return musOn; },
    toggle() { on = !on; if (master) master.gain.setTargetAtTime(on ? .8 : 0, ctx.currentTime, .05); return on; },
    cannon(d = 0) { if (!ctx) return; const t = ctx.currentTime + d; noise(t, .55, 2400, 180, .9); tone(t, .4, 95, 38, .7); noise(t + .02, 1.4, 600, 60, .25); },
    boom(big = false, d = 0) { if (!ctx) return; const t = ctx.currentTime + d; noise(t, big ? 2.4 : 1.4, big ? 1400 : 1800, 50, big ? 1 : .75); tone(t, big ? 1.2 : .7, 70, 25, big ? .9 : .6); noise(t + .05, .25, 5000, 1500, .2, 'highpass'); },
    dice() { if (!ctx) return; const t = ctx.currentTime; for (let i = 0; i < 9; i++) noise(t + i * .055 + Math.random() * .03, .03, 3200 + Math.random() * 2000, 2000, .25, 'bandpass', 4); },
    engine(dur = 1) { if (!ctx) return; const t = ctx.currentTime; noise(t, dur, 260, 120, .3); const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(38, t); o.frequency.linearRampToValueAtTime(52, t + dur * .6); const g = ctx.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.09, t + .15); g.gain.exponentialRampToValueAtTime(.0001, t + dur); const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 220; o.connect(lp); lp.connect(g); g.connect(master); o.start(t); o.stop(t + dur + .1); },
    rifle(d = 0) { if (!ctx) return; const t = ctx.currentTime + d; noise(t, .16, 5200, 900, .5, 'bandpass', .8); noise(t, .5, 900, 120, .12); tone(t, .05, 400, 120, .15, 'triangle'); },
    planes(dur = 5) { if (!ctx) return; const t = ctx.currentTime; [0, 1, 2].forEach(k => { const o = ctx.createOscillator(); o.type = 'sawtooth'; const f0 = 72 + k * 9; o.frequency.setValueAtTime(f0 * 1.06, t); o.frequency.linearRampToValueAtTime(f0 * .93, t + dur);
      const am = ctx.createOscillator(), ag = ctx.createGain(); am.frequency.value = 22 + k * 3; ag.gain.value = .5; am.connect(ag);
      const g = ctx.createGain(), lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.07, t + dur * .45); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
      const vg = ctx.createGain(); vg.gain.value = .5; ag.connect(vg.gain); o.connect(lp); lp.connect(vg); vg.connect(g); g.connect(master); o.start(t); o.stop(t + dur + .1); am.start(t); am.stop(t + dur + .1); }); },
    place() { if (!ctx) return; const t = ctx.currentTime; noise(t, .18, 900, 200, .35); tone(t, .12, 160, 80, .25); },
    click() { if (!ctx) return; const t = ctx.currentTime; tone(t, .06, 900, 600, .08, 'triangle'); },
    horn() { if (!ctx) return; const t = ctx.currentTime; [0, .18, .36].forEach((d, i) => { tone(t + d, .5, [392, 523, 659][i], [392, 523, 659][i] * .99, .09, 'sawtooth'); }); },
    alarm() { if (!ctx) return; const t = ctx.currentTime; tone(t, .25, 520, 520, .08, 'square'); tone(t + .3, .25, 520, 520, .08, 'square'); }
  };
  window.SFX = A;
})();
