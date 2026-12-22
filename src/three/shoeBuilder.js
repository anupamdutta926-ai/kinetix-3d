import * as THREE from 'three';
import {
  createLeatherTexture,
  createGrainBump,
  createKnitTexture,
  createTreadTexture,
  createStripeLeatherTexture
} from './textures.js';

/**
 * Shared anatomical shoe footprint geometry helpers.
 * u in [0, 1] runs heel (0, x = -1.32) -> toe (1, x = +1.36).
 */
const SHOE_MIN_X = -1.32;
const SHOE_MAX_X = 1.38;
const SHOE_LEN = SHOE_MAX_X - SHOE_MIN_X;

function xAt(u) {
  return SHOE_MIN_X + u * SHOE_LEN;
}

/** Asymmetric half-width at normalized length u (slightly medial/lateral shaped). */
function footHalfWidth(u) {
  // Clamp safe range
  const t = Math.max(0.0001, Math.min(0.9999, u));
  // Smooth rounded ends using sqrt envelope
  const heelRound = Math.pow(Math.min(1, t / 0.14), 0.52);
  const toeRound = Math.pow(Math.min(1, (1 - t) / 0.2), 0.48);
  // Base width profile: narrow heel -> slight arch dip -> wide ball -> sleek toe
  let w = 0.37;
  // Heel bulb
  w += 0.04 * Math.exp(-Math.pow((t - 0.13) / 0.11, 2));
  // Arch tuck
  w -= 0.065 * Math.exp(-Math.pow((t - 0.39) / 0.11, 2));
  // Forefoot ball flare
  w += 0.13 * Math.exp(-Math.pow((t - 0.67) / 0.18, 2));
  return w * heelRound * toeRound;
}

/** Slight natural foot curve offset along Z */
function footCenterZ(u) {
  return 0.025 * Math.sin(u * Math.PI * 1.35) - 0.015 * u;
}

/** Slight upward toe spring curve along Y */
function toeSpringY(u) {
  if (u < 0.58) return 0;
  const k = (u - 0.58) / 0.42;
  return 0.11 * Math.pow(k, 2.2);
}

/** Create a closed 2D THREE.Shape matching the shoe footprint in (x, -z) space for ExtrudeGeometry */
function createFootprintShape(scaleX = 1, scaleZ = 1, inset = 0) {
  const shape = new THREE.Shape();
  const steps = 42;
  const pts = [];

  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const x = xAt(u) * scaleX;
    const cz = footCenterZ(u) * scaleZ;
    const hw = Math.max(0.015, footHalfWidth(u) * scaleZ - inset);
    pts.push([x, cz + hw]);
  }
  for (let i = steps; i >= 0; i--) {
    const u = i / steps;
    const x = xAt(u) * scaleX;
    const cz = footCenterZ(u) * scaleZ;
    const hw = Math.max(0.015, footHalfWidth(u) * scaleZ - inset);
    pts.push([x, cz - hw]);
  }

  shape.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    shape.lineTo(pts[i][0], pts[i][1]);
  }
  shape.closePath();
  return shape;
}

/** Apply gentle toe-spring bend to an extruded footprint BufferGeometry lying horizontally (X, Y=up, Z) */
function bendToeSpring(geo, amount = 1) {
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const u = Math.max(0, Math.min(1, (x - SHOE_MIN_X) / SHOE_LEN));
    pos.setY(i, y + toeSpringY(u) * amount);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
}

/**
 * Helper to create an extruded flat slab oriented horizontally (X=length, Y=thickness, Z=width).
 */
function makeHorizontalSlab(shape, height, bevelSize = 0.018, bevelThickness = 0.016, bevelSegments = 4, curveSegments = 20) {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: bevelSize > 0,
    bevelSize,
    bevelThickness,
    bevelSegments,
    curveSegments
  });
  // Extrude is along +Z by default. Rotate -90° around X so depth goes along +Y.
  geo.rotateX(-Math.PI / 2);
  return geo;
}

