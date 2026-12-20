import * as THREE from 'three';
import type { ArenaDrill, ArenaStatus, GameSnapshot } from '../../types';
import { STORAGE_KEYS, Storage } from '../core/Storage';
import { Textures, tileUVs } from '../world/Textures';
import type { GameMode, ModeContext } from './GameMode';

/** קונוס תנועה — יכול "להיפגע" ולהתהפך */
class Cone {
  readonly mesh: THREE.Group;
  knocked = false;
  private fall = 0;
  private fallDir = 1;

  constructor(readonly x: number, readonly z: number, geo: THREE.BufferGeometry, mat: THREE.Material, stripeMat: THREE.Material, stripeGeo: THREE.BufferGeometry) {
    this.mesh = new THREE.Group();
    const body = new THREE.Mesh(geo, mat);
    body.position.y = 0.38;
    body.castShadow = true;
    const stripe = new THREE.Mesh(stripeGeo, stripeMat);
    stripe.position.y = 0.45;
    this.mesh.add(body, stripe);
    this.mesh.position.set(x, 0, z);
  }

  hit(fromX: number): void {
    this.knocked = true;
    this.fallDir = fromX < this.x ? -1 : 1;
  }

  update(dt: number): void {
    if (this.knocked && this.fall < Math.PI / 2) {
      this.fall = Math.min(Math.PI / 2, this.fall + dt * 6);
      this.mesh.rotation.z = -this.fallDir * this.fall;
    }
  }
}

interface ArenaRecords {
  slalom?: number;
  moose?: number;
  wetBrake?: number;
}

const DRILL_INFO: Record<ArenaDrill, { titleHe: string; introHe: string }> = {
  slalom: { titleHe: 'סלאלום', introHe: 'עבור בין הקונוסים לסירוגין: הראשון משמאלך, השני מימינך...' },
  moose: { titleHe: 'מבחן האייל', introHe: 'הגע ל-50 קמ״ש לפחות, התחמק שמאלה וחזור לנתיב — בלי לפגוע בקונוסים' },
  wetBrake: { titleHe: 'בלימה על כביש רטוב', introHe: 'האץ ל-60 קמ״ש ובלום עד עצירה מלאה מיד כשאתה עובר את הקו הלבן' },
};

/**
 * ArenaMode — זירת אימון לתרגילי בטיחות אקטיבית עם שעון ושיאים אישיים.
 */
export class ArenaMode implements GameMode {
  private group = new THREE.Group();
  private cones: Cone[] = [];
  private drill: ArenaDrill;
  private phase: ArenaStatus['phase'] = 'ready';
  private time = 0;
  private message = '';
  private gatesPassed = 0;
  private gateCones: Cone[] = []; // קונוסי הסלאלום שצריך לעקוף
  private prevZ = 0;
  private brakeStartZ: number | null = null;
  private stoppingDist: number | null = null;
  private records: ArenaRecords;
  private disposables: { dispose(): void }[] = [];

  constructor(private ctx: ModeContext) {
    this.drill = ctx.settings.drill;
    this.records = Storage.load<ArenaRecords>(Storage.studentKey(STORAGE_KEYS.arenaRecords), {});
  }

  start(): void {
    const ground = new THREE.Mesh(this.track(tileUVs(new THREE.PlaneGeometry(200, 500), 50, 125)), this.track(new THREE.MeshStandardMaterial({ map: Textures.asphalt(), roughness: 0.9, color: this.drill === 'wetBrake' ? 0x8899aa : 0xffffff, metalness: this.drill === 'wetBrake' ? 0.3 : 0 })));
    ground.rotation.x = -Math.PI / 2;
    ground.position.z = -100;
    ground.receiveShadow = true;
    this.group.add(ground);
    this.buildCourse();
    this.ctx.scene.add(this.group);
    this.restart();
  }

  restart(): void {
    const startZ = { slalom: 12, moose: 85, wetBrake: 60 }[this.drill];
    this.ctx.car.place(this.drill === 'slalom' ? -2.2 : 0, startZ, 0, this.surfaceAt);
    this.ctx.input.reset();
    this.prevZ = startZ;
    this.phase = 'ready';
    this.time = 0;
    this.gatesPassed = 0;
    this.brakeStartZ = null;
    this.stoppingDist = null;
    this.message = DRILL_INFO[this.drill].introHe;
    // מעמידים מחדש את כל הקונוסים
    for (const c of this.cones) c.mesh.removeFromParent();
    this.cones = [];
    this.gateCones = [];
    this.buildCones();
  }

  surfaceAt = () => ({
    y: 0,
    grade: 0,
    grip: this.drill === 'wetBrake' ? 0.55 : this.ctx.environment.preset.grip,
    offRoad: false,
  });

