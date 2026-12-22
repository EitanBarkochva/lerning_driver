import type { RecommendAction } from '../../theory/MistakeAnalyzer';

/**
 * TheoryGo — "לאן ללכת" בתוך מרכז הבחינות.
 * ההמלצות של MistakeAnalyzer הן חלק מהרשימה, כך שכל המלצה היא גם כפתור.
 */
export type TheoryGo =
  | RecommendAction
  | { kind: 'practice' }
  | { kind: 'signExam' }
  | { kind: 'signsBoard' }
  | { kind: 'roadEvents' }
  | { kind: 'scenarios' }
  | { kind: 'history' }
  | { kind: 'progress' }
  | { kind: 'studentReport' }
  | { kind: 'students' };
