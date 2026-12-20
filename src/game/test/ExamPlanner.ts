import type { CityPlan, ControlKind, PlanDir } from '../world/CityPlan';
import { DIR_VEC, turnDir, type Dir, type NavTurn } from '../missions/CityNavigator';

/** שמונת השלבים של הטסט, לפי הסדר */
export type ExamStageId = 'leaveParking' | 'turns' | 'oneWay' | 'yieldJunction' | 'crosswalk' | 'roundabout' | 'merge' | 'parkLegal';

export const EXAM_STAGES: { id: ExamStageId; n: number; titleHe: string; icon: string }[] = [
  { id: 'leaveParking', n: 1, titleHe: 'יציאה ממקום חנייה', icon: '🅿️' },
  { id: 'turns', n: 2, titleHe: 'פנייה ימינה ושמאלה', icon: '↪️' },
  { id: 'oneWay', n: 3, titleHe: 'נסיעה ברחוב חד-סטרי', icon: '⬆️' },
  { id: 'yieldJunction', n: 4, titleHe: 'צומת עם מתן זכות קדימה', icon: '🛑' },
  { id: 'crosswalk', n: 5, titleHe: 'מעבר חצייה', icon: '🚸' },
  { id: 'roundabout', n: 6, titleHe: 'כיכר', icon: '🔄' },
  { id: 'merge', n: 7, titleHe: 'השתלבות בתנועה', icon: '🔀' },
  { id: 'parkLegal', n: 8, titleHe: 'עצירה במקום מותר', icon: '📍' },
];

/** מצב בניווט: מגיעים לצומת (i, j) בנסיעה בכיוון d */
export interface ExamState {
  i: number;
  j: number;
  d: Dir;
}

/** צעד אחד במסלול הטסט = מה עושים בצומת אחד */
export interface ExamMove {
  i: number;
  j: number;
  /** כיוון ההגעה לצומת */
  din: Dir;
  turn: NavTurn;
  out: Dir;
  kind: ControlKind;
  /** מגיעים מהרחוב שיש בו תמרור "עצור" */
  stopIn: boolean;
  /** יוצאים לרחוב חד-סטרי */
  intoOneWay: boolean;
  /** איזה שלב נבדק בצומת הזה (null = נסיעה בין השלבים) */
  stage: ExamStageId | null;
}

/** דרישה אחת במסלול: צומת שבו קורה משהו מסוים */
export type ExamReq = 'turnRight' | 'turnLeft' | 'oneWay' | 'yieldJunction' | 'crosswalk' | 'roundabout' | 'merge';

export const ALL_REQS: ExamReq[] = ['turnRight', 'turnLeft', 'oneWay', 'yieldJunction', 'crosswalk', 'roundabout', 'merge'];

const STAGE_OF: Record<ExamReq, ExamStageId> = {
  turnRight: 'turns',
  turnLeft: 'turns',
  oneWay: 'oneWay',
  yieldJunction: 'yieldJunction',
  crosswalk: 'crosswalk',
  roundabout: 'roundabout',
  merge: 'merge',
};

export interface ExamPlanOptions {
  /** כמה צמתים "סתם" (נסיעה לפי הוראות) לפחות / לכל היותר בין שני שלבים */
  minGap: number;
  maxGap: number;
  random?: () => number;
}

/** אורך הטסט: קצר (~6–8 דק') או מלא (15–20 דק', כמו בהצעה) */
export const EXAM_LENGTH: Record<'short' | 'full', ExamPlanOptions> = {
  short: { minGap: 0, maxGap: 2 },
  full: { minGap: 3, maxGap: 5 },
};

const key = (i: number, j: number) => `${i},${j}`;

/**
 * ExamPlanner — מתכנן את מסלול הטסט ברשת הרחובות של אזור הטסט,
 * כך שהשלבים יופיעו לפי הסדר:
 *   פנייה ימינה + שמאלה (ברמזור) → כניסה לחד-סטרי → בסופו צומת "עצור" (זכות קדימה)
 *   → מעבר חצייה (צומת שבו אנחנו בכביש הראשי) → כיכר → "עצור" ופנייה ימינה לכביש ראשי (השתלבות)
 * ובין השלבים — כמה צמתים של "נסיעה לפי הוראות" (לפי אורך הטסט).
 *
 * חיפוש לעומק (DFS) עם תקציב; לא חוזרים לאותו צומת פעמיים.
 * מחלקה טהורה — בלי three.js.
 */
export class ExamPlanner {
  private budget = 0;

  constructor(private plan: CityPlan) {}

  /** מה קורה בצומת אם עושים בו turn (או null אם אסור) */
  move(s: ExamState, turn: NavTurn): ExamMove | null {
    if (turn === 'uturn') return null;
    const out = turnDir(s.d, turn);
    const p = this.plan;
    if (!p.canGo(s.i, s.j, out as PlanDir)) return null;
    if (p.isBanned(s.i, s.j, s.d as PlanDir, turn)) return null;
    const kind = p.control(s.i, s.j);
    const axisIn = s.d % 2 === 0 ? 'ns' : 'ew';
    const stopIn = kind === 'stop' && p.stopAxis(s.i, s.j) === axisIn;
    const intoOneWay = (out % 2 === 0 ? p.oneWay('ns', s.i) : p.oneWay('ew', s.j)) !== null;
    return { i: s.i, j: s.j, din: s.d, turn, out, kind, stopIn, intoOneWay, stage: null };
  }

