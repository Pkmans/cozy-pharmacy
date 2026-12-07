// ---------- order content: warnings, liquids, shop requests, levels ----------
const WARNINGS = {
  food: { text: 'Take with food', color: '#7fc8a0', icon: 'fork' },
  drowsy: { text: 'May cause drowsiness', color: '#9db4f2', icon: 'moon' },
  water: { text: 'Drink plenty of water', color: '#7cc6ef', icon: 'drop' },
  sun: { text: 'Avoid sunlight', color: '#f5d46a', icon: 'sun' },
  shake: { text: 'Shake well', color: '#f4a9c0', icon: 'shake' },
  fridge: { text: 'Keep in the fridge', color: '#bfe3ff', icon: 'snow' },
};
const WARNING_IDS = Object.keys(WARNINGS);
const MED_WARN = [['drowsy'], ['food'], [], ['sun'], ['food'], ['water'], [], ['drowsy'], ['food', 'water'], ['sun']];
const LIQUIDS = [
  { name: 'Cherrysoothe', color: '#d9465f', sub: 'cough syrup', warn: ['shake'] },
  { name: 'Bubblemend', color: '#f29bc0', sub: 'tummy liquid', warn: ['shake', 'fridge'] },
  { name: 'Minty Calm', color: '#5fc9a2', sub: 'throat syrup', warn: ['shake'] },
];
const LIQ_ML = [60, 75, 90, 100, 120];
const LIQ_DIRS = ['Take 5 mL by mouth twice daily', 'Take 10 mL at bedtime', 'Take 5 mL every 6 hours as needed', 'Take 7.5 mL with breakfast'];
// shop aisle each product lives in (gondola side)
const OTC_AISLE = { 0: 'Cold & Flu', 2: 'Cold & Flu', 1: 'Vitamins', 7: 'Vitamins', 3: 'First Aid', 6: 'First Aid', 4: 'Tummy & Sleep', 5: 'Tummy & Sleep' };
const OTC_ASKS = [
  (p) => `Oh, and could you grab me some ${p}?`,
  (p) => `While you're at it, I need a box of ${p} too.`,
  (p) => `Also... do you have ${p}? I'll take one!`,
];
const LEVELS = [0, 20, 60, 120, 200, 300];
const LEVEL_UNLOCKS = {
  2: { title: 'Warning stickers & shop requests', text: 'Some medicines need warning stickers now (at the printer), and customers may ask for something from the shop aisles. Biscuit found a toy ball!' },
  3: { title: 'Liquid medicines & bigger orders', text: 'Prescriptions can have two items now, including syrups you measure by the mL in the Liquid Medicines corner, next to the counting tray.' },
  4: { title: 'Allergy alerts', text: 'Watch the screen after scanning. If a patient is allergic, the phone rings: call the doctor to switch the medicine. Biscuit got a bandana!' },
  5: { title: 'Head pharmacist', text: 'Orders can have up to three prescriptions now. You are a natural ♡' },
};
function levelFor(xp) {
  let l = 1;
  while (l < LEVELS.length && xp >= LEVELS[l]) l++;
  return l;
}

let ITEM_ID = 1;
function pillItem(med, qtyPool, warn) {
  const kind = MEDS[med].shape === 'capsule' ? 'capsule' : 'tablet';
  return { id: ITEM_ID++, kind: 'pill', med, qty: pick(qtyPool), directions: pick(DIRS[kind]), warnings: warn ? MED_WARN[med].slice() : [] };
}
function liquidItem(liq, warn) {
  return { id: ITEM_ID++, kind: 'liquid', liq, ml: pick(LIQ_ML), directions: pick(LIQ_DIRS), warnings: warn ? LIQUIDS[liq].warn.slice() : [] };
}
function otcItem(product) {
  return { id: ITEM_ID++, kind: 'otc', product, aisle: OTC_AISLE[product] };
}
function fluItem() {
  return { id: ITEM_ID++, kind: 'flu', given: false };
}
function itemName(it) {
  if (it.kind === 'pill') return MEDS[it.med].name;
  if (it.kind === 'liquid') return LIQUIDS[it.liq].name;
  if (it.kind === 'flu') return 'Flu shot';
  return PRODUCTS[it.product][0];
}
function itemAmount(it) {
  if (it.kind === 'pill') return `× ${it.qty}`;
  if (it.kind === 'liquid') return `${it.ml} mL`;
  if (it.kind === 'flu') return '1 dose';
  return 'box';
}
function itemColor(it) {
  if (it.kind === 'pill') return MEDS[it.med].color;
  if (it.kind === 'liquid') return LIQUIDS[it.liq].color;
  if (it.kind === 'flu') return '#7fbdf0';
  return PRODUCTS[it.product][2];
}

