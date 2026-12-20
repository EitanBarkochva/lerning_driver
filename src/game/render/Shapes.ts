import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Shapes — צורות "טבעיות" ועזרי UV.
 */

/** גוש עלווה: כדור "גבשושי" (רעש על הקודקודים) עם נורמלים חלקים — לא מצולע כמו בציור */
export function lumpySphere(seed: number, detail = 3, amount = 0.28): THREE.BufferGeometry {
  let g: THREE.BufferGeometry = new THREE.IcosahedronGeometry(1, detail);
  g.deleteAttribute('normal');
  g.deleteAttribute('uv');
  g = mergeVertices(g);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n =
      Math.sin(v.x * 3.1 + seed) * Math.cos(v.y * 2.7 - seed * 0.7) * 0.5 +
      Math.sin(v.z * 5.3 + v.x * 2.1 + seed * 1.9) * 0.3 +
      Math.sin(v.y * 9.1 + v.z * 7.7 + seed) * 0.2;
    v.multiplyScalar(1 + n * amount);
    pos.setXYZ(i, v.x, v.y * 0.86, v.z);
  }
  g.computeVertexNormals();
  // UV כדורי פשוט — לטקסטורת העלים
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    uv[i * 2] = (Math.atan2(v.z, v.x) / (Math.PI * 2) + 0.5) * 5;
    uv[i * 2 + 1] = (Math.acos(THREE.MathUtils.clamp(v.y, -1, 1)) / Math.PI) * 3;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}


/**
 * UV לפי מטרים: משטח שטוח (במישור XY, לפני שמשכיבים אותו) מקבל UV = מיקום / גודל אריח.
 * כך האספלט בצומת והמרצפות בפינות נראים באותו קנה מידה כמו ברחוב (אריח = 4 מ').
 */
export function worldUV<T extends THREE.BufferGeometry>(geo: T, tile = 4): T {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = pos.getX(i) / tile;
    uv[i * 2 + 1] = pos.getY(i) / tile;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}
