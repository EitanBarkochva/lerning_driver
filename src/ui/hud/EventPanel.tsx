import { useEffect, useState } from 'react';
import type { DashLight } from '../../game/events/EventCatalog';
import type { EventDebrief, EventStatus } from '../../game/events/EventDirector';

/** נורות בלוח המחוונים: צבע + סמל + שם */
const DASH: Record<DashLight, { color: string; glyph: string; nameHe: string }> = {
  oil: { color: 'text-rose-400', glyph: '🛢️', nameHe: 'לחץ שמן' },
  temp: { color: 'text-rose-400', glyph: '🌡️', nameHe: 'חום מנוע' },
  brake: { color: 'text-rose-400', glyph: '(!)', nameHe: 'בלמים' },
  tire: { color: 'text-amber-300', glyph: '(!)', nameHe: 'לחץ אוויר בצמיג' },
};

/**
 * EventPanel — אירוע דרך פעיל: נורה מהבהבת בלוח המחוונים (בתקלה ברכב),
 * מה קרה, ורמז אם לא מגיבים נכון. בהתחממות — גם מד חום.
 */
export function EventPanel({ status }: { status: EventStatus }) {
  const dash = status.dash ? DASH[status.dash] : null;
  const temp = status.temp;
  return (
    <div className="glass w-72 rounded-2xl border-rose-400/60 p-3 text-sm">
      <div className="flex items-center gap-2 font-bold text-white">
        {dash ? (
          <span className={`animate-blink grid size-9 place-items-center rounded-lg bg-black/60 text-lg font-black ${dash.color}`} title={dash.nameHe}>
            {dash.glyph}
          </span>
        ) : (
          <span className="text-2xl">{status.icon}</span>
        )}
        <div>
          <div>{status.titleHe}</div>
          {dash && <div className="text-[11px] font-semibold text-slate-400">נורה: {dash.nameHe}</div>}
        </div>
      </div>
      <div className="mt-2 rounded-lg bg-rose-500/15 px-2 py-1 text-xs font-semibold text-rose-100">{status.alertHe}</div>
      {temp !== null && (
        <div className="mt-2">
          <div className="flex justify-between text-[11px] text-slate-400">
            <span>C</span>
            <span>מד חום</span>
            <span>H</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-white/10">
            <div className={`h-full rounded-full ${temp > 0.85 ? 'bg-rose-500' : 'bg-amber-400'}`} style={{ width: `${Math.round(temp * 100)}%` }} />
          </div>
        </div>
      )}
      {status.progressHe && <div className="mt-1.5 text-[11px] text-slate-400">{status.progressHe}</div>}
      {status.hintHe && <div className="mt-2 rounded-lg bg-sky-500/15 px-2 py-1 text-xs text-sky-100">💡 {status.hintHe}</div>}
    </div>
  );
}

/** הסיכום אחרי אירוע: מה עשית (✓/✗), משוב, והתגובה הבטוחה להשוואה */
export function EventDebriefCard({ debrief }: { debrief: EventDebrief | null }) {
  const [shown, setShown] = useState<EventDebrief | null>(null);
  const [lastSeq, setLastSeq] = useState(0);
  useEffect(() => {
    if (!debrief || debrief.seq === lastSeq) return;
    setLastSeq(debrief.seq);
    setShown(debrief);
    const t = setTimeout(() => setShown(null), 14000);
    return () => clearTimeout(t);
  }, [debrief, lastSeq]);
  if (!shown) return null;
  return (
    <div className="pointer-events-auto glass absolute left-1/2 top-20 z-30 w-[min(30rem,92vw)] -translate-x-1/2 rounded-2xl p-4 text-sm">
      <div className="flex items-center gap-2">
        <span className="text-2xl">{shown.icon}</span>
        <div className="font-display text-base font-bold text-white">{shown.titleHe}</div>
        <span className={`mr-auto rounded-full px-2.5 py-0.5 text-xs font-bold ${shown.success ? 'bg-emerald-500/20 text-emerald-200' : 'bg-rose-500/20 text-rose-200'}`}>
          {shown.success ? 'תגובה בטוחה' : 'יש מה לשפר'}
        </span>
        <button className="text-slate-400 hover:text-white" onClick={() => setShown(null)} aria-label="סגור">
          ✕
        </button>
      </div>
      <p className="mt-2 text-slate-200">{shown.feedbackHe}</p>
      {shown.notesHe.length > 0 && (
        <ul className="mt-2 space-y-0.5">
          {shown.notesHe.map((n) => (
            <li key={n} className={n.startsWith('✓') ? 'text-emerald-200' : 'text-rose-200'}>
              {n}
            </li>
          ))}
        </ul>
      )}
      <div className="mt-3 rounded-xl bg-white/5 p-2.5">
        <div className="mb-1 text-xs font-bold text-slate-300">התגובה הבטוחה:</div>
        <ol className="list-inside list-decimal space-y-0.5 text-xs text-slate-300">
          {shown.safeHe.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
      </div>
    </div>
  );
}
