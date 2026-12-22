import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

export type GraphicsQuality = 'high' | 'medium' | 'low';
export type GraphicsSetting = GraphicsQuality | 'auto';

/** מה כל רמת איכות מפעילה */
const LEVELS: Record<GraphicsQuality, { ao: boolean; composer: boolean; msaa: number; shadowMap: number; shadowRange: number; pixelRatio: number }> = {
  high: { ao: true, composer: true, msaa: 4, shadowMap: 4096, shadowRange: 70, pixelRatio: 1.75 },
  medium: { ao: false, composer: true, msaa: 4, shadowMap: 2048, shadowRange: 55, pixelRatio: 1.5 },
  low: { ao: false, composer: false, msaa: 0, shadowMap: 1024, shadowRange: 45, pixelRatio: 1 },
};

/**
 * "עיבוד צבע" כמו במצלמה: רוויה מעט נמוכה, ניגודיות עדינה, גוון קר בצללים וחם באורות,
 * הכהיה בפינות (vignette) וגרעין דק. כך התמונה נראית "מצולמת" ולא מצוירת.
 */
const GradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    saturation: { value: 0.92 },
    contrast: { value: 1.06 },
    vignette: { value: 0.32 },
    grain: { value: 0.022 },
    time: { value: 0 },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float saturation, contrast, vignette, grain, time; varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec4 src = texture2D(tDiffuse, vUv);
      vec3 c = src.rgb;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, saturation);
      c = (c - 0.5) * contrast + 0.5;
      c += vec3(0.012, 0.004, -0.010) * smoothstep(0.45, 1.0, l);
      c += vec3(-0.010, 0.0, 0.012) * (1.0 - smoothstep(0.0, 0.35, l));
      float d = distance(vUv, vec2(0.5));
      c *= 1.0 - vignette * smoothstep(0.32, 0.9, d);
      c += (hash(vUv * 1024.0 + time) - 0.5) * grain;
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), src.a);
    }`,
};

/**
 * RenderPipeline — איך מציירים כל פריים.
 *
 *   סצנה (HDR) → הצללה סביבתית (AO, בפינות ובמגע עם הקרקע) → מיפוי טונים "קולנועי" (AgX) → עיבוד צבע
 *
 * ברמת "אוטומטי": אם המחשב לא עומד בקצב — יורדים ברמה (גבוה → בינוני → נמוך).
 */
export class RenderPipeline {
  quality: GraphicsQuality;
  private composer: EffectComposer | null = null;
  private grade: ShaderPass | null = null;
  private ao: GTAOPass | null = null;
  private bloom: UnrealBloomPass | null = null;
  private width = 1;
  private height = 1;
  private slowTime = 0;
  /** נקרא כשהאיכות משתנה (כדי לעדכן את הצללים) */
  onQuality: ((q: GraphicsQuality) => void) | null = null;

  constructor(
    readonly renderer: THREE.WebGLRenderer,
    private scene: THREE.Scene,
    private camera: THREE.Camera,
    private setting: GraphicsSetting,
  ) {
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.AgXToneMapping;
    renderer.shadowMap.enabled = true;
    // PCF עם רדיוס: שולי הצל "נמרחים" — צל רך כמו של שמש אמיתית
    renderer.shadowMap.type = THREE.PCFShadowMap;
    this.quality = setting === 'auto' ? RenderPipeline.guess() : setting;
    this.build();
  }

  /** ניחוש התחלתי: טלפון/טאבלט → בינוני; מחשב → גבוה */
  static guess(): GraphicsQuality {
    const touch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    const cores = navigator.hardwareConcurrency ?? 4;
    if (touch) return cores >= 8 ? 'medium' : 'low';
    return cores >= 4 ? 'high' : 'medium';
  }

  get level() {
    return LEVELS[this.quality];
  }

  setExposure(e: number): void {
    this.renderer.toneMappingExposure = e;
  }

  setSize(w: number, h: number): void {
    this.width = w;
    this.height = h;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, this.level.pixelRatio));
    this.renderer.setSize(w, h);
    this.composer?.setPixelRatio(this.renderer.getPixelRatio());
    this.composer?.setSize(w, h);
  }

  render(dt: number): void {
    if (this.composer) {
      if (this.grade) this.grade.uniforms.time.value = (this.grade.uniforms.time.value + dt * 60) % 1000;
      this.composer.render(dt);
    } else {
      this.renderer.render(this.scene, this.camera);
    }
    this.watchFrameRate(dt);
  }

  dispose(): void {
    this.teardown();
  }

  // ───────── פנימי ─────────

  private build(): void {
    const L = this.level;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, L.pixelRatio));
    if (!L.composer) return;
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    const target = new THREE.WebGLRenderTarget(Math.max(1, size.x), Math.max(1, size.y), { type: THREE.HalfFloatType, samples: L.msaa });
    const composer = new EffectComposer(this.renderer, target);
    composer.addPass(new RenderPass(this.scene, this.camera));
    if (L.ao) {
      const ao = new GTAOPass(this.scene, this.camera, Math.max(1, this.width), Math.max(1, this.height));
      ao.output = GTAOPass.OUTPUT.Default;
      ao.blendIntensity = 0.85;
      ao.updateGtaoMaterial({ radius: 0.9, distanceExponent: 1.4, thickness: 1.2, scale: 1, samples: 12 });
      ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 });
      composer.addPass(ao);
      this.ao = ao;
    }
    // זוהר עדין סביב מקורות אור חזקים (פנסים, השתקפות שמש) — כמו בעדשת מצלמה
    const bloom = new UnrealBloomPass(new THREE.Vector2(Math.max(1, this.width) / 2, Math.max(1, this.height) / 2), 0.22, 0.5, 1.6);
    composer.addPass(bloom);
    this.bloom = bloom;
    composer.addPass(new OutputPass());
    this.grade = new ShaderPass(GradeShader);
    composer.addPass(this.grade);
    this.composer = composer;
    composer.setPixelRatio(this.renderer.getPixelRatio());
    composer.setSize(Math.max(1, this.width), Math.max(1, this.height));
  }

  private teardown(): void {
    this.ao?.dispose();
    this.bloom?.dispose();
    this.bloom = null;
    this.composer?.renderTarget1.dispose();
    this.composer?.renderTarget2.dispose();
    this.composer?.dispose();
    this.composer = null;
    this.grade = null;
    this.ao = null;
  }

  /** "אוטומטי": פריימים איטיים לאורך 4 שניות → יורדים רמה */
  private watchFrameRate(dt: number): void {
    if (this.setting !== 'auto' || this.quality === 'low') return;
    this.slowTime = dt > 1 / 30 ? this.slowTime + dt : Math.max(0, this.slowTime - dt * 0.5);
    if (this.slowTime < 4) return;
    this.slowTime = 0;
    this.quality = this.quality === 'high' ? 'medium' : 'low';
    this.teardown();
    this.build();
    this.setSize(this.width, this.height);
    this.onQuality?.(this.quality);
  }
}
