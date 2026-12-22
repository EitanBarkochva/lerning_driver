import { DANGEROUS, FINES, starsFor } from '../career/Fines';
import type { ViolationKind } from '../types';
import type { ScenarioDef, ViolationResponse } from './ScenarioSchema';

/**
 * RuleEngine — מנוע החוקים הדטרמיניסטי.
 *
 * זה המקום היחיד שקובע אם תסריט הצליח, נכשל או דורש תרגול חוזר.
 * אין כאן שום ניחוש ושום AI: אותו קלט → תמיד אותה תוצאה.
 *
 * הקלט: רשימת העבירות שהגלאים של המשחק זיהו בזמן המשימה (DrivingMode → ShiftLedger)
 * ודגלים שהמשחק סימן (למשל "האמבולנס הגיע").
 *
 * הבסיס הוא טבלת העבירות (FINES): עבירה חמורה תמיד מכשילה, ועבירה מסוכנת
 * תמיד מפעילה עצירה ושחזור. תסריט יכול רק *להחמיר* (למשל: לקבוע שעבירה קלה
 * מכשילה בתסריט הזה) — לעולם לא להקל. כך גם תסריט שה-AI הציע לא יכול "להתיר" עבירה.
 */

export type Outcome = 'success' | 'practice' | 'fail';

export interface DecisionResult {
  id: string;
  textHe: string;
  met: boolean;
  /** האירוע שההחלטה תלויה בו לא קרה (למשל האמבולנס לא הגיע) — לא נשפט */
  untested: boolean;
  lineHe: string;
}

export interface Verdict {
  outcome: Outcome;
  stars: 1 | 2 | 3;
  decisions: DecisionResult[];
  /** העבירות שנמצאו, עם התגובה שהמנוע קבע והסבר */
  hits: { kind: ViolationKind; response: ViolationResponse; explainHe: string }[];
  /** שורות המשוב (✓ / ✗) לפי סדר */
  linesHe: string[];
  summaryHe: string;
  /** היו החלטות שלא נבדקו כי האירוע לא קרה — התסריט ירוץ שוב */
  incomplete: boolean;
}

const SEVERITY: Record<ViolationResponse, number> = { feedback: 0, fine: 1, fail: 2, safetyStop: 3 };

export class RuleEngine {
  /** התגובה הבסיסית לעבירה, לפי טבלת העבירות — בלי קשר לתסריט */
  static baseResponse(kind: ViolationKind): ViolationResponse {
    if (DANGEROUS.includes(kind)) return 'safetyStop';
    if (FINES[kind].serious) return 'fail';
    return 'feedback';
  }

  /** התגובה בתוך תסריט: החמורה מבין הבסיס לבין מה שהתסריט קבע */
  static responseFor(def: ScenarioDef | null, kind: ViolationKind): ViolationResponse {
    const base = this.baseResponse(kind);
    const rule = def?.violations.find((v) => v.kind === kind);
    if (!rule) return base;
    return SEVERITY[rule.response] > SEVERITY[base] ? rule.response : base;
  }

  /** ההסבר לעבירה: של התסריט אם יש, אחרת ההסבר הכללי מטבלת העבירות */
  static explain(def: ScenarioDef | null, kind: ViolationKind): string {
    return def?.violations.find((v) => v.kind === kind)?.explainHe ?? FINES[kind].whyHe;
  }

  /** שיפוט תסריט */
  static judge(def: ScenarioDef, kinds: ViolationKind[], flags: ReadonlySet<string> = new Set()): Verdict {
    const unique = [...new Set(kinds)].sort();
    const hits = unique.map((kind) => ({ kind, response: this.responseFor(def, kind), explainHe: this.explain(def, kind) }));
    const decisions: DecisionResult[] = def.decisions.map((d) => {
      const broken = d.breaksOn.some((k) => unique.includes(k));
      const flagOk = !d.needsFlag || flags.has(d.needsFlag);
      const met = !broken && flagOk;
      return { id: d.id, textHe: d.textHe, met, untested: !broken && !flagOk, lineHe: `${met ? '✓' : '✗'} ${met ? d.goodHe : d.badHe}` };
    });
    // כוכבים: הבסיס של הקריירה (starsFor), ואז מחמירים לפי התסריט
    let stars = starsFor(unique);
    if (hits.some((h) => h.response === 'fail' || h.response === 'safetyStop')) stars = 1;
    if (def.success.forbidden.some((k) => unique.includes(k))) stars = 1;
    if (stars === 3 && hits.some((h) => h.response === 'fine')) stars = 2;
    // החלטה שלא נבדקה (האירוע לא קרה) לא מורידה כוכבים — אבל התסריט "לא הושלם"
    const incomplete = decisions.some((d) => d.untested);
    const outcome: Outcome = stars === 3 ? 'success' : stars === 2 ? 'practice' : 'fail';
    const linesHe = decisions.filter((d) => !d.untested).map((d) => d.lineHe);
    const summaryHe = outcome === 'success' ? def.feedback.successHe : def.feedback.failureHe;
    return { outcome, stars, decisions, hits, linesHe, summaryHe, incomplete };
  }
}
