import { Camera, LogOut, Map as MapIcon, Pause, Play, RotateCcw, Siren, TriangleAlert, Volume2, VolumeX, Zap } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { VoiceInstructor } from '../../audio/VoiceInstructor';
import { ROUTES } from '../../game/world/RoadPath';
import type { GameSettings, SafetyReplay, ShiftReport } from '../../types';
import { useGame } from '../hooks/useGame';
import { AlertBanner, FuelGauge, Radar, RoundaboutBadge, SlopeBadge, SpeedLimitSign, StationBadge, TipBanner, TrafficLightBadge, ViolationsFeed } from '../hud/HudWidgets';
import { ArenaPanel, ParkingPanel } from '../hud/ModePanels';
import { MissionCard, NavMap } from '../hud/NavWidgets';
import { ShiftPanel } from '../hud/ShiftPanel';
import { ShiftReportCard } from '../hud/ShiftReportCard';
import { ExaminerCard } from '../hud/ExaminerCard';
import { EventDebriefCard, EventPanel } from '../hud/EventPanel';
import { EmergencyPanel } from '../hud/EmergencyPanel';
import { TestReportCard } from '../hud/TestReportCard';
import { Speedometer } from '../hud/Speedometer';
import { SafetyReplayView } from '../hud/SafetyReplay';
import { TouchControls } from '../hud/TouchControls';
import { LABELS } from '../labels';

const CAMERA_LABELS: Record<string, string> = { chase: 'מאחורי הרכב', cockpit: 'מושב הנהג', top: 'מבט מלמעלה' };

/** מה מוצג מעל המשחק כרגע */
type Overlay =
  | { kind: 'none' }
  | { kind: 'pause' }
  | { kind: 'safety'; textHe: string; whyHe: string; replay?: SafetyReplay; scenarioHe?: string }
  | { kind: 'result'; passed: boolean; title: string; text: string }
  | { kind: 'report'; report: ShiftReport; final: boolean };

/**
 * DriveScreen — מסך הנהיגה: המשחק התלת-ממדי + כל ה-HUD + חלונות קופצים.
 */
