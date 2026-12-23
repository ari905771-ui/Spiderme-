import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { getSkinDef } from './characters';
import type { AnimationClipName, CharacterId, HoverboardDef, PetDef } from './types';

export interface CharacterRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  hairGroup?: THREE.Group;
  scarfGroup?: THREE.Group;
  hoverboardMount: THREE.Group;
  shieldMesh: THREE.Mesh;
  mixer: THREE.AnimationMixer | null;
  clips: Map<string, THREE.AnimationAction>;
  activeClipName: string;
}

class GltfRegistryManager {
  private loader = new GLTFLoader();
  private customUrls = new Map<string, string>();
  private cachedTemplates = new Map<string, { scene: THREE.Group; animations: THREE.AnimationClip[] }>();
  private listeners = new Set<() => void>();

  public subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  private notify() {
    for (const fn of this.listeners) fn();
  }

  public getCustomUrl(key: string): string | undefined {
    return this.customUrls.get(key);
  }

  public hasCustomModel(key: string): boolean {
    return this.cachedTemplates.has(key);
  }

  public getCustomModelKeys(): string[] {
    return Array.from(this.cachedTemplates.keys());
  }

  public async registerCustomFile(key: string, file: File): Promise<{ ok: boolean; error?: string; animations: string[] }> {
    const prevUrl = this.customUrls.get(key);
    const objectUrl = URL.createObjectURL(file);
    try {
      const gltf = await this.loader.loadAsync(objectUrl);
      const box = new THREE.Box3().setFromObject(gltf.scene);
      const size = new THREE.Vector3();
      box.getSize(size);
      const targetHeight = key === 'coin' ? 0.85 : key === 'train' ? 2.8 : key === 'bus' ? 2.4 : key === 'barrier' ? 1.15 : 1.95;
      const scale = size.y > 0.01 ? targetHeight / size.y : 1;
      gltf.scene.scale.multiplyScalar(scale);

      const scaledBox = new THREE.Box3().setFromObject(gltf.scene);
      const center = new THREE.Vector3();
      scaledBox.getCenter(center);
      gltf.scene.position.set(-center.x, -scaledBox.min.y, -center.z);
      gltf.scene.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          child.castShadow = true;
          child.receiveShadow = true;
        }
      });

      if (prevUrl) URL.revokeObjectURL(prevUrl);
      this.customUrls.set(key, objectUrl);
      this.cachedTemplates.set(key, { scene: gltf.scene, animations: gltf.animations || [] });
      this.notify();
      return { ok: true, animations: (gltf.animations || []).map((a) => a.name) };
    } catch (err) {
      URL.revokeObjectURL(objectUrl);
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Gagal membaca file GLB/GLTF.',
        animations: [],
      };
    }
  }

  public clearCustomModel(key: string) {
    const prev = this.customUrls.get(key);
    if (prev) URL.revokeObjectURL(prev);
    this.customUrls.delete(key);
    this.cachedTemplates.delete(key);
    this.notify();
  }

  public cloneCustomTemplate(key: string): { scene: THREE.Group; animations: THREE.AnimationClip[] } | null {
    const tpl = this.cachedTemplates.get(key);
    if (!tpl) return null;
    return {
      scene: tpl.scene.clone(true),
      animations: tpl.animations,
    };
  }
}

export const gltfRegistry = new GltfRegistryManager();

function makeMat(color: string, roughness = 0.42, metalness = 0.18, emissiveHex?: string, emissiveIntensity = 0): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(color),
    roughness,
    metalness,
    emissive: emissiveHex ? new THREE.Color(emissiveHex) : new THREE.Color('#000000'),
    emissiveIntensity,
    envMapIntensity: 0.82,
  });
}

let cachedFictorBackTex: THREE.CanvasTexture | null = null;
function getFictorBackTexture(): THREE.CanvasTexture {
  if (cachedFictorBackTex) return cachedFictorBackTex;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#111827';
    ctx.fillRect(0, 0, 512, 512);

    // Gold stitched Geng Arie leather border
    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = 10;
    ctx.strokeRect(20, 20, 472, 472);

    // Crimson & gold Geng Arie racing bands
    ctx.fillStyle = '#DC2626';
    ctx.fillRect(32, 128, 448, 28);
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(32, 162, 448, 16);

    ctx.fillStyle = '#FACC15';
    ctx.fillRect(32, 344, 448, 16);
    ctx.fillStyle = '#DC2626';
    ctx.fillRect(32, 366, 448, 26);

    // Bold "GENG ARIE" & "FICTOR" back crest
    ctx.fillStyle = '#FACC15';
    ctx.font = '900 64px "Arial Black", Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('GENG ARIE', 256, 224);

    ctx.fillStyle = '#F8FAFC';
    ctx.font = '900 84px "Arial Black", Impact, sans-serif';
    ctx.fillText('FICTOR', 256, 300);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedFictorBackTex = tex;
  return tex;
}

let cachedFictorRobloxFaceTex: THREE.CanvasTexture | null = null;
function getFictorRobloxFaceTexture(): THREE.CanvasTexture {
  if (cachedFictorRobloxFaceTex) return cachedFictorRobloxFaceTex;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Warm stylized skin tone matching Roblox avatar head
    ctx.fillStyle = '#F2C7A0';
    ctx.fillRect(0, 0, 512, 512);

    // Sharp confident eyebrows
    ctx.strokeStyle = '#4C1D95';
    ctx.lineWidth = 14;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(126, 174);
    ctx.lineTo(220, 194);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(386, 174);
    ctx.lineTo(292, 194);
    ctx.stroke();

    // Cool Roblox oval eyes with glint
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.ellipse(176, 232, 24, 34, 0, 0, Math.PI * 2);
    ctx.ellipse(336, 232, 24, 34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(168, 218, 8, 0, Math.PI * 2);
    ctx.arc(328, 218, 8, 0, Math.PI * 2);
    ctx.fill();

    // Confident cool half-smirk
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 16;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(196, 336);
    ctx.quadraticCurveTo(272, 370, 334, 308);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedFictorRobloxFaceTex = tex;
  return tex;
}

function buildFictorParts(
  bodyPivot: THREE.Group,
  primaryHex: string,
  jeansHex: string,
  hairAccentHex: string,
  isGhost: boolean
): {
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  hairGroup: THREE.Group;
} {
  const mat = (hex: string, rough = 0.34, metal = 0.08, emissive?: string, eInt = 0) => {
    const m = makeMat(hex, rough, metal, emissive, eInt);
    if (isGhost) {
      m.transparent = true;
      m.opacity = 0.42;
      m.emissive = new THREE.Color('#38BDF8');
      m.emissiveIntensity = 0.55;
    }
    return m;
  };

  // Custom Geng Arie streetwear bomber jacket (Black/Primary + Gold trim + Crimson stripes)
  const jacketMat = mat(primaryHex, 0.32, 0.18);
  const collarMat = mat('#1E1E26', 0.42, 0.1);
  const redStripeMat = mat('#DC2626', 0.28, 0.12, '#DC2626', isGhost ? 0.5 : 0.18);
  const goldStripeMat = mat('#FACC15', 0.22, 0.65, '#F59E0B', isGhost ? 0.5 : 0.22);
  const jeansMat = mat(jeansHex, 0.46, 0.04);
  const ripEdgeMat = mat('#E2E8F0', 0.65, 0.0);
  const skinMat = mat('#F2C7A0', 0.3, 0.02);
  const goldMat = mat('#FACC15', 0.18, 0.88, '#F59E0B', 0.2);
  const bootMat = mat('#111827', 0.36, 0.18);
  const whiteMat = mat('#F8FAFC', 0.32, 0.04);
  const hairPurpleMat = mat('#7E22CE', 0.34, 0.12, '#9333EA', isGhost ? 0.5 : 0.18);
  const hairRedMat = mat(hairAccentHex === '#FACC15' ? '#E11D48' : hairAccentHex, 0.32, 0.15, '#EF4444', isGhost ? 0.5 : 0.2);

  // ---- BLOCKY ROBLOX LEGS (Ripped Jeans + Chunky Combat Boots) ----
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.185, 0.78, 0);
  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.185, 0.78, 0);

  const legGeo = new THREE.BoxGeometry(0.34, 0.6, 0.36);
  [leftLeg, rightLeg].forEach((leg, idx) => {
    const pant = new THREE.Mesh(legGeo, jeansMat);
    pant.position.y = -0.3;
    pant.castShadow = !isGhost;
    leg.add(pant);

    // Classic blocky ripped-knee detail on front face (+Z)
    const ripY = idx === 0 ? -0.26 : -0.32;
    const ripSkin = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.09, 0.03), skinMat);
    ripSkin.position.set(0, ripY, 0.176);
    const ripTop = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.024, 0.036), ripEdgeMat);
    ripTop.position.set(0, ripY + 0.05, 0.178);
    const ripBot = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.024, 0.036), ripEdgeMat);
    ripBot.position.set(0, ripY - 0.05, 0.178);
    leg.add(ripSkin, ripTop, ripBot);

    // Folded frayed denim cuff + Chunky Blocky Combat Boot
    const cuff = new THREE.Mesh(new THREE.BoxGeometry(0.355, 0.065, 0.375), ripEdgeMat);
    cuff.position.y = -0.57;
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.355, 0.16, 0.43), bootMat);
    boot.position.set(0, -0.68, 0.03);
    boot.castShadow = !isGhost;
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.365, 0.035, 0.06), goldMat);
    buckle.position.set(0, -0.62, 0.16);
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.365, 0.045, 0.44), whiteMat);
    sole.position.set(0, -0.76, 0.03);
    leg.add(cuff, boot, buckle, sole);
  });
  bodyPivot.add(leftLeg, rightLeg);

  // ---- BLOCKY ROBLOX TORSO (Black Geng Arie Bomber Jacket + Crimson/Gold Stripes + Gold Chain) ----
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.72, 0.39), jacketMat);
  torso.position.y = 1.14;
  torso.castShadow = !isGhost;
  bodyPivot.add(torso);

  // Raised Varsity Collar
  const varsityCollar = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.11, 0.42), goldStripeMat);
  varsityCollar.position.set(0, 1.5, -0.02);
  bodyPivot.add(varsityCollar);

  // Belt & Gold Buckle
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.77, 0.07, 0.41), bootMat);
  belt.position.set(0, 0.82, 0);
  const beltBuckle = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.09, 0.045), goldMat);
  beltBuckle.position.set(0, 0.82, 0.21);
  bodyPivot.add(belt, beltBuckle);

  // Signature hip wallet chain (Gold TubeGeometry)
  const chainCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.24, 0.83, 0.19),
    new THREE.Vector3(0.39, 0.68, 0.14),
    new THREE.Vector3(0.41, 0.65, 0.0),
    new THREE.Vector3(0.37, 0.7, -0.14),
    new THREE.Vector3(0.24, 0.83, -0.19),
  ]);
  bodyPivot.add(new THREE.Mesh(new THREE.TubeGeometry(chainCurve, 16, 0.02, 6, false), goldMat));

  // Front Geng Arie racing stripes, gold zipper & pendant
  const zip = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.68, 0.03), goldMat);
  zip.position.set(0, 1.15, 0.195);
  const stripeRed = new THREE.Mesh(new THREE.BoxGeometry(0.775, 0.07, 0.41), redStripeMat);
  stripeRed.position.set(0, 1.3, 0);
  const stripeGold = new THREE.Mesh(new THREE.BoxGeometry(0.775, 0.055, 0.41), goldStripeMat);
  stripeGold.position.set(0, 1.22, 0);
  const neckChain = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.02, 8, 18), goldMat);
  neckChain.rotation.x = Math.PI / 2.6;
  neckChain.position.set(0, 1.45, 0.12);
  const pendant = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.038), goldMat);
  pendant.position.set(0, 1.33, 0.218);
  pendant.rotation.z = Math.PI / 4;
  bodyPivot.add(zip, stripeRed, stripeGold, neckChain, pendant);

  // Back "GENG ARIE FICTOR" embroidered graphic panel
  const backPanelMat = new THREE.MeshStandardMaterial({
    map: getFictorBackTexture(),
    roughness: 0.4,
    metalness: 0.16,
    transparent: isGhost,
    opacity: isGhost ? 0.45 : 1,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const backPanel = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.66), backPanelMat);
  backPanel.rotation.y = Math.PI;
  backPanel.position.set(0, 1.14, -0.205);
  bodyPivot.add(backPanel);

  // ---- BLOCKY ROBLOX ARMS (Crimson/Gold Geng Arie Sleeve Stripes + Hands) ----
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.55, 1.44, 0);
  const rightArm = new THREE.Group();
  rightArm.position.set(0.55, 1.44, 0);

  const sleeveGeo = new THREE.BoxGeometry(0.32, 0.48, 0.34);
  const handGeo = new THREE.BoxGeometry(0.31, 0.22, 0.33);
  [leftArm, rightArm].forEach((arm) => {
    const sleeve = new THREE.Mesh(sleeveGeo, jacketMat);
    sleeve.position.y = -0.19;
    sleeve.castShadow = !isGhost;
    const bandR = new THREE.Mesh(new THREE.BoxGeometry(0.335, 0.065, 0.355), redStripeMat);
    bandR.position.y = -0.18;
    const bandG = new THREE.Mesh(new THREE.BoxGeometry(0.335, 0.055, 0.355), goldStripeMat);
    bandG.position.y = -0.255;
    const cuff = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.05, 0.35), collarMat);
    cuff.position.y = -0.41;
    const hand = new THREE.Mesh(handGeo, skinMat);
    hand.position.y = -0.54;
    hand.castShadow = !isGhost;
    arm.add(sleeve, bandR, bandG, cuff, hand);
  });
  bodyPivot.add(leftArm, rightArm);

  // ---- BLOCKY ROBLOX HEAD + SWAYING PURPLE-RED SPIKY HAIR ----
  const head = new THREE.Group();
  head.position.set(0, 1.78, 0);

  const neckStud = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.1, 14), skinMat);
  neckStud.position.y = -0.26;
  const headMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.275, 0.275, 0.44, 20), skinMat);
  headMesh.castShadow = !isGhost;
  const topCap = new THREE.Mesh(new THREE.SphereGeometry(0.275, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), skinMat);
  topCap.scale.set(1, 0.32, 1);
  topCap.position.y = 0.22;
  const botCap = new THREE.Mesh(new THREE.SphereGeometry(0.275, 20, 10, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5), skinMat);
  botCap.scale.set(1, 0.28, 1);
  botCap.position.y = -0.22;
  head.add(neckStud, headMesh, topCap, botCap);

  // Cool Fictor smirk face decal on front (+Z)
  const faceMat = new THREE.MeshBasicMaterial({
    map: getFictorRobloxFaceTexture(),
    transparent: isGhost,
    opacity: isGhost ? 0.55 : 1,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  head.add(
    new THREE.Mesh(
      new THREE.CylinderGeometry(0.278, 0.278, 0.4, 20, 1, true, -Math.PI * 0.34, Math.PI * 0.68),
      faceMat
    )
  );

  // Dedicated swaying hair group pivoted at top/back of skull so locks bounce & trail!
  const hairGroup = new THREE.Group();
  hairGroup.position.set(0, 0.2, -0.02);

  const hairCrown = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.2, 0.56), hairPurpleMat);
  hairCrown.position.set(0, 0.06, -0.02);
  hairCrown.castShadow = !isGhost;
  const hairBackFlow = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.3, 0.22), hairPurpleMat);
  hairBackFlow.position.set(0, -0.08, -0.22);
  hairBackFlow.rotation.x = 0.16;
  hairGroup.add(hairCrown, hairBackFlow);

  // Stylized blocky + spiked two-tone purple-red anime/Roblox hair locks
  const lockDefs: Array<[number, number, number, number, number, number, boolean]> = [
    [0, 0.22, 0.16, -0.45, 0, 0, true],
    [-0.18, 0.19, 0.16, -0.35, 0, 0.32, true],
    [0.18, 0.19, 0.14, -0.38, 0, -0.32, false],
    [-0.28, 0.08, -0.02, -0.15, 0, 0.68, false],
    [0.28, 0.08, -0.02, -0.15, 0, -0.68, true],
    [0, 0.16, -0.2, -0.82, 0, 0, true],
    [-0.15, 0.12, -0.24, -0.95, 0, 0.25, false],
    [0.15, 0.12, -0.24, -0.95, 0, -0.25, true],
    // Long flowing back tips that visibly sway
    [-0.12, -0.22, -0.3, -1.35, 0, 0.18, true],
    [0.12, -0.22, -0.3, -1.35, 0, -0.18, false],
  ];
  const spikeGeo = new THREE.ConeGeometry(0.11, 0.32, 6);
  for (const [sx, sy, sz, rx, ry, rz, isRed] of lockDefs) {
    const sp = new THREE.Mesh(spikeGeo, isRed ? hairRedMat : hairPurpleMat);
    sp.position.set(sx, sy, sz);
    sp.rotation.set(rx, ry, rz);
    sp.castShadow = !isGhost;
    hairGroup.add(sp);
  }

  head.add(hairGroup);
  bodyPivot.add(head);
  return { head, leftArm, rightArm, leftLeg, rightLeg, hairGroup };
}

let cachedToonGradient: THREE.DataTexture | null = null;
function getToonGradientMap(): THREE.DataTexture {
  if (cachedToonGradient) return cachedToonGradient;
  // Crisp 3-step cel-shading ramp: shadow -> mid -> lit
  const data = new Uint8Array([
    115, 115, 115, 255,
    195, 195, 195, 255,
    255, 255, 255, 255,
  ]);
  const tex = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  cachedToonGradient = tex;
  return tex;
}

const cachedAnimeFaceTexMap = new Map<string, THREE.CanvasTexture>();
function getAnimeFaceTexture(eyeAccentHex: string): THREE.CanvasTexture {
  const cached = cachedAnimeFaceTexMap.get(eyeAccentHex);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Warm porcelain anime skin base
    ctx.fillStyle = '#FFE4D1';
    ctx.fillRect(0, 0, 512, 512);

    // Subtle cheek blush
    ctx.fillStyle = 'rgba(251, 113, 133, 0.28)';
    ctx.beginPath();
    ctx.ellipse(128, 326, 44, 20, 0, 0, Math.PI * 2);
    ctx.ellipse(384, 326, 44, 20, 0, 0, Math.PI * 2);
    ctx.fill();

    // Draw expressive large anime eye pair
    const drawEye = (cx: number, flip: number) => {
      // Sclera
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.ellipse(cx, 256, 58, 66, 0, 0, Math.PI * 2);
      ctx.fill();

      // Iris vertical gradient
      const grad = ctx.createLinearGradient(cx, 195, cx, 320);
      grad.addColorStop(0, '#0F172A');
      grad.addColorStop(0.45, eyeAccentHex);
      grad.addColorStop(1, '#F8FAFC');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(cx, 260, 42, 54, 0, 0, Math.PI * 2);
      ctx.fill();

      // Deep pupil
      ctx.fillStyle = '#0B1120';
      ctx.beginPath();
      ctx.ellipse(cx, 258, 22, 30, 0, 0, Math.PI * 2);
      ctx.fill();

      // Crisp anime specular catchlights
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.ellipse(cx - 16 * flip, 228, 14, 17, -0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx + 18 * flip, 286, 8, 0, Math.PI * 2);
      ctx.fill();

      // Thick stylized upper eyelash arc
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 14;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - 60, 226);
      ctx.quadraticCurveTo(cx, 176, cx + 62, 224);
      ctx.stroke();

      // Determined angled eyebrow
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(cx - 56, flip > 0 ? 156 : 166);
      ctx.quadraticCurveTo(cx, 146, cx + 56, flip > 0 ? 168 : 156);
      ctx.stroke();
    };

    drawEye(164, 1);
    drawEye(348, -1);

    // Minimalist anime nose dot & confident smirk
    ctx.fillStyle = 'rgba(180, 108, 86, 0.55)';
    ctx.beginPath();
    ctx.moveTo(256, 314);
    ctx.lineTo(248, 330);
    ctx.lineTo(260, 332);
    ctx.fill();

    ctx.strokeStyle = '#7C2D12';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(218, 376);
    ctx.quadraticCurveTo(258, 396, 298, 368);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedAnimeFaceTexMap.set(eyeAccentHex, tex);
  return tex;
}

