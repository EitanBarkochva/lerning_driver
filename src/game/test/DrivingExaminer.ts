import type { NavInstruction, ShiftFine, TestEvaluation, TestEvent, TestSkill, TestStageReport, ViolationKind } from '../../types';
import type { ExamStageId } from './ExamPlanner';
import type { ExamScript } from './ExamScript';

/** מה הבוחן "רואה" בכל פריים */
export interface ExaminerFrame {
  speed: number; // מ/ש (חיובי קדימה)
  speedKmh: number;
  limitKmh: number;
  brake: number; // 0..1
  yaw: number;
  /** שניות עד הרכב שלפנינו (null = אין) */
  headway: number | null;
  /** אפשר לבקש עצירת חירום עכשיו (ישר, רחוק מצומת, לא בעצירה) */
  canSurprise: boolean;
}

/** הגבולות של "נהיגה חלקה" — כמו בנוחות הנוסע */
const HARSH_BRAKE = -5.5;
const HARSH_ACCEL = 3.8;
const HARSH_LATERAL = 5;

/** מתי הבוחן אומר "עצירת חירום" (שניות נסיעה מתחילת הטסט) */
const SURPRISE_MIN = 45;
const SURPRISE_MAX = 100;

/** אילו עבירות שייכות לאיזו מיומנות, וכמה נקודות כל אחת מורידה */
const SKILL_OF: Partial<Record<ViolationKind, { skill: TestSkill['id']; penalty: number }>> = {
  speeding: { skill: 'speed', penalty: 20 },
  noSignal: { skill: 'signals', penalty: 15 },
  wrongLane: { skill: 'signals', penalty: 15 },
  solidLine: { skill: 'signals', penalty: 45 },
  redLight: { skill: 'junctions', penalty: 60 },
  yield: { skill: 'junctions', penalty: 60 },
  wrongWay: { skill: 'junctions', penalty: 60 },
  stopSign: { skill: 'junctions', penalty: 60 },
  noEntry: { skill: 'junctions', penalty: 60 },
  unsafePass: { skill: 'distance', penalty: 60 },
  closePass: { skill: 'distance', penalty: 15 },
  turnYield: { skill: 'junctions', penalty: 60 },
  illegalStop: { skill: 'control', penalty: 15 },
  emergencyReckless: { skill: 'junctions', penalty: 70 },
  sirenMisuse: { skill: 'control', penalty: 10 },
  emergencyYield: { skill: 'reaction', penalty: 50 },
  followEmergency: { skill: 'distance', penalty: 25 },
  bannedTurn: { skill: 'junctions', penalty: 50 },
  unsafeReaction: { skill: 'reaction', penalty: 30 },
  unsafeMerge: { skill: 'junctions', penalty: 60 },
  pedestrian: { skill: 'junctions', penalty: 70 },
  collision: { skill: 'control', penalty: 60 },
  offRoad: { skill: 'control', penalty: 20 },
  shoulder: { skill: 'control', penalty: 15 },
  cone: { skill: 'control', penalty: 10 },
  fuel: { skill: 'control', penalty: 10 },
};

