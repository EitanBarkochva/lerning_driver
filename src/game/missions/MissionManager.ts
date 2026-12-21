import { XP_FOR_STARS } from '../../career/Career';
import { starsFor } from '../../career/Fines';
import { RuleEngine, type Verdict } from '../../scenarios/RuleEngine';
import { ScenarioAdvisor } from '../../scenarios/ScenarioAdvisor';
import { ScenarioProgress } from '../../scenarios/ScenarioProgress';
import { ScenarioRegistry } from '../../scenarios/ScenarioRegistry';
import type { ScenarioDef } from '../../scenarios/ScenarioSchema';
import type { DriveSession, JobKind, MissionInfo, NavInstruction, NavMapData } from '../../types';
import type { ModeContext } from '../modes/GameMode';
import { GasStation } from '../world/GasStation';
import { CityPlan, type PlanDir } from '../world/CityPlan';
import { BLOCK, RoadNetwork } from '../world/RoadNetwork';
import type { Street } from '../world/Street';
import { CityNavigator, DIR_VEC, type Dir, type NavRoute, type NavStart, type NavStep, type NavTarget } from './CityNavigator';
import { DestinationMarker } from './DestinationMarker';
import { RookieScenarios, addressOf, inDir, type ScriptedJob } from './RookieScenarios';
import { CourierScenarios, closureBlocks, type ClosureSpot, type CourierJob } from './CourierScenarios';
import { ShuttleScenarios, type ShuttleJob } from './ShuttleScenarios';
import { EmergencyScenarios, type EmergencyJob } from './EmergencyScenarios';
import { junctionSize } from '../world/Intersection';
import type { Hazards } from '../world/Hazards';
import type { ShiftLedger } from './ShiftLedger';

/** מקומות שאפשר לנסוע אליהם בעיר */
const PLACES = [
  { name: 'בית הספר', icon: '🏫' },
  { name: 'קופת חולים', icon: '🏥' },
  { name: 'הסופרמרקט', icon: '🛒' },
  { name: 'סניף הדואר', icon: '📮' },
  { name: 'גן הילדים', icon: '🧸' },
  { name: 'הספרייה העירונית', icon: '📚' },
  { name: 'בית הקפה', icon: '☕' },
  { name: 'המשרד', icon: '🏢' },
  { name: 'חבר שמחכה לטרמפ', icon: '🙋' },
  { name: 'בית סבתא', icon: '🏡' },
];

/** שמות של נוסעים (בעבודות הסעה) */
const PASSENGERS = ['נועה', 'דניאל', 'מאיה', 'יוסי', 'רותם', 'עומר', 'שירה', 'אבי', 'ליאור', 'תמר'];

/** כמה שקלים משלמים על עבודה: בסיס + לפי מרחק */
const PAY: Record<JobKind, { base: number; perM: number }> = {
  delivery: { base: 35, perM: 0.12 },
  passenger: { base: 30, perM: 0.15 },
  cargo: { base: 50, perM: 0.06 },
};
const round5 = (n: number) => Math.round(n / 5) * 5;

/** מתחת לכמות הזו של דלק — המשימה הבאה היא תדלוק */
const FUEL_MISSION_BELOW = 35;
/** עבודה דחופה: מדרגת קושי 2, בסיכוי הזה, עם בונוס של 40% מהשכר */
const URGENT_FROM_DIFFICULTY = 2;
const URGENT_CHANCE = 0.4;
const URGENT_BONUS = 0.4;
/** מהירות "סבירה" לחישוב הזמן (מ/ש) — עם מרווח, כדי שלא יהיה צורך לעבור על החוק */
const URGENT_SPEED = { city: 7, road: 16 } as const;
const ARRIVE_POINTS = 60;
const CLEAN_BONUS = 40;

/**
 * סוגי משימות:
 *   place      — סע למקום בעיר ועצור במלבן המסומן בצד ימין
 *   station    — סע לתחנת דלק ותדלק (עצור ליד משאבה)
 *   checkpoint — בדרך בין-עירונית: הגע לקילומטר מסוים
 */
type Mission =
  | { kind: 'place'; icon: string; name: string; target: NavTarget; job: PlaceJob; script?: ScriptedJob | CourierJob | ShuttleJob | EmergencyJob }
  | { kind: 'station'; streetId: string; zc: number; target: NavTarget | null }
  | { kind: 'checkpoint'; z: number; km: string; pay: number };

type Place = { icon: string; name: string; target: NavTarget };

/**
 * מה עושים ביעד בעיר:
 *   free      — נהיגה חופשית (ניקוד בלבד)
 *   delivery  — משלוח: מגיעים ומקבלים שכר
 *   passenger — הסעה: קודם איסוף (leg = pickup), ואז הורדה ביעד (leg = dropoff)
 *   exam      — עצירה בטסט
 */
interface PlaceJob {
  kind: 'free' | 'delivery' | 'passenger' | 'exam';
  pay: number;
  passenger?: string;
  leg?: 'pickup' | 'dropoff';
  dropoff?: Place;
}

/** מה שהמשימות צריכות לדעת מהבוחן בכל פריים */
export interface MissionInputs {
  fuel: number;
  /** הרכב עומד ליד משאבה בתחנה הזו */
  pumpStop: { street: Street; zc: number } | null;
}

/**
 * MissionManager — משימות + ניווט.
 *
 *   1. בוחר משימה (יעד בעיר / תחנת דלק / נקודה בכביש)
 *   2. מסמן את היעד בעולם (DestinationMarker)
 *   3. בעיר: מחשב מסלול עם CityNavigator ונותן הוראות פנייה,
 *      ומחשב מחדש אם הנהג סטה מהמסלול
 *   4. מזהה הגעה, נותן ניקוד (ובונוס אם לא היו עבירות בדרך) ובוחר משימה חדשה
 *   5. מכין את הנתונים למפת הניווט ב-HUD
 */
export class MissionManager {
  private nav: CityNavigator | null;
  private mission: Mission | null = null;
  private marker: DestinationMarker | null = null;
  private number = 0;
  private completed = 0;
  private violationsAtStart = 0;
  private route: NavRoute | null = null;
  private startKey: string | null = null;
  private expectedKey: string | null = null;
  private replanTimer = 0;
  private reroutedUntil = 0;
  private clock = 0;
  private stillTime = 0;
  private arrivedAt: number | null = null;
  private nextAt: number | null = 0;
  private lastFuel = 100;
  /** ההיסט בפנקס הקנסות כשהעבודה התחילה (לדירוג הכוכבים) */
  private fineIndexAtStart = 0;
  /** נוחות הנוסע: כמה פעמים "נבהל" (בלימה / האצה / פנייה חדה) */
  private jolts = 0;
  private joltCooldown = 0;
  private lastSpeed = 0;
  private lastYaw = 0;
  private examLegs = 0;
  /** בטסט: הבוחן מקבל הודעה על סטייה מההוראות ועל כל עצירה */
  private testHooks: { onReroute(): void; onStop(offsetM: number, n: number, total: number): void } | null = null;
  /** עבודה דחופה: עד מתי (בשעון המשימות) ומה הבונוס */
  private urgent: { deadline: number; bonus: number } | null = null;
  /** שלב 1 בשכונה: העבודות המתוסרטות (1.1–1.3) */
  private scenarios: RookieScenarios | null = null;
  /** שלב 2 בשכונה הסואנת: העבודות המתוסרטות (2.1–2.3) */
  private courier: CourierScenarios | null = null;
  /** מה שהתסריטים של שלב 2 מוסיפים לעולם (הולך רגל, רכב חונה, עבודות) */
  private hazards: Hazards | null = null;
  /** שלב 3 בעיר: העבודות המתוסרטות (3.1–3.3) */
  private shuttle: ShuttleScenarios | null = null;
  /** שלב הבונוס: קריאת חירום (6.1) ופינוי דרך לאמבולנס (6.2) */
  private emergency: EmergencyScenarios | null = null;
  /** מה קרה בעבודה הנוכחית (למשל "האמבולנס הגיע") */
  private flags = new Set<string>();
  /** מתי האיתות הימני היה דלוק לאחרונה (לעצירה בצד באיסוף) */
  private lastRightSignal = -100;
  private scenarioIndex = 0;
  /** תסריט 1.2: naive = מובילים לפנייה האסורה, warned = הוזהרת, legal = מסלול חלופי */
  private trapPhase: 'naive' | 'warned' | 'legal' = 'naive';
  private trapStartKey: string | null = null;
  /** משוב קצר על העבודה הנוכחית (מה היה טוב) */
  private jobNotes: string[] = [];
  /** הכיוון שבו נכנסים לצומת הבא במסלול */
  private startDir: Dir = 0;
  /** קול (המוקד / הניווט) — מוקרא ב-UI */
  private speak: (text: string) => void = () => {};
  private navHooks: { onReroute(): void } | null = null;

  /** בטסט: כמה עצירות צריך לבצע */
  static readonly TEST_LEGS = 3;

