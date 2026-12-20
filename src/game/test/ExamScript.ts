import { CityNavigator, DIR_VEC, type Dir, type NavTurn } from '../missions/CityNavigator';
import type { NavInstruction, ViolationKind } from '../../types';
import { ALL_REQS, EXAM_STAGES, ExamPlanner, type ExamMove, type ExamPlanOptions, type ExamReq, type ExamStageId, type ExamState } from './ExamPlanner';

export type StageStatus = 'pending' | 'active' | 'passed' | 'failed' | 'skipped';

/** התוצאה של שלב אחד בטסט */
export interface StageResult {
  id: ExamStageId;
  n: number;
  titleHe: string;
  icon: string;
  status: StageStatus;
  /** החלטות נכונות */
  good: string[];
  /** שגיאות */
  bad: string[];
  /** אירועים מסוכנים */
  danger: string[];
}

/** הודעות שלא שייכות לשלב מסוים (נסיעה בין השלבים) */
export interface GeneralNotes {
  good: string[];
  bad: string[];
  danger: string[];
}

/** עבירות שנחשבות "אירוע מסוכן" (ולא רק שגיאה) */
const DANGER: Partial<Record<ViolationKind, true>> = {
  collision: true,
  pedestrian: true,
  redLight: true,
  unsafePass: true,
  yield: true,
  turnYield: true,
  noEntry: true,
  wrongWay: true,
  emergencyYield: true,
};

/** עבירות של "הצומת עצמו" (בסוף הרחוב החד-סטרי) — שייכות לשלב זכות הקדימה */
const AT_JUNCTION: Partial<Record<ViolationKind, true>> = { stopSign: true, yield: true, turnYield: true };

const PARK_ASK_AFTER_M = 45;

/**
 * ExamScript — "התסריט" של טסט הנהיגה: 8 שלבים לפי הסדר.
 *
 *   1. יציאה ממקום חנייה (מפרץ חנייה בצד הדרך)
 *   2. פנייה ימינה ושמאלה · 3. רחוב חד-סטרי · 4. צומת "עצור" (זכות קדימה)
 *   5. מעבר חצייה · 6. כיכר · 7. השתלבות בכביש ראשי · 8. עצירה במקום מותר
 *
 * יודע מה ההוראה הבאה, מתי שלב מתחיל ונגמר, ולאיזה שלב שייכת כל הערה.
 * פנייה שלא לפי ההוראה אינה עבירה: מתכננים מחדש את השלבים שנשארו.
 * מחלקה טהורה (בלי three.js) — DrivingMode מזין אותה.
 */
export class ExamScript {
  readonly stages: StageResult[] = EXAM_STAGES.map((s) => ({ ...s, status: 'pending', good: [], bad: [], danger: [] }));
  readonly general: GeneralNotes = { good: [], bad: [], danger: [] };
  moves: ExamMove[] = [];
  private idx = 0;
  private done = new Set<ExamReq>();
  /** כמה מטרים נסענו מאז ההשתלבות (לבקשת העצירה) */
  private sinceMerge: number | null = null;
  parkAsked = false;
  /** עברנו את צומת ההשתלבות, וממתינים לסיום הבדיקה שלה */
  mergePending = false;
  finished = false;
  reroutes = 0;

  constructor(
    private planner: ExamPlanner,
    private start: ExamState,
    private opts: ExamPlanOptions,
    private say: (textHe: string) => void,
    private streetName: (i: number, j: number, out: Dir) => string,
  ) {
    this.moves = planner.planRoute(start, ALL_REQS, opts) ?? [];
  }

  /** פתיחת הטסט */
  begin(): void {
    // (את הברכה אומר הבוחן)
    this.stage('leaveParking').status = 'active';
  }

  stage(id: ExamStageId): StageResult {
    return this.stages.find((s) => s.id === id)!;
  }

  /** הצעד הבא במסלול (מאריכים "ישר" אם נגמר) */
  get nextMove(): ExamMove | null {
    if (this.idx >= this.moves.length) this.extend();
    return this.moves[this.idx] ?? null;
  }

  /** השלב שנבדק עכשיו (או null = נסיעה בין השלבים) */
  get activeStage(): ExamStageId | null {
    const a = this.stages.find((s) => s.status === 'active');
    return a ? a.id : null;
  }

  /** האם הטסט "בתוך" שלב שדורש שקט (לא מבקשים עצירת חירום באמצעו) */
  get busy(): boolean {
    const a = this.activeStage;
    return a === 'leaveParking' || a === 'parkLegal' || a === 'merge' || a === 'yieldJunction';
  }

