/**
 * CityNavigator — "הווייז" של העיר: מחשב מסלול ברשת הרחובות ונותן הוראות.
 *
 * הרשת: צומת (i, j) נמצא בעולם ב- (170·i, 170·j).
 * כיוונים (בעולם): 0 = צפון (Z שלילי), 1 = מזרח (X חיובי), 2 = דרום, 3 = מערב.
 * ימינה מכיוון d = (d+1)%4, שמאלה = (d+3)%4, פרסה = (d+2)%4.
 *
 * האלגוריתם: דייקסטרה על "מצבים" = (צומת, הכיוון שבו הגענו אליו).
 * כך אפשר לתת "מחיר" לפניות (פנייה שמאלה יקרה מנסיעה ישר) ולאסור פניית פרסה
 * בצומת מרומזר — מותר להסתובב רק בכיכר.
 *
 * הקובץ לא תלוי ב-three.js — אפשר לבדוק אותו בבדיקות יחידה.
 */

export type Dir = 0 | 1 | 2 | 3;
export type NavTurn = 'straight' | 'right' | 'left' | 'uturn';
export type NavJunctionKind = 'lights' | 'roundabout' | 'stop';
/** האם מותר לצאת מצומת (i, j) בכיוון d (רחוב חד-סטרי) */
export type CanGo = (i: number, j: number, d: Dir) => boolean;
/** האם הפנייה אסורה (תמרור "אין פנייה") למי שמגיע לצומת (i, j) בכיוון dIn */
export type TurnBanned = (i: number, j: number, dIn: Dir, turn: NavTurn) => boolean;

export const DIR_VEC: Record<Dir, { x: number; z: number }> = {
  0: { x: 0, z: -1 },
  1: { x: 1, z: 0 },
  2: { x: 0, z: 1 },
  3: { x: -1, z: 0 },
};

const TURN_DELTA: Record<NavTurn, number> = { straight: 0, right: 1, uturn: 2, left: 3 };
/** "מחיר" של כל פנייה במטרים — כדי שהמסלול יעדיף לנסוע ישר */
const TURN_COST: Record<NavTurn, number> = { straight: 0, right: 12, left: 30, uturn: 70 };

export const turnDir = (d: Dir, t: NavTurn): Dir => ((d + TURN_DELTA[t]) % 4) as Dir;
export const rightOf = (d: Dir) => DIR_VEC[turnDir(d, 'right')];

/** יעד: נקודה ברחוב, אחרי הצומת A, בנסיעה בכיוון d, בצד ימין של הכביש */
export interface NavTarget {
  i: number;
  j: number;
  d: Dir;
  /** כמה מטרים אחרי מרכז הצומת A */
  along: number;
}

/** איפה הנהג: הצומת הבא שלו, הכיוון, והמרחק אליו */
export interface NavStart {
  i: number;
  j: number;
  d: Dir;
  distance: number;
}

export interface NavStep {
  i: number;
  j: number;
  kind: NavJunctionKind;
  turn: NavTurn;
  /** הכיוון שיוצאים בו מהצומת */
  out: Dir;
  /** מרחק מהנהג עד מרכז הצומת */
  distance: number;
}

export interface NavRoute {
  steps: NavStep[];
  /** מרחק כולל עד היעד */
  total: number;
  /** נקודות המסלול בעולם (לציור במפה): צמתים ואז היעד */
  points: { x: number; z: number }[];
}

export class CityNavigator {
  /** חסימות זמניות שהניווט יודע עליהן (עבודות בכביש): true = אסור לצאת מ-(i, j) בכיוון d */
  closures: CanGo | null = null;

  constructor(
    readonly block: number,
    private kindAt: (i: number, j: number) => NavJunctionKind,
    /** חוקי חד-סטרי (בלי — הכול דו-סטרי) */
    private canGo: CanGo = () => true,
    /** איסורי פנייה (בלי — מותר לפנות בכל מקום) */
    private banned: TurnBanned = () => false,
  ) {}

