import { FINES } from '../career/Fines';
import { QuestionBank } from '../theory/QuestionBank';
import type { TopicId } from '../types';
import type { Verdict } from './RuleEngine';
import type { ScenarioAttempt } from './ScenarioProgress';
import { ScenarioRegistry } from './ScenarioRegistry';
import { fillTemplate, rulesSignature, type Difficulty, type ScenarioDef, type ScenarioTopic } from './ScenarioSchema';

/**
 * ScenarioAdvisor — שכבת ה-"AI" של מנוע התסריטים.
 *
 * מה היא *כן* עושה:
 *   • מציעה תסריטים חדשים — רק כווריאציה על תסריט מאומת (אותם כללים בדיוק).
 *   • מתאימה דרגת קושי לשחקן.
 *   • מזהה נושאים שבהם השחקן מתקשה.
 *   • בוחרת משימות לתרגול חוזר.
 *   • מנסחת דיאלוגים של לקוחות, נוסעים ובוחנים, ומשוב אישי.
 *
 * מה היא *לא* עושה — לעולם:
 *   • לא קובעת מה חוקי ומה אסור, לא שופטת הצלחה ולא מעריכה טסט.
 *     את זה עושה רק RuleEngine (דטרמיניסטי), על בסיס טבלת העבירות.
 *   • לא מפעילה תסריט חדש: ההצעות נכנסות כטיוטה ומחכות לאימות של אדם.
 *
 * המימוש כאן מקומי (היוריסטיקות, בלי רשת). אפשר לחבר מודל שפה דרך LanguageProvider —
 * אבל רק לניסוח טקסט; הקלט שלו הוא פסק הדין המוכן של מנוע החוקים.
 */

/** ספק "שפה" — אפשר להחליף במודל אמיתי. מקבל טקסט מוכן ומחזיר ניסוח (לא החלטות) */
export interface LanguageProvider {
  rephrase(textHe: string, styleHe: string): string;
}

export const LocalLanguage: LanguageProvider = {
  rephrase: (t) => t,
};

export interface WeakTopic {
  topic: ScenarioTopic;
  labelHe: string;
  /** 0..1 — כמה קשה לשחקן (גבוה = מתקשה יותר) */
  score: number;
  attempts: number;
  whyHe: string;
}

export const TOPIC_LABELS: Record<ScenarioTopic, string> = {
  signs: 'תמרורים',
  oneWay: 'רחובות חד-סטריים',
  lanePosition: 'מיקום על הכביש',
  pedestrians: 'הולכי רגל',
  obstacles: 'מכשולים ורכבים חונים',
  roadworks: 'עבודות בכביש',
  stopping: 'עצירה וחניה',
  rightOfWay: 'זכות קדימה',
  pressure: 'לחץ ולוח זמנים',
  emergency: 'רכבי חירום',
};

/** דמויות (לדיאלוג) */
const PERSONAS = {
  customer: [
    { name: 'רונית', style: 'חמה', hello: 'היי! תודה שבאת.', thanks: 'תודה רבה, בתיאבון לי!' },
    { name: 'משה', style: 'קצר רוח', hello: 'נו, איפה אתה?', thanks: 'סוף סוף. תודה.' },
    { name: 'גלעד', style: 'מבולבל', hello: 'אה... זה אצלי? כן, נראה לי.', thanks: 'מעולה, תודה!' },
  ],
  passenger: [
    { name: 'דנה', style: 'רגועה', hello: 'שלום, תודה שעצרת.', thanks: 'נסיעה נעימה, תודה.' },
    { name: 'יואב', style: 'ממהר', hello: 'מהר, אני מאחר!', thanks: 'טוב... הגענו. תודה.' },
    { name: 'מיכל', style: 'פטפטנית', hello: 'שלום! איזה יום, אה?', thanks: 'היה כיף לדבר, תודה!' },
  ],
  examiner: [
    { name: 'הבוחן', style: 'עניני', hello: 'בוקר טוב. נתחיל כשאתה מוכן.', thanks: 'סיימנו. התוצאה תימסר בסוף.' },
  ],
} as const;

export type DialogueRole = keyof typeof PERSONAS;

export class ScenarioAdvisor {
  constructor(private lang: LanguageProvider = LocalLanguage) {}

  // ───────── זיהוי קשיים ─────────