/** Height profile of shoe silhouette for the lofted upper/sock */
function getSilhouetteProfile(silhouette) {
  switch (silhouette) {
    case 'boot':
      return {
        ankleH: 1.48,
        midH: 1.02,
        throatU: 0.44,
        vampH: 0.52,
        toeH: 0.34,
        collarRadius: 0.075,
        hasPaddedCollar: true,
        hasLaces: true,
        lacePairs: 6,
        hasStrap: false,
        hasGusset: false,
        soleH: 0.25,
        heelLift: 0.04,
        sockHeightOffset: -0.05
      };
    case 'hightop-strap':
      return {
        ankleH: 1.54,
        midH: 1.06,
        throatU: 0.43,
        vampH: 0.50,
        toeH: 0.34,
        collarRadius: 0.065,
        hasPaddedCollar: false,
        hasLaces: true,
        lacePairs: 6,
        hasStrap: true,
        hasGusset: false,
        soleH: 0.24,
        heelLift: 0.02,
        sockHeightOffset: -0.06
      };
    case 'chelsea':
      return {
        ankleH: 1.38,
        midH: 0.94,
        throatU: 0.48,
        vampH: 0.50,
        toeH: 0.33,
        collarRadius: 0.045,
        hasPaddedCollar: false,
        hasLaces: false,
        lacePairs: 0,
        hasStrap: false,
        hasGusset: true,
        soleH: 0.28,
        heelLift: 0.06,
        sockHeightOffset: -0.08
      };
    case 'runner':
      return {
        ankleH: 0.86,
        midH: 0.66,
        throatU: 0.46,
        vampH: 0.45,
        toeH: 0.27,
        collarRadius: 0.052,
        hasPaddedCollar: true,
        hasLaces: true,
        lacePairs: 5,
        hasStrap: false,
        hasGusset: false,
        soleH: 0.27,
        heelLift: 0.08,
        sockHeightOffset: -0.05
      };
    case 'trail':
      return {
        ankleH: 0.95,
        midH: 0.72,
        throatU: 0.44,
        vampH: 0.49,
        toeH: 0.32,
        collarRadius: 0.058,
        hasPaddedCollar: true,
        hasLaces: true,
        lacePairs: 5,
        hasStrap: false,
        hasGusset: false,
        soleH: 0.31,
        heelLift: 0.05,
        sockHeightOffset: -0.06
      };
    case 'derby':
    default:
      return {
        ankleH: 0.76,
        midH: 0.58,
        throatU: 0.48,
        vampH: 0.42,
        toeH: 0.27,
        collarRadius: 0.036,
        hasPaddedCollar: false,
        hasLaces: true,
        lacePairs: 4,
        hasStrap: false,
        hasGusset: false,
        soleH: 0.22,
        heelLift: 0.03,
        sockHeightOffset: -0.04
      };
  }
}

/**
 * Compute smooth shoe top height y(u) along X for a silhouette.
 * Produces a realistic boot/high-top/runner profile with crisp heel counter, sloping instep, and sculpted toe dome.
 */
function upperTopHeight(u, prof) {
  const heelBack = 0.06;
  const collarEnd = 0.36;
  const vampEnd = 0.78;

  if (u <= heelBack) {
    // Soft rounded heel curve up to ankle collar
    const k = u / heelBack;
    return prof.ankleH * (0.86 + 0.14 * Math.sin(k * Math.PI * 0.5));
  } else if (u <= collarEnd) {
    // Flat-ish slightly sloped padded ankle collar dipping gently forward
    const k = (u - heelBack) / (collarEnd - heelBack);
    return prof.ankleH - k * (prof.ankleH - prof.midH) * 0.16;
  } else if (u <= vampEnd) {
    // Smooth S-curve instep dropping into the forefoot vamp
    const k = (u - collarEnd) / (vampEnd - collarEnd);
    const s = 0.5 - 0.5 * Math.cos(k * Math.PI);
    const startH = prof.ankleH - (prof.ankleH - prof.midH) * 0.16;
    return startH + (prof.toeH - startH) * Math.pow(s, 0.78);
  } else {
    // Sculpted fuller classic boot/sneaker rounded toe box dome
    const k = (u - vampEnd) / (1 - vampEnd);
    return prof.toeH * Math.pow(Math.max(0, 1 - Math.pow(k, 2.8)), 0.36);
  }
}

/**
 * Build a smooth lofted 3D shoe shell BufferGeometry (used for both the leather Upper and the knitted Sock liner).
 * Each cross-section ring wraps cleanly around (Z width, Y height) with flat bottom seam tucked inside the sole.
 */
