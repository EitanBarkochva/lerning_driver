import type { ViolationKind } from '../types';
import type { Outcome } from './RuleEngine';

/**
 * ScenarioProgress — היסטוריית הניסיונות של השחקן בכל תסריט.
 * רק נתונים (מה קרה) — הניתוח נעשה ב-ScenarioAdvisor.
 */

export interface ScenarioAttempt {
  id: string;
  at: number;
  outcome: Outcome;
  kinds: ViolationKind[];
}

const KEY = 'drive-mind.scenario-progress.v1';
const MAX = 200;

function store(): Pick<Storage, 'getItem' | 'setItem'> | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export class ScenarioProgress {
  private static cache: ScenarioAttempt[] | null = null;

  static all(): ScenarioAttempt[] {
    if (this.cache) return this.cache;
    try {
      this.cache = JSON.parse(store()?.getItem(KEY) ?? '[]') as ScenarioAttempt[];
    } catch {
      this.cache = [];
    }
    return this.cache;
  }

  static record(a: Omit<ScenarioAttempt, 'at'> & { at?: number }): void {
    const list = [...this.all(), { ...a, at: a.at ?? Date.now() }].slice(-MAX);
    this.cache = list;
    store()?.setItem(KEY, JSON.stringify(list));
  }

  static of(id: string): ScenarioAttempt[] {
    return this.all().filter((a) => a.id === id);
  }

  static clear(): void {
    this.cache = [];
    store()?.setItem(KEY, '[]');
  }
}
