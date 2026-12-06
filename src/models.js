// ---------- shared helpers ----------
const MAT_CACHE = new Map();
function mat(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (MAT_CACHE.has(key)) return MAT_CACHE.get(key);
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0, ...opts });
  MAT_CACHE.set(key, m);
  return m;
}
function addMesh(parent, geo, material, x = 0, y = 0, z = 0, opts = {}) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  if (opts.rx) m.rotation.x = opts.rx;
  if (opts.ry) m.rotation.y = opts.ry;
  if (opts.rz) m.rotation.z = opts.rz;
  if (opts.scale) m.scale.set(...opts.scale);
  m.castShadow = opts.cast !== false;
  m.receiveShadow = opts.receive !== false;
  parent.add(m);
  return m;
}
function box(parent, w, h, d, material, x, y, z, opts) {
  return addMesh(parent, new THREE.BoxGeometry(w, h, d), material, x, y, z, opts);
}
function roundedBoxGeo(w, h, d, r = 0.02, seg = 3) {
  r = Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001);
  const s = new THREE.Shape();
  const iw = w - 2 * r, ih = h - 2 * r, cr = Math.min(r, iw / 2, ih / 2) * 0.999;
  const x0 = -iw / 2, y0 = -ih / 2;
  s.moveTo(x0 + cr, y0);
  s.lineTo(x0 + iw - cr, y0);
  s.quadraticCurveTo(x0 + iw, y0, x0 + iw, y0 + cr);
  s.lineTo(x0 + iw, y0 + ih - cr);
  s.quadraticCurveTo(x0 + iw, y0 + ih, x0 + iw - cr, y0 + ih);
  s.lineTo(x0 + cr, y0 + ih);
  s.quadraticCurveTo(x0, y0 + ih, x0, y0 + ih - cr);
  s.lineTo(x0, y0 + cr);
  s.quadraticCurveTo(x0, y0, x0 + cr, y0);
  const g = new THREE.ExtrudeGeometry(s, {
    depth: Math.max(0.0001, d - 2 * r),
    bevelEnabled: true,
    bevelThickness: r,
    bevelSize: r,
    bevelSegments: seg,
    curveSegments: 4,
  });
  g.translate(0, 0, -(d - 2 * r) / 2);
  g.computeVertexNormals();
  return g;
}
function rbox(parent, w, h, d, r, material, x, y, z, opts) {
  return addMesh(parent, roundedBoxGeo(w, h, d, r), material, x, y, z, opts);
}
function hitbox(parent, w, h, d, x, y, z, id) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), HITMAT);
  m.position.set(x, y, z);
  m.userData.interact = id;
  m.castShadow = false;
  m.receiveShadow = false;
  parent.add(m);
  return m;
}
const HITMAT = new THREE.MeshBasicMaterial({ visible: false });

