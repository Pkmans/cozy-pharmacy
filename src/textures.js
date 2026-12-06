// ---------- game data ----------
const MEDS = [
  { name: 'Calmora', color: '#b79ce6', colorName: 'lavender', shape: 'round' },
  { name: 'Rosaline', color: '#f497b0', colorName: 'rose pink', shape: 'round' },
  { name: 'Cloudine', color: '#f6f2ea', colorName: 'white', shape: 'round' },
  { name: 'Sunnex', color: '#f5cd45', colorName: 'sunny yellow', shape: 'oval' },
  { name: 'Peachol', color: '#f7a06c', colorName: 'peach', shape: 'oval' },
  { name: 'Tealux', color: '#33aaa4', colorName: 'teal', shape: 'oval' },
  { name: 'Minthra', color: '#7fd9a4', colorName: 'mint green', shape: 'capsule' },
  { name: 'Skyvia', color: '#7fbdf0', colorName: 'sky blue', shape: 'capsule' },
  { name: 'Berrisol', color: '#d43f66', colorName: 'berry red', shape: 'capsule' },
  { name: 'Honeydex', color: '#e09a2e', colorName: 'honey', shape: 'capsule' },
];
const SHAPE_WORD = { round: 'round tablet', oval: 'oval tablet', capsule: 'capsule' };
// barcode area on the prescription paper, in the paper's local plane coords (0.16 x 0.21 m)
const RX_BARCODE = { x0: -0.0688, x1: -0.0063, y0: -0.0556, y1: -0.0926 };
const SHAPE_PLURAL = { round: 'tablets', oval: 'tablets', capsule: 'capsules' };
const FONT = "'CozyNunito','Nunito','Quicksand','Trebuchet MS',sans-serif";
const HAND = "'CozyHand','Segoe Print','Bradley Hand','Comic Sans MS',cursive";

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}
function canvasTex(c, repeatX = 1, repeatY = 1) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeatX !== 1 || repeatY !== 1) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeatX, repeatY);
  }
  return t;
}
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function woodTexture(base = '#b07a4f', rows = 8, w = 1024, h = 1024, gaps = true) {
  const c = makeCanvas(w, h);
  const g = c.getContext('2d');
  const rh = h / rows;
  for (let r = 0; r < rows; r++) {
    let x = -Math.random() * 300;
    while (x < w) {
      const len = 260 + Math.random() * 420;
      const tone = shade(base, (Math.random() - 0.5) * 0.08);
      g.fillStyle = tone;
      g.fillRect(x, r * rh, len, rh);
      for (let i = 0; i < 14; i++) {
        g.strokeStyle = `rgba(60,30,10,${0.04 + Math.random() * 0.07})`;
        g.lineWidth = 1 + Math.random() * 2;
        g.beginPath();
        const yy = r * rh + Math.random() * rh;
        g.moveTo(x, yy);
        for (let xx = x; xx < x + len; xx += 20) g.lineTo(xx, yy + Math.sin(xx * 0.02 + i) * 3);
        g.stroke();
      }
      if (Math.random() < 0.3) {
        g.fillStyle = 'rgba(70,35,15,0.18)';
        g.beginPath();
        g.ellipse(x + Math.random() * len, r * rh + rh / 2, 10 + Math.random() * 8, 5, 0, 0, Math.PI * 2);
        g.fill();
      }
      if (gaps) {
        g.fillStyle = 'rgba(40,20,8,0.55)';
        g.fillRect(x, r * rh, 3, rh);
      }
      x += len;
    }
    if (gaps) {
      g.fillStyle = 'rgba(40,20,8,0.5)';
      g.fillRect(0, r * rh, w, 3);
    }
  }
  return c;
}

function wallpaperTexture(base = '#eef2f7', accent = 'rgba(120,160,210,0.12)', mark = 'rgba(110,155,210,0.22)') {
  const c = makeCanvas(512, 512);
  const g = c.getContext('2d');
  g.fillStyle = base;
  g.fillRect(0, 0, 512, 512);
  for (let x = 0; x < 512; x += 64) {
    g.fillStyle = accent;
    g.fillRect(x + 30, 0, 4, 512);
  }
  g.fillStyle = mark;
  for (let y = 32; y < 512; y += 64)
    for (let x = 0; x < 512; x += 64) {
      const cx = x + ((y / 64) % 2 ? 0 : 32), cy = y;
      g.fillRect(cx - 6, cy - 2, 12, 4);
      g.fillRect(cx - 2, cy - 6, 4, 12);
    }
  return c;
}

