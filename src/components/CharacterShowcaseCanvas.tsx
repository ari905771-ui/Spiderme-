import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { getHoverboardDef, getPetDef } from '../game/characters';
import {
  animateCharacterRig,
  buildCharacterRig,
  buildHoverboardMesh,
  buildPetMesh,
  gltfRegistry,
} from '../game/models3d';
import type { AnimationClipName, CharacterId } from '../game/types';

interface CharacterShowcaseCanvasProps {
  characterId: CharacterId;
  skinId: string;
  hoverboardId?: string;
  showHoverboard?: boolean;
  petId?: string | null;
  clip?: AnimationClipName;
  className?: string;
}

export function CharacterShowcaseCanvas({
  characterId,
  skinId,
  hoverboardId = 'board_sky',
  showHoverboard = false,
  petId = null,
  clip = 'Idle',
  className = '',
}: CharacterShowcaseCanvasProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const clipRef = useRef<AnimationClipName>(clip);
  clipRef.current = clip;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let disposed = false;
    const width = Math.max(220, host.clientWidth);
    const height = Math.max(220, host.clientHeight);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;

    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const gpuStr = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
    const isSoftwareGl = /SwiftShader|llvmpipe|Software/i.test(gpuStr);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.85;

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 40);
    camera.position.set(0, 1.45, 4.15);
    camera.lookAt(0, 1.0, 0);

    const hemi = new THREE.HemisphereLight('#E0F2FE', '#0F172A', 1.1);
    const keyLight = new THREE.DirectionalLight('#FFFFFF', 2.2);
    keyLight.position.set(3, 5, 4);
    const rimLight = new THREE.DirectionalLight('#38BDF8', 1.4);
    rimLight.position.set(-3.5, 3, -3);
    scene.add(hemi, keyLight, rimLight);

    // Pedestal disc
    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(1.05, 1.15, 0.14, 32),
      new THREE.MeshStandardMaterial({ color: '#0F172A', metalness: 0.65, roughness: 0.28 })
    );
    pedestal.position.y = -0.07;
    const pedRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.06, 0.025, 10, 48),
      new THREE.MeshBasicMaterial({ color: '#38BDF8' })
    );
    pedRing.rotation.x = Math.PI / 2;
    pedRing.position.y = 0.01;
    scene.add(pedestal, pedRing);

    const stage = new THREE.Group();
    scene.add(stage);

    let rig = buildCharacterRig(characterId, skinId);
    if (showHoverboard) {
      rig.hoverboardMount.add(buildHoverboardMesh(getHoverboardDef(hoverboardId)));
      rig.hoverboardMount.visible = true;
    }
    stage.add(rig.root);

    const petDef = getPetDef(petId);
    let petMesh: THREE.Group | null = null;
    if (petDef) {
      petMesh = buildPetMesh(petDef);
      petMesh.position.set(-0.92, 1.05, 0.15);
      stage.add(petMesh);
    }

    const unsubGltf = gltfRegistry.subscribe(() => {
      stage.remove(rig.root);
      rig = buildCharacterRig(characterId, skinId);
      if (showHoverboard) {
        rig.hoverboardMount.add(buildHoverboardMesh(getHoverboardDef(hoverboardId)));
        rig.hoverboardMount.visible = true;
      }
      stage.add(rig.root);
    });

    // Drag to rotate 360°
    let dragging = false;
    let lastX = 0;
    let yaw = 0.35;

    const onPointerDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!dragging) return;
      yaw += (e.clientX - lastX) * 0.012;
      lastX = e.clientX;
    };
    const onPointerUp = () => {
      dragging = false;
    };

    const dom = renderer.domElement;
    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    const ro = new ResizeObserver(() => {
      if (disposed || !host) return;
      const w = Math.max(200, host.clientWidth);
      const h = Math.max(200, host.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(host);

    let rafId = 0;
    let timerId = 0;
    let lastTs = performance.now();
    let elapsed = 0;

    const renderLoop = (now = performance.now()) => {
      if (disposed) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      elapsed += dt;

      if (!dragging) yaw += dt * 0.45;
      stage.rotation.y = yaw;

      animateCharacterRig(rig, clipRef.current, elapsed, dt);
      if (petMesh) {
        petMesh.position.y = 1.08 + Math.sin(elapsed * 3.8) * 0.1;
        petMesh.rotation.y = Math.sin(elapsed * 1.8) * 0.3;
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        timerId = window.setTimeout(renderLoop, 0);
      } else {
        rafId = window.requestAnimationFrame(renderLoop);
      }
    };

    renderLoop();

    return () => {
      disposed = true;
      unsubGltf();
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
      ro.disconnect();
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);

      scene.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        if (m.material) {
          if (Array.isArray(m.material)) m.material.forEach((mt) => mt.dispose());
          else m.material.dispose();
        }
      });
      envTarget.dispose();
      pmrem.dispose();
      renderer.dispose();
      host.innerHTML = '';
    };
  }, [characterId, skinId, hoverboardId, showHoverboard, petId]);

  return <div ref={hostRef} className={`cursor-grab active:cursor-grabbing ${className}`} />;
}
