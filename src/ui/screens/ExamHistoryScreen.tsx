import { TrendingDown, TrendingUp } from 'lucide-react';
import { useMemo, useState, useSyncExternalStore } from 'react';
import { examHistory, type ExamRecord } from '../../theory/ExamHistory';
import { MistakeAnalyzer } from '../../theory/MistakeAnalyzer';
import type { ExamKind } from '../../theory/MockExam';
import { QuestionBank } from '../../theory/QuestionBank';
import { signTrainer } from '../../theory/SignTrainer';
import { RoadSignVisual } from '../common/RoadSignVisual';
import { Bar, ScreenShell, Segmented } from '../common/ui';
import type { TheoryGo } from '../theory/TheoryGo';
import { Recommendations } from '../theory/Recommendations';

const KIND_LABEL: Record<ExamKind, string> = { full: 'מלא', topic: 'נושא', signs: 'תמרורים' };

/**
 * ExamHistoryScreen — היסטוריית בחינות, ציונים וניתוח טעויות.
 */
export function ExamHistoryScreen({ onExit, go }: { onExit: () => void; go: (g: TheoryGo) => void }) {
  const records = useSyncExternalStore(examHistory.subscribe, () => examHistory.records);
  const signStats = useSyncExternalStore(signTrainer.subscribe, () => signTrainer.stats);
  const a = useMemo(() => MistakeAnalyzer.analyze(records, signStats), [records, signStats]);
  const [filter, setFilter] = useState<ExamKind | 'all'>('all');
  const shown = filter === 'all' ? records : records.filter((r) => r.kind === filter);

  const mt = a.mistakeTypes;
  const mTotal = mt.knowledge + mt.nearMiss + mt.unanswered;

  return (
    <ScreenShell title="היסטוריה וניתוח טעויות" subtitle={`${a.examsTaken} בחינות · ${a.fullExams} מבחנים מלאים`} onBack={onExit}>
      {/* מוכנות */}
      <div className="mb-5 grid gap-5 lg:grid-cols-[1fr_1.3fr]">
        <section className="card p-5">
          <div className="mb-1 text-sm font-bold text-slate-300">מוכנות למבחן</div>
          <div className="flex items-end gap-3">
            <span className="num font-display text-5xl font-extrabold text-white">{a.readiness === null ? '—' : `${a.readiness}%`}</span>
            <span className="mb-2 text-xs text-slate-400">ממוצע 3 מבחנים מלאים אחרונים · רף מעבר {MistakeAnalyzer.PASS_PCT}%</span>
          </div>
          <Bar value={a.readiness ?? 0} className="mt-3" color={(a.readiness ?? 0) >= MistakeAnalyzer.PASS_PCT ? '#34d399' : '#fbbf24'} />
          <p className="mt-3 text-sm text-slate-300">{a.readinessHe}</p>
          <ScoreChart records={records.filter((r) => r.kind === 'full').slice(0, 12).reverse()} />
        </section>
        <section className="card p-5">
          <div className="mb-3 text-sm font-bold text-slate-300">המלצות לתרגול</div>
          <Recommendations list={a.recommendations} go={go} />
        </section>
      </div>

      {/* ניתוח */}
      <div className="mb-5 grid gap-5 lg:grid-cols-2">
        <section className="card p-5">
          <div className="mb-3 text-sm font-bold text-slate-300">דיוק בבחינות לפי נושא</div>
          <div className="space-y-2.5">
            {a.topics.map((t) => (
              <div key={t.topic} className="flex items-center gap-3 text-sm">
                <span className="w-28 shrink-0 truncate text-slate-300">{t.labelHe}</span>
                {t.examAccuracy === null ? (
                  <span className="flex-1 text-xs text-slate-500">עוד לא נבחנת</span>
                ) : (
                  <Bar value={t.examAccuracy} className="flex-1" color={t.examAccuracy >= 87 ? '#34d399' : t.examAccuracy >= 70 ? '#fbbf24' : '#f87171'} />
                )}
                <span className="num w-10 text-left text-xs text-slate-400">{t.examAccuracy ?? ''}{t.examAccuracy !== null && '%'}</span>
                <span className="w-10 text-xs">
                  {t.trend >= 5 && <span className="flex items-center gap-0.5 text-emerald-300"><TrendingUp size={12} />{t.trend}</span>}
                  {t.trend <= -5 && <span className="flex items-center gap-0.5 text-rose-300"><TrendingDown size={12} />{-t.trend}</span>}
                </span>
              </div>
            ))}
          </div>
        </section>
        <section className="card p-5">
          <div className="mb-3 text-sm font-bold text-slate-300">איזה סוג טעויות?</div>
          {mTotal === 0 ? (
            <p className="text-sm text-slate-500">עוד אין טעויות לנתח.</p>
          ) : (
            <div className="space-y-3 text-sm">
              <MistakeRow label="חוסר ידע" desc="בחרת תשובה רחוקה מהנכונה — צריך ללמוד את החוק" n={mt.knowledge} total={mTotal} color="#f87171" />
              <MistakeRow label="כמעט נכון" desc="בחרת תשובה הגיונית אבל לא מדויקת — לקרוא לאט" n={mt.nearMiss} total={mTotal} color="#fbbf24" />
              <MistakeRow label="לא נענו" desc="נגמר הזמן — לעבוד על קצב" n={mt.unanswered} total={mTotal} color="#94a3b8" />
            </div>
          )}
          {a.weakSigns.length > 0 && (
            <>
              <div className="mb-2 mt-5 text-sm font-bold text-slate-300">תמרורים שמבלבלים אותך</div>
              <div className="flex flex-wrap gap-2">
                {a.weakSigns.map((s) => (
                  <div key={s.signId} className="flex items-center gap-2 rounded-xl bg-white/[0.04] p-1.5 pl-3 text-xs" title={`${s.misses} טעויות`}>
                    <RoadSignVisual signId={s.signId} size={32} />
                    <span className="text-slate-300">{s.titleHe}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>
      </div>

      {a.repeatOffenders.length > 0 && (
        <section className="card mb-5 p-5">
          <div className="mb-3 text-sm font-bold text-slate-300">שאלות שטעית בהן שוב ושוב</div>
          <ul className="space-y-2 text-sm">
            {a.repeatOffenders.map((r) => {
              const q = QuestionBank.byId(r.questionId);
              return (
                <li key={r.questionId} className="flex items-start gap-3 rounded-xl bg-white/[0.03] p-3">
                  <span className="chip shrink-0 bg-rose-400/15 text-rose-200">×{r.times}</span>
                  <span className="text-slate-300">{q ? q.question : r.questionId}</span>
                </li>
              );
            })}
          </ul>
          <button className="btn btn-ghost mt-3" onClick={() => go({ kind: 'practiceWrong' })}>
            תרגל את השאלות האלה
          </button>
        </section>
      )}

      {/* טבלת היסטוריה */}
      <section className="card p-5">
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <div className="text-sm font-bold text-slate-300">כל הבחינות</div>
          <div className="mr-auto w-72">
            <Segmented size="sm" value={filter} onChange={setFilter} options={[{ value: 'all', label: 'הכל' }, { value: 'full', label: 'מלא' }, { value: 'topic', label: 'נושא' }, { value: 'signs', label: 'תמרורים' }]} />
          </div>
        </div>
        {shown.length === 0 ? (
          <p className="text-sm text-slate-500">עוד אין בחינות. כל בחינה שתסיים תופיע כאן עם הציון.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-xs text-slate-500">
                <tr className="border-b border-white/5 text-right">
                  <th className="py-2 font-normal">תאריך</th>
                  <th className="font-normal">סוג</th>
                  <th className="font-normal">בחינה</th>
                  <th className="font-normal">ציון</th>
                  <th className="font-normal">זמן</th>
                  <th className="font-normal">תוצאה</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.id} className="border-b border-white/5 text-slate-300">
                    <td className="num py-2 text-xs">{new Date(r.at).toLocaleString('he-IL', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</td>
                    <td><span className="chip bg-white/5 text-xs">{KIND_LABEL[r.kind]}</span></td>
                    <td className="text-xs">{r.titleHe}</td>
                    <td className="num font-bold text-white">{r.correct}/{r.total}</td>
                    <td className="num text-xs">{Math.floor(r.durationSec / 60)}:{String(r.durationSec % 60).padStart(2, '0')}</td>
                    <td>{r.passed ? <span className="text-emerald-300">עבר</span> : <span className="text-rose-300">נכשל</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </ScreenShell>
  );
}

function MistakeRow({ label, desc, n, total, color }: { label: string; desc: string; n: number; total: number; color: string }) {
  return (
    <div>
      <div className="mb-1 flex justify-between">
        <span className="font-semibold text-white">{label}</span>
        <span className="num text-slate-400">{n} ({Math.round((n / total) * 100)}%)</span>
      </div>
      <Bar value={n} max={total} color={color} />
      <div className="mt-1 text-xs text-slate-500">{desc}</div>
    </div>
  );
}

/** גרף עמודות קטן של ציוני המבחנים המלאים */
function ScoreChart({ records }: { records: ExamRecord[] }) {
  if (records.length < 2) return null;
  const W = 300;
  const H = 70;
  const bw = W / records.length;
  const passY = H - (26 / 30) * H;
  return (
    <svg viewBox={`0 0 ${W} ${H + 14}`} className="mt-4 w-full" role="img" aria-label="ציוני מבחנים מלאים">
      {records.map((r, i) => {
        const h = (r.correct / r.total) * H;
        return (
          <g key={r.id}>
            <rect x={i * bw + bw * 0.18} y={H - h} width={bw * 0.64} height={h} rx={3} fill={r.passed ? '#34d399' : '#f87171'} opacity={0.85}>
              <title>{`${r.correct}/${r.total}`}</title>
            </rect>
            <text x={i * bw + bw / 2} y={H + 11} textAnchor="middle" fontSize="8" fill="#64748b">{r.correct}</text>
          </g>
        );
      })}
      <line x1={0} x2={W} y1={passY} y2={passY} stroke="#fbbf24" strokeDasharray="4 3" strokeWidth={1} />
    </svg>
  );
}
