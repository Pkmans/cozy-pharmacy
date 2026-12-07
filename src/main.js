// ---------- game state ----------
const G = {
  mode: 'start',
  paused: false,
  hand: null,
  order: null,
  customer: null,
  stationVial: null,
  stationStock: null, // a stock bottle set down on the tray's coaster
  liquidBottle: null,
  labelQueue: [],
  basket: [],
  pickupBag: null, // the one currently-held pre-made bag for a will-call customer
  pickupBags: [], // the queued ready-made bags sitting on the Pick-up wall
  pickupQueue: [], // bags whose customer is already on the way
  xp: 0,
  phoneRing: false,
  ringT: 0,
  printing: false,
  showCount: true,
  noLock: false,
  hasLocked: false, // we've acquired pointer lock at least once; a later lock failure is just the ~1s post-Escape cooldown, not an unsupported browser
  locked: false,
  clock: 960,
  day: 1,
  rain: 1,
  nextCustomerIn: -1,
  catCooldown: 0,
  chatCooldown: 0,
  rxNo: 41020,
  stats: { served: 0, perfect: 0, tips: 0 },
  dayStats: { served: 0, perfect: 0, tips: 0 },
  usedNames: new Set(),
  lastMed: -1,
  t: 0,
};
const $ = (id) => document.getElementById(id);

// ---------- renderer / scene ----------
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.84;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.02, 220);
camera.rotation.order = 'YXZ';
scene.add(camera);
initPills();
const W = buildWorld(scene);
// one holder per hand; `handHolder` is whichever hand is active right now
const holders = { left: new THREE.Group(), right: new THREE.Group() };
holders.left.position.set(-0.21, -0.2, -0.46);
holders.right.position.set(0.21, -0.2, -0.46);
camera.add(holders.left, holders.right);
const handHolder = {
  get group() {
    return holders[G.side];
  },
};
Arms.setup(scene, camera);
Focus.setup(scene, camera);
CountView.setup(W.tray);
setupEnvironment();
const hitList = [];
scene.traverse((o) => {
  if (o.userData.interact) hitList.push(o);
});
setupChores(scene, hitList);

// ---------- player ----------
// y and vy track a simple jump: the floor is y=0, the camera rides at 1.62 above it.
const P = { x: 0.4, z: -0.1, y: 0, vy: 0, yaw: Math.PI, pitch: -0.12, vx: 0, vz: 0, bob: 0, stepAcc: 0, onGround: true };
const GRAVITY = 12;
const JUMP_V = 4.4;
const keys = {};
const RADIUS = 0.28;
function collide() {
  P.x = clamp(P.x, -6.95 + RADIUS, 6.95 - RADIUS);
  P.z = clamp(P.z, -5.95 + RADIUS, 5.7);
  for (const c of W.colliders) {
    const x0 = c.x0 - RADIUS, x1 = c.x1 + RADIUS, z0 = c.z0 - RADIUS, z1 = c.z1 + RADIUS;
    if (P.x > x0 && P.x < x1 && P.z > z0 && P.z < z1) {
      const dl = P.x - x0, dr = x1 - P.x, dn = P.z - z0, df = z1 - P.z;
      const m = Math.min(dl, dr, dn, df);
      if (m === dl) P.x = x0;
      else if (m === dr) P.x = x1;
      else if (m === dn) P.z = z0;
      else P.z = z1;
    }
  }
}
function updatePlayer(dt) {
  const f = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
  const s = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
  const fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw);
  const rx = Math.cos(P.yaw), rz = -Math.sin(P.yaw);
  let mx = fx * f + rx * s, mz = fz * f + rz * s;
  const len = Math.hypot(mx, mz);
  if (len > 0) {
    mx /= len;
    mz /= len;
  }
  const speed = keys.ShiftLeft || keys.ShiftRight ? 3.9 : 2.1;
  P.vx = smooth(P.vx, mx * speed, 9, dt);
  P.vz = smooth(P.vz, mz * speed, 9, dt);
  P.x += P.vx * dt;
  P.z += P.vz * dt;
  collide();
  const sp = Math.hypot(P.vx, P.vz);
  P.bob += sp * dt * (sp > 3 ? 4.2 : 5.2);
  P.stepAcc += sp * dt;
  if (P.stepAcc > (sp > 3 ? 0.8 : 0.62)) {
    P.stepAcc = 0;
    Sound.sfx.step();
  }
  // Jump: Space starts an upward hop when the foot is on the ground. Gravity
  // brings the camera back down; the head bob only applies while grounded.
  if (P.onGround && keys.Space) {
    P.vy = JUMP_V;
    P.onGround = false;
    Sound.sfx.step();
  }
  if (!P.onGround) {
    P.vy -= GRAVITY * dt;
    P.y += P.vy * dt;
    if (P.y <= 0) {
      P.y = 0;
      P.vy = 0;
      P.onGround = true;
      Sound.sfx.step();
    }
  }
  const bobY = P.onGround ? Math.sin(P.bob) * (sp > 3 ? 0.032 : 0.02) * Math.min(1, sp / 2) : 0;
  camera.position.set(P.x, 1.62 + bobY + P.y, P.z);
  camera.rotation.set(P.pitch, P.yaw, 0, 'YXZ');
  for (const [side, sx] of [['left', -1], ['right', 1]]) holders[side].position.set(sx * (0.21 + Math.cos(P.bob * 0.5) * 0.008 * Math.min(1, sp)), -0.2 + Math.abs(Math.sin(P.bob * 0.5 + (sx < 0 ? 1.2 : 0))) * 0.01 * Math.min(1, sp), -0.46);
}

// ---------- held items ----------
const HAND_POSE = {
  rx: { pos: new THREE.Vector3(-0.03, 0.04, 0.02), quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.5, -0.12, 0.04)), scale: 0.85 },
  vial: { pos: new THREE.Vector3(0.0, -0.06, 0), quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(0.12, 0.35, 0)), scale: 1.15 },
  stock: { pos: new THREE.Vector3(0.0, -0.085, 0), quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(0.1, 0.4, 0)), scale: 1.0 },
  syrup: { pos: new THREE.Vector3(0.0, -0.11, 0), quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(0.1, 0.4, 0)), scale: 0.85 },
  otc: { pos: new THREE.Vector3(0.0, -0.07, 0), quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(0.15, 0.5, 0)), scale: 0.9 },
  restock: { pos: new THREE.Vector3(0.0, -0.085, 0), quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(0.1, 0.4, 0)), scale: 1.0 },
  flu: { pos: new THREE.Vector3(-0.02, -0.03, -0.02), quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(0.15, 0.35, 0)), scale: 1.8 },
  pickup: { pos: new THREE.Vector3(0.0, -0.17, -0.06), quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(0.15, -0.3, 0)), scale: 0.7 },
};
// Two hands. G.hand is the item in the *active* hand (G.side); every prompt and action works with
// that hand, so the rest of the game doesn't need to know there are two. Left click uses the left
// hand, right click the right hand.
G.hands = { left: null, right: null };
G.side = 'right';
Object.defineProperty(G, 'hand', {
  get() {
    return G.hands[G.side];
  },
  set(v) {
    G.hands[G.side] = v;
  },
});
const otherSide = (s) => (s === 'left' ? 'right' : 'left');
// run fn as if `side` were the active hand (used to work out what each click would do)
function withSide(side, fn) {
  const prev = G.side;
  G.side = side;
  try {
    return fn();
  } finally {
    G.side = prev;
  }
}
function mirrorPose(pose, side) {
  if (side === 'right') return { pos: pose.pos, quat: pose.quat };
  const e = new THREE.Euler().setFromQuaternion(pose.quat);
  return { pos: new THREE.Vector3(-pose.pos.x, pose.pos.y, pose.pos.z), quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(e.x, -e.y, -e.z)) };
}
function holdItem(item) {
  // into the active hand, or the other one if that's taken
  let side = G.side;
  if (G.hands[side] && G.hands[side] !== item) side = otherSide(side);
  G.hands[side] = item;
  const pose = HAND_POSE[item.type];
  const mp = mirrorPose(pose, side);
  item.obj.userData.baseScale = new THREE.Vector3(pose.scale, pose.scale, pose.scale);
  refreshHolding();
  return flyTo(item.obj, holders[side], mp.pos, mp.quat, 0.38, 0.04);
}
function releaseHand() {
  const h = G.hand;
  G.hand = null;
  if (h) h.obj.userData.baseScale = null;
  return h;
}
function worldPoint(x, y, z) {
  return new THREE.Vector3(x, y, z);
}

// ---------- orders ----------
const NAMES = ['Mrs. Willow', 'Mr. Okafor', 'Junie', 'Grandpa Theo', 'Ms. Hana', 'Ollie', 'Mrs. Patel', 'Bea', 'Mr. Lindqvist', 'Rosa', 'Kenji', 'Auntie Mae', 'Sol', 'Priya', 'Mr. Fernsby', 'Luna', 'Mr. Abernathy', 'Ines', 'Dot', 'Felix', 'Nana Ruth', 'Mateo', 'Ms. Clover', 'Arlo'];
const DOCTORS = ['Maple', 'Birch', 'Hazel', 'Juniper', 'Rowan', 'Sage', 'Alder'];
const CLINICS = ['Willowbrook Clinic', 'Maple Lane Clinic', 'Hearth & Health', 'Little Fern Clinic'];
const DIRS = {
  tablet: ['Take 1 tablet by mouth every morning', 'Take 1 tablet at bedtime', 'Take 1 tablet twice daily with food', 'Take 1 tablet daily with a glass of water', 'Take 1/2 tablet daily with breakfast'],
  capsule: ['Take 1 capsule by mouth daily', 'Take 1 capsule twice daily with meals', 'Take 2 capsules every evening', 'Take 1 capsule every 8 hours as needed'],
};
const REMINDS = [(p) => `Don't forget my ${p} ☺`, (p) => `Did you find the ${p}?`];
// Full complexity from day one: no level gating on order shape.
// generateOrder is always called with a high complexity level so pills, liquids,
// warnings, multi-item baskets and allergy calls can all show up from day 1.
const ORDER_LEVEL = 5;
function makeOrderFor(c) {
  const name = c.name;
  let forced = G.forceOrder || null;
  G.forceOrder = null;
  if (c.pickup) return makePickupOrder(name, c.pickup);
  if (!forced && CH.fluStock > 0 && Math.random() < 0.18) forced = { items: [{ kind: 'flu' }] };
  const o = generateOrder(name, ORDER_LEVEL, forced);
  if (!forced && CH.fluStock > 0 && Math.random() < 0.15) {
    const f = fluItem();
    Object.assign(f, { order: o, blocked: false, inBasket: false, obj: null, stickersDone: true });
    o.items.push(f);
  }
  o.mistakes = 0;
  if (!rxItems(o).length) o.picked = o.scanned = true;
  return o;
}
function makePickupOrder(name, bag) {
  return { patient: name, items: [], picked: true, scanned: true, attempts: 0, mistakes: 0, pickup: bag };
}

// A solo order is one deliverable item (pill, liquid or OTC), no basket needed. Flu stays
// separate because it's given as a shot, not placed in the basket, and never affects solo.
function soloItem(o) {
  if (!o) return null;
  const bagable = o.items.filter((x) => x.kind !== 'flu');
  return bagable.length === 1 ? bagable[0] : null;
}
function soloHoldMatches(h, it) {
  if (!h || !it) return false;
  if (it.kind === 'pill' || it.kind === 'liquid') return h.type === 'vial' && h.vial.data.item === it;
  if (it.kind === 'otc') return h.type === 'otc' && h.obj === it.obj;
  return false;
}
function soloReady(it) {
  if (!it) return false;
  if (it.kind === 'otc') return !!it.obj;
  return !!it.capped;
}

