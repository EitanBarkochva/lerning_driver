import type { CarColorId, VehicleId } from '../../types';

/**
 * VehicleSpec — "כרטיס טכני" של רכב.
 * גם הפיזיקה (CarPhysics) וגם המודל התלת-ממדי (CarModel) קוראים מכאן,
 * כך שכדי להוסיף רכב חדש מספיק להוסיף רשומה אחת לטבלה.
 */
export interface VehicleSpec {
  id: VehicleId;
  nameHe: string;
  descHe: string;
  body: 'hatch' | 'sedan' | 'coupe' | 'suv' | 'pickup' | 'van';
  // מידות (מטרים)
  length: number;
  width: number;
  height: number;
  wheelbase: number;
  wheelRadius: number;
  // ביצועים
  maxSpeedKmh: number;
  accel: number; // תאוצה מרבית (מ'/ש²)
  brake: number; // האטה מרבית (מ'/ש²)
  grip: number; // 1 = אחיזה רגילה
  maxSteerDeg: number; // זווית גלגלים מקסימלית
  // מצלמה
  eyeHeight: number; // גובה עיני הנהג
}

export const VEHICLES: Record<VehicleId, VehicleSpec> = {
  hatchback: {
    id: 'hatchback', nameHe: 'האצ׳בק לימוד', descHe: 'קטן וזריז — מושלם לחניות ולטסט', body: 'hatch',
    length: 3.95, width: 1.75, height: 1.48, wheelbase: 2.45, wheelRadius: 0.32,
    maxSpeedKmh: 170, accel: 3.6, brake: 8.5, grip: 1.0, maxSteerDeg: 36, eyeHeight: 1.2,
  },
  sedan: {
    id: 'sedan', nameHe: 'סדאן חשמלי', descHe: 'שקט, יציב ונוח לנסיעות ארוכות', body: 'sedan',
    length: 4.7, width: 1.85, height: 1.45, wheelbase: 2.8, wheelRadius: 0.34,
    maxSpeedKmh: 200, accel: 4.6, brake: 9.0, grip: 1.05, maxSteerDeg: 33, eyeHeight: 1.18,
  },
  sport: {
    id: 'sport', nameHe: 'קופה ספורט', descHe: 'תאוצה חזקה ואחיזה גבוהה', body: 'coupe',
    length: 4.5, width: 1.9, height: 1.28, wheelbase: 2.65, wheelRadius: 0.35,
    maxSpeedKmh: 250, accel: 6.2, brake: 10.5, grip: 1.25, maxSteerDeg: 32, eyeHeight: 1.02,
  },
  suv: {
    id: 'suv', nameHe: 'רכב שטח SUV', descHe: 'ישיבה גבוהה ושדה ראייה רחב', body: 'suv',
    length: 4.8, width: 1.95, height: 1.75, wheelbase: 2.85, wheelRadius: 0.38,
    maxSpeedKmh: 185, accel: 3.9, brake: 8.0, grip: 0.98, maxSteerDeg: 32, eyeHeight: 1.45,
  },
  pickup: {
    id: 'pickup', nameHe: 'טנדר 4x4', descHe: 'ארוך וכבד — דורש מרחק בלימה גדול', body: 'pickup',
    length: 5.3, width: 1.95, height: 1.8, wheelbase: 3.1, wheelRadius: 0.4,
    maxSpeedKmh: 170, accel: 3.2, brake: 7.2, grip: 0.92, maxSteerDeg: 31, eyeHeight: 1.5,
  },
  van: {
    id: 'van', nameHe: 'מסחרית', descHe: 'רדיוס סיבוב רחב, בלימה ארוכה', body: 'van',
    length: 5.4, width: 2.0, height: 2.2, wheelbase: 3.3, wheelRadius: 0.38,
    maxSpeedKmh: 150, accel: 2.8, brake: 6.8, grip: 0.88, maxSteerDeg: 30, eyeHeight: 1.7,
  },
};

/** rank = מאיזו דרגת נהג (אינדקס ב-RANKS) הצבע נפתח. בלי rank = פתוח מההתחלה */
export const CAR_COLORS: Record<CarColorId, { nameHe: string; hex: number; rank?: number }> = {
  // גווני צבע רכב אמיתיים (לא רוויים): המראה הסופי נקבע ע"י הלכה וההשתקפויות
  white: { nameHe: 'לבן פנינה', hex: 0xe4e5e3 },
  silver: { nameHe: 'כסף', hex: 0x9a9ea3 },
  black: { nameHe: 'שחור', hex: 0x141518 },
  blue: { nameHe: 'כחול', hex: 0x24365a },
  red: { nameHe: 'אדום', hex: 0x7a1c22 },
  green: { nameHe: 'ירוק', hex: 0x2d4337 },
  // עיצובים שנפתחים עם הדרגה
  graphite: { nameHe: 'גרפיט', hex: 0x3b3e42, rank: 1 },
  sand: { nameHe: 'חול מדברי', hex: 0xb3a385, rank: 2 },
  teal: { nameHe: 'טורקיז עמוק', hex: 0x1f4a4f, rank: 2 },
  burgundy: { nameHe: 'בורדו', hex: 0x4a1620, rank: 3 },
  midnight: { nameHe: 'כחול חצות', hex: 0x151d33, rank: 4 },
  bronze: { nameHe: 'ברונזה', hex: 0x6e4c2e, rank: 5 },
};
