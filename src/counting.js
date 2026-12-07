// ---------- counting tray: pour, count by fives, close the lid, tip out extras, pour into the bottle ----------
const TRAY = { uMin: -0.236, uMax: 0.236, vMin: -0.156, vMax: 0.156, div: 0.106 };
const SLOT_COLS = [0.128, 0.154, 0.18, 0.206];
const SLOT_ROWS = 15;
const TROUGH_CAP = SLOT_COLS.length * SLOT_ROWS;
const MAX_TRAY_PILLS = 170;
const SPOUT = new THREE.Vector3(0.2, 0.012, -0.168);

function slotPos(i) {
  const col = Math.floor(i / SLOT_ROWS);
  const row = i % SLOT_ROWS;
  const grp = Math.floor(row / 5);
  return { u: SLOT_COLS[col], v: -0.135 + row * 0.0178 + grp * 0.007 };
}

// Stainless counting spatula: flat blade with a long straight pushing edge and a rounded tip,
// a short bent tang, and a smooth turned handle (two cones joined at the middle).
function makeCountingSpatula() {
  const g = new THREE.Group();
  const steel = new THREE.MeshPhysicalMaterial({ color: '#f2f4f7', metalness: 0.75, roughness: 0.3, clearcoat: 0.5, emissive: '#3a3c40', emissiveIntensity: 0.25 });
  const L = 0.1, w = 0.021;
  const s = new THREE.Shape();
  s.moveTo(-L / 2 + w / 2, -w / 2);
  s.lineTo(L / 2, -w / 2);
  s.quadraticCurveTo(L / 2 + 0.008, -w / 2, L / 2 + 0.014, -0.0045);
  s.lineTo(L / 2 + 0.014, 0.0045);
  s.quadraticCurveTo(L / 2 + 0.008, w / 2, L / 2, w / 2);
  s.lineTo(-L / 2 + w / 2, w / 2);
  s.absarc(-L / 2 + w / 2, 0, w / 2, Math.PI / 2, Math.PI * 1.5, false);
  const bg = new THREE.ExtrudeGeometry(s, { depth: 0.0012, bevelEnabled: true, bevelThickness: 0.0003, bevelSize: 0.0004, bevelSegments: 2, curveSegments: 20 });
  bg.rotateX(-Math.PI / 2);
  const blade = new THREE.Mesh(bg, steel);
  blade.position.y = 0.0006;
  blade.castShadow = true;
  g.add(blade);
  const tang = new THREE.Group();
  tang.position.set(L / 2 + 0.012, 0.0012, 0);
  tang.rotation.z = 0.42;
  g.add(tang);
  const tm = new THREE.Mesh(roundedBoxGeo(0.034, 0.0018, 0.009, 0.0008, 2), steel);
  tm.position.x = 0.017;
  tm.castShadow = true;
  tang.add(tm);
  const prof = [];
  const HL = 0.088;
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    const r = t < 0.55 ? lerp(0.0042, 0.0085, t / 0.55) : lerp(0.0085, 0.0058, (t - 0.55) / 0.45);
    prof.push(new THREE.Vector2(r, t * HL));
  }
  prof.unshift(new THREE.Vector2(0.0001, 0));
  prof.push(new THREE.Vector2(0.0001, HL));
  const hg = new THREE.LatheGeometry(prof, 32);
  hg.rotateZ(-Math.PI / 2);
  const handle = new THREE.Mesh(hg, new THREE.MeshPhysicalMaterial({ color: '#5d8fcf', roughness: 0.35, clearcoat: 0.6 }));
  handle.position.x = 0.032;
  handle.castShadow = true;
  tang.add(handle);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.0062, 0.0011, 10, 28), steel);
  ring.position.x = 0.032 + 0.012;
  ring.rotation.y = Math.PI / 2;
  tang.add(ring);
  const grip = new THREE.Object3D();
  grip.position.set(0.032 + HL * 0.52, 0, 0);
  tang.add(grip);
  return { group: g, grip, L };
}

