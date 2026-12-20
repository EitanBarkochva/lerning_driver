import * as THREE from 'three';
import { broadTree } from '../render/Trees';
import { Materials } from '../render/Materials';
import { worldUV } from '../render/Shapes';
import type { LightPhase } from '../../types';
import { Textures } from './Textures';
import { TrafficLight } from './TrafficLight';

export type JunctionKind = 'lights' | 'roundabout' | 'stop';
/** ציר של רחוב: צפון-דרום (לאורך Z) או מזרח-מערב (לאורך X) */
export type Axis = 'ns' | 'ew';

/** מידות מעגל התנועה (מטרים) */
export const RING = {
  outer: 16, // רדיוס חיצוני של הכביש המעגלי
  island: 7, // רדיוס האי שבמרכז
  middle: 11.5, // המסלול שרכבים נוסעים בו בתוך הכיכר
};

/** רדיוס העיגול של פינות הצומת המרומזר (כדי שאפשר יהיה לפנות בנוחות) */
export const CORNER_RADIUS = 4.5;

/**
 * האם נקודה (יחסית למרכז צומת מרומזר) נמצאת על האספלט של הפינה המעוגלת.
 * ax, az = כמה מטרים מעבר לשפת הכביש בכל ציר.
 */
export function onRoundedCorner(dx: number, dz: number, hw: number): boolean {
  const ax = Math.abs(dx) - hw, az = Math.abs(dz) - hw;
  const r = CORNER_RADIUS;
  if (ax <= 0 || az <= 0 || ax >= r || az >= r) return false;
  return Math.hypot(r - ax, r - az) > r;
}

/**
 * מידות צומת לפי סוג — כמה מקום הצומת תופס לאורך כל רחוב:
 *   half — מהמרכז ועד שהכביש הרגיל מתחיל (ריבוע הצומת / שפת המעגל)
 *   zone — כולל מעבר החצייה וקו העצירה (שם אין מדרכה ואין קווי נתיב)
 */
export function junctionSize(kind: JunctionKind, roadHalfWidth: number) {
  const half = kind !== 'roundabout' ? roadHalfWidth : Math.sqrt(RING.outer ** 2 - roadHalfWidth ** 2);
  return { half, zone: half + 4.8 };
}

/**
 * ארבע ה"כניסות" לצומת. כל כניסה מתוארת מנקודת המבט של נהג שמגיע אליה:
 *   0 = מגיע מדרום (נוסע צפונה), 1 = ממזרח, 2 = מצפון, 3 = ממערב.
 * כל כניסה מסובבת ב-90° מהקודמת, כך שאפשר לבנות את כולן באותו קוד.
 */
export const APPROACHES = [0, 1, 2, 3] as const;
export type ApproachIndex = (typeof APPROACHES)[number];
export const approachAxis = (a: ApproachIndex): Axis => (a % 2 === 0 ? 'ns' : 'ew');
const approachAngle = (a: ApproachIndex) => (a * Math.PI) / 2;

/** קואורדינטות "מבט הנהג" על כניסה: x = ימינה, u = כמה מטרים לפני מרכז הצומת */
export interface ApproachPoint {
  x: number;
  u: number;
}

/** מה יש בכניסה אחת לצומת (ראה CityPlan.approaches) */
export interface ApproachSpec {
  /** מותר להגיע מכאן אל הצומת */
  inbound: boolean;
  /** מותר לצאת מהצומת לרחוב הזה (false = תמרור "אין כניסה") */
  outbound: boolean;
  /** תמרור "עצור" וקו עצירה למי שמגיע */
  stop: boolean;
  /** תמרור "אין פנייה שמאלה/ימינה" למי שמגיע (אם יש) */
  ban?: 'left' | 'right' | null;
}

/** אפשרויות נוספות לצומת (בשכונה) */
export interface JunctionOptions {
  approaches?: ApproachSpec[];
  /** שמות הרחובות — לשלט בפינה */
  names?: { ns: string; ew: string };
  /** בלי הולכי רגל */
  quiet?: boolean;
}

