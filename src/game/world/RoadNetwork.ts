import * as THREE from 'three';
import type { RouteKind, TrafficDensity } from '../../types';
import { Intersection, RING, junctionSize, onRoundedCorner, type Axis, type JunctionKind } from './Intersection';
import { CityPlan } from './CityPlan';
import { GasStation } from './GasStation';
import type { RoadZones } from './Road';
import { RoadPath } from './RoadPath';
import { Street } from './Street';
import type { TrafficCar, TrafficJunction } from './Traffic';

/** המרחק בין צמתים ברשת העירונית (אורך "בלוק") */
export const BLOCK = 170;
/** עד איזה מרחק מהשחקן מחזיקים רחובות וצמתים "חיים" */
const KEEP = 230;

/** בדרך בין-עירונית: תחנה ראשונה 500 מ' מההתחלה ואז כל 1600 מ' */
const STATION_FIRST = -500;
const STATION_EVERY = 1600;

/** תחנת דלק + הרחוב שלה + מיקום השחקן ביחס אליה */
export interface StationHit {
  station: GasStation;
  street: Street;
  lat: number;
  z: number;
}

/** רכב תנועה + הרחוב שלו (כדי לחשב את מיקומו בעולם) */
export interface CarOnStreet {
  car: TrafficCar;
  street: Street;
}

/**
 * RoadNetwork — "מפת הדרכים" של הנסיעה.
 *
 * בעיר: רשת של רחובות — רחובות צפון-דרום ב- x = 170·i ורחובות מזרח-מערב
 * ב- z = 170·j. בכל מפגש יש צומת: מרומזר או כיכר (נקבע לפי המיקום,
 * כך שאותו צומת תמיד יהיה מאותו סוג). אפשר לפנות בכל צומת לכל כיוון.
 * רק הרחובות והצמתים הקרובים לשחקן קיימים בזיכרון — השאר נבנים כשמתקרבים.
 *
 * בשכונה (route = 'neighborhood'): רחובות צרים, חלקם חד-סטריים, תמרורי "עצור",
 * ובלי תנועה והולכי רגל — מקום שקט ללמוד בו תמרורים (ראה CityPlan).
 *
 * בדרך מהירה / הררית: רחוב אחד ארוך בלי צמתים.
 */
export class RoadNetwork {
  readonly path: RoadPath;
  readonly isGrid: boolean;
  readonly streets = new Map<string, Street>();
  readonly junctions = new Map<string, Intersection>();
  /** הרחוב שהשחקן נוסע בו עכשיו (null = מחוץ לכביש) */
  current: Street | null = null;
  /** תוכנית העיר: שמות רחובות, חד-סטרי, סוג כל צומת */
  readonly plan: CityPlan;
  /** שכונה שקטה: בלי רכבים ובלי הולכי רגל */
  readonly quiet: boolean;
  /** שכונה "סואנת" (שלב 2): הולכי רגל ומכוניות חונות, בלי זרם תנועה */
  readonly busyNeighborhood: boolean;
  private trafficSpan: number;
  /** קטעים עם קו הפרדה מקווקו (ליד מכשול), לפי רחוב: [zמ, zעד] בקואורדינטות הרחוב */
  private dashed = new Map<string, [number, number][]>();

  constructor(
    private scene: THREE.Scene,
    route: RouteKind,
    private night: boolean,
    private density: TrafficDensity,
    opts: { quiet?: boolean; exam?: boolean } = {},
  ) {
    this.path = new RoadPath(route);
    this.plan = new CityPlan(route, { exam: opts.exam });
    this.quiet = this.plan.isNeighborhood && opts.quiet === true;
    this.busyNeighborhood = this.plan.isNeighborhood && !this.quiet;
    this.isGrid = this.path.config.hasIntersections;
    this.trafficSpan = this.isGrid ? 440 : 520;
  }

