import { SCENARIOS } from './ScenarioCatalog';
import type { ScenarioDef } from './ScenarioSchema';
import { ScenarioValidator, type ValidationReport } from './ScenarioValidator';

/**
 * ScenarioRegistry — הגישה היחידה למאגר התסריטים בזמן ריצה.
 *
 *   • active()       — רק תסריטים שעברו את הבודק *וגם* אומתו. רק אותם המשחק מפעיל.
 *   • submitDraft()  — תסריט חדש (למשל מה-AI) נכנס כטיוטה. לא מופעל.
 *   • approve()      — מורה / בודק מאשר טיוטה. מצליח רק אם הבודק לא מצא שגיאות תוכן.
 *
 * טיוטות ואישורים נשמרים ב-localStorage (אם יש), כדי שמסך המורה יראה אותם.
 */

const STORE_KEY = 'drive-mind.scenario-drafts.v1';

interface Store {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}

function storage(): Store | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export class ScenarioRegistry {
  private static drafts: ScenarioDef[] | null = null;

  private static loadDrafts(): ScenarioDef[] {
    if (this.drafts) return this.drafts;
    const raw = storage()?.getItem(STORE_KEY);
    try {
      this.drafts = raw ? (JSON.parse(raw) as ScenarioDef[]) : [];
    } catch {
      this.drafts = [];
    }
    return this.drafts;
  }

  private static save(): void {
    storage()?.setItem(STORE_KEY, JSON.stringify(this.drafts ?? []));
  }

  /** כל התסריטים: המאגר המאומת + טיוטות */
  static all(): ScenarioDef[] {
    return [...SCENARIOS, ...this.loadDrafts()];
  }

  static byId(id: string): ScenarioDef | undefined {
    return this.all().find((s) => s.id === id);
  }

  /** לפי מספר התסריט במשחק ("2.1") */
  static byOrder(order: string): ScenarioDef | undefined {
    return SCENARIOS.find((s) => s.order === order);
  }

  static validate(def: ScenarioDef): ValidationReport {
    return ScenarioValidator.validate(def, this.all());
  }

  /** האם מותר להפעיל את התסריט עכשיו */
  static isActive(id: string): boolean {
    const def = this.byId(id);
    return !!def && this.validate(def).ok;
  }

  static active(): ScenarioDef[] {
    return this.all().filter((s) => this.validate(s).ok);
  }

  /** הוספת טיוטה (תמיד במצב draft, גם אם נשלחה כ-verified) */
  static submitDraft(def: ScenarioDef): ValidationReport {
    const draft: ScenarioDef = { ...def, verification: { ...def.verification, status: 'draft', reviewedBy: undefined, reviewedAt: undefined } };
    const list = this.loadDrafts().filter((s) => s.id !== draft.id);
    list.push(draft);
    this.drafts = list;
    this.save();
    return this.validate(draft);
  }

  /** אישור טיוטה על ידי אדם. נכשל אם יש שגיאות תוכן */
  static approve(id: string, reviewer: string, date = new Date().toISOString().slice(0, 10)): ValidationReport {
    const list = this.loadDrafts();
    const i = list.findIndex((s) => s.id === id);
    if (i < 0) return { ok: false, wellFormed: false, issues: [{ field: 'id', messageHe: 'אין טיוטה כזו', level: 'error' }] };
    const report = this.validate(list[i]);
    if (!report.wellFormed || !reviewer.trim()) return { ...report, ok: false };
    list[i] = { ...list[i], verification: { ...list[i].verification, status: 'verified', reviewedBy: reviewer.trim(), reviewedAt: date } };
    this.save();
    return this.validate(list[i]);
  }

  static reject(id: string): void {
    const list = this.loadDrafts();
    const d = list.find((s) => s.id === id);
    if (d) d.verification = { ...d.verification, status: 'rejected' };
    this.save();
  }

  static removeDraft(id: string): void {
    this.drafts = this.loadDrafts().filter((s) => s.id !== id);
    this.save();
  }

  /** לבדיקות */
  static resetDrafts(): void {
    this.drafts = [];
    this.save();
  }
}