const OPEN: ApproachSpec = { inbound: true, outbound: true, stop: false };

/**
 * Pedestrian — הולך רגל שחוצה במעבר חצייה כשמותר לו.
 * חי בתוך קבוצת ה"כניסה" שלו: הולך לאורך X (רוחב הכביש), ב-Z קבוע.
 */
export class Pedestrian {
  readonly mesh = new THREE.Group();
  /** מיקום לרוחב הכביש — מתחיל על המדרכה */
  x: number;
  /** רכב עומד ממש לפניו — מחכה (מתאפס בכל פריים) */
  hold = false;
  private dir: 1 | -1;
  private speed = 1.1 + Math.random() * 0.5;
  /** תסריט: כמה מטרים נשאר ללכת על המדרכה עד מעבר החצייה (0 = כבר שם) */
  private lead = 0;
  /** תסריט: חוצה ברגע שמגיע, בלי לחכות ל"גל" */
  private forced = false;
  /** אחרי חצייה "מתוסרטת" — נח קצת על המדרכה (לא חוצה שוב מיד מול הנהג שחיכה לו) */
  private rest = 0;
  private readonly baseZ: number;
  private walkPhase = Math.random() * 10;
  private legs: THREE.Mesh[] = [];
  private static readonly tmp = new THREE.Vector3();

  constructor(
    readonly approach: ApproachIndex,
    private sideX: number,
    z: number,
    startSide: 1 | -1,
  ) {
    this.dir = -startSide as 1 | -1;
    this.x = startSide * sideX;
    this.baseZ = z;

    // בגדים בצבעים יומיומיים (לא רוויים)
    const shirtColors = [0x8a3b32, 0x3d4f6b, 0x56624a, 0xb9a98a, 0x4a4148, 0xdedbd4, 0x2b2d31];
    const shirt = new THREE.MeshStandardMaterial({ color: shirtColors[Math.floor(Math.random() * shirtColors.length)] });
    const skin = new THREE.MeshStandardMaterial({ color: [0xc79b7c, 0x9c6e52, 0xe0b99c, 0x6e4a36][Math.floor(Math.random() * 4)], roughness: 0.7 });
    const pants = new THREE.MeshStandardMaterial({ color: 0x2c3442 });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.6, 4, 8), shirt);
    body.position.y = 1.15;
    body.castShadow = true;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), skin);
    head.position.y = 1.72;
    for (const s of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.75, 0.13), pants);
      leg.geometry.translate(0, -0.37, 0);
      leg.position.set(s * 0.1, 0.78, 0);
      this.legs.push(leg);
      this.mesh.add(leg);
    }
    this.mesh.add(body, head);
    this.mesh.position.set(this.x, 0.15, z);
  }

  /**
   * תסריט "מעבר החצייה": הולך הרגל מופיע על המדרכה בצד side, במרחק lead מ'
   * ממעבר החצייה, הולך אליו — וחוצה מיד כשהוא מגיע.
   */
  script(lead: number, side: 1 | -1): void {
    this.lead = lead;
    this.forced = true;
    this.x = side * this.sideX;
    this.dir = -side as 1 | -1;
    this.speed = 1.3;
  }

  /** הולך לכיוון מעבר החצייה (עוד לא חוצה) */
  get approaching(): boolean {
    return this.lead > 0;
  }

  /** האם הולך הרגל נמצא כרגע על הכביש */
  isOnRoad(roadHalfWidth: number): boolean {
    return Math.abs(this.x) < roadHalfWidth + 0.2;
  }

  /** מיקום בעולם (לבדיקת פגיעה ולמכ"ם) */
  worldPosition(): THREE.Vector3 {
    return this.mesh.getWorldPosition(Pedestrian.tmp);
  }

  update(dt: number, mayCross: boolean): void {
    if (this.lead > 0) {
      // הולך על המדרכה לכיוון מעבר החצייה (לכיוון הצומת = Z שלילי בקבוצה)
      this.lead = Math.max(0, this.lead - this.speed * dt);
      this.walkPhase += dt * 7;
      const sw = Math.sin(this.walkPhase) * 0.5;
      this.legs[0].rotation.x = sw;
      this.legs[1].rotation.x = -sw;
      this.mesh.position.set(this.x, 0.15, this.baseZ + this.lead);
      this.mesh.rotation.y = 0;
      return;
    }
    this.mesh.position.z = this.baseZ;
    this.rest = Math.max(0, this.rest - dt);
    const atCurb = Math.abs(this.x) >= this.sideX - 0.01;
    // מתחיל לחצות רק כשמותר; מי שכבר באמצע — ממשיך עד הסוף
    const go = this.forced || (mayCross && this.rest <= 0);
    const walking = !this.hold && (!atCurb || (go && Math.sign(this.x) !== this.dir));
    this.hold = false;
    if (walking) {
      this.x += this.dir * this.speed * dt;
      if (Math.abs(this.x) >= this.sideX) {
        this.x = Math.sign(this.x) * this.sideX;
        this.dir = -this.dir as 1 | -1; // בפעם הבאה יחצה חזרה
        if (this.forced) this.rest = 25;
        this.forced = false;
      }
      this.walkPhase += dt * 7;
    }
    const swing = walking ? Math.sin(this.walkPhase) * 0.5 : 0;
    this.legs[0].rotation.x = swing;
    this.legs[1].rotation.x = -swing;
    this.mesh.position.x = this.x;
    this.mesh.position.y = Math.abs(this.x) < this.sideX - 1.4 ? 0 : 0.15; // כביש / מדרכה
    this.mesh.rotation.y = this.dir > 0 ? -Math.PI / 2 : Math.PI / 2;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      }
    });
  }
}

