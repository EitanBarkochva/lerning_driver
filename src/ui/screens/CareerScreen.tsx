import { BadgeCheck, BookOpen, Check, ClipboardCheck, Lock, Play, RotateCcw, Wallet, Warehouse } from 'lucide-react';
import { useState, useSyncExternalStore } from 'react';
import { TestReportCard } from '../hud/TestReportCard';
import { AREAS, BONUS_LEVEL, BONUS_UNLOCK_AFTER, Career, career, LEVELS, TEST_FEE, type Area, type CareerLevel } from '../../career/Career';
import { PRIVATE_RULES, RESPONDER_RULES, type RuleLine } from '../../career/EmergencyRules';
import { LABELS } from '../labels';
import { Bar, ScreenShell } from '../common/ui';

interface Props {
  /** מה נפתח במשמרת האחרונה */
  news?: { levels: CareerLevel[]; areas: Area[] } | null;
  onDismissNews?: () => void;
  onBack: () => void;
  onStartShift: (level: CareerLevel) => void;
  onStartTest: () => void;
  onGarage: () => void;
  onTheory: () => void;
}

/**
 * CareerScreen — "המשחק": הארנק, השלבים, הטסט והרישיון.
 *
 *   שלבים (משמרות עם עבודות בתשלום) → מבחן תיאוריה → טסט נהיגה → רישיון
 */
