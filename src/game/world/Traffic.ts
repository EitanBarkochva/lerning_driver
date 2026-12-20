import * as THREE from 'three';
import { TRAFFIC_PAINTS } from '../render/Materials';
import type { LightPhase, TrafficDensity } from '../../types';
import { CarModel } from '../vehicles/CarModel';
import { VEHICLES } from '../vehicles/VehicleSpecs';
import { RING, type JunctionKind } from './Intersection';
import { RoadPath } from './RoadPath';

/**
 * מה רכב תנועה צריך לדעת על צומת שבדרכו (בקואורדינטות של הרחוב שלו).
 * את המידע הזה מכין RoadNetwork בכל פריים.
 */
export interface TrafficJunction {
  /** מרכז הצומת לאורך הרחוב */
  z: number;
  kind: JunctionKind;
  half: number;
  /** מופע הרמזור לכיוון הנסיעה ברחוב הזה (null בכיכר) */
  phase: LightPhase | null;
  /** לעצור לפני הצומת בכל מקרה: הולך רגל במעבר, או רכב אחר בתוך הכיכר */
  hold: boolean;
}

/**
 * TrafficCar — רכב "ממוחשב" שנוסע בנתיב קבוע ברחוב אחד.
 * יודע לשמור מרחק, לעצור ברמזור ולהקיף את האי בכיכר.
 */
export class TrafficCar {
  readonly model: CarModel;
  z: number;
  speed: number;
  readonly desiredSpeed: number;
  /** +1 = נוסע ל-Z שלילי ("קדימה" ברחוב), -1 = בכיוון ההפוך */
  readonly direction: 1 | -1;
  readonly lane: number;
  /** המיקום הצידי הנוכחי (משתנה רק כשמקיפים אי תנועה) */
  lat: number;
  braking = false;
  /** 0..1 — כמה הרכב "נצמד ימינה" כדי לפנות דרך לרכב חירום */
  pullOver = 0;

  constructor(path: RoadPath, lane: number, direction: 1 | -1, z: number) {
    const kinds = ['hatchback', 'sedan', 'sedan', 'suv', 'van', 'pickup'] as const;
    const colors = TRAFFIC_PAINTS;
    const spec = VEHICLES[kinds[Math.floor(Math.random() * kinds.length)]];
    this.model = new CarModel(spec, colors[Math.floor(Math.random() * colors.length)]);
    this.lane = lane;
    this.direction = direction;
    this.z = z;
    this.lat = path.laneCenter(lane, direction);
    // נתיב ימני איטי יותר, נתיב שמאלי מהיר יותר
    const limit = path.config.speedLimitKmh / 3.6;
    this.desiredSpeed = limit * (0.75 + lane * 0.1 + Math.random() * 0.15);
    this.speed = this.desiredSpeed * 0.8;
  }

  get length(): number {
    return this.model.spec.length;
  }
  get width(): number {
    return this.model.spec.width;
  }

  /** מרכז הנתיב הקבוע של הרכב */
  baseLateral(path: RoadPath): number {
    return path.laneCenter(this.lane, this.direction);
  }

  /**
   * המיקום הצידי ב-z נתון: בדרך כלל מרכז הנתיב,
   * ובתוך כיכר — "בליטה" חלקה החוצה כדי להקיף את האי (תמיד מימין לו = נגד כיוון השעון).
   */
  lateralAt(path: RoadPath, z: number, roundabouts: TrafficJunction[]): number {
    let base = this.baseLateral(path);
    if (this.pullOver > 0) {
      // פינוי דרך: הנתיב הפנימי זז 1.5 מ' ימינה, הנתיב שליד המדרכה 0.8 מ'
      const shift = this.lane === path.config.lanesPerSide - 1 ? 1.5 : 0.8;
      base += Math.sign(base) * shift * this.pullOver;
    }
    for (const j of roundabouts) {
      const dz = z - j.z;
      if (Math.abs(dz) < 20) {
        const b = Math.abs(base);
        const w = Math.cos((Math.PI / 2) * (dz / 20)) ** 2;
        return Math.sign(base) * (b + (RING.middle - b) * w);
      }
    }
    return base;
  }