  /**
   * נושאים שבהם השחקן מתקשה: לפי תוצאות התסריטים (משקל לניסיונות האחרונים),
   * ובנוסף — דיוק בתיאוריה (אם יש).
   */
  weakTopics(history: readonly ScenarioAttempt[], theoryAccuracy: Partial<Record<TopicId, number>> = {}): WeakTopic[] {
    const byTopic = new Map<ScenarioTopic, { bad: number; total: number; n: number; kinds: Map<string, number> }>();
    const recent = history.slice(-60);
    recent.forEach((a, idx) => {
      const def = ScenarioRegistry.byId(a.id);
      if (!def) return;
      const w = 0.5 + (idx + 1) / recent.length; // חדש = חשוב יותר
      const t = byTopic.get(def.topic) ?? { bad: 0, total: 0, n: 0, kinds: new Map() };
      t.total += w;
      t.n++;
      t.bad += a.outcome === 'fail' ? w : a.outcome === 'practice' ? w * 0.5 : 0;
      for (const k of a.kinds) t.kinds.set(k, (t.kinds.get(k) ?? 0) + 1);
      byTopic.set(def.topic, t);
    });
    const out: WeakTopic[] = [];
    for (const [topic, t] of byTopic) {
      let score = t.total ? t.bad / t.total : 0;
      // תיאוריה חלשה בנושא הקשור מוסיפה קצת
      const theory = ScenarioRegistry.all().find((s) => s.topic === topic)?.theory.topics ?? [];
      const acc = theory.map((x) => theoryAccuracy[x]).filter((v): v is number => typeof v === 'number');
      if (acc.length) score = Math.min(1, score + Math.max(0, 0.7 - Math.min(...acc)) * 0.5);
      if (score <= 0.05) continue;
      const top = [...t.kinds].sort((a, b) => b[1] - a[1])[0];
      const whyHe = top
        ? `${t.n} ניסיונות; הטעות שחוזרת: ${FINES[top[0] as keyof typeof FINES]?.whyHe.split('.')[0] ?? top[0]}`
        : `${t.n} ניסיונות עם תוצאות חלקיות`;
      out.push({ topic, labelHe: TOPIC_LABELS[topic], score: Math.round(score * 100) / 100, attempts: t.n, whyHe });
    }
    return out.sort((a, b) => b.score - a.score);
  }

  // ───────── התאמת קושי ─────────

  /** דרגת הקושי המומלצת: עולה אחרי רצף נקי, יורדת אחרי כישלונות */
  adaptDifficulty(history: readonly ScenarioAttempt[], current: Difficulty): { difficulty: Difficulty; actorScale: number; reasonHe: string } {
    const last = history.slice(-5);
    if (last.length < 3) return { difficulty: current, actorScale: 1, reasonHe: 'עוד מעט נתונים — נשארים ברמה הנוכחית' };
    const clean = last.filter((a) => a.outcome === 'success').length;
    const fails = last.filter((a) => a.outcome === 'fail').length;
    const clamp = (d: number) => Math.max(1, Math.min(5, d)) as Difficulty;
    if (clean >= 4) return { difficulty: clamp(current + 1), actorScale: 1.3, reasonHe: 'רצף נסיעות נקיות — מעלים קצת את האתגר (יותר תנועה והולכי רגל)' };
    if (fails >= 2) return { difficulty: clamp(current - 1), actorScale: 0.7, reasonHe: 'כמה כישלונות לאחרונה — מורידים עומס כדי להתמקד ביסודות' };
    return { difficulty: current, actorScale: 1, reasonHe: 'הרמה מתאימה — ממשיכים' };
  }

  // ───────── תרגול חוזר ─────────

  /** אילו תסריטים (מאומתים בלבד) לתרגל שוב — לפי נושאים חלשים וכישלונות אחרונים */
  pickPractice(history: readonly ScenarioAttempt[], count = 3, theoryAccuracy: Partial<Record<TopicId, number>> = {}): { def: ScenarioDef; whyHe: string }[] {
    const active = ScenarioRegistry.active();
    const weak = this.weakTopics(history, theoryAccuracy);
    const lastOutcome = new Map<string, ScenarioAttempt>();
    for (const a of history) lastOutcome.set(a.id, a);
    const scored = active.map((def) => {
      const w = weak.find((t) => t.topic === def.topic);
      const last = lastOutcome.get(def.id);
      let score = (w?.score ?? 0) * 2;
      if (last?.outcome === 'fail') score += 1.5;
      else if (last?.outcome === 'practice') score += 0.8;
      else if (last?.outcome === 'success') score -= 0.5;
      const whyHe = last?.outcome === 'fail' ? 'נכשל בפעם האחרונה' : last?.outcome === 'practice' ? 'היו טעויות קלות' : w ? `נושא חלש: ${w.labelHe}` : 'חזרה כללית';
      return { def, score, whyHe };
    });
    return scored
      .filter((s) => s.score > 0)
      .sort((a, b) => b.score - a.score || a.def.difficulty - b.def.difficulty)
      .slice(0, count)
      .map(({ def, whyHe }) => ({ def, whyHe }));
  }

  // ───────── הצעת תסריטים חדשים ─────────

