// ---------- paper, labels, stickers and screens for multi-item orders ----------
function drawBottleIcon(g, x, y, s, color) {
  g.save();
  g.translate(x, y);
  g.shadowColor = 'rgba(0,0,0,0.22)';
  g.shadowBlur = s * 0.12;
  g.shadowOffsetY = s * 0.05;
  g.fillStyle = '#c97a2a';
  roundRect(g, -s * 0.26, -s * 0.22, s * 0.52, s * 0.62, s * 0.08);
  g.fill();
  g.shadowColor = 'transparent';
  g.fillStyle = color;
  roundRect(g, -s * 0.22, s * 0.02, s * 0.44, s * 0.34, s * 0.06);
  g.fill();
  g.fillStyle = '#c97a2a';
  g.fillRect(-s * 0.12, -s * 0.34, s * 0.24, s * 0.14);
  g.fillStyle = '#f6f3ec';
  roundRect(g, -s * 0.16, -s * 0.46, s * 0.32, s * 0.14, s * 0.03);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.35)';
  g.fillRect(-s * 0.19, -s * 0.16, s * 0.07, s * 0.46);
  g.restore();
}

function drawItemIcon(g, x, y, s, it) {
  if (it.kind === 'pill') drawPillIcon(g, x, y, s, MEDS[it.med]);
  else if (it.kind === 'liquid') drawBottleIcon(g, x, y, s, LIQUIDS[it.liq].color);
  else {
    g.save();
    g.fillStyle = PRODUCTS[it.product][2];
    roundRect(g, x - s * 0.3, y - s * 0.38, s * 0.6, s * 0.76, s * 0.06);
    g.fill();
    g.fillStyle = '#ffffff';
    g.fillRect(x - s * 0.05, y - s * 0.18, s * 0.1, s * 0.36);
    g.fillRect(x - s * 0.18, y - s * 0.05, s * 0.36, s * 0.1);
    g.restore();
  }
}

// Sticker on the pill or syrup bottle. One per prescription item.
function drawVialLabel(o, it) {
  const c = makeCanvas(1024, 420);
  const g = c.getContext('2d');
  g.fillStyle = '#fdfdfb';
  g.fillRect(0, 0, 1024, 420);
  g.fillStyle = '#3f7fd0';
  g.fillRect(0, 0, 1024, 74);
  g.fillStyle = '#ffffff';
  g.font = `900 40px ${FONT}`;
  g.fillText('✚ Cozy Corner Pharmacy', 28, 50);
  g.textAlign = 'right';
  g.font = `800 30px ${FONT}`;
  g.fillText(`Rx ${o.rxNo}-${it.id}`, 996, 50);
  g.textAlign = 'left';
  g.fillStyle = '#2c3a4d';
  g.font = `900 50px ${FONT}`;
  g.fillText(o.patient.toUpperCase(), 28, 134);
  drawItemIcon(g, 70, 200, 84, it);
  g.fillStyle = '#2c3a4d';
  g.font = `900 56px ${FONT}`;
  g.fillText(itemName(it), 126, 218);
  g.textAlign = 'right';
  g.fillStyle = '#c0574a';
  g.font = `900 52px ${FONT}`;
  g.fillText(it.kind === 'pill' ? `QTY ${it.qty}` : `${it.ml} mL`, 996, 218);
  g.textAlign = 'left';
  g.fillStyle = '#7a8797';
  g.font = `700 24px ${FONT}`;
  const sub = it.kind === 'pill' ? `${MEDS[it.med].colorName} ${SHAPE_WORD[MEDS[it.med].shape]}` : LIQUIDS[it.liq].sub;
  g.fillText(sub, 128, 250);
  g.fillStyle = '#3d4a5c';
  g.font = `700 30px ${FONT}`;
  wrapText(g, it.directions, 28, 298, 968, 34);
  if (it.warnings && it.warnings.length) {
    g.fillStyle = '#c0574a';
    g.font = `800 27px ${FONT}`;
    g.fillText('⚠ ' + it.warnings.map((w) => WARNINGS[w].text).join('  ·  '), 28, 352);
  }
  g.fillStyle = '#7a8797';
  g.font = `700 24px ${FONT}`;
  g.fillText(`Dr. ${o.doctor} · ${o.clinic}`, 28, 400);
  g.textAlign = 'right';
  g.fillText(`Refills: ${o.refills}`, 996, 400);
  return c;
}

