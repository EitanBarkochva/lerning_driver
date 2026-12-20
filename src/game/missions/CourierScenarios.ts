import { CityPlan, type PlanDir } from '../world/CityPlan';
import { CityNavigator, DIR_VEC, turnDir, type CanGo, type Dir, type NavRoute, type NavStart, type NavTarget } from './CityNavigator';
import { addressOf, candidateTargets, inDir } from './RookieScenarios';

/**
 * CourierScenarios — שלב 2: "שליח בשכונה סואנת".
 *
 * שלוש עבודות "מתוסרטות" (עבודה שנכשלה חוזרת), ואחריהן משלוחים רגילים:
 *
 *   2.1 מעבר החצייה — בדרך, הולך רגל מתקרב למעבר חצייה בדיוק כשמגיעים.
 *       צריך לזהות, להאט ולתת לו זכות קדימה.
 *   2.2 הרכב הבולט — באמצע בלוק דו-סטרי חונה רכב שבולט לתוך הנתיב,
 *       ומולו מגיעה תנועה נגדית. צריך להחליט: לעבור (רק כשפנוי), לחכות,
 *       או לבחור דרך אחרת.
 *   2.3 חסימת כביש — עבודות בכביש סוגרות בלוק שנמצא על המסלול.
 *       הניווט "מגלה" את זה רק כשמתקרבים, ומחשב דרך חלופית.
 *
 * כאן רק בוחרים איפה כל דבר יקרה (בלי three.js — אפשר לבדוק בבדיקות יחידה).
 * את העולם עצמו בונה Hazards, ואת השיפוט עושה DrivingMode.
 */

export type CourierScenarioId = '2.1' | '2.2' | '2.3';

/** מאיזו כניסה מגיעים לצומת כשנוסעים בכיוון d (0 מדרום, 1 ממזרח, 2 מצפון, 3 ממערב) */
export const APPROACH_OF_TRAVEL: Record<Dir, 0 | 1 | 2 | 3> = { 0: 0, 1: 3, 2: 2, 3: 1 };

/** 2.1: מעבר החצייה בכניסה approach של צומת (i, j) */
export interface CrossingSpot {
  i: number;
  j: number;
  approach: 0 | 1 | 2 | 3;
}

/** 2.2: רכב חונה בבלוק שיוצא מצומת (i, j) בכיוון d, along מטרים אחרי הצומת, בצד ימין */
export interface ObstacleSpot {
  i: number;
  j: number;
  d: Dir;
  along: number;
  street: string;
}

/** 2.3: הבלוק שבין צומת A = (i, j) לצומת הבא בכיוון d — סגור לשני הכיוונים */
export interface ClosureSpot {
  i: number;
  j: number;
  d: Dir;
  street: string;
}

export interface CourierJob {
  id: CourierScenarioId;
  address: string;
  target: NavTarget;
  orderHe: string;
  detailHe: string;
  crossing?: CrossingSpot;
  obstacle?: ObstacleSpot;
  closure?: ClosureSpot;
  /** (אין "מלכודת" כמו בתסריט 1.2) */
  trap?: undefined;
}

/** האם (i, j, d) הוא הבלוק הסגור — מכל אחד משני הצדדים */
export function closureBlocks(c: ClosureSpot): CanGo {
  const v = DIR_VEC[c.d];
  const back = turnDir(c.d, 'uturn');
  return (i, j, d) => (i === c.i && j === c.j && d === c.d) || (i === c.i + v.x && j === c.j + v.z && d === back);
}

export class CourierScenarios {
  static readonly COUNT = 3;

  constructor(
    private plan: CityPlan,
    private nav: CityNavigator,
    private block: number,
    private bound = 3,
  ) {}

  job(index: number, start: NavStart, x: number, z: number): CourierJob | null {
    if (index === 0) return this.crosswalk(start, x, z);
    if (index === 1) return this.protrudingCar(start, x, z);
    if (index === 2) return this.roadClosure(start, x, z);
    return null;
  }

  /** כל המסלולים האפשריים ליעדים בשכונה באורך שבטווח (הקצרים קודם) */
  private routes(start: NavStart, x: number, z: number, min: number, max: number): { t: NavTarget; r: NavRoute }[] {
    const out: { t: NavTarget; r: NavRoute }[] = [];
    for (const t of candidateTargets(this.plan, this.bound, () => true)) {
      const r = this.nav.plan(start, t, x, z, { closures: null });
      if (r && r.total >= min && r.total <= max) out.push({ t, r });
    }
    return out.sort((a, b) => a.r.total - b.r.total);
  }

  /** אורך הקטע שלפני הצומת של צעד k (מהנהג / מהצומת הקודם) */
  private segmentBefore(k: number, start: NavStart): number {
    return k === 0 ? start.distance : this.block;
  }

  private twoWay(i: number, j: number, d: Dir): boolean {
    return d % 2 === 0 ? this.plan.oneWay('ns', i) === null : this.plan.oneWay('ew', j) === null;
  }

