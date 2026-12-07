// ---------- more close-up views: bagging, warning stickers, liquids, the phone ----------
const BAG_SLOTS = [[-0.045, 0.014], [0.045, -0.012], [0.0, 0.02], [-0.02, -0.022]];
const BagView = {
  title: 'Bag it up',
  steps: ['Drop each item from the basket into the bag', 'Hold the mouse and drag down to fold the top', 'Click to staple on the receipt'],
  keys: [['Mouse', 'move'], ['Click', 'drop / staple'], ['Hold + drag down', 'fold'], ['Q', 'step back']],
  sens: 0.0003,
  bounds: { u0: -0.2, u1: 0.2, v0: -0.11, v1: 0.12 },
  begin() {
    this.order = G.order;
    this.queue = G.basket.slice();
    this.inBag = [];
    this.cur = null;
    this.stage = 'drop';
    this.fold = 0;
    this.done = false;
    this.base = V3(-0.2, 1.042, 1.5);
    this.bag = makeBag(this.order);
    this.bag.group.position.copy(this.base);
    scene.add(this.bag.group);
    this.bag.flap.rotation.x = -0.35;
    Focus.setPlane(this.base.clone().add(V3(0, 0.36, 0)), V3(-1, 0, 0), V3(0, 0, -1));
    Focus.cursor.u = 0.12;
    Focus.cursor.v = 0.06;
    Arms.pose(Arms.right, 'grip');
    Arms.pose(Arms.left, 'open');
    this.next();
  },
  next() {
    this.cur = this.queue.shift() || null;
    if (!this.cur) return;
    this.cur.obj.userData.baseScale = null;
    scene.attach(this.cur.obj);
    Sound.sfx.pickup();
  },
  camera() {
    const b = this.base;
    return { pos: V3(b.x - 0.12, b.y + 0.84, b.z - 0.8), target: V3(b.x - 0.12, b.y + 0.13, b.z), fov: 40 };
  },
  update(dt) {
    const c = Focus.cursor;
    const b = this.bag;
    if (this.stage === 'drop' && this.cur) {
      const o = this.cur.obj;
      const p = Focus.toWorld(c.u, c.v, 0);
      o.position.lerp(p.add(V3(0, -0.05, 0)), 1 - Math.exp(-14 * dt));
      o.quaternion.slerp(qEuler(0.1, Math.PI, 0), 1 - Math.exp(-10 * dt));
      const half = this.cur.it.kind === 'otc' ? 0.06 : VIAL_R + 0.012;
      Arms.reach(Arms.right, o.position.clone().add(V3(-half, 0.06, 0)), 0.05, -1.45);
      const over = Math.abs(c.u) < 0.06 && Math.abs(c.v) < 0.035;
      Focus.setStep(0);
      const left = this.queue.length;
      Focus.hint(over ? 'Click to let go' : `Hold the ${itemName(this.cur.it)} over the open bag${left ? ` (${left} more after this)` : ''}`);
    } else if (this.stage === 'fold' || this.stage === 'staple') {
      b.flap.rotation.x = lerp(-0.35, -Math.PI + 0.15, easeInOut(this.fold));
      const tip = b.group.localToWorld(V3(-0.04, b.H + 0.03, -0.02 + Math.cos(this.fold * Math.PI) * 0.05));
      Arms.reach(Arms.right, tip, 0.08, -0.5);
      Focus.setStep(this.stage === 'fold' ? 1 : 2);
      Focus.hint(this.stage === 'fold' ? (c.down ? 'Fold it over...' : 'Hold the mouse button and drag down') : 'Click to staple the receipt on');
    }
    Arms.reach(Arms.left, b.group.localToWorld(V3(0.112, 0.17, -0.02)), 0.05, 1.45);
  },
  onDown(btn) {
    if (btn !== 0) return;
    const c = Focus.cursor;
    if (this.stage === 'drop' && this.cur && Math.abs(c.u) < 0.06 && Math.abs(c.v) < 0.035) {
      this.stage = 'falling';
      Arms.pose(Arms.right, 'open');
      const entry = this.cur;
      const o = entry.obj;
      const s = BAG_SLOTS[this.inBag.length % BAG_SLOTS.length];
      const from = o.position.clone();
      const to = this.bag.group.localToWorld(V3(s[0], 0.005, s[1]));
      tween(0.35, (k) => o.position.lerpVectors(from, to, k), () => {
        this.bag.group.attach(o);
        this.inBag.push(entry);
        Sound.sfx.paper();
        Sound.sfx.place();
        this.next();
        if (this.cur) {
          this.stage = 'drop';
          Arms.pose(Arms.right, 'grip');
        } else {
          this.stage = 'fold';
          Arms.pose(Arms.right, 'pinch');
        }
      }, easeIn);
    } else if (this.stage === 'staple' && !this.done) {
      this.done = true;
      this.bag.receipt.visible = true;
      this.bag.staple.visible = true;
      Sound.sfx.lid();
      Sound.sfx.cap();
      Focus.setStep(3);
      Focus.hint('All bagged up!');
      setTimeoutGame(0.6, () => Focus.exit('ok'));
    }
  },
  onMove(du, dv, rdu, rdv) {
    if (this.stage !== 'fold' || !Focus.cursor.down) return;
    if (rdv > 0) this.fold = Math.min(1, this.fold + rdv * 7);
    if (Math.random() < 0.12) Sound.sfx.paper();
    if (this.fold >= 1) {
      this.stage = 'staple';
      Sound.sfx.paper();
      Arms.pose(Arms.right, 'point');
    }
  },
  cancel() {
    if (this.stage !== 'drop') return;
    Focus.exit('cancel');
  },
  end(result) {
    this.done = false;
    if (result !== 'ok') {
      for (const e of [...this.inBag, ...(this.cur ? [this.cur] : []), ...this.queue]) basketPlace(e);
      scene.remove(this.bag.group);
    }
  },
  after(result) {
    if (result === 'ok') giveBag(this.bag, this.order, this.inBag);
    refreshOrderCard();
  },
};

