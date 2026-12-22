import * as THREE from 'three';
import { DIR_VEC, rightOf, type Dir } from '../missions/CityNavigator';
import { CarModel } from '../vehicles/CarModel';
import { VEHICLES } from '../vehicles/VehicleSpecs';
import type { HazardCar } from '../world/Hazards';
import type { EventProbe } from './EventDirector';

/** yaw של מי שנוסע בכיוון d */
const yawOf = (d: Dir) => (-d * Math.PI) / 2;

/** מסגרת רחוב: נקודת ייחוס על ציר הרחוב (ox, oz) וכיוון הנסיעה d. along קדימה, lat ימינה */
export interface StreetFrame {
  d: Dir;
  ox: number;
  oz: number;
  /** מיקום השחקן לאורך הרחוב */
  playerAlong: number;
  /** מרכז הנתיב של השחקן (lat) */
  laneLat: number;
  halfWidth: number;
  /** מרכז הנתיב הימני (הצמוד למדרכה) */
  curbLaneLat: number;
  /** כמה מטרים פנויים לפני הצומת הבא (along של קו העצירה) */
  stopAlong: number;
}

export interface PlayerLite {
  x: number;
  z: number;
  speed: number;
  length: number;
  width: number;
}

interface Prop {
  car: HazardCar;
  model: CarModel;
  frame: StreetFrame;
  along: number;
  lat: number;
}

/** מהירות ההליכה של הולך הרגל ומתי הוא "יוצא" (שניות לפני שהרכב מגיע) */
const PED_SPEED = 1.5;
const PED_LEAD_S = 2.3;
/** הרכב שבולם: כמה זמן "שיוט" לפני הבלימה, וכמה חזק בולם */
const LEAD_CRUISE_S = 6;
const LEAD_DECEL = 7.5;

/**
 * EventProps — האובייקטים שאירועי הדרך מוסיפים לעולם (ברחובות העיר):
 *   • רכב תקוע בנתיב, עם אורות מצוקה ומשולש אזהרה
 *   • מסחרית חונה שמסתירה הולך רגל — שיוצא לכביש כשמתקרבים
 *   • רכב שנכנס לפני השחקן ובולם פתאום
 */
export class EventProps {
  private root = new THREE.Group();
  private disposables: { dispose(): void }[] = [];
  private blink = 0;

  stuck: (Prop & { lamps: THREE.Mesh[]; age: number }) | null = null;
  van: Prop | null = null;
  ped: { mesh: THREE.Group; legs: THREE.Mesh[]; along: number; lat: number; state: 'hidden' | 'walking' | 'done'; hit: boolean; t: number } | null = null;
  lead: (Prop & { phase: 'cruise' | 'brake' | 'stop' | 'go'; t: number; cruise: number; swerveFrom: number | null; swerved: boolean }) | null = null;

  constructor(scene: THREE.Scene) {
    scene.add(this.root);
  }

  private point(f: StreetFrame, along: number, lat: number): { x: number; z: number } {
    const v = DIR_VEC[f.d], r = rightOf(f.d);
    return { x: f.ox + v.x * along + r.x * lat, z: f.oz + v.z * along + r.z * lat };
  }

  /** מיקום יחסית למסגרת: along קדימה, lat ימינה */
  frameOf(f: StreetFrame, x: number, z: number): { along: number; lat: number } {
    const v = DIR_VEC[f.d], r = rightOf(f.d);
    const dx = x - f.ox, dz = z - f.oz;
    return { along: dx * v.x + dz * v.z, lat: dx * r.x + dz * r.z };
  }

  private carAt(f: StreetFrame, spec: (typeof VEHICLES)['sedan'], color: number, along: number, lat: number, speed = 0): Prop {
    const model = this.track(new CarModel(spec, color));
    const pos = this.point(f, along, lat);
    const yaw = yawOf(f.d);
    model.root.position.set(pos.x, 0, pos.z);
    model.root.rotation.y = yaw;
    this.root.add(model.root);
    return { model, frame: f, along, lat, car: { x: pos.x, z: pos.z, yaw, length: spec.length, width: spec.width, speed } };
  }

