// ---------- close-up "focus" views: camera zooms in, your hands do the work ----------
const Focus = (() => {
  let camRef = null, sceneRef = null;
  let view = null;
  let camFrom = null;
  const cursor = { u: 0, v: 0, down: false, rdown: false };
  const plane = { origin: new THREE.Vector3(), u: new THREE.Vector3(1, 0, 0), v: new THREE.Vector3(0, 0, 1), n: new THREE.Vector3(0, 1, 0) };
  const ray = new THREE.Raycaster();

  function setup(scene, camera) {
    sceneRef = scene;
    camRef = camera;
  }
  function setPlane(origin, u, v) {
    plane.origin.copy(origin);
    plane.u.copy(u).normalize();
    plane.v.copy(v).normalize();
    plane.n.crossVectors(plane.v, plane.u).normalize();
  }
  function toWorld(u, v, lift = 0, out = new THREE.Vector3()) {
    return out.copy(plane.origin).addScaledVector(plane.u, u).addScaledVector(plane.v, v).addScaledVector(plane.n, lift);
  }
  function quatLook(pos, target) {
    const m = new THREE.Matrix4().lookAt(pos, target, new THREE.Vector3(0, 1, 0));
    return new THREE.Quaternion().setFromRotationMatrix(m);
  }
  function camTween(from, to, dur) {
    return tweenP(dur, (k) => {
      camRef.position.lerpVectors(from.pos, to.pos, k);
      camRef.quaternion.slerpQuaternions(from.quat, to.quat, k);
      camRef.fov = lerp(from.fov, to.fov, k);
      camRef.updateProjectionMatrix();
    });
  }
  async function enter(v) {
    if (view) return;
    view = v;
    v.ready = false;
    G.mode = 'focus';
    $('hud').classList.add('focusing');
    setPrompt(null);
    camFrom = { pos: camRef.position.clone(), quat: camRef.quaternion.clone(), fov: camRef.fov };
    cursor.down = cursor.rdown = false;
    v.begin();
    const p = v.camera();
    const to = { pos: p.pos, quat: quatLook(p.pos, p.target), fov: p.fov };
    showHud(v);
    await camTween(camFrom, to, 0.75);
    v.ready = true;
  }
  async function exit(result) {
    const v = view;
    if (!v || v.leaving) return;
    v.leaving = true;
    v.ready = false;
    hideHud();
    if (v.end) v.end(result);
    Arms.hide(Arms.right);
    Arms.hide(Arms.left);
    const cur = { pos: camRef.position.clone(), quat: camRef.quaternion.clone(), fov: camRef.fov };
    await camTween(cur, camFrom, 0.6);
    view = null;
    v.leaving = false;
    Arms.hide(Arms.right);
    Arms.hide(Arms.left);
    G.mode = 'play';
    $('hud').classList.remove('focusing');
    if (v.after) v.after(result);
  }
  function update(dt) {
    if (view && !view.leaving) view.update(dt);
  }
  // glide the close-up camera to a new framing in the middle of a view
  function moveCam(p, dur = 0.5) {
    const from = { pos: camRef.position.clone(), quat: camRef.quaternion.clone(), fov: camRef.fov };
    const to = { pos: p.pos, quat: quatLook(p.pos, p.target), fov: p.fov };
    return camTween(from, to, dur);
  }
  function clampCursor() {
    const b = view.bounds;
    cursor.u = clamp(cursor.u, b.u0, b.u1);
    cursor.v = clamp(cursor.v, b.v0, b.v1);
  }
  function onMove(dx, dy) {
    if (!view || !view.ready) return;
    const s = view.sens || 0.0004;
    const pu = cursor.u, pv = cursor.v;
    cursor.u += dx * s;
    cursor.v += dy * s;
    clampCursor();
    if (view.onMove) view.onMove(cursor.u - pu, cursor.v - pv, dx * s, dy * s);
  }
  function onPointer(nx, ny) {
    if (!view || !view.ready) return;
    ray.setFromCamera({ x: nx, y: ny }, camRef);
    const pl = new THREE.Plane().setFromNormalAndCoplanarPoint(plane.n, plane.origin);
    const hit = new THREE.Vector3();
    if (!ray.ray.intersectPlane(pl, hit)) return;
    hit.sub(plane.origin);
    const pu = cursor.u, pv = cursor.v;
    cursor.u = hit.dot(plane.u);
    cursor.v = hit.dot(plane.v);
    clampCursor();
    if (view.onMove) view.onMove(cursor.u - pu, cursor.v - pv, cursor.u - pu, cursor.v - pv);
  }
  function onDown(btn) {
    if (!view || !view.ready) return;
    if (btn === 0) cursor.down = true;
    if (btn === 2) cursor.rdown = true;
    if (view.onDown) view.onDown(btn);
  }
  function onUp(btn) {
    if (btn === 0) cursor.down = false;
    if (btn === 2) cursor.rdown = false;
    if (view && view.onUp) view.onUp(btn);
  }
  function onKey(code, down) {
    if (!view || !view.ready) return;
    if (down && (code === 'KeyQ' || code === 'Backspace') && view.cancel) return view.cancel();
    if (view.onKey) view.onKey(code, down);
  }

  // ---------- HUD ----------
  let stepCur = -1;
  function showHud(v) {
    $('focusHud').classList.remove('hidden');
    $('focusTitle').textContent = v.title;
    $('focusSteps').innerHTML = v.steps.map((s, i) => `<li data-i="${i}">${s}</li>`).join('');
    $('focusKeys').innerHTML = v.keys.map(([k, t]) => `<div><b>${k}</b>${t}</div>`).join('');
    $('countTop').classList.toggle('hidden', !v.counter);
    if (!v.counter) $('focusRef').innerHTML = '';
    stepCur = -1;
    setStep(0);
    hint('');
  }
  function hideHud() {
    $('focusHud').classList.add('hidden');
  }
  function setStep(i) {
    if (i === stepCur) return;
    stepCur = i;
    [...$('focusSteps').children].forEach((li, k) => {
      li.className = k < i ? 'done' : k === i ? 'cur' : '';
    });
  }
  function hint(t) {
    const el = $('focusHint');
    if (el.textContent !== t) el.textContent = t;
  }

  return {
    setup, enter, exit, update, moveCam, onMove, onPointer, onDown, onUp, onKey, setPlane, toWorld, setStep, hint, cursor, plane,
    get view() {
      return view;
    },
    get active() {
      return !!view;
    },
    get camera() {
      return camRef;
    },
  };
})();

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
// is a world point inside the on-screen box spanned by some world corners? (for things that
// float between the camera and the cursor plane, where plane coordinates would be off)
function screenHit(point, corners) {
  const cam = Focus.camera;
  const p = point.clone().project(cam);
  const pts = corners.map((w) => w.clone().project(cam));
  const xs = pts.map((q) => q.x), ys = pts.map((q) => q.y);
  return p.x >= Math.min(...xs) && p.x <= Math.max(...xs) && p.y >= Math.min(...ys) && p.y <= Math.max(...ys);
}
const qEuler = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));
const UP = new THREE.Vector3(0, 1, 0);