/**
 * Intersection — צומת בעיר, במפגש של רחוב צפון-דרום ורחוב מזרח-מערב.
 *
 *   'lights'      צומת מרומזר: רמזור, קו עצירה ומעבר חצייה בכל כניסה
 *   'roundabout'  מעגל תנועה (כיכר): אי במרכז, תמרור 303 + "תן זכות קדימה"
 *   'stop'        צומת בשכונה: תמרור "עצור" + קו עצירה ברחוב המשני
 *
 * בשכונה יש גם רחובות חד-סטריים: בכניסה שאסור להיכנס אליה — תמרור
 * "אין כניסה", ובכניסה שמותר רק להיכנס אליה — תמרור כחול "חד-סטרי".
 *
 * הצומת בנוי מ-4 "כניסות" זהות שמסובבות ב-90°. כל מה ששייך לכניסה
 * (רמזור, קווים, תמרורים, הולך רגל) נבנה פעם אחת בפונקציה buildApproach.
 */
export class Intersection {
  readonly group = new THREE.Group();
  readonly half: number;
  readonly zone: number;
  readonly pedestrians: Pedestrian[] = [];
  private lights: TrafficLight[] = [];
  private clock: number;
  private disposables: { dispose(): void }[] = [];
  private paintMat: THREE.MeshStandardMaterial;
  /** מה יש בכל כניסה (חד-סטרי / עצור) */
  readonly spec: ApproachSpec[];

  constructor(
    /** מיקום ברשת הרחובות */
    readonly i: number,
    readonly j: number,
    readonly kind: JunctionKind,
    /** מרכז הצומת בעולם */
    readonly x: number,
    readonly z: number,
    private hw: number,
    parent: THREE.Object3D,
    opts: JunctionOptions = {},
  ) {
    this.spec = opts.approaches ?? [OPEN, OPEN, OPEN, OPEN];
    const size = junctionSize(kind, hw);
    this.half = size.half;
    this.zone = size.zone;
    // כל צומת מתחיל בנקודה אחרת במחזור הרמזור
    this.clock = Math.abs(i * 7.3 + j * 3.1) % TrafficLight.CYCLE;
    this.paintMat = this.track(Materials.roadPaint());

    this.group.position.set(x, 0, z);
    this.buildCore();
    for (const a of APPROACHES) this.buildApproach(a, !opts.quiet);
    if (opts.names) this.buildNameSign(opts.names);
    parent.add(this.group);
  }

