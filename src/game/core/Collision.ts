/**
 * Collision — בדיקות התנגשות פשוטות בדו-ממד (מבט מלמעלה, X/Z).
 *
 * רכב = 3 עיגולים לאורכו (קדמי, אמצעי, אחורי).
 * זה הרבה יותר פשוט מבדיקת מלבנים מסובבים, ומדויק מספיק למשחק.
 */
export interface Circle {
  x: number;
  z: number;
  r: number;
}

/** קופסה מיושרת לצירים (מכונית חונה, מדרכה, קיר...) */
export interface Box {
  x: number;
  z: number;
  halfW: number; // חצי רוחב ב-X
  halfL: number; // חצי אורך ב-Z
}

export const Collision = {
  /** 3 עיגולים שמכסים רכב */
  carCircles(x: number, z: number, yaw: number, length: number, width: number): Circle[] {
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    const r = width / 2;
    const off = length / 2 - r;
    return [-off, 0, off].map((o) => ({ x: x + fx * o, z: z + fz * o, r }));
  },

  /** אם שתי קבוצות עיגולים נוגעות — מחזיר וקטור "הדיפה" (אחרת null) */
  circlesHit(a: Circle[], b: Circle[]): { x: number; z: number } | null {
    for (const c1 of a) {
      for (const c2 of b) {
        const dx = c1.x - c2.x;
        const dz = c1.z - c2.z;
        const d = Math.hypot(dx, dz);
        const overlap = c1.r + c2.r - d;
        if (overlap > 0) {
          const n = d || 1;
          return { x: (dx / n) * (overlap + 0.05), z: (dz / n) * (overlap + 0.05) };
        }
      }
    }
    return null;
  },

  /** עיגולים מול קופסה */
  circlesVsBox(circles: Circle[], box: Box): { x: number; z: number } | null {
    for (const c of circles) {
      const px = Math.max(box.x - box.halfW, Math.min(c.x, box.x + box.halfW));
      const pz = Math.max(box.z - box.halfL, Math.min(c.z, box.z + box.halfL));
      const dx = c.x - px;
      const dz = c.z - pz;
      const d = Math.hypot(dx, dz);
      if (d < c.r) {
        if (d === 0) return { x: 0, z: c.z > box.z ? 0.3 : -0.3 };
        return { x: (dx / d) * (c.r - d + 0.05), z: (dz / d) * (c.r - d + 0.05) };
      }
    }
    return null;
  },

  /** המרחק מנקודה לקופסה (0 אם בפנים) — לחיישני החניה */
  pointToBox(x: number, z: number, box: Box): number {
    const dx = Math.max(0, Math.abs(x - box.x) - box.halfW);
    const dz = Math.max(0, Math.abs(z - box.z) - box.halfL);
    return Math.hypot(dx, dz);
  },
};
