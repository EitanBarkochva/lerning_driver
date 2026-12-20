import { CheckCircle2, XCircle } from 'lucide-react';
import { useState, useSyncExternalStore } from 'react';
import { getRoadSignById, ISRAELI_ROAD_SIGNS, SIGN_CATEGORY_LABELS, SIGN_CATEGORY_ORDER, type SignCategoryId } from '../../data/roadSigns';
import { QuestionBank } from '../../theory/QuestionBank';
import { SignQuestions } from '../../theory/SignQuestions';
import { signTrainer } from '../../theory/SignTrainer';
import type { AnswerOption, TheoryQuestion } from '../../types';
import { RoadSignVisual } from '../common/RoadSignVisual';
import { Bar, ScreenShell } from '../common/ui';

const LETTERS = ['א', 'ב', 'ג', 'ד'];

/**
 * SignTrainerScreen — תרגול תמרורים: תמרור גדול, 4 שמות, משוב מיידי עם ההסבר.
 * תמרורים שטעית בהם חוזרים יותר (SignTrainer שוקל את הבחירה).
 */
export function SignTrainerScreen({ onExit, onSignExam, initialCategory = 'all' }: { onExit: () => void; onSignExam: () => void; initialCategory?: SignCategoryId | 'all' }) {
  const stats = useSyncExternalStore(signTrainer.subscribe, () => signTrainer.stats);
  const [category, setCategory] = useState<SignCategoryId | 'all'>(initialCategory);
  const [q, setQ] = useState<{ question: TheoryQuestion; options: AnswerOption[] }>(() => make(initialCategory));
  const [chosen, setChosen] = useState<AnswerOption | null>(null);
  const [session, setSession] = useState({ n: 0, ok: 0 });

  const signId = SignQuestions.signIdOf(q.question.id);
  const sign = getRoadSignById(signId)!;
  const mastered = signTrainer.masteredCount;

  const next = (c = category) => {
    setQ(make(c));
    setChosen(null);
  };
  const choose = (opt: AnswerOption) => {
    if (chosen) return;
    setChosen(opt);
    const ok = opt.tier === 'correct';
    signTrainer.record(signId, ok);
    setSession((s) => ({ n: s.n + 1, ok: s.ok + (ok ? 1 : 0) }));
  };

  const st = stats[signId];
  const cats = signTrainer.categoryAccuracy();

  return (
    <ScreenShell
      title="תרגול תמרורים"
      subtitle={`שולט ב-${mastered} מתוך ${ISRAELI_ROAD_SIGNS.length} תמרורים · בסשן: ${session.ok}/${session.n}`}
      onBack={onExit}
      actions={<button className="btn btn-ghost text-sm" onClick={onSignExam}>בחינת תמרורים ←</button>}
    >
      <div className="mb-5 flex flex-wrap gap-1.5">
        {SIGN_CATEGORY_ORDER.map((c) => (
          <button
            key={c}
            onClick={() => {
              setCategory(c);
              next(c);
            }}
            className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${c === category ? 'bg-brand text-ink-950' : 'bg-white/5 text-slate-300 hover:bg-white/10'}`}
          >
            {SIGN_CATEGORY_LABELS[c]}
          </button>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_280px]">
        <div className="card animate-pop p-5 sm:p-6" key={q.question.id + session.n}>
          <div className="mb-4 flex items-center gap-2 text-xs text-slate-400">
            <span className="chip bg-white/5">{sign.categoryHe}</span>
            <span className="num">{sign.code}</span>
            {st && <span className="mr-auto">ראית {st.seen === 1 ? 'פעם אחת' : `${st.seen} פעמים`} · נכון {st.correct}</span>}
          </div>
          <div className="mb-5 flex justify-center rounded-2xl bg-white/[0.04] py-6">
            <RoadSignVisual signId={signId} size={150} />
          </div>
          <h3 className="mb-3 text-center text-lg font-bold text-white">מה פירוש התמרור?</h3>
          <div className="grid gap-2 sm:grid-cols-2">
            {q.options.map((opt, i) => {
              const isCorrect = opt.tier === 'correct';
              const sel = chosen?.id === opt.id;
              const tone = !chosen ? 'border-white/10 bg-white/[0.03] hover:border-white/30' : isCorrect ? 'border-emerald-400/60 bg-emerald-400/10' : sel ? 'border-rose-400/60 bg-rose-400/10' : 'border-white/5 opacity-50';
              return (
                <button key={opt.id} onClick={() => choose(opt)} className={`flex items-center gap-3 rounded-xl border p-3 text-right transition ${tone}`}>
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/10 text-sm font-bold">{LETTERS[i]}</span>
                  <span className="flex-1">{opt.text}</span>
                  {chosen && isCorrect && <CheckCircle2 size={18} className="text-emerald-400" />}
                  {sel && !isCorrect && <XCircle size={18} className="text-rose-400" />}
                </button>
              );
            })}
          </div>
          {chosen && (
            <div className="mt-4 rounded-xl bg-white/[0.04] p-4 text-sm leading-relaxed">
              <div className={`mb-1 font-bold ${chosen.tier === 'correct' ? 'text-emerald-300' : 'text-rose-300'}`}>
                {chosen.tier === 'correct' ? 'נכון!' : `זה "${sign.titleHe}"`}
              </div>
              <p className="text-slate-300">{sign.summaryHe}</p>
              {sign.ruleDetailHe && <p className="mt-1 text-slate-400">{sign.ruleDetailHe}</p>}
              {sign.examTipHe && <p className="mt-2 text-amber-200">💡 {sign.examTipHe}</p>}
              <button className="btn btn-primary mt-4 w-full" onClick={() => next()}>
                לתמרור הבא
              </button>
            </div>
          )}
        </div>

        <aside className="card h-fit p-4">
          <div className="mb-3 text-sm font-bold text-slate-300">דיוק לפי קטגוריה</div>
          {cats.length === 0 && <p className="text-xs text-slate-500">עוד אין נתונים — ענה על כמה תמרורים.</p>}
          <div className="space-y-2.5">
            {cats.map((c) => (
              <div key={c.category} className="text-xs">
                <div className="mb-1 flex justify-between text-slate-300">
                  <span>{SIGN_CATEGORY_LABELS[c.category]}</span>
                  <span className="num">{c.accuracy}%</span>
                </div>
                <Bar value={c.accuracy} color={c.accuracy >= 75 ? '#34d399' : c.accuracy >= 50 ? '#fbbf24' : '#f87171'} />
              </div>
            ))}
          </div>
          <p className="mt-4 text-xs leading-relaxed text-slate-500">תמרור נחשב "בשליטה" אחרי 2 תשובות נכונות ברצף. תמרורים שטעית בהם יחזרו בתדירות גבוהה יותר.</p>
        </aside>
      </div>
    </ScreenShell>
  );
}

function make(c: SignCategoryId | 'all') {
  const question = signTrainer.next(c);
  return { question, options: QuestionBank.shuffle(question.options) };
}
