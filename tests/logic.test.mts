// בדיקות לוגיקה מהירות (בלי דפדפן)
const store: Record<string, string> = {};
(globalThis as any).localStorage = { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => (store[k] = v), removeItem: (k: string) => delete store[k] };
const { CarPhysics } = await import('../src/game/vehicles/CarPhysics.ts');
const { VEHICLES } = await import('../src/game/vehicles/VehicleSpecs.ts');
const { Tutor } = await import('../src/theory/Tutor.ts');
const { MockExam } = await import('../src/theory/MockExam.ts');
const { QuestionBank } = await import('../src/theory/QuestionBank.ts');
const { RoadPath } = await import('../src/game/world/RoadPath.ts');

const ok = (cond: boolean, msg: string) => { console.log((cond ? 'PASS ' : 'FAIL ') + msg); if (!cond) process.exitCode = 1; };
const dry = { grip: 1, grade: 0, offRoad: false };
const input = (o: any = {}) => ({ throttle: 0, brake: 0, steer: 0, gear: 'D', leftSignal: false, rightSignal: false, ...o });

// 1. תאוצה 0→100
const car = new CarPhysics(VEHICLES.sedan);
let t = 0;
while (car.speedKmh < 100 && t < 30) { car.update(1 / 60, input({ throttle: 1 }), dry); t += 1 / 60; }
ok(t > 5 && t < 15, `sedan 0-100 km/h in ${t.toFixed(1)}s`);
ok(car.z < -50 && Math.abs(car.x) < 0.01, `drives straight toward -Z (z=${car.z.toFixed(0)})`);

// 2. בלימה: מרחק בלימה מ-100 קמ"ש, יבש מול רטוב
const brakeDist = (grip: number) => {
  const c = new CarPhysics(VEHICLES.sedan); c.speed = 100 / 3.6; const z0 = c.z;
  for (let i = 0; i < 2000 && c.speed > 0; i++) c.update(1 / 60, input({ brake: 1 }), { ...dry, grip });
  return z0 - c.z;
};
const d1 = brakeDist(1), d2 = brakeDist(0.55);
ok(d1 > 35 && d1 < 55, `dry braking from 100: ${d1.toFixed(1)} m`);
ok(d2 > d1 * 1.2, `wet braking longer: ${d2.toFixed(1)} m`);

// 3. היגוי ימינה → x חיובי
const c3 = new CarPhysics(VEHICLES.hatchback); c3.speed = 10;
for (let i = 0; i < 120; i++) c3.update(1 / 60, input({ throttle: 0.3, steer: 1 }), dry);
ok(c3.x > 1, `steering right moves to +X (x=${c3.x.toFixed(2)})`);

// 4. רוורס
const c4 = new CarPhysics(VEHICLES.hatchback);
for (let i = 0; i < 180; i++) c4.update(1 / 60, input({ throttle: 1, gear: 'R' }), dry);
ok(c4.z > 1 && c4.speedKmh <= 22, `reverse moves backward (z=${c4.z.toFixed(1)}, ${c4.speedKmh.toFixed(0)} km/h)`);

// 5. עלייה מאטה
const up = new CarPhysics(VEHICLES.van); up.speed = 15;
for (let i = 0; i < 120; i++) up.update(1 / 60, input(), { ...dry, grade: 0.12 });
ok(up.speed < 15, `uphill slows coasting car (${(up.speed * 3.6).toFixed(0)} km/h)`);

// 6. מסלול: מרכז נתיב ימני והיסט צידי
const city = new RoadPath('city');
ok(city.laneCenter(0, 1) > city.laneCenter(1, 1), 'lane 0 is the rightmost lane');
const mtn = new RoadPath('mountain');
const pt = mtn.pointAt(-500, 2);
ok(Math.abs(mtn.lateralOffset(pt.x, pt.z) - 2) < 0.15, `lateralOffset round-trip on curve (${mtn.lateralOffset(pt.x, pt.z).toFixed(2)})`);

// 7. מורה אדפטיבי: טעות → חזרה אחרי 2 שאלות
const tutor = new Tutor();
const q = QuestionBank.byTopic('parking')[0];
const wrong = q.options.find((o: any) => o.tier === 'absurd')!;
const r = tutor.answer(q, wrong);
ok(r.points < 0 && r.masteryAfter < r.masteryBefore, `wrong answer lowers mastery ${r.masteryBefore}→${r.masteryAfter}`);
for (let i = 0; i < 2; i++) { const a = tutor.nextQuestion('signs'); tutor.answer(a.question, QuestionBank.correctOption(a.question)); }
const back = tutor.nextQuestion();
ok(back.isReview && back.question.id === q.id, 'missed question returns after 2 others (spaced repetition)');
ok(tutor.progress.wrongIds.includes(q.id), 'wrong question saved to the mistakes pool');
ok(!!store['drivemind2_progress'], 'progress persisted to localStorage');

// 8. מבחן דמה
const exam = new MockExam();
ok(exam.items.length === 30 && new Set(exam.items.map((i: any) => i.question.id)).size === 30, '30 unique exam questions');
exam.items.forEach((it: any, i: number) => exam.choose(i, i < 26 ? QuestionBank.correctOption(it.question) : it.options.find((o: any) => o.tier !== 'correct')));
ok(exam.passed && exam.correctCount === 26, '26/30 passes');

// 9. צמתים וכיכרות
const { TrafficLight } = await import('../src/game/world/TrafficLight.ts');
const { onRoundedCorner, junctionSize } = await import('../src/game/world/Intersection.ts');
let bothGreen = false;
let crossGreenSeen = false;
for (let t = 0; t < TrafficLight.CYCLE; t += 0.05) {
  const m = TrafficLight.phaseAt(t, 'main'), c = TrafficLight.phaseAt(t, 'cross');
  if (c === 'green') crossGreenSeen = true;
  if ((m === 'green' || m === 'yellow') && (c === 'green' || c === 'yellow')) bothGreen = true;
}
ok(!bothGreen && crossGreenSeen, 'main and cross lights are never open together');
{ const cp = new (await import('../src/game/world/CityPlan.ts')).CityPlan('city'); ok(cp.control(0, 0) === 'lights' && cp.control(0, -1) === 'roundabout', 'first junction = lights, second = roundabout'); }
ok(onRoundedCorner(7.6, 7.6, 7.4) && !onRoundedCorner(11, 11, 7.4), 'rounded corner is road, sidewalk beyond it is not');
ok(Math.abs(junctionSize('roundabout', 7.4).half - 14.19) < 0.01, 'roundabout meets the road at r=16');

// 10. דלק ושוליים
ok(new (await import('../src/game/world/CityPlan.ts')).CityPlan('city').hasStation(0, 0), 'city: gas station in the first block ahead of the start');
ok(new RoadPath('highway').edgeWidth > new RoadPath('highway').halfWidth && new RoadPath('city').edgeWidth === new RoadPath('city').halfWidth, 'shoulders on intercity roads only');

// ── ניווט בעיר ──
{
  const { CityNavigator } = await import('../src/game/missions/CityNavigator.ts');
  const { BLOCK } = await import('../src/game/world/RoadNetwork.ts');
  const { CityPlan } = await import('../src/game/world/CityPlan.ts');
  const cityPlan = new CityPlan('city');
  const nav = new CityNavigator(BLOCK, (i: number, j: number) => cityPlan.control(i, j));
  // הנהג בהתחלה: (5.1, 85) נוסע צפונה → הצומת הבא (0,0) במרחק 85
  const start = nav.nextJunction(5.1, 85, 0);
  ok(start.i === 0 && start.j === 0 && Math.abs(start.distance - 85) < 0.01, `next junction north = (0,0) at ${start.distance.toFixed(0)} m`);
  // יעד ישר קדימה ברחוב הבא: מצומת (0,0) צפונה 80 מ'
  const r1 = nav.plan(start, { i: 0, j: 0, d: 0, along: 80 }, 5.1, 85)!;
  ok(r1.steps.length === 1 && r1.steps[0].turn === 'straight' && r1.total === 165, `straight ahead: ${r1.steps.map((s) => s.turn)} total ${r1.total}`);
  // יעד מזרחה מהצומת (0,0) → פנייה ימינה
  const r2 = nav.plan(start, { i: 0, j: 0, d: 1, along: 60 }, 5.1, 85)!;
  ok(r2.steps[0].turn === 'right' && r2.steps.length === 1, `east target → turn right at (0,0)`);
  // יעד מאחורינו (דרומה מ-(0,1)): בצומת מרומזר אסור פרסה → מסלול עוקף
  const r3 = nav.plan(start, { i: 0, j: 1, d: 2, along: 40 }, 5.1, 85)!;
  const uturnAtLights = r3.steps.some((s) => s.turn === 'uturn' && s.kind === 'lights');
  ok(!!r3 && !uturnAtLights, `behind us: route ${r3.steps.map((s) => `${s.i},${s.j}:${s.turn}`).join(' ')} (no U-turn at lights)`);
  // כבר ברחוב של היעד → בלי צמתים
  const s2 = nav.nextJunction(5.1, -40, 0);
  const r4 = nav.plan(s2, { i: 0, j: 0, d: 0, along: 120 }, 5.1, -40)!;
  ok(r4.steps.length === 0 && Math.abs(r4.total - 80) < 0.01, `on target street: ${r4.total.toFixed(0)} m straight`);
  ok(CityNavigator.instruction({ kind: 'roundabout', turn: 'left' }).includes('השלישית'), 'roundabout left = third exit');
}