export function CareerScreen({ news, onDismissNews, onBack, onStartShift, onStartTest, onGarage, onTheory }: Props) {
  const state = useSyncExternalStore(career.subscribe, () => career.state);
  const blockers = career.testBlockers();
  const current = career.currentLevelIndex;
  const [showReport, setShowReport] = useState(false);

  return (
    <ScreenShell
      title="קריירת נהג"
      subtitle="מקבלים עבודות, מרוויחים כסף, עולים שלבים — ובסוף ניגשים לטסט"
      onBack={onBack}
      actions={
        <div className="flex items-center gap-2">
          <XpBadge xp={state.xp ?? 0} />
          <div className={`flex items-center gap-2 rounded-xl px-3 py-2 font-bold ${state.money < 0 ? 'bg-rose-500/15 text-rose-300' : 'bg-emerald-500/10 text-emerald-300'}`}>
            <Wallet size={18} /> <span className="num">₪{state.money.toLocaleString('he-IL')}</span>
          </div>
        </div>
      }
    >
      {/* ── חדשות: מה נפתח ── */}
      {news && (
        <div className="card animate-pop mb-5 flex flex-wrap items-center gap-4 border-amber-300/50 bg-gradient-to-l from-amber-400/15 to-transparent p-4">
          <span className="text-4xl">🎉</span>
          <div className="min-w-0 flex-1">
            <div className="font-display text-lg font-extrabold text-white">נפתח משהו חדש!</div>
            <div className="mt-1 flex flex-wrap gap-2 text-sm">
              {news.levels.map((l) => (
                <span key={l.id} className="chip bg-white/10 text-white">{l.icon} שלב: {l.titleHe}</span>
              ))}
              {news.areas.map((a) => (
                <span key={a.id} className="chip bg-amber-400/20 text-amber-100">{a.icon} אזור חדש: {a.titleHe}</span>
              ))}
            </div>
          </div>
          <button className="btn btn-ghost !px-3 text-xs" onClick={onDismissNews}>סגור</button>
        </div>
      )}

      {/* ── סטטוס ── */}
      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <StatusCard icon="🪪" title="רישיון נהיגה" value={state.licensed ? 'יש! 🎉' : 'עדיין לא'} ok={state.licensed} />
        <StatusCard icon="📚" title="מבחן תיאוריה" value={state.theoryPassed ? 'עברת' : 'לא עברת עדיין'} ok={state.theoryPassed} action={!state.theoryPassed ? { label: 'למרכז הבחינות', onClick: onTheory } : undefined} />
        <StatusCard icon="🚗" title="רכבים במוסך" value={`${state.ownedVehicles.length} מתוך 6`} ok action={{ label: 'למוסך', onClick: onGarage }} />
      </div>

      {/* ── אזורים ── */}
      <h2 className="mb-3 font-display text-lg font-bold text-white">אזורים</h2>
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {AREAS.map((a) => {
          const open = career.isAreaOpen(a);
          return (
            <div key={a.id} className={`card relative overflow-hidden p-4 ${open ? '' : 'opacity-50'}`}>
              <div className="flex items-center gap-2">
                <span className="text-2xl">{a.icon}</span>
                <span className="font-bold text-white">{a.titleHe}</span>
                {!open && <Lock size={14} className="mr-auto text-slate-400" />}
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">{a.descHe}</p>
              <div className={`mt-2 text-[11px] font-semibold ${open ? 'text-emerald-300' : 'text-slate-500'}`}>
                {open ? 'פתוח — גם בנהיגה חופשית' : `נפתח בשלב ${a.unlockLevel + 1} (${LEVELS[a.unlockLevel].titleHe})`}
              </div>
            </div>
          );
        })}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        {/* ── שלבים ── */}
        <section>
          <h2 className="mb-3 font-display text-lg font-bold text-white">שלבים</h2>
          <div className="space-y-3">
            {LEVELS.map((level, i) => {
              const unlocked = career.isUnlocked(i);
              const done = career.isLevelDone(level);
              const jobs = career.jobsIn(level);
              return (
                <div
                  key={level.id}
                  className={`card flex flex-wrap items-center gap-4 p-4 ${i === current && !done ? 'border-brand/60 shadow-lg shadow-cyan-500/10' : ''} ${unlocked ? '' : 'opacity-55'}`}
                >
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/5 text-3xl">{level.icon}</div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-slate-500">שלב {i + 1}</span>
                      <Difficulty n={level.difficulty} />
                      <span className="text-xs text-slate-500">{career.areaOf(level).icon} {career.areaOf(level).titleHe}</span>
                      {done && <span className="flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 text-xs text-emerald-300"><Check size={12} /> הושלם</span>}
                    </div>
                    <div className="font-bold text-white">{level.titleHe}</div>
                    <div className="text-xs text-slate-400">
                      {level.subtitleHe} · {LABELS.route[level.route]} · {LABELS.weather[level.weather]}
                    </div>
                    <div className="mt-1 text-xs text-cyan-200/80">לומדים: {level.learnHe}</div>
                    {level.difficulty >= 2 && <div className="mt-0.5 text-xs text-amber-200/80">⏱️ עבודות דחופות: בונוס אם מגיעים בזמן (בלי לעבור על החוק)</div>}
                    <div className="mt-2 flex items-center gap-2">
                      <Bar value={Math.min(jobs, level.jobsToPass)} max={level.jobsToPass} className="flex-1" color={done ? '#34d399' : undefined} />
                      <span className="num text-xs text-slate-400">
                        {Math.min(jobs, level.jobsToPass)}/{level.jobsToPass} עבודות
                      </span>
                    </div>
                  </div>
                  {unlocked ? (
                    <button className={`btn ${i === current ? 'btn-primary' : 'btn-ghost'}`} onClick={() => onStartShift(level)}>
                      <Play size={16} fill="currentColor" /> {done ? 'עוד משמרת' : 'התחל משמרת'}
                    </button>
                  ) : (
                    <div className="flex items-center gap-1 text-xs text-slate-500">
                      <Lock size={14} /> נפתח אחרי שלב {i}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <p className="mt-3 text-xs text-slate-500">
            עבודה נספרת לשלב רק אם הגעת בלי עבירה חמורה (2 כוכבים ומעלה). כל עבירה עולה קנס שיורד מהשכר.
          </p>

          <h2 className="mb-3 mt-7 flex items-center gap-2 font-display text-lg font-bold text-white">
            ⭐ שלב בונוס מתקדם <span className="text-xs font-normal text-slate-400">— לא חובה לטסט</span>
          </h2>
          <BonusLevelCard onStart={() => onStartShift(BONUS_LEVEL)} />
        </section>

        {/* ── טסט + היסטוריה ── */}
        <aside className="space-y-5">
          <div className={`card p-5 ${state.licensed ? 'border-emerald-400/40' : blockers.length === 0 ? 'border-brand/60' : ''}`}>
            <div className="mb-2 flex items-center gap-2">
              <ClipboardCheck className="text-brand" size={22} />
              <h2 className="font-display text-lg font-bold text-white">טסט נהיגה</h2>
            </div>
            {state.licensed ? (
              <div className="flex items-center gap-2 text-emerald-300">
                <BadgeCheck size={20} /> עברת את הטסט — יש לך רישיון נהיגה!
              </div>
            ) : (
              <>
                <ul className="mb-3 space-y-1 text-sm text-slate-400">
                  <li>🧑‍✈️ <b className="text-slate-200">בוחן וירטואלי</b>: ״שלום, נתחיל בנסיעה. כשתוכל, צא לדרך בבטחה.״</li>
                  <li>🧭 <b className="text-slate-200">8 שלבים</b>: יציאה מחנייה · פניות · חד-סטרי · זכות קדימה · מעבר חצייה · כיכר · השתלבות · עצירה במקום מותר</li>
                  <li>👀 נבדקת <b className="text-slate-200">ההתנהגות</b> — לא רק ההגעה</li>
                  <li>📋 בסוף: <b className="text-slate-200">דוח</b> — החלטות נכונות, שגיאות, אירועים מסוכנים, ציונים והמלצות</li>
                  <li className="text-xs">עבירה חמורה = כישלון מיידי · עד 4 טעויות קלות · המורה לא עוזר</li>
                </ul>
                <div className="mb-3 space-y-2 rounded-xl bg-white/[0.03] p-3 text-sm">
                  <div className="flex items-center gap-2">
                    <span className="text-slate-400">אורך:</span>
                    {(['short', 'full'] as const).map((len) => (
                      <button
                        key={len}
                        className={`rounded-lg px-2.5 py-1 text-xs font-bold ${state.examLength === len ? 'bg-brand text-white' : 'bg-white/5 text-slate-300'}`}
                        onClick={() => career.setTestOptions({ examLength: len })}
                      >
                        {len === 'short' ? 'קצר · ~7 דק׳' : 'מלא · 15–20 דק׳'}
                      </button>
                    ))}
                  </div>
                  <label className="flex cursor-pointer items-center gap-2 text-slate-300">
                    <input type="checkbox" checked={state.requireTheory} onChange={(e) => career.setTestOptions({ requireTheory: e.target.checked })} />
                    לדרוש גם מעבר מבחן תיאוריה מדומה
                  </label>
                </div>
                <ul className="mb-4 space-y-1.5 text-sm">
                  <Req ok={career.allLevelsDone} text={`השלמת ${LEVELS.length} שלבי הליבה`} />
                  {state.requireTheory && <Req ok={state.theoryPassed} text="מעבר מבחן תיאוריה מדומה" />}
                  <Req ok={state.money >= TEST_FEE} text={`אגרת טסט ₪${TEST_FEE}`} />
                </ul>
                <button className="btn btn-primary w-full" disabled={blockers.length > 0} onClick={onStartTest}>
                  גש לטסט (₪{TEST_FEE})
                </button>
                {state.testAttempts > 0 && <div className="mt-2 text-center text-xs text-slate-500">ניסיונות קודמים: {state.testAttempts}</div>}
              </>
            )}
            {state.lastTest && (
              <button className="btn btn-ghost mt-3 w-full text-sm" onClick={() => setShowReport(true)}>
                📋 דוח הטסט האחרון · {state.lastTest.passed ? 'עבר' : 'נכשל'} · ציון {state.lastTest.overall}
              </button>
            )}
          </div>

          <div className="card p-5">
            <h2 className="mb-3 font-display text-base font-bold text-white">משמרות אחרונות</h2>
            {state.history.length === 0 ? (
              <p className="text-sm text-slate-500">עוד לא עבדת. התחל את המשמרת הראשונה!</p>
            ) : (
              <div className="space-y-1.5">
                {state.history.map((h) => (
                  <div key={h.at} className="flex items-center justify-between rounded-lg bg-white/[0.03] px-3 py-1.5 text-sm">
                    <span className="text-slate-300">{h.titleHe}</span>
                    <span className="text-xs text-slate-500">
                      {h.jobs} עבודות · {h.fines} קנסות
                    </span>
                    <span className={`num font-bold ${h.net >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
                      {h.net >= 0 ? '+' : '−'}₪{Math.abs(h.net)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <button className="btn btn-ghost" onClick={onGarage}>
              <Warehouse size={16} /> מוסך
            </button>
            <button className="btn btn-ghost" onClick={onTheory}>
              <BookOpen size={16} /> מרכז הבחינות
            </button>
            <button
              className="btn btn-ghost mr-auto text-xs text-slate-500"
              onClick={() => confirm('לאפס את כל הקריירה (כסף, שלבים ורכבים)?') && career.reset()}
            >
              <RotateCcw size={14} /> איפוס קריירה
            </button>
          </div>
        </aside>
      </div>
      {showReport && state.lastTest && (
        <div className="fixed inset-0 z-30 flex items-start justify-center overflow-y-auto bg-black/60 p-4 backdrop-blur-sm" onClick={() => setShowReport(false)}>
          <div onClick={(e) => e.stopPropagation()} className="my-6 w-full max-w-3xl">
            <TestReportCard ev={state.lastTest} onDone={() => setShowReport(false)} doneLabel="סגור" />
          </div>
        </div>
      )}
    </ScreenShell>
  );
}

/** שלב הבונוס: רכב ביטחון מול נהג פרטי — ההבדל בטבלה, ואז משמרת */
function BonusLevelCard({ onStart }: { onStart: () => void }) {
  const unlocked = career.isBonusUnlocked;
  const done = career.isLevelDone(BONUS_LEVEL);
  const jobs = Math.min(career.jobsIn(BONUS_LEVEL), BONUS_LEVEL.jobsToPass);
  return (
    <div className={`card overflow-hidden border-rose-400/30 p-4 ${unlocked ? '' : 'opacity-60'}`}>
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-rose-500/10 text-3xl">{BONUS_LEVEL.icon}</div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-amber-400/15 px-2 text-xs font-semibold text-amber-200">בונוס</span>
            <span className="text-xs text-slate-500">🏙️ מרכז העיר</span>
            {done && <span className="flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 text-xs text-emerald-300"><Check size={12} /> הושלם</span>}
          </div>
          <div className="font-bold text-white">{BONUS_LEVEL.titleHe}</div>
          <div className="text-xs text-slate-400">{BONUS_LEVEL.subtitleHe}</div>
          <div className="mt-1 text-xs text-cyan-200/80">6.1 קריאת חירום · 6.2 פינוי דרך לאמבולנס</div>
          <div className="mt-2 flex items-center gap-2">
            <Bar value={jobs} max={BONUS_LEVEL.jobsToPass} className="flex-1" color={done ? '#34d399' : undefined} />
            <span className="num text-xs text-slate-400">{jobs}/{BONUS_LEVEL.jobsToPass} תסריטים</span>
          </div>
        </div>
        {unlocked ? (
          <button className="btn btn-primary" onClick={onStart}>
            <Play size={16} fill="currentColor" /> {done ? 'עוד משמרת' : 'התחל'}
          </button>
        ) : (
          <div className="flex items-center gap-1 text-xs text-slate-500">
            <Lock size={14} /> נפתח אחרי שלב {BONUS_UNLOCK_AFTER + 1} ({LEVELS[BONUS_UNLOCK_AFTER].titleHe})
          </div>
        )}
      </div>

      {/* ההבדל: רכב ביטחון בתפקיד מול נהג פרטי */}
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-rose-400/25 bg-rose-500/[0.06] p-3">
          <div className="font-bold text-white">🚨 {RESPONDER_RULES.titleHe}</div>
          <div className="text-[11px] text-rose-200/80">{RESPONDER_RULES.whenHe}</div>
          <RuleBlock title="מותר" lines={RESPONDER_RULES.may} tone="ok" />
          <RuleBlock title="חובה" lines={RESPONDER_RULES.must} tone="no" />
        </div>
        <div className="rounded-xl border border-sky-400/25 bg-sky-500/[0.06] p-3">
          <div className="font-bold text-white">🚗 {PRIVATE_RULES.titleHe}</div>
          <div className="text-[11px] text-sky-200/80">{PRIVATE_RULES.whenHe}</div>
          <RuleBlock title="חובה" lines={PRIVATE_RULES.must} tone="ok" />
          <RuleBlock title="אסור" lines={PRIVATE_RULES.mayNot} tone="no" />
        </div>
      </div>
      <p className="mt-2 text-[11px] text-slate-500">
        במשחק: V מדליק ומכבה סירנה ואורות (רק ברכב הביטחון). הפטור חל רק בדרך לקריאה ועם סירנה — וגם אז, התנגשות או נהיגה מסוכנת הן עבירה.
      </p>
    </div>
  );
}

function RuleBlock({ title, lines, tone }: { title: string; lines: RuleLine[]; tone: 'ok' | 'no' }) {
  return (
    <div className="mt-2">
      <div className={`text-[11px] font-bold ${tone === 'ok' ? 'text-emerald-300' : 'text-rose-300'}`}>{title}</div>
      <ul className="mt-0.5 space-y-0.5">
        {lines.map((l) => (
          <li key={l.textHe} className="flex gap-1.5 text-xs leading-snug text-slate-300">
            <span className="shrink-0">{l.icon}</span>
            <span>{l.textHe}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function StatusCard(props: { icon: string; title: string; value: string; ok: boolean; action?: { label: string; onClick: () => void } }) {
  return (
    <div className="card flex items-center gap-3 p-4">
      <span className="text-3xl">{props.icon}</span>
      <div className="min-w-0 flex-1">
        <div className="text-xs text-slate-400">{props.title}</div>
        <div className={`font-bold ${props.ok ? 'text-white' : 'text-amber-300'}`}>{props.value}</div>
      </div>
      {props.action && (
        <button className="btn btn-ghost !px-3 !py-1.5 text-xs" onClick={props.action.onClick}>
          {props.action.label}
        </button>
      )}
    </div>
  );
}

function Req({ ok, text }: { ok: boolean; text: string }) {
  return (
    <li className={`flex items-center gap-2 ${ok ? 'text-emerald-300' : 'text-slate-400'}`}>
      {ok ? <Check size={16} /> : <span className="h-4 w-4 rounded-full border border-slate-500" />}
      {text}
    </li>
  );
}

/** דרגת קושי: 5 נקודות */
function Difficulty({ n }: { n: number }) {
  return (
    <span className="flex items-center gap-0.5" title={`דרגת קושי ${n}/5`} aria-label={`דרגת קושי ${n} מתוך 5`}>
      {[1, 2, 3, 4, 5].map((k) => (
        <span key={k} className={`h-1.5 w-1.5 rounded-full ${k <= n ? 'bg-amber-300' : 'bg-white/15'}`} />
      ))}
    </span>
  );
}

/** דרגת הניסיון + פס התקדמות לדרגה הבאה */
function XpBadge({ xp }: { xp: number }) {
  const rank = Career.rankOf(xp);
  return (
    <div className="hidden min-w-[9.5rem] rounded-xl bg-sky-500/10 px-3 py-1.5 sm:block" title="נקודות ניסיון: 30 על עבודה בלי עבירות, 15 עם עבירה קלה, 5 עם עבירה חמורה">
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span className="font-bold text-sky-200">✨ {rank.titleHe}</span>
        <span className="num text-sky-300/80">{xp} XP</span>
      </div>
      {rank.next ? (
        <Bar value={xp - rank.from} max={rank.next.xp - rank.from} className="mt-1" color="#38bdf8" />
      ) : (
        <div className="mt-1 text-[10px] text-sky-300/80">הדרגה הגבוהה ביותר</div>
      )}
    </div>
  );
}