// ---------- pills ----------
const PILL = { geo: [], mat: [], r: [], rest: [] };
function initPills() {
  const R = 0.0086, H = 0.0058;
  const pts = [new THREE.Vector2(0.0001, -H / 2)];
  for (let i = 0; i <= 10; i++) {
    const a = -Math.PI / 2 + (i / 10) * Math.PI;
    pts.push(new THREE.Vector2(R * 0.72 + R * 0.28 * Math.cos(a), (H / 2) * Math.sin(a)));
  }
  pts.push(new THREE.Vector2(0.0001, H / 2));
  const roundGeo = new THREE.LatheGeometry(pts, 22);
  const ovalGeo = new THREE.SphereGeometry(1, 20, 12);
  ovalGeo.scale(0.0108, 0.0047, 0.0068);
  MEDS.forEach((med, i) => {
    if (med.shape === 'capsule') {
      const r = 0.0053, L = 0.0135, cs = 7;
      const prof = [];
      for (let k = 0; k <= cs; k++) {
        const a = -Math.PI / 2 + (k / cs) * (Math.PI / 2);
        prof.push(new THREE.Vector2(Math.max(0.0001, r * Math.cos(a)), -L / 2 + r * Math.sin(a)));
      }
      prof.push(new THREE.Vector2(r, -0.00005));
      const split = prof.length;
      prof.push(new THREE.Vector2(r * 1.03, 0.00005));
      for (let k = 0; k <= cs; k++) {
        const a = (k / cs) * (Math.PI / 2);
        prof.push(new THREE.Vector2(Math.max(0.0001, r * 1.03 * Math.cos(a)), L / 2 + r * 1.03 * Math.sin(a)));
      }
      const g = new THREE.LatheGeometry(prof, 18);
      g.rotateZ(Math.PI / 2);
      const pos = g.attributes.position;
      const cols = new Float32Array(pos.count * 3);
      const ca = new THREE.Color(med.color), cb = new THREE.Color('#fbf7ee');
      for (let v = 0; v < pos.count; v++) {
        const c = v % prof.length < split ? ca : cb;
        cols[v * 3] = c.r;
        cols[v * 3 + 1] = c.g;
        cols[v * 3 + 2] = c.b;
      }
      g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
      PILL.geo[i] = g;
      PILL.mat[i] = new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.22, metalness: 0 });
      PILL.r[i] = 0.0082;
      PILL.rest[i] = 0.0053;
    } else {
      PILL.geo[i] = med.shape === 'round' ? roundGeo : ovalGeo;
      PILL.mat[i] = new THREE.MeshStandardMaterial({ color: med.color, roughness: 0.42, metalness: 0 });
      PILL.r[i] = med.shape === 'round' ? 0.0086 : 0.009;
      PILL.rest[i] = med.shape === 'round' ? 0.0029 : 0.0047;
    }
  });
}
function makePillMesh(i) {
  const m = new THREE.Mesh(PILL.geo[i], PILL.mat[i]);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

// ---------- vials and bottles ----------
const VIAL_R = 0.036, VIAL_H = 0.1;
let AMBER = null;
function makeVial() {
  if (!AMBER) {
    AMBER = new THREE.MeshStandardMaterial({
      color: '#d0802a', roughness: 0.12, metalness: 0, transparent: true, opacity: 0.55,
      side: THREE.DoubleSide, depthWrite: false, emissive: '#3a1a00', emissiveIntensity: 0.25,
    });
  }
  const group = new THREE.Group();
  const body = addMesh(group, new THREE.CylinderGeometry(VIAL_R, VIAL_R * 0.96, VIAL_H, 28, 1, true), AMBER, 0, VIAL_H / 2, 0, { cast: false });
  body.renderOrder = 2;
  addMesh(group, new THREE.CircleGeometry(VIAL_R * 0.96, 28), mat('#a85f1c', { roughness: 0.3 }), 0, 0.002, 0, { rx: -Math.PI / 2 });
  addMesh(group, new THREE.TorusGeometry(VIAL_R, 0.0028, 6, 28), mat('#c27426', { roughness: 0.2 }), 0, VIAL_H, 0, { rx: Math.PI / 2 });
  const labelMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.7 });
  const tl = Math.PI * 1.3;
  const label = addMesh(group, new THREE.CylinderGeometry(VIAL_R + 0.0009, VIAL_R * 0.965 + 0.0009, VIAL_H * 0.6, 28, 1, true, -tl / 2, tl), labelMat, 0, VIAL_H * 0.46, 0);
  label.visible = false;
  const cap = new THREE.Group();
  addMesh(cap, new THREE.CylinderGeometry(VIAL_R + 0.004, VIAL_R + 0.004, 0.024, 28), mat('#f7f3ea', { roughness: 0.55 }), 0, 0.012, 0);
  for (let i = 0; i < 3; i++) addMesh(cap, new THREE.TorusGeometry(VIAL_R + 0.0045, 0.0012, 4, 28), mat('#e6e0d2'), 0, 0.005 + i * 0.007, 0, { rx: Math.PI / 2 });
  addMesh(cap, new THREE.CylinderGeometry(VIAL_R * 0.7, VIAL_R * 0.7, 0.001, 24), mat('#e9e3d6'), 0, 0.0245, 0);
  cap.position.y = VIAL_H - 0.004;
  cap.visible = false;
  group.add(cap);
  const fill = new THREE.Group();
  group.add(fill);
  const vial = { group, label, labelMat, cap, fill, capY: VIAL_H, stickerMeshes: [], data: { kind: 'pill', labeled: false, order: null, item: null, med: -1, count: 0, capped: false, stickers: [] } };
  group.userData.vial = vial;
  return vial;
}
// Amber syrup bottle: same radius as the pill vial so the label fits, with a shoulder and a narrow neck.
const LIQ_BODY = 0.104;
let SYRUP_FILL_MAT = {};
function makeLiquidBottle() {
  if (!AMBER) makeVial();
  const group = new THREE.Group();
  const body = addMesh(group, new THREE.CylinderGeometry(VIAL_R, VIAL_R * 0.97, LIQ_BODY, 28, 1, true), AMBER, 0, LIQ_BODY / 2, 0, { cast: false });
  body.renderOrder = 2;
  const shoulder = addMesh(group, new THREE.SphereGeometry(VIAL_R, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2), AMBER, 0, LIQ_BODY, 0, { scale: [1, 0.55, 1], cast: false });
  shoulder.renderOrder = 2;
  addMesh(group, new THREE.CylinderGeometry(0.0155, 0.0165, 0.018, 20), mat('#b56a22', { roughness: 0.25 }), 0, LIQ_BODY + 0.024, 0);
  addMesh(group, new THREE.CircleGeometry(VIAL_R * 0.97, 28), mat('#a85f1c', { roughness: 0.3 }), 0, 0.002, 0, { rx: -Math.PI / 2 });
  const labelMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.7 });
  const tl = Math.PI * 1.3;
  const label = addMesh(group, new THREE.CylinderGeometry(VIAL_R + 0.0009, VIAL_R * 0.97 + 0.0009, VIAL_H * 0.6, 28, 1, true, -tl / 2, tl), labelMat, 0, VIAL_H * 0.46, 0);
  label.visible = false;
  const capY = LIQ_BODY + 0.03;
  const cap = new THREE.Group();
  addMesh(cap, new THREE.CylinderGeometry(0.019, 0.019, 0.02, 24), mat('#f7f3ea', { roughness: 0.55 }), 0, 0.01, 0);
  for (let i = 0; i < 2; i++) addMesh(cap, new THREE.TorusGeometry(0.0195, 0.001, 4, 24), mat('#e6e0d2'), 0, 0.005 + i * 0.008, 0, { rx: Math.PI / 2 });
  cap.position.y = capY - 0.004;
  cap.visible = false;
  group.add(cap);
  const fill = addMesh(group, new THREE.CylinderGeometry(VIAL_R - 0.003, VIAL_R * 0.97 - 0.003, 1, 24), mat('#ffffff', { roughness: 0.2 }), 0, 0.003, 0, { cast: false });
  fill.geometry.translate(0, 0.5, 0);
  fill.scale.y = 0.0001;
  fill.visible = false;
  const vial = { group, label, labelMat, cap, fill, capY, stickerMeshes: [], data: { kind: 'liquid', labeled: false, order: null, item: null, liq: -1, ml: 0, capped: false, stickers: [] } };
  group.userData.vial = vial;
  return vial;
}
function setBottleSyrup(bottle, liq, ml) {
  bottle.data.liq = liq;
  bottle.data.ml = ml;
  if (liq < 0 || ml <= 0) {
    bottle.fill.visible = false;
    return;
  }
  if (!SYRUP_FILL_MAT[liq]) SYRUP_FILL_MAT[liq] = mat(LIQUIDS[liq].color, { roughness: 0.15 });
  bottle.fill.material = SYRUP_FILL_MAT[liq];
  bottle.fill.visible = true;
  bottle.fill.scale.y = Math.min(LIQ_BODY + 0.01, (ml / 130) * LIQ_BODY);
}
function applyLabel(vial, order, item) {
  const tex = canvasTex(drawVialLabel(order, item));
  vial.labelMat.map = tex;
  vial.labelMat.needsUpdate = true;
  vial.label.visible = true;
  vial.data.labeled = true;
  vial.data.order = order;
  vial.data.item = item;
  item.bottle = vial;
  item.labelPrinted = true;
}
// Warning stickers sit on the bare back of the bottle, stacked from the bottom.
const STICKER_TEX = {};
function stickerMat(id) {
  if (!STICKER_TEX[id]) STICKER_TEX[id] = new THREE.MeshStandardMaterial({ map: canvasTex(drawWarningSticker(id)), roughness: 0.55, alphaTest: 0.5, side: THREE.DoubleSide });
  return STICKER_TEX[id];
}
const STICKER_D = 0.026;
function stickerSlot(idx) {
  return { y: 0.028 + idx * 0.032, theta: Math.PI };
}
function addBottleSticker(vial, id) {
  const idx = vial.data.stickers.length;
  const s = stickerSlot(idx);
  const r = VIAL_R + 0.0014;
  const th = STICKER_D / r;
  const m = addMesh(vial.group, new THREE.CylinderGeometry(r, r, STICKER_D, 10, 1, true, s.theta - th / 2, th), stickerMat(id), 0, s.y, 0, { cast: false });
  vial.data.stickers.push(id);
  vial.stickerMeshes.push(m);
  return m;
}
function clearBottleStickers(vial) {
  for (const m of vial.stickerMeshes) vial.group.remove(m);
  vial.stickerMeshes = [];
  vial.data.stickers = [];
}

