import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import type { WeatherKind } from '../../types';
import { Materials } from '../render/Materials';
import { PhotoEnvironment, type PhotoEnvKind } from '../render/PhotoEnvironment';

interface WeatherPreset {
  // ── שמיים (פיזור אטמוספרי, מודל Preetham) ──
  /** גובה השמש מעל האופק (מעלות; שלילי = לילה) ואזימוט */
  sunElevation: number;
  sunAzimuth: number;
  /** "עכירות" האוויר: 2 = אוויר צלול, 10+ = אובך/עננות */
  turbidity: number;
  rayleigh: number;
  mie: number;
  // ── אור ──
  /** עוצמת השמש (לוקס יחסיים) והצבע שלה */
  sun: number;
  sunColor: number;
  /** אור מפוזר מהשמיים (בנוסף להשתקפויות הסביבה) */
  ambient: number;
  /** כמה חזקות ההשתקפויות של הסביבה (שמיים/עננים) על כל החומרים */
  envIntensity: number;
  /** רכות הצל: 1 = שמש חדה, 6+ = מעונן (צללים רכים מאוד) */
  shadowSoftness: number;
  /** חשיפת המצלמה */
  exposure: number;
  // ── אוויר ──
  fogColor: number;
  /** צפיפות ערפל אקספוננציאלי (אוויר אמיתי מבליע את הרחוק בהדרגה) */
  fogDensity: number;
  /** כמה הכביש רטוב (0..1) */
  wetness: number;
  /** מעונן: מכסה את השמיים בשכבת עננים אפורה */
  overcast: number;
  grip: number; // אחיזת הכביש
  rain: boolean;
  isDark: boolean; // צריך פנסים?
  labelHe: string;
}

/** בהירות ממוצעת "רצויה" של צילום הסביבה (לכיול) */
const PHOTO_REFERENCE = 0.12;

export const WEATHER: Record<WeatherKind, WeatherPreset> = {
  day: {
    sunElevation: 38, sunAzimuth: 135, turbidity: 3, rayleigh: 1.7, mie: 0.004,
    sun: 4.6, sunColor: 0xfff1dc, ambient: 0.22, envIntensity: 0.7, shadowSoftness: 2.2, exposure: 0.62,
    fogColor: 0xb3c2cf, fogDensity: 0.0014, wetness: 0, overcast: 0,
    grip: 1, rain: false, isDark: false, labelHe: 'יום בהיר',
  },
  sunset: {
    sunElevation: 6, sunAzimuth: 250, turbidity: 8, rayleigh: 2.4, mie: 0.006,
    sun: 2.6, sunColor: 0xffb47a, ambient: 0.3, envIntensity: 1.0, shadowSoftness: 3, exposure: 0.7,
    fogColor: 0xb59a88, fogDensity: 0.0024, wetness: 0, overcast: 0,
    grip: 1, rain: false, isDark: false, labelHe: 'שקיעה',
  },
  night: {
    sunElevation: -12, sunAzimuth: 200, turbidity: 2, rayleigh: 0.4, mie: 0.002,
    sun: 0.22, sunColor: 0x9fb2d9, ambient: 0.12, envIntensity: 0.35, shadowSoftness: 4, exposure: 0.95,
    fogColor: 0x0c1118, fogDensity: 0.0042, wetness: 0, overcast: 0,
    grip: 1, rain: false, isDark: true, labelHe: 'לילה',
  },
  rain: {
    sunElevation: 35, sunAzimuth: 160, turbidity: 14, rayleigh: 0.6, mie: 0.02,
    sun: 0.55, sunColor: 0xd9dee4, ambient: 0.55, envIntensity: 1.1, shadowSoftness: 9, exposure: 0.85,
    fogColor: 0x7d858c, fogDensity: 0.0075, wetness: 0.9, overcast: 0.92,
    grip: 0.62, rain: true, isDark: false, labelHe: 'גשם — כביש רטוב',
  },
  fog: {
    sunElevation: 25, sunAzimuth: 150, turbidity: 12, rayleigh: 0.8, mie: 0.02,
    sun: 0.7, sunColor: 0xf2f2ee, ambient: 0.6, envIntensity: 1.0, shadowSoftness: 10, exposure: 0.8,
    fogColor: 0xb4b9bc, fogDensity: 0.03, wetness: 0.3, overcast: 0.85,
    grip: 0.9, rain: false, isDark: false, labelHe: 'ערפל כבד',
  },
};

