import * as THREE from 'three';
import { Surfaces, type SurfaceSet } from './Surfaces';

/**
 * Materials — ספריית חומרים פיזיקליים (PBR) למשחק.
 *
 * העיקרון: חומר = איך האור מתנהג עליו, לא רק "צבע".
 *   אספלט    — כהה ומחוספס; רטוב → כהה יותר וכמעט מראה
 *   בטון     — בהיר-אפרפר, מט לגמרי
 *   זכוכית   — כהה, חלקה מאוד; רואים בה את השמיים והבניינים (השתקפות)
 *   צבע רכב  — שכבת לכה שקופה (clearcoat) מעל צבע מתכתי
 *   מתכת     — מגולוונת (פנסים, מעקות) או צבועה
 *
 * הצבעים מגיעים מטבלאות "אמיתיות" ולא רוויות: גוונים של אבן, טיח, צבעי רכב נפוצים.
 */

/** מעמעם צבע רווי (0 = אפור, 1 = כמו שהוא) — כדי שגם צבעים ישנים בקוד לא ייראו כמו קריקטורה */
export function muted(hex: number, saturation = 0.55, lightness = 1): THREE.Color {
  const c = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  return c.setHSL(hsl.h, hsl.s * saturation, Math.min(1, hsl.l * lightness));
}

/** גווני טיח ואבן לבניינים (עיר ים-תיכונית) */
export const BUILDING_TINTS = [0xe2ddd3, 0xd3cdc2, 0xc4baa9, 0xb9b8b2, 0xeae5dc, 0xa7a196];
export const HOUSE_TINTS = [0xefe8da, 0xe6dccb, 0xf2ede4, 0xddd2c1];

/** צבעי רכבים נפוצים בכבישים (לבן, כסף, אפור, שחור, כחול כהה, בורדו...) */
export const TRAFFIC_PAINTS = [0xe8e9ea, 0xe8e9ea, 0xa3a7ac, 0x6b6f75, 0x16181b, 0x1f2c44, 0x5c1a1e, 0x8b8d88, 0x2e3a33, 0xc9c3b4];

/** חומרים שמשתנים כשהכביש רטוב */
const wetSet = new Set<THREE.MeshStandardMaterial>();

function surfaced(set: SurfaceSet, params: THREE.MeshStandardMaterialParameters = {}, normal = 1): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    map: set.map,
    roughnessMap: set.orm,
    metalnessMap: set.orm,
    normalMap: set.normalMap,
    normalScale: new THREE.Vector2(normal, normal),
    roughness: 1,
    metalness: 1,
    ...params,
  });
}

