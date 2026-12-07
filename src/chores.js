// ---------- things to do between customers, flu shots, and spare spots for bottles ----------
const CH = { ship: null, shipT: 45, messT: 150, bowlT: 150, bowlFull: true, staged: [], shipHit: null };

// ---------- spare spots on the tables (counting table 0-3 and 6-9, liquid table 4-5) ----------
// Anything you can carry (bottles, stock bottles, syrups, shop items, restock bottles, vaccines)
// can be set down on a free spot and picked up again later.
// is either hand holding something of this type?
function carrying(type) {
  return [G.hands.left, G.hands.right].some((h) => h && h.type === type);
}
const STAGE_PILL = [0, 1, 2, 3, 6, 7, 8, 9];
const STAGE_LIQ = [4, 5];
const STAGEABLE = new Set(['vial', 'stock', 'syrup', 'otc', 'restock', 'flu']);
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
function heldName(h) {
  if (h.type === 'vial') return bottleName(h.vial);
  if (h.type === 'stock') return `${MEDS[h.med].name} stock bottle`;
  if (h.type === 'restock') return h.flu ? 'box of flu vaccines' : `new ${MEDS[h.med].name} for the shelf`;
  if (h.type === 'syrup') return `${LIQUIDS[h.liq].name} syrup`;
  if (h.type === 'otc') return PRODUCTS[h.product][0];
  if (h.type === 'flu') return 'flu vaccine';
  return 'item';
}
async function act_stage(i) {
  const h = releaseHand();
  CH.staged[i] = h;
  h.obj.userData.baseScale = h.type === 'restock' && h.flu ? new THREE.Vector3(1, 1, 1) : null;
  const q = h.type === 'otc' ? qEuler(0, Math.PI / 2, 0) : h.type === 'vial' ? qEuler(0, Math.PI / 2, 0) : new THREE.Quaternion();
  await flyTo(h.obj, scene, W.stageSlots[i].clone(), q, 0.4, 0.06);
  Sound.sfx.place();
  refreshOrderCard();
}
const act_stageVial = act_stage;
function act_unstage(i) {
  const h = CH.staged[i];
  CH.staged[i] = null;
  Sound.sfx.pickup();
  holdItem(h);
  refreshOrderCard();
}
function stagePrompt(i) {
  const s = CH.staged[i], h = G.hand;
  if (s) return h ? { text: heldName(s) } : { text: `Pick up the ${heldName(s)}`, act: () => act_unstage(i) };
  if (h && STAGEABLE.has(h.type)) return { text: `Set the ${heldName(h)} down here`, act: () => act_stage(i) };
  return null;
}
function stageNear(range, text) {
  const i = freeStage(range);
  return i >= 0 ? { text, act: () => act_stage(i) } : { text: 'No spare spots. Use the basket or the rack' };
}
function stagedRestock() {
  return CH.staged.some((x) => x && x.type === 'restock');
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
  // medicine stock bottles, plus a carton of flu vaccines when the flu fridge is running low
  const items = meds.map((med, k) => {
    const flu = med === 'flu';
    const s = flu ? makeFluCarton() : makeStockBottle(med);
    const pos = V3(-0.15 + (k % 3) * 0.15, T, -0.08 + Math.floor(k / 3) * 0.16);
    s.group.position.copy(pos);
    s.group.scale.setScalar(0.9);
    g.add(s.group);
    return { med: flu ? -1 : med, flu, stock: s, pos };
  });
  return { group: g, flaps, halves, tape, slit, items, BH };
}
function makeFluCarton() {
  const g = new THREE.Group();
  const c = makeCanvas(256, 128);
  const x = c.getContext('2d');
  x.fillStyle = '#f6f9fc';
  x.fillRect(0, 0, 256, 128);
  x.fillStyle = '#3f7fd0';
  x.fillRect(0, 0, 256, 34);
  x.fillStyle = '#ffffff';
  x.font = `900 24px ${FONT}`;
  x.textAlign = 'center';
  x.fillText('FLU VACCINE', 128, 26);
  x.fillStyle = '#2b3c58';
  x.font = `800 22px ${FONT}`;
  x.fillText('5 × 0.5 mL', 128, 74);
  x.font = `700 16px ${FONT}`;
  x.fillText('keep refrigerated ❄', 128, 104);
  const side = new THREE.MeshStandardMaterial({ map: canvasTex(c), roughness: 0.6 });
  const plain = mat('#f6f9fc', { roughness: 0.6 });
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.07, 0.06), [plain, plain, plain, plain, side, side]);
  m.position.y = 0.035;
  m.castShadow = true;
  g.add(m);
  return { group: g };
}
function shipArrive() {
  const meds = shelfGaps().slice(0, CH.fluStock < 4 ? 5 : 6);
  if (CH.fluStock < 4) meds.push('flu');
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
  holdItem({ type: 'restock', med: it.med, flu: it.flu, stock: it.stock, obj: it.stock.group, boxItem: it });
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
  if (CH.ship && !CH.ship.items.length && !carrying('restock') && !stagedRestock()) finishShipment();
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
  return { text: `Take ${top.flu ? 'the flu vaccines' : MEDS[top.med].name} from the box (${s.items.length} left)`, act: act_takeRestock };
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
      // the cutting arm comes in from the far right so it never lies across the left hand
      Arms.reach(Arms.right, this.cutter.position.clone().add(V3(0.02, 0.02, 0.06)), 0.05, 0.6, V3(0.55, -0.42, 0.05));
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
    // steady the box from its left side so the right hand (cutter) never crosses over it
    Arms.reach(Arms.left, s.group.localToWorld(V3(-0.27, 0.16, 0.1)), 0.05, 1.3, V3(-0.5, -0.45, 0.05));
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
    if (result === 'ok') toast(this.s.items.some((x) => x.flu) ? 'Restock the shelves, and put the flu vaccines in the flu corner fridge' : 'Take each bottle to its shelf to restock it', 3.5);
    refreshOrderCard();
  },
};

