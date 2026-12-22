import type { DriverInput } from '../../types';
import type { VehicleSpec } from './VehicleSpecs';

/** מה הכביש "מספר" לפיזיקה על המקום שבו הרכב נמצא */
export interface SurfaceInfo {
  grip: number; // 1 = יבש, 0.6 = רטוב
  grade: number; // שיפוע לאורך כיוון הנסיעה (0.08 = עלייה של 8%)
  offRoad: boolean;
}

const G = 9.81;
const KMH = 3.6;

/**
 * CarPhysics — התנהגות הרכב (בלי גרפיקה!).
 *
 * משתמשים ב"מודל אופניים" (Bicycle Model): מתייחסים לרכב כאילו יש לו
 * גלגל קדמי אחד וגלגל אחורי אחד. זה מודל פשוט אבל מדויק מספיק לנהיגה רגילה.
 *
 *   קצב סיבוב = מהירות / בסיס גלגלים × tan(זווית הגלגלים)
 *
 * כיוון: yaw=0 → נוסעים ל- Z שלילי. yaw חיובי = סיבוב שמאלה.
 */
export class CarPhysics {
  x = 0;
  z = 0;
  yaw = 0;
  /** מהירות במ'/ש. שלילית = נסיעה לאחור */
  speed = 0;
  /** זווית הגלגלים הקדמיים בפועל (מוחלקת) */
  steerAngle = 0;
  odometer = 0;
  /** תאוצה אורכית אחרונה — לצורך "צלילת" אף בבלימה */
  longAccel = 0;

  constructor(public spec: VehicleSpec) {}

  get speedKmh(): number {
    return Math.abs(this.speed) * KMH;
  }

  /** וקטור "קדימה" של הרכב */
  get forwardX(): number {
    return -Math.sin(this.yaw);
  }
  get forwardZ(): number {
    return -Math.cos(this.yaw);
  }

  place(x: number, z: number, yaw: number): void {
    this.x = x;
    this.z = z;
    this.yaw = yaw;
    this.speed = 0;
    this.steerAngle = 0;
  }

  /** צעד סימולציה אחד. מחזיר כמה מטרים נסענו (לסיבוב הגלגלים) */
  update(dt: number, input: DriverInput, surface: SurfaceInfo): number {
    const spec = this.spec;
    const maxForward = spec.maxSpeedKmh / KMH;
    const maxReverse = 18 / KMH;
    const dir = input.gear === 'D' ? 1 : -1;

    // ── 1. כוחות לאורך הרכב ──
    let accel = 0;

    // מנוע: הכוח יורד ככל שמתקרבים למהירות המרבית
    const topSpeed = dir > 0 ? maxForward : maxReverse;
    const headroom = Math.max(0, 1 - (this.speed * dir) / topSpeed);
    accel += dir * input.throttle * spec.accel * (0.35 + 0.65 * headroom) * Math.min(1, 0.6 + surface.grip * 0.4);

    // "זחילה" של גיר אוטומטי — הרכב מתקדם לאט בלי גז
    if (input.throttle < 0.05 && input.brake < 0.05 && this.speed * dir < 1.4) accel += dir * 1.2;

    // שיפוע: בעלייה הרכב מאט, בירידה מאיץ
    accel -= G * surface.grade * Math.sign(this.speed || dir);

    // התנגדות אוויר + גלגול (+ שטח לא סלול)
    const drag = 0.0009 * this.speed * Math.abs(this.speed) + 0.12 * Math.sign(this.speed);
    accel -= drag + (surface.offRoad ? 2.5 * Math.sign(this.speed) : 0);

    // בלמים: פועלים נגד כיוון התנועה, ונחלשים על כביש רטוב
    const brakeDecel = input.brake * spec.brake * Math.min(1, surface.grip + 0.15);
    const prevSpeed = this.speed;
    this.speed += accel * dt;
    if (brakeDecel > 0 && this.speed !== 0) {
      const s = Math.sign(this.speed);
      this.speed -= s * brakeDecel * dt;
      if (Math.sign(this.speed) !== s) this.speed = 0; // לא "מתהפכים" לאחור בבלימה
    }
    // נגד ריצוד סביב אפס
    if (Math.abs(this.speed) < 0.05 && input.throttle < 0.05) this.speed = 0;
    this.speed = Math.max(-maxReverse * 1.2, Math.min(maxForward, this.speed));
    this.longAccel = (this.speed - prevSpeed) / Math.max(dt, 1e-4);

    // ── 2. היגוי ──
    // במהירות גבוהה ההגה "רגיש" פחות (כמו ברכב אמיתי)
    const speedFactor = 1 / (1 + Math.max(0, Math.abs(this.speed) - 6) * 0.07);
    const target = -input.steer * ((spec.maxSteerDeg * Math.PI) / 180) * speedFactor;
    const steerRate = 3.2; // רד'/ש
    const diff = target - this.steerAngle;
    this.steerAngle += Math.sign(diff) * Math.min(Math.abs(diff), steerRate * dt);

    // ── 3. מודל אופניים ──
    let yawRate = (this.speed / spec.wheelbase) * Math.tan(this.steerAngle);
    // אחיזה: תאוצה צידית מקסימלית — מעבר לזה הרכב "מחליק" ולא מסתובב יותר
    const maxLateral = 8.5 * spec.grip * surface.grip;
    const lateral = Math.abs(yawRate * this.speed);
    if (lateral > maxLateral) yawRate *= maxLateral / lateral;
    this.yaw += yawRate * dt;

    const dist = this.speed * dt;
    this.x += this.forwardX * dist;
    this.z += this.forwardZ * dist;
    this.odometer += Math.abs(dist);
    return dist;
  }

  /** התנגשות: עצירה חדה ו"הדיפה" קטנה אחורה */
  bounce(pushX: number, pushZ: number): void {
    this.x += pushX;
    this.z += pushZ;
    this.speed *= -0.15;
  }

  /** ארבע הפינות של הרכב בעולם (לבדיקת התנגשות ולחיישנים) */
  corners(): { x: number; z: number }[] {
    const hl = this.spec.length / 2;
    const hw = this.spec.width / 2;
    const fx = this.forwardX, fz = this.forwardZ;
    const rx = -fz, rz = fx; // וקטור ימינה
    return [
      [hl, -hw], [hl, hw], [-hl, hw], [-hl, -hw],
    ].map(([f, r]) => ({ x: this.x + fx * f + rx * r, z: this.z + fz * f + rz * r }));
  }
}
