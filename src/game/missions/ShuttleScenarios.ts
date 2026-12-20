import type { CityPlan, PlanDir } from '../world/CityPlan';
import { DIR_VEC, type CityNavigator, type Dir, type NavStart, type NavTarget } from './CityNavigator';
import { inDir } from './RookieScenarios';

/**
 * ShuttleScenarios — שלב 3: "נהג הסעות בעיר" (עיר עם תנועה וצמתים פעילים).
 *
 *   3.1 איסוף נוסע — הנוסע מחכה על המדרכה ליד תחנת אוטובוס. אין "מלבן" —
 *       צריך לבחור לבד מקום חוקי ובטוח: צמוד למדרכה, לא על אבני שפה אדום-לבן,
 *       לא קרוב לצומת, ועם איתות ימינה.
 *   3.2 הצומת העמוס — בדרך לנוסע יש פנייה שמאלה בצומת מרומזר, ומכל הכיוונים
 *       מגיעות מכוניות. גם בירוק — נותנים זכות קדימה לתנועה הנגדית.
 *   3.3 הנוסע הממהר — נוסע שמאחר לוחץ ("מהר! תעבור בצהוב!"). צריך להגיע
 *       בלי לעבור על החוק — בטיחות קודמת ללוח הזמנים.
 *
 * כאן רק בוחרים איפה (בלי three.js — אפשר לבדוק בבדיקות יחידה).
 */

export type ShuttleScenarioId = '3.1' | '3.2' | '3.3';

/** 3.1: איפה מחכה הנוסע (along מטרים מצומת A ברחוב היוצא בכיוון d), ואיפה אבני השפה האדומות-לבנות */
export interface CurbPickup {
  /** הנוסע עומד כאן (מעל המדרכה) */
  along: number;
  /** תחנת האוטובוס: אסור לעצור בין redFrom ל-redTo */
  redFrom: number;
  redTo: number;
}

/** 3.2: הצומת העמוס — מגיעים אליו בכיוון din ופונים שמאלה */
export interface BusyJunction {
  i: number;
  j: number;
  din: Dir;
}

export interface ShuttleJob {
  id: ShuttleScenarioId;
  /** איפה אוספים */
  target: NavTarget;
  /** לאן מסיעים */
  dropoff: NavTarget;
  passenger: string;
  orderHe: string;
  detailHe: string;
  curb?: CurbPickup;
  busy?: BusyJunction;
  /** 3.3: הנוסע ממהר (לחץ זמן בדרך ליעד) */
  rush?: boolean;
  trap?: undefined;
}

const NAMES = ['דנה', 'יואב', 'מיכל', 'אורי', 'נגה', 'איתי', 'הילה', 'רון'];

export class ShuttleScenarios {
  static readonly COUNT = 3;

  constructor(
    private plan: CityPlan,
    private nav: CityNavigator,
    private block: number,
  ) {}

  job(index: number, start: NavStart, x: number, z: number, rand: () => number = Math.random): ShuttleJob | null {
    const passenger = NAMES[Math.floor(rand() * NAMES.length)];
    if (index === 0) return this.curbPickup(start, x, z, passenger);
    if (index === 1) return this.busyJunction(start, x, z, passenger);
    if (index === 2) return this.rushPassenger(start, x, z, passenger);
    return null;
  }

  /** יעדים אפשריים באמצע בלוק סביב (ci, cj) — לא מול תחנת דלק */
  private candidates(ci: number, cj: number, r: number, along: number): NavTarget[] {
    const out: NavTarget[] = [];
    for (let i = ci - r; i <= ci + r; i++) {
      for (let j = cj - r; j <= cj + r; j++) {
        for (const d of [0, 1, 2, 3] as Dir[]) {
          if (!this.plan.canGo(i, j, d as PlanDir)) continue;
          if (d === 0 && this.plan.hasStation(i, j)) continue;
          out.push({ i, j, d, along });
        }
      }
    }
    return out;
  }

  /** יעד ההורדה: 700–1200 מ' בדרך מנקודת האיסוף */
  private dropoffFrom(t: NavTarget, min = 700, max = 1200): NavTarget | null {
    const v = DIR_VEC[t.d];
    const px = t.i * this.block + v.x * t.along, pz = t.j * this.block + v.z * t.along;
    const start = this.nav.nextJunction(px, pz, t.d);
    let best: { t: NavTarget; len: number } | null = null;
    for (const c of this.candidates(t.i, t.j, 4, 70)) {
      const r = this.nav.plan(start, c, px, pz);
      if (!r || r.total < min || r.total > max) continue;
      // מעדיפים מסלול באורך האמצעי (לא תמיד אותו יעד)
      const score = Math.abs(r.total - (min + max) / 2) + ((c.i * 7 + c.j * 3 + c.d) % 5) * 20;
      if (!best || score < best.len) best = { t: c, len: score };
    }
    return best?.t ?? null;
  }