export function DriveScreen({ settings, onExit }: { settings: GameSettings; onExit: (report: ShiftReport | null) => void }) {
  const session = settings.session ?? { kind: 'free' as const };
  const working = session.kind !== 'free';
  const { containerRef, game, snap } = useGame(settings);
  const [overlay, setOverlay] = useState<Overlay>({ kind: 'none' });
  const [cameraToast, setCameraToast] = useState<string | null>(null);
  const [sound, setSound] = useState(settings.sound);
  const [isTouch] = useState(() => matchMedia('(pointer: coarse)').matches);
  const [bigMap, setBigMap] = useState(false);
  const [missionToast, setMissionToast] = useState<{ title: string; points: number; clean: boolean; money?: boolean; xp?: number; notesHe?: string[] } | null>(null);
  // ── קול: הבוחן בטסט, המוקד והניווט ──
  const isTest = session.kind === 'test';
  const voice = useRef<VoiceInstructor | null>(null);
  const [examinerLine, setExaminerLine] = useState<{ text: string; at: number } | null>(null);
  const [now, setNow] = useState(0);
  // (גם בנהיגה חופשית — הניווט הקולי פועל בכל משימה)
  useEffect(() => {
    const v = new VoiceInstructor();
    v.setEnabled(settings.sound);
    voice.current = v;
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => {
      clearInterval(id);
      v.stop();
      voice.current = null;
    };
  }, [settings.sound]);

  // ── כל משפט חדש מוקרא פעם אחת ──
  const lastSpoken = useRef(0);
  useEffect(() => {
    const lines = snap?.voice;
    if (!lines) return;
    const fresh = lines.filter((l) => l.id > lastSpoken.current);
    if (!fresh.length) return;
    lastSpoken.current = fresh[fresh.length - 1].id;
    for (const l of fresh) voice.current?.say(l.textHe, l.urgent);
    // כתוביות: כשאין קול עברי במכשיר או שהקול כבוי — מה שנאמר מוצג כטקסט
    const v = voice.current;
    if (!isTest && (!v || !v.supported || !v.hasHebrewVoice || !sound)) setCaption({ text: fresh[fresh.length - 1].textHe, at: Date.now() });
  }, [snap?.voice]);
  const [caption, setCaption] = useState<{ text: string; at: number } | null>(null);

  // ── הבוחן (בטסט): המשפט האחרון בכרטיס ──
  const lastExaminer = useRef(0);
  useEffect(() => {
    const lines = snap?.examiner;
    if (!lines?.length) return;
    const last = lines[lines.length - 1];
    if (last.id <= lastExaminer.current) return;
    lastExaminer.current = last.id;
    setExaminerLine({ text: last.textHe, at: Date.now() });
  }, [snap?.examiner]);

  // ── האזנה לאירועי המשחק ──
  useEffect(() => {
    if (!game) return;
    const offs = [
      game.events.on('parkingDone', ({ score }) => {
        setTimeout(() => {
          game.setPaused(true);
          setOverlay({ kind: 'result', passed: true, title: 'חניה מושלמת!', text: `+${score} נקודות` });
        }, 900);
      }),
      game.events.on('drillDone', ({ passed, messageHe }) => {
        setTimeout(() => setOverlay({ kind: 'result', passed, title: passed ? 'התרגיל הושלם!' : 'התרגיל נכשל', text: messageHe }), 600);
      }),
      game.events.on('paused', (p) => setOverlay((o) => (p ? (o.kind === 'none' ? { kind: 'pause' } : o) : { kind: 'none' }))),
      game.events.on('safetyStop', ({ textHe, whyHe, replay, scenarioHe }) => {
        setTimeout(() => {
          setOverlay({ kind: 'safety', textHe, whyHe, replay, scenarioHe });
          game.setPaused(true);
        }, 700);
      }),
      game.events.on('cameraChanged', (v) => setCameraToast(CAMERA_LABELS[v] ?? v)),
      game.events.on('missionComplete', ({ titleHe, points, clean, money, xp, notesHe }) => setMissionToast({ title: titleHe, points, clean, money, xp, notesHe })),
      game.events.on('testFinished', () => {
        setTimeout(() => {
          const report = game.shiftReport();
          game.setPaused(true);
          if (report) setOverlay({ kind: 'report', report, final: true });
        }, 1200);
      }),
    ];
    return () => offs.forEach((off) => off());
  }, [game]);

  useEffect(() => {
    if (!missionToast) return;
    const t = setTimeout(() => setMissionToast(null), missionToast.notesHe?.length ? 6500 : 3500);
    return () => clearTimeout(t);
  }, [missionToast]);

  // M = מפה גדולה
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyM' && !e.repeat) setBigMap((b) => !b);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!cameraToast) return;
    const t = setTimeout(() => setCameraToast(null), 1400);
    return () => clearTimeout(t);
  }, [cameraToast]);

  /** יציאה: בקריירה ובטסט קודם מראים את דוח המשמרת */
  const exit = () => {
    const report = game?.shiftReport() ?? null;
    if (!report) return onExit(null);
    game?.setPaused(true);
    setOverlay({ kind: 'report', report, final: session.kind === 'test' });
  };

  const resume = () => {
    setOverlay({ kind: 'none' });
    game?.setPaused(false);
  };
  const restart = () => {
    setOverlay({ kind: 'none' });
    game?.restart();
  };

  const modeTitle =
    settings.mode === 'driving' ? ROUTES[settings.route].nameHe : settings.mode === 'parking' ? `חניה ${LABELS.parking[settings.parking]}` : LABELS.drill[settings.drill];

  return (
    <div className="relative h-full w-full overflow-hidden bg-black">
      <div ref={containerRef} className="absolute inset-0" />

      {snap && (
        <div className="pointer-events-none absolute inset-0">
          {/* ── שורה עליונה ── */}
          <div className="flex items-start justify-between gap-3 p-3 sm:p-4">
            {snap.shift ? (
              <ShiftPanel shift={snap.shift} weatherHe={LABELS.weather[settings.weather]} />
            ) : (
              <div className="glass pointer-events-auto rounded-2xl px-4 py-2.5">
                <div className="text-xs text-slate-400">{modeTitle} · {LABELS.weather[settings.weather]}</div>
                <div className="flex items-baseline gap-2">
                  <span className="num text-2xl font-bold text-white">{snap.score}</span>
                  <span className="text-xs text-slate-400">נקודות</span>
                  <span className="num mr-2 text-xs text-slate-500">{snap.distanceKm.toFixed(2)} ק״מ</span>
                </div>
              </div>
            )}

            <div className="hidden flex-1 justify-center pt-1 md:flex">
              <TipBanner text={isTest && snap.tip?.startsWith('🧑‍✈️') ? null : snap.tip} />
            </div>

            <div className="pointer-events-auto flex gap-2">
              {snap.map && (
                <IconBtn title="מפה (M)" active={bigMap} tone="sky" onClick={() => setBigMap(!bigMap)}>
                  <MapIcon size={18} />
                </IconBtn>
              )}
              {snap.emergency && snap.emergency.role !== 'private' && (
                <IconBtn title="סירנה ואורות (V)" active={snap.emergency.siren} onClick={() => game?.toggleSiren()}>
                  <Siren size={18} />
                </IconBtn>
              )}
              {snap.eventsOn && (
                <IconBtn title="אירוע דרך (תקלה / מכשול) — לתרגול" active={!!snap.event} tone="rose" onClick={() => game?.requestEvent()}>
                  <Zap size={18} />
                </IconBtn>
              )}
              <IconBtn title="אורות מצוקה (X)" active={snap.hazard} onClick={() => game?.toggleHazard()}>
                <TriangleAlert size={18} />
              </IconBtn>
              <IconBtn title="מצלמה (C)" onClick={() => game?.cycleCamera()}>
                <Camera size={18} />
              </IconBtn>
              <IconBtn
                title="צליל"
                onClick={() => {
                  setSound(!sound);
                  game?.setSoundEnabled(!sound);
                  voice.current?.setEnabled(!sound);
                }}
              >
                {sound ? <Volume2 size={18} /> : <VolumeX size={18} />}
              </IconBtn>
              <IconBtn title="השהיה (P)" onClick={() => game?.setPaused(!game.isPaused)}>
                <Pause size={18} />
              </IconBtn>
              {working ? (
                <button className="glass flex h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-amber-200 hover:text-white" onClick={exit}>
                  <LogOut size={16} /> {session.kind === 'test' ? 'עצור טסט' : 'סיים משמרת'}
                </button>
              ) : (
                <IconBtn title="יציאה" onClick={exit}>
                  <LogOut size={18} />
                </IconBtn>
              )}
            </div>
          </div>

          <div className="flex justify-center px-3 md:hidden">
            <TipBanner text={isTest && snap.tip?.startsWith('🧑‍✈️') ? null : snap.tip} />
          </div>

          {caption && now - caption.at < 5000 && caption.text !== snap.tip && (
            <div className="pointer-events-none absolute inset-x-0 bottom-32 z-10 flex justify-center px-4">
              <div className="max-w-xl rounded-lg bg-black/70 px-4 py-1.5 text-center text-sm text-white" role="status" aria-live="polite">
                🔈 {caption.text}
              </div>
            </div>
          )}


          {/* ── צד ימין (תחילת השורה ב-RTL): מידע על הדרך ── */}
          <div className="absolute right-3 top-24 flex flex-col items-start gap-2 sm:right-4">
            <div className="flex items-center gap-2">
              <SpeedLimitSign kmh={snap.speedLimitKmh} />
              <SlopeBadge percent={snap.slopePercent} />
            </div>
            {snap.streetHe && <StreetChip name={snap.streetHe.name} oneWay={snap.streetHe.oneWay} />}
            {snap.lightAhead && <TrafficLightBadge light={snap.lightAhead} />}
            {snap.roundaboutAhead && <RoundaboutBadge distanceM={snap.roundaboutAhead.distanceM} />}
            {snap.stationAheadM !== null && <StationBadge distanceM={snap.stationAheadM} />}
            {snap.parking && <ParkingPanel status={snap.parking} />}
            {snap.arena && <ArenaPanel status={snap.arena} />}
            {snap.emergency && !isTouch && <EmergencyPanel status={snap.emergency} />}
            {snap.event && <EventPanel status={snap.event} />}
          </div>

          {/* ── צד שמאל: משימה וניווט, ומתחת עבירות ── */}
          <div className="absolute left-3 top-24 flex flex-col gap-2 sm:left-4">
            {isTest ? (
              <ExaminerCard
                line={examinerLine?.text ?? null}
                speaking={!!examinerLine && now - examinerLine.at < 3500}
                voice={!voice.current?.supported ? 'unsupported' : sound ? 'on' : 'off'}
                legsDone={snap.shift?.legsDone ?? 0}
                legsTotal={snap.shift?.legsTotal ?? 3}
              />
            ) : (
              snap.mission && <MissionCard mission={snap.mission} />
            )}
            <ViolationsFeed violations={snap.violations} money={session.kind === 'career' ? 'fine' : session.kind === 'test' ? 'test' : false} />
          </div>

          {/* ── התראת חירום: מעל מד המהירות ── */}
          <div className={`absolute inset-x-0 flex justify-center px-3 ${isTouch ? 'bottom-[21rem]' : 'bottom-60'}`}>
            <AlertBanner text={snap.alert} />
          </div>

          {/* ── תחתית: מד מהירות ומכ"ם ── */}
          <div className={`absolute inset-x-0 flex items-end justify-center gap-4 ${isTouch ? 'bottom-36' : 'bottom-4'}`}>
            {snap.fuelPercent !== null && <FuelGauge percent={snap.fuelPercent} refueling={snap.refueling} />}
            <Speedometer snap={snap} />
            {snap.map && !isTouch ? (
              <NavMap data={snap.map} size={164} headingUp onClick={() => setBigMap(true)} />
            ) : (
              snap.radar.length > 0 && !isTouch && <Radar points={snap.radar} />
            )}
          </div>

          {/* ── מפה גדולה ── */}
          {bigMap && snap.map && (
            <div className="pointer-events-auto absolute inset-0 z-10 flex items-center justify-center bg-black/40" onClick={() => setBigMap(false)}>
              <div className="flex flex-col items-center gap-2">
                <NavMap data={snap.map} size={Math.min(560, Math.round(Math.min(window.innerWidth, window.innerHeight) * 0.78))} headingUp={false} range={320} />
                <div className="glass rounded-xl px-3 py-1.5 text-xs text-slate-300">הצפון למעלה · לחץ או M לסגירה · הקו התכלת = המסלול · 📍 = היעד</div>
              </div>
            </div>
          )}

          <EventDebriefCard debrief={snap.eventDebrief} />

          {missionToast && (
            <div className="absolute inset-x-0 top-[38%] flex justify-center">
              <div className="animate-pop rounded-2xl border border-emerald-400/50 bg-emerald-950/85 px-6 py-3 text-center shadow-xl backdrop-blur">
                <div className="font-display text-xl font-bold text-emerald-200">🏁 {missionToast.title}</div>
                <div className="num mt-1 text-sm text-emerald-100">
                  {missionToast.money
                    ? missionToast.points > 0 && `+₪${missionToast.points}${missionToast.xp ? ` · +${missionToast.xp} ניסיון` : ''}${missionToast.clean ? ' · בלי עבירות ⭐⭐⭐' : ''}`
                    : `+${missionToast.points} נקודות${missionToast.clean ? ' · כולל בונוס נסיעה נקייה ✨' : ''}`}
                </div>
                {!!missionToast.notesHe?.length && (
                  <ul className="mt-2 space-y-0.5 text-right text-xs">
                    {shortNotes(missionToast.notesHe).shown.map((n, k) => (
                      <li key={`${k}-${n}`} className={n.startsWith('✗') ? 'text-rose-200' : 'text-emerald-100/90'}>
                        {n}
                      </li>
                    ))}
                    {shortNotes(missionToast.notesHe).more > 0 && <li className="text-emerald-100/60">ועוד {shortNotes(missionToast.notesHe).more} — בדוח המשמרת</li>}
                  </ul>
                )}
              </div>
            </div>
          )}

          {cameraToast && (
            <div className="absolute inset-x-0 top-1/3 flex justify-center">
              <div className="glass animate-pop rounded-xl px-4 py-2 text-sm">📷 {cameraToast}</div>
            </div>
          )}
        </div>
      )}

      {game && isTouch && overlay.kind === 'none' && <TouchControls game={game} />}

      {/* ── חלונות קופצים ── */}
      {overlay.kind !== 'none' && (
        <div className="absolute inset-0 z-20 flex items-center justify-center overflow-y-auto bg-black/55 p-4 backdrop-blur-sm">
          {overlay.kind === 'pause' && (
            <div className="card w-full max-w-sm animate-pop p-6 text-center">
              <h2 className="mb-4 font-display text-2xl font-bold text-white">הפסקה</h2>
              <div className="grid gap-2">
                <button className="btn btn-primary" onClick={resume}>
                  <Play size={18} /> המשך
                </button>
                {!working && (
                  <button className="btn btn-ghost" onClick={restart}>
                    <RotateCcw size={18} /> התחל מחדש
                  </button>
                )}
                <button className="btn btn-ghost" onClick={exit}>
                  <LogOut size={18} /> {working ? (session.kind === 'test' ? 'עצור את הטסט' : 'סיים משמרת') : 'לתפריט הראשי'}
                </button>
              </div>
              <div className="mt-5 grid grid-cols-2 gap-2 text-right text-xs text-slate-400">
                <span>↑/W גז · ↓/S בלם</span>
                <span>←→ / A D הגה</span>
                <span>Q / E איתות</span>
                <span>X מהבהבים</span>
                <span>R הילוך אחורי</span>
                <span>C מצלמה</span>
                <span>H צופר</span>
                <span>M מפה</span>
              </div>
            </div>
          )}


          {overlay.kind === 'safety' && (
            <div className="card max-h-[92vh] w-full max-w-md animate-pop overflow-y-auto p-6 text-center">
              <div className="mb-2 text-5xl">🛑</div>
              <h2 className="font-display text-2xl font-bold text-rose-300">עצירת בטיחות</h2>
              {overlay.scenarioHe && <div className="mt-1 text-xs text-slate-400">{overlay.scenarioHe}</div>}
              <p className="mt-2 font-semibold text-slate-100">{overlay.textHe}</p>
              <WhyLine text={overlay.whyHe} />
              {overlay.replay && <SafetyReplayView replay={overlay.replay} />}
              <p className="mt-3 text-xs text-slate-400">חוזרים כמה שניות אחורה ומנסים שוב.</p>
              <div className="mt-5 grid gap-2">
                <button className="btn btn-primary" onClick={() => game?.safeRewind()}>
                  <RotateCcw size={18} /> חזור לנקודה בטוחה ונסה שוב
                </button>
              </div>
            </div>
          )}

          {overlay.kind === 'report' && overlay.report.test?.evaluation && (
            <TestReportCard ev={overlay.report.test.evaluation} fines={overlay.report.fines} onDone={() => onExit(overlay.report)} />
          )}
          {overlay.kind === 'report' && !overlay.report.test?.evaluation && (
            <ShiftReportCard
              report={overlay.report}
              onDone={() => onExit(overlay.report)}
              onContinue={overlay.final ? undefined : resume}
            />
          )}

          {overlay.kind === 'result' && (
            <div className="card w-full max-w-sm animate-pop p-6 text-center">
              <div className="mb-2 text-5xl">{overlay.passed ? '🏁' : '🚧'}</div>
              <h2 className={`font-display text-2xl font-bold ${overlay.passed ? 'text-emerald-300' : 'text-rose-300'}`}>{overlay.title}</h2>
              <p className="mt-2 text-slate-300">{overlay.text}</p>
              <div className="mt-5 grid gap-2">
                <button className="btn btn-primary" onClick={restart}>
                  <RotateCcw size={18} /> נסה שוב
                </button>
                <button className="btn btn-ghost" onClick={() => onExit(null)}>לתפריט</button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function IconBtn(props: { title: string; onClick: () => void; children: ReactNode; active?: boolean; tone?: 'rose' | 'sky' }) {
  const activeCls = props.tone === 'sky' ? 'border-sky-400/70 text-sky-300' : 'animate-blink border-rose-400/70 text-rose-400';
  return (
    <button
      title={props.title}
      onClick={props.onClick}
      className={`glass flex h-10 w-10 items-center justify-center rounded-xl transition hover:text-white ${props.active ? activeCls : 'text-slate-200'}`}
    >
      {props.children}
    </button>
  );
}

/** שלט שם הרחוב שנוסעים בו (כחול-לבן) + "חד-סטרי" */
function StreetChip({ name, oneWay }: { name: string; oneWay: boolean }) {
  return (
    <div className="flex items-center gap-1.5 rounded-lg border-2 border-white/90 bg-blue-900/90 px-2.5 py-1 text-sm font-bold text-white shadow-lg">
      <span>רח׳ {name}</span>
      {oneWay && <span className="rounded bg-blue-600 px-1.5 text-[11px] font-semibold">⬆ חד-סטרי</span>}
    </div>
  );
}

/**
 * בכרטיס הקצר בסוף משימה: עד 3 שורות — קודם מה לא היה טוב, אחר כך המשוב האישי, ואז מה שהיה טוב.
 * הרשימה המלאה נמצאת בדוח המשמרת. (המשחק צריך להיות מהנה גם בלי לקרוא הסברים ארוכים)
 */
function shortNotes(notes: string[]): { shown: string[]; more: number } {
  const rank = (n: string) => (n.startsWith('✗') ? 0 : n.startsWith('⚠') ? 1 : n.startsWith('💬') ? 2 : n.startsWith('↻') ? 3 : n.startsWith('📘') ? 5 : 4);
  const sorted = [...notes].sort((a, b) => rank(a) - rank(b));
  return { shown: sorted.slice(0, 3), more: Math.max(0, notes.length - 3) };
}

/** הסבר: משפט ראשון מוצג, השאר בלחיצה */
function WhyLine({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const first = text.match(/^[^.!?]+[.!?]?/)?.[0] ?? text;
  const rest = text.slice(first.length).trim();
  return (
    <div className="mt-3 flex gap-2 rounded-lg bg-cyan-500/5 px-3 py-2 text-right text-sm text-slate-200">
      <span className="shrink-0">💡</span>
      <span>
        {first}
        {rest && (open ? <> {rest}</> : <button className="ms-1 text-xs text-cyan-300 underline" onClick={() => setOpen(true)}>למה?</button>)}
      </span>
    </div>
  );
}