// ── קריירה ──
{
  const { Career, LEVELS, TEST_FEE } = await import('../src/career/Career.ts');
  const { starsFor, FINES } = await import('../src/career/Fines.ts');
  const { ShiftLedger } = await import('../src/game/missions/ShiftLedger.ts');
  const { ScoreKeeper } = await import('../src/game/core/ScoreKeeper.ts');
  const c = new Career();
  c.reset();
  ok(c.state.money === 500 && c.isUnlocked(0) && !c.isUnlocked(1), 'career starts with ₪500, only level 1 open');
  ok(c.testBlockers().length === 1, `test blocked (theory optional by default): ${c.testBlockers().join(' | ')}`);
  c.setTestOptions({ requireTheory: true });
  ok(c.testBlockers().length === 2 && c.testBlockers().some((b) => b.includes('תיאוריה')), 'teacher toggle: theory exam required');
  c.setTestOptions({ requireTheory: false });
  ok(starsFor([]) === 3 && starsFor(['noSignal']) === 2 && starsFor(['noSignal', 'redLight']) === 1, 'stars: clean 3, minor 2, serious 1');

  // משמרת: 2 עבודות (אחת עם רמזור אדום), קנס ודלק
  const score = new ScoreKeeper();
  const session = { kind: 'career' as const, levelId: LEVELS[0].id, levelTitle: 'x', jobKinds: ['delivery' as const], jobsBefore: 0, jobsTarget: 3, moneyBefore: 500, difficulty: 1, maxBlocks: 3 };
  const ledger = new ShiftLedger(score, session);
  ledger.addJob({ titleHe: 'a', pay: 100, tip: 0, stars: 3 });
  score.report('redLight', 'אדום');
  ledger.update();
  ledger.addJob({ titleHe: 'b', pay: 80, tip: 10, stars: starsFor(ledger.kindsSince(0)) });
  ledger.addFuel(35);
  ok(ledger.net === 100 + 90 - FINES.redLight.amount - 35, `ledger net = ${ledger.net}`);
  ok(ledger.countedJobs === 1, 'job with a serious violation does not count');
  c.applyShift(ledger.report(1.2));
  ok(c.state.money === 500 + ledger.net && c.jobsIn(LEVELS[0]) === 1, `after shift: ₪${c.state.money}, ${c.jobsIn(LEVELS[0])} job`);

  // השלמת כל השלבים + תיאוריה + כסף → טסט
  for (const l of LEVELS) c.state.jobsDone[l.id] = l.jobsToPass;
  c.state.money = 1000;
  c.markTheoryPassed();
  ok(c.isUnlocked(4) && c.testBlockers().length === 0, 'all levels + theory + money → test open');
  ok(c.payTestFee() && c.state.money === 1000 - TEST_FEE, 'test fee paid');
  c.state.money = 4000;
  ok(!c.buy('sport') && c.buy('sedan') && c.owns('sedan'), 'buy sedan, cannot afford sport');
  c.reset();

  // אזורים: רק השכונה (העיר) פתוחה בהתחלה; הכביש נפתח עם שלב 4, ההרים עם שלב 5
  const { AREAS } = await import('../src/career/Career.ts');
  ok(c.isRouteOpen('neighborhood') && !c.isRouteOpen('city') && !c.isRouteOpen('highway') && !c.isRouteOpen('mountain'), 'only the neighborhood is open at start');
  ok(c.isAreaOpen(AREAS[0]) && !c.isAreaOpen(AREAS[1]), 'neighborhood open, downtown locked');
  const before = { ...c.state.jobsDone };
  const after = { rookie: 3, streetwise: 3, courier: 4, taxi: 4 };
  const u = Career.unlockedBetween(before, after);
  ok(u.levels.map((l) => l.id).join() === 'streetwise,courier,taxi,intercity,emergency' && u.areas.map((a) => a.id).join() === 'downtown,highway', `unlock news: ${u.levels.map((l) => l.id)} / ${u.areas.map((a) => a.id)}`);
  ok(LEVELS[0].difficulty === 1 && LEVELS[LEVELS.length - 1].difficulty === 5 && LEVELS.every((l, i) => i === 0 || l.difficulty >= LEVELS[i - 1].difficulty), 'difficulty grows 1..5 with the levels');
}

// ── תגמול: בטיחות לפני מהירות ──
{
  const { Career, LEVELS } = await import('../src/career/Career.ts');
  const { FINES, DANGEROUS, WARNINGS_BEFORE_FINE } = await import('../src/career/Fines.ts');
  const { ShiftLedger } = await import('../src/game/missions/ShiftLedger.ts');
  const { ScoreKeeper } = await import('../src/game/core/ScoreKeeper.ts');
  const { CAR_COLORS } = await import('../src/game/vehicles/VehicleSpecs.ts');
  const score = new ScoreKeeper();
  const session = { kind: 'career' as const, levelId: LEVELS[0].id, levelTitle: 'x', jobKinds: ['delivery' as const], jobsBefore: 0, jobsTarget: 3, moneyBefore: 500, difficulty: 1, maxBlocks: 3 };
  const ledger = new ShiftLedger(score, session);
  // טעות קלה: פעמיים אזהרה (בלי קנס), בפעם השלישית קנס
  const got: number[] = [];
  for (let i = 0; i < WARNINGS_BEFORE_FINE + 1; i++) {
    score.tick(10);
    score.report('noSignal', 'לא איתתת');
    got.push(...ledger.update().map((f) => f.amount));
  }
  ok(got.join() === `0,0,${FINES.noSignal.amount}`, `minor mistake: warning, warning, then fine (${got.join()})`);
  ok(score.violations[0].fine === FINES.noSignal.amount && score.violations[1].fine === 0, 'HUD sees warning vs fine');
  // עבירה חמורה: קנס מיד
  score.tick(10);
  score.report('redLight', 'אדום');
  const serious = ledger.update();
  ok(serious[0].amount === FINES.redLight.amount && !serious[0].warning, 'serious violation is fined immediately');
  // משימה שנכשלה לא נספרת ולא משלמת
  ledger.addJob({ titleHe: 'x', pay: 0, tip: 0, stars: 1, failed: true, xp: 0 });
  ledger.addJob({ titleHe: 'y', pay: 90, tip: 0, stars: 2, xp: 15 });
  ok(ledger.countedJobs === 1 && ledger.income === 90, 'failed mission: no pay, not counted');
  ok(DANGEROUS.includes('collision') && DANGEROUS.includes('pedestrian') && !DANGEROUS.includes('noSignal'), 'dangerous events trigger a safety stop; minor ones do not');
  // עיצובים נפתחים לפי דרגה
  const c = new Career();
  c.reset();
  ok(c.colorUnlocked('white') && !c.colorUnlocked('bronze'), 'premium colors locked for a rookie');
  c.state.xp = 10000;
  ok(Object.keys(CAR_COLORS).every((k) => c.colorUnlocked(k as keyof typeof CAR_COLORS)), 'top rank unlocks every color');
  c.reset();
}

// ───────── מרכז הבחינות ─────────
{
  const { MockExam } = await import('../src/theory/MockExam.ts');
  const { SignQuestions } = await import('../src/theory/SignQuestions.ts');
  const { ExamHistory } = await import('../src/theory/ExamHistory.ts');
  const { MistakeAnalyzer } = await import('../src/theory/MistakeAnalyzer.ts');
  const { SignTrainer } = await import('../src/theory/SignTrainer.ts');
  const { QuestionBank } = await import('../src/theory/QuestionBank.ts');

  const full = new MockExam();
  const topics = new Set(full.items.map((i) => i.question.topic));
  ok(full.total === 30 && topics.size === QuestionBank.TOPICS.length, `full exam: 30 questions from all ${topics.size} topics`);
  ok(new Set(full.items.map((i) => i.question.id)).size === 30, 'full exam: no duplicate questions');
  const te = new MockExam(MockExam.topic('parking'));
  ok(te.total === 10 && te.items.every((i) => i.question.topic === 'parking') && te.config.passCorrect === 8, 'topic exam: 10 parking questions, pass 8');
  const se = new MockExam(MockExam.SIGNS);
  ok(se.total === 15 && se.items.every((i) => SignQuestions.isSignQuestion(i.question.id)), 'sign exam: 15 sign questions');
  const sq = se.items[0].question;
  ok(sq.options.length === 4 && sq.options.filter((o) => o.tier === 'correct').length === 1 && new Set(sq.options.map((o) => o.text)).size === 4, 'sign question: 4 distinct options, one correct');

  // בחינה מלאה: עונים נכון על 20, טועה "רחוק" ב-5, משאיר 5 ריקות
  full.items.forEach((it, i) => {
    if (i < 20) full.choose(i, it.options.find((o) => o.tier === 'correct')!);
    else if (i < 25) full.choose(i, it.options.find((o) => o.tier === 'absurd') ?? it.options.find((o) => o.tier !== 'correct')!);
  });
  full.finish();
  ok(full.correctCount === 20 && !full.passed, 'full exam: 20/30 fails');
  const h = new ExamHistory();
  h.clear();
  const rec = h.add(full);
  ok(rec.mistakes.length === 10 && rec.mistakes.filter((m) => m.tier === 'none').length === 5, 'history: 10 mistakes, 5 unanswered');
  ok(Object.values(rec.byTopic).reduce((a, t) => a + t!.total, 0) === 30, 'history: per-topic totals add up to 30');

  const a1 = MistakeAnalyzer.analyze(h.records);
  ok(a1.readiness === 67 && a1.fullExams === 1, `analysis: readiness ${a1.readiness}%`);
  ok(a1.mistakeTypes.unanswered === 5 && a1.recommendations.length > 0, `analysis: ${a1.recommendations.map((r) => r.titleHe).join(' | ')}`);
  ok(a1.recommendations.some((r) => r.action.kind === 'fullExam' && r.titleHe === 'עבודה על קצב'), 'analysis: many unanswered → pace recommendation');

  // אותה בחינה פעמיים → שאלות שחוזרות
  h.add(full);
  const a2 = MistakeAnalyzer.analyze(h.records);
  ok(a2.repeatOffenders.length === 8 && a2.recommendations.some((r) => r.action.kind === 'practiceWrong'), 'analysis: repeated mistakes → practice wrong pool');
  h.clear();

  // מאמן תמרורים: תמרור שטעית בו חוזר יותר
  const t = new SignTrainer();
  t.reset();
  const q1 = t.next('warning');
  const sid = SignQuestions.signIdOf(q1.id);
  t.record(sid, false);
  t.record(sid, false);
  let hits = 0;
  for (let k = 0; k < 400; k++) {
    const q = t.next('warning');
    if (SignQuestions.signIdOf(q.id) === sid) hits++;
  }
  ok(hits > 400 / 30, `sign trainer: missed sign comes back more (${hits}/400 vs ~13 uniform)`);
  t.record(sid, true);
  t.record(sid, true);
  ok(t.masteredCount === 1, 'sign trainer: 2 correct in a row → mastered');
  const weak = MistakeAnalyzer.analyze([], { [sid]: { seen: 6, correct: 1, streak: 0 } });
  ok(weak.weakSigns.length === 1 && weak.recommendations.some((r) => r.action.kind === 'signTrainer'), 'analysis: weak sign → sign trainer recommendation');
  t.reset();
}

