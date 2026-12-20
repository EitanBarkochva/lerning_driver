import type { RouteKind } from '../../types';

/**
 * EventCatalog — "ספר האירועים": כל האירועים שהמשחק יכול להפעיל בזמן נהיגה.
 *
 * לכל אירוע מוגדרים:
 *   • תנאי הפעלה (triggerHe) — מתי ואיפה הוא יכול לקרות
 *   • פעולות אפשריות (actionsHe) — מה נהג יכול לעשות (בטוח ולא בטוח)
 *   • תגובה בטוחה (safeHe) — הצעדים הנכונים, לפי הסדר
 *   • שגיאות נפוצות (mistakesHe)
 *   • משוב (feedback) — מה אומרים לנהג בסוף, כשהגיב נכון / לא נכון
 *
 * הקובץ הוא נתונים בלבד (בלי three.js) — משמש את המנוע (EventDirector),
 * את מסך "אירועי דרך" ואת הבדיקות.
 */

export type DrivingEventId =
  | 'oilLight'
  | 'overheat'
  | 'flatTire'
  | 'brakeWarning'
  | 'stuckCar'
  | 'roadBlocked'
  | 'emergencyVehicle'
  | 'hiddenPedestrian'
  | 'suddenTraffic';

/** נושא לימוד */
export type EventTopic = 'vehicle' | 'obstacles' | 'roadUsers';

/** נורה בלוח המחוונים */
export type DashLight = 'oil' | 'temp' | 'brake' | 'tire';

export interface EventAction {
  textHe: string;
  safe: boolean;
}

export interface DrivingEventDef {
  id: DrivingEventId;
  icon: string;
  titleHe: string;
  topic: EventTopic;
  /** תקלה ברכב (נורה + השפעה על הנהיגה) או אירוע בדרך (משהו בעולם) */
  kind: 'vehicle' | 'road';
  /** באילו מסלולים האירוע אפשרי */
  routes: RouteKind[];
  dash?: DashLight;
  /** מה הנהג רואה / שומע כשהאירוע מתחיל (בלי לגלות את התשובה) */
  alertHe: string;
  /** רמז שמופיע אם הנהג לא מגיב נכון אחרי כמה שניות */
  hintHe: string;
  triggerHe: string[];
  actionsHe: EventAction[];
  safeHe: string[];
  mistakesHe: string[];
  feedback: { goodHe: string; badHe: string };
}

export const TOPICS: Record<EventTopic, { titleHe: string; icon: string }> = {
  vehicle: { titleHe: 'תקלות ברכב', icon: '🔧' },
  obstacles: { titleHe: 'מכשולים בדרך', icon: '🚧' },
  roadUsers: { titleHe: 'משתמשי דרך אחרים', icon: '🚸' },
};

const CITY: RouteKind[] = ['neighborhood', 'city'];
const ALL: RouteKind[] = ['neighborhood', 'city', 'highway', 'mountain'];

