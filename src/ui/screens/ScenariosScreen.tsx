import { useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { BASIS_HE, RULE_SOURCES } from '../../career/RuleSources';
import { ScenarioAdvisor, TOPIC_LABELS } from '../../scenarios/ScenarioAdvisor';
import { ScenarioProgress } from '../../scenarios/ScenarioProgress';
import { ScenarioRegistry } from '../../scenarios/ScenarioRegistry';
import type { ScenarioDef, ViolationResponse } from '../../scenarios/ScenarioSchema';
import { examHistory } from '../../theory/ExamHistory';
import { signTrainer } from '../../theory/SignTrainer';
import { MistakeAnalyzer } from '../../theory/MistakeAnalyzer';
import { QuestionBank } from '../../theory/QuestionBank';
import type { TopicId } from '../../types';
import { ScreenShell } from '../common/ui';

const STAGE_HE: Record<number, string> = { 1: 'שלב 1 · שליח פיצה מתחיל', 2: 'שלב 2 · שליח בשכונה סואנת', 3: 'שלב 3 · נהג הסעות', 4: 'שלב 4', 5: 'שלב 5', 6: 'בונוס · רכב ביטחון' };
const RESPONSE_HE: Record<ViolationResponse, string> = { feedback: 'משוב ותרגול', fine: 'קנס', fail: 'כישלון', safetyStop: 'עצירה ושחזור' };
const RESPONSE_COLOR: Record<ViolationResponse, string> = { feedback: 'text-cyan-300', fine: 'text-amber-300', fail: 'text-rose-300', safetyStop: 'text-rose-400' };

/**
 * ScenariosScreen — "מאגר התסריטים" (למורה ולשחקן הסקרן).
 *
 *   • כל התסריטים, ולכל אחד כל השדות: מיקום, תנאי הפעלה, דמויות, אירועים, החלטות,
 *     כללי הצלחה, עבירות ותגובות, תגמול, משוב, שאלות תיאוריה והפניות חוקיות.
 *   • מצב אימות: רק תסריט "מאומת" שעבר את הבודק מופעל במשחק.
 *   • יועץ ה-AI: נושאים חלשים, תרגול חוזר, התאמת קושי, והצעת וריאציות (כטיוטה בלבד).
 */
export function ScenariosScreen({ onExit }: { onExit: () => void }) {
  const [rev, setRev] = useState(0);
  const all = useMemo(() => ScenarioRegistry.all(), [rev]);
  const [openId, setOpenId] = useState(all[0]?.id ?? '');
  const def = all.find((s) => s.id === openId) ?? all[0];
  const report = useMemo(() => (def ? ScenarioRegistry.validate(def) : null), [def, rev]);
  const [reviewer, setReviewer] = useState('');
  const refresh = () => setRev((r) => r + 1);

  // ה-AI: מנתח את ההיסטוריה (תסריטים + בחינות תיאוריה)
  const records = useSyncExternalStore(examHistory.subscribe, () => examHistory.records);
  const signStats = useSyncExternalStore(signTrainer.subscribe, () => signTrainer.stats);
  const advisor = useMemo(() => new ScenarioAdvisor(), []);
  const history = useMemo(() => ScenarioProgress.all(), [rev]);
  const theoryAcc = useMemo(() => {
    const a = MistakeAnalyzer.analyze(records, signStats);
    const out: Partial<Record<TopicId, number>> = {};
    for (const t of a.topics) if (t.examAccuracy !== null) out[t.topic] = t.examAccuracy / 100;
    return out;
  }, [records, signStats]);
  const weak = useMemo(() => advisor.weakTopics(history, theoryAcc), [advisor, history, theoryAcc]);
  const practice = useMemo(() => advisor.pickPractice(history, 3, theoryAcc), [advisor, history, theoryAcc, rev]);
  const level = def ? advisor.adaptDifficulty(history.filter((h) => ScenarioRegistry.byId(h.id)?.profession === def.profession), def.difficulty) : null;

  const stages = [...new Set(all.map((s) => s.stage))].sort((a, b) => a - b);

  const propose = () => {
    if (!def) return;
    const draft = advisor.proposeVariant(def.basedOn ?? def.id, { difficulty: level?.difficulty, actorScale: level?.actorScale, persona: history.length });
    if (!draft) return;
    ScenarioRegistry.submitDraft(draft);
    setOpenId(draft.id);
    refresh();
  };

  return (
    <ScreenShell title="מאגר התסריטים" subtitle={`${all.length} תסריטים · ${ScenarioRegistry.active().length} מאומתים ופעילים · השיפוט רק במנוע חוקים דטרמיניסטי`} onBack={onExit}>
      {/* יועץ ה-AI */}
      <section className="card mb-5 p-4">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-white">🤖 יועץ התרגול</h2>
          <span className="text-xs text-slate-400">מציע ומנסח בלבד — לא קובע מה חוקי</span>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <div className="mb-1 text-sm font-semibold text-slate-300">נושאים שבהם קשה לך</div>
            {weak.length === 0 && <p className="text-sm text-slate-400">עוד אין מספיק נסיעות בתסריטים. אחרי כמה משימות תופיע כאן תמונה.</p>}
            <ul className="grid gap-1.5">
              {weak.slice(0, 4).map((w) => (
                <li key={w.topic} className="rounded-lg bg-white/[0.03] px-3 py-2 text-sm">
                  <div className="flex justify-between"><span className="font-semibold text-slate-100">{w.labelHe}</span><span className="text-rose-300">{Math.round(w.score * 100)}%</span></div>
                  <div className="text-xs text-slate-400">{w.whyHe}</div>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <div className="mb-1 text-sm font-semibold text-slate-300">לתרגול חוזר</div>
            {practice.length === 0 && <p className="text-sm text-slate-400">אין כרגע משהו לחזור עליו. 👍</p>}
            <ul className="grid gap-1.5">
              {practice.map((p) => (
                <li key={p.def.id}>
                  <button className="w-full rounded-lg bg-white/[0.03] px-3 py-2 text-right text-sm hover:bg-white/[0.07]" onClick={() => setOpenId(p.def.id)}>
                    <span className="font-semibold text-slate-100">{p.def.order} {p.def.nameHe}</span> <span className="text-xs text-slate-400">· {p.whyHe}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-[18rem_1fr]">
        {/* רשימה */}
        <div className="grid content-start gap-3">
          {stages.map((st) => (
            <div key={st}>
              <div className="mb-1 text-xs font-bold text-slate-400">{STAGE_HE[st] ?? `שלב ${st}`}</div>
              <div className="grid gap-1.5">
                {all.filter((s) => s.stage === st).map((s) => {
                  const ok = ScenarioRegistry.isActive(s.id);
                  return (
                    <button
                      key={s.id}
                      onClick={() => setOpenId(s.id)}
                      className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-right text-sm transition ${def?.id === s.id ? 'border-brand/70 bg-brand/10' : 'border-white/8 bg-white/[0.02] hover:border-white/20'}`}
                    >
                      <span>
                        <span className="font-semibold text-slate-100">{s.nameHe}</span>
                        <span className="block text-[11px] text-slate-400" dir="ltr">{s.id}{s.origin === 'ai' ? ' · AI' : ''}</span>
                      </span>
                      <StatusChip def={s} active={ok} />
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {/* פרטים */}
        {def && report && (
          <div className="card p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="text-xs text-slate-400" dir="ltr">{def.id} · {def.order}</div>
                <h2 className="font-display text-2xl font-bold text-white">{def.nameHe}</h2>
                <p className="mt-1 text-slate-300">{def.descriptionHe}</p>
              </div>
              <StatusChip def={def} active={report.ok} big />
            </div>

            <dl className="mt-4 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
              <Field k="מקצוע ושלב">{STAGE_HE[def.stage] ?? def.stage}</Field>
              <Field k="נושא לימודי">{TOPIC_LABELS[def.topic]}</Field>
              <Field k="דרגת קושי">{'●'.repeat(def.difficulty)}{'○'.repeat(5 - def.difficulty)}</Field>
              <Field k="מיקום במפה">{def.location.placementHe}</Field>
              <Field k="תנאי הפעלה">{def.activation.conditionHe}{def.activation.after.length ? ` (אחרי ${def.activation.after.join(', ')})` : ''}</Field>
              <Field k="דמויות וכלי רכב">{def.actors.map((a) => `${a.descHe} (${a.count[0] === a.count[1] ? a.count[0] : `${a.count[0]}–${a.count[1]}`})`).join(' · ')}</Field>
              <Field k="אירועי תנועה">{def.events.map((e) => e.descHe).join(' · ')}</Field>
              <Field k="תגמול">₪{def.rewards.pay}+ · ניסיון {def.rewards.xp.clean} (נקי) / {def.rewards.xp.practice} (תרגול)</Field>
            </dl>

            <h3 className="mt-5 font-bold text-white">החלטות נדרשות</h3>
            <ul className="mt-1 grid gap-1 text-sm text-slate-200">
              {def.decisions.map((d) => <li key={d.id}>• {d.textHe}</li>)}
            </ul>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg bg-emerald-500/5 p-3 text-sm"><div className="font-bold text-emerald-300">הצלחה</div>{def.success.successHe}</div>
              <div className="rounded-lg bg-rose-500/5 p-3 text-sm"><div className="font-bold text-rose-300">כישלון</div>{def.success.failureHe}</div>
            </div>

            <h3 className="mt-5 font-bold text-white">עבירות ותגובות (מנוע החוקים)</h3>
            <ul className="mt-1 grid gap-1.5 text-sm">
              {def.violations.map((v) => (
                <li key={v.kind} className="rounded-lg bg-white/[0.03] px-3 py-2">
                  <span className={`font-semibold ${RESPONSE_COLOR[v.response]}`}>{RESPONSE_HE[v.response]}</span>
                  <bdi className="ms-2 text-xs text-slate-500">{v.kind}</bdi>
                  <div className="text-slate-300">{v.explainHe}</div>
                  <div className="mt-0.5 text-[11px] text-slate-400">
                    📜 {BASIS_HE[RULE_SOURCES[v.kind].basis]}: {RULE_SOURCES[v.kind].refHe}
                    {RULE_SOURCES[v.kind].gameThresholdHe && <> · ⚙️ {RULE_SOURCES[v.kind].gameThresholdHe}</>}
                    {!RULE_SOURCES[v.kind].reviewed && <span className="text-amber-300/80"> · ממתין לבדיקת מורה מוסמך</span>}
                  </div>
                </li>
              ))}
            </ul>

            <h3 className="mt-5 font-bold text-white">משוב והסבר</h3>
            <p className="text-sm text-emerald-200">✓ {def.feedback.successHe}</p>
            <p className="text-sm text-rose-200">✗ {def.feedback.failureHe}</p>
            {def.feedback.replayHe && <p className="text-sm text-cyan-200">🎬 {def.feedback.replayHe}</p>}

            <h3 className="mt-5 font-bold text-white">שאלות תיאוריה קשורות</h3>
            <ul className="mt-1 grid gap-1 text-sm text-slate-300">
              {def.theory.questionIds.map((id) => <li key={id}>📘 {QuestionBank.byId(id)?.question ?? <span className="text-rose-300">{id} — לא נמצאה</span>}</li>)}
            </ul>

            <h3 className="mt-5 font-bold text-white">אימות</h3>
            <p className="text-sm text-slate-300">
              {def.verification.legal.map((l) => `${l.sourceHe}${l.noteHe ? ` (${l.noteHe})` : ''}`).join(' · ')}
            </p>
            <p className="text-xs text-slate-400">{def.verification.reviewedBy ? `נבדק: ${def.verification.reviewedBy}, ${def.verification.reviewedAt}` : 'עוד לא נבדק על ידי אדם'}</p>
            {report.issues.length > 0 && (
              <ul className="mt-2 grid gap-1 text-sm">
                {report.issues.map((i, n) => <li key={n} className={i.level === 'error' ? 'text-rose-300' : 'text-amber-300'}>{i.level === 'error' ? '⛔' : '⚠'} {i.messageHe}</li>)}
              </ul>
            )}

            <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-white/10 pt-4">
              <button className="btn btn-ghost" onClick={propose} title="וריאציה על התסריט: אותם חוקים, רמה ודמויות אחרות">🤖 הצע וריאציה (טיוטה)</button>
              {level && <span className="text-xs text-slate-400">{level.reasonHe}</span>}
              {def.origin === 'ai' && def.verification.status !== 'verified' && (
                <>
                  <input className="w-40 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-sm text-white" placeholder="שם הבודק" value={reviewer} onChange={(e) => setReviewer(e.target.value)} />
                  <button className="btn btn-primary" disabled={!report.wellFormed || !reviewer.trim()} onClick={() => { ScenarioRegistry.approve(def.id, reviewer); refresh(); }}>✔ אשר והפעל</button>
                  <button className="btn btn-ghost" onClick={() => { ScenarioRegistry.reject(def.id); refresh(); }}>דחה</button>
                </>
              )}
              {def.origin === 'ai' && (
                <button className="btn btn-ghost text-rose-300" onClick={() => { ScenarioRegistry.removeDraft(def.id); setOpenId(all[0].id); refresh(); }}>מחק</button>
              )}
            </div>
          </div>
        )}
      </div>
    </ScreenShell>
  );
}

function Field({ k, children }: { k: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-semibold text-slate-400">{k}</dt>
      <dd className="text-slate-100">{children}</dd>
    </div>
  );
}

function StatusChip({ def, active, big }: { def: ScenarioDef; active: boolean; big?: boolean }) {
  const s = def.verification.status;
  const [txt, cls] = active
    ? ['✔ פעיל', 'bg-emerald-500/15 text-emerald-300']
    : s === 'rejected'
      ? ['נדחה', 'bg-rose-500/15 text-rose-300']
      : s === 'verified'
        ? ['שגיאות', 'bg-rose-500/15 text-rose-300']
        : ['טיוטה', 'bg-amber-500/15 text-amber-300'];
  return <span className={`chip shrink-0 ${cls} ${big ? 'text-sm' : 'text-[11px]'}`}>{txt}</span>;
}
