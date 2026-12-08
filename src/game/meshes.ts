import * as THREE from 'three';
import { MAPS } from './catalog';
import { sampleTrackAt } from './logic';
import { createAiBackTexture, createRiderBackTexture } from './riderIdentity';
import { BikeSpec, MapConfig, RiderIdentity, TrackData } from './types';

export interface BikeRig {
  group: THREE.Group;
  bodyPivot: THREE.Group;
  frontWheel: THREE.Group;
  rearWheel: THREE.Group;
  nitroFlameLeft: THREE.Mesh;
  nitroFlameRight: THREE.Mesh;
  brakeLightMat: THREE.MeshStandardMaterial;
  riderSuitMat?: THREE.MeshStandardMaterial;
  riderJerseyMat?: THREE.MeshStandardMaterial;
  riderJerseyMaxAniso?: number;
}

export function disposeObjectTree(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) geometries.add(mesh.geometry);
    if (mesh.material) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        materials.add(m);
        const std = m as THREE.MeshStandardMaterial;
        if (std.map) textures.add(std.map);
        if (std.bumpMap) textures.add(std.bumpMap);
        if (std.roughnessMap) textures.add(std.roughnessMap);
      }
    }
  });

  geometries.forEach((g) => g.dispose());
  materials.forEach((m) => m.dispose());
  textures.forEach((t) => t.dispose());
}

export function createAsphaltTexture(
  roadColor: string,
  maxAnisotropy: number
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = roadColor;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle asphalt grain
  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 30 + Math.floor(Math.random() * 55);
    ctx.fillStyle = `rgba(${v},${v},${v + 5},0.22)`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Outer solid edge lines
  ctx.fillStyle = 'rgba(248, 250, 252, 0.85)';
  ctx.fillRect(18, 0, 12, 512);
  ctx.fillRect(482, 0, 12, 512);

  // Dashed lane dividers (3 lanes)
  ctx.fillStyle = 'rgba(250, 204, 21, 0.82)';
  for (let y = 0; y < 512; y += 128) {
    ctx.fillRect(172, y + 18, 8, 72);
    ctx.fillRect(332, y + 18, 8, 72);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = maxAnisotropy;

  // Matching bump canvas
  const bCanvas = document.createElement('canvas');
  bCanvas.width = 256;
  bCanvas.height = 256;
  const bCtx = bCanvas.getContext('2d')!;
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3000; i++) {
    const g = 95 + Math.floor(Math.random() * 65);
    bCtx.fillStyle = `rgb(${g},${g},${g})`;
    bCtx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = maxAnisotropy;

  return { map, bumpMap };
}

export function createCurbTexture(
  colorA: string,
  colorB: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = colorA;
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = colorB;
  ctx.fillRect(0, 128, 128, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createGroundTexture(
  baseColor: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 1600; i++) {
    const shade = Math.random() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.07)';
    ctx.fillStyle = shade;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 4, 4);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(45, 45);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createCheckeredTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const size = 16;
  for (let y = 0; y < 64; y += size) {
    for (let x = 0; x < 256; x += size) {
      ctx.fillStyle = (x / size + y / size) % 2 === 0 ? '#0f172a' : '#f8fafc';
      ctx.fillRect(x, y, size, size);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
  grad.addColorStop(0, 'rgba(5, 8, 15, 0.72)');
  grad.addColorStop(0.55, 'rgba(5, 8, 15, 0.35)');
  grad.addColorStop(1, 'rgba(5, 8, 15, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWheel(rimColor: string): THREE.Group {
  const wheelGroup = new THREE.Group();
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x16191f,
    roughness: 0.88,
    metalness: 0.05,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(rimColor),
    roughness: 0.25,
    metalness: 0.85,
  });
  const rotorMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.22,
    metalness: 0.9,
  });

  const tire = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.1, 12, 22), tireMat);
  tire.rotation.y = Math.PI / 2;
  tire.castShadow = true;
  wheelGroup.add(tire);

  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.12, 14), rimMat);
  hub.rotation.z = Math.PI / 2;
  wheelGroup.add(hub);

  const rotor = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.16, 12), rotorMat);
  rotor.rotation.z = Math.PI / 2;
  wheelGroup.add(rotor);

  return wheelGroup;
}

export function applyRiderIdentityToRig(
  rig: BikeRig,
  identity: RiderIdentity
): void {
  if (rig.riderSuitMat) {
    rig.riderSuitMat.color.set(identity.jerseyColor);
  }
  if (rig.riderJerseyMat) {
    const prevMap = rig.riderJerseyMat.map;
    rig.riderJerseyMat.map = createRiderBackTexture(
      identity,
      rig.riderJerseyMaxAniso ?? 4
    );
    rig.riderJerseyMat.needsUpdate = true;
    if (prevMap) {
      prevMap.dispose();
    }
  }
}

/**
 * Builds a composite 12-part 3D sport motorcycle + leaning rider grounded at y = 0.
 * Forward direction is -Z.
 */