  // ───────── הוראות ─────────

  /** ההוראה לצומת הבא, אם הנהג אכן בדרך אליו */
  instruction(next: { i: number; j: number; d: Dir; distance: number }): NavInstruction | null {
    const m = this.nextMove;
    if (!m || m.i !== next.i || m.j !== next.j || m.din !== next.d) return null;
    const street = this.streetName(m.i, m.j, m.out);
    let textHe = CityNavigator.instruction({ kind: m.kind, turn: m.turn }, street);
    if (m.stage === 'oneWay') textHe += ' (רחוב חד-סטרי)';
    return { turn: m.turn, roundabout: m.kind === 'roundabout', distanceM: next.distance, textHe, laneHe: null };
  }

  // ───────── אירועים מהנהיגה ─────────

  /** יצאנו מהמפרץ ונסענו קצת — שלב 1 נגמר */
  leftParking(): void {
    this.finishStage('leaveParking');
    this.activateNext();
  }

  /**
   * עברנו צומת. turn/out = מה שהנהג עשה בפועל.
   * תואם להוראה → מתקדמים; אחרת → מתכננים מחדש (לא עבירה).
   */
  junctionPassed(i: number, j: number, _turn: NavTurn, out: Dir): 'ok' | 'reroute' {
    if (this.finished) return 'ok';
    const m = this.nextMove;
    if (m && m.i === i && m.j === j && m.out === out) {
      this.idx++;
      if (m.stage) this.completeMove(m);
      this.activateNext();
      return 'ok';
    }
    // לא לפי ההוראה: מתכננים מחדש מהצומת הבא
    this.reroutes++;
    const v = DIR_VEC[out];
    const from: ExamState = { i: i + v.x, j: j + v.z, d: out };
    // הכניסה לחד-סטרי "נספרת" רק יחד עם צומת ה"עצור" שבסופה
    if (this.done.has('oneWay') && !this.done.has('yieldJunction')) this.done.delete('oneWay');
    if (this.active('oneWay')) this.stage('oneWay').status = 'pending';
    const reqs = ExamPlanner.remaining(this.done);
    const plan = reqs.length ? this.planner.planRoute(from, reqs, { ...this.opts, minGap: 0, maxGap: Math.min(this.opts.maxGap, 2) }) : this.planner.planRoute(from, [], this.opts);
    this.moves = plan ?? [];
    this.idx = 0;
    if (!plan) {
      // אין דרך להשלים — מוותרים על מה שנשאר ועוברים לעצירה
      for (const s of this.stages) if (s.status === 'pending' && s.id !== 'parkLegal') s.status = 'skipped';
      this.done = new Set(ALL_REQS);
      this.sinceMerge = 0;
    }
    this.activateNext();
    return 'reroute';
  }

  private completeMove(m: ExamMove): void {
    const req = ExamPlanner.reqOf(m, this.planner);
    if (req) this.done.add(req);
    switch (m.stage) {
      case 'turns':
        if (this.done.has('turnRight') && this.done.has('turnLeft')) this.finishStage('turns');
        break;
      case 'oneWay':
        // השלב נגמר רק בסוף הרחוב (בצומת ה"עצור")
        this.stage('oneWay').status = 'active';
        break;
      case 'yieldJunction':
        this.finishStage('oneWay');
        this.finishStage('yieldJunction');
        break;
      case 'merge':
        // נשאר פעיל עוד כמה שניות: בודקים שהשתלבנו בקצב ובלי לחתוך (mergeSettled)
        this.mergePending = true;
        break;
      default:
        this.finishStage(m.stage!);
    }
  }

  /** סוף בדיקת ההשתלבות → אחרי עוד קצת נסיעה מבקשים לעצור */
  mergeSettled(): void {
    if (!this.mergePending) return;
    this.mergePending = false;
    this.finishStage('merge');
    this.sinceMerge = 0;
  }

  /** הערה מילולית מהנהיגה (משוב טוב/רע) — עם שיוך לשלב לפי התוכן */
  note(textHe: string, good: boolean): void {
    let id = this.activeStage;
    if (id === 'oneWay' && this.active('yieldJunction') && /עצור|זכות קדימה/.test(textHe)) id = 'yieldJunction';
    this.record(good ? 'good' : 'bad', textHe, id);
  }

