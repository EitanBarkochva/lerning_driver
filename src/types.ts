import type { EventDebrief, EventStatus } from './game/events/EventDirector';
/**
 * types.ts — כל הטיפוסים המשותפים של האפליקציה במקום אחד.
 *
 * החלוקה:
 *   1. טיפוסי תיאוריה (שאלות, נושאים, דירוג תשובות)
 *   2. טיפוסי משחק (מצבים, מזג אוויר, מסלול, קלט)
 *   3. "תמונת מצב" (Snapshot) — המידע שהמשחק שולח ל-React כדי לצייר את ה-HUD
 */

// ───────────────────────── 1. תיאוריה ─────────────────────────

export type TopicId =
  | 'roundabout'
  | 'rightOfWay'
  | 'pedestrians'
  | 'parking'
  | 'signs'
  | 'highway'
  | 'vehicleSafety';

export type TopicFilter = TopicId | 'all';

/** כל תשובה מדורגת: מ"אבסורדית" ועד "נכונה". זה מה שנותן ניקוד חלקי. */
export type AnswerTier = 'absurd' | 'fair' | 'logical' | 'correct';

export type ScenarioType =
  | 'roundabout'
  | 'crosswalk_pedestrians'
  | 'emergency_ambulance'
  | 'unmarked_right'
  | 'bus_stop_pedestrian'
  | 'roadworks_merge'
  | 'dooring_hazard'
  | 'sign_quiz';

export type ScenarioDiagramId =
  | 'unmarked_right'
  | 'left_turn_yield'
  | 'solid_center_line'
  | 'two_lane_roundabout'
  | 'bus_stop_crosswalk'
  | 'curb_parking_rules';

export interface AnswerOption {
  id: string;
  text: string;
  tier: AnswerTier;
}

export interface TheoryQuestion {
  id: string;
  officialExamCode: string;
  topic: TopicId;
  scenarioType: ScenarioType;
  visualSignId?: string;
  visualDiagram?: ScenarioDiagramId;
  scenario: string;
  question: string;
  options: [AnswerOption, AnswerOption, AnswerOption, AnswerOption];
  instructorExplanation: string;
}

/** סטטיסטיקה של נושא אחד (למשל "חניה") */
export interface TopicStats {
  mastery: number; // 0..100
  mistakes: number; // טעויות "פעילות" — יורד כשעונים נכון
  answered: number;
  correct: number;
  history: number[]; // היסטוריית שליטה לגרף
}

/** כל ההתקדמות של התלמיד — נשמרת ב-localStorage */
export interface LearnerProgress {
  totalScore: number;
  totalAnswered: number;
  topics: Record<TopicId, TopicStats>;
  /** שאלות שנענו לא נכון וחוזרות אחרי 2 שאלות (חזרה מרווחת) */
  reviewQueue: { questionId: string; dueAt: number }[];
  recentIds: string[];
  wrongIds: string[];
  bookmarkedIds: string[];
  /** יומן יומי: כמה שאלות נענו וכמה נכון בכל יום (לגרף "התקדמות לאורך זמן") */
  daily?: DayStat[];
}

/** סיכום של יום אחד של תרגול */
export interface DayStat {
  /** YYYY-MM-DD לפי השעון המקומי */
  day: string;
  answered: number;
  correct: number;
}

/** שאלה שמוצגת עכשיו למשתמש */
export interface ActiveQuestion {
  question: TheoryQuestion;
  options: AnswerOption[]; // מעורבבות
  isReview: boolean; // האם זו חזרה על שאלה שטעינו בה
}

export interface AnswerResult {
  option: AnswerOption;
  points: number;
  masteryBefore: number;
  masteryAfter: number;
}

// ───────────────────────── 2. משחק ─────────────────────────

