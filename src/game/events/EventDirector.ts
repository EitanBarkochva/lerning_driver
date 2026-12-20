import { EVENT_DEFS, eventsFor, type DashLight, type DrivingEventId } from './EventCatalog';
import type { RouteKind } from '../../types';

/**
 * EventDirector — "הבמאי" של אירועי הדרך.
 *
 *   1. בוחר אירוע לפי השלב והנושא (בקריירה), או אקראית (בנהיגה חופשית), או לפי בקשה (כפתור ⚡)
 *   2. מחכה לתנאי ההפעלה (מהירות, לא בצומת, אמצע בלוק...) ומפעיל
 *   3. "שופט" כל פריים: מה הנהג עשה — עצר? איפה? אותת? בלם חזק? שמר רווח?
 *   4. בסוף: משוב (✓/✗), נקודות, ותגובה בטוחה להשוואה
 *
 * לא תלוי ב-three.js: את העולם (רכב תקוע, הולך רגל...) מפעיל EventWorld,
 * ואת מה שקורה ברכב מקבלים ב-EventFrame. כך אפשר לבדוק אותו בבדיקות יחידה.
 */

/** מה המנוע יודע על הנהג ברגע נתון */
export interface EventFrame {
  dt: number;
  kmh: number;
  /** בלימה (מ/ש², חיובי = מאטים) */
  decel: number;
  odometer: number;
  stopped: boolean;
  hazard: boolean;
  signal: 'left' | 'right' | null;
  /** מקום בטוח לעצירה: שוליים, או צמוד למדרכה רחוק מצומת */
  safeSpot: boolean;
  inJunction: boolean;
  /** מונים מצטברים של עבירות (משווים להתחלת האירוע) */
  collisions: number;
  pedHits: number;
}

/** מה העולם מחזיר על האובייקט של האירוע */
export interface EventProbe {
  /** מרחק פגוש-לפגוש מהאובייקט (חיובי = לפנינו; null = לא רלוונטי) */
  gap: number | null;
  /** מרווח צד כשעוברים לידו (מ') */
  sideGap: number | null;
  /** עברנו אותו */
  passed: boolean;
  /** האובייקט סיים / נעלם — האירוע נגמר */
  gone: boolean;
  /** מהירות האובייקט (מ/ש) */
  speed: number;
  /** דגלים לפי אירוע (למשל: braking, pedOut, fined, harsh, worksFast...) */
  flags: Record<string, boolean>;
}

export interface EventWorld {
  /** מנסה להציב את האירוע עכשיו (false = התנאים לא מתאימים כרגע) */
  spawn(id: DrivingEventId): boolean;
  probe(id: DrivingEventId): EventProbe;
  cleanup(id: DrivingEventId): void;
  /** יש בעולם תסריט אחר פעיל (אז לא מפעילים אירוע) */
  busy(): boolean;
}

export interface EventHooks {
  note(textHe: string, good: boolean): void;
  report(textHe: string): void;
  reward(points: number, textHe: string): void;
  say(textHe: string, urgent?: boolean): void;
  tip(textHe: string, seconds: number): void;
}

export interface EventStatus {
  id: DrivingEventId;
  icon: string;
  titleHe: string;
  alertHe: string;
  hintHe: string | null;
  dash: DashLight | null;
  /** שורה מתעדכנת: "נסעת 120 מ' מאז שנדלקה הנורה" */
  progressHe: string | null;
  /** מד חום (0..1) בהתחממות */
  temp: number | null;
}

export interface EventDebrief {
  /** מזהה ייחודי (כדי שה-UI יציג כל סיכום פעם אחת) */
  seq: number;
  id: DrivingEventId;
  icon: string;
  titleHe: string;
  success: boolean;
  notesHe: string[];
  feedbackHe: string;
  safeHe: string[];
}

/** השפעה על הנהיגה (מופעלת לפני הפיזיקה) */
export interface EventEffects {
  capKmh: number | null;
  steerPull: number;
  brakeFactor: number;
}

export type EventMode = 'off' | 'auto' | 'career';