// ---------- customers ----------
function pickName() {
  const free = NAMES.filter((n) => !G.usedNames.has(n));
  const name = pick(free.length ? free : NAMES);
  G.usedNames.add(name);
  return name;
}
function spawnCustomer() {
  const look = randomLook();
  const model = makeCustomer(look);
  model.group.position.set(-11, 0, 8.4);
  scene.add(model.group);
  hitList.push(model.hit);
  const el = document.createElement('div');
  el.className = 'bubble hidden';
  $('bubbles').appendChild(el);
  // One-in-four shot at a will-call customer: use one of the ready bags on the Pick-up wall.
  // The bag's label name becomes the customer's name so greetings and tags line up.
  let pickup = null;
  if (G.pickupBags.length && Math.random() < 0.25) {
    pickup = G.pickupBags.find((b) => !b.customer);
  }
  let name;
  if (pickup) {
    name = pickup.name;
    G.usedNames.add(name);
    pickup.customer = name;
  } else {
    name = pickName();
  }
  const c = {
    model,
    name,
    pickup,
    state: 'enter',
    path: [worldPoint(-4.6, 0, 8.2), worldPoint(-4.6, 0, 5.2), worldPoint(-1.8, 0, 3.3), CUSTOMER_SPOT.clone()],
    pi: 0,
    speed: rand(1.0, 1.25),
    walk: 0,
    yaw: Math.PI / 2,
    bubble: el,
    sayT: 0,
    blinkT: rand(1, 4),
    idleT: 0,
    persona: personaFor(),
    waitT: 0,
    idleTalkT: rand(16, 26),
    faceYaw: null,
  };
  G.customer = c;
}
// Words appear one by one with a little voice blip, like Animal Crossing.
function say(c, text, dur = 3.6) {
  c.bubble.textContent = '';
  c.bubble.classList.remove('hidden');
  c.bubble.classList.remove('pop');
  void c.bubble.offsetWidth;
  c.bubble.classList.add('pop');
  c.typeText = text;
  c.typeN = 0;
  const talkTime = Sound.babble(text, c.persona.voice, TALK_SPEED) || text.length / TALK_SPEED;
  c.sayT = Math.max(dur, talkTime + 2.2);
  c.talkT = talkTime;
}
function arrive(c) {
  c.state = 'wait';
  G.order = makeOrderFor(c);
  G.basket = [];
  const o0 = G.order;
  const fluOnly = !rxItems(o0).length;
  if (o0.pickup) say(c, pick([`Hi! I'm picking up for ${c.name}.`, `Hello! There should be a bag here for ${c.name}.`, `Hi there, pick-up for ${c.name}, please.`]), 4.2);
  else say(c, fluOnly ? freshLine(LINES.fluOnly) : personaLine(c, 'greet'), 4.2);
  const extras = [];
  const shop = otcItems(o0);
  if (shop.length) extras.push(() => pick(OTC_ASKS)(PRODUCTS[shop[0].product][0]));
  if (!fluOnly && fluItems(o0).length) extras.push(() => freshLine(LINES.fluAsk));
  extras.forEach((line, i) => {
    setTimeoutGame(5 + i * 5, () => {
      if (G.customer === c && G.order === o0) say(c, line(), 4.8);
    });
  });
  setTimeoutGame(0.7, () => {
    const o = G.order;
    if (!o || !rxItems(o).length) return;
    const tex = canvasTex(drawRxPaper(o));
    const rx = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.21), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, side: THREE.DoubleSide }));
    rx.castShadow = true;
    const hp = new THREE.Vector3();
    c.model.arms[0].getWorldPosition(hp);
    rx.position.copy(hp).add(new THREE.Vector3(0, -0.3, -0.2));
    scene.add(rx);
    o.rxMesh = rx;
    Sound.sfx.paper();
    flyTo(rx, scene, W.rxSpot.clone(), new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, Math.PI + rand(-0.15, 0.15))), 0.6, 0.15);
    refreshOrderCard();
  });
  refreshOrderCard();
}
function leave(c) {
  const fromChair = c.state === 'flu';
  if (fromChair) standUp(c);
  c.state = 'leave';
  c.pi = 0;
  c.path = [worldPoint(-1.8, 0, 3.3), worldPoint(-4.6, 0, 5.2), worldPoint(-4.6, 0, 8.2), worldPoint(-12, 0, 8.4)];
  if (fromChair) c.path = [W.fluApproach.clone(), worldPoint(-4.6, 0, 4.0), worldPoint(-4.6, 0, 5.2), worldPoint(-4.6, 0, 8.2), worldPoint(-12, 0, 8.4)];
}
// ---------- the flu shot chair ----------
const FLU_PATH = () => [worldPoint(-1.6, 0, 2.75), W.fluApproach.clone(), W.fluSeat.clone()];
function act_walkToFlu() {
  const c = G.customer;
  c.state = 'toFlu';
  c.pi = 0;
  c.path = FLU_PATH();
  say(c, freshLine(LINES.fluWalk), 2.6);
  toast(`${c.name} is heading to the flu shot chair (front left, by the waiting bench)`, 3);
  refreshOrderCard();
}
function sitDown(c) {
  c.state = 'flu';
  c.faceYaw = Math.PI / 2;
  c.seated = true;
  Sound.sfx.soft();
  refreshOrderCard();
}
function standUp(c) {
  c.seated = false;
  const m = c.model;
  m.body.position.y = 0;
  for (const l of m.legs) {
    l.rotation.x = 0;
    l.userData.knee.rotation.x = 0;
  }
  if (c.sleeveRolled && c.sleeveMat) {
    m.arms[1].children[1].material = c.sleeveMat;
    c.sleeveRolled = false;
  }
}
function sitPose(c, dt) {
  const m = c.model;
  const k = 1 - Math.exp(-6 * dt);
  m.body.position.y += (0.52 - 0.8 * m.scale - m.body.position.y) * k;
  for (const l of m.legs) {
    l.rotation.x += (-Math.PI / 2 - l.rotation.x) * k;
    l.userData.knee.rotation.x += (Math.PI / 2 - l.userData.knee.rotation.x) * k;
  }
}
function removeCustomer(c) {
  scene.remove(c.model.group);
  const i = hitList.indexOf(c.model.hit);
  if (i >= 0) hitList.splice(i, 1);
  c.bubble.remove();
  if (G.customer === c) G.customer = null;
  if (G.clock < 1245) G.nextCustomerIn = rand(4, 7);
}
function updateCustomer(c, dt) {
  const m = c.model;
  const pos = m.group.position;
  if (c.state === 'enter' || c.state === 'leave' || c.state === 'toFlu' || c.state === 'fromFlu') {
    const tgt = c.path[c.pi];
    const dx = tgt.x - pos.x, dz = tgt.z - pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.04) {
      c.pi++;
      if (c.pi >= c.path.length) {
        if (c.state === 'enter') arrive(c);
        else if (c.state === 'toFlu') sitDown(c);
        else if (c.state === 'fromFlu') {
          c.state = 'wait';
          c.faceYaw = null;
          refreshOrderCard();
        } else return removeCustomer(c);
      }
    } else {
      const stepL = Math.min(dist, c.speed * dt);
      pos.x += (dx / dist) * stepL;
      pos.z += (dz / dist) * stepL;
      c.yaw = angleLerp(c.yaw, Math.atan2(dx, dz), 1 - Math.exp(-8 * dt));
      c.walk += dt * c.speed * 6.2;
    }
    const sw = Math.sin(c.walk);
    m.legs[0].rotation.x = sw * 0.45;
    m.legs[1].rotation.x = -sw * 0.45;
    m.arms[0].rotation.x = -sw * 0.35;
    m.arms[1].rotation.x = sw * 0.35;
    m.body.position.y = Math.abs(Math.cos(c.walk)) * 0.025;
  } else {
    c.yaw = angleLerp(c.yaw, c.faceYaw ?? Math.PI, 1 - Math.exp(-5 * dt));
    c.waitT += dt;
    if ((c.state === 'wait' || c.state === 'flu') && G.mode === 'play' && c.sayT <= 0) {
      c.idleTalkT -= dt;
      if (c.idleTalkT <= 0) {
        c.idleTalkT = rand(18, 30);
        if (Math.hypot(camera.position.x - pos.x, camera.position.z - pos.z) < 7) say(c, idleTalk(c), 3.4);
      }
    }
    c.idleT += dt;
    if (c.seated) sitPose(c, dt);
    else {
      for (const l of m.legs) l.rotation.x *= 0.85;
      m.body.position.y = Math.sin(c.idleT * 1.6) * 0.004;
    }
    m.arms[0].rotation.x *= 0.9;
    if (!c.holding) m.arms[1].rotation.x *= 0.9;
    const toCam = Math.atan2(camera.position.x - pos.x, camera.position.z - pos.z) - Math.PI;
    let hy = toCam;
    while (hy > Math.PI) hy -= Math.PI * 2;
    while (hy < -Math.PI) hy += Math.PI * 2;
    m.head.rotation.y = smooth(m.head.rotation.y, clamp(hy, -0.6, 0.6) + Math.sin(c.idleT * 0.4) * 0.08, 3, dt);
  }
  if (c.holding) m.arms[1].rotation.x = smooth(m.arms[1].rotation.x, -0.22, 6, dt);
  m.group.rotation.y = c.yaw;
  c.blinkT -= dt;
  const blink = c.blinkT < 0.12 && c.blinkT > 0;
  for (const e of m.eyes) e.scale.y = blink ? 0.15 : 1;
  if (c.blinkT < 0) c.blinkT = rand(2, 5);
  if (c.typeText && c.typeN < c.typeText.length) {
    c.typeN = Math.min(c.typeText.length, c.typeN + dt * TALK_SPEED);
    c.bubble.textContent = c.typeText.slice(0, Math.ceil(c.typeN));
  }
  // mouth flaps while the words come out
  c.talkT = Math.max(0, (c.talkT || 0) - dt);
  m.mouth.scale.y = c.talkT > 0 ? 1 + Math.abs(Math.sin(G.t * 22)) * 1.4 : 1;
  if (c.sayT > 0) {
    c.sayT -= dt;
    if (c.sayT <= 0) c.bubble.classList.add('hidden');
  }
}
function angleLerp(a, b, t) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}
const projV = new THREE.Vector3();
function positionBubble(c) {
  if (c.bubble.classList.contains('hidden')) return;
  c.model.head.getWorldPosition(projV);
  projV.y += 0.38 * c.model.scale;
  projV.project(camera);
  if (projV.z > 1 || G.mode === 'focus') {
    c.bubble.style.opacity = '0';
    return;
  }
  c.bubble.style.opacity = '1';
  const x = (projV.x * 0.5 + 0.5) * window.innerWidth;
  const y = (-projV.y * 0.5 + 0.5) * window.innerHeight;
  c.bubble.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
}