// The paper prescription the customer hands over. The barcode must stay at (36,520,200,120): RX_BARCODE matches it.
function drawRxPaper(o) {
  const c = makeCanvas(512, 680);
  const g = c.getContext('2d');
  g.fillStyle = '#fffdf8';
  g.fillRect(0, 0, 512, 680);
  g.fillStyle = '#e8f0fa';
  g.fillRect(0, 0, 512, 96);
  g.fillStyle = '#2f5f9a';
  g.font = `900 30px ${FONT}`;
  g.fillText(o.clinic, 30, 50);
  g.fillStyle = '#7a8797';
  g.font = `700 18px ${FONT}`;
  g.fillText('12 Fern Street · (555) 0142', 30, 78);
  g.fillStyle = '#6b7a8e';
  g.font = `800 18px ${FONT}`;
  g.fillText('PATIENT', 30, 128);
  g.fillStyle = '#2b3c78';
  g.font = `400 36px ${HAND}`;
  g.fillText(o.patient, 120, 132);
  g.strokeStyle = 'rgba(47,95,154,0.25)';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(118, 140);
  g.lineTo(480, 140);
  g.stroke();
  g.fillStyle = '#2f5f9a';
  g.font = `900 54px ${FONT}`;
  g.fillText('℞', 26, 206);
  const rx = rxItems(o);
  const per = Math.min(130, 320 / Math.max(1, rx.length));
  rx.forEach((it, i) => {
    const y = 186 + i * per;
    g.fillStyle = '#2b3c78';
    g.font = `400 34px ${HAND}`;
    g.fillText(itemName(it), 92, y);
    g.font = `400 26px ${HAND}`;
    g.fillText(it.kind === 'pill' ? `Disp: #${it.qty} (${numberWord(it.qty)})` : `Disp: ${it.ml} mL`, 92, y + 32);
    g.font = `400 22px ${HAND}`;
    wrapText(g, `Sig: ${it.directions.toLowerCase()}`, 92, y + 60, 390, 24);
  });
  g.fillStyle = '#2b3c78';
  g.font = `400 26px ${HAND}`;
  g.fillText(`Refills: ${o.refills}`, 290, 548);
  g.font = `400 38px ${HAND}`;
  g.fillText(`Dr. ${o.doctor}`, 290, 612);
  g.strokeStyle = '#2b3c78';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(286, 624);
  g.lineTo(486, 624);
  g.stroke();
  g.fillStyle = '#7a8797';
  g.font = `700 16px ${FONT}`;
  g.fillText('signature', 290, 646);
  // barcode
  g.fillStyle = '#ffffff';
  g.fillRect(36, 520, 200, 120);
  g.fillStyle = '#1d2733';
  let x = 46;
  let seed = o.rxNo;
  while (x < 226) {
    seed = (seed * 9301 + 49297) % 233280;
    const w = 2 + (seed % 4);
    g.fillRect(x, 528, w, 84);
    x += w + 2 + (seed % 3);
  }
  g.font = `700 16px ${FONT}`;
  g.textAlign = 'center';
  g.fillText(`RX ${o.rxNo}`, 136, 632);
  g.textAlign = 'left';
  return c;
}

// Pharmacy computer screen. A red alert replaces the calm blue when an allergy is found.
function drawScreen(o, stage) {
  const c = makeCanvas(512, 320);
  const g = c.getContext('2d');
  const blocked = o && stage !== 'idle' ? o.items.find((x) => x.blocked) : null;
  g.fillStyle = blocked ? '#7a2335' : '#1f3f66';
  g.fillRect(0, 0, 512, 320);
  g.fillStyle = blocked ? '#ffb3c0' : '#9fd0ff';
  g.font = `800 28px ${FONT}`;
  g.fillText('✚ Rx Station', 22, 42);
  if (!o || stage === 'idle') {
    g.fillStyle = 'rgba(159,208,255,0.7)';
    g.font = `700 24px ${FONT}`;
    g.fillText('Waiting for a prescription...', 22, 120);
    g.fillStyle = 'rgba(159,208,255,0.2)';
    for (let i = 0; i < 4; i++) g.fillRect(22, 160 + i * 30, 240 + ((i * 71) % 180), 12);
    return c;
  }
  g.textAlign = 'right';
  g.font = `700 20px ${FONT}`;
  g.fillText(`Rx ${o.rxNo}`, 490, 42);
  g.textAlign = 'left';
  g.fillStyle = '#ffffff';
  g.font = `900 30px ${FONT}`;
  g.fillText(o.patient, 22, 84);
  let y = 126;
  for (const it of o.items) {
    if (it.kind === 'otc' || it.kind === 'flu') continue;
    g.beginPath();
    g.arc(34, y - 8, 9, 0, Math.PI * 2);
    g.fillStyle = itemColor(it);
    g.fill();
    g.fillStyle = it.blocked ? '#ffb3c0' : '#ffffff';
    g.font = `800 24px ${FONT}`;
    g.fillText(`${it.blocked ? '⚠ ' : ''}${itemName(it)}  ${it.kind === 'pill' ? '× ' + it.qty : it.ml + ' mL'}`, 54, y);
    if (it.warnings && it.warnings.length) {
      g.fillStyle = 'rgba(255,255,255,0.65)';
      g.font = `700 16px ${FONT}`;
      g.fillText(it.warnings.map((w) => WARNINGS[w].text).join(' · '), 56, y + 20);
      y += 18;
    }
    y += 38;
  }
  if (blocked) {
    g.fillStyle = '#ffdde3';
    roundRect(g, 16, 226, 480, 82, 14);
    g.fill();
    g.fillStyle = '#7a2335';
    g.font = `900 22px ${FONT}`;
    g.fillText(`ALLERGY: ${o.patient} can't take ${MEDS[blocked.med].name}`, 30, 258);
    g.font = `800 20px ${FONT}`;
    g.fillText(`☎ Call Dr. ${o.doctor} on the counter phone`, 30, 290);
  } else {
    const extra = otcItems(o).map((x) => `${itemName(x)} (${x.aisle})`);
    if (fluItems(o).length) extra.push('Flu shot');
    if (extra.length) {
      g.fillStyle = 'rgba(159,208,255,0.85)';
      g.font = `700 18px ${FONT}`;
      g.fillText('Also: ' + extra.join(', '), 22, 296);
    }
  }
  return c;
}

