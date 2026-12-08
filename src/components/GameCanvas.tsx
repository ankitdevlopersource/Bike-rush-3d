import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { AI_RACER_PROFILES, MAPS } from '../game/catalog';
import { soundEngine } from '../game/audio';
import {
  calculateRaceRewards,
  computeBikeStats,
  createInitialBikeState,
  generateTrack,
  getBikeSpecById,
  sampleTrackAt,
  sortStandings,
  stepBikePhysics,
  wrapTrackS,
} from '../game/logic';
import {
  applyRiderIdentityToRig,
  BikeRig,
  buildTrackEnvironment,
  createContactShadowTexture,
  createMotorcycleRig,
  createTrafficCar,
  disposeObjectTree,
} from '../game/meshes';
import {
  BikeInput,
  BikePhysicsState,
  CameraMode,
  GameMode,
  GamePhase,
  GraphicsQuality,
  HudSnapshot,
  LevelConfig,
  MapId,
  RaceOutcome,
  RaceResultStanding,
  RiderIdentity,
  TrackData,
  UpgradeLevels,
} from '../game/types';

export interface ActiveRaceConfig {
  runId: number;
  mode: GameMode;
  mapId: MapId;
  bikeId: string;
  upgrades: UpgradeLevels;
  riderIdentity: RiderIdentity;
  levelConfig?: LevelConfig;
  skipCountdown?: boolean;
  championshipRaceIndex?: number;
  championshipTotalRaces?: number;
}

interface GameCanvasProps {
  phase: GamePhase;
  backgroundPause?: boolean;
  raceConfig: ActiveRaceConfig;
  cameraMode: CameraMode;
  graphicsQuality: GraphicsQuality;
  batterySaver?: boolean;
  touchInputRef: React.MutableRefObject<BikeInput>;
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onRaceFinish: (outcome: RaceOutcome) => void;
  onTogglePause: () => void;
  onRestartRace: () => void;
  onCycleCamera: () => void;
  onToggleMute: () => void;
}

interface AiRacer {
  id: string;
  name: string;
  color: string;
  skill: number;
  targetLane: number;
  laneChangeTimer: number;
  state: BikePhysicsState;
  rig: BikeRig;
}

interface TrafficVehicle {
  trackS: number;
  laneOffset: number;
  speedMs: number;
  mesh: THREE.Group;
}

interface ParticleSlot {
  active: boolean;
  life: number;
  maxLife: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  scale: number;
  colorHex: number;
}

