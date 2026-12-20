import * as THREE from 'three';
import { Materials } from '../render/Materials';
import { CarBody, Part } from './CarBody';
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

    // תא נוסעים (נראה ממבט הנהג): לוח מחוונים והגה
    const dash = new THREE.Mesh(this.track(new THREE.BoxGeometry(spec.width - 0.3, 0.16, 0.5)), trim);
    dash.position.set(0, info.belt - 0.15, -(info.windshieldBase - 0.32));
    this.root.add(dash);
    const wheel = new THREE.Mesh(this.track(new THREE.TorusGeometry(0.18, 0.022, 8, 28)), trim);
    wheel.position.set(-0.38, spec.eyeHeight - 0.38, -(info.windshieldBase - 0.72));
    wheel.rotation.x = -0.35;
    this.root.add(wheel);

    // תפרי דלתות וידיות — פרטים קטנים שעושים הבדל גדול
    const seamMat = this.track(new THREE.MeshBasicMaterial({ color: 0x050506, transparent: true, opacity: 0.55, depthWrite: false }));
    const seamH = info.belt - r * 1.1;
    const seamGeo = this.track(new THREE.PlaneGeometry(0.006, Math.max(0.1, seamH)));
    const handleGeo = this.track(new THREE.BoxGeometry(0.02, 0.025, 0.16));
    for (const u of info.doorSeams) {
      for (const side of [-1, 1]) {
        const seam = new THREE.Mesh(seamGeo, seamMat);
        seam.position.set(side * (info.halfWidth + 0.016), r * 1.1 + seamH / 2, -u);
        seam.rotation.y = side * Math.PI / 2;
        this.root.add(seam);
      }
    }
    for (const u of info.doorSeams.slice(0, -1)) {
      for (const side of [-1, 1]) {
        const h = new THREE.Mesh(handleGeo, paint);
        h.position.set(side * (info.halfWidth + 0.018), info.belt - 0.09, -(u - 0.22));
        this.root.add(h);
      }
    }

    // ── גלגלים: צמיג עם דופן מעוגלת, חישוק עם חישורים, דיסק בלם ──
    const tireW = 0.2 + r * 0.12;
    const tireProfile: THREE.Vector2[] = [];
    const rimR = r * 0.66;
    tireProfile.push(new THREE.Vector2(rimR, -tireW / 2 + 0.02));
    for (let i = 0; i <= 8; i++) {
      const a = -Math.PI / 2 + (i / 8) * Math.PI;
      // דופן: מעט קמורה; סוליה: שטוחה
      tireProfile.push(new THREE.Vector2(r - 0.035 + Math.cos(a) * 0.035, Math.sin(a) * (tireW / 2)));
    }
    tireProfile.push(new THREE.Vector2(rimR, tireW / 2 - 0.02));
    const tireGeo = this.track(new THREE.LatheGeometry(tireProfile, 36));
    tireGeo.rotateZ(Math.PI / 2);
    const rimFaceGeo = this.track(new THREE.CylinderGeometry(rimR, rimR, tireW - 0.05, 28, 1, true));
    rimFaceGeo.rotateZ(Math.PI / 2);
    const barrelGeo = this.track(new THREE.CircleGeometry(rimR * 0.98, 28));
    const spokeGeo = this.track(new THREE.BoxGeometry(0.03, rimR * 0.9, 0.05));
    const hubGeo = this.track(new THREE.CylinderGeometry(rimR * 0.2, rimR * 0.22, 0.05, 16));
    hubGeo.rotateZ(Math.PI / 2);
    const discGeo = this.track(new THREE.CylinderGeometry(rimR * 0.78, rimR * 0.78, 0.03, 24));
    discGeo.rotateZ(Math.PI / 2);
    const tireMat = this.track(Materials.rubber());
    const rimMat = this.track(Materials.alloy());
    const darkMetal = this.track(new THREE.MeshStandardMaterial({ color: 0x2a2b2d, metalness: 0.8, roughness: 0.55 }));

    const axleFront = -spec.wheelbase / 2;
    const axleRear = spec.wheelbase / 2;
    const wx = info.halfWidth - tireW / 2 + 0.015;
    for (const [x, z, isFront] of [
      [-wx, axleFront, true],
      [wx, axleFront, true],
      [-wx, axleRear, false],
      [wx, axleRear, false],
    ] as const) {
      const pivot = new THREE.Group();
      pivot.position.set(x, r, z);
      const tire = new THREE.Mesh(tireGeo, tireMat);
      tire.castShadow = true;
      const out = Math.sign(x);
      // דיסק בלם (לא מסתובב — אבל לא רואים)
      const disc = new THREE.Mesh(discGeo, darkMetal);
      disc.position.x = -out * 0.02;
      tire.add(disc);
      // פנים החישוק — כהה, כדי שייראה עמוק
      const barrel = new THREE.Mesh(barrelGeo, darkMetal);
      barrel.rotation.y = out * Math.PI / 2;
      barrel.position.x = out * 0.005;
      tire.add(barrel);
      tire.add(new THREE.Mesh(rimFaceGeo, rimMat));
      for (let k = 0; k < 5; k++) {
        const spoke = new THREE.Mesh(spokeGeo, rimMat);
        spoke.rotation.x = (k / 5) * Math.PI * 2;
        spoke.translateY(rimR * 0.45);
        spoke.position.x = out * (tireW / 2 - 0.045);
        tire.add(spoke);
      }
      const hub = new THREE.Mesh(hubGeo, rimMat);
      hub.position.x = out * (tireW / 2 - 0.035);
      tire.add(hub);
      pivot.add(tire);
      this.root.add(pivot);
      this.wheels.push(tire);
      if (isFront) this.frontWheelPivots.push(pivot);
    }

    // מראות צד: גוף בצבע הרכב + זכוכית
    const mirrorGeo = this.track(new THREE.SphereGeometry(0.08, 12, 8));
    mirrorGeo.scale(1.1, 0.75, 0.6);
    const mirrorGlassGeo = this.track(new THREE.CircleGeometry(0.068, 16));
    mirrorGlassGeo.scale(1.1, 0.75, 1);
    for (const side of [-1, 1]) {
      const mirror = new THREE.Mesh(mirrorGeo, paint);
      mirror.position.set(side * (info.halfWidth + 0.03), info.belt + 0.07, -(info.windshieldBase - 0.18));
      mirror.castShadow = true;
      const mg = new THREE.Mesh(mirrorGlassGeo, glass);
      mg.position.set(0, 0, 0.049);
      mirror.add(mg);
      this.root.add(mirror);
    }

    // לוחית רישוי צהובה (ישראלית)
    const plateMat = this.track(new THREE.MeshStandardMaterial({ color: 0xcfa92c, roughness: 0.4 }));
    const plateGeo = this.track(new THREE.BoxGeometry(0.52, 0.11, 0.012));
    const frontZ = -L / 2 - 0.012;
    const rearZ = L / 2 + 0.012;
    const lampY = info.lampY;
    this.addBox(plateGeo, plateMat, 0, info.plateY, rearZ);
    this.addBox(plateGeo, plateMat, 0, info.plateY, frontZ);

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

  private addBox(geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number): void {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    this.root.add(m);
  }
}