/**
 * Environment — שמיים, תאורה, ערפל וגשם.
 *
 *   • שמיים פיזיקליים: פיזור אור באטמוספרה לפי מיקום השמש (Sky של three.js)
 *   • השתקפויות: מהשמיים בונים "מפת סביבה" (PMREM) — כל חומר מחזיר אותה לפי החספוס שלו
 *     (זכוכית ורכבים — כמו מראה; בטון — כמעט לא)
 *   • שמש עם צללים רכים, ואור מפוזר מהשמיים
 *   • ערפל אקספוננציאלי — הרחוק נבלע באוויר בהדרגה
 *
 * אחראי רק על "האווירה" — לא על כבישים או מכוניות.
 */
export class Environment {
  readonly preset: WeatherPreset;
  private sun = new THREE.DirectionalLight();
  private hemi = new THREE.HemisphereLight();
  private sky: Sky;
  private clouds: THREE.Mesh;
  private envMap: THREE.Texture | null = null;
  private sunDir = new THREE.Vector3();
  private rain: THREE.LineSegments | null = null;

  constructor(
    private scene: THREE.Scene,
    weather: WeatherKind,
    renderer?: THREE.WebGLRenderer,
  ) {
    const p = (this.preset = WEATHER[weather]);
    Materials.setWetness(p.wetness);

    // כיוון השמש
    const phi = THREE.MathUtils.degToRad(90 - p.sunElevation);
    const theta = THREE.MathUtils.degToRad(p.sunAzimuth);
    this.sunDir.setFromSphericalCoords(1, phi, theta);

    // ── שמיים ──
    this.sky = Environment.makeSky(p, this.sunDir);
    // (קופסה: הפינות חייבות להיות בתוך טווח הראייה של המצלמה, 1400 מ')
    this.sky.scale.setScalar(1500);
    scene.add(this.sky);
    // עננים + "אובך" באופק: הבניינים הרחוקים נבלעים בערפל באותו צבע כמו השמיים שמאחוריהם
    this.clouds = Environment.makeCloudDeck(p);
    scene.add(this.clouds);

    // ── מפת סביבה להשתקפויות ──
    if (renderer) this.envMap = Environment.bakeEnvironment(renderer, p, this.sunDir);
    scene.environment = this.envMap;
    scene.environmentIntensity = p.envIntensity;
    scene.background = null;
    // ...ואחרי שהצילום האמיתי (HDRI) נטען — מחליפים אליו: השתקפויות של רחוב אמיתי
    if (renderer) void this.loadPhotoEnvironment(renderer, weather, theta);

    scene.fog = new THREE.FogExp2(p.fogColor, p.fogDensity);

    // ── אור ──
    // אור מהשמיים (קריר) ואור מוחזר מהקרקע והקירות (חם) — כך הצל לא "כחול" מדי
    this.hemi.color.set(0xd6dde3).lerp(new THREE.Color(p.fogColor), 0.25);
    this.hemi.groundColor.set(0x7a6f60);
    this.hemi.intensity = p.ambient;
    scene.add(this.hemi);

    this.sun.color.set(p.sunColor);
    this.sun.intensity = p.sun;
    this.sun.castShadow = !p.isDark;
    this.sun.shadow.mapSize.set(2048, 2048);
    const c = this.sun.shadow.camera;
    c.left = -55; c.right = 55; c.top = 55; c.bottom = -55; c.near = 1; c.far = 260;
    this.sun.shadow.bias = -0.0003;
    this.sun.shadow.normalBias = 0.035;
    this.sun.shadow.radius = p.shadowSoftness;
    scene.add(this.sun, this.sun.target);

    if (p.rain) this.buildRain();
  }

  private disposed = false;

  private async loadPhotoEnvironment(renderer: THREE.WebGLRenderer, weather: WeatherKind, sunAzimuth: number): Promise<void> {
    const p = this.preset;
    const kind: PhotoEnvKind = weather === 'sunset' ? 'sunset' : weather === 'night' ? 'night' : 'city';
    try {
      const env = await PhotoEnvironment.load(renderer, kind, sunAzimuth, p.overcast > 0.5);
      if (this.disposed) {
        env.texture.dispose();
        return;
      }
      this.envMap?.dispose();
      this.envMap = env.texture;
      this.scene.environment = env.texture;
      this.scene.environmentRotation.set(0, env.rotationY, 0);
      // מכיילים: לכל צילום בהירות אחרת; מכוונים לבהירות שנבחרה למזג האוויר
      this.scene.environmentIntensity = p.envIntensity * Math.min(4, Math.max(0.25, PHOTO_REFERENCE / env.meanLuminance)) * (p.overcast > 0.5 ? 0.8 : 1);
    } catch (e) {
      console.warn('photo environment failed, keeping the generated one', e);
    }
  }