  constructor(
    private ctx: ModeContext,
    private net: RoadNetwork,
    private showTip: (text: string, seconds: number) => void,
    private session: DriveSession = { kind: 'free' },
    private ledger: ShiftLedger | null = null,
    /** נקרא בטסט כשכל העצירות בוצעו */
    private onTestDone: () => void = () => {},
  ) {
    this.nav = net.isGrid ? new CityNavigator(BLOCK, (i, j) => net.kindAt(i, j), (i, j, d) => net.plan.canGo(i, j, d as PlanDir), (i, j, d, t) => net.plan.isBanned(i, j, d as PlanDir, t)) : null;
    if (this.nav && net.plan.isNeighborhood && session.kind === 'career' && session.levelId === 'rookie') {
      this.scenarios = new RookieScenarios(net.plan, this.nav, BLOCK, session.maxBlocks);
    }
    if (this.nav && !net.plan.isNeighborhood && session.kind === 'career' && session.levelId === 'courier') {
      this.shuttle = new ShuttleScenarios(net.plan, this.nav, BLOCK);
    }
    if (this.nav && !net.plan.isNeighborhood && session.kind === 'career' && session.levelId === 'emergency') {
      this.emergency = new EmergencyScenarios(net.plan, this.nav, BLOCK);
    }
    if (this.nav && net.plan.isNeighborhood && session.kind === 'career' && session.levelId === 'streetwise') {
      this.courier = new CourierScenarios(net.plan, this.nav, BLOCK, session.maxBlocks);
    }
  }

  setHazards(h: Hazards): void {
    this.hazards = h;
    if (this.nav) this.nav.closures = (i, j, d) => h.isClosed(i, j, d);
  }

  /** הניווט הקולי: מודיעים לו כשמחשבים מסלול מחדש */
  setNavHooks(h: { onReroute(): void } | null): void {
    this.navHooks = h;
  }

  setVoice(speak: (text: string) => void): void {
    this.speak = speak;
  }

  /** משוב מהנהיגה (✓ טוב / ✗ לשיפור, בלי קנס) — יוצג בסוף העבודה */
  note(textHe: string, good = true, force = false): void {
    if (!this.mission || (this.arrivedAt !== null && !force)) return;
    const line = `${good ? '✓' : '✗'} ${textHe}`;
    if (!this.jobNotes.includes(line)) this.jobNotes.push(line);
  }

  setTestHooks(hooks: MissionManager['testHooks']): void {
    this.testHooks = hooks;
  }

  /** הפנקס מתחלף בכל התחלה מחדש */
  setLedger(ledger: ShiftLedger | null): void {
    this.ledger = ledger;
  }

  /** בטסט: בלי משימות — הבוחן מוביל לפי תסריט */
  suspend(): void {
    this.clear();
    this.nextAt = null;
  }

  restart(): void {
    this.clear();
    this.number = 0;
    this.completed = 0;
    this.examLegs = 0;
    this.scenarioIndex = this.session.kind === 'career' ? this.session.jobsBefore : 0;
    this.nextAt = this.clock + 0.5;
  }

  private clear(): void {
    this.marker?.dispose();
    this.marker = null;
    this.mission = null;
    this.route = null;
    this.startKey = null;
    this.expectedKey = null;
    this.arrivedAt = null;
    this.stillTime = 0;
    this.trapPhase = 'naive';
    this.trapStartKey = null;
    this.hazards?.clear();
  }

  /** שלבים 2–3: מציבים בעולם את מה שהתסריט צריך */
  private placeHazards(job: CourierJob | ShuttleJob): void {
    const h = this.hazards;
    if (!h) return;
    if (job.id.startsWith('3.')) {
      const sj = job as ShuttleJob;
      if (sj.curb) h.setPickup(sj.target.i, sj.target.j, sj.target.d, sj.curb);
      if (sj.busy) h.setBusyJunction(sj.busy);
      return;
    }
    job = job as CourierJob;
    if (job.crossing) h.setCrossing(job.crossing);
    if (job.obstacle) h.setObstacle(job.obstacle);
    if (job.closure) this.placeClosure(job.closure, job.target);
  }

  /** עבודות בכביש בבלוק c (הניווט לא יודע עליהן עד שמתקרבים). מחזיר false אם אין מעקף */
  private placeClosure(c: ClosureSpot, target: NavTarget): boolean {
    const h = this.hazards!;
    const p = this.ctx.car.physics;
    const start = this.currentStart();
    const r = start ? this.nav!.plan(start, target, p.x, p.z, { closures: null }) : null;
    const k = r ? r.steps.findIndex((s) => s.i === c.i && s.j === c.j && s.out === c.d) : -1;
    const dirIn: Dir = r && start && k >= 0 ? inDir(r, k, start) : c.d;
    const blocks = closureBlocks(c);
    const detour = this.nav!.plan({ i: c.i, j: c.j, d: dirIn, distance: 0 }, target, c.i * BLOCK, c.j * BLOCK, { closures: blocks });
    if (!detour) return false;
    const turn = detour.steps[0]?.turn;
    h.setClosure(c, dirIn, turn === 'right' ? 1 : turn === 'left' ? -1 : 0);
    return true;
  }

  /**
   * אירוע "כביש חסום": סוגרים בלוק על המסלול, 150–450 מ' לפנים (לא הבלוק של היעד),
   * רק אם יש מעקף. מחזיר את הצומת שלפני החסימה, או null.
   */
  closeRoadAhead(): { i: number; j: number } | null {
    const m = this.mission;
    const h = this.hazards;
    if (!this.nav || !h || h.active || !m || m.kind === 'checkpoint' || !m.target || this.arrivedAt !== null || this.trapPhase !== 'naive') return null;
    const r = this.route;
    if (!r || r.steps.length < 2) return null;
    const t = m.target;
    for (let k = 1; k < r.steps.length; k++) {
      const s = r.steps[k];
      if (s.distance < 150 || s.distance > 450) continue;
      const v = DIR_VEC[s.out];
      const isTarget = (s.i === t.i && s.j === t.j && s.out === t.d) || (s.i + v.x === t.i && s.j + v.z === t.j && ((s.out + 2) % 4) === t.d);
      if (isTarget) continue;
      const c: ClosureSpot = { i: s.i, j: s.j, d: s.out as Dir, street: CityPlan.streetFrom(s.i, s.j, s.out as PlanDir) };
      if (this.placeClosure(c, t)) return { i: s.i, j: s.j };
    }
    return null;
  }

  // ───────── בחירת משימה ─────────

  private newMission(): void {
    this.clear();
    const p = this.ctx.car.physics;
    const wantFuel = this.lastFuel < FUEL_MISSION_BELOW && this.session.kind !== 'test';
    const m = this.nav ? (wantFuel ? this.cityStation(p.x, p.z) : null) ?? this.cityJob(p.x, p.z) : this.intercityMission(p.z, wantFuel);
    this.mission = m;
    this.number++;
    this.violationsAtStart = this.ctx.score.totalViolations;
    this.fineIndexAtStart = this.ledger?.fineCount ?? 0;
    this.jolts = 0;
    this.jobNotes = [];
    this.flags.clear();
    this.urgent = null;
    // הסעה: הזמן נספר מהאיסוף (ראה complete). בעבודה מתוסרטת — בלי לחץ זמן
    if (!(m.kind === 'place' && (m.job.leg === 'pickup' || m.script))) this.maybeUrgent(m);
    // 6.1: קריאת חירום — זמן צפוף (אפשרי עם הפטורים של רכב ביטחון, בזהירות)
    if (m.kind === 'place' && m.script?.id === '6.1') this.maybeUrgent(m, true, 11);
    if (m.kind === 'place' && (m.script?.id.startsWith('2.') || m.script?.id.startsWith('3.'))) this.placeHazards(m.script as CourierJob | ShuttleJob);
    this.placeMarker();
    this.ctx.sound.chime();
    const who = this.session.kind === 'test' ? 'הבוחן' : this.session.kind === 'career' ? 'המוקד' : `משימה ${this.number}`;
    // בטסט הבוחן מדבר בעצמו (DrivingExaminer) — בלי "משימה"
    if (this.session.kind !== 'test') this.showTip(`${who}: ${this.urgent ? '⏱️ דחוף! ' : ''}${this.titleOf(m)}`, 5);
    if (this.session.kind !== 'test') this.speak(m.kind === 'place' && m.script ? m.script.orderHe : `${who}: ${this.titleOf(m)}`);
    // ניסיון חוזר בתסריט: רמז קצר אחד — מה הייתה הבעיה בפעם הקודמת
    const hint = this.retryHint();
    if (hint) this.showTip(`💡 ${hint}`, 7);
  }

  /** רמז לניסיון חוזר: ההחלטה שלא התקבלה בפעם הקודמת (מהמאגר) */
  private retryHint(): string | null {
    const def = this.currentScenario;
    if (!def) return null;
    const last = ScenarioProgress.of(def.id).at(-1);
    if (!last || last.outcome === 'success') return null;
    const d = def.decisions.find((x) => x.breaksOn.some((k) => last.kinds.includes(k)));
    return d ? `בפעם הקודמת: ${d.badHe}. הפעם — ${d.textHe}` : null;
  }