// ---------- counter gate: swings open as you walk up to it ----------
let gateAngle = 0, gateWasOpen = false;
function updateGate(dt) {
  const near = Math.hypot(P.x + 3.85, P.z - 1.6) < 1.5 && G.mode === 'play';
  gateAngle = smooth(gateAngle, near ? 1.5 : 0, near ? 6 : 3, dt);
  W.gate.rotation.y = gateAngle;
  if (near && !gateWasOpen) Sound.sfx.lid();
  gateWasOpen = near;
}

// ---------- door ----------
let doorAngle = 0, bellSwing = 0;
function updateDoor(dt) {
  const c = G.customer;
  let open = false;
  if (c) {
    const p = c.model.group.position;
    open = Math.hypot(p.x + 4.6, p.z - 6.06) < 1.8;
  }
  const target = open ? 1.25 : 0;
  if (open && doorAngle < 0.05 && target > 0) {
    Sound.sfx.doorbell();
    bellSwing = 1;
  }
  doorAngle = smooth(doorAngle, target, open ? 3 : 2.2, dt);
  W.door.rotation.y = doorAngle;
  bellSwing *= Math.exp(-1.8 * dt);
  W.doorBell.rotation.z = Math.sin(G.t * 14) * 0.45 * bellSwing;
}

// ---------- actions ----------
function act_pickRx() {
  const o = G.order;
  o.picked = true;
  Sound.sfx.paper();
  holdItem({ type: 'rx', obj: o.rxMesh });
  refreshOrderCard();
}
function act_scanRx() {
  W.scannerGun.visible = false;
  ScanView.after = () => {
    W.scannerGun.visible = true;
    refreshOrderCard();
  };
  Focus.enter(ScanView);
}

// After a scan: print every label that isn't blocked, and ring the phone for an allergy.
function onScanned(o) {
  queueLabels(rxItems(o).filter((x) => !x.blocked));
  if (o.items.some((x) => x.blocked)) {
    G.phoneRing = true;
    G.ringT = 0.8;
    toast(`⚠ Allergy alert for ${o.patient}. Call the doctor ☎`, 4.5);
  }
  refreshOrderCard();
}
function queueLabels(items) {
  if (!items.length) return;
  G.labelQueue.push(...items);
  G.printing = true;
  const head = items[0];
  setPrinterTex(head);
  W.sticker.visible = true;
  W.sticker.position.z = -0.06;
  const dur = 1.0 + items.length * 0.45;
  Sound.sfx.printer(dur);
  tween(dur, (k) => {
    W.sticker.position.z = lerp(-0.06, -0.19, Math.min(1, k * 1.6));
    W.printerLed.material.color.set(Math.floor(k * 14) % 2 ? '#6fe08a' : '#f4c37a');
  }, () => {
    W.printerLed.material.color.set('#6fe08a');
    G.printing = false;
    toast(items.length > 1 ? `${items.length} labels printed for ${head.order.patient}` : `Label printed for ${head.order.patient}`);
    showPrinterSticker();
    refreshOrderCard();
  }, linear);
}
let printerItem = null;
function setPrinterTex(it) {
  if (printerItem === it) return;
  printerItem = it;
  if (W.stickerMat.map) W.stickerMat.map.dispose();
  W.stickerMat.map = canvasTex(drawVialLabel(it.order, it));
  W.stickerMat.needsUpdate = true;
}
// The printer shows the next waiting label, if any.
function showPrinterSticker() {
  if (G.printing) return;
  const it = G.labelQueue[0];
  W.sticker.visible = !!it;
  if (it) {
    setPrinterTex(it);
    W.sticker.position.z = -0.19;
  }
}
function labelFor(vial) {
  return G.labelQueue.find((x) => x.kind === vial.data.kind) || null;
}
const PILL_RACK = new THREE.Vector3(3.8, 1.08, 1.58);
function act_takeVial(kind) {
  const v = kind === 'liquid' ? makeLiquidBottle() : makeVial();
  v.group.position.copy(kind === 'liquid' ? W.liqRackPos : PILL_RACK);
  scene.add(v.group);
  Sound.sfx.pickup();
  holdItem({ type: 'vial', vial: v, obj: v.group });
  refreshOrderCard();
}
async function act_returnVial() {
  const h = releaseHand();
  Sound.sfx.place();
  await flyTo(h.obj, scene, (h.vial.data.kind === 'liquid' ? W.liqRackPos : PILL_RACK).clone(), new THREE.Quaternion(), 0.35);
  scene.remove(h.obj);
  refreshOrderCard();
}
function act_labelVial() {
  Focus.enter(LabelView);
}
function act_stickers() {
  Focus.enter(WarnView);
}
async function act_placeVial() {
  const h = releaseHand();
  G.stationVial = h.vial;
  await flyTo(h.obj, W.tray.group, W.tray.vialSpot, new THREE.Quaternion(), 0.45, 0.06);
  Sound.sfx.place();
  refreshOrderCard();
}
function act_pickStationVial() {
  const v = G.stationVial;
  G.stationVial = null;
  Sound.sfx.pickup();
  holdItem({ type: 'vial', vial: v, obj: v.group });
  refreshOrderCard();
}
function act_takeStock(i) {
  const slot = W.shelf[i];
  const b = [slot.bottles[1], slot.bottles[0], slot.bottles[2]].find((x) => x.group.visible);
  const s = makeStockBottle(i);
  b.group.updateMatrixWorld(true);
  b.group.matrixWorld.decompose(s.group.position, s.group.quaternion, s.group.scale);
  b.group.visible = false;
  s.slotBottle = b;
  scene.add(s.group);
  Sound.sfx.pickup();
  holdItem({ type: 'stock', med: i, stock: s, obj: s.group });
  refreshOrderCard();
}
async function returnStockToShelf(s) {
  const b = s.slotBottle;
  b.group.updateMatrixWorld(true);
  const p = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
  b.group.matrixWorld.decompose(p, q, sc);
  s.group.userData.baseScale = null;
  await flyTo(s.group, scene, p, q, 0.6, 0.15);
  scene.remove(s.group);
  b.group.visible = true;
}
function act_returnStock() {
  const h = releaseHand();
  Sound.sfx.place();
  returnStockToShelf(h.stock);
  refreshOrderCard();
}
function act_startCounting() {
  Focus.enter(CountView.view);
}
function act_capVial() {
  CapView.target = G.stationVial;
  Focus.enter(CapView);
}

// The counting station: the pill bottle and the stock bottle can go down in either order.
// Counting starts once a labeled, empty pill bottle and a stock bottle are both there.
function act_placeStock() {
  const h = releaseHand();
  G.stationStock = h;
  h.obj.userData.baseScale = null;
  Sound.sfx.place();
  flyTo(h.obj, W.tray.group, W.tray.stockSpot, new THREE.Quaternion(), 0.45, 0.06).then(refreshOrderCard);
}
function act_pickStationStock() {
  const h = G.stationStock;
  G.stationStock = null;
  Sound.sfx.pickup();
  holdItem(h);
  refreshOrderCard();
}
function vialReady(v) {
  const d = v.data;
  return d.kind === 'pill' && d.labeled && (!d.item || d.item.stickersDone) && d.count === 0;
}
function vialNotReady(v) {
  const d = v.data;
  if (!d.labeled) return 'label it at the printer first';
  if (d.item && !d.item.stickersDone) return 'add its warning stickers first (printer)';
  if (d.count > 0) return 'cap the filled bottle first';
  return '';
}
function stationPrompt(id) {
  const h = G.hand, sv = G.stationVial, st = G.stationStock;
  const medName = (x) => MEDS[x.med].name;
  // holding something
  if (h && h.type === 'vial') {
    const d = h.vial.data;
    if (d.kind === 'liquid') return { text: 'Syrup bottles go to the Liquid Medicines corner' };
    if (!sv) {
      if (d.count > 0) return { text: 'This bottle is already filled' };
      return { text: d.labeled ? 'Set the bottle on the counting station' : 'Set the empty bottle on the counting station', act: act_placeVial };
    }
    return stageNear(STAGE_PILL, 'Set this bottle aside on the side mat');
  }
  if (h && h.type === 'stock') {
    if (sv && vialReady(sv) && !st) return { text: `Count ${medName(h)} on the tray`, act: act_startCounting };
    if (!st) return { text: `Set the ${medName(h)} stock bottle on the tray`, act: act_placeStock };
    return stageNear(STAGE_PILL, `Set the ${medName(h)} aside on the side mat`);
  }
  if (h) return id === 'tray' ? { text: 'Your hands are full' } : stageNear(STAGE_PILL, 'Set it aside on the side mat');
  // empty hands
  if (id === 'stockSpot' && st) return { text: `Pick up the ${medName(st)} stock bottle`, act: act_pickStationStock };
  if (id === 'station' && sv) {
    if (sv.data.count > 0) return { text: 'Cap the bottle and pick it up', act: act_capVial };
    if (st && vialReady(sv)) return { text: `Count ${medName(st)} on the tray`, act: act_startCounting };
    return { text: 'Pick the bottle back up', act: act_pickStationVial };
  }
  if (sv && sv.data.count > 0) return { text: 'Cap the bottle and pick it up', act: act_capVial };
  if (sv && st) {
    if (vialReady(sv)) return { text: `Count ${medName(st)} on the tray`, act: act_startCounting };
    return { text: `The bottle isn't ready: ${vialNotReady(sv)}` };
  }
  if (sv) return { text: vialReady(sv) ? 'Bring the stock bottle from the shelves' : `Bottle on the station · ${vialNotReady(sv)}` };
  if (st) return { text: `${medName(st)} is on the tray · bring a labeled pill bottle` };
  return { text: 'Counting station · set down a pill bottle and a stock bottle' };
}

// ---------- liquids ----------
function act_takeSyrup(i) {
  const s = W.syrups[i];
  if (s.out) return;
  s.out = true;
  Sound.sfx.pickup();
  holdItem({ type: 'syrup', liq: i, stock: s, obj: s.group });
  refreshOrderCard();
}
function returnSyrup(s) {
  s.group.userData.baseScale = null;
  flyTo(s.group, scene, s.home.clone(), s.homeQuat.clone(), 0.55, 0.12).then(() => (s.out = false));
}
function act_returnSyrup() {
  const h = releaseHand();
  Sound.sfx.place();
  returnSyrup(h.stock);
  refreshOrderCard();
}
async function act_placeLiquid() {
  const h = releaseHand();
  G.liquidBottle = h.vial;
  await flyTo(h.obj, scene, W.liqSpot.clone(), qEuler(0, Math.PI / 2, 0), 0.45, 0.06);
  Sound.sfx.place();
  refreshOrderCard();
}
function act_pickLiquid() {
  const v = G.liquidBottle;
  G.liquidBottle = null;
  Sound.sfx.pickup();
  holdItem({ type: 'vial', vial: v, obj: v.group });
  refreshOrderCard();
}
function act_pour() {
  Focus.enter(PourView);
}
function act_capLiquid() {
  CapView.target = G.liquidBottle;
  Focus.enter(CapView);
}

// ---------- shop aisles ----------
function act_takeOtc(p) {
  const s = W.otcSpots[p];
  const m = productBox(scene, p, s.x, s.y - 0.065, s.z, 0, 0.1, 0.13, 0.055);
  const o = G.order;
  const it = o && o.items.find((x) => x.kind === 'otc' && x.product === p && !x.obj);
  if (it) it.obj = m;
  Sound.sfx.pickup();
  holdItem({ type: 'otc', product: p, obj: m });
  if (it) toast(`Got the ${PRODUCTS[p][0]} ✓ Into the pick-up basket next`);
  refreshOrderCard();
}
async function act_returnOtc() {
  const h = releaseHand();
  const o = G.order;
  const it = o && o.items.find((x) => x.obj === h.obj);
  if (it) it.obj = null;
  Sound.sfx.place();
  await flyTo(h.obj, scene, W.otcSpots[h.product].clone(), new THREE.Quaternion(), 0.4, 0.1);
  scene.remove(h.obj);
  refreshOrderCard();
}

