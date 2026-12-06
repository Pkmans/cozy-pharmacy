// ---------- things to do between customers, flu shots, and spare spots for bottles ----------
const CH = { ship: null, shipT: 45, messT: 70, bowlT: 150, bowlFull: true, staged: [], shipHit: null };

// ---------- spare bottle spots (counting table 0-3, liquid table 4-5) ----------
const STAGE_PILL = [0, 1, 2, 3];
const STAGE_LIQ = [4, 5];
function freeStage(range) {
  for (const i of range) if (!CH.staged[i]) return i;
  for (let i = 0; i < W.stageSlots.length; i++) if (!CH.staged[i]) return i;
  return -1;
}
function bottleName(v) {
  const d = v.data;
  if (d.item) return `${itemName(d.item)} bottle`;
  return d.kind === 'liquid' ? 'empty syrup bottle' : 'empty pill bottle';
}
async function act_stageVial(i) {
  const h = releaseHand();
  CH.staged[i] = h.vial;
  await flyTo(h.obj, scene, W.stageSlots[i].clone(), qEuler(0, Math.PI / 2, 0), 0.4, 0.06);
  Sound.sfx.place();
  refreshOrderCard();
}
function act_unstage(i) {
  const v = CH.staged[i];
  CH.staged[i] = null;
  Sound.sfx.pickup();
  holdItem({ type: 'vial', vial: v, obj: v.group });
  refreshOrderCard();
}
function stagePrompt(i) {
  const v = CH.staged[i], h = G.hand;
  if (v) return h ? { text: bottleName(v) } : { text: `Pick up the ${bottleName(v)}`, act: () => act_unstage(i) };
  if (h && h.type === 'vial') return { text: 'Set the bottle down here', act: () => act_stageVial(i) };
  return null;
}
function stageNear(range, text) {
  const i = freeStage(range);
  return i >= 0 ? { text, act: () => act_stageVial(i) } : { text: 'No spare spots. Use the basket or the rack' };
}

// ---------- low stock on the medicine shelves ----------
function shelfGaps() {
  const out = [];
  W.shelf.forEach((s, i) => s.bottles.forEach((b) => b.empty && out.push(i)));
  return out;
}
function makeGap(i, quiet) {
  const s = W.shelf[i];
  const vis = s.bottles.filter((b) => b.group.visible && !b.empty);
  if (vis.length < 2) return false;
  const b = pick(vis);
  b.empty = true;
  b.group.visible = false;
  if (!quiet) toast(`${MEDS[i].name} is running low. A shipment will bring more`, 3);
  return true;
}
function maybeDeplete(med) {
  if (Math.random() < 0.4) makeGap(med);
}

