import * as THREE from 'three';
import { Noise } from './Noise';

/**
 * Surfaces — "סריקות" פרוצדורליות של חומרים אמיתיים, בלי קבצי תמונה.
 *
 * לכל משטח מציירים שלוש מפות, כמו בחומר PBR אמיתי:
 *   map           — הצבע (albedo), בצבעים טבעיים ולא רוויים
 *   roughnessMap  — כמה המשטח מחוספס (ערוץ G); metalnessMap — כמה הוא "מתכתי" (ערוץ B)
 *   normalMap     — תבליט עדין (חצץ באספלט, חריצים בין מרצפות) שמגיב לאור
 *
 * כל סט נוצר פעם אחת ונשמר (cache).
 */
export interface SurfaceSet {
  map: THREE.Texture;
  /** G = חספוס, B = מתכתיות (כמו ב-glTF) */
  orm: THREE.Texture;
  normalMap: THREE.Texture;
  /** אור עצמי (חלונות מוארים בלילה) */
  emissiveMap?: THREE.Texture;
}

interface Texel {
  /** צבע 0..1 (sRGB) */
  r: number;
  g: number;
  b: number;
  rough: number;
  metal?: number;
  /** גובה 0..1 — ממנו מחושב התבליט */
  h: number;
}

const cache = new Map<string, SurfaceSet>();
const noise = new Noise(7);
const noise2 = new Noise(23);

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (e0: number, e1: number, x: number) => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d', { willReadFrequently: true })!];
}

function texture(c: HTMLCanvasElement, color: boolean, repeat = true): THREE.Texture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.anisotropy = 8;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

/** מפת נורמלים מתוך מפת גובה (הפרשים סופיים, עם "גלישה" בקצוות כדי שלא יהיה תפר) */
function normalsFrom(height: Float32Array, w: number, h: number, strength: number, wrap = true): HTMLCanvasElement {
  const [c, ctx] = canvas(w, h);
  const img = ctx.createImageData(w, h);
  const at = (x: number, y: number) => {
    if (wrap) return height[((y + h) % h) * w + ((x + w) % w)];
    return height[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))];
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
      // ב-canvas y יורד למטה, ב-UV הוא עולה — מכאן הסימן
      const dy = (at(x, y - 1) - at(x, y + 1)) * strength;
      const len = Math.hypot(dx, dy, 1);
      const i = (y * w + x) * 4;
      img.data[i] = ((-dx / len) * 0.5 + 0.5) * 255;
      img.data[i + 1] = ((-dy / len) * 0.5 + 0.5) * 255;
      img.data[i + 2] = ((1 / len) * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/** "אופה" משטח מפונקציה לכל פיקסל */
function bake(key: string, size: number, normalStrength: number, fn: (u: number, v: number) => Texel): SurfaceSet {
  const hit = cache.get(key);
  if (hit) return hit;
  const [cc, cctx] = canvas(size, size);
  const [dc, dctx] = canvas(size, size);
  const color = cctx.createImageData(size, size);
  const data = dctx.createImageData(size, size);
  const height = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const t = fn(x / size, y / size);
      const i = (y * size + x) * 4;
      color.data[i] = clamp01(t.r) * 255;
      color.data[i + 1] = clamp01(t.g) * 255;
      color.data[i + 2] = clamp01(t.b) * 255;
      color.data[i + 3] = 255;
      data.data[i] = 255;
      data.data[i + 1] = clamp01(t.rough) * 255;
      data.data[i + 2] = clamp01(t.metal ?? 0) * 255;
      data.data[i + 3] = 255;
      height[y * size + x] = t.h;
    }
  }
  cctx.putImageData(color, 0, 0);
  dctx.putImageData(data, 0, 0);
  const set: SurfaceSet = { map: texture(cc, true), orm: texture(dc, false), normalMap: texture(normalsFrom(height, size, size, normalStrength), false) };
  cache.set(key, set);
  return set;
}

