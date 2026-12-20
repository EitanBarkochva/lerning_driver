import { MistakeAnalyzer, type Recommendation } from '../theory/MistakeAnalyzer';
import type { ExamKind } from '../theory/MockExam';
import { QuestionBank } from '../theory/QuestionBank';
import type { DayStat, TopicId } from '../types';
import type { StudentData } from './StudentRegistry';

/** מצב נושא אצל התלמיד */
export type TopicLevel = 'none' | 'weak' | 'fair' | 'strong';

export interface TopicReport {
  topic: TopicId;
  labelHe: string;
  /** אחוז הצלחה משולב (תרגול + בחינות). null = אין מספיק נתונים */
  success: number | null;
  practice: { answered: number; correct: number; pct: number | null };
  exams: { total: number; correct: number; pct: number | null };
  mastery: number;
  /** שינוי בדיוק בבחינות (חדש מול ישן), נקודות אחוז */
  trend: number;
  level: TopicLevel;
}

export interface WeakTopic {
  topic: TopicId;
  labelHe: string;
  success: number;
  whyHe: string;
}

/** נקודה בגרף ההתקדמות */
export interface TimelinePoint {
  at: number;
  pct: number;
  kind: ExamKind;
  passed: boolean;
  /** ממוצע נע של 3 הבחינות האחרונות עד כאן */
  avg: number;
}

export interface Report {
  examsTaken: number;
  /** ציון ממוצע בכל הבחינות (אחוזים) */
  avgScore: number | null;
  /** ציון ממוצע במבחנים מלאים */
  avgFull: number | null;
  bestFull: number | null;
  passRate: number | null;
  lastActivity: number | null;
  questionsAnswered: number;
  practiceAccuracy: number | null;
  topics: TopicReport[];
  weakTopics: WeakTopic[];
  timeline: TimelinePoint[];
  /** ימי תרגול אחרונים (עד 14) */
  days: (DayStat & { pct: number })[];
  /** שינוי בין 3 הבחינות הראשונות ל-3 האחרונות (נקודות אחוז) */
  improvement: number | null;
  progressHe: string;
  recommendations: Recommendation[];
  driving: { licensed: boolean; testAttempts: number; jobs: number; xp: number };
}

/** מתחת לזה — נושא חלש */
export const WEAK_PCT = 75;
/** מעל זה — נושא חזק */
export const STRONG_PCT = 87;
/** כמה תשובות צריך בנושא כדי לשפוט אותו */
const MIN_ANSWERS = 5;

const pct = (c: number, t: number): number | null => (t > 0 ? Math.round((c / t) * 100) : null);
const mean = (xs: number[]): number | null => (xs.length ? Math.round(xs.reduce((a, x) => a + x, 0) / xs.length) : null);

/**
 * StudentReport — הופך את הנתונים השמורים של תלמיד לדוח:
 * היסטוריית בחינות, ציון ממוצע, אחוז הצלחה בכל נושא, נושאים חלשים,
 * התקדמות לאורך זמן והמלצות לתרגול.
 * מחלקה טהורה (בלי React ובלי שמירה) — קל לבדוק.
 */
export class StudentReport {
  static build(d: StudentData): Report {
    const recs = d.records; // מהחדשה לישנה
    const scores = recs.map((r) => (r.correct / r.total) * 100);
    const full = recs.filter((r) => r.kind === 'full');
    const fullScores = full.map((r) => (r.correct / r.total) * 100);

    const analysis = MistakeAnalyzer.analyze(recs, d.signStats);
    const topics = QuestionBank.TOPICS.map((t) => StudentReport.topicOf(t, d, analysis.topics.find((x) => x.topic === t)?.trend ?? 0));
    const weakTopics = StudentReport.weakOf(topics);

    // התקדמות לאורך זמן: מהישנה לחדשה, עם ממוצע נע
    const chrono = [...recs].reverse();
    const timeline: TimelinePoint[] = chrono.map((r, i) => {
      const win = chrono.slice(Math.max(0, i - 2), i + 1).map((x) => (x.correct / x.total) * 100);
      return { at: r.at, pct: Math.round((r.correct / r.total) * 100), kind: r.kind, passed: r.passed, avg: Math.round(win.reduce((a, x) => a + x, 0) / win.length) };
    });
    const improvement = chrono.length >= 4 ? (mean(chrono.slice(-3).map((r) => (r.correct / r.total) * 100)) ?? 0) - (mean(chrono.slice(0, 3).map((r) => (r.correct / r.total) * 100)) ?? 0) : null;

    const answered = QuestionBank.TOPICS.reduce((a, t) => a + d.progress.topics[t].answered, 0);
    const correct = QuestionBank.TOPICS.reduce((a, t) => a + d.progress.topics[t].correct, 0);
    const daily = d.progress.daily ?? [];
    const lastDay = daily.length ? new Date(`${daily[daily.length - 1].day}T12:00:00`).getTime() : null;
    const lastExam = recs[0]?.at ?? null;

    return {
      examsTaken: recs.length,
      avgScore: mean(scores),
      avgFull: mean(fullScores),
      bestFull: fullScores.length ? Math.round(Math.max(...fullScores)) : null,
      passRate: pct(recs.filter((r) => r.passed).length, recs.length),
      lastActivity: lastExam === null ? lastDay : lastDay === null ? lastExam : Math.max(lastExam, lastDay),
      questionsAnswered: answered,
      practiceAccuracy: pct(correct, answered),
      topics,
      weakTopics,
      timeline,
      days: daily.slice(-14).map((x) => ({ ...x, pct: pct(x.correct, x.answered) ?? 0 })),
      improvement,
      progressHe: StudentReport.progressText(improvement, timeline.length, daily.length),
      recommendations: StudentReport.recommend(analysis.recommendations, weakTopics),
      driving: {
        licensed: d.career.licensed,
        testAttempts: d.career.testAttempts,
        jobs: Object.values(d.career.jobsDone).reduce((a, n) => a + n, 0),
        xp: d.career.xp,
      },
    };
  }