// Build a prescription that fits the player's level.
function generateOrder(name, level, forced) {
  const used = new Set();
  const pickMed = () => {
    let m;
    do m = randInt(0, MEDS.length - 1);
    while (used.has(m));
    used.add(m);
    return m;
  };
  const qtyPool = level <= 1 ? [10, 12, 14, 15] : level <= 2 ? [12, 14, 15, 20, 21] : [14, 15, 20, 21, 25, 28, 30];
  const warn = level >= 2;
  let items = [];
  let allergy = null;
  if (forced) {
    items = forced.items.map((f) => (f.kind === 'pill' ? { ...pillItem(f.med, [f.qty], false), warnings: f.warnings || [] } : f.kind === 'liquid' ? { ...liquidItem(f.liq, false), ml: f.ml, warnings: f.warnings || [] } : f.kind === 'flu' ? fluItem() : otcItem(f.product)));
    allergy = forced.allergy ?? null;
  } else {
    const rxCount = level <= 2 ? 1 : level === 3 ? (Math.random() < 0.6 ? 2 : 1) : level === 4 ? 2 : Math.random() < 0.5 ? 3 : 2;
    for (let i = 0; i < rxCount; i++) {
      if (level >= 3 && Math.random() < 0.35 && !items.some((x) => x.kind === 'liquid')) items.push(liquidItem(randInt(0, LIQUIDS.length - 1), warn));
      else items.push(pillItem(pickMed(), qtyPool, warn));
    }
    if (level >= 2 && Math.random() < 0.45) items.push(otcItem(pick(Object.keys(OTC_AISLE).map(Number))));
    const pills = items.filter((x) => x.kind === 'pill');
    if (level >= 4 && pills.length && Math.random() < 0.35) allergy = pick(pills).med;
  }
  for (const it of items) {
    it.order = null;
    it.blocked = it.kind === 'pill' && it.med === allergy;
    it.labelPrinted = false;
    it.bottle = null;
    it.counted = false;
    it.filled = false;
    it.capped = false;
    it.inBasket = false;
    it.obj = null;
    it.stickersDone = !(it.warnings && it.warnings.length);
  }
  G.rxNo += randInt(3, 17);
  const o = {
    patient: name,
    doctor: pick(DOCTORS),
    clinic: pick(CLINICS),
    refills: randInt(0, 3),
    rxNo: G.rxNo,
    items,
    allergy,
    allergyCaught: false,
    picked: false,
    scanned: false,
    attempts: 0,
    rxMesh: null,
  };
  for (const it of items) it.order = o;
  return o;
}
const rxItems = (o) => o.items.filter((x) => x.kind === 'pill' || x.kind === 'liquid');
const otcItems = (o) => o.items.filter((x) => x.kind === 'otc');
const fluItems = (o) => o.items.filter((x) => x.kind === 'flu');

function itemDone(it) {
  return it.inBasket || !!it.given;
}
function itemStage(it) {
  if (it.kind === 'flu') return it.given ? 'given' : it.obj ? 'fetched' : 'fetch';
  if (it.kind === 'otc') return it.inBasket ? 'basket' : it.obj ? 'fetched' : 'fetch';
  if (it.blocked) return 'blocked';
  if (it.inBasket) return 'basket';
  if (it.capped) return 'capped';
  if (it.kind === 'pill' ? it.counted : it.filled) return 'filled';
  if (it.bottle && !it.stickersDone) return 'stickers';
  if (it.bottle) return 'labeled';
  return 'new';
}