/** תקלות ברכב: עד כמה מטרים "סביר" להמשיך לנסוע עד עצירה בטוחה */
const VEHICLE_LIMIT_M: Partial<Record<DrivingEventId, number>> = { oilLight: 450, overheat: 650, flatTire: 450, brakeWarning: 650 };
/** מהירות מינימלית להפעלה */
const MIN_KMH: Record<DrivingEventId, number> = {
  oilLight: 25, overheat: 30, flatTire: 30, brakeWarning: 30,
  stuckCar: 20, roadBlocked: 10, emergencyVehicle: 12, hiddenPedestrian: 20, suddenTraffic: 25,
};
const HARSH = 6.5;
/** אירועים שמגיעים בהפתעה (בלי הודעה מראש ובלי רמז) */
const SURPRISE: DrivingEventId[] = ['suddenTraffic', 'hiddenPedestrian'];
const HINT_AFTER = 7;
const RESOLVE_HOLD = 3;

interface Active {
  id: DrivingEventId;
  t: number;
  startOdo: number;
  startCollisions: number;
  startPedHits: number;
  notes: { textHe: string; good: boolean }[];
  hint: boolean;
  /** רשומות לפי אירוע */
  s: Record<string, number>;
  f: Record<string, boolean>;
}

export class EventDirector {
  mode: EventMode = 'off';
  private pool: DrivingEventId[] = [];
  private cursor = 0;
  private armed: { id: DrivingEventId; at: number; until: number; forced: boolean } | null = null;
  private active: Active | null = null;
  private clock = 0;
  private nextAuto = 0;
  private seq = 0;
  debrief: EventDebrief | null = null;
  /** היסטוריה (לדוח) */
  readonly history: { id: DrivingEventId; success: boolean }[] = [];

  constructor(
    private world: EventWorld,
    private hooks: EventHooks,
    private random: () => number = Math.random,
  ) {}

  /** קובע מאיזה מאגר בוחרים: לפי מסלול ושלב (בקריירה) */
  configure(mode: EventMode, route: RouteKind, levelId: string | null): void {
    this.mode = mode;
    this.pool = mode === 'off' ? [] : eventsFor(route, mode === 'career' ? levelId : null);
    this.cursor = Math.floor(this.random() * Math.max(1, this.pool.length));
    this.armed = null;
    this.endActive(null);
    this.debrief = null;
    this.nextAuto = this.clock + 45 + this.random() * 30;
  }

  get available(): DrivingEventId[] {
    return this.pool;
  }

  get current(): DrivingEventId | null {
    return this.active?.id ?? null;
  }

  /** האם יש תקלה ברכב (מותר לנסוע בשוליים כדי לעצור, וכו') */
  get vehicleEmergency(): boolean {
    return !!this.active && EVENT_DEFS[this.active.id].kind === 'vehicle';
  }

  /** משימה חדשה בקריירה: אירוע אחד (בסיכוי 75%) מהמאגר של השלב, לפי התור */
  onMission(): void {
    if (this.mode !== 'career' || !this.pool.length || this.active || this.armed) return;
    if (this.random() > 0.75) return;
    const id = this.pool[this.cursor++ % this.pool.length];
    this.arm(id, 8 + this.random() * 14, false);
  }

  /** הפעלה לפי בקשה (כפתור ⚡ / מסך האירועים). בלי id — הבא בתור */
  request(id?: DrivingEventId): DrivingEventId | null {
    if (this.active) return null;
    const pick = id ?? this.pool[this.cursor++ % Math.max(1, this.pool.length)];
    if (!pick) return null;
    this.arm(pick, 0, true);
    return pick;
  }

  private arm(id: DrivingEventId, delay: number, forced: boolean): void {
    this.armed = { id, at: this.clock + delay, until: this.clock + delay + (forced ? 40 : 25), forced };
  }

  get pending(): DrivingEventId | null {
    return this.armed?.id ?? null;
  }

