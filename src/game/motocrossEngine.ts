import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { audioEngine } from './audio';
import {
  animateCharacterRig,
  buildCharacterRig,
  buildCoinMesh,
  buildMotocrossBikeMesh,
  buildRobloxCloudMesh,
  buildRobloxSawahPatchMesh,
  buildRobloxTreeMesh,
  type CharacterRig,
  type MotocrossBikeRig,
} from './models3d';
import type { PlayerSaveData } from './types';

export type MotocrossSurface = 'TANAH' | 'LUMPUR' | 'JEMBATAN' | 'RUMPUT' | 'BOOST' | 'UDARA';

export interface MotocrossHudSnapshot {
  speedKmh: number;
  altitudeM: number;
  targetAltitudeM: number;
  progressPct: number;
  elapsedSec: number;
  coinsCollected: number;
  checkpointReached: number;
  totalCheckpoints: number;
  isSummit: boolean;
  surface: MotocrossSurface;
  fps: number;
}

interface TrackSegment {
  zStart: number;
  zEnd: number;
  yStart: number;
  yEnd: number;
  xCenter: number;
  width: number;
  kind: 'road' | 'ramp' | 'bridge' | 'boost' | 'mud' | 'checkpoint' | 'summit';
  checkpointIndex?: number;
  flagMat?: THREE.MeshStandardMaterial;
  activated?: boolean;
}

interface MudZone {
  x: number;
  z: number;
  rx: number;
  rz: number;
}

interface MotocrossCoin {
  mesh: THREE.Group;
  x: number;
  y: number;
  z: number;
  collected: boolean;
}

interface DustPuff {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  active: boolean;
}

interface MotocrossCallbacks {
  onHudUpdate: (hud: MotocrossHudSnapshot) => void;
  onSummitReached: (result: { timeSec: number; coinsCollected: number; rewardCoins: number; rewardXp: number }) => void;
}

function createSkyMat(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTop: { value: new THREE.Color('#0284C7') },
      uMid: { value: new THREE.Color('#38BDF8') },
      uHorizon: { value: new THREE.Color('#DCFCE7') },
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
      uniform vec3 uMid;
      uniform vec3 uHorizon;
      varying vec3 vWorldPos;
      void main() {
        float h = clamp(normalize(vWorldPos).y * 1.45, 0.0, 1.0);
        vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.35, h));
        col = mix(col, uTop, smoothstep(0.32, 0.95, h));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

function createDirtTrackTex(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Lush grassy shoulders
  ctx.fillStyle = '#22C55E';
  ctx.fillRect(0, 0, 512, 512);
  ctx.fillStyle = '#16A34A';
  for (let i = 0; i < 65; i += 1) {
    ctx.fillRect(Math.random() < 0.5 ? Math.random() * 44 : 464 + Math.random() * 40, Math.random() * 512, 10, 14);
  }

  // Deep reddish-brown outdoor soil base (tanah merah motocross)
  ctx.fillStyle = '#7C431A';
  ctx.fillRect(36, 0, 440, 512);
  ctx.fillStyle = '#9A5422';
  ctx.fillRect(60, 0, 392, 512);

  // Two dark packed tire ruts (bekas roda motor cross)
  ctx.fillStyle = '#5C3113';
  ctx.fillRect(140, 0, 62, 512);
  ctx.fillRect(310, 0, 62, 512);

  // Lighter sandy center crown
  ctx.fillStyle = '#B86E31';
  ctx.fillRect(216, 0, 80, 512);

  // Scattered gravel, pebbles, dirt clods & subtle knob tracks
  for (let y = 0; y < 512; y += 22) {
    ctx.fillStyle = 'rgba(42, 20, 6, 0.35)';
    ctx.fillRect(150, y, 42, 7);
    ctx.fillRect(320, y + 10, 42, 7);
  }
  for (let i = 0; i < 320; i += 1) {
    const px = 42 + Math.random() * 428;
    const py = Math.random() * 512;
    const sz = 2 + Math.random() * 5;
    ctx.fillStyle =
      Math.random() < 0.45 ? 'rgba(234, 179, 128, 0.42)' : Math.random() < 0.78 ? 'rgba(58, 28, 10, 0.42)' : 'rgba(148, 163, 184, 0.45)';
    ctx.fillRect(px, py, sz, sz);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createOutdoorMeadowTex(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Rich tropical green grass meadow
  ctx.fillStyle = '#1E9E47';
  ctx.fillRect(0, 0, 512, 512);

  // Varying grass squares (Roblox outdoor blocky feel)
  const tones = ['#22C55E', '#16A34A', '#15803D', '#4ADE80'];
  for (let gx = 0; gx < 512; gx += 64) {
    for (let gy = 0; gy < 512; gy += 64) {
      ctx.fillStyle = tones[(gx / 64 + gy / 64 * 3) % tones.length];
      ctx.globalAlpha = 0.35;
      ctx.fillRect(gx, gy, 64, 64);
    }
  }
  ctx.globalAlpha = 1;

  // Natural soil/earth patches mixed into grass
  for (let i = 0; i < 24; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(124, 67, 26, 0.55)' : 'rgba(161, 98, 7, 0.4)';
    ctx.beginPath();
    ctx.ellipse(
      Math.random() * 512,
      Math.random() * 512,
      14 + Math.random() * 26,
      10 + Math.random() * 20,
      Math.random() * Math.PI,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }

  // Tiny wildflower dots
  for (let i = 0; i < 90; i += 1) {
    ctx.fillStyle = i % 3 === 0 ? '#FEF08A' : i % 3 === 1 ? '#F8FAFC' : '#FDBA74';
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 4, 4);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 22);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createMudTex(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#5C3113';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#3B1F0C';
  ctx.beginPath();
  ctx.ellipse(128, 128, 108, 86, 0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#291508';
  ctx.beginPath();
  ctx.ellipse(120, 124, 78, 58, -0.1, 0, Math.PI * 2);
  ctx.fill();
  // Wet sheen streaks
  ctx.fillStyle = 'rgba(180, 140, 110, 0.28)';
  ctx.fillRect(72, 92, 48, 8);
  ctx.fillRect(110, 138, 62, 6);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRaceBannerTex(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const size = 32;
  for (let y = 0; y < 128; y += size) {
    for (let x = 0; x < 512; x += size) {
      ctx.fillStyle = (x / size + y / size) % 2 === 0 ? '#FFFFFF' : '#111827';
      ctx.fillRect(x, y, size, size);
    }
  }
  ctx.fillStyle = 'rgba(234, 88, 12, 0.88)';
  ctx.fillRect(116, 22, 280, 84);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 48px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('MX CROSS', 256, 65);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildHayBaleMesh(): THREE.Group {
  const g = new THREE.Group();
  const hayMat = new THREE.MeshStandardMaterial({ color: '#EAB308', roughness: 0.95 });
  const ropeMat = new THREE.MeshStandardMaterial({ color: '#92400E', roughness: 0.85 });
  const bale = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.9, 1.0), hayMat);
  bale.position.y = 0.45;
  bale.castShadow = true;
  const s1 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.94, 1.04), ropeMat);
  s1.position.set(-0.45, 0.45, 0);
  const s2 = s1.clone();
  s2.position.x = 0.45;
  g.add(bale, s1, s2);
  return g;
}

function buildTireStackMesh(): THREE.Group {
  const g = new THREE.Group();
  const tireMat = new THREE.MeshStandardMaterial({ color: '#1F2937', roughness: 0.85 });
  const redMat = new THREE.MeshStandardMaterial({ color: '#EF4444', roughness: 0.7 });
  for (let i = 0; i < 3; i += 1) {
    const t = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.2, 8, 14), i === 1 ? redMat : tireMat);
    t.rotation.x = Math.PI / 2;
    t.position.y = 0.2 + i * 0.36;
    t.castShadow = true;
    g.add(t);
  }
  return g;
}

