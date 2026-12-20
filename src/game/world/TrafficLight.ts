import * as THREE from 'three';
import type { LightPhase } from '../../types';

/**
 * TrafficLight — רמזור ישראלי: ירוק → צהוב → אדום → אדום+צהוב → ירוק.
 *
 * מחזיק "שעון" פנימי, יודע באיזה מופע הוא נמצא,
 * ומעדכן את הנורות במודל התלת-ממדי.
 */
export class TrafficLight {
  /** משכי המופעים בשניות */
  static readonly TIMING: { phase: LightPhase; duration: number }[] = [
    { phase: 'green', duration: 9 },
    { phase: 'yellow', duration: 2.5 },
    { phase: 'red', duration: 8 },
    { phase: 'redYellow', duration: 1.5 },
  ];
  static readonly CYCLE = TrafficLight.TIMING.reduce((s, t) => s + t.duration, 0);

  private time: number;
  readonly group = new THREE.Group();
  private bulbs: Record<'red' | 'yellow' | 'green', THREE.MeshStandardMaterial>;

  /**
   * @param startOffset מאיפה במחזור מתחילים (כדי שלא כל הרמזורים יתחלפו יחד)
   * @param axis 'main' — לרחוב צפון-דרום. 'cross' — לרחוב החוצה (מזרח-מערב):
   *             ירוק רק בזמן שלרחוב הראשי אדום, כך ששני הכיוונים לעולם לא ירוקים יחד.
   */
  constructor(startOffset: number, readonly axis: 'main' | 'cross' = 'main') {
    this.time = startOffset % TrafficLight.CYCLE;
    this.bulbs = {
      red: new THREE.MeshStandardMaterial({ color: 0x330000, emissive: 0xff2a2a }),
      yellow: new THREE.MeshStandardMaterial({ color: 0x332200, emissive: 0xffb000 }),
      green: new THREE.MeshStandardMaterial({ color: 0x002a10, emissive: 0x22ff77 }),
    };
    this.build();
    this.applyBulbs();
  }

  get phase(): LightPhase {
    return TrafficLight.phaseAt(this.time, this.axis);
  }

  /** המופע בזמן t במחזור. לציר החוצה: אדום-צהוב→ירוק→צהוב בתוך האדום של הראשי */
  static phaseAt(time: number, axis: 'main' | 'cross'): LightPhase {
    if (axis === 'cross') {
      const t = time % TrafficLight.CYCLE;
      if (t < 11.5 || t >= 19.5) return 'red';
      if (t < 12.5) return 'redYellow';
      if (t < 17.5) return 'green';
      return 'yellow';
    }
    let t = time;
    for (const step of TrafficLight.TIMING) {
      if (t < step.duration) return step.phase;
      t -= step.duration;
    }
    return 'green';
  }

  /** האם מותר להמשיך? (ירוק בלבד; בצהוב צריך לעצור אם אפשר) */
  get isGo(): boolean {
    return this.phase === 'green';
  }

  update(dt: number): void {
    this.time = (this.time + dt) % TrafficLight.CYCLE;
    this.applyBulbs();
  }

  dispose(): void {
    this.group.removeFromParent();
    Object.values(this.bulbs).forEach((m) => m.dispose());
    this.group.traverse((o) => {
      if (o instanceof THREE.Mesh) o.geometry.dispose();
    });
  }

  private applyBulbs(): void {
    const p = this.phase;
    this.bulbs.red.emissiveIntensity = p === 'red' || p === 'redYellow' ? 3 : 0.05;
    this.bulbs.yellow.emissiveIntensity = p === 'yellow' || p === 'redYellow' ? 3 : 0.05;
    this.bulbs.green.emissiveIntensity = p === 'green' ? 3 : 0.05;
  }

  /** עמוד + זרוע + ראש רמזור עם 3 נורות. ראש הרמזור פונה ל- Z חיובי (לנהג שמגיע) */
  private build(): void {
    const metal = new THREE.MeshStandardMaterial({ color: 0x2b2f36, metalness: 0.6, roughness: 0.5 });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 6, 8), metal);
    pole.position.y = 3;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(5, 0.14, 0.14), metal);
    arm.position.set(-2.5, 5.8, 0);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.4, 0.4), metal);
    head.position.set(-4.6, 5.2, 0);
    pole.castShadow = true;
    this.group.add(pole, arm, head);

    const bulbGeo = new THREE.CircleGeometry(0.17, 16);
    (['red', 'yellow', 'green'] as const).forEach((color, i) => {
      const bulb = new THREE.Mesh(bulbGeo, this.bulbs[color]);
      bulb.position.set(-4.6, 5.65 - i * 0.44, 0.21);
      this.group.add(bulb);
      // רמזור קטן נוסף בגובה העיניים על העמוד
      const small = new THREE.Mesh(bulbGeo, this.bulbs[color]);
      small.scale.setScalar(0.7);
      small.position.set(0, 3.1 - i * 0.3, 0.16);
      this.group.add(small);
    });
    const smallHead = new THREE.Mesh(new THREE.BoxGeometry(0.34, 1.0, 0.25), metal);
    smallHead.position.set(0, 2.8, 0);
    this.group.add(smallHead);
  }
}
