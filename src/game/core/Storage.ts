/**
 * Storage — עטיפה קטנה ל-localStorage שלא "מתפוצצת" אם הדפדפן חוסם שמירה.
 *
 * נתונים של תלמיד (התקדמות, בחינות, תמרורים, קריירה, שיאים) נשמרים בנפרד לכל תלמיד:
 * `Storage.studentKey(key)` מוסיף לשם המפתח את מזהה התלמיד הפעיל.
 * התלמיד הראשון ('default') משתמש בשמות המקוריים — כך נתונים ישנים לא הולכים לאיבוד.
 */
const STUDENTS_KEY = 'drivemind2_students';

function readActiveStudent(): string {
  try {
    const raw = localStorage.getItem(STUDENTS_KEY);
    const id = raw ? (JSON.parse(raw) as { activeId?: string }).activeId : undefined;
    return typeof id === 'string' && id ? id : 'default';
  } catch {
    return 'default';
  }
}

let activeStudent = readActiveStudent();

export const Storage = {
  load<T>(key: string, fallback: T): T {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      return { ...fallback, ...JSON.parse(raw) } as T;
    } catch {
      return fallback;
    }
  },

  save(key: string, value: unknown): void {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // אין מקום / מצב פרטי — מתעלמים
    }
  },

  remove(key: string): void {
    try {
      localStorage.removeItem(key);
    } catch {
      // מתעלמים
    }
  },

  /** מזהה התלמיד שהנתונים שלו נטענים עכשיו */
  get student(): string {
    return activeStudent;
  },

  /** מחליף תלמיד פעיל (StudentRegistry אחראי לטעון מחדש את הנתונים) */
  setStudent(id: string): void {
    activeStudent = id;
  },

  /** שם המפתח של נתון-תלמיד עבור תלמיד מסוים (ברירת מחדל: הפעיל) */
  studentKey(key: string, studentId: string = activeStudent): string {
    return studentId === 'default' ? key : `${key}@${studentId}`;
  },
};

export const STORAGE_KEYS = {
  settings: 'drivemind2_settings',
  students: STUDENTS_KEY,
  progress: 'drivemind2_progress',
  arenaRecords: 'drivemind2_arena',
  career: 'drivemind2_career',
  examHistory: 'drivemind2_exam_history',
  signStats: 'drivemind2_sign_stats',
} as const;

/** המפתחות שנשמרים בנפרד לכל תלמיד */
export const STUDENT_DATA_KEYS = [STORAGE_KEYS.progress, STORAGE_KEYS.arenaRecords, STORAGE_KEYS.career, STORAGE_KEYS.examHistory, STORAGE_KEYS.signStats] as const;
