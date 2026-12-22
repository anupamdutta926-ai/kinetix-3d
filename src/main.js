import { SHOES, PARTS } from './data/shoes.js';
import { SceneManager } from './three/sceneManager.js';

const PART_DETAILS = Object.fromEntries(PARTS.map((p) => [p.id, p]));

const state = {
  mode: 'look',
  shoeIndex: 0,
  size: SHOES[0].defaultSize,
  autoPlay: true,
  bag: []
};

// DOM references
const canvas = document.getElementById('scene-canvas');
const navItems = [...document.querySelectorAll('.nav-item')];
const navIndicator = document.getElementById('nav-indicator');
const mainNav = document.getElementById('main-nav');
const leaderPaths = document.getElementById('leader-paths');
const lineBackdrop = document.getElementById('line-backdrop');
const lineWord = document.getElementById('line-word');

const lookTitle = document.getElementById('look-title');
const lookSubtitle = document.getElementById('look-subtitle');
const buyPrice = document.getElementById('buy-price');
const sizeRowLook = document.getElementById('size-row-look');
const sizeRowLine = document.getElementById('size-row-line');
const addToBagBtn = document.getElementById('add-to-bag-btn');
const addBtnText = addToBagBtn.querySelector('.add-btn-text');
const addSizeVal = document.getElementById('add-size-val');
const snapBtn = document.getElementById('snap-btn');
const autoPlayBtn = document.getElementById('autoplay-btn');
const autoPlayLabel = document.getElementById('autoplay-label');
const lineAutoBtn = document.getElementById('line-autoplay-btn');
const nextShoeBtn = document.getElementById('next-shoe-btn');
const partToast = document.getElementById('part-detail-toast');
const toastPartTitle = document.getElementById('toast-part-title');
const toastPartCopy = document.getElementById('toast-part-copy');

const calloutEls = Object.fromEntries(
  [...document.querySelectorAll('.callout-item')].map((el) => [el.dataset.part, el])
);

// Bag elements
const bagToggle = document.getElementById('bag-toggle');
const bagCount = document.getElementById('bag-count');
const bagDrawer = document.getElementById('bag-drawer');
const bagClose = document.getElementById('bag-close');
const drawerBackdrop = document.getElementById('drawer-backdrop');
const bagItemsEl = document.getElementById('bag-items');
const bagSubtotalEl = document.getElementById('bag-subtotal');
const checkoutBtn = document.getElementById('checkout-btn');
const globalToast = document.getElementById('toast');

let toastTimer = null;
function showToast(msg) {
  globalToast.textContent = msg;
  globalToast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => globalToast.classList.remove('show'), 2600);
}

function formatINR(num) {
  return '₹' + num.toLocaleString('en-IN');
}

function positionBird() {
  const active = navItems.find((b) => b.classList.contains('active'));
  if (!active || !navIndicator) return;
  const navRect = mainNav.getBoundingClientRect();
  const rect = active.getBoundingClientRect();
  navIndicator.style.left = `${rect.left - navRect.left + rect.width / 2}px`;
  navIndicator.style.width = `${Math.max(20, rect.width - 6)}px`;
}

function renderSizes(container, shoe, isLine = false) {
  container.innerHTML = '';
  shoe.sizes.forEach((sz) => {
    const btn = document.createElement('button');
    btn.className = 'size-btn' + (sz === state.size ? ' selected' : '');
    btn.textContent = sz;
    btn.addEventListener('click', () => {
      state.size = sz;
      scene.setSize(sz);
      syncSizes();
      if (isLine) {
        // Quick tap-to-box inside LINE view!
        setMode('look');
        scene.explode = 0;
        scene.setExplode(false);
        triggerAdd();
      }
    });
    container.appendChild(btn);
  });
}

function syncSizes() {
  addSizeVal.textContent = state.size;
  document.querySelectorAll('.size-btn').forEach((b) => {
    b.classList.toggle('selected', Number(b.textContent) === state.size);
  });
}

