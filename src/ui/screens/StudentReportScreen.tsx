import { Download, TrendingDown, TrendingUp, UserCheck } from 'lucide-react';
import { useMemo, useState, useSyncExternalStore } from 'react';
import { examHistory } from '../../theory/ExamHistory';
import type { ExamKind } from '../../theory/MockExam';
import { signTrainer } from '../../theory/SignTrainer';
import { tutor } from '../../theory/Tutor';
import { career } from '../../career/Career';
import { LEVEL_HE, StudentReport, type TopicLevel } from '../../students/StudentReport';
import { StudentRegistry, students } from '../../students/StudentRegistry';
import { Bar, ScreenShell, Segmented } from '../common/ui';
import { Recommendations } from '../theory/Recommendations';
import type { TheoryGo } from '../theory/TheoryGo';
import { DailyBars, ProgressChart } from '../students/StudentCharts';

const KIND_LABEL: Record<ExamKind, string> = { full: 'מלא', topic: 'נושא', signs: 'תמרורים' };
const LEVEL_STYLE: Record<TopicLevel, string> = {
  none: 'bg-white/5 text-slate-400',
  weak: 'bg-rose-400/15 text-rose-200',
  fair: 'bg-amber-400/15 text-amber-100',
  strong: 'bg-emerald-400/15 text-emerald-200',
};
const LEVEL_ICON: Record<TopicLevel, string> = { none: '·', weak: '⚠', fair: '◐', strong: '✓' };
const barColor = (v: number) => (v >= 87 ? '#34d399' : v >= 75 ? '#fbbf24' : '#f87171');

/**
 * StudentReportScreen — דוח תלמיד: היסטוריית בחינות, ציון ממוצע, הצלחה בכל נושא,
 * נושאים חלשים, התקדמות לאורך זמן והמלצות לתרגול.
 */