const SKILL_TEXT: Record<TestSkill['id'], { titleHe: string; icon: string; goodHe: string; adviceHe: string }> = {
  speed: { titleHe: 'שליטה במהירות', icon: '⏲️', goodHe: 'שמרת על המהירות המותרת לאורך כל הדרך.', adviceHe: 'הסתכל על מד המהירות לפני כל ירידה ואחרי כל פנייה. במבחן אמיתי חריגה קטנה = טעות.' },
  signals: { titleHe: 'איתות ונתיבים', icon: '↔️', goodHe: 'איתתת בזמן ובחרת את הנתיב הנכון לפני הפניות.', adviceHe: 'אתת לפחות 3 שניות לפני כל פנייה והחלפת נתיב, ועבור לנתיב הנכון מוקדם.' },
  junctions: { titleHe: 'צמתים וזכות קדימה', icon: '🚦', goodHe: 'נהגת נכון ברמזורים, בכיכרות ומול הולכי רגל.', adviceHe: 'בכל צומת: האט, הסתכל ימינה-שמאלה-ימינה, ותן זכות קדימה לפני שאתה נכנס.' },
  control: { titleHe: 'שליטה ברכב', icon: '🎯', goodHe: 'הרכב נשאר בתוך הנתיב לאורך כל הטסט.', adviceHe: 'הסתכל רחוק קדימה ולא על מכסה המנוע — ההגה הולך לאן שהעיניים מסתכלות.' },
  smooth: { titleHe: 'נהיגה חלקה', icon: '🌊', goodHe: 'האצות ובלימות רכות — נעים לנסוע איתך.', adviceHe: 'הורד רגל מהגז מוקדם לפני רמזור ופנייה, ובלום בהדרגה במקום ברגע האחרון.' },
  distance: { titleHe: 'שמירת רווח', icon: '📏', goodHe: 'שמרת מרחק בטוח מהרכב שלפניך.', adviceHe: 'כלל 2 השניות: בחר עמוד, וספור "אחת-עשרים-ושתיים" מרגע שהרכב שלפניך עובר אותו.' },
  instructions: { titleHe: 'ביצוע הוראות', icon: '🧭', goodHe: 'ביצעת את ההוראות בדיוק ועצרת במקום הנכון.', adviceHe: 'הקשב להוראה עד הסוף ותכנן את הנתיב מוקדם. פנייה לא נכונה אינה עבירה — אבל מחפזון נולדות טעויות.' },
  reaction: { titleHe: 'עצירת חירום', icon: '🛑', goodHe: 'הגבת מהר ועצרת בשליטה.', adviceHe: 'ברגע של סכנה: רגל ישר לבלם, חזק ויציב, והחזק את ההגה ישר.' },
};

/** מה לתרגל כששלב לא עבר */
const STAGE_ADVICE: Record<ExamStageId, string> = {
  leaveParking: 'יציאה מחנייה: אתת שמאלה, הסתכל במראה ובשטח המת מעל הכתף, וצא רק כשאין רכב קרוב מאחור.',
  turns: 'פניות: היכנס לנתיב הנכון מוקדם, אתת לפחות 3 שניות לפני, האט לפני הפנייה ולא בתוכה.',
  oneWay: 'חד-סטרי: שים לב לתמרור הכחול. לפני פנייה שמאלה עוברים לצד השמאלי של הכביש, ולפני פנייה ימינה — לימני.',
  yieldJunction: 'צומת "עצור": עצירה מלאה לפני הקו, הסתכל שמאלה-ימינה-שמאלה, וכנס רק כשהכביש הראשי פנוי.',
  crosswalk: 'מעבר חצייה: האט כשמתקרבים, חפש הולכי רגל בשני הצדדים, ועצור לפני הקו אם מישהו חוצה או עומד לחצות.',
  roundabout: 'כיכר: האט, תן זכות קדימה לרכב שבתוך הכיכר (משמאל), ואתת ימינה לפני היציאה.',
  merge: 'השתלבות: עצור, חכה לרווח של 3 שניות לפחות, ואחרי הפנייה האץ בנחישות לקצב התנועה.',
  parkLegal: 'עצירה: אתת ימינה, עצור צמוד למדרכה, ובמקום מותר — לפחות 12 מ׳ מצומת ומעבר חצייה.',
};

const DISCLAIMER = 'הטסט הוא סימולציה לימודית ולא מבחן נהיגה רשמי. הוא עוזר לתרגל ולהתכונן — הרישיון ניתן רק במבחן של משרד התחבורה.';

/**
 * DrivingExaminer — הבוחן הווירטואלי בטסט הנהיגה.
 *
 *   • נותן הוראות (ומקריא אותן בקול דרך say) — רק את ההוראה הבאה, בלי מפה ובלי יעד
 *   • מבקש פעם אחת "עצירת חירום!" ומודד זמן תגובה
 *   • מודד ביצועים לאורך כל הנסיעה: מהירות, נהיגה חלקה, רווח, פניות, דיוק עצירה
 *   • בסוף מחשב ציון לכל מיומנות ודוח מסכם (evaluate)
 *
 * המחלקה לא תלויה ב-three.js או ב-React — DrivingMode מזין אותה כל פריים.
 */
