import * as THREE from 'three';
import type { VehicleSpec } from './VehicleSpecs';

/**
 * CarBody — גוף רכב חלק ומעוגל, כמו פחים אמיתיים.
 *
 * במקום "לחתוך" צללית ולמתוח אותה (מה שנותן מראה של קופסה), בונים את הגוף
 * מחתכי רוחב לאורך הרכב (Loft): בכל נקודה לאורך הרכב יש חתך מעוגל —
 * דפנות קמורות מעט, גג צר מהגוף (tumblehome), פינות מעוגלות בכל כיוון,
 * קשתות גלגלים אמיתיות וחזית/אחור שמתעגלים פנימה.
 *
 * כל משולש מקבל "חומר" לפי המקום שלו: פח, זכוכית (שמשות וחלונות),
 * פלסטיק (תחתית וקשתות), פנסים קדמיים/אחוריים, מהבהבים ואור רוורס.
 * הגאומטריה נשמרת במטמון לכל סוג רכב (חוסך זיכרון כשיש הרבה מכוניות בכביש).
 *
 * כיוון: חזית = Z שלילי (u חיובי = קדימה).
 */
export const enum Part {
  Paint = 0,
  Glass = 1,
  Trim = 2,
  Head = 3,
  Brake = 4,
  BlinkL = 5,
  BlinkR = 6,
  Reverse = 7,
}
export const PART_COUNT = 8;

type Label = 'bottom' | 'side' | 'gh' | 'top' | 'roof';

export interface BodyInfo {
  geometry: THREE.BufferGeometry;
  belt: number;
  /** חצי רוחב הגוף בגובה y ובמיקום u (בקירוב) — לשימוש מראות וידיות */
  halfWidth: number;
  windshieldBase: number;
  lampY: number;
  tailY: number;
  plateY: number;
  doorSeams: number[];
  roofHeight: number;
}

const cache = new Map<string, BodyInfo>();

const SHAPES = {
  hatch: { hood: 0.85, roofF: 0.05, roofR: 0.3, tail: 0.63, nose: 0.47, tumble: 0.2 },
  sedan: { hood: 1.15, roofF: 0.1, roofR: -0.95, tail: 0.66, nose: 0.45, tumble: 0.2 },
  coupe: { hood: 1.35, roofF: -0.1, roofR: -0.85, tail: 0.64, nose: 0.4, tumble: 0.22 },
  suv: { hood: 1.0, roofF: 0.35, roofR: 0.18, tail: 0.7, nose: 0.55, tumble: 0.14 },
  pickup: { hood: 1.2, roofF: 0.6, roofR: -0.45, tail: 0.58, nose: 0.56, tumble: 0.14 },
  van: { hood: 0.55, roofF: 1.1, roofR: 0.1, tail: 0.9, nose: 0.5, tumble: 0.08 },
} as const;

export class CarBody {
  static for(spec: VehicleSpec): BodyInfo {
    let info = cache.get(spec.id);
    if (!info) {
      info = CarBody.build(spec);
      cache.set(spec.id, info);
    }
    return info;
  }

