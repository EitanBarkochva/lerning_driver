import { useCallback, useState } from 'react';
import { career, type Area, type CareerLevel } from './career/Career';
import { STORAGE_KEYS, Storage } from './game/core/Storage';
import { MockExam, type ExamConfig } from './theory/MockExam';
import type { SignCategoryId } from './data/roadSigns';
import type { GameSettings, ShiftReport, TopicFilter } from './types';
import { ExamHistoryScreen } from './ui/screens/ExamHistoryScreen';
import { SignTrainerScreen } from './ui/screens/SignTrainerScreen';
import type { Pool } from './ui/screens/PracticeScreen';
import type { TheoryGo } from './ui/theory/TheoryGo';
import { CareerScreen } from './ui/screens/CareerScreen';
import { DriveScreen } from './ui/screens/DriveScreen';
import { ExamScreen } from './ui/screens/ExamScreen';
import { GarageScreen } from './ui/screens/GarageScreen';
import { HomeScreen } from './ui/screens/HomeScreen';
import { PracticeScreen } from './ui/screens/PracticeScreen';
import { ProgressScreen } from './ui/screens/ProgressScreen';
import { SignsScreen } from './ui/screens/SignsScreen';
import { TheoryCenterScreen } from './ui/screens/TheoryCenterScreen';
import { ScenariosScreen } from './ui/screens/ScenariosScreen';
import { RoadEventsScreen } from './ui/screens/RoadEventsScreen';
import { StudentReportScreen } from './ui/screens/StudentReportScreen';
import { StudentsScreen } from './ui/screens/StudentsScreen';
import { students } from './students/StudentRegistry';

/** כל המסכים באפליקציה */
export type Screen = 'home' | 'career' | 'theory' | 'drive' | 'practice' | 'exam' | 'progress' | 'signs' | 'signTrainer' | 'history' | 'garage' | 'roadEvents' | 'scenarios' | 'students' | 'studentReport';

/** פרמטרים למסכי מרכז הבחינות (איזו בחינה / איזה נושא) */
interface TheoryParams {
  exam: ExamConfig;
  topic: TopicFilter;
  pool: Pool;
  signCategory: SignCategoryId | 'all';
  /** מונה — כדי שמסך ייפתח מחדש גם כשהפרמטרים זהים */
  n: number;
}

const DEFAULT_SETTINGS: GameSettings = {
  mode: 'driving',
  route: 'neighborhood',
  weather: 'day',
  traffic: 'normal',
  parking: 'perpendicular',
  drill: 'slalom',
  vehicle: 'hatchback',
  color: 'white',
  sound: true,
};

/**
 * App — שורש האפליקציה.
 * תפקידיו: לזכור באיזה מסך אנחנו, לשמור את ההגדרות,
 * ולחבר בין הקריירה (career) לבין הנסיעה (DriveScreen):
 *   משמרת / טסט → הגדרות נסיעה מיוחדות → בסוף: דוח → career.applyShift
 */