// ---------- pick-up basket ----------
function basketPlace(entry) {
  entry.obj.userData.baseScale = null;
  const q = entry.it.kind === 'otc' ? qEuler(0, Math.PI / 2, 0) : qEuler(0, Math.PI, 0);
  return flyTo(entry.obj, scene, W.basketSlots[entry.slot].clone(), q, 0.45, 0.1);
}
function act_toBasket() {
  const h = releaseHand();
  const o = G.order;
  const it = h.type === 'otc' ? o.items.find((x) => x.kind === 'otc' && x.obj === h.obj) : h.vial.data.item;
  it.inBasket = true;
  const used = new Set(G.basket.map((e) => e.slot));
  let slot = 0;
  while (used.has(slot)) slot++;
  const entry = { it, obj: h.obj, slot };
  G.basket.push(entry);
  Sound.sfx.place();
  basketPlace(entry).then(() => Sound.sfx.paper());
  const left = o.items.filter((x) => !x.inBasket).length;
  toast(left ? `In the basket ✓ (${left} more to go)` : `All ready! Talk to ${o.patient} to bag it up ♡`, 3.2);
  refreshOrderCard();
}

// ---------- the phone ----------
function act_call() {
  Focus.enter(PhoneView);
}
function pickSwapMed(o, it) {
  const taken = new Set(o.items.filter((x) => x.kind === 'pill').map((x) => x.med));
  return pick(MEDS.map((_, i) => i).filter((i) => !taken.has(i) && i !== o.allergy));
}
function resolveAllergy(o, it, med) {
  it.med = med;
  it.blocked = false;
  const kind = MEDS[med].shape === 'capsule' ? 'capsule' : 'tablet';
  it.directions = pick(DIRS[kind]);
  it.warnings = MED_WARN[med].slice();
  it.stickersDone = !it.warnings.length;
  o.allergyCaught = true;
  G.phoneRing = false;
  setScreen(o, 'scanned');
  toast(`Dr. ${o.doctor} switched it to ${MEDS[med].name}. New label printing ✓`, 3.5);
  queueLabels([it]);
}

// ---------- handing over ----------
function act_handOff() {
  Focus.enter(BagView);
}
// Solo one-item order: fly the held item straight to the customer. No bag, no basket.
function act_handOffSolo() {
  const h = G.hand, o = G.order, c = G.customer;
  if (!h || !o || !c) return;
  const it = soloItem(o);
  if (!it || !soloHoldMatches(h, it)) return;
  const bad = checkSoloItem(o, it);
  if (bad) {
    say(c, bad.line, 4.5);
    Sound.sfx.soft();
    o.attempts++;
    return;
  }
  it.inBasket = true;
  releaseHand();
  c.holding = true;
  h.obj.userData.baseScale = null;
  const offset = it.kind === 'otc' ? new THREE.Vector3(0.12, 0.42, 0.14) : new THREE.Vector3(0.16, 0.48, 0.16);
  flyTo(h.obj, c.model.body, offset, new THREE.Quaternion(), 0.5, 0.1).then(() => {
    Sound.sfx.paper();
    completeOrder(c, o);
  });
}
// A trimmed checkOrder for the single-item path.
function checkSoloItem(o, it) {
  if (it.kind === 'otc') return null;
  const d = it.bottle && it.bottle.data;
  if (!d) return { it, line: 'Something feels off about that bottle.' };
  if (it.kind === 'pill') {
    if (d.med !== it.med) return { it, line: `Hmm... my ${MEDS[it.med].name} is usually ${MEDS[it.med].colorName}. These look different.` };
    if (d.count > it.qty) return { it, line: `A few too many in here. Should be ${it.qty}.` };
    if (d.count < it.qty) return { it, line: `Feels a bit light. My label says ${it.qty}.` };
    return null;
  }
  if (d.liq !== it.liq) return { it, line: `That's not ${LIQUIDS[it.liq].name}... wrong syrup, I think.` };
  if (Math.abs(d.ml - it.ml) > 5) return { it, line: d.ml > it.ml ? `That's more ${LIQUIDS[it.liq].name} than ${it.ml} mL!` : `A bit short of ${it.ml} mL.` };
  return null;
}
// Pickup: open the card-reader view for the ring-up + receipt tear.
function act_pickupHandoff() {
  Focus.enter(PickupView);
}
// After the receipt is torn, fly the bag over to the customer and finish the order.
function handPickupBagToCustomer(bag, c, o) {
  if (!bag || !c || !o) return;
  c.holding = true;
  bag.group.userData.baseScale = new THREE.Vector3(1, 1, 1);
  const offset = new THREE.Vector3(0.1, 0.42, 0.14);
  flyTo(bag.group, c.model.body, offset, new THREE.Quaternion(), 0.55, 0.12).then(() => {
    Sound.sfx.paper();
    bag.handed = true;
    completeOrder(c, o, 'Thanks! Have a good one ☺');
  });
}
function completeOrder(c, o, line) {
  const first = o.attempts === 0 && o.mistakes === 0;
  const rx = rxItems(o).length, shop = otcItems(o).length, flu = fluItems(o).length;
  const isPickup = !!o.pickup;
  const tip = isPickup ? 3 + (first ? 2 : 0) + randInt(0, 2) : 2 + rx * 2 + shop + flu * 2 + (first ? 2 : 0) + randInt(0, 2);
  const xp = isPickup ? 10 + (first ? 3 : 0) : rx * 8 + shop * 4 + flu * 6 + (first ? 5 : 0) + (o.allergyCaught ? 6 : 0);
  G.stats.served++;
  G.dayStats.served++;
  G.stats.tips += tip;
  G.dayStats.tips += tip;
  G.dayStats.xp = (G.dayStats.xp || 0) + xp;
  G.dayStats.flu = (G.dayStats.flu || 0) + flu;
  if (first) {
    G.stats.perfect++;
    G.dayStats.perfect++;
  }
  say(c, line || (o.allergyCaught ? 'Thank you for catching that allergy. You\'re the best ♡' : personaLine(c, 'thanks')), 3.5);
  Sound.sfx.happy();
  setTimeoutGame(0.5, () => Sound.sfx.coin());
  const hp = new THREE.Vector3();
  c.model.head.getWorldPosition(hp);
  burstAt(hp.add(new THREE.Vector3(0, 0.1, 0.1)), 'heart', 7, 0.25);
  toast(`${first ? 'Perfect! ' : ''}+${tip} tips ✿  ·  +${xp} XP`);
  G.order = null;
  G.basket = [];
  G.labelQueue = [];
  G.phoneRing = false;
  showPrinterSticker();
  setScreen(null, 'idle');
  addXP(xp);
  refreshOrderCard();
  refreshStats();
  setTimeoutGame(2.6 + (c.talkT || 0), () => leave(c));
}
function afterFluShot(c, o) {
  if (G.order !== o) return;
  if (o.items.every(itemDone) && !G.basket.length) {
    setTimeoutGame(0.6, () => completeOrder(c, o, freshLine(LINES.fluThanks)));
  } else {
    // back to the counter for the rest of the order
    toast('Flu shot given ✓  Now finish the rest of the order', 3);
    setTimeoutGame(1.2, () => {
      if (G.customer !== c || c.state !== 'flu') return;
      standUp(c);
      c.state = 'fromFlu';
      c.pi = 0;
      c.path = [W.fluApproach.clone(), worldPoint(-1.6, 0, 2.75), CUSTOMER_SPOT.clone()];
      c.faceYaw = null;
    });
    refreshOrderCard();
  }
}
async function giveBag(bag, o, entries) {
  const c = G.customer;
  c.holding = true;
  bag.group.userData.baseScale = new THREE.Vector3(1, 1, 1);
  await flyTo(bag.group, c.model.body, new THREE.Vector3(0.24, 0.52, 0.16), new THREE.Quaternion(), 0.55, 0.12);
  Sound.sfx.paper();
  const bad = checkOrder(o);
  if (!bad) {
    completeOrder(c, o);
  } else {
    o.attempts++;
    say(c, bad.line, 4.5);
    Sound.sfx.soft();
    await wait(1.6);
    c.holding = false;
    // the wrong bottle comes back to your hands, everything else goes back to the basket
    G.basket = entries.filter((e) => e.it !== bad.it);
    for (const e of G.basket) basketPlace(e);
    const it = bad.it;
    const v = it.bottle;
    clearVial(v);
    it.counted = false;
    it.filled = false;
    it.capped = false;
    it.inBasket = false;
    Sound.sfx.clink(0.6);
    await holdItem({ type: 'vial', vial: v, obj: v.group });
    if (bag.group.parent) bag.group.parent.remove(bag.group);
    toast(it.kind === 'pill' ? 'No worries. Set the bottle on the tray and count again ♡' : 'No worries. Set the bottle on the measuring mat and pour again ♡', 3.5);
    refreshOrderCard();
  }
}

// ---------- levels ----------
function addXP(n) {
  const before = levelFor(G.xp);
  G.xp += n;
  const after = levelFor(G.xp);
  if (after > before) setTimeoutGame(1.4, () => showLevelUp(after));
  refreshStats();
}
let levelTimer = 0;
function showLevelUp(l) {
  const u = LEVEL_UNLOCKS[l];
  if (!u) return;
  Sound.sfx.levelup();
  const el = $('levelUp');
  el.innerHTML = `<div class="lu-small">✦ Level ${l} ✦</div><div class="lu-title">${u.title}</div><div class="lu-text">${u.text}</div>`;
  el.classList.remove('hidden');
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
  levelTimer = 8;
  applyRewards();
}
function applyRewards() {
  const l = levelFor(G.xp);
  W.ball.visible = l >= 2;
  W.puppy.bandana.visible = l >= 4;
}