function buildLoftedShoeShell(prof, opts = {}) {
  const {
    scaleXZ = 1.0,
    heightScale = 1.0,
    heightOffset = 0.0,
    ankleInset = 0.0,
    uStart = 0.015,
    uEnd = 0.992,
    uSegs = 40,
    vSegs = 28,
    bottomPinch = 0.98
  } = opts;

  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= uSegs; i++) {
    const tu = i / uSegs;
    const u = uStart + tu * (uEnd - uStart);
    const x = xAt(u) * scaleXZ;
    const cz = footCenterZ(u) * scaleXZ;
    const baseHW = Math.max(0.025, footHalfWidth(u) * scaleXZ);
    const spring = toeSpringY(u);
    const rawH = Math.max(0.03, (upperTopHeight(u, prof) + heightOffset) * heightScale);

    // Taper width inward near top of ankle shaft so it looks tailored, not tubular
    const isAnkle = Math.max(0, 1 - Math.max(0, (u - 0.34) / 0.25));

    for (let j = 0; j <= vSegs; j++) {
      const tv = j / vSegs;
      const theta = tv * Math.PI * 2; // 0=bottom center, PI/2=right wall, PI=top center, 3PI/2=left wall
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);

      // Height factor: 0 at bottom (theta=0), 1 at top (theta=PI)
      const hFrac = 0.5 - 0.5 * cosT;
      // Slightly fuller sides near sole/mid, gently pinched near collar
      let profileW = Math.pow(Math.abs(sinT), 0.72) * Math.sign(sinT);
      if (hFrac < 0.22) {
        // Tuck right at the welt edge
        profileW *= bottomPinch + (1 - bottomPinch) * (hFrac / 0.22);
      } else {
        // Taper top shaft around leg opening
        const topTaper = 1 - (0.20 + ankleInset) * isAnkle * Math.pow((hFrac - 0.22) / 0.78, 1.3);
        // Sculpted fuller vamp dome across the toes
        const vampFull = 1 + 0.06 * (1 - isAnkle) * Math.sin(hFrac * Math.PI);
        profileW *= topTaper * vampFull;
      }

      // Sculpted Achilles heel counter curve at the rear (no flat vertical wall!)
      const heelCurve = u < 0.16
        ? -Math.sin(hFrac * Math.PI) * (0.16 - u) * 0.85 - (0.16 - u) * hFrac * 0.18
        : 0;

      // Sculpted rounding on top arch/vamp + gentle bottom tuck
      const bottomRound = hFrac < 0.08 ? (0.08 - hFrac) * 0.35 : 0;
      const yLocal = hFrac === 0
        ? spring * 0.92
        : spring * 0.92 + rawH * Math.pow(hFrac, 0.86);

      // Push heel counter gracefully around back
      const xFinal = x + heelCurve * (prof.ankleH > 1.1 ? 0.85 : 0.45) + bottomRound * (u < 0.2 ? 0.3 : 0);
      const zFinal = cz + profileW * baseHW;

      positions.push(xFinal, yLocal, zFinal);
      uvs.push(tu * 2.4, hFrac * 1.4);
    }
  }

  const ringLen = vSegs + 1;
  for (let i = 0; i < uSegs; i++) {
    for (let j = 0; j < vSegs; j++) {
      const a = i * ringLen + j;
      const b = (i + 1) * ringLen + j;
      const c = (i + 1) * ringLen + (j + 1);
      const d = i * ringLen + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Build a smooth collar opening ellipse ring & recessed dark inside opening */
function buildCollarAssembly(prof, collarMat, innerDarkMat) {
  const group = new THREE.Group();
  const isHigh = prof.ankleH > 1.1;

  const cx = xAt(isHigh ? 0.21 : 0.22);
  const cz = footCenterZ(0.21);
  const cy = prof.ankleH * (isHigh ? 0.945 : 0.93);
  const rx = isHigh ? 0.41 : 0.45;
  const rz = isHigh ? 0.245 : 0.255;

  // Curved padded collar tube following natural dipping ankle rim
  const pts = [];
  const segs = 36;
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const px = cx + Math.cos(a) * rx;
    const pz = cz + Math.sin(a) * rz;
    const dip = Math.cos(a) * (isHigh ? -0.045 : -0.085); // slightly higher heel tab
    const py = cy + dip + (isHigh ? 0 : Math.pow(Math.sin(a), 2) * -0.03);
    pts.push(new THREE.Vector3(px, py, pz));
  }
  const curve = new THREE.CatmullRomCurve3(pts, true);
  const collarGeo = new THREE.TubeGeometry(curve, 48, prof.collarRadius, 14, true);
  const collarMesh = new THREE.Mesh(collarGeo, collarMat);
  collarMesh.castShadow = true;
  collarMesh.receiveShadow = true;
  group.add(collarMesh);

  // Dark interior mouth disc so looking slightly down shows a real boot opening
  const holeShape = new THREE.Shape();
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const hx = Math.cos(a) * (rx - 0.02);
    const hy = Math.sin(a) * (rz - 0.02);
    if (i === 0) holeShape.moveTo(hx, hy);
    else holeShape.lineTo(hx, hy);
  }
  const holeGeo = new THREE.ShapeGeometry(holeShape, 24);
  holeGeo.rotateX(-Math.PI / 2);
  const holeMesh = new THREE.Mesh(holeGeo, innerDarkMat);
  holeMesh.position.set(cx, cy - 0.03, cz);
  holeMesh.rotation.z = isHigh ? -0.09 : -0.14;
  group.add(holeMesh);

  return group;
}