  /**
   * 2.1 — צומת על המסלול שמגיעים אליו בקטע ישר וארוך (100 מ' ומעלה),
   * בלי רמזור ובלי תמרור "עצור" בכניסה — כך העצירה היא רק בשביל הולך הרגל.
   */
  crosswalk(start: NavStart, x: number, z: number): CourierJob | null {
    let best: { job: CourierJob; score: number } | null = null;
    for (const { t, r } of this.routes(start, x, z, 300, 900)) {
      for (let k = 0; k < r.steps.length; k++) {
        const s = r.steps[k];
        if (this.segmentBefore(k, start) < 100) continue;
        if (this.plan.control(s.i, s.j) === 'lights') continue;
        const dIn = inDir(r, k, start);
        const approach = APPROACH_OF_TRAVEL[dIn];
        const spec = this.plan.approaches(s.i, s.j)[approach];
        if (!spec.inbound) continue;
        const score = r.total + (spec.stop ? 400 : 0) + k * 20;
        if (best && score >= best.score) continue;
        const a = addressOf(t, this.block);
        best = {
          score,
          job: {
            id: '2.1',
            address: a.text,
            target: t,
            orderHe: `הזמנה לרחוב ${a.text}. השכונה מלאה הולכי רגל — שים לב למעברי החצייה.`,
            detailHe: 'הולך רגל מתקרב למעבר? האט. כבר על המעבר? עצור לפניו ותן לו לעבור.',
            crossing: { i: s.i, j: s.j, approach },
          },
        };
      }
    }
    return best?.job ?? null;
  }

  /** 2.2 — בלוק דו-סטרי שלם על המסלול (בין שני צמתים בדרך), באמצעו רכב חונה */
  protrudingCar(start: NavStart, x: number, z: number): CourierJob | null {
    let best: { job: CourierJob; score: number } | null = null;
    for (const { t, r } of this.routes(start, x, z, 350, 1000)) {
      for (let k = 0; k < r.steps.length; k++) {
        const s = r.steps[k];
        if (k >= r.steps.length - 1) continue; // צריך את כל הבלוק עד הצומת הבא
        const d = s.out;
        if (!this.twoWay(s.i, s.j, d)) continue;
        if (d === 0 && this.plan.hasStation(s.i, s.j)) continue; // לא ליד תחנת דלק
        if (t.i === s.i && t.j === s.j && t.d === d) continue; // לא בבלוק של היעד
        const score = r.total + (k === 0 ? 150 : 0);
        if (best && score >= best.score) continue;
        const a = addressOf(t, this.block);
        const street = CityPlan.streetFrom(s.i, s.j, d as PlanDir);
        best = {
          score,
          job: {
            id: '2.2',
            address: a.text,
            target: t,
            orderHe: `הזמנה לרחוב ${a.text}. דיווח מהשטח: ברחוב ${street} חונה רכב שבולט לתוך הנתיב.`,
            detailHe: 'לפני רכב חונה: האט ועצור במרחק. עוקפים רק כשאין תנועה נגדית, עם איתות ובמרחק בטוח. לא בטוח? חכה.',
            obstacle: { i: s.i, j: s.j, d, along: this.block / 2, street },
          },
        };
      }
    }
    return best?.job ?? null;
  }

  /**
   * 2.3 — בלוק על המסלול שנסגר לעבודות. מגיעים אליו בקטע ארוך (כדי שיהיה זמן
   * לראות את השלטים), והדרך החלופית ארוכה לפחות ב-100 מ'.
   */
  roadClosure(start: NavStart, x: number, z: number): CourierJob | null {
    let best: { job: CourierJob; score: number } | null = null;
    for (const { t, r } of this.routes(start, x, z, 350, 1100)) {
      for (let k = 0; k < r.steps.length; k++) {
        const s = r.steps[k];
        if (k >= r.steps.length - 1) continue;
        if (this.segmentBefore(k, start) < 130) continue;
        if (this.plan.control(s.i, s.j) === 'roundabout') continue;
        const closure: ClosureSpot = { i: s.i, j: s.j, d: s.out, street: CityPlan.streetFrom(s.i, s.j, s.out as PlanDir) };
        const blocked = closureBlocks(closure);
        if (blocked(t.i, t.j, t.d)) continue; // היעד לא בתוך הקטע הסגור
        const fromA: NavStart = { i: s.i, j: s.j, d: inDir(r, k, start), distance: 0 };
        const ax = s.i * this.block, az = s.j * this.block;
        const detour = this.nav.plan(fromA, t, ax, az, { closures: blocked });
        if (!detour) continue;
        const extra = detour.total - (r.total - s.distance);
        if (extra < 100 || extra > 700) continue;
        const score = r.total + extra / 2;
        if (best && score >= best.score) continue;
        const a = addressOf(t, this.block);
        best = {
          score,
          job: {
            id: '2.3',
            address: a.text,
            target: t,
            orderHe: `הזמנה לרחוב ${a.text}. סע לפי הניווט.`,
            detailHe: 'שים לב לתמרורים בדרך — ייתכנו שינויים.',
            closure,
          },
        };
      }
    }
    return best?.job ?? null;
  }
}