function drawPoster(kind) {
  const c = makeCanvas(384, 512);
  const g = c.getContext('2d');
  const themes = {
    flu: ['#cfe5e0', '#3f7f74', 'Flu shots', 'available today', '#f2a07c'],
    ask: ['#f6e3c9', '#a2643c', 'Questions?', 'ask your pharmacist', '#7fa98c'],
    hands: ['#e4ddf2', '#6a5a96', 'Wash your', 'hands often', '#8fc0e8'],
    water: ['#dcebf5', '#3d6a8f', 'Drink water', 'take meds with a glass', '#f2d58a'],
  };
  const [bg, ink, t1, t2, acc] = themes[kind];
  g.fillStyle = bg;
  g.fillRect(0, 0, 384, 512);
  g.fillStyle = acc;
  g.beginPath();
  g.arc(192, 200, 110, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#ffffff';
  if (kind === 'flu') {
    roundRect(g, 120, 185, 150, 30, 15);
    g.fill();
    g.fillStyle = ink;
    g.fillRect(270, 196, 40, 8);
    g.fillRect(100, 180, 20, 40);
  } else if (kind === 'ask') {
    g.font = `900 150px ${FONT}`;
    g.textAlign = 'center';
    g.fillText('?', 192, 255);
    g.textAlign = 'left';
  } else if (kind === 'hands') {
    for (let i = 0; i < 6; i++) {
      g.globalAlpha = 0.8;
      g.beginPath();
      g.arc(140 + (i % 3) * 52, 170 + Math.floor(i / 3) * 60, 22 + (i % 2) * 8, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
  } else {
    g.beginPath();
    g.moveTo(150, 120);
    g.lineTo(234, 120);
    g.lineTo(222, 290);
    g.lineTo(162, 290);
    g.closePath();
    g.fill();
    g.fillStyle = '#8fc0e8';
    g.fillRect(160, 200, 64, 86);
  }
  g.fillStyle = ink;
  g.font = `900 52px ${FONT}`;
  g.textAlign = 'center';
  g.fillText(t1, 192, 380);
  g.font = `700 28px ${FONT}`;
  g.fillText(t2, 192, 425);
  g.font = `800 20px ${FONT}`;
  g.fillText('✚ Cozy Corner Pharmacy', 192, 488);
  return c;
}

function drawHangSign(text, color = '#3f7fd0') {
  const c = makeCanvas(512, 128);
  const g = c.getContext('2d');
  g.fillStyle = color;
  roundRect(g, 4, 4, 504, 120, 30);
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.5)';
  g.lineWidth = 4;
  roundRect(g, 14, 14, 484, 100, 22);
  g.stroke();
  g.fillStyle = '#ffffff';
  g.font = `900 52px ${FONT}`;
  g.textAlign = 'center';
  g.fillText(text, 256, 82);
  return c;
}

const PRODUCTS = [
  ['Sniffle-Ease', 'cold & flu', '#5f8fcf'],
  ['VitaGlow', 'daily vitamins', '#e9a23b'],
  ['Hush Cough', 'honey lemon', '#d98a4a'],
  ['ComfyBand', 'bandages', '#d4615e'],
  ['Calm Tummy', 'antacid', '#7fb59a'],
  ['DreamyNight', 'sleep aid', '#8a7cc4'],
  ['SoftSkin', 'gentle lotion', '#e48fa5'],
  ['ZincUp', 'immune', '#4fa7a0'],
];
function drawProduct(i) {
  const [name, sub, col] = PRODUCTS[i % PRODUCTS.length];
  const c = makeCanvas(256, 320);
  const g = c.getContext('2d');
  g.fillStyle = '#fbf8f2';
  g.fillRect(0, 0, 256, 320);
  g.fillStyle = col;
  g.fillRect(0, 0, 256, 96);
  g.fillRect(0, 290, 256, 30);
  g.fillStyle = '#ffffff';
  g.font = `900 38px ${FONT}`;
  g.textAlign = 'center';
  g.fillText(name, 128, 62);
  g.fillStyle = col;
  g.beginPath();
  g.arc(128, 180, 56, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#ffffff';
  g.fillRect(110, 140, 36, 80);
  g.fillRect(88, 162, 80, 36);
  g.fillStyle = '#5a4a40';
  g.font = `800 26px ${FONT}`;
  g.fillText(sub, 128, 270);
  return c;
}

function drawCategory(text, color) {
  const c = makeCanvas(512, 96);
  const g = c.getContext('2d');
  g.fillStyle = color;
  roundRect(g, 2, 2, 508, 92, 20);
  g.fill();
  g.fillStyle = '#ffffff';
  g.font = `900 48px ${FONT}`;
  g.textAlign = 'center';
  g.fillText(text, 256, 64);
  return c;
}

function drawBinLabel(text) {
  const c = makeCanvas(128, 64);
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 128, 64);
  g.fillStyle = '#4a3b33';
  g.font = `900 38px ${FONT}`;
  g.textAlign = 'center';
  g.fillText(text, 64, 46);
  return c;
}

function terrazzoTexture() {
  const c = makeCanvas(512, 512);
  const g = c.getContext('2d');
  g.fillStyle = '#f4f1ec';
  g.fillRect(0, 0, 512, 512);
  const chips = ['#9fd4c4', '#f2c4cc', '#a9c6e6', '#e8d8bc', '#c9dcf3', '#d9d4cc'];
  for (let i = 0; i < 900; i++) {
    g.fillStyle = chips[i % chips.length];
    g.globalAlpha = 0.55 + Math.random() * 0.35;
    const x = Math.random() * 512, y = Math.random() * 512, r = 1.5 + Math.random() * 4.5;
    g.beginPath();
    g.ellipse(x, y, r, r * (0.5 + Math.random() * 0.5), Math.random() * 3, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
  return c;
}

function panelTexture(color = '#93ae97') {
  const c = makeCanvas(512, 256);
  const g = c.getContext('2d');
  g.fillStyle = color;
  g.fillRect(0, 0, 512, 256);
  for (let x = 0; x < 512; x += 128) {
    g.fillStyle = shade(color, -0.06);
    g.fillRect(x + 14, 22, 100, 212);
    g.fillStyle = shade(color, 0.05);
    g.fillRect(x + 18, 26, 92, 204);
    g.fillStyle = 'rgba(0,0,0,0.08)';
    g.fillRect(x + 14, 230, 100, 4);
  }
  g.fillStyle = shade(color, 0.08);
  g.fillRect(0, 0, 512, 10);
  return c;
}

function tileTexture() {
  const c = makeCanvas(512, 512);
  const g = c.getContext('2d');
  const n = 8;
  const s = 512 / n;
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      g.fillStyle = (x + y) % 2 ? '#f6f3ec' : '#cfe7df';
      g.fillRect(x * s, y * s, s, s);
      g.fillStyle = 'rgba(255,255,255,0.06)';
      g.fillRect(x * s + 4, y * s + 4, s - 8, s / 3);
    }
  g.strokeStyle = 'rgba(120,140,165,0.3)';
  g.lineWidth = 2;
  for (let i = 0; i <= n; i++) {
    g.beginPath();
    g.moveTo(i * s, 0);
    g.lineTo(i * s, 512);
    g.moveTo(0, i * s);
    g.lineTo(512, i * s);
    g.stroke();
  }
  return c;
}

function rugTexture() {
  const c = makeCanvas(512, 512);
  const g = c.getContext('2d');
  const cols = ['#9cc9bd', '#f3f0ea', '#a9c6e6', '#f2c9cf', '#f3f0ea', '#cfe7df'];
  for (let i = 0; i < 18; i++) {
    g.fillStyle = cols[i % cols.length];
    g.beginPath();
    g.arc(256, 256, 256 - i * 14, 0, Math.PI * 2);
    g.fill();
  }
  for (let i = 0; i < 4000; i++) {
    g.fillStyle = `rgba(0,0,0,${Math.random() * 0.06})`;
    g.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }
  return c;
}

function pegboardTexture() {
  const c = makeCanvas(512, 256);
  const g = c.getContext('2d');
  g.fillStyle = '#eef2f6';
  g.fillRect(0, 0, 512, 256);
  g.fillStyle = 'rgba(90,110,135,0.35)';
  for (let y = 12; y < 256; y += 24) for (let x = 12; x < 512; x += 24) {
    g.beginPath();
    g.arc(x, y, 3.2, 0, Math.PI * 2);
    g.fill();
  }
  return c;
}

function paintingTexture(seed) {
  const c = makeCanvas(256, 320);
  const g = c.getContext('2d');
  const skies = [
    ['#f6c89f', '#f3a6a0'],
    ['#a8c8e8', '#f4dcb8'],
    ['#c9b6e4', '#f7c7b6'],
    ['#9fd1c8', '#f1e3b5'],
  ];
  const sky = skies[seed % skies.length];
  const gr = g.createLinearGradient(0, 0, 0, 320);
  gr.addColorStop(0, sky[0]);
  gr.addColorStop(1, sky[1]);
  g.fillStyle = gr;
  g.fillRect(0, 0, 256, 320);
  g.fillStyle = 'rgba(255,245,220,0.9)';
  g.beginPath();
  g.arc(70 + (seed * 53) % 120, 90, 26, 0, Math.PI * 2);
  g.fill();
  const hills = ['#8fae86', '#6f9479', '#5a7c68'];
  hills.forEach((h, i) => {
    g.fillStyle = h;
    g.beginPath();
    g.moveTo(0, 320);
    for (let x = 0; x <= 256; x += 8) g.lineTo(x, 170 + i * 45 + Math.sin(x * 0.02 + seed + i * 2) * 22);
    g.lineTo(256, 320);
    g.fill();
  });
  return c;
}

function drawPillIcon(g, x, y, s, med) {
  g.save();
  g.translate(x, y);
  g.shadowColor = 'rgba(0,0,0,0.25)';
  g.shadowBlur = s * 0.15;
  g.shadowOffsetY = s * 0.06;
  if (med.shape === 'round') {
    g.fillStyle = med.color;
    g.beginPath();
    g.arc(0, 0, s * 0.42, 0, Math.PI * 2);
    g.fill();
    g.shadowColor = 'transparent';
    g.strokeStyle = 'rgba(0,0,0,0.25)';
    g.lineWidth = s * 0.04;
    g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.45)';
    g.beginPath();
    g.ellipse(-s * 0.12, -s * 0.14, s * 0.15, s * 0.08, -0.6, 0, Math.PI * 2);
    g.fill();
  } else if (med.shape === 'oval') {
    g.fillStyle = med.color;
    g.beginPath();
    g.ellipse(0, 0, s * 0.48, s * 0.3, 0, 0, Math.PI * 2);
    g.fill();
    g.shadowColor = 'transparent';
    g.strokeStyle = 'rgba(0,0,0,0.25)';
    g.lineWidth = s * 0.04;
    g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.45)';
    g.beginPath();
    g.ellipse(-s * 0.14, -s * 0.1, s * 0.18, s * 0.06, 0, 0, Math.PI * 2);
    g.fill();
  } else {
    const w = s * 0.95, h = s * 0.42;
    g.save();
    roundRect(g, -w / 2, -h / 2, w, h, h / 2);
    g.clip();
    g.fillStyle = med.color;
    g.fillRect(-w / 2, -h / 2, w / 2, h);
    g.fillStyle = '#fbf8f1';
    g.fillRect(0, -h / 2, w / 2, h);
    g.fillStyle = 'rgba(255,255,255,0.35)';
    g.fillRect(-w / 2, -h / 2 + h * 0.15, w, h * 0.18);
    g.restore();
    g.shadowColor = 'transparent';
    roundRect(g, -w / 2, -h / 2, w, h, h / 2);
    g.strokeStyle = 'rgba(0,0,0,0.25)';
    g.lineWidth = s * 0.04;
    g.stroke();
  }
  g.restore();
}

function numberWord(n) {
  const ones = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
  const tens = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty'];
  if (n < 20) return ones[n];
  return tens[Math.floor(n / 10)] + (n % 10 ? '-' + ones[n % 10] : '');
}
function wrapText(g, text, x, y, maxW, lh) {
  const words = text.split(' ');
  let line = '';
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (g.measureText(test).width > maxW && line) {
      g.fillText(line, x, y);
      line = w;
      y += lh;
    } else line = test;
  }
  if (line) g.fillText(line, x, y);
}