export type GameModeId = 'driving' | 'parking' | 'arena';
export type RouteKind = 'neighborhood' | 'city' | 'highway' | 'mountain';
export type WeatherKind = 'day' | 'sunset' | 'night' | 'rain' | 'fog';
export type TrafficDensity = 'light' | 'normal' | 'heavy';
export type CameraView = 'chase' | 'cockpit' | 'top';
export type ParkingKind = 'perpendicular' | 'parallel' | 'slope';
export type ArenaDrill = 'slalom' | 'moose' | 'wetBrake';
export type Gear = 'D' | 'R';
export type LightPhase = 'green' | 'yellow' | 'red' | 'redYellow';

/** הקלט של הנהג ברגע נתון — לא משנה אם הגיע ממקלדת, מגע או ג'ויסטיק */
export interface DriverInput {
  throttle: number; // 0..1
  brake: number; // 0..1
  steer: number; // -1 (שמאל) .. 1 (ימין)
  gear: Gear;
  leftSignal: boolean;
  rightSignal: boolean;
  /** אורות מצוקה (4 מהבהבים) */
  hazard: boolean;
}

/** הגדרות שהמשתמש בוחר בתפריט */
export interface GameSettings {
  mode: GameModeId;
  route: RouteKind;
  weather: WeatherKind;
  traffic: TrafficDensity;
  parking: ParkingKind;
  drill: ArenaDrill;
  vehicle: VehicleId;
  color: CarColorId;
  sound: boolean;
  /** איכות גרפיקה: אוטומטי (לפי המחשב), גבוהה, בינונית, נמוכה */
  graphics?: 'auto' | 'high' | 'medium' | 'low';
  /** בנהיגה חופשית: אירועי דרך (תקלות ומכשולים) מדי פעם. ברירת מחדל: מופעל */
  events?: 'off' | 'auto';
  /** איזו "נסיעה" זו: חופשית, משמרת בקריירה או טסט (לא נשמר בהגדרות) */
  session?: DriveSession;
}

// ───────────────────────── קריירה ─────────────────────────

/** סוגי עבודות: משלוח בעיר, הסעת נוסע (איסוף + הורדה), הובלה בין-עירונית */
export type JobKind = 'delivery' | 'passenger' | 'cargo';

export type DriveSession =
  | { kind: 'free' }
  | {
      kind: 'career';
      levelId: string;
      levelTitle: string;
      jobKinds: JobKind[];
      /** עבודות שכבר נספרו בשלב הזה לפני המשמרת */
      jobsBefore: number;
      jobsTarget: number;
      moneyBefore: number;
      /** דרגת קושי 1..5: מרחק העבודות, ועבודות דחופות מדרגה 2 */
      difficulty: number;
      /** רדיוס העבודות בבלוקים (השכונה קטנה, מרכז העיר גדול) */
      maxBlocks: number;
      /** שכונה שקטה (בלי הולכי רגל ומכוניות חונות) — לשלב הראשון */
      quiet?: boolean;
    }
  | { kind: 'test'; moneyBefore: number; /** אורך הטסט: קצר (~7 דק') או מלא (15–20 דק') */ examLength?: 'short' | 'full' };

/** שורה בדוח המשמרת */
export interface ShiftJob {
  titleHe: string;
  pay: number;
  tip: number;
  /** 3 = בלי עבירות, 2 = רק עבירות קלות, 1 = עבירה חמורה (לא נספרת לשלב) */
  stars: 1 | 2 | 3;
  /** עבירה חמורה בדרך: המשימה נכשלה — בלי שכר, בלי ניסיון, ולא נספרת לשלב */
  failed?: boolean;
  /** בונוס על עבודה דחופה שהגיעה בזמן (רק בנסיעה נקייה) */
  bonus?: number;
  /** נקודות ניסיון שהעבודה נתנה */
  xp?: number;
  /** משוב קצר: מה היה טוב (✓) ומה לא (✗) בעבודה הזו */
  notesHe?: string[];
}

