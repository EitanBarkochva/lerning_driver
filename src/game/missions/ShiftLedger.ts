import { FINES } from '../../career/Fines';
import type { DriveSession, ShiftFine, ShiftJob, ShiftReport, ViolationKind } from '../../types';
import type { ScoreKeeper } from '../core/ScoreKeeper';

/**
 * ShiftLedger — "פנקס המשמרת": כל שקל שנכנס ויצא בזמן הנסיעה.
 *
 *   + שכר על עבודות (ותשר מנוסעים)
 *   − קנסות על עבירות (נלקחות מה-ScoreKeeper)
 *   − דלק
 *
 * בסוף המשמרת הוא מפיק ShiftReport שחוזר לקריירה.
 */
export class ShiftLedger {
  readonly jobs: ShiftJob[] = [];
  readonly fines: ShiftFine[] = [];
  fuelCost = 0;
  private seen: number;

  constructor(
    private score: ScoreKeeper,
    readonly session: DriveSession,
  ) {
    this.seen = score.totalViolations;
  }

  /** כל פריים: קולט עבירות חדשות והופך אותן לקנסות. מחזיר את החדשות */
  update(): ShiftFine[] {
    const total = this.score.totalViolations;
    const fresh = this.score.violations.slice(0, total - this.seen).reverse();
    this.seen = total;
    const out = fresh.map((v) => ({ kind: v.kind, textHe: v.textHe, ...FINES[v.kind] }));
    this.fines.push(...out);
    return out;
  }

  /** מספר הקנסות עד עכשיו (כדי לדעת אילו עבירות היו במהלך עבודה מסוימת) */
  get fineCount(): number {
    return this.fines.length;
  }

  finesSince(index: number): ShiftFine[] {
    return this.fines.slice(index);
  }

  kindsSince(index: number): ViolationKind[] {
    return this.fines.slice(index).map((f) => f.kind);
  }

  addJob(job: ShiftJob): void {
    this.jobs.push(job);
  }

  addFuel(cost: number): void {
    this.fuelCost += cost;
  }

  get income(): number {
    return this.jobs.reduce((s, j) => s + j.pay + j.tip + (j.bonus ?? 0), 0);
  }

  /** בטסט אין קנסות בכסף — רק אגרה (שכבר שולמה). העבירות קובעות אם עוברים */
  get net(): number {
    if (this.session.kind === 'test') return 0;
    return Math.round(this.income - this.fines.reduce((s, f) => s + f.amount, 0) - this.fuelCost);
  }

  /** עבודות שנספרות לשלב: 2 כוכבים ומעלה */
  get countedJobs(): number {
    return this.jobs.filter((j) => j.stars >= 2).length;
  }

  report(distanceKm: number, test?: ShiftReport['test']): ShiftReport {
    return {
      session: this.session,
      jobs: [...this.jobs],
      fines: [...this.fines],
      fuelCost: Math.round(this.fuelCost),
      net: this.net,
      countedJobs: this.countedJobs,
      distanceKm,
      test,
    };
  }
}
