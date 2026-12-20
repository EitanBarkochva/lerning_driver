import { Volume2, VolumeX } from 'lucide-react';

/**
 * ExaminerCard — הבוחן בטסט: מה הוא אמר עכשיו, וכמה עצירות נשארו.
 * בטסט אין מפה ואין יעד — רק הקול של הבוחן (וההוראה כתובה כאן, למקרה שאין קול).
 */
export function ExaminerCard(props: { line: string | null; speaking: boolean; voice: 'on' | 'off' | 'unsupported'; legsDone: number; legsTotal: number }) {
  return (
    <div className="glass pointer-events-auto w-72 overflow-hidden rounded-2xl">
      <div className="flex items-center gap-3 px-3 py-2.5">
        <div className={`relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-slate-600 to-slate-800 text-2xl ${props.speaking ? 'ring-2 ring-cyan-300' : ''}`}>
          🧑‍✈️
          {props.speaking && <span className="absolute -bottom-0.5 -left-0.5 h-3 w-3 animate-ping rounded-full bg-cyan-300" />}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
            הבוחן
            {props.voice === 'on' ? <Volume2 size={12} className="text-cyan-300" /> : <VolumeX size={12} />}
            <span className="mr-auto flex gap-1" aria-label={`עצירות ${props.legsDone} מתוך ${props.legsTotal}`}>
              {Array.from({ length: props.legsTotal }, (_, i) => (
                <span key={i} className={`h-1.5 w-4 rounded-full ${i < props.legsDone ? 'bg-emerald-400' : 'bg-white/15'}`} />
              ))}
            </span>
          </div>
          <div className="text-sm font-bold leading-snug text-white">{props.line ?? 'סע ישר ושמור על הנתיב הימני.'}</div>
        </div>
      </div>
      <div className="border-t border-white/5 bg-black/20 px-3 py-1 text-[10px] text-slate-500">
        {props.voice === 'unsupported' ? 'הדפדפן לא תומך בהקראה — ההוראות מופיעות כאן' : 'מסלול לא מוכר · בלי מפה · נוסעים לפי ההוראות'}
      </div>
    </div>
  );
}