// Shared cached micro-geometries to cut memory & rebuild cost dramatically
let _sharedEyeletGeo = null;
let _sharedCoilGeo = null;

/** Build metallic eyelets + criss-cross braided laces down the instep */
function buildLacesAssembly(prof, eyeletMat, laceMat) {
  const group = new THREE.Group();
  const pairs = prof.lacePairs;
  if (pairs <= 0) return group;

  const isHigh = prof.ankleH > 1.1;
  const uStart = isHigh ? 0.345 : 0.38;
  const uEnd = isHigh ? 0.63 : 0.62;

  const leftPts = [];
  const rightPts = [];
  if (!_sharedEyeletGeo) {
    _sharedEyeletGeo = new THREE.TorusGeometry(0.042, 0.015, 8, 14);
    _sharedEyeletGeo.userData.shared = true;
  }

  for (let i = 0; i < pairs; i++) {
    const f = pairs === 1 ? 0.5 : i / (pairs - 1);
    const u = uStart + f * (uEnd - uStart);
    const x = xAt(u);
    const cz = footCenterZ(u);
    const yBase = upperTopHeight(u, prof) + toeSpringY(u) * 0.92;
    const spread = 0.145 - f * 0.025 + (isHigh ? 0.02 : 0.01);

    // Slight drop onto the side face of the instep so eyelets read crisply at 3/4 angle
    const y = yBase - (0.025 + f * 0.025);
    const lp = new THREE.Vector3(x + 0.02, y, cz + spread + 0.03);
    const rp = new THREE.Vector3(x + 0.02, y, cz - spread - 0.03);
    leftPts.push(lp);
    rightPts.push(rp);

    const le = new THREE.Mesh(_sharedEyeletGeo, eyeletMat);
    le.position.copy(lp);
    le.rotation.set(0.18, 0.08, 0.45);
    group.add(le);

    const re = new THREE.Mesh(_sharedEyeletGeo, eyeletMat);
    re.position.copy(rp);
    re.rotation.set(-0.18, -0.08, 0.45);
    group.add(re);
  }

  // Criss-cross braided lace cords
  for (let i = 0; i < pairs - 1; i++) {
    const a1 = leftPts[i];
    const b1 = rightPts[i + 1];
    const m1 = a1.clone().lerp(b1, 0.5);
    m1.y += 0.052;
    const c1 = new THREE.CatmullRomCurve3([a1, m1, b1]);
    const cord1 = new THREE.Mesh(new THREE.TubeGeometry(c1, 14, 0.019, 8, false), laceMat);
    cord1.castShadow = true;
    group.add(cord1);

    const a2 = rightPts[i];
    const b2 = leftPts[i + 1];
    const m2 = a2.clone().lerp(b2, 0.5);
    m2.y += 0.068;
    const c2 = new THREE.CatmullRomCurve3([a2, m2, b2]);
    const cord2 = new THREE.Mesh(new THREE.TubeGeometry(c2, 14, 0.019, 8, false), laceMat);
    cord2.castShadow = true;
    group.add(cord2);
  }

  // Horizontal bar lace at the bottom pair
  const botMid = leftPts[pairs - 1].clone().lerp(rightPts[pairs - 1], 0.5);
  botMid.y += 0.028;
  const botCurve = new THREE.CatmullRomCurve3([leftPts[pairs - 1], botMid, rightPts[pairs - 1]]);
  group.add(new THREE.Mesh(new THREE.TubeGeometry(botCurve, 10, 0.013, 8, false), laceMat));

  // Subtle top bow loops / aglet knot
  const topL = leftPts[0];
  const topR = rightPts[0];
  const knot = topL.clone().lerp(topR, 0.5);
  knot.y += 0.04;
  const knotMesh = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 10), laceMat);
  knotMesh.position.copy(knot);
  knotMesh.scale.set(1.2, 0.8, 1.4);
  group.add(knotMesh);

  return group;
}