  private static topicOf(topic: TopicId, d: StudentData, trend: number): TopicReport {
    const p = d.progress.topics[topic];
    let et = 0;
    let ec = 0;
    for (const r of d.records) {
      const row = r.byTopic[topic];
      if (row) {
        et += row.total;
        ec += row.correct;
      }
    }
    const total = p.answered + et;
    const success = total >= MIN_ANSWERS ? pct(p.correct + ec, total) : null;
    const level: TopicLevel = success === null ? 'none' : success < WEAK_PCT ? 'weak' : success < STRONG_PCT ? 'fair' : 'strong';
    return {
      topic,
      labelHe: QuestionBank.TOPIC_LABELS[topic],
      success,
      practice: { answered: p.answered, correct: p.correct, pct: pct(p.correct, p.answered) },
      exams: { total: et, correct: ec, pct: pct(ec, et) },
      mastery: p.mastery,
      trend,
      level,
    };
  }

  /** נושאים חלשים: הצלחה מתחת ל-75%, מהחלש לחזק */
  private static weakOf(topics: TopicReport[]): WeakTopic[] {
    return topics
      .filter((t) => t.level === 'weak' && t.success !== null)
      .sort((a, b) => (a.success ?? 0) - (b.success ?? 0))
      .map((t) => {
        const parts: string[] = [];
        if (t.exams.pct !== null) parts.push(`${t.exams.pct}% בבחינות`);
        if (t.practice.pct !== null) parts.push(`${t.practice.pct}% בתרגול`);
        if (t.trend <= -5) parts.push('בירידה');
        else if (t.trend >= 5) parts.push('משתפר');
        return { topic: t.topic, labelHe: t.labelHe, success: t.success ?? 0, whyHe: parts.join(' · ') };
      });
  }

  private static progressText(improvement: number | null, exams: number, days: number): string {
    if (exams === 0 && days === 0) return 'עוד אין נתונים — כל תרגול ובחינה יופיעו כאן.';
    if (improvement === null) return exams < 4 ? `${exams} בחינות עד עכשיו. אחרי 4 בחינות נראה מגמה.` : '';
    if (improvement >= 5) return `שיפור של ${improvement} נקודות מהבחינות הראשונות לאחרונות.`;
    if (improvement <= -5) return `ירידה של ${-improvement} נקודות לעומת הבחינות הראשונות — כדאי לחזור לתרגול.`;
    return 'יציב — הציונים דומים לבחינות הראשונות.';
  }

  /** המלצות המנתח + תרגול לכל נושא חלש שעוד לא הומלץ */
  private static recommend(base: Recommendation[], weak: WeakTopic[]): Recommendation[] {
    const out = [...base];
    for (const w of weak) {
      if (out.some((r) => (r.action.kind === 'practiceTopic' || r.action.kind === 'topicExam') && r.action.topic === w.topic)) continue;
      out.push({ icon: '🎯', titleHe: `תרגל ${w.labelHe}`, whyHe: `הצלחה של ${w.success}% (${w.whyHe}). תרגול אדפטיבי בנושא ואז בחינת נושא.`, action: { kind: 'practiceTopic', topic: w.topic }, priority: 100 - w.success });
    }
    return out.sort((a, b) => b.priority - a.priority).slice(0, 5);
  }

  /** דוח כטבלת CSV (לפתיחה באקסל) */
  static toCsv(name: string, r: Report, records: StudentData['records']): string {
    const esc = (v: string | number | null) => {
      const s = v === null ? '' : String(v);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const rows: (string | number | null)[][] = [
      ['תלמיד', name],
      ['בחינות', r.examsTaken],
      ['ציון ממוצע %', r.avgScore],
      ['ממוצע מבחנים מלאים %', r.avgFull],
      ['אחוז מעבר', r.passRate],
      [],
      ['נושא', 'הצלחה %', 'תרגול %', 'בחינות %', 'שליטה', 'מצב'],
      ...r.topics.map((t) => [t.labelHe, t.success, t.practice.pct, t.exams.pct, t.mastery, LEVEL_HE[t.level]]),
      [],
      ['תאריך', 'בחינה', 'נכונות', 'שאלות', 'ציון %', 'תוצאה'],
      ...records.map((x) => [new Date(x.at).toLocaleString('he-IL'), x.titleHe, x.correct, x.total, Math.round((x.correct / x.total) * 100), x.passed ? 'עבר' : 'נכשל']),
    ];
    return '\uFEFF' + rows.map((row) => row.map(esc).join(',')).join('\n');
  }
}

export const LEVEL_HE: Record<TopicLevel, string> = { none: 'אין מספיק נתונים', weak: 'חלש', fair: 'בינוני', strong: 'חזק' };