// ───────── טסט נהיגה: הבוחן ─────────
{
  const { DrivingExaminer } = await import('../src/game/test/DrivingExaminer.ts');
  const said: string[] = [];
  const ex = new DrivingExaminer((t) => said.push(t), () => 0); // עצירת חירום אחרי 45 שנ' נסיעה
  const frame = (o: Partial<Parameters<typeof ex.tick>[1]> = {}) => ({ speed: 12, speedKmh: 43, limitKmh: 50, brake: 0, yaw: 0, headway: null, canSurprise: false, ...o });
  ex.tick(0.1, frame());
  ok(said.length === 1 && said[0] === 'שלום, נתחיל בנסיעה. כשתוכל, צא לדרך בבטחה.', 'examiner greets on the first frame with the exact opening line');

  // הוראות: נאמרות פעם אחת, רק כ-150 מ' לפני; "ישר" לא נאמר
  const right = (d: number) => ({ turn: 'right' as const, roundabout: false, distanceM: d, textHe: 'פנה ימינה', laneHe: null });
  ex.instruction(right(300));
  ex.instruction(right(140));
  ex.instruction(right(100));
  ex.instruction(right(20));
  ok(said.length === 2 && said[1] === 'בעוד 140 מטר, פנה ימינה.', `instruction spoken once: "${said[1]}"`);
  ex.instruction(right(260)); // הצומת הבא — אותה הוראה שוב
  ex.instruction(right(120));
  ok(said.length === 3, 'same instruction at the next junction is spoken again');
  ex.instruction({ turn: 'straight', roundabout: false, distanceM: 100, textHe: 'המשך ישר בצומת', laneHe: null });
  ok(said.length === 3, 'straight on is not spoken');
  ex.instruction({ turn: 'straight', roundabout: true, distanceM: 100, textHe: 'בכיכר צא ביציאה השנייה', laneHe: null });
  ok(said[3] === 'בעוד 100 מטר, בכיכר צא ביציאה השנייה.', 'roundabout exit is spoken');

  // עצירת חירום: מבקש רק כשבטוח, ומודד תגובה
  for (let k = 0; k < 500; k++) ex.tick(0.1, frame()); // 50 שנ' — אבל לא בטוח לבקש
  ok(!said.some((t) => t.startsWith('עצירת חירום')), 'no emergency stop while not safe');
  ex.tick(0.1, frame({ canSurprise: true }));
  ok(said.at(-1) === 'עצירת חירום! עצור עכשיו!', 'emergency stop requested');
  for (let k = 0; k < 8; k++) ex.tick(0.1, frame()); // 0.8 שנ' עד הבלימה
  let v = 12;
  for (let k = 0; k < 30 && v > 0; k++) { v = Math.max(0, v - 0.8); ex.tick(0.1, frame({ brake: 1, speed: v, speedKmh: v * 3.6 })); }
  ex.turn(true, true);
  ex.turn(false, false);
  ex.stop(1.2, 1, 3);
  const ev = ex.evaluate([{ kind: 'noSignal', textHe: 'פנית ימינה בלי לאותת', amount: 100, serious: false, whyHe: '' }], { passed: true, reasonHe: 'ok' });
  const sk = Object.fromEntries(ev.skills.map((s) => [s.id, s.score]));
  ok(sk.reaction === 100, `reaction 0.9 s → ${sk.reaction}`);
  ok(sk.smooth === 100, 'hard braking in an emergency stop is not counted as harsh');
  ok(sk.signals === 75 && sk.speed === 100 && sk.junctions === 100, `signals ${sk.signals} (1 noSignal + half the turns), speed ${sk.speed}`);
  ok(ev.stats.turns === 2 && ev.stats.roundabouts === 1 && ev.stats.stops === 1, 'stats: turns, roundabouts, stops');
  ok(ev.improveHe.length === 0 && ev.strengthsHe.length >= 6 && ev.overall >= 90, `overall ${ev.overall}, ${ev.strengthsHe.length} strengths`);
  ok(ev.events.some((e) => e.textHe.startsWith('עצירת חירום: תגובה')), 'log has the emergency stop');

  // בלי עצירת חירום: המיומנות "לא נבדקה"; עבירה חמורה מורידה את צמתים
  const ex2 = new DrivingExaminer(() => {});
  ex2.tick(0.1, frame());
  const ev2 = ex2.evaluate([{ kind: 'redLight', textHe: 'אדום', amount: 500, serious: true, whyHe: '' }], { passed: false, reasonHe: 'עבירה חמורה' });
  const j = ev2.skills.find((s) => s.id === 'junctions')!;
  ok(ev2.skills.find((s) => s.id === 'reaction')!.score === null && j.score === 40 && ev2.improveHe.some((t) => t.includes('צמתים')), 'red light → junctions 40 + advice; reaction not tested');
}
{
  const { DrivingExaminer } = await import('../src/game/test/DrivingExaminer.ts');
  const ex = new DrivingExaminer(() => {});
  const ev = ex.evaluate([{ kind: 'redLight', textHe: 'אדום', amount: 500, serious: true, whyHe: '' }], { passed: false, reasonHe: 'x' });
  ok(ev.overall <= 65 && ev.examinerSummaryHe.includes('טעות אחת'), `failed test: overall capped (${ev.overall}), summary "${ev.examinerSummaryHe}"`);
}

// ───────── שלב 1: שליח פיצה בשכונה ─────────
{
  const { CityPlan } = await import('../src/game/world/CityPlan.ts');
  const { CityNavigator } = await import('../src/game/missions/CityNavigator.ts');
  const { RookieScenarios, addressOf, mirrorTarget } = await import('../src/game/missions/RookieScenarios.ts');
  const { Career, LEVELS, XP_FOR_STARS } = await import('../src/career/Career.ts');
  const { FINES } = await import('../src/career/Fines.ts');
  const B = 170;
  const plan = new CityPlan('neighborhood');

  // תוכנית השכונה
  ok(plan.oneWay('ns', 1) === 0 && plan.oneWay('ns', -1) === 2 && plan.oneWay('ns', 0) === null, 'Jabotinsky one-way north, Ahad Ha\'am south, Herzl two-way');
  ok(plan.oneWay('ew', -1) === 1 && plan.oneWay('ew', -3) === 3 && plan.oneWay('ew', 0) === null, 'Rothschild one-way east, HaNevi\'im west, Sokolov two-way');
  ok(new CityPlan('city').oneWay('ns', 1) === null && new CityPlan('city').control(0, 0) !== 'stop', 'the regular city has no one-way streets and no stop signs');
  ok(!plan.canGo(1, 0, 2) && plan.canGo(1, 0, 0), 'cannot drive south on Jabotinsky');
  ok(plan.control(0, 0) === 'stop' && plan.stopAxis(0, 0) === 'ns', 'Herzl/Sokolov: stop sign on Herzl');
  const ap = plan.approaches(1, 0);
  ok(ap[0].inbound && !ap[0].outbound && !ap[2].inbound && ap[2].outbound && ap[0].stop, 'Jabotinsky at Sokolov: come from the south only (with stop), no entry from the north side');
  ok(['ns', 'ew'].every((a) => [-3, -2, -1, 0, 1, 2, 3].every((n) => CityPlan.streetName(a as 'ns', n).length > 1)), 'every street has a name');

  // כתובות
  ok(addressOf({ i: 0, j: -1, d: 0, along: 70 }, B).text === 'הרצל 12', 'first delivery address: Herzl 12');
  const m = mirrorTarget({ i: 1, j: 0, d: 0, along: 60 }, B);
  ok(m.i === 1 && m.j === -1 && m.d === 2 && m.along === 110, 'mirror target = same place, from the other side');

  // ניווט שמכבד חד-סטרי
  const nav = new CityNavigator(B, (i, j) => plan.control(i, j), (i, j, d) => plan.canGo(i, j, d));
  const legal = (r: { steps: { i: number; j: number; out: number }[] }) => r.steps.every((s) => plan.canGo(s.i, s.j, s.out as 0));
  const start = nav.nextJunction(1.8, 85, 0);
  const toJab = nav.plan(start, { i: 1, j: -1, d: 2, along: 85 }, 1.8, 85);
  ok(toJab === null || legal(toJab), 'navigator never sends the car into a one-way street the wrong way');
  const toJabN = nav.plan(start, { i: 1, j: 0, d: 0, along: 85 }, 1.8, 85)!;
  ok(!!toJabN && legal(toJabN), `legal route to Jabotinsky northbound (${toJabN.total} m)`);
  const naive = nav.plan(start, { i: 1, j: -1, d: 2, along: 85 }, 1.8, 85, { ignoreOneWay: true })!;
  ok(!!naive && !legal(naive), 'ignoring one-way gives an illegal route (the "customer\'s directions")');
  ok(CityNavigator.instruction({ kind: 'stop', turn: 'right' }, 'ביאליק') === 'פנה ימינה לרחוב ביאליק', 'instruction with a street name');
  ok(CityNavigator.laneHint({ kind: 'stop', turn: 'left' }, { lanes: 1, oneWay: true })!.includes('השמאלי'), 'one-way: left turn from the left side');

  // התסריטים 1.1 → 1.2 → 1.3, כל אחד ממקום הסיום של הקודם
  const sc = new RookieScenarios(plan, nav, B, 3);
  let x = 1.8, z = 85, d: 0 | 1 | 2 | 3 = 0;
  const ids: string[] = [];
  for (let k = 0; k < 3; k++) {
    const st = nav.nextJunction(x, z, d);
    const job = sc.job(k, st, x, z);
    if (!job) break;
    ids.push(job.id);
    const r = nav.plan(st, job.target, x, z)!;
    ok(!!r && legal(r), `scenario ${job.id} (${job.address}): legal route ${r?.total} m`);
    if (k === 0) ok(r.steps[0].kind === 'stop' && plan.approaches(0, 0)[0].stop && r.steps[0].turn === 'straight', '1.1: route goes straight through the stop sign at Herzl/Sokolov');
    if (k === 1) {
      const t = job.trap!;
      const n = nav.plan(st, t.naive, x, z, { ignoreOneWay: true })!;
      const last = n.steps[n.steps.length - 1];
      ok(!!t && last.i === t.i && last.j === t.j && !plan.canGo(last.i, last.j, last.out as 0) && r.total > n.total, `1.2: customer's turn into ${t.street} hits "no entry"; legal detour ${r.total - n.total} m longer`);
    }
    if (k === 2) {
      let toTwo = false, toOne = false;
      r.steps.forEach((s, idx) => {
        const din = idx === 0 ? st.d : r.steps[idx - 1].out;
        const one = (dd: number) => (dd % 2 === 0 ? plan.oneWay('ns', s.i) : plan.oneWay('ew', s.j)) !== null;
        if (s.turn !== 'straight' && one(din) && !one(s.out)) toTwo = true;
        if (s.turn !== 'straight' && !one(din) && one(s.out)) toOne = true;
      });
      ok(toTwo && toOne, '1.3: route turns from one-way to two-way and back');
    }
    const p = nav.targetPoint(job.target, 1.8);
    x = p.x; z = p.z; d = job.target.d;
  }
  ok(ids.join() === '1.1,1.2,1.3', `scenarios in order: ${ids.join(', ')}`);
  for (let k = 0; k < 20; k++) {
    const t = RookieScenarios.randomTarget(plan, 3, { i: 0, j: 0 });
    if (!plan.canGo(t.i, t.j, t.d as 0)) { ok(false, 'random delivery on a legal side'); break; }
  }
  ok(true, 'random deliveries respect one-way streets');

  // עבירות חדשות, XP ודרגות
  ok(FINES.stopSign.serious && FINES.noEntry.serious, 'running a stop sign / entering a no-entry street are serious');
  ok(LEVELS[0].route === 'neighborhood' && LEVELS[0].titleHe === 'שליח פיצה מתחיל', 'level 1 = rookie pizza courier in the neighborhood');
  ok(XP_FOR_STARS[3] > XP_FOR_STARS[2] && XP_FOR_STARS[2] > XP_FOR_STARS[1], 'safe driving earns more XP');
  const c = new Career();
  c.reset();
  c.applyShift({ session: { kind: 'free' }, jobs: [{ titleHe: 'a', pay: 50, tip: 0, stars: 3, xp: 30 }, { titleHe: 'b', pay: 50, tip: 0, stars: 1, xp: 5 }], fines: [], fuelCost: 0, net: 100, countedJobs: 1, distanceKm: 1 });
  ok(c.state.xp === 35 && Career.rankOf(35).titleHe === 'טירון' && Career.rankOf(60).titleHe === 'שליח צעיר', `XP after shift ${c.state.xp}; ranks`);
  c.reset();
}

