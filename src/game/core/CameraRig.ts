import * as THREE from 'three';
import type { CameraView } from '../../types';
import type { PlayerCar } from '../vehicles/PlayerCar';

/**
 * CameraRig — המצלמה שעוקבת אחרי הרכב. שלוש זוויות:
 *   chase   — מאחורי הרכב (ברירת מחדל)
 *   cockpit — מעיני הנהג
 *   top     — מלמעלה (נוח מאוד לחניה)
 */
export class CameraRig {
  readonly camera: THREE.PerspectiveCamera;
  view: CameraView = 'chase';
  private smoothPos = new THREE.Vector3();
  private smoothLook = new THREE.Vector3();
  private first = true;

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(62, aspect, 0.1, 1400);
  }

  cycle(): CameraView {
    const order: CameraView[] = ['chase', 'cockpit', 'top'];
    this.view = order[(order.indexOf(this.view) + 1) % order.length];
    this.first = true;
    return this.view;
  }

  snap(): void {
    this.first = true;
  }

  update(dt: number, car: PlayerCar): void {
    const p = car.physics;
    const fx = p.forwardX;
    const fz = p.forwardZ;
    const base = car.position;
    const spec = car.spec;
    const desired = new THREE.Vector3();
    const look = new THREE.Vector3();
    let stiffness = 6;

    if (this.view === 'chase') {
      // ברוורס המצלמה לא מסתובבת — נשארת מאחור
      const back = 5.2 + spec.length * 0.55;
      const height = 2.2 + spec.height * 0.6;
      desired.set(base.x - fx * back, base.y + height, base.z - fz * back);
      look.set(base.x + fx * 6, base.y + 1.1, base.z + fz * 6);
      this.camera.fov = 62 + Math.min(14, p.speedKmh * 0.08); // "תחושת מהירות"
    } else if (this.view === 'cockpit') {
      const rx = -fz, rz = fx;
      desired.set(base.x + fx * 0.1 - rx * 0.38, base.y + spec.eyeHeight, base.z + fz * 0.1 - rz * 0.38);
      look.set(desired.x + fx * 20, desired.y - 0.6, desired.z + fz * 20);
      this.camera.fov = 70;
      stiffness = 40;
    } else {
      desired.set(base.x + fx * 0.5, base.y + 22, base.z + fz * 0.5 + 0.01);
      look.set(base.x + fx * 0.5, base.y, base.z + fz * 0.5);
      this.camera.fov = 55;
      stiffness = 8;
    }

    if (this.first) {
      this.smoothPos.copy(desired);
      this.smoothLook.copy(look);
      this.first = false;
    } else {
      const a = 1 - Math.exp(-stiffness * dt);
      this.smoothPos.lerp(desired, a);
      this.smoothLook.lerp(look, Math.min(1, a * 1.5));
    }
    this.camera.position.copy(this.smoothPos);
    if (this.view === 'top') {
      // במבט עליון — "צפון" של המסך תמיד בכיוון הרכב
      this.camera.up.set(fx, 0, fz);
    } else {
      this.camera.up.set(0, 1, 0);
    }
    this.camera.lookAt(this.smoothLook);
    this.camera.updateProjectionMatrix();
  }

  resize(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }
}