function drawShelfCard(med) {
  const c = makeCanvas(384, 150);
  const g = c.getContext('2d');
  g.fillStyle = '#fffaf0';
  roundRect(g, 4, 4, 376, 142, 18);
  g.fill();
  g.strokeStyle = med.color;
  g.lineWidth = 8;
  g.stroke();
  drawPillIcon(g, 64, 76, 92, med);
  g.fillStyle = '#3d322c';
  g.font = `900 46px ${FONT}`;
  g.fillText(med.name, 124, 72);
  g.fillStyle = '#7a685c';
  g.font = `700 24px ${FONT}`;
  g.fillText(`${med.colorName} ${SHAPE_WORD[med.shape]}`, 126, 110);
  return c;
}

function drawStockLabel(med) {
  const c = makeCanvas(768, 200);
  const g = c.getContext('2d');
  g.fillStyle = '#fdfbf6';
  g.fillRect(0, 0, 768, 200);
  g.fillStyle = med.color;
  g.fillRect(0, 0, 768, 40);
  g.fillRect(0, 168, 768, 32);
  for (let i = 0; i < 2; i++) {
    const ox = i * 384;
    drawPillIcon(g, ox + 62, 104, 86, med);
    g.fillStyle = '#3d322c';
    g.font = `900 54px ${FONT}`;
    g.fillText(med.name, ox + 114, 112);
    g.fillStyle = '#7a685c';
    g.font = `700 22px ${FONT}`;
    g.fillText('500 ct · stock', ox + 118, 146);
  }
  return c;
}