// ---------- shipments ----------
function boxLabelCanvas() {
  const c = makeCanvas(512, 256);
  const g = c.getContext('2d');
  g.fillStyle = '#f3ead8';
  g.fillRect(0, 0, 512, 256);
  g.fillStyle = '#3f7fd0';
  g.fillRect(0, 0, 512, 54);
  g.fillStyle = '#ffffff';
  g.font = `900 34px ${FONT}`;
  g.fillText('✚ PHARMACY STOCK', 22, 40);
  g.fillStyle = '#5a4436';
  g.font = `800 30px ${FONT}`;
  g.fillText('Cozy Corner Pharmacy', 22, 110);
  g.font = `700 24px ${FONT}`;
  g.fillText('12 Fern Street', 22, 148);
  g.font = `900 46px ${FONT}`;
  g.fillText('↑↑', 400, 150);
  g.font = `800 22px ${FONT}`;
  g.fillText('THIS SIDE UP', 340, 200);
  return c;
}
let BOX_LABEL = null;
function makeShipBox(meds) {
  const g = new THREE.Group();
  const cb = mat('#c99d66', { roughness: 0.9 });
  const cbIn = mat('#a77d4c', { roughness: 0.95 });
  const BW = 0.5, BH = 0.3, BD = 0.38, T = 0.008;
  box(g, BW, T, BD, cbIn, 0, T / 2, 0);
  for (const sz of [-1, 1]) box(g, BW, BH, T, cb, 0, BH / 2, sz * (BD / 2 - T / 2));
  for (const sx of [-1, 1]) box(g, T, BH, BD, cb, sx * (BW / 2 - T / 2), BH / 2, 0);
  if (!BOX_LABEL) BOX_LABEL = new THREE.MeshStandardMaterial({ map: canvasTex(boxLabelCanvas()), roughness: 0.85 });
  addMesh(g, new THREE.PlaneGeometry(0.3, 0.15), BOX_LABEL, 0.04, BH * 0.52, BD / 2 + 0.001, { cast: false });
  const tapeM = mat('#e9d9b4', { roughness: 0.4 });
  const flaps = [], halves = [];
  for (const sz of [-1, 1]) {
    const hinge = new THREE.Group();
    hinge.position.set(0, BH, sz * BD / 2);
    g.add(hinge);
    box(hinge, BW - 0.004, T * 0.8, BD / 2, cb, 0, T * 0.4, -sz * BD / 4);
    const half = box(hinge, BW - 0.004, 0.002, 0.025, tapeM, 0, T * 0.8 + 0.001, -sz * (BD / 2 - 0.0125), { cast: false });
    half.visible = false;
    halves.push(half);
    hinge.userData.sz = sz;
    flaps.push(hinge);
  }
  const tape = box(g, BW, 0.002, 0.05, tapeM, 0, BH + T * 0.8 + 0.001, 0, { cast: false });
  const slitGeo = new THREE.BoxGeometry(BW, 0.0026, 0.006);
  slitGeo.translate(BW / 2, 0, 0);
  const slit = addMesh(g, slitGeo, mat('#5a4436'), -BW / 2, BH + T * 0.8 + 0.0016, 0, { cast: false });
  slit.scale.x = 0.0001;
  const items = meds.map((med, k) => {
    const s = makeStockBottle(med);
    const pos = V3(-0.15 + (k % 3) * 0.15, T, -0.08 + Math.floor(k / 3) * 0.16);
    s.group.position.copy(pos);
    s.group.scale.setScalar(0.9);
    g.add(s.group);
    return { med, stock: s, pos };
  });
  return { group: g, flaps, halves, tape, slit, items, BH };
}
function shipArrive() {
  const meds = shelfGaps().slice(0, 6);
  if (!meds.length) return false;
  const b = makeShipBox(meds);
  b.group.position.copy(W.shipSpot).add(V3(0, 0.7, 0));
  b.group.rotation.y = 0.08;
  scene.add(b.group);
  tween(0.4, (k) => (b.group.position.y = 0.7 * (1 - k * k)), () => Sound.sfx.thud(), linear);
  CH.ship = { ...b, opened: false };
  CH.shipCol = { x0: W.shipSpot.x - 0.27, x1: W.shipSpot.x + 0.27, z0: W.shipSpot.z - 0.21, z1: W.shipSpot.z + 0.21 };
  W.colliders.push(CH.shipCol);
  toast('A shipment arrived by the back shelves', 3.5);
  const c = G.customer;
  if (c && c.state === 'wait' && c.sayT <= 0 && Math.random() < 0.5) say(c, freshLine(LINES.shipment), 2.5);
  refreshOrderCard();
  return true;
}
function act_openShip() {
  Focus.enter(ShipView);
}
function act_takeRestock() {
  const it = CH.ship.items.pop();
  it.stock.group.userData.baseScale = null;
  Sound.sfx.pickup();
  holdItem({ type: 'restock', med: it.med, stock: it.stock, obj: it.stock.group, boxItem: it });
  refreshOrderCard();
}
async function act_returnRestock() {
  const h = releaseHand();
  CH.ship.items.push(h.boxItem);
  h.obj.userData.baseScale = new THREE.Vector3(0.9, 0.9, 0.9);
  Sound.sfx.place();
  await flyTo(h.obj, CH.ship.group, h.boxItem.pos.clone(), new THREE.Quaternion(), 0.4, 0.1);
  refreshOrderCard();
}
async function act_restock(i) {
  const h = releaseHand();
  const b = W.shelf[i].bottles.find((x) => x.empty);
  b.empty = false;
  b.group.updateMatrixWorld(true);
  const p = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
  b.group.matrixWorld.decompose(p, q, sc);
  h.obj.userData.baseScale = null;
  Sound.sfx.place();
  await flyTo(h.obj, scene, p, q, 0.55, 0.12);
  scene.remove(h.obj);
  b.group.visible = true;
  Sound.sfx.clink(0.5);
  burstAt(p.clone().add(V3(0, 0.12, 0.05)), 'sparkle', 3, 0.05);
  if (CH.ship && !CH.ship.items.length && !(G.hand && G.hand.type === 'restock')) finishShipment();
  refreshOrderCard();
}
function finishShipment() {
  const s = CH.ship;
  CH.ship = null;
  const ci = W.colliders.indexOf(CH.shipCol);
  if (ci >= 0) W.colliders.splice(ci, 1);
  Sound.sfx.paper();
  tween(0.6, (k) => s.group.scale.set(1, Math.max(0.02, 1 - k), 1), () => scene.remove(s.group));
  CH.shipT = rand(220, 300);
  choreDone('Shipment unpacked', 6);
}
function shipPrompt() {
  const s = CH.ship, h = G.hand;
  if (!s) return null;
  if (!s.opened) return h ? { text: 'Free your hands to open the shipment' } : { text: 'Open the shipment', act: act_openShip };
  if (h && h.type === 'restock') return { text: 'Put it back in the box', act: act_returnRestock };
  if (!s.items.length) return { text: 'Empty box' };
  const top = s.items[s.items.length - 1];
  if (h) return { text: `Shipment · ${s.items.length} bottles left` };
  return { text: `Take ${MEDS[top.med].name} from the box (${s.items.length} left)`, act: act_takeRestock };
}