  /** כמה ניסיונות רצופים בלי הצלחה בתסריט (לפני הנוכחי) */
  private failedRun(id: string): number {
    let n = 0;
    for (const a of [...ScenarioProgress.of(id)].reverse()) {
      if (a.outcome === 'success') break;
      n++;
    }
    return n;
  }

  /**
   * עבודה דחופה (מדרגת קושי 2): יש זמן מוגבל ובונוס אם מגיעים בזמן.
   * הזמן מחושב לפי אורך המסלול במהירות סבירה — אפשר לעמוד בו בלי לעבור על החוק.
   * הלקח: קנס על מהירות (₪150) גדול מהבונוס. למהר לא משתלם.
   */
  private maybeUrgent(m: Mission, force = false, tight = 0): void {
    const s = this.session;
    if (s.kind !== 'career' || s.difficulty < URGENT_FROM_DIFFICULTY || m.kind === 'station') return;
    if (!force && Math.random() > URGENT_CHANCE) return;
    const pay = this.payOf(m);
    if (pay <= 0) return;
    const p = this.ctx.car.physics;
    let meters: number;
    let speed: number = URGENT_SPEED.city;
    if (m.kind === 'checkpoint') {
      meters = Math.max(0, p.z - m.z);
      speed = URGENT_SPEED.road;
    } else {
      const start = this.currentStart();
      const planned = start && this.nav ? this.nav.plan(start, m.target, p.x, p.z)?.total : undefined;
      const at = this.nav!.targetPoint(m.target, 0);
      meters = planned ?? (Math.abs(at.x - p.x) + Math.abs(at.z - p.z)) * 1.3;
    }
    // נוסע ממהר (3.3): זמן צפוף — אפשרי רק עם רמזורים ירוקים, בלי לעבור על החוק
    const seconds = tight ? Math.round(meters / tight + 10) : Math.round(meters / speed + 25);
    this.urgent = { deadline: this.clock + seconds, bonus: round5(pay * URGENT_BONUS) };
  }

  /** יעד בעיר לפי סוג הנסיעה: עבודה בקריירה, עצירה בטסט, או משימה חופשית */
  private cityJob(x: number, z: number): Mission {
    const place = this.cityPlace(x, z);
    const s = this.session;
    if (s.kind === 'test') {
      this.examLegs++;
      return { kind: 'place', ...place, icon: '📋', name: `עצירה ${this.examLegs}/${MissionManager.TEST_LEGS}`, job: { kind: 'exam', pay: 0 } };
    }
    if (s.kind !== 'career') return { kind: 'place', ...place, job: { kind: 'free', pay: 0 } };
    if (this.net.plan.isNeighborhood) return this.pizzaJob(x, z);
    const emergency = this.emergencyJob(x, z);
    if (emergency) return emergency;
    const shuttle = this.shuttleJob(x, z);
    if (shuttle) return shuttle;
    const kinds = s.jobKinds.filter((k) => k !== 'cargo');
    const kind = kinds[Math.floor(Math.random() * kinds.length)] ?? 'delivery';
    const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.abs(a.x - b.x) + Math.abs(a.z - b.z);
    const here = { x, z };
    const at = this.nav!.targetPoint(place.target, 0);
    if (kind === 'passenger') {
      const drop = this.cityPlace(at.x, at.z);
      const dropAt = this.nav!.targetPoint(drop.target, 0);
      const pay = round5(PAY.passenger.base + PAY.passenger.perM * dist(at, dropAt));
      const passenger = PASSENGERS[Math.floor(Math.random() * PASSENGERS.length)];
      return { kind: 'place', icon: '🙋', name: `${passenger} מחכה`, target: place.target, job: { kind: 'passenger', pay, passenger, leg: 'pickup', dropoff: drop } };
    }
    const pay = round5(PAY.delivery.base + PAY.delivery.perM * dist(here, at));
    return { kind: 'place', ...place, job: { kind: 'delivery', pay } };
  }

  /** שלב 3: עבודות הסעה מתוסרטות (3.1–3.3) */
  private shuttleJob(x: number, z: number): Mission | null {
    const start = this.currentStart();
    if (!this.shuttle || !start || this.activeIndex(3, ShuttleScenarios.COUNT) >= ShuttleScenarios.COUNT) return null;
    const job = this.shuttle.job(this.scenarioIndex, start, x, z);
    if (!job) return null;
    const at = this.nav!.targetPoint(job.target, 0), dropAt = this.nav!.targetPoint(job.dropoff, 0);
    const pay = round5(PAY.passenger.base + PAY.passenger.perM * (Math.abs(at.x - dropAt.x) + Math.abs(at.z - dropAt.z)));
    const place = PLACES[Math.floor(Math.random() * PLACES.length)];
    return {
      kind: 'place', icon: '🙋', name: `${job.passenger} מחכה`, target: job.target, script: job,
      job: { kind: 'passenger', pay, passenger: job.passenger, leg: 'pickup', dropoff: { icon: place.icon, name: place.name, target: job.dropoff } },
    };
  }

  /** שלב הבונוס: 6.1 קריאת חירום (קריאה + חזרה לתחנה) / 6.2 נסיעה פרטית (ואמבולנס מאחור) */
  private emergencyJob(x: number, z: number): Mission | null {
    const start = this.currentStart();
    if (!this.emergency || !start) return null;
    const job = this.emergency.job(this.scenarioIndex, start, x, z);
    if (!job || !this.scriptActive(job.id)) return null;
    const at = this.nav!.targetPoint(job.target, 0);
    if (job.dropoff) {
      const back = this.nav!.targetPoint(job.dropoff, 0);
      const pay = round5(60 + 0.12 * (Math.abs(at.x - x) + Math.abs(at.z - z) + Math.abs(back.x - at.x) + Math.abs(back.z - at.z)));
      return {
        kind: 'place', icon: job.icon, name: job.placeHe, target: job.target, script: job,
        job: { kind: 'delivery', pay, leg: 'pickup', dropoff: { icon: '🚑', name: 'תחנת האמבולנסים', target: job.dropoff } },
      };
    }
    const pay = round5(PAY.delivery.base + PAY.delivery.perM * (Math.abs(at.x - x) + Math.abs(at.z - z)));
    return { kind: 'place', icon: job.icon, name: job.placeHe, target: job.target, script: job, job: { kind: 'delivery', pay } };
  }

  /** שלב הבונוס: מה התפקיד של השחקן עכשיו (null = לא בשלב הבונוס) */
  get emergencyRole(): 'call' | 'return' | 'private' | null {
    const m = this.mission;
    if (!m || m.kind !== 'place' || !m.script || !m.script.id.startsWith('6.')) return null;
    if (m.script.id === '6.2') return 'private';
    return m.job.leg === 'pickup' ? 'call' : 'return';
  }

  /**
   * מנוע התסריטים מפעיל רק תסריטים שעברו את הבודק ואומתו.
   * תסריט שלא אומת — מדלגים עליו (העבודה תהיה עבודה רגילה).
   */
  private activeIndex(stage: number, count: number): number {
    while (this.scenarioIndex < count && !this.scriptActive(`${stage}.${this.scenarioIndex + 1}`)) this.scenarioIndex++;
    return this.scenarioIndex;
  }

  private scriptActive(order: string): boolean {
    const def = ScenarioRegistry.byOrder(order);
    return !!def && ScenarioRegistry.isActive(def.id);
  }

  /** ההגדרה (מהמאגר) של התסריט שרץ עכשיו — גם אחרי ההגעה */
  get currentScenario(): ScenarioDef | null {
    const m = this.mission;
    return m?.kind === 'place' && m.script ? (ScenarioRegistry.byOrder(m.script.id) ?? null) : null;
  }

  /** פסק הדין של מנוע החוקים על התסריט האחרון שהסתיים */
  lastVerdict: { def: ScenarioDef; verdict: Verdict } | null = null;
  private advisor = new ScenarioAdvisor();

  /** העבודה המתוסרטת הנוכחית (מזהה לשיפוט — מתחלף בכל עבודה) */
  get currentScript(): object | null {
    const m = this.mission;
    return m?.kind === 'place' && this.arrivedAt === null ? (m.script ?? null) : null;
  }

  /** מסמנים שמשהו קרה בעבודה (למשל: האמבולנס הגיע) */
  flag(name: string): void {
    this.flags.add(name);
  }

