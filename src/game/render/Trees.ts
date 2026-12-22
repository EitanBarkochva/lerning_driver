import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Materials } from './Materials';

/**
 * Trees — עצים אמיתיים: גזע, ענפים, ומאות "כרטיסי עלים".
 *
 * כל כרטיס הוא ריבוע קטן עם תמונה של אשכול עלים (שקוף מסביב).
 * מאות כרטיסים בכיוונים אקראיים = צמרת עם חורים, קצוות לא סדירים ואור שעובר ביניהם —
 * בדיוק מה שחסר ב"כדור ירוק". הנורמלים של העלים מכוונים החוצה מהצמרת,
 * כך שהצד המואר של העץ בהיר והצד השני כהה — כמו עץ אמיתי בשמש.
 *
 * הגאומטריה נבנית פעם אחת (כמה וריאציות) ומשותפת לכל העצים.
 */
function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function leafTexture(kind: 'broad' | 'needle'): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const rand = rng(kind === 'broad' ? 7 : 11);
  // ענפים דקים
  g.strokeStyle = 'rgb(62,52,40)';
  g.lineWidth = 2;
  for (let i = 0; i < 5; i++) {
    g.beginPath();
    g.moveTo(size / 2, size);
    g.quadraticCurveTo(size * (0.2 + rand() * 0.6), size * 0.6, size * (0.1 + rand() * 0.8), size * (0.1 + rand() * 0.4));
    g.stroke();
  }
  const count = kind === 'broad' ? 420 : 700;
  for (let i = 0; i < count; i++) {
    // עלים ממורכזים יותר בתוך הכרטיס (קצוות דלילים)
    const a = rand() * Math.PI * 2;
    const rr = Math.pow(rand(), 0.7) * size * 0.47;
    const x = size / 2 + Math.cos(a) * rr;
    const y = size / 2 + Math.sin(a) * rr;
    const shade = 0.55 + rand() * 0.6;
    const hue = rand();
    // ירוק-זית לא רווי: ערכים אמיתיים של עלים (אלבדו ~0.1–0.25)
    const r = Math.round((44 + hue * 26) * shade);
    const gg = Math.round((62 + hue * 18) * shade);
    const b = Math.round((30 + hue * 8) * shade);
    g.fillStyle = `rgb(${r},${gg},${b})`;
    g.save();
    g.translate(x, y);
    g.rotate(rand() * Math.PI * 2);
    g.beginPath();
    if (kind === 'broad') {
      const L = 11 + rand() * 9, Wd = 5 + rand() * 3.5;
      g.moveTo(-L, 0);
      g.quadraticCurveTo(0, -Wd, L, 0);
      g.quadraticCurveTo(0, Wd, -L, 0);
    } else {
      g.rect(-12, -1, 24, 2);
    }
    g.fill();
    g.restore();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** כרטיס עלים: ריבוע עם נורמלים "של הצמרת" (מכוונים החוצה ממרכזה) */
function addCard(
  out: { pos: number[]; nor: number[]; uv: number[]; idx: number[] },
  center: THREE.Vector3,
  crownCenter: THREE.Vector3,
  size: number,
  rand: () => number,
): void {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rand() * Math.PI, rand() * Math.PI * 2, rand() * Math.PI));
  const ax = new THREE.Vector3(1, 0, 0).applyQuaternion(q).multiplyScalar(size / 2);
  const ay = new THREE.Vector3(0, 1, 0).applyQuaternion(q).multiplyScalar(size / 2);
  const n = center.clone().sub(crownCenter);
  n.y += 0.35 * n.length(); // מעט כלפי מעלה — השמיים מאירים מלמעלה
  n.normalize();
  const base = out.pos.length / 3;
  const corners = [
    [-1, -1, 0, 0],
    [1, -1, 1, 0],
    [1, 1, 1, 1],
    [-1, 1, 0, 1],
  ];
  for (const [sx, sy, u, v] of corners) {
    out.pos.push(center.x + ax.x * sx + ay.x * sy, center.y + ax.y * sx + ay.y * sy, center.z + ax.z * sx + ay.z * sy);
    out.nor.push(n.x, n.y, n.z);
    out.uv.push(u, v);
  }
  out.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
}

function toGeometry(d: { pos: number[]; nor: number[]; uv: number[]; idx: number[] }): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(d.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(d.nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(d.uv, 2));
  g.setIndex(d.idx);
  return g;
}

/** ענף/גזע: גליל מקצה לקצה */
function limb(from: THREE.Vector3, to: THREE.Vector3, r0: number, r1: number): THREE.BufferGeometry {
  const len = from.distanceTo(to);
  const g = new THREE.CylinderGeometry(r1, r0, len, 7, 1, true);
  g.translate(0, len / 2, 0);
  const dir = to.clone().sub(from).normalize();
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir));
  g.translate(from.x, from.y, from.z);
  return g;
}

export interface TreeKit {
  /** וריאציות של עץ רחב-עלים (גובה ~5.5 מ' ב-scale=1) */
  broad: THREE.BufferGeometry[];
  /** וריאציות של אורן (גובה ~8 מ') */
  pine: THREE.BufferGeometry[];
  bark: THREE.Material;
  leaves: THREE.MeshStandardMaterial;
  needles: THREE.MeshStandardMaterial;
  dispose(): void;
}

let shared: TreeKit | null = null;