const ShipView = {
  title: 'Open the shipment',
  steps: ['Hold the mouse and drag right along the tape to cut it', 'Click each flap to fold it open'],
  keys: [['Mouse', 'move the cutter'], ['Hold + drag', 'cut'], ['Click', 'open a flap'], ['Q', 'step back']],
  sens: 0.0005,
  bounds: { u0: -0.3, u1: 0.3, v0: -0.22, v1: 0.22 },
  begin() {
    const s = CH.ship;
    this.s = s;
    this.stage = 'cut';
    this.cut = 0;
    this.tick = 0;
    this.done = false;
    s.group.updateMatrixWorld(true);
    this.top = s.group.localToWorld(V3(0, s.BH + 0.008, 0));
    const ux = s.group.localToWorld(V3(1, 0, 0)).sub(s.group.localToWorld(V3(0, 0, 0)));
    const vz = s.group.localToWorld(V3(0, 0, 1)).sub(s.group.localToWorld(V3(0, 0, 0)));
    Focus.setPlane(this.top, ux, vz);
    Focus.cursor.u = -0.27;
    Focus.cursor.v = 0.06;
    if (!this.cutter) {
      this.cutter = new THREE.Group();
      addMesh(this.cutter, roundedBoxGeo(0.02, 0.014, 0.075, 0.005, 3), mat('#f2c14e', { roughness: 0.4 }), 0, 0.012, 0.03, { cast: false });
      addMesh(this.cutter, new THREE.BoxGeometry(0.012, 0.012, 0.016), mat('#d6dbe0', { metalness: 0.9, roughness: 0.2 }), 0, 0.004, -0.012, { rx: 0.5, cast: false });
    }
    scene.add(this.cutter);
    Arms.pose(Arms.right, 'grip');
    Arms.pose(Arms.left, 'open');
  },
  camera() {
    const t = this.top;
    return { pos: V3(t.x, t.y + 0.55, t.z + 0.42), target: V3(t.x, t.y - 0.03, t.z), fov: 46 };
  },
  update(dt) {
    const c = Focus.cursor;
    const s = this.s;
    if (this.stage === 'cut') {
      const p = Focus.toWorld(c.u, c.v, c.down ? 0.004 : 0.03);
      this.cutter.position.lerp(p, 1 - Math.exp(-25 * dt));
      this.cutter.rotation.set(0, Math.PI / 2 + 0.2, 0);
      Arms.reach(Arms.right, this.cutter.position.clone().add(V3(0.02, 0.02, 0.06)), 0.05, -1.4);
      Focus.setStep(0);
      Focus.hint(c.down ? 'Keep going along the tape...' : 'Hold the mouse on the left end of the tape and drag right');
    } else {
      this.cutter.visible = false;
      const near = c.v > 0 ? 1 : 0;
      Arms.pose(Arms.right, 'open');
      Arms.reach(Arms.right, Focus.toWorld(c.u, c.v, 0.06), 0.09, -0.4);
      Focus.setStep(1);
      Focus.hint(this.done ? 'All open!' : `Click the ${near ? 'near' : 'far'} flap to fold it open`);
    }
    Arms.reach(Arms.left, s.group.localToWorld(V3(0.27, 0.22, 0.1)), 0.05, 1.3);
  },
  onMove() {
    if (this.stage !== 'cut' || !Focus.cursor.down) return;
    const c = Focus.cursor;
    const pos = (c.u + 0.25) / 0.5;
    if (Math.abs(c.v) < 0.035 && pos > this.cut - 0.08 && pos > this.cut) {
      this.cut = Math.min(1, pos);
      this.s.slit.scale.x = Math.max(0.0001, this.cut);
      if (this.cut - this.tick > 0.06) {
        this.tick = this.cut;
        Sound.sfx.tape();
      }
      if (this.cut >= 0.97) {
        this.stage = 'open';
        this.s.tape.visible = false;
        this.s.slit.visible = false;
        this.s.halves.forEach((h) => (h.visible = true));
        Sound.sfx.paper();
      }
    }
  },
  onDown(btn) {
    if (btn !== 0 || this.stage !== 'open' || this.done) return;
    const c = Focus.cursor;
    const f = this.s.flaps.find((x) => (c.v > 0 ? x.userData.sz > 0 : x.userData.sz < 0));
    if (!f || f.userData.open) return;
    f.userData.open = true;
    Sound.sfx.paper();
    tween(0.4, (k) => (f.rotation.x = f.userData.sz * Math.PI * 0.82 * k), null, easeOut);
    if (this.s.flaps.every((x) => x.userData.open)) {
      this.done = true;
      this.s.opened = true;
      Sound.sfx.sparkle();
      setTimeoutGame(0.8, () => Focus.exit('ok'));
    }
  },
  cancel() {
    if (this.done) return;
    Focus.exit('cancel');
  },
  end() {
    scene.remove(this.cutter);
    this.cutter.visible = true;
  },
  after(result) {
    if (result === 'ok') toast('Take each bottle to its shelf to restock it', 3.5);
    refreshOrderCard();
  },
};