  /** משלוח פיצה בשכונה — קודם התסריטים (1.1–1.3 / 2.1–2.3), אחר כך כתובת אקראית */
  private pizzaJob(x: number, z: number): Mission {
    const start = this.currentStart();
    const bound = this.session.kind === 'career' ? this.session.maxBlocks : 3;
    let script: ScriptedJob | CourierJob | null = null;
    if (this.scenarios && start && this.activeIndex(1, RookieScenarios.COUNT) < RookieScenarios.COUNT) script = this.scenarios.job(this.scenarioIndex, start, x, z);
    if (this.courier && start && this.activeIndex(2, CourierScenarios.COUNT) < CourierScenarios.COUNT) script = this.courier.job(this.scenarioIndex, start, x, z);
    const target = script?.target ?? RookieScenarios.randomTarget(this.net.plan, bound, { i: Math.round(x / BLOCK), j: Math.round(z / BLOCK) });
    const at = this.nav!.targetPoint(target, 0);
    const meters = (start && this.nav!.plan(start, target, x, z)?.total) || Math.abs(at.x - x) + Math.abs(at.z - z);
    const pay = round5(PAY.delivery.base + PAY.delivery.perM * meters);
    const name = script?.address ?? addressOf(target, BLOCK).text;
    return { kind: 'place', icon: '🍕', name, target, job: { kind: 'delivery', pay }, script: script ?? undefined };
  }

  /**
   * טווח המרחק (בבלוקים) ליעד, לפי דרגת הקושי:
   *   1 → 2-3 · 2 → 2-4 · 3 → 3-5 · 4+ → 3-6.   בנהיגה חופשית 2-5.
   * ובשכונה — היעד נשאר ברדיוס של כמה בלוקים מהבית.
   */
  private jobRange(): { min: number; max: number; bound: number } {
    const s = this.session;
    if (s.kind !== 'career') return { min: 2, max: 5, bound: Infinity };
    const d = s.difficulty;
    return { min: d >= 3 ? 3 : 2, max: Math.min(6, 2 + d), bound: s.maxBlocks };
  }

  private cityPlace(x: number, z: number): Place {
    const ci = Math.round(x / BLOCK), cj = Math.round(z / BLOCK);
    const r = this.jobRange();
    for (let tries = 0; tries < 80; tries++) {
      const i = ci + Math.floor(Math.random() * 9) - 4;
      const j = cj + Math.floor(Math.random() * 9) - 4;
      const blocks = Math.abs(i - ci) + Math.abs(j - cj);
      if (blocks < r.min || blocks > r.max) continue;
      if (Math.abs(i) > r.bound || Math.abs(j) > r.bound) continue;
      const d = Math.floor(Math.random() * 4) as Dir;
      // לא מול תחנת דלק (התחנות בצד ימין של מי שנוסע צפונה), ולא נגד חד-סטרי
      if (d === 0 && this.net.hasCityStation(i, j)) continue;
      if (!this.net.plan.canGo(i, j, d as PlanDir)) continue;
      if (this.net.plan.isNeighborhood) {
        const a = addressOf({ i, j, d, along: 85 }, BLOCK);
        return { icon: '🏠', name: a.text, target: { i, j, d, along: 85 } };
      }
      const place = PLACES[Math.floor(Math.random() * PLACES.length)];
      return { icon: place.icon, name: place.name, target: { i, j, d, along: 50 + Math.round(Math.random() * 70) } };
    }
    return { icon: '🏫', name: 'בית הספר', target: { i: ci + 1, j: cj - 1, d: 0, along: 80 } };
  }

  /**
   * תחנת הדלק העירונית הקרובה — לפי אורך המסלול בדרך, לא בקו אווירי.
   * (התחנה בבלוק שבין צומת k-1 ל-k ברחוב צפון-דרום i, בצד ימין למי שנוסע צפונה)
   */
  private cityStation(x: number, z: number): Mission | null {
    const ci = Math.round(x / BLOCK), cj = Math.round(z / BLOCK);
    const start = this.currentStart();
    let best: { target: NavTarget; zc: number; i: number; d: number } | null = null;
    for (let i = ci - 3; i <= ci + 3; i++) {
      for (let k = cj - 3; k <= cj + 3; k++) {
        if (!this.net.hasCityStation(i, k)) continue;
        const target: NavTarget = { i, j: k, d: 0, along: BLOCK / 2 };
        const zc = (k - 0.5) * BLOCK;
        const d = start ? (this.nav!.plan(start, target, x, z)?.total ?? Infinity) : Math.abs(i * BLOCK - x) + Math.abs(zc - z);
        if (!best || d < best.d) best = { target, zc, i, d };
      }
    }
    if (!best) return null;
    return { kind: 'station', streetId: `ns:${best.i}`, zc: best.zc, target: best.target };
  }

  /**
   * מאיפה הנהג מתחיל מסלול: הצומת הבא בכיוון הנסיעה.
   * הרחוב = הקרוב ביותר (גם כשעומדים בתחנת דלק או על המדרכה). null = בתוך צומת / רחוק מכל רחוב.
   */
  private currentStart(): NavStart | null {
    const p = this.ctx.car.physics;
    if (!this.nav || this.net.junctionContaining(p.x, p.z)) return null;
    const dx = Math.abs(p.x - Math.round(p.x / BLOCK) * BLOCK); // מרחק מרחוב צפון-דרום
    const dz = Math.abs(p.z - Math.round(p.z / BLOCK) * BLOCK); // מרחק מרחוב מזרח-מערב
    if (Math.min(dx, dz) > 40) return null;
    // ליד צומת (קרובים לשני הרחובות) — הרחוב שבכיוון הנסיעה
    const ns = dx < 40 && dz < 40 ? Math.abs(p.forwardZ) >= Math.abs(p.forwardX) : dx < dz;
    const d: Dir = ns ? (p.forwardZ < 0 ? 0 : 2) : p.forwardX > 0 ? 1 : 3;
    return this.nav.nextJunction(p.x, p.z, d);
  }

  private intercityMission(z: number, wantFuel: boolean): Mission {
    // הקילומטר נספר מנקודת ההתחלה (z = 0), נסיעה "קדימה" = Z שלילי
    if (wantFuel || this.number % 2 === 0) {
      const zc = this.net.intercityStations(z - 4000, z - 250)[0];
      if (zc !== undefined && (wantFuel || this.number > 0)) return { kind: 'station', streetId: 'main', zc, target: null };
    }
    const tz = Math.round(z - 1400 - Math.random() * 800);
    const pay = this.session.kind === 'career' ? round5(PAY.cargo.base + PAY.cargo.perM * (z - tz)) : 0;
    return { kind: 'checkpoint', z: tz, km: (-tz / 1000).toFixed(1), pay };
  }

  private titleOf(m: Mission): string {
    if (m.kind === 'station') return 'סע לתחנת הדלק ותדלק';
    if (m.kind === 'checkpoint') return m.pay > 0 ? `הובלה למרכז הלוגיסטי בק״מ ${m.km}` : `הגע לק״מ ${m.km}`;
    const j = m.job;
    if (m.script?.id === '6.1') return j.leg === 'pickup' ? `🚨 קריאה דחופה: ${m.name}` : 'הקריאה הסתיימה — חזור לתחנת האמבולנסים';
    if (m.script?.id === '6.2') return `נסיעה פרטית אל ${m.name}`;
    if (j.kind === 'delivery') return m.icon === '🍕' ? `משלוח פיצה: ${m.name}` : `משלוח אל ${m.name}`;
    if (j.kind === 'exam') return `סע לפי ההוראות ועצור בצד ימין (${m.name})`;
    if (j.kind === 'passenger') return j.leg === 'pickup' ? `אסוף את ${j.passenger}` : `הסע את ${j.passenger} אל ${m.name}`;
    return `סע אל ${m.name}`;
  }

  /** שכר העבודה (0 = לא עבודה בתשלום) */
  private payOf(m: Mission): number {
    return m.kind === 'place' ? m.job.pay : m.kind === 'checkpoint' ? m.pay : 0;
  }

  private placeMarker(): void {
    const m = this.mission!;
    const path = this.net.path;
    if (m.kind === 'place' && this.nav) {
      const curb = m.job.leg === 'pickup' && m.script && 'curb' in m.script && m.script.curb;
      const pt = this.nav.targetPoint(m.target, curb ? this.net.halfWidth + 1.4 : path.laneCenter(0, 1));
      this.marker = curb ? new DestinationMarker(this.ctx.scene, m.name, m.icon, 0x22d3ee, 0) : new DestinationMarker(this.ctx.scene, m.name, m.icon);
      this.marker.place(pt.x, 0, pt.z, (-m.target.d * Math.PI) / 2);
    } else if (m.kind === 'station') {
      const lat = path.edgeWidth + 10; // אי המשאבות
      const base = m.target ? m.target.i * BLOCK : 0;
      const pt = path.pointAt(m.zc, lat);
      this.marker = new DestinationMarker(this.ctx.scene, 'תדלוק', '⛽', 0xfbbf24, 0);
      this.marker.place(base + pt.x, pt.y, pt.z, path.headingAt(m.zc));
    } else if (m.kind === 'checkpoint') {
      const half = path.halfWidth;
      const pt = path.pointAt(m.z, half / 2);
      this.marker = new DestinationMarker(this.ctx.scene, `ק״מ ${m.km}`, '🏁', 0x4ade80, half - 0.6);
      this.marker.place(pt.x, pt.y, pt.z, path.headingAt(m.z));
    }
  }

  // ───────── כל פריים ─────────

