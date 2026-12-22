import type { Violation, ViolationKind } from '../../types';

const PENALTIES: Record<ViolationKind, number> = {
  speeding: 40,
  redLight: 150,
  collision: 200,
  pedestrian: 250,
  noSignal: 30,
  solidLine: 80,
  offRoad: 50,
  cone: 25,
  wrongLane: 40,
  yield: 120,
  wrongWay: 150,
  shoulder: 80,
  fuel: 60,
  stopSign: 150,
  noEntry: 150,
  unsafePass: 150,
  closePass: 30,
  turnYield: 150,
  illegalStop: 50,
  emergencyReckless: 200,
  sirenMisuse: 50,
  emergencyYield: 150,
  followEmergency: 50,
  bannedTurn: 120,
  unsafeReaction: 80,
  unsafeMerge: 120,
};

/**
 * ScoreKeeper — "הבוחן": סופר ניקוד ורושם עבירות.
 * מונע רישום כפול של אותה עבירה תוך זמן קצר (cooldown).
 */
export class ScoreKeeper {
  score = 1000;
  readonly violations: Violation[] = [];
  private nextId = 1;
  private lastAt = new Map<ViolationKind, number>();
  private counts = new Map<ViolationKind, number>();
  private clock = 0;

  /** נקרא כשמתווספת עבירה — לצליל/רטט */
  onViolation: ((v: Violation) => void) | null = null;

  tick(dt: number): void {
    this.clock += dt;
  }

  /** רושם עבירה. מחזיר true אם נרשמה (ולא נחסמה ע"י cooldown) */
  report(kind: ViolationKind, textHe: string, cooldownSec = 4): boolean {
    const last = this.lastAt.get(kind);
    if (last !== undefined && this.clock - last < cooldownSec) return false;
    this.lastAt.set(kind, this.clock);
    this.counts.set(kind, (this.counts.get(kind) ?? 0) + 1);
    const v: Violation = { id: this.nextId++, kind, textHe, penalty: PENALTIES[kind] };
    this.violations.unshift(v);
    if (this.violations.length > 30) this.violations.pop();
    this.score = Math.max(0, this.score - v.penalty);
    this.onViolation?.(v);
    return true;
  }

  /** כמה עבירות נרשמו מתחילת הנסיעה */
  /** כמה פעמים נרשמה עבירה מסוג מסוים מתחילת הנסיעה */
  countOf(kind: ViolationKind): number {
    return this.counts.get(kind) ?? 0;
  }

  get totalViolations(): number {
    return this.nextId - 1;
  }

  /** נקודות בונוס (נהיגה נקייה, חניה מושלמת...) */
  reward(points: number): void {
    this.score += points;
  }
}
