import { STORAGE_KEYS, Storage } from '../game/core/Storage';
import type { ActiveQuestion, AnswerOption, AnswerResult, DayStat, LearnerProgress, TheoryQuestion, TopicFilter, TopicId, TopicStats } from '../types';
import { QuestionBank } from './QuestionBank';

/** כמה "שליטה" משתנה לפי איכות התשובה */
const MASTERY_DELTA = { correct: 15, logical: 6, fair: -6, absurd: -14 } as const;

/**
 * Tutor — המורה האדפטיבי. מחליט איזו שאלה לשאול ומעדכן את ההתקדמות.
 *
 * האלגוריתם לבחירת שאלה:
 *   1. חזרה מרווחת — שאלה שטעית בה חוזרת אחרי 2 שאלות אחרות
 *   2. משקל כפול-3 — נושא שיש בו 2+ טעויות "פעילות" מקבל פי 3 סיכוי
 *   3. גיוון — לא חוזרים על אחת מ-6 השאלות האחרונות
 */
export class Tutor {
  private _progress: LearnerProgress;
  private listeners = new Set<() => void>();

  constructor() {
    this._progress = Tutor.load();
  }

  get progress(): LearnerProgress {
    return this._progress;
  }

  /** React נרשם כאן כדי להתעדכן כשההתקדמות משתנה */
  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  // ───────── בחירת שאלה ─────────

  nextQuestion(filter: TopicFilter = 'all', onlyIds?: string[]): ActiveQuestion {
    const p = this._progress;
    const topic = filter === 'all' ? undefined : filter;

    // אוסף מוגבל (למשל "רק שאלות שטעיתי בהן")
    if (onlyIds && onlyIds.length > 0) {
      const pool = onlyIds.map((id) => QuestionBank.byId(id)).filter((q): q is TheoryQuestion => !!q);
      const fresh = pool.filter((q) => !p.recentIds.slice(-3).includes(q.id));
      return this.wrap(QuestionBank.random(fresh.length ? fresh : pool), false);
    }

    // 1. חזרה מרווחת
    const due = p.reviewQueue.find((r) => {
      if (p.totalAnswered < r.dueAt) return false;
      return !topic || QuestionBank.byId(r.questionId)?.topic === topic;
    });
    const dueQ = due && QuestionBank.byId(due.questionId);
    if (dueQ) return this.wrap(dueQ, true);

    // 2. בחירת נושא לפי משקלים
    let chosen: TopicId;
    if (topic) {
      chosen = topic;
    } else {
      const weighted = QuestionBank.TOPICS.flatMap((t) => Array(p.topics[t].mistakes >= 2 ? 3 : 1).fill(t) as TopicId[]);
      chosen = QuestionBank.random(weighted);
    }

    // 3. שאלה מהנושא, לא מהאחרונות
    const all = QuestionBank.byTopic(chosen);
    const recent = new Set(p.recentIds.slice(-6));
    const fresh = all.filter((q) => !recent.has(q.id));
    return this.wrap(QuestionBank.random(fresh.length ? fresh : all), false);
  }

  private wrap(question: TheoryQuestion, isReview: boolean): ActiveQuestion {
    return { question, options: QuestionBank.shuffle(question.options), isReview };
  }

  // ───────── עדכון אחרי תשובה ─────────

  answer(question: TheoryQuestion, option: AnswerOption): AnswerResult {
    const prev = this._progress;
    const stats = prev.topics[question.topic];
    const tier = option.tier;
    const isMistake = tier === 'absurd' || tier === 'fair';
    const masteryAfter = Math.max(0, Math.min(100, stats.mastery + MASTERY_DELTA[tier]));
    const totalAnswered = prev.totalAnswered + 1;

    const nextStats: TopicStats = {
      mastery: masteryAfter,
      mistakes: isMistake ? stats.mistakes + 1 : tier === 'correct' ? Math.max(0, stats.mistakes - 1) : stats.mistakes,
      answered: stats.answered + 1,
      correct: stats.correct + (tier === 'correct' ? 1 : 0),
      history: [...stats.history, masteryAfter].slice(-20),
    };

    let reviewQueue = prev.reviewQueue.filter((r) => r.questionId !== question.id);
    if (isMistake) reviewQueue = [...reviewQueue, { questionId: question.id, dueAt: totalAnswered + 2 }];

    const wrongIds = tier !== 'correct'
      ? [question.id, ...prev.wrongIds.filter((id) => id !== question.id)]
      : prev.wrongIds.filter((id) => id !== question.id);

    const points = QuestionBank.TIERS[tier].points;
    this.commit({
      ...prev,
      totalScore: prev.totalScore + points,
      totalAnswered,
      topics: { ...prev.topics, [question.topic]: nextStats },
      reviewQueue,
      recentIds: [...prev.recentIds, question.id].slice(-20),
      wrongIds,
      daily: Tutor.logDay(prev.daily ?? [], tier === 'correct'),
    });

    return { option, points, masteryBefore: stats.mastery, masteryAfter };
  }