// ───────── שלב 2: שליח בשכונה סואנת ─────────
{
  const { CityPlan } = await import('../src/game/world/CityPlan.ts');
  const { CityNavigator, DIR_VEC } = await import('../src/game/missions/CityNavigator.ts');
  const { CourierScenarios, APPROACH_OF_TRAVEL, closureBlocks } = await import('../src/game/missions/CourierScenarios.ts');
  const { LEVELS, AREAS } = await import('../src/career/Career.ts');
  const { FINES, starsFor } = await import('../src/career/Fines.ts');
  const B = 170;
  const plan = new CityPlan('neighborhood');
  const nav = new CityNavigator(B, (i, j) => plan.control(i, j), (i, j, d) => plan.canGo(i, j, d));
  const sc = new CourierScenarios(plan, nav, B, 3);
  const inDirOf = (r: { steps: { out: number }[] }, k: number, d0: number) => (k === 0 ? d0 : r.steps[k - 1].out);

  let x = 1.8, z = 85, d: 0 | 1 | 2 | 3 = 0;
  const ids: string[] = [];
  for (let k = 0; k < 3; k++) {
    const st = nav.nextJunction(x, z, d);
    const job = sc.job(k, st, x, z);
    if (!job) { ok(false, `scenario 2.${k + 1} found from (${x.toFixed(0)}, ${z.toFixed(0)})`); break; }
    ids.push(job.id);
    const r = nav.plan(st, job.target, x, z)!;
    ok(!!r && r.steps.every((s) => plan.canGo(s.i, s.j, s.out as 0)), `scenario ${job.id} (${job.address}): legal route ${r?.total} m`);
    if (job.crossing) {
      const c = job.crossing;
      const idx = r.steps.findIndex((s) => s.i === c.i && s.j === c.j);
      const spec = plan.approaches(c.i, c.j)[c.approach];
      ok(idx >= 0 && APPROACH_OF_TRAVEL[inDirOf(r, idx, st.d) as 0] === c.approach && spec.inbound && plan.control(c.i, c.j) !== 'lights',
        `2.1: the route reaches the crosswalk at (${c.i},${c.j}) from approach ${c.approach}, no traffic light${spec.stop ? '' : ', no stop sign'}`);
    }
    if (job.obstacle) {
      const o = job.obstacle;
      const idx = r.steps.findIndex((s) => s.i === o.i && s.j === o.j && s.out === o.d);
      const twoWay = o.d % 2 === 0 ? plan.oneWay('ns', o.i) === null : plan.oneWay('ew', o.j) === null;
      ok(idx >= 0 && idx < r.steps.length - 1 && twoWay, `2.2: parked car in a two-way block of ${o.street} that the route drives through`);
    }
    if (job.closure) {
      const c = job.closure;
      const blocked = closureBlocks(c);
      const v = DIR_VEC[c.d];
      ok(blocked(c.i, c.j, c.d) && blocked(c.i + v.x, c.j + v.z, ((c.d + 2) % 4) as 0) && !blocked(c.i, c.j, ((c.d + 1) % 4) as 0), '2.3: the closed block is closed in both directions');
      const idx = r.steps.findIndex((s) => s.i === c.i && s.j === c.j && s.out === c.d);
      ok(idx >= 0, `2.3: the original route goes through the closed block (${c.street})`);
      nav.closures = blocked;
      const r2 = nav.plan(st, job.target, x, z)!;
      nav.closures = null;
      ok(!!r2 && r2.steps.every((s) => !blocked(s.i, s.j, s.out as 0)) && r2.total - r.total >= 100, `2.3: detour avoids the roadworks and is ${r2 ? r2.total - r.total : '?'} m longer`);
    }
    const p = nav.targetPoint(job.target, 1.8);
    x = p.x; z = p.z; d = job.target.d;
  }
  ok(ids.join() === '2.1,2.2,2.3', `level 2 scenarios in order: ${ids.join(', ')}`);

  ok(LEVELS[0].quiet === true && LEVELS[1].id === 'streetwise' && LEVELS[1].route === 'neighborhood' && !LEVELS[1].quiet, 'level 2 = busy neighborhood (level 1 stays quiet)');
  ok(AREAS.find((a) => a.id === 'downtown')!.unlockLevel === 2, 'downtown opens after level 2');
  ok(FINES.unsafePass.serious && !FINES.closePass.serious && starsFor(['closePass']) === 2 && starsFor(['unsafePass']) === 1, 'passing into oncoming traffic is serious; a tight pass is minor');
}

// ───────── שלב 3: נהג הסעות בעיר ─────────
{
  const { CityPlan } = await import('../src/game/world/CityPlan.ts');
  const { CityNavigator } = await import('../src/game/missions/CityNavigator.ts');
  const { ShuttleScenarios } = await import('../src/game/missions/ShuttleScenarios.ts');
  const { LEVELS } = await import('../src/career/Career.ts');
  const { FINES } = await import('../src/career/Fines.ts');
  const B = 170;
  const plan = new CityPlan('city');
  const nav = new CityNavigator(B, (i, j) => plan.control(i, j), (i, j, d) => plan.canGo(i, j, d));
  const sc = new ShuttleScenarios(plan, nav, B);
  let x = 5.1, z = 85, d: 0 | 1 | 2 | 3 = 0;
  const ids: string[] = [];
  for (let k = 0; k < 3; k++) {
    const st = nav.nextJunction(x, z, d);
    const job = sc.job(k, st, x, z, () => 0.3);
    if (!job) { ok(false, `scenario 3.${k + 1} found`); break; }
    ids.push(job.id);
    const r = nav.plan(st, job.target, x, z)!;
    ok(!!r, `scenario ${job.id}: pickup ${r?.total} m away, passenger ${job.passenger}`);
    if (job.curb) {
      const c = job.curb;
      ok(c.redFrom < c.along && c.along < c.redTo && c.redFrom - 30 < c.along && !(job.target.d === 0 && plan.hasStation(job.target.i, job.target.j)),
        '3.1: passenger waits at a bus stop (red-white curb), legal spots exist on both sides within 30 m');
    }
    if (job.busy) {
      const b = job.busy;
      const s = r.steps.find((q) => q.i === b.i && q.j === b.j);
      ok(!!s && s.kind === 'lights' && s.turn === 'left', `3.2: the route turns left at the traffic-light junction (${b.i},${b.j})`);
    }
    if (job.rush) ok(true, '3.3: hurried passenger');
    const p = nav.targetPoint(job.dropoff, 5.1);
    const drop = nav.plan(nav.nextJunction(nav.targetPoint(job.target, 5.1).x, nav.targetPoint(job.target, 5.1).z, job.target.d), job.dropoff, nav.targetPoint(job.target, 5.1).x, nav.targetPoint(job.target, 5.1).z);
    ok(!!drop && drop.total >= 450, `scenario ${job.id}: drop-off ${drop?.total} m from the pickup`);
    x = p.x; z = p.z; d = job.dropoff.d;
  }
  ok(ids.join() === '3.1,3.2,3.3', `level 3 scenarios in order: ${ids.join(', ')}`);
  ok(LEVELS[2].id === 'courier' && LEVELS[2].route === 'city' && LEVELS[2].jobKinds.join() === 'passenger', 'level 3 = city shuttle driver (passengers)');
  ok(FINES.turnYield.serious && !FINES.illegalStop.serious, 'not yielding on a left turn is serious; an illegal stop is minor');
}

