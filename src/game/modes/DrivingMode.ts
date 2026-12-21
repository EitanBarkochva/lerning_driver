import { FUEL_PRICE_PER_PERCENT } from '../../career/Fines';
import { RuleEngine } from '../../scenarios/RuleEngine';
import type { DriveSession, DriverInput, GameSnapshot, ReplayFrame, ShiftReport, ViolationKind } from '../../types';
import { Collision } from '../core/Collision';
import { MissionManager } from '../missions/MissionManager';
import { CityNavigator, DIR_VEC, rightOf, turnDir } from '../missions/CityNavigator';
import { ExamBay } from '../test/ExamBay';
import { EXAM_LENGTH, ExamPlanner } from '../test/ExamPlanner';
import { ExamScript } from '../test/ExamScript';
import { Hazards, WORKS_LIMIT } from '../world/Hazards';
import { EmergencyKit } from '../vehicles/EmergencyKit';
import type { Pedestrian } from '../world/Intersection';
import { NavVoice } from '../missions/NavVoice';
import { ShiftLedger } from '../missions/ShiftLedger';
import { DrivingExaminer } from '../test/DrivingExaminer';
import { junctionSize, RING, type ApproachIndex, type Intersection } from '../world/Intersection';
import { GasStation } from '../world/GasStation';
import { CityPlan, type PlanDir } from '../world/CityPlan';
import { BLOCK, RoadNetwork } from '../world/RoadNetwork';
import type { Street } from '../world/Street';
import { EventDirector, type EventFrame, type EventProbe, type EventWorld } from '../events/EventDirector';
import { EventProps, type PlayerLite, type StreetFrame } from '../events/EventProps';
import { EVENT_DEFS, type DrivingEventId } from '../events/EventCatalog';
import type { GameMode, ModeContext } from './GameMode';

type Turn = 'straight' | 'right' | 'left' | 'uturn';


/** כמה דלק (באחוזים) יש בהתחלה (לפי סוג הנסיעה), וכמה נשרף בכל מטר */
const START_FUEL: Record<DriveSession['kind'], number> = { free: 30, career: 60, test: 100 };
/** בטסט: יותר מזה טעויות קלות = נכשלת */
const TEST_MAX_MINOR = 4;
const FUEL_PER_M = 100 / 5000; // מכל מלא = 5 ק"מ (מקוצר, בשביל המשחק)
const REFUEL_PER_SEC = 9;
/** רכב ביטחון בתפקיד (סירנה + אורות): כמה מעל המהירות מותר, ובאיזו מהירות מותר לחצות אדום */
const EMERGENCY_EXTRA_KMH = 30;
const EMERGENCY_RED_KMH = 25;
const TURN_HE: Record<Turn, string> = { straight: 'ישר', right: 'ימינה', left: 'שמאלה', uturn: 'פניית פרסה' };
/** כיוון הנסיעה (0 צפון, 1 מזרח, 2 דרום, 3 מערב) מתוך וקטור */
const dirOf = (x: number, z: number): PlanDir => (x > 0.5 ? 1 : x < -0.5 ? 3 : z < 0 ? 0 : 2);

/** מעבר אחד בצומת: מאיפה נכנסנו, ובאיזה נתיב */
interface Transit {
  ix: Intersection;
  /** כיוון הנסיעה בכניסה (וקטור יחידה בעולם) */
  inX: number;
  inZ: number;
  lane: number | null;
  /** הגענו לצומת מרחוב חד-סטרי */
  oneWayIn: boolean;
}

/** הצומת הבא לאורך הרחוב, מנקודת המבט של הנהג */
interface JunctionAhead {
  ix: Intersection;
  approach: ApproachIndex;
  /** מטרים עד מרכז הצומת */
  u: number;
}

/**
 * DrivingMode — נהיגה חופשית (עיר / דרך מהירה / הרים).
 *
 * אחראי על:
 *   1. "מפת הדרכים" (RoadNetwork): רחובות, צמתים, כיכרות ותנועה
 *   2. "הבוחן": בדיקת חוקי תנועה — מהירות, רמזור, איתות, נתיב בפנייה,
 *      זכות קדימה בכיכר, כיוון נסיעה בכיכר, הולכי רגל
 *   3. קריירה וטסט: קנסות בכסף (ShiftLedger), ובטסט — עבירה חמורה = כישלון
 *   4. דלק, תחנות דלק, שוליים ותקלות
 *   5. משימות וניווט (MissionManager)
 */
export class DrivingMode implements GameMode {
  private net!: RoadNetwork;
  private missions!: MissionManager;
  /** שלב 2: הולך רגל מתוסרט, רכב חונה שבולט, עבודות בכביש */
  private hazards!: Hazards;
  /** 2.1: מה כבר נאמר על הולך הרגל המתוסרט */
  private crossJudge: { ped: Pedestrian; fast: boolean; yielded: boolean } | null = null;
  /** 3.2: מעקב אחרי הפנייה שמאלה בצומת העמוס */
  private busyJudge: { key: object; inside: boolean; waited: boolean; done: boolean; bad: boolean } | null = null;
  /** 3.3: מתי הנוסע הממהר דיבר לאחרונה, ומה כבר נאמר */
  private rushTalk = { last: -100, said: new Set<string>(), redSince: -1 };
  /** 2.2: מעקב אחרי העקיפה של הרכב החונה */
  /** שלב הבונוס: בר התאורה והפסים על הרכב שלנו (6.1) */
  private kit: EmergencyKit | null = null;
  /** 6.1: מעקב אחרי השימוש בסירנה */
  private responder = { role: null as 'call' | 'return' | 'private' | null, sirenUsed: false, offNoted: false, misuse: 0, fined: false, redOk: 0, tippedSpeed: false };
  /** 6.2: שיפוט פינוי הדרך לאמבולנס */
  private yieldJudge: { key: object; phase: 'wait' | 'coming' | 'passed' | 'done'; since: number; fined: boolean; tipped: boolean; harsh: boolean; follow: number; followFined: boolean; bad: boolean } | null = null;
  private pass: { car: object; phase: 'approach' | 'passing' | 'done'; waited: boolean; bad: boolean; close: boolean; tipped: boolean } | null = null;
  /** סוג הנסיעה: חופשית / משמרת בקריירה / טסט */
  private session: DriveSession;
  /** פנקס המשמרת (רק בקריירה ובטסט) */
  private ledger: ShiftLedger | null = null;
  private testResult: { passed: boolean; reasonHe: string } | null = null;
  /** הבוחן הווירטואלי (רק בטסט) */
  private examiner: DrivingExaminer | null = null;
  /** תסריט הטסט: 8 השלבים והמסלול (רק בטסט) */
  private exam: ExamScript | null = null;
  /** מפרץ החנייה שממנו יוצאים בתחילת הטסט */
  private bay: ExamBay | null = null;
  private examNav: CityNavigator | null = null;
  /** ציר הרחוב שבו נמצא המפרץ (x בעולם) */
  private examStreetX = 0;
  /** שלב 1: יציאה מהחנייה */
  private leave: { exited: boolean; startZ: number } | null = null;
  /** שלב 7: בדיקת ההשתלבות בשניות שאחרי הפנייה */
  private mergeJudge: { t: number; maxKmh: number; cut: boolean } | null = null;
  /** שלב 8: כמה זמן עומדים, ומתי נגמר הטסט */
  private parkStill = 0;
  private examDoneAt: number | null = null;
  /** המשפטים האחרונים של הבוחן (ל-HUD ולקול) */
  private examinerLines: { id: number; textHe: string }[] = [];
  private examinerLineId = 0;
  /** כל מה שמוקרא בקול (בוחן / מוקד / ניווט) */
  private voiceLines: { id: number; textHe: string; urgent?: boolean }[] = [];
  private voiceId = 0;
  private lastVoice = new Map<string, number>();
  /** הקול של הניווט (במשמרת) */
  private navVoice: NavVoice | null = null;

  // מצב "הבוחן"
  private speedingTime = 0;
  private prev = { x: 0, z: 0 };
  private prevStreet: Street | null = null;
  private laneIndex: number | null = null;
  private lastSignal: { side: 'left' | 'right'; at: number } | null = null;
  private clock = 0;
  private cleanDistance = 0;
  private transit: Transit | null = null;
  /** הנתיב שבו חצינו את קו העצירה בצומת האחרון */
  private stopLineLane: { ix: Intersection; lane: number; oneWayIn: boolean } | null = null;
  /** תמרור "עצור": המהירות הנמוכה ביותר ליד קו העצירה */
  private stopWatch: { ix: Intersection; min: number } | null = null;
  /** אחרי פנייה: בודקים באיזה צד של הרחוב החדש נכנסנו */
  private pendingEntry: { ix: Intersection; turn: 'right' | 'left'; intoOneWay: boolean; until: number } | null = null;
  private wrongWayTime = 0;
  private tippedJunction: Intersection | null = null;
  private tip: { text: string; until: number } | null = null;

  // דלק, תקלות ושוליים
  private fuel = 0;
  private refueling = false;
  private refueledAmount = 0;
  private refuelRewarded = false;
  // אירועי דרך (תקלות ברכב, מכשולים, משתמשי דרך)
  private events!: EventDirector;
  private props!: EventProps;
  private eventYieldKey: object | null = null;
  private eventYieldPassed = false;
  private eventClosure: { i: number; j: number; near: boolean } | null = null;
  private eventDashed = false;
  private lastMissionNo = 0;
  private shoulderTime = 0;
  private stoppedTime = 0;
  private outOfFuelTime = 0;
  private hazardDriveTime = 0;
  private lowFuelWarned = false;
  /** הרכב עומד ליד משאבה (בשביל משימת תדלוק) */
  private pumpStop: { street: Street; zc: number } | null = null;

  constructor(private ctx: ModeContext) {
    this.session = ctx.settings.session ?? { kind: 'free' };
  }

  start(): void {
    const { scene, settings, environment } = this.ctx;
    this.net = new RoadNetwork(scene, settings.route, environment.isDark, settings.traffic, {
      quiet: this.session.kind === 'career' && !!this.session.quiet,
      // הטסט: "אזור הטסט" בעיר — עם רחובות חד-סטריים וצמתי "עצור"
      exam: this.session.kind === 'test',
    });
    this.missions = new MissionManager(
      this.ctx,
      this.net,
      (text, sec) => this.showTip(text, sec, true),
      this.session,
      null,
      () => this.finishTest(true, 'ביצעת את כל ההוראות בבטחה'),
    );
    this.hazards = new Hazards(scene, this.net);
    this.missions.setHazards(this.hazards);
    this.props = new EventProps(scene);
    this.events = new EventDirector(this.eventWorld(), {
      note: (t, good) => this.note(t, good),
      report: (t) => this.ctx.score.report('unsafeReaction', t, 5),
      reward: (pts, t) => {
        this.ctx.score.reward(pts);
        this.showTip(t, 4, true);
      },
      say: (t, urgent) => this.voice(t, urgent),
      tip: (t, sec) => this.showTip(t, sec, true),
    });
    if (this.session.kind === 'career' && this.session.levelId === 'emergency') {
      this.kit = new EmergencyKit(this.ctx.car.model.root, this.ctx.car.spec);
      this.kit.visible = false;
    }
    this.restart();
  }

  restart(): void {
    const path = this.net.path;
    const lat = path.laneCenter(0, 1); // הנתיב הימני
    // בעיר מתחילים באמצע בלוק, 85 מ' לפני הצומת הראשון
    const startZ = this.net.isGrid ? BLOCK / 2 : 0;
    const local = path.pointAt(startZ, lat);
    // בטסט: "מסלול לא מוכר" — מתחילים בחלק אחר של העיר, רחוק מהשכונה
    const off = this.session.kind === 'test' && this.net.isGrid ? DrivingMode.unfamiliarBlock() : { i: 0, j: 0 };
    const pt = { x: local.x + off.i * BLOCK, z: local.z + off.j * BLOCK };
    this.ctx.car.place(pt.x, pt.z, path.headingAt(startZ), this.surfaceAt);
    this.prev = { x: pt.x, z: pt.z };
    this.prevStreet = null;
    this.laneIndex = null;
    this.transit = null;
    this.stopLineLane = null;
    this.stopWatch = null;
    this.pendingEntry = null;
    this.wrongWayTime = 0;
    this.crossJudge = null;
    this.pass = null;
    this.busyJudge = null;
    this.yieldJudge = null;
    this.responder = { role: null, sirenUsed: false, offNoted: false, misuse: 0, fined: false, redOk: 0, tippedSpeed: false };
    this.ctx.input.siren = false;
    this.rushTalk = { last: -100, said: new Set<string>(), redSince: -1 };
    this.cleanDistance = 0;
    this.fuel = START_FUEL[this.session.kind];
    this.testResult = null;
    if (this.session.kind !== 'free') {
      this.ledger = new ShiftLedger(this.ctx.score, this.session);
      this.missions.setLedger(this.ledger);
    }
    this.refueling = false;
    this.refueledAmount = 0;
    this.props.clear();
    this.net.blockers = [];
    this.eventYieldKey = null;
    this.eventClosure = null;
    this.lastMissionNo = 0;
    this.lowFuelWarned = false;
    this.ctx.input.state.hazard = false;
    this.pumpStop = null;
    this.examiner = null;
    this.missions.setTestHooks(null);
    this.missions.setNavHooks(null);
    this.navVoice = null;
    this.missions.setVoice(() => {});
    if (this.session.kind !== 'test') {
      // ניווט קולי בכל נסיעה; בטסט — רק הוראות הבוחן
      const nv = new NavVoice((t) => this.voice(t));
      this.navVoice = nv;
      this.missions.setVoice((t) => this.voice(t));
      this.missions.setNavHooks({ onReroute: () => nv.reroute() });
    }
    this.exam = null;
    this.leave = null;
    this.mergeJudge = null;
    this.parkStill = 0;
    this.examDoneAt = null;
    this.missions.restart();
    if (this.session.kind === 'test' && this.net.isGrid) {
      this.examiner = new DrivingExaminer((t) => this.say(t));
      // בטסט אין "משימות": הבוחן מוביל לפי תסריט של 8 שלבים
      this.missions.suspend();
      this.placeExam();
    }
    this.configureEvents();
    const cfg = path.config;
    if (this.examiner) return;
    if (this.net.busyNeighborhood) {
      this.showTip(`${cfg.nameHe} — ${cfg.speedLimitKmh} קמ״ש. שכונה סואנת: הולכי רגל, מכוניות חונות ועבודות בכביש — סע בזהירות`, 6);
      return;
    }
    if (this.net.plan.isNeighborhood) {
      this.showTip(`${cfg.nameHe} — ${cfg.speedLimitKmh} קמ״ש. שים לב לתמרורים: "עצור", "אין כניסה" ורחובות חד-סטריים`, 6);
      return;
    }
    this.showTip(
      cfg.hasIntersections
        ? `${cfg.nameHe} — ${cfg.speedLimitKmh} קמ״ש. אפשר לפנות בכל צומת ובכל כיכר`
        : `${cfg.nameHe} — המהירות המותרת ${cfg.speedLimitKmh} קמ״ש`,
      5,
    );
  }

