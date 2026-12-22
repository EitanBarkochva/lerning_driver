import { Briefcase, Car, Gauge, GraduationCap, ParkingSquare, Play, TrafficCone, Volume2, VolumeX, Warehouse } from 'lucide-react';
import { useSyncExternalStore, type ReactNode } from 'react';
import { AREAS, career, LEVELS } from '../../career/Career';
import { CAR_COLORS, VEHICLES } from '../../game/vehicles/VehicleSpecs';
import { DRILL_INFO } from '../../game/modes/ArenaMode';
import { tutor } from '../../theory/Tutor';
import { students } from '../../students/StudentRegistry';
import type { GameModeId, GameSettings } from '../../types';
import { LABELS, options } from '../labels';
import { Bar, Label, Segmented } from '../common/ui';

interface Props {
  settings: GameSettings;
  setSettings: (patch: Partial<GameSettings>) => void;
  onCareer: () => void;
  onTheory: () => void;
  onGarage: () => void;
  onFreeDrive: () => void;
  onStudents: () => void;
}

const MODES: { id: GameModeId; title: string; desc: string; icon: ReactNode; gradient: string }[] = [
  { id: 'driving', title: 'נהיגה בכביש', desc: 'עיר, דרך מהירה והרים · רמזורים, הולכי רגל ובוחן', icon: <Car size={26} />, gradient: 'from-cyan-400/25 to-blue-600/10' },
  { id: 'parking', title: 'חניה', desc: 'בניצב, במקביל ובעלייה · חיישנים ומבט מלמעלה', icon: <ParkingSquare size={26} />, gradient: 'from-violet-400/25 to-fuchsia-600/10' },
  { id: 'arena', title: 'זירת אימון', desc: 'סלאלום, מבחן האייל ובלימה רטובה · שיאים אישיים', icon: <TrafficCone size={26} />, gradient: 'from-amber-400/25 to-orange-600/10' },
];

/**
 * HomeScreen — מסך הבית. שלוש דלתות:
 *   1. קריירת נהג — המשחק עצמו (עבודות, כסף, שלבים, טסט)
 *   2. מרכז בחינות תיאוריה — עצמאי, כאן עונים על שאלות
 *   3. מגרש אימונים — נהיגה חופשית, חניה וזירה
 */
