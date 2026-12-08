/* Fronte Globale — geografia: territori originali costruiti su confini reali (Natural Earth via ECharts 4 world.js) */
(function () {
  const W = 3072, LAT0 = 84, LAT1 = -58, H = Math.round(W * (LAT0 - LAT1) / 360);
  const lonX = lo => (lo + 180) / 360 * W, latY = la => (LAT0 - la) / (LAT0 - LAT1) * H;
  const xLon = x => x / W * 360 - 180, yLat = y => LAT0 - y / H * (LAT0 - LAT1);

  const CONTS = [
    { k: 'na', n: 'Nord America', b: 5 }, { k: 'sa', n: 'Sud America', b: 2 },
    { k: 'eu', n: 'Europa', b: 5 }, { k: 'af', n: 'Africa', b: 3 },
    { k: 'as', n: 'Asia', b: 7 }, { k: 'oc', n: 'Oceania', b: 2 }];

  const TERR = [
    ['alaska', 'Alaska', 'na', 'Tundra e ghiacciai', "Il Denali (6.190 m) è la vetta più alta del Nord America. Lo stretto di Bering, largo 82 km, la separa dall'Asia."],
    ['canovest', 'Canada Occidentale', 'na', 'Montagne e foreste', 'Montagne Rocciose, Yukon e le foreste pluviali temperate della Columbia Britannica.'],
    ['cancentro', 'Canada Centrale', 'na', 'Praterie e Scudo Canadese', 'Le praterie di Alberta e Saskatchewan, migliaia di laghi e la Baia di Hudson.'],
    ['canest', 'Canada Orientale', 'na', 'Foreste e laghi', "Québec e Ontario: il San Lorenzo collega i Grandi Laghi all'Atlantico."],
    ['groenlandia', 'Groenlandia', 'na', 'Calotta glaciale', "L'isola più grande del mondo: quasi l'80% è coperto da ghiaccio spesso fino a 3 km."],
    ['usaovest', 'Stati Uniti Occidentali', 'na', 'Deserti e catene montuose', 'Sierra Nevada, Grand Canyon e il deserto del Mojave, dove la Valle della Morte scende a 86 m sotto il mare.'],
    ['usaest', 'Stati Uniti Orientali', 'na', 'Pianure e Appalachi', 'Le Grandi Pianure, il bacino del Mississippi e la costa atlantica.'],
    ['messico', 'Messico', 'na', 'Altopiani e deserti', "La Sierra Madre racchiude l'altopiano centrale; a nord il deserto di Sonora."],
    ['amcentrale', 'America Centrale e Caraibi', 'na', 'Giungla e isole', 'Un istmo largo meno di 80 km a Panama e un arco di isole tropicali.'],
    ['andenord', 'Ande Settentrionali', 'sa', 'Montagne e giungla', 'Colombia e Venezuela: il Salto Ángel (979 m) è la cascata più alta del mondo.'],
    ['amazzonia', 'Amazzonia', 'sa', 'Foresta pluviale', "La più grande foresta tropicale della Terra; il Rio delle Amazzoni porta un quinto dell'acqua dolce che sfocia negli oceani."],
    ['brasile', 'Brasile Meridionale', 'sa', 'Altopiani e savana', "Il Cerrado, la Mata Atlântica e le cascate dell'Iguazú al confine con l'Argentina."],
    ['ande', 'Ande Centrali', 'sa', 'Alta montagna e deserto', 'Perù, Bolivia e Cile: il lago Titicaca a 3.812 m e il deserto di Atacama, tra i più aridi del pianeta.'],
    ['patagonia', 'Pampa e Patagonia', 'sa', 'Praterie e ghiacciai', "La Pampa argentina, l'Aconcagua (6.961 m) e i ghiacciai patagonici fino a Capo Horn."],
    ['isole', 'Isole Britanniche e Islanda', 'eu', 'Isole e brughiere', "Coste atlantiche battute dal vento; l'Islanda sorge sulla dorsale medio-atlantica, tra vulcani e geyser."],
    ['scandinavia', 'Scandinavia', 'eu', 'Fiordi e foreste boreali', 'Fiordi norvegesi, foreste svedesi e i 188.000 laghi della Finlandia.'],
    ['eurovest', 'Europa Occidentale', 'eu', 'Pianure e coste', 'Francia, Penisola Iberica e Benelux, dai Pirenei alle pianure fiamminghe.'],
    ['eurocentro', 'Europa Centrale', 'eu', 'Pianure e colline', 'Germania, Polonia e Alpi austriache: il cuore industriale del continente.'],
    ['italia', 'Italia', 'eu', 'Penisola montuosa', "Alpi e Appennini attraversano la penisola; l'Etna è il vulcano attivo più alto d'Europa."],
    ['balcani', 'Balcani', 'eu', 'Montagne e coste', 'Dalle Alpi Dinariche al Mar Egeo e al delta del Danubio.'],
    ['euroest', 'Europa Orientale', 'eu', 'Pianure e paludi', "Le terre nere dell'Ucraina, le foreste bielorusse e le coste baltiche."],
    ['russiaeu', 'Russia Europea', 'eu', 'Pianura e taiga', "La grande pianura russa fino agli Urali; il Volga è il fiume più lungo d'Europa."],
    ['maghreb', 'Maghreb e Libia', 'af', 'Deserto e montagne', "L'Atlante separa la costa mediterranea dal Sahara, il deserto caldo più esteso del mondo."],
    ['egitto', 'Egitto e Sudan', 'af', 'Deserto e valle del Nilo', 'Il Nilo attraversa il deserto: quasi tutta la popolazione egiziana vive lungo le sue rive.'],
    ['sahel', 'Africa Occidentale', 'af', 'Sahel e savana', 'Dal margine del Sahara alle foreste del Golfo di Guinea; il Niger scorre per 4.180 km.'],
    ['cornoafrica', 'Africa Orientale', 'af', 'Altopiani e savana', 'Gli altopiani etiopici, la Rift Valley e il Kilimangiaro (5.895 m).'],
    ['congo', 'Africa Centrale', 'af', 'Foresta pluviale', 'Il bacino del Congo ospita la seconda foresta pluviale più grande del mondo.'],
    ['sudafrica', 'Africa Australe', 'af', 'Savana e deserti', 'Il Kalahari, il deserto del Namib e le cascate Vittoria sullo Zambesi.'],
    ['madagascar', 'Madagascar', 'af', 'Isola tropicale', 'Isolato da circa 88 milioni di anni: gran parte della sua fauna non esiste altrove.'],
    ['medioriente', 'Medio Oriente e Caucaso', 'as', 'Altopiani e deserti', "Dall'Anatolia alla Mesopotamia tra Tigri ed Eufrate, fino alle vette del Caucaso."],
    ['arabia', 'Penisola Arabica', 'as', 'Deserto', "Il Rub' al-Khali è il più grande deserto di sabbia continuo del mondo."],
    ['persia', 'Persia e Afghanistan', 'as', 'Altopiani e montagne', "L'altopiano iranico, i monti Zagros e l'Hindu Kush."],
    ['asiacentrale', 'Asia Centrale', 'as', 'Steppa e deserti', 'Le steppe del Kazakistan e le antiche città della Via della Seta.'],
    ['india', 'Subcontinente Indiano', 'as', 'Pianure e monsoni', "Dalla pianura del Gange all'Himalaya, con l'Everest (8.849 m) al confine nepalese."],
    ['sibovest', 'Siberia Occidentale', 'as', 'Taiga e paludi', "Una delle pianure più vaste della Terra, attraversata dall'Ob e dall'Irtyš."],
    ['sibcentro', 'Siberia Centrale', 'as', 'Taiga e altopiani', "L'Enisej e il lago Bajkal, il lago più profondo del mondo (1.642 m)."],
    ['estremo', 'Estremo Oriente Russo', 'as', 'Tundra e vulcani', 'Dalla Jacuzia, tra i luoghi abitati più freddi, ai vulcani della Kamčatka.'],
    ['mongolia', 'Mongolia', 'as', 'Steppa e Gobi', "Steppe d'altura e il deserto del Gobi; uno dei paesi meno densamente popolati."],
    ['cinaovest', 'Cina Occidentale e Tibet', 'as', 'Altopiano e deserti', "L'altopiano tibetano, oltre 4.500 m di quota media, e il deserto del Taklamakan."],
    ['cinaest', 'Cina Orientale', 'as', 'Pianure e fiumi', 'Le valli del Fiume Giallo e dello Yangtze, il terzo fiume più lungo del mondo.'],
    ['giappone', 'Giappone e Corea', 'as', 'Isole e montagne', 'Arcipelago vulcanico dominato dal Fuji (3.776 m), e la penisola coreana.'],
    ['indocina', 'Indocina', 'as', 'Giungla e delta', 'Il Mekong, risaie e foreste tropicali dalla Birmania al Vietnam.'],
    ['indonesia', 'Indonesia e Filippine', 'oc', 'Arcipelago tropicale', "Oltre 24.000 isole tra Indonesia e Filippine, lungo l'Anello di fuoco."],
    ['nguinea', 'Nuova Guinea', 'oc', 'Foresta e montagne', "La seconda isola più grande del mondo, con ghiacciai equatoriali sul Puncak Jaya."],
    ['ausovest', 'Australia Occidentale', 'oc', 'Outback e deserti', "Il Grande Deserto Sabbioso e Uluru, nel cuore rosso del continente."],
    ['ausest', 'Australia Orientale', 'oc', 'Coste e Grande Catena Divisoria', 'La Grande Barriera Corallina si estende per oltre 2.300 km lungo la costa.'],
    ['nzelanda', 'Nuova Zelanda e Melanesia', 'oc', 'Isole e Alpi', 'Le Alpi Meridionali, i fiordi e le isole di Figi, Vanuatu e Nuova Caledonia.']
  ].map((a, i) => ({ i, k: a[0], n: a[1], c: a[2], t: a[3], d: a[4] }));
  const IDX = {}; TERR.forEach(t => IDX[t.k] = t.i);
  CONTS.forEach(c => c.t = TERR.filter(t => t.c === c.k).map(t => t.i));

  const SEA = [['alaska', 'estremo'], ['groenlandia', 'canest'], ['groenlandia', 'cancentro'], ['groenlandia', 'isole'],
    ['isole', 'eurovest'], ['isole', 'scandinavia'], ['scandinavia', 'euroest'], ['maghreb', 'eurovest'], ['maghreb', 'italia'],
    ['egitto', 'arabia'], ['egitto', 'medioriente'], ['cornoafrica', 'arabia'], ['madagascar', 'sudafrica'], ['madagascar', 'cornoafrica'],
    ['sahel', 'amazzonia'], ['arabia', 'persia'], ['indonesia', 'ausovest'], ['nguinea', 'ausest'], ['ausest', 'nzelanda'],
    ['nguinea', 'nzelanda'], ['giappone', 'estremo'], ['giappone', 'cinaest'], ['amcentrale', 'usaest'], ['amcentrale', 'andenord'],
    ['indonesia', 'indocina'], ['indonesia', 'nguinea'], ['italia', 'balcani'], ['balcani', 'medioriente']];

  // nazione reale -> territorio
  const CM = {};
  const grp = (k, l) => l.forEach(n => CM[n] = k);
  grp('isole', ['United Kingdom', 'Ireland', 'Iceland', 'Isle of Man', 'Jersey']);
  grp('scandinavia', ['Norway', 'Sweden', 'Finland', 'Denmark', 'Faeroe Is.', 'Aland']);
  grp('eurovest', ['Spain', 'Portugal', 'Belgium', 'Luxembourg', 'Switzerland', 'Andorra']);
  grp('eurocentro', ['Germany', 'Poland', 'Czech Rep.', 'Slovakia', 'Austria', 'Hungary', 'Liechtenstein']);
  grp('italia', ['Italy', 'Malta']);
  grp('balcani', ['Slovenia', 'Croatia', 'Bosnia and Herz.', 'Serbia', 'Montenegro', 'Albania', 'Macedonia', 'Greece', 'Bulgaria', 'Romania', 'Moldova', 'Kosovo']);
  grp('euroest', ['Ukraine', 'Belarus', 'Lithuania', 'Latvia', 'Estonia']);
  grp('maghreb', ['Morocco', 'W. Sahara', 'Algeria', 'Tunisia', 'Libya']);
  grp('egitto', ['Egypt', 'Sudan', 'Eritrea']);
  grp('sahel', ['Mauritania', 'Mali', 'Niger', 'Chad', 'Senegal', 'Gambia', 'Guinea', 'Guinea-Bissau', 'Sierra Leone', 'Liberia', "Côte d'Ivoire", 'Ghana', 'Togo', 'Benin', 'Burkina Faso', 'Nigeria', 'Cape Verde']);
  grp('cornoafrica', ['Ethiopia', 'Somalia', 'Somaliland', 'Djibouti', 'Kenya', 'Uganda', 'Tanzania', 'Rwanda', 'Burundi', 'S. Sudan']);
  grp('congo', ['Cameroon', 'Central African Rep.', 'Gabon', 'Congo', 'Dem. Rep. Congo', 'Eq. Guinea', 'São Tomé and Principe']);
  grp('sudafrica', ['Angola', 'Zambia', 'Zimbabwe', 'Mozambique', 'Malawi', 'Namibia', 'Botswana', 'South Africa', 'Lesotho', 'Swaziland']);
  grp('madagascar', ['Madagascar', 'Comoros', 'Mauritius', 'Seychelles']);
  grp('medioriente', ['Turkey', 'Syria', 'Iraq', 'Lebanon', 'Israel', 'Jordan', 'Cyprus', 'N. Cyprus', 'Palestine', 'Georgia', 'Armenia', 'Azerbaijan']);
  grp('arabia', ['Saudi Arabia', 'Yemen', 'Oman', 'United Arab Emirates', 'Qatar', 'Kuwait', 'Bahrain']);
  grp('persia', ['Iran', 'Afghanistan', 'Pakistan']);
  grp('asiacentrale', ['Kazakhstan', 'Uzbekistan', 'Turkmenistan', 'Kyrgyzstan', 'Tajikistan']);
  grp('india', ['India', 'Nepal', 'Bangladesh', 'Sri Lanka', 'Bhutan', 'Siachen Glacier']);
  grp('mongolia', ['Mongolia']);
  grp('giappone', ['Japan', 'Korea', 'Dem. Rep. Korea']);
  grp('indocina', ['Myanmar', 'Thailand', 'Lao PDR', 'Cambodia', 'Vietnam']);
  grp('indonesia', ['Malaysia', 'Brunei', 'Philippines', 'Timor-Leste', 'Singapore']);
  grp('nguinea', ['Papua New Guinea', 'Solomon Is.']);
  grp('nzelanda', ['New Zealand', 'Fiji', 'Vanuatu', 'New Caledonia']);
  grp('messico', ['Mexico']);
  grp('amcentrale', ['Guatemala', 'Belize', 'Honduras', 'El Salvador', 'Nicaragua', 'Costa Rica', 'Panama', 'Cuba', 'Haiti', 'Dominican Rep.', 'Jamaica', 'Bahamas', 'Puerto Rico', 'Trinidad and Tobago', 'Cayman Is.', 'Turks and Caicos Is.', 'Antigua and Barb.', 'Dominica', 'Saint Lucia', 'St. Vin. and Gren.', 'Grenada', 'Barbados', 'U.S. Virgin Is.', 'Curaçao', 'Montserrat']);
  grp('andenord', ['Colombia', 'Venezuela', 'Ecuador', 'Guyana', 'Suriname']);
  grp('ande', ['Peru', 'Bolivia']);
  grp('patagonia', ['Argentina', 'Uruguay', 'Paraguay', 'Falkland Is.']);
  grp('groenlandia', ['Greenland']);
  grp('cinaovest', ['']);
  CM['United States'] = (lo, la) => (lo > 0 || (la > 51 && lo < -129)) ? 'alaska' : lo < -100 ? 'usaovest' : 'usaest';
  CM['Canada'] = lo => lo < -110 ? 'canovest' : lo < -85 ? 'cancentro' : 'canest';
  CM['Russia'] = lo => lo < 0 ? 'estremo' : lo < 58 ? 'russiaeu' : lo < 90 ? 'sibovest' : lo < 122 ? 'sibcentro' : 'estremo';
  CM['China'] = lo => lo < 101 ? 'cinaovest' : 'cinaest';
  CM['Brazil'] = (lo, la) => la > -9 ? 'amazzonia' : 'brasile';
  CM['Chile'] = (lo, la) => la < -38 ? 'patagonia' : 'ande';
  CM['France'] = lo => lo < -20 ? 'andenord' : 'eurovest';
  CM['Netherlands'] = lo => lo < -20 ? 'amcentrale' : 'eurovest';
  CM['Australia'] = lo => lo < 133 ? 'ausovest' : 'ausest';
  CM['Indonesia'] = lo => lo > 134 ? 'nguinea' : 'indonesia';

  function decodeRing(r, off) {
    if (typeof r !== 'string') return r;
    const out = []; let px = off[0], py = off[1];
    for (let i = 0; i < r.length; i += 2) {
      let x = r.charCodeAt(i) - 64, y = r.charCodeAt(i + 1) - 64;
      x = (x >> 1) ^ (-(x & 1)); y = (y >> 1) ^ (-(y & 1));
      x += px; y += py; px = x; py = y; out.push([x / 1024, y / 1024]);
    }
    return out;
  }
  function rings(g) {
    const o = [];
    if (g.type === 'Polygon') g.coordinates.forEach((r, i) => o.push(decodeRing(r, g.encodeOffsets && g.encodeOffsets[i])));
    else if (g.type === 'MultiPolygon') g.coordinates.forEach((p, i) => p.forEach((r, j) => o.push(decodeRing(r, g.encodeOffsets && g.encodeOffsets[i][j]))));
    return o;
  }
  function fill(rs, cid, buf) {
    const rows = new Array(H);
    for (const ring of rs) {
      const n = ring.length;
      for (let i = 0; i < n; i++) {
        const a = ring[i], b = ring[(i + 1) % n];
        const x0 = lonX(a[0]), y0 = latY(a[1]), x1 = lonX(b[0]), y1 = latY(b[1]);
        if (y0 === y1) continue;
        const ymin = Math.min(y0, y1), ymax = Math.max(y0, y1);
        const r0 = Math.max(0, Math.ceil(ymin - 0.5)), r1 = Math.min(H - 1, Math.floor(ymax - 0.5));
        for (let r = r0; r <= r1; r++) {
          const c = r + 0.5; if (c < ymin || c >= ymax) continue;
          (rows[r] || (rows[r] = [])).push(x0 + (c - y0) * (x1 - x0) / (y1 - y0));
        }
      }
    }
    for (let r = 0; r < H; r++) {
      const xs = rows[r]; if (!xs) continue; xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const a = Math.max(0, Math.ceil(xs[k] - 0.5)), b = Math.min(W - 1, Math.floor(xs[k + 1] - 0.5));
        for (let x = a, base = r * W; x <= b; x++) buf[base + x] = cid;
      }
    }
  }
  function chamfer(seed) { // seed: Uint8Array 1 = sorgente
    const N = W * H, d = new Float32Array(N), INF = 1e9, D2 = 1.4142;
    for (let i = 0; i < N; i++) d[i] = seed[i] ? 0.5 : INF;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x; let v = d[i]; if (v === 0.5) continue;
      if (x > 0) v = Math.min(v, d[i - 1] + 1);
      if (y > 0) { v = Math.min(v, d[i - W] + 1); if (x > 0) v = Math.min(v, d[i - W - 1] + D2); if (x < W - 1) v = Math.min(v, d[i - W + 1] + D2); }
      d[i] = v;
    }
    for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) {
      const i = y * W + x; let v = d[i]; if (v === 0.5) continue;
      if (x < W - 1) v = Math.min(v, d[i + 1] + 1);
      if (y < H - 1) { v = Math.min(v, d[i + W] + 1); if (x < W - 1) v = Math.min(v, d[i + W + 1] + D2); if (x > 0) v = Math.min(v, d[i + W - 1] + D2); }
      d[i] = v;
    }
    return d;
  }

  // ---------- rumore e clima per il rilievo ----------
  function hash(x, y) { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  function vn(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function fbm(x, y, o) { let s = 0, a = .5, f = 1; for (let i = 0; i < o; i++) { s += a * vn(x * f, y * f); f *= 2.03; a *= .5; } return s; }
  const RIDGES = [
    [1.0, 3.2, [[73, 35], [78, 32], [84, 28.6], [90, 27.9], [95, 28.6]]], [0.7, 3, [[69, 38], [75, 40], [80, 42], [86, 43], [93, 43]]],
    [0.65, 5, [[78, 35], [85, 34], [92, 33], [99, 33]]], [0.9, 2.2, [[-80, 8], [-77, 1], [-78, -6], [-75, -12], [-70, -17], [-68, -23], [-69, -30], [-70, -36], [-72, -42], [-73, -50], [-71, -54]]],
    [0.7, 3.4, [[-150, 62], [-140, 61], [-130, 58], [-123, 52], [-115, 47], [-110, 42], [-107, 37], [-106, 32]]], [0.5, 2.2, [[-108, 30], [-104, 24], [-99, 19], [-96, 17]]],
    [0.75, 1.3, [[6, 44.4], [7, 46], [10, 46.6], [13.5, 47.2]]], [0.4, 0.9, [[-1.5, 43], [2.6, 42.6]]], [0.35, 1.2, [[18, 49.5], [22, 49], [25, 47.5], [25, 45.5], [22, 45]]],
    [0.6, 1.2, [[38, 44], [44, 42.6], [49, 41]]], [0.5, 2, [[44, 37], [48, 33], [52, 30], [57, 27]]], [0.35, 1.3, [[59, 67], [59, 60], [59, 53], [58, 50]]],
    [0.45, 1.5, [[-9, 31], [-4, 33], [2, 35], [8, 36]]], [0.5, 2.5, [[37, 8], [39, 12]]], [0.35, 1.6, [[30, -1], [36, -3], [35, -8]]],
    [0.3, 1.6, [[-84, 34], [-80, 37], [-76, 41], [-71, 44], [-67, 47]]], [0.4, 1.8, [[6, 59], [9, 62], [14, 66], [18, 68.5]]],
    [0.3, 1.6, [[145, -15], [147, -22], [150, -28], [149, -34], [147, -37]]], [0.5, 1.2, [[168, -45], [171, -43], [174, -41]]],
    [0.4, 2, [[86, 50], [92, 51], [100, 51]]], [0.35, 2.4, [[128, 68], [135, 63], [150, 62], [160, 63], [165, 62]]], [0.5, 1.6, [[156, 52], [159, 55], [161, 58]]],
    [0.3, 1.2, [[28, -31], [30, -28]]], [0.35, 1.2, [[136, 35], [138, 36.5], [140, 39], [141, 42]]], [0.4, 1.4, [[12, 44], [13.5, 42.5], [15.5, 40.5], [16, 38.5]]],
    [0.45, 1.6, [[138, -4], [143, -5.5], [147, -7]]], [0.35, 2, [[30, 38], [36, 38], [41, 39.5]]], [0.3, 2, [[-62, 6], [-60, 4]]], [0.4, 1.5, [[100, 1], [103, -3]]]];
  const DESERT = [[0, 24, 17, 7, 1], [20, 25, 14, 7, 1], [30, 21, 8, 8, .9], [-10, 22, 7, 6, 1], [46, 22, 9, 7, 1], [57, 30, 7, 4, .8], [71, 27, 4, 3, .7], [83, 39, 7, 3, 1],
    [105, 42, 10, 4, .8], [18, -24, 6, 7, .8], [127, -25, 12, 8, 1], [139, -26, 6, 5, .7], [-70, -23, 2.2, 6, 1], [-113, 34, 6, 5, .8], [-68, -45, 4, 6, .5], [46, 6, 5, 5, .55],
    [62, 45, 16, 5, .55], [-105, 28, 5, 4, .6], [12, 16, 26, 3, .45]];
  const JUNGLE = [[-62, -4, 14, 8, 1], [22, 0, 10, 6, 1], [112, 0, 16, 6, .9], [-86, 13, 6, 5, .7], [101, 15, 8, 8, .6], [-6, 7, 10, 3, .7], [143, -5, 8, 4, .9],
    [-42, -16, 4, 8, .5], [-75, 3, 3, 5, .6], [125, 10, 4, 6, .6], [80, 18, 6, 6, .25]];
  function blobs(B, lo, la) { let s = 0; for (const b of B) { const dx = (lo - b[0]) / b[2], dy = (la - b[1]) / b[3], q = dx * dx + dy * dy; if (q < 4) s += b[4] * Math.exp(-q * 1.4); } return Math.min(1, s); }
  function segDist(px, py, ax, ay, bx, by) { const vx = bx - ax, vy = by - ay, t = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / (vx * vx + vy * vy))); const dx = px - ax - vx * t, dy = py - ay - vy * t; return Math.sqrt(dx * dx + dy * dy); }
  function ridgeAt(lo, la) {
    let h = 0;
    for (const [I, w, pts] of RIDGES) for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i], b = pts[i + 1];
      if (lo < Math.min(a[0], b[0]) - 3 * w || lo > Math.max(a[0], b[0]) + 3 * w || la < Math.min(a[1], b[1]) - 3 * w || la > Math.max(a[1], b[1]) + 3 * w) continue;
      const d = segDist(lo, la, a[0], a[1], b[0], b[1]) / w; h = Math.max(h, I * Math.exp(-d * d));
    }
    return h;
  }
  const hx = s => [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];
  const P = {
    temp: hx('#5d7a3a'), temp2: hx('#7a8646'), boreal: hx('#2f4b2e'), tundra: hx('#8c8a6c'), steppe: hx('#a79f62'), desert: hx('#d6b37a'), desert2: hx('#c99a63'),
    jungle: hx('#21521f'), savanna: hx('#8f9446'), rock: hx('#7b6f61'), snow: hx('#eef2f5'), ice: hx('#e4ecf1'),
    shallow: hx('#3b9db0'), mid: hx('#1c6688'), deep: hx('#0b2c52')
  };
  const mix = (o, b, t) => { o[0] += (b[0] - o[0]) * t; o[1] += (b[1] - o[1]) * t; o[2] += (b[2] - o[2]) * t; };
  const sst = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

  const frame = () => new Promise(r => setTimeout(r, 0));

  // immagini NASA (Blue Marble e rilievo GEBCO), ritagliate sulla stessa proiezione della mappa
  function loadPix(src) {
    return new Promise(res => {
      const im = new Image(); im.onerror = () => res(null);
      im.onload = () => {
        try {
          const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
          const sy = (90 - LAT0) / 180 * im.height, sh = (LAT0 - LAT1) / 180 * im.height;
          g.drawImage(im, 0, sy, im.width, sh, 0, 0, W, H); res(g.getImageData(0, 0, W, H).data);
        } catch (e) { res(null); }
      };
      im.src = src;
    });
  }
  async function build(features, progress) {
    const N = W * H;
    progress(0.08, 'Disegno i confini reali');
    const cbuf = new Uint16Array(N), cmap = [], unmapped = [];
    features.forEach((f, ci) => {
      const name = f.properties.name; let m = CM[name];
      if (m === undefined) { unmapped.push(name); m = null; }
      cmap[ci] = typeof m === 'string' ? IDX[m] + 1 : m; // numero, funzione o null
      fill(rings(f.geometry), ci + 1, cbuf);
    });
    await frame();
    progress(0.25, 'Traccio i territori');
    const tid = new Uint8Array(N);
    for (let y = 0; y < H; y++) {
      const la = yLat(y + .5);
      for (let x = 0, i = y * W; x < W; x++, i++) {
        const c = cbuf[i]; if (!c) continue;
        const m = cmap[c - 1];
        tid[i] = m === null ? 255 : typeof m === 'number' ? m : IDX[m(xLon(x + .5), la)] + 1;
      }
    }
    // confini, adiacenze
    const seedB = new Uint8Array(N), seedC = new Uint8Array(N), pairs = {};
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, a = tid[i];
      if (x < W - 1) { const b = tid[i + 1]; if (a !== b) { seedB[i] = seedB[i + 1] = 1; if ((a > 0) !== (b > 0)) seedC[i] = seedC[i + 1] = 1; if (a && b && a < 255 && b < 255) { const k = Math.min(a, b) * 64 + Math.max(a, b); pairs[k] = (pairs[k] || 0) + 1; } } }
      if (y < H - 1) { const b = tid[i + W]; if (a !== b) { seedB[i] = seedB[i + W] = 1; if ((a > 0) !== (b > 0)) seedC[i] = seedC[i + W] = 1; if (a && b && a < 255 && b < 255) { const k = Math.min(a, b) * 64 + Math.max(a, b); pairs[k] = (pairs[k] || 0) + 1; } } }
    }
    await frame();
    progress(0.38, 'Calcolo coste e frontiere');
    const dB = chamfer(seedB); await frame();
    const dC = chamfer(seedC); await frame();
    const ADJ = TERR.map(() => new Set());
    for (const k in pairs) if (pairs[k] >= 3) { const a = Math.floor(k / 64) - 1, b = k % 64 - 1; ADJ[a].add(b); ADJ[b].add(a); }
    for (const [a, b] of SEA) { ADJ[IDX[a]].add(IDX[b]); ADJ[IDX[b]].add(IDX[a]); }
    // centro: punto più interno di ogni territorio
    const best = TERR.map(() => ({ d: -1, x: 0, y: 0, n: 0 }));
    for (let i = 0; i < N; i++) { const t = tid[i]; if (!t || t === 255) continue; const b = best[t - 1]; b.n++; if (dB[i] > b.d) { b.d = dB[i]; b.x = i % W; b.y = (i / W) | 0; } }
    TERR.forEach((t, i) => { t.cx = best[i].x + .5; t.cy = best[i].y + .5; t.r = best[i].d; t.area = best[i].n; t.adj = [...ADJ[i]].sort((a, b) => a - b); });

    progress(0.45, 'Carico la Terra vista dal satellite');
    const [SAT, ELV] = await Promise.all([loadPix('img/terra.jpg'), loadPix('img/rilievo.jpg')]);
    progress(0.5, 'Modello il rilievo');
    // griglia ridotta per montagne e climi
    const QW = W / 4, QH = Math.ceil(H / 4), qR = new Float32Array(QW * QH), qA = new Float32Array(QW * QH), qJ = new Float32Array(QW * QH);
    for (let y = 0; y < QH; y++) for (let x = 0; x < QW; x++) {
      const lo = xLon(x * 4 + 2), la = yLat(y * 4 + 2), i = y * QW + x;
      qR[i] = ridgeAt(lo, la); qA[i] = blobs(DESERT, lo, la); qJ[i] = blobs(JUNGLE, lo, la);
    }
    const samp = (A, x, y) => { const fx = Math.min(QW - 1.001, Math.max(0, x / 4 - .5)), fy = Math.min(QH - 1.001, Math.max(0, y / 4 - .5)), xi = fx | 0, yi = fy | 0, u = fx - xi, v = fy - yi, i = yi * QW + xi; return A[i] * (1 - u) * (1 - v) + A[i + 1] * u * (1 - v) + A[i + QW] * (1 - u) * v + A[i + QW + 1] * u * v; };
    await frame();
    const hgt = new Float32Array(N);
    const greenIdx = IDX.groenlandia + 1;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x; if (!tid[i]) continue;
        if (ELV) { const e = ELV[i * 4] / 255; hgt[i] = .85 * Math.pow(e, .95) * Math.min(1, dC[i] / 9 + .15) + fbm(x / 6, y / 6, 2) * .012; continue; }
        const r = samp(qR, x, y);
        let h = fbm(x / 70, y / 70, 4) * .1 + fbm(x / 14, y / 14, 3) * .05;
        if (r > .01) { const rn = 1 - Math.abs(2 * fbm(x / 22, y / 22, 4) - 1); h += r * (.45 + .8 * rn * rn); }
        if (tid[i] === greenIdx) h += Math.min(1, dC[i] / 40) * .25;
        hgt[i] = h * Math.min(1, dC[i] / 3 + .35);
      }
      if (y % 200 === 0) { progress(0.5 + 0.2 * y / H, 'Modello il rilievo'); await frame(); }
    }
    progress(0.72, 'Dipingo terre e mari');
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d'), img = g.createImageData(W, H), px = img.data, c = [0, 0, 0];
    for (let y = 0; y < H; y++) {
      const la = yLat(y + .5), al = Math.abs(la);
      for (let x = 0; x < W; x++) {
        const i = y * W + x, o = i * 4, t = tid[i];
        if (!t && SAT) {
          const k = 1.25; px[o] = Math.min(255, SAT[o] * k + 4); px[o + 1] = Math.min(255, SAT[o + 1] * k + 8); px[o + 2] = Math.min(255, SAT[o + 2] * k + 14); px[o + 3] = 255; continue;
        }
        if (t && SAT) {
          let r = SAT[o], gg = SAT[o + 1], b = SAT[o + 2];
          const l = (r + gg + b) / 3; r = l + (r - l) * 1.12; gg = l + (gg - l) * 1.12; b = l + (b - l) * 1.12; // un filo più di colore
          const hW = x > 0 ? hgt[i - 1 - W] || 0 : hgt[i], hE = hgt[i + 1 + W] || 0;
          const sh = Math.max(.7, Math.min(1.3, 1.08 + (hW - hE) * 3));
          px[o] = Math.min(255, Math.max(0, r * sh)); px[o + 1] = Math.min(255, Math.max(0, gg * sh)); px[o + 2] = Math.min(255, Math.max(0, b * sh)); px[o + 3] = 255; continue;
        }
        if (!t) {
          const d = dC[i], n = vn(x / 40, y / 40) * .5 + vn(x / 9, y / 9) * .25;
          c[0] = P.shallow[0]; c[1] = P.shallow[1]; c[2] = P.shallow[2];
          mix(c, P.mid, sst(1, 10, d + n * 4)); mix(c, P.deep, sst(12, 70, d + n * 18));
          if (al > 62) mix(c, [70, 98, 118], sst(62, 78, al) * .6);
          const k = .92 + n * .16; px[o] = c[0] * k; px[o + 1] = c[1] * k; px[o + 2] = c[2] * k; px[o + 3] = 255; continue;
        }
        const h = hgt[i], A = samp(qA, x, y), J = samp(qJ, x, y), n1 = vn(x / 18, y / 18), n2 = vn(x / 5, y / 5);
        c[0] = P.temp[0]; c[1] = P.temp[1]; c[2] = P.temp[2];
        mix(c, P.temp2, n1 * .6);
        mix(c, P.boreal, sst(46, 58, al) * (1 - A));
        mix(c, P.tundra, sst(60, 70, al));
        if (al < 28) mix(c, P.savanna, .45 * (1 - J));
        mix(c, P.steppe, sst(.12, .45, A) * .85);
        mix(c, n1 > .5 ? P.desert : P.desert2, sst(.4, .85, A + (n1 - .5) * .2));
        mix(c, P.jungle, sst(.15, .7, J));
        mix(c, P.rock, sst(.32, .7, h));
        const ice = t === greenIdx ? sst(2, 14, dC[i] + n2 * 6) : 0;
        mix(c, P.snow, Math.max(sst(.7, .95, h + sst(55, 75, al) * .25 + (n2 - .5) * .1), ice, sst(77, 82, al) * .9));
        const hW = x > 0 ? hgt[i - 1 - W] || 0 : h, hE = hgt[i + 1 + W] || 0;
        const sh = Math.max(.5, Math.min(1.45, 1 + (hW - hE) * 7 + (n2 - .5) * .06));
        px[o] = Math.min(255, c[0] * sh); px[o + 1] = Math.min(255, c[1] * sh); px[o + 2] = Math.min(255, c[2] * sh); px[o + 3] = 255;
      }
      if (y % 200 === 0) { progress(0.72 + 0.2 * y / H, 'Dipingo terre e mari'); await frame(); }
    }
    g.putImageData(img, 0, 0);
    const dist = new Uint8Array(N);
    for (let i = 0; i < N; i++) dist[i] = Math.min(255, dB[i] * 24);
    if (unmapped.length) console.info('Terre neutrali:', unmapped.join(', '));
    progress(0.95, 'Preparo il tabellone');
    return { canvas: cv, tid, dist, hgt };
  }

  window.MAPDATA = { W, H, LAT0, LAT1, CONTS, TERR, IDX, N: TERR.length, SEA: SEA.map(([a, b]) => [IDX[a], IDX[b]]), build, lonX, latY,
    contOf: i => CONTS.findIndex(c => c.k === TERR[i].c) };
})();