  /** האם יש תחנת דלק ברחוב צפון-דרום i, בבלוק שבין הצומת k-1 לצומת k */
  hasCityStation(i: number, k: number): boolean {
    return this.plan.hasStation(i, k);
  }

  /** מרכז תחנת הדלק הקרובה ל-z ברחוב (או null) */
  private stationNear(axis: Axis | null, n: number, z: number): number | null {
    if (!axis) {
      const k = Math.max(0, Math.round((STATION_FIRST - z) / STATION_EVERY));
      return STATION_FIRST - k * STATION_EVERY;
    }
    if (axis !== 'ns') return null;
    const k = Math.round(z / BLOCK + 0.5);
    return this.hasCityStation(n, k) ? (k - 0.5) * BLOCK : null;
  }

  /** תחנות הדלק בדרך הבין-עירונית בין zMin ל-zMax (למפה ולמשימות) */
  intercityStations(zMin: number, zMax: number): number[] {
    const out: number[] = [];
    for (let k = 0; ; k++) {
      const zc = STATION_FIRST - k * STATION_EVERY;
      if (zc < zMin) break;
      if (zc <= zMax) out.push(zc);
    }
    return out;
  }

  /** כל מרכזי התחנות ברחוב בטווח z ± range */
  private stationsInRange(axis: Axis | null, n: number, z: number, range: number): number[] {
    const out: number[] = [];
    const step = (axis ? BLOCK : STATION_EVERY) / 2;
    for (let t = z - range; t <= z + range + step; t += step) {
      const c = this.stationNear(axis, n, t);
      if (c !== null && Math.abs(c - z) <= range && !out.includes(c)) out.push(c);
    }
    return out;
  }

  /** סוג הצומת במפגש (i, j) — קבוע לכל מיקום */
  kindAt(i: number, j: number): JunctionKind {
    return this.plan.control(i, j);
  }

  get halfWidth(): number {
    return this.path.halfWidth;
  }

  // ───────── עדכון כל פריים ─────────

  update(dt: number, player: { x: number; z: number; yaw: number; speed: number; length: number; width: number }): void {
    this.ensureAround(player.x, player.z);
    this.current = this.streetFor(player.x, player.z, player.yaw);
    this.playerAt = { x: player.x, z: player.z };

    for (const ix of this.junctions.values()) {
      ix.sirenNear = this.sirens.length > 0 && this.sirenApproaching(ix);
      ix.update(dt);
    }
    const ringHold = this.computeRingHolds(player.x, player.z);

    for (const street of this.streets.values()) {
      const view = street.playerView(player.x, player.z, player.yaw, player.speed, player);
      street.syncStations(this.stationsInRange(street.axis, this.streetIndex(street) ?? 0, view.z, 650));
      const sirens = this.sirens.map((s) => {
        const v = street.playerView(s.x, s.z, s.yaw, 1);
        return { z: v.z, dir: v.dir, lateral: v.lateral };
      });
      const blockers = this.blockers.map((b) => {
        const v = street.playerView(b.x, b.z, b.yaw, b.speed, b);
        return { z: v.z, lateral: v.lateral, halfAlong: v.halfAlong, halfAcross: v.halfAcross, speed: v.speed };
      });
      street.update(dt, view, this.junctionsAlong(street, view.z, ringHold), street === this.current, sirens, blockers);
    }
  }