export interface ShiftFine {
  kind: ViolationKind;
  textHe: string;
  amount: number;
  serious: boolean;
  /** למה החוק הזה קיים — "מה למדנו" */
  whyHe: string;
  /** טעות קלה ראשונה/שנייה מאותו סוג: משוב ותרגול, בלי קנס */
  warning?: boolean;
}

/** סיכום משמרת / טסט — מה שחוזר מהמשחק לקריירה */
export interface ShiftReport {
  session: DriveSession;
  jobs: ShiftJob[];
  fines: ShiftFine[];
  fuelCost: number;
  /** סך הכול (הכנסות פחות הוצאות) */
  net: number;
  /** כמה עבודות נספרות לשלב (2 כוכבים ומעלה) */
  countedJobs: number;
  distanceKm: number;
  test?: { passed: boolean; reasonHe: string; minorErrors: number; evaluation?: TestEvaluation };
}

// ───────────────────────── טסט נהיגה ─────────────────────────

/** מיומנות שהבוחן מעריך בטסט (ציון 0..100, null = לא נבדקה) */
export interface TestSkill {
  id: 'speed' | 'signals' | 'junctions' | 'control' | 'smooth' | 'distance' | 'instructions' | 'reaction';
  titleHe: string;
  icon: string;
  score: number | null;
  noteHe: string;
}

/** שורה ביומן הטסט */
export interface TestEvent {
  /** שניות מתחילת הטסט */
  t: number;
  kind: 'serious' | 'minor' | 'good' | 'info';
  textHe: string;
}

/** הדוח המסכם של הבוחן */
export interface TestEvaluation {
  passed: boolean;
  reasonHe: string;
  overall: number;
  skills: TestSkill[];
  events: TestEvent[];
  strengthsHe: string[];
  improveHe: string[];
  examinerSummaryHe: string;
  stats: { durationSec: number; distanceKm: number; avgKmh: number; turns: number; roundabouts: number; stops: number };
  /** שמונת שלבי הטסט ומה קרה בכל אחד */
  stages?: TestStageReport[];
  /** החלטות נכונות / שגיאות / אירועים מסוכנים — מכל הטסט */
  correctHe?: string[];
  errorsHe?: string[];
  dangerHe?: string[];
  /** "סימולציה לימודית, לא מבחן רשמי" */
  disclaimerHe?: string;
}

/** שלב אחד בדוח הטסט */
export interface TestStageReport {
  n: number;
  titleHe: string;
  icon: string;
  status: 'pending' | 'active' | 'passed' | 'failed' | 'skipped';
  good: string[];
  bad: string[];
  danger: string[];
  /** מה לתרגל (בשלב שנכשל) */
  adviceHe?: string;
}

/** מצב המשמרת שמוצג ב-HUD */
export interface ShiftInfo {
  kind: 'career' | 'test';
  titleHe: string;
  balance: number;
  net: number;
  jobsDone: number;
  jobsTarget: number;
  /** בטסט: כמה טעויות קלות מתוך כמה מותר */
  minorErrors?: number;
  maxMinor?: number;
  legsDone?: number;
  legsTotal?: number;
  /** בטסט: השלב הנוכחי ("שלב 3: נסיעה ברחוב חד-סטרי") */
  stageHe?: string;
}

export type VehicleId = 'hatchback' | 'sedan' | 'sport' | 'suv' | 'pickup' | 'van';
export type CarColorId = 'white' | 'black' | 'blue' | 'red' | 'silver' | 'green' | 'graphite' | 'sand' | 'teal' | 'burgundy' | 'midnight' | 'bronze';

// ───────────────────────── 3. תמונת מצב ל-HUD ─────────────────────────

export type ViolationKind = 'speeding' | 'redLight' | 'collision' | 'pedestrian' | 'noSignal' | 'solidLine' | 'offRoad' | 'cone' | 'wrongLane' | 'yield' | 'wrongWay' | 'shoulder' | 'fuel' | 'stopSign' | 'noEntry' | 'unsafePass' | 'closePass' | 'turnYield' | 'illegalStop' | 'emergencyReckless' | 'sirenMisuse' | 'emergencyYield' | 'followEmergency' | 'bannedTurn' | 'unsafeReaction' | 'unsafeMerge';