  /** תוצאה של מבחן שלם — נרשמת להתקדמות (בלי חזרה מרווחת) */
  recordExam(answers: { question: TheoryQuestion; option: AnswerOption | null }[]): void {
    for (const { question, option } of answers) {
      if (option) this.answer(question, option);
    }
  }

  toggleBookmark(questionId: string): void {
    const p = this._progress;
    const has = p.bookmarkedIds.includes(questionId);
    this.commit({ ...p, bookmarkedIds: has ? p.bookmarkedIds.filter((id) => id !== questionId) : [...p.bookmarkedIds, questionId] });
  }

  isBookmarked(questionId: string): boolean {
    return this._progress.bookmarkedIds.includes(questionId);
  }

  reset(): void {
    this.commit(Tutor.empty());
  }

  // ───────── סיכומים ─────────

  /** ממוצע שליטה בכל הנושאים */
  get overallMastery(): number {
    const t = this._progress.topics;
    return Math.round(QuestionBank.TOPICS.reduce((s, id) => s + t[id].mastery, 0) / QuestionBank.TOPICS.length);
  }

  /** הנושא החלש ביותר — להמלצה */
  get weakestTopic(): TopicId {
    const t = this._progress.topics;
    return [...QuestionBank.TOPICS].sort((a, b) => t[a].mastery - t[b].mastery)[0];
  }

  get accuracy(): number {
    const t = this._progress.topics;
    const answered = QuestionBank.TOPICS.reduce((s, id) => s + t[id].answered, 0);
    const correct = QuestionBank.TOPICS.reduce((s, id) => s + t[id].correct, 0);
    return answered ? Math.round((correct / answered) * 100) : 0;
  }

  /** מוסיף תשובה ליומן היומי (שומרים 120 ימים) */
  static logDay(daily: DayStat[], correct: boolean, now = new Date()): DayStat[] {
    const day = Tutor.dayKey(now);
    const last = daily[daily.length - 1];
    if (last && last.day === day) {
      return [...daily.slice(0, -1), { day, answered: last.answered + 1, correct: last.correct + (correct ? 1 : 0) }];
    }
    return [...daily, { day, answered: 1, correct: correct ? 1 : 0 }].slice(-120);
  }

  static dayKey(d: Date): string {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  // ───────── שמירה ─────────

  /** אחרי החלפת תלמיד */
  reload(): void {
    this._progress = Tutor.load();
    this.listeners.forEach((fn) => fn());
  }

  private commit(next: LearnerProgress): void {
    this._progress = next;
    Storage.save(Storage.studentKey(STORAGE_KEYS.progress), next);
    this.listeners.forEach((fn) => fn());
  }

  static empty(): LearnerProgress {
    const topic = (): TopicStats => ({ mastery: 35, mistakes: 0, answered: 0, correct: 0, history: [35] });
    return {
      totalScore: 0,
      totalAnswered: 0,
      topics: Object.fromEntries(QuestionBank.TOPICS.map((t) => [t, topic()])) as Record<TopicId, TopicStats>,
      reviewQueue: [],
      recentIds: [],
      wrongIds: [],
      bookmarkedIds: [],
      daily: [],
    };
  }

  /** ההתקדמות של תלמיד (ברירת מחדל: הפעיל) */
  static load(studentId?: string): LearnerProgress {
    const base = Tutor.empty();
    const saved = Storage.load<LearnerProgress>(Storage.studentKey(STORAGE_KEYS.progress, studentId), base);
    // מוודאים שכל הנושאים קיימים (גם אם נוספו נושאים חדשים מאז השמירה)
    return { ...saved, topics: { ...base.topics, ...saved.topics } };
  }
}

/** מופע יחיד לכל האפליקציה */
export const tutor = new Tutor();
