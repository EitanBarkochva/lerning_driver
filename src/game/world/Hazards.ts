import * as THREE from 'three';
import { DIR_VEC, rightOf, turnDir, type Dir } from '../missions/CityNavigator';
import { APPROACH_OF_TRAVEL, closureBlocks, type ClosureSpot, type CrossingSpot, type ObstacleSpot } from '../missions/CourierScenarios';
import type { Box } from '../core/Collision';
import { CarModel } from '../vehicles/CarModel';
import { EmergencyKit } from '../vehicles/EmergencyKit';
import { VEHICLES } from '../vehicles/VehicleSpecs';
import { Pedestrian, junctionSize } from './Intersection';
import type { BusyJunction, CurbPickup } from '../missions/ShuttleScenarios';
import { BLOCK, type RoadNetwork } from './RoadNetwork';
import { Textures } from './Textures';

/** yaw של מי שנוסע בכיוון d (צפון 0, מזרח -π/2, דרום π, מערב π/2) */
const yawOf = (d: Dir) => (-d * Math.PI) / 2;

/** רכב "מתוסרט" (חונה או נוסע) — לבדיקת התנגשות, למכ"ם ולשיפוט */
export interface HazardCar {
  x: number;
  z: number;
  yaw: number;
  length: number;
  width: number;
  speed: number;
}

/** רכב מתוסרט בצומת העמוס (3.2): נוסע ישר דרך הצומת בכיוון dir ומציית לרמזור */
interface JunctionCar {
  car: HazardCar;
  model: CarModel;
  dir: Dir;
  lat: number;
  /** מרחק לפני מרכז הצומת (שלילי = כבר עבר) */
  s: number;
  oncoming: boolean;
  /** נאלץ לבלום כי השחקן חסם לו את הדרך (= השחקן לא נתן לו זכות קדימה) */
  blocked: boolean;
}
const JUNCTION_CAR_SPEED = 9;

/**
 * 6.2: אמבולנס עם סירנה שמגיע מאחורי השחקן.
 * נוסע ברחוב בכיוון d, על קו ההפרדה (lat קטן) — הרכבים לפניו נצמדים ימינה.
 */
export interface Ambulance {
  car: HazardCar;
  model: CarModel;
  kit: EmergencyKit;
  d: Dir;
  /** נקודת ייחוס על ציר הרחוב, ו"התקדמות" לאורכו */
  ox: number;
  oz: number;
  along: number;
  lat: number;
  /** כמה זמן השחקן חוסם אותו (שניות ברציפות) */
  blockedBy: number;
  /** האם השחקן הוא זה שחוסם עכשיו */
  playerBlocking: boolean;
  age: number;
}
export const AMBULANCE_SPEED = 21;
const AMBULANCE_LAT = 0.6;

/** כמה הרכב החונה "בולט": הסטה ימינה ממרכז הכביש, והטיית האף שמאלה */
const PARKED_LAT_FROM_EDGE = 1.1;
const PARKED_TILT = 0.18;
/** הרכב הנגדי: מאיזה מרחק מהמכשול מופיע, ובאיזו מהירות */
const ONCOMING_SPAWN_AT = 95;
const ONCOMING_START = 75;
const ONCOMING_SPEED = 7.5;
/** אזור "20" סביב צומת שליד העבודות */
export const WORKS_ZONE = 75;
export const WORKS_LIMIT = 20;

/**
 * Hazards — מה שהתסריטים של שלב 2 מוסיפים לעולם:
 *
 *   • הולך רגל שמתקרב למעבר חצייה בדיוק כשהשחקן מגיע (2.1)
 *   • רכב חונה שבולט לנתיב + רכבים שמגיעים ממול (2.2) — וקו הפרדה מקווקו לידו
 *   • עבודות בכביש: מחסומים, תמרור 401, קונוסים, ערימת עפר, רכב עבודה,
 *     שלטי "מעקף" ואזור 20 קמ"ש עם תמרור "עבודות בדרך" (2.3)
 *
 * הכול בקואורדינטות של העולם; הבלוקים ברשת מיושרים לצירים.
 */
export class Hazards {
  private root = new THREE.Group();
  private disposables: { dispose(): void }[] = [];
  private models: CarModel[] = [];

  crossing: CrossingSpot | null = null;
  /** הולך הרגל שהתסריט "הפעיל" (null = עוד לא) */
  scriptedPed: Pedestrian | null = null;

  obstacle: (ObstacleSpot & { car: HazardCar; model: CarModel }) | null = null;
  private oncoming: { car: HazardCar; model: CarModel; along: number }[] = [];
  private oncomingSpawned = false;