export const EVENT_DEFS: Record<DrivingEventId, DrivingEventDef> = {
  oilLight: {
    id: 'oilLight',
    icon: '🛢️',
    titleHe: 'נורת שמן אדומה',
    topic: 'vehicle',
    kind: 'vehicle',
    routes: ALL,
    dash: 'oil',
    alertHe: 'נורת לחץ שמן אדומה נדלקה בלוח המחוונים!',
    hintHe: 'נורה אדומה = עוצרים. מצא מקום בטוח בצד, הדלק מהבהבים ועצור',
    triggerHe: ['בנסיעה, במהירות של 25 קמ״ש ומעלה', 'לא בתוך צומת', 'בכל סוגי הדרכים'],
    actionsHe: [
      { textHe: 'להאט בהדרגה, לאותת ולעצור בשוליים או צמוד למדרכה', safe: true },
      { textHe: 'להדליק אורות מצוקה ולכבות את המנוע', safe: true },
      { textHe: 'להמשיך עד היעד ו"לבדוק אחר כך"', safe: false },
      { textHe: 'לבלום חזק ולעצור מיד בנתיב', safe: false },
    ],
    safeHe: [
      'נורה אדומה = תקלה שמחייבת עצירה. לא ממשיכים לנסוע',
      'מאטים בהדרגה, מאותתים ימינה ועוצרים במקום בטוח: שוליים, או צמוד למדרכה הרחק מצומת',
      'מדליקים אורות מצוקה ומכבים את המנוע',
      'בודקים את מפלס השמן כשהמנוע קר, או מזמינים גרר',
    ],
    mistakesHe: ['ממשיכים לנסוע עם הנורה דולקת — המנוע עלול להיהרס תוך דקות', 'עוצרים בנתיב הנסיעה', 'בלימת פתע', 'עוצרים בלי אורות מצוקה'],
    feedback: {
      goodHe: 'עצרת מהר ובמקום בטוח — בדיוק מה שנורה אדומה דורשת.',
      badHe: 'נורה אדומה היא לא "תזכורת": עוצרים במקום בטוח הקרוב, ולא ממשיכים לנסוע.',
    },
  },

  overheat: {
    id: 'overheat',
    icon: '🌡️',
    titleHe: 'התחממות מנוע',
    topic: 'vehicle',
    kind: 'vehicle',
    routes: ALL,
    dash: 'temp',
    alertHe: 'מד החום עולה לאזור האדום — המנוע מתחמם!',
    hintHe: 'הורד מהגז, האט ועצור במקום בטוח לקירור (עם מהבהבים)',
    triggerHe: ['בנסיעה מהירה או בעלייה (בדרך הררית — לרוב בעליות)', 'במהירות של 30 קמ״ש ומעלה', 'לא בתוך צומת'],
    actionsHe: [
      { textHe: 'להוריד מהגז ולהאט — פחות עומס על המנוע', safe: true },
      { textHe: 'לעצור במקום בטוח, להדליק מהבהבים ולכבות מנוע', safe: true },
      { textHe: 'להמשיך באותה מהירות "עד שיתקרר"', safe: false },
      { textHe: 'לפתוח מיד את מכסה הרדיאטור', safe: false },
    ],
    safeHe: [
      'מורידים מהגז ומאטים מיד',
      'עוצרים במקום בטוח (שוליים / צמוד למדרכה), מדליקים מהבהבים',
      'מכבים את המנוע ומחכים שיתקרר',
      'לא פותחים את מכסה הרדיאטור כשהמנוע חם — נוזל רותח פורץ החוצה',
    ],
    mistakesHe: ['ממשיכים לנסוע מהר — המנוע "נתפס"', 'עוצרים בנתיב', 'פותחים מכסה רדיאטור חם'],
    feedback: {
      goodHe: 'הורדת עומס ועצרת לקירור במקום בטוח — שמרת על המנוע ועל עצמך.',
      badHe: 'כשמד החום עולה: מאטים, עוצרים בצד ומכבים מנוע. כל דקה של נסיעה מהירה מחמירה את הנזק.',
    },
  },

  flatTire: {
    id: 'flatTire',
    icon: '🛞',
    titleHe: 'פנצ׳ר',
    topic: 'vehicle',
    kind: 'vehicle',
    routes: ALL,
    dash: 'tire',
    alertHe: 'בום! פנצ׳ר בגלגל — הרכב מושך הצידה!',
    hintHe: 'אחוז בהגה, בלי בלימה חזקה. האט בהדרגה, אותת ימינה ועצור בצד',
    triggerHe: ['בנסיעה, במהירות של 30 קמ״ש ומעלה', 'לא בתוך צומת ולא בפנייה', 'בכל סוגי הדרכים'],
    actionsHe: [
      { textHe: 'לאחוז חזק בהגה ולשמור על נתיב', safe: true },
      { textHe: 'להוריד רגל מהגז ולהאט בהדרגה', safe: true },
      { textHe: 'לבלום חזק מיד', safe: false },
      { textHe: 'להמשיך לנסוע על הגלגל המפונצ׳ר', safe: false },
    ],
    safeHe: [
      'אוחזים בהגה בשתי ידיים ושומרים על קו ישר',
      'לא בולמים חזק — מורידים מהגז ומאטים בהדרגה',
      'מאותתים ימינה ועוברים לשוליים / לצד הכביש',
      'עוצרים, מדליקים מהבהבים; מחוץ לרכב — אפוד זוהר ומשולש אזהרה',
    ],
    mistakesHe: ['בלימה חזקה — איבוד שליטה', 'סטייה חדה של ההגה', 'נסיעה ארוכה על הגלגל — הורס צמיג וחישוק', 'עצירה בנתיב'],
    feedback: {
      goodHe: 'שמרת על שליטה, האטת בעדינות ועצרת בצד — תגובה מושלמת לפנצ׳ר.',
      badHe: 'בפנצ׳ר: הגה יציב, בלי בלימה חזקה, האטה הדרגתית ועצירה בצד.',
    },
  },

  brakeWarning: {
    id: 'brakeWarning',
    icon: '⚠️',
    titleHe: 'נורת תקלה בבלמים',
    topic: 'vehicle',
    kind: 'vehicle',
    routes: ALL,
    dash: 'brake',
    alertHe: 'נורת הבלמים האדומה דולקת — הדוושה מרגישה "רכה"!',
    hintHe: 'הבלמים חלשים: הורד מהגז מוקדם, הגדל רווח, ועצור בזהירות במקום בטוח',
    triggerHe: ['בנסיעה, במהירות של 30 קמ״ש ומעלה', 'לא בתוך צומת', 'בדרך הררית — לרוב בירידות'],
    actionsHe: [
      { textHe: 'להוריד מהגז מוקדם ולהיעזר בבלימת מנוע', safe: true },
      { textHe: 'להגדיל מאוד את הרווח מהרכב שלפנים', safe: true },
      { textHe: 'לעצור במקום בטוח ולהזמין גרר', safe: true },
      { textHe: 'להמשיך כרגיל ולבלום "חזק יותר"', safe: false },
    ],
    safeHe: [
      'מורידים מהגז מיד — המהירות יורדת גם בלי בלמים (בלימת מנוע)',
      'מגדילים רווח ומתכננים עצירות מוקדם מאוד',
      'לוחצים על הבלם בהדרגה ובחוזקה, אם צריך כמה פעמים',
      'עוצרים במקום בטוח, מהבהבים — ולא ממשיכים לנסוע',
    ],
    mistakesHe: ['ממשיכים לנסוע במהירות רגילה', 'נצמדים לרכב שלפנים', 'מגיעים לצומת מהר מדי', 'ממשיכים את הנסיעה אחרי העצירה'],
    feedback: {
      goodHe: 'האטת מוקדם, שמרת מרחק ועצרת בבטחה — בלי לסמוך על בלמים חלשים.',
      badHe: 'עם בלמים חלשים מרחק הבלימה ארוך פי 2: מאטים מוקדם, שומרים רווח ועוצרים.',
    },
  },

  stuckCar: {
    id: 'stuckCar',
    icon: '🚗',
    titleHe: 'רכב תקוע',
    topic: 'obstacles',
    kind: 'road',
    routes: CITY,
    alertHe: 'רכב תקוע בנתיב שלך לפנים, עם אורות מצוקה!',
    hintHe: 'האט, בדוק שהנתיב השני פנוי, אותת ועקוף במרחק — לאט',
    triggerHe: ['ברחוב בעיר או בשכונה, באמצע בלוק', 'במהירות של 20 קמ״ש ומעלה', 'כשאין צומת קרוב לפנים'],
    actionsHe: [
      { textHe: 'להאט ולהתקרב בזהירות', safe: true },
      { textHe: 'לאותת שמאלה ולעקוף כשהנתיב השני / הנגדי פנוי', safe: true },
      { textHe: 'לעצור מאחוריו ולחכות כשאי אפשר לעקוף בבטחה', safe: true },
      { textHe: 'לעקוף מהר וקרוב, בלי איתות', safe: false },
    ],
    safeHe: [
      'מזהים מוקדם (מהבהבים, משולש) ומאטים',
      'בודקים מראות ותנועה נגדית; עוקפים רק כשפנוי',
      'מאותתים שמאלה, עוקפים לאט ובמרווח צד — ייתכן שמישהו ייצא מהרכב',
      'חוזרים לנתיב עם איתות ימינה',
    ],
    mistakesHe: ['מגיעים מהר מדי ובולמים ברגע האחרון', 'עוקפים בלי איתות', 'עוקפים צמוד לרכב התקוע', 'עוקפים מול תנועה נגדית'],
    feedback: {
      goodHe: 'זיהית מוקדם, האטת ועקפת עם איתות ובמרחק — עקיפת מכשול בטוחה.',
      badHe: 'מול רכב תקוע: האטה מוקדמת, בדיקה, איתות ומרווח צד. לא ממהרים.',
    },
  },

  roadBlocked: {
    id: 'roadBlocked',
    icon: '🚧',
    titleHe: 'כביש חסום',
    topic: 'obstacles',
    kind: 'road',
    routes: CITY,
    alertHe: 'הכביש לפנים חסום לעבודות!',
    hintHe: 'אל תיכנס לחסימה. האט ל-20 קמ״ש ליד העבודות וסע במעקף שהניווט מחשב',
    triggerHe: ['במשימה בעיר, כשיש מסלול עם שני צמתים לפחות', 'הבלוק החסום הוא על המסלול, 150–450 מ\' לפנים', 'כשיש דרך חלופית'],
    actionsHe: [
      { textHe: 'להאט ליד העבודות (20 קמ״ש)', safe: true },
      { textHe: 'לפנות לפי שלטי "מעקף" והניווט', safe: true },
      { textHe: 'לנסות לעבור בין המחסומים', safe: false },
      { textHe: 'לבצע פנייה חדה ופתאומית ברגע האחרון', safe: false },
    ],
    safeHe: [
      'מזהים את השלטים מוקדם ומאטים',
      'באזור עבודות — 20 קמ״ש, ותשומת לב לפועלים',
      'מתכננים דרך חלופית: פונים עם איתות, בלי תמרון פתאומי',
    ],
    mistakesHe: ['פגיעה במחסום', 'מהירות גבוהה באזור העבודות', 'כניסה לרחוב החסום', 'פנייה פתאומית בלי איתות'],
    feedback: {
      goodHe: 'עברת את אזור העבודות לאט ומצאת דרך חלופית — בלי לסכן אף אחד.',
      badHe: 'ליד עבודות בכביש: 20 קמ״ש, שומרים מרחק מהמחסומים ונוסעים במעקף.',
    },
  },

  emergencyVehicle: {
    id: 'emergencyVehicle',
    icon: '🚑',
    titleHe: 'רכב חירום מתקרב',
    topic: 'roadUsers',
    kind: 'road',
    routes: CITY,
    alertHe: 'סירנה מאחוריך — אמבולנס מתקרב!',
    hintHe: 'אותת וזוז ימינה, האט ותן לו לעבור. אל תבלום בפתאומיות',
    triggerHe: ['ברחוב דו-סטרי בעיר, באמצע בלוק', 'במהירות של 12 קמ״ש ומעלה', 'כשבצומת הבא יש רמזור'],
    actionsHe: [
      { textHe: 'לאותת ולהיצמד ימינה', safe: true },
      { textHe: 'להאט כשהאמבולנס עוקף', safe: true },
      { textHe: 'לבלום חזק באמצע הנתיב', safe: false },
      { textHe: 'לעבור באדום כדי "לפנות דרך"', safe: false },
      { textHe: 'לנסוע צמוד אחרי האמבולנס', safe: false },
    ],
    safeHe: [
      'שומעים סירנה — בודקים במראות מאיפה',
      'מאותתים ימינה ונצמדים ימינה בהדרגה (או עוצרים בצד)',
      'מאטים כשהוא עוקף; לא עוברים באדום ולא עולים על המדרכה',
      'אחרי שעבר — חוזרים לנסיעה רגילה, בלי להיצמד אליו',
    ],
    mistakesHe: ['לא מפנים דרך', 'בלימת פתע מולו', 'מעבר באדום', 'נסיעה צמודה מאחוריו'],
    feedback: {
      goodHe: 'פינית דרך בזמן ובבטחה — ככה מצילים דקות לחולה.',
      badHe: 'כשרכב חירום מתקרב: ימינה, האטה, ובלי עבירות. ואחר כך — לא להיצמד אליו.',
    },
  },

  hiddenPedestrian: {
    id: 'hiddenPedestrian',
    icon: '🚸',
    titleHe: 'הולך רגל מוסתר',
    topic: 'roadUsers',
    kind: 'road',
    routes: CITY,
    alertHe: 'מסחרית חונה בצד ומסתירה את המדרכה…',
    hintHe: 'רכב חונה גדול מסתיר — האט והיה מוכן לבלום',
    triggerHe: ['ברחוב בעיר או בשכונה, באמצע בלוק', 'במהירות של 20 קמ״ש ומעלה', 'הולך הרגל יוצא מאחורי הרכב החונה כשמתקרבים'],
    actionsHe: [
      { textHe: 'להאט ליד רכב גדול שמסתיר את המדרכה', safe: true },
      { textHe: 'להניח רגל מעל הבלם ולהגדיל מרווח צד', safe: true },
      { textHe: 'לעצור ולתת להולך הרגל לעבור', safe: true },
      { textHe: 'להמשיך באותה מהירות — "אין אף אחד"', safe: false },
    ],
    safeHe: [
      'רכב חונה גדול = שטח מת. מניחים שמישהו עלול לצאת מאחוריו',
      'מאטים (עד כ-30 קמ״ש) ומגדילים מרווח צד',
      'רגל מעל הבלם — מוכנים לעצור',
      'הולך רגל יוצא — עוצרים ונותנים לו לעבור, בלי צפירות',
    ],
    mistakesHe: ['מהירות גבוהה ליד רכב מסתיר', 'נסיעה צמודה לרכבים החונים', 'בלימה מאוחרת מדי', 'צפירה / מעבר לפני הולך הרגל'],
    feedback: {
      goodHe: 'צפית את הסכנה, האטת מראש ועצרת להולך הרגל — נהיגה מונעת.',
      badHe: 'ליד רכב שמסתיר — מאטים מראש. ב-30 קמ״ש עוצרים בזמן, ב-50 כבר לא.',
    },
  },

  suddenTraffic: {
    id: 'suddenTraffic',
    icon: '🚦',
    titleHe: 'שינוי פתאומי בתנועה',
    topic: 'roadUsers',
    kind: 'road',
    routes: CITY,
    alertHe: 'הרכב שלפניך בולם בחדות!',
    hintHe: 'שמור לפחות 2 שניות מהרכב שלפנים — ובגשם 3',
    triggerHe: ['ברחוב בעיר, באמצע בלוק', 'במהירות של 25 קמ״ש ומעלה', 'רכב מצטרף לפניך בנתיב, ואחרי כמה שניות בולם בחדות'],
    actionsHe: [
      { textHe: 'לשמור רווח של 2–3 שניות כל הזמן', safe: true },
      { textHe: 'לבלום חזק ומבוקר בקו ישר', safe: true },
      { textHe: 'לסטות לנתיב השני בלי לבדוק', safe: false },
      { textHe: 'לנסוע צמוד ולהגיב ברגע האחרון', safe: false },
    ],
    safeHe: [
      'שומרים רווח של 2 שניות לפחות (3 בגשם / בלילה)',
      'מסתכלים רחוק — אורות בלם של כמה רכבים לפנים',
      'בולמים חזק ומבוקר בקו ישר',
      'סוטים רק אם בדקת שהנתיב השני פנוי',
    ],
    mistakesHe: ['רווח קטן משתי שניות', 'תגובה מאוחרת', 'סטייה פתאומית בלי בדיקה ואיתות', 'התנגשות מאחור'],
    feedback: {
      goodHe: 'הרווח ששמרת נתן לך זמן לעצור בבטחה.',
      badHe: 'הרווח הוא כרית הביטחון שלך: 2 שניות לפחות — אז גם בלימה פתאומית לא מפתיעה.',
    },
  },
};

