import * as THREE from 'three';

const _cache = new Map();

function createCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/** Cached pebbled leather texture (fast 256px generation, reused across shoes) */
export function createLeatherTexture(baseHex, grainStrength = 0.04, seed = 1) {
  const key = `leather:${baseHex}:${grainStrength}:${seed}`;
  if (_cache.has(key)) return _cache.get(key);

  const size = 256;
  const c = createCanvas(size, size);
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  let s = seed * 9301 + 49297;
  const rand = () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };

  for (let i = 0; i < 65; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 14 + rand() * 34;
    ctx.fillStyle = rand() > 0.52
      ? `rgba(255,255,255,${grainStrength * 0.16})`
      : `rgba(0,0,0,${grainStrength * 0.24})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fast crisp pebble grain using fillRect instead of thousands of slow arcs
  for (let i = 0; i < 2400; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const d = 1 + rand() * 1.6;
    ctx.fillStyle = rand() > 0.5
      ? `rgba(255,255,255,${grainStrength * 0.28})`
      : `rgba(0,0,0,${grainStrength * 0.34})`;
    ctx.fillRect(x, y, d, d);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.userData.cached = true;
  _cache.set(key, tex);
  return tex;
}

/** Shared cached leather bump map (generated once for the whole app) */
export function createGrainBump(scale = 2) {
  const key = `bump:${scale}`;
  if (_cache.has(key)) return _cache.get(key);

  const size = 256;
  const c = createCanvas(size, size);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 2600; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const v = 90 + Math.floor(Math.random() * 88);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(x, y, 2, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(scale, scale);
  tex.userData.cached = true;
  _cache.set(key, tex);
  return tex;
}

/** Cached knitted textile texture for the interior Sock liner */
export function createKnitTexture(baseHex) {
  const key = `knit:${baseHex}`;
  if (_cache.has(key)) return _cache.get(key);

  const size = 128;
  const c = createCanvas(size, size);
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  ctx.lineWidth = 1.6;
  for (let y = 0; y < size; y += 8) {
    for (let x = 0; x < size; x += 8) {
      ctx.strokeStyle = 'rgba(255,255,255,0.09)';
      ctx.beginPath();
      ctx.moveTo(x, y + 6);
      ctx.lineTo(x + 4, y + 1);
      ctx.lineTo(x + 8, y + 6);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(0,0,0,0.14)';
      ctx.beginPath();
      ctx.moveTo(x, y + 7);
      ctx.lineTo(x + 4, y + 2);
      ctx.lineTo(x + 8, y + 7);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 4);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.cached = true;
  _cache.set(key, tex);
  return tex;
}

/** Cached herringbone rubber tread texture for bottom of Sole */
export function createTreadTexture(baseHex = '#17191d') {
  const key = `tread:${baseHex}`;
  if (_cache.has(key)) return _cache.get(key);

  const size = 256;
  const c = createCanvas(size, size);
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  for (let y = 0; y < size; y += 14) {
    ctx.beginPath();
    for (let x = 0; x <= size; x += 18) {
      const py = y + ((x / 18) % 2 === 0 ? 0 : 6);
      if (x === 0) ctx.moveTo(x, py);
      else ctx.lineTo(x, py);
    }
    for (let x = size; x >= 0; x -= 18) {
      const py = y + 6 + ((x / 18) % 2 === 0 ? 0 : 6);
      ctx.lineTo(x, py);
    }
    ctx.closePath();
    ctx.fill();
  }

  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillRect(0, 75, size, 7);
  ctx.fillRect(0, 145, size, 6);
  ctx.fillRect(0, 192, size, 5);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.userData.cached = true;
  _cache.set(key, tex);
  return tex;
}

/** Cached plinth white inner drum label texture: "CARDINAL ₹15,999" */
export function createPlinthRimTexture(name, priceText, accentHex = '#c4161c') {
  const key = `plinth:${name}:${priceText}:${accentHex}`;
  if (_cache.has(key)) return _cache.get(key);

  const w = 1024;
  const h = 96;
  const c = createCanvas(w, h);
  const ctx = c.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#20242d');
  grad.addColorStop(0.5, '#171a22');
  grad.addColorStop(1, '#101218');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(0, 0, w, 3);
  ctx.fillRect(0, h - 3, w, 3);

  const text = `${name.toUpperCase()}  ${priceText}`;
  ctx.font = '700 28px "Barlow Condensed", "Arial Narrow", Arial, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';

  const repeats = 4;
  const step = w / repeats;
  for (let i = 0; i < repeats; i++) {
    const cx = step * i + step / 2;
    ctx.fillStyle = '#f3f4f6';
    ctx.fillText(text, cx, h * 0.56);

    ctx.fillStyle = accentHex;
    ctx.beginPath();
    ctx.arc(step * i + 8, h * 0.54, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.userData.cached = true;
  _cache.set(key, tex);
  return tex;
}

/** Cardboard box lid label */
export function createBoxLabelTexture(name, priceText, size, accentHex) {
  const key = `box:${name}:${size}:${accentHex}`;
  if (_cache.has(key)) return _cache.get(key);

  const w = 384;
  const h = 240;
  const c = createCanvas(w, h);
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#14171e';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 8;
  ctx.strokeRect(14, 14, w - 28, h - 28);

  ctx.fillStyle = accentHex;
  ctx.fillRect(28, 30, 96, 24);
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 15px "Inter", Arial, sans-serif';
  ctx.fillText('KINETIX', 40, 47);

  ctx.fillStyle = '#f5f6f8';
  ctx.font = '800 42px "Barlow Condensed", Arial, sans-serif';
  ctx.fillText(name.toUpperCase(), 28, 108);

  ctx.fillStyle = '#9ca3af';
  ctx.font = '600 18px "Inter", Arial, sans-serif';
  ctx.fillText(`SIZE UK ${size}`, 30, 148);
  ctx.fillText(priceText, 30, 176);

  ctx.fillStyle = '#f3f4f6';
  let bx = 212;
  for (let i = 0; i < 22; i++) {
    const bw = (i * 7) % 3 === 0 ? 4 : 2;
    ctx.fillRect(bx, 134, bw, 56);
    bx += bw + ((i * 5) % 3) + 2;
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.userData.cached = true;
  _cache.set(key, tex);
  return tex;
}

/** Cached tiger stripe texture for Oriole trail shoe */
export function createStripeLeatherTexture(baseHex, stripeHex) {
  const key = `stripe:${baseHex}:${stripeHex}`;
  if (_cache.has(key)) return _cache.get(key);

  const size = 256;
  const c = createCanvas(size, size);
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = stripeHex;
  ctx.globalAlpha = 0.32;
  for (let i = -1; i < 9; i++) {
    const x = i * 36;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(x + 14, 70, x - 9, 150, x + 11, size);
    ctx.lineTo(x + 22, size);
    ctx.bezierCurveTo(x + 3, 150, x + 24, 70, x + 10, 0);
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.userData.cached = true;
  _cache.set(key, tex);
  return tex;
}