// ---------- little joys ----------
function act_chat() {
  const c = G.customer;
  if (G.chatCooldown > 0) return;
  G.chatCooldown = 2.5;
  const o = G.order;
  const shop = o ? otcItems(o).find((x) => !x.obj && !x.inBasket) : null;
  say(c, shop && Math.random() < 0.5 ? pick(REMINDS)(PRODUCTS[shop.product][0]) : smallTalk(c), 3.2);
  c.idleTalkT = rand(18, 30);
}
// the waiting customer sometimes reacts to what you do
function customerReact(pool, chance) {
  const c = G.customer;
  if (c && c.state === 'wait' && c.sayT <= 0 && Math.random() < chance) say(c, freshLine(pool), 2.6);
}
function act_petPuppy() {
  if (G.catCooldown > 0) return;
  G.catCooldown = 3.2;
  customerReact(LINES.puppy, 0.4);
  W.puppy.state.happy = 3;
  Sound.sfx.yip();
  setTimeoutGame(0.35, () => Sound.sfx.pant(2.4));
  const hp = new THREE.Vector3();
  W.puppy.head.getWorldPosition(hp);
  burstAt(hp.add(new THREE.Vector3(0, 0.12, 0)), 'heart', 6, 0.12);
  toast('Biscuit wags happily ♡', 2);
}
function act_ball() {
  if (G.ballBusy) return;
  G.ballBusy = true;
  const b = W.ball;
  const from = b.position.clone();
  const to = new THREE.Vector3(clamp(from.x + rand(-0.9, 0.9), 4.6, 6.0), 0.055, clamp(from.z + rand(-0.8, 0.8), -3.5, -1.2));
  if (Math.hypot(to.x - 5.72, to.z + 2.6) < 0.6) to.x = 4.75;
  Sound.sfx.soft();
  tween(0.9, (k) => {
    b.position.lerpVectors(from, to, k);
    b.position.y = 0.055 + Math.sin(k * Math.PI) * 0.45 * (1 - k * 0.4);
    b.rotation.x += 0.25;
  }, () => {
    Sound.sfx.place();
    W.ballHit.position.set(to.x, 0.12, to.z);
    customerReact(LINES.ball, 0.35);
    W.puppy.state.happy = 3;
    Sound.sfx.yip();
    setTimeoutGame(0.3, () => Sound.sfx.pant(1.6));
    G.ballBusy = false;
  }, linear);
}
function act_nextSong() {
  const t = Sound.nextSong();
  toast(`♪ Now playing: ${t}`);
  refreshMusic();
}
function act_bell() {
  Sound.sfx.ding();
  const c = G.customer;
  if (c && c.state === 'wait' && Math.random() < 0.5) say(c, freshLine(LINES.bell), 2);
}

// arms while walking around holding something: the palm wraps the item held in front of you
const HELD_ARM = {
  rx: { pose: 'pinch', grip: [0.035, -0.035, 0.03], dist: 0.075, roll: -0.9 },
  vial: { pose: 'grip', grip: [0.07, 0.012, 0.0], dist: 0.05, roll: -1.45 },
  stock: { pose: 'grip', grip: [0.064, 0.0, 0.0], dist: 0.05, roll: -1.45 },
  syrup: { pose: 'grip', grip: [0.058, 0.0, 0.0], dist: 0.05, roll: -1.45 },
  otc: { pose: 'grip', grip: [0.06, -0.005, 0.0], dist: 0.05, roll: -1.45 },
  restock: { pose: 'grip', grip: [0.064, 0.0, 0.0], dist: 0.05, roll: -1.45 },
  flu: { pose: 'pinch', grip: [0.028, 0.02, 0.0], dist: 0.07, roll: -1.2 },
  pickup: { pose: 'grip', grip: [0.0, 0.02, -0.05], dist: 0.06, roll: -0.5 },
};
const SHOULDER_CAM = new THREE.Vector3(0.26, -0.42, 0.1);
function updateHeldArms() {
  // held items only show while walking around; close-ups use their own hands
  for (const side of ['left', 'right']) holders[side].visible = G.mode === 'play';
  for (const side of ['left', 'right']) {
    const arm = Arms[side];
    const h = G.hands[side];
    if (G.mode !== 'play' || !h) {
      if (arm.mode === 'cam') Arms.hide(arm);
      continue;
    }
    const a = HELD_ARM[h.type];
    const sx = side === 'right' ? 1 : -1;
    Arms.pose(arm, a.pose);
    const grip = holders[side].position.clone().add(V3(a.grip[0] * sx, a.grip[1], a.grip[2]));
    const sh = V3(SHOULDER_CAM.x * sx, SHOULDER_CAM.y, SHOULDER_CAM.z);
    const dir = grip.clone().sub(sh).normalize();
    Arms.placeCam(arm, grip.clone().addScaledVector(dir, -a.dist), dir, UP, a.roll * sx);
  }
}

// soft reflections from a tiny warm "room" so glass, steel and plastic catch light
function setupEnvironment() {
  const pm = new THREE.PMREMGenerator(renderer);
  const env = new THREE.Scene();
  const wall = new THREE.Mesh(new THREE.BoxGeometry(20, 8, 20), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.24, 0.22, 0.2), side: THREE.BackSide }));
  env.add(wall);
  const win = new THREE.Mesh(new THREE.PlaneGeometry(9, 2.5), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.3, 1.38, 1.5) }));
  win.position.set(0, 1.5, 9.9);
  win.rotation.y = Math.PI;
  env.add(win);
  for (const [x, z] of [[-4, 0], [3, 0], [0, -5], [0, 5]]) {
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.6, 16, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.8, 1.8, 1.9) }));
    l.position.set(x, 3.5, z);
    env.add(l);
  }
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.28, 0.3, 0.33) }));
  fl.rotation.x = -Math.PI / 2;
  fl.position.y = -3.9;
  env.add(fl);
  scene.environment = pm.fromScene(env, 0.04).texture;
  pm.dispose();
}

// ---------- prompts ----------
function bottleWord(kind) {
  return kind === 'liquid' ? 'syrup bottle' : 'pill bottle';
}
function promptFor(id) {
  const h = G.hand, o = G.order, sv = G.stationVial;
  if (id === 'rx') {
    if (o && o.rxMesh && !o.picked) return h ? { text: 'Your hands are full' } : { text: `Pick up ${o.patient}'s prescription`, act: act_pickRx };
    return null;
  }
  if (id === 'scanner') {
    if (h && h.type === 'rx') return { text: 'Scan the prescription', act: act_scanRx };
    return { text: 'Scanner · bring a prescription here' };
  }
  if (id === 'printer') {
    if (G.printing) return { text: 'Printing...' };
    if (h && h.type === 'vial') {
      const d = h.vial.data;
      if (!d.labeled) {
        const it = labelFor(h.vial);
        if (it) return { text: `Stick on the ${itemName(it)} label`, act: act_labelVial };
        if (G.labelQueue.length) return { text: `The waiting label needs a ${bottleWord(G.labelQueue[0].kind)}` };
        return { text: 'No labels waiting' };
      }
      if (d.item && !d.item.stickersDone) return { text: 'Add the warning stickers', act: act_stickers };
      return { text: 'This bottle is already labeled' };
    }
    const n = G.labelQueue.length;
    if (n) return { text: `${n} label${n > 1 ? 's' : ''} ready · bring an empty ${bottleWord(G.labelQueue[0].kind)}` };
    return { text: 'Label printer · scan a prescription first' };
  }
  if (id === 'vialRack' || id === 'liqRack') {
    const kind = id === 'vialRack' ? 'pill' : 'liquid';
    if (!h) return { text: `Take an empty ${bottleWord(kind)}`, act: () => act_takeVial(kind) };
    if (h.type === 'vial' && h.vial.data.kind === kind && !h.vial.data.labeled) return { text: 'Put the bottle back', act: act_returnVial };
    return { text: `Empty ${bottleWord(kind)}s` };
  }
  if (id === 'station' || id === 'tray' || id === 'stockSpot') return stationPrompt(id);
  if (id.startsWith('stage:')) return stagePrompt(+id.split(':')[1]);
  if (id.startsWith('shelf:')) {
    const i = +id.split(':')[1];
    const med = MEDS[i];
    const left = W.shelf[i].bottles.some((b) => b.group.visible);
    if (!h) return left ? { text: `Take ${med.name} · ${med.colorName} ${SHAPE_WORD[med.shape]}`, act: () => act_takeStock(i) } : { text: `${med.name} is out. Wait for a shipment` };
    if (h.type === 'stock') {
      if (h.med === i) return { text: `Put ${med.name} back`, act: act_returnStock };
      return { text: `${MEDS[h.med].name} lives on a different shelf` };
    }
    if (h.type === 'restock') {
      if (h.flu) return { text: 'Flu vaccines go in the little fridge in the flu shot corner' };
      if (h.med !== i) return { text: `${MEDS[h.med].name} goes on its own shelf` };
      if (W.shelf[i].bottles.some((b) => b.empty)) return { text: `Restock ${med.name}`, act: () => act_restock(i) };
      return { text: `The ${med.name} shelf is full` };
    }
    return { text: `${med.name} · ${med.colorName}` };
  }
  if (id === 'ship') return shipPrompt();
  if (id === 'fridge') return fridgePrompt();
  if (id === 'fluFridge') return fluFridgePrompt();
  if (id === 'bowl') return bowlPrompt();
  if (id.startsWith('mess:')) return messPrompt(+id.split(':')[1]);
  if (id.startsWith('syrup:')) {
    const i = +id.split(':')[1];
    const L = LIQUIDS[i];
    if (W.syrups[i].out) return h && h.type === 'syrup' && h.liq === i ? { text: `Put ${L.name} back`, act: act_returnSyrup } : { text: `${L.name} · ${L.sub}` };
    if (!h) return { text: `Take ${L.name} · ${L.sub}`, act: () => act_takeSyrup(i) };
    if (h.type === 'syrup') return { text: `${LIQUIDS[h.liq].name} goes in a different spot` };
    return { text: `${L.name} · ${L.sub}` };
  }
  if (id === 'liqStation') {
    const lb = G.liquidBottle;
    if (!lb) {
      if (h && h.type === 'vial') {
        const d = h.vial.data;
        if (d.kind === 'pill') return { text: 'Pill bottles go to the counting tray' };
        if (!d.labeled) return { text: 'Label the bottle first (printer)' };
        if (d.item && !d.item.stickersDone) return { text: 'Add its warning stickers first (printer)' };
        if (d.ml > 0) return { text: 'This bottle is already filled' };
        return { text: 'Set the bottle on the measuring mat', act: act_placeLiquid };
      }
      if (h && h.type === 'syrup') return { text: 'Set a labeled syrup bottle here first' };
      return { text: 'Measuring mat · bring a labeled syrup bottle' };
    }
    if (h && h.type === 'syrup') {
      if (lb.data.ml > 0) return { text: 'Cap the filled bottle first' };
      return { text: `Measure ${LIQUIDS[h.liq].name}`, act: act_pour };
    }
    if (!h) {
      if (lb.data.ml > 0) return { text: 'Cap the bottle and pick it up', act: act_capLiquid };
      return { text: 'Pick the bottle back up', act: act_pickLiquid };
    }
    if (h.type === 'vial') return stageNear(STAGE_LIQ, 'Set this bottle aside on the side mat');
    return { text: 'Your hands are full' };
  }
  if (id.startsWith('otc:')) {
    const p = +id.split(':')[1];
    const name = PRODUCTS[p][0];
    if (!h) return { text: `Take ${name} · ${PRODUCTS[p][1]}`, act: () => act_takeOtc(p) };
    if (h.type === 'otc' && h.product === p) return { text: `Put ${name} back`, act: act_returnOtc };
    return { text: `${name} · ${PRODUCTS[p][1]}` };
  }
  if (id === 'basket') {
    // Solo orders skip the basket entirely: take the single item straight to the customer.
    const solo = soloItem(o);
    if (solo) {
      if (h && soloHoldMatches(h, solo)) return { text: `Just one item · hand the ${itemName(solo)} to ${o.patient}` };
      return { text: 'Only one item · no basket needed' };
    }
    if (h && o) {
      if (h.type === 'vial') {
        const d = h.vial.data;
        if (d.order !== o) return { text: 'That bottle is not for this order' };
        if (!d.capped) return { text: 'Fill and cap the bottle first' };
        return { text: 'Put the bottle in the pick-up basket', act: act_toBasket };
      }
      if (h.type === 'otc') {
        const it = o.items.find((x) => x.kind === 'otc' && x.obj === h.obj);
        if (!it) return { text: `${o.patient} didn't ask for ${PRODUCTS[h.product][0]}` };
        return { text: `Put the ${PRODUCTS[h.product][0]} in the basket`, act: act_toBasket };
      }
    }
    return { text: o ? `Pick-up basket · ${G.basket.length} of ${o.items.filter((x) => x.kind !== 'flu').length} ready` : 'Pick-up basket' };
  }
  if (id === 'phone') {
    if (o && o.scanned && o.items.some((x) => x.blocked)) return { text: `☎ Call Dr. ${o.doctor}`, act: act_call };
    return { text: 'Counter phone' };
  }
  if (id === 'customer') {
    const c = G.customer;
    if (!c) return null;
    if (c.state === 'toFlu' || c.state === 'fromFlu') return { text: `${c.name} is walking over` };
    if (c.state === 'flu') {
      const it = o && o.items.find((x) => x.kind === 'flu' && !x.given);
      if (!it) return { text: c.name };
      if (h && h.type === 'flu' && it.obj === h.obj) return { text: `Give ${c.name} the flu shot`, act: act_giveFlu };
      if (h) return { text: 'Bring a flu vaccine from the little fridge here' };
      return { text: CH.fluStock ? `${c.name} is ready · grab a flu vaccine from the fridge beside the chair` : 'Out of flu vaccine · a shipment will bring more' };
    }
    if (c.state !== 'wait') return null;
    // Will-call pickup: hand over the pre-made bag with a card-reader beat.
    if (o && o.pickup) {
      if (h && h.type === 'pickup' && h.bag === o.pickup) return { text: `Ring up ${c.name} and hand over the bag`, act: act_pickupHandoff };
      if (h) return { text: 'Free your hands to carry their bag over' };
      if (!o.pickup.fetched) return { text: `${c.name}'s bag is on the Pick-up wall, filed by last name` };
      return { text: `Pick the bag back up for ${c.name}` };
    }
    // Solo one-item order: hand the single item straight across, no bag.
    const solo = soloItem(o);
    if (solo && o.items.filter((x) => x.kind !== 'flu').every(soloReady) && o.items.filter((x) => x.kind === 'flu').every(itemDone)) {
      if (h && soloHoldMatches(h, solo)) return { text: `Hand the ${itemName(solo)} to ${c.name}`, act: act_handOffSolo };
      if (h) return { text: `Hold the ${itemName(solo)} to hand it to ${c.name}` };
      return { text: `Pick the ${itemName(solo)} back up to hand it over` };
    }
    if (o && o.items.length && G.basket.length && o.items.every(itemDone)) {
      if (h) return { text: 'Free your hands to bag the order' };
      return { text: `Bag up ${c.name}'s order`, act: act_handOff };
    }
    if (o && o.items.some((x) => x.kind === 'flu' && !x.given)) return { text: `Show ${c.name} to the flu shot chair`, act: act_walkToFlu };
    return { text: `Chat with ${c.name}`, act: act_chat };
  }
  if (id.startsWith('bin:')) return binPrompt(+id.split(':')[1]);
  if (id === 'puppy') return { text: G.catCooldown > 0 ? 'Biscuit is wiggling...' : 'Pet Biscuit the puppy', act: act_petPuppy };
  if (id === 'ball') return W.ball.visible ? { text: 'Toss the ball for Biscuit', act: act_ball } : null;
  if (id === 'record') return { text: `Next song ♪  (${Sound.songTitle})`, act: act_nextSong };
  if (id === 'bell') return { text: 'Ring the bell', act: act_bell };
  return null;
}
const ray = new THREE.Raycaster();
ray.far = 2.6;
// what each hand would do with whatever is under the crosshair
let currentPrompt = null;
let handPrompts = { left: null, right: null };
function promptsAt(hits) {
  const out = {};
  for (const side of ['left', 'right']) {
    out[side] = null;
    for (const h of hits) {
      if (h.object.userData.interact === 'block') break;
      const pr = withSide(side, () => promptFor(h.object.userData.interact));
      if (pr) {
        out[side] = pr;
        break;
      }
    }
  }
  return out;
}
function updateInteraction() {
  ray.setFromCamera({ x: 0, y: 0 }, camera);
  setPrompt(promptsAt(ray.intersectObjects(hitList, false)));
}
let lastPromptText = '';
// E uses the right hand's action if it has one, otherwise the left's
function preferredSide(ps) {
  if (ps.right && ps.right.act) return 'right';
  if (ps.left && ps.left.act) return 'left';
  return null;
}
function setPrompt(ps) {
  ps = ps || { left: null, right: null };
  handPrompts = ps;
  const side = preferredSide(ps);
  currentPrompt = side ? ps[side] : ps.right || ps.left;
  const el = $('prompt');
  const L = ps.left, R = ps.right;
  const line = (pr, key) => (pr.act ? `<span class="key">${key}</span>${pr.text}` : `<span class="dim">${pr.text}</span>`);
  let txt = '';
  if (L && R && L.text === R.text) txt = line(R, 'E');
  else if (L || R) {
    // the two hands would do different things: show what each mouse button does
    const any = (L && L.act) || (R && R.act);
    const parts = [];
    if (L && (L.act || !any)) parts.push(line(L, 'L-click'));
    if (R && (R.act || !any)) parts.push(line(R, 'R-click'));
    txt = parts.join('<span class="sep"></span>');
  }
  if (txt !== lastPromptText) {
    el.innerHTML = txt;
    el.classList.toggle('show', !!(L || R));
    lastPromptText = txt;
  }
  $('crosshair').classList.toggle('active', !!side);
}
function interact(side) {
  if (G.mode !== 'play') return;
  side = side || preferredSide(handPrompts);
  const pr = side && handPrompts[side];
  if (!pr || !pr.act) return;
  if (G.busy) return;
  G.busy = true;
  setTimeoutGame(0.3, () => (G.busy = false));
  // the clicked hand stays active, so anything the action finishes later goes to that hand
  G.side = side;
  pr.act();
  refreshHolding();
}

