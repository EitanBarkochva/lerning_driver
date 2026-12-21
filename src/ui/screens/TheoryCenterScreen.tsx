import { BookOpen, ChartLine, Clapperboard, ClipboardCheck, FileText, History, Milestone, Shapes, TriangleAlert, Users } from 'lucide-react';
import { useMemo, useSyncExternalStore, type ReactNode } from 'react';
import { career } from '../../career/Career';
import { ISRAELI_ROAD_SIGNS } from '../../data/roadSigns';
import { examHistory } from '../../theory/ExamHistory';
import { MistakeAnalyzer } from '../../theory/MistakeAnalyzer';
import { MockExam } from '../../theory/MockExam';
import { QuestionBank } from '../../theory/QuestionBank';
import { signTrainer } from '../../theory/SignTrainer';
import { tutor } from '../../theory/Tutor';
import { Bar, masteryColor, ScreenShell } from '../common/ui';
import { Recommendations } from '../theory/Recommendations';
import type { TheoryGo } from '../theory/TheoryGo';

/**
 * TheoryCenterScreen — מרכז בחינות התיאוריה. עצמאי לגמרי מהנהיגה
 * (פתוח תמיד, בלי קשר להתקדמות במשחק). כאן — ורק כאן — עונים על שאלות.
 *
 *   ① מוכנות + המלצות אישיות (מ-MistakeAnalyzer)
 *   ② בחינות: מבחן מלא · בחינה לפי נושא · בחינת תמרורים
 *   ③ תרגול: תרגול חכם · תרגול תמרורים · לוח תמרורים
 *   ④ מעקב: היסטוריה וניתוח טעויות · התקדמות
 */