function drawReceipt(o) {
  const c = makeCanvas(300, 400);
  const g = c.getContext('2d');
  g.fillStyle = '#fbfaf6';
  g.fillRect(0, 0, 300, 400);
  g.fillStyle = '#3f7fd0';
  g.font = `900 24px ${FONT}`;
  g.textAlign = 'center';
  g.fillText('✚ Cozy Corner', 150, 40);
  g.fillStyle = '#4a3b33';
  g.font = `700 18px ${FONT}`;
  g.fillText(o ? o.patient : '', 150, 68);
  g.textAlign = 'left';
  g.strokeStyle = 'rgba(0,0,0,0.25)';
  g.setLineDash([6, 5]);
  g.beginPath();
  g.moveTo(16, 84);
  g.lineTo(284, 84);
  g.stroke();
  g.setLineDash([]);
  let y = 114;
  for (const it of o ? o.items : []) {
    g.fillStyle = '#4a3b33';
    g.font = `800 18px ${FONT}`;
    g.fillText(itemName(it), 18, y);
    g.textAlign = 'right';
    g.font = `700 18px ${FONT}`;
    g.fillText(itemAmount(it), 282, y);
    g.textAlign = 'left';
    y += 30;
  }
  g.fillStyle = '#7a685c';
  g.font = `400 24px ${HAND}`;
  g.textAlign = 'center';
  g.fillText('feel better soon ♡', 150, 360);
  return c;
}

// The pickup card-reader receipt: a short printed strip with the shop header, the pickup
// name, a tiny total, and a dashed perforation to tear along.
function drawPickupReceipt(o) {
  const c = makeCanvas(240, 420);
  const g = c.getContext('2d');
  g.fillStyle = '#fbfaf6';
  g.fillRect(0, 0, 240, 420);
  g.fillStyle = '#3f7fd0';
  g.font = `900 22px ${FONT}`;
  g.textAlign = 'center';
  g.fillText('✚ Cozy Corner', 120, 44);
  g.fillStyle = '#7a685c';
  g.font = `700 14px ${FONT}`;
  g.fillText('P H A R M A C Y', 120, 66);
  g.fillStyle = '#4a3b33';
  g.font = `700 18px ${FONT}`;
  g.fillText('Will-call pickup', 120, 108);
  g.font = `400 22px ${HAND}`;
  g.fillText(o && o.patient ? o.patient : '', 120, 140);
  g.font = `700 14px ${FONT}`;
  g.fillStyle = '#7a685c';
  g.fillText('Card ending  •••• 42', 120, 170);
  g.strokeStyle = 'rgba(0,0,0,0.25)';
  g.setLineDash([6, 5]);
  g.beginPath();
  g.moveTo(16, 198);
  g.lineTo(224, 198);
  g.stroke();
  g.setLineDash([]);
  g.textAlign = 'left';
  g.fillStyle = '#4a3b33';
  g.font = `700 16px ${FONT}`;
  g.fillText('Prescription', 24, 230);
  g.textAlign = 'right';
  g.fillText('$12.00', 216, 230);
  g.textAlign = 'left';
  g.fillText('Insurance adj.', 24, 254);
  g.textAlign = 'right';
  g.fillText('-$4.00', 216, 254);
  g.textAlign = 'left';
  g.font = `900 18px ${FONT}`;
  g.fillText('Total', 24, 288);
  g.textAlign = 'right';
  g.fillText('$8.00', 216, 288);
  // Perforation line — this is where the player tears.
  g.strokeStyle = '#a59a85';
  g.setLineDash([3, 4]);
  g.beginPath();
  g.moveTo(10, 332);
  g.lineTo(230, 332);
  g.stroke();
  g.setLineDash([]);
  g.fillStyle = '#7a685c';
  g.font = `400 18px ${HAND}`;
  g.textAlign = 'center';
  g.fillText('thanks for stopping by ♡', 120, 380);
  return c;
}