  // ───────── משטח ─────────

  surfaceAt = (x: number, z: number, yaw: number) => {
    const env = this.ctx.environment;
    const path = this.net.path;
    if (this.net.isGrid) {
      if (this.bay?.contains(x, z)) return { y: 0.15, grade: 0, grip: env.preset.grip, offRoad: false };
      const onRoad = this.net.isOnRoad(x, z);
      const ix = this.net.nearestJunction(x, z);
      const onIsland = ix?.kind === 'roundabout' && Math.hypot(x - ix.x, z - ix.z) < RING.island;
      return { y: onIsland ? 0.3 : onRoad ? 0 : 0.15, grade: 0, grip: env.preset.grip * (onRoad ? 1 : 0.8), offRoad: !onRoad };
    }
    const offRoad = !this.net.isOnRoad(x, z);
    // שיפוע בכיוון הנסיעה: dY/dZ × (כמה Z משתנה כשנוסעים מטר קדימה)
    const grade = path.slopeY(z) * -Math.cos(yaw);
    return { y: path.heightY(z), grade, grip: env.preset.grip * (offRoad ? 0.7 : 1), offRoad };
  };

  // ───────── לולאה ─────────

  update(dt: number): void {
    this.clock += dt;
    const p = this.ctx.car.physics;
    this.recordTrail(p);
    const { length, width } = this.ctx.car.spec;
    this.updateSirens(dt);
    this.net.blockers = [...this.props.cars(), ...(this.bay?.parked ?? [])];
    this.net.update(dt, { x: p.x, z: p.z, yaw: p.yaw, speed: p.speed, length, width });
    this.hazards.update(dt, p);
    this.props.update(dt, this.playerLite(), this.trafficCars());

    this.checkCollisions();
    this.checkRules(dt);
    this.missions.update(dt, { fuel: this.fuel, pumpStop: this.pumpStop });
    this.updateEvents(dt);
    this.checkLedger();
    if (this.examiner && !this.testResult) this.feedExaminer(dt);
    if (this.exam && !this.testResult) this.updateExam(dt);
    if (this.navVoice) {
      const info = this.missions.info();
      if (info?.status === 'active') this.navVoice.update(info.next);
    }
    this.prev = { x: p.x, z: p.z };
    this.prevStreet = this.net.current;
  }

  // ───────── עצירה ושחזור בטוח ─────────

  /** "שביל" של הרכב: מיקום כל רבע שנייה, 12 השניות האחרונות */
  private trail: ReplayFrame[] = [];
  private safetyUntil = 0;
  private safetyEvent: { x: number; z: number; t: number } | null = null;

  private recordTrail(p: { x: number; z: number; yaw: number; speed: number }): void {
    const last = this.trail[this.trail.length - 1];
    if (last && this.clock - last.t < 0.25) return;
    this.trail.push({ x: p.x, z: p.z, yaw: p.yaw, t: this.clock, kmh: Math.round(Math.abs(p.speed) * 3.6), actors: this.nearbyActors(p.x, p.z, 45) });
    while (this.trail.length && this.clock - this.trail[0].t > 12) this.trail.shift();
  }

  /** מי נמצא ליד הרכב (לשחזור): מכוניות והולכי רגל, בקואורדינטות עולם */
  private nearbyActors(x: number, z: number, r: number): ReplayFrame['actors'] {
    const out: ReplayFrame['actors'] = [];
    const near = (ax: number, az: number) => Math.abs(ax - x) < r && Math.abs(az - z) < r;
    for (const cs of this.net.allCars()) {
      const w = this.net.carWorld(cs);
      if (near(w.x, w.z)) out.push({ x: w.x, z: w.z, kind: 'car' });
    }
    for (const hc of [...this.hazards.cars(), ...(this.bay?.parked ?? [])]) if (near(hc.x, hc.z)) out.push({ x: hc.x, z: hc.z, kind: 'car' });
    for (const ix of this.net.junctions.values()) {
      if (Math.abs(ix.x - x) > r + 30 || Math.abs(ix.z - z) > r + 30) continue;
      for (const ped of ix.pedestrians) {
        const w = ped.worldPosition();
        if (near(w.x, w.z)) out.push({ x: w.x, z: w.z, kind: 'pedestrian' });
      }
    }
    return out;
  }

  /**
   * אירוע מסוכן (התנגשות, פגיעה בהולך רגל, נסיעה נגד הכיוון, אדום...): עוצרים הכול,
   * מסבירים את חובת הנהג (מהתסריט, אם יש) ומראים שחזור קצר של 8 השניות האחרונות.
   */
  private safetyStop(f: { kind: ViolationKind; textHe: string; whyHe: string }): void {
    if (this.clock < this.safetyUntil) return;
    this.safetyUntil = this.clock + 4;
    const p = this.ctx.car.physics;
    this.recordTrail(p);
    const def = this.missions.currentScenario;
    const frames = this.trail.filter((s) => s.t >= this.clock - 8).map((s) => ({ ...s, actors: [...s.actors] }));
    p.speed = 0;
    this.safetyEvent = { x: p.x, z: p.z, t: this.clock };
    this.ctx.events.emit('safetyStop', {
      textHe: f.textHe,
      // ההסבר: של התסריט אם הוא מגדיר את העבירה, אחרת ההסבר הכללי
      whyHe: def ? RuleEngine.explain(def, f.kind) : f.whyHe,
      replay: frames.length >= 2 ? { frames, at: { x: p.x, z: p.z }, lookHe: def?.decisions.some((d) => d.breaksOn.includes(f.kind)) ? def.feedback.replayHe : undefined } : undefined,
      scenarioHe: def ? `תסריט ${def.id} · ${def.nameHe}` : undefined,
    });
  }

  /** מחזיר את הרכב לנקודה בטוחה לפני האירוע (עומד), כדי לנסות שוב את אותו קטע */
  rewindToSafety(): void {
    const ev = this.safetyEvent;
    if (!ev) return;
    // הנקודה האחרונה שהייתה לפחות 4 שניות לפני האירוע, ולפחות 15 מ' ממנו
    let pick = this.trail[0];
    for (const s of this.trail) {
      if (s.t > ev.t - 4) break;
      if (Math.hypot(s.x - ev.x, s.z - ev.z) >= 15 || s.t <= ev.t - 7) pick = s;
    }
    if (!pick) return;
    this.ctx.car.place(pick.x, pick.z, pick.yaw, this.surfaceAt);
    this.trail = this.trail.filter((s) => s.t <= pick.t);
    this.prev = { x: pick.x, z: pick.z };
    this.prevStreet = null;
    this.laneIndex = null;
    this.transit = null;
    this.stopLineLane = null;
    this.stopWatch = null;
    this.pendingEntry = null;
    this.wrongWayTime = 0;
    this.crossJudge = null;
    this.pass = null;
    this.busyJudge = null;
    this.yieldJudge = null;
    this.safetyEvent = null;
    this.safetyUntil = this.clock + 3;
  }

  /** בלוק אקראי רחוק מהשכונה (6–12 בלוקים בכל ציר) */
  private static unfamiliarBlock(): { i: number; j: number } {
    const pick = () => (Math.random() < 0.5 ? -1 : 1) * (6 + Math.floor(Math.random() * 7));
    return { i: pick(), j: pick() };
  }

  /** הבוחן מדבר: הודעה על המסך + אירוע שה-UI מקריא בקול */
  private say(textHe: string): void {
    this.showTip(`🧑‍✈️ ${textHe}`, 6, true);
    this.examinerLines = [...this.examinerLines, { id: ++this.examinerLineId, textHe }].slice(-6);
    this.voice(textHe, textHe.startsWith('עצירת חירום'));
    this.ctx.events.emit('examinerSays', { textHe });
  }

  /** משפט להקראה בקול (אותו משפט לא חוזר תוך 8 שניות) */
  private voice(textHe: string, urgent = false): void {
    const last = this.lastVoice.get(textHe);
    if (last !== undefined && this.clock - last < 8) return;
    this.lastVoice.set(textHe, this.clock);
    this.voiceLines = [...this.voiceLines, { id: ++this.voiceId, textHe, urgent }].slice(-8);
  }

  /** כל פריים בטסט: מה הבוחן רואה */
  private feedExaminer(dt: number): void {
    const ex = this.examiner!;
    const p = this.ctx.car.physics;
    const info = this.missions.info();
    const ahead = this.junctionAhead();
    const inside = this.net.junctionContaining(p.x, p.z);
    const nearDest = this.exam ? this.exam.busy || this.exam.parkAsked : !info || info.status === 'arrived' || info.remainingM < 90;
    ex.tick(dt, {
      speed: p.speed,
      speedKmh: p.speedKmh,
      limitKmh: this.net.path.config.speedLimitKmh,
      brake: this.ctx.input.state.brake,
      yaw: p.yaw,
      headway: this.headwaySeconds(),
      canSurprise: !inside && !this.transit && (!ahead || ahead.u > 70) && !nearDest,
    });
    if (this.exam) {
      if (!inside) {
        const d = dirOf(p.forwardX, p.forwardZ) as 0 | 1 | 2 | 3;
        const ins = this.exam.instruction(this.examNav!.nextJunction(p.x, p.z, d));
        if (ins) ex.instruction(ins);
      }
    } else if (info?.status === 'active') ex.instruction(info.next);
  }

  // ───────── טסט: 8 השלבים ─────────

  /** תחילת הטסט: מפרץ חנייה ברחוב לא מוכר, ותכנון המסלול */
  private placeExam(): void {
    const plan = this.net.plan;
    const mod6 = (n: number) => ((n % 6) + 6) % 6;
    let i0 = 8, j0 = 2;
    for (let tries = 0; tries < 50; tries++) {
      const pick = () => (Math.random() < 0.5 ? -1 : 1) * (6 + Math.floor(Math.random() * 7));
      i0 = pick();
      j0 = pick();
      // רחוב דו-סטרי עם תנועה, בלי תחנת דלק בבלוק של המפרץ
      if (mod6(i0) !== 3 && mod6(j0) !== 3 && mod6(j0 + 1) !== 3 && !plan.hasStation(i0, j0 + 1)) break;
    }
    const hw = this.net.halfWidth;
    this.examStreetX = i0 * BLOCK;
    this.bay?.dispose();
    this.bay = new ExamBay(this.ctx.scene, this.examStreetX, hw, (j0 + 0.5) * BLOCK, this.ctx.car.spec.length);
    this.net.setBays([this.bay.box], i0);
    const spot = this.bay.spot;
    this.ctx.car.place(spot.x, spot.z, 0, this.surfaceAt);
    this.prev = { x: spot.x, z: spot.z };
    this.examNav = new CityNavigator(BLOCK, (i, j) => this.net.kindAt(i, j));
    const s = this.session.kind === 'test' ? this.session : null;
    const length = s?.examLength ?? 'full';
    this.exam = new ExamScript(new ExamPlanner(plan), { i: i0, j: j0, d: 0 }, EXAM_LENGTH[length], (t) => this.say(t), (i, j, out) => CityPlan.streetFrom(i, j, out));
    this.exam.begin();
    this.leave = { exited: false, startZ: spot.z };
  }

  /** כל פריים בטסט: שלבים 1, 5, 7, 8 (2–4 ו-6 נבדקים בצמתים עצמם) */
  private updateExam(dt: number): void {
    const sc = this.exam!;
    const p = this.ctx.car.physics;
    // בחנייה: "החזקה אוטומטית" — הרכב לא זוחל קדימה עד שהנהג לוחץ על הגז
    if (this.leave && !this.leave.exited && this.ctx.input.state.throttle < 0.05 && Math.abs(p.speed) < 1.5) p.speed = 0;
    sc.travel(Math.hypot(p.x - this.prev.x, p.z - this.prev.z));
    this.judgeLeave();
    // שלב 5: הולך רגל שמתקרב למעבר החצייה בצומת הבא
    const m = sc.nextMove;
    if (m?.stage === 'crosswalk' && !this.hazards.crossing) {
      this.hazards.setCrossing({ i: m.i, j: m.j, approach: [0, 3, 2, 1].indexOf(m.din) as 0 | 1 | 2 | 3 });
    } else if (m?.stage !== 'crosswalk' && this.hazards.crossing && !this.hazards.scriptedPed?.isOnRoad(this.net.halfWidth)) {
      this.hazards.clear();
    }
    this.judgeMerge(dt);
    this.judgePark(dt);
    if (this.examDoneAt !== null && this.clock - this.examDoneAt > 0.6) {
      this.checkLedger();
      if (!this.testResult) this.finishTest(true, 'הטסט הושלם');
    }
  }

  /** רכבי תנועה ביחס אלינו: along קדימה (שלילי = מאחורינו), lat ימינה, ומהירות בכיוון שלנו */
  private trafficAround(fx: number, fz: number): { along: number; lat: number; speed: number }[] {
    const p = this.ctx.car.physics;
    const out: { along: number; lat: number; speed: number }[] = [];
    for (const cs of this.net.allCars()) {
      const w = this.net.carWorld(cs);
      const dx = w.x - p.x, dz = w.z - p.z;
      if (Math.abs(dx) > 80 || Math.abs(dz) > 80) continue;
      const cfx = -Math.sin(w.yaw), cfz = -Math.cos(w.yaw);
      out.push({ along: dx * fx + dz * fz, lat: dx * -fz + dz * fx, speed: cs.car.speed * (cfx * fx + cfz * fz) });
    }
    return out;
  }