// ---------- tidy shelves ----------
function makeMessy(t) {
  for (const it of t.items) {
    const m = it.mesh;
    it.messy = true;
    m.position.copy(it.home);
    m.quaternion.copy(it.homeQuat);
    const r = Math.random();
    const sgn = Math.random() < 0.5 ? -1 : 1;
    if (r < 0.4) {
      m.rotateZ(sgn * rand(0.25, 0.45));
      m.position.x += rand(-0.03, 0.03);
    } else if (r < 0.75) {
      m.rotateY(sgn * rand(0.6, 1.1));
      m.position.z += t.side * 0.025;
    } else {
      m.rotateX(-Math.PI / 2);
      m.position.y = it.home.y - it.h / 2 + 0.035;
      m.position.z += t.side * 0.05;
    }
  }
  t.messy = true;
  toast(`Some boxes got knocked over on the ${t.name} shelf`, 3.2);
  refreshOrderCard();
}
function messPrompt(id) {
  const t = W.tidy[id];
  if (!t || !t.messy || G.hand) return null;
  return { text: `Tidy the ${t.name} shelf`, act: () => {
    TidyView.target = t;
    Focus.enter(TidyView);
  } };
}
const TidyView = {
  title: 'Tidy the shelf',
  steps: ['Click each knocked-over box to put it back'],
  keys: [['Mouse', 'point'], ['Click', 'straighten'], ['Q', 'step back']],
  sens: 0.0011,
  bounds: { u0: -0.88, u1: 0.88, v0: -0.6, v1: 0.6 },
  begin() {
    const t = this.target;
    this.done = false;
    this.press = 0;
    this.center = V3(t.x, 0.72, t.z + t.side * 0.42);
    Focus.setPlane(this.center, V3(t.side, 0, 0), V3(0, -1, 0));
    Focus.cursor.u = 0;
    Focus.cursor.v = 0;
    Arms.pose(Arms.right, 'point');
    this.hover = null;
  },
  camera() {
    const c = this.center;
    return { pos: c.clone().add(V3(0, 0.12, this.target.side * 0.95)), target: c.clone(), fov: 66 };
  },
  planeUV(it) {
    const wp = new THREE.Vector3();
    it.mesh.getWorldPosition(wp);
    wp.sub(Focus.plane.origin);
    return { u: wp.dot(Focus.plane.u), v: wp.dot(Focus.plane.v) };
  },
  update(dt) {
    const c = Focus.cursor;
    const t = this.target;
    let best = null, bd = 0.13;
    for (const it of t.items) {
      if (!it.messy || it.busy) continue;
      const p = this.planeUV(it);
      const d = Math.hypot(p.u - c.u, p.v - c.v);
      if (d < bd) {
        bd = d;
        best = it;
      }
    }
    this.hover = best;
    this.press = Math.max(0, this.press - dt * 6);
    Arms.touch(Arms.right, Focus.toWorld(c.u, c.v, 0.035 - Math.sin(this.press * Math.PI) * 0.015), -0.5);
    Arms.hide(Arms.left);
    const left = t.items.filter((x) => x.messy).length;
    Focus.setStep(0);
    Focus.hint(this.done ? 'Neat and tidy ♡' : best ? 'Click to put it back' : `${left} box${left === 1 ? '' : 'es'} to straighten`);
  },
  onDown(btn) {
    if (btn !== 0 || this.done || !this.hover) return;
    const it = this.hover;
    this.press = 1;
    it.busy = true;
    it.messy = false;
    const m = it.mesh;
    const p0 = m.position.clone(), q0 = m.quaternion.clone();
    Sound.sfx.shuffle();
    tween(0.35, (k) => {
      m.position.lerpVectors(p0, it.home, k);
      m.position.y += Math.sin(k * Math.PI) * 0.03;
      m.quaternion.slerpQuaternions(q0, it.homeQuat, k);
    }, () => {
      it.busy = false;
      Sound.sfx.place();
    }, easeOut);
    if (this.target.items.every((x) => !x.messy)) {
      this.done = true;
      this.target.messy = false;
      setTimeoutGame(0.45, () => {
        Sound.sfx.sparkle();
        burstAt(this.center.clone().add(V3(0, 0.2, this.target.side * 0.1)), 'sparkle', 6, 0.4);
      });
      setTimeoutGame(0.9, () => Focus.exit('ok'));
    }
  },
  cancel() {
    if (this.done) return;
    Focus.exit('cancel');
  },
  end() {},
  after(result) {
    if (result === 'ok') choreDone(`${this.target.name} shelf tidied`, 3);
    refreshOrderCard();
  },
};

// ---------- feed Biscuit ----------
function bowlPrompt() {
  if (CH.bowlFull) return { text: 'Biscuit\'s bowl is full ♡' };
  if (G.hand) return { text: 'Free your hands to feed Biscuit' };
  return { text: 'Fill Biscuit\'s bowl', act: act_feed };
}
function act_feed() {
  CH.bowlFull = true;
  const k = W.bowl.kibble;
  k.visible = true;
  Sound.sfx.kibble(1.1);
  tween(1.1, (t) => k.scale.set(1, Math.max(0.05, t), 1), () => {
    W.puppy.state.happy = 3;
    W.puppy.state.eat = 4;
    Sound.sfx.yip();
    const hp = new THREE.Vector3();
    W.puppy.head.getWorldPosition(hp);
    burstAt(hp.add(V3(0, 0.12, 0)), 'heart', 6, 0.12);
    CH.bowlT = rand(260, 330);
    choreDone('Biscuit is fed', 3);
  }, easeOut);
}

