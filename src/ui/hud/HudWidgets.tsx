import { AlertTriangle, Fuel, Mountain, Siren } from 'lucide-react';
import { FINES } from '../../career/Fines';
import type { GameSnapshot, LightPhase, Violation } from '../../types';

/**
 * רכיבי HUD קטנים: תמרור מהירות, רמזור, שיפוע, עבירות, טיפ ומכ"ם.
 */

/** תמרור הגבלת מהירות עגול */
export function SpeedLimitSign({ kmh }: { kmh: number }) {
  return (
    <div className="flex h-14 w-14 items-center justify-center rounded-full border-[6px] border-red-600 bg-white shadow-lg">
      <span className="num text-lg font-extrabold text-black">{kmh}</span>
    </div>
  );
}

const LIGHT_TEXT: Record<LightPhase, string> = { green: 'ירוק', yellow: 'צהוב', red: 'אדום', redYellow: 'אדום-צהוב' };

/** רמזור קרוב: 3 נורות + מרחק */
export function TrafficLightBadge({ light }: { light: NonNullable<GameSnapshot['lightAhead']> }) {
  const on = (c: 'red' | 'yellow' | 'green') =>
    (c === 'red' && (light.phase === 'red' || light.phase === 'redYellow')) ||
    (c === 'yellow' && (light.phase === 'yellow' || light.phase === 'redYellow')) ||
    (c === 'green' && light.phase === 'green');
  const colors = { red: '#ef4444', yellow: '#f59e0b', green: '#22c55e' };
  return (
    <div className="glass flex items-center gap-3 rounded-2xl px-3 py-2">
      <div className="flex flex-col gap-1 rounded-lg bg-black/60 p-1.5">
        {(['red', 'yellow', 'green'] as const).map((c) => (
          <span key={c} className="h-3.5 w-3.5 rounded-full" style={{ background: on(c) ? colors[c] : '#1f2937', boxShadow: on(c) ? `0 0 10px ${colors[c]}` : 'none' }} />
        ))}
      </div>
      <div>
        <div className="text-xs text-slate-400">רמזור · {LIGHT_TEXT[light.phase]}</div>
        <div className="num text-lg font-bold text-white">{light.distanceM} מ׳</div>
      </div>
    </div>
  );
}

/** כיכר לפנינו: תמרור 303 + מרחק + תזכורת */
export function RoundaboutBadge({ distanceM }: { distanceM: number }) {
  return (
    <div className="glass flex items-center gap-3 rounded-2xl px-3 py-2">
      <svg viewBox="0 0 40 40" className="h-10 w-10 shrink-0">
        <circle cx="20" cy="20" r="19" fill="#1d5fbf" stroke="#fff" strokeWidth="2" />
        {[0, 120, 240].map((a) => (
          <g key={a} transform={`rotate(${a} 20 20)`}>
            <path d="M20 8 A12 12 0 0 1 30.4 14" fill="none" stroke="#fff" strokeWidth="3.2" />
            <path d="M32.5 11.5 L31.6 17.6 L26.4 14.8 Z" fill="#fff" />
          </g>
        ))}
      </svg>
      <div>
        <div className="text-xs text-slate-400">כיכר · תן זכות קדימה</div>
        <div className="num text-lg font-bold text-white">{distanceM} מ׳</div>
      </div>
    </div>
  );
}

/** מד דלק: פס עם צבע לפי הכמות + "מתדלק..." בזמן תדלוק */
export function FuelGauge({ percent, refueling }: { percent: number; refueling: boolean }) {
  const color = percent < 5 ? '#ef4444' : percent < 15 ? '#f59e0b' : '#22c55e';
  return (
    <div className={`glass flex w-40 items-center gap-2 rounded-2xl px-3 py-2 ${percent < 5 ? 'border-rose-500/50' : ''}`}>
      <Fuel size={18} style={{ color }} className={percent < 15 && !refueling ? 'animate-blink' : ''} />
      <div className="flex-1">
        <div className="flex justify-between text-[11px] text-slate-400">
          <span>{refueling ? 'מתדלק…' : 'דלק'}</span>
          <span className="num font-bold text-white">{percent}%</span>
        </div>
        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-700/70">
          <div className={`h-full rounded-full transition-all ${refueling ? 'animate-pulse' : ''}`} style={{ width: `${percent}%`, background: color }} />
        </div>
      </div>
    </div>
  );
}