function drawSign() {
  const c = makeCanvas(1024, 220);
  const g = c.getContext('2d');
  g.fillStyle = '#2f68ad';
  roundRect(g, 6, 6, 1012, 208, 40);
  g.fill();
  g.strokeStyle = '#cfe3ff';
  g.lineWidth = 8;
  roundRect(g, 20, 20, 984, 180, 30);
  g.stroke();
  g.fillStyle = '#9fe0a8';
  g.shadowColor = '#9fe0a8';
  g.shadowBlur = 24;
  g.fillRect(70, 85, 90, 34);
  g.fillRect(98, 57, 34, 90);
  g.shadowBlur = 0;
  g.fillStyle = '#ffffff';
  g.font = `900 92px ${FONT}`;
  g.fillText('Cozy Corner', 200, 120);
  g.font = `700 46px ${FONT}`;
  g.fillStyle = '#cfe3ff';
  g.fillText('P H A R M A C Y', 206, 180);
  return c;
}

function drawWindowDecal() {
  const c = makeCanvas(1024, 256);
  const g = c.getContext('2d');
  g.translate(1024, 0);
  g.scale(-1, 1);
  g.fillStyle = 'rgba(255,255,255,0.92)';
  g.font = `900 110px ${FONT}`;
  g.textAlign = 'center';
  g.fillText('Cozy Corner', 512, 120);
  g.font = `700 50px ${FONT}`;
  g.fillText('✚  PHARMACY  ✚', 512, 196);
  return c;
}

