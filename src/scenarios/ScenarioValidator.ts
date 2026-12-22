import { FINES } from '../career/Fines';
import { QuestionBank } from '../theory/QuestionBank';
import type { ViolationKind } from '../types';
import { RuleEngine } from './RuleEngine';
import { rulesSignature, type ScenarioDef, type TrafficEventKind, type ViolationResponse } from './ScenarioSchema';

/**
 * ScenarioValidator — "שומר הסף" של מאגר התסריטים.
 *
 * תסריט מופעל במשחק רק אם:
 *   1. כל השדות קיימים ותקינים (שם, תיאור, החלטות, כללי הצלחה, משוב...).
 *   2. כל עבירה שמוזכרת בו קיימת במנוע החוקים, וכל אירוע תנועה ממומש במשחק.
 *   3. הוא לא *מקל* על עבירה ביחס למנוע החוקים (עבירה חמורה לא יכולה להפוך ל"משוב").
 *   4. השאלות שהוא מקשר אליהן קיימות במאגר התיאוריה.
 *   5. יש לו הפניה חוקית אחת לפחות, והוא סומן "מאומת" על ידי אדם.
 *
 * תסריט שה-AI הציע מגיע תמיד במצב 'draft' — ולכן לעולם לא עובר את סעיף 5 לבד.
 */

export interface ValidationIssue {
  field: string;
  messageHe: string;
  /** error = חוסם הפעלה; warning = מומלץ לתקן */
  level: 'error' | 'warning';
}

export interface ValidationReport {
  ok: boolean;
  /** תקין מבחינת התוכן (גם אם עוד לא אושר) */
  wellFormed: boolean;
  issues: ValidationIssue[];
}

/** אירועי התנועה שיש להם מימוש במשחק (Hazards / MissionManager / DrivingMode) */
export const IMPLEMENTED_EVENTS: readonly TrafficEventKind[] = [
  'stopSign', 'oneWayTrap', 'streetTransitions', 'pedestrianCrossing', 'parkedObstacle',
  'roadClosure', 'curbPickup', 'busyJunction', 'passengerRush', 'emergencyCall', 'ambulanceBehind',
];

const SEVERITY: Record<ViolationResponse, number> = { feedback: 0, fine: 1, fail: 2, safetyStop: 3 };
const ID_RE = /^[A-Z]{2,6}_\d{3}$/;

