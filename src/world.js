// ---------- the shop ----------
const SLOT_X = [-3.6, -1.8, 0, 1.8, 3.6];
const TRAY_CENTER = new THREE.Vector3(-6.58, 0.925, -1.7);
const LID_OPEN = -2.85;
const CUSTOMER_SPOT = new THREE.Vector3(0.4, 0, 2.5);

// all product fronts live in one atlas so every product box shares a single material
let PRODUCT_ATLAS = null;
function productAtlas() {
  if (PRODUCT_ATLAS) return PRODUCT_ATLAS;
  const c = makeCanvas(1024, 640);
  const g = c.getContext('2d');
  PRODUCTS.forEach((_, i) => g.drawImage(drawProduct(i), (i % 4) * 256, Math.floor(i / 4) * 320));
  const tex = canvasTex(c);
  PRODUCT_ATLAS = { tex, mat: new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55 }), cards: [] };
  return PRODUCT_ATLAS;
}
function atlasRect(i, part) {
  const cx = (i % 4) * 256, cy = Math.floor(i / 4) * 320;
  const r = part === 'front' ? [cx + 2, cy + 2, 252, 316] : part === 'side' ? [cx + 20, cy + 10, 30, 70] : [cx + 20, cy + 110, 30, 30];
  return { u0: r[0] / 1024, u1: (r[0] + r[2]) / 1024, v0: 1 - (r[1] + r[3]) / 640, v1: 1 - r[1] / 640 };
}
function productBox(parent, i, x, y, z, ry = 0, w = 0.12, h = 0.16, d = 0.07) {
  i %= PRODUCTS.length;
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.attributes.uv;
  const parts = ['side', 'side', 'top', 'top', 'front', 'side'];
  for (let f = 0; f < 6; f++) {
    const r = atlasRect(i, parts[f]);
    for (let k = 0; k < 4; k++) {
      const vi = f * 4 + k;
      uv.setXY(vi, lerp(r.u0, r.u1, uv.getX(vi)), lerp(r.v0, r.v1, uv.getY(vi)));
    }
  }
  const m = new THREE.Mesh(geo, productAtlas().mat);
  m.position.set(x, y + h / 2, z);
  m.rotation.y = ry;
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}
function productCard(parent, i, x, y, z) {
  i %= PRODUCTS.length;
  const geo = new THREE.PlaneGeometry(0.085, 0.11);
  const r = atlasRect(i, 'front');
  const uv = geo.attributes.uv;
  for (let k = 0; k < uv.count; k++) uv.setXY(k, lerp(r.u0, r.u1, uv.getX(k)), lerp(r.v0, r.v1, uv.getY(k)));
  const m = new THREE.Mesh(geo, productAtlas().mat);
  m.position.set(x, y, z);
  m.rotation.x = -0.15;
  parent.add(m);
  return m;
}
function hangSign(scene, text, x, y, z, color) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  scene.add(g);
  const tex = canvasTex(drawHangSign(text, color));
  const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, emissive: '#ffffff', emissiveIntensity: 0.12, emissiveMap: tex });
  addMesh(g, new THREE.PlaneGeometry(1.0, 0.25), m, 0, 0, 0.004, { cast: false });
  addMesh(g, new THREE.PlaneGeometry(1.0, 0.25), m, 0, 0, -0.004, { ry: Math.PI, cast: false });
  box(g, 1.02, 0.27, 0.006, mat(color, { roughness: 0.6 }), 0, 0, 0, { cast: false });
  for (const sx of [-0.4, 0.4]) addMesh(g, new THREE.CylinderGeometry(0.003, 0.003, 3.4 - y - 0.13, 6), mat('#8a8f96', { metalness: 0.8, roughness: 0.3 }), sx, (3.4 - y) / 2 + 0.065, 0, { cast: false });
  return g;
}