// ---------- warning stickers: peel each one off the sheet, then press it onto the bottle ----------
// The sheet stands on the left, the labeled bottle on the right with its bare back toward you.
// Click + drag a sticker to peel it; it stays on your fingertip. Move it onto the dashed circle on
// the bottle and click to press it on.
const SHEET_R = 0.02;
const WarnView = {
  title: 'Warning stickers',
  steps: ['Check which warnings the label lists', 'Click and drag a needed sticker to peel it off', 'Move it onto the dashed circle on the bottle and click to stick it on'],
  keys: [['Mouse', 'point'], ['Click + drag', 'peel'], ['Click', 'stick on'], ['Q', 'step back']],
  sens: 0.00028,
  bounds: { u0: -0.17, u1: 0.13, v0: -0.08, v1: 0.075 },
  begin() {
    const h = releaseHand();
    this.vial = h.vial;
    this.item = h.vial.data.item;
    this.done = false;
    this.t = 0;
    this.base = V3(2.45, 1.0425, 1.36);
    W.sticker.visible = false;
    this.center = V3(this.base.x, this.base.y + 0.07, this.base.z - VIAL_R - 0.004);
    Focus.setPlane(this.center, V3(-1, 0, 0), V3(0, -1, 0));
    // the bottle stands on the counter to the right, bare back (where stickers go) facing you
    this.bottleU = 0.075;
    const bp = Focus.toWorld(this.bottleU, 0, 0);
    this.vial.group.userData.baseScale = null;
    scene.attach(this.vial.group);
    this.vial.group.position.set(bp.x, this.base.y, this.base.z);
    this.vial.group.quaternion.identity();
    this.vial.group.scale.setScalar(1);
    this.vial.group.visible = true;
    Focus.cursor.u = -0.06;
    Focus.cursor.v = 0.0;
    this.group = new THREE.Group();
    scene.add(this.group);
    const sheetC = Focus.toWorld(-0.085, -0.008, -0.002);
    addMesh(this.group, new THREE.PlaneGeometry(0.17, 0.13), new THREE.MeshStandardMaterial({ map: canvasTex(drawStickerSheet()), roughness: 0.7 }), sheetC.x, sheetC.y, sheetC.z, { ry: Math.PI, cast: false });
    box(this.group, 0.18, 0.14, 0.004, mat('#c9d6e6', { roughness: 0.6 }), sheetC.x, sheetC.y, sheetC.z + 0.003, { cast: false });
    const COLS = 3;
    this.stickers = WARNING_IDS.map((id, i) => {
      const col = i % COLS, row = Math.floor(i / COLS);
      const u = -0.085 + (col - 1) * 0.05;
      const v = -0.02 + row * 0.05;
      const p = Focus.toWorld(u, v, 0.001);
      const m = addMesh(this.group, new THREE.CircleGeometry(SHEET_R, 32), stickerMat(id), p.x, p.y, p.z, { ry: Math.PI, cast: false });
      return { id, u, v, mesh: m, home: p.clone(), busy: false, peeled: false };
    });
    // dashed target circle where the next sticker goes on the bottle
    const rc = makeCanvas(128, 128);
    const rg = rc.getContext('2d');
    rg.strokeStyle = '#3f7fd0';
    rg.lineWidth = 9;
    rg.setLineDash([14, 10]);
    rg.beginPath();
    rg.arc(64, 64, 52, 0, Math.PI * 2);
    rg.stroke();
    this.ring = addMesh(this.group, new THREE.PlaneGeometry(STICKER_D * 1.25, STICKER_D * 1.25), new THREE.MeshBasicMaterial({ map: canvasTex(rc), transparent: true, depthWrite: false }), 0, 0, 0, { ry: Math.PI, cast: false });
    this.ring.renderOrder = 5;
    this.hover = null;
    this.drag = null;
    this.held = null;
    this.peelK = 0;
    Arms.pose(Arms.right, 'point');
    Arms.hide(Arms.left);
    this.placeRing();
    this.refreshRef();
  },
  // where the next sticker goes, in plane coords and world space
  slotTarget() {
    const sl = stickerSlot(this.vial.data.stickers.length);
    const w = this.vial.group.localToWorld(V3(0, sl.y, -(VIAL_R + 0.002)));
    const d = w.clone().sub(Focus.plane.origin);
    return { u: d.dot(Focus.plane.u), v: d.dot(Focus.plane.v), w };
  },
  placeRing() {
    const t = this.slotTarget();
    this.ring.position.copy(t.w).add(V3(0, 0, -0.001));
    this.ring.visible = !this.done && this.vial.data.stickers.length < this.item.warnings.length;
  },
  refreshRef() {
    const need = this.item.warnings;
    $('focusRef').innerHTML = `<div class="lbl-head">The label says</div>` + need.map((w) => `<div class="lbl-name warn-line ${this.vial.data.stickers.includes(w) ? 'got' : ''}"><span class="sw" style="background:${WARNINGS[w].color}"></span>${WARNINGS[w].text}</div>`).join('');
  },
  camera() {
    const c = this.center;
    return { pos: V3(c.x + 0.008, c.y + 0.085, c.z - 0.43), target: V3(c.x + 0.008, c.y + 0.006, c.z), fov: 34 };
  },
  update(dt) {
    if (!this.t) this.refreshRef(); // the HUD clears the reference panel right after begin()
    this.t += dt;
    const c = Focus.cursor;
    this.hover = null;
    if (!this.held && !this.drag) {
      for (const s of this.stickers) {
        if (s.busy || s.peeled) continue;
        const on = Math.hypot(c.u - s.u, c.v - s.v) < SHEET_R + 0.004;
        if (on) this.hover = s;
        s.mesh.scale.setScalar(smooth(s.mesh.scale.x, on ? 1.12 : 1, 14, dt));
      }
    }
    if (this.drag) {
      // peeling: the sticker lifts off the backing as you drag away from it
      const s = this.drag;
      const dx = c.u - s.u, dy = c.v - s.v;
      this.peelK = Math.min(1, Math.hypot(dx, dy) / 0.04);
      const toward = Focus.toWorld(c.u, c.v, 0.004 + this.peelK * 0.02);
      s.mesh.position.lerpVectors(s.home, toward, Math.min(1, this.peelK * 1.1));
      s.mesh.rotation.z = Math.atan2(dy, dx) * this.peelK * 0.5;
      if (this.peelK >= 1) this.completePeel(s);
    }
    const tgt = this.slotTarget();
    const nearSlot = Math.hypot(c.u - tgt.u, c.v - tgt.v) < 0.016;
    if (this.held && !this.held.flying) {
      // the peeled sticker rides on your fingertip, shrinking to bottle size
      const s = this.held;
      s.mesh.position.lerp(Focus.toWorld(c.u, c.v, 0.008), 1 - Math.exp(-30 * dt));
      s.mesh.scale.setScalar(smooth(s.mesh.scale.x, STICKER_D / 2 / SHEET_R, 10, dt));
      s.mesh.rotation.z *= Math.exp(-8 * dt);
    }
    this.ring.material.opacity = this.held ? (nearSlot ? 1 : 0.55 + Math.sin(this.t * 6) * 0.35) : 0.35;
    this.ring.scale.setScalar(this.held && nearSlot ? 1.12 : 1);
    Arms.touch(Arms.right, Focus.toWorld(c.u, c.v, this.held ? 0.016 : 0.01), -1.2);
    Focus.setStep(this.held ? 2 : this.drag ? 1 : this.vial.data.stickers.length ? 1 : 0);
    if (this.done) return;
    if (this.held) Focus.hint(nearSlot ? 'Click to press it on' : `Bring the ${WARNINGS[this.held.id].text} sticker to the dashed circle on the bottle`);
    else if (this.drag) Focus.hint('Peel it off...');
    else Focus.hint(this.hover ? `${WARNINGS[this.hover.id].text}: click and drag to peel` : 'Click a sticker and drag to peel it off');
  },
  onDown(btn) {
    if (btn !== 0 || this.done) return;
    const c = Focus.cursor;
    if (this.held) {
      const tgt = this.slotTarget();
      if (Math.hypot(c.u - tgt.u, c.v - tgt.v) < 0.016) this.apply(this.held);
      else {
        Sound.sfx.untick();
        Focus.hint('Put it on the dashed circle on the bottle');
      }
      return;
    }
    const s = this.hover;
    if (!s) return;
    if (this.vial.data.stickers.includes(s.id)) {
      Sound.sfx.untick();
      Focus.hint('That warning is already on the bottle');
      return;
    }
    if (!this.item.warnings.includes(s.id)) {
      Sound.sfx.untick();
      G.order.mistakes++;
      s.busy = true;
      tween(0.3, (k) => (s.mesh.position.x = s.home.x + Math.sin(k * Math.PI * 6) * 0.003 * (1 - k)), () => (s.busy = false), linear);
      Focus.hint(`"${WARNINGS[s.id].text}" isn't on this label`);
      return;
    }
    s.busy = true;
    this.drag = s;
    this.peelK = 0;
    Sound.sfx.pop();
  },
  onUp(btn) {
    if (btn !== 0 || !this.drag) return;
    // let go before it came off: it settles back onto the sheet
    const s = this.drag;
    this.drag = null;
    const start = s.mesh.position.clone();
    tween(0.22, (k) => {
      s.mesh.position.lerpVectors(start, s.home, k);
      s.mesh.rotation.z *= 1 - k;
    }, () => (s.busy = false), easeOut);
  },
  completePeel(s) {
    this.drag = null;
    s.peeled = true;
    this.held = s;
    Sound.sfx.paper();
  },
  apply(s) {
    s.flying = true;
    const tgt = this.slotTarget();
    const start = s.mesh.position.clone();
    const q0 = s.mesh.quaternion.clone();
    const sc0 = s.mesh.scale.x;
    Arms.pose(Arms.right, 'open');
    tween(0.18, (k) => {
      s.mesh.position.lerpVectors(start, tgt.w, k);
      s.mesh.scale.setScalar(lerp(sc0, STICKER_D / 2 / SHEET_R, k));
      s.mesh.quaternion.copy(q0);
    }, () => {
      this.group.remove(s.mesh);
      addBottleSticker(this.vial, s.id);
      Sound.sfx.paper();
      Sound.sfx.place();
      this.held = null;
      Arms.pose(Arms.right, 'point');
      burstAt(tgt.w.clone().add(V3(0, 0.01, -0.02)), 'sparkle', 2, 0.01);
      this.refreshRef();
      if (this.item.warnings.every((w) => this.vial.data.stickers.includes(w))) this.finish();
      else this.placeRing();
    }, easeOut);
  },
  finish() {
    this.done = true;
    this.ring.visible = false;
    this.item.stickersDone = true;
    Sound.sfx.sparkle();
    Focus.setStep(3);
    Focus.hint('All the right warnings ♡');
    setTimeoutGame(0.8, () => Focus.exit('ok'));
  },
  cancel() {
    if (this.done) return;
    // a sticker on your finger goes back on the sheet
    if (this.held) {
      const s = this.held;
      s.peeled = false;
      s.busy = false;
      s.mesh.scale.setScalar(1);
      s.mesh.position.copy(s.home);
      this.held = null;
    }
    Focus.exit('cancel');
  },
  end() {
    scene.remove(this.group);
    $('focusRef').innerHTML = '';
    this.vial.group.visible = true;
    showPrinterSticker();
    holdItem({ type: 'vial', vial: this.vial, obj: this.vial.group });
  },
  after() {
    refreshOrderCard();
  },
};

