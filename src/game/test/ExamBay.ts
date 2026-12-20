import * as THREE from 'three';
import { Materials } from '../render/Materials';
import { worldUV } from '../render/Shapes';
import { CarModel } from '../vehicles/CarModel';
import { VEHICLES } from '../vehicles/VehicleSpecs';
import type { HazardCar } from '../world/Hazards';

/** אורך המפרץ, ורוחב (מקצה הכביש פנימה) */
export const BAY_LENGTH = 34;
export const BAY_DEPTH = 2.7;

/**
 * ExamBay — מפרץ חנייה בצד ימין של רחוב צפון-דרום, שבו מתחיל הטסט:
 * משטח אספלט ליד המדרכה, קווי חנייה, ושני רכבים חונים — לפנינו ומאחורינו.
 * השחקן חונה ביניהם ויוצא לכביש (שלב 1).
 */
export class ExamBay {
  readonly group = new THREE.Group();
  readonly parked: HazardCar[] = [];
  private disposables: { dispose(): void }[] = [];
  /** הגבולות בעולם (לבדיקת "על הכביש") */
  readonly box: { x0: number; x1: number; z0: number; z1: number };

  /**
   * @param x מרכז הרחוב (x בעולם) · hw חצי רוחב הכביש · zc מרכז המפרץ (z בעולם)
   * @param gap רווח מהרכב של השחקן לרכבים החונים (מטרים, בכל צד)
   */
  constructor(
    scene: THREE.Scene,
    x: number,
    hw: number,
    readonly zc: number,
    playerLength: number,
    gap = 3,
  ) {
    const x0 = x + hw - 0.2, x1 = x + hw + BAY_DEPTH;
    this.box = { x0, x1, z0: zc - BAY_LENGTH / 2, z1: zc + BAY_LENGTH / 2 };
    // אספלט (מעט מעל המדרכה, כדי שלא "יהבהב")
    const asphalt = this.track(Materials.asphalt(0xb8b8b8));
    const plane = new THREE.Mesh(this.track(worldUV(new THREE.PlaneGeometry(x1 - x0, BAY_LENGTH))), asphalt);
    plane.receiveShadow = true;
    plane.rotation.x = -Math.PI / 2;
    plane.position.set((x0 + x1) / 2, 0.165, zc);
    this.group.add(plane);
    // קווי חנייה לבנים: קו חיצוני + מחיצות בין המקומות
    const paint = this.track(Materials.roadPaint());
    const line = (w: number, d: number, px: number, pz: number) => {
      const m = new THREE.Mesh(this.track(new THREE.BoxGeometry(w, 0.02, d)), paint);
      m.position.set(px, 0.18, pz);
      this.group.add(m);
    };
    line(0.12, BAY_LENGTH, x0 + 0.15, zc);
    const slot = playerLength + gap * 2;
    for (const k of [-1.5, -0.5, 0.5, 1.5]) line(BAY_DEPTH - 0.3, 0.12, (x0 + x1) / 2 + 0.1, zc + k * slot);
    // תמרור "חנייה" כחול
    const pole = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.05, 0.05, 2.3, 8)), this.track(new THREE.MeshStandardMaterial({ color: 0x9aa3ad })));
    pole.position.set(x1 + 0.4, 1.15, zc - BAY_LENGTH / 2 + 1);
    this.group.add(pole);
    const sign = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.06, 0.6, 0.6)), this.track(new THREE.MeshStandardMaterial({ color: 0x1d5fd6 })));
    sign.position.set(x1 + 0.4, 2.3, zc - BAY_LENGTH / 2 + 1);
    this.group.add(sign);
    const p = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.07, 0.36, 0.26)), paint);
    p.position.set(x1 + 0.36, 2.3, zc - BAY_LENGTH / 2 + 1);
    this.group.add(p);

    // שני רכבים חונים: לפני ואחרי מקום החנייה של השחקן
    const lat = x + hw + BAY_DEPTH / 2 - 0.1;
    const colors = [0x8a1c2b, 0x2c5f8a];
    [-1, 1].forEach((side, k) => {
      const spec = k === 0 ? VEHICLES.sedan : VEHICLES.suv;
      const model = this.track(new CarModel(spec, colors[k]));
      const z = zc + side * slot;
      model.root.position.set(lat, 0.15, z);
      this.group.add(model.root);
      this.parked.push({ x: lat, z, yaw: 0, length: spec.length, width: spec.width, speed: 0 });
    });
    scene.add(this.group);
  }

  /** מיקום החנייה של השחקן (במרכז המפרץ, צמוד לפנים) */
  get spot(): { x: number; z: number } {
    return { x: this.parked[0].x, z: this.zc };
  }

  contains(x: number, z: number): boolean {
    const b = this.box;
    return x >= b.x0 && x <= b.x1 + 0.3 && z >= b.z0 && z <= b.z1;
  }

  private track<T extends { dispose(): void }>(item: T): T {
    this.disposables.push(item);
    return item;
  }

  dispose(): void {
    this.disposables.forEach((d) => d.dispose());
    this.group.removeFromParent();
  }
}