// ---------- HUD ----------
function itemIcon(it) {
  if (it.kind === 'pill') return `<span class="pill-ico sm ${MEDS[it.med].shape}" style="--c:${MEDS[it.med].color}"></span>`;
  if (it.kind === 'liquid') return `<span class="bottle-ico" style="--c:${LIQUIDS[it.liq].color}"></span>`;
  if (it.kind === 'flu') return '<span class="shot-ico"></span>';
  return `<span class="box-ico" style="--c:${PRODUCTS[it.product][2]}"></span>`;
}
function stageText(it, st) {
  if (st === 'new') return G.labelQueue.includes(it) ? (G.printing ? 'printing...' : 'label ready') : 'waiting';
  if (it.kind === 'flu') return { fetch: 'needs a shot', fetched: 'give it', given: '✓ given' }[st];
  const T = { labeled: it.kind === 'pill' ? 'ready to count' : 'ready to pour', stickers: 'needs stickers', filled: 'needs a cap', capped: 'to the basket', basket: '✓ in basket', fetch: 'in the shop', fetched: 'to the basket', blocked: '⚠ allergy' };
  return T[st] || '';
}
function itemRow(it) {
  const st = itemStage(it);
  const sub = it.kind === 'pill' ? `${MEDS[it.med].colorName} ${SHAPE_WORD[MEDS[it.med].shape]}` : it.kind === 'liquid' ? LIQUIDS[it.liq].sub : it.kind === 'flu' ? 'flu shot chair, front left of the shop' : `${it.aisle} aisle`;
  const warn = it.warnings && it.warnings.length ? `<div class="oc-warn">${it.warnings.map((w) => `<span class="wtag" style="--c:${WARNINGS[w].color}">${WARNINGS[w].text}</span>`).join('')}</div>` : '';
  return `<div class="oc-item ${st === 'basket' || st === 'given' ? 'done' : ''} ${st === 'blocked' ? 'alert' : ''}">${itemIcon(it)}<div class="oc-info"><div class="oc-name">${itemName(it)} <span class="oc-qty">${itemAmount(it)}</span></div><div class="oc-sub">${sub}</div>${warn}</div><div class="oc-stage">${stageText(it, st)}</div></div>`;
}
function refreshOrderCard() {
  const el = $('orderCard');
  const o = G.order;
  const chores = choreList();
  const choreHtml = chores.length ? `<div class="oc-chores"><div class="oc-chead">Around the shop</div>${chores.map((t) => `<div class="oc-chore">${t}</div>`).join('')}</div>` : '';
  if (!o) {
    const idle = chores.length ? 'A good time to do a little chore ♡' : 'Enjoy the music, pet the puppy ♡';
    el.innerHTML = `<div class="oc-title">No prescriptions right now</div><div class="oc-sub">${G.customer ? 'Someone is walking in...' : idle}</div>${choreHtml}`;
    refreshHolding();
    return;
  }
  const hasRx = rxItems(o).length > 0;
  let html = `<div class="oc-head"><div class="oc-title">${o.patient}</div><div class="oc-rx">${o.pickup ? 'Pick-up' : hasRx && o.scanned ? 'Rx ' + o.rxNo : ''}</div></div>`;
  if (o.pickup) {
    html += `<div class="oc-item"><span class="box-ico" style="--c:#dcebe2"></span><div class="oc-info"><div class="oc-name">Ready bag for ${o.patient}</div><div class="oc-sub">Filed under "${fileName(o.patient)}" · card payment</div></div><div class="oc-stage">${o.pickup.handed ? '✓ handed' : o.pickup.fetched ? 'carry it over' : 'on the pick-up wall'}</div></div>`;
  } else {
    if (!o.scanned) html += `<div class="oc-item"><span class="pill-ico sm unknown"></span><div class="oc-info"><div class="oc-name">Prescription</div><div class="oc-sub">${o.picked ? 'Scan it to see what is on it' : 'Waiting at Drop-off'}</div></div></div>`;
    for (const it of o.items) if (o.scanned || it.kind === 'otc' || it.kind === 'flu') html += itemRow(it);
  }
  html += `<div class="oc-next">${nextHint(o)}</div>${choreHtml}`;
  el.innerHTML = html;
  refreshHolding();
}
function heldLabel(h) {
  if (h.type === 'rx') return 'prescription';
  if (h.type === 'stock') return `<span class="sw" style="background:${MEDS[h.med].color}"></span>${MEDS[h.med].name} stock bottle`;
  if (h.type === 'syrup') return `<span class="sw" style="background:${LIQUIDS[h.liq].color}"></span>${LIQUIDS[h.liq].name} syrup`;
  if (h.type === 'otc') return `<span class="sw" style="background:${PRODUCTS[h.product][2]}"></span>${PRODUCTS[h.product][0]}`;
  if (h.type === 'restock') return h.flu ? '<span class="sw" style="background:#3f7fd0"></span>flu vaccines for the flu fridge' : `<span class="sw" style="background:${MEDS[h.med].color}"></span>new ${MEDS[h.med].name} for the shelf`;
  if (h.type === 'flu') return '<span class="sw" style="background:#7fbdf0"></span>flu vaccine';
  if (h.type === 'pickup') return `<span class="sw" style="background:#dcebe2"></span>${h.bag && h.bag.name ? h.bag.name + "'s bag" : 'pickup bag'}`;
  const d = h.vial.data;
  const word = bottleWord(d.kind);
  const filled = d.kind === 'liquid' ? d.ml > 0 : d.count > 0;
  const amt = d.kind === 'liquid' ? `${d.ml} mL` : `${d.count}`;
  const nm = d.item ? itemName(d.item) + ' ' : '';
  return d.capped ? `${nm}${word} (${amt}), capped` : filled ? `filled ${nm}${word}` : d.labeled ? `labeled ${nm}${word}` : `empty ${word}`;
}
function refreshHolding() {
  const L = G.hands.left, R = G.hands.right;
  const rows = [];
  if (L) rows.push(`<div class="hold-row"><span class="hand-tag">Left hand</span>${heldLabel(L)}</div>`);
  if (R) rows.push(`<div class="hold-row"><span class="hand-tag">Right hand</span>${heldLabel(R)}</div>`);
  $('holding').innerHTML = rows.join('');
  $('holding').classList.toggle('show', rows.length > 0);
}
function refreshStats() {
  const l = levelFor(G.xp);
  const lo = LEVELS[l - 1], hi = LEVELS[l];
  const pct = hi === undefined ? 100 : Math.round(((G.xp - lo) / (hi - lo)) * 100);
  $('stats').innerHTML = `<div class="st-clock">${formatClock(G.clock)}</div><div class="st-row">Day ${G.day} · ♡ ${G.stats.served} helped · ✿ ${G.stats.tips}</div><div class="st-level"><b>Lv ${l}</b><div class="xpbar"><i style="width:${pct}%"></i></div><span>${hi === undefined ? 'max' : `${G.xp}/${hi} XP`}</span></div>`;
}
function refreshMusic() {
  $('musicState').textContent = Sound.musicOn ? `♪ ${Sound.songTitle}` : '♪ off';
}
let toastTimer = 0;
function toast(msg, dur = 2.8) {
  const el = $('toast');
  el.innerHTML = msg;
  el.classList.add('show');
  toastTimer = dur;
}
function setScreen(o, stage) {
  if (W.screen.material.map) W.screen.material.map.dispose();
  W.screen.material.map = canvasTex(drawScreen(o, stage));
  W.screen.material.needsUpdate = true;
}

