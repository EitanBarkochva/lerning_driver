import { useState } from 'react';
import type { Report, TimelinePoint } from '../../students/StudentReport';

const KIND_HE = { full: 'מבחן מלא', topic: 'בחינת נושא', signs: 'בחינת תמרורים' } as const;
const PASS = 87;
const fmtDate = (t: number) => new Date(t).toLocaleDateString('he-IL', { day: '2-digit', month: '2-digit' });

/**
 * ProgressChart — "התקדמות לאורך זמן": ציון כל בחינה (נקודה ✓/✗) + ממוצע נע של 3 (קו).
 * ציר אחד (0–100%), קו מקווקו ברף המעבר, ריחוף מציג את פרטי הבחינה.
 */
export function ProgressChart({ points }: { points: TimelinePoint[] }) {
  const [hover, setHover] = useState<number | null>(null);
  if (points.length === 0) return <p className="py-8 text-center text-sm text-slate-500">עוד אין בחינות. אחרי הבחינה הראשונה יופיע כאן גרף.</p>;
  const W = 560;
  const H = 180;
  const L = 34;
  const R = 12;
  const T = 10;
  const B = 24;
  const n = points.length;
  // ב-RTL הזמן זורם מימין לשמאל? בגרפים נשארים משמאל לימין — המוסכמה המוכרת
  const x = (i: number) => (n === 1 ? (L + W - R) / 2 : L + (i / (n - 1)) * (W - L - R));
  const y = (v: number) => T + (1 - v / 100) * (H - T - B);
  const avgPath = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.avg).toFixed(1)}`).join(' ');
  const step = Math.max(1, Math.ceil(n / 6));
  const h = hover !== null ? points[hover] : null;

  return (
    <div className="relative" dir="ltr">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="ציוני בחינות לאורך זמן" onMouseLeave={() => setHover(null)}>
        {[0, 25, 50, 75, 100].map((v) => (
          <g key={v}>
            <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="#ffffff" strokeOpacity={0.06} />
            <text x={L - 6} y={y(v) + 3} textAnchor="end" fontSize="9" fill="#64748b">{v}%</text>
          </g>
        ))}
        <line x1={L} x2={W - R} y1={y(PASS)} y2={y(PASS)} stroke="#fbbf24" strokeOpacity={0.7} strokeDasharray="4 3" />
        <text x={L + 4} y={y(PASS) + 12} textAnchor="start" fontSize="9" fill="#fbbf24">רף מעבר {PASS}%</text>
        {n > 1 && <path d={avgPath} fill="none" stroke="#22d3ee" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />}
        {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={T} y2={H - B} stroke="#ffffff" strokeOpacity={0.25} />}
        {points.map((p, i) => (
          <g key={i}>
            <circle cx={x(i)} cy={y(p.pct)} r={hover === i ? 6 : 4.5} fill={p.passed ? '#34d399' : '#f87171'} stroke="#0b1220" strokeWidth={2} />
            {i % step === 0 || i === n - 1 ? (
              <text x={x(i)} y={H - 8} textAnchor="middle" fontSize="9" fill="#64748b">{fmtDate(p.at)}</text>
            ) : null}
            {/* אזור ריחוף רחב מהנקודה */}
            <rect x={x(i) - (W - L - R) / Math.max(2, n) / 2} y={T} width={(W - L - R) / Math.max(2, n)} height={H - T - B} fill="transparent" onMouseEnter={() => setHover(i)} onTouchStart={() => setHover(i)} />
          </g>
        ))}
      </svg>
      {h && (
        <div
          className="pointer-events-none absolute top-0 rounded-lg border border-white/10 bg-ink-950/95 px-2.5 py-1.5 text-xs text-slate-200 shadow-xl"
          style={{ left: `${(x(hover!) / W) * 100}%`, transform: `translateX(${x(hover!) > W / 2 ? '-105%' : '5%'})` }}
          dir="rtl"
        >
          <div className="font-bold text-white">{KIND_HE[h.kind]} · {fmtDate(h.at)}</div>
          <div>ציון: <b className="num">{h.pct}%</b> {h.passed ? '✓ עבר' : '✗ נכשל'}</div>
          <div className="text-slate-400">ממוצע 3 אחרונות: <span className="num">{h.avg}%</span></div>
        </div>
      )}
      <div className="mt-1 flex flex-wrap justify-center gap-4 text-xs text-slate-400" dir="rtl">
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />✓ עבר</span>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-rose-400" />✗ נכשל</span>
        {n > 1 && <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 rounded bg-cyan-400" />ממוצע נע (3 בחינות)</span>}
      </div>
    </div>
  );
}

/** פעילות יומית: עמודה = שאלות שנענו ביום, ריחוף מציג דיוק */
export function DailyBars({ days }: { days: Report['days'] }) {
  const [hover, setHover] = useState<number | null>(null);
  if (days.length === 0) return <p className="py-4 text-center text-sm text-slate-500">עוד אין ימי תרגול.</p>;
  const max = Math.max(...days.map((d) => d.answered), 1);
  const h = hover !== null ? days[hover] : null;
  return (
    <div>
      <div className="flex h-24 items-end gap-1" dir="ltr" onMouseLeave={() => setHover(null)}>
        {days.map((d, i) => (
          <div key={d.day} className="flex h-full flex-1 cursor-default items-end" onMouseEnter={() => setHover(i)} onTouchStart={() => setHover(i)}>
            <div className={`w-full rounded-t ${hover === i ? 'bg-cyan-300' : 'bg-cyan-400/70'}`} style={{ height: `${Math.max(4, (d.answered / max) * 100)}%` }} />
          </div>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[10px] text-slate-500" dir="ltr">
        <span>{days[0].day.slice(5).split('-').reverse().join('/')}</span>
        <span>{days[days.length - 1].day.slice(5).split('-').reverse().join('/')}</span>
      </div>
      <div className="mt-1 h-4 text-center text-xs text-slate-300">
        {h ? (
          <>
            {h.day.split('-').reverse().join('/')}: <b className="num">{h.answered}</b> שאלות · <b className="num">{h.pct}%</b> נכון
          </>
        ) : (
          <span className="text-slate-500">ריחוף על עמודה — פרטי היום</span>
        )}
      </div>
    </div>
  );
}