function renderRuler() {
  const ruler = document.getElementById('line-ruler');
  ruler.innerHTML = '';
  const total = 28;
  const step = Math.round((state.shoeIndex / (SHOES.length - 1)) * (total - 1));
  for (let i = 0; i < total; i++) {
    const sp = document.createElement('span');
    if (i % 4 === 0) sp.classList.add('major');
    if (i === step) sp.classList.add('active');
    ruler.appendChild(sp);
  }
}

function renderPickDock() {
  const dock = document.getElementById('pick-dock');
  dock.innerHTML = '';
  SHOES.forEach((s, i) => {
    const btn = document.createElement('button');
    btn.className = 'swatch-chip' + (i === state.shoeIndex ? ' active' : '');
    btn.innerHTML = `<i style="background:${s.accent}"></i><span>${s.name}</span>`;
    btn.addEventListener('click', () => scene.setShoe(i));
    dock.appendChild(btn);
  });
}

function applyShoeUI(shoe, index) {
  state.shoeIndex = index;
  state.size = shoe.defaultSize;
  document.documentElement.style.setProperty('--accent', shoe.accent);

  // LOOK
  lookTitle.textContent = shoe.name;
  lookSubtitle.textContent = shoe.shortDesc;
  buyPrice.textContent = shoe.priceText;
  renderSizes(sizeRowLook, shoe, false);
  addSizeVal.textContent = state.size;

  // LINE
  lineWord.textContent = shoe.name.toUpperCase();
  lineWord.style.color = shoe.accent;
  document.getElementById('line-price').textContent = shoe.priceText;
  document.getElementById('line-caption').textContent = shoe.lineCaption;
  renderSizes(sizeRowLine, shoe, true);
  renderRuler();

  // PICK
  document.getElementById('pick-name').textContent = shoe.name;
  document.getElementById('pick-meta').textContent = `${shoe.priceText} · ${shoe.material}`;
  renderPickDock();

  // WALK / BALL
  document.getElementById('walk-name').textContent = shoe.name;
  document.getElementById('walk-weight').textContent = shoe.weight;
  document.getElementById('walk-drop').textContent = shoe.drop;
  document.getElementById('ball-name').textContent = shoe.name;

  // PORTRAITS
  document.getElementById('portrait-title').textContent = shoe.name;
  document.getElementById('portrait-sub').textContent = shoe.material;

  // STORIES
  document.getElementById('story-eyebrow').textContent = shoe.story.eyebrow;
  document.getElementById('story-title').textContent = shoe.story.title;
  document.getElementById('story-body').textContent = shoe.story.body;
  document.getElementById('st1-l').textContent = shoe.story.stat1.label;
  document.getElementById('st1-v').textContent = shoe.story.stat1.value;
  document.getElementById('st2-l').textContent = shoe.story.stat2.label;
  document.getElementById('st2-v').textContent = shoe.story.stat2.value;
  document.getElementById('st3-l').textContent = shoe.story.stat3.label;
  document.getElementById('st3-v').textContent = shoe.story.stat3.value;
}

function updateFocusedPartUI(partId) {
  Object.entries(calloutEls).forEach(([id, el]) => {
    el.classList.toggle('focused', id === partId);
    el.classList.toggle('dim', Boolean(partId && id !== partId));
  });
  if (partId && PART_DETAILS[partId]) {
    toastPartTitle.textContent = PART_DETAILS[partId].label;
    toastPartCopy.textContent = PART_DETAILS[partId].detail;
    partToast.classList.remove('hidden');
  } else {
    partToast.classList.add('hidden');
  }
}

/** Draw live smooth SVG leader lines from each callout label to its 3D anchor point */
const pathPool = {};
PARTS.forEach((p) => {
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('marker-end', 'url(#arrow-end)');
  leaderPaths.appendChild(path);
  pathPool[p.id] = path;
});

