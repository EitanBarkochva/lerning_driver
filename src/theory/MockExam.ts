import type { AnswerOption, TheoryQuestion, TopicId } from '../types';
import { QuestionBank } from './QuestionBank';
import { SignQuestions } from './SignQuestions';

export interface ExamItem {
  question: TheoryQuestion;
  options: AnswerOption[];
  chosen: AnswerOption | null;
}

/** סוגי בחינות במרכז הבחינות */
export type ExamKind = 'full' | 'topic' | 'signs';

export interface ExamConfig {
  kind: ExamKind;
  titleHe: string;
  topic?: TopicId;
  count: number;
  durationSec: number;
  /** כמה תשובות נכונות צריך כדי לעבור */
  passCorrect: number;
}

/**
 * MockExam — בחינה אחת.
 *
 *   full   — כמו המבחן של משרד התחבורה: 30 שאלות · 40 דקות · עד 4 טעויות
 *   topic  — בחינה בנושא אחד: 10 שאלות · 12 דקות · עד 2 טעויות
 *   signs  — זיהוי תמרורים: 15 תמרורים · 8 דקות · עד 2 טעויות
 *
 * בזמן הבחינה אין משוב (כמו במבחן האמיתי) — רק בסוף.
 */
export class MockExam {
  static readonly FULL: ExamConfig = { kind: 'full', titleHe: 'מבחן תיאוריה מלא', count: 30, durationSec: 40 * 60, passCorrect: 26 };
  static readonly SIGNS: ExamConfig = { kind: 'signs', titleHe: 'בחינת תמרורים', count: 15, durationSec: 8 * 60, passCorrect: 13 };
  static topic(topic: TopicId): ExamConfig {
    return { kind: 'topic', titleHe: `בחינה בנושא: ${QuestionBank.TOPIC_LABELS[topic]}`, topic, count: 10, durationSec: 12 * 60, passCorrect: 8 };
  }

  // תאימות לאחור
  static readonly QUESTION_COUNT = MockExam.FULL.count;
  static readonly DURATION_SEC = MockExam.FULL.durationSec;
  static readonly PASS_CORRECT = MockExam.FULL.passCorrect;

  readonly items: ExamItem[];
  readonly startedAt = Date.now();
  finishedAt: number | null = null;

  constructor(readonly config: ExamConfig = MockExam.FULL) {
    this.items = MockExam.pickQuestions(config).map((question) => ({ question, options: QuestionBank.shuffle(question.options), chosen: null }));
  }

  private static pickQuestions(c: ExamConfig): TheoryQuestion[] {
    if (c.kind === 'signs') return SignQuestions.randomSet(c.count);
    if (c.kind === 'topic' && c.topic) return QuestionBank.shuffle(QuestionBank.byTopic(c.topic)).slice(0, c.count);
    // מבחן מלא: מחלקים את השאלות באופן שווה בין הנושאים (כמו במבחן האמיתי)
    const perTopic = Math.ceil(c.count / QuestionBank.TOPICS.length);
    const picked = QuestionBank.TOPICS.flatMap((t) => QuestionBank.shuffle(QuestionBank.byTopic(t)).slice(0, perTopic));
    return QuestionBank.shuffle(picked).slice(0, c.count);
  }

  get total(): number {
    return this.items.length;
  }

  choose(index: number, option: AnswerOption): void {
    if (this.finishedAt) return;
    this.items[index].chosen = option;
  }

  get answeredCount(): number {
    return this.items.filter((i) => i.chosen).length;
  }

  get correctCount(): number {
    return this.items.filter((i) => i.chosen?.tier === 'correct').length;
  }

  get passed(): boolean {
    return this.correctCount >= this.config.passCorrect;
  }

  secondsLeft(now = Date.now()): number {
    const end = this.finishedAt ?? now;
    return Math.max(0, this.config.durationSec - Math.floor((end - this.startedAt) / 1000));
  }

  finish(): void {
    this.finishedAt ??= Date.now();
  }

  /** פילוח טעויות לפי נושא — לדוח הסיום */
  mistakesByTopic(): Partial<Record<TopicId, number>> {
    const out: Partial<Record<TopicId, number>> = {};
    for (const item of this.items) {
      if (item.chosen?.tier !== 'correct') out[item.question.topic] = (out[item.question.topic] ?? 0) + 1;
    }
    return out;
  }
}
