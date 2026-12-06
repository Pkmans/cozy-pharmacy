// ---------- customers (smooth, rounded shapes) ----------
function smoothCapsule(r, len, radial = 24) {
  return new THREE.CapsuleGeometry(r, len, 10, radial);
}
function makeCustomer(look) {
  const g = new THREE.Group();
  const lighter = new THREE.Color(look.sweater).lerp(new THREE.Color('#ffffff'), 0.5);
  const skin = new THREE.MeshPhysicalMaterial({ color: look.skin, roughness: 0.58, sheen: 0.35, sheenRoughness: 0.5, sheenColor: new THREE.Color('#ffd6c4') });
  const top = new THREE.MeshPhysicalMaterial({ color: look.sweater, roughness: 0.92, sheen: 1, sheenRoughness: 0.6, sheenColor: lighter });
  const pants = new THREE.MeshPhysicalMaterial({ color: look.pants, roughness: 0.85, sheen: 0.5, sheenColor: new THREE.Color(look.pants).lerp(new THREE.Color('#fff'), 0.3) });
  const hair = new THREE.MeshPhysicalMaterial({ color: look.hair, roughness: 0.5, sheen: 0.6, sheenRoughness: 0.35, sheenColor: new THREE.Color(look.hair).lerp(new THREE.Color('#fff'), 0.4) });
  const shoe = new THREE.MeshStandardMaterial({ color: look.shoes, roughness: 0.45 });
  const s = look.scale;
  const body = new THREE.Group();
  body.scale.setScalar(s);
  g.add(body);

  const legs = [];
  for (const sx of [-1, 1]) {
    const hip = new THREE.Group();
    hip.position.set(sx * 0.092, 0.8, 0);
    body.add(hip);
    addMesh(hip, smoothCapsule(0.082, 0.3), pants, 0, -0.2, 0);
    const knee = new THREE.Group();
    knee.position.y = -0.4;
    hip.add(knee);
    addMesh(knee, smoothCapsule(0.07, 0.27), pants, 0, -0.17, 0);
    const sh = addMesh(knee, new THREE.SphereGeometry(1, 28, 18, 0, Math.PI * 2, 0, Math.PI / 2), shoe, 0, -0.355, 0.03, { scale: [0.078, 0.075, 0.13] });
    addMesh(knee, new THREE.CylinderGeometry(0.08, 0.08, 0.018, 28), mat('#efe6da', { roughness: 0.7 }), 0, -0.36, 0.03, { scale: [1, 1, 1.6] });
    hip.userData.knee = knee;
    legs.push(hip);
    void sh;
  }
  const prof = [[0.001, 0.74], [0.155, 0.75], [0.185, 0.8], [0.19, 0.9], [0.183, 1.0], [0.188, 1.1], [0.205, 1.22], [0.212, 1.31], [0.2, 1.38], [0.165, 1.44], [0.105, 1.48], [0.06, 1.5], [0.001, 1.505]].map(([r, y]) => new THREE.Vector2(r, y));
  const torso = addMesh(body, new THREE.LatheGeometry(prof, 48), top, 0, 0, 0, { scale: [1, 1, 0.74] });
  void torso;
  addMesh(body, new THREE.TorusGeometry(0.162, 0.018, 14, 48), top, 0, 0.77, 0, { rx: Math.PI / 2, scale: [1, 0.74, 1] });
  addMesh(body, new THREE.TorusGeometry(0.068, 0.02, 14, 36), top, 0, 1.49, 0, { rx: Math.PI / 2, scale: [1, 0.85, 1] });
  addMesh(body, new THREE.CylinderGeometry(0.052, 0.058, 0.12, 28), skin, 0, 1.54, 0);

  const arms = [];
  let handR = null;
  for (const sx of [-1, 1]) {
    const sh = new THREE.Group();
    sh.position.set(sx * 0.215, 1.375, 0);
    body.add(sh);
    addMesh(sh, new THREE.SphereGeometry(0.064, 28, 20), top, 0, 0, 0);
    addMesh(sh, smoothCapsule(0.06, 0.2), top, 0, -0.14, 0);
    const el = new THREE.Group();
    el.position.y = -0.28;
    sh.add(el);
    addMesh(el, smoothCapsule(0.053, 0.19), top, 0, -0.12, 0);
    addMesh(el, new THREE.TorusGeometry(0.05, 0.012, 10, 28), top, 0, -0.235, 0, { rx: Math.PI / 2 });
    const hand = new THREE.Group();
    hand.position.y = -0.285;
    el.add(hand);
    addMesh(hand, new THREE.SphereGeometry(1, 28, 20), skin, 0, -0.02, 0, { scale: [0.045, 0.058, 0.03] });
    addMesh(hand, smoothCapsule(0.014, 0.03, 14), skin, -sx * 0.034, -0.005, 0.012, { rz: sx * 0.6 });
    sh.rotation.z = sx * 0.07;
    sh.userData.elbow = el;
    sh.userData.hand = hand;
    if (sx === 1) handR = hand;
    arms.push(sh);
  }

  const head = new THREE.Group();
  head.position.set(0, 1.7, 0);
  body.add(head);
  addMesh(head, new THREE.SphereGeometry(0.165, 48, 36), skin, 0, 0, 0, { scale: [1, 1.05, 0.98] });
  for (const sx of [-1, 1]) {
    addMesh(head, new THREE.SphereGeometry(1, 20, 14), skin, sx * 0.162, -0.01, -0.005, { scale: [0.018, 0.036, 0.028] });
  }
  addMesh(head, new THREE.SphereGeometry(1, 24, 18), skin, 0, -0.022, 0.16, { scale: [0.021, 0.019, 0.017] });
  const eyeM = new THREE.MeshPhysicalMaterial({ color: '#2b211d', roughness: 0.15, clearcoat: 1 });
  const glint = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const eyes = [];
  for (const sx of [-1, 1]) {
    const e = new THREE.Group();
    e.position.set(sx * 0.058, 0.018, 0.146);
    head.add(e);
    addMesh(e, new THREE.SphereGeometry(0.02, 28, 20), eyeM, 0, 0, 0, { scale: [1, 1.12, 0.6], cast: false });
    addMesh(e, new THREE.SphereGeometry(0.0055, 12, 10), glint, 0.006, 0.008, 0.01, { cast: false });
    eyes.push(e);
    addMesh(head, smoothCapsule(0.0055, 0.03, 12), hair, sx * 0.06, 0.062, 0.148, { rz: Math.PI / 2 + sx * 0.18, cast: false });
  }
  const blushM = new THREE.MeshBasicMaterial({ color: '#ff8f8f', transparent: true, opacity: 0.32, depthWrite: false });
  for (const sx of [-1, 1]) {
    const b = addMesh(head, new THREE.CircleGeometry(0.03, 28), blushM, sx * 0.095, -0.03, 0.137, { cast: false });
    b.rotation.y = sx * 0.6;
  }
  const mouth = addMesh(head, new THREE.TorusGeometry(0.026, 0.0055, 12, 28, Math.PI), mat('#8a3f38', { roughness: 0.4 }), 0, -0.064, 0.152, { rz: Math.PI, cast: false });

  if (look.hairStyle !== 'bald') {
    addMesh(head, new THREE.SphereGeometry(0.174, 48, 30, 0, Math.PI * 2, 0, Math.PI * 0.5), hair, 0, 0.012, -0.01, { rx: -0.32, scale: [1.02, 1.02, 1.02] });
    addMesh(head, new THREE.SphereGeometry(0.172, 40, 24, Math.PI * 0.15, Math.PI * 0.7, Math.PI * 0.3, Math.PI * 0.42), hair, 0, 0.0, -0.012, { ry: Math.PI });
    if (look.hairStyle === 'short' || look.hairStyle === 'bun') {
      for (let i = 0; i < 5; i++) addMesh(head, new THREE.SphereGeometry(1, 20, 14), hair, -0.08 + i * 0.04, 0.115 - Math.abs(i - 2) * 0.012, 0.1, { scale: [0.035, 0.028, 0.03], cast: false });
    }
    if (look.hairStyle === 'long') {
      const lp = [[0.001, -0.3], [0.11, -0.28], [0.16, -0.18], [0.178, -0.05], [0.18, 0.05], [0.001, 0.06]].map(([r, y]) => new THREE.Vector2(r, y));
      addMesh(head, new THREE.LatheGeometry(lp, 40, Math.PI * 0.62, Math.PI * 0.76), hair, 0, 0, -0.01);
    }
    if (look.hairStyle === 'bun') addMesh(head, new THREE.SphereGeometry(0.07, 28, 20), hair, 0, 0.16, -0.1);
    if (look.hairStyle === 'curly') for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2, el = 0.45 + (i % 3) * 0.28;
      addMesh(head, new THREE.SphereGeometry(0.05, 20, 14), hair, Math.cos(a) * Math.cos(el) * 0.165, Math.sin(el) * 0.165 + 0.02, Math.sin(a) * Math.cos(el) * 0.16 - 0.02);
    }
  } else {
    for (const sx of [-1, 1]) addMesh(head, new THREE.SphereGeometry(1, 24, 16), hair, sx * 0.15, 0.0, -0.05, { scale: [0.035, 0.06, 0.09] });
  }
  if (look.hat) {
    const hm = new THREE.MeshPhysicalMaterial({ color: look.hat, roughness: 0.95, sheen: 1, sheenColor: new THREE.Color(look.hat).lerp(new THREE.Color('#fff'), 0.5) });
    addMesh(head, new THREE.SphereGeometry(0.182, 44, 24, 0, Math.PI * 2, 0, Math.PI * 0.47), hm, 0, 0.03, -0.004);
    addMesh(head, new THREE.TorusGeometry(0.168, 0.026, 16, 48), hm, 0, 0.06, -0.004, { rx: Math.PI / 2 - 0.08 });
    addMesh(head, new THREE.SphereGeometry(0.045, 24, 18), mat('#fbf4e6', { roughness: 1 }), 0, 0.215, -0.01);
  }
  if (look.glasses) {
    const gm = new THREE.MeshPhysicalMaterial({ color: '#4a3a33', roughness: 0.3, clearcoat: 1 });
    for (const sx of [-1, 1]) addMesh(head, new THREE.TorusGeometry(0.031, 0.0042, 12, 32), gm, sx * 0.058, 0.018, 0.163, { cast: false });
    addMesh(head, smoothCapsule(0.0035, 0.025, 10), gm, 0, 0.024, 0.168, { rz: Math.PI / 2, cast: false });
  }
  if (look.scarf) {
    const sm = new THREE.MeshPhysicalMaterial({ color: look.scarf, roughness: 1, sheen: 1, sheenColor: new THREE.Color(look.scarf).lerp(new THREE.Color('#fff'), 0.5) });
    addMesh(body, new THREE.TorusGeometry(0.1, 0.042, 18, 48), sm, 0, 1.48, 0.005, { rx: Math.PI / 2, scale: [1.1, 0.95, 1] });
    addMesh(body, roundedBoxGeo(0.08, 0.26, 0.035, 0.016, 4), sm, 0.07, 1.32, 0.155, { rz: 0.12, rx: -0.12 });
  }
  if (look.buttons) {
    for (let i = 0; i < 4; i++) addMesh(body, new THREE.SphereGeometry(0.011, 14, 10), mat('#f6efe2', { roughness: 0.4 }), 0, 0.92 + i * 0.12, 0.137 + (i === 3 ? 0.005 : 0), { scale: [1, 1, 0.5], cast: false });
  }
  const hb = hitbox(g, 0.7, 1.9 * s, 0.6, 0, 0.95 * s, 0, 'customer');
  return { group: g, body, legs, arms, head, mouth, eyes, hit: hb, scale: s, handR };
}
function randomLook() {
  const styles = ['short', 'long', 'bun', 'curly', 'bald', 'short', 'long'];
  return {
    skin: pick(SKIN),
    sweater: pick(SWEATERS),
    pants: pick(PANTS),
    hair: pick(HAIR),
    shoes: pick(['#5a3f33', '#2f2a30', '#8a6a52', '#c9b8a2']),
    hairStyle: pick(styles),
    hat: Math.random() < 0.28 ? pick(['#c0574a', '#e9b35f', '#6f8fbf', '#7fa98c']) : null,
    glasses: Math.random() < 0.35,
    scarf: Math.random() < 0.35 ? pick(['#e48fa5', '#f2d58a', '#9cc7a4', '#c79bd9', '#f0a070']) : null,
    buttons: Math.random() < 0.4,
    scale: rand(0.9, 1.04),
  };
}