  private static build(spec: VehicleSpec): BodyInfo {
    const half = spec.length / 2;
    const H = spec.height;
    const W = spec.width / 2 - 0.02;
    const r = spec.wheelRadius;
    const s = SHAPES[spec.body];
    const belt = H * (spec.body === 'van' ? 0.52 : 0.6);
    const sill = r * 0.55;
    const windshieldBase = half - s.hood;
    // ערכי "גג" — לרכבים עם גג ארוך ההגדרה יחסית לאחור (hatch/suv/van)
    const roofF = spec.body === 'van' ? half - s.roofF : s.roofF;
    const roofR = spec.body === 'hatch' || spec.body === 'suv' || spec.body === 'van' ? -half + s.roofR : s.roofR;
    const tail = H * s.tail;
    const nose = H * s.nose;
    const pickup = spec.body === 'pickup';

    // ── קו הגג (פרופיל צד) — קו שבור ואז החלקה ──
    const prof: [number, number][] = [[half, nose], [windshieldBase, belt + 0.02], [roofF, H], [roofR, H]];
    if (pickup) prof.push([roofR - 0.12, belt + 0.02], [-half, belt + 0.02]);
    else prof.push([-half, tail]);
    const rawTop = (u: number) => {
      for (let i = 0; i < prof.length - 1; i++) {
        const [u1, v1] = prof[i], [u2, v2] = prof[i + 1];
        if (u <= u1 && u >= u2) return v1 + ((u - u1) / (u2 - u1 || 1)) * (v2 - v1);
      }
      return u > 0 ? nose : prof[prof.length - 1][1];
    };
    // החלקה (ממוצע נע) — מעגלת את המעבר מכסה מנוע → שמשה → גג
    const N = 400;
    const topTable: number[] = [];
    for (let i = 0; i <= N; i++) topTable.push(rawTop(half - (i / N) * 2 * half));
    const smooth = (arr: number[], k: number) =>
      arr.map((_, i) => {
        let sum = 0, n = 0;
        for (let j = -k; j <= k; j++) {
          const v = arr[Math.min(arr.length - 1, Math.max(0, i + j))];
          sum += v; n++;
        }
        return sum / n;
      });
    const kHard = pickup ? 5 : 14; // ~0.15–0.4 מ'
    let tt = smooth(smooth(topTable, kHard), kHard);
    // הגג עצמו — ממשיך להיות ישר
    tt = tt.map((v, i) => (pickup && rawTop(half - (i / N) * 2 * half) < belt + 0.05 && half - (i / N) * 2 * half < roofR - 0.2 ? rawTop(half - (i / N) * 2 * half) : v));
    const top = (u: number) => {
      const f = ((half - u) / (2 * half)) * N;
      const i = Math.max(0, Math.min(N - 1, Math.floor(f)));
      const t = Math.min(1, Math.max(0, f - i));
      return tt[i] * (1 - t) + tt[i + 1] * t;
    };
    const slope = (u: number) => (top(u + 0.04) - top(u - 0.04)) / 0.08;

    const axles = [-spec.wheelbase / 2, spec.wheelbase / 2].map((z) => -z); // u של הסרנים
    const archR = r + 0.06;

    // ── תחנות לאורך הרכב: צפופות בקצוות (עיגול) ──
    const cr = Math.min(0.3, W * 0.35); // רדיוס עיגול בקצוות
    const stations: { u: number; d: number }[] = [];
    const endSteps = 9;
    for (let i = endSteps; i >= 1; i--) {
      const th = (i / endSteps) * (Math.PI / 2);
      stations.push({ u: half - cr + cr * Math.sin(th), d: cr * (1 - Math.cos(th)) });
    }
    const midStart = half - cr, midEnd = -half + cr;
    const midSteps = Math.ceil((midStart - midEnd) / 0.06);
    for (let i = 0; i <= midSteps; i++) stations.push({ u: midStart - (i / midSteps) * (midStart - midEnd), d: 0 });
    for (let i = 1; i <= endSteps; i++) {
      const th = (i / endSteps) * (Math.PI / 2);
      stations.push({ u: -half + cr - cr * Math.sin(th), d: cr * (1 - Math.cos(th)) });
    }

    // ── חתך רוחב (חצי ימני) ──
    const rb = 0.09; // עיגול תחתון
    const rt = 0.12; // עיגול עליון (כתפיים / שולי הגג)
    const labels: Label[] = [];
    const section = (u: number, d: number) => {
      const pts: [number, number][] = [];
      labels.length = 0;
      const w = W - d;
      let b = sill + d * 0.55 + Math.max(0, Math.abs(u) - (half - 0.45)) * 0.18;
      for (const a of axles) {
        const du = u - a;
        if (Math.abs(du) < archR) b = Math.max(b, r + Math.sqrt(archR * archR - du * du) * 0.97);
      }
      const t = top(u) - d * 0.45;
      const beltY0 = Math.min(belt, t - rt);
      b = Math.min(b, beltY0 - 0.14, t - rt - 0.14);
      const ghTop = Math.max(beltY0, t - rt);
      const gh = Math.min(1, Math.max(0, (ghTop - beltY0) / 0.2));
      const wr = w - s.tumble * gh;
      const push = (x: number, y: number, l: Label) => {
        pts.push([Math.max(0, x), y]);
        labels.push(l);
      };
      push(0, b, 'bottom');
      push(w * 0.45, b, 'bottom');
      push(w - rb, b, 'bottom');
      for (let i = 1; i <= 4; i++) {
        const a = -Math.PI / 2 + (i / 4) * (Math.PI / 2);
        push(w - rb + Math.cos(a) * rb, b + rb + Math.sin(a) * rb, 'bottom');
      }
      const sideBottom = b + rb;
      for (let i = 1; i <= 5; i++) {
        const k = i / 5;
        const y = sideBottom + (beltY0 - sideBottom) * k;
        push(w + Math.sin(Math.PI * k) * 0.018, y, 'side');
      }
      for (let i = 1; i <= 5; i++) {
        const k = i / 5;
        push(w + (wr - w) * k - 0.012 * gh * Math.sin(Math.PI * k), beltY0 + (ghTop - beltY0) * k, 'gh');
      }
      for (let i = 1; i <= 5; i++) {
        const a = (i / 5) * (Math.PI / 2);
        push(wr - rt + Math.cos(a) * rt, ghTop + Math.sin(a) * rt, 'top');
      }
      const roofEdge = Math.max(0, wr - rt);
      for (let i = 1; i <= 4; i++) {
        const k = i / 4;
        push(roofEdge * (1 - k), ghTop + rt + 0.028 * Math.sin((Math.PI / 2) * k) * (roofEdge / W), 'roof');
      }
      return { pts, b, beltY: beltY0, gh };
    };

    // ── בניית רשת ──
    const M = 26; // נקודות בחצי חתך (חייב להתאים ל-section)
    const ringLen = 2 * M - 2;
    const positions: number[] = [];
    const meta: { u: number; gh: number; beltY: number; b: number; d: number }[] = [];
    let segLabels: Label[] = [];
    const rings: number[][] = [];
    for (const st of stations) {
      const sec = section(st.u, st.d);
      if (sec.pts.length !== M) throw new Error('CarBody: section size');
      segLabels = labels.slice();
      const ring: number[] = [];
      const z = -st.u;
      // ימין: 0..M-1, שמאל: M-2..1 (מראה)
      for (let j = 0; j < M; j++) {
        ring.push(positions.length / 3);
        positions.push(sec.pts[j][0], sec.pts[j][1], z);
      }
      for (let j = M - 2; j >= 1; j--) {
        ring.push(positions.length / 3);
        positions.push(-sec.pts[j][0], sec.pts[j][1], z);
      }
      rings.push(ring);
      meta.push({ u: st.u, gh: sec.gh, beltY: sec.beltY, b: sec.b, d: st.d });
    }
    // תווית לכל מקטע בטבעת (מקטע j: נקודה j → j+1)
    const ringLabel = (j: number): Label => {
      const jj = j < M - 1 ? j + 1 : ringLen - j; // אינדקס חצי ימני של נקודת היעד
      return segLabels[Math.min(M - 1, jj)];
    };

    // מכסים בקצוות: טבעות מתכווצות לכיוון המרכז (כך שגם החזית מחולקת לפנסים/גריל)
    const capRings = (ring: number[], dir: 1 | -1) => {
      const cx = 0;
      let cy = 0;
      for (const idx of ring) cy += positions[idx * 3 + 1];
      cy /= ring.length;
      const out: number[][] = [ring];
      const scales = [0.92, 0.84, 0.76, 0.68, 0.58, 0.46, 0.32, 0.16, 0.0];
      for (const sc of scales) {
        const nr: number[] = [];
        for (const idx of ring) {
          const x = positions[idx * 3], y = positions[idx * 3 + 1], z = positions[idx * 3 + 2];
          nr.push(positions.length / 3);
          positions.push(cx + (x - cx) * sc, cy + (y - cy) * sc, z + dir * 0.004 * (1 - sc));
        }
        out.push(nr);
      }
      return out;
    };
    const front = capRings(rings[0], -1);
    const rear = capRings(rings[rings.length - 1], 1);

    // ── משולשים לפי חלק ──
    const groups: number[][] = Array.from({ length: PART_COUNT }, () => []);
    const P = (i: number) => [positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]];
    const lampY = nose - 0.11;
    const tailY = Math.min(belt, tail) - 0.1;
    const roofMid = (roofF + roofR) / 2;
    const bPillar = spec.body === 'coupe' || spec.body === 'pickup' ? 99 : roofMid + (spec.body === 'van' ? 0.6 : 0.12);
    const cPillarHatch = spec.body === 'hatch' || spec.body === 'suv' ? roofR + 0.42 : -99;

