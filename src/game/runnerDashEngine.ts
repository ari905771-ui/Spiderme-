import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { audioEngine } from './audio';
import {
  getComputedCharacterStats,
  getHoverboardDef,
  getPetDef,
  getTrailDef,
} from './characters';
import {
  animateCharacterRig,
  buildCharacterRig,
  buildCoinMesh,
  buildHoverboardMesh,
  buildObstacleMesh,
  buildPetMesh,
  buildPowerupMesh,
  gltfRegistry,
  type CharacterRig,
} from './models3d';
import {
  ACTIVE_BIOME_IDS,
  evaluateRunAntiCheat,
  getMapBiomeDef,
  POWERUPS,
} from './progressionData';
import type {
  ActiveBiomeId,
  ActivePowerupHud,
  AnimationClipName,
  GhostFrame,
  MultiplayerPlayerState,
  PlayerSaveData,
  PowerupId,
  RunMode,
  RunnerHudSnapshot,
  RunSummary,
  WeatherMode,
} from './types';

const LANE_X = [-2.55, 0, 2.55];

interface TrackObstacle {
  id: number;
  kind: 'barrier' | 'roadblock' | 'bus' | 'train' | 'moving';
  lane: number;
  baseX: number;
  z: number;
  width: number;
  minY: number;
  maxY: number;
  halfLen: number;
  speedOffset: number;
  movePhase: number;
  mesh: THREE.Group;
}

interface TrackPickup {
  id: number;
  kind: 'coin' | PowerupId;
  lane: number;
  x: number;
  y: number;
  z: number;
  mesh: THREE.Group;
  collected: boolean;
}

interface ParticleItem {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  active: boolean;
}

interface SceneryProp {
  mesh: THREE.Group;
  z: number;
}

interface EngineCallbacks {
  onHudUpdate: (hud: RunnerHudSnapshot) => void;
  onRunEnded: (summary: RunSummary) => void;
  onMultiplayerProgress?: (payload: {
    lane: number;
    distance: number;
    score: number;
    coins: number;
    y: number;
    action: string;
    crashed: boolean;
  }) => void;
}

