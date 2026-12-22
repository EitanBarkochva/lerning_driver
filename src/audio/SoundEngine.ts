/**
 * SoundEngine — כל הצלילים נוצרים בקוד (Web Audio), בלי קבצי שמע.
 *
 *  - מנוע: מתנד "שן מסור" עם מסנן, שהתדר שלו עולה עם הסל"ד
 *  - טיק-טק של איתות
 *  - צפצוף חיישני חניה (מהיר יותר ככל שמתקרבים)
 *  - צלילי התנגשות, הצלחה, טעות וצופר
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private beepTimer = 0;
  private sirenOsc: OscillatorNode | null = null;
  private sirenLfo: OscillatorNode | null = null;
  private sirenGain: GainNode | null = null;
  enabled = true;

  /** דפדפנים מאפשרים להשמיע קול רק אחרי פעולת משתמש — לכן מאתחלים "בעצלתיים" */
  private ensure(): AudioContext | null {
    if (!this.enabled) return null;
    if (!this.ctx) {
      try {
        this.ctx = new AudioContext();
      } catch {
        return null;
      }
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    return this.ctx;
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    if (!on) {
      this.stopEngine();
      this.setSiren(0);
    }
    if (this.master) this.master.gain.value = on ? 0.5 : 0;
  }

  // ───────── מנוע ─────────

  startEngine(): void {
    const ctx = this.ensure();
    if (!ctx || !this.master || this.engineOsc) return;
    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 400;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(this.engineFilter).connect(this.engineGain).connect(this.master);
    this.engineOsc.start();
  }

  /** rpm01: 0..1, load: 0..1 (כמה לוחצים על הגז) */
  updateEngine(rpm01: number, load: number): void {
    if (!this.ctx || !this.engineOsc || !this.engineGain || !this.engineFilter) return;
    const t = this.ctx.currentTime;
    this.engineOsc.frequency.setTargetAtTime(38 + rpm01 * 120, t, 0.08);
    this.engineFilter.frequency.setTargetAtTime(300 + rpm01 * 900 + load * 400, t, 0.1);
    this.engineGain.gain.setTargetAtTime(0.05 + load * 0.06 + rpm01 * 0.04, t, 0.1);
  }

  stopEngine(): void {
    if (this.engineOsc) {
      try {
        this.engineOsc.stop();
      } catch {
        // כבר נעצר
      }
      this.engineOsc.disconnect();
    }
    this.engineOsc = null;
    this.engineGain = null;
    this.engineFilter = null;
  }

  // ───────── סירנה ─────────

  /**
   * סירנה "מייללת" (wail): מתנד שהתדר שלו עולה ויורד (LFO איטי).
   * volume01: 0 = שקט (מכבה), אחרת עוצמה לפי המרחק מהאמבולנס.
   */
  setSiren(volume01: number): void {
    if (volume01 <= 0.001) {
      if (this.sirenGain && this.ctx) this.sirenGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
      return;
    }
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    if (!this.sirenOsc) {
      this.sirenOsc = ctx.createOscillator();
      this.sirenOsc.type = 'triangle';
      this.sirenOsc.frequency.value = 950;
      this.sirenLfo = ctx.createOscillator();
      this.sirenLfo.type = 'sine';
      this.sirenLfo.frequency.value = 0.55;
      const depth = ctx.createGain();
      depth.gain.value = 330;
      this.sirenLfo.connect(depth).connect(this.sirenOsc.frequency);
      this.sirenGain = ctx.createGain();
      this.sirenGain.gain.value = 0;
      this.sirenOsc.connect(this.sirenGain).connect(this.master);
      this.sirenOsc.start();
      this.sirenLfo.start();
    }
    this.sirenGain!.gain.setTargetAtTime(Math.min(1, volume01) * 0.09, ctx.currentTime, 0.08);
  }

  stopSiren(): void {
    for (const o of [this.sirenOsc, this.sirenLfo]) {
      try {
        o?.stop();
      } catch {
        // כבר נעצר
      }
      o?.disconnect();
    }
    this.sirenOsc = null;
    this.sirenLfo = null;
    this.sirenGain = null;
  }

  // ───────── אפקטים קצרים ─────────

  private tone(freq: number, duration: number, type: OscillatorType = 'sine', volume = 0.2, when = 0): void {
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    const t = ctx.currentTime + when;
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    osc.connect(gain).connect(this.master);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  blinkerTick(on: boolean): void {
    this.tone(on ? 1800 : 1300, 0.03, 'square', 0.05);
  }

  /** נקרא בכל פריים עם המרחק למכשול הקרוב (מטרים) */
  parkingBeep(dt: number, distM: number): void {
    if (distM > 1.6) {
      this.beepTimer = 0;
      return;
    }
    const interval = distM < 0.35 ? 0.09 : 0.1 + distM * 0.35;
    this.beepTimer -= dt;
    if (this.beepTimer <= 0) {
      this.tone(2200, distM < 0.35 ? 0.08 : 0.06, 'sine', 0.12);
      this.beepTimer = interval;
    }
  }

  crash(): void {
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    // רעש לבן קצר = "בום"
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 0.3, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 2;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    const gain = ctx.createGain();
    gain.gain.value = 0.7;
    src.connect(filter).connect(gain).connect(this.master);
    src.start();
  }

  horn(): void {
    this.tone(415, 0.35, 'square', 0.08);
    this.tone(523, 0.35, 'square', 0.06);
  }

  success(): void {
    [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.18, 'triangle', 0.15, i * 0.09));
  }

  error(): void {
    this.tone(220, 0.25, 'sawtooth', 0.1);
    this.tone(180, 0.3, 'sawtooth', 0.1, 0.12);
  }

  chime(): void {
    this.tone(880, 0.2, 'sine', 0.12);
    this.tone(1320, 0.3, 'sine', 0.08, 0.08);
  }
}