let cachedRobloxFaceTex: THREE.CanvasTexture | null = null;
function getRobloxFaceTexture(): THREE.CanvasTexture {
  if (cachedRobloxFaceTex) return cachedRobloxFaceTex;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Classic bright yellow Roblox head base
    ctx.fillStyle = '#F5CD30';
    ctx.fillRect(0, 0, 512, 512);

    // Classic bold vertical oval eyes
    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.ellipse(178, 224, 24, 34, 0, 0, Math.PI * 2);
    ctx.ellipse(334, 224, 24, 34, 0, 0, Math.PI * 2);
    ctx.fill();

    // Subtle white eye glint
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(170, 212, 7, 0, Math.PI * 2);
    ctx.arc(326, 212, 7, 0, Math.PI * 2);
    ctx.fill();

    // Classic wide cheerful smile
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 18;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(256, 250, 96, 0.24 * Math.PI, 0.76 * Math.PI);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedRobloxFaceTex = tex;
  return tex;
}

function addOutlineShell(mesh: THREE.Mesh, thickness = 1.06, isGhost = false) {
  if (isGhost) return;
  const outlineMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#090D16'),
    side: THREE.BackSide,
  });
  const outline = new THREE.Mesh(mesh.geometry, outlineMat);
  outline.scale.setScalar(thickness);
  mesh.add(outline);
}

function buildAnimeParts(
  bodyPivot: THREE.Group,
  primaryHex: string,
  secondaryHex: string,
  accentHex: string,
  isGhost: boolean
): { head: THREE.Group; leftArm: THREE.Group; rightArm: THREE.Group; leftLeg: THREE.Group; rightLeg: THREE.Group; hairGroup?: THREE.Group; scarfGroup?: THREE.Group } {
  const gradMap = getToonGradientMap();
  const toonMat = (hex: string, emissive?: string, eInt = 0) => {
    const m = new THREE.MeshToonMaterial({
      color: new THREE.Color(hex),
      gradientMap: gradMap,
      emissive: emissive ? new THREE.Color(emissive) : new THREE.Color('#000000'),
      emissiveIntensity: eInt,
    });
    if (isGhost) {
      m.transparent = true;
      m.opacity = 0.44;
      m.emissive = new THREE.Color('#38BDF8');
      m.emissiveIntensity = 0.55;
    }
    return m;
  };

  const coatMat = toonMat(primaryHex);
  const darkMat = toonMat(secondaryHex);
  const accentMat = toonMat(accentHex, accentHex, isGhost ? 0.45 : 0.18);
  const hairMat = toonMat(secondaryHex === '#0F172A' ? '#1E293B' : secondaryHex);
  const skinMat = toonMat('#FFE4D1');
  const whiteMat = toonMat('#F8FAFC');
  const bootMat = toonMat('#111827');

  // ---- LEGS (Tapered anime trousers + high-top shin boots) ----
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.165, 0.82, 0);
  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.165, 0.82, 0);

  const pantGeo = new THREE.CapsuleGeometry(0.105, 0.36, 6, 12);
  [leftLeg, rightLeg].forEach((leg) => {
    const pant = new THREE.Mesh(pantGeo, darkMat);
    pant.position.y = -0.3;
    pant.castShadow = !isGhost;
    addOutlineShell(pant, 1.07, isGhost);
    leg.add(pant);

    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.24, 0.3), bootMat);
    boot.position.set(0, -0.62, 0.05);
    boot.castShadow = !isGhost;
    addOutlineShell(boot, 1.06, isGhost);
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.055, 0.34), whiteMat);
    sole.position.set(0, -0.74, 0.06);
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.225, 0.04, 0.22), accentMat);
    strap.position.set(0, -0.54, 0.04);
    leg.add(boot, sole, strap);
  });
  bodyPivot.add(leftLeg, rightLeg);

  // ---- TORSO (Stylized anime fighter coat + sash + flowing scarf) ----
  const waist = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.25, 0.22, 12), darkMat);
  waist.position.y = 0.88;
  addOutlineShell(waist, 1.06, isGhost);
  bodyPivot.add(waist);

  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.49, 0.56, 0.33), coatMat);
  chest.position.y = 1.22;
  chest.castShadow = !isGhost;
  addOutlineShell(chest, 1.055, isGhost);
  bodyPivot.add(chest);

  // Coat inner white tee V-strip & sash belt
  const innerV = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.52, 0.35), whiteMat);
  innerV.position.set(0, 1.22, 0.01);
  const sash = new THREE.Mesh(new THREE.BoxGeometry(0.53, 0.09, 0.37), accentMat);
  sash.position.set(0, 0.96, 0);
  addOutlineShell(sash, 1.05, isGhost);
  bodyPivot.add(innerV, sash);

  // Flared anime coat tails (back panels)
  const tailL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.42, 0.06), coatMat);
  tailL.position.set(-0.14, 0.78, -0.19);
  tailL.rotation.set(0.22, 0, -0.1);
  addOutlineShell(tailL, 1.06, isGhost);
  const tailR = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.42, 0.06), coatMat);
  tailR.position.set(0.14, 0.78, -0.19);
  tailR.rotation.set(0.22, 0, 0.1);
  addOutlineShell(tailR, 1.06, isGhost);
  bodyPivot.add(tailL, tailR);

  // Flowing neck scarf / ribbon sweeping backward (-Z) inside sway group
  const scarfRing = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.062, 8, 18), accentMat);
  scarfRing.rotation.x = Math.PI / 2;
  scarfRing.position.set(0, 1.5, 0);
  addOutlineShell(scarfRing, 1.07, isGhost);
  const scarfGroup = new THREE.Group();
  scarfGroup.position.set(0.08, 1.5, -0.15);
  const scarfCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.1, -0.12, -0.3),
    new THREE.Vector3(0.0, -0.28, -0.63),
    new THREE.Vector3(0.14, -0.42, -0.91),
  ]);
  const scarfTail = new THREE.Mesh(new THREE.TubeGeometry(scarfCurve, 14, 0.055, 6, false), accentMat);
  scarfTail.castShadow = !isGhost;
  scarfGroup.add(scarfTail);
  bodyPivot.add(scarfRing, scarfGroup);

  // ---- ARMS (Fitted jacket sleeves + wrapped cuffs) ----
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.34, 1.44, 0);
  const rightArm = new THREE.Group();
  rightArm.position.set(0.34, 1.44, 0);

  const sleeveGeo = new THREE.CapsuleGeometry(0.082, 0.34, 6, 10);
  [leftArm, rightArm].forEach((arm) => {
    const sleeve = new THREE.Mesh(sleeveGeo, coatMat);
    sleeve.position.y = -0.22;
    sleeve.castShadow = !isGhost;
    addOutlineShell(sleeve, 1.08, isGhost);
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.07, 10), accentMat);
    cuff.position.y = -0.39;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 10), skinMat);
    hand.position.y = -0.47;
    addOutlineShell(hand, 1.08, isGhost);
    arm.add(sleeve, cuff, hand);
  });
  bodyPivot.add(leftArm, rightArm);

  // ---- HEAD (Slightly enlarged anime proportion + painted CanvasTexture eyes + spiky hair!) ----
  const head = new THREE.Group();
  head.position.set(0, 1.77, 0);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.084, 0.14, 10), skinMat);
  neck.position.y = -0.21;
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.255, 18, 16), skinMat);
  skull.scale.set(0.96, 1.04, 0.94);
  skull.castShadow = !isGhost;
  addOutlineShell(skull, 1.055, isGhost);
  head.add(neck, skull);

  // Expressive anime eyes decal curved slightly onto front face (+Z)
  const faceMat = new THREE.MeshBasicMaterial({
    map: getAnimeFaceTexture(accentHex),
    transparent: isGhost,
    opacity: isGhost ? 0.55 : 1,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const facePlate = new THREE.Mesh(
    new THREE.SphereGeometry(0.258, 18, 14, -Math.PI * 0.34 + Math.PI / 2, Math.PI * 0.68, Math.PI * 0.25, Math.PI * 0.52),
    faceMat
  );
  facePlate.scale.set(0.96, 1.04, 0.94);
  head.add(facePlate);

  // Hair cap
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.278, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat
  );
  hairCap.position.set(0, 0.04, -0.02);
  hairCap.castShadow = !isGhost;
  addOutlineShell(hairCap, 1.05, isGhost);
  head.add(hairCap);

  // Signature anime headband + metal plate
  const headband = new THREE.Mesh(new THREE.TorusGeometry(0.268, 0.032, 8, 22), accentMat);
  headband.rotation.x = Math.PI / 2;
  headband.position.set(0, 0.09, -0.005);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.075, 0.035), whiteMat);
  plate.position.set(0, 0.095, 0.255);
  head.add(headband, plate);

  // Dynamic layered spiky anime hair crown & bangs inside swayable hairGroup
  const hairGroup = new THREE.Group();
  const animeSpikes: Array<[number, number, number, number, number, number, number]> = [
    [0, 0.32, 0.02, -0.3, 0, 0, 1.15],
    [-0.14, 0.29, 0.05, -0.25, 0, 0.45, 1.05],
    [0.14, 0.29, 0.05, -0.25, 0, -0.45, 1.05],
    [-0.24, 0.16, 0.02, -0.1, 0, 0.88, 0.95],
    [0.24, 0.16, 0.02, -0.1, 0, -0.88, 0.95],
    [-0.16, 0.2, -0.16, -0.88, 0, 0.42, 1.25],
    [0.16, 0.2, -0.16, -0.88, 0, -0.42, 1.25],
    [0, 0.24, -0.19, -1.02, 0, 0, 1.35],
    [-0.12, 0.02, -0.24, -1.55, 0, 0.25, 1.1],
    [0.12, 0.02, -0.24, -1.55, 0, -0.25, 1.1],
    // Side framing locks
    [-0.22, -0.02, 0.14, 2.75, 0, 0.25, 0.85],
    [0.22, -0.02, 0.14, 2.75, 0, -0.25, 0.85],
  ];
  const spikeGeo = new THREE.ConeGeometry(0.105, 0.34, 6);
  for (const [sx, sy, sz, rx, ry, rz, sc] of animeSpikes) {
    const sp = new THREE.Mesh(spikeGeo, hairMat);
    sp.position.set(sx, sy, sz);
    sp.rotation.set(rx, ry, rz);
    sp.scale.setScalar(sc);
    sp.castShadow = !isGhost;
    addOutlineShell(sp, 1.06, isGhost);
    hairGroup.add(sp);
  }

  // Dual forehead accent highlights
  const highlightGeo = new THREE.ConeGeometry(0.058, 0.22, 5);
  const hlL = new THREE.Mesh(highlightGeo, accentMat);
  hlL.position.set(-0.07, 0.26, 0.18);
  hlL.rotation.set(0.45, 0, 0.32);
  const hlR = new THREE.Mesh(highlightGeo, accentMat);
  hlR.position.set(0.09, 0.24, 0.19);
  hlR.rotation.set(0.48, 0, -0.26);
  hairGroup.add(hlL, hlR);
  head.add(hairGroup);

  bodyPivot.add(head);
  return { head, leftArm, rightArm, leftLeg, rightLeg, hairGroup, scarfGroup };
}

function buildRobloxParts(
  bodyPivot: THREE.Group,
  primaryHex: string,
  secondaryHex: string,
  accentHex: string,
  isGhost: boolean
): { head: THREE.Group; leftArm: THREE.Group; rightArm: THREE.Group; leftLeg: THREE.Group; rightLeg: THREE.Group; hairGroup?: THREE.Group } {
  const mat = (hex: string, rough = 0.28, metal = 0.04, emissive?: string, eInt = 0) => {
    const m = makeMat(hex, rough, metal, emissive, eInt);
    if (isGhost) {
      m.transparent = true;
      m.opacity = 0.44;
      m.emissive = new THREE.Color('#38BDF8');
      m.emissiveIntensity = 0.55;
    }
    return m;
  };

  // Glossy ABS toy plastic feel matching classic blocky avatar aesthetic
  const torsoMat = mat(primaryHex, 0.3, 0.05);
  const pantsMat = mat(secondaryHex, 0.38, 0.04);
  const accentMat = mat(accentHex, 0.25, 0.08, accentHex, isGhost ? 0.5 : 0.08);
  const skinMat = mat('#F5CD30', 0.26, 0.03);
  const shoeMat = mat('#111827', 0.45, 0.08);
  const whiteMat = mat('#F8FAFC', 0.35, 0.04);

  // ---- BLOCKY LEGS (Classic 0.34 x 0.78 x 0.36 proportions pivoting at hip) ----
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.185, 0.78, 0);
  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.185, 0.78, 0);

  const legGeo = new THREE.BoxGeometry(0.34, 0.64, 0.36);
  const shoeGeo = new THREE.BoxGeometry(0.35, 0.14, 0.42);
  [leftLeg, rightLeg].forEach((leg) => {
    const pant = new THREE.Mesh(legGeo, pantsMat);
    pant.position.y = -0.32;
    pant.castShadow = !isGhost;
    const cuff = new THREE.Mesh(new THREE.BoxGeometry(0.355, 0.06, 0.375), whiteMat);
    cuff.position.y = -0.61;
    const shoe = new THREE.Mesh(shoeGeo, shoeMat);
    shoe.position.set(0, -0.71, 0.03);
    shoe.castShadow = !isGhost;
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.045, 0.43), whiteMat);
    sole.position.set(0, -0.76, 0.03);
    leg.add(pant, cuff, shoe, sole);
  });
  bodyPivot.add(leftLeg, rightLeg);

  // ---- BLOCKY TORSO (Iconic wide brick torso + hoodie pocket & chest badge) ----
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.72, 0.38), torsoMat);
  torso.position.y = 1.14;
  torso.castShadow = !isGhost;
  bodyPivot.add(torso);

  const chestStripe = new THREE.Mesh(new THREE.BoxGeometry(0.755, 0.12, 0.395), accentMat);
  chestStripe.position.set(0, 1.24, 0);
  const emblem = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.04), whiteMat);
  emblem.position.set(0, 1.24, 0.2);
  const emblemCore = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.05), accentMat);
  emblemCore.position.set(0, 1.24, 0.205);
  const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.16, 0.05), pantsMat);
  pocket.position.set(0, 0.9, 0.195);
  const backPack = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.5, 0.16), accentMat);
  backPack.position.set(0, 1.16, -0.25);
  backPack.castShadow = !isGhost;
  bodyPivot.add(chestStripe, emblem, emblemCore, pocket, backPack);

  // ---- BLOCKY ARMS (Classic rectangular arms pivoting cleanly at shoulder) ----
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.54, 1.44, 0);
  const rightArm = new THREE.Group();
  rightArm.position.set(0.54, 1.44, 0);

  const sleeveGeo = new THREE.BoxGeometry(0.32, 0.5, 0.34);
  const handGeo = new THREE.BoxGeometry(0.31, 0.22, 0.33);
  [leftArm, rightArm].forEach((arm) => {
    const sleeve = new THREE.Mesh(sleeveGeo, torsoMat);
    sleeve.position.y = -0.2;
    sleeve.castShadow = !isGhost;
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.075, 0.35), accentMat);
    band.position.y = -0.41;
    const hand = new THREE.Mesh(handGeo, skinMat);
    hand.position.y = -0.55;
    hand.castShadow = !isGhost;
    arm.add(sleeve, band, hand);
  });
  bodyPivot.add(leftArm, rightArm);

  // ---- BLOCKY CYLINDER HEAD (Iconic rounded brick head + classic smile face CanvasTexture + cap) ----
  const head = new THREE.Group();
  head.position.set(0, 1.78, 0);

  const neckStud = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.1, 14), skinMat);
  neckStud.position.y = -0.26;
  const headMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.275, 0.275, 0.44, 20), skinMat);
  headMesh.castShadow = !isGhost;
  const topCap = new THREE.Mesh(new THREE.SphereGeometry(0.275, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), skinMat);
  topCap.scale.set(1, 0.32, 1);
  topCap.position.y = 0.22;
  const botCap = new THREE.Mesh(new THREE.SphereGeometry(0.275, 20, 10, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5), skinMat);
  botCap.scale.set(1, 0.28, 1);
  botCap.position.y = -0.22;
  head.add(neckStud, headMesh, topCap, botCap);

  // Classic curved smile face mapped onto front (+Z) of cylinder
  const faceMat = new THREE.MeshBasicMaterial({
    map: getRobloxFaceTexture(),
    transparent: isGhost,
    opacity: isGhost ? 0.55 : 1,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const faceArc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.278, 0.278, 0.4, 20, 1, true, -Math.PI * 0.34, Math.PI * 0.68),
    faceMat
  );
  head.add(faceArc);

  // Stylish Blocky Cap + swaying brown hair tufts peaking underneath
  const hairGroup = new THREE.Group();
  const hairMat = mat('#78350F', 0.42, 0.04);
  const tuftBack = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.16, 0.14), hairMat);
  tuftBack.position.set(0, 0.08, -0.26);
  const tuftL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.26), hairMat);
  tuftL.position.set(-0.27, 0.11, -0.06);
  const tuftR = tuftL.clone();
  tuftR.position.x = 0.27;
  hairGroup.add(tuftBack, tuftL, tuftR);
  head.add(hairGroup);

  const capCrown = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.18, 0.56), accentMat);
  capCrown.position.set(0, 0.27, 0);
  capCrown.castShadow = !isGhost;
  const capBrim = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.055, 0.32), shoeMat);
  capBrim.position.set(0, 0.2, 0.32);
  head.add(capCrown, capBrim);

  bodyPivot.add(head);
  return { head, leftArm, rightArm, leftLeg, rightLeg, hairGroup };
}

const spiderWebTexCache = new Map<string, THREE.CanvasTexture>();
function getSpiderWebTexture(baseHex: string, lineHex = '#09090B'): THREE.CanvasTexture {
  const key = `${baseHex}_${lineHex}`;
  const cached = spiderWebTexCache.get(key);
  if (cached) return cached;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = lineHex;
  ctx.lineWidth = 4;
  // Horizontal curved web lines
  for (let y = 16; y < 256; y += 34) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.quadraticCurveTo(128, y + 10, 256, y);
    ctx.stroke();
  }
  // Vertical web ribs
  for (let x = 16; x < 256; x += 36) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  spiderWebTexCache.set(key, tex);
  return tex;
}

function buildSpiderHeroParts(
  bodyPivot: THREE.Group,
  primaryHex: string,
  secondaryHex: string,
  accentHex: string,
  isGhost: boolean
): { head: THREE.Group; leftArm: THREE.Group; rightArm: THREE.Group; leftLeg: THREE.Group; rightLeg: THREE.Group } {
  const isDarkSuit = primaryHex.toLowerCase() === '#0f172a';
  const webLineHex = isDarkSuit ? '#CBD5E1' : '#09090B';
  const webMat = new THREE.MeshStandardMaterial({
    map: getSpiderWebTexture(primaryHex, webLineHex),
    roughness: 0.34,
    metalness: 0.16,
    transparent: isGhost,
    opacity: isGhost ? 0.44 : 1,
  });
  const suitBlueMat = makeMat(secondaryHex, 0.36, 0.14);
  const lensMat = makeMat(accentHex, 0.12, 0.2, accentHex, 0.65);
  const trimMat = makeMat(webLineHex, 0.38, 0.2);

  if (isGhost) {
    suitBlueMat.transparent = true;
    suitBlueMat.opacity = 0.42;
    lensMat.transparent = true;
    lensMat.opacity = 0.6;
  }

  // Legs: blue thighs + red web boots
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.18, 0.78, 0);
  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.18, 0.78, 0);
  [leftLeg, rightLeg].forEach((leg) => {
    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, 0.34), suitBlueMat);
    thigh.position.y = -0.18;
    thigh.castShadow = !isGhost;
    const shin = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.32, 0.35), webMat);
    shin.position.y = -0.5;
    shin.castShadow = !isGhost;
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.43), webMat);
    foot.position.set(0, -0.71, 0.04);
    foot.castShadow = !isGhost;
    leg.add(thigh, shin, foot);
  });
  bodyPivot.add(leftLeg, rightLeg);

  // Torso: red web chest + blue side ribs + bold spider emblem
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.72, 0.38), webMat);
  torso.position.y = 1.14;
  torso.castShadow = !isGhost;
  bodyPivot.add(torso);

  const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.48, 0.39), suitBlueMat);
  sideL.position.set(-0.31, 1.04, 0);
  const sideR = sideL.clone();
  sideR.position.x = 0.31;
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.08, 0.4), webMat);
  belt.position.y = 0.82;
  const emblemBody = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.19, 0.04), trimMat);
  emblemBody.position.set(0, 1.24, 0.195);
  const emblemLeg1 = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.035, 0.035), trimMat);
  emblemLeg1.position.set(0, 1.28, 0.195);
  emblemLeg1.rotation.z = 0.28;
  const emblemLeg2 = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.035, 0.035), trimMat);
  emblemLeg2.position.set(0, 1.28, 0.195);
  emblemLeg2.rotation.z = -0.28;
  const emblemBack = emblemBody.clone();
  emblemBack.position.set(0, 1.22, -0.195);
  bodyPivot.add(sideL, sideR, belt, emblemBody, emblemLeg1, emblemLeg2, emblemBack);

  // Arms: blue shoulders + red web gauntlets + wrist web-shooters
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.52, 1.44, 0);
  const rightArm = new THREE.Group();
  rightArm.position.set(0.52, 1.44, 0);
  [leftArm, rightArm].forEach((arm) => {
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.26, 0.32), suitBlueMat);
    upper.position.y = -0.1;
    upper.castShadow = !isGhost;
    const fore = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.34, 0.33), webMat);
    fore.position.y = -0.38;
    fore.castShadow = !isGhost;
    const shooter = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.075, 0.35), makeMat('#E2E8F0', 0.2, 0.85, '#38BDF8', 0.45));
    shooter.position.y = -0.49;
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.16, 0.3), webMat);
    hand.position.y = -0.6;
    arm.add(upper, fore, shooter, hand);
  });
  bodyPivot.add(leftArm, rightArm);

  // Masked Head with angled iconic white lenses!
  const head = new THREE.Group();
  head.position.set(0, 1.78, 0);
  const skull = new THREE.Mesh(new THREE.CylinderGeometry(0.275, 0.275, 0.44, 20), webMat);
  skull.castShadow = !isGhost;
  const topCap = new THREE.Mesh(new THREE.SphereGeometry(0.275, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), webMat);
  topCap.scale.set(1, 0.38, 1);
  topCap.position.y = 0.22;
  const botCap = new THREE.Mesh(new THREE.SphereGeometry(0.275, 20, 10, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5), webMat);
  botCap.scale.set(1, 0.3, 1);
  botCap.position.y = -0.22;

  // Angled white mask lenses with dark frames on +Z front face (pushed cleanly outside cylinder radius)
  const frameGeo = new THREE.BoxGeometry(0.21, 0.15, 0.055);
  const lensGeo = new THREE.BoxGeometry(0.165, 0.105, 0.065);
  const frameL = new THREE.Mesh(frameGeo, trimMat);
  frameL.position.set(-0.12, 0.03, 0.258);
  frameL.rotation.set(0, -0.28, -0.24);
  const lensL = new THREE.Mesh(lensGeo, lensMat);
  lensL.position.copy(frameL.position);
  lensL.position.z += 0.01;
  lensL.rotation.copy(frameL.rotation);

  const frameR = new THREE.Mesh(frameGeo, trimMat);
  frameR.position.set(0.12, 0.03, 0.258);
  frameR.rotation.set(0, 0.28, 0.24);
  const lensR = new THREE.Mesh(lensGeo, lensMat);
  lensR.position.copy(frameR.position);
  lensR.position.z += 0.01;
  lensR.rotation.copy(frameR.rotation);

  head.add(skull, topCap, botCap, frameL, lensL, frameR, lensR);
  bodyPivot.add(head);
  return { head, leftArm, rightArm, leftLeg, rightLeg };
}

