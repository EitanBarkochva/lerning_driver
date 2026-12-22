import type { TopicId, ViolationKind } from '../types';

/** מקצוע = שלב בקריירה (כמו ב-Career.LEVELS) */
export type ProfessionId = 'rookie' | 'streetwise' | 'courier' | 'taxi' | 'intercity' | 'mountain' | 'emergency';

/**
 * ScenarioSchema — איך נראה "תסריט" במשחק.
 *
 * כל תסריט הוא אובייקט נתונים עצמאי (לא קוד שמפוזר במשחק). המנוע קורא אותו:
 *   • MissionManager — מתי להפעיל, מה המוקד אומר, איזו הודעה בכרטיס.
 *   • RuleEngine     — שיפוט דטרמיניסטי: הצלחה / תרגול חוזר / כישלון.
 *   • ScenarioValidator — בודק שהתסריט שלם ומאומת לפני שמפעילים אותו.
 *   • ScenarioAdvisor (ה-"AI") — מציע, מתאים ומנסח, אבל לא קובע מה חוקי.
 *
 * הקובץ לא תלוי ב-three.js — אפשר לבדוק אותו בבדיקות יחידה.
 */

/** נושא לימודי של תסריט (רחב יותר מנושאי התיאוריה; ממופה אליהם ב-theory.topics) */
export type ScenarioTopic =
  | 'signs'
  | 'oneWay'
  | 'lanePosition'
  | 'pedestrians'
  | 'obstacles'
  | 'roadworks'
  | 'stopping'
  | 'rightOfWay'
  | 'pressure'
  | 'emergency';

export type Difficulty = 1 | 2 | 3 | 4 | 5;

/** איזה "מנגנון" בזמן ריצה מממש את אירוע התנועה (קוד קיים ונבדק — התסריט רק בוחר בו) */
export type TrafficEventKind =
  | 'stopSign'
  | 'oneWayTrap'
  | 'streetTransitions'
  | 'pedestrianCrossing'
  | 'parkedObstacle'
  | 'roadClosure'
  | 'curbPickup'
  | 'busyJunction'
  | 'passengerRush'
  | 'emergencyCall'
  | 'ambulanceBehind';

/** מצב האימות. רק 'verified' מופעל במשחק */
export type VerificationStatus = 'draft' | 'pending' | 'verified' | 'rejected';

/** איך המנוע מגיב לעבירה בתוך התסריט */
export type ViolationResponse =
  /** משוב ותרגול חוזר (אזהרה בפעמים הראשונות, אחר כך קנס קטן) */
  | 'feedback'
  /** קנס וירטואלי, התסריט נחשב "לא נקי" (תרגול חוזר) */
  | 'fine'
  /** המשימה נכשלת (אין שכר ואין ניסיון) */
  | 'fail'
  /** אירוע מסוכן: עצירה מיידית, שחזור קצר וחזרה לנקודה בטוחה — וגם כישלון */
  | 'safetyStop';

export interface ScenarioActor {
  role: 'pedestrian' | 'parkedCar' | 'oncomingCar' | 'crossTraffic' | 'passenger' | 'customer' | 'dispatcher' | 'ambulance' | 'worker';
  /** כמה (טווח — ה-AI יכול לבחור בתוכו בהתאם לרמה) */
  count: [number, number];
  descHe: string;
}

export interface TrafficEvent {
  kind: TrafficEventKind;
  descHe: string;
}

/**
 * החלטה שהנהג צריך לקבל. נבדקת דטרמיניסטית:
 *   • אם קרתה אחת מהעבירות ב-breaksOn — ההחלטה לא התקבלה.
 *   • אם יש needsFlag — רק אם המשחק סימן את הדגל (למשל "האמבולנס הגיע").
 */
export interface RequiredDecision {
  id: string;
  textHe: string;
  breaksOn: ViolationKind[];
  needsFlag?: string;
  /** שורת משוב כשההחלטה התקבלה */
  goodHe: string;
  /** שורת משוב כשלא */
  badHe: string;
}

export interface ViolationRule {
  kind: ViolationKind;
  response: ViolationResponse;
  /** הסבר על חובת הנהג (מוצג במשוב ובעצירת הבטיחות) */
  explainHe: string;
}

export interface SuccessRules {
  /** הצלחה = כל ההחלטות התקבלו ואין עבירה מהרשימה הזו */
  forbidden: ViolationKind[];
  /** תיאור קצר בשפה פשוטה */
  successHe: string;
  failureHe: string;
}

export interface ScenarioRewards {
  /** שכר בסיס (₪) — לפני כוכבים */
  pay: number;
  xp: { clean: number; practice: number };
}

export interface ScenarioFeedback {
  successHe: string;
  failureHe: string;
  /** לשחזור הקצר: מה לחפש בו */
  replayHe?: string;
}

export interface TheoryLink {
  topics: TopicId[];
  /** מזהי שאלות במאגר (QuestionBank) */
  questionIds: string[];
}

export interface LegalReference {
  /** למשל "תקנות התעבורה, תקנה 67" */
  sourceHe: string;
  noteHe?: string;
}

export interface Verification {
  status: VerificationStatus;
  /** מי בדק (מורה נהיגה / בודק תוכן) */
  reviewedBy?: string;
  reviewedAt?: string;
  /** ההפניות החוקיות שעליהן נשען מנוע החוקים */
  legal: LegalReference[];
}

export interface ScenarioDef {
  /** מזהה תסריט, למשל PED_001 */
  id: string;
  nameHe: string;
  descriptionHe: string;
  /** מקצוע (שלב בקריירה) */
  profession: ProfessionId;
  /** מספר השלב (1..6) ומיקום בתוכו — למשל 2.1 */
  stage: number;
  order: string;
  topic: ScenarioTopic;
  difficulty: Difficulty;
  location: {
    route: 'neighborhood' | 'city' | 'highway' | 'mountain';
    /** תיאור המקום במפה (המיקום המדויק נבחר בזמן ריצה, לפי חוקי ה-placement) */
    placementHe: string;
  };
  activation: {
    /** תסריטים שחייבים להצליח קודם */
    after: string[];
    /** מינימום ניסיון / דרגה */
    minRank?: number;
    conditionHe: string;
  };
  actors: ScenarioActor[];
  events: TrafficEvent[];
  decisions: RequiredDecision[];
  success: SuccessRules;
  violations: ViolationRule[];
  rewards: ScenarioRewards;
  feedback: ScenarioFeedback;
  theory: TheoryLink;
  /** טקסטים לדיאלוג (תבניות עם {address} / {street} / {turn} / {name}) */
  dialogue: { orderHe: string; detailHe: string };
  verification: Verification;
  /** מאיפה הגיע: נכתב ידנית או הוצע על ידי ה-AI (ואז חייב אימות) */
  origin: 'authored' | 'ai';
  /** לתסריט שה-AI הציע: על איזה תסריט מאומת הוא מבוסס */
  basedOn?: string;
}

/** מילוי תבנית טקסט: "הזמנה ל-{address}" */
export function fillTemplate(t: string, params: Record<string, string | number | undefined>): string {
  return t.replace(/\{(\w+)\}/g, (_, k: string) => (params[k] === undefined ? `{${k}}` : String(params[k])));
}

/** "חתימת החוקים" של תסריט: מה שאסור לשנות בווריאציה (אירועים, החלטות, הצלחה, עבירות, הפניות חוקיות, נושא) */
export function rulesSignature(s: ScenarioDef): string {
  return JSON.stringify([s.events, s.decisions, s.success, s.violations, s.verification.legal, s.topic]);
}