  /** שלב 1: איתות, אורות מצוקה, ורווח מהתנועה שמגיעה מאחור — ברגע שיוצאים מהמפרץ לכביש */
  private judgeLeave(): void {
    const sc = this.exam!;
    const L = this.leave;
    if (!L || sc.stage('leaveParking').status !== 'active') return;
    const p = this.ctx.car.physics;
    const hw = this.net.halfWidth;
    const lat = p.x - this.examStreetX;
    if (!L.exited && lat < hw - 0.4 && Math.abs(p.speed) > 0.3) {
      L.exited = true;
      const { score, input } = this.ctx;
      if (this.signaled('left', 10)) sc.record('good', 'איתתת שמאלה לפני היציאה מהחנייה');
      else score.report('noSignal', 'יצאת ממקום החנייה בלי לאתת שמאלה', 3);
      if (input.state.hazard) sc.record('bad', 'יצאת לנסיעה כשאורות המצוקה דלוקים');
      // רכב בנתיב הימני מאחורינו שיגיע אלינו תוך פחות מ-3 שניות
      const threat = this.trafficAround(0, -1).some((c) => c.along < 0 && c.along > -45 && c.lat > -1 && c.lat < 4 && c.speed > 1 && -c.along / Math.max(0.5, c.speed - p.speed) < 3);
      if (threat) score.report('unsafeMerge', 'יצאת מהחנייה כשרכב התקרב מאחור — היה צריך לחכות שיעבור', 4);
      else sc.record('good', 'יצאת לכביש רק כשהנתיב היה פנוי');
    }
    if (L.exited && p.z < L.startZ - 30) {
      if (!sc.stage('leaveParking').danger.length) sc.record('good', 'יצאת מהמפרץ בשליטה, בלי לפגוע ברכבים החונים');
      sc.leftParking();
      this.leave = null;
    }
  }

  /** שלב 7: אחרי הפנייה לכביש הראשי — לא לחתוך, ולהגיע לקצב התנועה */
  private judgeMerge(dt: number): void {
    const sc = this.exam!;
    if (!sc.mergePending) {
      this.mergeJudge = null;
      return;
    }
    const p = this.ctx.car.physics;
    const mj = (this.mergeJudge ??= { t: 0, maxKmh: 0, cut: false });
    mj.t += dt;
    mj.maxKmh = Math.max(mj.maxKmh, p.speedKmh);
    if (!mj.cut && mj.t > 1) {
      const behind = this.trafficAround(p.forwardX, p.forwardZ).some((c) => c.along < -2 && c.along > -14 && Math.abs(c.lat) < 1.8 && c.speed > p.speed + 2.5);
      if (behind) {
        mj.cut = true;
        this.ctx.score.report('unsafeMerge', 'השתלבת לפני רכב שנאלץ להאט בגללך', 4);
      }
    }
    if (mj.t < 9) return;
    const blocked = (this.headwaySeconds() ?? 99) < 2.5;
    if (mj.maxKmh < 20 && !blocked) sc.record('bad', 'האצת לאט מדי אחרי ההשתלבות — זה מפריע לתנועה בכביש הראשי');
    else if (!mj.cut) sc.record('good', `השתלבת בקצב התנועה (${Math.round(mj.maxKmh)} קמ״ש)`);
    sc.mergeSettled();
    this.mergeJudge = null;
  }

  /** שלב 8: אחרי הבקשה — עוצרים במקום מותר בצד ימין */
  private judgePark(dt: number): void {
    const sc = this.exam!;
    if (!sc.parkAsked || sc.finished) return;
    const p = this.ctx.car.physics;
    const street = this.net.current;
    const inside = this.net.junctionContaining(p.x, p.z);
    this.parkStill = Math.abs(p.speed) < 0.3 && !inside && street ? this.parkStill + dt : 0;
    if (this.parkStill < 1.5 || !street) return;
    const { score } = this.ctx;
    const spec = this.ctx.car.spec;
    const hw = this.net.halfWidth;
    const v = street.playerView(p.x, p.z, p.yaw, p.speed);
    const latR = v.lateral * v.dir;
    const ok: string[] = [];
    const bad: string[] = [];
    const curbGap = hw - (latR + spec.width / 2);
    if (latR < 0 && this.net.oneWayOf(street) === undefined) {
      score.report('illegalStop', 'עצרת בצד השמאלי של הכביש — עוצרים בצד ימין', 3);
      bad.push('עצרת בצד השמאלי של הכביש');
    } else if (curbGap > 1.1) {
      score.report('illegalStop', `עצרת רחוק מהמדרכה (${curbGap.toFixed(1)} מ׳) — הרכב חוסם את הנתיב`, 3);
      bad.push(`עצרת ${curbGap.toFixed(1)} מ׳ מהמדרכה — עוצרים צמוד לשפת המדרכה`);
    } else {
      ok.push('עצרת צמוד לשפת המדרכה');
    }
    // 12 מ' לפחות מהצומת (ומהמעבר שבו)
    const n = this.net.streetIndex(street);
    const k = Math.round(v.z / BLOCK);
    const kind = n === null ? 'lights' : street.axis === 'ns' ? this.net.kindAt(n, k) : this.net.kindAt(-k, n);
    const toJunction = Math.abs(v.z - k * BLOCK) - junctionSize(kind, hw).half - spec.length / 2;
    if (toJunction < 12) {
      score.report('illegalStop', 'עצרת קרוב מדי לצומת (פחות מ-12 מ׳)', 3);
      bad.push(`עצרת ${Math.max(0, Math.round(toJunction))} מ׳ מהצומת — מותר רק 12 מ׳ ומעלה`);
    } else {
      ok.push('בחרת מקום רחוק מהצומת ומהמעבר');
    }
    if (this.signaled('right', 12)) ok.push('איתתת ימינה לפני העצירה');
    else {
      score.report('noSignal', 'עצרת בצד הדרך בלי לאתת ימינה', 3);
      bad.push('לא איתתת ימינה לפני העצירה');
    }
    sc.parked(ok, bad);
    this.examDoneAt = this.clock;
  }

  /** משוב מילולי: בטסט — לדוח של הבוחן; אחרת — לכרטיס העבודה */
  private note(textHe: string, good = true, force = false): void {
    if (this.exam) this.exam.note(textHe, good);
    else this.missions.note(textHe, good, force);
  }

  // ───────── עזרים ─────────

  /** מספר נתיב לפי מרחק ממרכז הכביש (0 = השמאלי, lanesPerSide-1 = הימני, שלילי = נתיב נגדי) */
  private laneOf(lateral: number): number {
    return Math.floor(lateral / this.net.path.config.laneWidth);
  }

  private signaled(side: 'left' | 'right', withinSec: number): boolean {
    const st = this.ctx.input.state;
    if ((side === 'left' && st.leftSignal) || (side === 'right' && st.rightSignal)) return true;
    return !!this.lastSignal && this.lastSignal.side === side && this.clock - this.lastSignal.at < withinSec;
  }

  /** הצומת הבא (או זה שאנחנו בתוכו) לאורך הרחוב הנוכחי, בכיוון הנסיעה */
  private junctionAhead(): JunctionAhead | null {
    const street = this.net.current;
    if (!street || !street.axis) return null;
    const p = this.ctx.car.physics;
    const v = street.playerView(p.x, p.z, p.yaw, p.speed);
    const k = v.dir > 0 ? Math.floor((v.z + 15) / BLOCK) : Math.ceil((v.z - 15) / BLOCK);
    const ix = this.net.junctionOn(street, k);
    if (!ix) return null;
    // מאיזו כניסה מגיעים: 0 מדרום, 1 ממזרח, 2 מצפון, 3 ממערב
    const approach: ApproachIndex = street.axis === 'ns' ? (v.dir > 0 ? 0 : 2) : v.dir > 0 ? 3 : 1;
    return { ix, approach, u: (v.z - k * BLOCK) * v.dir };
  }

  // ───────── התנגשויות ─────────

  private checkCollisions(): void {
    const { car, score, sound } = this.ctx;
    const p = car.physics;
    const mine = Collision.carCircles(p.x, p.z, p.yaw, car.spec.length, car.spec.width);

    for (const cs of this.net.allCars()) {
      const w = this.net.carWorld(cs);
      if (Math.abs(w.x - p.x) > 9 || Math.abs(w.z - p.z) > 9) continue;
      const push = Collision.circlesHit(mine, Collision.carCircles(w.x, w.z, w.yaw, cs.car.length, cs.car.width));
      if (push) {
        p.bounce(push.x, push.z);
        cs.car.speed = 0;
        if (score.report('collision', 'התנגשות ברכב אחר!', 2)) sound.crash();
      }
    }

    // שלב 2: הרכב החונה, הרכבים שממול, מחסומי העבודות
    const pr = this.props;
    const bayCars = this.bay?.parked ?? [];
    for (const hc of [...this.hazards.cars(), ...pr.cars(), ...bayCars]) {
      if (Math.abs(hc.x - p.x) > 9 || Math.abs(hc.z - p.z) > 9) continue;
      const push = Collision.circlesHit(mine, Collision.carCircles(hc.x, hc.z, hc.yaw, hc.length, hc.width));
      if (push) {
        p.bounce(push.x, push.z);
        hc.speed = 0;
        const what =
          hc === this.hazards.obstacle?.car || hc === pr.van?.car || bayCars.includes(hc) ? 'פגעת ברכב החונה!'
          : hc === this.hazards.ambulance?.car ? 'התנגשות באמבולנס!'
          : hc === pr.stuck?.car ? 'פגעת ברכב התקוע!'
          : hc === pr.lead?.car ? 'התנגשות ברכב שלפניך!'
          : 'התנגשות ברכב שהגיע ממול!';
        if (score.report('collision', what, 2)) sound.crash();
      }
    }
    // אירוע "הולך רגל מוסתר"
    const pw = pr.pedWorld();
    if (pw && pr.ped && !pr.ped.hit) {
      const dx = pw.x - p.x, dz = pw.z - p.z;
      const towards = (dx * p.forwardX + dz * p.forwardZ) * p.speed > 0;
      if (Math.hypot(dx, dz) < car.spec.length / 2 + 0.3 && towards && Math.abs(p.speed) > 0.5) {
        pr.ped.hit = true;
        p.speed = 0;
        if (score.report('pedestrian', 'פגיעה בהולך רגל שיצא מאחורי רכב חונה! עבירה חמורה', 3)) sound.crash();
      }
    }
    for (const box of this.hazards.obstacleBoxes()) {
      if (Math.abs(box.x - p.x) > 12 || Math.abs(box.z - p.z) > 12) continue;
      const push = Collision.circlesVsBox(mine, box);
      if (push) {
        p.bounce(push.x, push.z);
        if (score.report('collision', 'פגעת במחסום של העבודות בכביש!', 2)) sound.crash();
      }
    }

    // תחנת דלק: אי המשאבות והחנות הם מכשולים (בודקים בקואורדינטות של הרחוב)
    for (const street of this.net.streets.values()) {
      for (const station of street.stations.values()) {
        const here = street.toLocal(p.x, p.z);
        if (Math.abs(here.z - station.zc) > 50) continue;
        const local = mine.map((c) => {
          const l = street.toLocal(c.x, c.z);
          return { x: this.net.path.lateralOffset(l.x, l.z), z: l.z, r: c.r };
        });
        for (const o of station.obstacles) {
          const box = { x: (o.latMin + o.latMax) / 2, z: (o.zMin + o.zMax) / 2, halfW: (o.latMax - o.latMin) / 2, halfL: (o.zMax - o.zMin) / 2 };
          const push = Collision.circlesVsBox(local, box);
          if (!push) continue;
          // הדחיפה מחושבת ב-(lat, z) — מסובבים אותה בחזרה לעולם
          const h = street.heading + this.net.path.headingAt(here.z);
          p.bounce(push.x * Math.cos(h) + push.z * Math.sin(h), -push.x * Math.sin(h) + push.z * Math.cos(h));
          if (score.report('collision', 'פגעת במתקן בתחנת הדלק!', 2)) sound.crash();
        }
      }
    }

    for (const ix of this.net.junctions.values()) {
      if (Math.abs(ix.x - p.x) > 40 || Math.abs(ix.z - p.z) > 40) continue;
      for (const ped of ix.pedestrians) {
        const pos = ped.worldPosition();
        const dx = pos.x - p.x, dz = pos.z - p.z;
        const dist = Math.hypot(dx, dz);
        if (dist < car.spec.length / 2 + 1.2) ped.hold = true; // הולך הרגל לא נכנס לתוך רכב
        // פגיעה = הרכב נוסע לכיוון הולך הרגל ונוגע בו
        const towards = (dx * p.forwardX + dz * p.forwardZ) * p.speed > 0;
        if (dist < car.spec.length / 2 + 0.3 && towards && Math.abs(p.speed) > 0.5) {
          p.speed = 0;
          if (score.report('pedestrian', 'פגיעה בהולך רגל! עבירה חמורה', 3)) sound.crash();
        }
      }
      // אי התנועה שבמרכז הכיכר הוא "קיר"
      if (ix.kind === 'roundabout') {
        const dx = p.x - ix.x, dz = p.z - ix.z;
        const d = Math.hypot(dx, dz);
        const minD = RING.island + car.spec.width / 2;
        if (d < minD && d > 0.01) {
          p.bounce((dx / d) * (minD - d + 0.05), (dz / d) * (minD - d + 0.05));
          if (score.report('offRoad', 'עלית על אי התנועה!', 3)) sound.crash();
        }
      }
    }
  }

  // ───────── חוקי תנועה ─────────