    const classify = (cx: number, cy: number, cu: number, label: Label | 'cap', gh: number, beltY: number, b: number): Part => {
      const ax = Math.abs(cx);
      const frontZone = cu > half - cr * 0.95;
      const rearZone = cu < -half + cr * 0.95;
      // פנסים קדמיים: פס צר שעוטף את הפינה
      if (frontZone || (label === 'cap' && cu > 0)) {
        if (cy > lampY - 0.055 && cy < lampY + 0.06 && ax > W * 0.42) return ax > W - 0.09 ? (cx < 0 ? Part.BlinkL : Part.BlinkR) : Part.Head;
        if (cy > lampY - 0.2 && cy < lampY - 0.07 && ax < W * 0.5) return Part.Trim; // גריל
        if (cy < b + 0.16) return Part.Trim; // שפת פגוש
      }
      if (rearZone || (label === 'cap' && cu < 0)) {
        if (cy > tailY - 0.06 && cy < tailY + 0.065 && ax > W * 0.5) return ax > W - 0.1 ? (cx < 0 ? Part.BlinkL : Part.BlinkR) : Part.Brake;
        if (cy > tailY - 0.13 && cy < tailY - 0.07 && ax > W * 0.5 && ax < W * 0.72) return Part.Reverse;
        if (cy < b + 0.14) return Part.Trim;
        // שמשה אחורית בדלת תא המטען (האצ'בק, SUV, מסחרית)
        const tailTop = Math.min(belt, tail);
        if ((spec.body === 'hatch' || spec.body === 'suv' || spec.body === 'van') && cy > tailTop + 0.06 && cy < H - 0.11 && ax < W - s.tumble - 0.12) return Part.Glass;
      }
      if (label === 'cap') return Part.Paint;
      if (label === 'bottom') return Part.Trim;
      const sl = Math.abs(slope(cu));
      if (pickup && cu < roofR - 0.1 && (label === 'roof' || label === 'top') && cy < belt + 0.1) return Part.Trim; // כיסוי ארגז
      if (label === 'gh') {
        if (gh < 0.55 || cy < beltY + 0.035) return Part.Paint;
        if (Math.abs(cu - bPillar) < 0.06) return Part.Paint;
        if (Math.abs(cu - cPillarHatch) < 0.07) return Part.Paint;
        return Part.Glass;
      }
      if (label === 'roof') {
        if (gh > 0.5 && sl > 0.32 && !(spec.body === 'van' && cu < 0)) return Part.Glass;
        return Part.Paint;
      }
      return Part.Paint;
    };

