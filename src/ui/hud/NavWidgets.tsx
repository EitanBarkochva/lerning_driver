import { ArrowUp, CheckCircle2, CornerUpLeft, CornerUpRight, Fuel, MapPin, RefreshCw, Sparkles, Undo2 } from 'lucide-react';
import { useEffect, useRef } from 'react';
import type { MissionInfo, NavInstruction, NavMapData } from '../../types';

/**
 * רכיבי ניווט: כרטיס המשימה עם הוראת הפנייה הבאה, ומפת הניווט (קטנה / גדולה).
 */

/** מרחק קריא: "350 מ׳" / "1.2 ק״מ" */
export function formatDistance(m: number): string {
  if (m >= 1000) return `${(m / 1000).toFixed(1)} ק״מ`;
  if (m >= 100) return `${Math.round(m / 10) * 10} מ׳`;
  return `${Math.max(0, Math.round(m))} מ׳`;
}

/** אייקון לפנייה (בכיכר — עם מספר היציאה) */
function TurnIcon({ step, size }: { step: NavInstruction; size: number }) {
  const Icon = { straight: ArrowUp, right: CornerUpRight, left: CornerUpLeft, uturn: Undo2, arrive: MapPin, station: Fuel }[step.turn];
  const exit = { right: 1, straight: 2, left: 3, uturn: 4, arrive: 0, station: 0 }[step.turn];
  return (
    <div className="relative shrink-0">
      <Icon size={size} strokeWidth={2.6} />
      {step.roundabout && (
        <span className="num absolute -bottom-1 -left-1 flex h-4 w-4 items-center justify-center rounded-full bg-white text-[10px] font-extrabold text-sky-900">{exit}</span>
      )}
    </div>
  );
}