function tuneCharacterSurface(root: THREE.Object3D, isGhost = false): void {
  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = !isGhost;
    mesh.receiveShadow = !isGhost;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    materials.forEach((material) => {
      const standard = material as THREE.MeshStandardMaterial;
      if (standard.isMeshStandardMaterial) {
        standard.envMapIntensity = Math.max(standard.envMapIntensity, 0.72);
        standard.needsUpdate = true;
      }
    });
  });
}

export function buildCharacterRig(
  characterId: CharacterId,
  skinId: string,
  options?: { isGhost?: boolean }
): CharacterRig {
  const skin = getSkinDef(skinId);
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const hoverboardMount = new THREE.Group();
  hoverboardMount.position.set(0, 0.08, 0);
  hoverboardMount.visible = false;
  root.add(hoverboardMount);

  const shieldGeo = new THREE.SphereGeometry(1.15, 24, 18);
  const shieldMat = new THREE.MeshStandardMaterial({
    color: '#34D399',
    emissive: '#10B981',
    emissiveIntensity: 0.75,
    transparent: true,
    opacity: 0.28,
    roughness: 0.15,
    metalness: 0.2,
  });
  const shieldMesh = new THREE.Mesh(shieldGeo, shieldMat);
  shieldMesh.position.y = 1.0;
  shieldMesh.visible = false;
  root.add(shieldMesh);

  const gltfKey = characterId === 'runner' ? 'player' : characterId;
  const customTpl = gltfRegistry.cloneCustomTemplate(gltfKey);
  if (customTpl && !options?.isGhost) {
    bodyPivot.add(customTpl.scene);
    const mixer = customTpl.animations.length > 0 ? new THREE.AnimationMixer(customTpl.scene) : null;
    const clips = new Map<string, THREE.AnimationAction>();
    if (mixer) {
      for (const clip of customTpl.animations) {
        clips.set(clip.name.toLowerCase(), mixer.clipAction(clip));
      }
    }
    const dummy = new THREE.Group();
    tuneCharacterSurface(bodyPivot);

    return {
      root,
      bodyPivot,
      head: dummy,
      leftArm: dummy,
      rightArm: dummy,
      leftLeg: dummy,
      rightLeg: dummy,
      hoverboardMount,
      shieldMesh,
      mixer,
      clips,
      activeClipName: '',
    };
  }

  const isGhost = Boolean(options?.isGhost);
  if (characterId === 'fictor') {
    const f = buildFictorParts(bodyPivot, skin.primaryHex, skin.secondaryHex, skin.accentHex, isGhost);
    tuneCharacterSurface(bodyPivot, isGhost);

    return {
      root,
      bodyPivot,
      head: f.head,
      leftArm: f.leftArm,
      rightArm: f.rightArm,
      leftLeg: f.leftLeg,
      rightLeg: f.rightLeg,
      hairGroup: f.hairGroup,
      hoverboardMount,
      shieldMesh,
      mixer: null,
      clips: new Map(),
      activeClipName: '',
    };
  }

  if (characterId === 'spider') {
    const sp = buildSpiderHeroParts(bodyPivot, skin.primaryHex, skin.secondaryHex, skin.accentHex, isGhost);
    tuneCharacterSurface(bodyPivot, isGhost);

    return {
      root,
      bodyPivot,
      head: sp.head,
      leftArm: sp.leftArm,
      rightArm: sp.rightArm,
      leftLeg: sp.leftLeg,
      rightLeg: sp.rightLeg,
      hoverboardMount,
      shieldMesh,
      mixer: null,
      clips: new Map(),
      activeClipName: '',
    };
  }

  if (characterId === 'venom') {
    const vn = buildVenomParts(bodyPivot, skin.primaryHex, skin.secondaryHex, skin.accentHex, isGhost);
    tuneCharacterSurface(bodyPivot, isGhost);

    return {
      root,
      bodyPivot,
      head: vn.head,
      leftArm: vn.leftArm,
      rightArm: vn.rightArm,
      leftLeg: vn.leftLeg,
      rightLeg: vn.rightLeg,
      hoverboardMount,
      shieldMesh,
      mixer: null,
      clips: new Map(),
      activeClipName: '',
    };
  }

  // Bespoke 3-12 part composite Marvel-inspired Parody Heroes!
  if (characterId === 'roblox') {
    const ca = buildCtenAmartaParts(bodyPivot, skin.primaryHex, skin.secondaryHex, skin.accentHex, isGhost);
    tuneCharacterSurface(bodyPivot, isGhost);

    tuneCharacterSurface(bodyPivot, isGhost);


    return { root, bodyPivot, ...ca, hoverboardMount, shieldMesh, mixer: null, clips: new Map(), activeClipName: '' };
  }
  if (characterId === 'runner') {
    const hu = buildHulekParts(bodyPivot, skin.primaryHex, skin.secondaryHex, skin.accentHex, isGhost);
    tuneCharacterSurface(bodyPivot, isGhost);

    tuneCharacterSurface(bodyPivot, isGhost);


    return { root, bodyPivot, ...hu, hoverboardMount, shieldMesh, mixer: null, clips: new Map(), activeClipName: '' };
  }
  if (characterId === 'robot') {
    const ir = buildIronionParts(bodyPivot, skin.primaryHex, skin.secondaryHex, skin.accentHex, isGhost);
    tuneCharacterSurface(bodyPivot, isGhost);

    tuneCharacterSurface(bodyPivot, isGhost);


    return { root, bodyPivot, ...ir, hoverboardMount, shieldMesh, mixer: null, clips: new Map(), activeClipName: '' };
  }
  if (characterId === 'anime') {
    const th = buildThoorParts(bodyPivot, skin.primaryHex, skin.secondaryHex, skin.accentHex, isGhost);
    tuneCharacterSurface(bodyPivot, isGhost);

    tuneCharacterSurface(bodyPivot, isGhost);


    return { root, bodyPivot, ...th, hoverboardMount, shieldMesh, mixer: null, clips: new Map(), activeClipName: '' };
  }
  if (characterId === 'ninja') {
    const bp = buildBlakPanterParts(bodyPivot, skin.primaryHex, skin.secondaryHex, skin.accentHex, isGhost);
    tuneCharacterSurface(bodyPivot, isGhost);

    tuneCharacterSurface(bodyPivot, isGhost);


    return { root, bodyPivot, ...bp, hoverboardMount, shieldMesh, mixer: null, clips: new Map(), activeClipName: '' };
  }
  if (characterId === 'dokter') {
    const ds = buildDokterStrenParts(bodyPivot, skin.primaryHex, skin.secondaryHex, skin.accentHex, isGhost);
    tuneCharacterSurface(bodyPivot, isGhost);

    tuneCharacterSurface(bodyPivot, isGhost);


    return { root, bodyPivot, ...ds, hoverboardMount, shieldMesh, mixer: null, clips: new Map(), activeClipName: '' };
  }
  const ch = buildCustomMarvelHeroParts(
    characterId,
    bodyPivot,
    skin.primaryHex,
    skin.secondaryHex,
    skin.accentHex,
    isGhost
  );
  tuneCharacterSurface(bodyPivot, isGhost);

  tuneCharacterSurface(bodyPivot, isGhost);


  return { root, bodyPivot, ...ch, hoverboardMount, shieldMesh, mixer: null, clips: new Map(), activeClipName: '' };
}

export function buildHoverboardMesh(def: HoverboardDef): THREE.Group {
  const g = new THREE.Group();
  const deck = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.09, 1.85), makeMat(def.primaryHex, 0.28, 0.45));
  deck.castShadow = true;
  const trim = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.04, 1.65), makeMat(def.glowHex, 0.2, 0.3, def.glowHex, 0.9));
  trim.position.y = -0.02;
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.42, 6), makeMat(def.primaryHex, 0.28, 0.45));
  nose.rotation.x = Math.PI / 2;
  nose.scale.set(1, 1, 0.26);
  nose.position.set(0, 0, 1.05);
  g.add(deck, trim, nose);
  return g;
}

export function buildPetMesh(def: PetDef): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = makeMat(def.primaryHex, 0.32, 0.35);
  const glowMat = makeMat(def.accentHex, 0.2, 0.2, def.accentHex, 0.75);

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 14), bodyMat);
  body.scale.set(1, 0.9, 1.25);
  body.castShadow = true;

  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), glowMat);
  eyeL.position.set(-0.09, 0.07, 0.24);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.09;

  const earGeo = def.species === 'astro_owl' ? new THREE.BoxGeometry(0.18, 0.05, 0.24) : new THREE.ConeGeometry(0.07, 0.16, 6);
  const earL = new THREE.Mesh(earGeo, glowMat);
  const earR = new THREE.Mesh(earGeo, glowMat);
  if (def.species === 'astro_owl') {
    earL.position.set(-0.28, 0.05, 0);
    earR.position.set(0.28, 0.05, 0);
  } else {
    earL.position.set(-0.11, 0.24, 0.06);
    earR.position.set(0.11, 0.24, 0.06);
  }

  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.26, 8), glowMat);
  tail.rotation.x = -Math.PI / 2.4;
  tail.position.set(0, 0.06, -0.28);

  g.add(body, eyeL, eyeR, earL, earR, tail);
  return g;
}