function updateLeaderLines(anchors, explodeVal, isBoxing = false) {
  const showLines = state.mode === 'look' && explodeVal > 0.25 && !isBoxing;
  leaderPaths.style.opacity = showLines ? String(Math.min(1, (explodeVal - 0.25) / 0.45)) : '0';
  if (!showLines) return;

  const focused = scene.focusedPart;
  PARTS.forEach((p) => {
    const el = calloutEls[p.id];
    const target = anchors[p.id];
    const path = pathPool[p.id];
    if (!el || !target || !target.visible) {
      path.style.display = 'none';
      return;
    }
    path.style.display = '';
    const r = el.getBoundingClientRect();
    const x1 = p.side === 'left' ? r.right + 8 : r.left - 8;
    const y1 = r.top + 32;
    const x2 = target.x + (p.side === 'left' ? -14 : 14);
    const y2 = target.y;

    const midX = (x1 + x2) / 2;
    const d = `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${midX.toFixed(1)} ${y1.toFixed(1)}, ${midX.toFixed(1)} ${y2.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`;
    path.setAttribute('d', d);

    path.classList.toggle('active', focused === p.id);
    path.classList.toggle('dim', Boolean(focused && focused !== p.id));
  });
}

function setMode(mode) {
  state.mode = mode;
  navItems.forEach((btn) => btn.classList.toggle('active', btn.dataset.mode === mode));
  document.querySelectorAll('.hud-layer').forEach((layer) => {
    layer.classList.toggle('active', layer.id === `hud-${mode}`);
  });
  lineBackdrop.classList.toggle('visible', mode === 'line');
  leaderPaths.style.opacity = mode === 'look' ? '1' : '0';
  scene.setMode(mode);
  positionBird();
}

function renderBag() {
  const totalCount = state.bag.length;
  bagCount.textContent = totalCount;
  bagCount.classList.toggle('show', totalCount > 0);

  if (!totalCount) {
    bagItemsEl.innerHTML = `<div class="bag-empty">Your bag is empty.<br/>Pick a pair and watch us box it up in 3D.</div>`;
    bagSubtotalEl.textContent = '₹0';
    return;
  }

  let total = 0;
  bagItemsEl.innerHTML = '';
  state.bag.forEach((item, idx) => {
    total += item.shoe.price;
    const row = document.createElement('div');
    row.className = 'bag-item';
    row.innerHTML = `
      <div class="bag-item-left">
        <span class="bag-swatch" style="background:${item.shoe.accent}"></span>
        <div>
          <h4>${item.shoe.name}</h4>
          <p>UK Size ${item.size} · Boxed</p>
        </div>
      </div>
      <div class="bag-item-right">
        <strong>${item.shoe.priceText}</strong>
        <button class="remove-item" data-idx="${idx}">Remove</button>
      </div>
    `;
    bagItemsEl.appendChild(row);
  });

  bagItemsEl.querySelectorAll('.remove-item').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.bag.splice(Number(btn.dataset.idx), 1);
      scene.updateNestItems(state.bag);
      renderBag();
    });
  });

  bagSubtotalEl.textContent = formatINR(total);
  document.getElementById('nest-sub').textContent =
    `${totalCount} boxed pair${totalCount === 1 ? '' : 's'} stacked right here in 3D.`;
}

function openBag() {
  bagDrawer.classList.add('open');
  drawerBackdrop.classList.add('open');
  bagDrawer.setAttribute('aria-hidden', 'false');
}

function closeBag() {
  bagDrawer.classList.remove('open');
  drawerBackdrop.classList.remove('open');
  bagDrawer.setAttribute('aria-hidden', 'true');
}

// --- Payment / Checkout Section ---
const paymentSection = document.getElementById('payment-section');
const paymentContent = document.getElementById('payment-content');
const paymentSuccess = document.getElementById('payment-success');
const paymentItemsEl = document.getElementById('payment-items');
const paySubtotalEl = document.getElementById('pay-subtotal');
const payTotalEl = document.getElementById('pay-total');
const paySubmitBtn = document.getElementById('pay-submit-btn');
const payError = document.getElementById('pay-error');
const paymentForm = document.getElementById('payment-form');
const payMethodBtns = [...document.querySelectorAll('.pay-method')];
let activePayMethod = 'upi';