  private checkRules(dt: number): void {
    const { car, score, input } = this.ctx;
    const p = car.physics;
    const cfg = this.net.path.config;
    const works = this.hazards.limitAt(p.x, p.z);
    const limit = works ?? cfg.speedLimitKmh;

    // 1. מהירות — חריגה של יותר מ-5 קמ"ש במשך 1.5 שניות
    //    רכב ביטחון בתפקיד: עד 30 קמ"ש מעל המותר, ומעבר לזה — נהיגה מסוכנת
    const exempt = this.exempt;
    if (exempt && p.speedKmh > limit + EMERGENCY_EXTRA_KMH) {
      this.speedingTime += dt;
      if (this.speedingTime > 1.5) {
        score.report('emergencyReckless', `מהירות מסוכנת גם לרכב חירום: ${Math.round(p.speedKmh)} קמ״ש (בתפקיד — עד ${limit + EMERGENCY_EXTRA_KMH}, וכמה שבטוח)`, 8);
      }
    } else if (exempt) {
      this.speedingTime = 0;
      if (p.speedKmh > limit + 5 && !this.responder.tippedSpeed) {
        this.responder.tippedSpeed = true;
        this.showTip(`🚨 סירנה ואורות דולקים: מותר עד ${limit + EMERGENCY_EXTRA_KMH} קמ״ש — רק כשבטוח`, 4);
      }
    } else if (p.speedKmh > limit + 5) {
      this.speedingTime += dt;
      if (this.speedingTime > 1.5) score.report('speeding', works ? `מהירות מופרזת באזור עבודות: ${Math.round(p.speedKmh)} קמ״ש (מותר ${WORKS_LIMIT})` : `מהירות מופרזת: ${Math.round(p.speedKmh)} קמ״ש באזור ${limit}`, 8);
    } else {
      this.speedingTime = 0;
    }

    // 2. יציאה מהכביש
    if (!this.net.isOnRoad(p.x, p.z)) {
      score.report('offRoad', cfg.kind === 'city' || cfg.kind === 'neighborhood' ? 'עלית על המדרכה!' : 'ירדת מהכביש!', 5);
    }

    // 3. איתות: זוכרים מתי האיתות האחרון היה דלוק
    if (input.state.leftSignal) this.lastSignal = { side: 'left', at: this.clock };
    if (input.state.rightSignal) this.lastSignal = { side: 'right', at: this.clock };

    const ahead = this.junctionAhead();
    const inside = this.net.junctionContaining(p.x, p.z);

    // 3א. רחוב חד-סטרי: נסיעה נגד הכיוון
    this.checkOneWay(dt, inside);
    if (this.pendingEntry) this.checkEntry();

    // 4. נתיבים (רק מחוץ לצמתים)
    if (!inside && !this.transit && (!ahead || ahead.u > ahead.ix.zone + 2)) this.checkLanes();

    // 5. התקרבות לצומת: קו עצירה, רמזור, מעבר חצייה, זכות קדימה בכיכר
    if (ahead) this.checkApproach(ahead);

    // 6. מעבר בתוך הצומת: כניסה, כיוון בכיכר, יציאה ופנייה
    this.checkTransit(inside);

    // 6א. שלב 2: הולך רגל במעבר החצייה, עקיפת הרכב החונה
    this.checkScriptedCrossing();
    this.checkObstaclePass();
    this.checkBusyJunction();
    this.passengerPressure(ahead);
    this.checkResponder(dt);
    this.checkYieldToAmbulance(dt);

    // 7. בונוס נהיגה נקייה כל 500 מ'
    this.cleanDistance += Math.abs(p.speed) * dt;
    if (this.cleanDistance > 500) {
      this.cleanDistance = 0;
      score.reward(25);
      this.showTip('נהיגה נקייה! +25 נקודות', 3);
    }

    // 8. טיפים של מורה נהיגה
    this.teacherTips(ahead);

    // 9. דלק, תחנת דלק, תקלות ושוליים
    this.checkFuelAndShoulder(dt);
  }

  /** שינוי נתיב בלי איתות, וחציית קו הפרדה רצוף */
  private checkLanes(): void {
    const { car, score, input } = this.ctx;
    const p = car.physics;
    const street = this.net.current;
    if (!street) return;
    const cfg = this.net.path.config;
    const v = street.playerView(p.x, p.z, p.yaw, p.speed);
    const latEff = v.lateral * v.dir; // חיובי = בצד שלנו של הכביש
    // מעבר לשפת הכביש (שוליים / תחנת דלק / מדרכה) = "נתיב" אחד נוסף מימין
    const beyond = latEff > this.net.halfWidth - 0.2;
    const lane = beyond ? cfg.lanesPerSide : this.laneOf(latEff);
    if (street !== this.prevStreet || this.laneIndex === null) {
      this.laneIndex = lane;
      return;
    }
    const laneFrac = latEff / cfg.laneWidth - lane;
    const settled = beyond || (laneFrac > 0.3 && laneFrac < 0.7);
    if (lane === this.laneIndex || !settled || p.speedKmh < 10) return;

    const side = lane > this.laneIndex ? 'right' : 'left';
    const signaled = this.signaled(side, 4);
    // ברחוב חד-סטרי (בכיוון המותר) כל הנתיבים שלנו — אין "נתיב נגדי"
    const oneWay = this.net.oneWayOf(street) === v.dir;
    const ours = (n: number) => n >= 0 || (oneWay && n >= -cfg.lanesPerSide);
    // ליד רכב חונה הקו מקווקו: מותר לעבור לנתיב הנגדי (את העקיפה שופט checkObstaclePass)
    const dashed = this.net.dashedAt(street, v.z);
    if (!oneWay && lane < 0 && this.laneIndex >= 0 && !cfg.hasMedianBarrier && !dashed && this.exempt) {
      this.note('עקפת תנועה מעבר לקו הרצוף עם סירנה — מותר לרכב ביטחון בתפקיד, בזהירות');
    } else if (!oneWay && lane < 0 && this.laneIndex >= 0 && !cfg.hasMedianBarrier && !dashed) {
      score.report('solidLine', 'חצית קו הפרדה רצוף לנתיב הנגדי!', 4);
    } else if (!signaled && ours(lane) && ours(this.laneIndex)) {
      score.report('noSignal', `החלפת נתיב ${side === 'right' ? 'ימינה' : 'שמאלה'} בלי איתות`, 3);
    } else if (signaled && ours(lane)) {
      score.reward(10);
      input.cancelSignals(); // האיתות "חוזר" אוטומטית כמו ברכב אמיתי
    }
    this.laneIndex = lane;
  }

  private checkApproach({ ix, approach }: JunctionAhead): void {
    const { car, score } = this.ctx;
    const p = car.physics;
    // בודקים לפי הפגוש הקדמי — הוא זה שחוצה את קו העצירה ראשון
    const nose = car.spec.length / 2;
    const now = ix.toApproach(approach, p.x + p.forwardX * nose, p.z + p.forwardZ * nose);
    const before = ix.toApproach(approach, this.prev.x + p.forwardX * nose, this.prev.z + p.forwardZ * nose);
    const spec = ix.spec[approach];
    // רחוב חד-סטרי שמגיע לצומת: כל רוחב הכביש "שלנו"
    const oneWayIn = spec.inbound && !spec.outbound;
    const hw = this.net.halfWidth;
    const onOurSide = now.x > (oneWayIn ? -hw - 1 : -0.5) && now.x < hw + 1;
    const crossed = (line: number) => before.u > line && now.u <= line && onOurSide;
    const axis = approach % 2 === 0 ? 'ns' : 'ew';
    const stopLine = ix.half + 4.4;

    // קו העצירה: רמזור אדום + זוכרים באיזה נתיב היינו (לבדיקת הפנייה)
    if (crossed(stopLine)) {
      this.stopLineLane = { ix, lane: this.laneOf(now.x), oneWayIn };
      const phase = ix.phaseFor(axis);
      if (phase === 'red' || phase === 'redYellow') this.redLightCrossed(p.speedKmh);
    }

    // תמרור "עצור": חובה לעצור עצירה מלאה (עד 9 מ' לפני הקו ועד 1.5 מ' אחריו)
    if (ix.kind === 'stop' && spec.stop && spec.inbound) {
      if (onOurSide && now.u < stopLine + 9 && now.u > stopLine - 1.5) {
        if (this.stopWatch?.ix !== ix) this.stopWatch = { ix, min: Infinity };
        this.stopWatch.min = Math.min(this.stopWatch.min, Math.abs(p.speed));
      }
      if (crossed(stopLine - 1.5) && this.stopWatch?.ix === ix) {
        const stopped = this.stopWatch.min < 0.6;
        this.stopWatch = null;
        if (!stopped) {
          score.report('stopSign', 'לא עצרת עצירה מלאה בתמרור "עצור"!', 3);
        } else {
          score.reward(15);
          this.showTip('עצירה מלאה בתמרור "עצור" ✓ +15', 3);
          this.note('עצרת עצירה מלאה בתמרור "עצור"');
        }
      }
    }

    // צומת "עצור" עם תנועה ברחוב הראשי (אזור הטסט): בכניסה לצומת — האם נתת זכות קדימה?
    if (ix.kind === 'stop' && spec.stop && spec.inbound && crossed(ix.half + 0.3)) {
      const main = axis === 'ns' ? 'ew' : 'ns';
      const etas = this.net.crossTrafficEta(ix, main);
      const minEta = etas.length ? Math.min(...etas.map((e) => e.eta)) : Infinity;
      const yielded = !etas.some((e) => e.eta < 3 && e.dist < 45);
      if (!yielded) score.report('yield', 'נכנסת לצומת לפני רכב שנסע בכביש הראשי — בתמרור "עצור" נותנים זכות קדימה', 4);
      this.exam?.stopEntry(yielded, minEta);
    }

    // מעבר חצייה
    const [cwFar, cwNear] = [ix.half + 0.4, ix.half + 3.6];
    if (before.u > cwFar && now.u <= cwNear && now.u > cwFar - 1 && ix.pedestrianOnCrosswalk(approach) && Math.abs(p.speed) > 1) {
      score.report('pedestrian', 'לא נתת זכות קדימה להולך רגל במעבר חצייה', 4);
    }

    // כניסה לכיכר: אסור להיכנס כשרכב בכיכר מתקרב משמאל
    if (ix.kind === 'roundabout' && crossed(ix.half + 0.1) && Math.abs(p.speed) > 1.5) {
      for (const cs of this.net.allCars()) {
        const w = this.net.carWorld(cs);
        const inRing = Math.hypot(w.x - ix.x, w.z - ix.z) < RING.outer;
        // רק רכב שמתקרב אלינו (ולא כזה שכבר עבר את הכניסה שלנו)
        const rx = w.x - p.x, rz = w.z - p.z;
        const approaching = rx * -Math.sin(w.yaw) + rz * -Math.cos(w.yaw) < 0;
        if (inRing && approaching && cs.car.speed > 2 && Math.hypot(rx, rz) < 13) {
          score.report('yield', 'לא נתת זכות קדימה לרכב שבכיכר!', 3);
          break;
        }
      }
    }
  }

  /**
   * תסריט 2.1: הולך הרגל המתוסרט.
   *   • מתקרבים מהר (מעל 25 קמ"ש, פחות מ-25 מ' מהמעבר) כשהוא הולך אליו → משוב "האט"
   *   • עוצרים לפני המעבר כשהוא חוצה → משוב טוב + נקודות
   * (מי שלא עוצר — מקבל את העבירה הרגילה של "זכות קדימה להולך רגל")
   */
  private checkScriptedCrossing(): void {
    const ped = this.hazards.scriptedPed;
    const c = this.hazards.crossing;
    if (!ped || !c) return;
    const ix = this.net.junctions.get(`${c.i},${c.j}`);
    if (!ix) return;
    if (this.crossJudge?.ped !== ped) this.crossJudge = { ped, fast: false, yielded: false };
    const j = this.crossJudge;
    const p = this.ctx.car.physics;
    const nose = this.ctx.car.spec.length / 2;
    const a = ix.toApproach(c.approach, p.x + p.forwardX * nose, p.z + p.forwardZ * nose);
    if (Math.abs(a.x) > this.net.halfWidth + 1) return;
    const toCrosswalk = a.u - (ix.half + 3.6);
    if (!j.fast && ped.approaching && toCrosswalk > 0 && toCrosswalk < 25 && p.speedKmh > 25) {
      j.fast = true;
      this.showTip('🚶 הולך רגל מתקרב למעבר החצייה — האט והיה מוכן לעצור!', 4);
      this.note('התקרבת מהר מדי למעבר חצייה כשהולך רגל הלך אליו', false);
    }
    if (!j.yielded && ped.isOnRoad(this.net.halfWidth) && toCrosswalk > -0.5 && toCrosswalk < 14 && Math.abs(p.speed) < 0.5) {
      j.yielded = true;
      this.ctx.score.reward(20);
      this.showTip('עצרת ונתת זכות קדימה להולך הרגל ✓ +20', 3);
      this.note('זיהית את הולך הרגל, האטת ונתת לו זכות קדימה במעבר החצייה');
    }
  }

