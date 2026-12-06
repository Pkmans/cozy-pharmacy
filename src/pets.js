// ---------- Biscuit the puppy: fluffy fur made from stacked alpha-tested shells ----------
let FUR_TEX = null;
function furTexture() {
  if (FUR_TEX) return FUR_TEX;
  const n = 64;
  const c = makeCanvas(n, n);
  const g = c.getContext('2d');
  const img = g.createImageData(n, n);
  for (let i = 0; i < n * n; i++) {
    const v = Math.pow(Math.random(), 0.7) * 255;
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  FUR_TEX = new THREE.CanvasTexture(c);
  FUR_TEX.wrapS = FUR_TEX.wrapT = THREE.RepeatWrapping;
  FUR_TEX.repeat.set(7, 5);
  FUR_TEX.magFilter = THREE.NearestFilter;
  FUR_TEX.minFilter = THREE.NearestFilter;
  FUR_TEX.generateMipmaps = false;
  return FUR_TEX;
}

// A furry part: a smooth base surface plus `layers` shells pushed out along the normals.
function furPart(parent, geo, base, tip, opts = {}) {
  const layers = opts.layers ?? 11;
  const len = opts.len ?? 0.014;
  geo.computeVertexNormals();
  const g = new THREE.Group();
  if (opts.pos) g.position.set(...opts.pos);
  if (opts.rot) g.rotation.set(...opts.rot);
  parent.add(g);
  const baseMat = new THREE.MeshPhysicalMaterial({ color: base, roughness: 0.85, sheen: 1, sheenRoughness: 0.6, sheenColor: new THREE.Color(tip) });
  const core = new THREE.Mesh(geo, baseMat);
  core.castShadow = true;
  core.receiveShadow = true;
  g.add(core);
  const P = geo.attributes.position, N = geo.attributes.normal;
  const cBase = new THREE.Color(base), cTip = new THREE.Color(tip);
  for (let i = 1; i <= layers; i++) {
    const t = i / layers;
    const sg = geo.clone();
    const sp = sg.attributes.position;
    for (let k = 0; k < sp.count; k++) {
      const d = len * t;
      sp.setXYZ(k, P.getX(k) + N.getX(k) * d, P.getY(k) + N.getY(k) * d - d * d * 3, P.getZ(k) + N.getZ(k) * d);
    }
    const m = new THREE.MeshStandardMaterial({
      color: cBase.clone().lerp(cTip, t),
      roughness: 0.9,
      alphaMap: furTexture(),
      alphaTest: 0.18 + t * 0.72,
      transparent: false,
    });
    const shell = new THREE.Mesh(sg, m);
    shell.castShadow = false;
    shell.receiveShadow = true;
    g.add(shell);
  }
  return g;
}
function ellipsoid(rx, ry, rz, ws = 40, hs = 28) {
  const geo = new THREE.SphereGeometry(1, ws, hs);
  geo.scale(rx, ry, rz);
  return geo;
}

function makePuppy() {
  const root = new THREE.Group();
  const CREAM = '#dcc8ab', CREAM_TIP = '#fbf4e8', EAR = '#b98d5e', EAR_TIP = '#e2bf92';
  // round dog bed
  const bedBlue = new THREE.MeshPhysicalMaterial({ color: '#7fa8d8', roughness: 0.9, sheen: 1, sheenColor: new THREE.Color('#d6e6fb') });
  const bedIn = new THREE.MeshPhysicalMaterial({ color: '#eef3fa', roughness: 0.95, sheen: 1, sheenColor: new THREE.Color('#ffffff') });
  addMesh(root, new THREE.TorusGeometry(0.34, 0.09, 24, 64), bedBlue, 0, 0.09, 0, { rx: Math.PI / 2 });
  addMesh(root, new THREE.CylinderGeometry(0.36, 0.38, 0.06, 64), bedBlue, 0, 0.03, 0);
  addMesh(root, new THREE.CylinderGeometry(0.3, 0.3, 0.04, 64), bedIn, 0, 0.075, 0, { scale: [1, 1, 1] });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    addMesh(root, new THREE.SphereGeometry(0.06, 20, 14), bedIn, Math.cos(a) * 0.17, 0.09, Math.sin(a) * 0.17, { scale: [1, 0.35, 1] });
  }
  const pup = new THREE.Group();
  pup.position.set(0, 0.095, 0.02);
  root.add(pup);
  const body = new THREE.Group();
  pup.add(body);
  furPart(body, ellipsoid(0.13, 0.1, 0.2), CREAM, CREAM_TIP, { pos: [0, 0.1, -0.03], len: 0.02, layers: 12 });
  furPart(body, ellipsoid(0.1, 0.11, 0.1), CREAM, CREAM_TIP, { pos: [0, 0.14, 0.12], len: 0.02, layers: 12 });
  for (const sx of [-1, 1]) furPart(body, ellipsoid(0.07, 0.065, 0.095), CREAM, CREAM_TIP, { pos: [sx * 0.085, 0.075, -0.13], layers: 9 });
  // collar with a little tag
  addMesh(body, new THREE.TorusGeometry(0.085, 0.014, 16, 48), new THREE.MeshPhysicalMaterial({ color: '#3f7fd0', roughness: 0.4, clearcoat: 0.6 }), 0, 0.2, 0.15, { rx: Math.PI / 2 - 0.5 });
  addMesh(body, new THREE.CylinderGeometry(0.016, 0.016, 0.004, 24), new THREE.MeshPhysicalMaterial({ color: '#e6c25a', metalness: 0.9, roughness: 0.25 }), 0, 0.15, 0.225, { rx: Math.PI / 2 - 0.3 });
  // bandana (a level reward, hidden at first)
  const bc = makeCanvas(128, 128);
  {
    const g = bc.getContext('2d');
    g.fillStyle = '#f29bc0';
    g.fillRect(0, 0, 128, 128);
    g.fillStyle = '#ffffff';
    for (let y = 8; y < 128; y += 22) for (let x = (y / 22) % 2 ? 4 : 15; x < 128; x += 22) {
      g.beginPath();
      g.arc(x, y, 4, 0, Math.PI * 2);
      g.fill();
    }
  }
  const tri = new THREE.Shape();
  tri.moveTo(-0.075, 0);
  tri.lineTo(0.075, 0);
  tri.lineTo(0, -0.085);
  tri.closePath();
  const triGeo = new THREE.ShapeGeometry(tri);
  const tuv = triGeo.attributes.uv;
  for (let i = 0; i < tuv.count; i++) tuv.setXY(i, tuv.getX(i) * 6 + 0.5, tuv.getY(i) * 6 + 0.5);
  const bandana = addMesh(body, triGeo, new THREE.MeshStandardMaterial({ map: canvasTex(bc), roughness: 0.8, side: THREE.DoubleSide }), 0, 0.19, 0.222, { rx: -0.42 });
  bandana.visible = false;
  // legs and paws
  const pawM = new THREE.MeshPhysicalMaterial({ color: CREAM_TIP, roughness: 0.85, sheen: 1, sheenColor: new THREE.Color('#ffffff') });
  for (const sx of [-1, 1]) {
    furPart(body, new THREE.CapsuleGeometry(0.03, 0.1, 10, 24).rotateX(Math.PI / 2), CREAM, CREAM_TIP, { pos: [sx * 0.055, 0.04, 0.2], layers: 7, len: 0.008 });
    addMesh(body, ellipsoid(0.035, 0.024, 0.045, 28, 18), pawM, sx * 0.055, 0.025, 0.28);
    for (let t = -1; t <= 1; t++) addMesh(body, new THREE.SphereGeometry(0.008, 12, 8), mat('#e5d3bd'), sx * 0.055 + t * 0.014, 0.02, 0.322, { cast: false });
    addMesh(body, ellipsoid(0.03, 0.022, 0.05, 28, 18), pawM, sx * 0.13, 0.025, -0.06);
  }
  // tail
  const tail = new THREE.Group();
  tail.position.set(0, 0.13, -0.22);
  body.add(tail);
  const tail2 = new THREE.Group();
  tail.add(tail2);
  furPart(tail2, new THREE.CapsuleGeometry(0.03, 0.08, 10, 20).rotateX(-1.3).translate(0, 0, -0.03), CREAM, CREAM_TIP, { pos: [0, 0.02, -0.02], layers: 11, len: 0.022 });
  // head
  const head = new THREE.Group();
  head.position.set(0, 0.25, 0.17);
  pup.add(head);
  furPart(head, ellipsoid(0.095, 0.088, 0.09, 48, 32), CREAM, CREAM_TIP, { layers: 12, len: 0.016 });
  furPart(head, ellipsoid(0.05, 0.04, 0.055, 36, 24), CREAM_TIP, '#ffffff', { pos: [0, -0.03, 0.075], layers: 6, len: 0.006 });
  const nose = addMesh(head, ellipsoid(0.019, 0.014, 0.013, 28, 20), new THREE.MeshPhysicalMaterial({ color: '#2a2220', roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.15 }), 0, -0.012, 0.132, { cast: false });
  void nose;
  addMesh(head, new THREE.TorusGeometry(0.012, 0.0025, 8, 24, Math.PI), mat('#5a4038', { roughness: 0.5 }), -0.011, -0.04, 0.12, { rz: Math.PI, cast: false });
  addMesh(head, new THREE.TorusGeometry(0.012, 0.0025, 8, 24, Math.PI), mat('#5a4038', { roughness: 0.5 }), 0.011, -0.04, 0.12, { rz: Math.PI, cast: false });
  const tongue = addMesh(head, ellipsoid(0.014, 0.004, 0.022, 24, 16), new THREE.MeshPhysicalMaterial({ color: '#f08a9a', roughness: 0.35, clearcoat: 0.6 }), 0, -0.052, 0.112, { rx: 0.5, cast: false });
  tongue.visible = false;
  const eyeM = new THREE.MeshPhysicalMaterial({ color: '#1e1614', roughness: 0.08, clearcoat: 1 });
  const glint = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const eyes = [];
  for (const sx of [-1, 1]) {
    const e = new THREE.Group();
    e.position.set(sx * 0.04, 0.018, 0.078);
    head.add(e);
    addMesh(e, new THREE.SphereGeometry(0.017, 32, 24), eyeM, 0, 0, 0, { scale: [1, 1.05, 0.7], cast: false });
    addMesh(e, new THREE.SphereGeometry(0.0045, 12, 10), glint, 0.005, 0.006, 0.011, { cast: false });
    addMesh(e, new THREE.SphereGeometry(0.0022, 10, 8), glint, -0.004, -0.004, 0.012, { cast: false });
    eyes.push(e);
  }
  const ears = [];
  for (const sx of [-1, 1]) {
    const ep = new THREE.Group();
    ep.position.set(sx * 0.072, 0.045, -0.005);
    ep.rotation.set(0, 0, sx * 0.25);
    head.add(ep);
    const eg = ellipsoid(0.022, 0.06, 0.045, 32, 24);
    eg.translate(0, -0.05, 0);
    furPart(ep, eg, EAR, EAR_TIP, { layers: 10, len: 0.012 });
    ears.push(ep);
  }
  const blushM = new THREE.MeshBasicMaterial({ color: '#ffb0b8', transparent: true, opacity: 0.35, depthWrite: false });
  for (const sx of [-1, 1]) addMesh(head, new THREE.CircleGeometry(0.015, 24), blushM, sx * 0.058, -0.022, 0.085, { ry: sx * 0.6, cast: false });
  return { group: root, pup, body, head, tail, tail2, ears, eyes, tongue, bandana, state: { awake: 0, happy: 0, t: 0, look: 0, blink: 2 } };
}

