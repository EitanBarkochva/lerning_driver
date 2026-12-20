import { CityPlan, type PlanDir } from '../world/CityPlan';
import { CityNavigator, DIR_VEC, type Dir, type NavRoute, type NavStart, type NavStep, type NavTarget } from './CityNavigator';

/**
 * RookieScenarios — שלב 1: "שליח פיצה מתחיל".
 *
 * שלוש עבודות ראשונות "מתוסרטות", אחת אחרי השנייה (עבודה שנכשלה חוזרת):
 *
 *   1.1 המשלוח הראשון — הזמנה לרחוב הרצל 12. בדרך: תמרור "עצור".
 *   1.2 הרחוב החד-סטרי — ההוראה היא לפנות לרחוב מסוים, אבל בכניסה אליו
 *       עומד תמרור "אין כניסה". צריך למצוא דרך חלופית חוקית.
 *   1.3 מעבר בין רחובות — מסלול שעובר מחד-סטרי לדו-סטרי ובחזרה,
 *       עם פניות שבהן חשוב המיקום על הכביש.
 *
 * אחרי שלושתן — משלוחים רגילים בשכונה.
 * הקובץ לא תלוי ב-three.js — אפשר לבדוק אותו בבדיקות יחידה.
 */

export type ScenarioId = '1.1' | '1.2' | '1.3';

/** "מלכודת" של תסריט 1.2: הצומת שבו ההוראה התמימה מובילה ל"אין כניסה" */
export interface ScenarioTrap {
  i: number;
  j: number;
  /** היעד "התמים" (אותו מקום, מהצד האסור) — הניווט מוביל אליו עד שמגיעים לתמרור */
  naive: NavTarget;
  /** הרחוב שאסור להיכנס אליו */
  street: string;
  /** הפנייה האסורה */
  turn: NavStep['turn'];
}

export interface ScriptedJob {
  id: ScenarioId;
  address: string;
  target: NavTarget;
  /** מה המוקד אומר (מוקרא בקול) */
  orderHe: string;
  /** שורת הסבר בכרטיס העבודה */
  detailHe: string;
  trap?: ScenarioTrap;
}

const mod = (n: number, m: number) => ((n % m) + m) % m;

/** כתובת של יעד: שם הרחוב + מספר בית (זוגי מימין למי שנוסע צפונה / מזרחה) */
export function addressOf(t: NavTarget, block: number): { street: string; number: number; text: string } {
  const v = DIR_VEC[t.d];
  const ns = t.d % 2 === 0;
  const street = CityPlan.streetFrom(t.i, t.j, t.d as PlanDir);
  // מיקום לאורך הרחוב בכיוון העולה (צפונה = -z, מזרחה = +x)
  const pos = ns ? -(t.j * block + v.z * t.along) : t.i * block + v.x * t.along;
  const increasing = t.d === 0 || t.d === 1;
  const number = CityPlan.houseNumber(ns ? 'ns' : 'ew', pos, increasing);
  return { street, number, text: `${street} ${number}` };
}

/** היעד מהצד השני של הרחוב: אותו מקום, מהצומת הבא, בכיוון ההפוך */
export function mirrorTarget(t: NavTarget, block: number): NavTarget {
  const v = DIR_VEC[t.d];
  return { i: t.i + v.x, j: t.j + v.z, d: ((t.d + 2) % 4) as Dir, along: block - t.along };
}

/** הכיוון שבו נכנסים לצומת של צעד k במסלול */
export function inDir(route: NavRoute, k: number, start: NavStart): Dir {
  if (k === 0) return start.d;
  return route.steps[k - 1].out;
}

/** האם הרחוב שנוסעים בו בכיוון d, בצומת (i, j), חד-סטרי */
export function streetIsOneWay(plan: CityPlan, i: number, j: number, d: Dir): boolean {
  return d % 2 === 0 ? plan.oneWay('ns', i) !== null : plan.oneWay('ew', j) !== null;
}

/** כל היעדים האפשריים בשכונה (באמצע בלוק), בכיוון שמותר לנסוע בו */
export function candidateTargets(plan: CityPlan, b: number, filter: (t: NavTarget) => boolean): NavTarget[] {
  const out: NavTarget[] = [];
  for (let i = -b; i <= b; i++) {
    for (let j = -b; j <= b; j++) {
      for (const d of [0, 1, 2, 3] as Dir[]) {
        const v = DIR_VEC[d];
        if (Math.abs(i + v.x) > b || Math.abs(j + v.z) > b) continue;
        if (!plan.canGo(i, j, d as PlanDir)) continue;
        // לא מול תחנת דלק (התחנות בצד ימין של מי שנוסע צפונה)
        if (d === 0 && plan.hasStation(i, j)) continue;
        const t: NavTarget = { i, j, d, along: 85 };
        if (filter(t)) out.push(t);
      }
    }
  }
  return out;
}

export class RookieScenarios {
  static readonly COUNT = 3;

  constructor(
    private plan: CityPlan,
    private nav: CityNavigator,
    private block: number,
    /** בכמה בלוקים מהבית מותר לבחור יעד */
    private bound = 3,
  ) {}

  /** העבודה המתוסרטת מספר index (0..2), או null אם אין תסריט / לא נמצא מסלול מתאים */
  job(index: number, start: NavStart, x: number, z: number): ScriptedJob | null {
    if (index === 0) return this.firstDelivery();
    if (index === 1) return this.oneWayTrap(start, x, z);
    if (index === 2) return this.streetTransitions(start, x, z);
    return null;
  }