// ---------- tidy shelves: products put back in the wrong section ----------
// A few boxes from one product section get swapped with boxes from the other section. Drag each
// out-of-place box back to a gap in its own section (the box sitting there swaps places).
function tidyPlace(it, slot) {
  // stand `it` in `slot`'s home spot (boxes have different heights, so keep it on the shelf)
  it.at = slot;
  it.mesh.position.copy(slot.home);
  it.mesh.position.y += (it.h - slot.h) / 2;
  it.mesh.quaternion.copy(slot.homeQuat);
}
function makeMessy(t) {
  const A = t.items.filter((x) => x.half === 0).sort(() => Math.random() - 0.5);
  const B = t.items.filter((x) => x.half === 1).sort(() => Math.random() - 0.5);
  const swaps = Math.min(A.length, B.length, Math.random() < 0.7 ? 2 : 1);
  for (const it of t.items) tidyPlace(it, it);
  for (let k = 0; k < swaps; k++) {
    tidyPlace(A[k], B[k]);
    tidyPlace(B[k], A[k]);
  }
  t.messy = true;
  CH.lastMess = t;
  toast(`Some boxes on the ${t.name} shelf got put back in the wrong spots`, 3.2);
  refreshOrderCard();
}
function tidyWrong(t) {
  return t.items.filter((x) => x.at && x.at !== x);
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
  steps: ['Spot the boxes that are in the wrong section', 'Drag each one back to where its own kind is'],
  keys: [['Mouse', 'point'], ['Hold + drag', 'move a box'], ['Q', 'step back']],
  sens: 0.0011,
  bounds: { u0: -0.88, u1: 0.88, v0: -0.6, v1: 0.6 },
  begin() {
    const t = this.target;
    this.done = false;
    this.drag = null;
    this.hover = null;
    this.center = V3(t.x, 0.72, t.z + t.side * 0.42);
    Focus.setPlane(this.center, V3(t.side, 0, 0), V3(0, -1, 0));
    Focus.cursor.u = 0;
    Focus.cursor.v = 0;
    Arms.pose(Arms.right, 'point');
    // a soft highlight that shows where a dragged box would go
    if (!this.glow) {
      this.glow = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.24), new THREE.MeshBasicMaterial({ color: '#7fd0a0', transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide }));
      this.glow.renderOrder = 5;
    }
    this.glow.visible = false;
    scene.add(this.glow);
  },
  camera() {
    const c = this.center;
    return { pos: c.clone().add(V3(0, 0.12, this.target.side * 0.95)), target: c.clone(), fov: 66 };
  },
  uvOfWorld(wp) {
    const d = wp.clone().sub(Focus.plane.origin);
    return { u: d.dot(Focus.plane.u), v: d.dot(Focus.plane.v) };
  },
  slotWorld(slot) {
    return slot.mesh.parent.localToWorld(slot.home.clone());
  },
  update(dt) {
    const c = Focus.cursor;
    const t = this.target;
    this.hover = null;
    if (!this.drag && !this.done) {
      let bd = 0.11;
      for (const it of t.items) {
        if (it.busy) continue;
        const p = this.uvOfWorld(it.mesh.getWorldPosition(new THREE.Vector3()));
        const d = Math.hypot(p.u - c.u, (p.v - c.v) * 0.7);
        if (d < bd) {
          bd = d;
          this.hover = it;
        }
      }
    }
    let tip;
    if (this.drag) {
      const it = this.drag;
      // the box comes off the shelf toward you and follows the cursor
      const parent = it.mesh.parent;
      const w = Focus.toWorld(c.u, c.v, 0.12);
      it.mesh.position.lerp(parent.worldToLocal(w), 1 - Math.exp(-20 * dt));
      // nearest spot to drop it
      let best = null, bd = 0.14;
      for (const s of t.items) {
        const p = this.uvOfWorld(this.slotWorld(s));
        const d = Math.hypot(p.u - c.u, (p.v - c.v) * 0.7);
        if (d < bd) {
          bd = d;
          best = s;
        }
      }
      this.dropSlot = best;
      this.glow.visible = !!best;
      if (best) {
        const sw = this.slotWorld(best);
        this.glow.position.copy(sw).add(V3(0, 0, t.side * 0.045));
        this.glow.rotation.y = t.side > 0 ? 0 : Math.PI;
        this.glow.material.color.set(best === it ? '#7fd0a0' : '#f2b880');
      }
      tip = it.mesh.getWorldPosition(new THREE.Vector3()).add(V3(0, it.h / 2 + 0.01, t.side * 0.02));
      Arms.pose(Arms.right, 'grip');
      Arms.reach(Arms.right, tip, 0.06, -0.4);
    } else {
      this.glow.visible = false;
      Arms.pose(Arms.right, 'point');
      Arms.touch(Arms.right, Focus.toWorld(c.u, c.v, 0.05), -0.5);
    }
    Arms.hide(Arms.left);
    const left = tidyWrong(t).length;
    Focus.setStep(this.drag ? 1 : 0);
    if (this.done) return Focus.hint('Neat and tidy ♡');
    if (this.drag) Focus.hint(this.dropSlot === this.drag ? 'Let go to put it back with its own kind' : `Move the ${PRODUCTS[this.drag.product][0]} to its own section`);
    else if (this.hover) Focus.hint(this.hover.at !== this.hover ? `${PRODUCTS[this.hover.product][0]} is in the wrong section · drag it back` : `${PRODUCTS[this.hover.product][0]} · already in the right place`);
    else Focus.hint(`${left} box${left === 1 ? ' is' : 'es are'} in the wrong section · find ${left === 1 ? 'it' : 'them'}`);
  },
  onDown(btn) {
    if (btn !== 0 || this.done || this.drag || !this.hover) return;
    const it = this.hover;
    if (it.at === it) {
      Sound.sfx.untick();
      return;
    }
    this.drag = it;
    it.from = it.at;
    Sound.sfx.shuffle();
  },
  onUp(btn) {
    if (btn !== 0 || !this.drag) return;
    const it = this.drag;
    const slot = this.dropSlot;
    this.drag = null;
    this.glow.visible = false;
    if (slot && slot === it) {
      // back home: whatever box was sitting there takes the spot this one came from
      const other = this.target.items.find((x) => x !== it && x.at === it);
      if (other) this.slide(other, it.from);
      this.slide(it, it);
      Sound.sfx.place();
    } else {
      if (slot) {
        Sound.sfx.untick();
        Focus.hint(`That spot is for ${PRODUCTS[slot.product][0]}`);
      }
      this.slide(it, it.from);
    }
  },
  slide(it, slot) {
    it.busy = true;
    const m = it.mesh;
    const p0 = m.position.clone(), q0 = m.quaternion.clone();
    const to = slot.home.clone();
    to.y += (it.h - slot.h) / 2;
    it.at = slot;
    tween(0.3, (k) => {
      m.position.lerpVectors(p0, to, k);
      m.quaternion.slerpQuaternions(q0, slot.homeQuat, k);
    }, () => {
      it.busy = false;
      this.check();
    }, easeOut);
  },
  check() {
    const t = this.target;
    if (this.done || tidyWrong(t).length || t.items.some((x) => x.busy)) return;
    this.done = true;
    t.messy = false;
    Sound.sfx.sparkle();
    burstAt(this.center.clone().add(V3(0, 0.2, t.side * 0.1)), 'sparkle', 6, 0.4);
    setTimeoutGame(0.9, () => Focus.exit('ok'));
  },
  cancel() {
    if (this.done || this.drag) return;
    Focus.exit('cancel');
  },
  end() {
    scene.remove(this.glow);
  },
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