  /**
   * תסריט 2.2: עקיפת רכב חונה שבולט לנתיב.
   * בודקים ברגע שהרכב "יוצא" לנתיב הנגדי ליד המכשול:
   *   • תנועה נגדית — רכב ממול קרוב מ-55 מ' → עבירה חמורה (unsafePass)
   *   • איתות שמאלה
   *   • שדה ראייה — יציאה צמודה למכשול (פחות מ-2 מ') → closePass
   * ובזמן המעבר לידו: מרחק צידי של חצי מטר לפחות.
   */
  private checkObstaclePass(): void {
    const o = this.hazards.obstacle;
    if (!o) {
      this.pass = null;
      return;
    }
    const { car, score } = this.ctx;
    const p = car.physics;
    const v = DIR_VEC[o.d], r = rightOf(o.d);
    const dx = p.x - o.i * BLOCK, dz = p.z - o.j * BLOCK;
    const along = dx * v.x + dz * v.z;
    const lat = dx * r.x + dz * r.z;
    const facing = p.forwardX * v.x + p.forwardZ * v.z;
    const hw = this.net.halfWidth;
    if (Math.abs(lat) > hw + 2 || facing < 0.6) return;
    if (this.pass?.car !== o.car) this.pass = { car: o.car, phase: 'approach', waited: false, bad: false, close: false, tipped: false };
    const st = this.pass;
    if (st.phase === 'done') return;
    const half = car.spec.length / 2;
    const nose = along + half;
    const back = o.along - o.car.length / 2; // הפגוש האחורי של הרכב החונה
    const gap = back - nose;
    // מי שממול: כמה מטרים לפנינו
    const oncoming = this.hazards.oncomingCars().map((c) => (c.x - o.i * BLOCK) * v.x + (c.z - o.j * BLOCK) * v.z - nose);

    if (st.phase === 'approach') {
      if (!st.tipped && gap < 70 && gap > 20) {
        st.tipped = true;
        this.showTip('🚗 רכב חונה בולט לנתיב! האט, בדוק את הנתיב הנגדי — ועקוף רק כשפנוי', 5);
      }
      if (gap > 0 && gap < 30 && Math.abs(p.speed) < 0.5 && oncoming.some((d) => d > 0 && d < 90)) st.waited = true;
      // יציאה לנתיב הנגדי ליד המכשול
      if (lat < 0.9 && gap < 15 && gap > -o.car.length) {
        st.phase = 'passing';
        if (!this.signaled('left', 6)) score.report('noSignal', 'יצאת לעקיפת רכב חונה בלי לאתת שמאלה', 3);
        if (oncoming.some((d) => d > 0 && d < 55)) {
          st.bad = true;
          score.report('unsafePass', 'עקפת רכב חונה כשרכב הגיע ממול — היה צריך לחכות!', 4);
        } else if (gap < 2) {
          st.close = true;
          score.report('closePass', 'יצאת לעקיפה צמוד לרכב החונה — שדה הראייה חסום', 4);
        }
      }
      return;
    }
    // passing: לצד הרכב החונה — מרחק צידי
    const beside = nose > back && along - half < o.along + o.car.length / 2;
    if (beside && !st.close) {
      const obstacleLeftEdge = (hw - 1.1) - o.car.width / 2 - Math.sin(0.18) * o.car.length / 2;
      const clearance = obstacleLeftEdge - (lat + car.spec.width / 2);
      if (clearance < 0.35) {
        st.close = true;
        score.report('closePass', 'עברת קרוב מדי לרכב החונה — שמור מרחק צידי של חצי מטר לפחות', 4);
      }
    }
    if (along - half > o.along + o.car.length / 2 + 4) {
      st.phase = 'done';
      if (st.bad) return;
      if (st.waited) this.note('חיכית מאחורי הרכב החונה עד שהנתיב הנגדי התפנה');
      if (!st.close) {
        this.ctx.score.reward(20);
        this.showTip('עקיפה בטוחה של הרכב החונה ✓ +20', 3);
        this.note('עקפת את הרכב החונה בבטחה: בדקת שהנתיב הנגדי פנוי ושמרת מרחק');
      }
    }
  }

  /**
   * תסריט 3.2: פנייה שמאלה בצומת העמוס.
   * חוצים את הנתיבים הנגדיים כשרכב ממול כבר קרוב (עד 30 מ' לפני מרכז הצומת, בתנועה) → עבירה חמורה.
   * חיכית בצומת שיעברו ופנית כשפנוי → ✓.
   */
  private checkBusyJunction(): void {
    const b = this.hazards.busy;
    if (!b || !b.triggered) return;
    if (this.busyJudge?.key !== b) this.busyJudge = { key: b, inside: false, waited: false, done: false, bad: false };
    const st = this.busyJudge;
    if (st.done) return;
    const p = this.ctx.car.physics;
    const cx = b.i * BLOCK, cz = b.j * BLOCK;
    const v = DIR_VEC[b.din], r = rightOf(b.din);
    const sPlayer = -((p.x - cx) * v.x + (p.z - cz) * v.z);
    const lat = (p.x - cx) * r.x + (p.z - cz) * r.z;
    const hw = this.net.halfWidth;
    const inside = Math.abs(p.x - cx) < hw + 1 && Math.abs(p.z - cz) < hw + 1;
    const oncoming = this.hazards.oncomingAtJunction();
    // רכב ממול שקרוב לצומת ונוסע — או שנאלץ לבלום בגללנו
    const threat = oncoming.some((c) => c.s > -2 && c.s < 30 && (c.speed > 1.5 || c.blocked));
    // מחכים (לפני הקו או בתוך הצומת) בזמן שתנועה נגדית עוברת
    if (sPlayer < 20 && sPlayer > -hw && Math.abs(p.speed) < 0.5 && oncoming.some((c) => c.s > -hw && c.s < 45 && c.speed > 1)) st.waited = true;
    if (inside) st.inside = true;
    // חוצים את הנתיבים הנגדיים
    if (inside && lat < -0.3 && !st.bad && threat) {
      st.bad = true;
      this.ctx.score.report('turnYield', 'פנית שמאלה מול רכב שהגיע ממול — לא נתת זכות קדימה!', 4);
    }
    // יציאה מהצומת
    if (st.inside && !inside && Math.hypot(p.x - cx, p.z - cz) > hw + 6) {
      st.done = true;
      const left = DIR_VEC[turnDir(b.din, 'left')];
      const turnedLeft = p.forwardX * left.x + p.forwardZ * left.z > 0.7;
      if (!turnedLeft || st.bad) return;
      this.ctx.score.reward(20);
      this.showTip('פנייה שמאלה בטוחה בצומת העמוס ✓ +20', 3);
      this.note(st.waited ? 'חיכית בצומת שהתנועה הנגדית תעבור, ורק אז פנית שמאלה' : 'פנית שמאלה רק כשהנתיב הנגדי היה פנוי');
    }
  }

  // ───────── שלב הבונוס: רכב ביטחון ופינוי דרך ─────────

  /** הסירנה של השחקן "אמיתית" רק ברכב ביטחון (6.1) */
  private get sirenOn(): boolean {
    return !!this.kit && this.kit.group.visible && this.ctx.input.siren;
  }

  /** פטור של רכב ביטחון: בדרך לקריאה, עם סירנה ואורות */
  private get exempt(): boolean {
    return this.sirenOn && this.missions.emergencyRole === 'call';
  }

  /** כל פריים: בר התאורה, צליל הסירנה, ורשימת רכבי החירום לתנועה */
  private updateSirens(dt: number): void {
    const role = this.missions.emergencyRole;
    const input = this.ctx.input;
    if (this.kit) this.kit.visible = role === 'call' || role === 'return';
    if (input.siren && !this.sirenOn) {
      input.siren = false;
      this.showTip(role === 'private' ? 'אתה נהג פרטי — אין לך סירנה. רק רכב ביטחון רשאי להפעיל סירנה ואורות מהבהבים' : 'אין סירנה ברכב הזה', 4);
    }
    this.kit?.update(dt, this.sirenOn);
    const sirens: { x: number; z: number; yaw: number }[] = [];
    const p = this.ctx.car.physics;
    if (this.sirenOn) sirens.push({ x: p.x, z: p.z, yaw: p.yaw });
    const a = this.hazards.ambulance;
    let volume = this.sirenOn ? 0.75 : 0;
    if (a) {
      sirens.push({ x: a.car.x, z: a.car.z, yaw: a.car.yaw });
      volume = Math.max(volume, Math.max(0, 1 - Math.hypot(a.car.x - p.x, a.car.z - p.z) / 180));
    }
    this.net.sirens = sirens;
    this.ctx.sound.setSiren(volume);
  }

  /** קו העצירה באדום: נהג רגיל — עבירה. רכב ביטחון בתפקיד — מותר רק אחרי האטה */
  private redLightCrossed(kmh: number): void {
    const { score } = this.ctx;
    const role = this.missions.emergencyRole;
    if (this.exempt) {
      if (kmh > EMERGENCY_RED_KMH) {
        score.report('emergencyReckless', `חצית צומת באדום ב-${Math.round(kmh)} קמ״ש — גם עם סירנה מאטים עד ${EMERGENCY_RED_KMH} ובודקים שכולם עצרו`, 2);
      } else {
        this.responder.redOk++;
        score.reward(20);
        this.showTip('🚨 חצית באדום עם סירנה — אחרי האטה ובדיקה ✓ +20', 3);
        this.note('חצית צומת באדום רק עם סירנה ואורות, אחרי האטה ובדיקה שכולם עצרו');
      }
      return;
    }
    score.report('redLight', 'נסיעה באור אדום!', 2);
    if (role === 'call') this.note('חצית אדום בלי סירנה ואורות — בלעדיהם אין לרכב ביטחון שום פטור', false);
    if (role === 'return') this.note('אחרי הקריאה רכב הביטחון הוא רכב רגיל — אסור לעבור באדום', false);
    if (role === 'private' && this.yieldJudge?.phase === 'coming') this.note('נהג פרטי לא רשאי לעבור באדום — גם לא כדי לפנות דרך לאמבולנס', false);
  }

  /**
   * 6.1: רכב ביטחון. בדרך לקריאה — זוכרים אם הסירנה הופעלה.
   * אחרי הקריאה (חזרה לתחנה) — הסירנה צריכה להיכבות. סירנה דולקת יותר מ-4 שניות → קנס.
   */
  private checkResponder(dt: number): void {
    const role = this.missions.emergencyRole;
    const r = this.responder;
    if (role !== r.role) {
      // מעבר בין שלבים: "סיכום" של השלב הקודם
      if (r.role === 'call' && role === 'return') {
        this.note(r.sirenUsed ? 'נסעת לקריאה עם סירנה ואורות דולקים' : 'נסעת לקריאה בלי סירנה — מותר, אבל בלי סירנה אין שום פטור מהחוקים', r.sirenUsed);
        r.offNoted = false;
      }
      if (role === 'call') {
        r.sirenUsed = false;
        r.redOk = 0;
        r.tippedSpeed = false;
      }
      r.role = role;
      r.misuse = 0;
      r.fined = false;
    }
    if (role === 'call' && this.sirenOn && !r.sirenUsed) {
      r.sirenUsed = true;
      this.showTip('🚨 סירנה ואורות דולקים. סע בנתיב השמאלי — התנועה לפניך תיצמד ימינה ותפנה לך דרך', 5);
    }
    if (role !== 'return') return;
    if (this.sirenOn) {
      r.misuse += dt;
      if (r.misuse > 1 && r.misuse - dt <= 1) this.showTip('🔕 הקריאה הסתיימה — כבה את הסירנה (V). עכשיו אתה כמו כל נהג', 4);
      if (r.misuse > 4 && !r.fined) {
        r.fined = true;
        this.ctx.score.report('sirenMisuse', 'נסעת עם סירנה אחרי שהקריאה הסתיימה', 3);
      }
    } else {
      r.misuse = 0;
      if (r.sirenUsed && !r.offNoted && !r.fined) {
        r.offNoted = true;
        this.note('כיבית את הסירנה בסוף הקריאה — חזרת לנסוע כמו כל נהג');
      }
    }
  }

  /**
   * 6.2: נהג פרטי, ואמבולנס מתקרב מאחור.
   *   • האמבולנס מופיע באמצע בלוק (רחוב דו-סטרי, רמזור בצומת הבא), 45 מ' מאחור
   *   • צריך לפנות לו מקום מימין (הקצה השמאלי של הרכב ימינה ממנו) — אחרת הוא נתקע,
   *     ואחרי 3 שניות → emergencyYield
   *   • בלימה חזקה כשהוא קרוב → משוב; אחרי שעבר — להיצמד אליו → followEmergency
   */
  private checkYieldToAmbulance(dt: number): void {
    const key = (this.missions.emergencyRole === 'private' ? this.missions.currentScript : null) ?? this.eventYieldKey;
    if (!key) {
      if (this.yieldJudge && this.yieldJudge.phase !== 'done') this.hazards.removeAmbulance();
      this.yieldJudge = null;
      return;
    }
    if (this.yieldJudge?.key !== key) this.yieldJudge = { key, phase: 'wait', since: this.clock, fined: false, tipped: false, harsh: false, follow: 0, followFined: false, bad: false };
    const st = this.yieldJudge;
    const p = this.ctx.car.physics;
    const { score } = this.ctx;
    if (st.phase === 'wait') {
      if (this.clock - st.since < 6) return;
      this.trySpawnAmbulance();
      if (this.hazards.ambulance) {
        st.phase = 'coming';
        this.missions.flag('ambulance');
        const text = 'סירנה מאחוריך! אמבולנס מתקרב — פנה לו דרך: אותת, זוז ימינה והאט.';
        this.showTip(`🚑 ${text}`, 5);
        this.voice(text, true);
      }
      return;
    }
    const a = this.hazards.ambulance;
    if (!a) {
      if (st.phase === 'coming' && !st.bad) {
        // נעלם בלי לעבור (למשל פנינו בצומת) — לא שופטים
      }
      st.phase = 'done';
      return;
    }
    const f = this.hazards.ambulanceFrame(p.x, p.z);
    const gap = f.along - (a.car.length + this.ctx.car.spec.length) / 2; // חיובי = השחקן לפניו
    if (st.phase === 'coming') {
      const decel = -(p.longAccel ?? 0);
      if (!st.harsh && gap > 0 && gap < 30 && decel > 6.5) {
        st.harsh = true;
        this.note('בלמת בפתאומיות מול האמבולנס — מפנים דרך בהדרגה, בלי לבלום חזק', false);
      }
      if (a.playerBlocking && !st.tipped && gap < 35) {
        st.tipped = true;
        this.showTip('🚑 האמבולנס צמוד מאחוריך — אותת וזוז ימינה!', 3);
      }
      if (a.blockedBy > 3 && !st.fined) {
        st.fined = true;
        st.bad = true;
        score.report('emergencyYield', 'לא פינית דרך לאמבולנס עם סירנה!', 4);
        this.voice('אמבולנס מאחוריך! זוז ימינה ותן לו לעבור!', true);
      }
      if (gap < -2) {
        // האמבולנס עבר אותנו
        st.phase = 'passed';
        if (st.key === this.eventYieldKey) this.eventYieldPassed = true;
        const kmh = p.speedKmh;
        if (!st.fined) {
          score.reward(25);
          this.showTip('פינית דרך לאמבולנס בבטחה ✓ +25', 3);
          this.note('פינית דרך לאמבולנס: זזת ימינה ונתת לו לעבור');
          if (kmh <= 30) this.note('האטת כשהאמבולנס עקף אותך');
          else this.note(`האמבולנס עקף כשנסעת ${Math.round(kmh)} קמ״ש — כשרכב חירום עוקף, מאטים`, false);
        }
      }
      return;
    }
    // passed: לא להיצמד אחריו
    const behindIt = -gap;
    const sameLine = Math.abs(f.lat - a.lat) < 2.2;
    if (sameLine && behindIt > 0 && behindIt < 30 && p.speedKmh > 30) st.follow += dt;
    else st.follow = Math.max(0, st.follow - dt);
    if (st.follow > 1.5 && !st.followFined) {
      st.followFined = true;
      score.report('followEmergency', 'נסעת צמוד מאחורי האמבולנס — אסור לנצל את הדרך שהוא פותח', 3);
    }
  }