function drawWarnIcon(g, icon, x, y, s) {
  g.save();
  g.translate(x, y);
  g.fillStyle = '#ffffff';
  g.strokeStyle = '#ffffff';
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.lineWidth = s * 0.1;
  if (icon === 'fork') {
    g.beginPath();
    g.moveTo(-s * 0.2, -s * 0.4);
    g.lineTo(-s * 0.2, s * 0.4);
    for (const dx of [-0.32, -0.08]) {
      g.moveTo(s * dx, -s * 0.4);
      g.lineTo(s * dx, -s * 0.1);
    }
    g.moveTo(-s * 0.32, -s * 0.1);
    g.lineTo(-s * 0.08, -s * 0.1);
    g.moveTo(s * 0.22, s * 0.4);
    g.lineTo(s * 0.22, -s * 0.4);
    g.stroke();
    g.beginPath();
    g.ellipse(s * 0.27, -s * 0.18, s * 0.08, s * 0.22, 0, 0, Math.PI * 2);
    g.fill();
  } else if (icon === 'moon') {
    g.beginPath();
    g.arc(0, 0, s * 0.38, 0, Math.PI * 2);
    g.fill();
    g.globalCompositeOperation = 'destination-out';
    g.beginPath();
    g.arc(s * 0.18, -s * 0.12, s * 0.32, 0, Math.PI * 2);
    g.fill();
    g.globalCompositeOperation = 'source-over';
  } else if (icon === 'drop') {
    g.beginPath();
    g.moveTo(0, -s * 0.44);
    g.bezierCurveTo(s * 0.12, -s * 0.2, s * 0.34, 0, s * 0.3, s * 0.16);
    g.arc(0, s * 0.16, s * 0.3, 0, Math.PI);
    g.bezierCurveTo(-s * 0.34, 0, -s * 0.12, -s * 0.2, 0, -s * 0.44);
    g.fill();
  } else if (icon === 'sun') {
    g.beginPath();
    g.arc(0, 0, s * 0.2, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      g.moveTo(Math.cos(a) * s * 0.3, Math.sin(a) * s * 0.3);
      g.lineTo(Math.cos(a) * s * 0.44, Math.sin(a) * s * 0.44);
    }
    g.stroke();
  } else if (icon === 'shake') {
    roundRect(g, -s * 0.14, -s * 0.22, s * 0.28, s * 0.58, s * 0.06);
    g.fill();
    g.fillRect(-s * 0.07, -s * 0.38, s * 0.14, s * 0.16);
    g.beginPath();
    for (const sx of [-1, 1]) {
      g.moveTo(sx * s * 0.28, -s * 0.12);
      g.quadraticCurveTo(sx * s * 0.38, 0, sx * s * 0.28, s * 0.12);
      g.moveTo(sx * s * 0.38, -s * 0.2);
      g.quadraticCurveTo(sx * s * 0.5, 0, sx * s * 0.38, s * 0.2);
    }
    g.lineWidth = s * 0.06;
    g.stroke();
  } else {
    g.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const ex = Math.cos(a) * s * 0.42, ey = Math.sin(a) * s * 0.42;
      g.moveTo(0, 0);
      g.lineTo(ex, ey);
      for (const side of [-1, 1]) {
        g.moveTo(ex * 0.6, ey * 0.6);
        g.lineTo(ex * 0.6 + Math.cos(a + side * 0.9) * s * 0.14, ey * 0.6 + Math.sin(a + side * 0.9) * s * 0.14);
      }
    }
    g.stroke();
  }
  g.restore();
}