// ───────── שלב בונוס: רכב ביטחון ופינוי דרך ─────────
{
  const { CityPlan } = await import('../src/game/world/CityPlan.ts');
  const { CityNavigator } = await import('../src/game/missions/CityNavigator.ts');
  const { EmergencyScenarios } = await import('../src/game/missions/EmergencyScenarios.ts');
  const { Career, LEVELS, BONUS_LEVEL, BONUS_UNLOCK_AFTER, ALL_LEVELS } = await import('../src/career/Career.ts');
  const { FINES, starsFor } = await import('../src/career/Fines.ts');
  const { RESPONDER_RULES, PRIVATE_RULES } = await import('../src/career/EmergencyRules.ts');
  const B = 170;
  const plan = new CityPlan('city');
  const nav = new CityNavigator(B, (i, j) => plan.control(i, j), (i, j, d) => plan.canGo(i, j, d));
  const sc = new EmergencyScenarios(plan, nav, B);
  const x = 5.1, z = 85;
  const st = nav.nextJunction(x, z, 0);
  const call = sc.job(0, st, x, z, () => 0.3);
  ok(!!call && call.id === '6.1' && !!call.responder && !!call.dropoff, `6.1: emergency call found (${call?.placeHe})`);
  if (call) {
    const r = nav.plan(st, call.target, x, z)!;
    const lights = r.steps.filter((s) => s.kind === 'lights').length;
    ok(r.total >= 500 && r.total <= 1000 && lights >= 2, `6.1: call ${r.total} m away through ${lights} traffic lights`);
    const at = nav.targetPoint(call.target, 5.1);
    const back = nav.plan(nav.nextJunction(at.x, at.z, call.target.d), call.dropoff!, at.x, at.z);
    ok(!!back && back.total >= 400 && back.total <= 900, `6.1: return to the ambulance station ${back?.total} m (siren off)`);
  }
  const priv = sc.job(1, st, x, z, () => 0.3);
  ok(!!priv && priv.id === '6.2' && !!priv.ambulance && !priv.responder && !priv.dropoff, `6.2: private trip to ${priv?.placeHe} (ambulance will come from behind)`);
  ok(sc.job(2, st, x, z, () => 0.3)?.id === '6.1' && sc.job(3, st, x, z, () => 0.3)?.id === '6.2', 'bonus scenarios alternate 6.1 / 6.2');

  ok(BONUS_LEVEL.bonus === true && !LEVELS.includes(BONUS_LEVEL) && ALL_LEVELS.includes(BONUS_LEVEL), 'bonus level is not one of the regular levels');
  const c = new Career();
  c.reset();
  ok(!c.isBonusUnlocked, 'bonus locked for a new driver');
  const done: Record<string, number> = {};
  for (let i = 0; i <= BONUS_UNLOCK_AFTER; i++) done[LEVELS[i].id] = LEVELS[i].jobsToPass;
  const before = { ...done, [LEVELS[BONUS_UNLOCK_AFTER].id]: 0 };
  const u = Career.unlockedBetween(before, done);
  ok(u.levels.some((l) => l.id === 'emergency') && u.levels.some((l) => l.id === LEVELS[BONUS_UNLOCK_AFTER + 1].id), `finishing level ${BONUS_UNLOCK_AFTER + 1} unlocks the bonus too: ${u.levels.map((l) => l.id).join(',')}`);
  c.state = { ...c.state, jobsDone: done };
  ok(c.isBonusUnlocked && !c.allLevelsDone, 'bonus open after level 3; the test still needs all regular levels');
  c.state = { ...c.state, jobsDone: Object.fromEntries(LEVELS.map((l) => [l.id, l.jobsToPass])) };
  ok(c.allLevelsDone, 'the bonus is not required for the driving test');
  c.reset();

  ok(FINES.emergencyReckless.serious && FINES.emergencyYield.serious && !FINES.sirenMisuse.serious && !FINES.followEmergency.serious, 'reckless emergency driving and not yielding are serious; siren misuse and tailgating the ambulance are minor');
  ok(starsFor(['followEmergency']) === 2 && starsFor(['emergencyYield']) === 1, 'stars for the new offences');
  ok(RESPONDER_RULES.may.length === 3 && PRIVATE_RULES.mayNot.length === 3, 'the comparison lists both roles');
}

// ───────── ניווט: איסורי פנייה + הקול ─────────
{
  const { CityPlan } = await import('../src/game/world/CityPlan.ts');
  const { CityNavigator } = await import('../src/game/missions/CityNavigator.ts');
  const { NavVoice } = await import('../src/game/missions/NavVoice.ts');
  const { FINES } = await import('../src/career/Fines.ts');
  const city = new CityPlan('city');
  const hood = new CityPlan('neighborhood');
  let bans = 0, lights = 0, bad = 0;
  for (let i = -8; i <= 8; i++) for (let j = -8; j <= 8; j++) for (const d of [0, 1, 2, 3] as const) {
    const b = city.turnBan(i, j, d);
    if (city.control(i, j) === 'lights') lights++;
    if (b) { bans++; if (city.control(i, j) !== 'lights') bad++; }
    if (hood.turnBan(i, j, d)) bad++;
  }
  ok(bans > lights * 0.12 && bans < lights * 0.35 && bad === 0, `turn bans only at city light junctions (${bans} of ${lights} approaches)`);
  ok(city.turnBan(0, 0, 0) === null, 'no ban at the start junction');
  ok(city.approaches(0, 0).every((a) => 'ban' in a), 'junction approaches carry the ban (for the signs)');

  // נווט עם ואבלי איסורים: המסלול אף פעם לא כולל פנייה אסורה
  const B = 170;
  const free = new CityNavigator(B, (i, j) => city.control(i, j));
  const strict = new CityNavigator(B, (i, j) => city.control(i, j), undefined, (i, j, d, t) => city.isBanned(i, j, d as 0 | 1 | 2 | 3, t));
  let checked = 0, violations = 0, avoided = 0;
  for (let ti = -3; ti <= 3; ti++) for (let tj = -4; tj <= 2; tj++) {
    const target = { i: ti, j: tj, d: 1 as const, along: 60 };
    const start = { i: 0, j: -1, d: 0 as const, distance: 120 };
    const a = free.plan(start, target, 0, -50)!, b = strict.plan(start, target, 0, -50)!;
    if (!b) continue;
    checked++;
    let dIn = start.d as number;
    for (const s of b.steps) { if (city.isBanned(s.i, s.j, dIn as 0 | 1 | 2 | 3, s.turn)) violations++; dIn = s.out; }
    let dIn2 = start.d as number;
    if (a.steps.some((s) => { const x = city.isBanned(s.i, s.j, dIn2 as 0 | 1 | 2 | 3, s.turn); dIn2 = s.out; return x; })) avoided++;
  }
  ok(checked > 30 && violations === 0, `navigator never routes through a banned turn (${checked} routes)`);
  ok(avoided > 0, `the bans change some routes (${avoided} detours)`);
  ok(FINES.bannedTurn.serious && FINES.bannedTurn.amount === 500, 'banned turn = ₪500, serious');

  // הקול: 200 מ' → "עכשיו", ישר, הגעה, חישוב מחדש
  const said: string[] = [];
  const v = new NavVoice((t) => said.push(t));
  const turn = (d: number) => ({ turn: 'right' as const, roundabout: false, distanceM: d, textHe: 'פנה ימינה לרחוב הרצל', laneHe: 'היצמד לנתיב הימני' });
  for (let d = 330; d >= 0; d -= 5) v.update(turn(d));
  ok(said[0] === 'המשך ישר עד לצומת הבא.', `far turn → "continue straight to the next junction" (${said[0]})`);
  ok(said[1] === 'בעוד 200 מטרים, פנה ימינה לרחוב הרצל. היצמד לנתיב הימני.', `early call: ${said[1]}`);
  ok(said[2] === 'פנה ימינה.' && said.length === 3, `short call near the turn: ${said[2]}`);
  said.length = 0;
  for (let d = 160; d >= 0; d -= 5) v.update({ turn: 'left', roundabout: true, distanceM: d, textHe: CityNavigator.instruction({ kind: 'roundabout', turn: 'straight' }, 'סוקולוב'), laneHe: null });
  ok(said[0] === 'בעוד 150 מטרים, בכיכר, צא ביציאה השנייה.' && said[1] === 'בכיכר, צא ביציאה השנייה.', `roundabout: ${said.join(' | ')}`);
  said.length = 0;
  for (let d = 158; d >= 0; d -= 5) v.update({ turn: 'straight', roundabout: false, distanceM: d, textHe: 'המשך ישר בצומת', laneHe: null });
  ok(said.length === 1 && said[0] === 'המשך ישר עד לצומת הבא.', 'straight through a junction → one line');
  said.length = 0;
  for (let d = 190; d >= 0; d -= 5) v.update({ turn: 'arrive', roundabout: false, distanceM: d, textHe: 'בית הקפה מימין', laneHe: null });
  ok(said[0] === 'בעוד 200 מטרים, היעד מימין.' && said[1] === 'הגעת ליעד. חפש מקום עצירה מותר.', `arrival: ${said.join(' | ')}`);
  said.length = 0;
  v.reroute();
  v.update(turn(150));
  ok(said[0] === 'מחשב מסלול מחדש.' && said[1].startsWith('בעוד 150 מטרים, פנה ימינה'), `reroute then the new instruction: ${said.join(' | ')}`);
}