// ---------- flu shots ----------
function makeSyringe() {
  const g = new THREE.Group();
  const clear = new THREE.MeshPhysicalMaterial({ color: '#eef6fb', roughness: 0.05, transparent: true, opacity: 0.45, clearcoat: 1, depthWrite: false });
  const steel = mat('#d6dbe0', { metalness: 0.9, roughness: 0.25 });
  const zc = (parent, r1, r2, len, m, z0, seg = 20) => {
    const geo = new THREE.CylinderGeometry(r1, r2, len, seg);
    geo.rotateX(Math.PI / 2);
    return addMesh(parent, geo, m, 0, 0, z0 + len / 2, { cast: false });
  };
  zc(g, 0.00045, 0.0005, 0.024, steel, 0, 8);
  zc(g, 0.0032, 0.0022, 0.008, mat('#7fbdf0', { roughness: 0.4 }), 0.022);
  const barrel = zc(g, 0.0058, 0.0058, 0.072, clear, 0.03, 24);
  barrel.renderOrder = 3;
  addMesh(g, new THREE.BoxGeometry(0.028, 0.004, 0.003), mat('#eef3f7', { roughness: 0.3 }), 0, 0, 0.102, { cast: false });
  const liqGeo = new THREE.CylinderGeometry(0.0048, 0.0048, 1, 18);
  liqGeo.rotateX(Math.PI / 2);
  liqGeo.translate(0, 0, 0.5);
  const liquid = addMesh(g, liqGeo, mat('#bfe0ff', { roughness: 0.15 }), 0, 0, 0.034, { cast: false });
  const plunger = new THREE.Group();
  g.add(plunger);
  zc(plunger, 0.005, 0.005, 0.004, mat('#4a4f58', { roughness: 0.5 }), 0);
  zc(plunger, 0.0017, 0.0017, 0.07, mat('#f4f6f8', { roughness: 0.35 }), 0.004, 10);
  zc(plunger, 0.008, 0.008, 0.0022, mat('#f4f6f8', { roughness: 0.35 }), 0.074);
  const cap = zc(g, 0.0034, 0.0034, 0.03, mat('#f0a070', { roughness: 0.45 }), -0.004);
  const setPush = (p) => {
    liquid.scale.z = Math.max(0.0001, 0.05 * (1 - p));
    plunger.position.z = 0.034 + 0.05 * (1 - p);
  };
  setPush(0);
  return { group: g, cap, setPush };
}
function fluNeeded() {
  const o = G.order;
  return o ? o.items.find((x) => x.kind === 'flu' && !x.given && !x.obj) : null;
}
function act_takeFlu(it) {
  const s = makeSyringe();
  s.group.position.copy(W.fridgeSpot);
  scene.add(s.group);
  it.obj = s.group;
  Sound.sfx.pickup();
  holdItem({ type: 'flu', syr: s, obj: s.group });
  toast(`Got a flu shot. Bring it to ${G.order.patient}`);
  refreshOrderCard();
}
async function act_returnFlu() {
  const h = releaseHand();
  const o = G.order;
  const it = o && o.items.find((x) => x.obj === h.obj);
  if (it) it.obj = null;
  Sound.sfx.place();
  await flyTo(h.obj, scene, W.fridgeSpot.clone(), new THREE.Quaternion(), 0.4, 0.06);
  scene.remove(h.obj);
  refreshOrderCard();
}
function fridgePrompt() {
  const h = G.hand;
  if (h && h.type === 'flu') return { text: 'Put the flu shot back', act: act_returnFlu };
  const need = fluNeeded();
  if (need && !h) return { text: 'Take a flu shot', act: () => act_takeFlu(need) };
  if (need) return { text: 'Free your hands to take a flu shot' };
  return { text: 'Vaccine fridge · flu shots' };
}
function act_giveFlu() {
  Focus.enter(FluView);
}