export function createMotorcycleRig(
  spec: Pick<BikeSpec, 'primaryColor' | 'accentColor' | 'rimColor' | 'frameStyle'>,
  shadowTex: THREE.Texture,
  withRider = true,
  riderIdentity?: RiderIdentity,
  maxAnisotropy = 4
): BikeRig {
  const group = new THREE.Group();
  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);

  // Ground contact shadow disc
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  const shadowDisc = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 2.7), shadowMat);
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.025;
  group.add(shadowDisc);

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(spec.primaryColor),
    roughness: 0.22,
    metalness: 0.45,
    clearcoat: 0.85,
    clearcoatRoughness: 0.12,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(spec.accentColor),
    roughness: 0.35,
    metalness: 0.3,
  });
  const chassisMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.65,
    metalness: 0.55,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.18,
    metalness: 0.92,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.1,
    metalness: 0.85,
    transparent: true,
    opacity: 0.78,
  });
  const brakeLightMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 0.9,
    roughness: 0.25,
  });

  // Wheels positioned so tires touch y = 0 (radius ~0.36)
  const frontWheel = createWheel(spec.rimColor);
  frontWheel.position.set(0, 0.37, -0.78);
  bodyPivot.add(frontWheel);

  const rearWheel = createWheel(spec.rimColor);
  rearWheel.position.set(0, 0.37, 0.76);
  bodyPivot.add(rearWheel);

  // Engine & frame block
  const engineBlock = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.38, 0.68), chassisMat);
  engineBlock.position.set(0, 0.52, -0.02);
  engineBlock.castShadow = true;
  bodyPivot.add(engineBlock);

  // Rear swingarm connecting chassis to rear axle
  const swingarm = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.1, 0.72), chassisMat);
  swingarm.position.set(0, 0.4, 0.42);
  bodyPivot.add(swingarm);

  // Sculpted aerodynamic front nose cowling (tapers toward -Z headlight)
  const noseShape = new THREE.Shape();
  noseShape.moveTo(-0.32, 0.54);
  noseShape.lineTo(0.32, 0.54);
  noseShape.lineTo(0.22, 0.94);
  noseShape.lineTo(-0.22, 0.94);
  noseShape.closePath();
  const noseGeo = new THREE.ExtrudeGeometry(noseShape, {
    depth: 0.48,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.03,
    bevelSegments: 2,
  });
  noseGeo.center();
  const noseFairing = new THREE.Mesh(noseGeo, paintMat);
  noseFairing.position.set(0, 0.76, -0.52);
  noseFairing.rotation.x = 0.28;
  noseFairing.castShadow = true;
  bodyPivot.add(noseFairing);

  // Slim side fairing blades
  const sideBladeGeo = new THREE.BoxGeometry(0.06, 0.34, 0.72);
  const leftBlade = new THREE.Mesh(sideBladeGeo, paintMat);
  leftBlade.position.set(-0.22, 0.64, -0.22);
  leftBlade.rotation.y = -0.08;
  bodyPivot.add(leftBlade);

  const rightBlade = new THREE.Mesh(sideBladeGeo, paintMat);
  rightBlade.position.set(0.22, 0.64, -0.22);
  rightBlade.rotation.y = 0.08;
  bodyPivot.add(rightBlade);

  // Sculpted fuel tank
  const tankGeo = new THREE.CapsuleGeometry(0.21, 0.34, 6, 12);
  tankGeo.rotateX(Math.PI / 2 - 0.14);
  const tankMesh = new THREE.Mesh(tankGeo, paintMat);
  tankMesh.scale.set(1.05, 0.82, 1.0);
  tankMesh.position.set(0, 0.88, -0.14);
  tankMesh.castShadow = true;
  bodyPivot.add(tankMesh);

  // Recessed black racing saddle
  const seatMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.3, 0.1, 0.46),
    new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.9, metalness: 0.05 })
  );
  seatMesh.position.set(0, 0.81, 0.24);
  seatMesh.rotation.x = -0.08;
  bodyPivot.add(seatMesh);

  // Upswept sharp tail cowl
  const tailGeo = new THREE.BoxGeometry(0.32, 0.14, 0.54);
  const tailCowl = new THREE.Mesh(tailGeo, paintMat);
  tailCowl.position.set(0, 0.9, 0.62);
  tailCowl.rotation.x = -0.26;
  tailCowl.castShadow = true;
  bodyPivot.add(tailCowl);

  // Accent racing stripe on tank & tail
  const stripeGeo = new THREE.BoxGeometry(0.1, 0.04, 0.44);
  const tankStripe = new THREE.Mesh(stripeGeo, accentMat);
  tankStripe.position.set(0, 1.02, -0.14);
  bodyPivot.add(tankStripe);

  // Sport aero winglets on GP / Hyper / Super bikes
  if (spec.frameStyle === 'gp' || spec.frameStyle === 'hyper' || spec.frameStyle === 'super') {
    const wingGeo = new THREE.BoxGeometry(0.76, 0.04, 0.2);
    const wing = new THREE.Mesh(wingGeo, accentMat);
    wing.position.set(0, 0.74, -0.62);
    bodyPivot.add(wing);
  }

  // Front forks + handlebars
  const forkGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.68, 8);
  const leftFork = new THREE.Mesh(forkGeo, chromeMat);
  leftFork.position.set(-0.14, 0.68, -0.62);
  leftFork.rotation.x = 0.42;
  bodyPivot.add(leftFork);

  const rightFork = new THREE.Mesh(forkGeo, chromeMat);
  rightFork.position.set(0.14, 0.68, -0.62);
  rightFork.rotation.x = 0.42;
  bodyPivot.add(rightFork);

  const handlebar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.76, 8), chassisMat);
  handlebar.rotation.z = Math.PI / 2;
  handlebar.position.set(0, 0.98, -0.46);
  bodyPivot.add(handlebar);

  // Windscreen + Headlight
  const windscreen = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.24, 0.26), visorMat);
  windscreen.position.set(0, 1.04, -0.62);
  windscreen.rotation.x = 0.58;
  bodyPivot.add(windscreen);

  const headlight = new THREE.Mesh(
    new THREE.BoxGeometry(0.26, 0.1, 0.08),
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xe0f2fe,
      emissiveIntensity: 1.5,
    })
  );
  headlight.position.set(0, 0.78, -0.88);
  bodyPivot.add(headlight);

  // Tail cowl + brake light
  const tailLight = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.09, 0.08), brakeLightMat);
  tailLight.position.set(0, 0.86, 0.88);
  bodyPivot.add(tailLight);

  // Twin chrome exhausts
  const exhaustGeo = new THREE.CylinderGeometry(0.055, 0.045, 0.68, 10);
  const leftExhaust = new THREE.Mesh(exhaustGeo, chromeMat);
  leftExhaust.rotation.x = Math.PI / 2 - 0.16;
  leftExhaust.position.set(-0.22, 0.48, 0.68);
  bodyPivot.add(leftExhaust);

  const rightExhaust = new THREE.Mesh(exhaustGeo, chromeMat);
  rightExhaust.rotation.x = Math.PI / 2 - 0.16;
  rightExhaust.position.set(0.22, 0.48, 0.68);
  bodyPivot.add(rightExhaust);

  // Nitro flame cones
  const flameGeo = new THREE.ConeGeometry(0.11, 0.75, 10);
  flameGeo.rotateX(Math.PI / 2);
  flameGeo.translate(0, 0, 0.38);
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.9,
  });
  const nitroFlameLeft = new THREE.Mesh(flameGeo, flameMat);
  nitroFlameLeft.position.set(-0.22, 0.52, 1.02);
  nitroFlameLeft.visible = false;
  bodyPivot.add(nitroFlameLeft);

  const nitroFlameRight = new THREE.Mesh(flameGeo, flameMat);
  nitroFlameRight.position.set(0.22, 0.52, 1.02);
  nitroFlameRight.visible = false;
  bodyPivot.add(nitroFlameRight);

  // Rider figure (tucked racing posture)
  let riderSuitMat: THREE.MeshStandardMaterial | undefined;
  let riderJerseyMat: THREE.MeshStandardMaterial | undefined;

  if (withRider) {
    const suitBaseColor = riderIdentity
      ? new THREE.Color(riderIdentity.jerseyColor)
      : new THREE.Color(spec.primaryColor).lerp(new THREE.Color('#0f172a'), 0.25);

    riderSuitMat = new THREE.MeshStandardMaterial({
      color: suitBaseColor,
      roughness: 0.62,
      metalness: 0.15,
    });
    const helmetMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(spec.accentColor),
      roughness: 0.15,
      metalness: 0.35,
      clearcoat: 1.0,
    });

    const riderGroup = new THREE.Group();
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.185, 0.38, 6, 12), riderSuitMat);
    torso.position.set(0, 1.15, 0.06);
    // Negative X rotation leans shoulders forward (-Z) and points dorsal back (+Z/+Y) toward chase camera
    torso.rotation.x = -0.68;
    torso.castShadow = true;
    riderGroup.add(torso);

    // Curved back racing jersey plate wrapped tightly around dorsal torso
    const backTexture = riderIdentity
      ? createRiderBackTexture(riderIdentity, maxAnisotropy)
      : createAiBackTexture(spec.primaryColor, spec.accentColor, maxAnisotropy);

    riderJerseyMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: backTexture,
      roughness: 0.9,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const backPlateGeo = new THREE.CylinderGeometry(
      0.199,
      0.193,
      0.41,
      20,
      1,
      true,
      -0.94,
      1.88
    );
    const backPlate = new THREE.Mesh(backPlateGeo, riderJerseyMat);
    backPlate.position.set(0, 0.01, 0);
    torso.add(backPlate);

    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 12), helmetMat);
    helmet.position.set(0, 1.42, -0.18);
    helmet.castShadow = true;
    riderGroup.add(helmet);

    const helmetVisor = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.11, 0.14), visorMat);
    helmetVisor.position.set(0, 1.41, -0.3);
    riderGroup.add(helmetVisor);

    const legGeo = new THREE.CapsuleGeometry(0.085, 0.34, 4, 8);
    const leftLeg = new THREE.Mesh(legGeo, riderSuitMat);
    leftLeg.position.set(-0.23, 0.72, 0.14);
    leftLeg.rotation.x = -0.55;
    leftLeg.rotation.z = 0.18;
    riderGroup.add(leftLeg);

    const rightLeg = new THREE.Mesh(legGeo, riderSuitMat);
    rightLeg.position.set(0.23, 0.72, 0.14);
    rightLeg.rotation.x = -0.55;
    rightLeg.rotation.z = -0.18;
    riderGroup.add(rightLeg);

    const armGeo = new THREE.CapsuleGeometry(0.065, 0.34, 4, 8);
    const leftArm = new THREE.Mesh(armGeo, riderSuitMat);
    leftArm.position.set(-0.26, 1.12, -0.22);
    leftArm.rotation.x = 1.05;
    leftArm.rotation.z = -0.18;
    riderGroup.add(leftArm);

    const rightArm = new THREE.Mesh(armGeo, riderSuitMat);
    rightArm.position.set(0.26, 1.12, -0.22);
    rightArm.rotation.x = 1.05;
    rightArm.rotation.z = 0.18;
    riderGroup.add(rightArm);

    bodyPivot.add(riderGroup);
  }

  return {
    group,
    bodyPivot,
    frontWheel,
    rearWheel,
    nitroFlameLeft,
    nitroFlameRight,
    brakeLightMat,
    riderSuitMat,
    riderJerseyMat,
    riderJerseyMaxAniso: maxAnisotropy,
  };
}