  // ───────── אירועי דרך ─────────

  /** מי בוחר אירועים: בטסט — אף אחד; בקריירה — לפי השלב; בנהיגה חופשית — לפי ההגדרה */
  private configureEvents(): void {
    const s = this.session;
    const route = this.ctx.settings.route;
    if (s.kind === 'test') this.events.configure('off', route, null);
    else if (s.kind === 'career') this.events.configure('career', route, s.levelId);
    else this.events.configure(this.ctx.settings.events === 'off' ? 'off' : 'auto', route, null);
  }

  /** כפתור ⚡ (נהיגה חופשית): מפעיל אירוע — הבא בתור או לפי בחירה */
  requestEvent(id?: DrivingEventId): void {
    if (this.session.kind === 'test') return;
    const pick = this.events.request(id);
    if (pick) this.showTip(`⚡ אירוע דרך יגיע בקרוב — היה ערני!`, 3, true);
    else this.showTip('⚡ כבר יש אירוע פעיל', 2, true);
  }

  private updateEvents(dt: number): void {
    const no = this.missions.info()?.number ?? 0;
    if (no !== this.lastMissionNo) {
      this.lastMissionNo = no;
      this.events.onMission();
    }
    this.events.update(this.eventFrame(dt));
  }

  private eventFrame(dt: number): EventFrame {
    const p = this.ctx.car.physics;
    const st = this.ctx.input.state;
    const score = this.ctx.score;
    return {
      dt,
      kmh: p.speedKmh,
      decel: -(p.longAccel ?? 0) * Math.sign(p.speed || 1),
      odometer: p.odometer,
      stopped: Math.abs(p.speed) < 0.3,
      hazard: st.hazard,
      signal: st.leftSignal ? 'left' : st.rightSignal ? 'right' : null,
      safeSpot: this.safeSpot(),
      inJunction: !!this.net.junctionContaining(p.x, p.z),
      collisions: score.countOf('collision'),
      pedHits: score.countOf('pedestrian'),
    };
  }

  /** מקום בטוח לעצירה: בשוליים (דרך בין-עירונית) או צמוד למדרכה, רחוק מצומת (עיר) */
  private safeSpot(): boolean {
    const p = this.ctx.car.physics;
    const street = this.net.current;
    if (!street) return false;
    const v = street.playerView(p.x, p.z, p.yaw, p.speed);
    const latEff = v.lateral * v.dir;
    const path = this.net.path;
    const hw = path.halfWidth;
    if (!this.net.isGrid) return latEff > hw + 0.1 && latEff <= path.edgeWidth + 0.5;
    if (latEff < hw - 2.2 || latEff > hw + 0.6) return false;
    const nj = this.net.nearestJunction(p.x, p.z);
    return !nj || Math.hypot(nj.x - p.x, nj.z - p.z) > nj.half + 14;
  }

  private playerLite(): PlayerLite {
    const p = this.ctx.car.physics;
    return { x: p.x, z: p.z, speed: p.speed, length: this.ctx.car.spec.length, width: this.ctx.car.spec.width };
  }

  /** רכבי התנועה (כדי שהרכב שבולם לא ייכנס בהם) */
  private trafficCars(): { x: number; z: number; yaw: number; length: number; width: number; speed: number }[] {
    if (!this.props.lead) return [];
    return this.net.allCars().map((cs) => ({ ...this.net.carWorld(cs), length: cs.car.length, width: cs.car.width, speed: cs.car.speed }));
  }

  /** מסגרת הרחוב שהשחקן נוסע בו (null = לא באמצע בלוק בעיר) */
  private streetFrame(): StreetFrame | null {
    const p = this.ctx.car.physics;
    const street = this.net.current;
    const ahead = this.junctionAhead();
    if (!this.net.isGrid || !street?.axis || !ahead || this.transit || this.net.junctionContaining(p.x, p.z)) return null;
    const v = street.playerView(p.x, p.z, p.yaw, p.speed);
    const latEff = v.lateral * v.dir;
    if (latEff < 0.3) return null; // בנתיב הנגדי
    const d: 0 | 1 | 2 | 3 = street.axis === 'ns' ? (v.dir > 0 ? 0 : 2) : v.dir > 0 ? 1 : 3;
    const dv = DIR_VEC[d];
    const ox = ahead.ix.x, oz = ahead.ix.z;
    const cfg = this.net.path.config;
    const hw = this.net.path.halfWidth;
    const k = Math.min(cfg.lanesPerSide - 1, Math.max(0, Math.floor(latEff / cfg.laneWidth)));
    return {
      d, ox, oz,
      playerAlong: (p.x - ox) * dv.x + (p.z - oz) * dv.z,
      laneLat: (k + 0.5) * cfg.laneWidth,
      halfWidth: hw,
      curbLaneLat: hw - cfg.laneWidth / 2,
      stopAlong: -(ahead.ix.half + 4.4),
    };
  }

  /** יש רכב תנועה בנתיב שלי לפניי (עד dist מ') */
  private carAheadInLane(f: StreetFrame, dist: number): boolean {
    for (const cs of this.net.allCars()) {
      const w = this.net.carWorld(cs);
      const fo = this.props.frameOf(f, w.x, w.z);
      if (Math.abs(fo.lat - f.laneLat) < 2 && fo.along > f.playerAlong && fo.along < f.playerAlong + dist) return true;
    }
    return false;
  }

  private eventWorld(): EventWorld {
    return {
      busy: () => this.hazards.active || !!this.missions.rush || this.missions.emergencyRole !== null || !!this.examiner,
      spawn: (id) => this.spawnEvent(id),
      probe: (id) => this.probeEvent(id),
      cleanup: (id) => this.cleanupEvent(id),
    };
  }

  private spawnEvent(id: DrivingEventId): boolean {
    if (EVENT_DEFS[id].kind === 'vehicle') {
      this.ctx.sound.error();
      return true;
    }
    if (!this.net.isGrid) return false;
    if (id === 'emergencyVehicle') {
      this.trySpawnAmbulance();
      if (!this.hazards.ambulance) return false;
      this.eventYieldKey = {};
      this.eventYieldPassed = false;
      this.yieldJudge = { key: this.eventYieldKey, phase: 'coming', since: this.clock, fined: false, tipped: false, harsh: false, follow: 0, followFined: false, bad: false };
      return true;
    }
    if (id === 'roadBlocked') {
      const at = this.missions.closeRoadAhead();
      if (!at) return false;
      this.eventClosure = { ...at, near: false };
      return true;
    }
    const f = this.streetFrame();
    if (!f) return false;
    const room = f.stopAlong - f.playerAlong;
    if (id === 'stuckCar') {
      if (room < 85 + 30) return false;
      this.props.spawnStuck(f, 85);
      // ברחוב צר (נתיב לכל כיוון): קו הפרדה מקווקו ליד הרכב התקוע — מותר לעקוף כשהנגדי פנוי
      const street = this.net.current!;
      if (this.net.path.config.lanesPerSide === 1 && street.axis) {
        const car = this.props.stuck!.car;
        const along = street.axis === 'ns' ? car.z : car.x;
        this.net.setDashed(street.axis, this.net.streetIndex(street) ?? 0, along - 45, along + 45);
        this.eventDashed = true;
      }
      return true;
    }
    if (id === 'hiddenPedestrian') {
      if (room < 70 + 25) return false;
      this.props.spawnHidden(f, 70);
      return true;
    }
    // suddenTraffic: רכב נכנס לפניך, ברווח של ~1.4 שניות
    const v = Math.max(7, Math.abs(this.ctx.car.physics.speed));
    const gap = Math.max(10, v * 1.4);
    if (room < gap + 55 || this.carAheadInLane(f, gap + 60)) return false;
    this.props.spawnLead(f, gap + 4.3, v);
    return true;
  }

  private probeEvent(id: DrivingEventId): EventProbe {
    const none: EventProbe = { gap: null, sideGap: null, passed: false, gone: true, speed: 0, flags: {} };
    const pl = this.playerLite();
    const pr = this.props;
    if (id === 'stuckCar') return pr.stuck ? pr.probeStuck(pl) : none;
    if (id === 'hiddenPedestrian') return pr.van ? pr.probeHidden(pl) : none;
    if (id === 'suddenTraffic') return pr.lead ? pr.probeLead(pl) : none;
    if (id === 'emergencyVehicle') {
      const yj = this.yieldJudge;
      const mine = !!yj && yj.key === this.eventYieldKey;
      return { ...none, gone: !this.hazards.ambulance || !mine, flags: { fined: mine && yj!.fined, passed: this.eventYieldPassed, harsh: mine && yj!.harsh, follow: mine && yj!.followFined } };
    }
    if (id === 'roadBlocked') {
      const c = this.hazards.closure;
      const ec = this.eventClosure;
      if (!c || !ec) return none;
      const p = this.ctx.car.physics;
      const dist = Math.hypot(c.i * BLOCK - p.x, c.j * BLOCK - p.z);
      if (dist < 100) ec.near = true;
      const works = this.hazards.limitAt(p.x, p.z) !== null;
      return { ...none, gone: ec.near && dist > 150, flags: { worksFast: works && p.speedKmh > WORKS_LIMIT + 5 } };
    }
    return none;
  }

  private cleanupEvent(id: DrivingEventId): void {
    if (id === 'stuckCar') {
      this.props.clear('stuck');
      if (this.eventDashed) this.net.clearDashed();
      this.eventDashed = false;
    }
    if (id === 'hiddenPedestrian') this.props.clear('hidden');
    if (id === 'suddenTraffic') this.props.clear('lead');
    if (id === 'emergencyVehicle') this.eventYieldKey = null;
    if (id === 'roadBlocked') this.eventClosure = null;
  }

  /** מציבים אמבולנס מאחור — רק באמצע בלוק, ברחוב דו-סטרי, כשבצומת הבא יש רמזור */
  private trySpawnAmbulance(): void {
    const p = this.ctx.car.physics;
    const street = this.net.current;
    const ahead = this.junctionAhead();
    if (!street?.axis || !ahead || this.transit || this.net.junctionContaining(p.x, p.z)) return;
    if (this.net.oneWayOf(street) !== undefined || ahead.ix.kind !== 'lights') return;
    if (ahead.u < 95 || ahead.u > 118 || p.speedKmh < 12) return;
    const v = street.playerView(p.x, p.z, p.yaw, p.speed);
    if (v.lateral * v.dir < 0) return; // לא בנתיב הנגדי
    const d: 0 | 1 | 2 | 3 = street.axis === 'ns' ? (v.dir > 0 ? 0 : 2) : v.dir > 0 ? 1 : 3;
    const dv = DIR_VEC[d];
    // נקודה על ציר הרחוב: מרכז הצומת הבא
    const ox = ahead.ix.x, oz = ahead.ix.z;
    const playerAlong = (p.x - ox) * dv.x + (p.z - oz) * dv.z;
    this.hazards.spawnAmbulance(d, ox, oz, playerAlong, 48);
  }

  private emergencyStatus(): GameSnapshot['emergency'] {
    const role = this.missions.emergencyRole;
    if (!role) return null;
    const a = this.hazards.ambulance;
    let ambulance: { distanceM: number; behind: boolean } | null = null;
    if (a) {
      const p = this.ctx.car.physics;
      const f = this.hazards.ambulanceFrame(p.x, p.z);
      ambulance = { distanceM: Math.max(0, Math.round(Math.abs(f.along) - (a.car.length + this.ctx.car.spec.length) / 2)), behind: f.along > 0 };
    }
    return { role, siren: this.sirenOn, exempt: this.exempt, ambulance };
  }

  /**
   * תסריט 3.3: הנוסע הממהר לוחץ — צהוב, אדום, נסיעה "איטית", זמן שנגמר.
   * המשחק לא מעניש על ההקשבה ללחץ — רק על העבירות עצמן.
   */
  private passengerPressure(ahead: JunctionAhead | null): void {
    const rush = this.missions.rush;
    if (!rush) return;
    const p = this.ctx.car.physics;
    const t = this.rushTalk;
    const say = (key: string, text: string, once = true) => {
      if ((once && t.said.has(key)) || this.clock - t.last < 7) return;
      t.said.add(key);
      t.last = this.clock;
      this.showTip(`🙋 ${text}`, 4);
      this.voice(text);
    };
    const phase = ahead ? ahead.ix.phaseFor(ahead.approach % 2 === 0 ? 'ns' : 'ew') : null;
    const dist = ahead ? ahead.u - (ahead.ix.half + 4.4) : Infinity;
    if (phase === 'yellow' && dist > 0 && dist < 45 && Math.abs(p.speed) > 3) say(`yellow-${ahead!.ix.i},${ahead!.ix.j}`, `${rush.passenger}: צהוב! סע, אתה תספיק!`, true);
    if (phase === 'red' && dist > -2 && dist < 15 && Math.abs(p.speed) < 0.5) {
      if (t.redSince < 0) t.redSince = this.clock;
      if (this.clock - t.redSince > 3) say(`red-${ahead!.ix.i},${ahead!.ix.j}`, `${rush.passenger}: נו… אין אף אחד, פשוט תעבור!`);
    } else {
      t.redSince = -1;
    }
    if (rush.secondsLeft < 30 && rush.secondsLeft > 0) say('half', `${rush.passenger}: נשארה חצי דקה! תלחץ על הגז!`);
    if (rush.secondsLeft <= 0) say('late', `${rush.passenger}: איחרנו… טוב, לפחות תביא אותי בשלום.`);
    const limit = this.net.path.config.speedLimitKmh;
    if (p.speedKmh > 8 && p.speedKmh < limit - 15 && !ahead?.ix.containsPoint(p.x, p.z)) say(`slow-${Math.floor(this.clock / 25)}`, `${rush.passenger}: אפשר קצת יותר מהר? אני ממש מאחר/ת.`, true);
  }