export function StudentReportScreen({ studentId, onExit, go }: { studentId: string; onExit: () => void; go: (g: TheoryGo) => void }) {
  const reg = useSyncExternalStore(students.subscribe, () => students.state);
  // מתעדכן כשהתלמיד הפעיל מתרגל / נבחן
  const p = useSyncExternalStore(tutor.subscribe, () => tutor.progress);
  const r0 = useSyncExternalStore(examHistory.subscribe, () => examHistory.records);
  const s0 = useSyncExternalStore(signTrainer.subscribe, () => signTrainer.stats);
  const c0 = useSyncExternalStore(career.subscribe, () => career.state);
  const student = students.byId(studentId) ?? students.active;
  const isActive = student.id === reg.activeId;
  const data = useMemo(() => (isActive ? { progress: p, records: r0, signStats: s0, career: c0 } : StudentRegistry.loadData(student.id)), [isActive, student.id, p, r0, s0, c0]);
  const r = useMemo(() => StudentReport.build(data), [data]);
  const [filter, setFilter] = useState<ExamKind | 'all'>('all');
  const shown = filter === 'all' ? data.records : data.records.filter((x) => x.kind === filter);

  const exportCsv = () => {
    const blob = new Blob([StudentReport.toCsv(student.name, r, data.records)], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `דוח-${student.name}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  /** המלצה של תלמיד אחר — קודם עוברים אליו */
  const goFor = (g: TheoryGo) => {
    if (!isActive) students.switchTo(student.id);
    go(g);
  };

  const last = r.lastActivity ? new Date(r.lastActivity).toLocaleDateString('he-IL') : 'אין עדיין';

  return (
    <ScreenShell
      title={`${student.avatar} דוח תלמיד: ${student.name}`}
      subtitle={`${isActive ? 'התלמיד הפעיל · ' : ''}פעילות אחרונה: ${last}`}
      onBack={onExit}
      actions={
        <div className="flex gap-2">
          {!isActive && (
            <button className="btn btn-ghost text-sm" onClick={() => students.switchTo(student.id)}>
              <UserCheck size={16} /> עבור לתלמיד
            </button>
          )}
          <button className="btn btn-ghost text-sm" onClick={exportCsv} title="קובץ לאקסל">
            <Download size={16} /> CSV
          </button>
        </div>
      }
    >
      {/* מספרים עיקריים */}
      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-5">
        <Kpi label="בחינות" value={String(r.examsTaken)} />
        <Kpi label="ציון ממוצע" value={r.avgScore === null ? '—' : `${r.avgScore}%`} hint="כל הבחינות" />
        <Kpi label="ממוצע מבחן מלא" value={r.avgFull === null ? '—' : `${r.avgFull}%`} hint={r.bestFull === null ? undefined : `הכי טוב: ${r.bestFull}%`} />
        <Kpi label="אחוז מעבר" value={r.passRate === null ? '—' : `${r.passRate}%`} />
        <Kpi label="שאלות בתרגול" value={String(r.questionsAnswered)} hint={r.practiceAccuracy === null ? undefined : `${r.practiceAccuracy}% נכון`} />
      </div>

      {/* התקדמות לאורך זמן */}
      <div className="mb-5 grid gap-5 lg:grid-cols-[1.6fr_1fr]">
        <section className="card p-5">
          <div className="mb-1 flex items-center gap-2">
            <div className="text-sm font-bold text-slate-300">התקדמות לאורך זמן</div>
            {r.improvement !== null && Math.abs(r.improvement) >= 5 && (
              <span className={`chip text-xs ${r.improvement > 0 ? 'bg-emerald-400/15 text-emerald-200' : 'bg-rose-400/15 text-rose-200'}`}>
                {r.improvement > 0 ? <TrendingUp size={12} /> : <TrendingDown size={12} />} {r.improvement > 0 ? '+' : ''}{r.improvement}
              </span>
            )}
          </div>
          <p className="mb-3 text-xs text-slate-400">{r.progressHe}</p>
          <ProgressChart points={r.timeline} />
        </section>
        <section className="card p-5">
          <div className="mb-3 text-sm font-bold text-slate-300">ימי תרגול אחרונים</div>
          <DailyBars days={r.days} />
          <div className="mt-4 border-t border-white/5 pt-3 text-xs text-slate-400">
            <div className="mb-1 font-bold text-slate-300">נהיגה (קריירה)</div>
            <div className="flex flex-wrap gap-x-3 gap-y-1">
              <span>{r.driving.licensed ? '🪪 יש רישיון' : 'עוד אין רישיון'}</span>
              <span>עבודות: <b className="num text-slate-200">{r.driving.jobs}</b></span>
              <span>ניסיון: <b className="num text-slate-200">{r.driving.xp}</b></span>
              <span>ניסיונות טסט: <b className="num text-slate-200">{r.driving.testAttempts}</b></span>
            </div>
          </div>
        </section>
      </div>

      {/* נושאים */}
      <div className="mb-5 grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <section className="card p-5">
          <div className="mb-1 text-sm font-bold text-slate-300">אחוז הצלחה בכל נושא</div>
          <p className="mb-3 text-xs text-slate-500">תרגול + בחינות יחד · חלש מתחת ל-75% · חזק מ-87%</p>
          <div className="space-y-3">
            {r.topics.map((t) => (
              <div key={t.topic} className="text-sm">
                <div className="mb-1 flex items-center gap-2">
                  <span className="flex-1 truncate font-semibold text-white">{t.labelHe}</span>
                  <span className={`chip text-[11px] ${LEVEL_STYLE[t.level]}`}>{LEVEL_ICON[t.level]} {LEVEL_HE[t.level]}</span>
                  <span className="num w-10 text-left font-bold text-white">{t.success === null ? '—' : `${t.success}%`}</span>
                </div>
                {t.success !== null ? <Bar value={t.success} color={barColor(t.success)} /> : <div className="h-2 rounded-full bg-white/5" />}
                <div className="num mt-1 flex gap-3 text-[11px] text-slate-500">
                  <span>תרגול: {t.practice.pct === null ? '—' : `${t.practice.pct}% (${t.practice.correct}/${t.practice.answered})`}</span>
                  <span>בחינות: {t.exams.pct === null ? '—' : `${t.exams.pct}% (${t.exams.correct}/${t.exams.total})`}</span>
                  {t.trend >= 5 && <span className="text-emerald-300">▲ {t.trend}</span>}
                  {t.trend <= -5 && <span className="text-rose-300">▼ {-t.trend}</span>}
                </div>
              </div>
            ))}
          </div>
        </section>
        <div className="space-y-5">
          <section className="card p-5">
            <div className="mb-3 text-sm font-bold text-slate-300">נושאים חלשים</div>
            {r.weakTopics.length === 0 ? (
              <p className="text-sm text-slate-400">{r.topics.some((t) => t.success !== null) ? '👏 אין נושא מתחת ל-75%.' : 'צריך לפחות 5 תשובות בנושא כדי לשפוט אותו.'}</p>
            ) : (
              <ul className="space-y-2">
                {r.weakTopics.map((w) => (
                  <li key={w.topic} className="flex items-center gap-3 rounded-xl bg-rose-400/[0.07] p-3">
                    <span className="num text-lg font-extrabold text-rose-200">{w.success}%</span>
                    <span className="flex-1">
                      <span className="block font-bold text-white">{w.labelHe}</span>
                      <span className="block text-xs text-slate-400">{w.whyHe}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className="card p-5">
            <div className="mb-3 text-sm font-bold text-slate-300">המלצות לתרגול</div>
            {!isActive && <p className="mb-2 text-xs text-amber-200">לחיצה על המלצה תעביר ל{student.name} ותפתח את התרגול.</p>}
            <Recommendations list={r.recommendations} go={goFor} />
          </section>
        </div>
      </div>

      {/* היסטוריית בחינות */}
      <section className="card p-5">
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <div className="text-sm font-bold text-slate-300">היסטוריית בחינות</div>
          <div className="mr-auto w-72">
            <Segmented size="sm" value={filter} onChange={setFilter} options={[{ value: 'all', label: 'הכל' }, { value: 'full', label: 'מלא' }, { value: 'topic', label: 'נושא' }, { value: 'signs', label: 'תמרורים' }]} />
          </div>
        </div>
        {shown.length === 0 ? (
          <p className="text-sm text-slate-500">עוד אין בחינות.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-xs text-slate-500">
                <tr className="border-b border-white/5 text-right">
                  <th className="py-2 font-normal">תאריך</th>
                  <th className="font-normal">סוג</th>
                  <th className="font-normal">בחינה</th>
                  <th className="font-normal">ציון</th>
                  <th className="font-normal">אחוז</th>
                  <th className="font-normal">זמן</th>
                  <th className="font-normal">תוצאה</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((x) => (
                  <tr key={x.id} className="border-b border-white/5 text-slate-300">
                    <td className="num py-2 text-xs">{new Date(x.at).toLocaleString('he-IL', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' })}</td>
                    <td><span className="chip bg-white/5 text-xs">{KIND_LABEL[x.kind]}</span></td>
                    <td className="text-xs">{x.titleHe}</td>
                    <td className="num font-bold text-white">{x.correct}/{x.total}</td>
                    <td className="num text-xs">{Math.round((x.correct / x.total) * 100)}%</td>
                    <td className="num text-xs">{Math.floor(x.durationSec / 60)}:{String(x.durationSec % 60).padStart(2, '0')}</td>
                    <td>{x.passed ? <span className="text-emerald-300">✓ עבר</span> : <span className="text-rose-300">✗ נכשל</span>}</td>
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

function Kpi({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="card p-4">
      <div className="text-xs text-slate-400">{label}</div>
      <div className="num mt-1 text-2xl font-bold text-white">{value}</div>
      {hint && <div className="num mt-0.5 text-[11px] text-slate-500">{hint}</div>}
    </div>
  );
}
