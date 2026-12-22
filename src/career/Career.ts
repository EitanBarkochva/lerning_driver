import { STORAGE_KEYS, Storage } from '../game/core/Storage';
import { CAR_COLORS } from '../game/vehicles/VehicleSpecs';
import type { CarColorId, JobKind, RouteKind, ShiftReport, TestEvaluation, TrafficDensity, VehicleId, WeatherKind } from '../types';

/**
 * Career — הקריירה של הנהג: כסף, שלבים, רכבים שנקנו, תיאוריה ורישיון.
 *
 * המסלול:
 *   שלב 1 → שלב 2 → ... → שלב 5  →  טסט נהיגה  →  רישיון 🎉
 *   (כדי לגשת לטסט צריך גם לעבור מבחן תיאוריה במרכז הבחינות, ולשלם אגרה)
 *
 * הקובץ לא תלוי ב-React או ב-three.js. React מאזין לשינויים דרך subscribe.
 */

/**
 * אזור במפה. אזורים נפתחים כשמתקדמים בקריירה —
 * ואזור שנפתח זמין גם בנהיגה חופשית.
 */
export interface Area {
  id: 'neighborhood' | 'downtown' | 'highway' | 'mountains';
  titleHe: string;
  icon: string;
  descHe: string;
  route: RouteKind;
  /** אינדקס השלב שפותח את האזור (השלב נפתח = האזור נפתח) */
  unlockLevel: number;
}

export const AREAS: Area[] = [
  { id: 'neighborhood', titleHe: 'השכונה', icon: '🏘️', descHe: 'רחובות צרים: תמרורי עצור, רחובות חד-סטריים, הולכי רגל ומכוניות חונות.', route: 'neighborhood', unlockLevel: 0 },
  { id: 'downtown', titleHe: 'מרכז העיר', icon: '🏙️', descHe: 'כל העיר: כיכרות, תנועה ערה ומסלולים ארוכים.', route: 'city', unlockLevel: 2 },
  { id: 'highway', titleHe: 'הכביש הבין-עירוני', icon: '🛣️', descHe: 'מהירות גבוהה, שוליים ותחנות דלק בדרך.', route: 'highway', unlockLevel: 4 },
  { id: 'mountains', titleHe: 'הרי הצפון', icon: '⛰️', descHe: 'עיקולים, עליות וירידות וערפל.', route: 'mountain', unlockLevel: 5 },
];

export interface CareerLevel {
  id: string;
  /** באיזה אזור עובדים */
  area: Area['id'];
  /** 1..5 — מרחק העבודות, ומדרגה 2 גם עבודות דחופות */
  difficulty: number;
  titleHe: string;
  subtitleHe: string;
  icon: string;
  route: RouteKind;
  weather: WeatherKind;
  traffic: TrafficDensity;
  jobKinds: JobKind[];
  /** כמה עבודות (בדירוג 2 כוכבים ומעלה) צריך כדי לעבור שלב */
  jobsToPass: number;
  /** מה לומדים בשלב */
  learnHe: string;
  /** שכונה שקטה: בלי הולכי רגל ובלי מכוניות חונות (השלב הראשון) */
  quiet?: boolean;
  /** שלב בונוס: לא חלק מהמסלול לטסט */
  bonus?: boolean;
}

