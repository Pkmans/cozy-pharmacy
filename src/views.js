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

// ---------- warning stickers: the sticker sheet fills the screen, no bottle in view ----------
// WarnView is a sheet-only interactive screen. The player peels each needed warning sticker
// off the backing paper with the cursor; the sticker is recorded on the bottle off-screen.
// Peeling means a click-and-drag that lifts the sticker from the sheet.
const SHEET_U = 0.0, SHEET_V = 0.0, SHEET_R = 0.028;
const WarnView = {
  title: 'Peel the warning stickers',
  steps: ['Check which warnings the label lists', 'Click and drag each needed sticker off the sheet'],
  keys: [['Mouse', 'point'], ['Click + drag', 'peel'], ['Q', 'step back']],
  sens: 0.00028,
  bounds: { u0: -0.14, u1: 0.14, v0: -0.09, v1: 0.09 },
  begin() {
    const h = releaseHand();
    this.vial = h.vial;
    this.item = h.vial.data.item;
    this.done = false;
    this.t = 0;
    this.base = V3(2.45, 1.0425, 1.36);
    // The bottle sits off-screen for this view; the sheet is what the camera frames.
    this.vial.group.visible = false;
    W.sticker.visible = false;
    const center = V3(this.base.x, this.base.y + 0.09, this.base.z - VIAL_R - 0.02);
    Focus.setPlane(center, V3(-1, 0, 0), V3(0, -1, 0));
    Focus.cursor.u = 0;
    Focus.cursor.v = 0;
    this.group = new THREE.Group();
    scene.add(this.group);
    // Big backing sheet that fills the viewport.
    const sheetC = Focus.toWorld(SHEET_U, SHEET_V, 0.002);
    addMesh(this.group, new THREE.PlaneGeometry(0.28, 0.2), new THREE.MeshStandardMaterial({ map: canvasTex(drawStickerSheet()), roughness: 0.7 }), sheetC.x, sheetC.y, sheetC.z, { ry: Math.PI, cast: false });
    box(this.group, 0.295, 0.215, 0.006, mat('#c9d6e6', { roughness: 0.6 }), sheetC.x, sheetC.y, sheetC.z + 0.004, { cast: false });
    // Lay the stickers across a 3-wide, 2-tall grid so they are easy to click.
    const COLS = 3;
    this.stickers = WARNING_IDS.map((id, i) => {
      const col = i % COLS, row = Math.floor(i / COLS);
      const u = (col - 1) * 0.08;
      const v = -0.04 + row * 0.08;
      const p = Focus.toWorld(u, v, 0.004);
      const m = addMesh(this.group, new THREE.CircleGeometry(SHEET_R, 32), stickerMat(id), p.x, p.y, p.z, { ry: Math.PI, cast: false });
      return { id, u, v, mesh: m, home: p.clone(), busy: false, peeled: false };
    });
    this.hover = null;
    this.drag = null;
    this.peelK = 0;
    Arms.pose(Arms.right, 'point');
    Arms.hide(Arms.left);
    this.refreshRef();
  },
  refreshRef() {
    const need = this.item.warnings;
    $('focusRef').innerHTML = `<div class="lbl-head">The label says</div>` + need.map((w) => `<div class="lbl-name warn-line ${this.vial.data.stickers.includes(w) ? 'got' : ''}"><span class="sw" style="background:${WARNINGS[w].color}"></span>${WARNINGS[w].text}</div>`).join('');
  },
  camera() {
    return { pos: V3(2.38, 1.3, 0.94), target: V3(2.38, 1.13, 1.33), fov: 32 };
  },
  update(dt) {
    this.t += dt;
    const c = Focus.cursor;
    this.hover = null;
    for (const s of this.stickers) {
      if (s.busy) continue;
      const on = Math.hypot(c.u - s.u, c.v - s.v) < SHEET_R + 0.004;
      if (on) this.hover = s;
      s.mesh.scale.setScalar(smooth(s.mesh.scale.x, on ? 1.12 : 1, 14, dt));
    }
    // If the player is dragging a peel, lift that sticker toward the cursor.
    if (this.drag && !this.drag.flying) {
      const s = this.drag;
      const dx = c.u - s.u, dy = c.v - s.v;
      const dragDist = Math.hypot(dx, dy);
      this.peelK = Math.min(1, dragDist / 0.06);
      const liftK = this.peelK;
      const toward = Focus.toWorld(c.u, c.v, 0.004 + liftK * 0.03);
      s.mesh.position.lerpVectors(s.home, toward, Math.min(1, liftK * 1.2));
      s.mesh.rotation.z = Math.atan2(dy, dx) * liftK * 0.6;
      s.mesh.scale.setScalar(1 + liftK * 0.25);
      if (this.peelK >= 1) this.completePeel(s);
    }
    Arms.touch(Arms.right, Focus.toWorld(c.u, c.v, 0.012), -1.2);
    Focus.setStep(this.drag ? 1 : 0);
    if (this.done) return;
    if (this.drag) Focus.hint('Peel it off...');
    else Focus.hint(this.hover ? `${WARNINGS[this.hover.id].text}: click and drag to peel` : 'Click a sticker and drag to peel it off');
  },
  onDown(btn) {
    if (btn !== 0 || this.done) return;
    const s = this.hover;
    if (!s) return;
    const st = this.vial.data.stickers;
    if (st.includes(s.id)) {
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
    if (btn !== 0 || !this.drag || this.drag.flying) return;
    // Partial peel: snap the sticker back to its home position on the sheet.
    const s = this.drag;
    this.drag = null;
    const start = s.mesh.position.clone();
    const back = s.home.clone();
    tween(0.22, (k) => {
      s.mesh.position.lerpVectors(start, back, k);
      s.mesh.rotation.z *= 1 - k;
      s.mesh.scale.setScalar(1 + (1 - k) * 0.15);
    }, () => {
      s.busy = false;
    }, easeOut);
  },
  completePeel(s) {
    if (s.flying) return;
    s.flying = true;
    this.drag = null;
    Sound.sfx.paper();
    const start = s.mesh.position.clone();
    const away = Focus.toWorld(s.u * 1.6 + 0.08, s.v * 1.6 - 0.1, 0.09);
    tween(0.4, (k) => {
      s.mesh.position.lerpVectors(start, away, k);
      s.mesh.rotation.z += 0.08;
      s.mesh.scale.setScalar(Math.max(0.001, 1.25 * (1 - k)));
    }, () => {
      this.group.remove(s.mesh);
      s.peeled = true;
      addBottleSticker(this.vial, s.id);
      this.refreshRef();
      if (this.item.warnings.every((w) => this.vial.data.stickers.includes(w))) this.finish();
    }, easeIn);
  },
  finish() {
    this.done = true;
    this.item.stickersDone = true;
    Sound.sfx.sparkle();
    Focus.setStep(2);
    Focus.hint('All the right warnings ♡');
    setTimeoutGame(0.7, () => Focus.exit('ok'));
  },
  cancel() {
    if (this.done) return;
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
      this.tilt = smooth(this.tilt, -0.6, 9, dt);
      this.placeStock(dt);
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
      Arms.reach(Arms.right, W.cyl.group.localToWorld(V3(0, 0.1, 0.03)), 0.05, -1.3);
      Arms.reach(Arms.left, this.bottle.group.localToWorld(V3(0, 0.05, VIAL_R + 0.014)), 0.05, 1.45);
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

// ---------- will-call pickup: card reader + rip-off receipt ----------
// Opens when the player holds a pre-made pickup bag and talks to the customer. The player
// taps the card reader, then drags across the perforation to tear off the receipt. The
// bag then flies to the customer and the order completes.
const PickupView = {
  title: 'Ring up the pickup',
  steps: ['Click the card reader to take payment', 'Click and drag across the receipt to tear it off'],
  keys: [['Mouse', 'point'], ['Click', 'tap / tear'], ['Q', 'step back']],
  sens: 0.00026,
  bounds: { u0: -0.18, u1: 0.18, v0: -0.11, v1: 0.11 },
  begin() {
    const h = releaseHand();
    this.heldBag = h;
    this.order = G.order;
    this.customer = G.customer;
    this.stage = 'reader'; // 'reader' -> 'approving' -> 'receipt' -> 'ripping' -> 'done'
    this.rip = 0;
    this.t = 0;
    this.base = V3(-0.1, 1.042, 1.5);
    // Park the bag on the counter next to the reader until the receipt is torn off.
    if (h && h.bag && h.bag.group) {
      scene.attach(h.bag.group);
      h.bag.group.userData.baseScale = null;
      h.bag.group.position.set(this.base.x - 0.26, this.base.y, this.base.z);
      h.bag.group.rotation.set(0, Math.PI, 0);
    }
    // The card reader itself.
    this.reader = new THREE.Group();
    this.reader.position.set(this.base.x + 0.04, this.base.y + 0.01, this.base.z);
    scene.add(this.reader);
    const body = rbox(this.reader, 0.12, 0.028, 0.18, 0.008, mat('#2d313a', { roughness: 0.6 }), 0, 0.014, 0);
    body.castShadow = true;
    rbox(this.reader, 0.1, 0.004, 0.075, 0.004, mat('#5fae6f', { roughness: 0.4 }), 0, 0.03, -0.045);
    // Reader screen texture — rotated 180° in UV to read naturally from the camera's
    // top-down angle, same as the receipt below.
    const screenC = makeCanvas(320, 180);
    this.screenCtx = screenC.getContext('2d');
    this.screenTex = canvasTex(screenC);
    this.screenTex.center.set(0.5, 0.5);
    this.screenTex.rotation = Math.PI;
    const screen = addMesh(this.reader, new THREE.PlaneGeometry(0.098, 0.06), new THREE.MeshStandardMaterial({ map: this.screenTex, emissive: '#2d6b5a', emissiveIntensity: 0.7, roughness: 0.3 }), 0, 0.03, 0.03, { rx: -Math.PI / 2, cast: false });
    this.screen = screen;
    this.drawScreen('TAP TO PAY');
    // Keypad dots (decorative).
    for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) {
      const key = rbox(this.reader, 0.018, 0.005, 0.012, 0.002, mat('#e2e5ec', { roughness: 0.6 }), (c - 1) * 0.024, 0.032, 0.056 + r * 0.016, { cast: false });
      key.castShadow = false;
    }
    // Receipt: starts hidden, slides out when approved. The texture is rotated 180° in UV
    // space so the printed side reads naturally from the camera's top-down angle.
    const recT = canvasTex(drawPickupReceipt(this.order));
    recT.center.set(0.5, 0.5);
    recT.rotation = Math.PI;
    this.receipt = addMesh(this.reader, new THREE.PlaneGeometry(0.1, 0.16), new THREE.MeshStandardMaterial({ map: recT, roughness: 0.85, side: THREE.DoubleSide }), 0, 0.033, -0.14, { rx: -Math.PI / 2, cast: false });
    this.receipt.visible = false;
    this.receipt.castShadow = false;
    Focus.setPlane(this.base.clone().add(V3(0, 0.1, 0)), V3(-1, 0, 0), V3(0, 0, -1));
    Focus.cursor.u = 0.0;
    Focus.cursor.v = -0.02;
    Arms.pose(Arms.right, 'point');
    Arms.hide(Arms.left);
  },
  drawScreen(text, approved) {
    const g = this.screenCtx;
    g.fillStyle = approved ? '#2f8c6a' : '#121b26';
    g.fillRect(0, 0, 320, 180);
    g.fillStyle = approved ? '#fbfaf6' : '#9ad6c6';
    g.font = `800 42px ${FONT}`;
    g.textAlign = 'center';
    g.fillText(text, 160, 108);
    if (approved) {
      g.strokeStyle = '#fbfaf6';
      g.lineWidth = 6;
      g.beginPath();
      g.moveTo(110, 140);
      g.lineTo(140, 164);
      g.lineTo(206, 108);
      g.stroke();
    }
    this.screenTex.needsUpdate = true;
  },
  camera() {
    const b = this.base;
    return { pos: V3(b.x - 0.08, b.y + 0.68, b.z - 0.5), target: V3(b.x, b.y + 0.05, b.z), fov: 42 };
  },
  update(dt) {
    this.t += dt;
    const c = Focus.cursor;
    Arms.touch(Arms.right, Focus.toWorld(c.u, c.v, 0.02), -1.2);
    if (this.stage === 'reader') {
      const over = Math.hypot(c.u - 0.06, c.v + 0.01) < 0.05;
      Focus.setStep(0);
      Focus.hint(over ? 'Click the reader — card is already tapped' : 'Point at the card reader to ring up the payment');
    } else if (this.stage === 'approving') {
      // brief delay while the "approved" state displays, then the receipt rolls out
      if (this.t > this.approveT + 0.9) {
        this.stage = 'receipt';
        this.receipt.visible = true;
        this.receipt.position.z = -0.065;
        this.ripStart = this.t;
        Sound.sfx.paper();
      }
      Focus.hint('Approved ✓ · receipt printing...');
    } else if (this.stage === 'receipt' || this.stage === 'ripping') {
      // Slide the receipt out. Receipt center sits at reader-local z=-0.14 fully extended.
      const extend = Math.min(1, (this.t - this.ripStart) / 0.8);
      this.receipt.position.z = -0.065 + extend * -0.09;
      if (this.stage === 'receipt' && extend >= 1) this.stage = 'ripping';
      Focus.setStep(1);
      if (this.stage === 'ripping') {
        if (this.drag) {
          this.rip = Math.max(this.rip, Math.min(1, (c.u - this.drag.u0) / 0.14));
          this.receipt.rotation.set(-Math.PI / 2, 0, this.rip * -0.25);
          this.receipt.position.y = 0.033 + this.rip * 0.015;
          if (this.rip >= 0.95) this.finishRip();
        }
        Focus.hint(this.drag ? 'Tear across to the right...' : 'Click on the receipt, then drag right to tear it off');
      } else {
        Focus.hint('Receipt is printing...');
      }
    }
  },
  onDown(btn) {
    if (btn !== 0) return;
    const c = Focus.cursor;
    if (this.stage === 'reader') {
      const over = Math.hypot(c.u - 0.06, c.v + 0.01) < 0.05;
      if (!over) return;
      this.stage = 'approving';
      this.approveT = this.t;
      this.drawScreen('APPROVED', true);
      Sound.sfx.beep();
      setTimeoutGame(0.3, () => Sound.sfx.coin());
    } else if (this.stage === 'ripping') {
      // Start the rip if the cursor is on the receipt (left half).
      if (c.u < 0 && c.v < 0.05) this.drag = { u0: c.u };
    }
  },
  onUp(btn) {
    if (btn !== 0) return;
    if (this.drag && this.rip < 0.95) {
      // Not torn enough: reset for another try.
      this.drag = null;
      this.rip = 0;
      this.receipt.rotation.set(-Math.PI / 2, 0, 0);
      this.receipt.position.y = 0.033;
    } else if (this.drag) {
      this.drag = null;
    }
  },
  finishRip() {
    if (this.stage === 'done') return;
    this.stage = 'done';
    Sound.sfx.paper();
    Focus.setStep(2);
    Focus.hint('Receipt torn off ♡');
    setTimeoutGame(0.6, () => Focus.exit('ok'));
  },
  cancel() {
    if (this.stage === 'done') return;
    Focus.exit('cancel');
  },
  end(result) {
    scene.remove(this.reader);
    if (result !== 'ok' && this.heldBag) {
      holdItem({ type: 'pickup', bag: this.heldBag.bag, obj: this.heldBag.bag.group });
    }
  },
  after(result) {
    if (result === 'ok') handPickupBagToCustomer(this.heldBag.bag, this.customer, this.order);
    refreshOrderCard();
  },
};