  update(f: EventFrame): void {
    this.clock += f.dt;
    if (this.mode === 'auto' && !this.active && !this.armed && this.pool.length && this.clock > this.nextAuto) {
      this.arm(this.pool[Math.floor(this.random() * this.pool.length)], 0, false);
      this.nextAuto = this.clock + 80 + this.random() * 50;
    }
    if (this.armed && !this.active) this.tryStart(f);
    if (this.active) this.judge(f);
  }

  private tryStart(f: EventFrame): void {
    const a = this.armed!;
    if (this.clock < a.at) return;
    if (this.clock > a.until) {
      if (a.forced) this.hooks.tip(`⚡ "${EVENT_DEFS[a.id].titleHe}" לא הופעל — צריך לנסוע (${MIN_KMH[a.id]}+ קמ״ש) ברחוב מתאים`, 4);
      this.armed = null;
      return;
    }
    if (f.kmh < MIN_KMH[a.id] || f.inJunction || this.world.busy()) return;
    if (!this.world.spawn(a.id)) return;
    this.armed = null;
    const def = EVENT_DEFS[a.id];
    const surprise = SURPRISE.includes(a.id);
    this.active = { id: a.id, t: 0, startOdo: f.odometer, startCollisions: f.collisions, startPedHits: f.pedHits, notes: [], hint: false, s: {}, f: { progressing: surprise } };
    // אירועי "הפתעה" לא מוכרזים מראש — ההתראה מגיעה כשזה קורה.
    // בחסימה — ההודעה בקול יוצאת כשהניווט "מגלה" את העבודות
    if (surprise || a.id === 'roadBlocked') return;
    this.hooks.say(def.alertHe, def.kind === 'vehicle' || a.id === 'emergencyVehicle');
    this.hooks.tip(`${def.icon} ${def.alertHe}`, 5);
  }

  // ───────── שיפוט ─────────

  private note(textHe: string, good: boolean): void {
    const a = this.active!;
    if (a.notes.some((n) => n.textHe === textHe)) return;
    a.notes.push({ textHe, good });
  }

  private once(key: string): boolean {
    const a = this.active!;
    if (a.f[key]) return false;
    a.f[key] = true;
    return true;
  }

  private judge(f: EventFrame): void {
    const a = this.active!;
    a.t += f.dt;
    const def = EVENT_DEFS[a.id];
    // התנגשות / פגיעה בהולך רגל בזמן האירוע
    if (f.collisions > a.startCollisions && this.once('crash')) this.note('הייתה התנגשות במהלך האירוע', false);
    if (f.pedHits > a.startPedHits && this.once('ped')) this.note('פגעת בהולך רגל', false);
    if (def.kind === 'vehicle') this.judgeVehicle(f, a);
    else this.judgeRoad(f, a);
    if (this.active && !a.hint && a.t > HINT_AFTER && !a.f.progressing) {
      a.hint = true;
      this.hooks.tip(`💡 ${def.hintHe}`, 5);
    }
  }

