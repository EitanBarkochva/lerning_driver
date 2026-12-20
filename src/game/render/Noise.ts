/**
 * Noise — רעש "ערך" (value noise) שחוזר על עצמו בקצוות (tileable).
 * משמש לציור טקסטורות של חומרים אמיתיים: אספלט, בטון, קליפת עץ, עלווה.
 *
 * כל הפונקציות דטרמיניסטיות לפי seed — אותה טקסטורה בכל טעינה.
 */
export class Noise {
  private perm = new Uint8Array(512);

  constructor(seed = 1) {
    let a = seed >>> 0;
    const rand = () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const p = Array.from({ length: 256 }, (_, i) => i);
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [p[i], p[j]] = [p[j], p[i]];
    }
    for (let i = 0; i < 512; i++) this.perm[i] = p[i & 255];
  }

  /** ערך אקראי קבוע לנקודת רשת (0..1) */
  private lattice(ix: number, iy: number): number {
    return this.perm[(this.perm[ix & 255] + iy) & 511] / 255;
  }

  /**
   * רעש חלק בנקודה (x, y), שחוזר כל `period` יחידות (כך הטקסטורה "נתפרת" בלי תפר).
   */
  value(x: number, y: number, period: number): number {
    const x0 = Math.floor(x), y0 = Math.floor(y);
    const fx = x - x0, fy = y - y0;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const w = (n: number) => ((n % period) + period) % period;
    const a = this.lattice(w(x0), w(y0));
    const b = this.lattice(w(x0 + 1), w(y0));
    const c = this.lattice(w(x0), w(y0 + 1));
    const d = this.lattice(w(x0 + 1), w(y0 + 1));
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  }

  /**
   * רעש "פרקטלי" (fBm): כמה שכבות רעש, כל אחת עדינה פי 2 מהקודמת.
   * u, v בטווח 0..1 (קואורדינטות טקסטורה). scale = כמה "גושים" יש לרוחב הטקסטורה.
   */
  fbm(u: number, v: number, scale: number, octaves = 4, gain = 0.5): number {
    let sum = 0, amp = 1, norm = 0, f = scale;
    for (let o = 0; o < octaves; o++) {
      sum += amp * this.value(u * f, v * f, f);
      norm += amp;
      amp *= gain;
      f *= 2;
    }
    return sum / norm;
  }
}