// ---------- handheld barcode scanner ----------
function makeScanGun() {
  const g = new THREE.Group();
  const body = mat('#3b3f46', { roughness: 0.35 });
  const accent = mat('#f0ad3c', { roughness: 0.4 });
  addMesh(g, roundedBoxGeo(0.058, 0.046, 0.1, 0.008, 3), accent, 0, 0, 0.005, { cast: false });
  addMesh(g, roundedBoxGeo(0.07, 0.058, 0.03, 0.007, 3), body, 0, 0.002, -0.05, { cast: false });
  const win = addMesh(g, new THREE.PlaneGeometry(0.05, 0.03), new THREE.MeshBasicMaterial({ color: '#ff3b3b', transparent: true, opacity: 0.85 }), 0, 0.002, -0.0655, { ry: Math.PI, cast: false });
  const handle = addMesh(g, roundedBoxGeo(0.032, 0.1, 0.038, 0.008, 3), body, 0, -0.06, 0.035, { rx: 0.32, cast: false });
  addMesh(g, roundedBoxGeo(0.01, 0.028, 0.014, 0.004, 2), mat('#2a2d33', { roughness: 0.4 }), 0, -0.032, 0.002, { rx: 0.2, cast: false });
  addMesh(g, roundedBoxGeo(0.034, 0.012, 0.05, 0.004, 2), mat('#2a2d33', { roughness: 0.4 }), 0, 0.026, 0.01, { cast: false });
  return { group: g, win, handle };
}