export function animateCharacterRig(rig: CharacterRig, clip: AnimationClipName, timeSec: number, dt: number) {
  if (rig.mixer && rig.clips.size > 0) {
    rig.mixer.update(dt);
    const desired = rig.clips.get(clip.toLowerCase()) || rig.clips.values().next().value;
    if (desired && rig.activeClipName !== clip) {
      for (const action of rig.clips.values()) {
        if (action !== desired) action.fadeOut(0.15);
      }
      desired.reset().fadeIn(0.15).play();
      rig.activeClipName = clip;
    }
    return;
  }

  // Frame-rate-independent smooth spring damping (zero stiff snapping!)
  const safeDt = Math.min(0.06, Math.max(0.001, dt));
  const dampSpeed =
    clip === 'MeleePunch1' || clip === 'MeleePunch2' || clip === 'MeleeKick' || clip === 'HeroSlam' || clip === 'SkillCast'
      ? 24
      : clip === 'HeroDrop' || clip === 'WebSwing' || clip === 'LampZip' || clip === 'NinjaPanic' ||
        clip === 'JetFly' || clip === 'HammerFly' || clip === 'Levitate' || clip === 'TitanLeap' || clip === 'ShieldGlide'
      ? 18
      : clip === 'Idle' || clip === 'Perch'
      ? 11
      : 15;
  const dampVal = (cur: number, target: number) => THREE.MathUtils.damp(cur, target, dampSpeed, safeDt);
  const setTarget = (obj: THREE.Object3D, tx: number, ty: number, tz: number) => {
    obj.rotation.x = dampVal(obj.rotation.x, tx);
    obj.rotation.y = dampVal(obj.rotation.y, ty);
    obj.rotation.z = dampVal(obj.rotation.z, tz);
  };

  let bY = 0;
  let bRx = 0;
  let bRy = 0;
  let bRz = 0;
  let hRx = 0;
  let hRy = 0;
  let hRz = 0;
  let lAx = 0;
  let lAy = 0;
  let lAz = 0;
  let rAx = 0;
  let rAy = 0;
  let rAz = 0;
  let lLx = 0;
  let lLy = 0;
  let lLz = 0;
  let rLx = 0;
  let rLy = 0;
  let rLz = 0;

  if (clip === 'Idle') {
    const breath = Math.sin(timeSec * 2.5);
    const sway = Math.sin(timeSec * 1.15);
    bY = breath * 0.032;
    bRx = breath * 0.02;
    bRy = sway * 0.04;
    hRy = -sway * 0.08 + Math.sin(timeSec * 0.7) * 0.06;
    hRx = breath * 0.025;
    lAx = 0.1 + breath * 0.06;
    lAz = 0.15;
    rAx = -0.1 - breath * 0.06;
    rAz = -0.15;
    lLx = 0.05;
    rLx = -0.05;
  } else if (clip === 'Run') {
    const stride = Math.sin(timeSec * 14.5);
    bY = Math.abs(Math.cos(timeSec * 14.5)) * 0.095;
    bRx = 0.16;
    bRy = stride * 0.08;
    bRz = Math.cos(timeSec * 14.5) * 0.035;
    hRx = -0.08;
    hRy = -stride * 0.06;
    lLx = stride * 0.96;
    rLx = -stride * 0.96;
    lAx = -stride * 0.88;
    lAz = 0.14;
    rAx = stride * 0.88;
    rAz = -0.14;
  } else if (clip === 'Jump') {
    bRx = -0.14;
    lLx = 0.56;
    rLx = -0.4;
    lAx = -1.38;
    lAz = 0.36;
    rAx = -1.16;
    rAz = -0.36;
  } else if (clip === 'Roll') {
    rig.bodyPivot.position.set(0, 0.45, 0);
    rig.bodyPivot.rotation.set(timeSec * 15, 0, 0);
    rig.head.rotation.set(0, 0, 0);
    rig.leftLeg.rotation.set(1.25, 0, 0);
    rig.rightLeg.rotation.set(1.25, 0, 0);
    rig.leftArm.rotation.set(1.1, 0, 0);
    rig.rightArm.rotation.set(1.1, 0, 0);
    return;
  } else if (clip === 'Fall') {
    const flutter = Math.sin(timeSec * 14) * 0.12;
    bRx = 0.14;
    lAx = -0.95 + flutter;
    lAz = 0.68;
    rAx = -0.95 - flutter;
    rAz = -0.68;
    lLx = -0.28 + flutter * 0.5;
    lLz = 0.12;
    rLx = 0.28 - flutter * 0.5;
    rLz = -0.12;
  } else if (clip === 'HeroDrop') {
    // High-altitude superhero meteor dive (streamlined nose-down plunge!)
    const wind = Math.sin(timeSec * 18) * 0.08;
    bY = 0.08;
    bRx = 0.72;
    hRx = -0.48;
    lAx = 0.92 + wind;
    lAz = 0.42;
    rAx = -1.68;
    rAz = -0.16;
    lLx = -0.68;
    rLx = 0.34;
  } else if (clip === 'HeroSlam') {
    // Iconic 3-point superhero landing crater punch into asphalt!
    bY = -0.42;
    bRx = 0.68;
    bRy = 0.34;
    bRz = -0.1;
    hRx = -0.52;
    hRy = -0.26;
    rAx = -1.92;
    rAy = -0.16;
    rAz = -0.12;
    lAx = 1.05;
    lAz = 0.48;
    lLx = -1.18;
    lLz = 0.24;
    rLx = 0.62;
    rLz = -0.18;
  } else if (clip === 'Death') {
    bY = 0.24;
    bRx = -1.38;
    lAx = 0.3;
    lAz = 0.8;
    rAx = 0.2;
    rAz = -0.8;
    lLx = -0.2;
    lLz = 0.15;
    rLx = -0.1;
    rLz = -0.15;
  } else if (clip === 'Victory') {
    const wave = Math.sin(timeSec * 6);
    bY = Math.abs(wave) * 0.16;
    lAx = -2.4 + wave * 0.25;
    lAz = 0.35;
    rAx = -2.4 - wave * 0.25;
    rAz = -0.35;
    lLx = 0.1;
    lLz = 0.08;
    rLx = -0.1;
    rLz = -0.08;
  } else if (clip === 'Ride') {
    bY = -0.18 + Math.sin(timeSec * 22) * 0.015;
    bRx = 0.24;
    lAx = -1.12;
    lAz = 0.22;
    rAx = -1.12;
    rAz = -0.22;
    lLx = -0.85;
    lLz = 0.28;
    rLx = -0.85;
    rLz = -0.28;
  } else if (clip === 'Dance') {
    const beat = timeSec * 10.5;
    const sway = Math.sin(beat);
    const bounce = Math.abs(Math.sin(beat * 0.5));
    bY = bounce * 0.22;
    bRz = sway * 0.16;
    bRy = Math.sin(beat * 0.5) * 0.38;
    bRx = Math.sin(beat) * 0.08;
    hRz = -sway * 0.24;
    hRx = Math.sin(beat * 2) * 0.12;
    lAx = -1.75 + sway * 1.15;
    lAz = 0.55 + Math.cos(beat) * 0.35;
    rAx = -1.75 - sway * 1.15;
    rAz = -0.55 - Math.cos(beat) * 0.35;
    lLx = sway * 0.48;
    lLz = 0.16 + Math.max(0, sway) * 0.18;
    rLx = -sway * 0.48;
    rLz = -0.16 - Math.max(0, -sway) * 0.18;
  } else if (clip === 'Cough') {
    const spasm = Math.sin(timeSec * 22);
    const heave = Math.abs(Math.sin(timeSec * 6.5));
    bY = -0.06 - heave * 0.08;
    bRx = 0.28 + heave * 0.22;
    bRz = spasm * 0.08;
    hRx = 0.25 + heave * 0.28;
    hRz = spasm * 0.12;
    lAx = -1.15 - heave * 0.3;
    lAy = 0.45;
    lAz = 0.2;
    rAx = -1.2 - heave * 0.25;
    rAy = -0.45;
    rAz = -0.2;
    lLx = -0.22;
    lLz = 0.14;
    rLx = 0.24;
    rLz = -0.14;
  } else if (clip === 'WebShot') {
    bRx = 0.18;
    bRy = 0.2;
    rAx = -1.62;
    rAz = -0.12;
    lAx = 0.35;
    lAz = 0.25;
    lLx = -0.3;
    lLz = 0.1;
    rLx = 0.32;
    rLz = -0.1;
  } else if (clip === 'Perch') {
    const breathe = Math.sin(timeSec * 2.2) * 0.025;
    bY = -0.34 + breathe;
    bRx = 0.56;
    hRx = -0.44;
    hRy = Math.sin(timeSec * 1.45) * 0.3;
    lAx = -0.82;
    lAy = 0.25;
    lAz = 0.3;
    rAx = -0.66;
    rAy = -0.22;
    rAz = -0.28;
    lLx = -1.06;
    lLz = 0.18;
    rLx = -1.15;
    rLz = -0.18;
  } else if (clip === 'WebSwing') {
    const swingWave = Math.sin(timeSec * 4.6);
    bY = 0.08;
    bRx = 0.44 + swingWave * 0.14;
    bRz = Math.cos(timeSec * 3.2) * 0.16;
    hRx = -0.28;
    rAx = -2.55 + swingWave * 0.12;
    rAz = -0.18;
    lAx = 0.88;
    lAz = 0.42;
    lLx = -0.95 + swingWave * 0.28;
    lLz = 0.12;
    rLx = 0.48 - swingWave * 0.28;
    rLz = -0.12;
  } else if (clip === 'LampZip') {
    bRx = 0.46;
    hRx = -0.32;
    lAx = -2.02;
    lAy = 0.14;
    lAz = 0.12;
    rAx = -2.08;
    rAy = -0.14;
    rAz = -0.12;
    lLx = 0.46;
    lLz = 0.08;
    rLx = 0.72;
    rLz = -0.08;
  } else if (clip === 'JetFly') {
    const hover = Math.sin(timeSec * 8.5);
    bY = 0.28 + hover * 0.06;
    bRx = 1.18 + hover * 0.04;
    bRz = Math.sin(timeSec * 4.5) * 0.1;
    hRx = -0.82;
    lAx = 0.48;
    lAy = 0.18;
    lAz = 0.28;
    rAx = 0.48;
    rAy = -0.18;
    rAz = -0.28;
    lLx = 0.12;
    lLz = 0.06;
    rLx = -0.08;
    rLz = -0.06;
  } else if (clip === 'HammerFly') {
    const surge = Math.sin(timeSec * 9);
    bY = 0.26 + surge * 0.06;
    bRx = 1.05;
    bRz = -0.08;
    hRx = -0.74;
    rAx = -2.75 + surge * 0.06;
    rAz = -0.1;
    lAx = 0.62;
    lAz = 0.34;
    lLx = 0.22;
    rLx = -0.14;
  } else if (clip === 'Levitate') {
    const bob = Math.sin(timeSec * 4.2);
    bY = 0.32 + bob * 0.12;
    bRx = 0.18;
    bRy = Math.sin(timeSec * 2.2) * 0.14;
    hRx = -0.1;
    lAx = -1.25 + bob * 0.15;
    lAy = 0.35;
    lAz = 0.68;
    rAx = -1.25 - bob * 0.15;
    rAy = -0.35;
    rAz = -0.68;
    lLx = -0.35;
    lLz = 0.14;
    rLx = 0.25;
    rLz = -0.14;
  } else if (clip === 'TitanLeap') {
    const roar = Math.sin(timeSec * 7.5);
    bY = 0.16;
    bRx = 0.28;
    hRx = -0.22;
    lAx = -2.1 + roar * 0.12;
    lAz = 0.56;
    rAx = -2.1 - roar * 0.12;
    rAz = -0.56;
    lLx = -0.82;
    lLz = 0.24;
    rLx = 0.56;
    rLz = -0.24;
  } else if (clip === 'ShieldGlide') {
    const sway = Math.sin(timeSec * 6.5);
    bY = 0.18 + sway * 0.05;
    bRx = 0.68;
    bRy = -0.18;
    bRz = sway * 0.08;
    hRx = -0.44;
    lAx = -1.65;
    lAy = 0.25;
    lAz = 0.42;
    rAx = 0.58;
    rAz = -0.38;
    lLx = -0.48;
    lLz = 0.12;
    rLx = 0.62;
    rLz = -0.12;
  } else if (clip === 'SkillCast') {
    const pulse = Math.sin(timeSec * 16) * 0.08;
    bY = 0.14;
    bRx = -0.16;
    hRx = -0.14;
    lAx = -1.78 + pulse;
    lAy = 0.35;
    lAz = 0.62;
    rAx = -1.78 - pulse;
    rAy = -0.35;
    rAz = -0.62;
    lLx = -0.26;
    lLz = 0.16;
    rLx = 0.34;
    rLz = -0.16;
  } else if (clip === 'MeleePunch1') {
    bRx = 0.22;
    bRy = 0.48;
    hRy = -0.32;
    rAx = -1.68;
    rAy = -0.2;
    rAz = -0.1;
    lAx = -0.92;
    lAy = 0.45;
    lAz = 0.32;
    lLx = -0.36;
    lLz = 0.1;
    rLx = 0.44;
    rLz = -0.1;
  } else if (clip === 'MeleePunch2') {
    bRx = 0.24;
    bRy = -0.48;
    hRy = 0.32;
    lAx = -1.72;
    lAy = 0.2;
    lAz = 0.1;
    rAx = -0.92;
    rAy = -0.45;
    rAz = -0.32;
    lLx = 0.44;
    lLz = 0.1;
    rLx = -0.36;
    rLz = -0.1;
  } else if (clip === 'MeleeKick') {
    bY = 0.14;
    bRx = -0.28;
    bRy = -0.42;
    bRz = 0.32;
    hRy = 0.35;
    rLx = -1.45;
    rLz = -0.18;
    lLx = 0.38;
    lLz = 0.12;
    lAx = -0.65;
    lAz = 0.72;
    rAx = 0.42;
    rAz = -0.58;
  } else if (clip === 'NinjaPanic') {
    const stride = Math.sin(timeSec * 22);
    const wave = Math.sin(timeSec * 18);
    bY = Math.abs(Math.cos(timeSec * 22)) * 0.15;
    bRx = 0.24;
    bRz = wave * 0.14;
    hRz = -wave * 0.22;
    lAx = -2.35 + wave * 0.45;
    lAz = 0.38;
    rAx = -2.35 - wave * 0.45;
    rAz = -0.38;
    lLx = stride * 1.18;
    lLz = 0.08;
    rLx = -stride * 1.18;
    rLz = -0.08;
  } else if (clip === 'NarutoRun') {
    const stride = Math.sin(timeSec * 20.5);
    const armFlutter = Math.sin(timeSec * 26) * 0.08;
    bY = Math.abs(Math.cos(timeSec * 20.5)) * 0.12;
    bRx = 0.62;
    bRz = stride * 0.08;
    hRx = -0.44;
    lLx = stride * 1.12;
    rLx = -stride * 1.12;
    lAx = 0.84 + armFlutter;
    lAz = 0.28;
    rAx = 0.84 - armFlutter;
    rAz = -0.28;
  } else if (clip === 'Eat') {
    const chew = Math.sin(timeSec * 12);
    hRx = 0.1 + chew * 0.08;
    lAx = -1.25 + chew * 0.15;
    lAy = 0.4;
    lAz = 0.15;
    rAx = -1.15 - chew * 0.18;
    rAy = -0.4;
    rAz = -0.15;
    lLx = 0.05;
    rLx = -0.05;
  } else if (clip === 'Vomit') {
    const heave = Math.abs(Math.sin(timeSec * 9.5));
    bY = -0.1 - heave * 0.12;
    bRx = 0.58 + heave * 0.34;
    bRz = Math.sin(timeSec * 26) * 0.09;
    hRx = 0.32 + heave * 0.24;
    lAx = -0.45;
    lAy = 0.25;
    lAz = 0.42;
    rAx = -0.45;
    rAy = -0.25;
    rAz = -0.42;
    lLx = -0.28;
    lLz = 0.16;
    rLx = 0.28;
    rLz = -0.16;
  } else if (clip === 'Faint') {
    bY = 0.22;
    bRx = -1.52;
    lAx = 0.15;
    lAz = 1.05;
    rAx = 0.15;
    rAz = -1.05;
    lLx = -0.1;
    lLz = 0.22;
    rLx = -0.08;
    rLz = -0.22;
  }

  rig.bodyPivot.position.set(0, dampVal(rig.bodyPivot.position.y, bY), 0);
  setTarget(rig.bodyPivot, bRx, bRy, bRz);
  setTarget(rig.head, hRx, hRy, hRz);
  setTarget(rig.leftArm, lAx, lAy, lAz);
  setTarget(rig.rightArm, rAx, rAy, rAz);
  setTarget(rig.leftLeg, lLx, lLy, lLz);
  setTarget(rig.rightLeg, rLx, rLy, rLz);

  // Dynamic swaying hair & cape/scarf secondary motion
  if (rig.hairGroup) {
    let targetHairRx = Math.sin(timeSec * 2.4) * 0.045;
    let targetHairRz = Math.cos(timeSec * 1.9) * 0.06;
    if (clip === 'Run' || clip === 'NarutoRun') {
      targetHairRx = (clip === 'NarutoRun' ? -0.34 : -0.16) + Math.sin(timeSec * 16) * 0.14;
      targetHairRz = Math.cos(timeSec * 8) * 0.1;
    } else if (clip === 'Ride') {
      targetHairRx = -0.28 + Math.sin(timeSec * 18) * 0.1;
      targetHairRz = Math.sin(timeSec * 11) * 0.11;
    } else if (clip === 'Dance') {
      targetHairRx = Math.sin(timeSec * 14) * 0.22;
      targetHairRz = Math.cos(timeSec * 10.5) * 0.28;
    } else if (
      clip === 'Jump' ||
      clip === 'Fall' ||
      clip === 'HeroDrop' ||
      clip === 'JetFly' ||
      clip === 'HammerFly' ||
      clip === 'Levitate' ||
      clip === 'TitanLeap' ||
      clip === 'ShieldGlide'
    ) {
      targetHairRx = clip === 'Jump' || clip === 'TitanLeap' ? -0.22 : 0.24;
      targetHairRz = Math.sin(timeSec * 10) * 0.1;
    }
    rig.hairGroup.rotation.x = THREE.MathUtils.damp(rig.hairGroup.rotation.x, targetHairRx, 14, safeDt);
    rig.hairGroup.rotation.z = THREE.MathUtils.damp(rig.hairGroup.rotation.z, targetHairRz, 14, safeDt);
  }
  if (rig.scarfGroup) {
    const isFlight =
      clip === 'JetFly' ||
      clip === 'HammerFly' ||
      clip === 'Levitate' ||
      clip === 'ShieldGlide' ||
      clip === 'TitanLeap';
    const isFast = clip === 'Ride' || clip === 'Run' || clip === 'WebSwing' || clip === 'HeroDrop' || isFlight;
    const speedFreq = clip === 'Ride' || clip === 'HeroDrop' || isFlight ? 18 : isFast ? 13 : 3.2;
    const amp = isFast ? 0.24 : 0.085;
    const baseRx =
      clip === 'HeroDrop' || clip === 'JetFly' || clip === 'HammerFly'
        ? 0.68
        : clip === 'Ride' || clip === 'ShieldGlide' || clip === 'Levitate'
          ? 0.46
          : clip === 'Run' || clip === 'WebSwing'
            ? 0.28
            : 0.06;
    const targetScarfRx = baseRx + Math.sin(timeSec * speedFreq) * amp;
    const targetScarfRy = Math.cos(timeSec * (speedFreq * 0.65)) * amp * 1.15;
    rig.scarfGroup.rotation.x = THREE.MathUtils.damp(rig.scarfGroup.rotation.x, targetScarfRx, 12, safeDt);
    rig.scarfGroup.rotation.y = THREE.MathUtils.damp(rig.scarfGroup.rotation.y, targetScarfRy, 12, safeDt);
  }
}

export function buildCoinMesh(): THREE.Group {
  const custom = gltfRegistry.cloneCustomTemplate('coin');
  if (custom) return custom.scene;

  const g = new THREE.Group();
  const rim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.42, 0.11, 20),
    makeMat('#FACC15', 0.22, 0.78, '#F59E0B', 0.45)
  );
  rim.rotation.x = Math.PI / 2;
  const inner = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.28, 0.13, 14),
    makeMat('#FEF08A', 0.18, 0.65, '#FDE047', 0.65)
  );
  inner.rotation.x = Math.PI / 2;
  g.add(rim, inner);
  return g;
}

export function buildPowerupMesh(colorHex: string): THREE.Group {
  const g = new THREE.Group();
  const core = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.42, 0),
    makeMat(colorHex, 0.2, 0.4, colorHex, 0.85)
  );
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.58, 0.045, 8, 24),
    makeMat('#FFFFFF', 0.2, 0.3, colorHex, 0.7)
  );
  ring.rotation.x = Math.PI / 3;
  g.add(core, ring);
  return g;
}

export function buildObstacleMesh(kind: 'barrier' | 'roadblock' | 'bus' | 'train' | 'moving'): THREE.Group {
  if (kind === 'barrier') {
    const custom = gltfRegistry.cloneCustomTemplate('barrier');
    if (custom) return custom.scene;
  } else if (kind === 'bus') {
    const custom = gltfRegistry.cloneCustomTemplate('bus');
    if (custom) return custom.scene;
  } else if (kind === 'train') {
    const custom = gltfRegistry.cloneCustomTemplate('train');
    if (custom) return custom.scene;
  }

  const g = new THREE.Group();

  if (kind === 'barrier') {
    // Low hurdle: jump over
    const postMat = makeMat('#334155', 0.5, 0.4);
    const barMat = makeMat('#F97316', 0.35, 0.2, '#EF4444', 0.35);
    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.05, 0.18), postMat);
    legL.position.set(-0.85, 0.525, 0);
    const legR = legL.clone();
    legR.position.x = 0.85;
    const beam = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.36, 0.22), barMat);
    beam.position.set(0, 0.88, 0);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.1, 0.24), makeMat('#FACC15', 0.3, 0.2, '#FACC15', 0.4));
    stripe.position.set(0, 0.88, 0);
    [legL, legR, beam].forEach((m) => (m.castShadow = true));
    g.add(legL, legR, beam, stripe);
    return g;
  }

  if (kind === 'roadblock') {
    // High overhead sign: roll/slide under
    const postMat = makeMat('#475569', 0.45, 0.45);
    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.35, 0.22), postMat);
    legL.position.set(-0.9, 1.175, 0);
    const legR = legL.clone();
    legR.position.x = 0.9;
    const board = new THREE.Mesh(new THREE.BoxGeometry(2.05, 1.05, 0.32), makeMat('#E11D48', 0.3, 0.2, '#FB7185', 0.35));
    board.position.set(0, 1.88, 0);
    const arrow = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.16, 0.34), makeMat('#F8FAFC', 0.2, 0.1, '#FFFFFF', 0.4));
    arrow.position.set(0, 1.68, 0);
    [legL, legR, board].forEach((m) => (m.castShadow = true));
    g.add(legL, legR, board, arrow);
    return g;
  }

  if (kind === 'bus') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.05, 2.55, 6.2), makeMat('#0284C7', 0.32, 0.35));
    body.position.y = 1.45;
    body.castShadow = true;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.18, 5.8), makeMat('#F8FAFC', 0.4, 0.1));
    roof.position.y = 2.75;
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.95, 0.12), makeMat('#0F172A', 0.1, 0.7, '#38BDF8', 0.25));
    windshield.position.set(0, 1.95, 3.08);
    const headlightMat = makeMat('#FEF08A', 0.2, 0.2, '#FDE047', 1.1);
    const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.1), headlightMat);
    hlL.position.set(-0.68, 0.72, 3.1);
    const hlR = hlL.clone();
    hlR.position.x = 0.68;
    const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.24, 12);
    const wheelMat = makeMat('#09090B', 0.75, 0.2);
    [-1.8, 1.8].forEach((wz) => {
      [-0.95, 0.95].forEach((wx) => {
        const w = new THREE.Mesh(wheelGeo, wheelMat);
        w.rotation.z = Math.PI / 2;
        w.position.set(wx, 0.42, wz);
        g.add(w);
      });
    });
    g.add(body, roof, windshield, hlL, hlR);
    return g;
  }

  if (kind === 'train') {
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.85, 8.8), makeMat('#1E293B', 0.28, 0.55));
    chassis.position.y = 1.55;
    chassis.castShadow = true;
    const nose = new THREE.Mesh(new THREE.BoxGeometry(2.02, 2.2, 0.9), makeMat('#38BDF8', 0.25, 0.4, '#0EA5E9', 0.35));
    nose.position.set(0, 1.32, 4.55);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.28, 8.85), makeMat('#F97316', 0.3, 0.3, '#F97316', 0.55));
    stripe.position.set(0, 1.4, 0);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.85, 0.14), makeMat('#020617', 0.1, 0.8, '#67E8F9', 0.45));
    glass.position.set(0, 2.0, 5.0);
    g.add(chassis, nose, stripe, glass);
    return g;
  }

  // moving obstacle: hovering drone pod
  const pod = new THREE.Mesh(new THREE.SphereGeometry(0.75, 16, 14), makeMat('#A855F7', 0.28, 0.5, '#EC4899', 0.45));
  pod.position.y = 1.05;
  pod.scale.set(1.2, 0.85, 1.1);
  pod.castShadow = true;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.08, 8, 20), makeMat('#38BDF8', 0.2, 0.4, '#38BDF8', 0.8));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 1.05;
  g.add(pod, ring);
  return g;
}

// ============================================================
// ROBLOX-STYLE GREEN WORLD PROPS (Trees, Sawah, Clouds) & MOTOCROSS BIKE
// ============================================================

export function buildRobloxTreeMesh(variant = 0): THREE.Group {
  const g = new THREE.Group();
  const trunkMat = makeMat(variant % 2 === 0 ? '#78350F' : '#6B3410', 0.85, 0.02);
  const leafDark = makeMat('#15803D', 0.72, 0.02);
  const leafMid = makeMat('#22C55E', 0.68, 0.02);
  const leafBright = makeMat('#4ADE80', 0.62, 0.02);

  if (variant % 2 === 0) {
    // Classic chunky Roblox oak tree
    const trunk = new THREE.Mesh(new THREE.BoxGeometry(0.68, 2.8, 0.68), trunkMat);
    trunk.position.y = 1.4;
    trunk.castShadow = true;
    const c1 = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.4, 2.6), leafDark);
    c1.position.y = 3.2;
    c1.castShadow = true;
    const c2 = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.2, 2.1), leafMid);
    c2.position.y = 4.25;
    c2.castShadow = true;
    const c3 = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.85, 1.3), leafBright);
    c3.position.y = 5.05;
    g.add(trunk, c1, c2, c3);
  } else {
    // Tiered Roblox mountain pine tree
    const trunk = new THREE.Mesh(new THREE.BoxGeometry(0.58, 2.2, 0.58), trunkMat);
    trunk.position.y = 1.1;
    trunk.castShadow = true;
    const p1 = new THREE.Mesh(new THREE.BoxGeometry(2.9, 1.1, 2.9), leafDark);
    p1.position.y = 2.4;
    const p2 = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.1, 2.2), leafMid);
    p2.position.y = 3.45;
    const p3 = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.0, 1.4), leafBright);
    p3.position.y = 4.45;
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.8, 0.7), leafBright);
    tip.position.y = 5.25;
    g.add(trunk, p1, p2, p3, tip);
  }
  return g;
}

export function buildRobloxSawahPatchMesh(w = 14, d = 12): THREE.Group {
  const g = new THREE.Group();
  // Earthen bund border (pematang sawah)
  const bundMat = makeMat('#65A30D', 0.85, 0.02);
  const soilMat = makeMat('#713F12', 0.9, 0.02);
  const waterMat = makeMat('#38BDF8', 0.16, 0.15, '#0284C7', 0.1);
  const paddyGreen = makeMat('#4ADE80', 0.72, 0.02);
  const paddyLime = makeMat('#84CC16', 0.72, 0.02);

  const base = new THREE.Mesh(new THREE.BoxGeometry(w, 0.8, d), soilMat);
  base.position.y = -0.4;
  base.receiveShadow = true;

  // Glossy flooded terrace water sheet
  const water = new THREE.Mesh(new THREE.BoxGeometry(w - 0.8, 0.12, d - 0.8), waterMat);
  water.position.y = 0.02;
  water.receiveShadow = true;

  // Raised green bund rims
  const rimN = new THREE.Mesh(new THREE.BoxGeometry(w, 0.34, 0.55), bundMat);
  rimN.position.set(0, 0.17, -d * 0.5 + 0.28);
  const rimS = rimN.clone();
  rimS.position.z = d * 0.5 - 0.28;
  const rimW = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.34, d), bundMat);
  rimW.position.set(-w * 0.5 + 0.28, 0.17, 0);
  const rimE = rimW.clone();
  rimE.position.x = w * 0.5 - 0.28;

  g.add(base, water, rimN, rimS, rimW, rimE);

  // Neatly aligned blocky green rice rows (tanaman padi hijau!)
  const rows = Math.max(3, Math.floor((d - 2.2) / 1.8));
  for (let r = 0; r < rows; r += 1) {
    const rz = -d * 0.5 + 1.6 + r * 1.8;
    const strip = new THREE.Mesh(
      new THREE.BoxGeometry(w - 2.0, 0.28, 0.52),
      r % 2 === 0 ? paddyGreen : paddyLime
    );
    strip.position.set(0, 0.18, rz);
    g.add(strip);
  }
  return g;
}