  update(dt: number): void {
    const { car, score, sound } = this.ctx;
    const p = car.physics;
    for (const c of this.cones) c.update(dt);

    // פגיעה בקונוס
    for (const c of this.cones) {
      if (c.knocked) continue;
      if (this.distToCar(c.x, c.z) < 0.25) {
        c.hit(p.x);
        sound.error();
        score.report('cone', 'פגעת בקונוס', 0.2);
        if (this.phase === 'running' && this.drill !== 'slalom') this.finish(false, 'פגעת בקונוס — נסה שוב');
      }
    }

    if (this.phase === 'running') this.time += dt;

    if (this.drill === 'slalom') this.updateSlalom();
    if (this.drill === 'moose') this.updateMoose();
    if (this.drill === 'wetBrake') this.updateWetBrake();
    this.prevZ = p.z;
  }

  // ───────── התרגילים ─────────

  private crossed(z: number): boolean {
    const pz = this.ctx.car.physics.z;
    return this.prevZ > z && pz <= z;
  }

  private updateSlalom(): void {
    const p = this.ctx.car.physics;
    if (this.phase === 'ready' && this.crossed(0)) {
      this.phase = 'running';
      this.message = 'קדימה! שמאל-ימין-שמאל...';
    }
    if (this.phase !== 'running') return;
    this.gateCones.forEach((c, i) => {
      if (this.crossed(c.z)) {
        const shouldBeLeft = i % 2 === 0; // הקונוס הראשון — עוקפים משמאלו
        const isLeft = p.x < c.x;
        if (shouldBeLeft === isLeft) this.gatesPassed++;
        else this.finish(false, `קונוס ${i + 1}: עקפת מהצד הלא נכון`);
      }
    });
    const finishZ = this.gateCones[this.gateCones.length - 1].z - 15;
    if (this.phase === 'running' && this.crossed(finishZ)) {
      const hits = this.cones.filter((c) => c.knocked).length;
      if (hits > 0) this.finish(false, `סיימת עם ${hits} פגיעות בקונוסים`);
      else this.finish(true, `מצוין! ${this.time.toFixed(2)} שניות`, 'slalom', this.time, 'lower');
    }
  }

  private updateMoose(): void {
    const p = this.ctx.car.physics;
    if (this.phase === 'ready' && this.crossed(-8)) {
      if (p.speedKmh < 50) {
        this.finish(false, `נכנסת ב-${Math.round(p.speedKmh)} קמ״ש — צריך לפחות 50`);
        return;
      }
      this.phase = 'running';
      this.message = 'התחמק עכשיו!';
    }
    if (this.phase === 'running' && this.crossed(-78)) {
      this.finish(true, `עברת את מבחן האייל! (${this.time.toFixed(2)} ש׳)`, 'moose', this.time, 'lower');
    }
  }

  private updateWetBrake(): void {
    const p = this.ctx.car.physics;
    const LINE = -150;
    if (this.phase === 'ready' && this.crossed(LINE)) {
      if (p.speedKmh < 60) {
        this.finish(false, `חצית את הקו ב-${Math.round(p.speedKmh)} קמ״ש — צריך לפחות 60`);
        return;
      }
      this.phase = 'running';
      this.brakeStartZ = LINE;
      this.message = 'בלום! בלום! בלום!';
    }
    if (this.phase === 'running' && this.brakeStartZ !== null) {
      this.stoppingDist = Math.max(0, this.brakeStartZ - p.z);
      if (Math.abs(p.speed) < 0.1) {
        const d = this.stoppingDist;
        if (d <= 35) this.finish(true, `עצרת אחרי ${d.toFixed(1)} מ׳ — שים לב כמה הכביש הרטוב מאריך את הבלימה!`, 'wetBrake', d, 'lower');
        else this.finish(false, `מרחק בלימה ${d.toFixed(1)} מ׳ — ארוך מדי. בלמת מאוחר?`);
      }
    }
  }

  private finish(passed: boolean, msg: string, recordKey?: keyof ArenaRecords, value?: number, better?: 'lower'): void {
    if (this.phase === 'passed' || this.phase === 'failed') return;
    this.phase = passed ? 'passed' : 'failed';
    this.message = msg;
    if (passed && recordKey && value !== undefined && better) {
      const prev = this.records[recordKey];
      if (prev === undefined || value < prev) {
        this.records[recordKey] = value;
        Storage.save(Storage.studentKey(STORAGE_KEYS.arenaRecords), this.records);
        this.message += ' · שיא אישי חדש! 🏆';
      }
      this.ctx.score.reward(150);
    }
    if (passed) this.ctx.sound.success();
    this.ctx.events.emit('drillDone', { passed, messageHe: this.message });
  }

  // ───────── בנייה ─────────