// What the player should do next, in plain words.
function nextHint(o) {
  if (!o) return '';
  if (o.pickup) {
    if (!o.pickup.fetched) return `Find ${o.patient}'s bag on the Pick-up wall · bags are filed by last name`;
    const h = G.hand;
    if (h && h.type === 'pickup' && h.bag === o.pickup) return `Talk to ${o.patient} to ring up the card and tear the receipt`;
    return `Pick the bag back up for ${o.patient}`;
  }
  const hasRx = rxItems(o).length > 0;
  if (hasRx && !o.picked) return `Pick up ${o.patient}'s prescription at Drop-off`;
  if (hasRx && !o.scanned) return 'Scan the prescription at the scanner';
  const blocked = o.items.find((x) => x.blocked);
  if (blocked) return `⚠ ${o.patient} is allergic to ${MEDS[blocked.med].name}. Call Dr. ${o.doctor} on the phone`;
  const h = G.hand;
  const holding = h && h.type === 'vial' && h.vial.data.item ? h.vial.data.item : h && (h.type === 'otc' || h.type === 'flu') ? o.items.find((x) => x.obj === h.obj) : null;
  const it = holding || o.items.find((x) => !itemDone(x));
  if (!it) return `All set! Talk to ${o.patient} to bag it up`;
  const n = itemName(it);
  if (it.kind === 'flu') {
    const c = G.customer;
    if (c && (c.state === 'wait')) return `Show ${o.patient} to the flu shot chair (talk to them)`;
    if (c && c.state !== 'flu') return `${o.patient} is walking to the flu shot chair`;
    return it.obj ? `Give ${o.patient} the flu shot at the chair` : 'Take a flu vaccine from the little fridge next to the chair';
  }
  const solo = o.items.filter((x) => x.kind !== 'flu').length === 1;
  switch (itemStage(it)) {
    case 'fetch':
      return `Grab ${n} from the ${it.aisle} aisle in the shop`;
    case 'fetched':
      return solo ? `Hand the ${n} to ${o.patient}` : `Put the ${n} in the pick-up basket`;
    case 'new':
      return it.kind === 'pill' ? `Grab an empty pill bottle for ${n}, then label it at the printer` : `Grab an empty syrup bottle (Liquid Medicines corner), then label it`;
    case 'stickers':
      return `Add warning stickers at the printer`;
    case 'labeled':
      if (it.kind === 'pill') {
        const stockHere = G.stationStock && G.stationStock.med === it.med;
        if (G.stationVial === it.bottle) return stockHere ? `Count ${it.qty} ${n} on the tray` : `Get ${n} from the shelves and count ${it.qty}`;
        return stockHere ? `Set the ${n} bottle on the counting station to count` : `Set the ${n} bottle on the counting station (and its stock bottle, in any order)`;
      }
      return G.liquidBottle === it.bottle ? `Take ${n} from the syrup shelf and pour ${it.ml} mL` : `Set the ${n} bottle on the measuring mat`;
    case 'filled':
      return `Cap the ${n} bottle`;
    case 'capped':
      return solo ? `Hand the ${n} bottle straight to ${o.patient}` : `Put the ${n} bottle in the pick-up basket`;
  }
  return '';
}

// Check what the customer got against the prescription. Returns the first problem, or null.
function checkOrder(o) {
  for (const it of o.items) {
    if (it.kind === 'otc' || it.kind === 'flu') continue;
    const d = it.bottle.data;
    if (it.kind === 'pill') {
      if (d.med !== it.med) return { it, line: `Hmm... my ${MEDS[it.med].name} is usually ${MEDS[it.med].colorName}. These look different.` };
      if (d.count > it.qty) return { it, line: `I think there are a few extra ${MEDS[it.med].name} in here. It should be ${it.qty}.` };
      if (d.count < it.qty) return { it, line: `The ${MEDS[it.med].name} feels a little light. My label says ${it.qty}.` };
    } else {
      if (d.liq !== it.liq) return { it, line: `That's not ${LIQUIDS[it.liq].name}... wrong syrup, I think.` };
      if (Math.abs(d.ml - it.ml) > 5) return { it, line: d.ml > it.ml ? `That's a lot more ${LIQUIDS[it.liq].name} than ${it.ml} mL!` : `The ${LIQUIDS[it.liq].name} looks a bit short of ${it.ml} mL.` };
    }
  }
  return null;
}