    const quad = (a: number, b2: number, c: number, d: number, label: Label | 'cap', m: { u: number; gh: number; beltY: number; b: number }) => {
      const pa = P(a), pb = P(b2), pc = P(c), pd = P(d);
      const cx = (pa[0] + pb[0] + pc[0] + pd[0]) / 4;
      const cy = (pa[1] + pb[1] + pc[1] + pd[1]) / 4;
      const cu = -(pa[2] + pb[2] + pc[2] + pd[2]) / 4;
      const part = classify(cx, cy, cu, label, m.gh, m.beltY, m.b);
      groups[part].push(a, b2, d, b2, c, d);
    };

    // גוף: טבעת i → i+1 (u יורד = נעים אחורה)
    for (let i = 0; i < rings.length - 1; i++) {
      const r0 = rings[i], r1 = rings[i + 1];
      const m = meta[i].gh > meta[i + 1].gh ? meta[i + 1] : meta[i];
      const mm = { ...m, u: (meta[i].u + meta[i + 1].u) / 2 };
      for (let j = 0; j < ringLen; j++) {
        const j2 = (j + 1) % ringLen;
        quad(r0[j], r0[j2], r1[j2], r1[j], ringLabel(j), mm);
      }
    }
    const capQuads = (rs: number[][], flip: boolean, m: { u: number; gh: number; beltY: number; b: number }) => {
      for (let k = 0; k < rs.length - 1; k++) {
        for (let j = 0; j < ringLen; j++) {
          const j2 = (j + 1) % ringLen;
          if (flip) quad(rs[k][j], rs[k + 1][j], rs[k + 1][j2], rs[k][j2], 'cap', m);
          else quad(rs[k][j], rs[k][j2], rs[k + 1][j2], rs[k + 1][j], 'cap', m);
        }
      }
    };
    capQuads(front, true, meta[0]);
    capQuads(rear, false, meta[meta.length - 1]);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    const index: number[] = [];
    for (let g = 0; g < PART_COUNT; g++) {
      if (groups[g].length) geo.addGroup(index.length, groups[g].length, g);
      index.push(...groups[g]);
    }
    geo.setIndex(index);
    geo.computeVertexNormals();
    // בדיקת כיוון: הנורמל בצד ימין צריך להצביע החוצה (+x); אם לא — הופכים
    const n = geo.getAttribute('normal');
    const probe = rings[Math.floor(rings.length / 2)][8];
    if (n.getX(probe) < 0) {
      const idx = geo.getIndex()!;
      for (let i = 0; i < idx.count; i += 3) {
        const t = idx.getX(i + 1);
        idx.setX(i + 1, idx.getX(i + 2));
        idx.setX(i + 2, t);
      }
      geo.computeVertexNormals();
    }

    // תפרי דלתות (לפני/אחרי עמוד B)
    const doorSeams = spec.body === 'van' ? [windshieldBase - 0.1, bPillar - 0.05] : [windshieldBase - 0.05, Math.min(bPillar, roofMid) - 0.05, ...(spec.body === 'sedan' || spec.body === 'suv' || spec.body === 'hatch' ? [roofR + 0.5] : [])];

    return {
      geometry: geo,
      belt,
      halfWidth: W,
      windshieldBase,
      lampY,
      tailY,
      plateY: Math.max(sill + 0.2, r * 1.05),
      doorSeams,
      roofHeight: H,
    };
  }
}