// ---------- flu shots: a corner with a chair and a vaccine fridge ----------
// The customer walks over and sits down. You take a vaccine from the little fridge, then in the
// close-up: tear open the alcohol wipe, swab the arm, draw the dose from the vial into the
// syringe, give the shot, and put on a bandage.
const FLU_DOSE = 0.5; // mL
// put an index fingertip on a point, with the arm coming from a chosen (camera-space) shoulder
function fingerAt(arm, p, roll, from) {
  Arms.reach(arm, p, 0.16, roll, from);
  arm.root.updateMatrixWorld(true);
  const j2 = arm.hand.fingers[0][2];
  const tip = j2.localToWorld(j2.userData.tip.clone());
  arm.root.position.add(p.clone().sub(tip));
}
const FLU_CAP = 10;
CH.fluStock = 4;
function makeSyringe() {
  const g = new THREE.Group();
  const clear = new THREE.MeshPhysicalMaterial({ color: '#eef6fb', roughness: 0.05, transparent: true, opacity: 0.45, clearcoat: 1, depthWrite: false });
  const steel = mat('#d6dbe0', { metalness: 0.9, roughness: 0.25 });
  const zc = (parent, r1, r2, len, m, z0, seg = 20) => {
    const geo = new THREE.CylinderGeometry(r1, r2, len, seg);
    geo.rotateX(Math.PI / 2);
    return addMesh(parent, geo, m, 0, 0, z0 + len / 2, { cast: false });
  };
  // needle points toward -z; the plunger is at +z
  zc(g, 0.00045, 0.0005, 0.024, steel, 0, 8);
  zc(g, 0.0032, 0.0022, 0.008, mat('#7fbdf0', { roughness: 0.4 }), 0.022);
  const barrel = zc(g, 0.0058, 0.0058, 0.072, clear, 0.03, 24);
  barrel.renderOrder = 3;
  // printed marks every 0.1 mL (1 mL = 50 mm), the 0.5 mL line is longer and blue
  for (let i = 1; i <= 10; i++) {
    const big = i === 5;
    const m = addMesh(g, new THREE.BoxGeometry(big ? 0.0062 : 0.004, 0.0004, 0.0007), mat(big ? '#2f6fc0' : '#5a6a80'), big ? 0 : 0.001, 0.0059, 0.034 + i * 0.005, { cast: false });
    m.renderOrder = 4;
  }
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
  // ml in the barrel (0 to 1 mL)
  const setMl = (ml) => {
    const f = clamp(ml, 0, 1);
    liquid.visible = f > 0.004;
    liquid.scale.z = Math.max(0.0001, 0.05 * f);
    plunger.position.z = 0.034 + 0.05 * f;
  };
  setMl(0);
  return { group: g, cap, setMl, plunger };
}
// a little glass vaccine vial with a blue cap (stands on its base, cap up)
function makeFluVial() {
  const g = new THREE.Group();
  const glass = new THREE.MeshPhysicalMaterial({ color: '#f2f8fb', roughness: 0.05, transparent: true, opacity: 0.45, clearcoat: 1, depthWrite: false });
  addMesh(g, new THREE.CylinderGeometry(0.0115, 0.0115, 0.034, 20), glass, 0, 0.017, 0, { cast: false }).renderOrder = 2;
  const liq = addMesh(g, new THREE.CylinderGeometry(0.0105, 0.0105, 0.02, 18), mat('#d8ecfb', { roughness: 0.2 }), 0, 0.011, 0, { cast: false });
  addMesh(g, new THREE.CylinderGeometry(0.007, 0.0105, 0.006, 18), glass, 0, 0.037, 0, { cast: false });
  addMesh(g, new THREE.CylinderGeometry(0.0085, 0.0085, 0.007, 18), mat('#c9ccd1', { metalness: 0.8, roughness: 0.3 }), 0, 0.043, 0, { cast: false });
  addMesh(g, new THREE.CylinderGeometry(0.0072, 0.0072, 0.0025, 18), mat('#3f7fd0', { roughness: 0.4 }), 0, 0.0475, 0, { cast: false });
  addMesh(g, new THREE.CylinderGeometry(0.0118, 0.0118, 0.014, 20, 1, true), mat('#ffffff', { roughness: 0.7 }), 0, 0.017, 0, { cast: false });
  addMesh(g, new THREE.CylinderGeometry(0.0119, 0.0119, 0.004, 20, 1, true), mat('#3f7fd0', { roughness: 0.6 }), 0, 0.021, 0, { cast: false });
  return { group: g, liq };
}
// the foil alcohol-wipe packet: a body and a tear-off strip along its top edge
function makeWipePacket() {
  const g = new THREE.Group();
  const c = makeCanvas(128, 128);
  const x = c.getContext('2d');
  x.fillStyle = '#eef3f8';
  x.fillRect(0, 0, 128, 128);
  x.fillStyle = '#3f7fd0';
  x.fillRect(0, 84, 128, 16);
  x.fillStyle = '#2b3c58';
  x.font = `900 20px ${FONT}`;
  x.textAlign = 'center';
  x.fillText('ALCOHOL', 64, 48);
  x.fillText('PREP PAD', 64, 72);
  const body = addMesh(g, new THREE.PlaneGeometry(0.05, 0.04), new THREE.MeshStandardMaterial({ map: canvasTex(c), roughness: 0.4, metalness: 0.3, side: THREE.DoubleSide }), 0, -0.006, 0, { cast: false });
  const strip = new THREE.Group();
  strip.position.set(-0.025, 0.014, 0);
  g.add(strip);
  addMesh(strip, new THREE.PlaneGeometry(0.05, 0.012), new THREE.MeshStandardMaterial({ color: '#dfe7f0', roughness: 0.4, metalness: 0.3, side: THREE.DoubleSide }), 0.025, 0.0, 0, { cast: false });
  // a little zig-zag edge where it tears
  const notch = addMesh(g, new THREE.PlaneGeometry(0.05, 0.0016), new THREE.MeshBasicMaterial({ color: '#9fb0c4', side: THREE.DoubleSide }), 0, 0.008, 0.0002, { cast: false });
  const pad = addMesh(g, new THREE.PlaneGeometry(0.03, 0.03), mat('#fbfbfb', { roughness: 0.95, side: THREE.DoubleSide }), 0, -0.004, -0.0006, { cast: false });
  return { group: g, body, strip, notch, pad };
}
function refreshFluFridge() {
  if (W.fluVials) W.fluVials.forEach((v, i) => (v.visible = i < CH.fluStock));
}
function fluNeeded() {
  const o = G.order;
  return o ? o.items.find((x) => x.kind === 'flu' && !x.given && !x.obj) : null;
}
function act_takeFlu(it) {
  CH.fluStock--;
  refreshFluFridge();
  const v = makeFluVial();
  v.group.position.copy(W.fluFridgeFront);
  scene.add(v.group);
  it.obj = v.group;
  Sound.sfx.pickup();
  holdItem({ type: 'flu', fv: v, obj: v.group });
  toast(`Got a flu vaccine. Give it to ${G.order.patient} at the flu chair`);
  refreshOrderCard();
}
async function act_returnFlu() {
  const h = releaseHand();
  const o = G.order;
  const it = o && o.items.find((x) => x.obj === h.obj);
  if (it) it.obj = null;
  Sound.sfx.place();
  await flyTo(h.obj, scene, W.fluFridgeFront.clone(), new THREE.Quaternion(), 0.4, 0.06);
  scene.remove(h.obj);
  CH.fluStock++;
  refreshFluFridge();
  refreshOrderCard();
}
async function act_stockFluFridge() {
  const h = releaseHand();
  h.obj.userData.baseScale = null;
  Sound.sfx.place();
  await flyTo(h.obj, scene, W.fluFridgeFront.clone(), new THREE.Quaternion(), 0.45, 0.06);
  scene.remove(h.obj);
  const add = Math.min(5, FLU_CAP - CH.fluStock);
  CH.fluStock += add;
  refreshFluFridge();
  Sound.sfx.clink(0.6);
  toast(`Flu vaccines restocked (${CH.fluStock} in the fridge)`);
  if (CH.ship && !CH.ship.items.length && !carrying('restock') && !stagedRestock()) finishShipment();
  refreshOrderCard();
}
function fridgePrompt() {
  return { text: 'Cold storage · eye drops and insulin' };
}
function fluFridgePrompt() {
  const h = G.hand;
  if (h && h.type === 'restock' && h.flu) return CH.fluStock >= FLU_CAP ? { text: 'The flu fridge is full' } : { text: 'Put the flu vaccines in the fridge', act: act_stockFluFridge };
  if (h && h.type === 'flu') return { text: 'Put the flu vaccine back', act: act_returnFlu };
  const need = fluNeeded();
  if (need) {
    if (!CH.fluStock) return { text: 'Out of flu vaccine · a shipment will bring more' };
    if (h) return { text: 'Free your hands to take a flu vaccine' };
    return { text: 'Take a flu vaccine', act: () => act_takeFlu(need) };
  }
  return { text: `Flu vaccine fridge · ${CH.fluStock} dose${CH.fluStock === 1 ? '' : 's'} left` };
}
function act_giveFlu() {
  Focus.enter(FluView);
}