const FluView = {
  title: 'Give the flu shot',
  steps: ['Hold the mouse and rub the spot with the alcohol pad', 'Move the needle onto the spot, then hold the mouse to press the plunger', 'Click to put on a bandage'],
  keys: [['Mouse', 'move'], ['Hold', 'swab / press'], ['Click', 'bandage'], ['Q', 'step back']],
  sens: 0.00024,
  bounds: { u0: -0.08, u1: 0.08, v0: -0.07, v1: 0.07 },
  begin() {
    const h = releaseHand();
    const c = G.customer, m = c.model;
    this.c = c;
    this.o = G.order;
    this.it = this.o.items.find((x) => x.kind === 'flu' && x.obj === h.obj);
    this.syr = h.syr;
    this.stage = 'swab';
    this.swab = 0;
    this.depth = 0;
    this.push = 0;
    this.ouch = false;
    this.cold = false;
    this.done = false;
    this.hold = 0;
    this.tick = 0;
    scene.attach(this.syr.group);
    this.syr.group.visible = false;
    // turn the customer side-on, and find the spot on the upper arm in that pose
    c.faceYaw = -Math.PI / 2;
    c.yaw = c.faceYaw;
    m.group.rotation.y = c.faceYaw;
    m.arms[0].rotation.x = 0;
    m.group.updateMatrixWorld(true);
    this.arm = m.arms[0];
    this.local = V3(-0.064, -0.1, 0);
    this.spot = this.arm.localToWorld(this.local.clone());
    if (!c.sleeveRolled) {
      c.sleeveRolled = true;
      this.arm.children[1].material = m.head.children[0].material;
    }
    Focus.setPlane(this.spot, V3(-1, 0, 0), V3(0, -1, 0));
    Focus.cursor.u = 0.05;
    Focus.cursor.v = 0.04;
    this.bodyDir = V3(-0.35, -0.3, -1).normalize();
    this.pad = addMesh(scene, new THREE.BoxGeometry(0.028, 0.028, 0.0016), mat('#fbfbfb', { roughness: 0.9 }), 0, 0, 0, { cast: false });
    this.pad.position.copy(Focus.toWorld(0.05, 0.04, 0.03));
    this.ring = addMesh(scene, new THREE.RingGeometry(0.0115, 0.0145, 32), new THREE.MeshBasicMaterial({ color: '#3f7fd0', transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide }), 0, 0, 0, { cast: false });
    this.ring.position.copy(Focus.toWorld(0, 0, 0.0015));
    this.ring.renderOrder = 4;
    this.bandage = new THREE.Group();
    addMesh(this.bandage, new THREE.CircleGeometry(0.0115, 28), mat('#e8c49a', { roughness: 0.8 }), 0, 0, 0, { ry: Math.PI, cast: false });
    addMesh(this.bandage, new THREE.CircleGeometry(0.0055, 20), mat('#f6efe4', { roughness: 0.9 }), 0, 0, -0.0004, { ry: Math.PI, cast: false });
    this.bandage.visible = false;
    scene.add(this.bandage);
    Arms.pose(Arms.right, 'pinch');
    Arms.pose(Arms.left, 'open');
  },
  camera() {
    const s = this.spot;
    return { pos: V3(s.x + 0.2, s.y + 0.2, s.z - 0.66), target: V3(s.x, s.y + 0.14, s.z + 0.05), fov: 42 };
  },
  react(pool) {
    const line = freshLine(pool);
    Sound.babble(line, this.c.persona.voice, TALK_SPEED);
    this.hold = 1.8;
    Focus.hint(`${this.c.name}: "${line}"`);
  },
  update(dt) {
    const c = Focus.cursor;
    this.hold -= dt;
    const talk = this.hold > 0;
    this.ring.material.opacity = this.stage === 'bandage' || this.stage === 'done' ? 0 : 0.6 + Math.sin(G.t * 5) * 0.3;
    Arms.reach(Arms.left, this.spot.clone().add(V3(0.085, -0.06, -0.035)), 0.05, 1.2);
    if (this.stage === 'swab') {
      const near = Math.hypot(c.u, c.v) < 0.03;
      this.pad.position.lerp(Focus.toWorld(c.u, c.v, c.down ? 0.003 : 0.02), 1 - Math.exp(-25 * dt));
      Arms.reach(Arms.right, this.pad.position.clone().add(V3(-0.012, -0.014, -0.022)), 0.05, -1.1);
      Focus.setStep(0);
      if (!talk) Focus.hint(c.down ? (near ? 'Rub, rub...' : 'Rub over the blue circle') : 'Hold the mouse on the blue circle and rub');
    } else if (this.stage === 'inject') {
      const aligned = Math.hypot(c.u, c.v) < 0.012;
      if (this.push > 0 || this.depth > 0.004) {
        Focus.cursor.u = 0;
        Focus.cursor.v = 0;
      }
      if (c.down && (aligned || this.depth > 0)) {
        this.depth = Math.min(0.011, this.depth + dt * 0.05);
        if (!this.ouch && this.depth > 0.004) {
          this.ouch = true;
          Sound.sfx.soft();
          this.react(LINES.fluOuch);
        }
        if (this.depth >= 0.011) this.push = Math.min(1, this.push + dt / 1.3);
      } else if (!c.down && this.push === 0) this.depth = Math.max(0, this.depth - dt * 0.06);
      this.syr.setPush(this.push);
      const off = this.depth > 0 ? -this.depth : c.down && aligned ? 0 : 0.02;
      const tip = Focus.toWorld(Focus.cursor.u, Focus.cursor.v, 0).addScaledVector(this.bodyDir, off);
      const g = this.syr.group;
      g.position.copy(tip);
      g.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(tip.clone().add(this.bodyDir), tip, UP));
      g.updateMatrixWorld(true);
      Arms.reach(Arms.right, g.localToWorld(V3(0, -0.009, 0.07)), 0.05, -1.25);
      Focus.setStep(1);
      if (!talk) Focus.hint(this.push > 0 ? (c.down ? 'Slowly press the plunger...' : 'Hold the mouse to keep pressing') : aligned ? 'Hold the mouse to give the shot' : 'Move the needle onto the blue circle');
      if (this.push >= 1 && !this.out) {
        this.out = true;
        const d0 = this.depth;
        tween(0.3, (k) => {
          const p = Focus.toWorld(0, 0, 0).addScaledVector(this.bodyDir, lerp(-d0, 0.05, k));
          g.position.copy(p);
        }, () => {
          g.visible = false;
          this.stage = 'bandage';
          Arms.pose(Arms.right, 'pinch');
        });
      }
    } else if (this.stage === 'bandage') {
      const b = this.bandage;
      b.visible = true;
      b.position.lerp(Focus.toWorld(c.u, c.v, 0.012), 1 - Math.exp(-25 * dt));
      Arms.reach(Arms.right, b.position.clone().add(V3(-0.008, -0.012, -0.02)), 0.05, -1.1);
      Focus.setStep(2);
      if (!talk) Focus.hint(Math.hypot(c.u, c.v) < 0.02 ? 'Click to stick on the bandage' : 'Bring the bandage to the spot');
    } else {
      Arms.reach(Arms.right, this.spot.clone().add(V3(-0.05, -0.08, -0.08)), 0.06, -0.8);
    }
  },
  onMove(du, dv) {
    if (this.stage !== 'swab' || !Focus.cursor.down) return;
    const c = Focus.cursor;
    if (Math.hypot(c.u, c.v) > 0.03) return;
    this.swab += Math.hypot(du, dv) * 10;
    if (this.swab - this.tick > 0.12) {
      this.tick = this.swab;
      Sound.sfx.paper();
    }
    if (!this.cold && this.swab > 0.35) {
      this.cold = true;
      this.react(LINES.fluSwab);
    }
    if (this.swab >= 1) {
      this.stage = 'inject';
      this.pad.visible = false;
      this.syr.group.visible = true;
      this.syr.cap.visible = false;
      Sound.sfx.pop();
      Arms.pose(Arms.right, 'pinch');
      Focus.cursor.u = 0.04;
      Focus.cursor.v = 0.03;
    }
  },
  onDown(btn) {
    if (btn !== 0 || this.stage !== 'bandage' || this.done) return;
    const c = Focus.cursor;
    if (Math.hypot(c.u, c.v) > 0.02) return;
    this.done = true;
    this.stage = 'done';
    const b = this.bandage;
    b.position.copy(Focus.toWorld(c.u, c.v, 0.0012));
    b.quaternion.identity();
    this.arm.attach(b);
    Sound.sfx.paper();
    Sound.sfx.sparkle();
    burstAt(this.spot.clone().add(V3(0, 0.03, -0.03)), 'sparkle', 4, 0.03);
    setTimeoutGame(0.3, () => this.react(LINES.fluAfter));
    Focus.setStep(3);
    setTimeoutGame(1.9, () => Focus.exit('ok'));
  },
  cancel() {
    if (this.stage !== 'swab') return;
    Focus.exit('cancel');
  },
  end(result) {
    scene.remove(this.pad, this.ring);
    if (!this.done) scene.remove(this.bandage);
    this.c.faceYaw = null;
    this.out = false;
    if (result === 'ok') {
      scene.remove(this.syr.group);
      this.it.given = true;
      this.it.obj = null;
    } else {
      this.syr.group.visible = true;
      this.syr.cap.visible = true;
      holdItem({ type: 'flu', syr: this.syr, obj: this.syr.group });
    }
  },
  after(result) {
    if (result === 'ok') afterFluShot(this.c, this.o);
    refreshOrderCard();
  },
};