  /** בונה רחובות וצמתים שהתקרבנו אליהם ומוחק את אלה שהתרחקנו מהם */
  private ensureAround(x: number, z: number): void {
    if (!this.isGrid) {
      if (!this.streets.has('main')) {
        const zones: RoadZones = { junctionNear: () => null, buildingMargin: 0, stationNear: (z) => this.stationNear(null, 0, z) };
        const s = new Street('main', null, this.path, 0, 0, 0, this.scene, this.night, zones, 0);
        if (!this.plan.isNeighborhood) s.enableTraffic(this.density, z, 1, this.trafficSpan, true);
        this.streets.set('main', s);
      }
      return;
    }

    const wanted = new Set<string>();
    const iFrom = Math.ceil((x - KEEP) / BLOCK), iTo = Math.floor((x + KEEP) / BLOCK);
    const jFrom = Math.ceil((z - KEEP) / BLOCK), jTo = Math.floor((z + KEEP) / BLOCK);
    for (let i = iFrom; i <= iTo; i++) wanted.add(this.ensureStreet('ns', i, x, z));
    for (let j = jFrom; j <= jTo; j++) wanted.add(this.ensureStreet('ew', j, x, z));
    for (const [id, s] of this.streets) {
      if (!wanted.has(id)) {
        s.dispose();
        this.streets.delete(id);
      }
    }

    const wantedJ = new Set<string>();
    for (let i = iFrom; i <= iTo; i++) {
      for (let j = jFrom; j <= jTo; j++) {
        const key = `${i},${j}`;
        wantedJ.add(key);
        if (!this.junctions.has(key)) {
          this.junctions.set(
            key,
            new Intersection(i, j, this.kindAt(i, j), i * BLOCK, j * BLOCK, this.path.halfWidth, this.scene, {
              approaches: this.plan.approaches(i, j),
              names: { ns: CityPlan.streetName('ns', i), ew: CityPlan.streetName('ew', j) },
              quiet: this.quiet,
            }),
          );
        }
      }
    }
    for (const [key, ix] of this.junctions) {
      if (!wantedJ.has(key)) {
        ix.dispose();
        this.junctions.delete(key);
      }
    }
  }

  private ensureStreet(axis: Axis, n: number, px: number, pz: number): string {
    const id = `${axis}:${n}`;
    if (this.streets.has(id)) return id;
    // רחוב צפון-דרום: מסגרת בלי סיבוב, ב- x = 170n.
    // רחוב מזרח-מערב: מסובב ב- -90° ("קדימה" = מזרחה), ב- z = 170n. אצלו z מקומי = -x בעולם.
    const s =
      axis === 'ns'
        ? new Street(id, axis, this.path, n * BLOCK, 0, 0, this.scene, this.night, this.zonesFor(axis, n), n * 31 + 7)
        : new Street(id, axis, this.path, 0, n * BLOCK, -Math.PI / 2, this.scene, this.night, this.zonesFor(axis, n), n * 57 + 3);
    // הרחוב שהשחקן נמצא בו מקבל את צפיפות התנועה שנבחרה, שאר הרחובות קצת פחות
    const mine = axis === 'ns' ? Math.abs(px - n * BLOCK) < BLOCK / 2 : Math.abs(pz - n * BLOCK) < BLOCK / 2;
    const density: TrafficDensity = mine ? this.density : this.density === 'heavy' ? 'normal' : 'light';
    const view = s.toLocal(px, pz);
    if (!this.plan.isNeighborhood) s.enableTraffic(density, view.z, 1, this.trafficSpan, mine, this.oneWaySign(axis, n));
    this.streets.set(id, s);
    return id;
  }

  /** איפה הצמתים לאורך רחוב (בקואורדינטות שלו) — בשביל הכביש: בלי מדרכות וקווים שם */
  private zonesFor(axis: Axis, n: number): RoadZones {
    const hw = this.path.halfWidth;
    return {
      junctionNear: (z: number) => {
        const k = Math.round(z / BLOCK);
        const kind = axis === 'ns' ? this.kindAt(n, k) : this.kindAt(-k, n);
        return { z: k * BLOCK, ...junctionSize(kind, hw) };
      },
      oneWay: this.oneWaySign(axis, n),
      // בניינים בפינות שייכים לרחובות צפון-דרום; רחובות מזרח-מערב משאירים להם מקום
      buildingMargin: axis === 'ns' ? 0 : 34,
      stationNear: (z: number) => this.stationNear(axis, n, z),
      dashedCenter: (z: number) => (this.dashed.get(`${axis}:${n}`) ?? []).some(([a, b]) => z >= a && z <= b),
      parkedCars: this.busyNeighborhood,
      keepClear: (z: number) => axis === 'ns' && this.bayStreet === n && this.bays.some((b) => z > b.z0 - 9 && z < b.z1 + 9),
    };
  }

