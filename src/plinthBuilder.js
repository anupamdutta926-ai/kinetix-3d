import * as THREE from 'three';
import { createPlinthRimTexture } from './textures.js';

/**
 * Builds the iconic circular display turntable pedestal matching the screenshots:
 * - Wide flat ribbed colored outer flange disc (crimson for Cardinal, blue for Jackdaw, etc.)
 * - Crisp white inner cylinder drum wrapped with repeating text: "CARDINAL  ₹15,999"
 */
export function buildPlinth(config, opts = {}) {
  const outerR = opts.outerR ?? 2.38;
  const innerR = opts.innerR ?? 1.48;
  const outerH = opts.outerH ?? 0.075;
  const innerH = opts.innerH ?? 0.17;
  const notchCount = 72;

  const group = new THREE.Group();
  group.name = `plinth-${config.id}`;

  // Accent outer flange disc — rich saturated studio enamel finish
  const rimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(config.plinthRim),
    roughness: 0.48,
    metalness: 0.04,
    envMapIntensity: 0.28
  });

  const outerGeo = new THREE.CylinderGeometry(outerR, outerR + 0.04, outerH, 72);
  const outerDisc = new THREE.Mesh(outerGeo, rimMat);
  outerDisc.position.y = outerH / 2;
  outerDisc.receiveShadow = true;
  outerDisc.castShadow = true;
  group.add(outerDisc);

  // Subtle ribbed radial bevel ring around the outer flange (gives that machined turntable feel!)
  const ribGeo = new THREE.BoxGeometry(0.11, 0.012, 0.025);
  const ribMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(config.accentDark),
    roughness: 0.5
  });
  const ribs = new THREE.InstancedMesh(ribGeo, ribMat, notchCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < notchCount; i++) {
    const a = (i / notchCount) * Math.PI * 2;
    const r = outerR - 0.12;
    dummy.position.set(Math.cos(a) * r, outerH + 0.004, Math.sin(a) * r);
    dummy.rotation.set(0, -a, 0);
    dummy.updateMatrix();
    ribs.setMatrixAt(i, dummy.matrix);
  }
  ribs.instanceMatrix.needsUpdate = true;
  group.add(ribs);

  // Thin crisp outer white ring groove
  const ringGeo = new THREE.RingGeometry(outerR - 0.24, outerR - 0.215, 72);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.24,
    roughness: 0.6
  });
  const ringMesh = new THREE.Mesh(ringGeo, ringMat);
  ringMesh.position.y = outerH + 0.005;
  group.add(ringMesh);

  // Inner white cylindrical pedestal wrapped with shoe name + price text
  const rimTex = createPlinthRimTexture(config.name, config.priceText, config.accent);
  const sideMat = new THREE.MeshStandardMaterial({
    map: rimTex,
    roughness: 0.34,
    metalness: 0.18
  });
  const topMat = new THREE.MeshStandardMaterial({
    color: 0x1c2029,
    roughness: 0.42,
    metalness: 0.15
  });

  const drumGeo = new THREE.CylinderGeometry(innerR, innerR, innerH, 64, 1, false);
  const drum = new THREE.Mesh(drumGeo, [sideMat, topMat, topMat]);
  drum.position.y = outerH + innerH / 2 - 0.005;
  drum.receiveShadow = true;
  drum.castShadow = true;
  group.add(drum);

  // Top center slight gloss disc ring
  const topLineGeo = new THREE.RingGeometry(innerR - 0.07, innerR - 0.055, 64);
  topLineGeo.rotateX(-Math.PI / 2);
  const topLine = new THREE.Mesh(topLineGeo, new THREE.MeshStandardMaterial({
    color: new THREE.Color(config.accent),
    emissive: new THREE.Color(config.accent),
    emissiveIntensity: 0.65,
    transparent: true,
    opacity: 0.72
  }));
  topLine.position.y = outerH + innerH - 0.002;
  group.add(topLine);

  const surfaceY = outerH + innerH - 0.005;

  return {
    group,
    surfaceY,
    dispose() {
      group.traverse((obj) => {
        if (obj.isMesh || obj.isInstancedMesh) {
          obj.geometry?.dispose();
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach((m) => {
            if (m?.map && !m.map.userData?.cached) m.map.dispose();
            m?.dispose();
          });
        }
      });
    }
  };
}
