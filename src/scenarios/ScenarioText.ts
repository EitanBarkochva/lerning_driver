import { SCENARIOS } from './ScenarioCatalog';
import { fillTemplate } from './ScenarioSchema';

/** הטקסט של תסריט לפי מספרו במשחק ("2.1"), מתוך המאגר — כדי שהדיאלוג יהיה נתונים ולא קוד */
export function scenarioText(order: string, field: 'orderHe' | 'detailHe', params: Record<string, string | number | undefined> = {}): string {
  const def = SCENARIOS.find((s) => s.order === order);
  if (!def) throw new Error(`no scenario ${order}`);
  return fillTemplate(def.dialogue[field], params);
}