  /** ממקם את המודל לפי z והמיקום הצידי, ומסובב אותו לכיוון הנסיעה */
  syncModel(path: RoadPath, dist: number, roundabouts: TrafficJunction[]): void {
    this.lat = this.lateralAt(path, this.z, roundabouts);
    const pt = path.pointAt(this.z, this.lat);
    this.model.root.position.set(pt.x, pt.y, pt.z);
    // שיפוע צידי (כמה הרכב "פונה" כשהוא מקיף אי)
    const dLat = (this.lateralAt(path, this.z + 0.5, roundabouts) - this.lateralAt(path, this.z - 0.5, roundabouts)) * this.direction;
    const heading = path.headingAt(this.z);
    this.model.root.rotation.set(0, (this.direction > 0 ? heading : heading + Math.PI) + Math.atan(dLat), 0);
    // הטיית אף לפי שיפוע הכביש
    this.model.root.rotation.x = -Math.atan(path.slopeY(this.z)) * this.direction;
    this.model.rollWheels(dist);
    this.model.setBrakeLights(this.braking);
  }
}

/** כמה רכבים בכל נתיב לפי צפיפות */
const DENSITY: Record<TrafficDensity, number> = { light: 2, normal: 4, heavy: 7 };

/** רכב חירום עם סירנה (בקואורדינטות הרחוב) — הרכבים לפניו מפנים לו דרך */
export interface SirenOnStreet {
  z: number;
  /** 1 = נוסע ל-Z שלילי */
  dir: 1 | -1;
  lateral: number;
}

/** מכשול ברחוב (רכב תקוע, רכב שבולם...) בקואורדינטות הרחוב — רכבי התנועה עוצרים מאחוריו */
export interface BlockerOnStreet {
  z: number;
  lateral: number;
  halfAlong: number;
  halfAcross: number;
  /** מהירות לאורך הרחוב (חיובי = לכיוון Z שלילי) */
  speed: number;
}

/** מיקום השחקן מנקודת המבט של הרחוב הזה */
export interface PlayerOnStreet {
  z: number;
  lateral: number;
  /** מהירות לאורך הרחוב (חיובי = לכיוון Z שלילי) */
  speed: number;
  /** לאיזה כיוון השחקן פונה ברחוב (1 = Z שלילי) — רוב הרכבים יהיו לפניו */
  dir: 1 | -1;
  /** חצי הרוחב / חצי האורך של רכב השחקן כפי שהוא "נראה" מהרחוב (תלוי בזווית שלו) */
  halfAcross: number;
  halfAlong: number;
}

/**
 * TrafficManager — מנהל את רכבי התנועה של רחוב אחד:
 *  - יוצר אותם סביב השחקן
 *  - מזיז אותם כל פריים (שמירת מרחק, רמזורים, כיכרות)
 *  - "ממחזר" רכב שהתרחק מדי ומעביר אותו לקצה השני
 */
export class TrafficManager {
  readonly cars: TrafficCar[] = [];
  private span: number;

  constructor(
    parent: THREE.Object3D,
    private path: RoadPath,
    density: TrafficDensity,
    /** סביב איזה z ליצור את הרכבים, והאם להשאיר מקום ריק סביבו (לשחקן) */
    opts: { centerZ?: number; dir?: 1 | -1; keepClear?: boolean; span?: number; only?: 1 | -1 } = {},
  ) {
    const center = opts.centerZ ?? 0;
    const pdir = opts.dir ?? 1;
    this.span = opts.span ?? 520;
    const lanes = path.config.lanesPerSide;
    const perLane = DENSITY[density];
    for (const direction of [1, -1] as const) {
      // רחוב חד-סטרי: רכבים רק בכיוון המותר
      if (opts.only && direction !== opts.only) continue;
      for (let lane = 0; lane < lanes; lane++) {
        for (let n = 0; n < perLane; n++) {
          const z = center + pdir * (100 - (this.span / perLane) * (n + Math.random() * 0.6));
          // לא ממקמים רכב ממש על השחקן בהתחלה
          if (opts.keepClear && Math.abs(z - center) < 25 && direction === 1) continue;
          const car = new TrafficCar(path, lane, direction, z);
          parent.add(car.model.root);
          this.cars.push(car);
        }
      }
    }
  }

