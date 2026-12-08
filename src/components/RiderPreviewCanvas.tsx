import React, { useEffect, useRef, useState } from 'react';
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

interface RiderPreviewCanvasProps {
  bikeId: string;
  riderIdentity: RiderIdentity;
}

type PreviewAngle = 'back' | 'threeQuarter' | 'spin';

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

export const RiderPreviewCanvas: React.FC<RiderPreviewCanvasProps> = ({
  bikeId,
  riderIdentity,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [angleMode, setAngleMode] = useState<PreviewAngle>('back');

  const bikeIdRef = useRef(bikeId);
  bikeIdRef.current = bikeId;
  const identityRef = useRef(riderIdentity);
  identityRef.current = riderIdentity;
  const angleModeRef = useRef<PreviewAngle>(angleMode);
  angleModeRef.current = angleMode;

  const dragYawRef = useRef(0);
  const isDraggingRef = useRef(false);
  const lastPointerXRef = useRef(0);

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
    const h = container.clientHeight || 240;
    renderer.setSize(w, h);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(40, w / Math.max(1, h), 0.1, 40);
    // Focus directly on the rider's upper back & motorcycle tail from rear chase perspective
    camera.position.set(0.25, 1.56, 2.05);
    camera.lookAt(0, 1.12, 0.05);

    const hemi = new THREE.HemisphereLight(0xbae6fd, 0x1e293b, 0.95);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(0xfffbeb, 1.65);
    key.position.set(2.5, 5, 4);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x38bdf8, 0.9);
    rim.position.set(-3, 3, -2);
    scene.add(rim);

    // Showroom turntable disc
    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(1.5, 1.6, 0.14, 32),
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
      const nh = Math.max(1, container.clientHeight || 240);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    });
    ro.observe(container);

    let frameId = 0;
    let disposed = false;
    let last = performance.now();
    let elapsed = 0;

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
      elapsed += dt;

      if (bikeGroup) {
        const mode = angleModeRef.current;
        if (!isDraggingRef.current) {
          if (mode === 'spin') {
            dragYawRef.current += dt * 0.55;
          } else {
            const targetYaw =
              mode === 'back'
                ? Math.sin(elapsed * 0.9) * 0.14
                : 0.45 + Math.sin(elapsed * 0.8) * 0.14;
            dragYawRef.current = THREE.MathUtils.damp(
              dragYawRef.current,
              targetYaw,
              4,
              dt
            );
          }
        }
        bikeGroup.rotation.y = dragYawRef.current;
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
    <div className="relative h-full w-full min-h-[210px] select-none">
      <div
        ref={mountRef}
        data-testid="rider-preview-canvas"
        className="touch-control h-full w-full cursor-grab active:cursor-grabbing"
        onPointerDown={(e) => {
          isDraggingRef.current = true;
          lastPointerXRef.current = e.clientX;
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // ignore
          }
        }}
        onPointerMove={(e) => {
          if (!isDraggingRef.current) return;
          const dx = e.clientX - lastPointerXRef.current;
          lastPointerXRef.current = e.clientX;
          dragYawRef.current += dx * 0.012;
        }}
        onPointerUp={(e) => {
          isDraggingRef.current = false;
          try {
            if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId);
            }
          } catch {
            // ignore
          }
        }}
        onPointerCancel={() => {
          isDraggingRef.current = false;
        }}
      />

      {/* Camera angle segmented buttons */}
      <div className="absolute bottom-2.5 right-2.5 flex items-center gap-1 rounded-lg border border-white/15 bg-slate-950/85 p-1">
        {(
          [
            { id: 'back', label: 'Back' },
            { id: 'threeQuarter', label: '3/4 Rear' },
            { id: 'spin', label: '360°' },
          ] as Array<{ id: PreviewAngle; label: string }>
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              isDraggingRef.current = false;
              setAngleMode(item.id);
            }}
            className={`rounded-md px-2.5 py-1 text-[11px] font-bold whitespace-nowrap transition-colors ${
              angleMode === item.id
                ? 'bg-amber-500 text-slate-950'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="pointer-events-none absolute bottom-2.5 left-3 text-[11px] font-medium text-slate-400">
        Drag to rotate rider
      </div>
    </div>
  );
};
