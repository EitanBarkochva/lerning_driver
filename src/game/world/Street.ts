import * as THREE from 'three';
import type { TrafficDensity } from '../../types';
import { GasStation } from './GasStation';
import type { Axis } from './Intersection';
import { Road, type RoadZones } from './Road';
import { RoadPath } from './RoadPath';
import { TrafficManager, type BlockerOnStreet, type PlayerOnStreet, type SirenOnStreet, type TrafficJunction } from './Traffic';

/** נקודה בקואורדינטות של רחוב: x = ימינה, z = לאורך הרחוב (קדימה = Z שלילי) */
export interface LocalPoint {
  x: number;
  z: number;
}

/**
 * Street — רחוב אחד: כביש + נוף + תנועה, בתוך "מסגרת" משלו.
 *
 * כל רחוב בנוי כאילו הוא הולך לאורך ציר Z (כמו הכביש המקורי),
 * והקבוצה שלו מוזזת ומסובבת למקום האמיתי בעולם.
 * כך אותו קוד של Road / Traffic משמש לרחוב צפון-דרום ולרחוב מזרח-מערב.
 *
 *   world = origin + סיבוב(heading) · local
 *   heading = הזווית (yaw) של מי שנוסע "קדימה" ברחוב
 */
export class Street {
  readonly group = new THREE.Group();
  readonly road: Road;
  traffic: TrafficManager | null = null;
  /** תחנות הדלק ברחוב (לפי מרכזן לאורך הרחוב) */
  readonly stations = new Map<number, GasStation>();
  private cos: number;
  private sin: number;

  constructor(
    readonly id: string,
    /** הציר של הרחוב ברשת העירונית (null = כביש בין-עירוני יחיד) */
    readonly axis: Axis | null,
    readonly path: RoadPath,
    readonly originX: number,
    readonly originZ: number,
    readonly heading: number,
    parent: THREE.Object3D,
    private night: boolean,
    zones: RoadZones | undefined,
    seed: number,
  ) {
    this.cos = Math.cos(heading);
    this.sin = Math.sin(heading);
    this.group.position.set(originX, 0, originZ);
    this.group.rotation.y = heading;
    this.road = new Road(this.group, path, night, zones, seed);
    parent.add(this.group);
  }

  // ───────── המרת קואורדינטות ─────────

  toLocal(wx: number, wz: number): LocalPoint {
    const dx = wx - this.originX, dz = wz - this.originZ;
    return { x: dx * this.cos - dz * this.sin, z: dx * this.sin + dz * this.cos };
  }

  toWorld(lx: number, lz: number): LocalPoint {
    return { x: this.originX + lx * this.cos + lz * this.sin, z: this.originZ - lx * this.sin + lz * this.cos };
  }

  /** כיוון בעולם → כיוון ביחס לרחוב (0 = נוסע "קדימה") */
  localYaw(worldYaw: number): number {
    return worldYaw - this.heading;
  }

  /** מיקום השחקן מנקודת המבט של הרחוב */
  playerView(wx: number, wz: number, yaw: number, speed: number, size = { length: 4.5, width: 1.8 }): PlayerOnStreet & { x: number } {
    const l = this.toLocal(wx, wz);
    const c = Math.cos(this.localYaw(yaw));
    const s = Math.sin(this.localYaw(yaw));
    return {
      x: l.x,
      z: l.z,
      lateral: this.path.lateralOffset(l.x, l.z),
      speed: speed * c,
      dir: c >= 0 ? 1 : -1,
      halfAcross: (Math.abs(s) * size.length + Math.abs(c) * size.width) / 2,
      halfAlong: (Math.abs(c) * size.length + Math.abs(s) * size.width) / 2,
    };
  }

  // ───────── תנועה ─────────

  enableTraffic(density: TrafficDensity, centerZ: number, dir: 1 | -1, span: number, keepClear = false, only?: 1 | -1): void {
    if (this.traffic) return;
    this.traffic = new TrafficManager(this.group, this.path, density, { centerZ, dir, span, keepClear, only });
  }

  /**
   * @param player השחקן בקואורדינטות הרחוב
   * @param junctions צמתים לאורך הרחוב
   * @param focus האם זה הרחוב שהשחקן נוסע בו (בונים רחוק יותר קדימה)
   */
  update(dt: number, player: PlayerOnStreet, junctions: TrafficJunction[], focus: boolean, sirens: SirenOnStreet[] = [], blockers: BlockerOnStreet[] = []): void {
    if (focus) {
      // בונים 520 מ' לכיוון הנסיעה ו-100 מ' אחורה
      if (player.dir > 0) this.road.update(player.z, 520, 100);
      else this.road.update(player.z, 100, 520);
    } else {
      this.road.update(player.z, 240, 240);
    }
    this.traffic?.update(dt, player, junctions, sirens, blockers);
  }

  /** בונה את התחנות שברשימה ומוחק את אלה שכבר לא בה */
  syncStations(centers: number[]): void {
    for (const zc of centers) {
      if (!this.stations.has(zc)) this.stations.set(zc, new GasStation(zc, this.path, this.group, this.night));
    }
    for (const [zc, st] of this.stations) {
      if (!centers.includes(zc)) {
        st.dispose();
        this.stations.delete(zc);
      }
    }
  }

  dispose(): void {
    this.stations.forEach((s) => s.dispose());
    this.stations.clear();
    this.traffic?.dispose();
    this.road.dispose();
    this.group.removeFromParent();
  }
}