export function buildRobloxCloudMesh(): THREE.Group {
  const g = new THREE.Group();
  const cloudMat = new THREE.MeshStandardMaterial({
    color: '#F8FAFC',
    roughness: 0.9,
    metalness: 0.0,
    emissive: '#E0F2FE',
    emissiveIntensity: 0.18,
  });
  const b1 = new THREE.Mesh(new THREE.BoxGeometry(5.5, 1.4, 3.2), cloudMat);
  const b2 = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.6, 2.6), cloudMat);
  b2.position.set(-0.8, 1.0, 0);
  const b3 = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.2, 2.2), cloudMat);
  b3.position.set(1.4, 0.75, 0.2);
  g.add(b1, b2, b3);
  return g;
}

export interface MotocrossBikeRig {
  group: THREE.Group;
  frontWheel: THREE.Group;
  rearWheel: THREE.Group;
  riderSeat: THREE.Group;
}

export function buildMotocrossBikeMesh(accentHex = '#F97316'): MotocrossBikeRig {
  const group = new THREE.Group();
  const tireMat = makeMat('#111827', 0.88, 0.05);
  const rimMat = makeMat('#CBD5E1', 0.25, 0.82);
  const frameMat = makeMat(accentHex, 0.26, 0.22, accentHex, 0.15);
  const darkMetal = makeMat('#1E293B', 0.38, 0.68);
  const seatMat = makeMat('#0F172A', 0.75, 0.06);
  const whiteMat = makeMat('#F8FAFC', 0.3, 0.08);
  const lampMat = makeMat('#FEF08A', 0.15, 0.2, '#FACC15', 0.9);

  const makeWheel = (zPos: number) => {
    const wg = new THREE.Group();
    wg.position.set(0, 0.56, zPos);
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.28, 16), tireMat);
    tire.rotation.z = Math.PI / 2;
    tire.castShadow = true;
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.31, 12), rimMat);
    rim.rotation.z = Math.PI / 2;
    // Knobby dirt-bike spokes/treads so spinning reads super clearly!
    for (let i = 0; i < 8; i += 1) {
      const ang = (i / 8) * Math.PI * 2;
      const knob = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.1, 0.1), tireMat);
      knob.position.set(0, Math.sin(ang) * 0.56, Math.cos(ang) * 0.56);
      knob.rotation.x = -ang;
      wg.add(knob);
    }
    wg.add(tire, rim);
    return wg;
  };

  // Forward of bike is +Z (matching all CharacterRig forward convention!)
  const frontWheel = makeWheel(1.12);
  const rearWheel = makeWheel(-1.05);
  group.add(frontWheel, rearWheel);

  // Chassis & Engine block
  const engine = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.44, 0.76), darkMetal);
  engine.position.set(0, 0.74, -0.05);
  engine.castShadow = true;
  const skidPlate = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.1, 0.78), rimMat);
  skidPlate.position.set(0, 0.52, -0.02);
  const bodyCore = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.32, 1.45), frameMat);
  bodyCore.position.set(0, 1.04, -0.05);
  bodyCore.castShadow = true;
  const tank = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.34, 0.56), whiteMat);
  tank.position.set(0, 1.18, 0.32);
  tank.rotation.x = 0.28;
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.16, 0.92), seatMat);
  seat.position.set(0, 1.14, -0.34);
  group.add(engine, skidPlate, bodyCore, tank, seat);

  // High front/rear motocross fenders
  const frontFender = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.08, 0.72), frameMat);
  frontFender.position.set(0, 1.24, 1.1);
  frontFender.rotation.x = -0.18;
  const rearFender = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.09, 0.78), frameMat);
  rearFender.position.set(0, 1.2, -1.16);
  rearFender.rotation.x = 0.22;
  group.add(frontFender, rearFender);

  // Front suspension forks, number plate & headlight
  [-0.2, 0.2].forEach((fx) => {
    const fork = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.98, 0.09), rimMat);
    fork.position.set(fx, 1.02, 0.96);
    fork.rotation.x = -0.32;
    group.add(fork);
  });
  const handleBar = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.075, 0.085), darkMetal);
  handleBar.position.set(0, 1.56, 0.68);
  const gripL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.095, 0.1), frameMat);
  gripL.position.set(-0.46, 1.56, 0.68);
  const gripR = gripL.clone();
  gripR.position.x = 0.46;
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.32, 0.08), whiteMat);
  plate.position.set(0, 1.44, 0.85);
  const headlight = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.08), lampMat);
  headlight.position.set(0, 1.42, 0.9);
  group.add(handleBar, gripL, gripR, plate, headlight);

  // Twin side exhaust muffler pipe
  const muffler = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, 0.82, 10), rimMat);
  muffler.rotation.x = Math.PI / 2 - 0.24;
  muffler.position.set(0.26, 0.98, -0.82);
  group.add(muffler);

  // Rider mount sits right above the motocross seat facing +Z
  const riderSeat = new THREE.Group();
  riderSeat.position.set(0, 0.82, -0.18);
  group.add(riderSeat);

  return { group, frontWheel, rearWheel, riderSeat };
}

export interface SportsCarRig {
  group: THREE.Group;
  wheels: THREE.Mesh[];
  riderSeat: THREE.Group;
}

export function buildSportsCarMesh(bodyHex = '#EF4444'): SportsCarRig {
  const group = new THREE.Group();
  const bodyMat = makeMat(bodyHex, 0.22, 0.45);
  const darkMat = makeMat('#0F172A', 0.45, 0.5);
  const glassMat = makeMat('#020617', 0.08, 0.85, '#38BDF8', 0.16);
  const tireMat = makeMat('#111827', 0.82, 0.08);
  const rimMat = makeMat('#E2E8F0', 0.2, 0.88);
  const hlMat = makeMat('#FEF08A', 0.1, 0.2, '#FDE047', 1.15);
  const tlMat = makeMat('#EF4444', 0.1, 0.2, '#EF4444', 0.95);
  const stripeMat = makeMat('#F8FAFC', 0.26, 0.25);

  // Lower sculpted body (+Z is forward!)
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.62, 4.55), bodyMat);
  chassis.position.set(0, 0.64, 0);
  chassis.castShadow = true;

  // Racing stripe along hood & roof
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.64, 4.57), stripeMat);
  stripe.position.set(0, 0.65, 0);

  // Sloped hood & cabin
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.56, 2.05), bodyMat);
  cabin.position.set(0, 1.18, -0.22);
  cabin.castShadow = true;
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.48, 2.12), glassMat);
  windshield.position.set(0, 1.17, -0.22);

  // Aggressive rear wing spoiler
  const wing = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.1, 0.46), darkMat);
  wing.position.set(0, 1.32, -1.98);
  const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.42, 0.24), darkMat);
  wingL.position.set(-0.72, 1.1, -1.98);
  const wingR = wingL.clone();
  wingR.position.x = 0.72;

  // Headlights & Taillights
  const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.18, 0.1), hlMat);
  hlL.position.set(-0.72, 0.68, 2.28);
  const hlR = hlL.clone();
  hlR.position.x = 0.72;
  const tlL = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.18, 0.1), tlMat);
  tlL.position.set(-0.68, 0.7, -2.28);
  const tlR = tlL.clone();
  tlR.position.x = 0.68;

  // 4 Wheels with shiny rims
  const wheels: THREE.Mesh[] = [];
  const wheelGeo = new THREE.CylinderGeometry(0.44, 0.44, 0.34, 16);
  const rimGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.36, 10);
  const coords: Array<[number, number]> = [
    [-1.08, 1.38],
    [1.08, 1.38],
    [-1.08, -1.36],
    [1.08, -1.36],
  ];
  for (const [wx, wz] of coords) {
    const w = new THREE.Mesh(wheelGeo, tireMat);
    w.rotation.z = Math.PI / 2;
    w.position.set(wx, 0.44, wz);
    w.castShadow = true;
    const r = new THREE.Mesh(rimGeo, rimMat);
    r.rotation.z = Math.PI / 2;
    w.add(r);
    wheels.push(w);
    group.add(w);
  }

  // Twin exhaust tips
  const exL = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.28, 8), rimMat);
  exL.rotation.x = Math.PI / 2;
  exL.position.set(-0.52, 0.38, -2.3);
  const exR = exL.clone();
  exR.position.x = 0.52;

  const riderSeat = new THREE.Group();
  riderSeat.position.set(0, 0.6, -0.15);

  group.add(chassis, stripe, cabin, windshield, wing, wingL, wingR, hlL, hlR, tlL, tlR, exL, exR, riderSeat);
  return { group, wheels, riderSeat };
}

export interface AirplaneRig {
  group: THREE.Group;
  propeller: THREE.Group;
  riderSeat: THREE.Group;
}

export function buildAirplaneMesh(bodyHex = '#FACC15'): AirplaneRig {
  const group = new THREE.Group();
  const bodyMat = makeMat(bodyHex, 0.28, 0.32);
  const accentMat = makeMat('#EF4444', 0.3, 0.28);
  const metalMat = makeMat('#CBD5E1', 0.24, 0.78);
  const glassMat = makeMat('#0F172A', 0.08, 0.88, '#38BDF8', 0.28);
  const wheelMat = makeMat('#111827', 0.82, 0.08);

  // Fuselage (+Z is nose forward!)
  const fuselage = new THREE.Mesh(new THREE.BoxGeometry(1.45, 1.38, 6.2), bodyMat);
  fuselage.position.set(0, 1.55, -0.1);
  fuselage.castShadow = true;

  const nose = new THREE.Mesh(new THREE.BoxGeometry(1.36, 1.24, 0.9), accentMat);
  nose.position.set(0, 1.52, 3.25);

  // Cockpit canopy
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.72, 2.1), glassMat);
  canopy.position.set(0, 2.45, 0.2);

  // Wide main stunt wings
  const mainWing = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.24, 2.15), bodyMat);
  mainWing.position.set(0, 1.88, 0.65);
  mainWing.castShadow = true;
  const wingStripeL = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.27, 2.18), accentMat);
  wingStripeL.position.set(-4.2, 1.88, 0.65);
  const wingStripeR = wingStripeL.clone();
  wingStripeR.position.x = 4.2;

  // Tail fin & horizontal stabilizer
  const tailH = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.2, 1.15), accentMat);
  tailH.position.set(0, 1.72, -2.95);
  const tailV = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.95, 1.25), accentMat);
  tailV.position.set(0, 2.55, -2.95);

  // Spinning nose propeller
  const propeller = new THREE.Group();
  propeller.position.set(0, 1.52, 3.82);
  const hub = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.48, 12), metalMat);
  hub.rotation.x = Math.PI / 2;
  const blade1 = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.2, 0.08), metalMat);
  const blade2 = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.6, 0.08), metalMat);
  propeller.add(hub, blade1, blade2);

  // Fixed landing gear wheels
  [-1.05, 1.05].forEach((gx) => {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.0, 0.16), metalMat);
    strut.position.set(gx, 0.85, 1.05);
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.24, 12), wheelMat);
    w.rotation.z = Math.PI / 2;
    w.position.set(gx, 0.36, 1.05);
    group.add(strut, w);
  });
  const tailWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.18, 10), wheelMat);
  tailWheel.rotation.z = Math.PI / 2;
  tailWheel.position.set(0, 0.62, -2.8);
  const tailStrut = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.65, 0.1), metalMat);
  tailStrut.position.set(0, 0.95, -2.8);

  const riderSeat = new THREE.Group();
  riderSeat.position.set(0, 1.5, 0.15);

  group.add(fuselage, nose, canopy, mainWing, wingStripeL, wingStripeR, tailH, tailV, propeller, tailWheel, tailStrut, riderSeat);
  return { group, propeller, riderSeat };
}

export function createEmojiBubbleSprite(emoji: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  // White glossy speech bubble circle
  ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
  ctx.beginPath();
  ctx.arc(128, 114, 92, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#F59E0B';
  ctx.stroke();

  // Bubble pointer tail
  ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
  ctx.beginPath();
  ctx.moveTo(106, 198);
  ctx.lineTo(150, 198);
  ctx.lineTo(128, 240);
  ctx.closePath();
  ctx.fill();

  ctx.font = '112px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(emoji, 128, 118);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.65, 1.65, 1);
  return sprite;
}

export function createNameTagSprite(name: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 64);

  ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
  ctx.beginPath();
  ctx.roundRect(16, 10, 224, 44, 18);
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#38BDF8';
  ctx.stroke();

  ctx.fillStyle = '#F8FAFC';
  ctx.font = 'bold 26px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name.slice(0, 14), 128, 33);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.4, 0.6, 1);
  return sprite;
}

export function buildSpiderBugMesh(): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = makeMat('#09090B', 0.25, 0.35, '#DC2626', 0.45);
  const glowMat = makeMat('#EF4444', 0.15, 0.2, '#EF4444', 1.4);
  const cyanMat = makeMat('#38BDF8', 0.15, 0.2, '#38BDF8', 1.2);

  const abdomen = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 12), bodyMat);
  abdomen.position.set(0, 0.12, -0.18);
  abdomen.scale.set(1, 0.8, 1.25);
  const thorax = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), bodyMat);
  thorax.position.set(0, 0.1, 0.12);
  const mark = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.04, 0.16), glowMat);
  mark.position.set(0, 0.31, -0.18);
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), cyanMat);
  eyeL.position.set(-0.06, 0.14, 0.26);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.06;

  g.add(abdomen, thorax, mark, eyeL, eyeR);
  // 8 jointed spider legs
  for (let i = 0; i < 4; i += 1) {
    const zOff = -0.12 + i * 0.11;
    [-1, 1].forEach((side) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.04, 0.04), glowMat);
      leg.position.set(side * 0.24, 0.08, zOff);
      leg.rotation.z = side * -0.45;
      leg.rotation.y = side * (i - 1.5) * 0.32;
      g.add(leg);
    });
  }
  return g;
}

export interface DragonBossRig {
  group: THREE.Group;
  body: THREE.Group;
  leftWing: THREE.Group;
  rightWing: THREE.Group;
  tail: THREE.Group;
  jaw: THREE.Mesh;
}

export function buildRobloxDragonBossMesh(): DragonBossRig {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);

  const scaleDark = makeMat('#7F1D1D', 0.4, 0.22);
  const scaleBright = makeMat('#DC2626', 0.34, 0.18, '#991B1B', 0.2);
  const bellyGold = makeMat('#FACC15', 0.32, 0.42, '#F59E0B', 0.25);
  const hornMat = makeMat('#18181B', 0.35, 0.45);
  const fireEyeMat = makeMat('#FEF08A', 0.1, 0.2, '#F97316', 1.8);
  const wingMembrane = makeMat('#991B1B', 0.5, 0.1, '#EA580C', 0.25);

  // Massive blocky Roblox torso & armored golden chest plates
  const torso = new THREE.Mesh(new THREE.BoxGeometry(4.4, 3.6, 5.8), scaleDark);
  torso.position.set(0, 4.4, 0);
  torso.castShadow = true;
  const chestCore = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.2, 0.5), fireEyeMat);
  chestCore.position.set(0, 4.4, 2.95);
  const belly = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.8, 4.8), bellyGold);
  belly.position.set(0, 2.55, 0);
  body.add(torso, chestCore, belly);

  // Blocky dorsal gold spikes along back
  for (let i = 0; i < 4; i += 1) {
    const sp = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.4, 4), bellyGold);
    sp.position.set(0, 6.7, -2.0 + i * 1.4);
    body.add(sp);
  }

  // Thick blocky legs
  [
    [-1.7, -1.6],
    [1.7, -1.6],
    [-1.7, 1.6],
    [1.7, 1.6],
  ].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.6, 1.4), scaleDark);
    leg.position.set(lx, 1.3, lz);
    leg.castShadow = true;
    const claw = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.45, 1.8), hornMat);
    claw.position.set(lx, 0.22, lz + 0.25);
    body.add(leg, claw);
  });

  // Neck + fierce blocky Dragon Head + glowing eyes + horns
  const neck = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.6, 2.2), scaleBright);
  neck.position.set(0, 6.4, 2.8);
  neck.rotation.x = 0.28;
  const skull = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.0, 3.2), scaleBright);
  skull.position.set(0, 7.6, 4.2);
  skull.castShadow = true;
  const jaw = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.7, 2.8), bellyGold);
  jaw.position.set(0, 6.45, 4.4);
  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.42, 0.22), fireEyeMat);
  eyeL.position.set(-0.92, 7.95, 5.8);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.92;
  const hornL = new THREE.Mesh(new THREE.ConeGeometry(0.36, 2.2, 5), hornMat);
  hornL.position.set(-1.1, 9.2, 3.5);
  hornL.rotation.set(-0.55, 0, 0.28);
  const hornR = new THREE.Mesh(new THREE.ConeGeometry(0.36, 2.2, 5), hornMat);
  hornR.position.set(1.1, 9.2, 3.5);
  hornR.rotation.set(-0.55, 0, -0.28);
  body.add(neck, skull, jaw, eyeL, eyeR, hornL, hornR);

  // Flapping blocky bat-dragon wings
  const leftWing = new THREE.Group();
  leftWing.position.set(-2.2, 5.8, -0.2);
  const wingArmL = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.48, 0.55), hornMat);
  wingArmL.position.set(-2.8, 0.4, 0);
  const wingWebL = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.18, 3.6), wingMembrane);
  wingWebL.position.set(-2.9, 0.1, -1.6);
  leftWing.add(wingArmL, wingWebL);

  const rightWing = new THREE.Group();
  rightWing.position.set(2.2, 5.8, -0.2);
  const wingArmR = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.48, 0.55), hornMat);
  wingArmR.position.set(2.8, 0.4, 0);
  const wingWebR = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.18, 3.6), wingMembrane);
  wingWebR.position.set(2.9, 0.1, -1.6);
  rightWing.add(wingArmR, wingWebR);
  body.add(leftWing, rightWing);

  // Articulated swinging tail
  const tail = new THREE.Group();
  tail.position.set(0, 3.8, -2.9);
  for (let i = 0; i < 4; i += 1) {
    const seg = new THREE.Mesh(
      new THREE.BoxGeometry(1.6 - i * 0.25, 1.3 - i * 0.2, 1.8),
      i === 3 ? bellyGold : scaleDark
    );
    seg.position.set(0, -i * 0.15, -0.9 - i * 1.55);
    tail.add(seg);
  }
  body.add(tail);

  return { group, body, leftWing, rightWing, tail, jaw };
}

export function buildTrainingDummyMesh(): THREE.Group {
  const g = new THREE.Group();
  const wood = makeMat('#B45309', 0.8, 0.05);
  const darkWood = makeMat('#78350F', 0.85, 0.05);
  const target = makeMat('#EF4444', 0.45, 0.1, '#DC2626', 0.25);
  const white = makeMat('#F8FAFC', 0.5, 0.05);

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.1, 0.28, 12), darkWood);
  base.position.y = 0.14;
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 2.3, 10), wood);
  post.position.y = 1.3;
  post.castShadow = true;
  const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.42, 0.95, 12), wood);
  chest.position.y = 1.65;
  chest.castShadow = true;
  const bullseye = new THREE.Mesh(new THREE.CircleGeometry(0.32, 16), target);
  bullseye.position.set(0, 1.65, 0.45);
  const bullCenter = new THREE.Mesh(new THREE.CircleGeometry(0.14, 16), white);
  bullCenter.position.set(0, 1.65, 0.46);
  const arms = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.2, 0.2), darkWood);
  arms.position.y = 1.85;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.55, 0.55), wood);
  head.position.y = 2.48;
  g.add(base, post, chest, bullseye, bullCenter, arms, head);
  return g;
}

export function buildGuideArrowMesh(): THREE.Group {
  const g = new THREE.Group();
  const arrowMat = makeMat('#FACC15', 0.2, 0.2, '#F59E0B', 1.1);
  // Shaft pointing toward +Z local so lookAt aligns directly with target!
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.16, 0.85), arrowMat);
  shaft.position.set(0, 0, -0.2);
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.68, 4), arrowMat);
  head.rotation.x = Math.PI / 2;
  head.position.set(0, 0, 0.52);
  g.add(shaft, head);
  return g;
}

export interface PedestrianRig {
  group: THREE.Group;
  bodyPivot: THREE.Group;
  head: THREE.Mesh;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
}

