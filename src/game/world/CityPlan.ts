import type { RouteKind } from '../../types';

/** כיוון בעולם: 0 = צפון (Z שלילי), 1 = מזרח, 2 = דרום, 3 = מערב */
export type PlanDir = 0 | 1 | 2 | 3;
export type PlanAxis = 'ns' | 'ew';
/** סוג השליטה בצומת */
export type ControlKind = 'lights' | 'roundabout' | 'stop';
/** איסור פנייה בכניסה לצומת (תמרור "אין פנייה שמאלה/ימינה") */
export type TurnBan = 'left' | 'right' | null;

const mod = (n: number, m: number) => ((n % m) + m) % m;

/** שמות רחובות — צפון-דרום ומזרח-מערב (במרכז השכונה: הרצל, סוקולוב...) */
const NS_NAMES: Record<number, string> = { [-2]: 'ביאליק', [-1]: 'אחד העם', 0: 'הרצל', 1: 'ז׳בוטינסקי', 2: 'ויצמן' };
const EW_NAMES: Record<number, string> = { 1: 'הגפן', 0: 'סוקולוב', [-1]: 'רוטשילד', [-2]: 'בלפור', [-3]: 'הנביאים' };
const MORE_NAMES = ['הזית', 'הרימון', 'התאנה', 'הדקל', 'האלון', 'הברוש', 'האורן', 'הארז', 'הנרקיס', 'הכלנית', 'הרקפת', 'החצב', 'הדובדבן', 'השקד', 'התמר', 'הגליל', 'הכרמל', 'התבור', 'הירדן', 'הנגב'];

/**
 * CityPlan — "תוכנית המתאר" של העיר: שמות רחובות, מספרי בתים,
 * רחובות חד-סטריים וסוג השליטה בכל צומת.
 *
 * העיר הרגילה: כל הרחובות דו-סטריים, צמתים מרומזרים וכיכרות.
 * השכונה (route = 'neighborhood'): רחובות צרים (נתיב לכל כיוון),
 *   כל רחוב אי-זוגי הוא חד-סטרי, ובצמתים יש רמזורים ותמרורי "עצור".
 *
 *   ז׳בוטינסקי (i=1) ↑ צפונה בלבד · אחד העם (i=-1) ↓ דרומה בלבד
 *   רוטשילד (j=-1) → מזרחה בלבד · הנביאים (j=-3) ← מערבה בלבד
 *
 * אזור הטסט (exam): העיר הרגילה (2 נתיבים לכל כיוון, תנועה, רמזורים וכיכרות),
 *   ובנוסף כל רחוב שישי חד-סטרי — צפון-דרום (i ≡ 3 mod 6) צפונה בלבד,
 *   מזרח-מערב (j ≡ 3 mod 6) מערבה בלבד — ובכל צומת שלהם תמרור "עצור" ברחוב החד-סטרי.
 *   כך יש בטסט את כל מה שהבוחן צריך: חד-סטרי, צומת עם מתן זכות קדימה, כיכר ותנועה.
 *
 * הקובץ לא תלוי ב-three.js — אפשר לבדוק אותו בבדיקות יחידה.
 */
export class CityPlan {
  /** אזור הטסט (רק בעיר) */
  readonly exam: boolean;

  constructor(
    readonly route: RouteKind,
    opts: { exam?: boolean } = {},
  ) {
    this.exam = route === 'city' && opts.exam === true;
  }

  get isNeighborhood(): boolean {
    return this.route === 'neighborhood';
  }

  // ───────── שמות וכתובות ─────────

  static streetName(axis: PlanAxis, n: number): string {
    const fixed = axis === 'ns' ? NS_NAMES[n] : EW_NAMES[n];
    if (fixed) return fixed;
    return MORE_NAMES[mod(n * (axis === 'ns' ? 7 : 11) + (axis === 'ns' ? 3 : 0), MORE_NAMES.length)];
  }

  /** שם הרחוב שנכנסים אליו כשיוצאים מצומת (i, j) בכיוון d */
  static streetFrom(i: number, j: number, d: PlanDir): string {
    return d % 2 === 0 ? CityPlan.streetName('ns', i) : CityPlan.streetName('ew', j);
  }

  /**
   * מספר בית: המספרים עולים ככל שמתרחקים ממרכז השכונה (בית כל 35 מ' בכל צד).
   * זוגיים בצד ימין של מי שנוסע צפונה / מזרחה, אי-זוגיים בצד השני.
   */
  static houseNumber(_axis: PlanAxis, pos: number, rightOfIncreasing: boolean): number {
    // pos = מיקום לאורך הרחוב בכיוון העולה (מטרים מנקודת 0 של העיר)
    const base = Math.round(Math.abs(pos) / 70) + 3;
    return base * 2 - (rightOfIncreasing ? 0 : 1);
  }

