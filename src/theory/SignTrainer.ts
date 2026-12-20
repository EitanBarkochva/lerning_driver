import { ISRAELI_ROAD_SIGNS, type IsraeliRoadSign, type SignCategoryId } from '../data/roadSigns';
import { STORAGE_KEYS, Storage } from '../game/core/Storage';
import type { TheoryQuestion } from '../types';
import { QuestionBank } from './QuestionBank';
import { SignQuestions } from './SignQuestions';

/** מה שזוכרים על כל תמרור */
export interface SignStat {
  seen: number;
  correct: number;
  /** כמה פעמים ברצף ענית נכון (2+ = "שולט") */
  streak: number;
}

/**
 * SignTrainer — תרגול תמרורים עם משוב מיידי ("כרטיסיות חכמות").
 *
 * בחירת התמרור הבא:
 *   • תמרור שטעית בו (רצף 0 אחרי טעות) — משקל גבוה
 *   • תמרור שעוד לא ראית — משקל בינוני
 *   • תמרור שאתה כבר שולט בו — משקל נמוך
 * כך הזמן הולך לתמרורים שעוד לא יושבים טוב.
 */
export class SignTrainer {
  private listeners = new Set<() => void>();
  stats: Record<string, SignStat>;
  private recent: string[] = [];

  constructor() {
    this.stats = SignTrainer.load();
  }

  static load(studentId?: string): Record<string, SignStat> {
    return Storage.load<{ stats: Record<string, SignStat> }>(Storage.studentKey(STORAGE_KEYS.signStats, studentId), { stats: {} }).stats;
  }

  /** אחרי החלפת תלמיד */
  reload(): void {
    this.stats = SignTrainer.load();
    this.recent = [];
    this.listeners.forEach((fn) => fn());
  }

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  private weight(s: IsraeliRoadSign): number {
    const st = this.stats[s.id];
    if (this.recent.includes(s.id)) return 0;
    if (!st) return 3;
    if (st.streak === 0 && st.seen > st.correct) return 6;
    if (st.streak >= 2) return 0.5;
    return 2;
  }

  next(category: SignCategoryId | 'all' = 'all'): TheoryQuestion {
    const pool = ISRAELI_ROAD_SIGNS.filter((s) => category === 'all' || s.category === category);
    const total = pool.reduce((a, s) => a + this.weight(s), 0);
    let r = Math.random() * total;
    let pick = pool[pool.length - 1];
    for (const s of pool) {
      r -= this.weight(s);
      if (r <= 0) {
        pick = s;
        break;
      }
    }
    if (total === 0) pick = QuestionBank.random(pool);
    this.recent = [pick.id, ...this.recent].slice(0, Math.min(5, pool.length - 1));
    return SignQuestions.make(pick);
  }

  record(signId: string, correct: boolean): void {
    const st = this.stats[signId] ?? { seen: 0, correct: 0, streak: 0 };
    this.stats = { ...this.stats, [signId]: { seen: st.seen + 1, correct: st.correct + (correct ? 1 : 0), streak: correct ? st.streak + 1 : 0 } };
    Storage.save(Storage.studentKey(STORAGE_KEYS.signStats), { stats: this.stats });
    this.listeners.forEach((fn) => fn());
  }

  /** כמה תמרורים "שולטים" (2 תשובות נכונות ברצף) */
  get masteredCount(): number {
    return Object.values(this.stats).filter((s) => s.streak >= 2).length;
  }

  /** דיוק לפי קטגוריה (רק קטגוריות שתרגלת) */
  categoryAccuracy(): { category: SignCategoryId; accuracy: number; seen: number }[] {
    const acc = new Map<SignCategoryId, { seen: number; correct: number }>();
    for (const s of ISRAELI_ROAD_SIGNS) {
      const st = this.stats[s.id];
      if (!st) continue;
      const a = acc.get(s.category) ?? { seen: 0, correct: 0 };
      a.seen += st.seen;
      a.correct += st.correct;
      acc.set(s.category, a);
    }
    return [...acc].map(([category, a]) => ({ category, accuracy: Math.round((a.correct / a.seen) * 100), seen: a.seen }));
  }

  reset(): void {
    this.stats = {};
    Storage.save(Storage.studentKey(STORAGE_KEYS.signStats), { stats: {} });
    this.listeners.forEach((fn) => fn());
  }
}

export const signTrainer = new SignTrainer();