export function buildPedestrianMesh(shirtHex: string, pantsHex: string, skinHex = '#F5CD30'): PedestrianRig {
  const group = new THREE.Group();
  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);

  const shirtMat = makeMat(shirtHex, 0.45, 0.04);
  const pantsMat = makeMat(pantsHex, 0.55, 0.04);
  const skinMat = makeMat(skinHex, 0.35, 0.04);
  const shoeMat = makeMat('#111827', 0.55, 0.08);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.68, 0.34), shirtMat);
  torso.position.y = 1.1;
  torso.castShadow = true;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.42), skinMat);
  head.position.y = 1.72;
  head.castShadow = true;
  bodyPivot.add(torso, head);

  // Articulated hip/shoulder pivots so pedestrians never look stiff
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.17, 0.76, 0);
  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.17, 0.76, 0);
  const legGeo = new THREE.BoxGeometry(0.28, 0.58, 0.3);
  const shoeGeo = new THREE.BoxGeometry(0.29, 0.14, 0.36);
  [leftLeg, rightLeg].forEach((leg) => {
    const pant = new THREE.Mesh(legGeo, pantsMat);
    pant.position.y = -0.29;
    pant.castShadow = true;
    const shoe = new THREE.Mesh(shoeGeo, shoeMat);
    shoe.position.set(0, -0.64, 0.03);
    leg.add(pant, shoe);
  });
  bodyPivot.add(leftLeg, rightLeg);

  const leftArm = new THREE.Group();
  leftArm.position.set(-0.48, 1.4, 0);
  const rightArm = new THREE.Group();
  rightArm.position.set(0.48, 1.4, 0);
  const armGeo = new THREE.BoxGeometry(0.24, 0.46, 0.26);
  const handGeo = new THREE.BoxGeometry(0.22, 0.16, 0.24);
  [leftArm, rightArm].forEach((arm) => {
    const sleeve = new THREE.Mesh(armGeo, shirtMat);
    sleeve.position.y = -0.23;
    sleeve.castShadow = true;
    const hand = new THREE.Mesh(handGeo, skinMat);
    hand.position.y = -0.52;
    arm.add(sleeve, hand);
  });
  bodyPivot.add(leftArm, rightArm);

  return { group, bodyPivot, head, leftLeg, rightLeg, leftArm, rightArm };
}

export function animatePedestrianRig(
  rig: PedestrianRig,
  mode: 'walk' | 'panic' | 'idle',
  phase: number,
  dt: number
) {
  const safeDt = Math.min(0.06, Math.max(0.001, dt));
  let bY = 0;
  let bRx = 0;
  let bRz = 0;
  let lAx = 0;
  let rAx = 0;
  let lAz = 0.08;
  let rAz = -0.08;
  let lLx = 0;
  let rLx = 0;
  let hRz = 0;

  if (mode === 'panic') {
    const s = Math.sin(phase * 2.1);
    bY = Math.abs(Math.cos(phase * 2.1)) * 0.13;
    bRx = 0.24;
    bRz = s * 0.1;
    hRz = -s * 0.18;
    lLx = s * 1.05;
    rLx = -s * 1.05;
    lAx = -2.2 + s * 0.42;
    rAx = -2.2 - s * 0.42;
    lAz = 0.34;
    rAz = -0.34;
  } else if (mode === 'walk') {
    const s = Math.sin(phase);
    bY = Math.abs(Math.cos(phase)) * 0.055;
    bRx = 0.08;
    lLx = s * 0.68;
    rLx = -s * 0.68;
    lAx = -s * 0.56;
    rAx = s * 0.56;
  } else {
    bY = Math.sin(phase * 0.4) * 0.025;
  }

  rig.bodyPivot.position.y = THREE.MathUtils.damp(rig.bodyPivot.position.y, bY, 14, safeDt);
  rig.bodyPivot.rotation.x = THREE.MathUtils.damp(rig.bodyPivot.rotation.x, bRx, 14, safeDt);
  rig.bodyPivot.rotation.z = THREE.MathUtils.damp(rig.bodyPivot.rotation.z, bRz, 14, safeDt);
  rig.head.rotation.z = THREE.MathUtils.damp(rig.head.rotation.z, hRz, 14, safeDt);
  rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, lLx, 16, safeDt);
  rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, rLx, 16, safeDt);
  rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, lAx, 16, safeDt);
  rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, rAx, 16, safeDt);
  rig.leftArm.rotation.z = THREE.MathUtils.damp(rig.leftArm.rotation.z, lAz, 14, safeDt);
  rig.rightArm.rotation.z = THREE.MathUtils.damp(rig.rightArm.rotation.z, rAz, 14, safeDt);
}

export function buildNinjaEnemyRig(isCommander = false): CharacterRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const clothMat = makeMat(isCommander ? '#450A0A' : '#18181B', 0.45, 0.12);
  const armorMat = makeMat(isCommander ? '#DC2626' : '#334155', 0.35, 0.35);
  const sashMat = makeMat(isCommander ? '#FACC15' : '#EF4444', 0.35, 0.2, isCommander ? '#F59E0B' : '#DC2626', 0.35);
  const eyeMat = makeMat('#EF4444', 0.1, 0.2, '#EF4444', 1.6);
  const bladeMat = makeMat('#E2E8F0', 0.16, 0.88);

  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.17, 0.76, 0);
  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.17, 0.76, 0);
  [leftLeg, rightLeg].forEach((leg) => {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.56, 0.32), clothMat);
    p.position.y = -0.28;
    p.castShadow = true;
    const shin = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.36), armorMat);
    shin.position.set(0, -0.64, 0.02);
    leg.add(p, shin);
  });
  bodyPivot.add(leftLeg, rightLeg);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.7, 0.36), clothMat);
  torso.position.y = 1.12;
  torso.castShadow = true;
  const vest = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.44, 0.39), armorMat);
  vest.position.y = 1.22;
  const sash = new THREE.Mesh(new THREE.BoxGeometry(0.73, 0.1, 0.4), sashMat);
  sash.position.y = 0.84;

  // Diagonal katana sheath across the ninja's back
  const scabbard = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.05, 0.08), bladeMat);
  scabbard.position.set(0, 1.22, -0.24);
  scabbard.rotation.z = 0.55;
  bodyPivot.add(torso, vest, sash, scabbard);

  const leftArm = new THREE.Group();
  leftArm.position.set(-0.48, 1.4, 0);
  const rightArm = new THREE.Group();
  rightArm.position.set(0.48, 1.4, 0);
  [leftArm, rightArm].forEach((arm, idx) => {
    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.48, 0.28), clothMat);
    sleeve.position.y = -0.2;
    sleeve.castShadow = true;
    const wrap = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.3), sashMat);
    wrap.position.y = -0.45;
    arm.add(sleeve, wrap);
    if (idx === 1) {
      const katana = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.82), bladeMat);
      katana.position.set(0, -0.54, 0.38);
      arm.add(katana);
    }
  });
  bodyPivot.add(leftArm, rightArm);

  const head = new THREE.Group();
  head.position.set(0, 1.72, 0);
  const hood = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.48, 0.5), clothMat);
  hood.castShadow = true;
  const band = new THREE.Mesh(new THREE.BoxGeometry(0.53, 0.1, 0.53), sashMat);
  band.position.y = 0.12;
  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.04), eyeMat);
  eyeL.position.set(-0.11, 0.04, 0.25);
  eyeL.rotation.z = -0.18;
  const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.04), eyeMat);
  eyeR.position.set(0.11, 0.04, 0.25);
  eyeR.rotation.z = 0.18;
  const bandTail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.4, 0.05), sashMat);
  bandTail.position.set(0.12, 0.02, -0.32);
  bandTail.rotation.x = 0.45;
  head.add(hood, band, eyeL, eyeR, bandTail);
  bodyPivot.add(head);

  if (isCommander) {
    root.scale.setScalar(1.32);
  }

  return {
    root,
    bodyPivot,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    hoverboardMount: new THREE.Group(),
    shieldMesh: new THREE.Mesh(),
    mixer: null,
    clips: new Map(),
    activeClipName: '',
  };
}

function buildVenomParts(
  bodyPivot: THREE.Group,
  primaryHex: string,
  secondaryHex: string,
  accentHex: string,
  isGhost: boolean
): { head: THREE.Group; leftArm: THREE.Group; rightArm: THREE.Group; leftLeg: THREE.Group; rightLeg: THREE.Group } {
  const symMat = makeMat(primaryHex, 0.18, 0.36, secondaryHex, 0.22);
  const emblemMat = makeMat(accentHex, 0.2, 0.15, accentHex, 0.72);
  const tendrilMat = makeMat(secondaryHex, 0.22, 0.25, primaryHex === '#991b1b' ? '#EF4444' : '#38BDF8', 0.28);
  const tongueMat = makeMat('#E11D48', 0.25, 0.1, '#BE123C', 0.3);
  if (isGhost) {
    symMat.transparent = true;
    symMat.opacity = 0.45;
  }

  // Muscular wide legs
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.22, 0.82, 0);
  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.22, 0.82, 0);
  [leftLeg, rightLeg].forEach((leg) => {
    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.42, 0.4), symMat);
    thigh.position.y = -0.21;
    thigh.castShadow = !isGhost;
    const shin = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.34, 0.38), symMat);
    shin.position.y = -0.56;
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.16, 0.48), symMat);
    foot.position.set(0, -0.74, 0.05);
    leg.add(thigh, shin, foot);
  });
  bodyPivot.add(leftLeg, rightLeg);

  // Towering broad symbiote torso + huge jagged white spider chest & back emblem
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.86, 0.48), symMat);
  torso.position.y = 1.24;
  torso.castShadow = !isGhost;
  bodyPivot.add(torso);

  const spiderCore = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.28, 0.05), emblemMat);
  spiderCore.position.set(0, 1.32, 0.245);
  const spiderBack = spiderCore.clone();
  spiderBack.position.set(0, 1.32, -0.245);
  const legPairs: Array<[number, number, number]> = [
    [0.14, 0.36, 0.5],
    [0.04, 0.38, 0.22],
    [-0.06, 0.36, -0.18],
    [-0.16, 0.32, -0.52],
  ];
  legPairs.forEach(([yOff, w, rot]) => {
    const l = new THREE.Mesh(new THREE.BoxGeometry(w, 0.055, 0.045), emblemMat);
    l.position.set(-0.24, 1.32 + yOff, 0.248);
    l.rotation.z = rot;
    const r = l.clone();
    r.position.x = 0.24;
    r.rotation.z = -rot;
    const bl = l.clone();
    bl.position.z = -0.248;
    const br = r.clone();
    br.position.z = -0.248;
    bodyPivot.add(l, r, bl, br);
  });
  bodyPivot.add(spiderCore, spiderBack);

  // Huge muscular symbiote arms + shoulder tendrils
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.66, 1.56, 0);
  const rightArm = new THREE.Group();
  rightArm.position.set(0.66, 1.56, 0);
  [leftArm, rightArm].forEach((arm, idx) => {
    const shoulder = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.36, 0.44), symMat);
    shoulder.position.y = -0.12;
    shoulder.castShadow = !isGhost;
    const forearm = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.44, 0.4), symMat);
    forearm.position.y = -0.46;
    const vein = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.08, 0.42), emblemMat);
    vein.position.y = -0.58;
    const fist = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.22, 0.38), symMat);
    fist.position.y = -0.72;
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.36, 4), tendrilMat);
    spike.position.set(idx === 0 ? -0.16 : 0.16, 0.14, -0.12);
    spike.rotation.z = idx === 0 ? 0.6 : -0.6;
    arm.add(shoulder, forearm, vein, fist, spike);
  });
  bodyPivot.add(leftArm, rightArm);

  // Fierce Venom head + huge curved angry white eyes + jagged white grin!
  const head = new THREE.Group();
  head.position.set(0, 1.94, 0);
  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.56, 0.56), symMat);
  skull.castShadow = !isGhost;
  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.05), emblemMat);
  eyeL.position.set(-0.14, 0.1, 0.27);
  eyeL.rotation.z = -0.35;
  const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.05), emblemMat);
  eyeR.position.set(0.14, 0.1, 0.27);
  eyeR.rotation.z = 0.35;
  const grin = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.09, 0.05), emblemMat);
  grin.position.set(0, -0.12, 0.27);
  const tongue = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.07, 0.22), tongueMat);
  tongue.position.set(0.04, -0.14, 0.35);
  tongue.rotation.x = 0.25;
  head.add(skull, eyeL, eyeR, grin, tongue);
  bodyPivot.add(head);

  return { head, leftArm, rightArm, leftLeg, rightLeg };
}

export function buildBurgerMesh(): THREE.Group {
  const g = new THREE.Group();
  const bun = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.1, 12), makeMat('#D97706', 0.7, 0.05));
  bun.position.y = 0.05;
  const patty = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.09, 12), makeMat('#451A03', 0.85, 0.05));
  patty.position.y = 0.13;
  const cheese = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.035, 0.42), makeMat('#FACC15', 0.4, 0.05));
  cheese.position.y = 0.185;
  const lettuce = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.045, 10), makeMat('#22C55E', 0.65, 0.05));
  lettuce.position.y = 0.22;
  const topBun = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), makeMat('#F59E0B', 0.65, 0.05));
  topBun.position.y = 0.24;
  g.add(bun, patty, cheese, lettuce, topBun);
  return g;
}

export function buildColaCanMesh(): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.34, 12), makeMat('#DC2626', 0.22, 0.65));
  const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.114, 0.114, 0.06, 12), makeMat('#F8FAFC', 0.25, 0.4));
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.108, 0.108, 0.03, 12), makeMat('#E2E8F0', 0.18, 0.9));
  top.position.y = 0.175;
  g.add(body, stripe, top);
  return g;
}

export function buildStreetLampMesh(height = 15.5): THREE.Group {
  const g = new THREE.Group();
  const poleMat = makeMat('#334155', 0.4, 0.72);
  const bulbMat = makeMat('#FEF08A', 0.15, 0.1, '#FACC15', 1.9);

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.6, 0.8, 8), poleMat);
  base.position.y = 0.4;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, height, 8), poleMat);
  pole.position.y = height * 0.5;
  pole.castShadow = true;
  const arm = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.22, 0.22), poleMat);
  arm.position.set(1.2, height - 0.15, 0);
  const lampHead = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.28, 0.65), poleMat);
  lampHead.position.set(2.3, height - 0.22, 0);
  const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.18, 0.5), bulbMat);
  bulb.position.set(2.3, height - 0.36, 0);
  g.add(base, pole, arm, lampHead, bulb);
  return g;
}

export function buildBurgerStandMesh(): THREE.Group {
  const g = new THREE.Group();
  const wallMat = makeMat('#FEF3C7', 0.75, 0.05);
  const redMat = makeMat('#DC2626', 0.4, 0.15);
  const whiteMat = makeMat('#F8FAFC', 0.5, 0.05);
  const counterMat = makeMat('#92400E', 0.8, 0.05);

  const base = new THREE.Mesh(new THREE.BoxGeometry(5.6, 3.6, 3.4), wallMat);
  base.position.y = 1.8;
  base.castShadow = true;
  const counter = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.25, 1.3), counterMat);
  counter.position.set(0, 1.35, 1.85);
  const awning = new THREE.Mesh(new THREE.BoxGeometry(6.1, 0.55, 2.0), redMat);
  awning.position.set(0, 3.35, 1.5);
  awning.rotation.x = 0.28;
  // White awning stripes
  for (let i = -2; i <= 2; i += 2) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.57, 2.02), whiteMat);
    s.position.set(i * 1.15, 3.35, 1.5);
    s.rotation.x = 0.28;
    g.add(s);
  }
  const giantBurger = buildBurgerMesh();
  giantBurger.position.set(0, 3.85, 0);
  giantBurger.scale.setScalar(3.4);

  const colaDecor = buildColaCanMesh();
  colaDecor.position.set(1.6, 1.7, 1.9);
  colaDecor.scale.setScalar(1.3);
  const burgerDecor = buildBurgerMesh();
  burgerDecor.position.set(-1.1, 1.48, 1.9);
  burgerDecor.scale.setScalar(1.2);

  g.add(base, counter, awning, giantBurger, colaDecor, burgerDecor);
  return g;
}

// ============================================================
// BESPOKE PARODY MARVEL HERO COMPOSITE BUILDERS (3-12 PARTS)
// ============================================================

function makeHeroMat(hex: string, rough = 0.34, metal = 0.18, emissive?: string, eInt = 0, isGhost = false) {
  const m = makeMat(hex, rough, metal, emissive, eInt);
  if (isGhost) {
    m.transparent = true;
    m.opacity = 0.44;
    m.emissive = new THREE.Color('#38BDF8');
    m.emissiveIntensity = 0.55;
  }
  return m;
}

function buildCtenAmartaParts(
  bodyPivot: THREE.Group,
  primaryHex: string,
  secondaryHex: string,
  accentHex: string,
  isGhost: boolean
) {
  const blueMat = makeHeroMat(primaryHex, 0.34, 0.18, undefined, 0, isGhost);
  const redMat = makeHeroMat(secondaryHex, 0.34, 0.14, undefined, 0, isGhost);
  const whiteMat = makeHeroMat(accentHex, 0.3, 0.1, accentHex, 0.12, isGhost);
  const skinMat = makeHeroMat('#F2C7A0', 0.34, 0.04, undefined, 0, isGhost);
  const strapMat = makeHeroMat('#78350F', 0.55, 0.1, undefined, 0, isGhost);

  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.18, 0.78, 0);
  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.18, 0.78, 0);
  [leftLeg, rightLeg].forEach((leg) => {
    const pant = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.46, 0.34), blueMat);
    pant.position.y = -0.23;
    pant.castShadow = !isGhost;
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.32, 0.4), redMat);
    boot.position.set(0, -0.62, 0.03);
    boot.castShadow = !isGhost;
    leg.add(pant, boot);
  });
  bodyPivot.add(leftLeg, rightLeg);

  // Star-spangled chest + vertical stripes + harness
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.74, 0.39), blueMat);
  torso.position.y = 1.15;
  torso.castShadow = !isGhost;
  const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), whiteMat);
  star.scale.set(1.1, 1.1, 0.32);
  star.position.set(0, 1.26, 0.21);
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.1, 0.41), strapMat);
  belt.position.y = 0.84;
  for (let i = -1; i <= 1; i += 1) {
    const st = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.22, 0.41), i === 0 ? whiteMat : redMat);
    st.position.set(i * 0.16, 0.99, 0);
    bodyPivot.add(st);
  }
  bodyPivot.add(torso, star, belt);

  const leftArm = new THREE.Group();
  leftArm.position.set(-0.54, 1.44, 0);
  const rightArm = new THREE.Group();
  rightArm.position.set(0.54, 1.44, 0);
  [leftArm, rightArm].forEach((arm, idx) => {
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.36, 0.32), idx === 0 ? blueMat : blueMat);
    upper.position.y = -0.18;
    upper.castShadow = !isGhost;
    const glove = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.26, 0.34), redMat);
    glove.position.y = -0.49;
    arm.add(upper, glove);
  });

  // Iconic Round Vibranium-style Shield mounted on Left Arm!
  const shieldOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.08, 24), redMat);
  shieldOuter.rotation.z = Math.PI / 2;
  shieldOuter.position.set(-0.22, -0.34, 0.08);
  const shieldMid = new THREE.Mesh(new THREE.CylinderGeometry(0.37, 0.37, 0.095, 24), whiteMat);
  shieldMid.rotation.z = Math.PI / 2;
  shieldMid.position.copy(shieldOuter.position);
  const shieldCore = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.11, 20), blueMat);
  shieldCore.rotation.z = Math.PI / 2;
  shieldCore.position.copy(shieldOuter.position);
  const shieldStar = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.16, 0.16), whiteMat);
  shieldStar.position.set(-0.22, -0.34, 0.08);
  leftArm.add(shieldOuter, shieldMid, shieldCore, shieldStar);
  bodyPivot.add(leftArm, rightArm);

  // Winged Captain Mask + Jaw
  const head = new THREE.Group();
  head.position.set(0, 1.78, 0);
  const jaw = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.2, 16), skinMat);
  jaw.position.y = -0.1;
  const helm = new THREE.Mesh(new THREE.CylinderGeometry(0.275, 0.275, 0.32, 18), blueMat);
  helm.position.y = 0.08;
  helm.castShadow = !isGhost;
  const aCrest = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.05), whiteMat);
  aCrest.position.set(0, 0.14, 0.275);
  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 0.04), whiteMat);
  eyeL.position.set(-0.1, 0.02, 0.275);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.1;
  const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.16, 0.18), whiteMat);
  wingL.position.set(-0.29, 0.14, -0.02);
  wingL.rotation.x = 0.35;
  const wingR = wingL.clone();
  wingR.position.x = 0.29;
  head.add(jaw, helm, aCrest, eyeL, eyeR, wingL, wingR);
  bodyPivot.add(head);

  return { head, leftArm, rightArm, leftLeg, rightLeg };
}