  update(dt: number, inputs: MissionInputs): void {
    this.clock += dt;
    this.lastFuel = inputs.fuel;
    if (this.ctx.input.state.rightSignal) this.lastRightSignal = this.clock;
    if (this.nextAt !== null && this.clock >= this.nextAt) {
      this.nextAt = null;
      this.newMission();
    }
    const m = this.mission;
    if (!m) return;
    this.marker?.update(dt, this.arrivedAt !== null);
    // בטסט ("מסלול לא מוכר") הסימון מופיע רק כשמתקרבים לעצירה
    if (this.marker && this.session.kind === 'test') {
      const d = this.destPoint();
      const p = this.ctx.car.physics;
      this.marker.group.visible = !!d && Math.hypot(d.x - p.x, d.z - p.z) < 110;
    }
    if (this.arrivedAt !== null) return;

    if (m.kind === 'place' && m.job.leg === 'dropoff') this.watchComfort(dt);
    if (this.nav && m.kind !== 'checkpoint' && m.target) this.updateCityRoute(dt, m.target);
    if (m.kind === 'station' && !m.target) this.checkMissedStation(m);
    if (this.isArrived(dt, m, inputs)) this.complete();
  }

  /** בעיר: מחשב את המסלול מחדש (כל רבע שנייה, ומיד כשעוברים צומת) */
  private updateCityRoute(dt: number, target: NavTarget): void {
    const nav = this.nav!;
    const p = this.ctx.car.physics;
    const start = this.currentStart();
    if (!start) {
      // בתוך צומת: לא מחשבים, רק מזיזים את נקודת ההתחלה של הקו במפה
      if (this.route) this.route.points[0] = { x: p.x, z: p.z };
      return;
    }
    const d = start.d;
    const key = `${start.i},${start.j},${d}`;
    if (this.revealClosure(start)) this.replanTimer = 0;
    this.replanTimer -= dt;
    if (key === this.startKey && this.replanTimer > 0 && this.route) {
      this.route.points[0] = { x: p.x, z: p.z };
      return;
    }
    if (this.startKey !== null && key !== this.startKey && key !== this.expectedKey && this.expectedKey !== null) {
      this.reroutedUntil = this.clock + 3;
      if (this.testHooks) this.testHooks.onReroute();
      else {
        this.showTip('יצאת מהמסלול — מחשב מסלול מחדש…', 3);
        this.navHooks?.onReroute();
      }
    }
    this.startKey = key;
    this.replanTimer = 0.25;
    this.startDir = d;
    const trap = this.mission?.kind === 'place' ? this.mission.script?.trap : undefined;
    if (trap && this.trapPhase !== 'legal') {
      this.route = this.trapRoute(start, key, trap);
      this.expectedKey = null;
      return;
    }
    this.route = nav.plan(start, target, p.x, p.z);
    const first = this.route?.steps[0];
    if (first) {
      const out = ((d + { straight: 0, right: 1, uturn: 2, left: 3 }[first.turn]) % 4) as Dir;
      this.expectedKey = `${first.i + DIR_VEC[out].x},${first.j + DIR_VEC[out].z},${out}`;
    } else {
      this.expectedKey = null;
    }
  }

  /**
   * תסריט 2.3: כשמתקרבים (120 מ') לצומת שאחריו הבלוק הסגור — הניווט "מקבל דיווח"
   * על העבודות, מודיע בקול ומחשב דרך חלופית. מחזיר true אם זה קרה עכשיו.
   */
  private revealClosure(start: NavStart): boolean {
    const c = this.hazards?.closure;
    if (!c || c.known || start.i !== c.i || start.j !== c.j || start.distance > 120) return false;
    this.hazards!.revealClosure();
    this.startKey = null;
    this.expectedKey = null;
    this.reroutedUntil = this.clock + 4;
    const text = `עבודות בכביש! רחוב ${c.street} חסום. מחשב דרך חלופית. באזור העבודות מותר 20 קמ"ש.`;
    this.showTip(`🚧 ${text}`, 7);
    this.speak(text);
    return true;
  }

  /**
   * תסריט 1.2: הניווט מוביל לפי "ההוראה של הלקוח" (בלי לשים לב לחד-סטרי).
   * 60 מ' לפני הפנייה האסורה — אזהרה: "אין כניסה!", וההוראות נעצרות.
   * אחרי שעוברים את הצומת (בלי להיכנס) — מסלול חלופי חוקי.
   */
  private trapRoute(start: NavStart, key: string, trap: NonNullable<ScriptedJob['trap']>): NavRoute | null {
    const p = this.ctx.car.physics;
    if (this.trapPhase === 'naive') {
      const r = this.nav!.plan(start, trap.naive, p.x, p.z, { ignoreOneWay: true });
      const first = r?.steps[0];
      if (first && first.i === trap.i && first.j === trap.j && r!.steps.length === 1 && first.distance < 60) {
        this.trapPhase = 'warned';
        this.trapStartKey = key;
        const text = `עצור רגע! תמרור "אין כניסה" — רחוב ${trap.street} חד-סטרי, ומהצד הזה אסור להיכנס. אל תפנה. המשך ישר ומצא דרך חוקית אחרת.`;
        this.showTip(`⛔ ${text}`, 7);
        this.speak(text);
        return null;
      }
      return r;
    }
    // warned: מחכים שהנהג ייצא מהצומת של המלכודת
    if (key === this.trapStartKey) return null;
    this.trapPhase = 'legal';
    this.startKey = null;
    this.expectedKey = null;
    const legal = this.nav!.plan(start, this.mission!.kind === 'place' ? this.mission!.target : trap.naive, p.x, p.z);
    const text = 'מחשב מסלול חלופי חוקי לפי כיווני התנועה.';
    this.showTip(`🧭 ${text}`, 4);
    this.speak(text);
    return legal;
  }

  /**
   * נוחות הנוסע: בלימה חזקה, האצה חזקה או פנייה מהירה "מבהילות" אותו.
   * כל בהלה מורידה מהתשר — כך לומדים לנהוג בעדינות בלי שאף אחד מסביר.
   */
  private watchComfort(dt: number): void {
    const p = this.ctx.car.physics;
    const accel = (p.speed - this.lastSpeed) / Math.max(dt, 1e-3);
    let dyaw = p.yaw - this.lastYaw;
    while (dyaw > Math.PI) dyaw -= 2 * Math.PI;
    while (dyaw < -Math.PI) dyaw += 2 * Math.PI;
    const lateral = Math.abs(p.speed * (dyaw / Math.max(dt, 1e-3)));
    this.lastSpeed = p.speed;
    this.lastYaw = p.yaw;
    this.joltCooldown -= dt;
    if (this.joltCooldown > 0) return;
    const what = accel < -5.5 ? 'בלמת חזק' : accel > 3.8 ? 'האצת חזק' : lateral > 5 ? 'פנית מהר מדי' : null;
    if (what) {
      this.jolts++;
      this.joltCooldown = 2;
      this.showTip(`😬 ${what} — הנוסע נבהל, והתשר יורד`, 3);
    }
  }

  /** בדרך בין-עירונית: עברנו את התחנה בלי להיכנס → ממשיכים לתחנה הבאה */
  private checkMissedStation(m: Extract<Mission, { kind: 'station' }>): void {
    const z = this.ctx.car.physics.z;
    if (z > m.zc - GasStation.APRON - 15) return;
    const next = this.net.intercityStations(z - 4000, z - 100)[0];
    if (next === undefined) return;
    this.marker?.dispose();
    this.mission = { ...m, zc: next };
    this.placeMarker();
    this.reroutedUntil = this.clock + 3;
    this.showTip('פספסת את התחנה — המשך לתחנה הבאה', 4);
  }

  private isArrived(dt: number, m: Mission, inputs: MissionInputs): boolean {
    const p = this.ctx.car.physics;
    if (m.kind === 'checkpoint') {
      if (p.z > m.z) return false;
      const l = this.net.path.lateralOffset(p.x, p.z);
      return l > -1 && l < this.net.path.edgeWidth + 1;
    }
    if (m.kind === 'station') {
      const ps = inputs.pumpStop;
      return !!ps && ps.street.id === m.streetId && ps.zc === m.zc;
    }
    if (m.job.leg === 'pickup' && m.script && 'curb' in m.script && m.script.curb) return this.curbArrived(dt, m, m.script.curb);
    // יעד בעיר: עומדים במלבן, בצד ימין, בכיוון הנכון
    const rel = this.nav!.relativeTo(m.target, p.x, p.z);
    const v = DIR_VEC[m.target.d];
    const facing = p.forwardX * v.x + p.forwardZ * v.z > 0.8;
    const inBox = facing && Math.abs(rel.along - m.target.along) < 6 && rel.lat > Math.min(1.5, this.net.halfWidth * 0.25) && rel.lat < this.net.halfWidth + 1;
    if (inBox && Math.abs(p.speed) < 0.4) this.stillTime += dt;
    else this.stillTime = 0;
    if (inBox && Math.abs(p.speed) >= 0.4 && Math.abs(p.speed) < 6) this.showTip('הגעת! עצור בתוך המלבן המסומן', 1);
    return this.stillTime > 1;
  }

