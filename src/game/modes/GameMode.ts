import type { DrivingEventId } from '../events/EventCatalog';
import type * as THREE from 'three';
import type { SoundEngine } from '../../audio/SoundEngine';
import type { DriverInput, GameSettings, GameSnapshot, SafetyReplay, ShiftReport } from '../../types';
import type { Emitter } from '../core/Emitter';
import type { InputManager } from '../core/InputManager';
import type { ScoreKeeper } from '../core/ScoreKeeper';
import type { SurfaceInfo } from '../vehicles/CarPhysics';
import type { PlayerCar } from '../vehicles/PlayerCar';
import type { Environment } from '../world/Environment';

/** אירועים שהמשחק שולח ל-React */
export type GameEvents = {
  /** חניה הושלמה */
  parkingDone: { score: number };
  /** תרגיל בזירה הסתיים */
  drillDone: { passed: boolean; messageHe: string };
  /** משימה הושלמה */
  missionComplete: { titleHe: string; points: number; clean: boolean; number: number; money?: boolean; xp?: number; notesHe?: string[] };
  /** הטסט הסתיים */
  testFinished: { passed: boolean; reasonHe: string };
  /** הבוחן בטסט אומר משהו (מוקרא בקול) */
  examinerSays: { textHe: string };
  /** אירוע מסוכן: עוצרים, מסבירים ומחזירים את הרכב לנקודה בטוחה */
  safetyStop: { textHe: string; whyHe: string; replay?: SafetyReplay; scenarioHe?: string };
  /** המשחק עבר להשהיה / חזר */
  paused: boolean;
  cameraChanged: string;
};

/**
 * ModeContext — "ארגז הכלים" שכל מצב משחק מקבל.
 * כך מצב משחק לא צריך ליצור בעצמו רכב, קלט, צלילים וכו'.
 */
export interface ModeContext {
  scene: THREE.Scene;
  car: PlayerCar;
  input: InputManager;
  score: ScoreKeeper;
  sound: SoundEngine;
  events: Emitter<GameEvents>;
  settings: GameSettings;
  environment: Environment;
}

/**
 * GameMode — החוזה (interface) שכל מצב משחק חייב לממש.
 * Game.ts לא יודע מה ההבדל בין נהיגה לחניה — הוא פשוט קורא לפונקציות האלה.
 */
export interface GameMode {
  /** בונה את העולם וממקם את הרכב */
  start(): void;
  /** מה יש מתחת לגלגלים? (גובה, אחיזה, שיפוע) */
  surfaceAt(x: number, z: number, yaw: number): SurfaceInfo & { y: number };
  /** (לא חובה) משנה את הקלט לפני שהרכב זז — למשל כשנגמר הדלק או בפנצ'ר */
  filterInput?(input: DriverInput): void;
  /** אירוע דרך לפי בקשה (כפתור ⚡) */
  requestEvent?(id?: DrivingEventId): void;
  /** לוגיקה של המצב — כל פריים (אחרי שהרכב זז) */
  update(dt: number): void;
  /** (לא חובה) דוח משמרת — בקריירה ובטסט */
  report?(): ShiftReport | null;
  /** ממלא את הנתונים הייחודיים למצב ב"תמונת המצב" ל-HUD */
  fillSnapshot(snap: GameSnapshot): void;
  /** (לא חובה) אחרי עצירת בטיחות: חזרה לנקודה בטוחה לפני האירוע */
  rewindToSafety?(): void;
  /** התחלה מחדש של התרגיל (בלי לבנות הכול מחדש) */
  restart(): void;
  dispose(): void;
}