// ---------- liquids: pour to the line, then into the bottle ----------
const POUR_MOUTH = new THREE.Vector3(-6.56, 1.17, 0.57);
const PourView = {
  title: 'Measure the syrup',
  steps: [
    'Hold <b>Space</b> to pour syrup into the measuring cylinder',
    'Stop right at the line (right-click pours 5 mL back)',
    'Hold the mouse and drag <b>right</b> to pour it into the bottle',
  ],
  keys: [['Space', 'pour'], ['Right-click', 'pour 5 mL back'], ['Hold + drag right', 'into the bottle'], ['C', 'hide readout'], ['Q', 'put away']],
  sens: 0.0003,
  counter: true,
  bounds: { u0: -0.12, u1: 0.12, v0: -0.1, v1: 0.1 },
  begin() {
    const h = releaseHand();
    this.stock = h.stock;
    this.liq = h.stock.liq;
    this.bottle = G.liquidBottle;
    this.item = this.bottle.data.item;
    this.ml = 0;
    this.inBottle = 0;
    this.stage = 'measure';
    this.pouring = false;
    this.holdT = 0;
    this.tilt = -0.6;
    this.cylK = 0;
    this.cylT = 0;
    this.lift = 0;
    this.reached = false;
    this.glug = 0;
    this.done = false;
    W.cyl.fillMat.color.set(LIQUIDS[this.liq].color);
    this.setCyl();
    this.stock.group.userData.baseScale = null;
    scene.attach(this.stock.group);
    this.stockIn = 0;
    this.startPos = this.stock.group.position.clone();
    this.startQuat = this.stock.group.quaternion.clone();
    Focus.setPlane(V3(-6.56, 1.05, 0.43), V3(0, 0, -1), V3(0, -1, 0));
    Focus.cursor.u = 0;
    Focus.cursor.v = 0;
    if (!this.stream) {
      this.stream = new THREE.Mesh(new THREE.CylinderGeometry(0.0035, 0.0025, 1, 8, 1, true), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.2 }));
      this.stream.geometry.translate(0, -0.5, 0);
    }
    this.stream.material.color.set(LIQUIDS[this.liq].color);
    this.stream.visible = false;
    scene.add(this.stream);
    Arms.pose(Arms.right, 'grip');
    Arms.pose(Arms.left, 'grip');
    this.refreshRef();
  },
  // the stock bottle pivots around its mouth, which stays over the cylinder
  placeStock(dt) {
    const L = 0.205;
    const a = this.tilt;
    const g = this.stock.group;
    g.position.set(POUR_MOUTH.x, POUR_MOUTH.y - L * Math.cos(a), POUR_MOUTH.z - L * Math.sin(a));
    g.quaternion.setFromEuler(new THREE.Euler(a, 0, 0));
    if (this.stockIn < 1) {
      this.stockIn = Math.min(1, this.stockIn + dt / 0.45);
      const k = easeOut(this.stockIn);
      g.position.lerpVectors(this.startPos, g.position.clone(), k);
      g.quaternion.slerpQuaternions(this.startQuat, g.quaternion.clone(), k);
    }
  },
  setCyl() {
    const f = W.cyl.fill;
    f.visible = this.ml > 0.3;
    f.scale.y = Math.max(0.0001, (this.ml / CYL.max) * CYL.span);
  },
  // cylinder pose while pouring into the bottle: pivots around its rim above the bottle
  placeCyl() {
    const rest = V3(-6.56, 0.925, 0.55);
    const mouth = W.liqSpot.clone().add(V3(0, this.bottle.capY + 0.035, 0.012));
    const b = lerp(-0.45, -2.15, this.cylK);
    const tilted = mouth.clone().sub(V3(0, CYL.h * Math.cos(b), CYL.h * Math.sin(b)));
    W.cyl.group.position.lerpVectors(rest, tilted, this.lift);
    W.cyl.group.quaternion.setFromEuler(new THREE.Euler(b * this.lift, Math.PI / 2, 0, 'XYZ'));
    return b;
  },
  refreshRef() {
    const L = LIQUIDS[this.item.liq], S = LIQUIDS[this.liq];
    const ok = this.item.liq === this.liq;
    $('focusRef').innerHTML = `<div class="lbl-head">Label</div><div class="lbl-name"><span class="sw" style="background:${L.color}"></span>${L.name} · ${this.item.ml} mL</div><div class="lbl-head" style="margin-top:6px">In your hand</div><div class="lbl-name"><span class="sw" style="background:${S.color}"></span>${S.name}</div><div class="lbl-sub ${ok ? 'good' : 'bad'}">${ok ? '✓ matches the label' : '✗ not what the label says'}</div>`;
  },
  refreshCounter() {
    const tgt = this.item.ml;
    const n = this.stage === 'measure' ? this.ml : this.inBottle;
    $('countNum').textContent = G.showCount ? `${Math.round(n)}` : '·  ·  ·';
    $('countTarget').textContent = this.stage === 'measure' ? `of ${tgt} mL` : 'mL in the bottle';
    const ok = Math.abs(this.ml + this.inBottle - tgt) <= 3;
    $('countNum').classList.toggle('ok', ok && G.showCount);
    $('countNum').classList.toggle('over', this.ml + this.inBottle > tgt + 5 && G.showCount);
  },
  camera() {
    return { pos: V3(-5.94, 1.36, 0.4), target: V3(-6.58, 1.04, 0.44), fov: 38 };
  },
  update(dt) {
    const c = Focus.cursor;
    if (this.stage === 'measure') {
      const want = this.pouring ? -1.78 : -0.6;
      this.tilt = smooth(this.tilt, want, 9, dt);
      this.holdT = this.pouring ? this.holdT + dt : 0;
      this.placeStock(dt);
      const k = this.stockIn < 1 ? 0 : clamp((-1.3 - this.tilt) / 0.4, 0, 1);
      const rate = k * (5 + 25 * clamp(this.holdT / 1.6, 0, 1));
      if (rate > 0 && this.ml < CYL.max) {
        this.ml = Math.min(CYL.max, this.ml + rate * dt);
        this.glug -= dt;
        if (this.glug < 0) {
          this.glug = 0.13;
          Sound.sfx.pour(this.ml / CYL.max);
        }
      }
      const surf = W.cyl.group.position.y + CYL.base + (this.ml / CYL.max) * CYL.span;
      this.stream.visible = rate > 0.5;
      if (this.stream.visible) {
        this.stream.position.set(POUR_MOUTH.x, POUR_MOUTH.y - 0.004, W.cyl.group.position.z + 0.004);
        this.stream.scale.y = Math.max(0.01, POUR_MOUTH.y - surf);
      }
      this.setCyl();
      const near = Math.abs(this.ml - this.item.ml) <= 2;
      if (near && !this.reached) {
        this.reached = true;
        Sound.sfx.sparkle();
      }
      if (!near) this.reached = false;
      // the left hand pours, so nothing covers the marks on the cylinder
      Arms.reach(Arms.left, this.stock.group.localToWorld(V3(0.05, 0.1, 0)), 0.05, 1.45);
      Arms.hide(Arms.right);
      Focus.setStep(this.ml < 1 ? 0 : 1);
      Focus.hint(this.ml < 1 ? 'Hold Space to tip the bottle' : near ? 'Right on the line! Hold the mouse and drag right to pour it into the bottle' : this.ml > this.item.ml ? 'A little over. Right-click to pour some back' : `Aim for the ${this.item.ml} mL line`);
    } else if (this.stage === 'transfer') {
      this.lift = Math.min(1, this.lift + dt / 0.35);
      this.cylK = smooth(this.cylK, this.cylT, 8, dt);
      // the stock bottle is set down upright where the cylinder stood, so it isn't left floating
      const sg = this.stock.group;
      sg.position.lerp(V3(-6.6, 0.925, 0.62), 1 - Math.exp(-10 * dt));
      sg.quaternion.slerp(new THREE.Quaternion(), 1 - Math.exp(-10 * dt));
      const b = this.placeCyl();
      const flowing = this.lift >= 1 && b < -1.35 && this.ml > 0;
      if (flowing) {
        const d = Math.min(this.ml, 70 * dt * clamp((-1.35 - b) / 0.5, 0.2, 1));
        this.ml -= d;
        this.inBottle += d;
        setBottleSyrup(this.bottle, this.liq, this.inBottle);
        this.glug -= dt;
        if (this.glug < 0) {
          this.glug = 0.12;
          Sound.sfx.pour(0.3 + this.inBottle / 200);
        }
      }
      this.setCyl();
      const rim = W.cyl.group.localToWorld(V3(0, CYL.h, 0));
      this.stream.visible = flowing;
      if (flowing) {
        this.stream.position.copy(rim);
        this.stream.scale.y = Math.max(0.01, rim.y - (W.liqSpot.y + 0.06));
      }
      // The cylinder swings in from the left side of the view and the bottle sits on the right,
      // so the left hand tips the cylinder and the right hand steadies the bottle: no crossing.
      Arms.reach(Arms.left, W.cyl.group.localToWorld(V3(0, 0.055, -0.03)), 0.05, 1.3, V3(-0.42, -0.5, 0.05));
      Arms.reach(Arms.right, this.bottle.group.localToWorld(V3(0, 0.05, -(VIAL_R + 0.014))), 0.05, -1.45);
      Focus.setStep(2);
      Focus.hint(this.ml <= 0.05 ? 'All in!' : c.down ? 'Keep tipping...' : 'Hold the mouse and drag right');
      if (this.ml <= 0.05 && !this.done) this.finish();
    }
    this.refreshCounter();
  },
  onKey(code, down) {
    if (code === 'Space') this.pouring = down && this.stage === 'measure';
    if (down && code === 'KeyC') this.refreshCounter();
  },
  onDown(btn) {
    if (btn === 2 && this.stage === 'measure' && this.ml > 0) {
      this.ml = Math.max(0, this.ml - 5);
      Sound.sfx.pour(0.2);
      this.setCyl();
    }
  },
  onUp(btn) {
    if (btn === 0) this.cylT = 0;
  },
  onMove(du, dv, rdu) {
    if (!Focus.cursor.down) return;
    if (this.stage === 'measure' && rdu > 0 && this.ml > 1 && !this.pouring) {
      this.stage = 'transfer';
      this.stream.visible = false;
      Sound.sfx.pickup();
    }
    if (this.stage === 'transfer') this.cylT = clamp(this.cylT + rdu * 7, 0, 1);
  },
  finish() {
    this.done = true;
    this.stream.visible = false;
    this.bottle.data.liq = this.liq;
    this.bottle.data.ml = Math.round(this.inBottle);
    this.item.filled = true;
    Sound.sfx.sparkle();
    burstAt(W.liqSpot.clone().add(V3(0, 0.16, 0)), 'sparkle', 4, 0.03);
    setTimeoutGame(0.6, () => Focus.exit('ok'));
  },
  cancel() {
    if (this.stage !== 'measure') return;
    this.ml = 0;
    this.setCyl();
    Focus.exit('cancel');
  },
  end() {
    scene.remove(this.stream);
    $('focusRef').innerHTML = '';
    this.pouring = false;
    W.cyl.group.position.set(-6.56, 0.925, 0.55);
    W.cyl.group.quaternion.setFromEuler(new THREE.Euler(0, Math.PI / 2, 0));
    this.ml = 0;
    this.setCyl();
  },
  after(result) {
    if (result === 'ok') {
      returnSyrup(this.stock);
      toast(`${this.bottle.data.ml} mL of ${LIQUIDS[this.liq].name}. Cap it next!`);
    } else holdItem({ type: 'syrup', liq: this.liq, stock: this.stock, obj: this.stock.group });
    refreshOrderCard();
  },
};