function buildSaungGazeboMesh(): THREE.Group {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: '#92400E', roughness: 0.85 });
  const thatchMat = new THREE.MeshStandardMaterial({ color: '#CA8A04', roughness: 0.95 });
  const deck = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.5, 4.2), woodMat);
  deck.position.y = 0.5;
  deck.castShadow = true;
  g.add(deck);
  [-1.7, 1.7].forEach((px) => {
    [-1.7, 1.7].forEach((pz) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.0, 0.28), woodMat);
      post.position.set(px, 1.7, pz);
      post.castShadow = true;
      g.add(post);
    });
  });
  const roof = new THREE.Mesh(new THREE.ConeGeometry(3.8, 2.2, 4), thatchMat);
  roof.position.y = 4.1;
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = true;
  g.add(roof);
  return g;
}

function buildPaddockTentMesh(): THREE.Group {
  const g = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({ color: '#E2E8F0', metalness: 0.6, roughness: 0.35 });
  const canopyMat = new THREE.MeshStandardMaterial({ color: '#EA580C', roughness: 0.55 });
  [-2.6, 2.6].forEach((px) => {
    [-1.8, 1.8].forEach((pz) => {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.1, 0.18), poleMat);
      p.position.set(px, 1.55, pz);
      g.add(p);
    });
  });
  const roof = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.45, 4.2), canopyMat);
  roof.position.y = 3.2;
  roof.castShadow = true;
  const trim = new THREE.Mesh(
    new THREE.BoxGeometry(5.9, 0.25, 4.3),
    new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.6 })
  );
  trim.position.y = 2.95;
  g.add(roof, trim);
  return g;
}

function buildBoulderClusterMesh(seed: number): THREE.Group {
  const g = new THREE.Group();
  const rockMat = new THREE.MeshStandardMaterial({ color: '#64748B', roughness: 0.95 });
  const mossMat = new THREE.MeshStandardMaterial({ color: '#16A34A', roughness: 0.9 });
  const r1 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.3 + (seed % 3) * 0.45, 0), rockMat);
  r1.scale.set(1.2, 0.8, 1.0);
  r1.position.y = 0.7;
  r1.castShadow = true;
  const r2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.85, 0), rockMat);
  r2.position.set(1.1, 0.42, 0.5);
  const moss = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.22, 1.0), mossMat);
  moss.position.set(0, 1.5, 0);
  g.add(r1, r2, moss);
  return g;
}

function buildBushMesh(): THREE.Group {
  const g = new THREE.Group();
  const mat1 = new THREE.MeshStandardMaterial({ color: '#15803D', roughness: 0.88 });
  const mat2 = new THREE.MeshStandardMaterial({ color: '#22C55E', roughness: 0.86 });
  const b1 = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.95, 1.3), mat1);
  b1.position.y = 0.48;
  const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.7, 0.95), mat2);
  b2.position.set(0.55, 0.85, -0.2);
  g.add(b1, b2);
  return g;
}

export class MountainMotocrossEngine {
  private container: HTMLElement;
  private save: PlayerSaveData;
  private callbacks: MotocrossCallbacks;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private pmremGenerator: THREE.PMREMGenerator;
  private envRenderTarget: THREE.WebGLRenderTarget;
  private isSoftwareGl = false;
  private resizeObserver: ResizeObserver;