const FluView = {
  title: 'Give the flu shot',
  steps: [
    'Hold the mouse on the wipe packet\'s top strip and drag right to tear it open',
    'Hold the mouse on the blue circle and rub to clean the arm',
    'Hold the mouse and drag <b>down</b> to draw 0.5 mL from the vial, then let go',
    'Move the needle onto the circle, hold the mouse to put it in, then drag <b>up</b> to push the plunger',
    'Let go to take the needle out, then click to put on a bandage',
  ],
  keys: [['Mouse', 'move'], ['Hold + drag', 'tear / rub / draw / push'], ['Click', 'bandage'], ['Q', 'step back']],
  sens: 0.00024,
  bounds: { u0: -0.09, u1: 0.09, v0: -0.075, v1: 0.075 },
  begin() {
    const h = releaseHand();
    const c = G.customer, m = c.model;
    this.c = c;
    this.o = G.order;
    this.it = this.o.items.find((x) => x.kind === 'flu' && x.obj === h.obj);
    this.heldVial = h;
    this.stage = 'packet';
    this.tear = 0;
    this.swab = 0;
    this.ml = 0;
    this.settle = 0;
    this.depth = 0;
    this.push = 0;
    this.ouch = this.cold = this.done = this.out = false;
    this.v0 = undefined;
    this.needPress = false;
    this.hold = 0;
    this.tick = 0;
    this.drag = null;
    m.group.updateMatrixWorld(true);
    // the customer sits facing into the shop, so their right arm is the one toward you
    this.arm = m.arms[1];
    this.spot = this.arm.localToWorld(V3(0.064, -0.1, 0));
    if (!c.sleeveRolled) {
      c.sleeveRolled = true;
      c.sleeveMat = this.arm.children[1].material;
      this.arm.children[1].material = m.head.children[0].material;
    }
    Focus.setPlane(this.spot, V3(-1, 0, 0), V3(0, -1, 0));
    Focus.cursor.u = 0.05;
    Focus.cursor.v = -0.02;
    // direction out of the arm along the syringe: toward you, to the right and a little down,
    // so the syringe is seen from the side instead of end-on
    this.bodyDir = V3(-0.62, -0.12, -0.78).normalize();
    this.group = new THREE.Group();
    scene.add(this.group);
    // the wipe packet, held up in front of the arm
    this.packet = makeWipePacket();
    this.packet.group.position.copy(Focus.toWorld(0.04, -0.03, 0.05));
    this.packet.group.scale.setScalar(1.25);
    this.packet.group.rotation.y = Math.PI;
    this.group.add(this.packet.group);
    this.pad = this.packet.pad;
    this.ring = addMesh(this.group, new THREE.RingGeometry(0.0115, 0.0145, 32), new THREE.MeshBasicMaterial({ color: '#3f7fd0', transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide }), 0, 0, 0, { cast: false });
    this.ring.position.copy(Focus.toWorld(0, 0, 0.0015));
    this.ring.rotation.y = Math.PI;
    this.ring.renderOrder = 4;
    this.ring.visible = false;
    this.bandage = new THREE.Group();
    addMesh(this.bandage, new THREE.CircleGeometry(0.0115, 28), mat('#e8c49a', { roughness: 0.8 }), 0, 0, 0, { ry: Math.PI, cast: false });
    addMesh(this.bandage, new THREE.CircleGeometry(0.0055, 20), mat('#f6efe4', { roughness: 0.9 }), 0, 0, -0.0004, { ry: Math.PI, cast: false });
    this.bandage.visible = false;
    this.group.add(this.bandage);
    this.syr = makeSyringe();
    this.syr.group.scale.setScalar(1.4); // a little larger than life so the marks are readable
    this.syr.group.visible = false;
    this.group.add(this.syr.group);
    this.vial = h.fv;
    scene.attach(this.vial.group);
    this.vial.group.userData.baseScale = null;
    this.vial.group.scale.setScalar(1);
    this.vial.group.visible = false;
    Arms.pose(Arms.right, 'pinch');
    Arms.pose(Arms.left, 'pinch');
  },
  camera() {
    const s = this.spot;
    return { pos: V3(s.x + 0.02, s.y + 0.08, s.z - 0.56), target: V3(s.x + 0.005, s.y + 0.012, s.z), fov: 29 };
  },
  react(pool) {
    const line = freshLine(pool);
    Sound.babble(line, this.c.persona.voice, TALK_SPEED);
    this.hold = 1.8;
    Focus.hint(`${this.c.name}: "${line}"`);
  },
  showMl(on) {
    $('countTop').classList.toggle('hidden', !on);
    if (!on) return;
    $('countNum').textContent = this.ml.toFixed(2);
    $('countTarget').textContent = 'of 0.50 mL';
    const ok = Math.abs(this.ml - FLU_DOSE) <= 0.05;
    $('countNum').classList.toggle('ok', ok);
    $('countNum').classList.toggle('over', this.ml > FLU_DOSE + 0.05);
  },
  update(dt) {
    const c = Focus.cursor;
    this.hold -= dt;
    const talk = this.hold > 0;
    this.ring.material.opacity = 0.6 + Math.sin(G.t * 5) * 0.3;
    if (this.stage === 'packet') {
      // left hand holds the packet, right hand pinches the tear strip
      // fingertips only: the left hand holds the packet's bottom corner, the right one pinches the strip
      const pk = this.packet;
      fingerAt(Arms.left, pk.group.localToWorld(V3(-0.026, -0.022, 0.004)), 1.0, V3(-0.5, -0.4, 0.05));
      const pinch = this.drag ? pk.strip.localToWorld(V3(0.004, 0.003, 0.004)) : Focus.toWorld(c.u, c.v, 0.05);
      fingerAt(Arms.right, pinch, -1.0, V3(0.5, -0.5, 0.05));
      Focus.setStep(0);
      if (!talk) Focus.hint(this.drag ? 'Keep tearing to the right...' : this.overStrip() ? 'Hold the mouse and drag right to tear it open' : 'Grab the top strip of the wipe packet');
    } else if (this.stage === 'swab') {
      this.ring.visible = true;
      const near = Math.hypot(c.u, c.v) < 0.03;
      this.pad.position.lerp(this.group.worldToLocal(Focus.toWorld(c.u, c.v, c.down ? 0.003 : 0.02)), 1 - Math.exp(-25 * dt));
      fingerAt(Arms.right, this.pad.getWorldPosition(new THREE.Vector3()).add(V3(-0.004, 0.004, -0.004)), -1.0, V3(0.45, -0.55, 0.05));
      fingerAt(Arms.left, this.spot.clone().add(V3(0.035, -0.12, -0.045)), 1.1, V3(-0.5, -0.55, 0.05));
      Focus.setStep(1);
      if (!talk) Focus.hint(c.down ? (near ? 'Rub, rub...' : 'Rub over the blue circle') : 'Hold the mouse on the blue circle and rub');
    } else if (this.stage === 'draw') {
      // vial upside down in the left hand, needle up into it; the right hand pulls the plunger
      // held up off to the right of the arm, so neither hand hides the marks on the barrel
      const top = Focus.toWorld(0.055, -0.055, 0.1);
      this.vial.group.position.copy(top);
      this.vial.group.rotation.set(Math.PI, 0, 0);
      const g = this.syr.group;
      g.position.copy(top).add(V3(0, -0.044, 0));
      g.rotation.set(Math.PI / 2, 0, 0);
      this.syr.setMl(this.ml);
      this.vial.liq.scale.y = Math.max(0.05, 1 - this.ml * 0.8);
      g.updateMatrixWorld(true);
      fingerAt(Arms.left, this.vial.group.localToWorld(V3(0.012, 0.022, -0.004)), 1.2, V3(-0.55, -0.25, 0.1));
      fingerAt(Arms.right, this.syr.plunger.localToWorld(V3(0.004, -0.009, 0.077)), -1.3, V3(0.45, -0.6, 0.05));
      if (!c.down && this.ml > 0.02) {
        const ok = Math.abs(this.ml - FLU_DOSE) <= 0.05;
        this.settle = ok ? this.settle + dt : 0;
        if (this.settle > 0.5) this.toInject();
        if (!talk) Focus.hint(ok ? 'Perfect dose ✓' : this.ml > FLU_DOSE ? 'A little too much. Hold the mouse and drag up to push some back' : 'Not quite 0.5 mL yet. Hold the mouse and drag down');
      } else if (!talk) Focus.hint(this.needPress ? 'Let go of the mouse, then hold it again and drag down' : c.down ? `Drawing... ${this.ml.toFixed(2)} mL` : 'Hold the mouse and drag down to pull the plunger');
      Focus.setStep(2);
      this.showMl(true);
    } else if (this.stage === 'inject') {
      this.ring.visible = true;
      // While hovering, the needle tip floats 2 cm in front of the skin *along the line of sight*,
      // so on screen it sits exactly where you point. "On the circle" means the tip's on-screen
      // position is inside the ring as drawn (its outer edge, plus a little slack).
      const skin = Focus.toWorld(c.u, c.v, 0);
      const camPos = Focus.camera.getWorldPosition(new THREE.Vector3());
      const hover = skin.clone().add(camPos.clone().sub(skin).normalize().multiplyScalar(0.02));
      const ringC = this.ring.getWorldPosition(new THREE.Vector3());
      const ringR = ringC.clone().add(Focus.plane.u.clone().multiplyScalar(0.0145 * 1.25));
      const sTip = hover.clone().project(Focus.camera), sC = ringC.clone().project(Focus.camera), sR = ringR.clone().project(Focus.camera);
      const aligned = Math.hypot(sTip.x - sC.x, (sTip.y - sC.y) * (innerHeight / innerWidth)) <= Math.abs(sR.x - sC.x);
      const inArm = this.depth > 0 || (c.down && aligned);
      // holding the mouse pushes the needle in; once it's in, dragging up presses the plunger
      if (c.down && (aligned || this.depth > 0)) {
        this.depth = Math.min(0.011, this.depth + dt * 0.04);
        if (this.depth >= 0.011 && this.v0 === undefined) this.v0 = c.v;
        if (this.v0 !== undefined) this.push = Math.max(this.push, clamp((this.v0 - c.v) / 0.05, 0, 1));
        if (!this.ouch && this.depth > 0.004) {
          this.ouch = true;
          Sound.sfx.soft();
          this.react(LINES.fluOuch);
        }
      } else if (!c.down && this.push === 0) this.depth = Math.max(0, this.depth - dt * 0.06);
      if (!c.down && this.push >= 1 && !this.out) this.withdraw();
      this.syr.setMl(FLU_DOSE * (1 - this.push));
      // once it goes in, the needle snaps to the middle of the circle
      const tip = inArm ? Focus.toWorld(0, 0, 0).addScaledVector(this.bodyDir, -this.depth) : hover;
      const g = this.syr.group;
      if (!this.out) {
        g.position.copy(tip);
        g.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(tip.clone().add(this.bodyDir), tip, UP));
      }
      g.updateMatrixWorld(true);
      // fingertips on the barrel near the flange, the hand below it, so the syringe stays visible
      fingerAt(Arms.right, g.localToWorld(V3(0.0, -0.007, 0.088)), -1.6, V3(0.5, -0.65, 0.0));
      fingerAt(Arms.left, this.spot.clone().add(V3(0.035, -0.12, -0.045)), 1.1, V3(-0.5, -0.55, 0.05));
      Focus.setStep(3);
      if (!talk) {
        if (this.push >= 1) Focus.hint('All in! Let go of the mouse to take the needle out');
        else if (this.depth >= 0.011) Focus.hint(this.push > 0 ? 'Keep dragging up, slow and steady...' : 'Needle\'s in. Drag up to push the plunger');
        else Focus.hint(aligned || this.depth > 0 ? 'Hold the mouse to put the needle in' : 'Move the needle onto the blue circle');
      }
      this.showMl(false);
    } else if (this.stage === 'bandage') {
      this.ring.visible = false;
      const b = this.bandage;
      b.visible = true;
      b.position.lerp(this.group.worldToLocal(Focus.toWorld(c.u, c.v, 0.012)), 1 - Math.exp(-25 * dt));
      fingerAt(Arms.right, b.getWorldPosition(new THREE.Vector3()).add(V3(-0.009, 0.004, -0.003)), -1.0, V3(0.45, -0.6, 0.05));
      fingerAt(Arms.left, this.spot.clone().add(V3(0.035, -0.12, -0.045)), 1.1, V3(-0.5, -0.55, 0.05));
      Focus.setStep(4);
      if (!talk) Focus.hint(Math.hypot(c.u, c.v) < 0.02 ? 'Click to stick on the bandage' : 'Bring the bandage to the spot');
    } else {
      Arms.reach(Arms.right, this.spot.clone().add(V3(-0.05, -0.08, -0.08)), 0.06, -0.8);
      Arms.hide(Arms.left);
    }
  },
  overStrip() {
    // the strip runs along the top of the packet; it can be grabbed anywhere on its left half
    const g = this.packet.group;
    return screenHit(Focus.toWorld(Focus.cursor.u, Focus.cursor.v, 0), [[-0.03, 0.002], [0.006, 0.002], [-0.03, 0.026], [0.006, 0.026]].map(([x, y]) => g.localToWorld(V3(x, y, 0))));
  },
  toInject() {
    this.stage = 'inject';
    Sound.sfx.pop();
    // set the vial down out of view, the needle comes out of it
    this.vial.group.visible = false;
    Arms.pose(Arms.right, 'pinch');
    Arms.pose(Arms.left, 'open');
    Focus.cursor.u = 0.045;
    Focus.cursor.v = 0.03;
  },
  withdraw() {
    this.out = true;
    const g = this.syr.group;
    const p0 = g.position.clone();
    tween(0.3, (k) => g.position.copy(p0).addScaledVector(this.bodyDir, k * 0.06), () => {
      g.visible = false;
      this.stage = 'bandage';
      Arms.pose(Arms.right, 'pinch');
      this.react(LINES.fluAfter);
    });
  },
  onMove(du, dv) {
    const c = Focus.cursor;
    if (!c.down) return;
    if (this.stage === 'packet' && this.drag) {
      this.tear = clamp(this.tear + du / 0.045, 0, 1);
      this.packet.strip.rotation.z = this.tear * 0.9;
      this.packet.strip.position.y = 0.014 + this.tear * 0.006;
      if (this.tear - this.tick > 0.15) {
        this.tick = this.tear;
        Sound.sfx.tape();
      }
      if (this.tear >= 1) this.opened();
    } else if (this.stage === 'swab') {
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
        this.stage = 'draw';
        this.pad.visible = false;
        this.ring.visible = false;
        this.syr.group.visible = true;
        this.syr.cap.visible = false;
        this.vial.group.visible = true;
        Sound.sfx.pop();
        Arms.pose(Arms.right, 'grip');
        Arms.pose(Arms.left, 'grip');
        Focus.cursor.u = 0;
        Focus.cursor.v = -0.06;
        this.needPress = c.down; // start the draw with a fresh press, not the end of the rubbing
      }
    } else if (this.stage === 'draw') {
      // dragging down pulls the plunger (fills), dragging up pushes it back
      if (this.needPress) return;
      this.ml = clamp(this.ml + dv * 7.5, 0, 1);
      this.settle = 0;
      if (Math.random() < 0.2) Sound.sfx.pour(0.15);
    }
  },
  opened() {
    this.stage = 'swab';
    this.drag = null;
    this.tick = 0;
    Sound.sfx.paper();
    const st = this.packet.strip;
    const p0 = st.position.clone();
    tween(0.4, (k) => {
      st.position.set(p0.x - k * 0.03, p0.y + k * 0.05, p0.z);
      st.rotation.z -= 0.08;
    }, () => (st.visible = false));
    // the pad comes out and the empty packet drops away
    this.group.attach(this.pad);
    const body = this.packet.body;
    tween(0.4, (k) => (body.position.y = -0.006 - k * 0.08), () => (this.packet.group.visible = false), easeIn);
    this.ring.visible = true;
    Arms.pose(Arms.right, 'pinch');
    Focus.cursor.u = 0.05;
    Focus.cursor.v = 0.04;
  },
  onDown(btn) {
    if (btn !== 0 || this.done) return;
    const c = Focus.cursor;
    if (this.stage === 'packet') {
      if (this.overStrip()) {
        this.drag = { u0: c.u };
        Sound.sfx.paper();
      }
      return;
    }
    if (this.stage !== 'bandage') return;
    if (Math.hypot(c.u, c.v) > 0.02) return;
    this.done = true;
    this.stage = 'done';
    const b = this.bandage;
    b.position.copy(this.group.worldToLocal(Focus.toWorld(c.u, c.v, 0.0012)));
    this.arm.attach(b);
    Sound.sfx.paper();
    Sound.sfx.sparkle();
    burstAt(this.spot.clone().add(V3(0, 0.03, -0.03)), 'sparkle', 4, 0.03);
    Focus.setStep(5);
    setTimeoutGame(1.6, () => Focus.exit('ok'));
  },
  onUp(btn) {
    if (btn !== 0) return;
    this.needPress = false;
    if (this.stage === 'packet' && this.drag && this.tear < 1) {
      this.drag = null;
      const r = this.packet.strip.rotation.z;
      tween(0.15, (k) => (this.packet.strip.rotation.z = r * (1 - k)), null, easeOut);
      this.tear = 0;
    }
  },
  cancel() {
    if (this.stage !== 'packet' && this.stage !== 'swab') return;
    Focus.exit('cancel');
  },
  end(result) {
    scene.remove(this.group);
    $('countTop').classList.add('hidden');
    if (result === 'ok') {
      scene.remove(this.vial.group);
      this.it.given = true;
      this.it.obj = null;
    } else {
      this.vial.group.visible = true;
      holdItem(this.heldVial);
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
  if (CH.ship) out.push(CH.ship.opened ? `Restock the shelves (${CH.ship.items.length + (G.hands.left && G.hands.left.type === 'restock' ? 1 : 0) + (G.hands.right && G.hands.right.type === 'restock' ? 1 : 0)} left)` : 'Unpack the shipment (back shelves)');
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
  // startChoresDay() is called by main.js once NAMES and the other day-1 constants are
  // defined, so it can seed pickup bags without hitting a temporal-dead-zone ReferenceError.
}
// ---------- will-call pick-up wall: bags filed by last name in lettered bins ----------
const BIN_SURNAMES = {
  A: ['Abbott', 'Ames', 'Archer'], B: ['Baker', 'Bell', 'Brooks', 'Bishop'], C: ['Carter', 'Chen', 'Cole'], D: ['Diaz', 'Dunn', 'Doyle'],
  E: ['Ellis', 'Evans', 'Eaton'], F: ['Fox', 'Ford', 'Finch'], G: ['Gray', 'Green', 'Gupta'], H: ['Hayes', 'Hill', 'Holt'],
  I: ['Ito', 'Irwin'], J: ['James', 'Jules'], K: ['Kim', 'Knox', 'Kerr'], L: ['Lane', 'Lowe', 'Lee'], M: ['Moss', 'Miller', 'Mehta'],
  N: ['Nash', 'Noor', 'Nolan'], O: ['Ortiz', 'Oakes', 'Olsen'], P: ['Park', 'Price', 'Pike'], Q: ['Quinn'], R: ['Reyes', 'Ross', 'Reed'],
  S: ['Shaw', 'Stone', 'Silva', 'Sato'], T: ['Tate', 'Torres', 'Tran'], U: ['Underwood'], V: ['Vance', 'Vega'], W: ['Wells', 'Wu', 'Ward'],
  X: ['Xu'], Y: ['Young', 'Yates'], Z: ['Zhang', 'Zane'],
};
// "Mrs. Willow" is filed under Willow, "Grandpa Theo" under Theo
function fileName(name) {
  const w = name.replace(/[^A-Za-z ]/g, ' ').trim().split(/\s+/);
  return w[w.length - 1] || name;
}
function binIndexFor(name) {
  const ch = fileName(name)[0].toUpperCase();
  const i = W.bins.findIndex((b) => {
    if (b.letters.length === 1) return b.letters === ch;
    const [a, z] = b.letters.split('-');
    return a && z && ch >= a && ch <= z;
  });
  return i >= 0 ? i : W.bins.length - 1;
}
function binLetters(i) {
  const L = W.bins[i].letters;
  if (L.length === 1) return L === 'Ø' ? [] : [L];
  const out = [];
  for (let c = L.charCodeAt(0); c <= L.charCodeAt(2); c++) out.push(String.fromCharCode(c));
  return out;
}
function makePickupTag(name) {
  const c = makeCanvas(256, 112);
  const g = c.getContext('2d');
  g.fillStyle = '#fbf6e9';
  g.fillRect(0, 0, 256, 112);
  g.strokeStyle = '#a99b7f';
  g.lineWidth = 4;
  g.strokeRect(6, 6, 244, 100);
  g.fillStyle = '#5a6f88';
  g.font = `800 18px ${FONT}`;
  g.textAlign = 'center';
  g.fillText('READY FOR PICK-UP', 128, 32);
  g.fillStyle = '#2b2f3a';
  let size = 40;
  g.font = `400 ${size}px ${HAND}`;
  while (g.measureText(name).width > 230 && size > 22) g.font = `400 ${(size -= 2)}px ${HAND}`;
  g.fillText(name || '—', 128, 82);
  return c;
}
const BAG_M = () => mat('#f8f4ea', { roughness: 0.95 });
// one paper bag with a name tag, in bin-local space (bag stands on the bin floor)
function makeWillCallBag(name) {
  const g = new THREE.Group();
  const bh = rand(0.21, 0.27), bw = rand(0.12, 0.14);
  const body = rbox(g, bw, bh, 0.09, 0.01, BAG_M(), 0, bh / 2, 0);
  body.castShadow = true;
  rbox(g, bw + 0.008, 0.03, 0.095, 0.01, mat('#ece5d6', { roughness: 0.95 }), 0, bh - 0.01, 0);
  const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.115, 0.05), new THREE.MeshStandardMaterial({ map: canvasTex(makePickupTag(name)), roughness: 0.65 }));
  tag.position.set(0, bh - 0.075, 0.047);
  g.add(tag);
  g.rotation.z = rand(-0.04, 0.04);
  g.userData.h = bh;
  return g;
}
// Each morning: a few real bags (people who will come in today) plus other customers' bags,
// all filed in the bin that matches their last name.
function seedPickupBags() {
  if (!W.bins) return;
  for (const b of W.bins) {
    for (const ch of [...b.contents.children]) b.contents.remove(ch);
    b.bags = [];
  }
  const pool = typeof NAMES !== 'undefined' ? NAMES.filter((n) => !G.usedNames.has(n)) : [];
  G.pickupBags = [];
  const real = [];
  for (let k = 0; k < 3 && pool.length; k++) real.push(pool.splice(randInt(0, pool.length - 1), 1)[0]);
  const fill = {};
  for (const name of real) (fill[binIndexFor(name)] ||= []).push({ name, real: true });
  W.bins.forEach((b, i) => {
    const list = fill[i] || [];
    const letters = binLetters(i);
    // other people's bags, so you have to read the tags; a real bag always has company
    let n = list.length ? randInt(1, 2) : randInt(0, 2);
    n = Math.min(n, 4 - list.length);
    for (let k = 0; k < n; k++) {
      if (!letters.length) {
        list.push({ name: pick(['Hold · Returns', 'Staff order', 'Delivery bin']), real: false });
        continue;
      }
      const L = pick(letters);
      const sur = pick(BIN_SURNAMES[L] || ['Smith']);
      const nm = `${String.fromCharCode(65 + randInt(0, 25))}. ${sur}`;
      if (!list.some((x) => x.name === nm)) list.push({ name: nm, real: false });
    }
    list.sort(() => Math.random() - 0.5);
    list.forEach((e, k) => {
      const bag = makeWillCallBag(e.name);
      const x = -0.2 + k * 0.135 + (0.2 - (list.length - 1) * 0.0675);
      bag.position.set(x, 0, 0);
      b.contents.add(bag);
      const entry = { name: e.name, real: e.real, group: bag, bin: i, home: bag.position.clone() };
      b.bags.push(entry);
      if (e.real) G.pickupBags.push({ name: e.name, group: bag, bin: i, fetched: false, customer: null, entry });
    });
  });
}
function binPrompt(i) {
  const b = W.bins[i];
  const o = G.order;
  const label = b.letters === 'Ø' ? 'other' : b.letters;
  if (o && o.pickup && !o.pickup.fetched) {
    if (G.hand) return { text: 'Free your hands to grab a bag' };
    return { text: `Look in the ${label} bin`, act: () => {
      BinView.bin = i;
      Focus.enter(BinView);
    } };
  }
  if (o && o.pickup && carrying('pickup')) return { text: `Bring the bag to ${o.patient} at the counter` };
  return { text: `Pick-up bin · ${label}${b.bags && b.bags.length ? ` (${b.bags.length} bag${b.bags.length > 1 ? 's' : ''})` : ''}` };
}