// phone trill and blinking light while an allergy call is waiting
function updatePhone(dt) {
  const ph = W.phone;
  const ringing = G.phoneRing && Focus.view !== PhoneView;
  if (ringing) {
    G.ringT -= dt;
    if (G.ringT < 0) {
      G.ringT = 2.4;
      Sound.sfx.ring();
    }
  }
  const buzz = ringing && G.ringT > 1.75;
  if (Focus.view !== PhoneView) ph.handset.rotation.z = buzz ? Math.sin(G.t * 60) * 0.06 : 0;
  ph.led.material.color.set(ringing ? (Math.sin(G.t * 8) > 0 ? '#ff5d73' : '#7a2335') : '#c9d4e2');
}

// ---------- particles ----------
const TEX = {
  heart: canvasTex(spriteCanvas('heart')),
  sparkle: canvasTex(spriteCanvas('sparkle')),
  note: canvasTex(spriteCanvas('note')),
  soft: canvasTex(spriteCanvas('soft')),
};
const fx = [];
function burstAt(pos, kind, n, spread = 0.15) {
  for (let i = 0; i < n; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX[kind], transparent: true, depthWrite: false }));
    s.position.copy(pos).add(new THREE.Vector3(rand(-spread, spread), rand(-0.05, 0.05), rand(-spread, spread)));
    const sz = kind === 'sparkle' ? 0.06 : 0.09;
    s.scale.setScalar(sz);
    scene.add(s);
    fx.push({ s, vx: rand(-0.08, 0.08), vy: rand(0.25, 0.5), life: -i * 0.06, max: rand(1.1, 1.7), sz });
  }
}
function handWorld() {
  const p = new THREE.Vector3();
  handHolder.group.getWorldPosition(p);
  return p;
}
const steam = [];
for (let i = 0; i < 7; i++) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.soft, color: '#ffffff', transparent: true, opacity: 0, depthWrite: false }));
  scene.add(s);
  steam.push({ s, t: i / 7 });
}
let noteTimer = 2;
function updateFx(dt) {
  for (let i = fx.length - 1; i >= 0; i--) {
    const f = fx[i];
    f.life += dt;
    if (f.life < 0) {
      f.s.visible = false;
      continue;
    }
    f.s.visible = true;
    const k = f.life / f.max;
    f.s.position.x += f.vx * dt;
    f.s.position.y += f.vy * dt;
    f.s.material.opacity = k < 0.2 ? k / 0.2 : 1 - (k - 0.2) / 0.8;
    f.s.scale.setScalar(f.sz * (1 + k * 0.6));
    if (k >= 1) {
      scene.remove(f.s);
      f.s.material.dispose();
      fx.splice(i, 1);
    }
  }
  for (const st of steam) {
    st.t += dt * 0.28;
    if (st.t > 1) st.t -= 1;
    const o = W.steamOrigin;
    st.s.position.set(o.x + Math.sin(st.t * 9 + G.t) * 0.02 * st.t, o.y + st.t * 0.22, o.z + Math.cos(st.t * 7) * 0.01);
    st.s.scale.setScalar(0.03 + st.t * 0.09);
    st.s.material.opacity = Math.sin(st.t * Math.PI) * 0.22;
  }
  if (Sound.started && Sound.musicOn) {
    noteTimer -= dt;
    if (noteTimer < 0) {
      noteTimer = rand(2.5, 5);
      const p = new THREE.Vector3();
      W.platter.getWorldPosition(p);
      burstAt(p.add(new THREE.Vector3(0, 0.1, 0)), 'note', 1, 0.05);
    }
  }
}

// ---------- time of day ----------
const TOD = [
  { t: 960, top: '#7fb2ea', bottom: '#e4f0fb', glow: '#fff4e0', sun: '#fff6ec', si: 1.9, sp: [-5, 8, 16], hi: 0.55, win: 0.1, stars: 0, street: 0 },
  { t: 1060, top: '#78a6e0', bottom: '#f6e6d6', glow: '#ffe2c0', sun: '#fff0e0', si: 1.7, sp: [-6, 4.6, 16], hi: 0.52, win: 0.3, stars: 0, street: 0 },
  { t: 1120, top: '#5c74b8', bottom: '#f0b8a0', glow: '#ffb890', sun: '#ffe6d4', si: 1.0, sp: [-7, 2.2, 16], hi: 0.48, win: 0.9, stars: 0.1, street: 0.6 },
  { t: 1170, top: '#2c3a78', bottom: '#7a7fb8', glow: '#9a8ac0', sun: '#d8dcf5', si: 0.35, sp: [-6, 3, 16], hi: 0.44, win: 1.4, stars: 0.5, street: 1 },
  { t: 1230, top: '#0f1834', bottom: '#2a3460', glow: '#3a4478', sun: '#b8c8ee', si: 0.25, sp: [6, 9, 14], hi: 0.42, win: 1.6, stars: 1, street: 1 },
];
const cA = new THREE.Color(), cB = new THREE.Color();
function lerpCol(target, a, b, k) {
  cA.set(a);
  cB.set(b);
  target.copy(cA).lerp(cB, k);
}
function applyTime(t) {
  let i = 0;
  while (i < TOD.length - 2 && t > TOD[i + 1].t) i++;
  const a = TOD[i], b = TOD[i + 1];
  const k = clamp((t - a.t) / (b.t - a.t), 0, 1);
  lerpCol(W.sky.uniforms.top.value, a.top, b.top, k);
  lerpCol(W.sky.uniforms.bottom.value, a.bottom, b.bottom, k);
  lerpCol(W.sky.uniforms.glow.value, a.glow, b.glow, k);
  lerpCol(W.sun.color, a.sun, b.sun, k);
  W.sun.intensity = lerp(a.si, b.si, k);
  W.sun.position.set(lerp(a.sp[0], b.sp[0], k), lerp(a.sp[1], b.sp[1], k), lerp(a.sp[2], b.sp[2], k));
  W.sky.uniforms.sunDir.value.copy(W.sun.position).normalize();
  W.hemi.intensity = lerp(a.hi, b.hi, k);
  W.winLit.emissiveIntensity = lerp(a.win, b.win, k);
  W.sky.uniforms.stars.value = lerp(a.stars, b.stars, k);
  const st = lerp(a.street, b.street, k);
  W.streetLight.intensity = st * 12;
  W.streetBulb.material.color.set(st > 0.3 ? '#ffe0a8' : '#7a6a50');
  const rain = G.rain * clamp((t - 1075) / 60, 0, 1);
  W.rainMat.opacity = rain * 0.32;
  W.rain.visible = rain > 0.01;
  const hr = (t / 60) % 12;
  W.clockHour.rotation.z = -(hr / 12) * Math.PI * 2;
  W.clockMin.rotation.z = -((t % 60) / 60) * Math.PI * 2;
}

// ---------- day flow ----------
function showSummary() {
  G.mode = 'summary';
  const d = G.dayStats;
  $('summaryBody').innerHTML = `<div class="sum-row"><span>Customers helped</span><b>${d.served}</b></div><div class="sum-row"><span>Perfect orders</span><b>${d.perfect}</b></div><div class="sum-row"><span>Tips</span><b>✿ ${d.tips}</b></div><div class="sum-row"><span>Flu shots given</span><b>${d.flu || 0}</b></div><div class="sum-row"><span>Chores done</span><b>${d.chores || 0}</b></div><div class="sum-row"><span>XP earned</span><b>${d.xp || 0} · Lv ${levelFor(G.xp)}</b></div><p class="sum-note">${d.served ? 'Every bottle was filled with care. Biscuit is proud of you.' : 'A quiet day. Sometimes that is exactly what we need.'}</p>`;
  $('summaryTitle').textContent = `Day ${G.day} · Closing time`;
  $('summary').classList.remove('hidden');
  $('hud').classList.add('hidden');
  if (document.pointerLockElement) {
    G.suppressPause = true;
    document.exitPointerLock();
  }
}
function nextDay() {
  G.day++;
  G.clock = 960;
  G.dayStats = { served: 0, perfect: 0, tips: 0 };
  G.rain = Math.random() < 0.7 ? rand(0.6, 1) : 0;
  G.usedNames.clear();
  G.pickupBags = [];
  G.nextCustomerIn = 3;
  startChoresDay();
  $('summary').classList.add('hidden');
  $('hud').classList.remove('hidden');
  G.mode = 'play';
  lockPointer();
  refreshStats();
  refreshOrderCard();
}