  private bikeRig: MotocrossBikeRig;
  private riderRig: CharacterRig;
  private segments: TrackSegment[] = [];
  private mudZones: MudZone[] = [];
  private coins: MotocrossCoin[] = [];
  private dusts: DustPuff[] = [];
  private textures: THREE.Texture[] = [];
  private trophyMesh: THREE.Mesh | null = null;
  private riverTex: THREE.CanvasTexture | null = null;

  // Bike physics state (climbs along -Z, upward in +Y!)
  private px = 0;
  private py = 0;
  private pz = 0;
  private speed = 0;
  private vy = 0;
  private lateralVel = 0;
  private leanAngle = 0;
  private pitchAngle = 0;
  private wheelAngle = 0;
  private grounded = true;
  private wasAirborne = false;
  private activeSurface: MotocrossSurface = 'TANAH';
  private elapsedSec = 0;
  private coinsCollected = 0;
  private isSummit = false;
  private targetAltitudeM = 52;
  private finishZ = -310;
  private totalCheckpoints = 0;
  private checkpointReached = 0;
  private spawnPos = new THREE.Vector3(0, 0.5, 0);

  // Audio/VFX timers
  private dustTimer = 0;
  private skidTimer = 0;
  private hudThrottle = 0;
  private fpsSamples = 60;
  private engineBooted = false;

  // Inputs
  private keys = new Set<string>();
  private virtualInput = { throttle: 0, steer: 0 };

  // Loop
  private disposed = false;
  private rafId = 0;
  private timerId = 0;
  private lastTs = 0;

  constructor(container: HTMLElement, save: PlayerSaveData, callbacks: MotocrossCallbacks) {
    this.container = container;
    this.save = save;
    this.callbacks = callbacks;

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
    this.scene.fog = new THREE.FogExp2('#BAE6FD', 0.0046);

    this.camera = new THREE.PerspectiveCamera(64, width / height, 0.1, 420);
    this.camera.position.set(0, 5.2, 10.5);

    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.envRenderTarget = this.pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    this.scene.environmentIntensity = 0.72;

    // Bright outdoor tropical sky
    this.scene.add(new THREE.Mesh(new THREE.SphereGeometry(340, 24, 16), createSkyMat()));

    // Natural outdoor daylight + warm bounce
    const hemi = new THREE.HemisphereLight('#E0F2FE', '#3F6212', 1.05);
    this.scene.add(hemi);
    const sun = new THREE.DirectionalLight('#FFF7ED', 2.15);
    sun.position.set(34, 62, 28);
    sun.castShadow = save.settings.graphicsQuality !== 'lite';
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 200;
    sun.shadow.camera.left = -60;
    sun.shadow.camera.right = 60;
    sun.shadow.camera.top = 60;
    sun.shadow.camera.bottom = -60;
    this.scene.add(sun);

    this.buildOutdoorMotocrossWorld();

    // Motocross dirt bike + equipped Character Rig sitting on the seat!
    this.bikeRig = buildMotocrossBikeMesh('#EA580C');
    this.bikeRig.group.rotation.y = Math.PI;
    this.riderRig = buildCharacterRig(save.selectedCharacterId, save.selectedSkinId);
    this.bikeRig.riderSeat.add(this.riderRig.root);
    this.scene.add(this.bikeRig.group);

    // Surface-aware dust / mud / grass particle pool
    const puffGeo = new THREE.BoxGeometry(0.28, 0.28, 0.28);
    for (let i = 0; i < 48; i += 1) {
      const mat = new THREE.MeshBasicMaterial({ color: '#B45309', transparent: true, opacity: 0.78 });
      const m = new THREE.Mesh(puffGeo, mat);
      m.visible = false;
      this.scene.add(m);
      this.dusts.push({ mesh: m, mat, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.45, active: false });
    }

    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.tryBootEngineAudio();
    this.emitHud();
    this.lastTs = performance.now();
    this.scheduleNextFrame();
  }

  private tryBootEngineAudio() {
    if (this.engineBooted || this.disposed) return;
    audioEngine.unlock();
    audioEngine.startMotocrossEngine();
    this.engineBooted = true;
  }

