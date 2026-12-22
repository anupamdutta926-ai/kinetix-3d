import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { SHOES } from '../data/shoes.js';
import { buildShoe } from './shoeBuilder.js';
import { buildPlinth } from './plinthBuilder.js';
import { buildShoeBox } from './boxBuilder.js';

const PART_ORDER = ['upper', 'sock', 'footbed', 'springs', 'sole'];

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function easeOutBack(t) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

export class SceneManager {
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.cb = callbacks;

    this.mode = 'look'; // pick | look | line | walk | ball | portraits | stories | nest
    this.activeIndex = 0; // 0 = Cardinal
    this.selectedSize = SHOES[0].defaultSize;
    this.autoPlay = true;

    // Look state — start exploded immediately so frame 1 is the iconic museum stack!
    this.explodeTarget = 1;
    this.explode = 1;
    this.focusedPart = null; // null | 'upper' | 'sock' | 'footbed' | 'springs' | 'sole'
    this.hoveredPart = null;

    // Auto tour state inside LOOK
    this.tourTimer = 0;
    this.tourStepIndex = 0;
    this.tourSequence = [
      { part: null, explode: 1, duration: 2.8 },
      { part: 'upper', explode: 1, duration: 2.4 },
      { part: 'sock', explode: 1, duration: 2.8 },
      { part: 'footbed', explode: 1, duration: 2.4 },
      { part: 'springs', explode: 1, duration: 2.6 },
      { part: 'sole', explode: 1, duration: 3.0 },
      { part: null, explode: 0, duration: 2.2 },
      { part: null, explode: 1, duration: 1.8 }
    ];

    // Boxing animation state
    this.boxing = {
      active: false,
      elapsed: 0,
      duration: 3.4,
      shoeConfig: null,
      size: 8,
      onComplete: null
    };

    // Carousel / LINE state
    this.lineOffset = 0; // fractional index
    this.lineTarget = 0;
    this.lineAutoTimer = 0;

    // Orbit / pointer drag state
    this.isDragging = false;
    this.lastPointerX = 0;
    this.lastPointerY = 0;
    this.userYaw = -0.34;
    this.userYawVel = 0;
    this.userPitch = 0.0;
    this.dragDist = 0;

    // Walking / Bounce / Portrait clocks
    this.time = 0;
    this.portraitAngle = 0;
    this.lastImpact = 0;

