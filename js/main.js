/* Fronte Globale — interfaccia, partite locali, partite online (db condiviso) */
{
  const M = MAPDATA, Gm = GAME, $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = { get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } } };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const PH = { setup: 'Schieramento iniziale', reinforce: 'Rinforzi', attack: 'Attacco', move: 'Avanzata', fortify: 'Spostamento strategico', over: 'Partita conclusa' };

  let S = null, mode = null, lastSeq = 0, queue = [], pumping = false;
  let sel = -1, tgt = -1, hover = -1, diceN = 3, placeAmt = 1, blitz = false;
  let cine = store.get('fg_cine', true), fastBots = true, botTimer = 0, botKey = '', botBudget = 0;
  const NET = { ok: false, db: null, me: null, ref: null, unsub: null, code: null, writing: false, pending: null };

  // ---------------- caricamento ----------------
  const prog = (p, t) => { $('ldBar').style.width = (p * 100) + '%'; if (t) $('ldTxt').textContent = t + '…'; };
  async function boot() {
    if (!window.THREE) { prog(0, 'Impossibile caricare il motore grafico. Controlla la connessione e ricarica'); return; }
    if (!window.__WORLD) { prog(0, 'Impossibile caricare la mappa del mondo. Controlla la connessione e ricarica'); return; }
    let B;
    try { B = await M.build(window.__WORLD.features, prog); } catch (e) { console.error(e); prog(0, 'Errore nella costruzione della mappa'); return; }
    SCENE.init($('gl'), B, $('labels'));
    SCENE.hooks = { click: onClick, hover: onHover, dice: showDice, dragFrom, dragTo, cont: (ci, p) => { const pl = S && S.players[p]; if (pl) banner(window.MAPDATA.CONTS[ci].n + ' conquistata', pl.name + ' controlla il continente: +' + window.MAPDATA.CONTS[ci].b + ' armate a turno', Gm.COLORS[pl.color].c, 2600); } };
    SCENE.setPalette(Gm.COLORS.map(c => c.c));
    SCENE.sync(null); SCENE.setMenu(true);
    prog(1, 'Pronto');
    $('loading').style.opacity = 0; setTimeout(() => $('loading').remove(), 900);
    setupTools(); SFX.music(true);
    initNet().then(() => { if (!S && $('mcard').querySelector('[data-m]') && !$('modal').classList.contains('hidden')) showMenu(); });
    showMenu();
  }

  // ---------------- rete ----------------
  async function initNet() {
    try {
      if (!window.claude || !claude.use) { if (window.RELAYDB) Object.assign(NET, { ok: true, p2p: true, db: RELAYDB, me: RELAYDB.me }); return; }
      const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]);
      if (!db || !user) return;
      const me = await user.id(); if (!me) return;
      Object.assign(NET, { ok: true, db, me });
    } catch (e) { NET.ok = false; }
  }
  function subscribe(code) {
    if (NET.unsub) NET.unsub();
    NET.code = code; NET.ref = NET.db.doc('games/' + code);
    const t = setTimeout(() => toast('Il server di gioco non risponde ancora…'), 10000);
    NET.unsub = NET.ref.onSnapshot(snap => {
      clearTimeout(t);
      if (!snap.exists) return;
      let st; try { st = JSON.parse(snap.data().s); } catch (e) { return; }
      if (!st || !st.players) return;
      if (!S || mode !== 'online' || (st.v || 0) > (S.v || 0)) adopt(st);
    }, err => { clearTimeout(t); toast(err.code === 'disconnected' ? err.message : 'Connessione alla partita interrotta (' + err.code + ')'); });
  }
  async function pushNet() {
    if (mode !== 'online' || !NET.ref) return;
    NET.pending = JSON.stringify(S);
    if (NET.writing) return;
    NET.writing = true;
    while (NET.pending) {
      const s = NET.pending; NET.pending = null;
      try { await NET.ref.set({ s, t: Date.now() }); }
      catch (e) {
        if (e.code === 'unavailable') { await wait(500 + Math.random() * 500); if (!NET.pending) NET.pending = s; continue; }
        toast(e.code === 'invalid_argument' ? 'Non hai il permesso di scrivere in questa partita: chiedi al proprietario di invitarti come Editor.' : 'Salvataggio non riuscito (' + e.code + ')');
      }
    }
    NET.writing = false;
  }
  async function mutate(fn) { // modifica del lobby protetta da un breve lease
    const ref = NET.ref;
    for (let k = 0; k < 6; k++) {
      let lease; try { lease = await ref.acquire({ holder: NET.me, ttlMs: 4000 }); } catch (e) { lease = { acquired: true }; }
      if (!lease.acquired) { await wait(400 + Math.random() * 500); continue; }
      const snap = await ref.get(); if (!snap.exists) throw new Error('Partita non trovata');
      const st = JSON.parse(snap.data().s); const r = fn(st);
      if (r === false) return st;
      st.v = (st.v || 0) + 1;
      await ref.set({ s: JSON.stringify(st), t: Date.now() });
      adopt(st); return st;
    }
    throw new Error('La partita è occupata, riprova');
  }
  async function createOnline(name) {
    const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let code = ''; for (let i = 0; i < 5; i++) code += A[Math.random() * A.length | 0];
    const st = Gm.lobby(NET.me, name);
    NET.ref = NET.db.doc('games/' + code);
    try { await NET.ref.set({ s: JSON.stringify(st), t: Date.now() }); }
    catch (e) { toast(e.code === 'invalid_argument' ? 'Non hai il permesso di creare partite in questa pagina.' : 'Creazione non riuscita (' + e.code + ')'); return; }
    mode = 'online'; S = null; store.set('fg_code', code); subscribe(code); adopt(st);
  }
  async function joinOnline(code, name) {
    code = code.trim().toUpperCase(); if (!/^[A-Z0-9]{4,8}$/.test(code)) return toast('Codice non valido');
    NET.ref = NET.db.doc('games/' + code);
    let snap; try { snap = await NET.ref.get(); } catch (e) { return toast(e.code === 'unavailable' ? 'Server di gioco non raggiungibile: controlla la connessione e riprova' : 'Errore di connessione, riprova'); }
    if (!snap.exists) return toast('Nessuna partita con questo codice');
    mode = 'online'; S = null; NET.code = code; store.set('fg_code', code);
    try {
      await mutate(st => {
        if (st.players.some(p => p.uid === NET.me)) return false;
        if (st.status !== 'lobby') { toast('La partita è già iniziata: la segui come spettatore'); return false; }
        if (st.players.length >= 6) { toast('La partita è al completo'); return false; }
        const used = st.players.map(p => p.color); const color = [0, 1, 2, 3, 4, 5].find(c => !used.includes(c));
        st.players.push({ name, color, uid: NET.me, bot: false });
      });
    } catch (e) { toast(e.code === 'invalid_argument' ? 'Non hai il permesso di unirti: serve l\'invito come Editor.' : (e.message || 'Errore')); }
    subscribe(code);
  }

  // ---------------- stato ----------------
  function adopt(st) {
    const prev = S; S = st;
    if (S.status === 'lobby') { SCENE.sync(null); showLobby(); return; }
    if (!prev || prev.status === 'lobby' || !prev.own) {
      const wasLobby = prev && prev.status === 'lobby';
      closeModal(); SCENE.setMenu(false); SCENE.setPalette(S.players.map(p => Gm.COLORS[p.color].c)); SCENE.sync(S);
      lastSeq = wasLobby ? 0 : S.seq; queue = []; showHud(true); if (!store.get('fg_hint_cmd', false)) { store.set('fg_hint_cmd', true); setTimeout(() => toast('Novità: doppio clic su un territorio per la visuale da comandante (Esc per uscire). Trascina dal tuo territorio al nemico per attaccare.'), 2600); } if (wasLobby && S.mode === 'obj') setTimeout(objModal, 1800);
    }
    ingest();
  }
  function ingest() {
    const evs = (S.ev || []).filter(e => e.s > lastSeq);
    if (evs.length) lastSeq = evs[evs.length - 1].s;
    queue.push(...evs); render(); pump();
  }
  async function pump() {
    if (pumping) return; pumping = true; render();
    while (queue.length) { const e = queue.shift(); try { await handle(e); } catch (err) { console.error(err); } }
    pumping = false; if (!S || !S.own) return; SCENE.sync(S); render(); scheduleBot();
    if (S && S.phase === 'move' && mine() && !blitz) moveModal();
    if (blitz) blitzStep();
  }
  async function handle(e) {
    const pl = S.players[e.p], bot = pl && pl.bot, fast = blitz || (bot && fastBots);
    if (e.k === 'turn') {
      sel = tgt = -1;
      if (!e.setup) { dayClock += 1 / (4 * Math.max(1, S.players.filter(q => q.alive !== false).length)); SCENE.setTime((.3 + dayClock) % 1); SCENE.turnTick(); }
      if (!e.setup && e.p === meIdx()) bulletin();
      const me = mode === 'online' && S.players[e.p].uid === NET.me;
      if (!e.setup || mode === 'online') banner(me ? 'Tocca a te' : 'Turno di ' + pl.name, e.setup ? 'Schieramento: 3 armate' : 'Turno ' + S.turn, Gm.COLORS[pl.color].c, bot ? 700 : 1500);
      if (me) SFX.alarm();
      if (!bot) await wait(e.setup ? 150 : 500);
      return;
    }
    if (e.k === 'elim') { banner(S.players[e.p].name + ' eliminato', 'da ' + S.players[e.by].name, '#e0503f', 2200); SFX.boom(true); await wait(800); return; }
    if (e.k === 'tr') { toast(S.players[e.p].name + ' gioca un tris: +' + e.v + ' armate'); return; }
    if (e.k === 'win') { banner('Vittoria!', S.players[e.p].name + ' conquista il fronte', Gm.COLORS[S.players[e.p].color].c, 4000); SFX.horn(); await SCENE.play(e, { cine, fast: false }); setTimeout(gameOverModal, 1800); return; }
    if (e.k === 'at') radioAt(e);
    if (e.k === 'at' || e.k === 'mv' || e.k === 'pl') await SCENE.play(e, { cine: cine && !(bot && fastBots), fast });
  }
  function save() { if (mode === 'local' && S) store.set('fg_local', S); }
  const ctrl = p => { const pl = S.players[p]; if (mode === 'local') return pl.bot ? 'bot' : 'me'; if (pl.bot) return S.host === NET.me ? 'bot' : null; return pl.uid === NET.me ? 'me' : null; };
  const mine = () => S && S.status === 'play' && ctrl(S.cur) === 'me';
  function act(a, fromBot) {
    if (!S || S.status !== 'play') return false;
    if (!fromBot && (!mine() || (pumping && a.t !== 'pl' && a.t !== 'sp'))) return false;
    const err = Gm.apply(S, a);
    if (err) { if (!fromBot) toast(err); return false; }
    S.v = (S.v || 0) + 1; save(); pushNet(); ingest(); return true;
  }
  function scheduleBot() {
    clearTimeout(botTimer);
    if (!S || S.status !== 'play' || pumping || ctrl(S.cur) !== 'bot') return;
    const key = S.turn + ':' + S.cur; if (key !== botKey) { botKey = key; botBudget = S.hard ? 45 : 14; }
    botTimer = setTimeout(() => {
      if (!S || S.status !== 'play' || pumping || ctrl(S.cur) !== 'bot') return;
      const a = Gm.botAct(S, botBudget); if (!a) return;
      if (a.t === 'at') botBudget--;
      if (!act(a, true)) { const fb = S.phase === 'attack' ? { t: 'ea' } : S.phase === 'fortify' ? { t: 'et' } : null; if (fb) act(fb, true); }
    }, S.phase === 'setup' ? 40 : S.phase === 'attack' ? 260 : 380);
  }

  // ---------------- input sul tabellone ----------------
  function onHover(i) {
    if (i === hover) return; hover = i; $('gl').style.cursor = i >= 0 ? 'pointer' : ''; tinfo(i >= 0 ? i : sel); hl();
  }
  function onClick(i) {
    SFX.init();
    if (!S || !S.own) return;
    if (i < 0) { sel = tgt = -1; hl(); render(); return; }
    if (!mine()) { sel = i; tgt = -1; tinfo(i); hl(); return; }
    const me = S.cur, ownI = S.own[i] === me;
    switch (S.phase) {
      case 'setup': if (ownI) act({ t: 'sp', x: i }); else toast('Scegli un tuo territorio'); break;
      case 'reinforce': if (ownI) act({ t: 'pl', x: i, n: placeAmt === 0 ? S.pool : placeAmt }); else toast('Rinforza un tuo territorio'); break;
      case 'attack':
        if (ownI) { if (S.arm[i] < 2) { toast('Servono almeno 2 armate per attaccare'); sel = i; tgt = -1; } else { sel = i; tgt = -1; diceN = Math.min(3, S.arm[i] - 1); } }
        else if (sel >= 0 && Gm.adj(sel, i)) { if (tgt === i) doAttack(); else tgt = i; }
        else { toast(sel >= 0 ? 'Questo territorio non confina con ' + M.TERR[sel].n : 'Scegli prima un tuo territorio da cui attaccare'); }
        break;
      case 'fortify':
        if (!ownI) { toast('Sposta armate tra tuoi territori'); break; }
        if (sel >= 0 && sel !== i && Gm.adj(sel, i) && S.arm[sel] > 1) { fortifyModal(sel, i); break; }
        sel = S.arm[i] > 1 ? i : -1; if (sel < 0) toast('Serve un territorio con almeno 2 armate');
        break;
    }
    tinfo(i); hl(); render();
  }
  // ---------------- radio di guerra ----------------
  let dayClock = 0, rep = { lost: [], won: [], hit: new Set() }, lastAlarm = '';
  function radio(text) {
    const el = $('radio'); el.querySelector('.rt').textContent = text; el.classList.add('show');
    clearTimeout(radio.t); radio.t = setTimeout(() => el.classList.remove('show'), 4200);
  }
  function radioAt(e) {
    const me = meIdx(); if (me < 0) return;
    const was = SCENE.terr(e.t) ? SCENE.terr(e.t).owner : -1, tn = M.TERR[e.t].n;
    if (e.c && e.p === me) { radio('Obiettivo conquistato: ' + tn + '.'); return; }
    if (e.c && was === me) { rep.lost.push(tn); radio('Abbiamo perso ' + tn + '!'); return; }
    if (was === me && e.p !== me) { rep.hit.add(tn); const key = e.f + '>' + e.t; if (key !== lastAlarm) { lastAlarm = key; radio('Siamo sotto attacco in ' + tn + '!'); } }
  }
  function bulletin() {
    lastAlarm = '';
    const p = [];
    if (rep.lost.length) p.push('abbiamo perso ' + rep.lost.join(', '));
    const held = [...rep.hit].filter(n => !rep.lost.includes(n)); if (held.length) p.push('abbiamo respinto attacchi in ' + held.join(', '));
    radio(p.length ? 'Rapporto dal fronte: ' + p.join('; ') + '. A voi gli ordini, comandante.' : 'Rapporto dal fronte: nessuna perdita. A voi gli ordini, comandante.');
    rep = { lost: [], won: [], hit: new Set() };
  }
  // ---------------- ordini trascinando una freccia ----------------
  function dragFrom(i) {
    if (!S || !S.own || !mine() || pumping) return false;
    return (S.phase === 'attack' || S.phase === 'fortify') && S.own[i] === S.cur && S.arm[i] > 1;
  }
  function dragTo(f, t) {
    if (!S || t < 0 || t === f || !mine()) return;
    if (!Gm.adj(f, t)) { toast('Questo territorio non confina con ' + M.TERR[f].n); return; }
    if (S.phase === 'attack' && S.own[t] !== S.cur) { sel = f; tgt = t; diceN = Math.min(3, S.arm[f] - 1); hl(); render(); doAttack(); return; }
    if (S.phase === 'fortify' && S.own[t] === S.cur) { sel = f; hl(); render(); fortifyModal(f, t); return; }
  }
  function targets() {
    if (!S || !S.own || sel < 0 || !mine()) return [];
    if (S.phase === 'attack' && S.own[sel] === S.cur && S.arm[sel] > 1) return M.TERR[sel].adj.filter(b => S.own[b] !== S.cur);
    if (S.phase === 'fortify' && S.own[sel] === S.cur) return M.TERR[sel].adj.filter(b => S.own[b] === S.cur);
    return [];
  }
  function hl() { const t = targets(); SCENE.highlight({ hover: hover >= 0 ? hover : tgt, sel, targets: t, dim: t.length > 0 }); }
  function doAttack() {
    if (sel < 0 || tgt < 0 || pumping) return;
    act({ t: 'at', f: sel, to: tgt, d: diceN });
  }
  function blitzStep() {
    if (!blitz) return;
    if (!S || S.phase !== 'attack' || sel < 0 || tgt < 0 || S.own[sel] !== S.cur || S.own[tgt] === S.cur || S.arm[sel] < 2) { blitz = false; render(); if (S && S.phase === 'move' && mine()) moveModal(); return; }
    diceN = Math.min(3, S.arm[sel] - 1); act({ t: 'at', f: sel, to: tgt, d: diceN });
  }

  // ---------------- HUD ----------------
  let sideMin = store.get('fg_side', 'full') === 'min', logOpen = store.get('fg_log', false);
  function applySide() {
    const sd = $('side'); sd.classList.toggle('min', sideMin);
    $('log').classList.toggle('hidden', !logOpen || sideMin); $('logBtn').classList.toggle('on', logOpen); $('logBtn').classList.toggle('hidden', sideMin);
    $('minBtn').textContent = sideMin ? '+' : '–'; $('minBtn').setAttribute('aria-label', sideMin ? 'Espandi il pannello' : 'Riduci il pannello');
    SCENE.setInset(!sd.classList.contains('hidden') && !sideMin && innerWidth > 760 ? sd.offsetWidth + 24 : 0);
  }
  function showHud(on) { ['top', 'tools', 'side', 'bar'].forEach(id => $(id).classList.toggle('hidden', !on)); if (!on) $('tools').classList.remove('hidden'); render(); applySide(); }
  function render() {
    if (!S || !S.own) return;
    const p = S.players[S.cur], col = Gm.COLORS[p.color].c;
    $('tChip').style.background = col; $('tName').textContent = S.status === 'over' ? 'Vince ' + S.players[S.win].name : p.name + (mine() && mode === 'online' ? ' (tu)' : '');
    $('tPhase').textContent = S.status === 'over' ? 'Partita conclusa' : `Turno ${S.turn} · ${PH[S.phase]}` + (S.phase === 'reinforce' ? ` · ${S.pool} da piazzare` : S.phase === 'setup' ? ` · ${S.left[S.cur]} rimaste` : '');
    $('objBtn').classList.toggle('hidden', S.mode !== 'obj');
    const oi = myObj(), ob = $('tObj');
    if (S.mode === 'obj' && oi >= 0) { ob.textContent = 'Il tuo obiettivo: ' + Gm.OBJ[S.players[oi].obj].d; ob.classList.remove('hidden'); }
    else if (S.mode === 'obj' && mine()) { ob.textContent = 'Mostra il tuo obiettivo segreto'; ob.classList.remove('hidden'); }
    else ob.classList.add('hidden');
    // giocatori
    const arm = S.players.map(() => 0), ter = S.players.map(() => 0);
    S.own.forEach((o, t) => { arm[o] += S.arm[t]; ter[o]++; });
    if (sideMin) $('plist').innerHTML = '<div class="chips">' + S.players.map((q, i) => `<b class="${i === S.cur ? 'cur' : ''} ${q.alive === false ? 'dead' : ''}" title="${esc(q.name)}"><i style="background:${Gm.COLORS[q.color].c}"></i>${arm[i]}</b>`).join('') + '</div>';
    else $('plist').innerHTML = S.players.map((q, i) => `<div class="pl ${i === S.cur ? 'cur' : ''} ${q.alive === false ? 'dead' : ''}"><i style="background:${Gm.COLORS[q.color].c}"></i><div><div class="n">${esc(q.name)}${q.bot ? ' <span class="note">' + (S.hard ? 'bot difficile' : 'bot') + '</span>' : ''}${mode === 'online' && q.uid === NET.me ? ' <span class="note">tu</span>' : ''}</div><div class="note">${ter[i]} territori · ${q.cards ? q.cards.length : 0} carte</div></div><div class="s">${arm[i]}<br><span class="note">+${Gm.reinf(S, i)}</span></div></div>`).join('');
    $('log').innerHTML = S.log.slice().reverse().map(l => `<div>${esc(l)}</div>`).join('');
    renderBar(); hl();
  }
  function renderBar() {
    const b = $('bar'); if (!S || !S.own) return;
    const p = S.players[S.cur];
    if (S.status === 'over') { b.innerHTML = `<span class="msg"><b>${esc(S.players[S.win].name)}</b> ha vinto.</span>${S.mode === 'obj' ? '<button class="btn" data-a="over">Obiettivi di tutti</button>' : ''}<button class="btn pri" data-a="new">Nuova partita</button>`; return bind(b); }
    if (!mine()) {
      const who = ctrl(S.cur) === 'bot' ? 'il bot sta pensando' : mode === 'online' ? 'in attesa della sua mossa' : '';
      const me = meIdx(), extra = me >= 0 && S.players[me].alive !== false ? `<button class="btn" data-a="cards">Le mie carte (${S.players[me].cards.length})</button>` + (S.mode === 'obj' ? '<button class="btn" data-a="obj">Obiettivo</button>' : '') : '';
      b.innerHTML = `<span class="msg">Turno di <b>${esc(p.name)}</b> · ${PH[S.phase]}${who ? ' — ' + who : ''}</span>` + extra; return bind(b);
    }
    const mycards = p.cards.length;
    let h = '';
    if (pumping && S.phase !== 'setup' && S.phase !== 'reinforce') { b.innerHTML = `<span class="msg">Battaglia in corso…</span>` + (blitz ? '<button class="btn" data-a="stopblitz">Ferma blitz</button>' : ''); return bind(b); }
    switch (S.phase) {
      case 'setup': h = `<span class="msg">Schiera le tue armate: clicca un tuo territorio. <b>${S.left[S.cur]}</b> rimaste, ${3 - S.step} in questo giro.</span><button class="btn" data-a="autosetup">Piazza automaticamente</button>`; break;
      case 'reinforce': {
        const tr = Gm.bestTrade(p.cards);
        h = `<span class="msg">Rinforzi: <b>${S.pool}</b> armate da piazzare.</span><div class="seg">${[[1, '+1'], [3, '+3'], [0, 'Tutte']].map(([v, l]) => `<button data-amt="${v}" class="${placeAmt === v ? 'on' : ''}">${l}</button>`).join('')}</div>
        <button class="btn${tr ? ' pri' : ''}" data-a="cards">Carte (${mycards})</button><button class="btn red" data-a="go" ${S.pool ? 'disabled' : ''}>All'attacco</button>`; break;
      }
      case 'attack': {
        const can = sel >= 0 && S.own[sel] === S.cur && S.arm[sel] > 1, mx = can ? Math.min(3, S.arm[sel] - 1) : 3; if (diceN > mx) diceN = mx;
        const msg = !can ? 'Scegli un tuo territorio con almeno 2 armate.' : tgt < 0 ? `Da <b>${esc(M.TERR[sel].n)}</b>: scegli un nemico confinante.` : `<b>${esc(M.TERR[sel].n)}</b> contro <b>${esc(M.TERR[tgt].n)}</b> (${S.arm[sel]} vs ${S.arm[tgt]})`;
        h = `<span class="msg">${msg}</span><div class="seg" title="Dadi">${[1, 2, 3].map(v => `<button data-dice="${v}" class="${diceN === v ? 'on' : ''}" ${v > mx ? 'disabled' : ''}>${v}</button>`).join('')}</div>
        <button class="btn red" data-a="attack" ${can && tgt >= 0 ? '' : 'disabled'}>Attacca</button><button class="btn" data-a="blitz" ${can && tgt >= 0 ? '' : 'disabled'}>Blitz</button><button class="btn" data-a="ea">Fine attacchi</button>`; break;
      }
      case 'move': h = `<span class="msg">Territorio conquistato: scegli quante armate far avanzare.</span><button class="btn pri" data-a="movemodal">Sposta armate</button>`; break;
      case 'fortify': h = `<span class="msg">${sel >= 0 ? `Da <b>${esc(M.TERR[sel].n)}</b>: scegli un tuo territorio confinante.` : 'Spostamento strategico: un solo movimento tra territori confinanti, oppure chiudi il turno.'}</span><button class="btn pri" data-a="et">Fine turno</button>`; break;
    }
    if (S.mode === 'obj') h += '<button class="btn" data-a="obj">Obiettivo</button>';
    b.innerHTML = h; bind(b);
  }
  function bind(el) {
    el.querySelectorAll('[data-amt]').forEach(x => x.onclick = () => { placeAmt = +x.dataset.amt; SFX.click(); renderBar(); });
    el.querySelectorAll('[data-dice]').forEach(x => x.onclick = () => { diceN = +x.dataset.dice; SFX.click(); renderBar(); });
    el.querySelectorAll('[data-a]').forEach(x => x.onclick = () => {
      SFX.init(); SFX.click();
      const a = x.dataset.a;
      if (a === 'go') act({ t: 'go' });
      if (a === 'attack') doAttack();
      if (a === 'blitz') { blitz = true; blitzStep(); }
      if (a === 'stopblitz') { blitz = false; }
      if (a === 'ea') { sel = tgt = -1; act({ t: 'ea' }); }
      if (a === 'et') { sel = tgt = -1; act({ t: 'et' }); }
      if (a === 'cards') cardsModal();
      if (a === 'obj') objModal();
      if (a === 'movemodal') moveModal();
      if (a === 'autosetup') { const n = Math.min(3 - S.step, S.left[S.cur]); for (let k = 0; k < n; k++) { const b = Gm.botAct(S, 0); if (!b || !act(b)) break; } }
      if (a === 'new') showMenu();
      if (a === 'over') gameOverModal();
      render();
    });
  }
  function tinfo(i) {
    const el = $('tinfo'); if (i < 0 || !S || !S.own) { el.style.opacity = 0; return; }
    const t = M.TERR[i], c = M.CONTS[M.contOf(i)], o = S.players[S.own[i]];
    el.innerHTML = `<h3>${esc(t.n)}</h3><span class="tag">${esc(c.n)} · +${c.b}</span><span class="tag">${esc(t.t)}</span><span class="tag">Carta: ${Gm.SYM[Gm.sym(i)]}</span><p>${esc(t.d)}</p>
      <div class="own"><i style="background:${Gm.COLORS[o.color].c}"></i>${esc(o.name)} · ${S.arm[i]} armate</div><div class="note" style="margin-top:4px">Confina con ${t.adj.length} territori</div>`;
    el.style.opacity = 1;
  }

  // ---------------- dadi, banner, toast ----------------
  const PIPS = { 1: [[50, 50]], 2: [[28, 28], [72, 72]], 3: [[26, 26], [50, 50], [74, 74]], 4: [[28, 28], [72, 28], [28, 72], [72, 72]], 5: [[26, 26], [74, 26], [50, 50], [26, 74], [74, 74]], 6: [[28, 24], [72, 24], [28, 50], [72, 50], [28, 76], [72, 76]] };
  const face = (el, v) => { el.innerHTML = PIPS[v].map(([x, y]) => `<i style="left:calc(${x}% - 4.5px);top:calc(${y}% - 4.5px)"></i>`).join(''); };
  async function showDice(e, fast) {
    const box = $('dice'), A = S.players[e.p], D = S.players[e.dp];
    box.innerHTML = `<div class="side"><div class="who">${esc(A.name)} · ${esc(M.TERR[e.f].n)}</div><div class="row" id="dA"></div></div><div class="vs">contro</div><div class="side"><div class="who">${esc(D.name)} · ${esc(M.TERR[e.t].n)}</div><div class="row" id="dD"></div></div>`;
    const mk = (row, n, cls) => Array.from({ length: n }, () => { const d = document.createElement('div'); d.className = 'die roll ' + cls; face(d, 1 + Math.random() * 6 | 0); row.appendChild(d); return d; });
    const da = mk($('dA'), e.a.length, 'a'), dd = mk($('dD'), e.d.length, 'd');
    const bar = $('bar'), bh = bar.classList.contains('hidden') ? 0 : innerHeight - bar.getBoundingClientRect().top;
    box.style.bottom = Math.max(16, bh + 10) + 'px';
    box.classList.add('show'); SFX.dice();
    const dur = fast ? 300 : 750, t0 = performance.now();
    while (performance.now() - t0 < dur) { [...da, ...dd].forEach(d => face(d, 1 + Math.random() * 6 | 0)); await wait(70); }
    da.forEach((d, i) => { d.classList.remove('roll'); face(d, e.a[i]); });
    dd.forEach((d, i) => { d.classList.remove('roll'); face(d, e.d[i]); });
    const n = Math.min(e.a.length, e.d.length);
    for (let i = 0; i < n; i++) { const w = e.a[i] > e.d[i]; (w ? da : dd)[i].classList.add('win'); (w ? dd : da)[i].classList.add('lose'); }
    for (let i = n; i < da.length; i++) da[i].classList.add('lose'); for (let i = n; i < dd.length; i++) dd[i].classList.add('lose');
    const res = document.createElement('div'); res.className = 'res';
    res.innerHTML = e.c ? `<b class="g">Territorio conquistato!</b>` : `Attacco perde <b class="${e.la ? 'r' : ''}">${e.la}</b> · Difesa perde <b class="${e.ld ? 'g' : ''}">${e.ld}</b>` + (e.a.some((v, i) => i < n && v === e.d[i]) ? '<span class="note"> · pareggio = vince la difesa</span>' : '');
    box.appendChild(res);
    clearTimeout(showDice.t); showDice.t = setTimeout(() => box.classList.remove('show'), fast ? 1100 : 2800);
  }
  function banner(t, s, color, ms = 1600) {
    const b = $('banner'); $('bT').textContent = t; $('bS').textContent = s || ''; b.style.setProperty('--bc', color || '#d9b46a');
    b.classList.add('show'); clearTimeout(banner.t); banner.t = setTimeout(() => b.classList.remove('show'), ms);
  }
  function toast(m) { const t = $('toast'); t.textContent = m; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2600); }

  // ---------------- finestre ----------------
  function modal(html, dismiss = true) {
    $('mcard').innerHTML = html; $('modal').classList.remove('hidden');
    $('modal').onclick = e => { if (dismiss && e.target.id === 'modal') closeModal(); };
    const f = $('mcard').querySelector('input,button'); if (f && !('ontouchstart' in window)) f.focus();
  }
  function closeModal() { $('modal').classList.add('hidden'); }
  function showMenu() {
    showHud(false); $('tools').classList.add('hidden'); SCENE.setMenu(true);
    const loc = store.get('fg_local', null), code = store.get('fg_code', null);
    modal(`<h2>Fronte Globale</h2><p class="lead">Strategia di conquista mondiale con le regole classiche: rinforzi, attacchi con i dadi, carte e continenti. 47 territori reali, carri armati e battaglie in 3D.</p>
    <div class="stack">
      <button class="btn pri" data-m="online">Gioca online con gli amici</button>
      ${NET.ok ? '' : '<div class="note">Gioco online non disponibile: controlla la connessione e ricarica la pagina.</div>'}
      <button class="btn" data-m="local">Partita su questo dispositivo (anche contro bot)</button>
      ${loc && loc.status === 'play' ? '<button class="btn" data-m="resume">Riprendi la partita locale</button>' : ''}
      ${NET.ok && code ? `<button class="btn" data-m="rejoin">Rientra nella partita online ${esc(code)}</button>` : ''}
      <button class="btn" data-m="rules">Regole del gioco</button>
    </div>`, false);
    $('mcard').querySelectorAll('[data-m]').forEach(b => b.onclick = () => {
      SFX.init(); const m = b.dataset.m;
      if (m === 'local') localSetup();
      if (m === 'online') NET.ok ? onlineMenu() : toast('Gioco online non disponibile: controlla la connessione e ricarica');
      if (m === 'resume') { mode = 'local'; S = null; NET.unsub && NET.unsub(); adoptLocal(loc); }
      if (m === 'rejoin') { mode = 'online'; S = null; NET.ref = NET.db.doc('games/' + code); subscribe(code); closeModal(); }
      if (m === 'rules') rulesModal(showMenu);
    });
  }
  function adoptLocal(st) { S = st; lastSeq = S.seq; closeModal(); SCENE.setMenu(false); SCENE.setPalette(S.players.map(p => Gm.COLORS[p.color].c)); SCENE.sync(S); showHud(true); render(); scheduleBot(); if (S.phase === 'move' && mine()) moveModal(); }
  function localSetup() {
    const rows = store.get('fg_players', [{ name: 'Giocatore 1', bot: false }, { name: 'Bot Alfa', bot: true }, { name: 'Bot Bravo', bot: true }]);
    let mode2 = 'world', quick = false, def2 = store.get('fg_def2c', false), hard = store.get('fg_hard', true);
    const col = i => rows[i].color;
    const fixCols = () => { const used = []; rows.forEach(r => { if (!(r.color >= 0 && r.color < 6) || used.includes(r.color)) r.color = [0, 1, 2, 3, 4, 5].find(k => !used.includes(k) && !rows.some(q => q !== r && q.color === k)) ?? [0, 1, 2, 3, 4, 5].find(k => !used.includes(k)); used.push(r.color); }); };
    const draw = () => {
      fixCols();
      modal(`<h2>Nuova partita</h2><p class="lead">Da 2 a 6 giocatori. Più persone possono giocare a turno sullo stesso schermo.</p>
      <div id="rows">${rows.map((r, i) => `<div class="prow"><span class="sw" style="background:${Gm.COLORS[col(i)].c}"></span><input class="field" data-i="${i}" value="${esc(r.name)}" maxlength="18" aria-label="Nome"><select class="field ty" data-t="${i}"><option value="0" ${!r.bot ? 'selected' : ''}>Persona</option><option value="1" ${r.bot ? 'selected' : ''}>Bot</option></select><select class="field" data-c="${i}" aria-label="Colore">${Gm.COLORS.map((cc, k) => (k === col(i) || !rows.some((q, j) => j !== i && col(j) === k)) ? `<option value="${k}" ${k === col(i) ? 'selected' : ''}>${cc.n}</option>` : '').join('')}</select><button class="btn" data-del="${i}" ${rows.length <= 2 ? 'disabled' : ''} aria-label="Rimuovi">×</button></div>`).join('')}</div>
      <div class="row" style="margin-top:10px"><button class="btn" id="add" ${rows.length >= 6 ? 'disabled' : ''}>Aggiungi giocatore</button></div>
      <h3>Bot</h3><div class="seg" style="width:max-content"><button data-lv="0" class="${!hard ? 'on' : ''}">Normali</button><button data-lv="1" class="${hard ? 'on' : ''}">Difficili</button></div>
      <p class="note" style="margin-top:6px">${hard ? 'I bot difficili attaccano solo quando conviene, inseguono il loro obiettivo e si coalizzano contro chi sta vincendo.' : 'I bot normali attaccano spesso e senza molta strategia.'}</p>
      <h3>Modalità</h3><div class="seg" style="width:max-content"><button data-mode="world" class="${mode2 === 'world' ? 'on' : ''}">Conquista del mondo</button><button data-mode="obj" class="${mode2 === 'obj' ? 'on' : ''}">Obiettivi segreti</button></div>
      <label class="row" style="margin-top:12px"><input type="checkbox" id="quick" ${quick ? 'checked' : ''} style="width:20px;height:20px"> Schieramento iniziale automatico (più veloce)</label>
      <label class="row" style="margin-top:8px"><input type="checkbox" id="def2" ${def2 ? 'checked' : ''} style="width:20px;height:20px"> Chi difende tira al massimo 2 dadi (attacchi più facili)</label>
      <div class="row" style="margin-top:18px;justify-content:space-between"><button class="btn" id="back">Indietro</button><button class="btn pri" id="go">Inizia la campagna</button></div>`, false);
      const c = $('mcard');
      c.querySelectorAll('[data-i]').forEach(x => x.oninput = () => rows[x.dataset.i].name = x.value);
      c.querySelectorAll('[data-t]').forEach(x => x.onchange = () => rows[x.dataset.t].bot = x.value === '1');
      c.querySelectorAll('[data-c]').forEach(x => x.onchange = () => { rows[x.dataset.c].color = +x.value; draw(); });
      c.querySelectorAll('[data-del]').forEach(x => x.onclick = () => { rows.splice(+x.dataset.del, 1); draw(); });
      c.querySelectorAll('[data-mode]').forEach(x => x.onclick = () => { mode2 = x.dataset.mode; draw(); });
      c.querySelectorAll('[data-lv]').forEach(x => x.onclick = () => { hard = x.dataset.lv === '1'; store.set('fg_hard', hard); draw(); });
      $('quick').onchange = e => quick = e.target.checked;
      $('def2').onchange = e => { def2 = e.target.checked; store.set('fg_def2c', def2); };
      $('add').onclick = () => { rows.push({ name: 'Bot ' + ['Charlie', 'Delta', 'Echo', 'Foxtrot'][rows.length - 2], bot: true }); draw(); };
      $('back').onclick = showMenu;
      $('go').onclick = () => {
        store.set('fg_players', rows);
        const st = { v: 1, seq: 0, mode: mode2, quick, def2, hard, players: rows.map((r, i) => ({ name: (r.name || 'Giocatore ' + (i + 1)).slice(0, 18), color: col(i), bot: r.bot })), ev: [], log: [] };
        Gm.start(st); mode = 'local'; NET.unsub && NET.unsub();
        S = st; lastSeq = 0; closeModal(); SCENE.setMenu(false); SCENE.setPalette(S.players.map(p => Gm.COLORS[p.color].c)); SCENE.sync(S); showHud(true); save(); ingest();
        if (S.mode === 'obj' && myObj() >= 0) setTimeout(objModal, 1500);
      };
    };
    draw();
  }
  function onlineMenu() {
    const name = store.get('fg_name', '');
    modal(`<h2>Partita online</h2><p class="lead">Crea una partita e manda il codice ai tuoi amici, oppure entra con il codice che ti hanno dato.</p>
      <div class="stack"><label>Il tuo nome in partita<br><input class="field" id="nm" maxlength="18" value="${esc(name)}" style="width:100%"></label>
      <button class="btn pri" id="create">Crea una nuova partita</button>
      <div class="row"><input class="field" id="code" placeholder="Codice, es. K7QXM" maxlength="8" style="flex:1;text-transform:uppercase"><button class="btn" id="join">Entra</button></div>
      <p class="note">${NET.p2p ? 'Gli amici aprono questo stesso sito, non serve nessun account. La partita resta salvata: si può chiudere la pagina e rientrare dopo.' : 'Gli amici aprono questa stessa pagina su claude.ai. Per poter giocare devono essere invitati come Editor dal menu Condividi della pagina.'}</p>
      <button class="btn" id="back">Indietro</button></div>`, false);
    const nm = () => { const v = $('nm').value.trim().slice(0, 18) || 'Comandante'; store.set('fg_name', v); return v; };
    $('create').onclick = () => createOnline(nm());
    $('join').onclick = () => joinOnline($('code').value, nm());
    $('back').onclick = showMenu;
  }
  function showLobby() {
    showHud(false); $('tools').classList.add('hidden'); SCENE.setMenu(true);
    const host = S.host === NET.me, inGame = S.players.some(p => p.uid === NET.me);
    const used = S.players.map(p => p.color);
    modal(`<h2>Sala d'attesa</h2><p class="lead">Codice della partita, da mandare agli amici:</p>
      <div class="row" style="justify-content:space-between"><span class="code">${esc(NET.code)}</span><button class="btn" id="copy">Copia codice</button></div>
      <h3>Giocatori (${S.players.length}/6)</h3>
      ${S.players.map((p, i) => `<div class="prow" style="grid-template-columns:28px minmax(0,1fr) 120px 40px"><span class="sw" style="background:${Gm.COLORS[p.color].c}"></span><span>${esc(p.name)}${p.uid === S.host ? ' <span class="note">host</span>' : ''}${p.bot ? ' <span class="note">bot</span>' : ''}${p.uid === NET.me ? ' <span class="note">tu</span>' : ''}</span>
        ${(p.uid === NET.me || (host && p.bot)) ? `<select class="field" data-col="${i}">${Gm.COLORS.map((c, k) => (k === p.color || !used.includes(k)) ? `<option value="${k}" ${k === p.color ? 'selected' : ''}>${c.n}</option>` : '').join('')}</select>` : `<span class="note">${Gm.COLORS[p.color].n}</span>`}
        ${host && p.uid !== NET.me ? `<button class="btn" data-kick="${i}" aria-label="Rimuovi">×</button>` : '<span></span>'}</div>`).join('')}
      ${host ? `<div class="row" style="margin-top:10px"><button class="btn" id="addbot" ${S.players.length >= 6 ? 'disabled' : ''}>Aggiungi un bot</button></div>
      <h3>Bot</h3><div class="seg" style="width:max-content"><button data-lv="0" class="${!S.hard ? 'on' : ''}">Normali</button><button data-lv="1" class="${S.hard ? 'on' : ''}">Difficili</button></div>
      <h3>Modalità</h3><div class="seg" style="width:max-content"><button data-mode="world" class="${S.mode === 'world' ? 'on' : ''}">Conquista del mondo</button><button data-mode="obj" class="${S.mode === 'obj' ? 'on' : ''}">Obiettivi segreti</button></div>
      <label class="row" style="margin-top:12px"><input type="checkbox" id="quick" ${S.quick ? 'checked' : ''} style="width:20px;height:20px"> Schieramento iniziale automatico</label>
      <label class="row" style="margin-top:8px"><input type="checkbox" id="def2" ${S.def2 ? 'checked' : ''} style="width:20px;height:20px"> Chi difende tira al massimo 2 dadi (attacchi più facili)</label>` : `<p class="note" style="margin-top:12px">${inGame ? 'In attesa che l\'host avvii la partita…' : 'Non sei in questa partita.'}</p>`}
      <div class="row" style="margin-top:18px;justify-content:space-between"><button class="btn" id="leave">Esci</button>${host ? `<button class="btn pri" id="start" ${S.players.length < 2 ? 'disabled' : ''}>Avvia la partita</button>` : ''}</div>`, false);
    const c = $('mcard'), run = fn => mutate(fn).catch(e => toast(e.message || 'Errore'));
    $('copy').onclick = () => navigator.clipboard.writeText(NET.code).then(() => toast('Codice copiato'), () => toast('Copia non riuscita: il codice è ' + NET.code));
    $('leave').onclick = () => { if (NET.unsub) NET.unsub(); NET.unsub = null; if (inGame && !host) run(st => { st.players = st.players.filter(p => p.uid !== NET.me); }); S = null; store.set('fg_code', null); showMenu(); };
    c.querySelectorAll('[data-col]').forEach(x => x.onchange = () => { const i = +x.dataset.col, k = +x.value; run(st => { if (st.players.some(p => p.color === k)) return false; st.players[i].color = k; }); });
    c.querySelectorAll('[data-kick]').forEach(x => x.onclick = () => { const i = +x.dataset.kick; run(st => { st.players.splice(i, 1); }); });
    c.querySelectorAll('[data-mode]').forEach(x => x.onclick = () => run(st => { st.mode = x.dataset.mode; }));
    if (host) {
      $('quick').onchange = e => run(st => { st.quick = e.target.checked; });
      $('def2').onchange = e => run(st => { st.def2 = e.target.checked; });
      c.querySelectorAll('[data-lv]').forEach(x => x.onclick = () => run(st => { st.hard = x.dataset.lv === '1'; }));
      $('addbot').onclick = () => run(st => { if (st.players.length >= 6) return false; const u = st.players.map(p => p.color); st.players.push({ name: 'Bot ' + ['Alfa', 'Bravo', 'Charlie', 'Delta', 'Echo'][st.players.filter(p => p.bot).length % 5], color: [0, 1, 2, 3, 4, 5].find(k => !u.includes(k)), bot: true }); });
      $('start').onclick = () => run(st => { if (st.status !== 'lobby' || st.players.length < 2) return false; Gm.start(st); });
    }
  }
  function moveModal() {
    if (!S.pend) return; const { f, t, min, max } = S.pend; let n = max;
    modal(`<h2>Avanzata</h2><p>Hai conquistato <b>${esc(M.TERR[t].n)}</b>. Quante armate spostare da ${esc(M.TERR[f].n)}?</p>
      <div class="big" id="mv">${n}</div><input type="range" class="rng" id="rg" min="${min}" max="${max}" value="${n}" ${min === max ? 'disabled' : ''}>
      <div class="row" style="justify-content:space-between"><button class="btn" id="mn">Minimo (${min})</button><button class="btn pri" id="ok">Sposta</button></div>`, false);
    $('rg').oninput = e => { n = +e.target.value; $('mv').textContent = n; };
    $('mn').onclick = () => { n = min; $('rg').value = n; $('mv').textContent = n; };
    $('ok').onclick = () => { closeModal(); tgt = -1; sel = t; act({ t: 'mv', n }); };
  }
  function fortifyModal(f, t) {
    let n = S.arm[f] - 1;
    modal(`<h2>Spostamento strategico</h2><p>Da <b>${esc(M.TERR[f].n)}</b> a <b>${esc(M.TERR[t].n)}</b>. È l'ultima mossa del turno.</p>
      <div class="big" id="mv">${n}</div><input type="range" class="rng" id="rg" min="1" max="${S.arm[f] - 1}" value="${n}">
      <div class="row" style="justify-content:space-between"><button class="btn" id="no">Annulla</button><button class="btn pri" id="ok">Sposta e chiudi il turno</button></div>`);
    $('rg').oninput = e => { n = +e.target.value; $('mv').textContent = n; };
    $('no').onclick = closeModal;
    $('ok').onclick = () => { closeModal(); sel = -1; act({ t: 'fo', f, to: t, n }); };
  }
  const ICON = [
    '<svg viewBox="0 0 64 64"><circle cx="32" cy="14" r="8"/><path d="M20 26h24l-3 18h-5l-1 16h-8l-1-16h-5z"/><rect x="44" y="10" width="3" height="34"/></svg>',
    '<svg viewBox="0 0 64 64"><path d="M14 54l4-18c-6-4-8-12-2-18l8 4 6-10 4 2-2 8c10 2 16 10 16 20l4 12h-8l-4-10-12 2-4 8z"/></svg>',
    '<svg viewBox="0 0 64 64"><rect x="16" y="22" width="40" height="10" rx="4" transform="rotate(-18 36 27)"/><circle cx="22" cy="44" r="10"/><circle cx="22" cy="44" r="3" fill="#d8c7a1"/><path d="M10 54h28v4H10z"/></svg>',
    '<svg viewBox="0 0 64 64"><path d="M32 6l7 16 17 2-13 11 4 17-15-9-15 9 4-17L8 24l17-2z"/></svg>'];
  function cardsModal() {
    const idx = mine() ? S.cur : meIdx(); if (idx < 0) return;
    const p = S.players[idx], pick = new Set(), now = idx === S.cur && mine() && S.phase === 'reinforce';
    const draw = () => {
      const set = [...pick].map(i => p.cards[i]), v = set.length === 3 ? Gm.tradeVal(set) : 0, bonus = set.filter(c => c >= 0 && S.own[c] === idx).length * 2;
      modal(`<h2>Carte territorio</h2><p class="lead">${now ? 'Scegli 3 carte per giocare un tris.' : 'Le tue carte. Il tris si gioca nella fase rinforzi del tuo turno.'}</p>
        <div class="cards">${p.cards.map((c, i) => `<div class="tc ${pick.has(i) ? 'on' : ''}" data-c="${i}"><small>${Gm.SYM[Gm.sym(c)]}</small>${ICON[Gm.sym(c)]}<small>${c >= 0 ? esc(M.TERR[c].n) : 'Jolly'}</small></div>`).join('') || '<p class="note">Nessuna carta: ne ricevi una alla fine di ogni turno in cui conquisti almeno un territorio.</p>'}</div>
        <div class="vals"><span>3 cannoni</span><b>4</b><span>3 fanti</span><b>6</b><span>3 cavalieri</span><b>8</b><span>Fante, cavaliere e cannone</span><b>10</b><span>Jolly e 2 carte uguali</span><b>12</b><span>Per ogni carta di un territorio che possiedi</span><b>+2</b></div>
        <div class="row" style="margin-top:16px;justify-content:space-between"><button class="btn" id="cl">Chiudi</button><button class="btn pri" id="tr" ${v && now ? '' : 'disabled'}>${v ? `Gioca il tris (+${v + bonus})` : 'Gioca il tris'}</button></div>`);
      $('mcard').querySelectorAll('[data-c]').forEach(x => x.onclick = () => { const i = +x.dataset.c; pick.has(i) ? pick.delete(i) : pick.size < 3 && pick.add(i); draw(); });
      $('cl').onclick = closeModal;
      $('tr').onclick = () => { if (now && act({ t: 'tr', c: set })) closeModal(); };
    };
    draw();
  }
  function meIdx() { // il giocatore che sta guardando questo schermo (-1 se più umani sullo stesso schermo)
    if (!S || !S.players) return -1;
    if (mode === 'online') return S.players.findIndex(p => p.uid === NET.me);
    const h = S.players.map((p, i) => p.bot ? -1 : i).filter(i => i >= 0);
    return h.length === 1 ? h[0] : -1;
  }
  function myObj() { // giocatore di cui si può mostrare l'obiettivo senza svelarlo ad altri
    if (!S || S.mode !== 'obj' || !S.own) return -1;
    if (mode === 'online') return S.players.findIndex(p => p.uid === NET.me);
    const h = S.players.map((p, i) => p.bot ? -1 : i).filter(i => i >= 0);
    return h.length === 1 ? h[0] : -1;
  }
  function objModal() {
    if (!S || S.mode !== 'obj') return;
    let idx = myObj(); if (idx < 0 && mode === 'local') idx = S.cur;
    if (idx < 0 || S.players[idx].bot) return toast('Nessun obiettivo da mostrare');
    const o = Gm.OBJ[S.players[idx].obj];
    modal(`<h2>Obiettivo segreto</h2><p class="lead">${esc(S.players[idx].name)}${mode === 'local' ? ' — assicurati che gli altri non guardino.' : ''}</p><div class="big" style="font-size:30px;margin:18px 0">${esc(o.d)}</div><p class="note">Vinci appena lo completi durante il tuo turno. Eliminare tutti gli avversari vale sempre la vittoria.</p><div class="row" style="justify-content:flex-end"><button class="btn pri" id="cl">Ho capito</button></div>`);
    $('cl').onclick = closeModal;
  }
  function gameOverModal() {
    if (!S || S.status !== 'over') return;
    const w = S.players[S.win];
    const objs = S.mode === 'obj' ? `<h3 style="margin-top:16px">Obiettivi segreti</h3><div class="objs">${S.players.map((q, i) => `<div class="pl${i === S.win ? ' cur' : ''}${q.alive === false ? ' dead' : ''}"><i style="background:${Gm.COLORS[q.color].c}"></i><div><div class="n">${esc(q.name)}${i === S.win ? ' <span class="note">vincitore</span>' : q.alive === false ? ' <span class="note">eliminato</span>' : ''}</div><div class="note">${Gm.OBJ[q.obj] ? esc(Gm.OBJ[q.obj].d) : '—'}</div></div></div>`).join('')}</div>` : '';
    modal(`<h2>${esc(w.name)} ha vinto</h2><p class="lead">${S.mode === 'obj' ? 'Obiettivo: ' + esc(Gm.OBJ[w.obj].d) : 'Il mondo intero è sotto un solo comando.'} Partita chiusa al turno ${S.turn}.</p>${objs}
      <div class="row" style="margin-top:18px;justify-content:space-between"><button class="btn" id="cl">Guarda il tabellone</button><button class="btn pri" id="nw">Nuova partita</button></div>`);
    $('cl').onclick = closeModal; $('nw').onclick = () => { if (mode === 'local') store.set('fg_local', null); else store.set('fg_code', null); showMenu(); };
  }
  function rulesModal(back) {
    modal(`<h2>Regole</h2>
      <p>Scopo: conquistare tutti i 47 territori, oppure completare il proprio obiettivo segreto se si gioca in quella modalità.</p>
      <h3>Inizio</h3><p>I territori vengono distribuiti a sorte, con un'armata ciascuno. Ogni giocatore riceve 40 (in 2), 35 (in 3), 30 (in 4), 25 (in 5) o 20 armate (in 6) e le schiera a turno, 3 per volta.</p>
      <h3>1. Rinforzi</h3><p>All'inizio del turno ricevi un'armata ogni 3 territori (minimo 3), più il bonus dei continenti che controlli interamente: Asia 7, Nord America 5, Europa 5, Africa 3, Sud America 2, Oceania 2. Puoi giocare un tris di carte.</p>
      <h3>2. Attacco</h3><p>Attacchi da un tuo territorio con almeno 2 armate verso un nemico confinante (le linee tratteggiate sono rotte marittime). Tiri fino a 3 dadi, uno in meno delle armate presenti; il difensore tira un dado per armata, fino a 3 (oppure fino a 2 se all'inizio della partita è stata scelta l'opzione "attacchi più facili"). Si confrontano i dadi più alti in ordine: vince il numero maggiore, in caso di pareggio vince il difensore. Ogni confronto perso costa un'armata. Se svuoti il territorio lo conquisti e ci sposti almeno tante armate quanti dadi hai tirato.</p>
      <h3>3. Spostamento</h3><p>A fine turno puoi fare un solo spostamento di armate tra due tuoi territori confinanti, lasciandone almeno una.</p>
      <h3>Carte</h3><p>Se nel turno hai conquistato almeno un territorio peschi una carta. Tris: 3 cannoni 4 armate, 3 fanti 6, 3 cavalieri 8, uno per tipo 10, jolly più due uguali 12; +2 per ogni carta di un territorio che possiedi. Chi elimina un avversario ne prende le carte.</p>
      <h3>Comandi</h3><p>Trascina per spostare la vista, rotella o pizzico per lo zoom, tasto destro o Maiuscolo+trascina per ruotare, 0 per la vista d'insieme. Clicca due volte sul nemico per attaccare subito; Blitz ripete l'attacco fino alla conquista.</p>
      <div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn pri" id="cl">Chiudi</button></div>`, !back);
    $('cl').onclick = back || closeModal;
  }
  function setupTools() {
    const upd = () => { SCENE.vibrate = SFX.on; $('cineBtn').classList.toggle('off', !cine); $('sndBtn').classList.toggle('off', !SFX.on); $('musBtn').classList.toggle('off', !SFX.musicOn); };
    $('musBtn').onclick = () => { SFX.init(); const on = SFX.toggleMusic(); upd(); toast(on ? 'Musica attiva' : 'Musica spenta'); };
    $('tObj').onclick = objModal;
    $('cineBtn').onclick = () => { cine = !cine; store.set('fg_cine', cine); upd(); toast(cine ? 'Inquadrature cinematografiche attive' : 'Inquadrature cinematografiche disattivate'); };
    $('sndBtn').onclick = () => { SFX.init(); SFX.toggle(); upd(); };
    $('viewBtn').onclick = () => SCENE.overview();
    $('rulesBtn').onclick = () => rulesModal();
    $('objBtn').onclick = objModal;
    $('sideBtn').onclick = () => $('side').classList.toggle('open');
    $('minBtn').onclick = () => { sideMin = !sideMin; store.set('fg_side', sideMin ? 'min' : 'full'); render(); applySide(); };
    $('logBtn').onclick = () => { logOpen = !logOpen; store.set('fg_log', logOpen); applySide(); };
    window.addEventListener('resize', () => { if (S && S.own) applySide(); });
    $('menuBtn').onclick = () => modal(`<h2>Menu</h2><div class="stack"><button class="btn" id="m1">Torna alla partita</button><button class="btn" id="m2">Menu principale</button></div><p class="note" style="margin-top:12px">${mode === 'online' ? 'La partita online resta salvata: puoi rientrare con il codice ' + esc(NET.code) + '.' : 'La partita locale resta salvata su questo dispositivo.'}</p>`);
    document.addEventListener('click', e => { if (e.target.id === 'm1') closeModal(); if (e.target.id === 'm2') { if (NET.unsub) NET.unsub(); NET.unsub = null; S = null; queue = []; SCENE.sync(null); showMenu(); } });
    window.addEventListener('keydown', e => {
      if (e.target.tagName === 'INPUT' || !$('modal').classList.contains('hidden')) return;
      if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (S && S.phase === 'attack') doAttack(); }
      if (e.key === 'Escape') { sel = tgt = -1; hl(); render(); }
    });
    upd();
  }

  boot();
}