  /** מיקום היעד בעולם (בהיסט lateral ימינה ממרכז הכביש) */
  targetPoint(t: NavTarget, lateral: number): { x: number; z: number } {
    const v = DIR_VEC[t.d], r = rightOf(t.d);
    return { x: t.i * this.block + v.x * t.along + r.x * lateral, z: t.j * this.block + v.z * t.along + r.z * lateral };
  }

  /** מיקום ביחס ליעד: כמה מטרים אחרי צומת A לאורך הרחוב, וכמה ימינה */
  relativeTo(t: NavTarget, x: number, z: number): { along: number; lat: number } {
    const v = DIR_VEC[t.d], r = rightOf(t.d);
    const dx = x - t.i * this.block, dz = z - t.j * this.block;
    return { along: dx * v.x + dz * v.z, lat: dx * r.x + dz * r.z };
  }

  /**
   * הצומת הבא של נהג שנוסע ברחוב בכיוון d.
   * (צומת שכבר עברנו את המרכז שלו לא נחשב "הבא")
   */
  nextJunction(x: number, z: number, d: Dir): NavStart {
    const B = this.block;
    let i = Math.round(x / B), j = Math.round(z / B);
    if (d === 0) j = Math.floor((z + 2) / B);
    if (d === 2) j = Math.ceil((z - 2) / B);
    if (d === 1) i = Math.ceil((x - 2) / B);
    if (d === 3) i = Math.floor((x + 2) / B);
    const distance = d % 2 === 0 ? Math.abs(z - j * B) : Math.abs(x - i * B);
    return { i, j, d, distance };
  }

  /** מחשב את המסלול הקצר מהנהג ליעד (null אם אין) */
  plan(start: NavStart, target: NavTarget, carX: number, carZ: number, opts: { ignoreOneWay?: boolean; closures?: CanGo | null } = {}): NavRoute | null {
    const oneWay: CanGo = opts.ignoreOneWay ? () => true : this.canGo;
    const closed = opts.closures !== undefined ? opts.closures : this.closures;
    const canGo: CanGo = closed ? (i, j, d) => oneWay(i, j, d) && !closed(i, j, d) : oneWay;
    const B = this.block;
    const ji = (i: number, j: number) => ({ x: i * B, z: j * B });
    const dest = this.targetPoint(target, 0);

    // כבר ברחוב של היעד, בכיוון הנכון, והיעד עוד לפנינו → פשוט ממשיכים ישר
    const A = { i: start.i - DIR_VEC[start.d].x, j: start.j - DIR_VEC[start.d].z };
    if (A.i === target.i && A.j === target.j && start.d === target.d) {
      const rel = this.relativeTo(target, carX, carZ);
      // (כולל "בתוך המלבן" — עד 6 מ' אחרי מרכז היעד)
      if (rel.along < target.along + 6) {
        return { steps: [], total: Math.max(0, target.along - rel.along), points: [{ x: carX, z: carZ }, dest] };
      }
    }

    // דייקסטרה (הרשת קטנה — מספיק תור פשוט)
    const pad = 2;
    const iMin = Math.min(start.i, target.i) - pad, iMax = Math.max(start.i, target.i) + pad;
    const jMin = Math.min(start.j, target.j) - pad, jMax = Math.max(start.j, target.j) + pad;
    type Node = { i: number; j: number; d: Dir; cost: number; prev: string | null; turn: NavTurn | null };
    const key = (i: number, j: number, d: Dir) => `${i},${j},${d}`;
    const nodes = new Map<string, Node>();
    const open: string[] = [];
    const startKey = key(start.i, start.j, start.d);
    nodes.set(startKey, { i: start.i, j: start.j, d: start.d, cost: start.distance, prev: null, turn: null });
    open.push(startKey);
    const done = new Set<string>();
    let best: { cost: number; from: string; turn: NavTurn } | null = null;

    while (open.length) {
      open.sort((a, b) => nodes.get(a)!.cost - nodes.get(b)!.cost);
      const k = open.shift()!;
      if (done.has(k)) continue;
      done.add(k);
      const n = nodes.get(k)!;
      if (best && n.cost >= best.cost) break;
      const kind = this.kindAt(n.i, n.j);
      for (const turn of ['straight', 'right', 'left', 'uturn'] as NavTurn[]) {
        if (turn === 'uturn' && kind !== 'roundabout') continue; // פרסה רק בכיכר
        const out = turnDir(n.d, turn);
        if (!canGo(n.i, n.j, out)) continue; // "אין כניסה"
        if (!opts.ignoreOneWay && this.banned(n.i, n.j, n.d, turn)) continue; // "אין פנייה"
        const cost = n.cost + TURN_COST[turn];
        // הגענו: יוצאים מצומת A בכיוון של היעד
        if (n.i === target.i && n.j === target.j && out === target.d) {
          const c = cost + target.along;
          if (!best || c < best.cost) best = { cost: c, from: k, turn };
          continue;
        }
        const ni = n.i + DIR_VEC[out].x, nj = n.j + DIR_VEC[out].z;
        if (ni < iMin || ni > iMax || nj < jMin || nj > jMax) continue;
        const nk = key(ni, nj, out);
        const c = cost + B;
        const old = nodes.get(nk);
        if (!old || c < old.cost) {
          nodes.set(nk, { i: ni, j: nj, d: out, cost: c, prev: k, turn });
          open.push(nk);
        }
      }
    }
    if (!best) return null;

    // משחזרים את המסלול מהסוף להתחלה
    const steps: NavStep[] = [];
    let k: string | null = best.from;
    let turn: NavTurn = best.turn;
    while (k) {
      const n: Node = nodes.get(k)!;
      steps.unshift({ i: n.i, j: n.j, kind: this.kindAt(n.i, n.j), turn, out: turnDir(n.d, turn), distance: n.cost });
      if (n.turn) turn = n.turn;
      k = n.prev;
    }
    // המרחק לכל צומת בלי "מחירי הפניות" — מרחק אמיתי בדרך
    let along = start.distance;
    steps.forEach((s, idx) => {
      if (idx > 0) along += B;
      s.distance = along;
    });
    const points = [{ x: carX, z: carZ }, ...steps.map((s) => ji(s.i, s.j)), dest];
    return { steps, total: along + target.along, points };
  }