  /** תקלות ברכב: עוצרים במקום בטוח, עם מהבהבים, לפני שנוסעים "יותר מדי" */
  private judgeVehicle(f: EventFrame, a: Active): void {
    const id = a.id;
    const driven = f.odometer - a.startOdo;
    const limit = VEHICLE_LIMIT_M[id] ?? 500;
    // בלימת פתע (בשניות הראשונות — תגובה בבהלה)
    if (f.decel > HARSH && f.kmh > 15 && this.once('harsh')) {
      this.note(id === 'flatTire' ? 'בלמת חזק עם פנצ׳ר — זה הרגע שבו מאבדים שליטה' : 'בלמת בפתאומיות — מי שמאחוריך עלול להתנגש בך', false);
    }
    if (f.signal === 'right') a.f.signalRight = true;
    // התחממות: החום עולה עם המהירות; האטה מצננת
    if (id === 'overheat') {
      const temp = (a.s.temp ?? 0.55) + f.dt * (f.kmh > 60 ? 0.02 : f.kmh > 35 ? 0.008 : f.stopped ? -0.01 : 0.002);
      a.s.temp = Math.max(0.5, Math.min(1, temp));
      if (a.s.temp >= 1 && this.once('boiled')) {
        this.note('המנוע הגיע לחום מקסימלי — נסעת מהר מדי בזמן ההתחממות', false);
        this.hooks.tip('🔥 המנוע רותח! עצור עכשיו', 4);
      }
    }
    // הורדת מהירות בשניות הראשונות
    const slowTo = id === 'brakeWarning' ? 40 : id === 'overheat' ? 60 : null;
    if (slowTo !== null && !a.f.slowed && f.kmh <= slowTo) {
      a.f.slowed = true;
      a.f.progressing = true;
      if (a.t <= 15) this.note(id === 'brakeWarning' ? 'הורדת מהירות מיד — בלמים חלשים צריכים מרחק' : 'הורדת מהגז והקטנת את העומס על המנוע', true);
    }
    if (slowTo !== null && !a.f.slowed && a.t > 15 && this.once('notSlowed')) {
      this.note(id === 'brakeWarning' ? 'המשכת מהר עם בלמים חלשים' : 'המשכת מהר כשהמנוע מתחמם', false);
    }
    if (f.kmh < 20) a.f.progressing = true;
    // נסעת יותר מדי
    if (driven > limit && this.once('tooFar')) {
      const msg = {
        oilLight: 'המשכת לנסוע עם נורת שמן אדומה — במציאות המנוע היה נהרס',
        overheat: 'המשכת לנסוע עם מנוע מתחמם — במציאות המנוע היה "נתפס"',
        flatTire: 'נסעת יותר מדי על גלגל מפונצ׳ר — הצמיג והחישוק נהרסו',
        brakeWarning: 'המשכת את הנסיעה עם תקלה בבלמים',
      }[id as 'oilLight' | 'overheat' | 'flatTire' | 'brakeWarning'];
      this.note(msg, false);
      this.hooks.report(msg);
      this.hooks.tip(`⛔ ${msg}. עצור במקום בטוח!`, 4);
    }
    // עצירה
    if (f.stopped) {
      a.s.stop = (a.s.stop ?? 0) + f.dt;
      if (!f.safeSpot) {
        if (a.s.stop > 3 && this.once('laneStop')) {
          this.note('עצרת בנתיב הנסיעה — עוצרים בשוליים או צמוד למדרכה', false);
          this.hooks.tip('אל תישאר בנתיב! המשך לאט עד מקום בטוח בצד', 4);
        }
        return;
      }
      if (!f.hazard) {
        if (a.s.stop > 2 && this.once('hazTip')) this.hooks.tip('הדלק אורות מצוקה (X) כדי שיראו אותך', 4);
        if (a.s.stop > 7 && this.once('noHazard')) this.note('עצרת בלי להדליק אורות מצוקה', false);
        a.s.hold = 0;
        return;
      }
      a.s.hold = (a.s.hold ?? 0) + f.dt;
      if (a.s.hold < RESOLVE_HOLD) return;
      // נפתר!
      if (a.f.signalRight) this.note('איתתת ימינה לפני שעצרת בצד', true);
      else this.note('עצרת בצד בלי לאתת ימינה', false);
      this.note(driven <= limit ? `עצרת במקום בטוח אחרי ${Math.round(driven)} מ'` : 'בסוף עצרת במקום בטוח', driven <= limit);
      this.note('הדלקת אורות מצוקה', true);
      this.finish(null);
      return;
    }
    a.s.stop = 0;
    a.s.hold = 0;
    if (a.t > 150) this.finish(false, 'לא עצרת בזמן — האירוע הסתיים');
  }

