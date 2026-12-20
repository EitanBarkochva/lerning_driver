import { CheckCircle2, Timer, Trophy, XCircle } from 'lucide-react';
import type { ArenaStatus, ParkingStatus } from '../../types';
import { LABELS } from '../labels';
import { Bar } from '../common/ui';

/** צבע לפי מרחק חיישן */
function sensorColor(d: number): string {
  if (d < 0.35) return '#ef4444';
  if (d < 0.8) return '#f59e0b';
  if (d < 1.6) return '#facc15';
  return 'rgba(148,163,184,0.18)';
}

/**
 * ParkingPanel — חיישני חניה (מבט על הרכב), אחוז יישור ובדיקות החוק.
 */
export function ParkingPanel({ status }: { status: ParkingStatus }) {
  const s = status.sensors;
  const minDist = Math.min(...Object.values(s));
  const checks: { ok: boolean; text: string }[] = [
    { ok: status.distanceM < 0.9, text: `מרכז המקום (${status.distanceM.toFixed(2)} מ׳)` },
    { ok: status.angleErrorDeg <= 10, text: `זווית ישרה (${status.angleErrorDeg}°)` },
  ];
  if (status.curbCm !== null) checks.push({ ok: status.curbCm <= 40, text: `עד 40 ס״מ מהמדרכה (${status.curbCm})` });
  if (status.wheelsTurnedOk !== null) checks.push({ ok: status.wheelsTurnedOk, text: 'גלגלים מופנים מהמדרכה' });

  return (
    <div className="glass w-52 rounded-2xl p-3 sm:w-60 sm:p-4">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-sm font-bold text-white">חניה {LABELS.parking[status.kind]}</span>
        <span className="num text-lg font-bold text-brand">{status.alignedPercent}%</span>
      </div>
      <Bar value={status.alignedPercent} />

      {/* מבט על הרכב עם קשתות חיישנים */}
      <svg viewBox="0 0 120 150" className="mx-auto my-3 hidden h-32 sm:block" direction="ltr">
        {/* קדימה */}
        <path d="M30 34 Q60 4 90 34" stroke={sensorColor(s.front)} strokeWidth={7} fill="none" strokeLinecap="round" />
        <path d="M18 44 Q22 26 34 20" stroke={sensorColor(s.frontLeft)} strokeWidth={6} fill="none" strokeLinecap="round" />
        <path d="M102 44 Q98 26 86 20" stroke={sensorColor(s.frontRight)} strokeWidth={6} fill="none" strokeLinecap="round" />
        {/* אחורה */}
        <path d="M30 116 Q60 146 90 116" stroke={sensorColor(s.rear)} strokeWidth={7} fill="none" strokeLinecap="round" />
        <path d="M18 106 Q22 124 34 130" stroke={sensorColor(s.rearLeft)} strokeWidth={6} fill="none" strokeLinecap="round" />
        <path d="M102 106 Q98 124 86 130" stroke={sensorColor(s.rearRight)} strokeWidth={6} fill="none" strokeLinecap="round" />
        {/* הרכב */}
        <rect x={40} y={36} width={40} height={78} rx={12} fill="#22d3ee" opacity={0.9} />
        <rect x={45} y={52} width={30} height={16} rx={4} fill="#0b1220" />
        <rect x={45} y={92} width={30} height={10} rx={3} fill="#0b1220" />
      </svg>
      <div className="my-2 text-center text-xs text-slate-400 sm:mb-3 sm:mt-0">
        מכשול קרוב: <span className="num font-bold text-white">{minDist >= 3 ? '—' : `${Math.round(minDist * 100)} ס״מ`}</span>
      </div>

      <div className="space-y-1.5">
        {checks.map((c) => (
          <div key={c.text} className="flex items-center gap-2 text-xs">
            {c.ok ? <CheckCircle2 size={14} className="text-emerald-400" /> : <XCircle size={14} className="text-slate-500" />}
            <span className={c.ok ? 'text-emerald-200' : 'text-slate-400'}>{c.text}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * ArenaPanel — שעון, מצב התרגיל ושיא אישי.
 */
export function ArenaPanel({ status }: { status: ArenaStatus }) {
  const phaseColor = { ready: 'text-slate-300', running: 'text-brand', passed: 'text-emerald-400', failed: 'text-rose-400' }[status.phase];
  return (
    <div className="glass w-52 rounded-2xl p-3 sm:w-60 sm:p-4">
      <div className="mb-3 flex items-center justify-between">
        <span className="text-sm font-bold text-white">{LABELS.drill[status.drill]}</span>
        {status.bestHe && (
          <span className="chip bg-amber-400/15 text-amber-300">
            <Trophy size={12} /> {status.bestHe}
          </span>
        )}
      </div>
      <div className="mb-3 flex items-center gap-2">
        <Timer size={20} className={phaseColor} />
        <span className={`num text-3xl font-bold ${phaseColor}`}>{status.timeSec.toFixed(2)}</span>
      </div>
      <div className="mb-3 grid grid-cols-2 gap-2 text-center text-xs">
        <div className="rounded-lg bg-white/5 py-1.5">
          קונוסים שנפגעו
          <div className={`num text-lg font-bold ${status.conesHit ? 'text-rose-400' : 'text-white'}`}>{status.conesHit}</div>
        </div>
        {status.drill === 'slalom' ? (
          <div className="rounded-lg bg-white/5 py-1.5">
            שערים
            <div className="num text-lg font-bold text-white">{status.gatesPassed}/{status.gatesTotal}</div>
          </div>
        ) : (
          <div className="rounded-lg bg-white/5 py-1.5">
            מרחק בלימה
            <div className="num text-lg font-bold text-white">{status.stoppingDistM === null ? '—' : `${status.stoppingDistM.toFixed(1)}`}</div>
          </div>
        )}
      </div>
      <p className={`text-sm leading-snug ${phaseColor}`}>{status.messageHe}</p>
    </div>
  );
}
