// ---------- first-person arms in a white lab coat ----------
// Hand frame: wrist at origin, fingers point to -Z, back of hand faces +Y, forearm runs to +Z.
const Arms = (() => {
  const skin = new THREE.MeshPhysicalMaterial({ color: '#eab995', roughness: 0.55, sheen: 0.35, sheenRoughness: 0.5, sheenColor: new THREE.Color('#ffd8c2') });
  const nailM = new THREE.MeshStandardMaterial({ color: '#f6d9cc', roughness: 0.3 });
  const coat = new THREE.MeshPhysicalMaterial({ color: '#f4f4f1', roughness: 0.82, sheen: 0.8, sheenRoughness: 0.55, sheenColor: new THREE.Color('#ffffff') });
  const shirt = new THREE.MeshStandardMaterial({ color: '#93b8dc', roughness: 0.75 });

  const POSES = {
    relaxed: { f: [0.25, 0.3, 0.35, 0.4], t: 0.15, ts: 0.1 },
    open: { f: [0.06, 0.06, 0.08, 0.1], t: 0.05, ts: -0.1 },
    grip: { f: [0.95, 1.0, 1.0, 1.0], t: 0.55, ts: 0.65 },
    knife: { f: [0.35, 0.85, 0.95, 1.0], t: 0.45, ts: 0.35 },
    pinch: { f: [0.62, 0.95, 1.0, 1.0], t: 0.6, ts: 0.55 },
    point: { f: [0.04, 1.05, 1.1, 1.1], t: 0.6, ts: 0.6 },
    cup: { f: [0.75, 0.8, 0.85, 0.9], t: 0.35, ts: 0.5 },
  };

  function seg(len, r) {
    const g = new THREE.CapsuleGeometry(r, Math.max(0.001, len - r), 8, 18);
    g.rotateX(-Math.PI / 2);
    g.translate(0, 0, -len / 2);
    return g;
  }

  function makeHand(side) {
    const g = new THREE.Group();
    const palm = new THREE.Mesh(roundedBoxGeo(0.078, 0.028, 0.078, 0.013, 4), skin);
    palm.position.set(0, 0, -0.05);
    g.add(palm);
    const pad = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 20), skin);
    pad.scale.set(0.036, 0.012, 0.03);
    pad.position.set(0.004 * side, -0.01, -0.06);
    g.add(pad);
    const F = [
      { x: -0.027, len: 0.074, r: 0.0089 },
      { x: -0.009, len: 0.081, r: 0.0092 },
      { x: 0.009, len: 0.076, r: 0.0088 },
      { x: 0.026, len: 0.06, r: 0.0079 },
    ];
    const fingers = F.map((f) => {
      const j0 = new THREE.Group();
      j0.position.set(f.x * side, 0.001, -0.086);
      g.add(j0);
      const l = [f.len * 0.45, f.len * 0.31, f.len * 0.24];
      j0.add(new THREE.Mesh(seg(l[0], f.r), skin));
      const j1 = new THREE.Group();
      j1.position.z = -l[0];
      j0.add(j1);
      j1.add(new THREE.Mesh(seg(l[1], f.r * 0.94), skin));
      const j2 = new THREE.Group();
      j2.position.z = -l[1];
      j1.add(j2);
      j2.add(new THREE.Mesh(seg(l[2], f.r * 0.88), skin));
      const nail = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), nailM);
      nail.scale.set(f.r * 0.75, f.r * 0.3, f.r * 1.1);
      nail.position.set(0, f.r * 0.72, -l[2] + f.r * 1.2);
      j2.add(nail);
      j2.userData.tip = new THREE.Vector3(0, -f.r * 0.6, -l[2] - f.r * 0.3);
      return [j0, j1, j2];
    });
    const t0 = new THREE.Group();
    t0.position.set(-0.034 * side, -0.006, -0.028);
    t0.rotation.set(-0.25, 0.85 * side, 0);
    g.add(t0);
    t0.add(new THREE.Mesh(seg(0.04, 0.0115), skin));
    const t1 = new THREE.Group();
    t1.position.z = -0.04;
    t0.add(t1);
    t1.add(new THREE.Mesh(seg(0.032, 0.0105), skin));
    const tn = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), nailM);
    tn.scale.set(0.008, 0.003, 0.011);
    tn.position.set(0, 0.008, -0.022);
    t1.add(tn);
    g.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = false;
        o.receiveShadow = true;
      }
    });
    return { group: g, fingers, thumb: [t0, t1], side };
  }

  function makeArm(side) {
    const root = new THREE.Group();
    const wrist = new THREE.Group();
    root.add(wrist);
    const hand = makeHand(side);
    wrist.add(hand.group);
    const add = (geo, m, z, rx = 0) => {
      const mesh = new THREE.Mesh(geo, m);
      mesh.position.z = z;
      mesh.rotation.x = rx;
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      root.add(mesh);
      return mesh;
    };
    add(new THREE.CylinderGeometry(0.034, 0.036, 0.05, 32), skin, 0.012, Math.PI / 2);
    add(new THREE.CylinderGeometry(0.039, 0.04, 0.028, 32), shirt, 0.028, Math.PI / 2);
    const prof = [];
    for (let i = 0; i <= 12; i++) {
      const y = (i / 12) * 0.62;
      prof.push(new THREE.Vector2(0.043 + y * 0.022 + Math.sin(i * 1.7) * 0.0012, y));
    }
    const sleeveGeo = new THREE.LatheGeometry(prof, 40);
    sleeveGeo.rotateX(Math.PI / 2);
    add(sleeveGeo, coat, 0.035);
    const cuff = add(new THREE.TorusGeometry(0.044, 0.007, 14, 40), coat, 0.04);
    cuff.rotation.x = 0;
    for (const z of [0.17, 0.33]) {
      const w = add(new THREE.TorusGeometry(0.048 + z * 0.022, 0.0035, 10, 40), coat, z);
      w.rotation.y = Math.sin(z * 20) * 0.08;
    }
    root.visible = false;
    const arm = { root, wrist, hand, side, cur: { ...POSES.relaxed, f: [...POSES.relaxed.f] }, target: 'relaxed', mode: 'hidden' };
    return arm;
  }

  const right = makeArm(1);
  const left = makeArm(-1);
  let sceneRef = null, camRef = null;

  function setup(scene, camera) {
    sceneRef = scene;
    camRef = camera;
    scene.add(right.root, left.root);
  }

  const _m = new THREE.Matrix4();
  const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3();
  const _q = new THREE.Quaternion();
  // Put an arm's wrist at a world point with fingers pointing along fingerDir.
  function place(arm, wristPos, fingerDir, up = new THREE.Vector3(0, 1, 0), roll = 0, bend = 0) {
    if (arm.root.parent !== sceneRef) sceneRef.add(arm.root);
    arm.root.visible = true;
    arm.mode = 'world';
    _z.copy(fingerDir).normalize().negate();
    _x.crossVectors(up, _z);
    if (_x.lengthSq() < 1e-6) _x.set(1, 0, 0);
    _x.normalize();
    _y.crossVectors(_z, _x).normalize();
    _m.makeBasis(_x, _y, _z);
    arm.root.position.copy(wristPos);
    arm.root.quaternion.setFromRotationMatrix(_m);
    if (roll) arm.root.quaternion.multiply(_q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), roll));
    arm.wrist.rotation.x = bend;
  }
  // Place an arm in camera space (used while walking around holding things).
  function placeCam(arm, pos, fingerDir, up = new THREE.Vector3(0, 1, 0), roll = 0, bend = 0) {
    if (arm.root.parent !== camRef) camRef.add(arm.root);
    arm.root.visible = true;
    arm.mode = 'cam';
    _z.copy(fingerDir).normalize().negate();
    _x.crossVectors(up, _z).normalize();
    _y.crossVectors(_z, _x).normalize();
    _m.makeBasis(_x, _y, _z);
    arm.root.position.copy(pos);
    arm.root.quaternion.setFromRotationMatrix(_m);
    if (roll) arm.root.quaternion.multiply(_q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), roll));
    arm.wrist.rotation.x = bend;
  }
  // Reach for a world point: the forearm comes from below the camera, the palm lands on the point.
  // `from` optionally overrides the shoulder (camera-space point) the forearm comes from.
  function reach(arm, gripPos, dist = 0.06, roll = 0, from = null) {
    const sh = from ? camRef.localToWorld(from.clone()) : shoulder(arm.side);
    const dir = gripPos.clone().sub(sh).normalize();
    const wristPos = gripPos.clone().addScaledVector(dir, -dist);
    place(arm, wristPos, dir, new THREE.Vector3(0, 1, 0), roll);
  }
  // Put the index fingertip pad exactly on a world point.
  const _tip = new THREE.Vector3();
  function touch(arm, tipPos, roll = 0) {
    reach(arm, tipPos, 0.16, roll);
    arm.root.updateMatrixWorld(true);
    const j2 = arm.hand.fingers[0][2];
    j2.localToWorld(_tip.copy(j2.userData.tip));
    arm.root.position.add(tipPos.clone().sub(_tip));
  }
  function hide(arm) {
    arm.root.visible = false;
    arm.mode = 'hidden';
  }
  function pose(arm, name) {
    arm.target = name;
  }
  function update(dt) {
    for (const arm of [right, left]) {
      if (!arm.root.visible) continue;
      const tp = POSES[arm.target] || POSES.relaxed;
      const k = 1 - Math.exp(-14 * dt);
      for (let i = 0; i < 4; i++) arm.cur.f[i] += (tp.f[i] - arm.cur.f[i]) * k;
      arm.cur.t += (tp.t - arm.cur.t) * k;
      arm.cur.ts += (tp.ts - arm.cur.ts) * k;
      arm.hand.fingers.forEach((jn, i) => {
        const c = arm.cur.f[i];
        jn[0].rotation.x = -c * 0.95;
        jn[1].rotation.x = -c * 1.2;
        jn[2].rotation.x = -c * 0.75;
        jn[0].rotation.y = (i - 1.5) * 0.04 * arm.side * (1 - c);
      });
      const [t0, t1] = arm.hand.thumb;
      t0.rotation.set(-0.25 - arm.cur.t * 0.35, (0.85 - arm.cur.ts * 0.6) * arm.side, arm.cur.ts * 0.5 * arm.side);
      t1.rotation.x = -arm.cur.t * 0.75;
    }
  }
  function shoulder(side) {
    return camRef.localToWorld(new THREE.Vector3(side * 0.24, -0.6, 0.0));
  }
  return { right, left, setup, place, placeCam, reach, touch, hide, pose, update, shoulder };
})();