export class DrivingExaminer {
  private clock = 0;
  private moveTime = 0;
  private overLimitTime = 0;
  private closeTime = 0;
  private fastTime = 0;
  private distanceM = 0;
  private harsh = 0;
  private harshCooldown = 0;
  private lastSpeed = 0;
  private lastYaw = 0;
  private turns = 0;
  private turnsGood = 0;
  private roundabouts = 0;
  private reroutes = 0;
  private stops: number[] = [];
  private events: TestEvent[] = [];
  private surpriseAt: number;
  private surprise: { askedAt: number; reactedAt: number | null; stoppedAt: number | null; done: boolean } | null = null;
  private instr = { text: '', dist: Infinity, spoken: false };
  private greeted = false;

  constructor(
    private say: (textHe: string) => void,
    random: () => number = Math.random,
  ) {
    this.surpriseAt = SURPRISE_MIN + random() * (SURPRISE_MAX - SURPRISE_MIN);
  }

  /** פתיחה: הבוחן מציג את עצמו */
  greet(): void {
    this.say('שלום, נתחיל בנסיעה. כשתוכל, צא לדרך בבטחה.');
    this.log('info', 'תחילת הטסט');
  }

  // ───────── כל פריים ─────────

  tick(dt: number, f: ExaminerFrame): void {
    // מברכים בפריים הראשון (אז ה-UI כבר מאזין לקול)
    if (!this.greeted) {
      this.greeted = true;
      this.lastSpeed = f.speed;
      this.lastYaw = f.yaw;
      this.greet();
    }
    this.clock += dt;
    const moving = Math.abs(f.speed) > 0.5;
    if (moving) this.moveTime += dt;
    this.distanceM += Math.abs(f.speed) * dt;
    if (f.speedKmh > f.limitKmh + 2) this.overLimitTime += dt;
    if (f.speedKmh > 30) {
      this.fastTime += dt;
      if (f.headway !== null && f.headway < 1.2) this.closeTime += dt;
    }
    this.trackSmoothness(dt, f);
    this.trackSurprise(f);
  }

  private trackSmoothness(dt: number, f: ExaminerFrame): void {
    const accel = (f.speed - this.lastSpeed) / Math.max(dt, 1e-3);
    let dyaw = f.yaw - this.lastYaw;
    while (dyaw > Math.PI) dyaw -= 2 * Math.PI;
    while (dyaw < -Math.PI) dyaw += 2 * Math.PI;
    const lateral = Math.abs(f.speed * (dyaw / Math.max(dt, 1e-3)));
    this.lastSpeed = f.speed;
    this.lastYaw = f.yaw;
    this.harshCooldown -= dt;
    // בעצירת חירום בלימה חזקה היא בדיוק מה שצריך
    if (this.surprise && !this.surprise.done) return;
    if (this.harshCooldown > 0) return;
    const what = accel < HARSH_BRAKE ? 'בלימה חדה' : accel > HARSH_ACCEL ? 'האצה חדה' : lateral > HARSH_LATERAL ? 'פנייה מהירה מדי' : null;
    if (what) {
      this.harsh++;
      this.harshCooldown = 2;
      this.log('minor', what);
    }
  }

  /** עצירת חירום: פעם אחת בטסט, בזמן אקראי, כשבטוח לבקש */
  private trackSurprise(f: ExaminerFrame): void {
    const s = this.surprise;
    if (!s) {
      if (this.moveTime > this.surpriseAt && f.canSurprise && f.speedKmh > 25) {
        this.surprise = { askedAt: this.clock, reactedAt: null, stoppedAt: null, done: false };
        this.say('עצירת חירום! עצור עכשיו!');
        this.log('info', 'הבוחן ביקש עצירת חירום');
      }
      return;
    }
    if (s.done) return;
    if (s.reactedAt === null && f.brake > 0.5) s.reactedAt = this.clock;
    if (s.stoppedAt === null && Math.abs(f.speed) < 0.5) {
      s.stoppedAt = this.clock;
      s.done = true;
      const r = (s.reactedAt ?? this.clock) - s.askedAt;
      this.log(r <= 1.5 ? 'good' : 'minor', `עצירת חירום: תגובה תוך ${r.toFixed(1)} שנ׳`);
      this.say(r <= 1.5 ? 'יפה מאוד. המשך בנסיעה כשבטוח, לפי ההוראות שלי.' : 'עצרת, אבל לקח לך זמן להגיב. המשך בנסיעה כשבטוח.');
    } else if (this.clock - s.askedAt > 10) {
      s.done = true;
      this.log('minor', 'עצירת חירום: לא עצרת');
      this.say('ביקשתי לעצור. בפעם הבאה — רגל לבלם מיד. המשך בנסיעה.');
    }
  }

