import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { audioEngine } from './audio';
import { HERO_FLIGHT_SKILLS, HERO_SKILLS } from './characters';
import {
  animateCharacterRig,
  animatePedestrianRig,
  buildAirplaneMesh,
  buildAsphaltCrackMesh,
  buildBurgerMesh,
  buildBurgerStandMesh,
  buildCharacterRig,
  buildCityCanalBridgeMesh,
  buildCoinMesh,
  buildColaCanMesh,
  buildGuideArrowMesh,
  buildLighthouseTowerMesh,
  buildMotocrossBikeMesh,
  buildNinjaEnemyRig,
  buildPedestrianMesh,
  buildRobloxCloudMesh,
  buildRobloxDragonBossMesh,
  buildRobloxSawahPatchMesh,
  buildRobloxTreeMesh,
  buildSkillLightningMesh,
  buildSkillMandalaMesh,
  buildSkillShieldDiscMesh,
  buildSkillSpikesMesh,
  buildSpiderBugMesh,
  buildSportsCarMesh,
  buildStreetLampMesh,
  buildSuspensionBridgeMesh,
  buildTrainingDummyMesh,
  buildWifeNpcMesh,
  createEmojiBubbleSprite,
  createNameTagSprite,
  type AirplaneRig,
  type CharacterRig,
  type DragonBossRig,
  type MotocrossBikeRig,
  type PedestrianRig,
  type SportsCarRig,
} from './models3d';
import { isCssPortraitRotated } from './orientation';
import type { CharacterId, GameSettings, PlayerSaveData, WorldPlayerState, WorldVehicleKind } from './types';

export type CutscenePhase =
  | 'walk_buy'
  | 'eat_drink'
  | 'spider_burger'
  | 'vomit_faint'
  | 'wake_up'
  | 'hero_drop'
  | 'hero_slam'
  | 'done';
export type NearBuildingKind = 'shop' | 'dojo' | 'arcade' | 'arena' | null;

export interface StoryDialogData {
  id: string;
  speaker: string;
  role: string;
  accentHex: string;
  text: string;
  portraitLabel: string;
}

export interface OpenWorldHudSnapshot {
  vehicle: WorldVehicleKind;
  activeCharId: CharacterId;
  districtName: string;
  speedKmh: number;
  altitudeM: number;
  coinsCollected: number;
  nearbyVehicle: WorldVehicleKind | null;
  nearBuilding: NearBuildingKind;
  activeEmote: string;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  onlineCount: number;
  fps: number;
  clockTimeStr: string;
  timePeriodLabel: string;
  isSpiderMode: boolean;
  isVenomMode: boolean;
  isSkySwinging: boolean;
  isLampZipping: boolean;
  isPerchedOnLamp: boolean;
  hasNearLamp: boolean;
  combatRedFlash: number;
  playerHp: number;
  playerMaxHp: number;
  heroLevel: number;
  heroPower: number;
  activeSkillName: string;
  activeSkillShortLabel: string;
  activeSkillColor: string;
  activeFlightName: string;
  activeFlightShortLabel: string;
  activeFlightColor: string;
  skillCooldown: number;
  skillMaxCooldown: number;
  cutscenePhase: CutscenePhase;
  cutsceneCaption: string;
  storyDialog: StoryDialogData | null;
  isEndingMovie: boolean;
  endingMovieCaption: string;
  missionStep: number;
  missionTitle: string;
  missionHint: string;
  trainingHits: number;
  ninjasDefeated: number;
  ninjasTarget: number;
  commanderDefeated: boolean;
  bossHp: number;
  bossMaxHp: number;
  bossDefeated: boolean;
  nearBoss: boolean;
  lastHitInfo: { target: string; dmg: number; hp: number; maxHp: number } | null;
  radarVehicles: Array<{ x: number; z: number; kind: Exclude<WorldVehicleKind, 'foot'> }>;
  radarPeers: Array<{ x: number; z: number; name: string; vehicle: WorldVehicleKind }>;
  radarEnemies: Array<{ x: number; z: number; isBoss?: boolean }>;
  radarAllies: Array<{ x: number; z: number; label: string }>;
  radarMission: { x: number; z: number } | null;
}

interface BuildingCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height: number;
}

interface RampDef {
  x: number;
  z: number;
  halfW: number;
  halfL: number;
  height: number;
}

interface ParkedVehicle {
  id: string;
  kind: Exclude<WorldVehicleKind, 'foot'>;
  x: number;
  y: number;
  z: number;
  yaw: number;
  mesh: THREE.Group;
  ring: THREE.Mesh;
}

interface WorldCoin {
  mesh: THREE.Group;
  x: number;
  y: number;
  z: number;
  collected: boolean;
}

interface PedestrianNpc {
  rig: PedestrianRig;
  x: number;
  z: number;
  ax: number;
  az: number;
  bx: number;
  bz: number;
  t: number;
  dir: 1 | -1;
  speed: number;
  phase: number;
  panicTimer: number;
  panicVx: number;
  panicVz: number;
}

interface NinjaEnemy {
  rig: CharacterRig;
  x: number;
  z: number;
  homeX: number;
  homeZ: number;
  yaw: number;
  hp: number;
  maxHp: number;
  isCommander: boolean;
  attackTimer: number;
  panicTimer: number;
  respawnTimer: number;
  defeated: boolean;
  hitFlashTimer: number;
  patrolPhase: number;
}

interface HeroAlly {
  rig: CharacterRig;
  charId: CharacterId;
  label: string;
  x: number;
  z: number;
  homeX: number;
  homeZ: number;
  yaw: number;
  attackTimer: number;
  punchAnimTimer: number;
  skillTimer: number;
  phase: number;
}

interface SkillEffect {
  kind: 'dome' | 'beam' | 'boomerang' | 'lightning' | 'spikes' | 'mandala' | 'slash' | 'web_burst';
  mesh: THREE.Object3D;
  x: number;
  y: number;
  z: number;
  dirX: number;
  dirZ: number;
  life: number;
  maxLife: number;
  speed?: number;
  hitSet?: Set<unknown>;
  ownerPos?: () => { x: number; y: number; z: number };
  isPlayer: boolean;
  dmg: number;
}

interface AsphaltCrackDecal {
  mesh: THREE.Group;
  life: number;
}

interface DebrisChunk {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  rotX: number;
  rotZ: number;
  life: number;
}

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _cTop = new THREE.Color();
const _cMid = new THREE.Color();
const _cHor = new THREE.Color();
const _noonTop = new THREE.Color('#0284C7');
const _noonMid = new THREE.Color('#38BDF8');
const _noonHor = new THREE.Color('#FEF3C7');
const _sunsetTop = new THREE.Color('#312E81');
const _sunsetMid = new THREE.Color('#F97316');
const _sunsetHor = new THREE.Color('#FDE047');
const _nightTop = new THREE.Color('#020617');
const _nightMid = new THREE.Color('#0F172A');
const _nightHor = new THREE.Color('#1E293B');
const _sunLightDay = new THREE.Color('#FFF7ED');
const _sunLightDusk = new THREE.Color('#FB923C');
const _sunLightNight = new THREE.Color('#93C5FD');
const _cloudDay = new THREE.Color('#F8FAFC');
const _cloudDusk = new THREE.Color('#FDBA74');
const _cloudNight = new THREE.Color('#334155');

interface TrafficCar {
  rig: SportsCarRig;
  axis: 'x' | 'z';
  lanePos: number;
  pos: number;
  min: number;
  max: number;
  speed: number;
  dir: 1 | -1;
}

interface TrainingDummy {
  mesh: THREE.Group;
  x: number;
  z: number;
  wobble: number;
}

interface Projectile {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  fromBoss: boolean;
}

interface PeerVisual {
  group: THREE.Group;
  charRig: CharacterRig;
  carRig: SportsCarRig;
  crossRig: MotocrossBikeRig;
  planeRig: AirplaneRig;
  nameTag: THREE.Sprite;
  emojiSprite: THREE.Sprite | null;
  lastEmoji: string;
  lastEmojiTs: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  targetYaw: number;
  state: WorldPlayerState;
}

interface OpenWorldCallbacks {
  onHudUpdate: (hud: OpenWorldHudSnapshot) => void;
  onCoinEarned: (coinsDelta: number, xpDelta: number) => void;
  onBroadcastState: (state: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    vehicle: WorldVehicleKind;
    action: 'idle' | 'run' | 'jump' | 'dance' | 'drive';
    coins: number;
  }) => void;
  onBroadcastEmote: (emoji: string, isDance: boolean) => void;
  onEventToast?: (msg: string) => void;
}

const LANDMARKS = {
  shop: { x: -12, z: 42, buildingX: -24, buildingZ: 42 },
  dojo: { x: 12, z: 42, buildingX: 24, buildingZ: 42 },
  arcade: { x: -12, z: -14, buildingX: -24, buildingZ: -14 },
  arena: { x: 185, z: -135 },
};

function createSkyMat(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTop: { value: new THREE.Color('#0284C7') },
      uMid: { value: new THREE.Color('#38BDF8') },
      uHorizon: { value: new THREE.Color('#FEF3C7') },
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
        float h = clamp(normalize(vWorldPos).y * 1.35, 0.0, 1.0);
        vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.35, h));
        col = mix(col, uTop, smoothstep(0.32, 0.95, h));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

function createSunHaloTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 128);
  grad.addColorStop(0, 'rgba(255, 252, 220, 1)');
  grad.addColorStop(0.28, 'rgba(253, 224, 71, 0.85)');
  grad.addColorStop(0.6, 'rgba(251, 191, 36, 0.28)');
  grad.addColorStop(1, 'rgba(251, 191, 36, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createAsphaltTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#334155';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#1E293B';
  for (let i = 0; i < 160; i += 1) {
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 4, 4);
  }
  ctx.fillStyle = '#FACC15';
  for (let y = 12; y < 256; y += 64) {
    ctx.fillRect(122, y, 12, 34);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBuildingTex(baseHex: string, winHex: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = winHex;
  for (let y = 18; y < 246; y += 34) {
    for (let x = 16; x < 246; x += 36) {
      ctx.globalAlpha = Math.random() < 0.25 ? 0.95 : 0.65;
      ctx.fillRect(x, y, 22, 20);
    }
  }
  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBillboardTex(title: string, subtitle: string, bgHex: string, borderHex: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 160;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = borderHex;
  ctx.lineWidth = 12;
  ctx.strokeRect(8, 8, 496, 144);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 58px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 256, 62);
  ctx.fillStyle = borderHex;
  ctx.font = 'bold 28px sans-serif';
  ctx.fillText(subtitle, 256, 118);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSignTex(text: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 128);
  ctx.fillStyle = '#F8FAFC';
  ctx.font = 'bold 92px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 10;
  ctx.strokeText(text, 256, 68);
  ctx.fillText(text, 256, 68);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildPalmTreeMesh(): THREE.Group {
  const g = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#92400E', roughness: 0.9 });
  const leafMat = new THREE.MeshStandardMaterial({ color: '#16A34A', roughness: 0.72 });
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 6.2, 8), trunkMat);
  trunk.position.y = 3.1;
  trunk.castShadow = true;
  g.add(trunk);
  for (let i = 0; i < 6; i += 1) {
    const frond = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.16, 3.2), leafMat);
    const ang = (i / 6) * Math.PI * 2;
    frond.position.set(Math.sin(ang) * 1.4, 6.2, Math.cos(ang) * 1.4);
    frond.rotation.y = ang;
    frond.rotation.x = 0.28;
    g.add(frond);
  }
  return g;
}


function createProceduralCustomHeroClips(root: THREE.Object3D): THREE.AnimationClip[] {
  const bones: THREE.Bone[] = [];
  root.traverse((node) => {
    if (node instanceof THREE.Bone) bones.push(node);
  });
  if (bones.length === 0) return [];

  const findBone = (pattern: RegExp) => bones.find((bone) => pattern.test(bone.name));
  const idleTimes = [0, 0.5, 1, 1.5, 2];
  const actionTimes = [0, 0.12, 0.24, 0.36, 0.48];

  const makeClip = (
    name: string,
    times: number[],
    poses: Array<{ bone: RegExp; rotations: Array<[number, number, number]> }>
  ) => {
    const tracks: THREE.KeyframeTrack[] = [];
    for (const pose of poses) {
      const bone = findBone(pose.bone);
      if (!bone) continue;
      const base = bone.quaternion.clone();
      const values = pose.rotations.flatMap(([x, y, z]) => {
        const delta = new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));
        const q = base.clone().multiply(delta);
        return [q.x, q.y, q.z, q.w];
      });
      tracks.push(new THREE.QuaternionKeyframeTrack(`${bone.name}.quaternion`, times, values));
    }
    return new THREE.AnimationClip(name, -1, tracks);
  };

  const neutral: [number, number, number] = [0, 0, 0];
  return [
    makeClip('CustomHero_Idle_Procedural', idleTimes, [
      { bone: /spine2|spine1|chest/i, rotations: [[0, -0.018, 0], neutral, [0, 0.018, 0], neutral, [0, -0.018, 0]] },
      { bone: /^head/i, rotations: [[-0.012, 0, 0], neutral, [0.012, 0, 0], neutral, [-0.012, 0, 0]] },
      { bone: /upperarm\.l/i, rotations: [[0, 0, -0.025], neutral, [0, 0, 0.025], neutral, [0, 0, -0.025]] },
      { bone: /upperarm\.r/i, rotations: [[0, 0, 0.025], neutral, [0, 0, -0.025], neutral, [0, 0, 0.025]] },
    ]),
    makeClip('Law_SwordSlash_Procedural', actionTimes, [
      { bone: /spine2|spine1/i, rotations: [neutral, [0, -0.12, 0], [0, 0.2, 0], [0, 0.1, 0], neutral] },
      { bone: /upperarm\.r|shoulder\.r/i, rotations: [neutral, [-0.25, 0, -0.35], [-0.8, 0.05, -0.55], [0.2, 0, 0.45], neutral] },
      { bone: /lowerarm\.r/i, rotations: [neutral, [-0.2, 0, 0], [-0.9, 0, 0], [-0.25, 0, 0], neutral] },
    ]),
    makeClip('Law_ROOM_Procedural', actionTimes, [
      { bone: /spine2|spine1/i, rotations: [neutral, [0, 0, 0], [-0.04, 0, 0], [0, 0, 0], neutral] },
      { bone: /upperarm\.l|shoulder\.l/i, rotations: [neutral, [0, 0, 0.45], [0, 0, 0.95], [0, 0, 0.55], neutral] },
      { bone: /upperarm\.r|shoulder\.r/i, rotations: [neutral, [0, 0, -0.45], [0, 0, -0.95], [0, 0, -0.55], neutral] },
    ]),
    makeClip('Law_Shambles_Procedural', actionTimes, [
      { bone: /spine2|spine1/i, rotations: [neutral, [0, -0.22, 0], [0, 0.32, 0], [0, 0.12, 0], neutral] },
      { bone: /upperarm\.r|shoulder\.r/i, rotations: [neutral, [-0.2, 0, -0.2], [-0.45, 0, 0.35], [0.15, 0, 0.2], neutral] },
    ]),
    makeClip('Law_GammaKnife_Procedural', actionTimes, [
      { bone: /spine2|spine1/i, rotations: [neutral, [0.05, 0, 0], [-0.18, 0, 0], [-0.08, 0, 0], neutral] },
      { bone: /upperarm\.r|shoulder\.r/i, rotations: [neutral, [-0.35, 0, -0.2], [-1.0, 0, 0.08], [-0.5, 0, 0.1], neutral] },
      { bone: /lowerarm\.r/i, rotations: [neutral, [-0.25, 0, 0], [-0.55, 0, 0], [-0.2, 0, 0], neutral] },
    ]),
  ].filter((clip) => clip.tracks.length > 0);
}

export class OpenWorldCityEngine {
  private container: HTMLElement;
  private save: PlayerSaveData;
  private localPlayerId: string;
  private callbacks: OpenWorldCallbacks;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private pmremGenerator: THREE.PMREMGenerator;
  private envRenderTarget: THREE.WebGLRenderTarget;
  private isSoftwareGl = false;
  private resizeObserver: ResizeObserver;

  private playerRoot = new THREE.Group();
  private charRig: CharacterRig;
  private activeCharId: CharacterId;
  private customHeroRoot: THREE.Object3D | null = null;
  private customHeroMixer: THREE.AnimationMixer | null = null;
  private customHeroClips: THREE.AnimationClip[] = [];
  private customHeroIdleClip: THREE.AnimationClip | null = null;
  private swordSlashMesh: THREE.Mesh | null = null;
  private swordSlashTimer = 0;
  private activeSkinId: string;
  private carRig: SportsCarRig;
  private crossRig: MotocrossBikeRig;
  private planeRig: AirplaneRig;
  private localEmojiSprite: THREE.Sprite | null = null;
  private localEmojiTimer = 0;
  private activeEmote = '';
  private danceTimer = 0;
  private webShotAnimTimer = 0;
  private webCooldown = 0;

  // Spider / Venom Transformation Aura, Cutscene Props & Web-Swing Rope
  private spiderBug: THREE.Group;
  private cutsceneBurger: THREE.Group;
  private cutsceneCola: THREE.Group;
  private vomitPuffs: THREE.Mesh[] = [];
  private dizzyStars: THREE.Group;
  private webRope: THREE.Mesh;
  private lampAnchors: Array<{ x: number; y: number; z: number }> = [];
  private hitRings: Array<{ mesh: THREE.Mesh; life: number; maxLife: number }> = [];
  private transformAura: THREE.Mesh;
  private guideArrow: THREE.Group;
  private missionBeacon: THREE.Mesh;
  private skyMat!: THREE.ShaderMaterial;
  private sunSprite: THREE.Sprite | null = null;
  private sunCore: THREE.Mesh | null = null;
  private moonMesh: THREE.Mesh | null = null;
  private starField: THREE.Points | null = null;
  private lighthouseBeacon: THREE.Group | null = null;
  private hemiLight!: THREE.HemisphereLight;
  private sunLight!: THREE.DirectionalLight;
  private driftingClouds: THREE.Group[] = [];
  private cloudMats: THREE.MeshStandardMaterial[] = [];
  private nightLampMats: THREE.MeshStandardMaterial[] = [];
  private gameTimeMinutes = 15 * 60 + 40; // Fast Pagi-Siang-Sore-Malam cycle!

  // Living city entities
  private colliders: BuildingCollider[] = [];
  private ramps: RampDef[] = [];
  private parkedVehicles: ParkedVehicle[] = [];
  private coins: WorldCoin[] = [];
  private pedestrians: PedestrianNpc[] = [];
  private ninjaEnemies: NinjaEnemy[] = [];
  private heroAllies: HeroAlly[] = [];
  private crackDecals: AsphaltCrackDecal[] = [];
  private debrisChunks: DebrisChunk[] = [];
  private skillEffects: SkillEffect[] = [];
  private trafficCars: TrafficCar[] = [];
  private dummies: TrainingDummy[] = [];
  private projectiles: Projectile[] = [];
  private peers = new Map<string, PeerVisual>();
  private textures: THREE.Texture[] = [];
  private oceanMat: THREE.MeshStandardMaterial | null = null;
  private oceanTimeUniform = { value: 0 };
  private grassTimeUniform = { value: 0 };
  private cameraShake = 0;

  // Dragon Boss (Master Naga Roblox!)
  private dragonRig: DragonBossRig;
  private dragonX = LANDMARKS.arena.x;
  private dragonZ = LANDMARKS.arena.z;
  private dragonYaw = 0;
  private bossHp = 1200;
  private bossMaxHp = 1200;
  private bossDefeated = false;
  private bossFireTimer = 2.4;

  // Hero Progression, Separate Sky Web-Swing & Lamp-Zip, Smooth Combat Effects
  private isSpiderMode = false;
  private isVenomMode = false;
  private isSkySwinging = false;
  private skySwingAnchor = { x: 0, y: 28, z: 0 };
  private skySwingTimer = 0;
  private skySwingDuration = 1.5;
  private flightFxTimer = 0;
  private flightSlamOnLand = false;
  private glideVx = 0;
  private glideVz = 0;
  private isLampZipping = false;
  private lampAnchorTarget = { x: 0, y: 15.65, z: 0 };
  private lampZipTimer = 0;
  private perchedLamp: { x: number; y: number; z: number } | null = null;
  private combatRedFlash = 0;
  private meleeCooldown = 0;
  private meleeAnimTimer = 0;
  private meleeComboStep: 0 | 1 | 2 = 0;
  private skillCooldown = 0;
  private skillMaxCooldown = 4.5;
  private skillAnimTimer = 0;
  private skillAnimClip: 'SkillCast' | 'HeroSlam' = 'SkillCast';
  private heroSpeedBuffTimer = 0;
  private playerHp = 100;
  private playerMaxHp = 100;
  private heroLevel = 1;
  private heroPower = 28;
  private lastHitInfo: { target: string; dmg: number; hp: number; maxHp: number } | null = null;
  private lastHitTimer = 0;
  private missionStep = 0; // 0: shop, 1: dojo, 2: ninjas, 3: arcade, 4: patrol+commander, 5: dragon, 6: free roam
  private trainingHits = 0;
  private ninjasDefeated = 0;
  private ninjasTarget = 5;
  private commanderDefeated = false;
  private usedSkyOrLamp = false;

  // Origin Cutscene State (Burger + Coca-Cola + Spider inside!) + Wife NPC Sari + Story Dialogs + Final Ending Movie
  private wifeRig!: CharacterRig;
  private wifeX = -2.2;
  private wifeZ = 64.5;
  private wifeYaw = 0.7;
  private cutscenePhase: CutscenePhase = 'walk_buy';
  private cutsceneTime = 0;
  private cutsceneCaption = 'Jalan-jalan sore, laper banget nih! Beli Burger sama Coca-Cola ah!';
  private spokenStages = new Set<string>();
  private storyDialog: StoryDialogData | null = null;
  private storyDialogTimer = 0;
  private endingMoviePhase: 'idle' | 'playing' | 'done' = 'idle';
  private endingMovieTime = 0;
  private endingMovieCaption = '';
  private endingFireworkTimer = 0;
  private spokenEndingBeats = new Set<number>();

  // Player Physics State (San Andreas Spawn at Grove Street!)
  private px = 0;
  private py = 0;
  private pz = 68;
  private yaw = Math.PI;
  private speed = 0;
  private vy = 0;
  private pitch = 0;
  private roll = 0;
  private grounded = true;
  private vehicle: WorldVehicleKind = 'foot';
  private coinsCollected = 0;
  private wheelSpin = 0;
  private animTime = 0;
  private footstepTimer = 0;
  private cameraYawOffset = 0;
  private isDraggingCam = false;
  private lastDragX = 0;

  // Timers
  private netSyncTimer = 0;
  private hudThrottle = 0;
  private fpsSamples = 60;
  private engineStarted = false;

  // Inputs
  private keys = new Set<string>();
  private virtualInput = { moveX: 0, moveZ: 0, throttle: 0, steer: 0, pitchCmd: 0, sprint: 0 };

  // Loop
  private disposed = false;
  private rafId = 0;
  private timerId = 0;
  private lastTs = 0;
  private checkpointSaveTimer = 0;
  private restoringCheckpoint = false;