/** כרטיס המשימה: מה צריך לעשות, והפנייה הבאה */
export function MissionCard({ mission }: { mission: MissionInfo }) {
  const next = mission.next;
  const arrived = mission.status === 'arrived';
  return (
    <div className="glass pointer-events-auto w-72 overflow-hidden rounded-2xl">
      <div className="flex items-center gap-2 border-b border-white/5 px-3 py-2">
        <span className="text-xl">{mission.icon}</span>
        <div className="min-w-0 flex-1">
          <div className="text-[11px] text-slate-400">
            {mission.label} {mission.number}
            {mission.completed > 0 && <span> · הושלמו {mission.completed}</span>}
            {mission.rewardHe && <span className="mr-1 rounded bg-emerald-500/15 px-1.5 font-bold text-emerald-300">{mission.rewardHe}</span>}
          </div>
          <div className="truncate text-sm font-bold text-white">{mission.titleHe}</div>
        </div>
        {!arrived && <span className="num text-sm font-bold text-cyan-200">{formatDistance(mission.remainingM)}</span>}
      </div>
      {mission.urgent && !arrived && <UrgentBar secondsLeft={mission.urgent.secondsLeft} bonusHe={mission.urgent.bonusHe} />}

      {arrived ? (
        <div className="flex items-center gap-2 bg-emerald-500/15 px-3 py-3 font-bold text-emerald-200">
          <CheckCircle2 size={22} /> הגעת ליעד!
        </div>
      ) : (
        next && (
          <div className="flex items-center gap-3 bg-sky-600/25 px-3 py-2.5 text-white">
            <TurnIcon step={next} size={34} />
            <div className="min-w-0">
              <div className="num text-xl font-extrabold leading-tight">{formatDistance(next.distanceM)}</div>
              <div className="text-sm font-semibold leading-tight">{next.textHe}</div>
              {next.laneHe && <div className="mt-0.5 text-xs text-amber-200">{next.laneHe}</div>}
            </div>
          </div>
        )
      )}

      {!arrived && (
        <div className="flex items-center gap-2 px-3 py-1.5 text-xs text-slate-300">
          {mission.rerouted ? (
            <span className="flex items-center gap-1 text-amber-300">
              <RefreshCw size={12} className="animate-spin" /> מחשב מסלול מחדש…
            </span>
          ) : mission.then ? (
            <span className="flex items-center gap-1.5 truncate">
              ואז: <TurnIcon step={mission.then} size={14} /> {mission.then.textHe}
            </span>
          ) : (
            <span className="truncate">{mission.detailHe}</span>
          )}
          {mission.clean && (
            <span className="mr-auto flex shrink-0 items-center gap-1 text-emerald-300" title="בונוס אם תגיע בלי עבירות">
              <Sparkles size={12} /> נקי
            </span>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * מפת ניווט על canvas.
 *   headingUp — המפה מסתובבת עם הרכב (מפה קטנה); אחרת הצפון למעלה (מפה גדולה)
 *   range     — כמה מטרים מהמרכז ועד שפת המפה
 */
export function NavMap({ data, size, headingUp, range, onClick }: { data: NavMapData; size: number; headingUp: boolean; range?: number; onClick?: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    const g = canvas.getContext('2d')!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawMap(g, data, size, headingUp, range);
  }, [data, size, headingUp, range]);

  return (
    <canvas
      ref={ref}
      onClick={onClick}
      title={onClick ? 'הגדל מפה (M)' : undefined}
      className={`glass rounded-2xl ${onClick ? 'pointer-events-auto cursor-pointer' : ''}`}
      style={{ width: size, height: size }}
    />
  );
}

function drawMap(g: CanvasRenderingContext2D, d: NavMapData, size: number, headingUp: boolean, rangeIn?: number) {
  const { player } = d;
  // מרכז המפה: במפה הקטנה — הרכב (קצת מתחת לאמצע, כדי לראות יותר קדימה). בגדולה — בין הרכב ליעד
  let cx = player.x, cz = player.z;
  let range = rangeIn ?? 220;
  if (!headingUp && d.dest) {
    cx = (player.x + d.dest.x) / 2;
    cz = (player.z + d.dest.z) / 2;
    range = Math.max(range, Math.hypot(d.dest.x - player.x, d.dest.z - player.z) / 2 + 120);
  }
  const s = size / 2 / range;
  const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
  const ox = size / 2, oy = headingUp ? size * 0.62 : size / 2;
  const toScreen = (x: number, z: number): [number, number] => {
    const dx = x - cx, dz = z - cz;
    if (!headingUp) return [ox + dx * s, oy + dz * s];
    return [ox + (dx * -fz + dz * fx) * s, oy - (dx * fx + dz * fz) * s];
  };

  g.clearRect(0, 0, size, size);
  g.save();
  g.beginPath();
  g.roundRect(0, 0, size, size, 16);
  g.clip();
  g.fillStyle = '#0b1726';
  g.fillRect(0, 0, size, size);

  // כבישים
  const roadPx = Math.max(3, d.roadWidth * s);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.strokeStyle = '#2b3a52';
  g.lineWidth = roadPx;
  for (const line of d.roads) {
    g.beginPath();
    for (let k = 0; k < line.length; k += 2) {
      const [x, y] = toScreen(line[k], line[k + 1]);
      if (k === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.stroke();
  }
  // כיכרות
  for (const r of d.roundabouts) {
    const [x, y] = toScreen(r.x, r.z);
    g.fillStyle = '#2b3a52';
    g.beginPath();
    g.arc(x, y, Math.max(4, 16 * s), 0, Math.PI * 2);
    g.fill();
  }
  // אי התנועה בכיכר — מצויר אחרי המסלול, כדי שהקו "יקיף" אותו
  const islands = () => {
    g.fillStyle = '#1f5130';
    for (const r of d.roundabouts) {
      const [x, y] = toScreen(r.x, r.z);
      g.beginPath();
      g.arc(x, y, Math.max(1.8, 7 * s), 0, Math.PI * 2);
      g.fill();
    }
  };
  // רמזורים (רק כשהמפה מספיק מוגדלת)
  if (s > 0.25) {
    g.fillStyle = '#f59e0b';
    for (const l of d.lights) {
      const [x, y] = toScreen(l.x, l.z);
      g.beginPath();
      g.arc(x, y, 2, 0, Math.PI * 2);
      g.fill();
    }
  }
  // תמרורי "עצור" (מתומן אדום קטן)
  if (s > 0.25) {
    g.fillStyle = '#dc2626';
    for (const st of d.stops ?? []) {
      const [x, y] = toScreen(st.x, st.z);
      g.beginPath();
      for (let n = 0; n < 8; n++) {
        const a = Math.PI / 8 + (n * Math.PI) / 4;
        g.lineTo(x + 3 * Math.cos(a), y + 3 * Math.sin(a));
      }
      g.closePath();
      g.fill();
    }
  }
  // חיצי חד-סטרי: לבנים, בכיוון הנסיעה המותר
  if (d.oneWays?.length) {
    const DIRS = [
      [0, -1],
      [1, 0],
      [0, 1],
      [-1, 0],
    ];
    g.fillStyle = 'rgba(226,232,240,0.85)';
    const len = Math.max(5, 14 * s);
    for (const ow of d.oneWays) {
      const [vx, vz] = DIRS[ow.dir];
      const [x, y] = toScreen(ow.x, ow.z);
      const [hx, hy] = toScreen(ow.x + vx * 20, ow.z + vz * 20);
      const l = Math.hypot(hx - x, hy - y) || 1;
      const ux = (hx - x) / l, uy = (hy - y) / l;
      g.beginPath();
      g.moveTo(x + ux * len, y + uy * len);
      g.lineTo(x - ux * len * 0.4 - uy * len * 0.5, y - uy * len * 0.4 + ux * len * 0.5);
      g.lineTo(x - ux * len * 0.4 + uy * len * 0.5, y - uy * len * 0.4 - ux * len * 0.5);
      g.closePath();
      g.fill();
    }
  }
  // קטעים סגורים לעבודות: פסים אדומים-לבנים
  for (const [x1, z1, x2, z2] of d.closed ?? []) {
    const [ax, ay] = toScreen(x1, z1);
    const [bx, by] = toScreen(x2, z2);
    g.lineCap = 'butt';
    g.lineWidth = Math.max(4, roadPx * 0.8);
    g.strokeStyle = '#f8fafc';
    g.beginPath();
    g.moveTo(ax, ay);
    g.lineTo(bx, by);
    g.stroke();
    g.setLineDash([6, 6]);
    g.strokeStyle = '#dc2626';
    g.stroke();
    g.setLineDash([]);
    g.lineCap = 'round';
    const [mx, my] = [(ax + bx) / 2, (ay + by) / 2];
    g.font = '13px system-ui';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('🚧', mx, my);
  }
  // מכשול בכביש (רכב חונה שבולט): משולש אזהרה כתום
  for (const h of d.hazards ?? []) {
    const [x, y] = toScreen(h.x, h.z);
    g.fillStyle = '#f97316';
    g.strokeStyle = '#fff';
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(x, y - 6);
    g.lineTo(x + 6, y + 5);
    g.lineTo(x - 6, y + 5);
    g.closePath();
    g.fill();
    g.stroke();
  }
  // תחנות דלק
  for (const st of d.stations) {
    const [x, y] = toScreen(st.x, st.z);
    g.fillStyle = '#1d5fbf';
    g.strokeStyle = '#fff';
    g.lineWidth = 1.5;
    g.beginPath();
    g.roundRect(x - 7, y - 7, 14, 14, 3);
    g.fill();
    g.stroke();
    g.fillStyle = '#fff';
    g.font = 'bold 9px system-ui';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('⛽', x, y + 0.5);
  }
  // המסלול
  if (d.route.length >= 4) {
    g.beginPath();
    for (let k = 0; k < d.route.length; k += 2) {
      const [x, y] = toScreen(d.route[k], d.route[k + 1]);
      if (k === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.strokeStyle = 'rgba(34,211,238,0.35)';
    g.lineWidth = Math.max(7, roadPx * 0.9);
    g.stroke();
    g.strokeStyle = '#22d3ee';
    g.lineWidth = Math.max(3.5, roadPx * 0.45);
    g.stroke();
  }
  islands();
  // היעד (אם הוא מחוץ למפה — נצמד לשפה)
  if (d.dest) {
    let [x, y] = toScreen(d.dest.x, d.dest.z);
    const m = 14;
    const outside = x < m || x > size - m || y < m || y > size - m;
    x = Math.min(size - m, Math.max(m, x));
    y = Math.min(size - m, Math.max(m, y));
    g.fillStyle = outside ? 'rgba(251,191,36,0.85)' : '#fbbf24';
    g.strokeStyle = '#0b1726';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(x, y - 6, 7, Math.PI * 0.85, Math.PI * 2.15);
    g.lineTo(x, y + 4);
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle = '#0b1726';
    g.beginPath();
    g.arc(x, y - 6, 2.6, 0, Math.PI * 2);
    g.fill();
  }
  // הרכב
  const [px, py] = toScreen(player.x, player.z);
  g.save();
  g.translate(px, py);
  if (!headingUp) g.rotate(-player.yaw);
  g.fillStyle = '#fff';
  g.strokeStyle = '#0284c7';
  g.lineWidth = 2.5;
  g.beginPath();
  g.moveTo(0, -10);
  g.lineTo(7, 8);
  g.lineTo(0, 4);
  g.lineTo(-7, 8);
  g.closePath();
  g.stroke();
  g.fill();
  g.restore();

  // חץ צפון
  const north = headingUp ? Math.atan2(-fx, -fz) : 0; // הזווית של "צפון" על המסך
  g.save();
  g.translate(size - 16, 16);
  g.rotate(north);
  g.fillStyle = '#f87171';
  g.beginPath();
  g.moveTo(0, -9);
  g.lineTo(4, 0);
  g.lineTo(-4, 0);
  g.closePath();
  g.fill();
  g.restore();
  g.fillStyle = '#cbd5e1';
  g.font = 'bold 10px system-ui';
  g.textAlign = 'center';
  g.fillText('צ', size - 16, 32);
  g.restore();
}

/** שעון של עבודה דחופה: כמה זמן נשאר לבונוס */
function UrgentBar({ secondsLeft, bonusHe }: { secondsLeft: number; bonusHe: string }) {
  const late = secondsLeft < 0;
  const t = Math.abs(secondsLeft);
  const mmss = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
  return (
    <div className={`flex items-center gap-2 px-3 py-1.5 text-xs font-bold ${late ? 'bg-slate-500/20 text-slate-300' : secondsLeft < 30 ? 'bg-rose-500/20 text-rose-200' : 'bg-amber-400/15 text-amber-200'}`}>
      <span>⏱️</span>
      {late ? <span>איחרת ב-<span className="num">{mmss}</span> — אין בונוס, אבל השכר עדיין שלך</span> : <span>בונוס {bonusHe} אם תגיע תוך <span className="num">{mmss}</span></span>}
    </div>
  );
}
