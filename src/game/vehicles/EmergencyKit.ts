import * as THREE from 'three';
import type { VehicleSpec } from './VehicleSpecs';

/**
 * EmergencyKit — "מלביש" רכב כרכב ביטחון (אמבולנס):
 * בר תאורה על הגג (אדום/כחול מהבהב), פס אדום בצדדים ושלט "אמבולנס" מאחור ומלפנים.
 * מתחברים ל-root של CarModel (החזית ב- Z שלילי), ואפשר להסתיר/להראות.
 */
export class EmergencyKit {
  readonly group = new THREE.Group();
  private red: THREE.MeshStandardMaterial;
  private blue: THREE.MeshStandardMaterial;
  private glowRed: THREE.PointLight | null = null;
  private glowBlue: THREE.PointLight | null = null;
  private t = 0;
  private disposables: { dispose(): void }[] = [];

  constructor(parent: THREE.Object3D, spec: VehicleSpec, opts: { glow?: boolean } = {}) {
    const W = spec.width, L = spec.length, H = spec.height;
    this.red = this.track(new THREE.MeshStandardMaterial({ color: 0x7f1d1d, emissive: 0xff1a1a, emissiveIntensity: 0.1, roughness: 0.4 }));
    this.blue = this.track(new THREE.MeshStandardMaterial({ color: 0x1e3a8a, emissive: 0x2a6bff, emissiveIntensity: 0.1, roughness: 0.4 }));
    const base = this.track(new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.6 }));
    const stripe = this.track(new THREE.MeshStandardMaterial({ color: 0xd61f1f, roughness: 0.5 }));

    // בר תאורה: בסיס + שני "כיפות" (אדום משמאל, כחול מימין)
    const barW = Math.min(W - 0.3, 1.5);
    const roofZ = -L * 0.08;
    const bar = new THREE.Mesh(this.track(new THREE.BoxGeometry(barW, 0.09, 0.32)), base);
    bar.position.set(0, H + 0.04, roofZ);
    this.group.add(bar);
    const domeGeo = this.track(new THREE.BoxGeometry(barW / 2 - 0.06, 0.13, 0.26));
    const left = new THREE.Mesh(domeGeo, this.red);
    left.position.set(-barW / 4, H + 0.15, roofZ);
    const right = new THREE.Mesh(domeGeo, this.blue);
    right.position.set(barW / 4, H + 0.15, roofZ);
    this.group.add(left, right);

    // פס אדום לאורך שני הצדדים
    const sGeo = this.track(new THREE.BoxGeometry(0.02, 0.16, L * 0.82));
    for (const sx of [-1, 1]) {
      const s = new THREE.Mesh(sGeo, stripe);
      s.position.set(sx * (W / 2 + 0.005), H * 0.5, 0);
      this.group.add(s);
    }
    // שלט "אמבולנס" מאחור (וכתב מראה מלפנים — כמו באמבולנס אמיתי)
    const tex = EmergencyKit.label();
    this.disposables.push(tex);
    const plateMat = this.track(new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
    const plateGeo = this.track(new THREE.PlaneGeometry(Math.min(1.2, W - 0.4), 0.3));
    const back = new THREE.Mesh(plateGeo, plateMat);
    back.position.set(0, H * 0.42, L / 2 + 0.13);
    this.group.add(back);
    const frontTex = EmergencyKit.label(true);
    this.disposables.push(frontTex);
    const front = new THREE.Mesh(plateGeo, this.track(new THREE.MeshBasicMaterial({ map: frontTex, transparent: true })));
    front.position.set(0, H * 0.42, -L / 2 - 0.07);
    front.rotation.y = Math.PI;
    this.group.add(front);

    if (opts.glow) {
      this.glowRed = new THREE.PointLight(0xff2020, 0, 14, 2);
      this.glowRed.position.set(-barW / 4, H + 0.5, roofZ);
      this.glowBlue = new THREE.PointLight(0x2a6bff, 0, 14, 2);
      this.glowBlue.position.set(barW / 4, H + 0.5, roofZ);
      this.group.add(this.glowRed, this.glowBlue);
    }
    parent.add(this.group);
  }

  set visible(v: boolean) {
    this.group.visible = v;
  }

  /** הבהוב לסירוגין (אדום–כחול) כשהאורות דולקים */
  update(dt: number, on: boolean): void {
    this.t += dt;
    const phase = Math.floor(this.t * 6) % 4; // אדום-אדום-כחול-כחול
    const r = on && phase < 2 ? 2.4 : 0.1;
    const b = on && phase >= 2 ? 2.4 : 0.1;
    this.red.emissiveIntensity = r;
    this.blue.emissiveIntensity = b;
    if (this.glowRed) this.glowRed.intensity = on && phase < 2 ? 6 : 0;
    if (this.glowBlue) this.glowBlue.intensity = on && phase >= 2 ? 6 : 0;
  }

  private static label(mirror = false): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 64;
    const g = c.getContext('2d')!;
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, 256, 64);
    g.fillStyle = '#d61f1f';
    g.font = 'bold 46px Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    if (mirror) {
      g.translate(256, 0);
      g.scale(-1, 1);
    }
    g.fillText('אמבולנס', 128, 34);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private track<T extends { dispose(): void }>(item: T): T {
    this.disposables.push(item);
    return item;
  }

  dispose(): void {
    this.group.removeFromParent();
    this.disposables.forEach((d) => d.dispose());
    this.disposables = [];
  }
}