  /** 1.1 — הרצל 12. מנקודת ההתחלה המסלול עובר דרך תמרור "עצור" בצומת הרצל / סוקולוב */
  firstDelivery(): ScriptedJob {
    const target: NavTarget = { i: 0, j: -1, d: 0, along: 70 };
    const a = addressOf(target, this.block);
    return {
      id: '1.1',
      address: a.text,
      target,
      orderHe: `הזמנה חדשה: פיצה משפחתית לרחוב ${a.text}. סע לפי הניווט.`,
      detailHe: 'שים לב לתמרורים בדרך. עצור במלבן המסומן מימין.',
    };
  }

  private candidates(filter: (t: NavTarget) => boolean): NavTarget[] {
    return candidateTargets(this.plan, this.bound, filter);
  }

  /**
   * 1.2 — יעד ברחוב חד-סטרי. הדרך "הטבעית" (בלי לשים לב לחד-סטרי) נגמרת
   * בפנייה אל תוך הרחוב מהצד האסור. הדרך החוקית ארוכה יותר.
   */
  oneWayTrap(start: NavStart, x: number, z: number): ScriptedJob | null {
    let best: { job: ScriptedJob; naiveLen: number } | null = null;
    for (const legal of this.candidates((t) => streetIsOneWay(this.plan, t.i, t.j, t.d))) {
      const naive = mirrorTarget(legal, this.block);
      const naiveRoute = this.nav.plan(start, naive, x, z, { ignoreOneWay: true });
      if (!naiveRoute || naiveRoute.steps.length < 2) continue;
      if (naiveRoute.total < 250 || naiveRoute.total > 800) continue;
      // רק הצעד האחרון אסור — והוא פנייה אל תוך הרחוב
      const last = naiveRoute.steps[naiveRoute.steps.length - 1];
      const illegal = naiveRoute.steps.filter((s) => !this.plan.canGo(s.i, s.j, s.out as PlanDir));
      if (illegal.length !== 1 || illegal[0] !== last || last.turn === 'straight' || last.turn === 'uturn') continue;
      const legalRoute = this.nav.plan(start, legal, x, z);
      if (!legalRoute || legalRoute.total - naiveRoute.total < 150 || legalRoute.total > 1500) continue;
      if (best && naiveRoute.total >= best.naiveLen) continue;
      const a = addressOf(legal, this.block);
      const street = a.street;
      const turnHe = last.turn === 'right' ? 'ימינה' : 'שמאלה';
      best = {
        naiveLen: naiveRoute.total,
        job: {
          id: '1.2',
          address: a.text,
          target: legal,
          orderHe: `הזמנה לרחוב ${a.text}. הלקוח אמר: "פשוט תפנה ${turnHe} לרחוב ${street}".`,
          detailHe: `הלקוח אמר לפנות ${turnHe} לרחוב ${street}. שים לב לתמרורים בכניסה לרחוב.`,
          trap: { i: last.i, j: last.j, naive, street, turn: last.turn },
        },
      };
    }
    return best?.job ?? null;
  }

  /**
   * 1.3 — מסלול שיש בו פנייה מרחוב חד-סטרי לרחוב דו-סטרי, ופנייה מדו-סטרי
   * לחד-סטרי (ולפחות אחת מהן שמאלה — שם המיקום על הכביש הכי חשוב).
   */
  streetTransitions(start: NavStart, x: number, z: number): ScriptedJob | null {
    let best: { job: ScriptedJob; len: number } | null = null;
    for (const t of this.candidates(() => true)) {
      const route = this.nav.plan(start, t, x, z);
      if (!route || route.total < 300 || route.total > 1100) continue;
      let toTwo = false, toOne = false, left = false;
      route.steps.forEach((s, k) => {
        if (s.turn === 'straight' || s.turn === 'uturn') return;
        const fromOne = streetIsOneWay(this.plan, s.i, s.j, inDir(route, k, start));
        const intoOne = streetIsOneWay(this.plan, s.i, s.j, s.out);
        if (fromOne && !intoOne) toTwo = true;
        if (!fromOne && intoOne) toOne = true;
        if (fromOne !== intoOne && s.turn === 'left') left = true;
      });
      if (!toTwo || !toOne || !left) continue;
      if (best && route.total >= best.len) continue;
      const a = addressOf(t, this.block);
      best = {
        len: route.total,
        job: {
          id: '1.3',
          address: a.text,
          target: t,
          orderHe: `הזמנה לרחוב ${a.text}. בדרך תעבור בין רחובות חד-סטריים ודו-סטריים — שים לב איפה אתה עומד לפני כל פנייה.`,
          detailHe: 'חד-סטרי: ימינה מהצד הימני, שמאלה מהצד השמאלי. דו-סטרי: תמיד מימין לקו האמצע.',
        },
      };
    }
    return best?.job ?? null;
  }

  /** משלוח רגיל בשכונה (אחרי התסריטים): כתובת אקראית */
  static randomTarget(plan: CityPlan, bound: number, near: { i: number; j: number }, rand: () => number = Math.random): NavTarget {
    for (let tries = 0; tries < 120; tries++) {
      const i = near.i + Math.floor(rand() * 7) - 3;
      const j = near.j + Math.floor(rand() * 7) - 3;
      const d = Math.floor(rand() * 4) as Dir;
      const blocks = Math.abs(i - near.i) + Math.abs(j - near.j);
      if (blocks < 2) continue;
      const v = DIR_VEC[d];
      if ([i, j, i + v.x, j + v.z].some((n) => Math.abs(n) > bound)) continue;
      if (!plan.canGo(i, j, d as PlanDir)) continue;
      if (d === 0 && plan.hasStation(i, j)) continue;
      return { i, j, d, along: 40 + Math.round(rand() * 90) };
    }
    return { i: 0, j: mod(near.j, 2) ? -1 : 0, d: 0, along: 70 };
  }
}