export const EVENT_IDS = Object.keys(EVENT_DEFS) as DrivingEventId[];

/**
 * אילו אירועים מופיעים בכל שלב בקריירה — לפי מה שהשלב מלמד.
 * (בשלב הבונוס אין אירועים נוספים — יש לו תסריטים משלו)
 */
export const LEVEL_EVENTS: Record<string, DrivingEventId[]> = {
  rookie: ['oilLight', 'stuckCar'],
  streetwise: ['hiddenPedestrian', 'stuckCar', 'roadBlocked'],
  courier: ['suddenTraffic', 'emergencyVehicle', 'hiddenPedestrian'],
  taxi: ['suddenTraffic', 'brakeWarning', 'flatTire'],
  intercity: ['flatTire', 'overheat', 'oilLight'],
  mountain: ['overheat', 'brakeWarning', 'flatTire'],
};

/** האירועים האפשריים למסלול (ולשלב, בקריירה) */
export function eventsFor(route: RouteKind, levelId?: string | null): DrivingEventId[] {
  const pool = levelId !== undefined && levelId !== null ? (LEVEL_EVENTS[levelId] ?? []) : EVENT_IDS;
  return pool.filter((id) => EVENT_DEFS[id].routes.includes(route));
}

/** באילו שלבים מופיע אירוע (למסך "אירועי דרך") */
export function levelsOf(id: DrivingEventId): string[] {
  return Object.keys(LEVEL_EVENTS).filter((l) => LEVEL_EVENTS[l].includes(id));
}