  /**
   * מציע תסריט חדש — וריאציה של תסריט מאומת: אותם אירועים, החלטות, כללי הצלחה,
   * עבירות והפניות חוקיות (הם נעולים). משתנים רק: שם, תיאור, קושי, כמות דמויות ודיאלוג.
   * התוצאה היא *טיוטה* — לא מופעלת עד שאדם מאשר.
   */
  proposeVariant(baseId: string, opts: { difficulty?: Difficulty; actorScale?: number; persona?: number } = {}): ScenarioDef | null {
    const base = ScenarioRegistry.byId(baseId);
    if (!base || base.verification.status !== 'verified' || base.origin !== 'authored') return null;
    const prefix = base.id.split('_')[0];
    const used = ScenarioRegistry.all().filter((s) => s.id.startsWith(prefix + '_')).map((s) => Number(s.id.split('_')[1]) || 0);
    const id = `${prefix}_${String(Math.max(0, ...used) + 1).padStart(3, '0')}`;
    const scale = opts.actorScale ?? 1;
    const difficulty = (opts.difficulty ?? Math.min(5, base.difficulty + 1)) as Difficulty;
    const persona = PERSONAS.customer[(opts.persona ?? 0) % PERSONAS.customer.length];
    const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
    return {
      ...clone(base),
      id,
      nameHe: `${base.nameHe} — וריאציה (קושי ${difficulty})`,
      descriptionHe: `${base.descriptionHe} בגרסה הזו: ${scale > 1 ? 'יותר תנועה ודמויות' : scale < 1 ? 'פחות עומס' : 'אותו עומס'}, ולקוח ${persona.style}.`,
      difficulty,
      actors: base.actors.map((a) => ({ ...a, count: [Math.max(0, Math.round(a.count[0] * scale)), Math.max(Math.round(a.count[0] * scale), Math.round(a.count[1] * scale))] as [number, number] })),
      activation: { ...base.activation, after: [base.id] },
      dialogue: { ...base.dialogue, orderHe: `${persona.name} (${persona.style}): ${persona.hello} ${base.dialogue.orderHe}` },
      origin: 'ai',
      basedOn: base.id,
      verification: { status: 'draft', legal: clone(base.verification.legal) },
    };
  }

  /** בדיקה שהטיוטה לא שינתה את "החוקים" של תסריט הבסיס */
  static rulesLocked(draft: ScenarioDef, base: ScenarioDef): boolean {
    return rulesSignature(draft) === rulesSignature(base);
  }

  // ───────── דיאלוגים ─────────

  dialogue(role: DialogueRole, moment: 'hello' | 'thanks', seed = 0): { name: string; lineHe: string } {
    const list = PERSONAS[role];
    const p = list[Math.abs(seed) % list.length];
    return { name: p.name, lineHe: this.lang.rephrase(p[moment], p.style) };
  }

  fill(def: ScenarioDef, field: 'orderHe' | 'detailHe', params: Record<string, string | number | undefined>): string {
    return fillTemplate(def.dialogue[field], params);
  }

  // ───────── משוב אישי ─────────

  /**
   * ניסוח משוב אישי — מתוך פסק הדין של מנוע החוקים בלבד (לא משנה אותו).
   * מחזיר: שורת פתיחה, מה לשפר, ושאלת תיאוריה רלוונטית לתרגול.
   */
  personalFeedback(def: ScenarioDef, verdict: Verdict, history: readonly ScenarioAttempt[] = []): { headlineHe: string; tipHe: string | null; theory: { id: string; questionHe: string } | null } {
    const tries = history.filter((a) => a.id === def.id).length;
    const firstMiss = verdict.decisions.find((d) => !d.met);
    const hit = verdict.hits.find((h) => h.response !== 'feedback') ?? verdict.hits[0];
    let headlineHe: string;
    if (verdict.outcome === 'success') headlineHe = tries > 1 ? `הפעם זה הצליח — ${def.feedback.successHe}` : def.feedback.successHe;
    else if (verdict.outcome === 'practice') headlineHe = `כמעט. ${firstMiss ? firstMiss.lineHe.replace(/^✗ /, '') : 'הייתה טעות קלה'} — ננסה שוב.`;
    else headlineHe = `${def.feedback.failureHe}`;
    const tipHe = verdict.outcome === 'success' ? null : (hit?.explainHe ?? null);
    const qid = def.theory.questionIds.find((id) => QuestionBank.byId(id));
    const q = qid ? QuestionBank.byId(qid)! : null;
    return {
      headlineHe: this.lang.rephrase(headlineHe, 'מורה נהיגה סבלני'),
      tipHe: tipHe ? this.lang.rephrase(tipHe, 'מורה נהיגה סבלני') : null,
      theory: verdict.outcome === 'success' || !q ? null : { id: q.id, questionHe: q.question },
    };
  }
}
