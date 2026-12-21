import type { DrivingEventId } from './events/EventCatalog';
import * as THREE from 'three';
import { SoundEngine } from '../audio/SoundEngine';
import type { GameSettings, GameSnapshot, ShiftReport } from '../types';
import { CameraRig } from './core/CameraRig';
import { Emitter } from './core/Emitter';
import { InputManager } from './core/InputManager';
import { ScoreKeeper } from './core/ScoreKeeper';
import { ArenaMode } from './modes/ArenaMode';
import { DrivingMode } from './modes/DrivingMode';
import type { GameEvents, GameMode, ModeContext } from './modes/GameMode';
import { ParkingMode } from './modes/ParkingMode';
import { PlayerCar } from './vehicles/PlayerCar';
import { CAR_COLORS, VEHICLES } from './vehicles/VehicleSpecs';
import { Environment } from './world/Environment';
import { RenderPipeline } from './render/RenderPipeline';

/**
 * Game — ה"מנצח על התזמורת".
 *
 *   ┌──────────── Game ────────────┐
 *   │  RenderPipeline + Scene +    │
 *   │  Camera (ציור פוטוריאליסטי)  │
 *   │  InputManager  (קלט)         │
 *   │  PlayerCar     (הרכב שלנו)   │
 *   │  Environment   (שמיים/מזג)   │
 *   │  GameMode      (נהיגה/חניה/  │
 *   │                 זירה)        │
 *   │  ScoreKeeper   (ניקוד)       │
 *   │  SoundEngine   (צלילים)      │
 *   └──────────────────────────────┘
 *
 * הלולאה (בכל פריים):
 *   קלט → פיזיקת רכב → לוגיקת המצב → מצלמה → ציור → שליחת נתונים ל-HUD
 *
 * React יוצר Game אחד, מאזין ל-onSnapshot ול-events, וקורא ל-dispose() ביציאה.
 */
export class Game {
  readonly events = new Emitter<GameEvents>();
  readonly input = new InputManager();
  readonly sound = new SoundEngine();
  readonly score = new ScoreKeeper();

  private renderer: THREE.WebGLRenderer;
  private pipeline: RenderPipeline;
  private scene = new THREE.Scene();
  private rig: CameraRig;
  private car: PlayerCar;
  private env: Environment;
  private mode: GameMode;
  private clock = new THREE.Clock();
  private frame = 0;
  private paused = false;
  private snapshotTimer = 0;
  private snapshotListeners = new Set<(s: GameSnapshot) => void>();
  private resizeObserver: ResizeObserver;

  constructor(private container: HTMLElement, readonly settings: GameSettings) {
    // ── ציור ──
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    container.appendChild(this.renderer.domElement);
    this.rig = new CameraRig(1);
    this.pipeline = new RenderPipeline(this.renderer, this.scene, this.rig.camera, settings.graphics ?? 'auto');
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();

    // ── עולם ──
    this.env = new Environment(this.scene, settings.weather, this.renderer);
    this.pipeline.setExposure(this.env.exposure);
    const applyQuality = () => this.env.setShadowQuality(this.pipeline.level.shadowMap, this.pipeline.level.shadowRange);
    applyQuality();
    this.pipeline.onQuality = applyQuality;
    this.car = new PlayerCar(this.scene, VEHICLES[settings.vehicle], CAR_COLORS[settings.color].hex);
    this.car.setHeadlights(this.env.isDark || settings.weather === 'fog' || settings.weather === 'rain');
    this.car.onBlinkTick = (on) => this.sound.blinkerTick(on);

    // ── צלילים ──
    this.sound.setEnabled(settings.sound);
    this.sound.startEngine();
    this.score.onViolation = () => this.sound.error();

    // ── מצב משחק ──
    const ctx: ModeContext = {
      scene: this.scene,
      car: this.car,
      input: this.input,
      score: this.score,
      sound: this.sound,
      events: this.events,
      settings,
      environment: this.env,
    };
    this.mode = Game.createMode(ctx);
    this.mode.start();
    if (settings.mode === 'parking') this.rig.view = 'top';

    // ── קלט "חד פעמי" ──
    this.input.onAction = (action) => {
      if (action === 'camera') this.events.emit('cameraChanged', this.rig.cycle());
      if (action === 'pause') this.setPaused(!this.paused);
      if (action === 'gear') this.input.toggleGear(this.car.physics.speedKmh);
      if (action === 'horn') this.sound.horn();
    };

    this.loop();
  }

  /** "מפעל" קטן: בוחר את מחלקת המצב לפי ההגדרות */
  private static createMode(ctx: ModeContext): GameMode {
    switch (ctx.settings.mode) {
      case 'driving':
        return new DrivingMode(ctx);
      case 'parking':
        return new ParkingMode(ctx);
      case 'arena':
        return new ArenaMode(ctx);
    }
  }

  // ───────── API ל-React ─────────