  get isDark(): boolean {
    return this.preset.isDark;
  }

  get exposure(): number {
    return this.preset.exposure;
  }

  /** איכות הצללים (נקבעת לפי הגדרת הגרפיקה) */
  setShadowQuality(size: number, range: number): void {
    this.sun.shadow.mapSize.set(size, size);
    const c = this.sun.shadow.camera;
    c.left = -range; c.right = range; c.top = range; c.bottom = -range;
    c.updateProjectionMatrix();
    this.sun.shadow.map?.dispose();
    this.sun.shadow.map = null;
  }

  /** השמש, השמיים והגשם "עוקבים" אחרי הרכב כדי שהצללים יהיו תמיד חדים סביבו */
  update(dt: number, focus: THREE.Vector3): void {
    this.sky.position.copy(focus);
    this.clouds.position.set(focus.x, 0, focus.z);
    // השמש "רחוקה": תמיד מאותו כיוון. מצמידים את מצלמת הצל לרשת של טקסלים — אחרת הצללים "רועדים"
    const s = this.sun.shadow;
    const texel = (s.camera.right - s.camera.left) / s.mapSize.x;
    const fx = Math.round(focus.x / texel) * texel, fz = Math.round(focus.z / texel) * texel;
    this.sun.position.set(fx + this.sunDir.x * 120, focus.y + Math.max(0.25, this.sunDir.y) * 120, fz + this.sunDir.z * 120);
    this.sun.target.position.set(fx, focus.y, fz);

    if (this.rain) {
      this.rain.position.set(focus.x, focus.y, focus.z);
      const pos = this.rain.geometry.attributes.position as THREE.BufferAttribute;
      const arr = pos.array as Float32Array;
      // כל טיפה = 2 נקודות (6 מספרים); מזיזים את שתיהן יחד
      for (let i = 0; i < arr.length; i += 6) {
        arr[i + 1] -= 30 * dt;
        arr[i + 4] -= 30 * dt;
        if (arr[i + 1] < 0) {
          arr[i + 1] += 30;
          arr[i + 4] += 30;
        }
      }
      pos.needsUpdate = true;
    }
  }

  dispose(): void {
    this.disposed = true;
    this.scene.remove(this.sky, this.hemi, this.sun, this.sun.target);
    this.sky.geometry.dispose();
    (this.sky.material as THREE.Material).dispose();
    this.scene.remove(this.clouds);
    this.clouds.geometry.dispose();
    (this.clouds.material as THREE.Material).dispose();
    this.envMap?.dispose();
    this.sun.dispose();
    if (this.rain) {
      this.scene.remove(this.rain);
      this.rain.geometry.dispose();
      (this.rain.material as THREE.Material).dispose();
    }
    this.scene.fog = null;
    this.scene.environment = null;
    this.scene.environmentRotation.set(0, 0, 0);
    Materials.setWetness(0);
  }

  // ───────── בנייה ─────────

  private static makeSky(p: WeatherPreset, sunDir: THREE.Vector3): Sky {
    const sky = new Sky();
    const u = (sky.material as THREE.ShaderMaterial).uniforms;
    u.turbidity.value = p.turbidity;
    u.rayleigh.value = p.rayleigh;
    u.mieCoefficient.value = p.mie;
    u.mieDirectionalG.value = 0.8;
    u.sunPosition.value.copy(sunDir);
    return sky;
  }