  // ───────── שאלות על הצומת ─────────

  /** מופע הרמזור לנהג שנוסע על ציר מסוים (null = כיכר, אין רמזור) */
  phaseFor(axis: Axis): LightPhase | null {
    if (this.kind !== 'lights') return null;
    return TrafficLight.phaseAt(this.clock, axis === 'ns' ? 'main' : 'cross');
  }

  /** ממיר נקודה בעולם לקואורדינטות של נהג שמגיע מכניסה a */
  toApproach(a: ApproachIndex, wx: number, wz: number): ApproachPoint {
    const t = approachAngle(a);
    const dx = wx - this.x, dz = wz - this.z;
    return { x: dx * Math.cos(t) - dz * Math.sin(t), u: dx * Math.sin(t) + dz * Math.cos(t) };
  }

  /** האם נקודה בעולם נמצאת על משטח הצומת עצמו (הריבוע / המעגל) */
  containsPoint(wx: number, wz: number): boolean {
    const dx = wx - this.x, dz = wz - this.z;
    if (this.kind === 'roundabout') return Math.hypot(dx, dz) <= RING.outer;
    return Math.abs(dx) <= this.hw && Math.abs(dz) <= this.hw;
  }

  /** האם יש הולך רגל על הכביש באחד ממעברי החצייה שחוצים את הציר הזה */
  pedestriansOnRoad(axis: Axis): boolean {
    return this.pedestrians.some((p) => approachAxis(p.approach) === axis && p.isOnRoad(this.hw));
  }

  /** הולך הרגל של מעבר החצייה בכניסה a */
  pedestrianAt(a: ApproachIndex): Pedestrian | undefined {
    return this.pedestrians.find((p) => p.approach === a);
  }

  /** האם יש הולך רגל על הכביש במעבר החצייה של כניסה מסוימת */
  pedestrianOnCrosswalk(a: ApproachIndex): boolean {
    return this.pedestrians.some((p) => p.approach === a && p.isOnRoad(this.hw));
  }

  /** רכב חירום עם סירנה מתקרב — הולכי רגל לא מתחילים לחצות (מי שבאמצע — ממשיך) */
  sirenNear = false;

  update(dt: number): void {
    this.clock += dt;
    this.lights.forEach((l) => l.update(dt));
    for (const p of this.pedestrians) {
      const axis = approachAxis(p.approach);
      // ברמזור: חוצים כשלרכבים בציר הזה אדום. בכיכר: "גלים" כל 16 שניות
      const phase = this.phaseFor(axis);
      const mayCross = (phase ? phase === 'red' : (this.clock + (axis === 'ew' ? 8 : 0)) % 16 < 5) && !this.sirenNear;
      p.update(dt, mayCross);
    }
  }

  dispose(): void {
    this.lights.forEach((l) => l.dispose());
    this.pedestrians.forEach((p) => p.dispose());
    this.disposables.forEach((d) => d.dispose());
    this.group.removeFromParent();
  }

  // ───────── בנייה ─────────