export const LEVELS: CareerLevel[] = [
  { id: 'rookie', area: 'neighborhood', difficulty: 1, titleHe: 'שליח פיצה מתחיל', subtitleHe: 'משלוחי פיצה בשכונה שקטה', icon: '🍕', route: 'neighborhood', weather: 'day', traffic: 'light', jobKinds: ['delivery'], jobsToPass: 3, learnHe: 'תמרורים, רמזורים, מהירות מותרת, רחובות חד-סטריים ודו-סטריים', quiet: true },
  { id: 'streetwise', area: 'neighborhood', difficulty: 2, titleHe: 'שליח בשכונה סואנת', subtitleHe: 'הולכי רגל, מכוניות חונות ועבודות בכביש', icon: '🛵', route: 'neighborhood', weather: 'day', traffic: 'light', jobKinds: ['delivery'], jobsToPass: 3, learnHe: 'זכות קדימה להולכי רגל, עקיפת רכב חונה (שדה ראייה, מרחק, תנועה נגדית), עבודות בכביש ודרך חלופית' },
  { id: 'courier', area: 'downtown', difficulty: 2, titleHe: 'נהג הסעות בעיר', subtitleHe: 'נוסעים בעיר עם תנועה וצמתים פעילים', icon: '🚐', route: 'city', weather: 'day', traffic: 'normal', jobKinds: ['passenger'], jobsToPass: 3, learnHe: 'עצירה חוקית ובטוחה לאיסוף נוסע, זכות קדימה בצומת עמוס, לא להיכנע ללחץ של נוסע ממהר' },
  { id: 'taxi', area: 'downtown', difficulty: 3, titleHe: 'נהג מונית', subtitleHe: 'נוסעים בגשם ובתנועה כבדה', icon: '🚕', route: 'city', weather: 'rain', traffic: 'heavy', jobKinds: ['passenger'], jobsToPass: 4, learnHe: 'מרחק בלימה בכביש רטוב, שמירת רווח, סבלנות' },
  { id: 'intercity', area: 'highway', difficulty: 4, titleHe: 'נהג בין-עירוני', subtitleHe: 'הובלות בדרך המהירה', icon: '🚚', route: 'highway', weather: 'day', traffic: 'normal', jobKinds: ['cargo'], jobsToPass: 3, learnHe: 'מהירות גבוהה, שוליים, תקלות ברכב ותדלוק' },
  { id: 'mountain', area: 'mountains', difficulty: 5, titleHe: 'נהג הרים', subtitleHe: 'הובלות בכביש הררי בערפל', icon: '⛰️', route: 'mountain', weather: 'fog', traffic: 'normal', jobKinds: ['cargo'], jobsToPass: 3, learnHe: 'עיקולים, עליות וירידות, ראות נמוכה, קו הפרדה רצוף' },
];

/**
 * שלב בונוס מתקדם — אחרי שלומדים את כללי הנהיגה הרגילים בעיר (שלב 3).
 * לא חובה לטסט, ולא נספר ב"כל השלבים".
 *   6.1 קריאת חירום: נוהגים ברכב ביטחון (אמבולנס) עם סירנה ואורות
 *   6.2 פינוי דרך: נוהגים ברכב פרטי, ואמבולנס מתקרב מאחור
 */
export const BONUS_LEVEL: CareerLevel = {
  id: 'emergency', area: 'downtown', difficulty: 3, titleHe: 'רכב ביטחון ופינוי דרך', subtitleHe: 'קריאת חירום באמבולנס, ופינוי דרך לאמבולנס ברכב פרטי', icon: '🚑',
  route: 'city', weather: 'day', traffic: 'normal', jobKinds: ['delivery'], jobsToPass: 2,
  learnHe: 'מה מותר לרכב ביטחון בתפקיד (ובאילו תנאים), ומה חייב נהג פרטי כשרכב חירום מתקרב', bonus: true,
};
/** אחרי איזה שלב (אינדקס ב-LEVELS) נפתח הבונוס */
export const BONUS_UNLOCK_AFTER = 2;

/** כל השלבים שאפשר לשחק (הרגילים + הבונוס) — לחיפוש לפי id */
export const ALL_LEVELS: CareerLevel[] = [...LEVELS, BONUS_LEVEL];

/** מחירי רכבים במוסך (ההאצ'בק כבר שלך) */
export const VEHICLE_PRICES: Record<VehicleId, number> = { hatchback: 0, sedan: 3500, van: 4000, suv: 5000, pickup: 5500, sport: 9000 };

export const TEST_FEE = 400;
export const START_MONEY = 500;

export interface ShiftRecord {
  at: number;
  titleHe: string;
  net: number;
  jobs: number;
  fines: number;
}

export interface CareerState {
  money: number;
  /** עבודות שנספרו בכל שלב */
  jobsDone: Record<string, number>;
  ownedVehicles: VehicleId[];
  theoryPassed: boolean;
  /** האם לדרוש מעבר מבחן תיאוריה מדומה לפני הטסט (החלטת המורה; ברירת מחדל: לא) */
  requireTheory: boolean;
  /** אורך הטסט: קצר (~7 דק׳) או מלא (15–20 דק׳) */
  examLength: 'short' | 'full';
  licensed: boolean;
  testAttempts: number;
  history: ShiftRecord[];
  /** הדוח של הטסט האחרון */
  lastTest?: TestEvaluation & { at: number };
  /** נקודות ניסיון (XP) — על כל עבודה, לפי נהיגה בטוחה */
  xp: number;
}

