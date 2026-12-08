/* Fronte Globale — partita online senza account, tramite server pubblici gratuiti (MQTT su WebSocket).
   La partita è un messaggio "conservato" sul server: chiunque abbia il codice la legge e la aggiorna.
   Scrive e legge su due server insieme: se uno è fermo, si gioca con l'altro.
   Offre lo stesso piccolo insieme di funzioni del database di claude.ai: doc(), set(), get(), onSnapshot(), acquire(). */
(function () {
  if (!window.mqtt) return;
  const BROKERS = ['wss://broker.hivemq.com:8884/mqtt', 'wss://test.mosquitto.org:8081'];
  const ROOT = 'fronteglobale-7c3e/v1/games/';
  const LS = { get: k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
  let me = LS.get('fg_uid'); if (!me) { me = 'u' + Math.random().toString(36).slice(2, 10); LS.set('fg_uid', me); }
  const err = (code, msg) => Object.assign(new Error(msg || code), { code });
  const ver = d => { try { return JSON.parse(d.s).v || 0; } catch (e) { return -1; } };

  const clients = BROKERS.map(url => {
    const c = mqtt.connect(url, { clientId: 'fg_' + me + '_' + Math.random().toString(36).slice(2, 6), connectTimeout: 8000, reconnectPeriod: 3000, keepalive: 30, clean: true });
    c.on('error', () => {});
    return c;
  });
  const anyUp = () => clients.some(c => c.connected);
  const refs = {};
  const onMsg = (topic, buf) => {
    if (!topic.startsWith(ROOT)) return;
    const R = refs[topic.slice(ROOT.length)]; if (!R) return;
    const txt = buf.toString(); if (!txt) return;
    let d; try { d = JSON.parse(txt); } catch (e) { return; }
    if (!d || typeof d.s !== 'string') return;
    try { R.got(d); } catch (e) { console.error(e); }
  };
  clients.forEach(c => {
    c.on('message', onMsg);
    c.on('connect', () => { for (const code in refs) c.subscribe(ROOT + code, { qos: 1 }); });
  });
  function waitUp(ms) {
    if (anyUp()) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => { clients.forEach(c => c.off('connect', ok)); reject(err('unavailable', 'Server di gioco non raggiungibile')); }, ms);
      function ok() { clearTimeout(t); clients.forEach(c => c.off('connect', ok)); resolve(); }
      clients.forEach(c => c.on('connect', ok));
    });
  }

  function makeRef(code) {
    const topic = ROOT + code, key = 'fg_relay_' + code;
    const R = { data: null, listeners: [], waiters: [] };
    R.got = d => {
      if (R.data && ver(d) < ver(R.data)) return; // copia più vecchia da uno dei server
      R.data = d; LS.set(key, d);
      R.waiters.splice(0).forEach(f => f());
      const snap = { exists: true, data: () => d };
      R.listeners.slice().forEach(f => { try { f(snap); } catch (e) { console.error(e); } });
    };
    clients.forEach(c => { if (c.connected) c.subscribe(topic, { qos: 1 }); });
    const publish = d => Promise.all(clients.map(c => new Promise(res => {
      if (!c.connected) return res(false);
      c.publish(topic, JSON.stringify(d), { qos: 1, retain: true }, e => res(!e));
    }))).then(r => { if (!r.some(Boolean)) throw err('unavailable', 'Nessun server di gioco raggiungibile'); });

    return {
      got: d => R.got(d),
      async set(d) {
        await waitUp(10000);
        R.got(d);
        await publish(d);
      },
      async get() {
        await waitUp(10000);
        if (!R.data) {
          // aspetta la partita conservata sul server
          await new Promise(res => { R.waiters.push(res); setTimeout(res, 3500); });
        }
        if (!R.data) {
          const local = LS.get(key); // il server l'ha persa: la ripubblica chi ne ha una copia
          if (local) { R.got(local); publish(local).catch(() => {}); }
        }
        return R.data ? { exists: true, data: () => R.data } : { exists: false, data: () => null };
      },
      onSnapshot(cb, onErr) {
        R.listeners.push(cb);
        if (R.data) setTimeout(() => cb({ exists: true, data: () => R.data }), 0);
        else this.get().catch(e => onErr && onErr(e));
        let warned = false;
        const down = () => { if (!anyUp() && !warned) { warned = true; onErr && onErr(err('disconnected', 'Connessione persa, riprovo…')); } };
        const up = () => { warned = false; };
        clients.forEach(c => { c.on('offline', down); c.on('connect', up); });
        return () => { R.listeners = R.listeners.filter(f => f !== cb); clients.forEach(c => { c.off('offline', down); c.off('connect', up); }); };
      },
      async acquire() { return { acquired: true }; }
    };
  }

  window.RELAYDB = {
    me,
    doc(path) { const code = String(path).split('/').pop(); return refs[code] || (refs[code] = makeRef(code)); }
  };
})();