export function HomeScreen({ settings, setSettings, onCareer, onTheory, onGarage, onFreeDrive, onStudents }: Props) {
  const reg = useSyncExternalStore(students.subscribe, () => students.state);
  const me = reg.students.find((s) => s.id === reg.activeId) ?? reg.students[0];
  useSyncExternalStore(tutor.subscribe, () => tutor.progress);
  const cs = useSyncExternalStore(career.subscribe, () => career.state);
  const vehicle = VEHICLES[career.owns(settings.vehicle) ? settings.vehicle : 'hatchback'];
  const level = LEVELS[career.currentLevelIndex];
  const levelsDone = LEVELS.filter((l) => career.isLevelDone(l)).length;

  return (
    <div className="h-full overflow-y-auto scroll-thin bg-[radial-gradient(ellipse_at_top,#16264a_0%,#05070d_65%)]">
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {/* ── כותרת ── */}
        <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="mb-2 flex items-center gap-2 text-brand">
              <Gauge size={20} />
              <span className="text-xs font-bold tracking-[0.3em]">DRIVE MIND 2</span>
            </div>
            <h1 className="font-display text-4xl font-extrabold leading-tight text-white sm:text-5xl">
              לומדים לנהוג. <span className="bg-gradient-to-l from-cyan-300 to-blue-400 bg-clip-text text-transparent">באמת.</span>
            </h1>
            <p className="mt-2 max-w-xl text-slate-400">
              נכנסים לעולם כנהג מתחיל: מקבלים עבודות, מרוויחים כסף ועולים שלבים. בלי שאלות בזמן הנהיגה — לומדים מההשלכות של מה שעושים.
            </p>
          </div>
          <div className="flex gap-2">
            <button className="btn btn-ghost" onClick={onStudents} title="החלפת תלמיד, דוחות והשוואה">
              <span className="text-lg leading-none">{me.avatar}</span>
              {me.name}
              <span className="text-xs text-slate-400">{reg.students.length > 1 ? '· החלף' : '· תלמידים'}</span>
            </button>
            <button className="btn btn-ghost" onClick={() => setSettings({ sound: !settings.sound })}>
              {settings.sound ? <Volume2 size={18} /> : <VolumeX size={18} />}
              {settings.sound ? 'צליל פעיל' : 'מושתק'}
            </button>
          </div>
        </header>

        {/* ── שתי הדלתות הראשיות ── */}
        <div className="mb-6 grid gap-4 lg:grid-cols-[1.4fr_1fr]">
          <button onClick={onCareer} className="card group relative overflow-hidden border-brand/50 bg-gradient-to-br from-cyan-500/20 via-blue-600/10 to-transparent p-6 text-right transition hover:border-brand">
            <div className="absolute -left-6 -top-6 text-[120px] opacity-10 transition group-hover:opacity-20">{level.icon}</div>
            <div className="mb-1 flex items-center gap-2 text-brand">
              <Briefcase size={18} /> <span className="text-xs font-bold tracking-widest">המשחק</span>
            </div>
            <h2 className="font-display text-3xl font-extrabold text-white">קריירת נהג</h2>
            <p className="mt-1 text-sm text-slate-300">
              {cs.licensed ? 'יש לך רישיון! אפשר להמשיך לעבוד ולהרוויח' : `שלב ${career.currentLevelIndex + 1}: ${level.titleHe} — ${level.subtitleHe}`}
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <span className="num rounded-xl bg-emerald-500/15 px-3 py-1.5 font-bold text-emerald-300">₪{cs.money.toLocaleString('he-IL')}</span>
              <span className="text-sm text-slate-400">
                {levelsDone}/{LEVELS.length} שלבים {cs.licensed ? '· 🪪 רישיון' : '· בסוף: טסט נהיגה'}
              </span>
              <span className="btn btn-primary mr-auto">
                <Play size={16} fill="currentColor" /> לקריירה
              </span>
            </div>
          </button>

          <button onClick={onTheory} className="card p-6 text-right transition hover:border-white/25">
            <div className="mb-1 flex items-center gap-2 text-violet-300">
              <GraduationCap size={18} /> <span className="text-xs font-bold tracking-widest">עצמאי</span>
            </div>
            <h2 className="font-display text-2xl font-extrabold text-white">מרכז בחינות תיאוריה</h2>
            <p className="mt-1 text-sm text-slate-400">תרגול, מבחן דמה ותמרורים. מבחן שעובר = תנאי לטסט הנהיגה.</p>
            <div className="mt-4 flex items-center gap-3">
              <Bar value={tutor.overallMastery} className="flex-1" />
              <span className="num text-sm text-slate-300">{tutor.overallMastery}% שליטה</span>
              {cs.theoryPassed && <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs text-emerald-300">✓ עברת</span>}
            </div>
          </button>
        </div>

        <div className="grid gap-6">
          {/* ── מגרש אימונים ── */}
          <section className="card p-5 sm:p-6">
            <h2 className="mb-1 font-display text-lg font-bold text-white">מגרש אימונים</h2>
            <p className="mb-4 text-sm text-slate-400">נהיגה חופשית בלי כסף ובלי לחץ — לתרגל לפני משמרת.</p>
            <div className="grid gap-3 sm:grid-cols-3">
              {MODES.map((m) => {
                const active = settings.mode === m.id;
                return (
                  <button
                    key={m.id}
                    onClick={() => setSettings({ mode: m.id })}
                    className={`relative overflow-hidden rounded-2xl border p-4 text-right transition ${
                      active ? 'border-brand/70 bg-gradient-to-br ' + m.gradient + ' shadow-lg shadow-cyan-500/10' : 'border-white/8 bg-white/[0.02] hover:border-white/20'
                    }`}
                  >
                    <div className={`mb-3 inline-flex rounded-xl p-2 ${active ? 'bg-brand text-ink-950' : 'bg-white/5 text-slate-300'}`}>{m.icon}</div>
                    <div className="font-bold text-white">{m.title}</div>
                    <div className="mt-1 text-xs leading-relaxed text-slate-400">{m.desc}</div>
                  </button>
                );
              })}
            </div>

            {/* הגדרות לפי מצב */}
            <div className="mt-6 grid gap-5 sm:grid-cols-2">
              {settings.mode === 'driving' && (
                <>
                  <div className="sm:col-span-2">
                    <Label>מסלול</Label>
                    <Segmented
                      value={career.isRouteOpen(settings.route) ? settings.route : 'neighborhood'}
                      options={options(LABELS.route).map((o) => {
                        const area = AREAS.find((a) => a.route === o.value && a.unlockLevel > 0 && !career.isRouteOpen(o.value));
                        return area ? { ...o, label: `🔒 ${o.label}`, disabled: true, hint: `נפתח בקריירה בשלב ${area.unlockLevel + 1}` } : o;
                      })}
                      onChange={(route) => setSettings({ route })}
                    />
                    {!career.isRouteOpen('mountain') && <p className="mt-1.5 text-xs text-slate-500">אזורים חדשים נפתחים כשמתקדמים בקריירה.</p>}
                  </div>
                  <div>
                    <Label>תנועה</Label>
                    <Segmented size="sm" value={settings.traffic} options={options(LABELS.traffic)} onChange={(traffic) => setSettings({ traffic })} />
                  </div>
                  <div>
                    <Label>אירועי דרך</Label>
                    <Segmented
                      size="sm"
                      value={settings.events ?? 'auto'}
                      options={[
                        { value: 'auto', label: 'מופעלים' },
                        { value: 'off', label: 'כבויים' },
                      ]}
                      onChange={(events) => setSettings({ events })}
                    />
                    <p className="mt-1.5 text-xs text-slate-500">תקלות ומכשולים מדי פעם — ובכפתור ⚡ בכל רגע.</p>
                  </div>
                </>
              )}
              <div className="sm:col-span-2">
                <Label>גרפיקה</Label>
                <Segmented
                  size="sm"
                  value={settings.graphics ?? 'auto'}
                  options={[
                    { value: 'auto', label: 'אוטומטי' },
                    { value: 'high', label: 'גבוהה' },
                    { value: 'medium', label: 'בינונית' },
                    { value: 'low', label: 'נמוכה' },
                  ]}
                  onChange={(graphics) => setSettings({ graphics })}
                />
                <p className="mt-1.5 text-xs text-slate-500">גבוהה: צללים רכים, הצללה סביבתית והשתקפויות מלאות. אוטומטי יורד רמה אם המחשב לא עומד בקצב.</p>
              </div>
              {settings.mode === 'parking' && (
                <div className="sm:col-span-2">
                  <Label>סוג חניה</Label>
                  <Segmented value={settings.parking} options={options(LABELS.parking)} onChange={(parking) => setSettings({ parking })} />
                </div>
              )}
              {settings.mode === 'arena' && (
                <div className="sm:col-span-2">
                  <Label>תרגיל</Label>
                  <Segmented value={settings.drill} options={options(LABELS.drill)} onChange={(drill) => setSettings({ drill })} />
                  <p className="mt-2 text-sm text-slate-400">{DRILL_INFO[settings.drill].introHe}</p>
                </div>
              )}
              <div className="sm:col-span-2">
                <Label>מזג אוויר ושעה</Label>
                <Segmented size="sm" value={settings.weather} options={options(LABELS.weather)} onChange={(weather) => setSettings({ weather })} />
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-white/5 pt-5">
              <button className="btn btn-primary px-7 text-base" onClick={onFreeDrive}>
                <Play size={18} fill="currentColor" /> התחל לנהוג
              </button>
              <button className="btn btn-ghost" onClick={onGarage}>
                <Warehouse size={18} /> מוסך
              </button>
              <div className="flex items-center gap-2 text-sm text-slate-400">
                <span className="h-3 w-3 rounded-full border border-white/30" style={{ background: `#${CAR_COLORS[settings.color].hex.toString(16).padStart(6, '0')}` }} />
                {vehicle.nameHe}
              </div>
            </div>
          </section>

        </div>

        <footer className="mt-8 grid gap-3 text-xs text-slate-500 sm:grid-cols-3">
          <Key k="↑ ↓ ← →" v="גז, בלם והגה (או W A S D)" />
          <Key k="Q / E" v="איתות שמאלה / ימינה" />
          <Key k="X" v="אורות מצוקה (4 מהבהבים)" />
          <Key k="R · C · P" v="הילוך אחורי · מצלמה · השהיה" />
        </footer>
      </div>
    </div>
  );
}



function Key({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-center gap-2 rounded-xl border border-white/5 bg-white/[0.02] px-3 py-2">
      <kbd className="num rounded-md bg-white/10 px-2 py-0.5 text-slate-200">{k}</kbd>
      <span>{v}</span>
    </div>
  );
}