  /** אירועים בדרך: לפי מה שהעולם מדווח על האובייקט */
  private judgeRoad(f: EventFrame, a: Active): void {
    const pr = this.world.probe(a.id);
    const id = a.id;
    if (f.signal === 'left') a.s.leftAt = a.t;
    if (f.signal === 'right') a.s.rightAt = a.t;
    if (id === 'stuckCar') {
      const g = pr.gap;
      if (g !== null && g < 25 && g > 0) a.s.approach = Math.max(a.s.approach ?? 0, f.kmh);
      if (g !== null && g < 60) a.f.progressing = f.kmh < 30 || a.f.progressing;
      if (pr.sideGap !== null) a.s.side = Math.min(a.s.side ?? 99, pr.sideGap);
      if (g !== null && g < 10 && g > -2 && pr.sideGap !== null && a.s.leftAt !== undefined && a.t - a.s.leftAt < 6) a.f.signaled = true;
      if (pr.passed || pr.gone) {
        if (pr.passed) {
          this.note((a.s.approach ?? 0) <= 30 ? 'התקרבת לרכב התקוע לאט' : `התקרבת לרכב התקוע ב-${Math.round(a.s.approach ?? 0)} קמ״ש — מהר מדי`, (a.s.approach ?? 0) <= 30);
          this.note(a.f.signaled ? 'איתתת שמאלה לפני העקיפה' : 'עקפת בלי לאתת שמאלה', !!a.f.signaled);
          const side = a.s.side ?? 99;
          this.note(side >= 1 ? 'שמרת מרווח צד בטוח מהרכב התקוע' : `עקפת צמוד לרכב התקוע (${side.toFixed(1)} מ')`, side >= 1);
        } else {
          this.note('חיכית בסבלנות עד שהרכב פונה', true);
        }
        this.finish(null);
      }
      return;
    }
    if (id === 'hiddenPedestrian') {
      const g = pr.gap;
      if (g !== null && g <= 40 && g > 0 && a.s.near === undefined) a.s.near = f.kmh;
      if (g !== null && g <= 40 && f.kmh <= 32) a.f.progressing = true;
      if (pr.flags.pedOut && a.s.outKmh === undefined) {
        a.s.outKmh = f.kmh;
        this.hooks.say('הולך רגל!', true);
      }
      if (pr.flags.pedOut && f.stopped) a.f.yielded = true;
      if (pr.gone || pr.passed) {
        const near = a.s.near ?? f.kmh;
        this.note(near <= 32 ? `האטת ליד הרכב שמסתיר (${Math.round(near)} קמ״ש)` : `עברת ליד רכב שמסתיר ב-${Math.round(near)} קמ״ש — מהר מדי`, near <= 32);
        if (a.f.yielded && !a.f.ped) this.note('עצרת ונתת להולך הרגל לעבור', true);
        else if (!a.f.ped && pr.flags.pedOut) this.note('הולך הרגל עבר בשלום', true);
        this.finish(null);
      }
      return;
    }
    if (id === 'suddenTraffic') {
      const g = pr.gap;
      if (!pr.flags.braking && g !== null && f.kmh > 15) {
        const gapSec = g / (f.kmh / 3.6);
        a.s.sum = (a.s.sum ?? 0) + gapSec * f.dt;
        a.s.w = (a.s.w ?? 0) + f.dt;
      }
      if (pr.flags.braking && a.s.brakeAt === undefined) {
        a.s.brakeAt = a.t;
        this.hooks.say('הרכב שלפניך בולם!', true);
        this.hooks.tip(`${EVENT_DEFS.suddenTraffic.icon} ${EVENT_DEFS.suddenTraffic.alertHe}`, 3);
      }
      if (pr.flags.braking && g !== null) a.s.minGap = Math.min(a.s.minGap ?? 99, g);
      if (f.signal === null && pr.flags.swerved && this.once('swerve')) this.note('סטית לנתיב השני בלי לאתת ובלי לבדוק', false);
      if (pr.gone) {
        const avg = a.s.w ? a.s.sum / a.s.w : 3;
        this.note(avg >= 2 ? `שמרת רווח של ${avg.toFixed(1)} שניות` : `שמרת רווח של ${avg.toFixed(1)} שניות בלבד — צריך לפחות 2`, avg >= 2);
        if (!a.f.crash && a.s.brakeAt !== undefined) this.note('עצרת בזמן כשהרכב שלפניך בלם', true);
        this.finish(null);
      }
      return;
    }
    if (id === 'emergencyVehicle') {
      if (pr.gone) {
        if (pr.flags.fined) this.note('לא פינית דרך לאמבולנס', false);
        else if (pr.flags.passed) this.note('פינית דרך לאמבולנס', true);
        if (pr.flags.harsh) this.note('בלמת בפתאומיות מול האמבולנס', false);
        if (pr.flags.follow) this.note('נסעת צמוד אחרי האמבולנס', false);
        this.finish(null);
      }
      return;
    }
    if (id === 'roadBlocked') {
      if (pr.flags.worksFast && this.once('fast')) this.note('נסעת מהר מ-20 קמ״ש ליד העבודות', false);
      if (pr.flags.entered && this.once('entered')) this.note('נכנסת לרחוב החסום', false);
      if (pr.gone) {
        if (!a.f.fast && !a.f.entered && !a.f.crash) this.note('נסעת במעקף, לאט ליד העבודות', true);
        this.finish(null);
      }
    }
  }