    // Three.js core setup
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: false,
      powerPreference: 'high-performance'
    });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(34, 16 / 9, 0.1, 100);
    this.camPosGoal = new THREE.Vector3(0, 2.75, 10.6);
    this.camLookGoal = new THREE.Vector3(0, 2.02, 0);
    this.currentLook = this.camLookGoal.clone();
    this.camera.position.copy(this.camPosGoal);
    this.camera.lookAt(this.currentLook);

    this._setupLights();
    this._setupFloor();
    this._setupGroups();
    this._bindEvents();

    // Build initial hero shoe & plinth
    this.heroShoe = null;
    this.heroShoeIndex = -1;
    this.heroPlinth = null;
    this.heroBox = null;
    this.walkShoes = [];
    this.walkShoeIndex = -1;
    this.lineEntries = [];
    this.nestBoxes = [];
    this.impactRings = [];
    this.lastHoverCheck = 0;

    this._buildImpactRings();
    this._loadHeroShoe(0);
    this._buildLineCarousel();
    this._buildWalkPair(0);
    this._buildNestStack([{ shoe: SHOES[0], size: 8 }]);

    // Pre-compile WebGL shaders once so clicking tabs never freezes on first visit
    try {
      this.renderer.compile(this.scene, this.camera);
    } catch (_) {
      // safe fallback
    }

    this.resize();
    this.lastFrame = null;
    this._loop = this._loop.bind(this);
    this.rafId = requestAnimationFrame(this._loop);
  }

  _setupLights() {
    const hemi = new THREE.HemisphereLight(0xdce6ff, 0x1b1e26, 0.72);
    hemi.position.set(0, 12, 0);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xffffff, 2.25);
    key.position.set(5.5, 9.5, 6.5);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 28;
    const d = 6.5;
    key.shadow.camera.left = -d;
    key.shadow.camera.right = d;
    key.shadow.camera.top = d;
    key.shadow.camera.bottom = -d;
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 0.025;
    this.scene.add(key);

    const rim = new THREE.DirectionalLight(0x9ec5ff, 1.35);
    rim.position.set(-6.5, 5.2, -5.5);
    this.scene.add(rim);

    const bounce = new THREE.DirectionalLight(0xffffff, 0.42);
    bounce.position.set(0, -4, 5);
    this.scene.add(bounce);
  }

  _setupFloor() {
    const shadowGeo = new THREE.PlaneGeometry(60, 60);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.ShadowMaterial({ opacity: 0.48 });
    this.shadowFloor = new THREE.Mesh(shadowGeo, shadowMat);
    this.shadowFloor.receiveShadow = true;
    this.scene.add(this.shadowFloor);

    // Sleek dark treadmill track used in MOTION mode
    this.trackGroup = new THREE.Group();
    const beltMat = new THREE.MeshStandardMaterial({ color: 0x191d26, roughness: 0.65, metalness: 0.15 });
    const belt = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.06, 2.6), beltMat);
    belt.position.y = -0.03;
    belt.receiveShadow = true;
    this.trackGroup.add(belt);

    this.trackBars = [];
    const barGeo = new THREE.BoxGeometry(0.06, 0.015, 2.35);
    const barMat = new THREE.MeshStandardMaterial({ color: 0x3b4252, roughness: 0.5 });
    for (let i = 0; i < 14; i++) {
      const b = new THREE.Mesh(barGeo, barMat);
      b.position.set(-5 + i * 0.78, 0.008, 0);
      this.trackGroup.add(b);
      this.trackBars.push(b);
    }
    this.trackGroup.visible = false;
    this.scene.add(this.trackGroup);
  }

  _setupGroups() {
    this.heroGroup = new THREE.Group();
    this.scene.add(this.heroGroup);

    this.lineGroup = new THREE.Group();
    this.lineGroup.visible = false;
    this.scene.add(this.lineGroup);

    this.walkGroup = new THREE.Group();
    this.walkGroup.visible = false;
    this.scene.add(this.walkGroup);

    this.nestGroup = new THREE.Group();
    this.nestGroup.visible = false;
    this.scene.add(this.nestGroup);
  }

  _buildImpactRings() {
    for (let i = 0; i < 3; i++) {
      const geo = new THREE.RingGeometry(0.85, 0.96, 48);
      geo.rotateX(-Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({
        color: 0xc4161c,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide
      });
      const ring = new THREE.Mesh(geo, mat);
      ring.position.y = 0.255;
      ring.userData.life = 0;
      this.heroGroup.add(ring);
      this.impactRings.push(ring);
    }
  }

  _triggerImpactRing(colorHex) {
    for (const r of this.impactRings) {
      if (r.userData.life <= 0.01) {
        r.userData.life = 1.0;
        r.material.color.set(colorHex);
        r.scale.set(0.55, 1, 0.55);
        r.material.opacity = 0.6;
        break;
      }
    }
  }

  _loadHeroShoe(index) {
    const config = SHOES[index];
    if (this.heroShoe) {
      this.heroGroup.remove(this.heroShoe.root);
      this.heroShoe.dispose();
    }
    if (this.heroPlinth) {
      this.heroGroup.remove(this.heroPlinth.group);
      this.heroPlinth.dispose();
    }
    if (this.heroBox) {
      this.heroGroup.remove(this.heroBox.root);
      this.heroBox.dispose();
    }

    this.heroPlinth = buildPlinth(config, { outerR: 2.38, innerR: 1.48, outerH: 0.075, innerH: 0.17 });
    this.heroGroup.add(this.heroPlinth.group);

    this.heroShoe = buildShoe(config);
    this.heroShoe.root.position.y = this.heroPlinth.surfaceY;
    if (this.mode === 'look' && this.explode > 0.5) {
      PART_ORDER.forEach((partId) => {
        const grp = this.heroShoe.layers[partId];
        grp.position.y = this.heroShoe.explodedOffsets[partId];
        grp.scale.setScalar(1);
        grp.visible = true;
      });
    }
    this.heroGroup.add(this.heroShoe.root);

    this.heroShoeIndex = index;
    this.heroBox = buildShoeBox(config, this.selectedSize);
    this.heroBox.root.position.y = this.heroPlinth.surfaceY + 0.025;
    this.heroBox.root.visible = false;
    this.heroGroup.add(this.heroBox.root);
  }

  _buildLineCarousel() {
    this.lineEntries = SHOES.map((config, i) => {
      const container = new THREE.Group();
      const plinth = buildPlinth(config, { outerR: 1.55, innerR: 1.18, outerH: 0.06, innerH: 0.15 });
      const shoe = buildShoe(config);
      shoe.root.position.y = plinth.surfaceY;
      shoe.root.scale.setScalar(0.84);
      // Set fully assembled cleanly inside line view
      PART_ORDER.forEach((p) => {
        shoe.layers[p].position.y = shoe.baseOffsets[p];
        if (p === 'springs') shoe.layers[p].visible = false;
      });
      shoe.root.traverse((obj) => {
        if (obj.isMesh) obj.userData.lineIndex = i;
      });
      plinth.group.traverse((obj) => {
        if (obj.isMesh) obj.userData.lineIndex = i;
      });
      container.add(plinth.group);
      container.add(shoe.root);
      this.lineGroup.add(container);
      return { config, container, plinth, shoe, index: i };
    });
  }

  _buildWalkPair(index) {
    this.walkShoes.forEach((w) => {
      this.walkGroup.remove(w.root);
      w.dispose();
    });
    this.walkShoes = [];
    const config = SHOES[index];
    for (let i = 0; i < 2; i++) {
      const s = buildShoe(config);
      s.root.position.z = i === 0 ? -0.62 : 0.62;
      // Show a tiny peek of springs in WALK mode so compression is delightfully visible!
      s.layers.springs.visible = true;
      s.layers.springs.position.y = s.baseOffsets.springs + 0.04;
      s.layers.footbed.position.y = s.baseOffsets.footbed + 0.05;
      s.layers.upper.position.y = s.baseOffsets.upper + 0.05;
      s.layers.sock.position.y = s.baseOffsets.sock + 0.05;
      this.walkGroup.add(s.root);
      this.walkShoes.push(s);
    }
    this.walkShoeIndex = index;
  }

  _buildNestStack(items) {
    this.nestBoxes.forEach((b) => {
      this.nestGroup.remove(b.root);
      b.dispose();
    });
    this.nestBoxes = [];
    const list = items.length ? items : [{ shoe: SHOES[0], size: 8 }];
    const maxDraw = Math.min(list.length, 6);
    for (let i = 0; i < maxDraw; i++) {
      const item = list[i];
      const box = buildShoeBox(item.shoe, item.size);
      box.setFold(1.0);
      box.root.position.y = 0.62 + i * 1.25;
      box.root.rotation.y = (i % 2 === 0 ? 1 : -1) * 0.14 + Math.sin(i * 1.7) * 0.08;
      box.root.position.x = (i % 2 === 0 ? -0.15 : 0.16);
      this.nestGroup.add(box.root);
      this.nestBoxes.push(box);
    }
  }

  updateNestItems(cartItems) {
    this._buildNestStack(cartItems);
  }

  setMode(newMode) {
    if (this.mode === newMode) return;
    this.mode = newMode;

    this.heroGroup.visible = ['pick', 'look', 'ball', 'portraits', 'stories'].includes(newMode);
    this.lineGroup.visible = newMode === 'line';
    this.walkGroup.visible = newMode === 'walk';
    this.trackGroup.visible = newMode === 'walk';
    this.nestGroup.visible = newMode === 'nest';

    if (newMode === 'look') {
      if (this.heroShoeIndex !== this.activeIndex) this._loadHeroShoe(this.activeIndex);
      this.explodeTarget = 1;
      this.focusedPart = null;
      this.tourTimer = 0;
      this.tourStepIndex = 0;
    } else if (newMode === 'pick' || newMode === 'stories' || newMode === 'portraits') {
      if (this.heroShoeIndex !== this.activeIndex) this._loadHeroShoe(this.activeIndex);
      if (newMode !== 'portraits') {
        this.explodeTarget = 0;
        this.focusedPart = null;
      }
    } else if (newMode === 'ball') {
      if (this.heroShoeIndex !== this.activeIndex) this._loadHeroShoe(this.activeIndex);
      this.explodeTarget = 0.16;
      this.focusedPart = null;
    } else if (newMode === 'line') {
      this.lineTarget = this.activeIndex;
      this.lineAutoTimer = 0;
    } else if (newMode === 'walk') {
      if (this.walkShoeIndex !== this.activeIndex) {
        this._buildWalkPair(this.activeIndex);
      }
    }

    this.cb.onPartChange?.(this.focusedPart);
    this.cb.onExplodeChange?.(this.explodeTarget > 0.5);
  }

  setShoe(index, fromLine = false) {
    const idx = ((index % SHOES.length) + SHOES.length) % SHOES.length;
    if (idx === this.activeIndex && !fromLine) return;
    this.activeIndex = idx;
    this.selectedSize = SHOES[idx].defaultSize;
    this.lineTarget = idx;
    // Lazy-build: never stall LINE carousel by rebuilding hidden hero/walk shoes!
    if (this.mode !== 'line' && this.mode !== 'walk' && this.mode !== 'nest') {
      this._loadHeroShoe(idx);
    } else if (this.mode === 'walk') {
      this._buildWalkPair(idx);
    }
    if (this.mode === 'look') {
      this.explode = 0.05;
      this.explodeTarget = 1;
      this.focusedPart = null;
      this.tourTimer = 0;
      this.tourStepIndex = 0;
    }
    this.cb.onShoeChange?.(SHOES[idx], idx);
  }

  setSize(size) {
    this.selectedSize = size;
    if (this.heroBox) {
      this.heroBox.updateLabel(SHOES[this.activeIndex], size);
    }
  }

  setExplode(exploded) {
    this.explodeTarget = exploded ? 1 : 0;
    if (!exploded) {
      this.focusedPart = null;
      this.cb.onPartChange?.(null);
    }
    this.cb.onExplodeChange?.(exploded);
  }

  toggleExplode() {
    this.setExplode(this.explodeTarget < 0.5);
  }

  setFocusedPart(partId) {
    this.focusedPart = partId;
    if (partId) {
      this.explodeTarget = 1;
    }
    this.cb.onPartChange?.(partId);
  }

  setAutoPlay(val) {
    this.autoPlay = Boolean(val);
    this.tourTimer = 0;
    this.lineAutoTimer = 0;
  }

  triggerBoxAndAdd(onComplete) {
    if (this.boxing.active) return;
    const config = SHOES[this.activeIndex];
    this.boxing.active = true;
    this.boxing.elapsed = 0;
    this.boxing.shoeConfig = config;
    this.boxing.size = this.selectedSize;
    this.boxing.onComplete = onComplete;

    if (this.heroShoeIndex !== this.activeIndex) {
      this._loadHeroShoe(this.activeIndex);
    }
    // Reset focus & snap shoe shut cleanly before boxing
    this.focusedPart = null;
    this.explodeTarget = 0;
    this.heroBox.updateLabel(config, this.selectedSize);
    this.heroBox.root.visible = true;
    this.heroBox.root.position.set(0, this.heroPlinth.surfaceY + 0.03, 0);
    this.heroBox.root.rotation.set(0, -0.22, 0);
    this.heroBox.root.scale.setScalar(0.05);
    this.heroBox.setFold(0);

    this.cb.onPartChange?.(null);
    this.cb.onBoxingState?.(true);
  }

  _bindEvents() {
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();

    const onDown = (e) => {
      if (e.target !== this.canvas) return;
      this.isDragging = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.dragDist = 0;
    };

    const onMove = (e) => {
      const rect = this.canvas.getBoundingClientRect();
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      if (this.isDragging) {
        const dx = e.clientX - this.lastPointerX;
        const dy = e.clientY - this.lastPointerY;
        this.dragDist += Math.hypot(dx, dy);
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;

        if (this.mode === 'line') {
          this.lineTarget -= dx * 0.0045;
          this.lineAutoTimer = 0;
        } else {
          this.userYaw += dx * 0.009;
          this.userYawVel = dx * 0.004;
          this.userPitch = clamp(this.userPitch + dy * 0.004, -0.35, 0.35);
        }
        return;
      }

      // Throttled hover detection (max ~20Hz) so mousemove never bottlenecks FPS
      const nowMs = performance.now();
      if (nowMs - this.lastHoverCheck < 50) return;
      this.lastHoverCheck = nowMs;

      if (this.mode === 'look' && this.heroShoe && !this.boxing.active) {
        this.raycaster.setFromCamera(this.pointer, this.camera);
        const hits = this.raycaster.intersectObject(this.heroShoe.root, true);
        const part = hits.find((h) => h.object.userData.partId)?.object.userData.partId || null;
        this.canvas.style.cursor = part ? 'pointer' : 'grab';
        if (part !== this.hoveredPart) {
          this.hoveredPart = part;
        }
      } else if (this.mode === 'line') {
        this.raycaster.setFromCamera(this.pointer, this.camera);
        const hits = this.raycaster.intersectObject(this.lineGroup, true);
        const idx = hits.find((h) => h.object.userData.lineIndex !== undefined)?.object.userData.lineIndex;
        this.canvas.style.cursor = idx !== undefined ? 'pointer' : 'grab';
      } else {
        this.canvas.style.cursor = 'grab';
      }
    };

    const onUp = () => {
      if (!this.isDragging) return;
      const wasClick = this.dragDist < 6;
      this.isDragging = false;

      if (wasClick) {
        this.raycaster.setFromCamera(this.pointer, this.camera);
        if (this.mode === 'look' && this.heroShoe && !this.boxing.active) {
          const hits = this.raycaster.intersectObject(this.heroShoe.root, true);
          const part = hits.find((h) => h.object.userData.partId)?.object.userData.partId || null;
          if (part) {
            this.setFocusedPart(this.focusedPart === part ? null : part);
            this.tourTimer = 0;
          }
        } else if (this.mode === 'line') {
          const hits = this.raycaster.intersectObject(this.lineGroup, true);
          const idx = hits.find((h) => h.object.userData.lineIndex !== undefined)?.object.userData.lineIndex;
          if (idx !== undefined) {
            if (idx === this.activeIndex) {
              this.cb.onOpenSpecs?.();
            } else {
              this.setShoe(idx, true);
            }
          }
        } else if (this.mode === 'pick' || this.mode === 'portraits' || this.mode === 'stories' || this.mode === 'walk' || this.mode === 'ball') {
          if (this.heroShoe || this.walkGroup.visible) {
            this.cb.onOpenSpecs?.();
          }
        }
      } else if (this.mode === 'line') {
        const snapped = Math.round(this.lineTarget);
        const wrapped = ((snapped % SHOES.length) + SHOES.length) % SHOES.length;
        this.lineTarget = wrapped;
        if (wrapped !== this.activeIndex) {
          this.activeIndex = wrapped;
          this.selectedSize = SHOES[wrapped].defaultSize;
          this._loadHeroShoe(wrapped);
          this.cb.onShoeChange?.(SHOES[wrapped], wrapped);
        }
      }
    };

    const onWheel = (e) => {
      if (this.mode !== 'line') {
        return; // Handled globally on window for trackpads & everywhere-scroll!
      }
      e.preventDefault();
      this.lineAutoTimer = 0;
      const dir = Math.sign(e.deltaY || e.deltaX);
      if (dir !== 0) {
        const next = ((this.activeIndex + dir) % SHOES.length + SHOES.length) % SHOES.length;
        this.setShoe(next, true);
      }
    };

    this._onDown = onDown;
    this._onMove = onMove;
    this._onUp = onUp;
    this._onWheel = onWheel;
    this._onResize = () => this.resize();

    window.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    this.canvas.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('resize', this._onResize);
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  _getProjectedAnchors() {
    if (!this.heroShoe) return {};
    const out = {};
    const w = window.innerWidth;
    const h = window.innerHeight;
    const tmp = new THREE.Vector3();
    for (const partId of PART_ORDER) {
      const grp = this.heroShoe.layers[partId];
      tmp.copy(this.heroShoe.anchors[partId]);
      grp.localToWorld(tmp);
      tmp.project(this.camera);
      out[partId] = {
        x: (tmp.x * 0.5 + 0.5) * w,
        y: (-tmp.y * 0.5 + 0.5) * h,
        visible: tmp.z >= -1 && tmp.z <= 1
      };
    }
    return out;
  }

  _updateLookTour(dt) {
    if (!this.autoPlay || this.boxing.active || this.isDragging || this.mode !== 'look') return;
    this.tourTimer += dt;
    const step = this.tourSequence[this.tourStepIndex];
    if (this.tourTimer >= step.duration) {
      this.tourTimer = 0;
      this.tourStepIndex = (this.tourStepIndex + 1) % this.tourSequence.length;
      const next = this.tourSequence[this.tourStepIndex];
      this.explodeTarget = next.explode;
      this.focusedPart = next.part;
      this.cb.onPartChange?.(next.part);
      this.cb.onExplodeChange?.(next.explode > 0.5);
    }
  }

  _updateBoxing(dt) {
    const b = this.boxing;
    if (!b.active || !this.heroShoe || !this.heroBox) return;
    b.elapsed += dt;
    const p = clamp(b.elapsed / b.duration, 0, 1);

    // Always smoothly SNAP the exploded 5 shoe layers shut during boxing!
    this.explode = lerp(this.explode, 0, 1 - Math.exp(-dt * 12));
    const e = this.explode;
    for (const partId of PART_ORDER) {
      const grp = this.heroShoe.layers[partId];
      const targetY = lerp(this.heroShoe.baseOffsets[partId], this.heroShoe.explodedOffsets[partId], e);
      const targetScale = partId === 'springs'
        ? lerp(0.01, 1.0, Math.min(1, e * 1.4))
        : lerp(this.heroShoe.assembledScale[partId], 1.0, e);
      grp.visible = targetScale > 0.05;
      grp.position.y = lerp(grp.position.y, targetY, 1 - Math.exp(-dt * 14));
      grp.rotation.x = lerp(grp.rotation.x, 0, 1 - Math.exp(-dt * 14));
      grp.rotation.z = lerp(grp.rotation.z, 0, 1 - Math.exp(-dt * 14));
      grp.scale.setScalar(lerp(grp.scale.x, targetScale, 1 - Math.exp(-dt * 14)));
    }

    // Keep plinth aligned gently
    this.heroPlinth.group.rotation.y = lerp(this.heroPlinth.group.rotation.y, 0.25, dt * 3);
    this.heroBox.root.rotation.y = lerp(this.heroBox.root.rotation.y, -0.22, dt * 4);

    // Phase 1 (0 -> 0.28): Assembled shoe hovers up, flat white shoebox dieline unfolds on plinth
    if (p < 0.28) {
      const t = easeInOutCubic(p / 0.28);
      this.heroShoe.root.visible = true;
      this.heroShoe.root.position.y = lerp(this.heroPlinth.surfaceY, this.heroPlinth.surfaceY + 1.95, t);
      this.heroShoe.root.rotation.set(0, lerp(this.heroShoe.root.rotation.y, -0.22, t * 0.6), 0);
      this.heroShoe.root.scale.setScalar(lerp(1, 0.84, t));
      this.heroBox.root.position.set(0, this.heroPlinth.surfaceY + 0.03, 0);
      this.heroBox.root.scale.setScalar(Math.max(0.05, easeOutBack(t)));
      this.heroBox.setFold(t * 0.14);
    }
    // Phase 2 (0.28 -> 0.58): 4 box walls fold upright while shoe drops neatly INSIDE the box!
    else if (p < 0.58) {
      const t = easeInOutCubic((p - 0.28) / 0.30);
      this.heroShoe.root.visible = true;
      this.heroShoe.root.position.y = lerp(this.heroPlinth.surfaceY + 1.95, this.heroPlinth.surfaceY + 0.14, t);
      this.heroShoe.root.scale.setScalar(0.84);
      this.heroBox.root.position.set(0, this.heroPlinth.surfaceY + 0.03, 0);
      this.heroBox.root.scale.setScalar(1);
      this.heroBox.setFold(lerp(0.14, 0.52, t));
    }
    // Phase 3 (0.58 -> 0.82): Labeled lid swings forward and seals the shoe inside!
    else if (p < 0.82) {
      const t = easeInOutCubic((p - 0.58) / 0.24);
      this.heroShoe.root.visible = t < 0.72;
      this.heroShoe.root.position.y = this.heroPlinth.surfaceY + 0.14;
      this.heroBox.root.position.set(0, this.heroPlinth.surfaceY + 0.03, 0);
      this.heroBox.setFold(lerp(0.52, 1.0, t));
    }
    // Phase 4 (0.82 -> 1.0): Packed box lifts & flies cleanly into the top-right bag icon!
    else {
      const t = easeInOutCubic((p - 0.82) / 0.18);
      this.heroShoe.root.visible = false;
      this.heroBox.setFold(1.0);
      this.heroBox.root.position.set(lerp(0, 6.2, t), lerp(this.heroPlinth.surfaceY + 0.03, 5.2, t), lerp(0, -1.5, t));
      this.heroBox.root.rotation.set(t * 0.45, -0.22 + t * 1.4, t * -0.35);
      this.heroBox.root.scale.setScalar(lerp(1, 0.12, t));
    }

    if (p >= 1) {
      b.active = false;
      this.heroBox.root.visible = false;
      this.heroBox.root.position.set(0, this.heroPlinth.surfaceY + 0.03, 0);
      this.heroBox.root.rotation.set(0, 0, 0);
      this.heroBox.root.scale.setScalar(1);

      this.heroShoe.root.visible = true;
      this.heroShoe.root.scale.setScalar(1);
      this.heroShoe.root.position.y = this.heroPlinth.surfaceY + 1.0;
      this.explodeTarget = this.mode === 'look' ? 1 : 0;

      this.cb.onBoxingState?.(false);
      b.onComplete?.(b.shoeConfig, b.size);
    }
  }

  _updateHeroShoe(dt) {
    if (!this.heroShoe || !this.heroGroup.visible) return;
    const shoe = this.heroShoe;

    // Gentle auto rotation when not dragging
    if (!this.isDragging) {
      if (this.mode === 'portraits') {
        this.userYaw += dt * 0.55;
      } else if (this.autoPlay && !this.boxing.active && this.mode !== 'look') {
        this.userYaw += dt * 0.28;
      } else if (this.autoPlay && !this.boxing.active && this.mode === 'look') {
        // Gentle museum breathing sway around flattering 3/4 showcase angle showing eyelets & laces
        const targetSway = -0.32 + Math.sin(this.time * 0.5) * 0.18 + (this.focusedPart === 'sole' ? 0.12 : 0);
        this.userYaw = lerp(this.userYaw, targetSway, dt * 1.5);
      }
      this.userYaw += this.userYawVel;
      this.userYawVel *= 0.92;
      this.userPitch = lerp(this.userPitch, 0, dt * 2.2);
    }

    if (!this.boxing.active) {
      // Smoothly interpolate explode state
      this.explode = lerp(this.explode, this.explodeTarget, 1 - Math.exp(-dt * 5.2));
      this.heroShoe.root.rotation.y = this.userYaw;
      this.heroShoe.root.rotation.x = this.userPitch;
      this.heroPlinth.group.rotation.y = this.userYaw * 0.35;

      // Mode-specific vertical bob / bounce physics
      let rootY = this.heroPlinth.surfaceY;
      let springSquash = 1.0;

      if (this.mode === 'ball') {
        const cycle = (this.time * 1.35) % 1;
        const arc = Math.sin(cycle * Math.PI);
        const height = Math.pow(arc, 0.85) * 1.95;
        rootY = this.heroPlinth.surfaceY + height;
        // Impact squash when near plinth
        if (cycle < 0.09 || cycle > 0.91) {
          springSquash = 0.48;
          if (this.time - this.lastImpact > 0.45) {
            this.lastImpact = this.time;
            this._triggerImpactRing(shoe.config.accent);
          }
        } else {
          springSquash = lerp(0.85, 1.15, arc);
        }
        shoe.root.rotation.z = Math.cos(cycle * Math.PI * 2) * 0.08;
      } else {
        shoe.root.rotation.z = lerp(shoe.root.rotation.z, 0, dt * 5);
        if (this.mode === 'pick' || this.mode === 'stories') {
          rootY = this.heroPlinth.surfaceY + Math.sin(this.time * 1.4) * 0.04;
        } else {
          rootY = lerp(shoe.root.position.y, this.heroPlinth.surfaceY, dt * 6);
        }
      }

      shoe.root.position.y = rootY;

      // Layer-by-layer explosion, highlight focus, and dramatic Sole flip (Screenshot 3!)
      const activeFocus = this.focusedPart;
      const e = this.explode;

      for (const partId of PART_ORDER) {
        const grp = shoe.layers[partId];
        const baseY = shoe.baseOffsets[partId];
        const expY = shoe.explodedOffsets[partId];
        let targetY = lerp(baseY, expY, e);
        let targetRotX = 0;
        let targetRotZ = 0;
        let targetScale = partId === 'springs' ? lerp(0.01, 1.0, Math.min(1, e * 1.4)) : lerp(shoe.assembledScale[partId], 1.0, e);

        // Breathing float when exploded
        if (e > 0.15) {
          targetY += Math.sin(this.time * 1.8 + PART_ORDER.indexOf(partId) * 0.9) * 0.032 * e;
        }

        // Dynamic highlight poses matching the reference reel!
        if (activeFocus === partId) {
          if (partId === 'sock') {
            // Screenshot 2: Sock expands boldly forward & fills center stage!
            targetScale = 1.14;
            targetY = 0.85;
            targetRotX = 0.08;
          } else if (partId === 'sole') {
            // Screenshot 3: Sole lifts up and tilts upside-down showing black rubber tread!
            targetScale = 1.08;
            targetY = 1.05;
            targetRotX = -1.28;
            targetRotZ = 0.06;
          } else if (partId === 'springs') {
            targetScale = 1.16;
            targetY = 1.0;
            targetRotX = 0.25;
          } else if (partId === 'footbed') {
            targetScale = 1.1;
            targetY = 1.1;
            targetRotX = 0.3;
          } else if (partId === 'upper') {
            targetScale = 1.06;
            targetY = 2.08;
          }
        } else if (activeFocus) {
          // Gently part other layers outward so the focused layer shines with zero clipping!
          const fi = PART_ORDER.indexOf(activeFocus);
          const pi = PART_ORDER.indexOf(partId);
          if (activeFocus === 'sole' && (partId === 'springs' || partId === 'footbed')) {
            // Hide springs/footbed cleanly behind the flipped sole underside (Screenshot 3!)
            targetScale = 0.01;
          } else {
            targetY += (pi < fi ? 0.48 : -0.22);
            targetScale *= pi === 0 ? 0.9 : 0.78;
          }
        }

        grp.visible = targetScale > 0.05;
        grp.position.y = lerp(grp.position.y, targetY, 1 - Math.exp(-dt * 6.5));
        grp.rotation.x = lerp(grp.rotation.x, targetRotX, 1 - Math.exp(-dt * 6.0));
        grp.rotation.z = lerp(grp.rotation.z, targetRotZ, 1 - Math.exp(-dt * 6.0));

        const sy = partId === 'springs' ? targetScale * springSquash : targetScale;
        grp.scale.set(
          lerp(grp.scale.x, targetScale, 1 - Math.exp(-dt * 7)),
          lerp(grp.scale.y, sy, 1 - Math.exp(-dt * 12)),
          lerp(grp.scale.z, targetScale, 1 - Math.exp(-dt * 7))
        );
      }
    }

    // Update impact rings
    for (const r of this.impactRings) {
      if (r.userData.life > 0) {
        r.userData.life = Math.max(0, r.userData.life - dt * 1.4);
        const s = lerp(2.15, 0.55, r.userData.life);
        r.scale.set(s, 1, s);
        r.material.opacity = r.userData.life * 0.5;
      }
    }
  }

  _updateLineCarousel(dt) {
    if (this.mode !== 'line') return;

    if (this.autoPlay && !this.isDragging) {
      this.lineAutoTimer += dt;
      if (this.lineAutoTimer > 4.2) {
        this.lineAutoTimer = 0;
        const next = (this.activeIndex + 1) % SHOES.length;
        this.setShoe(next, true);
      }
    }

    // Smooth circular interpolation
    let diff = this.lineTarget - this.lineOffset;
    if (diff > SHOES.length / 2) diff -= SHOES.length;
    if (diff < -SHOES.length / 2) diff += SHOES.length;
    this.lineOffset += diff * (1 - Math.exp(-dt * 6.2));
    if (this.lineOffset < 0) this.lineOffset += SHOES.length;
    if (this.lineOffset >= SHOES.length) this.lineOffset -= SHOES.length;

    const count = SHOES.length;
    for (let i = 0; i < count; i++) {
      const entry = this.lineEntries[i];
      let rel = i - this.lineOffset;
      if (rel > count / 2) rel -= count;
      if (rel < -count / 2) rel += count;

      const absR = Math.abs(rel);
      const x = rel * 2.55;
      const z = -Math.pow(absR, 1.35) * 1.18 + (absR < 0.35 ? 1.05 : 0);
      const y = absR < 0.35 ? 0.08 : -0.14;
      const sc = absR < 0.5 ? lerp(1.16, 0.72, absR / 0.5) : Math.max(0.46, 0.72 - (absR - 0.5) * 0.12);

      entry.container.position.set(x, y, z);
      entry.container.scale.setScalar(sc);
      // Center shoe rotates gently forward-three-quarter
      const baseRot = absR < 0.3 ? Math.sin(this.time * 0.9) * 0.16 + 0.06 : rel * -0.25;
      entry.shoe.root.rotation.y = baseRot;
      entry.plinth.group.rotation.y = this.time * (absR < 0.3 ? 0.25 : 0.06);
    }
  }

  _updateWalkMode(dt) {
    if (this.mode !== 'walk') return;

    // Move treadmill bars smoothly backward
    for (const bar of this.trackBars) {
      bar.position.x -= dt * 3.1;
      if (bar.position.x < -5.2) bar.position.x += 10.92;
    }

    const speed = 4.2;
    this.walkShoes.forEach((shoe, idx) => {
      const phase = (this.time * speed + idx * Math.PI) % (Math.PI * 2);
      const swing = Math.sin(phase);
      const lift = Math.max(0, Math.cos(phase));
      const x = swing * 1.45;
      const y = Math.pow(lift, 0.8) * 0.62 + 0.02;
      const pitch = Math.sin(phase + 0.55) * 0.32;

      shoe.root.position.set(x, y, idx === 0 ? -0.62 : 0.62);
      shoe.root.rotation.set(0, 0, pitch);

      // Dynamic spring squash on heel strike!
      const impact = lift < 0.15 ? 0.45 : 1.0;
      const springs = shoe.layers.springs;
      springs.scale.y = lerp(springs.scale.y, impact, dt * 14);
    });
  }

  _updateNestMode(dt) {
    if (this.mode !== 'nest') return;
    this.nestGroup.rotation.y = this.isDragging ? this.userYaw : this.nestGroup.rotation.y + dt * 0.32;
  }

  _updateCamera(dt) {
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    const mobilePull = aspect < 0.9 ? 1.55 : aspect < 1.2 ? 1.2 : 1.0;

    if (this.mode === 'look') {
      if (this.boxing.active) {
        this.camPosGoal.set(0.35, 3.35, 8.8 * mobilePull);
        this.camLookGoal.set(0.0, 1.35, 0);
      } else {
        const dist = (this.explodeTarget > 0.5 ? 10.6 : 7.6) * mobilePull;
        this.camPosGoal.set(0.0, 2.75, dist);
        this.camLookGoal.set(0.0, this.explodeTarget > 0.5 ? 2.02 : 1.05, 0);
      }
    } else if (this.mode === 'line') {
      this.camPosGoal.set(0, 1.85, 8.2 * mobilePull);
      this.camLookGoal.set(0, 0.85, 0);
    } else if (this.mode === 'pick') {
      this.camPosGoal.set(0.45, 2.15, 7.6 * mobilePull);
      this.camLookGoal.set(0, 1.05, 0);
    } else if (this.mode === 'walk') {
      this.camPosGoal.set(0.4, 2.1, 8.0 * mobilePull);
      this.camLookGoal.set(0, 0.85, 0);
    } else if (this.mode === 'ball') {
      this.camPosGoal.set(0.0, 2.3, 8.6 * mobilePull);
      this.camLookGoal.set(0, 1.4, 0);
    } else if (this.mode === 'portraits') {
      const a = this.time * 0.32;
      this.camPosGoal.set(Math.sin(a) * 5.8, 1.9 + Math.sin(a * 0.7) * 0.8, Math.cos(a) * 5.8);
      this.camLookGoal.set(0, 1.05, 0);
    } else if (this.mode === 'stories') {
      this.camPosGoal.set(-2.35, 1.75, 6.8 * mobilePull);
      this.camLookGoal.set(0.95, 1.05, 0);
    } else if (this.mode === 'nest') {
      this.camPosGoal.set(0, 3.2, 8.4 * mobilePull);
      this.camLookGoal.set(0, Math.min(2.4, this.nestBoxes.length * 0.58 + 0.3), 0);
    }

    const k = 1 - Math.exp(-dt * 4.2);
    this.camera.position.lerp(this.camPosGoal, k);
    this.currentLook.lerp(this.camLookGoal, k);
    this.camera.lookAt(this.currentLook);
  }

  _loop(now) {
    this.rafId = requestAnimationFrame(this._loop);
    if (this.lastFrame === null) this.lastFrame = now;
    const dt = clamp((now - this.lastFrame) / 1000, 0, 0.05);
    this.lastFrame = now;
    this.time += dt;

    this._updateLookTour(dt);
    if (this.boxing.active) {
      this._updateBoxing(dt);
    }
    this._updateHeroShoe(dt);
    this._updateLineCarousel(dt);
    this._updateWalkMode(dt);
    this._updateNestMode(dt);
    this._updateCamera(dt);

    this.renderer.render(this.scene, this.camera);

    if (this.mode === 'look' && this.cb.onFrameAnchors) {
      this.cb.onFrameAnchors(this._getProjectedAnchors(), this.explode, this.boxing.active);
    }
  }

  dispose() {
    if (this.rafId) cancelAnimationFrame(this.rafId);
    window.removeEventListener('pointerdown', this._onDown);
    window.removeEventListener('pointermove', this._onMove);
    window.removeEventListener('pointerup', this._onUp);
    this.canvas.removeEventListener('wheel', this._onWheel);
    window.removeEventListener('resize', this._onResize);
    this.heroShoe?.dispose();
    this.heroPlinth?.dispose();
    this.heroBox?.dispose();
    this.envRT?.dispose();
    this.renderer?.dispose();
  }
}