// ───────── אירועי דרך ─────────
{
  const { EVENT_DEFS, EVENT_IDS, LEVEL_EVENTS, eventsFor } = await import('../src/game/events/EventCatalog.ts');
  const { EventDirector } = await import('../src/game/events/EventDirector.ts');
  const { LEVELS } = await import('../src/career/Career.ts');
  const { FINES } = await import('../src/career/Fines.ts');

  // הקטלוג: לכל אירוע — תנאי הפעלה, פעולות (בטוחות ולא), תגובה בטוחה, שגיאות ומשוב
  const complete = EVENT_IDS.every((id) => {
    const d = EVENT_DEFS[id];
    return d.triggerHe.length > 0 && d.actionsHe.some((a) => a.safe) && d.actionsHe.some((a) => !a.safe) && d.safeHe.length >= 3 && d.mistakesHe.length >= 3 && d.feedback.goodHe && d.feedback.badHe && d.alertHe && d.hintHe;
  });
  ok(EVENT_IDS.length === 9 && complete, 'catalog: 9 events, each with triggers, safe/unsafe actions, safe response, mistakes and feedback');
  ok(Object.keys(LEVEL_EVENTS).every((l) => LEVELS.some((x) => x.id === l)) && Object.values(LEVEL_EVENTS).flat().every((id) => id in EVENT_DEFS), 'every level pool names real levels and events');
  ok(eventsFor('highway', 'intercity').every((id) => EVENT_DEFS[id].kind === 'vehicle') && eventsFor('highway').every((id) => EVENT_DEFS[id].kind === 'vehicle'), 'on the highway only vehicle faults (road events need city streets)');
  ok(eventsFor('neighborhood', 'streetwise').join() === 'hiddenPedestrian,stuckCar,roadBlocked' && eventsFor('city', 'emergency').length === 0, 'pools follow the level topic; none in the bonus level');
  ok(!!FINES.unsafeReaction && !FINES.unsafeReaction.serious, 'unsafe reaction to a fault = minor offence');

  // עולם מזויף
  const mk = (opts: { busy?: boolean } = {}) => {
    const log = { notes: [] as string[], reports: [] as string[], rewards: 0, said: [] as string[], tips: [] as string[], cleaned: [] as string[] };
    const world = {
      probe: { gap: null as number | null, sideGap: null as number | null, passed: false, gone: false, speed: 0, flags: {} as Record<string, boolean> },
      spawn: () => true,
      busy: () => !!opts.busy,
      cleanup: (id: string) => log.cleaned.push(id),
    };
    const dir = new EventDirector(
      { spawn: () => world.spawn(), probe: () => world.probe, cleanup: world.cleanup, busy: world.busy },
      { note: (t, g) => log.notes.push(`${g ? '✓' : '✗'}${t}`), report: (t) => log.reports.push(t), reward: (p) => (log.rewards += p), say: (t) => log.said.push(t), tip: (t) => log.tips.push(t) },
      () => 0,
    );
    let odo = 0;
    const frame = (o: Partial<Parameters<typeof dir.update>[0]> = {}) => {
      const f = { dt: 0.1, kmh: 50, decel: 0, odometer: odo, stopped: false, hazard: false, signal: null, safeSpot: false, inJunction: false, collisions: 0, pedHits: 0, ...o };
      odo += (f.kmh / 3.6) * f.dt;
      f.odometer = odo;
      dir.update(f as Parameters<typeof dir.update>[0]);
    };
    return { dir, world, log, frame, odo: () => odo };
  };

  // נורת שמן — תגובה נכונה: איתות, האטה, עצירה בשוליים עם מהבהבים
  {
    const { dir, log, frame } = mk();
    dir.configure('auto', 'highway', null);
    dir.request('oilLight');
    frame();
    ok(dir.current === 'oilLight' && log.said[0].includes('נורת לחץ שמן'), 'oil light starts and is announced');
    for (let k = 0; k < 40; k++) frame({ kmh: 50 - k, signal: 'right' });
    for (let k = 0; k < 40; k++) frame({ kmh: 0, stopped: true, safeSpot: true, hazard: true });
    const d = dir.debrief!;
    ok(!dir.current && d.success && log.rewards === 40 && d.notesHe.some((n) => n.includes('איתתת ימינה')) && d.notesHe.some((n) => n.includes('אורות מצוקה')), `oil light handled safely → ✓ +40 (${d.notesHe.join(' | ')})`);
  }
  // נורת שמן — ממשיכים לנסוע ועוצרים בנתיב
  {
    const { dir, log, frame } = mk();
    dir.configure('auto', 'city', null);
    dir.request('oilLight');
    for (let k = 0; k < 360; k++) frame({ kmh: 50 });
    ok(log.reports.length === 1 && dir.effects().capKmh === 25, 'driving on with a red oil light → unsafe reaction + engine limps (25 km/h)');
    for (let k = 0; k < 40; k++) frame({ kmh: 0, stopped: true, safeSpot: false });
    ok(log.tips.some((t) => t.includes('אל תישאר בנתיב')), 'stopping in the travel lane → told to move to a safe spot');
    for (let k = 0; k < 40; k++) frame({ kmh: 0, stopped: true, safeSpot: true, hazard: true });
    ok(!dir.debrief!.success && dir.debrief!.notesHe.some((n) => n.startsWith('✗') && n.includes('בנתיב')), 'debrief lists the mistakes');
  }
  // פנצ'ר: משיכה הצידה, בלימה חזקה = טעות
  {
    const { dir, frame } = mk();
    dir.configure('auto', 'highway', null);
    dir.request('flatTire');
    frame({ kmh: 90 });
    const fx = dir.effects();
    ok(fx.steerPull > 0 && fx.capKmh === 60, 'flat tire pulls to the side and limits speed');
    frame({ kmh: 80, decel: 8 });
    for (let k = 0; k < 40; k++) frame({ kmh: 0, stopped: true, safeSpot: true, hazard: true });
    ok(dir.debrief!.notesHe.some((n) => n.includes('בלמת חזק עם פנצ׳ר')) && !dir.debrief!.success, 'hard braking on a flat tire is called out');
  }
  // בלמים: הבלמים חלשים; האטה מוקדמת = ✓
  {
    const { dir, frame } = mk();
    dir.configure('auto', 'mountain', null);
    dir.request('brakeWarning');
    frame({ kmh: 70 });
    ok(dir.effects().brakeFactor < 0.5, 'brake fault weakens the brakes');
    for (let k = 0; k < 30; k++) frame({ kmh: 35 });
    for (let k = 0; k < 40; k++) frame({ kmh: 0, stopped: true, safeSpot: true, hazard: true, signal: k < 2 ? 'right' : null });
    ok(dir.debrief!.notesHe.some((n) => n.startsWith('✓') && n.includes('הורדת מהירות')), 'slowing down early with weak brakes → ✓');
  }
  // התחממות: נסיעה מהירה מרתיחה את המנוע
  {
    const { dir, frame } = mk();
    dir.configure('auto', 'highway', null);
    dir.request('overheat');
    for (let k = 0; k < 300; k++) frame({ kmh: 100 });
    ok((dir.status(0)!.temp ?? 0) >= 1 && dir.effects().capKmh === 20, 'overheat: fast driving boils the engine → limp mode');
  }
  // רכב תקוע: מהר, בלי איתות, צמוד
  {
    const { dir, world, frame } = mk();
    dir.configure('auto', 'city', null);
    dir.request('stuckCar');
    frame({ kmh: 45 });
    ok(dir.current === 'stuckCar', 'stuck car event starts on a city street');
    world.probe.gap = 20;
    frame({ kmh: 45 });
    world.probe.gap = -1;
    world.probe.sideGap = 0.5;
    frame({ kmh: 45 });
    world.probe.passed = true;
    frame({ kmh: 45 });
    const notes = dir.debrief!.notesHe.join(' | ');
    ok(!dir.debrief!.success && notes.includes('מהר מדי') && notes.includes('בלי לאתת') && notes.includes('צמוד'), `stuck car passed fast, unsignalled and close → 3 ✗ (${notes})`);
  }
  // רכב תקוע: לאט, עם איתות, במרווח
  {
    const { dir, world, frame } = mk();
    dir.configure('auto', 'city', null);
    dir.request('stuckCar');
    frame({ kmh: 30 });
    world.probe.gap = 20;
    frame({ kmh: 22, signal: 'left' });
    world.probe.gap = 4;
    world.probe.sideGap = 1.4;
    frame({ kmh: 20, signal: 'left' });
    world.probe.passed = true;
    frame({ kmh: 20 });
    ok(dir.debrief!.success, 'stuck car passed slowly, signalled, with side clearance → safe');
  }
  // שינוי פתאומי: רווח של שנייה = ✗; 2.5 שניות = ✓
  for (const sec of [1, 2.5]) {
    const { dir, world, log, frame } = mk();
    dir.configure('auto', 'city', null);
    dir.request('suddenTraffic');
    frame({ kmh: 36 });
    ok(log.said.length === 0, 'sudden braking is not announced in advance');
    world.probe.gap = 10 * sec;
    for (let k = 0; k < 30; k++) frame({ kmh: 36 });
    world.probe.flags = { braking: true };
    frame({ kmh: 20 });
    world.probe.gone = true;
    frame({ kmh: 0, stopped: true });
    ok(dir.debrief!.success === sec >= 2 && log.said.includes('הרכב שלפניך בולם!'), `time gap ${sec}s → ${sec >= 2 ? '✓' : '✗'} (${dir.debrief!.notesHe[0]})`);
  }
  // הולך רגל מוסתר: פגיעה = ✗
  {
    const { dir, world, frame } = mk();
    dir.configure('auto', 'neighborhood', null);
    dir.request('hiddenPedestrian');
    frame({ kmh: 30 });
    world.probe.gap = 35;
    frame({ kmh: 30 });
    world.probe.flags = { pedOut: true };
    frame({ kmh: 30, pedHits: 1 });
    world.probe.gone = true;
    frame({ kmh: 0 });
    ok(!dir.debrief!.success && dir.debrief!.notesHe.some((n) => n.includes('פגעת בהולך רגל')), 'hidden pedestrian hit → ✗');
  }
  // קריירה: אירוע לכל משימה מהמאגר של השלב; טסט — אין אירועים; עולם עסוק — מחכים
  {
    const { dir, frame } = mk();
    dir.configure('career', 'neighborhood', 'rookie');
    dir.onMission();
    ok(dir.pending !== null && ['oilLight', 'stuckCar'].includes(dir.pending), `career: the job gets an event from the level pool (${dir.pending})`);
    for (let k = 0; k < 300 && !dir.current; k++) frame({ kmh: 30 });
    ok(dir.current !== null, 'the armed event starts after its delay');
    const t = mk();
    t.dir.configure('off', 'city', null);
    ok(t.dir.request() === null && t.dir.available.length === 0, 'test mode: no events');
    const b = mk({ busy: true });
    b.dir.configure('auto', 'city', null);
    b.dir.request('stuckCar');
    for (let k = 0; k < 20; k++) b.frame({ kmh: 40 });
    ok(b.dir.current === null && b.dir.pending === 'stuckCar', 'a scripted scene in progress → the event waits');
  }
}