const CountView = (() => {
  const C = {
    phase: 'idle',
    pills: [],
    captured: [],
    poured: 0,
    med: -1,
    stock: null,
    vial: null,
    item: null,
    pouring: false,
    pourAcc: 0,
    stockTilt: 0,
    tilt: 0,
    tiltT: 0,
    lidAnim: false,
    time: 0,
    spat: { u: -0.05, v: 0.06, pu: 0, pv: 0, ang: -Math.PI / 2, h: 0.03 },
  };
  let tray = null, root = null, spatula = null;
  const tmpV = new THREE.Vector3();

  function setup(trayObj) {
    tray = trayObj;
    root = new THREE.Group();
    tray.body.add(root);
    spatula = makeCountingSpatula();
    spatula.group.visible = false;
    tray.group.add(spatula.group);
  }

  const view = {
    title: 'Count the pills',
    steps: [
      'Hold <b>Space</b> to pour pills onto the tray',
      'Slide them into the side channel with the spatula',
      'Click the lid to close it when the count is right',
      'Hold the mouse and drag <b>left</b> to tip the extras back',
      'Hold the mouse and drag <b>right</b> to pour into the bottle',
    ],
    keys: [['Space', 'pour'], ['Hold + drag', 'spatula'], ['Right-click', 'slide one back'], ['X', 'slide all back'], ['L', 'lid'], ['C', 'hide counter'], ['Q', 'put away']],
    sens: 0.00036,
    counter: true,
    bounds: { u0: -0.225, u1: 0.37, v0: -0.145, v1: 0.15 },
    begin() {
      // the stock bottle is either in your hand or already standing on the tray's coaster
      const held = G.hand && G.hand.type === 'stock' ? releaseHand() : null;
      const h = held || G.stationStock;
      if (!held) G.stationStock = null;
      C.stock = h.stock;
      C.med = h.stock.med;
      C.vial = G.stationVial;
      C.item = C.vial.data.item;
      C.pills = [];
      C.captured = [];
      C.poured = 0;
      C.pourAcc = 0;
      C.stockTilt = 0;
      C.tilt = C.tiltT = 0;
      C.opened = false;
      C.reached = false;
      C.phase = 'count';
      C.spat.u = C.spat.pu = -0.04;
      C.spat.v = C.spat.pv = 0.07;
      C.spat.ang = -Math.PI / 2;
      tray.lidPivot.rotation.z = LID_OPEN;
      C.stock.group.userData.baseScale = null;
      flyTo(C.stock.group, tray.group, tray.stockSpot, new THREE.Quaternion(), 0.5);
      tray.group.updateMatrixWorld(true);
      Focus.setPlane(tray.group.localToWorld(V3(0, 0, 0)), tray.group.localToWorld(V3(1, 0, 0)).sub(tray.group.localToWorld(V3(0, 0, 0))), tray.group.localToWorld(V3(0, 0, 1)).sub(tray.group.localToWorld(V3(0, 0, 0))));
      Focus.cursor.u = -0.04;
      Focus.cursor.v = 0.07;
      spatula.group.visible = true;
      Arms.pose(Arms.right, 'grip');
      Arms.pose(Arms.left, 'relaxed');
      W.deskSpot.intensity = 1.6;
      refreshRef();
    },
    camera() {
      return camFor('count');
    },
    update(dt) {
      update(dt);
    },
    onDown(btn) {
      if (btn === 2) uncaptureLast();
      if (btn === 0 && C.phase === 'count' && Focus.cursor.u > TRAY.uMax + 0.01) closeLid();
    },
    onUp(btn) {
      if (btn === 0) C.tiltT = 0;
    },
    onMove(du, dv, rdu) {
      if (C.phase === 'tilt' && Focus.cursor.down) C.tiltT = clamp(C.tiltT + rdu * 6.5, -0.48, 0.48);
    },
    onKey(code, down) {
      if (code === 'Space') C.pouring = down;
      if (!down) return;
      if (code === 'KeyX') uncaptureAll();
      if (code === 'KeyL' || code === 'Enter') {
        if (C.phase === 'count') closeLid();
        else if (C.phase === 'tilt' && C.poured === 0) openLid();
      }
      if (code === 'KeyC') refreshCounter(true);
    },
    cancel() {
      if (C.phase !== 'count') return;
      C.phase = 'leaving';
      const sm = mouthWorld();
      funnelList(C.pills.slice(), sm, 0.005).then(() => {
        C.pills = [];
        C.captured = [];
        Focus.exit('cancel');
      });
    },
    end() {
      spatula.group.visible = false;
      W.deskSpot.intensity = 2.6;
      tray.body.rotation.set(0, 0, 0);
      tray.body.position.set(0, 0, 0);
      tray.lidPivot.rotation.z = LID_OPEN;
    },
    after(result) {
      const s = C.stock;
      s.cap.visible = true;
      if (result === 'cancel') {
        holdItem({ type: 'stock', med: s.med, stock: s, obj: s.group });
      } else {
        C.vial.data.med = C.med;
        C.vial.data.count = C.poured;
        if (C.item) C.item.counted = true;
        returnStockToShelf(s);
        const med = C.med;
        setTimeoutGame(1.2, () => maybeDeplete(med));
        toast(`${C.poured} ${MEDS[C.med].name} in the bottle. Cap it next!`);
      }
      refreshOrderCard();
    },
  };

  function camFor(phase) {
    const g = tray.group;
    if (phase === 'tilt') {
      const p = g.localToWorld(V3(0.03, 0.5, 0.3)), t = g.localToWorld(V3(0.03, 0.0, -0.045));
      return { pos: p, target: t, fov: 44 };
    }
    const p = g.localToWorld(V3(0.02, 0.44, 0.2)), t = g.localToWorld(V3(0.02, 0.0, 0.005));
    return { pos: p, target: t, fov: 42 };
  }

  function mouthWorld() {
    C.stock.group.updateMatrixWorld(true);
    return C.stock.group.localToWorld(C.stock.mouth.clone().add(V3(0, 0.01, 0)));
  }

  function spawnPill() {
    const m = makePillMesh(C.med);
    root.add(m);
    C.stock.group.updateMatrixWorld(true);
    tmpV.copy(C.stock.mouth);
    C.stock.group.localToWorld(tmpV);
    tray.body.worldToLocal(tmpV);
    const p = {
      mesh: m,
      u: tmpV.x + rand(-0.006, 0.006),
      v: tmpV.z + rand(-0.012, 0.012),
      y: Math.max(0.01, tmpV.y),
      vu: rand(0.08, 0.32),
      vv: rand(-0.14, 0.14),
      vy: rand(-0.3, 0),
      ang: rand(0, Math.PI * 2),
      av: rand(-14, 14),
      r: PILL.r[C.med],
      rest: PILL.rest[C.med],
      state: 'fall',
      tilt: rand(0.4, 1.2),
      pushT: -9,
    };
    C.pills.push(p);
    syncMesh(p);
  }

  function syncMesh(p) {
    p.mesh.position.set(p.u, p.rest + p.y, p.v);
    p.mesh.rotation.set(0, -p.ang, 0);
    if (p.state === 'fall' && p.y > 0.004) p.mesh.rotation.x = p.tilt * (p.y / 0.06);
  }

  function capture(p) {
    p.state = 'captured';
    const idx = C.captured.length;
    C.captured.push(p);
    const s = slotPos(idx);
    const fu = p.u, fv = p.v, fa = p.ang;
    const ta = Math.round(fa / Math.PI) * Math.PI;
    tween(0.2, (k) => {
      if (p.state !== 'captured') return;
      p.mesh.position.set(lerp(fu, s.u, k), p.rest + Math.sin(k * Math.PI) * 0.012, lerp(fv, s.v, k));
      p.mesh.rotation.set(0, -lerp(fa, ta, k), 0);
    }, null, easeOut);
    p.u = s.u;
    p.v = s.v;
    const n = C.captured.length;
    Sound.sfx.tick(n);
    if (n % 5 === 0) {
      Sound.sfx.chime();
      pulseCount();
    }
    if (n === C.item.qty && !C.reached) {
      C.reached = true;
      setTimeoutGame(0.15, () => Sound.sfx.sparkle());
    }
    if (n !== C.item.qty) C.reached = false;
  }

  function uncaptureLast() {
    if (C.phase !== 'count' || !C.captured.length) return;
    const p = C.captured.pop();
    p.state = 'tray';
    p.pushT = -9;
    p.u = TRAY.div - 0.03;
    p.vu = -0.25;
    p.vv = rand(-0.05, 0.05);
    p.y = 0.004;
    p.vy = 0;
    Sound.sfx.untick();
    C.reached = false;
  }
  function uncaptureAll() {
    if (C.phase !== 'count' || !C.captured.length) return;
    while (C.captured.length) {
      const p = C.captured.pop();
      p.state = 'tray';
      p.pushT = -9;
      p.u = TRAY.div - 0.02 - Math.random() * 0.04;
      p.vu = rand(-0.35, -0.12);
      p.vv = rand(-0.05, 0.05);
      p.y = 0.003;
    }
    Sound.sfx.untick();
    C.reached = false;
  }

  async function closeLid() {
    if (C.phase !== 'count' || C.lidAnim) return;
    if (!C.captured.length) {
      Focus.hint('Count some pills into the channel first');
      return;
    }
    C.lidAnim = true;
    C.pouring = false;
    Arms.pose(Arms.right, 'point');
    await tweenP(0.4, (k) => (tray.lidPivot.rotation.z = lerp(LID_OPEN, 0, k)), easeIn);
    Sound.sfx.lid();
    C.lidAnim = false;
    C.phase = 'tilt';
    C.tiltT = 0;
    spatula.group.visible = false;
    Arms.pose(Arms.right, 'grip');
    Arms.pose(Arms.left, 'grip');
  }
  async function openLid() {
    if (C.lidAnim) return;
    C.lidAnim = true;
    C.tiltT = 0;
    await tweenP(0.35, (k) => (tray.lidPivot.rotation.z = lerp(0, LID_OPEN, k)));
    C.lidAnim = false;
    C.phase = 'count';
    spatula.group.visible = true;
    Arms.pose(Arms.left, 'relaxed');
  }

  function step(h, su, sv, svu, svv, down) {
    const pills = C.pills;
    const n = pills.length;
    const ga = C.phase === 'tilt' ? 9.8 * 0.55 * Math.sin(C.tilt) : 0;
    const gv = C.phase === 'tilt' && C.tilt > 0 ? -9.8 * 0.4 * Math.sin(C.tilt * 0.45) : 0;
    for (let i = 0; i < n; i++) {
      const p = pills[i];
      if (p.state === 'captured' || p.state === 'anim') continue;
      if (p.state === 'fall') {
        p.y += p.vy * h;
        p.vy -= 9.8 * h;
        if (p.y <= 0) {
          p.y = 0;
          if (p.vy < -0.35) {
            p.vy = -p.vy * 0.28;
            Sound.sfx.clink(0.8);
          } else {
            p.vy = 0;
            p.state = 'tray';
            Sound.sfx.clink(0.5);
          }
        }
      } else {
        p.vu += ga * h;
        p.vv += gv * h;
        const f = Math.exp(-(ga ? 3 : 7.5) * h);
        p.vu *= f;
        p.vv *= f;
        if (!ga && p.vu * p.vu + p.vv * p.vv < 0.000016) {
          p.vu = 0;
          p.vv = 0;
        }
      }
      p.u += p.vu * h;
      p.v += p.vv * h;
      p.ang += p.av * h;
      p.av *= Math.exp(-5 * h);
    }
    for (let i = 0; i < n; i++) {
      const a = pills[i];
      if (a.state === 'captured' || a.state === 'anim') continue;
      for (let j = i + 1; j < n; j++) {
        const b = pills[j];
        if (b.state === 'captured' || b.state === 'anim') continue;
        if (a.state === 'fall' && b.state === 'fall') continue;
        const dx = b.u - a.u, dz = b.v - a.v;
        const rr = a.r + b.r;
        const d2 = dx * dx + dz * dz;
        if (d2 < rr * rr && d2 > 1e-12) {
          const d = Math.sqrt(d2);
          const nx = dx / d, nz = dz / d;
          const ov = (rr - d) * 0.5;
          a.u -= nx * ov;
          a.v -= nz * ov;
          b.u += nx * ov;
          b.v += nz * ov;
          const rv = (b.vu - a.vu) * nx + (b.vv - a.vv) * nz;
          if (rv < 0) {
            const imp = -(1.25 * rv) / 2;
            a.vu -= imp * nx;
            a.vv -= imp * nz;
            b.vu += imp * nx;
            b.vv += imp * nz;
            const pt = Math.max(a.pushT, b.pushT);
            a.pushT = b.pushT = pt;
            const tang = (b.vu - a.vu) * -nz + (b.vv - a.vv) * nx;
            a.av += tang * 60;
            b.av -= tang * 60;
            if (rv < -0.12) Sound.sfx.clink(Math.min(1, -rv * 2));
          }
        }
      }
    }
    if (down) {
      const ang = C.spat.ang;
      const tx = Math.cos(ang), tz = -Math.sin(ang);
      const L = spatula.L / 2 + 0.004;
      for (let i = 0; i < n; i++) {
        const p = pills[i];
        if (p.state !== 'tray') continue;
        const rx = p.u - su, rz = p.v - sv;
        const along = clamp(rx * tx + rz * tz, -L, L);
        const cx = su + tx * along, cz = sv + tz * along;
        const dx = p.u - cx, dz = p.v - cz;
        const dist = Math.hypot(dx, dz);
        const minD = p.r + 0.0018;
        if (dist < minD) {
          let nx, nz;
          if (dist < 1e-6) {
            nx = -tz;
            nz = tx;
          } else {
            nx = dx / dist;
            nz = dz / dist;
          }
          p.u = cx + nx * minD;
          p.v = cz + nz * minD;
          const sn = svu * nx + svv * nz;
          const pn = p.vu * nx + p.vv * nz;
          if (pn < sn) {
            p.vu += nx * (sn - pn);
            p.vv += nz * (sn - pn);
          }
          p.av += (Math.random() - 0.5) * 8;
          p.pushT = C.time;
        }
      }
    }
    for (let i = 0; i < n; i++) {
      const p = pills[i];
      if (p.state === 'captured' || p.state === 'anim') continue;
      if (p.u < TRAY.uMin + p.r) {
        p.u = TRAY.uMin + p.r;
        p.vu = Math.abs(p.vu) * 0.3;
        if (C.phase === 'tilt' && C.tilt < -0.12 && p.state === 'tray') funnel(p);
      }
      if (p.v < TRAY.vMin + p.r) {
        p.v = TRAY.vMin + p.r;
        p.vv = Math.abs(p.vv) * 0.3;
      }
      if (p.v > TRAY.vMax - p.r) {
        p.v = TRAY.vMax - p.r;
        p.vv = -Math.abs(p.vv) * 0.3;
      }
      if (p.u > TRAY.div) {
        const pushed = C.time - p.pushT < 0.6;
        if (p.state === 'tray' && pushed && C.captured.length < TROUGH_CAP && C.phase === 'count') capture(p);
        else {
          p.u = TRAY.div - 0.0005;
          p.vu = -Math.abs(p.vu) * 0.3;
        }
      }
    }
  }

  function arcTo(mesh, target, dur, onDone) {
    const from = new THREE.Vector3();
    mesh.getWorldPosition(from);
    scene.attach(mesh);
    const peak = Math.max(from.y, target.y) + 0.04;
    tween(dur, (k) => {
      const y = (1 - k) * (1 - k) * from.y + 2 * (1 - k) * k * peak + k * k * target.y;
      mesh.position.set(lerp(from.x, target.x, k), y, lerp(from.z, target.z, k));
      mesh.rotation.x += 0.25;
    }, () => {
      scene.remove(mesh);
      onDone && onDone();
    }, easeInOut);
  }
  function funnel(p) {
    p.state = 'anim';
    p.funneled = true;
    arcTo(p.mesh, mouthWorld(), 0.32, () => Math.random() < 0.6 && Sound.sfx.clink(0.6));
  }
  function funnelList(list, target, stagger) {
    if (!list.length) return Promise.resolve();
    return new Promise((resolve) => {
      let left = list.length;
      list.forEach((p, i) => {
        p.state = 'anim';
        setTimeoutGame(i * stagger, () =>
          arcTo(p.mesh, target, 0.35, () => {
            if (Math.random() < 0.5) Sound.sfx.clink(0.6);
            if (--left === 0) resolve();
          })
        );
      });
    });
  }
  function pourOne() {
    let best = 0;
    for (let i = 1; i < C.captured.length; i++) if (C.captured[i].v < C.captured[best].v) best = i;
    const p = C.captured.splice(best, 1)[0];
    p.state = 'anim';
    const from = p.mesh.position.clone();
    tween(0.12, (k) => p.mesh.position.lerpVectors(from, SPOUT, k), () => {
      C.vial.group.updateMatrixWorld(true);
      const vm = C.vial.group.localToWorld(V3(0, VIAL_H + 0.015, 0));
      arcTo(p.mesh, vm, 0.26, () => {
        addVialPill(C.vial, C.med);
        C.poured++;
        Sound.sfx.clink(0.9);
        if (C.poured % 5 === 0) Sound.sfx.tick(C.poured);
      });
    }, linear);
  }

  async function finish() {
    C.phase = 'done';
    C.tiltT = 0;
    await wait(0.5);
    if (C.pills.length) {
      Focus.hint('Tipping the last extras back into the stock bottle');
      await funnelList(C.pills.slice(), mouthWorld(), 0.012);
      C.pills = [];
    }
    burstAt(C.vial.group.localToWorld(V3(0, VIAL_H + 0.03, 0)), 'sparkle', 5, 0.03);
    Sound.sfx.sparkle();
    await wait(0.6);
    Focus.exit('ok');
  }

  function update(dt) {
    C.time += dt;
    const c = Focus.cursor;
    const sp = C.spat;
    const ready = Focus.view && Focus.view.ready;
    // stock bottle pouring
    const wantPour = C.pouring && C.phase === 'count';
    C.stockTilt = smooth(C.stockTilt, wantPour ? 1 : 0, 7, dt);
    const s = C.stock.group;
    if (s.parent === tray.group) {
      const up = tray.stockSpot;
      s.position.set(lerp(up.x, -0.31, C.stockTilt), lerp(up.y, 0.11, C.stockTilt), lerp(up.z, -0.03, C.stockTilt));
      s.rotation.set(0, 0, lerp(0, -1.9, C.stockTilt));
      if (C.stockTilt > 0.15) C.opened = true;
      C.stock.cap.visible = !C.opened;
    }
    if (wantPour && C.stockTilt > 0.85 && C.pills.length < MAX_TRAY_PILLS) {
      C.pourAcc += dt * 16;
      while (C.pourAcc >= 1) {
        C.pourAcc -= 1;
        spawnPill();
      }
    }
    // tray tilt
    C.tilt = smooth(C.tilt, C.phase === 'tilt' ? C.tiltT : 0, 8, dt);
    const b = tray.body;
    b.rotation.z = -C.tilt;
    b.rotation.x = C.tilt > 0 ? -C.tilt * 0.45 : 0;
    b.position.y = 0.25 * Math.abs(Math.sin(C.tilt)) + (C.tilt > 0 ? 0.17 * Math.sin(C.tilt * 0.45) : 0);
    // spatula follows the cursor
    const pu = sp.u, pv = sp.v;
    const overChannel = c.u > TRAY.div + 0.03;
    if (C.phase === 'count') {
      sp.u = c.u;
      sp.v = c.v;
      if (c.down && !overChannel) {
        // keep the whole blade inside the tray walls and left of the ridge while it is pressed down
        const ca = Math.abs(Math.cos(sp.ang)), sa = Math.abs(Math.sin(sp.ang));
        const eu = ca * (spatula.L / 2 + 0.012) + sa * 0.0115, ev = sa * (spatula.L / 2 + 0.012) + ca * 0.0115;
        sp.u = clamp(sp.u, TRAY.uMin + eu, TRAY.div - 0.002 - eu);
        sp.v = clamp(sp.v, TRAY.vMin + ev, TRAY.vMax - ev);
      }
    }
    const vu = (sp.u - pu) / Math.max(dt, 1e-4), vv = (sp.v - pv) / Math.max(dt, 1e-4);
    const spd = Math.hypot(vu, vv);
    const down = c.down && C.phase === 'count' && !overChannel;
    if (spd > 0.05 && down) {
      const nu = vu / spd, nv = vv / spd;
      let tu = -nv, tv = nu;
      if (tv < 0 || (Math.abs(tv) < 0.15 && tu < 0)) {
        tu = -tu;
        tv = -tv;
      }
      const tA = Math.atan2(-tv, tu);
      let d = tA - sp.ang;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      sp.ang += d * (1 - Math.exp(-9 * dt));
    }
    sp.h = smooth(sp.h, down ? 0 : 0.03, 18, dt);
    sp.tilt = smooth(sp.tilt || 0.12, down ? 0.28 : 0.12, 14, dt);
    spatula.group.rotation.order = 'YXZ';
    spatula.group.rotation.set(sp.tilt, sp.ang, 0);
    spatula.group.position.set(sp.u, 0.0016 + sp.h + Math.sin(sp.tilt) * 0.0108, sp.v);
    // physics
    const subs = Math.min(10, Math.max(2, Math.ceil(dt / (1 / 240))));
    const h = dt / subs;
    for (let k = 1; k <= subs; k++) {
      const t = k / subs;
      step(h, lerp(pu, sp.u, t), lerp(pv, sp.v, t), vu, vv, down && sp.h < 0.008);
    }
    if (C.pills.some((p) => p.funneled)) C.pills = C.pills.filter((p) => !p.funneled);
    for (const p of C.pills) if (p.state === 'tray' || p.state === 'fall') syncMesh(p);
    // pour into the vial
    if (C.phase === 'tilt' && C.tilt > 0.15 && C.captured.length) {
      C.pourAcc += dt * (3 + 26 * clamp((C.tilt - 0.15) / 0.28, 0, 1));
      while (C.pourAcc >= 1 && C.captured.length) {
        C.pourAcc -= 1;
        pourOne();
      }
    } else if (C.phase === 'tilt') C.pourAcc = 0;
    if (C.phase === 'tilt' && !C.captured.length && C.poured > 0) finish();
    // hands
    placeHands();
    // camera
    if (ready && !Focus.view.leaving) {
      const tp = camFor(C.phase === 'tilt' || C.phase === 'done' ? 'tilt' : 'count');
      const k = 1 - Math.exp(-3 * dt);
      camera.position.lerp(tp.pos, k);
      const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(camera.position, tp.target, UP));
      camera.quaternion.slerp(q, k);
      camera.fov = lerp(camera.fov, tp.fov, k);
      camera.updateProjectionMatrix();
    }
    refreshCounter(false);
    refreshSteps();
  }

  function placeHands() {
    const body = tray.body;
    body.updateMatrixWorld(true);
    if (C.phase === 'count' && spatula.group.visible) {
      spatula.group.updateMatrixWorld(true);
      const gw = new THREE.Vector3();
      spatula.grip.getWorldPosition(gw);
      Arms.reach(Arms.right, gw, 0.055, -0.5);
    } else {
      Arms.pose(Arms.right, 'grip');
      Arms.reach(Arms.right, body.localToWorld(V3(0.25, 0.012, 0.09)), 0.07, -1.1);
    }
    if (C.stockTilt > 0.2 && C.phase === 'count') {
      Arms.pose(Arms.left, 'grip');
      Arms.reach(Arms.left, C.stock.group.localToWorld(V3(0, 0.06, 0.0)), 0.06, 1.3);
    } else if (C.phase === 'tilt' || C.phase === 'done') {
      Arms.pose(Arms.left, 'grip');
      Arms.reach(Arms.left, body.localToWorld(V3(-0.25, 0.012, 0.09)), 0.07, 1.1);
    } else {
      Arms.pose(Arms.left, 'relaxed');
      Arms.reach(Arms.left, tray.group.localToWorld(V3(-0.2, 0.02, 0.21)), 0.09, 0.4);
    }
  }

  function pulseCount() {
    const el = $('countNum');
    el.classList.remove('pulse');
    void el.offsetWidth;
    el.classList.add('pulse');
  }
  let lastKey = '';
  function refreshCounter(force) {
    const inTilt = C.phase === 'tilt' || C.phase === 'done';
    const n = inTilt ? C.poured : C.captured.length;
    const tgt = C.item.qty;
    const key = `${n}|${tgt}|${G.showCount}|${C.phase}|${C.pills.length > 0}`;
    if (!force && key === lastKey) return;
    lastKey = key;
    $('countNum').textContent = G.showCount ? `${n}` : '·  ·  ·';
    $('countTarget').textContent = inTilt ? `of ${C.captured.length + C.poured} in the bottle` : `of ${tgt}`;
    const ok = C.captured.length + C.poured === tgt;
    $('countNum').classList.toggle('ok', ok && G.showCount);
    $('countNum').classList.toggle('over', C.captured.length + C.poured > tgt && G.showCount);
  }
  function refreshSteps() {
    const n = C.captured.length, tgt = C.item.qty;
    let st, hint;
    if (C.phase === 'count') {
      if (!C.pills.length && !n) {
        st = 0;
        hint = 'Hold Space to tip the stock bottle';
      } else if (n < tgt) {
        st = 1;
        hint = Focus.cursor.down ? `Sweep groups of five to the right. ${tgt - n} to go` : 'Hold the left mouse button to put the spatula down';
      } else if (n > tgt) {
        st = 1;
        hint = 'A few too many. Right-click to slide one back';
      } else {
        st = 2;
        hint = `That's ${tgt}! Click the lid on the right (or press L)`;
      }
    } else if (C.phase === 'tilt') {
      if (C.pills.length) {
        st = 3;
        hint = 'Hold the mouse and drag left to tip extras into the stock bottle';
      } else {
        st = 4;
        hint = C.tilt > 0.15 ? 'Pouring...' : 'Hold the mouse and drag right to pour into the bottle';
      }
    } else {
      st = 5;
      hint = 'All done!';
    }
    Focus.setStep(st);
    Focus.hint(hint);
  }
  function refreshRef() {
    const lm = MEDS[C.item.med], sm = MEDS[C.med];
    const match = C.item.med === C.med;
    $('focusRef').innerHTML = `<div class="lbl-head">Label</div><div class="lbl-name"><span class="sw" style="background:${lm.color}"></span>${lm.name} × ${C.item.qty}</div><div class="lbl-sub">${lm.colorName} ${SHAPE_WORD[lm.shape]}</div><div class="lbl-head" style="margin-top:6px">On the tray</div><div class="lbl-name"><span class="sw" style="background:${sm.color}"></span>${sm.name}</div><div class="lbl-sub ${match ? 'good' : 'bad'}">${match ? '✓ matches the label' : '✗ not what the label says'}</div>`;
  }

  return {
    setup,
    view,
    get state() {
      return C;
    },
    closeLid,
    uncaptureLast,
    uncaptureAll,
  };
})();

