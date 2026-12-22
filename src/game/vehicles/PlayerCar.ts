import * as THREE from 'three';
import type { DriverInput } from '../../types';
import { CarModel } from './CarModel';
import { CarPhysics, type SurfaceInfo } from './CarPhysics';
import type { VehicleSpec } from './VehicleSpecs';

/** פונקציה שמחזירה את גובה הקרקע ונתוני המשטח בנקודה */
export type SurfaceQuery = (x: number, z: number, yaw: number) => SurfaceInfo & { y: number };

/**
 * PlayerCar — הרכב של השחקן.
 * "מדביק" יחד שני אובייקטים:
 *    CarPhysics  → איפה הרכב ובאיזו מהירות (מספרים)
 *    CarModel    → איך הוא נראה (תלת-ממד)
 * ובכל פריים מעתיק את המיקום מהפיזיקה אל המודל.
 */
export class PlayerCar {
  readonly physics: CarPhysics;
  readonly model: CarModel;
  private blinkClock = 0;
  private pitch = 0;
  private pitchVel = 0;
  private roll = 0;
  private rollVel = 0;
  private lastYaw: number | null = null;
  /** הגובה הנוכחי של הרכב (לפי הקרקע) */
  y = 0;
  /** נקרא בכל "טיק" של האיתות — לצליל */
  onBlinkTick: ((on: boolean) => void) | null = null;

  constructor(scene: THREE.Scene, readonly spec: VehicleSpec, colorHex: number) {
    this.physics = new CarPhysics(spec);
    this.model = new CarModel(spec, colorHex, { realHeadlights: true });
    scene.add(this.model.root);
  }

  get position(): THREE.Vector3 {
    return this.model.root.position;
  }

  place(x: number, z: number, yaw: number, surface: SurfaceQuery): void {
    this.physics.place(x, z, yaw);
    this.y = surface(x, z, yaw).y;
    this.sync(0, { throttle: 0, brake: 0, steer: 0, gear: 'D', leftSignal: false, rightSignal: false, hazard: false }, 0);
  }

  /** צעד אחד: פיזיקה ואז עדכון המודל */
  update(dt: number, input: DriverInput, surface: SurfaceQuery): SurfaceInfo {
    const s = surface(this.physics.x, this.physics.z, this.physics.yaw);
    const dist = this.physics.update(dt, input, s);
    this.y = surface(this.physics.x, this.physics.z, this.physics.yaw).y;
    this.sync(dt, input, dist, s.grade);
    return s;
  }

  setHeadlights(on: boolean): void {
    this.model.setHeadlights(on);
  }

  dispose(): void {
    this.model.dispose();
  }

  private sync(dt: number, input: DriverInput, dist: number, grade = 0): void {
    const p = this.physics;
    const root = this.model.root;
    root.position.set(p.x, this.y, p.z);

    // מתלים: המרכב "יושב" על קפיצים ובולמים (מערכת קפיץ-בולם, לא תנועה קשיחה)
    //   האצה → האף מתרומם · בלימה → האף "צולל" · פנייה → המרכב נוטה החוצה מהסיבוב
    const shown = dt > 0 ? dt : 1 / 60;
    const yawRate = this.lastYaw === null || dt === 0 ? 0 : Math.atan2(Math.sin(p.yaw - this.lastYaw), Math.cos(p.yaw - this.lastYaw)) / shown;
    this.lastYaw = p.yaw;
    const latAccel = p.speed * yawRate; // תאוצה צנטריפטלית (מ'/שנ'²)
    const targetPitch = Math.atan(grade) - THREE.MathUtils.clamp(p.longAccel * 0.006, -0.045, 0.045);
    const targetRoll = THREE.MathUtils.clamp(-latAccel * 0.008, -0.065, 0.065);
    if (dt === 0) {
      this.pitch = targetPitch;
      this.roll = 0;
      this.pitchVel = this.rollVel = 0;
    } else {
      const K = 70, C = 11; // קשיחות קפיץ ובולם (מעט "קפיצי" — כמו רכב אמיתי)
      const step = Math.min(dt, 1 / 30);
      this.pitchVel += (K * (targetPitch - this.pitch) - C * this.pitchVel) * step;
      this.pitch += this.pitchVel * step;
      this.rollVel += (K * (targetRoll - this.roll) - C * this.rollVel) * step;
      this.roll += this.rollVel * step;
    }
    root.rotation.set(this.pitch, p.yaw, this.roll);

    this.model.setSteerAngle(p.steerAngle);
    this.model.rollWheels(dist);
    this.model.setBrakeLights(input.brake > 0.05);
    this.model.setReverseLights(input.gear === 'R');

    // איתות מהבהב בקצב של ~1.5 הבהובים בשנייה
    // אורות מצוקה מדליקים את שני הצדדים
    const left = input.leftSignal || input.hazard;
    const right = input.rightSignal || input.hazard;
    if (left || right) {
      const before = this.blinkClock % 0.66 < 0.33;
      this.blinkClock += dt;
      const now = this.blinkClock % 0.66 < 0.33;
      if (before !== now) this.onBlinkTick?.(now);
      this.model.setBlinkers(left, right, now);
    } else {
      this.blinkClock = 0;
      this.model.setBlinkers(false, false, false);
    }
  }
}