// ---------- the vial on a mat while labeling ----------
const LABEL_ARC = (VIAL_R + 0.0009) * Math.PI * 1.3;
const LABEL_H = VIAL_H * 0.6;

const ScanView = {
  title: 'Scan the prescription',
  steps: ['Hold the left mouse button to turn on the scanner', 'Sweep the red line across the barcode'],
  keys: [['Mouse', 'aim'], ['Hold click', 'scan'], ['Q', 'step back']],
  sens: 0.00028,
  bounds: { u0: -0.13, u1: 0.13, v0: -0.12, v1: 0.1 },
  begin() {
    const o = G.order;
    this.rx = o.rxMesh;
    this.hold = 0;
    this.done = false;
    this.spot = V3(1.2, 1.047, 1.46);
    this.rxQuat = qEuler(-Math.PI / 2, 0, Math.PI);
    releaseHand();
    flyTo(this.rx, scene, this.spot, this.rxQuat, 0.4, 0.05);
    Focus.setPlane(this.spot, V3(-1, 0, 0), V3(0, 0, -1));
    // barcode corners on the paper, in plane coords
    const dummy = new THREE.Object3D();
    dummy.position.copy(this.spot);
    dummy.quaternion.copy(this.rxQuat);
    dummy.updateMatrixWorld(true);
    const toPlane = (x, y) => {
      const w = dummy.localToWorld(V3(x, y, 0)).sub(this.spot);
      return { u: w.dot(Focus.plane.u), v: w.dot(Focus.plane.v) };
    };
    const a = toPlane(RX_BARCODE.x0, RX_BARCODE.y0), b = toPlane(RX_BARCODE.x1, RX_BARCODE.y1);
    this.bc = { u0: Math.min(a.u, b.u), u1: Math.max(a.u, b.u), v0: Math.min(a.v, b.v), v1: Math.max(a.v, b.v) };
    Focus.cursor.u = -0.06;
    Focus.cursor.v = -0.07;
    if (!this.gun) {
      this.gun = makeScanGun();
      this.line = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.0024), new THREE.MeshBasicMaterial({ color: '#ff2a2a', transparent: true, opacity: 0.95, depthWrite: false }));
      this.line.rotation.x = -Math.PI / 2;
      const bg = new THREE.BufferGeometry();
      bg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
      this.beam = new THREE.Mesh(bg, new THREE.MeshBasicMaterial({ color: '#ff4040', transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
      this.beam.frustumCulled = false;
    }
    scene.add(this.gun.group, this.line, this.beam);
    Arms.pose(Arms.right, 'grip');
    Arms.pose(Arms.left, 'open');
  },
  camera() {
    return { pos: V3(1.2, 1.5, 1.02), target: V3(1.2, 1.05, 1.47), fov: 34 };
  },
  update(dt) {
    const c = Focus.cursor;
    const aim = Focus.toWorld(c.u, c.v, 0.001);
    const gp = aim.clone().add(V3(-0.015, 0.12, -0.075));
    const g = this.gun.group;
    g.position.copy(gp);
    g.quaternion.copy(new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(gp, aim, V3(0, 0, 1))));
    g.updateMatrixWorld(true);
    // pistol grip: the wrist sits behind the top of the handle, the hand runs down the handle
    // with the fingers wrapped around its front and the index finger on the trigger
    const T = this.gripT || { wrist: [0.004, -0.14, 0.03], dir: [0, 0.95, 0.31], up: [0, 0, 1], roll: -2.3, bend: 0 };
    const gq = g.getWorldQuaternion(new THREE.Quaternion());
    Arms.place(Arms.right, g.localToWorld(V3(...T.wrist)), V3(...T.dir).applyQuaternion(gq), V3(...T.up).applyQuaternion(gq), T.roll, T.bend);
    // Left arm would otherwise drape across the barcode strip; keep it out of frame so
    // the scanner's red line always has a clear shot at the barcode.
    Arms.hide(Arms.left);
    const on = c.down && !this.done;
    this.line.visible = this.beam.visible = on;
    this.gun.win.material.opacity = on ? 1 : 0.35;
    if (on) {
      this.line.position.copy(aim);
      const w = g.localToWorld(V3(0, 0, -0.065));
      const L = aim.clone().addScaledVector(Focus.plane.u, -0.055), R = aim.clone().addScaledVector(Focus.plane.u, 0.055);
      const pa = this.beam.geometry.attributes.position;
      pa.setXYZ(0, w.x, w.y, w.z);
      pa.setXYZ(1, L.x, L.y, L.z);
      pa.setXYZ(2, R.x, R.y, R.z);
      pa.needsUpdate = true;
      const b = this.bc;
      const overlap = c.v > b.v0 && c.v < b.v1 && c.u + 0.055 > b.u0 + 0.01 && c.u - 0.055 < b.u1 - 0.01;
      this.hold = overlap ? this.hold + dt : 0;
      if (this.hold > 0.12) this.success();
    }
    Focus.setStep(c.down ? 1 : 0);
    Focus.hint(c.down ? 'Line it up with the barcode at the bottom of the paper' : 'Hold the left mouse button');
  },
  success() {
    this.done = true;
    Sound.sfx.beep();
    const o = G.order;
    o.scanned = true;
    setScreen(o, 'scanned');
    Focus.setStep(2);
    Focus.hint('Beep! The label is printing.');
    setTimeoutGame(0.6, () => Focus.exit('ok'));
  },
  cancel() {
    if (this.done) return;
    Focus.exit('cancel');
  },
  end(result) {
    scene.remove(this.gun.group, this.line, this.beam);
    if (result === 'ok') {
      const rx = this.rx;
      flyTo(rx, scene, V3(0.98, 1.045, 1.5), qEuler(-Math.PI / 2, 0, Math.PI + 0.4), 0.45, 0.04).then(() => {
        tween(0.4, (k) => rx.scale.setScalar(1 - k), () => scene.remove(rx));
      });
      onScanned(G.order);
    } else {
      holdItem({ type: 'rx', obj: this.rx });
    }
  },
  after() {
    refreshOrderCard();
  },
};