export function TheoryCenterScreen({ onBack, go }: { onBack: () => void; go: (g: TheoryGo) => void }) {
  const progress = useSyncExternalStore(tutor.subscribe, () => tutor.progress);
  const cs = useSyncExternalStore(career.subscribe, () => career.state);
  const records = useSyncExternalStore(examHistory.subscribe, () => examHistory.records);
  const signStats = useSyncExternalStore(signTrainer.subscribe, () => signTrainer.stats);
  const a = useMemo(() => MistakeAnalyzer.analyze(records, signStats), [records, signStats]);
  const lastFull = records.find((r) => r.kind === 'full');

  return (
    <ScreenShell title="מרכז בחינות תיאוריה" subtitle={`${QuestionBank.all.length} שאלות · ${ISRAELI_ROAD_SIGNS.length} תמרורים · פתוח תמיד, בלי קשר למשחק`} onBack={onBack}>
      {/* ① מוכנות + המלצות */}
      <div className="mb-6 grid gap-5 lg:grid-cols-[1fr_1.3fr]">
        <section className="card p-5">
          <div className="flex items-center gap-4">
            <Ring value={a.readiness} />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-bold text-slate-300">מוכנות למבחן</div>
              <p className="mt-1 text-sm text-slate-300">{a.readinessHe}</p>
              {lastFull && (
                <p className="num mt-1 text-xs text-slate-500">
                  מבחן אחרון: {lastFull.correct}/{lastFull.total} {lastFull.passed ? '✓' : '✗'}
                </p>
              )}
            </div>
          </div>
          <div className={`mt-4 rounded-xl p-3 text-xs ${cs.theoryPassed ? 'bg-emerald-400/10 text-emerald-200' : 'bg-amber-400/10 text-amber-100'}`}>
            {cs.theoryPassed ? '✅ עברת מבחן מלא (26/30) — נרשם בקריירה.' : cs.requireTheory ? '📝 המורה הגדיר: מבחן מלא שעובר (26/30) הוא תנאי לטסט הנהיגה.' : '📝 מבחן מלא (26/30) — תרגול מומלץ לפני טסט הנהיגה.'}
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2 text-center">
            <Stat label="שליטה בתרגול" value={`${tutor.overallMastery}%`} />
            <Stat label="תמרורים בשליטה" value={`${signTrainer.masteredCount}`} />
            <Stat label="בחינות" value={String(records.length)} />
          </div>
        </section>
        <section className="card p-5">
          <div className="mb-3 flex items-center">
            <div className="text-sm font-bold text-slate-300">מה כדאי לעשות עכשיו</div>
            <button className="mr-auto text-xs text-brand hover:underline" onClick={() => go({ kind: 'history' })}>לניתוח המלא ←</button>
          </div>
          <Recommendations list={a.recommendations} go={go} />
        </section>
      </div>

      {/* ② בחינות */}
      <h2 className="mb-3 font-display text-lg font-bold text-white">בחינות</h2>
      <div className="mb-6 grid gap-3 lg:grid-cols-[1fr_1fr_1.6fr]">
        <Tile
          primary
          icon={<ClipboardCheck size={22} />}
          title="מבחן תיאוריה מלא"
          desc={`כמו במשרד התחבורה: ${MockExam.FULL.count} שאלות מכל הנושאים, ${MockExam.FULL.durationSec / 60} דקות, עד ${MockExam.FULL.count - MockExam.FULL.passCorrect} טעויות. בלי משוב עד ההגשה.`}
          onClick={() => go({ kind: 'fullExam' })}
        />
        <Tile
          icon={<Shapes size={22} />}
          title="בחינת תמרורים"
          desc={`${MockExam.SIGNS.count} תמרורים אקראיים, ${MockExam.SIGNS.durationSec / 60} דקות, עד ${MockExam.SIGNS.count - MockExam.SIGNS.passCorrect} טעויות.`}
          onClick={() => go({ kind: 'signExam' })}
        />
        <section className="card p-4">
          <div className="mb-1 font-bold text-white">בחינה לפי נושא</div>
          <div className="mb-3 text-xs text-slate-400">10 שאלות · 12 דקות · עד 2 טעויות</div>
          <div className="grid grid-cols-2 gap-1.5">
            {QuestionBank.TOPICS.map((t) => {
              const ta = a.topics.find((x) => x.topic === t);
              return (
                <button key={t} onClick={() => go({ kind: 'topicExam', topic: t })} className="flex items-center gap-2 rounded-lg bg-white/[0.04] px-2.5 py-2 text-right text-xs text-slate-200 transition hover:bg-white/10">
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: ta?.examAccuracy == null ? '#475569' : masteryColor(ta.examAccuracy) }} />
                  <span className="flex-1 truncate">{QuestionBank.TOPIC_LABELS[t]}</span>
                  {ta?.examAccuracy != null && <span className="num text-slate-500">{ta.examAccuracy}%</span>}
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* ③ תרגול + ④ מעקב */}
      <div className="grid gap-5 lg:grid-cols-[1.5fr_1fr]">
        <div>
          <h2 className="mb-3 font-display text-lg font-bold text-white">תרגול</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <Tile icon={<BookOpen size={22} />} title="תרגול חכם" desc="שאלה אחרי שאלה עם הסבר. טעויות חוזרות עד שמבינים." onClick={() => go({ kind: 'practice' })} />
            <Tile icon={<Milestone size={22} />} title="תרגול תמרורים" desc="תמרור → מה פירושו. תמרורים שטעית בהם חוזרים יותר." onClick={() => go({ kind: 'signTrainer' })} />
            <Tile icon={<Shapes size={22} />} title="לוח תמרורים" desc="כל התמרורים עם הסברים וטיפים." onClick={() => go({ kind: 'signsBoard' })} />
            <Tile icon={<TriangleAlert size={22} />} title="אירועי דרך" desc="פנצ׳ר, נורת שמן, רכב תקוע, אמבולנס... ומה התגובה הבטוחה." onClick={() => go({ kind: 'roadEvents' })} />
            <Tile icon={<Clapperboard size={22} />} title="מאגר התסריטים" desc="כל תסריטי הנהיגה, איך שופטים אותם, ויועץ תרגול אישי." onClick={() => go({ kind: 'scenarios' })} />
          </div>
        </div>
        <div>
          <h2 className="mb-3 font-display text-lg font-bold text-white">מעקב</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <Tile icon={<History size={22} />} title="היסטוריה וטעויות" desc="כל הציונים, סוגי טעויות ושאלות חוזרות." onClick={() => go({ kind: 'history' })} />
            <Tile icon={<ChartLine size={22} />} title="שליטה בנושאים" desc="גרף שליטה לכל נושא בתרגול." onClick={() => go({ kind: 'progress' })} />
            <Tile icon={<FileText size={22} />} title="דוח תלמיד" desc="ממוצע, הצלחה בכל נושא, נושאים חלשים והתקדמות לאורך זמן." onClick={() => go({ kind: 'studentReport' })} />
            <Tile icon={<Users size={22} />} title="תלמידים" desc="החלפת תלמיד, הוספה והשוואה בין תלמידים." onClick={() => go({ kind: 'students' })} />
          </div>
          <div className="card mt-3 space-y-2 p-4">
            {QuestionBank.TOPICS.map((t) => (
              <div key={t} className="flex items-center gap-2 text-xs">
                <span className="w-24 shrink-0 truncate text-slate-400">{QuestionBank.TOPIC_LABELS[t]}</span>
                <Bar value={progress.topics[t].mastery} className="flex-1" color={masteryColor(progress.topics[t].mastery)} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </ScreenShell>
  );
}

function Ring({ value }: { value: number | null }) {
  const r = 34;
  const c = 2 * Math.PI * r;
  const v = value ?? 0;
  const color = value === null ? '#475569' : v >= MistakeAnalyzer.PASS_PCT ? '#34d399' : v >= 75 ? '#fbbf24' : '#f87171';
  return (
    <svg width={84} height={84} viewBox="0 0 84 84" className="shrink-0" role="img" aria-label={`מוכנות ${value ?? 0}%`}>
      <circle cx={42} cy={42} r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth={8} />
      <circle cx={42} cy={42} r={r} fill="none" stroke={color} strokeWidth={8} strokeLinecap="round" strokeDasharray={`${(v / 100) * c} ${c}`} transform="rotate(-90 42 42)" />
      <text x={42} y={47} textAnchor="middle" fontSize="18" fontWeight="800" fill="white">{value === null ? '—' : `${value}%`}</text>
    </svg>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-white/[0.03] py-2.5">
      <div className="num text-xl font-bold text-white">{value}</div>
      <div className="text-[11px] text-slate-400">{label}</div>
    </div>
  );
}

function Tile(props: { icon: ReactNode; title: string; desc: string; onClick: () => void; primary?: boolean }) {
  return (
    <button
      onClick={props.onClick}
      className={`card h-full p-5 text-right transition hover:border-white/25 ${props.primary ? 'border-brand/50 bg-gradient-to-br from-cyan-400/15 to-blue-600/5' : ''}`}
    >
      <div className={`mb-3 inline-flex rounded-xl p-2 ${props.primary ? 'bg-brand text-ink-950' : 'bg-white/5 text-slate-200'}`}>{props.icon}</div>
      <div className="font-bold text-white">{props.title}</div>
      <div className="mt-1 text-xs leading-relaxed text-slate-400">{props.desc}</div>
    </button>
  );
}
