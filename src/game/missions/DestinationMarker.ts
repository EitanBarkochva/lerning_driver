import * as THREE from 'three';

/**
 * DestinationMarker — סימון היעד בעולם: עמוד אור שרואים מרחוק,
 * מלבן "עצירה" על הכביש, ושלט צף עם שם המקום.
 */
export class DestinationMarker {
  readonly group = new THREE.Group();
  private beam: THREE.Mesh;
  private pad: THREE.Mesh | null = null;
  private label: THREE.Sprite;
  private time = 0;
  private disposables: { dispose(): void }[] = [];

  /** @param padWidth רוחב מלבן העצירה על הכביש (0 = בלי מלבן, למשל בתחנת דלק) */
  constructor(parent: THREE.Object3D, name: string, icon: string, color = 0x22d3ee, padWidth = 3.2) {
    // עמוד אור שקוף (נראה מעל הבניינים)
    const beamGeo = new THREE.CylinderGeometry(1.6, 1.6, 60, 20, 1, true);
    beamGeo.translate(0, 30, 0);
    const beamMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    this.beam = new THREE.Mesh(beamGeo, beamMat);
    this.group.add(this.beam);

    // מלבן העצירה על הכביש (באורך של רכב וחצי)
    if (padWidth > 0) {
      const padGeo = new THREE.PlaneGeometry(padWidth, 9);
      padGeo.rotateX(-Math.PI / 2);
      const padMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, depthWrite: false });
      this.pad = new THREE.Mesh(padGeo, padMat);
      this.pad.position.y = 0.06;
      this.group.add(this.pad);
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(padGeo), new THREE.LineBasicMaterial({ color }));
      edges.position.y = 0.07;
      this.group.add(edges);
      this.disposables.push(padGeo, padMat, edges.geometry, edges.material as THREE.Material);
    }

    // שלט צף
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 160;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = 'rgba(8,20,36,0.88)';
    ctx.beginPath();
    ctx.roundRect(6, 6, 500, 120, 28);
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = `#${color.toString(16).padStart(6, '0')}`;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(236, 126);
    ctx.lineTo(256, 156);
    ctx.lineTo(276, 126);
    ctx.fillStyle = ctx.strokeStyle;
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 56px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.direction = 'rtl';
    ctx.fillText(`${icon} ${name}`, 256, 68);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const spriteMat = new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true });
    this.label = new THREE.Sprite(spriteMat);
    this.label.scale.set(9, 2.8, 1);
    this.label.position.y = 7;
    this.label.renderOrder = 10;
    this.group.add(this.label);

    this.disposables.push(beamGeo, beamMat, tex, spriteMat);
    parent.add(this.group);
  }

  /** ממקם את הסימון: (x, z) מרכז המלבן, yaw כיוון הנסיעה, y גובה הכביש */
  place(x: number, y: number, z: number, yaw: number): void {
    this.group.position.set(x, y, z);
    this.group.rotation.y = yaw;
  }

  update(dt: number, reached: boolean): void {
    this.time += dt;
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 3);
    (this.beam.material as THREE.MeshBasicMaterial).opacity = reached ? 0.45 : 0.14 + 0.12 * pulse;
    if (this.pad) (this.pad.material as THREE.MeshBasicMaterial).opacity = reached ? 0.6 : 0.25 + 0.15 * pulse;
    this.label.position.y = 7 + 0.4 * Math.sin(this.time * 2);
  }

  dispose(): void {
    this.group.removeFromParent();
    this.disposables.forEach((d) => d.dispose());
  }
}