function renderPaymentSummary() {
  if (!state.bag.length) {
    paymentItemsEl.innerHTML = `<div class="bag-empty">No items in your bag yet.</div>`;
    paySubtotalEl.textContent = '₹0';
    payTotalEl.textContent = '₹0';
    paySubmitBtn.textContent = 'PAY ₹0';
    paySubmitBtn.disabled = true;
    return;
  }
  let total = 0;
  paymentItemsEl.innerHTML = '';
  state.bag.forEach((item, idx) => {
    total += item.shoe.price;
    const row = document.createElement('div');
    row.className = 'pay-item';
    row.innerHTML = `
      <div class="bag-item-left">
        <span class="bag-swatch" style="background:${item.shoe.accent}"></span>
        <div>
          <h4>${item.shoe.name}</h4>
          <p>UK Size ${item.size} · Boxed</p>
        </div>
      </div>
      <div class="bag-item-right">
        <strong>${item.shoe.priceText}</strong>
        <button type="button" class="remove-item" data-pidx="${idx}">Remove</button>
      </div>
    `;
    paymentItemsEl.appendChild(row);
  });

  paymentItemsEl.querySelectorAll('.remove-item').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.bag.splice(Number(btn.dataset.pidx), 1);
      scene.updateNestItems(state.bag);
      renderBag();
      renderPaymentSummary();
    });
  });

  const formatted = formatINR(total);
  paySubtotalEl.textContent = formatted;
  payTotalEl.textContent = formatted;
  paySubmitBtn.textContent = `PAY ${formatted}`;
  paySubmitBtn.disabled = false;
}

function openPayment() {
  closeBag();
  payError.textContent = '';
  paymentContent.classList.remove('hidden');
  paymentSuccess.classList.add('hidden');
  renderPaymentSummary();
  paymentSection.classList.add('open');
  paymentSection.setAttribute('aria-hidden', 'false');
}

function closePayment() {
  paymentSection.classList.remove('open');
  paymentSection.setAttribute('aria-hidden', 'true');
}

payMethodBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    activePayMethod = btn.dataset.method;
    payMethodBtns.forEach((b) => b.classList.toggle('active', b === btn));
    document.querySelectorAll('.method-panel').forEach((p) => {
      p.classList.toggle('active', p.id === `method-${activePayMethod}`);
    });
    payError.textContent = '';
  });
});

// Auto-format card number spacing & expiry slash
document.getElementById('pay-card-num').addEventListener('input', (e) => {
  const digits = e.target.value.replace(/\D/g, '').slice(0, 16);
  e.target.value = digits.replace(/(\d{4})(?=\d)/g, '$1 ');
});
document.getElementById('pay-card-exp').addEventListener('input', (e) => {
  const digits = e.target.value.replace(/\D/g, '').slice(0, 4);
  e.target.value = digits.length > 2 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits;
});

paymentForm.addEventListener('submit', (e) => {
  e.preventDefault();
  if (!state.bag.length) return;
  const name = document.getElementById('pay-name').value.trim();
  const phone = document.getElementById('pay-phone').value.trim();
  const addr = document.getElementById('pay-address').value.trim();
  const city = document.getElementById('pay-city').value.trim();
  const pin = document.getElementById('pay-pin').value.trim();

  if (!name || !phone || !addr || !city || !pin) {
    payError.textContent = 'Please complete all delivery details before paying.';
    return;
  }
  if (activePayMethod === 'upi' && !document.getElementById('pay-upi').value.trim()) {
    payError.textContent = 'Enter a demo UPI ID (e.g., name@okaxis) or choose Cash on Delivery.';
    return;
  }
  if (activePayMethod === 'card') {
    const digits = document.getElementById('pay-card-num').value.replace(/\D/g, '');
    const exp = document.getElementById('pay-card-exp').value.trim();
    const cvv = document.getElementById('pay-card-cvv').value.trim();
    if (digits.length < 12 || exp.length < 4 || cvv.length < 3) {
      payError.textContent = 'Enter valid demo card number, expiry (MM/YY), and CVV.';
      return;
    }
  }

  payError.textContent = '';
  paySubmitBtn.disabled = true;
  paySubmitBtn.textContent = 'PROCESSING PAYMENT...';

  const count = state.bag.length;
  const totalText = payTotalEl.textContent;
  const orderId = 'KTX-' + Math.floor(10000 + Math.random() * 90000);

  setTimeout(() => {
    paymentContent.classList.add('hidden');
    paymentSuccess.classList.remove('hidden');
    document.getElementById('success-meta').textContent =
      `Order #${orderId} · ${count} boxed pair${count > 1 ? 's' : ''} · ${totalText} (${activePayMethod.toUpperCase()})`;
    state.bag = [];
    scene.updateNestItems([]);
    renderBag();
    paymentForm.reset();
    showToast(`Payment complete — Order #${orderId}`);
  }, 900);
});