  private coneParts?: { geo: THREE.BufferGeometry; mat: THREE.Material; stripeMat: THREE.Material; stripeGeo: THREE.BufferGeometry };

  private addCone(x: number, z: number): Cone {
    if (!this.coneParts) {
      this.coneParts = {
        geo: this.track(new THREE.ConeGeometry(0.22, 0.76, 14)),
        mat: this.track(new THREE.MeshStandardMaterial({ color: 0xff6a00, roughness: 0.6 })),
        stripeMat: this.track(new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x555555 })),
        stripeGeo: this.track(new THREE.CylinderGeometry(0.13, 0.155, 0.1, 14)),
      };
    }
    const k = this.coneParts;
    const cone = new Cone(x, z, k.geo, k.mat, k.stripeMat, k.stripeGeo);
    this.group.add(cone.mesh);
    this.cones.push(cone);
    return cone;
  }

  /** קווים קבועים על הרצפה */
  private buildCourse(): void {
    const paint = this.track(new THREE.MeshStandardMaterial({ color: 0xffffff }));
    const addLine = (z: number, width: number, color?: number) => {
      const m = new THREE.Mesh(this.track(new THREE.BoxGeometry(width, 0.02, 0.5)), color ? this.track(new THREE.MeshStandardMaterial({ color })) : paint);
      m.position.set(0, 0.02, z);
      this.group.add(m);
    };
    if (this.drill === 'slalom') {
      addLine(0, 10, 0x22c55e);
      addLine(-20 - 6 * 14 - 15, 10, 0xef4444);
    }
    if (this.drill === 'moose') {
      addLine(-8, 4, 0x22c55e);
      addLine(-78, 4, 0xef4444);
    }
    if (this.drill === 'wetBrake') addLine(-150, 5);
  }

  private buildCones(): void {
    if (this.drill === 'slalom') {
      for (let i = 0; i < 7; i++) this.gateCones.push(this.addCone(0, -20 - i * 14));
    }
    if (this.drill === 'moose') {
      // נתיב כניסה, נתיב התחמקות (שמאלה), נתיב חזרה
      const lane = (cx: number, zFrom: number, zTo: number, half: number) => {
        for (let z = zFrom; z >= zTo; z -= 3) {
          this.addCone(cx - half, z);
          this.addCone(cx + half, z);
        }
      };
      lane(0, -8, -20, 1.5);
      lane(-3.6, -34, -44, 1.6);
      lane(0, -60, -78, 1.6);
    }
    if (this.drill === 'wetBrake') {
      for (let z = -100; z >= -230; z -= 10) {
        this.addCone(-2.4, z);
        this.addCone(2.4, z);
      }
    }
  }

  private distToCar(x: number, z: number): number {
    // מרחק מנקודה למלבן של הרכב (במערכת הצירים של הרכב)
    const { car } = this.ctx;
    const p = car.physics;
    const dx = x - p.x, dz = z - p.z;
    const f = dx * p.forwardX + dz * p.forwardZ;
    const r = dx * -p.forwardZ + dz * p.forwardX;
    const ox = Math.max(0, Math.abs(r) - car.spec.width / 2);
    const oz = Math.max(0, Math.abs(f) - car.spec.length / 2);
    return Math.hypot(ox, oz);
  }

  private track<T extends { dispose(): void }>(x: T): T {
    this.disposables.push(x);
    return x;
  }

  // ───────── HUD ─────────

  fillSnapshot(snap: GameSnapshot): void {
    const best = { slalom: this.records.slalom, moose: this.records.moose, wetBrake: this.records.wetBrake }[this.drill];
    snap.speedLimitKmh = this.drill === 'wetBrake' ? 60 : this.drill === 'moose' ? 50 : 40;
    snap.arena = {
      drill: this.drill,
      phase: this.phase,
      timeSec: this.time,
      conesHit: this.cones.filter((c) => c.knocked).length,
      gatesPassed: this.gatesPassed,
      gatesTotal: this.gateCones.length,
      stoppingDistM: this.stoppingDist,
      messageHe: this.message,
      bestHe: best === undefined ? null : this.drill === 'wetBrake' ? `${best.toFixed(1)} מ׳` : `${best.toFixed(2)} ש׳`,
    };
    snap.tip = null;
    const p = this.ctx.car.physics;
    snap.radar = this.cones
      .filter((c) => !c.knocked && Math.abs(c.z - p.z) < 60)
      .map((c) => {
        const dx = c.x - p.x, dz = c.z - p.z;
        return { x: dx * -p.forwardZ + dz * p.forwardX, z: dx * p.forwardX + dz * p.forwardZ, kind: 'cone' as const };
      });
  }

  dispose(): void {
    this.group.removeFromParent();
    this.disposables.forEach((d) => d.dispose());
  }
}

export { DRILL_INFO };
