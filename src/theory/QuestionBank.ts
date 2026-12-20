import { THEORY_QUESTIONS, TIER_META, TOPIC_DESCRIPTIONS, TOPIC_LABELS } from '../data/questions';
import type { AnswerOption, TheoryQuestion, TopicId } from '../types';

/**
 * QuestionBank — "ספריית השאלות". עוטף את קובץ הנתונים ומספק חיפושים נוחים.
 * (אין כאן מצב/זיכרון — רק קריאה מהמאגר)
 */
export class QuestionBank {
  static readonly TOPICS: TopicId[] = ['roundabout', 'rightOfWay', 'pedestrians', 'parking', 'signs', 'highway', 'vehicleSafety'];
  static readonly TOPIC_LABELS = TOPIC_LABELS;
  static readonly TOPIC_DESCRIPTIONS = TOPIC_DESCRIPTIONS;
  static readonly TIERS = TIER_META;

  private static byIdMap = new Map(THEORY_QUESTIONS.map((q) => [q.id, q]));

  static get all(): TheoryQuestion[] {
    return THEORY_QUESTIONS;
  }

  static byId(id: string): TheoryQuestion | undefined {
    return this.byIdMap.get(id);
  }

  static byTopic(topic: TopicId): TheoryQuestion[] {
    return THEORY_QUESTIONS.filter((q) => q.topic === topic);
  }

  static countByTopic(topic: TopicId): number {
    return this.byTopic(topic).length;
  }

  /** ערבוב (Fisher–Yates) — מחזיר מערך חדש */
  static shuffle<T>(items: readonly T[]): T[] {
    const arr = [...items];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  static correctOption(q: TheoryQuestion): AnswerOption {
    return q.options.find((o) => o.tier === 'correct')!;
  }

  static random<T>(items: readonly T[]): T {
    return items[Math.floor(Math.random() * items.length)];
  }
}