// Big stock syrup bottle on the liquids shelf.
const SYRUP_LABEL_MAT = [];
function makeSyrupStock(i) {
  const L = LIQUIDS[i];
  const group = new THREE.Group();
  const glass = new THREE.MeshPhysicalMaterial({ color: '#f3efe6', roughness: 0.08, transparent: true, opacity: 0.35, clearcoat: 1, depthWrite: false });
  const body = addMesh(group, new THREE.CylinderGeometry(0.046, 0.046, 0.16, 28, 1, true), glass, 0, 0.08, 0, { cast: false });
  body.renderOrder = 2;
  addMesh(group, new THREE.CylinderGeometry(0.043, 0.043, 0.13, 24), mat(L.color, { roughness: 0.2 }), 0, 0.067, 0);
  addMesh(group, new THREE.SphereGeometry(0.046, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2), glass, 0, 0.16, 0, { scale: [1, 0.5, 1], cast: false }).renderOrder = 2;
  addMesh(group, new THREE.CylinderGeometry(0.018, 0.019, 0.03, 18), glass, 0, 0.19, 0, { cast: false });
  const cap = addMesh(group, new THREE.CylinderGeometry(0.022, 0.022, 0.022, 20), mat(L.color, { roughness: 0.45 }), 0, 0.212, 0);
  if (!SYRUP_LABEL_MAT[i]) SYRUP_LABEL_MAT[i] = new THREE.MeshStandardMaterial({ map: canvasTex(drawSyrupLabel(i)), roughness: 0.6 });
  addMesh(group, new THREE.CylinderGeometry(0.0468, 0.0468, 0.08, 28, 1, true), SYRUP_LABEL_MAT[i], 0, 0.085, 0);
  return { group, cap, liq: i, mouth: new THREE.Vector3(0, 0.205, 0) };
}