  /**
   * ההוראה הבאה מהניווט → הבוחן אומר אותה פעם אחת, כ-150 מ' לפני הצומת.
   * "ישר בצומת" לא מוקרא (כמו בטסט אמיתי: הבוחן שותק כשממשיכים ישר).
   */
  instruction(next: NavInstruction | null): void {
    const st = this.instr;
    if (!next) return;
    // הוראה חדשה = טקסט אחר, או אותו טקסט אבל המרחק "קפץ" (כבר הצומת הבא)
    if (next.textHe !== st.text || next.distanceM > st.dist + 40) {
      st.text = next.textHe;
      st.spoken = false;
    }
    st.dist = next.distanceM;
    if (st.spoken || next.distanceM > 150) return;
    st.spoken = true;
    if (next.turn === 'straight' && !next.roundabout) return;
    if (next.turn === 'arrive') return this.say('עצור בצד ימין, ליד הסימון.');
    const lead = next.distanceM > 40 ? `בעוד ${Math.round(next.distanceM / 10) * 10} מטר, ` : '';
    this.say(`${lead}${next.textHe}.`);
  }

  // ───────── אירועים מהנהיגה ─────────

  turn(atRoundabout: boolean, good: boolean): void {
    this.turns++;
    if (good) this.turnsGood++;
    if (atRoundabout) this.roundabouts++;
  }

  reroute(): void {
    this.reroutes++;
    this.log('info', 'פנייה שלא לפי ההוראה');
    this.say('לא נורא, זו לא עבירה. נמשיך מכאן — אכוון אותך מחדש.');
  }

  /** עצירה ליד הסימון: כמה מטרים מהמרכז */
  stop(offsetM: number, n: number, total: number): void {
    this.stops.push(offsetM);
    this.log('good', `עצירה ${n}/${total} בצד ימין (${offsetM.toFixed(1)} מ׳ מהסימון)`);
    if (n < total) this.say(n === 1 ? 'עצירה טובה. כשבטוח — אתת שמאלה והשתלב בחזרה בתנועה.' : 'יפה. המשך לפי ההוראות.');
  }

  violation(f: ShiftFine): void {
    this.log(f.serious ? 'serious' : 'minor', f.textHe);
  }

  private log(kind: TestEvent['kind'], textHe: string): void {
    this.events.push({ t: Math.round(this.clock), kind, textHe });
  }

  // ───────── הדוח ─────────

