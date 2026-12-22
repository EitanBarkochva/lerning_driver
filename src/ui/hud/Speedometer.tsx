import type { GameSnapshot } from '../../types';

/** נקודה על קשת — זווית במעלות (0 = ימינה, עם כיוון השעון) */
function polar(cx: number, cy: number, r: number, deg: number) {
  const a = (deg * Math.PI) / 180;
  return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
}

function arc(cx: number, cy: number, r: number, from: number, to: number) {
  const s = polar(cx, cy, r, from);
  const e = polar(cx, cy, r, to);
  const large = to - from > 180 ? 1 : 0;
  return `M ${s.x} ${s.y} A ${r} ${r} 0 ${large} 1 ${e.x} ${e.y}`;
}

const START = 135;
const SWEEP = 270;

/**
 * Speedometer — מד מהירות עגול עם סימון המהירות המותרת, הילוך ואיתותים.
 */
export function Speedometer({ snap }: { snap: GameSnapshot }) {
  const maxDial = snap.speedLimitKmh > 90 ? 200 : 140;
  const frac = Math.min(1, snap.speedKmh / maxDial);
  const limitFrac = Math.min(1, snap.speedLimitKmh / maxDial);
  const over = snap.speedKmh > snap.speedLimitKmh + 2;
  const color = over ? '#f87171' : '#22d3ee';

  const ticks = [];
  for (let v = 0; v <= maxDial; v += 20) {
    const deg = START + (v / maxDial) * SWEEP;
    const a = polar(100, 100, 82, deg);
    const b = polar(100, 100, 74, deg);
    const t = polar(100, 100, 62, deg);
    ticks.push(
      <g key={v}>
        <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#64748b" strokeWidth={2} />
        <text x={t.x} y={t.y} fill="#94a3b8" fontSize="10" textAnchor="middle" dominantBaseline="middle" className="num">
          {v}
        </text>
      </g>,
    );
  }
  const limitDeg = START + limitFrac * SWEEP;
  const l1 = polar(100, 100, 92, limitDeg);
  const l2 = polar(100, 100, 72, limitDeg);

  return (
    <div className="glass relative h-[140px] w-[140px] rounded-full sm:h-[200px] sm:w-[200px]" dir="ltr">
      <svg viewBox="0 0 200 200" className="h-full w-full">
        <path d={arc(100, 100, 88, START, START + SWEEP)} stroke="rgba(148,163,184,0.15)" strokeWidth={8} fill="none" strokeLinecap="round" />
        {frac > 0.002 && (
          <path d={arc(100, 100, 88, START, START + frac * SWEEP)} stroke={color} strokeWidth={8} fill="none" strokeLinecap="round" style={{ filter: `drop-shadow(0 0 6px ${color})` }} />
        )}
        {/* סל"ד — קשת פנימית דקה */}
        <path d={arc(100, 100, 48, START, START + snap.rpm01 * SWEEP)} stroke="rgba(251,191,36,0.6)" strokeWidth={3} fill="none" strokeLinecap="round" />
        {ticks}
        <line x1={l1.x} y1={l1.y} x2={l2.x} y2={l2.y} stroke="#ef4444" strokeWidth={4} strokeLinecap="round" />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <div className={`num text-4xl font-bold leading-none sm:text-6xl ${over ? 'text-rose-400' : 'text-white'}`}>{snap.speedKmh}</div>
        <div className="mt-1 text-[11px] tracking-widest text-slate-400">קמ״ש</div>
        <div className="mt-2 flex items-center gap-3">
          <span className={`text-lg ${snap.leftSignal || snap.hazard ? 'animate-blink text-emerald-400' : 'text-slate-700'}`}>◀</span>
          <span className={`num rounded-md px-2 text-sm font-bold ${snap.gear === 'R' ? 'bg-rose-500 text-white' : 'bg-white/10 text-brand'}`}>{snap.gear}</span>
          <span className={`text-lg ${snap.rightSignal || snap.hazard ? 'animate-blink text-emerald-400' : 'text-slate-700'}`}>▶</span>
        </div>
      </div>
    </div>
  );
}