  /** קו הפרדה מקווקו ברחוב (axis, n) בין שתי נקודות בעולם (לאורך הרחוב) — ליד מכשול */
  setDashed(axis: Axis, n: number, fromWorld: number, toWorld: number): void {
    // ברחוב צפון-דרום z מקומי = z בעולם; במזרח-מערב z מקומי = -x בעולם
    const a = axis === 'ns' ? fromWorld : -fromWorld, b = axis === 'ns' ? toWorld : -toWorld;
    const id = `${axis}:${n}`;
    const list = this.dashed.get(id) ?? [];
    list.push([Math.min(a, b), Math.max(a, b)]);
    this.dashed.set(id, list);
    this.streets.get(id)?.road.invalidate(Math.min(a, b) - 30, Math.max(a, b) + 30);
  }

  /** האם קו ההפרדה מקווקו בנקודה z (בקואורדינטות הרחוב) */
  dashedAt(street: Street, z: number): boolean {
    return (this.dashed.get(street.id) ?? []).some(([a, b]) => z >= a && z <= b);
  }

  /** מוחק את כל הקטעים המקווקווים (בסוף משימה) */
  clearDashed(): void {
    for (const [id, list] of this.dashed) {
      for (const [a, b] of list) this.streets.get(id)?.road.invalidate(a - 30, b + 30);
    }
    this.dashed.clear();
  }

  /** רחוב חד-סטרי במסגרת של הרחוב: 1 = רק "קדימה" (צפונה / מזרחה), -1 = רק "אחורה" */
  private oneWaySign(axis: Axis, n: number): 1 | -1 | undefined {
    const ow = this.plan.oneWay(axis, n);
    if (ow === null) return undefined;
    return ow === 0 || ow === 1 ? 1 : -1;
  }

  /** האם הרחוב חד-סטרי, ובאיזה כיוון מותר (בכיוון "קדימה" של הרחוב = 1) */
  oneWayOf(street: Street): 1 | -1 | undefined {
    const n = this.streetIndex(street);
    return street.axis && n !== null ? this.oneWaySign(street.axis, n) : undefined;
  }

  /** שם הרחוב (או null בכביש בין-עירוני) */
  nameOf(street: Street): string | null {
    const n = this.streetIndex(street);
    return street.axis && n !== null ? CityPlan.streetName(street.axis, n) : null;
  }

  // ───────── צמתים מנקודת המבט של רחוב ─────────

  /** הצומת שבמפגש של רחוב עם המקום z לאורכו */
  junctionOn(street: Street, k: number): Intersection | undefined {
    const n = this.streetIndex(street);
    if (n === null) return undefined;
    return street.axis === 'ns' ? this.junctions.get(`${n},${k}`) : this.junctions.get(`${-k},${n}`);
  }

  /** z מקומי (לאורך הרחוב) של מרכז הצומת */
  junctionLocalZ(street: Street, ix: Intersection): number {
    return street.axis === 'ns' ? ix.z : -ix.x;
  }

  streetIndex(street: Street): number | null {
    if (!street.axis) return null;
    return Math.round((street.axis === 'ns' ? street.originX : street.originZ) / BLOCK);
  }

  /**
   * רכבי חירום עם סירנה דולקת (בעולם) — מתעדכן מבחוץ בכל פריים.
   * התנועה לפניהם נצמדת ימינה, וברחובות החוצים עוצרים לפני הצומת שהם מתקרבים אליו.
   */
  sirens: { x: number; z: number; yaw: number }[] = [];
  /** מכשולים של אירועי הדרך (רכב תקוע, רכב שבולם) — רכבי התנועה עוצרים מאחוריהם */
  blockers: { x: number; z: number; yaw: number; speed: number; length: number; width: number }[] = [];