  /** משטח הצומת (ריבוע אספלט או מעגל התנועה) + פינות המדרכה */
  private buildCore(): void {
    const hw = this.hw;
    const asphalt = this.track(Materials.asphalt());
    asphalt.polygonOffset = true;
    asphalt.polygonOffsetFactor = -1;
    const paint = this.paintMat;

    const rc = CORNER_RADIUS;
    /** קשת הפינה המעוגלת (מ-(hw+rc, hw) עד (hw, hw+rc)), מצוירת ב-(x, -z) */
    const cornerArc = (shape: THREE.Shape) => {
      for (let n = 0; n <= 10; n++) {
        const ang = -Math.PI / 2 - (Math.PI / 2) * (n / 10);
        shape.lineTo(hw + rc + rc * Math.cos(ang), -(hw + rc + rc * Math.sin(ang)));
      }
    };

    if (this.kind !== 'roundabout') {
      this.flat(this.track(worldUV(new THREE.PlaneGeometry(hw * 2, hw * 2))), asphalt, 0.001);
      // אספלט בפינות המעוגלות
      const fill = new THREE.Shape();
      fill.moveTo(hw, -hw);
      fill.lineTo(hw + rc, -hw);
      cornerArc(fill);
      fill.closePath();
      const fillGeo = this.track(worldUV(new THREE.ShapeGeometry(fill)));
      for (const a of APPROACHES) this.flat(fillGeo, asphalt, 0.001).rotation.z = approachAngle(a);
    } else {
      this.flat(this.track(worldUV(new THREE.CircleGeometry(RING.outer, 64))), asphalt, 0.001);
      // קווי שוליים לבנים סביב האי ובשפה החיצונית
      this.flat(this.track(new THREE.RingGeometry(RING.island + 0.3, RING.island + 0.45, 64)), paint, 0.02);
      this.flat(this.track(new THREE.RingGeometry(RING.outer - 0.65, RING.outer - 0.5, 64)), paint, 0.02);

      // האי: אבן שפה אדום-לבן, דשא, עץ ופרחים
      const curb = new THREE.Mesh(
        this.track(new THREE.CylinderGeometry(RING.island, RING.island, 0.3, 48, 1, true)),
        this.track(new THREE.MeshStandardMaterial({ map: this.curbTexture() })),
      );
      curb.position.y = 0.15;
      this.flat(this.track(worldUV(new THREE.CircleGeometry(RING.island, 48))), this.track(Materials.grass()), 0.3);
      // עץ גדול באי (גזע, ענפים ועלים אמיתיים)
      const tree = broadTree(3, 1.45);
      tree.position.y = 0.3;
      const flowerMat = this.track(new THREE.MeshStandardMaterial({ color: 0xa88f45, roughness: 0.85 }));
      const flowerGeo = this.track(new THREE.IcosahedronGeometry(0.35, 0));
      for (let n = 0; n < 10; n++) {
        const ang = (n / 10) * Math.PI * 2;
        const f = new THREE.Mesh(flowerGeo, flowerMat);
        f.position.set(Math.cos(ang) * 4.6, 0.45, Math.sin(ang) * 4.6);
        this.group.add(f);
      }
      this.group.add(curb, tree);
    }

    // פינות מדרכה בין הכניסות: צורה אחת ברבע x>0, z>0, מסובבת 4 פעמים
    const zone = this.zone;
    const shape = new THREE.Shape();
    // הצורה מצוירת ב-(x, -z) כי היא תשוכב על הקרקע
    shape.moveTo(hw, -zone);
    shape.lineTo(zone, -zone);
    shape.lineTo(zone, -hw);
    if (this.kind === 'roundabout') {
      // קשת לאורך שפת הכיכר
      const from = Math.atan2(hw, this.half), to = Math.atan2(this.half, hw);
      for (let n = 0; n <= 12; n++) {
        const ang = from + ((to - from) * n) / 12;
        shape.lineTo(RING.outer * Math.cos(ang), -RING.outer * Math.sin(ang));
      }
    } else {
      shape.lineTo(hw + rc, -hw);
      cornerArc(shape);
    }
    shape.closePath();
    const cornerGeo = this.track(worldUV(new THREE.ShapeGeometry(shape)));
    const sidewalk = this.track(Materials.pavers());
    for (const a of APPROACHES) {
      const m = this.flat(cornerGeo, sidewalk, 0.15);
      m.rotation.z = approachAngle(a);
    }
  }