// Glass measuring cylinder with mL marks. fill.scale.y is the liquid height.
function makeGradCylinder() {
  const group = new THREE.Group();
  const glass = new THREE.MeshPhysicalMaterial({ color: '#eef6fb', roughness: 0.04, transparent: true, opacity: 0.28, clearcoat: 1, depthWrite: false, side: THREE.DoubleSide });
  const body = addMesh(group, new THREE.CylinderGeometry(CYL.r, CYL.r, CYL.h - 0.004, 28, 1, true), glass, 0, 0.004 + (CYL.h - 0.004) / 2, 0, { cast: false });
  body.renderOrder = 3;
  addMesh(group, new THREE.CylinderGeometry(0.042, 0.046, 0.008, 6), mat('#cfe2f2', { roughness: 0.3 }), 0, 0.004, 0);
  addMesh(group, new THREE.TorusGeometry(CYL.r, 0.0018, 6, 28), glass, 0, CYL.h, 0, { rx: Math.PI / 2, cast: false });
  const marks = new THREE.MeshBasicMaterial({ map: canvasTex(drawCylinderMarks()), transparent: true, depthWrite: false });
  const mk = addMesh(group, new THREE.CylinderGeometry(CYL.r + 0.0006, CYL.r + 0.0006, CYL.h, 20, 1, true, -0.9, 1.8), marks, 0, CYL.h / 2, 0, { cast: false });
  mk.renderOrder = 4;
  const fillMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.2, transparent: true, opacity: 0.92 });
  const fill = addMesh(group, new THREE.CylinderGeometry(CYL.r - 0.0015, CYL.r - 0.0015, 1, 24), fillMat, 0, CYL.base, 0, { cast: false });
  fill.geometry.translate(0, 0.5, 0);
  fill.scale.y = 0.0001;
  fill.visible = false;
  fill.renderOrder = 2;
  return { group, fill, fillMat };
}
function addVialPill(vial, med) {
  const n = vial.fill.children.length;
  const m = makePillMesh(med);
  m.castShadow = false;
  m.scale.setScalar(0.72);
  const layer = Math.floor(n / 8);
  const a = Math.random() * Math.PI * 2, rr = Math.sqrt(Math.random()) * (VIAL_R - 0.009);
  m.position.set(Math.cos(a) * rr, 0.006 + layer * 0.0072 + Math.random() * 0.003, Math.sin(a) * rr);
  m.rotation.set(Math.random() * 0.8, Math.random() * Math.PI * 2, Math.random() * 0.8);
  vial.fill.add(m);
}
function clearVial(vial) {
  if (vial.data.kind === 'liquid') {
    setBottleSyrup(vial, -1, 0);
    vial.data.capped = false;
    vial.cap.visible = false;
    return;
  }
  while (vial.fill.children.length) vial.fill.remove(vial.fill.children[0]);
  vial.data.med = -1;
  vial.data.count = 0;
  vial.data.capped = false;
  vial.cap.visible = false;
}

