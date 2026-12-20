import { CheckCircle2, ChevronLeft, ChevronRight, Clock, Flag, XCircle } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { MockExam, type ExamConfig } from '../../theory/MockExam';
import { examHistory } from '../../theory/ExamHistory';
import { SignQuestions } from '../../theory/SignQuestions';
import { signTrainer } from '../../theory/SignTrainer';
import { QuestionBank } from '../../theory/QuestionBank';
import { career } from '../../career/Career';
import { tutor } from '../../theory/Tutor';
import { RoadSignVisual, ScenarioDiagramVisual } from '../common/RoadSignVisual';
import { ScreenShell } from '../common/ui';

const LETTERS = ['א', 'ב', 'ג', 'ד'];

/**
 * ExamScreen — בחינה (מלאה / לפי נושא / תמרורים), בלי משוב עד הסוף (כמו במבחן האמיתי).
 * בסיום: נשמרת להיסטוריה, השאלות נרשמות למורה, והתמרורים למאמן התמרורים.
 */
export function ExamScreen({ config = MockExam.FULL, onExit, onAnalysis }: { config?: ExamConfig; onExit: () => void; onAnalysis?: () => void }) {
  const [exam, setExam] = useState(() => new MockExam(config));
  const [index, setIndex] = useState(0);
  const [, force] = useState(0);
  const [now, setNow] = useState(Date.now());
  const finished = exam.finishedAt !== null;
  const rerender = () => force((n) => n + 1);

  // שעון
  useEffect(() => {
    if (finished) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [finished]);

  const left = exam.secondsLeft(now);
  const finish = () => {
    if (exam.finishedAt) return;
    exam.finish();
    // שאלות מהמאגר → המורה האדפטיבי; שאלות תמרורים → מאמן התמרורים
    tutor.recordExam(exam.items.filter((i) => !SignQuestions.isSignQuestion(i.question.id)).map((i) => ({ question: i.question, option: i.chosen })));
    for (const i of exam.items) {
      if (SignQuestions.isSignQuestion(i.question.id)) signTrainer.record(SignQuestions.signIdOf(i.question.id), i.chosen?.tier === 'correct');
    }
    examHistory.add(exam);
    // רק מבחן מלא שעבר פותח את הדרך לטסט הנהיגה בקריירה
    if (exam.passed && exam.config.kind === 'full') career.markTheoryPassed();
    setIndex(0);
    rerender();
  };
  useEffect(() => {
    if (left === 0 && !finished) finish();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [left, finished]);

  const item = exam.items[index];
  const q = item.question;
  const mmss = `${String(Math.floor(left / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}`;

  if (finished) return <ExamResult exam={exam} onExit={onExit} onAnalysis={onAnalysis} onRetry={() => { setExam(new MockExam(config)); setIndex(0); }} onReview={(i) => setIndex(i)} reviewIndex={index} />;

  return (
    <ScreenShell
      title={exam.config.titleHe}
      subtitle={`ענית על ${exam.answeredCount} מתוך ${exam.total}`}
      onBack={onExit}
      actions={
        <div className={`chip num text-sm ${left < 300 ? 'bg-rose-500/20 text-rose-300' : 'bg-white/10 text-white'}`}>
          <Clock size={14} /> {mmss}
        </div>
      }
    >
      <div className="grid gap-5 lg:grid-cols-[1fr_260px]">
        <div className="card p-5 sm:p-6">
          <div className="mb-3 text-sm text-slate-400">
            שאלה <span className="num font-bold text-white">{index + 1}</span> / {exam.total} · {QuestionBank.TOPIC_LABELS[q.topic]}
          </div>
          <div className="mb-4 flex gap-4">
            {(q.visualSignId || q.visualDiagram) && (
              <div className="shrink-0 rounded-2xl bg-white/[0.04] p-3">
                {q.visualSignId ? <RoadSignVisual signId={q.visualSignId} size={q.scenarioType === 'sign_quiz' ? 120 : 88} /> : <ScenarioDiagramVisual diagramId={q.visualDiagram!} className="h-24 w-24" />}
              </div>
            )}
            <h3 className="text-lg font-bold leading-relaxed text-white">{q.question}</h3>
          </div>
          <div className="grid gap-2">
            {item.options.map((opt, i) => {
              const sel = item.chosen?.id === opt.id;
              return (
                <button
                  key={opt.id}
                  onClick={() => {
                    exam.choose(index, opt);
                    rerender();
                  }}
                  className={`flex items-start gap-3 rounded-xl border p-3 text-right transition ${sel ? 'border-brand bg-brand/10' : 'border-white/10 bg-white/[0.03] hover:border-white/30'}`}
                >
                  <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-sm font-bold ${sel ? 'bg-brand text-ink-950' : 'bg-white/10'}`}>{LETTERS[i]}</span>
                  <span className="flex-1 leading-relaxed">{opt.text}</span>
                </button>
              );
            })}
          </div>
          <div className="mt-5 flex justify-between">
            <button className="btn btn-ghost" disabled={index === 0} onClick={() => setIndex(index - 1)}>
              <ChevronRight size={18} /> הקודמת
            </button>
            {index < exam.items.length - 1 ? (
              <button className="btn btn-primary" onClick={() => setIndex(index + 1)}>
                הבאה <ChevronLeft size={18} />
              </button>
            ) : (
              <button className="btn btn-primary" onClick={finish}>
                <Flag size={16} /> סיום והגשה
              </button>
            )}
          </div>
        </div>

        {/* ניווט בין שאלות */}
        <aside className="card h-fit p-4">
          <div className="mb-3 text-sm font-bold text-slate-300">מפת שאלות</div>
          <div className="grid grid-cols-6 gap-1.5">
            {exam.items.map((it, i) => (
              <button
                key={i}
                onClick={() => setIndex(i)}
                className={`num aspect-square rounded-lg text-xs font-bold transition ${i === index ? 'ring-2 ring-brand' : ''} ${it.chosen ? 'bg-brand/25 text-brand' : 'bg-white/5 text-slate-400'}`}
              >
                {i + 1}
              </button>
            ))}
          </div>
          <button className="btn btn-ghost mt-4 w-full" onClick={finish}>
            <Flag size={16} /> הגש עכשיו
          </button>
          <p className="mt-3 text-xs leading-relaxed text-slate-500">כדי לעבור צריך לפחות {exam.config.passCorrect} תשובות נכונות (עד {exam.total - exam.config.passCorrect} טעויות).</p>
        </aside>
      </div>
    </ScreenShell>
  );
}

function ExamResult({ exam, onExit, onRetry, onReview, reviewIndex, onAnalysis }: { exam: MockExam; onExit: () => void; onRetry: () => void; onReview: (i: number) => void; reviewIndex: number; onAnalysis?: () => void }) {
  const byTopic = useMemo(() => Object.entries(exam.mistakesByTopic()), [exam]);
  const item = exam.items[reviewIndex];
  const correct = QuestionBank.correctOption(item.question);
  return (
    <ScreenShell title="תוצאות המבחן" onBack={onExit}>
      <div className={`card mb-5 p-6 text-center ${exam.passed ? 'border-emerald-400/40' : 'border-rose-400/40'}`}>
        {exam.passed ? <CheckCircle2 size={48} className="mx-auto text-emerald-400" /> : <XCircle size={48} className="mx-auto text-rose-400" />}
        <h2 className="mt-3 font-display text-3xl font-extrabold text-white">{exam.passed ? 'עברת! 🎉' : 'לא עברת הפעם'}</h2>
        <p className="num mt-1 text-lg text-slate-300">
          {exam.correctCount} / {exam.total} תשובות נכונות · {Math.round((exam.correctCount / exam.total) * 100)}%
        </p>
        {byTopic.length > 0 && (
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {byTopic.map(([t, n]) => (
              <span key={t} className="chip bg-rose-400/10 text-rose-200">
                {QuestionBank.TOPIC_LABELS[t as keyof typeof QuestionBank.TOPIC_LABELS]}: {n} טעויות
              </span>
            ))}
          </div>
        )}
        <div className="mt-5 flex justify-center gap-2">
          <button className="btn btn-primary" onClick={onRetry}>בחינה חדשה</button>
          {onAnalysis && <button className="btn btn-ghost" onClick={onAnalysis}>ניתוח טעויות</button>}
          <button className="btn btn-ghost" onClick={onExit}>למרכז הבחינות</button>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_260px]">
        <div className="card p-5">
          <div className="mb-2 text-sm text-slate-400">סקירת שאלה {reviewIndex + 1}</div>
          <div className="mb-3 flex items-start gap-4">
            {item.question.visualSignId && <RoadSignVisual signId={item.question.visualSignId} size={72} />}
            <h3 className="font-bold text-white">{item.question.question}</h3>
          </div>
          <p className={`mb-2 text-sm ${item.chosen?.tier === 'correct' ? 'text-emerald-300' : 'text-rose-300'}`}>
            <b>התשובה שלך:</b> {item.chosen?.text ?? 'לא נענתה'}
          </p>
          {item.chosen?.tier !== 'correct' && (
            <p className="mb-2 text-sm text-emerald-300">
              <b>התשובה הנכונה:</b> {correct.text}
            </p>
          )}
          <p className="text-sm leading-relaxed text-slate-300">{item.question.instructorExplanation}</p>
        </div>
        <aside className="card h-fit p-4">
          <div className="grid grid-cols-6 gap-1.5">
            {exam.items.map((it, i) => (
              <button
                key={i}
                onClick={() => onReview(i)}
                className={`num aspect-square rounded-lg text-xs font-bold ${i === reviewIndex ? 'ring-2 ring-white' : ''} ${it.chosen?.tier === 'correct' ? 'bg-emerald-400/25 text-emerald-200' : 'bg-rose-400/25 text-rose-200'}`}
              >
                {i + 1}
              </button>
            ))}
          </div>
        </aside>
      </div>
    </ScreenShell>
  );
}