/** דרגות ניסיון: כמה XP צריך לכל דרגה */
export const RANKS = [
  { xp: 0, titleHe: 'טירון' },
  { xp: 60, titleHe: 'שליח צעיר' },
  { xp: 150, titleHe: 'נהג אחראי' },
  { xp: 300, titleHe: 'נהג מנוסה' },
  { xp: 500, titleHe: 'נהג ותיק' },
  { xp: 800, titleHe: 'מקצוען' },
] as const;

/** XP לעבודה לפי הכוכבים: נהיגה בטוחה שווה יותר */
export const XP_FOR_STARS: Record<1 | 2 | 3, number> = { 1: 5, 2: 15, 3: 30 };

const INITIAL: CareerState = {
  money: START_MONEY,
  jobsDone: {},
  ownedVehicles: ['hatchback'],
  theoryPassed: false,
  requireTheory: false,
  examLength: 'full',
  licensed: false,
  testAttempts: 0,
  history: [],
  xp: 0,
};

export class Career {
  private listeners = new Set<() => void>();
  state: CareerState;

  constructor() {
    this.state = Career.load();
  }

  /** קריירה של תלמיד (ברירת מחדל: הפעיל). שמירות ישנות — משלימים שדות חדשים */
  static load(studentId?: string): CareerState {
    return { ...INITIAL, ...Storage.load(Storage.studentKey(STORAGE_KEYS.career, studentId), INITIAL) };
  }

  /** אחרי החלפת תלמיד */
  reload(): void {
    this.state = Career.load();
    this.listeners.forEach((fn) => fn());
  }

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  private commit(patch: Partial<CareerState>): void {
    this.state = { ...this.state, ...patch };
    Storage.save(Storage.studentKey(STORAGE_KEYS.career), this.state);
    this.listeners.forEach((fn) => fn());
  }

  // ───────── שלבים ─────────

  jobsIn(level: CareerLevel): number {
    return this.state.jobsDone[level.id] ?? 0;
  }

  isLevelDone(level: CareerLevel): boolean {
    return this.jobsIn(level) >= level.jobsToPass;
  }

  /** שלב פתוח = הראשון, או שהשלב שלפניו הושלם */
  isUnlocked(index: number): boolean {
    return index === 0 || this.isLevelDone(LEVELS[index - 1]);
  }

  /** שלב הבונוס נפתח אחרי שלב 3 (כללי הנהיגה בעיר) */
  get isBonusUnlocked(): boolean {
    return this.isLevelDone(LEVELS[BONUS_UNLOCK_AFTER]);
  }

  // ───────── אזורים ─────────

  isAreaOpen(area: Area): boolean {
    return this.isUnlocked(area.unlockLevel);
  }

  /** מסלול פתוח בנהיגה חופשית = יש אזור פתוח עם המסלול הזה */
  isRouteOpen(route: RouteKind): boolean {
    return AREAS.some((a) => a.route === route && this.isAreaOpen(a));
  }

  areaOf(level: CareerLevel): Area {
    return AREAS.find((a) => a.id === level.area)!;
  }

  /** מה נפתח בין שני מצבים (לחדשות אחרי משמרת) */
  static unlockedBetween(before: Record<string, number>, after: Record<string, number>): { levels: CareerLevel[]; areas: Area[] } {
    const done = (jobs: Record<string, number>, i: number) => i === 0 || (jobs[LEVELS[i - 1].id] ?? 0) >= LEVELS[i - 1].jobsToPass;
    const levels = LEVELS.filter((_, i) => !done(before, i) && done(after, i));
    if (!done(before, BONUS_UNLOCK_AFTER + 1) && done(after, BONUS_UNLOCK_AFTER + 1)) levels.push(BONUS_LEVEL);
    const areas = AREAS.filter((a) => !done(before, a.unlockLevel) && done(after, a.unlockLevel));
    return { levels, areas };
  }

  get allLevelsDone(): boolean {
    return LEVELS.every((l) => this.isLevelDone(l));
  }