export interface Violation {
  id: number;
  kind: ViolationKind;
  textHe: string;
  penalty: number;
  /** בקריירה: כמה עלתה העבירה (0 = אזהרה בלבד, בלי קנס) */
  fine?: number;
}

export interface ParkingSensors {
  frontLeft: number;
  front: number;
  frontRight: number;
  rearLeft: number;
  rear: number;
  rearRight: number;
}

export interface ParkingStatus {
  kind: ParkingKind;
  alignedPercent: number; // 0..100
  distanceM: number;
  angleErrorDeg: number;
  curbCm: number | null; // רלוונטי רק לחניה במקביל ובשיפוע
  wheelsTurnedOk: boolean | null; // רלוונטי רק בשיפוע
  sensors: ParkingSensors;
  done: boolean;
}

export interface ArenaStatus {
  drill: ArenaDrill;
  phase: 'ready' | 'running' | 'passed' | 'failed';
  timeSec: number;
  conesHit: number;
  gatesPassed: number;
  gatesTotal: number;
  stoppingDistM: number | null;
  messageHe: string;
  bestHe: string | null;
}

/** הוראת ניווט אחת ("בעוד 120 מ' פנה ימינה") */
export interface NavInstruction {
  turn: 'straight' | 'right' | 'left' | 'uturn' | 'arrive' | 'station';
  roundabout: boolean;
  distanceM: number;
  textHe: string;
  /** באיזה נתיב להיות (או null) */
  laneHe: string | null;
}

/** המשימה הנוכחית — מה שמוצג בכרטיס הניווט */
export interface MissionInfo {
  /** מספר המשימה (1, 2, 3...) */
  number: number;
  icon: string;
  titleHe: string;
  detailHe: string;
  /** מטרים עד היעד */
  remainingM: number;
  next: NavInstruction | null;
  then: NavInstruction | null;
  /** הנהג סטה מהמסלול והמסלול חושב מחדש (בשניות האחרונות) */
  rerouted: boolean;
  /** כמה משימות הושלמו */
  completed: number;
  /** לא נרשמו עבירות מתחילת המשימה */
  clean: boolean;
  status: 'active' | 'arrived';
  /** השכר על העבודה ("₪85") או null */
  rewardHe: string | null;
  /** "משימה" / "עבודה" / "טסט נהיגה" */
  label: string;
  /** עבודה דחופה: שניות שנשארו (שלילי = איחור) ובונוס */
  urgent: { secondsLeft: number; bonusHe: string } | null;
}

/** נתונים לציור מפת הניווט (קואורדינטות עולם, במטרים) */
export interface NavMapData {
  /** קווים של כבישים: [x1, z1, x2, z2, ...] */
  roads: number[][];
  roadWidth: number;
  roundabouts: { x: number; z: number }[];
  lights: { x: number; z: number }[];
  stations: { x: number; z: number }[];
  /** צמתים עם תמרור "עצור" (בשכונה) */
  stops?: { x: number; z: number }[];
  /** חיצי חד-סטרי: מרכז הבלוק וכיוון הנסיעה המותר (0 = צפון, 1 = מזרח, 2 = דרום, 3 = מערב) */
  oneWays?: { x: number; z: number; dir: 0 | 1 | 2 | 3 }[];
  /** קטעים סגורים לעבודות: [x1, z1, x2, z2] */
  closed?: [number, number, number, number][];
  /** מכשולים בכביש (רכב חונה שבולט) */
  hazards?: { x: number; z: number }[];
  /** המסלול המתוכנן: [x1, z1, x2, z2, ...] */
  route: number[];
  dest: { x: number; z: number } | null;
  player: { x: number; z: number; yaw: number };
}