  /** כניסה אחת: מעבר חצייה, קו עצירה / קו "תן זכות קדימה", רמזור או תמרורים, הולך רגל */
  private buildApproach(a: ApproachIndex, withPedestrian: boolean): void {
    const spec = this.spec[a];
    const g = new THREE.Group();
    g.rotation.y = approachAngle(a);
    this.group.add(g);
    const hw = this.hw;
    const half = this.half;
    const paint = this.paintMat;

    // מעבר חצייה (פסי "זברה")
    const stripe = this.track(new THREE.BoxGeometry(0.55, 0.02, 3.2));
    for (let t = -hw + 0.6; t < hw - 0.3; t += 1.1) {
      const s = new THREE.Mesh(stripe, paint);
      s.position.set(t, 0.03, half + 2);
      g.add(s);
    }

    // חד-סטרי לכיוון הצומת: קו העצירה על כל רוחב הכביש
    const stopLine = () => {
      const width = spec.outbound ? hw - 0.4 : hw * 2 - 0.8;
      const stop = new THREE.Mesh(this.track(new THREE.BoxGeometry(width, 0.02, 0.45)), paint);
      stop.position.set(spec.outbound ? hw / 2 : 0, 0.03, half + 4.4);
      g.add(stop);
    };

    if (!spec.outbound) {
      // אסור להיכנס לרחוב הזה מהצומת: "אין כניסה" משני הצדדים, פונה אל הצומת
      for (const side of [1, -1]) {
        const s = this.plateOn(Textures.noEntrySign(), 0.8, side * (hw + 1.1), half + 6.5, 2.3);
        s.rotation.y = Math.PI;
        g.add(s);
      }
    } else if (!spec.inbound) {
      // רק יוצאים לרחוב הזה: תמרור כחול "חד-סטרי" (חץ קדימה)
      for (const side of [1, -1]) {
        const s = this.plateOn(Textures.oneWaySign(), 0.75, side * (hw + 1.1), half + 6.5, 2.3);
        s.rotation.y = Math.PI;
        g.add(s);
      }
    }

    if (!spec.inbound) {
      // אף אחד לא מגיע מכאן — אין רמזור, אין קו עצירה
    } else if (this.kind === 'stop') {
      if (spec.stop) {
        stopLine();
        g.add(this.plateOn(Textures.stopSign(), 1.05, hw + 1.1, half + 5, 2.3));
      }
    } else if (this.kind === 'lights') {
      // קו עצירה רציף על הנתיבים שלנו + רמזור בצד ימין
      stopLine();
      const light = new TrafficLight(this.clock, approachAxis(a) === 'ns' ? 'main' : 'cross');
      light.group.position.set(hw + 0.8, 0, half + 4.4);
      g.add(light.group);
      this.lights.push(light);
      // איסור פנייה: תמרור לפני הצומת, ועוד אחד על עמוד הרמזור
      if (spec.ban) {
        const tex = Textures.noTurnSign(spec.ban);
        g.add(this.plateOn(tex, 1.05, hw + 1.1, half + 26, 2.4));
        g.add(this.plateOn(tex, 0.6, hw + 1.6, half + 4.4, 2.0));
      }
    } else {
      // קו "תן זכות קדימה" מקווקו בכניסה לכיכר + תמרורים
      const dash = this.track(new THREE.BoxGeometry(0.6, 0.02, 0.35));
      for (let x = 0.5; x < hw - 0.5; x += 1.1) {
        const d = new THREE.Mesh(dash, paint);
        d.position.set(x, 0.03, half + 0.1);
        g.add(d);
      }
      g.add(this.signPost(hw + 1.2, half + 6));
    }

    // הולך רגל אחד בכל מעבר חצייה
    if (!withPedestrian) return;
    const ped = new Pedestrian(a, hw + 1.5, half + 2 + (Math.random() - 0.5) * 1.2, Math.random() < 0.5 ? 1 : -1);
    this.pedestrians.push(ped);
    g.add(ped.mesh);
  }

