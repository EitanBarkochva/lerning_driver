import * as THREE from 'three';
import { EXRLoader } from 'three/examples/jsm/loaders/EXRLoader.js';

/**
 * PhotoEnvironment — תאורת סביבה מצילום אמיתי (HDRI).
 *
 * צילום 360° של מקום אמיתי (רחוב, שקיעה, לילה) שמכיל את עוצמות האור האמיתיות.
 * ממנו מגיעות ההשתקפויות בפח של המכוניות ובחלונות — בניינים, עצים ושמיים אמיתיים,
 * במקום צבעים אחידים. הצילומים: Poly Haven (רישיון CC0), דרך החבילה @pmndrs/assets.
 *
 * הצילום מסובב כך שהשמש שבו תהיה באותו כיוון כמו השמש במשחק.
 */
export type PhotoEnvKind = 'city' | 'sunset' | 'night' | 'dawn';

const SOURCES: Record<PhotoEnvKind, () => Promise<{ default: string }>> = {
  city: () => import('@pmndrs/assets/hdri/city.exr.js'),
  sunset: () => import('@pmndrs/assets/hdri/sunset.exr.js'),
  night: () => import('@pmndrs/assets/hdri/night.exr.js'),
  dawn: () => import('@pmndrs/assets/hdri/dawn.exr.js'),
};

export interface PhotoEnv {
  texture: THREE.Texture;
  /** סיבוב סביב ציר Y שמיישר את השמש שבצילום עם השמש במשחק */
  rotationY: number;
  /** בהירות ממוצעת (אחרי הסרת השמש) — כדי לכייל עוצמה */
  meanLuminance: number;
}

export const PhotoEnvironment = {
  /**
   * @param sunAzimuth  כיוון השמש במשחק (רדיאנים, כמו setFromSphericalCoords)
   * @param removeSun   ביום מעונן: "מוחקים" את השמש מהצילום כדי שלא יהיו השתקפויות חדות
   */
  async load(renderer: THREE.WebGLRenderer, kind: PhotoEnvKind, sunAzimuth: number, removeSun: boolean): Promise<PhotoEnv> {
    const url = (await SOURCES[kind]()).default;
    const loader = new EXRLoader();
    loader.setDataType(THREE.FloatType);
    const tex = await loader.loadAsync(url);
    const img = tex.image as { data: Float32Array; width: number; height: number };
    const { data, width, height } = img;
    const ch = data.length / (width * height);

    // השמש = הפיקסל הבהיר ביותר; ממוצע בהירות בלי השמש
    let maxL = 0, maxI = 0, sum = 0;
    const lum = (i: number) => 0.2126 * data[i * ch] + 0.7152 * data[i * ch + 1] + 0.0722 * data[i * ch + 2];
    for (let i = 0; i < width * height; i++) {
      const l = lum(i);
      if (l > maxL) { maxL = l; maxI = i; }
    }
    let n = 0;
    for (let i = 0; i < width * height; i++) {
      const l = lum(i);
      if (l < maxL * 0.1) { sum += l; n++; }
    }
    const mean = n ? sum / n : 1;
    if (removeSun) {
      const cap = mean * 4;
      for (let i = 0; i < width * height; i++) {
        const l = lum(i);
        if (l > cap) {
          const k = cap / l;
          data[i * ch] *= k; data[i * ch + 1] *= k; data[i * ch + 2] *= k;
        }
      }
      tex.needsUpdate = true;
    }
    // equirect: u = atan2(z, x) / 2π + 0.5
    const px = maxI % width;
    const hdrLon = (px / width - 0.5) * Math.PI * 2;
    const gameLon = Math.PI / 2 - sunAzimuth;
    const rotationY = gameLon - hdrLon;

    tex.mapping = THREE.EquirectangularReflectionMapping;
    const pmrem = new THREE.PMREMGenerator(renderer);
    const rt = pmrem.fromEquirectangular(tex);
    pmrem.dispose();
    tex.dispose();
    return { texture: rt.texture, rotationY, meanLuminance: mean };
  },
};