export function createTrafficCar(colorHex: string, shadowTex: THREE.Texture): THREE.Group {
  const car = new THREE.Group();

  const shadowDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(2.5, 4.7),
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.02;
  car.add(shadowDisc);

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(colorHex),
    roughness: 0.28,
    metalness: 0.4,
    clearcoat: 0.75,
  });
  const cabinMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.12,
    metalness: 0.7,
  });
  const wheelMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.85,
  });

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.72, 4.1), bodyMat);
  chassis.position.y = 0.62;
  chassis.castShadow = true;
  car.add(chassis);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.56, 2.05), cabinMat);
  cabin.position.set(0, 1.24, 0.15);
  cabin.castShadow = true;
  car.add(cabin);

  const tailLights = new THREE.Mesh(
    new THREE.BoxGeometry(1.7, 0.16, 0.08),
    new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xdc2626,
      emissiveIntensity: 1.1,
    })
  );
  tailLights.position.set(0, 0.72, 2.06);
  car.add(tailLights);

  const wGeo = new THREE.CylinderGeometry(0.35, 0.35, 0.24, 12);
  wGeo.rotateZ(Math.PI / 2);
  const wheelOffsets: Array<[number, number]> = [
    [-0.95, -1.25],
    [0.95, -1.25],
    [-0.95, 1.25],
    [0.95, 1.25],
  ];
  for (const [wx, wz] of wheelOffsets) {
    const w = new THREE.Mesh(wGeo, wheelMat);
    w.position.set(wx, 0.35, wz);
    car.add(w);
  }

  return car;
}