  /** עמוד עם תמרור אחד (פונה אל +Z של הקבוצה) */
  private plateOn(tex: THREE.Texture, size: number, x: number, z: number, height: number): THREE.Group {
    const post = new THREE.Group();
    const pole = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.05, 0.05, height + 0.4, 12)), this.track(Materials.paintedMetal(0x3a3d41)));
    pole.position.y = (height + 0.4) / 2;
    const plate = new THREE.Mesh(this.track(new THREE.PlaneGeometry(size, size)), this.track(new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.5 })));
    plate.position.set(0, height, 0.07);
    const back = new THREE.Mesh(this.track(new THREE.PlaneGeometry(size, size)), this.track(Materials.galvanized()));
    back.position.set(0, height, 0.05);
    back.rotation.y = Math.PI;
    post.add(pole, plate, back);
    post.position.set(x, 0, z);
    return post;
  }

  /** שלט שמות הרחובות בפינה הדרום-מזרחית (שני שלטים, כל אחד דו-צדדי) */
  private buildNameSign(names: { ns: string; ew: string }): void {
    const c = this.hw + 3.2;
    const post = new THREE.Group();
    const pole = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.05, 0.05, 3.3, 12)), this.track(Materials.paintedMetal(0x3a3d41)));
    pole.position.y = 1.65;
    post.add(pole);
    const geo = this.track(new THREE.PlaneGeometry(1.6, 0.4));
    const add = (name: string, y: number, rotY: number) => {
      const mat = this.track(new THREE.MeshStandardMaterial({ map: Textures.streetNameSign(name) }));
      for (const flip of [0, Math.PI]) {
        const m = new THREE.Mesh(geo, mat);
        m.position.y = y;
        m.rotation.y = rotY + flip;
        // מזיזים מעט מהעמוד לכיוון הפנים של השלט
        m.translateZ(0.05);
        post.add(m);
      }
    };
    add(names.ns, 3.1, Math.PI / 2); // שלט רחוב צפון-דרום: נקרא ממי שנוסע מזרח-מערב
    add(names.ew, 2.65, 0);
    post.position.set(c, 0, c);
    this.group.add(post);
  }

  /** עמוד עם תמרור 303 (כיכר) ומתחתיו "תן זכות קדימה" */
  private signPost(x: number, z: number): THREE.Group {
    const post = new THREE.Group();
    const pole = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.05, 0.05, 2.9, 12)), this.track(Materials.paintedMetal(0x3a3d41)));
    pole.position.y = 1.45;
    const plate = this.track(new THREE.PlaneGeometry(0.85, 0.85));
    const top = new THREE.Mesh(plate, this.track(new THREE.MeshStandardMaterial({ map: Textures.roundaboutSign(), transparent: true, alphaTest: 0.5 })));
    top.position.set(0, 2.55, 0.07);
    const bottom = new THREE.Mesh(plate, this.track(new THREE.MeshStandardMaterial({ map: Textures.yieldSign(), transparent: true, alphaTest: 0.5 })));
    bottom.position.set(0, 1.65, 0.07);
    post.add(pole, top, bottom);
    post.position.set(x, 0, z);
    return post;
  }

  /** משטח שטוח על הקרקע (מסובב כך שיפנה למעלה) */
  private flat(geo: THREE.BufferGeometry, mat: THREE.Material, y: number): THREE.Mesh {
    const m = new THREE.Mesh(geo, mat);
    m.rotation.x = -Math.PI / 2;
    m.position.y = y;
    m.receiveShadow = true;
    this.group.add(m);
    return m;
  }

  private curbTexture(): THREE.Texture {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 8;
    const ctx = canvas.getContext('2d')!;
    for (let n = 0; n < 16; n++) {
      ctx.fillStyle = n % 2 ? '#dcdbd5' : '#9e3036';
      ctx.fillRect(n * 16, 0, 16, 8);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.repeat.set(3, 1);
    return this.track(tex);
  }

  private track<T extends { dispose(): void }>(x: T): T {
    this.disposables.push(x);
    return x;
  }
}
