import * as THREE from 'three';
import { createBoxLabelTexture } from './textures.js';

/**
 * Animated 3D folding white cardboard shoebox with colored edge trim (Screenshot 4: "BOXING IT UP").
 * setFold(t) where:
 *   t = 0.0 → completely flat unfolded dieline under the shoe
 *   t = 0.5 → side walls folded upright forming open shoebox
 *   t = 1.0 → lid closed neatly around the shoe, ready to fly into the bag!
 */
export function buildShoeBox(config, size = 8) {
  const L = 3.08; // length (X)
  const W = 1.60; // width (Z)
  const H = 1.52; // wall height (Y) — tall enough for high-top boots!
  const T = 0.044; // cardboard thickness

  const root = new THREE.Group();
  root.name = 'folding-shoebox';

  const outerMat = new THREE.MeshStandardMaterial({
    color: 0x1c2029,
    roughness: 0.5,
    metalness: 0.12,
    envMapIntensity: 0.45
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(config.accent),
    roughness: 0.38,
    metalness: 0.14,
    envMapIntensity: 0.45
  });
  const insideMat = new THREE.MeshStandardMaterial({
    color: 0x11141a,
    roughness: 0.85
  });

  // Base floor panel
  const baseGeo = new THREE.BoxGeometry(L, T, W);
  const base = new THREE.Mesh(baseGeo, outerMat);
  base.castShadow = true;
  base.receiveShadow = true;
  root.add(base);

  // Subtle colored border frame on base
  const gridFrame = new THREE.Mesh(new THREE.BoxGeometry(L + 0.02, T * 0.45, W + 0.02), trimMat);
  gridFrame.position.y = -T * 0.25;
  root.add(gridFrame);

  // --- Front Wall (hinged along +Z edge) ---
  const frontPivot = new THREE.Group();
  frontPivot.position.set(0, 0, W / 2);
  const frontPanel = new THREE.Mesh(new THREE.BoxGeometry(L, T, H), [trimMat, trimMat, outerMat, insideMat, trimMat, trimMat]);
  frontPanel.position.set(0, 0, H / 2);
  frontPanel.castShadow = true;
  frontPivot.add(frontPanel);
  root.add(frontPivot);

  // --- Back Wall (hinged along -Z edge) ---
  const backPivot = new THREE.Group();
  backPivot.position.set(0, 0, -W / 2);
  const backPanel = new THREE.Mesh(new THREE.BoxGeometry(L, T, H), [trimMat, trimMat, outerMat, insideMat, trimMat, trimMat]);
  backPanel.position.set(0, 0, -H / 2);
  backPanel.castShadow = true;
  backPivot.add(backPanel);

  // --- Top Lid attached to back wall's far edge ---
  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, 0, -H);
  const lidMatTop = new THREE.MeshStandardMaterial({
    map: createBoxLabelTexture(config.name, config.priceText, size, config.accent),
    roughness: 0.52
  });
  // When backPivot (+90°) + lidPivot (+90°) close = 180°, local -Y (index 3) faces UP outside!
  const lidPanel = new THREE.Mesh(new THREE.BoxGeometry(L + 0.04, T, W + 0.04), [trimMat, trimMat, insideMat, lidMatTop, trimMat, trimMat]);
  lidPanel.position.set(0, 0, -(W + 0.04) / 2);
  lidPanel.castShadow = true;
  lidPivot.add(lidPanel);

  // Little front lip tuck flap on the lid
  const lipPivot = new THREE.Group();
  lipPivot.position.set(0, 0, -(W + 0.04));
  const lip = new THREE.Mesh(new THREE.BoxGeometry(L + 0.04, T, 0.24), trimMat);
  lip.position.set(0, 0, -0.12);
  lipPivot.add(lip);
  lidPivot.add(lipPivot);

  backPivot.add(lidPivot);
  root.add(backPivot);

  // --- Left Wall (hinged along -X edge) ---
  const leftPivot = new THREE.Group();
  leftPivot.position.set(-L / 2, 0, 0);
  const leftPanel = new THREE.Mesh(new THREE.BoxGeometry(H, T, W), [trimMat, trimMat, outerMat, insideMat, trimMat, trimMat]);
  leftPanel.position.set(-H / 2, 0, 0);
  leftPanel.castShadow = true;
  leftPivot.add(leftPanel);
  root.add(leftPivot);

  // --- Right Wall (hinged along +X edge) ---
  const rightPivot = new THREE.Group();
  rightPivot.position.set(L / 2, 0, 0);
  const rightPanel = new THREE.Mesh(new THREE.BoxGeometry(H, T, W), [trimMat, trimMat, outerMat, insideMat, trimMat, trimMat]);
  rightPanel.position.set(H / 2, 0, 0);
  rightPanel.castShadow = true;
  rightPivot.add(rightPanel);
  root.add(rightPivot);

  // Crisp dark crease lines + inner rim frames visible when unfolding flat (Screenshot 4!)
  const creaseMat = new THREE.MeshBasicMaterial({ color: 0x7c776e });
  const cH1 = new THREE.Mesh(new THREE.BoxGeometry(L, 0.01, 0.022), creaseMat);
  cH1.position.set(0, T / 2 + 0.006, W / 2);
  root.add(cH1);
  const cH2 = cH1.clone();
  cH2.position.z = -W / 2;
  root.add(cH2);
  const cV1 = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.01, W), creaseMat);
  cV1.position.set(L / 2, T / 2 + 0.006, 0);
  root.add(cV1);
  const cV2 = cV1.clone();
  cV2.position.x = -L / 2;
  root.add(cV2);

  function setFold(t) {
    const k = Math.max(0, Math.min(1, t));
    // Walls fold up from 0 -> 0.50
    const wallT = Math.min(1, k / 0.50);
    const wEase = 1 - Math.pow(1 - wallT, 3);
    const wallAngle = wEase * (Math.PI / 2);

    frontPivot.rotation.x = -wallAngle;
    backPivot.rotation.x = wallAngle;
    leftPivot.rotation.z = -wallAngle;
    rightPivot.rotation.z = wallAngle;

    // Lid folds forward & shuts over top from 0.50 -> 0.90
    const lidT = Math.max(0, Math.min(1, (k - 0.50) / 0.40));
    const lEase = 1 - Math.pow(1 - lidT, 3);
    lidPivot.rotation.x = lEase * (Math.PI / 2);

    // Front lip tucks down at 0.80 -> 1.0
    const lipT = Math.max(0, Math.min(1, (k - 0.80) / 0.20));
    lipPivot.rotation.x = lipT * (Math.PI / 2);
  }

  function updateLabel(newConfig, newSize) {
    const mats = lidPanel.material;
    if (Array.isArray(mats) && mats[3]) {
      if (mats[3].map && !mats[3].map.userData?.cached) mats[3].map.dispose();
      mats[3].map = createBoxLabelTexture(newConfig.name, newConfig.priceText, newSize, newConfig.accent);
      mats[3].needsUpdate = true;
    }
    trimMat.color.set(newConfig.accent);
  }

  setFold(0);

  return {
    root,
    setFold,
    updateLabel,
    dispose() {
      root.traverse((obj) => {
        if (obj.isMesh) {
          obj.geometry?.dispose();
          const ms = Array.isArray(obj.material) ? obj.material : [obj.material];
          ms.forEach((m) => {
            if (m?.map && !m.map.userData?.cached) m.map.dispose();
            m?.dispose();
          });
        }
      });
    }
  };
}