  // ───────── חד-סטרי ─────────

  /** כיוון הנסיעה המותר ברחוב חד-סטרי (null = דו-סטרי) */
  oneWay(axis: PlanAxis, n: number): PlanDir | null {
    if (this.exam) return mod(n, 6) === 3 ? (axis === 'ns' ? 0 : 3) : null;
    if (!this.isNeighborhood) return null;
    const m = mod(n, 4);
    if (axis === 'ns') return m === 1 ? 0 : m === 3 ? 2 : null;
    return m === 3 ? 1 : m === 1 ? 3 : null;
  }

  /** האם מותר לצאת מצומת (i, j) בכיוון d (לא נגד חד-סטרי) */
  canGo(i: number, j: number, d: PlanDir): boolean {
    const ow = d % 2 === 0 ? this.oneWay('ns', i) : this.oneWay('ew', j);
    return ow === null || ow === d;
  }

  // ───────── איסורי פנייה ─────────

  /**
   * איסור פנייה למי שמגיע לצומת (i, j) בנסיעה בכיוון dIn.
   * רק בעיר, רק בצמתים מרומזרים (בערך אחת מכל 4–5 כניסות), ולא בצומת הראשון.
   * על הכביש עומד תמרור: עיגול לבן עם חץ שחור וקו אדום.
   */
  turnBan(i: number, j: number, dIn: PlanDir): TurnBan {
    if (this.isNeighborhood || this.control(i, j) !== 'lights') return null;
    if (i === 0 && j === 0) return null;
    const m = mod(i * 5 + j * 3 + dIn * 7, 9);
    return m === 0 ? 'left' : m === 4 ? 'right' : null;
  }

  /** האם הפנייה turn אסורה למי שמגיע לצומת בכיוון dIn */
  isBanned(i: number, j: number, dIn: PlanDir, turn: 'straight' | 'right' | 'left' | 'uturn'): boolean {
    const ban = this.turnBan(i, j, dIn);
    return ban !== null && ban === turn;
  }

  // ───────── צמתים ─────────

  control(i: number, j: number): ControlKind {
    if (this.exam && (this.oneWay('ns', i) !== null || this.oneWay('ew', j) !== null)) return 'stop';
    if (!this.isNeighborhood) return mod(i * 7 + j * 13, 3) === 2 ? 'roundabout' : 'lights';
    const nsOne = this.oneWay('ns', i) !== null, ewOne = this.oneWay('ew', j) !== null;
    if (!nsOne && !ewOne) return mod((i + j) / 2, 2) === 1 ? 'lights' : 'stop';
    return 'stop';
  }

  /** בצומת "עצור": על איזה ציר עומדים תמרורי העצור (הרחוב המשני) */
  stopAxis(i: number, j: number): PlanAxis {
    const nsOne = this.oneWay('ns', i) !== null, ewOne = this.oneWay('ew', j) !== null;
    if (nsOne && !ewOne) return 'ns';
    if (ewOne && !nsOne) return 'ew';
    if (nsOne && ewOne) return 'ew';
    return mod(i / 2, 2) === 0 ? 'ns' : 'ew';
  }

  /**
   * מה יש בכל אחת מ-4 הכניסות לצומת (0 = מגיעים מדרום, 1 ממזרח, 2 מצפון, 3 ממערב):
   *   inbound  — מותר להגיע מהכיוון הזה לצומת
   *   outbound — מותר לצאת מהצומת לרחוב הזה (אחרת: תמרור "אין כניסה")
   *   stop     — תמרור "עצור" + קו עצירה למי שמגיע
   *   ban      — תמרור "אין פנייה" למי שמגיע (או null)
   */
  approaches(i: number, j: number): { inbound: boolean; outbound: boolean; stop: boolean; ban: TurnBan }[] {
    const ctl = this.control(i, j);
    const stopAxis = ctl === 'stop' ? this.stopAxis(i, j) : null;
    // כניסה a: מגיעים בכיוון travel, יוצאים בכיוון ההפוך
    const travel: PlanDir[] = [0, 3, 2, 1];
    return travel.map((t, a) => {
      const axis: PlanAxis = a % 2 === 0 ? 'ns' : 'ew';
      const ow = axis === 'ns' ? this.oneWay('ns', i) : this.oneWay('ew', j);
      const out = ((t + 2) % 4) as PlanDir;
      return { inbound: ow === null || ow === t, outbound: ow === null || ow === out, stop: stopAxis === axis, ban: this.turnBan(i, j, t) };
    });
  }

  /** תחנת דלק עירונית (בצד ימין למי שנוסע צפונה) — לא ברחוב חד-סטרי דרומה */
  hasStation(i: number, k: number): boolean {
    if (mod(i * 5 + k * 3, 4) !== 0) return false;
    return this.oneWay('ns', i) !== 2;
  }
}