const STOCK_LABEL_MAT = [];
function makeStockBottle(i) {
  const med = MEDS[i];
  const group = new THREE.Group();
  const white = mat('#f6f3ec', { roughness: 0.45 });
  addMesh(group, new THREE.CylinderGeometry(0.045, 0.045, 0.118, 28), white, 0, 0.059, 0);
  addMesh(group, new THREE.SphereGeometry(0.045, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2), white, 0, 0.118, 0, { scale: [1, 0.42, 1] });
  addMesh(group, new THREE.CylinderGeometry(0.024, 0.026, 0.016, 20), white, 0, 0.142, 0);
  const cap = addMesh(group, new THREE.CylinderGeometry(0.029, 0.029, 0.024, 24), mat(med.color, { roughness: 0.5 }), 0, 0.158, 0);
  if (!STOCK_LABEL_MAT[i]) STOCK_LABEL_MAT[i] = new THREE.MeshStandardMaterial({ map: canvasTex(drawStockLabel(med)), roughness: 0.6 });
  const lm = STOCK_LABEL_MAT[i];
  addMesh(group, new THREE.CylinderGeometry(0.0458, 0.0458, 0.07, 28, 1, true), lm, 0, 0.058, 0);
  return { group, cap, med: i, mouth: new THREE.Vector3(0, 0.15, 0) };
}