export class ScenarioValidator {
  static validate(def: ScenarioDef, all: readonly ScenarioDef[] = []): ValidationReport {
    const issues: ValidationIssue[] = [];
    const err = (field: string, messageHe: string) => issues.push({ field, messageHe, level: 'error' });
    const warn = (field: string, messageHe: string) => issues.push({ field, messageHe, level: 'warning' });
    const isKind = (k: string): k is ViolationKind => k in FINES;

    // 1. שדות
    if (!ID_RE.test(def.id)) err('id', 'מזהה בפורמט ABC_001');
    if (all.filter((s) => s.id === def.id).length > 1) err('id', 'מזהה כפול במאגר');
    if (!def.nameHe.trim()) err('nameHe', 'חסר שם');
    if (def.descriptionHe.trim().length < 10) err('descriptionHe', 'חסר תיאור');
    if (def.stage < 1 || def.stage > 6) err('stage', 'שלב בין 1 ל-6');
    if (def.difficulty < 1 || def.difficulty > 5) err('difficulty', 'דרגת קושי בין 1 ל-5');
    if (!def.location.placementHe.trim()) err('location', 'חסר מיקום במפה');
    if (!def.activation.conditionHe.trim()) err('activation', 'חסר תנאי הפעלה');
    if (def.actors.length === 0) warn('actors', 'אין דמויות או כלי רכב');
    for (const a of def.actors) if (a.count[0] < 0 || a.count[1] < a.count[0]) err('actors', `טווח לא תקין: ${a.role}`);
    if (def.events.length === 0) err('events', 'אין אירוע תנועה');
    if (def.decisions.length === 0) err('decisions', 'אין החלטות נדרשות');
    if (!def.success.successHe.trim() || !def.success.failureHe.trim()) err('success', 'חסר תיאור הצלחה / כישלון');
    if (def.violations.length === 0) err('violations', 'אין עבירות ותגובות');
    if (def.rewards.pay < 0 || def.rewards.xp.clean < def.rewards.xp.practice) err('rewards', 'תגמול לא תקין (נסיעה נקייה חייבת להיות שווה יותר)');
    if (!def.feedback.successHe.trim() || !def.feedback.failureHe.trim()) err('feedback', 'חסר משוב');
    if (!def.dialogue.orderHe.trim()) err('dialogue', 'חסר טקסט הזמנה');

    // 2. מנוע החוקים מכיר את כל העבירות ואת כל האירועים
    for (const e of def.events) if (!IMPLEMENTED_EVENTS.includes(e.kind)) err('events', `אירוע לא ממומש במשחק: ${e.kind}`);
    const kinds = [...def.success.forbidden, ...def.violations.map((v) => v.kind), ...def.decisions.flatMap((d) => d.breaksOn)];
    for (const k of kinds) if (!isKind(k)) err('violations', `עבירה לא מוכרת למנוע החוקים: ${k}`);
    for (const d of def.decisions) if (d.breaksOn.length === 0 && !d.needsFlag) err('decisions', `ההחלטה "${d.id}" לא נבדקת (אין עבירות ואין דגל)`);

    // 3. אסור להקל
    for (const v of def.violations) {
      if (!isKind(v.kind)) continue;
      const base = RuleEngine.baseResponse(v.kind);
      if (SEVERITY[v.response] < SEVERITY[base]) err('violations', `התסריט מקל על "${v.kind}" (${v.response}) — מנוע החוקים קובע ${base}`);
      if (!v.explainHe.trim()) warn('violations', `חסר הסבר לעבירה ${v.kind}`);
    }

    // 4. תיאוריה
    if (def.theory.topics.length === 0) err('theory', 'אין נושא תיאוריה');
    for (const t of def.theory.topics) if (!QuestionBank.TOPICS.includes(t)) err('theory', `נושא תיאוריה לא קיים: ${t}`);
    if (def.theory.questionIds.length === 0) warn('theory', 'אין קישור לשאלות');
    for (const q of def.theory.questionIds) if (!QuestionBank.byId(q)) err('theory', `שאלה לא קיימת במאגר: ${q}`);

    // תלויות
    for (const a of def.activation.after) if (all.length && !all.some((s) => s.id === a)) err('activation', `תלוי בתסריט שלא קיים: ${a}`);

    // תסריט שה-AI הציע: חייב להתבסס על תסריט מאומת, בלי לשנות את החוקים שלו
    if (def.origin === 'ai') {
      const base = all.find((s) => s.id === def.basedOn);
      if (!base) err('basedOn', 'תסריט AI חייב להתבסס על תסריט קיים');
      else if (base.origin !== 'authored' || base.verification.status !== 'verified') err('basedOn', 'תסריט הבסיס אינו מאומת');
      else if (rulesSignature(def) !== rulesSignature(base)) err('rules', 'ה-AI שינה את כללי השיפוט / העבירות — אסור. רק אדם יכול לשנות חוקים');
    }

    const wellFormed = !issues.some((i) => i.level === 'error');

    // 5. אימות אנושי
    if (def.verification.legal.length === 0) err('verification', 'אין הפניה חוקית (תמרור / תקנה)');
    if (def.verification.status !== 'verified') err('verification', 'התסריט עוד לא אומת — לא יופעל');
    else if (!def.verification.reviewedBy) err('verification', 'חסר שם הבודק');

    return { ok: !issues.some((i) => i.level === 'error'), wellFormed, issues };
  }
}