/**
 * Builds the continuous seamless spline road, racing curbs, guardrails,
 * finish gantry, checkpoints, directional turn chevrons, and map scenery.
 */
export function buildTrackEnvironment(
  track: TrackData,
  mapCfg: MapConfig,
  maxAnisotropy: number,
  isLowQuality: boolean
): THREE.Group {
  const root = new THREE.Group();
  const pts = track.points;
  const n = pts.length;
  const halfW = track.roadWidth * 0.5;
  const curbW = 0.85;

  // 1. Road Ribbon Geometry + Curb Ribbons + Guardrails (zero gaps!)
  const roadPos: number[] = [];
  const roadUv: number[] = [];
  const roadIdx: number[] = [];

  const curbPos: number[] = [];
  const curbUv: number[] = [];
  const curbIdx: number[] = [];

  const railPos: number[] = [];
  const railIdx: number[] = [];

  const icePos: number[] = [];
  const iceIdx: number[] = [];

  const loopCount = n + 1;
  for (let i = 0; i < loopCount; i++) {
    const p = pts[i % n];
    const sDist = i === n ? track.totalLength : p.s;
    const vCoord = sDist / 14;

    // Road left & right vertices
    roadPos.push(
      p.x - p.rx * halfW,
      p.y,
      p.z - p.rz * halfW,
      p.x + p.rx * halfW,
      p.y,
      p.z + p.rz * halfW
    );
    roadUv.push(0, vCoord, 1, vCoord);

    // Left curb & Right curb (4 verts per slice)
    const cIn = halfW;
    const cOut = halfW + curbW;
    curbPos.push(
      p.x - p.rx * cOut,
      p.y + 0.04,
      p.z - p.rz * cOut,
      p.x - p.rx * cIn,
      p.y + 0.04,
      p.z - p.rz * cIn,
      p.x + p.rx * cIn,
      p.y + 0.04,
      p.z + p.rz * cIn,
      p.x + p.rx * cOut,
      p.y + 0.04,
      p.z + p.rz * cOut
    );
    curbUv.push(0, vCoord * 2, 1, vCoord * 2, 0, vCoord * 2, 1, vCoord * 2);

    // Guardrail walls outside curbs
    const rDist = halfW + 1.85;
    railPos.push(
      p.x - p.rx * rDist,
      p.y,
      p.z - p.rz * rDist,
      p.x - p.rx * rDist,
      p.y + 0.82,
      p.z - p.rz * rDist,
      p.x + p.rx * rDist,
      p.y,
      p.z + p.rz * rDist,
      p.x + p.rx * rDist,
      p.y + 0.82,
      p.z + p.rz * rDist
    );

    if (i < n) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      roadIdx.push(a, b, c, b, d, c);

      const ca = i * 4;
      curbIdx.push(ca, ca + 1, ca + 4, ca + 1, ca + 5, ca + 4);
      curbIdx.push(ca + 2, ca + 3, ca + 6, ca + 3, ca + 7, ca + 6);

      const ra = i * 4;
      railIdx.push(ra, ra + 4, ra + 1, ra + 1, ra + 4, ra + 5);
      railIdx.push(ra + 2, ra + 3, ra + 6, ra + 3, ra + 7, ra + 6);

      if (p.isIcy && pts[(i + 1) % n].isIcy) {
        const nextP = pts[(i + 1) % n];
        const base = icePos.length / 3;
        const iw = halfW * 0.72;
        icePos.push(
          p.x - p.rx * iw,
          p.y + 0.025,
          p.z - p.rz * iw,
          p.x + p.rx * iw,
          p.y + 0.025,
          p.z + p.rz * iw,
          nextP.x - nextP.rx * iw,
          nextP.y + 0.025,
          nextP.z - nextP.rz * iw,
          nextP.x + nextP.rx * iw,
          nextP.y + 0.025,
          nextP.z + nextP.rz * iw
        );
        iceIdx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
      }
    }
  }

  const roadGeo = new THREE.BufferGeometry();
  roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(roadPos, 3));
  roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(roadUv, 2));
  roadGeo.setIndex(roadIdx);
  roadGeo.computeVertexNormals();

  const { map: roadMap, bumpMap: roadBump } = createAsphaltTexture(
    mapCfg.roadColor,
    maxAnisotropy
  );
  const roadMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: roadMap,
    bumpMap: roadBump,
    bumpScale: 0.06,
    roughness: 0.78,
    metalness: 0.08,
  });
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.receiveShadow = true;
  root.add(roadMesh);

  // Curbs
  const curbGeo = new THREE.BufferGeometry();
  curbGeo.setAttribute('position', new THREE.Float32BufferAttribute(curbPos, 3));
  curbGeo.setAttribute('uv', new THREE.Float32BufferAttribute(curbUv, 2));
  curbGeo.setIndex(curbIdx);
  curbGeo.computeVertexNormals();
  const curbTex = createCurbTexture(mapCfg.curbColorA, mapCfg.curbColorB, maxAnisotropy);
  const curbMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: curbTex,
    roughness: 0.65,
    metalness: 0.05,
  });
  const curbMesh = new THREE.Mesh(curbGeo, curbMat);
  curbMesh.receiveShadow = true;
  root.add(curbMesh);

  // Guardrails
  const railGeo = new THREE.BufferGeometry();
  railGeo.setAttribute('position', new THREE.Float32BufferAttribute(railPos, 3));
  railGeo.setIndex(railIdx);
  railGeo.computeVertexNormals();
  const railMat = new THREE.MeshStandardMaterial({
    color: mapCfg.id === 'forest' ? 0x78350f : 0x94a3b8,
    roughness: 0.45,
    metalness: mapCfg.id === 'forest' ? 0.05 : 0.65,
    side: THREE.DoubleSide,
  });
  const railMesh = new THREE.Mesh(railGeo, railMat);
  root.add(railMesh);

  // Icy road patches (Snow Mountain)
  if (icePos.length > 0) {
    const iceGeo = new THREE.BufferGeometry();
    iceGeo.setAttribute('position', new THREE.Float32BufferAttribute(icePos, 3));
    iceGeo.setIndex(iceIdx);
    iceGeo.computeVertexNormals();
    const iceMat = new THREE.MeshPhysicalMaterial({
      color: 0xbae6fd,
      roughness: 0.08,
      metalness: 0.15,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.72,
    });
    root.add(new THREE.Mesh(iceGeo, iceMat));
  }

  // 2. Ground terrain extending far to horizon (offset -0.22 below road start y=0)
  const groundTex = createGroundTexture(mapCfg.groundColor, maxAnisotropy);
  const groundMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: groundTex,
    roughness: 0.94,
    metalness: 0.02,
  });
  const groundPlane = new THREE.Mesh(new THREE.PlaneGeometry(1800, 1800), groundMat);
  groundPlane.rotation.x = -Math.PI / 2;
  groundPlane.position.set(120, -0.35, -60);
  groundPlane.receiveShadow = true;
  root.add(groundPlane);

  // 3. Start / Finish Gantry Arch + Checkered Line
  const startPt = sampleTrackAt(track, 0);
  const gantry = new THREE.Group();
  gantry.position.set(startPt.x, startPt.y, startPt.z);
  gantry.rotation.y = Math.atan2(-startPt.tx, -startPt.tz);

  const pillarMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.4,
    metalness: 0.7,
  });
  const bannerMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: createCheckeredTexture(maxAnisotropy),
    roughness: 0.4,
  });

  const pillarGeo = new THREE.BoxGeometry(0.9, 6.2, 0.9);
  const leftPillar = new THREE.Mesh(pillarGeo, pillarMat);
  leftPillar.position.set(-(halfW + 1.2), 3.1, 0);
  leftPillar.castShadow = true;
  gantry.add(leftPillar);

  const rightPillar = new THREE.Mesh(pillarGeo, pillarMat);
  rightPillar.position.set(halfW + 1.2, 3.1, 0);
  rightPillar.castShadow = true;
  gantry.add(rightPillar);

  const crossbar = new THREE.Mesh(
    new THREE.BoxGeometry(track.roadWidth + 3.2, 1.5, 1.1),
    bannerMat
  );
  crossbar.position.set(0, 5.7, 0);
  gantry.add(crossbar);

  const startStripe = new THREE.Mesh(
    new THREE.PlaneGeometry(track.roadWidth, 2.2),
    bannerMat
  );
  startStripe.rotation.x = -Math.PI / 2;
  startStripe.position.y = 0.03;
  gantry.add(startStripe);

  root.add(gantry);

  // 4. Checkpoint Arches
  const cpMat = new THREE.MeshStandardMaterial({
    color: 0x06b6d4,
    emissive: 0x0891b2,
    emissiveIntensity: 0.65,
    roughness: 0.3,
  });
  for (const cpS of track.checkpoints) {
    const cp = sampleTrackAt(track, cpS);
    const arch = new THREE.Group();
    arch.position.set(cp.x, cp.y, cp.z);
    arch.rotation.y = Math.atan2(-cp.tx, -cp.tz);
    const postGeo = new THREE.CylinderGeometry(0.18, 0.22, 4.8, 8);
    const lp = new THREE.Mesh(postGeo, cpMat);
    lp.position.set(-(halfW + 0.8), 2.4, 0);
    arch.add(lp);
    const rp = new THREE.Mesh(postGeo, cpMat);
    rp.position.set(halfW + 0.8, 2.4, 0);
    arch.add(rp);
    const top = new THREE.Mesh(new THREE.BoxGeometry(track.roadWidth + 2, 0.32, 0.32), cpMat);
    top.position.set(0, 4.7, 0);
    arch.add(top);
    root.add(arch);
  }

  // 5. Directional Turn Chevrons on Sharp Curves
  const chevronMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xca8a04,
    emissiveIntensity: 0.65,
    roughness: 0.35,
  });
  const chevronGeo = new THREE.BoxGeometry(1.4, 1.1, 0.18);
  for (let i = 0; i < n; i += 6) {
    const p = pts[i];
    if (Math.abs(p.curvature) > 0.022) {
      const side = p.curvature > 0 ? -1 : 1;
      const signBoard = new THREE.Mesh(chevronGeo, chevronMat);
      signBoard.position.set(
        p.x + p.rx * side * (halfW + 2.4),
        p.y + 1.5,
        p.z + p.rz * side * (halfW + 2.4)
      );
      signBoard.rotation.y = Math.atan2(-p.tx, -p.tz);
      root.add(signBoard);
    }
  }

  // 6. Map-Specific 3D Scenery (InstancedMesh for mobile 60 FPS!)
  buildMapScenery(root, track, mapCfg, isLowQuality);

  return root;
}