// ---------- input ----------
function lockPointer() {
  if (G.noLock) return;
  try {
    const r = canvas.requestPointerLock();
    if (r && r.catch) r.catch(() => onLockFail());
  } catch (e) {
    onLockFail();
  }
}
// Pointer lock rejection: on a browser that never supported it, fall back permanently
// to drag-to-look. After the user has already locked once, a rejection is the browser's
// post-Escape cooldown (~1s) -- stay in the pause menu so the user can click again.
function onLockFail() {
  if (G.hasLocked) return;
  enableNoLock();
}
function enableNoLock() {
  if (G.noLock) return;
  G.noLock = true;
  $('pause').classList.add('hidden');
  G.paused = false;
  toast('Drag with the mouse to look around · click to interact', 4);
}
document.addEventListener('pointerlockchange', () => {
  G.locked = document.pointerLockElement === canvas;
  if (G.locked) {
    G.hasLocked = true;
    $('pause').classList.add('hidden');
    $('resumeNote').classList.add('hidden');
    G.paused = false;
  } else if ((G.mode === 'play' || G.mode === 'focus') && !G.noLock && !G.suppressPause) {
    G.paused = true;
    $('resumeNote').classList.add('hidden');
    $('pause').classList.remove('hidden');
    refreshMusic();
  }
  G.suppressPause = false;
});
document.addEventListener('pointerlockerror', () => onLockFail());
const ndc = (e) => [(e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1];
let drag = null;
canvas.addEventListener('mousedown', (e) => {
  if (G.mode === 'start' || G.paused) return;
  if (G.mode === 'focus') {
    if (!G.locked) Focus.onPointer(...ndc(e));
    Focus.onDown(e.button);
    return;
  }
  if (G.mode !== 'play') return;
  if (G.locked) {
    if (e.button === 0) interact('left');
    else if (e.button === 2) interact('right');
  } else if (G.noLock) drag = { x: e.clientX, y: e.clientY, moved: 0 };
});
window.addEventListener('mouseup', (e) => {
  if (G.mode === 'focus') Focus.onUp(e.button);
  if (drag && G.mode === 'play' && drag.moved < 6 && (e.button === 0 || e.button === 2)) {
    ray.setFromCamera({ x: ndc(e)[0], y: ndc(e)[1] }, camera);
    handPrompts = promptsAt(ray.intersectObjects(hitList, false));
    interact(e.button === 0 ? 'left' : 'right');
  }
  drag = null;
});
window.addEventListener('mousemove', (e) => {
  if (G.mode === 'focus') {
    if (G.locked) Focus.onMove(e.movementX, e.movementY);
    else Focus.onPointer(...ndc(e));
    return;
  }
  if (G.mode !== 'play' || G.paused) return;
  let dx = 0, dy = 0;
  if (G.locked) {
    dx = e.movementX;
    dy = e.movementY;
  } else if (drag) {
    dx = e.clientX - drag.x;
    dy = e.clientY - drag.y;
    drag.moved += Math.abs(dx) + Math.abs(dy);
    drag.x = e.clientX;
    drag.y = e.clientY;
  }
  P.yaw -= dx * 0.0022;
  P.pitch = clamp(P.pitch - dy * 0.0022, -1.35, 1.25);
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
window.addEventListener('keydown', (e) => {
  if (e.code === 'Space') e.preventDefault();
  if (e.repeat) return;
  keys[e.code] = true;
  if (G.mode === 'start') return;
  // Escape: the first press leaves the game (the browser releases the mouse and the menu opens);
  // pressing it again while the menu is open closes the menu and goes back to playing.
  if (e.code === 'Escape' && (G.mode === 'play' || G.mode === 'focus')) {
    if (G.paused && !$('pause').classList.contains('hidden')) closePauseMenu();
    else if (G.paused && !$('resumeNote').classList.contains('hidden')) {
      // Escape again: back to the menu
      $('resumeNote').classList.add('hidden');
      $('pause').classList.remove('hidden');
    } else if (G.noLock && !G.paused) {
      G.paused = true;
      $('pause').classList.remove('hidden');
      refreshMusic();
    }
    return;
  }
  if (e.code === 'KeyM') {
    Sound.toggleMusic();
    refreshMusic();
    toast(Sound.musicOn ? `♪ Music on · ${Sound.songTitle}` : 'Music off');
  }
  if (e.code === 'KeyN') act_nextSong();
  if (e.code === 'KeyF') toggleFullscreen();
  if (e.code === 'KeyC') {
    G.showCount = !G.showCount;
    toast(G.showCount ? 'Counter shown' : 'Counter hidden · count by eye!');
  }
  if (G.paused) return;
  if (G.mode === 'play' && e.code === 'KeyE') interact();
  // Q/R as keyboard stand-ins for the left/right hand
  if (G.mode === 'play' && e.code === 'KeyQ') interact('left');
  if (G.mode === 'play' && e.code === 'KeyR') interact('right');
  if (G.mode === 'focus') Focus.onKey(e.code, true);
});
window.addEventListener('keyup', (e) => {
  keys[e.code] = false;
  if (G.mode === 'focus') Focus.onKey(e.code, false);
});
window.addEventListener('blur', () => {
  for (const k in keys) keys[k] = false;
  if (G.mode === 'focus') Focus.onKey('Space', false);
});
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
$('startBtn').addEventListener('click', () => {
  Sound.init();
  G.mode = 'play';
  $('start').classList.add('hidden');
  $('hud').classList.remove('hidden');
  P.x = 0.4;
  P.z = -0.1;
  P.yaw = Math.PI;
  P.pitch = -0.12;
  G.nextCustomerIn = 2.5;
  startChoresDay();
  refreshFluFridge();
  applyRewards();
  lockPointer();
  refreshOrderCard();
  refreshStats();
  refreshMusic();
});
// Escape while the menu is open: close the menu. Browsers won't let the Escape key grab the
// mouse again (and a lock taken during that keypress is dropped straight away, which made the
// menu pop back up), so the game stays paused under a small "click to resume" note and the
// next click locks the mouse and carries on.
function closePauseMenu() {
  if (G.noLock) return resumeFromPause();
  $('pause').classList.add('hidden');
  $('resumeNote').classList.remove('hidden');
}
function resumeFromPause() {
  $('resumeNote').classList.add('hidden');
  if (G.noLock) {
    $('pause').classList.add('hidden');
    G.paused = false;
    return;
  }
  lockPointer();
  // A resume right after Escape can land inside the browser's ~1s pointer-lock
  // cooldown. Retry once the cooldown is safely past so a single press resumes play.
  setTimeout(() => { if (G.paused && !G.locked && !G.noLock) lockPointer(); }, 1100);
}
$('pause').addEventListener('click', (e) => {
  if (e.target.closest('.no-resume')) return;
  resumeFromPause();
});
// menu closed with Escape: any click picks the game back up
$('resumeNote').addEventListener('click', () => resumeFromPause());
$('pMusic').addEventListener('click', () => {
  Sound.toggleMusic();
  refreshMusic();
});
$('pNext').addEventListener('click', () => {
  Sound.nextSong();
  refreshMusic();
});
$('pVol').addEventListener('input', (e) => Sound.setVolume(+e.target.value));
$('sumBtn').addEventListener('click', () => nextDay());
// ---------- fullscreen ----------
function toggleFullscreen() {
  const d = document;
  if (d.fullscreenElement || d.webkitFullscreenElement) {
    (d.exitFullscreen || d.webkitExitFullscreen).call(d);
    return;
  }
  const el = d.documentElement;
  const req = el.requestFullscreen || el.webkitRequestFullscreen;
  if (!req) return toast('Fullscreen is not available in this browser');
  try {
    const r = req.call(el, { navigationUI: 'hide' });
    if (r && r.then) r.then(() => { if (G.mode === 'play' && !G.locked && !G.noLock) lockPointer(); }).catch(() => toast('Fullscreen was blocked by the browser'));
  } catch (e) {
    toast('Fullscreen was blocked by the browser');
  }
}
function refreshFsButtons() {
  const on = !!(document.fullscreenElement || document.webkitFullscreenElement);
  for (const id of ['pFull', 'startFs']) $(id).textContent = on ? '⛶ Exit fullscreen' : '⛶ Fullscreen';
}
document.addEventListener('fullscreenchange', refreshFsButtons);
document.addEventListener('webkitfullscreenchange', refreshFsButtons);
$('pFull').addEventListener('click', toggleFullscreen);
$('startFs').addEventListener('click', toggleFullscreen);

// ---------- main loop ----------
let last = performance.now();
let attractT = 0;
let statsAcc = 0;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - last) / 1000;
  last = now;
  dt = Math.min(dt, 0.05);
  tick(dt);
  renderer.render(scene, camera);
}
// advance the game without drawing (used by automated tests to fast-forward)
async function fastForward(sec, step = 1 / 30) {
  for (let t = 0; t < sec; t += step) {
    tick(step);
    await null; // let promise callbacks (end of tweens, view exits) run between frames
  }
  renderer.render(scene, camera);
}
function tick(dt) {
  if (G.mode === 'start') {
    attractT += dt;
    camera.position.set(0.4 + Math.sin(attractT * 0.11) * 1.4, 1.75, 0.5 + Math.sin(attractT * 0.07) * 0.3);
    camera.lookAt(-0.6 + Math.sin(attractT * 0.08) * 2.4, 1.25, -5);
  }
  if (!G.paused) {
    G.t += dt;
    updateTweens(dt);
    if (G.mode === 'play') {
      updatePlayer(dt);
      updateInteraction();
    }
    if (G.mode === 'focus') Focus.update(dt);
    updateHeldArms();
    Arms.update(dt);
    if (G.mode === 'play' || G.mode === 'focus') {
      G.clock += dt / 2.0;
      statsAcc += dt;
      if (statsAcc > 1) {
        statsAcc = 0;
        refreshStats();
      }
      updateChores(dt);
      if (!G.customer && G.nextCustomerIn > 0) {
        G.nextCustomerIn -= dt;
        if (G.nextCustomerIn <= 0) spawnCustomer();
      }
      if (G.clock >= 1260 && !G.customer && G.mode === 'play') showSummary();
    }
    if (G.customer) {
      updateCustomer(G.customer, dt);
      if (G.customer) positionBubble(G.customer);
    }
    updateDoor(dt);
    updatePhone(dt);
    updateFx(dt);
    if (levelTimer > 0) {
      levelTimer -= dt;
      if (levelTimer <= 0) $('levelUp').classList.remove('show');
    }
    if (G.catCooldown > 0) G.catCooldown -= dt;
    if (G.chatCooldown > 0) G.chatCooldown -= dt;
    if (toastTimer > 0) {
      toastTimer -= dt;
      if (toastTimer <= 0) $('toast').classList.remove('show');
    }
  }
  applyTime(G.clock);
  // ambient animation
  updatePuppy(W.puppy, dt, camera.position);
  updateGate(dt);
  W.platter.rotation.y -= dt * (Sound.musicOn ? 3.5 : 0);
  const rp = W.rain.geometry.attributes.position;
  if (W.rain.visible) {
    for (let i = 0; i < rp.count; i += 2) {
      let y = rp.getY(i) - dt * 9;
      if (y < 0) y += 10;
      rp.setY(i, y);
      rp.setY(i + 1, y - 0.4);
    }
    rp.needsUpdate = true;
  }
  const dpos = W.dust.geometry.attributes.position;
  for (let i = 0; i < dpos.count; i++) {
    dpos.setY(i, dpos.getY(i) + Math.sin(G.t * 0.3 + i) * 0.0006);
    dpos.setX(i, dpos.getX(i) + Math.cos(G.t * 0.2 + i * 1.3) * 0.0005);
  }
  dpos.needsUpdate = true;
  for (const l of W.lamps) l.light.intensity = l.base * (1 + Math.sin(G.t * 2.1 + l.base) * 0.015);
}
applyTime(G.clock);
refreshStats();
requestAnimationFrame(frame);

// small hook for automated testing
window.__pharmacy = { ev: (code) => eval(code), ff: fastForward, G, W, P, keys, camera, scene, Focus, Arms, ScanView, LabelView, CountView, CapView, BagView, WarnView, PourView, PhoneView, PickupView, spawnCustomer, promptFor, interact, setPrompt, applyTime, renderer, makePillMesh, MEDS, LIQUIDS, PRODUCTS, levelFor, addXP, showLevelUp, applyRewards, nextHint, itemStage, refreshOrderCard, generateOrder, CH, FluView, ShipView, TidyView, shipArrive, makeMessy, say, seedPickupBags, BinView };