function drawOpenSign() {
  const c = makeCanvas(256, 128);
  const g = c.getContext('2d');
  g.fillStyle = '#fff3dd';
  roundRect(g, 4, 4, 248, 120, 20);
  g.fill();
  g.strokeStyle = '#c0574a';
  g.lineWidth = 6;
  g.stroke();
  g.translate(256, 0);
  g.scale(-1, 1);
  g.fillStyle = '#c0574a';
  g.font = `900 64px ${FONT}`;
  g.textAlign = 'center';
  g.fillText('OPEN', 128, 86);
  return c;
}

function spriteCanvas(kind) {
  const c = makeCanvas(128, 128);
  const g = c.getContext('2d');
  if (kind === 'heart') {
    g.fillStyle = '#ff8fab';
    g.shadowColor = 'rgba(255,140,170,0.8)';
    g.shadowBlur = 16;
    g.beginPath();
    g.moveTo(64, 104);
    g.bezierCurveTo(10, 70, 18, 22, 64, 40);
    g.bezierCurveTo(110, 22, 118, 70, 64, 104);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.6)';
    g.beginPath();
    g.ellipse(46, 48, 10, 6, -0.6, 0, Math.PI * 2);
    g.fill();
  } else if (kind === 'note') {
    g.fillStyle = '#ffe3a6';
    g.shadowColor = 'rgba(255,220,150,0.9)';
    g.shadowBlur = 14;
    g.font = `900 96px ${FONT}`;
    g.textAlign = 'center';
    g.fillText('♪', 64, 100);
  } else if (kind === 'sparkle') {
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 60);
    gr.addColorStop(0, 'rgba(255,250,220,1)');
    gr.addColorStop(0.2, 'rgba(255,230,160,0.7)');
    gr.addColorStop(1, 'rgba(255,200,120,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 128, 128);
    g.fillStyle = 'rgba(255,255,240,0.95)';
    g.beginPath();
    g.moveTo(64, 8);
    g.lineTo(70, 58);
    g.lineTo(120, 64);
    g.lineTo(70, 70);
    g.lineTo(64, 120);
    g.lineTo(58, 70);
    g.lineTo(8, 64);
    g.lineTo(58, 58);
    g.fill();
  } else {
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.35, 'rgba(255,255,255,0.35)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 128, 128);
  }
  return c;
}

function beamCanvas() {
  const c = makeCanvas(64, 256);
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, 'rgba(255,220,170,0.55)');
  gr.addColorStop(1, 'rgba(255,220,170,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 256);
  const gx = g.createLinearGradient(0, 0, 64, 0);
  gx.addColorStop(0, 'rgba(0,0,0,1)');
  gx.addColorStop(0.5, 'rgba(0,0,0,0)');
  gx.addColorStop(1, 'rgba(0,0,0,1)');
  g.globalCompositeOperation = 'destination-out';
  g.fillStyle = gx;
  g.fillRect(0, 0, 64, 256);
  return c;
}