function buildMapScenery(
  root: THREE.Group,
  track: TrackData,
  mapCfg: MapConfig,
  isLowQuality: boolean
): void {
  const pts = track.points;
  const n = pts.length;
  const halfW = track.roadWidth * 0.5;
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  const stride = isLowQuality ? 8 : 5;

  // Helper to check distance to nearest road centerline so props never clip onto asphalt
  const isClearOfRoad = (x: number, z: number, minClearance: number): boolean => {
    for (let i = 0; i < n; i += 3) {
      const dx = x - pts[i].x;
      const dz = z - pts[i].z;
      if (dx * dx + dz * dz < minClearance * minClearance) return false;
    }
    return true;
  };

  if (mapCfg.id === 'city') {
    // Skyscrapers with procedural glass facade windows + Streetlights
    const winCanvas = document.createElement('canvas');
    winCanvas.width = 128;
    winCanvas.height = 256;
    const wCtx = winCanvas.getContext('2d')!;
    wCtx.fillStyle = '#cbd5e1';
    wCtx.fillRect(0, 0, 128, 256);
    for (let y = 10; y < 246; y += 18) {
      for (let x = 10; x < 118; x += 20) {
        wCtx.fillStyle = (x + y) % 3 === 0 ? '#bae6fd' : '#64748b';
        wCtx.fillRect(x, y, 12, 11);
      }
    }
    const winTex = new THREE.CanvasTexture(winCanvas);
    winTex.colorSpace = THREE.SRGBColorSpace;
    winTex.wrapS = THREE.RepeatWrapping;
    winTex.wrapT = THREE.RepeatWrapping;
    winTex.repeat.set(2, 4);

    const bldgGeo = new THREE.BoxGeometry(1, 1, 1);
    const bldgMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: winTex,
      roughness: 0.32,
      metalness: 0.45,
    });
    const placements: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number; hex: number }> = [];
    const palette = [0x475569, 0x334155, 0x64748b, 0x1e293b, 0x3b82f6];
    for (let i = 0; i < n; i += stride) {
      const p = pts[i];
      for (const side of [-1, 1]) {
        const dist = halfW + 11 + ((i * 7) % 14);
        const x = p.x + p.rx * side * dist;
        const z = p.z + p.rz * side * dist;
        if (!isClearOfRoad(x, z, halfW + 6.5)) continue;
        const h = 18 + ((i * 13 + (side > 0 ? 7 : 3)) % 42);
        placements.push({
          x,
          y: h * 0.5 - 0.5,
          z,
          sx: 9 + (i % 5),
          sy: h,
          sz: 9 + ((i * 3) % 5),
          hex: palette[(i + (side > 0 ? 1 : 0)) % palette.length],
        });
      }
    }
    if (placements.length > 0) {
      const inst = new THREE.InstancedMesh(bldgGeo, bldgMat, placements.length);
      placements.forEach((b, idx) => {
        dummy.position.set(b.x, b.y, b.z);
        dummy.scale.set(b.sx, b.sy, b.sz);
        dummy.rotation.set(0, (idx % 4) * 0.3, 0);
        dummy.updateMatrix();
        inst.setMatrixAt(idx, dummy.matrix);
        inst.setColorAt(idx, color.setHex(b.hex));
      });
      inst.computeBoundingSphere();
      root.add(inst);
    }

    // Streetlight poles
    const poleGeo = new THREE.CylinderGeometry(0.12, 0.16, 6.2, 6);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.7, roughness: 0.3 });
    const poles: Array<{ x: number; y: number; z: number }> = [];
    for (let i = 0; i < n; i += 8) {
      const p = pts[i];
      const side = i % 16 === 0 ? 1 : -1;
      poles.push({
        x: p.x + p.rx * side * (halfW + 2.4),
        y: p.y + 3.1,
        z: p.z + p.rz * side * (halfW + 2.4),
      });
    }
    const poleInst = new THREE.InstancedMesh(poleGeo, poleMat, poles.length);
    poles.forEach((pl, idx) => {
      dummy.position.set(pl.x, pl.y, pl.z);
      dummy.scale.set(1, 1, 1);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      poleInst.setMatrixAt(idx, dummy.matrix);
    });
    poleInst.computeBoundingSphere();
    root.add(poleInst);
  }

  if (mapCfg.id === 'mountain' || mapCfg.id === 'forest' || mapCfg.id === 'snow') {
    // Composite pine trees (trunk + cone foliage) via 2 InstancedMeshes
    const trunkGeo = new THREE.CylinderGeometry(0.28, 0.42, 3.2, 6);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.9 });
    const crownGeo = new THREE.ConeGeometry(2.3, 6.4, 7);
    const crownMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.8,
    });

    const trees: Array<{ x: number; y: number; z: number; s: number; hex: number }> = [];
    const treePalette =
      mapCfg.id === 'snow'
        ? [0xe2e8f0, 0xcbd5e1, 0x334155]
        : mapCfg.id === 'forest'
        ? [0x15803d, 0x166534, 0x22c55e, 0x14532d]
        : [0x16a34a, 0x15803d, 0x4d7c0f];

    const treeStride = mapCfg.id === 'forest' ? 3 : stride;
    for (let i = 0; i < n; i += treeStride) {
      const p = pts[i];
      for (const side of [-1, 1]) {
        const dist = halfW + 5.5 + ((i * 5) % 18);
        const x = p.x + p.rx * side * dist;
        const z = p.z + p.rz * side * dist;
        if (!isClearOfRoad(x, z, halfW + 4.2)) continue;
        trees.push({
          x,
          y: p.y,
          z,
          s: 0.85 + ((i * 7) % 10) * 0.06,
          hex: treePalette[(i + (side > 0 ? 1 : 0)) % treePalette.length],
        });
      }
    }

    if (trees.length > 0) {
      const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, trees.length);
      const crowns = new THREE.InstancedMesh(crownGeo, crownMat, trees.length);
      trees.forEach((t, idx) => {
        dummy.position.set(t.x, t.y + 1.4 * t.s, t.z);
        dummy.scale.set(t.s, t.s, t.s);
        dummy.rotation.set(0, idx * 0.5, 0);
        dummy.updateMatrix();
        trunks.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(t.x, t.y + 4.8 * t.s, t.z);
        dummy.updateMatrix();
        crowns.setMatrixAt(idx, dummy.matrix);
        crowns.setColorAt(idx, color.setHex(t.hex));
      });
      trunks.computeBoundingSphere();
      crowns.computeBoundingSphere();
      root.add(trunks);
      root.add(crowns);
    }

    // Mountain peaks for mountain & snow maps
    if (mapCfg.id === 'mountain' || mapCfg.id === 'snow') {
      const peakGeo = new THREE.ConeGeometry(28, 52, 6);
      const peakMat = new THREE.MeshStandardMaterial({
        color: mapCfg.id === 'snow' ? 0xf1f5f9 : 0x64748b,
        roughness: 0.85,
        flatShading: true,
      });
      const peaks = new THREE.InstancedMesh(peakGeo, peakMat, 18);
      for (let i = 0; i < 18; i++) {
        const angle = (i / 18) * Math.PI * 2;
        const rad = 260 + (i % 3) * 55;
        dummy.position.set(120 + Math.cos(angle) * rad, 22, -60 + Math.sin(angle) * rad);
        const sc = 0.8 + (i % 4) * 0.35;
        dummy.scale.set(sc, sc * 1.2, sc);
        dummy.rotation.set(0, angle, 0);
        dummy.updateMatrix();
        peaks.setMatrixAt(i, dummy.matrix);
      }
      peaks.computeBoundingSphere();
      root.add(peaks);
    }

    // Snow Mountain Tunnels
    if (mapCfg.id === 'snow') {
      const tunnelMat = new THREE.MeshStandardMaterial({
        color: 0x334155,
        roughness: 0.85,
        side: THREE.DoubleSide,
      });
      const tunnelIndices = [Math.floor(n * 0.42), Math.floor(n * 0.44), Math.floor(n * 0.82)];
      for (const ti of tunnelIndices) {
        const tp = pts[ti % n];
        const tMesh = new THREE.Mesh(
          new THREE.CylinderGeometry(halfW + 1.8, halfW + 1.8, 16, 12, 1, true, 0, Math.PI),
          tunnelMat
        );
        tMesh.rotation.z = Math.PI / 2;
        const wrapper = new THREE.Group();
        wrapper.position.set(tp.x, tp.y, tp.z);
        wrapper.rotation.y = Math.atan2(-tp.tx, -tp.tz);
        tMesh.rotation.y = Math.PI / 2;
        wrapper.add(tMesh);
        root.add(wrapper);
      }
    }
  }

  if (mapCfg.id === 'desert') {
    // Red-rock mesas & sand dunes + desert cacti
    const mesaGeo = new THREE.CylinderGeometry(14, 24, 34, 7);
    const mesaMat = new THREE.MeshStandardMaterial({
      color: 0xb45309,
      roughness: 0.9,
      flatShading: true,
    });
    const mesas = new THREE.InstancedMesh(mesaGeo, mesaMat, 16);
    for (let i = 0; i < 16; i++) {
      const angle = (i / 16) * Math.PI * 2;
      const rad = 240 + (i % 3) * 45;
      dummy.position.set(130 + Math.cos(angle) * rad, 14, -60 + Math.sin(angle) * rad);
      dummy.scale.set(1 + (i % 3) * 0.4, 0.8 + (i % 2) * 0.5, 1);
      dummy.rotation.set(0, i * 0.7, 0);
      dummy.updateMatrix();
      mesas.setMatrixAt(i, dummy.matrix);
    }
    mesas.computeBoundingSphere();
    root.add(mesas);

    const cactusGeo = new THREE.CapsuleGeometry(0.35, 2.4, 4, 8);
    const cactusMat = new THREE.MeshStandardMaterial({ color: 0x3f6212, roughness: 0.8 });
    const cacti: Array<{ x: number; y: number; z: number }> = [];
    for (let i = 0; i < n; i += stride) {
      const p = pts[i];
      const side = i % 2 === 0 ? 1 : -1;
      const x = p.x + p.rx * side * (halfW + 6 + (i % 10));
      const z = p.z + p.rz * side * (halfW + 6 + (i % 10));
      if (isClearOfRoad(x, z, halfW + 4.5)) {
        cacti.push({ x, y: p.y + 1.2, z });
      }
    }
    if (cacti.length > 0) {
      const cInst = new THREE.InstancedMesh(cactusGeo, cactusMat, cacti.length);
      cacti.forEach((c, idx) => {
        dummy.position.set(c.x, c.y, c.z);
        dummy.scale.set(1, 0.9 + (idx % 3) * 0.25, 1);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        cInst.setMatrixAt(idx, dummy.matrix);
      });
      cInst.computeBoundingSphere();
      root.add(cInst);
    }
  }

  if (mapCfg.id === 'circuit') {
    // Stadium spectator grandstands & floodlight towers
    const standGeo = new THREE.BoxGeometry(26, 9, 10);
    const standMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.6,
    });
    const standPalette = [0x1e293b, 0x334155, 0xdc2626, 0x2563eb];
    const stands: Array<{ x: number; y: number; z: number; rotY: number; hex: number }> = [];
    for (let i = 0; i < n; i += 14) {
      const p = pts[i];
      const side = (i / 14) % 2 === 0 ? 1 : -1;
      const x = p.x + p.rx * side * (halfW + 12);
      const z = p.z + p.rz * side * (halfW + 12);
      if (!isClearOfRoad(x, z, halfW + 7.5)) continue;
      stands.push({
        x,
        y: p.y + 4.2,
        z,
        rotY: Math.atan2(-p.tx, -p.tz),
        hex: standPalette[i % standPalette.length],
      });
    }
    if (stands.length > 0) {
      const inst = new THREE.InstancedMesh(standGeo, standMat, stands.length);
      stands.forEach((s, idx) => {
        dummy.position.set(s.x, s.y, s.z);
        dummy.rotation.set(0, s.rotY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        inst.setMatrixAt(idx, dummy.matrix);
        inst.setColorAt(idx, color.setHex(s.hex));
      });
      inst.computeBoundingSphere();
      root.add(inst);
    }
  }
}