// timers that follow game time (so they pause with the game)
function setTimeoutGame(sec, fn) {
  if (sec <= 0) {
    fn();
    return;
  }
  tween(sec, () => {}, fn, linear);
}

// move an object from wherever it is to a spot inside another parent, with a little arc
function flyTo(obj, parent, localPos, localQuat, dur = 0.45, arc = 0.08) {
  return new Promise((resolve) => {
    const scn = obj.parent ? findScene(obj) : null;
    if (scn) scn.attach(obj);
    const fromP = obj.position.clone();
    const fromQ = obj.quaternion.clone();
    const fromS = obj.scale.clone();
    parent.updateMatrixWorld(true);
    const toP = parent.localToWorld(localPos.clone());
    const pq = new THREE.Quaternion();
    parent.getWorldQuaternion(pq);
    const toQ = pq.clone().multiply(localQuat || new THREE.Quaternion());
    const ps = new THREE.Vector3();
    parent.getWorldScale(ps);
    tween(dur, (k) => {
      obj.position.lerpVectors(fromP, toP, k);
      obj.position.y += Math.sin(k * Math.PI) * arc;
      obj.quaternion.slerpQuaternions(fromQ, toQ, k);
      obj.scale.lerpVectors(fromS, ps.clone().multiply(obj.userData.baseScale || new THREE.Vector3(1, 1, 1)), k);
    }, () => {
      parent.attach(obj);
      obj.position.copy(localPos);
      obj.quaternion.copy(localQuat || new THREE.Quaternion());
      if (obj.userData.baseScale) obj.scale.copy(obj.userData.baseScale);
      else obj.scale.set(1, 1, 1);
      resolve();
    });
  });
}
function findScene(o) {
  let p = o;
  while (p.parent) p = p.parent;
  return p.isScene ? p : null;
}