  // ───────── רכב תקוע ─────────

  spawnStuck(f: StreetFrame, ahead: number): void {
    const spec = VEHICLES.sedan;
    const lat = f.curbLaneLat;
    const p = this.carAt(f, spec, 0x7c8796, f.playerAlong + ahead, lat);
    // אורות מצוקה: 4 פנסים כתומים בפינות
    const lampMat = this.track(new THREE.MeshStandardMaterial({ color: 0xff9a1f, emissive: 0xff8800, emissiveIntensity: 2 }));
    const lamps: THREE.Mesh[] = [];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const m = new THREE.Mesh(this.track(new THREE.SphereGeometry(0.11, 8, 6)), lampMat);
      m.position.set(sx * (spec.width / 2 - 0.05), spec.height * 0.45, sz * (spec.length / 2 + 0.02));
      p.model.root.add(m);
      lamps.push(m);
    }
    // מכסה מנוע פתוח (תקלה)
    const hood = new THREE.Mesh(this.track(new THREE.BoxGeometry(spec.width * 0.8, 0.05, spec.length * 0.28)), this.track(new THREE.MeshStandardMaterial({ color: 0x7c8796 })));
    hood.position.set(0, spec.height * 0.85, -spec.length * 0.36);
    hood.rotation.x = 0.9;
    p.model.root.add(hood);
    // משולש אזהרה 15 מ' מאחור
    this.triangle(this.point(f, p.along - spec.length / 2 - 15, lat), yawOf(f.d));
    this.stuck = { ...p, lamps, age: 0 };
  }

  private triangle(pos: { x: number; z: number }, yaw: number): void {
    const shape = new THREE.Shape();
    shape.moveTo(-0.35, 0);
    shape.lineTo(0.35, 0);
    shape.lineTo(0, 0.6);
    shape.closePath();
    const hole = new THREE.Path();
    hole.moveTo(-0.2, 0.08);
    hole.lineTo(0.2, 0.08);
    hole.lineTo(0, 0.42);
    hole.closePath();
    shape.holes.push(hole);
    const m = new THREE.Mesh(this.track(new THREE.ShapeGeometry(shape)), this.track(new THREE.MeshStandardMaterial({ color: 0xe11d2e, emissive: 0x880000, side: THREE.DoubleSide })));
    m.position.set(pos.x, 0.02, pos.z);
    m.rotation.y = yaw;
    this.root.add(m);
  }

  // ───────── מסחרית + הולך רגל ─────────

  spawnHidden(f: StreetFrame, ahead: number): void {
    const spec = VEHICLES.van;
    const lat = f.halfWidth - 0.55; // חצי על שפת הכביש
    this.van = this.carAt(f, spec, 0xe8e4d8, f.playerAlong + ahead, lat);
    const mesh = new THREE.Group();
    const shirt = this.track(new THREE.MeshStandardMaterial({ color: 0xef4444 }));
    const skin = this.track(new THREE.MeshStandardMaterial({ color: 0xd8a47f }));
    const pants = this.track(new THREE.MeshStandardMaterial({ color: 0x1e3a8a }));
    const body = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.2, 0.22, 0.55, 10)), shirt);
    body.position.y = 0.95;
    const head = new THREE.Mesh(this.track(new THREE.SphereGeometry(0.15, 12, 10)), skin);
    head.position.y = 1.36;
    const legs: THREE.Mesh[] = [];
    for (const sx of [-0.09, 0.09]) {
      const leg = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.12, 0.68, 0.14)), pants);
      leg.geometry.translate(0, -0.34, 0);
      leg.position.set(sx, 0.68, 0);
      mesh.add(leg);
      legs.push(leg);
    }
    mesh.add(body, head);
    const along = this.van.along + spec.length / 2 + 0.9;
    const pLat = f.halfWidth + 1.3;
    const pos = this.point(f, along, pLat);
    mesh.position.set(pos.x, 0, pos.z);
    // פונה אל הכביש (שמאלה מבחינת הנהג)
    mesh.rotation.y = yawOf(f.d) + Math.PI / 2;
    this.root.add(mesh);
    this.ped = { mesh, legs, along, lat: pLat, state: 'hidden', hit: false, t: 0 };
  }

  pedWorld(): { x: number; z: number } | null {
    if (!this.ped || this.ped.state !== 'walking') return null;
    return { x: this.ped.mesh.position.x, z: this.ped.mesh.position.z };
  }

  // ───────── רכב שבולם ─────────

  spawnLead(f: StreetFrame, gap: number, speed: number): void {
    const spec = VEHICLES.hatchback;
    const p = this.carAt(f, spec, 0x2563eb, f.playerAlong + gap, f.laneLat, speed);
    // השיוט נגמר אחרי 6 שניות, או 30 מ' לפני קו העצירה של הצומת
    this.lead = { ...p, phase: 'cruise', t: 0, cruise: speed, swerveFrom: null, swerved: false };
  }

  // ───────── כל פריים ─────────

  update(dt: number, player: PlayerLite, others: HazardCar[]): void {
    this.blink += dt;
    const on = Math.floor(this.blink * 2.4) % 2 === 0;
    if (this.stuck) {
      this.stuck.age += dt;
      for (const l of this.stuck.lamps) l.visible = on;
    }
    this.updatePed(dt, player);
    this.updateLead(dt, others);
  }

  private updatePed(dt: number, player: PlayerLite): void {
    const pd = this.ped;
    if (!pd || !this.van) return;
    const f = this.van.frame;
    const me = this.frameOf(f, player.x, player.z);
    const gap = pd.along - me.along - player.length / 2;
    if (pd.state === 'hidden') {
      const v = Math.max(3, Math.abs(player.speed));
      if (gap < v * PED_LEAD_S + 8 && gap > 3) pd.state = 'walking';
      return;
    }
    if (pd.state !== 'walking') return;
    pd.t += dt;
    // לא נכנס לתוך רכב שעומד בדרכו
    const next = pd.lat - PED_SPEED * dt;
    const carInPath = Math.abs(gap + player.length / 2) < player.length / 2 + 1.2 && Math.abs(me.lat - next) < player.width / 2 + 0.9;
    if (!pd.hit && !carInPath) pd.lat = next;
    const pos = this.point(f, pd.along, pd.lat);
    pd.mesh.position.set(pos.x, 0, pos.z);
    const swing = pd.hit || carInPath ? 0 : Math.sin(pd.t * 8) * 0.45;
    pd.legs[0].rotation.x = swing;
    pd.legs[1].rotation.x = -swing;
    if (pd.hit) pd.mesh.rotation.z = 1.2;
    if (pd.lat < -f.halfWidth - 1.5) {
      pd.state = 'done';
      pd.mesh.visible = false;
    }
  }

  private updateLead(dt: number, others: HazardCar[]): void {
    const L = this.lead;
    if (!L) return;
    L.t += dt;
    const f = L.frame;
    // רכבים לפניו (תנועה) — לא נכנס בהם
    let cap = Infinity;
    for (const o of others) {
      if (o === L.car) continue;
      const fo = this.frameOf(f, o.x, o.z);
      if (Math.abs(fo.lat - L.lat) > 2.2) continue;
      const g = fo.along - L.along - (o.length + L.car.length) / 2;
      if (g > 0 && g < 40) cap = Math.min(cap, Math.max(0, (g - 4) * 0.8));
    }
    const s = L.car;
    if (L.phase === 'cruise') {
      const nearStop = L.along > f.stopAlong - 30;
      if (L.t > LEAD_CRUISE_S || nearStop) {
        L.phase = 'brake';
        L.t = 0;
      }
      s.speed += Math.sign(L.cruise - s.speed) * Math.min(Math.abs(L.cruise - s.speed), 2 * dt);
    } else if (L.phase === 'brake') {
      s.speed = Math.max(0, s.speed - LEAD_DECEL * dt);
      if (s.speed === 0) {
        L.phase = 'stop';
        L.t = 0;
      }
    } else if (L.phase === 'stop') {
      if (L.t > 3) {
        L.phase = 'go';
        L.t = 0;
      }
    } else {
      s.speed = Math.min(14, s.speed + 2.5 * dt);
    }
    s.speed = Math.min(s.speed, cap === Infinity ? s.speed : cap);
    L.along += s.speed * dt;
    // לא נכנס לצומת: עוצר לפני קו העצירה עד שהאירוע נגמר
    if (L.along > f.stopAlong - L.car.length / 2) {
      L.along = f.stopAlong - L.car.length / 2;
      s.speed = 0;
    }
    const pos = this.point(f, L.along, L.lat);
    s.x = pos.x;
    s.z = pos.z;
    L.model.root.position.set(pos.x, 0, pos.z);
    L.model.rollWheels(s.speed * dt);
    L.model.setBrakeLights(L.phase === 'brake' || L.phase === 'stop');
  }

  // ───────── שאלות ─────────

  cars(): HazardCar[] {
    return [...(this.stuck ? [this.stuck.car] : []), ...(this.van ? [this.van.car] : []), ...(this.lead ? [this.lead.car] : [])];
  }

  /** מה האירוע "רואה": מרחק, מרווח צד, האם עברנו */
  probeStuck(player: PlayerLite): EventProbe {
    const s = this.stuck!;
    const me = this.frameOf(s.frame, player.x, player.z);
    const half = (s.car.length + player.length) / 2;
    const rel = s.along - me.along;
    const alongside = Math.abs(rel) < half;
    const sideGap = alongside ? s.lat - s.car.width / 2 - (me.lat + player.width / 2) : null;
    return { gap: rel - half, sideGap, passed: me.along - s.along > half + 3, gone: s.age > 55, speed: 0, flags: {} };
  }

  probeHidden(player: PlayerLite): EventProbe {
    const v = this.van!;
    const me = this.frameOf(v.frame, player.x, player.z);
    const pd = this.ped!;
    const half = (v.car.length + player.length) / 2;
    const passed = me.along - pd.along > player.length / 2 + 6;
    return {
      gap: v.along - me.along - half,
      sideGap: null,
      passed: passed && pd.state !== 'walking',
      gone: pd.state === 'done' && me.along > pd.along,
      speed: 0,
      flags: { pedOut: pd.state !== 'hidden', hit: pd.hit },
    };
  }

  probeLead(player: PlayerLite): EventProbe {
    const L = this.lead!;
    const me = this.frameOf(L.frame, player.x, player.z);
    const gap = L.along - me.along - (L.car.length + player.length) / 2;
    if (L.phase === 'brake' && L.swerveFrom === null) L.swerveFrom = me.lat;
    if (L.swerveFrom !== null && Math.abs(me.lat - L.swerveFrom) > 2.4) L.swerved = true;
    // נגמר: התרחק, נעקף, או המשיך לצומת (כאילו פנה)
    const atJunction = L.phase === 'go' && L.along >= L.frame.stopAlong - L.car.length / 2 - 0.5;
    const gone = (L.phase === 'go' && gap > 45) || atJunction || (L.phase !== 'cruise' && me.along > L.along + 5) || L.t > 25;
    return { gap, sideGap: null, passed: false, gone, speed: L.car.speed, flags: { braking: L.phase !== 'cruise', swerved: L.swerved } };
  }

  // ───────── ניקוי ─────────

  private track<T extends { dispose(): void }>(item: T): T {
    this.disposables.push(item);
    return item;
  }

  clear(which: 'stuck' | 'hidden' | 'lead' | 'all' = 'all'): void {
    const drop = (p: Prop | null) => p?.model.root.removeFromParent();
    if (which === 'stuck' || which === 'all') {
      drop(this.stuck);
      this.stuck = null;
    }
    if (which === 'hidden' || which === 'all') {
      drop(this.van);
      this.ped?.mesh.removeFromParent();
      this.van = null;
      this.ped = null;
    }
    if (which === 'lead' || which === 'all') {
      drop(this.lead);
      this.lead = null;
    }
    if (which === 'all' || (!this.stuck && !this.van && !this.lead)) {
      this.root.clear();
      this.disposables.forEach((d) => d.dispose());
      this.disposables = [];
    }
  }

  dispose(): void {
    this.clear('all');
    this.root.removeFromParent();
  }
}
