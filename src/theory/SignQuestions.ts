import { ISRAELI_ROAD_SIGNS, type IsraeliRoadSign } from '../data/roadSigns';
import type { AnswerOption, TheoryQuestion } from '../types';
import { QuestionBank } from './QuestionBank';

/**
 * SignQuestions — הופך כל תמרור במאגר לשאלה "מה פירוש התמרור?".
 *
 * המסיחים (התשובות הלא נכונות) נלקחים מאותה קטגוריה — תמרור אזהרה מול
 * תמרורי אזהרה אחרים — כדי שהשאלה תבדוק הבנה אמיתית ולא ניחוש לפי צורה.
 */
export class SignQuestions {
  static readonly PREFIX = 'sign:';

  static get all(): IsraeliRoadSign[] {
    return ISRAELI_ROAD_SIGNS;
  }

  static isSignQuestion(id: string): boolean {
    return id.startsWith(SignQuestions.PREFIX);
  }

  static signIdOf(questionId: string): string {
    return questionId.slice(SignQuestions.PREFIX.length);
  }

  static make(sign: IsraeliRoadSign): TheoryQuestion {
    const sameCategory = ISRAELI_ROAD_SIGNS.filter((s) => s.category === sign.category && s.titleHe !== sign.titleHe);
    const others = ISRAELI_ROAD_SIGNS.filter((s) => s.category !== sign.category && s.titleHe !== sign.titleHe);
    const pool = QuestionBank.shuffle(sameCategory).concat(QuestionBank.shuffle(others));
    const wrong: AnswerOption[] = [];
    for (const s of pool) {
      if (wrong.length === 3) break;
      if (!wrong.some((w) => w.text === s.titleHe)) wrong.push({ id: `w${wrong.length}`, text: s.titleHe, tier: 'absurd' });
    }
    const options = [{ id: 'ok', text: sign.titleHe, tier: 'correct' as const }, ...wrong] as TheoryQuestion['options'];
    return {
      id: SignQuestions.PREFIX + sign.id,
      officialExamCode: sign.code,
      topic: 'signs',
      scenarioType: 'sign_quiz',
      visualSignId: sign.id,
      scenario: '',
      question: `מה פירוש התמרור (${sign.code})?`,
      options,
      instructorExplanation: `${sign.summaryHe} ${sign.examTipHe}`.trim(),
    };
  }

  /** n תמרורים אקראיים (בלי חזרות) כשאלות */
  static randomSet(n: number): TheoryQuestion[] {
    return QuestionBank.shuffle(ISRAELI_ROAD_SIGNS).slice(0, n).map((s) => SignQuestions.make(s));
  }
}
