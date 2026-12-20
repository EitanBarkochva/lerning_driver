import { getRoadSignById, SIGN_CATEGORY_LABELS, type SignCategoryId } from '../data/roadSigns';
import type { TopicId } from '../types';
import type { ExamRecord } from './ExamHistory';
import { QuestionBank } from './QuestionBank';
import type { SignStat } from './SignTrainer';

/** פעולה שההמלצה מציעה — המסך יודע לנווט אליה */
export type RecommendAction =
  | { kind: 'practiceTopic'; topic: TopicId }
  | { kind: 'practiceWrong' }
  | { kind: 'topicExam'; topic: TopicId }
  | { kind: 'signTrainer'; category?: SignCategoryId }
  | { kind: 'fullExam' };

export interface Recommendation {
  icon: string;
  titleHe: string;
  whyHe: string;
  action: RecommendAction;
  /** גבוה = חשוב יותר */
  priority: number;
}

export interface TopicAnalysis {
  topic: TopicId;
  labelHe: string;
  /** דיוק בבחינות (null = עוד לא נבחנת בנושא) */
  examAccuracy: number | null;
  /** שינוי בין חצי ישן לחצי חדש של הבחינות (נקודות אחוז) */
  trend: number;
  mistakes: number;
}

export interface MistakeTypes {
  /** טעות "רחוקה" — חוסר ידע בסיסי */
  knowledge: number;
  /** כמעט נכון — הבנה חלקית / קריאה לא זהירה */
  nearMiss: number;
  /** לא נענו — לחץ זמן */
  unanswered: number;
}

export interface Analysis {
  examsTaken: number;
  fullExams: number;
  /** ממוצע 3 המבחנים המלאים האחרונים, באחוזים (null = אין) */
  readiness: number | null;
  readinessHe: string;
  passStreak: number;
  topics: TopicAnalysis[];
  mistakeTypes: MistakeTypes;
  /** שאלות שטעית בהן 2+ פעמים בבחינות */
  repeatOffenders: { questionId: string; times: number }[];
  /** תמרורים שטעית בהם יותר מפעם אחת */
  weakSigns: { signId: string; titleHe: string; misses: number }[];
  recommendations: Recommendation[];
}

/**
 * MistakeAnalyzer — קורא את היסטוריית הבחינות ונתוני התמרורים, ומחזיר:
 *   • מוכנות למבחן (ממוצע 3 מבחנים מלאים אחרונים מול רף 26/30)
 *   • דיוק ומגמה לכל נושא
 *   • סוגי טעויות: חוסר ידע / כמעט נכון / לא הספקת
 *   • שאלות ותמרורים שחוזרים על עצמם
 *   • המלצות תרגול מסודרות לפי חשיבות
 * מחלקה טהורה (בלי שמירה, בלי React) — קל לבדוק.
 */
export class MistakeAnalyzer {
  static readonly PASS_PCT = Math.round((26 / 30) * 100); // 87%

  static analyze(records: ExamRecord[], signStats: Record<string, SignStat> = {}): Analysis {
    const full = records.filter((r) => r.kind === 'full');
    const last3 = full.slice(0, 3);
    const readiness = last3.length ? Math.round(last3.reduce((a, r) => a + (r.correct / r.total) * 100, 0) / last3.length) : null;

    let passStreak = 0;
    for (const r of full) {
      if (!r.passed) break;
      passStreak++;
    }

    const topics = QuestionBank.TOPICS.map((t) => MistakeAnalyzer.topicOf(t, records));

    const mistakeTypes: MistakeTypes = { knowledge: 0, nearMiss: 0, unanswered: 0 };
    const counts = new Map<string, number>();
    for (const r of records) {
      for (const m of r.mistakes) {
        if (m.tier === 'none') mistakeTypes.unanswered++;
        else if (m.tier === 'absurd') mistakeTypes.knowledge++;
        else mistakeTypes.nearMiss++;
        counts.set(m.questionId, (counts.get(m.questionId) ?? 0) + 1);
      }
    }
    const repeatOffenders = [...counts]
      .filter(([, n]) => n >= 2)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([questionId, times]) => ({ questionId, times }));

