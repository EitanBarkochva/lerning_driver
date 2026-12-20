import { Wallet } from 'lucide-react';
import type { ShiftInfo } from '../../types';
import { Bar } from '../common/ui';

/** פינה שמאלית-עליונה בקריירה: הארנק והתקדמות השלב. בטסט: השלב הנוכחי, שלבים שהושלמו וטעויות */
export function ShiftPanel({ shift, weatherHe }: { shift: ShiftInfo; weatherHe: string }) {
  if (shift.kind === 'test') {
    const minor = shift.minorErrors ?? 0, max = shift.maxMinor ?? 4;
    return (
      <div className="glass pointer-events-auto w-56 rounded-2xl px-4 py-2.5">
        {/* השורה העליונה: השלב הנוכחי (או "טסט נהיגה" בין השלבים) — כדי שהפאנל לא יגדל */}
        <div className={`truncate text-xs ${shift.stageHe ? 'font-bold text-cyan-200' : 'text-slate-400'}`}>📋 {shift.stageHe ?? `טסט נהיגה · ${weatherHe}`}</div>
        <div className="mt-1 flex items-center gap-2 text-sm">
          <span className="text-slate-300">שלבים</span>
          <Bar value={shift.legsDone ?? 0} max={shift.legsTotal ?? 8} className="flex-1" />
          <span className="num font-bold text-white">
            {shift.legsDone}/{shift.legsTotal}
          </span>
        </div>
        <div className="flex items-center justify-between text-sm">
          <span className="text-slate-300">טעויות קלות</span>
          <span className={`num font-bold ${minor >= max ? 'text-rose-300' : minor > 0 ? 'text-amber-300' : 'text-emerald-300'}`}>
            {minor}/{max}
          </span>
        </div>
      </div>
    );
  }
  return (
    <div className="glass pointer-events-auto w-56 rounded-2xl px-4 py-2.5">
      <div className="text-xs text-slate-400">
        {shift.titleHe} · {weatherHe}
      </div>
      <div className="flex items-baseline gap-2">
        <Wallet size={16} className="self-center text-emerald-300" />
        <span className={`num text-2xl font-bold ${shift.balance < 0 ? 'text-rose-300' : 'text-white'}`}>₪{shift.balance}</span>
        <span className={`num text-xs font-bold ${shift.net >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
          {shift.net >= 0 ? '+' : '−'}₪{Math.abs(shift.net)}
        </span>
      </div>
      <div className="mt-1 flex items-center gap-2">
        <Bar value={Math.min(shift.jobsDone, shift.jobsTarget)} max={shift.jobsTarget} className="flex-1" />
        <span className="num text-[11px] text-slate-400">
          {Math.min(shift.jobsDone, shift.jobsTarget)}/{shift.jobsTarget}
        </span>
      </div>
    </div>
  );
}
