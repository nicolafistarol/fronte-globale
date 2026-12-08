/* Fronte Globale — tabellone 3D, carri armati, effetti cinematografici */
(function () {
  const M = window.MAPDATA, BW = 36, BH = BW * M.H / M.W;
  const SC = { hooks: {} };
  let R, scene, cam, boardMat, labelsEl, flash, ray = new THREE.Raycaster(), tidArr;
  const tv = [], parts = [], clouds = [];
  const ownData = new Uint8Array(64 * 4), stData = new Uint8Array(64 * 4), ownCur = new Float32Array(64 * 4), ownTgt = new Float32Array(64 * 4);
  let ownTex, stTex, ownDirty = true;
  let pcol = [], bodyMats = [], geo = {}, mats = {}, T = {};
  const C = { tx: 0, tz: .6, d: 30, p: 1.02, y: 0, ty: 0 }, G = { ...C };
  let hemi, key, dayT = .3, dayG = .3; // ora del giorno: 0 mezzanotte, .25 alba, .5 mezzogiorno, .75 tramonto
  let cmd = false, scars = [];
  let orbit = 0, shakeA = 0, menu = false, home = null, homeTimer = 0, time = 0;
  const dispOwn = [], dispArm = [];

  const w2 = (px, py) => new THREE.Vector3((px / M.W - .5) * BW, 0, (py / M.H - .5) * BH);
  const wait = ms => new Promise(r => setTimeout(r, ms));
  // ---------- rilievo 3D ----------
  const GX = 768, GY = Math.round(GX * M.H / M.W), HS = .6, LAND = .035;
  let HG = null; // altezze della griglia (GX+1)*(GY+1)
  function hAt(x, z) {
    if (!HG) return 0;
    const fx = Math.min(GX - .001, Math.max(0, (x / BW + .5) * GX)), fz = Math.min(GY - .001, Math.max(0, (z / BH + .5) * GY));
    const xi = fx | 0, zi = fz | 0, u = fx - xi, v = fz - zi, i = zi * (GX + 1) + xi;
    return HG[i] * (1 - u) * (1 - v) + HG[i + 1] * u * (1 - v) + HG[i + GX + 1] * (1 - u) * v + HG[i + GX + 2] * u * v;
  }
  function buildHeights(B) {
    HG = new Float32Array((GX + 1) * (GY + 1));
    const sx = (M.W - 1) / GX, sy = (M.H - 1) / GY;
    for (let j = 0; j <= GY; j++) for (let i = 0; i <= GX; i++) {
      const cx = i * sx, cy = j * sy; let h = 0, land = 0, n = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const x = Math.min(M.W - 1, Math.max(0, Math.round(cx + dx * sx * .5))), y = Math.min(M.H - 1, Math.max(0, Math.round(cy + dy * sy * .5))), k = y * M.W + x;
        n++; if (B.tid[k]) { land++; h += B.hgt[k]; }
      }
      HG[j * (GX + 1) + i] = land ? (h / land) * HS * (land / n) + LAND * (land / n) : -.025;
    }
    // piazzole piane al centro di ogni territorio, così le unità poggiano bene
    M.TERR.forEach(t => {
      const wx = (t.cx / M.W - .5) * BW, wz = (t.cy / M.H - .5) * BH, rw = t.r * BW / M.W, R = Math.max(.45, Math.min(.85, rw * 1.1));
      const gi = (wx / BW + .5) * GX, gj = (wz / BH + .5) * GY, ri = R / BW * GX + 1, rj = R / BH * GY + 1;
      let base = 0, n = 0;
      for (let j = Math.max(0, gj - ri | 0); j <= Math.min(GY, gj + ri | 0); j++) for (let i = Math.max(0, gi - ri | 0); i <= Math.min(GX, gi + ri | 0); i++) {
        const d = Math.hypot((i - gi) / GX * BW, (j - gj) / GY * BH); if (d < R * .6) { base += HG[j * (GX + 1) + i]; n++; }
      }
      base = Math.max(LAND, Math.min(.16, n ? base / n : LAND));
      for (let j = Math.max(0, gj - ri | 0); j <= Math.min(GY, gj + ri | 0); j++) for (let i = Math.max(0, gi - ri | 0); i <= Math.min(GX, gi + ri | 0); i++) {
        const d = Math.hypot((i - gi) / GX * BW, (j - gj) / GY * BH), k = j * (GX + 1) + i; if (d >= R || HG[k] < 0) continue;
        const w = d < R * .6 ? 1 : 1 - (d - R * .6) / (R * .4), q = w * w * (3 - 2 * w);
        HG[k] = HG[k] * (1 - q) + base * q;
      }
    });
  }
  const rnd = (a, b) => a + Math.random() * (b - a);

  // ---------- texture procedurali ----------
  function radial(stops, size = 128) {
    const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d');
    const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    stops.forEach(([o, col]) => gr.addColorStop(o, col)); g.fillStyle = gr; g.fillRect(0, 0, size, size);
    const t = new THREE.CanvasTexture(c); return t;
  }
  function smokeTexture() {
    const s = 128, c = document.createElement('canvas'); c.width = c.height = s; const g = c.getContext('2d');
    for (let i = 0; i < 14; i++) {
      const x = s / 2 + rnd(-22, 22), y = s / 2 + rnd(-22, 22), r = rnd(18, 40);
      const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
    return new THREE.CanvasTexture(c);
  }
  function woodTexture(w, h, base, dark) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) {
      const y = Math.random() * h, a = rnd(.03, .12); g.strokeStyle = `rgba(${dark},${a})`; g.lineWidth = rnd(.5, 3);
      g.beginPath(); g.moveTo(0, y); for (let x = 0; x <= w; x += 32) g.lineTo(x, y + Math.sin(x / rnd(60, 200) + i) * rnd(1, 5)); g.stroke();
    }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
  }
  function camoTexture() {
    const s = 256, c = document.createElement('canvas'); c.width = c.height = s; const g = c.getContext('2d');
    g.fillStyle = '#d8d8d8'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 40; i++) { g.fillStyle = Math.random() < .5 ? 'rgba(120,120,120,.35)' : 'rgba(255,255,255,.25)'; g.beginPath(); const x = rnd(0, s), y = rnd(0, s); g.ellipse(x, y, rnd(10, 40), rnd(6, 20), rnd(0, 3), 0, 7); g.fill(); }
    for (let i = 0; i < 2000; i++) { g.fillStyle = `rgba(0,0,0,${rnd(0, .08)})`; g.fillRect(rnd(0, s), rnd(0, s), 2, 2); }
    // usura: graffi chiari, colature di ruggine e fango in basso
    for (let i = 0; i < 160; i++) { g.strokeStyle = `rgba(255,255,255,${rnd(.05, .18)})`; g.lineWidth = rnd(.5, 1.2); g.beginPath(); const x = rnd(0, s), y = rnd(0, s); g.moveTo(x, y); g.lineTo(x + rnd(-8, 8), y + rnd(-3, 3)); g.stroke(); }
    for (let i = 0; i < 50; i++) { g.fillStyle = `rgba(90,50,20,${rnd(.08, .2)})`; g.fillRect(rnd(0, s), rnd(0, s), rnd(1, 3), rnd(6, 22)); }
    const mud = g.createLinearGradient(0, s * .65, 0, s); mud.addColorStop(0, 'rgba(70,55,35,0)'); mud.addColorStop(1, 'rgba(70,55,35,.45)'); g.fillStyle = mud; g.fillRect(0, s * .65, s, s * .35);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
  }

  // ---------- geometrie del carro ----------
  function merge(list) {
    const parts = list.map(g => g.index ? g.toNonIndexed() : g);
    let n = 0; parts.forEach(g => n += g.attributes.position.count);
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2); let o = 0;
    parts.forEach(g => {
      pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3);
      if (g.attributes.uv) uv.set(g.attributes.uv.array, o * 2); o += g.attributes.position.count;
    });
    const m = new THREE.BufferGeometry();
    m.setAttribute('position', new THREE.BufferAttribute(pos, 3)); m.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); m.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    m.computeBoundingSphere(); return m;
  }
  function buildTankGeo() {
    const hs = new THREE.Shape(); hs.moveTo(-.25, .045); hs.lineTo(.19, .045); hs.lineTo(.27, .085); hs.lineTo(.215, .122); hs.lineTo(-.225, .122); hs.lineTo(-.262, .095); hs.closePath();
    const hull = new THREE.ExtrudeGeometry(hs, { depth: .2, bevelEnabled: true, bevelSize: .007, bevelThickness: .007, bevelSegments: 1, curveSegments: 1 }); hull.translate(0, 0, -.1);
    const skirtL = new THREE.BoxGeometry(.46, .022, .05); skirtL.translate(-.01, .1, .125);
    const skirtR = skirtL.clone(); skirtR.translate(0, 0, -.25);
    const box = new THREE.BoxGeometry(.07, .03, .16); box.translate(-.2, .135, 0);
    const ts = new THREE.Shape(); ts.moveTo(.125, 0); ts.lineTo(.065, .074); ts.lineTo(-.085, .08); ts.lineTo(-.13, .045); ts.lineTo(-.13, -.045); ts.lineTo(-.085, -.08); ts.lineTo(.065, -.074); ts.closePath();
    const tur = new THREE.ExtrudeGeometry(ts, { depth: .055, bevelEnabled: true, bevelSize: .012, bevelThickness: .012, bevelSegments: 2, curveSegments: 1 }); tur.rotateX(-Math.PI / 2); tur.translate(0, .012, 0);
    const mant = new THREE.BoxGeometry(.04, .045, .07); mant.translate(.13, .04, 0);
    const bar = new THREE.CylinderGeometry(.011, .015, .3, 10); bar.rotateZ(Math.PI / 2); bar.translate(.29, .042, 0);
    const brake = new THREE.CylinderGeometry(.018, .018, .035, 10); brake.rotateZ(Math.PI / 2); brake.translate(.44, .042, 0);
    const hatch = new THREE.CylinderGeometry(.026, .03, .016, 12); hatch.translate(-.035, .083, .035);
    const scope = new THREE.BoxGeometry(.03, .02, .025); scope.translate(.02, .084, -.04);
    const trL = new THREE.BoxGeometry(.5, .07, .055); trL.translate(0, .04, .122);
    const trR = trL.clone(); trR.translate(0, 0, -.244);
    const wheels = [];
    for (let i = 0; i < 6; i++) for (const z of [.126, -.126]) { const w = new THREE.CylinderGeometry(.032, .032, .058, 10); w.rotateX(Math.PI / 2); w.translate(-.2 + i * .08, .035, z); wheels.push(w); }
    const exL = new THREE.CylinderGeometry(.012, .012, .05, 8); exL.rotateZ(Math.PI / 2); exL.translate(-.27, .1, .055);
    const exR = exL.clone(); exR.translate(0, 0, -.11);
    const fend = new THREE.BoxGeometry(.06, .008, .25); fend.translate(.22, .118, 0);
    const lights = [new THREE.CylinderGeometry(.009, .009, .012, 8), new THREE.CylinderGeometry(.009, .009, .012, 8)]; lights[0].rotateZ(Math.PI / 2); lights[0].translate(.25, .108, .08); lights[1].rotateZ(Math.PI / 2); lights[1].translate(.25, .108, -.08);
    const spare = []; for (let i = 0; i < 4; i++) { const b = new THREE.BoxGeometry(.03, .008, .07); b.rotateZ(-.45); b.translate(.18 + i * .012, .1 + i * .006, 0); spare.push(b); }
    geo.body = merge([hull, skirtL, skirtR, box, exL, exR, fend, ...lights, ...spare]);
    const mg = new THREE.CylinderGeometry(.004, .004, .08, 6); mg.rotateZ(Math.PI / 2); mg.translate(.0, .108, .035);
    const mgb = new THREE.BoxGeometry(.03, .016, .012); mgb.translate(-.035, .104, .035);
    const bin = new THREE.BoxGeometry(.05, .04, .13); bin.translate(-.15, .04, 0);
    const smk = []; for (const z of [.065, -.065]) for (let i = 0; i < 3; i++) { const c = new THREE.CylinderGeometry(.006, .006, .022, 6); c.rotateZ(-1.1); c.translate(.06 + i * .012, .062, z * (1 + i * .05)); smk.push(c); }
    geo.tur = merge([tur, mant, bar, brake, hatch, scope, mg, mgb, bin, ...smk]);
    geo.ant = new THREE.CylinderGeometry(.0018, .0025, .26, 4); geo.ant.translate(0, .13, 0);
    const idl = []; for (const z of [.126, -.126]) { const a = new THREE.CylinderGeometry(.03, .03, .056, 10); a.rotateX(Math.PI / 2); a.translate(.23, .06, z); const b = a.clone(); b.translate(-.47, 0, 0); idl.push(a, b); }
    geo.run = merge([...wheels, ...idl]);
    geo.tread = merge([trL, trR]);
    geo.shadow = new THREE.PlaneGeometry(.75, .5); geo.shadow.rotateX(-Math.PI / 2);
    // fante con elmetto e fucile, rivolto verso +x
    const B = (w, h, d, x, y, z, rz = 0) => { const b = new THREE.BoxGeometry(w, h, d); if (rz) b.rotateZ(rz); b.translate(x, y, z); return b; };
    const helm = new THREE.SphereGeometry(.036, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2); helm.scale(1, .75, 1); helm.translate(0, .222, 0);
    const brim = new THREE.CylinderGeometry(.05, .05, .006, 14); brim.translate(0, .222, 0);
    geo.solBody = merge([B(.032, .105, .034, .022, .055, .028, -.18), B(.032, .105, .034, -.016, .055, -.028, .14), B(.06, .095, .085, 0, .148, 0),
      B(.036, .065, .07, -.048, .152, 0), B(.1, .026, .026, .042, .176, .034, .1), B(.085, .026, .026, .05, .172, -.03, -.05), helm, brim]);
    geo.solHead = new THREE.SphereGeometry(.026, 10, 8); geo.solHead.translate(.006, .205, 0);
    geo.solBoots = merge([B(.045, .02, .036, .03, .01, .028), B(.045, .02, .036, -.008, .01, -.028)]);
    geo.rifle = merge([B(.2, .013, .013, .06, 0, 0), B(.07, .022, .016, -.045, -.008, 0), B(.05, .004, .004, .185, .002, 0)]);
    geo.solShadow = new THREE.PlaneGeometry(.22, .18); geo.solShadow.rotateX(-Math.PI / 2);
    // cannone da campagna: ruote a raggi, scudo, coda, canna con recuperatore
    const wheel = r => { const parts = [new THREE.TorusGeometry(r, .009, 6, 20)]; for (let k = 0; k < 6; k++) { const sp = new THREE.CylinderGeometry(.004, .004, r * 2, 4); sp.rotateZ(k * Math.PI / 6); parts.push(sp); } const hub = new THREE.CylinderGeometry(.016, .016, .03, 8); hub.rotateX(Math.PI / 2); parts.push(hub); return merge(parts); };
    const wl = wheel(.085); wl.translate(0, .085, .1); const wr = wheel(.085); wr.translate(0, .085, -.1);
    const axle = new THREE.CylinderGeometry(.008, .008, .22, 6); axle.rotateX(Math.PI / 2); axle.translate(0, .085, 0);
    geo.gunRun = merge([wl, wr, axle]);
    geo.gunBody = merge([B(.012, .12, .19, .035, .13, 0), B(.32, .03, .035, -.16, .055, 0, .25), B(.05, .02, .07, -.31, .015, 0), B(.07, .035, .06, 0, .1, 0)]);
    const bar2 = new THREE.CylinderGeometry(.013, .019, .34, 10); bar2.rotateZ(Math.PI / 2); bar2.translate(.12, 0, 0);
    const rec = new THREE.CylinderGeometry(.013, .013, .2, 8); rec.rotateZ(Math.PI / 2); rec.translate(.06, -.025, 0);
    geo.gunBarrel = merge([bar2, rec, B(.06, .04, .04, -.06, 0, 0)]);
    geo.gunShadow = new THREE.PlaneGeometry(.6, .32); geo.gunShadow.rotateX(-Math.PI / 2);
    // biplano
    const fus = new THREE.CylinderGeometry(.045, .02, .5, 10); fus.rotateZ(Math.PI / 2); fus.translate(-.05, 0, 0);
    const nose = new THREE.CylinderGeometry(.05, .05, .07, 12); nose.rotateZ(Math.PI / 2); nose.translate(.22, 0, 0);
    geo.planeBody = merge([fus, B(.13, .008, .7, .06, .085, 0), B(.12, .008, .62, .07, -.045, 0), B(.09, .006, .22, -.27, .01, 0), B(.07, .08, .006, -.28, .05, 0)]);
    geo.planeDark = merge([nose, B(.008, .13, .008, .06, .02, .2), B(.008, .13, .008, .06, .02, -.2), B(.008, .13, .008, .1, .02, .2), B(.008, .13, .008, .1, .02, -.2),
      B(.006, .07, .006, .09, -.08, .06), B(.006, .07, .006, .09, -.08, -.06), (() => { const w = new THREE.CylinderGeometry(.025, .025, .012, 10); w.rotateX(Math.PI / 2); return merge([w.clone().translate(.09, -.115, .07), w.translate(.09, -.115, -.07)]); })()]);
    geo.prop = B(.006, .17, .02, .26, 0, 0);
  }
  function unit(kind, p) {
    if (kind === 'tank') return makeTank(p);
    const g = new THREE.Group(), tg = new THREE.Group(), tip = new THREE.Object3D(); let colored, sh;
    if (kind === 'inf') {
      const body = new THREE.Mesh(geo.solBody, bodyMats[p]);
      g.add(body, new THREE.Mesh(geo.solHead, mats.skin), new THREE.Mesh(geo.solBoots, mats.run));
      tg.position.set(.03, .182, .005); tg.add(new THREE.Mesh(geo.rifle, mats.wood)); tip.position.set(.21, 0, 0);
      sh = new THREE.Mesh(geo.solShadow, mats.shadow); colored = [body];
      g.userData = { fs: .35, rk: .4, snd: 'rifle' };
    } else {
      const body = new THREE.Mesh(geo.gunBody, bodyMats[p]), bar = new THREE.Mesh(geo.gunBarrel, bodyMats[p]);
      g.add(body, new THREE.Mesh(geo.gunRun, mats.wood));
      tg.position.set(.02, .13, 0); tg.rotation.z = .14; tg.add(bar); tip.position.set(.3, 0, 0);
      sh = new THREE.Mesh(geo.gunShadow, mats.shadow); colored = [body, bar];
      g.userData = { fs: 1.3, rk: 1.6, snd: 'big' };
    }
    tg.add(tip); tg.userData.bx = tg.position.x; sh.position.y = .012; sh.renderOrder = 1; g.add(sh, tg);
    Object.assign(g.userData, { tur: tg, tip, colored, owner: p, kind });
    return g;
  }
  function makeTank(p) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(geo.body, bodyMats[p]); const run = new THREE.Mesh(geo.run, mats.run); const tread = new THREE.Mesh(geo.tread, mats.tread); g.add(tread);
    const tg = new THREE.Group(); tg.position.set(-.02, .122, 0); const tur = new THREE.Mesh(geo.tur, bodyMats[p]); tg.add(tur);
    const tip = new THREE.Object3D(); tip.position.set(.47, .042, 0); tg.add(tip);
    const ant = new THREE.Mesh(geo.ant, mats.run); ant.position.set(-.09, .07, -.05); tg.add(ant);
    const sh = new THREE.Mesh(geo.shadow, mats.shadow); sh.position.y = .012; sh.renderOrder = 1;
    g.add(sh, run, body, tg); tg.userData.bx = -.02; g.userData = { tur: tg, tip, ant, colored: [body, tur], owner: p, kind: 'tank', fs: 1, rk: 1, ph: Math.random() * 9, ex: Math.random() * 3 };
    return g;
  }
  function setTankOwner(t, p) { t.userData.colored.forEach(m => m.material = bodyMats[p]); t.userData.owner = p; }

  // ---------- tabellone ----------
  const VS = `varying vec2 vUv; varying vec3 vW; varying vec3 vN; void main(){ vUv=vec2(uv.x,1.-uv.y); vN=normal; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;
  const FS = `
  uniform sampler2D tCol,tId,tDist,tOwn,tSt; uniform float uT; uniform vec3 uCam; uniform vec3 uL; uniform vec4 uDay; uniform vec4 uFl;
  varying vec2 vUv; varying vec3 vW; varying vec3 vN;
  float h21(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
  float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+1.),f.x),f.y);}
  void main(){
    vec3 col=texture2D(tCol,vUv).rgb;
    float id=floor(texture2D(tId,vUv).r*255.+.5);
    float d=texture2D(tDist,vUv).r*255./24.;
    vec3 V=normalize(uCam-vW), L=normalize(uL);
    if(id<.5){
      vec2 p=vW.xz*2.6; float amp=clamp(1.35-length(uCam-vW)/20.,.0,1.);
      float n1=mix(.5,vn(p+vec2(uT*.32,uT*.18)),amp), n2=mix(.5,vn(p*1.9-vec2(uT*.22,-uT*.29)),amp), n3=mix(.5,vn(p*5.3+uT*.6),amp*amp);
      vec3 N=normalize(vec3((n1-.5)*.22+(n3-.5)*.08,1.,(n2-.5)*.22));
      vec3 Hh=normalize(L+V); float sp=pow(max(dot(N,Hh),0.),160.)*.4;
      float fr=pow(1.-max(dot(N,V),0.),4.)*.22;
      col=col*(.9+.16*n1)+vec3(1.,.92,.78)*sp+vec3(.45,.6,.75)*fr;
      col+=vec3(.75,.85,.9)*smoothstep(1.8,.3,d)*.28*(.55+.45*sin(uT*1.4+vW.x*7.+vW.z*5.));
    } else if(id<254.5){
      vec2 lu=vec2((id-.5)/64.,.5);
      vec4 o=texture2D(tOwn,lu); vec4 st=texture2D(tSt,lu);
      vec3 NN=normalize(vN); float df=max(dot(NN,L),0.);
      col*=.5+.62*df+.18*NN.y;
      col+=vec3(1.,.95,.85)*smoothstep(.13,.3,vW.y)*.05;
      float lum=dot(col,vec3(.3,.59,.11));
      // il terreno resta col colore vero del satellite: il possesso si vede da carri e cartellini
      col*=.96+.08*vn(vW.xz*38.);
      col+=vec3(1.,.95,.8)*st.r*.14;
      col=mix(col,vec3(1.,.86,.45),st.g*exp(-d*.28)*.85);
      col=mix(col,vec3(1.,.32,.2),st.b*exp(-d*.25)*(.5+.3*sin(uT*5.)));
      col*=1.-st.a*.5;
      float b=1.-smoothstep(.3,1.3,d);
      col=mix(col,vec3(.07,.06,.05),b*.55);
    } else {
      vec3 NN=normalize(vN); col*=.55+.6*max(dot(NN,L),0.)+.15*NN.y;
      float b=1.-smoothstep(.3,1.1,d); col=mix(col*.85,vec3(.1),b*.4);
    }
    vec2 q=(vUv-.5)*vec2(1.,.55); col*=1.04-.25*dot(q,q);
    col*=uDay.rgb; // luce del giorno / crepuscolo / notte
    vec3 fd=vW-uFl.xyz; col+=vec3(1.,.62,.28)*uFl.w/(1.+dot(fd,fd)*5.); // bagliore delle esplosioni sul terreno
    gl_FragColor=vec4(col,1.);
  }`;

  function buildBoard(B) {
    const ct = new THREE.CanvasTexture(B.canvas); ct.flipY = false; ct.anisotropy = R.capabilities.getMaxAnisotropy();
    ct.minFilter = THREE.LinearMipmapLinearFilter;
    const it = new THREE.DataTexture(B.tid, M.W, M.H, THREE.LuminanceFormat); it.minFilter = it.magFilter = THREE.NearestFilter; it.generateMipmaps = false; it.needsUpdate = true;
    const dt = new THREE.DataTexture(B.dist, M.W, M.H, THREE.LuminanceFormat); dt.minFilter = dt.magFilter = THREE.LinearFilter; dt.generateMipmaps = false; dt.needsUpdate = true;
    ownTex = new THREE.DataTexture(ownData, 64, 1, THREE.RGBAFormat); ownTex.minFilter = ownTex.magFilter = THREE.NearestFilter;
    stTex = new THREE.DataTexture(stData, 64, 1, THREE.RGBAFormat); stTex.minFilter = stTex.magFilter = THREE.NearestFilter;
    boardMat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: { tCol: { value: ct }, tId: { value: it }, tDist: { value: dt }, tOwn: { value: ownTex }, tSt: { value: stTex }, uT: { value: 0 }, uCam: { value: new THREE.Vector3() }, uL: { value: new THREE.Vector3(-.45, .8, -.35) }, uDay: { value: new THREE.Vector4(1, 1, 1, 1) }, uFl: { value: new THREE.Vector4(0, 0, 0, 0) } } });
    const pg = new THREE.PlaneGeometry(BW, BH, GX, GY); pg.rotateX(-Math.PI / 2);
    const pa = pg.attributes.position;
    for (let k = 0; k < pa.count; k++) pa.setY(k, hAt(pa.getX(k), pa.getZ(k)));
    pg.computeVertexNormals();
    const plane = new THREE.Mesh(pg, boardMat); scene.add(plane);
    // il mondo come un plastico: fianchi di roccia e terra sotto la superficie
    const side = document.createElement('canvas'); side.width = 8; side.height = 256; const sg = side.getContext('2d');
    const gr = sg.createLinearGradient(0, 0, 0, 256);
    [[0, '#3d4a2c'], [.05, '#4a3a26'], [.2, '#5b4630'], [.45, '#3e3226'], [.7, '#2c2620'], [1, '#14110e']].forEach(([o, c]) => gr.addColorStop(o, c));
    sg.fillStyle = gr; sg.fillRect(0, 0, 8, 256);
    for (let y = 0; y < 256; y += 2) { sg.fillStyle = `rgba(0,0,0,${Math.random() * .18})`; sg.fillRect(0, y, 8, 1 + Math.random() * 2); }
    const sideMat = new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(side), roughness: .95, side: THREE.DoubleSide });
    const DEP = 1.6, edge = (pts) => {
      const n = pts.length, v = new Float32Array(n * 6), uv = new Float32Array(n * 4), idx = [];
      pts.forEach(([x, z], k) => { const h = Math.max(-.025, hAt(x, z)); v.set([x, h, z, x, -DEP, z], k * 6); uv.set([0, 0, 0, 1], k * 4); if (k) { const a = (k - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } });
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(v, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      scene.add(new THREE.Mesh(g, sideMat));
    };
    const ex = [], ez = [];
    for (let i = 0; i <= GX; i++) ex.push(-BW / 2 + BW * i / GX);
    for (let j = 0; j <= GY; j++) ez.push(-BH / 2 + BH * j / GY);
    const e = .0005;
    edge(ex.map(x => [x, -BH / 2 + e])); edge(ex.map(x => [x, BH / 2 - e])); edge(ez.map(z => [-BW / 2 + e, z])); edge(ez.map(z => [BW / 2 - e, z]));
    // acqua vista di lato: una lastra azzurra appena sotto la superficie
    const wm = new THREE.MeshStandardMaterial({ color: 0x0d3550, roughness: .3, metalness: .1, transparent: true, opacity: .55 });
    [[BW, .06, 0, -BH / 2 + .03], [BW, .06, 0, BH / 2 - .03]].forEach(([w, d, x, z]) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, .05, d), wm); m.position.set(x, -.03, z); scene.add(m); });
    const base = new THREE.Mesh(new THREE.BoxGeometry(BW, .05, BH), new THREE.MeshStandardMaterial({ color: 0x0e0c0a })); base.position.y = -DEP; scene.add(base);
    // collegamenti marittimi
    const lm = new THREE.LineDashedMaterial({ color: 0xf3ead8, dashSize: .16, gapSize: .12, transparent: true, opacity: .55 });
    M.SEA.forEach(([a, b]) => {
      const A = tv[a].pos, Bp = tv[b].pos; let segs = [[A, Bp]];
      if (Math.abs(A.x - Bp.x) > BW / 2) {
        const [l, r] = A.x < Bp.x ? [A, Bp] : [Bp, A], span = (l.x + BW / 2) + (BW / 2 - r.x), zm = l.z + (r.z - l.z) * ((l.x + BW / 2) / span);
        segs = [[l, new THREE.Vector3(-BW / 2, 0, zm)], [r, new THREE.Vector3(BW / 2, 0, zm)]];
      }
      segs.forEach(([p, q]) => {
        const pts = []; for (let i = 0; i <= 24; i++) { const t = i / 24; pts.push(new THREE.Vector3(p.x + (q.x - p.x) * t, .03 + Math.max(0, (p.y || 0) + ((q.y || 0) - (p.y || 0)) * t) + Math.sin(t * Math.PI) * .14, p.z + (q.z - p.z) * t)); }
        const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lm); l.computeLineDistances(); scene.add(l);
      });
    });
  }

  // ---------- inizializzazione ----------
  SC.init = function (canvas, B, labelRoot) {
    tidArr = B.tid; labelsEl = labelRoot;
    R = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    R.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.15;
    scene = new THREE.Scene(); scene.background = new THREE.Color(0x0a1420); scene.fog = new THREE.Fog(0x0a1420, 50, 130);
    cam = new THREE.PerspectiveCamera(38, 1, .25, 300);
    hemi = new THREE.HemisphereLight(0xdfe8ff, 0x1c2632, .75); scene.add(hemi);
    key = new THREE.DirectionalLight(0xffe2b8, 1.35); key.position.set(-14, 22, -10); scene.add(key);
    const rim = new THREE.DirectionalLight(0x8fb4ff, .45); rim.position.set(16, 10, 14); scene.add(rim);
    flash = new THREE.PointLight(0xffa040, 0, 4.5, 2); scene.add(flash);
    T.fire = radial([[0, 'rgba(255,255,240,1)'], [.25, 'rgba(255,210,90,.95)'], [.55, 'rgba(255,110,20,.55)'], [1, 'rgba(120,20,0,0)']]);
    T.spark = radial([[0, 'rgba(255,255,255,1)'], [.3, 'rgba(255,220,140,.9)'], [1, 'rgba(255,120,0,0)']], 64);
    T.smoke = smokeTexture();
    T.shadow = radial([[0, 'rgba(0,0,0,.55)'], [.6, 'rgba(0,0,0,.25)'], [1, 'rgba(0,0,0,0)']], 64);
    T.scorch = radial([[0, 'rgba(10,6,3,.85)'], [.5, 'rgba(25,15,8,.5)'], [1, 'rgba(0,0,0,0)']], 64);
    T.camo = camoTexture();
    mats.run = new THREE.MeshStandardMaterial({ color: 0x1c1c1c, roughness: .9, metalness: .2 });
    { const c = document.createElement('canvas'); c.width = 64; c.height = 8; const g = c.getContext('2d'); g.fillStyle = '#2a2724'; g.fillRect(0, 0, 64, 8); for (let x = 0; x < 64; x += 4) { g.fillStyle = '#121110'; g.fillRect(x, 0, 2, 8); g.fillStyle = '#4a443c'; g.fillRect(x + 2, 0, 1, 8); }
      const tt = new THREE.CanvasTexture(c); tt.wrapS = tt.wrapT = THREE.RepeatWrapping; tt.repeat.set(4, 1); mats.tread = new THREE.MeshStandardMaterial({ map: tt, roughness: .95, metalness: .35 }); }
    mats.skin = new THREE.MeshStandardMaterial({ color: 0xc89878, roughness: .8 });
    mats.wood = new THREE.MeshStandardMaterial({ color: 0x3b2a1c, roughness: .8, metalness: .15 });
    mats.prop = new THREE.MeshBasicMaterial({ color: 0x222222, transparent: true, opacity: .55 });
    mats.shadow = new THREE.MeshBasicMaterial({ map: T.shadow, transparent: true, depthWrite: false });
    buildTankGeo();
    // territori
    buildHeights(B);
    M.TERR.forEach((t, i) => {
      const pos = w2(t.cx, t.cy); pos.y = hAt(pos.x, pos.z); const rw = t.r * BW / M.W, s = Math.max(.55, Math.min(1.05, rw * 2.6));
      const holder = new THREE.Group(); holder.position.copy(pos); holder.userData.yaw = holder.rotation.y = rnd(-.6, .6) + (pos.x > 0 ? Math.PI : 0); scene.add(holder);
      const lbl = document.createElement('div'); lbl.className = 'lbl'; lbl.innerHTML = '<b class="num">0</b><span class="nm"></span>'; lbl.querySelector('.nm').textContent = t.n;
      labelsEl.appendChild(lbl);
      tv[i] = { pos, s, holder, tanks: [], owner: -1, n: 0, lbl, num: lbl.querySelector('.num'), shown: -1 };
      dispOwn[i] = -1; dispArm[i] = 0;
    });
    buildBoard(B);
    // nuvole
    for (let i = 0; i < 9; i++) {
      const m = new THREE.SpriteMaterial({ map: T.smoke, transparent: true, depthWrite: false, opacity: 0, color: 0xffffff });
      const s = new THREE.Sprite(m); s.scale.set(rnd(7, 12), rnd(3, 5), 1); s.position.set(rnd(-BW / 2, BW / 2), rnd(3, 4.5), rnd(-BH / 2, BH / 2)); s.userData.v = rnd(.15, .35); scene.add(s); clouds.push(s);
    }
    resize(); window.addEventListener('resize', resize);
    bindInput(canvas);
    let last = performance.now();
    (function loop(now) { const dt = Math.min(.05, (now - last) / 1000); last = now; tick(dt); R.render(scene, cam); requestAnimationFrame(loop); })(last);
  };
  let insetR = 0;
  function fitDist() { const a = Math.max(.5, (innerWidth - insetR) / innerHeight), vh = Math.tan(cam.fov * Math.PI / 360), hh = vh * a; return Math.max((BW * .52) / hh, (BH * .62) / vh) * .95; }
  function resize() { const w = innerWidth, h = innerHeight; R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); if (!home && !menu) { G.d = Math.min(G.d, fitDist()); } SC.maxD = fitDist() * 1.15; }
  let arrow = null; const arrowMat = new THREE.MeshBasicMaterial({ color: 0xff5a3c, transparent: true, opacity: .85, depthWrite: false });
  function arrowTo(from, w, over) {
    if (arrow) { scene.remove(arrow); arrow.children.forEach(c => c.geometry.dispose()); arrow = null; }
    if (from < 0 || !w) return;
    const A = tv[from].pos, ok = over >= 0 && over !== from && M.TERR[from].adj.includes(over), B = ok ? tv[over].pos.clone() : w.clone();
    let dx = B.x - A.x; if (Math.abs(dx) > BW / 2) dx -= Math.sign(dx) * BW;
    const len = Math.hypot(dx, B.z - A.z); if (len < .2) return;
    const p0 = new THREE.Vector3(A.x, A.y + .25, A.z), p2 = new THREE.Vector3(A.x + dx, Math.max(0, hAt(A.x + dx, B.z)) + .2, B.z), p1 = p0.clone().lerp(p2, .5); p1.y += Math.min(1.2, len * .35);
    const curve = new THREE.QuadraticBezierCurve3(p0, p1, p2);
    const g = new THREE.Group(); arrowMat.color.set(ok ? 0xff5a3c : 0xd8d0c0);
    const rr = .025 + C.d * .0035; g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 24, rr, 6, false), arrowMat));
    const head = new THREE.Mesh(new THREE.ConeGeometry(rr * 3.2, rr * 7, 10), arrowMat), tng = curve.getTangent(1);
    head.position.copy(p2); head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tng); g.add(head);
    scene.add(g); arrow = g;
  }
  // visuale da comandante: a terra, dietro i propri carri, guardando verso il nemico
  SC.commander = i => {
    if (i < 0) return; const t = tv[i]; clearTimeout(homeTimer); home = null; cmd = true;
    const a = t.holder.userData.yaw, fx = Math.cos(a), fz = -Math.sin(a);
    G.tx = t.pos.x + fx * .9; G.tz = t.pos.z + fz * .9; G.d = 2.6; G.p = .3; G.y = Math.atan2(-fx, -fz);
  };
  SC.leaveCommander = () => { if (cmd) { cmd = false; SC.overview(); } };
  SC.isCommander = () => cmd;
  SC.overview = () => { cmd = false; const d = fitDist(); G.d = d; G.tx = insetR / 2 * (2 * d * Math.tan(cam.fov * Math.PI / 360) / innerHeight); G.tz = .6; G.p = 1.02; G.y = 0; };
  SC.setInset = px => { if (Math.abs(px - insetR) < 2) return; const wide = G.d > fitDist() * .9; insetR = px; SC.maxD = fitDist() * 1.15; if (!menu && !home && wide) SC.overview(); };
  SC.setMenu = on => { menu = on; if (!on) SC.overview(); };

  // ---------- colori giocatori ----------
  SC.setPalette = cols => {
    pcol = cols.map(c => new THREE.Color(c));
    bodyMats.forEach(m => m.dispose());
    bodyMats = cols.map(c => { const col = new THREE.Color(c).lerp(new THREE.Color(0x4a4a36), .1); return new THREE.MeshStandardMaterial({ color: col, map: T.camo, roughness: .68, metalness: .35 }); });
    tv.forEach(t => t.tanks.forEach(k => setTankOwner(k, Math.min(k.userData.owner, bodyMats.length - 1))));
  };
  function setOwnerColor(i, p, instant) {
    const o = i * 4;
    if (p < 0 || !pcol[p]) { ownTgt[o + 3] = 0; } else { const c = pcol[p]; ownTgt[o] = c.r; ownTgt[o + 1] = c.g; ownTgt[o + 2] = c.b; ownTgt[o + 3] = 1; }
    if (instant) for (let k = 0; k < 4; k++) ownCur[o + k] = ownTgt[o + k];
    ownDirty = true;
  }

  // ---------- carri per territorio ----------
  // come nel gioco da tavolo: fanti per le unità, un carro vale 5, un cannone vale 10
  function unitKinds(n) {
    if (n <= 0) return [];
    return Array(n < 4 ? 1 : n < 8 ? 2 : 3).fill('tank'); // solo carri: 1-3 armate = 1 carro, 4-7 = 2, 8+ = 3
    const art = n >= 20 ? 2 : n >= 10 ? 1 : 0; let r = n - art * 10;
    const tk = Math.min(2, Math.floor(r / 5)); r -= tk * 5;
    const out = []; for (let k = 0; k < art; k++) out.push('art'); for (let k = 0; k < tk; k++) out.push('tank');
    for (let k = 0; k < Math.min(r, 6 - out.length, 4); k++) out.push('inf');
    return out;
  }
  const OFF = [[], [[0, 0]], [[-.17, .1], [.17, -.1]], [[.05, -.2], [-.19, .14], [.22, .12]], [[-.2, -.13], [.2, -.13], [-.12, .18], [.16, .18]],
    [[0, -.22], [-.24, -.04], [.24, -.04], [-.12, .2], [.14, .2]], [[-.22, -.16], [.04, -.22], [.26, -.12], [-.24, .14], [.02, .2], [.24, .16]]];
  function refresh(i, drop) {
    const t = tv[i], p = dispOwn[i], n = dispArm[i], want = p < 0 ? [] : unitKinds(n);
    const pool = t.tanks; t.tanks = [];
    want.forEach(kind => {
      const j = pool.findIndex(k => k.userData.kind === kind); let k;
      if (j >= 0) { k = pool.splice(j, 1)[0]; if (k.userData.owner !== p) setTankOwner(k, p); }
      else { k = unit(kind, p); k.scale.setScalar(t.s * .82 * (kind === 'inf' ? 1.25 : 1)); t.holder.add(k); if (drop) { k.position.y = 1.4; k.userData.drop = 0; } }
      t.tanks.push(k);
    });
    pool.forEach(k => t.holder.remove(k));
    const off = OFF[t.tanks.length] || [];
    t.tanks.forEach((k, j) => { k.position.x = off[j][0] * t.s * 2.1; k.position.z = off[j][1] * t.s * 2.1; });
    if (t.shown !== n || t.owner !== p) {
      t.num.textContent = n; t.shown = n;
      t.lbl.style.setProperty('--pc', p >= 0 && pcol[p] ? '#' + pcol[p].getHexString() : '#777');
      if (t.owner !== -2) { t.lbl.classList.remove('pulse'); void t.lbl.offsetWidth; t.lbl.classList.add('pulse'); }
    }
    t.owner = p;
  }
  SC.sync = S => {
    if (!S || !S.own) { tv.forEach((t, i) => { dispOwn[i] = -1; dispArm[i] = 0; refresh(i); setOwnerColor(i, -1, true); t.lbl.style.display = 'none'; }); return; }
    tv.forEach((t, i) => { const ch = dispOwn[i] !== S.own[i]; dispOwn[i] = S.own[i]; dispArm[i] = S.arm[i]; t.lbl.style.display = ''; refresh(i); setOwnerColor(i, S.own[i], !ch && false); });
    faceEnemies();
  };
  function faceEnemies() {
    tv.forEach((t, i) => {
      const en = M.TERR[i].adj.filter(b => dispOwn[b] !== dispOwn[i]);
      if (!en.length) return;
      let x = 0, z = 0; en.forEach(b => { let dx = tv[b].pos.x - t.pos.x; if (Math.abs(dx) > BW / 2) dx -= Math.sign(dx) * BW; x += dx; z += tv[b].pos.z - t.pos.z; });
      t.holder.userData.yaw = Math.atan2(-z, x);
    });
  }
  function aim(i, j) { const t = tv[i]; let dx = tv[j].pos.x - t.pos.x; if (Math.abs(dx) > BW / 2) dx -= Math.sign(dx) * BW; t.holder.userData.yaw = Math.atan2(-(tv[j].pos.z - t.pos.z), dx); }

  // ---------- evidenziazioni ----------
  SC.highlight = ({ hover = -1, sel = -1, targets = [], dim = false } = {}) => {
    stData.fill(0);
    if (hover >= 0) stData[hover * 4] = 255;
    if (sel >= 0) stData[sel * 4 + 1] = 255;
    targets.forEach(t => stData[t * 4 + 2] = 255);
    if (dim) for (let i = 0; i < M.N; i++) if (i !== sel && !targets.includes(i)) stData[i * 4 + 3] = 255;
    stTex.needsUpdate = true;
    tv.forEach((t, i) => t.lbl.classList.toggle('hl', i === hover || i === sel || targets.includes(i)));
  };

  // ---------- effetti ----------
  function sprite(tex, add, color) {
    const m = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, color: color || 0xffffff });
    return new THREE.Sprite(m);
  }
  function addP(obj, life, upd, delay = 0) { obj.visible = delay <= 0; scene.add(obj); parts.push({ obj, life, upd, age: -delay }); }
  function smokePuff(pos, s, life, dark, delay = 0, rise = .35) {
    const sp = sprite(T.smoke, false, dark ? 0x2a2622 : 0x9a948a); sp.position.copy(pos); const vx = rnd(-.1, .1), vz = rnd(-.1, .1), r0 = rnd(0, 6);
    sp.material.rotation = r0;
    addP(sp, life, (o, k, dt) => { o.position.y += rise * dt * (1 - k * .6); o.position.x += vx * dt; o.position.z += vz * dt; const sc = s * (.35 + k * 1.4); o.scale.set(sc, sc, 1); o.material.opacity = (dark ? .75 : .5) * Math.min(1, k * 6) * (1 - k); o.material.rotation = r0 + k * .6; }, delay);
  }
  function shock(pos, s) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(.6, 1, 48), new THREE.MeshBasicMaterial({ color: 0xd8c8a8, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(pos.x, hAt(pos.x, pos.z) + .03, pos.z); ring.userData.disp = 1;
    addP(ring, .7, (o, k) => { const sc = (.15 + Math.sqrt(k) * 1.6) * s; o.scale.set(sc, sc, sc); o.material.opacity = .45 * (1 - k); });
    const core = sprite(T.spark, true, 0xffffff); core.position.set(pos.x, pos.y + .08, pos.z);
    addP(core, .18, (o, k) => { const sc = (.6 + k * 1.6) * s; o.scale.set(sc, sc, 1); o.material.opacity = 1 - k; });
    for (let i = 0; i < 14; i++) { // scintille veloci
      const sp = sprite(T.spark, true, 0xffc060), v = new THREE.Vector3(rnd(-1, 1), rnd(.4, 1.6), rnd(-1, 1)).normalize().multiplyScalar(rnd(1.5, 3) * s);
      sp.position.set(pos.x, pos.y + .05, pos.z);
      addP(sp, rnd(.4, .8), (o, k, dt) => { v.y -= 5 * dt; o.position.addScaledVector(v, dt); const sc = .05 * s * (1 - k * .5); o.scale.set(sc, sc, 1); o.material.opacity = 1 - k; });
    }
    for (let i = 0; i < 10; i++) { // braci che ricadono
      const sp = sprite(T.spark, true, 0xff7020), v = new THREE.Vector3(rnd(-.4, .4), rnd(.8, 1.6), rnd(-.4, .4)).multiplyScalar(s);
      sp.position.set(pos.x, pos.y + .1, pos.z);
      addP(sp, rnd(1.4, 2.4), (o, k, dt) => { v.y -= 1.6 * dt; v.multiplyScalar(1 - dt * .8); o.position.addScaledVector(v, dt); const gy = hAt(o.position.x, o.position.z) + .01; if (o.position.y < gy) { o.position.y = gy; v.set(0, 0, 0); } const sc = .035 * s; o.scale.set(sc, sc, 1); o.material.opacity = (1 - k) * (.6 + .4 * Math.sin(time * 30 + i)); });
    }
  }
  SC.explosion = function (pos, s = 1, big = false) {
    try { if (SC.vibrate && navigator.vibrate) navigator.vibrate(big ? [70, 40, 110] : 35); } catch (e) { }
    shock(pos, s * (big ? 1.4 : 1));
    flash.position.set(pos.x, pos.y + .5, pos.z); flash.intensity = big ? 14 : 8; flash.distance = big ? 7 : 4.5;
    const n = big ? 22 : 12;
    for (let i = 0; i < n; i++) {
      const sp = sprite(T.fire, true), dir = new THREE.Vector3(rnd(-1, 1), rnd(.3, 1.3), rnd(-1, 1)).normalize().multiplyScalar(rnd(.4, 1.3) * s * (big ? 1.4 : 1));
      sp.position.copy(pos).add(new THREE.Vector3(0, .05, 0)); const sz = rnd(.25, .5) * s * (big ? 1.5 : 1), d = rnd(0, .08);
      addP(sp, rnd(.35, .7), (o, k, dt) => { o.position.addScaledVector(dir, dt * (1 - k)); const sc = sz * (.4 + k * 1.3); o.scale.set(sc, sc, 1); o.material.opacity = 1 - k; o.material.color.setRGB(1, 1 - k * .5, 1 - k * .9); }, d);
    }
    for (let i = 0; i < n * 1.2; i++) {
      const sp = sprite(T.spark, true), v = new THREE.Vector3(rnd(-1, 1), rnd(.8, 2.2), rnd(-1, 1)).multiplyScalar(s * rnd(.8, 1.6));
      sp.position.copy(pos); const sz = rnd(.03, .07) * s;
      addP(sp, rnd(.5, 1.1), (o, k, dt) => { v.y -= 4.5 * dt; o.position.addScaledVector(v, dt); const gy = hAt(o.position.x, o.position.z) + .01; if (o.position.y < gy) { o.position.y = gy; v.y *= -.3; v.x *= .5; v.z *= .5; } o.scale.set(sz, sz, 1); o.material.opacity = 1 - k; });
    }
    for (let i = 0; i < (big ? 12 : 7); i++) { const q = pos.clone().add(new THREE.Vector3(rnd(-.15, .15) * s, .1, rnd(-.15, .15) * s)); smokePuff(q, rnd(.6, 1.1) * s * (big ? 1.5 : 1), rnd(2.2, 3.6), true, rnd(.1, .35), rnd(.25, .5)); }
    const ring = new THREE.Mesh(new THREE.RingGeometry(.85, 1, 48), new THREE.MeshBasicMaterial({ color: 0xffd9a0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(pos.x, hAt(pos.x, pos.z) + .02, pos.z); ring.userData.disp = 1;
    addP(ring, .5, (o, k) => { const sc = (.1 + k * 1.3) * s * (big ? 1.6 : 1); o.scale.set(sc, sc, sc); o.material.opacity = .8 * (1 - k); });
    const sc = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: T.scorch, transparent: true, depthWrite: false }));
    sc.rotation.x = -Math.PI / 2; sc.position.set(pos.x + rnd(-.05, .05), hAt(pos.x, pos.z) + .016, pos.z + rnd(-.05, .05)); sc.scale.setScalar(s * (big ? 1.1 : .7)); sc.renderOrder = 1; sc.userData.disp = 1;
    addP(sc, 9, (o, k) => { o.material.opacity = k < .1 ? k * 10 : 1 - (k - .1) / .9; });
    shake(big ? .32 : .16);
    window.SFX && SFX.boom(big);
  };
  function shake(a) { shakeA = Math.max(shakeA, a * Math.min(1, C.d / 10 + .3)); }
  // zolle di terra e sassi che saltano all'impatto
  const dirtGeo = new THREE.BoxGeometry(.03, .022, .026), dirtMats = [0x4a3a28, 0x5e4a33, 0x2e2620, 0x6b5a44].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 1 }));
  function dirt(pos, s, n = 10) {
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(dirtGeo, dirtMats[i % 4]); m.position.copy(pos); m.position.y += .03; const k0 = rnd(.5, 1.4) * s;
      m.scale.setScalar(rnd(.35, .9) * Math.max(.6, s)); const v = new THREE.Vector3(rnd(-1, 1) * .9, rnd(1.2, 2.4), rnd(-1, 1) * .9).multiplyScalar(k0); const rv = new THREE.Vector3(rnd(-12, 12), rnd(-12, 12), rnd(-12, 12));
      addP(m, rnd(1.2, 1.8), (o, k, dt) => {
        v.y -= 7 * dt; o.position.addScaledVector(v, dt); o.rotation.x += rv.x * dt; o.rotation.z += rv.z * dt;
        const gy = hAt(o.position.x, o.position.z) + .01; if (o.position.y < gy) { o.position.y = gy; v.multiplyScalar(.3); v.y = Math.abs(v.y) * .4; rv.multiplyScalar(.5); }
        if (k > .8) o.scale.multiplyScalar(.9);
      });
    }
    // nube di polvere bassa
    for (let i = 0; i < 5; i++) { const sp = sprite(T.smoke, false, 0x8a7a62); sp.position.set(pos.x + rnd(-.08, .08), pos.y + .04, pos.z + rnd(-.08, .08)); const r0 = rnd(0, 6), vx = rnd(-.25, .25), vz = rnd(-.25, .25), sz = rnd(.4, .7) * s;
      addP(sp, rnd(1.6, 2.6), (o, k, dt) => { o.position.x += vx * dt * (1 - k); o.position.z += vz * dt * (1 - k); o.position.y += .05 * dt; const sc = sz * (.4 + k * 1.6); o.scale.set(sc, sc * .7, 1); o.material.opacity = .55 * Math.min(1, k * 5) * (1 - k); o.material.rotation = r0 + k * .4; }); }
  }
  function crater(pos, s) {
    const sc = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: T.scorch, transparent: true, depthWrite: false, opacity: .9 }));
    sc.rotation.x = -Math.PI / 2; sc.rotation.z = rnd(0, 6); sc.position.set(pos.x, hAt(pos.x, pos.z) + .014, pos.z); sc.scale.setScalar(s * rnd(.35, .55)); sc.renderOrder = 1; sc.userData.crater = 1;
    scene.add(sc); keepScar(sc);
  }
  function keepScar(o) { scars.push({ o, life: 3 }); while (scars.length > 70) dropScar(scars.shift()); }
  function dropScar(sc) { const o = sc.o, s0 = o.scale.x, y0 = o.position.y; addP(new THREE.Object3D(), 1.5, (x, k) => { o.scale.setScalar(Math.max(.001, s0 * (1 - k))); o.position.y = y0 - k * .05; if (k >= 1) { scene.remove(o); if (o.userData.crater) { o.geometry.dispose(); o.material.dispose(); } } }); }
  SC.turnTick = () => { scars = scars.filter(sc => { sc.life--; if (sc.life <= 0) { dropScar(sc); return false; } return true; }); };
  // unità distrutta: rottame annerito che brucia e fuma, poi sprofonda
  const charMat = new THREE.MeshStandardMaterial({ color: 0x17130f, roughness: .9, metalness: .3 });
  function wreck(pos, kind, s) {
    const p0 = new THREE.Vector3(pos.x, hAt(pos.x, pos.z), pos.z), life = 7.5;
    if (kind !== 'inf') {
      const w = unit(kind || 'tank', 0); w.traverse(o => { if (o.isMesh && o.material !== mats.shadow) o.material = charMat; });
      w.scale.setScalar(.82 * s); w.position.copy(p0); w.rotation.set(rnd(-.25, .25), rnd(0, 6.28), rnd(-.3, .3));
      const tu = w.userData.tur;
      if (tu && kind !== 'gun' && Math.random() < .6) { // esplosione delle munizioni: la torretta vola via
        const v = new THREE.Vector3(rnd(-.3, .3), rnd(1.2, 1.8), rnd(-.3, .3)), sp = rnd(-9, 9), y0 = tu.position.y; let land = false;
        addP(new THREE.Object3D(), 2.2, (o, k, dt) => {
          if (land) return; v.y -= 5 * dt; tu.position.addScaledVector(v, dt); tu.rotation.x += sp * dt; tu.rotation.y += sp * .5 * dt;
          if (tu.position.y < y0 - .05 && v.y < 0) { land = true; tu.position.y = y0 - .05; tu.rotation.x = rnd(-.6, .6) + Math.PI * (Math.random() < .5 ? 1 : 0); }
        });
        const f2 = sprite(T.fire, true); f2.position.set(p0.x, p0.y + .12 * s, p0.z);
        addP(f2, .9, (o, k) => { const sc = (.3 + k * .9) * s; o.scale.set(sc * .7, sc * 1.6, 1); o.material.opacity = 1 - k; });
        shake(.1);
      } else if (tu) { tu.rotation.y = rnd(-1.2, 1.2); tu.rotation.z = rnd(-.4, .1); tu.position.y += rnd(.02, .06); }
      scene.add(w); keepScar(w); // il rottame resta sul campo per qualche turno
    }
    const fire = sprite(T.fire, true), fs = (kind === 'inf' ? .18 : .32) * s; fire.position.set(p0.x, p0.y + .08 * s, p0.z);
    let sm = 0;
    addP(fire, life, (o, k, dt) => {
      const f = (1 - k) * (.75 + .25 * Math.sin(time * 31 + k * 9) * Math.sin(time * 17));
      o.scale.set(fs * f * 1.1, fs * f * 1.5, 1); o.material.opacity = Math.min(1, (1 - k) * 1.6);
      sm += dt; if (sm > .14 && k < .9) { sm = 0; smokePuff(new THREE.Vector3(p0.x + rnd(-.03, .03), p0.y + .12 * s, p0.z + rnd(-.03, .03)), rnd(.35, .55) * s * (1.2 - k), rnd(2.2, 3.2), true, 0, rnd(.35, .55)); }
    });
  }
  // foschia di battaglia sopra i due territori
  function haze(a, b, dur) {
    for (let i = 0; i < 8; i++) {
      const c = i % 2 ? a : b, sp = sprite(T.smoke, false, 0xa49c90); sp.position.set(c.x + rnd(-.6, .6), c.y + rnd(.08, .25), c.z + rnd(-.4, .4)); const r0 = rnd(0, 6), sz = rnd(1, 1.8), vx = rnd(-.06, .06);
      addP(sp, dur, (o, k, dt) => { o.position.x += vx * dt; const sc = sz * (.7 + k * .6); o.scale.set(sc, sc * .55, 1); o.material.opacity = .22 * Math.min(1, k * 4) * Math.min(1, (1 - k) * 3); o.material.rotation = r0 + k * .3; }, i * .15);
    }
  }
  function muzzle(tank) {
    const p = new THREE.Vector3(); tank.userData.tip.getWorldPosition(p);
    const fs = tank.userData.fs || 1; const sp = sprite(T.fire, true); sp.position.copy(p); const sz = .32 * tank.scale.x * fs;
    addP(sp, .12, (o, k) => { o.scale.set(sz * (1 + k), sz * (1 + k), 1); o.material.opacity = 1 - k; });
    flash.position.copy(p); flash.intensity = Math.max(flash.intensity, 5 * Math.min(1.5, fs + .3));
    smokePuff(p, .35 * tank.scale.x * Math.max(.5, fs), 1.4, false, 0, .2);
    // rinculo
    const tg = tank.userData.tur; tg.userData.recoil = 1;
    if (window.SFX) { if (tank.userData.snd === 'rifle') SFX.rifle(); else SFX.cannon(); if (tank.userData.snd === 'big') shake(.12); }
    return p;
  }
  function shell(from, to, dur) {
    return new Promise(res => {
      const sp = sprite(T.spark, true, 0xffe6a0); sp.scale.set(.14, .14, 1);
      const h = Math.min(.9, from.distanceTo(to) * .1 + .06); let tr = 0;
      addP(sp, dur / 1000, (o, k, dt) => {
        o.position.lerpVectors(from, to, k); o.position.y += Math.sin(k * Math.PI) * h;
        tr += dt; if (tr > .016) { tr = 0; const q = o.position.clone(); const s2 = sprite(T.smoke, false, 0xbbb4a8); s2.position.copy(q); addP(s2, .9, (oo, kk) => { const sc = .06 + kk * .3; oo.scale.set(sc, sc, 1); oo.material.opacity = .4 * (1 - kk); });
          const t2 = sprite(T.spark, true, 0xffb060); t2.position.copy(q); addP(t2, .12, (oo, kk) => { const sc = .1 * (1 - kk); oo.scale.set(sc, sc, 1); oo.material.opacity = 1 - kk; }); }
        if (k > .97) res();
      });
      setTimeout(res, dur + 60);
    });
  }
  function nearTankPos(i) { const t = tv[i]; const k = t.tanks[Math.random() * t.tanks.length | 0]; const p = new THREE.Vector3(); if (k) k.getWorldPosition(p); else p.copy(t.pos); p.x += rnd(-.06, .06); p.z += rnd(-.06, .06); return p; }
  async function drive(f, to, p, dur) {
    const A = tv[f].pos, B = tv[to].pos; let dx = B.x - A.x; if (Math.abs(dx) > BW / 2) dx -= Math.sign(dx) * BW;
    const k = makeTank(p); k.scale.setScalar(Math.min(tv[f].s, tv[to].s) * .82); k.position.copy(A); k.rotation.y = Math.atan2(-(B.z - A.z), dx); scene.add(k);
    window.SFX && SFX.engine(dur / 1000 + .3);
    let dust = 0;
    await new Promise(res => (setTimeout(res, dur + 400), addP(k, dur / 1000, (o, q, dt) => {
      const e = q < .5 ? 2 * q * q : 1 - Math.pow(-2 * q + 2, 2) / 2;
      let px = A.x + dx * e; const pz = A.z + (B.z - A.z) * e;
      if (px > BW / 2) px -= BW; if (px < -BW / 2) px += BW;
      const gy = hAt(px, pz), ux = Math.cos(o.rotation.y) * .12, uz = -Math.sin(o.rotation.y) * .12;
      o.position.set(px, gy + Math.abs(Math.sin(q * 40)) * .006, pz);
      o.rotation.z = Math.atan2(hAt(px + ux, pz + uz) - hAt(px - ux, pz - uz), .24) * .8;
      dust += dt; if (dust > .06) { dust = 0; smokePuff(o.position.clone().add(new THREE.Vector3(0, .03, 0)), .25 * o.scale.x, .9, false, 0, .15); }
      if (q > .985) res();
    })));
  }

  // aereo da trasporto che lancia rinforzi col paracadute
  const chuteGeo = new THREE.SphereGeometry(.09, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), crateGeo = new THREE.BoxGeometry(.06, .05, .06), lineGeo = new THREE.CylinderGeometry(.002, .002, .13, 3);
  const chuteMat = new THREE.MeshStandardMaterial({ color: 0xe8e2d0, roughness: .9, side: THREE.DoubleSide }), crateMat = new THREE.MeshStandardMaterial({ color: 0x5a4a30, roughness: .8 });
  function airdrop(i, p) {
    const t = tv[i], from = new THREE.Vector3(t.pos.x - 6, 2.2, t.pos.z + 1.5), to = new THREE.Vector3(t.pos.x + 6, 2.2, t.pos.z - 1.5);
    const pl = makePlane(p); pl.scale.setScalar(1.6); pl.rotation.y = Math.atan2(-(to.z - from.z), to.x - from.x); let dropped = 0;
    window.SFX && SFX.planes && SFX.planes(2.6);
    addP(pl, 2.6, (o, k, dt) => {
      o.position.lerpVectors(from, to, k); o.userData.prop.rotation.x += dt * 60;
      if (k > .42 && dropped < 3 && k > .42 + dropped * .05) {
        dropped++; const c = new THREE.Group(), ch = new THREE.Mesh(chuteGeo, chuteMat), cr = new THREE.Mesh(crateGeo, crateMat), ln = new THREE.Mesh(lineGeo, mats.run);
        ch.position.y = .16; ln.position.y = .08; c.add(ch, cr, ln); c.position.copy(o.position); const sway = rnd(0, 6), ox = rnd(-.25, .25), oz = rnd(-.2, .2), gy = t.pos.y;
        addP(c, 2.4, (oo, kk) => {
          const y = o.position.y + (gy - 2.2) * Math.min(1, kk * 1.15); oo.position.set(t.pos.x + ox + Math.sin(kk * 6 + sway) * .05, Math.max(gy, y), t.pos.z + oz);
          oo.rotation.z = Math.sin(kk * 7 + sway) * .15; ch.scale.setScalar(Math.min(1, kk * 8)); if (kk > .88) oo.scale.setScalar(Math.max(.01, (1 - kk) / .12));
        });
      }
    });
  }
  // ---------- squadriglia di biplani: passaggio con fumo colorato sopra il continente conquistato ----------
  function makePlane(p) {
    const g = new THREE.Group(), body = new THREE.Mesh(geo.planeBody, bodyMats[p]), dark = new THREE.Mesh(geo.planeDark, mats.run), prop = new THREE.Mesh(geo.prop, mats.prop);
    g.add(body, dark, prop); g.userData.prop = prop; return g;
  }
  async function flyover(ci, p, cine) {
    const ids = M.CONTS[ci].t, c = new THREE.Vector3(); ids.forEach(j => c.add(tv[j].pos)); c.multiplyScalar(1 / ids.length);
    const col = pcol[p] ? pcol[p].getHex() : 0xffffff, L = 9, dur = 5.2;
    if (cine) { clearTimeout(homeTimer); if (!home) home = { ...G }; G.tx = c.x; G.tz = c.z + 1.2; G.d = 13; G.p = .72; }
    window.SFX && SFX.planes && SFX.planes(dur);
    const form = [[0, 0, 0], [-.7, -.55, .08], [-.7, .55, -.06], [-1.4, -1.1, .12], [-1.4, 1.1, -.1]];
    form.forEach(([ox, oz, oy], n) => {
      const pl = makePlane(p); pl.scale.setScalar(1.3); let tr = 0;
      addP(pl, dur, (o, k, dt) => {
        const x = c.x - L + 2 * L * k + ox, z = c.z + 1 + oz + Math.sin(k * 3 + n) * .25, y = 1.45 + oy + Math.sin(k * 5 + n * 1.3) * .06 - Math.sin(k * Math.PI) * .3;
        o.position.set(x, y, z); o.rotation.set(Math.sin(k * 3 + n) * .2, 0, -.05 + Math.cos(k * 3 + n) * .04);
        o.userData.prop.rotation.x += dt * 60;
        tr += dt; if (tr > .022 && k > .02 && k < .97) { tr = 0; const sp = sprite(T.smoke, false, n === 0 ? 0xffffff : col); sp.position.set(x - .4, y, z); const r0 = rnd(0, 6);
          addP(sp, 3.2, (oo, kk) => { const sc = .16 + kk * .8; oo.scale.set(sc, sc, 1); oo.material.opacity = .75 * Math.min(1, kk * 8) * (1 - kk); oo.material.rotation = r0 + kk; oo.position.y -= .0015; }); }
      }, n * .12);
    });
    // la squadriglia sgancia una salva di fuochi d'artificio sul territorio più forte
    const best = ids.reduce((a, b) => dispArm[b] > dispArm[a] ? b : a, ids[0]);
    setTimeout(() => { for (let r = 0; r < 5; r++) setTimeout(() => { const q = tv[best].pos.clone(); q.x += rnd(-.4, .4); q.z += rnd(-.3, .3); q.y = rnd(1, 1.6); const f = sprite(T.spark, true, col); f.position.copy(q); addP(f, .9, (o, k) => { const sc = .2 + k * 1.6; o.scale.set(sc, sc, 1); o.material.opacity = 1 - k; }); flash.position.copy(q); flash.intensity = 6; }, r * 160); }, dur * 450);
    await wait(cine ? dur * 1000 * .8 : 1200);
    if (cine) homeTimer = setTimeout(() => { if (home) { Object.assign(G, home); home = null; } }, 600);
  }

  // ---------- riproduzione eventi ----------
  SC.play = async function (e, opt) {
    const cine = opt.cine, fast = opt.fast;
    if (e.k === 'pl') {
      dispArm[e.x] += e.n; if (dispOwn[e.x] < 0) dispOwn[e.x] = e.p;
      const before = tv[e.x].tanks.length; refresh(e.x, true);
      if (!fast && cine && performance.now() - (tv[e.x].lastDrop || 0) > 2500) { tv[e.x].lastDrop = performance.now(); airdrop(e.x, e.p); }
      if (tv[e.x].tanks.length === before) smokePuff(tv[e.x].pos.clone().add(new THREE.Vector3(0, .05, 0)), .5 * tv[e.x].s, 1, false, 0, .1);
      window.SFX && SFX.place(); return;
    }
    if (e.k === 'at') {
      clearTimeout(homeTimer);
      const A = tv[e.f], D = tv[e.t];
      if (cine && !fast) {
        if (!home) home = { ...G };
        let dx = D.pos.x - A.pos.x; if (Math.abs(dx) > BW / 2) dx -= Math.sign(dx) * BW;
        const sep = Math.hypot(dx, D.pos.z - A.pos.z);
        G.tx = A.pos.x + dx / 2; G.tz = (A.pos.z + D.pos.z) / 2 + .3; G.d = Math.max(3.4, Math.min(10, sep * 1.25 + 2.2)); G.p = .46;
        G.y = (Math.random() < .5 ? -1 : 1) * rnd(.25, .5); orbit = (G.y > 0 ? -1 : 1) * .05;
      }
      // gli attaccanti avanzano verso il confine
      let adx = D.pos.x - A.pos.x; if (Math.abs(adx) > BW / 2) adx -= Math.sign(adx) * BW;
      const al = Math.hypot(adx, D.pos.z - A.pos.z) || 1, adv = Math.min(.35, al * .12), ax = adx / al * adv, az = (D.pos.z - A.pos.z) / al * adv, a0 = A.holder.position.clone();
      if (!fast) {
        haze(A.pos, D.pos, 6);
        window.SFX && SFX.engine(.9);
        await new Promise(res => { addP(new THREE.Object3D(), .8, (o, k) => { const e = k * k * (3 - 2 * k); A.holder.position.set(a0.x + ax * e, hAt(a0.x + ax * e, a0.z + az * e), a0.z + az * e); if (k > .97) res(); }); setTimeout(res, 900); });
      }
      aim(e.f, e.t); aim(e.t, e.f);
      const dice = SC.hooks.dice ? SC.hooks.dice(e, fast) : Promise.resolve();
      await Promise.all([dice, wait(cine && !fast ? 650 : fast ? 120 : 300)]);
      const n = Math.min(e.a.length, e.d.length);
      for (let i = 0; i < n; i++) {
        const atkWins = e.a[i] > e.d[i], sh = atkWins ? A : D, tg = atkWins ? e.t : e.f;
        const tank = sh.tanks[i % Math.max(1, sh.tanks.length)];
        if (tank) {
          const from = muzzle(tank), to = nearTankPos(tg);
          const vt = tv[tg], vk = vt.tanks[Math.max(0, vt.tanks.length - 1 - (i % Math.max(1, vt.tanks.length)))], kind = vk ? vk.userData.kind : 'tank';
          shell(from, to, fast ? 180 : 300).then(() => {
            SC.explosion(to, Math.max(.6, vt.s * .9), false); dirt(to, vt.s, fast ? 5 : 12); crater(to, vt.s);
            if (!fast) setTimeout(() => wreck(to, kind, vt.s), 120);
          });
        } else { const q = nearTankPos(tg); SC.explosion(q, .8, false); dirt(q, tv[tg].s, 8); }
        await wait(fast ? 110 : 280);
      }
      await wait(fast ? 260 : 650);
      if (!fast) await new Promise(res => { addP(new THREE.Object3D(), .6, (o, k) => { const e2 = 1 - k * k * (3 - 2 * k); A.holder.position.set(a0.x + ax * e2, hAt(a0.x + ax * e2, a0.z + az * e2), a0.z + az * e2); if (k > .97) res(); }); setTimeout(() => { A.holder.position.copy(a0); res(); }, 700); });
      orbit = 0;
      dispArm[e.f] = e.fa; dispArm[e.t] = e.ta; refresh(e.f); refresh(e.t);
      if (e.c) {
        const p = D.pos.clone(); SC.explosion(p, Math.max(.9, D.s * 1.2), true);
        await wait(fast ? 250 : 550);
        dispOwn[e.t] = e.p; setOwnerColor(e.t, e.p, false); refresh(e.t);
        if (window.SFX) SFX.horn();
        await drive(e.f, e.t, e.p, fast ? 450 : 900);
        const ci = M.contOf(e.t), ct = ci >= 0 ? M.CONTS[ci].t : [];
        if (!fast && ct.length && ct.every(j => dispOwn[j] === e.p)) { if (SC.hooks.cont) SC.hooks.cont(ci, e.p); await flyover(ci, e.p, cine); }
      }
      orbit = 0;
      if (cine && !fast) homeTimer = setTimeout(() => { if (home) { Object.assign(G, home); home = null; } }, 2600);
      return;
    }
    if (e.k === 'mv') {
      if (!e.c && !fast) { const n = Math.min(4, Math.max(1, Math.ceil(e.n / 3))); await Promise.all(Array.from({ length: n }, (_, j) => wait(j * 260).then(() => drive(e.f, e.t, e.p, cine ? 1100 : 750)))); }
      dispArm[e.f] -= e.n; dispArm[e.t] += e.n; refresh(e.f); refresh(e.t, true); faceEnemies(); return;
    }
    if (e.k === 'win') {
      const mine = dispOwn.map((o, i) => o === e.p ? i : -1).filter(i => i >= 0);
      for (let r = 0; r < 10; r++) { const i = mine[Math.random() * mine.length | 0]; if (i >= 0) SC.explosion(tv[i].pos.clone(), .8, r % 3 === 0); await wait(160); }
    }
  };

  // ---------- camera e input ----------
  function bindInput(cv) {
    const ptrs = new Map(); let drag = null, pinch = 0, moved = 0, lastClk = { i: -1, t: 0 };
    cv.addEventListener('contextmenu', e => e.preventDefault());
    cv.addEventListener('pointerdown', e => {
      try { cv.setPointerCapture(e.pointerId); } catch (err) { } ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      drag = { x: e.clientX, y: e.clientY, b: e.button, rot: e.button === 2 || e.shiftKey }; moved = 0;
      if (!drag.rot && ptrs.size === 1 && SC.hooks.dragFrom) { const i = SC.pick(e.clientX, e.clientY); if (i >= 0 && SC.hooks.dragFrom(i)) drag.from = i; }
      if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); }
      if (home) { home = null; clearTimeout(homeTimer); }
    });
    cv.addEventListener('pointermove', e => {
      if (!ptrs.has(e.pointerId)) { if (SC.hooks.hover) SC.hooks.hover(SC.pick(e.clientX, e.clientY), e); return; }
      const prev = ptrs.get(e.pointerId); const dx = e.clientX - prev.x, dy = e.clientY - prev.y; ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      moved += Math.abs(dx) + Math.abs(dy);
      if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch) G.d = clampD(G.d * pinch / d); pinch = d; return; }
      if (moved < 5) return;
      if (drag.from !== undefined && ptrs.size === 1) { const w = worldAt(e.clientX, e.clientY); arrowTo(drag.from, w, SC.pick(e.clientX, e.clientY)); return; }
      if (drag.rot) { G.y -= dx * .005; G.p = Math.max(cmd ? .1 : .32, Math.min(1.45, G.p + dy * .004)); return; }
      const k = C.d * 1.25 / innerHeight, cy = Math.cos(C.y), sy = Math.sin(C.y);
      G.tx -= (dx * cy + dy * sy / Math.sin(C.p)) * k; G.tz -= (-dx * sy + dy * cy / Math.sin(C.p)) * k; clampT();
    });
    const up = e => {
      if (!ptrs.has(e.pointerId)) return; ptrs.delete(e.pointerId);
      if (ptrs.size < 2) pinch = 0;
      if (drag && drag.from !== undefined && moved >= 6) { arrowTo(-1); const to = SC.pick(e.clientX, e.clientY); if (SC.hooks.dragTo) SC.hooks.dragTo(drag.from, to); drag = null; return; }
      arrowTo(-1);
      if (moved < 6 && ptrs.size === 0 && SC.hooks.click) {
        const i = SC.pick(e.clientX, e.clientY), now = performance.now();
        if (i >= 0 && i === lastClk.i && now - lastClk.t < 380) { lastClk.t = 0; SC.commander(i); return; }
        lastClk = { i, t: now }; SC.hooks.click(i, e);
      }
    };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', e => {
      e.preventDefault(); if (home) { home = null; clearTimeout(homeTimer); }
      let dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1);
      dy = Math.max(-120, Math.min(120, dy)) * (e.ctrlKey ? 2.2 : 1);
      if (cmd && dy > 0 && G.d > 2.8) { cmd = false; G.p = Math.max(G.p, .5); }
      const nd = clampD(G.d * Math.exp(dy * .0016)); if (Math.abs(nd - G.d) < 1e-4) return;
      const w = worldAt(e.clientX, e.clientY, true);
      if (w) { const t = 1 - nd / G.d; G.tx += (w.x - G.tx) * t; G.tz += (w.z - G.tz) * t; clampT(); }
      G.d = nd;
      if (dy < 0) { // avvicinandosi la visuale si inclina, così si vedono montagne e rilievi
        const fd = fitDist(), pt = .74 + .28 * Math.max(0, Math.min(1, (nd - 4) / (fd - 4)));
        if (G.p > pt) G.p += (pt - G.p) * .3;
      }
      if (dy > 0) { // allontanandosi il tavolo torna pian piano al centro, così non si perde mai fuori schermo
        const fd = fitDist(), k = Math.max(0, Math.min(1, (nd / fd - .62) / .38)) ** 2, ox = insetR / 2 * (2 * fd * Math.tan(cam.fov * Math.PI / 360) / innerHeight);
        G.tx += (ox - G.tx) * k; G.tz += (.6 - G.tz) * k; G.p += (1.02 - G.p) * k; G.y += (0 - G.y) * k;
      }
    }, { passive: false });
    window.addEventListener('keydown', e => {
      if (e.target.tagName === 'INPUT') return;
      const s = C.d * .06;
      if (e.key === 'ArrowLeft') G.tx -= s; if (e.key === 'ArrowRight') G.tx += s; if (e.key === 'ArrowUp') G.tz -= s; if (e.key === 'ArrowDown') G.tz += s;
      if (home && /^[-+=0]$|^Arrow/.test(e.key)) { home = null; clearTimeout(homeTimer); }
      if (e.key === 'Escape' && cmd) SC.leaveCommander();
      if (e.key === '+' || e.key === '=') G.d = clampD(G.d * .85); if (e.key === '-') G.d = clampD(G.d / .85); if (e.key === '0') SC.overview(); clampT();
    });
  }
  const clampD = d => Math.max(cmd ? 1.2 : 3, Math.min(SC.maxD || 40, d));
  const clampT = () => { G.tx = Math.max(-BW / 2, Math.min(BW / 2, G.tx)); G.tz = Math.max(-BH / 2, Math.min(BH / 2, G.tz)); };
  const gcam = new THREE.PerspectiveCamera();
  function worldAt(x, y, target) {
    let c = cam;
    if (target) { // punto sotto il cursore nella posa di arrivo, non in quella che sta ancora scorrendo
      c = gcam; c.fov = cam.fov; c.aspect = cam.aspect; c.near = cam.near; c.far = cam.far; c.updateProjectionMatrix();
      const cp = Math.cos(G.p); c.position.set(G.tx + G.d * cp * Math.sin(G.y), G.d * Math.sin(G.p), G.tz + G.d * cp * Math.cos(G.y));
      c.lookAt(G.tx, 0, G.tz); c.updateMatrixWorld();
    }
    ray.setFromCamera({ x: x / innerWidth * 2 - 1, y: -(y / innerHeight) * 2 + 1 }, c);
    const o = ray.ray.origin, d = ray.ray.direction; if (d.y >= 0) return null;
    let h = 0, wx = 0, wz = 0;
    for (let k = 0; k < (target ? 1 : 6); k++) { const t = (h - o.y) / d.y; wx = o.x + d.x * t; wz = o.z + d.z * t; h = Math.max(0, hAt(wx, wz)); }
    return new THREE.Vector3(wx, h, wz);
  }
  SC.pick = (x, y) => {
    const w = worldAt(x, y); if (!w) return -1;
    const px = Math.floor((w.x / BW + .5) * M.W), py = Math.floor((w.z / BH + .5) * M.H);
    if (px < 0 || py < 0 || px >= M.W || py >= M.H) return -1;
    const id = tidArr[py * M.W + px]; return id && id < 255 ? id - 1 : -1;
  };
  SC.focusOn = (i, d = 9) => { if (i < 0) return; G.tx = tv[i].pos.x; G.tz = tv[i].pos.z + .5; G.d = d; G.p = Math.min(G.p, .74 + .03 * d); };

  // ---------- ciclo ----------
  const v3 = new THREE.Vector3();
  const cDay = new THREE.Color(1, 1, 1), cDusk = new THREE.Color(1, .72, .5), cNight = new THREE.Color(.3, .38, .62), tmpC = new THREE.Color(), bgDay = new THREE.Color(0x0a1420), bgNight = new THREE.Color(0x03060c);
  function daylight(dt) {
    let d = dayG - dayT; d -= Math.round(d); dayT += d * Math.min(1, dt * .8);
    const a = (dayT - .25) * Math.PI * 2, el = Math.sin(a); // altezza del sole
    const sun = new THREE.Vector3(-Math.cos(a) * .9, Math.max(.12, el), -.35).normalize();
    const day = Math.max(0, Math.min(1, el * 2.2 + .25)), dusk = Math.max(0, 1 - Math.abs(el) * 3.2);
    tmpC.copy(cNight).lerp(cDay, day).lerp(cDusk, dusk * .55);
    boardMat.uniforms.uL.value.copy(sun); boardMat.uniforms.uDay.value.set(tmpC.r, tmpC.g, tmpC.b, day);
    key.position.copy(sun).multiplyScalar(30); key.intensity = .25 + 1.15 * day; key.color.copy(tmpC);
    hemi.intensity = .35 + .4 * day;
    scene.background.copy(bgNight).lerp(bgDay, day); scene.fog.color.copy(scene.background);
  }
  SC.setTime = f => { dayG = f; };
  function tick(dt) {
    time += dt; if (orbit) G.y += orbit * dt;
    if (menu) { G.tx = Math.sin(time * .045) * 11; G.tz = Math.cos(time * .03) * 2.5; G.d = 13; G.p = .7; G.y = Math.sin(time * .02) * .25; }
    G.ty = Math.max(0, hAt(G.tx, G.tz)) * Math.max(0, Math.min(1, (8 - G.d) / 4));
    const k = 1 - Math.exp(-dt * (menu ? 1.2 : cmd ? 2.2 : 5));
    for (const kk in C) C[kk] += (G[kk] - C[kk]) * k;
    const cp = Math.cos(C.p);
    cam.position.set(C.tx + C.d * cp * Math.sin(C.y), C.ty + C.d * Math.sin(C.p), C.tz + C.d * cp * Math.cos(C.y));
    cam.position.y = Math.max(cam.position.y, hAt(cam.position.x, cam.position.z) + .12); // mai sotto terra
    if (shakeA > .001) { cam.position.x += rnd(-1, 1) * shakeA; cam.position.y += rnd(-1, 1) * shakeA * .6; cam.position.z += rnd(-1, 1) * shakeA; shakeA *= Math.pow(.02, dt); }
    cam.lookAt(C.tx, C.ty, C.tz);
    boardMat.uniforms.uT.value = time; boardMat.uniforms.uCam.value.copy(cam.position);
    daylight(dt); boardMat.uniforms.uFl.value.set(flash.position.x, flash.position.y, flash.position.z, Math.min(1.6, flash.intensity / 9));
    // colori di proprietà animati
    if (ownDirty) {
      let still = false;
      for (let i = 0; i < 64 * 4; i++) { const d = ownTgt[i] - ownCur[i]; if (Math.abs(d) > .004) { ownCur[i] += d * Math.min(1, dt * 3.5); still = true; } else ownCur[i] = ownTgt[i]; ownData[i] = ownCur[i] * 255; }
      ownTex.needsUpdate = true; ownDirty = still;
    }
    flash.intensity *= Math.pow(.001, dt);
    // carri: rotazione, caduta, rinculo
    for (const t of tv) {
      const h = t.holder; let d = h.userData.yaw - h.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); h.rotation.y += d * Math.min(1, dt * 4);
      for (const k of t.tanks) {
        if (k.userData.drop !== undefined) { k.userData.drop += dt * 2.6; const q = Math.min(1, k.userData.drop); k.position.y = 1.4 * (1 - q) * (1 - q) + Math.abs(Math.sin(q * Math.PI * 2)) * .04 * (1 - q); if (q >= 1) { k.position.y = 0; delete k.userData.drop; } }
        const tg = k.userData.tur; if (tg.userData.recoil) { tg.userData.recoil = Math.max(0, tg.userData.recoil - dt * 4); tg.position.x = tg.userData.bx - Math.sin(tg.userData.recoil * Math.PI) * .03 * (k.userData.rk || 1); }
        if (k.userData.kind === 'tank') {
          const u = k.userData, r = tg.userData.recoil || 0;
          k.rotation.z = Math.sin(r * Math.PI) * .07 + Math.sin(time * 38 + u.ph) * .0025; // lo scafo rincula al colpo e il motore vibra
          if (u.ant) { u.ant.rotation.x = Math.sin(time * 2.3 + u.ph) * .08 + Math.sin(r * Math.PI * 3) * .3; u.ant.rotation.z = Math.sin(time * 1.7 + u.ph) * .05; }
          u.ex -= dt; if (u.ex < 0 && C.d < 16 && parts.length < 500) { u.ex = rnd(1.5, 3.5); const q = new THREE.Vector3(-.29, .1, 0); k.localToWorld(q); smokePuff(q, .12 * k.scale.x, 1.6, true, 0, .18); }
        }
      }
    }
    // particelle
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i]; p.age += dt;
      if (p.age < 0) continue; p.obj.visible = true;
      const q = p.age / p.life;
      if (q >= 1) { p.upd(p.obj, 1, dt); scene.remove(p.obj); if (p.obj.isSprite) p.obj.material.dispose(); else if (p.obj.userData.disp) { p.obj.geometry.dispose(); p.obj.material.dispose(); } parts.splice(i, 1); continue; }
      p.upd(p.obj, q, dt);
    }
    // nuvole
    const co = Math.max(0, Math.min(1, (C.d - 9) / 14)) * .22;
    for (const c of clouds) { c.position.x += c.userData.v * dt; if (c.position.x > BW / 2 + 6) c.position.x = -BW / 2 - 6; c.material.opacity = co; }
    // etichette
    const W = innerWidth, H = innerHeight, near = C.d < 12;
    labelsEl.classList.toggle('near', near); labelsEl.classList.toggle('far', C.d > 19);
    for (const t of tv) {
      if (t.lbl.style.display === 'none') continue;
      v3.set(t.pos.x, t.pos.y + .34 * t.s, t.pos.z).project(cam);
      if (v3.z > 1) { t.lbl.style.opacity = 0; continue; }
      t.lbl.style.opacity = '';
      t.lbl.style.transform = `translate(${((v3.x * .5 + .5) * W).toFixed(1)}px,${((-v3.y * .5 + .5) * H).toFixed(1)}px) translate(-50%,-50%)`;
    }
  }
  SC.terr = i => tv[i];
  SC.dbg = () => ({ scene, boardMat, R, cam, C, flyover });
  window.SCENE = SC;
})();
