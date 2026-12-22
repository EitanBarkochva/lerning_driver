import * as THREE from 'three';
import { broadTree } from '../render/Trees';
import { Materials } from '../render/Materials';
import type { ParkingKind } from '../../types';
import type { Box } from '../core/Collision';
import { CarModel } from '../vehicles/CarModel';
import { VEHICLES, type VehicleSpec } from '../vehicles/VehicleSpecs';
import { Textures, tileUVs } from './Textures';

/** הגדרת תרגיל חניה: איפה מתחילים ואיפה צריך לחנות */
export interface ParkingLayout {
  start: { x: number; z: number; yaw: number };
  target: { x: number; z: number; yaw: number };
  /** קו המדרכה (X) — רק בחניה במקביל ובשיפוע */
  curbX: number | null;
  /** שיפוע הקרקע (0.1 = 10%) — רק בחניה בשיפוע */
  grade: number;
}

/**
 * ParkingLot — מגרש החניה: סימונים, מכוניות חונות, מדרכה ומשבצת היעד.
 * לא מכיל לוגיקה של "הצלחה" — רק את העולם הפיזי ואת המכשולים.
 */
export class ParkingLot {
  readonly group = new THREE.Group();
  readonly obstacles: Box[] = [];
  readonly layout: ParkingLayout;
  private parked: CarModel[] = [];
  private materials: THREE.Material[] = [];
  private geometries: THREE.BufferGeometry[] = [];

  constructor(scene: THREE.Scene, kind: ParkingKind, player: VehicleSpec) {
    const asphalt = this.mat(Materials.asphalt());
    const ground = this.geo(tileUVs(new THREE.PlaneGeometry(140, 140), 35, 35));
    const floor = new THREE.Mesh(ground, asphalt);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.group.add(floor);

    this.layout = kind === 'perpendicular' ? this.buildPerpendicular(player) : this.buildParallel(player, kind === 'slope' ? 0.1 : 0);

    // משבצת היעד — מסומנת בצבע תכלת
    const t = this.layout.target;
    const marker = new THREE.Mesh(
      this.geo(new THREE.PlaneGeometry(player.width + 0.5, player.length + 0.6)),
      this.mat(new THREE.MeshBasicMaterial({ map: Textures.parkingTarget(), transparent: true, depthWrite: false })),
    );
    marker.rotation.set(-Math.PI / 2, 0, t.yaw);
    marker.position.set(t.x, 0.03, t.z);
    this.group.add(marker);

    this.addScenery();

    // חניה בשיפוע: מטים את כל המגרש
    if (this.layout.grade) this.group.rotation.x = Math.atan(this.layout.grade);
    scene.add(this.group);
  }

  /** גובה הקרקע בנקודה (רלוונטי לשיפוע) */
  heightAt(z: number): number {
    return -z * this.layout.grade;
  }

  dispose(): void {
    this.parked.forEach((c) => c.dispose());
    this.materials.forEach((m) => m.dispose());
    this.geometries.forEach((g) => g.dispose());
    this.group.removeFromParent();
  }

  // ───────── פריסות ─────────

  /** חניה בניצב: שורת תאי חניה, אחד מהם פנוי */
  private buildPerpendicular(player: VehicleSpec): ParkingLayout {
    const bayW = Math.max(2.7, player.width + 0.8);
    const bayD = 5.6;
    const paint = this.mat(Materials.roadPaint());
    const lineGeo = this.geo(new THREE.BoxGeometry(0.12, 0.02, bayD));

    for (const rowZ of [-bayD / 2, 7 + bayD / 2]) {
      for (let k = -5; k <= 5; k++) {
        const x = k * bayW;
        // קווי הפרדה בין התאים
        const line = new THREE.Mesh(lineGeo, paint);
        line.position.set(x - bayW / 2, 0.02, rowZ);
        this.group.add(line);
        const isTarget = rowZ < 0 && k === 0;
        if (isTarget) continue;
        // תא תפוס (כמעט תמיד) — רכב חונה
        if (Math.abs(k) === 1 || Math.random() < 0.75) this.addParkedCar(x, rowZ, Math.random() < 0.5 ? 0 : Math.PI);
      }
    }
    // קיר בסוף השורה
    this.addWall(0, -bayD - 0.4, 40, 0.3);
    this.addWall(0, 7 + bayD + 0.4, 40, 0.3);

    return {
      start: { x: -15, z: 3.5, yaw: -Math.PI / 2 },
      target: { x: 0, z: -bayD / 2, yaw: 0 },
      curbX: null,
      grade: 0,
    };
  }