// ---------- characters ----------
const SKIN = ['#f3d2b8', '#e8b894', '#c98f6a', '#a86f4c', '#7d4f36', '#f6dccb'];
const SWEATERS = ['#d9776a', '#e9b35f', '#7fa98c', '#6f8fbf', '#b58ac9', '#e48fa5', '#8a6d5a', '#5f9e9a', '#c9a06a'];
const PANTS = ['#4a4f63', '#6b5547', '#3f5a52', '#5c4a63', '#7a6a5a'];
const HAIR = ['#3b2a20', '#6b4a2f', '#c99a5b', '#2a2024', '#b8b4b0', '#8c4a2f', '#e8dccb'];
function makeCat() {
  const g = new THREE.Group();
  const fur = mat('#e5a25e', { roughness: 1 });
  const light = mat('#f6ddb8', { roughness: 1 });
  const body = addMesh(g, new THREE.SphereGeometry(1, 20, 14), fur, 0, 0.1, 0, { scale: [0.2, 0.11, 0.14] });
  addMesh(g, new THREE.SphereGeometry(1, 16, 12), light, 0.05, 0.07, 0.06, { scale: [0.12, 0.07, 0.09] });
  const head = new THREE.Group();
  head.position.set(0.17, 0.11, 0.05);
  g.add(head);
  addMesh(head, new THREE.SphereGeometry(0.085, 18, 14), fur, 0, 0, 0, { scale: [1, 0.88, 1] });
  addMesh(head, new THREE.SphereGeometry(0.04, 12, 10), light, 0.06, -0.025, 0, { scale: [0.8, 0.7, 1] });
  for (const sz of [-1, 1]) {
    addMesh(head, new THREE.ConeGeometry(0.03, 0.06, 8), fur, -0.01, 0.07, sz * 0.045, { rz: -0.15, rx: sz * 0.35 });
    addMesh(head, new THREE.TorusGeometry(0.014, 0.003, 4, 10, Math.PI), mat('#4a2e22'), 0.075, 0.012, sz * 0.03, { ry: Math.PI / 2, cast: false });
  }
  addMesh(head, new THREE.SphereGeometry(0.008, 8, 6), mat('#d87a7a'), 0.088, -0.012, 0, { cast: false });
  for (let i = 0; i < 3; i++) addMesh(g, new THREE.TorusGeometry(0.1, 0.006, 4, 12, 1.2), mat('#c47e3f'), -0.04 + i * 0.06, 0.16, 0, { ry: Math.PI / 2, rz: 1.9, cast: false });
  const tail = addMesh(g, new THREE.TorusGeometry(0.16, 0.028, 8, 20, Math.PI * 0.9), fur, 0, 0.03, 0, { rx: Math.PI / 2, rz: 0.9 });
  return { group: g, body, head, tail };
}

function makePlant(parent, x, y, z, size = 1, kind = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.scale.setScalar(size);
  parent.add(g);
  const pot = mat(pick(['#c9785a', '#d99a6c', '#e6d6c0', '#8fa89a']), { roughness: 0.85, side: THREE.DoubleSide });
  addMesh(g, new THREE.CylinderGeometry(0.16, 0.12, 0.28, 24, 1, true), pot, 0, 0.14, 0);
  addMesh(g, new THREE.CircleGeometry(0.12, 24), pot, 0, 0.001, 0, { rx: -Math.PI / 2 });
  addMesh(g, new THREE.TorusGeometry(0.16, 0.018, 8, 24), pot, 0, 0.28, 0, { rx: Math.PI / 2 });
  addMesh(g, new THREE.CircleGeometry(0.152, 24), mat('#4b3424', { roughness: 1 }), 0, 0.245, 0, { rx: -Math.PI / 2 });
  const leafM = mat(pick(['#5f9a63', '#6aa874', '#4e8a5c', '#7bb47b']), { roughness: 0.65, side: THREE.DoubleSide });
  const n = kind === 1 ? 7 : 11;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + Math.random() * 0.4;
    const tilt = 0.5 + Math.random() * 0.6;
    const len = (kind === 1 ? 0.32 : 0.22) * (0.8 + Math.random() * 0.5);
    const stem = new THREE.Group();
    stem.position.set(0, 0.28, 0);
    stem.rotation.set(0, a, 0);
    g.add(stem);
    const tiltG = new THREE.Group();
    tiltG.rotation.z = -tilt;
    stem.add(tiltG);
    addMesh(tiltG, new THREE.CylinderGeometry(0.006, 0.008, len, 5), mat('#4f7d48'), 0, len / 2, 0);
    const leaf = addMesh(tiltG, new THREE.SphereGeometry(1, 12, 8), leafM, 0, len, 0, { scale: [kind === 1 ? 0.12 : 0.07, 0.11 * (kind === 1 ? 1.4 : 1), 0.02] });
    leaf.rotation.y = Math.PI / 2;
  }
  return g;
}

function makeBook(parent, x, y, z, h, w, color, ry = 0) {
  return box(parent, w, h, 0.17, mat(color, { roughness: 0.85 }), x, y + h / 2, z, { ry });
}
