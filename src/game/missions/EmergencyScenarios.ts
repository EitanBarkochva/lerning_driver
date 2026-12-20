import type { CityPlan, PlanDir } from '../world/CityPlan';
import { DIR_VEC, type CityNavigator, type Dir, type NavStart, type NavTarget } from './CityNavigator';

/**
 * EmergencyScenarios — שלב הבונוס: "רכב ביטחון ופינוי דרך".
 *
 *   6.1 קריאת חירום — נוהגים באמבולנס. יש קריאה דחופה: מדליקים סירנה ואורות (V)
 *       ונוסעים במסלול עם רמזורים וצמתים. בתפקיד מותר לסטות מחוקי התנועה —
 *       אבל רק בזהירות המרבית (באדום: מאטים ובודקים). בסוף הקריאה מכבים את
 *       הסירנה וחוזרים לתחנה כמו כל נהג.
 *   6.2 פינוי דרך לאמבולנס — נוהגים ברכב פרטי, ואמבולנס עם סירנה מתקרב מאחור.
 *       מפנים לו דרך בבטחה ובחוק: איתות, ימינה, האטה — בלי לעבור באדום, בלי
 *       בלימת פתע, ובלי להיצמד אליו אחר כך.
 *
 * כאן רק בוחרים איפה (בלי three.js — אפשר לבדוק בבדיקות יחידה).
 */

export type EmergencyScenarioId = '6.1' | '6.2';

export interface EmergencyJob {
  id: EmergencyScenarioId;
  /** 6.1: מקום הקריאה · 6.2: היעד של הנסיעה הפרטית */
  target: NavTarget;
  /** 6.1: חזרה לתחנת האמבולנסים (בלי סירנה) */
  dropoff?: NavTarget;
  /** 6.1: מה קרה (לקריאה) · 6.2: לאן נוסעים */
  placeHe: string;
  icon: string;
  orderHe: string;
  detailHe: string;
  /** 6.1: נוהגים ברכב ביטחון */
  responder?: boolean;
  /** 6.2: אמבולנס יגיע מאחור */
  ambulance?: boolean;
  trap?: undefined;
}

const CALLS = [
  { placeHe: 'רחוב הגפן 12 — אדם התעלף', icon: '🆘' },
  { placeHe: 'הפארק העירוני — ילד נפל ממתקן', icon: '🆘' },
  { placeHe: 'בית הקפה — חשד לאירוע לב', icon: '🆘' },
  { placeHe: 'המרכול — קשישה נפלה', icon: '🆘' },
];
const ERRANDS = [
  { placeHe: 'הסופרמרקט', icon: '🛒' },
  { placeHe: 'בית סבתא', icon: '🏡' },
  { placeHe: 'הספרייה העירונית', icon: '📚' },
  { placeHe: 'חדר הכושר', icon: '🏋️' },
];

export class EmergencyScenarios {
  static readonly COUNT = 2;

  constructor(
    private plan: CityPlan,
    private nav: CityNavigator,
    private block: number,
  ) {}

  /** התסריטים חוזרים לסירוגין (גם אחרי שהשלב הושלם) */
  job(index: number, start: NavStart, x: number, z: number, rand: () => number = Math.random): EmergencyJob | null {
    return index % EmergencyScenarios.COUNT === 0 ? this.emergencyCall(start, x, z, rand) : this.yieldToAmbulance(start, x, z, rand);
  }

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

  /** 6.1 — קריאה 500–1000 מ' מהנהג, במסלול עם 2 רמזורים לפחות; חזרה 400–900 מ' */
  emergencyCall(start: NavStart, x: number, z: number, rand: () => number = Math.random): EmergencyJob | null {
    const ci = Math.round(x / this.block), cj = Math.round(z / this.block);
    let best: { t: NavTarget; score: number } | null = null;
    for (const t of this.candidates(ci, cj, 4, 80)) {
      const r = this.nav.plan(start, t, x, z);
      if (!r || r.total < 500 || r.total > 1000) continue;
      const lights = r.steps.filter((s) => s.kind === 'lights').length;
      if (lights < 2) continue;
      const score = -lights * 100 + Math.abs(r.total - 750) * 0.2 + rand() * 60;
      if (!best || score < best.score) best = { t, score };
    }
    if (!best) return null;
    const dropoff = this.returnTo(best.t, rand);
    if (!dropoff) return null;
    const call = CALLS[Math.floor(rand() * CALLS.length)];
    return {
      id: '6.1',
      target: best.t,
      dropoff,
      placeHe: call.placeHe,
      icon: call.icon,
      responder: true,
      orderHe: `מוקד: קריאה דחופה! ${call.placeHe}. הדלק סירנה ואורות — מקש V — וסע לשם. זכור: גם בתפקיד, בטיחות קודמת לכול.`,
      detailHe: 'עם סירנה ואורות: מותר לחצות אדום אחרי האטה (עד 25 קמ"ש) ובדיקה, ולנסוע עד 30 קמ"ש מעל המותר. בלי סירנה — אין פטור.',
    };
  }

  /** 6.1 — תחנת האמבולנסים: 400–900 מ' מהקריאה */
  private returnTo(t: NavTarget, rand: () => number): NavTarget | null {
    const v = DIR_VEC[t.d];
    const px = t.i * this.block + v.x * t.along, pz = t.j * this.block + v.z * t.along;
    const start = this.nav.nextJunction(px, pz, t.d);
    let best: { t: NavTarget; score: number } | null = null;
    for (const c of this.candidates(t.i, t.j, 4, 70)) {
      const r = this.nav.plan(start, c, px, pz);
      if (!r || r.total < 400 || r.total > 900) continue;
      const score = Math.abs(r.total - 650) + rand() * 120;
      if (!best || score < best.score) best = { t: c, score };
    }
    return best?.t ?? null;
  }

  /** 6.2 — נסיעה פרטית של 600–1100 מ' (בדרך יגיע אמבולנס מאחור) */
  yieldToAmbulance(start: NavStart, x: number, z: number, rand: () => number = Math.random): EmergencyJob | null {
    const ci = Math.round(x / this.block), cj = Math.round(z / this.block);
    let best: { t: NavTarget; score: number } | null = null;
    for (const t of this.candidates(ci, cj, 4, 70)) {
      const r = this.nav.plan(start, t, x, z);
      if (!r || r.total < 600 || r.total > 1100) continue;
      // מעדיפים מסלול עם הרבה נסיעה ישרה (שם האמבולנס יעקוף)
      const straight = r.steps.filter((s) => s.turn === 'straight').length;
      const score = -straight * 80 + Math.abs(r.total - 850) * 0.2 + rand() * 60;
      if (!best || score < best.score) best = { t, score };
    }
    if (!best) return null;
    const errand = ERRANDS[Math.floor(rand() * ERRANDS.length)];
    return {
      id: '6.2',
      target: best.t,
      placeHe: errand.placeHe,
      icon: errand.icon,
      ambulance: true,
      orderHe: `נסיעה פרטית: סע ברכב שלך אל ${errand.placeHe}. אתה נהג פרטי — הקשב לסביבה.`,
      detailHe: 'נהג פרטי: כשרכב חירום מתקרב — אותת, זוז ימינה והאט. בלי לעבור באדום ובלי בלימת פתע.',
    };
  }
}