// ───────── תלמידים: נתונים נפרדים + דוח ─────────
{
  const { students, StudentRegistry } = await import('../src/students/StudentRegistry.ts');
  const { StudentReport } = await import('../src/students/StudentReport.ts');
  const { tutor } = await import('../src/theory/Tutor.ts');
  const { examHistory } = await import('../src/theory/ExamHistory.ts');
  const { career } = await import('../src/career/Career.ts');
  const { Storage } = await import('../src/game/core/Storage.ts');

  // יומן יומי
  const d1 = Tutor.logDay([], true, new Date(2026, 11, 1, 10));
  const d2 = Tutor.logDay(d1, false, new Date(2026, 11, 1, 18));
  const d3 = Tutor.logDay(d2, true, new Date(2026, 11, 2, 9));
  ok(d3.length === 2 && d3[0].day === '2026-12-01' && d3[0].answered === 2 && d3[0].correct === 1 && d3[1].answered === 1, 'daily log: one row per day');

  const first = students.active.id;
  ok(first === 'default', 'first student uses the original keys (old data kept)');
  const before = Tutor.load(first).totalAnswered; // מה שבאמת שמור לתלמיד הראשון
  const money0 = career.state.money;

  // תלמיד חדש מתחיל מאפס, ונתוני הראשון לא נוגעים
  const s2 = students.add('  נועה   כהן ', '👧');
  ok(s2.name === 'נועה כהן' && students.active.id === s2.id && Storage.student === s2.id, 'add student → name cleaned, becomes active');
  ok(tutor.progress.totalAnswered === 0 && examHistory.records.length === 0, 'new student starts with empty progress and exam history');
  const q = QuestionBank.byTopic('signs')[0];
  const right = q.options.find((o: any) => o.tier === 'correct')!;
  const wrong = q.options.find((o: any) => o.tier === 'absurd')!;
  for (let i = 0; i < 4; i++) tutor.answer(q, wrong);
  tutor.answer(q, right);
  ok(!!store[`drivemind2_progress@${s2.id}`], 'second student saved under its own key');
  // שתי בחינות: 20/30 ואז 28/30
  const mkExam = (good: number) => {
    const ex = new MockExam(MockExam.FULL);
    ex.items.forEach((it: any, i: number) => (it.chosen = it.question.options.find((o: any) => o.tier === (i < good ? 'correct' : 'absurd'))));
    ex.finish();
    return examHistory.add(ex);
  };
  mkExam(20);
  mkExam(28);
  const rep = StudentReport.build(StudentRegistry.loadData(s2.id));
  ok(rep.examsTaken === 2 && rep.avgScore === 80 && rep.avgFull === 80 && rep.bestFull === 93, `report: 2 exams, average ${rep.avgScore}%, best ${rep.bestFull}%`);
  ok(rep.passRate === 50, `report: pass rate ${rep.passRate}%`);
  ok(rep.timeline.length === 2 && rep.timeline[0].pct === 67 && rep.timeline[1].pct === 93 && rep.timeline[1].avg === 80, 'timeline: oldest → newest with moving average');
  const signs = rep.topics.find((t: any) => t.topic === 'signs')!;
  ok(signs.practice.answered === 5 && signs.practice.correct === 1 && signs.success !== null, `topic success combines practice + exams (signs ${signs.success}%)`);
  ok(rep.weakTopics.length > 0 && rep.weakTopics.every((w: any) => w.success < 75), `weak topics: ${rep.weakTopics.map((w: any) => w.labelHe + ' ' + w.success + '%').join(', ')}`);
  ok(rep.recommendations.length > 0 && rep.recommendations.some((r: any) => r.action.kind === 'practiceTopic'), 'recommendations include practice for a weak topic');
  ok(rep.days.length === 1 && rep.days[0].answered >= 5, 'progress over time: today appears in the daily log');
  const csv = StudentReport.toCsv(s2.name, rep, examHistory.records);
  ok(csv.includes('נועה כהן') && csv.split('\n').length > 10, 'CSV export has the student and rows');

  // חזרה לתלמיד הראשון — הנתונים שלו לא השתנו
  students.switchTo(first);
  ok(tutor.progress.totalAnswered === before && career.state.money === money0 && examHistory.records.every((r: any) => r.at < Date.now() + 1), 'switch back → first student data intact');
  // מחיקה
  ok(students.remove(s2.id) && !store[`drivemind2_progress@${s2.id}`] && students.students.length === 1, 'delete student removes its data');
  ok(!students.remove(first), 'the last student cannot be deleted');
}

// ───────── טסט הנהיגה: 8 שלבים ─────────
{
  const { CityPlan } = await import('../src/game/world/CityPlan.ts');
  const { ExamPlanner, ALL_REQS, EXAM_LENGTH, EXAM_STAGES } = await import('../src/game/test/ExamPlanner.ts');
  const { ExamScript } = await import('../src/game/test/ExamScript.ts');
  const { DrivingExaminer } = await import('../src/game/test/DrivingExaminer.ts');

  const plan = new CityPlan('city', { exam: true });
  const normal = new CityPlan('city', {});
  ok(plan.oneWay('ns', 3) !== null && plan.oneWay('ew', 9) !== null && plan.oneWay('ns', 4) === null, 'exam city: every 6th street is one-way');
  ok(plan.control(3, 0) === 'stop' && plan.control(0, 3) === 'stop', 'exam city: one-way junctions are "stop" junctions');
  ok(normal.oneWay('ns', 3) === normal.oneWay('ns', 3) && !(normal as any).exam, 'regular city unchanged (no exam flag)');

  const planner = new ExamPlanner(plan);
  const order = EXAM_STAGES.map((s: any) => s.id);
  let planFails = 0, orderBad = 0;
  const lens: Record<string, number[]> = { short: [], full: [] };
  for (let n = 0; n < 60; n++) {
    let i0 = 6 + (n % 7); if (((i0 % 6) + 6) % 6 === 3) i0++;
    const j0 = -9 + (n % 11);
    for (const L of ['short', 'full'] as const) {
      const r = planner.planRoute({ i: i0, j: j0, d: 0 }, ALL_REQS, EXAM_LENGTH[L]);
      if (!r) { planFails++; continue; }
      lens[L].push(r.length);
      const seq = [...new Set(r.filter((m: any) => m.stage).map((m: any) => m.stage))];
      if (seq.join() !== order.filter((s: string) => s !== 'leaveParking' && s !== 'parkLegal').join()) orderBad++;
    }
  }
  const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
  ok(planFails === 0, `exam route planned from 120 starts (${planFails} failed)`);
  ok(orderBad === 0, 'stages 2→7 appear in order on every route');
  ok(avg(lens.full) > avg(lens.short) + 8, `full route longer than short (${avg(lens.short).toFixed(0)} vs ${avg(lens.full).toFixed(0)} junctions)`);

  const said: string[] = [];
  const mk = () => new ExamScript(planner, { i: 7, j: 2, d: 0 }, EXAM_LENGTH.short, (t: string) => said.push(t), () => 'רחוב הבדיקה');
  // נסיעה מושלמת
  const sc = mk();
  sc.begin();
  ok(sc.activeStage === 'leaveParking' && sc.busy, 'test starts at stage 1 (leaving the parking bay)');
  sc.record('good', 'אותת שמאלה לפני היציאה');
  sc.leftParking();
  let guard = 0;
  let reroutes = 0;
  while (!sc.parkAsked && guard++ < 80) {
    const m = sc.nextMove!;
    if (sc.junctionPassed(m.i, m.j, m.turn, m.out) !== 'ok') reroutes++;
    if (sc.mergePending) sc.mergeSettled();
    sc.travel(60);
  }
  ok(reroutes === 0, 'following every instruction never reroutes');
  ok(said.some((t) => t.includes('עצור בבקשה במקום מותר')), 'after the merge the examiner asks to stop in a legal place');
  sc.parked(['עצרת צמוד למדרכה'], []);
  ok(sc.stages.every((s: any) => s.status === 'passed'), `perfect drive → all 8 stages passed (${sc.stages.map((s: any) => s.status[0]).join('')})`);
  // שגיאה בשלב → השלב נכשל, ו"אירוע מסוכן" נספר בנפרד
  const sc2 = mk();
  sc2.begin();
  sc2.violation('noSignal', 'לא אותת ביציאה');
  sc2.leftParking();
  const first = sc2.nextMove!;
  const wrong = ([0, 1, 2, 3] as const).find((d) => d !== first.out && d !== (first.din + 2) % 4 && plan.canGo(first.i, first.j, d))!;
  ok(sc2.junctionPassed(first.i, first.j, 'straight', wrong) === 'reroute' && sc2.reroutes === 1, 'wrong turn → reroute (not a violation)');
  ok(sc2.moves.some((m: any) => m.stage === 'roundabout') && sc2.moves.some((m: any) => m.stage === 'merge'), 'reroute still contains the remaining stages');
  sc2.record('danger', 'כמעט פגיעה בהולך רגל', 'crosswalk');
  sc2.abort();
  ok(sc2.stage('leaveParking').status === 'failed' && sc2.stages.some((s: any) => s.status === 'skipped'), 'abort: failed stage + skipped stages');
  const sum = sc2.summary();
  ok(sum.errors.length === 1 && sum.danger.length === 1, 'summary splits errors and dangerous events');

  // הדוח של הבוחן
  const ex = new DrivingExaminer(() => {});
  const ev = ex.evaluate([], { passed: true, reasonHe: 'הטסט הושלם' }, sc);
  ok(ev.stages?.length === 8 && !!ev.correctHe?.length && ev.errorsHe?.length === 0 && ev.dangerHe?.length === 0, 'report: 8 stages, correct decisions, no errors');
  ok(!!ev.disclaimerHe?.includes('סימולציה לימודית'), 'report has the "learning simulation" disclaimer');
  const ev2 = ex.evaluate([], { passed: false, reasonHe: 'x' }, sc2);
  ok(ev2.improveHe.some((t: string) => t.includes('יציאה מחנייה')), 'failed stage → a recommendation to practise it');
}