function buildHulekParts(
  bodyPivot: THREE.Group,
  primaryHex: string,
  secondaryHex: string,
  accentHex: string,
  isGhost: boolean
) {
  const skinMat = makeHeroMat(primaryHex, 0.42, 0.06, undefined, 0, isGhost);
  const shortsMat = makeHeroMat(secondaryHex, 0.65, 0.04, undefined, 0, isGhost);
  const veinMat = makeHeroMat(accentHex, 0.25, 0.15, accentHex, 0.55, isGhost);
  const hairMat = makeHeroMat('#09090B', 0.65, 0.04, undefined, 0, isGhost);

  // Massive towering Titan proportions
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.26, 0.86, 0);
  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.26, 0.86, 0);
  [leftLeg, rightLeg].forEach((leg) => {
    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.48, 0.44), shortsMat);
    thigh.position.y = -0.24;
    thigh.castShadow = !isGhost;
    const calf = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.34, 0.4), skinMat);
    calf.position.y = -0.62;
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.52), skinMat);
    foot.position.set(0, -0.78, 0.06);
    leg.add(thigh, calf, foot);
  });
  bodyPivot.add(leftLeg, rightLeg);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.92, 0.54), skinMat);
  torso.position.y = 1.32;
  torso.castShadow = !isGhost;
  const pecs = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.34, 0.12), skinMat);
  pecs.position.set(0, 1.48, 0.26);
  const shortsWaist = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.22, 0.52), shortsMat);
  shortsWaist.position.y = 0.88;
  bodyPivot.add(torso, pecs, shortsWaist);

  const leftArm = new THREE.Group();
  leftArm.position.set(-0.74, 1.66, 0);
  const rightArm = new THREE.Group();
  rightArm.position.set(0.74, 1.66, 0);
  [leftArm, rightArm].forEach((arm) => {
    const bicep = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.44, 0.46), skinMat);
    bicep.position.y = -0.18;
    bicep.castShadow = !isGhost;
    const forearm = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.42), skinMat);
    forearm.position.y = -0.56;
    const fist = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.28, 0.46), skinMat);
    fist.position.y = -0.82;
    const glowBand = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.06, 0.44), veinMat);
    glowBand.position.y = -0.5;
    arm.add(bicep, forearm, fist, glowBand);
  });
  bodyPivot.add(leftArm, rightArm);

  const head = new THREE.Group();
  head.position.set(0, 2.04, 0);
  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.54, 0.54), skinMat);
  skull.castShadow = !isGhost;
  const hair = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.18, 0.58), hairMat);
  hair.position.y = 0.24;
  const brow = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.1, 0.1), hairMat);
  brow.position.set(0, 0.11, 0.26);
  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.06, 0.04), veinMat);
  eyeL.position.set(-0.12, 0.03, 0.27);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.12;
  head.add(skull, hair, brow, eyeL, eyeR);
  bodyPivot.add(head);

  return { head, leftArm, rightArm, leftLeg, rightLeg };
}

function buildIronionParts(
  bodyPivot: THREE.Group,
  primaryHex: string,
  secondaryHex: string,
  accentHex: string,
  isGhost: boolean
) {
  const redArmor = makeHeroMat(primaryHex, 0.18, 0.85, undefined, 0, isGhost);
  const goldArmor = makeHeroMat(secondaryHex, 0.16, 0.9, undefined, 0, isGhost);
  const arcGlow = makeHeroMat(accentHex, 0.1, 0.2, accentHex, 1.8, isGhost);

  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.18, 0.78, 0);
  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.18, 0.78, 0);
  [leftLeg, rightLeg].forEach((leg) => {
    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, 0.34), goldArmor);
    thigh.position.y = -0.18;
    const shin = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.34, 0.36), redArmor);
    shin.position.y = -0.52;
    shin.castShadow = !isGhost;
    const jetBoot = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.14, 0.42), redArmor);
    jetBoot.position.set(0, -0.72, 0.04);
    leg.add(thigh, shin, jetBoot);
  });
  bodyPivot.add(leftLeg, rightLeg);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.74, 0.4), redArmor);
  torso.position.y = 1.15;
  torso.castShadow = !isGhost;
  const chestPlate = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.4, 0.44), goldArmor);
  chestPlate.position.y = 1.24;
  // Bright Glowing Arc Reactor Core
  const arcRing = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.06, 16), arcGlow);
  arcRing.rotation.x = Math.PI / 2;
  arcRing.position.set(0, 1.26, 0.22);
  // Twin back flight thrusters
  const thrusterL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.42, 0.18), goldArmor);
  thrusterL.position.set(-0.2, 1.18, -0.26);
  const thrusterR = thrusterL.clone();
  thrusterR.position.x = 0.2;
  const flameL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 0.12), arcGlow);
  flameL.position.set(-0.2, 0.94, -0.26);
  const flameR = flameL.clone();
  flameR.position.x = 0.2;
  bodyPivot.add(torso, chestPlate, arcRing, thrusterL, thrusterR, flameL, flameR);

  const leftArm = new THREE.Group();
  leftArm.position.set(-0.54, 1.44, 0);
  const rightArm = new THREE.Group();
  rightArm.position.set(0.54, 1.44, 0);
  [leftArm, rightArm].forEach((arm) => {
    const pauldron = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.24, 0.38), goldArmor);
    pauldron.position.y = -0.06;
    const armCore = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.48, 0.32), redArmor);
    armCore.position.y = -0.34;
    armCore.castShadow = !isGhost;
    const repulsor = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 0.18), arcGlow);
    repulsor.position.y = -0.61;
    arm.add(pauldron, armCore, repulsor);
  });
  bodyPivot.add(leftArm, rightArm);

  const head = new THREE.Group();
  head.position.set(0, 1.78, 0);
  const helm = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.48, 0.5), redArmor);
  helm.castShadow = !isGhost;
  const facePlate = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.38, 0.06), goldArmor);
  facePlate.position.set(0, -0.01, 0.24);
  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.05, 0.04), arcGlow);
  eyeL.position.set(-0.1, 0.04, 0.27);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.1;
  head.add(helm, facePlate, eyeL, eyeR);
  bodyPivot.add(head);

  return { head, leftArm, rightArm, leftLeg, rightLeg };
}

function buildThoorParts(
  bodyPivot: THREE.Group,
  primaryHex: string,
  secondaryHex: string,
  accentHex: string,
  isGhost: boolean
) {
  const armorMat = makeHeroMat(primaryHex, 0.26, 0.72, undefined, 0, isGhost);
  const capeMat = makeHeroMat(secondaryHex, 0.55, 0.08, undefined, 0, isGhost);
  const lightningMat = makeHeroMat(accentHex, 0.12, 0.3, accentHex, 1.4, isGhost);
  const silverMat = makeHeroMat('#E2E8F0', 0.2, 0.88, undefined, 0, isGhost);
  const skinMat = makeHeroMat('#F2C7A0', 0.34, 0.04, undefined, 0, isGhost);
  const goldHairMat = makeHeroMat('#FACC15', 0.42, 0.12, undefined, 0, isGhost);

  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.18, 0.78, 0);
  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.18, 0.78, 0);
  [leftLeg, rightLeg].forEach((leg) => {
    const legMesh = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.6, 0.34), armorMat);
    legMesh.position.y = -0.3;
    legMesh.castShadow = !isGhost;
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.2, 0.4), silverMat);
    boot.position.set(0, -0.68, 0.03);
    leg.add(legMesh, boot);
  });
  bodyPivot.add(leftLeg, rightLeg);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.74, 0.4), armorMat);
  torso.position.y = 1.15;
  torso.castShadow = !isGhost;
  bodyPivot.add(torso);

  // 6 signature glowing Asgardian breastplate discs
  for (let row = 0; row < 3; row += 1) {
    [-0.18, 0.18].forEach((dx) => {
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.04, 12), silverMat);
      disc.rotation.x = Math.PI / 2;
      disc.position.set(dx, 1.38 - row * 0.17, 0.21);
      bodyPivot.add(disc);
    });
  }

  // Flowing Crimson Cape in swayable scarfGroup!
  const scarfGroup = new THREE.Group();
  scarfGroup.position.set(0, 1.48, -0.22);
  const cape = new THREE.Mesh(new THREE.BoxGeometry(0.74, 1.05, 0.06), capeMat);
  cape.position.set(0, -0.52, -0.04);
  cape.rotation.x = 0.12;
  cape.castShadow = !isGhost;
  scarfGroup.add(cape);
  bodyPivot.add(scarfGroup);

  const leftArm = new THREE.Group();
  leftArm.position.set(-0.55, 1.44, 0);
  const rightArm = new THREE.Group();
  rightArm.position.set(0.55, 1.44, 0);
  [leftArm, rightArm].forEach((arm) => {
    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.42, 0.32), silverMat);
    sleeve.position.y = -0.2;
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.2, 0.31), skinMat);
    hand.position.y = -0.5;
    arm.add(sleeve, hand);
  });

  // Thunder Hammer (Mjolnir-parody) gripped in Right Hand!
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.56, 8), makeHeroMat('#78350F', 0.65, 0.1, undefined, 0, isGhost));
  handle.rotation.x = Math.PI / 2;
  handle.position.set(0, -0.54, 0.22);
  const hammerHead = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.44), silverMat);
  hammerHead.position.set(0, -0.54, 0.52);
  const hammerGlow = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.08, 0.36), lightningMat);
  hammerGlow.position.copy(hammerHead.position);
  rightArm.add(handle, hammerHead, hammerGlow);
  bodyPivot.add(leftArm, rightArm);

  const head = new THREE.Group();
  head.position.set(0, 1.78, 0);
  const face = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.46), skinMat);
  face.castShadow = !isGhost;
  const beard = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.16, 0.48), goldHairMat);
  beard.position.y = -0.17;
  const helm = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.22, 0.5), silverMat);
  helm.position.y = 0.16;
  const hWingL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.24, 0.16), silverMat);
  hWingL.position.set(-0.28, 0.24, -0.02);
  hWingL.rotation.z = 0.25;
  const hWingR = hWingL.clone();
  hWingR.position.x = 0.28;
  hWingR.rotation.z = -0.25;
  head.add(face, beard, helm, hWingL, hWingR);
  bodyPivot.add(head);

  return { head, leftArm, rightArm, leftLeg, rightLeg, scarfGroup };
}

function buildBlakPanterParts(
  bodyPivot: THREE.Group,
  primaryHex: string,
  secondaryHex: string,
  accentHex: string,
  isGhost: boolean
) {
  const suitMat = makeHeroMat(primaryHex, 0.28, 0.55, undefined, 0, isGhost);
  const silverMat = makeHeroMat(secondaryHex, 0.18, 0.9, undefined, 0, isGhost);
  const kineticMat = makeHeroMat(accentHex, 0.16, 0.35, accentHex, 1.2, isGhost);

  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.18, 0.78, 0);
  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.18, 0.78, 0);
  [leftLeg, rightLeg].forEach((leg) => {
    const legMesh = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.62, 0.32), suitMat);
    legMesh.position.y = -0.31;
    legMesh.castShadow = !isGhost;
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.4), kineticMat);
    boot.position.set(0, -0.7, 0.04);
    leg.add(legMesh, boot);
  });
  bodyPivot.add(leftLeg, rightLeg);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.74, 0.37), suitMat);
  torso.position.y = 1.15;
  torso.castShadow = !isGhost;
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.045, 8, 18), silverMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 1.48, 0.03);
  const chestPulse = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.09, 0.39), kineticMat);
  chestPulse.position.set(0, 1.24, 0);
  bodyPivot.add(torso, collar, chestPulse);

  const leftArm = new THREE.Group();
  leftArm.position.set(-0.52, 1.44, 0);
  const rightArm = new THREE.Group();
  rightArm.position.set(0.52, 1.44, 0);
  [leftArm, rightArm].forEach((arm) => {
    const armMesh = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.56, 0.3), suitMat);
    armMesh.position.y = -0.28;
    armMesh.castShadow = !isGhost;
    const claw1 = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.2, 0.06), silverMat);
    claw1.position.set(-0.06, -0.64, 0.08);
    const claw2 = claw1.clone();
    claw2.position.x = 0.06;
    arm.add(armMesh, claw1, claw2);
  });
  bodyPivot.add(leftArm, rightArm);

  const head = new THREE.Group();
  head.position.set(0, 1.78, 0);
  const mask = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.48, 0.48), suitMat);
  mask.castShadow = !isGhost;
  const earL = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.22, 4), suitMat);
  earL.position.set(-0.17, 0.32, -0.04);
  const earR = earL.clone();
  earR.position.x = 0.17;
  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.055, 0.04), kineticMat);
  eyeL.position.set(-0.11, 0.04, 0.25);
  eyeL.rotation.z = -0.2;
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.11;
  eyeR.rotation.z = 0.2;
  head.add(mask, earL, earR, eyeL, eyeR);
  bodyPivot.add(head);

  return { head, leftArm, rightArm, leftLeg, rightLeg };
}

function buildDokterStrenParts(
  bodyPivot: THREE.Group,
  primaryHex: string,
  secondaryHex: string,
  accentHex: string,
  isGhost: boolean
) {
  const tunicMat = makeHeroMat(primaryHex, 0.48, 0.12, undefined, 0, isGhost);
  const capeMat = makeHeroMat(secondaryHex, 0.48, 0.1, undefined, 0, isGhost);
  const magicGold = makeHeroMat(accentHex, 0.18, 0.45, accentHex, 1.35, isGhost);
  const skinMat = makeHeroMat('#F2C7A0', 0.34, 0.04, undefined, 0, isGhost);
  const hairMat = makeHeroMat('#1E293B', 0.55, 0.08, undefined, 0, isGhost);

  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.17, 0.78, 0);
  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.17, 0.78, 0);
  [leftLeg, rightLeg].forEach((leg) => {
    const pant = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.62, 0.32), tunicMat);
    pant.position.y = -0.31;
    pant.castShadow = !isGhost;
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.38), makeHeroMat('#111827', 0.5, 0.1, undefined, 0, isGhost));
    boot.position.set(0, -0.7, 0.03);
    leg.add(pant, boot);
  });
  bodyPivot.add(leftLeg, rightLeg);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.76, 0.38), tunicMat);
  torso.position.y = 1.15;
  torso.castShadow = !isGhost;
  const sash = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.11, 0.4), makeHeroMat('#0F172A', 0.6, 0.1, undefined, 0, isGhost));
  sash.position.y = 0.88;
  // Glowing Eye of Agamotto medallion
  const eyePendant = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.05, 14), magicGold);
  eyePendant.rotation.x = Math.PI / 2;
  eyePendant.position.set(0, 1.32, 0.21);
  // High Collar Cloak of Levitation inside scarfGroup!
  const scarfGroup = new THREE.Group();
  scarfGroup.position.set(0, 1.52, -0.2);
  const cloakBody = new THREE.Mesh(new THREE.BoxGeometry(0.78, 1.08, 0.07), capeMat);
  cloakBody.position.set(0, -0.52, -0.05);
  cloakBody.rotation.x = 0.14;
  cloakBody.castShadow = !isGhost;
  const collarL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.3, 0.26), capeMat);
  collarL.position.set(-0.34, 0.14, 0.14);
  const collarR = collarL.clone();
  collarR.position.x = 0.34;
  scarfGroup.add(cloakBody, collarL, collarR);
  bodyPivot.add(torso, sash, eyePendant, scarfGroup);

  const leftArm = new THREE.Group();
  leftArm.position.set(-0.52, 1.44, 0);
  const rightArm = new THREE.Group();
  rightArm.position.set(0.52, 1.44, 0);
  [leftArm, rightArm].forEach((arm) => {
    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.46, 0.3), tunicMat);
    sleeve.position.y = -0.22;
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.18, 0.28), skinMat);
    hand.position.y = -0.52;
    const spellRing = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.025, 6, 18), magicGold);
    spellRing.rotation.x = Math.PI / 2;
    spellRing.position.y = -0.56;
    arm.add(sleeve, hand, spellRing);
  });
  bodyPivot.add(leftArm, rightArm);

  const head = new THREE.Group();
  head.position.set(0, 1.78, 0);
  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.46), skinMat);
  skull.castShadow = !isGhost;
  const hair = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.18, 0.5), hairMat);
  hair.position.y = 0.2;
  const streakL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.2), makeHeroMat('#CBD5E1', 0.4, 0.1, undefined, 0, isGhost));
  streakL.position.set(-0.23, 0.14, 0.06);
  const streakR = streakL.clone();
  streakR.position.x = 0.23;
  const goatee = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.06), hairMat);
  goatee.position.set(0, -0.16, 0.24);
  head.add(skull, hair, streakL, streakR, goatee);
  bodyPivot.add(head);

  return { head, leftArm, rightArm, leftLeg, rightLeg, scarfGroup };
}

