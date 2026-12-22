import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * BuildingDetails — מה שהופך "קופסה עם תמונה של חלונות" לבניין אמיתי:
 *
 *  • מרפסות (רצפה + מעקה בנוי) — מטילות צל על הקיר ונותנות עומק.
 *  • קומת מסחר: חלונות ראווה, שלטים וסוככים.
 *  • מזגנים על הקיר.
 *  • על הגג: מעקה, דודי שמש וקולטים (מראה ישראלי מוכר).
 *
 * הכול מתאחד לגאומטריה אחת לכל בניין (קריאת ציור אחת), עם קבוצה לכל חומר.
 * מיקום המרפסות מיושר לחלונות שבטקסטורה (חלון כל 3 מ', קומה כל 3.3 מ').
 */
export const enum DetailPart {
  Plaster = 0,
  Glass = 1,
  Sign = 2,
  Fabric = 3,
  Metal = 4,
  Panel = 5,
}

export interface DetailMaterials {
  glass: THREE.Material;
  sign: THREE.Material;
  fabric: THREE.Material;
  metal: THREE.Material;
  panel: THREE.Material;
}

const FLOOR = 3.3;

export function buildingDetails(
  d: number,
  h: number,
  w: number,
  tileW: number,
  side: number,
  variant: number,
  opts: { balconies: boolean; shops: boolean; rooftop: boolean },
): THREE.BufferGeometry | null {
  const lists: THREE.BufferGeometry[][] = [[], [], [], [], [], []];
  const box = (part: DetailPart, sx: number, sy: number, sz: number, x: number, y: number, z: number, rotZ = 0) => {
    const g = new THREE.BoxGeometry(sx, sy, sz);
    if (rotZ) g.rotateZ(rotZ);
    g.translate(x, y, z);
    lists[part].push(g);
  };
  const cyl = (part: DetailPart, r: number, len: number, x: number, y: number, z: number) => {
    const g = new THREE.CylinderGeometry(r, r, len, 12);
    g.rotateX(Math.PI / 2);
    g.translate(x, y, z);
    lists[part].push(g);
  };
  let seed = variant * 9301 + 49297;
  const rand = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };

  const bottom = -h / 2;
  // הקיר שפונה לכביש: הכביש בצד lat=0, כלומר בכיוון -side בציר x המקומי
  const out = -side;
  const face = out * (d / 2);
  // מיקום לאורך הקיר: u = מרחק מתחילת הטקסטורה (תלוי בפאה של BoxGeometry)
  const zAt = (u: number) => (out > 0 ? w / 2 - u : -w / 2 + u);
  const ru = Math.max(1, Math.round((w / tileW) * 2) / 2);
  const scale = w / ru / 9; // מטרים אמיתיים לכל "מטר טקסטורה"
  const columns: number[] = [];
  for (let k = 0; ; k++) {
    const c = (k * 3 + 1.5) * scale;
    if (c + 0.9 * scale > w - 0.2) break;
    columns.push(c);
  }
  const floors = Math.floor(h / FLOOR);
  const firstFloor = opts.shops ? 1 : 0;

  // ── קומת מסחר ──
  if (opts.shops && h > 7) {
    const units = Math.max(1, Math.round(w / 5.5));
    const uw = w / units;
    for (let i = 0; i < units; i++) {
      const uc = (i + 0.5) * uw;
      const z = zAt(uc);
      box(DetailPart.Glass, 0.05, 2.65, uw - 0.6, face + out * 0.03, bottom + 0.2 + 1.325, z);
      // מסגרת/עמודים בין חנויות
      box(DetailPart.Sign, 0.1, 0.55, uw - 0.3, face + out * 0.06, bottom + 3.25, z);
      if (rand() < 0.55) {
        // סוכך מבד, משופע כלפי מטה
        const depth = 1.3;
        const tilt = 0.35;
        const g = new THREE.BoxGeometry(depth, 0.04, uw - 0.8);
        g.rotateZ(out * -tilt);
        g.translate(face + out * (depth / 2) * Math.cos(tilt), bottom + 2.95 - Math.sin(tilt) * depth * 0.5, z);
        lists[DetailPart.Fabric].push(g);
      }
    }
  }

  // ── מרפסות ומזגנים ──
  if (opts.balconies && floors >= 2) {
    const pattern = variant % 3;
    const bw = Math.min(3.2, 2.7 * scale + 0.4);
    for (let f = firstFloor; f < floors; f++) {
      if (f === 0) continue;
      const y = bottom + f * FLOOR;
      columns.forEach((u, k) => {
        const z = zAt(u);
        if (k % 3 === pattern || (pattern === 2 && k % 3 === 0)) {
          const depth = 1.35;
          box(DetailPart.Plaster, depth, 0.16, bw, face + out * (depth / 2), y + 0.08, z);
          box(DetailPart.Plaster, 0.12, 1.0, bw, face + out * (depth - 0.06), y + 0.66, z);
          box(DetailPart.Plaster, depth - 0.12, 1.0, 0.1, face + out * ((depth - 0.12) / 2), y + 0.66, z - bw / 2 + 0.05);
          box(DetailPart.Plaster, depth - 0.12, 1.0, 0.1, face + out * ((depth - 0.12) / 2), y + 0.66, z + bw / 2 - 0.05);
        } else if (rand() < 0.3) {
          // מזגן מתחת לחלון
          box(DetailPart.Metal, 0.32, 0.55, 0.8, face + out * 0.17, y + 0.45, z + (rand() < 0.5 ? -1 : 1) * 0.5 * scale);
        }
      });
    }
  }

  // ── גג: מעקה, דודי שמש וקולטים ──
  if (opts.rooftop) {
    const top = h / 2;
    const t = 0.22, ph = 0.9;
    box(DetailPart.Plaster, d, ph, t, 0, top + ph / 2, w / 2 - t / 2);
    box(DetailPart.Plaster, d, ph, t, 0, top + ph / 2, -w / 2 + t / 2);
    box(DetailPart.Plaster, t, ph, w - 2 * t, d / 2 - t / 2, top + ph / 2, 0);
    box(DetailPart.Plaster, t, ph, w - 2 * t, -d / 2 + t / 2, top + ph / 2, 0);
    // שורת דודים בחלק האחורי של הגג (מופנים "דרומה")
    const n = Math.min(6, Math.max(2, Math.floor(w / 3)));
    for (let i = 0; i < n; i++) {
      const z = -w / 2 + 1.2 + (i + 0.5) * ((w - 2.4) / n);
      const x = -out * (d / 2 - 2.2) + (rand() - 0.5) * 0.6;
      cyl(DetailPart.Metal, 0.3, 1.5, x, top + 1.05, z);
      // קולט: לוח משופע
      box(DetailPart.Panel, 1.0, 0.06, 1.9, x + out * 1.0, top + 0.75, z, out * 0.6);
      // רגליים
      box(DetailPart.Metal, 0.05, 0.7, 0.05, x, top + 0.35, z - 0.6);
      box(DetailPart.Metal, 0.05, 0.7, 0.05, x, top + 0.35, z + 0.6);
    }
    // חדר מדרגות/מעלית
    if (h > 12) box(DetailPart.Plaster, Math.min(4, d * 0.3), 2.6, Math.min(4.5, w * 0.3), (rand() - 0.5) * d * 0.3, top + 1.3, (rand() - 0.5) * w * 0.3);
  }

  const parts: THREE.BufferGeometry[] = [];
  const indexOf: number[] = [];
  lists.forEach((l, i) => {
    if (!l.length) return;
    const m = mergeGeometries(l, false);
    l.forEach((g) => g.dispose());
    if (m) {
      parts.push(m);
      indexOf.push(i);
    }
  });
  if (!parts.length) return null;
  const geo = mergeGeometries(parts, true)!;
  parts.forEach((p) => p.dispose());
  geo.groups.forEach((g, j) => (g.materialIndex = indexOf[j]));
  return geo;
}