const LabelView = {
  title: 'Stick on the label',
  steps: ['Line the label up with the dashed outline and click', 'Hold the mouse and swipe right to smooth it around the bottle'],
  keys: [['Mouse', 'move the label'], ['Click', 'stick'], ['Hold + swipe', 'smooth'], ['Q', 'step back']],
  sens: 0.00022,
  bounds: { u0: -0.09, u1: 0.09, v0: -0.06, v1: 0.06 },
  begin() {
    const h = releaseHand();
    this.vial = h.vial;
    this.order = G.order;
    this.item = labelFor(h.vial);
    this.stage = 'place';
    this.p = 0;
    this.base = V3(2.45, 1.0425, 1.36);
    this.vial.group.userData.baseScale = null;
    flyTo(this.vial.group, scene, this.base, qEuler(0, Math.PI, 0), 0.4, 0.05);
    W.sticker.visible = false;
    const center = V3(this.base.x, this.base.y + VIAL_H * 0.46, this.base.z - VIAL_R - 0.0012);
    this.axis = V3(this.base.x, center.y, this.base.z);
    Focus.setPlane(center, V3(-1, 0, 0), V3(0, -1, 0));
    Focus.cursor.u = 0.05;
    Focus.cursor.v = -0.035;
    const tex = canvasTex(drawVialLabel(this.order, this.item));
    const geo = new THREE.PlaneGeometry(LABEL_ARC, LABEL_H, 48, 1);
    this.sArr = [];
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) this.sArr.push([pos.getX(i), pos.getY(i)]);
    this.label = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.65, side: THREE.DoubleSide }));
    this.label.frustumCulled = false;
    scene.add(this.label);
    const ghostC = makeCanvas(512, 210);
    const gg = ghostC.getContext('2d');
    gg.fillStyle = 'rgba(255,255,255,0.22)';
    gg.fillRect(10, 10, 492, 190);
    gg.strokeStyle = 'rgba(16,36,70,0.85)';
    gg.lineWidth = 22;
    gg.strokeRect(12, 12, 488, 186);
    gg.strokeStyle = '#ffffff';
    gg.setLineDash([30, 16]);
    gg.lineWidth = 12;
    gg.strokeRect(12, 12, 488, 186);
    const gt = canvasTex(ghostC);
    this.ghost = new THREE.Mesh(
      new THREE.CylinderGeometry(VIAL_R + 0.0016, VIAL_R * 0.965 + 0.0016, LABEL_H, 40, 1, true, -Math.PI * 0.65, Math.PI * 1.3),
      new THREE.MeshBasicMaterial({ map: gt, transparent: true, opacity: 0.7, depthWrite: false })
    );
    this.ghost.position.set(this.base.x, center.y, this.base.z);
    this.ghost.rotation.y = Math.PI;
    this.ghost.renderOrder = 3;
    scene.add(this.ghost);
    Arms.pose(Arms.right, 'pinch');
    Arms.pose(Arms.left, 'grip');
  },
  camera() {
    return { pos: V3(2.45, 1.215, 0.96), target: V3(2.45, 1.09, 1.36), fov: 30 };
  },
  wrapped(s, out) {
    const a = s / (VIAL_R + 0.0009);
    const r = VIAL_R + 0.0009;
    return out.set(this.axis.x - r * Math.sin(a), 0, this.axis.z - r * Math.cos(a));
  },
  shape() {
    const pos = this.label.geometry.attributes.position;
    const nrm = this.label.geometry.attributes.normal;
    const c = Focus.cursor;
    const tmp = V3(0, 0, 0), tA = V3(0, 0, 0);
    if (this.stage === 'place') {
      const ctr = Focus.toWorld(c.u, c.v, 0.012);
      for (let i = 0; i < pos.count; i++) {
        const [s, y] = this.sArr[i];
        const bend = Math.pow(s / (LABEL_ARC / 2), 2) * 0.006;
        pos.setXYZ(i, ctr.x - s, ctr.y + y, ctr.z + bend);
        nrm.setXYZ(i, 0, 0, -1);
      }
    } else {
      const f = this.p * (LABEL_ARC / 2);
      const r = VIAL_R + 0.0009;
      for (let i = 0; i < pos.count; i++) {
        const [s, y] = this.sArr[i];
        let a;
        if (Math.abs(s) <= f) {
          this.wrapped(s, tmp);
          a = s / r;
        } else {
          const e = Math.sign(s) * f;
          this.wrapped(e, tmp);
          a = e / r;
          tA.set(-Math.cos(a), 0, Math.sin(a));
          tmp.addScaledVector(tA, s - e);
        }
        pos.setXYZ(i, tmp.x, this.axis.y + y, tmp.z);
        nrm.setXYZ(i, -Math.sin(a), 0, -Math.cos(a));
      }
    }
    pos.needsUpdate = true;
    nrm.needsUpdate = true;
  },
  update(dt) {
    const c = Focus.cursor;
    this.shape();
    const aligned = Math.abs(c.u) < 0.011 && Math.abs(c.v) < 0.008;
    if (this.stage === 'place') {
      this.ghost.material.opacity = aligned ? 1 : 0.82 + Math.sin(G.t * 5) * 0.18;
      this.ghost.material.color.set(aligned ? '#9fe0a8' : '#ffffff');
      Arms.reach(Arms.right, Focus.toWorld(c.u + LABEL_ARC / 2 + 0.004, c.v - 0.012, 0.016), 0.07, -1.35);
      Focus.setStep(0);
      Focus.hint(aligned ? 'Perfect. Click to stick it on.' : 'Move the label over the dashed outline');
    } else {
      const f = this.p * (LABEL_ARC / 2);
      const tip = this.wrapped(Math.min(f, LABEL_ARC / 2 - 0.004), V3(0, 0, 0));
      tip.y = this.axis.y + 0.004;
      Arms.reach(Arms.right, tip.add(V3(0, -0.01, -0.03)), 0.12, -0.7);
      Focus.setStep(1);
      Focus.hint(c.down ? 'Keep swiping right...' : 'Hold the mouse button and swipe right');
    }
    Arms.reach(Arms.left, V3(this.base.x + VIAL_R + 0.014, this.base.y + 0.035, this.base.z - 0.004), 0.05, 1.45);
  },
  onDown(btn) {
    if (btn !== 0 || this.stage !== 'place') return;
    const c = Focus.cursor;
    if (Math.abs(c.u) < 0.011 && Math.abs(c.v) < 0.008) {
      this.stage = 'smooth';
      this.p = 0;
      this.ghost.visible = false;
      Sound.sfx.paper();
      Arms.pose(Arms.right, 'point');
    } else {
      Sound.sfx.untick();
      Focus.hint('Almost! Line it up with the outline first');
    }
  },
  onMove(du, dv, rdu) {
    if (this.stage !== 'smooth' || !Focus.cursor.down || this.done) return;
    if (rdu > 0) this.p = Math.min(1, this.p + rdu * 9);
    if (Math.random() < 0.15) Sound.sfx.paper();
    if (this.p >= 1) this.finish();
  },
  finish() {
    this.done = true;
    applyLabel(this.vial, this.order, this.item);
    G.labelQueue = G.labelQueue.filter((x) => x !== this.item);
    scene.remove(this.label);
    Sound.sfx.sparkle();
    burstAt(this.axis.clone().add(V3(0, 0, -0.05)), 'sparkle', 5, 0.04);
    Focus.hint('Nice and smooth!');
    setTimeoutGame(0.5, () => Focus.exit('ok'));
  },
  cancel() {
    if (this.stage === 'smooth') return;
    Focus.exit('cancel');
  },
  end(result) {
    scene.remove(this.ghost);
    if (result !== 'ok') scene.remove(this.label);
    showPrinterSticker();
    this.done = false;
    holdItem({ type: 'vial', vial: this.vial, obj: this.vial.group });
  },
  after() {
    refreshOrderCard();
  },
};

