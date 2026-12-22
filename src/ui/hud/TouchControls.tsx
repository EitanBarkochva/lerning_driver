import { useRef, type PointerEvent as RPointerEvent } from 'react';
import type { Game } from '../../game/Game';

/**
 * TouchControls — שליטה במסך מגע: הגה (גרירה), דוושות גז/בלם, איתותים והילוך.
 * שולח את הקלט ישירות ל-InputManager של המשחק.
 */
export function TouchControls({ game }: { game: Game }) {
  const wheelRef = useRef<HTMLDivElement>(null);
  const knobRef = useRef<HTMLDivElement>(null);

  const steerFrom = (e: RPointerEvent) => {
    const el = wheelRef.current!;
    const rect = el.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width; // 0..1
    const steer = Math.max(-1, Math.min(1, (x - 0.5) * 2.2));
    game.input.setTouch({ steer });
    if (knobRef.current) knobRef.current.style.transform = `translateX(${steer * 34}px)`;
  };
  const releaseSteer = () => {
    game.input.setTouch({ steer: 0 });
    if (knobRef.current) knobRef.current.style.transform = 'translateX(0)';
  };

  const pedal = (key: 'throttle' | 'brake', label: string, cls: string) => (
    <button
      className={`h-20 w-16 select-none rounded-2xl border text-sm font-bold active:scale-95 ${cls}`}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        game.input.setTouch({ [key]: true });
      }}
      onPointerUp={() => game.input.setTouch({ [key]: false })}
      onPointerCancel={() => game.input.setTouch({ [key]: false })}
    >
      {label}
    </button>
  );

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-3 touch-none" dir="ltr">
      {/* הגה */}
      <div className="pointer-events-auto flex flex-col items-center gap-2">
        <div className="flex gap-2">
          <button className="glass h-10 w-12 rounded-xl text-emerald-300" onClick={() => game.input.toggleSignal('left')}>◀</button>
          <button className="glass h-10 w-12 rounded-xl text-emerald-300" onClick={() => game.input.toggleSignal('right')}>▶</button>
        </div>
        <div
          ref={wheelRef}
          className="glass relative flex h-16 w-36 items-center justify-center rounded-full"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            steerFrom(e);
          }}
          onPointerMove={(e) => e.buttons && steerFrom(e)}
          onPointerUp={releaseSteer}
          onPointerCancel={releaseSteer}
        >
          <div ref={knobRef} className="h-12 w-12 rounded-full bg-brand/80 shadow-lg shadow-cyan-500/40 transition-transform duration-75" />
        </div>
      </div>
      {/* דוושות */}
      <div className="pointer-events-auto flex items-end gap-2">
        <button className="glass h-10 w-12 rounded-xl text-sm font-bold" onClick={() => game.toggleGear()}>D/R</button>
        {pedal('brake', 'בלם', 'border-rose-400/40 bg-rose-500/20 text-rose-200')}
        {pedal('throttle', 'גז', 'border-emerald-400/40 bg-emerald-500/20 text-emerald-200')}
      </div>
    </div>
  );
}
