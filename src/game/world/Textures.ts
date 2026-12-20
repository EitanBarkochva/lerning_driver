import * as THREE from 'three';

/**
 * Textures — טקסטורות שמצוירות בקוד על Canvas (בלי קבצי תמונה).
 * כל טקסטורה נוצרת פעם אחת ונשמרת בזיכרון (cache).
 */
const cache = new Map<string, THREE.Texture>();

function make(key: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): THREE.Texture {
  const hit = cache.get(key);
  if (hit) return hit;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  draw(ctx);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cache.set(key, tex);
  return tex;
}

export const Textures = {
  /** אספלט עם "גרעיניות" */
  asphalt(): THREE.Texture {
    const t = make('asphalt', 256, 256, (ctx) => {
      ctx.fillStyle = '#3a3d42';
      ctx.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 5000; i++) {
        const g = 40 + Math.random() * 40;
        ctx.fillStyle = `rgba(${g},${g},${g + 4},0.5)`;
        ctx.fillRect(Math.random() * 256, Math.random() * 256, 1.5, 1.5);
      }
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  },

  /** אור מפנס רחוב על הקרקע: מרכז בהיר שדועך בהדרגה (כמו אור אמיתי, ריבוע המרחק) */
  lightPool(): THREE.Texture {
    return make('lightPool', 128, 128, (ctx) => {
      const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
      for (let i = 0; i <= 10; i++) {
        const t = i / 10;
        const a = 1 / (1 + 14 * t * t) - 1 / 15 * t;
        g.addColorStop(t, `rgba(255,255,255,${Math.max(0, a).toFixed(3)})`);
      }
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
    });
  },

  /** חזית בניין עם חלונות. lit = האם החלונות מוארים (לילה) */
  facade(lit: boolean): THREE.Texture {
    const t = make(`facade-${lit}`, 128, 256, (ctx) => {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, 128, 256);
      for (let y = 8; y < 256; y += 21) {
        for (let x = 8; x < 128; x += 24) {
          const on = lit && Math.random() < 0.45;
          ctx.fillStyle = on ? '#ffd890' : '#3b4a5c';
          ctx.fillRect(x, y, 14, 13);
        }
      }
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  },

  /** חזית בית נמוך בשכונה: שתי קומות, חלונות עם תריסים ודלת */
  houseFacade(lit: boolean): THREE.Texture {
    const t = make(`house-${lit}`, 128, 128, (ctx) => {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, 128, 128);
      for (const y of [18, 74]) {
        for (const x of [14, 54, 94]) {
          if (y === 74 && x === 54) continue; // דלת
          ctx.fillStyle = '#6b8f71';
          ctx.fillRect(x - 5, y - 2, 30, 34); // תריסים
          ctx.fillStyle = lit && Math.random() < 0.5 ? '#ffd890' : '#3b4a5c';
          ctx.fillRect(x, y, 20, 30);
        }
      }
      ctx.fillStyle = '#7a4b2a';
      ctx.fillRect(54, 72, 20, 56);
    });
    t.wrapS = THREE.RepeatWrapping;
    return t;
  },

  /** תמרור הגבלת מהירות (עיגול אדום עם מספר) */
  speedLimit(kmh: number): THREE.Texture {
    return make(`limit-${kmh}`, 128, 128, (ctx) => {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(64, 64, 62, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#d4202a';
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.arc(64, 64, 54, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#111';
      ctx.font = 'bold 50px Arial';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(kmh), 64, 68);
    });
  },

  /** תמרור 303 — מעגל תנועה (עיגול כחול עם 3 חיצים) */
  roundaboutSign(): THREE.Texture {
    return make('sign-303', 128, 128, (ctx) => {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(64, 64, 63, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1d4ed8';
      ctx.beginPath();
      ctx.arc(64, 64, 58, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.fillStyle = '#ffffff';
      ctx.lineWidth = 9;
      for (let i = 0; i < 3; i++) {
        const a0 = (i * 2 * Math.PI) / 3 - Math.PI / 2;
        const a1 = a0 + 1.5;
        ctx.beginPath();
        ctx.arc(64, 64, 30, a0, a1);
        ctx.stroke();
        // ראש חץ בסוף הקשת (נגד כיוון השעון במבט מלמעלה = עם כיוון השעון על התמרור)
        const hx = 64 + 30 * Math.cos(a1);
        const hy = 64 + 30 * Math.sin(a1);
        const tx = -Math.sin(a1), ty = Math.cos(a1);
        ctx.beginPath();
        ctx.moveTo(hx + tx * 14, hy + ty * 14);
        ctx.lineTo(hx - ty * 11, hy + tx * 11);
        ctx.lineTo(hx + ty * 11, hy - tx * 11);
        ctx.closePath();
        ctx.fill();
      }
    });
  },

  /** תמרור "תן זכות קדימה" — משולש הפוך */
  yieldSign(): THREE.Texture {
    return make('sign-yield', 128, 128, (ctx) => {
      ctx.fillStyle = '#d4202a';
      ctx.beginPath();
      ctx.moveTo(4, 10);
      ctx.lineTo(124, 10);
      ctx.lineTo(64, 120);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(26, 23);
      ctx.lineTo(102, 23);
      ctx.lineTo(64, 93);
      ctx.closePath();
      ctx.fill();
    });
  },

  /** תמרור 302 — "עצור" (מתומן אדום) */
  stopSign(): THREE.Texture {
    return make('sign-302', 128, 128, (ctx) => {
      const oct = (r: number) => {
        ctx.beginPath();
        for (let n = 0; n < 8; n++) {
          const a = Math.PI / 8 + (n * Math.PI) / 4;
          ctx.lineTo(64 + r * Math.cos(a), 64 + r * Math.sin(a));
        }
        ctx.closePath();
      };
      ctx.fillStyle = '#ffffff';
      oct(63);
      ctx.fill();
      ctx.fillStyle = '#c8102e';
      oct(57);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 40px Arial';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('עצור', 64, 58);
      ctx.font = 'bold 20px Arial';
      ctx.fillText('STOP', 64, 90);
    });
  },

  /** תמרור 402 — "אין כניסה" (עיגול אדום עם פס לבן) */
  noEntrySign(): THREE.Texture {
    return make('sign-402', 128, 128, (ctx) => {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(64, 64, 63, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#c8102e';
      ctx.beginPath();
      ctx.arc(64, 64, 59, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(18, 52, 92, 24);
    });
  },

  /** תמרור 432/433 — "אין פנייה שמאלה/ימינה" (עיגול לבן, חץ שחור, קו אדום) */
  noTurnSign(side: 'left' | 'right'): THREE.Texture {
    return make(`sign-noturn-${side}`, 128, 128, (ctx) => {
      ctx.fillStyle = '#c8102e';
      ctx.beginPath();
      ctx.arc(64, 64, 63, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(64, 64, 51, 0, Math.PI * 2);
      ctx.fill();
      // חץ: עולה מלמטה ופונה הצידה
      const s = side === 'left' ? -1 : 1;
      ctx.strokeStyle = '#111111';
      ctx.lineWidth = 12;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(64 - s * 10, 104);
      ctx.lineTo(64 - s * 10, 58);
      ctx.lineTo(64 + s * 18, 58);
      ctx.stroke();
      ctx.fillStyle = '#111111';
      ctx.beginPath();
      ctx.moveTo(64 + s * 38, 58);
      ctx.lineTo(64 + s * 16, 38);
      ctx.lineTo(64 + s * 16, 78);
      ctx.closePath();
      ctx.fill();
      // הקו האדום
      ctx.strokeStyle = '#c8102e';
      ctx.lineWidth = 11;
      ctx.beginPath();
      ctx.moveTo(28, 28);
      ctx.lineTo(100, 100);
      ctx.stroke();
    });
  },

  /** תמרור 309 — "רחוב חד-סטרי" (מלבן כחול עם חץ לבן) */
  oneWaySign(): THREE.Texture {
    return make('sign-oneway', 128, 128, (ctx) => {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, 128, 128);
      ctx.fillStyle = '#1d4ed8';
      ctx.fillRect(5, 5, 118, 118);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(54, 44, 20, 66);
      ctx.beginPath();
      ctx.moveTo(64, 12);
      ctx.lineTo(98, 50);
      ctx.lineTo(30, 50);
      ctx.closePath();
      ctx.fill();
    });
  },

  /** שלט שם רחוב (כחול-לבן, כמו בערים בישראל) */
  streetNameSign(name: string): THREE.Texture {
    return make(`street-${name}`, 256, 64, (ctx) => {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, 256, 64);
      ctx.fillStyle = '#1e3a8a';
      ctx.fillRect(4, 4, 248, 56);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 32px Arial';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.direction = 'rtl';
      ctx.fillText(name, 128, 34);
    });
  },

  /** חץ לבן על הכביש (סימון כיוון ברחוב חד-סטרי) */
  roadArrow(): THREE.Texture {
    const t = make('road-arrow', 64, 256, (ctx) => {
      ctx.clearRect(0, 0, 64, 256);
      ctx.fillStyle = '#f3f3f3';
      ctx.fillRect(24, 80, 16, 170);
      ctx.beginPath();
      ctx.moveTo(32, 4);
      ctx.lineTo(62, 90);
      ctx.lineTo(2, 90);
      ctx.closePath();
      ctx.fill();
    });
    return t;
  },

  /** פסים אדום-לבן אלכסוניים (מחסום) */
  barrier(): THREE.Texture {
    const t = make('barrier', 256, 32, (ctx) => {
      ctx.fillStyle = '#f3f3f3';
      ctx.fillRect(0, 0, 256, 32);
      ctx.fillStyle = '#d4202a';
      for (let x = -32; x < 256; x += 32) {
        ctx.beginPath();
        ctx.moveTo(x, 32);
        ctx.lineTo(x + 16, 32);
        ctx.lineTo(x + 32, 0);
        ctx.lineTo(x + 16, 0);
        ctx.closePath();
        ctx.fill();
      }
    });
    t.wrapS = THREE.RepeatWrapping;
    return t;
  },

  /** תמרור 401 — "הכניסה אסורה לכל רכב" (עיגול לבן עם שוליים אדומים) */
  closedRoadSign(): THREE.Texture {
    return make('sign-401', 128, 128, (ctx) => {
      ctx.fillStyle = '#c8102e';
      ctx.beginPath();
      ctx.arc(64, 64, 62, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(64, 64, 46, 0, Math.PI * 2);
      ctx.fill();
    });
  },

  /** תמרור אזהרה — "עבודות בדרך" (משולש אדום, פועל עם את חפירה) */
  roadworksSign(): THREE.Texture {
    return make('sign-works', 128, 128, (ctx) => {
      ctx.fillStyle = '#c8102e';
      ctx.beginPath();
      ctx.moveTo(64, 4);
      ctx.lineTo(124, 118);
      ctx.lineTo(4, 118);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(64, 26);
      ctx.lineTo(106, 106);
      ctx.lineTo(22, 106);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#111';
      ctx.beginPath();
      ctx.arc(58, 52, 6, 0, Math.PI * 2); // ראש
      ctx.fill();
      ctx.lineWidth = 6;
      ctx.strokeStyle = '#111';
      ctx.beginPath();
      ctx.moveTo(58, 58);
      ctx.lineTo(52, 80); // גוף
      ctx.lineTo(44, 98);
      ctx.moveTo(52, 80);
      ctx.lineTo(60, 98);
      ctx.moveTo(56, 64);
      ctx.lineTo(74, 76); // ידיים לאת
      ctx.moveTo(78, 62);
      ctx.lineTo(70, 96); // האת
      ctx.stroke();
      ctx.fillRect(64, 92, 28, 8); // ערימת עפר
    });
  },

  /** שלט "מעקף" צהוב עם חץ (side: 1 = ימינה, -1 = שמאלה, 0 = ישר) */
  detourSign(side: 1 | -1 | 0): THREE.Texture {
    return make(`detour-${side}`, 192, 96, (ctx) => {
      ctx.fillStyle = '#111';
      ctx.fillRect(0, 0, 192, 96);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(4, 4, 184, 88);
      ctx.fillStyle = '#111';
      ctx.font = 'bold 30px Arial';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.direction = 'rtl';
      ctx.fillText('מעקף', side === 0 ? 96 : side > 0 ? 120 : 72, side === 0 ? 26 : 48);
      ctx.save();
      ctx.translate(side > 0 ? 40 : side < 0 ? 152 : 96, side === 0 ? 76 : 48);
      // החץ מצביע ימינה כברירת מחדל; שמאלה = הפוך; ישר = למעלה
      ctx.rotate(side > 0 ? 0 : side < 0 ? Math.PI : -Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(26, 0);
      ctx.lineTo(4, -18);
      ctx.lineTo(4, -8);
      ctx.lineTo(-24, -8);
      ctx.lineTo(-24, 8);
      ctx.lineTo(4, 8);
      ctx.lineTo(4, 18);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    });
  },

  /** שלט תחנת אוטובוס (צהוב עם אוטובוס) */
  busStopSign(): THREE.Texture {
    return make('bus-stop', 128, 160, (ctx) => {
      ctx.fillStyle = '#111';
      ctx.fillRect(0, 0, 128, 160);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(4, 4, 120, 152);
      ctx.fillStyle = '#111';
      // אוטובוס פשוט
      ctx.fillRect(22, 34, 84, 46);
      ctx.fillStyle = '#facc15';
      for (const x of [30, 52, 74]) ctx.fillRect(x, 42, 16, 16);
      ctx.fillStyle = '#111';
      ctx.beginPath();
      ctx.arc(40, 84, 8, 0, Math.PI * 2);
      ctx.arc(88, 84, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = 'bold 28px Arial';
      ctx.textAlign = 'center';
      ctx.direction = 'rtl';
      ctx.fillText('תחנה', 64, 132);
    });
  },

  /** סימון חניה / משבצת מטרה */
  parkingTarget(): THREE.Texture {
    return make('parking-target', 128, 256, (ctx) => {
      ctx.fillStyle = 'rgba(34,211,238,0.18)';
      ctx.fillRect(0, 0, 128, 256);
      ctx.strokeStyle = 'rgba(34,211,238,0.95)';
      ctx.lineWidth = 8;
      ctx.setLineDash([22, 14]);
      ctx.strokeRect(6, 6, 116, 244);
      ctx.fillStyle = 'rgba(34,211,238,0.9)';
      ctx.font = 'bold 72px Arial';
      ctx.textAlign = 'center';
      ctx.fillText('P', 64, 150);
    });
  },

  /** תמרור שירות כחול: משאבת דלק + מרחק (למשל "500 מ׳"). distance=null → בלי מרחק */
  fuelSign(distance: string | null): THREE.Texture {
    return make(`fuel-${distance}`, 128, 160, (ctx) => {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, 128, 160);
      ctx.fillStyle = '#1d5fbf';
      ctx.fillRect(5, 5, 118, 150);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(18, 16, 92, distance ? 96 : 128);
      // משאבה
      ctx.fillStyle = '#1d5fbf';
      const top = distance ? 26 : 38;
      ctx.fillRect(38, top, 34, 70);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(43, top + 6, 24, 16);
      ctx.fillStyle = '#1d5fbf';
      ctx.fillRect(32, top + 66, 46, 8);
      ctx.strokeStyle = '#1d5fbf';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(72, top + 12);
      ctx.lineTo(86, top + 20);
      ctx.lineTo(86, top + 52);
      ctx.lineTo(78, top + 56);
      ctx.stroke();
      if (distance) {
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 30px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(distance, 64, 136);
      }
    });
  },

  /** חזית הגגון של תחנת הדלק */
  stationFascia(): THREE.Texture {
    return make('station-fascia', 512, 64, (ctx) => {
      ctx.fillStyle = '#0f7a43';
      ctx.fillRect(0, 0, 512, 64);
      ctx.fillStyle = '#f6c21c';
      ctx.fillRect(0, 50, 512, 14);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 38px Arial';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('תחנת דלק · 24/7', 256, 27);
    });
  },
};

/** מכפיל את קואורדינטות הטקסטורה של גיאומטריה — כדי שהטקסטורה תחזור על עצמה (למשל כל 4 מטר) */
export function tileUVs<T extends THREE.BufferGeometry>(geo: T, repeatU: number, repeatV: number): T {
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * repeatU, uv.getY(i) * repeatV);
  uv.needsUpdate = true;
  return geo;
}