  /** חניה במקביל (ובשיפוע): שורת רכבים לאורך מדרכה עם רווח אחד */
  private buildParallel(player: VehicleSpec, grade: number): ParkingLayout {
    const curbX = 4.4;
    const laneX = curbX - 0.3 - player.width / 2;
    const gap = player.length + 2.6; // אורך המקום הפנוי

    // מדרכה עם אבני שפה כחול-לבן (= מותר לחנות)
    const sidewalk = new THREE.Mesh(
      this.geo(new THREE.BoxGeometry(6, 0.16, 120)),
      this.mat(Materials.concrete(0xd8d5ce)),
    );
    sidewalk.position.set(curbX + 3, 0.08, 0);
    sidewalk.receiveShadow = true;
    this.group.add(sidewalk);
    const blue = this.mat(new THREE.MeshStandardMaterial({ color: 0x2c4a8c, roughness: 0.5 }));
    const white = this.mat(Materials.roadPaint());
    const curbGeo = this.geo(new THREE.BoxGeometry(0.2, 0.18, 1));
    for (let z = -60; z < 60; z++) {
      const c = new THREE.Mesh(curbGeo, z % 2 === 0 ? blue : white);
      c.position.set(curbX + 0.1, 0.09, z + 0.5);
      this.group.add(c);
    }
    this.obstacles.push({ x: curbX + 3, z: 0, halfW: 3, halfL: 60 });

    // רכבים חונים לפני ואחרי הרווח
    let zFront = -gap / 2;
    let zBack = gap / 2;
    for (let n = 0; n < 5; n++) {
      const len = 4.6;
      this.addParkedCar(laneX + 0.05, zFront - len / 2, 0, n === 0 ? 'sedan' : undefined);
      this.addParkedCar(laneX + 0.05, zBack + len / 2, 0, n === 0 ? 'suv' : undefined);
      zFront -= len + 1.2 + Math.random() * 1.5;
      zBack += len + 1.2 + Math.random() * 1.5;
    }

    return {
      start: { x: laneX - 2.9, z: 14, yaw: 0 },
      target: { x: laneX, z: 0, yaw: 0 },
      curbX,
      grade,
    };
  }

  // ───────── עזרים ─────────

  private addParkedCar(x: number, z: number, yaw: number, id?: keyof typeof VEHICLES): void {
    const ids = ['hatchback', 'sedan', 'suv', 'van'] as const;
    const spec = VEHICLES[id ?? ids[Math.floor(Math.random() * ids.length)]];
    const colors = [0xe5e7eb, 0x111827, 0x9ca3af, 0x7f1d1d, 0x1e3a8a, 0x065f46, 0xd6d3d1];
    const car = new CarModel(spec, colors[Math.floor(Math.random() * colors.length)]);
    car.root.position.set(x, 0, z);
    car.root.rotation.y = yaw;
    this.group.add(car.root);
    this.parked.push(car);
    this.obstacles.push({ x, z, halfW: spec.width / 2, halfL: spec.length / 2 });
  }

  private addWall(x: number, z: number, halfW: number, halfL: number): void {
    const wall = new THREE.Mesh(
      this.geo(new THREE.BoxGeometry(halfW * 2, 0.9, halfL * 2)),
      this.mat(Materials.concrete(0xe0ddd6)),
    );
    wall.position.set(x, 0.45, z);
    wall.castShadow = true;
    this.group.add(wall);
    this.obstacles.push({ x, z, halfW, halfL });
  }

  private addScenery(): void {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const tree = broadTree(i, 0.95 + (i % 3) * 0.1);
      tree.position.set(Math.cos(a) * 34, 0, Math.sin(a) * 34);
      this.group.add(tree);
    }
  }

  private mat<T extends THREE.Material>(m: T): T {
    this.materials.push(m);
    return m;
  }

  private geo<T extends THREE.BufferGeometry>(g: T): T {
    this.geometries.push(g);
    return g;
  }
}