  private checkTransit(inside: Intersection | null): void {
    const { car, score, input } = this.ctx;
    const p = car.physics;

    // כניסה לצומת
    if (inside && !this.transit) {
      const dx = this.prev.x - inside.x, dz = this.prev.z - inside.z;
      // כיוון הנסיעה בכניסה = מהצד שממנו באנו אל המרכז
      const [inX, inZ] = Math.abs(dx) > Math.abs(dz) ? [-Math.sign(dx), 0] : [0, -Math.sign(dz)];
      const sl = this.stopLineLane?.ix === inside ? this.stopLineLane : null;
      this.transit = { ix: inside, inX, inZ, lane: sl ? sl.lane : null, oneWayIn: sl?.oneWayIn ?? false };
    }

    // בתוך הצומת: הולך רגל חוצה לפנינו (למשל ברחוב שאליו פונים) — המורה מזהיר
    if (inside) {
      for (const ped of inside.pedestrians) {
        if (!ped.isOnRoad(this.net.halfWidth)) continue;
        const w = ped.worldPosition();
        const dx = w.x - p.x, dz = w.z - p.z;
        const f = dx * p.forwardX + dz * p.forwardZ;
        if (f > 0 && f < 16 && Math.hypot(dx, dz) < 16) {
          this.showTip('עצור! הולך רגל חוצה — בפנייה נותנים זכות קדימה להולכי רגל', 2);
          break;
        }
      }
    }

    // בתוך כיכר: נוסעים רק נגד כיוון השעון (האי תמיד משמאלנו)
    if (inside && inside.kind === 'roundabout' && Math.abs(p.speed) > 2) {
      const dx = p.x - inside.x, dz = p.z - inside.z;
      const d = Math.hypot(dx, dz);
      const vx = p.forwardX * p.speed, vz = p.forwardZ * p.speed;
      const cross = (dx * vz - dz * vx) / (d * Math.abs(p.speed));
      if (d > RING.island + 1 && cross > 0.35) score.report('wrongWay', 'נסיעה נגד כיוון התנועה בכיכר!', 4);
    }

    // יציאה מהצומת → איזו פנייה עשינו?
    if (!inside && this.transit) {
      const t = this.transit;
      this.transit = null;
      const dx = p.x - t.ix.x, dz = p.z - t.ix.z;
      const [ex, ez] = Math.abs(dx) > Math.abs(dz) ? [Math.sign(dx), 0] : [0, Math.sign(dz)];
      const dot = ex * t.inX + ez * t.inZ;
      const rightDot = ex * -t.inZ + ez * t.inX; // וקטור "ימינה" של כיוון הכניסה
      const turn: Turn = dot > 0.5 ? 'straight' : dot < -0.5 ? 'uturn' : rightDot > 0 ? 'right' : 'left';
      // לאן יצאנו: 0 צפון, 1 מזרח, 2 דרום, 3 מערב
      const out: PlanDir = ex > 0 ? 1 : ex < 0 ? 3 : ez < 0 ? 0 : 2;
      const plan = this.net.plan;
      if (!plan.canGo(t.ix.i, t.ix.j, out)) {
        score.report('noEntry', `נכנסת לרחוב ${CityPlan.streetFrom(t.ix.i, t.ix.j, out)} נגד כיוון התנועה — תמרור "אין כניסה"!`, 6);
      } else if ((turn === 'right' || turn === 'left') && plan.isBanned(t.ix.i, t.ix.j, dirOf(t.inX, t.inZ), turn)) {
        score.report('bannedTurn', `פנית ${TURN_HE[turn]} למרות תמרור "אין פנייה ${TURN_HE[turn]}"!`, 6);
      } else if (turn === 'right' || turn === 'left') {
        const intoOneWay = (out % 2 === 0 ? plan.oneWay('ns', t.ix.i) : plan.oneWay('ew', t.ix.j)) !== null;
        this.pendingEntry = { ix: t.ix, turn, intoOneWay, until: this.clock + 8 };
      }
      this.judgeTurn(t, turn);
      if (this.exam && this.exam.junctionPassed(t.ix.i, t.ix.j, turn, out) === 'reroute') this.examiner?.reroute();
      if (turn !== 'straight') input.cancelSignals();
      this.laneIndex = null; // ברחוב החדש מתחילים לספור נתיבים מחדש
    }
  }

  /** האם הפנייה בוצעה נכון: איתות + נתיב מתאים */
  private judgeTurn(t: Transit, turn: Turn): void {
    const { score } = this.ctx;
    const lanes = this.net.path.config.lanesPerSide;
    const ok = (msg: string) => {
      score.reward(15);
      this.showTip(msg, 3);
    };

    if (t.ix.kind === 'roundabout') {
      // בכיכר: לפני היציאה חובה לאותת ימינה; ימינה מהנתיב הימני, שמאלה/פרסה מהשמאלי
      let good = true;
      if (!this.signaled('right', 6)) {
        score.report('noSignal', 'ביציאה מכיכר חובה לאותת ימינה', 3);
        good = false;
      }
      if (t.lane !== null && lanes > 1) {
        if (turn === 'right' && t.lane !== lanes - 1) {
          score.report('wrongLane', 'ליציאה הראשונה מהכיכר (ימינה) נכנסים מהנתיב הימני', 4);
          good = false;
        } else if ((turn === 'left' || turn === 'uturn') && t.lane !== 0) {
          score.report('wrongLane', `ל${turn === 'left' ? 'פנייה שמאלה' : 'פניית פרסה'} בכיכר נכנסים מהנתיב השמאלי`, 4);
          good = false;
        }
      }
      this.examiner?.turn(true, good);
      if (good) ok(`יציאה תקינה מהכיכר (${TURN_HE[turn]}) +15`);
      return;
    }

    if (turn === 'straight') return;
    if (turn === 'uturn') {
      const signaled = this.signaled('left', 8);
      if (!signaled) score.report('noSignal', 'פניית פרסה בלי איתות שמאלה', 3);
      this.examiner?.turn(false, signaled);
      return;
    }
    let good = true;
    if (!this.signaled(turn, 8)) {
      score.report('noSignal', `פנית ${TURN_HE[turn]} בלי לאותת`, 3);
      good = false;
    }
    if (t.lane !== null && t.oneWayIn) {
      // רחוב חד-סטרי: ימינה מהצד הימני, שמאלה מהצד השמאלי
      if (turn === 'right' && t.lane !== lanes - 1) {
        score.report('wrongLane', 'ברחוב חד-סטרי פונים ימינה מהצד הימני של הכביש', 4);
        good = false;
      } else if (turn === 'left' && t.lane !== -lanes) {
        score.report('wrongLane', 'ברחוב חד-סטרי פונים שמאלה מהצד השמאלי של הכביש', 4);
        good = false;
      } else {
        this.note(`פנית ${TURN_HE[turn]} מהצד הנכון של רחוב חד-סטרי`);
      }
    } else if (t.lane !== null && lanes > 1) {
      if (turn === 'right' && t.lane !== lanes - 1) {
        score.report('wrongLane', 'פנייה ימינה מותרת רק מהנתיב הימני', 4);
        good = false;
      } else if (turn === 'left' && t.lane !== 0) {
        score.report('wrongLane', 'פנייה שמאלה מותרת רק מהנתיב השמאלי', 4);
        good = false;
      }
    }
    this.examiner?.turn(false, good);
    if (good) ok(`פנייה ${TURN_HE[turn]} תקינה! +15`);
  }

  /** נסיעה נגד הכיוון ברחוב חד-סטרי (למשל אחרי פניית פרסה באמצע הרחוב) */
  private checkOneWay(dt: number, inside: Intersection | null): void {
    const street = this.net.current;
    const ow = street ? this.net.oneWayOf(street) : undefined;
    const p = this.ctx.car.physics;
    if (!street || !ow || inside) {
      this.wrongWayTime = 0;
      return;
    }
    const v = street.playerView(p.x, p.z, p.yaw, p.speed);
    this.wrongWayTime = ow * v.speed < -1.5 ? this.wrongWayTime + dt : 0;
    if (this.wrongWayTime > 2) {
      this.ctx.score.report('noEntry', `נסיעה נגד כיוון התנועה ברחוב חד-סטרי (${this.net.nameOf(street)})!`, 10);
    }
  }

  /** אחרי פנייה: נכנסנו לצד הנכון של הרחוב החדש? */
  private checkEntry(): void {
    const e = this.pendingEntry!;
    const p = this.ctx.car.physics;
    const street = this.net.current;
    if (this.clock > e.until || !street) {
      this.pendingEntry = null;
      return;
    }
    if (Math.hypot(p.x - e.ix.x, p.z - e.ix.z) < e.ix.half + 9) return;
    this.pendingEntry = null;
    const cfg = this.net.path.config;
    const v = street.playerView(p.x, p.z, p.yaw, p.speed);
    const lane = this.laneOf(v.lateral * v.dir);
    const { score } = this.ctx;
    if (e.intoOneWay) {
      const want = e.turn === 'right' ? cfg.lanesPerSide - 1 : -cfg.lanesPerSide;
      if (lane === want) this.note(`נכנסת לצד ה${e.turn === 'right' ? 'ימני' : 'שמאלי'} של הרחוב החד-סטרי`);
      else if (lane >= -cfg.lanesPerSide && lane < cfg.lanesPerSide) {
        score.report('wrongLane', `בפנייה ${TURN_HE[e.turn]} לרחוב חד-סטרי נכנסים לצד ה${e.turn === 'right' ? 'ימני' : 'שמאלי'} של הכביש`, 4);
      }
    } else if (lane < 0) {
      score.report('wrongLane', 'אחרי הפנייה נכנסת לצד הנגדי של הכביש — ברחוב דו-סטרי נוסעים מימין לקו האמצע', 4);
    } else if (this.net.plan.isNeighborhood) {
      this.note('אחרי הפנייה נכנסת לצד הימני של הרחוב הדו-סטרי');
    }
  }

  private teacherTips(ahead: JunctionAhead | null): void {
    const p = this.ctx.car.physics;
    const st = this.ctx.input.state;
    if (ahead) {
      const { ix, u } = ahead;
      const toStop = u - this.ctx.car.spec.length / 2 - (ix.half + 4.4);
      if (ix.kind === 'roundabout') {
        if (toStop < 70 && toStop > 10 && this.tippedJunction !== ix) {
          this.tippedJunction = ix;
          this.showTip('כיכר לפניך: האט, תן זכות קדימה לרכב שבכיכר, ואתת ימינה לפני היציאה', 5);
        }
      } else {
        const phase = ix.phaseFor(ahead.approach % 2 === 0 ? 'ns' : 'ew');
        if (toStop < 45 && toStop > 5 && phase === 'yellow' && p.speedKmh > 20) this.showTip('צהוב! עצור לפני קו העצירה אם אפשר בבטחה', 2);
        else if (toStop < 60 && toStop > 5 && phase === 'red' && p.speedKmh > 30) this.showTip('רמזור אדום לפניך — האט', 2);
      }
      // מאותת לפנייה אבל בנתיב הלא נכון
      const lanes = this.net.path.config.lanesPerSide;
      const spec = ix.spec[ahead.approach];
      if (toStop < 80 && toStop > 8 && this.laneIndex !== null && spec.inbound && !spec.outbound) {
        if (st.rightSignal && this.laneIndex !== lanes - 1) this.showTip('חד-סטרי: לפנייה ימינה היצמד לצד הימני', 2);
        if (st.leftSignal && this.laneIndex !== -lanes) this.showTip('חד-סטרי: לפנייה שמאלה עבור לצד השמאלי של הכביש', 2);
      } else if (toStop < 80 && toStop > 8 && this.laneIndex !== null && lanes > 1) {
        if (st.rightSignal && this.laneIndex !== lanes - 1) this.showTip('לפנייה ימינה עבור קודם לנתיב הימני', 2);
        if (st.leftSignal && this.laneIndex !== 0) this.showTip('לפנייה שמאלה עבור קודם לנתיב השמאלי', 2);
      }
    }
    const headway = this.headwaySeconds();
    if (headway !== null && headway < 1.2 && p.speedKmh > 30) this.showTip('שמור רווח של 2 שניות מהרכב שלפניך', 2);
  }

  /** כמה שניות עד שנגיע לרכב שלפנינו באותו נתיב */
  private headwaySeconds(): number | null {
    const p = this.ctx.car.physics;
    const street = this.net.current;
    if (p.speed < 3 || !street?.traffic) return null;
    const v = street.playerView(p.x, p.z, p.yaw, p.speed);
    let best: number | null = null;
    for (const t of street.traffic.cars) {
      if (t.direction !== v.dir || Math.abs(t.lat - v.lateral) > 1.8) continue;
      const gap = (v.z - t.z) * v.dir - t.length;
      if (gap > 0 && gap < 80) {
        const s = gap / p.speed;
        if (best === null || s < best) best = s;
      }
    }
    return best;
  }

  /**
   * הודעה על המסך.
   * בקריירה ובטסט אין "נקודות" — מורידים את "+N" מההודעות של המורה.
   * בטסט המורה שותק: רק הבוחן (force) מדבר. לומדים מההשלכות, לא מרמזים.
   */
  private showTip(text: string, seconds: number, force = false): void {
    if (this.session.kind === 'test' && !force) return;
    if (this.session.kind !== 'free' && !force) text = text.replace(/\s*[+]\d+( נקודות)?/g, '').trim();
    this.tip = { text, until: this.clock + seconds };
  }

  // ───────── קריירה וטסט ─────────

