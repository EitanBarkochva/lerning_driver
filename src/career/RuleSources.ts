import type { ViolationKind } from '../types';

/**
 * RuleSources — על מה נשען כל חוק במשחק.
 *
 * העיקרון: חוקי התנועה במשחק צריכים להיות מדויקים ומבוססים על מקורות רשמיים.
 * לכן כל עבירה שמנוע החוקים מזהה מסומנת:
 *
 *   • law        — חובה שמופיעה בפקודת התעבורה / תקנות התעבורה, התשכ"א–1961.
 *   • sign       — ציות לתמרור (מספר התמרור לפי לוח התמרורים הרשמי).
 *   • game       — סף שהמשחק קבע כדי למדוד התנהגות (למשל "כמה קמ"ש זה מהר מדי ליד מעבר").
 *                  זה *לא* מספר מהחוק, וכך הוא מוצג לשחקן ("במשחק: ...").
 *
 * reviewed: האם מורה נהיגה מוסמך / בודק תוכן אישר את השורה מול הנוסח הרשמי.
 * כל השורות מתחילות ב-false עד בדיקה — ההפניות כאן לפרקים ולתמרורים, בלי מספרי תקנות
 * שלא נבדקו מול הנוסח.
 */

export type BasisKind = 'law' | 'sign' | 'game';

export interface RuleSource {
  basis: BasisKind;
  /** ההפניה: תמרור / פרק בתקנות */
  refHe: string;
  /** סף שהמשחק קבע (אם יש) — תמיד מוצג כ"במשחק" */
  gameThresholdHe?: string;
  reviewed: boolean;
}

const TAKANOT = 'תקנות התעבורה, התשכ"א–1961';

export const RULE_SOURCES: Record<ViolationKind, RuleSource> = {
  speeding: { basis: 'law', refHe: `${TAKANOT} — מהירות מותרת (ותמרורי הגבלת מהירות)`, gameThresholdHe: 'בחוק כל חריגה אסורה; המשחק רושם עבירה מעל 5 קמ"ש מעל המותר, למשך שנייה וחצי (סובלנות מדידה)', reviewed: false },
  redLight: { basis: 'law', refHe: `${TAKANOT} — ציות לרמזורים`, reviewed: false },
  collision: { basis: 'law', refHe: `${TAKANOT} — שמירת רווח ונהיגה בזהירות`, gameThresholdHe: 'רווח מומלץ: 2 שניות לפחות', reviewed: false },
  pedestrian: { basis: 'law', refHe: `${TAKANOT} — זכות קדימה להולכי רגל במעבר חצייה; תמרור 306`, gameThresholdHe: 'משוב "האט" מעל 25 קמ"ש ליד מעבר עם הולך רגל', reviewed: false },
  noSignal: { basis: 'law', refHe: `${TAKANOT} — מתן אותות לפני פנייה, החלפת נתיב ועצירה`, reviewed: false },
  solidLine: { basis: 'sign', refHe: 'סימון קו הפרדה רצוף (סימון כביש)', reviewed: false },
  offRoad: { basis: 'law', refHe: `${TAKANOT} — נסיעה בכביש בלבד, לא על מדרכה`, reviewed: false },
  cone: { basis: 'game', refHe: 'פגיעה במכשול בזירת התרגול / אזור עבודות', reviewed: false },
  wrongLane: { basis: 'law', refHe: `${TAKANOT} — מיקום הרכב לפני פנייה ימינה ושמאלה`, reviewed: false },
  yield: { basis: 'sign', refHe: 'תמרורים 301 ("תן זכות קדימה") ו-303 (מעגל תנועה)', reviewed: false },
  wrongWay: { basis: 'law', refHe: `${TAKANOT} — כיוון הנסיעה במעגל תנועה ובדרך`, reviewed: false },
  shoulder: { basis: 'law', refHe: `${TAKANOT} — איסור נסיעה בשוליים`, reviewed: false },
  fuel: { basis: 'game', refHe: 'תכנון נסיעה (לא עבירה — הוצאה במשחק)', reviewed: false },
  stopSign: { basis: 'sign', refHe: 'תמרור 302 ("עצור") — עצירה מלאה לפני קו העצירה', reviewed: false },
  noEntry: { basis: 'sign', refHe: 'תמרור 402 ("אין כניסה")', reviewed: false },
  unsafePass: { basis: 'law', refHe: `${TAKANOT} — עקיפה ומעקף מכשול; זכות קדימה לתנועה הנגדית`, reviewed: false },
  closePass: { basis: 'game', refHe: 'מרחק צידי מרכב חונה', gameThresholdHe: 'במשחק: לפחות חצי מטר', reviewed: false },
  turnYield: { basis: 'law', refHe: `${TAKANOT} — זכות קדימה בפנייה שמאלה`, reviewed: false },
  illegalStop: { basis: 'law', refHe: `${TAKANOT} — איסור עצירה בתחנת אוטובוס וליד צומת / מעבר חצייה`, gameThresholdHe: 'במשחק: 12 מ׳ מצומת ומעבר חצייה', reviewed: false },
  emergencyReckless: { basis: 'law', refHe: `${TAKANOT} — רכב ביטחון: פטור מותנה בזהירות מרבית`, gameThresholdHe: 'במשחק: אדום עד 25 קמ"ש, עד 30 קמ"ש מעל המותר', reviewed: false },
  sirenMisuse: { basis: 'law', refHe: `${TAKANOT} — שימוש באורות מהבהבים ובצופר רק בתפקיד`, reviewed: false },
  emergencyYield: { basis: 'law', refHe: `${TAKANOT} — מתן זכות קדימה לרכב ביטחון`, reviewed: false },
  followEmergency: { basis: 'game', refHe: 'שמירת מרחק מרכב ביטחון', reviewed: false },
  bannedTurn: { basis: 'sign', refHe: 'תמרורי "אין פנייה"', reviewed: false },
  unsafeReaction: { basis: 'game', refHe: 'תגובה בטוחה לתקלה ברכב', reviewed: false },
  unsafeMerge: { basis: 'law', refHe: `${TAKANOT} — יציאה מחניה והשתלבות בתנועה`, reviewed: false },
};

export const BASIS_HE: Record<BasisKind, string> = { law: 'חוק / תקנות', sign: 'תמרור', game: 'כלל משחק' };