  private buildOutdoorMotocrossWorld() {
    const roadTex = createDirtTrackTex();
    const meadowTex = createOutdoorMeadowTex();
    const mudTex = createMudTex();
    const bannerTex = createRaceBannerTex();
    this.textures.push(roadTex, meadowTex, mudTex, bannerTex);

    const roadMat = new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.88, metalness: 0.02 });
    const meadowMat = new THREE.MeshStandardMaterial({ map: meadowTex, roughness: 0.92, metalness: 0.02 });
    const soilMat = new THREE.MeshStandardMaterial({ color: '#7C431A', roughness: 0.95, metalness: 0.02 });
    const mudMat = new THREE.MeshStandardMaterial({ map: mudTex, roughness: 0.24, metalness: 0.08 });
    const woodMat = new THREE.MeshStandardMaterial({ color: '#854D0E', roughness: 0.85, metalness: 0.04 });
    const boostMat = new THREE.MeshStandardMaterial({
      color: '#FACC15',
      emissive: '#EA580C',
      emissiveIntensity: 0.65,
      roughness: 0.28,
    });
    const cliffMat = new THREE.MeshStandardMaterial({ color: '#57534E', roughness: 0.95 });
    const hillGreenMat = new THREE.MeshStandardMaterial({ color: '#15803D', roughness: 0.92 });
    const bannerMat = new THREE.MeshStandardMaterial({ map: bannerTex, roughness: 0.6, side: THREE.DoubleSide });

    // 1. Vast continuous outdoor meadow valley floor stretching far to the horizon
    const valleyFloor = new THREE.Mesh(new THREE.PlaneGeometry(340, 520), meadowMat);
    valleyFloor.rotation.x = -Math.PI / 2;
    valleyFloor.position.set(0, -1.6, -165);
    valleyFloor.receiveShadow = true;
    this.scene.add(valleyFloor);

    // 2. Winding mountain river cutting across the outdoor valley (near bridge segments)
    const riverCanvas = document.createElement('canvas');
    riverCanvas.width = 256;
    riverCanvas.height = 128;
    const rCtx = riverCanvas.getContext('2d')!;
    rCtx.fillStyle = '#0284C7';
    rCtx.fillRect(0, 0, 256, 128);
    rCtx.fillStyle = '#38BDF8';
    for (let i = 0; i < 16; i += 1) {
      rCtx.fillRect(Math.random() * 220, Math.random() * 120, 42, 6);
    }
    const rTex = new THREE.CanvasTexture(riverCanvas);
    rTex.wrapS = THREE.RepeatWrapping;
    rTex.wrapT = THREE.RepeatWrapping;
    rTex.repeat.set(16, 2);
    rTex.colorSpace = THREE.SRGBColorSpace;
    this.riverTex = rTex;
    this.textures.push(rTex);
    const riverMat = new THREE.MeshStandardMaterial({
      map: rTex,
      roughness: 0.15,
      metalness: 0.18,
      transparent: true,
      opacity: 0.92,
    });

    // 3. Start Paddock Arena (dirt clearing, start arch, pit tent, tire stacks, hay bales)
    const startClearing = new THREE.Mesh(new THREE.CylinderGeometry(16, 18, 0.8, 16), soilMat);
    startClearing.position.set(0, -0.45, 2);
    startClearing.receiveShadow = true;
    this.scene.add(startClearing);

    const startArchL = new THREE.Mesh(
      new THREE.BoxGeometry(0.6, 5.2, 0.6),
      new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.5 })
    );
    startArchL.position.set(-5.8, 2.5, -2);
    const startArchR = startArchL.clone();
    startArchR.position.x = 5.8;
    const startBanner = new THREE.Mesh(new THREE.BoxGeometry(12.2, 1.5, 0.35), bannerMat);
    startBanner.position.set(0, 4.9, -2);
    this.scene.add(startArchL, startArchR, startBanner);

    const paddockTentL = buildPaddockTentMesh();
    paddockTentL.position.set(-12.5, -0.1, 2);
    const paddockTentR = buildPaddockTentMesh();
    paddockTentR.position.set(12.5, -0.1, 2);
    this.scene.add(paddockTentL, paddockTentR);

    // 4. Construct wide 28-segment outdoor dirt mountain motocross trail!
    const totalSegs = 28;
    let curZ = 8;
    let curY = 0;
    let curX = 0;
    let cpIndex = 0;

    for (let i = 0; i < totalSegs; i += 1) {
      const segLen = i === 0 || i === totalSegs - 1 ? 14 : 11.5;
      const isCheckpoint = i > 0 && i % 7 === 0 && i < totalSegs - 1;
      const isSummit = i === totalSegs - 1;
      let kind: TrackSegment['kind'] = 'road';
      if (isSummit) kind = 'summit';
      else if (isCheckpoint) kind = 'checkpoint';
      else if (i === 5 || i === 11 || i === 18 || i === 23) kind = 'ramp';
      else if (i === 8 || i === 16 || i === 22) kind = 'bridge';
      else if (i === 4 || i === 12 || i === 20 || i === 25) kind = 'boost';
      else if (i === 3 || i === 9 || i === 15 || i === 19) kind = 'mud';

      const width = isSummit ? 16 : kind === 'bridge' ? 8.2 : 11.8;
      const rise = i === 0 ? 0 : isSummit ? 0 : kind === 'ramp' ? 3.2 : kind === 'bridge' ? 1.1 : kind === 'mud' ? 0.9 : 1.9;
      const nextZ = curZ - segLen;
      const nextY = curY + rise;
      const xShift = i === 0 || isSummit ? 0 : Math.sin(i * 0.62) * 4.5;
      const segX = Math.max(-12, Math.min(12, curX + xShift * 0.45));

      const segGroup = new THREE.Group();
      const midZ = (curZ + nextZ) * 0.5;
      const midY = (curY + nextY) * 0.5;
      const slopeLen = Math.hypot(segLen, rise);
      const slopeAngle = Math.atan2(rise, segLen);

      const mat =
        kind === 'bridge'
          ? woodMat
          : kind === 'boost'
            ? boostMat
            : isSummit
              ? new THREE.MeshStandardMaterial({ color: '#FACC15', roughness: 0.4 })
              : roadMat;

      // Primary wide dirt road slab
      const slab = new THREE.Mesh(new THREE.BoxGeometry(width, 1.0, slopeLen + 0.5), mat);
      slab.rotation.x = slopeAngle;
      slab.receiveShadow = true;
      slab.castShadow = true;
      segGroup.position.set(segX, midY - 0.5, midZ);
      segGroup.add(slab);

      // Wide earthy soil shoulders & green sloped hill embankments extending far outward!
      const moundH = Math.max(4.5, midY + 4.8);
      if (kind !== 'bridge') {
        const dirtShoulder = new THREE.Mesh(new THREE.BoxGeometry(width + 9.5, moundH, segLen + 1.8), soilMat);
        dirtShoulder.position.set(0, -moundH * 0.5 - 0.08, 0);
        dirtShoulder.receiveShadow = true;
        segGroup.add(dirtShoulder);

        const outerGrassSlope = new THREE.Mesh(new THREE.BoxGeometry(width + 26, moundH * 0.92, segLen + 2.4), meadowMat);
        outerGrassSlope.position.set(0, -moundH * 0.54 - 0.35, 0);
        outerGrassSlope.receiveShadow = true;
        segGroup.add(outerGrassSlope);
      } else {
        // Place mountain river bed cutting underneath the wooden bridge!
        const riverStrip = new THREE.Mesh(new THREE.PlaneGeometry(180, 12.5), riverMat);
        riverStrip.rotation.x = -Math.PI / 2;
        riverStrip.position.set(0, Math.max(-1.3, -moundH + 1.2), 0);
        segGroup.add(riverStrip);

        // Sturdy wooden bridge piers & side railings
        [-1, 1].forEach((side) => {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.25, slopeLen + 0.4), woodMat);
          rail.rotation.x = slopeAngle;
          rail.position.set(side * (width * 0.5 - 0.2), 1.1, 0);
          segGroup.add(rail);
          [-slopeLen * 0.35, 0, slopeLen * 0.35].forEach((pzOff) => {
            const pier = new THREE.Mesh(new THREE.BoxGeometry(0.55, moundH, 0.55), woodMat);
            pier.position.set(side * (width * 0.42), -moundH * 0.5, pzOff);
            segGroup.add(pier);
          });
        });
      }

      // Add glossy brown mud pit right onto mud segments
      if (kind === 'mud') {
        const mudXOff = (i % 2 === 0 ? -1 : 1) * 1.4;
        const mudPatch = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.16, slopeLen * 0.72), mudMat);
        mudPatch.rotation.x = slopeAngle;
        mudPatch.position.set(mudXOff, 0.54, 0);
        segGroup.add(mudPatch);
        this.mudZones.push({
          x: segX + mudXOff,
          z: midZ,
          rx: 3.3,
          rz: slopeLen * 0.38,
        });
      }

      const segData: TrackSegment = {
        zStart: curZ,
        zEnd: nextZ,
        yStart: curY,
        yEnd: nextY,
        xCenter: segX,
        width,
        kind,
      };

      // Red & white motocross boundary poles + hay bales / tire stacks along road sides
      if (kind !== 'bridge' && i > 0) {
        [-1, 1].forEach((side) => {
          const poleColor = (i + (side > 0 ? 1 : 0)) % 2 === 0 ? '#EF4444' : '#F8FAFC';
          const pole = new THREE.Mesh(
            new THREE.BoxGeometry(0.22, 1.35, 0.22),
            new THREE.MeshStandardMaterial({ color: poleColor, roughness: 0.5 })
          );
          pole.position.set(side * (width * 0.5 + 0.35), 0.72, 0);
          segGroup.add(pole);

          if (i % 3 === 0) {
            const bale = buildHayBaleMesh();
            bale.position.set(side * (width * 0.5 + 2.1), -0.12, (side > 0 ? 1 : -1) * 2.1);
            bale.rotation.y = side * 0.2;
            segGroup.add(bale);
          } else if (i % 4 === 1) {
            const stack = buildTireStackMesh();
            stack.position.set(side * (width * 0.5 + 1.85), -0.15, 0.5);
            segGroup.add(stack);
          }
        });
      }

      // Checkpoint flag
      if (isCheckpoint) {
        cpIndex += 1;
        segData.checkpointIndex = cpIndex;
        const pole = new THREE.Mesh(
          new THREE.CylinderGeometry(0.11, 0.11, 4.2, 10),
          new THREE.MeshStandardMaterial({ color: '#F8FAFC', metalness: 0.6, roughness: 0.3 })
        );
        pole.position.set(width * 0.44, 2.3, 0);
        const flagMat = new THREE.MeshStandardMaterial({
          color: '#F59E0B',
          emissive: '#F59E0B',
          emissiveIntensity: 0.4,
        });
        const flag = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.9, 0.12), flagMat);
        flag.position.set(width * 0.44 - 0.85, 3.85, 0);
        segGroup.add(pole, flag);
        segData.flagMat = flagMat;
      }

      // Summit Trophy Arch at Mountain Peak!
      if (isSummit) {
        this.finishZ = midZ;
        this.targetAltitudeM = Math.max(12, Math.round(nextY));
        const archMat = new THREE.MeshStandardMaterial({
          color: '#FACC15',
          emissive: '#F59E0B',
          emissiveIntensity: 0.55,
          metalness: 0.65,
          roughness: 0.22,
        });
        const postL = new THREE.Mesh(new THREE.BoxGeometry(0.65, 5.8, 0.65), archMat);
        postL.position.set(-5.8, 2.9, 0);
        const postR = postL.clone();
        postR.position.x = 5.8;
        const beam = new THREE.Mesh(new THREE.BoxGeometry(12.6, 0.85, 0.85), archMat);
        beam.position.set(0, 5.8, 0);
        const trophy = new THREE.Mesh(new THREE.OctahedronGeometry(1.0, 0), archMat);
        trophy.position.set(0, 7.2, 0);
        this.trophyMesh = trophy;
        segGroup.add(postL, postR, beam, trophy);
      }

      // Coins lined along the trail & jump arcs
      if (i >= 1 && !isSummit && i % 2 === 1) {
        for (let c = 0; c < 3; c += 1) {
          const frac = (c + 0.5) / 3;
          const cz = curZ - frac * segLen;
          const cy = curY + frac * rise + (kind === 'ramp' ? 2.15 : 1.15);
          const cx = segX + Math.sin(i + c) * 1.8;
          const cMesh = buildCoinMesh();
          cMesh.position.set(cx, cy, cz);
          this.scene.add(cMesh);
          this.coins.push({ mesh: cMesh, x: cx, y: cy, z: cz, collected: false });
        }
      }

      this.scene.add(segGroup);
      this.segments.push(segData);

      // Rich Outdoor Environment Flanking Both Sides: trees, bushes, boulders, saung huts, sawah terraces, rolling hills!
      [-1, 1].forEach((side) => {
        const sideBase = segX + side * (width * 0.5 + 8.5);
        const tree1 = buildRobloxTreeMesh(i + (side > 0 ? 1 : 0));
        tree1.position.set(sideBase + side * (i % 3) * 1.8, Math.max(-1.6, midY - 0.8), midZ);
        tree1.scale.setScalar(1.05 + (i % 3) * 0.25);
        this.scene.add(tree1);

        const tree2 = buildRobloxTreeMesh(i + 2 + (side > 0 ? 0 : 1));
        tree2.position.set(sideBase + side * 14, Math.max(-1.6, midY - 1.2), midZ - 3.5);
        tree2.scale.setScalar(1.3 + (i % 2) * 0.3);
        this.scene.add(tree2);

        if (i % 2 === 0) {
          const bush = buildBushMesh();
          bush.position.set(segX + side * (width * 0.5 + 4.8), Math.max(-1.4, midY - 0.6), midZ + 2.2);
          this.scene.add(bush);
        }

        if (i % 4 === 0 && i < totalSegs - 2) {
          const sawah = buildRobloxSawahPatchMesh(22, 18);
          sawah.position.set(segX + side * (width * 0.5 + 24), Math.max(-1.4, midY - 2.6), midZ);
          this.scene.add(sawah);

          if (i % 8 === 0) {
            const saung = buildSaungGazeboMesh();
            saung.position.set(segX + side * (width * 0.5 + 18), Math.max(-1.2, midY - 1.8), midZ + 5.5);
            this.scene.add(saung);
          }
        }

        if (i % 3 === 1) {
          const boulder = buildBoulderClusterMesh(i + (side > 0 ? 2 : 0));
          boulder.position.set(segX + side * (width * 0.5 + 6.5), Math.max(-1.5, midY - 0.8), midZ - 1.8);
          this.scene.add(boulder);
        }

        // Tall layered mountain hills framing the outdoor horizon
        if (i % 3 === 0) {
          const hillH = 18 + (i % 5) * 7;
          const hill = new THREE.Mesh(
            new THREE.ConeGeometry(20 + (i % 4) * 5, hillH, 6),
            i % 6 === 0 ? cliffMat : hillGreenMat
          );
          hill.position.set(segX + side * (58 + (i % 3) * 14), hillH * 0.35 - 2, midZ);
          hill.rotation.y = i * 0.7;
          this.scene.add(hill);
        }
      });

      // Blocky tropical white clouds overhead
      if (i % 3 === 0) {
        const cloud = buildRobloxCloudMesh();
        cloud.position.set((i % 2 === 0 ? -1 : 1) * (16 + (i % 5) * 5), nextY + 14, nextZ);
        cloud.scale.setScalar(1.25);
        this.scene.add(cloud);
      }

      curZ = nextZ;
      curY = nextY;
      curX = segX;
    }

    this.totalCheckpoints = cpIndex;
  }

  private getSegmentAt(z: number): TrackSegment | null {
    for (const seg of this.segments) {
      if (z <= seg.zStart + 0.5 && z >= seg.zEnd - 0.5) return seg;
    }
    return null;
  }

  private isInMud(x: number, z: number): boolean {
    for (const m of this.mudZones) {
      if (Math.abs(x - m.x) <= m.rx && Math.abs(z - m.z) <= m.rz) return true;
    }
    return false;
  }

  private handleKeyDown = (e: KeyboardEvent) => {
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'w', 'a', 's', 'd'].includes(k)) {
      e.preventDefault();
    }
    this.tryBootEngineAudio();
    this.keys.add(k);
    if (k === ' ') this.triggerJump();
    if (k === 'r') this.respawn();
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.key.toLowerCase());
  };

  public setVirtualInput(throttle: number, steer: number) {
    this.tryBootEngineAudio();
    this.virtualInput.throttle = throttle;
    this.virtualInput.steer = steer;
  }

  public triggerJump() {
    if (this.isSummit) return;
    this.tryBootEngineAudio();
    if (this.grounded) {
      this.vy = 13.8 + Math.min(4.6, this.speed * 0.14);
      this.grounded = false;
      this.speed = Math.max(this.speed, 16);
      audioEngine.playMotocrossRevBlip();
      audioEngine.playSpring();
    }
  }

  public respawn() {
    this.px = this.spawnPos.x;
    this.py = this.spawnPos.y + 0.5;
    this.pz = this.spawnPos.z;
    this.speed = 0;
    this.vy = 0;
    this.lateralVel = 0;
    this.grounded = true;
    this.activeSurface = 'TANAH';
    this.emitHud();
  }

  private emitDust(x: number, y: number, z: number, colorHex: string, scale = 1) {
    for (const p of this.dusts) {
      if (p.active) continue;
      p.active = true;
      p.maxLife = 0.42;
      p.life = p.maxLife;
      p.vx = (Math.random() - 0.5) * 2.8;
      p.vy = (1.3 + Math.random() * 2.1) * scale;
      p.vz = 1.6 + Math.random() * 2.4;
      p.mat.color.set(colorHex);
      p.mesh.position.set(x, y, z);
      p.mesh.scale.setScalar(scale);
      p.mesh.visible = true;
      break;
    }
  }

  private emitHud() {
    const progressPct = this.isSummit
      ? 100
      : Math.max(0, Math.min(99, Math.round((Math.max(0, -this.pz) / Math.max(1, Math.abs(this.finishZ))) * 100)));
    this.callbacks.onHudUpdate({
      speedKmh: Math.round(Math.abs(this.speed) * 3.15),
      altitudeM: Math.max(0, Math.round(this.py)),
      targetAltitudeM: this.targetAltitudeM,
      progressPct,
      elapsedSec: this.elapsedSec,
      coinsCollected: this.coinsCollected,
      checkpointReached: this.checkpointReached,
      totalCheckpoints: this.totalCheckpoints,
      isSummit: this.isSummit,
      surface: this.activeSurface,
      fps: Math.round(this.fpsSamples),
    });
  }

  private stepSimulation(dt: number) {
    if (!this.isSummit) this.elapsedSec += dt;
    if (this.trophyMesh) this.trophyMesh.rotation.y += dt * 2.2;
    if (this.riverTex) this.riverTex.offset.x += dt * 0.14;

    // Input aggregation
    let throttle = this.virtualInput.throttle;
    let steer = this.virtualInput.steer;
    if (this.keys.has('w') || this.keys.has('arrowup')) throttle += 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) throttle -= 1;
    if (this.keys.has('a') || this.keys.has('arrowleft')) steer -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) steer += 1;
    throttle = Math.max(-1, Math.min(1, throttle));
    steer = Math.max(-1, Math.min(1, steer));

    let inMudNow = false;
    let onGrassNow = false;

    if (!this.isSummit) {
      const seg = this.getSegmentAt(this.pz);
      const frac = seg ? Math.max(0, Math.min(1, (seg.zStart - this.pz) / Math.max(0.01, seg.zStart - seg.zEnd))) : 0;
      const roadY = seg ? seg.yStart + frac * (seg.yEnd - seg.yStart) : 0;
      const roadDist = seg ? Math.abs(this.px - seg.xCenter) : 99;
      const onRoad = seg ? roadDist <= seg.width * 0.5 + 0.5 : false;
      const onShoulder = seg ? roadDist <= seg.width * 0.5 + 11.5 : false;

      inMudNow = this.grounded && onRoad && this.isInMud(this.px, this.pz);
      onGrassNow = this.grounded && !onRoad && onShoulder;

      // Top speed & rolling drag adjusted by outdoor surface!
      const maxSpd = inMudNow ? 18 : onGrassNow ? 22 : 30;
      const accel = inMudNow ? 16 : 25;

      if (throttle > 0) this.speed = Math.min(maxSpd, this.speed + accel * dt);
      else if (throttle < 0) {
        this.speed = Math.max(-10, this.speed - 28 * dt);
        this.skidTimer += dt;
        if (this.grounded && Math.abs(this.speed) > 6 && this.skidTimer >= 0.24) {
          this.skidTimer = 0;
          audioEngine.playTireSkid();
        }
      } else {
        this.speed *= Math.pow(inMudNow ? 0.14 : 0.3, dt);
      }

      // Steering
      const steerFactor = Math.max(0.45, Math.min(1.18, Math.abs(this.speed) / 14 + 0.35));
      this.lateralVel += (steer * 11.2 * steerFactor - this.lateralVel) * Math.min(1, dt * 10);
      this.leanAngle += (steer * 0.3 - this.leanAngle) * Math.min(1, dt * 10);

      // Move uphill along -Z
      this.pz -= this.speed * dt;
      this.px += this.lateralVel * dt;

      // Keep inside outdoor valley bounds (no invisible empty void!)
      if (seg) {
        const maxSide = seg.kind === 'bridge' ? seg.width * 0.48 : seg.width * 0.5 + 10.2;
        if (this.px < seg.xCenter - maxSide) {
          this.px = seg.xCenter - maxSide;
          this.lateralVel = Math.max(0, this.lateralVel);
        } else if (this.px > seg.xCenter + maxSide) {
          this.px = seg.xCenter + maxSide;
          this.lateralVel = Math.min(0, this.lateralVel);
        }
      }
      if (this.pz > 6.5) {
        this.pz = 6.5;
        if (this.speed < 0) this.speed = 0;
      }

      // Continuous ground height across dirt trail, dirt shoulder & grassy hillside
      const targetGroundY = seg
        ? onRoad
          ? roadY
          : seg.kind === 'bridge'
            ? -2.0
            : roadY - 0.35 - Math.min(1.2, (roadDist - seg.width * 0.5) * 0.08)
        : 0;
      const targetSlope = seg
        ? Math.atan2(seg.yEnd - seg.yStart, Math.max(0.01, seg.zStart - seg.zEnd))
        : 0;

      // Vertical physics
      this.vy -= 30 * dt;
      this.py += this.vy * dt;

      if (this.py <= targetGroundY + 0.14 && this.vy <= 1.0 && !(seg?.kind === 'bridge' && !onRoad)) {
        if (this.wasAirborne && Math.abs(this.vy) > 4.0) {
          audioEngine.playLanding(Math.min(1.25, Math.abs(this.vy) / 15), seg?.kind === 'bridge' ? 'wood' : 'stone');
          for (let k = 0; k < 4; k += 1) {
            this.emitDust(
              this.px + (Math.random() - 0.5) * 1.4,
              targetGroundY + 0.2,
              this.pz + (Math.random() - 0.5) * 0.8,
              inMudNow ? '#3B1F0C' : onGrassNow ? '#22C55E' : '#9A5422',
              1.35
            );
          }
        }
        this.py = targetGroundY;
        this.vy = 0;
        this.grounded = true;
        this.wasAirborne = false;
        this.pitchAngle += (-targetSlope - this.pitchAngle) * Math.min(1, dt * 12);

        if (seg?.kind === 'boost' && onRoad) {
          this.activeSurface = 'BOOST';
          if (this.speed < 33) audioEngine.playMotocrossRevBlip();
          this.speed = Math.max(this.speed, 34);
        } else if (seg?.kind === 'bridge' && onRoad) {
          this.activeSurface = 'JEMBATAN';
        } else if (inMudNow) {
          this.activeSurface = 'LUMPUR';
          if (Math.abs(this.speed) > 3.5) audioEngine.playMudSplash();
        } else if (onGrassNow) {
          this.activeSurface = 'RUMPUT';
        } else {
          this.activeSurface = 'TANAH';
        }

        // Segment special triggers
        if (seg?.kind === 'ramp' && onRoad && this.speed > 14 && this.pz < seg.zEnd + 1.8) {
          this.vy = 14.8;
          this.grounded = false;
          audioEngine.playMotocrossRevBlip();
          audioEngine.playSpring();
        } else if (seg?.kind === 'checkpoint' && !seg.activated) {
          seg.activated = true;
          this.checkpointReached = Math.max(this.checkpointReached, seg.checkpointIndex || 1);
          this.spawnPos.set(seg.xCenter, (seg.yStart + seg.yEnd) * 0.5 + 0.4, (seg.zStart + seg.zEnd) * 0.5);
          if (seg.flagMat) {
            seg.flagMat.color.set('#10B981');
            seg.flagMat.emissive.set('#10B981');
          }
          audioEngine.playCheckpoint();
        } else if (seg?.kind === 'summit' && this.pz <= this.finishZ + 3.0 && !this.isSummit) {
          this.isSummit = true;
          this.speed = 0;
          audioEngine.stopMotocrossEngine();
          audioEngine.playLevelClear();
          this.callbacks.onSummitReached({
            timeSec: Number(this.elapsedSec.toFixed(1)),
            coinsCollected: this.coinsCollected,
            rewardCoins: 280,
            rewardXp: 210,
          });
          this.emitHud();
        }
      } else {
        this.grounded = false;
        this.activeSurface = 'UDARA';
        if (this.vy < -2.0) this.wasAirborne = true;
        this.pitchAngle += (Math.max(-0.4, Math.min(0.34, -this.vy * 0.025)) - this.pitchAngle) * Math.min(1, dt * 6);
      }

      // Respawn safely if slipped off bridge into the mountain river
      if (this.py < -1.5) {
        audioEngine.playMudSplash();
        this.respawn();
      }
    }

    // Continuous authentic motocross engine audio!
    const speedNorm = Math.min(1.2, Math.abs(this.speed) / 28);
    if (!this.isSummit) {
      audioEngine.updateMotocrossEngine(throttle > 0 ? throttle : 0, speedNorm, !this.grounded, inMudNow);
    }

    // Spin knobby wheels & emit surface-colored dirt/mud/grass spray!
    this.wheelAngle += this.speed * dt * 1.9;
    this.bikeRig.frontWheel.rotation.x = this.wheelAngle;
    this.bikeRig.rearWheel.rotation.x = this.wheelAngle;

    if (!this.isSummit && this.grounded && Math.abs(this.speed) > 2.2) {
      this.dustTimer += dt;
      if (this.dustTimer >= (inMudNow ? 0.045 : 0.065)) {
        this.dustTimer = 0;
        const pColor = inMudNow ? '#3B1F0C' : onGrassNow ? '#22C55E' : Math.random() < 0.5 ? '#A16207' : '#D6A46F';
        this.emitDust(this.px, this.py + 0.22, this.pz + 1.25, pColor, inMudNow ? 1.2 : 1.0);
      }
    }

    // Update dust/mud particles
    for (const d of this.dusts) {
      if (!d.active) continue;
      d.life -= dt;
      if (d.life <= 0) {
        d.active = false;
        d.mesh.visible = false;
        continue;
      }
      d.vy -= 5.8 * dt;
      d.mesh.position.x += d.vx * dt;
      d.mesh.position.y += d.vy * dt;
      d.mesh.position.z += d.vz * dt;
      d.mesh.scale.setScalar(Math.max(0.1, (d.life / d.maxLife) * 1.15));
    }

    // Coins
    for (const c of this.coins) {
      if (c.collected) continue;
      c.mesh.rotation.y += dt * 3.2;
      if (Math.hypot(this.px - c.x, this.py + 1.1 - c.y, this.pz - c.z) < 2.0) {
        c.collected = true;
        c.mesh.visible = false;
        this.coinsCollected += 1;
        audioEngine.playCoin();
      }
    }

    // Apply bike transform + seated rider animation (hair sways back in wind!)
    this.bikeRig.group.position.set(this.px, this.py, this.pz);
    this.bikeRig.group.rotation.order = 'YXZ';
    this.bikeRig.group.rotation.y = Math.PI - this.leanAngle * 0.45;
    this.bikeRig.group.rotation.x = this.pitchAngle;
    this.bikeRig.group.rotation.z = this.leanAngle;

    animateCharacterRig(this.riderRig, this.isSummit ? 'Victory' : 'Ride', this.elapsedSec, dt);

    // Dynamic wide outdoor chase camera
    const camX = this.px * 0.65;
    const camY = this.py + 5.1;
    const camZ = this.pz + 9.8;
    const damp = Math.min(1, dt * 8);
    this.camera.position.x += (camX - this.camera.position.x) * damp;
    this.camera.position.y += (camY - this.camera.position.y) * damp;
    this.camera.position.z += (camZ - this.camera.position.z) * damp;
    this.camera.lookAt(this.px * 0.85, this.py + 2.0, this.pz - 11);

    this.hudThrottle += dt;
    if (this.hudThrottle >= 0.08) {
      this.hudThrottle = 0;
      this.emitHud();
    }
  }

  private scheduleNextFrame() {
    if (this.disposed) return;
    if (this.isSoftwareGl) this.timerId = window.setTimeout(this.tick, 0);
    else this.rafId = window.requestAnimationFrame(this.tick);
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
    audioEngine.stopMotocrossEngine();
    window.cancelAnimationFrame(this.rafId);
    window.clearTimeout(this.timerId);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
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