// ---------- chore list, rewards and timing ----------
function choreList() {
  const out = [];
  if (CH.ship) out.push(CH.ship.opened ? `Restock the shelves (${CH.ship.items.length + (G.hand && G.hand.type === 'restock' ? 1 : 0)} left)` : 'Unpack the shipment (back shelves)');
  for (const t of W.tidy) if (t.messy) out.push(`Tidy the ${t.name} shelf`);
  if (!CH.bowlFull) out.push('Feed Biscuit (bowl by his bed)');
  return out;
}
function choreDone(text, xp) {
  G.dayStats.chores = (G.dayStats.chores || 0) + 1;
  Sound.sfx.happy();
  toast(`${text} ✓  +${xp} XP`);
  addXP(xp);
  refreshOrderCard();
}
function setupChores(scene_, hits) {
  W.shipSpot = new THREE.Vector3(-2.6, 0, -4.7);
  CH.shipHit = hitbox(scene_, 0.6, 0.5, 0.48, W.shipSpot.x, 0.25, W.shipSpot.z, 'ship');
  hits.push(CH.shipHit);
  setupPickupBags(hits);
  // startChoresDay() is called by main.js once NAMES and the other day-1 constants are
  // defined, so it can seed pickup bags without hitting a temporal-dead-zone ReferenceError.
}
// Build the 4 interactive pickup bags that sit on the Pick-up wall. They start hidden
// and are filled with waiting customer names in startChoresDay.
function setupPickupBags(hits) {
  if (!W.pickupShelf) return;
  // Top-row bins on the will-call wall: local x = -0.64, 0, 0.64; y = 0.22 + 3*0.44 = 1.54.
  // Use the top row (3 bins) plus one in the second row so there are 4 slots.
  const slots = [
    { x: -0.64, y: 1.54 },
    { x: 0.0, y: 1.54 },
    { x: 0.64, y: 1.54 },
    { x: 0.0, y: 1.1 },
  ];
  W.pickupSlots = slots.map((s, i) => {
    const g = new THREE.Group();
    g.position.set(s.x, s.y - 0.07, 0.03);
    g.visible = false;
    W.pickupShelf.add(g);
    // The paper bag itself.
    const bag = rbox(g, 0.18, 0.22, 0.09, 0.012, mat('#f8f4ea', { roughness: 0.95 }), 0, 0, 0);
    bag.castShadow = true;
    // A folded-over top flap.
    rbox(g, 0.19, 0.03, 0.095, 0.01, mat('#ece5d6', { roughness: 0.95 }), 0, 0.11, 0);
    // Name tag (canvas texture updated in startChoresDay).
    const tagTex = canvasTex(makePickupTag(''));
    const tag = new THREE.MeshStandardMaterial({ map: tagTex, roughness: 0.65 });
    const tagMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.055), tag);
    tagMesh.position.set(0, 0.04, 0.051);
    g.add(tagMesh);
    return { index: i, group: g, tagTex, slotPos: s };
  });
  // One wide hitbox sits in front of the whole wall so any part of it opens the pickup action.
  // World coords: the wall is at (6.82, 0, -0.35) rotated -pi/2, facing +X. The hit box
  // reaches out a little from the shelf so it's easy to hit when standing right in front.
  const hit = hitbox(sceneRef(), 0.5, 1.9, 2.0, 6.5, 1.0, -0.35, 'pickup');
  hits.push(hit);
}
function sceneRef() {
  // chores.js runs with main.js's scene already built; W.pickupShelf lives on it.
  return W.pickupShelf.parent;
}
function makePickupTag(name) {
  const c = makeCanvas(256, 96);
  const g = c.getContext('2d');
  g.fillStyle = '#fbf6e9';
  g.fillRect(0, 0, 256, 96);
  g.strokeStyle = '#a99b7f';
  g.lineWidth = 3;
  g.strokeRect(6, 6, 244, 84);
  g.fillStyle = '#5a6f88';
  g.font = `700 20px ${FONT}`;
  g.textAlign = 'center';
  g.fillText('Ready for pick-up', 128, 32);
  g.fillStyle = '#3a3d4a';
  g.font = `900 28px ${HAND}`;
  g.fillText(name || '—', 128, 64);
  return c;
}
function startChoresDay() {
  const meds = MEDS.map((_, i) => i).sort(() => Math.random() - 0.5);
  let made = 0;
  for (const i of meds) {
    if (made >= 3) break;
    if (makeGap(i, true)) made++;
  }
  CH.shipT = rand(40, 60);
  CH.messT = rand(60, 90);
  CH.bowlT = rand(140, 200);
  seedPickupBags();
}
function seedPickupBags() {
  if (!W.pickupSlots) return;
  const pool = typeof NAMES !== 'undefined' ? NAMES.filter((n) => !G.usedNames.has(n)) : [];
  G.pickupBags = [];
  const count = pool.length >= 3 ? 3 : pool.length;
  for (let i = 0; i < W.pickupSlots.length; i++) {
    const slot = W.pickupSlots[i];
    // The bag mesh may have ridden off with a customer last day; re-parent and reset.
    W.pickupShelf.attach(slot.group);
    slot.group.position.set(slot.slotPos.x, slot.slotPos.y - 0.07, 0.03);
    slot.group.rotation.set(0, 0, 0);
    slot.group.scale.set(1, 1, 1);
    if (i < count && pool.length) {
      const name = pool.splice(randInt(0, pool.length - 1), 1)[0];
      slot.group.visible = true;
      slot.tagTex.image = makePickupTag(name);
      slot.tagTex.needsUpdate = true;
      G.pickupBags.push({ name, slot, group: slot.group, fetched: false, customer: null });
    } else {
      slot.group.visible = false;
    }
  }
}
function updateChores(dt) {
  if (!CH.ship) {
    CH.shipT -= dt;
    if (CH.shipT <= 0) {
      if (!shipArrive()) CH.shipT = 60;
    }
  }
  CH.messT -= dt;
  if (CH.messT <= 0) {
    CH.messT = rand(80, 140);
    const clean = W.tidy.filter((t) => !t.messy);
    if (clean.length && W.tidy.length - clean.length < 2) makeMessy(pick(clean));
  }
  if (CH.bowlFull) {
    CH.bowlT -= dt;
    if (CH.bowlT <= 0) {
      CH.bowlFull = false;
      W.bowl.kibble.visible = false;
      toast('Biscuit\'s bowl is empty', 3);
      refreshOrderCard();
    }
  }
}
