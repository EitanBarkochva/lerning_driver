import { useEffect, useMemo, useState } from 'react';
import type { SafetyReplay } from '../../types';

/**
 * SafetyReplayView — "שחזור קצר": מבט מלמעלה על 8 השניות שלפני האירוע.
 * הרכב שלך (כחול) נע לאורך השביל, עם מכוניות (אפור) והולכי רגל (כתום) סביבו,
 * ומד מהירות. מסתובב בלולאה; אפשר לעצור ולגרור.
 */
export function SafetyReplayView({ replay }: { replay: SafetyReplay }) {
  const { frames, at } = replay;
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(true);

  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => setI((k) => (k + 1) % (frames.length + 6)), 180);
    return () => clearInterval(id);
  }, [playing, frames.length]);

  const view = useMemo(() => {
    // מסגרת סביב השביל, עם מרווח, ריבועית
    const xs = frames.map((f) => f.x), zs = frames.map((f) => f.z);
    const minX = Math.min(...xs, at.x), maxX = Math.max(...xs, at.x), minZ = Math.min(...zs, at.z), maxZ = Math.max(...zs, at.z);
    const size = Math.max(40, maxX - minX, maxZ - minZ) + 24;
    const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
    return { x0: cx - size / 2, z0: cz - size / 2, size };
  }, [frames, at]);

  const f = frames[Math.min(i, frames.length - 1)];
  const S = 240;
  const px = (x: number) => ((x - view.x0) / view.size) * S;
  const pz = (z: number) => ((z - view.z0) / view.size) * S;
  const k = S / view.size;
  const path = frames.map((p, n) => `${n ? 'L' : 'M'}${px(p.x).toFixed(1)},${pz(p.z).toFixed(1)}`).join(' ');
  const secs = (f.t - frames[frames.length - 1].t).toFixed(1);
  // forward = -Z, yaw סביב Y: כיוון הנסיעה במסך
  const deg = (-f.yaw * 180) / Math.PI;

  return (
    <div className="mt-3 rounded-lg border border-white/10 bg-slate-950/60 p-2 text-right">
      <div className="mb-1 flex items-center justify-between text-xs text-slate-300">
        <span className="font-semibold">🎬 שחזור קצר</span>
        <span className="tabular-nums" dir="ltr">{secs}s · {f.kmh} km/h</span>
      </div>
      <svg viewBox={`0 0 ${S} ${S}`} className="mx-auto block h-48 w-48 rounded bg-slate-900" aria-label="שחזור האירוע מלמעלה">
        <path d={path} fill="none" stroke="#38bdf8" strokeOpacity={0.35} strokeWidth={2} strokeDasharray="4 3" />
        <circle cx={px(at.x)} cy={pz(at.z)} r={9} fill="none" stroke="#f43f5e" strokeWidth={2} />
        <text x={px(at.x)} y={pz(at.z) - 12} textAnchor="middle" fontSize={10} fill="#fda4af">האירוע</text>
        {f.actors.map((a, n) =>
          a.kind === 'pedestrian' ? (
            <circle key={n} cx={px(a.x)} cy={pz(a.z)} r={Math.max(2.5, 0.5 * k)} fill="#fb923c" />
          ) : (
            <rect key={n} x={px(a.x) - 1 * k} y={pz(a.z) - 2.2 * k} width={2 * k} height={4.4 * k} rx={0.6 * k} fill="#94a3b8" fillOpacity={0.8} />
          ),
        )}
        <g transform={`translate(${px(f.x)},${pz(f.z)}) rotate(${deg})`}>
          <rect x={-0.95 * k} y={-2.2 * k} width={1.9 * k} height={4.4 * k} rx={0.6 * k} fill="#3b82f6" stroke="#fff" strokeWidth={1} />
          <polygon points={`0,${-3.2 * k} ${-0.8 * k},${-2.2 * k} ${0.8 * k},${-2.2 * k}`} fill="#fff" />
        </g>
      </svg>
      <input
        type="range" min={0} max={frames.length - 1} value={Math.min(i, frames.length - 1)} dir="ltr"
        onChange={(e) => { setPlaying(false); setI(Number(e.target.value)); }}
        className="mt-1 w-full" aria-label="זמן בשחזור"
      />
      <div className="flex items-center justify-between text-[11px] text-slate-400">
        <button className="underline" onClick={() => setPlaying((p) => !p)}>{playing ? 'עצור' : 'נגן'}</button>
        <span>🔵 אתה · ⚪ רכבים · 🟠 הולכי רגל</span>
      </div>
      {replay.lookHe && <p className="mt-1 text-xs text-cyan-200">👀 {replay.lookHe}</p>}
    </div>
  );
}