  private near(x: number, z: number): { ci: number; cj: number } {
    return { ci: Math.round(x / this.block), cj: Math.round(z / this.block) };
  }

  /** 3.1 — איסוף ליד תחנת אוטובוס: 300–800 מ' מהנהג */
  curbPickup(start: NavStart, x: number, z: number, passenger: string): ShuttleJob | null {
    const { ci, cj } = this.near(x, z);
    let best: { t: NavTarget; len: number } | null = null;
    for (const t of this.candidates(ci, cj, 3, 95)) {
      const r = this.nav.plan(start, t, x, z);
      if (!r || r.total < 300 || r.total > 800) continue;
      if (!best || r.total < best.len) best = { t, len: r.total };
    }
    if (!best) return null;
    const dropoff = this.dropoffFrom(best.t);
    if (!dropoff) return null;
    return {
      id: '3.1',
      target: best.t,
      dropoff,
      passenger,
      orderHe: `${passenger} מחכה לך ליד תחנת האוטובוס. מצא מקום חוקי ובטוח לעצור לידה ואסוף אותה.`,
      detailHe: 'אין מלבן: עצור צמוד למדרכה, עם איתות ימינה. לא על אבני שפה אדום-לבן ולא ליד הצומת.',
      curb: { along: 95, redFrom: 80, redTo: 106 },
    };
  }

  /** 3.2 — בדרך לנוסע: פנייה שמאלה בצומת מרומזר, אחרי קטע ישר של 120 מ' לפחות */
  busyJunction(start: NavStart, x: number, z: number, passenger: string): ShuttleJob | null {
    const { ci, cj } = this.near(x, z);
    let best: { job: ShuttleJob; len: number } | null = null;
    for (const t of this.candidates(ci, cj, 3, 60)) {
      const r = this.nav.plan(start, t, x, z);
      if (!r || r.total < 300 || r.total > 900) continue;
      if (best && r.total >= best.len) continue;
      for (let k = 0; k < r.steps.length; k++) {
        const s = r.steps[k];
        const before = k === 0 ? start.distance : this.block;
        if (s.kind !== 'lights' || s.turn !== 'left' || before < 120) continue;
        const dropoff = this.dropoffFrom(t, 500, 1000);
        if (!dropoff) break;
        best = {
          len: r.total,
          job: {
            id: '3.2',
            target: t,
            dropoff,
            passenger,
            orderHe: `איסוף: ${passenger} מחכה לך. בדרך יש צומת עמוס עם פנייה שמאלה — שים לב למכוניות מכל הכיוונים.`,
            detailHe: 'בפנייה שמאלה, גם בירוק: תן זכות קדימה לתנועה הנגדית. אפשר להיכנס למרכז הצומת ולחכות שיעברו.',
            busy: { i: s.i, j: s.j, din: inDir(r, k, start) },
          },
        };
        break;
      }
    }
    return best?.job ?? null;
  }

  /** 3.3 — איסוף קרוב, ואז נסיעה ארוכה עם נוסע שממהר */
  rushPassenger(start: NavStart, x: number, z: number, passenger: string): ShuttleJob | null {
    const { ci, cj } = this.near(x, z);
    let best: { t: NavTarget; len: number } | null = null;
    for (const t of this.candidates(ci, cj, 2, 70)) {
      const r = this.nav.plan(start, t, x, z);
      if (!r || r.total < 180 || r.total > 450) continue;
      if (!best || r.total < best.len) best = { t, len: r.total };
    }
    if (!best) return null;
    const dropoff = this.dropoffFrom(best.t, 800, 1300);
    if (!dropoff) return null;
    return {
      id: '3.3',
      target: best.t,
      dropoff,
      passenger,
      orderHe: `איסוף: ${passenger} ממהר/ת לפגישה חשובה. זכור: שום פגישה לא שווה עבירה.`,
      detailHe: 'הנוסע ילחץ עליך למהר. הגע בזמן אם אפשר — אבל רק בלי לעבור על החוק.',
      rush: true,
    };
  }
}
