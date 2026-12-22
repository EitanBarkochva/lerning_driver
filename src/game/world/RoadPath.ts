import type { RouteKind } from '../../types';

/**
 * RoadPath — ה"מתמטיקה" של הכביש: איפה מרכז הכביש וכמה הוא גבוה בכל נקודה.
 *
 * הכביש נמשך לאינסוף לכיוון Z שלילי. לכל z יש:
 *   centerX(z) — היסט צידי (עיקולים)
 *   heightY(z) — גובה (עליות וירידות)
 *
 * הנהיגה היא בצד ימין: הנתיבים שלנו ב-X חיובי (ימינה מהמרכז),
 * והתנועה הנגדית ב-X שלילי.
 */
export interface RouteConfig {
  kind: RouteKind;
  nameHe: string;
  speedLimitKmh: number;
  lanesPerSide: number;
  laneWidth: number;
  hasIntersections: boolean;
  intersectionSpacing: number;
  hasMedianBarrier: boolean;
  /** רוחב השוליים (השול הסלול מימין לנתיב הימני). בעיר אין — יש מדרכה */
  shoulder: number;
}

export const ROUTES: Record<RouteKind, RouteConfig> = {
  // שכונה: רחובות צרים — נתיב אחד לכל כיוון (ברחוב חד-סטרי: 2 נתיבים לאותו כיוון)
  neighborhood: { kind: 'neighborhood', nameHe: 'שכונת מגורים', speedLimitKmh: 30, lanesPerSide: 1, laneWidth: 3.6, hasIntersections: true, intersectionSpacing: 170, hasMedianBarrier: false, shoulder: 0 },
  city: { kind: 'city', nameHe: 'נסיעה עירונית', speedLimitKmh: 50, lanesPerSide: 2, laneWidth: 3.4, hasIntersections: true, intersectionSpacing: 170, hasMedianBarrier: false, shoulder: 0 },
  highway: { kind: 'highway', nameHe: 'דרך מהירה', speedLimitKmh: 110, lanesPerSide: 3, laneWidth: 3.6, hasIntersections: false, intersectionSpacing: 0, hasMedianBarrier: true, shoulder: 2.8 },
  mountain: { kind: 'mountain', nameHe: 'כביש הררי בין-עירוני', speedLimitKmh: 80, lanesPerSide: 1, laneWidth: 3.6, hasIntersections: false, intersectionSpacing: 0, hasMedianBarrier: false, shoulder: 2 },
};

export class RoadPath {
  readonly config: RouteConfig;

  constructor(kind: RouteKind) {
    this.config = ROUTES[kind];
  }

  /** חצי רוחב הכביש (ממרכז עד שול) */
  get halfWidth(): number {
    const c = this.config;
    return c.lanesPerSide * c.laneWidth + (c.hasMedianBarrier ? 1.2 : 0) + 0.6;
  }

  /** מהמרכז ועד סוף השוליים (שם מתחילים האדמה, המעקה והנוף) */
  get edgeWidth(): number {
    return this.halfWidth + this.config.shoulder;
  }

  centerX(z: number): number {
    switch (this.config.kind) {
      case 'neighborhood':
      case 'city':
        return 0;
      case 'highway':
        return 60 * Math.sin(z / 520) + 20 * Math.sin(z / 230);
      case 'mountain': {
        // מתחילים ישר ואז מוסיפים עיקולים בהדרגה
        const fade = Math.min(1, Math.max(0, -z / 120));
        return fade * (28 * Math.sin(z / 110) + 9 * Math.sin(z / 43));
      }
    }
  }

  heightY(z: number): number {
    switch (this.config.kind) {
      case 'neighborhood':
      case 'city':
        return 0;
      case 'highway':
        return 4 * Math.sin(z / 300);
      case 'mountain': {
        const fade = Math.min(1, Math.max(0, -z / 120));
        return fade * (22 * Math.sin(z / 240) + 6 * Math.sin(z / 95));
      }
    }
  }

  /** שיפוע הכביש בנקודה (dX/dZ) — לחישוב כיוון */
  slopeX(z: number): number {
    return (this.centerX(z + 0.5) - this.centerX(z - 0.5));
  }

  /** שיפוע גובה (dY/dZ) */
  slopeY(z: number): number {
    return (this.heightY(z + 0.5) - this.heightY(z - 0.5));
  }

  /** זווית הכביש (yaw) כשנוסעים "קדימה" (Z שלילי) */
  headingAt(z: number): number {
    // כשנוסעים ל- Z שלילי, dx/d(-z) = -slopeX → yaw = atan2(slopeX, 1)
    return Math.atan2(this.slopeX(z), 1);
  }

  /**
   * המרחק הצידי של נקודה ממרכז הכביש (חיובי = ימינה, בצד שלנו).
   * מתוקן לפי זווית הכביש כך שבעיקול המדידה עדיין נכונה.
   */
  lateralOffset(x: number, z: number): number {
    const dx = x - this.centerX(z);
    const s = this.slopeX(z);
    return dx / Math.sqrt(1 + s * s);
  }

  /** מרכז הנתיב: lane=0 הנתיב הימני ביותר שלנו. side=+1 שלנו, -1 נגדי */
  laneCenter(lane: number, side: 1 | -1): number {
    const c = this.config;
    const median = c.hasMedianBarrier ? 0.6 : 0;
    // lane 0 = הקרוב ביותר לשול
    const fromCenter = median + (c.lanesPerSide - 1 - lane + 0.5) * c.laneWidth;
    return side * fromCenter;
  }

  /** נקודה בעולם לפי z והיסט צידי לאורך ה"נורמל" של הכביש */
  pointAt(z: number, lateral: number): { x: number; y: number; z: number } {
    const s = this.slopeX(z);
    const len = Math.sqrt(1 + s * s);
    // וקטור משיק (s,1)/len → נורמל ימינה (1,-s)/len
    return {
      x: this.centerX(z) + lateral / len,
      y: this.heightY(z),
      z: z - (lateral * s) / len,
    };
  }
}