function updatePuppy(p, dt, playerPos) {
  const s = p.state;
  s.t += dt;
  const wp = new THREE.Vector3();
  p.head.getWorldPosition(wp);
  const dist = Math.hypot(playerPos.x - wp.x, playerPos.z - wp.z);
  s.awake = smooth(s.awake, dist < 3.2 || s.happy > 0 ? 1 : 0, 2, dt);
  s.happy = Math.max(0, s.happy - dt);
  const breathe = Math.sin(s.t * (s.awake > 0.5 ? 2.6 : 1.4));
  p.body.scale.set(1, 1 + breathe * 0.025, 1 + breathe * 0.01);
  // head: down and sleepy when you're far, up and watching you when you're near
  const local = p.group.worldToLocal(new THREE.Vector3(playerPos.x, 1.4, playerPos.z));
  const yaw = clamp(Math.atan2(local.x, local.z), -0.9, 0.9) * s.awake;
  s.look = smooth(s.look, yaw, 3, dt);
  const tilt = s.happy > 0 ? Math.sin(s.t * 3) * 0.25 : 0;
  p.head.rotation.set(lerp(0.45, -0.12, s.awake) + (s.happy > 0 ? -0.1 : 0), s.look, tilt);
  p.head.position.y = lerp(0.19, 0.25, s.awake);
  // munching from the bowl in front of the bed
  if (s.eat > 0) {
    s.eat -= dt;
    p.head.rotation.set(0.72 + Math.abs(Math.sin(s.t * 9)) * 0.14, 0, 0);
    p.head.position.y = 0.2;
  }
  // tail wags faster when happy
  const wagSpeed = s.happy > 0 ? 18 : lerp(2, 7, s.awake);
  const wagAmp = s.happy > 0 ? 0.75 : lerp(0.08, 0.35, s.awake);
  p.tail.rotation.y = Math.sin(s.t * wagSpeed) * wagAmp;
  p.tail2.rotation.x = -0.2 + Math.sin(s.t * wagSpeed * 0.5) * 0.08;
  // ears flop with head movement
  p.ears.forEach((e, i) => {
    const sx = i ? 1 : -1;
    e.rotation.z = sx * (0.25 + Math.sin(s.t * 5 + i) * 0.03 * s.awake + (s.happy > 0 ? Math.sin(s.t * 9) * 0.12 : 0));
    e.rotation.x = -tilt * 0.4;
  });
  // eyes: closed when asleep, blink when awake
  s.blink -= dt;
  const blink = s.blink < 0.12 && s.blink > 0;
  if (s.blink < 0) s.blink = rand(2, 5);
  const open = s.awake > 0.35 && !blink;
  for (const e of p.eyes) e.scale.y = smooth(e.scale.y, open ? 1 : 0.12, 20, dt);
  p.tongue.visible = s.happy > 0.2 || (s.awake > 0.9 && Math.sin(s.t * 0.4) > 0.6);
  if (p.tongue.visible) p.tongue.position.y = -0.052 + Math.sin(s.t * 14) * 0.002;
}
