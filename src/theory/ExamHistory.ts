import { STORAGE_KEYS, Storage } from '../game/core/Storage';
import type { AnswerTier, TopicId } from '../types';
import type { ExamKind, MockExam } from './MockExam';
import { SignQuestions } from './SignQuestions';

/** טעות אחת בבחינה */
export interface ExamMistake {
  questionId: string;
  topic: TopicId;
  /** איזו תשובה נבחרה: 'none' = לא נענתה */
  tier: AnswerTier | 'none';
  signId?: string;
}

/** בחינה אחת שנשמרה בהיסטוריה */
export interface ExamRecord {
  id: string;
  at: number;
  kind: ExamKind;
  titleHe: string;
  topic?: TopicId;
  total: number;
  correct: number;
  passCorrect: number;
  passed: boolean;
  durationSec: number;
  byTopic: Partial<Record<TopicId, { total: number; correct: number }>>;
  mistakes: ExamMistake[];
}

const MAX_RECORDS = 200;

/**
 * ExamHistory — כל הבחינות שנעשו במרכז הבחינות, עם ציונים וטעויות.
 * הבסיס לגרף הציונים ולניתוח הטעויות (MistakeAnalyzer).
 */
export class ExamHistory {
  private listeners = new Set<() => void>();
  records: ExamRecord[];

  constructor() {
    this.records = ExamHistory.load();
  }

  static load(studentId?: string): ExamRecord[] {
    return Storage.load<{ records: ExamRecord[] }>(Storage.studentKey(STORAGE_KEYS.examHistory, studentId), { records: [] }).records;
  }

  /** אחרי החלפת תלמיד */
  reload(): void {
    this.records = ExamHistory.load();
    this.listeners.forEach((fn) => fn());
  }

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  /** הופך בחינה שהסתיימה לרשומה ושומר */
  add(exam: MockExam): ExamRecord {
    const byTopic: ExamRecord['byTopic'] = {};
    const mistakes: ExamMistake[] = [];
    for (const it of exam.items) {
      const t = it.question.topic;
      const row = (byTopic[t] ??= { total: 0, correct: 0 });
      row.total++;
      if (it.chosen?.tier === 'correct') row.correct++;
      else {
        const id = it.question.id;
        mistakes.push({ questionId: id, topic: t, tier: it.chosen?.tier ?? 'none', signId: SignQuestions.isSignQuestion(id) ? SignQuestions.signIdOf(id) : undefined });
      }
    }
    const rec: ExamRecord = {
      id: `${exam.startedAt}`,
      at: exam.finishedAt ?? Date.now(),
      kind: exam.config.kind,
      titleHe: exam.config.titleHe,
      topic: exam.config.topic,
      total: exam.total,
      correct: exam.correctCount,
      passCorrect: exam.config.passCorrect,
      passed: exam.passed,
      durationSec: Math.round(((exam.finishedAt ?? Date.now()) - exam.startedAt) / 1000),
      byTopic,
      mistakes,
    };
    this.records = [rec, ...this.records].slice(0, MAX_RECORDS);
    this.save();
    return rec;
  }

  /** בחינות מסוג מסוים, מהחדשה לישנה */
  ofKind(kind: ExamKind): ExamRecord[] {
    return this.records.filter((r) => r.kind === kind);
  }

  clear(): void {
    this.records = [];
    this.save();
  }

  private save(): void {
    Storage.save(Storage.studentKey(STORAGE_KEYS.examHistory), { records: this.records });
    this.listeners.forEach((fn) => fn());
  }
}

export const examHistory = new ExamHistory();
