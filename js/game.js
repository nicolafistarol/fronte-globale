/* Fronte Globale — regole classiche di conquista (variante italiana: difesa fino a 3 dadi, tris di carte) */
(function () {
  const M = window.MAPDATA;
  const INIT = { 2: 40, 3: 35, 4: 30, 5: 25, 6: 20 };
  const COLORS = [{ n: 'Rosso', c: '#c8372d' }, { n: 'Blu', c: '#2f6fd6' }, { n: 'Verde', c: '#2e9b48' }, { n: 'Giallo', c: '#e2b42a' }, { n: 'Nero', c: '#4a4f57' }, { n: 'Viola', c: '#8a4bc2' }];
  const SYM = ['Fante', 'Cavaliere', 'Cannone', 'Jolly'];
  const OBJ = [
    { k: 'cc', c: ['na', 'af'], d: 'Conquista il Nord America e l\'Africa' },
    { k: 'cc', c: ['na', 'oc'], d: 'Conquista il Nord America e l\'Oceania' },
    { k: 'cc', c: ['as', 'sa'], d: 'Conquista l\'Asia e il Sud America' },
    { k: 'cc', c: ['as', 'af'], d: 'Conquista l\'Asia e l\'Africa' },
    { k: 'cc', c: ['eu', 'sa'], x: 1, d: 'Conquista l\'Europa, il Sud America e un terzo continente a scelta' },
    { k: 'cc', c: ['eu', 'oc'], x: 1, d: 'Conquista l\'Europa, l\'Oceania e un terzo continente a scelta' },
    { k: 'n', n: 27, d: 'Conquista 27 territori' },
    { k: 'n2', n: 20, d: 'Occupa 20 territori con almeno 2 armate ciascuno' }];
  const sym = c => c < 0 ? 3 : c % 3;
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0;[a[i], a[j]] = [a[j], a[i]]; } return a; };
  const roll = n => Array.from({ length: n }, () => 1 + (Math.random() * 6 | 0)).sort((a, b) => b - a);
  const adj = (a, b) => M.TERR[a].adj.includes(b);
  const pname = (S, p) => S.players[p].name;

  function ev(S, o) { o.s = ++S.seq; S.ev.push(o); if (S.ev.length > 40) S.ev.shift(); }
  function log(S, t) { S.log.push(t); if (S.log.length > 40) S.log.shift(); }
  function owned(S, p) { let c = 0; for (const o of S.own) if (o === p) c++; return c; }
  function contsOf(S, p) { return M.CONTS.filter(c => c.t.every(t => S.own[t] === p)); }
  function reinf(S, p) { return Math.max(3, Math.floor(owned(S, p) / 3)) + contsOf(S, p).reduce((s, c) => s + c.b, 0); }
  function tradeVal(cs) {
    if (cs.length !== 3) return 0;
    const s = cs.map(sym), j = s.filter(x => x === 3).length, o = s.filter(x => x !== 3);
    if (j > 1) return 0;
    if (j === 1) return o[0] === o[1] ? 12 : 0;
    if (s[0] === s[1] && s[1] === s[2]) return [6, 8, 4][s[0]];
    if (new Set(s).size === 3) return 10;
    return 0;
  }
  function bestTrade(cards) {
    let best = null;
    for (let a = 0; a < cards.length; a++) for (let b = a + 1; b < cards.length; b++) for (let c = b + 1; c < cards.length; c++) {
      const set = [cards[a], cards[b], cards[c]], v = tradeVal(set); if (v && (!best || v > best.v)) best = { v, set };
    }
    return best;
  }
  function objDone(S, p) {
    const o = OBJ[S.players[p].obj]; if (!o) return false;
    if (o.k === 'n') return owned(S, p) >= o.n;
    if (o.k === 'n2') return S.own.filter((w, t) => w === p && S.arm[t] >= 2).length >= o.n;
    const full = contsOf(S, p).map(c => c.k);
    if (!o.c.every(k => full.includes(k))) return false;
    return o.x ? full.length >= o.c.length + 1 : true;
  }
  function checkWin(S, p) {
    if (S.status !== 'play') return;
    const alive = S.players.filter(q => q.alive).length;
    if (alive === 1 || owned(S, p) === M.N || (S.mode === 'obj' && S.phase !== 'setup' && objDone(S, p))) {
      if (S.pend) { const { f, t, max } = S.pend; S.arm[f] -= max; S.arm[t] += max; ev(S, { k: 'mv', f, t, n: max, p, c: 1 }); S.pend = null; }
      S.win = p; S.status = 'over'; S.phase = 'over';
      log(S, `${pname(S, p)} vince la partita!`); ev(S, { k: 'win', p });
    }
  }
  function beginTurn(S, p) {
    S.cur = p; S.phase = 'reinforce'; S.pool = reinf(S, p); S.conq = false; S.pend = null;
    ev(S, { k: 'turn', p }); log(S, `Turno ${S.turn}: ${pname(S, p)} riceve ${S.pool} armate.`);
  }
  function nextAlive(S, p) { const n = S.players.length; for (let k = 1; k <= n; k++) { const q = (p + k) % n; if (S.players[q].alive) return q; } return p; }
  function endTurn(S) {
    const p = S.cur;
    if (S.conq) {
      if (!S.deck.length) { S.deck = shuffle(S.disc); S.disc = []; }
      if (S.deck.length) { S.players[p].cards.push(S.deck.pop()); log(S, `${pname(S, p)} pesca una carta territorio.`); }
    }
    const q = nextAlive(S, p); if (q <= p) S.turn++;
    beginTurn(S, q);
  }

  function lobby(uid, name) {
    return { v: 1, seq: 0, status: 'lobby', host: uid, mode: 'world', quick: false, def2: false, hard: true, players: [{ name, color: 0, uid, bot: false }], ev: [], log: [] };
  }
  function start(S) {
    const n = S.players.length, N = M.N;
    S.players.forEach(p => { p.alive = true; p.cards = []; p.obj = null; });
    const order = shuffle([...Array(N).keys()]), first = Math.random() * n | 0;
    S.own = Array(N); S.arm = Array(N).fill(1);
    order.forEach((t, i) => S.own[t] = (first + i) % n);
    const init = INIT[n] || 20;
    S.left = S.players.map((_, i) => init - owned(S, i));
    S.deck = shuffle([...Array(N).keys(), -1, -2]); S.disc = [];
    if (S.mode === 'obj') { const o = shuffle(OBJ.map((_, i) => i)); S.players.forEach((p, i) => p.obj = o[i % o.length]); }
    Object.assign(S, { first, cur: first, turn: 1, status: 'play', phase: 'setup', step: 0, pool: 0, conq: false, pend: null, win: null, ev: [], log: [], seq: S.seq || 0 });
    log(S, 'La campagna ha inizio: territori assegnati a sorte.');
    if (S.quick) {
      S.players.forEach((_, i) => { while (S.left[i] > 0) { const t = botPlaceTarget(S, i); S.arm[t]++; S.left[i]--; } });
      log(S, 'Schieramento rapido completato.');
      beginTurn(S, first);
    } else { ev(S, { k: 'turn', p: first }); log(S, `Schieramento: ${pname(S, first)} inizia, 3 armate per volta.`); }
  }

  // azione -> errore (stringa) oppure null
  function apply(S, a) {
    if (S.status !== 'play') return 'La partita non è in corso';
    const p = S.cur, n = S.players.length;
    switch (a.t) {
      case 'sp': {
        if (S.phase !== 'setup') return 'Fase errata';
        if (S.own[a.x] !== p) return 'Scegli un tuo territorio';
        S.arm[a.x]++; S.left[p]--; S.step++; ev(S, { k: 'pl', x: a.x, n: 1, p });
        if (S.step >= 3 || S.left[p] <= 0) {
          S.step = 0; let q = -1;
          for (let k = 1; k <= n; k++) { const c = (p + k) % n; if (S.left[c] > 0) { q = c; break; } }
          if (q < 0) { log(S, 'Schieramento completato. Si combatte!'); beginTurn(S, S.first); }
          else { S.cur = q; ev(S, { k: 'turn', p: q, setup: 1 }); }
        }
        return null;
      }
      case 'pl': {
        if (S.phase !== 'reinforce') return 'Fase errata';
        if (S.own[a.x] !== p) return 'Scegli un tuo territorio';
        const k = Math.max(1, Math.min(S.pool, a.n | 0)); if (!S.pool) return 'Nessuna armata da piazzare';
        S.arm[a.x] += k; S.pool -= k; ev(S, { k: 'pl', x: a.x, n: k, p }); checkWin(S, p); return null;
      }
      case 'tr': {
        if (S.phase !== 'reinforce') return 'Le carte si giocano nella fase rinforzi';
        const hand = S.players[p].cards.slice(), set = a.c || [];
        for (const c of set) { const i = hand.indexOf(c); if (i < 0) return 'Carta non valida'; hand.splice(i, 1); }
        const v = tradeVal(set); if (!v) return 'Combinazione non valida';
        const bonus = set.filter(c => c >= 0 && S.own[c] === p).length * 2;
        S.players[p].cards = hand; S.disc.push(...set); S.pool += v + bonus;
        log(S, `${pname(S, p)} gioca un tris: +${v + bonus} armate.`); ev(S, { k: 'tr', p, v: v + bonus }); return null;
      }
      case 'go': {
        if (S.phase !== 'reinforce') return 'Fase errata';
        if (S.pool > 0) return 'Piazza prima tutte le armate';
        S.phase = 'attack'; ev(S, { k: 'ph', p }); return null;
      }
      case 'at': {
        if (S.phase !== 'attack') return 'Non è la fase di attacco';
        const f = a.f, t = a.to;
        if (S.own[f] !== p || S.own[t] === p) return 'Attacco non valido';
        if (!adj(f, t)) return 'I territori non confinano';
        if (S.arm[f] < 2) return 'Servono almeno 2 armate per attaccare';
        const d = Math.max(1, Math.min(3, S.arm[f] - 1, a.d | 0 || 3)), dp = S.own[t];
        const ad = roll(d), dd = roll(Math.min(S.def2 ? 2 : 3, S.arm[t]));
        let la = 0, ld = 0;
        for (let i = 0; i < Math.min(ad.length, dd.length); i++) ad[i] > dd[i] ? ld++ : la++;
        S.arm[f] -= la; S.arm[t] -= ld;
        const c = S.arm[t] === 0;
        if (c) {
          S.own[t] = p; S.conq = true; const mx = S.arm[f] - 1;
          S.pend = { f, t, min: Math.min(d, mx), max: mx }; S.phase = 'move';
        }
        ev(S, { k: 'at', f, t, a: ad, d: dd, la, ld, c, p, dp, fa: S.arm[f], ta: S.arm[t] });
        log(S, `${pname(S, p)} attacca ${M.TERR[t].n} da ${M.TERR[f].n}: ${ad.join('-')} contro ${dd.join('-')}` + (c ? ' — conquistato!' : ''));
        if (c && owned(S, dp) === 0) {
          S.players[dp].alive = false; S.players[p].cards.push(...S.players[dp].cards); S.players[dp].cards = [];
          log(S, `${pname(S, dp)} è stato eliminato da ${pname(S, p)}.`); ev(S, { k: 'elim', p: dp, by: p });
        }
        checkWin(S, p); return null;
      }
      case 'mv': {
        if (S.phase !== 'move' || !S.pend) return 'Nessuno spostamento in sospeso';
        const { f, t, min, max } = S.pend, k = Math.max(min, Math.min(max, a.n | 0));
        S.arm[f] -= k; S.arm[t] += k; S.pend = null; S.phase = 'attack';
        ev(S, { k: 'mv', f, t, n: k, p, c: 1 }); checkWin(S, p); return null;
      }
      case 'ea': {
        if (S.phase !== 'attack') return 'Fase errata';
        S.phase = 'fortify'; ev(S, { k: 'ph', p }); return null;
      }
      case 'fo': {
        if (S.phase !== 'fortify' && S.phase !== 'attack') return 'Fase errata';
        const f = a.f, t = a.to, k = a.n | 0;
        if (S.own[f] !== p || S.own[t] !== p || !adj(f, t)) return 'Sposta tra due tuoi territori confinanti';
        if (k < 1 || k > S.arm[f] - 1) return 'Numero di armate non valido';
        S.arm[f] -= k; S.arm[t] += k; ev(S, { k: 'mv', f, t, n: k, p });
        log(S, `${pname(S, p)} sposta ${k} armate in ${M.TERR[t].n}.`);
        checkWin(S, p); if (S.status === 'play') endTurn(S); return null;
      }
      case 'et': {
        if (S.phase !== 'attack' && S.phase !== 'fortify') return 'Completa prima i rinforzi';
        endTurn(S); return null;
      }
    }
    return 'Azione sconosciuta';
  }

  // ---------------- intelligenza dei bot ----------------
  function enemyAdj(S, t) { return M.TERR[t].adj.filter(b => S.own[b] !== S.own[t]); }
  function contShare(S, p, ci) { const c = M.CONTS[ci]; return c.t.filter(t => S.own[t] === p).length / c.t.length; }
  function botPlaceTarget(S, p) {
    let best = -1, bs = -1e9;
    S.own.forEach((o, t) => {
      if (o !== p) return;
      const en = enemyAdj(S, t); if (!en.length) return;
      const threat = en.reduce((s, b) => s + S.arm[b], 0);
      const sc = contShare(S, p, M.contOf(t)) * 12 + Math.min(threat, 12) * .6 - S.arm[t] * .35 + Math.random() * 2;
      if (sc > bs) { bs = sc; best = t; }
    });
    if (best < 0) best = S.own.indexOf(p);
    return best;
  }
  function botAttack(S, p) {
    let best = null, bs = 0;
    S.own.forEach((o, f) => {
      if (o !== p || S.arm[f] < 2) return;
      for (const t of enemyAdj(S, f)) {
        const A = S.arm[f], D = S.arm[t];
        if (A < 3 && D > 1) continue;
        const ratio = (A - 1) / D; if (ratio < 1.15 && !(A >= 4 && A - 1 > D)) continue;
        const ci = M.contOf(t), share = contShare(S, p, ci);
        const sc = ratio * 3 + share * 4 + (owned(S, S.own[t]) <= 2 ? 4 : 0) + Math.random();
        if (sc > bs) { bs = sc; best = { t: 'at', f, to: t, d: Math.min(3, A - 1) }; }
      }
    });
    return best;
  }
  // ---------------- bot difficili ----------------
  // probabilità esatte dei lanci: OUT[a][d] = [[perdite attacco, perdite difesa, prob], ...]
  const OUT = (() => {
    const o = [];
    for (let a = 1; a <= 3; a++) { o[a] = []; for (let d = 1; d <= 3; d++) {
      const cnt = {}, tot = Math.pow(6, a + d);
      for (let x = 0; x < tot; x++) {
        let v = x; const A = [], D = [];
        for (let i = 0; i < a; i++) { A.push(v % 6); v = v / 6 | 0; }
        for (let i = 0; i < d; i++) { D.push(v % 6); v = v / 6 | 0; }
        A.sort((p, q) => q - p); D.sort((p, q) => q - p);
        let la = 0, ld = 0; for (let i = 0; i < Math.min(a, d); i++) A[i] > D[i] ? ld++ : la++;
        cnt[la + ',' + ld] = (cnt[la + ',' + ld] || 0) + 1;
      }
      o[a][d] = Object.entries(cnt).map(([k, c]) => { const [la, ld] = k.split(',').map(Number); return [la, ld, c / tot]; });
    } }
    return o;
  })();
  const WP = { 2: new Map(), 3: new Map() };
  // probabilità che A armate all'attacco conquistino un territorio difeso da D
  function winP(A, D, dm) {
    A = Math.min(A, 60); D = Math.min(D, 60);
    if (D <= 0) return 1; if (A <= 0) return 0;
    const memo = WP[dm], key = A * 100 + D;
    if (memo.has(key)) return memo.get(key);
    let r = 0;
    for (const [la, ld, pr] of OUT[Math.min(3, A)][Math.min(dm, D)]) r += pr * winP(A - la, D - ld, dm);
    memo.set(key, r); return r;
  }
  function strength(S, q) {
    let t = 0, a = 0; S.own.forEach((o, i) => { if (o === q) { t++; a += S.arm[i]; } });
    return t + a * .35 + contsOf(S, q).reduce((s, c) => s + c.b, 0) * 3;
  }
  function leaderOf(S, p) {
    const al = S.players.map((q, i) => q.alive ? i : -1).filter(i => i >= 0);
    if (al.length < 3) return al.find(i => i !== p) ?? -1;
    const st = al.map(i => [i, strength(S, i)]).sort((x, y) => y[1] - x[1]);
    const [top, s1] = st[0], s2 = st[1][1];
    return top !== p && s1 > s2 * 1.2 ? top : -1;
  }
  function goalConts(S, p) {
    const sc = M.CONTS.map((c, ci) => {
      let mine = 0, en = 0, my = 0; for (const t of c.t) { if (S.own[t] === p) { mine++; my += S.arm[t]; } else en += S.arm[t]; }
      return [ci, mine / c.t.length * 10 + c.b * .6 - c.t.length * .35 - Math.max(0, en - my) * .12];
    }).sort((x, y) => y[1] - x[1]).map(x => x[0]);
    const o = S.mode === 'obj' ? OBJ[S.players[p].obj] : null;
    const g = new Set();
    if (o && o.k === 'cc') {
      o.c.forEach(k => g.add(M.CONTS.findIndex(c => c.k === k)));
      if (o.x) { const x = sc.find(ci => !g.has(ci)); g.add(x); }
    } else { g.add(sc[0]); g.add(sc[1]); }
    M.CONTS.forEach((c, ci) => { if (c.t.every(t => S.own[t] === p)) g.add(ci); });
    return g;
  }
  function hardCtx(S, p) { return { p, g: goalConts(S, p), lead: leaderOf(S, p), dm: S.def2 ? 2 : 3, obj: S.mode === 'obj' ? OBJ[S.players[p].obj] : null }; }
  function targetVal(S, C, t) {
    const ci = M.contOf(t), c = M.CONTS[ci], dp = S.own[t];
    let v = 1;
    if (C.g.has(ci)) {
      v += 3;
      if (c.t.every(x => x === t || S.own[x] === C.p)) v += 5 + c.b;
    }
    if (c.t.every(x => S.own[x] === dp)) v += 3 + c.b + (dp === C.lead ? 3 : 0);
    if (dp === C.lead) v += 2;
    const left = owned(S, dp);
    if (left === 1) v += 6 + S.players[dp].cards.length * 1.5; else if (left === 2) v += 1.5;
    if (!S.conq) v += 2.5;
    if (C.obj && C.obj.k !== 'cc') v += 1;
    return v;
  }
  function hardAttack(S, p) {
    const C = hardCtx(S, p); let best = null, bs = 0;
    S.own.forEach((o, f) => {
      if (o !== p || S.arm[f] < 2) return;
      for (const t of enemyAdj(S, f)) {
        const A = S.arm[f] - 1, P = winP(A, S.arm[t], C.dm), v = targetVal(S, C, t);
        const th = v >= 9 ? .45 : v >= 6 ? .6 : .72;
        if (P < th) continue;
        const sc = P * v - (1 - P) * 2 - S.arm[t] * .05;
        if (sc > bs) { bs = sc; best = { t: 'at', f, to: t, d: Math.min(3, A) }; }
      }
    });
    return best;
  }
  function threatOn(S, t) { let m = 0, s = 0; for (const b of enemyAdj(S, t)) { m = Math.max(m, S.arm[b]); s += S.arm[b]; } return m + (s - m) * .3; }
  function hardPlace(S, p, pool) {
    const C = hardCtx(S, p);
    // 1) difendi i continenti interi
    let dt = -1, dn = 0, ds = 0;
    M.CONTS.forEach(c => {
      if (!c.t.every(t => S.own[t] === p)) return;
      for (const t of c.t) {
        const need = Math.ceil(threatOn(S, t) * 1.1) + 1 - S.arm[t];
        if (need > 0 && need * c.b > ds) { ds = need * c.b; dt = t; dn = need; }
      }
    });
    if (dt >= 0 && pool > 1) return { x: dt, n: Math.max(1, Math.min(dn, Math.ceil(pool * .6))) };
    // obiettivo "20 territori con 2 armate"
    if (C.obj && C.obj.k === 'n2' && owned(S, p) >= C.obj.n) {
      const one = S.own.map((o, t) => o === p && S.arm[t] < 2 ? t : -1).filter(t => t >= 0);
      if (one.length && S.own.filter((o, t) => o === p && S.arm[t] >= 2).length < C.obj.n) return { x: one[0], n: 1 };
    }
    // 2) prepara l'attacco migliore: tutte le armate in un punto
    let bt = -1, bs = -1e9;
    S.own.forEach((o, f) => {
      if (o !== p) return;
      const en = enemyAdj(S, f); if (!en.length) return;
      let s = 0;
      for (const t of en) s = Math.max(s, targetVal(S, C, t) * winP(S.arm[f] - 1 + pool, S.arm[t], C.dm) - S.arm[t] * .05);
      if (C.g.has(M.contOf(f))) s += 1;
      s += Math.min(threatOn(S, f), 10) * .05 + Math.random() * .3;
      if (s > bs) { bs = s; bt = f; }
    });
    if (bt < 0) bt = S.own.indexOf(p);
    return { x: bt, n: pool };
  }
  function hardMove(S, p) {
    const { f, t, min, max } = S.pend;
    const tf = threatOn(S, f), tt = threatOn(S, t);
    if (!enemyAdj(S, f).length) return max;
    if (!enemyAdj(S, t).length) return min;
    const keep = Math.min(max - min, Math.ceil(tf * (tf > tt ? .9 : .5)));
    return Math.max(min, max - keep);
  }
  function hardFortify(S, p) {
    // distanza dal fronte passando per i propri territori
    const dist = S.own.map((o, t) => o === p && enemyAdj(S, t).length ? 0 : Infinity), q = dist.map((d, t) => d === 0 ? t : -1).filter(t => t >= 0);
    while (q.length) { const t = q.shift(); for (const b of M.TERR[t].adj) if (S.own[b] === p && dist[b] > dist[t] + 1) { dist[b] = dist[t] + 1; q.push(b); } }
    let best = null, bs = 0;
    S.own.forEach((o, f) => {
      if (o !== p || S.arm[f] < 2) return;
      for (const t of M.TERR[f].adj) {
        if (S.own[t] !== p) continue;
        if (dist[f] > 0 && dist[t] < dist[f]) {
          const sc = S.arm[f] - 1 + 3; if (sc > bs) { bs = sc; best = { t: 'fo', f, to: t, n: S.arm[f] - 1 }; }
        } else if (dist[f] === 0 && dist[t] === 0) {
          const spare = S.arm[f] - 1 - Math.ceil(threatOn(S, f) * .8), need = Math.ceil(threatOn(S, t)) + 1 - S.arm[t];
          if (spare > 0 && need > 0) { const n = Math.min(spare, need), sc = n * .8; if (sc > bs) { bs = sc; best = { t: 'fo', f, to: t, n }; } }
        }
      }
    });
    return best || { t: 'et' };
  }
  function hardAct(S, budget) {
    const p = S.cur, pl = S.players[p];
    switch (S.phase) {
      case 'setup': return { t: 'sp', x: hardPlace(S, p, 3).x };
      case 'reinforce': {
        const tr = pl.cards.length >= 3 && bestTrade(pl.cards);
        if (tr) return { t: 'tr', c: tr.set };
        if (S.pool > 0) { const r = hardPlace(S, p, S.pool); return { t: 'pl', x: r.x, n: r.n }; }
        return { t: 'go' };
      }
      case 'move': return { t: 'mv', n: hardMove(S, p) };
      case 'attack': {
        if (budget > 0) { const a = hardAttack(S, p); if (a) return a; }
        return { t: 'ea' };
      }
      case 'fortify': return hardFortify(S, p);
    }
    return null;
  }

  function botAct(S, budget) {
    if (S.hard) return hardAct(S, budget);
    const p = S.cur, pl = S.players[p];
    switch (S.phase) {
      case 'setup': return { t: 'sp', x: botPlaceTarget(S, p) };
      case 'reinforce': {
        const tr = pl.cards.length >= 3 && bestTrade(pl.cards);
        if (tr && (pl.cards.length >= 4 || tr.v >= 8)) return { t: 'tr', c: tr.set };
        if (S.pool > 0) { const x = botPlaceTarget(S, p); return { t: 'pl', x, n: Math.random() < .6 ? S.pool : Math.ceil(S.pool / 2) }; }
        return { t: 'go' };
      }
      case 'move': {
        const { f, min, max } = S.pend; const keepFront = enemyAdj(S, f).length > 0;
        return { t: 'mv', n: keepFront ? Math.max(min, Math.ceil(max * .65)) : max };
      }
      case 'attack': {
        if (budget > 0) { const a = botAttack(S, p); if (a) return a; }
        return { t: 'ea' };
      }
      case 'fortify': {
        let best = null, bs = 0;
        S.own.forEach((o, f) => {
          if (o !== p || S.arm[f] < 2 || enemyAdj(S, f).length) return;
          for (const t of M.TERR[f].adj) if (S.own[t] === p) {
            const sc = (S.arm[f] - 1) * (enemyAdj(S, t).length ? 2 : .5);
            if (sc > bs) { bs = sc; best = { t: 'fo', f, to: t, n: S.arm[f] - 1 }; }
          }
        });
        return best || { t: 'et' };
      }
    }
    return null;
  }

  window.GAME = { COLORS, SYM, OBJ, sym, lobby, start, apply, botAct, reinf, tradeVal, bestTrade, owned, objDone, adj, contsOf };
})();