  /** רכב חירום מתקרב לצומת (עד 70 מ' לפניו) או בתוכו */
  private sirenApproaching(ix: Intersection): boolean {
    return this.sirens.some((s) => {
      const fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw);
      const dx = s.x - ix.x, dz = s.z - ix.z;
      const toward = -(dx * fx + dz * fz);
      return toward > -ix.half - 4 && toward < 70 && Math.abs(dx * fz - dz * fx) < 12;
    });
  }

  /** האם רכב חירום מתקרב לצומת (עד 45 מ' לפניו) או בתוכו — אז הרחוב החוצה ממתין */
  private sirenHolds(ix: Intersection, axis: Axis): boolean {
    for (const s of this.sirens) {
      const dx = s.x - ix.x, dz = s.z - ix.z;
      const fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw);
      const sAxis: Axis = Math.abs(fz) > Math.abs(fx) ? 'ns' : 'ew';
      if (sAxis === axis) continue; // באותו ציר — לא חוסמים (הם לפניו או מאחוריו)
      const toward = -(dx * fx + dz * fz); // כמה מטרים לפני מרכז הצומת
      const side = Math.abs(dx * fz - dz * fx);
      if (toward > -ix.half - 4 && toward < 45 && side < 12) return true;
    }
    return false;
  }

  /** מפרצי חנייה (טסט) — נחשבים "על הכביש" */
  bays: { x0: number; x1: number; z0: number; z1: number }[] = [];
  /** הרחוב (צפון-דרום) שבו המפרצים */
  private bayStreet: number | null = null;

  /** מפרצי חנייה (טסט) ברחוב צפון-דרום n — העצים והפנסים שם יוסרו */
  setBays(bays: { x0: number; x1: number; z0: number; z1: number }[], n: number | null): void {
    const old = this.bays;
    this.bays = bays;
    this.bayStreet = n;
    for (const b of [...old, ...bays]) for (const st of this.streets.values()) if (st.axis === 'ns') st.road.invalidate(b.z0 - 30, b.z1 + 30);
  }

  /** מיקום השחקן בעולם (מהפריים האחרון) */
  private playerAt = { x: 0, z: 0 };

  /**
   * צומת "עצור" (אזור הטסט): רכב ברחוב המשני מחכה בקו העצירה כל עוד
   * ברחוב הראשי יש רכב קרוב לצומת (עד 40 מ'), או שהשחקן בתוך הצומת.
   */
  private stopHolds(ix: Intersection, axis: Axis, _playerZ: number, _street: Street): boolean {
    if (ix.kind !== 'stop' || this.plan.stopAxis(ix.i, ix.j) !== axis) return false;
    if (Math.hypot(this.playerAt.x - ix.x, this.playerAt.z - ix.z) < ix.half + 4) return true;
    const main: Axis = axis === 'ns' ? 'ew' : 'ns';
    for (const street of this.streets.values()) {
      if (street.axis !== main || !street.traffic) continue;
      const across = main === 'ns' ? Math.abs(street.originX - ix.x) : Math.abs(street.originZ - ix.z);
      if (across > 1) continue;
      const jz = this.junctionLocalZ(street, ix);
      if (street.traffic.cars.some((c) => Math.abs(c.z - jz) < 40)) return true;
    }
    return false;
  }

  /**
   * רכבים ברחוב הראשי שמתקרבים לצומת: כמה שניות עד שיגיעו למרכזו (לבדיקת "זכות קדימה" בצומת עצור)
   */
  crossTrafficEta(ix: Intersection, mainAxis: Axis): { eta: number; dist: number }[] {
    const out: { eta: number; dist: number }[] = [];
    for (const street of this.streets.values()) {
      if (street.axis !== mainAxis || !street.traffic) continue;
      const across = mainAxis === 'ns' ? Math.abs(street.originX - ix.x) : Math.abs(street.originZ - ix.z);
      if (across > 1) continue;
      const jz = this.junctionLocalZ(street, ix);
      for (const c of street.traffic.cars) {
        const dist = (c.z - jz) * c.direction; // חיובי = לפני הצומת (מתקרב)
        if (dist < -ix.half || dist > 80) continue;
        out.push({ dist, eta: dist <= 0 ? 0 : dist / Math.max(0.5, c.speed) });
      }
    }
    return out;
  }

  private junctionsAlong(street: Street, playerZ: number, ringHold: Map<Intersection, Set<Axis>>): TrafficJunction[] {
    if (!street.axis) return [];
    const out: TrafficJunction[] = [];
    const kFrom = Math.ceil((playerZ - 300) / BLOCK), kTo = Math.floor((playerZ + 300) / BLOCK);
    for (let k = kFrom; k <= kTo; k++) {
      const ix = this.junctionOn(street, k);
      if (!ix) continue;
      out.push({
        z: k * BLOCK,
        kind: ix.kind,
        half: ix.half,
        phase: ix.phaseFor(street.axis),
        hold: ix.pedestriansOnRoad(street.axis) || !!ringHold.get(ix)?.has(street.axis) || (this.sirens.length > 0 && this.sirenHolds(ix, street.axis)) || this.stopHolds(ix, street.axis, playerZ, street),
      });
    }
    return out;
  }

  /**
   * "מי צריך לחכות בכניסה לכיכר": אם יש בתוך הכיכר רכב מהציר השני
   * (או השחקן) — הרכבים בכניסות מחכים. זה "תן זכות קדימה לרכב שבכיכר".
   */
  private computeRingHolds(px: number, pz: number): Map<Intersection, Set<Axis>> {
    const holds = new Map<Intersection, Set<Axis>>();
    for (const ix of this.junctions.values()) {
      if (ix.kind !== 'roundabout') continue;
      const set = new Set<Axis>();
      if (Math.hypot(px - ix.x, pz - ix.z) < RING.outer + 1) {
        set.add('ns');
        set.add('ew');
      }
      for (const street of this.streets.values()) {
        if (!street.traffic || !street.axis) continue;
        const jz = this.junctionLocalZ(street, ix);
        const other: Axis = street.axis === 'ns' ? 'ew' : 'ns';
        if (set.has(other)) continue;
        // הרחוב צריך לעבור דרך הצומת הזה
        const across = street.axis === 'ns' ? Math.abs(street.originX - ix.x) : Math.abs(street.originZ - ix.z);
        if (across > 1) continue;
        if (street.traffic.cars.some((c) => Math.abs(c.z - jz) < RING.outer - 1)) set.add(other);
      }
      holds.set(ix, set);
    }
    return holds;
  }

  // ───────── שאלות של "הבוחן" ─────────

  /** באיזה רחוב נמצאת נקודה (בצומת — הרחוב שבכיוון הנסיעה) */
  streetFor(x: number, z: number, yaw: number): Street | null {
    if (!this.isGrid) return this.streets.get('main') ?? null;
    const reach = this.path.halfWidth + 3;
    const i = Math.round(x / BLOCK), j = Math.round(z / BLOCK);
    const ns = Math.abs(x - i * BLOCK) <= reach ? this.streets.get(`ns:${i}`) : undefined;
    const ew = Math.abs(z - j * BLOCK) <= reach ? this.streets.get(`ew:${j}`) : undefined;
    if (ns && ew) return Math.abs(Math.cos(yaw)) >= Math.abs(Math.sin(yaw)) ? ns : ew;
    return ns ?? ew ?? null;
  }

  /** הצומת שהנקודה נמצאת על המשטח שלו (או null) */
  junctionContaining(x: number, z: number): Intersection | null {
    if (!this.isGrid) return null;
    const ix = this.junctions.get(`${Math.round(x / BLOCK)},${Math.round(z / BLOCK)}`);
    return ix && ix.containsPoint(x, z) ? ix : null;
  }

  /** הצומת הקרוב ביותר לנקודה */
  nearestJunction(x: number, z: number): Intersection | null {
    if (!this.isGrid) return null;
    return this.junctions.get(`${Math.round(x / BLOCK)},${Math.round(z / BLOCK)}`) ?? null;
  }

  /** תחנת הדלק שהנקודה נמצאת על המשטח שלה (או null) */
  stationAt(x: number, z: number): StationHit | null {
    for (const street of this.streets.values()) {
      if (street.stations.size === 0) continue;
      const l = street.toLocal(x, z);
      const lat = this.path.lateralOffset(l.x, l.z);
      for (const station of street.stations.values()) {
        if (station.contains(lat, l.z)) return { station, street, lat, z: l.z };
      }
    }
    return null;
  }

  /** תחנת הדלק הבאה בכיוון הנסיעה ברחוב (בצד ימין שלנו), והמרחק לכניסה אליה */
  stationAhead(street: Street, z: number, dir: 1 | -1): { zc: number; distanceM: number } | null {
    if (dir < 0) return null; // התחנות בצד ימין רק למי שנוסע "קדימה" ברחוב
    let best: { zc: number; distanceM: number } | null = null;
    for (const zc of street.stations.keys()) {
      const d = z - (zc + GasStation.APRON);
      if (d > -GasStation.APRON - GasStation.HALF_LENGTH && (!best || d < best.distanceM)) best = { zc, distanceM: Math.max(0, d) };
    }
    return best;
  }

  /** האם הנקודה על הכביש (כולל שוליים סלולים ותחנת דלק; לא מדרכה / אי תנועה) */
  isOnRoad(x: number, z: number): boolean {
    const hw = this.path.halfWidth + 0.3;
    if (this.stationAt(x, z)) return true;
    if (this.bays.some((b) => x >= b.x0 && x <= b.x1 + 0.3 && z >= b.z0 && z <= b.z1)) return true;
    if (!this.isGrid) {
      const s = this.streets.get('main');
      if (!s) return true;
      const l = s.toLocal(x, z);
      return Math.abs(this.path.lateralOffset(l.x, l.z)) <= this.path.edgeWidth + 0.3;
    }
    const i = Math.round(x / BLOCK), j = Math.round(z / BLOCK);
    const dx = x - i * BLOCK, dz = z - j * BLOCK;
    if (this.kindAt(i, j) === 'roundabout') {
      const d = Math.hypot(dx, dz);
      if (d < RING.island) return false;
      if (d <= RING.outer + 0.3) return true;
    } else if (onRoundedCorner(dx, dz, this.path.halfWidth)) {
      return true;
    }
    return Math.abs(dx) <= hw || Math.abs(dz) <= hw;
  }

  /** כל רכבי התנועה בכל הרחובות */
  allCars(): CarOnStreet[] {
    const out: CarOnStreet[] = [];
    for (const street of this.streets.values()) {
      for (const car of street.traffic?.cars ?? []) out.push({ car, street });
    }
    return out;
  }

  /** מיקום וכיוון של רכב תנועה בעולם */
  carWorld({ car, street }: CarOnStreet): { x: number; z: number; yaw: number } {
    const pos = car.model.root.position;
    const w = street.toWorld(pos.x, pos.z);
    return { x: w.x, z: w.z, yaw: car.model.root.rotation.y + street.heading };
  }

  dispose(): void {
    this.streets.forEach((s) => s.dispose());
    this.streets.clear();
    this.junctions.forEach((ix) => ix.dispose());
    this.junctions.clear();
    this.current = null;
  }
}