// Close-up of one bin: read the tags, reach in and take the right bag.
const BIN_SHOULDER = new THREE.Vector3(0.36, -0.55, 0.05);
const BinView = {
  title: 'Find the bag',
  steps: ['Read the name tags', 'Click the right bag to take it'],
  keys: [['Mouse', 'reach'], ['Click', 'take the bag'], ['Q', 'step back']],
  sens: 0.00045,
  bounds: { u0: -0.3, u1: 0.3, v0: -0.08, v1: 0.15 },
  begin() {
    const b = W.bins[this.bin];
    this.b = b;
    this.o = G.order;
    this.done = false;
    this.hover = null;
    this.t = 0;
    W.pickupShelf.updateMatrixWorld(true);
    // plane across the front of the bin at tag height, u to the right, v downward
    const ctr = W.pickupShelf.localToWorld(V3(b.x, b.y - 0.19 + 0.14, 0.1));
    const ux = W.pickupShelf.localToWorld(V3(b.x + 1, b.y, 0.1)).sub(W.pickupShelf.localToWorld(V3(b.x, b.y, 0.1)));
    Focus.setPlane(ctr, ux, V3(0, -1, 0));
    this.ctr = ctr;
    this.out = W.pickupShelf.localToWorld(V3(b.x, b.y, 1)).sub(W.pickupShelf.localToWorld(V3(b.x, b.y, 0))).normalize();
    Focus.cursor.u = 0;
    Focus.cursor.v = 0.02;
    Arms.pose(Arms.right, 'open');
    Arms.hide(Arms.left);
    const real = b.bags.some((x) => x.name === this.o.patient);
    this.tagged = real;
  },
  camera() {
    const c = this.ctr;
    const p = c.clone().addScaledVector(this.out, 0.62).add(V3(0, 0.12, 0));
    return { pos: p, target: c.clone().add(V3(0, -0.02, 0)), fov: 44 };
  },
  bagUV(e) {
    const w = e.group.getWorldPosition(new THREE.Vector3()).add(V3(0, e.group.userData.h - 0.075, 0)).sub(Focus.plane.origin);
    return { u: w.dot(Focus.plane.u), v: w.dot(Focus.plane.v) };
  },
  update(dt) {
    this.t += dt;
    const c = Focus.cursor;
    let best = null, bd = 0.075;
    if (!this.done) for (const e of this.b.bags) {
      const p = this.bagUV(e);
      const d = Math.abs(p.u - c.u) + Math.max(0, Math.abs(p.v - c.v) - 0.04);
      if (d < bd) {
        bd = d;
        best = e;
      }
    }
    this.hover = best;
    for (const e of this.b.bags) {
      if (e.grabbed) continue;
      const lift = e === best ? 0.012 : 0;
      e.group.position.y = smooth(e.group.position.y, e.home.y + lift, 12, dt);
      e.group.position.z = smooth(e.group.position.z, e.home.z + (e === best ? 0.02 : 0), 12, dt);
    }
    if (!this.done) {
      // the hand hovers over the top of the bag (above its tag) and the arm comes in from the
      // upper right, so the name tags stay readable
      if (best) Arms.reach(Arms.right, best.group.localToWorld(V3(0.05, best.group.userData.h + 0.005, 0.03)), 0.05, -0.5, BIN_SHOULDER);
      else Arms.hide(Arms.right);
    }
    Focus.setStep(best ? 1 : 0);
    if (this.done) return;
    if (!this.b.bags.length) Focus.hint(`This bin is empty. ${this.o.patient} is filed under "${fileName(this.o.patient)}"`);
    else Focus.hint(best ? `Take ${best.name}'s bag` : `Looking for ${this.o.patient} (filed under ${fileName(this.o.patient)[0].toUpperCase()})`);
  },
  onDown(btn) {
    if (btn !== 0 || this.done || !this.hover) return;
    const e = this.hover;
    if (e.name !== this.o.patient) {
      Sound.sfx.untick();
      this.o.mistakes++;
      Focus.hint(`That one is for ${e.name}. Look for ${this.o.patient}`);
      e.group.rotation.z = 0.08;
      tween(0.3, (k) => (e.group.rotation.z = 0.08 * (1 - k)), null, easeOut);
      return;
    }
    this.done = true;
    e.grabbed = true;
    Arms.pose(Arms.right, 'grip');
    Sound.sfx.paper();
    const g = e.group;
    const p0 = g.position.clone();
    tween(0.35, (k) => {
      g.position.set(p0.x, p0.y + k * 0.06, p0.z + k * 0.18);
      Arms.reach(Arms.right, g.localToWorld(V3(0.05, g.userData.h + 0.005, 0.03)), 0.05, -0.5, BIN_SHOULDER);
    }, () => {
      Sound.sfx.pickup();
      setTimeoutGame(0.15, () => Focus.exit('ok'));
    }, easeOut);
  },
  cancel() {
    if (this.done) return;
    Focus.exit('cancel');
  },
  end(result) {
    for (const e of this.b.bags) e.group.position.copy(e.home);
    if (result === 'ok') {
      const bag = this.o.pickup;
      const e = this.b.bags.find((x) => x.name === this.o.patient);
      this.b.bags = this.b.bags.filter((x) => x !== e);
      bag.fetched = true;
      bag.group.userData.baseScale = new THREE.Vector3(1, 1, 1);
      holdItem({ type: 'pickup', bag, obj: bag.group });
    }
  },
  after(result) {
    if (result === 'ok') toast(`Got ${this.o.patient}'s bag ✓ Bring it to the counter`);
    refreshOrderCard();
  },
};
function startChoresDay() {
  const meds = MEDS.map((_, i) => i).sort(() => Math.random() - 0.5);
  let made = 0;
  for (const i of meds) {
    if (made >= 3) break;
    if (makeGap(i, true)) made++;
  }
  CH.shipT = rand(40, 60);
  CH.messT = rand(120, 180);
  CH.bowlT = rand(140, 200);
  seedPickupBags();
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
    CH.messT = rand(170, 260);
    // never the same shelf twice in a row, and the busy Vitamins shelf comes up less often
    const clean = W.tidy.filter((t) => !t.messy && t !== CH.lastMess);
    if (clean.length && W.tidy.every((t) => !t.messy)) {
      const wts = clean.map((t) => (t.name === 'Vitamins' ? 0.35 : 1));
      let r = Math.random() * wts.reduce((a, b) => a + b, 0);
      let k = 0;
      while (k < clean.length - 1 && (r -= wts[k]) > 0) k++;
      makeMessy(clean[k]);
    }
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