  /** success = null → לפי ההערות (אין ✗ = הצלחה) */
  private finish(success: boolean | null, extraHe?: string): void {
    const a = this.active!;
    if (extraHe) a.notes.push({ textHe: extraHe, good: false });
    const ok = success ?? !a.notes.some((n) => !n.good);
    const def = EVENT_DEFS[a.id];
    for (const n of a.notes) this.hooks.note(`${def.icon} ${n.textHe}`, n.good);
    if (ok) this.hooks.reward(40, `${def.icon} ${def.titleHe}: תגובה בטוחה! +40`);
    this.debrief = {
      seq: ++this.seq,
      id: a.id,
      icon: def.icon,
      titleHe: def.titleHe,
      success: ok,
      notesHe: a.notes.map((n) => `${n.good ? '✓' : '✗'} ${n.textHe}`),
      feedbackHe: ok ? def.feedback.goodHe : def.feedback.badHe,
      safeHe: def.safeHe,
    };
    this.history.push({ id: a.id, success: ok });
    this.endActive(a.id);
  }

  private endActive(id: DrivingEventId | null): void {
    const cur = this.active?.id ?? id;
    this.active = null;
    if (cur) this.world.cleanup(cur);
  }

  /** המשימה נגמרה / הנסיעה נעצרה: אירוע בדרך שלא הסתיים — מבטלים בלי שיפוט */
  abortRoad(): void {
    if (this.active && EVENT_DEFS[this.active.id].kind === 'road') this.endActive(null);
    if (this.armed && EVENT_DEFS[this.armed.id].kind === 'road' && !this.armed.forced) this.armed = null;
  }

  effects(): EventEffects {
    const a = this.active;
    const none: EventEffects = { capKmh: null, steerPull: 0, brakeFactor: 1 };
    if (!a) return none;
    switch (a.id) {
      case 'flatTire':
        return { capKmh: a.f.tooFar ? 25 : 60, steerPull: 0.07, brakeFactor: 1 };
      case 'overheat':
        return { capKmh: (a.s.temp ?? 0) >= 1 ? 20 : null, steerPull: 0, brakeFactor: 1 };
      case 'oilLight':
        return { capKmh: a.f.tooFar ? 25 : null, steerPull: 0, brakeFactor: 1 };
      case 'brakeWarning':
        return { capKmh: a.f.tooFar ? 30 : null, steerPull: 0, brakeFactor: 0.45 };
      default:
        return none;
    }
  }

  status(odometer: number): EventStatus | null {
    const a = this.active;
    if (!a) return null;
    const def = EVENT_DEFS[a.id];
    const driven = Math.round(odometer - a.startOdo);
    return {
      id: a.id,
      icon: def.icon,
      titleHe: def.titleHe,
      alertHe: def.alertHe,
      hintHe: a.hint ? def.hintHe : null,
      dash: def.dash ?? null,
      progressHe: def.kind === 'vehicle' ? `${driven} מ' מאז תחילת התקלה` : null,
      temp: a.id === 'overheat' ? (a.s.temp ?? 0.55) : null,
    };
  }
}