  closure: (ClosureSpot & { known: boolean }) | null = null;
  private closedTest: ((i: number, j: number, d: Dir) => boolean) | null = null;
  private boxes: Box[] = [];
  private blink = 0;

  /** 3.1: הנוסע שמחכה ליד תחנת האוטובוס */
  pickup: (CurbPickup & { i: number; j: number; d: Dir; ped: Pedestrian; boarding: { x: number; z: number; t: number } | null }) | null = null;
  /** 3.2: הצומת העמוס */
  busy: (BusyJunction & { triggered: boolean }) | null = null;
  private junctionCars: JunctionCar[] = [];
  /** 6.2: האמבולנס (null = אין) */
  ambulance: Ambulance | null = null;

  constructor(
    scene: THREE.Scene,
    private net: RoadNetwork,
  ) {
    scene.add(this.root);
  }

  get active(): boolean {
    return !!(this.crossing || this.obstacle || this.closure || this.pickup || this.busy || this.ambulance);
  }

  // ───────── הצבה ─────────

  /** 2.1 — מסמנים את מעבר החצייה; הולך הרגל "יוצא לדרך" כשמתקרבים */
  setCrossing(c: CrossingSpot): void {
    this.crossing = c;
    this.scriptedPed = null;
  }

  /** נקודה בבלוק שיוצא מצומת (i, j) בכיוון d: along קדימה, lat ימינה */
  private blockPoint(i: number, j: number, d: Dir, along: number, lat: number): { x: number; z: number } {
    const v = DIR_VEC[d], r = rightOf(d);
    return { x: i * BLOCK + v.x * along + r.x * lat, z: j * BLOCK + v.z * along + r.z * lat };
  }

  /** 2.2 — רכב חונה שבולט לתוך הנתיב, באמצע הבלוק */
  setObstacle(o: ObstacleSpot): void {
    const hw = this.net.halfWidth;
    const spec = VEHICLES.sedan;
    const model = this.track(new CarModel(spec, 0x9aa5b1));
    const pos = this.blockPoint(o.i, o.j, o.d, o.along, hw - PARKED_LAT_FROM_EDGE);
    const yaw = yawOf(o.d) + PARKED_TILT; // האף פונה קצת שמאלה — אל תוך הנתיב
    model.root.position.set(pos.x, 0, pos.z);
    model.root.rotation.y = yaw;
    this.root.add(model.root);
    this.obstacle = { ...o, model, car: { x: pos.x, z: pos.z, yaw, length: spec.length, width: spec.width, speed: 0 } };
    this.oncomingSpawned = false;
    // קו הפרדה מקווקו 40 מ' לכל צד — כאן מותר לעקוף את המכשול (כשהנתיב הנגדי פנוי)
    const axis = o.d % 2 === 0 ? 'ns' : 'ew';
    const n = axis === 'ns' ? o.i : o.j;
    const along = axis === 'ns' ? pos.z : pos.x;
    this.net.setDashed(axis, n, along - 40, along + 40);
  }