/** תחנת דלק לפנינו */
export function StationBadge({ distanceM }: { distanceM: number }) {
  return (
    <div className="glass flex items-center gap-3 rounded-2xl px-3 py-2">
      <div className="flex h-10 w-9 shrink-0 items-center justify-center rounded-md border-2 border-white bg-[#1d5fbf]">
        <Fuel size={20} className="text-white" />
      </div>
      <div>
        <div className="text-xs text-slate-400">תחנת דלק</div>
        <div className="num text-lg font-bold text-white">{distanceM > 0 ? `${distanceM} מ׳` : 'כאן מימין'}</div>
      </div>
    </div>
  );
}

/** התראת חירום (תקלה / דלק) */
export function AlertBanner({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <div className="animate-pop flex max-w-xl items-center gap-2 rounded-2xl border border-rose-400/60 bg-rose-950/85 px-4 py-2.5 text-sm font-semibold text-rose-50 shadow-lg backdrop-blur">
      <Siren size={18} className="animate-blink shrink-0 text-rose-300" />
      <span>{text}</span>
    </div>
  );
}

export function SlopeBadge({ percent }: { percent: number }) {
  if (Math.abs(percent) < 2) return null;
  return (
    <div className="glass flex items-center gap-2 rounded-2xl px-3 py-2 text-sm">
      <Mountain size={16} className="text-amber-300" />
      <span className="num font-bold">{percent > 0 ? '▲' : '▼'} {Math.abs(percent)}%</span>
    </div>
  );
}

/** רשימת העבירות האחרונות */
export function ViolationsFeed({ violations, money }: { violations: Violation[]; money?: 'fine' | 'test' | false }) {
  return (
    <div className="flex w-64 flex-col gap-1.5">
      {violations.slice(0, 4).map((v, i) => (
        <div key={v.id} className="glass animate-pop flex items-center gap-2 rounded-xl border-rose-500/30 px-3 py-2 text-sm" style={{ opacity: 1 - i * 0.2 }}>
          <AlertTriangle size={16} className="shrink-0 text-rose-400" />
          <span className="flex-1 leading-tight">{v.textHe}</span>
          <span className="num text-xs font-bold text-rose-300">{money === 'fine' ? (v.fine === 0 ? 'אזהרה' : `−₪${v.fine ?? FINES[v.kind].amount}`) : money === 'test' ? (FINES[v.kind].serious ? 'פסילה' : 'טעות') : `-${v.penalty}`}</span>
        </div>
      ))}
    </div>
  );
}

/** הודעה מהמורה במרכז העליון */
export function TipBanner({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <div className="glass animate-pop rounded-2xl border-brand/30 px-4 py-2 text-center text-sm font-semibold text-cyan-100">
      🎓 {text}
    </div>
  );
}

/** מכ"ם קטן — מבט מלמעלה על מה שסביב הרכב */
export function Radar({ points }: { points: GameSnapshot['radar'] }) {
  const size = 132;
  const scale = size / 2 / 45; // 45 מטר לכל כיוון
  return (
    <div className="glass relative overflow-hidden rounded-2xl" style={{ width: size, height: size }} dir="ltr">
      <svg width={size} height={size}>
        <circle cx={size / 2} cy={size / 2} r={size / 2 - 6} fill="none" stroke="rgba(148,163,184,0.12)" />
        <circle cx={size / 2} cy={size / 2} r={size / 4} fill="none" stroke="rgba(148,163,184,0.12)" />
        <line x1={size / 2} y1={0} x2={size / 2} y2={size} stroke="rgba(148,163,184,0.08)" />
        {points.map((p, i) => {
          const x = size / 2 + p.x * scale;
          const y = size / 2 - p.z * scale;
          if (p.kind === 'car') return <rect key={i} x={x - 3} y={y - 5} width={6} height={10} rx={2} fill="#94a3b8" />;
          if (p.kind === 'pedestrian') return <circle key={i} cx={x} cy={y} r={3} fill="#fbbf24" />;
          return <polygon key={i} points={`${x},${y - 3} ${x - 3},${y + 3} ${x + 3},${y + 3}`} fill="#fb923c" />;
        })}
        <polygon points={`${size / 2},${size / 2 - 8} ${size / 2 - 5},${size / 2 + 6} ${size / 2 + 5},${size / 2 + 6}`} fill="#22d3ee" />
      </svg>
    </div>
  );
}
