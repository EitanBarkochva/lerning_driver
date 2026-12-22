import * as THREE from 'three';
import { Materials } from '../render/Materials';
import { CarBody, Part } from './CarBody';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { VehicleSpec } from './VehicleSpecs';

/**
 * CarModel — המראה התלת-ממדי של רכב (בלי פיזיקה!).
 *
 * הרעיון: מציירים את "פרופיל הצד" של הרכב כצורה דו-ממדית,
 * ו"מותחים" אותה לרוחב (Extrude). כך מקבלים צללית אמינה לכל סוג רכב
 * (האצ'בק, סדאן, טנדר...) מאותה פונקציה.
 *
 * כיוון: חזית הרכב פונה ל- Z שלילי.
 */
export class CarModel {
  readonly root = new THREE.Group();

  // סדר סיבובים: קודם כיוון (Y), אחר כך הטיית אף (X) — כך שיפוע עובד בכל כיוון נסיעה

  private frontWheelPivots: THREE.Group[] = [];
  private wheels: THREE.Mesh[] = [];
  private brakeMat: THREE.MeshPhysicalMaterial;
  private reverseMat: THREE.MeshPhysicalMaterial;
  private blinkerLeftMat: THREE.MeshPhysicalMaterial;
  private blinkerRightMat: THREE.MeshPhysicalMaterial;
  private headMat: THREE.MeshPhysicalMaterial;
  private headlights: THREE.SpotLight[] = [];
  private disposables: { dispose(): void }[] = [];

  constructor(
    readonly spec: VehicleSpec,
    colorHex: number,
    options: { realHeadlights?: boolean } = {},
  ) {
    this.root.rotation.order = 'YXZ';
    const L = spec.length;
    const r = spec.wheelRadius;

    // חומרים אמיתיים: צבע עם לכה, זכוכית מחזירה, פלסטיק מט, גומי ואלומיניום
    const paint = this.track(Materials.carPaint(colorHex));
    const glass = this.track(Materials.glass(0x0e1215));
    const trim = this.track(Materials.plastic(0x16171a));

    // ── גוף: משטח חלק אחד (Loft) עם חומר לכל חלק — פח, זכוכית, פלסטיק ופנסים ──
    const info = CarBody.for(spec);
    this.headMat = this.track(new THREE.MeshPhysicalMaterial({ color: 0xd8dade, emissive: 0xfff4d6, emissiveIntensity: 0.05, roughness: 0.08, metalness: 0.6, clearcoat: 1, clearcoatRoughness: 0.03 }));
    this.brakeMat = this.track(new THREE.MeshPhysicalMaterial({ color: 0x5a0d10, emissive: 0xff1a1a, emissiveIntensity: 0.25, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.03 }));
    this.reverseMat = this.track(new THREE.MeshPhysicalMaterial({ color: 0xb8babd, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.1, clearcoat: 1 }));
    this.blinkerLeftMat = this.track(new THREE.MeshPhysicalMaterial({ color: 0x6b4515, emissive: 0xffa31a, emissiveIntensity: 0, roughness: 0.12, clearcoat: 1 }));
    this.blinkerRightMat = this.blinkerLeftMat.clone();
    this.track(this.blinkerRightMat);
    const parts: THREE.Material[] = [];
    parts[Part.Paint] = paint;
    parts[Part.Glass] = glass;
    parts[Part.Trim] = trim;
    parts[Part.Head] = this.headMat;
    parts[Part.Brake] = this.brakeMat;
    parts[Part.BlinkL] = this.blinkerLeftMat;
    parts[Part.BlinkR] = this.blinkerRightMat;
    parts[Part.Reverse] = this.reverseMat;
    const body = new THREE.Mesh(info.geometry, parts);
    body.castShadow = true;
    body.receiveShadow = true;
    this.root.add(body);

    // פרטים: לוח מחוונים, הגה, תפרי דלתות, ידיות, מראות ולוחיות — גאומטריה אחת (קריאת ציור אחת לכל חומר)
    const D = CarModel.detailsFor(spec);
    const details = new THREE.Mesh(D, [paint, glass, trim, CarModel.shared().seam, CarModel.shared().plate]);
    details.castShadow = true;
    this.root.add(details);

    // ── גלגלים: צמיג עם דופן מעוגלת, חישוק עם חישורים, דיסק בלם — גאומטריה אחת לכל גלגל ──
    const S = CarModel.shared();
    const axleFront = -spec.wheelbase / 2;
    const axleRear = spec.wheelbase / 2;
    const tireW = 0.2 + r * 0.12;
    const wx = info.halfWidth - tireW / 2 + 0.015;
    for (const [x, z, isFront] of [
      [-wx, axleFront, true],
      [wx, axleFront, true],
      [-wx, axleRear, false],
      [wx, axleRear, false],
    ] as const) {
      const pivot = new THREE.Group();
      pivot.position.set(x, r, z);
      const tire = new THREE.Mesh(CarModel.wheelFor(spec, x > 0 ? 1 : -1), [S.rubber, S.alloy, S.darkMetal]);
      tire.castShadow = true;
      pivot.add(tire);
      this.root.add(pivot);
      this.wheels.push(tire);
      if (isFront) this.frontWheelPivots.push(pivot);
    }

    const frontZ = -L / 2 - 0.012;
    const lampY = info.lampY;

    // פנסים אמיתיים שמאירים את הכביש — רק לרכב של השחקן (חוסך ביצועים)
    if (options.realHeadlights) {
      for (const side of [-1, 1]) {
        const spot = new THREE.SpotLight(0xfff1d0, 0, 60, 0.5, 0.5, 1.2);
        spot.position.set(side * 0.6, lampY, frontZ);
        spot.target.position.set(side * 0.8, 0, frontZ - 20);
        this.root.add(spot, spot.target);
        this.headlights.push(spot);
      }
    }
  }