/** ציור משטח עם פקודות canvas: צבע, חספוס/מתכתיות וגובה — שלושה "לוחות" במקביל */
class Painter {
  readonly color: CanvasRenderingContext2D;
  readonly data: CanvasRenderingContext2D;
  readonly height: CanvasRenderingContext2D;
  readonly glow: CanvasRenderingContext2D;
  private canvases: HTMLCanvasElement[] = [];

  constructor(readonly w: number, readonly h: number) {
    const mk = () => {
      const [c, ctx] = canvas(w, h);
      this.canvases.push(c);
      return ctx;
    };
    this.color = mk();
    this.data = mk();
    this.height = mk();
    this.glow = mk();
    this.glow.fillStyle = '#000';
    this.glow.fillRect(0, 0, w, h);
  }

  /** מלבן אחד בכל הלוחות: צבע (CSS), חספוס, מתכתיות, גובה (0..1) */
  rect(x: number, y: number, w: number, h: number, color: string, rough: number, metal: number, height: number): void {
    this.color.fillStyle = color;
    this.color.fillRect(x, y, w, h);
    this.data.fillStyle = `rgb(255,${Math.round(rough * 255)},${Math.round(metal * 255)})`;
    this.data.fillRect(x, y, w, h);
    const g = Math.round(height * 255);
    this.height.fillStyle = `rgb(${g},${g},${g})`;
    this.height.fillRect(x, y, w, h);
  }

  /** גרעיניות עדינה של טיח/בטון על כל הצבע (כדי שלא יהיה "צבע שטוח" של קריקטורה) */
  grain(amount: number, scale: number): void {
    const img = this.color.getImageData(0, 0, this.w, this.h);
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const n = noise.fbm(x / this.w, y / this.h, scale, 4) - 0.5;
        const f = 1 + n * amount + (Math.random() - 0.5) * amount * 0.35;
        const i = (y * this.w + x) * 4;
        img.data[i] *= f;
        img.data[i + 1] *= f;
        img.data[i + 2] *= f;
      }
    }
    this.color.putImageData(img, 0, 0);
  }

  build(normalStrength: number, wrap = true, withGlow = false): SurfaceSet {
    const hImg = this.height.getImageData(0, 0, this.w, this.h).data;
    const height = new Float32Array(this.w * this.h);
    for (let i = 0; i < height.length; i++) height[i] = hImg[i * 4] / 255;
    const [color, data, , glow] = this.canvases;
    return {
      map: texture(color, true, wrap),
      orm: texture(data, false, wrap),
      normalMap: texture(normalsFrom(height, this.w, this.h, normalStrength, wrap), false, wrap),
      emissiveMap: withGlow ? texture(glow, true, wrap) : undefined,
    };
  }
}

/** מספר "אקראי" קבוע לפי מיקום (לשונות בין חלונות) */
const hash = (a: number, b: number, s = 0) => {
  const x = Math.sin(a * 127.1 + b * 311.7 + s * 74.7) * 43758.5453;
  return x - Math.floor(x);
};

