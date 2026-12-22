import * as THREE from 'three';
import { RoadPath } from './RoadPath';
import { CarModel } from '../vehicles/CarModel';
import { broadTree, pineTree } from '../render/Trees';
import { buildingDetails } from './BuildingDetails';
import { VEHICLES } from '../vehicles/VehicleSpecs';
import { BUILDING_TINTS, HOUSE_TINTS, Materials, muted, TRAFFIC_PAINTS } from '../render/Materials';
import { Textures } from './Textures';

/** מספרים "אקראיים" אבל קבועים לפי seed — כך מקטע שנבנה מחדש נראה אותו דבר */
function seededRandom(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * StripBuilder — בונה "רצועות" שטוחות שעוקבות אחרי הכביש
 * (אספלט, קווי נתיב, מדרכה...). כל רצועה מוגדרת ע"י טווח z וטווח צידי.
 */
class StripBuilder {
  private positions: number[] = [];
  private uvs: number[] = [];
  private indices: number[] = [];

  constructor(private path: RoadPath) {}

  /** yA / yB — גובה כל צד: מספר קבוע, או פונקציה של z (לאדמה שמשתנה לאורך הדרך) */
  add(zFrom: number, zTo: number, latA: number, latB: number, yA: Height = 0.0, yB: Height = yA, step = 2): void {
    const hA = typeof yA === 'number' ? () => yA : yA;
    const hB = typeof yB === 'number' ? () => yB : yB;
    const steps = Math.max(1, Math.ceil(Math.abs(zFrom - zTo) / step));
    const base = this.positions.length / 3;
    for (let i = 0; i <= steps; i++) {
      const z = zFrom + ((zTo - zFrom) * i) / steps;
      const a = this.path.pointAt(z, latA);
      const b = this.path.pointAt(z, latB);
      this.positions.push(a.x, a.y + hA(z), a.z, b.x, b.y + hB(z), b.z);
      this.uvs.push(latA / 4, -z / 4, latB / 4, -z / 4);
      if (i > 0) {
        const k = base + (i - 1) * 2;
        // סדר הקודקודים קובע לאיזה צד המשטח "פונה" — כאן כלפי מעלה
        if (latB > latA) this.indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
        else this.indices.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
      }
    }
  }

  build(): THREE.BufferGeometry | null {
    if (this.indices.length === 0) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    geo.setIndex(this.indices);
    geo.computeVertexNormals();
    return geo;
  }
}

/** חומר חזית + המידות של אריח הטקסטורה במטרים (כדי שהחלונות יהיו בגודל אמיתי בכל בניין) */
interface FacadeKind {
  mats: THREE.Material[];
  tileW: number;
  tileH: number;
  /** טיח באותו גוון (מרפסות, מעקה גג) */
  plaster: THREE.Material;
}

/** חומרים וגיאומטריות משותפים לכל המקטעים (נוצרים פעם אחת) — חומרים פיזיקליים אמיתיים */
class RoadKit {
  readonly asphalt = Materials.asphalt();
  readonly paint = Materials.roadPaint(0xc4c4bd);
  readonly yellowPaint = Materials.roadPaint(0xc4a136);
  readonly sidewalk = Materials.pavers();
  readonly ground: THREE.MeshStandardMaterial;
  readonly concrete = Materials.concrete(0xd8d5ce);
  readonly metal = Materials.galvanized();
  readonly darkMetal = Materials.paintedMetal(0x34373b);
  readonly trunk = Materials.bark();
  readonly rock = Materials.concrete(0xa49a8b);
  readonly lampHead: THREE.MeshStandardMaterial;
  /** בלילה: "שלולית אור" על הכביש מתחת לכל פנס (במקום מאות אורות אמיתיים — זול ונראה אמיתי) */
  readonly lightPool: THREE.MeshBasicMaterial | null;
  readonly poolGeo = new THREE.PlaneGeometry(1, 1);
  readonly offices: FacadeKind[];
  readonly towers: FacadeKind[];
  readonly houses: FacadeKind[];
  readonly limitSign: THREE.MeshStandardMaterial;
  readonly shoulder = Materials.asphalt(0xc2beb5);
  readonly tracksWide = Materials.tireTracks(0.07);
  readonly tracksCore = Materials.tireTracks(0.08);
  readonly rumble = Materials.asphalt(0x8a8a8a);

  readonly box = new THREE.BoxGeometry(1, 1, 1);
  readonly pole = new THREE.CylinderGeometry(0.08, 0.1, 1, 12);
  readonly sphere = new THREE.IcosahedronGeometry(1, 1);
  readonly cone = new THREE.ConeGeometry(1, 1, 14);
  readonly disc = new THREE.CircleGeometry(0.45, 24);
  readonly arrowGeo = new THREE.PlaneGeometry(0.9, 3.6);
  /** גג רעפים: פירמידה עם בסיס ריבועי מיושר לצירים */
  readonly roofGeo = new THREE.ConeGeometry(1, 1, 4).rotateY(Math.PI / 4).translate(0, 0.5, 0);
  readonly roofs = [0xffffff, 0xe8ddd6, 0xc9c0ba].map((c) => {
    const m = Materials.roofTiles();
    m.color.set(c);
    return m;
  });
  readonly hedge = Materials.foliage(0xb7c2a8);
  /** דגמי רכבים חונים (נבנים לפי הצורך, ומשוכפלים) */
  private parkedModels: CarModel[] = [];
  readonly glass = Materials.glass();
  readonly tyre = Materials.rubber();
  readonly arrowMat = new THREE.MeshStandardMaterial({ map: Textures.roadArrow(), color: 0xdedfd9, transparent: true, alphaTest: 0.4, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 });
  /** פרטי בניין: ויטרינות, שלטים, סוככים, מזגנים, דודי שמש */
  readonly detail = {
    glass: Materials.glass(0x2c353d),
    sign: Materials.paintedMetal(0x2c2f33),
    fabric: new THREE.MeshStandardMaterial({ color: 0x5f5a4f, roughness: 0.95, side: THREE.DoubleSide }),
    metal: new THREE.MeshStandardMaterial({ color: 0xc4c7c9, metalness: 0.45, roughness: 0.45 }),
    panel: new THREE.MeshStandardMaterial({ color: 0x1b222c, metalness: 0.6, roughness: 0.18 }),
  };
  private detailGeos = new Map<string, THREE.BufferGeometry | null>();

  detailMesh(kind: FacadeKind, d: number, h: number, w: number, side: number, variant: number, opts: { balconies: boolean; shops: boolean; rooftop: boolean }): THREE.Mesh | null {
    const key = `${d}|${h}|${w}|${kind.tileW}|${side}|${variant}|${+opts.balconies}${+opts.shops}${+opts.rooftop}`;
    let geo = this.detailGeos.get(key);
    if (geo === undefined) {
      geo = buildingDetails(d, h, w, kind.tileW, side, variant, opts);
      this.detailGeos.set(key, geo);
    }
    if (!geo) return null;
    const D = this.detail;
    const m = new THREE.Mesh(geo, [kind.plaster, D.glass, D.sign, D.fabric, D.metal, D.panel]);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  }

  /** גיאומטריות בניינים לפי גודל (עם UV שמותאם לגודל — חלון = חלון אמיתי) */
  private buildingGeos = new Map<string, THREE.BufferGeometry>();

  constructor(groundColor: number, night: boolean, limitKmh: number) {
    this.ground = Materials.grass();
    this.ground.color.copy(muted(groundColor, 0.35, 1.9));
    this.lampHead = new THREE.MeshStandardMaterial({ color: 0xf4efe2, emissive: 0xffd9a0, emissiveIntensity: night ? 6 : 0.0, roughness: 0.3 });
    this.lightPool = night
      ? new THREE.MeshBasicMaterial({ map: Textures.lightPool(), color: new THREE.Color(0xffc887).multiplyScalar(0.55), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 })
      : null;
    const roof = Materials.roofGravel();
    const kind = (tint: number, k: 'office' | 'tower' | 'house', tileW: number, tileH: number): FacadeKind => {
      const f = Materials.facade(tint, night, k);
      return { mats: [f, f, roof, roof, f, f], tileW, tileH, plaster: (() => { const m = Materials.concrete(tint); m.color.multiplyScalar(1.22); return m; })() };
    };
    this.offices = BUILDING_TINTS.map((c) => kind(c, 'office', 9, 13.2));
    this.towers = [0xffffff, 0xd9e0e6, 0xc8cbc4].map((c) => kind(c, 'tower', 9, 13.2));
    this.houses = HOUSE_TINTS.map((c) => kind(c, 'house', 10, 6.4));
    this.limitSign = new THREE.MeshStandardMaterial({ map: Textures.speedLimit(limitKmh), roughness: 0.5 });
  }

  /** דגם רכב חונה: סוג וצבע לפי n (עד 9 דגמים שונים) */
  parkedCar(n: number): THREE.Object3D {
    const i = n % 9;
    if (!this.parkedModels[i]) {
      const kinds = ['hatchback', 'sedan', 'suv'] as const;
      const m = new CarModel(VEHICLES[kinds[i % 3]], TRAFFIC_PAINTS[(i * 3 + 1) % TRAFFIC_PAINTS.length]);
      m.root.traverse((o) => (o.castShadow = (o as THREE.Mesh).isMesh));
      this.parkedModels[i] = m;
    }
    return this.parkedModels[i].root;
  }

  /** קופסת בניין בגודל אמיתי. UV של הקירות = מטרים / גודל האריח, כך שקומה היא תמיד 3.3 מ' */
  buildingGeo(d: number, h: number, w: number, tileW: number, tileH: number): THREE.BufferGeometry {
    const key = `${d}|${h}|${w}|${tileW}`;
    const hit = this.buildingGeos.get(key);
    if (hit) return hit;
    const g = new THREE.BoxGeometry(d, h, w);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    // סדר הפאות ב-BoxGeometry: +x, -x, +y, -y, +z, -z (4 קודקודים לכל פאה)
    const across = [w, w, d, d, d, d];
    const up = [h, h, w, w, h, h];
    for (let face = 0; face < 6; face++) {
      const top = face === 2 || face === 3;
      const ru = top ? across[face] / 8 : Math.max(1, Math.round(across[face] / tileW * 2) / 2);
      const rv = top ? up[face] / 8 : h / tileH;
      for (let k = 0; k < 4; k++) {
        const i = face * 4 + k;
        uv.setXY(i, uv.getX(i) * ru, uv.getY(i) * rv);
      }
    }
    this.buildingGeos.set(key, g);
    return g;
  }

  dispose(): void {
    for (const g of this.buildingGeos.values()) g.dispose();
    for (const g of this.detailGeos.values()) g?.dispose();
    Object.values(this.detail).forEach((m) => m.dispose());
    for (const m of this.parkedModels) m?.dispose();
    this.parkedModels = [];
    const seen = new Set<unknown>();
    const kill = (v: unknown) => {
      if (!v || seen.has(v)) return;
      seen.add(v);
      if (Array.isArray(v)) v.forEach(kill);
      else if ((v as FacadeKind).mats) {
        (v as FacadeKind).mats.forEach(kill);
        kill((v as FacadeKind).plaster);
      }
      else if (typeof (v as { dispose?: unknown }).dispose === 'function') (v as { dispose(): void }).dispose();
    };
    for (const v of Object.values(this)) if (!(v instanceof Map)) kill(v);
  }
}

type Height = number | ((z: number) => number);

const CHUNK = 40;
/** כמה מטרים לכל כיוון ממרכז תחנת דלק "שמורים" לה (בלי בניינים, מעקה ועצים) */
export const STATION_HALF = 64;

/** מה הכביש צריך לדעת על הצמתים שלאורכו */
export interface RoadZones {
  /** הצומת הקרוב ביותר ל-z (מרכזו לאורך הכביש ומידותיו), או null */
  junctionNear(z: number): { z: number; half: number; zone: number } | null;
  /** בניינים לא נבנים קרוב יותר מזה למרכז צומת */
  buildingMargin: number;
  /** מרכז תחנת הדלק הקרובה (בצד ימין של הרחוב), או null */
  stationNear?(z: number): number | null;
  /** רחוב חד-סטרי: 1 = נוסעים רק "קדימה" (Z שלילי), -1 = רק "אחורה". undefined = דו-סטרי */
  oneWay?: 1 | -1;
  /** קטע שבו קו ההפרדה מקווקו (מותר לעקוף מכשול), למשל ליד רכב חונה שבולט לכביש */
  dashedCenter?(z: number): boolean;
  /** קטע בצד ימין שצריך להיות פנוי מעצים ופנסים (מפרץ חנייה בטסט) */
  keepClear?(z: number): boolean;
  /** מכוניות חונות לאורך המדרכות (שכונה "סואנת") */
  parkedCars?: boolean;
}

const NO_ZONES: RoadZones = { junctionNear: () => null, buildingMargin: 0 };

/**
 * Road — הכביש והנוף שסביבו, בנויים מ"מקטעים" של 40 מטר.
 * כשהרכב מתקדם — מקטעים ישנים נמחקים ומקטעים חדשים נבנים לפניו.
 * כך אפשר לנסוע לאינסוף בלי שהזיכרון יתמלא.
 */
export class Road {
  readonly path: RoadPath;
  private kit: RoadKit;
  private chunks = new Map<number, THREE.Group>();
  private root = new THREE.Group();

  constructor(
    /** לאן להוסיף את הכביש (הסצנה, או הקבוצה המסובבת של רחוב) */
    parent: THREE.Object3D,
    path: RoadPath,
    night: boolean,
    private zones: RoadZones = NO_ZONES,
    /** מספר שמשנה את ה"אקראיות" של הנוף — לכל רחוב נוף אחר */
    private seed = 0,
  ) {
    this.path = path;
    const groundColors = { neighborhood: 0x6a7a58, city: 0x6f7a5c, highway: 0x8b8a5a, mountain: 0x7d7355 };
    this.kit = new RoadKit(groundColors[path.config.kind], night, path.config.speedLimitKmh);
    parent.add(this.root);
  }

  /** אזור צומת (כולל מעבר חצייה) — בלי מדרכות, קווים, עצים ותמרורים */
  private isIntersectionZone(z: number): boolean {
    const j = this.zones.junctionNear(z);
    return !!j && Math.abs(z - j.z) <= j.zone;
  }

  /** לב הצומת — את האספלט שם מצייר הצומת עצמו */
  private isJunctionCore(z: number): boolean {
    const j = this.zones.junctionNear(z);
    return !!j && Math.abs(z - j.z) < j.half;
  }

  /** המרחק מ-z למרכז תחנת הדלק הקרובה */
  private stationDist(z: number): number {
    const c = this.zones.stationNear?.(z);
    return c === null || c === undefined ? Infinity : Math.abs(z - c);
  }

  /** הצד הימני (x חיובי) שמור לתחנת דלק בנקודה הזו */
  private reservedRight(z: number): boolean {
    return this.stationDist(z) < STATION_HALF;
  }

  /** האם מותר לשים חפץ (עץ, בניין, מעקה) בצד ובנקודה האלה */
  private freeAt(z: number, lat: number): boolean {
    return lat < 0 || (!this.reservedRight(z) && !this.zones.keepClear?.(z));
  }

  private buildingsAllowed(z: number): boolean {
    const j = this.zones.junctionNear(z);
    return !j || Math.abs(z - j.z) > Math.max(j.zone + 1, this.zones.buildingMargin);
  }

  /**
   * נקרא כל פריים: מוודא שיש מקטעים סביב הרכב.
   * @param ahead כמה מטרים לבנות "קדימה" (לכיוון Z שלילי)
   */
  update(carZ: number, ahead = 520, behind = 80): void {
    const first = Math.floor(-(carZ + behind) / CHUNK);
    const last = Math.floor(-(carZ - ahead) / CHUNK);
    for (let i = first; i <= last; i++) {
      if (!this.chunks.has(i)) this.buildChunk(i);
    }
    for (const [i, group] of this.chunks) {
      if (i < first - 1 || i > last + 1) this.removeChunk(i, group);
    }
  }

  /** מוחק את המקטעים שבטווח — הם ייבנו מחדש (עם הסימון העדכני) בפריים הבא */
  invalidate(zFrom: number, zTo: number): void {
    const a = Math.floor(-Math.max(zFrom, zTo) / CHUNK), b = Math.floor(-Math.min(zFrom, zTo) / CHUNK);
    for (const [i, g] of [...this.chunks]) if (i >= a && i <= b) this.removeChunk(i, g);
  }

  dispose(): void {
    for (const [i, g] of this.chunks) this.removeChunk(i, g);
    this.root.removeFromParent();
    this.kit.dispose();
  }

  // ───────── בניית מקטע ─────────

  private removeChunk(i: number, group: THREE.Group): void {
    group.traverse((o) => {
      // מוחקים רק גיאומטריות "פרטיות" של המקטע, לא את המשותפות
      if (o instanceof THREE.Mesh && o.userData.ownGeometry) o.geometry.dispose();
    });
    group.removeFromParent();
    this.chunks.delete(i);
  }

  private buildChunk(i: number): void {
    const group = new THREE.Group();
    const z0 = -i * CHUNK;
    const z1 = -i * CHUNK - CHUNK;
    const p = this.path;
    const cfg = p.config;
    const hw = p.halfWidth;
    const edge = p.edgeWidth; // סוף השוליים
    const k = this.kit;

    const addStrips = (mat: THREE.Material, fill: (b: StripBuilder) => void, receiveShadow = true) => {
      const b = new StripBuilder(p);
      fill(b);
      const geo = b.build();
      if (!geo) return;
      const mesh = new THREE.Mesh(geo, mat);
      mesh.receiveShadow = receiveShadow;
      mesh.userData.ownGeometry = true;
      group.add(mesh);
    };

    // קטעי z "פתוחים" — לא בתוך צומת (שם מדלגים על קווים ומדרכות)
    const openRanges = Road.ranges(z0, z1, (z) => this.isIntersectionZone(z));
    const asphaltRanges = Road.ranges(z0, z1, (z) => this.isJunctionCore(z));

    // 1. אספלט (חוץ מלב הצומת) + שוליים סלולים בגוון בהיר יותר
    addStrips(k.asphalt, (b) => {
      for (const [a, c] of asphaltRanges) b.add(a, c, -hw, hw);
    });
    if (edge > hw) {
      addStrips(k.shoulder, (b) => {
        b.add(z0, z1, hw, edge, 0.005);
        b.add(z0, z1, -edge, -hw, 0.005);
      });
      // "פסי רעש" מחורצים בשוליים — מזהירים כשסוטים מהנתיב
      addStrips(k.rumble, (b) => {
        for (let z = Math.ceil(z0 / 1.2) * 1.2; z > z1 + 0.5; z -= 1.2) {
          b.add(z, z - 0.5, hw + 0.15, hw + 0.75, 0.012, 0.012, 1);
          b.add(z, z - 0.5, -hw - 0.75, -hw - 0.15, 0.012, 0.012, 1);
        }
      }, false);
    }

    // 1ב. "פסי גלגלים": האספלט כהה וחלק יותר איפה שהגלגלים עוברים (שתי שכבות שקופות = מעבר רך)
    const median = cfg.hasMedianBarrier ? 0.6 : 0;
    for (const [mat, half] of [[k.tracksWide, 0.42], [k.tracksCore, 0.2]] as const) {
      addStrips(mat, (b) => {
        for (const [a, c] of asphaltRanges) {
          for (let lane = 0; lane < cfg.lanesPerSide; lane++) {
            for (const side of [1, -1]) {
              const center = side * (median + (lane + 0.5) * cfg.laneWidth);
              for (const off of [-0.8, 0.8]) b.add(a, c, center + off - half, center + off + half, 0.006, 0.006, 4);
            }
          }
        }
      }, false);
    }

    // 2. קווים
    const line = 0.15;
    const lift = 0.02;
    addStrips(k.paint, (b) => {
      for (const [a, c] of openRanges) {
        // קווי שוליים
        b.add(a, c, hw - 0.5, hw - 0.5 + line, lift);
        b.add(a, c, -hw + 0.5 - line, -hw + 0.5, lift);
        if (this.zones.oneWay) {
          // חד-סטרי: קו מקווקו במרכז (שני הנתיבים באותו כיוון — מותר לעבור ביניהם)
          for (let z = Math.ceil(a / 9) * 9; z > c; z -= 9) {
            const from = Math.min(z, a);
            const to = Math.max(z - 3, c);
            if (from > to) b.add(from, to, -line / 2, line / 2, lift, lift, 3);
          }
        } else if (!cfg.hasMedianBarrier) {
          // קו הפרדה כפול במרכז (אסור לחצות!) — חוץ מקטע "מקווקו" ליד מכשול
          const dashed = this.zones.dashedCenter;
          for (const [a2, c2] of Road.ranges(a, c, (z) => !!dashed?.(z))) {
            b.add(a2, c2, -0.2, -0.2 + line, lift);
            b.add(a2, c2, 0.05, 0.05 + line, lift);
          }
          if (dashed) {
            for (let z = Math.ceil(a / 6) * 6; z > c; z -= 6) {
              if (!dashed(z - 1.5)) continue;
              const from = Math.min(z, a);
              const to = Math.max(z - 3, c);
              if (from > to) b.add(from, to, -line / 2, line / 2, lift, lift, 3);
            }
          }
        }
        // קווים מקווקווים בין נתיבים
        for (let lane = 1; lane < cfg.lanesPerSide; lane++) {
          for (const side of [1, -1] as const) {
            const lat = side * ((cfg.hasMedianBarrier ? 0.6 : 0) + lane * cfg.laneWidth);
            for (let z = Math.ceil(a / 9) * 9; z > c; z -= 9) {
              const from = Math.min(z, a);
              const to = Math.max(z - 3, c);
              if (from > to) b.add(from, to, lat - line / 2, lat + line / 2, lift, lift, 3);
            }
          }
        }
      }
    }, false);

    // חיצים לבנים על הכביש ברחוב חד-סטרי (בשני הנתיבים, באמצע המקטע)
    if (this.zones.oneWay) {
      const zm = (z0 + z1) / 2;
      if (!this.isIntersectionZone(zm) && !this.isIntersectionZone(zm + 12) && !this.isIntersectionZone(zm - 12)) {
        for (const lat of [-cfg.laneWidth / 2, cfg.laneWidth / 2]) {
          const arrow = new THREE.Mesh(k.arrowGeo, k.arrowMat);
          const pt = p.pointAt(zm, lat);
          arrow.position.set(pt.x, pt.y + 0.025, pt.z);
          arrow.rotation.set(-Math.PI / 2, 0, this.zones.oneWay > 0 ? 0 : Math.PI);
          group.add(arrow);
        }
      }
    }

    // 3. מחוץ לכביש: מדרכות בעיר, אדמה בחוץ.
    // בהרים האדמה עולה בצדדים — אבל ליד תחנת דלק היא משתטחת בהדרגה (בצד ימין)
    const slopeRight = (z: number) => Math.min(1, Math.max(0, (this.stationDist(z) - STATION_HALF) / 35));
    const ground = (lat: number, z = 0) => {
      if (cfg.kind !== 'mountain') return 0;
      const rise = Math.max(0, Math.abs(lat) - edge) / 9;
      return lat > 0 ? rise * slopeRight(z) : rise;
    };
    addStrips(k.ground, (b) => {
      b.add(z0, z1, edge, edge + 90, -0.05, (z) => ground(edge + 90, z) - 0.05, 2);
      b.add(z0, z1, -edge - 90, -edge, ground(-edge - 90) - 0.05, -0.05, 4);
    });
    if (cfg.kind === 'city' || cfg.kind === 'neighborhood') {
      const rightWalk = Road.ranges(z0, z1, (z) => this.isIntersectionZone(z) || this.reservedRight(z));
      addStrips(k.sidewalk, (b) => {
        for (const [a, c] of rightWalk) {
          b.add(a, c, hw, hw + 5, 0.15);
          b.add(a, c, hw, hw, 0, 0.15); // הדופן האנכית של אבן השפה
        }
        for (const [a, c] of openRanges) {
          b.add(a, c, -hw - 5, -hw, 0.15);
          b.add(a, c, -hw, -hw, 0.15, 0);
        }
      });
    }

    // 4. נוף — לפי סוג הדרך
    const rand = seededRandom(i * 7919 + cfg.kind.length * 131 + this.seed * 104729);
    const place = (mesh: THREE.Object3D, z: number, lat: number, rotY = 0) => {
      const pt = p.pointAt(z, lat);
      mesh.position.set(pt.x, pt.y + ground(lat, z), pt.z);
      mesh.rotation.y = p.headingAt(z) + rotY;
      group.add(mesh);
      return mesh;
    };

    if (cfg.kind === 'city' || cfg.kind === 'neighborhood') this.cityScenery(z0, z1, hw, rand, place);
    if (this.zones.parkedCars) this.parkedCars(z0, z1, hw, rand, place);
    if (cfg.kind === 'highway') this.highwayScenery(z0, z1, edge, rand, place, addStrips);
    if (cfg.kind === 'mountain') this.mountainScenery(z0, z1, edge, rand, place);

    // תמרור מהירות כל 280 מ'
    for (let z = Math.ceil(z0 / 280) * 280; z > z1; z -= 280) {
      if (z === 0 || this.isIntersectionZone(z) || this.reservedRight(z)) continue;
      const post = new THREE.Group();
      const pole = new THREE.Mesh(k.pole, k.darkMetal);
      pole.scale.set(1, 2.6, 1);
      pole.position.y = 1.3;
      const sign = new THREE.Mesh(k.disc, k.limitSign);
      sign.position.set(0, 2.5, 0.08);
      post.add(pole, sign);
      place(post, z, cfg.kind === 'city' || cfg.kind === 'neighborhood' ? hw + 1 : edge + 0.8);
    }

    this.root.add(group);
    this.chunks.set(i, group);
  }

  /** מפרק את [z0..z1] לטווחים שבהם blocked(z) לא מתקיים */
  private static ranges(z0: number, z1: number, blocked: (z: number) => boolean): [number, number][] {
    const out: [number, number][] = [];
    let start: number | null = null;
    for (let z = z0; z >= z1; z -= 0.5) {
      const b = blocked(z);
      if (!b && start === null) start = z;
      if ((b || z - 0.5 < z1) && start !== null) {
        out.push([start, b ? z + 0.5 : z1]);
        start = null;
      }
    }
    return out.filter(([a, c]) => a - c > 0.01);
  }

  /** מכוניות חונות, חצי על המדרכה (בכל צד, לא ליד צמתים ולא ליד מכשול מתוסרט) */
  private parkedCars(z0: number, z1: number, hw: number, rand: () => number, place: PlaceFn): void {
    const k = this.kit;
    for (const side of [1, -1] as const) {
      for (let z = z0 - 4 - rand() * 8; z > z1 + 3; z -= 9 + rand() * 14) {
        if (rand() < 0.45) continue;
        const near = (dz: number) => this.isIntersectionZone(z + dz) || this.zones.dashedCenter?.(z + dz);
        if (near(0) || near(8) || near(-8) || near(14) || near(-14)) continue;
        if (side > 0 && this.reservedRight(z)) continue;
        // רכב אמיתי (העתק של דגם משותף — אותן גיאומטריות וחומרים, כמעט בלי עלות)
        const car = k.parkedCar(Math.floor(rand() * 1000)).clone();
        // חצי על המדרכה: גלגלי צד אחד על אבן השפה
        car.rotation.z = side * 0.09;
        place(car, z, side * (hw + 0.55), side > 0 ? 0 : Math.PI).position.y += 0.075;
      }
    }
  }

  private cityScenery(z0: number, z1: number, hw: number, rand: () => number, place: PlaceFn): void {
    const k = this.kit;
    // בשכונה: בתים נמוכים עם גג רעפים וגדר חיה, רחוקים יותר מהמדרכה
    const low = this.path.config.kind === 'neighborhood';
    for (const side of [1, -1]) {
      // בניינים
      let z = z0 - rand() * 4;
      while (z > z1) {
        const w = low ? 9 + rand() * 5 : 10 + rand() * 12;
        const h = low ? 4.5 + rand() * 3.5 : 8 + rand() * 30;
        const d = low ? 9 + rand() * 3 : 10 + rand() * 8;
        const free = side < 0 || (!this.reservedRight(z) && !this.reservedRight(z - w / 2) && !this.reservedRight(z - w));
        if (free && this.buildingsAllowed(z) && this.buildingsAllowed(z - w)) {
          // מגדלים גבוהים — חלקם קיר מסך מזכוכית; השאר טיח עם חלונות
          const pick = rand();
          const kinds = low ? k.houses : h > 26 && pick < 0.45 ? k.towers : k.offices;
          const kind = kinds[Math.floor(((pick * 7.31) % 1) * kinds.length)];
          const R = (x: number) => Math.round(x * 2) / 2;
          const b = new THREE.Mesh(k.buildingGeo(R(d), R(h), R(w), kind.tileW, kind.tileH), kind.mats);
          b.castShadow = true;
          b.receiveShadow = true;
          const lat = side * (hw + (low ? 10 : 6) + d / 2);
          place(b, z - w / 2, lat).position.y += h / 2;
          if (!low) {
            // מרפסות, חנויות, מזגנים ודודי שמש — עומק וצללים אמיתיים
            const tower = kinds === k.towers;
            const det = k.detailMesh(kind, R(d), R(h), R(w), side, Math.floor(pick * 12), { balconies: !tower, shops: !tower && h < 30, rooftop: true });
            if (det) place(det, z - w / 2, lat).position.y += h / 2;
          }
          if (low) {
            const roof = new THREE.Mesh(k.roofGeo, k.roofs[Math.floor(rand() * k.roofs.length)]);
            roof.scale.set(d * 0.78, 2.2 + rand(), w * 0.78);
            roof.castShadow = true;
            place(roof, z - w / 2, lat).position.y += h;
            const hedge = new THREE.Mesh(k.box, k.hedge);
            hedge.scale.set(0.8, 1, w);
            place(hedge, z - w / 2, side * (hw + 7)).position.y += 0.5;
          }
        }
        z -= w + (low ? 5 : 1) + rand() * 3;
      }
      // עצים ופנסי רחוב על המדרכה
      for (let tz = Math.ceil(z0 / 16) * 16; tz > z1; tz -= 16) {
        if (this.isIntersectionZone(tz) || !this.freeAt(tz, side)) continue;
        if ((tz / 16) % 2 === 0) this.addLamp(place, tz, side * (hw + 0.6), side);
        else this.addTree(place, tz, side * (hw + 3.2), 0.9 + rand() * 0.4);
      }
    }
  }

  private highwayScenery(z0: number, z1: number, hw: number, rand: () => number, place: PlaceFn, addStrips: AddStripsFn): void {
    const k = this.kit;
    // מעקה בטון במרכז ומעקות פלדה בצדדים
    addStrips(k.concrete, (b) => {
      b.add(z0, z1, -0.3, -0.3, 0, 0.9, 4);
      b.add(z0, z1, 0.3, 0.3, 0.9, 0, 4);
      b.add(z0, z1, -0.3, 0.3, 0.9, 0.9, 4);
    });
    // (hw כאן = סוף השוליים). בכניסה לתחנת דלק אין מעקה ימני
    addStrips(k.metal, (b) => {
      for (const [a, c] of Road.ranges(z0, z1, (z) => this.reservedRight(z))) b.add(a, c, hw + 0.4, hw + 0.4, 0.45, 0.8, 4);
      b.add(z0, z1, -hw - 0.4, -hw - 0.4, 0.8, 0.45, 4);
    });
    for (let z = Math.ceil(z0 / 40) * 40; z > z1; z -= 40) this.addLamp(place, z, 0, 1, true);
    // גבעות ועצים ברקע
    for (let n = 0; n < 4; n++) {
      const side = rand() < 0.5 ? -1 : 1;
      const z = z0 - rand() * CHUNK;
      const lat = side * (hw + 6 + rand() * 30);
      const s = 1 + rand() * 0.6;
      if (this.freeAt(z, lat)) this.addTree(place, z, lat, s);
    }
  }

  private mountainScenery(z0: number, z1: number, hw: number, rand: () => number, place: PlaceFn): void {
    const k = this.kit;
    for (let n = 0; n < 10; n++) {
      const side = rand() < 0.5 ? -1 : 1;
      const lat = side * (hw + 4 + rand() * 40);
      const z = z0 - rand() * CHUNK;
      const kind = rand();
      if (!this.freeAt(z, lat) || this.stationDist(z) < STATION_HALF + 20) {
        if (lat > 0) continue;
      }
      if (kind < 0.75) {
        // אורן: גזע וענפים עם "כרטיסי מחטים"
        const s = 0.8 + rand() * 0.8;
        place(pineTree(Math.floor(rand() * 1000), s), z, lat);
      } else {
        const r = new THREE.Mesh(k.sphere, k.rock);
        r.scale.set(1 + rand() * 2, 0.6 + rand(), 1 + rand() * 2);
        place(r, z, lat);
      }
    }
    // עמודי מעקה בצד
    for (let z = Math.ceil(z0 / 6) * 6; z > z1; z -= 6) {
      for (const side of [1, -1]) {
        if (!this.freeAt(z, side)) continue;
        const post = new THREE.Mesh(k.box, k.metal);
        post.scale.set(0.12, 0.8, 0.12);
        place(post, z, side * (hw + 0.5)).position.y += 0.4;
      }
    }
  }

  private addTree(place: PlaceFn, z: number, lat: number, s: number): void {
    // עץ אמיתי: גזע, ענפים ומאות אשכולות עלים (render/Trees.ts)
    const seed = Math.abs(Math.round(z * 3.7 + lat * 11.3));
    place(broadTree(seed, s * 1.05), z, lat);
  }

  private addLamp(place: PlaceFn, z: number, lat: number, side: number, double = false): void {
    const k = this.kit;
    const g = new THREE.Group();
    const pole = new THREE.Mesh(k.pole, k.darkMetal);
    pole.scale.set(1.2, 8, 1.2);
    pole.position.y = 4;
    g.add(pole);
    for (const dir of double ? [1, -1] : [-side]) {
      const arm = new THREE.Mesh(k.box, k.darkMetal);
      arm.scale.set(1.8, 0.1, 0.1);
      arm.position.set(dir * 0.9, 7.9, 0);
      const head = new THREE.Mesh(k.box, k.lampHead);
      head.scale.set(0.7, 0.12, 0.3);
      head.position.set(dir * 1.7, 7.8, 0);
      g.add(arm, head);
      if (k.lightPool) {
        // האור נופל בעיקר על הכביש (לכיוון שהזרוע פונה), באליפסה לאורך הרחוב
        const pool = new THREE.Mesh(k.poolGeo, k.lightPool);
        pool.rotation.x = -Math.PI / 2;
        pool.scale.set(15, 20, 1);
        pool.position.set(dir * 3.2, 0.04, 0);
        pool.renderOrder = 2;
        g.add(pool);
      }
    }
    place(g, z, lat);
  }
}

type PlaceFn = (mesh: THREE.Object3D, z: number, lat: number, rotY?: number) => THREE.Object3D;
type AddStripsFn = (mat: THREE.Material, fill: (b: StripBuilder) => void, receiveShadow?: boolean) => void;