// Pre-allocated scratch math objects (zero GC in loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scaleVec = new THREE.Vector3();
const _color = new THREE.Color();

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export const GameCanvas: React.FC<GameCanvasProps> = ({
  phase,
  backgroundPause = false,
  raceConfig,
  cameraMode,
  graphicsQuality,
  batterySaver = false,
  touchInputRef,
  onHudUpdate,
  onRaceFinish,
  onTogglePause,
  onRestartRace,
  onCycleCamera,
  onToggleMute,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);

  // Refs synced from props so WebGLRenderer mounts once and never resets
  const phaseRef = useRef(phase);
  const bgPauseRef = useRef(backgroundPause);
  const configRef = useRef(raceConfig);
  const cameraModeRef = useRef(cameraMode);
  const qualityRef = useRef(graphicsQuality);
  const batterySaverRef = useRef(batterySaver);
  const callbacksRef = useRef({
    onHudUpdate,
    onRaceFinish,
    onTogglePause,
    onRestartRace,
    onCycleCamera,
    onToggleMute,
  });

  phaseRef.current = phase;
  bgPauseRef.current = backgroundPause;
  configRef.current = raceConfig;
  cameraModeRef.current = cameraMode;
  qualityRef.current = graphicsQuality;
  batterySaverRef.current = batterySaver;
  callbacksRef.current = {
    onHudUpdate,
    onRaceFinish,
    onTogglePause,
    onRestartRace,
    onCycleCamera,
    onToggleMute,
  };

  // Trigger rebuild flag when runId, mapId, bikeId, or graphicsQuality changes
  const rebuildWorldRef = useRef<(() => void) | null>(null);
  const updateIdentityRef = useRef<((id: RiderIdentity) => void) | null>(null);
  const prevRunKeyRef = useRef<string>('');

  useEffect(() => {
    const key = `${raceConfig.runId}|${raceConfig.mapId}|${raceConfig.bikeId}|${raceConfig.mode}|${raceConfig.levelConfig?.level ?? 0}|${graphicsQuality}`;
    if (prevRunKeyRef.current && prevRunKeyRef.current !== key) {
      rebuildWorldRef.current?.();
    }
    prevRunKeyRef.current = key;
  }, [raceConfig, graphicsQuality]);

  useEffect(() => {
    updateIdentityRef.current?.(raceConfig.riderIdentity);
  }, [raceConfig.riderIdentity]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: isSoftwareGl,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(
      isSoftwareGl || batterySaverRef.current
        ? 1
        : Math.min(window.devicePixelRatio || 1, 2)
    );
    renderer.shadowMap.enabled = !isSoftwareGl && !batterySaverRef.current;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(
      64,
      (container.clientWidth || window.innerWidth) /
        Math.max(1, container.clientHeight || window.innerHeight),
      0.2,
      720
    );

    // Three-point outdoor lighting rig
    const hemiLight = new THREE.HemisphereLight(0x87ceeb, 0x475569, 0.85);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfffbeb, 1.45);
    sunLight.position.set(60, 110, 40);
    sunLight.castShadow = !isSoftwareGl;
    sunLight.shadow.mapSize.set(1024, 1024);
    sunLight.shadow.camera.near = 10;
    sunLight.shadow.camera.far = 260;
    const d = 55;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.02;
    scene.add(sunLight);
    scene.add(sunLight.target);

    // Contact shadow texture shared across bikes & traffic
    const shadowTex = createContactShadowTexture();

    // Pooled particle system (InstancedMesh)
    const PARTICLE_COUNT = 90;
    const particleGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
    const particleMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const particleInst = new THREE.InstancedMesh(particleGeo, particleMat, PARTICLE_COUNT);
    particleInst.frustumCulled = false;
    scene.add(particleInst);

    const particles: ParticleSlot[] = Array.from({ length: PARTICLE_COUNT }, () => ({
      active: false,
      life: 0,
      maxLife: 1,
      x: 0,
      y: -50,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      scale: 0,
      colorHex: 0xffffff,
    }));
    let particleCursor = 0;

    const spawnParticle = (
      x: number,
      y: number,
      z: number,
      vx: number,
      vy: number,
      vz: number,
      scale: number,
      maxLife: number,
      colorHex: number
    ) => {
      const slot = particles[particleCursor];
      particleCursor = (particleCursor + 1) % PARTICLE_COUNT;
      slot.active = true;
      slot.life = 0;
      slot.maxLife = maxLife;
      slot.x = x;
      slot.y = y;
      slot.z = z;
      slot.vx = vx;
      slot.vy = vy;
      slot.vz = vz;
      slot.scale = scale;
      slot.colorHex = colorHex;
    };

    // World state mutable objects
    let worldGroup: THREE.Group | null = null;
    let trackData: TrackData = generateTrack('city', 1, 1);
    let playerRig: BikeRig | null = null;
    let playerState: BikePhysicsState = createInitialBikeState(trackData, 0, 0, 100);
    let playerStats = computeBikeStats(getBikeSpecById('street-racer'), {
      engine: 0,
      speed: 0,
      brake: 0,
      handling: 0,
      nitro: 0,
    });
    let aiRacers: AiRacer[] = [];
    let trafficVehicles: TrafficVehicle[] = [];
    let totalLaps = 1;
    let countdownTimer = 3.0;
    let lastCountdownInt = 4;
    let raceElapsedSec = 0;
    let hudEmitTimer = 1.0;
    let finishHandled = false;
    let prevCheckpointIdx = -1;
    let bannerText: string | null = null;
    let bannerTimer = 0;
    let timeOutHandled = false;

    const camPos = new THREE.Vector3(0, 4, 10);
    const camLook = new THREE.Vector3(0, 1, -10);
    let titleOrbitAngle = 2.35;

    const buildWorld = () => {
      const cfg = configRef.current;
      const mapCfg = MAPS[cfg.mapId];
      const isLowQuality =
        qualityRef.current === 'low' ||
        (qualityRef.current === 'auto' && isSoftwareGl);

      if (worldGroup) {
        scene.remove(worldGroup);
        disposeObjectTree(worldGroup);
        worldGroup = null;
      }

      worldGroup = new THREE.Group();
      scene.add(worldGroup);

      // Update sky, fog & lighting for selected map
      scene.background = new THREE.Color(mapCfg.skyHorizonColor);
      scene.fog = new THREE.FogExp2(mapCfg.fogColor, mapCfg.fogDensity);
      hemiLight.color.set(mapCfg.hemiSkyColor);
      hemiLight.groundColor.set(mapCfg.hemiGroundColor);
      hemiLight.intensity = 0.85 * mapCfg.ambientBrightness;
      sunLight.color.set(mapCfg.sunColor);
      sunLight.intensity = 1.45 * mapCfg.ambientBrightness;

      const curveSharpness = cfg.levelConfig?.curveSharpness ?? 1.0;
      const roadWidthScale = cfg.levelConfig?.roadWidthScale ?? 1.0;
      trackData = generateTrack(cfg.mapId, curveSharpness, roadWidthScale);

      const maxAniso = isSoftwareGl ? 1 : Math.min(8, renderer.capabilities.getMaxAnisotropy());
      const envMesh = buildTrackEnvironment(trackData, mapCfg, maxAniso, isLowQuality);
      worldGroup.add(envMesh);

      // Player setup
      const bikeSpec = getBikeSpecById(cfg.bikeId);
      playerStats = computeBikeStats(bikeSpec, cfg.upgrades);
      totalLaps = cfg.levelConfig?.laps ?? (cfg.mode === 'quick' || cfg.mode === 'championship' ? 2 : 1);

      const startBackOffset = trackData.totalLength - 14;
      playerState = createInitialBikeState(
        trackData,
        startBackOffset,
        0,
        playerStats.nitroCapacity
      );
      playerRig = createMotorcycleRig(
        bikeSpec,
        shadowTex,
        true,
        cfg.riderIdentity,
        maxAniso
      );
      worldGroup.add(playerRig.group);

      // AI racers (none in Free Ride / Time Trial)
      aiRacers = [];
      const aiCount =
        cfg.mode === 'freeride' || cfg.mode === 'timetrial'
          ? 0
          : cfg.levelConfig?.aiCount ?? 4;

      for (let i = 0; i < aiCount; i++) {
        const profile = AI_RACER_PROFILES[i % AI_RACER_PROFILES.length];
        const row = Math.floor((i + 1) / 2);
        const side = i % 2 === 0 ? -1 : 1;
        const lat = side * (2.2 + (row % 2) * 1.1);
        const startS = wrapTrackS(startBackOffset + row * 6, trackData.totalLength);
        const aiState = createInitialBikeState(trackData, startS, lat, 100);
        const aiRig = createMotorcycleRig(
          {
            primaryColor: profile.color,
            accentColor: profile.accent,
            rimColor: '#e2e8f0',
            frameStyle: 'sport',
          },
          shadowTex,
          true
        );
        worldGroup.add(aiRig.group);
        aiRacers.push({
          id: profile.id,
          name: profile.name,
          color: profile.color,
          skill: profile.skill * (cfg.levelConfig?.aiSpeedFactor ?? 0.92),
          targetLane: lat,
          laneChangeTimer: 1.5 + i * 0.7,
          state: aiState,
          rig: aiRig,
        });
      }

      // Highway traffic vehicles
      trafficVehicles = [];
      const trafficCount =
        cfg.mapId === 'circuit' || !mapCfg.hasTraffic
          ? 0
          : cfg.levelConfig?.trafficCount ?? (mapCfg.hasTraffic ? 8 : 0);
      const carPalette = ['#e2e8f0', '#3b82f6', '#f59e0b', '#64748b', '#10b981'];
      for (let i = 0; i < trafficCount; i++) {
        const tS = ((i + 1) / (trafficCount + 1)) * trackData.totalLength;
        const lane = ((i % 3) - 1) * (trackData.roadWidth * 0.27);
        const mesh = createTrafficCar(carPalette[i % carPalette.length], shadowTex);
        worldGroup.add(mesh);
        trafficVehicles.push({
          trackS: tS,
          laneOffset: lane,
          speedMs: 14 + (i % 4) * 3.5,
          mesh,
        });
      }

      // Reset timers & particles
      countdownTimer =
        cfg.skipCountdown || cfg.mode === 'freeride' ? 0 : 2.6;
      lastCountdownInt = 4;
      raceElapsedSec = 0;
      hudEmitTimer = 1.0;
      finishHandled = false;
      timeOutHandled = false;
      prevCheckpointIdx = -1;
      bannerText = null;
      bannerTimer = 0;
      for (const p of particles) {
        p.active = false;
        p.scale = 0;
      }

      // Snap camera behind bike immediately
      const pt = sampleTrackAt(trackData, playerState.trackS);
      camPos.set(
        playerState.x - pt.tx * 7.2,
        playerState.y + 3.1,
        playerState.z - pt.tz * 7.2
      );
      camLook.set(
        playerState.x + pt.tx * 12,
        playerState.y + 1.2,
        playerState.z + pt.tz * 12
      );

      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }
    };

    rebuildWorldRef.current = buildWorld;
    updateIdentityRef.current = (id: RiderIdentity) => {
      if (playerRig) {
        applyRiderIdentityToRig(playerRig, id);
      }
    };
    buildWorld();

    // Keyboard input handling
    const keysDown = new Set<string>();
    const onKeyDown = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        if (phaseRef.current === 'playing') {
          e.preventDefault();
        }
      }
      keysDown.add(e.code);

      if (phaseRef.current === 'playing') {
        if (e.code === 'Escape' || e.code === 'KeyP') {
          callbacksRef.current.onTogglePause();
        } else if (e.code === 'KeyR') {
          callbacksRef.current.onRestartRace();
        } else if (e.code === 'KeyC') {
          callbacksRef.current.onCycleCamera();
        } else if (e.code === 'KeyM') {
          callbacksRef.current.onToggleMute();
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysDown.delete(e.code);
    };

    const clearInputs = () => {
      keysDown.clear();
      touchInputRef.current.steer = 0;
      touchInputRef.current.throttle = false;
      touchInputRef.current.brake = false;
      touchInputRef.current.nitro = false;
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        clearInputs();
        soundEngine.muteContinuous();
        if (phaseRef.current === 'playing') {
          callbacksRef.current.onTogglePause();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearInputs);
    document.addEventListener('visibilitychange', onVisibilityChange);

    // ResizeObserver for crisp viewport sizing
    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = Math.max(1, container.clientHeight || window.innerHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    // Sync mesh transform from physics state
    const syncRigTransform = (rig: BikeRig, st: BikePhysicsState, isBraking: boolean) => {
      const pt = sampleTrackAt(trackData, st.trackS);
      rig.group.position.set(st.x, st.y, st.z);
      const yaw = Math.atan2(-pt.tx, -pt.tz) - st.headingOffset;
      const pitch = Math.asin(Math.max(-0.5, Math.min(0.5, pt.ty)));
      rig.group.rotation.order = 'YXZ';
      rig.group.rotation.set(pitch, yaw, 0);

      rig.bodyPivot.rotation.z = st.leanAngle;
      rig.frontWheel.rotation.x = -st.wheelAngle;
      rig.rearWheel.rotation.x = -st.wheelAngle;

      const flameOn = st.isUsingNitro && !st.finished;
      rig.nitroFlameLeft.visible = flameOn;
      rig.nitroFlameRight.visible = flameOn;
      if (flameOn) {
        const flicker = 0.85 + Math.random() * 0.45;
        rig.nitroFlameLeft.scale.set(1, 1, flicker);
        rig.nitroFlameRight.scale.set(1, 1, flicker);
      }
      rig.brakeLightMat.emissiveIntensity = isBraking ? 2.4 : 0.7;
    };

    let lastTime = performance.now();
    let frameId = 0;
    let disposed = false;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    let lastBatterySaver = batterySaverRef.current;
    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      if (!isSoftwareGl && batterySaverRef.current && now - lastTime < 31) {
        frameId = requestAnimationFrame(tick);
        return;
      }
      if (lastBatterySaver !== batterySaverRef.current) {
        lastBatterySaver = batterySaverRef.current;
        renderer.setPixelRatio(
          isSoftwareGl || batterySaverRef.current
            ? 1
            : Math.min(window.devicePixelRatio || 1, 2)
        );
        renderer.shadowMap.enabled = !isSoftwareGl && !batterySaverRef.current;
      }
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));

      if (bgPauseRef.current) {
        soundEngine.setRaceActive(false);
        frameId = window.setTimeout(tick, 120);
        return;
      }

      const currentPhase = phaseRef.current;
      const cfg = configRef.current;
      const mapCfg = MAPS[cfg.mapId];

      if (currentPhase === 'title') {
        soundEngine.setRaceActive(false);
        titleOrbitAngle += dt * 0.35;
        if (playerRig) {
          syncRigTransform(playerRig, playerState, false);
        }
        for (const ai of aiRacers) {
          syncRigTransform(ai.rig, ai.state, false);
        }
        for (const tv of trafficVehicles) {
          const tp = sampleTrackAt(trackData, tv.trackS);
          tv.mesh.position.set(
            tp.x + tp.rx * tv.laneOffset,
            tp.y,
            tp.z + tp.rz * tv.laneOffset
          );
          tv.mesh.rotation.y = Math.atan2(-tp.tx, -tp.tz);
        }

        const radius = 5.4;
        const targetCamX = playerState.x + Math.sin(titleOrbitAngle) * radius;
        const targetCamZ = playerState.z + Math.cos(titleOrbitAngle) * radius;
        const targetCamY = playerState.y + 2.15 + Math.sin(titleOrbitAngle * 0.7) * 0.35;
        camPos.lerp(_v1.set(targetCamX, targetCamY, targetCamZ), 1 - Math.exp(-4 * dt));
        camLook.lerp(
          _v2.set(playerState.x, playerState.y + 0.9, playerState.z),
          1 - Math.exp(-5 * dt)
        );
        camera.position.copy(camPos);
        camera.lookAt(camLook);
        camera.fov = THREE.MathUtils.damp(camera.fov, 54, 4, dt);
        camera.updateProjectionMatrix();
      } else if (currentPhase === 'playing') {
        soundEngine.setRaceActive(true);

        if (bannerTimer > 0) {
          bannerTimer -= dt;
          if (bannerTimer <= 0) bannerText = null;
        }

        // Countdown handling
        let countdownText: string | null = null;
        if (countdownTimer > 0) {
          countdownTimer = Math.max(0, countdownTimer - dt);
          const countInt = Math.ceil(countdownTimer);
          if (countInt > 0 && countInt !== lastCountdownInt) {
            lastCountdownInt = countInt;
            soundEngine.playCountdownBeep(false);
          }
          countdownText = countInt > 0 ? String(countInt) : 'GO!';
          if (countdownTimer === 0) {
            soundEngine.playCountdownBeep(true);
            bannerText = 'GO!';
            bannerTimer = 1.0;
          }
        } else {
          raceElapsedSec += dt;

          // Combine keyboard + touch inputs
          const kLeft = keysDown.has('ArrowLeft') || keysDown.has('KeyA') ? -1 : 0;
          const kRight = keysDown.has('ArrowRight') || keysDown.has('KeyD') ? 1 : 0;
          const kSteer = kLeft + kRight;
          const kGas = keysDown.has('ArrowUp') || keysDown.has('KeyW');
          const kBrake = keysDown.has('ArrowDown') || keysDown.has('KeyS');
          const kNitro =
            keysDown.has('Space') || keysDown.has('ShiftLeft') || keysDown.has('ShiftRight');

          const tIn = touchInputRef.current;
          const combinedInput: BikeInput = {
            steer: kSteer !== 0 ? kSteer : tIn.steer,
            throttle: kGas || tIn.throttle,
            brake: kBrake || tIn.brake,
            nitro: kNitro || tIn.nitro,
          };

          const prevCrash = playerState.crashTimer;
          stepBikePhysics(
            playerState,
            combinedInput,
            playerStats,
            trackData,
            totalLaps,
            raceElapsedSec,
            dt
          );

          if (prevCrash <= 0 && playerState.crashTimer > 0) {
            soundEngine.playCrash();
            bannerText = 'CRASH RECOVERY';
            bannerTimer = 0.85;
          }

          if (playerState.lastCheckpointIdx > prevCheckpointIdx) {
            prevCheckpointIdx = playerState.lastCheckpointIdx;
            soundEngine.playCheckpoint();
            bannerText = 'CHECKPOINT';
            bannerTimer = 0.9;
          }

          soundEngine.updateEngine(
            playerState.speedMs / Math.max(1, playerStats.topSpeedMs),
            playerState.isUsingNitro,
            combinedInput.brake
          );

          // Step AI racers
          for (const ai of aiRacers) {
            ai.laneChangeTimer -= dt;
            if (ai.laneChangeTimer <= 0) {
              ai.laneChangeTimer = 1.6 + Math.random() * 2.2;
              const halfSafe = trackData.roadWidth * 0.34;
              ai.targetLane = (Math.random() * 2 - 1) * halfSafe;
            }
            const aiPt = sampleTrackAt(trackData, ai.state.trackS);
            const lookPt = sampleTrackAt(trackData, ai.state.trackS + 28);
            const cornerSlow = Math.abs(lookPt.curvature) > 0.025 ? 0.84 : 1.0;

            // Avoid traffic or player right ahead
            for (const tv of trafficVehicles) {
              const ds = wrapTrackS(tv.trackS - ai.state.trackS, trackData.totalLength);
              if (ds > 0 && ds < 26 && Math.abs(tv.laneOffset - ai.state.lateralOffset) < 2.5) {
                ai.targetLane = tv.laneOffset > 0 ? -trackData.roadWidth * 0.25 : trackData.roadWidth * 0.25;
              }
            }

            const laneErr = ai.targetLane - ai.state.lateralOffset;
            const desiredHeading = THREE.MathUtils.clamp(laneErr * 0.08, -0.35, 0.35);
            const steerCmd = THREE.MathUtils.clamp(
              (desiredHeading - ai.state.headingOffset) * 2.6,
              -1,
              1
            );
            const useNitro =
              Math.abs(aiPt.curvature) < 0.01 &&
              ai.state.nitro > 40 &&
              ai.state.totalProgress < playerState.totalProgress + 25;

            const aiStats = {
              ...playerStats,
              topSpeedMs: playerStats.topSpeedMs * ai.skill * cornerSlow,
              accelMs2: playerStats.accelMs2 * (0.88 + ai.skill * 0.14),
            };
            stepBikePhysics(
              ai.state,
              { steer: steerCmd, throttle: true, brake: false, nitro: useNitro },
              aiStats,
              trackData,
              totalLaps,
              raceElapsedSec,
              dt
            );

            // Soft bike-to-bike bump
            const dx = playerState.x - ai.state.x;
            const dz = playerState.z - ai.state.z;
            const distSq = dx * dx + dz * dz;
            if (distSq < 1.85 && distSq > 0.0001) {
              const pushSign = playerState.lateralOffset >= ai.state.lateralOffset ? 1 : -1;
              playerState.lateralOffset += pushSign * 0.32;
              ai.state.lateralOffset -= pushSign * 0.32;
              playerState.cameraTrauma = Math.min(1, playerState.cameraTrauma + 0.22);
              soundEngine.playTone(180, 0.08, 'sawtooth', 0.12);
            }
          }

          // Step Traffic Vehicles & Player Collision
          for (const tv of trafficVehicles) {
            tv.trackS = wrapTrackS(tv.trackS + tv.speedMs * dt, trackData.totalLength);
            const tp = sampleTrackAt(trackData, tv.trackS);
            const tx = tp.x + tp.rx * tv.laneOffset;
            const ty = tp.y;
            const tz = tp.z + tp.rz * tv.laneOffset;
            tv.mesh.position.set(tx, ty, tz);
            tv.mesh.rotation.y = Math.atan2(-tp.tx, -tp.tz);

            const dx = playerState.x - tx;
            const dz = playerState.z - tz;
            if (Math.abs(dx) < 1.35 && Math.abs(dz) < 2.2 && playerState.crashTimer <= 0) {
              playerState.crashTimer = 0.7;
              playerState.speedMs *= 0.42;
              playerState.cameraTrauma = 1.0;
              playerState.lateralOffset +=
                (playerState.lateralOffset >= tv.laneOffset ? 1 : -1) * 1.8;
              soundEngine.playCrash();
              bannerText = 'TRAFFIC IMPACT!';
              bannerTimer = 0.9;
              for (let k = 0; k < 14; k++) {
                spawnParticle(
                  playerState.x,
                  playerState.y + 0.8,
                  playerState.z,
                  (Math.random() - 0.5) * 12,
                  3 + Math.random() * 6,
                  (Math.random() - 0.5) * 12,
                  1.3,
                  0.45,
                  0xfacc15
                );
              }
            }
          }

          // Time limit failure check in Time Trial / Career
          const timeLimit = cfg.levelConfig?.timeLimitSec ?? (cfg.mode === 'timetrial' ? 85 : null);
          if (
            timeLimit !== null &&
            raceElapsedSec > timeLimit &&
            !playerState.finished &&
            !timeOutHandled
          ) {
            timeOutHandled = true;
            playerState.finished = true;
            playerState.finishTimeSec = raceElapsedSec;
          }

          // Check Finish
          if (playerState.finished && !finishHandled) {
            finishHandled = true;
            soundEngine.setRaceActive(false);

            const allRacers = [
              {
                id: 'player',
                name: cfg.riderIdentity.playerName,
                isPlayer: true,
                racingNumber: cfg.riderIdentity.racingNumber,
                totalProgress: playerState.totalProgress,
                finished: playerState.finished,
                finishTimeSec: playerState.finishTimeSec,
              },
              ...aiRacers.map((a) => ({
                id: a.id,
                name: a.name,
                isPlayer: false,
                racingNumber: undefined as number | undefined,
                totalProgress: a.state.totalProgress,
                finished: a.state.finished,
                finishTimeSec:
                  a.state.finished
                    ? a.state.finishTimeSec
                    : raceElapsedSec +
                      Math.max(
                        0.4,
                        (totalLaps * trackData.totalLength - a.state.totalProgress) /
                          Math.max(18, a.state.speedMs)
                      ),
              })),
            ];
            const ranked = sortStandings(allRacers);
            const playerPos = ranked.findIndex((r) => r.isPlayer) + 1;
            const pointsTable = [25, 18, 15, 12, 10, 8, 6];
            const standings: RaceResultStanding[] = ranked.map((r, idx) => ({
              id: r.id,
              name: r.name,
              isPlayer: r.isPlayer,
              racingNumber: r.racingNumber,
              position: idx + 1,
              finishTimeSec: r.finishTimeSec,
              points: pointsTable[idx] ?? 4,
            }));

            const reward = calculateRaceRewards({
              mode: cfg.mode,
              position: playerPos,
              totalRacers: ranked.length,
              finishTimeSec: playerState.finishTimeSec,
              levelConfig: cfg.levelConfig,
              isFirstTimeClear: false,
            });

            if (reward.won) soundEngine.playVictory();
            else soundEngine.playCrash();

            callbacksRef.current.onRaceFinish({
              mode: cfg.mode,
              mapId: cfg.mapId,
              levelNumber: cfg.levelConfig?.level,
              position: playerPos,
              totalRacers: ranked.length,
              finishTimeSec: playerState.finishTimeSec,
              timeLimitSec: cfg.levelConfig?.timeLimitSec ?? (cfg.mode === 'timetrial' ? 85 : undefined),
              won: reward.won,
              stars: reward.stars,
              coinsEarned: reward.coinsEarned,
              isNewBest: false,
              standings,
              championshipRaceIndex: cfg.championshipRaceIndex,
              championshipTotalRaces: cfg.championshipTotalRaces,
            });
          }
        }

        // Sync 3D meshes
        if (playerRig) {
          const braking =
            keysDown.has('ArrowDown') ||
            keysDown.has('KeyS') ||
            touchInputRef.current.brake;
          syncRigTransform(playerRig, playerState, braking);
        }
        for (const ai of aiRacers) {
          syncRigTransform(ai.rig, ai.state, false);
        }

        // Spawn environmental & exhaust particles
        if (playerState.isUsingNitro && playerState.speedMs > 10) {
          const pt = sampleTrackAt(trackData, playerState.trackS);
          spawnParticle(
            playerState.x - pt.tx * 1.1,
            playerState.y + 0.5,
            playerState.z - pt.tz * 1.1,
            -pt.tx * 5 + (Math.random() - 0.5) * 1.5,
            0.4 + Math.random(),
            -pt.tz * 5 + (Math.random() - 0.5) * 1.5,
            1.1,
            0.28,
            0x38bdf8
          );
        }
        if ((playerState.offRoad || mapCfg.hasDust) && playerState.speedMs > 12) {
          spawnParticle(
            playerState.x + (Math.random() - 0.5) * 0.6,
            playerState.y + 0.2,
            playerState.z + (Math.random() - 0.5) * 0.6,
            (Math.random() - 0.5) * 2,
            1.2 + Math.random() * 1.5,
            (Math.random() - 0.5) * 2,
            1.25,
            0.38,
            mapCfg.hasDust ? 0xd99b52 : 0x64748b
          );
        }
        if (mapCfg.hasSnow && Math.random() < 0.65) {
          spawnParticle(
            playerState.x + (Math.random() - 0.5) * 28,
            playerState.y + 10,
            playerState.z + (Math.random() - 0.5) * 28,
            -1.2,
            -5.5,
            0.8,
            0.75,
            1.6,
            0xf8fafc
          );
        }

        // Chase / Far / Cockpit Camera Update
        const pt = sampleTrackAt(trackData, playerState.trackS);
        const speedNorm = Math.min(1.2, playerState.speedMs / 75);
        const mode = cameraModeRef.current;

        const fwdX = Math.sin(Math.atan2(-pt.tx, -pt.tz) - playerState.headingOffset);
        const fwdZ = Math.cos(Math.atan2(-pt.tx, -pt.tz) - playerState.headingOffset);
        // Bike forward in world space is (-fwdX, pt.ty, -fwdZ) because bike faces -Z
        const dirX = -fwdX;
        const dirZ = -fwdZ;

        if (mode === 'cockpit') {
          _v1.set(
            playerState.x + dirX * 0.35,
            playerState.y + 1.48,
            playerState.z + dirZ * 0.35
          );
          _v2.set(
            playerState.x + dirX * 18,
            playerState.y + 1.3 + pt.ty * 8,
            playerState.z + dirZ * 18
          );
          camPos.lerp(_v1, 1 - Math.exp(-18 * dt));
          camLook.lerp(_v2, 1 - Math.exp(-18 * dt));
        } else {
          const backDist = mode === 'far' ? 8.8 : 6.1;
          const heightOff = mode === 'far' ? 3.8 : 2.65;
          _v1.set(
            playerState.x - dirX * backDist,
            playerState.y + heightOff - pt.ty * 1.5,
            playerState.z - dirZ * backDist
          );
          _v2.set(
            playerState.x + dirX * 12,
            playerState.y + 1.15 + pt.ty * 5,
            playerState.z + dirZ * 12
          );
          camPos.lerp(_v1, 1 - Math.exp(-11 * dt));
          camLook.lerp(_v2, 1 - Math.exp(-14 * dt));
        }

        camera.position.copy(camPos);
        camera.lookAt(camLook);

        // Slight roll into turns + decaying trauma shake
        const shakeAmt = playerState.cameraTrauma * playerState.cameraTrauma * 0.22;
        const shakeX = (Math.random() - 0.5) * shakeAmt;
        const shakeY = (Math.random() - 0.5) * shakeAmt;
        camera.rotation.z += playerState.leanAngle * 0.18 + shakeX;
        camera.rotation.x += shakeY;

        const targetFov =
          (mode === 'cockpit' ? 74 : 62) +
          speedNorm * 12 +
          (playerState.isUsingNitro ? 8 : 0);
        camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 7, dt);
        camera.updateProjectionMatrix();

        // Keep directional sun shadow frustum centered on player
        sunLight.position.set(playerState.x + 40, playerState.y + 75, playerState.z + 30);
        sunLight.target.position.set(playerState.x, playerState.y, playerState.z);
        sunLight.target.updateMatrixWorld();

        // Throttled HUD snapshot emit (~16Hz)
        hudEmitTimer += dt;
        if (hudEmitTimer >= 0.06) {
          hudEmitTimer = 0;
          const activeList = [
            {
              id: 'player',
              totalProgress: playerState.totalProgress,
              finished: playerState.finished,
              finishTimeSec: playerState.finishTimeSec,
            },
            ...aiRacers.map((a) => ({
              id: a.id,
              totalProgress: a.state.totalProgress,
              finished: a.state.finished,
              finishTimeSec: a.state.finishTimeSec,
            })),
          ];
          const sorted = sortStandings(activeList);
          const pos = sorted.findIndex((r) => r.id === 'player') + 1;

          const spanX = Math.max(1, trackData.maxX - trackData.minX);
          const spanZ = Math.max(1, trackData.maxZ - trackData.minZ);
          const normCoord = (wx: number, wz: number) => ({
            x: (wx - trackData.minX) / spanX,
            z: (wz - trackData.minZ) / spanZ,
          });

          callbacksRef.current.onHudUpdate({
            speedKmh: Math.round(playerState.speedMs * 3.6),
            nitroRatio: Math.max(0, Math.min(1, playerState.nitro / playerStats.nitroCapacity)),
            position: pos,
            totalRacers: sorted.length,
            lap: Math.min(totalLaps, playerState.lap),
            totalLaps,
            raceTimeSec: raceElapsedSec,
            timeLimitSec: cfg.levelConfig?.timeLimitSec ?? (cfg.mode === 'timetrial' ? 85 : null),
            checkpointIndex: Math.max(0, playerState.lastCheckpointIdx + 1),
            totalCheckpoints: trackData.checkpoints.length,
            countdownText,
            bannerText,
            offRoad: playerState.offRoad,
            onIce: playerState.onIce,
            crashed: playerState.crashTimer > 0,
            playerDot: normCoord(playerState.x, playerState.z),
            aiDots: aiRacers.map((a) => ({
              ...normCoord(a.state.x, a.state.z),
              color: a.color,
            })),
          });
        }
      } else {
        if (keysDown.size > 0) keysDown.clear();
        soundEngine.setRaceActive(false);
      }

      // Step particle pool
      for (let i = 0; i < PARTICLE_COUNT; i++) {
        const p = particles[i];
        if (!p.active) {
          _scaleVec.set(0, 0, 0);
          _v3.set(0, -100, 0);
          _quat.identity();
          _mat4.compose(_v3, _quat, _scaleVec);
          particleInst.setMatrixAt(i, _mat4);
          continue;
        }
        p.life += dt;
        if (p.life >= p.maxLife) {
          p.active = false;
          _scaleVec.set(0, 0, 0);
          _mat4.compose(_v3.set(0, -100, 0), _quat.identity(), _scaleVec);
          particleInst.setMatrixAt(i, _mat4);
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        const frac = 1 - p.life / p.maxLife;
        const s = p.scale * frac;
        _v3.set(p.x, p.y, p.z);
        _euler.set(p.life * 3, p.life * 2, 0);
        _quat.setFromEuler(_euler);
        _scaleVec.set(s, s, s);
        _mat4.compose(_v3, _quat, _scaleVec);
        particleInst.setMatrixAt(i, _mat4);
        particleInst.setColorAt(i, _color.setHex(p.colorHex));
      }
      particleInst.instanceMatrix.needsUpdate = true;
      if (particleInst.instanceColor) particleInst.instanceColor.needsUpdate = true;

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearInputs);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      soundEngine.setRaceActive(false);

      if (worldGroup) {
        disposeObjectTree(worldGroup);
      }
      particleGeo.dispose();
      particleMat.dispose();
      shadowTex.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [touchInputRef]);

  return (
    <div
      ref={mountRef}
      data-testid="game-canvas"
      className="fixed inset-0 z-0 overflow-hidden"
    />
  );
};