const CapView = {
  title: 'Cap the bottle',
  steps: ['Move the cap over the bottle', 'Hold the mouse to push down, then drag right to twist it shut'],
  keys: [['Mouse', 'move the cap'], ['Hold + drag right', 'twist'], ['Q', 'step back']],
  sens: 0.00022,
  bounds: { u0: -0.07, u1: 0.07, v0: -0.06, v1: 0.06 },
  begin() {
    this.vial = this.target || G.stationVial;
    this.stage = 'place';
    this.twist = 0;
    this.clickAt = 0.9;
    this.vial.group.updateMatrixWorld(true);
    this.top = this.vial.group.localToWorld(V3(0, this.vial.capY, 0));
    Focus.setPlane(this.top.clone().add(V3(0, 0.035, 0)), V3(0, 0, -1), V3(1, 0, 0));
    Focus.cursor.u = 0.045;
    Focus.cursor.v = 0.03;
    this.vial.cap.visible = true;
    this.vial.cap.rotation.set(0, 0, 0);
    Arms.pose(Arms.right, 'cup');
    Arms.pose(Arms.left, 'grip');
  },
  camera() {
    const t = this.top;
    return { pos: V3(t.x + 0.42, t.y + 0.33, t.z - 0.02), target: V3(t.x, t.y - 0.035, t.z), fov: 34 };
  },
  update(dt) {
    const c = Focus.cursor;
    const cap = this.vial.cap;
    let capW;
    if (this.stage === 'place') {
      capW = Focus.toWorld(c.u, c.v, 0);
      const local = this.vial.group.worldToLocal(capW.clone());
      cap.position.set(local.x, local.y - 0.012, local.z);
      if (Math.hypot(c.u, c.v) < 0.009) {
        this.stage = 'twist';
        Sound.sfx.place();
        Arms.pose(Arms.right, 'grip');
      }
      Focus.setStep(0);
      Focus.hint('Bring the cap right over the bottle');
    } else {
      const k = clamp(this.twist / (Math.PI * 2.5), 0, 1);
      const cy = this.vial.capY;
      cap.position.set(0, lerp(cy + 0.006, cy - 0.004, k) - (Focus.cursor.down ? 0.002 : 0), 0);
      cap.rotation.y = -this.twist;
      capW = this.vial.group.localToWorld(V3(0, cy + 0.012, 0));
      Focus.setStep(1);
      Focus.hint(this.done ? 'Click! Child-safe and sealed.' : Focus.cursor.down ? 'Twist, twist...' : 'Hold the mouse button and drag right');
    }
    const wob = this.stage === 'twist' ? Math.sin(this.twist * 2) * 0.25 : 0;
    Arms.reach(Arms.right, capW.clone().add(V3(0.0, 0.02, -0.004)), 0.11, -0.25 + wob);
    const vb = this.vial.group.localToWorld(V3(0, 0.045, 0));
    Arms.reach(Arms.left, vb.add(V3(0.004, 0, VIAL_R + 0.014)), 0.05, 1.45);
  },
  onMove(du, dv, rdu) {
    if (this.stage !== 'twist' || !Focus.cursor.down || this.done) return;
    if (rdu > 0) this.twist += rdu * 70;
    if (this.twist > this.clickAt) {
      this.clickAt += 0.9;
      Sound.sfx.clink(0.9);
    }
    if (this.twist >= Math.PI * 2.5) this.finish();
  },
  finish() {
    this.done = true;
    Sound.sfx.cap();
    this.vial.data.capped = true;
    if (this.vial.data.item) this.vial.data.item.capped = true;
    burstAt(this.top.clone().add(V3(0, 0.03, 0)), 'sparkle', 4, 0.03);
    setTimeoutGame(0.55, () => Focus.exit('ok'));
  },
  cancel() {
    if (this.stage === 'twist') return;
    Focus.exit('cancel');
  },
  end(result) {
    this.done = false;
    if (result !== 'ok') this.vial.cap.visible = false;
  },
  after(result) {
    this.target = null;
    if (result === 'ok') {
      if (G.stationVial === this.vial) G.stationVial = null;
      if (G.liquidBottle === this.vial) G.liquidBottle = null;
      holdItem({ type: 'vial', vial: this.vial, obj: this.vial.group });
    }
    refreshOrderCard();
  },
};