export const Surfaces = {
  /**
   * אספלט: חצץ אפור בתוך זפת כהה, כתמי זפת חלקים יותר, סדקים עדינים.
   * אריח אחד = 4×4 מטר.
   */
  asphalt(): SurfaceSet {
    return bake('asphalt', 512, 3.2, (u, v) => {
      const big = noise.fbm(u, v, 3, 3); // כתמים גדולים (בלאי, תיקונים)
      const mid = noise.fbm(u, v, 24, 3);
      const grit = noise2.value(u * 256, v * 256, 256); // גרגרי חצץ
      const stone = smooth(0.72, 0.9, grit);
      // כתמי זפת עדינים (חזקים מדי = דוגמה חוזרת שבולטת מלמעלה)
      const tar = smooth(0.5, 0.8, big) * 0.3;
      // אספלט ישן: החזר אור ~10% (בגוון sRGB ≈ 0.33), זפת טרייה כהה יותר
      const base = mix(0.34, 0.27, tar) + (mid - 0.5) * 0.06;
      const g = base + stone * 0.1;
      return { r: g, g: g * 1.01, b: g * 1.03, rough: mix(0.92, 0.72, tar) - stone * 0.08, h: stone * 0.6 + mid * 0.4 };
    });
  },

  /** מרצפות בטון 50×50 ס"מ עם חריצים, כתמי בלאי וגרעיניות (מדרכה). אריח = 4×4 מטר */
  pavers(): SurfaceSet {
    return bake('pavers', 512, 4, (u, v) => {
      const tiles = 8; // 4 מטר / 0.5 מטר
      const fu = (u * tiles) % 1, fv = (v * tiles) % 1;
      const edge = Math.min(fu, 1 - fu, fv, 1 - fv);
      const groove = 1 - smooth(0.0, 0.03, edge);
      const ti = Math.floor(u * tiles), tj = Math.floor(v * tiles);
      const tone = (hash(ti, tj) - 0.5) * 0.05;
      const stain = noise.fbm(u, v, 4, 4);
      const grain = noise2.fbm(u, v, 64, 2);
      const g = 0.56 + tone + (stain - 0.5) * 0.12 + (grain - 0.5) * 0.06 - groove * 0.2;
      return { r: g * 1.0, g: g * 0.985, b: g * 0.95, rough: 0.88 + groove * 0.1, h: (1 - groove) * 0.7 + grain * 0.3 };
    });
  },

  /** בטון חשוף: כתמים, נקבוביות, גוון חם-אפור */
  concrete(): SurfaceSet {
    return bake('concrete', 256, 2.5, (u, v) => {
      const stain = noise.fbm(u, v, 3, 5);
      const pores = smooth(0.78, 0.92, noise2.value(u * 128, v * 128, 128));
      const g = 0.6 + (stain - 0.5) * 0.18 - pores * 0.12;
      return { r: g, g: g * 0.99, b: g * 0.955, rough: 0.9, h: stain * 0.5 - pores * 0.5 + 0.5 };
    });
  },

  /** אדמה ועשב יבש — ים-תיכוני, לא "ירוק מצויר" */
  grass(): SurfaceSet {
    return bake('grass', 256, 2, (u, v) => {
      const patch = noise.fbm(u, v, 4, 4);
      const blade = noise2.fbm(u, v, 48, 3);
      const dry = smooth(0.45, 0.7, patch);
      const r = mix(0.27, 0.42, dry) + (blade - 0.5) * 0.08;
      const g = mix(0.32, 0.38, dry) + (blade - 0.5) * 0.08;
      const b = mix(0.18, 0.24, dry) + (blade - 0.5) * 0.05;
      return { r, g, b, rough: 0.95, h: blade };
    });
  },

  /** קליפת עץ: פסים אנכיים ושקעים */
  bark(): SurfaceSet {
    return bake('bark', 128, 5, (u, v) => {
      const ridge = noise.fbm(u * 1, v * 0.125, 16, 3);
      const g = 0.22 + ridge * 0.16;
      return { r: g * 1.12, g: g, b: g * 0.85, rough: 0.97, h: ridge };
    });
  },

  /** עלווה: גושי עלים בגוונים שונים של ירוק-זית, עם צללים פנימיים */
  foliage(): SurfaceSet {
    return bake('foliage', 256, 6, (u, v) => {
      const clump = noise.fbm(u, v, 6, 4);
      const leaf = noise2.value(u * 96, v * 96, 96);
      const shade = smooth(0.3, 0.75, clump);
      const r = mix(0.12, 0.3, shade) + leaf * 0.05;
      const g = mix(0.17, 0.36, shade) + leaf * 0.06;
      const b = mix(0.09, 0.18, shade) + leaf * 0.03;
      return { r, g, b, rough: 0.8, h: clump * 0.6 + leaf * 0.4 };
    });
  },

  /** גג שטוח: חצץ/איטום אפור */
  roofGravel(): SurfaceSet {
    return bake('roof', 128, 3, (u, v) => {
      const n = noise2.value(u * 64, v * 64, 64);
      const g = 0.42 + (noise.fbm(u, v, 4, 3) - 0.5) * 0.1 + (n - 0.5) * 0.08;
      return { r: g, g, b: g * 0.97, rough: 0.95, h: n };
    });
  },

  /** רעפים: שורות רעפי חרס, גוון טרקוטה מעומעם */
  roofTiles(): SurfaceSet {
    return bake('tiles', 256, 5, (u, v) => {
      const rows = 16, cols = 12;
      const fv = (v * rows) % 1;
      const shift = Math.floor(v * rows) % 2 ? 0.5 : 0;
      const fu = (u * cols + shift) % 1;
      const bump = Math.sin(fu * Math.PI) * (1 - fv * 0.6);
      const gap = smooth(0.92, 1, fv);
      const tone = (hash(Math.floor(u * cols + shift), Math.floor(v * rows)) - 0.5) * 0.06;
      const r = 0.46 + tone + bump * 0.05 - gap * 0.18;
      return { r, g: r * 0.62, b: r * 0.5, rough: 0.78, h: bump - gap };
    });
  },

  /**
   * חזית בניין משרדים/מגורים: טיח בהיר, חלונות מוגבהים עם מסגרת אלומיניום,
   * זכוכית מחזירה, פס רצפה בכל קומה. האריח = 3 "מפתחים" × 4 קומות (9 × 13.2 מטר).
   * הצבע לבן — הגוון של הבניין בא מצבע החומר.
   */
  facade(night: boolean): SurfaceSet {
    const key = `facade-${night}`;
    const hit = cache.get(key);
    if (hit) return hit;
    const P = new Painter(360, 528); // 40 פיקסלים למטר
    const M = 40;
    P.rect(0, 0, P.w, P.h, '#e9e6df', 0.9, 0, 0.55);
    P.grain(0.12, 6);
    for (let f = 0; f < 4; f++) {
      const top = P.h - (f + 1) * 3.3 * M; // y של תקרת הקומה
      // פס רצפה (בטון חשוף)
      P.rect(0, top + 3.3 * M - 0.22 * M, P.w, 0.22 * M, '#c9c5bc', 0.85, 0, 0.62);
      for (let b = 0; b < 3; b++) {
        const x = b * 3 * M + 0.6 * M, w = 1.8 * M;
        const y = top + 0.75 * M, h = 1.75 * M;
        const blind = hash(b, f) < 0.35 ? 0.2 + hash(f, b, 2) * 0.5 : 0;
        // מסגרת אלומיניום
        P.rect(x - 4, y - 4, w + 8, h + 8, '#7d8085', 0.4, 0.9, 0.5);
        // זכוכית: כהה, חלקה מאוד ומחזירה (הסביבה נראית בה)
        P.rect(x, y, w, h, '#56616b', 0.05, 0.85, 0.35);
        // תריס/וילון בחלק העליון של חלק מהחלונות
        if (blind > 0) P.rect(x, y, w, h * blind, hash(b, f, 3) < 0.5 ? '#bdb5a6' : '#8f8a80', 0.9, 0, 0.36);
        // חלוקה אנכית של החלון
        P.rect(x + w / 2 - 2, y, 4, h, '#7d8085', 0.4, 0.9, 0.5);
        // אדן
        P.rect(x - 8, y + h + 4, w + 16, 5, '#d8d4cc', 0.8, 0, 0.7);
        if (night) {
          const on = hash(b, f, 9);
          if (on < 0.42) {
            const k = 0.55 + hash(b, f, 5) * 0.45;
            P.glow.fillStyle = `rgb(${Math.round(255 * k)},${Math.round(196 * k)},${Math.round(130 * k)})`;
            P.glow.fillRect(x, y + h * blind, w, h * (1 - blind));
          }
        }
      }
    }
    const set = P.build(2.2, true, night);
    cache.set(key, set);
    return set;
  },

  /**
   * קיר מסך מזכוכית (מגדל משרדים): לוחות זכוכית בגובה קומה, מסגרות אלומיניום
   * ופס אטום כהה בגובה התקרה. אריח = 6 לוחות × 4 קומות (9 × 13.2 מטר).
   */
  glassTower(night: boolean): SurfaceSet {
    const key = `tower-${night}`;
    const hit = cache.get(key);
    if (hit) return hit;
    const P = new Painter(360, 528);
    const M = 40;
    P.rect(0, 0, P.w, P.h, '#5f6c77', 0.03, 0.9, 0.4);
    for (let f = 0; f < 4; f++) {
      const top = P.h - (f + 1) * 3.3 * M;
      for (let b = 0; b < 6; b++) {
        const x = b * 1.5 * M;
        // גוון קל שונה לכל לוח (זכוכית אמיתית לא אחידה לגמרי)
        const t = Math.round((hash(b, f, 4) - 0.5) * 10);
        P.rect(x + 2, top + 2, 1.5 * M - 4, 3.3 * M - 4, `rgb(${88 + t},${102 + t},${114 + t})`, 0.02 + hash(b, f) * 0.04, 0.9, 0.4);
        if (night && hash(b, f, 8) < 0.33) {
          const k = 0.45 + hash(b, f, 6) * 0.4;
          P.glow.fillStyle = `rgb(${Math.round(230 * k)},${Math.round(236 * k)},${Math.round(240 * k)})`;
          P.glow.fillRect(x + 2, top + 0.7 * M, 1.5 * M - 4, 2.6 * M - 4);
        }
      }
      // פס אטום בגובה התקרה (spandrel)
      P.rect(0, top, P.w, 0.7 * M, '#20252a', 0.35, 0.4, 0.45);
    }
    // מסגרות (mullions) אנכיות ואופקיות
    for (let b = 0; b <= 6; b++) P.rect(b * 1.5 * M - 3, 0, 6, P.h, '#9ea3a8', 0.35, 1, 0.55);
    for (let f = 0; f <= 4; f++) P.rect(0, P.h - f * 3.3 * M - 3, P.w, 6, '#9ea3a8', 0.35, 1, 0.55);
    const set = P.build(1.5, true, night);
    cache.set(key, set);
    return set;
  },

  /**
   * חזית בית נמוך (שכונה): טיח, חלונות עם תריסים, דלת עץ. אריח = 10 × 6.4 מטר (2 קומות).
   */
  house(night: boolean): SurfaceSet {
    const key = `house-${night}`;
    const hit = cache.get(key);
    if (hit) return hit;
    const P = new Painter(400, 256);
    const M = 40;
    P.rect(0, 0, P.w, P.h, '#ebe6dc', 0.92, 0, 0.55);
    P.grain(0.14, 5);
    // צוקל אבן בתחתית
    P.rect(0, P.h - 0.5 * M, P.w, 0.5 * M, '#b8afa0', 0.9, 0, 0.65);
    for (let f = 0; f < 2; f++) {
      const y = P.h - (f + 1) * 3.2 * M + 0.9 * M;
      for (let b = 0; b < 3; b++) {
        const door = f === 0 && b === 1;
        const x = (b * 10 / 3 + 0.95) * M;
        if (door) {
          P.rect(x + 0.2 * M, P.h - 2.2 * M - 0.5 * M + 0.5 * M, 1.0 * M, 2.2 * M - 0.02 * M, '#5a4636', 0.6, 0, 0.35);
          continue;
        }
        const w = 1.4 * M, h = 1.5 * M;
        // תריסים בצדדים (אפור-ירקרק דהוי)
        P.rect(x - 0.55 * M, y, 0.5 * M, h, '#7f8a7d', 0.75, 0, 0.6);
        P.rect(x + w + 0.05 * M, y, 0.5 * M, h, '#7f8a7d', 0.75, 0, 0.6);
        P.rect(x - 3, y - 3, w + 6, h + 6, '#e0ddd6', 0.6, 0, 0.5);
        P.rect(x, y, w, h, '#545e66', 0.06, 0.8, 0.35);
        P.rect(x + w / 2 - 2, y, 4, h, '#e0ddd6', 0.6, 0, 0.5);
        if (night && hash(b, f, 11) < 0.5) {
          P.glow.fillStyle = 'rgb(230,170,105)';
          P.glow.fillRect(x, y, w, h);
        }
      }
    }
    const set = P.build(2, true, night);
    cache.set(key, set);
    return set;
  },
};
