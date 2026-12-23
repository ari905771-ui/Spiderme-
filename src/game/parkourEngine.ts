import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { audioEngine } from './audio';
import { isCssPortraitRotated } from './orientation';
import {
  animateCharacterRig,
  buildCharacterRig,
  buildCoinMesh,
  buildRobloxCloudMesh,
  buildRobloxSawahPatchMesh,
  buildRobloxTreeMesh,
  type CharacterRig,
} from './models3d';
import { generateParkourLevel, type ParkourLevelData, type ParkourPlatformDef } from './parkourLevels';
import type { AnimationClipName, PlayerSaveData } from './types';

export interface ParkourHudSnapshot {
  level: number;
  title: string;
  biomeName: string;
  difficultyLabel: string;
  progressPct: number;
  elapsedSec: number;
  coinsCollected: number;
  checkpointReached: number;
  totalCheckpoints: number;
  fallsCount: number;
  isCleared: boolean;
  rewardCoins: number;
  rewardXp: number;
  fps: number;
}

interface RuntimePlatform {
  def: ParkourPlatformDef;
  mesh: THREE.Group;
  curX: number;
  curY: number;
  curZ: number;
  prevX: number;
  prevY: number;
  prevZ: number;
  spinnerBar?: THREE.Mesh;
  flagMat?: THREE.MeshStandardMaterial;
  activated?: boolean;
}

interface RuntimeCoin {
  mesh: THREE.Group;
  x: number;
  y: number;
  z: number;
  collected: boolean;
}

interface ParkourCallbacks {
  onHudUpdate: (hud: ParkourHudSnapshot) => void;
  onLevelCleared: (result: {
    level: number;
    timeSec: number;
    coinsCollected: number;
    rewardCoins: number;
    rewardXp: number;
  }) => void;
}