function makeBag(order) {
  const g = new THREE.Group();
  const paper = new THREE.MeshStandardMaterial({ color: '#f8f4ea', roughness: 0.92, side: THREE.DoubleSide });
  const c = makeCanvas(512, 640);
  const x = c.getContext('2d');
  x.fillStyle = '#f8f4ea';
  x.fillRect(0, 0, 512, 640);
  x.fillStyle = '#3f7fd0';
  x.fillRect(206, 250, 100, 34);
  x.fillRect(239, 217, 34, 100);
  x.fillStyle = '#4a3b33';
  x.font = `900 46px ${FONT}`;
  x.textAlign = 'center';
  x.fillText('Cozy Corner', 256, 380);
  x.font = `700 28px ${FONT}`;
  x.fillStyle = '#7a685c';
  x.fillText('P H A R M A C Y', 256, 420);
  x.font = `700 30px ${HAND}`;
  x.fillStyle = '#2b3c78';
  x.fillText(order ? order.patient : '', 256, 520);
  const front = new THREE.MeshStandardMaterial({ map: canvasTex(c), roughness: 0.92 });
  const W_ = 0.2, H_ = 0.26, D_ = 0.11;
  addMesh(g, new THREE.PlaneGeometry(W_, H_), front, 0, H_ / 2, -D_ / 2, { ry: Math.PI });
  addMesh(g, new THREE.PlaneGeometry(W_, H_), paper, 0, H_ / 2, D_ / 2);
  addMesh(g, new THREE.PlaneGeometry(D_, H_), paper, -W_ / 2, H_ / 2, 0, { ry: Math.PI / 2 });
  addMesh(g, new THREE.PlaneGeometry(D_, H_), paper, W_ / 2, H_ / 2, 0, { ry: Math.PI / 2 });
  addMesh(g, new THREE.PlaneGeometry(W_, D_), paper, 0, 0.002, 0, { rx: -Math.PI / 2 });
  const flap = new THREE.Group();
  flap.position.set(0, H_, D_ / 2);
  g.add(flap);
  addMesh(flap, new THREE.PlaneGeometry(W_, 0.07), paper, 0, 0.035, 0);
  const staple = addMesh(g, new THREE.BoxGeometry(0.022, 0.003, 0.004), mat('#c9ccd1', { metalness: 0.9, roughness: 0.3 }), 0, H_ - 0.02, -D_ / 2 - 0.004, { cast: false });
  staple.visible = false;
  const receipt = addMesh(g, new THREE.PlaneGeometry(0.09, 0.12), new THREE.MeshStandardMaterial({ map: canvasTex(drawReceipt(order)), roughness: 0.85 }), 0.03, H_ - 0.07, -D_ / 2 - 0.003, { ry: Math.PI, rz: -0.08, cast: false });
  receipt.visible = false;
  g.traverse((o) => o.isMesh && (o.castShadow = true));
  return { group: g, flap, staple, receipt, H: H_, D: D_ };
}