function createTrackCanvasTexture(trackHex: string, lineHex: string, accentHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = trackHex;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle asphalt / surface grain
  for (let i = 0; i < 1400; i += 1) {
    const gx = Math.random() * 512;
    const gy = Math.random() * 512;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(gx, gy, 2, 2);
  }

  // Side curbs
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 0, 18, 512);
  ctx.fillRect(494, 0, 18, 512);

  // Lane dividers (3 lanes -> 2 dashed dividers)
  ctx.fillStyle = lineHex;
  for (let y = 0; y < 512; y += 64) {
    ctx.fillRect(170, y + 8, 8, 36);
    ctx.fillRect(334, y + 8, 8, 36);
  }

  // Cross ties / surface segments
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  for (let y = 0; y < 512; y += 128) {
    ctx.fillRect(18, y, 476, 4);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 14);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSubwayTrackCanvasTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Crushed gravel ballast bed
  ctx.fillStyle = '#2B2F36';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 3200; i += 1) {
    const gx = Math.random() * 512;
    const gy = Math.random() * 512;
    const shade = Math.random();
    ctx.fillStyle =
      shade < 0.33 ? '#3A404A' : shade < 0.66 ? '#1F2329' : 'rgba(203, 213, 225, 0.14)';
    ctx.fillRect(gx, gy, 3, 3);
  }

  // Yellow tactile station edge strips
  ctx.fillStyle = '#EAB308';
  ctx.fillRect(0, 0, 14, 512);
  ctx.fillRect(498, 0, 14, 512);
  ctx.fillStyle = '#1E293B';
  for (let y = 0; y < 512; y += 32) {
    ctx.fillRect(14, y, 8, 16);
    ctx.fillRect(490, y, 8, 16);
  }

  // Draw 3 authentic railroad lanes (centered at ~92, 256, 420)
  const laneCenters = [92, 256, 420];
  for (const cx of laneCenters) {
    // Slightly darker depressed railbed trough
    ctx.fillStyle = 'rgba(15, 23, 42, 0.42)';
    ctx.fillRect(cx - 64, 0, 128, 512);

    // Wooden railroad sleepers / ties
    for (let y = 0; y < 512; y += 42) {
      ctx.fillStyle = '#4A3728';
      ctx.fillRect(cx - 56, y + 6, 112, 16);
      ctx.fillStyle = '#5C4433';
      ctx.fillRect(cx - 54, y + 8, 108, 6);
      ctx.fillStyle = '#291E15';
      ctx.fillRect(cx - 56, y + 20, 112, 3);

      // Steel rail tie-plates / bolts
      ctx.fillStyle = '#64748B';
      ctx.fillRect(cx - 42, y + 9, 12, 10);
      ctx.fillRect(cx + 30, y + 9, 12, 10);
    }

    // Twin gleaming steel rails per lane
    [-36, 36].forEach((offset) => {
      const rx = cx + offset;
      ctx.fillStyle = '#475569';
      ctx.fillRect(rx - 6, 0, 12, 512);
      ctx.fillStyle = '#CBD5E1';
      ctx.fillRect(rx - 3, 0, 6, 512);
      ctx.fillStyle = '#F8FAFC';
      ctx.fillRect(rx - 1, 0, 2, 512);
    });
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 14);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSkyMaterial(topHex: string, horizonHex: string): THREE.ShaderMaterial {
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
        vec3 col = mix(uHorizon, uTop, pow(h, 0.65));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

export class RunnerDashEngine {
  private container: HTMLElement;
  private save: PlayerSaveData;
  private callbacks: EngineCallbacks;
  private localPlayerId: string;
  private runMode: RunMode;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private pmremGenerator: THREE.PMREMGenerator;
  private envRenderTarget: THREE.WebGLRenderTarget;
  private isSoftwareGl = false;

  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;
  private skyMat: THREE.ShaderMaterial;
  private trackMesh: THREE.Mesh;
  private trackTex: THREE.CanvasTexture;

  private activeBiomeId: ActiveBiomeId;
  private activeWeather: Exclude<WeatherMode, 'auto'>;

  private playerRig: CharacterRig;
  private petMesh: THREE.Group | null = null;
  private ghostRig: CharacterRig | null = null;
  private rivalRigs = new Map<string, { rig: CharacterRig; name: string }>();
  private latestRivals: MultiplayerPlayerState[] = [];

  private obstacles: TrackObstacle[] = [];
  private pickups: TrackPickup[] = [];
  private scenery: SceneryProp[] = [];
  private particles: ParticleItem[] = [];
  private weatherPoints: THREE.Points;
  private weatherPositions: Float32Array;

  // Physics & gameplay state
  private lane = 0;
  private playerX = 0;
  private playerY = 0;
  private velocityY = 0;
  private jumpsUsed = 0;
  private rollTimer = 0;
  private invulnTimer = 0;
  private cameraShake = 0;
  private speed = 22;
  private distance = 0;
  private score = 0;
  private runCoins = 0;
  private jumpsCount = 0;
  private rollsCount = 0;
  private powerupsCount = 0;
  private comboCount = 0;
  private comboTimer = 0;
  private runElapsed = 0;
  private spawnZ = -34;
  private nextEntityId = 1;
  private hudThrottle = 0;
  private mpThrottle = 0;
  private ghostSampleTimer = 0;
  private ghostFrames: GhostFrame[] = [];
  private weatherCheckTimer = 0;
  private footstepTimer = 0;
  private wasAirborne = false;
  private groundSupportY = 0;

  // Powerup timers
  private powerupTimers = new Map<PowerupId, number>();
  private hoverboardActive = false;
  private shieldActive = false;
  private trailTimer = 0;

  // Loop / lifecycle
  private isPaused = false;
  private isDead = false;
  private runEndedEmitted = false;
  private disposed = false;
  private rafId = 0;
  private timerId = 0;
  private lastTs = 0;
  private fpsSamples = 60;
  private resizeObserver: ResizeObserver;

  constructor(
    container: HTMLElement,
    save: PlayerSaveData,
    callbacks: EngineCallbacks,
    forcedBiome?: ActiveBiomeId,
    localPlayerId = 'local',
    runMode: RunMode = 'casual'
  ) {
    this.container = container;
    this.save = save;
    this.callbacks = callbacks;
    this.localPlayerId = localPlayerId;
    this.runMode = runMode;

    this.activeBiomeId =
      forcedBiome ||
      (runMode === 'subway'
        ? 'city'
        : save.selectedMapId === 'random'
          ? ACTIVE_BIOME_IDS[Math.floor(Math.random() * ACTIVE_BIOME_IDS.length)]
          : save.selectedMapId);

    const biome = getMapBiomeDef(this.activeBiomeId);
    this.activeWeather = save.settings.weatherMode === 'auto' ? biome.defaultWeather : save.settings.weatherMode;

    // Renderer setup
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
    this.scene.fog = new THREE.FogExp2(biome.fogHex, 0.0115);

    this.camera = new THREE.PerspectiveCamera(62, width / height, 0.1, 260);
    this.camera.position.set(0, 4.4, 7.6);
    this.camera.lookAt(0, 1.4, -14);

    // PMREM Environment
    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.envRenderTarget = this.pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    this.scene.environmentIntensity = 0.72;

    // Post-processing (GPU only)
    if (!this.isSoftwareGl && save.settings.enableBloom && save.settings.graphicsQuality !== 'lite') {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.34, 0.55, 0.84);
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());
    }

    // Skybox dome
    this.skyMat = createSkyMaterial(biome.skyTopHex, biome.skyHorizonHex);
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(210, 24, 16), this.skyMat);
    this.scene.add(skyDome);

    // Lights
    this.hemiLight = new THREE.HemisphereLight('#E0F2FE', '#0F172A', 0.9);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#FFFFFF', 2.0);
    this.sunLight.position.set(14, 24, 10);
    this.sunLight.castShadow = save.settings.graphicsQuality !== 'lite';
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 90;
    this.sunLight.shadow.camera.left = -16;
    this.sunLight.shadow.camera.right = 16;
    this.sunLight.shadow.camera.top = 24;
    this.sunLight.shadow.camera.bottom = -24;
    this.scene.add(this.sunLight);

    // Track floor (authentic railroad sleepers/rails in Subway Surf mode!)
    this.trackTex =
      this.runMode === 'subway'
        ? createSubwayTrackCanvasTexture()
        : createTrackCanvasTexture(biome.trackHex, biome.laneLineHex, biome.accentHex);
    this.trackTex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    const trackGeo = new THREE.PlaneGeometry(8.8, 220);
    const trackMat = new THREE.MeshStandardMaterial({
      map: this.trackTex,
      roughness: this.runMode === 'subway' ? 0.62 : 0.72,
      metalness: this.runMode === 'subway' ? 0.28 : 0.12,
    });
    this.trackMesh = new THREE.Mesh(trackGeo, trackMat);
    this.trackMesh.rotation.x = -Math.PI / 2;
    this.trackMesh.position.z = -95;
    this.trackMesh.receiveShadow = true;
    this.scene.add(this.trackMesh);

    // Outer ground skirts
    const groundMat = new THREE.MeshStandardMaterial({
      color: biome.fogHex,
      roughness: 0.92,
      metalness: 0.05,
    });
    const groundGeo = new THREE.PlaneGeometry(140, 220);
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, -0.06, -95);
    ground.receiveShadow = true;
    this.scene.add(ground);

    // Player rig (face forward down the -Z track; ZYX keeps world-space Z bank accurate)
    this.playerRig = buildCharacterRig(save.selectedCharacterId, save.selectedSkinId);
    this.playerRig.root.rotation.order = 'ZYX';
    this.playerRig.root.rotation.y = Math.PI;
    const boardDef = getHoverboardDef(save.selectedHoverboardId);
    this.playerRig.hoverboardMount.add(buildHoverboardMesh(boardDef));
    this.scene.add(this.playerRig.root);

    // Equipped Pet
    const petDef = getPetDef(save.selectedPetId);
    if (petDef) {
      this.petMesh = buildPetMesh(petDef);
      this.petMesh.position.set(-0.95, 1.2, 0.35);
      this.petMesh.rotation.y = Math.PI;
      this.scene.add(this.petMesh);
    }

    // Ghost Runner
    if (save.settings.ghostEnabled && save.ghostRecording && save.ghostRecording.frames.length > 1) {
      const gChar = save.ghostRecording.characterId;
      this.ghostRig = buildCharacterRig(gChar, `${gChar}_default`, { isGhost: true });
      this.ghostRig.root.rotation.order = 'ZYX';
      this.ghostRig.root.rotation.y = Math.PI;
      this.scene.add(this.ghostRig.root);
    }

    // Particle pool
    const pGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
    for (let i = 0; i < 72; i += 1) {
      const mat = new THREE.MeshBasicMaterial({ color: '#FACC15', transparent: true, opacity: 0.9 });
      const mesh = new THREE.Mesh(pGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.particles.push({ mesh, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.5, active: false });
    }

    // Weather particles
    const wCount = 260;
    this.weatherPositions = new Float32Array(wCount * 3);
    for (let i = 0; i < wCount; i += 1) {
      this.weatherPositions[i * 3] = (Math.random() - 0.5) * 26;
      this.weatherPositions[i * 3 + 1] = Math.random() * 14 + 0.5;
      this.weatherPositions[i * 3 + 2] = -Math.random() * 55 + 6;
    }
    const wGeo = new THREE.BufferGeometry();
    wGeo.setAttribute('position', new THREE.BufferAttribute(this.weatherPositions, 3));
    const wMat = new THREE.PointsMaterial({
      size: 0.22,
      color: this.getWeatherColor(this.activeWeather),
      transparent: true,
      opacity: this.activeWeather === 'clear' ? 0 : 0.72,
    });
    this.weatherPoints = new THREE.Points(wGeo, wMat);
    this.scene.add(this.weatherPoints);

    // Seed initial scenery & track waves
    for (let z = 0; z > -150; z -= 14) {
      this.spawnSceneryPair(z);
    }
    for (let i = 0; i < 6; i += 1) {
      this.spawnTrackWave();
    }

    this.applyDayNightLighting(0);

    // Resize observer
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    // Start loop
    this.lastTs = performance.now();
    this.scheduleNextFrame();
  }

  private getWeatherColor(w: Exclude<WeatherMode, 'auto'>): string {
    if (w === 'rain') return '#7DD3FC';
    if (w === 'snow') return '#F8FAFC';
    if (w === 'sandstorm') return '#FBBF24';
    if (w === 'neon_storm') return '#EC4899';
    if (w === 'meteor_dust') return '#A5B4FC';
    return '#FFFFFF';
  }

  public getScreenshotDataUrl(): string {
    return this.renderer.domElement.toDataURL('image/png');
  }

  public moveLeft() {
    if (this.isPaused || this.isDead) return;
    if (this.lane > -1) {
      this.lane -= 1;
      audioEngine.playButtonClick();
    }
  }

  public moveRight() {
    if (this.isPaused || this.isDead) return;
    if (this.lane < 1) {
      this.lane += 1;
      audioEngine.playButtonClick();
    }
  }

  public jump() {
    if (this.isPaused || this.isDead) return;
    const stats = getComputedCharacterStats(this.save.selectedCharacterId, this.save.characterLevels[this.save.selectedCharacterId] || 1);
    const maxJumps =
      this.save.selectedCharacterId === 'ninja' || this.save.selectedCharacterId === 'anime' ? 2 : 1;
    if (this.playerY <= this.groundSupportY + 0.08 || this.jumpsUsed < maxJumps) {
      const jumpBonus = 1 + (stats.jump - 70) * 0.004;
      this.velocityY = (this.jumpsUsed === 0 ? 14.2 : 11.8) * jumpBonus;
      this.jumpsUsed += 1;
      this.rollTimer = 0;
      this.jumpsCount += 1;
      audioEngine.playJump();
      this.emitBurst(this.playerX, Math.max(0.2, this.playerY), 0, '#E2E8F0', 7);
    }
  }

  public roll() {
    if (this.isPaused || this.isDead) return;
    if (this.playerY > 0.25) {
      // Fast slam down
      this.velocityY = -24;
    }
    this.rollTimer = 0.65;
    this.rollsCount += 1;
    audioEngine.playRoll();
  }

  public activateHoverboard(): boolean {
    if (this.isPaused || this.isDead || this.hoverboardActive) return false;
    if (this.save.inventory.hoverboardCharges <= 0) return false;
    this.save.inventory.hoverboardCharges -= 1;
    const lvl = this.save.powerupLevels.hoverboard || 1;
    const dur = 12 + (lvl - 1) * 2;
    this.hoverboardActive = true;
    this.powerupTimers.set('hoverboard', dur);
    this.playerRig.hoverboardMount.visible = true;
    audioEngine.playPowerup();
    this.emitBurst(this.playerX, this.playerY + 0.3, 0, '#A855F7', 12);
    return true;
  }

  public togglePause(): boolean {
    if (this.isDead) return false;
    this.isPaused = !this.isPaused;
    this.emitHudSnapshot();
    return this.isPaused;
  }

  public setPaused(paused: boolean) {
    if (this.isDead) return;
    this.isPaused = paused;
    this.emitHudSnapshot();
  }

  public reviveNow(): boolean {
    if (!this.isDead || this.save.inventory.reviveTokens <= 0) return false;
    this.save.inventory.reviveTokens -= 1;
    this.isDead = false;
    this.runEndedEmitted = false;
    this.invulnTimer = 2.8;
    this.playerY = 0.4;
    this.velocityY = 0;
    // Clear obstacles close to player
    for (let i = this.obstacles.length - 1; i >= 0; i -= 1) {
      if (this.obstacles[i].z > -24) {
        this.scene.remove(this.obstacles[i].mesh);
        this.obstacles.splice(i, 1);
      }
    }
    audioEngine.playReward();
    this.emitBurst(this.playerX, 1.0, 0, '#EC4899', 18);
    this.emitHudSnapshot();
    return true;
  }

  public finishAndSubmitRun() {
    if (this.runEndedEmitted) return;
    this.runEndedEmitted = true;

    const petDef = getPetDef(this.save.selectedPetId);
    const petLvl = petDef ? this.save.petLevels[petDef.id] || 1 : 1;
    const xpPetMul = petDef && petDef.buffType === 'xp_bonus' ? 1 + (petDef.baseBuffPct + (petLvl - 1) * 4) / 100 : 1;
    const xpBoostMul = this.powerupTimers.has('xp_booster') || this.save.inventory.xpBoosters > 0 ? 1.5 : 1;

    const xpEarned = Math.max(20, Math.floor((this.distance * 0.28 + this.runCoins * 1.4) * xpPetMul * xpBoostMul));
    const rawSummary: RunSummary = {
      score: Math.floor(this.score),
      distance: Math.floor(this.distance),
      coinsCollected: this.runCoins,
      jumps: this.jumpsCount,
      rolls: this.rollsCount,
      powerupsCollected: this.powerupsCount,
      xpEarned,
      biomeId: this.activeBiomeId,
      durationSec: Math.max(1, this.runElapsed),
      ghostFrames: this.ghostFrames.slice(0, 400),
      antiCheatFlagged: false,
      antiCheatReason: '',
    };

    const ac = evaluateRunAntiCheat(rawSummary);
    rawSummary.antiCheatFlagged = ac.flagged;
    rawSummary.antiCheatReason = ac.reason;
    this.callbacks.onRunEnded(rawSummary);
  }

  public updateMultiplayerRivals(players: MultiplayerPlayerState[]) {
    this.latestRivals = players.filter((p) => p.playerId !== this.localPlayerId);
    const activeIds = new Set(this.latestRivals.map((r) => r.playerId));

    // Remove left rivals
    for (const [id, entry] of this.rivalRigs.entries()) {
      if (!activeIds.has(id)) {
        this.scene.remove(entry.rig.root);
        this.rivalRigs.delete(id);
      }
    }

    // Add missing rivals
    for (const rival of this.latestRivals) {
      if (!this.rivalRigs.has(rival.playerId)) {
        const rig = buildCharacterRig(rival.characterId, `${rival.characterId}_default`);
        rig.root.rotation.order = 'ZYX';
        rig.root.rotation.y = Math.PI;
        this.scene.add(rig.root);
        this.rivalRigs.set(rival.playerId, { rig, name: rival.name });
      }
    }
  }

  private spawnSceneryPair(zPos: number) {
    const biome = getMapBiomeDef(this.activeBiomeId);
    [-1, 1].forEach((side) => {
      const group = new THREE.Group();
      const xPos = side * (6.2 + Math.random() * 4.5);

      const customKey = this.activeBiomeId === 'city' || this.activeBiomeId === 'desert' || this.activeBiomeId === 'forest' ? this.activeBiomeId : '';
      const customTpl = customKey ? gltfRegistry.cloneCustomTemplate(customKey) : null;

      if (customTpl) {
        group.add(customTpl.scene);
      } else if (this.activeBiomeId === 'city' || this.activeBiomeId === 'cyberpunk') {
        const h = 6 + Math.random() * 14;
        const w = 2.6 + Math.random() * 2.2;
        const bMat = new THREE.MeshStandardMaterial({
          color: this.activeBiomeId === 'cyberpunk' ? '#1E1B4B' : this.runMode === 'subway' ? '#475569' : '#334155',
          roughness: 0.45,
          metalness: 0.35,
        });
        const bldg = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), bMat);
        bldg.position.y = h / 2;
        const neonBand = new THREE.Mesh(
          new THREE.BoxGeometry(w + 0.08, 0.35, w + 0.08),
          new THREE.MeshBasicMaterial({ color: this.runMode === 'subway' ? '#FACC15' : biome.accentHex })
        );
        neonBand.position.y = h * 0.72;
        group.add(bldg, neonBand);

        // Subway railway overhead catenary gantry post every other prop
        if (this.runMode === 'subway' && side === -1 && Math.abs(Math.round(zPos)) % 28 < 14) {
          const poleMat = new THREE.MeshStandardMaterial({ color: '#64748B', metalness: 0.65, roughness: 0.35 });
          const gantryL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 7.2, 0.28), poleMat);
          gantryL.position.set(1.6, 3.6, 0);
          const gantryCross = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.26, 0.28), poleMat);
          gantryCross.position.set(6.5, 6.9, 0);
          const signal = new THREE.Mesh(
            new THREE.BoxGeometry(0.6, 0.35, 0.35),
            new THREE.MeshBasicMaterial({ color: '#22C55E' })
          );
          signal.position.set(6.5, 6.55, 0.16);
          group.add(gantryL, gantryCross, signal);
        }
      } else if (this.activeBiomeId === 'desert') {
        const h = 2.5 + Math.random() * 3.8;
        const cactus = new THREE.Mesh(
          new THREE.CylinderGeometry(0.28, 0.34, h, 8),
          new THREE.MeshStandardMaterial({ color: '#15803D', roughness: 0.8 })
        );
        cactus.position.y = h / 2;
        const rock = new THREE.Mesh(
          new THREE.DodecahedronGeometry(1.4 + Math.random() * 1.3),
          new THREE.MeshStandardMaterial({ color: '#9A3412', roughness: 0.9 })
        );
        rock.position.set(side * 2.4, 0.8, -1.5);
        group.add(cactus, rock);
      } else if (this.activeBiomeId === 'forest') {
        const trunk = new THREE.Mesh(
          new THREE.CylinderGeometry(0.24, 0.35, 2.2, 8),
          new THREE.MeshStandardMaterial({ color: '#78350F', roughness: 0.9 })
        );
        trunk.position.y = 1.1;
        const leaves = new THREE.Mesh(
          new THREE.ConeGeometry(1.45, 3.8, 8),
          new THREE.MeshStandardMaterial({ color: '#166534', roughness: 0.75 })
        );
        leaves.position.y = 3.6;
        group.add(trunk, leaves);
      } else if (this.activeBiomeId === 'snow') {
        const spire = new THREE.Mesh(
          new THREE.ConeGeometry(1.6, 5.5 + Math.random() * 4, 6),
          new THREE.MeshStandardMaterial({ color: '#E0F2FE', roughness: 0.3, metalness: 0.1 })
        );
        spire.position.y = 2.6;
        group.add(spire);
      } else {
        // space
        const pillar = new THREE.Mesh(
          new THREE.CylinderGeometry(0.18, 0.18, 5, 8),
          new THREE.MeshStandardMaterial({ color: '#6366F1', emissive: '#38BDF8', emissiveIntensity: 0.65 })
        );
        pillar.position.y = 2.5;
        const orb = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.75),
          new THREE.MeshStandardMaterial({ color: '#A855F7', emissive: '#6366F1', emissiveIntensity: 0.8 })
        );
        orb.position.y = 5.6;
        group.add(pillar, orb);
      }

      group.position.set(xPos, 0, zPos);
      this.scene.add(group);
      this.scenery.push({ mesh: group, z: zPos });
    });
  }

  private spawnTrackWave() {
    const baseZ = this.spawnZ;
    const difficulty = Math.min(1, this.distance / 2200);
    const openLane = Math.floor(Math.random() * 3) - 1; // -1, 0, 1 (always guarantee at least 1 passable lane)

    for (let lane = -1; lane <= 1; lane += 1) {
      if (lane === openLane) {
        // Place coin arc or line on safe lane
        const coinCount = 4 + Math.floor(Math.random() * 3);
        const isArc = Math.random() < 0.35;
        for (let c = 0; c < coinCount; c += 1) {
          const cz = baseZ - c * 2.4;
          const cy = isArc ? 0.85 + Math.sin((c / (coinCount - 1)) * Math.PI) * 1.9 : 0.85;
          const coinMesh = buildCoinMesh();
          coinMesh.position.set(LANE_X[lane + 1], cy, cz);
          this.scene.add(coinMesh);
          this.pickups.push({
            id: this.nextEntityId++,
            kind: 'coin',
            lane,
            x: LANE_X[lane + 1],
            y: cy,
            z: cz,
            mesh: coinMesh,
            collected: false,
          });
        }

        // Occasional powerup at end of coin line
        if (Math.random() < 0.28) {
          const pDef = POWERUPS[Math.floor(Math.random() * POWERUPS.length)];
          const pMesh = buildPowerupMesh(pDef.colorHex);
          const pz = baseZ - coinCount * 2.4 - 1.5;
          pMesh.position.set(LANE_X[lane + 1], 1.15, pz);
          this.scene.add(pMesh);
          this.pickups.push({
            id: this.nextEntityId++,
            kind: pDef.id,
            lane,
            x: LANE_X[lane + 1],
            y: 1.15,
            z: pz,
            mesh: pMesh,
            collected: false,
          });
        }
        continue;
      }

      if (Math.random() < 0.55 + difficulty * 0.28) {
        const roll = Math.random();
        let kind: TrackObstacle['kind'] = 'barrier';
        if (this.runMode === 'subway') {
          if (roll > 0.42) kind = 'train';
          else if (roll > 0.22) kind = 'barrier';
          else kind = 'roadblock';
        } else {
          if (roll > 0.84) kind = 'moving';
          else if (roll > 0.64) kind = 'train';
          else if (roll > 0.44) kind = 'bus';
          else if (roll > 0.24) kind = 'roadblock';
        }

        const mesh = buildObstacleMesh(kind);
        const oz = baseZ - (kind === 'train' ? 4 : 1.5);
        mesh.position.set(LANE_X[lane + 1], 0, oz);
        this.scene.add(mesh);

        const isStationaryTrain = this.runMode === 'subway' && kind === 'train' && Math.random() < 0.5;
        const specs: Record<TrackObstacle['kind'], { minY: number; maxY: number; halfLen: number; speedOffset: number }> = {
          barrier: { minY: 0, maxY: 1.08, halfLen: 0.55, speedOffset: 0 },
          roadblock: { minY: 1.18, maxY: 2.6, halfLen: 0.55, speedOffset: 0 },
          bus: { minY: 0, maxY: 2.75, halfLen: 3.05, speedOffset: 4 },
          train: { minY: 0, maxY: 2.95, halfLen: 4.5, speedOffset: isStationaryTrain ? 0 : 9 },
          moving: { minY: 0.25, maxY: 1.8, halfLen: 0.85, speedOffset: 0 },
        };
        const sp = specs[kind];
        this.obstacles.push({
          id: this.nextEntityId++,
          kind,
          lane,
          baseX: LANE_X[lane + 1],
          z: oz,
          width: 0.88,
          minY: sp.minY,
          maxY: sp.maxY,
          halfLen: sp.halfLen,
          speedOffset: sp.speedOffset,
          movePhase: Math.random() * Math.PI * 2,
          mesh,
        });

        // In Subway Surf mode, spawn elevated coin lines on top of parked trains!
        if (this.runMode === 'subway' && kind === 'train' && Math.random() < 0.65) {
          for (let c = 0; c < 4; c += 1) {
            const cz = oz - 2.6 + c * 1.9;
            const cy = sp.maxY + 0.72;
            const coinMesh = buildCoinMesh();
            coinMesh.position.set(LANE_X[lane + 1], cy, cz);
            this.scene.add(coinMesh);
            this.pickups.push({
              id: this.nextEntityId++,
              kind: 'coin',
              lane,
              x: LANE_X[lane + 1],
              y: cy,
              z: cz,
              mesh: coinMesh,
              collected: false,
            });
          }
        }
      }
    }

    this.spawnZ -= 24 + Math.random() * 6;
  }

  private emitBurst(x: number, y: number, z: number, colorHex: string, count: number) {
    let spawned = 0;
    for (const p of this.particles) {
      if (p.active) continue;
      p.active = true;
      p.life = 0.45 + Math.random() * 0.25;
      p.maxLife = p.life;
      p.vx = (Math.random() - 0.5) * 4.5;
      p.vy = 1.5 + Math.random() * 4.2;
      p.vz = (Math.random() - 0.5) * 3.5;
      p.mesh.position.set(x, y, z);
      (p.mesh.material as THREE.MeshBasicMaterial).color.set(colorHex);
      p.mesh.visible = true;
      spawned += 1;
      if (spawned >= count) break;
    }
  }

  private applyDayNightLighting(elapsedSec: number) {
    const mode = this.save.settings.dayNightMode;
    let phase = 0.2;
    if (mode === 'day') phase = 0.15;
    else if (mode === 'sunset') phase = 0.55;
    else if (mode === 'night') phase = 0.95;
    else phase = (Math.sin(elapsedSec * 0.045) + 1) * 0.5; // smooth cycle

    const biome = getMapBiomeDef(this.activeBiomeId);
    const dayTop = new THREE.Color(biome.skyTopHex).lerp(new THREE.Color('#38BDF8'), 0.45);
    const nightTop = new THREE.Color(biome.skyTopHex).lerp(new THREE.Color('#020617'), 0.65);
    const top = dayTop.clone().lerp(nightTop, phase);

    const dayHoriz = new THREE.Color(biome.skyHorizonHex);
    const sunsetHoriz = new THREE.Color('#F97316');
    const horiz = phase < 0.6 ? dayHoriz.clone().lerp(sunsetHoriz, phase * 0.6) : sunsetHoriz.clone().lerp(new THREE.Color('#1E1B4B'), (phase - 0.6) * 2.2);

    this.skyMat.uniforms.uTop.value.copy(top);
    this.skyMat.uniforms.uHorizon.value.copy(horiz);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(horiz).lerp(new THREE.Color(biome.fogHex), 0.5);
    }
    this.sunLight.intensity = 2.3 - phase * 1.15;
    this.hemiLight.intensity = 1.05 - phase * 0.42;
  }

  private getTimeOfDayLabel(): string {
    if (this.save.settings.dayNightMode === 'day') return 'Siang';
    if (this.save.settings.dayNightMode === 'sunset') return 'Senja';
    if (this.save.settings.dayNightMode === 'night') return 'Malam';
    const cycle = (Math.sin(this.runElapsed * 0.045) + 1) * 0.5;
    return cycle < 0.35 ? 'Siang' : cycle < 0.7 ? 'Senja' : 'Malam';
  }

  private applyPowerup(id: PowerupId) {
    this.powerupsCount += 1;
    audioEngine.playPowerup();
    if (id === 'revive_token') {
      this.save.inventory.reviveTokens += 1;
      this.emitBurst(this.playerX, this.playerY + 1, 0, '#EC4899', 14);
      return;
    }
    if (id === 'hoverboard') {
      this.save.inventory.hoverboardCharges += 1;
      if (!this.hoverboardActive) this.activateHoverboard();
      return;
    }
    if (id === 'xp_booster') {
      this.save.inventory.xpBoosters += 1;
    }

    const lvl = this.save.powerupLevels[id] || 1;
    const def = POWERUPS.find((p) => p.id === id);
    const dur = (def ? def.baseDurationSec : 8) + (lvl - 1) * 2;
    this.powerupTimers.set(id, dur);
    if (id === 'shield') {
      this.shieldActive = true;
      this.playerRig.shieldMesh.visible = true;
    }
    this.emitBurst(this.playerX, this.playerY + 1, 0, def?.colorHex || '#38BDF8', 12);
  }

  private handleObstacleHit(obs: TrackObstacle, obsIndex: number) {
    if (this.invulnTimer > 0) return;

    // Speed boost smashes right through obstacles!
    if (this.powerupTimers.has('speed_boost')) {
      this.cameraShake = 0.25;
      this.emitBurst(obs.mesh.position.x, 1.2, obs.z, '#F97316', 18);
      this.scene.remove(obs.mesh);
      this.obstacles.splice(obsIndex, 1);
      this.score += 120;
      return;
    }

    // Hoverboard absorbs 1 collision
    if (this.hoverboardActive) {
      this.hoverboardActive = false;
      this.powerupTimers.delete('hoverboard');
      this.playerRig.hoverboardMount.visible = false;
      this.invulnTimer = 2.0;
      this.cameraShake = 0.35;
      this.emitBurst(this.playerX, this.playerY + 0.8, 0, '#A855F7', 20);
      this.scene.remove(obs.mesh);
      this.obstacles.splice(obsIndex, 1);
      audioEngine.playHit();
      return;
    }

    // Shield absorbs 1 collision
    if (this.shieldActive) {
      this.shieldActive = false;
      this.powerupTimers.delete('shield');
      this.playerRig.shieldMesh.visible = false;
      this.invulnTimer = 2.0;
      this.cameraShake = 0.32;
      this.emitBurst(this.playerX, this.playerY + 1.0, 0, '#34D399', 20);
      this.scene.remove(obs.mesh);
      this.obstacles.splice(obsIndex, 1);
      audioEngine.playHit();
      return;
    }

    // Crash!
    this.isDead = true;
    this.cameraShake = 0.55;
    audioEngine.playHit();
    if (this.save.settings.vibration && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate([80, 40, 120]);
      } catch {
        // Ignore browser vibration restriction
      }
    }
    this.emitBurst(this.playerX, this.playerY + 1, 0, '#EF4444', 24);
    this.emitHudSnapshot();
  }

  private emitHudSnapshot() {
    const activePowerups: ActivePowerupHud[] = [];
    for (const [id, remainingSec] of this.powerupTimers.entries()) {
      const def = POWERUPS.find((p) => p.id === id);
      if (!def) continue;
      const lvl = id === 'revive_token' ? 1 : this.save.powerupLevels[id] || 1;
      const maxSec = def.baseDurationSec + (lvl - 1) * 2;
      activePowerups.push({
        id,
        label: def.name,
        remainingSec,
        maxSec: Math.max(1, maxSec),
        colorHex: def.colorHex,
      });
    }

    const biome = getMapBiomeDef(this.activeBiomeId);
    this.callbacks.onHudUpdate({
      score: Math.floor(this.score),
      distance: Math.floor(this.distance),
      runCoins: this.runCoins,
      speedKmh: Math.round(this.speed * 3.6),
      fps: Math.round(this.fpsSamples),
      biomeId: this.activeBiomeId,
      biomeName: biome.name,
      weatherLabel: this.activeWeather.replace('_', ' '),
      timeOfDayLabel: this.getTimeOfDayLabel(),
      hoverboardActive: this.hoverboardActive,
      shieldActive: this.shieldActive,
      comboCount: this.comboCount,
      activePowerups,
      isPaused: this.isPaused,
      isDead: this.isDead,
      canRevive: this.isDead && this.save.inventory.reviveTokens > 0,
    });
  }

  private stepSimulation(dt: number) {
    if (this.isPaused) return;

    if (this.isDead) {
      animateCharacterRig(this.playerRig, 'Death', this.runElapsed, dt);
      this.cameraShake = Math.max(0, this.cameraShake - dt * 1.4);
      this.updateParticles(dt);
      return;
    }

    this.runElapsed += dt;

    // Character & board stats
    const stats = getComputedCharacterStats(
      this.save.selectedCharacterId,
      this.save.characterLevels[this.save.selectedCharacterId] || 1
    );
    const boardDef = getHoverboardDef(this.save.selectedHoverboardId);
    const petDef = getPetDef(this.save.selectedPetId);
    const petLvl = petDef ? this.save.petLevels[petDef.id] || 1 : 1;

    const baseSpeed = 20.5 + (stats.speed - 70) * 0.14 + Math.min(22, this.distance * 0.0085);
    const boardBoost = this.hoverboardActive ? 1 + boardDef.speedBonusPct / 100 : 1;
    const speedPowerBoost = this.powerupTimers.has('speed_boost') ? 1.45 : 1;
    this.speed = baseSpeed * boardBoost * speedPowerBoost;

    const dz = this.speed * dt;
    this.distance += dz;
    const luckPetMul = petDef && petDef.buffType === 'luck_bonus' ? 1 + (petDef.baseBuffPct + (petLvl - 1) * 4) / 100 : 1;
    const scoreBoostMul = this.powerupTimers.has('speed_boost') ? 1.8 : 1;
    this.score += dz * 12 * luckPetMul * scoreBoostMul;

    // Scroll ground texture
    this.trackTex.offset.y -= dz * 0.064;

    // Timers
    if (this.rollTimer > 0) this.rollTimer = Math.max(0, this.rollTimer - dt);
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.cameraShake > 0) this.cameraShake = Math.max(0, this.cameraShake - dt * 1.8);
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.comboCount = 0;
    }

    for (const [id, rem] of this.powerupTimers.entries()) {
      const next = rem - dt;
      if (next <= 0) {
        this.powerupTimers.delete(id);
        if (id === 'hoverboard') {
          this.hoverboardActive = false;
          this.playerRig.hoverboardMount.visible = false;
        }
        if (id === 'shield') {
          this.shieldActive = false;
          this.playerRig.shieldMesh.visible = false;
        }
      } else {
        this.powerupTimers.set(id, next);
      }
    }

    // Smooth lane transition & vertical gravity with climbable train/bus roofs
    const targetX = LANE_X[this.lane + 1];
    this.playerX += (targetX - this.playerX) * Math.min(1, dt * 15);

    let supportY = 0;
    for (const obs of this.obstacles) {
      if (obs.kind !== 'train' && obs.kind !== 'bus') continue;
      if (Math.abs(this.playerX - obs.mesh.position.x) < obs.width + 0.08 && Math.abs(obs.z) < obs.halfLen + 0.25) {
        if (this.playerY >= obs.maxY - 0.65 && this.velocityY <= 2.2) {
          supportY = Math.max(supportY, obs.maxY);
        }
      }
    }
    this.groundSupportY = supportY;

    const prevY = this.playerY;
    this.velocityY -= 36 * dt;
    this.playerY += this.velocityY * dt;
    const isLandingSurface = supportY > 0.5 ? 'metal' : this.runMode === 'subway' ? 'rail' : 'asphalt';
    if (this.playerY <= supportY) {
      const impactVel = Math.abs(this.velocityY);
      if (this.wasAirborne && prevY > supportY + 0.05) {
        audioEngine.playLanding(Math.min(1.3, Math.max(0.35, impactVel / 18)), isLandingSurface);
        this.emitBurst(this.playerX, supportY + 0.08, 0, '#CBD5E1', 5);
      }
      this.playerY = supportY;
      this.velocityY = 0;
      this.jumpsUsed = 0;
      this.wasAirborne = false;
    } else if (this.playerY > supportY + 0.14) {
      this.wasAirborne = true;
    }

    // Realistic footstep foley synced to run stride while grounded
    const grounded = this.playerY <= supportY + 0.06 && this.rollTimer <= 0 && !this.hoverboardActive;
    if (grounded) {
      const stepInterval = Math.max(0.145, Math.min(0.28, 5.2 / Math.max(18, this.speed)));
      this.footstepTimer += dt;
      if (this.footstepTimer >= stepInterval) {
        this.footstepTimer = 0;
        audioEngine.playFootstep(isLandingSurface, 0.92);
      }
    } else {
      this.footstepTimer = 0.08;
    }

    this.playerRig.root.position.set(this.playerX, this.playerY, 0);
    this.playerRig.root.rotation.y = Math.PI;
    this.playerRig.root.rotation.z = (this.playerX - targetX) * 0.08;

    // Visibility flash during invulnerability
    this.playerRig.root.visible = this.invulnTimer <= 0 || Math.floor(this.invulnTimer * 16) % 2 === 0;

    // Player animation state
    let clip: AnimationClipName = 'Run';
    if (this.rollTimer > 0) clip = 'Roll';
    else if (this.playerY > supportY + 0.15) clip = this.velocityY > 0 ? 'Jump' : 'Fall';
    animateCharacterRig(this.playerRig, clip, this.runElapsed, dt);

    // Cosmetic speed trail
    this.trailTimer += dt;
    if (this.trailTimer >= 0.045) {
      this.trailTimer = 0;
      const trailDef = getTrailDef(this.save.selectedTrailId);
      this.emitBurst(this.playerX, this.playerY + 0.25, 0.35, trailDef.trailHex, this.hoverboardActive ? 2 : 1);
    }

    // Pet companion bobbing follow
    if (this.petMesh) {
      this.petMesh.position.x += (this.playerX - 0.92 - this.petMesh.position.x) * Math.min(1, dt * 10);
      this.petMesh.position.y = this.playerY + 1.18 + Math.sin(this.runElapsed * 5.2) * 0.16;
      this.petMesh.position.z = 0.35;
      this.petMesh.rotation.y = Math.PI + Math.sin(this.runElapsed * 2.4) * 0.25;
    }

    // Ghost Runner interpolation
    if (this.ghostRig && this.save.ghostRecording) {
      const frames = this.save.ghostRecording.frames;
      let idx = 0;
      while (idx < frames.length - 1 && frames[idx + 1].t <= this.runElapsed) idx += 1;
      const f = frames[idx];
      if (f) {
        this.ghostRig.root.visible = true;
        this.ghostRig.root.position.set(LANE_X[f.lane + 1] ?? 0, f.y, -1.6);
        const gClip: AnimationClipName = f.action === 'roll' ? 'Roll' : f.action === 'jump' ? 'Jump' : 'Run';
        animateCharacterRig(this.ghostRig, gClip, this.runElapsed, dt);
      }
    }

    // Record ghost trajectory every 0.12s
    this.ghostSampleTimer += dt;
    if (this.ghostSampleTimer >= 0.12 && this.ghostFrames.length < 400) {
      this.ghostSampleTimer = 0;
      this.ghostFrames.push({
        t: Number(this.runElapsed.toFixed(2)),
        lane: this.lane,
        y: Number(this.playerY.toFixed(2)),
        action: this.rollTimer > 0 ? 'roll' : this.playerY > 0.1 ? 'jump' : this.hoverboardActive ? 'hover' : 'run',
      });
    }

    // WebSocket Multiplayer rivals relative Z positioning
    for (const rival of this.latestRivals) {
      const entry = this.rivalRigs.get(rival.playerId);
      if (!entry) continue;
      const relZ = this.distance - rival.distance; // positive if rival is behind, negative if ahead
      entry.rig.root.visible = Math.abs(relZ) < 65;
      entry.rig.root.position.set(LANE_X[(rival.lane ?? 0) + 1] ?? 0, rival.y || 0, relZ);
      animateCharacterRig(entry.rig, rival.crashed ? 'Death' : rival.action === 'jump' ? 'Jump' : 'Run', this.runElapsed, dt);
    }

    // Move scenery
    for (let i = 0; i < this.scenery.length; i += 1) {
      const s = this.scenery[i];
      s.z += dz;
      s.mesh.position.z = s.z;
      if (s.z > 16) {
        s.z -= 154;
        s.mesh.position.z = s.z;
      }
    }

    // Spawn ahead
    this.spawnZ += dz;
    while (this.spawnZ > -118) {
      this.spawnTrackWave();
    }

    // Player collision bounds
    const playerBottom = this.playerY;
    const playerTop = this.playerY + (this.rollTimer > 0 ? 0.85 : 1.78);

    // Update obstacles
    for (let i = this.obstacles.length - 1; i >= 0; i -= 1) {
      const obs = this.obstacles[i];
      obs.z += dz + obs.speedOffset * dt;
      if (obs.kind === 'moving') {
        obs.movePhase += dt * 2.5;
        obs.mesh.position.x = obs.baseX + Math.sin(obs.movePhase) * 1.15;
        obs.mesh.rotation.y += dt * 2.8;
      }
      obs.mesh.position.z = obs.z;

      // Hitbox check
      const dx = Math.abs(this.playerX - obs.mesh.position.x);
      const dzObs = Math.abs(obs.z);
      if (dx < obs.width && dzObs < obs.halfLen) {
        if (playerTop > obs.minY + 0.08 && playerBottom < obs.maxY - 0.08) {
          this.handleObstacleHit(obs, i);
          if (this.isDead) return;
          continue;
        }
      }

      if (obs.z > 16) {
        this.scene.remove(obs.mesh);
        this.obstacles.splice(i, 1);
      }
    }

    // Magnet radius calculation
    const magnetActive = this.powerupTimers.has('magnet');
    const petMagnetBonus = petDef && petDef.buffType === 'coin_magnet' ? (petDef.baseBuffPct + (petLvl - 1) * 4) / 10 : 0;
    const magnetRadius = magnetActive ? 11.5 : 1.35 + (stats.magnet - 70) * 0.04 + petMagnetBonus;
    const coinMultiplier =
      (this.powerupTimers.has('double_coin') ? 2 : 1) *
      (petDef && petDef.buffType === 'coin_bonus' ? 1 + (petDef.baseBuffPct + (petLvl - 1) * 4) / 100 : 1);

    // Update pickups
    for (let i = this.pickups.length - 1; i >= 0; i -= 1) {
      const pk = this.pickups[i];
      pk.z += dz;
      pk.mesh.rotation.y += dt * 3.4;

      // Magnet attraction for coins
      if (pk.kind === 'coin' && pk.z > -16 && pk.z < 3) {
        const dist = Math.hypot(this.playerX - pk.x, this.playerY + 0.9 - pk.y, -pk.z);
        if (dist < magnetRadius) {
          const pull = Math.min(1, dt * (magnetActive ? 15 : 8));
          pk.x += (this.playerX - pk.x) * pull;
          pk.y += (this.playerY + 0.95 - pk.y) * pull;
          pk.z += (0 - pk.z) * pull;
        }
      }

      pk.mesh.position.set(pk.x, pk.y, pk.z);

      // Pickup collision
      const distPlayer = Math.hypot(this.playerX - pk.x, this.playerY + 0.9 - pk.y, pk.z);
      if (distPlayer < 1.25) {
        if (pk.kind === 'coin') {
          const gained = Math.max(1, Math.round(coinMultiplier));
          this.runCoins += gained;
          this.comboCount += 1;
          this.comboTimer = 1.6;
          this.score += 25 * gained;
          audioEngine.playCoin();
          this.emitBurst(pk.x, pk.y, pk.z, '#FACC15', 5);
        } else {
          this.applyPowerup(pk.kind);
        }
        this.scene.remove(pk.mesh);
        this.pickups.splice(i, 1);
        continue;
      }

      if (pk.z > 12) {
        this.scene.remove(pk.mesh);
        this.pickups.splice(i, 1);
      }
    }

    // Update weather
    if (this.activeWeather !== 'clear') {
      const posAttr = this.weatherPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      const count = posAttr.count;
      const fallSpeed = this.activeWeather === 'snow' ? 4.2 : 16;
      const windX = this.activeWeather === 'sandstorm' ? -10 : this.activeWeather === 'rain' ? -1.8 : 0;
      for (let i = 0; i < count; i += 1) {
        let wx = this.weatherPositions[i * 3] + windX * dt;
        let wy = this.weatherPositions[i * 3 + 1] - fallSpeed * dt;
        let wz = this.weatherPositions[i * 3 + 2] + dz * 0.7;
        if (wy < 0 || wz > 8) {
          wx = (Math.random() - 0.5) * 26;
          wy = 12 + Math.random() * 4;
          wz = -Math.random() * 52;
        }
        this.weatherPositions[i * 3] = wx;
        this.weatherPositions[i * 3 + 1] = wy;
        this.weatherPositions[i * 3 + 2] = wz;
      }
      posAttr.needsUpdate = true;
    }

    this.updateParticles(dt);

    // Day/night refresh every 0.4s
    this.weatherCheckTimer += dt;
    if (this.weatherCheckTimer >= 0.4) {
      this.weatherCheckTimer = 0;
      this.applyDayNightLighting(this.runElapsed);
    }

    // Camera follow + FOV speed boost + shake
    const targetFov = this.powerupTimers.has('speed_boost') ? 74 : this.hoverboardActive ? 67 : 62;
    this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 6);
    this.camera.updateProjectionMatrix();

    const shakeX = this.cameraShake > 0 ? (Math.random() - 0.5) * this.cameraShake : 0;
    const shakeY = this.cameraShake > 0 ? (Math.random() - 0.5) * this.cameraShake : 0;
    this.camera.position.set(this.playerX * 0.48 + shakeX, 4.35 + this.playerY * 0.42 + shakeY, 7.6);
    this.camera.lookAt(this.playerX * 0.3, 1.35 + this.playerY * 0.35, -14);

    // Throttled HUD & Multiplayer sync
    this.hudThrottle += dt;
    if (this.hudThrottle >= 0.08) {
      this.hudThrottle = 0;
      this.emitHudSnapshot();
    }

    this.mpThrottle += dt;
    if (this.mpThrottle >= 0.14 && this.callbacks.onMultiplayerProgress) {
      this.mpThrottle = 0;
      this.callbacks.onMultiplayerProgress({
        lane: this.lane,
        distance: Math.floor(this.distance),
        score: Math.floor(this.score),
        coins: this.runCoins,
        y: Number(this.playerY.toFixed(2)),
        action: clip.toLowerCase(),
        crashed: this.isDead,
      });
    }
  }

  private updateParticles(dt: number) {
    for (const p of this.particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      p.vy -= 9.8 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      const ratio = p.life / p.maxLife;
      p.mesh.scale.setScalar(ratio);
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
    const dtRaw = (now - this.lastTs) / 1000;
    this.lastTs = now;
    const dt = Math.min(0.05, Math.max(0.001, dtRaw));
    const instFps = 1 / Math.max(0.005, dt);
    this.fpsSamples = this.fpsSamples * 0.9 + instFps * 0.1;

    this.stepSimulation(dt);

    if (this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    this.scheduleNextFrame();
  };

  private handleResize() {
    if (this.disposed) return;
    const width = Math.max(320, this.container.clientWidth);
    const height = Math.max(240, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    if (this.composer) {
      this.composer.setSize(width, height);
    }
    if (this.bloomPass) {
      this.bloomPass.setSize(width, height);
    }
  }

  public dispose() {
    this.disposed = true;
    window.cancelAnimationFrame(this.rafId);
    window.clearTimeout(this.timerId);
    this.resizeObserver.disconnect();

    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      if (mesh.material) {
        if (Array.isArray(mesh.material)) mesh.material.forEach((m) => m.dispose());
        else mesh.material.dispose();
      }
    });

    this.trackTex.dispose();
    this.envRenderTarget.dispose();
    this.pmremGenerator.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
    this.container.innerHTML = '';
  }
}