// ---------- the counter phone: a quick, friendly call to the doctor ----------
const PhoneView = {
  title: 'Call the doctor',
  steps: ['Talk to the doctor', 'Hang up'],
  keys: [['Click', 'next'], ['Q', 'hang up early']],
  sens: 0.0003,
  bounds: { u0: -0.1, u1: 0.1, v0: -0.1, v1: 0.1 },
  begin() {
    const o = G.order;
    this.o = o;
    this.it = o.items.find((x) => x.blocked);
    this.newMed = pickSwapMed(o, this.it);
    const doc = `Dr. ${o.doctor}`;
    this.lines = [
      `☎ ...ring... "${doc} speaking!"`,
      `You: "Hi, it's Cozy Corner Pharmacy. ${o.patient} is allergic to ${MEDS[this.it.med].name}."`,
      `${doc}: "Oh! Good catch, thank you. Let's switch to ${MEDS[this.newMed].name} instead."`,
      `You: "Will do. I'll print a new label right away." (click to hang up)`,
    ];
    this.i = 0;
    this.shown = 0;
    this.voiced = -1;
    this.voice = { pitch: 175 + ((o.doctor.charCodeAt(0) * 13) % 90), wave: 'triangle' };
    this.done = false;
    G.phoneRing = false;
    Sound.sfx.pickup();
    const hs = W.phone.handset;
    const p0 = hs.position.clone(), r0 = hs.rotation.x;
    // up to your ear, just out of frame on the right
    tween(0.55, (k) => {
      hs.position.lerpVectors(p0, V3(-0.3, 0.36, -0.36), k);
      hs.rotation.set(lerp(r0, -0.3, k), 0, -k * 1.2);
    });
    Focus.setPlane(W.phone.group.position.clone().add(V3(0, 0.1, 0)), V3(-1, 0, 0), V3(0, 0, -1));
    Arms.pose(Arms.right, 'grip');
    Arms.pose(Arms.left, 'relaxed');
  },
  // the phone in front, the red alert on the screen behind it
  camera() {
    const p = W.phone.group.position;
    return { pos: V3(p.x - 0.1, p.y + 0.36, p.z - 0.58), target: V3(p.x + 0.1, p.y + 0.16, p.z + 0.2), fov: 44 };
  },
  update(dt) {
    const line = this.lines[this.i];
    if (this.voiced !== this.i) {
      this.voiced = this.i;
      if (!line.startsWith('You:')) Sound.babble(line.replace(/^[^"]*"/, ''), this.voice, TALK_SPEED * 1.4);
    }
    this.shown = Math.min(line.length, this.shown + dt * TALK_SPEED * 1.4);
    Focus.hint(line.slice(0, Math.floor(this.shown)));
    Focus.setStep(this.i < this.lines.length - 1 ? 0 : 1);
    const hs = W.phone.handset;
    Arms.reach(Arms.right, hs.localToWorld(V3(0.0, -0.02, 0.0)), 0.04, -1.4);
    const ph = W.phone;
    ph.led.material.color.set(Math.sin(G.t * 3) > 0 ? '#6fe08a' : '#3d8a52');
  },
  onDown(btn) {
    if (btn !== 0 || this.done) return;
    const line = this.lines[this.i];
    if (this.shown < line.length) {
      this.shown = line.length;
      return;
    }
    this.i++;
    this.shown = 0;
    Sound.sfx.soft();
    if (this.i >= this.lines.length) {
      this.done = true;
      this.i = this.lines.length - 1;
      this.shown = 999;
      resolveAllergy(this.o, this.it, this.newMed);
      setTimeoutGame(0.3, () => Focus.exit('ok'));
    }
  },
  cancel() {
    if (this.done) return;
    G.phoneRing = true;
    Focus.exit('cancel');
  },
  end() {
    const hs = W.phone.handset;
    const p0 = hs.position.clone();
    const rx = hs.rotation.x, rz = hs.rotation.z;
    tween(0.4, (k) => {
      hs.position.lerpVectors(p0, W.phone.rest, k);
      hs.rotation.set(lerp(rx, 0, k), 0, lerp(rz, 0, k));
    }, () => Sound.sfx.place());
  },
  after() {
    handHolder.visible = true;
    refreshOrderCard();
  },
};

// ---------- will-call pickup: card reader + tear-off receipt ----------
// The reader lies on the counter facing you. Press its green OK key to send the total, the
// customer taps their card, then the receipt prints out of the top. The view glides in on the
// reader and you grab the receipt and drag it sideways across the cutter to tear it off.
const RECEIPT_TILT = 1.05;
const PickupView = {
  title: 'Ring up the pick-up',
  steps: ['Press the green OK key to send the total', 'Wait for the card tap', 'Grab the receipt and drag it sideways to tear it off'],
  keys: [['Mouse', 'point'], ['Click', 'press / grab'], ['Hold + drag sideways', 'tear'], ['Q', 'step back']],
  sens: 0.00022,
  bounds: { u0: -0.13, u1: 0.13, v0: -0.16, v1: 0.1 },
  begin() {
    const h = releaseHand();
    this.heldBag = h;
    this.order = G.order;
    this.customer = G.customer;
    this.stage = 'key';
    this.rip = 0;
    this.t = 0;
    this.drag = null;
    this.printK = 0;
    this.done = false;
    this.base = V3(-0.1, 1.042, 1.5);
    if (h && h.bag && h.bag.group) {
      const bg = h.bag.group;
      scene.attach(bg);
      bg.userData.baseScale = null;
      bg.position.set(this.base.x - 0.34, this.base.y, this.base.z + 0.14);
      bg.rotation.set(0, Math.PI, 0);
      bg.scale.setScalar(1);
    }
    // reader built facing the player: local +z points back toward you
    const r = (this.reader = new THREE.Group());
    r.position.set(this.base.x + 0.02, this.base.y, this.base.z);
    r.rotation.y = Math.PI;
    scene.add(r);
    rbox(r, 0.086, 0.022, 0.15, 0.008, mat('#2d313a', { roughness: 0.6 }), 0, 0.011, 0).castShadow = true;
    const screenC = makeCanvas(320, 224);
    this.screenCtx = screenC.getContext('2d');
    this.screenTex = canvasTex(screenC);
    addMesh(r, new THREE.PlaneGeometry(0.068, 0.048), new THREE.MeshStandardMaterial({ map: this.screenTex, emissive: '#ffffff', emissiveMap: this.screenTex, emissiveIntensity: 0.55, roughness: 0.3 }), 0, 0.0225, -0.032, { rx: -Math.PI / 2, cast: false });
    this.drawScreen('READY', `$8.00 · ${this.order.patient}`);
    const keyM = mat('#e2e5ec', { roughness: 0.6 });
    for (let row = 0; row < 3; row++)
      for (let col = 0; col < 3; col++) rbox(r, 0.018, 0.004, 0.011, 0.002, keyM, (col - 1) * 0.024, 0.0235, 0.012 + row * 0.015, { cast: false });
    rbox(r, 0.018, 0.004, 0.011, 0.002, mat('#e0766b', { roughness: 0.5 }), -0.024, 0.0235, 0.058, { cast: false });
    rbox(r, 0.018, 0.004, 0.011, 0.002, keyM, 0, 0.0235, 0.058, { cast: false });
    this.okKey = rbox(r, 0.018, 0.005, 0.011, 0.002, mat('#5fbf74', { roughness: 0.45 }), 0.024, 0.024, 0.058, { cast: false });
    // printer slot at the far end, with a little serrated cutter
    box(r, 0.07, 0.006, 0.006, mat('#1a1d22', { roughness: 0.8 }), 0, 0.024, -0.072, { cast: false });
    box(r, 0.066, 0.002, 0.003, mat('#c9ccd1', { metalness: 0.8, roughness: 0.3 }), 0, 0.0275, -0.0745, { cast: false });
    // the receipt curls up out of the slot, standing at an angle like real printer paper
    this.pivot = new THREE.Group();
    this.pivot.position.set(0, 0.026, -0.075);
    this.pivot.rotation.x = RECEIPT_TILT;
    r.add(this.pivot);
    const recT = canvasTex(drawPickupReceipt(this.order));
    this.receipt = addMesh(this.pivot, new THREE.PlaneGeometry(0.058, 0.102), new THREE.MeshStandardMaterial({ map: recT, roughness: 0.85, side: THREE.DoubleSide }), 0, 0, 0, { rx: -Math.PI / 2, cast: false });
    this.receipt.visible = false;
    // the customer's card
    this.card = new THREE.Group();
    rbox(this.card, 0.054, 0.002, 0.085, 0.004, mat('#5b7fd0', { roughness: 0.35 }), 0, 0, 0, { cast: false });
    box(this.card, 0.012, 0.0024, 0.01, mat('#e9c46a', { metalness: 0.6, roughness: 0.3 }), 0.012, 0, -0.022, { cast: false });
    this.card.visible = false;
    scene.add(this.card);
    r.updateMatrixWorld(true);
    Focus.setPlane(r.localToWorld(V3(0, 0.024, 0)), V3(-1, 0, 0), V3(0, 0, -1));
    Focus.cursor.u = 0.07;
    Focus.cursor.v = 0.04;
    Arms.pose(Arms.right, 'point');
    Arms.hide(Arms.left);
  },
  drawScreen(text, sub, approved) {
    const g = this.screenCtx;
    g.fillStyle = approved ? '#2f8c6a' : '#132030';
    g.fillRect(0, 0, 320, 224);
    g.textAlign = 'center';
    g.fillStyle = approved ? '#fbfaf6' : '#9ad6c6';
    g.font = `900 46px ${FONT}`;
    g.fillText(text, 160, 100);
    if (sub) {
      g.font = `700 24px ${FONT}`;
      g.fillStyle = approved ? '#e6f6ee' : '#d6e6f2';
      g.fillText(sub, 160, 160);
    }
    this.screenTex.needsUpdate = true;
  },
  // plane coords of a point given in reader-local space
  uvLocal(x, y, z) {
    const w = this.reader.localToWorld(V3(x, y, z)).sub(Focus.plane.origin);
    return { u: w.dot(Focus.plane.u), v: w.dot(Focus.plane.v) };
  },
  camera() {
    const b = this.base;
    return { pos: V3(b.x - 0.07, b.y + 0.4, b.z - 0.3), target: V3(b.x - 0.06, b.y + 0.01, b.z + 0.03), fov: 42 };
  },
  closeCam() {
    const r = this.reader.localToWorld(V3(0, 0.07, -0.1));
    return { pos: V3(r.x + 0.01, r.y + 0.1, r.z - 0.3), target: V3(r.x, r.y - 0.005, r.z), fov: 40 };
  },
  // screen-space test: is the cursor over the receipt? (the receipt stands at an angle, so
  // compare where both appear on screen rather than in the counter plane)
  ndc(w) {
    const p = w.clone().project(camera);
    return { x: p.x, y: p.y };
  },
  overOk() {
    const k = this.uvLocal(0.024, 0.024, 0.058);
    const c = Focus.cursor;
    return Math.abs(c.u - k.u) < 0.014 && Math.abs(c.v - k.v) < 0.011;
  },
  overReceipt() {
    if (this.printK < 1) return false;
    const c = this.ndc(Focus.toWorld(Focus.cursor.u, Focus.cursor.v, 0));
    const pts = [[-0.034, -0.056], [0.034, -0.056], [-0.034, 0.056], [0.034, 0.056]].map(([x, y]) => this.ndc(this.receipt.localToWorld(V3(x, y, 0))));
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
    return c.x > Math.min(...xs) && c.x < Math.max(...xs) && c.y > Math.min(...ys) && c.y < Math.max(...ys);
  },
  update(dt) {
    this.t += dt;
    const c = Focus.cursor;
    if (this.stage === 'key') {
      const over = this.overOk();
      Arms.touch(Arms.right, Focus.toWorld(c.u, c.v, over ? 0.004 : 0.012), -1.2);
      Focus.setStep(0);
      Focus.hint(over ? 'Click to press OK' : 'Point at the green OK key on the reader');
    } else if (this.stage === 'tap') {
      Arms.touch(Arms.right, this.reader.localToWorld(V3(0.07, 0.03, 0.07)), -1.2);
      Focus.setStep(1);
      Focus.hint(`${this.customer.name} is tapping their card...`);
    } else if (this.stage === 'print') {
      this.printK = Math.min(1, this.printK + dt / 1.1);
      this.receipt.visible = true;
      this.receipt.scale.y = Math.max(0.001, this.printK);
      this.receipt.position.z = -0.051 * this.printK;
      Arms.touch(Arms.right, this.reader.localToWorld(V3(0.07, 0.03, 0.07)), -1.2);
      Focus.setStep(2);
      Focus.hint('Approved ✓ Printing the receipt...');
      if (this.printK >= 1) {
        this.stage = 'tear';
        Arms.pose(Arms.right, 'pinch');
      }
    } else if (this.stage === 'tear') {
      const over = this.overReceipt();
      if (this.drag) {
        const du = c.u - this.drag.u0;
        if (!this.drag.dir && Math.abs(du) > 0.004) this.drag.dir = Math.sign(du);
        const dir = this.drag.dir || 1;
        this.rip = clamp((du * dir) / 0.05, 0, 1);
        this.pivot.rotation.set(RECEIPT_TILT + this.rip * 0.2, -dir * this.rip * 0.5, 0);
        if (this.rip >= 1) this.finishRip(dir);
      }
      // pinch the free end of the receipt
      const tip = this.pivot.localToWorld(V3(0.02, 0.004, -0.09));
      const target = this.drag ? tip : Focus.toWorld(c.u, c.v, 0.03);
      Arms.reach(Arms.right, target, 0.06, -1.0);
      Focus.setStep(2);
      if (!this.done) Focus.hint(this.drag ? 'Tear it across the cutter...' : over ? 'Hold the mouse on the receipt and drag sideways' : 'Grab the end of the receipt');
    }
  },
  onDown(btn) {
    if (btn !== 0 || this.done) return;
    const c = Focus.cursor;
    if (this.stage === 'key') {
      if (!this.overOk()) return;
      this.stage = 'tap';
      Sound.sfx.beep();
      const k = this.okKey;
      tween(0.18, (t) => (k.position.y = 0.024 - Math.sin(t * Math.PI) * 0.003), null, linear);
      this.drawScreen('TAP CARD', '$8.00');
      this.tapCard();
    } else if (this.stage === 'tear' && this.overReceipt()) {
      this.drag = { u0: c.u, dir: 0 };
      Sound.sfx.paper();
    }
  },
  // the customer reaches over and taps their card on the reader
  tapCard() {
    const c = this.customer;
    const card = this.card;
    const hp = new THREE.Vector3();
    c.model.handR.getWorldPosition(hp);
    c.holding = true;
    const over = this.reader.localToWorld(V3(0, 0.07, -0.032));
    const tap = this.reader.localToWorld(V3(0, 0.032, -0.032));
    card.position.copy(hp);
    card.visible = true;
    const p0 = hp.clone();
    tween(0.8, (k) => {
      card.position.lerpVectors(p0, over, k);
      card.position.y += Math.sin(k * Math.PI) * 0.08;
      card.rotation.set(0, Math.PI + k * 0.2, 0);
    }, () => {
      tween(0.25, (k) => card.position.lerpVectors(over, tap, Math.sin(k * Math.PI)), () => {
        Sound.sfx.beep();
        setTimeoutGame(0.25, () => Sound.sfx.coin());
        this.drawScreen('APPROVED', '✓ Thank you', true);
        tween(0.7, (k) => card.position.lerpVectors(over, p0, k), () => {
          card.visible = false;
          c.holding = false;
        }, easeInOut);
        setTimeoutGame(0.5, () => {
          if (this.stage !== 'tap') return;
          this.stage = 'print';
          Sound.sfx.printer(1.1);
          Focus.moveCam(this.closeCam(), 0.6);
        });
      }, linear);
    }, easeInOut);
  },
  onUp(btn) {
    if (btn !== 0 || !this.drag || this.done) return;
    // not torn yet: the receipt springs back into place
    this.drag = null;
    const ry = this.pivot.rotation.y, rx = this.pivot.rotation.x;
    this.rip = 0;
    tween(0.2, (k) => {
      this.pivot.rotation.y = ry * (1 - k);
      this.pivot.rotation.x = lerp(rx, RECEIPT_TILT, k);
    }, null, easeOut);
  },
  finishRip(dir) {
    if (this.done) return;
    this.done = true;
    this.drag = null;
    Sound.sfx.tape();
    Sound.sfx.paper();
    // the torn receipt drops onto the bag
    const rec = this.receipt;
    scene.attach(rec);
    const from = rec.position.clone();
    const to = this.heldBag.bag.group.localToWorld(V3(0.0, 0.17, -0.05));
    tween(0.45, (k) => {
      rec.position.lerpVectors(from, to, k);
      rec.position.y += Math.sin(k * Math.PI) * 0.05;
      rec.rotation.z += dir * 0.03;
    }, () => rec.visible = false, easeInOut);
    Focus.setStep(3);
    Focus.hint('Receipt torn off ♡');
    setTimeoutGame(0.7, () => Focus.exit('ok'));
  },
  cancel() {
    if (this.stage !== 'key') return;
    Focus.exit('cancel');
  },
  end(result) {
    scene.remove(this.reader, this.card);
    if (this.receipt.parent === scene) scene.remove(this.receipt);
    if (result !== 'ok' && this.heldBag) holdItem({ type: 'pickup', bag: this.heldBag.bag, obj: this.heldBag.bag.group });
  },
  after(result) {
    if (result === 'ok') handPickupBagToCustomer(this.heldBag.bag, this.customer, this.order);
    refreshOrderCard();
  },
};