/** Build subtle stitched welt arc & heel counter detail lines on both sides of the upper */
function buildStitchLines(prof, stitchMat) {
  const group = new THREE.Group();
  const isHigh = prof.ankleH > 1.1;

  for (const side of [-1, 1]) {
    // Sweeping quarter panel curve
    const pts = [];
    for (let i = 0; i <= 14; i++) {
      const f = i / 14;
      const u = 0.08 + f * 0.56;
      const x = xAt(u);
      const cz = footCenterZ(u);
      const hw = footHalfWidth(u);
      const h = (isHigh ? 0.56 : 0.30) * (1 - 0.55 * Math.pow(f, 1.4)) + toeSpringY(u) * 0.9;
      const z = cz + side * hw * (0.94 - f * 0.06);
      pts.push(new THREE.Vector3(x, h, z));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.0065, 6, false), stitchMat);
    group.add(tube);
  }
  return group;
}

/** Build Jackdaw-style wide ankle velcro strap sitting cleanly outside the shaft */
function buildAnkleStrap(prof, strapMat, buckleMat) {
  const group = new THREE.Group();
  const u = 0.25;
  const x = xAt(u);
  const y = prof.ankleH * 0.72;
  const strapGeo = new THREE.CylinderGeometry(0.42, 0.44, 0.22, 32, 1, true);
  strapGeo.scale(1.22, 1, 0.88);
  const strap = new THREE.Mesh(strapGeo, strapMat);
  strap.position.set(x - 0.03, y, 0);
  strap.rotation.z = -0.06;
  strap.castShadow = true;
  group.add(strap);

  // Outer velcro buckle flap pad hugging side face cleanly
  const padGeo = new THREE.BoxGeometry(0.44, 0.20, 0.06);
  const pad = new THREE.Mesh(padGeo, buckleMat);
  pad.position.set(x + 0.06, y, 0.37);
  pad.rotation.set(0, -0.05, -0.06);
  pad.castShadow = true;
  group.add(pad);

  return group;
}

/** Build Chelsea boot elastic side gussets + heel pull loop */
function buildChelseaDetails(prof, gussetMat, leatherMat) {
  const group = new THREE.Group();
  for (const side of [-1, 1]) {
    const gGeo = new THREE.CylinderGeometry(0.18, 0.14, 0.62, 16);
    gGeo.scale(1.1, 1, 0.18);
    const gMesh = new THREE.Mesh(gGeo, gussetMat);
    gMesh.position.set(xAt(0.24), prof.ankleH * 0.72, side * 0.305);
    gMesh.rotation.z = -0.12;
    group.add(gMesh);
  }
  // Heel pull loop tab
  const loopCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(xAt(0.02), prof.ankleH * 0.90, 0),
    new THREE.Vector3(xAt(0.0) - 0.08, prof.ankleH * 1.07, 0),
    new THREE.Vector3(xAt(0.045), prof.ankleH * 0.96, 0)
  ]);
  const loop = new THREE.Mesh(new THREE.TubeGeometry(loopCurve, 12, 0.025, 8, false), leatherMat);
  loop.castShadow = true;
  group.add(loop);
  return group;
}

/** Create a single helical coil spring mesh */
function createCoilSpringGeometry(radius = 0.068, height = 0.17, turns = 3.2, wireR = 0.013) {
  const pts = [];
  const segs = 36;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const angle = t * turns * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(angle) * radius, t * height, Math.sin(angle) * radius));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.TubeGeometry(curve, segs, wireR, 7, false);
}

/**
 * Main factory: builds a complete 5-layer procedural 3D shoe matching the shoe config.
 * Returns { root, layers: { upper, sock, footbed, springs, sole }, anchors, baseOffsets, prof, dispose }
 */