/** כל מה שה-HUD צריך — נשלח מהמשחק ל-React כ-10 פעמים בשנייה */
export interface GameSnapshot {
  speedKmh: number;
  speedLimitKmh: number;
  gear: Gear;
  rpm01: number; // 0..1 לצורך מחוג
  distanceKm: number;
  leftSignal: boolean;
  rightSignal: boolean;
  lightAhead: { phase: LightPhase; distanceM: number } | null;
  /** כיכר לפנינו (מרחק לקו "תן זכות קדימה") */
  roundaboutAhead: { distanceM: number } | null;
  hazard: boolean;
  /** דלק באחוזים (null = במצבים בלי דלק, כמו חניה) */
  fuelPercent: number | null;
  /** תחנת דלק לפנינו */
  stationAheadM: number | null;
  /** מתדלקים עכשיו */
  refueling: boolean;
  /** התראת חירום (תקלה ברכב, נגמר הדלק...) */
  alert: string | null;
  score: number;
  violations: Violation[];
  parking: ParkingStatus | null;
  arena: ArenaStatus | null;
  slopePercent: number;
  tip: string | null;
  /** משימה וניווט (רק בנהיגה) */
  mission: MissionInfo | null;
  map: NavMapData | null;
  /** משמרת בקריירה / טסט (null בנהיגה חופשית) */
  shift: ShiftInfo | null;
  /** בטסט: המשפטים האחרונים של הבוחן (id עולה — ה-UI מקריא כל משפט חדש פעם אחת) */
  examiner: { id: number; textHe: string }[] | null;
  /** משפטים להקראה בקול (בוחן / מוקד / ניווט) — id עולה, כל משפט מוקרא פעם אחת */
  voice: { id: number; textHe: string; urgent?: boolean }[] | null;
  /** שם הרחוב שהרכב נוסע בו (בעיר), ו"חד-סטרי" אם צריך */
  streetHe: { name: string; oneWay: boolean } | null;
  /** מפה קטנה: הרכב והמכוניות סביבו (במטרים, יחסית לרכב) */
  radar: { x: number; z: number; kind: 'car' | 'pedestrian' | 'cone' }[];
  /** שלב הבונוס: רכב ביטחון / נהג פרטי (null = לא בשלב הבונוס) */
  emergency: EmergencyStatus | null;
  /** אירוע דרך פעיל (תקלה ברכב / משהו בדרך) */
  event: EventStatus | null;
  /** הסיכום של אירוע הדרך האחרון (seq עולה — ה-UI מציג כל סיכום פעם אחת) */
  eventDebrief: EventDebrief | null;
  /** בנהיגה חופשית: האם אפשר להפעיל אירוע בכפתור ⚡ */
  eventsOn: boolean;
}

/** מצב החירום ל-HUD */
export interface EmergencyStatus {
  /** call = בדרך לקריאה ברכב ביטחון · return = חוזרים לתחנה · private = נהג פרטי */
  role: 'call' | 'return' | 'private';
  siren: boolean;
  /** יש עכשיו פטור (קריאה + סירנה + אורות) */
  exempt: boolean;
  /** 6.2: האמבולנס — כמה מטרים ממנו, ואם הוא מאחור */
  ambulance: { distanceM: number; behind: boolean } | null;
}

/** שחזור קצר של אירוע (לעצירת בטיחות): מצב הרכב והסביבה כל רבע שנייה */
export interface ReplayFrame {
  t: number;
  x: number;
  z: number;
  yaw: number;
  /** קמ"ש */
  kmh: number;
  actors: { x: number; z: number; kind: 'car' | 'pedestrian' }[];
}

export interface SafetyReplay {
  frames: ReplayFrame[];
  /** מקום האירוע */
  at: { x: number; z: number };
  /** מה לחפש בשחזור (מהתסריט) */
  lookHe?: string;
}