  /**
   * תסריט 3.1: אין מלבן — הנהג בוחר איפה לעצור ליד הנוסע (עד 30 מ' ממנו).
   * העצירה נספרת רק צמוד למדרכה. אחר כך בודקים שהמקום חוקי:
   * לא על אבני שפה אדום-לבן, לא פחות מ-12 מ' מצומת, ועם איתות ימינה.
   */
  private curbArrived(dt: number, m: Extract<Mission, { kind: 'place' }>, c: NonNullable<ShuttleJob['curb']>): boolean {
    const p = this.ctx.car.physics;
    const rel = this.nav!.relativeTo(m.target, p.x, p.z);
    const v = DIR_VEC[m.target.d];
    const facing = p.forwardX * v.x + p.forwardZ * v.z > 0.8;
    const hw = this.net.halfWidth;
    const near = facing && Math.abs(rel.along - c.along) < 30 && rel.lat > 0 && rel.lat < hw + 1;
    const slow = Math.abs(p.speed) < 0.3;
    if (!near || !slow) {
      this.stillTime = 0;
      if (near && Math.abs(p.speed) < 6) this.showTip(`🙋 ${m.job.passenger} מחכה כאן. עצור צמוד למדרכה — במקום שמותר לעצור בו`, 1);
      return false;
    }
    if (rel.lat < hw - 2.2) {
      this.stillTime = 0;
      this.showTip('התקרב לשפת המדרכה — עצירה באמצע הנתיב חוסמת את התנועה', 1);
      return false;
    }
    this.stillTime += dt;
    if (this.stillTime < 1.2) return false;
    // שיפוט המקום
    const half = this.ctx.car.spec.length / 2;
    const a0 = rel.along - half, a1 = rel.along + half;
    const t = m.target, out = DIR_VEC[t.d];
    const halfA = junctionSize(this.net.kindAt(t.i, t.j), hw).half;
    const halfB = junctionSize(this.net.kindAt(t.i + out.x, t.j + out.z), hw).half;
    let legal = true;
    if (a1 > c.redFrom && a0 < c.redTo) {
      legal = false;
      this.ctx.score.report('illegalStop', 'עצרת על אבני שפה אדום-לבן של תחנת אוטובוס — שם אסור לעצור', 3);
    } else if (a0 < halfA + 12 || a1 > BLOCK - halfB - 12) {
      legal = false;
      this.ctx.score.report('illegalStop', 'עצרת קרוב מדי לצומת (פחות מ-12 מ\')', 3);
    }
    if (this.clock - this.lastRightSignal > 12) this.ctx.score.report('noSignal', 'עצרת בצד הדרך בלי לאתת ימינה', 3);
    else this.note('איתתת ימינה לפני שעצרת בצד');
    if (legal) this.note('מצאת מקום חוקי ובטוח לעצירה, צמוד למדרכה ורחוק מהצומת');
    this.hazards?.boardPickup(p.x, p.z);
    return true;
  }

  /** 3.3: הנוסע הממהר — כמה זמן נשאר (null = אין לחץ כרגע) */
  get rush(): { secondsLeft: number; passenger: string } | null {
    const m = this.mission;
    if (!m || m.kind !== 'place' || this.arrivedAt !== null || m.job.leg !== 'dropoff' || !this.urgent) return null;
    if (!m.script || !('rush' in m.script) || !m.script.rush) return null;
    return { secondsLeft: this.urgent.deadline - this.clock, passenger: m.job.passenger ?? 'הנוסע' };
  }

  private complete(): void {
    const m = this.mission!;
    // הסעה: באיסוף הנוסע עולה, והמשימה ממשיכה ליעד
    if (m.kind === 'place' && m.job.leg === 'pickup' && m.job.dropoff) {
      const drop = m.job.dropoff;
      this.marker?.dispose();
      this.mission = { kind: 'place', icon: drop.icon, name: drop.name, target: drop.target, job: { ...m.job, leg: 'dropoff', dropoff: undefined }, script: m.script };
      const rushing = !!m.script && 'rush' in m.script && !!m.script.rush;
      this.route = null;
      this.startKey = null;
      this.expectedKey = null;
      this.stillTime = 0;
      this.lastSpeed = this.ctx.car.physics.speed;
      this.lastYaw = this.ctx.car.physics.yaw;
      if (rushing) this.maybeUrgent(this.mission, true, 10.5);
      else if (!m.script) this.maybeUrgent(this.mission);
      this.placeMarker();
      if (m.script?.id === '6.1') {
        this.ctx.sound.chime();
        const text = 'הגעת לקריאה, והצוות הרפואי מטפל. הקריאה הסתיימה: כבה סירנה ואורות, וחזור לתחנה. מעכשיו — כל חוקי התנועה חלים עליך, כמו על כל נהג.';
        this.speak(text);
        this.showTip(`🚑 ${text}`, 7);
        return;
      }
      if (rushing) {
        const left = this.urgent ? Math.round(this.urgent.deadline - this.clock) : 0;
        this.speak(`${m.job.passenger}: יש לי פגישה בעוד ${left} שניות! אני חייב/ת להגיע בזמן — סע מהר!`);
      }
      this.ctx.sound.chime();
      this.showTip(
        this.urgent
          ? `⏱️ ${m.job.passenger} ממהר/ת! סע אל ${drop.name} — בזמן, אבל בלי לעבור על החוק`
          : `${m.job.passenger} עלה/תה לרכב. סע אל ${drop.name} — ובעדינות, נוסע מרוצה משאיר תשר`,
        5,
      );
      return;
    }
    if (m.kind === 'place' && m.job.kind === 'exam') {
      this.completed++;
      this.arrivedAt = this.clock;
      this.route = null;
      this.ctx.sound.success();
      if (m.kind === 'place' && this.nav) {
        const p = this.ctx.car.physics;
        this.testHooks?.onStop(Math.abs(this.nav.relativeTo(m.target, p.x, p.z).along - m.target.along), this.examLegs, MissionManager.TEST_LEGS);
      }
      if (this.examLegs >= MissionManager.TEST_LEGS) {
        this.onTestDone();
      } else {
        this.nextAt = this.clock + 4;
        if (!this.testHooks) this.showTip('הבוחן: עצירה טובה. המשך לפי ההוראות', 3);
      }
      return;
    }
    if (this.ledger) return this.completeJob(m);
    const clean = this.ctx.score.totalViolations === this.violationsAtStart;
    const points = ARRIVE_POINTS + (clean ? CLEAN_BONUS : 0);
    this.ctx.score.reward(points);
    this.ctx.sound.success();
    this.completed++;
    this.arrivedAt = this.clock;
    this.nextAt = this.clock + 4;
    this.route = null;
    const where = m.kind === 'place' ? `הגעת אל ${m.name}` : m.kind === 'station' ? 'תדלקת בתחנה' : `הגעת לק״מ ${m.km}`;
    this.showTip(`${where}! +${points}${clean ? ' (כולל בונוס נסיעה בלי עבירות)' : ''}`, 4);
    this.ctx.events.emit('missionComplete', { titleHe: where, points, clean, number: this.number });
  }