document.getElementById('payment-back').addEventListener('click', closePayment);
document.getElementById('success-continue').addEventListener('click', () => {
  closePayment();
  setMode('look');
});
document.getElementById('success-nest').addEventListener('click', () => {
  closePayment();
  setMode('nest');
});

// --- Specifications & Size Guide Table ---
const specsSection = document.getElementById('specs-section');
const specsTbody = document.getElementById('specs-tbody');

const SILHOUETTE_LABELS = {
  boot: 'High-Top Boot',
  'hightop-strap': 'Court High-Top',
  derby: 'Low-Top Derby',
  runner: 'Track Runner',
  chelsea: 'Chelsea Boot',
  trail: 'Trail Runner'
};

function renderSpecsTable() {
  specsTbody.innerHTML = '';
  SHOES.forEach((s, i) => {
    const tr = document.createElement('tr');
    if (i === state.shoeIndex) tr.classList.add('active-row');
    tr.innerHTML = `
      <td><div class="spec-model-cell"><span class="spec-dot" style="background:${s.accent}"></span>${s.name}</div></td>
      <td>${SILHOUETTE_LABELS[s.silhouette] || s.silhouette}</td>
      <td>${s.material}</td>
      <td>${s.weight}</td>
      <td>${s.drop}</td>
      <td>UK ${s.sizes[0]}–${s.sizes[s.sizes.length - 1]}</td>
      <td class="spec-price">${s.priceText}</td>
      <td>
        <div class="spec-actions">
          <button type="button" class="spec-btn" data-inspect="${i}">Inspect</button>
          <button type="button" class="spec-btn buy" data-buy="${i}">Buy</button>
        </div>
      </td>
    `;
    tr.style.cursor = 'pointer';
    tr.addEventListener('click', (e) => {
      if (e.target.closest('button')) return;
      closeSpecs();
      setMode('look');
      scene.setShoe(i);
    });
    specsTbody.appendChild(tr);
  });

  specsTbody.querySelectorAll('[data-inspect]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.inspect);
      closeSpecs();
      setMode('look');
      scene.setShoe(idx);
    });
  });

  specsTbody.querySelectorAll('[data-buy]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.buy);
      const shoe = SHOES[idx];
      closeSpecs();
      state.bag.push({ shoe, size: shoe.defaultSize });
      scene.updateNestItems(state.bag);
      renderBag();
      openPayment();
    });
  });
}