  evaluate(fines: ShiftFine[], result: { passed: boolean; reasonHe: string }, script: ExamScript | null = null): TestEvaluation {
    if (script) this.reroutes = Math.max(this.reroutes, script.reroutes);
    const score: Record<TestSkill['id'], number | null> = {
      speed: 100 - (this.moveTime > 0 ? (this.overLimitTime / this.moveTime) * 300 : 0),
      signals: 100,
      junctions: 100,
      control: 100,
      smooth: 100 - this.harsh * 12,
      distance: 100 - (this.fastTime > 0 ? (this.closeTime / this.fastTime) * 400 : 0),
      // עצירה רחוקה מהסימון: עד 20 נקודות
      instructions: 100 - this.reroutes * 12 - (this.stops.length ? Math.min(20, Math.max(0, avg(this.stops) - 2.5) * 8) : 0),
      reaction: null,
    };
    for (const f of fines) {
      const s = SKILL_OF[f.kind];
      if (s) score[s.skill] = (score[s.skill] ?? 100) - s.penalty;
    }
    if (this.turns > 0) score.signals = (score.signals ?? 100) - (1 - this.turnsGood / this.turns) * 20;
    const s = this.surprise;
    if (s?.done) {
      const r = s.stoppedAt === null ? Infinity : (s.reactedAt ?? s.stoppedAt) - s.askedAt;
      score.reaction = r <= 1 ? 100 : r <= 1.5 ? 85 : r <= 2.5 ? 60 : s.stoppedAt === null ? 15 : 35;
    }

    const skills: TestSkill[] = (Object.keys(SKILL_TEXT) as TestSkill['id'][]).map((id) => {
      const v = score[id];
      const t = SKILL_TEXT[id];
      const val = v === null ? null : Math.round(Math.max(0, Math.min(100, v)));
      return { id, titleHe: t.titleHe, icon: t.icon, score: val, noteHe: val === null ? 'לא נבדק בטסט הזה' : val >= 85 ? t.goodHe : t.adviceHe };
    });
    const measured = skills.filter((k) => k.score !== null) as (TestSkill & { score: number })[];
    // טסט שנכשל לא יכול להראות ציון "טוב" — גם אם רוב הנסיעה הייתה טובה
    const mean = Math.round(avg(measured.map((k) => k.score)));
    const overall = result.passed ? mean : Math.min(mean, 65);
    const strengthsHe = measured.filter((k) => k.score >= 85).map((k) => `${k.icon} ${k.titleHe}: ${SKILL_TEXT[k.id].goodHe}`);
    const improveHe = [...measured].filter((k) => k.score < 75).sort((a, b) => a.score - b.score).map((k) => `${k.icon} ${k.titleHe}: ${SKILL_TEXT[k.id].adviceHe}`);

    // שמונת השלבים: מה היה בכל אחד, ומה לתרגל בשלב שלא עבר
    const stages: TestStageReport[] | undefined = script?.stages.map((s) => ({
      n: s.n,
      titleHe: s.titleHe,
      icon: s.icon,
      status: s.status,
      good: [...s.good],
      bad: [...s.bad],
      danger: [...s.danger],
      adviceHe: s.status === 'failed' ? STAGE_ADVICE[s.id] : undefined,
    }));
    const lists = script?.summary();
    if (script) {
      const failed = script.stages.filter((s) => s.status === 'failed').map((s) => `${s.icon} שלב ${s.n}: ${STAGE_ADVICE[s.id]}`);
      improveHe.unshift(...failed.filter((t) => !improveHe.includes(t)));
    }

    const minutes = this.clock / 60;
    return {
      passed: result.passed,
      reasonHe: result.reasonHe,
      overall,
      skills,
      events: this.events,
      strengthsHe,
      improveHe,
      examinerSummaryHe: DrivingExaminer.summary(result.passed, mean, improveHe.length),
      stats: {
        durationSec: Math.round(this.clock),
        distanceKm: Math.round(this.distanceM / 100) / 10,
        avgKmh: minutes > 0 ? Math.round((this.distanceM / 1000) / (this.clock / 3600)) : 0,
        turns: this.turns,
        roundabouts: this.roundabouts,
        stops: this.stops.length + (script?.stage('parkLegal').status === 'passed' || script?.stage('parkLegal').status === 'failed' ? 1 : 0),
      },
      stages,
      correctHe: lists ? [...lists.correct, ...this.events.filter((e) => e.kind === 'good').map((e) => e.textHe)] : undefined,
      errorsHe: lists?.errors,
      dangerHe: lists?.danger,
      disclaimerHe: DISCLAIMER,
    };
  }

  private static summary(passed: boolean, overall: number, weak: number): string {
    if (passed && overall >= 90) return 'נהיגה בטוחה, רגועה ובשליטה. אני ממליץ לתת לך רישיון — כל הכבוד!';
    if (passed) return `עברת. הנהיגה בטוחה, אבל יש ${weak === 1 ? 'נקודה אחת' : weak > 1 ? `${weak} נקודות` : 'כמה דברים קטנים'} לשפר — המשך לתרגל גם אחרי הרישיון.`;
    if (overall >= 75) return 'רוב הנסיעה הייתה טובה, אבל טעות אחת הכריעה. תרגל את הנקודה הזו ונסה שוב.';
    return 'צריך עוד תרגול לפני שניגשים שוב. חזור למשמרות והתמקד בנקודות לשיפור.';
  }
}

function avg(xs: number[]): number {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
}