  /**
   * 2.3 — בלוק סגור לעבודות (הניווט עוד לא יודע עליו).
   * dirIn = הכיוון שבו השחקן מגיע לצומת A, detour = לאן פונה המעקף (שלט "מעקף")
   */
  setClosure(c: ClosureSpot, dirIn: Dir, detour: 1 | -1 | 0): void {
    this.closure = { ...c, known: false };
    this.closedTest = closureBlocks(c);
    const hw = this.net.halfWidth;
    const kindA = this.net.kindAt(c.i, c.j);
    const v = DIR_VEC[c.d];
    const kindB = this.net.kindAt(c.i + v.x, c.j + v.z);
    const back = turnDir(c.d, 'uturn');

    // מחסום בכל קצה של הבלוק, פונה אל מי שמגיע מהצומת
    this.barrierAt(c.i, c.j, c.d, junctionSize(kindA, hw).half + 7);
    this.barrierAt(c.i + v.x, c.j + v.z, back, junctionSize(kindB, hw).half + 7);

    // באמצע הבלוק: ערימת עפר, קונוסים ורכב עבודה
    const mid = BLOCK / 2;
    const dirt = new THREE.Mesh(this.track(new THREE.ConeGeometry(3.2, 2.2, 9)), this.track(new THREE.MeshStandardMaterial({ color: 0x8b6b4a, roughness: 1, flatShading: true })));
    const dp = this.blockPoint(c.i, c.j, c.d, mid - 10, -1.2);
    dirt.position.set(dp.x, 1.0, dp.z);
    dirt.scale.set(1, 1, 1.6);
    this.root.add(dirt);
    const truck = this.track(new CarModel(VEHICLES.van, 0xf2b705));
    const tp = this.blockPoint(c.i, c.j, c.d, mid + 12, 1.6);
    truck.root.position.set(tp.x, 0, tp.z);
    truck.root.rotation.y = yawOf(c.d) + 0.1;
    this.root.add(truck.root);
    this.boxes.push({ x: dp.x, z: dp.z, halfW: 3, halfL: 3 }, { x: tp.x, z: tp.z, halfW: 2.6, halfL: 2.6 });
    for (let a = mid - 30; a <= mid + 30; a += 6) {
      for (const lat of [-hw + 0.6, hw - 0.6]) {
        const p = this.blockPoint(c.i, c.j, c.d, a, lat);
        this.cone(p.x, p.z);
      }
    }

    // אזור 20 קמ"ש: תמרור "עבודות בדרך" + "20" בכל כניסה אחרת לצומת A, 75 מ' לפניו
    const specs = this.net.plan.approaches(c.i, c.j);
    for (const t of [0, 1, 2, 3] as Dir[]) {
      if (t === back) continue; // הכניסה מהבלוק הסגור
      if (!specs[APPROACH_OF_TRAVEL[t]].inbound) continue;
      // מי שנוסע בכיוון t מגיע ל-A מהבלוק שמאחוריו
      const from = turnDir(t, 'uturn');
      const p = this.blockPoint(c.i, c.j, from, WORKS_ZONE, -(hw + 1.1)); // מימין לנהג = משמאל ל"from"
      this.plates(p.x, p.z, yawOf(t), [Textures.roadworksSign(), Textures.speedLimit(WORKS_LIMIT)]);
      // שלט "מעקף" ליד הצומת, בכניסה שהשחקן מגיע ממנה
      if (t === dirIn) {
        const q = this.blockPoint(c.i, c.j, from, junctionSize(kindA, hw).half + 10, -(hw + 1.1));
        this.plates(q.x, q.z, yawOf(t), [Textures.detourSign(detour)], 1.5);
      }
    }
  }