  /** השלב הבא שצריך לעבוד עליו */
  get currentLevelIndex(): number {
    const i = LEVELS.findIndex((l) => !this.isLevelDone(l));
    return i < 0 ? LEVELS.length - 1 : i;
  }

  // ───────── ניסיון ─────────

  /** הדרגה הנוכחית, והדרגה הבאה (null = הדרגה הגבוהה ביותר) */
  static rankOf(xp: number): { index: number; titleHe: string; from: number; next: { xp: number; titleHe: string } | null } {
    let index = 0;
    RANKS.forEach((r, i) => {
      if (xp >= r.xp) index = i;
    });
    const next = RANKS[index + 1] ?? null;
    return { index, titleHe: RANKS[index].titleHe, from: RANKS[index].xp, next: next ? { xp: next.xp, titleHe: next.titleHe } : null };
  }

  /** צבע (עיצוב) פתוח? חלק מהצבעים נפתחים רק בדרגת נהג גבוהה */
  colorUnlocked(id: CarColorId): boolean {
    return (CAR_COLORS[id]?.rank ?? 0) <= Career.rankOf(this.state.xp).index;
  }

  // ───────── טסט ─────────

  /** מה חסר כדי לגשת לטסט (רשימה ריקה = אפשר) */
  testBlockers(): string[] {
    const out: string[] = [];
    if (!this.allLevelsDone) out.push('להשלים את שלבי הליבה של משחק הנהיגה');
    if (this.state.requireTheory && !this.state.theoryPassed) out.push('לעבור מבחן תיאוריה במרכז הבחינות');
    if (this.state.money < TEST_FEE) out.push(`אגרת טסט: ₪${TEST_FEE} (יש לך ₪${Math.round(this.state.money)})`);
    return out;
  }

  payTestFee(): boolean {
    if (this.testBlockers().length) return false;
    this.commit({ money: this.state.money - TEST_FEE, testAttempts: this.state.testAttempts + 1 });
    return true;
  }

  setTestOptions(patch: Partial<Pick<CareerState, 'requireTheory' | 'examLength'>>): void {
    this.commit(patch);
  }

  markTheoryPassed(): void {
    if (!this.state.theoryPassed) this.commit({ theoryPassed: true });
  }

  // ───────── משמרת ─────────

  /** מחיל את דוח המשמרת: כסף, עבודות שנספרו, היסטוריה, ורישיון אם עבר טסט */
  applyShift(report: ShiftReport): { levels: CareerLevel[]; areas: Area[] } {
    const s = report.session;
    const before = this.state.jobsDone;
    const jobsDone = { ...this.state.jobsDone };
    if (s.kind === 'career') jobsDone[s.levelId] = (jobsDone[s.levelId] ?? 0) + report.countedJobs;
    const title = s.kind === 'career' ? s.levelTitle : s.kind === 'test' ? 'טסט נהיגה' : 'נסיעה';
    const record: ShiftRecord = { at: Date.now(), titleHe: title, net: report.net, jobs: report.jobs.length, fines: report.fines.length };
    this.commit({
      // קנסות לא מכניסים לחוב: אפשר תמיד להמשיך לעבוד (ללמוד מטעויות בלי עונש מתסכל)
      money: Math.max(0, Math.round(this.state.money + report.net)),
      jobsDone,
      xp: this.state.xp + report.jobs.reduce((sum, j) => sum + (j.xp ?? 0), 0),
      licensed: this.state.licensed || !!report.test?.passed,
      history: [record, ...this.state.history].slice(0, 12),
      lastTest: report.test?.evaluation ? { ...report.test.evaluation, at: Date.now() } : this.state.lastTest,
    });
    return Career.unlockedBetween(before, jobsDone);
  }

  // ───────── מוסך ─────────

  owns(id: VehicleId): boolean {
    return this.state.ownedVehicles.includes(id);
  }

  buy(id: VehicleId): boolean {
    const price = VEHICLE_PRICES[id];
    if (this.owns(id) || this.state.money < price) return false;
    this.commit({ money: this.state.money - price, ownedVehicles: [...this.state.ownedVehicles, id] });
    return true;
  }

  reset(): void {
    this.commit({ ...INITIAL, jobsDone: {}, history: [], lastTest: undefined, xp: 0 });
  }
}

/** מופע יחיד לכל האפליקציה */
export const career = new Career();