  /** קנסות חדשים → הודעה עם המחיר. בטסט: עבירה חמורה = כישלון, יותר מדי טעויות קלות = כישלון */
  private checkLedger(): void {
    if (!this.ledger || this.testResult) return;
    for (const f of this.ledger.update()) {
      // אירוע מסוכן → עצירה ושחזור בטוח (בטסט: הבוחן עוצר את הטסט בעצמו)
      // מי מחליט? רק מנוע החוקים: הבסיס (עבירות מסוכנות) + החמרה של התסריט, אם יש
      if (this.session.kind !== 'test' && RuleEngine.responseFor(this.missions.currentScenario, f.kind) === 'safetyStop') this.safetyStop(f);
      this.examiner?.violation(f);
      this.exam?.violation(f.kind, f.textHe);
      if (this.session.kind === 'test') {
        if (f.serious) return this.finishTest(false, `עבירה חמורה: ${f.textHe.replace(/[.!]+$/, "")}`);
        const minor = this.ledger.fines.filter((x) => !x.serious).length;
        if (minor > TEST_MAX_MINOR) return this.finishTest(false, `יותר מ-${TEST_MAX_MINOR} טעויות קלות`);
      }
    }
  }

  private finishTest(passed: boolean, reasonHe: string): void {
    if (this.testResult) return;
    this.testResult = { passed, reasonHe };
    if (this.exam && !this.exam.finished) this.exam.abort();
    if (this.examiner) this.say(passed ? 'הטסט הסתיים. עצור בבקשה, ונעבור יחד על הדוח.' : `עצור בצד בבקשה. ${reasonHe}. הטסט הסתיים.`);
    this.ctx.events.emit('testFinished', this.testResult);
  }

  report(): ShiftReport | null {
    if (!this.ledger) return null;
    this.ledger.update();
    const minorErrors = this.ledger.fines.filter((f) => !f.serious).length;
    const result = { passed: !!this.testResult?.passed, reasonHe: this.testResult?.reasonHe ?? 'הטסט הופסק באמצע' };
    if (this.exam && !this.exam.finished) this.exam.abort();
    const test = this.session.kind === 'test' ? { ...result, minorErrors, evaluation: this.examiner?.evaluate(this.ledger.fines, result, this.exam) } : undefined;
    return this.ledger.report(this.ctx.car.physics.odometer / 1000, test);
  }

  // ───────── דלק, תקלות ושוליים ─────────

  /** לפני שהרכב זז: בלי דלק אין גז; בתקלה — מהירות מוגבלת (ובפנצ'ר הרכב "מושך" ימינה) */
  filterInput(input: DriverInput): void {
    const p = this.ctx.car.physics;
    if (this.fuel <= 0) input.throttle = 0;
    // תקלה ברכב (אירוע דרך): מהירות מוגבלת, משיכה הצידה בפנצ'ר, בלמים חלשים
    const fx = this.events.effects();
    if (fx.capKmh !== null && p.speedKmh > fx.capKmh) input.throttle = 0;
    if (fx.steerPull && Math.abs(p.speed) > 2) input.steer = Math.max(-1, Math.min(1, input.steer + fx.steerPull));
    input.brake *= fx.brakeFactor;
  }

  private checkFuelAndShoulder(dt: number): void {
    const { car, score, input } = this.ctx;
    const p = car.physics;
    const path = this.net.path;
    const st = input.state;
    const stopped = Math.abs(p.speed) < 0.3;
    this.stoppedTime = stopped ? this.stoppedTime + dt : 0;

    // ── צריכת דלק: לפי מרחק, יותר כשלוחצים על הגז, ומעט גם בסרק ──
    const burn = Math.abs(p.speed) * dt * FUEL_PER_M * (0.55 + 0.9 * st.throttle) + dt * 0.02;
    this.fuel = Math.max(0, this.fuel - burn);
    if (this.fuel < 15 && !this.lowFuelWarned) {
      this.lowFuelWarned = true;
      this.showTip('נורית דלק! נשאר מעט דלק — היכנס לתחנת הדלק הקרובה', 5);
    }

    // ── תחנת דלק ──
    const hit = this.net.stationAt(p.x, p.z);
    this.refueling = false;
    this.pumpStop = null;
    if (hit) {
      const core = Math.abs(hit.z - hit.station.zc) <= GasStation.HALF_LENGTH; // לא בנתיבי הכניסה/יציאה
      if (core && p.speedKmh > 20) score.report('speeding', 'מהירות מופרזת בתחנת דלק (מותר עד 20 קמ״ש)', 5);
      const spot = hit.station.spotAt(hit.lat, hit.z);
      if (spot >= 0 && stopped && this.stoppedTime > 0.6) this.pumpStop = { street: hit.street, zc: hit.station.zc };
      if (spot >= 0 && stopped && this.fuel < 99.5) {
        if (this.stoppedTime > 0.6) {
          this.refueling = true;
          const add = Math.min(100 - this.fuel, REFUEL_PER_SEC * dt);
          this.fuel += add;
          this.refueledAmount += add;
          this.ledger?.addFuel(add * FUEL_PRICE_PER_PERCENT);
          this.showTip('מתדלק... (בתדלוק אמיתי: מדוממים מנוע, לא מעשנים ולא מדברים בטלפון)', 1);
          if (this.fuel >= 99.9) {
            this.fuel = 100;
            if (this.refueledAmount >= 20 && !this.refuelRewarded) {
              this.refuelRewarded = true;
              score.reward(10);
            }
            this.showTip('המכל מלא! סע בזהירות ביציאה מהתחנה +10', 4);
            this.lowFuelWarned = false;
          }
        }
      } else if (spot < 0 && stopped && this.stoppedTime > 2 && this.stoppedTime < 2.1 && this.fuel < 95) {
        this.showTip('כדי לתדלק עצור ליד אחת המשאבות (מתחת לגגון)', 4);
      }
      if (!stopped) this.refueledAmount = 0;
    } else {
      this.refuelRewarded = false;
    }

    // ── נגמר הדלק ──
    if (this.fuel <= 0) {
      if (this.outOfFuelTime === 0) score.report('fuel', 'נגמר הדלק! תכנן את הנסיעה ותדלק בזמן', 10);
      this.outOfFuelTime += dt;
      // רכב שירות מביא קצת דלק — אחרי עצירה בטוחה עם אורות מצוקה
      if (stopped && st.hazard && this.stoppedTime > 4) {
        this.fuel = 12;
        this.outOfFuelTime = 0;
        this.lowFuelWarned = true;
        this.showTip('רכב שירות הביא 12% דלק. סע לתחנה הקרובה וכבה את אורות המצוקה (X)', 6);
      }
    } else {
      this.outOfFuelTime = 0;
    }

    // ── שוליים (רק בדרך בין-עירונית) ──
    const hasShoulder = path.config.shoulder > 0;
    const street = this.net.current;
    let onShoulder = false;
    let inLane = false;
    if (hasShoulder && street) {
      const v = street.playerView(p.x, p.z, p.yaw, p.speed);
      const latEff = v.lateral * v.dir;
      onShoulder = latEff > path.halfWidth + 0.1 && latEff <= path.edgeWidth + 0.5;
      inLane = latEff > 0 && latEff <= path.halfWidth - 0.4;
    }
    const emergency = this.events.vehicleEmergency || this.fuel <= 0;
    const nearStation = !!hit || this.nearStation();

    // נסיעה בשוליים אסורה (חוץ מהאטה לעצירת חירום או כניסה לתחנה)
    if (onShoulder && p.speedKmh > 15 && !emergency && !nearStation) {
      this.shoulderTime += dt;
      if (this.shoulderTime > 1.5) score.report('shoulder', 'נסיעה בשוליים אסורה — השוליים רק לעצירת חירום', 6);
    } else {
      this.shoulderTime = 0;
    }
    if (onShoulder && stopped && this.stoppedTime > 3 && this.stoppedTime < 3.1) {
      if (!emergency) this.showTip('עצירה בשוליים מותרת רק במצב חירום — ותמיד עם אורות מצוקה', 4);
      else if (!st.hazard) this.showTip('הדלק אורות מצוקה (X) כדי שיראו אותך', 4);
    }
    if (inLane && stopped && this.stoppedTime > 3 && emergency && hasShoulder) {
      this.showTip('אל תעצור בנתיב הנסיעה! עבור לשוליים הימניים', 2);
    }


    // מהבהבים דולקים בזמן נסיעה רגילה — תזכורת לכבות
    if (st.hazard && p.speedKmh > 25 && !emergency) {
      this.hazardDriveTime += dt;
      if (this.hazardDriveTime > 3) this.showTip('כבה את אורות המצוקה (X) — הם רק לעצירה או לסכנה', 2);
    } else {
      this.hazardDriveTime = 0;
    }
  }

  /** האם אנחנו ממש לפני/אחרי תחנת דלק (שם מותר לעבור בשוליים כדי להיכנס ולצאת) */
  private nearStation(): boolean {
    const street = this.net.current;
    if (!street) return false;
    const p = this.ctx.car.physics;
    const v = street.playerView(p.x, p.z, p.yaw, p.speed);
    for (const zc of street.stations.keys()) if (Math.abs(v.z - zc) < 90) return true;
    return false;
  }

  private alertText(): string | null {
    if (this.fuel <= 0) return this.ctx.input.state.hazard ? 'נגמר הדלק — עצור בבטחה וחכה לרכב השירות' : 'נגמר הדלק! הדלק אורות מצוקה (X) ועצור בצד';
    if (this.fuel < 5) return 'הדלק כמעט נגמר! היכנס לתחנת דלק עכשיו';
    return null;
  }

  // ───────── HUD ─────────

  fillSnapshot(snap: GameSnapshot): void {
    const p = this.ctx.car.physics;
    const path = this.net.path;
    snap.speedLimitKmh = this.hazards.limitAt(p.x, p.z) ?? path.config.speedLimitKmh;
    snap.slopePercent = this.net.isGrid ? 0 : Math.round(path.slopeY(p.z) * -100);
    snap.tip = this.tip && this.tip.until > this.clock ? this.tip.text : null;

    const ahead = this.junctionAhead();
    snap.lightAhead = null;
    snap.roundaboutAhead = null;
    if (ahead) {
      const d = Math.max(0, Math.round(ahead.u - this.ctx.car.spec.length / 2 - (ahead.ix.half + 4.4)));
      if (ahead.u > ahead.ix.half && d < 160) {
        const phase = ahead.ix.phaseFor(ahead.approach % 2 === 0 ? 'ns' : 'ew');
        if (phase) snap.lightAhead = { phase, distanceM: d };
        else if (ahead.ix.kind === 'roundabout') snap.roundaboutAhead = { distanceM: d };
      }
    }

    // מכ"ם: מיקומים יחסית לרכב (x ימינה, z קדימה)
    const fx = p.forwardX, fz = p.forwardZ;
    const toLocal = (wx: number, wz: number) => {
      const dx = wx - p.x, dz = wz - p.z;
      return { x: dx * -fz + dz * fx, z: dx * fx + dz * fz };
    };
    const near = (l: { x: number; z: number }) => Math.abs(l.x) < 30 && Math.abs(l.z) < 60;
    snap.fuelPercent = Math.round(this.fuel);
    snap.refueling = this.refueling;
    snap.alert = this.alertText();
    snap.stationAheadM = null;
    const street = this.net.current;
    if (street) {
      const v = street.playerView(p.x, p.z, p.yaw, p.speed);
      const st = this.net.stationAhead(street, v.z, v.dir);
      if (st && st.distanceM < 600) snap.stationAheadM = Math.round(st.distanceM);
    }

    snap.mission = this.missions.info();
    snap.shift = this.shiftInfo();
    // בטסט אין מפה: נוסעים רק לפי הוראות הבוחן
    snap.map = this.examiner ? null : this.missions.mapData();
    snap.examiner = this.examiner ? this.examinerLines : null;
    snap.voice = this.voiceLines;
    const cur = this.net.current;
    const name = cur ? this.net.nameOf(cur) : null;
    snap.streetHe = name && cur ? { name, oneWay: !!this.net.oneWayOf(cur) } : null;

    snap.emergency = this.emergencyStatus();
    snap.event = this.events.status(p.odometer);
    snap.eventDebrief = this.events.debrief;
    snap.eventsOn = this.session.kind === 'free' && this.events.mode !== 'off' && this.events.available.length > 0;

    snap.radar = [];
    for (const cs of this.net.allCars()) {
      const w = this.net.carWorld(cs);
      const l = toLocal(w.x, w.z);
      if (near(l)) snap.radar.push({ ...l, kind: 'car' });
    }
    for (const hc of [...this.hazards.cars(), ...(this.bay?.parked ?? [])]) {
      const l = toLocal(hc.x, hc.z);
      if (near(l)) snap.radar.push({ ...l, kind: 'car' });
    }
    for (const ix of this.net.junctions.values()) {
      if (Math.abs(ix.x - p.x) > 70 || Math.abs(ix.z - p.z) > 70) continue;
      for (const ped of ix.pedestrians) {
        const w = ped.worldPosition();
        const l = toLocal(w.x, w.z);
        if (near(l)) snap.radar.push({ ...l, kind: 'pedestrian' });
      }
    }
  }

  private shiftInfo(): GameSnapshot['shift'] {
    const s = this.session;
    const l = this.ledger;
    if (!l || s.kind === 'free') return null;
    if (s.kind === 'test') {
      const st = this.exam?.stages ?? [];
      const done = st.filter((x) => x.status === 'passed' || x.status === 'failed' || x.status === 'skipped').length;
      const cur = st.find((x) => x.status === 'active');
      return {
        kind: 'test', titleHe: 'טסט נהיגה', balance: s.moneyBefore, net: 0, jobsDone: done, jobsTarget: 8,
        minorErrors: l.fines.filter((f) => !f.serious).length, maxMinor: TEST_MAX_MINOR, legsDone: done, legsTotal: 8,
        stageHe: cur ? `שלב ${cur.n}: ${cur.titleHe}` : undefined,
      };
    }
    return { kind: 'career', titleHe: s.levelTitle, balance: s.moneyBefore + l.net, net: l.net, jobsDone: s.jobsBefore + l.countedJobs, jobsTarget: s.jobsTarget };
  }

  dispose(): void {
    this.ctx.sound.setSiren(0);
    this.kit?.dispose();
    this.missions.dispose();
    this.hazards.dispose();
    this.props.dispose();
    this.bay?.dispose();
    this.net.dispose();
  }
}
