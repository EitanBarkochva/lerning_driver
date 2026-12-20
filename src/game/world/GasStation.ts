import * as THREE from 'three';
import { RoadPath } from './RoadPath';
import { Textures } from './Textures';

/** קופסה בקואורדינטות הרחוב: lat = מרחק צידי ממרכז הכביש, z = לאורך הרחוב */
export interface LocalBox {
  latMin: number;
  latMax: number;
  zMin: number;
  zMax: number;
}

/**
 * GasStation — תחנת דלק בצד ימין של הרחוב.
 *
 * הכול נבנה בקואורדינטות של הרחוב (lat, z) בעזרת RoadPath,
 * כך שהתחנה "יושבת" נכון גם בכביש מתעקל ועולה (כמו בהרים).
 *
 *   ┌──────────── חנות ────────────┐
 *   │  ▢ משאבה   ▢ משאבה  (אי)     │  ← גגון מעל
 *   │  ═══ עמדות תדלוק משני הצדדים ═│
 *   └───── משטח התחנה (מחובר לכביש) ┘
 *   ════════ כביש / שוליים ═════════
 */
export class GasStation {
  static readonly HALF_LENGTH = 35;
  static readonly DEPTH = 20;
  /** נתיבי כניסה/יציאה משופעים: עד המרחק הזה מהמרכז יש משטח (שהולך ומצטמצם) */
  static readonly APRON = 62;

  readonly group = new THREE.Group();
  /** איפה מתחיל משטח התחנה (שפת הכביש או סוף השוליים) */
  readonly inner: number;
  readonly outer: number;
  /** עמדות התדלוק — עוצרים ליד אחת מהן */
  readonly spots: { lat: number; z: number }[];
  /** מכשולים: אי המשאבות והחנות */
  readonly obstacles: LocalBox[];
  private disposables: { dispose(): void }[] = [];

  constructor(
    /** מרכז התחנה לאורך הרחוב */
    readonly zc: number,
    private path: RoadPath,
    parent: THREE.Object3D,
    night: boolean,
  ) {
    this.inner = path.edgeWidth;
    this.outer = this.inner + GasStation.DEPTH;
    const islandLat = this.inner + 10;
    this.spots = [
      { lat: islandLat - 3.4, z: zc + 3.5 },
      { lat: islandLat - 3.4, z: zc - 3.5 },
      { lat: islandLat + 3.4, z: zc + 3.5 },
      { lat: islandLat + 3.4, z: zc - 3.5 },
    ];
    this.obstacles = [
      { latMin: islandLat - 0.9, latMax: islandLat + 0.9, zMin: zc - 7.5, zMax: zc + 7.5 },
      { latMin: this.outer + 0.5, latMax: this.outer + 9.5, zMin: zc - 9, zMax: zc + 9 },
    ];
    this.build(night);
    parent.add(this.group);
  }

  /** עד איזה מרחק צידי המשטח מגיע ב-z (רחב באמצע, מצטמצם בנתיבי הכניסה והיציאה) */
  outerAt(z: number): number {
    const d = Math.abs(z - this.zc);
    const t = Math.min(1, Math.max(0, (GasStation.APRON - d) / (GasStation.APRON - GasStation.HALF_LENGTH)));
    return this.inner + 0.5 + (GasStation.DEPTH - 0.5) * t;
  }

  /** האם הנקודה על משטח התחנה */
  contains(lat: number, z: number): boolean {
    return lat >= this.inner - 0.3 && lat <= this.outerAt(z) && Math.abs(z - this.zc) <= GasStation.APRON;
  }

  /** עמדת התדלוק שהרכב עומד לידה (או -1) */
  spotAt(lat: number, z: number): number {
    return this.spots.findIndex((s) => Math.abs(s.lat - lat) < 1.6 && Math.abs(s.z - z) < 3);
  }

  dispose(): void {
    this.disposables.forEach((d) => d.dispose());
    this.group.removeFromParent();
  }

  // ───────── בנייה ─────────

