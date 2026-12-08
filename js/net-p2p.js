/* Fronte Globale — partita online senza account: collegamento diretto tra i giocatori (PeerJS / WebRTC).
   Chi crea la partita la tiene sul suo dispositivo (host) e la manda agli altri.
   Offre lo stesso piccolo insieme di funzioni del database di claude.ai: doc(), set(), get(), onSnapshot(), acquire(). */
(function () {
  if (!window.Peer) return;
  const PREFIX = 'fronteglobale-v1-';
  const LS = { get: k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
  let me = LS.get('fg_uid'); if (!me) { me = 'u' + Math.random().toString(36).slice(2, 10); LS.set('fg_uid', me); }
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const err = (code, msg) => Object.assign(new Error(msg || code), { code });
  const refs = {};

  function makeRef(code) {
    const R = { code, role: null, data: null, peer: null, conns: [], host: null, listeners: [], errs: [], pend: {}, rid: 0, connecting: null, closed: false };
    const emit = () => { const snap = { exists: !!R.data, data: () => R.data }; R.listeners.slice().forEach(f => { try { f(snap); } catch (e) { console.error(e); } }); };
    const fail = e => R.errs.slice().forEach(f => { try { f(e); } catch (x) {} });
    const save = () => { LS.set('fg_p2p_' + code, R.data); LS.set('fg_p2p_host_' + code, true); };

    // ---- host ----
    function becomeHost() {
      if (R.role === 'host') return Promise.resolve();
      R.role = 'host';
      return new Promise(resolve => {
        let tries = 0, done = false;
        const open = () => {
          const p = new Peer(PREFIX + code);
          p.on('open', () => { R.peer = p; if (!done) { done = true; resolve(); } });
          p.on('connection', c => {
            c.on('open', () => { R.conns.push(c); if (R.data) c.send({ t: 'snap', data: R.data }); });
            c.on('data', m => {
              if (!m || typeof m !== 'object') return;
              if (m.t === 'get') c.send({ t: 'res', rid: m.rid, data: R.data });
              else if (m.t === 'set') { R.data = m.data; save(); c.send({ t: 'res', rid: m.rid }); broadcast(); emit(); }
            });
            const drop = () => { R.conns = R.conns.filter(x => x !== c); };
            c.on('close', drop); c.on('error', drop);
          });
          p.on('error', e => {
            if (e.type === 'unavailable-id' && tries++ < 20) { try { p.destroy(); } catch (x) {} setTimeout(open, 2000); return; }
            if (e.type === 'network' || e.type === 'server-error' || e.type === 'socket-error' || e.type === 'socket-closed') { try { p.destroy(); } catch (x) {} setTimeout(open, 3000); return; }
            console.warn('p2p host', e.type, e);
          });
          p.on('disconnected', () => { if (!p.destroyed) try { p.reconnect(); } catch (x) {} });
        };
        open();
        setTimeout(() => { if (!done) { done = true; resolve(); } }, 8000); // la partita locale resta usabile anche se il server tarda
      });
    }
    function broadcast() { for (const c of R.conns) { try { c.send({ t: 'snap', data: R.data }); } catch (e) {} } }

    // ---- ospite ----
    function connectGuest() {
      if (R.host && R.host.open) return Promise.resolve();
      if (R.connecting) return R.connecting;
      R.role = 'guest';
      R.connecting = new Promise((resolve, reject) => {
        const p = R.peer && !R.peer.destroyed ? R.peer : new Peer();
        R.peer = p;
        let settled = false;
        const ok = () => { if (!settled) { settled = true; R.connecting = null; resolve(); } };
        const ko = e => { if (!settled) { settled = true; R.connecting = null; reject(e); } };
        const go = () => {
          const c = p.connect(PREFIX + code, { reliable: true });
          c.on('open', () => { R.host = c; ok(); });
          c.on('data', m => {
            if (!m || typeof m !== 'object') return;
            if (m.t === 'snap') { R.data = m.data; emit(); }
            else if (m.t === 'res') { const f = R.pend[m.rid]; if (f) { delete R.pend[m.rid]; f(m); } }
          });
          c.on('close', () => { if (R.host === c) { R.host = null; lost(); } });
          c.on('error', () => { if (R.host === c) { R.host = null; lost(); } });
        };
        if (p.open) go(); else p.on('open', go);
        p.on('error', e => {
          if (e.type === 'peer-unavailable') ko(err('not_found', 'Partita non trovata'));
          else ko(err('unavailable', e.type));
        });
        setTimeout(() => ko(err('unavailable', 'timeout')), 12000);
      });
      return R.connecting;
    }
    let retrying = false;
    async function lost() {
      if (retrying || R.closed) return; retrying = true;
      fail(err('disconnected', 'Collegamento con chi ha creato la partita interrotto, riprovo…'));
      for (let k = 0; k < 40 && !R.closed; k++) {
        await wait(3000);
        try { await connectGuest(); retrying = false; return; } catch (e) { if (R.peer && R.peer.destroyed) R.peer = null; }
      }
      retrying = false;
    }
    function ask(m) {
      return new Promise((resolve, reject) => {
        const rid = ++R.rid; R.pend[rid] = resolve; m.rid = rid;
        try { R.host.send(m); } catch (e) { delete R.pend[rid]; reject(err('unavailable', 'send')); return; }
        setTimeout(() => { if (R.pend[rid]) { delete R.pend[rid]; reject(err('unavailable', 'timeout')); } }, 10000);
      });
    }
    // ripresa dopo il ricaricamento: se avevo creato io la partita, torno host
    function ensure() {
      if (R.role) return R.role === 'host' ? Promise.resolve() : connectGuest();
      if (LS.get('fg_p2p_host_' + code) && LS.get('fg_p2p_' + code)) { R.data = LS.get('fg_p2p_' + code); return becomeHost(); }
      return connectGuest();
    }

    return {
      async set(d) {
        if (!R.role) { R.data = d; save(); await becomeHost(); emit(); return; }
        if (R.role === 'host') { R.data = d; save(); broadcast(); emit(); return; }
        await connectGuest(); await ask({ t: 'set', data: d });
      },
      async get() {
        await ensure();
        if (R.role === 'host') return { exists: !!R.data, data: () => R.data };
        const r = await ask({ t: 'get' }); R.data = r.data || R.data;
        return { exists: !!r.data, data: () => r.data };
      },
      onSnapshot(cb, onErr) {
        R.listeners.push(cb); if (onErr) R.errs.push(onErr);
        ensure().then(() => { if (R.data) cb({ exists: true, data: () => R.data }); }, e => onErr && onErr(e));
        return () => { R.listeners = R.listeners.filter(f => f !== cb); R.errs = R.errs.filter(f => f !== onErr); };
      },
      async acquire() { return { acquired: true }; }
    };
  }

  window.P2PDB = {
    me,
    doc(path) { const code = String(path).split('/').pop(); return refs[code] || (refs[code] = makeRef(code)); }
  };
})();