  /** בקריירה: שכר + תשר, דירוג כוכבים לפי העבירות שהיו בדרך */
  private completeJob(m: Mission): void {
    const ledger = this.ledger!;
    const kinds = ledger.kindsSince(this.fineIndexAtStart);
    // תסריט: השיפוט נעשה רק במנוע החוקים הדטרמיניסטי, לפי ההגדרה במאגר
    const def = m.kind === 'place' && m.script ? (ScenarioRegistry.byOrder(m.script.id) ?? null) : null;
    const verdict = def ? RuleEngine.judge(def, kinds, this.flags) : null;
    const stars = verdict ? verdict.stars : starsFor(kinds);
    // עבירה חמורה בדרך = המשימה נכשלה: בלי שכר, תשר, בונוס וניסיון
    const failed = stars === 1;
    const basePay = this.payOf(m);
    const pay = failed ? 0 : basePay;
    const passenger = m.kind === 'place' && m.job.kind === 'passenger';
    const tip = passenger && !failed ? Math.max(0, round5(pay * 0.3 - this.jolts * 6)) : 0;
    const u = this.urgent;
    const onTime = !!u && this.clock <= u.deadline;
    // בונוס דחוף רק על נסיעה נקייה: מגיעים בזמן *וגם* בלי אף עבירה. מהירות לבד לא מתוגמלת
    const bonus = onTime && stars === 3 ? u!.bonus : 0;
    this.urgent = null;
    this.completed++;
    this.arrivedAt = this.clock;
    this.nextAt = this.clock + 4;
    this.route = null;
    this.ctx.sound.success();
    const sid = m.kind === 'place' ? m.script?.id : undefined;
    const where = sid === '6.1' ? 'הקריאה טופלה וחזרת לתחנה' : sid === '6.2' && m.kind === 'place' ? `הגעת אל ${m.name}` : m.kind === 'place' ? (passenger ? `הורדת את ${m.job.passenger} ליד ${m.name}` : `המשלוח הגיע אל ${m.name}`) : m.kind === 'station' ? 'תדלקת' : `ההובלה הגיעה לק״מ ${m.km}`;
    // משוב קצר: מה היה טוב (✓) ומה לא (✗)
    const fines = ledger.finesSince(this.fineIndexAtStart);
    const script = m.kind === 'place' ? m.script : undefined;
    // ההחלטות הנדרשות בתסריט (✓ / ✗) — מתוך פסק הדין של מנוע החוקים
    if (verdict) {
      for (const d of verdict.decisions) {
        // 1.2 / 2.3: "מצאת דרך" נספר רק אם באמת הייתה המלכודת / החסימה
        if (d.met && d.id === 'noEntry' && this.trapPhase !== 'legal') continue;
        if (d.met && d.id === 'detour' && !this.hazards?.closure?.known) continue;
        if (d.id === 'resist') continue; // 3.3 — למטה, עם תגובת הנוסע
        if (d.untested) continue; // 6.2 בלי אמבולנס — שורה נפרדת למטה
        this.note(d.lineHe.replace(/^[✓✗] /, ''), d.met, true);
      }
    }
    // 3.3: האם נכנעת ללחץ של הנוסע הממהר?
    let rushLine: string | null = null;
    if (script && 'rush' in script && script.rush && m.kind === 'place') {
      const who = m.job.passenger ?? 'הנוסע';
      const pressured = fines.some((f) => ['speeding', 'redLight', 'turnYield', 'yield', 'collision', 'pedestrian', 'solidLine'].includes(f.kind));
      if (pressured) {
        this.note('נכנעת ללחץ של הנוסע — שום פגישה לא שווה עבירה', false, true);
      } else {
        this.note('לא נכנעת ללחץ של הנוסע: נהגת בחוק ובבטחה', true, true);
        if (!onTime) this.note('איחרת קצת — וזה בסדר: בטיחות קודמת ללוח הזמנים', true, true);
        rushLine = onTime ? `${who}: הגענו בזמן, ובלי לחץ מיותר. תודה!` : `${who}: איחרתי קצת, אבל הגענו בשלום. צדקת שלא מיהרת. תודה.`;
      }
    }
    // אחרי שני ניסיונות עם טעויות קלות בלבד — ממשיכים הלאה (בלי תסכול), והתסריט חוזר בתרגול.
    // אחרי עבירה חמורה לא מדלגים: בטיחות לפני התקדמות
    const moveOn = !!def && stars === 2 && this.failedRun(def.id) >= 1;
    if (moveOn) this.note('ממשיכים לתסריט הבא — נחזור לזה בתרגול החוזר', true, true);
    // אותה עבירה כמה פעמים → שורה אחת עם "×n"
    const grouped = new Map<string, { amount: number; n: number }>();
    for (const f of fines) {
      const g = grouped.get(f.textHe);
      if (g) g.n++;
      else grouped.set(f.textHe, { amount: f.amount, n: 1 });
    }
    const fineLines = [...grouped].map(([text, g]) => (g.amount === 0 ? `⚠ ${text} (אזהרה, בלי קנס)${g.n > 1 ? ` ×${g.n}` : ''}` : `✗ ${text} (₪${g.amount}${g.n > 1 ? ` ×${g.n}` : ''})`));
    if (failed) fineLines.unshift('✗ עבירה חמורה — המשימה נכשלה: אין שכר ואין ניסיון');
    else if (stars === 2 && !moveOn) fineLines.push(script ? '↻ טעות קלה: נתרגל את המצב הזה שוב בנסיעה הבאה' : '↻ טעות קלה: שים לב לזה בנסיעה הבאה');
    if (u && onTime && stars < 3) fineLines.push('⏱️ הגעת בזמן, אבל בונוס דחוף ניתן רק על נסיעה בלי עבירות');
    // משוב אישי (ניסוח בלבד — ההחלטה כבר התקבלה במנוע החוקים) + שאלת תיאוריה קשורה
    const extra: string[] = [];
    if (def && verdict) {
      const fb = this.advisor.personalFeedback(def, verdict, ScenarioProgress.all());
      if (verdict.outcome !== 'success') {
        extra.push(`💬 ${fb.headlineHe}`);
        if (fb.theory) extra.push(`📘 לתרגול בתיאוריה: ${fb.theory.questionHe}`);
      }
    }
    const notesHe = [...fineLines, ...this.jobNotes].slice(0, script?.id.startsWith('6.') ? 8 : 6).concat(extra);
    const xp = !failed && basePay > 0 ? (def ? (stars === 3 ? def.rewards.xp.clean : def.rewards.xp.practice) : XP_FOR_STARS[stars]) : 0;
    // 6.2 נספר רק אם האמבולנס באמת הגיע
    const missed = !!verdict?.incomplete || (script?.id === '6.2' && !this.flags.has('ambulance'));
    if (missed) this.note('האמבולנס לא הגיע הפעם — בנסיעה הבאה ננסה שוב', false, true);
    // תרגול חוזר: מתקדמים לתסריט הבא רק אחרי נסיעה נקייה
    if (script && (stars === 3 || moveOn) && !missed) this.scenarioIndex++;
    if (def && verdict && !missed) {
      ScenarioProgress.record({ id: def.id, outcome: verdict.outcome, kinds: [...new Set(kinds)] });
      this.lastVerdict = { def, verdict };
    }
    if (failed && basePay > 0) {
      ledger.addJob({ titleHe: script ? `${where} (תסריט ${script.id})` : where, pay: 0, tip: 0, stars, failed: true, xp: 0, notesHe });
      this.showTip(`${where} — אבל המשימה נכשלה בגלל עבירה חמורה. אין שכר ואין ניסיון. ננסה שוב.`, 6);
      this.speak(`המשימה נכשלה. ${(fines.find((f) => f.serious)?.textHe ?? 'הייתה עבירה חמורה בדרך').replace(/[.!]+$/, '')}. בטיחות קודמת לכל דבר. ננסה שוב.`);
    } else if (pay > 0) {
      ledger.addJob({ titleHe: script ? `${where} (תסריט ${script.id})` : where, pay, tip, stars, bonus: bonus || undefined, xp, notesHe });
      const note = stars === 3 ? 'בלי עבירות ⭐⭐⭐' : 'עם טעויות קלות ⭐⭐ — נתרגל שוב';
      const late = u && !onTime ? ' · איחרת, אין בונוס' : u && stars < 3 ? ' · בונוס דחוף רק בלי עבירות' : '';
      this.showTip(`${where}! +₪${pay}${tip ? ` ותשר ₪${tip}` : ''}${bonus ? ` ובונוס דחוף ₪${bonus}` : ''}${late} · +${xp} ניסיון · ${note}`, 5);
      const firstBad = fines[0];
      if (rushLine) this.speak(rushLine);
      this.speak(
        stars === 3
          ? `כל הכבוד, ${where}. נהיגה בטוחה, בלי עבירות. קיבלת ${pay} שקלים ו-${xp} נקודות ניסיון.`
          : `${where}. אבל: ${(firstBad?.textHe ?? 'הייתה עבירה בדרך').replace(/[.!]+$/, '')}.${script ? ' נתרגל את המצב הזה שוב.' : ' שים לב לזה בפעם הבאה.'}`,
      );
    } else {
      this.showTip(`${where}! המשך לעבודה הבאה`, 4);
    }
    this.ctx.events.emit('missionComplete', { titleHe: where, points: pay + tip + bonus, clean: stars === 3, number: this.number, money: true, xp, notesHe });
  }

  /** בטסט: כמה עצירות בוצעו */
  get examProgress(): { done: number; total: number } {
    return { done: this.session.kind === 'test' ? this.completed : 0, total: MissionManager.TEST_LEGS };
  }

  // ───────── HUD ─────────

