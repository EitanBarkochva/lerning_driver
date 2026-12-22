import { useState, useSyncExternalStore } from 'react';
import { QuestionBank } from '../../theory/QuestionBank';
import { tutor } from '../../theory/Tutor';
import type { ActiveQuestion, TopicFilter } from '../../types';
import { ScreenShell, Segmented } from '../common/ui';
import { QuizCard } from '../theory/QuizCard';

export type Pool = 'adaptive' | 'wrong' | 'bookmarked';

/**
 * PracticeScreen — תרגול תיאוריה חופשי עם בחירת נושא ומאגר.
 */
export function PracticeScreen({ onExit, initialTopic = 'all', initialPool = 'adaptive' }: { onExit: () => void; initialTopic?: TopicFilter; initialPool?: Pool }) {
  const progress = useSyncExternalStore(tutor.subscribe, () => tutor.progress);
  const [topic, setTopic] = useState<TopicFilter>(initialTopic);
  const [pool, setPool] = useState<Pool>(initialPool);
  const [sessionCount, setSessionCount] = useState(0);

  const pick = (t: TopicFilter, p: Pool): ActiveQuestion => {
    const ids = p === 'wrong' ? tutor.progress.wrongIds : p === 'bookmarked' ? tutor.progress.bookmarkedIds : undefined;
    return tutor.nextQuestion(t, ids && ids.length ? ids : undefined);
  };
  const [active, setActive] = useState<ActiveQuestion>(() => pick(initialTopic, initialPool));
  const [key, setKey] = useState(0);

  const next = (t = topic, p = pool) => {
    setActive(pick(t, p));
    setKey((k) => k + 1);
  };

  const topicOptions = [{ value: 'all' as TopicFilter, label: 'כל הנושאים' }, ...QuestionBank.TOPICS.map((t) => ({ value: t as TopicFilter, label: QuestionBank.TOPIC_LABELS[t] }))];

  return (
    <ScreenShell
      title="תרגול תיאוריה"
      subtitle={`ניקוד מצטבר: ${progress.totalScore} · בסשן הזה: ${sessionCount} שאלות`}
      onBack={onExit}
    >
      <div className="mb-5 grid gap-3 lg:grid-cols-[1fr_auto]">
        <Segmented
          size="sm"
          value={topic}
          options={topicOptions}
          onChange={(t) => {
            setTopic(t);
            setPool('adaptive');
            next(t, 'adaptive');
          }}
        />
        <Segmented
          size="sm"
          value={pool}
          options={[
            { value: 'adaptive', label: 'אדפטיבי' },
            { value: 'wrong', label: `טעויות (${progress.wrongIds.length})` },
            { value: 'bookmarked', label: `שמורות (${progress.bookmarkedIds.length})` },
          ]}
          onChange={(p) => {
            setPool(p);
            next(topic, p);
          }}
        />
      </div>
      {pool !== 'adaptive' && (pool === 'wrong' ? progress.wrongIds : progress.bookmarkedIds).length === 0 && (
        <p className="mb-4 rounded-xl bg-white/5 p-3 text-sm text-slate-300">אין עדיין שאלות במאגר הזה — מוצגות שאלות אדפטיביות.</p>
      )}
      <div className="mx-auto max-w-3xl">
        <QuizCard
          key={key}
          active={active}
          onNext={() => {
            setSessionCount((c) => c + 1);
            next();
          }}
        />
      </div>
    </ScreenShell>
  );
}