  /**
   * @param player מיקום ומהירות השחקן ברחוב הזה (כדי שרכבים לא "יעלו" עליו)
   * @param junctions צמתים קרובים לאורך הרחוב
   */
  update(dt: number, player: PlayerOnStreet, junctions: TrafficJunction[], sirens: SirenOnStreet[] = [], blockers: BlockerOnStreet[] = []): void {
    const path = this.path;
    const roundabouts = junctions.filter((j) => j.kind === 'roundabout');

    for (const car of this.cars) {
      const dir = car.direction;
      // "קדימה" עבור הרכב הזה: dir=1 → z יורד
      const ahead = (z: number) => (car.z - z) * dir; // מרחק חיובי = מלפנים

      // 1. מי לפניי? רכב שנמצא באותו מקום צידי (או השחקן)
      let gap = Infinity;
      let leaderSpeed = car.desiredSpeed;
      for (const other of this.cars) {
        if (other === car || other.direction !== dir || Math.abs(other.lat - car.lat) > 2) continue;
        const d = ahead(other.z) - (car.length + other.length) / 2;
        if (d > -1 && d < gap) {
          gap = d;
          leaderSpeed = other.speed;
        }
      }
      // השחקן הוא "מכשול" אם הוא חוסם את המסלול שלי (גם כשהוא עומד באלכסון בצומת)
      if (Math.abs(player.lateral - car.lat) < player.halfAcross + car.width / 2 + 0.3) {
        const d = ahead(player.z) - car.length / 2 - player.halfAlong - 0.3;
        if (d > -1 && d < gap) {
          gap = d;
          leaderSpeed = player.speed * dir;
        }
      }

      // מכשולים של אירועי הדרך
      for (const b of blockers) {
        if (Math.abs(b.lateral - car.lat) > b.halfAcross + car.width / 2 + 0.3) continue;
        const d = ahead(b.z) - car.length / 2 - b.halfAlong - 0.5;
        if (d > -1 && d < gap) {
          gap = d;
          leaderSpeed = b.speed * dir;
        }
      }

      // 2. צמתים: קו העצירה כאילו הוא "רכב עומד" כשצריך לעצור
      for (const j of junctions) {
        const stopZ = j.z + dir * (j.half + 4.2);
        const d = ahead(stopZ) - car.length / 2;
        const p = j.phase;
        const redLight = p === 'red' || p === 'redYellow' || (p === 'yellow' && d > 12);
        if ((redLight || j.hold) && d > -0.5 && d < gap) {
          gap = d;
          leaderSpeed = 0;
        }
      }

      // 3. מודל נהיגה: מהירות יעד שמאפשרת לעצור בזמן. בכיכר — לאט
      const safeGap = Math.max(0, gap - 2);
      let desired = car.desiredSpeed;
      // רכב חירום מאחור (עד 90 מ') או שעוקף עכשיו → נצמדים ימינה ומאטים
      const yielding = sirens.some((s) => {
        if (s.dir !== dir || Math.abs(s.lateral) > 8) return false;
        const d = ahead(s.z); // שלילי = מאחורי
        return d > -90 && d < 12;
      });
      car.pullOver = Math.max(0, Math.min(1, car.pullOver + (yielding ? 0.9 : -0.35) * dt));
      if (yielding) desired = Math.min(desired, 3.5);
      for (const j of roundabouts) if (Math.abs(car.z - j.z) < 26) desired = Math.min(desired, 7);
      const maxSafeSpeed = Math.sqrt(2 * 5 * safeGap) + Math.max(0, leaderSpeed) * 0.5;
      const target = Math.min(desired, maxSafeSpeed);
      const accel = target > car.speed ? 2.2 : -7;
      car.speed += Math.sign(target - car.speed) * Math.min(Math.abs(target - car.speed), Math.abs(accel) * dt);
      car.speed = Math.max(0, car.speed);
      car.braking = target < car.speed - 0.3 || (car.speed < 0.5 && gap < 15);

      const dist = car.speed * dt;
      car.z -= dir * dist;

      // 4. מחזור: רכב שהתרחק מדי עובר לקצה השני (רחוק מטווח הראייה)
      const rel = (car.z - player.z) * player.dir; // חיובי = מאחורי השחקן
      if (rel < -(this.span - 120)) car.z += player.dir * this.span;
      else if (rel > 120) car.z -= player.dir * this.span;

      car.syncModel(path, dist, roundabouts);
    }
  }

  dispose(): void {
    for (const car of this.cars) car.model.dispose();
    this.cars.length = 0;
  }
}