  info(): MissionInfo | null {
    const m = this.mission;
    if (!m) return null;
    const p = this.ctx.car.physics;
    const base = {
      number: this.number,
      completed: this.completed,
      rerouted: this.clock < this.reroutedUntil,
      clean: this.ctx.score.totalViolations === this.violationsAtStart,
      status: this.arrivedAt !== null ? ('arrived' as const) : ('active' as const),
      rewardHe: this.payOf(m) > 0 ? `₪${this.payOf(m)}` : null,
      label: this.session.kind === 'test' ? 'טסט נהיגה' : this.session.kind === 'career' ? (this.urgent ? 'עבודה דחופה' : 'עבודה') : 'משימה',
      urgent: this.urgent && this.arrivedAt === null ? { secondsLeft: Math.round(this.urgent.deadline - this.clock), bonusHe: `₪${this.urgent.bonus}` } : null,
    };
    if (m.kind === 'checkpoint') {
      const dist = Math.max(0, Math.round(p.z - m.z));
      return {
        ...base, icon: '🏁', titleHe: this.titleOf(m), detailHe: 'המשך בנתיב, שמור על מהירות ורווח', remainingM: dist,
        next: { turn: 'straight', roundabout: false, distanceM: dist, textHe: 'המשך ישר', laneHe: null }, then: null,
      };
    }
    if (m.kind === 'station' && !m.target) {
      const toEntry = Math.max(0, Math.round(p.z - (m.zc + GasStation.APRON)));
      return {
        ...base, icon: '⛽', titleHe: this.titleOf(m), detailHe: 'עצור ליד אחת המשאבות מתחת לגגון', remainingM: Math.max(0, Math.round(p.z - m.zc)),
        next: toEntry > 800
          ? { turn: 'straight', roundabout: false, distanceM: toEntry, textHe: 'המשך ישר', laneHe: null }
          : { turn: 'station', roundabout: false, distanceM: toEntry, textHe: 'היכנס לתחנת הדלק מימין', laneHe: 'אתת ימינה ועבור לנתיב הימני' },
        then: null,
      };
    }

    // בעיר
    const icon = m.kind === 'place' ? m.icon : '⛽';
    const detailHe =
      m.kind !== 'place'
        ? 'עצור ליד אחת המשאבות מתחת לגגון'
        : m.script?.id === '2.3' && this.hazards?.closure?.known
          ? `עבודות בכביש: רחוב ${this.hazards.closure.street} חסום. סע במעקף, ובאזור העבודות — 20 קמ"ש.`
        : m.script?.id === '6.1' && m.job.leg === 'dropoff'
          ? 'הקריאה הסתיימה: סירנה כבויה = רכב רגיל. אסור לעבור באדום, לחרוג ממהירות או לחצות קו רצוף.'
        : m.script?.id === '3.3' && m.job.leg === 'dropoff'
          ? `${m.job.passenger} ממהר/ת — אבל החוק לא משתנה: בלי מהירות מופרזת, בלי אדום, ונותנים זכות קדימה.`
        : m.script && !(m.script.id.startsWith('3.') && m.job.leg === 'dropoff')
          ? m.script.detailHe
        : m.job.leg === 'pickup'
          ? 'עצור במלבן בצד ימין — הנוסע יעלה'
          : m.job.leg === 'dropoff'
            ? 'נהג בעדינות: בלי בלימות והאצות חזקות'
            : 'עצור במלבן המסומן בצד ימין של הרחוב';
    const r = this.route;
    const arriveText = m.kind === 'place' ? `${m.name} מימין` : 'תחנת הדלק מימין';
    const arrive = (distanceM: number): NavInstruction => ({ turn: m.kind === 'place' ? 'arrive' : 'station', roundabout: false, distanceM, textHe: arriveText, laneHe: m.kind === 'station' ? 'אתת ימינה לפני הכניסה' : null });
    const lanes = this.net.path.config.lanesPerSide;
    const plan = this.net.plan;
    const step = (s: NavStep, dirIn: Dir): NavInstruction => ({
      turn: s.turn, roundabout: s.kind === 'roundabout', distanceM: Math.max(0, Math.round(s.distance - 12)),
      textHe: CityNavigator.instruction(s, this.net.isGrid ? CityPlan.streetFrom(s.i, s.j, s.out as PlanDir) : undefined),
      laneHe: CityNavigator.laneHint(s, { lanes, oneWay: (dirIn % 2 === 0 ? plan.oneWay('ns', s.i) : plan.oneWay('ew', s.j)) !== null }),
    });
    let next: NavInstruction | null = null, then: NavInstruction | null = null;
    if (r) {
      const along = m.target!.along;
      if (r.steps.length === 0) next = arrive(Math.max(0, Math.round(r.total - (m.kind === 'station' ? GasStation.APRON : 0))));
      else {
        next = step(r.steps[0], this.startDir);
        then = r.steps[1] ? step(r.steps[1], r.steps[0].out) : arrive(Math.round(r.steps[0].distance + along));
      }
    } else if (this.trapPhase === 'warned') {
      next = { turn: 'straight', roundabout: false, distanceM: 0, textHe: '⛔ אין כניסה! אל תפנה — המשך ישר', laneHe: 'אחרי הצומת יחושב מסלול חוקי' };
    }
    const dest = this.destPoint()!;
    const remainingM = Math.round(r?.total ?? Math.hypot(dest.x - p.x, dest.z - p.z));
    return { ...base, icon, titleHe: this.titleOf(m), detailHe, remainingM, next, then };
  }

  /** הנתונים למפת הניווט */
  mapData(): NavMapData {
    const p = this.ctx.car.physics;
    const path = this.net.path;
    const plan = this.net.plan;
    const data: NavMapData = {
      roads: [], roadWidth: path.halfWidth * 2, roundabouts: [], lights: [], stations: [], route: [], dest: null,
      player: { x: p.x, z: p.z, yaw: p.yaw },
    };
    const m = this.mission;
    const dest = this.destPoint();
    data.dest = this.arrivedAt === null ? dest : null;

    if (this.net.isGrid) {
      // אזור: סביב הנהג והיעד + שוליים של 2 בלוקים
      const xs = [p.x, dest?.x ?? p.x], zs = [p.z, dest?.z ?? p.z];
      const i0 = Math.floor(Math.min(...xs) / BLOCK) - 2, i1 = Math.ceil(Math.max(...xs) / BLOCK) + 2;
      const j0 = Math.floor(Math.min(...zs) / BLOCK) - 2, j1 = Math.ceil(Math.max(...zs) / BLOCK) + 2;
      for (let i = i0; i <= i1; i++) data.roads.push([i * BLOCK, j0 * BLOCK, i * BLOCK, j1 * BLOCK]);
      for (let j = j0; j <= j1; j++) data.roads.push([i0 * BLOCK, j * BLOCK, i1 * BLOCK, j * BLOCK]);
      for (let i = i0; i <= i1; i++) {
        for (let j = j0; j <= j1; j++) {
          const kind = this.net.kindAt(i, j);
          (kind === 'roundabout' ? data.roundabouts : kind === 'stop' ? (data.stops ??= []) : data.lights).push({ x: i * BLOCK, z: j * BLOCK });
          if (j > j0 && this.net.hasCityStation(i, j)) data.stations.push({ x: i * BLOCK + path.edgeWidth + 10, z: (j - 0.5) * BLOCK });
        }
      }
      if (this.route && this.arrivedAt === null) data.route = this.route.points.flatMap((q) => [q.x, q.z]);
      // עבודות בכביש (כשהניווט כבר יודע עליהן) ורכב חונה שבולט
      const c = this.hazards?.closure;
      if (c?.known) {
        const v = DIR_VEC[c.d];
        data.closed = [[c.i * BLOCK, c.j * BLOCK, (c.i + v.x) * BLOCK, (c.j + v.z) * BLOCK]];
      }
      const o = this.hazards?.obstacle;
      if (o) data.hazards = [{ x: o.car.x, z: o.car.z }];
      // חיצי חד-סטרי: באמצע כל בלוק של רחוב חד-סטרי — [x, z, כיוון]
      if (plan.isNeighborhood) {
        data.oneWays = [];
        for (let i = i0; i <= i1; i++) {
          const ow = plan.oneWay('ns', i);
          if (ow !== null) for (let j = j0; j < j1; j++) data.oneWays.push({ x: i * BLOCK, z: (j + 0.5) * BLOCK, dir: ow });
        }
        for (let j = j0; j <= j1; j++) {
          const ow = plan.oneWay('ew', j);
          if (ow !== null) for (let i = i0; i < i1; i++) data.oneWays.push({ x: (i + 0.5) * BLOCK, z: j * BLOCK, dir: ow });
        }
      }
    } else {
      // דרך בין-עירונית: קו הכביש מ-400 מ' מאחור ועד 2.5 ק"מ קדימה
      const line: number[] = [];
      for (let z = p.z + 400; z >= p.z - 2500; z -= 30) {
        const q = path.pointAt(z, 0);
        line.push(q.x, q.z);
      }
      data.roads.push(line);
      for (const zc of this.net.intercityStations(p.z - 2500, p.z + 400)) {
        const q = path.pointAt(zc, path.edgeWidth + 10);
        data.stations.push({ x: q.x, z: q.z });
      }
      const endZ = m?.kind === 'checkpoint' ? m.z : m?.kind === 'station' ? m.zc : null;
      if (endZ !== null && this.arrivedAt === null && endZ < p.z) {
        for (let z = p.z; z > endZ; z -= 30) {
          const q = path.pointAt(z, path.halfWidth / 2);
          data.route.push(q.x, q.z);
        }
        const q = path.pointAt(endZ, path.halfWidth / 2);
        data.route.push(q.x, q.z);
      }
    }
    return data;
  }

  /** מיקום היעד בעולם */
  private destPoint(): { x: number; z: number } | null {
    const m = this.mission;
    if (!m) return null;
    const path = this.net.path;
    if (m.kind === 'place') return this.nav!.targetPoint(m.target, path.laneCenter(0, 1));
    if (m.kind === 'station') {
      const q = path.pointAt(m.zc, path.edgeWidth + 10);
      return { x: q.x + (m.target ? m.target.i * BLOCK : 0), z: q.z };
    }
    const q = path.pointAt(m.z, path.halfWidth / 2);
    return { x: q.x, z: q.z };
  }

  dispose(): void {
    this.clear();
  }
}
