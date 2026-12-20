import { Bookmark, BookmarkCheck, CheckCircle2, GraduationCap, RotateCcw, XCircle } from 'lucide-react';
import { useState } from 'react';
import { QuestionBank } from '../../theory/QuestionBank';
import { tutor } from '../../theory/Tutor';
import type { ActiveQuestion, AnswerOption, AnswerResult } from '../../types';
import { RoadSignVisual, ScenarioDiagramVisual } from '../common/RoadSignVisual';

interface Props {
  active: ActiveQuestion;
  /** נקרא אחרי שהמשתמש ענה ולחץ "המשך" */
  onNext: () => void;
  nextLabel?: string;
  compact?: boolean;
}

const LETTERS = ['א', 'ב', 'ג', 'ד'];

/**
 * QuizCard — כרטיס שאלה אחת: תמרור/תרשים, 4 תשובות, ומשוב מהמורה.
 * משמש גם במסך התרגול וגם בשאלות שקופצות בצמתים בזמן נהיגה.
 */
export function QuizCard({ active, onNext, nextLabel = 'לשאלה הבאה', compact }: Props) {
  const [chosen, setChosen] = useState<AnswerOption | null>(null);
  const [result, setResult] = useState<AnswerResult | null>(null);
  const [bookmarked, setBookmarked] = useState(() => tutor.isBookmarked(active.question.id));
  const q = active.question;

  const choose = (opt: AnswerOption) => {
    if (chosen) return;
    setChosen(opt);
    setResult(tutor.answer(q, opt));
  };

  const correct = QuestionBank.correctOption(q);
  const tierMeta = chosen ? QuestionBank.TIERS[chosen.tier] : null;
  const isRight = chosen?.tier === 'correct';

  return (
    <div className={`card animate-pop ${compact ? 'p-4' : 'p-5 sm:p-6'}`}>
      {/* כותרת */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <span className="chip bg-brand/15 text-brand">{QuestionBank.TOPIC_LABELS[q.topic]}</span>
        {active.isReview && (
          <span className="chip bg-amber-400/15 text-amber-300">
            <RotateCcw size={12} /> חזרה על שאלה שטעית בה
          </span>
        )}
        <span className="text-xs text-slate-500">{q.officialExamCode}</span>
        <button
          className="mr-auto rounded-lg p-1.5 text-slate-400 hover:bg-white/5 hover:text-white"
          onClick={() => {
            tutor.toggleBookmark(q.id);
            setBookmarked(tutor.isBookmarked(q.id));
          }}
          title="שמור שאלה"
        >
          {bookmarked ? <BookmarkCheck size={18} className="text-accent" /> : <Bookmark size={18} />}
        </button>
      </div>

      <div className="flex gap-4">
        {(q.visualSignId || q.visualDiagram) && (
          <div className="hidden shrink-0 items-start sm:flex">
            <div className="rounded-2xl bg-white/[0.04] p-3">
              {q.visualSignId ? <RoadSignVisual signId={q.visualSignId} size={compact ? 72 : 96} /> : <ScenarioDiagramVisual diagramId={q.visualDiagram!} className="h-28 w-28" />}
            </div>
          </div>
        )}
        <div className="min-w-0 flex-1">
          {!compact && <p className="mb-2 text-sm leading-relaxed text-slate-400">{q.scenario}</p>}
          <h3 className={`font-bold leading-relaxed text-white ${compact ? 'text-base' : 'text-lg'}`}>{q.question}</h3>
        </div>
      </div>

      {/* תשובות */}
      <div className="mt-4 grid gap-2">
        {active.options.map((opt, i) => {
          const isChosen = chosen?.id === opt.id;
          const isCorrect = opt.tier === 'correct';
          let style = 'border-white/10 bg-white/[0.03] hover:border-brand/50 hover:bg-brand/5';
          if (chosen) {
            if (isCorrect) style = 'border-emerald-400/70 bg-emerald-400/10';
            else if (isChosen) style = 'border-rose-400/70 bg-rose-400/10';
            else style = 'border-white/5 bg-white/[0.01] opacity-60';
          }
          return (
            <button
              key={opt.id}
              disabled={!!chosen}
              onClick={() => choose(opt)}
              className={`flex items-start gap-3 rounded-xl border p-3 text-right transition ${style}`}
            >
              <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-sm font-bold ${chosen && isCorrect ? 'bg-emerald-400 text-ink-950' : chosen && isChosen ? 'bg-rose-400 text-ink-950' : 'bg-white/10 text-slate-300'}`}>
                {LETTERS[i]}
              </span>
              <span className="flex-1 text-[15px] leading-relaxed text-slate-100">{opt.text}</span>
              {chosen && isCorrect && <CheckCircle2 size={20} className="shrink-0 text-emerald-400" />}
              {chosen && isChosen && !isCorrect && <XCircle size={20} className="shrink-0 text-rose-400" />}
            </button>
          );
        })}
      </div>

      {/* משוב */}
      {chosen && result && tierMeta && (
        <div className="mt-4 animate-pop rounded-2xl border border-white/8 bg-black/25 p-4">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <span className={`chip ${isRight ? 'bg-emerald-400/15 text-emerald-300' : 'bg-rose-400/15 text-rose-300'}`}>
              {tierMeta.icon} התשובה שלך: {tierMeta.label}
            </span>
            <span className={`num text-sm font-bold ${result.points >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
              {result.points > 0 ? '+' : ''}
              {result.points}
            </span>
            <span className="text-xs text-slate-400">
              שליטה בנושא: <span className="num">{result.masteryBefore}</span> ← <span className="num font-bold text-white">{result.masteryAfter}</span>
            </span>
          </div>
          {!isRight && (
            <p className="mb-2 text-sm text-emerald-200">
              <b>התשובה הנכונה:</b> {correct.text}
            </p>
          )}
          <p className="flex gap-2 text-sm leading-relaxed text-slate-300">
            <GraduationCap size={18} className="mt-0.5 shrink-0 text-brand" />
            {q.instructorExplanation}
          </p>
          <div className="mt-4 flex justify-end">
            <button className="btn btn-primary" onClick={onNext}>
              {nextLabel}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