// Round warning sticker with a transparent background (used with alphaTest).
function drawWarningSticker(id) {
  const w = WARNINGS[id];
  const c = makeCanvas(256, 256);
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.arc(128, 128, 124, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = w.color;
  g.beginPath();
  g.arc(128, 128, 114, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = 'rgba(0,0,0,0.12)';
  g.beginPath();
  g.arc(128, 96, 52, 0, Math.PI * 2);
  g.fill();
  drawWarnIcon(g, w.icon, 128, 94, 84);
  g.fillStyle = '#23324a';
  g.font = `900 25px ${FONT}`;
  g.textAlign = 'center';
  const words = w.text.split(' ');
  const mid = Math.ceil(words.length / 2);
  g.fillText(words.slice(0, mid).join(' '), 128, 182);
  g.fillText(words.slice(mid).join(' '), 128, 210);
  return c;
}

// Stock syrup label: wraps around the big bottle, so it repeats twice.
function drawSyrupLabel(i) {
  const L = LIQUIDS[i];
  const c = makeCanvas(768, 220);
  const g = c.getContext('2d');
  g.fillStyle = '#fdfbf6';
  g.fillRect(0, 0, 768, 220);
  g.fillStyle = L.color;
  g.fillRect(0, 0, 768, 40);
  g.fillRect(0, 186, 768, 34);
  for (let k = 0; k < 2; k++) {
    const ox = k * 384;
    drawBottleIcon(g, ox + 58, 112, 90, L.color);
    g.fillStyle = '#3d322c';
    g.font = `900 46px ${FONT}`;
    g.fillText(L.name, ox + 108, 112);
    g.fillStyle = '#7a685c';
    g.font = `700 22px ${FONT}`;
    g.fillText(`${L.sub} · 480 mL`, ox + 112, 150);
  }
  return c;
}

function drawSyrupCard(i) {
  const L = LIQUIDS[i];
  const c = makeCanvas(384, 150);
  const g = c.getContext('2d');
  g.fillStyle = '#fffaf0';
  roundRect(g, 4, 4, 376, 142, 18);
  g.fill();
  g.strokeStyle = L.color;
  g.lineWidth = 8;
  g.stroke();
  drawBottleIcon(g, 64, 80, 96, L.color);
  g.fillStyle = '#3d322c';
  g.font = `900 40px ${FONT}`;
  g.fillText(L.name, 120, 72);
  g.fillStyle = '#7a685c';
  g.font = `700 24px ${FONT}`;
  g.fillText(L.sub, 122, 110);
  return c;
}

// mL markings for the measuring cylinder. 128 px wide maps to 1.8 rad of the cylinder wall.
const CYL = { r: 0.026, h: 0.19, base: 0.008, span: 0.17, max: 150 };
function drawCylinderMarks() {
  const c = makeCanvas(128, 512);
  const g = c.getContext('2d');
  g.fillStyle = '#2f62a8';
  g.font = `900 30px ${FONT}`;
  for (let ml = 10; ml <= CYL.max; ml += 5) {
    const y = 512 - ((CYL.base + (ml / CYL.max) * CYL.span) / CYL.h) * 512;
    const major = ml % 50 === 0, mid = ml % 10 === 0;
    g.fillRect(8, y - 1.5, major ? 52 : mid ? 34 : 18, 3);
    if (major || ml % 25 === 0) g.fillText(String(ml), 64, y + 10);
  }
  g.font = `800 22px ${FONT}`;
  g.fillText('mL', 64, 512 - ((CYL.base + CYL.span) / CYL.h) * 512 - 26);
  return c;
}

function drawStickerSheet() {
  const c = makeCanvas(384, 280);
  const g = c.getContext('2d');
  g.fillStyle = '#f4f7fb';
  roundRect(g, 4, 4, 376, 272, 22);
  g.fill();
  g.strokeStyle = '#c9d6e6';
  g.lineWidth = 6;
  g.stroke();
  g.fillStyle = '#3f7fd0';
  g.font = `900 24px ${FONT}`;
  g.textAlign = 'center';
  g.fillText('WARNING STICKERS', 192, 34);
  return c;
}

function drawToyBallTex() {
  const c = makeCanvas(256, 128);
  const g = c.getContext('2d');
  g.fillStyle = '#e8655f';
  g.fillRect(0, 0, 256, 128);
  g.fillStyle = '#f6d36a';
  g.fillRect(0, 54, 256, 20);
  g.fillStyle = '#ffffff';
  for (let i = 0; i < 6; i++) {
    g.beginPath();
    g.arc(20 + i * 44, 28, 7, 0, Math.PI * 2);
    g.arc(42 + i * 44, 100, 7, 0, Math.PI * 2);
    g.fill();
  }
  return c;
}