export function App() {
  const [screen, setScreen] = useState<Screen>('home');
  const [settings, setSettingsState] = useState<GameSettings>(() => Storage.load(STORAGE_KEYS.settings, DEFAULT_SETTINGS));
  /** ההגדרות של הנסיעה הנוכחית (בקריירה הן נקבעות לפי השלב) */
  const [drive, setDrive] = useState<GameSettings>(settings);
  /** לאן חוזרים ממסכים משותפים (מוסך / תיאוריה) */
  const [backTo, setBackTo] = useState<Screen>('home');
  /** מה נפתח במשמרת האחרונה (מוצג בראש מסך הקריירה) */
  const [news, setNews] = useState<{ levels: CareerLevel[]; areas: Area[] } | null>(null);
  /** לאן חוזרים ממסך התלמידים */
  const [studentsBack, setStudentsBack] = useState<Screen>('home');
  /** דוח של איזה תלמיד, ולאן חוזרים ממנו */
  const [report, setReport] = useState<{ id: string; back: Screen }>({ id: 'default', back: 'theory' });
  const [tp, setTp] = useState<TheoryParams>({ exam: MockExam.FULL, topic: 'all', pool: 'adaptive', signCategory: 'all', n: 0 });

  const setSettings = useCallback((patch: Partial<GameSettings>) => {
    setSettingsState((prev) => {
      const next = { ...prev, ...patch };
      delete next.session; // סוג הנסיעה לא נשמר
      Storage.save(STORAGE_KEYS.settings, next);
      return next;
    });
  }, []);

  /** רכב שלא קנית עדיין לא יוצא מהמוסך */
  const myVehicle = career.owns(settings.vehicle) ? settings.vehicle : 'hatchback';
  /** עיצוב שעוד לא נפתח (דרגה נמוכה מדי) → לבן */
  const myColor = career.colorUnlocked(settings.color) ? settings.color : 'white';

  const startShift = (level: CareerLevel) => {
    const st = career.state;
    setDrive({
      ...settings,
      mode: 'driving',
      route: level.route,
      weather: level.weather,
      traffic: level.traffic,
      vehicle: myVehicle,
      color: myColor,
      session: {
        kind: 'career',
        levelId: level.id,
        levelTitle: level.titleHe,
        jobKinds: level.jobKinds,
        jobsBefore: st.jobsDone[level.id] ?? 0,
        jobsTarget: level.jobsToPass,
        moneyBefore: st.money,
        difficulty: level.difficulty,
        maxBlocks: level.area === 'neighborhood' ? 3 : 9,
        quiet: level.quiet,
      },
    });
    setScreen('drive');
  };

  const startTest = () => {
    if (!career.payTestFee()) return;
    setDrive({
      ...settings,
      mode: 'driving',
      route: 'city',
      weather: 'day',
      traffic: 'normal',
      vehicle: myVehicle,
      color: myColor,
      session: { kind: 'test', moneyBefore: career.state.money, examLength: career.state.examLength },
    });
    setScreen('drive');
  };

  const startFree = () => {
    // מסלול שעוד לא נפתח בקריירה → העיר
    const route = career.isRouteOpen(settings.route) ? settings.route : 'neighborhood';
    setDrive({ ...settings, route, vehicle: myVehicle, color: myColor, session: { kind: 'free' } });
    setScreen('drive');
  };

  const endDrive = (report: ShiftReport | null) => {
    if (report) {
      const unlocked = career.applyShift(report);
      setNews(unlocked.levels.length || unlocked.areas.length ? unlocked : null);
      setScreen('career');
    } else {
      setScreen('home');
    }
  };

  const open = (s: Screen, from: Screen) => {
    setBackTo(from);
    setScreen(s);
  };
  const theoryBack = () => setScreen('theory');

  /** ניווט בתוך מרכז הבחינות — כולל המלצות של מנתח הטעויות */
  const theoryGo = (g: TheoryGo) => {
    const base = { ...tp, n: tp.n + 1 };
    switch (g.kind) {
      case 'fullExam':
        setTp({ ...base, exam: MockExam.FULL });
        return setScreen('exam');
      case 'topicExam':
        setTp({ ...base, exam: MockExam.topic(g.topic) });
        return setScreen('exam');
      case 'signExam':
        setTp({ ...base, exam: MockExam.SIGNS });
        return setScreen('exam');
      case 'practice':
        setTp({ ...base, topic: 'all', pool: 'adaptive' });
        return setScreen('practice');
      case 'practiceTopic':
        setTp({ ...base, topic: g.topic, pool: 'adaptive' });
        return setScreen('practice');
      case 'practiceWrong':
        setTp({ ...base, topic: 'all', pool: 'wrong' });
        return setScreen('practice');
      case 'signTrainer':
        setTp({ ...base, signCategory: g.category ?? 'all' });
        return setScreen('signTrainer');
      case 'signsBoard':
        return setScreen('signs');
      case 'roadEvents':
        return setScreen('roadEvents');
      case 'scenarios':
        return setScreen('scenarios');
      case 'history':
        return setScreen('history');
      case 'progress':
        return setScreen('progress');
      case 'studentReport':
        setReport({ id: students.active.id, back: 'theory' });
        return setScreen('studentReport');
      case 'students':
        setStudentsBack('theory');
        return setScreen('students');
    }
  };

  switch (screen) {
    case 'drive':
      return <DriveScreen settings={drive} onExit={endDrive} />;
    case 'career':
      return (
        <CareerScreen
          news={news}
          onDismissNews={() => setNews(null)}
          onBack={() => {
            setNews(null);
            setScreen('home');
          }}
          onStartShift={startShift}
          onStartTest={startTest}
          onGarage={() => open('garage', 'career')}
          onTheory={() => open('theory', 'career')}
        />
      );
    case 'theory':
      return <TheoryCenterScreen onBack={() => setScreen(backTo === 'career' ? 'career' : 'home')} go={theoryGo} />;
    case 'practice':
      return <PracticeScreen key={tp.n} onExit={theoryBack} initialTopic={tp.topic} initialPool={tp.pool} />;
    case 'exam':
      return <ExamScreen key={tp.n} config={tp.exam} onExit={theoryBack} onAnalysis={() => setScreen('history')} />;
    case 'signTrainer':
      return <SignTrainerScreen key={tp.n} initialCategory={tp.signCategory} onExit={theoryBack} onSignExam={() => theoryGo({ kind: 'signExam' })} />;
    case 'history':
      return <ExamHistoryScreen onExit={theoryBack} go={theoryGo} />;
    case 'roadEvents':
      return <RoadEventsScreen onExit={theoryBack} />;
    case 'scenarios':
      return <ScenariosScreen onExit={theoryBack} />;
    case 'progress':
      return <ProgressScreen onExit={theoryBack} onPractice={() => setScreen('practice')} />;
    case 'signs':
      return <SignsScreen onExit={theoryBack} />;
    case 'students':
      return (
        <StudentsScreen
          onExit={() => setScreen(studentsBack)}
          onReport={(id) => {
            setReport({ id, back: 'students' });
            setScreen('studentReport');
          }}
        />
      );
    case 'studentReport':
      return <StudentReportScreen key={report.id} studentId={report.id} onExit={() => setScreen(report.back)} go={theoryGo} />;
    case 'garage':
      return <GarageScreen settings={settings} setSettings={setSettings} onExit={() => setScreen(backTo)} />;
    default:
      return (
        <HomeScreen
          settings={settings}
          setSettings={setSettings}
          onCareer={() => setScreen('career')}
          onTheory={() => open('theory', 'home')}
          onGarage={() => open('garage', 'home')}
          onFreeDrive={startFree}
          onStudents={() => {
            setStudentsBack('home');
            setScreen('students');
          }}
        />
      );
  }
}
