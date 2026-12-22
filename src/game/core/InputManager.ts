import type { DriverInput } from '../../types';

/** מה שמגיע מכפתורי המגע במסך (טלפון / טאבלט) */
export interface TouchState {
  throttle: boolean;
  brake: boolean;
  steer: number; // -1..1
}

/**
 * InputManager — אוסף קלט ממקלדת, ממסך מגע ומג'ויסטיק (Gamepad)
 * ומאחד הכול לאובייקט אחד: DriverInput.
 *
 * מקשים:
 *   ↑ / W  גז          ↓ / S / רווח  בלם
 *   ← → / A D  הגה     R  החלפת הילוך D/R
 *   Q / E  איתות שמאל/ימין   X  אורות מצוקה   C  מצלמה   P / Esc  השהיה
 *   V  סירנה ואורות (רק ברכב ביטחון, בשלב הבונוס)
 */
export class InputManager {
  readonly state: DriverInput = {
    throttle: 0,
    brake: 0,
    steer: 0,
    gear: 'D',
    leftSignal: false,
    rightSignal: false,
    hazard: false,
  };

  /** סירנה + אורות מהבהבים (רכב ביטחון). המצב (DrivingMode) מחליט אם יש ברכב סירנה */
  siren = false;

  /** פעולות "חד פעמיות" (לחיצה) שהמשחק מאזין להן */
  onAction: ((action: 'camera' | 'pause' | 'gear' | 'horn') => void) | null = null;

  private keys = new Set<string>();
  private touch: TouchState = { throttle: false, brake: false, steer: 0 };
  private keyboardSteer = 0;
  private prevPadButtons: boolean[] = [];
  private enabled = true;

  constructor() {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) this.keys.clear();
  }

  setTouch(touch: Partial<TouchState>): void {
    Object.assign(this.touch, touch);
  }

  toggleSignal(side: 'left' | 'right'): void {
    if (side === 'left') {
      this.state.leftSignal = !this.state.leftSignal;
      this.state.rightSignal = false;
    } else {
      this.state.rightSignal = !this.state.rightSignal;
      this.state.leftSignal = false;
    }
  }

  /** אורות מצוקה — לא תלויים באיתות */
  toggleHazard(): void {
    this.state.hazard = !this.state.hazard;
  }

  toggleSiren(): void {
    this.siren = !this.siren;
  }

  cancelSignals(): void {
    this.state.leftSignal = false;
    this.state.rightSignal = false;
  }

  /** מחליף הילוך — מותר רק כשהרכב כמעט עומד (כמו ברכב אמיתי) */
  toggleGear(currentSpeedKmh: number): boolean {
    if (currentSpeedKmh > 3) return false;
    this.state.gear = this.state.gear === 'D' ? 'R' : 'D';
    return true;
  }

  reset(): void {
    Object.assign(this.state, { throttle: 0, brake: 0, steer: 0, gear: 'D', leftSignal: false, rightSignal: false, hazard: false });
    this.siren = false;
    this.keyboardSteer = 0;
    this.keys.clear();
  }

  /** נקרא בכל פריים — מחשב את הקלט הסופי */
  update(dt: number): void {
    const k = (...codes: string[]) => codes.some((c) => this.keys.has(c));

    // הגה מהמקלדת: עולה בהדרגה (לא קופץ ישר ל-100%) כדי לאפשר היגוי עדין
    const want = (k('ArrowRight', 'KeyD') ? 1 : 0) - (k('ArrowLeft', 'KeyA') ? 1 : 0);
    if (want !== 0) {
      this.keyboardSteer += want * 2.6 * dt;
      if (Math.sign(this.keyboardSteer) !== want) this.keyboardSteer += want * 4 * dt; // החזרה מהירה בשינוי כיוון
    } else {
      const back = Math.min(Math.abs(this.keyboardSteer), 3.5 * dt);
      this.keyboardSteer -= Math.sign(this.keyboardSteer) * back;
    }
    this.keyboardSteer = Math.max(-1, Math.min(1, this.keyboardSteer));

    let throttle = k('ArrowUp', 'KeyW') || this.touch.throttle ? 1 : 0;
    let brake = k('ArrowDown', 'KeyS', 'Space') || this.touch.brake ? 1 : 0;
    let steer = this.touch.steer !== 0 ? this.touch.steer : this.keyboardSteer;

    // ג'ויסטיק (אם מחובר) — דורס את המקלדת כשנוגעים בו
    const pad = this.readGamepad();
    if (pad) {
      if (Math.abs(pad.steer) > 0.08) steer = pad.steer;
      throttle = Math.max(throttle, pad.throttle);
      brake = Math.max(brake, pad.brake);
    }

    if (!this.enabled) {
      throttle = 0;
      brake = 0;
    }
    this.state.throttle = throttle;
    this.state.brake = brake;
    this.state.steer = steer;
  }

  dispose(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
  }

  // ───────── פנימי ─────────

  private handleKeyDown = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement) return;
    if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
    if (e.repeat) return;
    this.keys.add(e.code);
    if (!this.enabled && e.code !== 'KeyP' && e.code !== 'Escape') return;
    switch (e.code) {
      case 'KeyQ': this.toggleSignal('left'); break;
      case 'KeyE': this.toggleSignal('right'); break;
      case 'KeyX': this.toggleHazard(); break;
      case 'KeyV': this.toggleSiren(); break;
      case 'KeyC': this.onAction?.('camera'); break;
      case 'KeyR': this.onAction?.('gear'); break;
      case 'KeyH': this.onAction?.('horn'); break;
      case 'KeyP':
      case 'Escape': this.onAction?.('pause'); break;
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private handleBlur = () => {
    this.keys.clear();
  };

  private readGamepad(): { steer: number; throttle: number; brake: number } | null {
    const pads = navigator.getGamepads?.() ?? [];
    const pad = Array.from(pads).find((p) => p && p.connected);
    if (!pad) return null;
    const pressed = pad.buttons.map((b) => b.pressed);
    const justPressed = (i: number) => pressed[i] && !this.prevPadButtons[i];
    if (justPressed(4)) this.toggleSignal('left'); // LB
    if (justPressed(5)) this.toggleSignal('right'); // RB
    if (justPressed(3)) this.onAction?.('camera'); // Y
    if (justPressed(1)) this.toggleHazard(); // B
    if (justPressed(2)) this.onAction?.('gear'); // X
    if (justPressed(9)) this.onAction?.('pause'); // Start
    this.prevPadButtons = pressed;
    return {
      steer: pad.axes[0] ?? 0,
      throttle: pad.buttons[7]?.value ?? 0, // RT
      brake: pad.buttons[6]?.value ?? 0, // LT
    };
  }
}