export const Materials = {
  /** כמה הכביש רטוב (0..1) — נקבע ע"י מזג האוויר לפני שבונים את העולם */
  wetness: 0,

  setWetness(w: number): void {
    Materials.wetness = w;
    for (const m of wetSet) Materials.applyWet(m);
  },

  /** כביש רטוב: צבע כהה יותר (המים "סופגים"), חספוס נמוך → השתקפויות של השמיים והפנסים */
  applyWet(m: THREE.MeshStandardMaterial): void {
    const w = Materials.wetness;
    if (!m.userData.wetBase) {
      m.userData.wetBase = { color: m.color.clone(), rough: m.roughness };
      wetSet.add(m);
      m.addEventListener('dispose', () => wetSet.delete(m));
    }
    const base = m.userData.wetBase as { color: THREE.Color; rough: number };
    m.color.copy(base.color).multiplyScalar(1 - 0.35 * w);
    m.roughness = base.rough * (1 - 0.62 * w);
    m.envMapIntensity = 0.45 + 1.1 * w;
  },

  asphalt(tint = 0xffffff): THREE.MeshStandardMaterial {
    const m = surfaced(Surfaces.asphalt(), { color: tint, metalness: 0 }, 0.7);
    m.metalnessMap = null;
    Materials.applyWet(m);
    return m;
  },

  /** מדרכה: מרצפות בטון */
  pavers(): THREE.MeshStandardMaterial {
    const m = surfaced(Surfaces.pavers(), { metalness: 0, side: THREE.DoubleSide }, 0.8);
    m.metalnessMap = null;
    Materials.applyWet(m);
    return m;
  },

  concrete(tint = 0xffffff): THREE.MeshStandardMaterial {
    const m = surfaced(Surfaces.concrete(), { color: tint, metalness: 0, side: THREE.DoubleSide }, 0.6);
    m.metalnessMap = null;
    return m;
  },

  grass(): THREE.MeshStandardMaterial {
    const m = surfaced(Surfaces.grass(), { metalness: 0 }, 0.5);
    m.metalnessMap = null;
    return m;
  },

  bark(): THREE.MeshStandardMaterial {
    const m = surfaced(Surfaces.bark(), { metalness: 0 }, 1);
    m.metalnessMap = null;
    return m;
  },

  /** עלווה: מעט "אור עובר" מלמטה (sheen) — כמו עלים אמיתיים */
  foliage(tint = 0xffffff): THREE.MeshStandardMaterial {
    const m = surfaced(Surfaces.foliage(), { color: tint, metalness: 0 }, 0.55);
    m.metalnessMap = null;
    return m;
  },

  roofTiles(): THREE.MeshStandardMaterial {
    const m = surfaced(Surfaces.roofTiles(), { metalness: 0 }, 1);
    m.metalnessMap = null;
    return m;
  },

  roofGravel(): THREE.MeshStandardMaterial {
    const m = surfaced(Surfaces.roofGravel(), { metalness: 0 }, 0.8);
    m.metalnessMap = null;
    return m;
  },

  /** חזית: טיח + חלונות זכוכית מחזירים; בלילה חלק מהחלונות מוארים */
  facade(tint: number, night: boolean, kind: 'office' | 'tower' | 'house'): THREE.MeshStandardMaterial {
    const set = kind === 'tower' ? Surfaces.glassTower(night) : kind === 'house' ? Surfaces.house(night) : Surfaces.facade(night);
    const m = surfaced(set, { color: tint, envMapIntensity: kind === 'tower' ? 1.25 : 1 }, 0.9);
    if (night && set.emissiveMap) {
      m.emissive.set(0xffffff);
      m.emissiveMap = set.emissiveMap;
      m.emissiveIntensity = 1.05;
    }
    return m;
  },

  /** סימון על הכביש: צבע לבן "משומש", מעט מחזיר */
  roadPaint(hex = 0xc4c4bd): THREE.MeshStandardMaterial {
    const m = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.7, metalness: 0 });
    Materials.applyWet(m);
    return m;
  },

  /** פסי גלגלים: שכבה כהה ושקופה מעל האספלט (בגשם — מבריקה יותר) */
  tireTracks(opacity: number): THREE.MeshStandardMaterial {
    const m = new THREE.MeshStandardMaterial({ color: 0x0b0b0c, roughness: 0.55, metalness: 0, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    Materials.applyWet(m);
    return m;
  },

  /** פלדה מגולוונת (מעקות, עמודים) */
  galvanized(): THREE.MeshStandardMaterial {
    return new THREE.MeshStandardMaterial({ color: 0x9a9fa4, metalness: 0.9, roughness: 0.42 });
  },

  /** מתכת צבועה (עמודי תאורה, רמזורים) */
  paintedMetal(hex = 0x2f3236): THREE.MeshStandardMaterial {
    return new THREE.MeshStandardMaterial({ color: hex, metalness: 0.35, roughness: 0.5 });
  },

  /** זכוכית אמיתית: כמעט שחורה מבפנים, וכל הצבע שלה הוא השתקפות */
  glass(tint = 0x14191e): THREE.MeshPhysicalMaterial {
    return new THREE.MeshPhysicalMaterial({ color: tint, metalness: 0, roughness: 0.03, ior: 1.52, specularIntensity: 1, envMapIntensity: 1.4, clearcoat: 1, clearcoatRoughness: 0.02 });
  },

  /** צבע רכב: בסיס (מתכתי או אטום) + שכבת לכה שקופה */
  carPaint(hex: number): THREE.MeshPhysicalMaterial {
    const c = new THREE.Color(hex);
    const hsl = { h: 0, s: 0, l: 0 };
    c.getHSL(hsl);
    // לבן ושחור — צבע אטום; שאר הצבעים — מטאלי
    const solid = hsl.s < 0.08 && (hsl.l > 0.82 || hsl.l < 0.12);
    return new THREE.MeshPhysicalMaterial({
      color: c,
      metalness: solid ? 0.05 : 0.55,
      roughness: solid ? 0.35 : 0.42,
      clearcoat: 1,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.1,
    });
  },

  /** גומי צמיגים */
  rubber(): THREE.MeshStandardMaterial {
    return new THREE.MeshStandardMaterial({ color: 0x18181a, roughness: 0.92, metalness: 0 });
  },

  /** חישוקי אלומיניום */
  alloy(): THREE.MeshStandardMaterial {
    return new THREE.MeshStandardMaterial({ color: 0xb9bcc0, metalness: 1, roughness: 0.28 });
  },

  /** פלסטיק שחור מט (פגושים, ספים) */
  plastic(hex = 0x1a1b1d): THREE.MeshStandardMaterial {
    return new THREE.MeshStandardMaterial({ color: hex, roughness: 0.7, metalness: 0 });
  },
};