  /**
   * 3.1 — תחנת אוטובוס: אבני שפה אדום-לבן, שלט, סככה — והנוסע מחכה על המדרכה.
   * (i, j, d) = הבלוק, לאורך הצד הימני של מי שנוסע בכיוון d
   */
  setPickup(i: number, j: number, d: Dir, c: CurbPickup): void {
    const hw = this.net.halfWidth;
    const yaw = yawOf(d);
    // אבני שפה אדום-לבן (מטר כל אחת), על שפת המדרכה
    const red = this.track(new THREE.MeshStandardMaterial({ color: 0xd4202a, roughness: 0.7 }));
    const white = this.track(new THREE.MeshStandardMaterial({ color: 0xf5f5f5, roughness: 0.7 }));
    const geo = this.track(new THREE.BoxGeometry(0.32, 0.18, 1.0));
    for (let a = c.redFrom, k = 0; a < c.redTo; a += 1, k++) {
      const p = this.blockPoint(i, j, d, a + 0.5, hw + 0.12);
      const m = new THREE.Mesh(geo, k % 2 ? white : red);
      m.position.set(p.x, 0.1, p.z);
      m.rotation.y = yaw;
      this.root.add(m);
    }
    // סימון צהוב "תחנה" על הכביש
    // שלט + סככה
    const sp = this.blockPoint(i, j, d, (c.redFrom + c.redTo) / 2 - 3, hw + 1.0);
    this.plates(sp.x, sp.z, yaw, [Textures.busStopSign()], 0.7);
    const shelter = new THREE.Group();
    const glass = this.track(new THREE.MeshStandardMaterial({ color: 0x9fc6e0, transparent: true, opacity: 0.45 }));
    const frame = this.track(new THREE.MeshStandardMaterial({ color: 0x3b4452 }));
    const back = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.08, 2.2, 4)), glass);
    back.position.set(1.4, 1.25, 0);
    const roof = new THREE.Mesh(this.track(new THREE.BoxGeometry(1.8, 0.1, 4.3)), frame);
    roof.position.set(0.7, 2.4, 0);
    const bench = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.5, 0.1, 2.4)), frame);
    bench.position.set(1.1, 0.6, 0);
    shelter.add(back, roof, bench);
    const shp = this.blockPoint(i, j, d, (c.redFrom + c.redTo) / 2 + 2, hw + 2.2);
    shelter.position.set(shp.x, 0.15, shp.z);
    shelter.rotation.y = yaw;
    this.root.add(shelter);
    // הנוסע: עומד על המדרכה, פונה אל הכביש
    const ped = new Pedestrian(0, 0, 0, 1);
    const pp = this.blockPoint(i, j, d, c.along, hw + 1.4);
    ped.mesh.position.set(pp.x, 0.15, pp.z);
    ped.mesh.rotation.y = yaw + Math.PI / 2; // פונה אל הכביש (שמאלה מכיוון הנסיעה)
    this.root.add(ped.mesh);
    this.disposables.push(ped);
    this.pickup = { ...c, i, j, d, ped, boarding: null };
  }

  /** 3.1 — הנוסע הולך אל הרכב שעצר ונכנס */
  boardPickup(x: number, z: number): void {
    if (this.pickup) this.pickup.boarding = { x, z, t: 0 };
  }

  /** 3.2 — הצומת העמוס (הרכבים מופיעים כשמתקרבים) */
  setBusyJunction(b: BusyJunction): void {
    this.busy = { ...b, triggered: false };
  }

  /** הניווט "גילה" את החסימה */
  revealClosure(): void {
    if (this.closure) this.closure.known = true;
  }

  /** האם הבלוק (i, j, d) סגור (לניווט) */
  isClosed(i: number, j: number, d: Dir): boolean {
    return !!this.closure?.known && !!this.closedTest?.(i, j, d);
  }

  /** האם הבלוק (i, j, d) סגור בפועל (גם אם הניווט עוד לא יודע) */
  isPhysicallyClosed(i: number, j: number, d: Dir): boolean {
    return !!this.closedTest?.(i, j, d);
  }

  /** מהירות מותרת מיוחדת בנקודה (null = הרגילה) */
  limitAt(x: number, z: number): number | null {
    const c = this.closure;
    if (!c) return null;
    const dx = Math.abs(x - c.i * BLOCK), dz = Math.abs(z - c.j * BLOCK);
    const onStreet = Math.min(dx, dz) < this.net.halfWidth + 3;
    return onStreet && Math.max(dx, dz) < WORKS_ZONE ? WORKS_LIMIT : null;
  }

  // ───────── כל פריים ─────────

  update(dt: number, player: { x: number; z: number; speed: number; forwardX: number; forwardZ: number }): void {
    this.blink += dt;
    this.updateCrossing(player);
    this.updateObstacle(dt, player);
    this.updatePickup(dt);
    this.updateBusyJunction(dt, player);
    this.updateAmbulance(dt, player);
  }

  // ───────── 6.2: אמבולנס ─────────

  /**
   * מציב אמבולנס `behind` מטרים מאחורי השחקן, ברחוב שבו הוא נוסע (כיוון d).
   * (ox, oz) = נקודה על ציר הרחוב.
   */
  spawnAmbulance(d: Dir, ox: number, oz: number, playerAlong: number, behind: number): void {
    const spec = VEHICLES.van;
    const model = this.track(new CarModel(spec, 0xf5f5f4));
    const kit = this.track(new EmergencyKit(model.root, spec, { glow: true }));
    this.root.add(model.root);
    const yaw = yawOf(d);
    model.root.rotation.y = yaw;
    this.ambulance = {
      model, kit, d, ox, oz, along: playerAlong - behind, lat: AMBULANCE_LAT, blockedBy: 0, playerBlocking: false, age: 0,
      car: { x: ox, z: oz, yaw, length: spec.length, width: spec.width, speed: AMBULANCE_SPEED },
    };
    this.placeAmbulance();
  }

  private placeAmbulance(): void {
    const a = this.ambulance!;
    const v = DIR_VEC[a.d], r = rightOf(a.d);
    a.car.x = a.ox + v.x * a.along + r.x * a.lat;
    a.car.z = a.oz + v.z * a.along + r.z * a.lat;
    a.model.root.position.set(a.car.x, 0, a.car.z);
  }

  /** מיקום יחסית לאמבולנס: כמה לפניו (מרכז-מרכז) וכמה ימינה מציר הרחוב */
  ambulanceFrame(x: number, z: number): { along: number; lat: number } {
    const a = this.ambulance!;
    const v = DIR_VEC[a.d], r = rightOf(a.d);
    const dx = x - a.ox, dz = z - a.oz;
    return { along: dx * v.x + dz * v.z - a.along, lat: dx * r.x + dz * r.z };
  }

  /**
   * נוסע במהירות חירום. מאט מאחורי מי שחוסם אותו (השחקן או רכב תנועה שלא זז ימינה),
   * ובתוך צומת — לאט יותר (זהירות). נעלם לפני כיכר או 200 מ' אחרי שעבר את השחקן.
   */
  private updateAmbulance(dt: number, player: { x: number; z: number; speed: number; forwardX: number; forwardZ: number }): void {
    const a = this.ambulance;
    if (!a) return;
    a.age += dt;
    a.kit.update(dt, true);
    const v = DIR_VEC[a.d];
    const right = a.lat + a.car.width / 2;
    let target = AMBULANCE_SPEED;
    a.playerBlocking = false;
    const consider = (x: number, z: number, width: number, length: number, speedAlong: number, isPlayer: boolean) => {
      const f = this.ambulanceFrame(x, z);
      const gap = f.along - (length + a.car.length) / 2;
      if (gap < -1 || gap > 40) return;
      // חוסם = הקצה השמאלי שלו לא רחוק מספיק מימין לאמבולנס
      if (f.lat - width / 2 > right + 0.35 || f.lat + width / 2 < a.lat - a.car.width / 2 - 0.35) return;
      const t = Math.max(0, speedAlong) + Math.max(0, gap - 5) * 0.9;
      if (t < target) target = t;
      if (isPlayer && gap < 22) a.playerBlocking = true;
    };
    consider(player.x, player.z, 1.9, 4.6, player.speed * (player.forwardX * v.x + player.forwardZ * v.z), true);
    for (const cs of this.net.allCars()) {
      const w = this.net.carWorld(cs);
      const fx = -Math.sin(w.yaw), fz = -Math.cos(w.yaw);
      const same = fx * v.x + fz * v.z;
      if (same < 0.7) continue;
      consider(w.x, w.z, cs.car.width, cs.car.length, cs.car.speed * same, false);
    }
    // בתוך צומת — זהירות (עד 9 מ/ש)
    const ix = this.net.junctionContaining(a.car.x, a.car.z);
    if (ix) target = Math.min(target, 9);
    a.blockedBy = a.playerBlocking ? a.blockedBy + dt : 0;
    const k = target < a.car.speed ? 8 : 3;
    a.car.speed += Math.sign(target - a.car.speed) * Math.min(Math.abs(target - a.car.speed), k * dt);
    a.along += a.car.speed * dt;
    this.placeAmbulance();
    a.model.rollWheels(a.car.speed * dt);
    a.model.setBrakeLights(target < a.car.speed - 0.5);
    // סוף: רחוק לפני השחקן, או כיכר לפנים
    const ahead = -this.ambulanceFrame(player.x, player.z).along;
    const next = this.net.nearestJunction(a.car.x + v.x * 30, a.car.z + v.z * 30);
    const ringAhead = next?.kind === 'roundabout' && Math.hypot(next.x - a.car.x, next.z - a.car.z) < 30 && ahead > 10;
    if (ahead > 200 || ringAhead || a.age > 60) this.removeAmbulance();
  }

  removeAmbulance(): void {
    const a = this.ambulance;
    if (!a) return;
    a.model.root.removeFromParent();
    this.ambulance = null;
  }

  /** 3.1: הנוסע הולך לרכב (2 שניות) ונעלם בתוכו */
  private updatePickup(dt: number): void {
    const pk = this.pickup;
    if (!pk?.boarding) return;
    const b = pk.boarding;
    b.t += dt;
    const m = pk.ped.mesh;
    const dx = b.x - m.position.x, dz = b.z - m.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 1.2 && b.t < 6) {
      const step = Math.min(dist, 1.6 * dt);
      m.position.x += (dx / dist) * step;
      m.position.z += (dz / dist) * step;
      m.rotation.y = Math.atan2(-dx, -dz);
    } else {
      m.visible = false;
    }
  }

  /** 3.2: מכוניות מכמה כיוונים בצומת. מופיעות כשהשחקן 95 מ' לפני הצומת */
  private updateBusyJunction(dt: number, player: { x: number; z: number; speed: number; forwardX: number; forwardZ: number }): void {
    const b = this.busy;
    if (!b) return;
    const cx = b.i * BLOCK, cz = b.j * BLOCK;
    const ix = this.net.junctions.get(`${b.i},${b.j}`);
    if (!b.triggered) {
      const v = DIR_VEC[b.din], r = rightOf(b.din);
      const s = -((player.x - cx) * v.x + (player.z - cz) * v.z);
      const lat = (player.x - cx) * r.x + (player.z - cz) * r.z;
      if (s > 95 || s < 30 || Math.abs(lat) > this.net.halfWidth + 2 || !ix) return;
      b.triggered = true;
      const cfg = this.net.path.config;
      const inner = cfg.laneWidth / 2, outer = this.net.halfWidth - cfg.laneWidth / 2;
      // ממול: שלושה רכבים בנתיב הפנימי (אלה שהפונה שמאלה צריך לחכות להם)
      const opp = turnDir(b.din, 'uturn');
      [s - 10, s + 8, s + 26].forEach((d0, k) => this.spawnJunctionCar(opp, inner, Math.max(35, d0), [0x2e86c1, 0xe5e7eb, 0x16a34a][k], true));
      // מימין ומשמאל: רכבים ברחוב החוצה
      const fromRight = turnDir(b.din, 'left'); // מגיעים מימין לשחקן ונוסעים שמאלה
      const fromLeft = turnDir(b.din, 'right');
      [40, 58].forEach((d0, k) => this.spawnJunctionCar(fromRight, outer, d0, [0xc0392b, 0x8e44ad][k], false));
      this.spawnJunctionCar(fromLeft, outer, 50, 0xf39c12, false);
    }
    if (!ix) return;
    const half = ix.half;
    for (const c of [...this.junctionCars]) {
      const v = DIR_VEC[c.dir], r = rightOf(c.dir);
      const phase = ix.phaseFor(c.dir % 2 === 0 ? 'ns' : 'ew');
      const stopAt = half + 4.4 + c.car.length / 2;
      let target = JUNCTION_CAR_SPEED;
      // רמזור: עוצרים לפני הקו (אם עוד לא עברו אותו)
      if (phase && phase !== 'green' && c.s > stopAt - 1) target = Math.min(target, Math.max(0, (c.s - stopAt) * 1.2));
      // רכב לפנים באותו כיוון
      for (const o of this.junctionCars) {
        if (o === c || o.dir !== c.dir || o.s >= c.s) continue;
        target = Math.min(target, Math.max(0, (c.s - o.s - 8) * 1.2));
      }
      // השחקן חוסם את הדרך לפניו
      const px = player.x - (cx - v.x * c.s + r.x * c.lat), pz = player.z - (cz - v.z * c.s + r.z * c.lat);
      const ahead = px * v.x + pz * v.z, side = px * r.x + pz * r.z;
      c.blocked = ahead > 0 && ahead < 11 && Math.abs(side) < 2.6;
      if (c.blocked) target = 0;
      const k = target < c.car.speed ? 9 : 2.5;
      c.car.speed += Math.sign(target - c.car.speed) * Math.min(Math.abs(target - c.car.speed), k * dt);
      c.s -= c.car.speed * dt;
      const pos = { x: cx - v.x * c.s + r.x * c.lat, z: cz - v.z * c.s + r.z * c.lat };
      c.car.x = pos.x;
      c.car.z = pos.z;
      c.model.root.position.set(pos.x, 0, pos.z);
      c.model.rollWheels(c.car.speed * dt);
      c.model.setBrakeLights(c.car.speed < JUNCTION_CAR_SPEED - 0.5);
      if (c.s < -90) {
        c.model.root.removeFromParent();
        c.model.dispose();
        this.junctionCars.splice(this.junctionCars.indexOf(c), 1);
      }
    }
  }

  private spawnJunctionCar(dir: Dir, lat: number, s: number, color: number, oncoming: boolean): void {
    const b = this.busy!;
    const spec = oncoming ? VEHICLES.sedan : VEHICLES.hatchback;
    const model = this.track(new CarModel(spec, color));
    const yaw = yawOf(dir);
    model.root.rotation.y = yaw;
    const v = DIR_VEC[dir], r = rightOf(dir);
    const pos = { x: b.i * BLOCK - v.x * s + r.x * lat, z: b.j * BLOCK - v.z * s + r.z * lat };
    model.root.position.set(pos.x, 0, pos.z);
    this.root.add(model.root);
    this.junctionCars.push({ model, dir, lat, s, oncoming, blocked: false, car: { x: pos.x, z: pos.z, yaw, length: spec.length, width: spec.width, speed: JUNCTION_CAR_SPEED } });
  }

  /** 3.2: הרכבים שבאים ממול (לשיפוט זכות הקדימה): מרחק לפני מרכז הצומת ומהירות */
  oncomingAtJunction(): { s: number; speed: number; blocked: boolean }[] {
    return this.junctionCars.filter((c) => c.oncoming).map((c) => ({ s: c.s, speed: c.car.speed, blocked: c.blocked }));
  }

  /** 2.1: כשמתקרבים (60 מ' לפני מעבר החצייה) — הולך הרגל מתחיל ללכת אליו מהמדרכה */
  private updateCrossing(player: { x: number; z: number }): void {
    const c = this.crossing;
    if (!c || this.scriptedPed) return;
    const ix = this.net.junctions.get(`${c.i},${c.j}`);
    if (!ix) return;
    const a = ix.toApproach(c.approach, player.x, player.z);
    const toWalk = a.u - (ix.half + 2);
    if (Math.abs(a.x) > this.net.halfWidth + 2 || toWalk > 60 || toWalk < 25) return;
    const ped = ix.pedestrianAt(c.approach);
    if (!ped) return;
    ped.script(6, 1);
    this.scriptedPed = ped;
  }

  /** 2.2: מהבהבים של הרכב החונה + הרכבים שמגיעים ממול */
  private updateObstacle(dt: number, player: { x: number; z: number }): void {
    const o = this.obstacle;
    if (!o) return;
    const on = this.blink % 0.8 < 0.4;
    o.model.setBlinkers(true, true, on);
    const v = DIR_VEC[o.d];
    const rel = (x: number, z: number) => (x - o.i * BLOCK) * v.x + (z - o.j * BLOCK) * v.z;
    const r = rightOf(o.d);
    const latOf = (x: number, z: number) => (x - o.i * BLOCK) * r.x + (z - o.j * BLOCK) * r.z;
    const pAlong = rel(player.x, player.z);
    if (!this.oncomingSpawned && pAlong > o.along - ONCOMING_SPAWN_AT && pAlong < o.along - 20 && Math.abs(latOf(player.x, player.z)) < 6) {
      this.oncomingSpawned = true;
      // שני רכבים ממול, בנתיב הנגדי
      for (const [k, color] of [[0, 0x2e86c1], [1, 0xc0392b]] as const) this.spawnOncoming(o, o.along + ONCOMING_START + k * 30, color);
    }
    const hw = this.net.halfWidth;
    for (const c of [...this.oncoming]) {
      // נעצר אם השחקן חוסם את הנתיב שלו (קרוב לפניו)
      const gap = c.along - pAlong;
      const pLat = latOf(player.x, player.z);
      const blocked = gap > 0 && gap < 13 && pLat < 0.6;
      const ahead = this.oncoming.find((other) => other !== c && other.along < c.along && c.along - other.along < 10);
      const target = blocked || ahead ? 0 : ONCOMING_SPEED;
      c.car.speed += Math.sign(target - c.car.speed) * Math.min(Math.abs(target - c.car.speed), (target < c.car.speed ? 8 : 2.5) * dt);
      c.along -= c.car.speed * dt;
      const pos = this.blockPoint(o.i, o.j, o.d, c.along, -hw / 2);
      c.car.x = pos.x;
      c.car.z = pos.z;
      c.model.root.position.set(pos.x, 0, pos.z);
      c.model.rollWheels(c.car.speed * dt);
      c.model.setBrakeLights(c.car.speed < ONCOMING_SPEED - 0.5);
      if (c.along < 14) {
        c.model.root.removeFromParent();
        c.model.dispose();
        this.oncoming.splice(this.oncoming.indexOf(c), 1);
      }
    }
  }

  private spawnOncoming(o: ObstacleSpot, along: number, color: number): void {
    const spec = VEHICLES.hatchback;
    const model = this.track(new CarModel(spec, color));
    const yaw = yawOf(turnDir(o.d, 'uturn'));
    model.root.rotation.y = yaw;
    this.root.add(model.root);
    const pos = this.blockPoint(o.i, o.j, o.d, along, -this.net.halfWidth / 2);
    model.root.position.set(pos.x, 0, pos.z);
    this.oncoming.push({ model, along, car: { x: pos.x, z: pos.z, yaw, length: spec.length, width: spec.width, speed: ONCOMING_SPEED } });
  }

  // ───────── שאלות ─────────

  /** כל הרכבים של התסריטים (חונה + נגדיים) */
  cars(): HazardCar[] {
    return [
      ...(this.obstacle ? [this.obstacle.car] : []),
      ...this.oncoming.map((c) => c.car),
      ...this.junctionCars.map((c) => c.car),
      ...(this.ambulance ? [this.ambulance.car] : []),
    ];
  }

  oncomingCars(): HazardCar[] {
    return this.oncoming.map((c) => c.car);
  }

  /** קופסאות התנגשות (מחסומים, ערימת עפר, רכב עבודה) */
  obstacleBoxes(): Box[] {
    return this.boxes;
  }

  // ───────── בנייה ─────────

  /** מחסום לרוחב הכביש, along מטרים מצומת (i, j) בכיוון d, פונה אל מי שמגיע מהצומת */
  private barrierAt(i: number, j: number, d: Dir, along: number): void {
    const hw = this.net.halfWidth;
    const g = new THREE.Group();
    const p = this.blockPoint(i, j, d, along, 0);
    g.position.set(p.x, 0, p.z);
    g.rotation.y = yawOf(d); // +Z של הקבוצה = לכיוון הצומת
    const tex = Textures.barrier();
    const mat = this.track(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }));
    const board = new THREE.Mesh(this.track(new THREE.BoxGeometry(hw * 2, 0.32, 0.08)), mat);
    board.position.y = 0.95;
    const legMat = this.track(new THREE.MeshStandardMaterial({ color: 0xeeeeee }));
    for (const x of [-hw + 0.3, 0, hw - 0.3]) {
      const leg = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.1, 1.1, 0.5)), legMat);
      leg.position.set(x, 0.55, 0);
      g.add(leg);
    }
    // פנס מהבהב צהוב על המחסום
    const lampMat = this.track(new THREE.MeshStandardMaterial({ color: 0xffb020, emissive: 0xff9900, emissiveIntensity: 1.5 }));
    for (const x of [-hw + 0.5, hw - 0.5]) {
      const lamp = new THREE.Mesh(this.track(new THREE.SphereGeometry(0.12, 8, 6)), lampMat);
      lamp.position.set(x, 1.22, 0);
      g.add(lamp);
    }
    g.add(board);
    // תמרור 401 באמצע, מעל המחסום
    g.add(this.plate(Textures.closedRoadSign(), 0.8, 0, 0.12, 1.85));
    this.root.add(g);
    this.boxes.push(d % 2 === 0 ? { x: p.x, z: p.z, halfW: hw, halfL: 0.35 } : { x: p.x, z: p.z, halfW: 0.35, halfL: hw });
    for (const lat of [-hw + 1, -hw / 3, hw / 3, hw - 1]) {
      const q = this.blockPoint(i, j, d, along - 2.5, lat);
      this.cone(q.x, q.z);
    }
  }

  private cone(x: number, z: number): void {
    const m = new THREE.Mesh(this.coneGeo, this.coneMat);
    m.position.set(x, 0.36, z);
    this.root.add(m);
  }

  private _coneGeo: THREE.ConeGeometry | null = null;
  private _coneMat: THREE.MeshStandardMaterial | null = null;
  private get coneGeo(): THREE.ConeGeometry {
    return (this._coneGeo ??= this.track(new THREE.ConeGeometry(0.24, 0.72, 10)));
  }
  private get coneMat(): THREE.MeshStandardMaterial {
    return (this._coneMat ??= this.track(new THREE.MeshStandardMaterial({ color: 0xff6a00, roughness: 0.6 })));
  }

  /** עמוד עם כמה תמרורים זה מעל זה, פונים אל נהג שנוסע ב-yaw */
  private plates(x: number, z: number, yaw: number, texs: THREE.Texture[], width = 0.85): void {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = yaw;
    const top = 2.3 + (texs.length - 1) * 0.95;
    const pole = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.06, 0.06, top + 0.4, 6)), this.track(new THREE.MeshStandardMaterial({ color: 0x30343b })));
    pole.position.y = (top + 0.4) / 2;
    g.add(pole);
    texs.forEach((t, k) => g.add(this.plate(t, width, 0, 0.07, top - k * 0.95)));
    this.root.add(g);
  }

  /** לוחית אחת (פונה אל +Z של ההורה), עם גב אפור */
  private plate(tex: THREE.Texture, size: number, x: number, z: number, y: number): THREE.Group {
    const g = new THREE.Group();
    const h = tex.image && tex.image.width ? (size * tex.image.height) / tex.image.width : size;
    const front = new THREE.Mesh(this.track(new THREE.PlaneGeometry(size, h)), this.track(new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.5 })));
    front.position.set(x, y, z);
    const back = new THREE.Mesh(this.track(new THREE.PlaneGeometry(size, h)), this.track(new THREE.MeshStandardMaterial({ color: 0x8a9099 })));
    back.position.set(x, y, z - 0.02);
    back.rotation.y = Math.PI;
    g.add(front, back);
    return g;
  }

  private track<T extends { dispose(): void }>(item: T): T {
    this.disposables.push(item);
    if (item instanceof CarModel) this.models.push(item);
    return item;
  }

  /** מוחק את כל מה שהתסריט הוסיף (בסוף עבודה) */
  clear(): void {
    for (const m of this.models) m.root.removeFromParent();
    this.disposables.forEach((d) => d.dispose());
    this.disposables = [];
    this.models = [];
    this._coneGeo = null;
    this._coneMat = null;
    this.root.clear();
    this.boxes = [];
    this.crossing = null;
    this.scriptedPed = null;
    this.obstacle = null;
    this.oncoming = [];
    this.oncomingSpawned = false;
    this.closure = null;
    this.closedTest = null;
    this.pickup = null;
    this.busy = null;
    this.junctionCars = [];
    this.ambulance = null;
    this.net.clearDashed();
  }

  dispose(): void {
    this.clear();
    this.root.removeFromParent();
  }
}