    const weakSigns = Object.entries(signStats)
      .map(([signId, s]) => ({ signId, misses: s.seen - s.correct, streak: s.streak }))
      .filter((s) => s.misses >= 2 && s.streak < 2)
      .sort((a, b) => b.misses - a.misses)
      .slice(0, 8)
      .map(({ signId, misses }) => ({ signId, misses, titleHe: getRoadSignById(signId)?.titleHe ?? signId }));

    const base: Omit<Analysis, 'recommendations'> = {
      examsTaken: records.length,
      fullExams: full.length,
      readiness,
      readinessHe: MistakeAnalyzer.readinessText(readiness, passStreak),
      passStreak,
      topics,
      mistakeTypes,
      repeatOffenders,
      weakSigns,
    };
    return { ...base, recommendations: MistakeAnalyzer.recommend(base, records, signStats) };
  }

  private static topicOf(topic: TopicId, records: ExamRecord[]): TopicAnalysis {
    const rows = records.map((r) => r.byTopic[topic]).filter((x): x is { total: number; correct: number } => !!x && x.total > 0);
    const acc = (list: typeof rows) => {
      const tot = list.reduce((a, x) => a + x.total, 0);
      return tot ? (list.reduce((a, x) => a + x.correct, 0) / tot) * 100 : null;
    };
    const all = acc(rows);
    // rows מסודר מהחדש לישן
    const half = Math.ceil(rows.length / 2);
    const recent = acc(rows.slice(0, half));
    const older = acc(rows.slice(half));
    const trend = recent !== null && older !== null ? Math.round(recent - older) : 0;
    return {
      topic,
      labelHe: QuestionBank.TOPIC_LABELS[topic],
      examAccuracy: all === null ? null : Math.round(all),
      trend,
      mistakes: rows.reduce((a, x) => a + (x.total - x.correct), 0),
    };
  }

  private static readinessText(readiness: number | null, streak: number): string {
    if (readiness === null) return 'עוד לא עשית מבחן מלא — זה המקום להתחיל.';
    if (readiness >= 93 && streak >= 2) return 'מוכן למבחן! עברת כמה מבחנים ברצף עם מרווח.';
    if (readiness >= MistakeAnalyzer.PASS_PCT) return 'על הרף. עוד מבחן-שניים כדי לייצב.';
    if (readiness >= 75) return 'קרוב. עוד קצת עבודה על הנושאים החלשים.';
    return 'עוד לא שם. כדאי לתרגל לפי הנושאים לפני מבחן נוסף.';
  }

  private static recommend(a: Omit<Analysis, 'recommendations'>, records: ExamRecord[], signStats: Record<string, SignStat>): Recommendation[] {
    const out: Recommendation[] = [];

    // 1. נושאים חלשים בבחינות
    const weak = a.topics.filter((t) => t.examAccuracy !== null && t.examAccuracy < 80).sort((x, y) => (x.examAccuracy ?? 0) - (y.examAccuracy ?? 0));
    for (const t of weak.slice(0, 2)) {
      out.push({
        icon: '🎯',
        titleHe: `תרגל ${t.labelHe}`,
        whyHe: `דיוק ${t.examAccuracy}% בבחינות${t.trend < -5 ? ' ובירידה' : ''}. תרגול אדפטיבי בנושא ואז בחינת נושא.`,
        action: { kind: 'practiceTopic', topic: t.topic },
        priority: 100 - (t.examAccuracy ?? 0),
      });
    }

    // 2. נושא שהשתפר — לנעול עם בחינת נושא
    const improving = a.topics.find((t) => t.trend >= 10 && (t.examAccuracy ?? 0) < 90);
    if (improving) {
      out.push({
        icon: '📈',
        titleHe: `בחינה ב${improving.labelHe}`,
        whyHe: `השתפרת ב-${improving.trend}% — בחינת נושא קצרה תבדוק שזה נשאר.`,
        action: { kind: 'topicExam', topic: improving.topic },
        priority: 35,
      });
    }

    // 3. שאלות חוזרות
    if (a.repeatOffenders.length > 0) {
      out.push({
        icon: '🔁',
        titleHe: 'חזור על השאלות שטעית בהן',
        whyHe: `${a.repeatOffenders.length} שאלות שטעית בהן יותר מפעם אחת.`,
        action: { kind: 'practiceWrong' },
        priority: 65,
      });
    }

    // 4. סוג הטעות
    const mt = a.mistakeTypes;
    const totalM = mt.knowledge + mt.nearMiss + mt.unanswered;
    if (totalM >= 4 && mt.unanswered / totalM >= 0.25) {
      out.push({
        icon: '⏱️',
        titleHe: 'עבודה על קצב',
        whyHe: `${mt.unanswered} שאלות נשארו בלי תשובה. במבחן יש ~80 שניות לשאלה — עדיף לנחש מאשר להשאיר ריק.`,
        action: { kind: 'fullExam' },
        priority: 55,
      });
    } else if (totalM >= 4 && mt.nearMiss > mt.knowledge * 2) {
      out.push({
        icon: '🔍',
        titleHe: 'קרא את כל התשובות עד הסוף',
        whyHe: 'רוב הטעויות שלך הן "כמעט נכון" — ההבדל הוא במילה אחת. קרא לאט ובדוק את המילים "תמיד", "רק", "אסור".',
        action: { kind: 'practiceWrong' },
        priority: 40,
      });
    }

    // 5. תמרורים
    const signExams = records.filter((r) => r.kind === 'signs');
    const signsSeen = Object.keys(signStats).length;
    const weakCats = MistakeAnalyzer.weakSignCategories(signStats);
    if (a.weakSigns.length > 0 || weakCats.length > 0) {
      const cat = weakCats[0];
      out.push({
        icon: '🪧',
        titleHe: cat ? `תרגל ${SIGN_CATEGORY_LABELS[cat]}` : 'חזור על התמרורים הבעייתיים',
        whyHe: a.weakSigns.length ? `${a.weakSigns.length === 1 ? 'תמרור אחד שעדיין מבלבל' : `${a.weakSigns.length} תמרורים שעדיין מבלבלים`} אותך, למשל "${a.weakSigns[0].titleHe}".` : 'הדיוק בקטגוריה הזו נמוך מ-75%.',
        action: { kind: 'signTrainer', category: cat },
        priority: 50,
      });
    } else if (signsSeen < 30 && signExams.length === 0) {
      out.push({
        icon: '🪧',
        titleHe: 'התחל לתרגל תמרורים',
        whyHe: 'במבחן מופיעות הרבה שאלות זיהוי תמרורים. 10 דקות ביום מספיקות.',
        action: { kind: 'signTrainer' },
        priority: 30,
      });
    }

    // 6. מבחן מלא
    if (a.fullExams === 0) {
      out.push({ icon: '📝', titleHe: 'עשה מבחן מלא ראשון', whyHe: '30 שאלות, 40 דקות — כדי לדעת איפה אתה עומד.', action: { kind: 'fullExam' }, priority: 70 });
    } else if (out.length === 0) {
      out.push({ icon: '🏁', titleHe: 'עוד מבחן מלא', whyHe: a.readinessHe, action: { kind: 'fullExam' }, priority: 20 });
    }

    return out.sort((x, y) => y.priority - x.priority).slice(0, 4);
  }

  /** קטגוריות תמרורים שהדיוק בהן מתחת 75% (עם מספיק נתונים) */
  static weakSignCategories(signStats: Record<string, SignStat>): SignCategoryId[] {
    const acc = new Map<SignCategoryId, { seen: number; correct: number }>();
    for (const [id, s] of Object.entries(signStats)) {
      const cat = getRoadSignById(id)?.category;
      if (!cat) continue;
      const a = acc.get(cat) ?? { seen: 0, correct: 0 };
      a.seen += s.seen;
      a.correct += s.correct;
      acc.set(cat, a);
    }
    return [...acc]
      .filter(([, a]) => a.seen >= 4 && a.correct / a.seen < 0.75)
      .sort((x, y) => x[1].correct / x[1].seen - y[1].correct / y[1].seen)
      .map(([c]) => c);
  }
}
