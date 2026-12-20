import type { GameSnapshot, ParkingSensors, ParkingStatus } from '../../types';
import { Collision } from '../core/Collision';
import { ParkingLot } from '../world/ParkingLot';
import type { GameMode, ModeContext } from './GameMode';

/**
 * ParkingMode — תרגול חניה: בניצב, במקביל ובשיפוע.
 *
 * תנאי הצלחה:
 *   • מרכז הרכב קרוב למרכז המשבצת (פחות מ-0.9 מ')
 *   • הזווית ישרה (עד 10°)
 *   • הרכב עומד
 *   • במקביל: עד 40 ס"מ מהמדרכה (כמו בחוק)
 *   • בשיפוע (עלייה): הגלגלים מופנים שמאלה — הרחק מהמדרכה
 */
export class ParkingMode implements GameMode {
  private lot!: ParkingLot;
  private holdTime = 0;
  private done = false;
  private status!: ParkingStatus;

  constructor(private ctx: ModeContext) {}

  start(): void {
    this.lot = new ParkingLot(this.ctx.scene, this.ctx.settings.parking, this.ctx.car.spec);
    this.restart();
  }

  restart(): void {
    const s = this.lot.layout.start;
    this.ctx.car.place(s.x, s.z, s.yaw, this.surfaceAt);
    this.ctx.input.reset();
    this.done = false;
    this.holdTime = 0;
  }

  surfaceAt = (_x: number, z: number, yaw: number) => {
    const grade = this.lot.layout.grade;
    return {
      y: this.lot.heightAt(z),
      // עלייה כשנוסעים ל- Z שלילי
      grade: grade * Math.cos(yaw),
      grip: this.ctx.environment.preset.grip,
      offRoad: false,
    };
  };

  update(dt: number): void {
    const { car, score, sound } = this.ctx;
    const p = car.physics;

    // התנגשות ברכבים חונים / מדרכה
    const circles = Collision.carCircles(p.x, p.z, p.yaw, car.spec.length, car.spec.width);
    for (const box of this.lot.obstacles) {
      const push = Collision.circlesVsBox(circles, box);
      if (push) {
        p.bounce(push.x, push.z);
        if (score.report('collision', 'פגעת במכשול!', 1.5)) sound.crash();
      }
    }

    this.status = this.measure();
    sound.parkingBeep(dt, Math.min(...Object.values(this.status.sensors)));

    if (this.done) return;
    const ok =
      this.status.distanceM < 0.9 &&
      this.status.angleErrorDeg <= 10 &&
      Math.abs(p.speed) < 0.2 &&
      (this.status.curbCm === null || this.status.curbCm <= 40) &&
      this.status.wheelsTurnedOk !== false;

    this.holdTime = ok ? this.holdTime + dt : 0;
    if (this.holdTime > 1) {
      this.done = true;
      const bonus = 100 + Math.round(this.status.alignedPercent * 2);
      score.reward(bonus);
      sound.success();
      this.ctx.events.emit('parkingDone', { score: bonus });
    }
  }

  /** מחשב את כל המדדים: יישור, מרחק, זווית, חיישנים */
  private measure(): ParkingStatus {
    const { car, settings, input } = this.ctx;
    const p = car.physics;
    const t = this.lot.layout.target;
    const dist = Math.hypot(p.x - t.x, p.z - t.z);

    // זווית: מקבלים חניה גם "עם האף" וגם "ברוורס" (הפרש של 180°)
    const diff = Math.atan2(Math.sin(p.yaw - t.yaw), Math.cos(p.yaw - t.yaw));
    const angleErr = Math.min(Math.abs(diff), Math.PI - Math.abs(diff));
    const angleErrorDeg = Math.round((angleErr * 180) / Math.PI);

    const curbX = this.lot.layout.curbX;
    const curbCm = curbX === null ? null : Math.max(0, Math.round((curbX - (p.x + car.spec.width / 2)) * 100));
    const wheelsTurnedOk = settings.parking === 'slope' ? input.state.steer <= -0.35 : null;

    const posScore = Math.max(0, 1 - dist / 2.5);
    const angScore = Math.max(0, 1 - angleErrorDeg / 35);
    const alignedPercent = Math.round((posScore * 0.65 + angScore * 0.35) * 100);

    return {
      kind: settings.parking,
      alignedPercent,
      distanceM: Math.round(dist * 100) / 100,
      angleErrorDeg,
      curbCm,
      wheelsTurnedOk,
      sensors: this.readSensors(),
      done: this.done,
    };
  }

  /** 6 חיישנים סביב הרכב — המרחק (מ') למכשול הקרוב */
  private readSensors(): ParkingSensors {
    const { car } = this.ctx;
    const p = car.physics;
    const hl = car.spec.length / 2;
    const hw = car.spec.width / 2;
    const fx = p.forwardX, fz = p.forwardZ;
    const rx = -fz, rz = fx;
    const at = (f: number, r: number) => {
      const x = p.x + fx * f + rx * r;
      const z = p.z + fz * f + rz * r;
      let min = 3;
      for (const box of this.lot.obstacles) min = Math.min(min, Collision.pointToBox(x, z, box));
      return Math.round(min * 100) / 100;
    };
    return {
      frontLeft: at(hl, -hw),
      front: at(hl + 0.05, 0),
      frontRight: at(hl, hw),
      rearLeft: at(-hl, -hw),
      rear: at(-hl - 0.05, 0),
      rearRight: at(-hl, hw),
    };
  }

  fillSnapshot(snap: GameSnapshot): void {
    snap.parking = this.status ?? null;
    snap.speedLimitKmh = 10;
    snap.slopePercent = Math.round(this.lot.layout.grade * 100);
    const s = this.status;
    if (!s || this.done) {
      snap.tip = this.done ? 'חניה מושלמת! 🎉' : null;
    } else if (s.distanceM < 1.5 && s.curbCm !== null && s.curbCm > 40) {
      snap.tip = `רחוק מדי מהמדרכה (${s.curbCm} ס״מ). החוק: עד 40 ס״מ`;
    } else if (s.distanceM < 1.5 && s.wheelsTurnedOk === false) {
      snap.tip = 'בעלייה: סובב את הגלגלים שמאלה (הרחק מהמדרכה) והשאר את ההגה כך';
    } else if (s.distanceM < 1.2 && s.angleErrorDeg > 10) {
      snap.tip = `ישר את הרכב — סטייה של ${s.angleErrorDeg}°`;
    } else {
      snap.tip = this.ctx.input.state.gear === 'R' ? 'הילוך אחורי — הסתכל במצלמה ובחיישנים' : 'לחץ R להילוך אחורי · C למבט מלמעלה';
    }
  }

  dispose(): void {
    this.lot.dispose();
  }
}