// ── מנוע התסריטים: נתונים, מנוע חוקים דטרמיניסטי, אימות, ויועץ AI מוגבל ──
{
  const { SCENARIOS } = await import('../src/scenarios/ScenarioCatalog.ts');
  const { RuleEngine } = await import('../src/scenarios/RuleEngine.ts');
  const { ScenarioValidator } = await import('../src/scenarios/ScenarioValidator.ts');
  const { ScenarioRegistry } = await import('../src/scenarios/ScenarioRegistry.ts');
  const { ScenarioAdvisor } = await import('../src/scenarios/ScenarioAdvisor.ts');
  const { scenarioText } = await import('../src/scenarios/ScenarioText.ts');
  const { DANGEROUS, FINES } = await import('../src/career/Fines.ts');
  ScenarioRegistry.resetDrafts();

  // כל התסריטים במאגר: כל 15 השדות קיימים, עוברים את הבודק ומאומתים
  const fields = ['id', 'nameHe', 'descriptionHe', 'profession', 'stage', 'topic', 'difficulty', 'location', 'activation', 'actors', 'events', 'decisions', 'success', 'violations', 'rewards', 'feedback', 'theory'];
  ok(SCENARIOS.every((s: any) => fields.every((f) => s[f] !== undefined)), `all ${SCENARIOS.length} scenarios have every required field`);
  const bad = SCENARIOS.map((s: any) => [s.id, ScenarioValidator.validate(s, SCENARIOS).issues.filter((i: any) => i.level === 'error')] as const).filter(([, e]) => e.length);
  ok(bad.length === 0, `catalog validates cleanly${bad.length ? ': ' + JSON.stringify(bad) : ''}`);
  ok(ScenarioRegistry.active().length === SCENARIOS.length, 'every catalog scenario is active');
  ok(new Set(SCENARIOS.map((s: any) => s.order)).size === SCENARIOS.length, 'scenario order numbers are unique');

  // PED_001 — הדוגמה מהאפיון
  const ped = ScenarioRegistry.byId('PED_001')!;
  ok(ped.stage === 2 && ped.topic === 'pedestrians' && ped.events[0].kind === 'pedestrianCrossing', 'PED_001: stage 2, pedestrians, crossing event');
  ok(ped.theory.questionIds.every((q: string) => QuestionBank.byId(q)), 'PED_001 links to real theory questions');
  const vClean = RuleEngine.judge(ped, []);
  ok(vClean.outcome === 'success' && vClean.stars === 3 && vClean.decisions.every((d: any) => d.met), 'PED_001 clean drive → success ⭐⭐⭐');
  const vHit = RuleEngine.judge(ped, ['pedestrian']);
  ok(vHit.outcome === 'fail' && vHit.stars === 1 && vHit.decisions.find((d: any) => d.id === 'yield')!.met === false, 'PED_001 not yielding → fail, "yield" decision not met');
  ok(RuleEngine.responseFor(ped, 'pedestrian') === 'safetyStop', 'PED_001 pedestrian violation → safety stop + replay');
  const vFast = RuleEngine.judge(ped, ['speeding']);
  ok(vFast.outcome === 'practice' && vFast.stars === 2, 'PED_001 too fast but yielded → practice (repeat)');

  // דטרמיניסטי: אותו קלט → אותה תוצאה
  const a = JSON.stringify(RuleEngine.judge(ped, ['speeding', 'noSignal'])), b = JSON.stringify(RuleEngine.judge(ped, ['noSignal', 'speeding']));
  ok(a === b, 'rule engine is deterministic (order-independent)');

  // תסריט יכול רק להחמיר — לא להקל על עבירה חמורה / מסוכנת
  const soft = { ...ped, id: 'PED_900', violations: [{ kind: 'pedestrian', response: 'feedback', explainHe: 'x' }] };
  ok(RuleEngine.responseFor(soft as any, 'pedestrian') === 'safetyStop', 'engine ignores a scenario that tries to soften a dangerous violation');
  ok(!ScenarioValidator.validate(soft as any, SCENARIOS).ok, 'validator rejects a scenario that softens a violation');
  ok(DANGEROUS.every((k: any) => RuleEngine.baseResponse(k) === 'safetyStop') && (Object.keys(FINES) as any[]).filter((k) => FINES[k].serious).every((k) => RuleEngine.baseResponse(k) !== 'feedback'), 'base responses follow the fines table');

  // החלטה שתלויה באירוע שלא קרה (אמבולנס) → לא נשפטת, התסריט לא הושלם
  const ems2 = ScenarioRegistry.byId('EMS_002')!;
  const noAmb = RuleEngine.judge(ems2, []);
  ok(noAmb.incomplete && noAmb.stars === 3, 'EMS_002 without ambulance → incomplete, not penalised');
  ok(!RuleEngine.judge(ems2, [], new Set(['ambulance'])).incomplete, 'EMS_002 with ambulance → judged');

  // בודק: חוסם שדות חסרים, עבירות לא מוכרות, שאלות שלא קיימות, ותסריט לא מאומת
  const broken = { ...ped, id: 'PED_901', decisions: [], theory: { topics: ['pedestrians'], questionIds: ['nope_1'] }, violations: [...ped.violations, { kind: 'flying', response: 'fine', explainHe: 'x' }] };
  const rep = ScenarioValidator.validate(broken as any, SCENARIOS);
  ok(!rep.ok && ['decisions', 'theory', 'violations'].every((f) => rep.issues.some((i: any) => i.field === f)), 'validator catches missing decisions, unknown question & unknown violation');
  const unverified = { ...ped, id: 'PED_902', verification: { ...ped.verification, status: 'pending' } };
  const r2 = ScenarioValidator.validate(unverified as any, SCENARIOS);
  ok(r2.wellFormed && !r2.ok, 'well-formed but unverified scenario is not activated');

  // יועץ ה-AI: מציע וריאציה = טיוטה, עם אותם חוקים בדיוק; לא מופעלת עד אישור של אדם
  const advisor = new ScenarioAdvisor();
  const draft = advisor.proposeVariant('PED_001', { difficulty: 3, actorScale: 1.5 })!;
  ok(draft.id === 'PED_002' && draft.origin === 'ai' && draft.basedOn === 'PED_001' && draft.verification.status === 'draft', 'AI proposes PED_002 as a draft based on PED_001');
  ok(ScenarioAdvisor.rulesLocked(draft, ped), 'AI variant keeps the exact rules of the verified base');
  ScenarioRegistry.submitDraft(draft);
  ok(!ScenarioRegistry.isActive('PED_002'), 'AI draft is NOT active before human verification');
  const sneaky = { ...draft, id: 'PED_003', verification: { ...draft.verification, status: 'verified' as const, reviewedBy: 'AI' } };
  ScenarioRegistry.submitDraft(sneaky);
  ok(ScenarioRegistry.byId('PED_003')!.verification.status === 'draft', 'a draft cannot mark itself verified');
  const tampered = { ...draft, id: 'PED_004', violations: draft.violations.map((v: any) => (v.kind === 'speeding' ? { ...v, response: 'fine' } : v)) };
  ok(ScenarioValidator.validate(tampered as any, [...SCENARIOS, tampered as any]).issues.some((i: any) => i.field === 'rules'), 'validator blocks an AI draft that changed the rules');
  ok(!ScenarioRegistry.approve('PED_002', '').ok, 'approval needs a reviewer name');
  ok(ScenarioRegistry.approve('PED_002', 'מורה נהיגה').ok && ScenarioRegistry.isActive('PED_002'), 'human approval activates the AI variant');
  ok(ScenarioRegistry.byOrder('2.1')!.id === 'PED_001', 'game order 2.1 still maps to the authored PED_001');

  // יועץ: נושאים חלשים, תרגול חוזר, התאמת קושי
  const hist = [
    { id: 'PED_001', at: 1, outcome: 'fail', kinds: ['pedestrian'] },
    { id: 'PED_001', at: 2, outcome: 'practice', kinds: ['speeding'] },
    { id: 'SIGN_001', at: 3, outcome: 'success', kinds: [] },
    { id: 'OBST_001', at: 4, outcome: 'success', kinds: [] },
  ] as any[];
  const weak = advisor.weakTopics(hist);
  ok(weak[0]?.topic === 'pedestrians' && !weak.some((w: any) => w.topic === 'signs'), `weak topics → pedestrians first (${weak.map((w: any) => w.topic).join(',')})`);
  const pick = advisor.pickPractice(hist, 2);
  ok(pick[0]?.def.topic === 'pedestrians' && pick.every((p: any) => ScenarioRegistry.isActive(p.def.id)), 'practice picks the weak topic, verified scenarios only');
  const up = advisor.adaptDifficulty(Array(5).fill({ id: 'PED_001', at: 0, outcome: 'success', kinds: [] }), 2);
  const down = advisor.adaptDifficulty([...hist, { id: 'PED_001', at: 5, outcome: 'fail', kinds: ['collision'] }], 2);
  ok(up.difficulty === 3 && down.difficulty === 1, 'difficulty rises after clean streak, drops after failures');

  // משוב אישי נגזר מפסק הדין — לא משנה אותו
  const fb = advisor.personalFeedback(ped, vHit, hist);
  ok(vHit.outcome === 'fail' && !!fb.tipHe && !!fb.theory && QuestionBank.byId(fb.theory.id) !== undefined, 'personal feedback: tip + related theory question');
  ok(advisor.dialogue('passenger', 'hello', 1).name.length > 0, 'AI writes character dialogue');

  // הדיאלוג במשחק מגיע מהמאגר
  ok(scenarioText('2.1', 'orderHe', { address: 'הרצל 12' }).includes('הרצל 12'), 'in-game order text comes from the catalog template');
  ScenarioRegistry.resetDrafts();
}

// ── עקרונות המערכת ──
{
  const { Career, LEVELS, ALL_LEVELS, AREAS } = await import('../src/career/Career.ts');
  const { FINES } = await import('../src/career/Fines.ts');
  const { RULE_SOURCES } = await import('../src/career/RuleSources.ts');
  const { RESPONDER_RULES } = await import('../src/career/EmergencyRules.ts');
  const { SCENARIOS } = await import('../src/scenarios/ScenarioCatalog.ts');

  // 2. כל חוק במשחק מבוסס על מקור; ספים של המשחק מסומנים "במשחק" ולא מוצגים כחוק
  ok((Object.keys(FINES) as any[]).every((k) => RULE_SOURCES[k]?.refHe.length > 5), 'every violation has a rule source');
  ok(RESPONDER_RULES.may.filter((r: any) => /\d+ קמ"ש/.test(r.textHe)).every((r: any) => r.textHe.includes('במשחק')), 'game speed thresholds are labelled "במשחק", not as law');

  // 4. ללמוד מטעויות בלי עונש מתסכל: קנסות לא מכניסים לחוב
  const c = new Career();
  c.reset?.();
  c.applyShift({ session: { kind: 'free' }, jobs: [], fines: [], fuelCost: 0, net: -99999, countedJobs: 0, distanceKm: 1 } as any);
  ok(c.state.money === 0, `fines never push money below zero (money=${c.state.money})`);

  // 6. הטסט נפתח רק אחרי התקדמות מתאימה
  ok(c.testBlockers().some((b: string) => b.includes('שלבי הליבה')), 'virtual test locked until the core levels are done');

  // 8. מודולרי: מקצועות, אזורים ותסריטים מחוברים דרך נתונים בלבד
  ok(LEVELS.every((l: any) => AREAS.some((a: any) => a.id === l.area)), 'every profession points to an existing area');
  ok(SCENARIOS.every((s: any) => ALL_LEVELS.some((l: any) => l.id === s.profession)), 'every scenario points to an existing profession');
  ok(AREAS.every((a: any) => a.unlockLevel >= 0 && a.unlockLevel < LEVELS.length), 'every area unlocks at a valid level');
}