  /**
   * שכבת עננים (מעונן/גשם/ערפל): כיפה אפורה שמכסה את השמיים, עם "גושים" עדינים.
   * שקופה למחצה כך שהאור של השמיים עדיין עובר.
   */
  private static makeCloudDeck(p: WeatherPreset): THREE.Mesh {
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      fog: false,
      uniforms: { cover: { value: p.overcast }, tint: { value: new THREE.Color(p.fogColor).multiplyScalar(1.05) }, haze: { value: new THREE.Color(p.fogColor) } },
      vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `uniform float cover; uniform vec3 tint; uniform vec3 haze; varying vec3 vDir;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
        float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
          return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
        void main(){
          float up = max(vDir.y, 0.0);
          vec2 uv = vDir.xz / (up + 0.12) * 1.6;
          float c = n(uv) * 0.5 + n(uv * 2.1) * 0.3 + n(uv * 4.3) * 0.2;
          float a = cover * (0.82 + 0.18 * c) * smoothstep(-0.05, 0.12, vDir.y);
          vec3 col = tint * (0.82 + 0.25 * c);
          float hz = 1.0 - smoothstep(-0.03, 0.09, vDir.y);
          col = mix(col, haze, hz * (1.0 - a));
          a = max(a, hz * 0.92);
          gl_FragColor = vec4(col, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(1100, 32, 16), mat);
    mesh.renderOrder = -1;
    mesh.frustumCulled = false;
    return mesh;
  }

  /**
   * מפת סביבה: "מצלמים" את השמיים (+ אופק של בניינים ואדמה) לכל הכיוונים,
   * ומכינים גרסאות מטושטשות לפי חספוס (PMREM). זה מה שרואים בזכוכית ובצבע הרכב.
   */
  private static bakeEnvironment(renderer: THREE.WebGLRenderer, p: WeatherPreset, sunDir: THREE.Vector3): THREE.Texture {
    const envScene = new THREE.Scene();
    const sky = Environment.makeSky(p, sunDir);
    sky.scale.setScalar(900);
    envScene.add(sky);
    const disposables: { dispose(): void }[] = [sky.geometry, sky.material as THREE.Material];
    if (p.overcast > 0) {
      const deck = Environment.makeCloudDeck(p);
      deck.scale.setScalar(0.4);
      (deck.material as THREE.ShaderMaterial).toneMapped = false;
      envScene.add(deck);
      disposables.push(deck.geometry, deck.material as THREE.Material);
    }
    // אדמה ואופק עירוני: מה שמשתקף בחלק התחתון של מכוניות וחלונות
    const light = Math.max(0.04, Math.min(1, p.sun / 3.4 + p.ambient * 0.3));
    const groundMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x3b3c3e).multiplyScalar(light * 1.4), side: THREE.DoubleSide });
    const ground = new THREE.Mesh(new THREE.CircleGeometry(400, 32), groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -2;
    envScene.add(ground);
    disposables.push(ground.geometry, groundMat);
    const blockGeo = new THREE.BoxGeometry(1, 1, 1);
    disposables.push(blockGeo);
    const tones = [0xb5b0a8, 0x9da0a4, 0xc2bbb0, 0x8e9196];
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2 + (i % 3) * 0.07;
      const r = 120 + (i % 4) * 30;
      const h = 18 + ((i * 37) % 50);
      const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(tones[i % 4]).multiplyScalar(light * 1.6) });
      disposables.push(mat);
      const b = new THREE.Mesh(blockGeo, mat);
      b.scale.set(30 + (i % 5) * 8, h, 30);
      b.position.set(Math.cos(a) * r, h / 2 - 2, Math.sin(a) * r);
      b.lookAt(0, h / 2 - 2, 0);
      envScene.add(b);
    }
    const pmrem = new THREE.PMREMGenerator(renderer);
    const saved = renderer.toneMapping;
    renderer.toneMapping = THREE.NoToneMapping;
    const rt = pmrem.fromScene(envScene, 0.02, 0.5, 2000);
    renderer.toneMapping = saved;
    pmrem.dispose();
    disposables.forEach((d) => d.dispose());
    return rt.texture;
  }

  /** גשם = הרבה קווים קצרים אנכיים שנופלים */
  private buildRain(): void {
    const count = 4000;
    const arr = new Float32Array(count * 6);
    for (let i = 0; i < count; i++) {
      const x = (Math.random() - 0.5) * 70;
      const y = Math.random() * 30;
      const z = (Math.random() - 0.5) * 70;
      arr.set([x, y, z, x + 0.04, y + 0.6, z], i * 6);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    const mat = new THREE.LineBasicMaterial({ color: 0xb9c2ca, transparent: true, opacity: 0.22 });
    this.rain = new THREE.LineSegments(geo, mat);
    this.rain.frustumCulled = false;
    this.scene.add(this.rain);
  }
}
