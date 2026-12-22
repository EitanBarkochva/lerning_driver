import { RotateCcw, Target } from 'lucide-react';
import { useSyncExternalStore } from 'react';
import { QuestionBank } from '../../theory/QuestionBank';
import { tutor } from '../../theory/Tutor';
import { Bar, ScreenShell, masteryColor } from '../common/ui';

/** גרף קו קטן (Sparkline) של היסטוריית השליטה */
function Sparkline({ values, color }: { values: number[]; color: string }) {
  const w = 120, h = 34;
  if (values.length < 2) return <svg width={w} height={h} />;
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * w},${h - (v / 100) * (h - 4) - 2}`).join(' ');
  return (
    <svg width={w} height={h} className="overflow-visible">
      <polyline points={pts} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

/**
 * ProgressScreen — לוח התקדמות: שליטה בכל נושא, דיוק, והמלצה מה לתרגל.
 */
export function ProgressScreen({ onExit, onPractice }: { onExit: () => void; onPractice: () => void }) {
  const progress = useSyncExternalStore(tutor.subscribe, () => tutor.progress);
  const weakest = tutor.weakestTopic;

  return (
    <ScreenShell
      title="ההתקדמות שלי"
      onBack={onExit}
      actions={
        <button
          className="btn btn-ghost text-sm"
          onClick={() => {
            if (confirm('לאפס את כל ההתקדמות בתיאוריה?')) tutor.reset();
          }}
        >
          <RotateCcw size={16} /> איפוס
        </button>
      }
    >
      <div className="mb-6 grid gap-3 sm:grid-cols-4">
        {[
          ['שליטה כללית', `${tutor.overallMastery}%`],
          ['דיוק', `${tutor.accuracy}%`],
          ['שאלות שנענו', progress.totalAnswered],
          ['ניקוד', progress.totalScore],
        ].map(([label, value]) => (
          <div key={label} className="card p-4">
            <div className="text-xs text-slate-400">{label}</div>
            <div className="num mt-1 text-2xl font-bold text-white">{value}</div>
          </div>
        ))}
      </div>

      <div className="card mb-6 flex flex-wrap items-center gap-4 border-brand/30 p-5">
        <Target className="text-brand" />
        <div className="flex-1">
          <div className="font-bold text-white">המלצה: תרגל "{QuestionBank.TOPIC_LABELS[weakest]}"</div>
          <div className="text-sm text-slate-400">{QuestionBank.TOPIC_DESCRIPTIONS[weakest]}</div>
        </div>
        <button className="btn btn-primary" onClick={onPractice}>לתרגול</button>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {QuestionBank.TOPICS.map((t) => {
          const s = progress.topics[t];
          const color = masteryColor(s.mastery);
          return (
            <div key={t} className="card p-4">
              <div className="mb-2 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-bold text-white">{QuestionBank.TOPIC_LABELS[t]}</div>
                  <div className="truncate text-xs text-slate-400">{QuestionBank.TOPIC_DESCRIPTIONS[t]}</div>
                </div>
                <Sparkline values={s.history} color={color} />
              </div>
              <Bar value={s.mastery} color={color} />
              <div className="mt-2 flex justify-between text-xs text-slate-400">
                <span>
                  שליטה <b className="num" style={{ color }}>{s.mastery}%</b>
                </span>
                <span className="num">
                  {s.correct}/{s.answered} נכונות · {QuestionBank.countByTopic(t)} במאגר
                </span>
                {s.mistakes >= 2 && <span className="text-amber-300">⚡ מיקוד (פי 3)</span>}
              </div>
            </div>
          );
        })}
      </div>
    </ScreenShell>
  );
}