function buildWorld(scene) {
  const W = { colliders: [], shelf: [], anim: [] };
  const col = (x0, x1, z0, z1) => W.colliders.push({ x0, x1, z0, z1 });

  // ---------- materials ----------
  const floorMat = new THREE.MeshStandardMaterial({ map: canvasTex(woodTexture('#d8c6aa', 8), 3.5, 1.9), roughness: 0.55 });
  const tileMat = new THREE.MeshStandardMaterial({ map: canvasTex(tileTexture(), 3.5, 1.1), roughness: 0.5 });
  const wallMat = new THREE.MeshStandardMaterial({ map: canvasTex(wallpaperTexture('#d7ebe4', 'rgba(255,255,255,0.35)', 'rgba(255,255,255,0.7)'), 7, 1.7), roughness: 0.9 });
  const wallMatSide = new THREE.MeshStandardMaterial({ map: canvasTex(wallpaperTexture('#f3efe8', 'rgba(150,185,220,0.16)', 'rgba(140,180,215,0.3)'), 6, 1.7), roughness: 0.9 });
  const panelMat = new THREE.MeshStandardMaterial({ map: canvasTex(panelTexture('#a9c6e6'), 7, 1), roughness: 0.7 });
  const panelMatSide = new THREE.MeshStandardMaterial({ map: canvasTex(panelTexture('#a9c6e6'), 6, 1), roughness: 0.7 });
  const wood = mat('#f1f4f8', { roughness: 0.45 });
  const darkWood = mat('#c6d1de', { roughness: 0.5 });
  const lightWood = mat('#fbfcfd', { roughness: 0.45 });
  const cream = mat('#f4f0ea', { roughness: 0.8 });
  const oak = new THREE.MeshStandardMaterial({ map: canvasTex(woodTexture('#d9c3a1', 4, 1024, 512, false), 2, 1), roughness: 0.55 });
  const sage = mat('#8fb4de', { roughness: 0.55 });
  const brass = mat('#cfd5dc', { roughness: 0.22, metalness: 0.9 });
  const counterTop = new THREE.MeshPhysicalMaterial({ map: canvasTex(terrazzoTexture(), 3, 3), roughness: 0.3, clearcoat: 0.35, clearcoatRoughness: 0.3 });

  // ---------- floor, walls, ceiling ----------
  addMesh(scene, new THREE.PlaneGeometry(14, 7.6), floorMat, 0, 0, -2.2, { rx: -Math.PI / 2, cast: false });
  addMesh(scene, new THREE.PlaneGeometry(14, 4.4), tileMat, 0, 0, 3.8, { rx: -Math.PI / 2, cast: false });
  addMesh(scene, new THREE.PlaneGeometry(14, 3.4), wallMat, 0, 1.7, -6, { cast: false });
  addMesh(scene, new THREE.PlaneGeometry(14, 1.0), panelMat, 0, 0.5, -5.99, { cast: false });
  addMesh(scene, new THREE.PlaneGeometry(12, 3.4), wallMatSide, -7, 1.7, 0, { ry: Math.PI / 2, cast: false });
  addMesh(scene, new THREE.PlaneGeometry(12, 1.0), panelMatSide, -6.99, 0.5, 0, { ry: Math.PI / 2, cast: false });
  addMesh(scene, new THREE.PlaneGeometry(12, 3.4), wallMatSide, 7, 1.7, 0, { ry: -Math.PI / 2, cast: false });
  addMesh(scene, new THREE.PlaneGeometry(12, 1.0), panelMatSide, 6.99, 0.5, 0, { ry: -Math.PI / 2, cast: false });
  box(scene, 14, 0.05, 0.05, lightWood, 0, 1.0, -5.97);
  box(scene, 0.05, 0.05, 12, lightWood, -6.97, 1.0, 0);
  box(scene, 0.05, 0.05, 12, lightWood, 6.97, 1.0, 0);
  box(scene, 14, 0.12, 0.03, darkWood, 0, 0.06, -5.98);
  box(scene, 0.03, 0.12, 12, darkWood, -6.98, 0.06, 0);
  box(scene, 0.03, 0.12, 12, darkWood, 6.98, 0.06, 0);
  addMesh(scene, new THREE.PlaneGeometry(14, 12), mat('#f8fafc', { roughness: 0.95 }), 0, 3.4, 0, { rx: Math.PI / 2, cast: false });
  box(scene, 14, 0.1, 0.1, lightWood, 0, 3.35, -5.95, { cast: false });

  // front wall with door + big window
  const fw = (x0, x1, y0, y1, m = cream) => box(scene, x1 - x0, y1 - y0, 0.22, m, (x0 + x1) / 2, (y0 + y1) / 2, 6.1);
  fw(-7, -5.3, 0, 3.4);
  fw(-5.3, -3.9, 2.4, 3.4);
  fw(-3.9, -2.8, 0, 3.4);
  fw(-2.8, 6.0, 0, 0.85, sage);
  fw(-2.8, 6.0, 2.7, 3.4);
  fw(6.0, 7, 0, 3.4);
  for (const x of [-2.8, -0.6, 1.6, 3.8, 6.0]) box(scene, 0.09, 1.9, 0.28, lightWood, x, 1.78, 6.1);
  for (const y of [0.86, 2.3, 2.69]) box(scene, 8.9, 0.07, 0.28, lightWood, 1.6, y, 6.1);
  box(scene, 9.0, 0.05, 0.36, lightWood, 1.6, 0.86, 5.88);
  const glass = new THREE.MeshStandardMaterial({ color: '#d9ecf2', roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.1, depthWrite: false });
  addMesh(scene, new THREE.PlaneGeometry(8.8, 1.85), glass, 1.6, 1.78, 6.12, { cast: false, receive: false });
  const decal = new THREE.MeshBasicMaterial({ map: canvasTex(drawWindowDecal()), transparent: true, depthWrite: false });
  addMesh(scene, new THREE.PlaneGeometry(2.0, 0.5), decal, 0.5, 2.0, 6.07, { ry: Math.PI, cast: false });
  // window sill decor
  makePlant(scene, -2.2, 0.885, 5.88, 0.55);
  makePlant(scene, 2.7, 0.885, 5.88, 0.5, 1);
  makePlant(scene, 5.3, 0.885, 5.88, 0.6);
  makePlant(scene, 0.6, 0.885, 5.88, 0.42, 1);

  // door
  const door = new THREE.Group();
  door.position.set(-5.3, 0, 6.06);
  scene.add(door);
  const doorM = mat('#3f8f95', { roughness: 0.5 });
  box(door, 0.14, 2.38, 0.06, doorM, 0.07, 1.19, 0);
  box(door, 0.14, 2.38, 0.06, doorM, 1.33, 1.19, 0);
  box(door, 1.4, 0.9, 0.06, doorM, 0.7, 0.45, 0);
  box(door, 1.4, 0.2, 0.06, doorM, 0.7, 2.29, 0);
  addMesh(door, new THREE.PlaneGeometry(1.12, 1.3), glass, 0.7, 1.55, 0, { cast: false, receive: false });
  addMesh(door, new THREE.SphereGeometry(0.04, 12, 8), brass, 1.22, 1.05, -0.06);
  addMesh(door, new THREE.SphereGeometry(0.04, 12, 8), brass, 1.22, 1.05, 0.06);
  const openSign = new THREE.MeshStandardMaterial({ map: canvasTex(drawOpenSign()), roughness: 0.7 });
  addMesh(door, new THREE.PlaneGeometry(0.44, 0.22), openSign, 0.7, 1.75, -0.035, { ry: Math.PI });
  W.door = door;
  const bell = new THREE.Group();
  bell.position.set(-4.6, 2.48, 5.92);
  scene.add(bell);
  addMesh(bell, new THREE.CylinderGeometry(0.004, 0.004, 0.08, 4), brass, 0, -0.04, 0);
  addMesh(bell, new THREE.SphereGeometry(0.05, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.6), brass, 0, -0.1, 0);
  W.doorBell = bell;

  // ---------- lights: bright, clean, neutral white ----------
  const hemi = new THREE.HemisphereLight('#f6f3ee', '#b8b0a6', 0.55);
  scene.add(hemi);
  W.hemi = hemi;
  const sun = new THREE.DirectionalLight('#fff6ec', 2.0);
  sun.position.set(-4, 7, 16);
  sun.target.position.set(0, 0, 0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 1, far: 45 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.045;
  scene.add(sun, sun.target);
  W.sun = sun;
  W.lamps = [];
  const glowWhite = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const trim = mat('#dfe5ec', { roughness: 0.4 });
  const recessed = (x, z, light) => {
    addMesh(scene, new THREE.CircleGeometry(0.2, 32), glowWhite, x, 3.392, z, { rx: Math.PI / 2, cast: false });
    addMesh(scene, new THREE.TorusGeometry(0.21, 0.015, 8, 40), trim, x, 3.39, z, { rx: Math.PI / 2, cast: false });
    if (light) {
      const pl = new THREE.PointLight('#fff5ea', 5.5, 0, 2);
      pl.position.set(x, 3.15, z);
      scene.add(pl);
      W.lamps.push({ light: pl, base: 5.5 });
    }
  };
  for (const x of [-4.5, -1.5, 1.5, 4.5]) for (const z of [-4.2, -1.4]) recessed(x, z, (x === -4.5 || x === 1.5) === (z === -4.2) || x === -1.5 && z === -1.4);
  for (const x of [-4.5, -1.5, 1.5, 4.5]) recessed(x, 3.8, x === -1.5 || x === 4.5);
  const pendant = (x, z, shade) => {
    const g = new THREE.Group();
    g.position.set(x, 3.4, z);
    scene.add(g);
    addMesh(g, new THREE.CylinderGeometry(0.005, 0.005, 0.75, 6), mat('#9aa6b4'), 0, -0.375, 0, { cast: false });
    addMesh(g, new THREE.SphereGeometry(0.2, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2), mat(shade, { roughness: 0.35 }), 0, -0.95, 0, { cast: false });
    addMesh(g, new THREE.SphereGeometry(0.197, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2), mat('#ffffff', { roughness: 0.4, side: THREE.BackSide }), 0, -0.95, 0, { cast: false });
    addMesh(g, new THREE.CylinderGeometry(0.03, 0.035, 0.05, 20), brass, 0, -0.76, 0, { cast: false });
    addMesh(g, new THREE.SphereGeometry(0.05, 20, 14), glowWhite, 0, -0.97, 0, { cast: false });
    const pl = new THREE.PointLight('#fff0dc', 3.4, 0, 2);
    pl.position.set(0, -1.02, 0);
    g.add(pl);
    W.lamps.push({ light: pl, base: 3.2 });
  };
  pendant(-1.0, 0.9, '#9fd4c4');
  pendant(2.6, 0.9, '#8fb4de');
  pendant(-1.6, 4.2, '#f2c4cc');
  pendant(3.6, 4.6, '#9fd4c4');

  // ---------- front counter ----------
  // customer-facing blue panel, open storage cubbies on the pharmacist side
  box(scene, 9.4, 0.98, 0.04, sage, 1.5, 0.49, 1.93);
  addMesh(scene, new THREE.PlaneGeometry(9.3, 0.86), new THREE.MeshStandardMaterial({ map: canvasTex(panelTexture('#8fb4de'), 5, 1), roughness: 0.6 }), 1.5, 0.5, 1.953, { cast: false });
  for (const x of [-3.18, 6.18]) box(scene, 0.04, 0.98, 0.6, wood, x, 0.49, 1.64);
  for (const x of [-1.7, -0.1, 1.5, 3.1, 4.7]) box(scene, 0.03, 0.94, 0.52, wood, x, 0.49, 1.64);
  for (const y of [0.075, 0.5]) box(scene, 9.32, 0.03, 0.54, wood, 1.5, y, 1.64);
  box(scene, 9.32, 0.05, 0.03, darkWood, 1.5, 0.025, 1.385);
  rbox(scene, 9.6, 0.06, 0.8, 0.02, counterTop, 1.5, 1.01, 1.62);
  const binCols = ['#bfe3d6', '#f6d6dc', '#fbe8b5', '#c9dcf3'];
  for (let bay = 0; bay < 6; bay++) {
    const bx = -2.45 + bay * 1.6;
    for (const sy of [0.09, 0.515]) {
      for (let k = 0; k < 3; k++) {
        if ((bay + k + (sy > 0.3 ? 1 : 0)) % 4 === 3) continue;
        rbox(scene, 0.42, 0.22, 0.4, 0.02, mat(binCols[(bay + k) % 4], { roughness: 0.5 }), bx - 0.48 + k * 0.48, sy + 0.11, 1.62);
      }
    }
  }
  col(-3.3, 6.3, 1.25, 2.02);
  // partition with goods
  rbox(scene, 2.6, 1.02, 0.36, 0.03, sage, -5.7, 0.51, 1.6);
  rbox(scene, 2.7, 0.05, 0.46, 0.02, counterTop, -5.65, 1.045, 1.6);
  col(-7, -4.4, 1.35, 1.85);
  for (let i = 0; i < 8; i++) productBox(scene, i, -6.45 + i * 0.27, 1.07, 1.7, 0);
  makePlant(scene, -6.8, 1.07, 1.55, 0.5, 1);
  // swing gate between the partition and the counter
  const gate = new THREE.Group();
  gate.position.set(-4.38, 0, 1.6);
  scene.add(gate);
  rbox(gate, 1.04, 0.06, 0.05, 0.02, lightWood, 0.53, 0.92, 0);
  rbox(gate, 1.04, 0.06, 0.05, 0.02, lightWood, 0.53, 0.12, 0);
  for (const x of [0.03, 1.03]) rbox(gate, 0.05, 0.9, 0.05, 0.02, lightWood, x, 0.5, 0);
  box(gate, 0.96, 0.72, 0.025, sage, 0.53, 0.52, 0);
  addMesh(gate, new THREE.CylinderGeometry(0.02, 0.02, 0.9, 16), brass, 0, 0.5, 0);
  W.gate = gate;
  hangSign(scene, 'Drop-off', 0.4, 2.35, 1.75, '#3f7fd0');
  hangSign(scene, 'Pick-up', -1.0, 2.35, 1.75, '#2f9aa6');
  hangSign(scene, 'Consultation', -2.6, 2.35, 1.75, '#5a74c8');

  // Rx drop tray
  rbox(scene, 0.38, 0.025, 0.3, 0.01, lightWood, 0.4, 1.052, 1.62);
  hitbox(scene, 0.5, 0.2, 0.45, 0.4, 1.1, 1.62, 'rx');
  W.rxSpot = new THREE.Vector3(0.4, 1.068, 1.62);
  // service bell
  const sb = new THREE.Group();
  sb.position.set(-0.5, 1.04, 1.84);
  scene.add(sb);
  addMesh(sb, new THREE.CylinderGeometry(0.06, 0.065, 0.015, 20), darkWood, 0, 0.008, 0);
  addMesh(sb, new THREE.SphereGeometry(0.05, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), brass, 0, 0.015, 0);
  addMesh(sb, new THREE.CylinderGeometry(0.006, 0.006, 0.02, 8), brass, 0, 0.07, 0);
  hitbox(scene, 0.16, 0.14, 0.16, -0.5, 1.1, 1.84, 'bell');

  // scanner
  const sc = new THREE.Group();
  sc.position.set(1.45, 1.04, 1.55);
  scene.add(sc);
  const dark = mat('#3b3f46', { roughness: 0.4 });
  rbox(sc, 0.12, 0.03, 0.14, 0.012, dark, 0, 0.015, 0);
  rbox(sc, 0.08, 0.05, 0.06, 0.012, dark, 0, 0.05, 0.03);
  const cradleGun = makeScanGun();
  cradleGun.group.position.set(0, 0.11, 0.0);
  cradleGun.group.rotation.set(-0.9, Math.PI, 0);
  cradleGun.win.material.opacity = 0.35;
  sc.add(cradleGun.group);
  W.scannerGun = cradleGun.group;
  rbox(scene, 0.4, 0.006, 0.3, 0.003, mat('#3a5f8f', { roughness: 0.9 }), 1.2, 1.043, 1.46, { cast: false });
  hitbox(scene, 0.36, 0.35, 0.38, 1.4, 1.2, 1.52, 'scanner');

  // counter phone, for calling doctors
  const ph = new THREE.Group();
  ph.position.set(1.86, 1.04, 1.36);
  ph.rotation.y = 0.15;
  scene.add(ph);
  const phM = mat('#e9eef5', { roughness: 0.4 });
  rbox(ph, 0.16, 0.045, 0.13, 0.015, phM, 0, 0.022, 0);
  rbox(ph, 0.1, 0.006, 0.06, 0.003, mat('#c9d4e2', { roughness: 0.5 }), 0, 0.046, -0.025, { cast: false });
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) addMesh(ph, new THREE.CylinderGeometry(0.006, 0.006, 0.004, 10), mat('#8fb4de', { roughness: 0.4 }), -0.022 + c * 0.022, 0.05, -0.045 + r * 0.016, { cast: false });
  const handset = new THREE.Group();
  handset.position.set(0, 0.05, 0.035);
  ph.add(handset);
  rbox(handset, 0.17, 0.022, 0.036, 0.01, phM, 0, 0.011, 0);
  for (const sx of [-1, 1]) rbox(handset, 0.045, 0.026, 0.046, 0.012, phM, sx * 0.07, 0.012, 0);
  const phLed = addMesh(ph, new THREE.SphereGeometry(0.005, 8, 6), new THREE.MeshBasicMaterial({ color: '#c9d4e2' }), 0.06, 0.047, -0.05, { cast: false });
  ph.userData.noMerge = true;
  W.phone = { group: ph, handset, led: phLed, rest: handset.position.clone() };
  hitbox(scene, 0.24, 0.18, 0.22, 1.86, 1.1, 1.36, 'phone');

  // pick-up basket: finished items wait here until the bag
  const bk = new THREE.Group();
  bk.position.set(-0.95, 1.045, 1.45);
  scene.add(bk);
  const wick = mat('#d9b98a', { roughness: 0.85 });
  const wickD = mat('#c7a271', { roughness: 0.9 });
  rbox(bk, 0.34, 0.012, 0.22, 0.004, wickD, 0, 0.006, 0);
  for (const sz of [-1, 1]) {
    rbox(bk, 0.34, 0.09, 0.012, 0.005, wick, 0, 0.045, sz * 0.105);
    rbox(bk, 0.012, 0.09, 0.22, 0.005, wick, sz * 0.165, 0.045, 0);
  }
  for (let i = 0; i < 3; i++) for (const sz of [-1, 1]) box(bk, 0.345, 0.006, 0.014, wickD, 0, 0.022 + i * 0.026, sz * 0.106, { cast: false });
  addMesh(bk, new THREE.TorusGeometry(0.1, 0.008, 8, 24, Math.PI), wickD, 0, 0.09, 0, { ry: Math.PI / 2, cast: false });
  W.basket = bk;
  W.basketSlots = [-0.115, -0.04, 0.04, 0.115].map((x) => new THREE.Vector3(-0.95 + x, 1.058, 1.45));
  hitbox(scene, 0.42, 0.26, 0.34, -0.95, 1.13, 1.45, 'basket');

  // monitor
  const mon = new THREE.Group();
  mon.position.set(2.1, 1.04, 1.72);
  mon.rotation.y = Math.PI;
  scene.add(mon);
  box(mon, 0.16, 0.012, 0.12, dark, 0, 0.006, 0);
  box(mon, 0.03, 0.2, 0.03, dark, 0, 0.11, 0.02);
  rbox(mon, 0.46, 0.3, 0.035, 0.012, mat('#f2f4f7', { roughness: 0.4 }), 0, 0.33, 0, { rx: -0.12 });
  const screenMat = new THREE.MeshBasicMaterial({ map: canvasTex(drawScreen(null, 'idle')) });
  W.screen = addMesh(mon, new THREE.PlaneGeometry(0.41, 0.256), screenMat, 0, 0.332, 0.019, { rx: -0.12, cast: false });

  // label printer
  const pr = new THREE.Group();
  pr.position.set(2.85, 1.04, 1.55);
  scene.add(pr);
  rbox(pr, 0.28, 0.15, 0.26, 0.03, mat('#f6f8fa', { roughness: 0.4 }), 0, 0.075, 0);
  box(pr, 0.2, 0.012, 0.02, dark, 0, 0.06, -0.127, { cast: false });
  rbox(pr, 0.26, 0.03, 0.2, 0.012, mat('#9cc0e6', { roughness: 0.4 }), 0, 0.15, 0.02);
  W.printerLed = addMesh(pr, new THREE.SphereGeometry(0.007, 8, 6), new THREE.MeshBasicMaterial({ color: '#6fe08a' }), 0.1, 0.1, -0.131, { cast: false });
  const stickerMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.7 });
  const sticker = addMesh(pr, new THREE.PlaneGeometry(0.17, 0.07), stickerMat, 0, 0.062, -0.06, { rx: -Math.PI / 2, rz: Math.PI, cast: false });
  sticker.visible = false;
  W.sticker = sticker;
  W.stickerMat = stickerMat;
  hitbox(scene, 0.38, 0.32, 0.42, 2.85, 1.15, 1.5, 'printer');

  // empty bottle rack
  const vr = new THREE.Group();
  vr.position.set(3.8, 1.04, 1.58);
  scene.add(vr);
  rbox(vr, 0.56, 0.05, 0.32, 0.012, lightWood, 0, 0.025, 0);
  for (let r = 0; r < 3; r++)
    for (let c = 0; c < 5; c++) {
      const v = makeVial();
      v.group.position.set(-0.2 + c * 0.1, 0.03, -0.09 + r * 0.09);
      v.group.scale.setScalar(0.9);
      vr.add(v.group);
    }
  hitbox(scene, 0.62, 0.3, 0.42, 3.8, 1.16, 1.58, 'vialRack');

  // counter decor: tea, candy jar, lamp, plant
  const mugM = mat('#f2b8c2', { roughness: 0.35 });
  addMesh(scene, new THREE.CylinderGeometry(0.04, 0.036, 0.09, 18), mugM, 5.0, 1.085, 1.42);
  addMesh(scene, new THREE.TorusGeometry(0.025, 0.007, 6, 12), mugM, 5.045, 1.09, 1.42, { ry: Math.PI / 2 });
  addMesh(scene, new THREE.CircleGeometry(0.036, 16), mat('#8a5a2e', { roughness: 0.1 }), 5.0, 1.125, 1.42, { rx: -Math.PI / 2, cast: false });
  W.steamOrigin = new THREE.Vector3(5.0, 1.14, 1.42);
  const jarGlass = new THREE.MeshStandardMaterial({ color: '#e8f4f6', roughness: 0.05, transparent: true, opacity: 0.25, depthWrite: false });
  addMesh(scene, new THREE.CylinderGeometry(0.08, 0.08, 0.2, 20, 1, true), jarGlass, 5.6, 1.14, 1.75, { cast: false });
  addMesh(scene, new THREE.SphereGeometry(0.06, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), jarGlass, 5.6, 1.24, 1.75, { cast: false });
  for (let i = 0; i < 26; i++) {
    const a = Math.random() * Math.PI * 2, r = Math.random() * 0.06;
    addMesh(scene, new THREE.SphereGeometry(0.015, 8, 6), mat(pick(['#e48fa5', '#f2d58a', '#9cc7a4', '#a9c8e8', '#f0a070']), { roughness: 0.3 }), 5.6 + Math.cos(a) * r, 1.06 + Math.random() * 0.12, 1.75 + Math.sin(a) * r, { cast: false });
  }
  makePlant(scene, 4.6, 1.04, 1.78, 0.38);

  // labeling mat, bag station, card reader, sanitizer, leaflets
  rbox(scene, 0.3, 0.005, 0.24, 0.002, mat('#d6e6f7', { roughness: 0.9 }), 2.45, 1.0425, 1.38, { cast: false });
  rbox(scene, 0.34, 0.005, 0.28, 0.002, mat('#e4edf7', { roughness: 0.9 }), -1.0, 1.0425, 1.48, { cast: false });
  for (let i = 0; i < 6; i++) rbox(scene, 0.2, 0.006, 0.12, 0.002, mat('#f8f4ea', { roughness: 0.95 }), -1.5, 1.046 + i * 0.007, 1.52, { ry: rand(-0.05, 0.05) });
  const stp = new THREE.Group();
  stp.position.set(-1.28, 1.04, 1.36);
  stp.rotation.y = 0.5;
  scene.add(stp);
  rbox(stp, 0.05, 0.02, 0.15, 0.008, mat('#c0574a', { roughness: 0.35 }), 0, 0.01, 0);
  rbox(stp, 0.045, 0.03, 0.14, 0.012, mat('#d4615e', { roughness: 0.35 }), 0, 0.038, -0.004, { rx: -0.08 });
  const cr = new THREE.Group();
  cr.position.set(-0.05, 1.04, 1.85);
  cr.rotation.y = Math.PI;
  scene.add(cr);
  rbox(cr, 0.09, 0.03, 0.15, 0.012, dark, 0, 0.03, 0, { rx: -0.35 });
  addMesh(cr, new THREE.PlaneGeometry(0.06, 0.045), new THREE.MeshBasicMaterial({ color: '#9fe0a8' }), 0, 0.05, -0.02, { rx: -Math.PI / 2 - 0.35, cast: false });
  addMesh(scene, new THREE.CylinderGeometry(0.035, 0.035, 0.14, 24), new THREE.MeshPhysicalMaterial({ color: '#cfe8f2', roughness: 0.05, transmission: 0.6, thickness: 0.02, transparent: true, opacity: 0.8 }), 5.75, 1.11, 1.88, { cast: false });
  addMesh(scene, new THREE.CylinderGeometry(0.012, 0.016, 0.05, 14), mat('#f6f3ec', { roughness: 0.4 }), 5.75, 1.2, 1.88);
  const lf = new THREE.Group();
  lf.position.set(4.9, 1.04, 1.85);
  scene.add(lf);
  rbox(lf, 0.3, 0.2, 0.08, 0.01, new THREE.MeshPhysicalMaterial({ color: '#e8f4f6', roughness: 0.05, transparent: true, opacity: 0.35 }), 0, 0.1, 0, { rx: -0.15 });
  for (let i = 0; i < 3; i++) productCard(lf, i, -0.095 + i * 0.095, 0.14, 0.01);

  // ---------- back shelving with medicine ----------
  box(scene, 9.0, 2.5, 0.03, mat('#cfe7df', { roughness: 0.8 }), 0, 1.25, -5.955);
  const frameBlue = mat('#a9c6e6', { roughness: 0.5 });
  for (const x of [-4.5, -2.7, -0.9, 0.9, 2.7, 4.5]) box(scene, 0.05, 2.5, 0.5, frameBlue, x, 1.25, -5.7);
  for (const y of [0.12, 0.62, 1.12, 1.6, 2.1]) box(scene, 9.05, 0.04, 0.52, oak, 0, y, -5.69);
  box(scene, 9.2, 0.08, 0.58, frameBlue, 0, 2.52, -5.68);
  col(-4.65, 4.65, -6, -5.4);
  const led = new THREE.MeshBasicMaterial({ color: '#fff6e8' });
  for (const y of [1.575, 2.075]) box(scene, 8.9, 0.012, 0.02, led, 0, y, -5.47, { cast: false, receive: false });
  for (const x of [-2.4, 2.4]) {
    const l = new THREE.PointLight('#fff6ea', 3.2, 0, 2);
    l.position.set(x, 1.85, -5.0);
    scene.add(l);
  }
  for (let i = 0; i < MEDS.length; i++) {
    const shelfY = i < 5 ? 1.62 : 1.14;
    const x = SLOT_X[i % 5];
    const bottles = [];
    for (let b = 0; b < 3; b++) {
      const sb2 = makeStockBottle(i);
      sb2.group.position.set(x - 0.24 + b * 0.24, shelfY, -5.62);
      sb2.group.rotation.y = rand(-0.25, 0.25);
      scene.add(sb2.group);
      bottles.push(sb2);
    }
    for (let b = 0; b < 4; b++) {
      const sb3 = makeStockBottle(i);
      sb3.group.position.set(x - 0.36 + b * 0.24, shelfY, -5.83);
      sb3.group.rotation.y = rand(-0.4, 0.4);
      scene.add(sb3.group);
    }
    const card = new THREE.MeshStandardMaterial({ map: canvasTex(drawShelfCard(MEDS[i])), roughness: 0.7, emissive: '#ffffff', emissiveIntensity: 0.06 });
    card.emissiveMap = card.map;
    addMesh(scene, new THREE.PlaneGeometry(0.32, 0.125), card, x, shelfY - 0.008, -5.415, { cast: false });
    hitbox(scene, 1.6, 0.38, 0.5, x, shelfY + 0.17, -5.65, 'shelf:' + i);
    W.shelf[i] = { bottles, x, y: shelfY };
  }
  // decor on other shelves
  // pharmacy stock on the other shelves: medicine boxes, amber dispensing bottles, labeled bins
  const amberStock = new THREE.MeshPhysicalMaterial({ color: '#c4741f', roughness: 0.15, transparent: true, opacity: 0.85, clearcoat: 1 });
  const deco = (y) => {
    for (let x = -4.35; x < 4.3; ) {
      const t = Math.random();
      if (t < 0.55) {
        const n = randInt(3, 6), pi = randInt(0, PRODUCTS.length - 1);
        for (let k = 0; k < n; k++) {
          productBox(scene, pi, x + 0.06, y + 0.02, -5.62, 0, 0.11, 0.16, 0.06);
          productBox(scene, pi, x + 0.06, y + 0.02, -5.8, 0, 0.11, 0.16, 0.06);
          x += 0.118;
        }
        x += 0.06;
      } else if (t < 0.85) {
        for (let k = 0; k < 4; k++) {
          addMesh(scene, new THREE.CylinderGeometry(0.04, 0.04, 0.13, 32), amberStock, x + 0.045, y + 0.085, -5.66);
          addMesh(scene, new THREE.CylinderGeometry(0.042, 0.042, 0.03, 32), mat('#f6f3ec', { roughness: 0.5 }), x + 0.045, y + 0.165, -5.66);
          x += 0.1;
        }
        x += 0.06;
      } else {
        addMesh(scene, new THREE.CylinderGeometry(0.07, 0.07, 0.24, 28), jarGlass, x + 0.08, y + 0.14, -5.7, { cast: false });
        addMesh(scene, new THREE.CylinderGeometry(0.062, 0.062, 0.15, 24), mat(pick(['#e48fa5', '#f2d58a', '#9cc7a4', '#c79bd9']), { roughness: 0.6 }), x + 0.08, y + 0.095, -5.7);
        addMesh(scene, new THREE.CylinderGeometry(0.076, 0.076, 0.03, 28), darkWood, x + 0.08, y + 0.27, -5.7);
        x += 0.25;
      }
    }
  };
  deco(2.12);
  deco(0.64);
  const binTex = ['Gauze', 'Syringes', 'Swabs', 'Gloves', 'Vials', 'Caps', 'Labels', 'Bags', 'Masks', 'Tape'];
  for (let i = 0; i < 10; i++) {
    const x = -4.05 + i * 0.9;
    rbox(scene, 0.78, 0.26, 0.42, 0.03, mat('#f4f1ea', { roughness: 0.6 }), x, 0.27, -5.7);
    const lm = new THREE.MeshStandardMaterial({ map: canvasTex(drawCategory(binTex[i], '#5b8fd0')), roughness: 0.7 });
    addMesh(scene, new THREE.PlaneGeometry(0.3, 0.056), lm, x, 0.3, -5.488, { cast: false });
  }
  const signMat = new THREE.MeshStandardMaterial({ map: canvasTex(drawSign()), roughness: 0.6, emissive: '#ffffff', emissiveIntensity: 0.35 });
  signMat.emissiveMap = signMat.map;
  addMesh(scene, new THREE.PlaneGeometry(2.8, 0.6), signMat, 0, 2.95, -5.92, { cast: false });

  // ---------- counting station (left wall) ----------
  rbox(scene, 0.74, 0.06, 2.6, 0.02, oak, -6.62, 0.89, -1.7);
  rbox(scene, 0.68, 0.86, 2.5, 0.02, mat('#bfe0d5', { roughness: 0.6 }), -6.64, 0.43, -1.7);
  for (let i = 0; i < 3; i++) {
    box(scene, 0.02, 0.24, 0.76, mat('#d6ede5'), -6.29, 0.65, -2.55 + i * 0.85);
    addMesh(scene, new THREE.SphereGeometry(0.02, 10, 8), brass, -6.27, 0.65, -2.55 + i * 0.85);
  }
  col(-7, -6.22, -3.05, -0.35);
  const pegMat = new THREE.MeshStandardMaterial({ map: canvasTex(pegboardTexture(), 2, 1), roughness: 0.9 });
  addMesh(scene, new THREE.PlaneGeometry(2.4, 0.85), pegMat, -6.985, 1.62, -1.7, { ry: Math.PI / 2, cast: false });
  for (let i = 0; i < 4; i++) {
    const g = new THREE.Group();
    g.position.set(-6.96, 1.75, -2.55 + i * 0.13);
    scene.add(g);
    box(g, 0.01, 0.18, 0.025, mat('#c9ccd1', { metalness: 0.8, roughness: 0.3 }), 0, -0.05, 0);
    box(g, 0.015, 0.1, 0.02, mat(pick(['#6f8fbf', '#c0574a', '#7fa98c']), { roughness: 0.5 }), 0, 0.08, 0);
  }
  const note = makeCanvas(256, 256);
  {
    const g = note.getContext('2d');
    g.fillStyle = '#fff3b0';
    g.fillRect(0, 0, 256, 256);
    g.fillStyle = '#6a5040';
    g.font = `700 34px ${HAND}`;
    g.fillText('count by', 30, 80);
    g.fillText('fives ♡', 50, 130);
    g.font = `600 26px ${HAND}`;
    g.fillText('breathe :)', 60, 200);
  }
  addMesh(scene, new THREE.PlaneGeometry(0.22, 0.22), new THREE.MeshStandardMaterial({ map: canvasTex(note), roughness: 0.9 }), -6.975, 1.65, -0.85, { ry: Math.PI / 2, rz: 0.05, cast: false });
  // tray
  const tray = buildTray();
  tray.group.position.copy(TRAY_CENTER);
  tray.group.rotation.y = Math.PI / 2;
  scene.add(tray.group);
  W.tray = tray;
  // spare spots for bottles waiting their turn
  W.stageSlots = [];
  rbox(scene, 0.15, 0.005, 0.58, 0.002, mat('#d6e6f7', { roughness: 0.9 }), -6.42, 0.9225, -1.03, { cast: false });
  for (let i = 0; i < 4; i++) W.stageSlots.push(new THREE.Vector3(-6.42, 0.925, -1.24 + i * 0.14));
  // desk lamp
  const dl = new THREE.Group();
  dl.position.set(-6.9, 0.92, -2.35);
  scene.add(dl);
  const lampM = mat('#8fcab8', { roughness: 0.35, metalness: 0.2 });
  addMesh(dl, new THREE.CylinderGeometry(0.08, 0.09, 0.03, 18), lampM, 0, 0.015, 0);
  addMesh(dl, new THREE.CylinderGeometry(0.01, 0.01, 0.62, 8), lampM, 0, 0.32, 0);
  addMesh(dl, new THREE.CylinderGeometry(0.009, 0.009, 0.62, 8), lampM, 0.12, 0.62, 0.3, { rx: Math.PI / 2 - 0.3, rz: -0.35 });
  addMesh(dl, new THREE.ConeGeometry(0.1, 0.14, 32, 1, true), mat('#8fcab8', { roughness: 0.35, side: THREE.DoubleSide }), 0.28, 0.6, 0.6, { cast: false });
  addMesh(dl, new THREE.SphereGeometry(0.03, 10, 8), new THREE.MeshBasicMaterial({ color: '#fff4d6' }), 0.28, 0.55, 0.6, { cast: false });
  const spot = new THREE.SpotLight('#fffaf2', 2.4, 3, 0.8, 0.85, 2);
  spot.position.set(-6.62, 1.47, -1.75);
  spot.target.position.copy(TRAY_CENTER);
  spot.castShadow = true;
  spot.shadow.mapSize.set(1024, 1024);
  spot.shadow.camera.near = 0.1;
  spot.shadow.camera.far = 2;
  spot.shadow.bias = -0.0002;
  scene.add(spot, spot.target);
  W.deskSpot = spot;
  makePlant(scene, -6.75, 0.92, -0.6, 0.4, 1);
  addMesh(scene, new THREE.CylinderGeometry(0.04, 0.035, 0.11, 24), mat('#7fa8d8'), -6.85, 0.975, -2.9);
  for (let i = 0; i < 4; i++) box(scene, 0.006, 0.14, 0.006, mat(pick(['#c0574a', '#6f8fbf', '#2b2a33', '#e9b35f'])), -6.85 + rand(-0.015, 0.015), 1.06, -2.9 + rand(-0.015, 0.015), { rz: rand(-0.2, 0.2) });

  // ---------- liquids corner (left wall, next to the counting station) ----------
  rbox(scene, 0.74, 0.06, 1.3, 0.02, oak, -6.62, 0.89, 0.45);
  rbox(scene, 0.68, 0.86, 1.2, 0.02, mat('#f6d6dc', { roughness: 0.6 }), -6.64, 0.43, 0.45);
  for (let i = 0; i < 2; i++) {
    box(scene, 0.02, 0.5, 0.5, mat('#fbe6ea'), -6.29, 0.45, 0.17 + i * 0.56);
    addMesh(scene, new THREE.SphereGeometry(0.02, 10, 8), brass, -6.27, 0.62, 0.17 + i * 0.56 + (i ? -0.18 : 0.18));
  }
  col(-7, -6.22, -0.3, 1.15);
  box(scene, 0.24, 0.03, 1.2, oak, -6.87, 1.3, 0.45);
  for (const z of [-0.08, 0.98]) box(scene, 0.2, 0.08, 0.02, frameBlue, -6.89, 1.25, z);
  W.syrups = [];
  for (let i = 0; i < LIQUIDS.length; i++) {
    const z = 0.08 + i * 0.37;
    const s = makeSyrupStock(i);
    s.group.position.set(-6.87, 1.315, z);
    s.group.rotation.y = Math.PI / 2;
    scene.add(s.group);
    s.group.userData.noMerge = true;
    s.home = s.group.position.clone();
    s.homeQuat = s.group.quaternion.clone();
    W.syrups[i] = s;
    const card = new THREE.MeshStandardMaterial({ map: canvasTex(drawSyrupCard(i)), roughness: 0.7, emissive: '#ffffff', emissiveIntensity: 0.06 });
    card.emissiveMap = card.map;
    addMesh(scene, new THREE.PlaneGeometry(0.24, 0.094), card, -6.744, 1.27, z, { ry: Math.PI / 2, cast: false });
    hitbox(scene, 0.26, 0.32, 0.3, -6.86, 1.45, z, 'syrup:' + i);
  }
  const lqSign = new THREE.MeshStandardMaterial({ map: canvasTex(drawCategory('Liquid Medicines', '#d9708a')), roughness: 0.6 });
  addMesh(scene, new THREE.PlaneGeometry(0.7, 0.13), lqSign, -6.985, 1.74, 0.45, { ry: Math.PI / 2, cast: false });
  // empty syrup bottles
  const lr = new THREE.Group();
  lr.position.set(-6.76, 0.92, 0.95);
  scene.add(lr);
  rbox(lr, 0.24, 0.03, 0.3, 0.01, lightWood, 0, 0.015, 0);
  for (let r = 0; r < 2; r++)
    for (let c = 0; c < 3; c++) {
      const b = makeLiquidBottle();
      b.group.position.set(-0.055 + r * 0.1, 0.03, -0.1 + c * 0.1);
      b.group.scale.setScalar(0.85);
      lr.add(b.group);
    }
  hitbox(scene, 0.3, 0.26, 0.36, -6.76, 1.05, 0.95, 'liqRack');
  W.liqRackPos = new THREE.Vector3(-6.76, 0.95, 0.95);
  // measuring mat: cylinder on the left, bottle spot on the right (as seen from the room)
  rbox(scene, 0.3, 0.005, 0.5, 0.002, mat('#fde4ea', { roughness: 0.9 }), -6.56, 0.9225, 0.42, { cast: false });
  const cyl = makeGradCylinder();
  cyl.group.position.set(-6.56, 0.925, 0.55);
  cyl.group.rotation.y = Math.PI / 2;
  scene.add(cyl.group);
  cyl.group.userData.noMerge = true;
  W.cyl = cyl;
  W.liqSpot = new THREE.Vector3(-6.56, 0.925, 0.32);
  addMesh(scene, new THREE.RingGeometry(0.04, 0.046, 32), new THREE.MeshBasicMaterial({ color: '#e7a3b5' }), -6.56, 0.9265, 0.32, { rx: -Math.PI / 2, cast: false });
  hitbox(scene, 0.34, 0.32, 0.55, -6.56, 1.06, 0.42, 'liqStation');
  rbox(scene, 0.14, 0.005, 0.3, 0.002, mat('#fde4ea', { roughness: 0.9 }), -6.4, 0.9225, 0.92, { cast: false });
  for (let i = 0; i < 2; i++) W.stageSlots.push(new THREE.Vector3(-6.4, 0.925, 0.85 + i * 0.14));
  // a second spare mat at the far end of the counting table (slots 6-9)
  rbox(scene, 0.15, 0.005, 0.58, 0.002, mat('#d6e6f7', { roughness: 0.9 }), -6.42, 0.9225, -2.71, { cast: false });
  for (let i = 0; i < 4; i++) W.stageSlots.push(new THREE.Vector3(-6.42, 0.925, -2.92 + i * 0.14));
  W.stageSlots.forEach((p, i) => hitbox(scene, 0.13, 0.2, 0.13, p.x, p.y + 0.08, p.z, 'stage:' + i));

  // apothecary cabinet
  rbox(scene, 0.52, 1.5, 2.1, 0.02, mat('#9fcfc5', { roughness: 0.5 }), -6.72, 0.75, -4.6);
  for (let r = 0; r < 5; r++)
    for (let c = 0; c < 5; c++) {
      rbox(scene, 0.02, 0.24, 0.36, 0.006, mat((r + c) % 2 ? '#c4e4dd' : '#d9efe9'), -6.455, 0.18 + r * 0.28, -5.44 + c * 0.42);
      addMesh(scene, new THREE.SphereGeometry(0.016, 8, 6), brass, -6.44, 0.18 + r * 0.28, -5.44 + c * 0.42, { cast: false });
    }
  col(-7, -6.4, -5.7, -3.5);
  makePlant(scene, -6.72, 1.5, -4.0, 0.6, 1);
  for (let i = 0; i < 3; i++) addMesh(scene, new THREE.CylinderGeometry(0.06, 0.06, 0.18, 16), jarGlass, -6.72, 1.59, -5.3 + i * 0.25, { cast: false });
  makePlant(scene, -5.3, 0, -5.45, 1.25, 1);
  col(-5.55, -5.05, -5.7, -5.2);

  // ---------- right side: vaccine fridge, verification desk (cat + record player), will-call bins ----------
  const fr = new THREE.Group();
  fr.position.set(6.62, 0, -4.7);
  fr.rotation.y = -Math.PI / 2;
  scene.add(fr);
  rbox(fr, 0.95, 1.95, 0.7, 0.03, mat('#d9dee2', { roughness: 0.35, metalness: 0.2 }), 0, 0.975, 0);
  addMesh(fr, new THREE.PlaneGeometry(0.8, 1.5), new THREE.MeshStandardMaterial({ color: '#b9d3e0', roughness: 0.6, emissive: '#a9d4ec', emissiveIntensity: 0.35 }), 0, 1.05, 0.33, { cast: false });
  for (const y of [0.55, 0.9, 1.25, 1.6]) {
    box(fr, 0.8, 0.012, 0.5, mat('#c9d4da', { roughness: 0.3 }), 0, y - 0.07, 0.06, { cast: false });
    for (let k = 0; k < 6; k++) productBox(fr, (k + Math.round(y * 10)) % PRODUCTS.length, -0.33 + k * 0.13, y - 0.064, 0.2, 0, 0.1, 0.12, 0.06);
  }
  addMesh(fr, new THREE.PlaneGeometry(0.86, 1.56), new THREE.MeshPhysicalMaterial({ color: '#dff1f8', roughness: 0.04, transparent: true, opacity: 0.22, clearcoat: 1 }), 0, 1.05, 0.355, { cast: false });
  box(fr, 0.03, 0.5, 0.04, mat('#c9ccd1', { metalness: 0.9, roughness: 0.25 }), 0.38, 1.05, 0.38);
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.075), new THREE.MeshStandardMaterial({ map: canvasTex(drawCategory('COLD STORAGE', '#3f7f74')), roughness: 0.6 }));
  fl.position.set(0, 1.88, 0.356);
  fr.add(fl);
  const frL = new THREE.PointLight('#dff4ff', 1.2, 2.2, 2);
  frL.position.set(0, 1.1, 0.5);
  fr.add(frL);
  col(6.25, 7, -5.2, -4.2);
  hitbox(scene, 0.3, 1.5, 0.9, 6.26, 1.05, -4.7, 'fridge');
  W.fridgeSpot = new THREE.Vector3(6.3, 1.1, -4.7);
  const fluSign = new THREE.MeshStandardMaterial({ map: canvasTex(drawCategory('Flu shots', '#5a74c8')), roughness: 0.6 });
  addMesh(scene, new THREE.PlaneGeometry(0.46, 0.086), fluSign, 6.255, 1.58, -4.7, { ry: -Math.PI / 2, cast: false });
  // verification desk
  rbox(scene, 0.7, 0.05, 1.7, 0.02, oak, 6.62, 0.9, -2.75);
  rbox(scene, 0.62, 0.86, 1.6, 0.02, mat('#c6daf0', { roughness: 0.6 }), 6.65, 0.43, -2.75);
  col(6.25, 7, -3.62, -1.88);
  const vm = new THREE.Group();
  vm.position.set(6.75, 0.925, -3.1);
  vm.rotation.y = -Math.PI / 2;
  scene.add(vm);
  box(vm, 0.14, 0.012, 0.1, dark, 0, 0.006, 0);
  box(vm, 0.025, 0.18, 0.025, dark, 0, 0.1, 0.02);
  rbox(vm, 0.44, 0.28, 0.03, 0.012, mat('#f2f4f7', { roughness: 0.4 }), 0, 0.3, 0);
  const vcan = makeCanvas(512, 320);
  {
    const g = vcan.getContext('2d');
    g.fillStyle = '#1f3f66';
    g.fillRect(0, 0, 512, 320);
    g.fillStyle = '#9fd0ff';
    g.font = `800 30px ${FONT}`;
    g.fillText('✚ Verify Rx', 24, 50);
    g.fillStyle = 'rgba(159,208,255,0.25)';
    for (let i = 0; i < 6; i++) g.fillRect(24, 80 + i * 36, 300 + ((i * 53) % 150), 14);
  }
  addMesh(vm, new THREE.PlaneGeometry(0.4, 0.25), new THREE.MeshBasicMaterial({ map: canvasTex(vcan) }), 0, 0.3, 0.016, { cast: false });
  rbox(scene, 0.16, 0.012, 0.36, 0.004, mat('#f0ebe2', { roughness: 0.6 }), 6.5, 0.931, -3.1);
  const pup = makePuppy();
  pup.group.position.set(5.72, 0, -2.6);
  pup.group.rotation.y = -Math.PI / 2 - 0.5;
  scene.add(pup.group);
  W.puppy = pup;
  hitbox(scene, 0.8, 0.55, 0.8, 5.72, 0.27, -2.6, 'puppy');
  // Biscuit's food bowl, in front of the bed
  const bowl = new THREE.Group();
  bowl.position.set(5.22, 0, -2.88);
  scene.add(bowl);
  const bowlPts = [[0.001, 0], [0.085, 0], [0.1, 0.012], [0.112, 0.05], [0.1, 0.055], [0.085, 0.02], [0.001, 0.02]].map(([r, y]) => new THREE.Vector2(r, y));
  addMesh(bowl, new THREE.LatheGeometry(bowlPts, 32), mat('#e48fa5', { roughness: 0.35 }), 0, 0, 0);
  const kib = new THREE.Group();
  kib.position.y = 0.02;
  bowl.add(kib);
  const kibM = mat('#b57a45', { roughness: 0.8 });
  for (let i = 0; i < 26; i++) {
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * 0.075;
    addMesh(kib, new THREE.SphereGeometry(0.011, 8, 6), kibM, Math.cos(a) * r, 0.006 + (0.075 - r) * 0.25 + Math.random() * 0.006, Math.sin(a) * r, { scale: [1, 0.7, 1], cast: false });
  }
  bowl.userData.noMerge = true;
  W.bowl = { group: bowl, kibble: kib };
  hitbox(scene, 0.32, 0.24, 0.32, 5.22, 0.1, -2.88, 'bowl');
  // toy ball (a level reward, hidden at first)
  const ball = addMesh(scene, new THREE.SphereGeometry(0.055, 24, 16), new THREE.MeshStandardMaterial({ map: canvasTex(drawToyBallTex()), roughness: 0.5 }), 5.1, 0.055, -2.1);
  ball.visible = false;
  ball.userData.noMerge = true;
  W.ball = ball;
  W.ballHit = hitbox(scene, 0.3, 0.3, 0.3, 5.1, 0.12, -2.1, 'ball');
  col(5.34, 6.1, -2.98, -2.22);
  const rp = new THREE.Group();
  rp.position.set(6.72, 0.925, -2.72);
  rp.rotation.y = -Math.PI / 2;
  scene.add(rp);
  rbox(rp, 0.36, 0.08, 0.3, 0.015, mat('#8a5a3a', { roughness: 0.5 }), 0, 0.04, 0);
  const platter = new THREE.Group();
  platter.position.set(-0.03, 0.085, 0);
  rp.add(platter);
  addMesh(platter, new THREE.CylinderGeometry(0.125, 0.125, 0.008, 48), new THREE.MeshPhysicalMaterial({ color: '#1d1b1f', roughness: 0.25, clearcoat: 1 }), 0, 0, 0);
  addMesh(platter, new THREE.CylinderGeometry(0.04, 0.04, 0.009, 32), mat('#e2a74c', { roughness: 0.6 }), 0, 0.001, 0);
  addMesh(platter, new THREE.BoxGeometry(0.03, 0.0095, 0.006), mat('#c0574a'), 0.02, 0.001, 0);
  addMesh(rp, new THREE.CylinderGeometry(0.012, 0.012, 0.04, 16), mat('#c9ccd1', { metalness: 0.8, roughness: 0.3 }), 0.13, 0.1, -0.1);
  box(rp, 0.18, 0.008, 0.012, mat('#c9ccd1', { metalness: 0.8, roughness: 0.3 }), 0.06, 0.12, -0.06, { ry: -0.7 });
  W.platter = platter;
  hitbox(scene, 0.42, 0.3, 0.45, 6.72, 1.0, -2.72, 'record');
  // will-call bins: alphabetized bags waiting for pick-up
  const wc = new THREE.Group();
  wc.position.set(6.82, 0, -0.35);
  wc.rotation.y = -Math.PI / 2;
  scene.add(wc);
  W.pickupShelf = wc;
  box(wc, 2.0, 1.9, 0.03, mat('#f6efe6', { roughness: 0.8 }), 0, 0.95, -0.17);
  for (const x of [-0.99, 0.99]) box(wc, 0.03, 1.9, 0.36, oak, x, 0.95, 0);
  box(wc, 2.02, 0.03, 0.36, oak, 0, 1.9, 0);
  const letters = ['A-B', 'C-D', 'E-F', 'G-H', 'I-K', 'L-M', 'N-O', 'P-R', 'S', 'T-V', 'W-Z', 'Ø'];
  W.bins = [];
  for (let r = 0; r < 4; r++)
    for (let c = 0; c < 3; c++) {
      const i = r * 3 + c;
      const x = -0.64 + c * 0.64, y = 0.22 + (3 - r) * 0.44;
      box(wc, 0.6, 0.38, 0.02, mat('#e6edf5', { roughness: 0.8 }), x, y, -0.16, { cast: false });
      box(wc, 0.62, 0.02, 0.34, oak, x, y - 0.2, 0.01);
      // the bags inside are filled in each morning (chores.js), filed by last name
      const contents = new THREE.Group();
      contents.position.set(x, y - 0.19, 0.04);
      contents.userData.noMerge = true;
      wc.add(contents);
      W.bins.push({ i, letters: letters[i], x, y, contents });
      hitbox(wc, 0.6, 0.38, 0.34, x, y, 0.02, 'bin:' + i);
      const lab = new THREE.MeshStandardMaterial({ map: canvasTex(drawBinLabel(letters[i])), roughness: 0.6 });
      addMesh(wc, new THREE.PlaneGeometry(0.1, 0.05), lab, x, y - 0.2, 0.182, { cast: false });
    }
  const wcs = new THREE.MeshStandardMaterial({ map: canvasTex(drawHangSign('Ready for Pick-up', '#2f9aa6')), roughness: 0.6 });
  addMesh(wc, new THREE.PlaneGeometry(1.1, 0.28), wcs, 0, 2.05, 0.02, { cast: false });
  col(6.45, 7, -1.4, 0.7);
  makePlant(scene, 6.4, 0, -5.6 + 0.05, 1.3, 1);

  // ---------- flu shot corner (shop floor, front right): a chair and a little vaccine fridge ----------
  {
    const wood = mat('#d9b98c', { roughness: 0.6 });
    const cushion = mat('#8fc1d8', { roughness: 0.9 });
    const ch = new THREE.Group();
    ch.position.set(6.55, 0, 2.62);
    ch.rotation.y = -Math.PI / 2; // the seat faces into the shop (-x)
    scene.add(ch);
    for (const [lx, lz] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]]) box(ch, 0.04, 0.44, 0.04, wood, lx, 0.22, lz);
    rbox(ch, 0.48, 0.05, 0.46, 0.015, wood, 0, 0.46, 0);
    rbox(ch, 0.44, 0.05, 0.42, 0.025, cushion, 0, 0.5, 0.01);
    rbox(ch, 0.48, 0.42, 0.04, 0.015, wood, 0, 0.72, -0.22);
    rbox(ch, 0.4, 0.3, 0.03, 0.02, cushion, 0, 0.74, -0.195);
    for (const sx of [-1, 1]) {
      box(ch, 0.04, 0.2, 0.04, wood, sx * 0.24, 0.6, 0.16);
      rbox(ch, 0.06, 0.03, 0.4, 0.012, wood, sx * 0.24, 0.71, -0.02);
    }
    col(6.28, 6.95, 2.34, 2.9);
    W.fluSeat = new THREE.Vector3(6.52, 0, 2.62);
    // mini fridge with a tray of swabs and syringes on top
    const mf = new THREE.Group();
    mf.position.set(6.66, 0, 3.55);
    mf.rotation.y = -Math.PI / 2;
    scene.add(mf);
    rbox(mf, 0.48, 0.86, 0.5, 0.03, mat('#eef2f5', { roughness: 0.35, metalness: 0.1 }), 0, 0.43, 0);
    addMesh(mf, new THREE.PlaneGeometry(0.38, 0.5), new THREE.MeshStandardMaterial({ color: '#cfe6f1', roughness: 0.5, emissive: '#b9e0f2', emissiveIntensity: 0.4 }), 0, 0.5, 0.236, { cast: false });
    box(mf, 0.36, 0.01, 0.2, mat('#c9d4da', { roughness: 0.3 }), 0, 0.42, 0.12, { cast: false });
    W.fluVials = [];
    for (let i = 0; i < 10; i++) {
      const v = makeFluVial();
      v.group.position.set(-0.14 + (i % 5) * 0.07, i < 5 ? 0.43 : 0.6, 0.15);
      if (i >= 5) box(mf, 0.36, 0.01, 0.2, mat('#c9d4da', { roughness: 0.3 }), 0, 0.59, 0.12, { cast: false });
      v.group.userData.noMerge = true;
      mf.add(v.group);
      W.fluVials.push(v.group);
    }
    addMesh(mf, new THREE.PlaneGeometry(0.42, 0.6), new THREE.MeshPhysicalMaterial({ color: '#e4f4fb', roughness: 0.05, transparent: true, opacity: 0.25, clearcoat: 1 }), 0, 0.5, 0.252, { cast: false });
    box(mf, 0.02, 0.3, 0.03, mat('#c9ccd1', { metalness: 0.9, roughness: 0.25 }), 0.19, 0.55, 0.27);
    const ml = new THREE.PointLight('#dff4ff', 0.5, 0.9, 2);
    ml.position.set(0, 0.55, 0.15);
    mf.add(ml);
    // supply tray on top
    rbox(mf, 0.36, 0.02, 0.24, 0.01, mat('#bcd8ec', { roughness: 0.5 }), 0, 0.87, 0.04);
    rbox(mf, 0.1, 0.05, 0.07, 0.008, mat('#f4f6f8', { roughness: 0.6 }), -0.1, 0.905, 0.04);
    for (let i = 0; i < 3; i++) rbox(mf, 0.04, 0.004, 0.04, 0.004, mat('#cfd8e6', { roughness: 0.3, metalness: 0.4 }), -0.1 + i * 0.012, 0.935 + i * 0.004, 0.04 - i * 0.01, { cast: false });
    for (let i = 0; i < 4; i++) addMesh(mf, new THREE.CylinderGeometry(0.004, 0.004, 0.09, 8), mat('#eef6fb', { roughness: 0.2 }), 0.05 + i * 0.02, 0.885, 0.04, { rx: Math.PI / 2, cast: false });
    hitbox(scene, 0.62, 1.0, 0.62, 6.62, 0.5, 3.55, 'fluFridge');
    col(6.36, 6.95, 3.28, 3.82);
    // sign on the wall
    const sg = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.18), new THREE.MeshStandardMaterial({ map: canvasTex(drawHangSign('Flu Shots', '#3f7fd0')), roughness: 0.6 }));
    sg.position.set(6.94, 2.33, 3.0);
    sg.rotation.y = -Math.PI / 2;
    scene.add(sg);
  }
  // wall clock
  const clk = new THREE.Group();
  clk.position.set(6.97, 2.35, -2.6);
  clk.rotation.y = -Math.PI / 2;
  scene.add(clk);
  addMesh(clk, new THREE.CylinderGeometry(0.26, 0.26, 0.04, 36), darkWood, 0, 0, 0.0, { rx: Math.PI / 2 });
  const face = makeCanvas(256, 256);
  {
    const g = face.getContext('2d');
    g.fillStyle = '#fbf4e6';
    g.beginPath();
    g.arc(128, 128, 124, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#5a4436';
    g.font = `800 30px ${FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (let i = 1; i <= 12; i++) {
      const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
      g.fillText(String(i), 128 + Math.cos(a) * 98, 128 + Math.sin(a) * 98);
    }
  }
  addMesh(clk, new THREE.CircleGeometry(0.235, 36), new THREE.MeshStandardMaterial({ map: canvasTex(face), roughness: 0.7 }), 0, 0, 0.021, { cast: false });
  const hand = (len, w) => {
    const p = new THREE.Group();
    p.position.z = 0.025;
    clk.add(p);
    box(p, w, len, 0.006, mat('#3a2a22'), 0, len / 2 - 0.02, 0, { cast: false });
    return p;
  };
  W.clockHour = hand(0.13, 0.016);
  W.clockMin = hand(0.19, 0.01);
  // health posters
  const poster = (x, y, z, ry, kind, w = 0.5) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = ry;
    scene.add(g);
    const h = w * 1.333;
    box(g, w + 0.05, h + 0.05, 0.02, lightWood, 0, 0, 0);
    addMesh(g, new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: canvasTex(drawPoster(kind)), roughness: 0.8 }), 0, 0, 0.011, { cast: false });
  };
  poster(-6.97, 2.32, 0.45, Math.PI / 2, 'hands', 0.42);
  poster(-6.97, 1.85, 3.0, Math.PI / 2, 'flu', 0.6);
  poster(6.97, 1.85, 3.0, -Math.PI / 2, 'ask', 0.6);
  poster(6.97, 1.85, 4.8, -Math.PI / 2, 'water');
  // waiting chairs + blood pressure station
  rbox(scene, 0.5, 0.45, 1.8, 0.04, oak, -6.6, 0.225, 4.4);
  rbox(scene, 0.48, 0.08, 1.7, 0.04, new THREE.MeshPhysicalMaterial({ color: '#f2c4cc', roughness: 0.9, sheen: 1, sheenColor: new THREE.Color('#ffe8ec') }), -6.6, 0.49, 4.4);
  for (const [z, c] of [[3.9, '#9fd4c4'], [4.9, '#a9c6e6']]) rbox(scene, 0.12, 0.3, 0.34, 0.06, new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.95, sheen: 1, sheenColor: new THREE.Color('#ffffff') }), -6.78, 0.68, z, { rz: 0.15 });
  addMesh(scene, new THREE.CircleGeometry(1.25, 64), new THREE.MeshStandardMaterial({ map: canvasTex(rugTexture()), roughness: 1 }), -5.3, 0.006, 4.3, { rx: -Math.PI / 2, cast: false });
  col(-6.9, -6.3, 3.45, 5.35);
  const bp = new THREE.Group();
  bp.position.set(-6.45, 0, 2.6);
  bp.rotation.y = Math.PI / 2;
  scene.add(bp);
  rbox(bp, 0.6, 0.75, 0.55, 0.05, mat('#eef0f1', { roughness: 0.4 }), 0, 0.375, 0);
  rbox(bp, 0.5, 0.5, 0.12, 0.04, mat('#eef0f1', { roughness: 0.4 }), 0, 1.0, -0.2);
  addMesh(bp, new THREE.PlaneGeometry(0.3, 0.2), new THREE.MeshBasicMaterial({ color: '#9fe0a8' }), 0, 1.08, -0.139, { cast: false });
  rbox(bp, 0.14, 0.12, 0.3, 0.05, mat('#3f7fd0', { roughness: 0.5 }), 0.24, 0.8, 0.05);
  const bps = new THREE.MeshStandardMaterial({ map: canvasTex(drawCategory('Blood Pressure', '#3f7fd0')), roughness: 0.6 });
  addMesh(bp, new THREE.PlaneGeometry(0.5, 0.095), bps, 0, 1.33, -0.139, { cast: false });
  col(-6.8, -6.1, 2.25, 2.95);
  makePlant(scene, -6.5, 0, 5.5, 1.1, 1);
  col(-6.85, -6.15, 5.15, 5.85);
  // over-the-counter aisle in the shop
  // each side holds two products: one on the left half, one on the right half
  W.otcSpots = {};
  W.tidy = [];
  const gondola = (x, z, cats, prods, tint) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    scene.add(g);
    rbox(g, 1.8, 1.45, 0.62, 0.02, mat(tint, { roughness: 0.5 }), 0, 0.725, 0);
    for (const side of [-1, 1]) {
      const pair = prods[side > 0 ? 0 : 1];
      // a few boxes on each side stay separate so they can get knocked over and tidied
      // two loose boxes in each product section (on different rows) so they can be mixed up
      const rowsA = [0, 1, 2, 3].sort(() => Math.random() - 0.5), rowsB = [0, 1, 2, 3].sort(() => Math.random() - 0.5);
      const loose = new Set([`${rowsA[0]}:${randInt(0, 3)}`, `${rowsA[1]}:${randInt(0, 3)}`, `${rowsB[0]}:${randInt(4, 7)}`, `${rowsB[1]}:${randInt(4, 7)}`]);
      const tidy = { name: cats[side > 0 ? 0 : 1], side, x, z, items: [], messy: false, id: W.tidy.length };
      W.tidy.push(tidy);
      for (let r = 0; r < 4; r++) {
        const y = 0.18 + r * 0.32;
        box(g, 1.8, 0.025, 0.12, oak, 0, y, side * 0.36);
        for (let k = 0; k < 8; k++) {
          const half = k < 4 ? 0 : 1;
          const lx = half ? 0.15 + (k - 4) * 0.2 : -0.75 + k * 0.2;
          const h = 0.17 + (k % 3) * 0.02;
          const product = pair[side > 0 ? half : 1 - half];
          const m = productBox(g, product, lx, y + 0.012, side * 0.37, side > 0 ? 0 : Math.PI, 0.13, h, 0.07);
          if (loose.has(`${r}:${k}`)) {
            m.userData.noMerge = true;
            hitbox(m, 0.2, h + 0.06, 0.26, 0, 0, 0.08, 'mess:' + tidy.id);
            tidy.items.push({ mesh: m, home: m.position.clone(), homeQuat: m.quaternion.clone(), h, product, half });
          }
        }
      }
      for (const half of [0, 1]) {
        const p = pair[side > 0 ? half : 1 - half];
        const hx = half ? 0.45 : -0.45;
        hitbox(scene, 0.86, 1.3, 0.2, x + hx, 0.75, z + side * 0.38, 'otc:' + p);
        W.otcSpots[p] = new THREE.Vector3(x + hx, 1.0, z + side * 0.4);
      }
      const ct = new THREE.MeshStandardMaterial({ map: canvasTex(drawCategory(cats[side > 0 ? 0 : 1], side > 0 ? '#3f7fd0' : '#2f9aa6')), roughness: 0.6 });
      addMesh(g, new THREE.PlaneGeometry(0.9, 0.17), ct, 0, 1.56, side * 0.02, { ry: side > 0 ? 0 : Math.PI, cast: false });
    }
    box(g, 0.9, 0.2, 0.03, mat('#f4f6f9', { roughness: 0.5 }), 0, 1.56, 0);
    // solid core so you can only take products from the side you are facing
    hitbox(scene, 1.8, 1.7, 0.5, x, 0.85, z, 'block');
    col(x - 0.95, x + 0.95, z - 0.45, z + 0.45);
  };
  gondola(3.0, 3.6, ['Cold & Flu', 'Vitamins'], [[0, 2], [1, 7]], '#cfe7df');
  gondola(5.3, 3.6, ['First Aid', 'Tummy & Sleep'], [[3, 6], [4, 5]], '#f4dde0');
  makePlant(scene, 6.4, 0, 5.5, 1.2);
  col(6.05, 6.75, 5.15, 5.85);

  // hanging plants
  for (const [x, z] of [[-3.4, 5.2], [5.0, 5.2], [-6.3, -0.2]]) {
    const hp = new THREE.Group();
    hp.position.set(x, 2.55, z);
    scene.add(hp);
    for (let i = 0; i < 3; i++) addMesh(hp, new THREE.CylinderGeometry(0.003, 0.003, 0.86, 3), mat('#6b4a2f'), Math.cos(i * 2.1) * 0.12, 0.42, Math.sin(i * 2.1) * 0.12, { cast: false, rz: Math.cos(i * 2.1) * 0.13, rx: -Math.sin(i * 2.1) * 0.13 });
    addMesh(hp, new THREE.SphereGeometry(0.15, 16, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), mat('#e6d6c0', { roughness: 0.8 }), 0, 0, 0);
    const leaf = mat('#6aa874', { roughness: 0.7 });
    for (let v = 0; v < 7; v++) {
      const a = (v / 7) * Math.PI * 2;
      const len = rand(0.3, 0.75);
      for (let k = 0; k < len / 0.07; k++) addMesh(hp, new THREE.SphereGeometry(0.03, 8, 6), leaf, Math.cos(a) * (0.13 + k * 0.006), -k * 0.07, Math.sin(a) * (0.13 + k * 0.006), { scale: [1, 0.6, 1.3], cast: false });
    }
  }

  const glowTex = canvasTex(spriteCanvas('soft'));
  const bulbs = [];
  for (let i = 0; i <= 44; i++) {
    const t = i / 44;
    bulbs.push(new THREE.Vector3(lerp(-2.7, 5.9, t), 2.62 - Math.sin(t * Math.PI * 4) ** 2 * 0.12, 5.93));
  }
  const string = new THREE.InstancedMesh(new THREE.SphereGeometry(0.016, 10, 8), new THREE.MeshBasicMaterial({ color: '#fff1d6' }), bulbs.length);
  const dmy = new THREE.Object3D();
  bulbs.forEach((p, i) => {
    dmy.position.copy(p);
    dmy.updateMatrix();
    string.setMatrixAt(i, dmy.matrix);
  });
  scene.add(string);
  scene.add(new THREE.Points(new THREE.BufferGeometry().setFromPoints(bulbs), new THREE.PointsMaterial({ size: 0.14, map: glowTex, color: '#ffe8c4', transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending })));
  // ---------- dust motes ----------
  const N = 260;
  const dp = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    dp[i * 3] = rand(-6.5, 6.5);
    dp[i * 3 + 1] = rand(0.3, 3.1);
    dp[i * 3 + 2] = rand(-5.5, 5.5);
  }
  const dg = new THREE.BufferGeometry();
  dg.setAttribute('position', new THREE.BufferAttribute(dp, 3));
  const dust = new THREE.Points(dg, new THREE.PointsMaterial({ size: 0.025, map: glowTex, color: '#ffffff', transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending }));
  scene.add(dust);
  W.dust = dust;

  // ---------- outside ----------
  buildOutside(scene, W);
  // things that move, hide or change stay as separate meshes
  for (const o of [door, bell, gate, W.scannerGun, tray.group, pup.group, platter, W.clockHour, W.clockMin]) o.userData.noMerge = true;
  for (const s of W.shelf) for (const b of s.bottles) b.group.userData.noMerge = true;
  W.merged = mergeStatic(scene);
  return W;
}

// Combine static meshes that share a material into one mesh each (far fewer draw calls).
function mergeStatic(root) {
  root.updateMatrixWorld(true);
  const buckets = new Map();
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || !o.visible) return;
    for (let p = o; p; p = p.parent) if (p.userData.noMerge || !p.visible) return;
    const m = o.material;
    if (Array.isArray(m) || m.transparent || !m.isMeshStandardMaterial || o.userData.interact) return;
    const g = o.geometry;
    const names = Object.keys(g.attributes);
    if (names.length !== 3 || !g.attributes.position || !g.attributes.normal || !g.attributes.uv) return;
    const key = m.uuid + (o.castShadow ? 'c' : '') + (o.receiveShadow ? 'r' : '');
    if (!buckets.has(key)) buckets.set(key, { mat: m, cast: o.castShadow, receive: o.receiveShadow, list: [] });
    buckets.get(key).list.push(o);
  });
  let merged = 0;
  const nm = new THREE.Matrix3();
  const v = new THREE.Vector3();
  for (const b of buckets.values()) {
    if (b.list.length < 2) continue;
    let total = 0;
    const geos = b.list.map((o) => {
      const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry;
      total += g.attributes.position.count;
      return [o, g];
    });
    const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), uvs = new Float32Array(total * 2);
    let off = 0;
    for (const [o, g] of geos) {
      const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
      nm.getNormalMatrix(o.matrixWorld);
      for (let i = 0; i < P.count; i++) {
        v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld);
        pos.set([v.x, v.y, v.z], (off + i) * 3);
        v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize();
        nor.set([v.x, v.y, v.z], (off + i) * 3);
        uvs.set([U.getX(i), U.getY(i)], (off + i) * 2);
      }
      off += P.count;
      o.parent.remove(o);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, b.mat);
    mesh.castShadow = b.cast;
    mesh.receiveShadow = b.receive;
    mesh.matrixAutoUpdate = false;
    root.add(mesh);
    merged += b.list.length;
  }
  return merged;
}

function buildTray() {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const trayM = new THREE.MeshPhysicalMaterial({ color: '#7fb0de', roughness: 0.32, clearcoat: 0.5 });
  const trayD = new THREE.MeshPhysicalMaterial({ color: '#6a9dcf', roughness: 0.32, clearcoat: 0.5 });
  const white = mat('#f4f6f8', { roughness: 0.3 });
  rbox(body, 0.5, 0.012, 0.34, 0.005, trayM, 0, -0.006, 0);
  addMesh(body, new THREE.PlaneGeometry(0.11, 0.32), mat('#9cc4ea', { roughness: 0.4 }), 0.168, 0.0003, 0, { rx: -Math.PI / 2, cast: false });
  rbox(body, 0.012, 0.026, 0.34, 0.005, trayD, -0.244, 0.007, 0);
  rbox(body, 0.012, 0.026, 0.34, 0.005, trayD, 0.244, 0.007, 0);
  rbox(body, 0.5, 0.026, 0.012, 0.005, trayD, 0, 0.007, -0.164);
  rbox(body, 0.5, 0.026, 0.012, 0.005, trayD, 0, 0.007, 0.164);
  addMesh(body, new THREE.CapsuleGeometry(0.0035, 0.31, 6, 16), white, 0.106, 0.003, 0, { rx: Math.PI / 2 });
  const lidPivot = new THREE.Group();
  lidPivot.position.set(0.244, 0.02, 0);
  body.add(lidPivot);
  rbox(lidPivot, 0.132, 0.005, 0.322, 0.002, new THREE.MeshPhysicalMaterial({ color: '#cfe4f5', roughness: 0.15, transparent: true, opacity: 0.6, clearcoat: 1 }), -0.066, 0, 0);
  rbox(lidPivot, 0.012, 0.012, 0.06, 0.004, white, -0.13, 0.004, 0);
  lidPivot.rotation.z = LID_OPEN;
  rbox(body, 0.045, 0.014, 0.034, 0.005, trayD, 0.2, 0.006, -0.178);
  // coasters for vial and stock bottle
  addMesh(group, new THREE.CylinderGeometry(0.05, 0.05, 0.006, 24), mat('#c9a06a', { roughness: 0.95 }), 0.3, 0.0, -0.215);
  addMesh(group, new THREE.CylinderGeometry(0.06, 0.06, 0.006, 24), mat('#c9a06a', { roughness: 0.95 }), -0.32, 0.0, -0.07);
  hitbox(group, 0.5, 0.14, 0.36, 0, 0.05, 0, 'tray');
  hitbox(group, 0.14, 0.22, 0.14, 0.3, 0.08, -0.215, 'station');
  hitbox(group, 0.15, 0.24, 0.15, -0.32, 0.09, -0.07, 'stockSpot');
  return {
    group,
    body,
    lidPivot,
    vialSpot: new THREE.Vector3(0.3, 0.003, -0.215),
    stockSpot: new THREE.Vector3(-0.32, 0.003, -0.07),
  };
}

function buildOutside(scene, W) {
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      top: { value: new THREE.Color('#8fb6e0') },
      bottom: { value: new THREE.Color('#ffd9a8') },
      glow: { value: new THREE.Color('#ffcf9a') },
      sunDir: { value: new THREE.Vector3(-0.2, 0.3, 1).normalize() },
      stars: { value: 0 },
    },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform vec3 top; uniform vec3 bottom; uniform vec3 glow; uniform vec3 sunDir; uniform float stars; varying vec3 vDir;
      float hash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      void main(){
        float h = clamp(vDir.y * 1.3 + 0.1, 0.0, 1.0);
        vec3 c = mix(bottom, top, pow(h, 0.65));
        float s = max(dot(vDir, normalize(sunDir)), 0.0);
        c += glow * (pow(s, 6.0) * 0.6 + pow(s, 400.0) * 3.0);
        vec3 q = floor(vDir * 160.0);
        float st = step(0.996, hash(q)) * stars * smoothstep(0.05, 0.4, vDir.y);
        c += vec3(st) * 0.9;
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(90, 32, 16), skyMat);
  scene.add(sky);
  W.sky = skyMat;
  addMesh(scene, new THREE.PlaneGeometry(80, 40), mat('#4a464c', { roughness: 0.4, metalness: 0.1 }), 0, -0.02, 28, { rx: -Math.PI / 2, cast: false });
  addMesh(scene, new THREE.PlaneGeometry(80, 4.2), mat('#a39a8f', { roughness: 0.9 }), 0, 0.0, 8.3, { rx: -Math.PI / 2, cast: false });
  box(scene, 80, 0.14, 0.25, mat('#8c847a'), 0, 0.05, 10.4, { cast: false });
  addMesh(scene, new THREE.PlaneGeometry(80, 4.2), mat('#a39a8f', { roughness: 0.9 }), 0, 0.0, 18.6, { rx: -Math.PI / 2, cast: false });
  // buildings across the street
  const bcols = ['#7a6070', '#8c6f62', '#6f7a8c', '#9c7e6a', '#6a7d6f', '#8a6a7a', '#7d7466'];
  const winGeo = new THREE.PlaneGeometry(0.7, 0.9);
  const litPos = [], darkPos = [];
  let x = -30;
  while (x < 30) {
    const w = rand(4, 7), h = rand(5, 11), d = 6;
    box(scene, w, h, d, mat(pick(bcols), { roughness: 0.9 }), x + w / 2, h / 2, 21 + d / 2, { cast: false });
    box(scene, w + 0.3, 0.3, d + 0.3, mat('#5a4a44'), x + w / 2, h + 0.15, 21 + d / 2, { cast: false });
    for (let fy = 1.4; fy < h - 0.8; fy += 1.8)
      for (let fx = x + 0.8; fx < x + w - 0.6; fx += 1.3) (Math.random() < 0.45 ? litPos : darkPos).push([fx, fy]);
    x += w + rand(0.2, 1.5);
  }
  const mkWin = (list, m) => {
    const im = new THREE.InstancedMesh(winGeo, m, list.length);
    const d = new THREE.Object3D();
    list.forEach(([fx, fy], i) => {
      d.position.set(fx, fy, 20.98);
      d.rotation.y = Math.PI;
      d.updateMatrix();
      im.setMatrixAt(i, d.matrix);
    });
    scene.add(im);
    return im;
  };
  W.winLit = new THREE.MeshStandardMaterial({ color: '#3a3440', emissive: '#ffc47a', emissiveIntensity: 0.2, roughness: 0.5 });
  mkWin(litPos, W.winLit);
  mkWin(darkPos, new THREE.MeshStandardMaterial({ color: '#2f3442', roughness: 0.3, metalness: 0.3 }));
  // trees
  for (const tx of [-9, -1.5, 8.5, 15]) {
    addMesh(scene, new THREE.CylinderGeometry(0.12, 0.16, 2.2, 8), mat('#5a4030'), tx, 1.1, 9.2);
    for (let i = 0; i < 4; i++) addMesh(scene, new THREE.SphereGeometry(rand(0.9, 1.3), 14, 10), mat(pick(['#5d8a5a', '#6f9a5f', '#557d55']), { roughness: 0.9 }), tx + rand(-0.6, 0.6), 2.8 + rand(0, 1.0), 9.2 + rand(-0.5, 0.5));
  }
  // street lamp
  const sl = new THREE.Group();
  sl.position.set(3.2, 0, 9.6);
  scene.add(sl);
  addMesh(sl, new THREE.CylinderGeometry(0.06, 0.08, 3.6, 10), mat('#2e3a36', { roughness: 0.5 }), 0, 1.8, 0);
  addMesh(sl, new THREE.CylinderGeometry(0.18, 0.1, 0.35, 8), mat('#2e3a36'), 0, 3.75, 0);
  const slBulb = addMesh(sl, new THREE.SphereGeometry(0.12, 12, 8), new THREE.MeshBasicMaterial({ color: '#7a6a50' }), 0, 3.62, 0, { cast: false });
  const slLight = new THREE.PointLight('#ffcc8a', 0, 0, 2);
  slLight.position.set(0, 3.5, 0);
  sl.add(slLight);
  W.streetBulb = slBulb;
  W.streetLight = slLight;
  // rain
  const RN = 1600;
  const rp = new Float32Array(RN * 6);
  for (let i = 0; i < RN; i++) {
    const rx = rand(-16, 16), ry = rand(0, 10), rz = rand(6.6, 24);
    rp.set([rx, ry, rz, rx + 0.03, ry - 0.4, rz], i * 6);
  }
  const rg = new THREE.BufferGeometry();
  rg.setAttribute('position', new THREE.BufferAttribute(rp, 3));
  const rainMat = new THREE.LineBasicMaterial({ color: '#c6d6ea', transparent: true, opacity: 0 });
  const rain = new THREE.LineSegments(rg, rainMat);
  rain.frustumCulled = false;
  scene.add(rain);
  W.rain = rain;
  W.rainMat = rainMat;
}