  /** הוראה בעברית לצומת אחד */
  static instruction(step: Pick<NavStep, 'kind' | 'turn'>, street?: string): string {
    const to = street && step.turn !== 'straight' && step.turn !== 'uturn' ? ` לרחוב ${street}` : '';
    if (step.kind === 'roundabout') {
      const exit = { right: 'הראשונה', straight: 'השנייה', left: 'השלישית', uturn: 'הרביעית (סיבוב פרסה)' }[step.turn];
      return `בכיכר, צא ביציאה ${exit}${to}`;
    }
    return { straight: 'המשך ישר בצומת', right: 'פנה ימינה', left: 'פנה שמאלה', uturn: 'בצע פניית פרסה' }[step.turn] + to;
  }

  /**
   * באיזה נתיב צריך להיות לפני הצומת (או null אם לא משנה).
   * road: כמה נתיבים לכל כיוון, והאם הרחוב שנוסעים בו חד-סטרי
   */
  static laneHint(step: Pick<NavStep, 'kind' | 'turn'>, road: { lanes: number; oneWay: boolean } = { lanes: 2, oneWay: false }): string | null {
    if (road.oneWay) {
      if (step.turn === 'right') return 'חד-סטרי: היצמד לצד הימני';
      if (step.turn === 'left') return 'חד-סטרי: עבור לצד השמאלי של הכביש';
      return null;
    }
    if (road.lanes === 1) {
      if (step.turn === 'right') return 'היצמד לימין';
      if (step.turn === 'left' || step.turn === 'uturn') return 'התקרב לקו האמצע (בלי לחצות אותו)';
      return null;
    }
    if (step.turn === 'right') return 'היצמד לנתיב הימני';
    if (step.turn === 'left' || step.turn === 'uturn') return 'עבור לנתיב השמאלי';
    return null;
  }
}
