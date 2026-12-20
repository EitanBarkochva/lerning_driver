import { useState } from 'react';
import { LEVELS } from '../../career/Career';
import { EVENT_DEFS, EVENT_IDS, TOPICS, levelsOf, type DrivingEventId, type EventTopic } from '../../game/events/EventCatalog';
import { ScreenShell } from '../common/ui';

const ROUTE_HE: Record<string, string> = { neighborhood: 'שכונה', city: 'עיר', highway: 'דרך מהירה', mountain: 'הרים' };

/**
 * RoadEventsScreen — "ספר האירועים": כל אירועי הדרך שהמשחק מפעיל,
 * ולכל אחד: תנאי הפעלה, פעולות אפשריות, תגובה בטוחה, שגיאות נפוצות ומשוב.
 */
export function RoadEventsScreen({ onExit }: { onExit: () => void }) {
  const [topic, setTopic] = useState<EventTopic | 'all'>('all');
  const [open, setOpen] = useState<DrivingEventId>('oilLight');
  const list = EVENT_IDS.filter((id) => topic === 'all' || EVENT_DEFS[id].topic === topic);
  const def = EVENT_DEFS[open];
  const levels = levelsOf(open).map((id) => LEVELS.find((l) => l.id === id)).filter((l) => !!l);

  return (
    <ScreenShell title="אירועי דרך" subtitle="תקלות ברכב, מכשולים ומשתמשי דרך — ומה עושים בכל אחד" onBack={onExit}>
      <div className="mb-4 flex flex-wrap gap-1.5">
        {(['all', 'vehicle', 'obstacles', 'roadUsers'] as const).map((t) => (
          <button key={t} onClick={() => setTopic(t)} className={`chip transition ${topic === t ? 'bg-brand text-ink-950' : 'bg-white/5 text-slate-300 hover:bg-white/10'}`}>
            {t === 'all' ? 'הכול' : `${TOPICS[t].icon} ${TOPICS[t].titleHe}`}
          </button>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-[17rem_1fr]">
        <div className="grid content-start gap-2 sm:grid-cols-2 lg:grid-cols-1">
          {list.map((id) => {
            const d = EVENT_DEFS[id];
            return (
              <button
                key={id}
                onClick={() => setOpen(id)}
                className={`flex items-center gap-3 rounded-xl border p-3 text-right transition ${open === id ? 'border-brand/70 bg-brand/10' : 'border-white/8 bg-white/[0.02] hover:border-white/20'}`}
              >
                <span className="text-2xl">{d.icon}</span>
                <div>
                  <div className="font-bold text-white">{d.titleHe}</div>
                  <div className="text-xs text-slate-400">{TOPICS[d.topic].titleHe}</div>
                </div>
              </button>
            );
          })}
        </div>

        <div className="card p-5">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-4xl">{def.icon}</span>
            <div>
              <h2 className="font-display text-2xl font-bold text-white">{def.titleHe}</h2>
              <div className="text-sm text-slate-400">
                {TOPICS[def.topic].titleHe} · {def.routes.map((r) => ROUTE_HE[r]).join(', ')}
              </div>
            </div>
          </div>
          <div className="mt-3 rounded-xl bg-rose-500/10 px-3 py-2 text-sm text-rose-100">
            <span className="font-bold">מה רואים: </span>
            {def.alertHe}
          </div>

          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <Section title="תנאי הפעלה" tone="slate">
              <ul className="space-y-1">
                {def.triggerHe.map((t) => (
                  <li key={t}>• {t}</li>
                ))}
              </ul>
              <div className="mt-2 text-xs text-slate-400">
                {levels.length ? `בקריירה: ${levels.map((l) => `${l.icon} ${l.titleHe}`).join(' · ')}` : 'בקריירה: לא מופיע בשלבים'}
                {' · בנהיגה חופשית: אקראית, או בכפתור ⚡'}
              </div>
            </Section>
            <Section title="פעולות אפשריות" tone="slate">
              <ul className="space-y-1">
                {def.actionsHe.map((a) => (
                  <li key={a.textHe} className={a.safe ? 'text-emerald-200' : 'text-rose-200'}>
                    {a.safe ? '✓' : '✗'} {a.textHe}
                  </li>
                ))}
              </ul>
            </Section>
            <Section title="התגובה הבטוחה" tone="emerald">
              <ol className="list-inside list-decimal space-y-1">
                {def.safeHe.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ol>
            </Section>
            <Section title="שגיאות נפוצות" tone="rose">
              <ul className="space-y-1">
                {def.mistakesHe.map((m) => (
                  <li key={m}>✗ {m}</li>
                ))}
              </ul>
            </Section>
          </div>

          <Section title="משוב בסוף האירוע" tone="slate" className="mt-4">
            <div className="text-emerald-200">כשהגבת נכון: {def.feedback.goodHe}</div>
            <div className="mt-1 text-rose-200">כשלא: {def.feedback.badHe}</div>
          </Section>
        </div>
      </div>
    </ScreenShell>
  );
}

function Section({ title, tone, children, className = '' }: { title: string; tone: 'slate' | 'emerald' | 'rose'; children: React.ReactNode; className?: string }) {
  const bg = { slate: 'bg-white/[0.03]', emerald: 'bg-emerald-500/10', rose: 'bg-rose-500/10' }[tone];
  return (
    <div className={`rounded-xl p-3 text-sm text-slate-200 ${bg} ${className}`}>
      <h3 className="mb-2 font-bold text-white">{title}</h3>
      {children}
    </div>
  );
}