function buildCustomMarvelHeroParts(
  characterId: CharacterId,
  bodyPivot: THREE.Group,
  primaryHex: string,
  secondaryHex: string,
  accentHex: string,
  isGhost: boolean
) {
  const isArmored =
    characterId === 'warmachine' ||
    characterId === 'antman' ||
    characterId === 'wasp' ||
    characterId === 'vision' ||
    characterId === 'silversurf';
  const primaryMat = makeHeroMat(
    primaryHex,
    isArmored ? 0.25 : 0.45,
    characterId === 'silversurf' ? 0.88 : isArmored ? 0.55 : 0.22,
    characterId === 'captainm' || characterId === 'silversurf' ? accentHex : undefined,
    characterId === 'silversurf' ? 0.22 : 0,
    isGhost
  );
  const secondaryMat = makeHeroMat(secondaryHex, 0.42, isArmored ? 0.45 : 0.18, undefined, 0, isGhost);
  const glowMat = makeHeroMat(accentHex, 0.16, 0.2, accentHex, 0.9, isGhost);
  const metalMat = makeHeroMat('#CBD5E1', 0.22, 0.82, undefined, 0, isGhost);
  const darkMat = makeHeroMat('#0F172A', 0.65, 0.18, undefined, 0, isGhost);
  const skinTone =
    characterId === 'gamora'
      ? '#16A34A'
      : characterId === 'drax'
        ? '#64748B'
        : characterId === 'groot'
          ? '#78350F'
          : characterId === 'vision'
            ? '#DC2626'
            : characterId === 'silversurf'
              ? '#E2E8F0'
              : '#FDBA74';
  const skinMat = makeHeroMat(skinTone, 0.55, characterId === 'silversurf' ? 0.85 : 0.08, undefined, 0, isGhost);

  const scaleBody = characterId === 'groot' ? 1.15 : characterId === 'rocket' ? 0.78 : 1.0;
  bodyPivot.scale.setScalar(scaleBody);

  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.22, 0.74, 0);
  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.22, 0.74, 0);
  [leftLeg, rightLeg].forEach((leg) => {
    const legUpper = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.54, 0.34), secondaryMat);
    legUpper.position.y = -0.27;
    legUpper.castShadow = !isGhost;
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.22, 0.4), characterId === 'starlord' ? glowMat : darkMat);
    boot.position.set(0, -0.63, 0.02);
    leg.add(legUpper, boot);
  });
  bodyPivot.add(leftLeg, rightLeg);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.82, 0.46), primaryMat);
  torso.position.y = 1.16;
  torso.castShadow = !isGhost;
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.14, 0.5), glowMat);
  belt.position.y = 0.82;
  const chestCore = new THREE.Mesh(
    characterId === 'captainm' || characterId === 'winter'
      ? new THREE.OctahedronGeometry(0.16, 0)
      : new THREE.BoxGeometry(0.28, 0.22, 0.08),
    glowMat
  );
  chestCore.position.set(0, 1.24, 0.24);
  bodyPivot.add(torso, belt, chestCore);

  // Scarf / Wings / Cape / Quiver / Katanas / Surfboard mount
  const scarfGroup = new THREE.Group();
  scarfGroup.position.set(0, 1.38, -0.25);
  if (characterId === 'scarlet' || characterId === 'vision' || characterId === 'moonknight') {
    const cape = new THREE.Mesh(
      new THREE.BoxGeometry(0.84, 1.15, 0.06),
      characterId === 'moonknight' ? metalMat : secondaryMat
    );
    cape.position.set(0, -0.45, -0.05);
    cape.rotation.x = 0.12;
    scarfGroup.add(cape);
  } else if (characterId === 'falcon' || characterId === 'wasp') {
    const wingMat = characterId === 'wasp' ? glowMat : primaryMat;
    const wingL = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.42, 0.05), wingMat);
    wingL.position.set(-0.66, 0.05, -0.08);
    wingL.rotation.set(0.08, -0.2, 0.28);
    const wingR = wingL.clone();
    wingR.position.x = 0.66;
    wingR.rotation.set(0.08, 0.2, -0.28);
    scarfGroup.add(wingL, wingR);
  } else if (characterId === 'deadpool') {
    [-1, 1].forEach((s) => {
      const katana = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.15, 0.05), metalMat);
      katana.position.set(s * 0.08, 0.02, -0.04);
      katana.rotation.z = s * 0.52;
      scarfGroup.add(katana);
    });
  } else if (characterId === 'hawkeye') {
    const quiver = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.1, 0.72, 8), darkMat);
    quiver.rotation.z = 0.35;
    quiver.position.set(0.06, -0.06, -0.04);
    scarfGroup.add(quiver);
  } else if (characterId === 'warmachine') {
    const pod = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.62), metalMat);
    pod.position.set(0.38, 0.28, 0.14);
    const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.24, 8), glowMat);
    muzzle.rotation.x = Math.PI / 2;
    muzzle.position.set(0.38, 0.28, 0.48);
    scarfGroup.add(pod, muzzle);
  } else if (characterId === 'silversurf') {
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.07, 2.05), metalMat);
    board.position.set(0, -1.32, 0.28);
    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.04, 1.85), glowMat);
    edge.position.set(0, -1.33, 0.28);
    scarfGroup.add(board, edge);
  } else if (characterId === 'groot') {
    for (let b = -1; b <= 1; b += 2) {
      const branch = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.52, 0.12), glowMat);
      branch.position.set(b * 0.28, 0.24, -0.04);
      branch.rotation.z = b * -0.4;
      scarfGroup.add(branch);
    }
  }
  bodyPivot.add(scarfGroup);

  const leftArm = new THREE.Group();
  leftArm.position.set(-0.52, 1.44, 0);
  const rightArm = new THREE.Group();
  rightArm.position.set(0.52, 1.44, 0);

  [leftArm, rightArm].forEach((arm, idx) => {
    const useBionic = characterId === 'winter' && idx === 0;
    const armMat = useBionic ? metalMat : primaryMat;
    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.48, 0.3), armMat);
    sleeve.position.y = -0.24;
    sleeve.castShadow = !isGhost;
    const hand = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.2, 0.28),
      useBionic ? metalMat : isArmored || characterId === 'deadpool' || characterId === 'spider' ? armMat : skinMat
    );
    hand.position.y = -0.56;
    arm.add(sleeve, hand);

    if (characterId === 'wolverine') {
      for (let c = -1; c <= 1; c += 1) {
        const claw = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.38, 0.05), metalMat);
        claw.position.set(c * 0.07, -0.78, 0.12);
        arm.add(claw);
      }
    } else if (characterId === 'shangchi') {
      for (let r = 0; r < 5; r += 1) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.025, 6, 14), glowMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = -0.14 - r * 0.09;
        arm.add(ring);
      }
    } else if (characterId === 'drax' && idx === 1) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.56, 0.14), metalMat);
      blade.position.set(0, -0.68, 0.26);
      blade.rotation.x = Math.PI / 2.2;
      arm.add(blade);
    } else if (characterId === 'gamora' && idx === 1) {
      const sword = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.96, 0.12), glowMat);
      sword.position.set(0, -0.72, 0.42);
      sword.rotation.x = Math.PI / 2.3;
      arm.add(sword);
    } else if ((characterId === 'starlord' || characterId === 'rocket') && idx === 1) {
      const blaster = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.2, 0.48), darkMat);
      blaster.position.set(0, -0.58, 0.24);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), glowMat);
      tip.position.set(0, -0.56, 0.49);
      arm.add(blaster, tip);
    } else if (characterId === 'scarlet' || characterId === 'captainm') {
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 10), glowMat);
      orb.position.set(0, -0.68, 0.08);
      arm.add(orb);
    } else if (characterId === 'widow') {
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.12, 10), glowMat);
      cuff.position.y = -0.46;
      arm.add(cuff);
    }
  });
  bodyPivot.add(leftArm, rightArm);

  const head = new THREE.Group();
  head.position.set(0, 1.78, 0);
  const fullMask =
    characterId === 'antman' ||
    characterId === 'wasp' ||
    characterId === 'starlord' ||
    characterId === 'deadpool' ||
    characterId === 'moonknight' ||
    characterId === 'warmachine' ||
    characterId === 'silversurf' ||
    characterId === 'vision';
  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.48, 0.48), fullMask ? primaryMat : skinMat);
  skull.castShadow = !isGhost;
  head.add(skull);

  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.07, 0.05), glowMat);
  eyeL.position.set(-0.11, 0.04, 0.24);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.11;
  head.add(eyeL, eyeR);

  const hairGroup = new THREE.Group();
  if (characterId === 'antman' || characterId === 'wasp') {
    [-1, 1].forEach((s) => {
      const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.26, 6), metalMat);
      ant.position.set(s * 0.2, 0.28, 0.08);
      ant.rotation.z = -s * 0.35;
      hairGroup.add(ant);
    });
  } else if (characterId === 'wolverine') {
    [-1, 1].forEach((s) => {
      const fin = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.36, 4), secondaryMat);
      fin.position.set(s * 0.22, 0.24, 0.05);
      fin.rotation.z = -s * 0.48;
      hairGroup.add(fin);
    });
  } else if (characterId === 'scarlet') {
    const crown = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.18, 0.08), glowMat);
    crown.position.set(0, 0.22, 0.23);
    hairGroup.add(crown);
  } else if (characterId === 'vision') {
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.08, 0), secondaryMat);
    gem.position.set(0, 0.14, 0.26);
    hairGroup.add(gem);
  } else if (characterId === 'rocket') {
    [-1, 1].forEach((s) => {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.24, 5), darkMat);
      ear.position.set(s * 0.16, 0.32, 0);
      hairGroup.add(ear);
    });
  } else if (characterId === 'groot') {
    const crownLeaf = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.16, 0.52), glowMat);
    crownLeaf.position.set(0, 0.28, 0);
    hairGroup.add(crownLeaf);
  } else {
    const hairColor =
      characterId === 'widow'
        ? '#DC2626'
        : characterId === 'gamora'
          ? '#E879F9'
          : characterId === 'captainm'
            ? '#FACC15'
            : '#18181B';
    const topCap = new THREE.Mesh(
      new THREE.BoxGeometry(0.52, 0.15, 0.52),
      fullMask ? secondaryMat : makeHeroMat(hairColor, 0.72, 0.08, undefined, 0, isGhost)
    );
    topCap.position.y = 0.22;
    hairGroup.add(topCap);
  }
  head.add(hairGroup);
  bodyPivot.add(head);

  return { head, leftArm, rightArm, leftLeg, rightLeg, hairGroup, scarfGroup };
}

export function buildWifeNpcMesh(): CharacterRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const hoverboardMount = new THREE.Group();
  hoverboardMount.visible = false;
  root.add(hoverboardMount);

  const shieldMesh = new THREE.Mesh(
    new THREE.SphereGeometry(1.1, 12, 10),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  shieldMesh.visible = false;
  root.add(shieldMesh);

  const jacketMat = makeMat('#EC4899', 0.48, 0.12); // Warm coral-pink jacket matching Arie
  const shirtMat = makeMat('#FFFBEB', 0.6, 0.05);
  const skirtJeansMat = makeMat('#1E3A8A', 0.65, 0.1);
  const shoeMat = makeMat('#F8FAFC', 0.45, 0.15);
  const skinMat = makeMat('#FDE68A', 0.55, 0.06);
  const hairMat = makeMat('#451A03', 0.68, 0.08);
  const heartMat = makeMat('#F43F5E', 0.2, 0.2, '#FB7185', 0.7);

  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.18, 0.72, 0);
  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.18, 0.72, 0);
  [leftLeg, rightLeg].forEach((leg) => {
    const pant = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.52, 0.27), skirtJeansMat);
    pant.position.y = -0.26;
    pant.castShadow = true;
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.18, 0.34), shoeMat);
    shoe.position.set(0, -0.61, 0.03);
    leg.add(pant, shoe);
  });
  bodyPivot.add(leftLeg, rightLeg);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.78, 0.38), jacketMat);
  torso.position.y = 1.14;
  torso.castShadow = true;
  const innerTop = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.72, 0.4), shirtMat);
  innerTop.position.y = 1.14;
  const heartBadge = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), heartMat);
  heartBadge.position.set(0, 1.24, 0.21);
  bodyPivot.add(torso, innerTop, heartBadge);

  const leftArm = new THREE.Group();
  leftArm.position.set(-0.44, 1.4, 0);
  const rightArm = new THREE.Group();
  rightArm.position.set(0.44, 1.4, 0);
  [leftArm, rightArm].forEach((arm) => {
    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.44, 0.24), jacketMat);
    sleeve.position.y = -0.22;
    sleeve.castShadow = true;
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.18, 0.22), skinMat);
    hand.position.y = -0.51;
    arm.add(sleeve, hand);
  });
  bodyPivot.add(leftArm, rightArm);

  const head = new THREE.Group();
  head.position.set(0, 1.72, 0);
  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.44, 0.44), skinMat);
  skull.castShadow = true;
  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.04), makeMat('#0F172A', 0.4, 0.1));
  eyeL.position.set(-0.1, 0.03, 0.22);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.1;
  const hairGroup = new THREE.Group();
  const hairTop = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.18, 0.48), hairMat);
  hairTop.position.set(0, 0.19, 0);
  const hairBack = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.56, 0.16), hairMat);
  hairBack.position.set(0, -0.08, -0.22);
  const headband = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.08, 0.5), heartMat);
  headband.position.set(0, 0.15, 0.01);
  hairGroup.add(hairTop, hairBack, headband);
  head.add(skull, eyeL, eyeR, hairGroup);
  bodyPivot.add(head);

  return {
    root,
    bodyPivot,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    hairGroup,
    hoverboardMount,
    shieldMesh,
    mixer: null,
    clips: new Map(),
    activeClipName: '',
  };
}

// ============================================================
// BRIDGES (JEMBATAN), LIGHTHOUSE & ASPHALT CRACK DECALS
// ============================================================

export function buildSuspensionBridgeMesh(length = 82, width = 12): THREE.Group {
  const g = new THREE.Group();
  const roadMat = makeMat('#1F2937', 0.88, 0.06);
  const curbMat = makeMat('#CBD5E1', 0.72, 0.05);
  const towerMat = makeMat('#EA580C', 0.38, 0.55);
  const cableMat = makeMat('#94A3B8', 0.35, 0.75);
  const beaconMat = makeMat('#FEF08A', 0.1, 0.2, '#FACC15', 1.6);

  // Main walkable/drivable deck oriented along X axis!
  const deck = new THREE.Mesh(new THREE.BoxGeometry(length, 1.1, width), roadMat);
  deck.position.y = -0.55;
  deck.receiveShadow = true;
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(length - 2, 0.04, 0.34), makeMat('#FACC15', 0.4, 0.05));
  stripe.position.y = 0.02;
  g.add(deck, stripe);

  // Side curbs & safety rails
  [-width * 0.48, width * 0.48].forEach((rz) => {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(length, 0.42, 0.65), curbMat);
    curb.position.set(0, 0.2, rz);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(length, 0.16, 0.2), towerMat);
    rail.position.set(0, 1.2, rz);
    g.add(curb, rail);
  });

  // Two monumental suspension towers + steel cables
  [-length * 0.26, length * 0.26].forEach((tx) => {
    [-width * 0.47, width * 0.47].forEach((tz) => {
      const pylon = new THREE.Mesh(new THREE.BoxGeometry(1.6, 20, 1.6), towerMat);
      pylon.position.set(tx, 9.2, tz);
      pylon.castShadow = true;
      const topLight = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 8), beaconMat);
      topLight.position.set(tx, 19.6, tz);
      g.add(pylon, topLight);
    });
    const crossBar = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.4, width * 0.96), towerMat);
    crossBar.position.set(tx, 15.5, 0);
    g.add(crossBar);

    // Diagonal steel stay cables
    [-1, 1].forEach((dir) => {
      [-width * 0.47, width * 0.47].forEach((tz) => {
        const cableCurve = new THREE.LineCurve3(
          new THREE.Vector3(tx, 18.2, tz),
          new THREE.Vector3(tx + dir * (length * 0.23), 1.1, tz)
        );
        const cable = new THREE.Mesh(new THREE.TubeGeometry(cableCurve, 4, 0.1, 5, false), cableMat);
        g.add(cable);
      });
    });
  });

  return g;
}

export function buildCityCanalBridgeMesh(span = 34, width = 12): THREE.Group {
  const g = new THREE.Group();
  const roadMat = makeMat('#1F2937', 0.88, 0.06);
  const archMat = makeMat('#0284C7', 0.36, 0.52);
  const curbMat = makeMat('#E2E8F0', 0.72, 0.05);

  // Oriented along X axis over North-South canal
  const deck = new THREE.Mesh(new THREE.BoxGeometry(span, 0.9, width), roadMat);
  deck.position.y = -0.45;
  deck.receiveShadow = true;
  const line = new THREE.Mesh(new THREE.BoxGeometry(span - 1.5, 0.04, 0.3), makeMat('#FACC15', 0.4, 0.05));
  line.position.y = 0.02;
  g.add(deck, line);

  [-width * 0.48, width * 0.48].forEach((rz) => {
    const barrier = new THREE.Mesh(new THREE.BoxGeometry(span, 0.95, 0.45), curbMat);
    barrier.position.set(0, 0.48, rz);
    const truss = new THREE.Mesh(new THREE.BoxGeometry(span * 0.72, 0.42, 0.42), archMat);
    truss.position.set(0, 3.6, rz);
    const postL = new THREE.Mesh(new THREE.BoxGeometry(0.55, 3.8, 0.55), archMat);
    postL.position.set(-span * 0.34, 1.9, rz);
    const postR = postL.clone();
    postR.position.x = span * 0.34;
    g.add(barrier, truss, postL, postR);
  });

  return g;
}

export function buildLighthouseTowerMesh(): { group: THREE.Group; beacon: THREE.Group } {
  const group = new THREE.Group();
  const whiteMat = makeMat('#F8FAFC', 0.65, 0.08);
  const redMat = makeMat('#DC2626', 0.55, 0.12);
  const darkMat = makeMat('#0F172A', 0.45, 0.5);
  const glowMat = makeMat('#FEF08A', 0.1, 0.2, '#FACC15', 2.2);

  for (let i = 0; i < 4; i += 1) {
    const rBot = 3.2 - i * 0.38;
    const rTop = 2.85 - i * 0.38;
    const seg = new THREE.Mesh(
      new THREE.CylinderGeometry(rTop, rBot, 4.4, 14),
      i % 2 === 0 ? whiteMat : redMat
    );
    seg.position.y = 2.2 + i * 4.4;
    seg.castShadow = true;
    group.add(seg);
  }

  const gallery = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.3, 0.7, 14), darkMat);
  gallery.position.y = 17.8;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(2.0, 2.4, 14), redMat);
  roof.position.y = 21.4;
  group.add(gallery, roof);

  const beacon = new THREE.Group();
  beacon.position.y = 19.3;
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.45, 2.0, 12), glowMat);
  beacon.add(glass);
  group.add(beacon);

  return { group, beacon };
}

export function buildAsphaltCrackMesh(scale = 1): THREE.Group {
  const g = new THREE.Group();
  const pitMat = new THREE.MeshBasicMaterial({
    color: '#09090B',
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const crackMat = new THREE.MeshBasicMaterial({
    color: '#18181B',
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const rimMat = new THREE.MeshBasicMaterial({
    color: '#64748B',
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const pit = new THREE.Mesh(new THREE.CircleGeometry(0.95, 12), pitMat);
  pit.rotation.x = -Math.PI / 2;
  pit.position.y = 0.03;
  const outerRim = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.42, 14), rimMat);
  outerRim.rotation.x = -Math.PI / 2;
  outerRim.position.y = 0.025;
  g.add(pit, outerRim);

  // 8 jagged radiating asphalt crack fissures
  for (let i = 0; i < 8; i += 1) {
    const ang = (i / 8) * Math.PI * 2 + (i % 2) * 0.2;
    const len = 2.4 + (i % 3) * 0.95;
    const branch = new THREE.Mesh(new THREE.PlaneGeometry(0.18, len), crackMat);
    branch.rotation.x = -Math.PI / 2;
    branch.rotation.z = ang;
    branch.position.set(Math.sin(ang) * (len * 0.48), 0.032, Math.cos(ang) * (len * 0.48));
    g.add(branch);
  }

  g.scale.setScalar(scale);
  return g;
}

export function buildSkillShieldDiscMesh(): THREE.Group {
  const g = new THREE.Group();
  const redMat = new THREE.MeshStandardMaterial({ color: '#DC2626', emissive: '#991B1B', emissiveIntensity: 0.45, metalness: 0.7, roughness: 0.2 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: '#F8FAFC', emissive: '#E0F2FE', emissiveIntensity: 0.35, metalness: 0.65, roughness: 0.2 });
  const blueMat = new THREE.MeshStandardMaterial({ color: '#1D4ED8', emissive: '#38BDF8', emissiveIntensity: 0.45, metalness: 0.7, roughness: 0.2 });

  const outer = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.08, 20), redMat);
  const mid = new THREE.Mesh(new THREE.CylinderGeometry(0.49, 0.49, 0.09, 20), whiteMat);
  const inner = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.1, 20), redMat);
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.11, 16), blueMat);
  const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), whiteMat);
  star.scale.set(1, 0.35, 1);
  star.position.y = 0.04;
  const trailRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.76, 0.05, 8, 24),
    new THREE.MeshBasicMaterial({ color: '#38BDF8', transparent: true, opacity: 0.7 })
  );
  trailRing.rotation.x = Math.PI / 2;
  g.add(outer, mid, inner, core, star, trailRing);
  return g;
}

export function buildSkillLightningMesh(): THREE.Group {
  const g = new THREE.Group();
  const boltMat = new THREE.MeshBasicMaterial({ color: '#BAE6FD' });
  const glowMat = new THREE.MeshBasicMaterial({ color: '#38BDF8', transparent: true, opacity: 0.48 });
  const segOffsets = [
    { x: 0.4, y: 12.5, z: 0.2, rx: 0.15, rz: 0.26, h: 4.5 },
    { x: -0.35, y: 8.6, z: -0.25, rx: -0.18, rz: -0.32, h: 4.2 },
    { x: 0.28, y: 4.8, z: 0.2, rx: 0.14, rz: 0.28, h: 4.2 },
    { x: 0, y: 1.4, z: 0, rx: -0.1, rz: -0.2, h: 3.4 },
  ];
  segOffsets.forEach((s) => {
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, s.h, 6), boltMat);
    core.position.set(s.x, s.y, s.z);
    core.rotation.set(s.rx, 0, s.rz);
    const aura = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.46, s.h, 6), glowMat);
    aura.position.copy(core.position);
    aura.rotation.copy(core.rotation);
    g.add(core, aura);
  });
  const impactGlow = new THREE.Mesh(
    new THREE.RingGeometry(0.4, 2.8, 20),
    new THREE.MeshBasicMaterial({ color: '#7DD3FC', side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
  );
  impactGlow.rotation.x = -Math.PI / 2;
  impactGlow.position.y = 0.08;
  g.add(impactGlow);
  return g;
}

export function buildSkillSpikesMesh(colorHex = '#18181B', glowHex = '#A855F7'): THREE.Group {
  const g = new THREE.Group();
  const darkMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: glowHex,
    emissiveIntensity: 0.42,
    roughness: 0.25,
    metalness: 0.3,
  });
  const tipMat = new THREE.MeshBasicMaterial({ color: '#F8FAFC' });
  for (let i = 0; i < 8; i += 1) {
    const ang = (i / 8) * Math.PI * 2;
    const dist = 2.6 + (i % 2) * 1.4;
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.34, 3.6 + (i % 3) * 0.7, 7), darkMat);
    spike.position.set(Math.sin(ang) * dist, 1.5, Math.cos(ang) * dist);
    spike.rotation.set(Math.cos(ang) * 0.34, 0, -Math.sin(ang) * 0.34);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.05, 6, 12), tipMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = -1.2;
    spike.add(rim);
    g.add(spike);
  }
  return g;
}

export function buildSkillMandalaMesh(): THREE.Group {
  const g = new THREE.Group();
  const goldMat = new THREE.MeshBasicMaterial({ color: '#FBBF24', side: THREE.DoubleSide, transparent: true, opacity: 0.92 });
  const amberMat = new THREE.MeshBasicMaterial({ color: '#F97316', side: THREE.DoubleSide, transparent: true, opacity: 0.78 });
  const outer = new THREE.Mesh(new THREE.RingGeometry(2.1, 2.38, 28), goldMat);
  const inner = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.38, 24), amberMat);
  const sq1 = new THREE.Mesh(new THREE.RingGeometry(1.42, 1.58, 4), goldMat);
  const sq2 = new THREE.Mesh(new THREE.RingGeometry(1.42, 1.58, 4), amberMat);
  sq2.rotation.z = Math.PI / 4;
  g.add(outer, inner, sq1, sq2);
  return g;
}