  // ───────── API ציבורי — מה המשחק יכול "לבקש" מהמודל ─────────

  /** סיבוב הגלגלים הקדמיים לפי ההגה (ברדיאנים, חיובי = שמאלה) */
  setSteerAngle(rad: number): void {
    for (const pivot of this.frontWheelPivots) pivot.rotation.y = rad;
  }

  /** סיבוב הגלגלים לפי המרחק שנסע (כדי שייראו מתגלגלים) */
  rollWheels(distanceM: number): void {
    const angle = distanceM / this.spec.wheelRadius;
    for (const w of this.wheels) w.rotation.x -= angle;
  }

  setBrakeLights(on: boolean): void {
    this.brakeMat.emissiveIntensity = on ? 3.2 : 0.25;
  }

  setReverseLights(on: boolean): void {
    this.reverseMat.emissiveIntensity = on ? 2 : 0;
  }

  /** blinkOn = האם הפנס דולק כרגע (מהבהב) */
  setBlinkers(left: boolean, right: boolean, blinkOn: boolean): void {
    this.blinkerLeftMat.emissiveIntensity = left && blinkOn ? 3 : 0;
    this.blinkerRightMat.emissiveIntensity = right && blinkOn ? 3 : 0;
  }

  setHeadlights(on: boolean): void {
    this.headMat.emissiveIntensity = on ? 3 : 0.05;
    for (const spot of this.headlights) spot.intensity = on ? 60 : 0;
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const d of this.disposables) d.dispose();
  }

  // ───────── פנימי ─────────

  private track<T extends { dispose(): void }>(item: T): T {
    this.disposables.push(item);
    return item;
  }


  // ───────── גאומטריות משותפות (נבנות פעם אחת לכל סוג רכב) ─────────

  private static sharedMats: { rubber: THREE.Material; alloy: THREE.Material; darkMetal: THREE.Material; seam: THREE.Material; plate: THREE.Material } | null = null;
  private static wheelCache = new Map<string, THREE.BufferGeometry>();
  private static detailCache = new Map<string, THREE.BufferGeometry>();

  static shared() {
    return (CarModel.sharedMats ??= {
      rubber: Materials.rubber(),
      alloy: Materials.alloy(),
      darkMetal: new THREE.MeshStandardMaterial({ color: 0x2a2b2d, metalness: 0.8, roughness: 0.55 }),
      seam: new THREE.MeshBasicMaterial({ color: 0x050506, transparent: true, opacity: 0.55, depthWrite: false }),
      plate: new THREE.MeshStandardMaterial({ color: 0xcfa92c, roughness: 0.4 }),
    });
  }

  /** מאחד רשימות גאומטריה (אחת לכל חומר) לגאומטריה אחת עם קבוצות */
  private static mergeParts(lists: THREE.BufferGeometry[][]): THREE.BufferGeometry {
    const parts: THREE.BufferGeometry[] = [];
    const idx: number[] = [];
    lists.forEach((l, i) => {
      if (!l.length) return;
      const norm = l.map((g) => (g.index ? g.toNonIndexed() : g));
      for (const g of norm) {
        if (!g.getAttribute('uv')) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((g.getAttribute('position').count) * 2), 2));
      }
      parts.push(mergeGeometries(norm, false)!);
      idx.push(i);
      l.forEach((g) => g.dispose());
    });
    const geo = mergeGeometries(parts, true)!;
    parts.forEach((p) => p.dispose());
    geo.groups.forEach((g, j) => (g.materialIndex = idx[j]));
    return geo;
  }

  /** גלגל: [0] צמיג, [1] חישוק, [2] מתכת כהה (דיסק בלם ופנים החישוק). out = הצד החיצוני (+1 ימין, -1 שמאל) */
  static wheelFor(spec: VehicleSpec, out: 1 | -1): THREE.BufferGeometry {
    const key = `${spec.id}|${out}`;
    const hit = CarModel.wheelCache.get(key);
    if (hit) return hit;
    const r = spec.wheelRadius;
    const tireW = 0.2 + r * 0.12;
    const rimR = r * 0.66;
    const prof: THREE.Vector2[] = [new THREE.Vector2(rimR, -tireW / 2 + 0.02)];
    for (let i = 0; i <= 8; i++) {
      const a = -Math.PI / 2 + (i / 8) * Math.PI;
      prof.push(new THREE.Vector2(r - 0.035 + Math.cos(a) * 0.035, Math.sin(a) * (tireW / 2)));
    }
    prof.push(new THREE.Vector2(rimR, tireW / 2 - 0.02));
    const tire = new THREE.LatheGeometry(prof, 36).rotateZ(Math.PI / 2);
    const rim: THREE.BufferGeometry[] = [new THREE.CylinderGeometry(rimR, rimR, tireW - 0.05, 28, 1, true).rotateZ(Math.PI / 2)];
    for (let k = 0; k < 5; k++) {
      const spoke = new THREE.BoxGeometry(0.03, rimR * 0.9, 0.05).translate(0, rimR * 0.45, 0).rotateX((k / 5) * Math.PI * 2).translate(out * (tireW / 2 - 0.045), 0, 0);
      rim.push(spoke);
    }
    rim.push(new THREE.CylinderGeometry(rimR * 0.2, rimR * 0.22, 0.05, 16).rotateZ(Math.PI / 2).translate(out * (tireW / 2 - 0.035), 0, 0));
    const dark = [
      new THREE.CylinderGeometry(rimR * 0.78, rimR * 0.78, 0.03, 24).rotateZ(Math.PI / 2).translate(-out * 0.02, 0, 0),
      new THREE.CircleGeometry(rimR * 0.98, 28).rotateY((out * Math.PI) / 2).translate(out * 0.005, 0, 0),
    ];
    const geo = CarModel.mergeParts([[tire], rim, dark]);
    CarModel.wheelCache.set(key, geo);
    return geo;
  }

  /** פרטים: [0] פח (ידיות, מראות), [1] זכוכית (מראות), [2] פלסטיק (לוח מחוונים, הגה), [3] תפרים, [4] לוחיות */
  static detailsFor(spec: VehicleSpec): THREE.BufferGeometry {
    const hit = CarModel.detailCache.get(spec.id);
    if (hit) return hit;
    const info = CarBody.for(spec);
    const r = spec.wheelRadius;
    const L = spec.length;
    const paint: THREE.BufferGeometry[] = [], glass: THREE.BufferGeometry[] = [], trim: THREE.BufferGeometry[] = [], seam: THREE.BufferGeometry[] = [], plate: THREE.BufferGeometry[] = [];
    trim.push(new THREE.BoxGeometry(spec.width - 0.3, 0.16, 0.5).translate(0, info.belt - 0.15, -(info.windshieldBase - 0.32)));
    trim.push(new THREE.TorusGeometry(0.18, 0.022, 8, 28).rotateX(-0.35).translate(-0.38, spec.eyeHeight - 0.38, -(info.windshieldBase - 0.72)));
    const seamH = Math.max(0.1, info.belt - r * 1.1);
    for (const u of info.doorSeams) {
      for (const side of [-1, 1]) seam.push(new THREE.PlaneGeometry(0.006, seamH).rotateY((side * Math.PI) / 2).translate(side * (info.halfWidth + 0.016), r * 1.1 + seamH / 2, -u));
    }
    for (const u of info.doorSeams.slice(0, -1)) {
      for (const side of [-1, 1]) paint.push(new THREE.BoxGeometry(0.02, 0.025, 0.16).translate(side * (info.halfWidth + 0.018), info.belt - 0.09, -(u - 0.22)));
    }
    for (const side of [-1, 1]) {
      const x = side * (info.halfWidth + 0.03), y = info.belt + 0.07, z = -(info.windshieldBase - 0.18);
      paint.push(new THREE.SphereGeometry(0.08, 12, 8).scale(1.1, 0.75, 0.6).translate(x, y, z));
      glass.push(new THREE.CircleGeometry(0.068, 16).scale(1.1, 0.75, 1).translate(x, y, z + 0.049));
    }
    plate.push(new THREE.BoxGeometry(0.52, 0.11, 0.012).translate(0, info.plateY, L / 2 + 0.012));
    plate.push(new THREE.BoxGeometry(0.52, 0.11, 0.012).translate(0, info.plateY, -L / 2 - 0.012));
    const geo = CarModel.mergeParts([paint, glass, trim, seam, plate]);
    CarModel.detailCache.set(spec.id, geo);
    return geo;
  }
}