  private build(night: boolean): void {
    const zc = this.zc;
    const inner = this.inner;
    const islandLat = inner + 10;
    const concrete = this.mat({ color: 0xd6d3cc, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -1 });
    const white = this.mat({ color: 0xdcdcd6, roughness: 0.5 });
    const green = this.mat({ color: 0x2a5a43, roughness: 0.45, metalness: 0.3 });
    const steel = this.mat({ color: 0xc9ccd0, metalness: 0.85, roughness: 0.32 });
    const dark = this.mat({ color: 0x1f2937, roughness: 0.5 });
    const glow = this.mat({ color: 0xffffff, emissive: 0xfff6d8, emissiveIntensity: night ? 2.4 : 0.4 });

    // משטח התחנה — רצועה שעוקבת אחרי הכביש, עם נתיבי כניסה ויציאה משופעים
    this.ribbon(concrete, inner - 0.3, (z) => this.outerAt(z), zc + GasStation.APRON, zc - GasStation.APRON, 0.03);
    // קווים מסמנים את נתיבי הכניסה/יציאה ואת העמדות
    for (const lat of [islandLat - 3.4, islandLat + 3.4]) {
      this.ribbon(white, lat - 1.5, lat - 1.38, zc + 6, zc - 6, 0.04);
      this.ribbon(white, lat + 1.38, lat + 1.5, zc + 6, zc - 6, 0.04);
    }
    this.arrow(white, inner + 2.5, zc + 28);
    this.arrow(white, inner + 2.5, zc - 22);

    // אי המשאבות עם שתי משאבות
    this.box(this.mat({ color: 0xbfbab0 }), islandLat, zc, 1.8, 0.22, 15, 0.11);
    for (const dz of [-3.5, 3.5]) {
      this.box(steel, islandLat, zc + dz, 0.9, 1.7, 0.7, 1.07);
      this.box(green, islandLat, zc + dz, 0.94, 0.35, 0.74, 1.75);
      // צג מחיר משני הצדדים
      for (const side of [-1, 1]) this.box(dark, islandLat + side * 0.46, zc + dz, 0.02, 0.4, 0.5, 1.35);
      // צינור התדלוק
      for (const side of [-1, 1]) this.box(dark, islandLat + side * 0.5, zc + dz - 0.2, 0.06, 0.9, 0.06, 0.85);
    }

    // גגון: 4 עמודים, גג, חזית ירוקה ותאורה מתחת
    for (const dz of [-6.8, 6.8]) this.box(steel, islandLat, zc + dz, 0.35, 5.4, 0.35, 2.7 + 0.22);
    this.box(white, islandLat, zc, 13, 0.5, 20, 5.6);
    this.box(glow, islandLat, zc, 11, 0.04, 17, 5.33);
    const fascia = this.mat({ map: Textures.stationFascia() });
    const fasciaPlate = this.track(new THREE.PlaneGeometry(20, 1));
    const front = new THREE.Mesh(fasciaPlate, fascia);
    front.rotation.y = -Math.PI / 2; // פונה לכביש
    this.place(front, islandLat - 6.52, zc, 5.6);
    const back = new THREE.Mesh(fasciaPlate, fascia);
    back.rotation.y = Math.PI / 2;
    this.place(back, islandLat + 6.52, zc, 5.6);

    // חנות נוחות מאחור
    const shop = this.obstacles[1];
    const shopLat = (shop.latMin + shop.latMax) / 2;
    this.box(this.mat({ color: 0xf4efe6, roughness: 0.85 }), shopLat, zc, 9, 4.2, 18, 2.1);
    this.box(green, shopLat, zc, 9.3, 0.5, 18.3, 4.3);
    this.box(this.mat({ color: 0x1d252b, metalness: 0.5, roughness: 0.04, emissive: night ? 0xffeeb0 : 0x000000, emissiveIntensity: 0.5 }), shop.latMin - 0.01, zc, 0.04, 2.4, 12, 1.45);

    // עמוד שלט גבוה בכניסה + תמרור "תחנת דלק" לפני הכניסה
    this.box(dark, inner + 1.5, zc + 31, 0.3, 7, 0.3, 3.5);
    const pylon = new THREE.Mesh(this.track(new THREE.PlaneGeometry(2, 2.5)), this.mat({ map: Textures.fuelSign(null) }));
    this.place(pylon, inner + 1.5, zc + 31.2, 6.2);
    const kind = this.path.config.kind;
    const ahead = kind === 'city' || kind === 'neighborhood' ? 50 : kind === 'highway' ? 500 : 300;
    const preSign = new THREE.Group();
    const pole = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.06, 0.06, 2.6, 6)), dark);
    pole.position.y = 1.3;
    const plate = new THREE.Mesh(this.track(new THREE.PlaneGeometry(0.9, 1.12)), this.mat({ map: Textures.fuelSign(`${ahead} מ׳`) }));
    plate.position.set(0, 2.6, 0.07);
    preSign.add(pole, plate);
    this.place(preSign, kind === 'city' || kind === 'neighborhood' ? inner + 1 : inner + 0.8, zc + GasStation.APRON + ahead, 0);
  }

  /** רצועה שטוחה שעוקבת אחרי הכביש בין שני מרחקים צידיים */
  private ribbon(mat: THREE.Material, latA: number, latBOf: number | ((z: number) => number), zFrom: number, zTo: number, lift: number): void {
    const latFn = typeof latBOf === 'number' ? () => latBOf : latBOf;
    const pos: number[] = [];
    const idx: number[] = [];
    const steps = Math.max(1, Math.ceil(Math.abs(zFrom - zTo) / 2));
    for (let n = 0; n <= steps; n++) {
      const z = zFrom + ((zTo - zFrom) * n) / steps;
      const a = this.path.pointAt(z, latA);
      const b = this.path.pointAt(z, latFn(z));
      pos.push(a.x, a.y + lift, a.z, b.x, b.y + lift, b.z);
      if (n > 0) {
        const k = (n - 1) * 2;
        idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
      }
    }
    const geo = this.track(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    this.group.add(mesh);
  }

  /** חץ לבן על הקרקע שמצביע "קדימה" (Z שלילי) */
  private arrow(mat: THREE.Material, lat: number, z: number): void {
    const shape = new THREE.Shape();
    shape.moveTo(-0.25, -1.4);
    shape.lineTo(0.25, -1.4);
    shape.lineTo(0.25, 0.4);
    shape.lineTo(0.7, 0.4);
    shape.lineTo(0, 1.6);
    shape.lineTo(-0.7, 0.4);
    shape.lineTo(-0.25, 0.4);
    shape.closePath();
    const m = new THREE.Mesh(this.track(new THREE.ShapeGeometry(shape)), mat);
    const g = new THREE.Group();
    m.rotation.x = -Math.PI / 2; // (x, y) של הצורה → (x, -z): החץ מצביע ל-Z שלילי
    g.add(m);
    this.place(g, lat, z, 0.045);
  }

  /** קופסה: מידות (רוחב לרוחב הכביש, גובה, אורך לאורך הכביש), y = גובה המרכז */
  private box(mat: THREE.Material, lat: number, z: number, w: number, h: number, d: number, y: number): THREE.Mesh {
    const m = new THREE.Mesh(this.track(new THREE.BoxGeometry(w, h, d)), mat);
    m.castShadow = true;
    m.receiveShadow = true;
    this.place(m, lat, z, y);
    return m;
  }

  /** ממקם חפץ ב-(lat, z) של הרחוב, מסובב לכיוון הכביש */
  private place(obj: THREE.Object3D, lat: number, z: number, y: number): void {
    const pt = this.path.pointAt(z, lat);
    obj.position.set(pt.x, pt.y + y, pt.z);
    obj.rotation.y += this.path.headingAt(z);
    this.group.add(obj);
  }

  private mat(params: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial {
    return this.track(new THREE.MeshStandardMaterial(params));
  }

  private track<T extends { dispose(): void }>(x: T): T {
    this.disposables.push(x);
    return x;
  }
}
