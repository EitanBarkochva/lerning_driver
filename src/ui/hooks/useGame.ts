import { useEffect, useRef, useState } from 'react';
import { Game } from '../../game/Game';
import type { GameSettings, GameSnapshot } from '../../types';

/**
 * useGame — ה"גשר" בין React למשחק.
 *   • יוצר Game כשהקומפוננטה עולה, ומשמיד אותו כשהיא יורדת
 *   • מחזיק את תמונת המצב האחרונה (snapshot) כ-state של React
 */
export function useGame(settings: GameSettings) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [game, setGame] = useState<Game | null>(null);
  const [snap, setSnap] = useState<GameSnapshot | null>(null);

  useEffect(() => {
    const g = new Game(containerRef.current!, settings);
    const off = g.onSnapshot(setSnap);
    // בפיתוח בלבד: גישה למשחק מהקונסול (לבדיקות אוטומטיות)
    if (import.meta.env.DEV) (window as unknown as { __game?: Game }).__game = g;
    setGame(g);
    return () => {
      off();
      g.dispose();
      setGame(null);
    };
    // ההגדרות נקבעות ביציאה מהתפריט — לא משנים אותן באמצע נסיעה
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { containerRef, game, snap };
}