export function buildShoe(config) {
  const prof = getSilhouetteProfile(config.silhouette);
  const seed = config.id.length * 7 + config.price % 97;

  // Shared materials with rich tactile PBR response
  const leatherMap = config.silhouette === 'trail'
    ? createStripeLeatherTexture(config.upperColor, config.upperSecondary)
    : createLeatherTexture(config.upperColor, 0.045, seed);
  const bumpMap = createGrainBump(3);

  const upperMat = new THREE.MeshStandardMaterial({
    map: leatherMap,
    bumpMap,
    bumpScale: config.silhouette === 'derby' ? 0.008 : 0.014,
    roughness: config.silhouette === 'chelsea' ? 0.48 : config.silhouette === 'derby' ? 0.85 : 0.42,
    metalness: 0.04,
    envMapIntensity: 0.36,
    side: THREE.DoubleSide
  });

  const collarMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(config.collarColor),
    bumpMap,
    bumpScale: 0.012,
    roughness: 0.72,
    metalness: 0.04
  });

  const innerDarkMat = new THREE.MeshStandardMaterial({
    color: 0x0e0f12,
    roughness: 0.95
  });

  const eyeletMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(config.eyeletColor),
    roughness: 0.28,
    metalness: 0.88
  });

  const laceMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(config.laceColor),
    roughness: 0.88,
    metalness: 0.02
  });

  const stitchMat = new THREE.MeshStandardMaterial({
    color: config.silhouette === 'boot' ? 0xe7dfd5 : new THREE.Color(config.stripeColor).offsetHSL(0, 0, 0.2),
    roughness: 0.85
  });

  const sockMat = new THREE.MeshStandardMaterial({
    map: createKnitTexture(config.sockColor),
    roughness: 0.92,
    metalness: 0.0,
    envMapIntensity: 0.25,
    side: THREE.DoubleSide
  });

  const footbedSideMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(config.footbedSide),
    roughness: 0.55,
    metalness: 0.02
  });

  const footbedTopMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(config.footbedTop),
    roughness: 0.85,
    metalness: 0.02
  });

  const stripeMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(config.stripeColor),
    roughness: 0.48
  });

  const springMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(config.springColor),
    roughness: 0.26,
    metalness: 0.72
  });

  const plateMat = new THREE.MeshStandardMaterial({
    color: 0x1a1c21,
    roughness: 0.42,
    metalness: 0.45
  });

  const midsoleMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(config.midsoleColor),
    roughness: 0.52,
    metalness: 0.02
  });

  const treadMat = new THREE.MeshStandardMaterial({
    map: createTreadTexture(config.treadColor),
    roughness: 0.82,
    metalness: 0.03
  });

  const root = new THREE.Group();
  root.name = `shoe-${config.id}`;

  // Layer groups
  const soleGroup = new THREE.Group();
  const springsGroup = new THREE.Group();
  const footbedGroup = new THREE.Group();
  const sockGroup = new THREE.Group();
  const upperGroup = new THREE.Group();

  soleGroup.userData.partId = 'sole';
  springsGroup.userData.partId = 'springs';
  footbedGroup.userData.partId = 'footbed';
  sockGroup.userData.partId = 'sock';
  upperGroup.userData.partId = 'upper';

  // ---------------- 1. SOLE ----------------
  const soleShape = createFootprintShape(1.03, 1.04);
  const midsoleGeo = makeHorizontalSlab(soleShape, prof.soleH - 0.055, 0.022, 0.018, 4);
  bendToeSpring(midsoleGeo, 1.0);
  const midsoleMesh = new THREE.Mesh(midsoleGeo, midsoleMat);
  midsoleMesh.position.y = 0.052;
  midsoleMesh.castShadow = true;
  midsoleMesh.receiveShadow = true;
  soleGroup.add(midsoleMesh);

  // Dark rubber tread bottom plate
  const treadShape = createFootprintShape(1.022, 1.032, 0.008);
  const treadGeo = makeHorizontalSlab(treadShape, 0.055, 0.012, 0.01, 2);
  bendToeSpring(treadGeo, 1.0);
  const treadMesh = new THREE.Mesh(treadGeo, treadMat);
  treadMesh.position.y = 0.005;
  treadMesh.castShadow = true;
  treadMesh.receiveShadow = true;
  soleGroup.add(treadMesh);

  // Crisp black outsole perimeter trim ring slightly below top of cupsole
  const weltShape = createFootprintShape(1.032, 1.042, -0.003);
  const weltGeo = makeHorizontalSlab(weltShape, 0.022, 0.004, 0.004, 2);
  bendToeSpring(weltGeo, 1.0);
  const weltMesh = new THREE.Mesh(weltGeo, stripeMat);
  weltMesh.position.y = prof.soleH - 0.042;
  soleGroup.add(weltMesh);

  // ---------------- 2. SPRINGS ----------------
  const springHeight = 0.165;
  const springPlateShape = createFootprintShape(0.95, 0.94, 0.02);
  const botPlateGeo = makeHorizontalSlab(springPlateShape, 0.018, 0.006, 0.005, 2);
  bendToeSpring(botPlateGeo, 0.95);
  const botPlate = new THREE.Mesh(botPlateGeo, plateMat);
  botPlate.castShadow = true;
  springsGroup.add(botPlate);

  const topPlateGeo = makeHorizontalSlab(springPlateShape, 0.018, 0.006, 0.005, 2);
  bendToeSpring(topPlateGeo, 0.95);
  const topPlate = new THREE.Mesh(topPlateGeo, plateMat);
  topPlate.position.y = springHeight + 0.016;
  topPlate.castShadow = true;
  springsGroup.add(topPlate);

  // Array coiled helical springs inside anatomical footprint (shared cached geometry!)
  if (!_sharedCoilGeo) {
    _sharedCoilGeo = createCoilSpringGeometry(0.064, springHeight, 3.0, 0.014);
    _sharedCoilGeo.userData.shared = true;
  }
  const coilGeo = _sharedCoilGeo;
  const coilRows = [
    { u: 0.14, zs: [-0.14, 0, 0.14] },
    { u: 0.27, zs: [-0.17, 0, 0.17] },
    { u: 0.42, zs: [-0.13, 0.08] },
    { u: 0.56, zs: [-0.21, -0.06, 0.09, 0.23] },
    { u: 0.70, zs: [-0.22, -0.07, 0.08, 0.22] },
    { u: 0.83, zs: [-0.12, 0.02, 0.14] }
  ];
  const coilMeshes = [];
  for (const row of coilRows) {
    const x = xAt(row.u);
    const cz = footCenterZ(row.u);
    const spY = toeSpringY(row.u) * 0.95;
    for (const zo of row.zs) {
      const m = new THREE.Mesh(coilGeo, springMat);
      m.position.set(x, 0.015 + spY, cz + zo);
      m.castShadow = true;
      springsGroup.add(m);
      coilMeshes.push(m);
    }
  }
  springsGroup.userData.topPlate = topPlate;
  springsGroup.userData.coils = coilMeshes;

  // ---------------- 3. FOOTBED ----------------
  const fbShape = createFootprintShape(0.99, 0.99, 0.01);
  const fbGeo = makeHorizontalSlab(fbShape, 0.105, 0.018, 0.014, 4);
  bendToeSpring(fbGeo, 0.98);
  const fbMesh = new THREE.Mesh(fbGeo, footbedSideMat);
  fbMesh.castShadow = true;
  fbMesh.receiveShadow = true;
  footbedGroup.add(fbMesh);

  // Crisp dark piping stripe around flatbed mid (proud of bevel!)
  const fbStripeShape = createFootprintShape(1.008, 1.01, 0.0);
  const fbStripeGeo = makeHorizontalSlab(fbStripeShape, 0.022, 0.004, 0.004, 2);
  bendToeSpring(fbStripeGeo, 0.98);
  const fbStripe = new THREE.Mesh(fbStripeGeo, stripeMat);
  fbStripe.position.y = 0.044;
  footbedGroup.add(fbStripe);

  // Plush colored top cushion liner
  const fbTopShape = createFootprintShape(0.96, 0.95, 0.024);
  const fbTopGeo = makeHorizontalSlab(fbTopShape, 0.028, 0.012, 0.01, 3);
  bendToeSpring(fbTopGeo, 0.98);
  const fbTop = new THREE.Mesh(fbTopGeo, footbedTopMat);
  fbTop.position.y = 0.102;
  fbTop.receiveShadow = true;
  footbedGroup.add(fbTop);

  // ---------------- 4. SOCK LINER ----------------
  const sockGeo = buildLoftedShoeShell(prof, {
    scaleXZ: 0.92,
    heightScale: 0.92,
    heightOffset: prof.sockHeightOffset,
    ankleInset: 0.06,
    uStart: 0.04,
    uEnd: 0.965,
    uSegs: 26,
    vSegs: 18,
    bottomPinch: 0.96
  });
  const sockMesh = new THREE.Mesh(sockGeo, sockMat);
  sockMesh.castShadow = true;
  sockMesh.receiveShadow = true;
  sockGroup.add(sockMesh);

  // Soft cuff lip around top of sock liner
  const sockCuffPts = [];
  const sockIsHigh = prof.ankleH > 1.1;
  for (let i = 0; i <= 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    sockCuffPts.push(new THREE.Vector3(
      xAt(0.21) * 0.92 + Math.cos(a) * (sockIsHigh ? 0.34 : 0.38),
      (prof.ankleH + prof.sockHeightOffset) * 0.92 * 0.91 - Math.cos(a) * 0.04,
      footCenterZ(0.21) + Math.sin(a) * (sockIsHigh ? 0.21 : 0.22)
    ));
  }
  const sockCuff = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(sockCuffPts, true), 36, 0.032, 10, true),
    sockMat
  );
  sockGroup.add(sockCuff);

  // ---------------- 5. UPPER ----------------
  const upperGeo = buildLoftedShoeShell(prof, {
    scaleXZ: 1.0,
    heightScale: 1.0,
    heightOffset: 0.0,
    ankleInset: 0.02,
    uStart: 0.012,
    uEnd: 0.992,
    uSegs: 32,
    vSegs: 22,
    bottomPinch: 0.985
  });
  const upperMesh = new THREE.Mesh(upperGeo, upperMat);
  upperMesh.castShadow = true;
  upperMesh.receiveShadow = true;
  upperGroup.add(upperMesh);

  // Collar + opening mouth
  upperGroup.add(buildCollarAssembly(prof, collarMat, innerDarkMat));

  // Stitch details
  upperGroup.add(buildStitchLines(prof, stitchMat));

  // Laces & eyelets
  if (prof.hasLaces) {
    upperGroup.add(buildLacesAssembly(prof, eyeletMat, laceMat));
  }

  // Signature silhouette elements
  if (prof.hasStrap) {
    upperGroup.add(buildAnkleStrap(prof, collarMat, stripeMat));
  }
  if (prof.hasGusset) {
    upperGroup.add(buildChelseaDetails(prof, innerDarkMat, upperMat));
  }

  // Heel welt brand badge tab on back of midsole
  const tagGeo = new THREE.BoxGeometry(0.06, 0.09, 0.26);
  const tagMesh = new THREE.Mesh(tagGeo, new THREE.MeshStandardMaterial({
    color: new THREE.Color(config.accent),
    roughness: 0.45
  }));
  tagMesh.position.set(xAt(0.0) - 0.02, prof.soleH * 0.52, 0);
  soleGroup.add(tagMesh);

  // Base assembled Y offsets (tight, crisp nested stack sitting directly on y=0)
  const baseOffsets = {
    sole: 0.0,
    springs: prof.soleH - 0.12, // tucked inside sole recess when assembled
    footbed: prof.soleH - 0.04,
    sock: prof.soleH - 0.02,
    upper: prof.soleH - 0.03
  };

  // Exploded Y offsets matching the airy balanced museum stack from Screenshot 1!
  const explodedOffsets = {
    sole: 0.08,
    springs: 0.56,
    footbed: 0.96,
    sock: 1.38,
    upper: 2.34
  };

  // Slightly hide inner springs & sock inside upper when completely assembled
  const assembledScale = {
    sole: 1.0,
    springs: 0.01, // tucked invisible when closed (opens smoothly!)
    footbed: 0.94,
    sock: 0.93,
    upper: 1.0
  };

  // Tag every child mesh for easy raycast picking
  const layers = { upper: upperGroup, sock: sockGroup, footbed: footbedGroup, springs: springsGroup, sole: soleGroup };
  for (const [partId, grp] of Object.entries(layers)) {
    grp.traverse((obj) => {
      if (obj.isMesh) {
        obj.userData.partId = partId;
      }
    });
    grp.position.y = baseOffsets[partId];
    root.add(grp);
  }

  // Local 3D anchor points for live SVG leader lines
  const anchors = {
    upper: new THREE.Vector3(-0.34, prof.ankleH * 0.56, 0.28),
    sock: new THREE.Vector3(0.24, prof.ankleH * 0.34, 0.24),
    footbed: new THREE.Vector3(-0.62, 0.08, 0.32),
    springs: new THREE.Vector3(0.62, 0.09, 0.22),
    sole: new THREE.Vector3(-0.56, prof.soleH * 0.52, 0.36)
  };

  return {
    root,
    layers,
    anchors,
    baseOffsets,
    explodedOffsets,
    assembledScale,
    prof,
    config,
    dispose() {
      root.traverse((obj) => {
        if (obj.isMesh) {
          if (obj.geometry && !obj.geometry.userData?.shared) {
            obj.geometry.dispose();
          }
          const m = obj.material;
          if (m) {
            if (m.map && !m.map.userData?.cached) m.map.dispose();
            if (m.bumpMap && !m.bumpMap.userData?.cached) m.bumpMap.dispose();
            m.dispose();
          }
        }
      });
    }
  };
}
