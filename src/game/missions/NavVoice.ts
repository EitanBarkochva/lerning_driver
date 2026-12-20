import type { NavInstruction } from '../../types';

/**
 * NavVoice — "הקול של הניווט" (כמו אפליקציית ניווט), בכל נסיעה חוץ מהטסט.
 *
 * כל פנייה מוכרזת פעמיים:
 *   1. מוקדם — כ-200 מ' לפני הצומת: "בעוד 200 מטרים פנה ימינה לרחוב הרצל. היצמד לנתיב הימני."
 *   2. ברגע האמת — כ-45 מ' לפני: "פנה ימינה." / "בכיכר, צא ביציאה השנייה."
 * צומת שממשיכים בו ישר: "המשך ישר עד לצומת הבא." (פעם אחת, כ-120 מ' לפניו).
 * אחרי פנייה, כשהפנייה הבאה רחוקה: "המשך ישר עד לצומת הבא."
 * ליד היעד: "הגעת ליעד. חפש מקום עצירה מותר."
 * סטייה מהמסלול: "מחשב מסלול מחדש." (MissionManager קורא ל-reroute).
 *
 * לא תלוי ב-three.js או בדפדפן: מקבל פונקציה שמדברת.
 */
export class NavVoice {
  /** מתי מכריזים מוקדם / "עכשיו" / ישר */
  static readonly EARLY_M = 200;
  static readonly NOW_M = 45;
  static readonly STRAIGHT_M = 120;
  static readonly ARRIVED_M = 18;

  private text = '';
  private dist = Infinity;
  /** 0 = עוד לא נאמר כלום, 1 = נאמרה ההכרזה המוקדמת, 2 = נאמר הכול */
  private stage = 0;
  /** האם כבר נאמר "המשך ישר" בקטע הזה (אחרי פנייה) */
  private cruiseSaid = false;
  /** ההוראה הקודמת הייתה פנייה / כיכר (לא "ישר") */
  private lastWasTurn = false;

  constructor(private say: (text: string) => void) {}

  /** מרחק "עגול" להקראה: 50, 100, 150, 200... */
  static roundDistance(m: number): number {
    return Math.max(50, Math.round(m / 50) * 50);
  }

  update(next: NavInstruction | null): void {
    if (!next) return;
    // הוראה חדשה = טקסט אחר, או אותו טקסט אבל המרחק "קפץ" (כבר הצומת הבא)
    if (next.textHe !== this.text || next.distanceM > this.dist + 40) {
      // אחרי פנייה / כיכר / התחלת מסלול — אפשר שוב לומר "המשך ישר"
      if (this.lastWasTurn || this.dist === Infinity) this.cruiseSaid = false;
      this.text = next.textHe;
      this.stage = 0;
      this.lastWasTurn = next.roundabout || next.turn === 'right' || next.turn === 'left' || next.turn === 'uturn';
    }
    this.dist = next.distanceM;
    const d = next.distanceM;

    // ── הגעה ליעד ──
    if (next.turn === 'arrive') {
      if (this.stage === 0 && d <= NavVoice.EARLY_M && d > 60) {
        this.stage = 1;
        return this.say(`בעוד ${NavVoice.roundDistance(d)} מטרים, היעד מימין.`);
      }
      if (this.stage < 2 && d <= NavVoice.ARRIVED_M) {
        this.stage = 2;
        return this.say('הגעת ליעד. חפש מקום עצירה מותר.');
      }
      return;
    }

    // ── תחנת דלק (דרך בין-עירונית) ──
    if (next.turn === 'station') {
      if (this.stage === 0 && d <= NavVoice.EARLY_M) {
        this.stage = 2;
        this.say(`בעוד ${NavVoice.roundDistance(d)} מטרים, ${next.textHe}.`);
      }
      return;
    }

    // ── צומת שממשיכים בו ישר ──
    if (next.turn === 'straight' && !next.roundabout) {
      // רק "ישר בצומת" אמיתי (לא כביש בין-עירוני ולא אזהרת "אין כניסה")
      if (!next.textHe.startsWith('המשך ישר בצומת')) return;
      if (this.stage === 0 && d <= NavVoice.STRAIGHT_M) {
        this.stage = 2;
        this.cruiseSaid = true;
        this.say('המשך ישר עד לצומת הבא.');
      }
      return;
    }

    // ── פנייה או כיכר ──
    // הפנייה עוד רחוקה (יותר מ-200 מ'): "המשך ישר עד לצומת הבא" פעם אחת
    if (this.stage === 0 && d > NavVoice.EARLY_M + 30 && !this.cruiseSaid) {
      this.cruiseSaid = true;
      return this.say('המשך ישר עד לצומת הבא.');
    }
    if (this.stage === 0 && d <= NavVoice.EARLY_M) {
      // ההוראה הופיעה קרוב מדי לשתי הכרזות → אחת, מלאה
      if (d <= NavVoice.NOW_M + 35) {
        this.stage = 2;
        return this.say(`${next.textHe}.${next.laneHe ? ` ${next.laneHe}.` : ''}`);
      }
      this.stage = 1;
      return this.say(`בעוד ${NavVoice.roundDistance(d)} מטרים, ${next.textHe}.${next.laneHe ? ` ${next.laneHe}.` : ''}`);
    }
    if (this.stage === 1 && d <= NavVoice.NOW_M) {
      this.stage = 2;
      this.say(`${NavVoice.short(next)}.`);
    }
  }

  /** ההכרזה הקצרה ליד הצומת (בלי שם הרחוב) */
  static short(next: Pick<NavInstruction, 'turn' | 'roundabout' | 'textHe'>): string {
    if (next.roundabout) return next.textHe.replace(/ לרחוב .*$/, '');
    return { right: 'פנה ימינה', left: 'פנה שמאלה', uturn: 'בצע פניית פרסה' }[next.turn as 'right' | 'left' | 'uturn'] ?? next.textHe;
  }

  /** יצאנו מהמסלול — מודיעים, ומכריזים מחדש את ההוראה הבאה */
  reroute(): void {
    this.say('מחשב מסלול מחדש.');
    this.text = '';
    this.stage = 0;
    this.cruiseSaid = true;
    this.lastWasTurn = false;
  }

  reset(): void {
    this.text = '';
    this.dist = Infinity;
    this.stage = 0;
    this.cruiseSaid = false;
    this.lastWasTurn = false;
  }
}