  constructor(
    container: HTMLElement,
    save: PlayerSaveData,
    localPlayerId: string,
    callbacks: OpenWorldCallbacks,
    restoreCheckpoint = false
  ) {
    this.container = container;
    this.save = save;
    this.localPlayerId = localPlayerId;
    this.callbacks = callbacks;
    if (restoreCheckpoint) {
      try {
        const raw = localStorage.getItem('spiderme-world-checkpoint-v1');
        const checkpoint = raw ? JSON.parse(raw) as { x?: number; y?: number; z?: number; yaw?: number; vehicle?: WorldVehicleKind } : null;
        if (checkpoint && Number.isFinite(checkpoint.x) && Number.isFinite(checkpoint.z)) {
          this.px = checkpoint.x as number;
          this.py = Number.isFinite(checkpoint.y) ? checkpoint.y as number : 0;
          this.pz = checkpoint.z as number;
          this.yaw = Number.isFinite(checkpoint.yaw) ? checkpoint.yaw as number : Math.PI;
          this.vehicle = checkpoint.vehicle === 'car' || checkpoint.vehicle === 'cross' || checkpoint.vehicle === 'plane' ? checkpoint.vehicle : 'foot';
          this.cutscenePhase = 'done';
          this.restoringCheckpoint = true;
          this.activeCharId = save.selectedCharacterId;
          this.activeSkinId = save.selectedSkinId;
          this.isSpiderMode = save.selectedCharacterId === 'spider';
          this.isVenomMode = save.selectedCharacterId === 'venom';
        }
      } catch { /* corrupted or unavailable local checkpoint: start story normally */ }
    }
    // Start origin cutscene as Fictor so he visibly eats the burger & transforms into Spiderme
    this.activeCharId = 'fictor';
    this.activeSkinId = 'fictor_default';
    this.isSpiderMode = false;
    this.isVenomMode = false;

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
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = save.settings.graphicsQuality !== 'lite';
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    const gl = this.renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const gpuStr = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
    this.isSoftwareGl = /SwiftShader|llvmpipe|Software/i.test(gpuStr);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2('#BAE6FD', 0.0022);

    this.camera = new THREE.PerspectiveCamera(64, width / height, 0.2, 920);
    this.camera.position.set(0, 7, 82);

    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.envRenderTarget = this.pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    this.scene.environmentIntensity = 0.72;

    // Dynamic Day / Sunset / Night Sky + Sun + Moon + Starfield Dome
    this.skyMat = createSkyMat();
    this.scene.add(new THREE.Mesh(new THREE.SphereGeometry(760, 24, 16), this.skyMat));
    const sunHaloTex = createSunHaloTex();
    this.textures.push(sunHaloTex);
    this.sunSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: sunHaloTex, transparent: true, depthWrite: false })
    );
    this.sunSprite.position.set(185, 195, -240);
    this.sunSprite.scale.set(110, 110, 1);
    this.scene.add(this.sunSprite);

    this.sunCore = new THREE.Mesh(
      new THREE.SphereGeometry(18, 18, 18),
      new THREE.MeshBasicMaterial({ color: '#FEF9C3' })
    );
    this.sunCore.position.copy(this.sunSprite.position);
    this.scene.add(this.sunCore);

    this.moonMesh = new THREE.Mesh(
      new THREE.SphereGeometry(14, 16, 16),
      new THREE.MeshBasicMaterial({ color: '#E2E8F0' })
    );
    this.moonMesh.position.set(-185, 165, -240);
    this.moonMesh.visible = false;
    this.scene.add(this.moonMesh);

    const starPos = new Float32Array(260 * 3);
    for (let s = 0; s < 260; s += 1) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.44;
      const r = 680;
      starPos[s * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[s * 3 + 1] = r * Math.cos(phi) + 25;
      starPos[s * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.starField = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ color: '#F8FAFC', size: 2.8, transparent: true, opacity: 0.0, sizeAttenuation: false })
    );
    this.scene.add(this.starField);

    this.hemiLight = new THREE.HemisphereLight('#FEF9C3', '#15803D', 1.12);
    this.scene.add(this.hemiLight);
    this.sunLight = new THREE.DirectionalLight('#FFF7ED', 2.25);
    this.sunLight.position.set(115, 150, 60);
    this.sunLight.castShadow = save.settings.graphicsQuality !== 'lite';
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 420;
    this.sunLight.shadow.camera.left = -165;
    this.sunLight.shadow.camera.right = 165;
    this.sunLight.shadow.camera.top = 165;
    this.sunLight.shadow.camera.bottom = -165;
    this.scene.add(this.sunLight);

    this.buildGtaCityMap();
    this.buildLibertyCityDistrict();
    this.spawnLivingCityActors();

    // Boss Master Naga Roblox in Arena Naga!
    this.dragonRig = buildRobloxDragonBossMesh();
    this.dragonRig.group.position.set(this.dragonX, 0, this.dragonZ);
    this.dragonRig.group.scale.setScalar(1.25);
    this.scene.add(this.dragonRig.group);

    // Cutscene Spider, Burger, Coca-Cola, Vomit Puffs, Dizzy Stars & Transform Aura
    this.spiderBug = buildSpiderBugMesh();
    this.spiderBug.scale.setScalar(1.35);
    this.spiderBug.visible = false;
    this.scene.add(this.spiderBug);

    this.cutsceneBurger = buildBurgerMesh();
    this.cutsceneBurger.visible = false;
    this.scene.add(this.cutsceneBurger);

    this.cutsceneCola = buildColaCanMesh();
    this.cutsceneCola.visible = false;
    this.scene.add(this.cutsceneCola);

    for (let i = 0; i < 8; i += 1) {
      const puff = new THREE.Mesh(
        new THREE.SphereGeometry(0.16 + (i % 3) * 0.06, 8, 8),
        new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? '#A3E635' : '#FACC15',
          transparent: true,
          opacity: 0.85,
        })
      );
      puff.visible = false;
      this.scene.add(puff);
      this.vomitPuffs.push(puff);
    }

    this.dizzyStars = new THREE.Group();
    const starMat = new THREE.MeshBasicMaterial({ color: '#FDE047' });
    for (let s = 0; s < 4; s += 1) {
      const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), starMat);
      const ang = (s / 4) * Math.PI * 2;
      star.position.set(Math.cos(ang) * 0.72, 0, Math.sin(ang) * 0.72);
      this.dizzyStars.add(star);
    }
    this.dizzyStars.visible = false;
    this.scene.add(this.dizzyStars);

    // 3D White Web-Swing Rope anchored to tall street lamps!
    const ropeGeo = new THREE.CylinderGeometry(0.05, 0.05, 1, 6);
    ropeGeo.rotateX(Math.PI / 2);
    this.webRope = new THREE.Mesh(
      ropeGeo,
      new THREE.MeshBasicMaterial({ color: '#F8FAFC', transparent: true, opacity: 0.95 })
    );
    this.webRope.visible = false;
    this.scene.add(this.webRope);

    this.transformAura = new THREE.Mesh(
      new THREE.SphereGeometry(2.2, 20, 16),
      new THREE.MeshBasicMaterial({
        color: '#EF4444',
        wireframe: true,
        transparent: true,
        opacity: 0.85,
      })
    );
    this.transformAura.visible = false;
    this.scene.add(this.transformAura);

    // Iconic Roblox-style bouncing 3D Guide Arrow above player
    this.guideArrow = buildGuideArrowMesh();
    this.guideArrow.position.set(0, 3.0, 0);
    this.playerRoot.add(this.guideArrow);

    // Tall translucent Mission Beacon column at current target
    this.missionBeacon = new THREE.Mesh(
      new THREE.CylinderGeometry(2.4, 2.8, 36, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: '#FACC15',
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.scene.add(this.missionBeacon);
    this.updateMissionBeacon();

    // Player character + vehicles
    this.charRig = buildCharacterRig(this.activeCharId, this.activeSkinId);
    this.carRig = buildSportsCarMesh('#EF4444');
    this.carRig.group.visible = false;
    this.crossRig = buildMotocrossBikeMesh('#F97316');
    this.crossRig.group.visible = false;
    this.planeRig = buildAirplaneMesh('#FACC15');
    this.planeRig.group.visible = false;

    this.playerRoot.add(this.charRig.root, this.carRig.group, this.crossRig.group, this.planeRig.group);
    this.playerRoot.position.set(this.px, this.py, this.pz);
    this.playerRoot.rotation.y = this.yaw;
    this.scene.add(this.playerRoot);

    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.applyGraphicsSettings(save.settings);
    this.recomputeHeroPowerFromUpgrade();
    // New Game plays the origin cutscene; Continue restores the last local checkpoint.
    if (!this.restoringCheckpoint) {
      this.emitCutsceneVoice('walk_buy', 'Hari biasa yang damai. Sepulang sekolah, Fictor merasa lapar dan mampir membeli burger serta minuman.');
    } else {
      this.charRig = buildCharacterRig(this.activeCharId, this.activeSkinId);
      this.playerRoot.remove(this.charRig.root);
      this.playerRoot.add(this.charRig.root);
      this.playerRoot.position.set(this.px, this.py, this.pz);
      this.playerRoot.rotation.y = this.yaw;
      if (this.vehicle !== 'foot') this.setVehicle(this.vehicle);
    }

    this.emitHud();
    this.lastTs = performance.now();
    this.scheduleNextFrame();
  }

  private persistWorldCheckpoint() {
    if (this.cutscenePhase !== 'done') return;
    try {
      localStorage.setItem('spiderme-world-checkpoint-v1', JSON.stringify({
        x: this.px, y: this.py, z: this.pz, yaw: this.yaw, vehicle: this.vehicle, savedAt: Date.now(),
      }));
    } catch { /* local storage may be disabled or full */ }
  }

  public syncSaveData(nextSave: PlayerSaveData) {
    this.save = nextSave;
    this.recomputeHeroPowerFromUpgrade();
    this.emitHud();
  }

  private recomputeHeroPowerFromUpgrade() {
    const upgradeLv = Math.max(1, Math.min(10, this.save.characterLevels?.[this.activeCharId] || 1));
    const dojoBonus = Math.min(16, Math.floor(this.trainingHits / 3) * 4);
    this.heroLevel = upgradeLv;
    // Lv.1 = 28 DMG -> Lv.10 = 100 DMG (plus optional dojo bonus capped at 100)
    this.heroPower = Math.min(100, 28 + (upgradeLv - 1) * 8 + (upgradeLv < 10 ? dojoBonus : 0));
  }

  public applyGraphicsSettings(settings: GameSettings) {
    const q = settings.graphicsQuality;
    const maxDpr = q === 'ultra' ? 2 : q === 'hd' ? 1.5 : 1;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    this.renderer.shadowMap.enabled = q !== 'lite';
    this.sunLight.castShadow = q !== 'lite';
    if (q === 'ultra') {
      this.renderer.toneMappingExposure = settings.enableBloom ? 1.32 : 1.22;
      this.scene.environmentIntensity = 1.05;
      this.sunLight.intensity = 2.65;
    } else if (q === 'hd') {
      this.renderer.toneMappingExposure = 1.12;
      this.scene.environmentIntensity = 0.72;
      this.sunLight.intensity = 2.25;
    } else {
      this.renderer.toneMappingExposure = 1.0;
      this.scene.environmentIntensity = 0.48;
      this.sunLight.intensity = 1.85;
    }
    const width = Math.max(320, this.container.clientWidth);
    const height = Math.max(240, this.container.clientHeight);
    this.renderer.setSize(width, height, false);
  }

  private emitCutsceneVoice(stage: string, text: string) {
    if (this.spokenStages.has(stage)) return;
    this.spokenStages.add(stage);
    this.cutsceneCaption = text;
    if (stage === 'vomit_a') {
      audioEngine.playVomitGag();
      audioEngine.playCough();
    } else if (stage === 'faint_b') {
      audioEngine.playFaintThud();
    } else if (stage === 'wake_up') {
      audioEngine.playPowerAura();
    } else if (stage === 'hero_drop') {
      audioEngine.playCutsceneSwoosh();
    } else if (stage === 'hero_slam') {
      audioEngine.playAsphaltSlam(1.25);
      this.spawnAsphaltCrackImpact(this.px, this.pz, 1.35);
      this.cameraShake = 0.85;
    }
    audioEngine.speakDubbingId(text);
  }

  private spawnAsphaltCrackImpact(x: number, z: number, scale = 1.15) {
    const crack = buildAsphaltCrackMesh(scale);
    crack.position.set(x, 0.02, z);
    crack.rotation.y = Math.random() * Math.PI * 2;
    this.scene.add(crack);
    this.crackDecals.push({ mesh: crack, life: 28 });
    if (this.crackDecals.length > 16) {
      const oldest = this.crackDecals.shift();
      if (oldest) {
        this.scene.remove(oldest.mesh);
      }
    }

    // Spawn flying dark asphalt & spark debris chunks!
    const chunkGeo = new THREE.BoxGeometry(0.28, 0.16, 0.28);
    const chunkMat = new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.9 });
    for (let i = 0; i < 12; i += 1) {
      const ang = (i / 12) * Math.PI * 2 + Math.random() * 0.4;
      const spd = 4.5 + Math.random() * 6.5;
      const chunk = new THREE.Mesh(chunkGeo, chunkMat);
      chunk.position.set(x + Math.cos(ang) * 0.4, 0.25, z + Math.sin(ang) * 0.4);
      this.scene.add(chunk);
      this.debrisChunks.push({
        mesh: chunk,
        vx: Math.cos(ang) * spd,
        vy: 5.5 + Math.random() * 5.0,
        vz: Math.sin(ang) * spd,
        rotX: (Math.random() - 0.5) * 14,
        rotZ: (Math.random() - 0.5) * 14,
        life: 1.1 + Math.random() * 0.4,
      });
    }
    this.spawnHitRing(x, 0.35, z, '#FACC15');
    this.panicPedestriansNear(x, z, 24);
  }

  private hideCutsceneProps() {
    this.spiderBug.visible = false;
    this.cutsceneBurger.visible = false;
    this.cutsceneCola.visible = false;
    this.dizzyStars.visible = false;
    this.transformAura.visible = false;
    this.vomitPuffs.forEach((p) => (p.visible = false));
  }

  private showStoryDialog(
    id: string,
    speaker: string,
    role: string,
    accentHex: string,
    text: string,
    portraitLabel: string
  ) {
    this.storyDialog = { id, speaker, role, accentHex, text, portraitLabel };
    this.storyDialogTimer = 7.0;
    audioEngine.speakDubbingId(text);
    this.emitHud();
  }

  public dismissStoryDialog() {
    if (!this.storyDialog) return;
    this.storyDialog = null;
    this.storyDialogTimer = 0;
    audioEngine.stopDubbing();
    this.emitHud();
  }

  private triggerEndingMovie() {
    if (this.endingMoviePhase === 'playing') return;
    audioEngine.stopDubbing();
    this.storyDialog = null;
    this.storyDialogTimer = 0;
    this.endingMoviePhase = 'playing';
    this.endingMovieTime = 0;
    this.endingFireworkTimer = 0;
    this.spokenEndingBeats.clear();
    this.setVehicle('foot');
    this.isSkySwinging = false;
    this.isLampZipping = false;
    this.perchedLamp = null;
    this.webRope.visible = false;
    this.px = 0;
    this.py = 0;
    this.pz = 66;
    this.yaw = Math.PI;
    this.wifeX = -1.8;
    this.wifeZ = 66;
    this.wifeYaw = Math.PI;
    this.endingMovieCaption = 'Sari (Istri Arie): "Kamu berhasil mengalahkan Master Naga, suamiku! Kota 3D akhirnya damai!"';
    audioEngine.playLevelClear();
    audioEngine.speakDubbingId('Kamu berhasil mengalahkan Master Naga, suamiku! Kota 3D akhirnya damai!');
    this.emitHud();
  }

  public skipEndingMovie() {
    if (this.endingMoviePhase !== 'playing') return;
    audioEngine.stopDubbing();
    this.endingMoviePhase = 'done';
    this.endingMovieCaption = '';
    this.wifeX = -3.8;
    this.wifeZ = 64.8;
    if (this.missionStep < 6) {
      this.missionStep = 6;
    }
    this.updateMissionBeacon();
    this.showStoryDialog(
      'ending_free',
      'Sari (Istri Arie)',
      'Istri Arie • Grove Street',
      '#EC4899',
      'Kota sudah aman! Yuk jelajahi semua sudut Kota 3D & coba semua 29 hero keren!',
      'SR'
    );
  }

  public replayEndingMovie() {
    this.triggerEndingMovie();
  }

  public teleportCity(cityName: 'grove' | 'la' | 'miami' | 'spongebob' | 'liberty') {
    audioEngine.unlock();
    audioEngine.playPowerAura();
    this.isSkySwinging = false;
    this.isLampZipping = false;
    this.perchedLamp = null;
    this.webRope.visible = false;
    this.setVehicle('foot');

    if (cityName === 'grove') {
      this.px = 0;
      this.py = 0;
      this.pz = 68;
      this.wifeX = -3.8;
      this.wifeZ = 64.8;
      this.callbacks.onEventToast?.('Teleport ke Kota 1: Grove Street & Store');
    } else if (cityName === 'la') {
      this.px = -120;
      this.py = 0;
      this.pz = -110;
      this.wifeX = -123;
      this.wifeZ = -114;
      this.callbacks.onEventToast?.('Teleport ke Kota 2: Los Angeles Downtown (Skyscraper Angel)');
    } else if (cityName === 'miami') {
      this.px = 185;
      this.py = 0;
      this.pz = 130;
      this.wifeX = 182;
      this.wifeZ = 126;
      this.callbacks.onEventToast?.('Teleport ke Kota 3: City Miami Beach & Airport');
    } else if (cityName === 'spongebob') {
      this.px = 0;
      this.py = 0;
      this.pz = -275;
      this.wifeX = -3;
      this.wifeZ = -278;
      this.callbacks.onEventToast?.('Teleport ke Kota 4: Spongebob Bikini Bottom Undersea!');
    } else if (cityName === 'liberty') {
      this.px = 440;
      this.py = 0;
      this.pz = -405;
      this.wifeX = 436;
      this.wifeZ = -410;
      this.callbacks.onEventToast?.('Selamat datang di Liberty City! Distrik Downtown & Docks siap dijelajahi.');
    }
    this.yaw = Math.PI;
    this.emitHud();
  }

  public skipCutscene() {
    if (this.cutscenePhase === 'done') return;
    audioEngine.stopDubbing();
    this.cutscenePhase = 'done';
    this.hideCutsceneProps();
    if (!this.isSpiderMode && !this.isVenomMode) {
      this.applyCharacterSkin('spider', 'spider_default');
    }
    this.px = 0;
    this.py = 0;
    this.pz = 66;
    this.yaw = Math.PI;
    this.wifeX = -3.8;
    this.wifeZ = 64.8;
    this.updateMissionBeacon();
    if (this.missionStep === 0) {
      this.showStoryDialog(
        'misi1_start',
        'Sari (Istri Arie)',
        'Istri Arie • Grove Street',
        '#EC4899',
        'Sayang, kamu beneran jadi Spiderme! Jalanan masih tenang, yuk ke Toko Baju dulu pilih kostum terbaikmu!',
        'SR'
      );
    } else {
      this.emitHud();
    }
  }

  public replayCutscene() {
    audioEngine.stopDubbing();
    this.spokenStages.clear();
    this.hideCutsceneProps();
    this.storyDialog = null;
    this.endingMoviePhase = 'idle';
    this.cutscenePhase = 'walk_buy';
    this.cutsceneTime = 0;
    this.isSkySwinging = false;
    this.isLampZipping = false;
    this.perchedLamp = null;
    this.glideVx = 0;
    this.glideVz = 0;
    this.webRope.visible = false;
    this.setVehicle('foot');
    this.applyCharacterSkin('fictor', 'fictor_default');
    this.px = 0;
    this.py = 0;
    this.pz = 70;
    this.yaw = Math.PI / 2;
    this.wifeX = -2.2;
    this.wifeZ = 64.5;
    this.emitCutsceneVoice('walk_buy', 'Hari biasa penuh kedamaian. Sepulang sekolah, Fictor merasa lapar lalu mampir membeli burger dan minuman favoritnya.');
    this.emitHud();
  }

  public async loadCustomHeroModel(modelBlob: Blob, heroName: string) {
    const objectUrl = URL.createObjectURL(modelBlob);
    try {
      const gltf = await new GLTFLoader().loadAsync(objectUrl);
      if (this.disposed) return;
      if (this.customHeroRoot) this.playerRoot.remove(this.customHeroRoot);
      this.customHeroMixer?.stopAllAction();
      this.customHeroMixer = null;
      const model = gltf.scene;
      this.customHeroClips = gltf.animations.length > 0 ? gltf.animations : createProceduralCustomHeroClips(model);
      this.customHeroIdleClip = this.customHeroClips.find((clip) => /idle|stand|breath/i.test(clip.name)) || this.customHeroClips[0] || null;
      model.traverse((node) => {
        if (node instanceof THREE.Mesh) {
          node.castShadow = true;
          node.receiveShadow = true;
          if (node.material) {
            const materials = Array.isArray(node.material) ? node.material : [node.material];
            materials.forEach((material) => { material.side = THREE.DoubleSide; });
          }
        }
      });
      const bounds = new THREE.Box3().setFromObject(model);
      const size = bounds.getSize(new THREE.Vector3());
      const height = Math.max(0.01, size.y);
      const scale = 2.25 / height;
      model.scale.setScalar(scale);
      const scaledBounds = new THREE.Box3().setFromObject(model);
      const center = scaledBounds.getCenter(new THREE.Vector3());
      model.position.x -= center.x;
      model.position.z -= center.z;
      model.position.y -= scaledBounds.min.y;
      model.name = `CustomHero:${heroName}`;
      this.playerRoot.add(model);
      this.customHeroRoot = model;
      this.charRig.root.visible = false;
      if (this.customHeroClips.length > 0) {
        this.customHeroMixer = new THREE.AnimationMixer(model);
        const idle = this.customHeroIdleClip || gltf.animations[0];
        const action = this.customHeroMixer.clipAction(idle);
        action.reset().fadeIn(0.2).play();
        this.customHeroMixer.addEventListener('finished', () => {
          if (!this.customHeroMixer || !this.customHeroIdleClip) return;
          this.customHeroMixer.stopAllAction();
          this.customHeroMixer.clipAction(this.customHeroIdleClip).reset().fadeIn(0.16).play();
        });
      }
      this.callbacks.onEventToast?.(`Hero ${heroName} berhasil dimuat!`);
      this.emitHud();
    } catch (error) {
      this.callbacks.onEventToast?.('Model gagal dimuat. Pastikan file GLB valid dan rig humanoid.');
      return;
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }

  public clearCustomHeroModel() {
    if (this.customHeroRoot) {
      this.playerRoot.remove(this.customHeroRoot);
      this.customHeroRoot.traverse((node) => {
        if (node instanceof THREE.Mesh) {
          node.geometry.dispose();
          const materials = Array.isArray(node.material) ? node.material : [node.material];
          materials.forEach((material) => material.dispose());
        }
      });
      this.customHeroRoot = null;
    }
    this.customHeroMixer?.stopAllAction();
    this.customHeroMixer = null;
    this.customHeroClips = [];
    this.customHeroIdleClip = null;
    this.charRig.root.visible = this.vehicle === 'foot' || this.vehicle === 'cross';
  }

  public triggerHeroCombatSkill(slot: 1 | 2 | 3 | 'ultimate') {
    if (this.cutscenePhase !== 'done' || this.endingMoviePhase === 'playing' || this.skillCooldown > 0) return;
    if (this.vehicle !== 'foot') this.setVehicle('foot');
    audioEngine.unlock();
    const ultimate = slot === 'ultimate';
    const colors: Record<string, string> = { '1': '#38BDF8', '2': '#A855F7', '3': '#F97316', ultimate: '#FACC15' };
    const color = colors[String(slot)];
    const skillIndex = typeof slot === 'number' ? slot : 4;
    const cooldown = ultimate ? 9 : 2.8 + skillIndex * 0.45;
    this.skillMaxCooldown = cooldown;
    this.skillCooldown = cooldown;
    this.skillAnimTimer = ultimate ? 0.9 : 0.58;
    this.skillAnimClip = 'SkillCast';
    this.danceTimer = 0;
    audioEngine.playHeroSkill(this.activeCharId);
    if (this.customHeroMixer && this.customHeroClips.length > 0) {
      const preferredClipPattern = slot === 1 ? /sword|slash/i : slot === 2 ? /room/i : slot === 3 ? /shambles|teleport/i : /gamma|ultimate/i;
      const attackClip = this.customHeroClips.find((clip) => preferredClipPattern.test(clip.name)) || this.customHeroClips.find((clip) => /attack|slash|sword|skill|melee/i.test(clip.name));
      if (attackClip) {
        this.customHeroMixer.stopAllAction();
        this.customHeroMixer.clipAction(attackClip).reset().setLoop(THREE.LoopOnce, 1).fadeIn(0.08).play();
      }
    }
    if (this.swordSlashMesh) {
      this.playerRoot.remove(this.swordSlashMesh);
      this.swordSlashMesh.geometry.dispose();
      const oldMaterial = this.swordSlashMesh.material;
      if (Array.isArray(oldMaterial)) oldMaterial.forEach((material) => material.dispose());
      else oldMaterial.dispose();
    }
    const slashMaterial = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.96, side: THREE.DoubleSide, depthWrite: false });
    const slash = new THREE.Mesh(new THREE.TorusGeometry(1.25, ultimate ? 0.2 : 0.12, 8, 32, Math.PI * 1.28), slashMaterial);
    slash.position.set(0, 1.25, 1.2);
    slash.rotation.set(0.15, 0, -0.85);
    slash.scale.setScalar(0.3);
    this.playerRoot.add(slash);
    this.swordSlashMesh = slash;
    this.swordSlashTimer = ultimate ? 0.82 : 0.5;
    const dirX = Math.sin(this.yaw);
    const dirZ = Math.cos(this.yaw);
    const reach = ultimate ? 7.5 : 2.8 + skillIndex * 1.25;
    const radius = ultimate ? 8.5 : 2.8 + skillIndex * 1.2;
    const damage = Math.round(this.heroPower * (ultimate ? 3.4 : 1.0 + skillIndex * 0.42));
    const hitX = this.px + dirX * reach;
    const hitZ = this.pz + dirZ * reach;
    this.spawnHitRing(hitX, 1.15, hitZ, color);
    this.applySkillAoE(hitX, hitZ, radius, damage, true, 'push');
    if (ultimate) {
      this.cameraShake = Math.max(this.cameraShake, 0.72);
      this.combatRedFlash = Math.max(this.combatRedFlash, 0.72);
    }
    this.callbacks.onEventToast?.(ultimate ? `ULTIMATE! ${damage} DMG` : `SKILL ${slot}! ${damage} DMG`);
    this.emitHud();
  }

  public applyCharacterSkin(characterId: CharacterId, skinId: string) {
    this.clearCustomHeroModel();
    this.activeCharId = characterId;
    this.activeSkinId = skinId;
    this.isSpiderMode = characterId === 'spider';
    this.isVenomMode = characterId === 'venom';
    this.skillMaxCooldown = HERO_SKILLS[characterId].cooldownSec;
    this.skillCooldown = 0;
    this.recomputeHeroPowerFromUpgrade();
    const parent = this.charRig.root.parent || this.playerRoot;
    parent.remove(this.charRig.root);
    this.charRig = buildCharacterRig(characterId, skinId);
    this.charRig.root.visible = this.vehicle === 'foot' || this.vehicle === 'cross';
    if (this.vehicle === 'cross') {
      this.crossRig.riderSeat.add(this.charRig.root);
    } else {
      this.playerRoot.add(this.charRig.root);
      this.charRig.root.position.set(0, 0, 0);
      this.charRig.root.rotation.set(0, 0, 0);
    }
    this.emitHud();
  }

  public toggleSpiderMode() {
    audioEngine.unlock();
    if (this.isSpiderMode) {
      const fallbackChar = this.save.selectedCharacterId === 'spider' ? 'fictor' : this.save.selectedCharacterId;
      const fallbackSkin = this.save.selectedCharacterId === 'spider' ? 'fictor_default' : this.save.selectedSkinId;
      this.applyCharacterSkin(fallbackChar, fallbackSkin);
      this.callbacks.onEventToast?.('Mode Normal Aktif');
    } else {
      audioEngine.playPowerAura();
      this.applyCharacterSkin('spider', 'spider_default');
      this.callbacks.onEventToast?.('Kostum Spiderme Aktif! Pakai Jaring & Terbang ke lampu!');
    }
  }

  public toggleVenomMode() {
    audioEngine.unlock();
    if (this.isVenomMode) {
      const fallbackChar = this.save.selectedCharacterId === 'venom' ? 'fictor' : this.save.selectedCharacterId;
      const fallbackSkin = this.save.selectedCharacterId === 'venom' ? 'fictor_default' : this.save.selectedSkinId;
      this.applyCharacterSkin(fallbackChar, fallbackSkin);
      this.callbacks.onEventToast?.('Mode Normal Aktif');
    } else {
      audioEngine.playPowerAura();
      this.combatRedFlash = Math.max(this.combatRedFlash, 0.45);
      this.applyCharacterSkin('venom', 'venom_default');
      this.callbacks.onEventToast?.('Kostum VENOM Symbiote Aktif! Kekuatan 2x Lipat!');
    }
  }

  private findNearestLamp(maxDist = 72): { x: number; y: number; z: number } | null {
    let best: { x: number; y: number; z: number } | null = null;
    let bestDist = maxDist;
    for (const a of this.lampAnchors) {
      const d = Math.hypot(a.x - this.px, a.z - this.pz);
      if (d < bestDist) {
        bestDist = d;
        best = a;
      }
    }
    return best;
  }

  // Mechanic 1: TERBANG (Unique per-hero flight power — NOT Spiderme web-swing for other heroes!)
  public triggerSkyWebSwing() {
    if (this.cutscenePhase !== 'done') return;
    if (this.vehicle !== 'foot') {
      this.setVehicle('foot');
    }
    audioEngine.unlock();

    this.isLampZipping = false;
    this.perchedLamp = null;

    const flight = HERO_FLIGHT_SKILLS[this.activeCharId];
    const dirX = Math.sin(this.yaw);
    const dirZ = Math.cos(this.yaw);
    this.skySwingAnchor = {
      x: this.px + dirX * 26,
      y: Math.max(26, this.py + 22),
      z: this.pz + dirZ * 26,
    };
    this.isSkySwinging = true;
    this.skySwingTimer = 0;
    this.skySwingDuration = flight.durationSec;
    this.flightFxTimer = 0;
    this.flightSlamOnLand = flight.style === 'titan_leap';
    this.glideVx = dirX * flight.horizSpeed;
    this.glideVz = dirZ * flight.horizSpeed;
    this.grounded = false;
    this.danceTimer = 0;
    this.vy = flight.launchVy;
    this.webRope.visible = flight.style === 'web_swing';
    if (flight.style === 'web_swing') {
      (this.webRope.material as THREE.MeshBasicMaterial).color.set('#F8FAFC');
    }

    // Immediate signature takeoff VFX per character!
    if (flight.style === 'titan_leap') {
      this.spawnAsphaltCrackImpact(this.px, this.pz, 1.05);
      this.spawnHitRing(this.px, this.py + 0.35, this.pz, flight.colorHex);
      this.cameraShake = Math.max(this.cameraShake, 0.32);
    } else if (flight.style === 'mystic_levitate' || flight.style === 'photon_flight' || flight.style === 'cosmic_surf') {
      const mandala = buildSkillMandalaMesh();
      mandala.position.set(this.px, this.py + 0.35, this.pz);
      mandala.scale.setScalar(flight.style === 'cosmic_surf' ? 1.05 : 0.85);
      this.scene.add(mandala);
      this.skillEffects.push({
        kind: 'mandala',
        mesh: mandala,
        x: mandala.position.x,
        y: mandala.position.y,
        z: mandala.position.z,
        dirX,
        dirZ,
        life: 0.75,
        maxLife: 0.75,
        isPlayer: true,
        dmg: 0,
      });
    } else if (flight.style === 'thunder_flight') {
      const bolt = buildSkillLightningMesh();
      bolt.position.set(this.px, this.py + 0.2, this.pz);
      bolt.scale.setScalar(0.75);
      this.scene.add(bolt);
      this.skillEffects.push({
        kind: 'lightning',
        mesh: bolt,
        x: bolt.position.x,
        y: bolt.position.y,
        z: bolt.position.z,
        dirX,
        dirZ,
        life: 0.42,
        maxLife: 0.42,
        isPlayer: true,
        dmg: 0,
      });
    } else if (flight.style === 'shield_glide' || flight.style === 'wing_flight') {
      const shield = buildSkillShieldDiscMesh();
      shield.position.set(this.px, this.py + 0.5, this.pz);
      this.scene.add(shield);
      this.skillEffects.push({
        kind: 'dome',
        mesh: shield,
        x: shield.position.x,
        y: shield.position.y,
        z: shield.position.z,
        dirX,
        dirZ,
        life: 0.55,
        maxLife: 0.55,
        isPlayer: true,
        dmg: 0,
      });
    } else {
      this.spawnHitRing(this.px, this.py + 0.65, this.pz, flight.colorHex);
    }

    this.usedSkyOrLamp = true;
    this.checkPatrolMissionDone();
    audioEngine.playHeroFlight(this.activeCharId);
    this.callbacks.onEventToast?.(`${flight.name}!`);
    this.emitHud();
  }

  // Mechanic 2: LAMPU (Hero-specific grapple/boost onto nearest tall street lamp!)
  public triggerLampZip() {
    if (this.cutscenePhase !== 'done') return;
    if (this.vehicle !== 'foot') {
      this.setVehicle('foot');
    }
    audioEngine.unlock();

    this.isSkySwinging = false;
    this.flightSlamOnLand = false;
    this.glideVx = 0;
    this.glideVz = 0;

    if (this.isLampZipping || this.perchedLamp) {
      this.isLampZipping = false;
      this.perchedLamp = null;
      this.webRope.visible = false;
      this.vy = 8.0;
      this.grounded = false;
      this.callbacks.onEventToast?.('Melompat turun dari lampu!');
      this.emitHud();
      return;
    }

    const best = this.findNearestLamp(72);
    if (!best) {
      this.callbacks.onEventToast?.('Dekati tiang lampu jalan dulu (dalam 72m)!');
      return;
    }

    const flight = HERO_FLIGHT_SKILLS[this.activeCharId];
    this.lampAnchorTarget = { x: best.x, y: 15.65, z: best.z };
    this.isLampZipping = true;
    this.lampZipTimer = 0;
    this.grounded = false;
    this.danceTimer = 0;
    this.vy = 0;
    this.usedSkyOrLamp = true;
    const usesRope = this.activeCharId === 'spider' || this.activeCharId === 'venom';
    this.webRope.visible = usesRope;
    if (usesRope) {
      (this.webRope.material as THREE.MeshBasicMaterial).color.set(
        this.activeCharId === 'venom' ? '#A855F7' : '#FDE047'
      );
    } else {
      this.spawnHitRing(this.px, this.py + 0.5, this.pz, flight.colorHex);
    }
    audioEngine.playHeroFlight(this.activeCharId);
    this.emitHud();
  }

  private panicPedestriansNear(ox: number, oz: number, radius = 22) {
    for (const p of this.pedestrians) {
      const dx = p.x - ox;
      const dz = p.z - oz;
      const dist = Math.hypot(dx, dz);
      if (dist < radius) {
        const len = Math.max(0.2, dist);
        p.panicTimer = 4.5 + Math.random() * 2.0;
        p.panicVx = (dx / len) * (8.5 + Math.random() * 3.5);
        p.panicVz = (dz / len) * (8.5 + Math.random() * 3.5);
      }
    }
  }

  private checkPatrolMissionDone() {
    if (this.missionStep === 4 && this.commanderDefeated && this.usedSkyOrLamp) {
      this.missionStep = 5;
      this.callbacks.onCoinEarned(400, 220);
      this.callbacks.onEventToast?.('Komandan Ninja Kalah (+400 Koin)! Maju lawan BOS MASTER NAGA!');
      audioEngine.playDragonRoar();
      this.updateMissionBeacon();
      this.showStoryDialog(
        'misi6_start',
        'Sari & Tim Hero',
        'Grove Street • Misi Terakhir',
        '#EF4444',
        'Tinggal Bos Master Naga di Arena Naga! Kalahkan dia untuk kedamaian kota—aku & semua pahlawan di belakangmu!',
        'SR'
      );
    }
  }

  private damageNinja(nj: NinjaEnemy, rawDmg: number) {
    if (nj.defeated || !nj.rig.root.visible) return;
    const dmg = Math.max(1, Math.round(rawDmg));
    nj.hp = Math.max(0, nj.hp - dmg);
    nj.hitFlashTimer = 0.28;
    audioEngine.playHit();
    this.combatRedFlash = Math.max(this.combatRedFlash, 0.78);
    this.lastHitInfo = {
      target: nj.isCommander ? 'Komandan Ninja' : 'Ninja Kota',
      dmg,
      hp: nj.hp,
      maxHp: nj.maxHp,
    };
    this.lastHitTimer = 2.6;
    this.spawnHitRing(nj.x, 1.45, nj.z, nj.isCommander ? '#F59E0B' : '#EF4444');
    this.panicPedestriansNear(nj.x, nj.z, 22);

    if (nj.hp <= 0) {
      nj.defeated = true;
      nj.rig.root.visible = false;
      nj.respawnTimer = nj.isCommander ? 35 : 18;
      if (nj.isCommander) {
        this.commanderDefeated = true;
        this.callbacks.onCoinEarned(300, 180);
        audioEngine.playReward();
        this.callbacks.onEventToast?.('Komandan Ninja Kalah! (+300 Koin)');
        this.checkPatrolMissionDone();
      } else {
        this.ninjasDefeated += 1;
        this.callbacks.onCoinEarned(75, 45);
        audioEngine.playReward();
        if (this.missionStep === 2 && this.ninjasDefeated >= this.ninjasTarget) {
          this.missionStep = 3;
          this.callbacks.onCoinEarned(250, 150);
          this.callbacks.onEventToast?.('Geng Ninja Dikalahkan (+250 Koin)! Lanjut ke ARCADE MAHJONG!');
          this.updateMissionBeacon();
          this.showStoryDialog(
            'misi4_start',
            'Sari (Istri Arie)',
            'Istri Arie • Grove Street',
            '#EC4899',
            'Hebat suamiku! Jalanan lebih aman sekarang. Istirahat & main Slot Mahjong Naga di Arcade dulu ya!',
            'SR'
          );
        } else {
          this.callbacks.onEventToast?.(
            `Ninja Kalah! (${Math.min(this.ninjasDefeated, this.ninjasTarget)}/${this.ninjasTarget})`
          );
        }
      }
      this.emitHud();
    }
  }

  public triggerMeleeCombo() {
    if (this.cutscenePhase !== 'done' || this.meleeCooldown > 0) return;
    if (this.vehicle !== 'foot') {
      this.setVehicle('foot');
    }
    audioEngine.unlock();
    this.meleeCooldown = 0.24;
    this.meleeAnimTimer = 0.34;
    this.meleeComboStep = ((this.meleeComboStep + 1) % 3) as 0 | 1 | 2;
    this.danceTimer = 0;
    audioEngine.playPunchWhoosh(this.meleeComboStep);

    // Auto-face nearest enemy/dummy/dragon within 7.5m for smooth combat feel
    let bestTarget: { x: number; z: number; dist: number } | null = null;
    for (const nj of this.ninjaEnemies) {
      if (nj.defeated || !nj.rig.root.visible) continue;
      const d = Math.hypot(nj.x - this.px, nj.z - this.pz);
      if (d < 7.5 && (!bestTarget || d < bestTarget.dist)) bestTarget = { x: nj.x, z: nj.z, dist: d };
    }
    for (const dm of this.dummies) {
      const d = Math.hypot(dm.x - this.px, dm.z - this.pz);
      if (d < 6.0 && (!bestTarget || d < bestTarget.dist)) bestTarget = { x: dm.x, z: dm.z, dist: d };
    }
    if (!this.bossDefeated) {
      const d = Math.hypot(this.dragonX - this.px, this.dragonZ - this.pz);
      if (d < 9.5 && (!bestTarget || d < bestTarget.dist)) bestTarget = { x: this.dragonX, z: this.dragonZ, dist: d };
    }
    if (bestTarget && bestTarget.dist > 0.2) {
      this.yaw = Math.atan2(bestTarget.x - this.px, bestTarget.z - this.pz);
    }

    // Small forward lunge when not perched on lamp
    if (!this.perchedLamp && !this.isLampZipping) {
      const lunge = this.resolveBuildingCollision(
        this.px + Math.sin(this.yaw) * 1.45,
        this.pz + Math.cos(this.yaw) * 1.45,
        0.7
      );
      this.px = lunge.x;
      this.pz = lunge.z;
    }

    const baseDmg = Math.round(
      this.heroPower * (this.meleeComboStep === 2 ? 1.15 : 1.0)
    );
    const hitX = this.px + Math.sin(this.yaw) * 1.8;
    const hitZ = this.pz + Math.cos(this.yaw) * 1.8;
    this.combatRedFlash = Math.max(this.combatRedFlash, 0.32);
    this.panicPedestriansNear(this.px, this.pz, 20);

    let hitSomething = false;
    for (const nj of this.ninjaEnemies) {
      if (!nj.defeated && nj.rig.root.visible && Math.hypot(nj.x - hitX, nj.z - hitZ) < 4.2) {
        this.damageNinja(nj, baseDmg);
        hitSomething = true;
      }
    }
    for (const dm of this.dummies) {
      if (Math.hypot(dm.x - hitX, dm.z - hitZ) < 3.6) {
        dm.wobble = 1;
        this.trainingHits += 1;
        this.recomputeHeroPowerFromUpgrade();
        audioEngine.playHit();
        this.combatRedFlash = Math.max(this.combatRedFlash, 0.72);
        this.spawnHitRing(dm.x, 1.5, dm.z, '#EF4444');
        this.callbacks.onCoinEarned(30, 25);
        if (this.missionStep === 1 && this.trainingHits >= 3) {
          this.missionStep = 2;
          this.callbacks.onEventToast?.('Latihan Selesai (+Power)! Kalahkan 5 Ninja Kota!');
          audioEngine.playReward();
          this.updateMissionBeacon();
          this.showStoryDialog(
            'misi3_start',
            'Cten Amarta',
            'Komandan Sekutu Hero',
            '#38BDF8',
            'Geng Ninja mulai turun ke jalan! Sari aman di Grove Street—Arie & semua hero, ayo kalahkan 5 Ninja!',
            'CA'
          );
        }
        hitSomething = true;
      }
    }
    if (!this.bossDefeated && Math.hypot(this.dragonX - hitX, this.dragonZ - hitZ) < 7.2) {
      this.damageBossBySkill(baseDmg, this.dragonX, 2.2, this.dragonZ);
      hitSomething = true;
    }

    if (!hitSomething) {
      this.spawnHitRing(hitX, this.py + 1.25, hitZ, '#FDA4AF');
    }
    this.emitHud();
  }

  private spawnHitRing(x: number, y: number, z: number, colorHex = '#EF4444') {
    const mesh = new THREE.Mesh(
      new THREE.TorusGeometry(0.6, 0.14, 8, 20),
      new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.92 })
    );
    mesh.position.set(x, y, z);
    mesh.rotation.x = Math.PI / 2;
    this.scene.add(mesh);
    this.hitRings.push({ mesh, life: 0.48, maxLife: 0.48 });
  }

  public notifyShopOpened() {
    if (this.missionStep === 0) {
      this.missionStep = 1;
      this.callbacks.onCoinEarned(150, 80);
      this.callbacks.onEventToast?.('Misi Toko Selesai (+150 Koin)! Ikuti panah ke Dojo Latihan!');
      audioEngine.playReward();
      this.updateMissionBeacon();
      this.showStoryDialog(
        'misi2_start',
        'Arie (Spiderme)',
        'Pahlawan Kota',
        '#EF4444',
        'Keren kostumnya, Sari! Sekarang aku tes kekuatan jaring & jurus hero baru di Dojo Latihan!',
        'AR'
      );
    }
  }

  public notifyArcadePlayed() {
    if (this.missionStep === 3) {
      this.missionStep = 4;
      this.callbacks.onCoinEarned(200, 120);
      this.callbacks.onEventToast?.('Misi Arcade Selesai (+200 Koin)! Kalahkan Komandan Ninja & Coba Lampu/Terbang!');
      audioEngine.playReward();
      this.updateMissionBeacon();
      this.showStoryDialog(
        'misi5_start',
        'Ironion',
        'Armor Reaktor • Sekutu',
        '#FACC15',
        'Waspada! Komandan Ninja muncul di Plaza Pusat! Gunakan skil Terbang & Lampu untuk mengejarnya!',
        'IR'
      );
    }
  }

  public respawnDragonBoss() {
    this.bossHp = this.bossMaxHp;
    this.bossDefeated = false;
    this.dragonRig.group.visible = true;
    this.dragonX = LANDMARKS.arena.x;
    this.dragonZ = LANDMARKS.arena.z;
    audioEngine.playDragonRoar();
    this.callbacks.onEventToast?.('Bos Master Naga Roblox muncul kembali!');
    this.emitHud();
  }

  public triggerWebAttack() {
    if (this.cutscenePhase !== 'done' || this.webCooldown > 0) return;
    audioEngine.unlock();
    audioEngine.playWebShot();
    this.webCooldown = 0.28;
    this.webShotAnimTimer = 0.25;
    this.combatRedFlash = Math.max(this.combatRedFlash, 0.42);
    this.panicPedestriansNear(this.px, this.pz, 20);

    const dirX = Math.sin(this.yaw);
    const dirZ = Math.cos(this.yaw);
    const bolt = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 10, 10),
      new THREE.MeshBasicMaterial({
        color: this.isVenomMode ? '#0F172A' : this.isSpiderMode ? '#E0F2FE' : '#FDE047',
      })
    );
    const sx = this.px + dirX * 1.1;
    const sy = this.py + 1.5;
    const sz = this.pz + dirZ * 1.1;
    bolt.position.set(sx, sy, sz);
    bolt.scale.set(0.9, 0.9, 2.2);
    bolt.rotation.y = this.yaw;
    this.scene.add(bolt);

    this.projectiles.push({
      mesh: bolt,
      x: sx,
      y: sy,
      z: sz,
      vx: dirX * 44,
      vy: 0,
      vz: dirZ * 44,
      life: 1.4,
      fromBoss: false,
    });
  }

  private applySkillAoE(
    cx: number,
    cz: number,
    radius: number,
    dmg: number,
    isPlayer: boolean,
    knockMode: 'pull' | 'push' | 'none' = 'none'
  ) {
    for (const nj of this.ninjaEnemies) {
      if (nj.defeated || !nj.rig.root.visible) continue;
      const dx = nj.x - cx;
      const dz = nj.z - cz;
      const d = Math.hypot(dx, dz);
      if (d <= radius) {
        this.damageNinja(nj, dmg);
        if (knockMode !== 'none' && d > 0.25) {
          const factor = knockMode === 'pull' ? -Math.min(3.5, d * 0.45) : 4.2;
          const next = this.resolveBuildingCollision(nj.x + (dx / d) * factor, nj.z + (dz / d) * factor, 0.7);
          nj.x = next.x;
          nj.z = next.z;
        }
      }
    }
    if (isPlayer) {
      for (const dm of this.dummies) {
        if (Math.hypot(dm.x - cx, dm.z - cz) <= radius) {
          dm.wobble = 1;
          this.trainingHits += 1;
          this.recomputeHeroPowerFromUpgrade();
          this.spawnHitRing(dm.x, 1.5, dm.z, '#FACC15');
          this.callbacks.onCoinEarned(35, 30);
          if (this.missionStep === 1 && this.trainingHits >= 3) {
            this.missionStep = 2;
            this.callbacks.onEventToast?.('Latihan Selesai (+Power)! Kalahkan 5 Ninja Kota!');
            audioEngine.playReward();
            this.updateMissionBeacon();
            this.showStoryDialog(
              'misi3_start',
              'Cten Amarta',
              'Komandan Sekutu Hero',
              '#38BDF8',
              'Geng Ninja mulai turun ke jalan! Sari aman di Grove Street—Arie & semua hero, ayo kalahkan 5 Ninja!',
              'CA'
            );
          }
        }
      }
      if (!this.bossDefeated && Math.hypot(this.dragonX - cx, this.dragonZ - cz) <= radius + 4.5) {
        this.damageBossBySkill(dmg, this.dragonX, 2.2, this.dragonZ);
      }
    }
  }

  private damageBossBySkill(rawDmg: number, hitX: number, hitY: number, hitZ: number) {
    if (this.bossDefeated) return;
    const dmg = Math.max(1, Math.round(rawDmg));
    this.bossHp = Math.max(0, this.bossHp - dmg);
    audioEngine.playHit();
    this.combatRedFlash = Math.max(this.combatRedFlash, 0.85);
    this.lastHitInfo = {
      target: 'Master Naga Roblox',
      dmg,
      hp: this.bossHp,
      maxHp: this.bossMaxHp,
    };
    this.lastHitTimer = 2.6;
    this.spawnHitRing(hitX, hitY, hitZ, '#FACC15');
    if (this.bossHp <= 0) {
      this.bossDefeated = true;
      this.dragonRig.group.visible = false;
      this.callbacks.onCoinEarned(1000, 500);
      this.callbacks.onEventToast?.('VICTORY! Master Naga (1200 HP) Kalah! +1.000 Koin & +500 XP!');
      if (this.missionStep <= 5) {
        this.missionStep = 6;
        this.updateMissionBeacon();
      }
      this.triggerEndingMovie();
    }
  }

  public triggerHeroSkill() {
    if (this.cutscenePhase !== 'done' || this.endingMoviePhase === 'playing' || this.skillCooldown > 0) return;
    if (this.vehicle !== 'foot') {
      this.setVehicle('foot');
    }
    audioEngine.unlock();
    const skillMeta = HERO_SKILLS[this.activeCharId];
    this.skillMaxCooldown = skillMeta.cooldownSec;
    this.skillCooldown = skillMeta.cooldownSec;
    this.skillAnimTimer = 0.48;
    this.skillAnimClip = this.activeCharId === 'runner' || this.activeCharId === 'groot' || this.activeCharId === 'drax' ? 'HeroSlam' : 'SkillCast';
    this.danceTimer = 0;

    // Auto-face nearest enemy/boss/dummy within 16m
    let bestTarget: { x: number; z: number; dist: number } | null = null;
    for (const nj of this.ninjaEnemies) {
      if (nj.defeated || !nj.rig.root.visible) continue;
      const d = Math.hypot(nj.x - this.px, nj.z - this.pz);
      if (d < 16 && (!bestTarget || d < bestTarget.dist)) bestTarget = { x: nj.x, z: nj.z, dist: d };
    }
    if (!this.bossDefeated) {
      const d = Math.hypot(this.dragonX - this.px, this.dragonZ - this.pz);
      if (d < 18 && (!bestTarget || d < bestTarget.dist)) bestTarget = { x: this.dragonX, z: this.dragonZ, dist: d };
    }
    if (bestTarget && bestTarget.dist > 0.3) {
      this.yaw = Math.atan2(bestTarget.x - this.px, bestTarget.z - this.pz);
    }

    audioEngine.playHeroSkill(this.activeCharId);
    this.combatRedFlash = Math.max(this.combatRedFlash, 0.55);
    this.panicPedestriansNear(this.px, this.pz, 24);
    const skillDmg = Math.round(this.heroPower * 1.45);
    this.callbacks.onEventToast?.(`SKILL: ${skillMeta.name} (${skillDmg} DMG)!`);

    this.castHeroSkillForActor(
      this.activeCharId,
      () => ({ x: this.px, y: this.py, z: this.pz }),
      this.yaw,
      skillDmg,
      true
    );
    this.emitHud();
  }

  private castHeroSkillForActor(
    charId: CharacterId,
    getOrigin: () => { x: number; y: number; z: number },
    yaw: number,
    dmg: number,
    isPlayer: boolean
  ) {
    const origin = getOrigin();
    const dirX = Math.sin(yaw);
    const dirZ = Math.cos(yaw);

    switch (charId) {
      case 'spider': {
        const domeGroup = new THREE.Group();
        const webSphere = new THREE.Mesh(
          new THREE.SphereGeometry(2.1, 14, 10),
          new THREE.MeshBasicMaterial({ color: '#38BDF8', wireframe: true, transparent: true, opacity: 0.9 })
        );
        const coreRing = new THREE.Mesh(
          new THREE.TorusGeometry(2.2, 0.14, 8, 24),
          new THREE.MeshBasicMaterial({ color: '#EF4444', transparent: true, opacity: 0.92 })
        );
        coreRing.rotation.x = Math.PI / 2;
        domeGroup.add(webSphere, coreRing);
        domeGroup.position.set(origin.x, origin.y + 1.1, origin.z);
        this.scene.add(domeGroup);
        this.skillEffects.push({
          kind: 'web_burst',
          mesh: domeGroup,
          x: origin.x,
          y: origin.y + 1.1,
          z: origin.z,
          dirX,
          dirZ,
          life: 0.65,
          maxLife: 0.65,
          isPlayer,
          dmg,
        });
        for (let s = 0; s < 8; s += 1) {
          const ang = (s / 8) * Math.PI * 2;
          const orb = new THREE.Mesh(
            new THREE.SphereGeometry(0.28, 8, 8),
            new THREE.MeshBasicMaterial({ color: s % 2 === 0 ? '#E0F2FE' : '#EF4444' })
          );
          orb.position.set(origin.x, origin.y + 1.35, origin.z);
          this.scene.add(orb);
          this.projectiles.push({
            mesh: orb,
            x: origin.x,
            y: origin.y + 1.35,
            z: origin.z,
            vx: Math.sin(ang) * 32,
            vy: 0,
            vz: Math.cos(ang) * 32,
            life: 0.5,
            fromBoss: false,
          });
        }
        if (isPlayer) this.heroSpeedBuffTimer = 3.5;
        this.applySkillAoE(origin.x, origin.z, 12.5, dmg, isPlayer, 'pull');
        break;
      }
      case 'fictor': {
        if (isPlayer) {
          const dashTarget = this.resolveBuildingCollision(origin.x + dirX * 8.5, origin.z + dirZ * 8.5, 0.7);
          for (let step = 0; step < 3; step += 1) {
            const frac = (step + 1) / 3;
            this.spawnHitRing(
              origin.x + (dashTarget.x - origin.x) * frac,
              origin.y + 1.1,
              origin.z + (dashTarget.z - origin.z) * frac,
              step % 2 === 0 ? '#FACC15' : '#EF4444'
            );
          }
          this.px = dashTarget.x;
          this.pz = dashTarget.z;
          this.heroSpeedBuffTimer = 4.2;
          this.cameraShake = Math.max(this.cameraShake, 0.42);
        }
        const waveDome = new THREE.Mesh(
          new THREE.SphereGeometry(1.7, 14, 10),
          new THREE.MeshBasicMaterial({ color: '#FACC15', transparent: true, opacity: 0.55 })
        );
        waveDome.position.set(origin.x + dirX * 4, origin.y + 1.0, origin.z + dirZ * 4);
        this.scene.add(waveDome);
        this.skillEffects.push({
          kind: 'dome',
          mesh: waveDome,
          x: waveDome.position.x,
          y: waveDome.position.y,
          z: waveDome.position.z,
          dirX,
          dirZ,
          life: 0.5,
          maxLife: 0.5,
          isPlayer,
          dmg,
        });
        this.applySkillAoE(origin.x + dirX * 4.5, origin.z + dirZ * 4.5, 10.5, dmg, isPlayer, 'push');
        break;
      }
      case 'roblox': {
        const shieldDisc = buildSkillShieldDiscMesh();
        shieldDisc.position.set(origin.x + dirX * 1.4, origin.y + 1.35, origin.z + dirZ * 1.4);
        this.scene.add(shieldDisc);
        this.skillEffects.push({
          kind: 'boomerang',
          mesh: shieldDisc,
          x: shieldDisc.position.x,
          y: shieldDisc.position.y,
          z: shieldDisc.position.z,
          dirX,
          dirZ,
          life: 1.05,
          maxLife: 1.05,
          speed: 34,
          hitSet: new Set(),
          ownerPos: getOrigin,
          isPlayer,
          dmg,
        });
        break;
      }
      case 'runner': {
        if (origin.y <= this.sampleSurfaceHeight(origin.x, origin.z) + 1.2) {
          this.spawnAsphaltCrackImpact(origin.x, origin.z, 1.55);
        }
        const gammaDome = new THREE.Mesh(
          new THREE.SphereGeometry(2.0, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
          new THREE.MeshBasicMaterial({ color: '#22C55E', transparent: true, opacity: 0.62, side: THREE.DoubleSide })
        );
        gammaDome.position.set(origin.x, origin.y + 0.05, origin.z);
        this.scene.add(gammaDome);
        this.skillEffects.push({
          kind: 'dome',
          mesh: gammaDome,
          x: origin.x,
          y: origin.y + 0.05,
          z: origin.z,
          dirX,
          dirZ,
          life: 0.65,
          maxLife: 0.65,
          isPlayer,
          dmg,
        });
        this.spawnHitRing(origin.x, origin.y + 0.5, origin.z, '#4ADE80');
        if (isPlayer) this.cameraShake = Math.max(this.cameraShake, 0.85);
        this.applySkillAoE(origin.x, origin.z, 15.0, dmg * 1.15, isPlayer, 'push');
        break;
      }
      case 'robot': {
        const beamGroup = new THREE.Group();
        const beamLen = 24;
        const outerBeam = new THREE.Mesh(
          new THREE.CylinderGeometry(0.46, 0.65, beamLen, 12),
          new THREE.MeshBasicMaterial({ color: '#38BDF8', transparent: true, opacity: 0.72 })
        );
        outerBeam.rotation.x = Math.PI / 2;
        outerBeam.position.z = beamLen * 0.5;
        const innerBeam = new THREE.Mesh(
          new THREE.CylinderGeometry(0.18, 0.24, beamLen, 10),
          new THREE.MeshBasicMaterial({ color: '#F8FAFC' })
        );
        innerBeam.rotation.x = Math.PI / 2;
        innerBeam.position.z = beamLen * 0.5;
        beamGroup.add(outerBeam, innerBeam);
        beamGroup.position.set(origin.x + dirX * 0.8, origin.y + 1.38, origin.z + dirZ * 0.8);
        beamGroup.rotation.y = yaw;
        this.scene.add(beamGroup);
        this.skillEffects.push({
          kind: 'beam',
          mesh: beamGroup,
          x: beamGroup.position.x,
          y: beamGroup.position.y,
          z: beamGroup.position.z,
          dirX,
          dirZ,
          life: 0.52,
          maxLife: 0.52,
          isPlayer,
          dmg,
        });
        if (isPlayer) this.cameraShake = Math.max(this.cameraShake, 0.45);
        for (let step = 2; step <= beamLen; step += 3.5) {
          this.applySkillAoE(origin.x + dirX * step, origin.z + dirZ * step, 3.4, dmg * 0.8, isPlayer, 'push');
        }
        this.spawnHitRing(origin.x + dirX * 1.4, origin.y + 1.38, origin.z + dirZ * 1.4, '#38BDF8');
        break;
      }
      case 'venom': {
        const spikes = buildSkillSpikesMesh('#09090B', '#A855F7');
        spikes.position.set(origin.x, origin.y, origin.z);
        spikes.scale.set(1, 0.15, 1);
        this.scene.add(spikes);
        this.skillEffects.push({
          kind: 'spikes',
          mesh: spikes,
          x: origin.x,
          y: origin.y,
          z: origin.z,
          dirX,
          dirZ,
          life: 0.9,
          maxLife: 0.9,
          isPlayer,
          dmg,
        });
        this.spawnHitRing(origin.x, origin.y + 0.6, origin.z, '#A855F7');
        if (isPlayer) {
          this.playerHp = Math.min(this.playerMaxHp, this.playerHp + 22);
        }
        this.applySkillAoE(origin.x, origin.z, 11.5, dmg, isPlayer, 'push');
        break;
      }
      case 'anime': {
        const strikes: Array<{ x: number; z: number }> = [];
        for (const nj of this.ninjaEnemies) {
          if (!nj.defeated && Math.hypot(nj.x - origin.x, nj.z - origin.z) < 20 && strikes.length < 3) {
            strikes.push({ x: nj.x, z: nj.z });
          }
        }
        if (strikes.length === 0) {
          strikes.push({ x: origin.x + dirX * 7.5, z: origin.z + dirZ * 7.5 });
        }
        strikes.forEach((st) => {
          const bolt = buildSkillLightningMesh();
          bolt.position.set(st.x, this.sampleSurfaceHeight(st.x, st.z), st.z);
          this.scene.add(bolt);
          this.skillEffects.push({
            kind: 'lightning',
            mesh: bolt,
            x: st.x,
            y: bolt.position.y,
            z: st.z,
            dirX,
            dirZ,
            life: 0.55,
            maxLife: 0.55,
            isPlayer,
            dmg,
          });
          this.spawnHitRing(st.x, bolt.position.y + 0.4, st.z, '#60A5FA');
          this.applySkillAoE(st.x, st.z, 6.2, dmg * 0.95, isPlayer, 'push');
        });
        if (isPlayer) this.cameraShake = Math.max(this.cameraShake, 0.65);
        break;
      }
      case 'ninja': {
        const slashGroup = new THREE.Group();
        const clawMat = new THREE.MeshBasicMaterial({ color: '#C084FC', side: THREE.DoubleSide, transparent: true, opacity: 0.92 });
        const arc1 = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.14, 8, 20, Math.PI * 0.85), clawMat);
        arc1.rotation.set(Math.PI / 2, 0.35, -Math.PI * 0.42);
        const arc2 = new THREE.Mesh(new THREE.TorusGeometry(1.85, 0.12, 8, 20, Math.PI * 0.85), clawMat);
        arc2.rotation.set(Math.PI / 2, -0.35, -Math.PI * 0.42);
        slashGroup.add(arc1, arc2);
        slashGroup.position.set(origin.x + dirX * 1.6, origin.y + 1.3, origin.z + dirZ * 1.6);
        slashGroup.rotation.y = yaw;
        this.scene.add(slashGroup);
        this.skillEffects.push({
          kind: 'slash',
          mesh: slashGroup,
          x: slashGroup.position.x,
          y: slashGroup.position.y,
          z: slashGroup.position.z,
          dirX,
          dirZ,
          life: 0.52,
          maxLife: 0.52,
          speed: 24,
          hitSet: new Set(),
          isPlayer,
          dmg,
        });
        const kinDome = new THREE.Mesh(
          new THREE.SphereGeometry(1.8, 16, 12),
          new THREE.MeshBasicMaterial({ color: '#A855F7', transparent: true, opacity: 0.5 })
        );
        kinDome.position.set(origin.x, origin.y + 1.0, origin.z);
        this.scene.add(kinDome);
        this.skillEffects.push({
          kind: 'dome',
          mesh: kinDome,
          x: origin.x,
          y: origin.y + 1.0,
          z: origin.z,
          dirX,
          dirZ,
          life: 0.5,
          maxLife: 0.5,
          isPlayer,
          dmg,
        });
        this.applySkillAoE(origin.x, origin.z, 11.5, dmg, isPlayer, 'push');
        break;
      }
      case 'dokter': {
        const mandala = buildSkillMandalaMesh();
        mandala.position.set(origin.x + dirX * 2.2, origin.y + 1.55, origin.z + dirZ * 2.2);
        mandala.rotation.y = yaw;
        this.scene.add(mandala);
        this.skillEffects.push({
          kind: 'mandala',
          mesh: mandala,
          x: mandala.position.x,
          y: mandala.position.y,
          z: mandala.position.z,
          dirX,
          dirZ,
          life: 1.05,
          maxLife: 1.05,
          isPlayer,
          dmg,
        });
        for (let k = -2; k <= 2; k += 1) {
          const ang = yaw + k * 0.24;
          const orb = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.36, 1),
            new THREE.MeshBasicMaterial({ color: '#FBBF24' })
          );
          const ox = mandala.position.x;
          const oy = mandala.position.y;
          const oz = mandala.position.z;
          orb.position.set(ox, oy, oz);
          this.scene.add(orb);
          this.projectiles.push({
            mesh: orb,
            x: ox,
            y: oy,
            z: oz,
            vx: Math.sin(ang) * 34,
            vy: 0,
            vz: Math.cos(ang) * 34,
            life: 1.15,
            fromBoss: false,
          });
        }
        if (isPlayer) {
          this.playerHp = Math.min(this.playerMaxHp, this.playerHp + 28);
          this.spawnHitRing(origin.x, origin.y + 0.4, origin.z, '#FBBF24');
        }
        this.applySkillAoE(origin.x, origin.z, 9.5, dmg * 0.85, isPlayer, 'push');
        break;
      }
      case 'vision':
      case 'warmachine':
      case 'rocket': {
        const beamCol = charId === 'vision' ? '#FBBF24' : charId === 'warmachine' ? '#F97316' : '#FB923C';
        const beamGroup = new THREE.Group();
        const beamLen = 24;
        const outerBeam = new THREE.Mesh(
          new THREE.CylinderGeometry(0.42, 0.62, beamLen, 12),
          new THREE.MeshBasicMaterial({ color: beamCol, transparent: true, opacity: 0.78 })
        );
        outerBeam.rotation.x = Math.PI / 2;
        outerBeam.position.z = beamLen * 0.5;
        const innerBeam = new THREE.Mesh(
          new THREE.CylinderGeometry(0.18, 0.24, beamLen, 10),
          new THREE.MeshBasicMaterial({ color: '#FFFFFF' })
        );
        innerBeam.rotation.x = Math.PI / 2;
        innerBeam.position.z = beamLen * 0.5;
        beamGroup.add(outerBeam, innerBeam);
        beamGroup.position.set(origin.x + dirX * 0.8, origin.y + 1.45, origin.z + dirZ * 0.8);
        beamGroup.rotation.y = yaw;
        this.scene.add(beamGroup);
        this.skillEffects.push({
          kind: 'beam',
          mesh: beamGroup,
          x: beamGroup.position.x,
          y: beamGroup.position.y,
          z: beamGroup.position.z,
          dirX,
          dirZ,
          life: 0.54,
          maxLife: 0.54,
          isPlayer,
          dmg,
        });
        for (let step = 2; step <= beamLen; step += 3.5) {
          this.applySkillAoE(origin.x + dirX * step, origin.z + dirZ * step, 3.6, dmg * 0.85, isPlayer, 'push');
        }
        this.spawnHitRing(origin.x + dirX * 1.4, origin.y + 1.4, origin.z + dirZ * 1.4, beamCol);
        break;
      }
      case 'hawkeye':
      case 'wasp':
      case 'starlord': {
        const boltColor = charId === 'hawkeye' ? '#A855F7' : charId === 'wasp' ? '#FACC15' : '#38BDF8';
        for (let k = -2; k <= 2; k += 1) {
          const ang = yaw + k * 0.2;
          const orb = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.32, 0),
            new THREE.MeshBasicMaterial({ color: boltColor })
          );
          const sx = origin.x + dirX * 1.1;
          const sy = origin.y + 1.4;
          const sz = origin.z + dirZ * 1.1;
          orb.position.set(sx, sy, sz);
          this.scene.add(orb);
          this.projectiles.push({
            mesh: orb,
            x: sx,
            y: sy,
            z: sz,
            vx: Math.sin(ang) * 38,
            vy: 0,
            vz: Math.cos(ang) * 38,
            life: 1.1,
            fromBoss: false,
          });
        }
        if (charId === 'starlord' && isPlayer) this.heroSpeedBuffTimer = 3.8;
        this.spawnHitRing(origin.x + dirX * 1.5, origin.y + 1.35, origin.z + dirZ * 1.5, boltColor);
        this.applySkillAoE(origin.x + dirX * 4, origin.z + dirZ * 4, 8.5, dmg * 0.75, isPlayer, 'push');
        break;
      }
      case 'antman':
      case 'widow':
      case 'scarlet':
      case 'captainm':
      case 'silversurf': {
        const domeCol = HERO_SKILLS[charId].colorHex;
        const dome = new THREE.Mesh(
          new THREE.SphereGeometry(2.0, 16, 12),
          new THREE.MeshBasicMaterial({ color: domeCol, transparent: true, opacity: 0.65 })
        );
        dome.position.set(origin.x, origin.y + 1.0, origin.z);
        this.scene.add(dome);
        this.skillEffects.push({
          kind: 'dome',
          mesh: dome,
          x: origin.x,
          y: origin.y + 1.0,
          z: origin.z,
          dirX,
          dirZ,
          life: 0.62,
          maxLife: 0.62,
          isPlayer,
          dmg,
        });
        if (charId === 'scarlet' && isPlayer) {
          this.playerHp = Math.min(this.playerMaxHp, this.playerHp + 20);
        }
        if ((charId === 'captainm' || charId === 'silversurf') && isPlayer) {
          this.heroSpeedBuffTimer = 4.0;
        }
        this.spawnHitRing(origin.x, origin.y + 0.5, origin.z, domeCol);
        this.applySkillAoE(origin.x, origin.z, 13.5, dmg * 1.1, isPlayer, 'push');
        break;
      }
      case 'falcon':
      case 'moonknight':
      case 'shangchi': {
        const disc = buildSkillShieldDiscMesh();
        disc.position.set(origin.x + dirX * 1.4, origin.y + 1.35, origin.z + dirZ * 1.4);
        this.scene.add(disc);
        this.skillEffects.push({
          kind: 'boomerang',
          mesh: disc,
          x: disc.position.x,
          y: disc.position.y,
          z: disc.position.z,
          dirX,
          dirZ,
          life: 1.05,
          maxLife: 1.05,
          speed: 35,
          hitSet: new Set(),
          ownerPos: getOrigin,
          isPlayer,
          dmg,
        });
        this.spawnHitRing(origin.x, origin.y + 0.9, origin.z, HERO_SKILLS[charId].colorHex);
        break;
      }
      case 'winter':
      case 'drax':
      case 'gamora':
      case 'wolverine':
      case 'deadpool': {
        const slashCol = HERO_SKILLS[charId].colorHex;
        const slashGroup = new THREE.Group();
        const slashMat = new THREE.MeshBasicMaterial({ color: slashCol, side: THREE.DoubleSide, transparent: true, opacity: 0.92 });
        const arc1 = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.14, 8, 20, Math.PI * 0.85), slashMat);
        arc1.rotation.set(Math.PI / 2, 0.35, -Math.PI * 0.42);
        const arc2 = new THREE.Mesh(new THREE.TorusGeometry(1.85, 0.12, 8, 20, Math.PI * 0.85), slashMat);
        arc2.rotation.set(Math.PI / 2, -0.35, -Math.PI * 0.42);
        slashGroup.add(arc1, arc2);
        slashGroup.position.set(origin.x + dirX * 1.6, origin.y + 1.3, origin.z + dirZ * 1.6);
        slashGroup.rotation.y = yaw;
        this.scene.add(slashGroup);
        this.skillEffects.push({
          kind: 'slash',
          mesh: slashGroup,
          x: slashGroup.position.x,
          y: slashGroup.position.y,
          z: slashGroup.position.z,
          dirX,
          dirZ,
          life: 0.54,
          maxLife: 0.54,
          speed: 26,
          hitSet: new Set(),
          isPlayer,
          dmg,
        });
        if ((charId === 'wolverine' || charId === 'deadpool') && isPlayer) {
          this.playerHp = Math.min(this.playerMaxHp, this.playerHp + 18);
        }
        this.spawnHitRing(origin.x + dirX * 1.5, origin.y + 1.1, origin.z + dirZ * 1.5, slashCol);
        this.applySkillAoE(origin.x + dirX * 2.5, origin.z + dirZ * 2.5, 11.0, dmg, isPlayer, 'push');
        break;
      }
      case 'groot': {
        const spikes = buildSkillSpikesMesh('#78350F', '#22C55E');
        spikes.position.set(origin.x, origin.y, origin.z);
        spikes.scale.set(1, 0.15, 1);
        this.scene.add(spikes);
        this.skillEffects.push({
          kind: 'spikes',
          mesh: spikes,
          x: origin.x,
          y: origin.y,
          z: origin.z,
          dirX,
          dirZ,
          life: 0.9,
          maxLife: 0.9,
          isPlayer,
          dmg,
        });
        if (isPlayer) {
          this.playerHp = Math.min(this.playerMaxHp, this.playerHp + 24);
        }
        this.spawnHitRing(origin.x, origin.y + 0.6, origin.z, '#22C55E');
        this.applySkillAoE(origin.x, origin.z, 12.0, dmg, isPlayer, 'push');
        break;
      }
    }
  }

  private getMissionMeta(): { title: string; hint: string; target: { x: number; z: number } | null } {
    if (this.missionStep === 0) {
      return {
        title: 'Misi 1: Toko Baju',
        hint: 'Ikuti panah emas ke TOKO BAJU & coba skin!',
        target: { x: LANDMARKS.shop.x, z: LANDMARKS.shop.z },
      };
    }
    if (this.missionStep === 1) {
      return {
        title: `Misi 2: Dojo (${this.trainingHits}/3)`,
        hint: 'Serang boneka dojo pakai Pukul atau Jaring!',
        target: { x: LANDMARKS.dojo.x, z: LANDMARKS.dojo.z },
      };
    }
    if (this.missionStep === 2) {
      const aliveNinja = this.ninjaEnemies.find((n) => !n.defeated && n.rig.root.visible && !n.isCommander);
      return {
        title: `Misi 3: Geng Ninja (${Math.min(this.ninjasDefeated, this.ninjasTarget)}/${this.ninjasTarget})`,
        hint: 'Kalahkan 5 Ninja Kota pakai Pukul/Jaring!',
        target: aliveNinja ? { x: aliveNinja.x, z: aliveNinja.z } : { x: 14, z: 16 },
      };
    }
    if (this.missionStep === 3) {
      return {
        title: 'Misi 4: Arcade Mahjong',
        hint: 'Kunjungi ARCADE & main 1 spin (koin game)!',
        target: { x: LANDMARKS.arcade.x, z: LANDMARKS.arcade.z },
      };
    }
    if (this.missionStep === 4) {
      const cmd = this.ninjaEnemies.find((n) => n.isCommander && !n.defeated);
      return {
        title: 'Misi 5: Komandan Ninja',
        hint: !this.commanderDefeated
          ? 'Kalahkan Komandan Ninja di Plaza Pusat!'
          : 'Pencet Lampu / Terbang untuk patroli kota!',
        target: cmd ? { x: cmd.x, z: cmd.z } : { x: 16, z: -26 },
      };
    }
    if (this.missionStep === 5 && !this.bossDefeated) {
      return {
        title: 'Misi 6: Bos Master Naga',
        hint: 'Ikuti panah ke ARENA NAGA & kalahkan Naga Roblox!',
        target: { x: this.dragonX, z: this.dragonZ },
      };
    }
    return {
      title: 'Jelajah Bebas Kota 3D',
      hint: 'Semua misi tamat! Lawan Ninja/Naga atau naik kendaraan!',
      target: this.bossDefeated ? null : { x: this.dragonX, z: this.dragonZ },
    };
  }

  private updateMissionBeacon() {
    const meta = this.getMissionMeta();
    if (!meta.target) {
      this.missionBeacon.visible = false;
      this.guideArrow.visible = false;
      return;
    }
    this.missionBeacon.visible = true;
    this.guideArrow.visible = true;
    this.missionBeacon.position.set(meta.target.x, 18, meta.target.z);
    const mat = this.missionBeacon.material as THREE.MeshBasicMaterial;
    mat.color.set(
      this.missionStep === 5 ? '#EF4444' : this.missionStep === 4 || this.missionStep === 2 ? '#DC2626' : this.missionStep === 3 ? '#10B981' : '#FACC15'
    );
  }

  private addBuilding(
    x: number,
    z: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    roofHex = '#334155',
    hasGlowTrim = false
  ) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, h * 0.5, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.scene.add(mesh);

    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.4, 0.7, d + 0.4),
      new THREE.MeshStandardMaterial({ color: roofHex, roughness: 0.7 })
    );
    roof.position.set(x, h + 0.35, z);
    this.scene.add(roof);

    if (hasGlowTrim) {
      const neon = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.6, 0.38, d + 0.6),
        new THREE.MeshBasicMaterial({ color: '#38BDF8' })
      );
      neon.position.set(x, h - 1.2, z);
      this.scene.add(neon);
    }

    this.colliders.push({
      minX: x - w * 0.5,
      maxX: x + w * 0.5,
      minZ: z - d * 0.5,
      maxZ: z + d * 0.5,
      height: h,
    });
  }

  private addLandmarkSign(x: number, y: number, z: number, tex: THREE.CanvasTexture, rotY = 0) {
    const board = new THREE.Mesh(
      new THREE.PlaneGeometry(12, 3.8),
      new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide })
    );
    board.position.set(x, y, z);
    board.rotation.y = rotY;
    this.scene.add(board);
  }

  private addEntranceRing(x: number, z: number, colorHex: string, radius = 3.2) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(radius - 0.45, radius, 28),
      new THREE.MeshBasicMaterial({ color: colorHex, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, 0.14, z);
    this.scene.add(ring);
  }

  private buildGtaCityMap() {
    const grassMat = new THREE.MeshStandardMaterial({ color: '#22C55E', roughness: 0.92 });
    const sandMat = new THREE.MeshStandardMaterial({ color: '#FCD34D', roughness: 0.95 });
    const asphaltTex = createAsphaltTex();
    asphaltTex.repeat.set(1, 14);
    const roadMat = new THREE.MeshStandardMaterial({ map: asphaltTex, roughness: 0.86 });
    const plainRoadMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.86 });
    const sidewalkMat = new THREE.MeshStandardMaterial({ color: '#CBD5E1', roughness: 0.9 });
    const woodMat = new THREE.MeshStandardMaterial({ color: '#92400E', roughness: 0.85 });
    const rampMat = new THREE.MeshStandardMaterial({
      color: '#F59E0B',
      emissive: '#EA580C',
      emissiveIntensity: 0.35,
      roughness: 0.45,
    });

    const towerBlueTex = createBuildingTex('#1E293B', '#38BDF8');
    const towerWarmTex = createBuildingTex('#3F3F46', '#FDE68A');
    const towerTealTex = createBuildingTex('#0F172A', '#2DD4BF');
    const signTex = createSignTex('KOTA 3D');
    const shopTex = createBillboardTex('TOKO BAJU', 'SKIN & KOSTUM', '#831843', '#FACC15');
    const dojoTex = createBillboardTex('DOJO LATIHAN', 'TEMBAK DUMMY!', '#7C2D12', '#FDBA74');
    const arcadeTex = createBillboardTex('ARCADE MAHJONG', 'KOIN GAME GRATIS', '#064E3B', '#34D399');
    const bossTex = createBillboardTex('ARENA NAGA', 'BOS MASTER NAGA', '#450A0A', '#F87171');
    this.textures.push(asphaltTex, towerBlueTex, towerWarmTex, towerTealTex, signTex, shopTex, dojoTex, arcadeTex, bossTex);

    const towerMats = [
      new THREE.MeshStandardMaterial({ map: towerBlueTex, roughness: 0.45, metalness: 0.2 }),
      new THREE.MeshStandardMaterial({ map: towerWarmTex, roughness: 0.5, metalness: 0.15 }),
      new THREE.MeshStandardMaterial({ map: towerTealTex, roughness: 0.4, metalness: 0.25 }),
    ];

    // Base lush island landmass (WIDER 1160 x 1160 City Map!)
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(1160, 1160), grassMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(50, -0.05, 0);
    ground.receiveShadow = true;
    this.scene.add(ground);

    // 1. SANTA MARIA BEACH, ANIMATED OCEAN WAVES, PULAU MERCUSUAR & JEMBATAN PANTAI!
    const beach = new THREE.Mesh(new THREE.PlaneGeometry(54, 1160), sandMat);
    beach.rotation.x = -Math.PI / 2;
    beach.position.set(-118, 0.02, 0);
    beach.receiveShadow = true;
    this.scene.add(beach);

    this.oceanMat = new THREE.MeshStandardMaterial({
      color: '#0284C7',
      roughness: 0.16,
      metalness: 0.25,
      transparent: true,
      opacity: 0.9,
    });
    this.oceanMat.onBeforeCompile = (shader) => {
      shader.uniforms.uWaveTime = this.oceanTimeUniform;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uWaveTime;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           transformed.z += sin(transformed.x * 0.14 + uWaveTime * 2.2) * 0.34
                          + cos(transformed.y * 0.11 + uWaveTime * 1.7) * 0.26;`
        );
    };
    const ocean = new THREE.Mesh(new THREE.PlaneGeometry(360, 1160, 84, 120), this.oceanMat);
    ocean.rotation.x = -Math.PI / 2;
    ocean.position.set(-324, -0.35, 0);
    this.scene.add(ocean);

    // North-South Urban Canal at x = -82 (with walkable/drivable City Canal Bridges!)
    const canalWater = new THREE.Mesh(new THREE.PlaneGeometry(24, 680, 12, 72), this.oceanMat);
    canalWater.rotation.x = -Math.PI / 2;
    canalWater.position.set(-82, -0.28, 0);
    this.scene.add(canalWater);

    // Pulau Mercusuar (Lighthouse Island) offshore at x = -238, z = 25!
    const islandSand = new THREE.Mesh(new THREE.CylinderGeometry(36, 40, 1.2, 24), sandMat);
    islandSand.position.set(-238, -0.3, 25);
    islandSand.receiveShadow = true;
    const islandGrass = new THREE.Mesh(new THREE.CylinderGeometry(28, 30, 0.3, 24), grassMat);
    islandGrass.position.set(-238, 0.35, 25);
    islandGrass.receiveShadow = true;
    this.scene.add(islandSand, islandGrass);

    const lighthouse = buildLighthouseTowerMesh();
    lighthouse.group.position.set(-244, 0.4, 25);
    this.scene.add(lighthouse.group);
    this.lighthouseBeacon = lighthouse.beacon;
    this.colliders.push({ minX: -247.5, maxX: -240.5, minZ: 21.5, maxZ: 28.5, height: 22 });

    // Jembatan Pantai (Arched Suspension Bridge from Santa Maria Beach to Pulau Mercusuar!)
    const beachBridge = buildSuspensionBridgeMesh(88, 12.6);
    beachBridge.position.set(-167, 1.85, 25);
    this.scene.add(beachBridge);

    // Two Jembatan Kota (Urban Overpass Bridges crossing the North-South Canal!)
    [0, -65].forEach((bz) => {
      const cityBridge = buildCityCanalBridgeMesh(36, 13);
      cityBridge.position.set(-82, 1.45, bz);
      this.scene.add(cityBridge);
    });

    const umbColors = ['#EF4444', '#38BDF8', '#FACC15', '#EC4899'];
    for (let i = 0; i < 8; i += 1) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.8, 6), new THREE.MeshStandardMaterial({ color: '#F8FAFC' }));
      const top = new THREE.Mesh(new THREE.ConeGeometry(2.1, 0.85, 8), new THREE.MeshStandardMaterial({ color: umbColors[i % umbColors.length] }));
      const uz = -115 + i * 34;
      pole.position.set(-116, 1.4, uz);
      top.position.set(-116, 2.85, uz);
      this.scene.add(pole, top);
      const palm = buildPalmTreeMesh();
      palm.position.set(-100, 0, uz + 10);
      this.scene.add(palm);
    }
    [-226, -248].forEach((ix, idx) => {
      const p = buildPalmTreeMesh();
      p.position.set(ix, 0.4, idx === 0 ? 12 : 38);
      this.scene.add(p);
    });

    // 2. WIDER CITY ROAD GRID & OUTER RING LOOP
    const nsRoad = new THREE.Mesh(new THREE.PlaneGeometry(18, 660), roadMat);
    nsRoad.rotation.x = -Math.PI / 2;
    nsRoad.position.set(0, 0.04, -10);
    nsRoad.receiveShadow = true;
    this.scene.add(nsRoad);

    const nsWest = new THREE.Mesh(new THREE.PlaneGeometry(14, 580), roadMat);
    nsWest.rotation.x = -Math.PI / 2;
    nsWest.position.set(-56, 0.04, -10);
    this.scene.add(nsWest);

    const nsEastOuter = new THREE.Mesh(new THREE.PlaneGeometry(14, 560), roadMat);
    nsEastOuter.rotation.x = -Math.PI / 2;
    nsEastOuter.position.set(118, 0.04, -10);
    this.scene.add(nsEastOuter);

    const nsFarEast = new THREE.Mesh(new THREE.PlaneGeometry(14, 520), roadMat);
    nsFarEast.rotation.x = -Math.PI / 2;
    nsFarEast.position.set(240, 0.04, -10);
    this.scene.add(nsFarEast);

    [-145, -65, 0, 55, 145].forEach((rz) => {
      const ewRoad = new THREE.Mesh(new THREE.PlaneGeometry(460, 14), plainRoadMat);
      ewRoad.rotation.x = -Math.PI / 2;
      ewRoad.position.set(95, 0.05, rz);
      ewRoad.receiveShadow = true;
      this.scene.add(ewRoad);
    });

    // 3. GROVE STREET CUL-DE-SAC (Spawn)
    const culDeSac = new THREE.Mesh(new THREE.CylinderGeometry(20, 20, 0.12, 24), plainRoadMat);
    culDeSac.position.set(0, 0.02, 76);
    culDeSac.receiveShadow = true;
    this.scene.add(culDeSac);

    const groveColors = ['#15803D', '#166534', '#16A34A', '#CA8A04'];
    const houseSpots: Array<[number, number]> = [
      [-28, 72],
      [-26, 94],
      [28, 72],
      [26, 94],
      [0, 106],
    ];
    houseSpots.forEach(([hx, hz], idx) => {
      this.addBuilding(
        hx,
        hz,
        13,
        6.5,
        11,
        new THREE.MeshStandardMaterial({ color: groveColors[idx % groveColors.length], roughness: 0.78 }),
        '#78350F'
      );
      const palm = buildPalmTreeMesh();
      palm.position.set(hx + (hx < 0 ? 9 : -9), 0, hz - 4);
      this.scene.add(palm);
    });

    // 4. INTERACTIVE LANDMARK BUILDINGS: TOKO BAJU, DOJO, ARCADE, ARENA NAGA!
    this.addBuilding(
      LANDMARKS.shop.buildingX,
      LANDMARKS.shop.buildingZ,
      14,
      10,
      12,
      new THREE.MeshStandardMaterial({ color: '#BE185D', roughness: 0.42 }),
      '#FACC15',
      true
    );
    this.addLandmarkSign(LANDMARKS.shop.buildingX + 7.2, 8.8, LANDMARKS.shop.buildingZ, shopTex, Math.PI / 2);
    this.addEntranceRing(LANDMARKS.shop.x, LANDMARKS.shop.z, '#FACC15', 3.4);

    this.addBuilding(
      LANDMARKS.dojo.buildingX,
      LANDMARKS.dojo.buildingZ,
      14,
      9,
      14,
      new THREE.MeshStandardMaterial({ color: '#9A3412', roughness: 0.6 }),
      '#F97316',
      false
    );
    this.addLandmarkSign(LANDMARKS.dojo.buildingX - 7.2, 8.2, LANDMARKS.dojo.buildingZ, dojoTex, -Math.PI / 2);
    this.addEntranceRing(LANDMARKS.dojo.x, LANDMARKS.dojo.z, '#FB923C', 3.4);

    [36, 42, 48].forEach((dz) => {
      const dm = buildTrainingDummyMesh();
      dm.position.set(14.5, 0, dz);
      dm.rotation.y = -Math.PI / 2;
      this.scene.add(dm);
      this.dummies.push({ mesh: dm, x: 14.5, z: dz, wobble: 0 });
    });

    this.addBuilding(
      LANDMARKS.arcade.buildingX,
      LANDMARKS.arcade.buildingZ,
      14,
      11,
      14,
      new THREE.MeshStandardMaterial({ color: '#065F46', roughness: 0.38, metalness: 0.2 }),
      '#34D399',
      true
    );
    this.addLandmarkSign(LANDMARKS.arcade.buildingX + 7.2, 9.6, LANDMARKS.arcade.buildingZ, arcadeTex, Math.PI / 2);
    this.addEntranceRing(LANDMARKS.arcade.x, LANDMARKS.arcade.z, '#34D399', 3.4);

    const arenaFloor = new THREE.Mesh(
      new THREE.CylinderGeometry(20, 21, 0.35, 32),
      new THREE.MeshStandardMaterial({ color: '#450A0A', roughness: 0.85 })
    );
    arenaFloor.position.set(LANDMARKS.arena.x, 0.1, LANDMARKS.arena.z);
    arenaFloor.receiveShadow = true;
    this.scene.add(arenaFloor);
    const arenaRim = new THREE.Mesh(
      new THREE.RingGeometry(18.5, 20.2, 32),
      new THREE.MeshBasicMaterial({ color: '#EF4444', side: THREE.DoubleSide })
    );
    arenaRim.rotation.x = -Math.PI / 2;
    arenaRim.position.set(LANDMARKS.arena.x, 0.32, LANDMARKS.arena.z);
    this.scene.add(arenaRim);
    this.addLandmarkSign(LANDMARKS.arena.x, 17, LANDMARKS.arena.z - 20, bossTex, 0);

    // 5. EXPANDED DOWNTOWN & OUTER SKYSCRAPERS + NORTH PARK + SOUTH HARBOR
    const towerSpecs: Array<[number, number, number, number, number]> = [
      [-36, -38, 18, 46, 18],
      [-38, -106, 20, 62, 20],
      [34, -32, 22, 54, 20],
      [42, -106, 22, 72, 22],
      [-38, 22, 14, 28, 16],
      [34, 20, 18, 32, 18],
      [0, -172, 34, 82, 22],
      [-52, -170, 18, 44, 18],
      [60, -170, 20, 38, 20],
      [64, -225, 22, 58, 22],
      [-34, -225, 22, 52, 22],
      [88, -95, 22, 64, 22],
      [90, -25, 20, 48, 20],
      [150, -32, 22, 56, 22],
      [152, -195, 24, 68, 22],
      [272, -65, 22, 52, 22],
      [274, 20, 22, 46, 22],
      [-38, 185, 20, 34, 20],
      [44, 185, 24, 42, 20],
    ];
    towerSpecs.forEach(([bx, bz, bw, bh, bd], i) => {
      this.addBuilding(bx, bz, bw, bh, bd, towerMats[i % towerMats.length], '#1E293B', i < 4 || i === 6 || i > 12);
    });

    // Central Downtown Fountain Plaza
    const plaza = new THREE.Mesh(new THREE.BoxGeometry(24, 0.2, 16), sidewalkMat);
    plaza.position.set(16, 0.06, -32);
    this.scene.add(plaza);
    const fountain = new THREE.Mesh(
      new THREE.CylinderGeometry(3.8, 4.4, 1.1, 16),
      new THREE.MeshStandardMaterial({ color: '#38BDF8', roughness: 0.18, metalness: 0.2 })
    );
    fountain.position.set(16, 0.6, -32);
    this.scene.add(fountain);

    // Taman Kota Utara (Northern Green Park)
    const northPark = new THREE.Mesh(new THREE.BoxGeometry(46, 0.25, 42), grassMat);
    northPark.position.set(0, 0.05, -245);
    this.scene.add(northPark);

    // 6. EXPANDED BANDARA / AIRPORT RUNWAY EAST-SOUTH
    const runway = new THREE.Mesh(new THREE.PlaneGeometry(38, 220), plainRoadMat);
    runway.rotation.x = -Math.PI / 2;
    runway.position.set(185, 0.06, 130);
    runway.receiveShadow = true;
    this.scene.add(runway);
    for (let rz = 30; rz <= 230; rz += 20) {
      const dash = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 9.5), new THREE.MeshBasicMaterial({ color: '#F8FAFC' }));
      dash.rotation.x = -Math.PI / 2;
      dash.position.set(185, 0.08, rz);
      this.scene.add(dash);
    }
    this.addBuilding(228, 95, 22, 12, 32, new THREE.MeshStandardMaterial({ color: '#64748B', roughness: 0.6 }), '#475569');
    this.addBuilding(226, 152, 11, 34, 11, new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.5 }), '#0284C7', true);

    // 7. PELABUHAN TIMUR & DISTRIK BARU — an explorable extension beyond the airport.
    // The boulevard links the existing airport road to a compact waterfront district.
    const harborRoadMat = new THREE.MeshStandardMaterial({ color: '#293548', roughness: 0.88 });
    const harborSidewalkMat = new THREE.MeshStandardMaterial({ color: '#94A3B8', roughness: 0.9 });
    const harborRoad = new THREE.Mesh(new THREE.PlaneGeometry(300, 18), harborRoadMat);
    harborRoad.rotation.x = -Math.PI / 2;
    harborRoad.position.set(350, 0.055, 190);
    harborRoad.receiveShadow = true;
    this.scene.add(harborRoad);
    [310, 390, 470].forEach((rx) => {
      const avenue = new THREE.Mesh(new THREE.PlaneGeometry(14, 180), harborRoadMat);
      avenue.rotation.x = -Math.PI / 2;
      avenue.position.set(rx, 0.06, 245);
      avenue.receiveShadow = true;
      this.scene.add(avenue);
    });
    [181, 199].forEach((rz) => {
      const walk = new THREE.Mesh(new THREE.PlaneGeometry(300, 3.2), harborSidewalkMat);
      walk.rotation.x = -Math.PI / 2;
      walk.position.set(350, 0.08, rz);
      this.scene.add(walk);
    });

    // Waterfront basin, quay and cargo yards.
    const harborWater = new THREE.Mesh(new THREE.PlaneGeometry(88, 72, 24, 20), this.oceanMat!);
    harborWater.rotation.x = -Math.PI / 2;
    harborWater.position.set(478, -0.22, 282);
    this.scene.add(harborWater);
    const quay = new THREE.Mesh(new THREE.BoxGeometry(104, 1.1, 12), harborSidewalkMat);
    quay.position.set(456, 0.12, 240);
    quay.receiveShadow = true;
    this.scene.add(quay);
    const warehouseMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.78 });
    this.addBuilding(282, 236, 34, 15, 28, warehouseMat, '#F97316', true);
    this.addBuilding(350, 236, 38, 18, 30, new THREE.MeshStandardMaterial({ color: '#0F766E', roughness: 0.62 }), '#134E4A', true);
    this.addBuilding(350, 145, 30, 24, 26, new THREE.MeshStandardMaterial({ color: '#64748B', roughness: 0.55 }), '#CBD5E1');
    this.addBuilding(420, 145, 28, 20, 24, new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.58 }), '#F59E0B');
    this.addBuilding(420, 218, 30, 13, 24, new THREE.MeshStandardMaterial({ color: '#78716C', roughness: 0.7 }), '#D97706');

    // Colorful shipping containers in neat, readable stacks.
    const containerMats = ['#DC2626', '#2563EB', '#EAB308', '#0F766E'];
    for (let row = 0; row < 3; row += 1) {
      for (let col = 0; col < 4; col += 1) {
        const h = 5.2 + ((row + col) % 2) * 0.2;
        const box = new THREE.Mesh(
          new THREE.BoxGeometry(10, h, 4.8),
          new THREE.MeshStandardMaterial({ color: containerMats[(row + col) % containerMats.length], roughness: 0.72, metalness: 0.12 })
        );
        box.position.set(386 + col * 11, h * 0.5 + (row === 2 ? 5.3 : 0), 258 + row * 6);
        box.castShadow = true;
        box.receiveShadow = true;
        this.scene.add(box);
      }
    }

    // Two simple cargo gantry cranes frame the harbor without expensive lights or geometry.
    for (const cx of [438, 492]) {
      const steel = new THREE.MeshStandardMaterial({ color: '#F59E0B', roughness: 0.48, metalness: 0.35 });
      const legGeo = new THREE.BoxGeometry(1.8, 25, 1.8);
      const leftLeg = new THREE.Mesh(legGeo, steel);
      const rightLeg = new THREE.Mesh(legGeo, steel);
      leftLeg.position.set(cx - 10, 12.5, 250);
      rightLeg.position.set(cx + 10, 12.5, 250);
      const beam = new THREE.Mesh(new THREE.BoxGeometry(24, 2, 2), steel);
      beam.position.set(cx, 25, 250);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 28), steel);
      arm.position.set(cx, 25, 263);
      const hook = new THREE.Mesh(new THREE.BoxGeometry(0.5, 9, 0.5), new THREE.MeshStandardMaterial({ color: '#E2E8F0' }));
      hook.position.set(cx, 19.5, 263);
      [leftLeg, rightLeg, beam, arm, hook].forEach((part) => {
        part.castShadow = true;
        this.scene.add(part);
      });
    }

    // A lit-up port sign and palm-lined promenade make the new district easy to recognize.
    const harborSignTex = createBillboardTex('PELABUHAN TIMUR', 'KOTA BARU • KAWASAN LOGISTIK', '#0C4A6E', '#FDE68A');
    this.textures.push(harborSignTex);
    this.addLandmarkSign(350, 18, 178, harborSignTex, Math.PI);
    for (let i = 0; i < 8; i += 1) {
      const palm = buildPalmTreeMesh();
      palm.position.set(270 + i * 28, 0, 166);
      palm.scale.setScalar(0.9 + (i % 3) * 0.12);
      this.scene.add(palm);
    }

    // 8. PERBUKITAN HIJAU, SAWAH, WIND-SWAYING 3D GRASS & SIGN "KOTA 3D"

    const hill1 = new THREE.Mesh(new THREE.ConeGeometry(68, 46, 8), new THREE.MeshStandardMaterial({ color: '#15803D', roughness: 0.9 }));
    hill1.position.set(275, 16, -185);
    const hill2 = new THREE.Mesh(new THREE.ConeGeometry(58, 38, 8), new THREE.MeshStandardMaterial({ color: '#166534', roughness: 0.9 }));
    hill2.position.set(285, 14, 140);
    this.scene.add(hill1, hill2);

    const signPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(54, 14),
      new THREE.MeshBasicMaterial({ map: signTex, transparent: true, side: THREE.DoubleSide })
    );
    signPlane.position.set(245, 28, -138);
    signPlane.rotation.y = -0.35;
    this.scene.add(signPlane);

    for (let sx = 86; sx <= 220; sx += 26) {
      const sawah = buildRobloxSawahPatchMesh(22, 18);
      sawah.position.set(sx, 0.1, -36);
      this.scene.add(sawah);
    }
    for (let i = 0; i < 40; i += 1) {
      const t = buildRobloxTreeMesh(i);
      const tx = i < 20 ? 78 + (i % 5) * 42 : -105 + (i % 2) * 14;
      const tz = i < 20 ? -10 - Math.floor(i / 5) * 42 : -220 + Math.floor((i - 20) / 2) * 52;
      t.position.set(tx, 0, tz);
      t.scale.setScalar(1.15 + (i % 3) * 0.25);
      this.scene.add(t);
    }

    // Instanced Wind-Swaying 3D Grass Tufts across parks, hills, coastal lawns & island!
    const grassCount = this.save.settings.graphicsQuality === 'lite' ? 650 : 1450;
    const bladeGeo = new THREE.ConeGeometry(0.16, 0.78, 3);
    bladeGeo.translate(0, 0.39, 0);
    const bladeMat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      roughness: 0.75,
      metalness: 0.02,
    });
    bladeMat.onBeforeCompile = (shader) => {
      shader.uniforms.uGrassTime = this.grassTimeUniform;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uGrassTime;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           float hNorm = clamp(position.y / 0.78, 0.0, 1.0);
           vec4 instPos = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
           float gust = sin(uGrassTime * 2.5 + instPos.x * 0.14 + instPos.z * 0.12);
           transformed.x += gust * 0.24 * hNorm * hNorm;
           transformed.z += cos(uGrassTime * 2.0 + instPos.z * 0.16) * 0.12 * hNorm * hNorm;`
        );
    };
    const grassMesh = new THREE.InstancedMesh(bladeGeo, bladeMat, grassCount);
    const dummyObj = new THREE.Object3D();
    const gColor = new THREE.Color();
    const grassPalette = ['#16A34A', '#22C55E', '#4ADE80', '#15803D'];
    let placed = 0;
    let seed = 17;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    while (placed < grassCount) {
      const zone = placed % 4;
      let gx = 0;
      let gz = 0;
      if (zone === 0) {
        // Green Hills & Sawah East
        gx = 72 + rand() * 160;
        gz = -210 + rand() * 230;
      } else if (zone === 1) {
        // Grove Street & City Parks
        gx = -48 + rand() * 110;
        gz = 78 + rand() * 145;
      } else if (zone === 2) {
        // Coastal dunes near Santa Maria Beach
        gx = -108 + rand() * 16;
        gz = -180 + rand() * 340;
      } else {
        // Pulau Mercusuar grassy center
        const ang = rand() * Math.PI * 2;
        const rad = 6 + rand() * 20;
        gx = -238 + Math.cos(ang) * rad;
        gz = 25 + Math.sin(ang) * rad;
      }
      // Keep clear of main asphalt roads
      if (Math.abs(gx) < 11 || Math.abs(gx + 56) < 9 || Math.abs(gz) < 9 || Math.abs(gz - 55) < 9 || Math.abs(gz + 65) < 9) {
        continue;
      }
      const gy = zone === 3 ? 0.45 : 0;
      dummyObj.position.set(gx, gy, gz);
      dummyObj.rotation.set(0, rand() * Math.PI * 2, (rand() - 0.5) * 0.12);
      const sc = 0.85 + rand() * 0.35;
      dummyObj.scale.set(sc, sc * (0.9 + rand() * 0.55), sc);
      dummyObj.updateMatrix();
      grassMesh.setMatrixAt(placed, dummyObj.matrix);
      gColor.set(grassPalette[placed % grassPalette.length]);
      grassMesh.setColorAt(placed, gColor);
      placed += 1;
    }
    grassMesh.instanceMatrix.needsUpdate = true;
    if (grassMesh.instanceColor) grassMesh.instanceColor.needsUpdate = true;
    grassMesh.computeBoundingSphere();
    this.scene.add(grassMesh);

    // Animated drifting & day/night-tintable clouds!
    for (let c = 0; c < 24; c += 1) {
      const cloud = buildRobloxCloudMesh();
      cloud.position.set(-280 + (c % 6) * 112, 68 + (c % 3) * 20, -240 + Math.floor(c / 6) * 145);
      cloud.scale.setScalar(2.6 + (c % 2) * 0.9);
      cloud.traverse((obj) => {
        const m = (obj as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
        if (m && m.isMeshStandardMaterial && !this.cloudMats.includes(m)) {
          this.cloudMats.push(m);
        }
      });
      this.scene.add(cloud);
      this.driftingClouds.push(cloud);
    }

    // 8. STUNT JUMP RAMPS
    const rampSpots: Array<[number, number, number, number, number]> = [
      [0, 18, 4.2, 5.5, 3.2],
      [-56, -28, 4.0, 5.5, 3.0],
      [145, 48, 5.0, 6.5, 3.6],
      [62, 0, 4.2, 5.5, 2.8],
    ];
    for (const [rx, rz, halfW, halfL, height] of rampSpots) {
      const wedge = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2, 0.6, halfL * 2), rampMat);
      wedge.position.set(rx, height * 0.45, rz);
      wedge.rotation.x = Math.atan2(height, halfL * 2);
      wedge.castShadow = true;
      this.scene.add(wedge);
      this.ramps.push({ x: rx, z: rz, halfW, halfL, height });
    }

    // 8b. WARUNG BURGER STAND / STORE (Opening Cutscene Location at Grove Street!)
    const burgerStand = buildBurgerStandMesh();
    burgerStand.position.set(8.6, 0, 63.0);
    burgerStand.rotation.y = -Math.PI / 2;
    this.scene.add(burgerStand);
    this.colliders.push({ minX: 6.8, maxX: 10.6, minZ: 60.2, maxZ: 65.8, height: 4.5 });

    // 8c. TALL STREET LAMPS ("Lampu Panjang" — Web-Swing Anchor Points + Night Glow!)
    const lampPositions: Array<[number, number, number]> = [
      [-9.5, 62, Math.PI / 2],
      [9.5, 48, -Math.PI / 2],
      [-9.5, 36, Math.PI / 2],
      [9.5, 22, -Math.PI / 2],
      [-9.5, 10, Math.PI / 2],
      [9.5, -10, -Math.PI / 2],
      [-9.5, -24, Math.PI / 2],
      [9.5, -38, -Math.PI / 2],
      [-9.5, -52, Math.PI / 2],
      [9.5, -68, -Math.PI / 2],
      [-18, -80, 0.6],
      [18, -80, -0.6],
      [-32, 0, Math.PI],
      [32, 0, Math.PI],
      [-50, 28, Math.PI / 2],
      [-50, -18, Math.PI / 2],
      [14, 72, -Math.PI / 2],
      [-14, 72, Math.PI / 2],
      [-115, 25, Math.PI / 2],
      [-218, 25, Math.PI / 2],
      [110, 0, Math.PI / 2],
      [110, -65, Math.PI / 2],
      [110, -145, Math.PI / 2],
      [165, -135, -Math.PI / 2],
      [230, 0, -Math.PI / 2],
    ];
    for (const [lx, lz, rotY] of lampPositions) {
      const lamp = buildStreetLampMesh(15.5);
      lamp.position.set(lx, 0, lz);
      lamp.rotation.y = rotY;
      const bulbMesh = lamp.children[lamp.children.length - 1] as THREE.Mesh | undefined;
      if (bulbMesh && (bulbMesh.material as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
        this.nightLampMats.push(bulbMesh.material as THREE.MeshStandardMaterial);
      }
      this.scene.add(lamp);
      this.lampAnchors.push({ x: lx, y: 15.2, z: lz });
    }

    // 9. PARKED DRIVEABLE VEHICLES
    this.spawnParkedVehicle('v_car_grove', 'car', -6, 0, 68, Math.PI, '#EF4444');
    this.spawnParkedVehicle('v_car_dt', 'car', 6, 0, -10, 0, '#38BDF8');
    this.spawnParkedVehicle('v_car_east', 'car', 124, 0, -12, 0, '#A855F7');
    this.spawnParkedVehicle('v_cross_grove', 'cross', 6, 0, 74, Math.PI, '#F97316');
    this.spawnParkedVehicle('v_cross_island', 'cross', -222, 0.4, 25, -Math.PI / 2, '#10B981');
    this.spawnParkedVehicle('v_cross_hill', 'cross', 98, 0, -22, 0.6, '#22C55E');
    this.spawnParkedVehicle('v_plane_air', 'plane', 185, 0, 195, Math.PI, '#FACC15');

    // 10. COLLECTIBLE COINS & SKY RINGS
    const coinCoords: Array<[number, number, number]> = [
      [0, 1.3, 42],
      [0, 1.3, 30],
      [0, 4.8, 12],
      [0, 1.3, -55],
      [-12, 1.3, 42],
      [12, 1.3, 42],
      [-12, 1.3, -14],
      [-56, 1.3, 10],
      [-82, 4.1, 0],
      [-118, 1.3, 25],
      [-167, 5.2, 25],
      [-232, 1.8, 25],
      [118, 1.5, 0],
      [118, 1.5, -65],
      [185, 1.5, 130],
      [185, 26, 20],
      [40, 32, -65],
      [98, 1.4, -36],
      [155, 1.4, -100],
      [240, 1.5, 0],
    ];
    for (const [cx, cy, cz] of coinCoords) {
      const m = buildCoinMesh();
      m.position.set(cx, cy, cz);
      m.scale.setScalar(cy > 10 ? 2.4 : 1.2);
      this.scene.add(m);
      this.coins.push({ mesh: m, x: cx, y: cy, z: cz, collected: false });
    }
  }


  /**
   * Original, lightweight Liberty City-inspired district.
   * Kept separate from the GTA III archive until its source assets can be safely converted.
   */
  private buildLibertyCityDistrict() {
    const cx = 440;
    const cz = -360;
    const ground = new THREE.Mesh(
      new THREE.BoxGeometry(220, 1.2, 220),
      new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.96 })
    );
    ground.position.set(cx, -0.72, cz);
    ground.receiveShadow = true;
    this.scene.add(ground);

    const asphalt = new THREE.MeshStandardMaterial({ color: '#202833', roughness: 0.94 });
    const sidewalk = new THREE.MeshStandardMaterial({ color: '#94A3B8', roughness: 0.9 });
    const water = new THREE.Mesh(
      new THREE.PlaneGeometry(260, 260),
      new THREE.MeshStandardMaterial({ color: '#075985', roughness: 0.35, metalness: 0.12 })
    );
    water.rotation.x = -Math.PI / 2;
    water.position.set(cx, -1.42, cz);
    this.scene.add(water);

    for (const offset of [-72, -24, 24, 72]) {
      const avenue = new THREE.Mesh(new THREE.BoxGeometry(13, 0.12, 220), asphalt);
      avenue.position.set(cx + offset, -0.04, cz);
      avenue.receiveShadow = true;
      this.scene.add(avenue);
      const cross = new THREE.Mesh(new THREE.BoxGeometry(220, 0.12, 13), asphalt);
      cross.position.set(cx, -0.035, cz + offset);
      cross.receiveShadow = true;
      this.scene.add(cross);
      for (const side of [-1, 1]) {
        const curbA = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.18, 220), sidewalk);
        curbA.position.set(cx + offset + side * 7.6, 0.02, cz);
        this.scene.add(curbA);
        const curbB = new THREE.Mesh(new THREE.BoxGeometry(220, 0.18, 1.4), sidewalk);
        curbB.position.set(cx, 0.02, cz + offset + side * 7.6);
        this.scene.add(curbB);
      }
    }

    const facades = [
      new THREE.MeshStandardMaterial({ color: '#64748B', roughness: 0.82 }),
      new THREE.MeshStandardMaterial({ color: '#78716C', roughness: 0.84 }),
      new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.82 }),
      new THREE.MeshStandardMaterial({ color: '#6B7280', roughness: 0.82 }),
      new THREE.MeshStandardMaterial({ color: '#57534E', roughness: 0.84 }),
    ];
    const roofColors = ['#334155', '#292524', '#1E293B'];
    let buildingIndex = 0;
    for (const bx of [-92, -48, 0, 48, 92]) {
      for (const bz of [-92, -48, 0, 48, 92]) {
        if (Math.abs(bx) < 8 || Math.abs(bz) < 8) continue;
        const w = 18 + (buildingIndex % 3) * 3;
        const d = 18 + ((buildingIndex + 1) % 3) * 3;
        const h = 22 + ((buildingIndex * 17) % 7) * 8;
        this.addBuilding(cx + bx, cz + bz, w, h, d, facades[buildingIndex % facades.length], roofColors[buildingIndex % roofColors.length], buildingIndex % 4 === 0);
        buildingIndex += 1;
      }
    }

    this.addBuilding(cx - 98, cz + 98, 25, 13, 24, facades[2], '#1E293B');
    const sign = createBillboardTex('LIBERTY CITY', 'DOWNTOWN • DOCKS', '#111827', '#F59E0B');
    this.textures.push(sign);
    this.addLandmarkSign(cx, 13, cz - 105, sign);

    this.colliders.push(
      { minX: cx - 112, maxX: cx + 112, minZ: cz - 112, maxZ: cz - 106, height: 18 },
      { minX: cx - 112, maxX: cx + 112, minZ: cz + 106, maxZ: cz + 112, height: 18 },
      { minX: cx - 112, maxX: cx - 106, minZ: cz - 106, maxZ: cz + 106, height: 18 },
      { minX: cx + 106, maxX: cx + 112, minZ: cz - 106, maxZ: cz + 106, height: 18 }
    );
  }

  private spawnLivingCityActors() {
    // 18 Walking Blocky NPC Pedestrians (orang jalan!)
    const shirts = ['#EF4444', '#3B82F6', '#10B981', '#F59E0B', '#EC4899', '#8B5CF6', '#F8FAFC', '#06B6D4'];
    const pants = ['#1E293B', '#334155', '#1D4ED8', '#3F3F46'];
    const routes: Array<[number, number, number, number]> = [
      [-10.5, 62, -10.5, -52],
      [10.5, -48, 10.5, 60],
      [-10.5, 20, -10.5, 52],
      [10.5, 50, 10.5, -24],
      [-58, 48, -58, -58],
      [-78, -55, -78, 48],
      [-106, -40, -106, 60],
      [-112, 55, -112, -35],
      [-18, 60, 18, 60],
      [-32, -6, 38, -6],
      [38, 6, -34, 6],
      [-30, -58, 42, -58],
      [42, -72, -30, -72],
      [-16, 48, -16, 78],
      [16, 76, 16, 48],
      [-124, 21, -158, 21],
      [78, -8, 118, -8],
      [-52, 8, -90, 8],
    ];
    routes.forEach(([ax, az, bx, bz], i) => {
      const rig = buildPedestrianMesh(shirts[i % shirts.length], pants[i % pants.length]);
      const t = (i * 0.31) % 1;
      const x = ax + (bx - ax) * t;
      const z = az + (bz - az) * t;
      rig.group.position.set(x, 0, z);
      this.scene.add(rig.group);
      this.pedestrians.push({
        rig,
        x,
        z,
        ax,
        az,
        bx,
        bz,
        t,
        dir: i % 2 === 0 ? 1 : -1,
        speed: 0.045 + (i % 4) * 0.014,
        phase: i * 1.1,
        panicTimer: 0,
        panicVx: 0,
        panicVz: 0,
      });
    });

    // 0. Wife NPC: Sari (Istri Arie) at Grove Street beside Burger Stand & Store!
    this.wifeRig = buildWifeNpcMesh();
    const wifeTag = createNameTagSprite('Sari (Istri Arie)');
    wifeTag.position.set(0, 2.75, 0);
    this.wifeRig.root.add(wifeTag);
    this.wifeRig.root.position.set(this.wifeX, 0, this.wifeZ);
    this.wifeRig.root.rotation.y = this.wifeYaw;
    this.scene.add(this.wifeRig.root);

    // 7 Street Ninjas + 1 Crimson Komandan Ninja (peaceful hidden before Misi 3!)
    const ninjaCoords: Array<{ x: number; z: number; isCommander: boolean }> = [
      { x: 16, z: 16, isCommander: false },
      { x: -16, z: 14, isCommander: false },
      { x: 24, z: -12, isCommander: false },
      { x: -24, z: -32, isCommander: false },
      { x: 36, z: -48, isCommander: false },
      { x: -48, z: 18, isCommander: false },
      { x: 42, z: 22, isCommander: false },
      { x: 16, z: -26, isCommander: true },
    ];
    ninjaCoords.forEach((nc, idx) => {
      const rig = buildNinjaEnemyRig(nc.isCommander);
      rig.root.position.set(nc.x, 0, nc.z);
      rig.root.visible = false; // Stay calm/hidden before combat missions start
      this.scene.add(rig.root);
      this.ninjaEnemies.push({
        rig,
        x: nc.x,
        z: nc.z,
        homeX: nc.x,
        homeZ: nc.z,
        yaw: 0,
        hp: nc.isCommander ? 580 : 260,
        maxHp: nc.isCommander ? 580 : 260,
        isCommander: nc.isCommander,
        attackTimer: 1.5 + idx * 0.25,
        panicTimer: 0,
        respawnTimer: 0,
        defeated: false,
        hitFlashTimer: 0,
        patrolPhase: idx * 1.3,
      });
    });

    // 4. AI Marvel Parody Superhero Allies patrolling & fighting Ninjas in the city!
    const allyDefs: Array<{ charId: CharacterId; skinId: string; label: string; x: number; z: number }> = [
      { charId: 'roblox', skinId: 'roblox_default', label: 'Cten Amarta', x: -16, z: 24 },
      { charId: 'runner', skinId: 'runner_default', label: 'Hulek', x: 18, z: -8 },
      { charId: 'robot', skinId: 'robot_default', label: 'Ironion', x: -24, z: -26 },
      { charId: 'venom', skinId: 'venom_default', label: 'Vidoom', x: 22, z: -48 },
    ];
    allyDefs.forEach((ad, idx) => {
      const rig = buildCharacterRig(ad.charId, ad.skinId);
      const tag = createNameTagSprite(ad.label);
      tag.position.set(0, 2.85, 0);
      rig.root.add(tag);
      rig.root.position.set(ad.x, 0, ad.z);
      this.scene.add(rig.root);
      this.heroAllies.push({
        rig,
        charId: ad.charId,
        label: ad.label,
        x: ad.x,
        z: ad.z,
        homeX: ad.x,
        homeZ: ad.z,
        yaw: 0,
        attackTimer: 0.6 + idx * 0.25,
        punchAnimTimer: 0,
        skillTimer: 3.5 + idx * 1.4,
        phase: idx * 1.4,
      });
    });

    // 10 Colorful AI Traffic Cars cruising cleanly on roads & outer avenues
    const carColors = ['#EF4444', '#38BDF8', '#FACC15', '#10B981', '#A855F7', '#F97316', '#EC4899', '#F8FAFC'];
    const trafficDefs: Array<{ axis: 'x' | 'z'; lanePos: number; min: number; max: number; start: number; speed: number; dir: 1 | -1 }> = [
      { axis: 'x', lanePos: -3.2, min: -105, max: 240, start: -40, speed: 15, dir: 1 },
      { axis: 'x', lanePos: 3.2, min: -105, max: 240, start: 60, speed: 13, dir: -1 },
      { axis: 'x', lanePos: 51.8, min: -55, max: 210, start: 20, speed: 12, dir: 1 },
      { axis: 'x', lanePos: 58.2, min: -55, max: 210, start: -30, speed: 14, dir: -1 },
      { axis: 'x', lanePos: -68.2, min: -105, max: 230, start: 10, speed: 16, dir: 1 },
      { axis: 'x', lanePos: -61.8, min: -105, max: 230, start: -30, speed: 13, dir: -1 },
      { axis: 'z', lanePos: -52.8, min: -195, max: 160, start: -60, speed: 17, dir: 1 },
      { axis: 'z', lanePos: -59.2, min: -195, max: 160, start: 50, speed: 15, dir: -1 },
      { axis: 'z', lanePos: 121.2, min: -195, max: 185, start: -80, speed: 16, dir: 1 },
      { axis: 'z', lanePos: 114.8, min: -195, max: 185, start: 90, speed: 15, dir: -1 },
    ];
    trafficDefs.forEach((def, idx) => {
      const rig = buildSportsCarMesh(carColors[idx % carColors.length]);
      if (def.axis === 'x') {
        rig.group.position.set(def.start, 0, def.lanePos);
        rig.group.rotation.y = def.dir === 1 ? Math.PI / 2 : -Math.PI / 2;
      } else {
        rig.group.position.set(def.lanePos, 0, def.start);
        rig.group.rotation.y = def.dir === 1 ? 0 : Math.PI;
      }
      this.scene.add(rig.group);
      this.trafficCars.push({
        rig,
        axis: def.axis,
        lanePos: def.lanePos,
        pos: def.start,
        min: def.min,
        max: def.max,
        speed: def.speed,
        dir: def.dir,
      });
    });
  }

  private spawnParkedVehicle(
    id: string,
    kind: Exclude<WorldVehicleKind, 'foot'>,
    x: number,
    y: number,
    z: number,
    yaw: number,
    colorHex: string
  ) {
    let mesh: THREE.Group;
    if (kind === 'car') mesh = buildSportsCarMesh(colorHex).group;
    else if (kind === 'cross') mesh = buildMotocrossBikeMesh(colorHex).group;
    else mesh = buildAirplaneMesh(colorHex).group;

    mesh.position.set(x, y, z);
    mesh.rotation.y = yaw;
    this.scene.add(mesh);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(kind === 'plane' ? 4.8 : 2.2, kind === 'plane' ? 5.4 : 2.65, 24),
      new THREE.MeshBasicMaterial({
        color: kind === 'car' ? '#38BDF8' : kind === 'cross' ? '#F97316' : '#FACC15',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.72,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, y + 0.14, z);
    this.scene.add(ring);

    this.parkedVehicles.push({ id, kind, x, y, z, yaw, mesh, ring });
  }

  private getDistrictName(x: number, z: number): string {
    if (x > 325 && x < 555 && z > -475 && z < -245) return 'Liberty City • Downtown & Docks';
    if (Math.hypot(x - LANDMARKS.arena.x, z - LANDMARKS.arena.z) < 28) return 'Arena Naga Roblox';
    if (Math.hypot(x - LANDMARKS.shop.x, z - LANDMARKS.shop.z) < 12) return 'Toko Baju & Skin';
    if (Math.hypot(x - LANDMARKS.dojo.x, z - LANDMARKS.dojo.z) < 12) return 'Dojo Latihan Hero';
    if (Math.hypot(x - LANDMARKS.arcade.x, z - LANDMARKS.arcade.z) < 12) return 'Arcade Mahjong';
    if (x < -200) return 'Pulau Mercusuar';
    if (x < -123 && z >= 18 && z <= 32) return 'Jembatan Pantai';
    if (x < -92) return 'Pantai Santa Maria';
    if (x >= -100 && x <= -64 && (Math.abs(z) < 8 || Math.abs(z + 65) < 8)) return 'Jembatan Kota';
    if (z < -205 && Math.abs(x) < 70) return 'Taman Kota Utara';
    if (x > 300 && z > 180) return 'Pelabuhan Timur';
    if (x > 130 && z > 20) return 'Bandara Kota 3D';
    if (x > 215) return 'Distrik Timur Raya';
    if (x > 65 && z <= -12) return 'Bukit & Sawah Hijau';
    if (z > 52 && Math.abs(x) < 60) return 'Grove Street';
    return 'Pusat Kota Downtown';
  }

  private getNearBuilding(): NearBuildingKind {
    if (Math.hypot(this.px - LANDMARKS.shop.x, this.pz - LANDMARKS.shop.z) < 9) return 'shop';
    if (Math.hypot(this.px - LANDMARKS.dojo.x, this.pz - LANDMARKS.dojo.z) < 10) return 'dojo';
    if (Math.hypot(this.px - LANDMARKS.arcade.x, this.pz - LANDMARKS.arcade.z) < 9) return 'arcade';
    if (Math.hypot(this.px - LANDMARKS.arena.x, this.pz - LANDMARKS.arena.z) < 26) return 'arena';
    return null;
  }

  private ensureEngineSound(kind: WorldVehicleKind) {
    if (kind === 'foot') {
      if (this.engineStarted) {
        audioEngine.stopMotocrossEngine();
        this.engineStarted = false;
      }
      return;
    }
    audioEngine.unlock();
    if (!this.engineStarted) {
      audioEngine.startMotocrossEngine();
      this.engineStarted = true;
    }
  }

  public setVehicle(kind: WorldVehicleKind) {
    if (this.vehicle === kind) return;
    this.vehicle = kind;
    this.speed = 0;
    this.vy = 0;
    this.pitch = 0;
    this.roll = 0;
    this.danceTimer = 0;

    this.charRig.root.visible = kind === 'foot' || kind === 'cross';
    this.carRig.group.visible = kind === 'car';
    this.crossRig.group.visible = kind === 'cross';
    this.planeRig.group.visible = kind === 'plane';

    if (kind === 'cross') {
      this.crossRig.riderSeat.add(this.charRig.root);
    } else if (kind === 'foot') {
      this.playerRoot.add(this.charRig.root);
      this.charRig.root.position.set(0, 0, 0);
      this.charRig.root.rotation.set(0, 0, 0);
      if (this.py > 4) this.py = 0.5;
    } else if (kind === 'plane') {
      if (this.py < 2.0 && Math.abs(this.px) < 65) {
        this.px = 126;
        this.pz = 132;
        this.yaw = Math.PI;
      }
      audioEngine.playMotocrossRevBlip();
    } else if (kind === 'car') {
      audioEngine.playCarHorn();
    }

    this.ensureEngineSound(kind);
    this.emitHud();
  }

  public enterOrExitNearbyVehicle() {
    if (this.vehicle !== 'foot') {
      this.setVehicle('foot');
      return;
    }
    const near = this.findNearbyVehicle();
    if (near) this.setVehicle(near.kind);
  }

  private findNearbyVehicle(): ParkedVehicle | null {
    let best: ParkedVehicle | null = null;
    let bestDist = 7.5;
    for (const v of this.parkedVehicles) {
      const d = Math.hypot(this.px - v.x, this.pz - v.z);
      if (d < bestDist) {
        bestDist = d;
        best = v;
      }
    }
    return best;
  }

  public triggerEmote(emoji: string, isDance = false) {
    audioEngine.unlock();
    audioEngine.playEmoteChime();
    this.activeEmote = emoji;
    this.localEmojiTimer = 4.2;
    if (isDance) {
      if (this.vehicle !== 'foot') this.setVehicle('foot');
      this.danceTimer = 4.5;
    }
    this.attachEmojiBubble(this.playerRoot, emoji, true);
    this.callbacks.onBroadcastEmote(emoji, isDance);
    this.emitHud();
  }

  private attachEmojiBubble(parent: THREE.Group, emoji: string, isLocal: boolean) {
    if (isLocal && this.localEmojiSprite) {
      this.localEmojiSprite.parent?.remove(this.localEmojiSprite);
      this.localEmojiSprite.material.map?.dispose();
      this.localEmojiSprite.material.dispose();
      this.localEmojiSprite = null;
    }
    const sp = createEmojiBubbleSprite(emoji);
    sp.position.set(0, this.vehicle === 'plane' ? 4.4 : 3.2, 0);
    parent.add(sp);
    if (isLocal) this.localEmojiSprite = sp;
  }

  public updatePeers(players: WorldPlayerState[]) {
    const aliveIds = new Set<string>();
    for (const p of players) {
      if (p.playerId === this.localPlayerId) continue;
      aliveIds.add(p.playerId);
      let pv = this.peers.get(p.playerId);
      if (!pv) {
        const g = new THREE.Group();
        const charRig = buildCharacterRig(p.characterId, p.skinId);
        const carRig = buildSportsCarMesh('#06B6D4');
        const crossRig = buildMotocrossBikeMesh('#10B981');
        const planeRig = buildAirplaneMesh('#A855F7');
        const nameTag = createNameTagSprite(p.name);
        nameTag.position.set(0, 2.75, 0);
        carRig.group.visible = false;
        crossRig.group.visible = false;
        planeRig.group.visible = false;
        g.add(charRig.root, carRig.group, crossRig.group, planeRig.group, nameTag);
        g.position.set(p.x, p.y, p.z);
        this.scene.add(g);
        pv = {
          group: g,
          charRig,
          carRig,
          crossRig,
          planeRig,
          nameTag,
          emojiSprite: null,
          lastEmoji: '',
          lastEmojiTs: 0,
          targetX: p.x,
          targetY: p.y,
          targetZ: p.z,
          targetYaw: p.yaw,
          state: p,
        };
        this.peers.set(p.playerId, pv);
      }
      pv.state = p;
      pv.targetX = p.x;
      pv.targetY = p.y;
      pv.targetZ = p.z;
      pv.targetYaw = p.yaw;

      pv.charRig.root.visible = p.vehicle === 'foot' || p.vehicle === 'cross';
      pv.carRig.group.visible = p.vehicle === 'car';
      pv.crossRig.group.visible = p.vehicle === 'cross';
      pv.planeRig.group.visible = p.vehicle === 'plane';
      if (p.vehicle === 'cross') {
        pv.crossRig.riderSeat.add(pv.charRig.root);
      } else if (p.vehicle === 'foot') {
        pv.group.add(pv.charRig.root);
        pv.charRig.root.position.set(0, 0, 0);
        pv.charRig.root.rotation.set(0, 0, 0);
      }

      if (p.emoteEmoji && p.emoteTs !== pv.lastEmojiTs) {
        pv.lastEmoji = p.emoteEmoji;
        pv.lastEmojiTs = p.emoteTs;
        if (pv.emojiSprite) {
          pv.emojiSprite.parent?.remove(pv.emojiSprite);
          pv.emojiSprite.material.map?.dispose();
          pv.emojiSprite.material.dispose();
        }
        const sp = createEmojiBubbleSprite(p.emoteEmoji);
        sp.position.set(0, 3.65, 0);
        pv.group.add(sp);
        pv.emojiSprite = sp;
      }
    }

    for (const [id, pv] of this.peers.entries()) {
      if (!aliveIds.has(id)) {
        this.scene.remove(pv.group);
        this.peers.delete(id);
      }
    }
  }

  public setVirtualInput(partial: Partial<typeof this.virtualInput>) {
    this.virtualInput = { ...this.virtualInput, ...partial };
  }

  public triggerJumpOrHorn() {
    if (this.cutscenePhase !== 'done') return;
    if (this.vehicle === 'car') {
      audioEngine.unlock();
      audioEngine.playCarHorn();
      return;
    }
    if (this.vehicle === 'foot') {
      if (this.isSkySwinging) {
        this.isSkySwinging = false;
        this.webRope.visible = false;
        this.vy = 13.5;
        this.grounded = false;
        audioEngine.playJump();
        this.emitHud();
        return;
      }
      if (this.isLampZipping || this.perchedLamp) {
        this.isLampZipping = false;
        this.perchedLamp = null;
        this.webRope.visible = false;
        this.vy = 13.5;
        this.grounded = false;
        audioEngine.playJump();
        this.emitHud();
        return;
      }
      if (this.grounded) {
        this.vy = this.isSpiderMode || this.isVenomMode ? 14.5 : 11.4;
        this.grounded = false;
        this.danceTimer = 0;
        audioEngine.playJump();
      }
    } else if (this.vehicle === 'cross' && this.grounded) {
      this.vy = 12.8;
      this.grounded = false;
      audioEngine.playMotocrossRevBlip();
      audioEngine.playSpring();
    }
  }

  private handleKeyDown = (e: KeyboardEvent) => {
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'w', 'a', 's', 'd'].includes(k)) {
      e.preventDefault();
    }
    this.keys.add(k);
    if (k === ' ') this.triggerJumpOrHorn();
    if (k === 'e') this.enterOrExitNearbyVehicle();
    if (k === 'f') this.triggerWebAttack();
    if (k === 'v' || k === 'j') this.triggerMeleeCombo();
    if (k === 'q' || k === 'r') this.triggerHeroSkill();
    if (k === 'g') this.triggerSkyWebSwing();
    if (k === 'l') this.triggerLampZip();
    if (k === 'h' && this.vehicle === 'car') audioEngine.playCarHorn();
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
    this.cameraYawOffset -= dx * 0.0055;
  };

  private handlePointerUp = () => {
    this.isDraggingCam = false;
  };

  private resolveBuildingCollision(nextX: number, nextZ: number, radius: number): { x: number; z: number } {
    let rx = Math.max(-415, Math.min(415, nextX));
    let rz = Math.max(-395, Math.min(395, nextZ));
    for (const c of this.colliders) {
      if (this.py >= c.height + 0.5) continue;
      if (rx + radius > c.minX && rx - radius < c.maxX && rz + radius > c.minZ && rz - radius < c.maxZ) {
        const dL = Math.abs(rx + radius - c.minX);
        const dR = Math.abs(c.maxX - (rx - radius));
        const dT = Math.abs(rz + radius - c.minZ);
        const dB = Math.abs(c.maxZ - (rz - radius));
        const m = Math.min(dL, dR, dT, dB);
        if (m === dL) rx = c.minX - radius;
        else if (m === dR) rx = c.maxX + radius;
        else if (m === dT) rz = c.minZ - radius;
        else rz = c.maxZ + radius;
      }
    }
    return { x: rx, z: rz };
  }

  private sampleSurfaceHeight(x: number, z: number): number {
    // 1. Stunt Ramps
    for (const r of this.ramps) {
      if (Math.abs(x - r.x) <= r.halfW && Math.abs(z - r.z) <= r.halfL) {
        const f = Math.max(0, Math.min(1, (r.z + r.halfL - z) / (r.halfL * 2)));
        return f * r.height;
      }
    }
    // 2. Jembatan Pantai (Santa Maria Beach <-> Pulau Mercusuar: x in [-211, -123], z in [18.5, 31.5])
    if (x >= -211 && x <= -123 && z >= 18.5 && z <= 31.5) {
      return 1.88;
    }
    // 3. Pulau Mercusuar raised grass deck
    if (Math.hypot(x + 238, z - 25) < 36) {
      return Math.hypot(x + 238, z - 25) < 28 ? 0.5 : 0.25;
    }
    // 4. Jembatan Kota overpasses across North-South Canal (x in [-100, -64], z near 0 or -65)
    if (x >= -100 && x <= -64 && (Math.abs(z) <= 6.6 || Math.abs(z + 65) <= 6.6)) {
      return 1.48;
    }
    // 5. Shallow wade depth inside Canal or Ocean away from bridges/island
    if (Math.abs(x + 82) < 11.5 || x < -144) {
      return -0.25;
    }
    return 0;
  }

  private updateDayNightClock(dt: number) {
    // Slower, readable day-night cycle: one full in-game day takes about 16 real minutes.
    this.gameTimeMinutes = (this.gameTimeMinutes + dt * 1.5) % 1440;
    const hour = this.gameTimeMinutes / 60;
    const dayAngle = ((hour - 6) / 24) * Math.PI * 2;
    const sunElev = Math.sin(dayAngle);

    if (sunElev >= 0.25) {
      const f = Math.min(1, (sunElev - 0.25) / 0.75);
      _cTop.lerpColors(_sunsetTop, _noonTop, f);
      _cMid.lerpColors(_sunsetMid, _noonMid, f);
      _cHor.lerpColors(_sunsetHor, _noonHor, f);
    } else if (sunElev >= -0.15) {
      const f = (sunElev + 0.15) / 0.4;
      _cTop.lerpColors(_nightTop, _sunsetTop, f);
      _cMid.lerpColors(_nightMid, _sunsetMid, f);
      _cHor.lerpColors(_nightHor, _sunsetHor, f);
    } else {
      _cTop.copy(_nightTop);
      _cMid.copy(_nightMid);
      _cHor.copy(_nightHor);
    }

    (this.skyMat.uniforms.uTop.value as THREE.Color).copy(_cTop);
    (this.skyMat.uniforms.uMid.value as THREE.Color).copy(_cMid);
    (this.skyMat.uniforms.uHorizon.value as THREE.Color).copy(_cHor);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(_cHor).lerp(_cMid, 0.35);
    }

    const daylightFactor = Math.max(0.24, Math.min(1, (sunElev + 0.45) / 1.25));
    const nightFactor = Math.max(0, Math.min(1, (-sunElev + 0.1) / 0.55));
    this.hemiLight.intensity = 0.46 + daylightFactor * 0.72;
    this.sunLight.intensity = 0.48 + daylightFactor * 1.85;
    this.sunLight.color.copy(
      sunElev > 0.25 ? _sunLightDay : sunElev > -0.1 ? _sunLightDusk : _sunLightNight
    );

    if (this.sunSprite && this.sunCore) {
      const sx = Math.cos(dayAngle) * 240;
      const sy = Math.max(-55, sunElev * 240);
      this.sunSprite.position.set(sx, sy, -240);
      this.sunCore.position.set(sx, sy, -240);
      this.sunSprite.visible = sy > -10;
      this.sunCore.visible = sy > -10;
    }

    if (this.moonMesh && this.starField) {
      const moonAngle = dayAngle + Math.PI;
      const moonElev = Math.sin(moonAngle);
      this.moonMesh.position.set(Math.cos(moonAngle) * 240, Math.max(-40, moonElev * 220), -235);
      this.moonMesh.visible = moonElev > -0.05;
      (this.starField.material as THREE.PointsMaterial).opacity = nightFactor * 0.92;
      this.starField.visible = nightFactor > 0.04;
    }

    // Tint clouds gently for sunrise/sunset/night & boost street lamp bulbs at night!
    for (const cm of this.cloudMats) {
      if (sunElev > 0.25) cm.color.lerp(_cloudDay, Math.min(1, dt * 4));
      else if (sunElev > -0.12) cm.color.lerp(_cloudDusk, Math.min(1, dt * 4));
      else cm.color.lerp(_cloudNight, Math.min(1, dt * 4));
    }
    const lampGlow = 0.9 + nightFactor * 2.2;
    for (const lm of this.nightLampMats) {
      lm.emissiveIntensity = lampGlow;
    }
  }

  private stepLivingWorld(dt: number) {
    this.oceanTimeUniform.value = this.animTime;
    this.grassTimeUniform.value = this.animTime;
    this.updateDayNightClock(dt);

    // 1. Drifting clouds across wide sky & rotating Lighthouse Beacon
    for (const c of this.driftingClouds) {
      c.position.x += dt * 2.4;
      if (c.position.x > 340) c.position.x = -340;
    }
    if (this.lighthouseBeacon) {
      this.lighthouseBeacon.rotation.y += dt * 1.4;
    }

    // 2. Pedestrians strolling sidewalks OR frantic scatter ("lari kocar-kacir"!) with smooth damping
    for (const p of this.pedestrians) {
      if (p.panicTimer > 0) {
        p.panicTimer = Math.max(0, p.panicTimer - dt);
        const nextP = this.resolveBuildingCollision(p.x + p.panicVx * dt, p.z + p.panicVz * dt, 0.5);
        p.x = nextP.x;
        p.z = nextP.z;
        const py = this.sampleSurfaceHeight(p.x, p.z);
        p.rig.group.position.set(p.x, py, p.z);
        const targetYaw = Math.atan2(p.panicVx, p.panicVz);
        let diff = targetYaw - p.rig.group.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        p.rig.group.rotation.y += diff * Math.min(1, dt * 10);
        animatePedestrianRig(p.rig, 'panic', this.animTime * 6.5 + p.phase, dt);
        continue;
      }

      p.t += p.dir * p.speed * dt;
      if (p.t >= 1) {
        p.t = 1;
        p.dir = -1;
      } else if (p.t <= 0) {
        p.t = 0;
        p.dir = 1;
      }
      const nx = p.ax + (p.bx - p.ax) * p.t;
      const nz = p.az + (p.bz - p.az) * p.t;
      const dx = (p.bx - p.ax) * p.dir;
      const dz = (p.bz - p.az) * p.dir;
      p.x = nx;
      p.z = nz;
      const ny = this.sampleSurfaceHeight(nx, nz);
      p.rig.group.position.set(nx, ny, nz);
      const targetYaw = Math.atan2(dx, dz);
      let diff = targetYaw - p.rig.group.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      p.rig.group.rotation.y += diff * Math.min(1, dt * 8);
      animatePedestrianRig(p.rig, 'walk', this.animTime * 6.5 + p.phase, dt);
    }

    // 1B. Wife NPC (Sari - Istri Arie) animation & warm reaction near Grove Street
    if (this.wifeRig && this.endingMoviePhase !== 'playing') {
      const distWife = Math.hypot(this.px - this.wifeX, this.pz - this.wifeZ);
      this.wifeYaw = Math.atan2(this.px - this.wifeX, this.pz - this.wifeZ);
      this.wifeRig.root.position.set(this.wifeX, 0, this.wifeZ);
      this.wifeRig.root.rotation.y = this.wifeYaw;
      const wifeClip =
        this.cutscenePhase === 'wake_up' || this.cutscenePhase === 'hero_slam'
          ? 'Victory'
          : this.cutscenePhase === 'vomit_faint'
            ? 'Cough'
            : distWife < 7.5
              ? 'Victory'
              : 'Idle';
      animateCharacterRig(this.wifeRig, wifeClip, this.animTime + 0.4, dt);
    }

    // 2A. AI Marvel-Parody Superhero Allies (Calm patrol before Misi 3, assist in combat once combat missions begin!)
    for (const ally of this.heroAllies) {
      if (this.endingMoviePhase === 'playing') continue;
      if (ally.punchAnimTimer > 0) ally.punchAnimTimer = Math.max(0, ally.punchAnimTimer - dt);
      if (ally.skillTimer > 0) ally.skillTimer = Math.max(0, ally.skillTimer - dt);
      let nearestNinja: NinjaEnemy | null = null;
      let nearestDist = 42;
      if (this.missionStep >= 2) {
        for (const nj of this.ninjaEnemies) {
          if (nj.defeated || !nj.rig.root.visible) continue;
          const d = Math.hypot(nj.x - ally.x, nj.z - ally.z);
          if (d < nearestDist) {
            nearestDist = d;
            nearestNinja = nj;
          }
        }
      }

      if (nearestNinja && this.cutscenePhase === 'done') {
        const dx = nearestNinja.x - ally.x;
        const dz = nearestNinja.z - ally.z;
        ally.yaw = Math.atan2(dx, dz);
        if (nearestDist < 12 && ally.skillTimer <= 0) {
          ally.skillTimer = 7.5;
          ally.punchAnimTimer = 0.45;
          const allyY = this.sampleSurfaceHeight(ally.x, ally.z);
          this.castHeroSkillForActor(
            ally.charId,
            () => ({ x: ally.x, y: allyY, z: ally.z }),
            ally.yaw,
            34,
            false
          );
        } else if (nearestDist > 3.2) {
          const nextA = this.resolveBuildingCollision(
            ally.x + Math.sin(ally.yaw) * 9.5 * dt,
            ally.z + Math.cos(ally.yaw) * 9.5 * dt,
            0.75
          );
          ally.x = nextA.x;
          ally.z = nextA.z;
          animateCharacterRig(ally.rig, 'Run', this.animTime + ally.phase, dt);
        } else {
          ally.attackTimer -= dt;
          if (ally.attackTimer <= 0) {
            ally.attackTimer = 1.4;
            ally.punchAnimTimer = 0.35;
            this.damageNinja(nearestNinja, 22);
          }
          animateCharacterRig(
            ally.rig,
            ally.punchAnimTimer > 0 ? 'MeleePunch1' : 'Idle',
            this.animTime + ally.phase,
            dt
          );
        }
      } else {
        const patAng = this.animTime * 0.45 + ally.phase;
        const tx = ally.homeX + Math.cos(patAng) * 10;
        const tz = ally.homeZ + Math.sin(patAng) * 10;
        ally.yaw = Math.atan2(tx - ally.x, tz - ally.z);
        ally.x += (tx - ally.x) * Math.min(1, dt * 1.8);
        ally.z += (tz - ally.z) * Math.min(1, dt * 1.8);
        animateCharacterRig(ally.rig, 'Run', this.animTime + ally.phase, dt);
      }
      ally.rig.root.position.set(ally.x, this.sampleSurfaceHeight(ally.x, ally.z), ally.z);
      ally.rig.root.rotation.y = ally.yaw;
    }

    // 2B. Ninja Enemies (Hidden/Peaceful until Misi 3 / Commander until Misi 5!)
    for (const nj of this.ninjaEnemies) {
      const ninjaActive = nj.isCommander ? this.missionStep >= 4 : this.missionStep >= 2;
      if (!ninjaActive) {
        nj.rig.root.visible = false;
        continue;
      }
      if (nj.defeated) {
        nj.rig.root.visible = false;
        nj.respawnTimer -= dt;
        if (nj.respawnTimer <= 0) {
          nj.defeated = false;
          nj.hp = nj.maxHp;
          nj.x = nj.homeX;
          nj.z = nj.homeZ;
          nj.rig.root.visible = true;
        }
        continue;
      }
      nj.rig.root.visible = true;
      if (nj.hitFlashTimer > 0) nj.hitFlashTimer = Math.max(0, nj.hitFlashTimer - dt);
      const distPlayer = Math.hypot(this.px - nj.x, this.pz - nj.z);

      if (this.cutscenePhase === 'done' && this.endingMoviePhase !== 'playing' && distPlayer < 26) {
        const dx = this.px - nj.x;
        const dz = this.pz - nj.z;
        nj.yaw = Math.atan2(dx, dz);
        if (distPlayer > 3.2) {
          const runSpd = nj.isCommander ? 8.2 : 6.8;
          const next = this.resolveBuildingCollision(
            nj.x + Math.sin(nj.yaw) * runSpd * dt,
            nj.z + Math.cos(nj.yaw) * runSpd * dt,
            0.7
          );
          nj.x = next.x;
          nj.z = next.z;
          animateCharacterRig(nj.rig, 'NarutoRun', this.animTime + nj.patrolPhase, dt);
        } else {
          animateCharacterRig(nj.rig, 'MeleePunch1', this.animTime + nj.patrolPhase, dt);
        }

        nj.attackTimer -= dt;
        if (nj.attackTimer <= 0 && distPlayer < 22) {
          nj.attackTimer = nj.isCommander ? 1.85 : 2.6;
          if (distPlayer <= 3.6) {
            this.playerHp = Math.max(0, this.playerHp - (nj.isCommander ? 18 : 12));
            this.combatRedFlash = Math.max(this.combatRedFlash, 0.72);
            audioEngine.playHit();
          } else {
            // Throw dark ninja shuriken orb!
            const fDirX = Math.sin(nj.yaw);
            const fDirZ = Math.cos(nj.yaw);
            const shuriken = new THREE.Mesh(
              new THREE.OctahedronGeometry(0.32, 0),
              new THREE.MeshBasicMaterial({ color: nj.isCommander ? '#F59E0B' : '#DC2626' })
            );
            shuriken.position.set(nj.x + fDirX * 1.1, 1.5, nj.z + fDirZ * 1.1);
            this.scene.add(shuriken);
            this.projectiles.push({
              mesh: shuriken,
              x: shuriken.position.x,
              y: shuriken.position.y,
              z: shuriken.position.z,
              vx: fDirX * 22,
              vy: 0,
              vz: fDirZ * 22,
              life: 1.5,
              fromBoss: true,
            });
          }
          if (this.playerHp <= 0) {
            this.playerHp = this.playerMaxHp;
            this.px = 0;
            this.pz = 68;
            this.callbacks.onEventToast?.('HP Habis! Kamu pulih di Grove Street!');
          }
        }
      } else {
        // Patrol circle near home post
        const pAng = this.animTime * 0.7 + nj.patrolPhase;
        const tx = nj.homeX + Math.cos(pAng) * 5.2;
        const tz = nj.homeZ + Math.sin(pAng) * 5.2;
        nj.yaw = Math.atan2(tx - nj.x, tz - nj.z);
        nj.x += (tx - nj.x) * Math.min(1, dt * 2.4);
        nj.z += (tz - nj.z) * Math.min(1, dt * 2.4);
        animateCharacterRig(nj.rig, 'NarutoRun', this.animTime + nj.patrolPhase, dt);
      }

      nj.rig.root.position.set(nj.x, nj.hitFlashTimer > 0 ? 0.25 : 0, nj.z);
      nj.rig.root.rotation.y = nj.yaw;
    }

    // 3. AI Traffic Driver Cars
    for (const tc of this.trafficCars) {
      tc.pos += tc.dir * tc.speed * dt;
      if (tc.pos > tc.max) tc.pos = tc.min;
      if (tc.pos < tc.min) tc.pos = tc.max;
      if (tc.axis === 'x') tc.rig.group.position.set(tc.pos, 0, tc.lanePos);
      else tc.rig.group.position.set(tc.lanePos, 0, tc.pos);
      const spin = this.animTime * tc.speed * 0.9;
      tc.rig.wheels.forEach((w) => (w.rotation.x = spin));
    }

    // 4. Training Dummy wobbles
    for (const d of this.dummies) {
      if (d.wobble > 0) {
        d.wobble = Math.max(0, d.wobble - dt * 2.8);
        d.mesh.rotation.z = Math.sin(this.animTime * 28) * d.wobble * 0.35;
      } else {
        d.mesh.rotation.z = 0;
      }
    }

    // 5. Boss Master Naga Roblox animation & AI (Calm in distant Arena until Misi 6 or provoked!)
    if (!this.bossDefeated) {
      const distPlayer = Math.hypot(this.px - this.dragonX, this.pz - this.dragonZ);
      const patrolAng = this.animTime * 0.45;
      const bossAggro = this.missionStep >= 5 || this.bossHp < this.bossMaxHp;
      if (bossAggro && distPlayer < 32 && this.cutscenePhase === 'done' && this.endingMoviePhase !== 'playing') {
        this.dragonYaw = Math.atan2(this.px - this.dragonX, this.pz - this.dragonZ);
        this.bossFireTimer -= dt;
        if (this.bossFireTimer <= 0) {
          this.bossFireTimer = 2.6;
          audioEngine.playDragonRoar();
          const fDirX = Math.sin(this.dragonYaw);
          const fDirZ = Math.cos(this.dragonYaw);
          const orb = new THREE.Mesh(
            new THREE.SphereGeometry(0.85, 12, 12),
            new THREE.MeshBasicMaterial({ color: '#F97316' })
          );
          const fx = this.dragonX + fDirX * 5.2;
          const fy = 4.2;
          const fz = this.dragonZ + fDirZ * 5.2;
          orb.position.set(fx, fy, fz);
          this.scene.add(orb);
          this.projectiles.push({
            mesh: orb,
            x: fx,
            y: fy,
            z: fz,
            vx: fDirX * 19,
            vy: -1.1,
            vz: fDirZ * 19,
            life: 2.2,
            fromBoss: true,
          });
        }
      } else {
        this.dragonX = LANDMARKS.arena.x + Math.cos(patrolAng) * 8;
        this.dragonZ = LANDMARKS.arena.z + Math.sin(patrolAng) * 6;
        this.dragonYaw = -patrolAng;
      }
      this.dragonRig.group.position.set(this.dragonX, Math.sin(this.animTime * 3.2) * 0.65, this.dragonZ);
      this.dragonRig.group.rotation.y = this.dragonYaw;
      const flap = Math.sin(this.animTime * 5.5) * 0.45;
      this.dragonRig.leftWing.rotation.z = flap;
      this.dragonRig.rightWing.rotation.z = -flap;
      this.dragonRig.tail.rotation.y = Math.sin(this.animTime * 4) * 0.25;
      this.dragonRig.jaw.rotation.x = Math.max(0, Math.sin(this.animTime * 2.5)) * 0.16;
    }

    // 6. Projectiles (Hero Web-Bolts & Dragon Fire Orbs)
    for (let i = this.projectiles.length - 1; i >= 0; i -= 1) {
      const pr = this.projectiles[i];
      pr.life -= dt;
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      pr.z += pr.vz * dt;
      pr.mesh.position.set(pr.x, Math.max(0.4, pr.y), pr.z);

      let remove = pr.life <= 0;

      if (!pr.fromBoss) {
        // Hit Dojo training dummies!
        for (const dm of this.dummies) {
          if (Math.hypot(pr.x - dm.x, pr.z - dm.z) < 2.2) {
            dm.wobble = 1;
            this.trainingHits += 1;
            this.recomputeHeroPowerFromUpgrade();
            audioEngine.playHit();
            this.combatRedFlash = Math.max(this.combatRedFlash, 0.72);
            this.spawnHitRing(dm.x, 1.5, dm.z, '#EF4444');
            this.callbacks.onCoinEarned(30, 25);
            if (this.missionStep === 1 && this.trainingHits >= 3) {
              this.missionStep = 2;
              this.callbacks.onEventToast?.('Latihan Selesai (+Power)! Kalahkan 5 Ninja Kota!');
              audioEngine.playReward();
              this.updateMissionBeacon();
              this.showStoryDialog(
                'misi3_start',
                'Cten Amarta',
                'Komandan Sekutu Hero',
                '#38BDF8',
                'Geng Ninja mulai turun ke jalan! Sari aman di Grove Street—Arie & semua hero, ayo kalahkan 5 Ninja!',
                'CA'
              );
            }
            remove = true;
            break;
          }
        }
        // Hit Ninja Enemies!
        if (!remove) {
          for (const nj of this.ninjaEnemies) {
            if (!nj.defeated && nj.rig.root.visible && Math.hypot(pr.x - nj.x, pr.z - nj.z) < 2.2) {
              const dmg = Math.round(this.heroPower * 0.92);
              this.damageNinja(nj, dmg);
              remove = true;
              break;
            }
          }
        }
        // Hit Bos Master Naga Roblox!
        if (!remove && !this.bossDefeated && Math.hypot(pr.x - this.dragonX, pr.z - this.dragonZ) < 6.8) {
          const dmg = Math.round(this.heroPower * 0.95);
          this.damageBossBySkill(dmg, pr.x, Math.max(2.2, pr.y), pr.z);
          remove = true;
        }
      } else {
        // Dragon fireball or Ninja shuriken hitting player
        if (Math.hypot(pr.x - this.px, pr.z - this.pz) < 2.2 && Math.abs(pr.y - (this.py + 1.2)) < 2.4) {
          this.playerHp = Math.max(0, this.playerHp - 18);
          this.combatRedFlash = 1.0;
          this.spawnHitRing(this.px, this.py + 1.3, this.pz, '#DC2626');
          audioEngine.playHit();
          remove = true;
          if (this.playerHp <= 0) {
            this.playerHp = this.playerMaxHp;
            this.px = 0;
            this.pz = 68;
            this.callbacks.onEventToast?.('HP Habis! Kamu pulih di Grove Street!');
          }
        }
      }

      if (remove) {
        this.scene.remove(pr.mesh);
        pr.mesh.geometry.dispose();
        (pr.mesh.material as THREE.Material).dispose();
        this.projectiles.splice(i, 1);
      }
    }

    // 7. Expanding 3D Crimson Combat Hit Rings & Asphalt Impact Debris
    for (let i = this.hitRings.length - 1; i >= 0; i -= 1) {
      const hr = this.hitRings[i];
      hr.life -= dt;
      const frac = 1 - Math.max(0, hr.life / hr.maxLife);
      hr.mesh.scale.setScalar(1 + frac * 4.2);
      (hr.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - frac) * 0.9;
      if (hr.life <= 0) {
        this.scene.remove(hr.mesh);
        hr.mesh.geometry.dispose();
        (hr.mesh.material as THREE.Material).dispose();
        this.hitRings.splice(i, 1);
      }
    }

    for (let i = this.debrisChunks.length - 1; i >= 0; i -= 1) {
      const dc = this.debrisChunks[i];
      dc.life -= dt;
      dc.vy -= 22 * dt;
      dc.mesh.position.x += dc.vx * dt;
      dc.mesh.position.y = Math.max(0.08, dc.mesh.position.y + dc.vy * dt);
      dc.mesh.position.z += dc.vz * dt;
      dc.mesh.rotation.x += dc.rotX * dt;
      dc.mesh.rotation.z += dc.rotZ * dt;
      if (dc.life <= 0) {
        this.scene.remove(dc.mesh);
        this.debrisChunks.splice(i, 1);
      }
    }

    for (let i = this.crackDecals.length - 1; i >= 0; i -= 1) {
      const cd = this.crackDecals[i];
      cd.life -= dt;
      if (cd.life <= 0) {
        this.scene.remove(cd.mesh);
        this.crackDecals.splice(i, 1);
      }
    }

    // 8. Update 3D Hero Signature Skill Effects
    for (let i = this.skillEffects.length - 1; i >= 0; i -= 1) {
      const sk = this.skillEffects[i];
      sk.life -= dt;
      const frac = 1 - Math.max(0, sk.life / sk.maxLife);

      if (sk.kind === 'dome' || sk.kind === 'web_burst') {
        const grow = 1 + frac * 5.2;
        sk.mesh.scale.setScalar(grow);
        sk.mesh.rotation.y += dt * 4.5;
        sk.mesh.traverse((ch) => {
          if (ch instanceof THREE.Mesh && ch.material instanceof THREE.MeshBasicMaterial) {
            ch.material.opacity = (1 - frac) * 0.72;
          }
        });
      } else if (sk.kind === 'beam') {
        const pulse = 1 + Math.sin(this.animTime * 42) * 0.25;
        const fade = Math.max(0.05, 1 - frac);
        sk.mesh.scale.set(pulse * fade, pulse * fade, 1);
      } else if (sk.kind === 'lightning') {
        const flicker = Math.sin(this.animTime * 60) > -0.3 ? 1 : 0.35;
        sk.mesh.scale.set(flicker, 1, flicker);
      } else if (sk.kind === 'spikes') {
        const rise = frac < 0.25 ? frac / 0.25 : 1 - (frac - 0.25) / 0.75;
        sk.mesh.scale.set(1, Math.max(0.08, rise * 1.35), 1);
      } else if (sk.kind === 'mandala') {
        sk.mesh.rotation.z += dt * 6.5;
        const s = 0.8 + Math.sin(frac * Math.PI) * 0.55;
        sk.mesh.scale.setScalar(s);
      } else if (sk.kind === 'boomerang') {
        sk.mesh.rotation.y += dt * 18;
        if (frac < 0.48) {
          sk.x += sk.dirX * (sk.speed || 34) * dt;
          sk.z += sk.dirZ * (sk.speed || 34) * dt;
        } else if (sk.ownerPos) {
          const own = sk.ownerPos();
          const dx = own.x - sk.x;
          const dz = own.z - sk.z;
          const d = Math.hypot(dx, dz);
          if (d > 0.4) {
            sk.x += (dx / d) * 38 * dt;
            sk.y += (own.y + 1.35 - sk.y) * Math.min(1, dt * 8);
            sk.z += (dz / d) * 38 * dt;
          }
          if (frac > 0.55 && d < 1.8) sk.life = 0;
        }
        sk.mesh.position.set(sk.x, sk.y, sk.z);
        for (const nj of this.ninjaEnemies) {
          if (!nj.defeated && nj.rig.root.visible && !sk.hitSet?.has(nj) && Math.hypot(nj.x - sk.x, nj.z - sk.z) < 2.8) {
            sk.hitSet?.add(nj);
            this.damageNinja(nj, sk.dmg);
          }
        }
        if (sk.isPlayer) {
          for (const dm of this.dummies) {
            if (!sk.hitSet?.has(dm) && Math.hypot(dm.x - sk.x, dm.z - sk.z) < 2.6) {
              sk.hitSet?.add(dm);
              dm.wobble = 1;
              this.trainingHits += 1;
              this.spawnHitRing(dm.x, 1.5, dm.z, '#EF4444');
            }
          }
          if (!this.bossDefeated && !sk.hitSet?.has('boss') && Math.hypot(this.dragonX - sk.x, this.dragonZ - sk.z) < 6.4) {
            sk.hitSet?.add('boss');
            this.damageBossBySkill(sk.dmg, sk.x, sk.y, sk.z);
          }
        }
      } else if (sk.kind === 'slash') {
        sk.x += sk.dirX * (sk.speed || 24) * dt;
        sk.z += sk.dirZ * (sk.speed || 24) * dt;
        sk.mesh.position.set(sk.x, sk.y, sk.z);
        sk.mesh.scale.setScalar(1 + frac * 1.8);
        for (const nj of this.ninjaEnemies) {
          if (!nj.defeated && nj.rig.root.visible && !sk.hitSet?.has(nj) && Math.hypot(nj.x - sk.x, nj.z - sk.z) < 3.4) {
            sk.hitSet?.add(nj);
            this.damageNinja(nj, sk.dmg * 0.7);
          }
        }
      }

      if (sk.life <= 0) {
        this.scene.remove(sk.mesh);
        sk.mesh.traverse((ch) => {
          if (ch instanceof THREE.Mesh) {
            ch.geometry.dispose();
            if (Array.isArray(ch.material)) ch.material.forEach((m) => m.dispose());
            else ch.material.dispose();
          }
        });
        this.skillEffects.splice(i, 1);
      }
    }
  }

  private stepSimulation(dt: number) {
    this.animTime += dt;
    if (this.webCooldown > 0) this.webCooldown -= dt;
    if (this.webShotAnimTimer > 0) this.webShotAnimTimer -= dt;
    if (this.meleeCooldown > 0) this.meleeCooldown -= dt;
    if (this.meleeAnimTimer > 0) this.meleeAnimTimer -= dt;
    if (this.skillCooldown > 0) this.skillCooldown = Math.max(0, this.skillCooldown - dt);
    if (this.skillAnimTimer > 0) this.skillAnimTimer = Math.max(0, this.skillAnimTimer - dt);
    if (this.customHeroMixer) this.customHeroMixer.update(dt);
    if (this.customHeroRoot) {
      this.customHeroRoot.visible = this.vehicle === 'foot' || this.vehicle === 'cross';
      this.charRig.root.visible = false;
    }
    if (this.swordSlashTimer > 0 && this.swordSlashMesh) {
      this.swordSlashTimer = Math.max(0, this.swordSlashTimer - dt);
      const progress = 1 - this.swordSlashTimer / 0.82;
      const scale = 0.3 + progress * 1.25;
      this.swordSlashMesh.scale.setScalar(scale);
      this.swordSlashMesh.rotation.z -= dt * 5.5;
      const material = this.swordSlashMesh.material as THREE.MeshBasicMaterial;
      material.opacity = Math.max(0, this.swordSlashTimer / 0.82);
      if (this.swordSlashTimer <= 0) {
        this.playerRoot.remove(this.swordSlashMesh);
        this.swordSlashMesh.geometry.dispose();
        material.dispose();
        this.swordSlashMesh = null;
      }
    }
    if (this.heroSpeedBuffTimer > 0) this.heroSpeedBuffTimer = Math.max(0, this.heroSpeedBuffTimer - dt);
    if (this.combatRedFlash > 0) this.combatRedFlash = Math.max(0, this.combatRedFlash - dt * 2.1);
    if (this.cameraShake > 0) this.cameraShake = Math.max(0, this.cameraShake - dt * 2.4);
    if (this.lastHitTimer > 0) {
      this.lastHitTimer = Math.max(0, this.lastHitTimer - dt);
      if (this.lastHitTimer <= 0) this.lastHitInfo = null;
    }
    if (this.storyDialog && this.storyDialogTimer > 0) {
      this.storyDialogTimer -= dt;
      if (this.storyDialogTimer <= 0) {
        this.storyDialog = null;
      }
    }

    this.stepLivingWorld(dt);

    // ---- FINAL ENDING MOVIE CUTSCENE (Sari + Arie + Hero Allies Victory Celebration!) ----
    if (this.endingMoviePhase === 'playing') {
      this.endingMovieTime += dt;
      this.endingFireworkTimer -= dt;
      this.guideArrow.visible = false;
      this.px = 0;
      this.py = 0;
      this.pz = 66;
      this.yaw = Math.PI;
      this.wifeX = -1.7;
      this.wifeZ = 66;
      this.wifeYaw = Math.PI;

      this.playerRoot.position.set(this.px, this.py, this.pz);
      this.playerRoot.rotation.y = this.yaw;
      animateCharacterRig(this.charRig, this.endingMovieTime < 4.5 ? 'Victory' : 'Dance', this.animTime, dt);
      if (this.wifeRig) {
        this.wifeRig.root.position.set(this.wifeX, 0, this.wifeZ);
        this.wifeRig.root.rotation.y = this.wifeYaw;
        animateCharacterRig(this.wifeRig, this.endingMovieTime < 6 ? 'Dance' : 'Victory', this.animTime + 0.5, dt);
      }

      this.heroAllies.forEach((ally, idx) => {
        const ax = (idx - 1.5) * 3.2;
        const az = 61.5;
        ally.rig.root.position.set(ax, 0, az);
        ally.rig.root.rotation.y = Math.atan2(-ax, 66 - az);
        animateCharacterRig(ally.rig, 'Victory', this.animTime + idx * 0.6, dt);
      });

      if (this.endingFireworkTimer <= 0) {
        this.endingFireworkTimer = 0.65;
        const fwCols = ['#FACC15', '#38BDF8', '#EC4899', '#22C55E', '#EF4444'];
        const col = fwCols[Math.floor(Math.random() * fwCols.length)];
        this.spawnHitRing(
          (Math.random() - 0.5) * 14,
          6 + Math.random() * 6,
          63 + (Math.random() - 0.5) * 8,
          col
        );
      }

      if (this.endingMovieTime >= 4 && !this.spokenEndingBeats.has(2)) {
        this.spokenEndingBeats.add(2);
        this.endingMovieCaption =
          'Arie (Spiderme): "Dari anak Geng Arie sampai jadi pahlawan kota—ini semua untukmu Sari & warga Kota 3D!"';
        audioEngine.speakDubbingId(
          'Dari anak Geng Arie sampai jadi pahlawan kota, ini semua untukmu Sari dan warga Kota 3D!'
        );
      } else if (this.endingMovieTime >= 8 && !this.spokenEndingBeats.has(3)) {
        this.spokenEndingBeats.add(3);
        this.endingMovieCaption =
          'TAMAT • Semua Misi Selesai! Kini 29 Hero bebas menjelajahi Kota 3D tanpa batas!';
        audioEngine.speakDubbingId('Tamat! Semua misi selesai, selamat menjelajah bebas bersama 29 pahlawan!');
      }

      const camAng = this.endingMovieTime * 0.42;
      this.camera.position.set(Math.sin(camAng) * 9.2, 3.6 + Math.sin(camAng * 0.7) * 0.6, 65 + Math.cos(camAng) * 9.2);
      this.camera.lookAt(-0.7, 1.55, 65);

      if (this.endingMovieTime >= 12.2) {
        this.skipEndingMovie();
      } else {
        this.hudThrottle += dt;
        if (this.hudThrottle >= 0.08) {
          this.hudThrottle = 0;
          this.emitHud();
        }
      }
      return;
    }

    // ---- OPENING STORE CUTSCENE: FICTOR GENG ARIE -> SPIDERME -> SKY DROP & ASPHALT CRACK! ----
    if (this.cutscenePhase !== 'done') {
      this.cutsceneTime += dt;
      this.guideArrow.visible = false;
      if (this.cutsceneTime < 2.8) {
        this.cutscenePhase = 'walk_buy';
        this.emitCutsceneVoice('walk_buy', 'Fictor Geng Arie jalan sore di depan Store bareng istrinya Sari, beli Burger & Cola!');
        const frac = this.cutsceneTime / 2.8;
        this.px = frac * 5.6;
        this.pz = 69 - frac * 5.4;
        this.py = 0;
        this.yaw = Math.atan2(5.6, -5.4);
        this.cutsceneBurger.visible = false;
        this.cutsceneCola.visible = false;
        this.spiderBug.visible = false;
        this.dizzyStars.visible = false;
        this.vomitPuffs.forEach((p) => (p.visible = false));
        animateCharacterRig(this.charRig, 'Run', this.animTime, dt);
        this.camera.position.set(this.px - 2.6, 3.3, this.pz + 6.4);
        this.camera.lookAt(this.px + 1.5, 1.4, this.pz - 1.2);
      } else if (this.cutsceneTime < 5.2) {
        this.cutscenePhase = 'eat_drink';
        this.emitCutsceneVoice('eat_drink', 'Mmm, enak banget burgernya! Seger banget Colanya!');
        this.px = 5.6;
        this.pz = 63.6;
        this.yaw = 0.28;
        const fwdX = Math.sin(this.yaw);
        const fwdZ = Math.cos(this.yaw);
        const rightX = Math.cos(this.yaw);
        const rightZ = -Math.sin(this.yaw);
        const bob = Math.sin(this.animTime * 9) * 0.08;
        this.cutsceneBurger.visible = true;
        this.cutsceneBurger.position.set(
          this.px + fwdX * 0.48 + rightX * 0.28,
          1.42 + bob,
          this.pz + fwdZ * 0.48 + rightZ * 0.28
        );
        this.cutsceneBurger.rotation.y = this.animTime * 1.4;
        this.cutsceneCola.visible = true;
        this.cutsceneCola.position.set(
          this.px + fwdX * 0.46 - rightX * 0.28,
          1.35 - bob,
          this.pz + fwdZ * 0.46 - rightZ * 0.28
        );
        this.spiderBug.visible = false;
        animateCharacterRig(this.charRig, 'Eat', this.animTime, dt);
        this.camera.position.set(this.px + 1.35, 2.2, this.pz + 3.4);
        this.camera.lookAt(this.px, 1.42, this.pz);
      } else if (this.cutsceneTime < 7.4) {
        this.cutscenePhase = 'spider_burger';
        this.emitCutsceneVoice('spider_burger', 'EH?! Ada laba-laba di dalam burger?! Gluk... ketelen!');
        this.yaw = 0.28;
        const fwdX = Math.sin(this.yaw);
        const fwdZ = Math.cos(this.yaw);
        const rightX = Math.cos(this.yaw);
        const rightZ = -Math.sin(this.yaw);
        const sub = Math.min(1, (this.cutsceneTime - 5.2) / 1.8);
        const burgerX = this.px + fwdX * 0.48 + rightX * 0.26;
        const burgerZ = this.pz + fwdZ * 0.48 + rightZ * 0.26;
        this.cutsceneBurger.visible = sub < 0.85;
        this.cutsceneBurger.position.set(burgerX, 1.42, burgerZ);
        this.cutsceneCola.visible = true;
        this.cutsceneCola.position.set(
          this.px + fwdX * 0.46 - rightX * 0.28,
          1.34,
          this.pz + fwdZ * 0.46 - rightZ * 0.28
        );
        this.spiderBug.visible = sub < 0.92;
        this.spiderBug.scale.setScalar(0.95);
        const mouthX = this.px + fwdX * 0.18;
        const mouthZ = this.pz + fwdZ * 0.18;
        const hopY = 1.56 + Math.sin(sub * Math.PI) * 0.65;
        this.spiderBug.position.set(
          burgerX + (mouthX - burgerX) * sub,
          hopY,
          burgerZ + (mouthZ - burgerZ) * sub
        );
        this.spiderBug.rotation.y = this.animTime * 12;
        animateCharacterRig(this.charRig, 'Cough', this.animTime, dt);
        this.camera.position.set(this.px + 0.85, 1.98, this.pz + 2.6);
        this.camera.lookAt(this.px, 1.52, this.pz + 0.1);
      } else if (this.cutsceneTime < 9.2) {
        this.cutscenePhase = 'vomit_faint';
        this.emitCutsceneVoice('vomit_a', 'Huek! Uhuk! Perutku bergejolak!');
        this.cutsceneBurger.visible = false;
        this.cutsceneCola.visible = false;
        this.spiderBug.visible = false;
        animateCharacterRig(this.charRig, 'Vomit', this.animTime, dt);
        this.vomitPuffs.forEach((p, idx) => {
          p.visible = true;
          const phase = ((this.animTime * 3.2 + idx * 0.16) % 1);
          p.position.set(
            this.px + Math.sin(this.yaw) * (0.4 + phase * 1.6) + (idx - 3.5) * 0.06,
            1.28 - phase * 0.95 + Math.sin(phase * Math.PI) * 0.18,
            this.pz + Math.cos(this.yaw) * (0.4 + phase * 1.6)
          );
          p.scale.setScalar(0.5 + phase * 0.85);
        });
        this.combatRedFlash = Math.max(this.combatRedFlash, 0.25 + Math.sin(this.animTime * 8) * 0.1);
        this.camera.position.set(this.px + 2.3, 1.85, this.pz + 2.8);
        this.camera.lookAt(this.px, 1.15, this.pz);
      } else if (this.cutsceneTime < 11.2) {
        this.cutscenePhase = 'vomit_faint';
        this.emitCutsceneVoice('faint_b', 'BRUK... pingsan! Kekuatan spider menyatu dengan Geng Arie!');
        this.vomitPuffs.forEach((p) => (p.visible = false));
        animateCharacterRig(this.charRig, 'Faint', this.animTime, dt);
        this.dizzyStars.visible = true;
        this.dizzyStars.position.set(this.px, 1.25, this.pz);
        this.dizzyStars.rotation.y = this.animTime * 5.2;
        this.camera.position.set(this.px + Math.sin(this.cutsceneTime * 1.2) * 3.6, 2.5, this.pz + 3.4);
        this.camera.lookAt(this.px, 0.45, this.pz);
      } else if (this.cutsceneTime < 13.5) {
        this.cutscenePhase = 'wake_up';
        this.dizzyStars.visible = false;
        if (!this.isSpiderMode) {
          this.applyCharacterSkin('spider', 'spider_default');
          this.combatRedFlash = Math.max(this.combatRedFlash, 0.6);
          this.spawnHitRing(this.px, 1.3, this.pz, '#EF4444');
        }
        this.emitCutsceneVoice('wake_up', 'WOOOW! Fictor langsung berubah jadi Spiderme Merah-Biru!');
        this.transformAura.visible = true;
        this.transformAura.position.set(this.px, 1.35, this.pz);
        this.transformAura.rotation.y = this.animTime * 4;
        this.transformAura.scale.setScalar(0.8 + Math.sin(this.animTime * 9) * 0.22);
        this.yaw = 0.35;
        animateCharacterRig(this.charRig, 'WebShot', this.animTime, dt);
        this.camera.position.set(this.px + Math.sin(this.cutsceneTime * 1.1) * 4.4, 2.75, this.pz + 4.4);
        this.camera.lookAt(this.px, 1.45, this.pz);
      } else if (this.cutsceneTime < 15.1) {
        // ACT 6A: SPIDERME LAUNCHES HIGH & PLUMMETS TOWARD GROVE ASPHALT!
        this.cutscenePhase = 'hero_drop';
        this.transformAura.visible = false;
        this.px = 0;
        this.pz = 66;
        const dropFrac = Math.min(1, (this.cutsceneTime - 13.5) / 1.6);
        this.py = Math.max(0.05, 24 * (1 - dropFrac * dropFrac));
        this.yaw = Math.PI;
        this.emitCutsceneVoice('hero_drop', 'WUUUSH!! Spiderme melesat jatuh dari atas gedung!');
        animateCharacterRig(this.charRig, 'HeroDrop', this.animTime, dt);
        this.camera.position.set(this.px + 4.5, Math.max(2.6, this.py + 2.4), this.pz + 7.2);
        this.camera.lookAt(this.px, this.py + 1.1, this.pz);
      } else if (this.cutsceneTime < 17.5) {
        // ACT 6B: BRAK! SUPERHERO LANDING SMASH CRACKING THE ASPHALT!
        this.cutscenePhase = 'hero_slam';
        this.px = 0;
        this.py = 0;
        this.pz = 66;
        this.yaw = Math.PI;
        this.emitCutsceneVoice('hero_slam', 'BRAK!! Hantaman Spiderme meretakkan aspal kota!');
        animateCharacterRig(this.charRig, 'HeroSlam', this.animTime, dt);
        const shakeX = (Math.random() - 0.5) * this.cameraShake * 0.9;
        const shakeY = (Math.random() - 0.5) * this.cameraShake * 0.9;
        this.camera.position.set(this.px + 3.2 + shakeX, 2.2 + shakeY, this.pz + 5.2);
        this.camera.lookAt(this.px, 0.9, this.pz);
      } else {
        this.skipCutscene();
      }
      this.playerRoot.position.set(this.px, this.py, this.pz);
      this.playerRoot.rotation.y = this.yaw;
      this.hudThrottle += dt;
      if (this.hudThrottle >= 0.08) {
        this.hudThrottle = 0;
        this.emitHud();
      }
      return;
    }

    // ---- NORMAL PLAYABLE OPEN WORLD CONTROLS ----
    let gas = this.virtualInput.throttle;
    let steer = this.virtualInput.steer;
    let moveX = this.virtualInput.moveX;
    let moveZ = this.virtualInput.moveZ;
    let pitchCmd = this.virtualInput.pitchCmd;
    let sprint = this.virtualInput.sprint;
    if (this.keys.has('shift')) sprint = 1;

    if (this.keys.has('w') || this.keys.has('arrowup')) {
      gas += 1;
      moveZ -= 1;
    }
    if (this.keys.has('s') || this.keys.has('arrowdown')) {
      gas -= 1;
      moveZ += 1;
    }
    if (this.keys.has('a') || this.keys.has('arrowleft')) {
      steer -= 1;
      moveX -= 1;
    }
    if (this.keys.has('d') || this.keys.has('arrowright')) {
      steer += 1;
      moveX += 1;
    }
    if (this.keys.has('q')) pitchCmd -= 1;
    if (this.keys.has('r')) pitchCmd += 1;

    gas = Math.max(-1, Math.min(1, gas));
    steer = Math.max(-1, Math.min(1, steer));
    moveX = Math.max(-1, Math.min(1, moveX));
    moveZ = Math.max(-1, Math.min(1, moveZ));

    let action: 'idle' | 'run' | 'jump' | 'dance' | 'drive' = 'idle';

    if (this.vehicle === 'foot') {
      if (this.isSkySwinging) {
        // ---- MECHANIC 1: PER-HERO UNIQUE FLIGHT / TRAVERSAL ----
        const flight = HERO_FLIGHT_SKILLS[this.activeCharId];
        this.skySwingTimer += dt;
        this.flightFxTimer += dt;
        const swingFrac = Math.min(1, this.skySwingTimer / Math.max(0.5, this.skySwingDuration));
        this.yaw -= moveX * 2.0 * dt;
        const dirX = Math.sin(this.yaw);
        const dirZ = Math.cos(this.yaw);

        let flightHorizSpd = flight.horizSpeed;
        let targetVy = 0;
        if (flight.style === 'web_swing') {
          flightHorizSpd = 24 + Math.sin(swingFrac * Math.PI) * 10;
          targetVy = -4 + swingFrac * 18;
        } else if (flight.style === 'jet_thruster' || flight.style === 'photon_flight') {
          // Supersonic jet or Photon flight: smooth sustained cruise + climb when pressing forward/up
          flightHorizSpd = flight.horizSpeed + Math.sin(swingFrac * Math.PI) * 7;
          targetVy = moveZ < -0.1 ? 11.0 : moveZ > 0.1 ? -5.5 : 3.6 - swingFrac * 1.8;
        } else if (flight.style === 'wing_flight') {
          // Flapping Falcon / Wasp wings flight
          flightHorizSpd = flight.horizSpeed + Math.sin(swingFrac * Math.PI) * 6;
          targetVy = 5.4 + Math.sin(this.animTime * 11) * 1.8 - swingFrac * 4.5;
        } else if (flight.style === 'cosmic_surf') {
          // Silver Surfer high-speed cosmic board glide
          flightHorizSpd = 36 + Math.sin(swingFrac * Math.PI) * 6;
          targetVy = moveZ < -0.1 ? 9.5 : 2.2 + Math.sin(this.animTime * 5) * 1.2;
        } else if (flight.style === 'thunder_flight') {
          // Thoor hammer pull flight: strong soaring arc + sky climb
          flightHorizSpd = 29 + Math.sin(swingFrac * Math.PI) * 8;
          targetVy = 7.5 - swingFrac * 6.5;
        } else if (flight.style === 'mystic_levitate') {
          // Mystic cloak / chaos / vision levitation: steady floating glide
          flightHorizSpd = flight.horizSpeed;
          targetVy = Math.sin(this.animTime * 4) * 1.6 + (moveZ < -0.1 ? 5.5 : 1.4);
        } else if (flight.style === 'titan_leap') {
          // Colossal parabolic jump arc -> auto-slams ground!
          flightHorizSpd = flight.horizSpeed;
          targetVy = flight.launchVy * (1 - swingFrac * 1.85);
        } else if (flight.style === 'symbiote_wings') {
          flightHorizSpd = 27 + Math.sin(swingFrac * Math.PI) * 6;
          targetVy = 6.2 - swingFrac * 9.5;
        } else if (flight.style === 'shield_glide') {
          flightHorizSpd = flight.horizSpeed + Math.sin(swingFrac * Math.PI) * 5;
          targetVy = 3.2 - swingFrac * 5.2;
        } else if (flight.style === 'kinetic_pounce' || flight.style === 'size_vault') {
          flightHorizSpd = flight.horizSpeed;
          targetVy = 7.5 - swingFrac * 12.0;
        } else if (flight.style === 'cable_zip') {
          flightHorizSpd = flight.horizSpeed + 2;
          targetVy = 5.0 - swingFrac * 9.0;
        } else {
          // Parkour super vault / teleport flip
          flightHorizSpd = flight.horizSpeed;
          targetVy = 8.2 - swingFrac * 14.5;
        }

        const nextPos = this.resolveBuildingCollision(
          this.px + dirX * flightHorizSpd * dt,
          this.pz + dirZ * flightHorizSpd * dt,
          0.7
        );
        this.px = nextPos.x;
        this.pz = nextPos.z;
        this.vy += (targetVy - this.vy) * Math.min(1, dt * 8);
        this.py = Math.max(1.2, this.py + this.vy * dt);
        this.glideVx = dirX * flightHorizSpd;
        this.glideVz = dirZ * flightHorizSpd;
        this.speed = flightHorizSpd;
        this.grounded = false;
        action = 'jump';

        // Periodic per-hero mid-air VFX trail (NO spider web for non-spider heroes!)
        if (this.flightFxTimer >= 0.16) {
          this.flightFxTimer = 0;
          if (flight.style === 'jet_thruster') {
            this.spawnHitRing(this.px - dirX * 0.9, this.py + 0.55, this.pz - dirZ * 0.9, '#38BDF8');
            this.spawnHitRing(this.px - dirX * 1.4, this.py + 0.45, this.pz - dirZ * 1.4, '#F97316');
          } else if (flight.style === 'thunder_flight') {
            this.spawnHitRing(this.px + dirX * 0.6, this.py + 1.1, this.pz + dirZ * 0.6, '#60A5FA');
          } else if (flight.style === 'mystic_levitate') {
            this.spawnHitRing(this.px, this.py + 0.2, this.pz, '#F59E0B');
          } else if (flight.style !== 'web_swing') {
            this.spawnHitRing(this.px - dirX * 0.5, this.py + 0.65, this.pz - dirZ * 0.5, flight.colorHex);
          }
        }

        if (flight.style === 'web_swing') {
          const startV = new THREE.Vector3(this.px, this.py + 1.5, this.pz);
          const endV = new THREE.Vector3(this.skySwingAnchor.x, this.skySwingAnchor.y, this.skySwingAnchor.z);
          const ropeLen = Math.max(0.5, startV.distanceTo(endV));
          this.webRope.visible = true;
          this.webRope.position.copy(startV).add(endV).multiplyScalar(0.5);
          this.webRope.lookAt(endV);
          this.webRope.scale.set(1, 1, ropeLen);
        } else {
          this.webRope.visible = false;
        }

        if (this.skySwingTimer >= this.skySwingDuration) {
          this.isSkySwinging = false;
          this.webRope.visible = false;
          if (flight.style === 'web_swing') {
            this.vy = Math.max(this.vy, 7.5);
          }
        }
      } else if (this.isLampZipping) {
        // ---- MECHANIC 2: TALL LAMP GRAPPLE/BOOST ZIP ----
        this.lampZipTimer += dt;
        const dx = this.lampAnchorTarget.x - this.px;
        const dy = this.lampAnchorTarget.y - this.py;
        const dz = this.lampAnchorTarget.z - this.pz;
        const dist = Math.hypot(dx, dy, dz);
        const zipSpeed = 34;
        if (dist > 1.35) {
          this.px += (dx / dist) * zipSpeed * dt;
          this.py += (dy / dist) * zipSpeed * dt;
          this.pz += (dz / dist) * zipSpeed * dt;
          if (Math.hypot(dx, dz) > 0.2) this.yaw = Math.atan2(dx, dz);
        }
        this.speed = zipSpeed;
        this.grounded = false;
        action = 'jump';

        if (dist <= 1.35 || this.lampZipTimer > 2.4) {
          this.isLampZipping = false;
          this.webRope.visible = false;
          this.px = this.lampAnchorTarget.x;
          this.py = this.lampAnchorTarget.y;
          this.pz = this.lampAnchorTarget.z;
          this.vy = 0;
          this.grounded = true;
          this.perchedLamp = { ...this.lampAnchorTarget };
          this.checkPatrolMissionDone();
          const fMeta = HERO_FLIGHT_SKILLS[this.activeCharId];
          this.callbacks.onEventToast?.(`Di atas Lampu! Tekan ${fMeta.shortLabel} untuk meluncur!`);
        }
      } else {
        this.webRope.visible = false;
        const mag = Math.hypot(moveX, moveZ);
        if (mag > 0.12) {
          this.danceTimer = 0;
          const baseFoot = this.isVenomMode ? 15.8 : this.isSpiderMode ? 14.8 : 12.2;
          const speedFoot = (baseFoot + (this.heroSpeedBuffTimer > 0 ? 4.8 : 0)) * (sprint > 0 ? 1.55 : 1);
          const sin = Math.sin(this.cameraYawOffset);
          const cos = Math.cos(this.cameraYawOffset);
          const wx = (moveX * cos + moveZ * sin) / mag;
          const wz = (-moveX * sin + moveZ * cos) / mag;
          const next = this.resolveBuildingCollision(this.px + wx * speedFoot * dt, this.pz + wz * speedFoot * dt, 0.7);
          this.px = next.x;
          this.pz = next.z;
          this.glideVx = 0;
          this.glideVz = 0;
          const targetYaw = Math.atan2(wx, wz);
          let diff = targetYaw - this.yaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          this.yaw += diff * Math.min(1, dt * 12);
          this.speed = speedFoot;
          action = this.grounded ? 'run' : 'jump';
          this.footstepTimer += dt;
          if (this.grounded && this.footstepTimer >= 0.22) {
            this.footstepTimer = 0;
            audioEngine.playFootstep(this.px < -95 ? 'wood' : 'asphalt', 0.65);
          }
        } else if (!this.grounded && (Math.abs(this.glideVx) > 0.5 || Math.abs(this.glideVz) > 0.5)) {
          // Preserve smooth air momentum after releasing flight skill
          const next = this.resolveBuildingCollision(this.px + this.glideVx * dt, this.pz + this.glideVz * dt, 0.7);
          this.px = next.x;
          this.pz = next.z;
          this.glideVx *= Math.pow(0.45, dt);
          this.glideVz *= Math.pow(0.45, dt);
          this.speed = Math.hypot(this.glideVx, this.glideVz);
          action = 'jump';
        } else {
          this.speed = 0;
          action = this.danceTimer > 0 ? 'dance' : this.grounded ? 'idle' : 'jump';
        }

        if (this.perchedLamp && Math.hypot(this.px - this.perchedLamp.x, this.pz - this.perchedLamp.z) > 1.55) {
          this.perchedLamp = null;
          this.grounded = false;
        }

        const groundY = this.perchedLamp ? this.perchedLamp.y : this.sampleSurfaceHeight(this.px, this.pz);
        const impactVy = this.vy;
        this.vy -= 26 * dt;
        this.py += this.vy * dt;
        if (this.py <= groundY) {
          if (!this.grounded && (impactVy < -17.5 || this.flightSlamOnLand) && !this.perchedLamp && groundY >= -0.05) {
            const slamScale = this.flightSlamOnLand ? 1.55 : 1.1;
            this.spawnAsphaltCrackImpact(this.px, this.pz, slamScale);
            audioEngine.playAsphaltSlam(Math.min(1.45, Math.max(1.0, Math.abs(impactVy) / 20)));
            this.cameraShake = this.flightSlamOnLand ? 0.75 : 0.55;
            if (this.flightSlamOnLand) {
              this.spawnHitRing(this.px, groundY + 0.3, this.pz, '#22C55E');
              this.applySkillAoE(this.px, this.pz, 10.5, Math.round(this.heroPower * 1.25), true, 'push');
              this.flightSlamOnLand = false;
            }
          }
          this.py = groundY;
          this.vy = 0;
          this.grounded = true;
          this.glideVx = 0;
          this.glideVz = 0;
        }
      }

      if (this.danceTimer > 0) this.danceTimer -= dt;
      const activeFlightStyle = HERO_FLIGHT_SKILLS[this.activeCharId].style;
      const flightClip =
        activeFlightStyle === 'web_swing'
          ? 'WebSwing'
          : activeFlightStyle === 'jet_thruster' ||
              activeFlightStyle === 'symbiote_wings' ||
              activeFlightStyle === 'wing_flight' ||
              activeFlightStyle === 'photon_flight'
            ? 'JetFly'
            : activeFlightStyle === 'thunder_flight'
              ? 'HammerFly'
              : activeFlightStyle === 'mystic_levitate' || activeFlightStyle === 'cosmic_surf'
                ? 'Levitate'
                : activeFlightStyle === 'titan_leap' || activeFlightStyle === 'size_vault'
                  ? 'TitanLeap'
                  : activeFlightStyle === 'shield_glide'
                    ? 'ShieldGlide'
                    : activeFlightStyle === 'cable_zip'
                      ? 'LampZip'
                      : activeFlightStyle === 'kinetic_pounce'
                        ? 'NarutoRun'
                        : this.skySwingTimer < 0.6
                          ? 'Roll'
                          : 'Jump';
      const footClip =
        this.skillAnimTimer > 0
          ? this.skillAnimClip
          : this.meleeAnimTimer > 0
            ? this.meleeComboStep === 0
              ? 'MeleePunch1'
              : this.meleeComboStep === 1
                ? 'MeleePunch2'
                : 'MeleeKick'
            : this.webShotAnimTimer > 0
              ? 'WebShot'
              : this.isLampZipping
                ? activeFlightStyle === 'jet_thruster' ||
                  activeFlightStyle === 'symbiote_wings' ||
                  activeFlightStyle === 'wing_flight' ||
                  activeFlightStyle === 'photon_flight'
                  ? 'JetFly'
                  : activeFlightStyle === 'thunder_flight'
                    ? 'HammerFly'
                    : activeFlightStyle === 'mystic_levitate' || activeFlightStyle === 'cosmic_surf'
                      ? 'Levitate'
                      : 'LampZip'
                : this.isSkySwinging
                  ? flightClip
                  : this.perchedLamp !== null
                    ? 'Perch'
                    : action === 'jump'
                      ? this.vy < -14 ? 'HeroDrop' : 'Jump'
                      : action === 'dance'
                        ? 'Dance'
                        : action === 'run'
                          ? this.isSpiderMode ? 'NarutoRun' : 'Run'
                          : 'Idle';
      animateCharacterRig(this.charRig, footClip, this.animTime, dt);

      // Anchor 3D webRope ONLY when the active hero uses web/symbiote tether!
      const showRope =
        (this.isSkySwinging && activeFlightStyle === 'web_swing') ||
        (this.isLampZipping && (this.activeCharId === 'spider' || this.activeCharId === 'venom'));
      if (showRope) {
        this.playerRoot.position.set(this.px, this.py, this.pz);
        this.playerRoot.rotation.set(0, this.yaw, 0);
        this.playerRoot.updateMatrixWorld(true);
        _v1.set(0, -0.52, 0);
        this.charRig.rightArm.localToWorld(_v1);
        const targetAnchor = this.isSkySwinging ? this.skySwingAnchor : this.lampAnchorTarget;
        _v2.set(targetAnchor.x, targetAnchor.y, targetAnchor.z);
        const ropeLen = Math.max(0.5, _v1.distanceTo(_v2));
        this.webRope.visible = true;
        this.webRope.position.copy(_v1).add(_v2).multiplyScalar(0.5);
        this.webRope.lookAt(_v2);
        this.webRope.scale.set(1, 1, ropeLen);
      } else if (this.isSkySwinging || this.isLampZipping) {
        this.webRope.visible = false;
      }
    } else if (this.vehicle === 'car' || this.vehicle === 'cross') {
      action = 'drive';
      const maxSpd = this.vehicle === 'car' ? 38 : 30;
      const accel = this.vehicle === 'car' ? 26 : 24;
      if (gas > 0) this.speed = Math.min(maxSpd, this.speed + accel * dt);
      else if (gas < 0) this.speed = Math.max(-14, this.speed - 28 * dt);
      else this.speed *= Math.pow(0.28, dt);

      const turnRate = this.vehicle === 'car' ? 2.1 : 2.5;
      const dirSign = this.speed >= -0.2 ? 1 : -1;
      if (Math.abs(this.speed) > 0.4) {
        this.yaw -= steer * turnRate * dirSign * dt * Math.min(1, Math.abs(this.speed) / 8);
      }

      const nx = this.px + Math.sin(this.yaw) * this.speed * dt;
      const nz = this.pz + Math.cos(this.yaw) * this.speed * dt;
      const resolved = this.resolveBuildingCollision(nx, nz, this.vehicle === 'car' ? 1.45 : 0.9);
      this.px = resolved.x;
      this.pz = resolved.z;

      const groundY = this.sampleSurfaceHeight(this.px, this.pz);
      if (groundY > 2.1 && Math.abs(this.speed) > 15 && this.grounded) {
        this.vy = 11.5;
        this.grounded = false;
        audioEngine.playSpring();
      }
      this.vy -= 28 * dt;
      this.py += this.vy * dt;
      if (this.py <= groundY) {
        this.py = groundY;
        this.vy = 0;
        this.grounded = true;
      }

      this.roll += (steer * (this.vehicle === 'cross' ? -0.26 : -0.08) - this.roll) * Math.min(1, dt * 8);
      this.pitch += (0 - this.pitch) * Math.min(1, dt * 10);

      this.wheelSpin += this.speed * dt * 1.9;
      if (this.vehicle === 'car') {
        this.carRig.wheels.forEach((w) => (w.rotation.x = this.wheelSpin));
      } else {
        this.crossRig.frontWheel.rotation.x = this.wheelSpin;
        this.crossRig.rearWheel.rotation.x = this.wheelSpin;
        animateCharacterRig(this.charRig, 'Ride', this.animTime, dt);
      }

      audioEngine.updateVehicleEngine(
        this.vehicle,
        gas > 0 ? gas : 0,
        Math.min(1.2, Math.abs(this.speed) / maxSpd),
        !this.grounded,
        false
      );
    } else if (this.vehicle === 'plane') {
      action = 'drive';
      if (gas > 0) this.speed = Math.min(54, this.speed + 26 * dt);
      else if (gas < 0) this.speed = Math.max(0, this.speed - 24 * dt);
      else this.speed *= Math.pow(0.75, dt);

      this.yaw -= steer * 1.45 * dt;
      const climbCmd = pitchCmd !== 0 ? pitchCmd : this.speed > 18 ? 0.12 : 0;
      const desiredPitch = Math.max(-0.45, Math.min(0.45, -climbCmd * 0.4));
      this.pitch += (desiredPitch - this.pitch) * Math.min(1, dt * 5);
      this.roll += (steer * -0.42 - this.roll) * Math.min(1, dt * 6);

      this.px += Math.sin(this.yaw) * this.speed * dt;
      this.pz += Math.cos(this.yaw) * this.speed * dt;
      if (this.speed > 14 || pitchCmd > 0) this.py += climbCmd * 16 * dt;
      else this.py -= 10 * dt;
      this.px = Math.max(-440, Math.min(440, this.px));
      this.pz = Math.max(-420, Math.min(420, this.pz));
      this.py = Math.max(0, Math.min(145, this.py));
      this.grounded = this.py <= 0.15;

      this.planeRig.propeller.rotation.z += dt * (10 + this.speed * 0.8);
      audioEngine.updateVehicleEngine('plane', gas > 0 ? gas : 0, Math.min(1.2, this.speed / 48), !this.grounded, false);
    }

    // Apply local player transform
    this.playerRoot.position.set(this.px, this.py, this.pz);
    this.checkpointSaveTimer += dt;
    if (this.checkpointSaveTimer >= 5) {
      this.checkpointSaveTimer = 0;
      this.persistWorldCheckpoint();
    }
    this.playerRoot.rotation.order = 'YXZ';
    this.playerRoot.rotation.y = this.yaw;
    this.playerRoot.rotation.x = this.pitch;
    this.playerRoot.rotation.z = this.roll;

    // Update bouncing Roblox 3D guide arrow pointing toward current mission target!
    const meta = this.getMissionMeta();
    if (meta.target && this.vehicle !== 'plane') {
      this.guideArrow.visible = true;
      this.guideArrow.position.set(0, 3.15 + Math.sin(this.animTime * 5) * 0.22, 0);
      const worldArrowPos = new THREE.Vector3(this.px, this.py + 3.15, this.pz);
      const dx = meta.target.x - worldArrowPos.x;
      const dz = meta.target.z - worldArrowPos.z;
      const worldYaw = Math.atan2(dx, dz);
      this.guideArrow.rotation.set(0, worldYaw - this.yaw, 0);
    } else {
      this.guideArrow.visible = false;
    }

    if (this.localEmojiTimer > 0) {
      this.localEmojiTimer -= dt;
      if (this.localEmojiSprite) {
        this.localEmojiSprite.position.y = (this.vehicle === 'plane' ? 4.4 : 3.2) + Math.sin(this.animTime * 8) * 0.12;
      }
      if (this.localEmojiTimer <= 0) {
        this.activeEmote = '';
        if (this.localEmojiSprite) {
          this.localEmojiSprite.parent?.remove(this.localEmojiSprite);
          this.localEmojiSprite.material.map?.dispose();
          this.localEmojiSprite.material.dispose();
          this.localEmojiSprite = null;
        }
      }
    }

    for (const c of this.coins) {
      if (c.collected) continue;
      c.mesh.rotation.y += dt * 3.0;
      const pickRadius = this.vehicle === 'plane' ? 8.5 : 3.0;
      if (Math.hypot(this.px - c.x, this.py + 1.2 - c.y, this.pz - c.z) < pickRadius) {
        c.collected = true;
        c.mesh.visible = false;
        this.coinsCollected += 1;
        audioEngine.playCoin();
        this.callbacks.onCoinEarned(25, 18);
      }
    }

    for (const pv of this.peers.values()) {
      const k = Math.min(1, dt * 10);
      pv.group.position.x += (pv.targetX - pv.group.position.x) * k;
      pv.group.position.y += (pv.targetY - pv.group.position.y) * k;
      pv.group.position.z += (pv.targetZ - pv.group.position.z) * k;
      pv.group.rotation.y += (pv.targetYaw - pv.group.rotation.y) * k;
      if (pv.state.vehicle === 'foot') {
        const clip =
          pv.state.action === 'dance' ? 'Dance' : pv.state.action === 'jump' ? 'Jump' : pv.state.action === 'run' ? 'Run' : 'Idle';
        animateCharacterRig(pv.charRig, clip, this.animTime, dt);
      } else if (pv.state.vehicle === 'cross') {
        animateCharacterRig(pv.charRig, 'Ride', this.animTime, dt);
      } else if (pv.state.vehicle === 'plane') {
        pv.planeRig.propeller.rotation.z += dt * 28;
      }
    }

    const camDist = this.vehicle === 'plane' ? 18 : this.vehicle === 'car' ? 12.5 : this.vehicle === 'cross' ? 9.5 : 7.8;
    const camH = this.vehicle === 'plane' ? 7.2 : this.vehicle === 'car' ? 5.2 : 4.2;
    const orbitYaw = this.vehicle === 'foot' ? this.cameraYawOffset : this.yaw + Math.PI;
    const targetCamX = this.px + Math.sin(orbitYaw) * camDist;
    const targetCamZ = this.pz + Math.cos(orbitYaw) * camDist;
    const targetCamY = Math.max(1.8, this.py + camH);

    const damp = Math.min(1, dt * 8);
    this.camera.position.x += (targetCamX - this.camera.position.x) * damp + (Math.random() - 0.5) * this.cameraShake * 0.45;
    this.camera.position.y += (targetCamY - this.camera.position.y) * damp + (Math.random() - 0.5) * this.cameraShake * 0.45;
    this.camera.position.z += (targetCamZ - this.camera.position.z) * damp;
    this.camera.lookAt(this.px, this.py + 1.8, this.pz);

    if (this.oceanMat) {
      this.oceanMat.opacity = 0.88 + Math.sin(this.animTime * 2) * 0.04;
    }

    this.netSyncTimer += dt;
    if (this.netSyncTimer >= 0.1) {
      this.netSyncTimer = 0;
      this.callbacks.onBroadcastState({
        x: Number(this.px.toFixed(2)),
        y: Number(this.py.toFixed(2)),
        z: Number(this.pz.toFixed(2)),
        yaw: Number(this.yaw.toFixed(3)),
        vehicle: this.vehicle,
        action,
        coins: this.coinsCollected,
      });
    }

    this.hudThrottle += dt;
    if (this.hudThrottle >= 0.1) {
      this.hudThrottle = 0;
      this.emitHud();
    }
  }

  private emitHud() {
    const near = this.vehicle === 'foot' ? this.findNearbyVehicle() : null;
    const missionMeta = this.getMissionMeta();
    const totalMins = Math.floor(this.gameTimeMinutes) % 1440;
    const hh = Math.floor(totalMins / 60);
    const mm = totalMins % 60;
    const clockTimeStr = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
    const timePeriodLabel = hh >= 5 && hh < 11 ? 'Pagi' : hh >= 11 && hh < 15 ? 'Siang' : hh >= 15 && hh < 19 ? 'Sore' : 'Malam';

    const radarEnemies: Array<{ x: number; z: number; isBoss?: boolean }> = this.ninjaEnemies
      .filter((n) => !n.defeated && n.rig.root.visible)
      .map((n) => ({ x: n.x, z: n.z, isBoss: n.isCommander }));
    if (!this.bossDefeated) {
      radarEnemies.push({ x: this.dragonX, z: this.dragonZ, isBoss: true });
    }

    const activeSkill = HERO_SKILLS[this.activeCharId];
    const activeFlight = HERO_FLIGHT_SKILLS[this.activeCharId];
    this.callbacks.onHudUpdate({
      vehicle: this.vehicle,
      activeCharId: this.activeCharId,
      districtName: this.getDistrictName(this.px, this.pz),
      speedKmh: Math.round(Math.abs(this.speed) * 3.1),
      altitudeM: Math.max(0, Math.round(this.py)),
      coinsCollected: this.coinsCollected,
      nearbyVehicle: near ? near.kind : null,
      nearBuilding: this.getNearBuilding(),
      activeEmote: this.activeEmote,
      playerX: this.px,
      playerZ: this.pz,
      playerYaw: this.yaw,
      onlineCount: this.peers.size + 1,
      fps: Math.round(this.fpsSamples),
      clockTimeStr,
      timePeriodLabel,
      isSpiderMode: this.isSpiderMode,
      isVenomMode: this.isVenomMode,
      isSkySwinging: this.isSkySwinging,
      isLampZipping: this.isLampZipping,
      isPerchedOnLamp: this.perchedLamp !== null,
      hasNearLamp: this.findNearestLamp(72) !== null,
      combatRedFlash: Number(this.combatRedFlash.toFixed(3)),
      playerHp: this.playerHp,
      playerMaxHp: this.playerMaxHp,
      heroLevel: this.heroLevel,
      heroPower: this.heroPower,
      activeSkillName: activeSkill.name,
      activeSkillShortLabel: activeSkill.shortLabel,
      activeSkillColor: activeSkill.colorHex,
      activeFlightName: activeFlight.name,
      activeFlightShortLabel: activeFlight.shortLabel,
      activeFlightColor: activeFlight.colorHex,
      skillCooldown: Number(this.skillCooldown.toFixed(1)),
      skillMaxCooldown: this.skillMaxCooldown,
      cutscenePhase: this.cutscenePhase,
      cutsceneCaption: this.cutsceneCaption,
      storyDialog: this.storyDialog,
      isEndingMovie: this.endingMoviePhase === 'playing',
      endingMovieCaption: this.endingMovieCaption,
      missionStep: this.missionStep,
      missionTitle: missionMeta.title,
      missionHint: missionMeta.hint,
      trainingHits: this.trainingHits,
      ninjasDefeated: this.ninjasDefeated,
      ninjasTarget: this.ninjasTarget,
      commanderDefeated: this.commanderDefeated,
      bossHp: this.bossHp,
      bossMaxHp: this.bossMaxHp,
      bossDefeated: this.bossDefeated,
      nearBoss: !this.bossDefeated && Math.hypot(this.px - this.dragonX, this.pz - this.dragonZ) < 38,
      lastHitInfo: this.lastHitInfo,
      radarVehicles: this.parkedVehicles.map((v) => ({ x: v.x, z: v.z, kind: v.kind })),
      radarPeers: Array.from(this.peers.values()).map((p) => ({
        x: p.group.position.x,
        z: p.group.position.z,
        name: p.state.name,
        vehicle: p.state.vehicle,
      })),
      radarEnemies,
      radarAllies: this.heroAllies.map((a) => ({ x: a.x, z: a.z, label: a.label })),
      radarMission: missionMeta.target,
    });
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
    this.persistWorldCheckpoint();
    this.disposed = true;
    audioEngine.stopDubbing();
    audioEngine.stopMotocrossEngine();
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