function openSpecs() {
  if (paymentSection.classList.contains('open')) return;
  closeBag();
  renderSpecsTable();
  specsSection.classList.add('open');
  specsSection.setAttribute('aria-hidden', 'false');
  specsSection.scrollTop = 0;
  // Scroll smoothly to highlight active model row if table is scrolled
  setTimeout(() => {
    const active = specsTbody.querySelector('.active-row');
    if (active) active.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, 180);
}

function closeSpecs() {
  specsSection.classList.remove('open');
  specsSection.setAttribute('aria-hidden', 'true');
}

document.getElementById('specs-back').addEventListener('click', closeSpecs);
document.getElementById('specs-open-look').addEventListener('click', openSpecs);
document.getElementById('specs-open-line').addEventListener('click', openSpecs);

// Smooth trackpad & mouse-wheel scrolling anywhere on the page to open/close the table!
let _wheelCoolUntil = 0;
let _wheelDownAcc = 0;
let _wheelUpAcc = 0;
window.addEventListener('wheel', (e) => {
  if (paymentSection.classList.contains('open') || bagDrawer.classList.contains('open')) return;
  const now = Date.now();
  if (now < _wheelCoolUntil) return;

  // When specs table is open, scrolling UP at the very top glides smoothly back to the 3D Lab
  if (specsSection.classList.contains('open')) {
    if (specsSection.scrollTop <= 2 && e.deltaY < 0) {
      _wheelUpAcc += Math.abs(e.deltaY);
      if (_wheelUpAcc >= 45) {
        _wheelUpAcc = 0;
        _wheelCoolUntil = now + 450;
        closeSpecs();
      }
    } else {
      _wheelUpAcc = 0;
    }
    return;
  }

  // Outside GALLERY (where wheel switches shoes horizontally), scroll DOWN anywhere opens the table
  if (state.mode !== 'line' && !scene.boxing.active && e.deltaY > 0) {
    _wheelDownAcc += e.deltaY;
    if (_wheelDownAcc >= 24) {
      _wheelDownAcc = 0;
      _wheelCoolUntil = now + 450;
      openSpecs();
    }
  } else {
    _wheelDownAcc = 0;
  }
}, { passive: true });

// Double-click the 3D shoe canvas in ANATOMY to jump straight to the specs table too
canvas.addEventListener('dblclick', () => {
  if (!scene.boxing.active && !paymentSection.classList.contains('open')) {
    openSpecs();
  }
});

function triggerAdd() {
  scene.triggerBoxAndAdd((shoeConfig, size) => {
    state.bag.push({ shoe: shoeConfig, size });
    scene.updateNestItems(state.bag);
    renderBag();
    bagToggle.classList.remove('pop');
    void bagToggle.offsetWidth;
    bagToggle.classList.add('pop');
    showToast(`${shoeConfig.name} (UK ${size}) boxed — opening payment`);
    setTimeout(() => openPayment(), 380);
  });
}

function toggleAutoPlay() {
  state.autoPlay = !state.autoPlay;
  scene.setAutoPlay(state.autoPlay);
  autoPlayBtn.classList.toggle('pill-active', state.autoPlay);
  lineAutoBtn.classList.toggle('pill-active', state.autoPlay);
  autoPlayLabel.textContent = state.autoPlay ? 'Auto tour' : 'Paused';
}

// Initialize 3D SceneManager
const scene = new SceneManager(canvas, {
  onShoeChange: (shoe, index) => applyShoeUI(shoe, index),
  onPartChange: (partId) => updateFocusedPartUI(partId),
  onExplodeChange: (isExploded) => {
    snapBtn.textContent = isExploded ? 'Assemble' : 'Explode layers';
  },
  onBoxingState: (isBoxing) => {
    addToBagBtn.classList.toggle('boxing', isBoxing);
    addBtnText.textContent = isBoxing ? 'BOXING IT UP' : 'ADD TO BAG';
    addToBagBtn.disabled = isBoxing;
  },
  onOpenSpecs: () => openSpecs(),
  onFrameAnchors: (anchors, explodeVal, isBoxing) => updateLeaderLines(anchors, explodeVal, isBoxing)
});

// Wire Navigation
navItems.forEach((btn) => {
  btn.addEventListener('click', () => setMode(btn.dataset.mode));
});
document.getElementById('logo-btn').addEventListener('click', () => setMode('look'));

// Wire LOOK Callouts
Object.entries(calloutEls).forEach(([partId, el]) => {
  el.addEventListener('click', () => {
    const next = scene.focusedPart === partId ? null : partId;
    scene.setFocusedPart(next);
    scene.tourTimer = 0;
  });
  el.addEventListener('mouseenter', () => {
    if (!scene.boxing.active && state.mode === 'look') {
      scene.setFocusedPart(partId);
      scene.tourTimer = 0;
    }
  });
});

// Wire Buttons
addToBagBtn.addEventListener('click', triggerAdd);
snapBtn.addEventListener('click', () => {
  scene.toggleExplode();
  scene.tourTimer = 0;
});
autoPlayBtn.addEventListener('click', toggleAutoPlay);
lineAutoBtn.addEventListener('click', toggleAutoPlay);
nextShoeBtn.addEventListener('click', () => scene.setShoe(state.shoeIndex + 1));

document.getElementById('line-prev').addEventListener('click', () => scene.setShoe(state.shoeIndex - 1, true));
document.getElementById('line-next').addEventListener('click', () => scene.setShoe(state.shoeIndex + 1, true));
document.getElementById('line-inspect-btn').addEventListener('click', () => setMode('look'));

document.getElementById('pick-open-look').addEventListener('click', () => setMode('look'));
document.getElementById('portrait-next').addEventListener('click', () => scene.setShoe(state.shoeIndex + 1));
document.getElementById('portrait-buy').addEventListener('click', () => setMode('look'));
document.getElementById('story-next').addEventListener('click', () => scene.setShoe(state.shoeIndex + 1));
document.getElementById('story-look').addEventListener('click', () => setMode('look'));
document.getElementById('nest-open-bag').addEventListener('click', openBag);
document.getElementById('nest-shop-more').addEventListener('click', () => setMode('line'));

bagToggle.addEventListener('click', openBag);
bagClose.addEventListener('click', closeBag);
drawerBackdrop.addEventListener('click', closeBag);
checkoutBtn.addEventListener('click', () => {
  if (!state.bag.length) {
    showToast('Your bag is empty — box a pair first!');
    return;
  }
  openPayment();
});

// Keyboard shortcuts (ignore while typing in checkout form!)
window.addEventListener('keydown', (e) => {
  const tag = e.target?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA') {
    if (e.key === 'Escape') closePayment();
    return;
  }
  if (e.key === 'Escape') {
    closeBag();
    closePayment();
    closeSpecs();
    return;
  }
  if (paymentSection.classList.contains('open') || specsSection.classList.contains('open')) return;
  if (e.key === 'ArrowRight') scene.setShoe(state.shoeIndex + 1, state.mode === 'line');
  if (e.key === 'ArrowLeft') scene.setShoe(state.shoeIndex - 1, state.mode === 'line');
  if (e.key === ' ' && state.mode === 'look') {
    e.preventDefault();
    scene.toggleExplode();
  }
});

