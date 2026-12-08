import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { getBikeSpecById } from '../game/logic';
import {
  applyRiderIdentityToRig,
  BikeRig,
  createContactShadowTexture,
  createMotorcycleRig,
  disposeObjectTree,
} from '../game/meshes';
import { RiderIdentity } from '../game/types';

interface GaragePreviewCanvasProps {
  bikeId: string;
  riderIdentity: RiderIdentity;
}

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

export const GaragePreviewCanvas: React.FC<GaragePreviewCanvasProps> = ({
  bikeId,
  riderIdentity,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const bikeIdRef = useRef(bikeId);
  bikeIdRef.current = bikeId;
  const identityRef = useRef(riderIdentity);
  identityRef.current = riderIdentity;

  const swapBikeRef = useRef<((id: string) => void) | null>(null);
  const updateIdentityRef = useRef<((id: RiderIdentity) => void) | null>(null);

  useEffect(() => {
    swapBikeRef.current?.(bikeId);
  }, [bikeId]);

  useEffect(() => {
    updateIdentityRef.current?.(riderIdentity);
  }, [riderIdentity]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      preserveDrawingBuffer: isSoftwareGl,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    const w = container.clientWidth || 360;
    const h = container.clientHeight || 220;
    renderer.setSize(w, h);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(42, w / Math.max(1, h), 0.1, 40);
    camera.position.set(2.4, 1.45, 2.7);
    camera.lookAt(0, 0.72, 0);

    const hemi = new THREE.HemisphereLight(0x93c5fd, 0x1e293b, 0.9);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(0xfffbeb, 1.7);
    key.position.set(4, 6, 4);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x38bdf8, 0.85);
    rim.position.set(-4, 3, -3);
    scene.add(rim);

    // Showroom turntable disc
    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(1.55, 1.65, 0.14, 32),
      new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        roughness: 0.28,
        metalness: 0.75,
      })
    );
    plinth.position.y = -0.07;
    scene.add(plinth);

    const shadowTex = createContactShadowTexture();
    const maxAniso = isSoftwareGl ? 1 : Math.min(8, renderer.capabilities.getMaxAnisotropy());
    let bikeRig: BikeRig | null = null;
    let bikeGroup: THREE.Group | null = null;

    const loadBike = (id: string) => {
      if (bikeGroup) {
        scene.remove(bikeGroup);
        disposeObjectTree(bikeGroup);
        bikeGroup = null;
        bikeRig = null;
      }
      const spec = getBikeSpecById(id);
      const rig = createMotorcycleRig(
        spec,
        shadowTex,
        true,
        identityRef.current,
        maxAniso
      );
      bikeRig = rig;
      bikeGroup = rig.group;
      // Start rotated toward rear-3/4 so custom rider back + bike both showcase nicely
      bikeGroup.rotation.y = 0.65;
      scene.add(bikeGroup);
    };

    swapBikeRef.current = loadBike;
    updateIdentityRef.current = (id: RiderIdentity) => {
      if (bikeRig) {
        applyRiderIdentityToRig(bikeRig, id);
      }
    };
    loadBike(bikeIdRef.current);

    const ro = new ResizeObserver(() => {
      const nw = container.clientWidth || 360;
      const nh = Math.max(1, container.clientHeight || 220);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    });
    ro.observe(container);

    let frameId = 0;
    let disposed = false;
    let last = performance.now();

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

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (bikeGroup) {
        bikeGroup.rotation.y += dt * 0.55;
      }
      renderer.render(scene, camera);
      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      if (bikeGroup) disposeObjectTree(bikeGroup);
      plinth.geometry.dispose();
      (plinth.material as THREE.Material).dispose();
      shadowTex.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={mountRef}
      data-testid="garage-preview-canvas"
      className="h-full w-full min-h-[200px]"
    />
  );
};