function createObbySkyMat(topHex: string, horizonHex: string): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTop: { value: new THREE.Color(topHex) },
      uHorizon: { value: new THREE.Color(horizonHex) },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uTop;
      uniform vec3 uHorizon;
      varying vec3 vWorldPos;
      void main() {
        float h = clamp(normalize(vWorldPos).y * 1.4, 0.0, 1.0);
        gl_FragColor = vec4(mix(uHorizon, uTop, pow(h, 0.65)), 1.0);
      }
    `,
  });
}

function createStudBlockTexture(baseHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle classic obby/parkour stud tile pattern
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 248, 248);

  for (let gx = 32; gx < 256; gx += 64) {
    for (let gy = 32; gy < 256; gy += 64) {
      ctx.fillStyle = 'rgba(0,0,0,0.1)';
      ctx.beginPath();
      ctx.arc(gx + 2, gy + 3, 14, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.beginPath();
      ctx.arc(gx, gy, 13, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class Parkour3DEngine {
  private container: HTMLElement;
  private save: PlayerSaveData;
  private callbacks: ParkourCallbacks;
  private levelData: ParkourLevelData;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private pmremGenerator: THREE.PMREMGenerator;
  private envRenderTarget: THREE.WebGLRenderTarget;
  private isSoftwareGl = false;
  private resizeObserver: ResizeObserver;

  private playerRig: CharacterRig;
  private platforms: RuntimePlatform[] = [];
  private coins: RuntimeCoin[] = [];
  private textures: THREE.Texture[] = [];
  private portalRing: THREE.Mesh | null = null;

  // Player physics
  private px = 0;
  private py = 0.6;
  private pz = 0;
  private vx = 0;
  private vy = 0;
  private vz = 0;
  private yaw = Math.PI; // face down -Z initially
  private cameraYaw = 0;
  private grounded = false;
  private coyoteTimer = 0;
  private jumpsUsed = 0;
  private knockbackTimer = 0;
  private standingPlatform: RuntimePlatform | null = null;
  private wasAirborne = false;
  private footstepTimer = 0;

  // Spawn / Checkpoint state
  private spawnPos = new THREE.Vector3(0, 1.2, 0);
  private checkpointReached = 0;
  private fallsCount = 0;
  private coinsCollected = 0;
  private elapsedSec = 0;
  private isCleared = false;
  private finishZ = -60;

  // Input state
  private keys = new Set<string>();
  private virtualInput = { x: 0, z: 0, turnCam: 0 };
  private isDraggingCam = false;
  private lastDragX = 0;

  // Loop
  private disposed = false;
  private rafId = 0;
  private timerId = 0;
  private lastTs = 0;
  private hudThrottle = 0;
  private fpsSamples = 60;

  constructor(container: HTMLElement, save: PlayerSaveData, levelNum: number, callbacks: ParkourCallbacks) {
    this.container = container;
    this.save = save;
    this.callbacks = callbacks;
    this.levelData = generateParkourLevel(levelNum);

    const width = Math.max(320, container.clientWidth);
    const height = Math.max(240, container.clientHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: save.settings.graphicsQuality !== 'lite',
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    const maxDpr = save.settings.graphicsQuality === 'ultra' ? 2 : save.settings.graphicsQuality === 'hd' ? 1.5 : 1;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    this.renderer.setSize(width, height);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = save.settings.graphicsQuality !== 'lite';
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    const gl = this.renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const gpuStr = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
    this.isSoftwareGl = /SwiftShader|llvmpipe|Software/i.test(gpuStr);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(this.levelData.biome.fogHex, 0.0082);

    this.camera = new THREE.PerspectiveCamera(62, width / height, 0.1, 260);
    this.camera.position.set(0, 5.2, 8.2);

    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.envRenderTarget = this.pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    this.scene.environmentIntensity = 0.72;

    // Sky dome
    const skyMat = createObbySkyMat(this.levelData.biome.skyTopHex, this.levelData.biome.skyHorizonHex);
    this.scene.add(new THREE.Mesh(new THREE.SphereGeometry(200, 24, 16), skyMat));

    // Lighting
    const hemi = new THREE.HemisphereLight('#F8FAFC', '#1E293B', 0.95);
    this.scene.add(hemi);
    const sun = new THREE.DirectionalLight('#FFFFFF', 2.0);
    sun.position.set(18, 32, 16);
    sun.castShadow = save.settings.graphicsQuality !== 'lite';
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 110;
    sun.shadow.camera.left = -28;
    sun.shadow.camera.right = 28;
    sun.shadow.camera.top = 28;
    sun.shadow.camera.bottom = -28;
    this.scene.add(sun);

    // Build Level Platforms & Coins
    this.buildLevelGeometry();

    // Build Player Character (works with Fictor, Anime, Roblox, Runner, Ninja, Robot!)
    this.playerRig = buildCharacterRig(save.selectedCharacterId, save.selectedSkinId);
    this.playerRig.root.position.copy(this.spawnPos);
    this.playerRig.root.rotation.y = this.yaw;
    this.scene.add(this.playerRig.root);

    // Bind input listeners
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.emitHud();
    this.lastTs = performance.now();
    this.scheduleNextFrame();
  }

  private buildLevelGeometry() {
    for (const def of this.levelData.platforms) {
      const group = new THREE.Group();
      const tex = createStudBlockTexture(def.colorHex);
      this.textures.push(tex);

      const mat = new THREE.MeshStandardMaterial({
        map: tex,
        roughness: def.kind === 'lava' ? 0.3 : 0.48,
        metalness: this.levelData.biome.surface === 'metal' ? 0.35 : 0.08,
        emissive: def.kind === 'lava' ? new THREE.Color('#EF4444') : new THREE.Color('#000000'),
        emissiveIntensity: def.kind === 'lava' ? 0.65 : 0,
      });

      const body = new THREE.Mesh(new THREE.BoxGeometry(def.w, def.h, def.d), mat);
      body.receiveShadow = true;
      body.castShadow = true;
      group.add(body);

      const rt: RuntimePlatform = {
        def,
        mesh: group,
        curX: def.x,
        curY: def.y,
        curZ: def.z,
        prevX: def.x,
        prevY: def.y,
        prevZ: def.z,
      };

      // Special landmark props per platform type
      if (def.kind === 'bounce') {
        const pad = new THREE.Mesh(
          new THREE.CylinderGeometry(Math.min(def.w, def.d) * 0.36, Math.min(def.w, def.d) * 0.42, 0.24, 18),
          new THREE.MeshStandardMaterial({ color: '#FACC15', emissive: '#F59E0B', emissiveIntensity: 0.75, roughness: 0.2 })
        );
        pad.position.y = def.h * 0.5 + 0.1;
        group.add(pad);
      } else if (def.kind === 'checkpoint') {
        const pole = new THREE.Mesh(
          new THREE.CylinderGeometry(0.08, 0.08, 2.5, 10),
          new THREE.MeshStandardMaterial({ color: '#E2E8F0', metalness: 0.7, roughness: 0.3 })
        );
        pole.position.set(def.w * 0.34, def.h * 0.5 + 1.25, 0);
        const flagMat = new THREE.MeshStandardMaterial({
          color: '#F59E0B',
          emissive: '#F59E0B',
          emissiveIntensity: 0.35,
          roughness: 0.4,
        });
        const flag = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.52, 0.1), flagMat);
        flag.position.set(def.w * 0.34 - 0.44, def.h * 0.5 + 2.15, 0);
        group.add(pole, flag);
        rt.flagMat = flagMat;
      } else if (def.kind === 'spinner') {
        const hub = new THREE.Mesh(
          new THREE.CylinderGeometry(0.28, 0.35, 0.85, 12),
          new THREE.MeshStandardMaterial({ color: '#0F172A', metalness: 0.7, roughness: 0.3 })
        );
        hub.position.y = def.h * 0.5 + 0.42;
        const barLen = Math.max(def.w, def.d) * 0.92;
        const bar = new THREE.Mesh(
          new THREE.BoxGeometry(barLen, 0.28, 0.28),
          new THREE.MeshStandardMaterial({ color: '#EF4444', emissive: '#DC2626', emissiveIntensity: 0.65, roughness: 0.25 })
        );
        bar.position.y = def.h * 0.5 + 0.62;
        group.add(hub, bar);
        rt.spinnerBar = bar;
      } else if (def.kind === 'lava') {
        const strip = new THREE.Mesh(
          new THREE.BoxGeometry(def.w * 0.7, 0.18, def.d * 0.38),
          new THREE.MeshStandardMaterial({ color: '#EF4444', emissive: '#F97316', emissiveIntensity: 1.0, roughness: 0.2 })
        );
        strip.position.y = def.h * 0.5 + 0.06;
        group.add(strip);
      } else if (def.kind === 'finish') {
        this.finishZ = def.z;
        const archMat = new THREE.MeshStandardMaterial({
          color: '#FACC15',
          emissive: '#F59E0B',
          emissiveIntensity: 0.65,
          metalness: 0.6,
          roughness: 0.25,
        });
        const ring = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.22, 12, 32), archMat);
        ring.position.set(0, def.h * 0.5 + 2.2, 0);
        const core = new THREE.Mesh(
          new THREE.CircleGeometry(1.88, 28),
          new THREE.MeshBasicMaterial({ color: '#38BDF8', transparent: true, opacity: 0.35, side: THREE.DoubleSide })
        );
        core.position.set(0, def.h * 0.5 + 2.2, 0);
        group.add(ring, core);
        this.portalRing = ring;
      }

      if (def.hasCoins) {
        const cMesh = buildCoinMesh();
        const cy = def.y + def.h * 0.5 + 0.95;
        cMesh.position.set(def.x, cy, def.z);
        this.scene.add(cMesh);
        this.coins.push({ mesh: cMesh, x: def.x, y: cy, z: def.z, collected: false });
      }

      group.position.set(def.x, def.y, def.z);
      this.scene.add(group);
      this.platforms.push(rt);
    }

    // Scenic Roblox-style green valley: tiered sawah rice fields, blocky green trees & drifting clouds
    const valleyY = this.levelData.killY + 2.2;
    const courseLen = Math.max(40, Math.abs(this.finishZ) + 28);
    const grassBlockMat = new THREE.MeshStandardMaterial({
      color: '#22C55E',
      roughness: 0.85,
      metalness: 0.02,
    });
    const dirtBlockMat = new THREE.MeshStandardMaterial({
      color: '#78350F',
      roughness: 0.92,
      metalness: 0.02,
    });

    // Endless green grass floor way below the sawah terraces
    const baseFloor = new THREE.Mesh(new THREE.BoxGeometry(160, 2, courseLen + 90), grassBlockMat);
    baseFloor.position.set(0, valleyY - 1.4, -courseLen * 0.45);
    baseFloor.receiveShadow = true;
    this.scene.add(baseFloor);

    // Tiered sawah (rice field) terraces flanking both sides of the Obby course
    const terraceCount = Math.max(5, Math.floor(courseLen / 14));
    for (let i = 0; i < terraceCount; i += 1) {
      const zPos = 8 - i * 15;
      [-1, 1].forEach((side) => {
        const sawah = buildRobloxSawahPatchMesh(16, 13);
        const stepElev = (i % 3) * 0.9 + (side > 0 ? 0.5 : 0);
        sawah.position.set(side * (16.5 + (i % 2) * 3.5), valleyY + stepElev, zPos);
        this.scene.add(sawah);
      });
    }

    // Lush blocky green Roblox trees on side floating islands + valley borders
    for (let i = 0; i < 20; i += 1) {
      const side = i % 2 === 0 ? -1 : 1;
      const zPos = 6 - i * (courseLen / 16);
      const xPos = side * (12 + (i % 3) * 4.5);
      const yIsland = -2.2 + (i % 4) * 2.1;

      const dirt = new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.2, 5.2), dirtBlockMat);
      dirt.position.set(xPos, yIsland - 1.2, zPos);
      const grassTop = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.55, 5.4), grassBlockMat);
      grassTop.position.set(xPos, yIsland + 0.1, zPos);
      grassTop.receiveShadow = true;
      const tree = buildRobloxTreeMesh(i);
      tree.position.set(xPos, yIsland + 0.35, zPos);
      tree.scale.setScalar(0.9 + (i % 3) * 0.18);
      this.scene.add(dirt, grassTop, tree);
    }

    // Blocky white Roblox clouds floating overhead
    for (let i = 0; i < 10; i += 1) {
      const cloud = buildRobloxCloudMesh();
      const side = i % 2 === 0 ? -1 : 1;
      cloud.position.set(side * (12 + (i % 4) * 7), 18 + (i % 3) * 4.5, -i * (courseLen / 9));
      this.scene.add(cloud);
    }
  }

  private handleKeyDown = (e: KeyboardEvent) => {
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'w', 'a', 's', 'd'].includes(k)) {
      e.preventDefault();
    }
    this.keys.add(k);
    if (k === ' ') this.triggerJump();
    if (k === 'r') this.respawnAtCheckpoint();
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.key.toLowerCase());
  };

  private handlePointerDown = (e: PointerEvent) => {
    this.isDraggingCam = true;
    this.lastDragX = isCssPortraitRotated() ? e.clientY : e.clientX;
  };

  private handlePointerMove = (e: PointerEvent) => {
    if (!this.isDraggingCam) return;
    const coord = isCssPortraitRotated() ? e.clientY : e.clientX;
    const dx = coord - this.lastDragX;
    this.lastDragX = coord;
    this.cameraYaw -= dx * 0.0065;
  };

  private handlePointerUp = () => {
    this.isDraggingCam = false;
  };

  public setVirtualInput(x: number, z: number) {
    this.virtualInput.x = x;
    this.virtualInput.z = z;
  }

  public setCameraTurn(dir: number) {
    this.virtualInput.turnCam = dir;
  }

  public triggerJump() {
    if (this.isCleared) return;
    const maxJumps =
      this.save.selectedCharacterId === 'ninja' || this.save.selectedCharacterId === 'anime' ? 2 : 1;
    if (this.grounded || this.coyoteTimer > 0 || this.jumpsUsed < maxJumps) {
      const isDouble = !this.grounded && this.coyoteTimer <= 0;
      this.vy = isDouble ? 12.2 : 14.0;
      this.grounded = false;
      this.coyoteTimer = 0;
      this.jumpsUsed = isDouble ? Math.max(2, this.jumpsUsed + 1) : 1;
      this.standingPlatform = null;
      audioEngine.playJump();
    }
  }

  public respawnAtCheckpoint() {
    this.px = this.spawnPos.x;
    this.py = this.spawnPos.y + 0.5;
    this.pz = this.spawnPos.z;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.grounded = false;
    this.jumpsUsed = 0;
    this.standingPlatform = null;
    this.fallsCount += 1;
    this.emitHud();
  }

  private emitHud() {
    const distStart = Math.max(0.01, Math.abs(this.finishZ));
    const progressPct = this.isCleared ? 100 : Math.max(0, Math.min(99, Math.round((Math.max(0, -this.pz) / distStart) * 100)));
    this.callbacks.onHudUpdate({
      level: this.levelData.level,
      title: this.levelData.title,
      biomeName: this.levelData.biome.name,
      difficultyLabel: this.levelData.difficultyLabel,
      progressPct,
      elapsedSec: this.elapsedSec,
      coinsCollected: this.coinsCollected,
      checkpointReached: this.checkpointReached,
      totalCheckpoints: this.levelData.totalCheckpoints,
      fallsCount: this.fallsCount,
      isCleared: this.isCleared,
      rewardCoins: this.levelData.rewardCoins,
      rewardXp: this.levelData.rewardXp,
      fps: Math.round(this.fpsSamples),
    });
  }

  private stepSimulation(dt: number) {
    if (!this.isCleared) {
      this.elapsedSec += dt;
    }

    // Update moving platforms & spinners
    for (const rt of this.platforms) {
      rt.prevX = rt.curX;
      rt.prevY = rt.curY;
      rt.prevZ = rt.curZ;

      if (rt.def.kind === 'moving_x' && rt.def.moveAmp && rt.def.moveSpeed) {
        rt.curX = rt.def.x + Math.sin(this.elapsedSec * rt.def.moveSpeed + (rt.def.phase || 0)) * rt.def.moveAmp;
        rt.mesh.position.x = rt.curX;
      } else if (rt.def.kind === 'moving_y' && rt.def.moveAmp && rt.def.moveSpeed) {
        rt.curY = rt.def.y + Math.sin(this.elapsedSec * rt.def.moveSpeed + (rt.def.phase || 0)) * rt.def.moveAmp;
        rt.mesh.position.y = rt.curY;
      }

      if (rt.spinnerBar && rt.def.spinSpeed) {
        rt.spinnerBar.rotation.y += rt.def.spinSpeed * dt;
      }
    }

    // Portal spin
    if (this.portalRing) {
      this.portalRing.rotation.z += dt * 1.4;
    }

    // Camera turn controls
    if (this.keys.has('q')) this.cameraYaw += dt * 1.8;
    if (this.keys.has('e')) this.cameraYaw -= dt * 1.8;
    if (this.virtualInput.turnCam !== 0) {
      this.cameraYaw += this.virtualInput.turnCam * dt * 1.8;
    }

    // Gather directional input relative to camera yaw
    let inX = this.virtualInput.x;
    let inZ = this.virtualInput.z;
    if (this.keys.has('a') || this.keys.has('arrowleft')) inX -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) inX += 1;
    if (this.keys.has('w') || this.keys.has('arrowup')) inZ -= 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) inZ += 1;

    const inLen = Math.hypot(inX, inZ);
    if (inLen > 1) {
      inX /= inLen;
      inZ /= inLen;
    }

    if (!this.isCleared) {
      const moveSpeed = 9.6;
      const sinY = Math.sin(this.cameraYaw);
      const cosY = Math.cos(this.cameraYaw);
      const worldMoveX = inX * cosY + inZ * sinY;
      const worldMoveZ = -inX * sinY + inZ * cosY;

      if (this.knockbackTimer > 0) {
        this.knockbackTimer = Math.max(0, this.knockbackTimer - dt);
        this.vx *= Math.pow(0.18, dt);
        this.vz *= Math.pow(0.18, dt);
      } else {
        this.vx = worldMoveX * moveSpeed;
        this.vz = worldMoveZ * moveSpeed;
      }

      // Carry player with moving platform
      if (this.standingPlatform) {
        this.px += this.standingPlatform.curX - this.standingPlatform.prevX;
        this.py += this.standingPlatform.curY - this.standingPlatform.prevY;
        this.pz += this.standingPlatform.curZ - this.standingPlatform.prevZ;
      }

      // Apply gravity & movement
      const prevPy = this.py;
      this.vy -= 32 * dt;
      this.px += this.vx * dt;
      this.pz += this.vz * dt;
      this.py += this.vy * dt;

      // Ground / platform collision resolution
      let landedPlatform: RuntimePlatform | null = null;
      const footRadius = 0.42;

      for (const rt of this.platforms) {
        const halfW = rt.def.w * 0.5 + footRadius;
        const halfD = rt.def.d * 0.5 + footRadius;
        const topY = rt.curY + rt.def.h * 0.5;

        if (Math.abs(this.px - rt.curX) <= halfW && Math.abs(this.pz - rt.curZ) <= halfD) {
          if (this.vy <= 0 && prevPy >= topY - 0.55 && this.py <= topY + 0.08) {
            this.py = topY;
            landedPlatform = rt;
            break;
          }
        }
      }

      if (landedPlatform) {
        const impactVel = Math.abs(this.vy);
        if (this.wasAirborne && impactVel > 3.2) {
          audioEngine.playLanding(Math.min(1.25, impactVel / 17), this.levelData.biome.surface);
        }
        this.vy = 0;
        this.grounded = true;
        this.coyoteTimer = 0.14;
        this.jumpsUsed = 0;
        this.wasAirborne = false;
        this.standingPlatform = landedPlatform;

        // Special platform effects
        const kind = landedPlatform.def.kind;
        if (kind === 'bounce') {
          this.vy = 19.6;
          this.grounded = false;
          this.jumpsUsed = 1;
          this.standingPlatform = null;
          audioEngine.playSpring();
        } else if (kind === 'checkpoint' && !landedPlatform.activated) {
          landedPlatform.activated = true;
          this.spawnPos.set(landedPlatform.curX, landedPlatform.curY + landedPlatform.def.h * 0.5 + 0.4, landedPlatform.curZ);
          this.checkpointReached = Math.max(this.checkpointReached, landedPlatform.def.checkpointIndex || 1);
          if (landedPlatform.flagMat) {
            landedPlatform.flagMat.color.set('#10B981');
            landedPlatform.flagMat.emissive.set('#10B981');
            landedPlatform.flagMat.emissiveIntensity = 0.85;
          }
          audioEngine.playCheckpoint();
        } else if (kind === 'lava') {
          // Safe if jumping onto edges; hot glowing middle resets player
          if (Math.abs(this.pz - landedPlatform.curZ) < landedPlatform.def.d * 0.2 && Math.abs(this.px - landedPlatform.curX) < landedPlatform.def.w * 0.36) {
            audioEngine.playHit();
            this.respawnAtCheckpoint();
          }
        } else if (kind === 'finish' && !this.isCleared) {
          this.isCleared = true;
          audioEngine.playLevelClear();
          this.callbacks.onLevelCleared({
            level: this.levelData.level,
            timeSec: Number(this.elapsedSec.toFixed(2)),
            coinsCollected: this.coinsCollected,
            rewardCoins: this.levelData.rewardCoins,
            rewardXp: this.levelData.rewardXp,
          });
          this.emitHud();
        }
      } else {
        this.grounded = false;
        this.standingPlatform = null;
        this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
        if (this.vy < -1.5) this.wasAirborne = true;
      }

      // Spinner sweep bar collision
      for (const rt of this.platforms) {
        if (!rt.spinnerBar || this.knockbackTimer > 0.08) continue;
        const topY = rt.curY + rt.def.h * 0.5;
        if (Math.abs(this.py - topY) < 1.1) {
          const dx = this.px - rt.curX;
          const dz = this.pz - rt.curZ;
          const barLen = Math.max(rt.def.w, rt.def.d) * 0.46;
          const distCenter = Math.hypot(dx, dz);
          if (distCenter < barLen) {
            const ang = rt.spinnerBar.rotation.y;
            const localPerp = Math.abs(-Math.sin(ang) * dx + Math.cos(ang) * dz);
            if (localPerp < 0.42) {
              audioEngine.playHit();
              const nx = distCenter > 0.01 ? dx / distCenter : 1;
              const nz = distCenter > 0.01 ? dz / distCenter : 0;
              this.vx = nx * 13;
              this.vz = nz * 13;
              this.vy = 6.5;
              this.grounded = false;
              this.knockbackTimer = 0.28;
            }
          }
        }
      }

      // Respawn if fell below kill plane
      if (this.py < this.levelData.killY) {
        audioEngine.playHit();
        this.respawnAtCheckpoint();
      }
    }

    // Coin collection
    for (const c of this.coins) {
      if (c.collected) continue;
      c.mesh.rotation.y += dt * 3.1;
      if (Math.hypot(this.px - c.x, this.py + 0.9 - c.y, this.pz - c.z) < 1.35) {
        c.collected = true;
        c.mesh.visible = false;
        this.coinsCollected += 1;
        audioEngine.playCoin();
      }
    }

    // Smoothly turn character rig to face actual movement direction!
    const horizSpeed = Math.hypot(this.vx, this.vz);
    if (horizSpeed > 0.6 && !this.isCleared) {
      const targetYaw = Math.atan2(this.vx, this.vz);
      let diff = targetYaw - this.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.yaw += diff * Math.min(1, dt * 13);
    }

    this.playerRig.root.position.set(this.px, this.py, this.pz);
    this.playerRig.root.rotation.set(0, this.yaw, 0);

    let clip: AnimationClipName = 'Idle';
    if (this.isCleared) clip = 'Victory';
    else if (!this.grounded) clip = this.vy > 0 ? 'Jump' : 'Fall';
    else if (horizSpeed > 0.65) clip = 'Run';
    animateCharacterRig(this.playerRig, clip, this.elapsedSec, dt);

    // Synced footstep foley when running on Obby blocks
    if (this.grounded && horizSpeed > 1.2 && !this.isCleared) {
      this.footstepTimer += dt;
      if (this.footstepTimer >= 0.23) {
        this.footstepTimer = 0;
        audioEngine.playFootstep(this.levelData.biome.surface, 0.85);
      }
    } else {
      this.footstepTimer = 0.08;
    }

    // Smooth third-person orbit camera behind player
    const camDist = 8.4;
    const camHeight = 4.6;
    const targetCamX = this.px + Math.sin(this.cameraYaw) * camDist;
    const targetCamY = this.py + camHeight;
    const targetCamZ = this.pz + Math.cos(this.cameraYaw) * camDist;
    const damp = Math.min(1, dt * 8.5);
    this.camera.position.x += (targetCamX - this.camera.position.x) * damp;
    this.camera.position.y += (targetCamY - this.camera.position.y) * damp;
    this.camera.position.z += (targetCamZ - this.camera.position.z) * damp;
    this.camera.lookAt(this.px, this.py + 1.4, this.pz);

    this.hudThrottle += dt;
    if (this.hudThrottle >= 0.1) {
      this.hudThrottle = 0;
      this.emitHud();
    }
  }

  private scheduleNextFrame() {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.timerId = window.setTimeout(this.tick, 0);
    } else {
      this.rafId = window.requestAnimationFrame(this.tick);
    }
  }

  private tick = (now = performance.now()) => {
    if (this.disposed) return;
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTs) / 1000));
    this.lastTs = now;
    this.fpsSamples = this.fpsSamples * 0.9 + (1 / Math.max(0.005, dt)) * 0.1;

    this.stepSimulation(dt);
    this.renderer.render(this.scene, this.camera);
    this.scheduleNextFrame();
  };

  private handleResize() {
    if (this.disposed) return;
    const width = Math.max(320, this.container.clientWidth);
    const height = Math.max(240, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  public dispose() {
    this.disposed = true;
    window.cancelAnimationFrame(this.rafId);
    window.clearTimeout(this.timerId);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    this.resizeObserver.disconnect();

    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      if (mesh.material) {
        if (Array.isArray(mesh.material)) mesh.material.forEach((m) => m.dispose());
        else mesh.material.dispose();
      }
    });
    this.textures.forEach((t) => t.dispose());
    this.envRenderTarget.dispose();
    this.pmremGenerator.dispose();
    this.renderer.dispose();
    this.container.innerHTML = '';
  }
}