/** ערכת עצים משותפת לכל העולם (נבנית פעם אחת; קטנה, ולכן לא משוחררת) */
export function sharedTrees(): TreeKit {
  return (shared ??= makeTreeKit(Materials.bark()));
}

/** עץ רחב-עלים מוכן להצבה (מקור הקרקע = בסיס הגזע) */
export function broadTree(variant: number, scale = 1): THREE.Mesh {
  const k = sharedTrees();
  const m = new THREE.Mesh(k.broad[Math.abs(variant) % k.broad.length], [k.bark, k.leaves]);
  m.scale.setScalar(scale);
  m.rotation.y = variant * 1.7;
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

export function pineTree(variant: number, scale = 1): THREE.Mesh {
  const k = sharedTrees();
  const m = new THREE.Mesh(k.pine[Math.abs(variant) % k.pine.length], [k.bark, k.needles]);
  m.scale.setScalar(scale);
  m.rotation.y = variant * 2.3;
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function makeTreeKit(bark: THREE.Material): TreeKit {
  const leaves = new THREE.MeshStandardMaterial({
    map: leafTexture('broad'),
    alphaTest: 0.45,
    alphaToCoverage: true,
    side: THREE.DoubleSide,
    roughness: 0.75,
    metalness: 0,
  });
  const needles = new THREE.MeshStandardMaterial({
    map: leafTexture('needle'),
    alphaTest: 0.4,
    alphaToCoverage: true,
    side: THREE.DoubleSide,
    roughness: 0.8,
    color: 0xc8d0c4,
  });

  const broad: THREE.BufferGeometry[] = [];
  for (let v = 0; v < 3; v++) {
    const rand = rng(101 + v * 37);
    const wood: THREE.BufferGeometry[] = [];
    const cards = { pos: [] as number[], nor: [] as number[], uv: [] as number[], idx: [] as number[] };
    const trunkTop = new THREE.Vector3((rand() - 0.5) * 0.3, 2.3 + rand() * 0.4, (rand() - 0.5) * 0.3);
    wood.push(limb(new THREE.Vector3(0, -0.2, 0), trunkTop, 0.2, 0.14));
    const crownCenter = new THREE.Vector3(trunkTop.x, 3.9 + rand() * 0.3, trunkTop.z);
    const branches = 5 + Math.floor(rand() * 2);
    for (let b = 0; b < branches; b++) {
      const a = (b / branches) * Math.PI * 2 + rand() * 0.6;
      const reach = 1.1 + rand() * 0.7;
      const end = new THREE.Vector3(trunkTop.x + Math.cos(a) * reach, trunkTop.y + 1.0 + rand() * 1.3, trunkTop.z + Math.sin(a) * reach);
      wood.push(limb(trunkTop, end, 0.09, 0.04));
      // אשכול עלים סביב קצה הענף
      const clusterR = 0.9 + rand() * 0.5;
      for (let i = 0; i < 70; i++) {
        const p = new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize().multiplyScalar(Math.cbrt(rand()) * clusterR);
        p.y *= 0.75;
        addCard(cards, end.clone().add(p), crownCenter, 1.0 + rand() * 0.45, rand);
      }
    }
    // מילוי מרכז הצמרת
    for (let i = 0; i < 110; i++) {
      const p = new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize().multiplyScalar(Math.cbrt(rand()) * 1.7);
      p.y *= 0.7;
      addCard(cards, crownCenter.clone().add(p), crownCenter, 1.1, rand);
    }
    const woodGeo = mergeGeometries(wood)!;
    wood.forEach((w) => w.dispose());
    const leafGeo = toGeometry(cards);
    const merged = mergeGeometries([woodGeo, leafGeo], true)!;
    woodGeo.dispose();
    leafGeo.dispose();
    broad.push(merged);
  }

  const pine: THREE.BufferGeometry[] = [];
  for (let v = 0; v < 2; v++) {
    const rand = rng(503 + v * 71);
    const wood = [limb(new THREE.Vector3(0, -0.2, 0), new THREE.Vector3(0, 8, 0), 0.2, 0.04)];
    const cards = { pos: [] as number[], nor: [] as number[], uv: [] as number[], idx: [] as number[] };
    // שכבות ענפים: רחבות למטה, צרות למעלה
    for (let i = 0; i < 420; i++) {
      const h = 1.6 + Math.pow(rand(), 0.8) * 6.3;
      const k = (8 - h) / 6.4; // 1 למטה → 0 למעלה
      const R = 0.25 + k * 2.0 * (0.75 + rand() * 0.4);
      const a = rand() * Math.PI * 2;
      const rr = R * (0.55 + rand() * 0.45);
      const p = new THREE.Vector3(Math.cos(a) * rr, h - rr * 0.25, Math.sin(a) * rr);
      addCard(cards, p, new THREE.Vector3(0, h + 0.5, 0), 0.9 + k * 0.6, rand);
    }
    const woodGeo = mergeGeometries(wood)!;
    wood.forEach((w) => w.dispose());
    const leafGeo = toGeometry(cards);
    pine.push(mergeGeometries([woodGeo, leafGeo], true)!);
    woodGeo.dispose();
    leafGeo.dispose();
  }

  return {
    broad,
    pine,
    bark,
    leaves,
    needles,
    dispose() {
      broad.forEach((g) => g.dispose());
      pine.forEach((g) => g.dispose());
      leaves.map?.dispose();
      leaves.dispose();
      needles.map?.dispose();
      needles.dispose();
    },
  };
}