window.addEventListener('resize', positionBird);

// Initial render + optional deep-link query (?mode=line&shoe=1&part=sole)
const params = new URLSearchParams(window.location.search);
const initShoe = Number(params.get('shoe'));
const initMode = params.get('mode');
const initPart = params.get('part');

applyShoeUI(SHOES[0], 0);
renderBag();

if (!Number.isNaN(initShoe) && initShoe >= 0 && initShoe < SHOES.length && initShoe !== 0) {
  scene.setShoe(initShoe, true);
}
if (initMode && ['pick', 'look', 'line', 'walk', 'ball', 'portraits', 'stories', 'nest'].includes(initMode)) {
  setMode(initMode);
}
if (initPart && PART_DETAILS[initPart]) {
  scene.setAutoPlay(false);
  scene.setFocusedPart(initPart);
  autoPlayBtn.classList.remove('pill-active');
  autoPlayLabel.textContent = 'Paused';
}
if (params.get('box')) {
  const boxPhase = Number(params.get('box'));
  triggerAdd();
  if (!Number.isNaN(boxPhase) && boxPhase > 0 && boxPhase < 1) {
    scene.boxing.elapsed = boxPhase * scene.boxing.duration;
    scene.explode = 0;
  }
}
if (params.get('pay')) {
  state.bag.push({ shoe: SHOES[0], size: SHOES[0].defaultSize });
  renderBag();
  openPayment();
}
if (params.get('specs')) {
  openSpecs();
}

requestAnimationFrame(positionBird);
setTimeout(positionBird, 80);

// Dismiss cinematic PERCH launch intro smoothly after animation completes
const launchIntro = document.getElementById('launch-intro');
if (launchIntro) {
  if (params.get('pay') || params.get('box') || params.get('part') || params.get('mode') || params.get('skipIntro') || params.get('specs')) {
    launchIntro.remove();
  } else {
    setTimeout(() => {
      launchIntro.classList.add('hide');
      setTimeout(() => launchIntro.remove(), 680);
    }, 1850);
  }
}
