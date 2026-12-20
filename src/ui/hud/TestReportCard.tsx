import { CheckCircle2, Lightbulb, XCircle } from 'lucide-react';
import type { ShiftFine, TestEvaluation } from '../../types';
import { Bar, masteryColor } from '../common/ui';

const EVENT_STYLE: Record<TestEvaluation['events'][number]['kind'], string> = {
  serious: 'text-rose-300',
  minor: 'text-amber-200',
  good: 'text-emerald-300',
  info: 'text-slate-400',
};
const EVENT_ICON = { serious: '⛔', minor: '⚠️', good: '✓', info: '•' };

/**
 * TestReportCard — הדוח המסכם של הבוחן אחרי טסט הנהיגה:
 *   תוצאה · ציון כללי · ציון לכל מיומנות · נתוני הנסיעה ·
 *   מה היה טוב · מה לשפר · יומן הטסט · "למה החוק קיים"
 */
export function TestReportCard({ ev, fines = [], onDone, doneLabel = 'חזרה לקריירה' }: { ev: TestEvaluation; fines?: ShiftFine[]; onDone: () => void; doneLabel?: string }) {
  const lessons = [...new Map(fines.map((f) => [f.kind, f])).values()];
  const mm = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

  return (
    <div className="card w-full max-w-3xl animate-pop p-5 sm:p-6">
      {/* תוצאה */}
      <div className="mb-5 flex flex-wrap items-center gap-4">
        {ev.passed ? <CheckCircle2 size={56} className="text-emerald-400" /> : <XCircle size={56} className="text-rose-400" />}
        <div className="min-w-0 flex-1">
          <div className="text-xs text-slate-400">דוח הבוחן · טסט נהיגה</div>
          <h2 className={`font-display text-3xl font-extrabold ${ev.passed ? 'text-emerald-300' : 'text-rose-300'}`}>{ev.passed ? 'עברת את הטסט! 🪪' : 'לא עברת הפעם'}</h2>
          <p className="text-sm text-slate-300">{ev.reasonHe}</p>
        </div>
        <div className="text-center">
          <div className="num font-display text-4xl font-extrabold" style={{ color: masteryColor(ev.overall) }}>{ev.overall}</div>
          <div className="text-[11px] text-slate-400">ציון נהיגה</div>
        </div>
      </div>

      {/* דברי הבוחן */}
      <div className="mb-5 flex gap-3 rounded-xl bg-white/[0.04] p-3">
        <span className="text-3xl">🧑‍✈️</span>
        <p className="text-sm leading-relaxed text-slate-200">"{ev.examinerSummaryHe}"</p>
      </div>

      {/* שמונת שלבי הטסט */}
      {ev.stages && ev.stages.length > 0 && (
        <div className="mb-5">
          <div className="mb-2 text-xs font-bold tracking-wide text-slate-400">שלבי הטסט</div>
          <div className="grid gap-1.5 sm:grid-cols-2">
            {ev.stages.map((st) => (
              <div key={st.n} className={`rounded-xl px-3 py-2 text-sm ${STAGE_STYLE[st.status].box}`}>
                <div className="flex items-center gap-2">
                  <span className="num w-4 text-slate-500">{st.n}</span>
                  <span>{st.icon}</span>
                  <span className="font-semibold text-white">{st.titleHe}</span>
                  <span className={`mr-auto text-xs font-bold ${STAGE_STYLE[st.status].text}`}>{STAGE_STYLE[st.status].label}</span>
                </div>
                {[...st.danger, ...st.bad].slice(0, 2).map((t, i) => (
                  <div key={i} className="mt-0.5 pr-6 text-xs text-rose-200/90">• {t}</div>
                ))}
                {st.adviceHe && <div className="mt-1 pr-6 text-xs text-amber-200/90">💡 {st.adviceHe}</div>}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* החלטות נכונות · שגיאות · אירועים מסוכנים */}
      {(ev.correctHe || ev.errorsHe || ev.dangerHe) && (
        <div className="mb-5 grid gap-3 sm:grid-cols-3">
          <ListBox title="החלטות נכונות" tone="emerald" items={ev.correctHe ?? []} empty="—" />
          <ListBox title="שגיאות" tone="amber" items={ev.errorsHe ?? []} empty="לא נרשמו שגיאות 👏" />
          <ListBox title="אירועים מסוכנים" tone="rose" items={ev.dangerHe ?? []} empty="לא היו אירועים מסוכנים 👏" />
        </div>
      )}

      {/* נתוני הנסיעה */}
      <div className="mb-5 grid grid-cols-3 gap-2 text-center sm:grid-cols-6">
        <Stat label="זמן" value={mm(ev.stats.durationSec)} />
        <Stat label="ק״מ" value={ev.stats.distanceKm.toFixed(1)} />
        <Stat label="מהירות ממוצעת" value={`${ev.stats.avgKmh}`} />
        <Stat label="פניות" value={String(ev.stats.turns)} />
        <Stat label="כיכרות" value={String(ev.stats.roundabouts)} />
        <Stat label="עצירות" value={String(ev.stats.stops)} />
      </div>

      {/* מיומנויות */}
      <div className="mb-5">
        <div className="mb-2 text-xs font-bold tracking-wide text-slate-400">הערכת ביצועים</div>
        <div className="grid gap-2 sm:grid-cols-2">
          {ev.skills.map((k) => (
            <div key={k.id} className="rounded-xl bg-white/[0.03] p-3">
              <div className="mb-1 flex items-center gap-2 text-sm">
                <span>{k.icon}</span>
                <span className="font-semibold text-white">{k.titleHe}</span>
                <span className="num mr-auto font-bold" style={{ color: k.score === null ? '#64748b' : masteryColor(k.score) }}>{k.score ?? '—'}</span>
              </div>
              {k.score !== null && <Bar value={k.score} color={masteryColor(k.score)} />}
              <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{k.noteHe}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="mb-5 grid gap-4 sm:grid-cols-2">
        {ev.strengthsHe.length > 0 && (
          <div>
            <div className="mb-1.5 text-xs font-bold tracking-wide text-emerald-300">מה היה טוב</div>
            <ul className="space-y-1 text-sm text-slate-200">
              {ev.strengthsHe.map((t, i) => (
                <li key={i} className="rounded-lg bg-emerald-500/5 px-3 py-1.5">{t}</li>
              ))}
            </ul>
          </div>
        )}
        {ev.improveHe.length > 0 && (
          <div>
            <div className="mb-1.5 text-xs font-bold tracking-wide text-amber-300">המלצות לשיפור</div>
            <ul className="space-y-1 text-sm text-slate-200">
              {ev.improveHe.map((t, i) => (
                <li key={i} className="rounded-lg bg-amber-500/5 px-3 py-1.5">{t}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* יומן */}
      <div className="mb-5">
        <div className="mb-1.5 text-xs font-bold tracking-wide text-slate-400">יומן הטסט</div>
        <div className="max-h-44 space-y-0.5 overflow-y-auto rounded-xl bg-black/20 p-2 scroll-thin">
          {ev.events.map((e, i) => (
            <div key={i} className={`flex gap-3 text-xs ${EVENT_STYLE[e.kind]}`}>
              <span className="num w-10 shrink-0 text-slate-500">{mm(e.t)}</span>
              <span className="w-4 shrink-0">{EVENT_ICON[e.kind]}</span>
              <span>{e.textHe}</span>
            </div>
          ))}
        </div>
      </div>

      {lessons.length > 0 && (
        <div className="mb-5 space-y-1.5">
          <div className="text-xs font-bold tracking-wide text-slate-400">למה החוק קיים</div>
          {lessons.map((f) => (
            <div key={f.kind} className="flex gap-2 rounded-lg bg-cyan-500/5 px-3 py-2 text-sm text-slate-200">
              <Lightbulb size={16} className="mt-0.5 shrink-0 text-cyan-300" />
              <span>{f.whyHe}</span>
            </div>
          ))}
        </div>
      )}

      {ev.disclaimerHe && <p className="mb-3 rounded-lg border border-white/10 px-3 py-2 text-center text-xs text-slate-400">ℹ️ {ev.disclaimerHe}</p>}

      <button className="btn btn-primary w-full" onClick={onDone}>{doneLabel}</button>
    </div>
  );
}

const STAGE_STYLE = {
  passed: { label: '✓ עבר', text: 'text-emerald-300', box: 'bg-emerald-500/5' },
  failed: { label: '✗ לא עבר', text: 'text-rose-300', box: 'bg-rose-500/10' },
  active: { label: 'לא הושלם', text: 'text-amber-300', box: 'bg-white/[0.03]' },
  pending: { label: 'לא הגיע', text: 'text-slate-500', box: 'bg-white/[0.02] opacity-70' },
  skipped: { label: 'דולג', text: 'text-slate-500', box: 'bg-white/[0.02] opacity-70' },
} as const;

const TONE = {
  emerald: { title: 'text-emerald-300', item: 'bg-emerald-500/5' },
  amber: { title: 'text-amber-300', item: 'bg-amber-500/5' },
  rose: { title: 'text-rose-300', item: 'bg-rose-500/10' },
} as const;

function ListBox({ title, tone, items, empty }: { title: string; tone: keyof typeof TONE; items: string[]; empty: string }) {
  return (
    <div>
      <div className={`mb-1.5 text-xs font-bold tracking-wide ${TONE[tone].title}`}>
        {title} <span className="num text-slate-500">({items.length})</span>
      </div>
      <ul className="max-h-40 space-y-1 overflow-y-auto text-xs text-slate-200 scroll-thin">
        {items.length === 0 ? <li className="px-2 text-slate-500">{empty}</li> : items.map((t, i) => <li key={i} className={`rounded-lg px-2 py-1 ${TONE[tone].item}`}>{t}</li>)}
      </ul>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-white/[0.03] py-2">
      <div className="num text-lg font-bold text-white">{value}</div>
      <div className="text-[10px] text-slate-400">{label}</div>
    </div>
  );
}