  /** כל פריים: כמה מטרים נסענו (לבקשת העצירה אחרי ההשתלבות) */
  travel(meters: number): void {
    if (this.sinceMerge === null || this.parkAsked || this.finished) return;
    this.sinceMerge += meters;
    if (this.sinceMerge > PARK_ASK_AFTER_M) {
      this.parkAsked = true;
      this.stage('parkLegal').status = 'active';
      this.say('עכשיו עצור בבקשה במקום מותר בצד ימין, כשתמצא מקום מתאים.');
    }
  }

  /** שלב 8: הנהג עצר אחרי הבקשה */
  parked(okHe: string[], badHe: string[]): void {
    const st = this.stage('parkLegal');
    st.good.push(...okHe);
    st.bad.push(...badHe);
    this.finishStage('parkLegal');
    this.finished = true;
  }

  /** הערה מהנהיגה: לשלב הפעיל, או ל"בין השלבים" */
  record(kind: 'good' | 'bad' | 'danger', textHe: string, stageId: ExamStageId | null = this.activeStage): void {
    const box = stageId ? this.stage(stageId) : this.general;
    if (!box[kind].includes(textHe)) box[kind].push(textHe);
  }

  /** עבירה (מהפנקס) → שגיאה או אירוע מסוכן, בשלב המתאים */
  violation(kind: ViolationKind, textHe: string): void {
    let stageId = this.activeStage;
    // ברחוב החד-סטרי: עבירות של הצומת עצמו → שלב 4, השאר → שלב 3
    if (stageId === 'oneWay' && AT_JUNCTION[kind] && this.active('yieldJunction')) stageId = 'yieldJunction';
    if (stageId === 'yieldJunction' && !AT_JUNCTION[kind] && this.active('oneWay')) stageId = 'oneWay';
    this.record(DANGER[kind] ? 'danger' : 'bad', textHe, stageId);
  }

  /** בכניסה לצומת "עצור": האם נתנו זכות קדימה (ומה היה המרווח) */
  stopEntry(yielded: boolean, minEta: number): void {
    const a = this.activeStage;
    const id: ExamStageId | null = a === 'oneWay' && this.active('yieldJunction') ? 'yieldJunction' : a;
    if (!yielded || (id !== 'yieldJunction' && id !== 'merge')) return;
    const gap = Number.isFinite(minEta) ? ` (הרכב הקרוב היה ${Math.min(9, minEta).toFixed(1)} שנ׳ מהצומת)` : '';
    this.record('good', `נכנסת לצומת רק כשהכביש הראשי היה פנוי${gap}`, id);
  }

  /** הטסט נעצר באמצע (עבירה חמורה / יותר מדי טעויות) */
  abort(): void {
    for (const s of this.stages) {
      if (s.status === 'active') this.finishStage(s.id);
      if (s.status === 'pending') s.status = 'skipped';
    }
    this.finished = true;
  }

  // ───────── עזרים ─────────

  private active(id: ExamStageId): boolean {
    return this.stage(id).status === 'active';
  }

  private finishStage(id: ExamStageId): void {
    const s = this.stage(id);
    if (s.status === 'passed' || s.status === 'failed' || s.status === 'skipped') return;
    s.status = s.bad.length === 0 && s.danger.length === 0 ? 'passed' : 'failed';
  }

  /** השלב של הצומת המתוסרט הבא נהיה "פעיל" */
  private activateNext(): void {
    if (this.stage('leaveParking').status === 'active') return;
    const m = this.moves.slice(this.idx).find((x) => x.stage);
    if (!m || !m.stage || m !== this.moves[this.idx]) {
      // בין השלבים: רק החד-סטרי נשאר פעיל עד הצומת שבסופו
      return;
    }
    const st = this.stage(m.stage);
    if (st.status === 'pending') st.status = 'active';
  }

  /** המסלול נגמר (עוד לא עצרו) — ממשיכים ישר */
  private extend(): void {
    const last = this.moves[this.moves.length - 1];
    const s: ExamState = last ? ExamPlanner.next(last) : this.start;
    const m = this.planner.move(s, 'straight') ?? this.planner.move(s, 'right') ?? this.planner.move(s, 'left');
    if (m) this.moves.push(m);
  }

  /** סיכום: רשימות לכל הדוח */
  summary(): { correct: string[]; errors: string[]; danger: string[] } {
    const tag = (s: StageResult, t: string) => `${s.icon} ${t}`;
    return {
      correct: [...this.stages.flatMap((s) => s.good.map((t) => tag(s, t))), ...this.general.good],
      errors: [...this.stages.flatMap((s) => s.bad.map((t) => tag(s, t))), ...this.general.bad],
      danger: [...this.stages.flatMap((s) => s.danger.map((t) => tag(s, t))), ...this.general.danger],
    };
  }
}