  onSnapshot(fn: (s: GameSnapshot) => void): () => void {
    this.snapshotListeners.add(fn);
    return () => this.snapshotListeners.delete(fn);
  }

  setPaused(paused: boolean): void {
    if (this.paused === paused) return;
    this.paused = paused;
    this.input.setEnabled(!paused);
    if (paused) {
      this.sound.updateEngine(0, 0);
      this.sound.setSiren(0);
    }
    this.events.emit('paused', paused);
  }

  get isPaused(): boolean {
    return this.paused;
  }

  restart(): void {
    this.mode.restart();
    this.rig.snap();
    this.setPaused(false);
  }

  /** אחרי עצירת בטיחות: הרכב חוזר לנקודה בטוחה (עומד) והנסיעה ממשיכה */
  safeRewind(): void {
    this.mode.rewindToSafety?.();
    this.rig.snap();
    this.setPaused(false);
  }

  cycleCamera(): void {
    this.events.emit('cameraChanged', this.rig.cycle());
  }

  /** דוח המשמרת (בקריירה ובטסט), או null בנהיגה חופשית */
  shiftReport(): ShiftReport | null {
    return this.mode.report?.() ?? null;
  }

  toggleHazard(): void {
    this.input.toggleHazard();
  }

  toggleSiren(): void {
    this.input.toggleSiren();
  }

  /** ⚡ אירוע דרך (בנהיגה חופשית) */
  requestEvent(id?: DrivingEventId): void {
    this.mode.requestEvent?.(id);
  }

  toggleGear(): void {
    this.input.toggleGear(this.car.physics.speedKmh);
  }

  setSoundEnabled(on: boolean): void {
    this.sound.setEnabled(on);
    if (on) this.sound.startEngine();
  }

  dispose(): void {
    cancelAnimationFrame(this.frame);
    this.resizeObserver.disconnect();
    this.input.dispose();
    this.sound.stopEngine();
    this.sound.stopSiren();
    this.events.clear();
    this.snapshotListeners.clear();
    this.mode.dispose();
    this.car.dispose();
    this.env.dispose();
    this.pipeline.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  // ───────── הלולאה ─────────

  private loop = () => {
    this.frame = requestAnimationFrame(this.loop);
    // dt מוגבל — אם הלשונית הייתה ברקע לא "נקפוץ" קדימה
    const dt = Math.min(this.clock.getDelta(), 1 / 20);

    if (!this.paused) {
      this.input.update(dt);
      this.mode.filterInput?.(this.input.state);
      this.score.tick(dt);
      this.car.update(dt, this.input.state, this.mode.surfaceAt);
      this.mode.update(dt);
      this.sound.updateEngine(this.rpm01(), this.input.state.throttle);
    }

    this.rig.update(dt, this.car);
    this.env.update(dt, this.car.position);
    this.pipeline.render(dt);

    // שולחים נתונים ל-React רק 12 פעמים בשנייה (חוסך רינדורים)
    this.snapshotTimer -= dt;
    if (this.snapshotTimer <= 0) {
      this.snapshotTimer = 1 / 12;
      this.emitSnapshot();
    }
  };

  /** סל"ד מדומה: עולה עם המהירות ו"קופץ" בכל החלפת הילוך */
  private rpm01(): number {
    const kmh = this.car.physics.speedKmh;
    const gears = [0, 20, 40, 65, 95, 130, 999];
    let g = 1;
    while (kmh > gears[g]) g++;
    const lo = gears[g - 1];
    const hi = Math.min(gears[g], 200);
    const within = (kmh - lo) / Math.max(1, hi - lo);
    return Math.min(1, 0.15 + within * 0.75 + this.input.state.throttle * 0.1);
  }

  private emitSnapshot(): void {
    const p = this.car.physics;
    const s = this.input.state;
    const snap: GameSnapshot = {
      speedKmh: Math.round(p.speedKmh),
      speedLimitKmh: 50,
      gear: s.gear,
      rpm01: this.rpm01(),
      distanceKm: p.odometer / 1000,
      leftSignal: s.leftSignal,
      rightSignal: s.rightSignal,
      lightAhead: null,
      roundaboutAhead: null,
      hazard: s.hazard,
      fuelPercent: null,
      stationAheadM: null,
      refueling: false,
      alert: null,
      score: this.score.score,
      violations: this.score.violations.slice(0, 6),
      parking: null,
      arena: null,
      slopePercent: 0,
      tip: null,
      mission: null,
      map: null,
      shift: null,
      examiner: null,
      voice: null,
      streetHe: null,
      radar: [],
      emergency: null,
      event: null,
      eventDebrief: null,
      eventsOn: false,
    };
    this.mode.fillSnapshot(snap);
    this.snapshotListeners.forEach((fn) => fn(snap));
  }

  private resize(): void {
    const w = this.container.clientWidth || 1;
    const h = this.container.clientHeight || 1;
    this.pipeline.setSize(w, h);
    this.rig.resize(w / h);
  }
}