  /** האם הצעד מקיים דרישה */
  satisfies(m: ExamMove, req: ExamReq): boolean {
    switch (req) {
      case 'turnRight':
        return m.kind === 'lights' && m.turn === 'right';
      case 'turnLeft':
        return m.kind === 'lights' && m.turn === 'left';
      case 'oneWay':
        return m.intoOneWay && m.turn !== 'straight' && !m.stopIn;
      case 'yieldJunction':
        // בסוף הרחוב החד-סטרי: "עצור", וממשיכים ישר או שמאלה (חוצים את הכביש הראשי)
        return m.stopIn && (m.turn === 'straight' || m.turn === 'left');
      case 'crosswalk':
        // צומת שבו אנחנו בכביש הראשי (בלי "עצור") — עוברים ישר את מעבר החצייה
        return m.kind !== 'roundabout' && !m.stopIn && m.turn === 'straight';
      case 'roundabout':
        return m.kind === 'roundabout';
      case 'merge':
        // "עצור" ופנייה ימינה לכביש ראשי דו-סטרי עם תנועה
        return m.stopIn && m.turn === 'right' && !m.intoOneWay;
    }
  }

  static next(m: ExamMove): ExamState {
    const v = DIR_VEC[m.out];
    return { i: m.i + v.x, j: m.j + v.z, d: m.out };
  }

  /**
   * מתכנן מסלול מ-start שמקיים את reqs לפי הסדר. אחרי הדרישה האחרונה מוסיפים
   * `tail` צמתים של המשך נסיעה (לשלב העצירה). null = לא נמצא מסלול.
   */
  planRoute(start: ExamState, reqs: ExamReq[], opts: ExamPlanOptions, tail = 2): ExamMove[] | null {
    const rnd = opts.random ?? Math.random;
    for (let attempt = 0; attempt < 4; attempt++) {
      // אם לא מצאנו — מרחיבים קצת את הטווח
      const o = { ...opts, maxGap: opts.maxGap + attempt, minGap: Math.max(0, opts.minGap - (attempt >= 2 ? 1 : 0)) };
      this.budget = 30000;
      const out: ExamMove[] = [];
      const visited = new Set<string>([key(start.i, start.j)]);
      if (this.dfs(start, reqs, 0, 0, o, rnd, out, visited)) {
        // המשך נסיעה אחרי השלב האחרון
        let s = ExamPlanner.next(out[out.length - 1]);
        for (let k = 0; k < tail; k++) {
          const m = this.move(s, 'straight') ?? this.move(s, 'right') ?? this.move(s, 'left');
          if (!m) break;
          out.push(m);
          s = ExamPlanner.next(m);
        }
        return out;
      }
    }
    return null;
  }

  private dfs(s: ExamState, reqs: ExamReq[], r: number, gap: number, o: ExamPlanOptions, rnd: () => number, out: ExamMove[], visited: Set<string>): boolean {
    if (r >= reqs.length) return true;
    if (--this.budget <= 0) return false;
    const req = reqs[r];
    // זכות קדימה חייבת להיות מיד בסוף הרחוב החד-סטרי
    const forcedNow = req === 'yieldJunction' && r > 0 && reqs[r - 1] === 'oneWay';
    const turns: NavTurn[] = shuffle(['straight', 'right', 'left'], rnd);
    // צעדים שמקיימים את הדרישה — קודם; אחר כך "מילוי" (ישר קודם)
    const moves = turns.map((t) => this.move(s, t)).filter((m): m is ExamMove => !!m && !visited.has(key(ExamPlanner.next(m).i, ExamPlanner.next(m).j)));
    const canFill = !forcedNow && gap < o.maxGap;
    const mayHit = forcedNow || gap >= o.minGap;
    if (mayHit) {
      for (const m of moves) {
        if (!this.satisfies(m, req)) continue;
        if (this.tryStep(m, STAGE_OF[req], reqs, r + 1, 0, o, rnd, out, visited)) return true;
      }
    }
    if (canFill) {
      const fill = [...moves].sort((a, b) => (a.turn === 'straight' ? 0 : 1) - (b.turn === 'straight' ? 0 : 1) || (rnd() < 0.5 ? -1 : 1));
      for (const m of fill) {
        // מילוי לא "מבזבז" שלב שעוד לא הגיע (כיכר / חד-סטרי באמצע הדרך זה בסדר, אבל לא פנייה לחד-סטרי לפני הזמן)
        if (m.intoOneWay && m.turn !== 'straight' && reqs.slice(r).includes('oneWay')) continue;
        if (this.tryStep(m, null, reqs, r, gap + 1, o, rnd, out, visited)) return true;
      }
    }
    return false;
  }

  private tryStep(m: ExamMove, stage: ExamStageId | null, reqs: ExamReq[], r: number, gap: number, o: ExamPlanOptions, rnd: () => number, out: ExamMove[], visited: Set<string>): boolean {
    const n = ExamPlanner.next(m);
    const k = key(n.i, n.j);
    visited.add(k);
    out.push({ ...m, stage });
    if (this.dfs(n, reqs, r, gap, o, rnd, out, visited)) return true;
    out.pop();
    visited.delete(k);
    return false;
  }

  /** הדרישות שעוד לא קוימו (לתכנון מחדש אחרי פנייה לא לפי ההוראה) */
  static remaining(done: Set<ExamReq>): ExamReq[] {
    return ALL_REQS.filter((r) => !done.has(r));
  }

  static reqOf(m: ExamMove, planner: ExamPlanner): ExamReq | null {
    if (!m.stage) return null;
    for (const r of ALL_REQS) if (STAGE_OF[r] === m.stage && planner.satisfies(m, r)) return r;
    return null;
  }
}

function shuffle<T>(xs: T[], rnd: () => number): T[] {
  const a = [...xs];
  for (let k = a.length - 1; k > 0; k--) {
    const r = Math.floor(rnd() * (k + 1));
    [a[k], a[r]] = [a[r], a[k]];
  }
  return a;
}
