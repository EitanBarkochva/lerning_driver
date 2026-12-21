import { CheckCircle2, Fuel, Lightbulb, XCircle } from 'lucide-react';
import type { ShiftReport } from '../../types';

/**
 * דוח סוף משמרת / תוצאת טסט.
 *
 * זה המקום שבו "לומדים מההשלכות": כל קנס מופיע עם ההסבר למה החוק קיים.
 * אין שאלות בזמן הנהיגה — ההסבר מגיע כשהרכב עומד.
 */
export function ShiftReportCard({ report, onDone, onContinue }: { report: ShiftReport; onDone: () => void; onContinue?: () => void }) {
  const test = report.test;
  const s = report.session;
  const fineTotal = report.fines.reduce((a, f) => a + f.amount, 0);
  const income = report.jobs.reduce((a, j) => a + j.pay + j.tip + (j.bonus ?? 0), 0);
  const xp = report.jobs.reduce((a, j) => a + (j.xp ?? 0), 0);
  // אותו חוק פעמיים — מסבירים פעם אחת
  const lessons = [...new Map(report.fines.filter((f) => !f.warning).map((f) => [f.kind, f])).values()];
  // טעויות קלות שקיבלו אזהרה בלבד → "לתרגול חוזר"
  const practice = test ? [] : [...new Map(report.fines.filter((f) => f.warning).map((f) => [f.kind, f])).values()];
  const charged = test ? report.fines : report.fines.filter((f) => !f.warning);
  const failedJobs = report.jobs.filter((j) => j.failed).length;

  return (
    <div className="card w-full max-w-2xl animate-pop p-5 sm:p-6">
      {test ? (
        <div className="mb-4 text-center">
          {test.passed ? <CheckCircle2 size={52} className="mx-auto text-emerald-400" /> : <XCircle size={52} className="mx-auto text-rose-400" />}
          <h2 className={`mt-2 font-display text-3xl font-extrabold ${test.passed ? 'text-emerald-300' : 'text-rose-300'}`}>
            {test.passed ? 'עברת את הטסט! 🪪' : 'לא עברת הפעם'}
          </h2>
          <p className="mt-1 text-slate-300">{test.reasonHe}</p>
          <p className="mt-1 text-xs text-slate-500">טעויות קלות: {test.minorErrors}</p>
        </div>
      ) : (
        <div className="mb-4">
          <div className="text-xs text-slate-400">סיכום משמרת · {s.kind === 'career' ? s.levelTitle : ''}</div>
          <div className="mt-1 flex items-baseline gap-3">
            <span className={`num font-display text-4xl font-extrabold ${report.net >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
              {report.net >= 0 ? '+' : '−'}₪{Math.abs(report.net)}
            </span>
            <span className="text-sm text-slate-400">
              {report.distanceKm.toFixed(1)} ק״מ · {report.countedJobs} עבודות נספרו לשלב
            </span>
            {xp > 0 && <span className="chip bg-sky-500/15 text-sky-200">✨ +{xp} ניסיון</span>}
          </div>
        </div>
      )}

      {/* עבודות */}
      {report.jobs.length > 0 && (
        <Section title={`עבודות · +₪${income}`}>
          {report.jobs.map((j, i) => (
            <Row key={i} left={j.failed ? <span className="text-rose-300">נכשלה</span> : <span className="text-emerald-300">+₪{j.pay + j.tip + (j.bonus ?? 0)}</span>}>
              {j.failed ? <span className="ml-1 rounded bg-rose-500/20 px-1.5 text-[10px] font-bold text-rose-300">משימה נכשלה</span> : <span className="text-amber-300">{'⭐'.repeat(j.stars)}</span>} {j.titleHe}
              {j.tip > 0 && <span className="text-xs text-slate-400"> (כולל תשר ₪{j.tip})</span>}
              {(j.bonus ?? 0) > 0 && <span className="text-xs text-amber-300"> ⏱️ בונוס דחוף ₪{j.bonus}</span>}
              {(j.xp ?? 0) > 0 && <span className="text-xs text-sky-300"> · +{j.xp} ניסיון</span>}
              {!!j.notesHe?.length && (
                <ul className="mt-1 space-y-0.5 text-xs">
                  {j.notesHe.map((n, k) => (
                    <li key={k} className={n.startsWith('✗') ? 'text-rose-300/90' : n.startsWith('⚠') || n.startsWith('↻') || n.startsWith('⏱') ? 'text-amber-200/90' : 'text-emerald-300/90'}>
                      {n}
                    </li>
                  ))}
                </ul>
              )}
            </Row>
          ))}
        </Section>
      )}

      {/* הוצאות */}
      {(charged.length > 0 || report.fuelCost > 0) && (
        <Section title={test ? 'טעויות בטסט' : `קנסות והוצאות · −₪${fineTotal + report.fuelCost}`}>
          {charged.map((f, i) => (
            <Row key={i} left={test ? <span className={f.serious ? 'text-rose-300' : 'text-amber-300'}>{f.serious ? 'פסילה' : 'קלה'}</span> : <span className="text-rose-300">−₪{f.amount}</span>}>
              {f.serious && <span className="ml-1 rounded bg-rose-500/20 px-1.5 text-[10px] font-bold text-rose-300">חמורה</span>}
              {f.textHe}
            </Row>
          ))}
          {report.fuelCost > 0 && !test && (
            <Row left={<span className="text-slate-300">−₪{report.fuelCost}</span>}>
              <Fuel size={14} className="inline text-slate-400" /> דלק
            </Row>
          )}
        </Section>
      )}

      {/* טעויות קלות: משוב ותרגול חוזר, בלי קנס */}
      {practice.length > 0 && (
        <Section title="לתרגול חוזר (אזהרה — בלי קנס)">
          {practice.map((f) => (
            <div key={f.kind} className="flex gap-2 rounded-lg bg-amber-500/5 px-3 py-2 text-sm text-slate-200">
              <span className="shrink-0">↻</span>
              <span>
                <b className="text-amber-200">{f.textHe.replace(/[.!]+$/, '')}.</b> {f.whyHe}
              </span>
            </div>
          ))}
          <p className="px-1 text-xs text-slate-400">טעות קלה מקבלת קודם אזהרה. אם אותה טעות חוזרת שוב ושוב באותה משמרת — היא עולה קנס.</p>
        </Section>
      )}
      {failedJobs > 0 && !test && (
        <div className="mb-4 rounded-xl bg-rose-500/10 px-4 py-3 text-sm text-rose-100">
          {failedJobs === 1 ? 'משימה אחת נכשלה' : `${failedJobs} משימות נכשלו`} בגלל עבירה חמורה — בלי שכר ובלי ניסיון. התגמול במשחק הוא על נהיגה בטוחה וחוקית, לא על מהירות.
        </div>
      )}

      {/* מה למדנו */}
      {lessons.length > 0 ? (
        <Section title={test ? 'מה למדנו מהטסט' : 'מה למדנו מהמשמרת'}>
          {lessons.map((f) => (
            <div key={f.kind} className="flex gap-2 rounded-lg bg-cyan-500/5 px-3 py-2 text-sm text-slate-200">
              <Lightbulb size={16} className="mt-0.5 shrink-0 text-cyan-300" />
              <span>{f.whyHe}</span>
            </div>
          ))}
        </Section>
      ) : (
        report.jobs.length > 0 && practice.length === 0 && <div className="mb-4 rounded-xl bg-emerald-500/10 px-4 py-3 text-center text-emerald-200">✨ משמרת בלי אף עבירה — כל הכבוד!</div>
      )}

      {report.jobs.length === 0 && !test && <p className="mb-4 text-center text-sm text-slate-400">לא הושלמו עבודות במשמרת הזו.</p>}

      <div className="flex flex-wrap gap-2">
        <button className="btn btn-primary flex-1" onClick={onDone}>
          {test ? 'חזרה לקריירה' : 'סיים משמרת ושמור'}
        </button>
        {onContinue && (
          <button className="btn btn-ghost flex-1" onClick={onContinue}>
            המשך לעבוד
          </button>
        )}
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mb-4">
      <div className="mb-1.5 text-xs font-bold tracking-wide text-slate-400">{title}</div>
      <div className="max-h-48 space-y-1 overflow-y-auto scroll-thin">{children}</div>
    </div>
  );
}

function Row({ children, left }: { children: React.ReactNode; left: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg bg-white/[0.03] px-3 py-1.5 text-sm text-slate-200">
      <span className="min-w-0">{children}</span>
      <span className="num shrink-0 font-bold">{left}</span>
    </div>
  );
}
